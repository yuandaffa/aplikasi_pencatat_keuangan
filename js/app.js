import { store, uid } from './db.js';
import { parse } from './parser.js';
import { ask } from './ai.js';

const $ = s => document.querySelector(s);
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const rp = n => 'Rp' + Math.abs(n).toLocaleString('id-ID');
const iso = d => new Date(d.getTime() - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 10);
const S = () => store.data.settings;
const catOf = id => S().cats.find(c => c.id === id) || { name: 'Lainnya', emoji: '📦', budget: 0 };
const meta = t => t.type === 'in' ? { name: 'Pemasukan', emoji: '💰' } : catOf(t.cat);
const fmt = s => esc(s).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>').replace(/\n/g, '<br>');
const fdate = d => new Date(d + 'T00:00').toLocaleDateString('id-ID', { day: 'numeric', month: 'short' });
const mLabel = m => { const [y, n] = m.split('-'); return new Date(y, n - 1).toLocaleDateString('id-ID', { month: 'long', year: 'numeric' }); };
const shift = (m, d) => { const [y, n] = m.split('-').map(Number); return iso(new Date(y, n - 1 + d, 1)).slice(0, 7); };

let view = 'home', month = iso(new Date()).slice(0, 7), chat = [], busy = false;

const monthTx = m => store.data.tx.filter(t => t.date.startsWith(m))
  .sort((a, b) => b.date.localeCompare(a.date) || b.id.localeCompare(a.id));

function sum(m) {
  const r = { in: 0, out: 0, cat: {} };
  for (const t of monthTx(m)) {
    if (t.type === 'in') r.in += t.amount;
    else { r.out += t.amount; r.cat[t.cat] = (r.cat[t.cat] || 0) + t.amount; }
  }
  return r;
}

function toast(msg) {
  const el = $('#toast'); el.textContent = msg; el.classList.add('show');
  clearTimeout(toast.t); toast.t = setTimeout(() => el.classList.remove('show'), 1800);
}

/* ---------- tampilan ---------- */
const monthBar = picker => `<div class="mbar"><button data-act="mp" aria-label="Bulan sebelumnya">‹</button>
  ${picker ? `<input type="month" id="mpick" value="${month}">` : `<b>${mLabel(month)}</b>`}
  <button data-act="mn" aria-label="Bulan berikutnya">›</button></div>`;

function bar(c, used) {
  const pct = c.budget ? Math.min(used / c.budget * 100, 100) : 0;
  const cls = !c.budget ? '' : used > c.budget ? 'over' : used >= c.budget * .8 ? 'warn' : '';
  const sisa = c.budget ? (used > c.budget ? `Lebih ${rp(used - c.budget)}` : `Sisa ${rp(c.budget - used)}`) : 'Tanpa batas';
  return `<div class="cat ${cls}"><div class="row"><span>${c.emoji} ${esc(c.name)}</span><b>${sisa}</b></div>
    ${c.budget ? `<div class="bar"><i style="width:${pct}%"></i></div>` : ''}
    <small>Terpakai ${rp(used)}${c.budget ? ' dari ' + rp(c.budget) : ''}</small></div>`;
}

function list(txs, actions) {
  if (!txs.length) return '<p class="empty">Belum ada transaksi bulan ini. Tekan + untuk mencatat.</p>';
  return '<ul>' + txs.map(t => { const m = meta(t); return `<li class="tx"><span class="em">${m.emoji}</span>
    <div><b>${esc(t.note || m.name)}</b><small>${fdate(t.date)} · ${esc(m.name)} · ${esc(t.acc)}</small></div>
    <strong class="${t.type === 'in' ? 'in' : 'out'}">${t.type === 'in' ? '+' : '−'}${rp(t.amount)}</strong>
    ${actions ? `<button data-act="edit" data-id="${t.id}" aria-label="Edit">✎</button><button data-act="del" data-id="${t.id}" aria-label="Hapus">🗑</button>` : ''}</li>`; }).join('') + '</ul>';
}

