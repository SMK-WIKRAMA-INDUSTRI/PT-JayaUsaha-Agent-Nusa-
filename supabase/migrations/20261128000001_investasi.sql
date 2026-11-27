-- Tahap 4: Penawaran Produk, Pembelian Demo, dan Laporan Portofolio. Lihat docs/specs/agent-keuangan.md bagian 5.4, 5.7, 5.8, 7.4, 8
-- dan ADR 0002, 0005, 0007. Jalankan setelah 20261124000001_fondasi.sql, 20261126000001_alokasi.sql, dan 20261127000001_pengeluaran.sql.

-- Katalog kurasi Institusi (dibaca publik). Semua Institusi dan Produk fiktif.
create table public.institutions (
  id uuid primary key default gen_random_uuid(),
  kode text not null unique,
  nama text not null,
  jenis text not null check (jenis in ('bank', 'sekuritas', 'exchange_kripto'))
);

create table public.products (
  id uuid primary key default gen_random_uuid(),
  kode text not null unique,
  institution_id uuid not null references public.institutions (id),
  nama text not null,
  jenis text not null check (jenis in ('deposito', 'reksadana_pu', 'reksadana_pt', 'reksadana_saham', 'reksadana_properti', 'saham', 'crypto')),
  risiko smallint not null check (risiko between 1 and 5),
  minimal_nominal bigint not null check (minimal_nominal > 0),
  imbal_hasil_indikatif text not null,
  disclaimer text not null,
  urutan smallint not null
);

-- Penawaran Produk. Batas mingguan dihitung dari baris dengan momen selain 'ditanya'.
create table public.product_offers (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  product_id uuid not null references public.products (id),
  session_id uuid references public.chat_sessions (id) on delete set null, -- Momen 3: diisi saat notifikasi dibuka
  momen text not null check (momen in ('ditanya', 'rencana_investasi', 'dana_darurat_penuh', 'ringkasan_sehat')),
  status text not null default 'ditampilkan' check (status in ('ditampilkan', 'diklik', 'dibeli')),
  diklik_at timestamptz,
  dibeli_at timestamptz,
  created_at timestamptz not null default now()
);
create index product_offers_user on public.product_offers (user_id, created_at desc);

-- Kepemilikan dan valuasi dummy. Nilai terkini = valuasi dengan bulan_ke terbesar.
create table public.holdings (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  product_id uuid not null references public.products (id),
  offer_id uuid references public.product_offers (id) on delete set null,
  modal bigint not null check (modal > 0),
  transaction_id uuid not null references public.transactions (id) on delete cascade,
  created_at timestamptz not null default now()
);
create index holdings_user on public.holdings (user_id, created_at);

