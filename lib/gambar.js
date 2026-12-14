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
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Foto tidak bisa diproses. Coba foto lain.');
  ctx.fillStyle = '#fff'; // bagian transparan PNG menjadi putih, bukan hitam, di JPEG
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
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
