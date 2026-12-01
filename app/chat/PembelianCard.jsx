'use client';

import { useEffect, useState } from 'react';
import { cancelAction, confirmAction, updateActionNominal } from '../../lib/api';
import { rp } from '../../lib/format';
import { labelJenis, labelRisiko, sumberDana } from '../../lib/investasi';
import { teksSumberDana } from '../../lib/pembelian';
import { createClient } from '../../lib/supabase/browser';

const KOLOM = 'id, status, data, kedaluwarsa_at';
const fmtNum = (n) => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, '.');

// Kartu Pembelian Demo (Aksi Tertunda, ADR 0007). Nominal saran dihitung server dan bisa diedit: nominal baru disimpan
// lewat PATCH sebelum Beli, supaya jawaban "ya" di chat juga memakai nominal itu. Status dibaca dari tabel (RLS).
// Nominal yang diedit tetapi belum disimpan disimpan otomatis saat kolom ditinggalkan, dan dilaporkan lewat onDraft
// supaya chat menolak mengirim pesan (jawaban "ya" akan membeli nominal lama).
// Dana diambil dari Kantong Investasi dulu, sisanya dari Saldo Bebas; maksimal = Saldo Bebas + Kantong Investasi (dicek ulang server).
export default function PembelianCard({ actionId, tick, disabled, onChanged, onDraft }) {
  const [aksi, setAksi] = useState(null);
  const [nominal, setNominal] = useState(null); // null = belum diedit
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const [dana, setDana] = useState(null); // { saldoBebas, kantong } atau null jika belum/gagal dimuat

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

  const muatDana = () => {
    const supabase = createClient();
    return Promise.all([
      supabase.from('v_saldo_bebas').select('saldo_bebas').maybeSingle(),
      supabase.from('v_saldo_kantong').select('saldo').eq('jenis', 'investasi').maybeSingle()
    ]).then(([{ data: s, error: e1 }, { data: k, error: e2 }]) => {
      if (e1 || e2 || !s) return null;
      return { saldoBebas: Number(s.saldo_bebas), kantong: k ? Math.max(0, Number(k.saldo)) : 0 };
    });
  };

  useEffect(() => {
    let cancelled = false;
    muat()
      .then((d) => !cancelled && setAksi(d))
      .catch((e) => !cancelled && setErr(e.message));
    muatDana()
      .then((x) => !cancelled && setDana(x))
      .catch(() => !cancelled && setDana(null));
    return () => {
      cancelled = true;
    };
  }, [actionId, tick]); // eslint-disable-line react-hooks/exhaustive-deps

  const d = aksi && aksi.data;
  const kedaluwarsa = !!aksi && aksi.status === 'menunggu' && new Date(aksi.kedaluwarsa_at) <= new Date();
  const terbuka = !!aksi && aksi.status === 'menunggu' && !kedaluwarsa;
  const nilai = nominal === null || !d ? (d ? Number(d.nominal) : 0) : nominal;
  const diedit = !!d && nominal !== null && nominal !== Number(d.nominal);
  const belumDisimpan = terbuka && diedit;

  useEffect(() => {
    if (onDraft) onDraft(actionId, belumDisimpan);
  }, [actionId, belumDisimpan]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => () => onDraft && onDraft(actionId, false), [actionId]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!aksi) return <div className="msg bot plan-card">{err || 'Memuat Pembelian Demo…'}</div>;

  const statusText = kedaluwarsa ? 'Kedaluwarsa' : aksi.status === 'dijalankan' ? 'Sudah dibeli' : aksi.status === 'batal' ? 'Dibatalkan' : '';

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
      muatDana()
        .then(setDana)
        .catch(() => setDana(null));
      setBusy(false);
    }
  };
  const simpanNominal = () => updateActionNominal(aksi.id, nilai);
  const beli = async () => {
    if (diedit) await simpanNominal();
    await confirmAction(aksi.id);
  };
  // Tombol kartu tidak mengambil fokus dari kolom nominal, supaya blur (simpan otomatis) tidak mendahului klik tombol.
  const tahanFokus = (e) => e.preventDefault();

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
            <small>{`Saran bank ${rp(d.nominal_saran)} · minimal ${rp(d.minimal)}${terbuka && dana ? ` · maksimal ${rp(dana.saldoBebas + dana.kantong)}` : ''}`}</small>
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
              onBlur={() => {
                if (diedit && !busy) act(simpanNominal);
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter') e.currentTarget.blur();
              }}
            />
          ) : (
            <span className="plan-amt">{rp(d.nominal)}</span>
          )}
        </li>
      </ul>
      {terbuka && dana && nilai > 0 && (
        <p className="small card-hint">
          {nilai > dana.saldoBebas + dana.kantong
            ? `Nominal melebihi dana yang tersedia (maksimal ${rp(dana.saldoBebas + dana.kantong)}).`
            : `${teksSumberDana(sumberDana({ nominal: nilai, kantongInvestasi: dana.kantong }))}.`}
        </p>
      )}
      <p className="small disclaimer">{d.disclaimer}</p>
      {err && <p className="plan-err" role="alert">{err}</p>}
      {terbuka ? (
        <>
          <p className="small card-hint">
            {diedit ? 'Simpan nominal dulu, lalu tekan Beli atau jawab "ya".' : 'Belum dibeli. Ini simulasi, tidak ada uang yang dikirim ke Institusi. Tekan Beli atau jawab "ya".'}
          </p>
          <div className="row">
            <button type="button" className="btn primary" disabled={busy || disabled || nilai <= 0} onMouseDown={tahanFokus} onClick={() => act(beli)}>
              Beli
            </button>
            {diedit && (
              <button type="button" className="btn ghost" disabled={busy || disabled} onMouseDown={tahanFokus} onClick={() => act(simpanNominal)}>
                Simpan nominal
              </button>
            )}
            <button type="button" className="btn ghost" disabled={busy || disabled} onMouseDown={tahanFokus} onClick={() => act(() => cancelAction(aksi.id))}>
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
