import { store, uid } from './db.js';
import { parse } from './parser.js';
import { ask } from './ai.js';

const $ = s => document.querySelector(s);
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const rp = n => 'Rp' + Math.abs(Math.round(n)).toLocaleString('id-ID');
const iso = d => new Date(d.getTime() - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 10);
const S = () => store.data.settings;
const chat = () => store.data.chat;
const catOf = id => S().cats.find(c => c.id === id) || { name: 'Lainnya', emoji: '📦', budget: 0 };
const accType = a => a === 'Cash' ? 'cash' : S().wallets.includes(a) ? 'wallet' : 'bank';
const accList = t => t === 'wallet' ? S().wallets : S().banks;
const meta = t => t.type === 'in' ? { name: 'Pemasukan', emoji: '💰' } : t.type === 'tf' ? { name: 'Pindah dana', emoji: '🔁' } : catOf(t.cat);
const fmt = s => esc(s).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>').replace(/\n/g, '<br>');
const fdate = d => new Date(d + 'T00:00').toLocaleDateString('id-ID', { day: 'numeric', month: 'short' });
const mLabel = m => { const [y, n] = m.split('-'); return new Date(y, n - 1).toLocaleDateString('id-ID', { month: 'long', year: 'numeric' }); };
const mShort = m => new Date(+m.slice(0, 4), +m.slice(5) - 1).toLocaleDateString('id-ID', { month: 'short' });
const shift = (m, d) => { const [y, n] = m.split('-').map(Number); return iso(new Date(y, n - 1 + d, 1)).slice(0, 7); };
const PAL = ['#ff8f6b', '#f2c14e', '#7fe0b0', '#8ab4ff', '#c79bff', '#ff9ec7', '#5fd6e0', '#b7e35f', '#ffb347', '#9ba2cc', '#e57373', '#4db6ac'];

let view = 'home', month = iso(new Date()).slice(0, 7), busy = false, errMsg = '';

const monthTx = m => store.data.tx.filter(t => t.date.startsWith(m))
  .sort((a, b) => b.date.localeCompare(a.date) || b.id.localeCompare(a.id));

function sum(m) {
  const r = { in: 0, out: 0, cat: {} };
  for (const t of monthTx(m)) {
    if (t.type === 'in') r.in += t.amount;
    else if (t.type === 'out') { r.out += t.amount; r.cat[t.cat] = (r.cat[t.cat] || 0) + t.amount; }
  }
  return r;
}

function toast(msg) {
  const el = $('#toast'); el.textContent = msg; el.classList.add('show');
  clearTimeout(toast.t); toast.t = setTimeout(() => el.classList.remove('show'), 1800);
}

