import { buildPromptMessages, toolsFor } from '../prompt';
import { bersihkanTeks } from '../teksModel';
import { netraSiap, panggilNetra } from './netra';

// Sesi yang dimulai agent belum punya pesan Nasabah: isinya hanya pesan system dan kartu. Tanpa satu pun pesan user,
// DeepSeek kehilangan arah dan mengeluarkan markup tool call mentah ("</invoke>" berulang sampai batas token).
// Karena itu permintaan sapaan diberi satu pesan user berisi instruksi. Pesan ini TIDAK disimpan ke riwayat,
// jadi prompt giliran chat berikutnya tetap tersusun dari baris tersimpan saja.
export const INSTRUKSI_SAPAAN =
  '[instruksi sistem, bukan pesan nasabah] Nasabah baru saja membuka notifikasi dan melihat kartu atau pembaruan di atas. ' +
  'Sapa nasabah dengan ramah, lalu jelaskan isinya secara singkat sesuai aturan. Jawab dengan teks biasa dan jangan memanggil tool.';

// Dipakai jika model gagal menyapa atau balasannya rusak, supaya sesi yang dimulai agent selalu dibuka dengan sapaan.
const CADANGAN = {
  rencana:
    'Halo! Gaji Anda sudah masuk. Di atas ada Rencana Alokasi yang disusun Aturan Alokasi bank. Anda bisa mengubah angkanya di kartu, lalu tekan Terapkan.',
  penawaran:
    'Halo! Selamat, Dana Darurat Anda sudah penuh. Di atas ada penawaran produk yang sesuai Profil Risiko Anda. Ini promosi, bukan saran investasi pribadi. Tekan Tertarik jika ingin melihatnya.'
};
const CADANGAN_UMUM = 'Halo! Ada kabar terbaru tentang rekening Anda di atas. Ada yang ingin ditanyakan?';

export function cadanganSapaan(rows) {
  const kartu = [...(rows || [])].reverse().find((m) => m.role === 'kartu');
  const jenis = kartu && kartu.card && kartu.card.jenis;
  return CADANGAN[jenis] || CADANGAN_UMUM;
}

export function pesanSapaan(session, rows) {
  return [...buildPromptMessages({ session, history: rows }), { role: 'user', content: INSTRUKSI_SAPAAN }];
}

// Sapaan agent di sesi yang dimulai agent (Notifikasi Gajian, Dana Darurat penuh). Kartu sudah disimpan lebih dulu,
// karena model butuh isi kartu untuk menyapa.
export async function sapaAgent(admin, { sessionId, userId, tag }) {
  let rows = [];
  let teks = '';
  let usage = null;
  try {
    const { data: s } = await admin.from('chat_sessions').select('id, snapshot, system_prompt_version').eq('id', sessionId).single();
    const { data } = await admin.from('chat_messages').select('id, role, content, tool, card, created_at').eq('session_id', sessionId).order('id');
    rows = data || [];
    if (netraSiap()) {
      const res = await panggilNetra(pesanSapaan(s, rows), {
        maxTokens: 400,
        signal: AbortSignal.timeout(25000),
        tools: toolsFor(s.system_prompt_version),
        toolChoice: 'none'
      });
      if (res.ok) {
        const j = await res.json();
        const raw = (j && j.choices && j.choices[0] && j.choices[0].message && j.choices[0].message.content) || '';
        teks = bersihkanTeks(raw).trim();
        if (teks !== raw.trim()) console.error(`[${tag}] sapaan berisi markup, diganti/dipotong.`);
        usage = (j && j.usage) || null;
      } else {
        console.error(`[${tag}] sapaan gagal: HTTP`, res.status);
      }
    }
  } catch (e) {
    console.error(`[${tag}] sapaan gagal:`, e && e.message);
  }
  if (!teks) {
    teks = cadanganSapaan(rows);
    usage = null;
  }
  const { error } = await admin.from('chat_messages').insert({ session_id: sessionId, user_id: userId, role: 'assistant', content: teks, usage });
  if (error) console.error(`[${tag}] sapaan gagal disimpan:`, error.message);
}
