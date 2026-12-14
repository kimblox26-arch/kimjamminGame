// 직업: 능력치, 특성, 고유 기술(Z), 겉모습, 초상화
export const CLASSES = [
  {
    id: 'survivor', name: '생존자', tag: '균형', col: '#c8a060', hp: 100, spd: 1,
    desc: '어디서든 살아남는 평범한 사람. 특별한 건 없지만 약점도 없다.',
    perks: ['기력이 30% 천천히 닳는다', '붕대 회복량 +50%'],
    stamina: 0.7, bandage: 1.5,
    skill: { id: 'adrenaline', name: '아드레날린', cd: 40, desc: '8초 동안 25% 빨라지고 기력이 줄지 않는다.' },
    look: { skin: '#c8a080', cloth: '#4a5a3a', eye: 0x202020 },
  },
  {
    id: 'skelking', name: '스켈레톤 왕', tag: '소환', col: '#9ad0ff', hp: 85, spd: 1,
    desc: '무덤에서 깨어난 해골들의 왕. 뼈뿐인 몸은 가볍고 단단하며, 부르면 병사들이 땅을 뚫고 나온다.',
    perks: ['근접 피해 +35%', '받는 근접 피해 -20%', '처치할 때마다 체력 +3'],
    melee: 1.35, meleeTaken: 0.8, killHeal: 3,
    skill: { id: 'summon', name: '해골 병사 소환', cd: 45, desc: '해골 병사 3명을 불러 25초 동안 함께 싸운다.' },
    look: { skin: '#d8d2c0', cloth: '#2e2a4a', eye: 0x40c0ff, crown: 0xd0a030 },
  },
  {
    id: 'zomking', name: '좀비의 왕', tag: '지배', col: '#8ad060', hp: 150, spd: 0.9,
    desc: '감염자들이 고개를 숙이는 썩은 왕. 느리지만 질기고, 무리를 부하로 부린다.',
    perks: ['감염자들이 먼저 덤비지 않는다 (공격하면 예외)', '근접 무기로 처치하면 체력 +8', '이동 속도 -10%'],
    stealth: true, meleeKillHeal: 8,
    skill: { id: 'dominate', name: '군림의 포효', cd: 50, desc: '12m 안의 감염자들을 15초 동안 부하로 만든다 (우두머리 제외).' },
    look: { skin: '#7a9a5a', cloth: '#5a1a1a', eye: 0xc0ff40, crown: 0x8a7a30, mouth: 1 },
  },
  {
    id: 'shadow', name: '그림자 군주', tag: '은신', col: '#b070ff', hp: 80, spd: 1.08,
    desc: '어둠과 하나가 된 군주. 소리 없이 다가가고, 눈 깜짝할 새 사라진다.',
    perks: ['이동 속도 +8%', '달려도 발소리가 들리지 않는다', '손전등 건전지가 절반만 닳는다'],
    quiet: true, battery: 0.5,
    skill: { id: 'blink', name: '그림자 걸음', cd: 22, desc: '앞으로 8m 순간이동하고 5초 동안 놈들 눈에 보이지 않는다.' },
    look: { skin: '#24202e', cloth: '#0c0a12', eye: 0xb040ff, crown: 0x5a3a8a },
  },
  {
    id: 'hunter', name: '사냥꾼', tag: '사격', col: '#e0b050', hp: 95, spd: 1,
    desc: '수많은 괴물을 쓰러뜨린 사냥꾼. 머리를 노리는 데 망설임이 없다.',
    perks: ['머리를 맞히면 피해 +35%', '총 반동 -25%'],
    head: 1.35, recoil: 0.75,
    skill: { id: 'mark', name: '사냥감 표식', cd: 30, desc: '30m 안의 모든 적을 벽 너머로 8초 동안 보여준다.' },
    look: { skin: '#b88a68', cloth: '#5a4228', eye: 0x202020 },
  },
  {
    id: 'robber', name: '도굴꾼', tag: '파밍', col: '#f0d040', hp: 90, spd: 1,
    desc: '무덤을 터는 게 직업인 사람. 상자를 여는 손이 누구보다 빠르다.',
    perks: ['상자 수색 속도 2배', '가방 +4칸', '열쇠 없이 금고를 딴다 (4초)'],
    search: 2, bag: 4, lockpick: true,
    skill: { id: 'treasure', name: '보물 감각', cd: 35, desc: '25m 안 상자 속 값비싼 물건의 위치를 알아낸다.' },
    look: { skin: '#c09878', cloth: '#3a3a42', eye: 0x202020 },
  },
  {
    id: 'medic', name: '의무병', tag: '지원', col: '#ff7070', hp: 100, spd: 1,
    desc: '함께 들어간 사람을 살려서 데리고 나오는 게 일. 여럿이 할 때 빛난다.',
    perks: ['붕대·구급상자 효과 +50%', '쓰러진 동료를 2배 빨리 살린다'],
    bandage: 1.5, medkit: 1.5, revive: 2,
    skill: { id: 'heal', name: '응급 처치', cd: 40, desc: '나와 8m 안 동료들의 체력을 40 회복한다.' },
    look: { skin: '#d0a888', cloth: '#d8d8d0', eye: 0x202020 },
  },
];
export const CLASS = Object.fromEntries(CLASSES.map(c => [c.id, c]));
// 아바타용 인간형 정의
export const avatarDef = c => ({ id: 'cls_' + c.id, scale: 1, ...c.look });

