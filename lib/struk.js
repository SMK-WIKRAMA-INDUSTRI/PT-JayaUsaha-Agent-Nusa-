// Struk (spec 2026-12-10-scan-struk): menyusun hasil baca foto menjadi rincian per Kategori Belanja.
// Angka pembagian dihitung di sini (kode), bukan oleh model vision (ADR 0002, 0008).
import { fmtTanggal, fmtWaktu, rp } from './format';
import { DAFTAR_KATEGORI, KATEGORI_BELANJA, labelKategori } from './kategori';
import { SEBAB_BATAL } from './pengeluaran';

export const MAKS_TOTAL = 100000000;
const MAKS_TOKO = 60;
const MAKS_NAMA = 40;
const MAKS_BARANG = 50;
const MAKS_CATATAN = 200;

const BUKAN_STRUK = 'Foto ini sepertinya bukan struk belanja.';
const TIDAK_TERBACA = 'Struk tidak terbaca jelas. Coba foto ulang dengan cahaya cukup.';
const TOTAL_TIDAK_TERBACA = 'Total struk tidak terbaca.';

const gagal = (pesan) => ({ ok: false, pesan });
const bersih = (s, n) => String(s ?? '').replace(/\s+/g, ' ').trim().slice(0, n);
const angka = (v) => (typeof v === 'string' && /^\d+$/.test(v.trim()) ? Number(v.trim()) : v);
const bulatPositif = (n) => Number.isSafeInteger(n) && n > 0;
const kategoriValid = (k) => typeof k === 'string' && Object.hasOwn(KATEGORI_BELANJA, k);

function tanggalValid(s) {
  if (typeof s !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(s)) return null;
  const d = new Date(s + 'T00:00:00Z');
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s ? s : null;
}

export const catatanRincian = (tanggal, barang) =>
  `${tanggal ? `Struk ${fmtTanggal(tanggal)}` : 'Struk'}: ${barang.join(', ')}`.slice(0, MAKS_CATATAN);

// Membagi total sesuai bobot. Jumlah hasil selalu sama dengan total: dibulatkan ke bawah, lalu sisa rupiah
// diberikan ke sisa pembagian terbesar (seri: urutan lebih awal). BigInt supaya total × bobot tetap tepat.
export function bagiProporsional(total, bobot) {
  const t = BigInt(total);
  const jumlah = bobot.reduce((s, b) => s + BigInt(b), 0n);
  const hasil = bobot.map((b) => Number((t * BigInt(b)) / jumlah));
  const sisaBagi = bobot.map((b, i) => ({ i, r: (t * BigInt(b)) % jumlah }));
  sisaBagi.sort((a, b) => (a.r === b.r ? a.i - b.i : a.r > b.r ? -1 : 1));
  let sisa = total - hasil.reduce((s, x) => s + x, 0);
  for (let k = 0; sisa > 0; k++, sisa--) hasil[sisaBagi[k % sisaBagi.length].i]++;
  return hasil;
}

// hasil: JSON dari model vision (lib/server/gemini.js). Mengembalikan { ok, data } atau { ok: false, pesan }.
export function susunStruk(hasil) {
  if (!hasil || typeof hasil !== 'object' || hasil.adalah_struk !== true) return gagal(BUKAN_STRUK);
  if (!Array.isArray(hasil.barang) || !hasil.barang.length) return gagal(BUKAN_STRUK);
  const barang = hasil.barang
    .slice(0, MAKS_BARANG)
    .map((b) => ({
      nama: bersih(b && b.nama, MAKS_NAMA),
      harga: angka(b && b.harga),
      kategori: kategoriValid(b && b.kategori) ? b.kategori : 'lainnya'
    }))
    .filter((b) => b.nama && bulatPositif(b.harga) && b.harga <= MAKS_TOTAL);
  if (!barang.length) return gagal(TIDAK_TERBACA);
  const total = angka(hasil.total);
  if (!bulatPositif(total) || total > MAKS_TOTAL) return gagal(TOTAL_TIDAK_TERBACA);

  const tanggal = tanggalValid(hasil.tanggal);
  const kelompok = DAFTAR_KATEGORI.map((k) => ({ kategori: k, item: barang.filter((b) => b.kategori === k) })).filter((g) => g.item.length);
  const nominal = bagiProporsional(total, kelompok.map((g) => g.item.reduce((s, b) => s + b.harga, 0)));
  const rincian = kelompok
    .map((g, i) => {
      const nama = g.item.map((b) => b.nama);
      return { kategori: g.kategori, nominal: nominal[i], barang: nama, catatan: catatanRincian(tanggal, nama) };
    })
    .filter((r) => r.nominal > 0);

  return { ok: true, data: { toko: bersih(hasil.toko, MAKS_TOKO) || 'Struk belanja', tanggal, total, rincian } };
}

