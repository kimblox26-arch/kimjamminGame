// 똥싸기 시뮬레이터 — 게임 본체 (렌더링 · 상태 · 시퀀스)
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { QUALITY, BOUNDS, UPGRADES, POOP_TYPES, TOILET, SHOP, DOG, upgradeCost } from './config.js';
import { state, settings, load, save, saveSettings, resetSave, hasSave } from './save.js';
import { sound } from './audio.js';
import { makeEnvironment } from './textures.js';
import { buildWorld } from './world.js';
import { Player } from './player.js';
import { Dog } from './dog.js';
import { FX } from './fx.js';
import { Input } from './input.js';
import { UI } from './ui.js';
import { Tweens, ease } from './tween.js';
import { makePoopMesh, rollPoop, zoneOf, poopValue, poopThumb, visualScale } from './poop.js';

const V3 = THREE.Vector3;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const d2 = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const angLerp = (a, b, k) => a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) * k;
const frame = () => new Promise(r => requestAnimationFrame(() => setTimeout(r, 0)));
const isTouch = matchMedia('(pointer:coarse)').matches;

// ---------- 렌더러 ----------
const canvas = document.getElementById('gl');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.0;
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
const scene = new THREE.Scene(); scene.background = new THREE.Color(0x0b0f14);
const camera = new THREE.PerspectiveCamera(55, innerWidth / innerHeight, 0.05, 60);
let composer, bloom, useBloom = false;

const tw = new Tweens();
const input = new Input(document.getElementById('joystick'));
let world, player, dog, fx;
let mode = 'loading', paused = false, camMode = 'menu';
let toiletArmed = true, shopArmed = true, bubbleT = 0, lockCool = 0, fxT = 0, shake = 0, menuT = 0;
let autoWalk = null, bowlMesh = null, holding = null, acts = [];
const vel = new V3(), camPos = new V3(0, 2.5, 6), camLook = new V3(0, 1, 0);
const luckPct = () => (state.up.luck || 0) * UPGRADES[0].per;
const speedK = () => Math.max(0.25, 1 - (state.up.speed || 0) * UPGRADES[1].per / 100);

// ---------- 품질 ----------
const qName = () => settings.quality === 'auto' ? (isTouch ? 'medium' : 'high') : settings.quality;
function applySettings() {
  const Q = QUALITY[qName()];
  renderer.setPixelRatio(Math.min(devicePixelRatio, Q.pr));
  if (renderer.shadowMap.enabled !== Q.shadows) {
    renderer.shadowMap.enabled = Q.shadows;
    scene.traverse(o => o.material && [].concat(o.material).forEach(m => { m.needsUpdate = true; }));
  }
  for (const l of world?.shadowLights || []) if (l.shadow.mapSize.x !== Q.shadowSize) { l.shadow.mapSize.set(Q.shadowSize, Q.shadowSize); l.shadow.map?.dispose(); l.shadow.map = null; }
  useBloom = Q.bloom; world?.mirror.setRes(Q.mirror);
  sound.setVolumes(settings.sfx, settings.music);
  ui.joystick(settings.joystick);
  saveSettings(); resize();
}
function resize() {
  const w = innerWidth, h = innerHeight;
  camera.aspect = w / h; camera.fov = w / h < 1 ? 68 : 55; camera.updateProjectionMatrix();
  renderer.setSize(w, h);
  if (composer) { composer.setPixelRatio(renderer.getPixelRatio()); composer.setSize(w, h); }
}
addEventListener('resize', resize);