// 16×16 초상화
const cache = {};
export function portrait(id) {
  if (cache[id]) return cache[id];
  const c = CLASS[id], cv = document.createElement('canvas'); cv.width = cv.height = 16;
  const x = cv.getContext('2d'), L = c.look;
  const px = (col, ...pts) => { x.fillStyle = col; for (let i = 0; i < pts.length; i += 2) x.fillRect(pts[i], pts[i + 1], 1, 1); };
  const rect = (col, a, b, w, h) => { x.fillStyle = col; x.fillRect(a, b, w, h); };
  const hex = n => '#' + n.toString(16).padStart(6, '0');
  rect('#120e0c', 0, 0, 16, 16);
  rect(c.col + '33', 1, 1, 14, 14);
  // 어깨
  rect(L.cloth, 2, 13, 12, 3); rect('#00000055', 2, 13, 12, 1);
  // 얼굴
  rect('#0c0a08', 4, 3, 8, 10);
  rect(L.skin, 5, 4, 6, 8);
  rect('#ffffff22', 5, 4, 6, 1); rect('#00000033', 5, 11, 6, 1);
  const eye = hex(L.eye === 0x202020 ? 0x181010 : L.eye);
  switch (id) {
    case 'skelking':
      rect('#0c0a08', 6, 7, 2, 2); rect('#0c0a08', 9, 7, 2, 2); px(eye, 6, 7, 9, 7);
      px('#0c0a08', 8, 9); rect('#0c0a08', 6, 10, 4, 1); px(L.skin, 7, 10, 9, 10);
      break;
    case 'zomking':
      px(eye, 6, 7, 9, 8); px('#3a5a2a', 6, 8); rect('#2a0a0a', 6, 10, 4, 1); px('#c8c0a0', 7, 10);
      px('#5a7a3a', 10, 5, 5, 9);
      break;
    case 'shadow':
      rect('#0c0a12', 4, 2, 8, 4); rect('#0c0a12', 4, 2, 1, 10); rect('#0c0a12', 11, 2, 1, 10);
      rect('#0c0a12', 5, 4, 6, 3); px(eye, 6, 7, 9, 7); px('#e0a0ff', 6, 7);
      break;
    case 'hunter':
      rect('#3a2a18', 3, 3, 10, 1); rect('#5a4228', 5, 1, 6, 2);
      px(eye, 6, 7, 9, 7); rect('#6a4a30', 6, 10, 4, 1); px('#8a3020', 10, 6, 10, 7);
      break;
    case 'robber':
      rect('#2a2a30', 5, 3, 6, 2); px(eye, 6, 7, 9, 7);
      rect('#4a3a4a', 5, 9, 6, 3); px('#6a5a6a', 6, 10, 8, 10);
      break;
    case 'medic':
      rect('#e8e8e0', 5, 2, 6, 2); px('#d02020', 8, 2, 7, 3, 8, 3, 9, 3); px('#d02020', 8, 4);
      px(eye, 6, 7, 9, 7); rect('#9a6a5a', 7, 10, 2, 1);
      break;
    default:
      rect('#3a2a1a', 5, 3, 6, 2); px('#3a2a1a', 5, 5, 10, 5); px(eye, 6, 7, 9, 7); rect('#8a5a4a', 7, 10, 2, 1);
      rect('#6a2a1a', 5, 5, 6, 1);
  }
  if (L.crown && id !== 'shadow') { const g = hex(L.crown); rect(g, 5, 2, 6, 2); px(g, 5, 1, 7, 1, 8, 0, 10, 1); px('#ff3030', 8, 2); px('#ffffff88', 6, 2); }
  if (id === 'shadow') { const g = hex(L.crown); px(g, 5, 1, 8, 0, 10, 1); rect(g, 5, 1, 6, 1); }
  return (cache[id] = cv.toDataURL());
}
