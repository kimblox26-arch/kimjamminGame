// DUSKLINE — 메인: 렌더러 · 품질/해상도 자동 조절 · 웨이브 · HUD · 게임 흐름
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { World, SUN_DIR } from './world.js';
import { Input, Player } from './player.js';
import { Weapon, MAG, MAX_RES, DMG } from './weapon.js';
import { Enemies } from './enemies.js';
import { FX, Sfx } from './fx.js';

const $ = id => document.getElementById(id);
const store = {
  get(k, d) { try { const v = localStorage.getItem('duskline.' + k); return v === null ? d : JSON.parse(v); } catch { return d; } },
  set(k, v) { try { localStorage.setItem('duskline.' + k, JSON.stringify(v)); } catch { /* 저장 불가 */ } },
};
const MOBILE = /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent) || (navigator.maxTouchPoints > 1 && matchMedia('(pointer: coarse)').matches);
// 프리셋: 해상도 배율(최대/최소), 그림자, 블룸, 점광원, 텍스처 크기, 파티클 양
const PRESETS = {
  low: { prMax: 0.85, prMin: 0.55, shadow: 0, soft: false, bloom: false, lights: false, tex: 256, aniso: 1, particles: 0.5, shadowEvery: 1 },
  medium: { prMax: 1.25, prMin: 0.7, shadow: 1024, soft: false, bloom: false, lights: true, tex: 512, aniso: 4, particles: 0.8, shadowEvery: 2 },
  high: { prMax: 2, prMin: 0.8, shadow: 2048, soft: true, bloom: true, lights: true, tex: 1024, aniso: 8, particles: 1, shadowEvery: 1 },
};
const qSel = store.get('q', 'auto');
const qName = PRESETS[qSel] ? qSel : MOBILE ? 'medium' : 'high';
const P = PRESETS[qName];

/* ───────── 렌더러 ───────── */
const canvas = $('gl');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: qName === 'medium', powerPreference: 'high-performance', stencil: false });
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.05;
renderer.shadowMap.enabled = P.shadow > 0; renderer.shadowMap.autoUpdate = false;
renderer.shadowMap.type = P.soft ? THREE.PCFSoftShadowMap : THREE.PCFShadowMap;
renderer.autoClear = false;
P.aniso = Math.min(P.aniso, renderer.capabilities.getMaxAnisotropy());

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(76, 1, 0.05, 600);
const vmScene = new THREE.Scene(), vmCam = new THREE.PerspectiveCamera(58, 1, 0.01, 5);
const vmSun = new THREE.DirectionalLight(0xffc49a, 1.8); vmScene.add(vmSun);
let world, input, player, weapon, enemies, fx, composer, vmPass;
const sfx = new Sfx();

let pr = Math.min(devicePixelRatio || 1, P.prMax);
function resize() {
  const w = innerWidth, h = innerHeight;
  renderer.setPixelRatio(pr); renderer.setSize(w, h, false);
  camera.aspect = vmCam.aspect = w / h; camera.updateProjectionMatrix(); vmCam.updateProjectionMatrix();
  if (composer) { composer.setPixelRatio(pr); composer.setSize(w, h); }
}

/* ───────── 상태 ───────── */
const G = { state: 'loading', wave: 0, score: 0, kills: 0, toSpawn: [], spawnT: 0, inter: 0, time: 0, frame: 0, aimF: false };
const pickups = [];
let pickGeo, pickMat;

