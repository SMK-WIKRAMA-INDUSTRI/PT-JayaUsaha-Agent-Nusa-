# Scan Struk Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Nasabah mengunggah foto struk di chat. Isinya dibaca Gemini, dipecah per Kategori Belanja, lalu dicatat sebagai Transaksi keluar setelah Nasabah meninjau Kartu Struk dan menekan Catat.

**Architecture:** Browser memperkecil foto lalu mengirimnya ke `POST /api/sessions/[id]/struk`. Route memanggil Gemini (`lib/server/gemini.js`) dan menyusun data dengan fungsi murni `lib/struk.js`, sehingga angka dihitung oleh kode, bukan oleh model. Setelah itu route membuat Aksi Tertunda `catat_struk` dan menyisipkan kartu `struk`. Konfirmasi memakai jalur Aksi Tertunda yang sudah ada. Fungsi Postgres `jalankan_aksi` membuat satu Transaksi per kategori secara atomik.

**Tech Stack:** Next.js 15 (App Router, route handler `runtime = 'nodejs'`), React 19, Supabase (Postgres + RLS), Gemini REST `generateContent`, Vitest.

**Spec:** `docs/superpowers/specs/2026-12-10-scan-struk-design.md`

**Branch:** `feat/scan-struk` (folder utama `D:\tefa v2`). Commit tanpa trailer Co-Authored-By.

---

## Peta file

| File | Status | Tanggung jawab |
| --- | --- | --- |
| `lib/struk.js` | baru | Fungsi murni: pembagian proporsional, `susunStruk`, `periksaRincian`, teks kartu, pembaruan, dan pembatalan |
| `lib/pengeluaran.js` | ubah | Ekspor `SEBAB_BATAL` supaya teks pembatalan dipakai bersama |
| `lib/server/aksi.js` | ubah | Teks untuk jenis `catat_struk`, `ubahRincianAksi` |
| `lib/server/gemini.js` | baru | Memanggil Gemini dan mengembalikan JSON mentah hasil baca struk |
| `supabase/migrations/20261210000001_struk.sql` | baru | Jenis `catat_struk` dan cabang baru di `jalankan_aksi` |
| `app/api/sessions/[id]/struk/route.js` | baru | Endpoint scan |
| `app/api/actions/[id]/route.js` | ubah | PATCH `{ rincian }` untuk `catat_struk` |
| `lib/api.js` | ubah | `scanStruk`, `updateActionRincian`, dan pesan 503 tanpa kode status |
| `lib/gambar.js` | baru | Memperkecil foto di browser dan mengubahnya ke base64 |
| `app/chat/StrukCard.jsx` | baru | Kartu Struk yang bisa diedit |
| `app/chat/page.jsx` | ubah | Tombol kamera, handler unggah, dan render kartu `struk` |
| `app/globals.css` | ubah | Gaya dropdown kategori dan tombol kamera |
| `tests/struk.test.js`, `tests/gemini.test.js`, `tests/aksi.test.js` | baru/ubah | Test |
| `CONTEXT.md`, `docs/adr/0008-nominal-struk-dari-foto.md`, `.env.example`, `README.md` | ubah/baru | Dokumentasi |

Jalankan semua test dengan `npm test` dari `D:\tefa v2`.

---

### Task 1: Pembagian proporsional dan `susunStruk`

**Files:**
- Create: `lib/struk.js`
- Test: `tests/struk.test.js`

- [ ] **Step 1: Tulis test yang gagal**

`tests/struk.test.js`:

```js
import { describe, expect, it } from 'vitest';
import { bagiProporsional, susunStruk } from '../lib/struk';

const struk = (o = {}) => ({
  adalah_struk: true,
  toko: 'Indomaret Pondok Labu',
  tanggal: '2026-12-09',
  barang: [
    { nama: 'Roti Tawar', harga: 20000, kategori: 'makan' },
    { nama: 'Susu UHT', harga: 30000, kategori: 'makan' },
    { nama: 'Coklat', harga: 15000, kategori: 'jajan' },
    { nama: 'Sabun Mandi', harga: 15000, kategori: 'lainnya' }
  ],
  diskon: 5000,
  pajak: 0,
  total: 75000,
  ...o
});

describe('bagiProporsional', () => {
  it('jumlah hasil selalu sama dengan total (largest remainder, seri ke urutan awal)', () => {
    expect(bagiProporsional(10, [1, 1, 1])).toEqual([4, 3, 3]);
    expect(bagiProporsional(100, [0, 5])).toEqual([0, 100]);
    expect(bagiProporsional(75000, [50000, 15000, 15000])).toEqual([46875, 14063, 14062]);
  });
  it('angka besar tetap tepat', () => {
    const hasil = bagiProporsional(99999999, [33333333, 33333333, 33333334]);
    expect(hasil.reduce((s, x) => s + x, 0)).toBe(99999999);
  });
});

describe('susunStruk', () => {
  it('mengelompokkan per kategori dan membagi diskon secara proporsional', () => {
    expect(susunStruk(struk())).toEqual({
      ok: true,
      data: {
        toko: 'Indomaret Pondok Labu',
        tanggal: '2026-12-09',
        total: 75000,
        rincian: [
          { kategori: 'makan', nominal: 46875, barang: ['Roti Tawar', 'Susu UHT'], catatan: 'Struk 9 Des 2026: Roti Tawar, Susu UHT' },
          { kategori: 'jajan', nominal: 14063, barang: ['Coklat'], catatan: 'Struk 9 Des 2026: Coklat' },
          { kategori: 'lainnya', nominal: 14062, barang: ['Sabun Mandi'], catatan: 'Struk 9 Des 2026: Sabun Mandi' }
        ]
      }
    });
  });
  it('pajak menaikkan nominal, jumlah rincian tetap sama dengan total', () => {
    const r = susunStruk(struk({ diskon: 0, pajak: 8800, total: 88800 }));
    expect(r.data.rincian.reduce((s, x) => s + x.nominal, 0)).toBe(88800);
  });
  it('kategori tidak dikenal menjadi lainnya dan harga string angka diterima', () => {
    const r = susunStruk(struk({ barang: [{ nama: 'Pulsa', harga: '50000', kategori: 'pulsa' }], total: 50000 }));
    expect(r.data.rincian).toEqual([{ kategori: 'lainnya', nominal: 50000, barang: ['Pulsa'], catatan: 'Struk 9 Des 2026: Pulsa' }]);
  });
  it('tanggal tidak valid menjadi null, toko kosong diberi nama default', () => {
    const r = susunStruk(struk({ toko: '  ', tanggal: '2026-02-31' }));
    expect(r.data.tanggal).toBeNull();
    expect(r.data.toko).toBe('Struk belanja');
    expect(r.data.rincian[0].catatan).toBe('Struk: Roti Tawar, Susu UHT');
  });
  it('menolak foto yang bukan struk', () => {
    expect(susunStruk(struk({ adalah_struk: false }))).toEqual({ ok: false, pesan: 'Foto ini sepertinya bukan struk belanja.' });
    expect(susunStruk(struk({ barang: [] }))).toEqual({ ok: false, pesan: 'Foto ini sepertinya bukan struk belanja.' });
    expect(susunStruk(null)).toEqual({ ok: false, pesan: 'Foto ini sepertinya bukan struk belanja.' });
  });
  it('menolak struk yang barangnya tidak terbaca', () => {
    expect(susunStruk(struk({ barang: [{ nama: '', harga: 1000, kategori: 'makan' }, { nama: 'X', harga: 0, kategori: 'makan' }] }))).toEqual({
      ok: false,
      pesan: 'Struk tidak terbaca jelas. Coba foto ulang dengan cahaya cukup.'
    });
  });
  it('menolak total yang tidak valid atau di atas batas', () => {
    const pesan = { ok: false, pesan: 'Total struk tidak terbaca.' };
    expect(susunStruk(struk({ total: 0 }))).toEqual(pesan);
    expect(susunStruk(struk({ total: 1.5 }))).toEqual(pesan);
    expect(susunStruk(struk({ total: 100000001 }))).toEqual(pesan);
  });
  it('memotong nama toko dan barang', () => {
    const r = susunStruk(struk({ toko: 'T'.repeat(80), barang: [{ nama: 'B'.repeat(60), harga: 1000, kategori: 'makan' }], total: 1000 }));
    expect(r.data.toko).toHaveLength(60);
    expect(r.data.rincian[0].barang[0]).toHaveLength(40);
  });
});
```

