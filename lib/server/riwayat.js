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
