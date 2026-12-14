// POST /api/deepgram/token -> { access_token, jenis: 'bearer' | 'token', expires_in? }
// Kredensial untuk WebSocket transkripsi di browser (mic dan Telepon). API key disimpan di env server.
// Jalur utama: token sementara 30 detik (jenis 'bearer'), jadi API key tidak sampai ke browser.
// Jalur cadangan: key yang tidak boleh membuat token (Deepgram menjawab 403, butuh peran Member) dikirim apa adanya
// (jenis 'token'), sama seperti dulu saat key diisi di halaman Pengaturan. Hanya Nasabah yang sudah masuk yang menerimanya.

import { getUser } from '../../../../lib/supabase/server';
import { fail } from '../../../../lib/server/http';
import { PESAN_BELUM_SIAP, buatTokenDeepgram, deepgramKey, deepgramSiap } from '../../../../lib/server/deepgram';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

// Setelah sekali ditolak 403, jalur token tidak dicoba lagi sampai server dimulai ulang (menghemat satu permintaan per klik).
let tokenDitolak = false;

const jawab = (body) => Response.json(body, { headers: { 'Cache-Control': 'no-store' } });

export async function POST(req) {
  const origin = req.headers.get('origin');
  if (origin && origin !== new URL(req.url).origin) return fail(403, 'Origin permintaan tidak diizinkan.');
  if (!deepgramSiap()) return fail(503, PESAN_BELUM_SIAP);
  const { user } = await getUser();
  if (!user) return fail(401, 'Silakan masuk dulu.');

  if (!tokenDitolak) {
    try {
      const token = await buatTokenDeepgram(AbortSignal.timeout(10000));
      return jawab({ ...token, jenis: 'bearer' });
    } catch (e) {
      if (e && e.status === 403) {
        tokenDitolak = true;
        console.warn('[api/deepgram/token] key tidak berizin membuat token (butuh peran Member). Memakai key langsung.');
      } else if (e && e.status === 401) {
        return fail(502, 'API key Deepgram di server ditolak. Periksa DEEPGRAM_API_KEY.');
      } else {
        console.error('[api/deepgram/token]', e && e.message);
        return fail(502, 'Server tidak bisa membuat token Deepgram. Coba lagi.');
      }
    }
  }
  return jawab({ access_token: deepgramKey(), jenis: 'token' });
}