create table public.holding_valuations (
  id bigint generated always as identity primary key,
  holding_id uuid not null references public.holdings (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  bulan_ke smallint not null check (bulan_ke >= 0),
  nilai bigint not null check (nilai >= 0),
  created_at timestamptz not null default now(),
  unique (holding_id, bulan_ke)
);

-- Modal dan nilai terkini per Kepemilikan. security_invoker: RLS tabel asal tetap berlaku.
create view public.v_kepemilikan with (security_invoker = true) as
select
  h.id as holding_id,
  h.user_id,
  h.product_id,
  p.kode,
  p.nama as nama_produk,
  p.jenis,
  p.risiko,
  i.nama as institusi,
  h.modal,
  coalesce(v.bulan_ke, 0)::smallint as bulan_ke,
  coalesce(v.nilai, h.modal)::bigint as nilai_terkini,
  (coalesce(v.nilai, h.modal) - h.modal)::bigint as untung_rugi,
  h.created_at
from public.holdings h
join public.products p on p.id = h.product_id
join public.institutions i on i.id = p.institution_id
left join lateral (
  select hv.bulan_ke, hv.nilai from public.holding_valuations hv where hv.holding_id = h.id order by hv.bulan_ke desc limit 1
) v on true;

-- Notifikasi baru: Dana Darurat penuh (Momen Penawaran 3). ref_id = product_offers.id.
alter table public.notifications drop constraint notifications_jenis_check;
alter table public.notifications add constraint notifications_jenis_check check (jenis in ('gajian', 'dana_darurat_penuh'));

alter table public.institutions enable row level security;
alter table public.products enable row level security;
alter table public.product_offers enable row level security;
alter table public.holdings enable row level security;
alter table public.holding_valuations enable row level security;

create policy "dibaca publik" on public.institutions for select to anon, authenticated using (true);
create policy "dibaca publik" on public.products for select to anon, authenticated using (true);
create policy "baca milik sendiri" on public.product_offers for select to authenticated using ((select auth.uid()) = user_id);
create policy "baca milik sendiri" on public.holdings for select to authenticated using ((select auth.uid()) = user_id);
create policy "baca milik sendiri" on public.holding_valuations for select to authenticated using ((select auth.uid()) = user_id);

-- Seed katalog: 3 Institusi dan 7 Produk (keputusan Q3). Sama dengan KATALOG di tests/fixtures.js.
insert into public.institutions (kode, nama, jenis) values
  ('bank_nusa', 'Bank Nusa', 'bank'),
  ('nusa_sekuritas', 'Nusa Sekuritas', 'sekuritas'),
  ('nusa_kripto', 'Nusa Kripto', 'exchange_kripto');

insert into public.products (kode, institution_id, nama, jenis, risiko, minimal_nominal, imbal_hasil_indikatif, disclaimer, urutan)
select v.kode, i.id, v.nama, v.jenis, v.risiko, v.minimal, v.imbal, v.khusus || ' Produk fiktif untuk demo Agent Nusa. Informasi ini promosi, bukan saran investasi pribadi.', v.urutan
from (values
  ('deposito_nusa_3_bulan', 'bank_nusa', 'Deposito Nusa 3 Bulan', 'deposito', 1, 1000000, '4,5% per tahun',
   'Bunga indikatif dan bisa berubah. Pencairan sebelum jatuh tempo bisa dikenai penalti.', 1),
  ('rd_pasar_uang_nusa', 'bank_nusa', 'Reksadana Pasar Uang Nusa', 'reksadana_pu', 1, 100000, '4,8% per tahun',
   'Reksadana bukan tabungan dan tidak dijamin. Nilai unit bisa naik atau turun.', 2),
  ('rd_pendapatan_tetap_nusa', 'nusa_sekuritas', 'RD Pendapatan Tetap Nusa', 'reksadana_pt', 2, 100000, '6,5% per tahun',
   'Reksadana bukan tabungan dan tidak dijamin. Nilai unit bisa naik atau turun.', 3),
  ('rd_properti_nusa', 'nusa_sekuritas', 'RD Properti Nusa', 'reksadana_properti', 3, 100000, '7–9% per tahun',
   'Nilainya dipengaruhi harga properti dan suku bunga, dan bisa turun.', 4),
  ('rd_saham_nusa', 'nusa_sekuritas', 'RD Saham Nusa', 'reksadana_saham', 4, 100000, '10–15% per tahun',
   'Nilainya bisa turun tajam dalam jangka pendek. Cocok untuk jangka panjang.', 5),
  ('saham_blue_chip_nusa', 'nusa_sekuritas', 'Saham Blue Chip Nusa', 'saham', 4, 500000, 'Mengikuti harga pasar, tidak ada imbal hasil tetap',
   'Harga saham bisa turun tajam dan tidak ada imbal hasil yang dijamin.', 6),
  ('kripto_indeks_nusa', 'nusa_kripto', 'Kripto Indeks Nusa', 'crypto', 5, 50000, 'Sangat fluktuatif, tidak ada imbal hasil tetap',
   'Aset kripto sangat fluktuatif dan nilainya bisa turun drastis. Gunakan hanya dana yang siap hilang.', 7)
) as v(kode, institusi, nama, jenis, risiko, minimal, imbal, khusus, urutan)
join public.institutions i on i.kode = v.institusi;

-- Memindahkan dana antara Saldo Bebas dan satu Kantong non-Goal (spec bagian 8: pindah_kantong).
-- p_nominal positif = Saldo Bebas ke Kantong (Kantong dibuat jika belum ada), negatif = Kantong ke Saldo Bebas.
create function public.pindah_kantong(p_user uuid, p_jenis text, p_nominal bigint) returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  v_pocket uuid;
  v_isi bigint;
begin
  perform 1 from public.accounts where user_id = p_user for update;
  if not found then
    raise exception 'REKENING_TIDAK_ADA';
  end if;
  if p_jenis not in ('dana_darurat', 'investasi', 'sosial') or p_nominal is null or p_nominal = 0 then
    raise exception 'KANTONG_TIDAK_VALID';
  end if;
  select id into v_pocket from public.pockets where user_id = p_user and jenis = p_jenis;
  if p_nominal > 0 then
    if public.saldo_bebas_nasabah(p_user) < p_nominal then
      raise exception 'SALDO_BEBAS_KURANG';
    end if;
    if v_pocket is null then
      insert into public.pockets (user_id, jenis) values (p_user, p_jenis) returning id into v_pocket;
    end if;
  else
    select coalesce(sum(nominal), 0) into v_isi from public.pocket_movements where pocket_id = v_pocket;
    if v_pocket is null or v_isi < -p_nominal then
      raise exception 'SALDO_KANTONG_KURANG';
    end if;
  end if;
  insert into public.pocket_movements (pocket_id, user_id, nominal, sumber) values (v_pocket, p_user, p_nominal, 'manual');
  return v_pocket;
end;
$$;

-- Pergerakan Kantong yang terjadi karena Transaksi (Pembelian Demo memakai Kantong Investasi dulu). Kosong untuk Rencana dan pindah manual.
alter table public.pocket_movements add column transaction_id uuid references public.transactions (id) on delete set null;
create index pocket_movements_transaction on public.pocket_movements (transaction_id) where transaction_id is not null;

-- Pembelian Demo (spec 5.7 langkah 4): Transaksi keluar kategori investasi (bukan belanja), Kepemilikan, valuasi bulan ke-0,
-- dan status Penawaran dibeli, semuanya atomik. Filter Profil Risiko dicek ulang di sini. Mengembalikan id Transaksi.
-- Dana diambil dari Kantong Investasi dulu: isi Kantong (paling banyak p_nominal) dikembalikan ke Saldo Bebas lewat
-- pocket_movements negatif yang ditautkan ke Transaksi, lalu ingest_transaksi memeriksa Saldo Bebas untuk seluruh nominal.
-- Jika Saldo Bebas tetap kurang, semuanya dibatalkan (SALDO_BEBAS_KURANG) dan isi Kantong tidak berubah.
create function public.beli_produk_demo(p_user uuid, p_product uuid, p_nominal bigint, p_offer uuid) returns uuid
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

-- Valuasi dummy satu bulan (tombol Panel Demo). Nilainya dihitung lib/valuasi.js di server.
-- p_nilai: [{ holding_id, bulan_ke, nilai }]. bulan_ke harus tepat satu bulan setelah valuasi terakhir (klik ganda ditolak).
create function public.simulasi_valuasi(p_user uuid, p_nilai jsonb) returns integer
language plpgsql security definer set search_path = ''
as $$
declare
  v jsonb;
  v_holding uuid;
  v_bulan int;
  v_nilai bigint;
  v_terakhir int;
  v_jumlah int := 0;
begin
  perform 1 from public.accounts where user_id = p_user for update;
  for v in select value from jsonb_array_elements(p_nilai) loop
    v_holding := (v ->> 'holding_id')::uuid;
    v_bulan := (v ->> 'bulan_ke')::int;
    v_nilai := (v ->> 'nilai')::bigint;
    if not exists (select 1 from public.holdings where id = v_holding and user_id = p_user) then
      raise exception 'KEPEMILIKAN_TIDAK_ADA';
    end if;
    select max(bulan_ke) into v_terakhir from public.holding_valuations where holding_id = v_holding;
    if v_bulan is distinct from coalesce(v_terakhir, 0) + 1 then
      raise exception 'VALUASI_BENTROK';
    end if;
    if v_nilai is null or v_nilai < 0 then
      raise exception 'VALUASI_TIDAK_VALID';
    end if;
    insert into public.holding_valuations (holding_id, user_id, bulan_ke, nilai) values (v_holding, p_user, v_bulan, v_nilai);
    v_jumlah := v_jumlah + 1;
  end loop;
  return v_jumlah;
end;
$$;

-- jalankan_aksi kini juga menjalankan Pembelian Demo (jenis beli_produk). Nominal diambil dari data aksi terbaru
-- (bisa sudah diedit Nasabah lewat PATCH /api/actions/:id).
create or replace function public.jalankan_aksi(p_user uuid, p_aksi uuid) returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  v_aksi public.pending_actions%rowtype;
  v_tx uuid;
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
  else
    raise exception 'AKSI_TIDAK_DIDUKUNG';
  end if;
  update public.pending_actions set status = 'dijalankan', transaction_id = v_tx, diputuskan_at = now() where id = p_aksi;
  return v_tx;
end;
$$;

-- Reset data demo juga menghapus Penawaran, Kepemilikan, dan valuasinya, sehingga demo bisa diulang
-- (batas penawaran mingguan ikut kembali kosong). Katalog tidak disentuh.
create or replace function public.reset_demo(p_user uuid) returns void
language plpgsql security definer set search_path = ''
as $$
begin
  delete from public.pending_actions where user_id = p_user;
  delete from public.holdings where user_id = p_user; -- valuasi ikut terhapus (cascade)
  delete from public.product_offers where user_id = p_user;
  delete from public.chat_sessions where user_id = p_user;
  delete from public.notifications where user_id = p_user;
  delete from public.allocation_plans where user_id = p_user;
  delete from public.pockets where user_id = p_user;
  delete from public.goals where user_id = p_user;
  delete from public.allocation_rules where user_id = p_user;
  delete from public.accounts where user_id = p_user; -- Transaksi ikut terhapus (cascade)
  perform public.seed_data_demo(p_user);
end;
$$;

-- Fungsi uang hanya untuk server (service role), tidak bisa dipanggil dari browser.
revoke execute on function public.pindah_kantong(uuid, text, bigint) from public, anon, authenticated;
revoke execute on function public.beli_produk_demo(uuid, uuid, bigint, uuid) from public, anon, authenticated;
revoke execute on function public.simulasi_valuasi(uuid, jsonb) from public, anon, authenticated;
revoke execute on function public.jalankan_aksi(uuid, uuid) from public, anon, authenticated;
revoke execute on function public.reset_demo(uuid) from public, anon, authenticated;
grant execute on function public.pindah_kantong(uuid, text, bigint) to service_role;
grant execute on function public.beli_produk_demo(uuid, uuid, bigint, uuid) to service_role;
grant execute on function public.simulasi_valuasi(uuid, jsonb) to service_role;
grant execute on function public.jalankan_aksi(uuid, uuid) to service_role;
grant execute on function public.reset_demo(uuid) to service_role;
