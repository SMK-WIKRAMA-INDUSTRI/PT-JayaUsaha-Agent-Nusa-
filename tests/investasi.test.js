import { describe, expect, it } from 'vitest';
import { JENIS_DIMINTA, bolehTawaranProaktif, penawaranSaatDibuka, labelRisiko, nominalSaran, periksaNominalBeli, pilihProduk, produkBoleh } from '../lib/investasi';
import { KATALOG } from './fixtures';

const pilih = (profil, jenis) => pilihProduk({ katalog: KATALOG, profil, jenis });

describe('filter Profil Risiko', () => {
  it('Produk berisiko tinggi tidak pernah muncul untuk konservatif atau profil kosong', () => {
    for (const [profil, batas] of [[null, 1], [undefined, 1], ['konservatif', 2]]) {
      for (const jenis of [null, 'tidak_dikenal', ...JENIS_DIMINTA]) {
        expect(pilih(profil, jenis).produk.risiko).toBeLessThanOrEqual(batas);
      }
    }
  });
  it('profil kosong hanya boleh deposito dan reksadana pasar uang', () => {
    expect(KATALOG.filter((p) => produkBoleh(p, null)).map((p) => p.jenis)).toEqual(['deposito', 'reksadana_pu']);
  });
  it('batas per profil', () => {
    expect(KATALOG.filter((p) => produkBoleh(p, 'konservatif')).map((p) => p.id)).toEqual(['p-deposito', 'p-rdpu', 'p-rdpt']);
    expect(KATALOG.filter((p) => produkBoleh(p, 'moderat')).map((p) => p.id)).toEqual(['p-deposito', 'p-rdpu', 'p-rdpt', 'p-rdprop']);
    expect(KATALOG.filter((p) => produkBoleh(p, 'agresif'))).toHaveLength(7);
  });
});

describe('pilihProduk', () => {
  it.each([
    [null, 'p-rdpu'],
    ['konservatif', 'p-rdpu'],
    ['moderat', 'p-rdpt'],
    ['agresif', 'p-rdsaham']
  ])('tanpa jenis: profil %s -> %s', (profil, id) => {
    expect(pilih(profil, null)).toEqual({ produk: expect.objectContaining({ id }), status: 'ok', diminta: null });
  });
  it('"reksadana" saja memakai Produk bawaan profil', () => {
    expect(pilih(null, 'reksadana').produk.id).toBe('p-rdpu');
    expect(pilih('moderat', 'reksadana').produk.id).toBe('p-rdpt');
    expect(pilih('agresif', 'reksadana').produk.id).toBe('p-rdsaham');
  });
  it('jenis yang diminta dan sesuai profil dipakai', () => {
    expect(pilih(null, 'deposito').produk.id).toBe('p-deposito');
    expect(pilih('moderat', 'reksadana_properti').produk.id).toBe('p-rdprop');
    expect(pilih('agresif', 'crypto').produk.id).toBe('p-kripto');
    expect(pilih('agresif', 'saham').produk.id).toBe('p-saham');
  });
  it('jenis di atas profil diganti Produk paling aman yang boleh', () => {
    expect(pilih('konservatif', 'reksadana_properti')).toEqual({
      produk: expect.objectContaining({ id: 'p-rdpu' }),
      status: 'di_atas_profil',
      diminta: 'reksadana_properti',
      risiko_diminta: 3
    });
    expect(pilih(null, 'crypto').produk.id).toBe('p-rdpu');
    expect(pilih('moderat', 'saham').status).toBe('di_atas_profil');
  });
  it('jenis tidak dikenal diperlakukan seperti tanpa jenis', () => {
    expect(pilih('moderat', 'emas')).toEqual({ produk: expect.objectContaining({ id: 'p-rdpt' }), status: 'ok', diminta: null });
  });
});

describe('nominalSaran', () => {
  it('tanpa Rencana: 20% dari Saldo Bebas setelah 1x Pengeluaran Bulanan, kelipatan 10.000', () => {
    expect(nominalSaran({ saldoBebas: 24380500, pengeluaranBulanan: 9019500, posInvestasi: null, minimal: 100000 })).toEqual({ ok: true, nominal: 3070000, dasar: 'saldo_bebas' });
  });
  it('dengan Rencana: pos Investasi jika lebih kecil', () => {
    expect(nominalSaran({ saldoBebas: 34792500, pengeluaranBulanan: 9019500, posInvestasi: 1392000, minimal: 100000 })).toEqual({ ok: true, nominal: 1390000, dasar: 'rencana' });
  });
  it('dengan Rencana: dibatasi Saldo Bebas − Pengeluaran Bulanan', () => {
    expect(nominalSaran({ saldoBebas: 10000000, pengeluaranBulanan: 8000000, posInvestasi: 5000000, minimal: 100000 })).toEqual({ ok: true, nominal: 2000000, dasar: 'rencana' });
  });
  it('di bawah minimal pembelian: belum disarankan', () => {
    expect(nominalSaran({ saldoBebas: 12000000, pengeluaranBulanan: 8000000, posInvestasi: null, minimal: 1000000 })).toEqual({ ok: false, alasan: 'di_bawah_minimal' });
    expect(nominalSaran({ saldoBebas: 12000000, pengeluaranBulanan: 8000000, posInvestasi: 0, minimal: 100000 })).toEqual({ ok: false, alasan: 'di_bawah_minimal' });
  });
  it('Saldo Bebas tidak melebihi 1x Pengeluaran Bulanan: belum disarankan', () => {
    expect(nominalSaran({ saldoBebas: 9000000, pengeluaranBulanan: 9019500, posInvestasi: null, minimal: 100000 })).toEqual({ ok: false, alasan: 'cadangan_sebulan' });
  });
  it('Saldo Bebas kurang dari minimal pembelian', () => {
    expect(nominalSaran({ saldoBebas: 40000, pengeluaranBulanan: 0, posInvestasi: null, minimal: 50000 })).toEqual({ ok: false, alasan: 'saldo_bebas_kurang' });
  });
});

