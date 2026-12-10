import { jenisJawaban } from '../konfirmasi';
import { judulPembelian, renderNominalDiubah, renderPembelianBatal, renderPembelianDibeli } from '../pembelian';
import { judulPengeluaran, renderPengeluaranBatal, renderPengeluaranDicatat } from '../pengeluaran';
import { judulStruk, renderRincianDiubah, renderStrukBatal, renderStrukDicatat } from '../struk';
import { tambahBaris } from './riwayat';

// Aksi Tertunda (ADR 0007). Uang berubah hanya lewat jalankan_aksi setelah Nasabah mengonfirmasi.
// Jenis: catat_pengeluaran (Tahap 3), beli_produk (Pembelian Demo, Tahap 4), catat_struk (Scan Struk).
export const KOLOM_AKSI = 'id, user_id, session_id, jenis, data, status, kedaluwarsa_at';

const TEKS = {
  catat_pengeluaran: { judul: judulPengeluaran, batal: renderPengeluaranBatal, jalan: renderPengeluaranDicatat },
  beli_produk: { judul: judulPembelian, batal: renderPembelianBatal, jalan: renderPembelianDibeli },
  catat_struk: { judul: judulStruk, batal: renderStrukBatal, jalan: renderStrukDicatat }
};
const teks = (aksi) => TEKS[aksi.jenis] || TEKS.catat_pengeluaran;

export const judulAksi = (aksi) => teks(aksi).judul(aksi.data);

export const kedaluwarsa = (aksi, now = new Date()) => new Date(aksi.kedaluwarsa_at) <= now;

export async function aksiMenunggu(admin, sessionId) {
  const { data } = await admin.from('pending_actions').select(KOLOM_AKSI).eq('session_id', sessionId).eq('status', 'menunggu').maybeSingle();
  return data || null;
}

// Pesan pembaruan di akhir sesi. Mengembalikan barisnya (untuk dikirim ke browser) atau null jika gagal.
async function tambahPembaruan(admin, aksi, content) {
  try {
    return await tambahBaris(admin, { sessionId: aksi.session_id, userId: aksi.user_id, role: 'pembaruan', content });
  } catch (e) {
    console.error('[aksi] pesan pembaruan gagal disimpan:', e && e.message);
    return null;
  }
}

// sebab: 'nasabah' | 'topik_lain' | 'kedaluwarsa' | 'saldo_kurang' | 'diganti' | 'di_atas_profil' | 'di_bawah_minimal' |
// 'produk_tidak_ada' | 'penawaran_tidak_ada' | 'gagal'. Mengembalikan baris pembaruan,
// atau null jika aksi sudah diputuskan di tempat lain (tombol di tab lain) sehingga tidak ada yang dibatalkan.
export async function batalkanAksi(admin, aksi, sebab) {
  const now = new Date().toISOString();
  const { data } = await admin.from('pending_actions').update({ status: 'batal', diputuskan_at: now }).eq('id', aksi.id).eq('status', 'menunggu').select('id');
  if (!data || !data.length) return null;
  return tambahPembaruan(admin, aksi, teks(aksi).batal(aksi.data, sebab, now));
}

// Sumber dana Pembelian Demo yang baru dijalankan: potongan Kantong Investasi yang ditautkan beli_produk_demo ke Transaksi,
// sisanya dari Saldo Bebas. null jika gagal dibaca (pembaruan tanpa kalimat sumber dana).
async function muatSumberPembelian(admin, userId, txId, nominal) {
  if (!txId) return null;
  try {
    const [{ data: gerak, error: gErr }, { data: kantong, error: kErr }] = await Promise.all([
      admin.from('pocket_movements').select('nominal').eq('user_id', userId).eq('transaction_id', txId),
      admin.from('v_saldo_kantong').select('saldo').eq('user_id', userId).eq('jenis', 'investasi').maybeSingle()
    ]);
    if (gErr || kErr) return null;
    const dari_kantong = -gerak.reduce((s, g) => s + Number(g.nominal), 0);
    return { dari_kantong, dari_saldo_bebas: Number(nominal) - dari_kantong, kantong_sekarang: kantong ? Number(kantong.saldo) : 0 };
  } catch {
    return null;
  }
}