- [ ] **Step 2: Jalankan test, pastikan gagal**

Run: `npx vitest run tests/struk.test.js`
Expected: FAIL, karena `lib/struk.js` belum ada.

- [ ] **Step 3: Tulis implementasinya**

`lib/struk.js`:

```js
// Struk (spec 2026-12-10-scan-struk): menyusun hasil baca foto menjadi rincian per Kategori Belanja.
// Angka pembagian dihitung di sini (kode), bukan oleh model vision (ADR 0002, 0008).
import { fmtTanggal } from './format';
import { DAFTAR_KATEGORI, KATEGORI_BELANJA } from './kategori';

export const MAKS_TOTAL = 100000000;
const MAKS_TOKO = 60;
const MAKS_NAMA = 40;
const MAKS_BARANG = 50;
const MAKS_CATATAN = 200;

const BUKAN_STRUK = 'Foto ini sepertinya bukan struk belanja.';
const TIDAK_TERBACA = 'Struk tidak terbaca jelas. Coba foto ulang dengan cahaya cukup.';
const TOTAL_TIDAK_TERBACA = 'Total struk tidak terbaca.';

const gagal = (pesan) => ({ ok: false, pesan });
const bersih = (s, n) => String(s ?? '').replace(/\s+/g, ' ').trim().slice(0, n);
const angka = (v) => (typeof v === 'string' && /^\d+$/.test(v.trim()) ? Number(v.trim()) : v);
const bulatPositif = (n) => Number.isSafeInteger(n) && n > 0;
const kategoriValid = (k) => typeof k === 'string' && Object.hasOwn(KATEGORI_BELANJA, k);

function tanggalValid(s) {
  if (typeof s !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(s)) return null;
  const d = new Date(s + 'T00:00:00Z');
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s ? s : null;
}

export const catatanRincian = (tanggal, barang) =>
  `${tanggal ? `Struk ${fmtTanggal(tanggal)}` : 'Struk'}: ${barang.join(', ')}`.slice(0, MAKS_CATATAN);

// Membagi total sesuai bobot. Jumlah hasil selalu sama dengan total: dibulatkan ke bawah, lalu sisa rupiah
// diberikan ke sisa pembagian terbesar (seri: urutan lebih awal). BigInt supaya total × bobot tetap tepat.
export function bagiProporsional(total, bobot) {
  const t = BigInt(total);
  const jumlah = bobot.reduce((s, b) => s + BigInt(b), 0n);
  const hasil = bobot.map((b) => Number((t * BigInt(b)) / jumlah));
  const sisaBagi = bobot.map((b, i) => ({ i, r: (t * BigInt(b)) % jumlah }));
  sisaBagi.sort((a, b) => (a.r === b.r ? a.i - b.i : a.r > b.r ? -1 : 1));
  let sisa = total - hasil.reduce((s, x) => s + x, 0);
  for (let k = 0; sisa > 0; k++, sisa--) hasil[sisaBagi[k % sisaBagi.length].i]++;
  return hasil;
}

// hasil: JSON dari model vision (lib/server/gemini.js). Mengembalikan { ok, data } atau { ok: false, pesan }.
export function susunStruk(hasil) {
  if (!hasil || typeof hasil !== 'object' || hasil.adalah_struk !== true) return gagal(BUKAN_STRUK);
  if (!Array.isArray(hasil.barang) || !hasil.barang.length) return gagal(BUKAN_STRUK);
  const barang = hasil.barang
    .slice(0, MAKS_BARANG)
    .map((b) => ({
      nama: bersih(b && b.nama, MAKS_NAMA),
      harga: angka(b && b.harga),
      kategori: kategoriValid(b && b.kategori) ? b.kategori : 'lainnya'
    }))
    .filter((b) => b.nama && bulatPositif(b.harga) && b.harga <= MAKS_TOTAL);
  if (!barang.length) return gagal(TIDAK_TERBACA);
  const total = angka(hasil.total);
  if (!bulatPositif(total) || total > MAKS_TOTAL) return gagal(TOTAL_TIDAK_TERBACA);

  const tanggal = tanggalValid(hasil.tanggal);
  const kelompok = DAFTAR_KATEGORI.map((k) => ({ kategori: k, item: barang.filter((b) => b.kategori === k) })).filter((g) => g.item.length);
  const nominal = bagiProporsional(total, kelompok.map((g) => g.item.reduce((s, b) => s + b.harga, 0)));
  const rincian = kelompok
    .map((g, i) => {
      const nama = g.item.map((b) => b.nama);
      return { kategori: g.kategori, nominal: nominal[i], barang: nama, catatan: catatanRincian(tanggal, nama) };
    })
    .filter((r) => r.nominal > 0);

  return { ok: true, data: { toko: bersih(hasil.toko, MAKS_TOKO) || 'Struk belanja', tanggal, total, rincian } };
}
```

- [ ] **Step 4: Jalankan test, pastikan lolos**

Run: `npx vitest run tests/struk.test.js`
Expected: PASS (10 test).

- [ ] **Step 5: Commit**

```bash
git add lib/struk.js tests/struk.test.js
git commit -m "feat(struk): group receipt items by spending category and split the total"
```

---

### Task 2: `periksaRincian` dan teks Struk

**Files:**
- Modify: `lib/pengeluaran.js:43-54` (ekspor `SEBAB_BATAL`)
- Modify: `lib/struk.js`
- Test: `tests/struk.test.js`

- [ ] **Step 1: Tambah test yang gagal**

Tambahkan ke `tests/struk.test.js`. Gabungkan import baru ke baris import yang sudah ada:

