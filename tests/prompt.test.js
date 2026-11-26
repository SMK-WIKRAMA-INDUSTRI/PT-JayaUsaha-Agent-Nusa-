import { describe, expect, it } from 'vitest';
import { createHash } from 'node:crypto';
import { SYSTEM_PROMPT_VERSION, buildPromptMessages, giliranTerbuka, mendukungInvestasi, rapikanUrutanTool, systemPromptFor, toolsFor } from '../lib/prompt';
import { dataPembelian, renderKartuPenawaran, renderNominalDiubah } from '../lib/pembelian';
import { buildSnapshot, renderSnapshot } from '../lib/snapshot';
import { CALL_RULES } from '../lib/speech';
import { KATALOG, snapshotInput } from './fixtures';

const session = { system_prompt_version: SYSTEM_PROMPT_VERSION, snapshot: buildSnapshot(snapshotInput) };
const m = (id, role, content, created_at) => ({ id, role, content, created_at });
const h1 = [m(1, 'user', 'Saldo saya berapa?', '2026-11-24T07:12:00Z')];

describe('buildPromptMessages', () => {
  it('urutan: system statis, snapshot, riwayat', () => {
    const p = buildPromptMessages({ session, history: h1, mode: 'text' });
    expect(p[0]).toEqual({ role: 'system', content: systemPromptFor(SYSTEM_PROMPT_VERSION) });
    expect(p[1]).toEqual({ role: 'system', content: renderSnapshot(session.snapshot) });
    expect(p[2]).toEqual({ role: 'user', content: '[waktu: 24 Nov 2026 14:12 WIB] Saldo saya berapa?' });
    expect(p).toHaveLength(3);
  });

  it('prompt giliran berikutnya diawali prompt giliran sebelumnya persis (prefix cache)', () => {
    const p1 = buildPromptMessages({ session, history: h1, mode: 'text' });
    const h2 = [...h1, m(2, 'assistant', 'Saldo Total Anda Rp 9.500.000.', '2026-11-24T07:12:05Z'), m(3, 'user', 'Terima kasih', '2026-11-24T07:13:00Z')];
    const p2 = buildPromptMessages({ session, history: h2, mode: 'text' });
    expect(p2.slice(0, p1.length)).toEqual(p1);
    expect(p2[3]).toEqual({ role: 'assistant', content: 'Saldo Total Anda Rp 9.500.000.' });
  });

  it('snapshot dari jsonb (urutan key berbeda) menghasilkan prompt identik', () => {
    const fromDb = { ...session, snapshot: Object.fromEntries(Object.entries(session.snapshot).reverse()) };
    expect(buildPromptMessages({ session: fromDb, history: h1, mode: 'text' })).toEqual(buildPromptMessages({ session, history: h1, mode: 'text' }));
  });

  it('mode telepon menyisipkan CALL_RULES setelah snapshot', () => {
    const text = buildPromptMessages({ session, history: h1, mode: 'text' });
    const call = buildPromptMessages({ session, history: h1, mode: 'call' });
    expect(call.slice(0, 2)).toEqual(text.slice(0, 2));
    expect(call[2]).toEqual({ role: 'system', content: CALL_RULES });
    expect(call[3]).toEqual(text[2]);
  });

  it('lampiran dan pembaruan dirender sebagai pesan system', () => {
    const p = buildPromptMessages({
      session,
      history: [m(1, 'lampiran', '[Dokumen: promo.pdf]\nPromo bulan ini', '2026-11-24T07:00:00Z'), m(2, 'pembaruan', 'Gaji masuk Rp 12.500.000', '2026-11-24T07:01:00Z')],
      mode: 'text'
    });
    expect(p[2]).toEqual({ role: 'system', content: 'LAMPIRAN DARI NASABAH\n[Dokumen: promo.pdf]\nPromo bulan ini' });
    expect(p[3]).toEqual({ role: 'system', content: 'PEMBARUAN DATA\nGaji masuk Rp 12.500.000' });
  });
});

describe('systemPromptFor', () => {
  it('melempar error untuk versi yang tidak dikenal', () => {
    expect(() => systemPromptFor(999)).toThrow();
  });
  it('system prompt statis tidak berisi tanggal (agar prefix stabil)', () => {
    expect(systemPromptFor(SYSTEM_PROMPT_VERSION)).not.toMatch(/\b\d{1,2} (Jan|Feb|Mar|Apr|Mei|Jun|Jul|Agu|Sep|Okt|Nov|Des) \d{4}\b/);
  });
});

