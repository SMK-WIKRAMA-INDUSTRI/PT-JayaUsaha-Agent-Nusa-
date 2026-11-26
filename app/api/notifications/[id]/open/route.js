import { getUser } from '../../../../../lib/supabase/server';
import { createAdminClient } from '../../../../../lib/supabase/admin';
import { renderRencana } from '../../../../../lib/alokasi';
import { penawaranSaatDibuka } from '../../../../../lib/investasi';
import { renderDanaDaruratPenuhTanpaPenawaran, renderKartuPenawaran } from '../../../../../lib/pembelian';
import { fail } from '../../../../../lib/server/http';
import { muatKatalog, muatProduk } from '../../../../../lib/server/investasi';
import { kedaluwarsakanRencana } from '../../../../../lib/server/rencana';
import { sapaAgent } from '../../../../../lib/server/sapaan';
import { buatSesi } from '../../../../../lib/server/sesi';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 60;

const KOLOM_SESI = 'id, created_at, updated_at, dimulai_oleh';

// Notifikasi dibuka -> Sesi Percakapan baru yang dimulai agent, berisi kartu dan sapaan.
// Gajian (spec 5.2): kartu Rencana Alokasi. Dana Darurat penuh (Momen Penawaran 3, spec 5.4): kartu Penawaran, setelah
// sakelar dan Profil Risiko dicek ulang saat dibuka.
// Idempoten: membuka notifikasi yang sama lagi mengembalikan sesi yang sudah ada.
export async function POST(_req, { params }) {
  const { id } = await params;
  const { user } = await getUser();
  if (!user) return fail(401, 'Silakan masuk dulu.');
  const admin = createAdminClient();

  const { data: notif } = await admin.from('notifications').select('id, user_id, jenis, ref_id').eq('id', id).maybeSingle();
  if (!notif || notif.user_id !== user.id) return fail(404, 'Notifikasi tidak ditemukan.');
  await admin.from('notifications').update({ dibaca_at: new Date().toISOString() }).eq('id', id).is('dibaca_at', null);
  if (notif.jenis === 'gajian') return bukaGajian(admin, user, notif);
  if (notif.jenis === 'dana_darurat_penuh') return bukaDanaDaruratPenuh(admin, user, notif);
  return fail(404, 'Notifikasi tidak ditemukan.');
}

async function bukaGajian(admin, user, notif) {
  const sesiRencana = () => admin.from('chat_sessions').select(KOLOM_SESI).eq('plan_id', notif.ref_id).maybeSingle();
  const { data: existing } = await sesiRencana();
  if (existing) return Response.json({ session: existing });

  await kedaluwarsakanRencana(admin, user.id);
  const { data: plan } = await admin.from('allocation_plans').select('id, rincian, transaction_id').eq('id', notif.ref_id).maybeSingle();
  if (!plan) return fail(404, 'Rencana Alokasi untuk notifikasi ini sudah tidak ada.');
  const { data: tx } = await admin.from('transactions').select('waktu').eq('id', plan.transaction_id).maybeSingle();
  if (!tx) return fail(404, 'Transaksi Gaji untuk notifikasi ini sudah tidak ada.');

  let session;
  try {
    session = await buatSesi(admin, user.id, { dimulaiOleh: 'agent', planId: plan.id });
  } catch (e) {
    // Dua klik bersamaan: indeks unik plan_id menolak sesi kedua, jadi kembalikan sesi yang sudah dibuat.
    const { data: again } = await sesiRencana();
    if (again) return Response.json({ session: again });
    return fail(500, (e && e.message) || 'Gagal membuat percakapan.');
  }

  const { error: kErr } = await admin.from('chat_messages').insert({
    session_id: session.id,
    user_id: user.id,
    role: 'kartu',
    content: renderRencana(plan.rincian, tx.waktu),
    card: { jenis: 'rencana', plan_id: plan.id }
  });
  if (kErr) {
    // Jangan tinggalkan sesi tanpa kartu: membuka ulang notifikasi akan mengembalikan sesi kosong itu.
    await admin.from('chat_sessions').delete().eq('id', session.id);
    return fail(500, kErr.message);
  }
  await sapaAgent(admin, { sessionId: session.id, userId: user.id, tag: 'notifications/open' });
  return Response.json({ session });
}

