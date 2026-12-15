// 저장소: 계정/세션/설정은 localStorage, 영상·사진·노래(Blob)는 IndexedDB
const LS = window.localStorage;
const rd = (k, d) => { try { return JSON.parse(LS.getItem(k)) ?? d; } catch { return d; } };
const wr = (k, v) => LS.setItem(k, JSON.stringify(v));
export const uid = () => Math.random().toString(36).slice(2, 9) + Date.now().toString(36).slice(-5);

// ---------- IndexedDB ----------
let dbp;
const db = () => dbp ??= new Promise((res, rej) => {
  const r = indexedDB.open('headbop', 1);
  r.onupgradeneeded = () => { const d = r.result; d.createObjectStore('posts', { keyPath: 'id' }); d.createObjectStore('drafts', { keyPath: 'id' }); };
  r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error);
});
async function tx(store, mode, fn) {
  const d = await db();
  return new Promise((res, rej) => {
    const t = d.transaction(store, mode); const q = fn(t.objectStore(store));
    t.oncomplete = () => res(q?.result); t.onerror = () => rej(t.error); t.onabort = () => rej(t.error);
  });
}
export const idb = {
  get: (s, k) => tx(s, 'readonly', o => o.get(k)),
  all: (s) => tx(s, 'readonly', o => o.getAll()),
  put: (s, v) => tx(s, 'readwrite', o => o.put(v)),
  del: (s, k) => tx(s, 'readwrite', o => o.delete(k)),
  clear: (s) => tx(s, 'readwrite', o => o.clear()),
};
export const openDB = db;

// ---------- 비밀번호 해시 ----------
function cyrb(str) { let h1 = 0xdeadbeef, h2 = 0x41c6ce57; for (let i = 0; i < str.length; i++) { const c = str.charCodeAt(i); h1 = Math.imul(h1 ^ c, 2654435761); h2 = Math.imul(h2 ^ c, 1597334677); } h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909); h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909); return (h2 >>> 0).toString(16) + (h1 >>> 0).toString(16); }
async function hash(pw, salt) {
  const s = salt + ':' + pw;
  if (crypto?.subtle) { const b = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)); return [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join(''); }
  let h = s; for (let i = 0; i < 500; i++) h = cyrb(h + s); return 'f' + h;
}

// ---------- 계정 ----------
export const users = () => rd('hb_users', {});
const saveUsers = u => wr('hb_users', u);
export const getUser = id => users()[id] || null;
export function updateUser(id, patch) { const u = users(); if (!u[id]) return; Object.assign(u[id], patch); saveUsers(u); return u[id]; }
export const me = () => getUser(rd('hb_session', null));
export const logout = () => { LS.removeItem('hb_session'); };

export async function signup({ email, name, pw, handle }) {
  const u = users(); email = email.trim().toLowerCase();
  if (Object.values(u).some(x => x.email === email)) throw new Error('이미 가입된 이메일이에요.');
  handle = (handle || email.split('@')[0]).replace(/[^a-z0-9._]/gi, '').toLowerCase() || 'user';
  let hd = handle, n = 1; while (Object.values(u).some(x => x.handle === hd)) hd = handle + (++n);
  const salt = uid(), id = 'u_' + uid();
  u[id] = { id, email, name: name.trim(), handle: hd, salt, pw: await hash(pw, salt), avatar: null, bio: '', subs: [], created: Date.now() };
  saveUsers(u); wr('hb_session', id); return u[id];
}
export async function login(email, pw) {
  email = email.trim().toLowerCase();
  const usr = Object.values(users()).find(x => x.email === email && !x.demo);
  if (!usr || usr.pw !== await hash(pw, usr.salt)) throw new Error('이메일 또는 비밀번호가 맞지 않아요.');
  wr('hb_session', usr.id); return usr;
}
export async function guest() {
  const n = (Math.random() * 9000 + 1000) | 0;
  return signup({ email: `guest${n}_${uid()}@guest.local`, name: '게스트' + n, pw: uid(), handle: 'guest' + n });
}

// ---------- 구독 / 좋아요 / 댓글 ----------
export function isSub(chId) { return (me()?.subs || []).includes(chId); }
export function toggleSub(chId) {
  const m = me(); if (!m || m.id === chId) return false;
  const s = new Set(m.subs || []); s.has(chId) ? s.delete(chId) : s.add(chId);
  updateUser(m.id, { subs: [...s] }); return s.has(chId);
}
export function subCount(chId) {
  const u = users(); return (u[chId]?.baseSubs || 0) + Object.values(u).filter(x => (x.subs || []).includes(chId)).length;
}
const likeKey = () => 'hb_likes_' + (me()?.id || 'x');
export const isLiked = pid => rd(likeKey(), []).includes(pid);
export function toggleLike(pid) { const s = new Set(rd(likeKey(), [])); s.has(pid) ? s.delete(pid) : s.add(pid); wr(likeKey(), [...s]); return s.has(pid); }
export function likeCount(post) { return (post.baseLikes || 0) + Object.values(users()).filter(x => rd('hb_likes_' + x.id, []).includes(post.id)).length; }
export const comments = pid => rd('hb_comments', {})[pid] || [];
export function addComment(pid, text) { const all = rd('hb_comments', {}); (all[pid] ||= []).push({ u: me().id, t: text, at: Date.now() }); wr('hb_comments', all); }

