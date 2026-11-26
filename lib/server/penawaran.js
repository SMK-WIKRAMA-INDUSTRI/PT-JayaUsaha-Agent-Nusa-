import { bolehTawaranProaktif, pilihProduk } from '../investasi';
import { renderKartuPenawaran } from '../pembelian';
import { mendukungInvestasi } from '../prompt';
import { muatKatalog } from './investasi';
import { tambahBaris } from './riwayat';

// Penawaran tanpa diminta (Momen Penawaran 2, 3, 4; spec 5.4). Server yang memutuskan kapan kartu Penawaran muncul
// (ADR 0004): sakelar tawaran_proaktif, batas 1 per 7 hari, dan filter Profil Risiko dicek di sini.

// Membuat baris product_offers jika lolos sakelar dan batas mingguan. sessionId boleh null (Momen 3: diisi saat notifikasi dibuka).
// Mengembalikan { ok: true, offer, produk } atau { ok: false, alasan: 'dimatikan' | 'batas_mingguan' }.
export async function buatPenawaran(admin, { userId, sessionId = null, momen, now = new Date() }) {
  const [{ data: prof, error: pErr }, { data: terakhir, error: tErr }] = await Promise.all([
    admin.from('profiles').select('profil_risiko, tawaran_proaktif').eq('user_id', userId).single(),
    admin.from('product_offers').select('created_at').eq('user_id', userId).neq('momen', 'ditanya').order('created_at', { ascending: false }).limit(1).maybeSingle()
  ]);
  if (pErr || tErr) throw new Error((pErr || tErr).message);
  const gerbang = bolehTawaranProaktif({ tawaranProaktif: prof.tawaran_proaktif, terakhir: terakhir ? terakhir.created_at : null, now });
  if (!gerbang.boleh) return { ok: false, alasan: gerbang.alasan };

  const { produk } = pilihProduk({ katalog: await muatKatalog(admin), profil: prof.profil_risiko || null });
  const { data: offer, error } = await admin
    .from('product_offers')
    .insert({ user_id: userId, session_id: sessionId, product_id: produk.id, momen })
    .select('id, momen, created_at')
    .single();
  if (error) throw new Error(error.message);
  return { ok: true, offer, produk };
}

// Menyisipkan kartu Penawaran di akhir sesi. Teks kartu dibekukan saat ini (ADR 0003).
export function sisipkanKartuPenawaran(admin, { userId, sessionId, offer, produk }) {
  return tambahBaris(admin, {
    sessionId,
    userId,
    role: 'kartu',
    content: renderKartuPenawaran(produk, offer.momen, offer.created_at),
    card: { jenis: 'penawaran', offer_id: offer.id }
  });
}

// Momen 2 dan 4: penawaran di sesi yang sedang berjalan. Hanya sesi v4 (sesi lama tidak punya aturan Penawaran).
// Mengembalikan baris kartu yang disisipkan, atau null jika tidak ada penawaran.
export async function tawarkanDiSesi(admin, { userId, sessionId, versi, momen }) {
  if (!mendukungInvestasi(versi)) return null;
  const t = await buatPenawaran(admin, { userId, sessionId, momen });
  if (!t.ok) return null;
  try {
    return await sisipkanKartuPenawaran(admin, { userId, sessionId, offer: t.offer, produk: t.produk });
  } catch (e) {
    // Penawaran tanpa kartu tidak boleh menghabiskan jatah mingguan.
    await admin.from('product_offers').delete().eq('id', t.offer.id);
    throw e;
  }
}