function init() {
  const label = $('loadLabel');
  label.textContent = '지형·텍스처 생성 중';
  world = new World(scene, P, renderer);
  vmScene.environment = world.env;
  fx = new FX(scene, P); fx.onTink = p => sfx.tink(p);
  input = new Input(canvas, $('touch'));
  player = new Player();
  weapon = new Weapon(vmScene, sfx);
  enemies = new Enemies(scene, world, fx, sfx);
  enemies.onKill = onKill; enemies.onHitPlayer = hurt; enemies.onExplode = onExplode;
  input.onUnlock = () => { if (G.state === 'play' && !input.touch) pause(); };
  pickGeo = new THREE.BoxGeometry(0.42, 0.24, 0.3);
  pickMat = new THREE.MeshStandardMaterial({ color: 0x3d4a2c, metalness: 0.4, roughness: 0.5, emissive: 0x4cff7a, emissiveIntensity: 0.35 });

  if (P.bloom) {
    const rt = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: 4 });
    composer = new EffectComposer(renderer, rt);
    composer.addPass(new RenderPass(scene, camera));
    vmPass = new RenderPass(vmScene, vmCam); vmPass.clear = false; vmPass.clearDepth = true; composer.addPass(vmPass);
    composer.addPass(new UnrealBloomPass(new THREE.Vector2(256, 256), 0.5, 0.45, 1.5));
    composer.addPass(new OutputPass());
  }
  resize(); addEventListener('resize', resize);

  // 셰이더 미리 컴파일 (첫 적 등장 시 끊김 방지)
  label.textContent = '셰이더 준비 중';
  for (const t of ['drone', 'crawler', 'heavy']) enemies.spawn(t, 1);
  enemies.bolts[0].m.visible = true; fx.tr[0].m.visible = true; weapon.flash.visible = true;
  const pk = new THREE.Mesh(pickGeo, pickMat); scene.add(pk);
  renderer.compile(scene, camera); renderer.compile(vmScene, vmCam);
  scene.remove(pk); enemies.reset(); fx.reset(); weapon.reset(); fx.add.clear(); fx.smk.clear();

  setupUI();
  $('loading').classList.add('hidden');
  showScreen('menu'); G.state = 'menu';
  requestAnimationFrame(loop);
}

/* ───────── 게임 흐름 ───────── */
function startGame() {
  sfx.init();
  enemies.reset(); fx.reset(); weapon.reset(); player.reset(); input.clear();
  for (const p of pickups) scene.remove(p.m); pickups.length = 0;
  Object.assign(G, { wave: 0, score: 0, kills: 0, toSpawn: [], spawnT: 0, inter: 2.5 });
  showScreen(null); G.state = 'play'; lastT = performance.now();
  banner('DUSKLINE', '드론 부대가 접근 중 — 방어 준비');
  enterControl();
}
function enterControl() {
  if (input.touch) {
    const el = document.documentElement;
    try { el.requestFullscreen?.({ navigationUI: 'hide' })?.then(() => screen.orientation?.lock?.('landscape')).catch(() => {}); } catch { /* 미지원 */ }
  } else canvas.requestPointerLock?.();
}
function pause() {
  if (G.state !== 'play') return;
  G.state = 'pause'; input.clear(); showScreen('pause');
  if (document.pointerLockElement) document.exitPointerLock();
}
function resume() { showScreen(null); G.state = 'play'; lastT = performance.now(); sfx.init(); enterControl(); }
function gameOver() {
  G.state = 'over'; input.clear();
  if (document.pointerLockElement) document.exitPointerLock();
  const best = Math.max(store.get('best', 0), G.score); store.set('best', best);
  const acc = weapon.shots ? Math.round(weapon.hits / weapon.shots * 100) : 0;
  $('overStats').innerHTML = [['도달 웨이브', G.wave], ['처치', G.kills], ['명중률', acc + '%'], ['점수', G.score.toLocaleString()], ['최고 점수', best.toLocaleString()]]
    .map(([k, v]) => `<div><span>${k}</span><b>${v}</b></div>`).join('');
  showScreen('over');
}
function startWave(n) {
  G.wave = n;
  const list = [];
  const drones = 2 + Math.floor(n * 1.3), crawlers = n >= 2 ? Math.floor(n * 1.2) : 0, heavies = n >= 4 ? Math.floor((n - 2) / 2) : 0;
  for (let i = 0; i < drones; i++) list.push('drone');
  for (let i = 0; i < crawlers; i++) list.push('crawler');
  for (let i = 0; i < heavies; i++) list.push('heavy');
  for (let i = list.length - 1; i > 0; i--) { const j = Math.random() * (i + 1) | 0; [list[i], list[j]] = [list[j], list[i]]; }
  G.toSpawn = list; G.spawnT = 1;
  banner(`WAVE ${n}`, heavies ? `적 ${list.length}기 · 중장갑 드론 확인` : `적 ${list.length}기 접근 중`);
  sfx.wave();
}
function waves(dt) {
  if (G.inter > 0) { if ((G.inter -= dt) <= 0) startWave(G.wave + 1); return; }
  if (G.toSpawn.length) {
    if ((G.spawnT -= dt) <= 0 && enemies.list.length < (MOBILE ? 9 : 12)) {
      enemies.spawn(G.toSpawn.pop(), G.wave);
      G.spawnT = Math.max(0.5, 2 - G.wave * 0.1) * (0.6 + Math.random() * 0.8);
    }
  } else if (!enemies.list.length) {
    const bonus = 250 * G.wave; G.score += bonus; G.inter = 6;
    weapon.reserve = Math.min(MAX_RES, weapon.reserve + 60);
    banner('WAVE CLEAR', `보너스 +${bonus} · 탄약 보급 +60`); sfx.pickup();
  }
}
function onKill(e, crit) {
  const pts = e.T.score + (crit ? 50 : 0);
  G.score += pts; G.kills++;
  feed(`+${pts} ${e.type === 'heavy' ? '중장갑 드론' : e.type === 'crawler' ? '크롤러' : '드론'}${crit ? ' · 약점' : ''}`);
  sfx.kill();
}
function onExplode(e) {
  const d = e.pos.distanceTo(player.pos);
  player.shake = Math.min(1.5, player.shake + Math.max(0, 1 - d / 25) * (e.type === 'heavy' ? 1.2 : 0.6));
  if (e.type === 'heavy' && d < 3.5) hurt(15, e.pos);
  if (Math.random() < (e.type === 'heavy' ? 1 : 0.35)) {
    const m = new THREE.Mesh(pickGeo, pickMat); m.castShadow = true;
    const y = world.groundAt(e.pos.x, e.pos.z, 0.2, e.pos.y + 0.5);
    m.position.set(e.pos.x, y + 0.3, e.pos.z); scene.add(m);
    pickups.push({ m, y: y + 0.3, life: 25 });
  }
}
function hurt(n, from) {
  if (G.state !== 'play') return;
  player.hurt(n); sfx.hurt();
  dmgFlash = 1;
  if (from) {
    const dx = from.x - player.pos.x, dz = from.z - player.pos.z, fx_ = -Math.sin(player.yaw), fz = -Math.cos(player.yaw);
    const ang = Math.atan2(fx_ * dz - fz * dx, fx_ * dx + fz * dz);
    const el = dirEls[dirI++ % dirEls.length];
    el.style.transform = `rotate(${ang}rad)`; el.classList.remove('on'); void el.offsetWidth; el.classList.add('on');
  }
  if (player.hp <= 0) { player.hp = 0; gameOver(); }
}

