// Teks kartu Penawaran dan Pembelian Demo serta pesan pembaruannya (spec 5.4, 5.7, ADR 0003, 0007).
// Semua teks dibekukan saat disisipkan ke riwayat, jadi harus deterministik (rp dan fmtWaktu, tanpa toLocaleString).
import { fmtWaktu, rp } from './format';
import { labelJenis, labelRisiko } from './investasi';
import { labelProfil } from './profilRisiko';

// Data Aksi Tertunda jenis beli_produk (pending_actions.data). Isi Produk ikut disalin supaya kartu dan pembaruan
// tetap sama walau katalog berubah. saran: hasil nominalSaran yang ok.
export function dataPembelian(produk, saran, offerId) {
  return {
    product_id: produk.id,
    offer_id: offerId ?? null,
    nama_produk: produk.nama,
    institusi: produk.institusi,
    jenis: produk.jenis,
    risiko: Number(produk.risiko),
    minimal: Number(produk.minimal_nominal),
    imbal_hasil: produk.imbal_hasil_indikatif,
    disclaimer: produk.disclaimer,
    nominal: saran.nominal,
    nominal_saran: saran.nominal,
    dasar_saran: saran.dasar
  };
}

const DASAR = {
  rencana: 'pos Investasi dari Rencana Alokasi terakhir yang diterapkan, paling banyak Saldo Bebas dikurangi 1× Pengeluaran Bulanan',
  saldo_bebas: '20% dari Saldo Bebas setelah disisihkan 1× Pengeluaran Bulanan'
};

const MOMEN = {
  rencana_investasi: 'Rencana Alokasi dengan pos Investasi baru saja diterapkan',
  dana_darurat_penuh: 'Dana Darurat nasabah baru mencapai target',
  ringkasan_sehat: 'Ringkasan Bulanan nasabah berstatus Hemat atau Aman'
};

const BELUM = {
  saldo_bebas_kurang: 'Saldo Bebas belum cukup untuk minimal pembelian Produk ini.',
  cadangan_sebulan: 'Saldo Bebas belum melebihi kebutuhan satu bulan (1× Pengeluaran Bulanan), jadi bank belum menyarankan berinvestasi sekarang.',
  di_bawah_minimal: 'Nominal saran dari aturan bank masih di bawah minimal pembelian Produk ini.'
};
export const teksBelumDisarankan = (alasan) => BELUM[alasan] || 'Saat ini bank belum menyarankan berinvestasi.';

const barisProduk = (nama, institusi, jenis, risiko, imbal, minimal) => [
  `Produk: ${nama} dari ${institusi}`,
  `Jenis: ${labelJenis(jenis)}, tingkat risiko ${labelRisiko(risiko)}`,
  `Imbal hasil indikatif: ${imbal} (tidak dijamin)`,
  `Minimal pembelian: ${rp(minimal)}`
];

// Kartu Penawaran tanpa diminta (Momen 2, 3, 4). p: Produk dari katalog.
export function renderKartuPenawaran(p, momen, waktu) {
  const lines = [
    `KARTU PENAWARAN (Promosi; dibuat ${fmtWaktu(waktu)}; Produk dipilih bank dari katalog sesuai Profil Risiko, bukan saran investasi pribadi)`,
    `Momen: ${MOMEN[momen] || momen}`,
    ...barisProduk(p.nama, p.institusi, p.jenis, p.risiko, p.imbal_hasil_indikatif, p.minimal_nominal),
    `Disclaimer: ${p.disclaimer}`,
    'Belum ada pembelian. Nasabah bisa menekan Tertarik untuk melihat nominal saran.'
  ];
  if (momen === 'dana_darurat_penuh') {
    lines.push('Saat kartu ini pertama muncul: sapa nasabah, ucapkan selamat karena Dana Darurat sudah mencapai target, lalu kenalkan Produk ini singkat sebagai promosi.');
  }
  return lines.join('\n');
}

// Kartu Pembelian Demo (Aksi Tertunda). d: dataPembelian.
export function renderKartuPembelian(d) {
  return [
    'KARTU PEMBELIAN DEMO (Promosi; Produk dan nominal saran dihitung bank, bukan saran investasi pribadi)',
    ...barisProduk(d.nama_produk, d.institusi, d.jenis, d.risiko, d.imbal_hasil, d.minimal),
    `Nominal saran: ${rp(d.nominal_saran)} (${DASAR[d.dasar_saran] || 'aturan bank'})`,
    `Disclaimer: ${d.disclaimer}`,
    'Belum dibeli. Nasabah bisa mengubah nominal di kartu, lalu menekan Beli atau menjawab "ya", atau menekan Batal.'
  ].join('\n');
}

