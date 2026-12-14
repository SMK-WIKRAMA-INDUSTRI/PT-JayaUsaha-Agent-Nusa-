import { describe, expect, it } from 'vitest';
import { adaMarkup, bersihkanTeks, createPenjagaTeks } from '../lib/teksModel';

const ulang = (s, n) => Array.from({ length: n }, () => s).join('');

// Sampel nyata dari chat_messages (balasan sapaan yang rusak).
const RUSAK = [
  ulang('</invoke>\n', 40),
  '</tool invoke>\n</invoke>\n</invoke>\n',
  '</tool parameter>\n</invoke>\n</parameter>\n',
  '</alt>\n<head>\nKARTU RENCANA ALOKASI muncul. Saya perlu menyapa nasabah',
  '<｜DSML｜function_calls>\n<｜DSML｜invoke name="minta_ringkasan">',
  '<|tool_call_begin|>minta_ringkasan<|tool_call_end|>'
];

const SEHAT = [
  'Halo Kak! Gaji Rp 12.500.000 sudah masuk pada 10 Des 2026 13:38 WIB.',
  'Belanja di bawah < Rp 100.000 per hari ya.',
  'Imbal hasil <5% per tahun itu wajar.',
  'Skor 3<4 dan 5>2.',
  ''
];

describe('bersihkanTeks', () => {
  it('membuang semua markup tool yang bocor', () => {
    for (const s of RUSAK) {
      expect(adaMarkup(s)).toBe(true);
      expect(bersihkanTeks(s)).toBe('');
    }
  });

  it('mempertahankan teks sebelum tag pertama', () => {
    expect(bersihkanTeks('Baik, saya cek dulu ya.\n</invoke>\n</invoke>')).toBe('Baik, saya cek dulu ya.');
  });

  it('teks biasa tidak berubah sama sekali', () => {
    for (const s of SEHAT) {
      expect(adaMarkup(s)).toBe(false);
      expect(bersihkanTeks(s)).toBe(s);
    }
    expect(bersihkanTeks('Halo  \n')).toBe('Halo  \n');
  });
});

// Mengirim teks ke penjaga dalam potongan berukuran n karakter, seperti delta stream.
function alirkan(teks, n) {
  const p = createPenjagaTeks();
  let keluar = '';
  for (let i = 0; i < teks.length; i += n) keluar += p.push(teks.slice(i, i + n));
  keluar += p.akhir();
  return { keluar, rusak: p.rusak, teks: p.teks };
}

describe('createPenjagaTeks', () => {
  it('teks sehat diteruskan utuh untuk ukuran potongan apa pun', () => {
    for (const s of SEHAT) {
      for (const n of [1, 2, 3, 7, 100]) {
        const r = alirkan(s, n);
        expect(r.keluar).toBe(s);
        expect(r.teks).toBe(s);
        expect(r.rusak).toBe(false);
      }
    }
  });

  it('markup tidak pernah sampai ke browser', () => {
    for (const s of RUSAK) {
      for (const n of [1, 2, 5, 9, 1000]) {
        const r = alirkan(s, n);
        expect(r.rusak).toBe(true);
        expect(r.keluar).not.toMatch(/<\/?[A-Za-z_｜|]/);
        expect(r.keluar).toBe('');
      }
    }
  });

  it('teks sebelum markup tetap terkirim', () => {
    for (const n of [1, 4, 50]) {
      const r = alirkan('Baik, saya cek dulu ya.\n</invoke>\n</invoke>\n', n);
      expect(r.rusak).toBe(true);
      expect(r.keluar.trimEnd()).toBe('Baik, saya cek dulu ya.');
    }
  });

  it('setelah rusak, potongan berikutnya dibuang', () => {
    const p = createPenjagaTeks();
    p.push('</invoke>');
    expect(p.rusak).toBe(true);
    expect(p.push('Halo')).toBe('');
    expect(p.akhir()).toBe('');
  });
});
