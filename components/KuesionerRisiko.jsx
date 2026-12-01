'use client';

import { useState } from 'react';
import { PERTANYAAN, hitungProfilRisiko, labelProfil } from '../lib/profilRisiko';

// Kuesioner Profil Risiko (5 pertanyaan). Dipakai langkah onboarding dan modal Profil & Penawaran di /chat.
// onSimpan({ profil, skor }) dipanggil setelah semua pertanyaan dijawab. onLewati opsional (tombol Lewati).
export default function KuesionerRisiko({ busy, labelSimpan = 'Simpan', onSimpan, onLewati, labelLewati = 'Lewati' }) {
  const [jawaban, setJawaban] = useState(() => PERTANYAAN.map(() => null));
  const lengkap = jawaban.every((p) => p !== null);
  const hasil = lengkap ? hitungProfilRisiko(jawaban) : null;

  return (
    <form
      className="kuesioner"
      onSubmit={(e) => {
        e.preventDefault();
        if (hasil) onSimpan(hasil);
      }}
      noValidate
    >
      {PERTANYAAN.map((q, i) => (
        <fieldset key={q.kunci} className="kuesioner-q">
          <legend>{`${i + 1}. ${q.teks}`}</legend>
          {q.pilihan.map((p) => (
            <label key={p.poin} className="kuesioner-opsi">
              <input
                type="radio"
                name={q.kunci}
                value={p.poin}
                checked={jawaban[i] === p.poin}
                disabled={busy}
                onChange={() => setJawaban((j) => j.map((x, k) => (k === i ? p.poin : x)))}
              />
              <span>{p.label}</span>
            </label>
          ))}
        </fieldset>
      ))}
      <p className="kuesioner-hasil" aria-live="polite">
        {hasil ? `Hasil: ${labelProfil(hasil.profil)} (skor ${hasil.skor} dari 15)` : `Terjawab ${jawaban.filter((p) => p !== null).length} dari ${PERTANYAAN.length} pertanyaan`}
      </p>
      <div className="auth-row">
        {onLewati && (
          <button type="button" className="btn ghost" disabled={busy} onClick={onLewati}>
            {labelLewati}
          </button>
        )}
        <button type="submit" className="btn primary" disabled={busy || !hasil}>
          {labelSimpan}
        </button>
      </div>
    </form>
  );
}
