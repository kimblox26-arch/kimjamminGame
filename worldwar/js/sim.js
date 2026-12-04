// Game simulation: economy, armies (tokens), fronts, wars, alliances, support, AI.
export const DAYS_PER_SEC = 5;
const rand = Math.random;

export function josa(word, a, b) { // 받침 있으면 a, 없으면 b
  const ch = word.charCodeAt(word.length - 1);
  if (ch < 0xac00 || ch > 0xd7a3) return word + b;
  return word + ((ch - 0xac00) % 28 ? a : b);
}

export class Game {
  constructor(W, player) {
    this.W = W; this.player = player;
    const N = (this.N = W.countries.length), P = W.provs.length;
    this.day = 0; this.paused = false; this.over = false;
    this.owner = Int16Array.from(W.provs, p => p.c);
    this.prog = new Float32Array(P);
    this.sieger = new Int16Array(P).fill(-1);
    this.prog0 = new Float32Array(P);
    this.warM = new Uint8Array(N * N); this.allyM = new Uint8Array(N * N);
    this.wars = new Map();
    this.focus = new Int16Array(N).fill(-1);
    this.C = W.countries.map(c => ({
      id: c.id, alive: true, money: c.gdp * 0.03 + 2, ind: 1, tech: c.tech, cap: c.cap, base: c.troops, gdp: c.gdp,
      count: 0, value: 0, men: 0, opinion: 0, cool: {},
    }));
    W.provs.forEach(p => { this.C[p.c].count++; this.C[p.c].value += p.value; });
    this.tokens = []; this.tid = 1;
    this.news = []; this.onNews = () => {}; this.onOffer = () => {}; this.onEnd = () => {};
    this.version = 1; // bumps whenever ownership/war state changes (renderer caches)
    this.dirtyOwners = new Set(W.countries.map(c => c.id));
    for (const c of this.C) {
      const n = this.tokenTarget(c.base), mine = W.provs.filter(p => p.c === c.id);
      for (let i = 0; i < n; i++) {
        const p = i === 0 ? W.provs[c.cap] : mine[Math.floor(rand() * mine.length)];
        this.addToken(c.id, c.id, c.base / n, p);
      }
    }
    this.recountMen();
  }

  // ---------- helpers ----------
  war(a, b) { return a >= 0 && b >= 0 && this.warM[a * this.N + b] === 1; }
  ally(a, b) { return this.allyM[a * this.N + b] === 1; }
  name(c) { return this.W.countries[c].name; }
  enemies(c) { const o = []; for (let i = 0; i < this.N; i++) if (this.warM[c * this.N + i]) o.push(i); return o; }
  allies(c) { const o = []; for (let i = 0; i < this.N; i++) if (this.allyM[c * this.N + i]) o.push(i); return o; }
  power(c) { return this.C[c].men * this.C[c].tech; }
  income(c) { const C = this.C[c]; return C.value * C.ind * 0.00012; }
  tokenTarget(men) { return Math.max(1, Math.min(10, Math.round(Math.sqrt(men / 6)))); }
  date(d = this.day) { return new Date(Date.UTC(2026, 0, 1) + Math.floor(d) * 864e5); }
  recruitStep(c) { return Math.max(5, Math.round(this.C[c].base * 0.1 / 5) * 5); }
  recruitCost(c, k) { const C = this.C[c], r = Math.max(1, C.men / Math.max(20, C.base)); return k * 0.12 * C.tech * r * r; }
  techCost(c) { const C = this.C[c]; return C.gdp * 0.006 * C.tech * C.tech + 1; }
  factoryCost(c) { const C = this.C[c]; return C.gdp * 0.012 * C.ind + 1; }
  addToken(nat, side, men, p) {
    const t = { id: this.tid++, nat, side, men, x: p.x, y: p.y, tx: p.x, ty: p.y, P: p.id, E: -1, st: 'idle', sea: false, amph: false };
    this.tokens.push(t); return t;
  }
  log(text, kind, flags = []) {
    const n = { text, kind, flags, day: this.day, mine: flags.includes(this.player) };
    this.news.push(n); if (this.news.length > 60) this.news.shift();
    this.onNews(n);
  }
  recountMen() { for (const c of this.C) c.men = 0; for (const t of this.tokens) this.C[t.nat].men += t.men; }
  neighbours(c) {
    const s = new Set(), { provs } = this.W, o = this.owner;
    for (const p of provs) if (o[p.id] === c) { for (const q of p.nb) if (o[q] !== c) s.add(o[q]); for (const q of p.sea) if (o[q] !== c) s.add(o[q]); }
    return [...s];
  }

