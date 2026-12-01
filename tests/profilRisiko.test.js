import { describe, expect, it } from 'vitest';
import { PERTANYAAN, batasRisiko, hitungProfilRisiko, labelProfil } from '../lib/profilRisiko';

describe('PERTANYAAN', () => {
  it('5 pertanyaan, masing-masing 3 pilihan berpoin 1, 2, 3', () => {
    expect(PERTANYAAN).toHaveLength(5);
    for (const q of PERTANYAAN) expect(q.pilihan.map((p) => p.poin)).toEqual([1, 2, 3]);
  });
});

describe('hitungProfilRisiko', () => {
  it.each([
    [[1, 1, 1, 1, 1], 5, 'konservatif'],
    [[2, 2, 2, 1, 1], 8, 'konservatif'],
    [[2, 2, 2, 2, 1], 9, 'moderat'],
    [[3, 3, 2, 2, 2], 12, 'moderat'],
    [[3, 3, 3, 2, 2], 13, 'agresif'],
    [[3, 3, 3, 3, 3], 15, 'agresif']
  ])('%j -> skor %i, %s', (jawaban, skor, profil) => {
    expect(hitungProfilRisiko(jawaban)).toEqual({ skor, profil });
  });
  it.each([[[1, 1, 1, 1]], [[1, 1, 1, 1, 0]], [[1, 1, 1, 1, 4]], [[1, 1, 1, 1, 1.5]], [null], [[1, 1, 1, 1, '1']]])('%j ditolak', (jawaban) => {
    expect(() => hitungProfilRisiko(jawaban)).toThrow();
  });
});

describe('batasRisiko', () => {
  it('konservatif 2, moderat 3, agresif 5, kosong 1', () => {
    expect(batasRisiko('konservatif')).toBe(2);
    expect(batasRisiko('moderat')).toBe(3);
    expect(batasRisiko('agresif')).toBe(5);
    expect(batasRisiko(null)).toBe(1);
    expect(batasRisiko(undefined)).toBe(1);
  });
  it('label', () => {
    expect(labelProfil('moderat')).toBe('Moderat');
    expect(labelProfil(null)).toBe('Belum diisi');
  });
});
