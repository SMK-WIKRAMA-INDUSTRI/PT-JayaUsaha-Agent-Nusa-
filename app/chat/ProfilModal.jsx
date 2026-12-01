'use client';

import { useEffect, useRef, useState } from 'react';
import KuesionerRisiko from '../../components/KuesionerRisiko';
import { labelProfil } from '../../lib/profilRisiko';
import { createClient } from '../../lib/supabase/browser';

// Modal Profil & Penawaran: mengisi ulang kuesioner Profil Risiko dan menyalakan atau mematikan penawaran tanpa diminta
// (profiles.tawaran_proaktif). Browser boleh meng-update baris profil sendiri (RLS "ubah milik sendiri").
export default function ProfilModal({ open, onClose, onSaved }) {
  const [profil, setProfil] = useState(undefined); // undefined = memuat
  const [tawaran, setTawaran] = useState(true);
  const [ulang, setUlang] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const boxRef = useRef(null);

  useEffect(() => {
    if (!open) return;
    setErr('');
    setUlang(false);
    setProfil(undefined);
    createClient()
      .from('profiles')
      .select('profil_risiko, tawaran_proaktif')
      .maybeSingle()
      .then(({ data, error }) => {
        if (error || !data) return setErr('Profil gagal dimuat.');
        setProfil(data.profil_risiko || null);
        setTawaran(data.tawaran_proaktif !== false);
      });
    const onKey = (e) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKey);
    setTimeout(() => boxRef.current && boxRef.current.focus(), 0);
    return () => document.removeEventListener('keydown', onKey);
  }, [open]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!open) return null;

  const ubah = async (kolom, pesan) => {
    setBusy(true);
    setErr('');
    try {
      const supabase = createClient();
      const {
        data: { user }
      } = await supabase.auth.getUser();
      if (!user) throw new Error('Sesi login berakhir. Silakan masuk lagi.');
      const { data, error } = await supabase.from('profiles').update(kolom).eq('user_id', user.id).select('profil_risiko, tawaran_proaktif');
      if (error) throw new Error(error.message);
      if (!data || !data.length) throw new Error('Profil tidak ditemukan.');
      setProfil(data[0].profil_risiko || null);
      setTawaran(data[0].tawaran_proaktif !== false);
      if (onSaved) onSaved(pesan);
      return true;
    } catch (e) {
      setErr((e && e.message) || 'Gagal menyimpan.');
      return false;
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="modal-backdrop" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="glass modal" role="dialog" aria-modal="true" aria-labelledby="profil-judul" tabIndex={-1} ref={boxRef}>
        <div className="modal-head">
          <h2 id="profil-judul">Profil &amp; Penawaran</h2>
          <button type="button" className="btn ghost" onClick={onClose}>Tutup</button>
        </div>
        {profil === undefined && !err ? (
          <p className="small">Memuat profil…</p>
        ) : (
          <>
            <section className="modal-sec">
              <h3>Profil Risiko</h3>
              <p className="small">
                {`Saat ini: ${labelProfil(profil)}. Profil ini menentukan Produk yang boleh ditawarkan. Percakapan yang sudah berjalan tetap memakai data saat percakapan dimulai, tetapi Produk berikutnya dipilih dengan profil terbaru.`}
              </p>
              {ulang ? (
                <KuesionerRisiko
                  busy={busy}
                  labelSimpan="Simpan profil"
                  labelLewati="Batal"
                  onLewati={() => setUlang(false)}
                  onSimpan={async ({ profil: p }) => {
                    if (await ubah({ profil_risiko: p }, `Profil Risiko tersimpan: ${labelProfil(p)}.`)) setUlang(false);
                  }}
                />
              ) : (
                <button type="button" className="btn ghost" disabled={busy} onClick={() => setUlang(true)}>
                  {profil ? 'Isi ulang kuesioner' : 'Isi kuesioner'}
                </button>
              )}
            </section>
            <section className="modal-sec">
              <h3>Penawaran tanpa diminta</h3>
              <label className="switch-row">
                <input
                  type="checkbox"
                  checked={tawaran}
                  disabled={busy}
                  onChange={(e) =>
                    ubah({ tawaran_proaktif: e.target.checked }, e.target.checked ? 'Penawaran tanpa diminta dinyalakan.' : 'Penawaran tanpa diminta dimatikan.')
                  }
                />
                <span>Tawarkan Produk saat momen yang pas (paling banyak 1 kali per minggu)</span>
              </label>
              <p className="small">Jika dimatikan, Produk hanya muncul saat Anda sendiri bertanya tentang investasi.</p>
            </section>
          </>
        )}
        {err && <p className="plan-err" role="alert">{err}</p>}
      </div>
    </div>
  );
}
