import { describe, expect, it, vi } from 'vitest';

vi.mock('../lib/server/netra', () => ({ netraSiap: () => false, panggilNetra: vi.fn() }));

const { INSTRUKSI_SAPAAN, cadanganSapaan, pesanSapaan } = await import('../lib/server/sapaan');
const { buildPromptMessages } = await import('../lib/prompt');
const { buildSnapshot } = await import('../lib/snapshot');
const { snapshotInput } = await import('./fixtures');

const session = { system_prompt_version: 4, snapshot: buildSnapshot(snapshotInput) };
const kartu = { id: 1, role: 'kartu', content: 'KARTU RENCANA ALOKASI\nGaji masuk: Rp 12.500.000', card: { jenis: 'rencana' }, created_at: '2026-12-10T06:39:00Z' };

describe('pesanSapaan', () => {
  it('selalu diakhiri satu pesan user berisi instruksi (model tidak boleh menerima prompt tanpa pesan user)', () => {
    const m = pesanSapaan(session, [kartu]);
    expect(m.at(-1)).toEqual({ role: 'user', content: INSTRUKSI_SAPAAN });
    // Bagian sebelum instruksi sama persis dengan prompt dari riwayat tersimpan (instruksi tidak disimpan).
    expect(m.slice(0, -1)).toEqual(buildPromptMessages({ session, history: [kartu] }));
  });
});

describe('cadanganSapaan', () => {
  it('memilih teks sesuai kartu terakhir', () => {
    expect(cadanganSapaan([kartu])).toMatch(/Rencana Alokasi/);
    expect(cadanganSapaan([{ role: 'kartu', card: { jenis: 'penawaran' } }])).toMatch(/bukan saran investasi/);
    expect(cadanganSapaan([{ role: 'pembaruan', content: 'x' }])).toMatch(/Halo/);
    expect(cadanganSapaan([])).toMatch(/Halo/);
  });
});
