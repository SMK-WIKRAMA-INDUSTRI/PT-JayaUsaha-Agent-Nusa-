import { periksaPengeluaran, renderKartuPengeluaran } from '../pengeluaran';
import { renderRingkasan } from '../ringkasan';
import { rp } from '../format';
import { nominalSaran, pilihProduk } from '../investasi';
import { renderKartuPembelian, teksBelumDisarankan, teksCatatanProfil } from '../pembelian';
import { renderLaporan } from '../portofolio';
import { muatRingkasan } from './ringkasan';
import { aksiMenunggu, judulAksi } from './aksi';
import { catatPenawaranDitanya, muatKatalog, muatKonteksInvestasi, muatLaporan, siapkanPembelian } from './investasi';

// Menjalankan satu panggilan tool (ADR 0006): tool hanya mengenali niat dan mengambil data. Server yang memvalidasi,
// menyiapkan Aksi Tertunda, dan menghitung angka. Hasil: { content: string JSON (hasil tool), card: object | null,
// tawarkan?: momen Penawaran yang boleh disisipkan route setelah baris tool }.
// ctx: { userId, sessionId, pesan } dengan pesan = pesan Nasabah giliran ini.

const hasil = (obj, card = null, extra = {}) => ({ content: JSON.stringify(obj), card, ...extra });

export const hasilGagal = () => hasil({ status: 'gagal', instruksi: 'Sampaikan bahwa sistem sedang gangguan dan minta nasabah mencoba lagi sebentar lagi.' });

// Paling banyak satu Aksi Tertunda per sesi: sisa aksi lama (jika ada) dibatalkan di sini tanpa baris PEMBARUAN.
// batalkanAksi tidak dipakai karena alat berjalan setelah penanda balasan (assistant, berisi tool_calls) dipesan
// dan sebelum baris hasil tool disisipkan: baris PEMBARUAN baru akan mendapat id di antara keduanya dan memutus
// urutan wajib "assistant tool_calls langsung diikuti pesan tool" saat prompt disusun. Sebagai gantinya, pembatalan
// dilaporkan ke model lewat field `aksi_lama_dibatalkan` di hasil tool.
async function batalkanAksiLamaDiam(admin, sessionId) {
  const lama = await aksiMenunggu(admin, sessionId);
  await admin.from('pending_actions').update({ status: 'batal', diputuskan_at: new Date().toISOString() }).eq('session_id', sessionId).eq('status', 'menunggu');
  return lama && lama.data ? judulAksi(lama) : null;
}

async function catatPengeluaran(admin, ctx, call) {
  const cek = periksaPengeluaran(call.arguments, ctx.pesan);
  if (!cek.ok && cek.alasan === 'nominal_tidak_disebut') {
    return hasil({ status: 'nominal_tidak_disebut', instruksi: 'Nominal itu tidak disebut nasabah. Tanyakan berapa nominalnya dan jangan menebak.' });
  }
  if (!cek.ok) return hasil({ status: 'data_kurang', instruksi: 'Tanyakan barang dan nominal pengeluarannya.' });

  const { data: saldo } = await admin.from('v_saldo_bebas').select('saldo_bebas').eq('user_id', ctx.userId).maybeSingle();
  if (saldo && Number(saldo.saldo_bebas) < cek.data.nominal) {
    return hasil({ status: 'saldo_bebas_kurang', saldo_bebas: rp(saldo.saldo_bebas), instruksi: 'Sampaikan bahwa Saldo Bebas tidak cukup untuk mencatat pengeluaran ini.' });
  }

  const lama = await batalkanAksiLamaDiam(admin, ctx.sessionId);
  const { data: aksi, error } = await admin
    .from('pending_actions')
    .insert({ user_id: ctx.userId, session_id: ctx.sessionId, jenis: 'catat_pengeluaran', data: cek.data })
    .select('id')
    .single();
  if (error) throw new Error(error.message);
  const info = { status: 'menunggu_konfirmasi', kartu: renderKartuPengeluaran(cek.data) };
  if (lama) info.aksi_lama_dibatalkan = lama;
  return hasil(info, { jenis: 'pengeluaran', action_id: aksi.id });
}

