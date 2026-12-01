import { getUser } from '../../../../../lib/supabase/server';
import { createAdminClient } from '../../../../../lib/supabase/admin';
import { nominalSaran, produkBoleh } from '../../../../../lib/investasi';
import { renderTertarik, renderTertarikBelum, teksBelumDisarankan } from '../../../../../lib/pembelian';
import { giliranTerbuka, mendukungInvestasi } from '../../../../../lib/prompt';
import { fail } from '../../../../../lib/server/http';
import { aksiMenunggu, batalkanAksi, kedaluwarsa } from '../../../../../lib/server/aksi';
import { muatKonteksInvestasi, muatProduk, siapkanPembelian } from '../../../../../lib/server/investasi';
import { tambahBaris } from '../../../../../lib/server/riwayat';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

// Tombol Tertarik di kartu Penawaran (spec 5.4, keputusan Q5). Status Penawaran menjadi diklik, lalu server menyiapkan
// Aksi Tertunda Pembelian Demo dengan nominal saran dan menyisipkan kartunya di sesi yang sama. Uang belum berubah:
// pembelian baru terjadi setelah Nasabah menekan Beli atau menjawab "ya".
export async function POST(_req, { params }) {
  const { id } = await params;
  const { user } = await getUser();
  if (!user) return fail(401, 'Silakan masuk dulu.');
  const admin = createAdminClient();

  const { data: offer } = await admin.from('product_offers').select('id, user_id, product_id, session_id, status').eq('id', id).maybeSingle();
  if (!offer || offer.user_id !== user.id) return fail(404, 'Penawaran tidak ditemukan.');
  if (offer.status === 'dibeli') return fail(409, 'Produk dari penawaran ini sudah dibeli.');
  if (!offer.session_id) return fail(409, 'Penawaran ini belum ada di percakapan. Buka notifikasinya dulu.');
  const { data: session } = await admin.from('chat_sessions').select('id, user_id, system_prompt_version').eq('id', offer.session_id).maybeSingle();
  if (!session || session.user_id !== user.id) return fail(404, 'Percakapan untuk penawaran ini tidak ditemukan.');
  if (!mendukungInvestasi(session.system_prompt_version)) return fail(409, 'Percakapan ini belum mendukung Pembelian Demo. Tekan "Chat baru".');

  // Klik ganda: aksi dari penawaran ini yang masih menunggu dikembalikan apa adanya. Tertarik ulang setelah Pembelian
  // Demo dibatalkan atau kedaluwarsa menyiapkan kartu baru (tetap paling banyak satu aksi menunggu per sesi).
  let lama = await aksiMenunggu(admin, session.id);
  if (lama && !kedaluwarsa(lama) && lama.jenis === 'beli_produk' && lama.data && lama.data.offer_id === offer.id) {
    return Response.json({ status: 'menunggu', action: { id: lama.id } });
  }

  // Selama giliran chat masih berjalan, aksi yang menunggu bisa saja baru dibuat oleh tool mau_investasi di giliran itu.
  // Membatalkannya ("diganti") akan membuang kartu yang sedang dijelaskan agent, jadi klik ditolak sampai balasan selesai.
  const { data: akhir } = await admin.from('chat_messages').select('id, role, content, tool, created_at').eq('session_id', session.id).order('id', { ascending: false }).limit(20);
  if (giliranTerbuka([...(akhir || [])].reverse())) return fail(409, 'Agent masih membalas. Tunggu balasannya selesai, lalu tekan Tertarik lagi.');
  if (lama && kedaluwarsa(lama)) {
    await batalkanAksi(admin, lama, 'kedaluwarsa');
    lama = null;
  }

  let produk;
  let konteks;
  try {
    [produk, konteks] = await Promise.all([muatProduk(admin, offer.product_id), muatKonteksInvestasi(admin, user.id)]);
  } catch (e) {
    return fail(500, (e && e.message) || 'Data Penawaran gagal dimuat.');
  }
  if (!produk) return fail(404, 'Produk tidak ditemukan.');
  if (!produkBoleh(produk, konteks.profil)) return fail(409, 'Produk ini sudah tidak sesuai Profil Risiko Anda saat ini.');

  const now = new Date().toISOString();
  await admin.from('product_offers').update({ status: 'diklik', diklik_at: now }).eq('id', offer.id).eq('status', 'ditampilkan');

  const saran = nominalSaran({ saldoBebas: konteks.saldoBebas, kantongInvestasi: konteks.kantongInvestasi, pengeluaranBulanan: konteks.pengeluaranBulanan, posInvestasi: konteks.posInvestasi, minimal: produk.minimal_nominal });
  if (!saran.ok) {
    try {
      await tambahBaris(admin, { sessionId: session.id, userId: user.id, role: 'pembaruan', content: renderTertarikBelum(produk, saran.alasan, now) });
    } catch (e) {
      console.error('[offers/click] pembaruan gagal disimpan:', e && e.message);
    }
    return Response.json({ status: 'belum_disarankan', pesan: teksBelumDisarankan(saran.alasan) });
  }

  // Paling banyak satu Aksi Tertunda per sesi. Di luar giliran chat, pembatalan boleh memakai baris PEMBARUAN.
  if (lama) await batalkanAksi(admin, lama, 'diganti');
  let aksi;
  try {
    aksi = await siapkanPembelian(admin, { userId: user.id, sessionId: session.id, produk, saran, offerId: offer.id });
  } catch (e) {
    return fail(409, 'Masih ada aksi lain yang menunggu di percakapan ini. Coba lagi.');
  }
  try {
    await tambahBaris(admin, {
      sessionId: session.id,
      userId: user.id,
      role: 'kartu',
      content: renderTertarik(aksi.data, now),
      card: { jenis: 'pembelian', action_id: aksi.id }
    });
  } catch (e) {
    // Aksi tanpa kartu tidak bisa dikonfirmasi dari UI: batalkan diam-diam.
    await admin.from('pending_actions').update({ status: 'batal', diputuskan_at: new Date().toISOString() }).eq('id', aksi.id).eq('status', 'menunggu');
    return fail(500, (e && e.message) || 'Kartu Pembelian Demo gagal disimpan.');
  }
  return Response.json({ status: 'menunggu', action: { id: aksi.id } });
}
