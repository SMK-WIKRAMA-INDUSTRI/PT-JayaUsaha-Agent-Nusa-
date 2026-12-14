import { getUser } from '../../../../../lib/supabase/server';
import { createAdminClient } from '../../../../../lib/supabase/admin';
import { fail } from '../../../../../lib/server/http';
import { GagalBaca, bacaStruk, geminiSiap } from '../../../../../lib/server/gemini';
import { giliranTerbuka } from '../../../../../lib/prompt';
import { aksiMenunggu, batalkanAksi } from '../../../../../lib/server/aksi';
import { tambahBaris } from '../../../../../lib/server/riwayat';
import { renderKartuStruk, susunStruk } from '../../../../../lib/struk';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 60;

const MIME = ['image/jpeg', 'image/png', 'image/webp'];
const MAKS_BASE64 = Math.ceil((4 * 1024 * 1024) / 3) * 4; // 4 MB setelah di-decode
const FOTO_SALAH = 'Pilih foto JPG, PNG, atau WEBP di bawah 4 MB.';

// POST { mime, data (base64) }: membaca foto struk, lalu menyiapkan Aksi Tertunda catat_struk dan Kartu Struk.
// Foto tidak disimpan. Uang belum berubah; Nasabah mengonfirmasi lewat kartu atau jawaban "ya" (ADR 0007, 0008).
export async function POST(req, { params }) {
  const { id } = await params;
  const { supabase, user } = await getUser();
  if (!user) return fail(401, 'Silakan masuk dulu.');

  let mime;
  let data;
  try {
    const j = await req.json();
    mime = j && j.mime;
    data = j && j.data;
  } catch {
    return fail(400, 'Body harus berupa JSON.');
  }
  if (!MIME.includes(mime) || typeof data !== 'string' || !data || data.length > MAKS_BASE64 || !/^[A-Za-z0-9+/]+={0,2}$/.test(data)) {
    return fail(400, FOTO_SALAH);
  }
  if (!geminiSiap()) return fail(503, 'Fitur scan struk belum aktif.');

  const { data: session } = await supabase.from('chat_sessions').select('id').eq('id', id).maybeSingle();
  if (!session) return fail(404, 'Percakapan tidak ditemukan.');

  let hasil;
  try {
    hasil = await bacaStruk({ mime, data });
  } catch (e) {
    if (e instanceof GagalBaca) return fail(e.status, e.message);
    console.error('[struk] gagal membaca:', e && e.message);
    return fail(502, 'Struk gagal dibaca. Coba lagi.');
  }
  const cek = susunStruk(hasil);
  if (!cek.ok) return fail(422, cek.pesan);

  const admin = createAdminClient();
  // Selama giliran chat masih berjalan, aksi yang menunggu bisa saja baru dibuat oleh tool di giliran itu.
  // Membatalkannya ("diganti") akan membuang kartu yang sedang dijelaskan agent, jadi unggahan ditolak dulu.
  const { data: akhir } = await admin.from('chat_messages').select('id, role, content, tool, created_at').eq('session_id', id).order('id', { ascending: false }).limit(20);
  if (giliranTerbuka([...(akhir || [])].reverse())) return fail(409, 'Agent masih membalas. Tunggu balasannya selesai, lalu unggah struk lagi.');

  // Paling banyak satu Aksi Tertunda per sesi: aksi lama dibatalkan dengan baris pembaruan.
  const lama = await aksiMenunggu(admin, id);
  if (lama) await batalkanAksi(admin, lama, 'diganti');
  const { data: aksi, error } = await admin
    .from('pending_actions')
    .insert({ user_id: user.id, session_id: id, jenis: 'catat_struk', data: cek.data })
    .select('id')
    .single();
  if (error) {
    // 23505: indeks satu-aksi-menunggu per sesi; aksi lain baru dibuat bersamaan (misalnya dari giliran chat).
    if (error.code === '23505') return fail(409, 'Masih ada aksi lain yang menunggu di percakapan ini. Coba lagi.');
    console.error('[struk] Aksi Tertunda gagal dibuat:', error.message);
    return fail(500, 'Struk gagal disiapkan. Coba lagi.');
  }
  try {
    await tambahBaris(admin, { sessionId: id, userId: user.id, role: 'kartu', content: renderKartuStruk(cek.data), card: { jenis: 'struk', action_id: aksi.id } });
  } catch (e) {
    // Tanpa kartu, Nasabah tidak bisa mengonfirmasi: aksinya dibatalkan diam-diam supaya tidak menunggu tanpa terlihat.
    await admin.from('pending_actions').update({ status: 'batal', diputuskan_at: new Date().toISOString() }).eq('id', aksi.id);
    console.error('[struk] Kartu Struk gagal disimpan:', e && e.message);
    return fail(500, 'Kartu Struk gagal disimpan. Coba lagi.');
  }
  return Response.json({ action_id: aksi.id });
}
