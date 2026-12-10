// Menyiapkan teks untuk dibacakan text to speech: angka ditulis dengan kata Bahasa Indonesia.
// Deepgram salah membaca angka berpemisah ribuan seperti "Rp 100.000.000" (satuan "juta" terulang),
// jadi angka sudah diubah menjadi kata sebelum dikirim. Teks yang tampil di layar tetap memakai angka.

const SATUAN = ['', 'satu', 'dua', 'tiga', 'empat', 'lima', 'enam', 'tujuh', 'delapan', 'sembilan'];
const SKALA = [
  [1e12, 'triliun'],
  [1e9, 'miliar'],
  [1e6, 'juta']
];

function bawahSeribu(n) {
  if (n < 10) return SATUAN[n];
  if (n === 10) return 'sepuluh';
  if (n === 11) return 'sebelas';
  if (n < 20) return `${SATUAN[n - 10]} belas`;
  if (n < 100) return [`${SATUAN[Math.floor(n / 10)]} puluh`, SATUAN[n % 10]].filter(Boolean).join(' ');
  const ratus = Math.floor(n / 100);
  const sisa = n % 100;
  return [ratus === 1 ? 'seratus' : `${SATUAN[ratus]} ratus`, sisa ? bawahSeribu(sisa) : ''].filter(Boolean).join(' ');
}

// 1250000 -> 'satu juta dua ratus lima puluh ribu'
export function terbilang(n) {
  n = Math.floor(Math.abs(Number(n)));
  if (!Number.isFinite(n)) return '';
  if (n === 0) return 'nol';
  const kata = [];
  for (const [nilai, nama] of SKALA) {
    if (n >= nilai) {
      kata.push(`${terbilang(Math.floor(n / nilai))} ${nama}`);
      n %= nilai;
    }
  }
  if (n >= 1000) {
    const ribu = Math.floor(n / 1000);
    kata.push(ribu === 1 ? 'seribu' : `${bawahSeribu(ribu)} ribu`);
    n %= 1000;
  }
  if (n > 0) kata.push(bawahSeribu(n));
  return kata.join(' ');
}

// Memecah tulisan angka menjadi bagian bulat dan desimal. null kalau bentuknya tidak dikenali.
// "100.000.000" dan "100.000.000,00" memakai titik sebagai pemisah ribuan (gaya Indonesia),
// "1,5" dan "1.5" (satu atau dua digit di belakang) dibaca sebagai desimal.
function pecahAngka(s) {
  let m;
  if ((m = s.match(/^(\d{1,3}(?:\.\d{3})+)(?:,(\d+))?$/))) return { bulat: m[1].replace(/\./g, ''), desimal: m[2] || '' };
  if ((m = s.match(/^(\d{1,3}(?:,\d{3}){2,})(?:\.(\d+))?$/))) return { bulat: m[1].replace(/,/g, ''), desimal: m[2] || '' };
  if ((m = s.match(/^(\d+)(?:,(\d+))?$/))) return { bulat: m[1], desimal: m[2] || '' };
  if ((m = s.match(/^(\d+)\.(\d{1,2})$/))) return { bulat: m[1], desimal: m[2] };
  return null;
}

function bacaAngka(s) {
  const p = pecahAngka(s);
  if (!p) return null;
  let kata = terbilang(Number(p.bulat));
  const desimal = p.desimal.replace(/0+$/, ''); // "100.000,00" -> tanpa koma
  if (desimal) kata += ' koma ' + [...desimal].map((d) => (d === '0' ? 'nol' : SATUAN[d])).join(' ');
  return kata;
}

const NAMA_SATUAN = { k: 'ribu', rb: 'ribu', ribu: 'ribu', jt: 'juta', juta: 'juta', miliar: 'miliar', milyar: 'miliar', triliun: 'triliun' };

// "Rp 1,5 juta", "Rp100.000.000,00", "25rb", "6,25%", "100 juta"
const POLA = /(Rp\.?\s*)?(\d(?:[\d.,]*\d)?)(?:\s*(triliun|miliar|milyar|juta|jt|ribu|rb|k)(?![a-z]))?(\s*%)?/gi;

export function teksUntukSuara(teks) {
  return String(teks || '').replace(POLA, (asli, rp, angka, satuan, persen) => {
    const kata = bacaAngka(angka);
    if (kata === null) return asli;
    const bagian = [kata];
    if (satuan) bagian.push(NAMA_SATUAN[satuan.toLowerCase()]);
    if (persen) bagian.push('persen');
    if (rp) bagian.push('rupiah');
    return bagian.join(' ');
  });
}
