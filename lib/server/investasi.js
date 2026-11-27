import { pengeluaranBulanan } from '../keuangan';
import { dataPembelian } from '../pembelian';
import { hitungLaporan } from '../portofolio';
import { muatKeuangan } from './nasabah';

// Data untuk Penawaran, Pembelian Demo, dan Laporan Portofolio (spec 5.4, 5.7). Angka dihitung lib/investasi.js dan
// lib/portofolio.js; file ini hanya membaca dan menulis database dengan klien service role.

const KOLOM_PRODUK = 'id, kode, nama, jenis, risiko, minimal_nominal, imbal_hasil_indikatif, disclaimer, urutan, institutions(nama)';
const keProduk = (p) => ({
  id: p.id,
  kode: p.kode,
  nama: p.nama,
  institusi: p.institutions ? p.institutions.nama : '',
  jenis: p.jenis,
  risiko: Number(p.risiko),
  minimal_nominal: Number(p.minimal_nominal),
  imbal_hasil_indikatif: p.imbal_hasil_indikatif,
  disclaimer: p.disclaimer,
  urutan: Number(p.urutan)
});

export async function muatKatalog(admin) {
  const { data, error } = await admin.from('products').select(KOLOM_PRODUK).order('urutan');
  if (error) throw new Error(error.message);
  return data.map(keProduk);
}

export async function muatProduk(admin, productId) {
  const { data, error } = await admin.from('products').select(KOLOM_PRODUK).eq('id', productId).maybeSingle();
  if (error) throw new Error(error.message);
  return data ? keProduk(data) : null;
}

// Isi Kantong Investasi (0 jika Kantong belum ada). Pembelian Demo memakai Kantong ini dulu, sisanya Saldo Bebas.
export async function muatKantongInvestasi(admin, userId) {
  const { data, error } = await admin.from('v_saldo_kantong').select('saldo').eq('user_id', userId).eq('jenis', 'investasi').maybeSingle();
  if (error) throw new Error(error.message);
  return data ? Number(data.saldo) : 0;
}

// Bahan nominal saran dan filter: Profil Risiko, sakelar penawaran, Saldo Bebas, isi Kantong Investasi, Pengeluaran Bulanan,
// dan pos Investasi Rencana terakhir yang diterapkan (null jika belum ada).
export async function muatKonteksInvestasi(admin, userId, now = new Date()) {
  const [d, { data: prof, error: pErr }, { data: saldo, error: sErr }, { data: plan, error: rErr }, kantongInvestasi] = await Promise.all([
    muatKeuangan(admin, userId),
    admin.from('profiles').select('profil_risiko, tawaran_proaktif').eq('user_id', userId).single(),
    admin.from('v_saldo_bebas').select('saldo_bebas').eq('user_id', userId).single(),
    admin
      .from('allocation_plans')
      .select('rincian')
      .eq('user_id', userId)
      .eq('status', 'diterapkan')
      .order('diputuskan_at', { ascending: false })
      .limit(1)
      .maybeSingle(),
    muatKantongInvestasi(admin, userId)
  ]);
  const err = pErr || sErr || rErr;
  if (err) throw new Error(err.message);
  const pos = plan ? plan.rincian.pos.find((p) => p.kunci === 'investasi') : null;
  return {
    profil: prof.profil_risiko || null,
    tawaranProaktif: prof.tawaran_proaktif,
    saldoBebas: Number(saldo.saldo_bebas),
    kantongInvestasi,
    pengeluaranBulanan: pengeluaranBulanan(d.transactions, d.profile.pengeluaran_bulanan_koreksi, now),
    posInvestasi: plan ? Number(pos ? pos.nominal : 0) : null
  };
}

// Membuat Aksi Tertunda Pembelian Demo. Pemanggil sudah memastikan tidak ada aksi lain yang menunggu di sesi ini.
export async function siapkanPembelian(admin, { userId, sessionId, produk, saran, offerId }) {
  const data = dataPembelian(produk, saran, offerId);
  const { data: aksi, error } = await admin
    .from('pending_actions')
    .insert({ user_id: userId, session_id: sessionId, jenis: 'beli_produk', data })
    .select('id, data')
    .single();
  if (error) throw new Error(error.message);
  return aksi;
}

// Penawaran yang ditanya Nasabah sendiri (Momen 1): tidak dihitung batas mingguan.
export async function catatPenawaranDitanya(admin, { userId, sessionId, productId }) {
  const { data, error } = await admin
    .from('product_offers')
    .insert({ user_id: userId, session_id: sessionId, product_id: productId, momen: 'ditanya' })
    .select('id')
    .single();
  if (error) throw new Error(error.message);
  return data;
}

// Laporan Portofolio dari valuasi terakhir (v_kepemilikan). null jika belum ada Kepemilikan.
export async function muatLaporan(admin, userId, now = new Date()) {
  const { data, error } = await admin
    .from('v_kepemilikan')
    .select('holding_id, nama_produk, institusi, jenis, modal, nilai_terkini, bulan_ke, created_at')
    .eq('user_id', userId);
  if (error) throw new Error(error.message);
  if (!data.length) return null;
  return hitungLaporan({ kepemilikan: data, now });
}