describe('versi prompt dan kartu', () => {
  it('v1 tetap tersedia tanpa perubahan', () => {
    expect(systemPromptFor(1)).toContain('Jangan pernah mengarang nominal: sebut angka hanya jika tertulis di data. Jangan menawarkan atau merekomendasikan produk investasi tertentu.');
    expect(systemPromptFor(1).split('\n')).toHaveLength(13);
  });

  it('v2 menjelaskan Kantong, kartu, dan cara mengubah Rencana', () => {
    const p = systemPromptFor(2);
    expect(p).toContain('KARTU');
    expect(p).toContain('Saldo Bebas');
    expect(p).toContain('Terapkan');
  });

  it('pesan kartu dirender sebagai system apa adanya', () => {
    const history = [m(1, 'kartu', 'KARTU RENCANA ALOKASI (ditampilkan ke nasabah; semua angka dihitung oleh Aturan Alokasi)\nGaji masuk: Rp 1.000', '2026-11-24T07:12:00Z')];
    const p = buildPromptMessages({ session: { ...session, system_prompt_version: 2 }, history, mode: 'text' });
    expect(p[2]).toEqual({ role: 'system', content: history[0].content });
  });
});

describe('prompt v3 dengan tool', () => {
  const s3 = { system_prompt_version: 3, snapshot: buildSnapshot(snapshotInput) };
  const calls = [{ id: 'call_1', name: 'catat_pengeluaran', arguments: '{"barang":"Bakso","nominal":25000,"kategori":"jajan"}' }];
  const riwayat = [
    { id: 1, role: 'user', content: 'tadi jajan bakso 25 ribu', created_at: '2026-11-24T07:12:00Z' },
    { id: 2, role: 'assistant', content: '', tool: { calls }, created_at: '2026-11-24T07:12:01Z' },
    { id: 3, role: 'tool', content: '{"status":"menunggu_konfirmasi"}', tool: { id: 'call_1', name: 'catat_pengeluaran' }, created_at: '2026-11-24T07:12:02Z' },
    { id: 4, role: 'assistant', content: 'Catat Rp 25.000 untuk Bakso?', created_at: '2026-11-24T07:12:03Z' }
  ];

  it('assistant dengan tool call dan hasil tool dirender format OpenAI', () => {
    const p = buildPromptMessages({ session: s3, history: riwayat });
    expect(p[3]).toEqual({
      role: 'assistant',
      content: '',
      tool_calls: [{ id: 'call_1', type: 'function', function: { name: 'catat_pengeluaran', arguments: calls[0].arguments } }]
    });
    expect(p[4]).toEqual({ role: 'tool', tool_call_id: 'call_1', content: '{"status":"menunggu_konfirmasi"}' });
    expect(p[5]).toEqual({ role: 'assistant', content: 'Catat Rp 25.000 untuk Bakso?' });
  });

  it('versi 3 punya tool, versi lama tidak', () => {
    expect(toolsFor(3).map((t) => t.function.name)).toEqual(['catat_pengeluaran', 'minta_ringkasan']);
    expect(toolsFor(1)).toBeNull();
    expect(toolsFor(2)).toBeNull();
  });

  it('teks system prompt v1 dan v2 tidak berubah (prefix sesi lama)', () => {
    expect(systemPromptFor(1)).toMatch(/^Kamu adalah Agent Nusa, asisten virtual customer service Bank Nusa \(bank fiktif untuk demo\)\.\n/);
    expect(systemPromptFor(2)).toContain('Angka Rencana Alokasi dihitung oleh Aturan Alokasi bank');
    expect(systemPromptFor(2)).not.toContain('catat_pengeluaran');
    expect(systemPromptFor(3)).toContain('catat_pengeluaran');
  });
});