function home() {
  const s = sum(month), left = s.in - s.out;
  return `${monthBar()}
  <section class="hero"><span class="mu">Selisih bulan ini</span>
    <span class="num ${left < 0 ? 'neg' : ''}">${left < 0 ? '−' : ''}${rp(left)}</span>
    <div class="io"><div><span>Uang masuk</span><b class="in">${rp(s.in)}</b></div><div><span>Uang keluar</span><b class="out">${rp(s.out)}</b></div></div></section>
  <h2>Anggaran</h2>${S().cats.map(c => bar(c, s.cat[c.id] || 0)).join('')}
  <h2>Terbaru</h2>${list(monthTx(month).slice(0, 5))}`;
}

const hist = () => `${monthBar(true)}${list(monthTx(month), true)}`;

function context() {
  const s = sum(month);
  const L = [`Bulan ${mLabel(month)}`, `Pemasukan ${s.in}, pengeluaran ${s.out} (rupiah)`, 'Per kategori (terpakai / budget, 0 = tanpa batas):'];
  S().cats.forEach(c => L.push(`- ${c.name}: ${s.cat[c.id] || 0} / ${c.budget}`));
  L.push('Total bulan sebelumnya (masuk / keluar):');
  for (let i = 1; i <= 3; i++) { const m = shift(month, -i), x = sum(m); L.push(`- ${mLabel(m)}: ${x.in} / ${x.out}`); }
  L.push('Transaksi bulan ini:');
  monthTx(month).slice(0, 40).forEach(t => L.push(`${t.date} ${t.type === 'in' ? 'masuk' : 'keluar'} ${t.amount} ${meta(t).name} ${t.note}`));
  return L.join('\n');
}

const CHIPS = ['Analisa pengeluaran bulan ini', 'Saran buat bulan depan', 'Gimana caranya financial freedom?', 'Cara lunasin PayLater / utang'];
function ai() {
  return `${monthBar()}
  <div class="chips">${CHIPS.map(q => `<button class="chip" data-act="chip" data-q="${q}">${q}</button>`).join('')}</div>
  ${chat.length ? chat.map(m => `<div class="b ${m.role === 'user' ? 'u' : 'a'} ${m.err ? 'err' : ''}">${fmt(m.text)}</div>`).join('')
    : '<p class="empty">Tanya soal pengeluaran lu, minta saran, atau ngobrol soal tujuan keuangan. AI baca ringkasan bulan yang lagi dipilih.</p>'}
  <div class="ask"><textarea id="q" placeholder="Tulis pertanyaan…" rows="1"></textarea><button class="btn" data-act="send">Kirim</button></div>`;
}

function set() {
  const s = S();
  return `<h2>Kategori & anggaran</h2>
  ${s.cats.map(c => `<div class="set"><div class="head">
    <input data-cat="${c.id}" data-f="emoji" value="${esc(c.emoji)}" aria-label="Emoji">
    <input data-cat="${c.id}" data-f="name" value="${esc(c.name)}" aria-label="Nama">
    <button data-act="delcat" data-id="${c.id}" aria-label="Hapus kategori">🗑</button></div>
    <div class="two"><label class="f">Anggaran (0 = bebas)<input type="number" inputmode="numeric" data-cat="${c.id}" data-f="budget" value="${c.budget}"></label>
    <label class="f">Kata kunci<input data-cat="${c.id}" data-f="keys" value="${esc(c.keys || '')}" placeholder="makan,kopi"></label></div></div>`).join('')}
  <button class="btn alt" data-act="addcat">+ Tambah kategori</button>
  <h2>Sumber dana</h2>
  <label class="f">Pisahkan dengan koma<input data-s="accs" value="${esc(s.accs.join(', '))}"></label>
  <h2>AI (butuh internet)</h2>
  <label class="f">URL Worker<input data-s="apiUrl" value="${esc(s.apiUrl)}" placeholder="https://nama.akunlu.workers.dev"></label>
  <label class="f">Kode undangan<input data-s="code" value="${esc(s.code)}" autocomplete="off"></label>
  <p class="note">Yang dikirim ke AI: ringkasan bulan, total per kategori, dan catatan transaksi. Jangan tulis nomor rekening di keterangan.</p>
  <h2>Backup</h2>
  <p class="note">Data cuma ada di HP ini. Kalau clear data Chrome atau ganti HP, data hilang. Backup rutin ke Google Drive.${s.lastBackup ? ' Terakhir backup: ' + fdate(s.lastBackup) + '.' : ' Belum pernah backup.'}</p>
  <div class="two"><button class="btn alt" data-act="export">Simpan backup</button><button class="btn alt" data-act="import">Pulihkan</button></div>
  <input type="file" id="imp" accept="application/json" hidden>
  <button class="btn alt" data-act="reset" style="color:var(--out)">Hapus semua data</button>`;
}

