import { getUser } from '../../../../lib/supabase/server';
import { createAdminClient } from '../../../../lib/supabase/admin';
import { simulasikanBulan } from '../../../../lib/valuasi';
import { fail, failDb } from '../../../../lib/server/http';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

// Panel Demo: satu bulan hasil investasi (spec 5.7 langkah 6). Nilai dihitung lib/valuasi.js (acak yang bisa diulang),
// lalu ditulis atomik oleh simulasi_valuasi.
export async function POST() {
  const { user } = await getUser();
  if (!user) return fail(401, 'Silakan masuk dulu.');
  const admin = createAdminClient();
  const { data: rows, error } = await admin.from('v_kepemilikan').select('holding_id, jenis, bulan_ke, nilai_terkini').eq('user_id', user.id);
  if (error) return fail(500, error.message);
  if (!rows.length) return fail(409, 'Belum ada Kepemilikan. Coba beli Produk lewat chat dulu, misalnya "aku mau coba reksadana".');
  const nilai = simulasikanBulan(rows.map((r) => ({ holding_id: r.holding_id, jenis: r.jenis, bulan_ke: Number(r.bulan_ke), nilai: Number(r.nilai_terkini) })));
  const { error: vErr } = await admin.rpc('simulasi_valuasi', { p_user: user.id, p_nilai: nilai });
  if (vErr) return failDb(vErr);
  return Response.json({ jumlah: nilai.length, bulan_ke: Math.max(...nilai.map((n) => n.bulan_ke)) });
}
