// 파밍 아이템, 픽셀 아이콘, 상자별 전리품 표, 작전 지역, 상인
export const RARITY = [
  { name: '흔함', col: '#9a9a90' }, { name: '고급', col: '#5ac85a' }, { name: '희귀', col: '#4a9ae8' }, { name: '영웅', col: '#b060e8' }, { name: '전설', col: '#f0a020' },
];

// cat: loot 전리품 / weapon 무기 / armor 방탄 / bag 가방 / cons 소모품(칸 차지 안 함) / key 열쇠 / note 쪽지
const I = (id, name, cat, size, value, r, icon, col, tags, desc, extra = {}) => ({ id, name, cat, size, value, r, icon, col, tags, desc, ...extra });
export const ITEMS = Object.fromEntries([
  I('can', '통조림', 'loot', 1, 800, 0, 'can', '#b05a3a', ['food'], '유통기한이 한참 지났다.'),
  I('water', '생수', 'loot', 1, 600, 0, 'bottle', '#4a8ad8', ['food'], '뚜껑이 아직 닫혀 있다.'),
  I('cigs', '담배', 'loot', 1, 1200, 0, 'pack', '#c8c0a8', ['junk'], '아래층 사람들은 이걸로 거래한다.'),
  I('lighter', '라이터', 'loot', 1, 900, 0, 'lighter', '#d04030', ['junk'], '불이 붙는다. 아직은.'),
  I('wires', '전선 뭉치', 'loot', 1, 1500, 0, 'coil', '#c87830', ['tech', 'tools'], '구리는 언제나 팔린다.'),
  I('bolts', '볼트와 너트', 'loot', 1, 700, 0, 'bolt', '#9a9aa0', ['tools'], '녹이 조금 슬었다.'),
  I('tape', '덕트 테이프', 'loot', 1, 1100, 0, 'tape', '#8a8a8a', ['tools'], '모든 것을 고친다.'),
  I('pills', '진통제', 'loot', 1, 3000, 0, 'pills', '#e8e0d0', ['med'], '상인에게 팔 수 있다.'),
  I('doll', '낡은 인형', 'loot', 1, 2500, 1, 'doll', '#c89a7a', ['junk'], '눈 하나가 없다. 누군가 계속 쳐다보는 기분이 든다.'),
  I('toolbox', '공구 세트', 'loot', 2, 4500, 1, 'toolbox', '#c03a2a', ['tools'], '무겁지만 값이 나간다.'),
  I('fuel', '연료통', 'loot', 2, 5200, 1, 'jerry', '#3a7a3a', ['tools'], '발전기 연료. 냄새가 지독하다.'),
  I('phone', '휴대전화', 'loot', 1, 6000, 1, 'phone', '#30343a', ['tech'], '화면이 깨졌다. 마지막 메시지: "내려오지 마"'),
  I('antibio', '항생제', 'loot', 1, 5500, 1, 'syringe', '#5ac8e8', ['med'], '아직 쓸 수 있을지도 모른다.'),
  I('skull', '해골', 'loot', 2, 3500, 1, 'skull', '#e0d8c0', ['junk'], '수집가들이 좋아한다. 왜인지는 묻지 말자.'),
  I('camera', '낡은 카메라', 'loot', 2, 7500, 1, 'camera', '#3a3a40', ['tech'], '필름에 무언가 찍혀 있다.'),
  I('watch', '손목시계', 'loot', 1, 9000, 1, 'watch', '#d8b040', ['valuable'], '3시 33분에 멈춰 있다.'),
  I('key', '금고 열쇠', 'key', 1, 4000, 1, 'key', '#d8b040', ['key'], '잠긴 금고 하나를 연다. 쓰면 사라진다.'),
  I('bloodbag', '혈액 팩', 'loot', 1, 8000, 2, 'bloodbag', '#a01818', ['med'], '아직 따뜻하다.'),
  I('ring', '금반지', 'loot', 1, 14000, 2, 'ring', '#e8c040', ['valuable'], '안쪽에 이름이 새겨져 있다.'),
  I('necklace', '금목걸이', 'loot', 1, 18000, 2, 'necklace', '#e8c040', ['valuable'], '끊어진 자국에 피가 말라붙어 있다.'),
  I('hdd', '하드디스크', 'loot', 1, 16000, 2, 'hdd', '#5a6070', ['tech', 'intel'], '연구소 기록이 들어 있을 것이다.'),
  I('radio', '군용 무전기', 'loot', 2, 22000, 2, 'radio', '#4a5a3a', ['tech'], '지직거리는 소리 사이로 숨소리가 들린다.'),
  I('gpu', '그래픽카드', 'loot', 2, 38000, 3, 'gpu', '#3a8a5a', ['tech'], '지상에서는 아직도 비싸다.'),
  I('docs', '비밀 문서', 'loot', 1, 26000, 3, 'docs', '#c8a860', ['intel'], '"격리 실패. 모든 출입구를 봉쇄할 것."'),
  I('lantern', '심연의 등불', 'loot', 2, 120000, 4, 'lantern', '#f0a020', ['valuable', 'relic'], '꺼지지 않는 등불. 이것을 찾아 모두가 내려왔다.'),
  I('goldbar', '금괴', 'loot', 2, 60000, 4, 'goldbar', '#f0c030', ['valuable'], '묵직하다.'),
  I('diamond', '다이아몬드', 'loot', 1, 90000, 4, 'gem', '#a0e8ff', ['valuable'], '어둠 속에서도 빛난다.'),
  I('serum', '실험체 혈청', 'loot', 1, 75000, 4, 'vial', '#60ff60', ['med', 'intel'], '모든 것의 원인. 연구소가 가장 비싸게 산다.'),
  I('note', '쪽지', 'note', 1, 300, 0, 'note', '#d8cfb0', ['note'], '누군가 남긴 기록. [사용]으로 읽는다.'),
  // 무기
  I('sword', '검', 'weapon', 3, 5000, 0, 'sword', '#c8ccd4', ['weapon'], '조용하다. 휘둘러도 놈들이 깨어나지 않는다.'),
  I('pistol', '권총', 'weapon', 2, 12000, 0, 'pistol', '#4c4c54', ['weapon'], '믿을 만한 9mm 반자동.'),
  I('shotgun', '산탄총', 'weapon', 4, 32000, 1, 'shotgun', '#6a4a2a', ['weapon'], '가까이 오면 끝이다. 한 발씩 장전.'),
  I('ak', 'AK-47', 'weapon', 4, 70000, 2, 'rifle', '#7a5a30', ['weapon'], '연사. 7.62mm 탄을 먹는다.'),
  I('sniper', '저격소총', 'weapon', 5, 110000, 3, 'sniper', '#5a4a30', ['weapon'], '조준경 4.5배. 여러 놈을 꿰뚫는다.'),
  I('axe', '소방 도끼', 'weapon', 4, 14000, 1, 'axe', '#a02018', ['weapon'], '무겁고 느리지만 한 번에 쪼갠다.'),
  I('revolver', '리볼버', 'weapon', 2, 26000, 1, 'revolver', '#6a6a72', ['weapon'], '.357 매그넘 6연발. 두 놈을 꿰뚫는다.'),
  I('smg', '기관단총', 'weapon', 3, 42000, 2, 'smg', '#3a3a40', ['weapon'], '9mm를 빠르게 뿌린다.'),
  I('crossbow', '석궁', 'weapon', 4, 58000, 2, 'crossbow', '#7a5a30', ['weapon'], '거의 소리가 없다. 화살이 세 놈을 꿰뚫는다.'),
  I('launcher', '유탄발사기', 'weapon', 5, 150000, 3, 'launcher', '#4a5a32', ['weapon'], '40mm 유탄. 가까이 쏘면 나도 다친다.'),
  I('flamer', '화염방사기', 'weapon', 6, 180000, 4, 'flamer', '#a02018', ['weapon'], '앞의 모든 것을 태운다. 연료를 많이 먹는다.'),
  I('minigun', '미니건', 'weapon', 6, 220000, 4, 'minigun', '#5a5a60', ['weapon'], '돌아가기까지 시간이 걸린다. 무겁다.'),
  // 방탄·가방
  I('vest1', '경찰 방탄조끼', 'armor', 4, 18000, 1, 'vest', '#2a3448', ['gear'], '피해 50% 흡수, 내구도 60.', { dur: 60, absorb: 0.5 }),
  I('vest2', '군용 방탄복', 'armor', 5, 45000, 3, 'vest', '#4a5a3a', ['gear'], '피해 65% 흡수, 내구도 120.', { dur: 120, absorb: 0.65 }),
  I('bag1', '작은 가방', 'bag', 3, 6000, 0, 'bag', '#6a5a40', ['gear'], '가방 칸 +8.', { cap: 8 }),
  I('bag2', '등산 배낭', 'bag', 4, 16000, 1, 'bag', '#a04a2a', ['gear'], '가방 칸 +14.', { cap: 14 }),
  I('bag3', '군용 배낭', 'bag', 5, 38000, 2, 'bag', '#4a5a3a', ['gear'], '가방 칸 +22.', { cap: 22 }),
  // 소모품 (파우치: 칸을 차지하지 않음)
  I('9mm', '9mm 탄', 'cons', 0, 70, 0, 'ammo', '#c8a040', ['ammo'], '권총탄.', { pack: 24, cap: 120 }),
  I('shell', '산탄', 'cons', 0, 260, 0, 'shell', '#c03020', ['ammo'], '12게이지 산탄.', { pack: 8, cap: 40 }),
  I('762', '7.62mm 탄', 'cons', 0, 160, 1, 'ammo', '#a87830', ['ammo'], 'AK-47·저격소총 탄.', { pack: 30, cap: 150 }),
  I('belt', '탄띠', 'cons', 0, 70, 2, 'belt', '#8a7030', ['ammo'], '미니건 탄띠.', { pack: 100, cap: 400 }),
  I('357', '.357 탄', 'cons', 0, 300, 1, 'ammo', '#d0b060', ['ammo'], '리볼버 탄.', { pack: 12, cap: 60 }),
  I('bolt', '석궁 화살', 'cons', 0, 500, 1, 'bolt', '#a08050', ['ammo'], '다시 쓸 수는 없다.', { pack: 6, cap: 30 }),
  I('40mm', '40mm 유탄', 'cons', 0, 4000, 3, 'grenade', '#4a5a32', ['ammo'], '유탄발사기 탄.', { pack: 2, cap: 10 }),
  I('gas', '화염 연료', 'cons', 0, 40, 3, 'gascan', '#c03020', ['ammo'], '화염방사기 연료.', { pack: 60, cap: 300 }),
  I('bandage', '붕대', 'cons', 0, 1500, 0, 'bandage', '#e8e0d0', ['med'], '[Q] 체력 +25.', { pack: 1, cap: 6 }),
  I('medkit', '구급상자', 'cons', 0, 6000, 1, 'medkit', '#e8e8e0', ['med'], '[H] 체력 +60.', { pack: 1, cap: 3 }),
  I('battery', '건전지', 'cons', 0, 1200, 0, 'battery', '#d8b020', ['cons'], '[B] 손전등 100%.', { pack: 1, cap: 4 }),
].map(i => [i.id, i]));
export const CONS = ['9mm', 'shell', '762', 'belt', '357', 'bolt', '40mm', 'gas', 'bandage', 'medkit', 'battery'];
export const AMMO_OF = { pistol: '9mm', shotgun: 'shell', ak: '762', sniper: '762', minigun: 'belt', revolver: '357', smg: '9mm', crossbow: 'bolt', launcher: '40mm', flamer: 'gas' };
const MAG = { pistol: 12, shotgun: 6, ak: 30, sniper: 5, revolver: 6, smg: 32, crossbow: 1, launcher: 1 };

