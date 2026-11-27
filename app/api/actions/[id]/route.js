import { getUser } from '../../../../lib/supabase/server';
import { createAdminClient } from '../../../../lib/supabase/admin';
import { periksaNominalBeli } from '../../../../lib/investasi';
import { fail } from '../../../../lib/server/http';
import { KOLOM_AKSI, batalkanAksi, kedaluwarsa, ubahNominalAksi } from '../../../../lib/server/aksi';
import { muatKantongInvestasi } from '../../../../lib/server/investasi';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

// PATCH { nominal }: Nasabah mengubah nominal Pembelian Demo di kartu (spec bagian 9). Divalidasi minimal pembelian
// dan Saldo Bebas + Kantong Investasi (Kantong Investasi dipakai dulu saat dibeli), dibulatkan ke bawah ke kelipatan 1.000. Uang belum berubah; pembelian tetap menunggu Beli atau "ya".
export async function PATCH(req, { params }) {
  const { id } = await params;
  const { user } = await getUser();
  if (!user) return fail(401, 'Silakan masuk dulu.');
  let nominal;
  try {
    const j = await req.json();
    nominal = j && j.nominal;
  } catch {
    return fail(400, 'Body harus berupa JSON.');
  }

  const admin = createAdminClient();
  const { data: aksi } = await admin.from('pending_actions').select(KOLOM_AKSI).eq('id', id).maybeSingle();
  if (!aksi || aksi.user_id !== user.id) return fail(404, 'Aksi tidak ditemukan.');
  if (aksi.jenis !== 'beli_produk') return fail(400, 'Nominal aksi ini tidak bisa diubah.');
  if (aksi.status !== 'menunggu') return fail(409, 'Aksi ini sudah dijalankan atau dibatalkan.');
  if (kedaluwarsa(aksi)) {
    await batalkanAksi(admin, aksi, 'kedaluwarsa');
    return fail(409, 'Aksi ini sudah kedaluwarsa. Sampaikan lagi ke Agent Nusa kalau masih mau.');
  }

  const [{ data: saldo }, kantongInvestasi] = await Promise.all([
    admin.from('v_saldo_bebas').select('saldo_bebas').eq('user_id', user.id).maybeSingle(),
    muatKantongInvestasi(admin, user.id).catch(() => 0)
  ]);
  const cek = periksaNominalBeli({ nominal, minimal: aksi.data.minimal, saldoBebas: saldo ? Number(saldo.saldo_bebas) : null, kantongInvestasi });
  if (!cek.ok) return fail(400, cek.pesan);
  if (cek.nominal === Number(aksi.data.nominal)) return Response.json({ action: { id, nominal: cek.nominal } });

  const data = await ubahNominalAksi(admin, aksi, cek.nominal);
  if (!data) return fail(409, 'Aksi ini sudah dijalankan atau dibatalkan.');
  return Response.json({ action: { id, nominal: data.nominal } });
}
