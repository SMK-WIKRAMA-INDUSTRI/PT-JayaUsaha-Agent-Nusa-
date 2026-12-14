// API key Deepgram hanya ada di env server (DEEPGRAM_API_KEY), tidak pernah dikirim ke browser.
// Browser mendapat token sementara (JWT) dari /api/deepgram/token untuk membuka WebSocket transkripsi langsung.

export const deepgramKey = () => (process.env.DEEPGRAM_API_KEY || '').trim();
export const deepgramSiap = () => !!deepgramKey();

export const PESAN_BELUM_SIAP = 'Fitur suara belum aktif: DEEPGRAM_API_KEY belum diatur di server.';

// Token hanya perlu berlaku saat handshake WebSocket. Setelah tersambung, koneksi tetap terbuka walau token kedaluwarsa.
const TTL_TOKEN = 30;

export async function buatTokenDeepgram(signal) {
  const res = await fetch('https://api.deepgram.com/v1/auth/grant', {
    method: 'POST',
    signal,
    headers: { Authorization: 'Token ' + deepgramKey(), 'Content-Type': 'application/json' },
    body: JSON.stringify({ ttl_seconds: TTL_TOKEN })
  });
  if (!res.ok) {
    const e = new Error(`Deepgram menolak pembuatan token (HTTP ${res.status}).`);
    e.status = res.status;
    throw e;
  }
  const j = await res.json();
  if (!j || typeof j.access_token !== 'string' || !j.access_token) throw new Error('Deepgram tidak mengembalikan token.');
  return { access_token: j.access_token, expires_in: j.expires_in || TTL_TOKEN };
}
