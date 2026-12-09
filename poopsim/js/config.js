// 게임 전체에서 쓰는 수치/데이터
export const POOP_TYPES = {
  normal:  { id: 'normal',  name: '일반똥',   mult: 1,  density: 1.0, rank: 0, ui: '#c08a52', glow: 'rgba(192,138,82,.35)' },
  silver:  { id: 'silver',  name: '은똥',     mult: 3,  density: 1.4, rank: 1, ui: '#dfe7f0', glow: 'rgba(210,225,240,.45)' },
  gold:    { id: 'gold',    name: '금똥',     mult: 5,  density: 1.8, rank: 2, ui: '#ffcf3f', glow: 'rgba(255,200,60,.55)' },
  blood:   { id: 'blood',   name: '피똥',     mult: 10, density: 1.1, rank: 3, ui: '#ff4545', glow: 'rgba(255,50,50,.55)' },
  rainbow: { id: 'rainbow', name: '무지개똥', mult: 20, density: 1.2, rank: 4, ui: '#ff7bf2', glow: 'rgba(160,120,255,.65)' },
};
export const TYPE_ORDER = ['normal', 'silver', 'gold', 'blood', 'rainbow'];

// 타이밍 바 구간 (가운데 0 기준, 절댓값 0~1)
export const ZONES = [
  { id: 'green',  label: 'PERFECT!', max: 0.12, color: '#3ddc5a',
    size: [0.26, 0.40], weights: { normal: 0, silver: 45, gold: 30, blood: 17, rainbow: 8 } },
  { id: 'yellow', label: 'GOOD',     max: 0.36, color: '#ffd23a',
    size: [0.16, 0.27], weights: { normal: 50, silver: 28, gold: 14, blood: 6, rainbow: 2 } },
  { id: 'red',    label: 'BAD',      max: 0.66, color: '#ff4a3d',
    size: [0.09, 0.17], weights: { normal: 85, silver: 12, gold: 3, blood: 0, rainbow: 0 } },
  { id: 'black',  label: 'MISS...',  max: 1.01, color: '#555',
    size: [0.03, 0.09], weights: { normal: 100, silver: 0, gold: 0, blood: 0, rainbow: 0 } },
];

export const UPGRADES = [
  { id: 'luck',  icon: '🍀', name: '좋은똥 더 잘나오기', per: 2, unit: '% 행운', baseCost: 120, costMul: 1.55, max: 40,
    info: '한 단계 더 좋은 똥이 나올 확률이 올라가요' },
  { id: 'speed', icon: '⚡', name: '똥 빨리싸기',       per: 3, unit: '% 속도', baseCost: 90,  costMul: 1.5,  max: 25,
    info: '힘주는 시간과 준비 시간이 줄어들어요' },
];

export const upgradeCost = (u, lv) => Math.round(u.baseCost * Math.pow(u.costMul, lv));

export const QUALITY = {
  low:    { pr: 1,   shadows: false, shadowSize: 512,  bloom: false, mirror: 256 },
  medium: { pr: 1.5, shadows: true,  shadowSize: 1024, bloom: false, mirror: 512 },
  high:   { pr: 2,   shadows: true,  shadowSize: 2048, bloom: true,  mirror: 1024 },
};

// 방 / 오브젝트 위치
export const ROOM = { x0: -13, x1: 8, z0: -6, z1: 9, h: 3.2 };
export const BOUNDS = { x0: -12.55, x1: 7.55, z0: -5.6, z1: 4.6 };
export const TOILET = { x: 1.6, z: -5.55 };
export const SHOP = { x: -8.5, z: -5.2 };
export const DOG = { x: -6.75, z: -3.55 };
export const DOOR = { x: 8, z: 1.2 };
