import { describe, expect, it } from 'vitest';
import { bagiProporsional, judulStruk, periksaRincian, renderKartuStruk, renderRincianDiubah, renderStrukBatal, renderStrukDicatat, susunStruk } from '../lib/struk';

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

const data = () => susunStruk(struk()).data;
const W = '2026-12-10T03:00:00Z';

describe('periksaRincian (edit di Kartu Struk)', () => {
  it('mengganti kategori dan nominal, lalu menghitung ulang total', () => {
    const r = periksaRincian(data(), [
      { kategori: 'makan', nominal: 46875 },
      { kategori: 'jajan', nominal: '20000' },
      { kategori: 'belanja', nominal: 14062 }
    ]);
    expect(r.ok).toBe(true);
    expect(r.data.total).toBe(80937);
    expect(r.data.rincian.map((x) => x.kategori)).toEqual(['makan', 'jajan', 'belanja']);
    expect(r.data.rincian[2]).toEqual({ kategori: 'belanja', nominal: 14062, barang: ['Sabun Mandi'], catatan: 'Struk 9 Des 2026: Sabun Mandi' });
  });
  it('kategori yang sama digabung beserta barangnya', () => {
    const r = periksaRincian(data(), [
      { kategori: 'makan', nominal: 46875 },
      { kategori: 'makan', nominal: 14063 },
      { kategori: 'lainnya', nominal: 14062 }
    ]);
    expect(r.data.rincian[0]).toEqual({
      kategori: 'makan',
      nominal: 60938,
      barang: ['Roti Tawar', 'Susu UHT', 'Coklat'],
      catatan: 'Struk 9 Des 2026: Roti Tawar, Susu UHT, Coklat'
    });
    expect(r.data.rincian).toHaveLength(2);
    expect(r.data.total).toBe(75000);
  });
  it('menolak bentuk, kategori, dan nominal yang tidak valid', () => {
    const salah = { ok: false, pesan: 'Rincian struk tidak valid.' };
    expect(periksaRincian(data(), null)).toEqual(salah);
    expect(periksaRincian(data(), [{ kategori: 'makan', nominal: 1 }])).toEqual(salah);
    expect(periksaRincian(data(), [{ kategori: 'x', nominal: 1 }, { kategori: 'jajan', nominal: 1 }, { kategori: 'lainnya', nominal: 1 }])).toEqual(salah);
    expect(periksaRincian(data(), [{ kategori: 'makan', nominal: 0 }, { kategori: 'jajan', nominal: 1 }, { kategori: 'lainnya', nominal: 1 }])).toEqual({
      ok: false,
      pesan: 'Nominal setiap kategori harus lebih dari 0.'
    });
    expect(periksaRincian(data(), [{ kategori: 'makan', nominal: 99999999 }, { kategori: 'jajan', nominal: 2 }, { kategori: 'lainnya', nominal: 1 }])).toEqual({
      ok: false,
      pesan: 'Total struk paling banyak Rp 100.000.000.'
    });
  });
});

describe('teks Struk', () => {
  it('judul, kartu, dicatat, batal, dan rincian diubah', () => {
    const d = data();
    expect(judulStruk(d)).toBe('Rp 75.000 – Struk Indomaret Pondok Labu (9 Des 2026)');
    expect(judulStruk({ ...d, tanggal: null })).toBe('Rp 75.000 – Struk Indomaret Pondok Labu');
    expect(renderKartuStruk(d)).toBe(
      [
        'KARTU STRUK',
        'Catat Rp 75.000 – Struk Indomaret Pondok Labu (9 Des 2026)?',
        'Rincian: Makan Rp 46.875 (Roti Tawar, Susu UHT); Jajan Rp 14.063 (Coklat); Lainnya Rp 14.062 (Sabun Mandi)',
        'Belum tercatat. Nasabah bisa mengubah kategori atau nominal di kartu, lalu menekan Catat atau menjawab "ya" untuk mencatatnya, atau menekan Batal.'
      ].join('\n')
    );
    expect(renderStrukDicatat(d, 1000000, W)).toBe(
      'Struk dicatat (10 Des 2026 10:00 WIB): Rp 75.000 – Struk Indomaret Pondok Labu (9 Des 2026), menjadi 3 Transaksi: Makan Rp 46.875, Jajan Rp 14.063, Lainnya Rp 14.062. Saldo Bebas sekarang Rp 1.000.000.'
    );
    expect(renderStrukDicatat(d, null, W)).toBe(
      'Struk dicatat (10 Des 2026 10:00 WIB): Rp 75.000 – Struk Indomaret Pondok Labu (9 Des 2026), menjadi 3 Transaksi: Makan Rp 46.875, Jajan Rp 14.063, Lainnya Rp 14.062.'
    );
    expect(renderStrukBatal(d, 'nasabah', W)).toBe(
      'Struk Rp 75.000 – Struk Indomaret Pondok Labu (9 Des 2026) dibatalkan (10 Des 2026 10:00 WIB) karena ditolak nasabah. Belum ada yang tercatat.'
    );
    expect(renderRincianDiubah(d, W)).toBe(
      'Nasabah mengubah rincian Struk Indomaret Pondok Labu menjadi Makan Rp 46.875, Jajan Rp 14.063, Lainnya Rp 14.062 (total Rp 75.000) (10 Des 2026 10:00 WIB). Belum dicatat; rincian ini yang berlaku.'
    );
  });
});
