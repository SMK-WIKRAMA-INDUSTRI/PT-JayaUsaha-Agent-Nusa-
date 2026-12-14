import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { bacaStruk, geminiSiap } from '../lib/server/gemini';

const jawab = (status, body) => vi.fn().mockResolvedValue(new Response(typeof body === 'string' ? body : JSON.stringify(body), { status }));
const isi = { adalah_struk: true, toko: 'Indomaret', tanggal: '2026-12-09', barang: [{ nama: 'Roti', harga: 20000, kategori: 'makan' }], diskon: 0, pajak: 0, total: 20000 };

beforeEach(() => {
  process.env.GEMINI_API_KEY = 'kunci-tes';
  delete process.env.GEMINI_MODEL;
  delete process.env.GEMINI_THINKING_LEVEL;
});
afterEach(() => {
  delete process.env.GEMINI_API_KEY;
});

describe('geminiSiap', () => {
  it('bergantung pada GEMINI_API_KEY', () => {
    expect(geminiSiap()).toBe(true);
    delete process.env.GEMINI_API_KEY;
    expect(geminiSiap()).toBe(false);
  });
});

describe('bacaStruk', () => {
  it('mengirim foto inline dengan skema JSON dan mengembalikan hasil yang sudah di-parse', async () => {
    const fetchFn = jawab(200, { candidates: [{ content: { parts: [{ text: JSON.stringify(isi) }] } }] });
    await expect(bacaStruk({ mime: 'image/jpeg', data: 'QUJD' }, { fetchFn })).resolves.toEqual(isi);
    const [url, init] = fetchFn.mock.calls[0];
    expect(url).toBe('https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash:generateContent');
    expect(init.headers['x-goog-api-key']).toBe('kunci-tes');
    const body = JSON.parse(init.body);
    expect(body.contents[0].parts[0]).toEqual({ inline_data: { mime_type: 'image/jpeg', data: 'QUJD' } });
    expect(body.generationConfig.responseMimeType).toBe('application/json');
    expect(body.generationConfig.responseSchema.required).toEqual(['adalah_struk', 'barang', 'total']);
    expect(body.generationConfig.thinkingConfig).toEqual({ thinkingLevel: 'minimal' });
  });
  it('GEMINI_THINKING_LEVEL mengganti tingkat thinking, kosong memakai default model', async () => {
    const ok = () => jawab(200, { candidates: [{ content: { parts: [{ text: '{}' }] } }] });
    process.env.GEMINI_THINKING_LEVEL = 'low';
    let fetchFn = ok();
    await bacaStruk({ mime: 'image/png', data: 'QQ==' }, { fetchFn });
    expect(JSON.parse(fetchFn.mock.calls[0][1].body).generationConfig.thinkingConfig).toEqual({ thinkingLevel: 'low' });
    process.env.GEMINI_THINKING_LEVEL = '';
    fetchFn = ok();
    await bacaStruk({ mime: 'image/png', data: 'QQ==' }, { fetchFn });
    expect(JSON.parse(fetchFn.mock.calls[0][1].body).generationConfig.thinkingConfig).toBeUndefined();
  });
  it('memakai GEMINI_MODEL jika diisi', async () => {
    process.env.GEMINI_MODEL = 'gemini-lain';
    const fetchFn = jawab(200, { candidates: [{ content: { parts: [{ text: '{}' }] } }] });
    await bacaStruk({ mime: 'image/png', data: 'QQ==' }, { fetchFn });
    expect(fetchFn.mock.calls[0][0]).toContain('/models/gemini-lain:generateContent');
  });
  it('429 menjadi pesan sibuk', async () => {
    await expect(bacaStruk({ mime: 'image/jpeg', data: 'QQ==' }, { fetchFn: jawab(429, {}) })).rejects.toMatchObject({
      status: 429,
      message: 'Pembaca struk sedang sibuk. Coba lagi sebentar lagi.'
    });
  });
  it('HTTP gagal, jawaban rusak, atau jaringan putus menjadi 502', async () => {
    const harap = { status: 502, message: 'Struk gagal dibaca. Coba lagi.' };
    await expect(bacaStruk({ mime: 'image/jpeg', data: 'QQ==' }, { fetchFn: jawab(500, {}) })).rejects.toMatchObject(harap);
    await expect(bacaStruk({ mime: 'image/jpeg', data: 'QQ==' }, { fetchFn: jawab(200, { candidates: [] }) })).rejects.toMatchObject(harap);
    await expect(bacaStruk({ mime: 'image/jpeg', data: 'QQ==' }, { fetchFn: vi.fn().mockRejectedValue(new Error('fetch failed')) })).rejects.toMatchObject(harap);
  });
});