describe('prompt v4: Penawaran, Pembelian Demo, dan Laporan Portofolio', () => {
  const sha = (s) => createHash('sha256').update(s).digest('hex');

  it('teks v1 sampai v3 dan tool v3 tidak berubah satu byte pun (prefix sesi lama)', () => {
    expect(sha(systemPromptFor(1))).toBe('312c7ae0d1088e72f1c5f009695d42e2048765e4b02c8ea905e1334d27cf0fd6');
    expect(sha(systemPromptFor(2))).toBe('75df31dee836acb14c7b79e3c6dadecd5735c239e0bddd7e16153add3b364801');
    expect(sha(systemPromptFor(3))).toBe('3c09403e5a91ecf34e322b4a9a29b60b5cfa3d30e9bf4f408f99e62ad601922a');
    expect(sha(JSON.stringify(toolsFor(3)))).toBe('cf9263173ce65193508164e5e4ec3647c4058a99309ceee0f06c1b5a0057afa2');
  });

  it('sesi baru memakai v4: tool v3 yang sama persis ditambah mau_investasi dan minta_laporan', () => {
    expect(SYSTEM_PROMPT_VERSION).toBe(4);
    expect(toolsFor(4).map((t) => t.function.name)).toEqual(['catat_pengeluaran', 'minta_ringkasan', 'mau_investasi', 'minta_laporan']);
    expect(JSON.stringify(toolsFor(4).slice(0, 2))).toBe(JSON.stringify(toolsFor(3)));
    expect(toolsFor(4)[2].function.parameters.properties.jenis_produk.enum).toEqual([
      'deposito',
      'reksadana',
      'reksadana_pu',
      'reksadana_pt',
      'reksadana_saham',
      'reksadana_properti',
      'saham',
      'crypto'
    ]);
  });

  it('hanya sesi v4 yang mendukung investasi', () => {
    expect([1, 2, 3, 4].map(mendukungInvestasi)).toEqual([false, false, false, true]);
  });

  it('v4 mengganti larangan investasi dengan aturan kartu Penawaran dan tidak berisi tanggal', () => {
    const p = systemPromptFor(4);
    expect(p).toContain('mau_investasi');
    expect(p).toContain('minta_laporan');
    expect(p).toContain('KARTU PENAWARAN');
    expect(p).toContain('KARTU PEMBELIAN DEMO');
    expect(p).not.toContain('Jangan menawarkan atau merekomendasikan produk investasi tertentu');
    expect(p).not.toMatch(/\b\d{1,2} (Jan|Feb|Mar|Apr|Mei|Jun|Jul|Agu|Sep|Okt|Nov|Des) \d{4}\b/);
  });

  it('riwayat v4 dengan tool mau_investasi, kartu Penawaran, dan pembaruan dirender deterministik', () => {
    const s4 = { system_prompt_version: 4, snapshot: buildSnapshot(snapshotInput) };
    const rdpu = KATALOG.find((p) => p.id === 'p-rdpu');
    const d = dataPembelian(rdpu, { ok: true, nominal: 3070000, dasar: 'saldo_bebas' }, 'o1');
    const kartu = renderKartuPenawaran(rdpu, 'ringkasan_sehat', '2026-11-24T07:12:02Z');
    const riwayat = [
      { id: 1, role: 'user', content: 'aku mau coba reksadana', created_at: '2026-11-24T07:12:00Z' },
      { id: 2, role: 'assistant', content: '', tool: { calls: [{ id: 'c1', name: 'mau_investasi', arguments: '{"jenis_produk":"reksadana"}' }] }, created_at: '2026-11-24T07:12:01Z' },
      { id: 3, role: 'tool', content: '{"status":"menunggu_konfirmasi"}', tool: { id: 'c1', name: 'mau_investasi' }, card: { jenis: 'pembelian', action_id: 'a1' }, created_at: '2026-11-24T07:12:02Z' },
      { id: 4, role: 'pembaruan', content: renderNominalDiubah({ ...d, nominal: 500000 }, '2026-11-24T07:13:00Z'), created_at: '2026-11-24T07:13:00Z' },
      { id: 5, role: 'kartu', content: kartu, card: { jenis: 'penawaran', offer_id: 'o2' }, created_at: '2026-11-24T07:14:00Z' }
    ];
    const p = buildPromptMessages({ session: s4, history: riwayat });
    expect(p[3].tool_calls[0].function).toEqual({ name: 'mau_investasi', arguments: '{"jenis_produk":"reksadana"}' });
    expect(p[4]).toEqual({ role: 'tool', tool_call_id: 'c1', content: '{"status":"menunggu_konfirmasi"}' });
    expect(p[5]).toEqual({
      role: 'system',
      content: 'PEMBARUAN DATA\nNasabah mengubah nominal Pembelian Demo Reksadana Pasar Uang Nusa menjadi Rp 500.000 (24 Nov 2026 14:13 WIB). Belum dibeli; nominal ini yang berlaku.'
    });
    expect(p[6]).toEqual({ role: 'system', content: kartu });
    expect(buildPromptMessages({ session: s4, history: JSON.parse(JSON.stringify(riwayat)) })).toEqual(p);
  });
});

