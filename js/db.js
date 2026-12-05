// Data disimpan di localStorage HP masing-masing. Nggak ada server.
const KEY = 'catatan-uang-v1';

const C = (id, name, emoji, keys) => ({ id, name, emoji, budget: 0, keys });
const DEF_CATS = () => [
  C('makan', 'Makan & minuman', '🍜', 'makan,minum,soto,kopi,nasi,ayam,bakso,jajan,warung,sarapan,galon'),
  C('transport', 'Bensin & transport', '⛽', 'bensin,ojek,grab,gojek,parkir,tol,transport,servis motor'),
  C('kuota', 'Kuota & pulsa', '📱', 'kuota,pulsa,paket data'),
  C('cicilan', 'PayLater & cicilan', '💳', 'paylater,spaylater,cicilan,kredit,utang,hutang'),
  C('pajak', 'Pajak & administrasi', '🧾', 'pajak,tax,stnk,biaya admin,administrasi,admin'),
  C('sedekah', 'Sedekah & donasi', '🤲', 'sedekah,infaq,zakat,donasi,amal'),
  C('tabungan', 'Tabungan', '🐖', 'nabung,tabungan,deposito'),
  C('darurat', 'Dana darurat', '🛟', 'darurat'),
  C('lomba', 'Lomba & kompetisi', '🏆', 'lomba,kompetisi,pendaftaran,hackathon'),
  C('kesehatan', 'Kesehatan', '💊', 'obat,dokter,klinik,apotek,vitamin,kesehatan'),
  C('pendidikan', 'Pendidikan', '📚', 'buku,kursus,kuliah,ukt,spp,les,sertifikat'),
  C('tagihan', 'Tagihan rutin', '💡', 'listrik,wifi,internet,kos,kontrakan,air,tagihan'),
  C('keluarga', 'Keluarga & sosial', '👨‍👩‍👧', 'ortu,keluarga,kado,traktir,arisan,patungan,sumbangan'),
  C('hiburan', 'Healing & hiburan', '🎉', 'nonton,game,healing,jalan,netflix,spotify,hiburan,self reward'),
  C('belanja', 'Belanja kebutuhan', '🛒', 'beli,belanja,beras,sabun,shopee,tokopedia,skincare,baju'),
  C('lainnya', 'Lainnya', '📦', '')
];
const DEF_BANKS = () => ['Mandiri', 'BCA', 'BRI', 'BNI', 'SeaBank', 'Bank Jago', 'CIMB Niaga', 'BSI', 'Jenius'];
const DEF_WALLETS = () => ['GoPay', 'ShopeePay', 'OVO', 'DANA', 'LinkAja'];

const DEF = () => ({
  v: 4,
  settings: { cats: DEF_CATS(), banks: DEF_BANKS(), wallets: DEF_WALLETS(), opening: {}, apiUrl: '', code: '' },
  tx: [], chat: [], lastBackup: ''
});

function migrate(d) {
  if (d.v < 2 || !d.v) {
    if (!d.tx.length) { // belum ada transaksi: pakai default baru, simpan setelan AI
      const f = DEF(); f.settings.apiUrl = d.settings.apiUrl || ''; f.settings.code = d.settings.code || ''; return f;
    }
    const have = new Set(d.settings.cats.map(c => c.id));
    DEF_CATS().forEach(c => { if (!have.has(c.id)) d.settings.cats.push(c); });
    d.chat = d.chat || [];
  }
  if (d.v < 3 || !d.v) { // daftar sumber dana datar -> dipisah bank / e-wallet
    const s = d.settings, old = s.accs || [], W = ['gopay', 'shopeepay', 'ovo', 'dana', 'linkaja'];
    if (old.join() === 'Cash,Bank,E-wallet' || !old.length) { s.banks = DEF_BANKS(); s.wallets = DEF_WALLETS(); }
    else {
      s.wallets = old.filter(a => W.includes(a.toLowerCase()));
      s.banks = old.filter(a => !W.includes(a.toLowerCase()) && !['cash', 'bank', 'e-wallet'].includes(a.toLowerCase()));
    }
    delete s.accs;
  }
  d.settings.opening = d.settings.opening || {};
  d.v = 4;
  return d;
}

function load() {
  try {
    const d = JSON.parse(localStorage.getItem(KEY));
    if (d && Array.isArray(d.tx) && d.settings) { d.chat = d.chat || []; return migrate(d); }
  } catch {}
  return DEF();
}

export const store = {
  data: load(),
  save() { localStorage.setItem(KEY, JSON.stringify(this.data)); }
};
export const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