const RINCIAN_SALAH = 'Rincian struk tidak valid.';

// Edit dari Kartu Struk. baru: [{ kategori, nominal }] dengan urutan dan jumlah sama dengan data.rincian
// (barang ikut baris asalnya). Kategori yang sama digabung, total dihitung ulang dari rincian.
export function periksaRincian(data, baru) {
  if (!data || !Array.isArray(data.rincian) || !Array.isArray(baru) || baru.length !== data.rincian.length) return gagal(RINCIAN_SALAH);
  const baris = [];
  for (let i = 0; i < baru.length; i++) {
    const r = baru[i];
    if (!r || !kategoriValid(r.kategori)) return gagal(RINCIAN_SALAH);
    const nominal = angka(r.nominal);
    if (!bulatPositif(nominal)) return gagal('Nominal setiap kategori harus lebih dari 0.');
    baris.push({ kategori: r.kategori, nominal, barang: data.rincian[i].barang });
  }
  const rincian = DAFTAR_KATEGORI.map((k) => baris.filter((b) => b.kategori === k))
    .filter((g) => g.length)
    .map((g) => {
      const barang = g.flatMap((b) => b.barang);
      return { kategori: g[0].kategori, nominal: g.reduce((s, b) => s + b.nominal, 0), barang, catatan: catatanRincian(data.tanggal, barang) };
    });
  const total = rincian.reduce((s, r) => s + r.nominal, 0);
  if (total > MAKS_TOTAL) return gagal(`Total struk paling banyak ${rp(MAKS_TOTAL)}.`);
  return { ok: true, data: { ...data, total, rincian } };
}

const daftarRincian = (d) => d.rincian.map((r) => `${labelKategori(r.kategori)} ${rp(r.nominal)}`).join(', ');

export const judulStruk = (d) => `${rp(d.total)} – Struk ${d.toko}${d.tanggal ? ` (${fmtTanggal(d.tanggal)})` : ''}`;

export function renderKartuStruk(d) {
  return [
    'KARTU STRUK',
    `Catat ${judulStruk(d)}?`,
    'Rincian: ' + d.rincian.map((r) => `${labelKategori(r.kategori)} ${rp(r.nominal)} (${r.barang.join(', ')})`).join('; '),
    'Belum tercatat. Nasabah bisa mengubah kategori atau nominal di kartu, lalu menekan Catat atau menjawab "ya" untuk mencatatnya, atau menekan Batal.'
  ].join('\n');
}

export function renderStrukDicatat(d, saldoBebas, waktu) {
  const saldo = saldoBebas === null || saldoBebas === undefined ? '' : ` Saldo Bebas sekarang ${rp(saldoBebas)}.`;
  return `Struk dicatat (${fmtWaktu(waktu)}): ${judulStruk(d)}, menjadi ${d.rincian.length} Transaksi: ${daftarRincian(d)}.${saldo}`;
}

export const renderStrukBatal = (d, sebab, waktu) =>
  `Struk ${judulStruk(d)} dibatalkan (${fmtWaktu(waktu)}) ${SEBAB_BATAL[sebab] || ''}. Belum ada yang tercatat.`.replace(' .', '.');

export const renderRincianDiubah = (d, waktu) =>
  `Nasabah mengubah rincian Struk ${d.toko} menjadi ${daftarRincian(d)} (total ${rp(d.total)}) (${fmtWaktu(waktu)}). Belum dicatat; rincian ini yang berlaku.`;
