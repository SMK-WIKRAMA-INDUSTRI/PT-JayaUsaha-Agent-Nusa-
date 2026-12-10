# Nominal Struk berasal dari foto dan sah setelah Nasabah meninjau kartunya

Status: diterima, 10 Des 2026. Melengkapi [ADR 0006](0006-tool-calling-hanya-untuk-mengenali-niat.md) dan [ADR 0007](0007-uang-berubah-hanya-setelah-konfirmasi.md).

Nasabah ingin mencatat belanja dengan memotret struk. ADR 0006 hanya menerima nominal yang disebut sendiri oleh Nasabah, padahal nominal struk tertulis di foto, bukan di ucapan. Model chat (DeepSeek via Netra) juga tidak bisa membaca gambar.

Keputusannya:
- Foto dibaca oleh Gemini dari server (`lib/server/gemini.js`) dengan output JSON berskema. Model hanya membaca, dan hasilnya tidak pernah menulis ke database.
- Pengelompokan per Kategori Belanja dan pembagian diskon/pajak dihitung oleh kode (`lib/struk.js`, largest remainder), sehingga jumlah rincian selalu sama dengan total struk (sejalan dengan ADR 0002).
- Nominal dari foto baru sah setelah Nasabah melihat Kartu Struk, boleh mengoreksi kategori dan nominal, lalu menekan Catat atau menjawab "ya" (ADR 0007). Peninjauan ini menggantikan syarat "nominal disebut Nasabah" khusus untuk Struk.
- Satu Struk menjadi satu Transaksi keluar per kategori, ditulis atomik oleh `jalankan_aksi`.
- Foto tidak disimpan.

Alternatif yang ditolak:
- OCR di browser (Tesseract.js) ditolak karena akurasinya rendah untuk struk thermal yang buram.
- Mengirim hasil baca ke agent chat untuk dicatat lewat tool ditolak karena melanggar ADR 0006, dan karena satu sesi hanya boleh punya satu Aksi Tertunda.
- Satu Transaksi per barang ditolak karena riwayatnya ramai dan diskon sulit dibagi.
