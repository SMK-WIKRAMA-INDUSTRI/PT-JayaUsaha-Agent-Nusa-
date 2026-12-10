import { describe, expect, it } from 'vitest';
import { bagiProporsional, susunStruk } from '../lib/struk';

const struk = (o = {}) => ({
  adalah_struk: true,
  toko: 'Indomaret Pondok Labu',
  tanggal: '2026-12-09',
  barang: [
    { nama: 'Roti Tawar', harga: 20000, kategori: 'makan' },
    { nama: 'Susu UHT', harga: 30000, kategori: 'makan' },
    { nama: 'Coklat', harga: 15000, kategori: 'jajan' },
    { nama: 'Sabun Mandi', harga: 15000, kategori: 'lainnya' }
  ],
  diskon: 5000,
  pajak: 0,
  total: 75000,
  ...o
});

describe('bagiProporsional', () => {
  it('jumlah hasil selalu sama dengan total (largest remainder, seri ke urutan awal)', () => {
    expect(bagiProporsional(10, [1, 1, 1])).toEqual([4, 3, 3]);
    expect(bagiProporsional(100, [0, 5])).toEqual([0, 100]);
    expect(bagiProporsional(75000, [50000, 15000, 15000])).toEqual([46875, 14063, 14062]);
  });
  it('angka besar tetap tepat', () => {
    const hasil = bagiProporsional(99999999, [33333333, 33333333, 33333334]);
    expect(hasil.reduce((s, x) => s + x, 0)).toBe(99999999);
  });
});

describe('susunStruk', () => {
  it('mengelompokkan per kategori dan membagi diskon secara proporsional', () => {
    expect(susunStruk(struk())).toEqual({
      ok: true,
      data: {
        toko: 'Indomaret Pondok Labu',
        tanggal: '2026-12-09',
        total: 75000,
        rincian: [
          { kategori: 'makan', nominal: 46875, barang: ['Roti Tawar', 'Susu UHT'], catatan: 'Struk 9 Des 2026: Roti Tawar, Susu UHT' },
          { kategori: 'jajan', nominal: 14063, barang: ['Coklat'], catatan: 'Struk 9 Des 2026: Coklat' },
          { kategori: 'lainnya', nominal: 14062, barang: ['Sabun Mandi'], catatan: 'Struk 9 Des 2026: Sabun Mandi' }
        ]
      }
    });
  });
  it('pajak menaikkan nominal, jumlah rincian tetap sama dengan total', () => {
    const r = susunStruk(struk({ diskon: 0, pajak: 8800, total: 88800 }));
    expect(r.data.rincian.reduce((s, x) => s + x.nominal, 0)).toBe(88800);
  });
  it('kategori tidak dikenal menjadi lainnya dan harga string angka diterima', () => {
    const r = susunStruk(struk({ barang: [{ nama: 'Pulsa', harga: '50000', kategori: 'pulsa' }], total: 50000 }));
    expect(r.data.rincian).toEqual([{ kategori: 'lainnya', nominal: 50000, barang: ['Pulsa'], catatan: 'Struk 9 Des 2026: Pulsa' }]);
  });
  it('tanggal tidak valid menjadi null, toko kosong diberi nama default', () => {
    const r = susunStruk(struk({ toko: '  ', tanggal: '2026-02-31' }));
    expect(r.data.tanggal).toBeNull();
    expect(r.data.toko).toBe('Struk belanja');
    expect(r.data.rincian[0].catatan).toBe('Struk: Roti Tawar, Susu UHT');
  });
  it('menolak foto yang bukan struk', () => {
    expect(susunStruk(struk({ adalah_struk: false }))).toEqual({ ok: false, pesan: 'Foto ini sepertinya bukan struk belanja.' });
    expect(susunStruk(struk({ barang: [] }))).toEqual({ ok: false, pesan: 'Foto ini sepertinya bukan struk belanja.' });
    expect(susunStruk(null)).toEqual({ ok: false, pesan: 'Foto ini sepertinya bukan struk belanja.' });
  });
  it('menolak struk yang barangnya tidak terbaca', () => {
    expect(susunStruk(struk({ barang: [{ nama: '', harga: 1000, kategori: 'makan' }, { nama: 'X', harga: 0, kategori: 'makan' }] }))).toEqual({
      ok: false,
      pesan: 'Struk tidak terbaca jelas. Coba foto ulang dengan cahaya cukup.'
    });
  });
  it('menolak total yang tidak valid atau di atas batas', () => {
    const pesan = { ok: false, pesan: 'Total struk tidak terbaca.' };
    expect(susunStruk(struk({ total: 0 }))).toEqual(pesan);
    expect(susunStruk(struk({ total: 1.5 }))).toEqual(pesan);
    expect(susunStruk(struk({ total: 100000001 }))).toEqual(pesan);
  });
  it('memotong nama toko dan barang', () => {
    const r = susunStruk(struk({ toko: 'T'.repeat(80), barang: [{ nama: 'B'.repeat(60), harga: 1000, kategori: 'makan' }], total: 1000 }));
    expect(r.data.toko).toHaveLength(60);
    expect(r.data.rincian[0].barang[0]).toHaveLength(40);
  });
});
