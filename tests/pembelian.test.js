import { describe, expect, it } from 'vitest';
import {
  dataPembelian,
  judulPembelian,
  renderKartuPembelian,
  renderKartuPenawaran,
  renderDanaDaruratPenuhTanpaPenawaran,
  renderNominalDiubah,
  renderPembelianBatal,
  renderPembelianDibeli,
  renderTertarik,
  renderTertarikBelum,
  teksBelumDisarankan,
  teksCatatanProfil,
  teksSumberDana
} from '../lib/pembelian';
import { pilihProduk } from '../lib/investasi';
import { KATALOG } from './fixtures';

const RDPU = KATALOG.find((p) => p.id === 'p-rdpu');
const W = '2026-11-24T07:12:00Z';
const d = dataPembelian(RDPU, { ok: true, nominal: 3070000, dasar: 'saldo_bebas' }, 'offer-1');

describe('dataPembelian', () => {
  it('menyalin isi Produk dan nominal saran', () => {
    expect(d).toEqual({
      product_id: 'p-rdpu',
      offer_id: 'offer-1',
      nama_produk: 'Reksadana Pasar Uang Nusa',
      institusi: 'Bank Nusa',
      jenis: 'reksadana_pu',
      risiko: 1,
      minimal: 100000,
      imbal_hasil: '4,8% per tahun',
      disclaimer: RDPU.disclaimer,
      nominal: 3070000,
      nominal_saran: 3070000,
      dasar_saran: 'saldo_bebas',
      sumber_saran: { dari_kantong: 0, dari_saldo_bebas: 3070000 }
    });
  });
  it('menyalin sumber dana nominal saran', () => {
    const k = dataPembelian(RDPU, { ok: true, nominal: 1390000, dasar: 'rencana', dari_kantong: 500000, dari_saldo_bebas: 890000 }, null);
    expect(k.sumber_saran).toEqual({ dari_kantong: 500000, dari_saldo_bebas: 890000 });
    expect(k.offer_id).toBeNull();
  });
});

describe('teksSumberDana', () => {
  it('menyebut Kantong Investasi dan atau Saldo Bebas', () => {
    expect(teksSumberDana({ dari_kantong: 500000, dari_saldo_bebas: 890000 })).toBe('Dana diambil dari Kantong Investasi Rp 500.000 dan Saldo Bebas Rp 890.000');
    expect(teksSumberDana({ dari_kantong: 1390000, dari_saldo_bebas: 0 })).toBe('Dana diambil dari Kantong Investasi Rp 1.390.000');
    expect(teksSumberDana({ dari_kantong: 0, dari_saldo_bebas: 1390000 })).toBe('Dana diambil dari Saldo Bebas Rp 1.390.000');
  });
});