```js
import { judulStruk, periksaRincian, renderKartuStruk, renderRincianDiubah, renderStrukBatal, renderStrukDicatat } from '../lib/struk';

const data = () => susunStruk(struk()).data;
const W = '2026-12-10T03:00:00Z';

describe('periksaRincian (edit di Kartu Struk)', () => {
  it('mengganti kategori dan nominal, lalu menghitung ulang total', () => {
    const r = periksaRincian(data(), [
      { kategori: 'makan', nominal: 46875 },
      { kategori: 'jajan', nominal: '20000' },
      { kategori: 'belanja', nominal: 14062 }
    ]);
    expect(r.ok).toBe(true);
    expect(r.data.total).toBe(80937);
    expect(r.data.rincian.map((x) => x.kategori)).toEqual(['makan', 'jajan', 'belanja']);
    expect(r.data.rincian[2]).toEqual({ kategori: 'belanja', nominal: 14062, barang: ['Sabun Mandi'], catatan: 'Struk 9 Des 2026: Sabun Mandi' });
  });
  it('kategori yang sama digabung beserta barangnya', () => {
    const r = periksaRincian(data(), [
      { kategori: 'makan', nominal: 46875 },
      { kategori: 'makan', nominal: 14063 },
      { kategori: 'lainnya', nominal: 14062 }
    ]);
    expect(r.data.rincian[0]).toEqual({
      kategori: 'makan',
      nominal: 60938,
      barang: ['Roti Tawar', 'Susu UHT', 'Coklat'],
      catatan: 'Struk 9 Des 2026: Roti Tawar, Susu UHT, Coklat'
    });
    expect(r.data.rincian).toHaveLength(2);
    expect(r.data.total).toBe(75000);
  });
  it('menolak bentuk, kategori, dan nominal yang tidak valid', () => {
    const salah = { ok: false, pesan: 'Rincian struk tidak valid.' };
    expect(periksaRincian(data(), null)).toEqual(salah);
    expect(periksaRincian(data(), [{ kategori: 'makan', nominal: 1 }])).toEqual(salah);
    expect(periksaRincian(data(), [{ kategori: 'x', nominal: 1 }, { kategori: 'jajan', nominal: 1 }, { kategori: 'lainnya', nominal: 1 }])).toEqual(salah);
    expect(periksaRincian(data(), [{ kategori: 'makan', nominal: 0 }, { kategori: 'jajan', nominal: 1 }, { kategori: 'lainnya', nominal: 1 }])).toEqual({
      ok: false,
      pesan: 'Nominal setiap kategori harus lebih dari 0.'
    });
    expect(periksaRincian(data(), [{ kategori: 'makan', nominal: 99999999 }, { kategori: 'jajan', nominal: 2 }, { kategori: 'lainnya', nominal: 1 }])).toEqual({
      ok: false,
      pesan: 'Total struk paling banyak Rp 100.000.000.'
    });
  });
});

describe('teks Struk', () => {
  it('judul, kartu, dicatat, batal, dan rincian diubah', () => {
    const d = data();
    expect(judulStruk(d)).toBe('Rp 75.000 – Struk Indomaret Pondok Labu (9 Des 2026)');
    expect(judulStruk({ ...d, tanggal: null })).toBe('Rp 75.000 – Struk Indomaret Pondok Labu');
    expect(renderKartuStruk(d)).toBe(
      [
        'KARTU STRUK',
        'Catat Rp 75.000 – Struk Indomaret Pondok Labu (9 Des 2026)?',
        'Rincian: Makan Rp 46.875 (Roti Tawar, Susu UHT); Jajan Rp 14.063 (Coklat); Lainnya Rp 14.062 (Sabun Mandi)',
        'Belum tercatat. Nasabah bisa mengubah kategori atau nominal di kartu, lalu menekan Catat atau menjawab "ya" untuk mencatatnya, atau menekan Batal.'
      ].join('\n')
    );
    expect(renderStrukDicatat(d, 1000000, W)).toBe(
      'Struk dicatat (10 Des 2026 10:00 WIB): Rp 75.000 – Struk Indomaret Pondok Labu (9 Des 2026), menjadi 3 Transaksi: Makan Rp 46.875, Jajan Rp 14.063, Lainnya Rp 14.062. Saldo Bebas sekarang Rp 1.000.000.'
    );
    expect(renderStrukDicatat(d, null, W)).toBe(
      'Struk dicatat (10 Des 2026 10:00 WIB): Rp 75.000 – Struk Indomaret Pondok Labu (9 Des 2026), menjadi 3 Transaksi: Makan Rp 46.875, Jajan Rp 14.063, Lainnya Rp 14.062.'
    );
    expect(renderStrukBatal(d, 'nasabah', W)).toBe(
      'Struk Rp 75.000 – Struk Indomaret Pondok Labu (9 Des 2026) dibatalkan (10 Des 2026 10:00 WIB) karena ditolak nasabah. Belum ada yang tercatat.'
    );
    expect(renderRincianDiubah(d, W)).toBe(
      'Nasabah mengubah rincian Struk Indomaret Pondok Labu menjadi Makan Rp 46.875, Jajan Rp 14.063, Lainnya Rp 14.062 (total Rp 75.000) (10 Des 2026 10:00 WIB). Belum dicatat; rincian ini yang berlaku.'
    );
  });
});
```

- [ ] **Step 2: Jalankan test, pastikan gagal**

Run: `npx vitest run tests/struk.test.js`
Expected: FAIL, karena `periksaRincian` dan fungsi teks belum diekspor.

- [ ] **Step 3: Ekspor `SEBAB_BATAL` dari `lib/pengeluaran.js`**

Ganti `const SEBAB = {` dengan `export const SEBAB_BATAL = {`, lalu ubah pemakaiannya di `renderPengeluaranBatal`:

```js
  return `Catatan Pengeluaran ${judulPengeluaran(d)} dibatalkan (${fmtWaktu(waktu)}) ${SEBAB_BATAL[sebab] || ''}. Belum ada yang tercatat.`.replace(' .', '.');
```

- [ ] **Step 4: Tambahkan ke `lib/struk.js`**

Ubah import di atas file menjadi:

```js
import { fmtTanggal, fmtWaktu, rp } from './format';
import { DAFTAR_KATEGORI, KATEGORI_BELANJA, labelKategori } from './kategori';
import { SEBAB_BATAL } from './pengeluaran';
```

Tambahkan di akhir file:

```js
const RINCIAN_SALAH = 'Rincian struk tidak valid.';

// Edit dari Kartu Struk. baru: [{ kategori, nominal }] dengan urutan dan jumlah sama dengan data.rincian
// (barang ikut baris asalnya). Kategori yang sama digabung, total dihitung ulang dari rincian.
export function periksaRincian(data, baru) {
  if (!data || !Array.isArray(data.rincian) || !Array.isArray(baru) || baru.length !== data.rincian.length) return gagal(RINCIAN_SALAH);
  const baris = [];
  for (let i = 0; i < baru.length; i++) {
    const r = baru[i];
    if (!r || !kategoriValid(r.kategori)) return gagal(RINCIAN_SALAH);
    const nominal = angka(r.nominal);
    if (!bulatPositif(nominal)) return gagal('Nominal setiap kategori harus lebih dari 0.');
    baris.push({ kategori: r.kategori, nominal, barang: data.rincian[i].barang });
  }
  const rincian = DAFTAR_KATEGORI.map((k) => baris.filter((b) => b.kategori === k))
    .filter((g) => g.length)
    .map((g) => {
      const barang = g.flatMap((b) => b.barang);
      return { kategori: g[0].kategori, nominal: g.reduce((s, b) => s + b.nominal, 0), barang, catatan: catatanRincian(data.tanggal, barang) };
    });
  const total = rincian.reduce((s, r) => s + r.nominal, 0);
  if (total > MAKS_TOTAL) return gagal(`Total struk paling banyak ${rp(MAKS_TOTAL)}.`);
  return { ok: true, data: { ...data, total, rincian } };
}

const daftarRincian = (d) => d.rincian.map((r) => `${labelKategori(r.kategori)} ${rp(r.nominal)}`).join(', ');

export const judulStruk = (d) => `${rp(d.total)} – Struk ${d.toko}${d.tanggal ? ` (${fmtTanggal(d.tanggal)})` : ''}`;

export function renderKartuStruk(d) {
  return [
    'KARTU STRUK',
    `Catat ${judulStruk(d)}?`,
    'Rincian: ' + d.rincian.map((r) => `${labelKategori(r.kategori)} ${rp(r.nominal)} (${r.barang.join(', ')})`).join('; '),
    'Belum tercatat. Nasabah bisa mengubah kategori atau nominal di kartu, lalu menekan Catat atau menjawab "ya" untuk mencatatnya, atau menekan Batal.'
  ].join('\n');
}

export function renderStrukDicatat(d, saldoBebas, waktu) {
  const saldo = saldoBebas === null || saldoBebas === undefined ? '' : ` Saldo Bebas sekarang ${rp(saldoBebas)}.`;
  return `Struk dicatat (${fmtWaktu(waktu)}): ${judulStruk(d)}, menjadi ${d.rincian.length} Transaksi: ${daftarRincian(d)}.${saldo}`;
}

export const renderStrukBatal = (d, sebab, waktu) =>
  `Struk ${judulStruk(d)} dibatalkan (${fmtWaktu(waktu)}) ${SEBAB_BATAL[sebab] || ''}. Belum ada yang tercatat.`.replace(' .', '.');

export const renderRincianDiubah = (d, waktu) =>
  `Nasabah mengubah rincian Struk ${d.toko} menjadi ${daftarRincian(d)} (total ${rp(d.total)}) (${fmtWaktu(waktu)}). Belum dicatat; rincian ini yang berlaku.`;
```

