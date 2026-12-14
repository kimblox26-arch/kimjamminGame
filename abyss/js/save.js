// 영구 저장: 영혼석·메타 강화·도감·업적
import { ACHIEVEMENTS, ITEM, MONSTERS } from './content.js';

const KEY = 'abyss-lantern-v1';
const base = () => ({
  shards: 0, up: {}, best: 0, runs: 0, kills: 0, goldTotal: 0, wins: {},
  mon: {}, items: {}, lore: {}, boss: {}, ach: {}, settings: { sound: true, music: true },
});
export let meta = base();
export function loadMeta() {
  try { meta = { ...base(), ...JSON.parse(localStorage.getItem(KEY) || '{}') }; } catch { meta = base(); }
  return meta;
}
let saveT = null;
export function saveMeta(now = false) {
  clearTimeout(saveT);
  const w = () => { try { localStorage.setItem(KEY, JSON.stringify(meta)); } catch { /* 저장 공간 없음 */ } };
  if (now) w(); else saveT = setTimeout(w, 400);
}
export function resetMeta() { meta = base(); saveMeta(true); }

export function recordKill(id) { meta.kills++; meta.mon[id] = (meta.mon[id] || 0) + 1; saveMeta(); }
export function recordItem(id) { const isNew = !meta.items[id]; meta.items[id] = 1; saveMeta(); return isNew; }
export function recordLore(id) { const isNew = !meta.lore[id]; meta.lore[id] = 1; saveMeta(); return isNew; }
export function recordBoss(id) { meta.boss[id] = (meta.boss[id] || 0) + 1; saveMeta(); }
export function addGold(v) { meta.goldTotal += v; }

// 업적: 조건을 만족하면 보상 지급, 새로 달성한 목록 반환
let rarCache = null, rarCount = -1;
function rarityCounts() {
  const n = Object.keys(meta.items).length;
  if (rarCache && n === rarCount) return rarCache;
  rarCache = {};
  for (const id in meta.items) { const it = ITEM.get(id); if (it) rarCache[it.rarity] = (rarCache[it.rarity] || 0) + 1; }
  rarCount = n;
  return rarCache;
}
export function achProgress(a, ctx = {}) {
  switch (a.type) {
    case 'kills': return meta.kills;
    case 'floor': return Math.max(meta.best, ctx.floor || 0);
    case 'level': return Math.max(meta.bestLevel || 0, ctx.level || 0);
    case 'gold': return meta.goldTotal;
    case 'items': return Object.keys(meta.items).length;
    case 'rarity': return rarityCounts()[a.ref] || 0;
    case 'lore': return Object.keys(meta.lore).length;
    case 'species': return Object.keys(meta.mon).length;
    case 'killMon': return meta.mon[a.ref] || 0;
    case 'boss': return meta.boss[a.ref] || 0;
    case 'win': return meta.wins[a.ref] || 0;
    case 'runs': return meta.runs;
  }
  return 0;
}
export function checkAch(ctx = {}) {
  if (ctx.level) meta.bestLevel = Math.max(meta.bestLevel || 0, ctx.level);
  const got = [];
  for (const a of ACHIEVEMENTS) {
    if (meta.ach[a.id]) continue;
    if (achProgress(a, ctx) >= a.n) { meta.ach[a.id] = 1; meta.shards += a.reward; got.push(a); }
  }
  if (got.length) saveMeta();
  return got;
}
export const codexStats = () => ({
  mon: Object.keys(meta.mon).length, monTotal: MONSTERS.length,
  items: Object.keys(meta.items).length, itemTotal: ITEM.size,
  ach: Object.keys(meta.ach).length, achTotal: ACHIEVEMENTS.length,
});