function render() {
  $('#main').innerHTML = { home, hist, ai, set }[view]();
  document.querySelectorAll('#nav [data-v]').forEach(b => b.classList.toggle('on', b.dataset.v === view));
  if (view === 'ai' && chat.length) scrollTo(0, document.body.scrollHeight);
}

/* ---------- form transaksi ---------- */
function openSheet(t = {}) {
  const s = S(), x = { type: 'out', cat: s.cats[0].id, acc: s.accs[0], date: iso(new Date()), amount: '', note: '', id: '', ...t };
  const opt = (arr, v) => arr.map(o => `<option value="${esc(o.v)}" ${o.v === v ? 'selected' : ''}>${esc(o.l)}</option>`).join('');
  $('#sheet').innerHTML = `<form id="f" class="${x.type === 'in' ? 'isin' : ''}">
    <input type="hidden" name="id" value="${x.id}">
    ${x.id ? '' : `<label class="f">Ketik aja, nanti diisi otomatis
      <span class="smart"><input id="smart" placeholder="makan soto 25rb ${esc(s.accs[0].toLowerCase())}" autocomplete="off"><button type="button" class="btn sm" data-act="fill">Isi</button></span></label>`}
    <div class="seg" style="margin-top:14px"><label><input type="radio" name="type" value="out" ${x.type === 'out' ? 'checked' : ''}><span>Uang keluar</span></label>
      <label><input type="radio" name="type" value="in" ${x.type === 'in' ? 'checked' : ''}><span>Uang masuk</span></label></div>
    <label class="f">Nominal (Rp)<input name="amount" type="number" inputmode="numeric" min="1" value="${x.amount}" required></label>
    <label class="f catrow">Kategori<select name="cat">${opt(s.cats.map(c => ({ v: c.id, l: c.emoji + ' ' + c.name })), x.cat)}</select></label>
    <div class="two"><label class="f">Sumber dana<select name="acc">${opt(s.accs.map(a => ({ v: a, l: a })), x.acc)}</select></label>
    <label class="f">Tanggal<input name="date" type="date" value="${x.date}"></label></div>
    <label class="f">Keterangan<input name="note" value="${esc(x.note)}"></label>
    <button class="btn">Simpan</button><button type="button" class="btn alt" data-act="close">Batal</button></form>`;
  $('#sheet').showModal();
}

function fill() {
  const f = $('#f'), v = $('#smart').value;
  if (!v.trim()) return;
  const r = parse(v, S()), e = f.elements;
  e.type.value = r.type; e.amount.value = r.amount || ''; e.cat.value = r.cat;
  e.acc.value = r.acc; e.date.value = r.date; e.note.value = r.note;
  f.classList.toggle('isin', r.type === 'in');
  if (!r.amount) toast('Nominal belum ketemu, isi manual ya');
}

/* ---------- AI chat ---------- */
async function send(text) {
  text = text.trim();
  if (!text || busy) return;
  chat.push({ role: 'user', text }); chat.push({ role: 'ai', text: 'Lagi mikir…', tmp: 1 });
  busy = true; render();
  try {
    const r = await ask(S(), chat.filter(m => !m.tmp && !m.err), context());
    chat.pop(); chat.push({ role: 'ai', text: r });
  } catch (e) { chat.pop(); chat.push({ role: 'ai', text: '⚠️ ' + e.message, err: 1 }); }
  busy = false; render();
}

