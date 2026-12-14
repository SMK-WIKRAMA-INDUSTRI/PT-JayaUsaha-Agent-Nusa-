-- Scan Struk: Aksi Tertunda catat_struk. Lihat docs/superpowers/specs/2026-12-10-scan-struk-design.md dan ADR 0008.
-- Jalankan setelah 20261128000002_investasi_kantong.sql.

alter table public.pending_actions drop constraint pending_actions_jenis_check;
alter table public.pending_actions add constraint pending_actions_jenis_check
  check (jenis in ('catat_pengeluaran', 'beli_produk', 'catat_struk'));
-- catat_struk: data = { toko, tanggal, total, rincian: [{ kategori, nominal, barang: [..], catatan }] }

-- jalankan_aksi kini juga mencatat Struk: satu Transaksi keluar per rincian, atomik (gagal satu, batal semua).
-- Cabang catat_pengeluaran dan beli_produk sama persis dengan 20261128000001_investasi.sql.
create or replace function public.jalankan_aksi(p_user uuid, p_aksi uuid) returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  v_aksi public.pending_actions%rowtype;
  v_tx uuid;
  v_id uuid;
  v_r jsonb;
begin
  perform 1 from public.accounts where user_id = p_user for update;
  select * into v_aksi from public.pending_actions where id = p_aksi and user_id = p_user for update;
  if not found then
    raise exception 'AKSI_TIDAK_ADA';
  end if;
  if v_aksi.status <> 'menunggu' then
    raise exception 'AKSI_SUDAH_DIPUTUSKAN';
  end if;
  if v_aksi.kedaluwarsa_at <= now() then
    raise exception 'AKSI_KEDALUWARSA';
  end if;
  if v_aksi.jenis = 'catat_pengeluaran' then
    v_tx := public.ingest_transaksi(p_user, 'keluar', (v_aksi.data ->> 'nominal')::bigint, 'catatan',
      v_aksi.data ->> 'barang', 'Catatan', null, v_aksi.data ->> 'kategori');
  elsif v_aksi.jenis = 'beli_produk' then
    v_tx := public.beli_produk_demo(p_user, (v_aksi.data ->> 'product_id')::uuid, (v_aksi.data ->> 'nominal')::bigint,
      nullif(v_aksi.data ->> 'offer_id', '')::uuid);
  elsif v_aksi.jenis = 'catat_struk' then
    if public.saldo_bebas_nasabah(p_user) < (v_aksi.data ->> 'total')::bigint then
      raise exception 'SALDO_BEBAS_KURANG';
    end if;
    for v_r in select value from jsonb_array_elements(v_aksi.data -> 'rincian') loop
      v_id := public.ingest_transaksi(p_user, 'keluar', (v_r ->> 'nominal')::bigint, 'catatan',
        v_aksi.data ->> 'toko', 'Struk', v_r ->> 'catatan', v_r ->> 'kategori');
      v_tx := coalesce(v_tx, v_id);
    end loop;
    if v_tx is null then
      raise exception 'AKSI_TIDAK_DIDUKUNG';
    end if;
  else
    raise exception 'AKSI_TIDAK_DIDUKUNG';
  end if;
  update public.pending_actions set status = 'dijalankan', transaction_id = v_tx, diputuskan_at = now() where id = p_aksi;
  return v_tx;
end;
$$;

-- create or replace mempertahankan hak akses, tetapi ditegaskan lagi: hanya server (service role).
revoke execute on function public.jalankan_aksi(uuid, uuid) from public, anon, authenticated;
grant execute on function public.jalankan_aksi(uuid, uuid) to service_role;
