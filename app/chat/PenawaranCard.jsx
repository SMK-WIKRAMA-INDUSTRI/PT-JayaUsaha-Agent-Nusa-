'use client';

import { useEffect, useState } from 'react';
import { clickOffer } from '../../lib/api';
import { rp } from '../../lib/format';
import { labelJenis, labelRisiko } from '../../lib/investasi';
import { createClient } from '../../lib/supabase/browser';

const KOLOM = 'id, status, momen, products(nama, jenis, risiko, minimal_nominal, imbal_hasil_indikatif, disclaimer, institutions(nama))';

// Kartu Penawaran (Momen 2, 3, 4). Selalu berlabel Promosi dan membawa disclaimer (spec 5.4). Status dibaca dari tabel (RLS).
// Tertarik -> server menyiapkan kartu Pembelian Demo di sesi yang sama (onChanged memuat ulang riwayat).
export default function PenawaranCard({ offerId, tick, disabled, onChanged, onInfo }) {
  const [offer, setOffer] = useState(null);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);

  const muat = () =>
    createClient()
      .from('product_offers')
      .select(KOLOM)
      .eq('id', offerId)
      .maybeSingle()
      .then(({ data, error }) => {
        if (error || !data || !data.products) throw new Error('Penawaran gagal dimuat.');
        return data;
      });

  useEffect(() => {
    let cancelled = false;
    muat()
      .then((d) => !cancelled && setOffer(d))
      .catch((e) => !cancelled && setErr(e.message));
    return () => {
      cancelled = true;
    };
  }, [offerId, tick]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!offer) return <div className="msg bot plan-card">{err || 'Memuat Penawaran…'}</div>;
  const p = offer.products;

  const tertarik = async () => {
    setBusy(true);
    setErr('');
    try {
      const res = await clickOffer(offer.id);
      if (res.status === 'belum_disarankan' && onInfo) onInfo(res.pesan);
      if (onChanged) onChanged();
    } catch (e) {
      setErr((e && e.message) || 'Gagal memproses penawaran.');
    } finally {
      try {
        setOffer(await muat());
      } catch {
        /* status lama tetap tampil */
      }
      setBusy(false);
    }
  };

  return (
    <div className="msg bot plan-card" role="group" aria-label="Kartu Penawaran Produk">
      <div className="ring-head">
        <span className="plan-title">{p.nama}</span>
        <span className="promo-badge">Promosi</span>
      </div>
      <ul className="plan-list">
        <li className="plan-row">
          <span className="plan-label">Institusi</span>
          <span className="plan-amt">{p.institutions ? p.institutions.nama : '-'}</span>
        </li>
        <li className="plan-row">
          <span className="plan-label">Jenis</span>
          <span className="plan-amt">{labelJenis(p.jenis)}</span>
        </li>
        <li className="plan-row">
          <span className="plan-label">Tingkat risiko</span>
          <span className="plan-amt">{labelRisiko(p.risiko)}</span>
        </li>
        <li className="plan-row">
          <span className="plan-label">
            Imbal hasil indikatif
            <small>tidak dijamin</small>
          </span>
          <span className="plan-amt">{p.imbal_hasil_indikatif}</span>
        </li>
        <li className="plan-row">
          <span className="plan-label">Minimal pembelian</span>
          <span className="plan-amt">{rp(p.minimal_nominal)}</span>
        </li>
      </ul>
      <p className="small disclaimer">{p.disclaimer}</p>
      {err && <p className="plan-err" role="alert">{err}</p>}
      {offer.status === 'ditampilkan' ? (
        <div className="row">
          <button type="button" className="btn primary" disabled={busy || disabled} onClick={tertarik}>
            Tertarik
          </button>
        </div>
      ) : (
        <span className="small">{offer.status === 'dibeli' ? 'Sudah dibeli' : 'Anda menandai tertarik'}</span>
      )}
    </div>
  );
}
