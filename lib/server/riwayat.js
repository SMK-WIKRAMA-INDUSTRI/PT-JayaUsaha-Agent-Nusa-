// Menambahkan satu baris di akhir riwayat Sesi Percakapan (pembaruan atau kartu), lalu menyentuh updated_at sesi.
// Sebaiknya dipanggil di luar putaran tool. Jika baris ini terlanjur jatuh di antara assistant (tool_calls) dan baris tool
// karena aksi kartu berjalan bersamaan dengan giliran chat, buildPromptMessages memindahkannya ke setelah hasil tool.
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