// ---------- UI 콜백 ----------
const ui = new UI({
  menu: act => {
    if (act === 'play') startGame();
    else if (act === 'new') hasSave() ? ui.confirm('새로 시작', '저장된 똥, 코인, 업그레이드가 <b>모두 사라집니다</b>. 정말 새로 시작할까요?', () => { resetSave(); clearBowl(); ui.renderHotbar(); startGame(); }) : startGame();
    else if (act === 'howto') ui.howto();
    else if (act === 'settings') ui.settings(applySettings);
    else if (act === 'credits') ui.modal('제작진', `<p><b>똥싸기 시뮬레이터</b> v1.0</p><p>기획 · 디자인: kimjammin<br>개발: Claude Code<br>엔진: three.js (WebGL)<br>사운드: 100% WebAudio 실시간 합성<br>3D 모델: 전부 코드로 생성</p><p style="color:#8b9bb0">특별 출연: 똥개 🐕</p>`);
  },
  pause: () => { if (mode === 'menu' || mode === 'loading' || ui.overlays.includes('pause')) return; paused = true; ui.open('pause'); },
  resume: () => { paused = false; },
  pauseAct: act => {
    if (act === 'resume') ui.close('pause');
    else if (act === 'settings') ui.settings(applySettings);
    else if (act === 'howto') ui.howto();
    else if (act === 'menu') { ui.close('pause'); backToMenu(); }
  },
  shopClosed: () => { if (mode === 'shop') { mode = 'free'; camMode = 'follow'; } },
  sellOne: id => {
    const i = state.inv.findIndex(p => p.id === id); if (i < 0) return;
    const p = state.inv.splice(i, 1)[0], v = poopValue(p);
    earn(v, 1); ui.toast(`${POOP_TYPES[p.type].name} 판매! +💰${v.toLocaleString()}`, 'good');
  },
  sellAll: () => {
    if (!state.inv.length) { sound.ui('error'); ui.toast('팔 똥이 없어요! 변기에서 싸 오세요 💩', 'bad'); dog.bark(); sound.bark(1); return; }
    const n = state.inv.length, v = state.inv.reduce((s, p) => s + poopValue(p), 0);
    state.inv = []; earn(v, n); ui.toast(`똥 ${n}개 전부 판매! +💰${v.toLocaleString()}`, 'good');
  },
  buyUpgrade: id => {
    const u = UPGRADES.find(x => x.id === id), lv = state.up[id] || 0;
    if (lv >= u.max) return;
    const cost = upgradeCost(u, lv);
    if (state.coins < cost) { sound.ui('error'); ui.toast(`똥코인이 ${(cost - state.coins).toLocaleString()} 부족해요!`, 'bad'); return; }
    const from = state.coins; state.coins -= cost; state.up[id] = lv + 1; save();
    sound.ui('upgrade'); ui.animateCoins(from, state.coins); ui.renderUpgrades(id);
    ui.toast(`${u.name} Lv.${lv + 1}  (+${(lv + 1) * u.per}${u.unit})`, 'good');
  },
});

function earn(v, n) {
  const from = state.coins; state.coins += v; state.stats.earned += v; state.stats.sold += n; save();
  sound.ui('coin'); ui.coinBurst(Math.min(14, 4 + n * 2)); ui.animateCoins(from, state.coins);
  ui.renderHotbar(); ui.updateShop();
  dog.bark(); setTimeout(() => sound.bark(1), 180); ui.bubble('멍! 고마워!'); bubbleT = 1.4;
}

// ---------- 시작 ----------
async function boot() {
  load();
  ui.loading(0.08, '타일 닦는 중...'); await frame();
  scene.environment = makeEnvironment(renderer);
  ui.loading(0.25, '변기 설치 중...'); await frame();
  world = buildWorld(scene, renderer, QUALITY[qName()]);
  world.colliders.push({ x0: DOG.x - 0.22, z0: DOG.z - 0.32, x1: DOG.x + 0.22, z1: DOG.z + 0.32 });
  ui.loading(0.55, '똥개 깨우는 중...'); await frame();
  player = new Player(); scene.add(player.root);
  player.onStep = a => sound.step(0.5 + a * 0.5);
  dog = new Dog(); dog.root.position.copy(world.dogPos); dog.root.rotation.y = -0.5; scene.add(dog.root);
  fx = new FX(scene);
  composer = new EffectComposer(renderer);
  composer.addPass(new RenderPass(scene, camera));
  bloom = new UnrealBloomPass(new THREE.Vector2(innerWidth, innerHeight), 0.32, 0.55, 0.9); composer.addPass(bloom);
  composer.addPass(new OutputPass());
  applySettings();
  ui.loading(0.75, '똥 굽는 중...'); await frame();
  ui.setMenuArt(poopThumb('gold', 7), poopThumb('rainbow', 3));
  if (state.bowl) spawnBowl(state.bowl, false);
  ui.renderHotbar();
  document.querySelector('[data-act=play] span').textContent = hasSave() ? '이어하기' : '게임 시작';
  placeMenu();
  renderer.compile(scene, camera);
  ui.loading(1, '준비 완료!'); await new Promise(r => setTimeout(r, 350));
  ui.loadingDone(); ui.show('#menu'); mode = 'menu';
  const unlock = () => { sound.init(); sound.setVolumes(settings.sfx, settings.music); if (mode === 'menu') sound.startMusic(1); removeEventListener('pointerdown', unlock); removeEventListener('keydown', unlock); };
  addEventListener('pointerdown', unlock); addEventListener('keydown', unlock);
}