  // ---------- time ----------
  update(dt) {
    if (this.paused || this.over) return;
    const dd = dt * DAYS_PER_SEC, d0 = Math.floor(this.day);
    this.move(dd);
    this.day += dd;
    for (let d = d0 + 1; d <= Math.floor(this.day); d++) this.daily(d);
  }
  move(dd) {
    const { W } = this;
    for (let i = this.tokens.length - 1; i >= 0; i--) {
      const t = this.tokens[i];
      if (t.st !== 'move' && t.st !== 'return') continue;
      const dx = t.tx - t.x, dy = t.ty - t.y, d = Math.hypot(dx, dy), step = (t.sea ? 2.8 : 2.0) * dd;
      if (d <= step) {
        t.x = t.tx; t.y = t.ty;
        if (t.st === 'return') { this.arriveHome(t); continue; }
        t.st = t.E >= 0 ? 'fight' : 'idle';
      } else { t.x += dx / d * step; t.y += dy / d * step; }
      t.sea = !W.isLand(t.x, t.y);
    }
  }
  daily(d) {
    for (const C of this.C) {
      if (!C.alive) continue;
      C.money += this.income(C.id) - C.men * 0.00002 * C.tech;
      if (C.money < 0) for (const t of this.tokens) if (t.nat === C.id) t.men *= 0.999;
      C.opinion *= 0.998;
    }
    for (const C of this.C) if (C.alive && (d + C.id) % 2 === 0) this.assign(C.id);
    this.combat(d);
    for (const C of this.C) if (C.alive && C.id !== this.player && (d + C.id * 7) % 30 === 0) this.ai(C.id, d);
    if (d % 5 === 0) this.checkWars(d);
    this.recountMen();
  }