async function mintaRingkasan(admin, ctx) {
  const r = await muatRingkasan(admin, ctx.userId);
  // Momen Penawaran 4 (ringkasan sehat): route menyisipkan kartu Penawaran setelah baris tool jika lolos batas.
  return hasil({ status: 'ok', kartu: renderRingkasan(r) }, { jenis: 'ringkasan', data: r }, r.status === 'boros' ? {} : { tawarkan: 'ringkasan_sehat' });
}

// Momen Penawaran 1: Nasabah bertanya sendiri (spec 5.7). Produk dan nominal saran dipilih kode (lib/investasi.js).
async function mauInvestasi(admin, ctx, call) {
  let jenis = null;
  try {
    const a = JSON.parse(call.arguments || '{}');
    if (a && typeof a.jenis_produk === 'string') jenis = a.jenis_produk;
  } catch {
    /* argumen rusak = tanpa jenis */
  }
  const [katalog, k] = await Promise.all([muatKatalog(admin), muatKonteksInvestasi(admin, ctx.userId)]);
  const pilihan = pilihProduk({ katalog, profil: k.profil, jenis });
  const produk = pilihan.produk;
  const catatan = teksCatatanProfil(pilihan, k.profil);
  const saran = nominalSaran({ saldoBebas: k.saldoBebas, kantongInvestasi: k.kantongInvestasi, pengeluaranBulanan: k.pengeluaranBulanan, posInvestasi: k.posInvestasi, minimal: produk.minimal_nominal });
  if (!saran.ok) {
    const info = {
      status: 'belum_disarankan',
      produk: `${produk.nama} (${produk.institusi})`,
      alasan: teksBelumDisarankan(saran.alasan),
      instruksi: 'Jelaskan alasan ini dengan sopan, jangan menyarankan nominal, dan sarankan mengisi Dana Darurat atau menunggu Gaji berikutnya.'
    };
    if (catatan) info.catatan_profil = catatan;
    return hasil(info);
  }

  const lama = await batalkanAksiLamaDiam(admin, ctx.sessionId);
  const offer = await catatPenawaranDitanya(admin, { userId: ctx.userId, sessionId: ctx.sessionId, productId: produk.id });
  const aksi = await siapkanPembelian(admin, { userId: ctx.userId, sessionId: ctx.sessionId, produk, saran, offerId: offer.id });
  const info = { status: 'menunggu_konfirmasi', kartu: renderKartuPembelian(aksi.data) };
  if (catatan) info.catatan_profil = catatan;
  if (lama) info.aksi_lama_dibatalkan = lama;
  return hasil(info, { jenis: 'pembelian', action_id: aksi.id });
}

async function mintaLaporan(admin, ctx) {
  const l = await muatLaporan(admin, ctx.userId);
  if (!l) return hasil({ status: 'kosong', instruksi: 'Nasabah belum punya Kepemilikan. Sampaikan itu, lalu tawarkan untuk bertanya tentang investasi jika ingin.' });
  return hasil({ status: 'ok', kartu: renderLaporan(l) }, { jenis: 'laporan', data: l });
}

// pertama: hanya panggilan pertama di satu giliran yang dijalankan.
export async function jalankanAlat(admin, ctx, call, { pertama }) {
  if (!pertama) return hasil({ status: 'diabaikan', instruksi: 'Hanya satu permintaan yang diproses per giliran.' });
  if (call.name === 'catat_pengeluaran') return catatPengeluaran(admin, ctx, call);
  if (call.name === 'minta_ringkasan') return mintaRingkasan(admin, ctx);
  if (call.name === 'mau_investasi') return mauInvestasi(admin, ctx, call);
  if (call.name === 'minta_laporan') return mintaLaporan(admin, ctx);
  return hasil({ status: 'tidak_dikenal' });
}
