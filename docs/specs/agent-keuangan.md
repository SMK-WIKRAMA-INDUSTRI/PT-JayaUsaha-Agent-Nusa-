# Spec: Agent Nusa sebagai Pendamping Keuangan

Status: disetujui lewat sesi grilling, 24 Nov 2026. Diperluas 26 Nov 2026 (Catatan Pengeluaran, Ringkasan Bulanan, Pembelian Demo, Laporan Portofolio, Panel Demo).
Istilah: lihat [CONTEXT.md](../../CONTEXT.md). Keputusan arsitektur: lihat [docs/adr](../adr).

## 1. Latar belakang

Saat ini Agent Nusa adalah chatbot customer service demo. Data nasabahnya hardcode di `lib/data.js`, riwayat chat dan API key disimpan di `localStorage`, dan browser menyusun prompt sendiri lalu mengirimnya ke Netra Runtime (`deepseek/deepseek-v4.1-flash`). Selain itu, system prompt yang sekarang melarang nasihat investasi.

Fitur ini mengubah agent menjadi pendamping keuangan dengan lima kemampuan:

1. **Memahami kondisi keuangan Nasabah** (saldo, Transaksi, Pengeluaran Bulanan, Goal), lalu menjelaskannya.
2. **Menyusun Rencana Alokasi** setiap kali Gaji masuk, kemudian mengajak Nasabah menerapkannya ke Kantong.
3. **Mencatat pengeluaran** yang diceritakan Nasabah lewat chat, suara, atau telepon, lalu memberi **Ringkasan Bulanan** berstatus Hemat, Aman, atau Boros beserta sarannya.
4. **Menawarkan Produk** dari Institusi (deposito, reksadana, reksadana properti, saham, crypto) pada Momen Penawaran, lalu menjalankan **Pembelian Demo** setelah Nasabah mengonfirmasi nominalnya. Ini menjadi sumber nilai bisnis bagi Institusi.
5. **Melaporkan Kepemilikan** lewat Laporan Portofolio dengan valuasi dummy.

Untuk demo, **Panel Demo** menyediakan tombol untuk mensimulasikan kejadian (Gaji masuk, belanja, hasil investasi) dan mengembalikan data ke kondisi awal.

## 2. Tujuan dan non-tujuan

**Tujuan**
- Nasabah bisa register, login, menyelesaikan onboarding, dan langsung punya rekening demo.
- Saat Gaji masuk, Nasabah menerima Notifikasi Gajian. Notifikasi itu membuka Sesi Percakapan baru yang dimulai oleh agent dan langsung membawa kartu Rencana Alokasi.
- Nasabah bisa mengedit Rencana Alokasi lewat kartu, lalu menerapkannya sehingga dana pos yang menabung masuk ke Kantong.
- Nasabah bisa menceritakan pengeluarannya ("tadi jajan bakso 25 ribu") lewat chat, suara, atau telepon. Setelah dikonfirmasi, pengeluaran itu menjadi Transaksi dan saldo berkurang.
- Nasabah bisa meminta Ringkasan Bulanan. Jika Boros, agent memberi saran berhemat berdasarkan Keinginan terbesar. Jika Hemat atau Aman, agent memuji lalu boleh menawarkan Produk.
- Penawaran Produk muncul hanya pada Momen Penawaran dan sesuai Profil Risiko. Jika Nasabah mau, agent menyarankan nominal hasil hitungan kode, meminta konfirmasi, lalu menjalankan Pembelian Demo.
- Nasabah bisa meminta Laporan Portofolio lewat chat, suara, atau telepon.
- Sesi Percakapan tersimpan di database dan bisa dilanjutkan. Prompt disusun dengan prefix yang stabil supaya context caching DeepSeek bisa kena.

**Non-tujuan (MVP)**
- Integrasi core banking sungguhan, transfer nyata, atau pembelian Produk sungguhan. Pembelian Demo hanya mengubah buku besar demo.
- Lead dan pengiriman data Nasabah ke Institusi ([ADR 0007](../adr/0007-uang-berubah-hanya-setelah-konfirmasi.md)).
- Pencairan atau penjualan Kepemilikan.
- Properti selain satu Produk reksadana properti.
- Deteksi Gaji dengan heuristik. Di MVP, Gaji dikenali hanya dari kategori `payroll`.
- Push notification atau email.
- Mode tamu. Riwayat lama di `localStorage` juga tidak dimigrasi.
- Pilihan persona demo.
- Tool calling yang langsung menulis data. Tool hanya dipakai untuk mengenali niat dan mengambil data ([ADR 0006](../adr/0006-tool-calling-hanya-untuk-mengenali-niat.md)).

## 3. Prinsip yang tidak boleh dilanggar

1. **Angka tidak pernah berasal dari AI** ([ADR 0002](../adr/0002-alokasi-deterministik-ai-hanya-menjelaskan.md)). Nominal Rencana Alokasi dihitung oleh Aturan Alokasi di kode. AI hanya menjelaskannya. Jika Nasabah meminta perubahan lewat teks, agent mengarahkannya ke kartu.
2. **Kartu disisipkan oleh server** ([ADR 0004](../adr/0004-kartu-disisipkan-server-bukan-tool-calling.md)). Server yang memutuskan kapan kartu Rencana dan Penawaran muncul serta apa isinya.
3. **Uang hanya berubah lewat fungsi Postgres yang atomik** ([ADR 0005](../adr/0005-saldo-dihitung-dari-buku-besar.md)). Saldo selalu dihitung dari buku besar.
4. **Isolasi data per Nasabah ditegakkan oleh RLS** ([ADR 0001](../adr/0001-supabase-sebagai-database-dan-auth.md)).
5. **Prefix prompt harus stabil** ([ADR 0003](../adr/0003-sesi-disimpan-dengan-snapshot-demi-prefix-cache.md)). Lihat bagian 7.
6. Agent tetap tidak pernah meminta PIN, password, CVV, atau OTP, dan tidak pernah melakukan transaksi nyata.
7. **Uang dari percakapan hanya berubah setelah dikonfirmasi** ([ADR 0007](../adr/0007-uang-berubah-hanya-setelah-konfirmasi.md)). Catatan Pengeluaran dan Pembelian Demo selalu lewat Aksi Tertunda. Nominal Catatan Pengeluaran harus ada di ucapan Nasabah, sedangkan nominal saran Pembelian Demo dihitung kode.

## 4. Context caching DeepSeek

> **Penting:** context caching DeepSeek berjalan **di server DeepSeek**, bukan di sistem kita.

Fakta dari dokumentasi resmi DeepSeek (Context Caching on Disk):
- Caching aktif otomatis tanpa perubahan kode, dan biaya dihitung dari cache yang benar-benar kena.
- Cache hanya kena jika **prefix identik mulai token ke-0**. Kecocokan di tengah input tidak dihitung.
- Satuan penyimpanan cache adalah 64 token. Konten di bawah 64 token tidak di-cache.
- Cache yang tidak terpakai dihapus otomatis dalam hitungan jam sampai hari, dan cache hit tidak dijamin 100%.
- Percakapan multi-turn bisa kena cache dari turn sebelumnya.

Konsekuensinya bagi kita:
- Kita **tidak menyimpan cache** itu sendiri. Yang kita simpan di database adalah **Sesi Percakapan**: semua pesan beserta **Snapshot Keuangan** yang dibekukan saat sesi dibuat.
- Ketika sesi dilanjutkan, server menyusun ulang prompt dengan urutan dan isi yang identik (bagian 7), sehingga permintaan berikutnya berpeluang kena cache, termasuk setelah Nasabah logout lalu login lagi, selama cache di DeepSeek belum kedaluwarsa.
- Setiap balasan mencatat `usage` dari API, termasuk jumlah token yang kena cache (lewat Netra: `prompt_tokens_details.cached_tokens`), untuk membuktikan cache benar-benar kena.
- **Risiko yang harus diverifikasi lebih dulu:** apakah proxy Netra Runtime meneruskan caching ke DeepSeek dan mengembalikan field cache tersebut. Jika tidak, fitur tetap berjalan, hanya tanpa penghematan biaya.

