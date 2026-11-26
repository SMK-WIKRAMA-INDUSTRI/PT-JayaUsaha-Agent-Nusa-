'use client';

// Panel Demo (spec 5.8). Tahap 4: Gaji masuk, Belanja acak, Skenario boros, Simulasikan 1 bulan hasil investasi,
// Penuhi Dana Darurat, dan Reset data demo.
export default function DemoPanel({ disabled, onGaji, onBelanja, onBoros, onValuasi, onDanaDarurat, onReset }) {
  return (
    <details className="demo-panel">
      <summary>Panel Demo</summary>
      <p className="demo-note">Simulasi untuk demo. Semua kejadian lewat jalur yang sama dengan kejadian sungguhan.</p>
      <div className="demo-actions">
        <button type="button" className="btn ghost" disabled={disabled} onClick={onGaji}>Gaji masuk</button>
        <button type="button" className="btn ghost" disabled={disabled} onClick={onBelanja}>Belanja acak</button>
        <button type="button" className="btn ghost" disabled={disabled} onClick={onBoros}>Skenario boros</button>
        <button type="button" className="btn ghost" disabled={disabled} onClick={onValuasi}>Simulasikan 1 bulan hasil investasi</button>
        <button type="button" className="btn ghost" disabled={disabled} onClick={onDanaDarurat}>Penuhi Dana Darurat</button>
        <button type="button" className="btn ghost danger" disabled={disabled} onClick={onReset}>Reset data demo</button>
      </div>
    </details>
  );
}
