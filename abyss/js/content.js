// 콘텐츠 색인: 생성된 데이터(data/*.js)와 손으로 작성한 규칙(직업·생물군·메타 강화)을 묶는다.
import RC from '../data/rooms-crypt.js';
import RF from '../data/rooms-fungal.js';
import RS from '../data/rooms-frost.js';
import RI from '../data/rooms-infernal.js';
import RV from '../data/rooms-void.js';
import RA from '../data/rooms-any.js';
import MONSTERS from '../data/monsters.js';
import BOSSES from '../data/bosses.js';
import IW from '../data/items-weapon.js';
import IA from '../data/items-armor.js';
import IC from '../data/items-charm.js';
import PERKS from '../data/perks.js';
import LORE from '../data/lore.js';
import ACHIEVEMENTS from '../data/achievements.js';

export const ROOMS = [...RC, ...RF, ...RS, ...RI, ...RV, ...RA];
export const ITEMS = [...IW, ...IA, ...IC];
export { MONSTERS, BOSSES, PERKS, LORE, ACHIEVEMENTS };

export const MON = new Map(MONSTERS.map(m => [m.id, m]));
export const BOSS = new Map(BOSSES.map(b => [b.id, b]));
export const ITEM = new Map(ITEMS.map(i => [i.id, i]));
export const PERK = new Map(PERKS.map(p => [p.id, p]));
export const LORE_BY = new Map(LORE.map(l => [l.id, l]));
export const STORY = LORE.filter(l => l.story).sort((a, b) => a.story - b.story);

// 방 색인: type → biome → [템플릿]
export const ROOM_IDX = {};
for (const r of ROOMS) ((ROOM_IDX[r.t] ??= {})[r.b] ??= []).push(r);

// 아이템 색인: rarity → lvl → [아이템]
export const ITEM_IDX = {};
for (const it of ITEMS) ((ITEM_IDX[it.rarity] ??= {})[it.lvl] ??= []).push(it);

// 몬스터 색인: biome → tier → [몬스터]
export const MON_IDX = {};
for (const m of MONSTERS) ((MON_IDX[m.biome] ??= {})[m.tier] ??= []).push(m);

export const CLASSES = {
  knight: { name: '기사', icon: '🛡️', color: '#e8c070', hp: 130, dmg: 15, atkSpd: 1.7, speed: 150, armor: 4, attack: 'slash', range: 62, skill: 'whirl', skillCd: 6,
    desc: '넓은 베기와 두꺼운 갑옷. 스킬 「회전베기」로 주변을 쓸어버린다.', skillName: '회전베기' },
  ranger: { name: '레인저', icon: '🏹', color: '#8fd16a', hp: 90, dmg: 10, atkSpd: 2.7, speed: 168, armor: 1, attack: 'arrow', skill: 'volley', skillCd: 5,
    desc: '빠른 화살 연사. 스킬 「화살비」는 부채꼴로 9발을 쏜다.', skillName: '화살비' },
  mage: { name: '마법사', icon: '🔮', color: '#8fb8ff', hp: 80, dmg: 17, atkSpd: 1.45, speed: 152, armor: 0, attack: 'orb', skill: 'frostnova', skillCd: 7,
    desc: '폭발하는 마력 구체. 스킬 「서리 폭발」은 주변 적을 얼린다.', skillName: '서리 폭발' },
  alchemist: { name: '연금술사', icon: '⚗️', color: '#d98cff', hp: 95, dmg: 19, atkSpd: 1.15, speed: 155, armor: 2, attack: 'flask', skill: 'turret', skillCd: 10,
    desc: '던진 플라스크가 터지며 독 웅덩이를 남긴다. 스킬 「연금 포탑」.', skillName: '연금 포탑' },
};

export const BIOME_ORDER = ['crypt', 'fungal', 'frost', 'infernal', 'void'];
export const BIOMES = {
  crypt: { name: '잊힌 지하묘지', floor: '#3b3742', floor2: '#36323d', wall: '#56505f', wallTop: '#7d7590', accent: '#a58bd6', water: '#27425f', grass: '#3f4a38', dark: 0.88, music: 55 },
  fungal: { name: '버섯 동굴', floor: '#2f3a33', floor2: '#2b352f', wall: '#3f5446', wallTop: '#62806c', accent: '#7fe0a0', water: '#1f4a48', grass: '#3d6b3a', dark: 0.88, music: 62 },
  frost: { name: '얼어붙은 회랑', floor: '#3a4652', floor2: '#36414c', wall: '#5a7087', wallTop: '#8fa8c0', accent: '#a8e4ff', water: '#3f7fa8', grass: '#4d6670', dark: 0.84, music: 49 },
  infernal: { name: '용암 심장부', floor: '#3e2c28', floor2: '#392824', wall: '#5e3a30', wallTop: '#8a5a48', accent: '#ff9a4a', water: '#4a3a30', grass: '#4a3a28', dark: 0.86, music: 44 },
  void: { name: '별빛 심연', floor: '#252438', floor2: '#222134', wall: '#3a3460', wallTop: '#5e5794', accent: '#c9a0ff', water: '#2a2a6a', grass: '#30305a', dark: 0.9, music: 41 },
};

