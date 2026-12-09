// 저장 데이터 (localStorage)
const KEY = 'poopsim.save.v1';
const SKEY = 'poopsim.settings.v1';

const fresh = () => ({ coins: 0, inv: [], up: { luck: 0, speed: 0 }, stats: { poops: 0, earned: 0, sold: 0 }, nextId: 1 });

export const state = fresh();
export const settings = { quality: 'auto', sfx: 0.9, music: 0.45, joystick: true };

export function hasSave() {
  try { const s = JSON.parse(localStorage.getItem(KEY)); return !!(s && (s.stats?.poops || s.coins)); } catch { return false; }
}
export function load() {
  try { Object.assign(settings, JSON.parse(localStorage.getItem(SKEY)) || {}); } catch {}
  try {
    const s = JSON.parse(localStorage.getItem(KEY));
    if (s) { Object.assign(state, fresh(), s); state.up = { ...fresh().up, ...s.up }; state.stats = { ...fresh().stats, ...s.stats }; }
  } catch {}
}
export function save() {
  try { localStorage.setItem(KEY, JSON.stringify(state)); } catch {}
}
export function saveSettings() {
  try { localStorage.setItem(SKEY, JSON.stringify(settings)); } catch {}
}
export function resetSave() {
  Object.assign(state, fresh());
  save();
}
