// 공용 유틸: 난수, 노이즈, 색, 캔버스
export const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
export const lerp = (a, b, t) => a + (b - a) * t;
export const rand = (a, b) => a + Math.random() * (b - a);
export const randi = (a, b) => Math.floor(rand(a, b + 1));
export const pick = a => a[Math.floor(Math.random() * a.length)];
export const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

export function rng(seed) {
  let s = seed >>> 0 || 1;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
export function hash(x, y, s = 0) {
  let h = (x * 374761393 + y * 668265263 + s * 982451653) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
export function noise(seed, scale) {
  const sm = t => t * t * (3 - 2 * t);
  return (x, y) => {
    x /= scale; y /= scale;
    const xi = Math.floor(x), yi = Math.floor(y), u = sm(x - xi), v = sm(y - yi);
    return lerp(lerp(hash(xi, yi, seed), hash(xi + 1, yi, seed), u), lerp(hash(xi, yi + 1, seed), hash(xi + 1, yi + 1, seed), u), v);
  };
}
export const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
export function canvas(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; }
export function rgb(hex) {
  hex = hex.replace('#', '');
  if (hex.length === 3) hex = hex.split('').map(c => c + c).join('');
  const n = parseInt(hex, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
// f>0 밝게, f<0 어둡게
export function shade(hex, f) {
  const [r, g, b] = rgb(hex), t = f < 0 ? 0 : 255, p = Math.abs(f);
  const h = v => Math.round((t - v) * p + v).toString(16).padStart(2, '0');
  return '#' + h(r) + h(g) + h(b);
}
// 불투명 픽셀 둘레에 1px 외곽선
export function outline(c, col = '#140f1c') {
  const x = c.getContext('2d'), d = x.getImageData(0, 0, c.width, c.height), a = d.data, w = c.width, h = c.height;
  const [r, g, b] = rgb(col), src = new Uint8Array(w * h);
  for (let i = 0; i < w * h; i++) src[i] = a[i * 4 + 3] > 0 ? 1 : 0;
  for (let y = 0; y < h; y++) for (let X = 0; X < w; X++) {
    const i = y * w + X;
    if (src[i]) continue;
    if ((X > 0 && src[i - 1]) || (X < w - 1 && src[i + 1]) || (y > 0 && src[i - w]) || (y < h - 1 && src[i + w])) {
      a[i * 4] = r; a[i * 4 + 1] = g; a[i * 4 + 2] = b; a[i * 4 + 3] = 255;
    }
  }
  x.putImageData(d, 0, 0);
  return c;
}
const whites = new WeakMap();
export function whiteOf(c) {
  let w = whites.get(c);
  if (!w) {
    w = canvas(c.width, c.height);
    const x = w.getContext('2d');
    x.drawImage(c, 0, 0); x.globalCompositeOperation = 'source-in'; x.fillStyle = '#fff'; x.fillRect(0, 0, w.width, w.height);
    whites.set(c, w);
  }
  return w;
}
export function flipH(c) {
  const f = canvas(c.width, c.height), x = f.getContext('2d');
  x.translate(c.width, 0); x.scale(-1, 1); x.drawImage(c, 0, 0);
  return f;
}
export function scaleUp(c, k) {
  const s = canvas(c.width * k, c.height * k), x = s.getContext('2d');
  x.imageSmoothingEnabled = false; x.drawImage(c, 0, 0, s.width, s.height);
  return s;
}
