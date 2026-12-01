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
