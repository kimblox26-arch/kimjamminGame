// 아이템 · 상점 · 스킬
// type: use(소모) / weapon / armor / acc / mat(재료) / key(중요)
export const ITEMS = {
  potion: { name: '체력 물약', icon: '🧪', type: 'use', hp: 50, price: 15, desc: 'HP를 50 회복한다.' },
  hipotion: { name: '고급 체력 물약', icon: '⚗️', type: 'use', hp: 160, price: 60, desc: 'HP를 160 회복한다.' },
  ether: { name: '마나 물약', icon: '🔷', type: 'use', mp: 40, price: 25, desc: 'MP를 40 회복한다.' },
  elixir: { name: '엘릭서', icon: '💖', type: 'use', hp: 9999, mp: 9999, price: 300, desc: 'HP와 MP를 모두 회복한다.' },

  wsword: { name: '나무 검', icon: '🗡️', type: 'weapon', atk: 3, price: 20, desc: '보른이 깎아 준 단단한 참나무 검.' },
  isword: { name: '철검', icon: '🗡️', type: 'weapon', atk: 8, price: 120, desc: '새벽골 대장간의 평범하지만 믿음직한 검.' },
  ssword: { name: '은빛 검', icon: '⚔️', type: 'weapon', atk: 15, price: 420, desc: '드워프가 벼린 은빛 칼날. 언데드에게 강하다는 소문.' },
  csword: { name: '수정 검', icon: '⚔️', type: 'weapon', atk: 24, price: 950, desc: '수정 광산의 결정으로 만든 푸른 검.' },
  frostblade: { name: '서리 검', icon: '❄️', type: 'weapon', atk: 34, price: 1900, desc: '칼끝에서 하얀 김이 피어오르는 북방의 명검.' },
  starsword: { name: '별의 검', icon: '🌟', type: 'weapon', atk: 50, price: 0, desc: '루멘이 남긴 검. 별빛이 칼날을 따라 흐른다.' },

  cloth: { name: '여행자 옷', icon: '👕', type: 'armor', def: 1, price: 10, desc: '하람이 지어 준 튼튼한 옷.' },
  leather: { name: '가죽 갑옷', icon: '🦺', type: 'armor', def: 4, price: 80, desc: '움직이기 편한 가죽 갑옷.' },
  chain: { name: '사슬 갑옷', icon: '🛡️', type: 'armor', def: 9, price: 320, desc: '촘촘히 엮은 쇠사슬 갑옷.' },
  knight: { name: '기사 갑옷', icon: '🛡️', type: 'armor', def: 15, price: 850, desc: '사하르 근위대가 쓰던 판금 갑옷.' },
  dragon: { name: '용비늘 갑옷', icon: '🐉', type: 'armor', def: 22, price: 1700, desc: '서리 용의 비늘로 만든 갑옷. 가볍고 단단하다.' },
  starmail: { name: '별빛 갑옷', icon: '✨', type: 'armor', def: 30, price: 0, desc: '천공탑 수호대의 마지막 갑옷.' },

  charm: { name: '행운의 부적', icon: '🍀', type: 'acc', gold: .3, price: 150, desc: '얻는 골드가 30% 늘어난다.' },
  ring: { name: '힘의 반지', icon: '💍', type: 'acc', atk: 6, price: 400, desc: '공격력 +6.' },
  amulet: { name: '마나 목걸이', icon: '📿', type: 'acc', mp: 40, price: 380, desc: '최대 MP +40.' },
  boots: { name: '바람 장화', icon: '👢', type: 'acc', spd: .2, price: 500, desc: '이동 속도가 20% 빨라진다.' },
  lute: { name: '시인의 류트', icon: '🪕', type: 'acc', atk: 4, mp: 30, regen: 2, price: 0, desc: '마나 회복 2배, 공격력 +4, 최대 MP +30.' },
  heart: { name: '별의 심장', icon: '💫', type: 'acc', atk: 10, mp: 60, regen: 2, spd: .1, price: 0, desc: '되살아난 별의 심장의 한 조각. 모든 능력이 오른다.' },

  jelly: { name: '슬라임 젤리', icon: '🟢', type: 'mat', price: 4, desc: '말랑말랑. 약재로 쓴다.' },
  batwing: { name: '박쥐 날개', icon: '🦇', type: 'mat', price: 6, desc: '얇고 질긴 날개막.' },
  fang: { name: '늑대 송곳니', icon: '🦷', type: 'mat', price: 10, desc: '날카로운 송곳니.' },
  crystal: { name: '수정 파편', icon: '💎', type: 'mat', price: 18, desc: '은은하게 빛나는 수정.' },
  stail: { name: '전갈 꼬리', icon: '🦂', type: 'mat', price: 22, desc: '독이 빠진 전갈 꼬리. 사하르 상인들이 찾는다.' },
  bandage: { name: '낡은 붕대', icon: '🩹', type: 'mat', price: 16, desc: '미라에게서 떨어진 붕대.' },
  fur: { name: '설인 털', icon: '🧶', type: 'mat', price: 30, desc: '엄청나게 따뜻한 털.' },
  dust: { name: '그림자 가루', icon: '🌑', type: 'mat', price: 40, desc: '손가락 사이로 스며드는 검은 가루.' },

  shard1: { name: '생명의 조각', icon: '💚', type: 'key', desc: '별의 심장 조각. 따뜻한 초록빛이 맥박친다.' },
  shard2: { name: '대지의 조각', icon: '🟤', type: 'key', desc: '별의 심장 조각. 손에 쥐면 땅이 울리는 듯하다.' },
  shard3: { name: '바람의 조각', icon: '🤍', type: 'key', desc: '별의 심장 조각. 주위에 늘 미풍이 분다.' },
  shard4: { name: '서리의 조각', icon: '💙', type: 'key', desc: '별의 심장 조각. 차갑지만 아프지 않다.' },
  page: { name: '시 조각', icon: '📜', type: 'key', desc: '오르페의 잃어버린 시가 적힌 종이.' },
  water: { name: '물 항아리', icon: '🏺', type: 'key', desc: '사막 순례자에게 전할 오아시스의 물.' },
  letter: { name: '이반의 편지', icon: '✉️', type: 'key', desc: '하얀숨의 이반이 소냐에게 쓴 편지.' },
  reply: { name: '소냐의 답장', icon: '💌', type: 'key', desc: '소냐가 이반에게 보내는 답장.' },
};