- [ ] **Step 5: Jalankan semua test, pastikan lolos**

Run: `npm test`
Expected: PASS. Termasuk `tests/pengeluaran.test.js`, yang membuktikan teks pembatalan Catatan Pengeluaran tidak berubah.

- [ ] **Step 6: Commit**

```bash
git add lib/struk.js lib/pengeluaran.js tests/struk.test.js
git commit -m "feat(struk): validate card edits and add receipt card texts"
```

---

### Task 3: Aksi Tertunda jenis `catat_struk` di server

**Files:**
- Modify: `lib/server/aksi.js`
- Test: `tests/aksi.test.js`

- [ ] **Step 1: Tambah test yang gagal**

Tambahkan ke `tests/aksi.test.js` dan ubah import-nya menjadi `import { judulAksi, sebabGagal, sebabGagalJawaban } from '../lib/server/aksi';`:

```js
describe('judulAksi', () => {
  it('memakai judul Struk untuk jenis catat_struk', () => {
    const data = { toko: 'Indomaret', tanggal: null, total: 75000, rincian: [] };
    expect(judulAksi({ jenis: 'catat_struk', data })).toBe('Rp 75.000 – Struk Indomaret');
  });
});
```

- [ ] **Step 2: Jalankan test, pastikan gagal**

Run: `npx vitest run tests/aksi.test.js`
Expected: FAIL. Saat ini fungsinya jatuh ke `judulPengeluaran`, yang menghasilkan teks lain.

- [ ] **Step 3: Ubah `lib/server/aksi.js`**

Tambahkan import:

```js
import { judulStruk, renderRincianDiubah, renderStrukBatal, renderStrukDicatat } from '../struk';
```

Ubah komentar jenis dan `TEKS`:

```js
// Jenis: catat_pengeluaran (Tahap 3), beli_produk (Pembelian Demo, Tahap 4), catat_struk (Scan Struk).
```

```js
const TEKS = {
  catat_pengeluaran: { judul: judulPengeluaran, batal: renderPengeluaranBatal, jalan: renderPengeluaranDicatat },
  beli_produk: { judul: judulPembelian, batal: renderPembelianBatal, jalan: renderPembelianDibeli },
  catat_struk: { judul: judulStruk, batal: renderStrukBatal, jalan: renderStrukDicatat }
};
```

Ganti fungsi `ubahNominalAksi` dengan:

```js
// Menyimpan data aksi yang diedit Nasabah di kartu. Baris kartu lama tidak diubah (prefix cache); perubahan
// dicatat sebagai pesan pembaruan. Mengembalikan data aksi terbaru, atau null jika aksi sudah tidak menunggu.
async function simpanDataAksi(admin, aksi, data, pembaruan) {
  const { data: rows } = await admin.from('pending_actions').update({ data }).eq('id', aksi.id).eq('status', 'menunggu').select('id');
  if (!rows || !rows.length) return null;
  await tambahPembaruan(admin, aksi, pembaruan);
  return data;
}

// Nasabah mengubah nominal Pembelian Demo di kartu.
export function ubahNominalAksi(admin, aksi, nominal) {
  const data = { ...aksi.data, nominal };
  return simpanDataAksi(admin, aksi, data, renderNominalDiubah(data, new Date().toISOString()));
}

// Nasabah mengubah rincian Kartu Struk. data sudah divalidasi periksaRincian.
export const ubahRincianAksi = (admin, aksi, data) => simpanDataAksi(admin, aksi, data, renderRincianDiubah(data, new Date().toISOString()));
```

- [ ] **Step 4: Jalankan semua test, pastikan lolos**

Run: `npm test`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add lib/server/aksi.js tests/aksi.test.js
git commit -m "feat(struk): support catat_struk pending actions and card edits on the server"
```

---

### Task 4: Migrasi database

**Files:**
- Create: `supabase/migrations/20261210000001_struk.sql`

- [ ] **Step 1: Tulis migrasi**

```sql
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
```

- [ ] **Step 2: Terapkan ke database Supabase dev**

Cara ini sama dengan README langkah 2: buka **SQL Editor** di project Supabase, tempel isi file, lalu klik Run.
Expected: `Success. No rows returned`.

Cek di SQL Editor:

```sql
select pg_get_constraintdef(oid) from pg_constraint where conname = 'pending_actions_jenis_check';
```

Expected: definisinya memuat `'catat_struk'::text`.

- [ ] **Step 3: Commit**

```bash
git add supabase/migrations/20261210000001_struk.sql
git commit -m "feat(db): record a confirmed receipt as one transaction per spending category"
```

---

### Task 5: Klien Gemini

**Files:**
- Create: `lib/server/gemini.js`
- Test: `tests/gemini.test.js`

- [ ] **Step 1: Tulis test yang gagal**

`tests/gemini.test.js`:

```js
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { bacaStruk, geminiSiap } from '../lib/server/gemini';

const jawab = (status, body) => vi.fn().mockResolvedValue(new Response(typeof body === 'string' ? body : JSON.stringify(body), { status }));
const isi = { adalah_struk: true, toko: 'Indomaret', tanggal: '2026-12-09', barang: [{ nama: 'Roti', harga: 20000, kategori: 'makan' }], diskon: 0, pajak: 0, total: 20000 };

beforeEach(() => {
  process.env.GEMINI_API_KEY = 'kunci-tes';
  delete process.env.GEMINI_MODEL;
});
afterEach(() => {
  delete process.env.GEMINI_API_KEY;
});

describe('geminiSiap', () => {
  it('bergantung pada GEMINI_API_KEY', () => {
    expect(geminiSiap()).toBe(true);
    delete process.env.GEMINI_API_KEY;
    expect(geminiSiap()).toBe(false);
  });
});

describe('bacaStruk', () => {
  it('mengirim foto inline dengan skema JSON dan mengembalikan hasil yang sudah di-parse', async () => {
    const fetchFn = jawab(200, { candidates: [{ content: { parts: [{ text: JSON.stringify(isi) }] } }] });
    await expect(bacaStruk({ mime: 'image/jpeg', data: 'QUJD' }, { fetchFn })).resolves.toEqual(isi);
    const [url, init] = fetchFn.mock.calls[0];
    expect(url).toBe('https://generativelanguage.googleapis.com/v1beta/models/gemini-3.8-flash:generateContent');
    expect(init.headers['x-goog-api-key']).toBe('kunci-tes');
    const body = JSON.parse(init.body);
    expect(body.contents[0].parts[0]).toEqual({ inline_data: { mime_type: 'image/jpeg', data: 'QUJD' } });
    expect(body.generationConfig.responseMimeType).toBe('application/json');
    expect(body.generationConfig.responseSchema.required).toEqual(['adalah_struk', 'barang', 'total']);
  });
  it('memakai GEMINI_MODEL jika diisi', async () => {
    process.env.GEMINI_MODEL = 'gemini-lain';
    const fetchFn = jawab(200, { candidates: [{ content: { parts: [{ text: '{}' }] } }] });
    await bacaStruk({ mime: 'image/png', data: 'QQ==' }, { fetchFn });
    expect(fetchFn.mock.calls[0][0]).toContain('/models/gemini-lain:generateContent');
  });
  it('429 menjadi pesan sibuk', async () => {
    await expect(bacaStruk({ mime: 'image/jpeg', data: 'QQ==' }, { fetchFn: jawab(429, {}) })).rejects.toMatchObject({
      status: 429,
      message: 'Pembaca struk sedang sibuk. Coba lagi sebentar lagi.'
    });
  });
  it('HTTP gagal, jawaban rusak, atau jaringan putus menjadi 502', async () => {
    const harap = { status: 502, message: 'Struk gagal dibaca. Coba lagi.' };
    await expect(bacaStruk({ mime: 'image/jpeg', data: 'QQ==' }, { fetchFn: jawab(500, {}) })).rejects.toMatchObject(harap);
    await expect(bacaStruk({ mime: 'image/jpeg', data: 'QQ==' }, { fetchFn: jawab(200, { candidates: [] }) })).rejects.toMatchObject(harap);
    await expect(bacaStruk({ mime: 'image/jpeg', data: 'QQ==' }, { fetchFn: vi.fn().mockRejectedValue(new Error('fetch failed')) })).rejects.toMatchObject(harap);
  });
});
```

- [ ] **Step 2: Jalankan test, pastikan gagal**

Run: `npx vitest run tests/gemini.test.js`
Expected: FAIL, karena `lib/server/gemini.js` belum ada.

- [ ] **Step 3: Tulis implementasinya**

`lib/server/gemini.js`:

```js
// Membaca foto struk dengan Gemini (generateContent + inline_data + responseSchema). Hanya membaca:
// angka disusun dan divalidasi lib/struk.js, uang berubah hanya lewat Aksi Tertunda (ADR 0007, 0008).
// API key hanya ada di env server. Foto tidak disimpan.
import { DAFTAR_KATEGORI } from '../kategori';

