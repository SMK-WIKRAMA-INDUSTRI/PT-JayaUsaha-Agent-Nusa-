# Bank Nusa: Chatbot Customer Service

Landing page dan chatbot customer service untuk bank, dengan tampilan glass, maskot animasi **Bantu**, riwayat transaksi contoh, dan AI dari [Netra Runtime](https://netra.sh). Dibangun dengan Next.js dan siap di-deploy ke Vercel.

> **Catatan:** "Bank Nusa" adalah nama fiktif untuk demo. Semua nama, nominal, dan transaksi adalah data contoh. Proyek ini bukan produk bank sungguhan dan belum terhubung ke sistem perbankan apa pun.

## Fitur

**Landing page (`/`)**
- Mockup HP dengan animasi: maskot bingung karena transfer gagal, membuka chat, bertanya ke Bantu, lalu transfer berhasil dengan konfeti
- Tombol jeda dan ulang animasi, serta tampilan diam untuk pengguna dengan pengaturan "kurangi gerakan"
- Tab contoh percakapan (status transfer, blokir kartu, tagihan kartu kredit), FAQ, dan responsif sampai layar HP

**Chatbot (`/chat`)**
- Antarmuka glass dengan chat, panel riwayat transaksi (filter masuk/keluar), dan versi mobile
- Jawaban AI bertahap (streaming) dengan tombol hentikan
- Halaman **Pengaturan** untuk fitur suara (key Deepgram) dan lampiran PDF atau catatan teks
- Login, register, dan onboarding dengan Supabase Auth; Sesi Percakapan tersimpan di database dan bisa dilanjutkan
- Pose maskot berubah mengikuti status (berpikir, bekerja, berhasil, minta maaf, belum terhubung)
- Data keuangan Nasabah dari database ikut dikirim ke AI sebagai Snapshot Keuangan, sehingga Bantu bisa menjawab pertanyaan seperti "transfer ke Rina belum masuk"
- Pengingat keamanan: Bantu tidak pernah meminta PIN, password, CVV, atau OTP
- Saldo Total, Saldo Bebas, dan Kantong (Dana Darurat, Goal, Investasi) di panel kanan
- **Panel Demo**: tombol **Gaji masuk**, **Belanja acak** (satu Transaksi QRIS acak), **Skenario boros** (beberapa belanja Keinginan sampai Status Belanja menjadi Boros), dan **Reset data demo**
- Saat Gaji masuk, lonceng **Notifikasi Gajian** menyala (Supabase Realtime). Membukanya memulai percakapan baru dari agent dengan **kartu Rencana Alokasi** yang bisa diedit, lalu **Terapkan** (dana masuk Kantong) atau **Abaikan**. Angka rencana dihitung oleh `lib/alokasi.js`, bukan oleh AI.
- **Catatan Pengeluaran**: ceritakan pengeluaran lewat chat, suara, atau telepon, misalnya "tadi jajan bakso 25 ribu". Agent menyiapkan kartu Catatan Pengeluaran, dan pengeluaran baru tercatat (saldo berkurang) setelah Anda menekan **Catat** atau menjawab "ya". Nominal yang tidak Anda sebutkan tidak pernah dicatat.
- **Ringkasan Bulanan**: tanyakan "Pengeluaranku bulan ini gimana?" untuk melihat kartu ringkasan belanja per Kategori Belanja dengan Status Belanja **Hemat**, **Aman**, atau **Boros**. Angkanya dihitung oleh `lib/ringkasan.js`, bukan oleh AI.
- Catatan Pengeluaran dan Ringkasan Bulanan hanya ada di percakapan baru. Setelah update, tekan **Chat baru**.
- **Profil Risiko**: kuesioner 5 pertanyaan di onboarding (boleh dilewati) dan di tombol **Profil & Penawaran** di atas chat, termasuk sakelar penawaran tanpa diminta.
- **Penawaran Produk** dari Bank Nusa, Nusa Sekuritas, dan Nusa Kripto (fiktif), selalu berlabel Promosi dan disaring Profil Risiko. Muncul saat Anda bertanya ("aku mau coba reksadana"), setelah Rencana dengan pos Investasi diterapkan, saat Dana Darurat penuh, atau saat ringkasan belanja Hemat atau Aman (paling banyak 1 kali per minggu).
- **Pembelian Demo**: nominal saran dihitung `lib/investasi.js` dan bisa diubah di kartu; pembelian baru terjadi setelah **Beli** atau jawaban "ya". Dana diambil dari Kantong Investasi dulu, sisanya dari Saldo Bebas. Tidak ada uang yang benar-benar dikirim.
- **Laporan Portofolio** ("investasiku gimana?") dan panel **Kepemilikan**, dengan nilai dari tombol Panel Demo **Simulasikan 1 bulan hasil investasi** (`lib/valuasi.js`).
- Tombol Panel Demo **Penuhi Dana Darurat**. Catatan demo: target Dana Darurat 6× Pengeluaran Bulanan (sekitar Rp 54 juta untuk data seed), jadi klik **Gaji masuk** beberapa kali dulu.
- Fitur investasi hanya ada di percakapan baru. Setelah update, tekan **Chat baru**.

## Tech stack

- Next.js 15 (App Router) dan React 19, JavaScript
- CSS biasa (tanpa library UI), font Plus Jakarta Sans lewat `next/font`
- Supabase (Auth dan Postgres dengan Row Level Security)
- API route sebagai proxy ke Netra Runtime (`POST /v1/chat/completions`)
- Vitest untuk unit test

## Struktur proyek

```
middleware.js           menjaga sesi login dan mengarahkan halaman yang butuh login
app/
  page.jsx              landing page (/)
  landing.css           gaya landing page
  login/                halaman login
  register/             halaman register
  onboarding/           wizard onboarding Nasabah baru
  chat/page.jsx         aplikasi chat (/chat)
  api/chat/route.js     menyusun prompt di server, memanggil Netra, meneruskan stream
  api/sessions/         buat sesi, ambil riwayat sesi, tambah lampiran
  layout.jsx            layout dan font
  globals.css           gaya chat dan dasar
components/
  PhoneDemo.jsx         animasi di mockup HP
  KuesionerRisiko.jsx   kuesioner Profil Risiko (onboarding dan modal Profil & Penawaran)
  FeatureTabs.jsx       tab contoh percakapan
lib/
  prompt.js             system prompt statis berversi dan penyusun prompt
  snapshot.js           Snapshot Keuangan sesi
  keuangan.js           hitungan saldo dan Pengeluaran Bulanan
  format.js             format rupiah dan tanggal
  sse.js                parser stream SSE
  data.js               pengaturan browser (Deepgram, lampiran) dan chip contoh
  kategori.js           Kategori Belanja beserta kelompok Kebutuhan atau Keinginan
  nominal.js            mengenali nominal rupiah di ucapan Nasabah
  konfirmasi.js         menilai jawaban konfirmasi Nasabah (ya, tidak, atau lain)
  pengeluaran.js        validasi Catatan Pengeluaran serta teks kartu dan pembaruannya
  struk.js              menyusun hasil baca Struk per Kategori Belanja serta teks Kartu Struk
  gambar.js             memperkecil foto struk di browser sebelum diunggah
  ringkasan.js          Ringkasan Bulanan dan Status Belanja
  demo.js               data Belanja acak dan Skenario boros untuk Panel Demo
  profilRisiko.js       kuesioner Profil Risiko, skor, dan batas risiko
  investasi.js          filter risiko, pemilihan Produk, nominal saran, batas penawaran mingguan
  pembelian.js          Aksi Tertunda Pembelian Demo serta teks kartu Penawaran dan Pembelian
  valuasi.js            valuasi dummy yang bisa diulang (acak berbenih)
  portofolio.js         Laporan Portofolio dan teksnya
  api.js                klien streaming ke /api/chat
  supabase/             klien Supabase (browser, server, admin)
  server/               helper server untuk route sesi dan respons HTTP (termasuk gemini.js untuk membaca foto struk)
supabase/migrations/    skema, RLS, dan fungsi Postgres
tests/                  unit test (vitest)
scripts/cek-cache-netra.mjs   cek context caching DeepSeek lewat Netra
public/assets/          pose maskot Bantu
docs-site/              situs dokumentasi resmi berbasis Fumadocs (port 3001)
```

## Menjalankan di komputer

Butuh Node.js 20.6 atau lebih baru (script `--env-file` membutuhkannya).

```bash
git clone <URL-REPO-ANDA>
cd <NAMA-FOLDER>
npm install
npm test
npm run dev
```

Sebelum chatbot bisa dipakai, siapkan Supabase dan API key (lihat bagian di bawah). Buka http://localhost:3000 untuk landing page, atau http://localhost:3000/register untuk mendaftar.

Untuk menjalankan situs dokumentasi **Fumadocs** (`docs-site/`) secara lokal di http://localhost:3001/docs:

```bash
npm install --prefix docs-site
npm run dev --prefix docs-site
```

Mode produksi:

```bash
npm run build
npm start
```

## Menyiapkan Supabase dan API key

1. Buat project di supabase.com. Di **Authentication > Sign In / Providers > Email**, matikan **Confirm email** untuk demo.
2. Jalankan isi `supabase/migrations/20261124000001_fondasi.sql` di **SQL Editor**, lalu `supabase/migrations/20261126000001_alokasi.sql`, lalu `supabase/migrations/20261127000001_pengeluaran.sql`, lalu `supabase/migrations/20261128000001_investasi.sql`, lalu `supabase/migrations/20261128000002_investasi_kantong.sql`, lalu `supabase/migrations/20261210000001_struk.sql` (masing-masing sekali, berurutan).
3. Salin `.env.example` menjadi `.env.local`, lalu isi URL dan key Supabase serta `NETRA_API_KEY`.
4. `npm run dev`, buka http://localhost:3000/register, lalu jalani onboarding.

Key Netra sekarang hanya ada di server (`NETRA_API_KEY`). Semua fitur suara (mic, jawaban bersuara, Telepon) memakai `DEEPGRAM_API_KEY` di server. Key tidak perlu diisi di halaman **Pengaturan** lagi. Untuk mic dan Telepon, `/api/deepgram/token` memberi browser token sementara jika key berperan Member ke atas; jika tidak, key itu sendiri dikirim ke Nasabah yang sudah login.
Cek apakah context caching DeepSeek lewat Netra bekerja: `node --env-file=.env.local scripts/cek-cache-netra.mjs`.
Cek apakah tool calling lewat Netra bekerja: `node --env-file=.env.local scripts/cek-tools-netra.mjs`.

## Deploy ke Vercel

1. Push repo ini ke GitHub.
2. Di [vercel.com](https://vercel.com) pilih **Add New > Project**, lalu import repo-nya.
3. Framework terdeteksi otomatis sebagai Next.js. Isi environment variable (tabel di bawah), lalu klik **Deploy**.
4. Setelah dapat domain, buka Supabase **Authentication > URL Configuration**, isi **Site URL** dengan domain Vercel dan tambahkan `https://<domain>/**` ke **Redirect URLs**.

Atau lewat CLI: jalankan `npx vercel` di folder proyek.

### Environment variable

| Nama | Default | Fungsi |
| --- | --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | wajib | Alamat project Supabase |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | wajib | Key publik (anon) Supabase untuk browser |
| `SUPABASE_SERVICE_ROLE_KEY` | wajib | Key rahasia Supabase, hanya dipakai server. Jangan diberi awalan `NEXT_PUBLIC_` |
| `NETRA_API_KEY` | wajib | API key Netra Runtime, hanya dipakai server |
| `NETRA_MODEL` | `deepseek/deepseek-v4.1-flash` | Model ID di katalog akun Netra Anda |
| `NETRA_BASE_URL` | `https://api.netraruntime.com/v1` | Mengganti alamat API Netra |
| `DEEPGRAM_API_KEY` | opsional | Key Deepgram (disarankan peran Member ke atas agar key tidak sampai ke browser) untuk mic, jawaban bersuara, dan Telepon. Hanya dipakai server (`/api/speak`, `/api/deepgram/token`, `/api/transcribe`) |
| `GEMINI_API_KEY` | opsional | Key Gemini untuk membaca foto struk (`/api/sessions/:id/struk`), hanya dipakai server. Foto tidak disimpan |
| `GEMINI_MODEL` | `gemini-3.5-flash-lite` | Model Gemini utama yang membaca struk |
| `GEMINI_FALLBACK_MODELS` | `gemini-3.1-flash-lite,gemini-flash-lite-latest` | Model cadangan, dicoba berurutan jika model sebelumnya sibuk (503), kena batas (429), lambat (lebih dari 20 detik), atau gagal. Total waktu baca paling lama 50 detik |
| `GEMINI_THINKING_LEVEL` | `minimal` | Tingkat thinking Gemini. Makin tinggi makin lambat; `gemini-3.8-flash` tidak mendukung `minimal`, pakai `low` |
| `NEXT_PUBLIC_DOCS_URL` | dev: `http://localhost:3001/docs`, production: kosong | Alamat situs dokumentasi Fumadocs untuk tautan `Docs` di navbar. Kalau kosong di production, tautan disembunyikan. `docs-site/` di-deploy sebagai project Vercel terpisah (Root Directory `docs-site`), lalu isi variabel ini dengan URL-nya dan redeploy |

## Cara kerja dan keamanan

- Nasabah login dengan Supabase Auth. Data rekening, Transaksi, dan Sesi Percakapan disimpan di Supabase Postgres dengan Row Level Security, sehingga tiap Nasabah hanya bisa membaca datanya sendiri.
- Browser hanya mengirim `session_id` dan pesan baru. Server menyusun prompt dengan urutan tetap (system prompt statis → Snapshot Keuangan sesi → riwayat) supaya context caching DeepSeek bisa kena. Lihat `docs/adr/0003-*`.
- Setiap balasan menyimpan `usage` dari API (termasuk token cache hit) di tabel `chat_messages`.
- Alamat API dikunci di server (bukan dari klien), sehingga endpoint tidak bisa dipakai untuk menembak alamat lain.
- Foto struk dikirim server ke Gemini API (Google) untuk dibaca, lalu dibuang; yang disimpan hanya datanya. Angka per kategori dihitung oleh kode, dan uang baru berubah setelah Nasabah menekan Catat. Lihat `docs/adr/0008-*`.
- Batas durasi fungsi serverless diset 60 detik. Server memakai `max_tokens` 600 dan reasoning dimatikan (`app/api/chat/route.js`) supaya jawaban selesai dalam batas itu.
- Tombol **Chat baru** membuka Sesi Percakapan baru; sesi lama tetap tersimpan dan bisa dilanjutkan.
- Tombol **Hubungi agen** masih simulasi dan belum terhubung ke contact center.

## Kustomisasi

- **Data demo Nasabah baru:** fungsi `seed_nasabah_baru` di migrasi Supabase.
- **Perilaku AI:** `SYSTEM_PROMPTS` di `lib/prompt.js`. Jika teksnya diubah, tambahkan versi baru dan naikkan `SYSTEM_PROMPT_VERSION` agar sesi lama tidak kehilangan cache.
- **Maskot:** ganti gambar di `public/assets/` dengan nama file yang sama.
- **Warna:** palet ada di bagian atas `app/globals.css` dan `app/landing.css`.
- **Copy landing page:** dua isian FAQ masih placeholder (`[ISI JAM OPERASIONAL AGEN]` dan `[ISI TAUTAN KEBIJAKAN PRIVASI]`) di `app/page.jsx`.

## Sebelum dipakai di produksi

Proyek ini adalah demo. Sebelum dipakai untuk layanan nyata, perlu minimal: autentikasi nasabah (login dan OTP di kanal resmi), integrasi ke core banking dan sistem tiket, penyamaran dan penyimpanan data sesuai kebijakan bank serta regulasi yang berlaku (UU PDP dan ketentuan OJK), pengujian keamanan, dan audit jawaban AI secara berkala.

## Lisensi

Belum ditentukan. Tambahkan file `LICENSE` sesuai kebutuhan Anda.