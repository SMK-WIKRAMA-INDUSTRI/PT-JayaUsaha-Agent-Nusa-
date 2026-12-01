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
