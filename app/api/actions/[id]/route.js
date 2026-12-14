import { getUser } from '../../../../lib/supabase/server';
import { createAdminClient } from '../../../../lib/supabase/admin';
import { periksaNominalBeli } from '../../../../lib/investasi';
import { periksaRincian } from '../../../../lib/struk';
import { fail } from '../../../../lib/server/http';
import { KOLOM_AKSI, batalkanAksi, kedaluwarsa, ubahNominalAksi, ubahRincianAksi } from '../../../../lib/server/aksi';
import { muatKantongInvestasi } from '../../../../lib/server/investasi';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const BISA_DIUBAH = ['beli_produk', 'catat_struk'];

// PATCH mengubah aksi yang masih menunggu. Uang belum berubah; aksi tetap menunggu tombol atau jawaban "ya".
// - beli_produk, { nominal }: Nasabah mengubah nominal Pembelian Demo (spec bagian 9). Divalidasi minimal pembelian
//   dan Saldo Bebas + Kantong Investasi (Kantong Investasi dipakai dulu saat dibeli), dibulatkan ke bawah ke kelipatan 1.000.
// - catat_struk, { rincian }: Nasabah mengubah kategori atau nominal di Kartu Struk (periksaRincian).
export async function PATCH(req, { params }) {
  const { id } = await params;
  const { user } = await getUser();
  if (!user) return fail(401, 'Silakan masuk dulu.');
  let body;
  try {
    body = (await req.json()) || {};
  } catch {
    return fail(400, 'Body harus berupa JSON.');
  }

  const admin = createAdminClient();
  const { data: aksi } = await admin.from('pending_actions').select(KOLOM_AKSI).eq('id', id).maybeSingle();
  if (!aksi || aksi.user_id !== user.id) return fail(404, 'Aksi tidak ditemukan.');
  if (!BISA_DIUBAH.includes(aksi.jenis)) return fail(400, 'Aksi ini tidak bisa diubah.');
  if (aksi.status !== 'menunggu') return fail(409, 'Aksi ini sudah dijalankan atau dibatalkan.');
  if (kedaluwarsa(aksi)) {
    await batalkanAksi(admin, aksi, 'kedaluwarsa');
    return fail(409, 'Aksi ini sudah kedaluwarsa. Sampaikan lagi ke Agent Nusa kalau masih mau.');
  }

  if (aksi.jenis === 'catat_struk') {
    const cek = periksaRincian(aksi.data, body.rincian);
    if (!cek.ok) return fail(400, cek.pesan);
    const data = await ubahRincianAksi(admin, aksi, cek.data);
    if (!data) return fail(409, 'Aksi ini sudah dijalankan atau dibatalkan.');
    return Response.json({ action: { id, data } });
  }

  const [{ data: saldo }, kantongInvestasi] = await Promise.all([
    admin.from('v_saldo_bebas').select('saldo_bebas').eq('user_id', user.id).maybeSingle(),
    muatKantongInvestasi(admin, user.id).catch(() => 0)
  ]);
  const cek = periksaNominalBeli({ nominal: body.nominal, minimal: aksi.data.minimal, saldoBebas: saldo ? Number(saldo.saldo_bebas) : null, kantongInvestasi });
  if (!cek.ok) return fail(400, cek.pesan);
  if (cek.nominal === Number(aksi.data.nominal)) return Response.json({ action: { id, nominal: cek.nominal } });

  const data = await ubahNominalAksi(admin, aksi, cek.nominal);
  if (!data) return fail(409, 'Aksi ini sudah dijalankan atau dibatalkan.');
  return Response.json({ action: { id, nominal: data.nominal } });
}