/* ---------- backup ---------- */
function exportData() {
  store.data.lastBackup = iso(new Date()); store.save();
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([JSON.stringify(store.data, null, 1)], { type: 'application/json' }));
  a.download = `catatan-uang-${store.data.lastBackup}.json`; a.click();
  render();
}
async function importData(f) {
  if (!f) return;
  try {
    const d = JSON.parse(await f.text());
    if (!Array.isArray(d.tx) || !d.settings) throw 0;
    if (!confirm('Timpa data sekarang dengan backup ini?')) return;
    store.data = d; store.save(); render(); toast('Backup dipulihkan');
  } catch { toast('File backup tidak valid'); }
}

/* ---------- event ---------- */
document.addEventListener('click', e => {
  const b = e.target.closest('[data-act]'); if (!b) return;
  const a = b.dataset.act, id = b.dataset.id, d = store.data;
  if (a === 'go') { view = b.dataset.v; render(); }
  else if (a === 'mp' || a === 'mn') { month = shift(month, a === 'mp' ? -1 : 1); render(); }
  else if (a === 'add') openSheet();
  else if (a === 'edit') openSheet(d.tx.find(t => t.id === id));
  else if (a === 'del') { if (confirm('Hapus transaksi ini?')) { d.tx = d.tx.filter(t => t.id !== id); store.save(); render(); } }
  else if (a === 'close') $('#sheet').close();
  else if (a === 'fill') fill();
  else if (a === 'chip') send(b.dataset.q);
  else if (a === 'send') { const q = $('#q'); send(q.value); }
  else if (a === 'addcat') { d.settings.cats.push({ id: uid(), name: 'Kategori baru', emoji: '🏷️', budget: 0, keys: '' }); store.save(); render(); }
  else if (a === 'delcat') { if (d.settings.cats.length > 1 && confirm('Hapus kategori ini? Transaksinya tetap ada.')) { d.settings.cats = d.settings.cats.filter(c => c.id !== id); store.save(); render(); } }
  else if (a === 'export') exportData();
  else if (a === 'import') $('#imp').click();
  else if (a === 'reset') { if (confirm('Hapus SEMUA data di HP ini? Ini nggak bisa dibatalkan.')) { localStorage.clear(); location.reload(); } }
});

document.addEventListener('change', e => {
  const t = e.target, d = t.dataset;
  if (d.cat) { const c = S().cats.find(c => c.id === d.cat); c[d.f] = d.f === 'budget' ? Math.max(0, +t.value || 0) : t.value; store.save(); toast('Tersimpan'); }
  else if (d.s) {
    S()[d.s] = d.s === 'accs' ? (t.value.split(',').map(s => s.trim()).filter(Boolean).length ? t.value.split(',').map(s => s.trim()).filter(Boolean) : ['Cash']) : t.value.trim();
    store.save(); toast('Tersimpan');
  }
  else if (t.id === 'imp') importData(t.files[0]);
  else if (t.id === 'mpick') { month = t.value || month; render(); }
  else if (t.name === 'type' && t.form) t.form.classList.toggle('isin', t.value === 'in');
});

document.addEventListener('keydown', e => {
  if (e.target.id === 'smart' && e.key === 'Enter') { e.preventDefault(); fill(); }
  if (e.target.id === 'q' && e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send(e.target.value); }
});

document.addEventListener('submit', e => {
  if (e.target.id !== 'f') return;
  e.preventDefault();
  const v = Object.fromEntries(new FormData(e.target)), amount = Math.round(+v.amount);
  if (!(amount > 0)) return toast('Isi nominal dulu');
  const t = { id: v.id || uid(), type: v.type, cat: v.type === 'in' ? '' : v.cat, acc: v.acc, date: v.date || iso(new Date()), amount, note: v.note.trim() };
  const i = store.data.tx.findIndex(x => x.id === t.id);
  if (i < 0) store.data.tx.push(t); else store.data.tx[i] = t;
  store.save(); $('#sheet').close(); month = t.date.slice(0, 7); render(); toast('Tersimpan');
});

render();
navigator.storage?.persist?.();
if ('serviceWorker' in navigator) navigator.serviceWorker.register('./sw.js');
