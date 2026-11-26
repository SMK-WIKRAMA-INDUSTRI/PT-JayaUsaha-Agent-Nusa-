// Kuesioner Profil Risiko (spec 5.1 langkah 4, CONTEXT.md: Profil Risiko). Fungsi murni, dipakai onboarding dan modal di /chat.
// 5 pertanyaan, tiap jawaban 1–3 poin. Total 5–8 konservatif, 9–12 moderat, 13–15 agresif.

export const PERTANYAAN = [
  {
    kunci: 'tujuan',
    teks: 'Apa tujuan utama Anda berinvestasi?',
    pilihan: [
      { label: 'Menjaga nilai uang', poin: 1 },
      { label: 'Tumbuh stabil', poin: 2 },
      { label: 'Tumbuh semaksimal mungkin', poin: 3 }
    ]
  },
  {
    kunci: 'jangka',
    teks: 'Berapa lama dana ini akan Anda investasikan?',
    pilihan: [
      { label: 'Kurang dari 1 tahun', poin: 1 },
      { label: '1–3 tahun', poin: 2 },
      { label: 'Lebih dari 3 tahun', poin: 3 }
    ]
  },
  {
    kunci: 'turun',
    teks: 'Jika nilai investasi Anda turun 15% dalam sebulan, apa yang Anda lakukan?',
    pilihan: [
      { label: 'Jual semua', poin: 1 },
      { label: 'Tunggu', poin: 2 },
      { label: 'Beli lagi', poin: 3 }
    ]
  },
  {
    kunci: 'pengalaman',
    teks: 'Produk apa yang pernah Anda miliki?',
    pilihan: [
      { label: 'Hanya tabungan atau deposito', poin: 1 },
      { label: 'Reksadana', poin: 2 },
      { label: 'Saham atau crypto', poin: 3 }
    ]
  },
  {
    kunci: 'dana_darurat',
    teks: 'Berapa Dana Darurat yang Anda punya saat ini?',
    pilihan: [
      { label: 'Belum ada', poin: 1 },
      { label: 'Kurang dari 3 bulan pengeluaran', poin: 2 },
      { label: '3 bulan pengeluaran atau lebih', poin: 3 }
    ]
  }
];

export const LABEL_PROFIL = { konservatif: 'Konservatif', moderat: 'Moderat', agresif: 'Agresif' };

// Batas tingkat risiko Produk (1–5) yang boleh ditawarkan. Profil kosong: hanya risiko 1 (deposito, reksadana pasar uang).
const BATAS_RISIKO = { konservatif: 2, moderat: 3, agresif: 5 };
export const batasRisiko = (profil) => BATAS_RISIKO[profil] ?? 1;

export const labelProfil = (profil) => LABEL_PROFIL[profil] || 'Belum diisi';

// jawaban: array 5 poin sesuai urutan PERTANYAAN. Melempar error jika belum lengkap atau tidak valid.
export function hitungProfilRisiko(jawaban) {
  if (!Array.isArray(jawaban) || jawaban.length !== PERTANYAAN.length) throw new Error('Jawab semua pertanyaan dulu.');
  if (!jawaban.every((p) => p === 1 || p === 2 || p === 3)) throw new Error('Jawaban kuesioner tidak valid.');
  const skor = jawaban.reduce((a, p) => a + p, 0);
  const profil = skor <= 8 ? 'konservatif' : skor <= 12 ? 'moderat' : 'agresif';
  return { skor, profil };
}
