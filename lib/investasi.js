// Penawaran Produk dan Pembelian Demo (spec 5.4, 5.7, ADR 0002). Fungsi murni: Produk dan nominal dipilih kode, bukan AI.
// Produk: { id, kode, nama, institusi, jenis, risiko, minimal_nominal, imbal_hasil_indikatif, disclaimer, urutan }.
import { rp } from './format';
import { batasRisiko } from './profilRisiko';

export const LABEL_JENIS = {
  deposito: 'Deposito',
  reksadana: 'Reksadana',
  reksadana_pu: 'Reksadana Pasar Uang',
  reksadana_pt: 'Reksadana Pendapatan Tetap',
  reksadana_properti: 'Reksadana Properti',
  reksadana_saham: 'Reksadana Saham',
  saham: 'Saham',
  crypto: 'Crypto'
};
export const labelJenis = (j) => LABEL_JENIS[j] || j;

export const LABEL_RISIKO = { 1: 'Sangat rendah', 2: 'Rendah', 3: 'Sedang', 4: 'Tinggi', 5: 'Sangat tinggi' };
export const labelRisiko = (r) => `${r} dari 5 (${LABEL_RISIKO[r] || '-'})`;

// Nilai jenis_produk dari tool mau_investasi. "reksadana" = reksadana apa saja (dipilih sesuai Profil Risiko).
export const JENIS_DIMINTA = ['deposito', 'reksadana', 'reksadana_pu', 'reksadana_pt', 'reksadana_saham', 'reksadana_properti', 'saham', 'crypto'];

// Produk bawaan jika Nasabah tidak menyebut jenis, atau hanya menyebut "reksadana" (keputusan Q4).
const BAWAAN = { konservatif: 'reksadana_pu', moderat: 'reksadana_pt', agresif: 'reksadana_saham' };

export const produkBoleh = (produk, profil) => Number(produk.risiko) <= batasRisiko(profil);

// Paling aman: risiko terendah, lalu minimal pembelian terendah, lalu urutan katalog.
const urutAman = (a, b) => a.risiko - b.risiko || a.minimal_nominal - b.minimal_nominal || a.urutan - b.urutan;
const pertamaJenis = (daftar, jenis) => [...daftar].sort((a, b) => a.urutan - b.urutan).find((p) => p.jenis === jenis) || null;

// Memilih satu Produk untuk kartu. jenis: jenis_produk dari tool (boleh kosong atau tidak dikenal).
// status 'ok', atau 'di_atas_profil' jika jenis yang diminta melebihi Profil Risiko (diganti Produk paling aman yang boleh).
export function pilihProduk({ katalog, profil, jenis = null }) {
  const boleh = katalog.filter((p) => produkBoleh(p, profil));
  if (!boleh.length) throw new Error('Katalog tidak punya Produk untuk Profil Risiko ini.');
  const diminta = JENIS_DIMINTA.includes(jenis) ? jenis : null;
  const bawaan = pertamaJenis(boleh, BAWAAN[profil] || 'reksadana_pu') || [...boleh].sort(urutAman)[0];
  if (!diminta || diminta === 'reksadana') return { produk: bawaan, status: 'ok', diminta };
  const cocok = pertamaJenis(katalog, diminta);
  if (!cocok) return { produk: bawaan, status: 'ok', diminta };
  if (produkBoleh(cocok, profil)) return { produk: cocok, status: 'ok', diminta };
  return { produk: [...boleh].sort(urutAman)[0], status: 'di_atas_profil', diminta, risiko_diminta: Number(cocok.risiko) };
}

const SEPULUH_RIBU = 10000;

// Pembelian Demo memakai Kantong Investasi dulu, sisanya dari Saldo Bebas (sama dengan beli_produk_demo di database).
export function sumberDana({ nominal, kantongInvestasi = 0 }) {
  const n = Number(nominal);
  const dari_kantong = Math.min(n, Math.max(0, Number(kantongInvestasi) || 0));
  return { dari_kantong, dari_saldo_bebas: n - dari_kantong };
}

