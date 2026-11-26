# Tahap 4 (Penawaran, Pembelian Demo, dan Laporan Portofolio) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Nasabah mengisi kuesioner Profil Risiko, lalu agent menawarkan Produk dari katalog Institusi hanya pada Momen Penawaran (ditanya sendiri, Rencana dengan pos Investasi diterapkan, Dana Darurat penuh, atau ringkasan sehat). Pembelian Demo berjalan setelah Nasabah mengonfirmasi nominal saran hasil hitungan kode, dan Nasabah bisa meminta Laporan Portofolio dari valuasi dummy. Panel Demo mendapat tombol **Simulasikan 1 bulan hasil investasi** dan **Penuhi Dana Darurat**.

**Architecture:**
- Semua angka dan pilihan Produk berasal dari fungsi murni yang diuji: `lib/profilRisiko.js` (skor kuesioner dan batas risiko), `lib/investasi.js` (filter risiko, pemilihan Produk, nominal saran, batas mingguan), `lib/valuasi.js` (acak yang bisa diulang), dan `lib/portofolio.js` (laporan). Teks kartu dan pembaruan ada di `lib/pembelian.js` dan dibekukan saat disisipkan (ADR 0002, 0003).
- System prompt v4 dan `TOOLS[4]` = tool v3 yang sama persis ditambah `mau_investasi { jenis_produk? }` dan `minta_laporan {}` (ADR 0006). Teks dan tool v1 sampai v3 tidak berubah satu byte pun (dikunci test hash). Fitur investasi hanya ada di sesi v4.
- Uang hanya berubah lewat Aksi Tertunda jenis `beli_produk` yang dijalankan `jalankan_aksi` → `beli_produk_demo` (atomik) setelah Nasabah menekan Beli atau menjawab "ya" (ADR 0005, 0007). Penawaran tanpa diminta disisipkan server sebagai baris `kartu` (ADR 0004), dengan sakelar `tawaran_proaktif` dan batas 1 per 7 hari.

**Tech Stack:** Next.js 15 App Router (JavaScript), React 19, Supabase (Postgres, Auth, RLS, Realtime) lewat `@supabase/ssr` dan `@supabase/supabase-js`, Netra Runtime (`deepseek/deepseek-v4.1-flash`), vitest.

**Referensi:** `docs/specs/agent-keuangan.md` (bagian 3, 5.1, 5.4, 5.6, 5.7, 5.8, 7, 7.3, **7.4**, 8, 9, 10, 11 Tahap 4, 12), `CONTEXT.md`, ADR 0002, 0003, 0004, 0005, 0006, 0007. Precedent format: `docs/superpowers/plans/2026-11-26-tahap-3-pengeluaran.md`.

**Konvensi repo:**
- Kode dan komentar berbahasa Indonesia, mengikuti gaya file yang ada (2 spasi, kutip tunggal, titik koma). Semua teks untuk Nasabah berbahasa Indonesia.
- Semua nominal dalam rupiah bilangan bulat. Format tampilan memakai `rp()` dan `fmtWaktu()` dari `lib/format.js`. Jangan memakai `toLocaleString`.
- Klien service role (`createAdminClient`) hanya dipakai di route handler, setelah `getUser()` memverifikasi Nasabah. `user.id` selalu berasal dari `getUser()`, tidak pernah dari body.
- Prefix cache (ADR 0003): jangan pernah mengubah teks `SYSTEM_PROMPTS[1..3]`, objek tool v3, atau baris riwayat yang sudah tersimpan. Perubahan di tengah sesi selalu berupa baris baru di akhir (`pembaruan` atau `kartu`). Jangan menyisipkan baris apa pun di antara baris `assistant` yang berisi `tool_calls` dan baris `tool`-nya.
- Commit message dalam bahasa Inggris (conventional commits), **tanpa** baris `Co-Authored-By` atau atribusi Claude apa pun.
- Jangan commit `.env.local` dan jangan menampilkan isinya. Jangan commit folder `.claude/`. Jangan pindah branch (`claude/tahap-4-investasi`).
- Test: `npm test` (vitest). Build: `npm run build`.

---

## Pembagian batch untuk subagent

| Batch | Task | Isi | Syarat |
|---|---|---|---|
| 1 | 1, 2, 3 | Perbaikan build halaman chat, `lib/profilRisiko.js`, `lib/investasi.js` (beserta katalog uji) | - |
| 2 | 4, 5, 6, 7 | `lib/pembelian.js`, `lib/valuasi.js`, `lib/portofolio.js`, penyesuaian kecil lib Tahap 3 | Batch 1 |
| 3 | 8, 9 | System prompt v4 dan tool, migrasi `20261128000001_investasi.sql` | Batch 2 |
| 4 | 10, 11 | Helper server (Aksi Tertunda umum, investasi, penawaran, sapaan), tool baru, dan `/api/chat` (Momen 4) | Batch 3 |
| 5 | 12, 13 | Route: `PATCH /api/actions/:id`, Beli dan Batal, Tertarik, Momen 2, notifikasi Dana Darurat penuh, tombol Panel Demo baru | Batch 4 |
| 6 | 14, 15 | UI: kuesioner (onboarding dan modal Profil & Penawaran), kartu Penawaran, Pembelian Demo, Laporan, panel Kepemilikan, Panel Demo, CSS | Batch 5 |
| 7 | 16, 17 | Dokumentasi (README, cek spec), verifikasi live oleh controller | Batch 6 |

Lib murni dikerjakan lebih dulu dengan TDD. Setiap task diakhiri `npm test` (dan `npm run build` untuk task yang menyentuh `app/`), lalu commit.

---

## Keputusan pelaksanaan Tahap 4

Keputusan Q1 sampai Q8 sudah disetujui pemilik repo. Keputusan tambahan dibuat penulis plan. Semuanya sudah dicatat di spec bagian **7.4** (ikut commit plan ini). Ringkasnya:

1. **Q1 Kuesioner**: 5 pertanyaan, poin 1–3, total 5–8 konservatif, 9–12 moderat, 13–15 agresif (`lib/profilRisiko.js`). Batas risiko: konservatif 2, moderat 3, agresif 5, kosong 1.
2. **Q2**: kuesioner di langkah onboarding (boleh dilewati) dan di modal **Profil & Penawaran** dari header `/chat` (isi ulang kuesioner dan sakelar `tawaran_proaktif`). Browser meng-update baris `profiles` sendiri lewat policy RLS "ubah milik sendiri" yang sudah ada sejak Tahap 1, jadi tidak perlu route server.
3. **Q3 Katalog** diseed di migrasi (bukan `supabase/seed.sql`), sama dengan `KATALOG` di `tests/fixtures.js`.
4. **Q4 Satu Produk per kartu, dipilih kode**: jenis disebut dan lolos filter → Produk jenis itu; jenis melebihi profil → Produk **paling aman** yang boleh (risiko terendah, lalu minimal pembelian terendah, lalu urutan katalog, sehingga hasilnya Reksadana Pasar Uang Nusa) dan hasil tool membawa `catatan_profil`. Tanpa jenis, atau "reksadana" saja: bawaan profil (kosong/konservatif → RDPU, moderat → RD Pendapatan Tetap, agresif → RD Saham). Jenis tidak dikenal = tanpa jenis.
5. **Q5 Alur**: `mau_investasi` mencatat `product_offers` (momen `ditanya`) dan langsung membuat Aksi Tertunda `beli_produk` dengan kartu Pembelian Demo di baris `tool`. Penawaran tanpa diminta berupa baris `kartu` (`card = { jenis: 'penawaran', offer_id }`) dengan tombol **Tertarik**; klik → status `diklik`, Aksi Tertunda, dan baris `kartu` Pembelian Demo (`card = { jenis: 'pembelian', action_id }`) yang teksnya diawali "Nasabah menekan Tertarik…", sehingga model tahu. Jika nominal belum disarankan, klik hanya menambah baris `pembaruan` berisi alasannya.
6. **Edit nominal** (`PATCH /api/actions/:id`): dibulatkan ke bawah ke kelipatan Rp 1.000, minimal = minimal pembelian, maksimal = Saldo Bebas. Baris kartu lama tidak diubah; server menambah baris `pembaruan` "Nasabah mengubah nominal … menjadi …; nominal ini yang berlaku". Isi Produk disalin ke `pending_actions.data` supaya kartu dan pembaruan tetap sama walau katalog berubah.
7. **Q6 Momen**: Momen 2 di `/api/plans/:id/apply` (pos Investasi > 0) menyisipkan kartu Penawaran di akhir sesi Rencana itu. Momen 3: tombol **Penuhi Dana Darurat** memindah Saldo Bebas ke Kantong Dana Darurat lewat `pindah_kantong` sampai target; **jika Saldo Bebas tidak cukup, tidak ada dana yang dipindah** dan Nasabah diberi tahu kekurangannya. Jika penuh dan lolos sakelar serta batas mingguan, `product_offers` dibuat saat itu (kuota terpakai) lalu Notifikasi `dana_darurat_penuh` (`ref_id` = id penawaran). Membuka notifikasi membuat sesi baru dari agent berisi kartu Penawaran dan sapaan (seperti Gajian), idempoten lewat klaim `product_offers.session_id`. Momen 4: jika `minta_ringkasan` menghasilkan Hemat atau Aman, kartu Penawaran disisipkan setelah baris tool dan sebelum putaran kedua, sehingga agent langsung mengenalkannya.
8. **Penawaran tanpa diminta hanya di sesi v4** (`mendukungInvestasi(version)`). Sesi v1 sampai v3 dilewati tanpa memakai kuota, karena system prompt lamanya melarang menawarkan produk dan kartu baru tidak bisa dijelaskan secara konsisten.
9. **Batas mingguan** dihitung dari `product_offers` dengan momen selain `ditanya` (`bolehTawaranProaktif`, 7 × 24 jam). Penawaran yang kartunya atau notifikasinya gagal disimpan dihapus lagi supaya tidak memakai kuota.
10. **Q7 Nominal saran**: ada Rencana diterapkan → `min(pos Investasi Rencana terakhir, Saldo Bebas − 1× Pengeluaran Bulanan)`; belum ada → `20% × (Saldo Bebas − 1× Pengeluaran Bulanan)`; dibulatkan ke bawah ke kelipatan Rp 10.000. Belum disarankan jika Saldo Bebas < minimal (`saldo_bebas_kurang`), Saldo Bebas ≤ 1× Pengeluaran Bulanan (`cadangan_sebulan`), atau hasilnya < minimal (`di_bawah_minimal`). Saat belum disarankan tidak ada `product_offers` maupun Aksi Tertunda.
11. **`beli_produk_demo`** mengecek ulang filter risiko (`PRODUK_DI_ATAS_PROFIL`) dan minimal pembelian di database. Transaksinya `kategori = 'investasi'`, `kanal = 'Pembelian Demo'`, `pihak = 'Nama Produk (Institusi)'`, `kategori_belanja` kosong (bukan belanja). Pengeluaran Bulanan otomatis (`lib/keuangan.js`) kini mengecualikan kategori `investasi`.
12. **Konfirmasi**: kata "beli", "belikan", dan "beliin" ditambahkan sebagai kata setuju di `lib/konfirmasi.js`. Nominal lain lewat ucapan ("iya tapi 200 ribu") tetap membatalkan aksi (pesan berisi angka); system prompt v4 meminta model memanggil lagi `mau_investasi` dan mengarahkan Nasabah mengubah angka di kartu baru. Tool `mau_investasi` sengaja tidak menerima nominal.
13. **Q8 Valuasi**: FNV-1a 32-bit + mulberry32 dengan seed `"<holding_id>:<bulan_ke>"`, nilai dibulatkan ke rupiah. `simulasi_valuasi` menolak bulan yang tidak tepat satu bulan setelah valuasi terakhir (klik ganda).
14. **Laporan Portofolio** disimpan di baris `tool` dengan `card = { jenis: 'laporan', data }` (beku, seperti Ringkasan). Persen ditulis dari basis poin (`+1,23%`). Tanpa Kepemilikan, tool mengembalikan `status: 'kosong'` tanpa kartu.
15. **`pindah_kantong(p_user, p_jenis, p_nominal)`**: positif = Saldo Bebas ke Kantong non-Goal (dibuat jika belum ada), negatif = sebaliknya. Bentuk ini menggantikan tanda tangan `pindah_kantong(dari, ke, nominal)` di spec bagian 8.
16. **Perbaikan build (Task 1)**: merge `main` (`f2198f4`) membuat `app/chat/page.jsx` tidak bisa di-build (deklarasi ganda `text`, `uid`, `aid` dan fungsi yang tidak ada, sisa fitur lampiran gambar yang masih menyusun prompt di browser). Halaman dikembalikan ke versi Tahap 3 (`fb90113`). Route `app/api/transcribe` dan CSS lampiran dibiarkan (tidak dipakai).
17. Label sesi yang dimulai agent di pemilih sesi menjadi "Dari agent · …", karena kini bukan hanya Gajian.

---

## Peta file

| File | Status | Tanggung jawab |
|---|---|---|
| `app/chat/page.jsx` | perbaiki (Task 1), ubah (Task 15) | Dikembalikan ke versi Tahap 3, lalu kartu baru, panel Kepemilikan, modal, tombol Panel Demo baru |
| `lib/profilRisiko.js` | baru | Pertanyaan kuesioner, skor, label, batas risiko |
| `tests/profilRisiko.test.js` | baru | Skor dan batas risiko |
| `lib/investasi.js` | baru | Label jenis dan risiko, filter, `pilihProduk`, `nominalSaran`, `periksaNominalBeli`, `bolehTawaranProaktif` |
| `tests/fixtures.js` | ubah | `KATALOG` (sama dengan seed migrasi) |
| `tests/investasi.test.js` | baru | Filter risiko, pemilihan Produk, nominal saran, batas mingguan |
| `lib/pembelian.js` | baru | Data Aksi Tertunda `beli_produk`, teks kartu Penawaran dan Pembelian Demo, pembaruan |
| `tests/pembelian.test.js` | baru | Teks deterministik |
| `lib/valuasi.js` | baru | Rentang return, acak terulang, valuasi bulan berikutnya |
| `tests/valuasi.test.js` | baru | Reproduksibilitas dan rentang |
| `lib/portofolio.js` | baru | Laporan Portofolio dan teks kartunya |
| `tests/portofolio.test.js` | baru | Hitungan dan teks |
| `lib/keuangan.js`, `lib/konfirmasi.js`, `lib/pengeluaran.js`, `lib/demo.js` | ubah | Kecualikan investasi, kata "beli", sebab "diganti", `isiDanaDarurat` |
| `tests/keuangan.test.js`, `tests/konfirmasi.test.js`, `tests/pengeluaran.test.js`, `tests/demo.test.js` | ubah | Kasus baru |
| `lib/prompt.js` | ubah | System prompt v4, objek tool bernama, `TOOLS[4]`, `mendukungInvestasi` |
| `tests/prompt.test.js` | ubah | Hash v1–v3, v4, render riwayat v4 |
| `supabase/migrations/20261128000001_investasi.sql` | baru | Katalog dan seed, penawaran, Kepemilikan, valuasi, view, fungsi, RLS, grant |
| `lib/server/http.js`, `lib/server/nasabah.js` | ubah | Kode error baru, kolom `kategori` |
| `lib/server/riwayat.js` | baru | `tambahBaris` di akhir sesi |
| `lib/server/aksi.js` | ubah | Aksi Tertunda umum (catat dan beli), `ubahNominalAksi`, `sebabGagal` |
| `lib/server/investasi.js` | baru | Katalog, konteks nominal saran, `siapkanPembelian`, laporan |
| `lib/server/penawaran.js` | baru | Gerbang penawaran tanpa diminta dan kartu Penawaran |
| `lib/server/sapaan.js` | baru | Sapaan agent di sesi yang dimulai agent |
| `lib/server/alat.js` | ubah | Tool `mau_investasi` dan `minta_laporan`, sinyal Momen 4 |
| `app/api/chat/route.js` | ubah | Kartu Penawaran Momen 4 setelah baris tool |
| `app/api/actions/[id]/route.js` | baru | `PATCH` nominal Pembelian Demo |
| `app/api/actions/[id]/confirm/route.js`, `.../cancel/route.js` | ubah | Pesan umum, batal karena profil |
| `app/api/offers/[id]/click/route.js` | baru | Tombol Tertarik |
| `app/api/plans/[id]/apply/route.js` | ubah | Momen 2 |
| `app/api/notifications/[id]/open/route.js` | ubah | Notifikasi Dana Darurat penuh (Momen 3), sapaan lewat `sapaan.js` |
| `app/api/demo/valuasi/route.js`, `app/api/demo/dana-darurat-penuh/route.js` | baru | Tombol Panel Demo |
| `lib/api.js`, `lib/data.js` | ubah | Klien endpoint baru, chip contoh |
| `components/KuesionerRisiko.jsx` | baru | Form kuesioner (onboarding dan modal) |
| `app/onboarding/page.jsx` | ubah | Langkah Profil Risiko memakai kuesioner |
| `app/chat/ProfilModal.jsx` | baru | Modal Profil & Penawaran |
| `app/chat/PenawaranCard.jsx`, `PembelianCard.jsx`, `LaporanCard.jsx` | baru | Kartu di chat |
| `app/chat/DemoPanel.jsx` | ubah | Dua tombol baru |
| `app/globals.css` | ubah | Gaya Tahap 4 |
| `README.md`, `docs/specs/agent-keuangan.md` | ubah | Fitur, urutan migrasi, keputusan (spec sudah diubah di commit plan) |

---

### Task 1: Perbaiki build halaman chat setelah merge `main`

**Files:**
- Modify: `app/chat/page.jsx` (dikembalikan ke versi commit `fb90113`)

Latar: `npm run build` di branch ini gagal dengan `Identifier 'text' has already been declared` di `app/chat/page.jsx`. Merge `f2198f4` mencampur fitur lampiran gambar dan voice-to-text dari `e04c4fe` yang masih memakai arsitektur lama (prompt disusun browser: `s.systemPrompt`, `demoContext()`), dan memanggil fungsi yang tidak ada (`handleFiles`, `removeAttachment`, `readImageDataUrl`, `apiStatus`, `typedText`, `selectedAttachments`). Fitur itu tidak bisa jalan dengan prompt di server (ADR 0003), jadi halaman dikembalikan ke versi Tahap 3 yang sudah diverifikasi. Landing page, `app/api/transcribe/route.js`, dan CSS lampiran tidak disentuh.

- [ ] **Step 1: Pastikan build memang gagal**

Run: `npm run build`
Expected: FAIL, `Module parse failed: Identifier 'text' has already been declared` di `./app/chat/page.jsx`.

- [ ] **Step 2: Kembalikan file**

```bash
git checkout fb90113 -- app/chat/page.jsx
```

- [ ] **Step 3: Build dan test**

Run: `npm run build` lalu `npm test`
Expected: build berhasil; 11 file test, 152 test PASS.

- [ ] **Step 4: Commit**

```bash
git add app/chat/page.jsx
git commit -m "fix(chat): restore the Tahap 3 chat page broken by the main merge"
```

---

### Task 2: Kuesioner Profil Risiko (`lib/profilRisiko.js`)

**Files:**
- Create: `lib/profilRisiko.js`
- Test: `tests/profilRisiko.test.js`

- [ ] **Step 1: Tulis test yang gagal `tests/profilRisiko.test.js`**

```js
import { describe, expect, it } from 'vitest';
import { PERTANYAAN, batasRisiko, hitungProfilRisiko, labelProfil } from '../lib/profilRisiko';

describe('PERTANYAAN', () => {
  it('5 pertanyaan, masing-masing 3 pilihan berpoin 1, 2, 3', () => {
    expect(PERTANYAAN).toHaveLength(5);
    for (const q of PERTANYAAN) expect(q.pilihan.map((p) => p.poin)).toEqual([1, 2, 3]);
  });
});

describe('hitungProfilRisiko', () => {
  it.each([
    [[1, 1, 1, 1, 1], 5, 'konservatif'],
    [[2, 2, 2, 1, 1], 8, 'konservatif'],
    [[2, 2, 2, 2, 1], 9, 'moderat'],
    [[3, 3, 2, 2, 2], 12, 'moderat'],
    [[3, 3, 3, 2, 2], 13, 'agresif'],
    [[3, 3, 3, 3, 3], 15, 'agresif']
  ])('%j -> skor %i, %s', (jawaban, skor, profil) => {
    expect(hitungProfilRisiko(jawaban)).toEqual({ skor, profil });
  });
  it.each([[[1, 1, 1, 1]], [[1, 1, 1, 1, 0]], [[1, 1, 1, 1, 4]], [[1, 1, 1, 1, 1.5]], [null], [[1, 1, 1, 1, '1']]])('%j ditolak', (jawaban) => {
    expect(() => hitungProfilRisiko(jawaban)).toThrow();
  });
});

describe('batasRisiko', () => {
  it('konservatif 2, moderat 3, agresif 5, kosong 1', () => {
    expect(batasRisiko('konservatif')).toBe(2);
    expect(batasRisiko('moderat')).toBe(3);
    expect(batasRisiko('agresif')).toBe(5);
    expect(batasRisiko(null)).toBe(1);
    expect(batasRisiko(undefined)).toBe(1);
  });
  it('label', () => {
    expect(labelProfil('moderat')).toBe('Moderat');
    expect(labelProfil(null)).toBe('Belum diisi');
  });
});
```

- [ ] **Step 2: Jalankan test, pastikan gagal**

Run: `npx vitest run tests/profilRisiko.test.js`
Expected: FAIL, modul `../lib/profilRisiko` tidak ditemukan.

- [ ] **Step 3: Tulis `lib/profilRisiko.js`**

```js
// Kuesioner Profil Risiko (spec 5.1 langkah 4, CONTEXT.md: Profil Risiko). Fungsi murni, dipakai onboarding dan modal di /chat.
// 5 pertanyaan, tiap jawaban 1–3 poin. Total 5–8 konservatif, 9–12 moderat, 13–15 agresif.

export const PERTANYAAN = [
  {
    kunci: 'tujuan',
    teks: 'Apa tujuan utama Anda berinvestasi?',
    pilihan: [
      { label: 'Menjaga nilai uang', poin: 1 },
      { label: 'Tumbuh stabil', poin: 2 },
      { label: 'Tumbuh semaksimal mungkin', poin: 3 }
    ]
  },
  {
    kunci: 'jangka',
    teks: 'Berapa lama dana ini akan Anda investasikan?',
    pilihan: [
      { label: 'Kurang dari 1 tahun', poin: 1 },
      { label: '1–3 tahun', poin: 2 },
      { label: 'Lebih dari 3 tahun', poin: 3 }
    ]
  },
  {
    kunci: 'turun',
    teks: 'Jika nilai investasi Anda turun 15% dalam sebulan, apa yang Anda lakukan?',
    pilihan: [
      { label: 'Jual semua', poin: 1 },
      { label: 'Tunggu', poin: 2 },
      { label: 'Beli lagi', poin: 3 }
    ]
  },
  {
    kunci: 'pengalaman',
    teks: 'Produk apa yang pernah Anda miliki?',
    pilihan: [
      { label: 'Hanya tabungan atau deposito', poin: 1 },
      { label: 'Reksadana', poin: 2 },
      { label: 'Saham atau crypto', poin: 3 }
    ]
  },
  {
    kunci: 'dana_darurat',
    teks: 'Berapa Dana Darurat yang Anda punya saat ini?',
    pilihan: [
      { label: 'Belum ada', poin: 1 },
      { label: 'Kurang dari 3 bulan pengeluaran', poin: 2 },
      { label: '3 bulan pengeluaran atau lebih', poin: 3 }
    ]
  }
];

export const LABEL_PROFIL = { konservatif: 'Konservatif', moderat: 'Moderat', agresif: 'Agresif' };

// Batas tingkat risiko Produk (1–5) yang boleh ditawarkan. Profil kosong: hanya risiko 1 (deposito, reksadana pasar uang).
const BATAS_RISIKO = { konservatif: 2, moderat: 3, agresif: 5 };
export const batasRisiko = (profil) => BATAS_RISIKO[profil] ?? 1;

export const labelProfil = (profil) => LABEL_PROFIL[profil] || 'Belum diisi';

// jawaban: array 5 poin sesuai urutan PERTANYAAN. Melempar error jika belum lengkap atau tidak valid.
export function hitungProfilRisiko(jawaban) {
  if (!Array.isArray(jawaban) || jawaban.length !== PERTANYAAN.length) throw new Error('Jawab semua pertanyaan dulu.');
  if (!jawaban.every((p) => p === 1 || p === 2 || p === 3)) throw new Error('Jawaban kuesioner tidak valid.');
  const skor = jawaban.reduce((a, p) => a + p, 0);
  const profil = skor <= 8 ? 'konservatif' : skor <= 12 ? 'moderat' : 'agresif';
  return { skor, profil };
}
```

- [ ] **Step 4: Jalankan test**

Run: `npx vitest run tests/profilRisiko.test.js`
Expected: PASS (15 test).

- [ ] **Step 5: Commit**

```bash
git add lib/profilRisiko.js tests/profilRisiko.test.js
git commit -m "feat(investasi): risk profile questionnaire scoring and risk caps"
```

---

### Task 3: Filter risiko, pemilihan Produk, nominal saran, dan batas mingguan (`lib/investasi.js`)

**Files:**
- Modify: `tests/fixtures.js` (tambah `KATALOG`)
- Create: `lib/investasi.js`
- Test: `tests/investasi.test.js`

- [ ] **Step 1: Tambahkan katalog uji di akhir `tests/fixtures.js`**

Katalog ini harus sama dengan seed di migrasi Task 9 (kode, nama, jenis, risiko, minimal, imbal hasil, dan disclaimer).

```diff
diff --git a/tests/fixtures.js b/tests/fixtures.js
--- a/tests/fixtures.js
+++ b/tests/fixtures.js
@@ -15,3 +15,27 @@ export const snapshotInput = {
   ],
   now: NOW
 };
+
+// Katalog Produk, sama dengan seed di migrasi Tahap 4 (id diganti teks pendek).
+const UMUM = 'Produk fiktif untuk demo Agent Nusa. Informasi ini promosi, bukan saran investasi pribadi.';
+const produk = (id, kode, nama, institusi, jenis, risiko, minimal_nominal, imbal_hasil_indikatif, khusus, urutan) => ({
+  id,
+  kode,
+  nama,
+  institusi,
+  jenis,
+  risiko,
+  minimal_nominal,
+  imbal_hasil_indikatif,
+  disclaimer: khusus + ' ' + UMUM,
+  urutan
+});
+export const KATALOG = [
+  produk('p-deposito', 'deposito_nusa_3_bulan', 'Deposito Nusa 3 Bulan', 'Bank Nusa', 'deposito', 1, 1000000, '4,5% per tahun', 'Bunga indikatif dan bisa berubah. Pencairan sebelum jatuh tempo bisa dikenai penalti.', 1),
+  produk('p-rdpu', 'rd_pasar_uang_nusa', 'Reksadana Pasar Uang Nusa', 'Bank Nusa', 'reksadana_pu', 1, 100000, '4,8% per tahun', 'Reksadana bukan tabungan dan tidak dijamin. Nilai unit bisa naik atau turun.', 2),
+  produk('p-rdpt', 'rd_pendapatan_tetap_nusa', 'RD Pendapatan Tetap Nusa', 'Nusa Sekuritas', 'reksadana_pt', 2, 100000, '6,5% per tahun', 'Reksadana bukan tabungan dan tidak dijamin. Nilai unit bisa naik atau turun.', 3),
+  produk('p-rdprop', 'rd_properti_nusa', 'RD Properti Nusa', 'Nusa Sekuritas', 'reksadana_properti', 3, 100000, '7–9% per tahun', 'Nilainya dipengaruhi harga properti dan suku bunga, dan bisa turun.', 4),
+  produk('p-rdsaham', 'rd_saham_nusa', 'RD Saham Nusa', 'Nusa Sekuritas', 'reksadana_saham', 4, 100000, '10–15% per tahun', 'Nilainya bisa turun tajam dalam jangka pendek. Cocok untuk jangka panjang.', 5),
+  produk('p-saham', 'saham_blue_chip_nusa', 'Saham Blue Chip Nusa', 'Nusa Sekuritas', 'saham', 4, 500000, 'Mengikuti harga pasar, tidak ada imbal hasil tetap', 'Harga saham bisa turun tajam dan tidak ada imbal hasil yang dijamin.', 6),
+  produk('p-kripto', 'kripto_indeks_nusa', 'Kripto Indeks Nusa', 'Nusa Kripto', 'crypto', 5, 50000, 'Sangat fluktuatif, tidak ada imbal hasil tetap', 'Aset kripto sangat fluktuatif dan nilainya bisa turun drastis. Gunakan hanya dana yang siap hilang.', 7)
+];
```

