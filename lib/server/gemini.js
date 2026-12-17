// Membaca foto struk dengan Gemini (generateContent + inline_data + responseSchema). Hanya membaca:
// angka disusun dan divalidasi lib/struk.js, uang berubah hanya lewat Aksi Tertunda (ADR 0007, 0008).
// API key hanya ada di env server. Foto tidak disimpan.
import { DAFTAR_KATEGORI } from '../kategori';

const BASE = 'https://generativelanguage.googleapis.com/v1beta/models/';
// Model utama lalu cadangan. Gemini kadang menjawab 503 ("high demand") atau sangat lambat untuk satu model,
// jadi model berikutnya dicoba. Model Flash-Lite dipilih karena membaca struk dalam beberapa detik.
export function daftarModel() {
  const cadangan = (process.env.GEMINI_FALLBACK_MODELS ?? 'gemini-3.1-flash-lite,gemini-flash-lite-latest').split(',');
  const semua = [process.env.GEMINI_MODEL || 'gemini-3.5-flash-lite', ...cadangan].map((m) => m.trim()).filter(Boolean);
  return semua.filter((m, i) => semua.indexOf(m) === i);
}
// Batas waktu satu percobaan dan seluruh percobaan (route punya maxDuration 60 detik).
const BATAS_PERCOBAAN_MS = 20000;
const BATAS_TOTAL_MS = 50000;
const SISA_MINIMAL_MS = 5000;
// Tingkat thinking. Default 'minimal' supaya struk terbaca dalam beberapa detik (dengan thinking bawaan, model Flash
// terbaru bisa butuh lebih dari 30 detik). Kosong = bawaan model. gemini-3.8-flash tidak mendukung 'minimal' (pakai 'low').
const tingkatThinking = () => process.env.GEMINI_THINKING_LEVEL ?? 'minimal';
const GAGAL = 'Struk gagal dibaca. Coba lagi.';
const SIBUK = 'Pembaca struk sedang sibuk. Coba lagi sebentar lagi.';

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

// Satu percobaan ke satu model. { ok: true, data } atau { ok: false, sebab, sibuk, berhenti }.
async function cobaModel(model, foto, fetchFn, batasMs) {
  const thinking = tingkatThinking();
  let res;
  try {
    res = await fetchFn(`${BASE}${encodeURIComponent(model)}:generateContent`, {
      method: 'POST',
      signal: AbortSignal.timeout(batasMs),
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
    const timeout = !!e && (e.name === 'TimeoutError' || e.name === 'AbortError');
    return { ok: false, sebab: timeout ? 'timeout' : `tidak terjangkau (${e && e.message})`, sibuk: timeout };
  }
  if (!res.ok) {
    // 401/403: key salah atau tidak berizin, model lain pasti ditolak juga.
    return { ok: false, sebab: `HTTP ${res.status}`, sibuk: res.status === 429 || res.status === 503, berhenti: res.status === 401 || res.status === 403 };
  }
  try {
    const j = await res.json();
    return { ok: true, data: JSON.parse(j.candidates[0].content.parts.map((p) => p.text || '').join('')) };
  } catch {
    return { ok: false, sebab: 'jawaban tidak bisa dibaca' };
  }
}

// foto: { mime, data } dengan data base64 tanpa awalan data:. Mencoba daftarModel() berurutan dalam batas waktu total.
// Mengembalikan objek JSON sesuai SKEMA_STRUK (belum divalidasi), atau melempar GagalBaca { status, message }:
// 503 jika model terakhir yang dicoba sibuk atau lambat, 502 untuk kegagalan lain.
export async function bacaStruk(foto, { fetchFn = fetch, sekarang = Date.now } = {}) {
  const mulai = sekarang();
  let sibuk = false;
  for (const model of daftarModel()) {
    const sisa = BATAS_TOTAL_MS - (sekarang() - mulai);
    if (sisa < SISA_MINIMAL_MS) break;
    const hasil = await cobaModel(model, foto, fetchFn, Math.min(BATAS_PERCOBAAN_MS, sisa));
    if (hasil.ok) return hasil.data;
    console.error(`[struk] ${model} gagal: ${hasil.sebab}`);
    sibuk = !!hasil.sibuk;
    if (hasil.berhenti) break;
  }
  throw sibuk ? new GagalBaca(503, SIBUK) : new GagalBaca(502, GAGAL);
}
