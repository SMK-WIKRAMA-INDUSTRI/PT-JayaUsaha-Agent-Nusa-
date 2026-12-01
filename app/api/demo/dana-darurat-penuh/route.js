import { getUser } from '../../../../lib/supabase/server';
import { createAdminClient } from '../../../../lib/supabase/admin';
import { isiDanaDarurat } from '../../../../lib/demo';
import { rp } from '../../../../lib/format';
import { pengeluaranBulanan, targetDanaDarurat } from '../../../../lib/keuangan';
import { fail, failDb } from '../../../../lib/server/http';
import { muatKeuangan } from '../../../../lib/server/nasabah';
import { buatPenawaran } from '../../../../lib/server/penawaran';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const ALASAN = {
  dimatikan: 'Penawaran tidak dikirim karena penawaran tanpa diminta dimatikan di Profil & Penawaran.',
  batas_mingguan: 'Penawaran tidak dikirim karena sudah ada penawaran tanpa diminta dalam 7 hari terakhir.'
};

// Panel Demo: Penuhi Dana Darurat (spec 5.8 nomor 5). Saldo Bebas dipindah ke Kantong Dana Darurat sampai target,
// lalu Momen Penawaran 3: jika ada saldo yang dipindah dan lolos sakelar serta batas mingguan, Notifikasi dibuat dan
// membukanya memulai sesi dari agent.
export async function POST() {
  const { user } = await getUser();
  if (!user) return fail(401, 'Silakan masuk dulu.');
  const admin = createAdminClient();
  try {
    const d = await muatKeuangan(admin, user.id);
    const dd = d.goals.find((g) => g.is_dana_darurat);
    if (!dd) return fail(404, 'Goal Dana Darurat tidak ditemukan.');
    const pb = pengeluaranBulanan(d.transactions, d.profile.pengeluaran_bulanan_koreksi, new Date());
    const target = targetDanaDarurat(pb, dd.kelipatan_target);
    const terkumpul = d.kantong.filter((k) => k.jenis === 'dana_darurat').reduce((a, k) => a + k.saldo, 0);
    const { data: saldo, error: sErr } = await admin.from('v_saldo_bebas').select('saldo_bebas').eq('user_id', user.id).single();
    if (sErr) throw new Error(sErr.message);
    const isi = isiDanaDarurat({ target, terkumpul, saldoBebas: Number(saldo.saldo_bebas) });
    if (!isi.cukup) {
      return fail(409, `Saldo Bebas ${rp(saldo.saldo_bebas)} belum cukup untuk memenuhi Dana Darurat (masih kurang ${rp(isi.kurang)}). Klik Gaji masuk beberapa kali dulu.`);
    }
    // Sudah penuh sebelum tombol ditekan: tidak ada yang berubah, jadi tidak ada Momen Penawaran 3.
    if (isi.pindah === 0) {
      return Response.json({ pindah: 0, penawaran: false, pesan: `Dana Darurat sudah penuh (${rp(target)}). Tidak ada saldo yang dipindah dan tidak ada penawaran baru.` });
    }
    const { error } = await admin.rpc('pindah_kantong', { p_user: user.id, p_jenis: 'dana_darurat', p_nominal: isi.pindah });
    if (error) throw new Error(error.message);

    const penuh = `Dana Darurat sudah penuh (${rp(target)}, ditambah ${rp(isi.pindah)}).`;
    const t = await buatPenawaran(admin, { userId: user.id, momen: 'dana_darurat_penuh' });
    if (!t.ok) return Response.json({ pindah: isi.pindah, penawaran: false, pesan: `${penuh} ${ALASAN[t.alasan]}` });
    const { error: nErr } = await admin.from('notifications').insert({
      user_id: user.id,
      jenis: 'dana_darurat_penuh',
      ref_id: t.offer.id,
      isi: 'Dana Darurat Anda sudah mencapai target. Ada info Produk dari Agent Nusa untuk Anda.'
    });
    if (nErr) {
      // Penawaran tanpa notifikasi tidak bisa dibuka dan tidak boleh menghabiskan jatah mingguan.
      await admin.from('product_offers').delete().eq('id', t.offer.id);
      throw new Error(nErr.message);
    }
    return Response.json({ pindah: isi.pindah, penawaran: true, pesan: `${penuh} Buka lonceng notifikasi.` });
  } catch (e) {
    return failDb(e);
  }
}
