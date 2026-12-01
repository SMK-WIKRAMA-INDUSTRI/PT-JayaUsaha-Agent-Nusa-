// Data contoh yang dipakai beberapa test.
export const NOW = new Date('2026-11-24T07:12:00Z');

export const snapshotInput = {
  profile: { nama_panggilan: 'Dimas', pekerjaan: 'Desainer', tanggal_gajian: 25, profil_risiko: null, pengeluaran_bulanan_koreksi: null },
  account: { nomor_akhir: '4821' },
  transactions: [
    { waktu: '2026-10-25T01:00:00+00:00', arah: 'masuk', nominal: 12500000, pihak: 'Gaji PT Nusantara Digital', kanal: 'Kredit', status: 'berhasil', catatan: null },
    { waktu: '2026-10-02T02:00:00+00:00', arah: 'keluar', nominal: 3000000, pihak: 'Sewa kos', kanal: 'BI-FAST', status: 'berhasil', catatan: null },
    { waktu: '2026-11-23T06:00:00+00:00', arah: 'keluar', nominal: 500000, pihak: 'Transfer ke Rina Wijaya', kanal: 'BI-FAST', status: 'gagal', catatan: 'dana dikembalikan' }
  ],
  goals: [
    { nama: 'Liburan Bali', target: 8000000, tenggat: '2027-06-01', is_dana_darurat: false, kelipatan_target: null, created_at: '2026-11-24T07:00:00Z' },
    { nama: 'Dana Darurat', target: null, tenggat: null, is_dana_darurat: true, kelipatan_target: 6, created_at: '2026-11-24T06:00:00Z' }
  ],
  now: NOW
};

// Katalog Produk, sama dengan seed di migrasi Tahap 4 (id diganti teks pendek).
const UMUM = 'Produk fiktif untuk demo Agent Nusa. Informasi ini promosi, bukan saran investasi pribadi.';
const produk = (id, kode, nama, institusi, jenis, risiko, minimal_nominal, imbal_hasil_indikatif, khusus, urutan) => ({
  id,
  kode,
  nama,
  institusi,
  jenis,
  risiko,
  minimal_nominal,
  imbal_hasil_indikatif,
  disclaimer: khusus + ' ' + UMUM,
  urutan
});
export const KATALOG = [
  produk('p-deposito', 'deposito_nusa_3_bulan', 'Deposito Nusa 3 Bulan', 'Bank Nusa', 'deposito', 1, 1000000, '4,5% per tahun', 'Bunga indikatif dan bisa berubah. Pencairan sebelum jatuh tempo bisa dikenai penalti.', 1),
  produk('p-rdpu', 'rd_pasar_uang_nusa', 'Reksadana Pasar Uang Nusa', 'Bank Nusa', 'reksadana_pu', 1, 100000, '4,8% per tahun', 'Reksadana bukan tabungan dan tidak dijamin. Nilai unit bisa naik atau turun.', 2),
  produk('p-rdpt', 'rd_pendapatan_tetap_nusa', 'RD Pendapatan Tetap Nusa', 'Nusa Sekuritas', 'reksadana_pt', 2, 100000, '6,5% per tahun', 'Reksadana bukan tabungan dan tidak dijamin. Nilai unit bisa naik atau turun.', 3),
  produk('p-rdprop', 'rd_properti_nusa', 'RD Properti Nusa', 'Nusa Sekuritas', 'reksadana_properti', 3, 100000, '7–9% per tahun', 'Nilainya dipengaruhi harga properti dan suku bunga, dan bisa turun.', 4),
  produk('p-rdsaham', 'rd_saham_nusa', 'RD Saham Nusa', 'Nusa Sekuritas', 'reksadana_saham', 4, 100000, '10–15% per tahun', 'Nilainya bisa turun tajam dalam jangka pendek. Cocok untuk jangka panjang.', 5),
  produk('p-saham', 'saham_blue_chip_nusa', 'Saham Blue Chip Nusa', 'Nusa Sekuritas', 'saham', 4, 500000, 'Mengikuti harga pasar, tidak ada imbal hasil tetap', 'Harga saham bisa turun tajam dan tidak ada imbal hasil yang dijamin.', 6),
  produk('p-kripto', 'kripto_indeks_nusa', 'Kripto Indeks Nusa', 'Nusa Kripto', 'crypto', 5, 50000, 'Sangat fluktuatif, tidak ada imbal hasil tetap', 'Aset kripto sangat fluktuatif dan nilainya bisa turun drastis. Gunakan hanya dana yang siap hilang.', 7)
];