> **Hasil verifikasi lewat Netra (25 Nov 2026, `scripts/cek-cache-netra.mjs`):** caching **berfungsi**. Prompt ~2.050 token dengan prefix sama: permintaan ke-1 dan ke-2 `cached_tokens = 0`, permintaan ke-3 `cached_tokens = 1.792` (sesuai aturan DeepSeek: prefix bersama dipersist setelah permintaan ke-2). Netra mengembalikan field cache dalam format OpenAI, yaitu `usage.prompt_tokens_details.cached_tokens` (bukan `prompt_cache_hit_tokens`). `stream_options.include_usage` diterima, dan `usage` ikut di chunk terakhir stream.

## 4a. Tool calling lewat Netra

> **Hasil verifikasi lewat Netra (26 Nov 2026, `scripts/cek-tools-netra.mjs`):**
> - Non-stream: berfungsi, contoh `tool_calls`: `catat_pengeluaran({"barang": "Bakso", "nominal": 25000, "kategori": "jajan"})`, `finish_reason = tool_calls`.
> - Stream: berfungsi. Potongan `delta.tool_calls` bisa dirakit menjadi JSON yang valid (`finish_reason = tool_calls`, `usage` ikut di chunk terakhir).
> - Round-trip hasil tool (`role: "tool"`): berfungsi, model membalas teks.
> - Cache dengan definisi tool: permintaan ke-3 `cached_tokens = 2.304` (sudah kena cache sejak permintaan pertama pada uji ini karena prefix sama telah dipersist oleh uji sebelumnya).
> - Prompt yang berakhir dengan pesan `system`: menghasilkan teks.
>
> Kesimpulan: Tahap 3 memakai tool calling (ADR 0006).

## 5. Alur utama

### 5.1 Register dan onboarding
1. Register dengan email dan password lewat Supabase Auth.
2. Isi profil singkat: nama panggilan, pekerjaan, tanggal gajian (1–31).
3. Isi Pengeluaran Bulanan. Angka hasil hitungan seed ditampilkan dan bisa dikoreksi.
4. Isi Profil Risiko lewat kuesioner 5 pertanyaan. Langkah ini **boleh dilewati**.
5. Buat Goal pertama. Langkah ini **boleh dilewati**.
6. Masuk ke `/chat`.

Saat register, sistem otomatis membuat rekening, Transaksi "saldo awal", 3 bulan Transaksi seed (persona tetap, mirip Dimas, termasuk Gaji bulanan), Goal Dana Darurat (target 6× Pengeluaran Bulanan), dan `allocation_rules` dengan nilai default.

### 5.2 Gaji masuk
1. Gaji masuk lewat endpoint ingest. Di MVP, pemicunya tombol **"Simulasikan gaji masuk"**.
2. Fungsi `ingest_transaksi` mencatat Transaksi. Jika kategorinya `payroll`, server menghitung Rencana Alokasi dengan `lib/alokasi.js`, lalu menyimpan Rencana (status `diusulkan`) dan Notifikasi Gajian.
3. Supabase Realtime mengirim notifikasi ke browser.
4. Saat Nasabah membuka notifikasi, server membuat **Sesi Percakapan baru** yang dimulai oleh agent, dengan snapshot yang dibekukan saat itu. Agent menulis sapaan dan narasi, lalu kartu Rencana disisipkan.

### 5.3 Rencana Alokasi
- Kartu menampilkan nominal per Pos Alokasi. Pengeluaran Wajib dan Keinginan ditampilkan sebagai batas belanja, sedangkan pos yang menabung ditampilkan sebagai tujuan Kantong.
- Nasabah bisa mengedit nominal per pos lewat input atau slider di kartu. Aturan Alokasi lalu menghitung ulang sisanya.
- **Terapkan** menjalankan `terapkan_rencana`, yang memindahkan dana ke Kantong secara atomik, dan status berubah menjadi `diterapkan`. Server lalu menambahkan pesan di akhir sesi.
- **Abaikan**, atau tidak ada aksi selama 7 hari, mengubah status menjadi `diabaikan`.

### 5.4 Penawaran Produk
- Penawaran hanya muncul pada **Momen Penawaran**:
  1. Nasabah bertanya sendiri, atau menyatakan ingin berinvestasi.
  2. Pos Investasi dari Rencana yang sudah diterapkan.
  3. Dana Darurat baru mencapai target.
  4. Ringkasan Bulanan berstatus Hemat atau Aman ("ringkasan sehat").
- Momen 2, 3, dan 4 adalah penawaran **tanpa diminta**. Batasnya maksimal 1 per minggu per Nasabah, dan tidak muncul sama sekali jika `profiles.tawaran_proaktif = false`.
- Filter Profil Risiko: tingkat risiko Produk tidak boleh melebihi batas profil. Jika Profil Risiko kosong, hanya deposito dan reksadana pasar uang yang boleh ditawarkan.
- Kartu Penawaran selalu memuat label **"Promosi"**, nama Institusi, imbal hasil indikatif, tingkat risiko, minimal pembelian, dan disclaimer.
- Status penawaran berjalan dari `ditampilkan` ke `diklik` ke `dibeli`.
- Niat dikenali lewat tool calling ([ADR 0006](../adr/0006-tool-calling-hanya-untuk-mengenali-niat.md)), lalu server menyisipkan kartu Produk hasil filter.

### 5.5 Catatan Pengeluaran
1. Nasabah bercerita lewat chat, suara, atau telepon, misalnya "tadi abis jajan bakso 25 ribu".
2. Model memanggil tool `catat_pengeluaran { barang, nominal, kategori }`. Server memeriksa bahwa nominal tersebut memang ada di ucapan Nasabah (`lib/nominal.js` mengenali "25rb", "25 ribu", "Rp25.000", "1,5 juta", dan sejenisnya). Jika tidak ada, agent menanyakan nominalnya dan tidak ada Aksi Tertunda yang dibuat.
3. Server membuat Aksi Tertunda dan menyisipkan kartu "Catat Rp 25.000 – Bakso (Jajan)? [Catat] [Batal]". Agent mengulang nominalnya dan meminta konfirmasi. Di mode telepon, agent mengucapkannya.
4. Nasabah mengonfirmasi lewat tombol atau jawaban "ya/benar/oke" di giliran berikutnya. Server menjalankan `ingest_transaksi` (arah `keluar`, kategori `catatan`, kanal `Catatan`, divalidasi terhadap Saldo Bebas), lalu menambahkan pesan `pembaruan` berisi saldo terbaru di akhir sesi.
5. Jika Nasabah menolak, membahas hal lain, atau tidak menjawab dalam 30 menit, aksi menjadi `batal`.

### 5.6 Ringkasan Bulanan
1. Nasabah meminta ringkasan ("pengeluaranku bulan ini gimana?"), dan model memanggil tool `minta_ringkasan`.
2. `lib/ringkasan.js` (fungsi murni) menghitung total per Kategori Belanja bulan berjalan (WIB), Batas Belanja, batas pro-rata (`Batas Belanja × hari berjalan / jumlah hari bulan ini`), dan Status Belanja: **Hemat** jika realisasi ≤ 80% batas pro-rata, **Aman** jika ≤ 100%, dan **Boros** jika lebih dari itu. Pindahan ke Kantong dan Pembelian Demo tidak dihitung sebagai belanja.
3. Server menyisipkan kartu Ringkasan. Agent menjelaskannya:
   - **Boros**: menyebut Keinginan terbesar dan menyarankan cara berhemat sampai akhir bulan. Tidak ada Penawaran.
   - **Hemat atau Aman**: memuji pengelolaan belanja Nasabah, lalu jika Momen Penawaran 4 lolos batas mingguan dan sakelar, server menyisipkan kartu Penawaran.