function placeMenu() {
  player.root.position.set(-2.4, 0, -1.4); player.root.rotation.y = 0.35; player.setMode('stand'); player.speed = 0;
}

async function startGame() {
  sound.init(); sound.ui('start');
  await ui.fade(true);
  ui.show('#menu', false); ui.show('#hud');
  player.root.position.set(-1.8, 0, 1.8); player.root.rotation.y = Math.PI; player.setMode('stand');
  vel.set(0, 0, 0); camMode = 'follow'; snapCamera();
  mode = 'free'; paused = false; toiletArmed = true; shopArmed = true;
  ui.renderHotbar(); ui.joystick(settings.joystick);
  sound.ambience(true); sound.startMusic(0.3);
  await ui.fade(false);
  ui.toast(state.stats.poops ? '다시 오셨군요! 🚽' : '변기(오른쪽 안쪽)로 가서 똥을 싸 보세요! 🚽');
}
async function backToMenu() {
  await ui.fade(true);
  [...ui.overlays].forEach(o => ui.close(o)); ui.hideTiming(); ui.bubble(null);
  if (mode === 'busy' || mode === 'aim') { tw.list.length = 0; autoWalk = null; if (holding) { holding = null; } }
  ui.show('#hud', false); ui.show('#menu'); mode = 'menu'; camMode = 'menu'; paused = false;
  document.querySelector('[data-act=play] span').textContent = hasSave() ? '이어하기' : '게임 시작';
  sound.ambience(false); sound.startMusic(1); placeMenu();
  await ui.fade(false);
}

// ---------- 변기 속 똥 ----------
function spawnBowl(data, drop = true) {
  clearBowl(true);
  const m = makePoopMesh(data.type, data.seed), s = visualScale(data.size);
  m.scale.setScalar(s); m.rotation.y = Math.random() * 6.28;
  const b = world.toilet.bowl;
  m.position.set(b.x, drop ? 0.42 : b.y - 0.015, b.z); scene.add(m); bowlMesh = m;
  if (drop) tw.tween(0.32, k => { m.position.y = 0.42 + (b.y - 0.015 - 0.42) * k; m.scale.set(s * (1 - 0.15 * (1 - k)), s * (1 + 0.25 * (1 - k)), s * (1 - 0.15 * (1 - k))); }, ease.in);
}
function clearBowl(keepState) { if (bowlMesh) { scene.remove(bowlMesh); bowlMesh = null; } if (!keepState) delete state.bowl; }

// ---------- 이동 시퀀스 도우미 ----------
const walkTo = (target, speed = 1.7) => new Promise(res => { autoWalk = { target: target.clone(), speed, res }; });
function turnTo(angle, dur = 0.35) { const a0 = player.root.rotation.y; const da = Math.atan2(Math.sin(angle - a0), Math.cos(angle - a0)); return tw.tween(dur, k => { player.root.rotation.y = a0 + da * k; }); }

