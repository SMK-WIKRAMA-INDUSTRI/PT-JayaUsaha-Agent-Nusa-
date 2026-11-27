-- Tahap 4, lanjutan: Pembelian Demo memakai Kantong Investasi dulu, lalu Saldo Bebas.
-- Dipisah dari 20261128000001 karena migrasi itu sudah dijalankan. Aman dijalankan ulang.

alter table public.pocket_movements add column if not exists transaction_id uuid references public.transactions (id) on delete set null;
create index if not exists pocket_movements_transaction on public.pocket_movements (transaction_id) where transaction_id is not null;


-- Pembelian Demo (spec 5.7 langkah 4): Transaksi keluar kategori investasi (bukan belanja), Kepemilikan, valuasi bulan ke-0,
-- dan status Penawaran dibeli, semuanya atomik. Filter Profil Risiko dicek ulang di sini. Mengembalikan id Transaksi.
-- Dana diambil dari Kantong Investasi dulu: isi Kantong (paling banyak p_nominal) dikembalikan ke Saldo Bebas lewat
-- pocket_movements negatif yang ditautkan ke Transaksi, lalu ingest_transaksi memeriksa Saldo Bebas untuk seluruh nominal.
-- Jika Saldo Bebas tetap kurang, semuanya dibatalkan (SALDO_BEBAS_KURANG) dan isi Kantong tidak berubah.
create or replace function public.beli_produk_demo(p_user uuid, p_product uuid, p_nominal bigint, p_offer uuid) returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  v_produk public.products%rowtype;
  v_institusi text;
  v_profil text;
  v_batas smallint;
  v_tx uuid;
  v_holding uuid;
  v_kantong uuid;
  v_isi_kantong bigint;
  v_dari_kantong bigint := 0;
  v_gerak uuid;
begin
  perform 1 from public.accounts where user_id = p_user for update;
  select * into v_produk from public.products where id = p_product;
  if not found then
    raise exception 'PRODUK_TIDAK_ADA';
  end if;
  if p_nominal is null or p_nominal < v_produk.minimal_nominal then
    raise exception 'NOMINAL_DI_BAWAH_MINIMAL';
  end if;
  select profil_risiko into v_profil from public.profiles where user_id = p_user;
  v_batas := case v_profil when 'konservatif' then 2 when 'moderat' then 3 when 'agresif' then 5 else 1 end;
  if v_produk.risiko > v_batas then
    raise exception 'PRODUK_DI_ATAS_PROFIL';
  end if;
  -- Penawaran harus milik Nasabah dan untuk Produk yang sama, supaya Kepemilikan tidak tercatat ke Penawaran lain.
  if p_offer is not null and not exists (select 1 from public.product_offers where id = p_offer and user_id = p_user and product_id = p_product) then
    raise exception 'PENAWARAN_TIDAK_ADA';
  end if;
  select nama into v_institusi from public.institutions where id = v_produk.institution_id;

  -- Rekening sudah dikunci di atas (pindah_kantong, terapkan_rencana, dan ingest_transaksi memakai kunci yang sama),
  -- jadi isi Kantong tidak berubah di antara dibaca dan dipotong.
  select id into v_kantong from public.pockets where user_id = p_user and jenis = 'investasi';
  if v_kantong is not null then
    select coalesce(sum(nominal), 0) into v_isi_kantong from public.pocket_movements where pocket_id = v_kantong;
    v_dari_kantong := least(p_nominal, greatest(v_isi_kantong, 0));
    if v_dari_kantong > 0 then
      insert into public.pocket_movements (pocket_id, user_id, nominal, sumber)
        values (v_kantong, p_user, -v_dari_kantong, 'manual')
        returning id into v_gerak;
    end if;
  end if;

  v_tx := public.ingest_transaksi(p_user, 'keluar', p_nominal, 'investasi', v_produk.nama || ' (' || v_institusi || ')', 'Pembelian Demo', null, null);
  if v_gerak is not null then
    update public.pocket_movements set transaction_id = v_tx where id = v_gerak;
  end if;
  insert into public.holdings (user_id, product_id, offer_id, modal, transaction_id)
    values (p_user, p_product, p_offer, p_nominal, v_tx)
    returning id into v_holding;
  insert into public.holding_valuations (holding_id, user_id, bulan_ke, nilai) values (v_holding, p_user, 0, p_nominal);
  if p_offer is not null then
    update public.product_offers set status = 'dibeli', dibeli_at = now() where id = p_offer;
  end if;
  return v_tx;
end;
$$;

revoke execute on function public.beli_produk_demo(uuid, uuid, bigint, uuid) from public, anon, authenticated;
grant execute on function public.beli_produk_demo(uuid, uuid, bigint, uuid) to service_role;
