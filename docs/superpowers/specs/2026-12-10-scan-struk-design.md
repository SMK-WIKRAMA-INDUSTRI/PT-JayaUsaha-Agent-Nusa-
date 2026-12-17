# Scan Struk: desain

Tanggal: 10 Des 2026. Status: disetujui untuk ditulis menjadi rencana implementasi.

## Tujuan

Nasabah memotret atau mengunggah foto struk belanja di chat. Isi struk dibaca otomatis, dipecah per Kategori Belanja, lalu, setelah Nasabah meninjau dan menekan Catat, dicatat sebagai Transaksi keluar. Transaksi ini ikut masuk ke Ringkasan Bulanan dan Status Belanja.

Di luar cakupan:
- Foto struk tidak disimpan.
- Satu Transaksi per barang tidak dibuat.
- Halaman scan terpisah dari chat tidak dibuat.
- OCR di browser tidak dipakai.

## Istilah baru (CONTEXT.md)

**Struk**: foto bukti belanja yang diunggah Nasabah di chat. Isinya dibaca oleh model vision, lalu dicatat sebagai satu Transaksi keluar per Kategori Belanja setelah Nasabah mengonfirmasi. Nominalnya berasal dari foto, bukan dari ucapan Nasabah.
_Avoid_: nota, receipt, bon

## Keputusan

| Hal | Keputusan |
| --- | --- |
| Pembaca foto | Gemini (`generateContent` + `inline_data` + `responseSchema`) dari server. Model DeepSeek via Netra tetap untuk chat. |
| Pencatatan | Satu Transaksi keluar per Kategori Belanja. Diskon dan pajak dibagi proporsional. |
| Titik masuk | Tombol kamera di samping kolom pesan chat. |
| Foto | Tidak disimpan. Foto hanya ada di memori request. |
| Alur data | Endpoint khusus membuat Aksi Tertunda dan menyisipkan Kartu Struk. Agent DeepSeek tidak mencatat struk lewat tool. |

## Alur

1. **Browser** (`app/chat/page.jsx`): tombol kamera membuka `<input type="file" accept="image/*">` (tanpa `capture`, supaya di HP Nasabah bisa memilih kamera atau galeri). Foto diperkecil lewat canvas (sisi terpanjang paling banyak 1600 px, JPEG kualitas 0,85). Jika masih lebih dari 3 MB, kualitasnya diturunkan. Foto lalu dikirim sebagai JSON `{ mime, data }` (base64) ke `POST /api/sessions/[id]/struk`. Selama proses, tombol nonaktif dan muncul status "Membaca struk…".
2. **Route** (`app/api/sessions/[id]/struk/route.js`):
   - Memeriksa login dan kepemilikan sesi. Mime harus `image/jpeg`, `image/png`, atau `image/webp`, dengan ukuran data paling banyak 4 MB.
   - Jika `GEMINI_API_KEY` kosong, route mengembalikan 503 "Fitur scan struk belum aktif."
   - Memanggil `bacaStruk()` (`lib/server/gemini.js`), lalu `susunStruk()` (`lib/struk.js`).
   - Jika hasilnya tidak valid, route mengembalikan 422 dengan pesan untuk Nasabah, dan tidak ada kartu yang dibuat.
   - Jika valid: aksi yang sedang menunggu di sesi itu dibatalkan dengan sebab `diganti` (aturan satu aksi menunggu per sesi). Lalu dibuat `pending_actions` jenis `catat_struk`, dan disisipkan baris `kartu` dengan `card = { jenis: 'struk', action_id }` serta `content = renderKartuStruk(data)`, supaya agent tahu isi kartunya.
   - Mengembalikan `{ action_id }`. Browser lalu memuat ulang sesi (`refreshSession`) sehingga kartu tampil.
3. **Kartu Struk** (`app/chat/StrukCard.jsx`) menampilkan toko, tanggal struk, satu baris per kategori (label kategori, daftar nama barang yang dipendekkan, nominal), dan total.
   - Selama aksi menunggu, Nasabah bisa mengganti kategori setiap baris lewat dropdown. Baris dengan kategori yang sama otomatis digabung.
   - Nasabah juga bisa mengoreksi nominal setiap baris. Perubahan disimpan lewat `PATCH /api/actions/[id]` dengan body `{ rincian }`.
   - Tombol Catat dan Batal, atau jawaban "ya" atau "batal" di chat, memakai jalur yang sudah ada (`confirmAction`, `cancelAction`, `putuskanDariJawaban`).