  // ---------- armies ----------
  park(t) {
    const s = t.side, { provs } = this.W;
    let p = provs[this.C[s].cap];
    if (rand() < 0.65 || this.owner[p.id] !== s) {
      const own = provs.filter(q => this.owner[q.id] === s);
      if (!own.length) return;
      const border = own.filter(q => q.nb.some(n => this.owner[n] !== s));
      const pool = border.length && rand() < 0.7 ? border : own;
      p = pool[Math.floor(rand() * pool.length)];
    }
    t.P = p.id; t.E = -1; t.amph = false; t.st = 'move'; t.tx = p.x; t.ty = p.y;
  }
  sendHome(t) {
    const p = this.W.provs[this.C[t.nat].cap];
    t.st = 'return'; t.E = -1; t.amph = false; t.tx = p.x; t.ty = p.y; t.P = p.id;
  }
  arriveHome(t) {
    const home = this.tokens.find(o => o !== t && o.nat === t.nat && o.side === t.nat);
    if (home && this.tokens.filter(o => o.nat === t.nat && o.side === t.nat).length >= this.tokenTarget(this.C[t.nat].men)) {
      home.men += t.men; this.tokens.splice(this.tokens.indexOf(t), 1);
    } else { t.side = t.nat; t.st = 'idle'; }
  }
  // a point inside own province P, on the side facing province E (armies never stand on enemy land)
  inside(P, E, j = 0) {
    const { provs } = this.W, p = provs[P], e = provs[E], dx = e.x - p.x, dy = e.y - p.y, L = Math.hypot(dx, dy) || 1;
    for (let u = 0.34; u > 0.01; u -= 0.03) {
      const x = p.x + dx * u - dy / L * j, y = p.y + dy * u + dx / L * j, q = this.W.provAt(x, y);
      if (q && q.id === P) return [x, y];
    }
    return [p.x, p.y];
  }
  station(t, P, E) {
    const { W } = this, e = W.provs[E];
    t.E = E;
    if (P >= 0) {
      t.P = P; t.amph = false;
      [t.tx, t.ty] = this.inside(P, E, ((t.id * 37) % 7 - 3) * 0.09);
    } else { // amphibious: hold position at sea off the target coast
      const dx = t.x - e.x, dy = t.y - e.y, L = Math.hypot(dx, dy) || 1;
      let d = 0.3; while (d < 6 && W.isLand(e.x + dx / L * d, e.y + dy / L * d)) d += 0.2;
      t.P = -1; t.amph = true; t.tx = e.x + dx / L * (d + 0.35); t.ty = e.y + dy / L * (d + 0.35);
    }
    t.st = 'move';
  }
  assign(s) {
    const own = this.tokens.filter(t => t.side === s && t.st !== 'return');
    if (!own.length) return;
    const o = this.owner, en = this.enemies(s), { provs } = this.W;
    if (!en.length) {
      for (const t of own) {
        if (t.nat !== s) { this.sendHome(t); continue; }
        if (t.E >= 0 || (t.st !== 'move' && o[t.P] !== s)) this.park(t);
      }
      return;
    }
    const isEn = c => c >= 0 && this.warM[s * this.N + c] === 1;
    const fronts = [];
    for (const p of provs) if (o[p.id] === s) {
      for (const q of p.nb) if (isEn(o[q])) fronts.push([p.id, q]);
      for (const q of p.sea) if (isEn(o[q])) fronts.push([p.id, q]);
    }
    const load = new Map();
    const valid = t => t.E >= 0 && isEn(o[t.E]) && (t.amph ? !fronts.length : o[t.P] === s);
    for (const t of own) if (valid(t)) load.set(t.E, (load.get(t.E) || 0) + 1);
    const focus = this.focus[s];
    for (const t of own) {
      if (valid(t)) continue;
      if (fronts.length) {
        let best = null, bc = 1e9;
        for (const f of fronts) {
          const p = provs[f[0]];
          const cost = Math.hypot(p.x - t.x, p.y - t.y) * 0.15 + (load.get(f[1]) || 0) * 3 + rand() * 3 - (o[f[1]] === focus ? 8 : 0);
          if (cost < bc) { bc = cost; best = f; }
        }
        load.set(best[1], (load.get(best[1]) || 0) + 1);
        this.station(t, best[0], best[1]);
      } else {
        let best = -1, bd = 1e9;
        for (const p of provs) if (p.coast && isEn(o[p.id])) {
          const d = Math.hypot(p.x - t.x, p.y - t.y) + (load.get(p.id) || 0) * 4 - (o[p.id] === focus ? 30 : 0);
          if (d < bd) { bd = d; best = p.id; }
        }
        if (best < 0) { if (t.nat !== s) this.sendHome(t); continue; }
        load.set(best, (load.get(best) || 0) + 1);
        this.station(t, -1, best);
      }
    }
  }
  combat(d) {
    const o = this.owner, att = new Map(), def = new Map(), { provs } = this.W;
    for (const t of this.tokens) {
      if (t.st === 'fight' && t.E >= 0) (att.get(t.E) || att.set(t.E, []).get(t.E)).push(t);
      if ((t.st === 'fight' || t.st === 'idle') && t.P >= 0) (def.get(t.P) || def.set(t.P, []).get(t.P)).push(t);
    }
    this.prog0.set(this.prog);
    const dead = new Set();
    for (const [E, list] of att) {
      const ow = o[E], A_ = list.filter(t => this.war(t.side, ow));
      if (!A_.length) continue;
      let A = 0;
      for (const t of A_) A += (t.pw = t.men * this.C[t.nat].tech * (t.amph ? 0.6 : 1));
      const D_ = (def.get(E) || []).filter(t => t.side === ow || this.ally(t.side, ow));
      let gar = 4 * this.C[ow].tech * (this.C[ow].cap === E ? 5 : 1); // militia + nearby units backing the line
      for (const q of provs[E].nb) for (const t of def.get(q) || []) if (t.side === ow) gar += t.men * this.C[t.nat].tech * 0.35;
      let D = gar;
      for (const t of D_) D += (t.pw = t.men * this.C[t.nat].tech * 1.15);
      const r = A / (A + D);
      this.prog[E] += Math.max(0, r - 0.45) * 0.2;
      this.sieger[E] = A_[0].side;
      const lossA = D * 0.005, lossD = A * 0.005;
      for (const t of A_) { t.men -= lossA * t.pw / A / this.C[t.nat].tech; if (t.men < 0.4) dead.add(t); }
      const dp = D - gar;
      if (dp > 0) for (const t of D_) { t.men -= lossD * t.pw / dp / this.C[t.nat].tech * 0.8; if (t.men < 0.4) dead.add(t); }
      if (this.prog[E] >= 1) {
        const by = new Map(); for (const t of A_) by.set(t.side, (by.get(t.side) || 0) + t.pw);
        this.capture(E, [...by].sort((a, b) => b[1] - a[1])[0][0], d);
      }
    }
    for (let i = 0; i < this.prog.length; i++) if (!att.has(i) && this.prog[i] > 0) this.prog[i] = Math.max(0, this.prog[i] - 0.05);
    if (dead.size) this.tokens = this.tokens.filter(t => !dead.has(t));
  }
  capture(E, side, d) {
    const { provs } = this.W, p = provs[E], old = this.owner[E];
    this.owner[E] = side; this.prog[E] = this.prog0[E] = 0; this.sieger[E] = -1;
    const Co = this.C[old], Cn = this.C[side];
    Co.count--; Co.value -= p.value; Cn.count++; Cn.value += p.value;
    this.dirtyOwners.add(old); this.dirtyOwners.add(side); this.version++;
    const w = this.wars.get(this.key(old, side)); if (w) w.last = d;
    for (const t of this.tokens) {
      if (t.P === E && t.side !== side && t.st !== 'return') {
        const back = p.nb.find(q => this.owner[q] === t.side);
        if (back !== undefined) { // fall back into own land (right away if caught inside the lost province)
          const q = this.W.provAt(t.x, t.y);
          t.men *= 0.9; t.P = back; t.E = -1;
          [t.tx, t.ty] = this.inside(back, E);
          if (q && q.id === E) { t.x = t.tx; t.y = t.ty; t.st = 'idle'; } else t.st = 'move';
        }
        else if (t.nat !== t.side) this.sendHome(t);
        else t.men = 0;
      }
      if (t.E === E && t.side === side) { t.P = E; t.E = -1; t.amph = false; t.st = 'move'; t.tx = p.x; t.ty = p.y; }
    }
    this.tokens = this.tokens.filter(t => t.men > 0);
    if (Co.cap === E) {
      if (Co.count > 0) {
        let best = null; for (const q of provs) if (this.owner[q.id] === old && (!best || q.value > best.value)) best = q;
        Co.cap = best.id;
      }
      this.log(`${josa(this.name(side), '이', '가')} ${this.name(old)}의 수도를 함락했습니다`, 'capture', [side, old]);
    }
    if (Co.count === 0) this.eliminate(old, side);
  }
  eliminate(c, by) {
    const C = this.C[c]; C.alive = false;
    this.log(`${josa(this.name(c), '이', '가')} ${this.name(by)}에 의해 멸망했습니다`, 'war', [c, by]);
    this.tokens = this.tokens.filter(t => t.nat !== c);
    for (const t of this.tokens) if (t.side === c) this.sendHome(t);
    for (let i = 0; i < this.N; i++) { this.setWar(c, i, 0); this.allyM[c * this.N + i] = this.allyM[i * this.N + c] = 0; }
    this.version++;
    if (c === this.player) { this.over = true; this.onEnd('defeat'); }
  }

