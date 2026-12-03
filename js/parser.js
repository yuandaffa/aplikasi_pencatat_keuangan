// Baca kalimat biasa tanpa AI: "makan soto 25rb mandiri", "gaji 3jt", "bensin 20k kemarin"
const UNIT = { rb: 1e3, ribu: 1e3, k: 1e3, jt: 1e6, juta: 1e6 };
const IN_WORDS = /\b(gaji|terima|refund|dapat|bonus|pemasukan|uang masuk|dikasih|transfer dari|bayar makan)\b/;

export function parse(text, settings) {
  const t = text.toLowerCase();
  let amount = 0, m;
  if ((m = t.match(/(\d+(?:[.,]\d+)?)\s*(rb|ribu|k|jt|juta)\b/)))
    amount = Math.round(parseFloat(m[1].replace(',', '.')) * UNIT[m[2]]);
  else if ((m = t.match(/\d{1,3}(?:\.\d{3})+|\d+/)))
    amount = parseInt(m[0].replace(/\./g, ''), 10);

  const type = IN_WORDS.test(t) ? 'in' : 'out';

  // kategori: pilih yang kata kuncinya paling spesifik (paling panjang)
  let cat = (settings.cats.find(c => c.id === 'lainnya') || settings.cats[settings.cats.length - 1]).id, best = 0;
  for (const c of settings.cats)
    for (const k of (c.keys || '').split(',').map(s => s.trim()).filter(Boolean))
      if (t.includes(k) && k.length > best) { best = k.length; cat = c.id; }

  // sumber dana: nama lengkap atau tanpa "bank"/"niaga" (mis. "jago", "cimb"), cocok per kata
  const alias = a => [a.toLowerCase(), a.toLowerCase().replace(/^bank /, '').replace(/ niaga$/, '')];
  const hit = x => new RegExp('\\b' + x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\b').test(t2);
  const t2 = t.replace(/dana (darurat|cadangan|pensiun|pendidikan)/g, '');
  const acc = [...settings.banks, ...settings.wallets].find(a => alias(a).some(hit)) || 'Cash';

  const d = new Date();
  if (/kemarin/.test(t)) d.setDate(d.getDate() - 1);
  const date = new Date(d.getTime() - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 10);

  return { type, amount, cat, acc, date, note: text.trim() };
}