4. **Konfirmasi**: `jalankan_aksi` membuat Transaksi keluar untuk setiap rincian. Isinya `kategori = 'catatan'`, `kanal = 'Struk'`, `pihak = toko`, `kategori_belanja` dari rincian, dan `catatan` dari rincian (`'Struk <tanggal>: <barang, ...>'`, paling banyak 200 karakter, dihitung `lib/struk.js`). Setelah itu ditambahkan baris pembaruan "Struk dicatat …, Saldo Bebas sekarang …".

## Membaca foto (`lib/server/gemini.js`)

- Endpoint `POST https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_MODEL}:generateContent`, dengan header `x-goog-api-key`.
- Isi env: `GEMINI_API_KEY` (wajib), `GEMINI_MODEL` (default `gemini-3.5-flash-lite`), `GEMINI_FALLBACK_MODELS` (default `gemini-3.1-flash-lite,gemini-flash-lite-latest`), dan `GEMINI_THINKING_LEVEL` (default `minimal`).
- Model dicoba berurutan: jika satu model menjawab 503/429, error lain, jawaban rusak, atau melewati 20 detik, model berikutnya dicoba, dengan batas total 50 detik (route `maxDuration` 60). 401/403 langsung berhenti. Jika yang terakhir gagal karena sibuk atau lambat, Nasabah melihat 503 "Pembaca struk sedang sibuk. Coba lagi sebentar lagi.", selain itu 502.
- Catatan uji (17 Des 2026): `gemini-3.5-flash` dan `gemini-3.6-flash` butuh 19–30 detik dan kadang 503 ("high demand"); model Flash-Lite membaca struk Alfamart asli dalam 2–6 detik dengan total benar.
- `contents[0].parts` berisi `inline_data { mime_type, data }` dan teks instruksi. Instruksinya meminta model membaca struk belanja Indonesia, menulis harga dalam rupiah bulat tanpa titik, memakai harga setelah jumlah barang dikalikan, memilih kategori dari daftar tetap, dan mengisi `adalah_struk = false` jika foto bukan struk.
- `generationConfig`: `responseMimeType: 'application/json'`, `temperature: 0`, `thinkingConfig.thinkingLevel` (jika diisi), dan `responseSchema`:
  ```
  { adalah_struk: BOOLEAN, toko: STRING, tanggal: STRING (YYYY-MM-DD atau kosong),
    barang: ARRAY of { nama: STRING, harga: INTEGER, kategori: STRING enum 7 Kategori Belanja },
    diskon: INTEGER, pajak: INTEGER, total: INTEGER }
  required: adalah_struk, barang, total
  ```
- Batas waktu tiap percobaan lewat `AbortSignal.timeout`. Key tidak pernah dikirim ke browser.

## Menyusun data (`lib/struk.js`, fungsi murni)

`susunStruk(hasil)` mengembalikan `{ ok: true, data }` atau `{ ok: false, pesan }`.

Validasinya:
- Jika `adalah_struk` false atau `barang` kosong, hasilnya "Foto ini sepertinya bukan struk belanja."
- Barang dengan nama kosong atau harga bukan bilangan bulat positif dibuang. Jika tidak ada barang yang tersisa, hasilnya "Struk tidak terbaca jelas. Coba foto ulang dengan cahaya cukup."
- `total` harus bilangan bulat, lebih dari 0, dan paling banyak 100.000.000. Jika tidak, hasilnya "Total struk tidak terbaca."
- Kategori di luar daftar menjadi `lainnya`. Nama toko dipotong 60 karakter. Jika kosong, dipakai "Struk belanja". Nama barang dipotong 40 karakter.
- Tanggal hanya diterima dengan format `YYYY-MM-DD` yang valid. Jika tidak, nilainya null.