  // ---------- diplomacy ----------
  key(a, b) { return a < b ? a * 1000 + b : b * 1000 + a; }
  setWar(a, b, v) {
    if (a === b) return;
    this.warM[a * this.N + b] = this.warM[b * this.N + a] = v;
    const k = this.key(a, b);
    if (v && !this.wars.has(k)) this.wars.set(k, { a: Math.min(a, b), b: Math.max(a, b), start: this.day, last: this.day, n0: { [a]: this.C[a].count, [b]: this.C[b].count }, offered: -999 });
    if (!v) this.wars.delete(k);
    this.version++;
  }
  declareWar(a, b) {
    if (a === b || this.war(a, b) || this.ally(a, b) || !this.C[b].alive) return false;
    this.setWar(a, b, 1);
    this.log(`${josa(this.name(a), '이', '가')} ${this.name(b)}에 선전포고했습니다`, 'war', [a, b]);
    for (const x of this.allies(b)) if (x !== a && !this.ally(x, a) && !this.war(x, a)) {
      this.setWar(x, a, 1);
      this.log(`${josa(this.name(x), '이', '가')} 동맹국 ${josa(this.name(b), '을', '를')} 지키기 위해 참전했습니다`, 'war', [x, a, b]);
      if (b === this.player || x === this.player) this.C[x].opinion += 10;
    }
    for (const y of this.allies(a)) if (y !== b && y !== this.player && !this.ally(y, b) && !this.war(y, b) && rand() < 0.6) {
      this.setWar(y, b, 1);
      this.log(`${josa(this.name(y), '이', '가')} 동맹국 ${josa(this.name(a), '과', '와')} 함께 참전했습니다`, 'war', [y, a, b]);
    }
    if (a === this.player) for (const x of this.allies(b)) this.C[x].opinion -= 30;
    if (a === this.player) this.C[b].opinion -= 60;
    return true;
  }
  makePeace(a, b, silent) {
    if (!this.war(a, b)) return;
    this.setWar(a, b, 0);
    if (!silent) this.log(`${josa(this.name(a), '과', '와')} ${josa(this.name(b), '이', '가')} 평화 협정을 맺었습니다`, 'peace', [a, b]);
    if (this.focus[a] === b) this.focus[a] = -1;
    if (this.focus[b] === a) this.focus[b] = -1;
  }
  makeAlliance(a, b) {
    this.allyM[a * this.N + b] = this.allyM[b * this.N + a] = 1; this.version++;
    this.log(`${josa(this.name(a), '과', '와')} ${josa(this.name(b), '이', '가')} 동맹을 맺었습니다`, 'ally', [a, b]);
  }
  warLoss(w, c) { return 1 - this.C[c].count / Math.max(1, w.n0[c]); }
  // player asks; returns [ok, reason]
  proposePeace(a, b) {
    const w = this.wars.get(this.key(a, b)); if (!w) return [false];
    const age = this.day - w.start, lb = this.warLoss(w, b), la = this.warLoss(w, a);
    const ok = lb > 0.15 || la > 0.3 || (age > 300 && this.day - w.last > 60) || rand() < 0.1;
    if (ok) this.makePeace(a, b);
    return [ok];
  }
  proposeAlliance(a, b) {
    if (this.war(a, b) || this.ally(a, b)) return [false];
    if ((this.C[b].cool.ally || -1e9) > this.day) return [false, 'cool'];
    const common = this.enemies(a).some(e => this.war(b, e));
    const score = 0.2 + this.C[b].opinion / 100 + (common ? 0.4 : 0) + (this.power(a) > this.power(b) * 0.5 ? 0.15 : 0) - this.allies(b).length * 0.08;
    const ok = rand() < score;
    if (ok) this.makeAlliance(a, b); else this.C[b].cool.ally = this.day + 90;
    return [ok];
  }
  requestSupport(a, b) {
    if (this.war(a, b) || !this.enemies(a).length) return [false];
    if ((this.C[b].cool.req || -1e9) > this.day) return [false, 'cool'];
    this.C[b].cool.req = this.day + 60;
    const chance = (this.ally(a, b) ? 0.75 : 0.12) + this.C[b].opinion / 200;
    if (rand() > chance) return [false];
    if (this.enemies(b).length) { this.sendMoney(b, a, this.C[b].money * 0.2); return [true, 'money']; }
    this.sendSupport(b, a, 0.15 + rand() * 0.1);
    return [true, 'troops'];
  }
  sendSupport(from, to, frac) {
    const home = this.tokens.filter(t => t.nat === from && t.side === from).sort((x, y) => y.men - x.men);
    const total = home.reduce((s, t) => s + t.men, 0), want = total * frac;
    if (want < 1 || home.length === 0) return false;
    let left = want;
    for (const t of home) { const take = Math.min(left, t.men * 0.6); t.men -= take; left -= take; if (left <= 0) break; }
    const sent = want - left, n = sent > 150 ? 2 : 1, cap = this.W.provs[this.C[from].cap], dst = this.W.provs[this.C[to].cap];
    for (let i = 0; i < n; i++) {
      const t = this.addToken(from, to, sent / n, cap);
      t.x += (i - 0.5) * 0.4; t.P = dst.id; t.st = 'move'; t.tx = dst.x; t.ty = dst.y;
    }
    this.log(`${josa(this.name(from), '이', '가')} ${this.name(to)}에 지원군 ${fmtMen(sent)}을 보냈습니다`, 'support', [from, to]);
    if (from === this.player) this.C[to].opinion += 25;
    return true;
  }
  sendMoney(from, to, amt) {
    if (amt <= 0 || this.C[from].money < amt) return false;
    this.C[from].money -= amt; this.C[to].money += amt;
    this.log(`${josa(this.name(from), '이', '가')} ${this.name(to)}에 군사 자금 ${fmtMoney(amt)}를 지원했습니다`, 'support', [from, to]);
    if (from === this.player) this.C[to].opinion += Math.min(40, amt / Math.max(0.1, this.income(to) * 30) * 15);
    return true;
  }
  // ---------- build-up ----------
  recruit(c, k = this.recruitStep(c)) {
    const C = this.C[c], cost = this.recruitCost(c, k);
    if (C.money < cost) return false;
    C.money -= cost;
    const home = this.tokens.filter(t => t.nat === c && t.side === c);
    if (home.length < this.tokenTarget(C.men + k)) this.addToken(c, c, k, this.W.provs[C.cap]);
    else home.sort((a, b) => a.men - b.men)[0].men += k;
    C.men += k;
    return true;
  }
  upgradeTech(c) { const C = this.C[c], k = this.techCost(c); if (C.money < k || C.tech >= 3) return false; C.money -= k; C.tech = Math.round((C.tech + 0.1) * 100) / 100; return true; }
  buildFactory(c) { const C = this.C[c], k = this.factoryCost(c); if (C.money < k) return false; C.money -= k; C.ind = Math.round((C.ind + 0.1) * 100) / 100; return true; }