const BASE = 'https://generativelanguage.googleapis.com/v1beta/models/';
const model = () => process.env.GEMINI_MODEL || 'gemini-3.8-flash';
const GAGAL = 'Struk gagal dibaca. Coba lagi.';

export const geminiSiap = () => !!process.env.GEMINI_API_KEY;

export class GagalBaca extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

export const SKEMA_STRUK = {
  type: 'OBJECT',
  properties: {
    adalah_struk: { type: 'BOOLEAN' },
    toko: { type: 'STRING' },
    tanggal: { type: 'STRING', description: 'YYYY-MM-DD, kosong jika tidak terbaca' },
    barang: {
      type: 'ARRAY',
      items: {
        type: 'OBJECT',
        properties: {
          nama: { type: 'STRING' },
          harga: { type: 'INTEGER', description: 'harga baris setelah dikali jumlah, rupiah bulat' },
          kategori: { type: 'STRING', enum: DAFTAR_KATEGORI }
        },
        required: ['nama', 'harga', 'kategori']
      }
    },
    diskon: { type: 'INTEGER' },
    pajak: { type: 'INTEGER' },
    total: { type: 'INTEGER', description: 'total yang dibayar, rupiah bulat' }
  },
  required: ['adalah_struk', 'barang', 'total']
};

export const INSTRUKSI_STRUK = [
  'Baca foto struk belanja Indonesia ini.',
  'Isi adalah_struk = false jika foto bukan struk atau nota belanja.',
  'Tulis semua angka sebagai rupiah bulat tanpa titik, koma, atau "Rp" (contoh: Rp12.500 ditulis 12500).',
  'Untuk setiap baris barang, pakai harga baris setelah dikali jumlah. Jangan masukkan baris subtotal, pajak, diskon, tunai, atau kembalian sebagai barang.',
  'total adalah jumlah akhir yang dibayar (setelah diskon dan pajak), bukan uang tunai yang diserahkan.',
  'Pilih kategori setiap barang: makan (bahan makanan, makanan pokok, makan di tempat), jajan (camilan, minuman, kopi), belanja (pakaian, barang rumah tangga tahan lama, elektronik), transportasi (bensin, parkir, tol, ojek), tagihan (listrik, pulsa, air, internet), hiburan (tiket, game, langganan hiburan), lainnya (selain itu, termasuk sabun dan perlengkapan mandi).',
  'Tanggal dalam format YYYY-MM-DD.'
].join(' ');

// foto: { mime, data } dengan data base64 tanpa awalan data:. Mengembalikan objek JSON sesuai SKEMA_STRUK
// (belum divalidasi), atau melempar GagalBaca { status, message } dengan pesan untuk Nasabah.
export async function bacaStruk(foto, { fetchFn = fetch } = {}) {
  let res;
  try {
    res = await fetchFn(`${BASE}${encodeURIComponent(model())}:generateContent`, {
      method: 'POST',
      signal: AbortSignal.timeout(30000),
      headers: { 'x-goog-api-key': process.env.GEMINI_API_KEY, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [{ parts: [{ inline_data: { mime_type: foto.mime, data: foto.data } }, { text: INSTRUKSI_STRUK }] }],
        generationConfig: { responseMimeType: 'application/json', responseSchema: SKEMA_STRUK, temperature: 0 }
      })
    });
  } catch (e) {
    console.error('[struk] Gemini tidak terjangkau:', e && e.message);
    throw new GagalBaca(502, GAGAL);
  }
  if (res.status === 429) throw new GagalBaca(429, 'Pembaca struk sedang sibuk. Coba lagi sebentar lagi.');
  if (!res.ok) {
    console.error('[struk] Gemini menolak permintaan: HTTP', res.status);
    throw new GagalBaca(502, GAGAL);
  }
  try {
    const j = await res.json();
    const teks = j.candidates[0].content.parts.map((p) => p.text || '').join('');
    return JSON.parse(teks);
  } catch {
    console.error('[struk] jawaban Gemini tidak bisa dibaca');
    throw new GagalBaca(502, GAGAL);
  }
}
```

- [ ] **Step 4: Jalankan test, pastikan lolos**

Run: `npx vitest run tests/gemini.test.js`
Expected: PASS (5 test).

- [ ] **Step 5: Commit**

```bash
git add lib/server/gemini.js tests/gemini.test.js
git commit -m "feat(struk): read receipt photos with Gemini structured output"
```

---

### Task 6: Endpoint scan dan PATCH rincian

**Files:**
- Create: `app/api/sessions/[id]/struk/route.js`
- Modify: `app/api/actions/[id]/route.js` (seluruh isi)

- [ ] **Step 1: Buat `app/api/sessions/[id]/struk/route.js`**

```js
import { getUser } from '../../../../../lib/supabase/server';
import { createAdminClient } from '../../../../../lib/supabase/admin';
import { fail } from '../../../../../lib/server/http';
import { bacaStruk, geminiSiap } from '../../../../../lib/server/gemini';
import { aksiMenunggu, batalkanAksi } from '../../../../../lib/server/aksi';
import { tambahBaris } from '../../../../../lib/server/riwayat';
import { renderKartuStruk, susunStruk } from '../../../../../lib/struk';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 60;

const MIME = ['image/jpeg', 'image/png', 'image/webp'];
const MAKS_BASE64 = Math.ceil((4 * 1024 * 1024) / 3) * 4; // 4 MB setelah di-decode
const FOTO_SALAH = 'Pilih foto JPG, PNG, atau WEBP di bawah 4 MB.';

