'use client';

import { useEffect, useState } from 'react';
import { cancelAction, confirmAction, updateActionNominal } from '../../lib/api';
import { rp } from '../../lib/format';
import { labelJenis, labelRisiko } from '../../lib/investasi';
import { createClient } from '../../lib/supabase/browser';

const KOLOM = 'id, status, data, kedaluwarsa_at';
const fmtNum = (n) => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, '.');

// Kartu Pembelian Demo (Aksi Tertunda, ADR 0007). Nominal saran dihitung server dan bisa diedit: nominal baru disimpan
// lewat PATCH sebelum Beli, supaya jawaban "ya" di chat juga memakai nominal itu. Status dibaca dari tabel (RLS).
export default function PembelianCard({ actionId, tick, disabled, onChanged }) {
  const [aksi, setAksi] = useState(null);
  const [nominal, setNominal] = useState(null); // null = belum diedit
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);

  const muat = () =>
    createClient()
      .from('pending_actions')
      .select(KOLOM)
      .eq('id', actionId)
      .maybeSingle()
      .then(({ data, error }) => {
        if (error || !data) throw new Error('Pembelian Demo gagal dimuat.');
        return data;
      });

  useEffect(() => {
    let cancelled = false;
    muat()
      .then((d) => !cancelled && setAksi(d))
      .catch((e) => !cancelled && setErr(e.message));
    return () => {
      cancelled = true;
    };
  }, [actionId, tick]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!aksi) return <div className="msg bot plan-card">{err || 'Memuat Pembelian Demo…'}</div>;

  const d = aksi.data;
  const kedaluwarsa = aksi.status === 'menunggu' && new Date(aksi.kedaluwarsa_at) <= new Date();
  const terbuka = aksi.status === 'menunggu' && !kedaluwarsa;
  const statusText = kedaluwarsa ? 'Kedaluwarsa' : aksi.status === 'dijalankan' ? 'Sudah dibeli' : aksi.status === 'batal' ? 'Dibatalkan' : '';
  const nilai = nominal === null ? Number(d.nominal) : nominal;
  const diedit = nominal !== null && nominal !== Number(d.nominal);

  const act = async (fn) => {
    setBusy(true);
    setErr('');
    try {
      await fn();
      setNominal(null);
      if (onChanged) onChanged();
    } catch (e) {
      setErr((e && e.message) || 'Gagal memproses pembelian.');
    } finally {
      try {
        setAksi(await muat());
      } catch {
        /* status lama tetap tampil */
      }
      setBusy(false);
    }
  };
  const simpanNominal = () => updateActionNominal(aksi.id, nilai);
  const beli = async () => {
    if (diedit) await simpanNominal();
    await confirmAction(aksi.id);
  };

  return (
    <div className="msg bot plan-card" role="group" aria-label="Kartu Pembelian Demo">
      <div className="ring-head">
        <span className="plan-title">{`Pembelian Demo ${d.nama_produk}`}</span>
        <span className="promo-badge">Promosi</span>
      </div>
      <ul className="plan-list">
        <li className="plan-row">
          <span className="plan-label">
            {d.institusi}
            <small>{`${labelJenis(d.jenis)} · risiko ${labelRisiko(d.risiko)}`}</small>
          </span>
          <span className="plan-amt">{d.imbal_hasil}</span>
        </li>
        <li className="plan-row">
          <span className="plan-label">
            Nominal
            <small>{`Saran bank ${rp(d.nominal_saran)} · minimal ${rp(d.minimal)}`}</small>
          </span>
          {terbuka ? (
            <input
              className="plan-input"
              inputMode="numeric"
              aria-label="Nominal pembelian dalam rupiah"
              value={fmtNum(nilai)}
              disabled={busy || disabled}
              onChange={(e) => {
                const digits = e.target.value.replace(/\D/g, '').slice(0, 11);
                setNominal(digits === '' ? 0 : Number(digits));
              }}
            />
          ) : (
            <span className="plan-amt">{rp(d.nominal)}</span>
          )}
        </li>
      </ul>
      <p className="small disclaimer">{d.disclaimer}</p>
      {err && <p className="plan-err" role="alert">{err}</p>}
      {terbuka ? (
        <>
          <p className="small card-hint">Belum dibeli. Ini simulasi, tidak ada uang yang dikirim ke Institusi. Tekan Beli atau jawab "ya".</p>
          <div className="row">
            <button type="button" className="btn primary" disabled={busy || disabled || nilai <= 0} onClick={() => act(beli)}>
              Beli
            </button>
            {diedit && (
              <button type="button" className="btn ghost" disabled={busy || disabled} onClick={() => act(simpanNominal)}>
                Simpan nominal
              </button>
            )}
            <button type="button" className="btn ghost" disabled={busy || disabled} onClick={() => act(() => cancelAction(aksi.id))}>
              Batal
            </button>
          </div>
        </>
      ) : (
        <span className="small">{statusText}</span>
      )}
    </div>
  );
}
