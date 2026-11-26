import { describe, expect, it } from 'vitest';
import { RENTANG_RETURN, acakTerulang, nilaiBulanBerikutnya, returnBulanan, simulasikanBulan } from '../lib/valuasi';

describe('acakTerulang', () => {
  it('seed sama menghasilkan angka sama, di rentang [0, 1)', () => {
    expect(acakTerulang('h1:1')).toBe(acakTerulang('h1:1'));
    for (let i = 0; i < 500; i++) {
      const x = acakTerulang('h:' + i);
      expect(x).toBeGreaterThanOrEqual(0);
      expect(x).toBeLessThan(1);
    }
  });
  it('seed berbeda menghasilkan angka berbeda', () => {
    const nilai = new Set(Array.from({ length: 50 }, (_, i) => acakTerulang('h1:' + i)));
    expect(nilai.size).toBe(50);
  });
});

describe('returnBulanan', () => {
  it.each(Object.keys(RENTANG_RETURN))('%s selalu di dalam rentangnya', (jenis) => {
    const [min, max] = RENTANG_RETURN[jenis];
    for (let bulan = 1; bulan <= 300; bulan++) {
      const r = returnBulanan(jenis, 'holding-uji', bulan);
      expect(r).toBeGreaterThanOrEqual(min);
      expect(r).toBeLessThanOrEqual(max);
    }
  });
  it('deposito tetap +0,37%, reksadana pasar uang selalu positif', () => {
    expect(returnBulanan('deposito', 'a', 1)).toBeCloseTo(0.0037, 10);
    for (let b = 1; b <= 100; b++) expect(returnBulanan('reksadana_pu', 'a', b)).toBeGreaterThan(0);
  });
  it('crypto dan saham bisa positif atau negatif', () => {
    for (const jenis of ['crypto', 'reksadana_saham', 'saham', 'reksadana_properti', 'reksadana_pt']) {
      const r = Array.from({ length: 200 }, (_, b) => returnBulanan(jenis, 'x', b + 1));
      expect(r.some((x) => x < 0)).toBe(true);
      expect(r.some((x) => x > 0)).toBe(true);
    }
  });
  it('jenis tidak dikenal melempar error', () => {
    expect(() => returnBulanan('emas', 'a', 1)).toThrow();
  });
});

describe('nilaiBulanBerikutnya dan simulasikanBulan', () => {
  it('deposito Rp 1.000.000 menjadi Rp 1.003.700 di bulan ke-1', () => {
    expect(nilaiBulanBerikutnya({ holdingId: 'a', jenis: 'deposito', bulanKe: 0, nilai: 1000000 })).toEqual({ holding_id: 'a', bulan_ke: 1, nilai: 1003700 });
  });
  it('hasilnya bisa diulang dan bulat', () => {
    const rows = [
      { holding_id: 'h1', jenis: 'crypto', bulan_ke: 0, nilai: 500000 },
      { holding_id: 'h2', jenis: 'reksadana_saham', bulan_ke: 3, nilai: '1200000' }
    ];
    const a = simulasikanBulan(rows);
    expect(a).toEqual(simulasikanBulan(rows));
    expect(a.map((x) => x.bulan_ke)).toEqual([1, 4]);
    for (const x of a) expect(Number.isInteger(x.nilai)).toBe(true);
    expect(a[0].nilai).toBeGreaterThanOrEqual(400000);
    expect(a[0].nilai).toBeLessThanOrEqual(625000);
  });
});
