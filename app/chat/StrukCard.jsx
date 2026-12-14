'use client';

import { useEffect, useState } from 'react';
import { cancelAction, confirmAction, updateActionRincian } from '../../lib/api';
import { fmtTanggal, rp } from '../../lib/format';
import { DAFTAR_KATEGORI, labelKategori } from '../../lib/kategori';
import { createClient } from '../../lib/supabase/browser';

const KOLOM = 'id, status, data, kedaluwarsa_at';
const keDraft = (d) => d.rincian.map((r) => ({ kategori: r.kategori, nominal: String(r.nominal) }));
const angka = (s) => Number(String(s).replace(/\D/g, '')) || 0;

// Kartu Struk (Aksi Tertunda catat_struk, ADR 0007 dan 0008). Status dibaca langsung dari tabel (RLS).
// Selama menunggu, kategori dan nominal tiap baris bisa diubah. Perubahan harus disimpan dulu sebelum Catat.
export default function StrukCard({ actionId, tick, disabled, onChanged, onDraft }) {
  const [aksi, setAksi] = useState(null);
  const [draft, setDraft] = useState([]);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);

  const muat = () =>
    createClient()
      .from('pending_actions')
      .select(KOLOM)
      .eq('id', actionId)
      .maybeSingle()
      .then(({ data, error }) => {
        if (error || !data) throw new Error('Kartu Struk gagal dimuat.');
        return data;
      });
  // pertahankan: draft yang belum disimpan tidak ditimpa (muat ulang karena giliran lain, atau simpan yang gagal),
  // selama aksi masih menunggu dan jumlah barisnya sama.
  const pasang = (a, pertahankan = false) => {
    setAksi(a);
    setDraft((rows) => (pertahankan && a.status === 'menunggu' && rows.length === a.data.rincian.length ? rows : keDraft(a.data)));
  };

  useEffect(() => {
    let cancelled = false;
    muat()
      .then((a) => !cancelled && pasang(a, true))
      .catch((e) => !cancelled && setErr(e.message));
    return () => {
      cancelled = true;
    };
  }, [actionId, tick]); // eslint-disable-line react-hooks/exhaustive-deps

  // Perubahan yang belum disimpan dilaporkan lewat onDraft, supaya jawaban "ya" di chat ditahan dulu
  // (kalau tidak, struk tercatat dengan rincian lama dan perubahannya hilang).
  const belumDisimpan =
    !!aksi &&
    aksi.status === 'menunggu' &&
    new Date(aksi.kedaluwarsa_at) > new Date() &&
    draft.length === aksi.data.rincian.length &&
    draft.some((r, i) => r.kategori !== aksi.data.rincian[i].kategori || angka(r.nominal) !== aksi.data.rincian[i].nominal);
  useEffect(() => {
    if (onDraft) onDraft(actionId, belumDisimpan);
  }, [actionId, belumDisimpan]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => () => onDraft && onDraft(actionId, false), [actionId]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!aksi) return <div className="msg bot plan-card">{err || 'Memuat Kartu Struk…'}</div>;

  const d = aksi.data;
  const kedaluwarsa = aksi.status === 'menunggu' && new Date(aksi.kedaluwarsa_at) <= new Date();
  const terbuka = aksi.status === 'menunggu' && !kedaluwarsa;
  const statusText = kedaluwarsa ? 'Kedaluwarsa' : aksi.status === 'dijalankan' ? 'Sudah dicatat' : aksi.status === 'batal' ? 'Dibatalkan' : '';
  const baris = terbuka ? draft : keDraft(d);
  const berubah = terbuka && belumDisimpan;
  const total = terbuka ? draft.reduce((s, r) => s + angka(r.nominal), 0) : d.total;
  const mati = busy || disabled;

  const ubah = (i, patch) => setDraft((rows) => rows.map((r, j) => (j === i ? { ...r, ...patch } : r)));

  const jalankan = async (fn) => {
    setBusy(true);
    setErr('');
    let berhasil = false;
    try {
      await fn();
      berhasil = true;
      if (onChanged) onChanged();
    } catch (e) {
      setErr((e && e.message) || 'Gagal memproses Kartu Struk.');
    } finally {
      try {
        pasang(await muat(), !berhasil);
      } catch {
        /* status lama tetap tampil */
      }
      setBusy(false);
    }
  };

  return (
    <div className="msg bot plan-card struk-card" role="group" aria-label="Kartu Struk">
      <div className="plan-title">{`Struk ${d.toko}`}</div>
      {d.tanggal && <p className="small struk-tgl">{fmtTanggal(d.tanggal)}</p>}
      <ul className="plan-list">
        {baris.map((r, i) => (
          <li className="plan-row" key={i}>
            <span className="plan-label">
              {terbuka ? (
                <select className="plan-select" aria-label={`Kategori baris ${i + 1}`} value={r.kategori} disabled={mati} onChange={(e) => ubah(i, { kategori: e.target.value })}>
                  {DAFTAR_KATEGORI.map((k) => (
                    <option key={k} value={k}>
                      {labelKategori(k)}
                    </option>
                  ))}
                </select>
              ) : (
                labelKategori(r.kategori)
              )}
              <small>{d.rincian[i].barang.join(', ')}</small>
            </span>
            {terbuka ? (
              <input
                className="plan-input"
                inputMode="numeric"
                aria-label={`Nominal baris ${i + 1}`}
                value={r.nominal}
                disabled={mati}
                onChange={(e) => ubah(i, { nominal: e.target.value.replace(/\D/g, '') })}
              />
            ) : (
              <span className="plan-amt">{rp(r.nominal)}</span>
            )}
          </li>
        ))}
        <li className="plan-row struk-total">
          <span className="plan-label">Total</span>
          <span className="plan-amt">{rp(total)}</span>
        </li>
      </ul>
      {err && <p className="plan-err" role="alert">{err}</p>}
      {!terbuka ? (
        <span className="small">{statusText}</span>
      ) : berubah ? (
        <>
          <p className="small card-hint">Simpan perubahan dulu sebelum mencatat.</p>
          <div className="row">
            <button
              type="button"
              className="btn primary"
              disabled={mati}
              onClick={() => jalankan(() => updateActionRincian(aksi.id, draft.map((r) => ({ kategori: r.kategori, nominal: angka(r.nominal) }))))}
            >
              Simpan perubahan
            </button>
            <button type="button" className="btn ghost" disabled={mati} onClick={() => setDraft(keDraft(d))}>
              Urungkan
            </button>
          </div>
        </>
      ) : (
        <>
          <p className="small card-hint">Belum tercatat. Periksa kategori dan nominal, lalu tekan Catat atau jawab "ya".</p>
          <div className="row">
            <button type="button" className="btn primary" disabled={mati} onClick={() => jalankan(() => confirmAction(aksi.id))}>
              Catat
            </button>
            <button type="button" className="btn ghost" disabled={mati} onClick={() => jalankan(() => cancelAction(aksi.id))}>
              Batal
            </button>
          </div>
        </>
      )}
    </div>
  );
}