describe('baris yang menyela antara tool_calls dan hasil tool', () => {
  const s4 = { system_prompt_version: 4, snapshot: buildSnapshot(snapshotInput) };
  const t = '2026-11-24T07:12:00Z';
  const ast = (id, ids) => ({ id, role: 'assistant', content: '', tool: { calls: ids.map((c) => ({ id: c, name: 'mau_investasi', arguments: '{}' })) }, created_at: t });
  const tool = (id, c) => ({ id, role: 'tool', content: `{"hasil":"${c}"}`, tool: { id: c, name: 'mau_investasi' }, created_at: t });
  const peran = (p) => p.slice(2).map((x) => x.role + (x.tool_call_id ? ':' + x.tool_call_id : ''));

  it('riwayat yang sudah rapi tidak berubah', () => {
    const h = [m(1, 'user', 'mau investasi', t), ast(2, ['c1']), tool(3, 'c1'), m(4, 'kartu', 'KARTU X', t), m(5, 'assistant', 'Ini kartunya', t)];
    expect(rapikanUrutanTool(h)).toEqual(h);
    expect(peran(buildPromptMessages({ session: s4, history: h }))).toEqual(['user', 'assistant', 'tool:c1', 'system', 'assistant']);
  });

  it('kartu atau pembaruan yang menyela dipindah ke setelah baris tool terakhir, urutannya tetap', () => {
    const h = [m(1, 'user', 'mau investasi', t), ast(2, ['c1']), m(3, 'kartu', 'KARTU TERTARIK', t), m(4, 'pembaruan', 'Aksi dibatalkan', t), tool(5, 'c1'), m(6, 'assistant', 'Ini kartunya', t)];
    expect(rapikanUrutanTool(h).map((r) => r.id)).toEqual([1, 2, 5, 3, 4, 6]);
    const p = buildPromptMessages({ session: s4, history: h });
    expect(peran(p)).toEqual(['user', 'assistant', 'tool:c1', 'system', 'system', 'assistant']);
    expect(p[5]).toEqual({ role: 'system', content: 'KARTU TERTARIK' });
    expect(p[6]).toEqual({ role: 'system', content: 'PEMBARUAN DATA\nAksi dibatalkan' });
  });

  it('beberapa tool call: semua hasil tool menempel ke assistant, sisipan pindah ke belakangnya', () => {
    const h = [m(1, 'user', 'x', t), ast(2, ['c1', 'c2']), tool(3, 'c1'), m(4, 'pembaruan', 'P', t), tool(5, 'c2'), m(6, 'assistant', 'ok', t)];
    expect(rapikanUrutanTool(h).map((r) => r.id)).toEqual([1, 2, 3, 5, 4, 6]);
  });

  it('beberapa giliran tool berurutan diperbaiki masing-masing', () => {
    const h = [ast(1, ['a']), m(2, 'kartu', 'K1', t), tool(3, 'a'), m(4, 'assistant', 'ok', t), ast(5, ['b']), m(6, 'kartu', 'K2', t), tool(7, 'b')];
    expect(rapikanUrutanTool(h).map((r) => r.id)).toEqual([1, 3, 2, 4, 5, 7, 6]);
  });

  it('tool call tanpa hasil (giliran belum selesai) dibiarkan', () => {
    const h = [ast(1, ['a']), m(2, 'kartu', 'K1', t)];
    expect(rapikanUrutanTool(h)).toEqual(h);
  });

  it('tidak mengubah array masukan', () => {
    const h = [ast(1, ['a']), m(2, 'kartu', 'K1', t), tool(3, 'a')];
    const salinan = JSON.parse(JSON.stringify(h));
    rapikanUrutanTool(h);
    expect(h).toEqual(salinan);
  });
});

describe('giliranTerbuka', () => {
  const now = Date.parse('2026-11-24T07:13:00Z');
  const ast = (id, extra, created_at = '2026-11-24T07:12:50Z') => ({ id, role: 'assistant', content: '', created_at, ...extra });

  it('penanda balasan kosong yang baru = giliran sedang berjalan', () => {
    expect(giliranTerbuka([{ id: 1, role: 'user', content: 'x' }, ast(2, {})], now)).toBe(true);
  });
  it('tool call yang hasilnya belum lengkap = giliran sedang berjalan', () => {
    const calls = [{ id: 'a' }, { id: 'b' }];
    expect(giliranTerbuka([ast(1, { tool: { calls } }), { id: 2, role: 'tool', tool: { id: 'a' } }], now)).toBe(true);
    expect(giliranTerbuka([ast(1, { tool: { calls } }), { id: 2, role: 'tool', tool: { id: 'a' } }, { id: 3, role: 'tool', tool: { id: 'b' } }], now)).toBe(false);
  });
  it('balasan selesai atau riwayat kosong = tidak berjalan', () => {
    expect(giliranTerbuka([], now)).toBe(false);
    expect(giliranTerbuka([ast(1, { content: 'Halo' })], now)).toBe(false);
  });
  it('penanda yang sudah lama (giliran mati) tidak mengunci', () => {
    expect(giliranTerbuka([ast(1, {}, '2026-11-24T07:00:00Z')], now)).toBe(false);
  });
});