export const SHOPS = {
  dawn_smith: ['isword', 'leather', 'cloth'],
  dawn_shop: ['potion', 'ether', 'charm'],
  stone_smith: ['isword', 'ssword', 'leather', 'chain'],
  stone_shop: ['potion', 'hipotion', 'ether', 'ring'],
  sahar_shop: ['potion', 'hipotion', 'ether', 'csword', 'chain', 'knight', 'amulet'],
  white_shop: ['hipotion', 'ether', 'elixir', 'csword', 'frostblade', 'knight', 'dragon'],
  abyss_shop: ['hipotion', 'ether', 'elixir', 'dragon'],
};

export const SKILLS = {
  fire: { name: '화염구', icon: '🔥', mp: 4, cd: .45, desc: '불덩이를 날린다. (하람에게 배움)' },
  heal: { name: '치유의 빛', icon: '💚', mp: 12, cd: 3, desc: 'HP를 40% 회복한다. (생명의 조각)' },
  quake: { name: '대지 가르기', icon: '🪨', mp: 10, cd: 2.2, desc: '주위의 적을 내려친다. (대지의 조각)' },
  gale: { name: '회오리', icon: '🌪️', mp: 8, cd: 1.1, desc: '적을 꿰뚫는 회오리. (바람의 조각)' },
  frost: { name: '빙결 폭풍', icon: '❄️', mp: 16, cd: 5, desc: '주위의 적을 얼린다. (서리의 조각)' },
  star: { name: '별의 심판', icon: '🌟', mp: 30, cd: 8, desc: '화면의 모든 적에게 별빛을 내린다.' },
};
export const SKILL_ORDER = ['fire', 'heal', 'quake', 'gale', 'frost', 'star'];