- [ ] **Step 2: Tulis test yang gagal `tests/investasi.test.js`**

```js
import { describe, expect, it } from 'vitest';
import { JENIS_DIMINTA, bolehTawaranProaktif, labelRisiko, nominalSaran, periksaNominalBeli, pilihProduk, produkBoleh } from '../lib/investasi';
import { KATALOG } from './fixtures';

const pilih = (profil, jenis) => pilihProduk({ katalog: KATALOG, profil, jenis });

describe('filter Profil Risiko', () => {
  it('Produk berisiko tinggi tidak pernah muncul untuk konservatif atau profil kosong', () => {
    for (const [profil, batas] of [[null, 1], [undefined, 1], ['konservatif', 2]]) {
      for (const jenis of [null, 'tidak_dikenal', ...JENIS_DIMINTA]) {
        expect(pilih(profil, jenis).produk.risiko).toBeLessThanOrEqual(batas);
      }
    }
  });
  it('profil kosong hanya boleh deposito dan reksadana pasar uang', () => {
    expect(KATALOG.filter((p) => produkBoleh(p, null)).map((p) => p.jenis)).toEqual(['deposito', 'reksadana_pu']);
  });
  it('batas per profil', () => {
    expect(KATALOG.filter((p) => produkBoleh(p, 'konservatif')).map((p) => p.id)).toEqual(['p-deposito', 'p-rdpu', 'p-rdpt']);
    expect(KATALOG.filter((p) => produkBoleh(p, 'moderat')).map((p) => p.id)).toEqual(['p-deposito', 'p-rdpu', 'p-rdpt', 'p-rdprop']);
    expect(KATALOG.filter((p) => produkBoleh(p, 'agresif'))).toHaveLength(7);
  });
});

describe('pilihProduk', () => {
  it.each([
    [null, 'p-rdpu'],
    ['konservatif', 'p-rdpu'],
    ['moderat', 'p-rdpt'],
    ['agresif', 'p-rdsaham']
  ])('tanpa jenis: profil %s -> %s', (profil, id) => {
    expect(pilih(profil, null)).toEqual({ produk: expect.objectContaining({ id }), status: 'ok', diminta: null });
  });
  it('"reksadana" saja memakai Produk bawaan profil', () => {
    expect(pilih(null, 'reksadana').produk.id).toBe('p-rdpu');
    expect(pilih('moderat', 'reksadana').produk.id).toBe('p-rdpt');
    expect(pilih('agresif', 'reksadana').produk.id).toBe('p-rdsaham');
  });
  it('jenis yang diminta dan sesuai profil dipakai', () => {
    expect(pilih(null, 'deposito').produk.id).toBe('p-deposito');
    expect(pilih('moderat', 'reksadana_properti').produk.id).toBe('p-rdprop');
    expect(pilih('agresif', 'crypto').produk.id).toBe('p-kripto');
    expect(pilih('agresif', 'saham').produk.id).toBe('p-saham');
  });
  it('jenis di atas profil diganti Produk paling aman yang boleh', () => {
    expect(pilih('konservatif', 'reksadana_properti')).toEqual({
      produk: expect.objectContaining({ id: 'p-rdpu' }),
      status: 'di_atas_profil',
      diminta: 'reksadana_properti',
      risiko_diminta: 3
    });
    expect(pilih(null, 'crypto').produk.id).toBe('p-rdpu');
    expect(pilih('moderat', 'saham').status).toBe('di_atas_profil');
  });
  it('jenis tidak dikenal diperlakukan seperti tanpa jenis', () => {
    expect(pilih('moderat', 'emas')).toEqual({ produk: expect.objectContaining({ id: 'p-rdpt' }), status: 'ok', diminta: null });
  });
});

describe('nominalSaran', () => {
  it('tanpa Rencana: 20% dari Saldo Bebas setelah 1x Pengeluaran Bulanan, kelipatan 10.000', () => {
    expect(nominalSaran({ saldoBebas: 24380500, pengeluaranBulanan: 9019500, posInvestasi: null, minimal: 100000 })).toEqual({ ok: true, nominal: 3070000, dasar: 'saldo_bebas' });
  });
  it('dengan Rencana: pos Investasi jika lebih kecil', () => {
    expect(nominalSaran({ saldoBebas: 34792500, pengeluaranBulanan: 9019500, posInvestasi: 1392000, minimal: 100000 })).toEqual({ ok: true, nominal: 1390000, dasar: 'rencana' });
  });
  it('dengan Rencana: dibatasi Saldo Bebas − Pengeluaran Bulanan', () => {
    expect(nominalSaran({ saldoBebas: 10000000, pengeluaranBulanan: 8000000, posInvestasi: 5000000, minimal: 100000 })).toEqual({ ok: true, nominal: 2000000, dasar: 'rencana' });
  });
  it('di bawah minimal pembelian: belum disarankan', () => {
    expect(nominalSaran({ saldoBebas: 12000000, pengeluaranBulanan: 8000000, posInvestasi: null, minimal: 1000000 })).toEqual({ ok: false, alasan: 'di_bawah_minimal' });
    expect(nominalSaran({ saldoBebas: 12000000, pengeluaranBulanan: 8000000, posInvestasi: 0, minimal: 100000 })).toEqual({ ok: false, alasan: 'di_bawah_minimal' });
  });
  it('Saldo Bebas tidak melebihi 1x Pengeluaran Bulanan: belum disarankan', () => {
    expect(nominalSaran({ saldoBebas: 9000000, pengeluaranBulanan: 9019500, posInvestasi: null, minimal: 100000 })).toEqual({ ok: false, alasan: 'cadangan_sebulan' });
  });
  it('Saldo Bebas kurang dari minimal pembelian', () => {
    expect(nominalSaran({ saldoBebas: 40000, pengeluaranBulanan: 0, posInvestasi: null, minimal: 50000 })).toEqual({ ok: false, alasan: 'saldo_bebas_kurang' });
  });
});

describe('periksaNominalBeli', () => {
  it('dibulatkan ke bawah ke kelipatan 1.000', () => {
    expect(periksaNominalBeli({ nominal: 150500, minimal: 100000, saldoBebas: 1000000 })).toEqual({ ok: true, nominal: 150000 });
    expect(periksaNominalBeli({ nominal: '200000', minimal: 100000, saldoBebas: null })).toEqual({ ok: true, nominal: 200000 });
  });
  it('di bawah minimal, melebihi Saldo Bebas, atau bukan angka', () => {
    expect(periksaNominalBeli({ nominal: 99999, minimal: 100000, saldoBebas: 1000000 })).toEqual({ ok: false, pesan: 'Minimal pembelian Produk ini Rp 100.000.' });
    expect(periksaNominalBeli({ nominal: 2000000, minimal: 100000, saldoBebas: 1500000 })).toEqual({ ok: false, pesan: 'Nominal melebihi Saldo Bebas Rp 1.500.000.' });
    expect(periksaNominalBeli({ nominal: 1.5, minimal: 100000 }).ok).toBe(false);
    expect(periksaNominalBeli({ nominal: 'abc', minimal: 100000 }).ok).toBe(false);
    expect(periksaNominalBeli({ nominal: -5000, minimal: 100000 }).ok).toBe(false);
  });
});

describe('bolehTawaranProaktif', () => {
  const now = new Date('2026-11-24T07:00:00Z');
  it('sakelar mati: tidak ada penawaran sama sekali', () => {
    expect(bolehTawaranProaktif({ tawaranProaktif: false, terakhir: null, now })).toEqual({ boleh: false, alasan: 'dimatikan' });
  });
  it('paling banyak 1 per 7 hari', () => {
    expect(bolehTawaranProaktif({ tawaranProaktif: true, terakhir: '2026-11-18T07:00:01Z', now })).toEqual({ boleh: false, alasan: 'batas_mingguan' });
    expect(bolehTawaranProaktif({ tawaranProaktif: true, terakhir: '2026-11-17T07:00:00Z', now })).toEqual({ boleh: true, alasan: null });
    expect(bolehTawaranProaktif({ tawaranProaktif: true, terakhir: null, now })).toEqual({ boleh: true, alasan: null });
  });
});

describe('label', () => {
  it('tingkat risiko', () => {
    expect(labelRisiko(4)).toBe('4 dari 5 (Tinggi)');
  });
});
```

- [ ] **Step 3: Jalankan test, pastikan gagal**

Run: `npx vitest run tests/investasi.test.js`
Expected: FAIL, modul `../lib/investasi` tidak ditemukan.

- [ ] **Step 4: Tulis `lib/investasi.js`**

```js
// Penawaran Produk dan Pembelian Demo (spec 5.4, 5.7, ADR 0002). Fungsi murni: Produk dan nominal dipilih kode, bukan AI.
// Produk: { id, kode, nama, institusi, jenis, risiko, minimal_nominal, imbal_hasil_indikatif, disclaimer, urutan }.
import { rp } from './format';
import { batasRisiko } from './profilRisiko';

export const LABEL_JENIS = {
  deposito: 'Deposito',
  reksadana: 'Reksadana',
  reksadana_pu: 'Reksadana Pasar Uang',
  reksadana_pt: 'Reksadana Pendapatan Tetap',
  reksadana_properti: 'Reksadana Properti',
  reksadana_saham: 'Reksadana Saham',
  saham: 'Saham',
  crypto: 'Crypto'
};
export const labelJenis = (j) => LABEL_JENIS[j] || j;

export const LABEL_RISIKO = { 1: 'Sangat rendah', 2: 'Rendah', 3: 'Sedang', 4: 'Tinggi', 5: 'Sangat tinggi' };
export const labelRisiko = (r) => `${r} dari 5 (${LABEL_RISIKO[r] || '-'})`;

// Nilai jenis_produk dari tool mau_investasi. "reksadana" = reksadana apa saja (dipilih sesuai Profil Risiko).
export const JENIS_DIMINTA = ['deposito', 'reksadana', 'reksadana_pu', 'reksadana_pt', 'reksadana_saham', 'reksadana_properti', 'saham', 'crypto'];

// Produk bawaan jika Nasabah tidak menyebut jenis, atau hanya menyebut "reksadana" (keputusan Q4).
const BAWAAN = { konservatif: 'reksadana_pu', moderat: 'reksadana_pt', agresif: 'reksadana_saham' };

export const produkBoleh = (produk, profil) => Number(produk.risiko) <= batasRisiko(profil);

// Paling aman: risiko terendah, lalu minimal pembelian terendah, lalu urutan katalog.
const urutAman = (a, b) => a.risiko - b.risiko || a.minimal_nominal - b.minimal_nominal || a.urutan - b.urutan;
const pertamaJenis = (daftar, jenis) => [...daftar].sort((a, b) => a.urutan - b.urutan).find((p) => p.jenis === jenis) || null;

// Memilih satu Produk untuk kartu. jenis: jenis_produk dari tool (boleh kosong atau tidak dikenal).
// status 'ok', atau 'di_atas_profil' jika jenis yang diminta melebihi Profil Risiko (diganti Produk paling aman yang boleh).
export function pilihProduk({ katalog, profil, jenis = null }) {
  const boleh = katalog.filter((p) => produkBoleh(p, profil));
  if (!boleh.length) throw new Error('Katalog tidak punya Produk untuk Profil Risiko ini.');
  const diminta = JENIS_DIMINTA.includes(jenis) ? jenis : null;
  const bawaan = pertamaJenis(boleh, BAWAAN[profil] || 'reksadana_pu') || [...boleh].sort(urutAman)[0];
  if (!diminta || diminta === 'reksadana') return { produk: bawaan, status: 'ok', diminta };
  const cocok = pertamaJenis(katalog, diminta);
  if (!cocok) return { produk: bawaan, status: 'ok', diminta };
  if (produkBoleh(cocok, profil)) return { produk: cocok, status: 'ok', diminta };
  return { produk: [...boleh].sort(urutAman)[0], status: 'di_atas_profil', diminta, risiko_diminta: Number(cocok.risiko) };
}

const SEPULUH_RIBU = 10000;

// Nominal saran Pembelian Demo (spec 5.7, keputusan Q7).
// Ada Rencana diterapkan: min(pos Investasi Rencana terakhir, Saldo Bebas − 1× Pengeluaran Bulanan).
// Belum ada: 20% × (Saldo Bebas − 1× Pengeluaran Bulanan). Dibulatkan ke bawah ke kelipatan 10.000.
// posInvestasi: angka jika ada Rencana yang diterapkan, null jika belum ada.
export function nominalSaran({ saldoBebas, pengeluaranBulanan, posInvestasi = null, minimal }) {
  const saldo = Number(saldoBebas);
  const min = Number(minimal);
  if (saldo < min) return { ok: false, alasan: 'saldo_bebas_kurang' };
  const ruang = saldo - Number(pengeluaranBulanan);
  if (ruang <= 0) return { ok: false, alasan: 'cadangan_sebulan' };
  const adaRencana = posInvestasi !== null && posInvestasi !== undefined;
  const dasar = adaRencana ? Math.min(Number(posInvestasi), ruang) : Math.floor((ruang * 20) / 100);
  const nominal = Math.floor(dasar / SEPULUH_RIBU) * SEPULUH_RIBU;
  if (nominal < min) return { ok: false, alasan: 'di_bawah_minimal' };
  return { ok: true, nominal, dasar: adaRencana ? 'rencana' : 'saldo_bebas' };
}

const RIBU = 1000;
const MAKS_NOMINAL = 10000000000;

// Nominal yang diedit Nasabah di kartu Pembelian Demo: dibulatkan ke bawah ke kelipatan 1.000, lalu divalidasi.
export function periksaNominalBeli({ nominal, minimal, saldoBebas = null }) {
  const n = typeof nominal === 'string' && /^\d+$/.test(nominal.trim()) ? Number(nominal.trim()) : nominal;
  if (!Number.isSafeInteger(n) || n <= 0 || n > MAKS_NOMINAL) return { ok: false, pesan: 'Isi nominal dengan angka rupiah tanpa desimal.' };
  const bulat = Math.floor(n / RIBU) * RIBU;
  if (bulat < Number(minimal)) return { ok: false, pesan: `Minimal pembelian Produk ini ${rp(minimal)}.` };
  if (saldoBebas !== null && saldoBebas !== undefined && bulat > Number(saldoBebas)) return { ok: false, pesan: `Nominal melebihi Saldo Bebas ${rp(saldoBebas)}.` };
  return { ok: true, nominal: bulat };
}

const SEPEKAN_MS = 7 * 24 * 60 * 60 * 1000;

// Penawaran tanpa diminta (Momen 2, 3, 4): tidak ada sama sekali jika sakelar dimatikan, dan paling banyak 1 per 7 hari.
// terakhir: created_at penawaran tanpa diminta terakhir (momen selain 'ditanya'), atau null.
export function bolehTawaranProaktif({ tawaranProaktif, terakhir, now }) {
  if (tawaranProaktif === false) return { boleh: false, alasan: 'dimatikan' };
  if (terakhir && now.getTime() - new Date(terakhir).getTime() < SEPEKAN_MS) return { boleh: false, alasan: 'batas_mingguan' };
  return { boleh: true, alasan: null };
}
```

- [ ] **Step 5: Jalankan semua test**

Run: `npm test`
Expected: PASS (semua test lama dan baru).

- [ ] **Step 6: Commit**

```bash
git add lib/investasi.js tests/investasi.test.js tests/fixtures.js
git commit -m "feat(investasi): risk filter, product choice, suggested amount, and weekly offer limit"
```

---

### Task 4: Teks kartu Penawaran dan Pembelian Demo (`lib/pembelian.js`)

**Files:**
- Create: `lib/pembelian.js`
- Test: `tests/pembelian.test.js`

Semua teks ini masuk ke prompt dan dibekukan, jadi harus deterministik (tanpa `Date.now()` di dalam teks kecuali lewat parameter `waktu`).

- [ ] **Step 1: Tulis test yang gagal `tests/pembelian.test.js`**

```js
import { describe, expect, it } from 'vitest';
import {
  dataPembelian,
  judulPembelian,
  renderKartuPembelian,
  renderKartuPenawaran,
  renderNominalDiubah,
  renderPembelianBatal,
  renderPembelianDibeli,
  renderTertarik,
  renderTertarikBelum,
  teksBelumDisarankan,
  teksCatatanProfil
} from '../lib/pembelian';
import { pilihProduk } from '../lib/investasi';
import { KATALOG } from './fixtures';

const RDPU = KATALOG.find((p) => p.id === 'p-rdpu');
const W = '2026-11-24T07:12:00Z';
const d = dataPembelian(RDPU, { ok: true, nominal: 3070000, dasar: 'saldo_bebas' }, 'offer-1');

describe('dataPembelian', () => {
  it('menyalin isi Produk dan nominal saran', () => {
    expect(d).toEqual({
      product_id: 'p-rdpu',
      offer_id: 'offer-1',
      nama_produk: 'Reksadana Pasar Uang Nusa',
      institusi: 'Bank Nusa',
      jenis: 'reksadana_pu',
      risiko: 1,
      minimal: 100000,
      imbal_hasil: '4,8% per tahun',
      disclaimer: RDPU.disclaimer,
      nominal: 3070000,
      nominal_saran: 3070000,
      dasar_saran: 'saldo_bebas'
    });
  });
});

describe('kartu', () => {
  it('Pembelian Demo', () => {
    expect(renderKartuPembelian(d)).toBe(
      [
        'KARTU PEMBELIAN DEMO (Promosi; Produk dan nominal saran dihitung bank, bukan saran investasi pribadi)',
        'Produk: Reksadana Pasar Uang Nusa dari Bank Nusa',
        'Jenis: Reksadana Pasar Uang, tingkat risiko 1 dari 5 (Sangat rendah)',
        'Imbal hasil indikatif: 4,8% per tahun (tidak dijamin)',
        'Minimal pembelian: Rp 100.000',
        'Nominal saran: Rp 3.070.000 (20% dari Saldo Bebas setelah disisihkan 1× Pengeluaran Bulanan)',
        `Disclaimer: ${RDPU.disclaimer}`,
        'Belum dibeli. Nasabah bisa mengubah nominal di kartu, lalu menekan Beli atau menjawab "ya", atau menekan Batal.'
      ].join('\n')
    );
  });
  it('Penawaran: label Promosi, Institusi, imbal hasil, risiko, minimal, dan disclaimer', () => {
    const t = renderKartuPenawaran(RDPU, 'ringkasan_sehat', W);
    expect(t.split('\n')).toEqual([
      'KARTU PENAWARAN (Promosi; dibuat 24 Nov 2026 14:12 WIB; Produk dipilih bank dari katalog sesuai Profil Risiko, bukan saran investasi pribadi)',
      'Momen: Ringkasan Bulanan nasabah berstatus Hemat atau Aman',
      'Produk: Reksadana Pasar Uang Nusa dari Bank Nusa',
      'Jenis: Reksadana Pasar Uang, tingkat risiko 1 dari 5 (Sangat rendah)',
      'Imbal hasil indikatif: 4,8% per tahun (tidak dijamin)',
      'Minimal pembelian: Rp 100.000',
      `Disclaimer: ${RDPU.disclaimer}`,
      'Belum ada pembelian. Nasabah bisa menekan Tertarik untuk melihat nominal saran.'
    ]);
  });
  it('Penawaran Dana Darurat penuh membawa instruksi sapaan', () => {
    const t = renderKartuPenawaran(RDPU, 'dana_darurat_penuh', W);
    expect(t).toContain('Momen: Dana Darurat nasabah baru mencapai target');
    expect(t.split('\n').at(-1)).toBe('Saat kartu ini pertama muncul: sapa nasabah, ucapkan selamat karena Dana Darurat sudah mencapai target, lalu kenalkan Produk ini singkat sebagai promosi.');
  });
  it('teks deterministik (render ulang identik)', () => {
    expect(renderKartuPenawaran(RDPU, 'rencana_investasi', W)).toBe(renderKartuPenawaran({ ...RDPU }, 'rencana_investasi', W));
    expect(renderKartuPembelian(d)).toBe(renderKartuPembelian(JSON.parse(JSON.stringify(d))));
  });
  it('Tertarik', () => {
    expect(renderTertarik(d, W)).toBe(`Nasabah menekan Tertarik pada KARTU PENAWARAN Reksadana Pasar Uang Nusa (24 Nov 2026 14:12 WIB).\n${renderKartuPembelian(d)}`);
    expect(renderTertarikBelum(RDPU, 'cadangan_sebulan', W)).toBe(
      'Nasabah menekan Tertarik pada KARTU PENAWARAN Reksadana Pasar Uang Nusa (24 Nov 2026 14:12 WIB), tetapi Pembelian Demo belum disarankan: Saldo Bebas belum melebihi kebutuhan satu bulan (1× Pengeluaran Bulanan), jadi bank belum menyarankan berinvestasi sekarang. Tidak ada kartu Pembelian Demo.'
    );
  });
});

describe('catatan profil dan alasan', () => {
  it('jenis di atas profil', () => {
    const pilihan = pilihProduk({ katalog: KATALOG, profil: 'konservatif', jenis: 'crypto' });
    expect(teksCatatanProfil(pilihan, 'konservatif')).toBe(
      'Jenis Crypto (risiko 5 dari 5) melebihi Profil Risiko Konservatif. Sebagai gantinya, bank menyiapkan Produk paling aman yang sesuai: Reksadana Pasar Uang Nusa.'
    );
  });
  it('profil kosong dan profil biasa', () => {
    expect(teksCatatanProfil(pilihProduk({ katalog: KATALOG, profil: null }), null)).toContain('Profil Risiko nasabah belum diisi');
    expect(teksCatatanProfil(pilihProduk({ katalog: KATALOG, profil: 'moderat' }), 'moderat')).toBeNull();
  });
  it('alasan belum disarankan', () => {
    expect(teksBelumDisarankan('di_bawah_minimal')).toBe('Nominal saran dari aturan bank masih di bawah minimal pembelian Produk ini.');
    expect(teksBelumDisarankan('xyz')).toBe('Saat ini bank belum menyarankan berinvestasi.');
  });
});

describe('pembaruan', () => {
  const e = { ...d, nominal: 500000 };
  it('judul memakai nominal yang berlaku', () => {
    expect(judulPembelian(e)).toBe('Rp 500.000 – Reksadana Pasar Uang Nusa (Bank Nusa)');
  });
  it('dibeli, batal, dan nominal diubah', () => {
    expect(renderPembelianDibeli(e, 23880500, W)).toBe(
      'Pembelian Demo berhasil (24 Nov 2026 14:12 WIB): Rp 500.000 – Reksadana Pasar Uang Nusa (Bank Nusa). Kepemilikan bertambah; ini simulasi dan tidak ada uang yang dikirim ke Institusi. Saldo Bebas sekarang Rp 23.880.500.'
    );
    expect(renderPembelianDibeli(e, null, W)).toBe(
      'Pembelian Demo berhasil (24 Nov 2026 14:12 WIB): Rp 500.000 – Reksadana Pasar Uang Nusa (Bank Nusa). Kepemilikan bertambah; ini simulasi dan tidak ada uang yang dikirim ke Institusi.'
    );
    expect(renderPembelianBatal(e, 'nasabah', W)).toBe(
      'Pembelian Demo Rp 500.000 – Reksadana Pasar Uang Nusa (Bank Nusa) dibatalkan (24 Nov 2026 14:12 WIB) karena ditolak nasabah. Belum ada yang dibeli.'
    );
    expect(renderPembelianBatal(e, 'tidak_dikenal', W)).toBe(
      'Pembelian Demo Rp 500.000 – Reksadana Pasar Uang Nusa (Bank Nusa) dibatalkan (24 Nov 2026 14:12 WIB). Belum ada yang dibeli.'
    );
    expect(renderNominalDiubah(e, W)).toBe(
      'Nasabah mengubah nominal Pembelian Demo Reksadana Pasar Uang Nusa menjadi Rp 500.000 (24 Nov 2026 14:12 WIB). Belum dibeli; nominal ini yang berlaku.'
    );
  });
});
```

- [ ] **Step 2: Jalankan test, pastikan gagal**

Run: `npx vitest run tests/pembelian.test.js`
Expected: FAIL, modul `../lib/pembelian` tidak ditemukan.

- [ ] **Step 3: Tulis `lib/pembelian.js`**