// ---------- 변기에 앉기 → 타이밍 → 똥 ----------
async function sitSequence() {
  if (mode !== 'free') return;
  mode = 'busy'; ui.setActions([]); ui.objective(''); vel.set(0, 0, 0);
  const T = world.toilet;
  await walkTo(T.front);
  await turnTo(0, 0.3);
  camMode = 'toilet';
  player.sitY = -0.415; player.setMode('sit'); sound.rustle(0.5);
  const from = player.root.position.clone();
  await tw.tween(0.7, k => player.root.position.lerpVectors(from, T.seat, k));
  sound.seat();
  await tw.wait(0.8 * speedK());
  mode = 'aim';
  ui.showTiming(onAimStop);
}
async function onAimStop(pos) {
  if (mode !== 'aim') return;
  mode = 'busy';
  const zone = zoneOf(pos); ui.timingResult(zone);
  const data = rollPoop(pos, luckPct(), state.nextId++);
  await tw.wait(0.7); ui.hideTiming();
  const D = 2.6 * speedK(), sz = (data.size - 0.03) / 0.37;
  player.setMode('strain'); shake = 0.012;
  sound.grunt(D * 0.42, 0.75);
  await tw.wait(D * 0.5);
  sound.grunt(D * 0.45, 1.1); shake = 0.02;
  await tw.wait(D * 0.38);
  if (Math.random() < 0.75 || zone.id === 'black') sound.fart(0.35 + Math.random() * 0.6, 0.6 + Math.random() * 0.4);
  await tw.wait(0.3);
  sound.squish(0.45 + sz * 0.9, sz);
  await tw.wait(0.35 + sz * 0.4);
  spawnBowl(data, true);
  await tw.wait(0.3);
  sound.plop(data.size); fx.splash(world.toilet.bowl, 18 + (sz * 20) | 0, 0.8 + sz * 0.6); shake = 0;
  const T = POOP_TYPES[data.type];
  if (T.rank >= 2) fx.burst(world.toilet.bowl.clone().add(new V3(0, 0.2, 0)), new THREE.Color(T.ui), 26 + T.rank * 8);
  player.setMode('relief'); sound.sigh();
  state.stats.poops++; state.bowl = data; save(); ui.refresh();
  ui.showResult(data);
  await tw.wait(1.4);
  player.setMode('stand'); sound.rustle(0.4);
  const from = player.root.position.clone(), to = world.toilet.front.clone().add(new V3(0, 0, 0.2));
  await tw.tween(0.65, k => player.root.position.lerpVectors(from, to, k));
  camMode = 'follow';
  if (T.rank >= 3) { player.setMode('cheer'); await tw.wait(1.3); player.setMode('stand'); }
  toiletArmed = false; mode = 'free';
}

// ---------- 똥꺼내기 ----------
async function pullSequence() {
  if (mode !== 'free' || !state.bowl || !bowlMesh) return;
  mode = 'busy'; ui.setActions([]); vel.set(0, 0, 0);
  const T = world.toilet;
  await walkTo(T.front);
  await turnTo(Math.PI, 0.35);
  camMode = 'pull';
  player.setMode('pull'); sound.rustle(0.3);
  await tw.wait(0.6);
  sound.squelch(); fx.splash(T.bowl, 10, 0.5);
  const m = bowlMesh, start = m.position.clone(), hand = new V3();
  await tw.tween(0.4, k => { player.handWorld(hand); m.position.lerpVectors(start, hand.add(new V3(0, -0.05, 0)), k); });
  holding = m;
  player.setMode('stand');
  await tw.wait(0.6);
  const data = state.bowl;
  const sp = m.position.clone().project(camera);
  const sx = (sp.x * 0.5 + 0.5) * innerWidth, sy = (-sp.y * 0.5 + 0.5) * innerHeight;
  holding = null; clearBowl(); bowlMesh = null;
  sound.flush();
  ui.flyToInventory(poopThumb(data.type, data.seed), sx, sy).then(() => {
    state.inv.push(data); save(); ui.renderHotbar(); sound.ui('pop');
    ui.toast(`${POOP_TYPES[data.type].name} 획득! (${data.size.toFixed(2)} m · ${data.weight.toFixed(2)} kg)`, 'good');
  });
  await tw.wait(0.3);
  camMode = 'follow'; toiletArmed = false; mode = 'free';
}

// ---------- 상점 ----------
async function openShop() {
  if (mode !== 'free') return;
  mode = 'shop'; shopArmed = false; vel.set(0, 0, 0); player.speed = 0; ui.setActions([]);
  const p = player.root.position;
  const ang = Math.atan2(world.dogPos.x - p.x, world.dogPos.z - p.z);
  turnTo(ang, 0.3);
  dog.bark(); sound.bark(2); ui.bubble('멍멍!'); bubbleT = 1.6;
  camMode = 'shop';
  await tw.wait(0.5);
  if (mode === 'shop') ui.openShop();
}