/* ───────── 사격 처리 ───────── */
const MZ = new THREE.Vector3(), END = new THREE.Vector3(), FWD = new THREE.Vector3();
function handleShots(shots) {
  const o = camera.position, e = camera.matrixWorld.elements;
  weapon.muzzleWorld(camera, MZ); fx.muzzle(MZ);
  fx.casing(new THREE.Vector3(o.x + e[0] * 0.14 - e[4] * 0.1 - e[8] * 0.25, o.y + e[1] * 0.14 - e[5] * 0.1 - e[9] * 0.25, o.z + e[2] * 0.14 - e[6] * 0.1 - e[10] * 0.25),
    new THREE.Vector3(e[0] * 2.4 + e[4] * 1.6 + (Math.random() - 0.5), e[1] * 2.4 + e[5] * 1.6 + 0.5, e[2] * 2.4 + e[6] * 1.6 + (Math.random() - 0.5)), player.pos.y);
  for (const d of shots) {
    const hw = world.raycast(o, d, 250, true), he = enemies.raycast(o, d, hw ? hw.t : 250);
    if (he) {
      END.copy(o).addScaledVector(d, he.t);
      const killed = enemies.damage(he.e, DMG * (he.crit ? 2 : 1), he.crit, d);
      fx.impactEnemy(END, he.crit); sfx.hit(he.crit); weapon.hits++;
      hitmark(he.crit, killed);
    } else if (hw) { END.copy(o).addScaledVector(d, hw.t); fx.impactWorld(END, hw.n); }
    else END.copy(o).addScaledVector(d, 150);
    fx.tracer(MZ, END);
  }
}