export function floorInfo(floor) {
  const act = Math.floor((floor - 1) / 4);
  const inAct = ((floor - 1) % 4) + 1;
  const biome = BIOME_ORDER[act % 5];
  const endless = floor > 20;
  return {
    floor, act, inAct, biome, endless,
    boss: inAct === 4,
    shop: inAct === 2 || inAct === 3 || (endless && inAct !== 4),
    maxTier: endless ? 4 : Math.min(3, inAct),
    hpMult: 1 + 0.22 * (floor - 1) + (endless ? 0.1 * (floor - 20) ** 1.3 : 0),
    dmgMult: 1 + 0.085 * (floor - 1),
    itemLvl: Math.min(10, Math.ceil(floor / 2)),
  };
}

export const RARITY = {
  common: { name: '일반', color: '#c8c8c8', price: 30 },
  magic: { name: '마법', color: '#5aa0ff', price: 60 },
  rare: { name: '희귀', color: '#ffd24a', price: 110 },
  epic: { name: '영웅', color: '#c06bff', price: 190 },
  legendary: { name: '전설', color: '#ff8a2a', price: 320 },
};
export const RARITY_ORDER = ['common', 'magic', 'rare', 'epic', 'legendary'];

const pct = v => `${v > 0 ? '+' : ''}${Math.round(v * 1000) / 10}%`;
const num = v => `${v > 0 ? '+' : ''}${Math.round(v * 10) / 10}`;
export const STAT_LABEL = {
  dmg: ['공격력', num], dmgPct: ['공격력', pct], atkSpdPct: ['공격 속도', pct], maxHp: ['최대 체력', num], armor: ['방어력', num],
  speedPct: ['이동 속도', pct], critPct: ['치명타 확률', pct], critDmgPct: ['치명타 피해', pct], light: ['등불 반경', num],
  lifesteal: ['생명력 흡수', pct], regen: ['초당 재생', num], dashCdPct: ['대시 재사용', v => pct(-v)], skillCdPct: ['스킬 재사용', v => pct(-v)],
  goldPct: ['골드 획득', pct], xpPct: ['경험치', pct], proj: ['투사체', num], pierce: ['관통', num], areaPct: ['공격 범위', pct],
  thorns: ['가시 피해', num], magnet: ['획득 반경', num], luck: ['행운', num],
};
const P = v => Math.round(v * 100) + '%';
export const FX_LABEL = {
  burn: f => `적중 시 ${P(f.ch)} 확률로 화상 (초당 ${f.pw})`,
  poison: f => `적중 시 ${P(f.ch)} 확률로 중독 중첩 (초당 ${f.pw})`,
  chill: f => `적중 시 ${P(f.ch)} 확률로 둔화`,
  freeze: f => `적중 시 ${P(f.ch)} 확률로 빙결`,
  chain: f => `적중 시 ${P(f.ch)} 확률로 연쇄 번개 (${f.pw})`,
  explode: f => `처치 시 ${P(f.ch)} 확률로 폭발 (${f.pw})`,
  vamp: f => `처치 시 체력 ${f.pw} 회복`,
  execute: f => `체력 30% 이하 적에게 피해 +${P(f.pw)}`,
  orbit: f => `주위를 도는 칼날 ${f.pw}개`,
  nova: f => `대시할 때 칼날 ${f.pw}개 방출`,
  shield: f => `10초마다 보호막 ${f.pw}`,
  bolt: f => `공격 시 ${P(f.ch)} 확률로 유도 마탄 (${f.pw})`,
  midas: f => `처치 시 ${P(f.ch)} 확률로 골드 +${f.pw}`,
};
export const ABIL_LABEL = {
  regen: '재생', armored: '단단함', leech: '흡혈', poisonTouch: '독 접촉', split: '분열', deathBlast: '사망 폭발', chillTouch: '냉기 접촉',
  shield: '보호막', burnTouch: '화염 접촉', enrage: '격노', blink: '순간이동', fast: '신속',
};

export const META = [
  { id: 'hp', name: '강인함', desc: '최대 체력 +8', max: 6, cost: [10, 20, 35, 55, 80, 110], stats: { maxHp: 8 } },
  { id: 'dmg', name: '힘', desc: '공격력 +4%', max: 6, cost: [12, 24, 40, 60, 85, 120], stats: { dmgPct: 0.04 } },
  { id: 'spd', name: '민첩', desc: '이동 속도 +3%', max: 4, cost: [10, 25, 45, 70], stats: { speedPct: 0.03 } },
  { id: 'gold', name: '탐욕', desc: '시작 골드 +25', max: 5, cost: [8, 16, 28, 44, 64] },
  { id: 'potion', name: '물약 주머니', desc: '시작 물약 +1', max: 3, cost: [20, 45, 80] },
  { id: 'light', name: '등불 심지', desc: '등불 반경 +0.5', max: 4, cost: [10, 22, 38, 60], stats: { light: 0.5 } },
  { id: 'luck', name: '행운', desc: '상자·상점 희귀도 상승', max: 3, cost: [25, 55, 95], stats: { luck: 1 } },
  { id: 'revive', name: '두 번째 불씨', desc: '모험마다 1회 부활', max: 1, cost: [150] },
];