### 5.7 Pembelian Demo dan Laporan Portofolio
1. Nasabah menyatakan ingin berinvestasi, misalnya "yaudah aku mau coba reksadana", dan model memanggil tool `mau_investasi { jenis_produk? }`.
2. Server memilih Produk hasil filter Profil Risiko, lalu menghitung **nominal saran** dengan `lib/investasi.js`. Dana tersedia = Kantong Investasi + (Saldo Bebas − 1× Pengeluaran Bulanan, paling kecil 0). Jika ada Rencana yang diterapkan: `min(pos Investasi Rencana terakhir yang diterapkan, dana tersedia)`; jika belum: `Kantong Investasi + 20% × (Saldo Bebas − 1× Pengeluaran Bulanan, paling kecil 0)`. Hasilnya dibulatkan ke bawah ke kelipatan 10.000 dan tidak kurang dari minimal pembelian Produk. Jika Saldo Bebas ditambah Kantong Investasi tidak cukup untuk minimal pembelian, agent menjelaskan bahwa saat ini belum disarankan berinvestasi.
3. Server membuat Aksi Tertunda dengan kartu Pembelian Demo (Produk, nominal saran yang bisa diedit, sumber dananya, label "Promosi", dan disclaimer). Agent menyebut nominal saran dan meminta Nasabah memastikan jumlah yang ingin dikeluarkan.
4. Setelah dikonfirmasi, `beli_produk_demo` mengambil dana dari Kantong Investasi dulu (isinya dikembalikan ke Saldo Bebas, paling banyak sebesar nominal), lalu mencatat Transaksi keluar (kategori `investasi`) yang sisanya ditutup Saldo Bebas, membuat Kepemilikan, dan mengubah status Penawaran menjadi `dibeli`, semuanya atomik. Server lalu menambahkan pesan `pembaruan` yang menyebut sumber dananya, misalnya "Dana diambil dari Kantong Investasi Rp X dan Saldo Bebas Rp Y".
5. Nasabah bisa meminta laporan ("investasiku gimana?"), dan model memanggil `minta_laporan`. Server menyisipkan kartu Laporan Portofolio (modal, nilai terkini, untung atau rugi per Kepemilikan dan total) dari valuasi terakhir.
6. Valuasi berasal dari tombol Panel Demo **"Simulasikan 1 bulan hasil investasi"**. Return per bulan per jenis Produk dihitung oleh `lib/valuasi.js` dengan acak yang bisa diulang (seed = id Kepemilikan + nomor bulan): deposito dan reksadana pasar uang stabil positif, sedangkan reksadana campuran, saham, reksadana properti, dan crypto bisa positif atau negatif.

### 5.8 Panel Demo
Satu laci di `/chat`. Semua tombol lewat jalur yang sama dengan kejadian sungguhan (`ingest_transaksi`, notifikasi, dan sebagainya):
1. **Gaji masuk**
2. **Belanja acak**: satu Transaksi QRIS keluar dengan Kategori Belanja dan nominal acak yang wajar.
3. **Skenario boros**: beberapa Transaksi Jajan, Belanja, dan Hiburan sekaligus, sehingga Status Belanja menjadi Boros.
4. **Simulasikan 1 bulan hasil investasi**
5. **Penuhi Dana Darurat**: memindahkan Saldo Bebas ke Kantong Dana Darurat sampai target, sehingga memicu Momen Penawaran 3.
6. **Reset data demo**: menghapus semua data milik Nasabah (kecuali akun dan profil), lalu menjalankan ulang `seed_nasabah_baru`.

## 6. Aturan Alokasi (`lib/alokasi.js`, fungsi murni)

Input: nominal Gaji, Pengeluaran Bulanan, daftar Goal (termasuk Dana Darurat beserta dana terkumpulnya), dan `allocation_rules`.
Output: nominal per pos (`wajib`, `dana_darurat`, `goal[id]`, `investasi`, `keinginan`, `sosial`). Jumlah semua pos harus sama persis dengan nominal Gaji.

Urutan pengisian:
1. **Pengeluaran Wajib** mendapat `min(gaji, Pengeluaran Bulanan)`.
2. **Sosial** mendapat `persen_sosial × sisa` (default 0%).
3. **Dana Darurat** mendapat `min(persen_dana_darurat × sisa, kekurangan target)`. Jika target sudah tercapai, pos ini 0.
4. **Goal** mendapat kebutuhan per bulan masing-masing, yaitu `ceil((target − terkumpul) / sisa bulan)`, diurutkan dari tenggat terdekat. Jika sisa uang tidak cukup, Goal dengan tenggat lebih jauh mendapat lebih sedikit.
5. **Sisa** dibagi ke Investasi dan Keinginan sesuai `persen_investasi` (default 50%). Keinginan mendapat sisanya.

Pembulatan ke ribuan rupiah ke bawah, dan selisih pembulatan masuk ke Keinginan.
Kasus tepi yang wajib diuji: Gaji lebih kecil dari Pengeluaran Bulanan (semua untuk Wajib, pos lain 0), Dana Darurat sudah penuh, tidak punya Goal, Goal yang tenggatnya sudah lewat, dan persentase yang diubah Nasabah.

Nilai default (dikonfirmasi 26 Nov 2026): `persen_dana_darurat` 20%, `persen_investasi` 50%, `persen_sosial` 0%.

## 7. Susunan prompt (disusun oleh server)

Browser hanya mengirim `{ session_id, message }`. Server menyusun `messages` dengan urutan yang **selalu sama**:

1. `system`: **system prompt statis** yang memiliki nomor versi (`SYSTEM_PROMPT_V{n}`) dan tidak berisi data yang berubah (tidak ada "waktu sekarang"). Isinya mencakup aturan lama yang masih berlaku (keamanan PIN/OTP), ditambah aturan baru: AI tidak boleh mengarang nominal, harus merujuk kartu, dan tidak boleh menawarkan Produk di luar kartu Penawaran. Teks system prompt lama yang melarang nasihat investasi diganti dengan rumusan ini.
2. `system`: **Snapshot Keuangan sesi**, diambil dari `chat_sessions.snapshot` dan dirender menjadi teks dengan urutan field yang tetap serta angka yang sudah diformat (`rp()`). Snapshot dibekukan sejak sesi dibuat dan tidak pernah dirender ulang dari data terbaru.
3. Riwayat `chat_messages` sesuai urutan. Pesan yang memuat kartu dirender menjadi ringkasan teks yang deterministik.
4. Pesan baru Nasabah, diawali `[waktu: 24 Nov 2026 14:12 WIB]`.

Perubahan di tengah sesi, misalnya Rencana diterapkan atau Gaji baru masuk, ditambahkan sebagai pesan baru di akhir. Snapshot tidak diubah.
Mode suara dan telepon (`CALL_RULES`) memakai jalur yang sama. `CALL_RULES` ditambahkan sebagai pesan `system` setelah snapshot, sehingga prefix sistem dan snapshot tetap sama dengan sesi teks.
`chat_sessions.system_prompt_version` mencatat versi prompt yang dipakai. Jika versinya berubah, sesi lama tetap memakai versinya sendiri agar prefix-nya tidak berubah.
Definisi tool ([ADR 0006](../adr/0006-tool-calling-hanya-untuk-mengenali-niat.md)) bersifat statis dan ikut berversi bersama system prompt (`TOOLS_V{n}`), sehingga tidak mengubah prefix. Panggilan tool dan hasilnya disimpan sebagai pesan di riwayat, lalu dirender ulang secara deterministik pada permintaan berikutnya.
Kartu (Rencana, Catatan Pengeluaran, Ringkasan, Penawaran, Pembelian Demo, Laporan Portofolio) disimpan di `chat_messages.card`, lalu dirender ke prompt sebagai ringkasan teks yang deterministik dengan angka dari kode.