// ---------- 설정 ----------
export const DEFAULT_SETTINGS = { accent: '#5ee6eb', recSec: 8, defaultBpm: 108, autoplay: true, feedSound: false, vibrate: true, quality: 'high' };
export const settings = () => ({ ...DEFAULT_SETTINGS, ...rd('hb_settings', {}) });
export function setSetting(k, v) { wr('hb_settings', { ...settings(), [k]: v }); applyTheme(); }
export function applyTheme() {
  const s = settings(), r = document.documentElement.style;
  r.setProperty('--ac', s.accent);
  const map = { '#5ee6eb': '#8a7bff', '#ff7ab6': '#ffb35c', '#b6f36a': '#5ee6eb', '#ffb35c': '#ff6b8b', '#a58bff': '#5ee6eb' };
  r.setProperty('--ac2', map[s.accent] || '#8a7bff');
}

// ---------- 게시물 ----------
export const allPosts = async () => (await idb.all('posts')).sort((a, b) => b.created - a.created);
export const getPost = id => idb.get('posts', id);
export const savePost = p => idb.put('posts', p);
export async function addView(p) { p.views = (p.views || 0) + 1; await savePost(p); }
export async function deletePost(id) { await idb.del('posts', id); }

// ---------- 데모 채널 시드 ----------
const DEMO = [
  { id: 'demo_beat', name: '비트러버', handle: 'beatlover', bio: '매일 새로운 헤드밥을 올려요. 비트에 진심인 채널', baseSubs: 128400, pal: 0 },
  { id: 'demo_kpop', name: '케이팝 끄덕', handle: 'kpop.nod', bio: '아이돌 안무 템포로 고개 까딱', baseSubs: 231000, pal: 1 },
  { id: 'demo_lofi', name: '로파이 스튜디오', handle: 'lofi.studio', bio: '공부할 때 틀어두는 잔잔한 헤드밥', baseSubs: 54200, pal: 2 },
  { id: 'demo_neon', name: '네온 드러머', handle: 'neon_drum', bio: '드럼 비트 + 헤드밥 실험실', baseSubs: 9100, pal: 3 },
];
const DEMO_POSTS = [
  ['demo_beat', 'short', '108 BPM 기본 끄덕 | 이 템포 중독됨', { bpm: 108, style: 'steady', bounce: .6, tilt: .4, hands: .6, snap: .6 }, 11],
  ['demo_beat', 'video', '헤드밥 스타일 4가지 전부 비교해봄 (기본/더블/스윙/좌우)', { bpm: 100, style: 'swing', bounce: .7, tilt: .5, hands: .5, snap: .5 }, 12],
  ['demo_kpop', 'short', '케이팝 템포 더블 바운스', { bpm: 124, style: 'double', bounce: .6, tilt: .3, hands: .8, snap: .8 }, 21],
  ['demo_kpop', 'short', '좌우로 흔들흔들 챌린지', { bpm: 116, style: 'side', bounce: .5, tilt: .6, hands: .6, snap: .5 }, 22],
  ['demo_lofi', 'short', '비 오는 날 로파이 끄덕', { bpm: 78, style: 'steady', bounce: .4, tilt: .5, hands: .3, snap: .25 }, 31],
  ['demo_lofi', 'video', '1시간 공부용 로파이 헤드밥 (미리보기)', { bpm: 82, style: 'swing', bounce: .35, tilt: .45, hands: .25, snap: .2 }, 32],
  ['demo_neon', 'short', '드럼 켜고 락 템포 헤드뱅', { bpm: 150, style: 'steady', bounce: .95, tilt: .25, hands: .7, snap: .9, drum: true }, 41],
  ['demo_neon', 'short', '스윙 그루브 실험 #3', { bpm: 96, style: 'swing', bounce: .65, tilt: .45, hands: .55, snap: .6, drum: true }, 42],
];
export async function seedDemo(makeThumb) {
  const u = users();
  for (const d of DEMO) if (!u[d.id]) u[d.id] = { ...d, email: d.id + '@demo.local', demo: true, avatar: null, subs: [], created: Date.now() - 9e9 };
  saveUsers(u);
  if (rd('hb_seeded', 0) >= 2) return;
  let t = Date.now() - 3600e3 * 5;
  for (const [owner, kind, title, params, seed] of DEMO_POSTS) {
    const pal = DEMO.find(d => d.id === owner).pal;
    const project = { mode: 'photo', demo: { seed, pal }, params: { wholeBody: true, drum: false, playing: true, ...params } };
    await savePost({ id: 'p_' + seed, owner, kind, title, desc: '헤드밥 AI로 만든 영상이에요. 템포 ' + params.bpm + ' BPM', created: t -= 3600e3 * (2 + seed % 7), views: 1200 + seed * 3917 % 90000, baseLikes: 80 + seed * 131 % 9000, project, thumb: await makeThumb(project) });
  }
  wr('hb_seeded', 2);
}
export async function resetAll() { LS.clear(); await idb.clear('posts'); await idb.clear('drafts'); }
