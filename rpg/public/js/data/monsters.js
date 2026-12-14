// 몬스터 도감. ai: hop / chase / erratic / ranged / charge / boss
const M = {
  // 속삭이는 숲
  slime: { name: '초록 슬라임', kind: 'blob', c: ['#6c6', '#2a7a2a'], hp: 16, atk: 6, def: 0, spd: 40, exp: 5, gold: 3, ai: 'hop', drop: [['jelly', .5], ['potion', .05]] },
  shroom: { name: '독버섯', kind: 'shroom', c: ['#c33', '#f5e6c8'], hp: 24, atk: 8, def: 1, spd: 26, exp: 7, gold: 4, ai: 'chase', drop: [['potion', .08]] },
  bat: { name: '숲박쥐', kind: 'bat', c: ['#5a3a7a', '#9a5aba'], hp: 12, atk: 6, def: 0, spd: 52, exp: 6, gold: 3, ai: 'erratic', fly: 1, drop: [['batwing', .4]] },
  wolf: { name: '회색 늑대', kind: 'wolf', c: ['#7a7a80', '#4a4a50'], hp: 46, atk: 13, def: 2, spd: 50, exp: 14, gold: 7, ai: 'charge', drop: [['fang', .45], ['potion', .06]] },
  wisp: { name: '타락한 정령', kind: 'wisp', c: ['#d8a0ff', '#8a3ad0'], hp: 30, atk: 11, def: 1, spd: 34, exp: 12, gold: 6, ai: 'ranged', fly: 1, bolt: '#c080ff', drop: [['ether', .1]] },
  goblin: { name: '고블린 약탈자', kind: 'human', look: { skin: '#7ab04a', hair: '#3a2a1a', shirt: '#6a4a2a', pants: '#4a3a2a', hat: 'ears', eye: '#ff3' , weapon: '#aaa' }, hp: 64, atk: 17, def: 4, spd: 44, exp: 20, gold: 12, ai: 'chase', drop: [['potion', .12], ['ether', .05]] },
  // 수정 광산
  cbat: { name: '동굴 박쥐', kind: 'bat', c: ['#3a3a5a', '#6a6aa0'], hp: 50, atk: 18, def: 4, spd: 58, exp: 22, gold: 9, ai: 'erratic', fly: 1, drop: [['batwing', .4]] },
  cslime: { name: '수정 슬라임', kind: 'blob', c: ['#8ae0ff', '#3a90c0'], hp: 78, atk: 20, def: 12, spd: 40, exp: 26, gold: 12, ai: 'hop', drop: [['crystal', .4], ['jelly', .3]] },
  skeleton: { name: '광부 해골', kind: 'human', look: { skin: '#e8e4d8', hair: '#e8e4d8', shirt: '#cfcabc', pants: '#bdb8aa', bald: 1, eye: '#f33', hat: 'helm', hatc: '#a08040', weapon: '#888' }, hp: 92, atk: 23, def: 8, spd: 38, exp: 30, gold: 14, ai: 'chase', drop: [['crystal', .2], ['hipotion', .05]] },
  // 사막 / 사원
  scorpion: { name: '모래 전갈', kind: 'scorp', c: ['#c0702a', '#7a3f10'], hp: 140, atk: 31, def: 12, spd: 46, exp: 42, gold: 18, ai: 'charge', drop: [['stail', .5], ['hipotion', .05]] },
  mummy: { name: '미라', kind: 'human', look: { skin: '#d8cca8', hair: '#d8cca8', shirt: '#d8cca8', pants: '#c8bc98', bald: 1, eye: '#4f4', bandage: 1 }, hp: 190, atk: 30, def: 10, spd: 26, exp: 48, gold: 20, ai: 'chase', drop: [['bandage', .5], ['hipotion', .06]] },
  djinn: { name: '모래 정령', kind: 'wisp', c: ['#ffe08a', '#d0902a'], hp: 110, atk: 29, def: 8, spd: 36, exp: 40, gold: 17, ai: 'ranged', fly: 1, bolt: '#ffb040', drop: [['ether', .12]] },
  guard: { name: '사원 수호병', kind: 'human', look: { skin: '#e8e4d8', hair: '#000', shirt: '#c9a26b', pants: '#8a6a3a', bald: 1, hat: 'helm', hatc: '#d9a93f', eye: '#3ff', weapon: '#ffd23f' }, hp: 210, atk: 37, def: 16, spd: 40, exp: 60, gold: 26, ai: 'chase', drop: [['hipotion', .1]] },
  // 설원
  swolf: { name: '설원 늑대', kind: 'wolf', c: ['#e8eef4', '#9aa8b8'], hp: 230, atk: 41, def: 16, spd: 56, exp: 80, gold: 26, ai: 'charge', drop: [['fang', .4], ['fur', .2]] },
  yeti: { name: '설인', kind: 'human', look: { skin: '#cfe0f0', hair: '#f4f8ff', shirt: '#f4f8ff', pants: '#dfe8f2', eye: '#36f', beard: '#f4f8ff' }, hp: 330, atk: 48, def: 18, spd: 34, exp: 100, gold: 34, ai: 'chase', drop: [['fur', .5], ['hipotion', .08]] },
  iwisp: { name: '얼음 정령', kind: 'wisp', c: ['#e0f8ff', '#5ab0e8'], hp: 190, atk: 44, def: 12, spd: 38, exp: 90, gold: 30, ai: 'ranged', fly: 1, bolt: '#9fe0ff', drop: [['ether', .15]] },
  igolem: { name: '얼음 골렘', kind: 'golem', c: ['#a8d8f0', '#6aa0c8', '#fff'], hp: 430, atk: 53, def: 26, spd: 26, exp: 120, gold: 40, ai: 'chase', drop: [['crystal', .4], ['elixir', .03]] },
  // 그림자 땅
  imp: { name: '그림자 임프', kind: 'shadow', c: ['#2a1a3a', '#ff4a8a'], hp: 270, atk: 56, def: 20, spd: 48, exp: 140, gold: 44, ai: 'ranged', fly: 1, bolt: '#ff4a8a', drop: [['dust', .4]] },
  ghost: { name: '원혼', kind: 'ghost', c: ['#c8c8e8', '#6a6aa0'], hp: 300, atk: 58, def: 16, spd: 40, exp: 150, gold: 46, ai: 'erratic', fly: 1, ghost: 1, drop: [['dust', .35], ['ether', .1]] },
  knight: { name: '그림자 기사', kind: 'human', look: { skin: '#2a2235', hair: '#000', shirt: '#3a2f4a', pants: '#2a2235', armor: '#5a4a70', hat: 'helm', hatc: '#3a2f4a', eye: '#f3a', plume: '#a02a5a', weapon: '#c0a0ff', cape: '#5a1a3a' }, hp: 500, atk: 64, def: 30, spd: 46, exp: 180, gold: 60, ai: 'charge', drop: [['dust', .5], ['elixir', .04]] },
  dskel: { name: '해골 마도사', kind: 'human', look: { skin: '#e8e4d8', hair: '#e8e4d8', shirt: '#4a2a6a', pants: '#3a1a5a', bald: 1, eye: '#c3f', robe: 1, hat: 'hood', hatc: '#3a1a5a' }, hp: 360, atk: 60, def: 22, spd: 34, exp: 170, gold: 55, ai: 'ranged', bolt: '#c06aff', drop: [['dust', .4], ['hipotion', .1]] },

  // 보스 (pat: 패턴 순환, minion: 소환할 몬스터)
  treant: { name: '썩은 고목 그루톤', boss: 1, kind: 'treant', c: ['#4a2f1a', '#5a6a2a'], hp: 520, atk: 17, def: 4, spd: 24, exp: 160, gold: 150, ai: 'boss', pat: ['chase', 'burst', 'summon', 'aim'], minion: 'shroom', bolt: '#9aff5a', drop: [] },
  cgolem: { name: '수정 골렘 크라스', boss: 1, kind: 'golem', c: ['#6ab0d8', '#3a6a98', '#fff'], hp: 1500, atk: 32, def: 14, spd: 26, exp: 600, gold: 500, ai: 'boss', pat: ['chase', 'ring', 'aim', 'charge', 'summon'], minion: 'cslime', bolt: '#7fe3ff', drop: [] },
  squeen: { name: '전갈 여왕 셀케트', boss: 1, kind: 'scorp', c: ['#8a2a6a', '#4a1040'], hp: 3000, atk: 44, def: 18, spd: 40, exp: 1400, gold: 1100, ai: 'boss', pat: ['charge', 'spiral', 'chase', 'summon', 'aim'], minion: 'scorpion', bolt: '#d0ff40', drop: [] },
  seres: { name: '서리의 여왕 세레스', boss: 1, kind: 'human', look: { skin: '#dfeaf5', hair: '#bfe8ff', shirt: '#6ab0e8', pants: '#3a78b8', robe: 1, long: 1, hat: 'crown', eye: '#36c', cape: '#e8f6ff' }, hp: 5200, atk: 58, def: 24, spd: 40, exp: 2600, gold: 1800, ai: 'boss', pat: ['mark', 'spiral', 'chase', 'summon', 'burst', 'mark'], minion: 'iwisp', bolt: '#bfe8ff', drop: [] },
  veil: { name: '그림자 기사 베일', boss: 1, kind: 'human', look: { skin: '#2a2235', hair: '#000', shirt: '#2a1f3a', pants: '#1a1428', armor: '#6a5a8a', hat: 'helm', hatc: '#2a1f3a', eye: '#f3f', plume: '#e02a6a', weapon: '#e0c0ff', cape: '#8a1a3a' }, hp: 7600, atk: 70, def: 32, spd: 52, exp: 4200, gold: 2500, ai: 'boss', pat: ['charge', 'aim', 'charge', 'burst', 'summon'], minion: 'knight', bolt: '#ff6ac0', drop: [] },
  noctern: { name: '그림자 왕 녹투른', boss: 1, kind: 'shadow', c: ['#1a0f2a', '#ff2a5a'], hp: 13000, atk: 80, def: 34, spd: 36, exp: 9999, gold: 5000, ai: 'boss', pat: ['spiral', 'mark', 'burst', 'summon', 'aim', 'ring', 'charge'], minion: 'imp', bolt: '#ff3a6a', fly: 1, drop: [] },
};
for (const [id, d] of Object.entries(M)) d.id = id;
export const MONS = M;
