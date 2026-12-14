// 전역 게임 상태 (모든 모듈이 공유)
export const G = {
  mode: 'title', time: 0, name: '', look: null,
  p: null, st: null, lv: 1, exp: 0, gold: 0,
  inv: {}, eq: { weapon: null, armor: 'cloth', acc: null }, skills: [], flags: {}, quests: {}, lore: {}, opened: {},
  mapId: '', map: null, mons: [], shots: [], fx: [], texts: [], drops: [], npcs: [], follower: null,
  others: new Map(), bubbles: new Map(), cam: { x: 0, y: 0 }, shake: 0, boss: null, respawn: null, playTime: 0,
};
export const DX = [0, -1, 1, 0], DY = [1, 0, 0, -1];
