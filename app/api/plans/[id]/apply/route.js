import { getUser } from '../../../../../lib/supabase/server';
import { createAdminClient } from '../../../../../lib/supabase/admin';
import { renderRencanaDiterapkan, sesuaikanRincian } from '../../../../../lib/alokasi';
import { fail, failDb } from '../../../../../lib/server/http';
import { kedaluwarsakanRencana, tambahPembaruanRencana } from '../../../../../lib/server/rencana';
import { tawarkanDiSesi } from '../../../../../lib/server/penawaran';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

// POST { ubah: { [kunci pos]: nominal } }. Server menghitung ulang rincian (Keinginan menyerap selisih) lalu menerapkannya.
export async function POST(req, { params }) {
  const { id } = await params;
  const { user } = await getUser();
  if (!user) return fail(401, 'Silakan masuk dulu.');
  let ubah = {};
  try {
    const j = await req.json();
    if (j && j.ubah && typeof j.ubah === 'object' && !Array.isArray(j.ubah)) ubah = j.ubah;
  } catch {
    /* body kosong = tanpa perubahan */
  }

  const admin = createAdminClient();
  await kedaluwarsakanRencana(admin, user.id);
  const { data: plan } = await admin.from('allocation_plans').select('id, user_id, rincian').eq('id', id).maybeSingle();
  if (!plan || plan.user_id !== user.id) return fail(404, 'Rencana Alokasi tidak ditemukan.');

  let rincian;
  try {
    rincian = sesuaikanRincian(plan.rincian, ubah);
  } catch (e) {
    return fail(400, e.message);
  }
  const { error } = await admin.rpc('terapkan_rencana', { p_user: user.id, p_plan: id, p_rincian: rincian });
  if (error) return failDb(error);

  // Dana sudah dipindah: kegagalan membaca saldo tidak boleh membuat respons gagal.
  const { data: saldo } = await admin.from('v_saldo_bebas').select('saldo_bebas').eq('user_id', user.id).maybeSingle();
  if (saldo) {
    await tambahPembaruanRencana(admin, user.id, id, renderRencanaDiterapkan(rincian, Number(saldo.saldo_bebas), new Date().toISOString()));
  } else {
    console.error('[plans/apply] Saldo Bebas gagal dibaca; pesan pembaruan dilewati.');
  }

  // Momen Penawaran 2: pos Investasi dari Rencana yang diterapkan. Kartu Penawaran disisipkan di akhir sesi Rencana ini.
  // Kegagalan penawaran tidak boleh membuat respons gagal, karena dana sudah dipindah.
  let penawaran = false;
  const investasi = rincian.pos.find((p) => p.kunci === 'investasi');
  if (investasi && investasi.nominal > 0) {
    try {
      const { data: s } = await admin.from('chat_sessions').select('id, system_prompt_version').eq('plan_id', id).eq('user_id', user.id).maybeSingle();
      if (s) penawaran = !!(await tawarkanDiSesi(admin, { userId: user.id, sessionId: s.id, versi: s.system_prompt_version, momen: 'rencana_investasi' }));
    } catch (e) {
      console.error('[plans/apply] penawaran gagal:', e && e.message);
    }
  }
  return Response.json({ plan: { id, status: 'diterapkan', rincian }, penawaran });
}