// ───────── 아이콘 (12×12 픽셀) ─────────
// k 외곽선 a 본색 b 어두운 본색 c 밝은 본색 w 흰색 g 회색 d 진회색 y 금색 r 빨강 n 갈색 e 초록 u 파랑 s 강철
const ICON = {
  can: ['............', '...kkkkkk...', '..kggggggk..', '..kaaaaaak..', '..kawwwwak..', '..kawrrwak..', '..kawwwwak..', '..kaaaaaak..', '..kbbbbbbk..', '..kggggggk..', '...kkkkkk...', '............'],
  bottle: ['.....kk.....', '.....kk.....', '....kwwk....', '....kccak...', '...kaccaak..', '...kacwwak..', '...kacwwak..', '...kaccaak..', '...kaaaaak..', '...kbbbbbk..', '...kkkkkkk..', '............'],
  pack: ['............', '............', '...kkkkkk...', '...kwwwwk...', '..kaaaaaak..', '..kaarraak..', '..kaarraak..', '..kaaaaaak..', '..kaaaaaak..', '..kbbbbbbk..', '..kkkkkkkk..', '............'],
  lighter: ['............', '.....yy.....', '....yry.....', '....kgk.....', '....kggk....', '...kaaak....', '...kacak....', '...kacak....', '...kaaak....', '...kbbbk....', '...kkkkk....', '............'],
  coil: ['............', '....kkkk....', '..kkaaaakk..', '.kaacccaak..', '.kakkbbkkak.', 'kak.kbbk.ak.', 'kak.kbbk.ak.', '.kakkbbkkak.', '.kaacccaak..', '..kkaaaakk.a', '....kkkk..aa', '...........a'],
  bolt: ['............', '..kkkk......', '.kaccak.....', '.kakkak.....', '.kaccak.....', '..kkkkk.....', '....kgk.....', '....kgkkkk..', '....kgkcak..', '....kgkkak..', '.....kkcak..', '......kkkk..'],
  tape: ['............', '....kkkk....', '..kkaaaakk..', '.kaacccaak..', '.kack..kcak.', 'kack....kcak', 'kack....kcak', '.kack..kcak.', '.kaacccaak..', '..kkbbbbkk..', '....kkkk....', '............'],
  pills: ['............', '...kkkkkk...', '...krrrrk...', '...kkkkkk...', '..kwwwwwwk..', '..kwaaaawk..', '..kwaaaawk..', '..kwwwwwwk..', '..kwwwwwwk..', '..kggggggk..', '..kkkkkkkk..', '............'],
  doll: ['............', '....kkkk....', '...kaaaak...', '...kkawkk...', '...kaaaak...', '....krrk....', '..kkaaaakk..', '.kakaaaakak.', '...kaaaak...', '...kbkkbk...', '...kbk.kbk..', '...kk...kk..'],
  toolbox: ['............', '....kkkk....', '....k..k....', '.kkkkkkkkkk.', '.kccccccccк.'.replace('к', 'k'), '.kaaaaaaaak.', '.kaaagaaaak.', '.kkkkkkkkkk.', '.kaaaaaaaak.', '.kbbbbbbbbk.', '.kkkkkkkkkk.', '............'],
  jerry: ['............', '.kkk.kkkk...', '.kgk.k..k...', '.kkkkkkkkk..', '.kaaaaaaak..', '.kakaaakak..', '.kaakakaak..', '.kaaakaaak..', '.kaakakaak..', '.kakaaakak..', '.kbbbbbbbk..', '.kkkkkkkkk..'],
  phone: ['............', '...kkkkkk...', '...kaaaak...', '...kuuuuk...', '...kucuuk...', '...kuuuuk...', '...kuuuck...', '...kuuuuk...', '...kaaaak...', '...kagaak...', '...kkkkkk...', '............'],
  syringe: ['...........k', '..........k.', '.........k..', '....kkkkk...', '...kwaaawk..', '..kwaaawk...', '.kwaaawk....', 'kgwwwwk.....', 'kggkkk......', '.kgk........', '..k.........', '............'],
  skull: ['............', '...kkkkkk...', '..kaaaaaak..', '.kaaaaaaaak.', '.kakkaakkak.', '.kakkaakkak.', '.kaaakkaaak.', '..kaaaaaak..', '...kakakak..', '...kkkkkk...', '............', '............'],
  camera: ['............', '....kkkk....', '.kkkkggkkkk.', '.kaaaaaaaak.', '.kaakkkkaak.', '.kaakuukaak.', '.kaakucкaak.'.replace('к', 'k'), '.kaakkkkaak.', '.kaaaaaaaak.', '.kbbbbbbbbk.', '.kkkkkkkkkk.', '............'],
  watch: ['....kkkk....', '....kddk....', '....kddk....', '...kkkkkk...', '..kaaaaaak..', '..kawwwwak..', '..kawkwwak..', '..kawwkwak..', '..kaaaaaak..', '...kkkkkk...', '....kddk....', '....kkkk....'],
  key: ['............', '..kkkk......', '.kaaaak.....', '.kakkak.....', '.kaaaak.....', '..kkaakkkkk.', '....kaaaaaak', '....kkkkakak', '........kkkk', '............', '............', '............'],
  bloodbag: ['....kkkk....', '....kwwk....', '...kkkkkk...', '..kaaaaaak..', '..kacaaaak..', '..kacawwak..', '..kaaawwak..', '..kaaaaaak..', '..kbaaaabk..', '...kbbbbk...', '....kkkk....', '.....kk.....'],
  ring: ['............', '.....kk.....', '....kuuk....', '....kcuk....', '...kkkkkk...', '..kaak.kaak.'.slice(0, 12), '..kak...kak.', '..kak...kak.', '..kaak.kaak.', '...kaaaaak..', '....kkkkk...', '............'],
  necklace: ['.kk......kk.', 'ka.k....k.ak', 'k.a.k..k.a.k', '.k.a.kk.a.k.', '..k.a..a.k..', '...k.aa.k...', '....kkkk....', '....kuuk....', '...kcuuuk...', '...kuuuuk...', '....kuuk....', '.....kk.....'],
  hdd: ['............', '.kkkkkkkkkk.', '.kaaaaaaaak.', '.kakkkkkaak.', '.kakggggkak.', '.kakgkkgkak.', '.kakggggkak.', '.kakkkkkaak.', '.kaaaaaaaak.', '.kaayyyyaak.', '.kkkkkkkkkk.', '............'],
  radio: ['.........k..', '.........k..', '.........k..', '..kkkkkkkkk.', '..kaaaaaaak.', '..kakkkkkak.', '..kakuuukak.', '..kakkkkkak.', '..kagagagak.', '..kaagagaak.', '..kkkkkkkkk.', '............'],
  gpu: ['............', 'kkkkkkkkkkkk', 'kaaaaaaaaaak', 'kakkkkakkkak', 'kakgdgakgdgk'.slice(0, 11) + 'k', 'kakdgdakdgdk'.slice(0, 11) + 'k', 'kakkkkakkkak', 'kaaaaaaaaaak', 'kkkkkkkkkkkk', '.yyyyyyy....', '............', '............'],
  docs: ['............', '.kkkkk......', '.kaaaakkkkk.', '.kaaaaaaaak.', '.kawwwwwwak.', '.kawkkkkwak.', '.kawwwwwwak.', '.kawkkkwwak.', '.kawrrwwwak.', '.kaaaaaaaak.', '.kkkkkkkkkk.', '............'],
  lantern: ['.....kk.....', '....k..k....', '...kkkkkk...', '...kbbbbk...', '..kyccccyk..', '..kcywwyck..', '..kcwyywck..', '..kcywwyck..', '..kyccccyk..', '...kbbbbk...', '...kkkkkk...', '............'],
  goldbar: ['............', '............', '............', '....kkkkkk..', '...kccccak..', '..kcccccaak.', '.kkkkkkkaak.', '.kaaaaaakak.', '.kaaaaaakk..', '.kbbbbbbk...', '.kkkkkkkk...', '............'],
  gem: ['............', '...kkkkkk...', '..kcwcacak..', '.kcwccaacak.', 'kkkkkkkkkkkk', '.kcaaaaaabk.', '..kcaaaabk..', '...kcaabk...', '....kcbk....', '.....kk.....', '............', '............'],
  vial: ['.....kk.....', '....kggk....', '....kkkk....', '....kwwk....', '...kwaawk...', '...kacaak...', '..kaccaaak..', '..kacaaaak..', '..kaaaaaak..', '..kbaaaabk..', '...kkkkkk...', '............'],
  note: ['............', '..kkkkkkk...', '..kaaaaakk..', '..kakkkaak..', '..kaaaaaak..', '..kakkkkak..', '..kaaaaaak..', '..kakkkkak..', '..kaaaaaak..', '..kakkkaak..', '..kkkkkkkk..', '............'],
  vest: ['............', '..kkk..kkk..', '..kak..kak..', '.kaakkkkaak.', '.kaaaaaaaak.', '.kacaaaacak.', '.kaaaaaaaak.', '.kakkkkkkak.', '.kaaaaaaaak.', '.kaaaaaaaak.', '.kkkkkkkkkk.', '............'],
  bag: ['............', '....kkkk....', '...k....k...', '..kkkkkkkk..', '.kaaaaaaaak.', '.kacaaaaaak.', '.kakkkkkkak.', '.kakbbbbkak.', '.kakkkkkkak.', '.kaaaaaaaak.', '.kkkkkkkkkk.', '............'],
  ammo: ['............', '.y..y..y....', 'kyykyykyyk..', 'kyykyykyyk..', 'kaakaakaak..', 'kaakaakaak..', 'kaakaakaak..', 'kaakaakaak..', 'kbbkbbkbbk..', 'kkkkkkkkkk..', '............', '............'],
  shell: ['............', '..kkk.kkk...', '.kaaakaaak..', '.kacakacak..', '.kaaakaaak..', '.kaaakaaak..', '.kaaakaaak..', '.kyyykyyyk..', '.kyyykyyyk..', '..kkk.kkk...', '............', '............'],
  belt: ['............', 'kkkkkkkkkkkk', 'kyykyykyykyy', 'kaakaakaakaa', 'kaakaakaakaa', 'kddkddkddkdd', 'kkkkkkkkkkkk', '............', '............', '............', '............', '............'],
  bandage: ['............', '............', '...kkkkkk...', '..kwwwwwwk..', '.kwgwwwwwwk.', '.kwwkkkkwwk.', '.kwwkggkwwk.', '.kwwkkkkwwk.', '.kwwwwwwwwk.', '..kwwwwwwkww', '...kkkkkk.ww', '............'],
  medkit: ['............', '....kkkk....', '....k..k....', '.kkkkkkkkkk.', '.kwwwwwwwwk.', '.kwwwrrwwwk.', '.kwwrrrrwwk.', '.kwwwrrwwwk.', '.kwwwwwwwwk.', '.kggggggggk.', '.kkkkkkkkkk.', '............'],
  battery: ['............', '.....kk.....', '....kggk....', '...kkkkkk...', '...kaaaak...', '...kacaak...', '...kacaak...', '...kddddk...', '...kddddk...', '...kddddk...', '...kkkkkk...', '............'],
  sword: ['..........ks', '.........ksw', '........ksw.', '.......ksw..', '......ksw...', '.....ksw....', '..y.ksw.....', '...yswk.....', '...nyy......', '..nn..y.....', '.nn.........', 'kn..........'],
  pistol: ['............', '............', '..kkkkkkkkk.', '..kaaaaaaaak', '..kccccccck.', '..kkkkakkkk.', '.....kaak...', '....kaank...', '....kannk...', '....knnk....', '....kkk.....', '............'],
  shotgun: ['............', '...........k', '..........kd', '.........kdk', '........kdk.', '.......kndk.', '......knnk..', '.....kdkk...', '....kdk.....', '...nnk......', '..nnk.......', '.nnk........'],
  rifle: ['...........k', '..........kd', '.........kdk', '........kdk.', '.......ndk..', '......nnk...', '.....kddk...', '....kdkddk..', '...knk.kdk..', '..nnk...kk..', '.nnk........', 'nnk.........'],
  sniper: ['...........k', '..........kd', '.........kdk', '......kkkdk.', '.....kdddk..', '......kkk...', '.....kddk...', '....kdk.....', '...nnk......', '..nnk.......', '.nnk........', 'nnk.........'],
  axe: ['....kkkk....', '...kaaaak...', '..kaccaawk..', '..kaaaaawk..', '...kkknkk...', '.....kn.....', '.....kn.....', '.....kn.....', '.....kn.....', '.....kn.....', '.....kn.....', '.....kk.....'],
  revolver: ['............', '............', '.kkkkkkkkkk.', 'ksssssggggk.', '.kkkkkgggk..', '.....kgdgk..', '.....kkkkk..', '......knnk..', '.....knnk...', '....knnk....', '....kkk.....', '............'],
  smg: ['............', '............', '.kkkkkkkkkkk', 'kddddddddddk', '.kkkddkdkkk.', '...kdk.kdk..', '...kdk.kk...', '...kdk......', '...kdk......', '...kkk......', '............', '............'],
  crossbow: ['............', 'kk.......kk.', '.kk.....kk..', '..kk...kk...', '...kkwkk....', 'knnnnnnnnnnk', '.kkkkwkkkkk.', '....kk......', '...knk......', '..knk.......', '..kk........', '............'],
  launcher: ['............', '............', '.kkkkkkkk...', 'kaaaaaaaakk.', 'kddddddaakdk', 'kaaaaaaaakdk', '.kkkkkkkkkk.', '.....knk.knk', '.....kk..knk', '.........kk.', '............', '............'],
  flamer: ['............', '..kkk.......', '.krrrk......', '.krrrkkkkkkk', '.krrrkddddds', '.krrrkkkkkkk', '.krrrk.kdk..', '.krrrk.kdk..', '..kkk..kkk..', '............', '............', '............'],
  bolt: ['............', '..........ks', '.........ks.', '........kn..', '.......kn...', '......kn....', '.....kn.....', '....kn......', '..rkn.......', '.rrk........', '..r.........', '............'],
  grenade: ['............', '....kkkk....', '...kyyyyk...', '...kyyyyk...', '..kaaaaaak..', '..kaccaaak..', '..kaccaaak..', '..kaaaaaak..', '..kbbbbbbk..', '...kkkkkk...', '............', '............'],
  gascan: ['............', '......kkk...', '.....kgk....', '..kkkkkkkk..', '..kaaaaaak..', '..kaccaaak..', '..kawwwwak..', '..kaaaaaak..', '..kaaaaaak..', '..kbbbbbbk..', '..kkkkkkkk..', '............'],
  minigun: ['............', '.kkkkkkkk...', 'kddddddddkk.', 'kgggggggkddk', 'kddddddddkdk', 'kgggggggkddk', 'kddddddddkk.', '.kkkkkkkkdk.', '........kdk.', '.......knnk.', '........kk..', '............'],
};
const shade = (hex, k) => { const n = parseInt(hex.slice(1), 16); const c = [n >> 16, (n >> 8) & 255, n & 255].map(v => Math.max(0, Math.min(255, Math.round(v * k)))); return `rgb(${c})`; };
const FIX = { k: '#0c0a08', w: '#ece6d8', g: '#8a8a88', d: '#3a3a3e', y: '#e8c040', r: '#c02020', n: '#6a4a2a', e: '#3a8a3a', u: '#4080d0', s: '#c8ccd4' };
const iconCache = {};
export function iconURL(id) {
  if (iconCache[id]) return iconCache[id];
  const it = ITEMS[id], rows = ICON[it.icon] || ICON.note;
  const c = document.createElement('canvas'); c.width = c.height = 12;
  const x = c.getContext('2d');
  const pal = { ...FIX, a: it.col, b: shade(it.col, 0.6), c: shade(it.col, 1.45) };
  rows.forEach((row, y) => { for (let i = 0; i < 12; i++) { const ch = row[i]; if (!ch || ch === '.') continue; x.fillStyle = pal[ch] || '#f0f'; x.fillRect(i, y, 1, 1); } });
  return (iconCache[id] = c.toDataURL());
}