### 7.1 Keputusan pelaksanaan Tahap 1

- **Lampiran** (isi PDF dan catatan teks) ditempel ke Sesi Percakapan sebagai pesan `role = 'lampiran'` di akhir riwayat, lalu dirender sebagai pesan `system` "LAMPIRAN DARI NASABAH". Lampiran tidak bisa dilepas karena akan mengubah prefix.
- **Riwayat tidak dipotong.** Prompt lebih dari 400.000 karakter ditolak (413) dengan saran memulai Chat baru.
- **Cap waktu** pesan Nasabah diambil dari `chat_messages.created_at`.
- **Key Deepgram** masih di browser, karena WebSocket speech-to-text dibuka langsung dari browser. Halaman "Pengaturan AI" diperkecil menjadi "Pengaturan" (suara dan lampiran).
- Balasan agent disimpan tanpa di-trim.
- Klien menganggap satu giliran selesai saat stream ditutup server (bukan saat `[DONE]`), karena server baru menutup stream setelah balasan agent tersimpan. Ini menjaga urutan riwayat = urutan percakapan.
- Begitu pesan Nasabah disimpan, server langsung menyisipkan baris balasan agent kosong sebagai penanda urutan, lalu mengisinya setelah stream selesai (atau menghapus keduanya bila gagal/kosong). Baris kosong tidak pernah ikut ke prompt maupun ke tampilan.

### 7.2 Keputusan pelaksanaan Tahap 2

- **Kartu** disimpan sebagai `chat_messages.role = 'kartu'` dengan `card = { jenis, plan_id }`. Teks kartu di prompt dibekukan saat disisipkan. Status terbaru dibaca UI dari `allocation_plans`, dan perubahannya masuk sebagai pesan `pembaruan`.
- Di sesi yang dimulai agent, kartu Rencana disimpan **sebelum** sapaan agent, karena model butuh isi kartu untuk menjelaskannya. Prompt yang berakhir dengan pesan `system` menghasilkan teks lewat Netra (bagian 4a), jadi tidak perlu pesan `user` sintetis.
- Edit kartu tidak disimpan terpisah: `POST /api/plans/:id/apply` menerima `{ ubah }`, server menghitung ulang dengan `sesuaikanRincian` (Keinginan menyerap selisih), lalu menerapkannya. `PATCH /api/plans/:id` tidak dibuat.
- Kantong dibuat saat Rencana pertama kali diterapkan, tidak saat register.
- Kedaluwarsa 7 hari dicek setiap kali Rencana dibaca atau diputuskan (tanpa cron).
- Membuka notifikasi yang sama mengembalikan sesi yang sama (indeks unik `chat_sessions.plan_id`).
- Jika pembuatan Rencana gagal setelah Gaji tercatat, Gaji tetap tercatat tanpa Rencana (dicatat di log), supaya tombol tidak diulang dan Gaji tercatat dua kali.
- **Reset data demo** menghapus semua data kecuali akun login dan profil, termasuk Goal dari onboarding.
- System prompt v2 dipakai sesi baru. Sesi lama tetap memakai v1.
- Snapshot sesi baru memuat Saldo Bebas dan Kantong. Snapshot lama tanpa field `kantong` tetap dirender sama persis seperti Tahap 1.

### 7.3 Keputusan pelaksanaan Tahap 3

- **Kartu dari tool** disimpan di baris hasil tool (`chat_messages.role = 'tool'`). Kolom `content` berisi hasil tool berupa string JSON yang dibekukan, `tool = { id, name }`, dan `card` berisi `{ jenis: 'pengeluaran', action_id }` atau `{ jenis: 'ringkasan', data }`. Tidak ada baris `kartu` terpisah, karena isi kartu sudah ada di hasil tool.
- **Panggilan tool** disimpan di baris `assistant` sebagai `tool = { calls: [{ id, name, arguments }] }`. `arguments` disimpan persis seperti string yang dikirim model, supaya prefix permintaan berikutnya tetap sama.
- **Jawaban konfirmasi dinilai secara deterministik** oleh `lib/konfirmasi.js`, bukan oleh AI. Pesan pendek (paling banyak 6 kata dan tanpa angka) yang hanya berisi kata setuju dianggap "ya", dan yang hanya berisi kata penolakan dianggap "tidak". Pesan lain dianggap membahas hal lain, sehingga Aksi Tertunda dibatalkan (bagian 5.5 langkah 5). Contohnya, "iya tapi 30 ribu" membatalkan aksi lama, lalu model bisa memanggil tool lagi dengan nominal yang baru.
- **Nominal hanya diperiksa terhadap pesan Nasabah terakhir.** Alur "tadi beli bakso", lalu "berapa?", lalu "25rb" tetap lolos, karena tool dipanggil pada giliran "25rb".
- **Sesi lama (v1 dan v2) tidak memakai tool**, karena menambahkan definisi tool akan mengubah prefix-nya. Catatan Pengeluaran dan Ringkasan Bulanan hanya berlaku di sesi baru yang memakai system prompt v3.
- **Transaksi seed diberi Kategori Belanja** sebagai berikut: Tagihan untuk Sewa kos, Token Listrik, Internet, dan Tagihan Kartu Kredit; Makan untuk Belanja Bulanan Supermarket (bahan makanan) dan Warung Makan; Lainnya untuk Top up Dompet Digital; Jajan untuk Kopi Senja dan Bakso; Belanja untuk Toko Buku. Transfer yang gagal tidak diberi kategori.
- **Catatan Pengeluaran** dicatat sebagai Transaksi keluar dengan `kategori = 'catatan'` dan `kanal = 'Catatan'`.
- **Skenario boros** membuat 4 Transaksi Keinginan yang totalnya dihitung dari batas pro-rata, sehingga Status Belanja dijamin menjadi Boros. Total belanja dibuat 20% di atas batas pro-rata, dengan tambahan minimal Rp 200.000. Akibatnya nominalnya bisa besar di akhir bulan.
- **Teks cadangan**: jika putaran kedua model gagal atau kosong, server menyimpan dan mengirim "Silakan cek kartu di atas ya.", supaya riwayat tidak pernah berisi hasil tool tanpa balasan agent.
- **Event server ke browser**: baris yang disisipkan server di tengah giliran (pembaruan dan kartu) dikirim di stream sebagai `data: {"nusa":{"pesan":<baris>}}`. Parser browser meneruskannya ke `onEvent`, sehingga kartu langsung tampil sebelum balasan agent, baik di chat, suara, maupun telepon.

### 7.4 Keputusan pelaksanaan Tahap 4

Disetujui pemilik repo (Q1 sampai Q8):

- **Kuesioner Profil Risiko** (Q1) berisi 5 pertanyaan, dan setiap jawaban bernilai 1 sampai 3 poin:
  1. Tujuan investasi: menjaga nilai uang (1), tumbuh stabil (2), tumbuh semaksimal mungkin (3).
  2. Jangka waktu: kurang dari 1 tahun (1), 1–3 tahun (2), lebih dari 3 tahun (3).
  3. Jika nilai investasi turun 15% dalam sebulan: jual semua (1), tunggu (2), beli lagi (3).
  4. Pengalaman: hanya tabungan atau deposito (1), reksadana (2), saham atau crypto (3).
  5. Dana Darurat saat ini: belum ada (1), kurang dari 3 bulan (2), 3 bulan atau lebih (3).

  Total 5–8 berarti konservatif, 9–12 moderat, dan 13–15 agresif. Skornya dihitung `lib/profilRisiko.js` (fungsi murni). Batas tingkat risiko Produk: konservatif 2, moderat 3, agresif 5. Jika profil kosong, hanya risiko 1 (deposito dan reksadana pasar uang).
