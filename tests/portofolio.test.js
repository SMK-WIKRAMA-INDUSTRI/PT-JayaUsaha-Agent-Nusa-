import { describe, expect, it } from 'vitest';
import { basisPoin, hitungLaporan, persenTeks, renderLaporan, untungRugiTeks } from '../lib/portofolio';

const NOW = new Date('2026-11-24T07:12:00Z');
const rows = [
  { holding_id: 'h2', nama_produk: 'Kripto Indeks Nusa', institusi: 'Nusa Kripto', jenis: 'crypto', modal: 500000, nilai_terkini: 450000, bulan_ke: 1, created_at: '2026-11-24T05:00:00Z' },
  { holding_id: 'h1', nama_produk: 'Reksadana Pasar Uang Nusa', institusi: 'Bank Nusa', jenis: 'reksadana_pu', modal: '1000000', nilai_terkini: '1004000', bulan_ke: 1, created_at: '2026-11-24T04:00:00Z' }
];

describe('persen', () => {
  it('basis poin dan teks', () => {
    expect(basisPoin(4000, 1000000)).toBe(40);
    expect(basisPoin(-50000, 500000)).toBe(-1000);
    expect(basisPoin(10, 0)).toBe(0);
    expect(persenTeks(123)).toBe('+1,23%');
    expect(persenTeks(-50)).toBe('-0,50%');
    expect(persenTeks(0)).toBe('0,00%');
    expect(untungRugiTeks(-46000)).toBe('rugi Rp 46.000');
    expect(untungRugiTeks(0)).toBe('untung Rp 0');
  });
});

describe('hitungLaporan', () => {
  const l = hitungLaporan({ kepemilikan: rows, now: NOW });
  it('urut dari Kepemilikan terlama, untung atau rugi dari valuasi terakhir', () => {
    expect(l.kepemilikan.map((k) => [k.holding_id, k.untung, k.persen_bp])).toEqual([
      ['h1', 4000, 40],
      ['h2', -50000, -1000]
    ]);
    expect([l.total_modal, l.total_nilai, l.total_untung, l.persen_bp]).toEqual([1500000, 1454000, -46000, -307]);
  });
  it('teks kartu', () => {
    expect(renderLaporan(l)).toBe(
      [
        'KARTU LAPORAN PORTOFOLIO (dibuat 24 Nov 2026 14:12 WIB; nilai dari valuasi simulasi terakhir, bukan harga pasar)',
        'Jumlah Kepemilikan: 2',
        '- Reksadana Pasar Uang Nusa (Bank Nusa, Reksadana Pasar Uang): modal Rp 1.000.000, nilai terkini Rp 1.004.000, untung Rp 4.000 (+0,40%), valuasi bulan ke-1',
        '- Kripto Indeks Nusa (Nusa Kripto, Crypto): modal Rp 500.000, nilai terkini Rp 450.000, rugi Rp 50.000 (-10,00%), valuasi bulan ke-1',
        'Total: modal Rp 1.500.000, nilai terkini Rp 1.454.000, rugi Rp 46.000 (-3,07%)',
        'Kepemilikan belum bisa dicairkan di demo ini.'
      ].join('\n')
    );
  });
  it('render ulang dari JSON (jsonb) identik', () => {
    expect(renderLaporan(JSON.parse(JSON.stringify(l)))).toBe(renderLaporan(l));
  });
});