// POST { mime, data (base64) }: membaca foto struk, lalu menyiapkan Aksi Tertunda catat_struk dan Kartu Struk.
// Foto tidak disimpan. Uang belum berubah; Nasabah mengonfirmasi lewat kartu atau jawaban "ya" (ADR 0007, 0008).
export async function POST(req, { params }) {
  const { id } = await params;
  const { supabase, user } = await getUser();
  if (!user) return fail(401, 'Silakan masuk dulu.');

  let mime;
  let data;
  try {
    const j = await req.json();
    mime = j && j.mime;
    data = j && j.data;
  } catch {
    return fail(400, 'Body harus berupa JSON.');
  }
  if (!MIME.includes(mime) || typeof data !== 'string' || !data || data.length > MAKS_BASE64 || !/^[A-Za-z0-9+/]+={0,2}$/.test(data)) {
    return fail(400, FOTO_SALAH);
  }
  if (!geminiSiap()) return fail(503, 'Fitur scan struk belum aktif.');

  const { data: session } = await supabase.from('chat_sessions').select('id').eq('id', id).maybeSingle();
  if (!session) return fail(404, 'Percakapan tidak ditemukan.');

  let hasil;
  try {
    hasil = await bacaStruk({ mime, data });
  } catch (e) {
    return fail((e && e.status) || 502, (e && e.message) || 'Struk gagal dibaca. Coba lagi.');
  }
  const cek = susunStruk(hasil);
  if (!cek.ok) return fail(422, cek.pesan);

  const admin = createAdminClient();
  // Paling banyak satu Aksi Tertunda per sesi: aksi lama dibatalkan dengan baris pembaruan.
  const lama = await aksiMenunggu(admin, id);
  if (lama) await batalkanAksi(admin, lama, 'diganti');
  const { data: aksi, error } = await admin
    .from('pending_actions')
    .insert({ user_id: user.id, session_id: id, jenis: 'catat_struk', data: cek.data })
    .select('id')
    .single();
  if (error) return fail(500, error.message);
  try {
    await tambahBaris(admin, { sessionId: id, userId: user.id, role: 'kartu', content: renderKartuStruk(cek.data), card: { jenis: 'struk', action_id: aksi.id } });
  } catch (e) {
    // Tanpa kartu, Nasabah tidak bisa mengonfirmasi: aksinya dibatalkan diam-diam supaya tidak menunggu tanpa terlihat.
    await admin.from('pending_actions').update({ status: 'batal', diputuskan_at: new Date().toISOString() }).eq('id', aksi.id);
    return fail(500, (e && e.message) || 'Kartu Struk gagal disimpan.');
  }
  return Response.json({ action_id: aksi.id });
}
```

- [ ] **Step 2: Ganti seluruh isi `app/api/actions/[id]/route.js`**

```js
import { getUser } from '../../../../lib/supabase/server';
import { createAdminClient } from '../../../../lib/supabase/admin';
import { periksaNominalBeli } from '../../../../lib/investasi';
import { periksaRincian } from '../../../../lib/struk';
import { fail } from '../../../../lib/server/http';
import { KOLOM_AKSI, batalkanAksi, kedaluwarsa, ubahNominalAksi, ubahRincianAksi } from '../../../../lib/server/aksi';
import { muatKantongInvestasi } from '../../../../lib/server/investasi';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const BISA_DIUBAH = ['beli_produk', 'catat_struk'];

// PATCH mengubah aksi yang masih menunggu. Uang belum berubah; aksi tetap menunggu tombol atau jawaban "ya".
// - beli_produk, { nominal }: Nasabah mengubah nominal Pembelian Demo (spec bagian 9). Divalidasi minimal pembelian
//   dan Saldo Bebas + Kantong Investasi (Kantong Investasi dipakai dulu saat dibeli), dibulatkan ke bawah ke kelipatan 1.000.
// - catat_struk, { rincian }: Nasabah mengubah kategori atau nominal di Kartu Struk (periksaRincian).
export async function PATCH(req, { params }) {
  const { id } = await params;
  const { user } = await getUser();
  if (!user) return fail(401, 'Silakan masuk dulu.');
  let body;
  try {
    body = (await req.json()) || {};
  } catch {
    return fail(400, 'Body harus berupa JSON.');
  }

  const admin = createAdminClient();
  const { data: aksi } = await admin.from('pending_actions').select(KOLOM_AKSI).eq('id', id).maybeSingle();
  if (!aksi || aksi.user_id !== user.id) return fail(404, 'Aksi tidak ditemukan.');
  if (!BISA_DIUBAH.includes(aksi.jenis)) return fail(400, 'Aksi ini tidak bisa diubah.');
  if (aksi.status !== 'menunggu') return fail(409, 'Aksi ini sudah dijalankan atau dibatalkan.');
  if (kedaluwarsa(aksi)) {
    await batalkanAksi(admin, aksi, 'kedaluwarsa');
    return fail(409, 'Aksi ini sudah kedaluwarsa. Sampaikan lagi ke Agent Nusa kalau masih mau.');
  }

  if (aksi.jenis === 'catat_struk') {
    const cek = periksaRincian(aksi.data, body.rincian);
    if (!cek.ok) return fail(400, cek.pesan);
    const data = await ubahRincianAksi(admin, aksi, cek.data);
    if (!data) return fail(409, 'Aksi ini sudah dijalankan atau dibatalkan.');
    return Response.json({ action: { id, data } });
  }

  const [{ data: saldo }, kantongInvestasi] = await Promise.all([
    admin.from('v_saldo_bebas').select('saldo_bebas').eq('user_id', user.id).maybeSingle(),
    muatKantongInvestasi(admin, user.id).catch(() => 0)
  ]);
  const cek = periksaNominalBeli({ nominal: body.nominal, minimal: aksi.data.minimal, saldoBebas: saldo ? Number(saldo.saldo_bebas) : null, kantongInvestasi });
  if (!cek.ok) return fail(400, cek.pesan);
  if (cek.nominal === Number(aksi.data.nominal)) return Response.json({ action: { id, nominal: cek.nominal } });

  const data = await ubahNominalAksi(admin, aksi, cek.nominal);
  if (!data) return fail(409, 'Aksi ini sudah dijalankan atau dibatalkan.');
  return Response.json({ action: { id, nominal: data.nominal } });
}
```

Catatan: pesan 400 untuk jenis yang tidak bisa diubah berganti dari "Nominal aksi ini tidak bisa diubah." menjadi "Aksi ini tidak bisa diubah.". Jalankan `grep -rn "Nominal aksi ini tidak bisa diubah" app lib tests` dulu. Jika ada yang memakai teks lama, sesuaikan.

- [ ] **Step 3: Pastikan build dan test tetap jalan**

Run: `npm test`, lalu `npm run build`
Expected: test PASS, build sukses tanpa error import.

- [ ] **Step 4: Commit**

```bash
git add "app/api/sessions/[id]/struk/route.js" "app/api/actions/[id]/route.js"
git commit -m "feat(struk): add the receipt scan endpoint and card edits for receipts"
```

---

### Task 7: Klien browser (API, perkecil foto, Kartu Struk)

**Files:**
- Modify: `lib/api.js`
- Create: `lib/gambar.js`
- Create: `app/chat/StrukCard.jsx`
- Modify: `app/globals.css` (setelah baris `.card-hint{...}`)

- [ ] **Step 1: `lib/api.js`**

Di `friendlyError`, sebelum baris `// Penolakan validasi (4xx)...`, tambahkan:

```js
  if (status === 503 && msg) return msg; // fitur yang belum diaktifkan di server, misalnya scan struk
```

Setelah `updateActionNominal`, tambahkan:

```js
// Mengubah rincian Kartu Struk yang masih menunggu. rincian: [{ kategori, nominal }] sesuai urutan baris kartu.
export async function updateActionRincian(id, rincian) {
  return (await request(`/api/actions/${encodeURIComponent(id)}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ rincian }) })).json();
}

// Mengunggah foto struk (sudah diperkecil, base64) ke sesi. Server menyisipkan Kartu Struk. { action_id }.
export async function scanStruk(id, foto) {
  return (await request(`/api/sessions/${encodeURIComponent(id)}/struk`, postJson(foto))).json();
}
```

- [ ] **Step 2: Buat `lib/gambar.js`**

```js
// Memperkecil foto di browser sebelum diunggah: sisi terpanjang paling banyak 1600 px, JPEG.
// Kualitas diturunkan bertahap jika hasilnya masih lebih dari 3 MB (batas body di Vercel 4,5 MB, base64 menambah 33%).
const SISI_MAKS = 1600;
const BATAS_BYTE = 3 * 1024 * 1024;
const KUALITAS = [0.85, 0.7, 0.55];

