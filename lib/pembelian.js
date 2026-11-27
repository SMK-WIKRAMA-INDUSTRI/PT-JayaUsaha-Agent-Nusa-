// Teks kartu Penawaran dan Pembelian Demo serta pesan pembaruannya (spec 5.4, 5.7, ADR 0003, 0007).
// Semua teks dibekukan saat disisipkan ke riwayat, jadi harus deterministik (rp dan fmtWaktu, tanpa toLocaleString).
import { fmtWaktu, rp } from './format';
import { labelJenis, labelRisiko } from './investasi';
import { labelProfil } from './profilRisiko';

// Data Aksi Tertunda jenis beli_produk (pending_actions.data). Isi Produk ikut disalin supaya kartu dan pembaruan
// tetap sama walau katalog berubah. saran: hasil nominalSaran yang ok. sumber_saran: perkiraan sumber dana nominal saran
// saat kartu dibuat (Kantong Investasi dulu, sisanya Saldo Bebas); sumber sebenarnya dihitung beli_produk_demo saat dibeli.
export function dataPembelian(produk, saran, offerId) {
  const dariKantong = Number(saran.dari_kantong) || 0;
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
    dasar_saran: saran.dasar,
    sumber_saran: { dari_kantong: dariKantong, dari_saldo_bebas: Number(saran.nominal) - dariKantong }
  };
}

const DASAR = {
  rencana: 'pos Investasi dari Rencana Alokasi terakhir yang diterapkan, paling banyak Saldo Bebas dikurangi 1× Pengeluaran Bulanan',
  saldo_bebas: '20% dari Saldo Bebas setelah disisihkan 1× Pengeluaran Bulanan'
};
// Dasar saran jika Kantong Investasi ikut dipakai (isinya lebih dari 0 saat kartu dibuat).
const DASAR_KANTONG = {
  rencana: 'pos Investasi dari Rencana Alokasi terakhir yang diterapkan, paling banyak isi Kantong Investasi ditambah Saldo Bebas setelah disisihkan 1× Pengeluaran Bulanan',
  saldo_bebas: 'seluruh isi Kantong Investasi ditambah 20% dari Saldo Bebas setelah disisihkan 1× Pengeluaran Bulanan'
};

// s: { dari_kantong, dari_saldo_bebas } dari sumberDana atau beli_produk_demo.
export function teksSumberDana(s) {
  const k = Number(s.dari_kantong) || 0;
  const b = Number(s.dari_saldo_bebas) || 0;
  if (k > 0 && b > 0) return `Dana diambil dari Kantong Investasi ${rp(k)} dan Saldo Bebas ${rp(b)}`;
  if (k > 0) return `Dana diambil dari Kantong Investasi ${rp(k)}`;
  return `Dana diambil dari Saldo Bebas ${rp(b)}`;
}

// Data lama tanpa sumber_saran: seluruhnya dari Saldo Bebas.
const sumberSaran = (d) => d.sumber_saran || { dari_kantong: 0, dari_saldo_bebas: Number(d.nominal_saran) };

const MOMEN = {
  rencana_investasi: 'Rencana Alokasi dengan pos Investasi baru saja diterapkan',
  dana_darurat_penuh: 'Dana Darurat nasabah baru mencapai target',
  ringkasan_sehat: 'Ringkasan Bulanan nasabah berstatus Hemat atau Aman'
};

const BELUM = {
  saldo_bebas_kurang: 'Saldo Bebas ditambah Kantong Investasi belum cukup untuk minimal pembelian Produk ini.',
  cadangan_sebulan: 'Kantong Investasi masih kosong dan Saldo Bebas belum melebihi kebutuhan satu bulan (1× Pengeluaran Bulanan), jadi bank belum menyarankan berinvestasi sekarang.',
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
  const sumber = sumberSaran(d);
  const dasar = (Number(sumber.dari_kantong) > 0 ? DASAR_KANTONG : DASAR)[d.dasar_saran] || 'aturan bank';
  return [
    'KARTU PEMBELIAN DEMO (Promosi; Produk dan nominal saran dihitung bank, bukan saran investasi pribadi)',
    ...barisProduk(d.nama_produk, d.institusi, d.jenis, d.risiko, d.imbal_hasil, d.minimal),
    `Nominal saran: ${rp(d.nominal_saran)} (${dasar})`,
    `Sumber dana nominal saran: ${teksSumberDana(sumber)}. Saat dibeli, Kantong Investasi selalu dipakai dulu, sisanya dari Saldo Bebas.`,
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

// sumber: { dari_kantong, dari_saldo_bebas, kantong_sekarang } dari pembelian yang baru dijalankan, atau null jika gagal dibaca.
export function renderPembelianDibeli(d, saldoBebas, waktu, sumber = null) {
  const asal = sumber ? ` ${teksSumberDana(sumber)}.` : '';
  const saldo = saldoBebas === null || saldoBebas === undefined ? '' : ` Saldo Bebas sekarang ${rp(saldoBebas)}.`;
  const pakaiKantong = sumber && Number(sumber.dari_kantong) > 0 && sumber.kantong_sekarang !== null && sumber.kantong_sekarang !== undefined;
  const kantong = pakaiKantong ? ` Kantong Investasi sekarang ${rp(sumber.kantong_sekarang)}.` : '';
  return `Pembelian Demo berhasil (${fmtWaktu(waktu)}): ${judulPembelian(d)}.${asal} Kepemilikan bertambah; ini simulasi dan tidak ada uang yang dikirim ke Institusi.${saldo}${kantong}`;
}

const SEBAB = {
  nasabah: 'karena ditolak nasabah',
  topik_lain: 'karena nasabah membahas hal lain',
  kedaluwarsa: 'karena tidak dikonfirmasi dalam 30 menit',
  saldo_kurang: 'karena Saldo Bebas ditambah Kantong Investasi tidak cukup',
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