describe('kartu', () => {
  it('Pembelian Demo', () => {
    expect(renderKartuPembelian(d)).toBe(
      [
        'KARTU PEMBELIAN DEMO (Promosi; Produk dan nominal saran dihitung bank, bukan saran investasi pribadi)',
        'Produk: Reksadana Pasar Uang Nusa dari Bank Nusa',
        'Jenis: Reksadana Pasar Uang, tingkat risiko 1 dari 5 (Sangat rendah)',
        'Imbal hasil indikatif: 4,8% per tahun (tidak dijamin)',
        'Minimal pembelian: Rp 100.000',
        'Nominal saran: Rp 3.070.000 (20% dari Saldo Bebas setelah disisihkan 1× Pengeluaran Bulanan)',
        'Sumber dana nominal saran: Dana diambil dari Saldo Bebas Rp 3.070.000. Saat dibeli, Kantong Investasi selalu dipakai dulu, sisanya dari Saldo Bebas.',
        `Disclaimer: ${RDPU.disclaimer}`,
        'Belum dibeli. Nasabah bisa mengubah nominal di kartu, lalu menekan Beli atau menjawab "ya", atau menekan Batal.'
      ].join('\n')
    );
  });
  it('Pembelian Demo dengan Kantong Investasi', () => {
    const rencana = dataPembelian(RDPU, { ok: true, nominal: 1390000, dasar: 'rencana', dari_kantong: 500000, dari_saldo_bebas: 890000 }, 'offer-1');
    const baris = renderKartuPembelian(rencana).split('\n');
    expect(baris[5]).toBe(
      'Nominal saran: Rp 1.390.000 (pos Investasi dari Rencana Alokasi terakhir yang diterapkan, paling banyak isi Kantong Investasi ditambah Saldo Bebas setelah disisihkan 1× Pengeluaran Bulanan)'
    );
    expect(baris[6]).toBe(
      'Sumber dana nominal saran: Dana diambil dari Kantong Investasi Rp 500.000 dan Saldo Bebas Rp 890.000. Saat dibeli, Kantong Investasi selalu dipakai dulu, sisanya dari Saldo Bebas.'
    );
    const tanpa = dataPembelian(RDPU, { ok: true, nominal: 4070000, dasar: 'saldo_bebas', dari_kantong: 1000000, dari_saldo_bebas: 3070000 }, 'offer-1');
    expect(renderKartuPembelian(tanpa).split('\n')[5]).toBe(
      'Nominal saran: Rp 4.070.000 (seluruh isi Kantong Investasi ditambah 20% dari Saldo Bebas setelah disisihkan 1× Pengeluaran Bulanan)'
    );
    const rencanaKosong = dataPembelian(RDPU, { ok: true, nominal: 1390000, dasar: 'rencana' }, 'offer-1');
    expect(renderKartuPembelian(rencanaKosong).split('\n')[5]).toBe(
      'Nominal saran: Rp 1.390.000 (pos Investasi dari Rencana Alokasi terakhir yang diterapkan, paling banyak Saldo Bebas dikurangi 1× Pengeluaran Bulanan)'
    );
  });
  it('Penawaran: label Promosi, Institusi, imbal hasil, risiko, minimal, dan disclaimer', () => {
    const t = renderKartuPenawaran(RDPU, 'ringkasan_sehat', W);
    expect(t.split('\n')).toEqual([
      'KARTU PENAWARAN (Promosi; dibuat 24 Nov 2026 14:12 WIB; Produk dipilih bank dari katalog sesuai Profil Risiko, bukan saran investasi pribadi)',
      'Momen: Ringkasan Bulanan nasabah berstatus Hemat atau Aman',
      'Produk: Reksadana Pasar Uang Nusa dari Bank Nusa',
      'Jenis: Reksadana Pasar Uang, tingkat risiko 1 dari 5 (Sangat rendah)',
      'Imbal hasil indikatif: 4,8% per tahun (tidak dijamin)',
      'Minimal pembelian: Rp 100.000',
      `Disclaimer: ${RDPU.disclaimer}`,
      'Belum ada pembelian. Nasabah bisa menekan Tertarik untuk melihat nominal saran.'
    ]);
  });
  it('Penawaran Dana Darurat penuh membawa instruksi sapaan', () => {
    const t = renderKartuPenawaran(RDPU, 'dana_darurat_penuh', W);
    expect(t).toContain('Momen: Dana Darurat nasabah baru mencapai target');
    expect(t.split('\n').at(-1)).toBe('Saat kartu ini pertama muncul: sapa nasabah, ucapkan selamat karena Dana Darurat sudah mencapai target, lalu kenalkan Produk ini singkat sebagai promosi.');
  });
  it('teks deterministik (render ulang identik)', () => {
    expect(renderKartuPenawaran(RDPU, 'rencana_investasi', W)).toBe(renderKartuPenawaran({ ...RDPU }, 'rencana_investasi', W));
    expect(renderKartuPembelian(d)).toBe(renderKartuPembelian(JSON.parse(JSON.stringify(d))));
  });
  it('Tertarik', () => {
    expect(renderTertarik(d, W)).toBe(`Nasabah menekan Tertarik pada KARTU PENAWARAN Reksadana Pasar Uang Nusa (24 Nov 2026 14:12 WIB).\n${renderKartuPembelian(d)}`);
    expect(renderTertarikBelum(RDPU, 'cadangan_sebulan', W)).toBe(
      'Nasabah menekan Tertarik pada KARTU PENAWARAN Reksadana Pasar Uang Nusa (24 Nov 2026 14:12 WIB), tetapi Pembelian Demo belum disarankan: Kantong Investasi masih kosong dan Saldo Bebas belum melebihi kebutuhan satu bulan (1× Pengeluaran Bulanan), jadi bank belum menyarankan berinvestasi sekarang. Tidak ada kartu Pembelian Demo.'
    );
  });
});

describe('catatan profil dan alasan', () => {
  it('jenis di atas profil', () => {
    const pilihan = pilihProduk({ katalog: KATALOG, profil: 'konservatif', jenis: 'crypto' });
    expect(teksCatatanProfil(pilihan, 'konservatif')).toBe(
      'Jenis Crypto (risiko 5 dari 5) melebihi Profil Risiko Konservatif. Sebagai gantinya, bank menyiapkan Produk paling aman yang sesuai: Reksadana Pasar Uang Nusa.'
    );
  });
  it('profil kosong dan profil biasa', () => {
    expect(teksCatatanProfil(pilihProduk({ katalog: KATALOG, profil: null }), null)).toContain('Profil Risiko nasabah belum diisi');
    expect(teksCatatanProfil(pilihProduk({ katalog: KATALOG, profil: 'moderat' }), 'moderat')).toBeNull();
  });
  it('alasan belum disarankan', () => {
    expect(teksBelumDisarankan('di_bawah_minimal')).toBe('Nominal saran dari aturan bank masih di bawah minimal pembelian Produk ini.');
    expect(teksBelumDisarankan('xyz')).toBe('Saat ini bank belum menyarankan berinvestasi.');
  });
});