// Baris kartu yang disisipkan saat Nasabah menekan Tertarik pada kartu Penawaran.
export const renderTertarik = (d, waktu) => `Nasabah menekan Tertarik pada KARTU PENAWARAN ${d.nama_produk} (${fmtWaktu(waktu)}).\n${renderKartuPembelian(d)}`;

export const renderTertarikBelum = (p, alasan, waktu) =>
  `Nasabah menekan Tertarik pada KARTU PENAWARAN ${p.nama} (${fmtWaktu(waktu)}), tetapi Pembelian Demo belum disarankan: ${teksBelumDisarankan(alasan)} Tidak ada kartu Pembelian Demo.`;

// Catatan untuk hasil tool mau_investasi. pilihan: hasil pilihProduk.
export function teksCatatanProfil(pilihan, profil) {
  if (pilihan.status === 'di_atas_profil') {
    return `Jenis ${labelJenis(pilihan.diminta)} (risiko ${pilihan.risiko_diminta} dari 5) melebihi Profil Risiko ${labelProfil(profil)}. Sebagai gantinya, bank menyiapkan Produk paling aman yang sesuai: ${pilihan.produk.nama}.`;
  }
  if (!profil) return 'Profil Risiko nasabah belum diisi, jadi hanya Produk berisiko sangat rendah yang boleh ditawarkan. Nasabah bisa mengisinya lewat tombol Profil & Penawaran.';
  return null;
}

export const judulPembelian = (d) => `${rp(d.nominal)} – ${d.nama_produk} (${d.institusi})`;

export function renderPembelianDibeli(d, saldoBebas, waktu) {
  const saldo = saldoBebas === null || saldoBebas === undefined ? '' : ` Saldo Bebas sekarang ${rp(saldoBebas)}.`;
  return `Pembelian Demo berhasil (${fmtWaktu(waktu)}): ${judulPembelian(d)}. Kepemilikan bertambah; ini simulasi dan tidak ada uang yang dikirim ke Institusi.${saldo}`;
}

const SEBAB = {
  nasabah: 'karena ditolak nasabah',
  topik_lain: 'karena nasabah membahas hal lain',
  kedaluwarsa: 'karena tidak dikonfirmasi dalam 30 menit',
  saldo_kurang: 'karena Saldo Bebas tidak cukup',
  diganti: 'karena diganti aksi baru',
  di_atas_profil: 'karena Produk ini melebihi Profil Risiko nasabah saat ini',
  di_bawah_minimal: 'karena nominal di bawah minimal pembelian Produk',
  produk_tidak_ada: 'karena Produk sudah tidak tersedia',
  penawaran_tidak_ada: 'karena Penawaran sudah tidak berlaku',
  gagal: 'karena terjadi gangguan saat memproses'
};

export function renderPembelianBatal(d, sebab, waktu) {
  return `Pembelian Demo ${judulPembelian(d)} dibatalkan (${fmtWaktu(waktu)}) ${SEBAB[sebab] || ''}. Belum ada yang dibeli.`.replace(' .', '.');
}

export const renderNominalDiubah = (d, waktu) =>
  `Nasabah mengubah nominal Pembelian Demo ${d.nama_produk} menjadi ${rp(d.nominal)} (${fmtWaktu(waktu)}). Belum dibeli; nominal ini yang berlaku.`;

const TANPA_PENAWARAN = {
  dimatikan: 'Nasabah sudah memilih penawaran tanpa diminta dimatikan, jadi tidak ada kartu Penawaran.',
  tidak_ada_produk: 'Saat ini tidak ada Produk yang sesuai Profil Risiko nasabah, jadi tidak ada kartu Penawaran.'
};

// Baris pembaruan di sesi Notifikasi Dana Darurat penuh jika kartu Penawaran tidak ditampilkan saat dibuka.
export const renderDanaDaruratPenuhTanpaPenawaran = (sebab, waktu) =>
  `Dana Darurat nasabah sudah mencapai target (${fmtWaktu(waktu)}). ${TANPA_PENAWARAN[sebab] || TANPA_PENAWARAN.dimatikan} Sapa nasabah dan ucapkan selamat. Jangan menawarkan Produk.`;
