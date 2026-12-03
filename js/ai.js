// Kirim chat ke Cloudflare Worker (yang nyimpen API key). Cuma jalan saat online.
export async function ask(settings, messages, context) {
  if (!settings.apiUrl) throw new Error('Isi URL Worker dan kode undangan di Pengaturan dulu.');
  if (!navigator.onLine) throw new Error('Lagi offline. Fitur AI butuh internet, catatan tetap bisa dipakai.');
  const r = await fetch(settings.apiUrl, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ code: settings.code, messages, context })
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error || 'Error ' + r.status);
  return j.reply;
}