// ───────── 인스턴스 ─────────
export function inst(id, extra = {}) {
  const it = ITEMS[id], o = { id, ...extra };
  if (it.cat === 'cons' && o.n == null) o.n = it.pack;
  if (it.cat === 'armor' && o.dur == null) o.dur = it.dur;
  if (it.cat === 'weapon' && o.mag == null) o.mag = 0;
  return o;
}
export function valueOf(o) {
  const it = ITEMS[o.id];
  if (it.cat === 'cons') return it.value * (o.n || 1);
  if (it.cat === 'armor') return Math.round(it.value * (0.3 + 0.7 * (o.dur ?? it.dur) / it.dur));
  return it.value;
}
export const sizeOf = o => ITEMS[o.id].size;
export const won = v => `₩${Math.round(v).toLocaleString('ko-KR')}`;

// ───────── 작전 지역 ─────────
export const ZONES = [
  { id: 'crypt', name: '버려진 지하 묘지', floor: 2, tier: 1, time: 900, boss: 0.15, desc: '좀비 몇 마리와 녹슨 상자들. 처음이라면 여기부터.' },
  { id: 'fungal', name: '곰팡이 하수도', floor: 6, tier: 2, time: 900, boss: 0.3, desc: '구토자가 산을 뱉는다. 의약품이 많이 나온다.' },
  { id: 'frost', name: '냉동 저장고', floor: 10, tier: 3, time: 960, boss: 0.4, desc: '질주자 떼. 전자 장비와 무기 보관함이 있다.' },
  { id: 'infernal', name: '소각로', floor: 14, tier: 4, time: 1020, boss: 0.5, desc: '도살자가 돌아다닌다. 금고에 귀중품이 잠들어 있다.' },
  { id: 'void', name: '공허', floor: 19, tier: 5, time: 1200, boss: 0.85, desc: '그림자들과 그것. 심연의 등불은 여기에 있다.' },
];