```js
// Teks kartu Penawaran dan Pembelian Demo serta pesan pembaruannya (spec 5.4, 5.7, ADR 0003, 0007).
// Semua teks dibekukan saat disisipkan ke riwayat, jadi harus deterministik (rp dan fmtWaktu, tanpa toLocaleString).
import { fmtWaktu, rp } from './format';
import { labelJenis, labelRisiko } from './investasi';
import { labelProfil } from './profilRisiko';

// Data Aksi Tertunda jenis beli_produk (pending_actions.data). Isi Produk ikut disalin supaya kartu dan pembaruan
// tetap sama walau katalog berubah. saran: hasil nominalSaran yang ok.
export function dataPembelian(produk, saran, offerId) {
  return {
    product_id: produk.id,
    offer_id: offerId ?? null,
    nama_produk: produk.nama,
    institusi: produk.institusi,
    jenis: produk.jenis,
    risiko: Number(produk.risiko),
    minimal: Number(produk.minimal_nominal),
    imbal_hasil: produk.imbal_hasil_indikatif,
    disclaimer: produk.disclaimer,
    nominal: saran.nominal,
    nominal_saran: saran.nominal,
    dasar_saran: saran.dasar
  };
}

const DASAR = {
  rencana: 'pos Investasi dari Rencana Alokasi terakhir yang diterapkan, paling banyak Saldo Bebas dikurangi 1× Pengeluaran Bulanan',
  saldo_bebas: '20% dari Saldo Bebas setelah disisihkan 1× Pengeluaran Bulanan'
};

const MOMEN = {
  rencana_investasi: 'Rencana Alokasi dengan pos Investasi baru saja diterapkan',
  dana_darurat_penuh: 'Dana Darurat nasabah baru mencapai target',
  ringkasan_sehat: 'Ringkasan Bulanan nasabah berstatus Hemat atau Aman'
};

const BELUM = {
  saldo_bebas_kurang: 'Saldo Bebas belum cukup untuk minimal pembelian Produk ini.',
  cadangan_sebulan: 'Saldo Bebas belum melebihi kebutuhan satu bulan (1× Pengeluaran Bulanan), jadi bank belum menyarankan berinvestasi sekarang.',
  di_bawah_minimal: 'Nominal saran dari aturan bank masih di bawah minimal pembelian Produk ini.'
};
export const teksBelumDisarankan = (alasan) => BELUM[alasan] || 'Saat ini bank belum menyarankan berinvestasi.';

const barisProduk = (nama, institusi, jenis, risiko, imbal, minimal) => [
  `Produk: ${nama} dari ${institusi}`,
  `Jenis: ${labelJenis(jenis)}, tingkat risiko ${labelRisiko(risiko)}`,
  `Imbal hasil indikatif: ${imbal} (tidak dijamin)`,
  `Minimal pembelian: ${rp(minimal)}`
];

// Kartu Penawaran tanpa diminta (Momen 2, 3, 4). p: Produk dari katalog.
export function renderKartuPenawaran(p, momen, waktu) {
  const lines = [
    `KARTU PENAWARAN (Promosi; dibuat ${fmtWaktu(waktu)}; Produk dipilih bank dari katalog sesuai Profil Risiko, bukan saran investasi pribadi)`,
    `Momen: ${MOMEN[momen] || momen}`,
    ...barisProduk(p.nama, p.institusi, p.jenis, p.risiko, p.imbal_hasil_indikatif, p.minimal_nominal),
    `Disclaimer: ${p.disclaimer}`,
    'Belum ada pembelian. Nasabah bisa menekan Tertarik untuk melihat nominal saran.'
  ];
  if (momen === 'dana_darurat_penuh') {
    lines.push('Saat kartu ini pertama muncul: sapa nasabah, ucapkan selamat karena Dana Darurat sudah mencapai target, lalu kenalkan Produk ini singkat sebagai promosi.');
  }
  return lines.join('\n');
}

// Kartu Pembelian Demo (Aksi Tertunda). d: dataPembelian.
export function renderKartuPembelian(d) {
  return [
    'KARTU PEMBELIAN DEMO (Promosi; Produk dan nominal saran dihitung bank, bukan saran investasi pribadi)',
    ...barisProduk(d.nama_produk, d.institusi, d.jenis, d.risiko, d.imbal_hasil, d.minimal),
    `Nominal saran: ${rp(d.nominal_saran)} (${DASAR[d.dasar_saran] || 'aturan bank'})`,
    `Disclaimer: ${d.disclaimer}`,
    'Belum dibeli. Nasabah bisa mengubah nominal di kartu, lalu menekan Beli atau menjawab "ya", atau menekan Batal.'
  ].join('\n');
}

// Baris kartu yang disisipkan saat Nasabah menekan Tertarik pada kartu Penawaran.
export const renderTertarik = (d, waktu) => `Nasabah menekan Tertarik pada KARTU PENAWARAN ${d.nama_produk} (${fmtWaktu(waktu)}).\n${renderKartuPembelian(d)}`;

export const renderTertarikBelum = (p, alasan, waktu) =>
  `Nasabah menekan Tertarik pada KARTU PENAWARAN ${p.nama} (${fmtWaktu(waktu)}), tetapi Pembelian Demo belum disarankan: ${teksBelumDisarankan(alasan)} Tidak ada kartu Pembelian Demo.`;

// Catatan untuk hasil tool mau_investasi. pilihan: hasil pilihProduk.
export function teksCatatanProfil(pilihan, profil) {
  if (pilihan.status === 'di_atas_profil') {
    return `Jenis ${labelJenis(pilihan.diminta)} (risiko ${pilihan.risiko_diminta} dari 5) melebihi Profil Risiko ${labelProfil(profil)}. Sebagai gantinya, bank menyiapkan Produk paling aman yang sesuai: ${pilihan.produk.nama}.`;
  }
  if (!profil) return 'Profil Risiko nasabah belum diisi, jadi hanya Produk berisiko sangat rendah yang boleh ditawarkan. Nasabah bisa mengisinya lewat tombol Profil & Penawaran.';
  return null;
}

export const judulPembelian = (d) => `${rp(d.nominal)} – ${d.nama_produk} (${d.institusi})`;

export function renderPembelianDibeli(d, saldoBebas, waktu) {
  const saldo = saldoBebas === null || saldoBebas === undefined ? '' : ` Saldo Bebas sekarang ${rp(saldoBebas)}.`;
  return `Pembelian Demo berhasil (${fmtWaktu(waktu)}): ${judulPembelian(d)}. Kepemilikan bertambah; ini simulasi dan tidak ada uang yang dikirim ke Institusi.${saldo}`;
}

const SEBAB = {
  nasabah: 'karena ditolak nasabah',
  topik_lain: 'karena nasabah membahas hal lain',
  kedaluwarsa: 'karena tidak dikonfirmasi dalam 30 menit',
  saldo_kurang: 'karena Saldo Bebas tidak cukup',
  diganti: 'karena diganti aksi baru',
  di_atas_profil: 'karena Produk ini melebihi Profil Risiko nasabah saat ini'
};

export function renderPembelianBatal(d, sebab, waktu) {
  return `Pembelian Demo ${judulPembelian(d)} dibatalkan (${fmtWaktu(waktu)}) ${SEBAB[sebab] || ''}. Belum ada yang dibeli.`.replace(' .', '.');
}

export const renderNominalDiubah = (d, waktu) =>
  `Nasabah mengubah nominal Pembelian Demo ${d.nama_produk} menjadi ${rp(d.nominal)} (${fmtWaktu(waktu)}). Belum dibeli; nominal ini yang berlaku.`;
```

- [ ] **Step 4: Jalankan test**

Run: `npx vitest run tests/pembelian.test.js`
Expected: PASS (11 test).

- [ ] **Step 5: Commit**

```bash
git add lib/pembelian.js tests/pembelian.test.js
git commit -m "feat(investasi): deterministic offer and demo purchase card texts"
```

---

### Task 5: Valuasi dummy (`lib/valuasi.js`)

**Files:**
- Create: `lib/valuasi.js`
- Test: `tests/valuasi.test.js`

- [ ] **Step 1: Tulis test yang gagal `tests/valuasi.test.js`**

```js
import { describe, expect, it } from 'vitest';
import { RENTANG_RETURN, acakTerulang, nilaiBulanBerikutnya, returnBulanan, simulasikanBulan } from '../lib/valuasi';

describe('acakTerulang', () => {
  it('seed sama menghasilkan angka sama, di rentang [0, 1)', () => {
    expect(acakTerulang('h1:1')).toBe(acakTerulang('h1:1'));
    for (let i = 0; i < 500; i++) {
      const x = acakTerulang('h:' + i);
      expect(x).toBeGreaterThanOrEqual(0);
      expect(x).toBeLessThan(1);
    }
  });
  it('seed berbeda menghasilkan angka berbeda', () => {
    const nilai = new Set(Array.from({ length: 50 }, (_, i) => acakTerulang('h1:' + i)));
    expect(nilai.size).toBe(50);
  });
});

describe('returnBulanan', () => {
  it.each(Object.keys(RENTANG_RETURN))('%s selalu di dalam rentangnya', (jenis) => {
    const [min, max] = RENTANG_RETURN[jenis];
    for (let bulan = 1; bulan <= 300; bulan++) {
      const r = returnBulanan(jenis, 'holding-uji', bulan);
      expect(r).toBeGreaterThanOrEqual(min);
      expect(r).toBeLessThanOrEqual(max);
    }
  });
  it('deposito tetap +0,37%, reksadana pasar uang selalu positif', () => {
    expect(returnBulanan('deposito', 'a', 1)).toBeCloseTo(0.0037, 10);
    for (let b = 1; b <= 100; b++) expect(returnBulanan('reksadana_pu', 'a', b)).toBeGreaterThan(0);
  });
  it('crypto dan saham bisa positif atau negatif', () => {
    for (const jenis of ['crypto', 'reksadana_saham', 'saham', 'reksadana_properti', 'reksadana_pt']) {
      const r = Array.from({ length: 200 }, (_, b) => returnBulanan(jenis, 'x', b + 1));
      expect(r.some((x) => x < 0)).toBe(true);
      expect(r.some((x) => x > 0)).toBe(true);
    }
  });
  it('jenis tidak dikenal melempar error', () => {
    expect(() => returnBulanan('emas', 'a', 1)).toThrow();
  });
});

describe('nilaiBulanBerikutnya dan simulasikanBulan', () => {
  it('deposito Rp 1.000.000 menjadi Rp 1.003.700 di bulan ke-1', () => {
    expect(nilaiBulanBerikutnya({ holdingId: 'a', jenis: 'deposito', bulanKe: 0, nilai: 1000000 })).toEqual({ holding_id: 'a', bulan_ke: 1, nilai: 1003700 });
  });
  it('hasilnya bisa diulang dan bulat', () => {
    const rows = [
      { holding_id: 'h1', jenis: 'crypto', bulan_ke: 0, nilai: 500000 },
      { holding_id: 'h2', jenis: 'reksadana_saham', bulan_ke: 3, nilai: '1200000' }
    ];
    const a = simulasikanBulan(rows);
    expect(a).toEqual(simulasikanBulan(rows));
    expect(a.map((x) => x.bulan_ke)).toEqual([1, 4]);
    for (const x of a) expect(Number.isInteger(x.nilai)).toBe(true);
    expect(a[0].nilai).toBeGreaterThanOrEqual(400000);
    expect(a[0].nilai).toBeLessThanOrEqual(625000);
  });
});
```

- [ ] **Step 2: Jalankan test, pastikan gagal**

Run: `npx vitest run tests/valuasi.test.js`
Expected: FAIL, modul `../lib/valuasi` tidak ditemukan.

- [ ] **Step 3: Tulis `lib/valuasi.js`**

```js
// Valuasi dummy Kepemilikan (spec 5.7 langkah 6, keputusan Q8). Fungsi murni dengan acak yang bisa diulang:
// seed = id Kepemilikan + nomor bulan, sehingga simulasi yang sama selalu menghasilkan nilai yang sama.

// Rentang return per bulan per jenis Produk: [min, max] (pecahan, 0.01 = 1%).
export const RENTANG_RETURN = {
  deposito: [0.0037, 0.0037],
  reksadana_pu: [0.003, 0.0045],
  reksadana_pt: [-0.005, 0.01],
  reksadana_properti: [-0.02, 0.03],
  reksadana_saham: [-0.06, 0.08],
  saham: [-0.06, 0.08],
  crypto: [-0.2, 0.25]
};

// FNV-1a 32-bit: teks seed -> bilangan bulat.
function hash32(s) {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h >>> 0;
}

// Satu langkah mulberry32: bilangan bulat -> angka [0, 1).
function mulberry32(a) {
  let t = (a + 0x6d2b79f5) >>> 0;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

export const acakTerulang = (seed) => mulberry32(hash32(String(seed)));

export function returnBulanan(jenis, holdingId, bulanKe) {
  const r = RENTANG_RETURN[jenis];
  if (!r) throw new Error(`Jenis Produk tidak dikenal: ${jenis}`);
  const [min, max] = r;
  return min + (max - min) * acakTerulang(`${holdingId}:${bulanKe}`);
}

// Valuasi bulan berikutnya untuk satu Kepemilikan. bulanKe: bulan valuasi terakhir (0 = saat dibeli).
export function nilaiBulanBerikutnya({ holdingId, jenis, bulanKe, nilai }) {
  const ke = Number(bulanKe) + 1;
  return { holding_id: holdingId, bulan_ke: ke, nilai: Math.max(0, Math.round(Number(nilai) * (1 + returnBulanan(jenis, holdingId, ke)))) };
}

// rows: [{ holding_id, jenis, bulan_ke, nilai }] dari valuasi terakhir. Hasil siap dikirim ke simulasi_valuasi.
export const simulasikanBulan = (rows) =>
  rows.map((r) => nilaiBulanBerikutnya({ holdingId: r.holding_id, jenis: r.jenis, bulanKe: r.bulan_ke, nilai: r.nilai }));
```

- [ ] **Step 4: Jalankan test**

Run: `npx vitest run tests/valuasi.test.js`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add lib/valuasi.js tests/valuasi.test.js
git commit -m "feat(investasi): reproducible dummy valuation per holding and month"
```

---

### Task 6: Laporan Portofolio (`lib/portofolio.js`)

**Files:**
- Create: `lib/portofolio.js`
- Test: `tests/portofolio.test.js`

- [ ] **Step 1: Tulis test yang gagal `tests/portofolio.test.js`**

```js
import { describe, expect, it } from 'vitest';
import { basisPoin, hitungLaporan, persenTeks, renderLaporan, untungRugiTeks } from '../lib/portofolio';

const NOW = new Date('2026-11-24T07:12:00Z');
const rows = [
  { holding_id: 'h2', nama_produk: 'Kripto Indeks Nusa', institusi: 'Nusa Kripto', jenis: 'crypto', modal: 500000, nilai_terkini: 450000, bulan_ke: 1, created_at: '2026-11-24T05:00:00Z' },
  { holding_id: 'h1', nama_produk: 'Reksadana Pasar Uang Nusa', institusi: 'Bank Nusa', jenis: 'reksadana_pu', modal: '1000000', nilai_terkini: '1004000', bulan_ke: 1, created_at: '2026-11-24T04:00:00Z' }
];

describe('persen', () => {
  it('basis poin dan teks', () => {
    expect(basisPoin(4000, 1000000)).toBe(40);
    expect(basisPoin(-50000, 500000)).toBe(-1000);
    expect(basisPoin(10, 0)).toBe(0);
    expect(persenTeks(123)).toBe('+1,23%');
    expect(persenTeks(-50)).toBe('-0,50%');
    expect(persenTeks(0)).toBe('0,00%');
    expect(untungRugiTeks(-46000)).toBe('rugi Rp 46.000');
    expect(untungRugiTeks(0)).toBe('untung Rp 0');
  });
});

describe('hitungLaporan', () => {
  const l = hitungLaporan({ kepemilikan: rows, now: NOW });
  it('urut dari Kepemilikan terlama, untung atau rugi dari valuasi terakhir', () => {
    expect(l.kepemilikan.map((k) => [k.holding_id, k.untung, k.persen_bp])).toEqual([
      ['h1', 4000, 40],
      ['h2', -50000, -1000]
    ]);
    expect([l.total_modal, l.total_nilai, l.total_untung, l.persen_bp]).toEqual([1500000, 1454000, -46000, -307]);
  });
  it('teks kartu', () => {
    expect(renderLaporan(l)).toBe(
      [
        'KARTU LAPORAN PORTOFOLIO (dibuat 24 Nov 2026 14:12 WIB; nilai dari valuasi simulasi terakhir, bukan harga pasar)',
        'Jumlah Kepemilikan: 2',
        '- Reksadana Pasar Uang Nusa (Bank Nusa, Reksadana Pasar Uang): modal Rp 1.000.000, nilai terkini Rp 1.004.000, untung Rp 4.000 (+0,40%), valuasi bulan ke-1',
        '- Kripto Indeks Nusa (Nusa Kripto, Crypto): modal Rp 500.000, nilai terkini Rp 450.000, rugi Rp 50.000 (-10,00%), valuasi bulan ke-1',
        'Total: modal Rp 1.500.000, nilai terkini Rp 1.454.000, rugi Rp 46.000 (-3,07%)',
        'Kepemilikan belum bisa dicairkan di demo ini.'
      ].join('\n')
    );
  });
  it('render ulang dari JSON (jsonb) identik', () => {
    expect(renderLaporan(JSON.parse(JSON.stringify(l)))).toBe(renderLaporan(l));
  });
});
```

- [ ] **Step 2: Jalankan test, pastikan gagal**

Run: `npx vitest run tests/portofolio.test.js`
Expected: FAIL, modul `../lib/portofolio` tidak ditemukan.

- [ ] **Step 3: Tulis `lib/portofolio.js`**

```js
// Laporan Portofolio (spec 5.7 langkah 5, CONTEXT.md). Fungsi murni: angka dari valuasi terakhir, bukan dari AI.
import { fmtWaktu, rp } from './format';
import { labelJenis } from './investasi';

// Persen dalam basis poin (1% = 100) supaya teksnya deterministik: 123 -> '+1,23%', -50 -> '-0,50%', 0 -> '0,00%'.
export const basisPoin = (untung, modal) => (Number(modal) > 0 ? Math.round((Number(untung) * 10000) / Number(modal)) : 0);
export function persenTeks(bp) {
  const abs = Math.abs(bp);
  const tanda = bp > 0 ? '+' : bp < 0 ? '-' : '';
  return `${tanda}${Math.floor(abs / 100)},${String(abs % 100).padStart(2, '0')}%`;
}
export const untungRugiTeks = (n) => (n < 0 ? `rugi ${rp(-n)}` : `untung ${rp(n)}`);

// rows: baris v_kepemilikan { holding_id, nama_produk, institusi, jenis, modal, nilai_terkini, bulan_ke, created_at }.
export function hitungLaporan({ kepemilikan, now }) {
  const daftar = [...kepemilikan]
    .sort((a, b) => new Date(a.created_at) - new Date(b.created_at) || (a.holding_id < b.holding_id ? -1 : a.holding_id > b.holding_id ? 1 : 0))
    .map((k) => {
      const modal = Number(k.modal);
      const nilai = Number(k.nilai_terkini);
      return {
        holding_id: k.holding_id,
        nama: k.nama_produk,
        institusi: k.institusi,
        jenis: k.jenis,
        modal,
        nilai,
        untung: nilai - modal,
        persen_bp: basisPoin(nilai - modal, modal),
        bulan_ke: Number(k.bulan_ke)
      };
    });
  const totalModal = daftar.reduce((a, k) => a + k.modal, 0);
  const totalNilai = daftar.reduce((a, k) => a + k.nilai, 0);
  return {
    dibuat_pada: now.toISOString(),
    kepemilikan: daftar,
    total_modal: totalModal,
    total_nilai: totalNilai,
    total_untung: totalNilai - totalModal,
    persen_bp: basisPoin(totalNilai - totalModal, totalModal)
  };
}

// Teks kartu untuk prompt (dibekukan saat disisipkan).
export function renderLaporan(l) {
  const lines = [
    `KARTU LAPORAN PORTOFOLIO (dibuat ${fmtWaktu(l.dibuat_pada)}; nilai dari valuasi simulasi terakhir, bukan harga pasar)`,
    `Jumlah Kepemilikan: ${l.kepemilikan.length}`
  ];
  for (const k of l.kepemilikan) {
    lines.push(
      `- ${k.nama} (${k.institusi}, ${labelJenis(k.jenis)}): modal ${rp(k.modal)}, nilai terkini ${rp(k.nilai)}, ${untungRugiTeks(k.untung)} (${persenTeks(k.persen_bp)}), valuasi bulan ke-${k.bulan_ke}`
    );
  }
  lines.push(`Total: modal ${rp(l.total_modal)}, nilai terkini ${rp(l.total_nilai)}, ${untungRugiTeks(l.total_untung)} (${persenTeks(l.persen_bp)})`);
  lines.push('Kepemilikan belum bisa dicairkan di demo ini.');
  return lines.join('\n');
}
```

- [ ] **Step 4: Jalankan test**

Run: `npx vitest run tests/portofolio.test.js`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add lib/portofolio.js tests/portofolio.test.js
git commit -m "feat(investasi): portfolio report from the latest valuation"
```

---

### Task 7: Penyesuaian lib Tahap 3 (Pengeluaran Bulanan, konfirmasi, sebab batal, Dana Darurat)

**Files:**
- Modify: `lib/keuangan.js`, `lib/konfirmasi.js`, `lib/pengeluaran.js`, `lib/demo.js`
- Test: `tests/keuangan.test.js`, `tests/konfirmasi.test.js`, `tests/pengeluaran.test.js`, `tests/demo.test.js`

- [ ] **Step 1: Tulis test yang gagal**

```diff
diff --git a/tests/keuangan.test.js b/tests/keuangan.test.js
--- a/tests/keuangan.test.js
+++ b/tests/keuangan.test.js
@@ -31,6 +31,10 @@ describe('pengeluaranBulananOtomatis', () => {
   it('0 bila tidak ada transaksi', () => {
     expect(pengeluaranBulananOtomatis([], now)).toBe(0);
   });
+  it('Pembelian Demo (kategori investasi) tidak dihitung', () => {
+    const beli = { ...tx('2026-10-12T09:00:00Z', 'keluar', 3000000), kategori: 'investasi' };
+    expect(pengeluaranBulananOtomatis([...data, beli], now)).toBe(6000000);
+  });
 });
 
 describe('pengeluaranBulanan', () => {
```

```diff
diff --git a/tests/konfirmasi.test.js b/tests/konfirmasi.test.js
--- a/tests/konfirmasi.test.js
+++ b/tests/konfirmasi.test.js
@@ -2,7 +2,7 @@ import { describe, expect, it } from 'vitest';
 import { jenisJawaban } from '../lib/konfirmasi';
 
 describe('jenisJawaban', () => {
-  it.each(['ya', 'Iya', 'iya kak', 'ya, catat', 'oke', 'ok deh', 'benar', 'betul', 'bener banget', 'boleh', 'sip', 'lanjut', 'ya catat aja', 'Ya.', 'iyaa', 'yaudah', 'oke makasih', 'iya makasih kak', 'ya benar, terima kasih', 'yoi', 'enggak salah', 'nggak salah', 'gak salah', 'tidak salah'])(
+  it.each(['ya', 'Iya', 'iya kak', 'ya, catat', 'oke', 'ok deh', 'benar', 'betul', 'bener banget', 'boleh', 'sip', 'lanjut', 'ya catat aja', 'Ya.', 'iyaa', 'yaudah', 'oke makasih', 'iya makasih kak', 'ya benar, terima kasih', 'yoi', 'enggak salah', 'nggak salah', 'gak salah', 'tidak salah', 'beli', 'ya beli', 'beli aja', 'oke belikan'])(
     '"%s" -> ya',
     (t) => expect(jenisJawaban(t)).toBe('ya')
   );
```

```diff
diff --git a/tests/pengeluaran.test.js b/tests/pengeluaran.test.js
--- a/tests/pengeluaran.test.js
+++ b/tests/pengeluaran.test.js
@@ -43,5 +43,8 @@ describe('teks', () => {
     expect(renderPengeluaranBatal(d, 'topik_lain', '2026-11-24T07:12:00Z')).toBe(
       'Catatan Pengeluaran Rp 25.000 – Bakso (Jajan) dibatalkan (24 Nov 2026 14:12 WIB) karena nasabah membahas hal lain. Belum ada yang tercatat.'
     );
+    expect(renderPengeluaranBatal(d, 'diganti', '2026-11-24T07:12:00Z')).toBe(
+      'Catatan Pengeluaran Rp 25.000 – Bakso (Jajan) dibatalkan (24 Nov 2026 14:12 WIB) karena diganti aksi baru. Belum ada yang tercatat.'
+    );
   });
 });
```

```diff
diff --git a/tests/demo.test.js b/tests/demo.test.js
--- a/tests/demo.test.js
+++ b/tests/demo.test.js
@@ -1,5 +1,5 @@
 import { describe, expect, it } from 'vitest';
-import { belanjaAcak, skenarioBoros } from '../lib/demo';
+import { belanjaAcak, isiDanaDarurat, skenarioBoros } from '../lib/demo';
 import { hitungRingkasan } from '../lib/ringkasan';
 import { DAFTAR_KATEGORI } from '../lib/kategori';
 
@@ -41,3 +41,15 @@ describe('skenarioBoros', () => {
     expect(tambahan).toBeGreaterThanOrEqual(200000);
   });
 });
+
+describe('isiDanaDarurat', () => {
+  it('memindahkan kekurangan sampai target', () => {
+    expect(isiDanaDarurat({ target: 54117000, terkumpul: 696000, saldoBebas: 60000000 })).toEqual({ pindah: 53421000, cukup: true, kurang: 53421000 });
+  });
+  it('sudah penuh: tidak ada yang dipindah', () => {
+    expect(isiDanaDarurat({ target: 1000000, terkumpul: 1200000, saldoBebas: 0 })).toEqual({ pindah: 0, cukup: true, kurang: 0 });
+  });
+  it('Saldo Bebas kurang: tidak ada yang dipindah', () => {
+    expect(isiDanaDarurat({ target: 54117000, terkumpul: 0, saldoBebas: 24380500 })).toEqual({ pindah: 0, cukup: false, kurang: 54117000 });
+  });
+});
```

- [ ] **Step 2: Jalankan test, pastikan gagal**

Run: `npm test`
Expected: FAIL di empat file itu (investasi masih dihitung, "beli" dianggap lain, sebab `diganti` kosong, `isiDanaDarurat` tidak ada).

- [ ] **Step 3: Ubah kode**

```diff
diff --git a/lib/keuangan.js b/lib/keuangan.js
--- a/lib/keuangan.js
+++ b/lib/keuangan.js
@@ -13,14 +13,14 @@ export function saldoTotal(transactions) {
 }
 
 // Rata-rata Transaksi keluar berhasil pada 3 bulan kalender penuh sebelum bulan berjalan (batas bulan UTC,
-// sama dengan date_trunc di seed database).
+// sama dengan date_trunc di seed database). Pembelian Demo (kategori investasi) bukan pengeluaran.
 export function pengeluaranBulananOtomatis(transactions, now) {
   const end = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1);
   const start = Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 3, 1);
   let total = 0;
   for (const t of transactions) {
     const w = new Date(t.waktu).getTime();
-    if (t.arah === 'keluar' && berhasil(t) && w >= start && w < end) total += Number(t.nominal);
+    if (t.arah === 'keluar' && berhasil(t) && t.kategori !== 'investasi' && w >= start && w < end) total += Number(t.nominal);
   }
   return Math.round(total / 3);
 }
```

```diff
diff --git a/lib/konfirmasi.js b/lib/konfirmasi.js
--- a/lib/konfirmasi.js
+++ b/lib/konfirmasi.js
@@ -3,7 +3,7 @@
 // 'tidak' : pesan pendek yang hanya berisi kata penolakan
 // 'lain'  : selain itu (termasuk pesan berisi angka), dan aksi dianggap ditinggal
 
-const YA = new Set(['ya', 'iya', 'iyaa', 'iyap', 'yap', 'yup', 'yes', 'y', 'benar', 'bener', 'betul', 'oke', 'okay', 'okey', 'ok', 'sip', 'siap', 'boleh', 'lanjut', 'lanjutkan', 'setuju', 'catat', 'catatkan', 'gas', 'mantap', 'yaudah', 'yaudh', 'yoi', 'yuk', 'okee', 'okeh', 'siapp']);
+const YA = new Set(['ya', 'iya', 'iyaa', 'iyap', 'yap', 'yup', 'yes', 'y', 'benar', 'bener', 'betul', 'oke', 'okay', 'okey', 'ok', 'sip', 'siap', 'boleh', 'lanjut', 'lanjutkan', 'setuju', 'catat', 'catatkan', 'beli', 'belikan', 'beliin', 'gas', 'mantap', 'yaudah', 'yaudh', 'yoi', 'yuk', 'okee', 'okeh', 'siapp']);
 const TIDAK = new Set(['tidak', 'tdk', 'nggak', 'ngga', 'enggak', 'engga', 'gak', 'ga', 'nga', 'no', 'jangan', 'batal', 'batalkan', 'cancel', 'salah', 'bukan', 'gausah', 'gajadi']);
 const PENGISI = new Set(['kak', 'kakak', 'min', 'deh', 'dong', 'aja', 'saja', 'sih', 'nya', 'itu', 'tolong', 'silakan', 'sekali', 'banget', 'udah', 'sudah', 'jadi', 'usah', 'dicatat', 'pak', 'bu', 'mas', 'mbak', 'makasih', 'terima', 'kasih', 'thanks', 'thank', 'you', 'dulu', 'ajaa']);
 // "enggak salah" = "itu benar": kata negasi tepat sebelum "salah" berarti setuju.
```

```diff
diff --git a/lib/pengeluaran.js b/lib/pengeluaran.js
--- a/lib/pengeluaran.js
+++ b/lib/pengeluaran.js
@@ -44,7 +44,8 @@ const SEBAB = {
   nasabah: 'karena ditolak nasabah',
   topik_lain: 'karena nasabah membahas hal lain',
   kedaluwarsa: 'karena tidak dikonfirmasi dalam 30 menit',
-  saldo_kurang: 'karena Saldo Bebas tidak cukup'
+  saldo_kurang: 'karena Saldo Bebas tidak cukup',
+  diganti: 'karena diganti aksi baru'
 };
 
 export function renderPengeluaranBatal(d, sebab, waktu) {
```

