export function fail(status, message) {
  return Response.json({ error: { message } }, { status, headers: { 'Cache-Control': 'no-store' } });
}

// Kode error dari fungsi Postgres (raise exception) -> pesan untuk Nasabah.
const PESAN_DB = {
  SALDO_BEBAS_KURANG: [409, 'Saldo Bebas tidak cukup.'],
  RENCANA_TIDAK_ADA: [404, 'Rencana Alokasi tidak ditemukan.'],
  RENCANA_SUDAH_DIPUTUSKAN: [409, 'Rencana ini sudah diterapkan atau diabaikan.'],
  RENCANA_KEDALUWARSA: [409, 'Rencana ini sudah kedaluwarsa.'],
  GOAL_TIDAK_ADA: [409, 'Salah satu Goal di rencana ini sudah dihapus.'],
  REKENING_TIDAK_ADA: [404, 'Rekening tidak ditemukan.'],
  AKSI_TIDAK_ADA: [404, 'Aksi tidak ditemukan.'],
  AKSI_SUDAH_DIPUTUSKAN: [409, 'Aksi ini sudah dijalankan atau dibatalkan.'],
  AKSI_KEDALUWARSA: [409, 'Aksi ini sudah kedaluwarsa. Sampaikan lagi ke Agent Nusa kalau masih mau.'],
  AKSI_TIDAK_DIDUKUNG: [400, 'Jenis aksi ini belum didukung.'],
  PRODUK_TIDAK_ADA: [404, 'Produk tidak ditemukan.'],
  PRODUK_DI_ATAS_PROFIL: [409, 'Produk ini melebihi Profil Risiko Anda saat ini.'],
  NOMINAL_DI_BAWAH_MINIMAL: [409, 'Nominal di bawah minimal pembelian Produk ini.'],
  PENAWARAN_TIDAK_ADA: [404, 'Penawaran tidak ditemukan.'],
  KEPEMILIKAN_TIDAK_ADA: [404, 'Kepemilikan tidak ditemukan.'],
  VALUASI_BENTROK: [409, 'Valuasi bulan ini sedang dibuat. Coba lagi sebentar.'],
  VALUASI_TIDAK_VALID: [400, 'Nilai valuasi tidak valid.'],
  KANTONG_TIDAK_VALID: [400, 'Kantong tidak valid.'],
  SALDO_KANTONG_KURANG: [409, 'Isi Kantong tidak cukup.']
};

export function failDb(error) {
  const msg = (error && error.message) || '';
  const kode = Object.keys(PESAN_DB).find((k) => msg.includes(k));
  if (!kode) return fail(500, msg || 'Terjadi kesalahan di database.');
  const [status, pesan] = PESAN_DB[kode];
  return fail(status, pesan);
}