Pembagian per kategori:
- Subtotal per kategori adalah jumlah harga barangnya.
- Nominal per kategori dihitung dengan `total × subtotal_kategori / jumlah_subtotal`, lalu dibulatkan ke bawah. Sisa rupiahnya dibagikan ke kategori dengan pecahan terbesar (largest remainder). Hasilnya, jumlah semua rincian selalu sama dengan `total`, apa pun selisih yang disebabkan oleh diskon, pajak, atau pembacaan yang meleset.
- Kategori dengan nominal 0 dibuang. Urutan rincian mengikuti urutan `KATEGORI_BELANJA`.

Bentuk `data` yang disimpan di `pending_actions.data`:
```
{ toko, tanggal, total, rincian: [{ kategori, nominal, barang: [nama, ...], catatan }] }
```

`periksaRincian(data, rincianBaru)` dipakai saat Nasabah mengedit kartu. Kategori harus valid, nominal harus bilangan bulat lebih dari 0, dan jumlah barang mengikuti baris asal. Kategori yang sama digabung, dan `total` dihitung ulang dari jumlah rincian. Batasnya tetap 100.000.000.

Fungsi teks yang dipakai `lib/server/aksi.js`: `judulStruk`, `renderKartuStruk`, `renderStrukDicatat`, `renderStrukBatal`, dan `renderRincianDiubah`.

## Database (migrasi `supabase/migrations/20261210000001_struk.sql`)

- Constraint `pending_actions.jenis` ditambah `catat_struk`.
- `jalankan_aksi` dibuat ulang dengan cabang `catat_struk`. Cabang ini mengecek `saldo_bebas_nasabah(p_user) >= total` sekali di awal (`SALDO_BEBAS_KURANG`), lalu memanggil `ingest_transaksi` untuk setiap elemen `data->'rincian'`. Semua langkah berjalan di satu transaksi database, jadi kalau satu langkah gagal, semuanya batal. `transaction_id` diisi dengan Transaksi pertama. Cabang `catat_pengeluaran` dan `beli_produk` tidak berubah. Isi fungsi saat ini disalin dari migrasi terakhir yang mendefinisikannya.

## Pengaman (ADR 0008)

ADR 0006 mensyaratkan nominal disebut sendiri oleh Nasabah. Untuk Struk, nominal berasal dari foto yang diunggah Nasabah, dan baru sah setelah Nasabah meninjau Kartu Struk lalu menekan Catat atau menjawab "ya" (ADR 0007). Angka pembagian dihitung oleh kode, bukan oleh model (sejalan dengan ADR 0002). Model vision hanya membaca. Hasilnya tidak pernah menulis ke database secara langsung.

## Error yang tampil ke Nasabah

| Kondisi | Status | Pesan |
| --- | --- | --- |
| Belum login | 401 | Silakan masuk dulu. |
| Bukan gambar / terlalu besar | 400 | Pilih foto JPG, PNG, atau WEBP di bawah 4 MB. |
| Key belum diisi | 503 | Fitur scan struk belum aktif. |
| Semua model Gemini sibuk / lambat | 503 | Pembaca struk sedang sibuk. Coba lagi sebentar lagi. |
| Gemini gagal / timeout | 502 | Struk gagal dibaca. Coba lagi. |
| Bukan struk / tidak terbaca | 422 | pesan dari `susunStruk` |

Pesan error tampil sebagai toast di chat, tanpa kode status (mengikuti perbaikan sebelumnya).

## Dokumentasi

- `CONTEXT.md`: istilah Struk ditambahkan.
- `docs/adr/0008-nominal-struk-dari-foto.md`.
- `.env.example` dan dokumentasi deploy: `GEMINI_API_KEY` dan `GEMINI_MODEL`.

## Pengujian

- `tests/struk.test.js`:
  - pengelompokan per kategori, dan jumlah rincian sama dengan total saat ada diskon, pajak, atau selisih;
  - largest remainder;
  - kategori tidak dikenal menjadi `lainnya`;
  - penolakan bukan struk, barang kosong, total tidak valid atau di atas batas;
  - tanggal tidak valid menjadi null;
  - `periksaRincian` menggabungkan kategori sama dan menolak nominal tidak valid;
  - teks kartu.
- `tests/aksi.test.js`: teks untuk jenis `catat_struk`.
- Manual: unggah foto struk contoh di chat lokal, lalu cek kartu, ganti kategori, tekan Catat, dan cek Transaksi serta Saldo Bebas. Uji juga foto bukan struk.
