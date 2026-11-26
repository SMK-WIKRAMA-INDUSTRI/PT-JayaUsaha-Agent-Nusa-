'use client';

import { fmtWaktu, rp } from '../../lib/format';
import { labelJenis } from '../../lib/investasi';
import { persenTeks } from '../../lib/portofolio';

const kelas = (n) => (n < 0 ? 'rugi' : 'untung');
const teks = (n) => (n < 0 ? '−' + rp(-n) : '+' + rp(n));

// Kartu Laporan Portofolio. Datanya dibekukan saat kartu dibuat (card.data), sama dengan teks yang dibaca agent.
export default function LaporanCard({ data: l }) {
  return (
    <div className="msg bot plan-card" role="group" aria-label="Kartu Laporan Portofolio">
      <div className="plan-title">Laporan Portofolio</div>
      <ul className="plan-list">
        {l.kepemilikan.map((k) => (
          <li key={k.holding_id} className="plan-row">
            <span className="plan-label">
              {k.nama}
              <small>{`${k.institusi} · ${labelJenis(k.jenis)} · modal ${rp(k.modal)} · bulan ke-${k.bulan_ke}`}</small>
            </span>
            <span className="plan-amt porto-amt">
              {rp(k.nilai)}
              <small className={kelas(k.untung)}>{`${teks(k.untung)} (${persenTeks(k.persen_bp)})`}</small>
            </span>
          </li>
        ))}
      </ul>
      <p className="ring-total">
        {`Total ${rp(l.total_nilai)} dari modal ${rp(l.total_modal)}`}
        <small className={kelas(l.total_untung)}>{`${teks(l.total_untung)} (${persenTeks(l.persen_bp)})`}</small>
      </p>
      <p className="small card-hint">{`Nilai simulasi, bukan harga pasar. Dibuat ${fmtWaktu(l.dibuat_pada)}.`}</p>
    </div>
  );
}
