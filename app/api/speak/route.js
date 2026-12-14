// Proxy text to speech: POST /api/speak { text } -> Deepgram /v2/speak (Flux, suara Fitri, Bahasa Indonesia).
// API key Deepgram diambil dari env server (DEEPGRAM_API_KEY). Hanya Nasabah yang sudah masuk yang boleh memakainya.
// Lewat server supaya tidak bergantung pada izin CORS Deepgram. Audio MP3 diteruskan sambil diunduh (streaming).

import { getUser } from '../../../lib/supabase/server';
import { PESAN_BELUM_SIAP, deepgramKey } from '../../../lib/server/deepgram';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 60;

// Model Flux hanya tersedia di /v2/speak. Nama model: flux-{suara}-{bahasa}. encoding=mp3: hasil berupa MP3.
const DEEPGRAM_SPEAK_URL = 'https://api.deepgram.com/v2/speak?model=flux-fitri-id&encoding=mp3';
const MAX_TEXT = 2000;

function fail(status, message) {
  return Response.json({ error: { message } }, { status, headers: { 'Cache-Control': 'no-store' } });
}

export async function POST(req) {
  const origin = req.headers.get('origin');
  if (origin && origin !== new URL(req.url).origin) return fail(403, 'Origin permintaan tidak diizinkan.');
  const key = deepgramKey();
  if (!key) return fail(503, PESAN_BELUM_SIAP);
  const { user } = await getUser();
  if (!user) return fail(401, 'Silakan masuk dulu.');

  let text = '';
  try {
    const j = await req.json();
    text = String((j && j.text) || '').trim();
  } catch {
    return fail(400, 'Body harus berupa JSON.');
  }
  if (!text) return fail(400, 'Teks kosong.');
  if (text.length > MAX_TEXT) text = text.slice(0, MAX_TEXT);

  let upstream;
  try {
    upstream = await fetch(DEEPGRAM_SPEAK_URL, {
      method: 'POST',
      signal: req.signal,
      headers: { Authorization: 'Token ' + key, 'Content-Type': 'application/json' },
      body: JSON.stringify({ text })
    });
  } catch {
    if (req.signal && req.signal.aborted) return new Response(null, { status: 499 });
    return fail(502, 'Server tidak bisa menjangkau Deepgram.');
  }

  if (!upstream.ok) {
    let msg = '';
    try {
      const j = await upstream.json();
      msg = j.err_msg || j.message || (j.error && (j.error.message || j.error)) || '';
      if (typeof msg !== 'string') msg = JSON.stringify(msg);
    } catch {
      /* bukan JSON */
    }
    console.error('[api/speak] Deepgram HTTP', upstream.status, msg);
    // 401/403 dari Deepgram berarti key server salah, bukan login Nasabah berakhir.
    const status = upstream.status === 401 || upstream.status === 403 ? 502 : upstream.status;
    return fail(status, status === 502 ? 'API key Deepgram di server ditolak. Periksa DEEPGRAM_API_KEY.' : msg || 'Deepgram menolak permintaan suara.');
  }

  return new Response(upstream.body, {
    status: 200,
    headers: {
      'Content-Type': upstream.headers.get('content-type') || 'audio/mpeg',
      'Cache-Control': 'no-store, no-transform',
      'X-Accel-Buffering': 'no'
    }
  });
}