// Nominal saran Pembelian Demo (spec 5.7, keputusan Q7). Dana tersedia = Kantong Investasi + (Saldo Bebas − 1× Pengeluaran
// Bulanan, paling kecil 0). Ada Rencana diterapkan: min(pos Investasi Rencana terakhir, dana tersedia).
// Belum ada: Kantong Investasi + 20% × (Saldo Bebas − 1× Pengeluaran Bulanan, paling kecil 0). Dibulatkan ke bawah ke kelipatan 10.000.
// posInvestasi: angka jika ada Rencana yang diterapkan, null jika belum ada. kantongInvestasi: isi Kantong Investasi (0 jika belum ada).
export function nominalSaran({ saldoBebas, kantongInvestasi = 0, pengeluaranBulanan, posInvestasi = null, minimal }) {
  const saldo = Number(saldoBebas);
  const kantong = Math.max(0, Number(kantongInvestasi) || 0);
  const min = Number(minimal);
  if (saldo + kantong < min) return { ok: false, alasan: 'saldo_bebas_kurang' };
  const ruang = Math.max(0, saldo - Number(pengeluaranBulanan));
  const tersedia = kantong + ruang;
  if (tersedia <= 0) return { ok: false, alasan: 'cadangan_sebulan' };
  const adaRencana = posInvestasi !== null && posInvestasi !== undefined;
  const dasar = adaRencana ? Math.min(Number(posInvestasi), tersedia) : kantong + Math.floor((ruang * 20) / 100);
  const nominal = Math.floor(dasar / SEPULUH_RIBU) * SEPULUH_RIBU;
  if (nominal < min) return { ok: false, alasan: 'di_bawah_minimal' };
  return { ok: true, nominal, dasar: adaRencana ? 'rencana' : 'saldo_bebas', ...sumberDana({ nominal, kantongInvestasi: kantong }) };
}

const RIBU = 1000;
const MAKS_NOMINAL = 10000000000;

// Nominal yang diedit Nasabah di kartu Pembelian Demo: dibulatkan ke bawah ke kelipatan 1.000, lalu divalidasi.
// Paling banyak Saldo Bebas + Kantong Investasi (Kantong Investasi dipakai dulu saat dibeli).
export function periksaNominalBeli({ nominal, minimal, saldoBebas = null, kantongInvestasi = 0 }) {
  const n = typeof nominal === 'string' && /^\d+$/.test(nominal.trim()) ? Number(nominal.trim()) : nominal;
  if (!Number.isSafeInteger(n) || n <= 0 || n > MAKS_NOMINAL) return { ok: false, pesan: 'Isi nominal dengan angka rupiah tanpa desimal.' };
  const bulat = Math.floor(n / RIBU) * RIBU;
  if (bulat < Number(minimal)) return { ok: false, pesan: `Minimal pembelian Produk ini ${rp(minimal)}.` };
  if (saldoBebas !== null && saldoBebas !== undefined) {
    const kantong = Math.max(0, Number(kantongInvestasi) || 0);
    const maks = Number(saldoBebas) + kantong;
    if (bulat > maks) return { ok: false, pesan: kantong > 0 ? `Nominal melebihi Saldo Bebas ditambah Kantong Investasi ${rp(maks)}.` : `Nominal melebihi Saldo Bebas ${rp(saldoBebas)}.` };
  }
  return { ok: true, nominal: bulat };
}

const SEPEKAN_MS = 7 * 24 * 60 * 60 * 1000;

// Penawaran tanpa diminta (Momen 2, 3, 4): tidak ada sama sekali jika sakelar dimatikan, dan paling banyak 1 per 7 hari.
// terakhir: created_at penawaran tanpa diminta terakhir (momen selain 'ditanya'), atau null.
export function bolehTawaranProaktif({ tawaranProaktif, terakhir, now }) {
  if (tawaranProaktif === false) return { boleh: false, alasan: 'dimatikan' };
  if (terakhir && now.getTime() - new Date(terakhir).getTime() < SEPEKAN_MS) return { boleh: false, alasan: 'batas_mingguan' };
  return { boleh: true, alasan: null };
}

// Momen 3 dicek ulang saat notifikasi dibuka: Profil Risiko atau sakelar bisa berubah sejak tombol demo ditekan.
// produk: Produk yang dipilih saat penawaran dibuat (null jika sudah tidak ada di katalog).
// Mengembalikan { tampil: true, produk, diganti } atau { tampil: false, sebab: 'dimatikan' | 'tidak_ada_produk' }.
export function penawaranSaatDibuka({ produk, katalog, profil, tawaranProaktif }) {
  if (tawaranProaktif === false) return { tampil: false, sebab: 'dimatikan' };
  if (produk && produkBoleh(produk, profil)) return { tampil: true, produk, diganti: false };
  try {
    return { tampil: true, produk: pilihProduk({ katalog, profil }).produk, diganti: true };
  } catch {
    return { tampil: false, sebab: 'tidak_ada_produk' };
  }
}