/* ───────── 루프 ───────── */
let lastT = performance.now(), fpsN = 0, fpsT = 0, goodSec = 0, dmgFlash = 0;
function loop(now) {
  requestAnimationFrame(loop);
  const dt = Math.min(0.05, (now - lastT) / 1000); lastT = now;
  if (G.state === 'pause') return;
  G.time += dt;
  if (G.state === 'play') step(dt);
  else idle(dt);
  fx.update(dt, camera, renderer.domElement.height);
  render();
  perf(dt);
}
function step(dt) {
  input.lookMul = (weapon.adsT > 0.5 ? 0.55 : 1) * (G.aimF ? 0.6 : 1);
  player.update(dt, input, world, sfx, input.ads && weapon.reloadT < 0);
  player.applyCamera(camera, weapon.adsT);
  const fov = 76 - weapon.adsT * 20, vf = 58 - weapon.adsT * 12;
  if (Math.abs(camera.fov - fov) > 0.01) { camera.fov = fov; vmCam.fov = vf; camera.updateProjectionMatrix(); vmCam.updateProjectionMatrix(); }
  camera.updateMatrixWorld();
  const shots = weapon.update(dt, input, player, camera, G.time);
  if (shots.length) handleShots(shots);
  enemies.update(dt, player, G.time, G.wave);
  if (G.state !== 'play') return;
  waves(dt);
  for (let i = pickups.length - 1; i >= 0; i--) {
    const p = pickups[i]; p.life -= dt;
    p.m.rotation.y += dt * 1.6; p.m.position.y = p.y + Math.sin(G.time * 3 + i) * 0.06;
    p.m.visible = p.life > 5 || Math.sin(G.time * 18) > 0;
    const dx = p.m.position.x - player.pos.x, dz = p.m.position.z - player.pos.z;
    const take = dx * dx + dz * dz < 1.7 && Math.abs(p.y - player.pos.y) < 1.6 && weapon.reserve < MAX_RES;
    if (take) { weapon.reserve = Math.min(MAX_RES, weapon.reserve + 45); sfx.pickup(); feed('+45 탄약'); }
    if (take || p.life <= 0) { scene.remove(p.m); pickups.splice(i, 1); }
  }
  sfx.listen(camera.position, player.yaw); sfx.hum(enemies.nearDrone);
  if (input.touch) { FWD.set(-camera.matrixWorld.elements[8], -camera.matrixWorld.elements[9], -camera.matrixWorld.elements[10]); G.aimF = !!enemies.raycast(camera.position, FWD, 60); }
  hud(dt);
}
function idle(dt) {
  const t = G.time * 0.05;
  camera.position.set(Math.cos(t) * 17, 6.5 + Math.sin(t * 2) * 0.8, Math.sin(t) * 17);
  camera.fov = 70; camera.updateProjectionMatrix();
  camera.lookAt(0, 2.5, 0); camera.updateMatrixWorld();
  if (G.state === 'over') enemies.update(dt, player, G.time, G.wave);
}
function render() {
  world.sky.position.copy(camera.position);
  G.frame++;
  if (P.shadow && G.frame % P.shadowEvery === 0) {
    const e = camera.matrixWorld.elements, l = Math.hypot(e[8], e[10]) || 1;
    world.followSun(new THREE.Vector3(camera.position.x - e[8] / l * world.shadowR * 0.45, 0, camera.position.z - e[10] / l * world.shadowR * 0.45));
    renderer.shadowMap.needsUpdate = true;
  }
  vmSun.position.copy(SUN_DIR).applyQuaternion(camera.quaternion.clone().invert());
  const vm = G.state === 'play';
  if (composer) { vmPass.enabled = vm; composer.render(); }
  else {
    renderer.setRenderTarget(null); renderer.clear(); renderer.render(scene, camera);
    if (vm) { renderer.clearDepth(); renderer.render(vmScene, vmCam); }
  }
}
// 동적 해상도: 프레임이 떨어지면 내부 해상도를 낮추고, 여유가 생기면 다시 올림
function perf(dt) {
  fpsN++; fpsT += dt;
  if (fpsT < 1) return;
  const fps = fpsN / fpsT; fpsN = 0; fpsT = 0;
  const top = Math.min(devicePixelRatio || 1, P.prMax);
  if (fps < 50 && pr > P.prMin) { pr = Math.max(P.prMin, pr - 0.1); goodSec = 0; resize(); }
  else if (fps > 57) { if (++goodSec >= 3 && pr < top) { pr = Math.min(top, pr + 0.05); goodSec = 0; resize(); } }
  else goodSec = 0;
  if (store.get('fps', false)) $('fps').textContent = `${Math.round(fps)} FPS · ${Math.round(pr * 100)}% · ${qName}`;
}

