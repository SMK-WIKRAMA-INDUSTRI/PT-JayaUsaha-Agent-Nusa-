import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { bacaStruk, daftarModel, geminiSiap } from '../lib/server/gemini';

const respons = (status, body) => new Response(typeof body === 'string' ? body : JSON.stringify(body), { status });
const isi = { adalah_struk: true, toko: 'Indomaret', tanggal: '2026-12-09', barang: [{ nama: 'Roti', harga: 20000, kategori: 'makan' }], diskon: 0, pajak: 0, total: 20000 };
const sukses = () => respons(200, { candidates: [{ content: { parts: [{ text: JSON.stringify(isi) }] } }] });
// fetch tiruan: setiap panggilan mendapat Response baru dari daftar (yang terakhir dipakai ulang).
const urutan = (...buat) => vi.fn().mockImplementation(async () => (buat.length > 1 ? buat.shift() : buat[0])());
const modelDipanggil = (fetchFn) => fetchFn.mock.calls.map(([url]) => url.match(/models\/(.+):generateContent/)[1]);
const foto = { mime: 'image/jpeg', data: 'QUJD' };

beforeEach(() => {
  process.env.GEMINI_API_KEY = 'kunci-tes';
  for (const k of ['GEMINI_MODEL', 'GEMINI_FALLBACK_MODELS', 'GEMINI_THINKING_LEVEL']) delete process.env[k];
});
afterEach(() => {
  for (const k of ['GEMINI_API_KEY', 'GEMINI_MODEL', 'GEMINI_FALLBACK_MODELS', 'GEMINI_THINKING_LEVEL']) delete process.env[k];
});

describe('geminiSiap', () => {
  it('bergantung pada GEMINI_API_KEY', () => {
    expect(geminiSiap()).toBe(true);
    delete process.env.GEMINI_API_KEY;
    expect(geminiSiap()).toBe(false);
  });
});

describe('daftarModel', () => {
  it('default: model utama lalu cadangan', () => {
    expect(daftarModel()).toEqual(['gemini-3.5-flash-lite', 'gemini-3.1-flash-lite', 'gemini-flash-lite-latest']);
  });
  it('bisa diganti lewat env, tanpa duplikat, cadangan kosong berarti tanpa cadangan', () => {
    process.env.GEMINI_MODEL = 'model-a';
    process.env.GEMINI_FALLBACK_MODELS = ' model-b , model-a,,model-c ';
    expect(daftarModel()).toEqual(['model-a', 'model-b', 'model-c']);
    process.env.GEMINI_FALLBACK_MODELS = '';
    expect(daftarModel()).toEqual(['model-a']);
  });
});

describe('bacaStruk', () => {
  it('mengirim foto inline dengan skema JSON dan mengembalikan hasil yang sudah di-parse', async () => {
    const fetchFn = urutan(sukses);
    await expect(bacaStruk(foto, { fetchFn })).resolves.toEqual(isi);
    const [url, init] = fetchFn.mock.calls[0];
    expect(url).toBe('https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent');
    expect(init.headers['x-goog-api-key']).toBe('kunci-tes');
    expect(init.signal).toBeInstanceOf(AbortSignal);
    const body = JSON.parse(init.body);
    expect(body.contents[0].parts[0]).toEqual({ inline_data: { mime_type: 'image/jpeg', data: 'QUJD' } });
    expect(body.generationConfig.responseMimeType).toBe('application/json');
    expect(body.generationConfig.responseSchema.required).toEqual(['adalah_struk', 'barang', 'total']);
    expect(body.generationConfig.thinkingConfig).toEqual({ thinkingLevel: 'minimal' });
    expect(fetchFn).toHaveBeenCalledTimes(1);
  });
  it('GEMINI_THINKING_LEVEL mengganti tingkat thinking, kosong memakai default model', async () => {
    process.env.GEMINI_THINKING_LEVEL = 'low';
    let fetchFn = urutan(sukses);
    await bacaStruk(foto, { fetchFn });
    expect(JSON.parse(fetchFn.mock.calls[0][1].body).generationConfig.thinkingConfig).toEqual({ thinkingLevel: 'low' });
    process.env.GEMINI_THINKING_LEVEL = '';
    fetchFn = urutan(sukses);
    await bacaStruk(foto, { fetchFn });
    expect(JSON.parse(fetchFn.mock.calls[0][1].body).generationConfig.thinkingConfig).toBeUndefined();
  });
  it('model sibuk (503), kuota (429), atau timeout: pindah ke model cadangan', async () => {
    const timeout = () => Promise.reject(Object.assign(new Error('aborted'), { name: 'TimeoutError' }));
    const fetchFn = urutan(() => respons(503, {}), timeout, sukses);
    await expect(bacaStruk(foto, { fetchFn })).resolves.toEqual(isi);
    expect(modelDipanggil(fetchFn)).toEqual(['gemini-3.5-flash-lite', 'gemini-3.1-flash-lite', 'gemini-flash-lite-latest']);
  });
  it('jawaban rusak atau error server juga pindah ke cadangan', async () => {
    const fetchFn = urutan(() => respons(200, { candidates: [] }), () => respons(500, {}), sukses);
    await expect(bacaStruk(foto, { fetchFn })).resolves.toEqual(isi);
    expect(fetchFn).toHaveBeenCalledTimes(3);
  });
  it('semua model sibuk: pesan sibuk dengan status 503', async () => {
    const fetchFn = urutan(() => respons(503, {}));
    await expect(bacaStruk(foto, { fetchFn })).rejects.toMatchObject({ status: 503, message: 'Pembaca struk sedang sibuk. Coba lagi sebentar lagi.' });
    expect(fetchFn).toHaveBeenCalledTimes(3);
  });
  it('semua model gagal bukan karena sibuk: 502', async () => {
    const harap = { status: 502, message: 'Struk gagal dibaca. Coba lagi.' };
    await expect(bacaStruk(foto, { fetchFn: urutan(() => respons(500, {})) })).rejects.toMatchObject(harap);
    await expect(bacaStruk(foto, { fetchFn: vi.fn().mockRejectedValue(new Error('fetch failed')) })).rejects.toMatchObject(harap);
  });
  it('key ditolak (401/403): langsung berhenti tanpa mencoba cadangan', async () => {
    const fetchFn = urutan(() => respons(403, {}));
    await expect(bacaStruk(foto, { fetchFn })).rejects.toMatchObject({ status: 502 });
    expect(fetchFn).toHaveBeenCalledTimes(1);
  });
  it('berhenti mencoba saat sisa waktu total hampir habis', async () => {
    let jam = 0;
    const sekarang = () => jam;
    const fetchFn = vi.fn().mockImplementation(async () => {
      jam += 24000; // setiap percobaan memakan 24 detik
      return respons(503, {});
    });
    await expect(bacaStruk(foto, { fetchFn, sekarang })).rejects.toMatchObject({ status: 503 });
    expect(fetchFn).toHaveBeenCalledTimes(2); // 0 s, 24 s; setelah 48 s sisa waktunya kurang dari batas
  });
});
