// Penjaga teks balasan model. Balasan Agent Nusa selalu teks biasa (system prompt melarang markdown), jadi tag
// bergaya XML/HTML ("</invoke>", "<parameter ...>", "<｜DSML｜...>", "<|tool_call|>") berarti model membocorkan
// markup tool call atau pikirannya sendiri. Dalam kasus itu model biasanya terjebak mengulang tag yang sama sampai
// batas token, jadi teks sejak tag pertama dibuang.
// Teks tanpa tag dikembalikan persis sama (tanpa trim), supaya prefix cache sesi yang sehat tidak berubah.

// "<" diikuti huruf, "/", "_", "!", atau penanda token khusus DeepSeek (｜ atau |), lalu ">" di baris yang sama.
// Perbandingan seperti "< Rp 100 ribu" atau "<5%" tidak cocok karena setelah "<" ada spasi atau angka.
const TAG = /<\/?[A-Za-z_!｜|][^<>\n]{0,80}>/;
const TAG_DI_AWAL = new RegExp('^' + TAG.source);
const AWAL_TAG = /^<\/?[A-Za-z_!｜|]/;
const MAKS_TAG = 90; // panjang terpanjang yang masih ditahan sebelum diputuskan bukan tag

export function adaMarkup(teks) {
  return TAG.test(String(teks || ''));
}

// Teks sebelum tag pertama. Teks tanpa tag dikembalikan apa adanya.
export function bersihkanTeks(teks) {
  const s = String(teks ?? '');
  const m = TAG.exec(s);
  return m ? s.slice(0, m.index).trimEnd() : s;
}

// Versi bertahap untuk stream: push(potongan) mengembalikan teks yang aman diteruskan ke browser.
// Bagian yang diawali "<" ditahan sampai jelas tag atau bukan. Setelah tag ditemukan, rusak = true dan sisa stream dibuang.
export function createPenjagaTeks() {
  let tahan = '';
  let aman = '';
  let rusak = false;

  function proses(akhir) {
    let keluar = '';
    for (;;) {
      const i = tahan.indexOf('<');
      if (i < 0) {
        keluar += tahan;
        tahan = '';
        break;
      }
      keluar += tahan.slice(0, i);
      tahan = tahan.slice(i);
      const tutup = tahan.search(/[>\n]/);
      const segmen = tutup < 0 ? tahan : tahan.slice(0, tutup + 1);
      if (tutup >= 0 || tahan.length > MAKS_TAG || akhir) {
        if (TAG_DI_AWAL.test(segmen)) {
          rusak = true;
          tahan = '';
          break;
        }
        // Bukan tag: "<" diteruskan dan pencarian dilanjutkan setelahnya.
        keluar += '<';
        tahan = tahan.slice(1);
        continue;
      }
      // Belum bisa diputuskan. Jika awalnya saja sudah tidak mungkin tag, lepaskan sekarang.
      if (tahan.length >= 2 && tahan !== '</' && !AWAL_TAG.test(tahan)) {
        keluar += '<';
        tahan = tahan.slice(1);
        continue;
      }
      break;
    }
    aman += keluar;
    return keluar;
  }

  return {
    push(potongan) {
      if (rusak || !potongan) return '';
      tahan += potongan;
      return proses(false);
    },
    // Dipanggil saat stream selesai: melepas sisa yang masih ditahan jika ternyata bukan tag.
    akhir() {
      if (rusak) return '';
      return proses(true);
    },
    get rusak() {
      return rusak;
    },
    // Seluruh teks yang sudah dinyatakan aman.
    get teks() {
      return aman;
    }
  };
}