function keBase64(buf) {
  let s = '';
  for (let i = 0; i < buf.length; i += 0x8000) s += String.fromCharCode.apply(null, buf.subarray(i, i + 0x8000));
  return btoa(s);
}

// Mengembalikan { mime: 'image/jpeg', data } dengan data base64 tanpa awalan data:.
export async function perkecilFoto(file) {
  let bitmap;
  try {
    bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });
  } catch {
    throw new Error('Foto tidak bisa dibuka. Pilih foto JPG atau PNG.');
  }
  const skala = Math.min(1, SISI_MAKS / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(bitmap.width * skala));
  canvas.height = Math.max(1, Math.round(bitmap.height * skala));
  canvas.getContext('2d').drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  for (const q of KUALITAS) {
    const blob = await new Promise((r) => canvas.toBlob(r, 'image/jpeg', q));
    if (!blob) break;
    if (blob.size <= BATAS_BYTE || q === KUALITAS[KUALITAS.length - 1]) {
      return { mime: 'image/jpeg', data: keBase64(new Uint8Array(await blob.arrayBuffer())) };
    }
  }
  throw new Error('Foto tidak bisa diproses. Coba foto lain.');
}
```

- [ ] **Step 3: Buat `app/chat/StrukCard.jsx`**

```jsx
'use client';

import { useEffect, useState } from 'react';
import { cancelAction, confirmAction, updateActionRincian } from '../../lib/api';
import { fmtTanggal, rp } from '../../lib/format';
import { DAFTAR_KATEGORI, labelKategori } from '../../lib/kategori';
import { createClient } from '../../lib/supabase/browser';

const KOLOM = 'id, status, data, kedaluwarsa_at';
const keDraft = (d) => d.rincian.map((r) => ({ kategori: r.kategori, nominal: String(r.nominal) }));
const angka = (s) => Number(String(s).replace(/\D/g, '')) || 0;