describe('periksaNominalBeli', () => {
  it('dibulatkan ke bawah ke kelipatan 1.000', () => {
    expect(periksaNominalBeli({ nominal: 150500, minimal: 100000, saldoBebas: 1000000 })).toEqual({ ok: true, nominal: 150000 });
    expect(periksaNominalBeli({ nominal: '200000', minimal: 100000, saldoBebas: null })).toEqual({ ok: true, nominal: 200000 });
  });
  it('di bawah minimal, melebihi Saldo Bebas, atau bukan angka', () => {
    expect(periksaNominalBeli({ nominal: 99999, minimal: 100000, saldoBebas: 1000000 })).toEqual({ ok: false, pesan: 'Minimal pembelian Produk ini Rp 100.000.' });
    expect(periksaNominalBeli({ nominal: 2000000, minimal: 100000, saldoBebas: 1500000 })).toEqual({ ok: false, pesan: 'Nominal melebihi Saldo Bebas Rp 1.500.000.' });
    expect(periksaNominalBeli({ nominal: 1.5, minimal: 100000 }).ok).toBe(false);
    expect(periksaNominalBeli({ nominal: 'abc', minimal: 100000 }).ok).toBe(false);
    expect(periksaNominalBeli({ nominal: -5000, minimal: 100000 }).ok).toBe(false);
  });
});

describe('bolehTawaranProaktif', () => {
  const now = new Date('2026-11-24T07:00:00Z');
  it('sakelar mati: tidak ada penawaran sama sekali', () => {
    expect(bolehTawaranProaktif({ tawaranProaktif: false, terakhir: null, now })).toEqual({ boleh: false, alasan: 'dimatikan' });
  });
  it('paling banyak 1 per 7 hari', () => {
    expect(bolehTawaranProaktif({ tawaranProaktif: true, terakhir: '2026-11-18T07:00:01Z', now })).toEqual({ boleh: false, alasan: 'batas_mingguan' });
    expect(bolehTawaranProaktif({ tawaranProaktif: true, terakhir: '2026-11-17T07:00:00Z', now })).toEqual({ boleh: true, alasan: null });
    expect(bolehTawaranProaktif({ tawaranProaktif: true, terakhir: null, now })).toEqual({ boleh: true, alasan: null });
  });
});

describe('label', () => {
  it('tingkat risiko', () => {
    expect(labelRisiko(4)).toBe('4 dari 5 (Tinggi)');
  });
});

describe('penawaranSaatDibuka (Momen 3 dicek ulang saat notifikasi dibuka)', () => {
  const byId = (id) => KATALOG.find((p) => p.id === id);
  it('sakelar dimatikan: tanpa kartu', () => {
    expect(penawaranSaatDibuka({ produk: byId('p-rdpu'), katalog: KATALOG, profil: 'agresif', tawaranProaktif: false })).toEqual({ tampil: false, sebab: 'dimatikan' });
  });
  it('Produk masih sesuai profil: dipakai apa adanya', () => {
    expect(penawaranSaatDibuka({ produk: byId('p-rdpt'), katalog: KATALOG, profil: 'moderat', tawaranProaktif: true })).toEqual({ tampil: true, produk: byId('p-rdpt'), diganti: false });
  });
  it('Produk melebihi profil saat ini: diganti Produk pilihan bank untuk profil itu', () => {
    const r = penawaranSaatDibuka({ produk: byId('p-rdsaham'), katalog: KATALOG, profil: 'konservatif', tawaranProaktif: true });
    expect(r).toEqual({ tampil: true, produk: byId('p-rdpu'), diganti: true });
  });
  it('Produk hilang dari katalog atau tidak ada pengganti: tanpa kartu', () => {
    expect(penawaranSaatDibuka({ produk: null, katalog: KATALOG, profil: 'moderat', tawaranProaktif: true })).toEqual({ tampil: true, produk: byId('p-rdpt'), diganti: true });
    expect(penawaranSaatDibuka({ produk: byId('p-rdsaham'), katalog: [byId('p-rdsaham')], profil: null, tawaranProaktif: true })).toEqual({ tampil: false, sebab: 'tidak_ada_produk' });
  });
});
