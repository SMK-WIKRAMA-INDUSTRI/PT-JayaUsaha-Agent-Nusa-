import { getUser } from '../../../../../lib/supabase/server';
import { createAdminClient } from '../../../../../lib/supabase/admin';
import { fail, failDb } from '../../../../../lib/server/http';
import { KOLOM_AKSI, batalkanAksi, jalankanAksi, kedaluwarsa, sebabGagal } from '../../../../../lib/server/aksi';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

// Tombol Catat di kartu Catatan Pengeluaran dan tombol Beli di kartu Pembelian Demo (ADR 0007).
export async function POST(_req, { params }) {
  const { id } = await params;
  const { user } = await getUser();
  if (!user) return fail(401, 'Silakan masuk dulu.');
  const admin = createAdminClient();
  const { data: aksi } = await admin.from('pending_actions').select(KOLOM_AKSI).eq('id', id).maybeSingle();
  if (!aksi || aksi.user_id !== user.id) return fail(404, 'Aksi tidak ditemukan.');
  if (aksi.status !== 'menunggu') return fail(409, 'Aksi ini sudah dijalankan atau dibatalkan.');
  if (kedaluwarsa(aksi)) {
    await batalkanAksi(admin, aksi, 'kedaluwarsa');
    return fail(409, 'Aksi ini sudah kedaluwarsa. Sampaikan lagi ke Agent Nusa kalau masih mau.');
  }
  try {
    await jalankanAksi(admin, aksi);
  } catch (e) {
    const sebab = sebabGagal((e && e.message) || '');
    if (sebab) await batalkanAksi(admin, aksi, sebab);
    return failDb(e);
  }
  return Response.json({ action: { id, status: 'dijalankan' } });
}