// ---------- 자유 이동 ----------
function collide(p, r = 0.27) {
  p.x = clamp(p.x, BOUNDS.x0, BOUNDS.x1); p.z = clamp(p.z, BOUNDS.z0, BOUNDS.z1);
  for (const c of world.colliders) {
    const nx = clamp(p.x, c.x0, c.x1), nz = clamp(p.z, c.z0, c.z1), dx = p.x - nx, dz = p.z - nz, dd = dx * dx + dz * dz;
    if (dd >= r * r) continue;
    if (dd > 1e-9) { const d = Math.sqrt(dd); p.x = nx + (dx / d) * r; p.z = nz + (dz / d) * r; }
    else { const o = [p.x - c.x0, c.x1 - p.x, p.z - c.z0, c.z1 - p.z], mn = Math.min(...o);
      if (mn === o[0]) p.x = c.x0 - r; else if (mn === o[1]) p.x = c.x1 + r; else if (mn === o[2]) p.z = c.z0 - r; else p.z = c.z1 + r; }
  }
}
function updateFree(dt) {
  const m = ui.blocking ? { x: 0, z: 0, m: 0 } : input.move();
  const spd = (m.run ? 4.4 : 2.9) * m.m;
  vel.x += (m.x * (m.m ? spd / m.m : 0) - vel.x) * (1 - Math.exp(-dt * 10));
  vel.z += (m.z * (m.m ? spd / m.m : 0) - vel.z) * (1 - Math.exp(-dt * 10));
  const p = player.root.position;
  p.addScaledVector(vel, dt); collide(p);
  const s = Math.hypot(vel.x, vel.z); player.speed = s;
  if (s > 0.15) player.root.rotation.y = angLerp(player.root.rotation.y, Math.atan2(vel.x, vel.z), 1 - Math.exp(-dt * 12));
  checkZones();
}
function checkZones() {
  const p = player.root.position; acts = [];
  const dT = d2(p, world.toilet.front);
  if (dT < 0.8) {
    if (state.bowl) acts.push({ id: 'pull', label: '똥꺼내기', icon: '🖐', key: isTouch ? '' : 'E', fn: pullSequence });
    else if (toiletArmed && !ui.blocking) { sitSequence(); return; }
    else acts.push({ id: 'sit', label: '변기에 앉기', icon: '🚽', key: isTouch ? '' : 'E', cls: 'blue', fn: sitSequence });
  } else if (dT > 1.15) toiletArmed = true;
  const dD = d2(p, world.dogPos);
  if (dD < 1.5 && shopArmed && !ui.blocking) { openShop(); return; }
  if (dD > 2.0) shopArmed = true;
  if (dD < 1.5) acts.push({ id: 'shop', label: '상점 열기', icon: '🐕', key: isTouch ? '' : 'E', cls: 'blue', fn: openShop });
  if (lockCool <= 0) {
    if (d2(p, world.door) < 0.85) { lockCool = 2.8; sound.rattle(); ui.toast('🔒 문이 잠겨 있다… 밖으로 나갈 수 없다!', 'bad'); }
    else for (const sd of world.stallDoors) if (d2(p, sd) < 0.55) {
      lockCool = 3; sound.knock(); ui.toast('🔒 잠겨 있다. "사람 있어요!!"', 'bad');
      setTimeout(() => sound.grunt(0.9, 0.5), 650); break;
    }
  }
  ui.setActions(acts);
  ui.objective(state.bowl ? '🚽 변기에서 똥을 꺼내세요' : state.inv.length ? '🐕 왼쪽 상점의 똥개에게 똥을 팔아요 · 🚽 또 싸러 가기' : '🚽 오른쪽 안쪽 변기로 가서 똥을 싸세요');
}
addEventListener('keydown', e => { if (e.code === 'KeyE' && mode === 'free' && !ui.blocking && acts[0]) acts[0].fn(); });