async function bukaDanaDaruratPenuh(admin, user, notif) {
  const muatOffer = () => admin.from('product_offers').select('id, user_id, product_id, session_id, momen, created_at').eq('id', notif.ref_id).maybeSingle();
  const sesiDari = async (sessionId) => (await admin.from('chat_sessions').select(KOLOM_SESI).eq('id', sessionId).maybeSingle()).data;
  const { data: offer } = await muatOffer();
  if (!offer || offer.user_id !== user.id) return fail(404, 'Penawaran untuk notifikasi ini sudah tidak ada.');
  if (offer.session_id) {
    const s = await sesiDari(offer.session_id);
    if (s) return Response.json({ session: s });
  }
  // Profil Risiko dan sakelar dicek ulang sekarang: keduanya bisa berubah sejak penawaran dibuat.
  let pilih;
  try {
    const [{ data: prof, error: pErr }, katalog, produkLama] = await Promise.all([
      admin.from('profiles').select('profil_risiko, tawaran_proaktif').eq('user_id', user.id).single(),
      muatKatalog(admin),
      muatProduk(admin, offer.product_id)
    ]);
    if (pErr) throw new Error(pErr.message);
    pilih = penawaranSaatDibuka({ produk: produkLama, katalog, profil: prof.profil_risiko || null, tawaranProaktif: prof.tawaran_proaktif });
  } catch (e) {
    return fail(500, (e && e.message) || 'Data Penawaran gagal dimuat.');
  }

  let session;
  try {
    session = await buatSesi(admin, user.id, { dimulaiOleh: 'agent' });
  } catch (e) {
    return fail(500, (e && e.message) || 'Gagal membuat percakapan.');
  }
  // Klaim penawaran untuk sesi ini (sekaligus mengganti Produk jika sudah tidak sesuai profil). Klik ganda: klaim kedua
  // gagal, sesi barunya dihapus, sesi pertama dikembalikan. Tanpa kartu pun penawaran tetap diklaim, supaya idempoten.
  const ubah = pilih.tampil && pilih.diganti ? { session_id: session.id, product_id: pilih.produk.id } : { session_id: session.id };
  const { data: klaim } = await admin.from('product_offers').update(ubah).eq('id', offer.id).is('session_id', null).select('id');
  if (!klaim || !klaim.length) {
    await admin.from('chat_sessions').delete().eq('id', session.id);
    const { data: lagi } = await muatOffer();
    const s = lagi && lagi.session_id ? await sesiDari(lagi.session_id) : null;
    return s ? Response.json({ session: s }) : fail(409, 'Notifikasi ini sedang dibuka. Coba lagi.');
  }

  // Sakelar dimatikan atau tidak ada Produk yang sesuai: sesi tetap dibuka, tanpa kartu Penawaran.
  const baris = pilih.tampil
    ? { role: 'kartu', content: renderKartuPenawaran(pilih.produk, offer.momen, offer.created_at), card: { jenis: 'penawaran', offer_id: offer.id } }
    : { role: 'pembaruan', content: renderDanaDaruratPenuhTanpaPenawaran(pilih.sebab, offer.created_at) };
  const { error: kErr } = await admin.from('chat_messages').insert({ session_id: session.id, user_id: user.id, ...baris });
  if (kErr) {
    // session_id penawaran kembali kosong (on delete set null), jadi notifikasi bisa dibuka ulang.
    await admin.from('chat_sessions').delete().eq('id', session.id);
    return fail(500, kErr.message);
  }
  await sapaAgent(admin, { sessionId: session.id, userId: user.id, tag: 'notifications/open' });
  return Response.json({ session });
}
