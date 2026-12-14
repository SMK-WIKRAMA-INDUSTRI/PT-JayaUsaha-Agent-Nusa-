import { describe, expect, it } from 'vitest';
import { judulAksi, sebabGagal, sebabGagalJawaban } from '../lib/server/aksi';

describe('sebabGagal (error jalankan_aksi yang membatalkan aksi)', () => {
  it.each([
    ['SALDO_BEBAS_KURANG', 'saldo_kurang'],
    ['AKSI_KEDALUWARSA', 'kedaluwarsa'],
    ['PRODUK_DI_ATAS_PROFIL', 'di_atas_profil'],
    ['NOMINAL_DI_BAWAH_MINIMAL', 'di_bawah_minimal'],
    ['PRODUK_TIDAK_ADA', 'produk_tidak_ada'],
    ['PENAWARAN_TIDAK_ADA', 'penawaran_tidak_ada']
  ])('%s -> %s', (kode, sebab) => {
    expect(sebabGagal(`ERROR: ${kode}`)).toBe(sebab);
  });
  it('error lain tidak dipetakan (tombol Beli cukup menampilkan error)', () => {
    expect(sebabGagal('fetch failed')).toBeNull();
  });
});

describe('sebabGagalJawaban (jawaban "ya" di chat)', () => {
  it('error yang dipetakan memakai sebabnya', () => {
    expect(sebabGagalJawaban('NOMINAL_DI_BAWAH_MINIMAL')).toBe('di_bawah_minimal');
  });
  it('error lain tetap membatalkan aksi dengan sebab gagal, supaya aksi tidak menunggu diam-diam', () => {
    expect(sebabGagalJawaban('fetch failed')).toBe('gagal');
    expect(sebabGagalJawaban('')).toBe('gagal');
  });
  it('aksi yang sudah diputuskan di tempat lain tidak dibatalkan', () => {
    expect(sebabGagalJawaban('AKSI_SUDAH_DIPUTUSKAN')).toBeNull();
  });
});

describe('judulAksi', () => {
  it('memakai judul Struk untuk jenis catat_struk', () => {
    const data = { toko: 'Indomaret', tanggal: null, total: 75000, rincian: [] };
    expect(judulAksi({ jenis: 'catat_struk', data })).toBe('Rp 75.000 – Struk Indomaret');
  });
});