// ---------- 카메라 ----------
const tmp = new V3(), tmp2 = new V3();
function camTarget() {
  const p = player.root.position;
  switch (camMode) {
    case 'toilet': return [tmp.set(TOILET.x - 0.75, 1.5, TOILET.z + (camera.aspect < 1 ? 3.1 : 2.55)), tmp2.set(TOILET.x - 0.05, 0.72, TOILET.z + 0.05)];
    case 'pull': return [tmp.set(TOILET.x - 1.15, 1.7, TOILET.z + 1.75), tmp2.set(TOILET.x, 0.62, TOILET.z + 0.2)];
    case 'shop': return [tmp.set(DOG.x - 0.6, 1.75, DOG.z + 3.0), tmp2.set(SHOP.x + 0.9, 1.1, SHOP.z + 0.6)];
    case 'menu': { const t = menuT; return [tmp.set(-3.2 + Math.sin(t * 0.11) * 3.2, 2.25 + Math.sin(t * 0.23) * 0.2, 5.6 + Math.cos(t * 0.11) * 1.1), tmp2.set(-3.6 + Math.sin(t * 0.07) * 1.5, 1.0, -3.4)]; }
    default: {
      const por = camera.aspect < 1;
      tmp.set(p.x, por ? 3.05 : 2.55, Math.min(p.z + (por ? 5.1 : 4.3), 8.7));
      return [tmp, tmp2.set(p.x, 0.95, p.z - 0.4)];
    }
  }
}
function snapCamera() { const [a, b] = camTarget(); camPos.copy(a); camLook.copy(b); }
function updateCamera(dt) {
  const [a, b] = camTarget(), k = 1 - Math.exp(-dt * (camMode === 'follow' ? 5 : 2.6));
  camPos.lerp(a, k); camLook.lerp(b, k);
  camera.position.copy(camPos);
  if (shake) camera.position.add(tmp.set((Math.random() - 0.5) * shake, (Math.random() - 0.5) * shake, 0));
  camera.lookAt(camLook);
}

// ---------- 메인 루프 ----------
const clock = new THREE.Clock();
function loop() {
  requestAnimationFrame(loop);
  const dt = Math.min(clock.getDelta(), 0.05);
  if (mode === 'loading') return;
  if (document.body.dataset.mode !== mode) document.body.dataset.mode = mode;
  const t = clock.elapsedTime;
  if (!paused) {
    tw.update(dt);
    if (mode === 'menu') { menuT += dt; }
    else if (mode === 'free') updateFree(dt);
    else if (autoWalk) {
      const p = player.root.position, dx = autoWalk.target.x - p.x, dz = autoWalk.target.z - p.z, d = Math.hypot(dx, dz);
      if (d < 0.03) { p.x = autoWalk.target.x; p.z = autoWalk.target.z; player.speed = 0; const r = autoWalk.res; autoWalk = null; r(); }
      else { const st = Math.min(d, autoWalk.speed * dt); p.x += dx / d * st; p.z += dz / d * st; player.speed = autoWalk.speed; player.root.rotation.y = angLerp(player.root.rotation.y, Math.atan2(dx, dz), 1 - Math.exp(-dt * 14)); }
    } else if (mode !== 'aim') player.speed = 0;
    if (mode === 'aim') ui.updateTiming(dt, 1.65);
    player.update(dt);
    dog.update(dt, player.root.position);
    world.update(dt, t);
    if (holding) { player.handWorld(holding.position); holding.position.y -= 0.06; }
    // 효과
    fxT -= dt; lockCool -= dt;
    if (fxT <= 0) {
      fxT = 0.12;
      if (player.mode === 'strain' && Math.random() < 0.5) fx.sweat(player.headWorld(tmp));
      if (bowlMesh && !holding && Math.random() < 0.25) fx.stink(world.toilet.bowl);
      const tp = state.bowl && POOP_TYPES[state.bowl.type];
      if (bowlMesh && tp?.rank) fx.sparkle(bowlMesh.position.clone().add(new V3(0, 0.08, 0)), new THREE.Color(tp.ui), 0.18);
    }
    fx.update(dt);
    if (bubbleT > 0) {
      bubbleT -= dt;
      if (bubbleT <= 0) ui.bubble(null);
      else { const h = dog.headWorld(tmp).add(new V3(0, 0.32, 0)).project(camera); ui.bubble(undefined, (h.x * 0.5 + 0.5) * innerWidth, (-h.y * 0.5 + 0.5) * innerHeight); }
    }
  }
  updateCamera(dt);
  if (useBloom) composer.render(); else renderer.render(scene, camera);
}

window.__dbg = { get player() { return player; }, get world() { return world; }, state, get mode() { return mode; } };
boot().then(() => { clock.getDelta(); loop(); }).catch(err => {
  console.error(err);
  const l = document.querySelector('.load-text'); if (l) l.textContent = '오류: ' + err.message;
});