- **Tempat kuesioner** (Q2): langkah onboarding (menggantikan placeholder, tetap boleh dilewati) dan modal **Profil & Penawaran** di header `/chat`. Modal itu juga menyalakan atau mematikan `profiles.tawaran_proaktif`. Browser meng-update baris `profiles` sendiri lewat policy RLS "ubah milik sendiri" yang sudah ada. Halaman Pengaturan lengkap (bagian 10) ditunda.
- **Katalog** (Q3) diseed di migrasi `20261128000001_investasi.sql` (bukan `supabase/seed.sql`). Tabel `institutions` dan `products` bisa dibaca publik.
  - Bank Nusa: Deposito Nusa 3 Bulan (deposito, risiko 1, minimal Rp 1.000.000, 4,5% per tahun) dan Reksadana Pasar Uang Nusa (reksadana_pu, risiko 1, minimal Rp 100.000, 4,8%).
  - Nusa Sekuritas: RD Pendapatan Tetap Nusa (reksadana_pt, risiko 2, minimal Rp 100.000, 6,5%), RD Properti Nusa (reksadana_properti, risiko 3, minimal Rp 100.000, 7–9%), RD Saham Nusa (reksadana_saham, risiko 4, minimal Rp 100.000, 10–15%), dan Saham Blue Chip Nusa (saham, risiko 4, minimal Rp 500.000).
  - Nusa Kripto: Kripto Indeks Nusa (crypto, risiko 5, minimal Rp 50.000).

  Setiap Produk punya teks imbal hasil indikatif dan disclaimer.
- **Satu Produk per kartu, dipilih kode** (Q4). Jika Nasabah menyebut jenis yang lolos filter, Produk jenis itu yang dipakai. Jika jenisnya melebihi profil, hasil tool menyebutkannya (`catatan_profil`) dan Produk paling aman yang boleh ditawarkan sebagai gantinya. Jika tidak menyebut jenis, atau hanya "reksadana", Produk bawaannya: Reksadana Pasar Uang untuk konservatif dan profil kosong, RD Pendapatan Tetap untuk moderat, dan RD Saham untuk agresif. Kata sehari-hari (deposito, reksadana, pasar uang, pendapatan tetap, obligasi, properti, saham, crypto, kripto, bitcoin) dipetakan ke enum `jenis_produk` di deskripsi tool `mau_investasi`.
- **Alur** (Q5):
  - Nasabah bertanya (`mau_investasi`): server mencatat `product_offers` (momen `ditanya`, status `ditampilkan`) dan langsung membuat Aksi Tertunda `beli_produk` dengan kartu Pembelian Demo (nominal bisa diedit, label "Promosi", disclaimer, tombol Beli dan Batal). Jawaban "ya" lewat `lib/konfirmasi.js` juga menjalankannya.
  - Penawaran tanpa diminta (Momen 2, 3, 4) berupa kartu Penawaran dengan tombol **Tertarik**. `POST /api/offers/:id/click` mengubah status menjadi `diklik`, membuat Aksi Tertunda, dan menyisipkan kartu Pembelian Demo di sesi yang sama. Teks kartu itu diawali "Nasabah menekan Tertarik…", sehingga model tahu. Uang baru berubah setelah Beli atau "ya".
  - `PATCH /api/actions/:id` mengubah nominal Aksi Tertunda `beli_produk` yang masih menunggu. Baris kartu lama tidak pernah diubah; server menambah baris `pembaruan` berisi nominal baru.
  - `beli_produk_demo` (dijalankan `jalankan_aksi`) secara atomik memotong Kantong Investasi lebih dulu, mencatat Transaksi keluar kategori `investasi` (bukan belanja, `kategori_belanja` kosong), membuat `holdings`, valuasi bulan ke-0 sebesar modal, dan mengubah status Penawaran menjadi `dibeli`. Setelah itu server menambah pesan `pembaruan`.
- **Momen Penawaran tanpa diminta** (Q6):
  - Momen 2: saat Rencana dengan pos Investasi lebih dari 0 diterapkan, kartu Penawaran disisipkan di akhir sesi Rencana itu.
  - Momen 3: tombol Panel Demo **Penuhi Dana Darurat** memindahkan Saldo Bebas ke Kantong Dana Darurat sampai target (Kantong dibuat jika belum ada), lalu membuat Notifikasi `dana_darurat_penuh`. Membukanya memulai sesi dari agent berisi kartu Penawaran dan sapaan, seperti Notifikasi Gajian.
  - Momen 4: jika `minta_ringkasan` menghasilkan Hemat atau Aman, kartu Penawaran disisipkan di giliran yang sama, setelah baris hasil tool.
  - Batasnya paling banyak 1 penawaran tanpa diminta per 7 hari per Nasabah (dihitung dari `product_offers` dengan momen selain `ditanya`), dan tidak ada sama sekali jika `tawaran_proaktif = false`. Reset data demo menghapus Penawaran, Kepemilikan, dan valuasi, sehingga demo bisa diulang.
- **Nominal saran** (Q7, `lib/investasi.js`): dana tersedia = Kantong Investasi + `max(0, Saldo Bebas − 1× Pengeluaran Bulanan)`. Jika ada Rencana yang diterapkan, `min(pos Investasi Rencana terakhir yang diterapkan, dana tersedia)`; jika belum ada, `Kantong Investasi + 20% × max(0, Saldo Bebas − 1× Pengeluaran Bulanan)`. Hasilnya dibulatkan ke bawah ke kelipatan Rp 10.000. Jika hasilnya di bawah minimal pembelian, atau Saldo Bebas ditambah Kantong Investasi tidak cukup, hasilnya "belum disarankan" beserta alasannya. Jika Kantong Investasi kosong, rumusnya sama dengan sebelumnya. Agent menjelaskan alasan itu dan tidak ada Aksi Tertunda yang dibuat.
- **Valuasi** (Q8, `lib/valuasi.js`): acak yang bisa diulang dengan seed id Kepemilikan + nomor bulan. Return per bulan: deposito tetap +0,37%; reksadana pasar uang +0,30% sampai +0,45%; reksadana pendapatan tetap −0,5% sampai +1%; reksadana properti −2% sampai +3%; reksadana saham dan saham −6% sampai +8%; crypto −20% sampai +25%. Tombol **Simulasikan 1 bulan hasil investasi** memanggil `/api/demo/valuasi`, yang menghitung valuasi berikutnya per Kepemilikan lalu menyimpannya lewat `simulasi_valuasi`. `minta_laporan` menyisipkan kartu Laporan Portofolio (modal, nilai terkini, untung atau rugi per Kepemilikan dan total) dari valuasi terakhir di view `v_kepemilikan`. Panel **Kepemilikan** tampil di `/chat`.

Diputuskan saat menyusun plan Tahap 4:

