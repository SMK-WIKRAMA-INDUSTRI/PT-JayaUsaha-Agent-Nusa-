// Input suara: mikrofon -> WebSocket Deepgram -> teks. Dipakai oleh app/chat/page.jsx.

// Rekaman berhenti sendiri setelah batas ini supaya mikrofon tidak lupa dimatikan.
export const MAX_RECORDING_SECONDS = 60;

// nova-3: model Deepgram paling akurat untuk pemakaian umum. language=id: Bahasa Indonesia.
// smart_format: tanda baca dan format angka. interim_results: teks sementara selagi pelanggan bicara.
// endpointing=500: potongan kalimat ditutup setelah diam 0,5 detik (bawaan 10 ms memotong kalimat).
// utterance_end_ms=1000: pesan UtteranceEnd dikirim setelah diam 1 detik. Dipakai mode telepon untuk tahu giliran bicara.
export const DEEPGRAM_LIVE_URL =
  'wss://api.deepgram.com/v1/listen?model=nova-3&language=id&smart_format=true&interim_results=true&endpointing=500&utterance_end_ms=1000';

// Meminta izin lalu membuka mikrofon. Error izin diubah menjadi pesan yang mudah dipahami.
export async function getMicrophone() {
  if (typeof navigator === 'undefined' || !navigator.mediaDevices || !navigator.mediaDevices.getUserMedia || typeof MediaRecorder === 'undefined') {
    throw new Error('Browser ini belum mendukung rekam suara. Mikrofon juga hanya bisa dipakai di halaman https:// atau localhost.');
  }
  try {
    return await navigator.mediaDevices.getUserMedia({ audio: true });
  } catch (e) {
    const name = e && e.name;
    if (name === 'NotAllowedError' || name === 'SecurityError') {
      throw new Error('Izin mikrofon ditolak. Izinkan mikrofon untuk situs ini di pengaturan browser, lalu coba lagi.');
    }
    if (name === 'NotFoundError' || name === 'OverconstrainedError') {
      throw new Error('Mikrofon tidak ditemukan. Sambungkan mikrofon, lalu coba lagi.');
    }
    if (name === 'NotReadableError' || name === 'AbortError') {
      throw new Error('Mikrofon sedang dipakai aplikasi lain. Tutup aplikasi itu, lalu coba lagi.');
    }
    throw new Error('Tidak bisa membuka mikrofon.');
  }
}

// Kredensial WebSocket Deepgram dari server (API key ada di env server, DEEPGRAM_API_KEY).
// { access_token, jenis }: 'bearer' = token sementara, 'token' = API key (key yang tidak boleh membuat token).
export async function getDeepgramToken(signal) {
  let res;
  try {
    res = await fetch('/api/deepgram/token', { method: 'POST', signal });
  } catch (e) {
    if (e && e.name === 'AbortError') throw e;
    throw new Error('Tidak bisa terhubung ke server suara. Periksa koneksi internet Anda.');
  }
  let j = null;
  try {
    j = await res.json();
  } catch {
    /* bukan JSON */
  }
  if (!res.ok || !j || !j.access_token) {
    const msg = j && j.error && j.error.message;
    if (res.status === 401) throw new Error('Sesi login Anda berakhir. Muat ulang halaman lalu masuk lagi.');
    throw new Error(msg || `Fitur suara sedang tidak tersedia (error ${res.status}).`);
  }
  return { token: j.access_token, jenis: j.jenis === 'token' ? 'token' : 'bearer' };
}

// Browser tidak bisa menambah header Authorization ke WebSocket, jadi kredensial dikirim lewat subprotocol:
// ["bearer", token sementara] atau ["token", API key].
export async function openDeepgramSocket(signal) {
  const { token, jenis } = await getDeepgramToken(signal);
  return new Promise((resolve, reject) => {
    let socket;
    try {
      socket = new WebSocket(DEEPGRAM_LIVE_URL, [jenis, token]);
    } catch {
      reject(new Error('Kredensial Deepgram dari server tidak valid. Periksa DEEPGRAM_API_KEY.'));
      return;
    }
    const fail = () => reject(new Error('Gagal tersambung ke Deepgram. Periksa koneksi internet Anda, lalu coba lagi.'));
    socket.addEventListener('open', () => resolve(socket));
    socket.addEventListener('error', fail);
    socket.addEventListener('close', fail); // tidak berefek bila promise sudah selesai
  });
}

// Hasil sementara (is_final false) masih bisa berubah, jadi hanya hasil final yang disimpan permanen.
// Mengembalikan seluruh teks suara sejauh ini (final + sementara).
export function collectTranscript(target, data) {
  const alt = data && data.channel && data.channel.alternatives && data.channel.alternatives[0];
  const text = (alt && alt.transcript) || '';
  if (data.is_final) {
    if (text) target.finalText = `${target.finalText} ${text}`.trim();
    target.interimText = '';
  } else {
    target.interimText = text;
  }
  return `${target.finalText} ${target.interimText}`.trim();
}

export function pickRecorderMime() {
  const types = ['audio/webm;codecs=opus', 'audio/webm', 'audio/ogg;codecs=opus', 'audio/mp4'];
  return types.find((t) => typeof MediaRecorder !== 'undefined' && MediaRecorder.isTypeSupported && MediaRecorder.isTypeSupported(t)) || '';
}