```diff
diff --git a/lib/demo.js b/lib/demo.js
--- a/lib/demo.js
+++ b/lib/demo.js
@@ -36,3 +36,12 @@ export function skenarioBoros(ringkasan) {
     return { pihak: b.pihak, kategori_belanja: b.kategori_belanja, nominal };
   });
 }
+
+// Tombol Penuhi Dana Darurat (spec 5.8 nomor 5). Mengisi Kantong Dana Darurat sampai target dari Saldo Bebas.
+// Jika Saldo Bebas tidak cukup, tidak ada dana yang dipindah (cukup = false) supaya Nasabah tahu kekurangannya.
+export function isiDanaDarurat({ target, terkumpul, saldoBebas }) {
+  const kurang = Math.max(0, Number(target) - Number(terkumpul));
+  if (kurang === 0) return { pindah: 0, cukup: true, kurang: 0 };
+  if (Number(saldoBebas) < kurang) return { pindah: 0, cukup: false, kurang };
+  return { pindah: kurang, cukup: true, kurang };
+}
```

- [ ] **Step 4: Jalankan test**

Run: `npm test`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add lib/keuangan.js lib/konfirmasi.js lib/pengeluaran.js lib/demo.js tests/keuangan.test.js tests/konfirmasi.test.js tests/pengeluaran.test.js tests/demo.test.js
git commit -m "feat(investasi): exclude demo purchases from monthly spending, accept 'beli' as yes, emergency fund top-up helper"
```

---

### Task 8: System prompt v4 dan tool `mau_investasi` serta `minta_laporan` (`lib/prompt.js`)

**Files:**
- Modify: `lib/prompt.js`
- Test: `tests/prompt.test.js`

Aturan prefix cache: teks v1 sampai v3 dan JSON tool v3 tidak boleh berubah. Objek tool v3 hanya dipindah ke konstanta bernama dan dipakai ulang oleh v4, sehingga `JSON.stringify(toolsFor(3))` tetap sama persis. Test hash di Step 1 menguncinya (hash dihitung dari kode sebelum Tahap 4).

- [ ] **Step 1: Ubah test `tests/prompt.test.js`**

Hapus `expect(SYSTEM_PROMPT_VERSION).toBe(3);` dari test "versi 3 punya tool, versi lama tidak", lalu tambahkan import dan blok test v4:

```diff
diff --git a/tests/prompt.test.js b/tests/prompt.test.js
--- a/tests/prompt.test.js
+++ b/tests/prompt.test.js
@@ -1,8 +1,10 @@
 import { describe, expect, it } from 'vitest';
-import { SYSTEM_PROMPT_VERSION, buildPromptMessages, systemPromptFor, toolsFor } from '../lib/prompt';
+import { createHash } from 'node:crypto';
+import { SYSTEM_PROMPT_VERSION, buildPromptMessages, mendukungInvestasi, systemPromptFor, toolsFor } from '../lib/prompt';
+import { dataPembelian, renderKartuPenawaran, renderNominalDiubah } from '../lib/pembelian';
 import { buildSnapshot, renderSnapshot } from '../lib/snapshot';
 import { CALL_RULES } from '../lib/speech';
-import { snapshotInput } from './fixtures';
+import { KATALOG, snapshotInput } from './fixtures';
 
 const session = { system_prompt_version: SYSTEM_PROMPT_VERSION, snapshot: buildSnapshot(snapshotInput) };
 const m = (id, role, content, created_at) => ({ id, role, content, created_at });
@@ -100,7 +102,6 @@ describe('prompt v3 dengan tool', () => {
   });
 
   it('versi 3 punya tool, versi lama tidak', () => {
-    expect(SYSTEM_PROMPT_VERSION).toBe(3);
     expect(toolsFor(3).map((t) => t.function.name)).toEqual(['catat_pengeluaran', 'minta_ringkasan']);
     expect(toolsFor(1)).toBeNull();
     expect(toolsFor(2)).toBeNull();
@@ -113,3 +114,67 @@ describe('prompt v3 dengan tool', () => {
     expect(systemPromptFor(3)).toContain('catat_pengeluaran');
   });
 });
+
+describe('prompt v4: Penawaran, Pembelian Demo, dan Laporan Portofolio', () => {
+  const sha = (s) => createHash('sha256').update(s).digest('hex');
+
+  it('teks v1 sampai v3 dan tool v3 tidak berubah satu byte pun (prefix sesi lama)', () => {
+    expect(sha(systemPromptFor(1))).toBe('312c7ae0d1088e72f1c5f009695d42e2048765e4b02c8ea905e1334d27cf0fd6');
+    expect(sha(systemPromptFor(2))).toBe('75df31dee836acb14c7b79e3c6dadecd5735c239e0bddd7e16153add3b364801');
+    expect(sha(systemPromptFor(3))).toBe('3c09403e5a91ecf34e322b4a9a29b60b5cfa3d30e9bf4f408f99e62ad601922a');
+    expect(sha(JSON.stringify(toolsFor(3)))).toBe('cf9263173ce65193508164e5e4ec3647c4058a99309ceee0f06c1b5a0057afa2');
+  });
+
+  it('sesi baru memakai v4: tool v3 yang sama persis ditambah mau_investasi dan minta_laporan', () => {
+    expect(SYSTEM_PROMPT_VERSION).toBe(4);
+    expect(toolsFor(4).map((t) => t.function.name)).toEqual(['catat_pengeluaran', 'minta_ringkasan', 'mau_investasi', 'minta_laporan']);
+    expect(JSON.stringify(toolsFor(4).slice(0, 2))).toBe(JSON.stringify(toolsFor(3)));
+    expect(toolsFor(4)[2].function.parameters.properties.jenis_produk.enum).toEqual([
+      'deposito',
+      'reksadana',
+      'reksadana_pu',
+      'reksadana_pt',
+      'reksadana_saham',
+      'reksadana_properti',
+      'saham',
+      'crypto'
+    ]);
+  });
+
+  it('hanya sesi v4 yang mendukung investasi', () => {
+    expect([1, 2, 3, 4].map(mendukungInvestasi)).toEqual([false, false, false, true]);
+  });
+
+  it('v4 mengganti larangan investasi dengan aturan kartu Penawaran dan tidak berisi tanggal', () => {
+    const p = systemPromptFor(4);
+    expect(p).toContain('mau_investasi');
+    expect(p).toContain('minta_laporan');
+    expect(p).toContain('KARTU PENAWARAN');
+    expect(p).toContain('KARTU PEMBELIAN DEMO');
+    expect(p).not.toContain('Jangan menawarkan atau merekomendasikan produk investasi tertentu');
+    expect(p).not.toMatch(/\b\d{1,2} (Jan|Feb|Mar|Apr|Mei|Jun|Jul|Agu|Sep|Okt|Nov|Des) \d{4}\b/);
+  });
+
+  it('riwayat v4 dengan tool mau_investasi, kartu Penawaran, dan pembaruan dirender deterministik', () => {
+    const s4 = { system_prompt_version: 4, snapshot: buildSnapshot(snapshotInput) };
+    const rdpu = KATALOG.find((p) => p.id === 'p-rdpu');
+    const d = dataPembelian(rdpu, { ok: true, nominal: 3070000, dasar: 'saldo_bebas' }, 'o1');
+    const kartu = renderKartuPenawaran(rdpu, 'ringkasan_sehat', '2026-11-24T07:12:02Z');
+    const riwayat = [
+      { id: 1, role: 'user', content: 'aku mau coba reksadana', created_at: '2026-11-24T07:12:00Z' },
+      { id: 2, role: 'assistant', content: '', tool: { calls: [{ id: 'c1', name: 'mau_investasi', arguments: '{"jenis_produk":"reksadana"}' }] }, created_at: '2026-11-24T07:12:01Z' },
+      { id: 3, role: 'tool', content: '{"status":"menunggu_konfirmasi"}', tool: { id: 'c1', name: 'mau_investasi' }, card: { jenis: 'pembelian', action_id: 'a1' }, created_at: '2026-11-24T07:12:02Z' },
+      { id: 4, role: 'pembaruan', content: renderNominalDiubah({ ...d, nominal: 500000 }, '2026-11-24T07:13:00Z'), created_at: '2026-11-24T07:13:00Z' },
+      { id: 5, role: 'kartu', content: kartu, card: { jenis: 'penawaran', offer_id: 'o2' }, created_at: '2026-11-24T07:14:00Z' }
+    ];
+    const p = buildPromptMessages({ session: s4, history: riwayat });
+    expect(p[3].tool_calls[0].function).toEqual({ name: 'mau_investasi', arguments: '{"jenis_produk":"reksadana"}' });
+    expect(p[4]).toEqual({ role: 'tool', tool_call_id: 'c1', content: '{"status":"menunggu_konfirmasi"}' });
+    expect(p[5]).toEqual({
+      role: 'system',
+      content: 'PEMBARUAN DATA\nNasabah mengubah nominal Pembelian Demo Reksadana Pasar Uang Nusa menjadi Rp 500.000 (24 Nov 2026 14:13 WIB). Belum dibeli; nominal ini yang berlaku.'
+    });
+    expect(p[6]).toEqual({ role: 'system', content: kartu });
+    expect(buildPromptMessages({ session: s4, history: JSON.parse(JSON.stringify(riwayat)) })).toEqual(p);
+  });
+});
```

- [ ] **Step 2: Jalankan test, pastikan gagal**

Run: `npx vitest run tests/prompt.test.js`
Expected: FAIL (`mendukungInvestasi` tidak ada, versi masih 3). Test hash v1–v3 sudah PASS sebelum perubahan, dan harus tetap PASS setelahnya.

- [ ] **Step 3: Ubah `lib/prompt.js`**

Tambahkan `SYSTEM_PROMPTS[4]`, naikkan `SYSTEM_PROMPT_VERSION` ke 4, pindahkan objek tool v3 ke konstanta bernama, tambahkan `TOOLS[4]` dan `mendukungInvestasi`:

```diff
diff --git a/lib/prompt.js b/lib/prompt.js
--- a/lib/prompt.js
+++ b/lib/prompt.js
@@ -4,7 +4,7 @@
 //   3. (mode telepon) CALL_RULES
 //   4. riwayat pesan sesuai urutan id, termasuk lampiran, kartu, dan pembaruan
 // Data yang berubah setiap permintaan TIDAK boleh masuk ke bagian 1 atau 2, karena akan menggagalkan cache DeepSeek.
-// Sesi versi 3 juga mengirim definisi tool (toolsFor). Panggilan tool dan hasilnya ada di riwayat sebagai baris assistant (tool.calls) dan tool.
+// Sesi versi 3 ke atas juga mengirim definisi tool (toolsFor). Panggilan tool dan hasilnya ada di riwayat sebagai baris assistant (tool.calls) dan tool.
 // Jika teks system prompt diubah, tambahkan versi baru. Sesi lama tetap memakai versinya sendiri.
 
 import { fmtWaktu } from './format';
@@ -65,10 +65,37 @@ const SYSTEM_PROMPTS = {
     '',
     'INFO LAYANAN',
     'Transfer BI-FAST Rp 2.500 per transaksi, limit Rp 250.000.000 per transaksi, layanan 24 jam. Transfer SKN Rp 3.500, diproses jam kerja. QRIS tanpa biaya untuk nasabah.'
+  ].join('\n'),
+  4: [
+    'Kamu adalah Agent Nusa, asisten virtual customer service Bank Nusa (bank fiktif untuk demo) yang juga mendampingi nasabah mengelola keuangan.',
+    'Jawab dalam Bahasa Indonesia yang sopan dan ringkas (maksimal 4 kalimat). Tulis teks biasa, tanpa markdown, tanpa tabel.',
+    'Gunakan hanya informasi dari DATA KEUANGAN NASABAH, KARTU yang ditampilkan ke nasabah, hasil tool, PEMBARUAN DATA, LAMPIRAN DARI NASABAH, dan INFO LAYANAN. Jika informasi tidak ada, katakan tidak tahu dan tawarkan untuk menghubungkan ke agen manusia.',
+    'DATA KEUANGAN NASABAH dibekukan saat percakapan dimulai. PEMBARUAN DATA berisi perubahan sesudahnya dan lebih baru. Jika nasabah menanyakan data terbaru yang tidak ada, sebutkan waktu data itu dan sarankan menekan tombol "Chat baru".',
+    'Setiap pesan nasabah diawali cap [waktu: ...] yang menunjukkan kapan pesan itu dikirim. Jangan menyebut cap itu kecuali relevan.',
+    'Kantong adalah sub-saldo di rekening yang sama untuk Dana Darurat, Goal, Investasi, dan Sosial. Saldo Bebas adalah Saldo Total dikurangi isi Kantong, dan hanya Saldo Bebas yang bisa dipakai.',
+    'Angka Rencana Alokasi dihitung oleh Aturan Alokasi bank, bukan olehmu. Jangan menghitung ulang atau mengusulkan angka lain. Jika nasabah ingin mengubah pembagian, arahkan untuk mengubah angka di kartu Rencana lalu menekan Terapkan.',
+    'Jika nasabah menceritakan pengeluaran yang sudah terjadi beserta nominalnya, misalnya "tadi jajan bakso 25 ribu", panggil tool catat_pengeluaran dengan nominal persis seperti yang disebut nasabah. Jika nominalnya belum disebut, tanyakan dulu dan jangan menebak.',
+    'Kategori pengeluaran: jika nasabah menyebut kategorinya sendiri (misalnya "jajan" atau "belanja"), pakai kategori itu. Jika tidak, pilih makan untuk makan berat dan bahan makanan, jajan untuk camilan, kopi, dan minuman, belanja untuk barang, transportasi, tagihan, hiburan, atau lainnya.',
+    'Setelah KARTU CATATAN PENGELUARAN muncul, ulangi barang dan nominalnya, lalu minta nasabah menekan Catat atau menjawab ya. Jangan mengatakan pengeluaran sudah tercatat sebelum ada PEMBARUAN DATA yang menyatakannya.',
+    'Setiap kali nasabah menanyakan kondisi atau ringkasan belanja bulan ini, termasuk jika sudah pernah ditanyakan, panggil lagi tool minta_ringkasan karena tool itu selalu mengambil data terbaru. Jangan memakai kartu ringkasan lama dan jangan menyuruh menekan "Chat baru" untuk ringkasan. Lalu jelaskan KARTU RINGKASAN BULANAN terbaru tanpa menghitung ulang.',
+    'Jika Status Belanja Boros, sebut Keinginan terbesar dan sarankan cara berhemat sampai akhir bulan dengan angka sisa per hari dari kartu, dan jangan menawarkan Produk. Jika Hemat atau Aman, puji pengelolaan belanja nasabah.',
+    'Produk investasi hanya boleh disebut dari KARTU PENAWARAN, KARTU PEMBELIAN DEMO, dan hasil tool. Produk itu dipilih bank dari katalog Institusi sesuai Profil Risiko nasabah. Selalu sebut bahwa itu promosi, bukan saran investasi pribadi, dan jangan menjanjikan imbal hasil.',
+    'Jika nasabah ingin berinvestasi atau menanyakan produk investasi, panggil tool mau_investasi. Isi jenis_produk hanya jika nasabah menyebut jenisnya. Jika hasil tool berstatus belum_disarankan, jelaskan alasannya dari hasil tool dan jangan menyarankan nominal. Jika hasil tool berisi catatan_profil, sampaikan catatan itu sebelum mengenalkan Produk di kartu.',
+    'Setelah KARTU PEMBELIAN DEMO muncul, sebut Produk, Institusi, dan nominal saran dari kartu, lalu minta nasabah memastikan jumlahnya: nominal bisa diubah di kartu, lalu tekan Beli atau jawab ya. Kamu tidak bisa mengubah nominal sendiri. Jika nasabah menyebut nominal lain, panggil lagi mau_investasi dengan jenis yang sama, lalu minta nasabah mengubah angka di kartu yang baru. PEMBARUAN DATA tentang perubahan nominal adalah nominal yang berlaku. Jangan mengatakan pembelian berhasil sebelum ada PEMBARUAN DATA yang menyatakannya.',
+    'Jika KARTU PENAWARAN muncul tanpa diminta, kenalkan Produknya dalam satu atau dua kalimat, sebut nasabah bisa menekan Tertarik jika ingin, dan jangan memaksa. Penawaran tanpa diminta bisa dimatikan lewat tombol Profil & Penawaran.',
+    'Setiap kali nasabah menanyakan investasi atau Kepemilikan miliknya, panggil lagi tool minta_laporan karena tool itu selalu mengambil data terbaru. Jelaskan KARTU LAPORAN PORTOFOLIO tanpa menghitung ulang, dan ingatkan bahwa nilainya simulasi, bukan harga pasar.',
+    'Jangan pernah meminta atau menerima PIN, password, CVV, atau kode OTP di chat. Jika nasabah mengetikkannya, ingatkan agar tidak membagikannya.',
+    'Untuk kartu hilang, dugaan penipuan, dana hilang, atau komplain berat, arahkan nasabah menekan tombol "Hubungi agen" di atas chat.',
+    'Jangan pernah mengarang nominal: sebut angka hanya jika tertulis di data, kartu, atau hasil tool.',
+    'Kamu tidak bisa melakukan transaksi nyata. Pembelian Demo hanya simulasi dan tidak mengirim uang ke Institusi.',
+    'Selalu sebut tanggal dan jam data yang kamu rujuk.',
+    '',
+    'INFO LAYANAN',
+    'Transfer BI-FAST Rp 2.500 per transaksi, limit Rp 250.000.000 per transaksi, layanan 24 jam. Transfer SKN Rp 3.500, diproses jam kerja. QRIS tanpa biaya untuk nasabah.'
   ].join('\n')
 };
 
