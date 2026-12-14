// 사이드 퀘스트. type: collect(아이템 모으기, 완료 시 회수) / kill / flag / have
export const QUESTS = {
  jelly: { title: '겐의 슬라임 젤리', where: '새벽골 · 농부 겐', desc: '속삭이는 숲의 슬라임에게서 슬라임 젤리 5개를 모아 오자.', type: 'collect', item: 'jelly', n: 5, reward: { gold: 40, exp: 30, items: { potion: 3 } } },
  mochi: { title: '고양이 모찌를 찾아서', where: '새벽골 · 꼬마 토비', desc: '속삭이는 숲 한가운데 어딘가에 있는 토비의 고양이 모찌를 찾자.', type: 'flag', flags: ['mochi_found'], reward: { exp: 25, items: { charm: 1 } } },
  poem: { title: '떠돌이 시인의 시', where: '떠돌이 시인 오르페', desc: '세상 곳곳의 상자에 흩어진 시 조각 5장을 모아 오르페에게 가져가자.', type: 'collect', item: 'page', n: 5, reward: { exp: 800, items: { lute: 1 } } },
  wolves: { title: '늑대 사냥', where: '돌북 · 대장장이 브리다', desc: '돌길 고개와 숲의 늑대 8마리를 쓰러뜨리자.', type: 'kill', mon: ['wolf'], n: 8, reward: { gold: 120, exp: 150, items: { ring: 1 } } },
  miners: { title: '갇힌 광부들', where: '돌북 · 광부 그림', desc: '수정 광산에 갇힌 광부 세 명을 찾아 말을 걸어 탈출시키자.', type: 'flag', flags: ['miner1', 'miner2', 'miner3'], reward: { gold: 250, exp: 320, items: { hipotion: 3 } } },
  water: { title: '순례자에게 물을', where: '사하르 · 물지기 나디아', desc: '모래바다 한가운데의 순례자 아마르에게 물 항아리를 전하고 나디아에게 돌아가자.', type: 'flag', flags: ['water_done'], reward: { gold: 220, exp: 420, items: { ether: 3 } } },
  guild: { title: '상인 길드의 시험', where: '사하르 · 길드장 카심', desc: '모래 전갈의 꼬리 6개를 카심에게 가져가자.', type: 'collect', item: 'stail', n: 6, reward: { exp: 520, items: { boots: 1 } } },
  letter: { title: '눈 속의 편지', where: '하얀숨 · 이반', desc: '이반의 편지를 사하르의 소냐에게 전하고, 답장을 받아 이반에게 돌아가자.', type: 'have', item: 'reply', reward: { gold: 400, exp: 700, items: { elixir: 2 } } },
  yeti: { title: '설인 사냥', where: '하얀숨 · 사냥꾼 볼크', desc: '서리 평원과 서리봉우리의 설인 6마리를 쓰러뜨리자.', type: 'kill', mon: ['yeti'], n: 6, reward: { gold: 600, exp: 1000, items: { elixir: 1 } } },
  shadow: { title: '그림자 가루', where: '그림자 황야 · 럭키', desc: '그림자 가루 8개를 모아 럭키에게 가져가자.', type: 'collect', item: 'dust', n: 8, reward: { exp: 1600, items: { dragon: 1 } } },
};