/* ───────── HUD ───────── */
const cache = {};
const setT = (id, v) => { if (cache[id] !== v) { cache[id] = v; $(id).textContent = v; } };
const dirEls = [], hitEl = () => $('hitmark');
let dirI = 0;
function hud(dt) {
  setT('mag', String(weapon.mag)); setT('res', '/ ' + weapon.reserve);
  setT('wave', G.wave ? `WAVE ${G.wave}` : 'READY'); setT('score', G.score.toLocaleString());
  setT('left', `남은 적 ${G.toSpawn.length + enemies.list.filter(e => !e.dying).length}`);
  const hp = Math.ceil(player.hp); setT('hpnum', String(hp));
  if (cache.hpw !== hp) { cache.hpw = hp; $('hpfill').style.width = hp + '%'; $('hp').classList.toggle('low', hp < 35); }
  $('mag').classList.toggle('low', weapon.mag <= 7);
  setT('reloadtxt', weapon.reloadT >= 0 ? '재장전 중…' : weapon.mag === 0 && weapon.reserve === 0 ? '탄약 없음' : weapon.mag <= 7 ? (input.touch ? '재장전 필요' : 'R — 재장전') : '');
  const gap = Math.max(4, weapon.spread(player) * innerHeight / 2 / Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2));
  const cr = $('cross'); cr.style.setProperty('--g', gap.toFixed(1) + 'px');
  cr.style.opacity = weapon.adsT > 0.4 || player.sprinting ? 0 : 1;
  cr.classList.toggle('aim', G.aimF);
  dmgFlash = Math.max(0, dmgFlash - dt * 2.5);
  $('dmg').style.opacity = Math.min(1, (1 - player.hp / 100) * 0.75 + dmgFlash * 0.5).toFixed(3);
}
function hitmark(crit, kill) {
  const el = hitEl(); el.className = ''; void el.offsetWidth;
  el.className = 'on' + (crit ? ' crit' : '') + (kill ? ' kill' : '');
}
function feed(text) {
  const f = $('feed'), d = document.createElement('div'); d.textContent = text; f.prepend(d);
  while (f.children.length > 4) f.lastChild.remove();
  setTimeout(() => d.remove(), 1800);
}
function banner(a, b) {
  const el = $('banner'); el.innerHTML = `<b>${a}</b><span>${b}</span>`;
  el.classList.remove('on'); void el.offsetWidth; el.classList.add('on');
}
function showScreen(id) {
  for (const s of ['menu', 'pause', 'over']) $(s).classList.toggle('hidden', s !== id);
  $('hud').classList.toggle('hidden', !(id === null || id === 'pause'));
}

function setupUI() {
  for (let i = 0; i < 4; i++) { const d = document.createElement('div'); d.className = 'dir'; d.innerHTML = '<i></i>'; $('dirs').append(d); dirEls.push(d); }
  const q = $('optQ'); q.value = PRESETS[qSel] ? qSel : 'auto';
  $('qNow').textContent = `현재: ${{ low: '낮음', medium: '중간', high: '높음' }[qName]}${qSel === 'auto' ? ' (자동)' : ''}`;
  q.onchange = () => { store.set('q', q.value); location.reload(); };
  const s = $('optSens'); s.value = store.get('sens', 1); input.sens = +s.value;
  const sv = () => { $('sensV').textContent = (+s.value).toFixed(2); };
  sv(); s.oninput = () => { input.sens = +s.value; store.set('sens', +s.value); sv(); };
  const f = $('optFps'); f.checked = store.get('fps', false);
  f.onchange = () => { store.set('fps', f.checked); $('fps').textContent = ''; };
  $('best').textContent = store.get('best', 0).toLocaleString();
  $('help').innerHTML = input.touch
    ? '왼쪽 엄지: 이동 (끝까지 밀면 달리기) · 오른쪽 드래그: 시점<br>사격 버튼을 누른 채 끌면 조준도 같이 됩니다'
    : 'WASD 이동 · Shift 달리기 · Space 점프 · 마우스 시점<br>좌클릭 사격 · 우클릭 조준 · R 재장전 · Esc 일시정지';
  $('btnStart').onclick = startGame;
  $('btnResume').onclick = resume;
  $('btnQuit').onclick = () => { G.state = 'menu'; enemies.reset(); showScreen('menu'); $('best').textContent = store.get('best', 0).toLocaleString(); };
  $('btnAgain').onclick = startGame;
  $('btnMenu').onclick = () => { G.state = 'menu'; enemies.reset(); showScreen('menu'); $('best').textContent = store.get('best', 0).toLocaleString(); };
  $('btnPause').addEventListener('pointerdown', e => { e.stopPropagation(); pause(); });
  canvas.addEventListener('click', () => { if (G.state === 'play' && !input.touch && !input.locked) canvas.requestPointerLock?.(); });
  document.addEventListener('visibilitychange', () => { if (document.hidden) pause(); });
}

setTimeout(() => {
  try { init(); }
  catch (err) { console.error(err); $('loadLabel').textContent = '시작 실패: ' + err.message; }
}, 30);
