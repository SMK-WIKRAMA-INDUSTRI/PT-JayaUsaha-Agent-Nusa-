# Dokumentasi Agent Nusa (Fumadocs)

Situs dokumentasi resmi untuk **Agent Nusa (Bank Nusa)** yang dibangun menggunakan **Next.js 16** dan **Fumadocs v16**.

## Menjalankan Secara Lokal

Server pengembangan berjalan di port **`3001`** agar tidak bentrok dengan aplikasi utama di port `3000`:

```bash
npm install
npm run dev
```

Buka [http://localhost:3001/docs](http://localhost:3001/docs).

## Struktur Konten

Seluruh dokumen berbahasa Indonesia berada di folder `content/docs/`:

- `index.mdx` & `istilah.mdx` — Pengenalan & Glosarium Istilah Resmi
- `cara-kerja/` — Arsitektur, alur pengguna, alur percakapan, dan logika keuangan dengan flowchart Mermaid (`<Mermaid chart={...} />`)
- `panduan-fitur/` — Panduan pengguna lengkap (Landing, Chatbot, Alokasi Gaji, Pengeluaran, Investasi, Panel Demo)
- `developer/` — Panduan instalasi, struktur & penyusunan prompt, skema database & RLS, referensi API, dan deploy Vercel
- `adr/` — 7 Architecture Decision Records (ADR 0001–0007)

## Environment Variables (Opsional)

- `NEXT_PUBLIC_APP_URL` — Alamat aplikasi utama Agent Nusa untuk tautan **Kembali ke Website** dan **Coba Chatbot** di header dokumentasi (default: `https://agent-nusa.vercel.app` pada build produksi, `http://localhost:3000` saat `npm run dev`).
