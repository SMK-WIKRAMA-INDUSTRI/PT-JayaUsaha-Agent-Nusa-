// Membaca foto struk dengan Gemini (generateContent + inline_data + responseSchema). Hanya membaca:
// angka disusun dan divalidasi lib/struk.js, uang berubah hanya lewat Aksi Tertunda (ADR 0007, 0008).
// API key hanya ada di env server. Foto tidak disimpan.
import { DAFTAR_KATEGORI } from '../kategori';

const BASE = 'https://generativelanguage.googleapis.com/v1beta/models/';
const model = () => process.env.GEMINI_MODEL || 'gemini-3.5-flash';
// Tingkat thinking. Default 'minimal' supaya struk terbaca dalam beberapa detik (dengan thinking bawaan, model Flash
// terbaru bisa butuh lebih dari 30 detik). Kosong = bawaan model. gemini-3.8-flash tidak mendukung 'minimal' (pakai 'low').
const tingkatThinking = () => process.env.GEMINI_THINKING_LEVEL ?? 'minimal';
const GAGAL = 'Struk gagal dibaca. Coba lagi.';

export const geminiSiap = () => !!process.env.GEMINI_API_KEY;

export class GagalBaca extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

export const SKEMA_STRUK = {
  type: 'OBJECT',
  properties: {
    adalah_struk: { type: 'BOOLEAN' },
    toko: { type: 'STRING' },
    tanggal: { type: 'STRING', description: 'YYYY-MM-DD, kosong jika tidak terbaca' },
    barang: {
      type: 'ARRAY',
      items: {
        type: 'OBJECT',
        properties: {
          nama: { type: 'STRING' },
          harga: { type: 'INTEGER', description: 'harga baris setelah dikali jumlah, rupiah bulat' },
          kategori: { type: 'STRING', enum: DAFTAR_KATEGORI }
        },
        required: ['nama', 'harga', 'kategori']
      }
    },
    diskon: { type: 'INTEGER' },
    pajak: { type: 'INTEGER' },
    total: { type: 'INTEGER', description: 'total yang dibayar, rupiah bulat' }
  },
  required: ['adalah_struk', 'barang', 'total']
};

export const INSTRUKSI_STRUK = [
  'Baca foto struk belanja Indonesia ini.',
  'Isi adalah_struk = false jika foto bukan struk atau nota belanja.',
  'Tulis semua angka sebagai rupiah bulat tanpa titik, koma, atau "Rp" (contoh: Rp12.500 ditulis 12500).',
  'Untuk setiap baris barang, pakai harga baris setelah dikali jumlah. Jangan masukkan baris subtotal, pajak, diskon, tunai, atau kembalian sebagai barang.',
  'total adalah jumlah akhir yang dibayar (setelah diskon dan pajak), bukan uang tunai yang diserahkan.',
  'Pilih kategori setiap barang: makan (bahan makanan, makanan pokok, makan di tempat), jajan (camilan, minuman, kopi), belanja (pakaian, barang rumah tangga tahan lama, elektronik), transportasi (bensin, parkir, tol, ojek), tagihan (listrik, pulsa, air, internet), hiburan (tiket, game, langganan hiburan), lainnya (selain itu, termasuk sabun dan perlengkapan mandi).',
  'Tanggal dalam format YYYY-MM-DD.'
].join(' ');

// foto: { mime, data } dengan data base64 tanpa awalan data:. Mengembalikan objek JSON sesuai SKEMA_STRUK
// (belum divalidasi), atau melempar GagalBaca { status, message } dengan pesan untuk Nasabah.
export async function bacaStruk(foto, { fetchFn = fetch } = {}) {
  const thinking = tingkatThinking();
  let res;
  try {
    res = await fetchFn(`${BASE}${encodeURIComponent(model())}:generateContent`, {
      method: 'POST',
      signal: AbortSignal.timeout(30000),
      headers: { 'x-goog-api-key': process.env.GEMINI_API_KEY, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [{ parts: [{ inline_data: { mime_type: foto.mime, data: foto.data } }, { text: INSTRUKSI_STRUK }] }],
        generationConfig: {
          responseMimeType: 'application/json',
          responseSchema: SKEMA_STRUK,
          temperature: 0,
          ...(thinking ? { thinkingConfig: { thinkingLevel: thinking } } : {})
        }
      })
    });
  } catch (e) {
    console.error('[struk] Gemini tidak terjangkau:', e && e.message);
    throw new GagalBaca(502, GAGAL);
  }
  if (res.status === 429) throw new GagalBaca(429, 'Pembaca struk sedang sibuk. Coba lagi sebentar lagi.');
  if (!res.ok) {
    console.error('[struk] Gemini menolak permintaan: HTTP', res.status);
    throw new GagalBaca(502, GAGAL);
  }
  try {
    const j = await res.json();
    const teks = j.candidates[0].content.parts.map((p) => p.text || '').join('');
    return JSON.parse(teks);
  } catch {
    console.error('[struk] jawaban Gemini tidak bisa dibaca');
    throw new GagalBaca(502, GAGAL);
  }
}