  // ---------- AI ----------
  ai(c, d) {
    const C = this.C[c], atWar = this.enemies(c).length > 0;
    let budget = C.money * (atWar ? 0.85 : 0.5);
    const pick = rand();
    if (atWar || pick < 0.45) { const per = this.recruitCost(c, 1), k = Math.floor(budget * 0.9 / per); if (k >= 1) this.recruit(c, k); }
    else if (pick < 0.75) { if (budget > this.techCost(c)) this.upgradeTech(c); }
    else if (budget > this.factoryCost(c)) this.buildFactory(c);
    const aiWars = [...this.wars.values()].filter(w => w.a !== this.player && w.b !== this.player).length;
    if (!atWar && d > 45 && aiWars < 5 && rand() < 0.022) {
      let target = -1, best = 1e18;
      for (const n of this.neighbours(c)) {
        if (n < 0 || this.ally(c, n) || !this.C[n].alive || (n === this.player && d < 150)) continue;
        const theirs = this.power(n) + this.allies(n).reduce((s, x) => s + this.power(x) * 0.7, 0);
        if (this.power(c) > theirs * 1.8 && theirs < best) { best = theirs; target = n; }
      }
      if (target >= 0) this.declareWar(c, target);
    }
    if (rand() < 0.015 && this.allies(c).length < 3) {
      const ns = this.neighbours(c).filter(n => n >= 0 && n !== this.player && this.C[n].alive && !this.ally(c, n) && !this.war(c, n));
      for (const n of ns) for (const m of this.neighbours(n)) {
        if (m < 0 || m === c || this.ally(c, m) || this.war(c, m) || m === this.player || !this.C[m].alive) continue;
        const threat = this.neighbours(m).some(x => x >= 0 && x !== c && this.power(x) > this.power(c) * 1.5 && this.neighbours(c).includes(x));
        const common = this.enemies(c).some(e => this.war(m, e));
        if ((threat || common) && rand() < 0.5 && this.allies(m).length < 3) { this.makeAlliance(c, m); return; }
      }
    }
    if (!atWar) for (const a of this.allies(c)) {
      if (!this.enemies(a).length) continue;
      const already = this.tokens.some(t => t.nat === c && t.side === a);
      if (!already && rand() < 0.35) this.sendSupport(c, a, 0.18 + rand() * 0.12);
      else if (rand() < 0.25) this.sendMoney(c, a, C.money * 0.15);
    }
  }
  checkWars(d) {
    for (const w of [...this.wars.values()]) {
      const { a, b } = w, age = d - w.start, la = this.warLoss(w, a), lb = this.warLoss(w, b);
      if (a === this.player || b === this.player) {
        const ai = a === this.player ? b : a, lai = ai === a ? la : lb;
        if (age > 60 && lai > 0.25 && d - w.offered > 120) {
          w.offered = d;
          this.onOffer({ from: ai, accept: () => this.makePeace(this.player, ai), decline: () => {} });
        }
        continue;
      }
      if ((age > 90 && (la > 0.3 || lb > 0.3)) || (age > 200 && d - w.last > 120) || age > 720) this.makePeace(a, b);
    }
    const mine = this.C[this.player];
    if (mine.alive && !this.won && mine.count >= this.W.provs.length * 0.5) { this.won = true; this.onEnd('victory'); }
  }
}

export function fmtMen(k) { // k = thousands of soldiers
  if (k >= 10) { const m = k / 10; return (m >= 100 ? Math.round(m) : Math.round(m * 10) / 10) + '만 명'; }
  return Math.max(0, Math.round(k * 1000)).toLocaleString('ko-KR') + '명';
}
export function fmtMoney(b) { // billions of dollars
  if (b >= 1000) return '$' + (b / 1000).toFixed(2) + 'T';
  if (b >= 10) return '$' + b.toFixed(0) + 'B';
  return '$' + b.toFixed(1) + 'B';
}