// ───────── 상자 종류와 전리품 ─────────
export const CONTAINERS = {
  crate: { name: '나무 상자', n: [1, 3], pool: { food: 3, junk: 3, tools: 3, ammo: 3, cons: 2, med: 1 } },
  cabinet: { name: '철제 캐비닛', n: [2, 4], pool: { tech: 3, tools: 3, junk: 2, ammo: 2, valuable: 1, key: 0.6, intel: 0.5 } },
  chest: { name: '군용 보급 상자', n: [3, 5], pool: { ammo: 4, weapon: 1.6, gear: 1.8, med: 2, cons: 2, tech: 1, intel: 0.5 } },
  medbox: { name: '의료 캐비닛', n: [2, 4], pool: { med: 4, medcons: 4 } },
  locker: { name: '무기 보관함', n: [3, 5], pool: { weapon: 2.5, ammo: 4, gear: 2 } },
  safe: { name: '금고', n: [3, 5], pool: { valuable: 5, intel: 2, tech: 1 }, lock: true, bonus: 1 },
  body: { name: '탐사대원의 시신', n: [1, 3], pool: { junk: 2, valuable: 1, ammo: 2, cons: 2, key: 0.6, food: 1 }, note: true },
  corpse: { name: '좀비 시체', n: [0, 2], pool: { junk: 2, food: 1, cons: 1.5, valuable: 0.6, med: 0.5 } },
  boss: { name: '거대한 시체', n: [5, 7], pool: { weapon: 1.5, valuable: 3, intel: 2, gear: 1.5, ammo: 2 }, bonus: 2 },
  pile: { name: '바닥', n: [0, 0], pool: {} },
};
const RW = [60, 28, 10, 4, 1.2];
function rollRarity(tier, bonus = 0) {
  const w = RW.map((v, r) => v * (1 + (tier - 1 + bonus) * r * 0.8) * (r < bonus ? 0.2 : 1));
  let s = w.reduce((a, b) => a + b) * Math.random();
  for (let r = 0; r < w.length; r++) if ((s -= w[r]) <= 0) return r;
  return 0;
}
const byTag = {};
for (const it of Object.values(ITEMS)) for (const t of it.tags) (byTag[t] ??= []).push(it);
byTag.cons = ['bandage', 'battery', '9mm'].map(k => ITEMS[k]);
byTag.medcons = ['bandage', 'bandage', 'medkit'].map(k => ITEMS[k]);
function pickTag(pool) {
  const e = Object.entries(pool);
  let s = e.reduce((a, [, w]) => a + w, 0) * Math.random();
  for (const [t, w] of e) if ((s -= w) <= 0) return t;
  return e[0][0];
}
export function rollLoot(kind, tier) {
  const C = CONTAINERS[kind], out = [];
  const n = C.n[0] + Math.floor(Math.random() * (C.n[1] - C.n[0] + 1 + (tier >= 4 ? 1 : 0)));
  for (let i = 0; i < n; i++) {
    const tag = pickTag(C.pool), list = byTag[tag] || [];
    if (!list.length) continue;
    const r = rollRarity(tier, C.bonus || 0);
    let cand = list.filter(it => it.r === r);
    for (let k = r; !cand.length && k >= 0; k--) cand = list.filter(it => it.r === k);
    if (!cand.length) cand = list;
    const it = cand[Math.floor(Math.random() * cand.length)];
    const o = inst(it.id);
    if (it.cat === 'cons') o.n = Math.max(1, Math.round(it.pack * (0.5 + Math.random() * 0.8)));
    if (it.cat === 'weapon') o.mag = Math.min(MAG[it.id] || 0, Math.floor(Math.random() * 6));
    if (it.cat === 'armor') o.dur = Math.round(it.dur * (0.4 + Math.random() * 0.6));
    out.push(o);
  }
  if (C.note) out.unshift(inst('note'));
  return out;
}

// ───────── 상인 ─────────
export const TRADER = [
  ['9mm', 1], ['shell', 1], ['762', 1], ['belt', 1], ['bandage', 1], ['medkit', 1], ['battery', 1],
  ['357', 2], ['bolt', 2], ['40mm', 4], ['gas', 4],
  ['sword', 1], ['axe', 1], ['pistol', 1], ['revolver', 2], ['smg', 2], ['shotgun', 1], ['crossbow', 2], ['ak', 2], ['sniper', 3], ['launcher', 4], ['minigun', 4], ['flamer', 5],
  ['vest1', 1], ['vest2', 3], ['bag1', 1], ['bag2', 1], ['bag3', 2], ['key', 2],
].map(([id, unlock]) => ({ id, unlock, price: Math.round(valueOf(inst(id)) * 1.6 / 100) * 100 }));
export const sellPrice = o => Math.round(valueOf(o) * 0.85);