- **System prompt v4** dipakai sesi baru. `TOOLS[4]` berisi tool v3 yang sama persis (objek yang sama) ditambah `mau_investasi { jenis_produk? }` dan `minta_laporan {}`. Teks v1 sampai v3 dan JSON tool v3 dikunci dengan test hash. Larangan "jangan menawarkan produk investasi" diganti aturan bahwa Produk hanya boleh disebut dari kartu Penawaran, kartu Pembelian Demo, dan hasil tool.
- **Fitur investasi hanya di sesi v4.** Penawaran tanpa diminta tidak pernah disisipkan ke sesi v1 sampai v3, dan tidak memakai kuota mingguan, karena system prompt lamanya melarang menawarkan produk dan tidak tahu kartu baru.
- **Penyimpanan kartu:** kartu Pembelian Demo dari `mau_investasi` dan kartu Laporan Portofolio dibawa baris `tool` (`card = { jenis: 'pembelian', action_id }` dan `{ jenis: 'laporan', data }`). Kartu Penawaran dan kartu Pembelian Demo dari tombol Tertarik disimpan sebagai baris `kartu` (`{ jenis: 'penawaran', offer_id }` dan `{ jenis: 'pembelian', action_id }`). Semua teks kartu dibekukan saat disisipkan (`lib/pembelian.js`, `lib/portofolio.js`).
- **Momen 4 disisipkan sebelum putaran kedua model**, sebagai pesan `system` setelah baris `tool`. Urutan "assistant `tool_calls` lalu `tool`" tetap utuh, dan agent langsung bisa mengenalkan Produknya.
- **Produk paling aman** = risiko terendah, lalu minimal pembelian terendah, lalu urutan katalog. Untuk katalog ini hasilnya Reksadana Pasar Uang Nusa.
- **Isi Produk disalin ke `pending_actions.data`** (nama, Institusi, jenis, risiko, minimal, imbal hasil, disclaimer, nominal saran dan dasarnya), supaya kartu dan pembaruan tetap sama walau katalog berubah.
- **Nominal yang diedit** dibulatkan ke bawah ke kelipatan Rp 1.000, minimal sebesar minimal pembelian, dan paling banyak Saldo Bebas ditambah Kantong Investasi.
- **`beli_produk_demo` mengecek ulang** filter Profil Risiko dan minimal pembelian di database, sehingga Produk di atas profil tidak bisa dibeli walau profil berubah setelah kartu muncul. Aksi seperti itu dibatalkan dengan sebab "melebihi Profil Risiko".
- **Transaksi Pembelian Demo** memakai `kanal = 'Pembelian Demo'` dan `pihak = 'Nama Produk (Institusi)'`. Pengeluaran Bulanan otomatis tidak menghitung Transaksi kategori `investasi`.
- **"Belum disarankan"** tidak mencatat `product_offers` dan tidak membuat Aksi Tertunda. Jika itu terjadi saat tombol Tertarik ditekan, status Penawaran tetap menjadi `diklik` dan server menambah baris `pembaruan` berisi alasannya.
- **Penuhi Dana Darurat:** jika Saldo Bebas tidak cukup untuk memenuhi target, tidak ada dana yang dipindah dan Nasabah diberi tahu kekurangannya. Penawaran Momen 3 dibuat saat tombol ditekan (kuota terpakai saat itu), `product_offers.session_id` diisi saat notifikasi dibuka, dan membuka notifikasi yang sama mengembalikan sesi yang sama. Jika gerbang penawaran tidak lolos, dana tetap dipindah tanpa notifikasi. Jika Dana Darurat sudah penuh sebelum tombol ditekan (tidak ada yang dipindah), tidak ada penawaran maupun notifikasi. Penawaran yang kartunya atau notifikasinya gagal disimpan dihapus lagi supaya tidak memakai kuota.
- **`pindah_kantong(p_user, p_jenis, p_nominal)`** memindahkan dana antara Saldo Bebas dan satu Kantong non-Goal: positif ke Kantong, negatif kembali ke Saldo Bebas.
- **Konfirmasi:** kata "beli", "belikan", dan "beliin" dianggap setuju. Tool `mau_investasi` tidak menerima nominal. Jika Nasabah menyebut nominal lain lewat ucapan, aksi lama batal (pesan berisi angka), model memanggil `mau_investasi` lagi, lalu Nasabah mengubah angka di kartu yang baru.
- **Valuasi** memakai FNV-1a 32-bit dan mulberry32 dengan seed `"<holding_id>:<bulan_ke>"`, dibulatkan ke rupiah. `simulasi_valuasi` menolak bulan yang tidak tepat satu bulan setelah valuasi terakhir, sehingga klik ganda tidak membuat valuasi ganda. Persen di laporan ditulis dari basis poin (misalnya `+1,23%`). Jika belum ada Kepemilikan, `minta_laporan` tidak membuat kartu.
- **Perbaikan build:** merge `main` (`f2198f4`) membuat `app/chat/page.jsx` gagal di-build (sisa fitur lampiran gambar yang masih menyusun prompt di browser). Halaman dikembalikan ke versi Tahap 3 sebagai task pertama Tahap 4.
- Label sesi yang dimulai agent di pemilih sesi menjadi "Dari agent", karena kini bukan hanya Gajian.

Diperbaiki setelah review Tahap 4:

- **Pembelian Demo memakai Kantong Investasi dulu** (keputusan pemilik produk). Sebelumnya bagian Investasi dari Rencana yang diterapkan tetap diam di Kantong Investasi, karena `beli_produk_demo` hanya memeriksa Saldo Bebas. Kini, di fungsi atomik yang sama dan setelah rekening dikunci, `beli_produk_demo` membaca isi Kantong Investasi; jika lebih dari 0, fungsi itu menulis `pocket_movements` negatif sebesar `least(nominal, isi Kantong)` (`sumber = 'manual'`, `transaction_id` = Transaksi pembelian), sehingga dana kembali ke Saldo Bebas. Lalu `ingest_transaksi` memeriksa Saldo Bebas untuk seluruh nominal seperti sebelumnya. Hasilnya, Kantong Investasi habis lebih dulu dan Saldo Bebas menutup sisanya; jika keduanya tidak cukup, semuanya dibatalkan (`SALDO_BEBAS_KURANG`). Nominal saran dan batas nominal yang diedit ikut menghitung Kantong Investasi (lihat **Nominal saran** dan **Nominal yang diedit** di atas). Kartu Pembelian Demo menyebut perkiraan sumber dana nominal saran ("Dana diambil dari Kantong Investasi Rp X dan Saldo Bebas Rp Y", dihitung `sumberDana` di `lib/investasi.js`), dan pesan `pembaruan` setelah pembelian menyebut sumber sebenarnya (dibaca dari `pocket_movements.transaction_id`) beserta isi Kantong Investasi sekarang. Teks kartu yang sudah tersimpan tidak diubah.

- **Baris penyela tool call:** aksi kartu yang berjalan bersamaan dengan giliran chat (Tertarik, ubah nominal, Batal, Terapkan, Catat) bisa menyimpan baris `kartu` atau `pembaruan` di antara assistant `tool_calls` dan baris `tool`-nya. `rapikanUrutanTool` di `lib/prompt.js` memindahkan baris itu ke setelah hasil tool terakhir yang cocok (dicocokkan lewat id panggilan), urutan relatifnya tetap. Fungsi ini murni dan berlaku untuk semua versi; riwayat yang sudah rapi tidak berubah. Tombol Tertarik ditolak (409) selama giliran chat sesi itu masih berjalan (penanda balasan kosong atau tool call yang hasilnya belum lengkap, paling lama 90 detik), supaya tidak membatalkan aksi yang baru dibuat `mau_investasi`.
- **Momen 3 dicek ulang saat notifikasi dibuka:** profil dimuat lagi. Jika `tawaran_proaktif = false`, atau tidak ada Produk yang sesuai Profil Risiko, sesi dibuka tanpa kartu Penawaran dan berisi baris `pembaruan` bahwa Dana Darurat sudah penuh. Jika Produk lama sudah melebihi profil, Produk dipilih ulang dengan `pilihProduk` dan `product_offers.product_id` diganti. Membuka notifikasi yang sama tetap mengembalikan sesi yang sama.
- **Nominal yang belum disimpan:** jika angka di kartu Pembelian Demo berbeda dari nominal tersimpan, kartu menampilkan "Simpan nominal dulu, lalu tekan Beli atau jawab "ya"" dan menyimpannya otomatis saat kolom ditinggalkan (PATCH yang sama). Selama masih ada nominal yang belum disimpan, chat menolak mengirim pesan dengan toast "Simpan nominal di kartu dulu", sehingga "ya" tidak pernah membeli nominal lama.

## 8. Skema database (Supabase / Postgres)

Semua nominal bertipe `bigint` dalam rupiah. Semua tabel milik Nasabah memiliki `user_id uuid references auth.users` dan policy RLS `select using (user_id = auth.uid())`.

