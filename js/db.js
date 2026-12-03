// Data disimpan di localStorage HP masing-masing. Nggak ada server.
const KEY = 'catatan-uang-v1';

const DEF = () => ({
  settings: {
    cats: [
      { id: 'makan', name: 'Makan & minuman', emoji: '🍜', budget: 600000, keys: 'makan,minum,soto,kopi,nasi,ayam,bakso,jajan,warung,sarapan' },
      { id: 'transport', name: 'Transport', emoji: '⛽', budget: 200000, keys: 'bensin,ojek,grab,gojek,parkir,tol,transport' },
      { id: 'tagihan', name: 'Tagihan & kuota', emoji: '📱', budget: 150000, keys: 'listrik,kuota,pulsa,wifi,internet,tagihan,paylater,cicilan,admin' },
      { id: 'belanja', name: 'Belanja', emoji: '🛒', budget: 300000, keys: 'beli,belanja,beras,galon,sabun,shopee,tokopedia' },
      { id: 'hiburan', name: 'Hiburan', emoji: '🎉', budget: 150000, keys: 'nonton,game,healing,jalan,netflix,spotify,hiburan' },
      { id: 'lainnya', name: 'Lainnya', emoji: '📦', budget: 0, keys: '' }
    ],
    accs: ['Cash', 'Bank', 'E-wallet'],
    apiUrl: '',
    code: ''
  },
  tx: [],
  lastBackup: ''
});

function load() {
  try {
    const d = JSON.parse(localStorage.getItem(KEY));
    if (d && Array.isArray(d.tx) && d.settings) return d;
  } catch {}
  return DEF();
}

export const store = {
  data: load(),
  save() { localStorage.setItem(KEY, JSON.stringify(this.data)); }
};
export const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