// Kartu Struk (Aksi Tertunda catat_struk, ADR 0007 dan 0008). Status dibaca langsung dari tabel (RLS).
// Selama menunggu, kategori dan nominal tiap baris bisa diubah. Perubahan harus disimpan dulu sebelum Catat.
export default function StrukCard({ actionId, tick, disabled, onChanged }) {
  const [aksi, setAksi] = useState(null);
  const [draft, setDraft] = useState([]);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);

  const muat = () =>
    createClient()
      .from('pending_actions')
      .select(KOLOM)
      .eq('id', actionId)
      .maybeSingle()
      .then(({ data, error }) => {
        if (error || !data) throw new Error('Kartu Struk gagal dimuat.');
        return data;
      });
  const pasang = (a) => {
    setAksi(a);
    setDraft(keDraft(a.data));
  };

  useEffect(() => {
    let cancelled = false;
    muat()
      .then((a) => !cancelled && pasang(a))
      .catch((e) => !cancelled && setErr(e.message));
    return () => {
      cancelled = true;
    };
  }, [actionId, tick]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!aksi) return <div className="msg bot plan-card">{err || 'Memuat Kartu Struk…'}</div>;

  const d = aksi.data;
  const kedaluwarsa = aksi.status === 'menunggu' && new Date(aksi.kedaluwarsa_at) <= new Date();
  const terbuka = aksi.status === 'menunggu' && !kedaluwarsa;
  const statusText = kedaluwarsa ? 'Kedaluwarsa' : aksi.status === 'dijalankan' ? 'Sudah dicatat' : aksi.status === 'batal' ? 'Dibatalkan' : '';
  const baris = terbuka ? draft : keDraft(d);
  const berubah = terbuka && draft.some((r, i) => r.kategori !== d.rincian[i].kategori || angka(r.nominal) !== d.rincian[i].nominal);
  const total = terbuka ? draft.reduce((s, r) => s + angka(r.nominal), 0) : d.total;
  const mati = busy || disabled;

  const ubah = (i, patch) => setDraft((rows) => rows.map((r, j) => (j === i ? { ...r, ...patch } : r)));

  const jalankan = async (fn) => {
    setBusy(true);
    setErr('');
    try {
      await fn();
      if (onChanged) onChanged();
    } catch (e) {
      setErr((e && e.message) || 'Gagal memproses Kartu Struk.');
    } finally {
      try {
        pasang(await muat());
      } catch {
        /* status lama tetap tampil */
      }
      setBusy(false);
    }
  };

  return (
    <div className="msg bot plan-card struk-card" role="group" aria-label="Kartu Struk">
      <div className="plan-title">{`Struk ${d.toko}`}</div>
      {d.tanggal && <p className="small struk-tgl">{fmtTanggal(d.tanggal)}</p>}
      <ul className="plan-list">
        {baris.map((r, i) => (
          <li className="plan-row" key={i}>
            <span className="plan-label">
              {terbuka ? (
                <select className="plan-select" aria-label={`Kategori baris ${i + 1}`} value={r.kategori} disabled={mati} onChange={(e) => ubah(i, { kategori: e.target.value })}>
                  {DAFTAR_KATEGORI.map((k) => (
                    <option key={k} value={k}>
                      {labelKategori(k)}
                    </option>
                  ))}
                </select>
              ) : (
                labelKategori(r.kategori)
              )}
              <small>{d.rincian[i].barang.join(', ')}</small>
            </span>
            {terbuka ? (
              <input
                className="plan-input"
                inputMode="numeric"
                aria-label={`Nominal baris ${i + 1}`}
                value={r.nominal}
                disabled={mati}
                onChange={(e) => ubah(i, { nominal: e.target.value.replace(/\D/g, '') })}
              />
            ) : (
              <span className="plan-amt">{rp(r.nominal)}</span>
            )}
          </li>
        ))}
        <li className="plan-row struk-total">
          <span className="plan-label">Total</span>
          <span className="plan-amt">{rp(total)}</span>
        </li>
      </ul>
      {err && <p className="plan-err" role="alert">{err}</p>}
      {!terbuka ? (
        <span className="small">{statusText}</span>
      ) : berubah ? (
        <>
          <p className="small card-hint">Simpan perubahan dulu sebelum mencatat.</p>
          <div className="row">
            <button
              type="button"
              className="btn primary"
              disabled={mati}
              onClick={() => jalankan(() => updateActionRincian(aksi.id, draft.map((r) => ({ kategori: r.kategori, nominal: angka(r.nominal) }))))}
            >
              Simpan perubahan
            </button>
            <button type="button" className="btn ghost" disabled={mati} onClick={() => setDraft(keDraft(d))}>
              Urungkan
            </button>
          </div>
        </>
      ) : (
        <>
          <p className="small card-hint">Belum tercatat. Periksa kategori dan nominal, lalu tekan Catat atau jawab "ya".</p>
          <div className="row">
            <button type="button" className="btn primary" disabled={mati} onClick={() => jalankan(() => confirmAction(aksi.id))}>
              Catat
            </button>
            <button type="button" className="btn ghost" disabled={mati} onClick={() => jalankan(() => cancelAction(aksi.id))}>
              Batal
            </button>
          </div>
        </>
      )}
    </div>
  );
}
```

- [ ] **Step 4: CSS di `app/globals.css`**

Setelah baris `.card-hint{margin:8px 0 0}`, tambahkan:

```css
/* Scan Struk */
.plan-select{min-height:36px;max-width:170px;padding:0 8px;border-radius:10px;border:1px solid var(--line-2);background:#fff;color:var(--ink);font-weight:700;font-size:13px}
.struk-tgl{margin:-4px 0 6px}
.struk-card .plan-label small{display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}
.struk-total{border-bottom:0}
.icon-btn.struk.busy{animation:struk-pulse 1.2s ease-in-out infinite}
@keyframes struk-pulse{50%{opacity:.45}}
```

- [ ] **Step 5: Commit**

```bash
git add lib/api.js lib/gambar.js app/chat/StrukCard.jsx app/globals.css
git commit -m "feat(chat): add the editable receipt card and client-side photo downscaling"
```

---

### Task 8: Tombol kamera di chat

**Files:**
- Modify: `app/chat/page.jsx`

- [ ] **Step 1: Import dan ikon**

Tambahkan import (dekat import `PengeluaranCard` dan `extractPdfText`), lalu tambahkan `scanStruk` ke import `../../lib/api` yang sudah ada:

```js
import StrukCard from './StrukCard';
import { perkecilFoto } from '../../lib/gambar';
```

Setelah baris `const MicIcon = ...` (sekitar baris 132), tambahkan:

```jsx
const CameraIcon = () => <Svg strokeWidth="2"><path d="M4 8h3l2-3h6l2 3h3v11H4z" /><circle cx="12" cy="13" r="3.5" /></Svg>;
```

- [ ] **Step 2: State, ref, dan handler**

Di dekat state lain (sekitar `const [cardTick, ...]`), tambahkan:

```js
  const [strukBusy, setStrukBusy] = useState(false); // foto struk sedang dibaca
  const strukRef = useRef(null);
```

Setelah fungsi `afterCardChange`, tambahkan:

```js
  // Foto struk dari tombol kamera: diperkecil di browser, dibaca server, lalu Kartu Struk muncul di sesi ini.
  const onStrukChange = async (e) => {
    const file = e.target.files && e.target.files[0];
    e.target.value = ''; // supaya foto yang sama bisa dipilih lagi
    if (!file) return;
    const sid = sessionRef.current;
    if (!sid) {
      toast('Percakapan belum siap, coba lagi sebentar.');
      return;
    }
    setStrukBusy(true);
    toast('Membaca struk…');
    try {
      await scanStruk(sid, await perkecilFoto(file));
      if (sessionRef.current === sid) refreshSession();
    } catch (err) {
      toast((err && err.message) || 'Struk gagal dibaca.');
    } finally {
      setStrukBusy(false);
    }
  };
```

- [ ] **Step 3: Tombol di composer**

Di dalam `<form className="composer" ...>`, tepat sebelum `<button ref={micRef} ...`, sisipkan:

```jsx
              <input ref={strukRef} type="file" accept="image/*" className="sr" tabIndex={-1} aria-hidden="true" onChange={onStrukChange} />
              <button
                type="button"
                className={'icon-btn struk' + (strukBusy ? ' busy' : '')}
                aria-label={strukBusy ? 'Membaca struk…' : 'Scan struk belanja'}
                title="Scan struk belanja"
                disabled={busy || voiceBusy || strukBusy}
                onClick={() => strukRef.current && strukRef.current.click()}
              >
                <CameraIcon />
              </button>
```

`capture` sengaja tidak dipakai. Tanpa atribut itu, di HP Nasabah bisa memilih antara kamera atau galeri.

- [ ] **Step 4: Render kartu `struk`**

Setelah baris `if (m.card.jenis === 'pengeluaran') return <PengeluaranCard ... />;`, tambahkan:

```jsx
                if (m.card.jenis === 'struk') return <StrukCard key={m.id} actionId={m.card.action_id} tick={cardTick} disabled={off} onChanged={afterCardChange} />;
```

- [ ] **Step 5: Build**

Run: `npm run build`
Expected: sukses.

- [ ] **Step 6: Commit**

```bash
git add app/chat/page.jsx
git commit -m "feat(chat): add a camera button that scans a receipt into the chat"
```

---

### Task 9: Dokumentasi

**Files:**
- Modify: `CONTEXT.md` (setelah blok **Catatan Pengeluaran**, sekitar baris 31)
- Create: `docs/adr/0008-nominal-struk-dari-foto.md`
- Modify: `.env.example`, `README.md` (baris 121 dan tabel env sekitar baris 148)

- [ ] **Step 1: `CONTEXT.md`** — setelah baris `_Avoid_: input manual, expense`, sisipkan:

```markdown

**Struk**:
Foto bukti belanja yang Nasabah unggah di chat. Isinya dibaca oleh model vision, lalu dicatat sebagai satu Transaksi keluar per Kategori Belanja setelah Nasabah meninjau Kartu Struk dan mengonfirmasinya. Berbeda dari Catatan Pengeluaran, nominal Struk berasal dari foto, bukan dari ucapan Nasabah.
_Avoid_: nota, receipt, bon
```

- [ ] **Step 2: `docs/adr/0008-nominal-struk-dari-foto.md`**

```markdown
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
```

- [ ] **Step 3: `.env.example`** — setelah blok Deepgram, tambahkan:

```
# Gemini (opsional). Untuk membaca foto struk (/api/sessions/:id/struk), hanya di server.
# Kalau kosong, tombol scan struk menampilkan "Fitur scan struk belum aktif."
GEMINI_API_KEY=
GEMINI_MODEL=gemini-3.8-flash
```

- [ ] **Step 4: `README.md`**

- Di langkah 2 (baris 121), setelah `` lalu `supabase/migrations/20261128000002_investasi_kantong.sql` ``, tambahkan `` lalu `supabase/migrations/20261210000001_struk.sql` ``.
- Di tabel env, setelah baris `DEEPGRAM_API_KEY`, tambahkan:

```markdown
| `GEMINI_API_KEY` | opsional | Key Gemini untuk membaca foto struk (`/api/sessions/:id/struk`), hanya dipakai server. Foto tidak disimpan |
| `GEMINI_MODEL` | `gemini-3.8-flash` | Model Gemini yang membaca struk |
```

- [ ] **Step 5: Commit**

```bash
git add CONTEXT.md docs/adr/0008-nominal-struk-dari-foto.md .env.example README.md
git commit -m "docs: document receipt scanning, its ADR, and the Gemini settings"
```

---

### Task 10: Verifikasi menyeluruh

- [ ] **Step 1:** Jalankan `npm test`. Expected: semua PASS.
- [ ] **Step 2:** Jalankan `npm run build`. Expected: sukses.
- [ ] **Step 3:** Pastikan `GEMINI_API_KEY` sudah ada di `.env.local` (diisi oleh pemilik proyek) dan migrasi Task 4 sudah diterapkan.
- [ ] **Step 4:** Jalankan dev server lewat preview (`npm run dev`), masuk dengan akun demo, lalu buka `/chat`.
- [ ] **Step 5:** Klik tombol kamera dan unggah foto struk contoh.
  - Expected: toast "Membaca struk…", lalu Kartu Struk muncul dengan toko, tanggal, rincian per kategori, dan total.
- [ ] **Step 6:** Ganti kategori satu baris, lalu klik Simpan perubahan.
  - Expected: catatan pembaruan muncul dan total tetap konsisten.
- [ ] **Step 7:** Klik Catat.
  - Expected: status berubah menjadi "Sudah dicatat", Transaksi kanal Struk (satu per kategori) muncul di riwayat, dan Saldo Bebas berkurang sebesar total.
- [ ] **Step 8:** Unggah foto yang bukan struk (misalnya pemandangan).
  - Expected: toast "Foto ini sepertinya bukan struk belanja." dan tidak ada kartu baru.
- [ ] **Step 9:** Unggah struk, lalu ketik "ya" di chat.
  - Expected: struk tercatat lewat jalur jawaban.
- [ ] **Step 10:** Kosongkan sementara `GEMINI_API_KEY`, lalu restart dev server dan unggah foto.
  - Expected: toast "Fitur scan struk belum aktif."
  - Setelah itu, kembalikan key-nya.
