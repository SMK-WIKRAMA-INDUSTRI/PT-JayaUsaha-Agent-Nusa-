import { describe, expect, it } from 'vitest';
import { teksUntukSuara, terbilang } from '../lib/ucapan';

describe('terbilang', () => {
  it.each([
    [0, 'nol'],
    [7, 'tujuh'],
    [11, 'sebelas'],
    [15, 'lima belas'],
    [25, 'dua puluh lima'],
    [100, 'seratus'],
    [150, 'seratus lima puluh'],
    [999, 'sembilan ratus sembilan puluh sembilan'],
    [1000, 'seribu'],
    [1500, 'seribu lima ratus'],
    [2500, 'dua ribu lima ratus'],
    [100000, 'seratus ribu'],
    [1000000, 'satu juta'],
    [100000000, 'seratus juta'],
    [250000000, 'dua ratus lima puluh juta'],
    [1250000, 'satu juta dua ratus lima puluh ribu'],
    [1000000000, 'satu miliar'],
    [2000000000000, 'dua triliun']
  ])('%d -> %s', (n, kata) => expect(terbilang(n)).toBe(kata));
});

describe('teksUntukSuara', () => {
  it.each([
    ['Saldo Anda Rp 100.000.000.', 'Saldo Anda seratus juta rupiah.'],
    ['Saldo Anda Rp100.000.000,00 ya Kak.', 'Saldo Anda seratus juta rupiah ya Kak.'],
    ['limit Rp 250.000.000 per transaksi', 'limit dua ratus lima puluh juta rupiah per transaksi'],
    ['biaya Rp 2.500', 'biaya dua ribu lima ratus rupiah'],
    ['Rp 1,5 juta', 'satu koma lima juta rupiah'],
    ['sekitar 100 juta', 'sekitar seratus juta'],
    ['bakso 25rb', 'bakso dua puluh lima ribu'],
    ['kopi 25k', 'kopi dua puluh lima ribu'],
    ['sepatu 1.5jt', 'sepatu satu koma lima juta'],
    ['naik 5%', 'naik lima persen'],
    ['imbal hasil 6,25% per tahun', 'imbal hasil enam koma dua lima persen per tahun'],
    ['Rp 1.250.000 dan Rp 500.000', 'satu juta dua ratus lima puluh ribu rupiah dan lima ratus ribu rupiah'],
    ['tanpa angka sama sekali', 'tanpa angka sama sekali']
  ])('%s', (masuk, keluar) => expect(teksUntukSuara(masuk)).toBe(keluar));

  it('tidak pernah mengulang satuan besar', () => {
    const hasil = teksUntukSuara('Total aset Rp 100.000.000.000 dan tabungan Rp 100.000.000');
    expect(hasil).not.toMatch(/juta juta|miliar miliar|ribu ribu/);
    expect(hasil).toBe('Total aset seratus miliar rupiah dan tabungan seratus juta rupiah');
  });
});