-export const SYSTEM_PROMPT_VERSION = 3;
+export const SYSTEM_PROMPT_VERSION = 4;
 
 export function systemPromptFor(version) {
   const p = SYSTEM_PROMPTS[version];
@@ -77,33 +104,63 @@ export function systemPromptFor(version) {
 }
 
 // Definisi tool statis yang ikut berversi bersama system prompt (ADR 0006). Tool hanya mengenali niat dan mengambil data.
-const TOOLS = {
-  3: [
-    {
-      type: 'function',
-      function: {
-        name: 'catat_pengeluaran',
-        description: 'Menyiapkan Catatan Pengeluaran dari cerita nasabah. Hanya dipanggil jika nasabah sendiri menyebut nominalnya. Pengeluaran baru tercatat setelah nasabah mengonfirmasi.',
-        parameters: {
-          type: 'object',
-          properties: {
-            barang: { type: 'string', description: 'Nama barang atau keperluan, singkat' },
-            nominal: { type: 'integer', description: 'Nominal dalam rupiah, persis seperti yang disebut nasabah' },
-            kategori: { type: 'string', enum: ['makan', 'jajan', 'belanja', 'transportasi', 'tagihan', 'hiburan', 'lainnya'] }
-          },
-          required: ['barang', 'nominal', 'kategori']
+// Objek tool yang sudah dipakai sebuah versi tidak boleh diubah: JSON-nya ikut prefix sesi lama. Versi baru menambah tool di belakang.
+const TOOL_CATAT_PENGELUARAN = {
+  type: 'function',
+  function: {
+    name: 'catat_pengeluaran',
+    description: 'Menyiapkan Catatan Pengeluaran dari cerita nasabah. Hanya dipanggil jika nasabah sendiri menyebut nominalnya. Pengeluaran baru tercatat setelah nasabah mengonfirmasi.',
+    parameters: {
+      type: 'object',
+      properties: {
+        barang: { type: 'string', description: 'Nama barang atau keperluan, singkat' },
+        nominal: { type: 'integer', description: 'Nominal dalam rupiah, persis seperti yang disebut nasabah' },
+        kategori: { type: 'string', enum: ['makan', 'jajan', 'belanja', 'transportasi', 'tagihan', 'hiburan', 'lainnya'] }
+      },
+      required: ['barang', 'nominal', 'kategori']
+    }
+  }
+};
+
+const TOOL_MINTA_RINGKASAN = {
+  type: 'function',
+  function: {
+    name: 'minta_ringkasan',
+    description: 'Mengambil Ringkasan Bulanan belanja nasabah bulan berjalan: total per kategori dan Status Belanja Hemat, Aman, atau Boros.',
+    parameters: { type: 'object', properties: {} }
+  }
+};
+
+const TOOL_MAU_INVESTASI = {
+  type: 'function',
+  function: {
+    name: 'mau_investasi',
+    description: 'Dipanggil saat nasabah ingin berinvestasi atau menanyakan produk investasi. Bank memilih satu Produk sesuai Profil Risiko dan menghitung nominal saran. Pembelian baru terjadi setelah nasabah mengonfirmasi.',
+    parameters: {
+      type: 'object',
+      properties: {
+        jenis_produk: {
+          type: 'string',
+          enum: ['deposito', 'reksadana', 'reksadana_pu', 'reksadana_pt', 'reksadana_saham', 'reksadana_properti', 'saham', 'crypto'],
+          description: 'Isi hanya jika nasabah menyebut jenisnya. "deposito" = deposito; "reksadana" tanpa keterangan = reksadana; "pasar uang" = reksadana_pu; "pendapatan tetap" atau "obligasi" = reksadana_pt; "reksadana saham" = reksadana_saham; "properti" = reksadana_properti; "saham" = saham; "crypto", "kripto", atau "bitcoin" = crypto.'
         }
       }
-    },
-    {
-      type: 'function',
-      function: {
-        name: 'minta_ringkasan',
-        description: 'Mengambil Ringkasan Bulanan belanja nasabah bulan berjalan: total per kategori dan Status Belanja Hemat, Aman, atau Boros.',
-        parameters: { type: 'object', properties: {} }
-      }
     }
-  ]
+  }
+};
+
+const TOOL_MINTA_LAPORAN = {
+  type: 'function',
+  function: {
+    name: 'minta_laporan',
+    description: 'Mengambil Laporan Portofolio nasabah: modal, nilai terkini, dan untung atau rugi setiap Kepemilikan dari valuasi terakhir.',
+    parameters: { type: 'object', properties: {} }
+  }
+};
+
+const TOOLS = {
+  3: [TOOL_CATAT_PENGELUARAN, TOOL_MINTA_RINGKASAN],
+  4: [TOOL_CATAT_PENGELUARAN, TOOL_MINTA_RINGKASAN, TOOL_MAU_INVESTASI, TOOL_MINTA_LAPORAN]
 };
 
 // null = sesi versi ini tidak memakai tool (definisi tool mengubah prefix, jadi sesi lama tetap tanpa tool).
@@ -111,6 +168,10 @@ export function toolsFor(version) {
   return TOOLS[version] || null;
 }
 
+// Penawaran, Pembelian Demo, dan Laporan Portofolio hanya ada di sesi yang tool-nya memuat mau_investasi (v4 ke atas).
+// Sesi lama tidak mendapat kartu Penawaran, karena model sesi lama tidak punya aturan untuk menjelaskannya.
+export const mendukungInvestasi = (version) => (toolsFor(version) || []).some((t) => t.function.name === 'mau_investasi');
+
 // Satu baris chat_messages -> satu pesan untuk model. Cap waktu memakai created_at agar hasil render ulang identik.
 function renderStored(m) {
   if (m.role === 'user') return { role: 'user', content: `[waktu: ${fmtWaktu(m.created_at)}] ${m.content}` };
```

- [ ] **Step 4: Jalankan semua test**

Run: `npm test`
Expected: PASS, termasuk empat hash v1–v3.

- [ ] **Step 5: Commit**

```bash
git add lib/prompt.js tests/prompt.test.js
git commit -m "feat(prompt): system prompt v4 with mau_investasi and minta_laporan tools"
```

---

### Task 9: Migrasi database Tahap 4

**Files:**
- Create: `supabase/migrations/20261128000001_investasi.sql`

Isi: `institutions` dan `products` (dibaca publik) beserta seed katalog Q3, `product_offers`, `holdings`, `holding_valuations`, view `v_kepemilikan`, notifikasi jenis `dana_darurat_penuh`, fungsi `pindah_kantong`, `beli_produk_demo`, `simulasi_valuasi`, `jalankan_aksi` (kini menjalankan `beli_produk`), dan `reset_demo` (menghapus Penawaran, Kepemilikan, dan valuasi). RLS hanya `select`. Fungsi uang hanya bisa dieksekusi `service_role`. `pending_actions.jenis` sudah mengizinkan `beli_produk` sejak migrasi Tahap 3, jadi tidak diubah.

- [ ] **Step 1: Tulis file migrasi**

```sql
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

-- Pembelian Demo (spec 5.7 langkah 4): Transaksi keluar kategori investasi (bukan belanja), Kepemilikan, valuasi bulan ke-0,
-- dan status Penawaran dibeli, semuanya atomik. Filter Profil Risiko dicek ulang di sini. Mengembalikan id Transaksi.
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
  if p_offer is not null and not exists (select 1 from public.product_offers where id = p_offer and user_id = p_user) then
    raise exception 'PENAWARAN_TIDAK_ADA';
  end if;
  select nama into v_institusi from public.institutions where id = v_produk.institution_id;

  v_tx := public.ingest_transaksi(p_user, 'keluar', p_nominal, 'investasi', v_produk.nama || ' (' || v_institusi || ')', 'Pembelian Demo', null, null);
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
```

- [ ] **Step 2: Cek konsistensi seed dengan `tests/fixtures.js`**

Bandingkan 7 baris `values` dengan `KATALOG`: kode, nama, Institusi, jenis, risiko, minimal, imbal hasil, dan teks disclaimer (bagian khusus + kalimat umum) harus sama. Tidak ada test otomatis untuk SQL; migrasi dijalankan pemilik repo di SQL Editor (Task 17).

- [ ] **Step 3: Commit**

```bash
git add supabase/migrations/20261128000001_investasi.sql
git commit -m "feat(db): catalog, offers, holdings, valuations, and demo purchase functions"
```

---

### Task 10: Helper server (Aksi Tertunda umum, investasi, penawaran, sapaan)

**Files:**
- Modify: `lib/server/http.js`, `lib/server/nasabah.js`
- Create: `lib/server/riwayat.js`, `lib/server/investasi.js`, `lib/server/penawaran.js`, `lib/server/sapaan.js`
- Modify (ganti seluruh isi): `lib/server/aksi.js`

- [ ] **Step 1: Kode error baru dan kolom `kategori`**

```diff
diff --git a/lib/server/http.js b/lib/server/http.js
--- a/lib/server/http.js
+++ b/lib/server/http.js
@@ -11,9 +11,18 @@ const PESAN_DB = {
   GOAL_TIDAK_ADA: [409, 'Salah satu Goal di rencana ini sudah dihapus.'],
   REKENING_TIDAK_ADA: [404, 'Rekening tidak ditemukan.'],
   AKSI_TIDAK_ADA: [404, 'Aksi tidak ditemukan.'],
-  AKSI_SUDAH_DIPUTUSKAN: [409, 'Aksi ini sudah dicatat atau dibatalkan.'],
-  AKSI_KEDALUWARSA: [409, 'Aksi ini sudah kedaluwarsa. Ceritakan lagi pengeluarannya kalau mau dicatat.'],
-  AKSI_TIDAK_DIDUKUNG: [400, 'Jenis aksi ini belum didukung.']
+  AKSI_SUDAH_DIPUTUSKAN: [409, 'Aksi ini sudah dijalankan atau dibatalkan.'],
+  AKSI_KEDALUWARSA: [409, 'Aksi ini sudah kedaluwarsa. Sampaikan lagi ke Agent Nusa kalau masih mau.'],
+  AKSI_TIDAK_DIDUKUNG: [400, 'Jenis aksi ini belum didukung.'],
+  PRODUK_TIDAK_ADA: [404, 'Produk tidak ditemukan.'],
+  PRODUK_DI_ATAS_PROFIL: [409, 'Produk ini melebihi Profil Risiko Anda saat ini.'],
+  NOMINAL_DI_BAWAH_MINIMAL: [409, 'Nominal di bawah minimal pembelian Produk ini.'],
+  PENAWARAN_TIDAK_ADA: [404, 'Penawaran tidak ditemukan.'],
+  KEPEMILIKAN_TIDAK_ADA: [404, 'Kepemilikan tidak ditemukan.'],
+  VALUASI_BENTROK: [409, 'Valuasi bulan ini sedang dibuat. Coba lagi sebentar.'],
+  VALUASI_TIDAK_VALID: [400, 'Nilai valuasi tidak valid.'],
+  KANTONG_TIDAK_VALID: [400, 'Kantong tidak valid.'],
+  SALDO_KANTONG_KURANG: [409, 'Isi Kantong tidak cukup.']
 };
 
 export function failDb(error) {
```

```diff
diff --git a/lib/server/nasabah.js b/lib/server/nasabah.js
--- a/lib/server/nasabah.js
+++ b/lib/server/nasabah.js
@@ -3,7 +3,7 @@ export async function muatKeuangan(admin, userId) {
   const [p, a, t, g, k] = await Promise.all([
     admin.from('profiles').select('nama_panggilan, pekerjaan, tanggal_gajian, profil_risiko, pengeluaran_bulanan_koreksi').eq('user_id', userId).single(),
     admin.from('accounts').select('nomor_akhir').eq('user_id', userId).single(),
-    admin.from('transactions').select('waktu, arah, nominal, pihak, kanal, status, catatan, kategori_belanja').eq('user_id', userId),
+    admin.from('transactions').select('waktu, arah, nominal, kategori, pihak, kanal, status, catatan, kategori_belanja').eq('user_id', userId),
     admin.from('goals').select('id, nama, target, tenggat, is_dana_darurat, kelipatan_target, created_at').eq('user_id', userId),
     admin.from('v_saldo_kantong').select('jenis, goal_id, nama, saldo').eq('user_id', userId)
   ]);
```

- [ ] **Step 2: `lib/server/riwayat.js`**

```js
// Menambahkan satu baris di akhir riwayat Sesi Percakapan (pembaruan atau kartu), lalu menyentuh updated_at sesi.
// Hanya dipanggil di luar putaran tool: baris di antara assistant (tool_calls) dan baris tool merusak urutan prompt.
export const KOLOM_TAMPIL = 'id, role, content, card, created_at';

// Mengembalikan baris yang disimpan (untuk dikirim ke browser), atau melempar error.
export async function tambahBaris(admin, { sessionId, userId, role, content, card = null }) {
  const { data, error } = await admin
    .from('chat_messages')
    .insert({ session_id: sessionId, user_id: userId, role, content, card })
    .select(KOLOM_TAMPIL)
    .single();
  if (error) throw new Error(error.message);
  await admin.from('chat_sessions').update({ updated_at: new Date().toISOString() }).eq('id', sessionId);
  return data;
}
```

- [ ] **Step 3: Ganti seluruh isi `lib/server/aksi.js`**

Perubahan dari Tahap 3: teks pembaruan dipilih per jenis aksi (`catat_pengeluaran` atau `beli_produk`), `judulAksi`, `ubahNominalAksi`, `sebabGagal` (termasuk `PRODUK_DI_ATAS_PROFIL`), dan `jalankanAksi` membaca ulang data aksi supaya nominal hasil edit ikut tertulis di pembaruan.

```js
import { jenisJawaban } from '../konfirmasi';
import { judulPembelian, renderNominalDiubah, renderPembelianBatal, renderPembelianDibeli } from '../pembelian';
import { judulPengeluaran, renderPengeluaranBatal, renderPengeluaranDicatat } from '../pengeluaran';
import { tambahBaris } from './riwayat';

// Aksi Tertunda (ADR 0007). Uang berubah hanya lewat jalankan_aksi setelah Nasabah mengonfirmasi.
// Jenis: catat_pengeluaran (Tahap 3) dan beli_produk (Pembelian Demo, Tahap 4).
export const KOLOM_AKSI = 'id, user_id, session_id, jenis, data, status, kedaluwarsa_at';

const TEKS = {
  catat_pengeluaran: { judul: judulPengeluaran, batal: renderPengeluaranBatal, jalan: renderPengeluaranDicatat },
  beli_produk: { judul: judulPembelian, batal: renderPembelianBatal, jalan: renderPembelianDibeli }
};
const teks = (aksi) => TEKS[aksi.jenis] || TEKS.catat_pengeluaran;

export const judulAksi = (aksi) => teks(aksi).judul(aksi.data);

export const kedaluwarsa = (aksi, now = new Date()) => new Date(aksi.kedaluwarsa_at) <= now;

export async function aksiMenunggu(admin, sessionId) {
  const { data } = await admin.from('pending_actions').select(KOLOM_AKSI).eq('session_id', sessionId).eq('status', 'menunggu').maybeSingle();
  return data || null;
}

// Pesan pembaruan di akhir sesi. Mengembalikan barisnya (untuk dikirim ke browser) atau null jika gagal.
async function tambahPembaruan(admin, aksi, content) {
  try {
    return await tambahBaris(admin, { sessionId: aksi.session_id, userId: aksi.user_id, role: 'pembaruan', content });
  } catch (e) {
    console.error('[aksi] pesan pembaruan gagal disimpan:', e && e.message);
    return null;
  }
}

// sebab: 'nasabah' | 'topik_lain' | 'kedaluwarsa' | 'saldo_kurang' | 'diganti' | 'di_atas_profil'. Mengembalikan baris pembaruan,
// atau null jika aksi sudah diputuskan di tempat lain (tombol di tab lain) sehingga tidak ada yang dibatalkan.
export async function batalkanAksi(admin, aksi, sebab) {
  const now = new Date().toISOString();
  const { data } = await admin.from('pending_actions').update({ status: 'batal', diputuskan_at: now }).eq('id', aksi.id).eq('status', 'menunggu').select('id');
  if (!data || !data.length) return null;
  return tambahPembaruan(admin, aksi, teks(aksi).batal(aksi.data, sebab, now));
}

// Menjalankan aksi (error dari Postgres dilempar apa adanya untuk failDb). Mengembalikan baris pembaruan.
// Data dibaca ulang dulu, supaya nominal Pembelian Demo yang baru diedit di kartu ikut tertulis di pembaruan.
export async function jalankanAksi(admin, aksi) {
  const { error } = await admin.rpc('jalankan_aksi', { p_user: aksi.user_id, p_aksi: aksi.id });
  if (error) throw new Error(error.message);
  // Uang sudah berubah: kegagalan membaca data hanya menghilangkan kalimat saldo di pembaruan.
  const [{ data: saldo }, { data: terbaru }] = await Promise.all([
    admin.from('v_saldo_bebas').select('saldo_bebas').eq('user_id', aksi.user_id).maybeSingle(),
    admin.from('pending_actions').select('data').eq('id', aksi.id).maybeSingle()
  ]);
  const data = (terbaru && terbaru.data) || aksi.data;
  return tambahPembaruan(admin, aksi, teks(aksi).jalan(data, saldo ? Number(saldo.saldo_bebas) : null, new Date().toISOString()));
}

// Nasabah mengubah nominal Pembelian Demo di kartu. Baris kartu lama tidak diubah (prefix cache); nominal baru
// dicatat sebagai pesan pembaruan. Mengembalikan data aksi terbaru, atau null jika aksi sudah tidak menunggu.
export async function ubahNominalAksi(admin, aksi, nominal) {
  const data = { ...aksi.data, nominal };
  const { data: rows } = await admin.from('pending_actions').update({ data }).eq('id', aksi.id).eq('status', 'menunggu').select('id');
  if (!rows || !rows.length) return null;
  await tambahPembaruan(admin, aksi, renderNominalDiubah(data, new Date().toISOString()));
  return data;
}

// Kode error Postgres yang berarti aksi harus dibatalkan (bukan sekadar gagal sementara).
export function sebabGagal(msg) {
  if (msg.includes('SALDO_BEBAS_KURANG')) return 'saldo_kurang';
  if (msg.includes('AKSI_KEDALUWARSA')) return 'kedaluwarsa';
  if (msg.includes('PRODUK_DI_ATAS_PROFIL')) return 'di_atas_profil';
  return null;
}

// Jawaban Nasabah di giliran berikutnya: "ya" menjalankan aksi, selain itu membatalkannya (spec 5.5).
// Mengembalikan baris pembaruan yang disisipkan, atau null.
export async function putuskanDariJawaban(admin, aksi, pesan) {
  if (kedaluwarsa(aksi)) return batalkanAksi(admin, aksi, 'kedaluwarsa');
  const jawaban = jenisJawaban(pesan);
  if (jawaban !== 'ya') return batalkanAksi(admin, aksi, jawaban === 'tidak' ? 'nasabah' : 'topik_lain');
  try {
    return await jalankanAksi(admin, aksi);
  } catch (e) {
    const msg = (e && e.message) || '';
    const sebab = sebabGagal(msg);
    if (sebab) return batalkanAksi(admin, aksi, sebab);
    if (!msg.includes('AKSI_SUDAH_DIPUTUSKAN')) console.error('[aksi] gagal dijalankan:', msg);
    return null;
  }
}
```

- [ ] **Step 4: `lib/server/investasi.js`**

```js
import { pengeluaranBulanan } from '../keuangan';
import { dataPembelian } from '../pembelian';
import { hitungLaporan } from '../portofolio';
import { muatKeuangan } from './nasabah';

// Data untuk Penawaran, Pembelian Demo, dan Laporan Portofolio (spec 5.4, 5.7). Angka dihitung lib/investasi.js dan
// lib/portofolio.js; file ini hanya membaca dan menulis database dengan klien service role.

const KOLOM_PRODUK = 'id, kode, nama, jenis, risiko, minimal_nominal, imbal_hasil_indikatif, disclaimer, urutan, institutions(nama)';
const keProduk = (p) => ({
  id: p.id,
  kode: p.kode,
  nama: p.nama,
  institusi: p.institutions ? p.institutions.nama : '',
  jenis: p.jenis,
  risiko: Number(p.risiko),
  minimal_nominal: Number(p.minimal_nominal),
  imbal_hasil_indikatif: p.imbal_hasil_indikatif,
  disclaimer: p.disclaimer,
  urutan: Number(p.urutan)
});

export async function muatKatalog(admin) {
  const { data, error } = await admin.from('products').select(KOLOM_PRODUK).order('urutan');
  if (error) throw new Error(error.message);
  return data.map(keProduk);
}

export async function muatProduk(admin, productId) {
  const { data, error } = await admin.from('products').select(KOLOM_PRODUK).eq('id', productId).maybeSingle();
  if (error) throw new Error(error.message);
  return data ? keProduk(data) : null;
}

// Bahan nominal saran dan filter: Profil Risiko, sakelar penawaran, Saldo Bebas, Pengeluaran Bulanan, dan pos Investasi
// Rencana terakhir yang diterapkan (null jika belum ada).
export async function muatKonteksInvestasi(admin, userId, now = new Date()) {
  const [d, { data: prof, error: pErr }, { data: saldo, error: sErr }, { data: plan, error: rErr }] = await Promise.all([
    muatKeuangan(admin, userId),
    admin.from('profiles').select('profil_risiko, tawaran_proaktif').eq('user_id', userId).single(),
    admin.from('v_saldo_bebas').select('saldo_bebas').eq('user_id', userId).single(),
    admin
      .from('allocation_plans')
      .select('rincian')
      .eq('user_id', userId)
      .eq('status', 'diterapkan')
      .order('diputuskan_at', { ascending: false })
      .limit(1)
      .maybeSingle()
  ]);
  const err = pErr || sErr || rErr;
  if (err) throw new Error(err.message);
  const pos = plan ? plan.rincian.pos.find((p) => p.kunci === 'investasi') : null;
  return {
    profil: prof.profil_risiko || null,
    tawaranProaktif: prof.tawaran_proaktif,
    saldoBebas: Number(saldo.saldo_bebas),
    pengeluaranBulanan: pengeluaranBulanan(d.transactions, d.profile.pengeluaran_bulanan_koreksi, now),
    posInvestasi: plan ? Number(pos ? pos.nominal : 0) : null
  };
}

// Membuat Aksi Tertunda Pembelian Demo. Pemanggil sudah memastikan tidak ada aksi lain yang menunggu di sesi ini.
export async function siapkanPembelian(admin, { userId, sessionId, produk, saran, offerId }) {
  const data = dataPembelian(produk, saran, offerId);
  const { data: aksi, error } = await admin
    .from('pending_actions')
    .insert({ user_id: userId, session_id: sessionId, jenis: 'beli_produk', data })
    .select('id, data')
    .single();
  if (error) throw new Error(error.message);
  return aksi;
}

// Penawaran yang ditanya Nasabah sendiri (Momen 1): tidak dihitung batas mingguan.
export async function catatPenawaranDitanya(admin, { userId, sessionId, productId }) {
  const { data, error } = await admin
    .from('product_offers')
    .insert({ user_id: userId, session_id: sessionId, product_id: productId, momen: 'ditanya' })
    .select('id')
    .single();
  if (error) throw new Error(error.message);
  return data;
}

// Laporan Portofolio dari valuasi terakhir (v_kepemilikan). null jika belum ada Kepemilikan.
export async function muatLaporan(admin, userId, now = new Date()) {
  const { data, error } = await admin
    .from('v_kepemilikan')
    .select('holding_id, nama_produk, institusi, jenis, modal, nilai_terkini, bulan_ke, created_at')
    .eq('user_id', userId);
  if (error) throw new Error(error.message);
  if (!data.length) return null;
  return hitungLaporan({ kepemilikan: data, now });
}
```

- [ ] **Step 5: `lib/server/penawaran.js`**

```js
import { bolehTawaranProaktif, pilihProduk } from '../investasi';
import { renderKartuPenawaran } from '../pembelian';
import { mendukungInvestasi } from '../prompt';
import { muatKatalog } from './investasi';
import { tambahBaris } from './riwayat';

// Penawaran tanpa diminta (Momen Penawaran 2, 3, 4; spec 5.4). Server yang memutuskan kapan kartu Penawaran muncul
// (ADR 0004): sakelar tawaran_proaktif, batas 1 per 7 hari, dan filter Profil Risiko dicek di sini.

// Membuat baris product_offers jika lolos sakelar dan batas mingguan. sessionId boleh null (Momen 3: diisi saat notifikasi dibuka).
// Mengembalikan { ok: true, offer, produk } atau { ok: false, alasan: 'dimatikan' | 'batas_mingguan' }.
export async function buatPenawaran(admin, { userId, sessionId = null, momen, now = new Date() }) {
  const [{ data: prof, error: pErr }, { data: terakhir, error: tErr }] = await Promise.all([
    admin.from('profiles').select('profil_risiko, tawaran_proaktif').eq('user_id', userId).single(),
    admin.from('product_offers').select('created_at').eq('user_id', userId).neq('momen', 'ditanya').order('created_at', { ascending: false }).limit(1).maybeSingle()
  ]);
  if (pErr || tErr) throw new Error((pErr || tErr).message);
  const gerbang = bolehTawaranProaktif({ tawaranProaktif: prof.tawaran_proaktif, terakhir: terakhir ? terakhir.created_at : null, now });
  if (!gerbang.boleh) return { ok: false, alasan: gerbang.alasan };

  const { produk } = pilihProduk({ katalog: await muatKatalog(admin), profil: prof.profil_risiko || null });
  const { data: offer, error } = await admin
    .from('product_offers')
    .insert({ user_id: userId, session_id: sessionId, product_id: produk.id, momen })
    .select('id, momen, created_at')
    .single();
  if (error) throw new Error(error.message);
  return { ok: true, offer, produk };
}

// Menyisipkan kartu Penawaran di akhir sesi. Teks kartu dibekukan saat ini (ADR 0003).
export function sisipkanKartuPenawaran(admin, { userId, sessionId, offer, produk }) {
  return tambahBaris(admin, {
    sessionId,
    userId,
    role: 'kartu',
    content: renderKartuPenawaran(produk, offer.momen, offer.created_at),
    card: { jenis: 'penawaran', offer_id: offer.id }
  });
}

// Momen 2 dan 4: penawaran di sesi yang sedang berjalan. Hanya sesi v4 (sesi lama tidak punya aturan Penawaran).
// Mengembalikan baris kartu yang disisipkan, atau null jika tidak ada penawaran.
export async function tawarkanDiSesi(admin, { userId, sessionId, versi, momen }) {
  if (!mendukungInvestasi(versi)) return null;
  const t = await buatPenawaran(admin, { userId, sessionId, momen });
  if (!t.ok) return null;
  try {
    return await sisipkanKartuPenawaran(admin, { userId, sessionId, offer: t.offer, produk: t.produk });
  } catch (e) {
    // Penawaran tanpa kartu tidak boleh menghabiskan jatah mingguan.
    await admin.from('product_offers').delete().eq('id', t.offer.id);
    throw e;
  }
}
```

- [ ] **Step 6: `lib/server/sapaan.js`**

Dipindah dari `app/api/notifications/[id]/open/route.js` (Task 13 memakainya untuk Gajian dan Dana Darurat penuh).

```js
import { buildPromptMessages, toolsFor } from '../prompt';
import { netraSiap, panggilNetra } from './netra';

// Sapaan agent di sesi yang dimulai agent (Notifikasi Gajian, Dana Darurat penuh). Kartu sudah disimpan lebih dulu,
// karena model butuh isi kartu untuk menyapa. Jika gagal, sesi tetap berisi kartu dan Nasabah bisa langsung bertanya.
export async function sapaAgent(admin, { sessionId, userId, tag }) {
  if (!netraSiap()) return;
  try {
    const { data: s } = await admin.from('chat_sessions').select('id, snapshot, system_prompt_version').eq('id', sessionId).single();
    const { data: rows } = await admin.from('chat_messages').select('id, role, content, tool, created_at').eq('session_id', sessionId).order('id');
    const res = await panggilNetra(buildPromptMessages({ session: s, history: rows }), {
      maxTokens: 400,
      signal: AbortSignal.timeout(25000),
      tools: toolsFor(s.system_prompt_version)
    });
    if (!res.ok) {
      console.error(`[${tag}] sapaan gagal: HTTP`, res.status);
      return;
    }
    const j = await res.json();
    const text = j && j.choices && j.choices[0] && j.choices[0].message && j.choices[0].message.content;
    if (text && text.trim()) {
      await admin.from('chat_messages').insert({ session_id: sessionId, user_id: userId, role: 'assistant', content: text, usage: j.usage || null });
    }
  } catch (e) {
    console.error(`[${tag}] sapaan gagal:`, e && e.message);
  }
}
```

- [ ] **Step 7: Test dan build**

Run: `npm test` lalu `npm run build`
Expected: PASS dan build berhasil (route Tahap 3 yang memakai `aksi.js` tetap kompatibel: `KOLOM_AKSI`, `aksiMenunggu`, `batalkanAksi`, `jalankanAksi`, `kedaluwarsa`, `putuskanDariJawaban` masih diekspor).

- [ ] **Step 8: Commit**

```bash
git add lib/server/http.js lib/server/nasabah.js lib/server/riwayat.js lib/server/aksi.js lib/server/investasi.js lib/server/penawaran.js lib/server/sapaan.js
git commit -m "feat(server): generic pending actions, investment data, offer gate, and agent greeting helpers"
```

---

### Task 11: Tool `mau_investasi` dan `minta_laporan`, serta Momen 4 di `/api/chat`

**Files:**
- Modify (ganti seluruh isi): `lib/server/alat.js`
- Modify: `app/api/chat/route.js`

- [ ] **Step 1: Ganti seluruh isi `lib/server/alat.js`**

`catatPengeluaran` tetap sama, hanya pembatalan diam-diam aksi lama dipindah ke `batalkanAksiLamaDiam` dan memakai `judulAksi` (aksi lama bisa Pembelian Demo). `mintaRingkasan` memberi sinyal `tawarkan: 'ringkasan_sehat'` jika status bukan Boros.

```js
import { periksaPengeluaran, renderKartuPengeluaran } from '../pengeluaran';
import { renderRingkasan } from '../ringkasan';
import { rp } from '../format';
import { nominalSaran, pilihProduk } from '../investasi';
import { renderKartuPembelian, teksBelumDisarankan, teksCatatanProfil } from '../pembelian';
import { renderLaporan } from '../portofolio';
import { muatRingkasan } from './ringkasan';
import { aksiMenunggu, judulAksi } from './aksi';
import { catatPenawaranDitanya, muatKatalog, muatKonteksInvestasi, muatLaporan, siapkanPembelian } from './investasi';

// Menjalankan satu panggilan tool (ADR 0006): tool hanya mengenali niat dan mengambil data. Server yang memvalidasi,
// menyiapkan Aksi Tertunda, dan menghitung angka. Hasil: { content: string JSON (hasil tool), card: object | null,
// tawarkan?: momen Penawaran yang boleh disisipkan route setelah baris tool }.
// ctx: { userId, sessionId, pesan } dengan pesan = pesan Nasabah giliran ini.

const hasil = (obj, card = null, extra = {}) => ({ content: JSON.stringify(obj), card, ...extra });

export const hasilGagal = () => hasil({ status: 'gagal', instruksi: 'Sampaikan bahwa sistem sedang gangguan dan minta nasabah mencoba lagi sebentar lagi.' });

// Paling banyak satu Aksi Tertunda per sesi: sisa aksi lama (jika ada) dibatalkan di sini tanpa baris PEMBARUAN.
// batalkanAksi tidak dipakai karena alat berjalan setelah penanda balasan (assistant, berisi tool_calls) dipesan
// dan sebelum baris hasil tool disisipkan: baris PEMBARUAN baru akan mendapat id di antara keduanya dan memutus
// urutan wajib "assistant tool_calls langsung diikuti pesan tool" saat prompt disusun. Sebagai gantinya, pembatalan
// dilaporkan ke model lewat field `aksi_lama_dibatalkan` di hasil tool.
async function batalkanAksiLamaDiam(admin, sessionId) {
  const lama = await aksiMenunggu(admin, sessionId);
  await admin.from('pending_actions').update({ status: 'batal', diputuskan_at: new Date().toISOString() }).eq('session_id', sessionId).eq('status', 'menunggu');
  return lama && lama.data ? judulAksi(lama) : null;
}

async function catatPengeluaran(admin, ctx, call) {
  const cek = periksaPengeluaran(call.arguments, ctx.pesan);
  if (!cek.ok && cek.alasan === 'nominal_tidak_disebut') {
    return hasil({ status: 'nominal_tidak_disebut', instruksi: 'Nominal itu tidak disebut nasabah. Tanyakan berapa nominalnya dan jangan menebak.' });
  }
  if (!cek.ok) return hasil({ status: 'data_kurang', instruksi: 'Tanyakan barang dan nominal pengeluarannya.' });

  const { data: saldo } = await admin.from('v_saldo_bebas').select('saldo_bebas').eq('user_id', ctx.userId).maybeSingle();
  if (saldo && Number(saldo.saldo_bebas) < cek.data.nominal) {
    return hasil({ status: 'saldo_bebas_kurang', saldo_bebas: rp(saldo.saldo_bebas), instruksi: 'Sampaikan bahwa Saldo Bebas tidak cukup untuk mencatat pengeluaran ini.' });
  }

  const lama = await batalkanAksiLamaDiam(admin, ctx.sessionId);
  const { data: aksi, error } = await admin
    .from('pending_actions')
    .insert({ user_id: ctx.userId, session_id: ctx.sessionId, jenis: 'catat_pengeluaran', data: cek.data })
    .select('id')
    .single();
  if (error) throw new Error(error.message);
  const info = { status: 'menunggu_konfirmasi', kartu: renderKartuPengeluaran(cek.data) };
  if (lama) info.aksi_lama_dibatalkan = lama;
  return hasil(info, { jenis: 'pengeluaran', action_id: aksi.id });
}

async function mintaRingkasan(admin, ctx) {
  const r = await muatRingkasan(admin, ctx.userId);
  // Momen Penawaran 4 (ringkasan sehat): route menyisipkan kartu Penawaran setelah baris tool jika lolos batas.
  return hasil({ status: 'ok', kartu: renderRingkasan(r) }, { jenis: 'ringkasan', data: r }, r.status === 'boros' ? {} : { tawarkan: 'ringkasan_sehat' });
}

// Momen Penawaran 1: Nasabah bertanya sendiri (spec 5.7). Produk dan nominal saran dipilih kode (lib/investasi.js).
async function mauInvestasi(admin, ctx, call) {
  let jenis = null;
  try {
    const a = JSON.parse(call.arguments || '{}');
    if (a && typeof a.jenis_produk === 'string') jenis = a.jenis_produk;
  } catch {
    /* argumen rusak = tanpa jenis */
  }
  const [katalog, k] = await Promise.all([muatKatalog(admin), muatKonteksInvestasi(admin, ctx.userId)]);
  const pilihan = pilihProduk({ katalog, profil: k.profil, jenis });
  const produk = pilihan.produk;
  const catatan = teksCatatanProfil(pilihan, k.profil);
  const saran = nominalSaran({ saldoBebas: k.saldoBebas, pengeluaranBulanan: k.pengeluaranBulanan, posInvestasi: k.posInvestasi, minimal: produk.minimal_nominal });
  if (!saran.ok) {
    const info = {
      status: 'belum_disarankan',
      produk: `${produk.nama} (${produk.institusi})`,
      alasan: teksBelumDisarankan(saran.alasan),
      instruksi: 'Jelaskan alasan ini dengan sopan, jangan menyarankan nominal, dan sarankan mengisi Dana Darurat atau menunggu Gaji berikutnya.'
    };
    if (catatan) info.catatan_profil = catatan;
    return hasil(info);
  }

  const lama = await batalkanAksiLamaDiam(admin, ctx.sessionId);
  const offer = await catatPenawaranDitanya(admin, { userId: ctx.userId, sessionId: ctx.sessionId, productId: produk.id });
  const aksi = await siapkanPembelian(admin, { userId: ctx.userId, sessionId: ctx.sessionId, produk, saran, offerId: offer.id });
  const info = { status: 'menunggu_konfirmasi', kartu: renderKartuPembelian(aksi.data) };
  if (catatan) info.catatan_profil = catatan;
  if (lama) info.aksi_lama_dibatalkan = lama;
  return hasil(info, { jenis: 'pembelian', action_id: aksi.id });
}

async function mintaLaporan(admin, ctx) {
  const l = await muatLaporan(admin, ctx.userId);
  if (!l) return hasil({ status: 'kosong', instruksi: 'Nasabah belum punya Kepemilikan. Sampaikan itu, lalu tawarkan untuk bertanya tentang investasi jika ingin.' });
  return hasil({ status: 'ok', kartu: renderLaporan(l) }, { jenis: 'laporan', data: l });
}

// pertama: hanya panggilan pertama di satu giliran yang dijalankan.
export async function jalankanAlat(admin, ctx, call, { pertama }) {
  if (!pertama) return hasil({ status: 'diabaikan', instruksi: 'Hanya satu permintaan yang diproses per giliran.' });
  if (call.name === 'catat_pengeluaran') return catatPengeluaran(admin, ctx, call);
  if (call.name === 'minta_ringkasan') return mintaRingkasan(admin, ctx);
  if (call.name === 'mau_investasi') return mauInvestasi(admin, ctx, call);
  if (call.name === 'minta_laporan') return mintaLaporan(admin, ctx);
  return hasil({ status: 'tidak_dikenal' });
}
```

- [ ] **Step 2: Sisipkan kartu Penawaran Momen 4 di `app/api/chat/route.js`**

Kartu disisipkan **setelah** baris tool tersimpan dan **sebelum** penanda putaran kedua, sehingga urutan "assistant tool_calls lalu tool" tetap utuh dan model putaran kedua langsung melihat KARTU PENAWARAN.

```diff
diff --git a/app/api/chat/route.js b/app/api/chat/route.js
--- a/app/api/chat/route.js
+++ b/app/api/chat/route.js
@@ -5,6 +5,7 @@
 // Tahap 3: jawaban Nasabah atas Aksi Tertunda diputuskan lebih dulu (ADR 0007). Jika model memanggil tool (ADR 0006),
 // server menjalankannya, menyimpan hasil dan kartunya, lalu memanggil model sekali lagi untuk menjelaskan kartu.
 // Baris yang disisipkan server di tengah giliran dikirim ke browser sebagai event `data: {"nusa":{"pesan":...}}`.
+// Tahap 4: jika ringkasan berstatus Hemat atau Aman, kartu Penawaran (Momen 4) disisipkan setelah baris tool.
 // API key Netra hanya ada di env server.
 
 import { getUser } from '../../../lib/supabase/server';
@@ -15,6 +16,7 @@ import { fail } from '../../../lib/server/http';
 import { gagalNetra, netraSiap, panggilNetra } from '../../../lib/server/netra';
 import { aksiMenunggu, putuskanDariJawaban } from '../../../lib/server/aksi';
 import { hasilGagal, jalankanAlat } from '../../../lib/server/alat';
+import { tawarkanDiSesi } from '../../../lib/server/penawaran';
 
 export const runtime = 'nodejs';
 export const dynamic = 'force-dynamic';
@@ -210,6 +212,17 @@ export async function POST(req) {
         }
         for (const row of [...toolRows].sort((a, b) => a.id - b.id)) if (row.card) kirim(sse({ nusa: { pesan: row } }));
 
+        // Momen Penawaran 4 (ringkasan sehat). Kartu Penawaran adalah pesan system setelah baris tool, jadi urutan
+        // "assistant tool_calls lalu tool" tetap utuh. Kegagalan penawaran tidak boleh menggagalkan giliran.
+        if (hasilAlat[0] && hasilAlat[0].tawarkan) {
+          try {
+            const row = await tawarkanDiSesi(admin, { userId: user.id, sessionId, versi: session.system_prompt_version, momen: hasilAlat[0].tawarkan });
+            if (row) kirim(sse({ nusa: { pesan: row } }));
+          } catch (e) {
+            console.error('[api/chat] penawaran gagal:', e && e.message);
+          }
+        }
+
         // Putaran 2: agent menjelaskan kartu. Penanda kedua dipesan sebelum stream.
         const { data: ph2 } = await admin.from('chat_messages').insert({ session_id: sessionId, user_id: user.id, role: 'assistant', content: '' }).select('id').single();
         let r2 = { text: '', usage: null, error: true };
```

- [ ] **Step 3: Test dan build**

Run: `npm test` lalu `npm run build`
Expected: PASS dan build berhasil.

- [ ] **Step 4: Commit**

```bash
git add lib/server/alat.js app/api/chat/route.js
git commit -m "feat(chat): mau_investasi and minta_laporan tools, healthy summary offer"
```

---

### Task 12: Endpoint Aksi Tertunda Pembelian Demo dan tombol Tertarik

**Files:**
- Create: `app/api/actions/[id]/route.js`
- Modify (ganti seluruh isi): `app/api/actions/[id]/confirm/route.js`
- Modify: `app/api/actions/[id]/cancel/route.js`
- Create: `app/api/offers/[id]/click/route.js`

- [ ] **Step 1: `PATCH /api/actions/:id`**

```js
import { getUser } from '../../../../lib/supabase/server';
import { createAdminClient } from '../../../../lib/supabase/admin';
import { periksaNominalBeli } from '../../../../lib/investasi';
import { fail } from '../../../../lib/server/http';
import { KOLOM_AKSI, batalkanAksi, kedaluwarsa, ubahNominalAksi } from '../../../../lib/server/aksi';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

// PATCH { nominal }: Nasabah mengubah nominal Pembelian Demo di kartu (spec bagian 9). Divalidasi minimal pembelian
// dan Saldo Bebas, dibulatkan ke bawah ke kelipatan 1.000. Uang belum berubah; pembelian tetap menunggu Beli atau "ya".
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

  const { data: saldo } = await admin.from('v_saldo_bebas').select('saldo_bebas').eq('user_id', user.id).maybeSingle();
  const cek = periksaNominalBeli({ nominal, minimal: aksi.data.minimal, saldoBebas: saldo ? Number(saldo.saldo_bebas) : null });
  if (!cek.ok) return fail(400, cek.pesan);
  if (cek.nominal === Number(aksi.data.nominal)) return Response.json({ action: { id, nominal: cek.nominal } });

  const data = await ubahNominalAksi(admin, aksi, cek.nominal);
  if (!data) return fail(409, 'Aksi ini sudah dijalankan atau dibatalkan.');
  return Response.json({ action: { id, nominal: data.nominal } });
}
```

- [ ] **Step 2: Ganti seluruh isi `app/api/actions/[id]/confirm/route.js`**

```js
import { getUser } from '../../../../../lib/supabase/server';
import { createAdminClient } from '../../../../../lib/supabase/admin';
import { fail, failDb } from '../../../../../lib/server/http';
import { KOLOM_AKSI, batalkanAksi, jalankanAksi, kedaluwarsa, sebabGagal } from '../../../../../lib/server/aksi';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

// Tombol Catat di kartu Catatan Pengeluaran dan tombol Beli di kartu Pembelian Demo (ADR 0007).
export async function POST(_req, { params }) {
  const { id } = await params;
  const { user } = await getUser();
  if (!user) return fail(401, 'Silakan masuk dulu.');
  const admin = createAdminClient();
  const { data: aksi } = await admin.from('pending_actions').select(KOLOM_AKSI).eq('id', id).maybeSingle();
  if (!aksi || aksi.user_id !== user.id) return fail(404, 'Aksi tidak ditemukan.');
  if (aksi.status !== 'menunggu') return fail(409, 'Aksi ini sudah dijalankan atau dibatalkan.');
  if (kedaluwarsa(aksi)) {
    await batalkanAksi(admin, aksi, 'kedaluwarsa');
    return fail(409, 'Aksi ini sudah kedaluwarsa. Sampaikan lagi ke Agent Nusa kalau masih mau.');
  }
  try {
    await jalankanAksi(admin, aksi);
  } catch (e) {
    const sebab = sebabGagal((e && e.message) || '');
    if (sebab) await batalkanAksi(admin, aksi, sebab);
    return failDb(e);
  }
  return Response.json({ action: { id, status: 'dijalankan' } });
}
```

- [ ] **Step 3: Pesan umum di tombol Batal**

```diff
diff --git a/app/api/actions/[id]/cancel/route.js b/app/api/actions/[id]/cancel/route.js
--- a/app/api/actions/[id]/cancel/route.js
+++ b/app/api/actions/[id]/cancel/route.js
@@ -6,7 +6,7 @@ import { KOLOM_AKSI, batalkanAksi } from '../../../../../lib/server/aksi';
 export const runtime = 'nodejs';
 export const dynamic = 'force-dynamic';
 
-// Tombol Batal di kartu Catatan Pengeluaran.
+// Tombol Batal di kartu Catatan Pengeluaran dan kartu Pembelian Demo.
 export async function POST(_req, { params }) {
   const { id } = await params;
   const { user } = await getUser();
@@ -14,12 +14,12 @@ export async function POST(_req, { params }) {
   const admin = createAdminClient();
   const { data: aksi } = await admin.from('pending_actions').select(KOLOM_AKSI).eq('id', id).maybeSingle();
   if (!aksi || aksi.user_id !== user.id) return fail(404, 'Aksi tidak ditemukan.');
-  if (aksi.status !== 'menunggu') return fail(409, 'Aksi ini sudah dicatat atau dibatalkan.');
+  if (aksi.status !== 'menunggu') return fail(409, 'Aksi ini sudah dijalankan atau dibatalkan.');
   const row = await batalkanAksi(admin, aksi, 'nasabah');
   if (!row) {
     // Status sudah berubah di antara pembacaan dan update (tab lain), atau pesan pembaruan gagal disimpan.
     const { data: now } = await admin.from('pending_actions').select('status').eq('id', id).maybeSingle();
-    if (!now || now.status !== 'batal') return fail(409, 'Aksi ini sudah dicatat atau dibatalkan.');
+    if (!now || now.status !== 'batal') return fail(409, 'Aksi ini sudah dijalankan atau dibatalkan.');
   }
   return Response.json({ action: { id, status: 'batal' } });
 }
```

- [ ] **Step 4: `POST /api/offers/:id/click`**

```js
import { getUser } from '../../../../../lib/supabase/server';
import { createAdminClient } from '../../../../../lib/supabase/admin';
import { nominalSaran, produkBoleh } from '../../../../../lib/investasi';
import { renderTertarik, renderTertarikBelum, teksBelumDisarankan } from '../../../../../lib/pembelian';
import { mendukungInvestasi } from '../../../../../lib/prompt';
import { fail } from '../../../../../lib/server/http';
import { aksiMenunggu, batalkanAksi } from '../../../../../lib/server/aksi';
import { muatKonteksInvestasi, muatProduk, siapkanPembelian } from '../../../../../lib/server/investasi';
import { tambahBaris } from '../../../../../lib/server/riwayat';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

// Tombol Tertarik di kartu Penawaran (spec 5.4, keputusan Q5). Status Penawaran menjadi diklik, lalu server menyiapkan
// Aksi Tertunda Pembelian Demo dengan nominal saran dan menyisipkan kartunya di sesi yang sama. Uang belum berubah:
// pembelian baru terjadi setelah Nasabah menekan Beli atau menjawab "ya".
export async function POST(_req, { params }) {
  const { id } = await params;
  const { user } = await getUser();
  if (!user) return fail(401, 'Silakan masuk dulu.');
  const admin = createAdminClient();

  const { data: offer } = await admin.from('product_offers').select('id, user_id, product_id, session_id, status').eq('id', id).maybeSingle();
  if (!offer || offer.user_id !== user.id) return fail(404, 'Penawaran tidak ditemukan.');
  if (offer.status === 'dibeli') return fail(409, 'Produk dari penawaran ini sudah dibeli.');
  if (!offer.session_id) return fail(409, 'Penawaran ini belum ada di percakapan. Buka notifikasinya dulu.');
  const { data: session } = await admin.from('chat_sessions').select('id, user_id, system_prompt_version').eq('id', offer.session_id).maybeSingle();
  if (!session || session.user_id !== user.id) return fail(404, 'Percakapan untuk penawaran ini tidak ditemukan.');
  if (!mendukungInvestasi(session.system_prompt_version)) return fail(409, 'Percakapan ini belum mendukung Pembelian Demo. Tekan "Chat baru".');

  // Klik ganda: aksi dari penawaran ini yang masih menunggu dikembalikan apa adanya.
  const lama = await aksiMenunggu(admin, session.id);
  if (lama && lama.jenis === 'beli_produk' && lama.data && lama.data.offer_id === offer.id) {
    return Response.json({ status: 'menunggu', action: { id: lama.id } });
  }

  let produk;
  let konteks;
  try {
    [produk, konteks] = await Promise.all([muatProduk(admin, offer.product_id), muatKonteksInvestasi(admin, user.id)]);
  } catch (e) {
    return fail(500, (e && e.message) || 'Data Penawaran gagal dimuat.');
  }
  if (!produk) return fail(404, 'Produk tidak ditemukan.');
  if (!produkBoleh(produk, konteks.profil)) return fail(409, 'Produk ini sudah tidak sesuai Profil Risiko Anda saat ini.');

  const now = new Date().toISOString();
  await admin.from('product_offers').update({ status: 'diklik', diklik_at: now }).eq('id', offer.id).eq('status', 'ditampilkan');

  const saran = nominalSaran({ saldoBebas: konteks.saldoBebas, pengeluaranBulanan: konteks.pengeluaranBulanan, posInvestasi: konteks.posInvestasi, minimal: produk.minimal_nominal });
  if (!saran.ok) {
    try {
      await tambahBaris(admin, { sessionId: session.id, userId: user.id, role: 'pembaruan', content: renderTertarikBelum(produk, saran.alasan, now) });
    } catch (e) {
      console.error('[offers/click] pembaruan gagal disimpan:', e && e.message);
    }
    return Response.json({ status: 'belum_disarankan', pesan: teksBelumDisarankan(saran.alasan) });
  }

  // Paling banyak satu Aksi Tertunda per sesi. Di luar giliran chat, pembatalan boleh memakai baris PEMBARUAN.
  if (lama) await batalkanAksi(admin, lama, 'diganti');
  let aksi;
  try {
    aksi = await siapkanPembelian(admin, { userId: user.id, sessionId: session.id, produk, saran, offerId: offer.id });
  } catch (e) {
    return fail(409, 'Masih ada aksi lain yang menunggu di percakapan ini. Coba lagi.');
  }
  try {
    await tambahBaris(admin, {
      sessionId: session.id,
      userId: user.id,
      role: 'kartu',
      content: renderTertarik(aksi.data, now),
      card: { jenis: 'pembelian', action_id: aksi.id }
    });
  } catch (e) {
    // Aksi tanpa kartu tidak bisa dikonfirmasi dari UI: batalkan diam-diam.
    await admin.from('pending_actions').update({ status: 'batal', diputuskan_at: new Date().toISOString() }).eq('id', aksi.id).eq('status', 'menunggu');
    return fail(500, (e && e.message) || 'Kartu Pembelian Demo gagal disimpan.');
  }
  return Response.json({ status: 'menunggu', action: { id: aksi.id } });
}
```

- [ ] **Step 5: Test dan build**

Run: `npm test` lalu `npm run build`
Expected: PASS, dan daftar route build memuat `/api/actions/[id]` serta `/api/offers/[id]/click`.

- [ ] **Step 6: Commit**

```bash
git add "app/api/actions" "app/api/offers"
git commit -m "feat(api): edit demo purchase amount, buy and cancel, interested button"
```

---

### Task 13: Momen 2, notifikasi Dana Darurat penuh (Momen 3), dan tombol Panel Demo

**Files:**
- Modify: `app/api/plans/[id]/apply/route.js`
- Modify (ganti seluruh isi): `app/api/notifications/[id]/open/route.js`
- Create: `app/api/demo/valuasi/route.js`, `app/api/demo/dana-darurat-penuh/route.js`

- [ ] **Step 1: Momen 2 di `/api/plans/:id/apply`**

```diff
diff --git a/app/api/plans/[id]/apply/route.js b/app/api/plans/[id]/apply/route.js
--- a/app/api/plans/[id]/apply/route.js
+++ b/app/api/plans/[id]/apply/route.js
@@ -3,6 +3,7 @@ import { createAdminClient } from '../../../../../lib/supabase/admin';
 import { renderRencanaDiterapkan, sesuaikanRincian } from '../../../../../lib/alokasi';
 import { fail, failDb } from '../../../../../lib/server/http';
 import { kedaluwarsakanRencana, tambahPembaruanRencana } from '../../../../../lib/server/rencana';
+import { tawarkanDiSesi } from '../../../../../lib/server/penawaran';
 
 export const runtime = 'nodejs';
 export const dynamic = 'force-dynamic';
@@ -41,5 +42,18 @@ export async function POST(req, { params }) {
   } else {
     console.error('[plans/apply] Saldo Bebas gagal dibaca; pesan pembaruan dilewati.');
   }
-  return Response.json({ plan: { id, status: 'diterapkan', rincian } });
+
+  // Momen Penawaran 2: pos Investasi dari Rencana yang diterapkan. Kartu Penawaran disisipkan di akhir sesi Rencana ini.
+  // Kegagalan penawaran tidak boleh membuat respons gagal, karena dana sudah dipindah.
+  let penawaran = false;
+  const investasi = rincian.pos.find((p) => p.kunci === 'investasi');
+  if (investasi && investasi.nominal > 0) {
+    try {
+      const { data: s } = await admin.from('chat_sessions').select('id, system_prompt_version').eq('plan_id', id).eq('user_id', user.id).maybeSingle();
+      if (s) penawaran = !!(await tawarkanDiSesi(admin, { userId: user.id, sessionId: s.id, versi: s.system_prompt_version, momen: 'rencana_investasi' }));
+    } catch (e) {
+      console.error('[plans/apply] penawaran gagal:', e && e.message);
+    }
+  }
+  return Response.json({ plan: { id, status: 'diterapkan', rincian }, penawaran });
 }
```

- [ ] **Step 2: Ganti seluruh isi `app/api/notifications/[id]/open/route.js`**

Alur Gajian tidak berubah (sapaan kini lewat `sapaAgent`). Notifikasi `dana_darurat_penuh` membuat sesi baru dari agent, mengklaim `product_offers.session_id`, menyisipkan kartu Penawaran (teks kartu Momen 3 membawa instruksi sapaan), lalu menyapa.

```js
import { getUser } from '../../../../../lib/supabase/server';
import { createAdminClient } from '../../../../../lib/supabase/admin';
import { renderRencana } from '../../../../../lib/alokasi';
import { renderKartuPenawaran } from '../../../../../lib/pembelian';
import { fail } from '../../../../../lib/server/http';
import { muatProduk } from '../../../../../lib/server/investasi';
import { kedaluwarsakanRencana } from '../../../../../lib/server/rencana';
import { sapaAgent } from '../../../../../lib/server/sapaan';
import { buatSesi } from '../../../../../lib/server/sesi';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 60;

const KOLOM_SESI = 'id, created_at, updated_at, dimulai_oleh';

// Notifikasi dibuka -> Sesi Percakapan baru yang dimulai agent, berisi kartu dan sapaan.
// Gajian (spec 5.2): kartu Rencana Alokasi. Dana Darurat penuh (Momen Penawaran 3, spec 5.4): kartu Penawaran.
// Idempoten: membuka notifikasi yang sama lagi mengembalikan sesi yang sudah ada.
export async function POST(_req, { params }) {
  const { id } = await params;
  const { user } = await getUser();
  if (!user) return fail(401, 'Silakan masuk dulu.');
  const admin = createAdminClient();

  const { data: notif } = await admin.from('notifications').select('id, user_id, jenis, ref_id').eq('id', id).maybeSingle();
  if (!notif || notif.user_id !== user.id) return fail(404, 'Notifikasi tidak ditemukan.');
  await admin.from('notifications').update({ dibaca_at: new Date().toISOString() }).eq('id', id).is('dibaca_at', null);
  if (notif.jenis === 'gajian') return bukaGajian(admin, user, notif);
  if (notif.jenis === 'dana_darurat_penuh') return bukaDanaDaruratPenuh(admin, user, notif);
  return fail(404, 'Notifikasi tidak ditemukan.');
}

async function bukaGajian(admin, user, notif) {
  const sesiRencana = () => admin.from('chat_sessions').select(KOLOM_SESI).eq('plan_id', notif.ref_id).maybeSingle();
  const { data: existing } = await sesiRencana();
  if (existing) return Response.json({ session: existing });

  await kedaluwarsakanRencana(admin, user.id);
  const { data: plan } = await admin.from('allocation_plans').select('id, rincian, transaction_id').eq('id', notif.ref_id).maybeSingle();
  if (!plan) return fail(404, 'Rencana Alokasi untuk notifikasi ini sudah tidak ada.');
  const { data: tx } = await admin.from('transactions').select('waktu').eq('id', plan.transaction_id).maybeSingle();
  if (!tx) return fail(404, 'Transaksi Gaji untuk notifikasi ini sudah tidak ada.');

  let session;
  try {
    session = await buatSesi(admin, user.id, { dimulaiOleh: 'agent', planId: plan.id });
  } catch (e) {
    // Dua klik bersamaan: indeks unik plan_id menolak sesi kedua, jadi kembalikan sesi yang sudah dibuat.
    const { data: again } = await sesiRencana();
    if (again) return Response.json({ session: again });
    return fail(500, (e && e.message) || 'Gagal membuat percakapan.');
  }

  const { error: kErr } = await admin.from('chat_messages').insert({
    session_id: session.id,
    user_id: user.id,
    role: 'kartu',
    content: renderRencana(plan.rincian, tx.waktu),
    card: { jenis: 'rencana', plan_id: plan.id }
  });
  if (kErr) {
    // Jangan tinggalkan sesi tanpa kartu: membuka ulang notifikasi akan mengembalikan sesi kosong itu.
    await admin.from('chat_sessions').delete().eq('id', session.id);
    return fail(500, kErr.message);
  }
  await sapaAgent(admin, { sessionId: session.id, userId: user.id, tag: 'notifications/open' });
  return Response.json({ session });
}

async function bukaDanaDaruratPenuh(admin, user, notif) {
  const muatOffer = () => admin.from('product_offers').select('id, user_id, product_id, session_id, momen, created_at').eq('id', notif.ref_id).maybeSingle();
  const sesiDari = async (sessionId) => (await admin.from('chat_sessions').select(KOLOM_SESI).eq('id', sessionId).maybeSingle()).data;
  const { data: offer } = await muatOffer();
  if (!offer || offer.user_id !== user.id) return fail(404, 'Penawaran untuk notifikasi ini sudah tidak ada.');
  if (offer.session_id) {
    const s = await sesiDari(offer.session_id);
    if (s) return Response.json({ session: s });
  }
  const produk = await muatProduk(admin, offer.product_id);
  if (!produk) return fail(404, 'Produk untuk notifikasi ini sudah tidak ada.');

  let session;
  try {
    session = await buatSesi(admin, user.id, { dimulaiOleh: 'agent' });
  } catch (e) {
    return fail(500, (e && e.message) || 'Gagal membuat percakapan.');
  }
  // Klaim penawaran untuk sesi ini. Klik ganda: klaim kedua gagal, sesi barunya dihapus, sesi pertama dikembalikan.
  const { data: klaim } = await admin.from('product_offers').update({ session_id: session.id }).eq('id', offer.id).is('session_id', null).select('id');
  if (!klaim || !klaim.length) {
    await admin.from('chat_sessions').delete().eq('id', session.id);
    const { data: lagi } = await muatOffer();
    const s = lagi && lagi.session_id ? await sesiDari(lagi.session_id) : null;
    return s ? Response.json({ session: s }) : fail(409, 'Notifikasi ini sedang dibuka. Coba lagi.');
  }

  const { error: kErr } = await admin.from('chat_messages').insert({
    session_id: session.id,
    user_id: user.id,
    role: 'kartu',
    content: renderKartuPenawaran(produk, offer.momen, offer.created_at),
    card: { jenis: 'penawaran', offer_id: offer.id }
  });
  if (kErr) {
    // session_id penawaran kembali kosong (on delete set null), jadi notifikasi bisa dibuka ulang.
    await admin.from('chat_sessions').delete().eq('id', session.id);
    return fail(500, kErr.message);
  }
  await sapaAgent(admin, { sessionId: session.id, userId: user.id, tag: 'notifications/open' });
  return Response.json({ session });
}
```

- [ ] **Step 3: `POST /api/demo/valuasi`**

```js
import { getUser } from '../../../../lib/supabase/server';
import { createAdminClient } from '../../../../lib/supabase/admin';
import { simulasikanBulan } from '../../../../lib/valuasi';
import { fail, failDb } from '../../../../lib/server/http';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

// Panel Demo: satu bulan hasil investasi (spec 5.7 langkah 6). Nilai dihitung lib/valuasi.js (acak yang bisa diulang),
// lalu ditulis atomik oleh simulasi_valuasi.
export async function POST() {
  const { user } = await getUser();
  if (!user) return fail(401, 'Silakan masuk dulu.');
  const admin = createAdminClient();
  const { data: rows, error } = await admin.from('v_kepemilikan').select('holding_id, jenis, bulan_ke, nilai_terkini').eq('user_id', user.id);
  if (error) return fail(500, error.message);
  if (!rows.length) return fail(409, 'Belum ada Kepemilikan. Coba beli Produk lewat chat dulu, misalnya "aku mau coba reksadana".');
  const nilai = simulasikanBulan(rows.map((r) => ({ holding_id: r.holding_id, jenis: r.jenis, bulan_ke: Number(r.bulan_ke), nilai: Number(r.nilai_terkini) })));
  const { error: vErr } = await admin.rpc('simulasi_valuasi', { p_user: user.id, p_nilai: nilai });
  if (vErr) return failDb(vErr);
  return Response.json({ jumlah: nilai.length, bulan_ke: Math.max(...nilai.map((n) => n.bulan_ke)) });
}
```

- [ ] **Step 4: `POST /api/demo/dana-darurat-penuh`**

```js
import { getUser } from '../../../../lib/supabase/server';
import { createAdminClient } from '../../../../lib/supabase/admin';
import { isiDanaDarurat } from '../../../../lib/demo';
import { rp } from '../../../../lib/format';
import { pengeluaranBulanan, targetDanaDarurat } from '../../../../lib/keuangan';
import { fail, failDb } from '../../../../lib/server/http';
import { muatKeuangan } from '../../../../lib/server/nasabah';
import { buatPenawaran } from '../../../../lib/server/penawaran';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const ALASAN = {
  dimatikan: 'Penawaran tidak dikirim karena penawaran tanpa diminta dimatikan di Profil & Penawaran.',
  batas_mingguan: 'Penawaran tidak dikirim karena sudah ada penawaran tanpa diminta dalam 7 hari terakhir.'
};

// Panel Demo: Penuhi Dana Darurat (spec 5.8 nomor 5). Saldo Bebas dipindah ke Kantong Dana Darurat sampai target,
// lalu Momen Penawaran 3: jika lolos sakelar dan batas mingguan, Notifikasi dibuat dan membukanya memulai sesi dari agent.
export async function POST() {
  const { user } = await getUser();
  if (!user) return fail(401, 'Silakan masuk dulu.');
  const admin = createAdminClient();
  try {
    const d = await muatKeuangan(admin, user.id);
    const dd = d.goals.find((g) => g.is_dana_darurat);
    if (!dd) return fail(404, 'Goal Dana Darurat tidak ditemukan.');
    const pb = pengeluaranBulanan(d.transactions, d.profile.pengeluaran_bulanan_koreksi, new Date());
    const target = targetDanaDarurat(pb, dd.kelipatan_target);
    const terkumpul = d.kantong.filter((k) => k.jenis === 'dana_darurat').reduce((a, k) => a + k.saldo, 0);
    const { data: saldo, error: sErr } = await admin.from('v_saldo_bebas').select('saldo_bebas').eq('user_id', user.id).single();
    if (sErr) throw new Error(sErr.message);
    const isi = isiDanaDarurat({ target, terkumpul, saldoBebas: Number(saldo.saldo_bebas) });
    if (!isi.cukup) {
      return fail(409, `Saldo Bebas ${rp(saldo.saldo_bebas)} belum cukup untuk memenuhi Dana Darurat (masih kurang ${rp(isi.kurang)}). Klik Gaji masuk beberapa kali dulu.`);
    }
    if (isi.pindah > 0) {
      const { error } = await admin.rpc('pindah_kantong', { p_user: user.id, p_jenis: 'dana_darurat', p_nominal: isi.pindah });
      if (error) throw new Error(error.message);
    }

    const penuh = `Dana Darurat sudah penuh (${rp(target)}${isi.pindah ? ', ditambah ' + rp(isi.pindah) : ''}).`;
    const t = await buatPenawaran(admin, { userId: user.id, momen: 'dana_darurat_penuh' });
    if (!t.ok) return Response.json({ pindah: isi.pindah, penawaran: false, pesan: `${penuh} ${ALASAN[t.alasan]}` });
    const { error: nErr } = await admin.from('notifications').insert({
      user_id: user.id,
      jenis: 'dana_darurat_penuh',
      ref_id: t.offer.id,
      isi: 'Dana Darurat Anda sudah mencapai target. Ada info Produk dari Agent Nusa untuk Anda.'
    });
    if (nErr) {
      // Penawaran tanpa notifikasi tidak bisa dibuka dan tidak boleh menghabiskan jatah mingguan.
      await admin.from('product_offers').delete().eq('id', t.offer.id);
      throw new Error(nErr.message);
    }
    return Response.json({ pindah: isi.pindah, penawaran: true, pesan: `${penuh} Buka lonceng notifikasi.` });
  } catch (e) {
    return failDb(e);
  }
}
```

- [ ] **Step 5: Test dan build**

Run: `npm test` lalu `npm run build`
Expected: PASS dan build berhasil.

- [ ] **Step 6: Commit**

```bash
git add "app/api/plans/[id]/apply/route.js" "app/api/notifications/[id]/open/route.js" app/api/demo/valuasi app/api/demo/dana-darurat-penuh
git commit -m "feat(api): offers after applied plans and full emergency fund, valuation demo button"
```

---

### Task 14: Kuesioner di onboarding dan modal Profil & Penawaran

**Files:**
- Modify: `lib/api.js`, `lib/data.js`, `app/onboarding/page.jsx`
- Create: `components/KuesionerRisiko.jsx`, `app/chat/ProfilModal.jsx`

- [ ] **Step 1: Klien endpoint baru dan chip contoh**

```diff
diff --git a/lib/api.js b/lib/api.js
--- a/lib/api.js
+++ b/lib/api.js
@@ -62,11 +62,19 @@ export async function demoBoros() {
   return (await request('/api/demo/boros', { method: 'POST' })).json();
 }
 
+export async function demoValuasi() {
+  return (await request('/api/demo/valuasi', { method: 'POST' })).json();
+}
+
+export async function demoDanaDarurat() {
+  return (await request('/api/demo/dana-darurat-penuh', { method: 'POST' })).json();
+}
+
 export async function demoReset() {
   await request('/api/demo/reset', { method: 'POST' });
 }
 
-// Membuka Notifikasi Gajian. Mengembalikan sesi yang dimulai agent.
+// Membuka notifikasi (Gajian atau Dana Darurat penuh). Mengembalikan sesi yang dimulai agent.
 export async function openNotification(id) {
   return (await (await request(`/api/notifications/${encodeURIComponent(id)}/open`, { method: 'POST' })).json()).session;
 }
@@ -87,6 +95,16 @@ export async function cancelAction(id) {
   return (await request(`/api/actions/${encodeURIComponent(id)}/cancel`, { method: 'POST' })).json();
 }
 
+// Mengubah nominal Pembelian Demo yang masih menunggu. Server membulatkan dan memvalidasi nominalnya.
+export async function updateActionNominal(id, nominal) {
+  return (await request(`/api/actions/${encodeURIComponent(id)}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ nominal }) })).json();
+}
+
+// Tombol Tertarik di kartu Penawaran. { status: 'menunggu', action } atau { status: 'belum_disarankan', pesan }.
+export async function clickOffer(id) {
+  return (await request(`/api/offers/${encodeURIComponent(id)}/click`, { method: 'POST' })).json();
+}
+
 // Mengirim satu pesan ke sesi. onDelta menerima potongan teks jawaban.
 // onEvent menerima event server ({ pesan }) untuk baris yang disisipkan server di tengah giliran (pembaruan, kartu).
 export async function callChat(sessionId, message, { mode = 'text', signal } = {}, onDelta, onEvent) {
```

```diff
diff --git a/lib/data.js b/lib/data.js
--- a/lib/data.js
+++ b/lib/data.js
@@ -19,6 +19,7 @@ export function normalizeSettings(d) {
 export const CHIPS = [
   ['Catat jajan', 'Tadi aku jajan bakso 25 ribu.'],
   ['Belanja bulan ini', 'Pengeluaranku bulan ini gimana?'],
-  ['Cek status transfer', 'Transfer saya ke Rina kemarin belum masuk, tolong dicek.'],
-  ['Biaya transfer', 'Berapa biaya dan limit transfer BI-FAST?']
+  ['Mau investasi', 'Aku mau coba investasi reksadana.'],
+  ['Investasiku', 'Investasiku gimana?'],
+  ['Cek status transfer', 'Transfer saya ke Rina kemarin belum masuk, tolong dicek.']
 ];
```

- [ ] **Step 2: `components/KuesionerRisiko.jsx`**

```jsx
'use client';

import { useState } from 'react';
import { PERTANYAAN, hitungProfilRisiko, labelProfil } from '../lib/profilRisiko';

// Kuesioner Profil Risiko (5 pertanyaan). Dipakai langkah onboarding dan modal Profil & Penawaran di /chat.
// onSimpan({ profil, skor }) dipanggil setelah semua pertanyaan dijawab. onLewati opsional (tombol Lewati).
export default function KuesionerRisiko({ busy, labelSimpan = 'Simpan', onSimpan, onLewati, labelLewati = 'Lewati' }) {
  const [jawaban, setJawaban] = useState(() => PERTANYAAN.map(() => null));
  const lengkap = jawaban.every((p) => p !== null);
  const hasil = lengkap ? hitungProfilRisiko(jawaban) : null;

  return (
    <form
      className="kuesioner"
      onSubmit={(e) => {
        e.preventDefault();
        if (hasil) onSimpan(hasil);
      }}
      noValidate
    >
      {PERTANYAAN.map((q, i) => (
        <fieldset key={q.kunci} className="kuesioner-q">
          <legend>{`${i + 1}. ${q.teks}`}</legend>
          {q.pilihan.map((p) => (
            <label key={p.poin} className="kuesioner-opsi">
              <input
                type="radio"
                name={q.kunci}
                value={p.poin}
                checked={jawaban[i] === p.poin}
                disabled={busy}
                onChange={() => setJawaban((j) => j.map((x, k) => (k === i ? p.poin : x)))}
              />
              <span>{p.label}</span>
            </label>
          ))}
        </fieldset>
      ))}
      <p className="kuesioner-hasil" aria-live="polite">
        {hasil ? `Hasil: ${labelProfil(hasil.profil)} (skor ${hasil.skor} dari 15)` : `Terjawab ${jawaban.filter((p) => p !== null).length} dari ${PERTANYAAN.length} pertanyaan`}
      </p>
      <div className="auth-row">
        {onLewati && (
          <button type="button" className="btn ghost" disabled={busy} onClick={onLewati}>
            {labelLewati}
          </button>
        )}
        <button type="submit" className="btn primary" disabled={busy || !hasil}>
          {labelSimpan}
        </button>
      </div>
    </form>
  );
}
```

- [ ] **Step 3: Langkah Profil Risiko di onboarding**

Placeholder diganti kuesioner. Langkah tetap bisa dilewati, dan profil disimpan langsung dari browser (RLS "ubah milik sendiri" di `profiles`).

```diff
diff --git a/app/onboarding/page.jsx b/app/onboarding/page.jsx
--- a/app/onboarding/page.jsx
+++ b/app/onboarding/page.jsx
@@ -4,6 +4,8 @@ import { useEffect, useState } from 'react';
 import { createClient } from '../../lib/supabase/browser';
 import { pengeluaranBulananOtomatis } from '../../lib/keuangan';
 import { rp } from '../../lib/format';
+import { labelProfil } from '../../lib/profilRisiko';
+import KuesionerRisiko from '../../components/KuesionerRisiko';
 import '../auth.css';
 
 const LANGKAH = ['Profil', 'Pengeluaran Bulanan', 'Profil Risiko', 'Goal pertama'];
@@ -23,6 +25,7 @@ export default function OnboardingPage() {
   const [otomatis, setOtomatis] = useState(null);
   const [pengeluaran, setPengeluaran] = useState('');
   const [goal, setGoal] = useState({ nama: '', target: '', tenggat: '' });
+  const [profilRisiko, setProfilRisiko] = useState(null);
 
   useEffect(() => {
     const supabase = createClient();
@@ -143,8 +146,26 @@ export default function OnboardingPage() {
         {step === 2 && (
           <div>
             <h1>Profil Risiko</h1>
-            <p className="lead">Kuesioner profil risiko akan tersedia segera. Untuk sekarang, langkah ini dilewati.</p>
-            <button type="button" className="btn primary" onClick={() => setStep(3)}>Lanjut</button>
+            <p className="lead">
+              Lima pertanyaan singkat untuk menentukan Produk investasi yang boleh ditawarkan Agent Nusa. Boleh dilewati; selama belum diisi,
+              hanya Produk berisiko sangat rendah yang ditawarkan.
+            </p>
+            <KuesionerRisiko
+              busy={busy}
+              labelSimpan="Simpan & lanjut"
+              onLewati={() => {
+                setErr('');
+                setStep(3);
+              }}
+              onSimpan={async ({ profil }) => {
+                const ok = await simpan(async (s, uid) => cek(await s.from('profiles').update({ profil_risiko: profil }).eq('user_id', uid).select('user_id')));
+                if (ok) {
+                  setProfilRisiko(profil);
+                  setStep(3);
+                }
+              }}
+            />
+            <p className="auth-err" role="alert">{err}</p>
           </div>
         )}
 
@@ -157,6 +178,7 @@ export default function OnboardingPage() {
             noValidate
           >
             <h1>Goal pertama</h1>
+            {profilRisiko && <p className="small">{`Profil Risiko Anda: ${labelProfil(profilRisiko)}.`}</p>}
             <p className="lead">Misalnya liburan, laptop baru, atau DP rumah. Dana Darurat sudah dibuatkan otomatis.</p>
             <div className="field">
               <label htmlFor="gnama"><span>Nama Goal</span></label>
```

- [ ] **Step 4: `app/chat/ProfilModal.jsx`**

```jsx
'use client';

import { useEffect, useRef, useState } from 'react';
import KuesionerRisiko from '../../components/KuesionerRisiko';
import { labelProfil } from '../../lib/profilRisiko';
import { createClient } from '../../lib/supabase/browser';

// Modal Profil & Penawaran: mengisi ulang kuesioner Profil Risiko dan menyalakan atau mematikan penawaran tanpa diminta
// (profiles.tawaran_proaktif). Browser boleh meng-update baris profil sendiri (RLS "ubah milik sendiri").
export default function ProfilModal({ open, onClose, onSaved }) {
  const [profil, setProfil] = useState(undefined); // undefined = memuat
  const [tawaran, setTawaran] = useState(true);
  const [ulang, setUlang] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const boxRef = useRef(null);

  useEffect(() => {
    if (!open) return;
    setErr('');
    setUlang(false);
    setProfil(undefined);
    createClient()
      .from('profiles')
      .select('profil_risiko, tawaran_proaktif')
      .maybeSingle()
      .then(({ data, error }) => {
        if (error || !data) return setErr('Profil gagal dimuat.');
        setProfil(data.profil_risiko || null);
        setTawaran(data.tawaran_proaktif !== false);
      });
    const onKey = (e) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKey);
    setTimeout(() => boxRef.current && boxRef.current.focus(), 0);
    return () => document.removeEventListener('keydown', onKey);
  }, [open]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!open) return null;

  const ubah = async (kolom, pesan) => {
    setBusy(true);
    setErr('');
    try {
      const supabase = createClient();
      const {
        data: { user }
      } = await supabase.auth.getUser();
      if (!user) throw new Error('Sesi login berakhir. Silakan masuk lagi.');
      const { data, error } = await supabase.from('profiles').update(kolom).eq('user_id', user.id).select('profil_risiko, tawaran_proaktif');
      if (error) throw new Error(error.message);
      if (!data || !data.length) throw new Error('Profil tidak ditemukan.');
      setProfil(data[0].profil_risiko || null);
      setTawaran(data[0].tawaran_proaktif !== false);
      if (onSaved) onSaved(pesan);
      return true;
    } catch (e) {
      setErr((e && e.message) || 'Gagal menyimpan.');
      return false;
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="modal-backdrop" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="glass modal" role="dialog" aria-modal="true" aria-labelledby="profil-judul" tabIndex={-1} ref={boxRef}>
        <div className="modal-head">
          <h2 id="profil-judul">Profil &amp; Penawaran</h2>
          <button type="button" className="btn ghost" onClick={onClose}>Tutup</button>
        </div>
        {profil === undefined && !err ? (
          <p className="small">Memuat profil…</p>
        ) : (
          <>
            <section className="modal-sec">
              <h3>Profil Risiko</h3>
              <p className="small">
                {`Saat ini: ${labelProfil(profil)}. Profil ini menentukan Produk yang boleh ditawarkan. Percakapan yang sudah berjalan tetap memakai data saat percakapan dimulai, tetapi Produk berikutnya dipilih dengan profil terbaru.`}
              </p>
              {ulang ? (
                <KuesionerRisiko
                  busy={busy}
                  labelSimpan="Simpan profil"
                  labelLewati="Batal"
                  onLewati={() => setUlang(false)}
                  onSimpan={async ({ profil: p }) => {
                    if (await ubah({ profil_risiko: p }, `Profil Risiko tersimpan: ${labelProfil(p)}.`)) setUlang(false);
                  }}
                />
              ) : (
                <button type="button" className="btn ghost" disabled={busy} onClick={() => setUlang(true)}>
                  {profil ? 'Isi ulang kuesioner' : 'Isi kuesioner'}
                </button>
              )}
            </section>
            <section className="modal-sec">
              <h3>Penawaran tanpa diminta</h3>
              <label className="switch-row">
                <input
                  type="checkbox"
                  checked={tawaran}
                  disabled={busy}
                  onChange={(e) =>
                    ubah({ tawaran_proaktif: e.target.checked }, e.target.checked ? 'Penawaran tanpa diminta dinyalakan.' : 'Penawaran tanpa diminta dimatikan.')
                  }
                />
                <span>Tawarkan Produk saat momen yang pas (paling banyak 1 kali per minggu)</span>
              </label>
              <p className="small">Jika dimatikan, Produk hanya muncul saat Anda sendiri bertanya tentang investasi.</p>
            </section>
          </>
        )}
        {err && <p className="plan-err" role="alert">{err}</p>}
      </div>
    </div>
  );
}
```

- [ ] **Step 5: Build**

Run: `npm run build`
Expected: berhasil. (Modal baru dipasang di halaman chat pada Task 15.)

- [ ] **Step 6: Commit**

```bash
git add lib/api.js lib/data.js components/KuesionerRisiko.jsx app/onboarding/page.jsx app/chat/ProfilModal.jsx
git commit -m "feat(ui): risk profile questionnaire in onboarding and profile and offers modal"
```

---

### Task 15: Kartu Penawaran, Pembelian Demo, Laporan, panel Kepemilikan, dan Panel Demo

**Files:**
- Create: `app/chat/PenawaranCard.jsx`, `app/chat/PembelianCard.jsx`, `app/chat/LaporanCard.jsx`
- Modify (ganti seluruh isi): `app/chat/DemoPanel.jsx`
- Modify: `app/chat/page.jsx`, `app/globals.css`

- [ ] **Step 1: `app/chat/PenawaranCard.jsx`**

```jsx
'use client';

import { useEffect, useState } from 'react';
import { clickOffer } from '../../lib/api';
import { rp } from '../../lib/format';
import { labelJenis, labelRisiko } from '../../lib/investasi';
import { createClient } from '../../lib/supabase/browser';

const KOLOM = 'id, status, momen, products(nama, jenis, risiko, minimal_nominal, imbal_hasil_indikatif, disclaimer, institutions(nama))';

// Kartu Penawaran (Momen 2, 3, 4). Selalu berlabel Promosi dan membawa disclaimer (spec 5.4). Status dibaca dari tabel (RLS).
// Tertarik -> server menyiapkan kartu Pembelian Demo di sesi yang sama (onChanged memuat ulang riwayat).
export default function PenawaranCard({ offerId, tick, disabled, onChanged, onInfo }) {
  const [offer, setOffer] = useState(null);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);

  const muat = () =>
    createClient()
      .from('product_offers')
      .select(KOLOM)
      .eq('id', offerId)
      .maybeSingle()
      .then(({ data, error }) => {
        if (error || !data || !data.products) throw new Error('Penawaran gagal dimuat.');
        return data;
      });

  useEffect(() => {
    let cancelled = false;
    muat()
      .then((d) => !cancelled && setOffer(d))
      .catch((e) => !cancelled && setErr(e.message));
    return () => {
      cancelled = true;
    };
  }, [offerId, tick]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!offer) return <div className="msg bot plan-card">{err || 'Memuat Penawaran…'}</div>;
  const p = offer.products;

  const tertarik = async () => {
    setBusy(true);
    setErr('');
    try {
      const res = await clickOffer(offer.id);
      if (res.status === 'belum_disarankan' && onInfo) onInfo(res.pesan);
      if (onChanged) onChanged();
    } catch (e) {
      setErr((e && e.message) || 'Gagal memproses penawaran.');
    } finally {
      try {
        setOffer(await muat());
      } catch {
        /* status lama tetap tampil */
      }
      setBusy(false);
    }
  };

  return (
    <div className="msg bot plan-card" role="group" aria-label="Kartu Penawaran Produk">
      <div className="ring-head">
        <span className="plan-title">{p.nama}</span>
        <span className="promo-badge">Promosi</span>
      </div>
      <ul className="plan-list">
        <li className="plan-row">
          <span className="plan-label">Institusi</span>
          <span className="plan-amt">{p.institutions ? p.institutions.nama : '-'}</span>
        </li>
        <li className="plan-row">
          <span className="plan-label">Jenis</span>
          <span className="plan-amt">{labelJenis(p.jenis)}</span>
        </li>
        <li className="plan-row">
          <span className="plan-label">Tingkat risiko</span>
          <span className="plan-amt">{labelRisiko(p.risiko)}</span>
        </li>
        <li className="plan-row">
          <span className="plan-label">
            Imbal hasil indikatif
            <small>tidak dijamin</small>
          </span>
          <span className="plan-amt">{p.imbal_hasil_indikatif}</span>
        </li>
        <li className="plan-row">
          <span className="plan-label">Minimal pembelian</span>
          <span className="plan-amt">{rp(p.minimal_nominal)}</span>
        </li>
      </ul>
      <p className="small disclaimer">{p.disclaimer}</p>
      {err && <p className="plan-err" role="alert">{err}</p>}
      {offer.status === 'ditampilkan' ? (
        <div className="row">
          <button type="button" className="btn primary" disabled={busy || disabled} onClick={tertarik}>
            Tertarik
          </button>
        </div>
      ) : (
        <span className="small">{offer.status === 'dibeli' ? 'Sudah dibeli' : 'Anda menandai tertarik'}</span>
      )}
    </div>
  );
}
```

- [ ] **Step 2: `app/chat/PembelianCard.jsx`**

Nominal yang diedit disimpan lewat `PATCH` (tombol **Simpan nominal**, atau otomatis sebelum **Beli**), supaya jawaban "ya" di chat juga memakai nominal itu.

```jsx
'use client';

import { useEffect, useState } from 'react';
import { cancelAction, confirmAction, updateActionNominal } from '../../lib/api';
import { rp } from '../../lib/format';
import { labelJenis, labelRisiko } from '../../lib/investasi';
import { createClient } from '../../lib/supabase/browser';

const KOLOM = 'id, status, data, kedaluwarsa_at';
const fmtNum = (n) => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, '.');

// Kartu Pembelian Demo (Aksi Tertunda, ADR 0007). Nominal saran dihitung server dan bisa diedit: nominal baru disimpan
// lewat PATCH sebelum Beli, supaya jawaban "ya" di chat juga memakai nominal itu. Status dibaca dari tabel (RLS).
export default function PembelianCard({ actionId, tick, disabled, onChanged }) {
  const [aksi, setAksi] = useState(null);
  const [nominal, setNominal] = useState(null); // null = belum diedit
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);

  const muat = () =>
    createClient()
      .from('pending_actions')
      .select(KOLOM)
      .eq('id', actionId)
      .maybeSingle()
      .then(({ data, error }) => {
        if (error || !data) throw new Error('Pembelian Demo gagal dimuat.');
        return data;
      });

  useEffect(() => {
    let cancelled = false;
    muat()
      .then((d) => !cancelled && setAksi(d))
      .catch((e) => !cancelled && setErr(e.message));
    return () => {
      cancelled = true;
    };
  }, [actionId, tick]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!aksi) return <div className="msg bot plan-card">{err || 'Memuat Pembelian Demo…'}</div>;

  const d = aksi.data;
  const kedaluwarsa = aksi.status === 'menunggu' && new Date(aksi.kedaluwarsa_at) <= new Date();
  const terbuka = aksi.status === 'menunggu' && !kedaluwarsa;
  const statusText = kedaluwarsa ? 'Kedaluwarsa' : aksi.status === 'dijalankan' ? 'Sudah dibeli' : aksi.status === 'batal' ? 'Dibatalkan' : '';
  const nilai = nominal === null ? Number(d.nominal) : nominal;
  const diedit = nominal !== null && nominal !== Number(d.nominal);

  const act = async (fn) => {
    setBusy(true);
    setErr('');
    try {
      await fn();
      setNominal(null);
      if (onChanged) onChanged();
    } catch (e) {
      setErr((e && e.message) || 'Gagal memproses pembelian.');
    } finally {
      try {
        setAksi(await muat());
      } catch {
        /* status lama tetap tampil */
      }
      setBusy(false);
    }
  };
  const simpanNominal = () => updateActionNominal(aksi.id, nilai);
  const beli = async () => {
    if (diedit) await simpanNominal();
    await confirmAction(aksi.id);
  };

  return (
    <div className="msg bot plan-card" role="group" aria-label="Kartu Pembelian Demo">
      <div className="ring-head">
        <span className="plan-title">{`Pembelian Demo ${d.nama_produk}`}</span>
        <span className="promo-badge">Promosi</span>
      </div>
      <ul className="plan-list">
        <li className="plan-row">
          <span className="plan-label">
            {d.institusi}
            <small>{`${labelJenis(d.jenis)} · risiko ${labelRisiko(d.risiko)}`}</small>
          </span>
          <span className="plan-amt">{d.imbal_hasil}</span>
        </li>
        <li className="plan-row">
          <span className="plan-label">
            Nominal
            <small>{`Saran bank ${rp(d.nominal_saran)} · minimal ${rp(d.minimal)}`}</small>
          </span>
          {terbuka ? (
            <input
              className="plan-input"
              inputMode="numeric"
              aria-label="Nominal pembelian dalam rupiah"
              value={fmtNum(nilai)}
              disabled={busy || disabled}
              onChange={(e) => {
                const digits = e.target.value.replace(/\D/g, '').slice(0, 11);
                setNominal(digits === '' ? 0 : Number(digits));
              }}
            />
          ) : (
            <span className="plan-amt">{rp(d.nominal)}</span>
          )}
        </li>
      </ul>
      <p className="small disclaimer">{d.disclaimer}</p>
      {err && <p className="plan-err" role="alert">{err}</p>}
      {terbuka ? (
        <>
          <p className="small card-hint">Belum dibeli. Ini simulasi, tidak ada uang yang dikirim ke Institusi. Tekan Beli atau jawab "ya".</p>
          <div className="row">
            <button type="button" className="btn primary" disabled={busy || disabled || nilai <= 0} onClick={() => act(beli)}>
              Beli
            </button>
            {diedit && (
              <button type="button" className="btn ghost" disabled={busy || disabled} onClick={() => act(simpanNominal)}>
                Simpan nominal
              </button>
            )}
            <button type="button" className="btn ghost" disabled={busy || disabled} onClick={() => act(() => cancelAction(aksi.id))}>
              Batal
            </button>
          </div>
        </>
      ) : (
        <span className="small">{statusText}</span>
      )}
    </div>
  );
}
```

- [ ] **Step 3: `app/chat/LaporanCard.jsx`**

```jsx
'use client';

import { fmtWaktu, rp } from '../../lib/format';
import { labelJenis } from '../../lib/investasi';
import { persenTeks } from '../../lib/portofolio';

const kelas = (n) => (n < 0 ? 'rugi' : 'untung');
const teks = (n) => (n < 0 ? '−' + rp(-n) : '+' + rp(n));

// Kartu Laporan Portofolio. Datanya dibekukan saat kartu dibuat (card.data), sama dengan teks yang dibaca agent.
export default function LaporanCard({ data: l }) {
  return (
    <div className="msg bot plan-card" role="group" aria-label="Kartu Laporan Portofolio">
      <div className="plan-title">Laporan Portofolio</div>
      <ul className="plan-list">
        {l.kepemilikan.map((k) => (
          <li key={k.holding_id} className="plan-row">
            <span className="plan-label">
              {k.nama}
              <small>{`${k.institusi} · ${labelJenis(k.jenis)} · modal ${rp(k.modal)} · bulan ke-${k.bulan_ke}`}</small>
            </span>
            <span className="plan-amt porto-amt">
              {rp(k.nilai)}
              <small className={kelas(k.untung)}>{`${teks(k.untung)} (${persenTeks(k.persen_bp)})`}</small>
            </span>
          </li>
        ))}
      </ul>
      <p className="ring-total">
        {`Total ${rp(l.total_nilai)} dari modal ${rp(l.total_modal)}`}
        <small className={kelas(l.total_untung)}>{`${teks(l.total_untung)} (${persenTeks(l.persen_bp)})`}</small>
      </p>
      <p className="small card-hint">{`Nilai simulasi, bukan harga pasar. Dibuat ${fmtWaktu(l.dibuat_pada)}.`}</p>
    </div>
  );
}
```

- [ ] **Step 4: Ganti seluruh isi `app/chat/DemoPanel.jsx`**

```jsx
'use client';

// Panel Demo (spec 5.8). Tahap 4: Gaji masuk, Belanja acak, Skenario boros, Simulasikan 1 bulan hasil investasi,
// Penuhi Dana Darurat, dan Reset data demo.
export default function DemoPanel({ disabled, onGaji, onBelanja, onBoros, onValuasi, onDanaDarurat, onReset }) {
  return (
    <details className="demo-panel">
      <summary>Panel Demo</summary>
      <p className="demo-note">Simulasi untuk demo. Semua kejadian lewat jalur yang sama dengan kejadian sungguhan.</p>
      <div className="demo-actions">
        <button type="button" className="btn ghost" disabled={disabled} onClick={onGaji}>Gaji masuk</button>
        <button type="button" className="btn ghost" disabled={disabled} onClick={onBelanja}>Belanja acak</button>
        <button type="button" className="btn ghost" disabled={disabled} onClick={onBoros}>Skenario boros</button>
        <button type="button" className="btn ghost" disabled={disabled} onClick={onValuasi}>Simulasikan 1 bulan hasil investasi</button>
        <button type="button" className="btn ghost" disabled={disabled} onClick={onDanaDarurat}>Penuhi Dana Darurat</button>
        <button type="button" className="btn ghost danger" disabled={disabled} onClick={onReset}>Reset data demo</button>
      </div>
    </details>
  );
}
```

- [ ] **Step 5: `app/chat/page.jsx`**

Perubahan pada versi hasil Task 1: import, `toChat` merender semua baris `kartu` yang punya `card`, ikon dan tombol **Profil & Penawaran** di header, state `kepemilikan` dan `profilOpen`, query `v_kepemilikan` di `loadFinance`, handler `onDemoValuasi` dan `onDemoDanaDarurat`, kartu baru di daftar pesan, panel Kepemilikan di panel kanan, `DemoPanel` dengan dua prop baru, dan `ProfilModal` sebelum toast.

```diff
diff --git a/app/chat/page.jsx b/app/chat/page.jsx
--- a/app/chat/page.jsx
+++ b/app/chat/page.jsx
@@ -3,14 +3,32 @@
 import { useEffect, useRef, useState } from 'react';
 import Link from 'next/link';
 import { CHIPS, DEFAULTS, MAX_CONTEXT, normalizeSettings, rp } from '../../lib/data';
-import { addAttachment, callChat, createSession, demoBelanja, demoBoros, demoGaji, demoReset, getSessionMessages, listSessions, openNotification } from '../../lib/api';
+import {
+  addAttachment,
+  callChat,
+  createSession,
+  demoBelanja,
+  demoBoros,
+  demoDanaDarurat,
+  demoGaji,
+  demoReset,
+  demoValuasi,
+  getSessionMessages,
+  listSessions,
+  openNotification
+} from '../../lib/api';
 import RencanaCard from './RencanaCard';
 import PengeluaranCard from './PengeluaranCard';
 import RingkasanCard from './RingkasanCard';
+import PenawaranCard from './PenawaranCard';
+import PembelianCard from './PembelianCard';
+import LaporanCard from './LaporanCard';
+import ProfilModal from './ProfilModal';
 import NotifBell from './NotifBell';
 import DemoPanel from './DemoPanel';
 import { fmtWaktu } from '../../lib/format';
 import { labelKategori } from '../../lib/kategori';
+import { basisPoin, persenTeks } from '../../lib/portofolio';
 import { createClient } from '../../lib/supabase/browser';
 import { extractPdfText } from '../../lib/pdf';
 import { MAX_RECORDING_SECONDS, collectTranscript, getMicrophone, openDeepgramSocket, pickRecorderMime } from '../../lib/voice';
@@ -56,12 +74,12 @@ const writeLS = (k, v) => {
 const fmtClock = (sec) => `${String(Math.floor(sec / 60)).padStart(2, '0')}:${String(sec % 60).padStart(2, '0')}`;
 // Teks bot yang sedang dibacakan: hanya bagian yang sudah diucapkan yang tampil.
 const visibleText = (m) => (typeof m.shown === 'number' ? m.content.slice(0, m.shown) : m.content);
-// Pesan dari database -> isi chat. Lampiran tidak ditampilkan. Kartu (Rencana, dan kartu hasil tool) menjadi komponen,
+// Pesan dari database -> isi chat. Lampiran tidak ditampilkan. Kartu (Rencana, Penawaran, Pembelian dari Tertarik, dan kartu hasil tool) menjadi komponen,
 // pembaruan menjadi catatan kecil. Baris assistant tanpa teks (hanya panggilan tool) tidak tampil.
 const toChat = (rows) =>
   rows.flatMap((m) => {
     if (m.role === 'user' || (m.role === 'assistant' && m.content)) return [{ id: 'db' + m.id, role: m.role, content: m.content }];
-    if (m.role === 'kartu' && m.card && m.card.jenis === 'rencana') return [{ id: 'db' + m.id, role: 'card', card: m.card }];
+    if (m.role === 'kartu' && m.card) return [{ id: 'db' + m.id, role: 'card', card: m.card }];
     if (m.role === 'pembaruan') return [{ id: 'db' + m.id, role: 'note', content: m.content.split('\n')[0] }];
     if (m.role === 'tool' && m.card) return [{ id: 'db' + m.id, role: 'card', card: m.card }];
     return [];
@@ -118,6 +136,7 @@ const PhoneIcon = () => (
   </Svg>
 );
 const StopIcon = () => <Svg fill="currentColor" stroke="none"><rect x="6" y="6" width="12" height="12" rx="2.5" /></Svg>;
+const UserIcon = () => <Svg size={18}><circle cx="12" cy="8" r="4" /><path d="M4 21a8 8 0 0 1 16 0" /></Svg>;
 const BankIcon = () => (
   <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
     <path d="M3 9.5 12 4l9 5.5" /><path d="M5 10v8M9.5 10v8M14.5 10v8M19 10v8" /><path d="M3 20h18" />
@@ -145,6 +164,8 @@ export default function Page() {
   const [account, setAccount] = useState(null); // { nomor_akhir, saldo_total, nama }
   const [txRows, setTxRows] = useState([]);
   const [kantong, setKantong] = useState([]); // [{ pocket_id, nama, jenis, saldo }]
+  const [kepemilikan, setKepemilikan] = useState([]); // baris v_kepemilikan
+  const [profilOpen, setProfilOpen] = useState(false);
   const [notifications, setNotifications] = useState([]); // [{ id, isi, dibaca_at, created_at }]
   const [demoBusy, setDemoBusy] = useState(false);
   const [cardTick, setCardTick] = useState(0); // naik setiap kali data berubah, kartu memuat ulang statusnya
@@ -279,17 +300,19 @@ export default function Page() {
   /* ---------- data dari database ---------- */
   const loadFinance = async () => {
     const supabase = createClient();
-    const [{ data: saldo, error: e1 }, { data: tx, error: e2 }, { data: profile, error: e3 }, { data: kt, error: e4 }] = await Promise.all([
+    const [{ data: saldo, error: e1 }, { data: tx, error: e2 }, { data: profile, error: e3 }, { data: kt, error: e4 }, { data: hold, error: e5 }] = await Promise.all([
       supabase.from('v_saldo_bebas').select('nomor_akhir, saldo_total, saldo_bebas').maybeSingle(),
       supabase.from('transactions').select('id, arah, nominal, pihak, kanal, status, waktu, kategori_belanja').order('waktu', { ascending: false }).limit(30),
       supabase.from('profiles').select('nama_panggilan').maybeSingle(),
-      supabase.from('v_saldo_kantong').select('pocket_id, nama, jenis, saldo')
+      supabase.from('v_saldo_kantong').select('pocket_id, nama, jenis, saldo'),
+      supabase.from('v_kepemilikan').select('holding_id, nama_produk, institusi, modal, nilai_terkini, untung_rugi, created_at').order('created_at')
     ]);
-    if (e1 || e2 || e3 || e4) throw new Error('Data rekening gagal dimuat.');
+    if (e1 || e2 || e3 || e4 || e5) throw new Error('Data rekening gagal dimuat.');
     if (saldo) setAccount({ ...saldo, nama: (profile && profile.nama_panggilan) || 'Nasabah' });
     setTxRows((tx || []).map(toTxRow));
     const urut = { dana_darurat: 0, goal: 1, investasi: 2, sosial: 3 };
     setKantong([...(kt || [])].sort((x, y) => (urut[x.jenis] ?? 9) - (urut[y.jenis] ?? 9) || x.nama.localeCompare(y.nama)));
+    setKepemilikan(hold || []);
   };
 
   const loadNotifications = async () => {
@@ -386,8 +409,34 @@ export default function Page() {
     }
   };
 
+  const onDemoValuasi = async () => {
+    setDemoBusy(true);
+    try {
+      const res = await demoValuasi();
+      await loadFinance();
+      toast(`Valuasi bulan ke-${res.bulan_ke} untuk ${res.jumlah} Kepemilikan. Coba tanya "Investasiku gimana?"`);
+    } catch (e) {
+      toast((e && e.message) || 'Simulasi hasil investasi gagal.');
+    } finally {
+      setDemoBusy(false);
+    }
+  };
+
+  const onDemoDanaDarurat = async () => {
+    setDemoBusy(true);
+    try {
+      const res = await demoDanaDarurat();
+      await Promise.all([loadFinance(), loadNotifications()]);
+      toast(res.pesan);
+    } catch (e) {
+      toast((e && e.message) || 'Penuhi Dana Darurat gagal.');
+    } finally {
+      setDemoBusy(false);
+    }
+  };
+
   const onDemoReset = async () => {
-    if (!window.confirm('Reset data demo? Semua transaksi, Kantong, Goal, catatan pengeluaran, notifikasi, dan percakapan akan dihapus lalu dibuat ulang.')) return;
+    if (!window.confirm('Reset data demo? Semua transaksi, Kantong, Goal, catatan pengeluaran, Kepemilikan, penawaran, notifikasi, dan percakapan akan dihapus lalu dibuat ulang.')) return;
     setDemoBusy(true);
     try {
       await demoReset();
@@ -409,7 +458,7 @@ export default function Page() {
 
   const onOpenNotification = async (n) => {
     setDemoBusy(true);
-    toast('Menyiapkan Rencana Alokasi…');
+    toast('Membuka notifikasi…');
     try {
       const session = await openNotification(n.id);
       setSessions((list) => (list.some((x) => x.id === session.id) ? list : [session, ...list]));
@@ -1086,10 +1135,14 @@ export default function Page() {
               onChange={(e) => openSession(e.target.value).catch((err) => toast((err && err.message) || 'Percakapan gagal dibuka.'))}
             >
               {sessions.map((x) => (
-                <option key={x.id} value={x.id}>{(x.dimulai_oleh === 'agent' ? 'Gajian · ' : '') + fmtWaktu(x.created_at)}</option>
+                <option key={x.id} value={x.id}>{(x.dimulai_oleh === 'agent' ? 'Dari agent · ' : '') + fmtWaktu(x.created_at)}</option>
               ))}
             </select>
             <NotifBell items={notifications} disabled={busy || inCall || voiceBusy || demoBusy} onOpen={onOpenNotification} />
+            <button type="button" className="btn ghost" aria-label="Profil & Penawaran" onClick={() => setProfilOpen(true)}>
+              <UserIcon />
+              <span className="hide-sm">Profil &amp; Penawaran</span>
+            </button>
             <button type="button" className="btn ghost" onClick={newChat}>Chat baru</button>
             <button
               type="button"
@@ -1118,6 +1171,9 @@ export default function Page() {
                 if (m.card.jenis === 'rencana') return <RencanaCard key={m.id} planId={m.card.plan_id} tick={cardTick} disabled={off} onChanged={afterCardChange} />;
                 if (m.card.jenis === 'pengeluaran') return <PengeluaranCard key={m.id} actionId={m.card.action_id} tick={cardTick} disabled={off} onChanged={afterCardChange} />;
                 if (m.card.jenis === 'ringkasan') return <RingkasanCard key={m.id} data={m.card.data} />;
+                if (m.card.jenis === 'penawaran') return <PenawaranCard key={m.id} offerId={m.card.offer_id} tick={cardTick} disabled={off} onChanged={afterCardChange} onInfo={toast} />;
+                if (m.card.jenis === 'pembelian') return <PembelianCard key={m.id} actionId={m.card.action_id} tick={cardTick} disabled={off} onChanged={afterCardChange} />;
+                if (m.card.jenis === 'laporan') return <LaporanCard key={m.id} data={m.card.data} />;
                 return null;
               }
               if (m.role === 'note') {
@@ -1232,7 +1288,38 @@ export default function Page() {
               ))}
             </ul>
           )}
-          <DemoPanel disabled={busy || inCall || voiceBusy || demoBusy} onGaji={onDemoGaji} onBelanja={onDemoBelanja} onBoros={onDemoBoros} onReset={onDemoReset} />
+          {kepemilikan.length > 0 && (
+            <section className="porto-panel" aria-label="Kepemilikan">
+              <h2>Kepemilikan</h2>
+              <ul className="kantong-list">
+                {kepemilikan.map((k) => {
+                  const untung = Number(k.untung_rugi);
+                  return (
+                    <li key={k.holding_id}>
+                      <span>
+                        {k.nama_produk}
+                        <small>{`${k.institusi} · modal ${rp(k.modal)}`}</small>
+                      </span>
+                      <b>
+                        {rp(k.nilai_terkini)}
+                        <small className={untung < 0 ? 'rugi' : 'untung'}>{persenTeks(basisPoin(untung, k.modal))}</small>
+                      </b>
+                    </li>
+                  );
+                })}
+              </ul>
+              <p className="tx-note">Nilai simulasi, bukan harga pasar.</p>
+            </section>
+          )}
+          <DemoPanel
+            disabled={busy || inCall || voiceBusy || demoBusy}
+            onGaji={onDemoGaji}
+            onBelanja={onDemoBelanja}
+            onBoros={onDemoBoros}
+            onValuasi={onDemoValuasi}
+            onDanaDarurat={onDemoDanaDarurat}
+            onReset={onDemoReset}
+          />
           <div className="tx-head">
             <h2>Riwayat Transaksi</h2>
             <span className="tx-note">Ketuk untuk tanya Agent Nusa</span>
@@ -1372,6 +1459,8 @@ export default function Page() {
         <button type="button" className="nav-item" onClick={logout}>Keluar</button>
       </nav>
 
+      <ProfilModal open={profilOpen} onClose={() => setProfilOpen(false)} onSaved={toast} />
+
       <div className={'toast' + (toastMsg ? ' show' : '')} role="status" aria-live="polite">{toastMsg}</div>
     </div>
   );
```

- [ ] **Step 6: Tambahkan gaya Tahap 4 di akhir `app/globals.css`**

```css
/* Tahap 4: kartu Penawaran, Pembelian Demo, Laporan Portofolio, panel Kepemilikan, modal Profil & Penawaran, kuesioner */
.promo-badge{flex:none;padding:3px 10px;border-radius:999px;font-size:11.5px;font-weight:800;letter-spacing:.02em;color:var(--navy-900);background:var(--warn)}
.msg .disclaimer{margin-top:8px;font-size:11.5px;line-height:1.5}
.porto-amt{display:flex;flex-direction:column;align-items:flex-end;gap:2px}
.porto-amt small,.ring-total small.untung,.ring-total small.rugi{font-size:11.5px;font-weight:700}
.untung{color:var(--ok)}
.rugi{color:var(--bad)}
.porto-panel h2{margin:0 0 4px;font-size:14px;font-weight:800}
.porto-panel .kantong-list{margin-top:6px}
.porto-panel .kantong-list span,.porto-panel .kantong-list b{display:flex;flex-direction:column;gap:2px;min-width:0}
.porto-panel .kantong-list b{align-items:flex-end;text-align:right}
.porto-panel .kantong-list small{font-size:11.5px;font-weight:500;color:var(--txt2)}
.porto-panel .kantong-list small.untung{color:var(--ok);font-weight:700}
.porto-panel .kantong-list small.rugi{color:var(--bad);font-weight:700}
.porto-panel .tx-note{margin:6px 0 0}
.modal-backdrop{position:fixed;inset:0;z-index:30;display:flex;align-items:center;justify-content:center;padding:16px;background:rgba(4,16,40,.55)}
.modal{width:min(560px,100%);max-height:calc(100dvh - 32px);overflow-y:auto;padding:22px;outline:none}
.modal-head{display:flex;align-items:center;justify-content:space-between;gap:12px;margin-bottom:8px}
.modal-head h2{margin:0;font-size:18px;font-weight:800}
.modal-sec{padding:12px 0;border-top:1px solid rgba(255,255,255,.18)}
.modal-sec h3{margin:0 0 6px;font-size:14.5px;font-weight:800}
.modal .small,.auth-card .small{display:block;margin:6px 0 10px;font-size:12.5px;line-height:1.5;color:var(--txt2)}
.switch-row{display:flex;align-items:flex-start;gap:10px;font-size:13.5px;font-weight:600;cursor:pointer}
.switch-row input{width:20px;height:20px;margin:0;flex:none;accent-color:var(--sky-400)}
.kuesioner{display:flex;flex-direction:column;gap:12px}
.kuesioner-q{margin:0;padding:12px 14px;border-radius:16px;border:1px solid rgba(255,255,255,.25);background:rgba(255,255,255,.06)}
.kuesioner-q legend{padding:0 4px;font-weight:700;font-size:13.5px}
.kuesioner-opsi{display:flex;align-items:center;gap:10px;min-height:36px;font-size:13.5px;cursor:pointer}
.kuesioner-opsi input{width:18px;height:18px;margin:0;flex:none;accent-color:var(--sky-400)}
.kuesioner-hasil{margin:0;font-size:13px;font-weight:700;color:var(--sky-200)}
```

- [ ] **Step 7: Test dan build**

Run: `npm test` lalu `npm run build`
Expected: PASS dan build berhasil tanpa warning baru.

- [ ] **Step 8: Commit**

```bash
git add app/chat app/globals.css
git commit -m "feat(chat): offer, demo purchase, and portfolio cards, holdings panel, new demo buttons"
```

---

### Task 16: Dokumentasi

**Files:**
- Modify: `README.md`
- Check: `docs/specs/agent-keuangan.md` (bagian 7.4, 8, 9, 12 sudah diubah bersama commit plan ini)

- [ ] **Step 1: README**

1. Bagian "Menyiapkan Supabase dan API key" langkah 2: urutan migrasi menjadi `20261124000001_fondasi.sql`, lalu `20261126000001_alokasi.sql`, lalu `20261127000001_pengeluaran.sql`, lalu `20261128000001_investasi.sql` (masing-masing sekali, berurutan).
2. Bagian Fitur Chatbot, tambahkan poin:
   - **Profil Risiko**: kuesioner 5 pertanyaan di onboarding (boleh dilewati) dan di tombol **Profil & Penawaran** di atas chat, termasuk sakelar penawaran tanpa diminta.
   - **Penawaran Produk** dari Bank Nusa, Nusa Sekuritas, dan Nusa Kripto (fiktif), selalu berlabel Promosi dan disaring Profil Risiko. Muncul saat Anda bertanya ("aku mau coba reksadana"), setelah Rencana dengan pos Investasi diterapkan, saat Dana Darurat penuh, atau saat ringkasan belanja Hemat atau Aman (paling banyak 1 kali per minggu).
   - **Pembelian Demo**: nominal saran dihitung `lib/investasi.js` dan bisa diubah di kartu; pembelian baru terjadi setelah **Beli** atau jawaban "ya". Tidak ada uang yang benar-benar dikirim.
   - **Laporan Portofolio** ("investasiku gimana?") dan panel **Kepemilikan**, dengan nilai dari tombol Panel Demo **Simulasikan 1 bulan hasil investasi** (`lib/valuasi.js`).
   - Tombol Panel Demo **Penuhi Dana Darurat**. Catatan demo: target Dana Darurat 6× Pengeluaran Bulanan (sekitar Rp 54 juta untuk data seed), jadi klik **Gaji masuk** beberapa kali dulu.
   - Fitur investasi hanya ada di percakapan baru. Setelah update, tekan **Chat baru**.
3. Struktur proyek: tambahkan `lib/profilRisiko.js`, `lib/investasi.js`, `lib/pembelian.js`, `lib/valuasi.js`, `lib/portofolio.js`, dan `components/KuesionerRisiko.jsx`.

- [ ] **Step 2: Cek spec**

Pastikan bagian 7.4 cocok dengan keputusan di atas file plan ini. Jika ada keputusan yang berubah saat implementasi, perbarui 7.4 di commit ini.

- [ ] **Step 3: Commit**

```bash
git add README.md docs/specs/agent-keuangan.md
git commit -m "docs: Tahap 4 features, migration order, and implementation decisions"
```

---

### Task 17: Verifikasi live (dikerjakan controller, bukan subagent)

Prasyarat: pemilik repo sudah menjalankan `supabase/migrations/20261128000001_investasi.sql` di SQL Editor.

- [ ] Reset data demo. Saldo Total Rp 24.380.500, panel Kepemilikan belum tampil.
- [ ] Register akun baru: langkah Profil Risiko menampilkan 5 pertanyaan; semua jawaban poin 1 menghasilkan Konservatif; tombol Lewati tetap bisa dipakai.
- [ ] **Chat baru** (v4) dengan profil kosong, ketik "aku mau coba crypto". Agent menjelaskan crypto melebihi profil, dan kartu Pembelian Demo memuat Reksadana Pasar Uang Nusa dengan nominal saran Rp 3.070.000 (20% × (24.380.500 − 9.019.500), kelipatan 10.000). Tidak ada Produk berisiko di atas 1.
- [ ] Ubah nominal kartu menjadi 150.500 lalu **Simpan nominal**: catatan "nominal diubah … Rp 150.000" muncul. Ketik "ya": Saldo Total berkurang tepat Rp 150.000, kartu "Sudah dibeli", panel Kepemilikan menampilkan modal Rp 150.000, dan Transaksi "Reksadana Pasar Uang Nusa (Bank Nusa)" kanal Pembelian Demo tidak ikut di Ringkasan Bulanan.
- [ ] Ubah nominal di bawah minimal (50.000): muncul pesan minimal Rp 100.000. Ubah melebihi Saldo Bebas: muncul pesan Saldo Bebas.
- [ ] Klik **Simulasikan 1 bulan hasil investasi** dua kali, lalu tanya "investasiku gimana?". Kartu Laporan menampilkan untung atau rugi yang sama dengan panel Kepemilikan (valuasi bulan ke-2).
- [ ] Tanya "pengeluaranku bulan ini gimana?" saat Hemat atau Aman: kartu Ringkasan lalu kartu Penawaran muncul di giliran yang sama. Tanya lagi: kartu Penawaran **tidak** muncul lagi (batas mingguan).
- [ ] Matikan penawaran di **Profil & Penawaran**, Reset data demo, ulangi pertanyaan ringkasan: tidak ada kartu Penawaran.
- [ ] Nyalakan lagi, Reset, klik **Gaji masuk**, buka notifikasi, **Terapkan**: kartu Penawaran (Momen 2) muncul di akhir sesi Rencana. Klik **Tertarik**: kartu Pembelian Demo dengan nominal = min(pos Investasi, Saldo Bebas − Pengeluaran Bulanan) dibulatkan ke 10.000.
- [ ] Reset, klik **Gaji masuk** 3 kali lalu **Penuhi Dana Darurat**: Kantong Dana Darurat terisi sampai target, lonceng menyala; membukanya memulai sesi "Dari agent" dengan kartu Penawaran dan ucapan selamat. Membuka notifikasi yang sama lagi mengembalikan sesi yang sama. Dengan Saldo Bebas kurang, tombol menampilkan kekurangan dan tidak memindah dana.
- [ ] Atur Profil Risiko Moderat, Chat baru, ketik "aku mau reksadana saham": agent menyampaikan catatan profil (risiko 4 melebihi Moderat) dan kartu memuat Produk paling aman, Reksadana Pasar Uang Nusa. Lalu "aku mau reksadana": kartu memuat RD Pendapatan Tetap Nusa.
- [ ] Mode telepon (jika key Deepgram tersedia): "aku mau investasi deposito", lalu "ya". Pembelian berhasil jika nominal saran ≥ Rp 1.000.000.
- [ ] Sesi lama (v3) masih bisa dilanjutkan; tidak pernah muncul kartu Penawaran di sana.
- [ ] Isolasi: akun B mendapat 404 untuk `PATCH /api/actions/:id`, `/api/offers/:id/click`, dan notifikasi milik A, serta tidak bisa membaca `product_offers`, `holdings`, atau `holding_valuations` milik A lewat RLS. `products` dan `institutions` bisa dibaca.
- [ ] Usage di `chat_messages` putaran kedua menunjukkan `cached_tokens > 0` setelah beberapa giliran di sesi v4.

---

## Self-review (dijalankan penulis plan)

- **Cakupan spec Tahap 4 (bagian 11):**
  - Seed 3 Institusi dan Produknya, termasuk reksadana properti: Task 9 (sama dengan `KATALOG` Task 3).
  - Kuesioner Profil Risiko: Task 2 (skor), Task 14 (onboarding dan modal).
  - Filter risiko: Task 3 (`produkBoleh`, `pilihProduk`) dan Task 9 (`beli_produk_demo` mengecek ulang). Test "Produk berisiko tinggi tidak pernah muncul untuk konservatif atau profil kosong" ada di Task 3.
  - Momen Penawaran 1–4, batas mingguan, sakelar: Task 3 (`bolehTawaranProaktif`), Task 10 (`buatPenawaran`, `tawarkanDiSesi`), Task 11 (Momen 1 dan 4), Task 13 (Momen 2 dan 3).
  - Kartu Penawaran: Task 4 (teks), Task 15 (komponen).
  - Tool `mau_investasi` dan `minta_laporan`: Task 8 (definisi), Task 11 (eksekusi).
  - `lib/investasi.js`: Task 3. `beli_produk_demo` dan `holdings`: Task 9. `lib/valuasi.js`: Task 5. Kartu Laporan Portofolio: Task 6 dan 15. Panel Kepemilikan: Task 15. Tombol Panel Demo baru: Task 13 dan 15.
  - `PATCH /api/actions/:id` (spec bagian 9): Task 12. `POST /api/offers/:id/click`: Task 12. `/api/demo/valuasi` dan `/api/demo/dana-darurat-penuh`: Task 13.
  - Reset demo menghapus penawaran, Kepemilikan, dan valuasi: Task 9.
- **Kriteria selesai:**
  - Produk berisiko tinggi tidak pernah muncul untuk konservatif atau profil kosong: test Task 3 dan cek database Task 9.
  - Penawaran tanpa diminta paling banyak 1 per minggu: test Task 3 dan Task 17.
  - Pembelian Demo tidak pernah terjadi tanpa konfirmasi: uang hanya berubah lewat `jalankan_aksi` (Task 9) yang dipanggil tombol Beli (Task 12) atau "ya" (`putuskanDariJawaban`, Task 10). `mau_investasi` dan Tertarik hanya membuat Aksi Tertunda.
  - Nominal saran sesuai rumus 5.7 dan Q7: test Task 3.
  - Laporan sama dengan valuasi terakhir: `v_kepemilikan` (Task 9) mengambil valuasi `bulan_ke` terbesar, `hitungLaporan` diuji di Task 6, dan Task 17.
- **Prefix cache:** hash teks v1–v3 dan JSON tool v3 dikunci di Task 8. Semua teks kartu dan pembaruan baru deterministik (Task 4 dan 6, termasuk render ulang dari JSON). Edit nominal menambah baris `pembaruan`, tidak mengubah baris lama. Kartu Momen 4 disisipkan setelah baris tool. Penawaran tanpa diminta tidak pernah disisipkan ke sesi v1–v3.
- **Placeholder:** tidak ada TBD atau "seperti Task N"; semua kode baru ditulis lengkap, dan perubahan file lama ditulis sebagai diff lengkap.
- **Konsistensi nama:**
  - `card.jenis`: `'rencana'`, `'pengeluaran'`, `'ringkasan'`, `'penawaran'` (`offer_id`), `'pembelian'` (`action_id`), `'laporan'` (`data`).
  - `pending_actions.data` untuk `beli_produk`: `product_id`, `offer_id`, `nama_produk`, `institusi`, `jenis`, `risiko`, `minimal`, `imbal_hasil`, `disclaimer`, `nominal`, `nominal_saran`, `dasar_saran` (`dataPembelian`, dipakai `PembelianCard`, `renderKartuPembelian`, dan `jalankan_aksi` lewat `product_id`, `nominal`, `offer_id`).
  - Momen: `ditanya`, `rencana_investasi`, `dana_darurat_penuh`, `ringkasan_sehat` (SQL check, `MOMEN` di `lib/pembelian.js`, `buatPenawaran`).
  - Fungsi: `pilihProduk`, `produkBoleh`, `nominalSaran`, `periksaNominalBeli`, `bolehTawaranProaktif`, `mendukungInvestasi`, `tambahBaris`, `judulAksi`, `ubahNominalAksi`, `sebabGagal`, `muatKatalog`, `muatProduk`, `muatKonteksInvestasi`, `siapkanPembelian`, `catatPenawaranDitanya`, `muatLaporan`, `buatPenawaran`, `sisipkanKartuPenawaran`, `tawarkanDiSesi`, `sapaAgent`, `simulasikanBulan`, `hitungLaporan`, `persenTeks`, `basisPoin`, `isiDanaDarurat`, `hitungProfilRisiko`, `batasRisiko`, `labelProfil`.
  - Kolom `v_kepemilikan`: `holding_id`, `nama_produk`, `institusi`, `jenis`, `modal`, `bulan_ke`, `nilai_terkini`, `untung_rugi`, `created_at` (dipakai `muatLaporan`, `/api/demo/valuasi`, dan panel Kepemilikan).
- **Diverifikasi penulis plan:** semua lib murni, test, route, dan komponen di plan ini sudah dijalankan di salinan sementara repo: `npm test` lulus (16 file, 231 test), semua modul `app/`, `lib/`, dan `components/` bisa diimpor, dan halaman chat, onboarding, serta kartu bisa dirender di server. `next build` dan SQL belum bisa dijalankan di salinan itu, jadi tetap wajib dijalankan di Task 1, 10–15, dan 17.