// Menjalankan aksi (error dari Postgres dilempar apa adanya untuk failDb). Mengembalikan baris pembaruan.
// Data dibaca ulang dulu, supaya nominal Pembelian Demo yang baru diedit di kartu ikut tertulis di pembaruan.
export async function jalankanAksi(admin, aksi) {
  const { data: txId, error } = await admin.rpc('jalankan_aksi', { p_user: aksi.user_id, p_aksi: aksi.id });
  if (error) throw new Error(error.message);
  // Uang sudah berubah: kegagalan membaca data hanya menghilangkan kalimat saldo di pembaruan.
  const [{ data: saldo }, { data: terbaru }] = await Promise.all([
    admin.from('v_saldo_bebas').select('saldo_bebas').eq('user_id', aksi.user_id).maybeSingle(),
    admin.from('pending_actions').select('data').eq('id', aksi.id).maybeSingle()
  ]);
  const data = (terbaru && terbaru.data) || aksi.data;
  const sumber = aksi.jenis === 'beli_produk' ? await muatSumberPembelian(admin, aksi.user_id, txId, data.nominal) : null;
  return tambahPembaruan(admin, aksi, teks(aksi).jalan(data, saldo ? Number(saldo.saldo_bebas) : null, new Date().toISOString(), sumber));
}

// Menyimpan data aksi yang diedit Nasabah di kartu. Baris kartu lama tidak diubah (prefix cache); perubahan
// dicatat sebagai pesan pembaruan. Mengembalikan data aksi terbaru, atau null jika aksi sudah tidak menunggu.
async function simpanDataAksi(admin, aksi, data, pembaruan) {
  const { data: rows } = await admin.from('pending_actions').update({ data }).eq('id', aksi.id).eq('status', 'menunggu').select('id');
  if (!rows || !rows.length) return null;
  await tambahPembaruan(admin, aksi, pembaruan);
  return data;
}

// Nasabah mengubah nominal Pembelian Demo di kartu.
export function ubahNominalAksi(admin, aksi, nominal) {
  const data = { ...aksi.data, nominal };
  return simpanDataAksi(admin, aksi, data, renderNominalDiubah(data, new Date().toISOString()));
}

// Nasabah mengubah rincian Kartu Struk. data sudah divalidasi periksaRincian.
export const ubahRincianAksi = (admin, aksi, data) => simpanDataAksi(admin, aksi, data, renderRincianDiubah(data, new Date().toISOString()));

// Kode error Postgres yang berarti aksi harus dibatalkan (bukan sekadar gagal sementara).
export function sebabGagal(msg) {
  if (msg.includes('SALDO_BEBAS_KURANG')) return 'saldo_kurang';
  if (msg.includes('AKSI_KEDALUWARSA')) return 'kedaluwarsa';
  if (msg.includes('PRODUK_DI_ATAS_PROFIL')) return 'di_atas_profil';
  if (msg.includes('NOMINAL_DI_BAWAH_MINIMAL')) return 'di_bawah_minimal';
  if (msg.includes('PRODUK_TIDAK_ADA')) return 'produk_tidak_ada';
  if (msg.includes('PENAWARAN_TIDAK_ADA')) return 'penawaran_tidak_ada';
  return null;
}

// Jawaban "ya" di chat tidak punya tombol untuk mencoba lagi: error apa pun membatalkan aksi dengan baris pembaruan
// (sebab 'gagal' jika tidak dipetakan), supaya aksi tidak menunggu diam-diam. Kecuali aksi sudah diputuskan di tempat lain.
export function sebabGagalJawaban(msg) {
  if (msg.includes('AKSI_SUDAH_DIPUTUSKAN')) return null;
  return sebabGagal(msg) || 'gagal';
}

// Jawaban Nasabah di giliran berikutnya: "ya" menjalankan aksi, selain itu membatalkannya (spec 5.5).
// Mengembalikan baris pembaruan yang disisipkan, atau null.
export async function putuskanDariJawaban(admin, aksi, pesan) {
  if (kedaluwarsa(aksi)) return batalkanAksi(admin, aksi, 'kedaluwarsa');
  const jawaban = jenisJawaban(pesan);
  if (jawaban !== 'ya') return batalkanAksi(admin, aksi, jawaban === 'tidak' ? 'nasabah' : 'topik_lain');
  try {
    return await jalankanAksi(admin, aksi);
  } catch (e) {
    const msg = (e && e.message) || '';
    const sebab = sebabGagalJawaban(msg);
    if (sebab === 'gagal') console.error('[aksi] gagal dijalankan:', msg);
    return sebab ? batalkanAksi(admin, aksi, sebab) : null;
  }
}