/* ---------- komponen ---------- */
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
    <div><b>${esc(t.note || m.name)}</b><small>${fdate(t.date)} · ${t.type === 'tf' ? esc(t.acc) + ' → ' + esc(t.to) : esc(m.name) + ' · ' + esc(t.acc)}</small></div>
    <strong class="${t.type === 'in' ? 'in' : t.type === 'out' ? 'out' : 'mu'}">${t.type === 'in' ? '+' : t.type === 'out' ? '−' : ''}${rp(t.amount)}</strong>
    ${actions ? `<button data-act="edit" data-id="${t.id}" aria-label="Edit">✎</button><button data-act="del" data-id="${t.id}" aria-label="Hapus">🗑</button>` : ''}</li>`; }).join('') + '</ul>';
}

/* ---------- saldo ---------- */
function balances() {
  const s = S(), b = {}, add = (a, v) => { b[a] = (b[a] || 0) + v; };
  Object.entries(s.opening || {}).forEach(([a, v]) => add(a, +v || 0));
  for (const t of store.data.tx) {
    if (t.type === 'in') add(t.acc, t.amount);
    else if (t.type === 'out') { add(t.acc, -t.amount); if (t.cat === 'tabungan' || t.cat === 'darurat') add('Tabungan', t.amount); }
    else if (t.type === 'tf') { add(t.acc, -t.amount); add(t.to, t.amount); }
  }
  const known = new Set(['Cash', ...s.banks, ...s.wallets, 'Tabungan']);
  const bankL = [...s.banks, ...Object.keys(b).filter(a => !known.has(a))];
  const tot = l => l.reduce((a, n) => a + (b[n] || 0), 0);
  return { b, cash: b.Cash || 0, bank: tot(bankL), bankL, wallet: tot(s.wallets), walletL: s.wallets, tab: b.Tabungan || 0 };
}

const money = v => (v < 0 ? '−' : '') + rp(v);
function saldoCard() {
  const k = balances(), total = k.cash + k.bank + k.wallet + k.tab;
  const det = l => l.filter(a => k.b[a]).map(a => `${esc(a)} ${money(k.b[a])}`).join(' · ');
  const row = (e, n, v, d) => `<div class="srow"><span>${e} ${n}</span><b class="${v < 0 ? 'neg' : ''}">${money(v)}</b>${d ? `<small>${d}</small>` : ''}</div>`;
  const empty = !store.data.tx.length && !Object.values(S().opening || {}).some(Boolean);
  return `<section class="hero"><span class="mu">Total uang lu <button class="lnk" data-act="saldo" style="margin-left:6px">Sesuaikan</button></span>
    <span class="num ${total < 0 ? 'neg' : ''}">${money(total)}</span>
    ${row('💵', 'Cash', k.cash)}${row('🏦', 'Bank', k.bank, det(k.bankL))}${row('📲', 'E-wallet', k.wallet, det(k.walletL))}${row('🐖', 'Tabungan', k.tab)}
    ${empty ? '<p class="note">Tekan Sesuaikan buat isi saldo asli tiap rekening.</p>' : ''}</section>`;
}

/* ---------- tampilan ---------- */
function home() {
  const s = sum(month), left = s.in - s.out;
  const hasB = S().cats.some(c => c.budget > 0);
  return `${saldoCard()}<h2>Bulan ini</h2>${monthBar()}
  <section class="hero sm"><span class="mu">Selisih bulan ini</span>
    <span class="num ${left < 0 ? 'neg' : ''}">${left < 0 ? '−' : ''}${rp(left)}</span>
    <div class="io"><div><span>Uang masuk</span><b class="in">${rp(s.in)}</b></div><div><span>Uang keluar</span><b class="out">${rp(s.out)}</b></div></div></section>
  <h2>Anggaran</h2>
  ${hasB ? '' : `<div class="cat"><p>Belum ada anggaran. Minta AI bantu bagi uang bulanan lu, anggarannya keisi otomatis.</p>
    <button class="btn sm" style="margin-top:10px" data-act="chip" data-go="ai" data-q="Bantu atur pembagian uang bulanan gua">Atur pakai AI</button></div>`}
  ${S().cats.filter(c => c.budget > 0 || s.cat[c.id]).map(c => bar(c, s.cat[c.id] || 0)).join('')}
  <h2>Terbaru <button class="lnk" data-act="go" data-v="hist">Lihat semua</button></h2>${list(monthTx(month).slice(0, 5))}`;
}

const hist = () => `${monthBar(true)}${list(monthTx(month), true)}`;

function stats() {
  const s = sum(month), pm = sum(shift(month, -1)), [y, n] = month.split('-').map(Number), dim = new Date(y, n, 0).getDate();
  const cur = month === iso(new Date()).slice(0, 7), day = cur ? new Date().getDate() : dim;
  const avg = s.out / day, saved = (s.cat.tabungan || 0) + (s.cat.darurat || 0);
  const top = Object.entries(s.cat).sort((a, b) => b[1] - a[1]);
  const ins = [];
  if (pm.out > 0 && s.out > 0) { const d = Math.round((s.out - pm.out) / pm.out * 100); ins.push(['Dibanding bulan lalu', (d > 0 ? '+' : '') + d + '%', d > 0 ? 'out' : 'in', 'Bulan lalu ' + rp(pm.out)]); }
  ins.push(['Rata-rata per hari', rp(avg), '', 'sejak awal bulan']);
  if (cur) ins.push(['Perkiraan akhir bulan', rp(avg * dim), '', 'kalau polanya sama']);
  if (s.in > 0) ins.push(['Rasio nabung', Math.round(saved / s.in * 100) + '%', '', 'dari uang masuk']);
  if (top.length) ins.push(['Paling besar', catOf(top[0][0]).name, '', Math.round(top[0][1] / s.out * 100) + '% dari pengeluaran']);

  let acc = 0;
  const seg = top.map(([, v], i) => { const p = v / s.out * 100, o = 25 - acc; acc += p;
    return `<circle r="15.915" cx="21" cy="21" fill="none" stroke="${PAL[i % PAL.length]}" stroke-width="7" stroke-dasharray="${p} ${100 - p}" stroke-dashoffset="${o}"/>`; }).join('');
  const donut = s.out ? `<div class="dn"><svg class="donut" viewBox="0 0 42 42" role="img" aria-label="Pengeluaran per kategori">
    <circle r="15.915" cx="21" cy="21" fill="none" stroke="var(--bg)" stroke-width="7"/>${seg}</svg>
    <ul class="legend">${top.map(([id, v], i) => `<li><i style="background:${PAL[i % PAL.length]}"></i><span>${catOf(id).emoji} ${esc(catOf(id).name)}</span><b>${rp(v)}</b><small>${Math.round(v / s.out * 100)}%</small></li>`).join('')}</ul></div>`
    : '<p class="empty">Belum ada pengeluaran di bulan ini.</p>';

  const ms = [5, 4, 3, 2, 1, 0].map(i => shift(month, -i)), data = ms.map(sum);
  const mx = Math.max(1, ...data.flatMap(x => [x.in, x.out]));
  const months = `<div class="mb">${ms.map((m, i) => `<div class="mcol"><div class="pair">
    <i class="bi" title="Masuk ${rp(data[i].in)}" style="height:${data[i].in / mx * 100}%"></i>
    <i class="bo" title="Keluar ${rp(data[i].out)}" style="height:${data[i].out / mx * 100}%"></i></div><small>${mShort(m)}</small></div>`).join('')}</div>
    <p class="note"><span class="in">■ Masuk</span> &nbsp; <span class="out">■ Keluar</span> · tahan batang buat lihat nominal</p>`;

  const dd = Array(dim).fill(0);
  monthTx(month).forEach(t => { if (t.type === 'out') dd[+t.date.slice(8) - 1] += t.amount; });
  const dm = Math.max(1, ...dd);
  const daily = `<div class="daily">${dd.map((v, i) => `<i title="Tgl ${i + 1}: ${rp(v)}" style="height:${Math.max(v / dm * 100, 2)}%"></i>`).join('')}</div>
    <div class="axis"><small>1</small><small>${Math.ceil(dim / 2)}</small><small>${dim}</small></div>`;

  const ac = {};
  monthTx(month).forEach(t => { if (t.type === 'tf') return; (ac[t.acc] = ac[t.acc] || { in: 0, out: 0 })[t.type] += t.amount; });
  const accs = Object.entries(ac).map(([a, v]) => `<div class="row2"><span>${esc(a)}</span><span><b class="in">+${rp(v.in)}</b> &nbsp;<b class="out">−${rp(v.out)}</b></span></div>`).join('') || '<p class="empty">Belum ada data.</p>';

  return `${monthBar()}<div class="grid2">${ins.map(i => `<div class="ins"><span>${i[0]}</span><b class="${i[2]}">${esc(i[1])}</b><small>${i[3]}</small></div>`).join('')}</div>
  <h2>Pengeluaran per kategori</h2><div class="chart">${donut}</div>
  <h2>6 bulan terakhir</h2><div class="chart">${months}</div>
  <h2>Pengeluaran harian</h2><div class="chart">${daily}</div>
  <h2>Per sumber dana</h2><div class="chart">${accs}</div>`;
}

/* ---------- AI ---------- */
function context() {
  const s = sum(month), now = new Date(), dim = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
  const L = [`Hari ini ${iso(now)}; sisa ${dim - now.getDate()} hari di bulan kalender ini.`,
    `Data bulan ${mLabel(month)}: pemasukan ${s.in}, pengeluaran ${s.out} (rupiah).`,
    'Daftar kategori (id | nama: terpakai / anggaran, anggaran 0 = belum diatur):'];
  S().cats.forEach(c => L.push(`- ${c.id} | ${c.name}: ${s.cat[c.id] || 0} / ${c.budget}`));
  const k = balances();
  L.push(`Saldo sekarang: Cash ${k.cash}, Bank ${k.bank}, E-wallet ${k.wallet}, Tabungan ${k.tab}, total ${k.cash + k.bank + k.wallet + k.tab}.`);
  L.push('Total bulan sebelumnya (masuk / keluar):');
  for (let i = 1; i <= 3; i++) { const m = shift(month, -i), x = sum(m); L.push(`- ${mLabel(m)}: ${x.in} / ${x.out}`); }
  L.push('Transaksi bulan ini:');
  monthTx(month).slice(0, 40).forEach(t => L.push(`${t.date} ${{ in: 'masuk', out: 'keluar', tf: 'pindah dana' }[t.type]} ${t.amount} ${meta(t).name} ${t.note}`));
  return L.join('\n');
}

function extractPlan(text) {
  const m = text.match(/<anggaran>([\s\S]*?)<\/anggaran>/);
  if (!m) return { text, plan: null };
  const clean = text.replace(m[0], '').replace(/`{3}\w*\s*`{3}/g, '').trim();
  try { const j = JSON.parse(m[1].trim()); if (!Array.isArray(j.items)) throw 0; return { text: clean, plan: j }; }
  catch { return { text: clean, plan: null }; }
}

function applyPlan(j) {
  const cats = S().cats, prev = { budgets: {}, added: [] }, items = [];
  for (const it of j.items.slice(0, 30)) {
    const amount = Math.max(0, Math.round(+it.amount || 0));
    const id = String(it.id || '').toLowerCase().replace(/[^a-z0-9_-]/g, '');
    let c = cats.find(c => c.id === id) || (it.name && cats.find(c => c.name.toLowerCase() === String(it.name).toLowerCase()));
    if (!c) {
      if (!it.name || !id) continue;
      c = { id, name: String(it.name).slice(0, 40), emoji: String(it.emoji || '🏷️').slice(0, 4), budget: 0, keys: '' };
      cats.push(c); prev.added.push(id);
    } else if (!(c.id in prev.budgets)) prev.budgets[c.id] = c.budget;
    c.budget = amount; items.push({ id: c.id, name: c.name, emoji: c.emoji, amount });
  }
  store.save();
  return { items, total: Math.round(+j.total || 0), prev, undone: false };
}

function undoPlan(i) {
  const m = chat()[i];
  if (!m || !m.plan || m.plan.undone) return;
  S().cats.forEach(c => { if (c.id in m.plan.prev.budgets) c.budget = m.plan.prev.budgets[c.id]; });
  S().cats = S().cats.filter(c => !m.plan.prev.added.includes(c.id));
  m.plan.undone = true; store.save(); render(); toast('Anggaran dikembalikan');
}

function planCard(p, i) {
  const tot = p.items.reduce((a, x) => a + x.amount, 0);
  return `<div class="plan"><b>Pembagian ${rp(tot)}</b><ul>${p.items.filter(x => x.amount > 0).map(x => `<li><span>${x.emoji} ${esc(x.name)}</span><b>${rp(x.amount)}</b></li>`).join('')}</ul>
    ${p.total && Math.abs(tot - p.total) > 1 ? `<small class="out">Jumlahnya beda dari total ${rp(p.total)}. Cek lagi di Pengaturan.</small>` : ''}
    <small>${p.undone ? 'Dibatalkan, anggaran kembali seperti semula.' : '✅ Sudah diisi ke Anggaran. Bisa lu ubah di Pengaturan.'}</small>
    ${p.undone ? '' : `<button class="btn alt sm" data-act="undo" data-i="${i}">Batalkan</button>`}</div>`;
}

const CHIPS = ['Bantu atur pembagian uang bulanan gua', 'Analisa pengeluaran bulan ini', 'Saran buat bulan depan', 'Gimana caranya financial freedom?'];
function ai() {
  const m = chat();
  return `${monthBar()}
  <div class="chips">${CHIPS.map(q => `<button class="chip" data-act="chip" data-q="${q}">${q}</button>`).join('')}${m.length ? '<button class="chip" data-act="clearchat">🗑 Hapus riwayat</button>' : ''}</div>
  ${m.length ? m.map((x, i) => `<div class="b ${x.role === 'user' ? 'u' : 'a'}">${fmt(x.text)}</div>${x.plan ? planCard(x.plan, i) : ''}`).join('')
    : '<p class="empty">Cerita aja: uang bulanan lu berapa, mau diatur gimana, atau minta analisa pengeluaran. Riwayat chat tersimpan di HP ini.</p>'}
  ${busy ? '<div class="b a mu">Lagi mikir…</div>' : ''}${errMsg ? `<div class="b a err">⚠️ ${esc(errMsg)}</div>` : ''}
  <div class="ask"><textarea id="q" placeholder="Tulis pesan…" rows="1"></textarea><button class="btn" data-act="send">Kirim</button></div>`;
}

async function send(text) {
  text = text.trim();
  if (!text || busy) return;
  errMsg = ''; chat().push({ role: 'user', text }); store.save(); busy = true; render();
  try {
    const r = await ask(S(), chat().slice(-16).map(m => ({ role: m.role, text: m.text })), context());
    const { text: t, plan } = extractPlan(r);
    const msg = { role: 'ai', text: t || 'Oke, anggarannya udah gua isi.' };
    if (plan) { const p = applyPlan(plan); if (p.items.length) msg.plan = p; }
    chat().push(msg);
  } catch (e) { errMsg = e.message; }
  busy = false;
  if (chat().length > 60) chat().splice(0, chat().length - 60);
  store.save(); render();
}

/* ---------- pengaturan ---------- */
const totalBudget = () => S().cats.reduce((a, c) => a + (+c.budget || 0), 0);
function set() {
  const s = S(), k = balances();
  return `<h2>Kategori & anggaran</h2>
  <p class="note" style="margin:-4px 0 10px">Total anggaran: <b id="tb">${rp(totalBudget())}</b>. Isi manual, atau minta AI di tab Tanya AI.</p>
  ${s.cats.map(c => `<div class="set"><div class="head">
    <input data-cat="${c.id}" data-f="emoji" value="${esc(c.emoji)}" aria-label="Emoji">
    <input data-cat="${c.id}" data-f="name" value="${esc(c.name)}" aria-label="Nama">
    <button data-act="delcat" data-id="${c.id}" aria-label="Hapus kategori">🗑</button></div>
    <div class="two"><label class="f">Anggaran (0 = bebas)<input type="number" inputmode="numeric" data-cat="${c.id}" data-f="budget" value="${c.budget}"></label>
    <label class="f">Kata kunci<input data-cat="${c.id}" data-f="keys" value="${esc(c.keys || '')}" placeholder="makan,kopi"></label></div></div>`).join('')}
  <button class="btn alt" data-act="addcat">+ Tambah kategori</button>
  <h2>Sumber dana</h2>
  <p class="note" style="margin-top:-4px">Cash selalu ada. Bank dan e-wallet bisa lu tambah atau kurangi, pisahkan dengan koma.</p>
  <label class="f">🏦 Bank<textarea data-s="banks" rows="2">${esc(s.banks.join(', '))}</textarea></label>
  <label class="f">📲 E-wallet<textarea data-s="wallets" rows="2">${esc(s.wallets.join(', '))}</textarea></label>
  <h2 id="sa">Saldo sekarang</h2>
  <p class="note" style="margin-top:-4px">Ketik saldo asli tiap rekening hari ini. Setelah itu app ngitung sendiri dari transaksi yang lu catat.</p>
  <div class="set"><div class="two">${['Cash', ...s.banks, ...s.wallets, 'Tabungan'].map(a => `<label class="f">${esc(a)}<input type="number" inputmode="numeric" data-open="${esc(a)}" value="${k.b[a] || 0}"></label>`).join('')}</div></div>
  <h2>AI (butuh internet)</h2>
  <label class="f">URL Worker<input data-s="apiUrl" value="${esc(s.apiUrl)}" placeholder="https://nama.akunlu.workers.dev"></label>
  <label class="f">Kode undangan<input data-s="code" value="${esc(s.code)}" autocomplete="off"></label>
  <p class="note">Yang dikirim ke AI: ringkasan bulan, total per kategori, catatan transaksi, dan chat lu. Jangan tulis nomor rekening di keterangan.</p>
  <h2>Backup</h2>
  <p class="note">Data (termasuk riwayat chat) cuma ada di HP ini. Kalau clear data Chrome atau ganti HP, data hilang. Backup rutin ke Google Drive.${s.lastBackup ? ' Terakhir backup: ' + fdate(s.lastBackup) + '.' : ' Belum pernah backup.'}</p>
  <div class="two"><button class="btn alt" data-act="export">Simpan backup</button><button class="btn alt" data-act="import">Pulihkan</button></div>
  <input type="file" id="imp" accept="application/json" hidden>
  <button class="btn alt" data-act="reset" style="color:var(--out)">Hapus semua data</button>
  <p class="note" style="text-align:center;margin-top:22px">Catatan Uang v6</p>`;
}

function render() {
  $('#main').innerHTML = { home, hist, ai, set, stats }[view]();
  const on = view === 'hist' ? 'home' : view;
  document.querySelectorAll('#nav [data-v]').forEach(b => b.classList.toggle('on', b.dataset.v === on));
  if (view === 'ai' && (chat().length || busy)) scrollTo(0, document.body.scrollHeight);
}

/* ---------- form transaksi ---------- */
function refreshAcc(f, sel) {
  const src = f.elements.src.value, sl = f.elements.acc;
  f.classList.toggle('iscash', src === 'cash');
  if (src === 'cash') return;
  const l = accList(src).slice();
  if (sel && !l.includes(sel) && accType(sel) === src) l.push(sel);
  sl.innerHTML = l.length ? l.map(a => `<option ${a === sel ? 'selected' : ''}>${esc(a)}</option>`).join('') : '<option value="">Belum ada, tambah di Pengaturan</option>';
  $('#acclbl').textContent = src === 'bank' ? 'Pilih bank' : 'Pilih e-wallet';
}

function openSheet(t = {}) {
  const s = S(), x = { type: 'out', cat: s.cats[0].id, acc: 'Cash', to: s.banks[0] || 'Tabungan', date: iso(new Date()), amount: '', note: '', id: '', ...t };
  const src = accType(x.acc);
  const opt = (arr, v) => arr.map(o => `<option value="${esc(o.v)}" ${o.v === v ? 'selected' : ''}>${esc(o.l)}</option>`).join('');
  const rad = (v, l) => `<label><input type="radio" name="src" value="${v}" ${src === v ? 'checked' : ''}><span>${l}</span></label>`;
  const og = (l, arr, v) => `<optgroup label="${l}">${arr.map(a => `<option ${a === v ? 'selected' : ''}>${esc(a)}</option>`).join('')}</optgroup>`;
  const all = v => og('Cash', ['Cash'], v) + og('Bank', s.banks, v) + og('E-wallet', s.wallets, v) + og('Tabungan', ['Tabungan'], v);
  const tp = (v, l) => `<label><input type="radio" name="type" value="${v}" ${x.type === v ? 'checked' : ''}><span>${l}</span></label>`;
  $('#sheet').innerHTML = `<form id="f" class="${x.type === 'in' ? 'isin' : x.type === 'tf' ? 'istf' : ''}">
    <input type="hidden" name="id" value="${x.id}">
    ${x.id ? '' : `<label class="f">Ketik aja, nanti diisi otomatis
      <span class="smart"><input id="smart" placeholder="makan soto 25rb ${esc((s.banks[0] || 'cash').toLowerCase())}" autocomplete="off"><button type="button" class="btn sm" data-act="fill">Isi</button></span></label>`}
    <div class="seg" style="margin-top:14px">${tp('out', 'Uang keluar')}${tp('in', 'Uang masuk')}${tp('tf', 'Pindah dana')}</div>
    <label class="f">Nominal (Rp)<input name="amount" type="number" inputmode="numeric" min="1" value="${x.amount}" required></label>
    <label class="f catrow">Kategori<select name="cat">${opt(s.cats.map(c => ({ v: c.id, l: c.emoji + ' ' + c.name })), x.cat)}</select></label>
    <div class="srcrow"><label class="f">Sumber dana</label>
    <div class="seg2">${rad('cash', '💵 Cash')}${rad('bank', '🏦 Bank')}${rad('wallet', '📲 E-wallet')}</div>
    <label class="f accrow"><span id="acclbl"></span><select name="acc"></select></label></div>
    <div class="tfrow two"><label class="f">Dari<select name="from">${all(x.acc)}</select></label><label class="f">Ke<select name="to">${all(x.to)}</select></label></div>
    <label class="f">Tanggal<input name="date" type="date" value="${x.date}"></label>
    <label class="f">Keterangan<input name="note" value="${esc(x.note)}"></label>
    <button class="btn">Simpan</button><button type="button" class="btn alt" data-act="close">Batal</button></form>`;
  refreshAcc($('#f'), x.acc);
  $('#sheet').showModal();
}

function fill() {
  const f = $('#f'), v = $('#smart').value;
  if (!v.trim()) return;
  const r = parse(v, S()), e = f.elements;
  e.type.value = r.type; e.amount.value = r.amount || ''; e.cat.value = r.cat;
  e.src.value = accType(r.acc); refreshAcc(f, r.acc); e.date.value = r.date; e.note.value = r.note;
  f.classList.toggle('isin', r.type === 'in'); f.classList.remove('istf');
  if (!r.amount) toast('Nominal belum ketemu, isi manual ya');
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
    d.chat = d.chat || []; localStorage.setItem('catatan-uang-v1', JSON.stringify(d)); location.reload();
  } catch { toast('File backup tidak valid'); }
}

/* ---------- event ---------- */
document.addEventListener('click', e => {
  const b = e.target.closest('[data-act]'); if (!b) return;
  const a = b.dataset.act, id = b.dataset.id, d = store.data;
  if (a === 'go') { view = b.dataset.v; render(); scrollTo(0, 0); }
  else if (a === 'saldo') { view = 'set'; render(); $('#sa')?.scrollIntoView(); }
  else if (a === 'mp' || a === 'mn') { month = shift(month, a === 'mp' ? -1 : 1); render(); }
  else if (a === 'add') openSheet();
  else if (a === 'edit') openSheet(d.tx.find(t => t.id === id));
  else if (a === 'del') { if (confirm('Hapus transaksi ini?')) { d.tx = d.tx.filter(t => t.id !== id); store.save(); render(); } }
  else if (a === 'close') $('#sheet').close();
  else if (a === 'fill') fill();
  else if (a === 'chip') { if (b.dataset.go) view = b.dataset.go; send(b.dataset.q); }
  else if (a === 'send') send($('#q').value);
  else if (a === 'undo') undoPlan(+b.dataset.i);
  else if (a === 'clearchat') { if (confirm('Hapus semua riwayat chat?')) { d.chat = []; errMsg = ''; store.save(); render(); } }
  else if (a === 'addcat') { d.settings.cats.push({ id: uid(), name: 'Kategori baru', emoji: '🏷️', budget: 0, keys: '' }); store.save(); render(); }
  else if (a === 'delcat') { if (d.settings.cats.length > 1 && confirm('Hapus kategori ini? Transaksinya tetap ada.')) { d.settings.cats = d.settings.cats.filter(c => c.id !== id); store.save(); render(); } }
  else if (a === 'export') exportData();
  else if (a === 'import') $('#imp').click();
  else if (a === 'reset') { if (confirm('Hapus SEMUA data di HP ini? Ini nggak bisa dibatalkan.')) { localStorage.clear(); location.reload(); } }
});

document.addEventListener('change', e => {
  const t = e.target, d = t.dataset;
  if (d.cat) {
    const c = S().cats.find(c => c.id === d.cat); c[d.f] = d.f === 'budget' ? Math.max(0, +t.value || 0) : t.value;
    store.save(); toast('Tersimpan'); if ($('#tb')) $('#tb').textContent = rp(totalBudget());
  } else if (d.s) {
    S()[d.s] = ['banks', 'wallets'].includes(d.s) ? t.value.split(',').map(s => s.trim()).filter(Boolean) : t.value.trim();
    store.save(); toast('Tersimpan');
  } else if (d.open !== undefined) {
    const k = balances(), o = S().opening = S().opening || {};
    o[d.open] = (o[d.open] || 0) + Math.round(+t.value || 0) - (k.b[d.open] || 0);
    store.save(); toast('Saldo diperbarui');
  } else if (t.id === 'imp') importData(t.files[0]);
  else if (t.id === 'mpick') { month = t.value || month; render(); }
  else if (t.name === 'src' && t.form) refreshAcc(t.form);
  else if (t.name === 'type' && t.form) { t.form.classList.toggle('isin', t.value === 'in'); t.form.classList.toggle('istf', t.value === 'tf'); }
});

document.addEventListener('keydown', e => {
  if (e.target.id === 'smart' && e.key === 'Enter') { e.preventDefault(); fill(); }
  if (e.target.id === 'q' && e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send(e.target.value); }
});

document.addEventListener('submit', e => {
  if (!e.target.matches('#f')) return;
  e.preventDefault();
  const v = Object.fromEntries(new FormData(e.target)), amount = Math.round(+v.amount);
  if (!(amount > 0)) return toast('Isi nominal dulu');
  const tf = v.type === 'tf';
  if (tf && v.from === v.to) return toast('Asal dan tujuan nggak boleh sama');
  if (!tf && v.src !== 'cash' && !v.acc) return toast('Pilih bank atau e-wallet dulu');
  const t = { id: v.id || uid(), type: v.type, cat: v.type === 'out' ? v.cat : '', acc: tf ? v.from : v.src === 'cash' ? 'Cash' : v.acc, to: tf ? v.to : undefined, date: v.date || iso(new Date()), amount, note: v.note.trim() };
  const i = store.data.tx.findIndex(x => x.id === t.id);
  if (i < 0) store.data.tx.push(t); else store.data.tx[i] = t;
  store.save(); $('#sheet').close(); month = t.date.slice(0, 7); render(); toast('Tersimpan');
});

render();
navigator.storage?.persist?.();
if ('serviceWorker' in navigator) navigator.serviceWorker.register('./sw.js');