| Tabel | Kolom utama | Catatan |
|---|---|---|
| `profiles` | `user_id` PK, `nama_panggilan`, `pekerjaan`, `tanggal_gajian`, `pengeluaran_bulanan_koreksi` (boleh kosong), `profil_risiko` (enum `konservatif`/`moderat`/`agresif`, boleh kosong), `tawaran_proaktif` bool default true, `onboarding_selesai_at` | Nasabah boleh meng-update profilnya sendiri |
| `accounts` | `id`, `user_id`, `nomor_akhir` | MVP: satu per Nasabah |
| `transactions` | `id`, `account_id`, `user_id`, `arah` (`masuk`/`keluar`), `nominal`, `kategori` (`payroll`, `saldo_awal`, `tagihan`, `qris`, `transfer`, `investasi`, …), `kategori_belanja` (`makan`/`jajan`/`belanja`/`transportasi`/`tagihan`/`hiburan`/`lainnya`, boleh kosong; diisi untuk Transaksi keluar yang dihitung sebagai belanja), `pihak`, `kanal` (termasuk `Catatan` untuk Catatan Pengeluaran), `status`, `waktu` | Buku besar Saldo Total |
| `goals` | `id`, `user_id`, `nama`, `target`, `tenggat` (boleh kosong), `is_dana_darurat`, `kelipatan_target` (khusus Dana Darurat) | Dana Darurat tidak bisa dihapus |
| `pockets` | `id`, `user_id`, `jenis` (`dana_darurat`/`goal`/`investasi`/`sosial`), `goal_id` (boleh kosong) | Satu Kantong per Goal |
| `pocket_movements` | `id`, `pocket_id`, `user_id`, `nominal` (± ), `sumber` (`rencana`/`manual`), `plan_id` (boleh kosong), `transaction_id` (boleh kosong; diisi saat Pembelian Demo memotong Kantong Investasi), `waktu` | Buku besar Kantong |
| `allocation_rules` | `user_id` PK, `persen_dana_darurat`, `persen_sosial`, `persen_investasi` | |
| `allocation_plans` | `id`, `user_id`, `transaction_id` UNIQUE, `status` (`diusulkan`/`diterapkan`/`diabaikan`), `rincian` jsonb, `kedaluwarsa_at` | Satu Rencana per Gaji |
| `institutions` | `id`, `nama`, `jenis` | Dibaca publik |
| `products` | `id`, `institution_id`, `nama`, `jenis` (`deposito`/`reksadana_pu`/`reksadana_pt`/`reksadana_saham`/`reksadana_properti`/`saham`/`crypto`), `risiko` 1–5, `minimal_nominal`, `imbal_hasil_indikatif`, `disclaimer` | Dibaca publik |
| `product_offers` | `id`, `user_id`, `product_id`, `session_id` (boleh kosong sampai notifikasi Momen 3 dibuka), `momen` (`ditanya`/`rencana_investasi`/`dana_darurat_penuh`/`ringkasan_sehat`), `status` (`ditampilkan`/`diklik`/`dibeli`), `created_at` | Batas mingguan dihitung dari tabel ini |
| `pending_actions` | `id`, `user_id`, `session_id`, `jenis` (`catat_pengeluaran`/`beli_produk`), `data` jsonb, `status` (`menunggu`/`dijalankan`/`batal`), `kedaluwarsa_at`, `created_at` | Paling banyak satu `menunggu` per sesi |
| `holdings` | `id`, `user_id`, `product_id`, `offer_id` (boleh kosong), `modal`, `transaction_id`, `created_at` | Kepemilikan; tidak bisa dicairkan di MVP |
| `holding_valuations` | `id`, `holding_id`, `user_id`, `bulan_ke`, `nilai`, `created_at` | Valuasi dummy; nilai terkini = baris terakhir |
| `chat_sessions` | `id`, `user_id`, `snapshot` jsonb, `system_prompt_version`, `dimulai_oleh` (`agent`/`nasabah`), `plan_id` (boleh kosong), `created_at` | |
| `chat_messages` | `id`, `session_id`, `user_id`, `role` (`user`/`assistant`/`lampiran`/`pembaruan`/`kartu`/`tool`), `content`, `card` jsonb (boleh kosong), `tool` jsonb (boleh kosong: nama tool, argumen, id panggilan), `usage` jsonb (boleh kosong), `created_at` | Kartu dari tool (Catatan Pengeluaran, Ringkasan) dibawa baris `tool` di kolom `card`, bukan baris `kartu` terpisah (bagian 7.3) |
| `notifications` | `id`, `user_id`, `jenis` (`gajian`/`dana_darurat_penuh`), `ref_id` (Rencana atau Penawaran), `dibaca_at` | Realtime aktif |

View untuk saldo: `v_saldo_total` (SUM `transactions` berstatus berhasil), `v_saldo_kantong` (SUM `pocket_movements` per Kantong), dan `v_saldo_bebas` (Saldo Total dikurangi SUM semua Kantong).

View tambahan: `v_kepemilikan` (modal dan nilai terkini per Kepemilikan).

**Hak tulis**: browser hanya boleh menulis ke `profiles`, `goals` (selain Dana Darurat), dan `allocation_rules`. Tabel uang, Rencana, Penawaran, Aksi Tertunda, Kepemilikan, sesi, dan pesan hanya ditulis oleh server lewat fungsi berikut:

| Fungsi Postgres | Tugas |
|---|---|
| `ingest_transaksi(...)` | Mencatat Transaksi. Validasi Saldo Bebas untuk arah keluar. Dipakai juga oleh Catatan Pengeluaran dan Panel Demo. |
| `terapkan_rencana(plan_id, rincian)` | Memastikan status `diusulkan`, menulis semua `pocket_movements`, lalu mengubah status. Semuanya atomik. |
| `pindah_kantong(user_id, jenis, nominal)` | Memindahkan dana antara Saldo Bebas dan satu Kantong non-Goal (positif ke Kantong, negatif ke Saldo Bebas), dengan validasi saldo. |
| `jalankan_aksi(action_id)` | Memastikan status `menunggu` dan belum kedaluwarsa, menjalankan aksinya (`ingest_transaksi` atau `beli_produk_demo`), lalu mengubah status menjadi `dijalankan`. Semuanya atomik. |
| `beli_produk_demo(user_id, product_id, nominal, offer_id)` | Mengembalikan isi Kantong Investasi (paling banyak sebesar nominal) ke Saldo Bebas, mencatat Transaksi keluar kategori `investasi`, membuat `holdings` dan valuasi bulan ke-0, lalu mengubah status Penawaran menjadi `dibeli`. |
| `simulasi_valuasi(user_id, nilai[])` | Menambahkan satu baris valuasi per Kepemilikan. Nilainya dihitung oleh `lib/valuasi.js`. |
| `reset_demo(user_id)` | Menghapus semua data Nasabah kecuali akun dan profil, lalu menjalankan ulang seed. |
| `seed_nasabah_baru(user_id)` | Membuat rekening, saldo awal, 3 bulan Transaksi, Dana Darurat, dan aturan default. |

Migrasi disimpan di `supabase/migrations/`. Seed katalog (3 Institusi beserta Produknya, termasuk satu reksadana properti) ada di migrasi `20261128000001_investasi.sql` (bagian 7.4).

## 9. API (Next.js Route Handlers)

