export { rp } from './format';

// Key Netra dan Deepgram ada di env server, jadi pengaturan browser tinggal catatan lampiran.
export const DEFAULTS = {
  contextText: ''
};

// Batas panjang satu lampiran (catatan teks atau isi PDF). Lebih dari ini, bagian akhirnya dipotong server.
export const MAX_CONTEXT = 60000;

export function normalizeSettings(d) {
  return {
    contextText: String(d.contextText || '').trim()
  };
}

export const CHIPS = [
  ['Catat jajan', 'Tadi aku jajan bakso 25 ribu.'],
  ['Belanja bulan ini', 'Pengeluaranku bulan ini gimana?'],
  ['Mau investasi', 'Aku mau coba investasi reksadana.'],
  ['Investasiku', 'Investasiku gimana?'],
  ['Cek status transfer', 'Transfer saya ke Rina kemarin belum masuk, tolong dicek.']
];
