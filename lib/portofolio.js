// Laporan Portofolio (spec 5.7 langkah 5, CONTEXT.md). Fungsi murni: angka dari valuasi terakhir, bukan dari AI.
import { fmtWaktu, rp } from './format';
import { labelJenis } from './investasi';

// Persen dalam basis poin (1% = 100) supaya teksnya deterministik: 123 -> '+1,23%', -50 -> '-0,50%', 0 -> '0,00%'.
export const basisPoin = (untung, modal) => (Number(modal) > 0 ? Math.round((Number(untung) * 10000) / Number(modal)) : 0);
export function persenTeks(bp) {
  const abs = Math.abs(bp);
  const tanda = bp > 0 ? '+' : bp < 0 ? '-' : '';
  return `${tanda}${Math.floor(abs / 100)},${String(abs % 100).padStart(2, '0')}%`;
}
export const untungRugiTeks = (n) => (n < 0 ? `rugi ${rp(-n)}` : `untung ${rp(n)}`);

// rows: baris v_kepemilikan { holding_id, nama_produk, institusi, jenis, modal, nilai_terkini, bulan_ke, created_at }.
export function hitungLaporan({ kepemilikan, now }) {
  const daftar = [...kepemilikan]
    .sort((a, b) => new Date(a.created_at) - new Date(b.created_at) || (a.holding_id < b.holding_id ? -1 : a.holding_id > b.holding_id ? 1 : 0))
    .map((k) => {
      const modal = Number(k.modal);
      const nilai = Number(k.nilai_terkini);
      return {
        holding_id: k.holding_id,
        nama: k.nama_produk,
        institusi: k.institusi,
        jenis: k.jenis,
        modal,
        nilai,
        untung: nilai - modal,
        persen_bp: basisPoin(nilai - modal, modal),
        bulan_ke: Number(k.bulan_ke)
      };
    });
  const totalModal = daftar.reduce((a, k) => a + k.modal, 0);
  const totalNilai = daftar.reduce((a, k) => a + k.nilai, 0);
  return {
    dibuat_pada: now.toISOString(),
    kepemilikan: daftar,
    total_modal: totalModal,
    total_nilai: totalNilai,
    total_untung: totalNilai - totalModal,
    persen_bp: basisPoin(totalNilai - totalModal, totalModal)
  };
}

// Teks kartu untuk prompt (dibekukan saat disisipkan).
export function renderLaporan(l) {
  const lines = [
    `KARTU LAPORAN PORTOFOLIO (dibuat ${fmtWaktu(l.dibuat_pada)}; nilai dari valuasi simulasi terakhir, bukan harga pasar)`,
    `Jumlah Kepemilikan: ${l.kepemilikan.length}`
  ];
  for (const k of l.kepemilikan) {
    lines.push(
      `- ${k.nama} (${k.institusi}, ${labelJenis(k.jenis)}): modal ${rp(k.modal)}, nilai terkini ${rp(k.nilai)}, ${untungRugiTeks(k.untung)} (${persenTeks(k.persen_bp)}), valuasi bulan ke-${k.bulan_ke}`
    );
  }
  lines.push(`Total: modal ${rp(l.total_modal)}, nilai terkini ${rp(l.total_nilai)}, ${untungRugiTeks(l.total_untung)} (${persenTeks(l.persen_bp)})`);
  lines.push('Kepemilikan belum bisa dicairkan di demo ini.');
  return lines.join('\n');
}