| Endpoint | Fungsi |
|---|---|
| `POST /api/chat` | `{ session_id, message }`: menyusun prompt (bagian 7), memanggil Netra dengan stream, menyimpan pesan dan `usage` |
| `POST /api/sessions` | Membuat sesi baru yang dimulai Nasabah, dengan snapshot dibekukan saat itu |
| `GET /api/sessions/:id` | Mengambil riwayat sesi untuk dilanjutkan |
| `POST /api/demo/gaji` | Mensimulasikan Gaji masuk lewat jalur ingest yang sama |
| `POST /api/notifications/:id/open` | Membuat sesi baru yang dimulai agent untuk Notifikasi Gajian |
| `POST /api/plans/:id/apply` · `/ignore` | Menerapkan Rencana (body `{ ubah }` dari kartu, dihitung ulang server dengan `lib/alokasi.js`) atau mengabaikannya |
| `POST /api/offers/:id/click` | Mengubah status Penawaran menjadi `diklik` |
| `PATCH /api/actions/:id` | Mengubah nominal Aksi Tertunda Pembelian Demo dari kartu (divalidasi minimal pembelian dan Saldo Bebas). Baru dibuat di Tahap 4, karena kartu Catatan Pengeluaran di Tahap 3 tidak bisa diedit. |
| `POST /api/actions/:id/confirm` · `/cancel` | Menjalankan atau membatalkan Aksi Tertunda dari tombol kartu. Konfirmasi lewat ucapan "ya" ditangani `/api/chat`. |
| `POST /api/demo/belanja` · `/boros` · `/valuasi` · `/dana-darurat-penuh` · `/reset` | Tombol Panel Demo, semuanya lewat jalur yang sama dengan kejadian sungguhan |

API key Netra dipindah ke env server `NETRA_API_KEY`. Header `x-api-key` dari browser dihapus. Halaman **Pengaturan AI** tidak lagi bisa dibuka oleh Nasabah (dipindah ke halaman admin atau disembunyikan). Model dan parameter diatur lewat env atau konstanta server.

Env baru: `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY` (khusus server), `NETRA_API_KEY`, dan `NETRA_MODEL` (opsional).

## 10. Halaman

- `/` (landing): tetap publik.
- `/login`, `/register`: halaman baru.
- `/onboarding`: wizard 5 langkah (bagian 5.1).
- `/chat`: wajib login. Berisi daftar Sesi Percakapan, panel Saldo Total, Saldo Bebas, dan Kantong, panel Transaksi dari DB, panel Kepemilikan, lonceng Notifikasi, laci **Panel Demo** (bagian 5.8), serta kartu Rencana, Catatan Pengeluaran, Ringkasan, Penawaran, Pembelian Demo, dan Laporan Portofolio di dalam chat.
- Pengaturan: profil, Pengeluaran Bulanan, Profil Risiko, persentase Aturan Alokasi, Goal, dan sakelar "tawarkan produk".

## 11. Tahapan

Setiap tahap menjadi satu PR yang bisa didemokan.

**Tahap 1: Fondasi**
- Setup Supabase cloud, migrasi, RLS, dan `seed_nasabah_baru`.
- Register, login, dan onboarding (Profil Risiko dan Goal boleh dilewati; kuesioner Profil Risiko boleh berupa placeholder hingga Tahap 3).
- Sesi Percakapan di DB, `/api/chat` menyusun prompt di server (bagian 7), pencatatan `usage`, dan API key dipindah ke env.
- **Langkah pertama:** verifikasi apakah Netra mengembalikan jumlah token cache (hasil: ya, `prompt_tokens_details.cached_tokens`).
- Selesai jika: dua Nasabah berbeda tidak bisa saling melihat data; sesi yang dilanjutkan setelah login ulang memiliki prefix identik dan `usage` tercatat; panel saldo dan Transaksi membaca dari DB.

**Tahap 2: Alokasi**
- Goal, Kantong, `lib/alokasi.js` beserta unit test (vitest), `ingest_transaksi`, Notifikasi Gajian via Realtime, sesi yang dimulai agent, kartu Rencana yang bisa diedit, `terapkan_rencana`, dan kedaluwarsa 7 hari.
- Panel Demo versi awal: **Gaji masuk** dan **Reset data demo**.
- **Langkah pertama:** verifikasi tool calling lewat Netra (`scripts/cek-tools-netra.mjs`), baik non-stream maupun stream, dan pastikan cache tetap kena dengan definisi tool di prompt. Hasilnya menentukan jalur Tahap 3 ([ADR 0006](../adr/0006-tool-calling-hanya-untuk-mengenali-niat.md)).
- Selesai jika: mensimulasikan Gaji memunculkan notifikasi; notifikasi membuka sesi berisi kartu; setelah Rencana diterapkan, Kantong dan Saldo Bebas berubah dengan benar; semua kasus tepi di bagian 6 lulus test; Reset mengembalikan saldo ke Rp 24.380.500; hasil verifikasi tool calling tercatat di bagian 4a.

**Tahap 3: Catatan Pengeluaran dan Ringkasan Bulanan**
- Kolom `kategori_belanja` (termasuk pemetaan Transaksi seed), `lib/nominal.js`, tool `catat_pengeluaran` dan `minta_ringkasan`, `pending_actions` beserta `jalankan_aksi`, konfirmasi lewat tombol dan ucapan "ya" (chat, suara, telepon), kartu Catatan Pengeluaran dan Ringkasan, `lib/ringkasan.js`, serta tombol Panel Demo **Belanja acak** dan **Skenario boros**.
- Selesai jika: "tadi beli bakso 25 ribu" menghasilkan kartu dan, setelah "ya", Saldo Total berkurang Rp 25.000; nominal yang tidak disebut Nasabah tidak pernah menjadi Aksi Tertunda; Skenario boros mengubah Status Belanja menjadi Boros; semua kasus tepi `lib/nominal.js` dan `lib/ringkasan.js` lulus test.

**Tahap 4: Penawaran, Pembelian Demo, dan Laporan Portofolio**
- Seed 3 Institusi (Bank Nusa, Nusa Sekuritas, Nusa Kripto) beserta Produknya (termasuk satu reksadana properti), kuesioner Profil Risiko, filter risiko, Momen Penawaran (termasuk ringkasan sehat) beserta batas mingguan dan sakelar, kartu Penawaran, tool `mau_investasi` dan `minta_laporan`, `lib/investasi.js`, `beli_produk_demo`, `holdings`, `lib/valuasi.js`, kartu Laporan Portofolio, panel Kepemilikan, serta tombol Panel Demo **Simulasikan 1 bulan hasil investasi** dan **Penuhi Dana Darurat**.
- Selesai jika: Produk berisiko tinggi tidak pernah muncul untuk Nasabah konservatif atau yang belum mengisi profil; penawaran tanpa diminta tidak muncul lebih dari 1 kali per minggu; Pembelian Demo tidak pernah terjadi tanpa konfirmasi; nominal saran sesuai rumus 5.7; laporan menampilkan untung atau rugi yang sama dengan valuasi terakhir.

## 12. Hal terbuka dan risiko

- **Isi kuesioner Profil Risiko** sudah disusun dan disetujui (bagian 7.4), jadi tidak lagi terbuka.
- **Tool calling lewat Netra** sudah terverifikasi (bagian 4a). Model tetap bisa gagal mengenali niat investasi dari kalimat yang tidak biasa; pengamannya adalah kartu dan konfirmasi, bukan teks model.
- **Target Dana Darurat besar untuk data demo.** Target 6× Pengeluaran Bulanan sekitar Rp 54 juta, sedangkan Saldo Bebas seed sekitar Rp 24 juta. Momen Penawaran 3 baru bisa didemokan setelah beberapa kali Gaji masuk, dan setelah Dana Darurat penuh, nominal saran sering "belum disarankan" karena Saldo Bebas tinggal sedikit.
- **Batas mingguan tidak dikunci di database.** Dua Momen Penawaran yang terjadi bersamaan bisa sama-sama lolos. Ini diterima untuk demo.
- **Salah dengar dari suara** bisa menghasilkan nominal yang keliru. Pengamannya adalah konfirmasi lewat Aksi Tertunda, dan agent selalu mengulang nominalnya.
- **Regulasi:** ini demo dengan Institusi fiktif. Sebelum dipakai sungguhan, Penawaran Produk, saran nominal investasi, dan Pembelian wajib ditinjau dari sisi aturan OJK tentang pemasaran produk investasi dan UU PDP.
- **Pilihan Supabase cloud untuk development:** project dan key harus dibuat sendiri oleh pemilik repo.