describe('pembaruan', () => {
  const e = { ...d, nominal: 500000 };
  it('judul memakai nominal yang berlaku', () => {
    expect(judulPembelian(e)).toBe('Rp 500.000 – Reksadana Pasar Uang Nusa (Bank Nusa)');
  });
  it('dibeli, batal, dan nominal diubah', () => {
    expect(renderPembelianDibeli(e, 23880500, W)).toBe(
      'Pembelian Demo berhasil (24 Nov 2026 14:12 WIB): Rp 500.000 – Reksadana Pasar Uang Nusa (Bank Nusa). Kepemilikan bertambah; ini simulasi dan tidak ada uang yang dikirim ke Institusi. Saldo Bebas sekarang Rp 23.880.500.'
    );
    expect(renderPembelianDibeli(e, null, W)).toBe(
      'Pembelian Demo berhasil (24 Nov 2026 14:12 WIB): Rp 500.000 – Reksadana Pasar Uang Nusa (Bank Nusa). Kepemilikan bertambah; ini simulasi dan tidak ada uang yang dikirim ke Institusi.'
    );
    expect(renderPembelianDibeli(e, 23880500, W, { dari_kantong: 0, dari_saldo_bebas: 500000, kantong_sekarang: null })).toBe(
      'Pembelian Demo berhasil (24 Nov 2026 14:12 WIB): Rp 500.000 – Reksadana Pasar Uang Nusa (Bank Nusa). Dana diambil dari Saldo Bebas Rp 500.000. Kepemilikan bertambah; ini simulasi dan tidak ada uang yang dikirim ke Institusi. Saldo Bebas sekarang Rp 23.880.500.'
    );
    expect(renderPembelianDibeli(e, 23880500, W, { dari_kantong: 300000, dari_saldo_bebas: 200000, kantong_sekarang: 0 })).toBe(
      'Pembelian Demo berhasil (24 Nov 2026 14:12 WIB): Rp 500.000 – Reksadana Pasar Uang Nusa (Bank Nusa). Dana diambil dari Kantong Investasi Rp 300.000 dan Saldo Bebas Rp 200.000. Kepemilikan bertambah; ini simulasi dan tidak ada uang yang dikirim ke Institusi. Saldo Bebas sekarang Rp 23.880.500. Kantong Investasi sekarang Rp 0.'
    );
    expect(renderPembelianDibeli(e, null, W, { dari_kantong: 500000, dari_saldo_bebas: 0, kantong_sekarang: 892000 })).toBe(
      'Pembelian Demo berhasil (24 Nov 2026 14:12 WIB): Rp 500.000 – Reksadana Pasar Uang Nusa (Bank Nusa). Dana diambil dari Kantong Investasi Rp 500.000. Kepemilikan bertambah; ini simulasi dan tidak ada uang yang dikirim ke Institusi. Kantong Investasi sekarang Rp 892.000.'
    );
    expect(renderPembelianBatal(e, 'saldo_kurang', W)).toContain('karena Saldo Bebas ditambah Kantong Investasi tidak cukup');
    expect(renderPembelianBatal(e, 'nasabah', W)).toBe(
      'Pembelian Demo Rp 500.000 – Reksadana Pasar Uang Nusa (Bank Nusa) dibatalkan (24 Nov 2026 14:12 WIB) karena ditolak nasabah. Belum ada yang dibeli.'
    );
    expect(renderPembelianBatal(e, 'di_bawah_minimal', W)).toBe(
      'Pembelian Demo Rp 500.000 – Reksadana Pasar Uang Nusa (Bank Nusa) dibatalkan (24 Nov 2026 14:12 WIB) karena nominal di bawah minimal pembelian Produk. Belum ada yang dibeli.'
    );
    expect(renderPembelianBatal(e, 'gagal', W)).toContain('karena terjadi gangguan saat memproses');
    expect(renderPembelianBatal(e, 'produk_tidak_ada', W)).toContain('karena Produk sudah tidak tersedia');
    expect(renderPembelianBatal(e, 'penawaran_tidak_ada', W)).toContain('karena Penawaran sudah tidak berlaku');
    expect(renderPembelianBatal(e, 'tidak_dikenal', W)).toBe(
      'Pembelian Demo Rp 500.000 – Reksadana Pasar Uang Nusa (Bank Nusa) dibatalkan (24 Nov 2026 14:12 WIB). Belum ada yang dibeli.'
    );
    expect(renderNominalDiubah(e, W)).toBe(
      'Nasabah mengubah nominal Pembelian Demo Reksadana Pasar Uang Nusa menjadi Rp 500.000 (24 Nov 2026 14:12 WIB). Belum dibeli; nominal ini yang berlaku.'
    );
  });
});

describe('renderDanaDaruratPenuhTanpaPenawaran', () => {
  it('memberi tahu Dana Darurat penuh dan melarang menawarkan Produk', () => {
    const t = renderDanaDaruratPenuhTanpaPenawaran('dimatikan', '2026-11-24T07:12:00Z');
    expect(t).toContain('Dana Darurat nasabah sudah mencapai target (24 Nov 2026 14:12 WIB)');
    expect(t).toContain('penawaran tanpa diminta dimatikan');
    expect(t).toContain('Jangan menawarkan Produk');
    expect(renderDanaDaruratPenuhTanpaPenawaran('tidak_ada_produk', '2026-11-24T07:12:00Z')).toContain('tidak ada Produk yang sesuai Profil Risiko');
  });
});
