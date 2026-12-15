// 헤드밥 AI (기기 안에서 동작): 자연어 요청 → 애니메이션 설정 변경
import { DEFAULT_PARAMS, clamp } from './engine.js';

const GENRES = [
  [/힙합|랩|hip ?hop|붐뱁/i, '힙합', { bpm: 92, style: 'swing', bounce: .75, tilt: .45, snap: .65, hands: .6 }],
  [/케이팝|k-?pop|아이돌|댄스|dance/i, '케이팝 댄스', { bpm: 122, style: 'double', bounce: .6, tilt: .3, snap: .75, hands: .75 }],
  [/발라드|ballad|감성/i, '발라드', { bpm: 70, style: 'steady', bounce: .3, tilt: .35, snap: .2, hands: .2 }],
  [/락|록|rock|메탈|metal|헤드뱅/i, '락', { bpm: 150, style: 'steady', bounce: .95, tilt: .2, snap: .9, hands: .7 }],
  [/로파이|lo-?fi|칠|chill|공부/i, '로파이', { bpm: 80, style: 'steady', bounce: .4, tilt: .5, snap: .3, hands: .3 }],
  [/edm|클럽|club|하우스|house|테크노/i, 'EDM', { bpm: 128, style: 'double', bounce: .7, tilt: .25, snap: .85, hands: .8 }],
  [/재즈|jazz|스윙재즈/i, '재즈', { bpm: 112, style: 'swing', bounce: .45, tilt: .55, snap: .35, hands: .4 }],
  [/레게|reggae|라틴|latin/i, '레게', { bpm: 86, style: 'side', bounce: .45, tilt: .55, snap: .4, hands: .5 }],
  [/트로트|뽕짝/i, '트로트', { bpm: 130, style: 'side', bounce: .55, tilt: .6, snap: .6, hands: .7 }],
];
const NAMES = { bpm: '템포', bounce: '끄덕임 크기', tilt: '기울기', hands: '손 움직임', snap: '박자감(스냅)', style: '스타일', wholeBody: '온몸', drum: '드럼', playing: '재생' };
const STYLE_KO = { steady: '기본', double: '더블', swing: '스윙', side: '좌우' };
export function fmtVal(k, v) {
  if (k === 'bpm') return Math.round(v) + ' BPM';
  if (k === 'style') return STYLE_KO[v];
  if (typeof v === 'boolean') return v ? '켜짐' : '꺼짐';
  return Math.round(v * 100) + '%';
}
export const paramName = k => NAMES[k];

export function interpret(text, cur, ctx = {}) {
  const t = text.toLowerCase().replace(/\s+/g, ' ');
  const ch = {}, actions = [], notes = [];
  const amt = /엄청|완전|많이|진짜|매우|아주|최대|미친|격하/.test(t) ? 2 : /조금|살짝|약간|좀/.test(t) ? .5 : 1;
  const set = (k, v) => { ch[k] = typeof v === 'number' && k !== 'bpm' ? clamp(+v.toFixed(2)) : v; };
  const add = (k, d) => set(k, k === 'bpm' ? clamp(Math.round((ch.bpm ?? cur.bpm) + d), 50, 200) : (ch[k] ?? cur[k]) + d);
  const neg = /(않|안 ?|말고|빼|없이|그만|멈|끄|꺼)/;

  if (/초기화|리셋|reset|처음(으로|부터)/.test(t)) { Object.assign(ch, { ...DEFAULT_PARAMS }); notes.push('처음 설정으로 되돌렸어요.'); }
  if (/랜덤|아무거나|추천|알아서|맘대로|마음대로|random/.test(t)) {
    const g = GENRES[(Math.random() * GENRES.length) | 0]; Object.assign(ch, g[2]); ch.bpm += ((Math.random() * 10) | 0) - 5; notes.push(`'${g[1]}' 느낌을 골라봤어요.`);
  }
  for (const [re, name, p] of GENRES) if (re.test(t)) { Object.assign(ch, p); notes.push(`${name} 스타일로 맞췄어요.`); break; }

  const num = t.match(/(\d{2,3})\s*(bpm|비피엠|템포)?/);
  if (num && (num[2] || /템포|속도|박자|bpm/.test(t))) set('bpm', clamp(+num[1], 50, 200));
  const pct = (re) => { const m = t.match(re); return m ? clamp(+m[2] / 100) : null; };
  const pb = pct(/(바운스|끄덕|들썩|bounce)\D{0,4}(\d{1,3})\s*%?/); if (pb != null) set('bounce', pb);
  const pt = pct(/(기울|틸트|tilt)\D{0,4}(\d{1,3})\s*%?/); if (pt != null) set('tilt', pt);
  const ph = pct(/(손|hands?)\D{0,4}(\d{1,3})\s*%/); if (ph != null) set('hands', ph);
  const ps = pct(/(스냅|snap|박자감)\D{0,4}(\d{1,3})\s*%?/); if (ps != null) set('snap', ps);

  if (ch.bpm == null) {
    if (/빠르|빨리|빠른|업템포|신나|흥겹|fast|faster/.test(t)) add('bpm', 14 * amt);
    else if (/느리|천천|느린|잔잔|차분|slow|여유/.test(t)) add('bpm', -14 * amt);
  }
  if (/신나|흥겹|파워|에너지/.test(t)) add('bounce', .12 * amt);
  if (/슬프|우울|졸린|나른/.test(t)) { add('bpm', -10); add('bounce', -.15); set('snap', .2); }
  if (/귀엽|깜찍|cute/.test(t)) { add('tilt', .2); set('snap', .35); if (!ch.style) set('style', 'side'); }
  if (/멋있|멋지|간지|시크|cool/.test(t)) { add('snap', .2 * amt); add('tilt', -.1); }

  if (pb == null) {
    if (/크게|세게|격하|강하게|과격|헤드뱅|미친듯|크게 끄덕|확실하게/.test(t)) add('bounce', .2 * amt);
    else if (/작게|약하게|가볍게|은은|살짝 끄덕|조금만/.test(t)) add('bounce', -.2 * amt);
  }
  if (pt == null) {
    if (/기울(이지|게 하지)|기울기 ?(빼|없|0)|똑바로/.test(t)) set('tilt', 0);
    else if (/갸웃|기울|까딱|고개를 ?옆|삐딱/.test(t)) add('tilt', .2 * amt);
  }
  if (ph == null && /손/.test(t)) {
    if (/손(은|을|도)? ?(가만|고정|움직이지|빼|멈|그대로)/.test(t)) set('hands', 0);
    else if (/손(도|을|이)? ?(흔들|움직|같이|많이|크게|올려|박수)/.test(t)) add('hands', .25 * amt);
  }
  if (ps == null) {
    if (/딱딱|절도|끊어|칼같|각지|정확|로봇|snap/.test(t)) add('snap', .25 * amt);
    else if (/부드럽|물 ?흐르|자연스럽|스무스|smooth|유연/.test(t)) add('snap', -.25 * amt);
  }

  if (/두 ?번|더블|두배|double|8비트|빠른 박/.test(t)) set('style', 'double');
  else if (/스윙|swing|그루브|groove|리듬 ?타/.test(t)) set('style', 'swing');
  else if (/좌우|양옆|옆으로|흔들흔들|사이드|side|왔다 ?갔다/.test(t)) set('style', 'side');
  else if (/기본|정박|일정|steady|평범|위아래/.test(t)) set('style', 'steady');

  if (/온몸|전신|몸 ?전체|몸도|whole/.test(t)) set('wholeBody', !neg.test(t.split(/온몸|전신|몸 ?전체|몸도/)[1] || ''));
  if (/머리만|고개만|얼굴만|목만/.test(t)) set('wholeBody', false);
  if (/드럼|비트 ?(넣|켜|추가)|drum|북소리/.test(t)) set('drum', !/드럼[^,.]{0,6}(꺼|빼|없|끄|그만|off)/.test(t));
  if (/멈춰|멈추|정지|스톱|stop|그만 ?움직/.test(t)) set('playing', false);
  else if (/재생|시작|play|움직여|틀어/.test(t)) set('playing', true);

  if (/노래|음악|박자|비트/.test(t) && /맞춰|맞게|싱크|sync|분석|자동/.test(t)) actions.push('sync');
  if (/(얼굴|머리|손).{0,6}(찾|인식|위치|감지)|자동 ?(인식|위치)/.test(t)) actions.push('detect');
  if (/녹화|영상 ?저장|동영상 ?만들|다운로드/.test(t)) actions.push('record');
  if (/게시|올려|업로드|포스팅/.test(t)) actions.push('post');
  if (/사진 ?(선택|바꿔|골라|올리)/.test(t)) actions.push('photo');
  if (/노래 ?(추가|넣|골라|선택)/.test(t)) actions.push('song');

  for (const k of Object.keys(ch)) if (ch[k] === cur[k]) delete ch[k];
  const understood = Object.keys(ch).length > 0 || actions.length > 0 || notes.length > 0;
  let reply;
  if (/안녕|하이|hello|hi\b|반가/.test(t) && !understood) reply = '안녕하세요! 원하는 헤드밥 느낌을 말해주세요. 장르, 템포, 움직임 크기, 손 움직임까지 말로 다 바꿀 수 있어요.';
  else if (/뭐|어떻게|도움|help|기능|할 수 있/.test(t) && !understood) reply = '이런 걸 할 수 있어요.\n- 장르: 힙합, 케이팝, 락, 로파이, 재즈, EDM\n- 템포: "120 BPM", "더 빠르게"\n- 움직임: "크게 끄덕", "좌우로 흔들어", "손은 가만히"\n- 느낌: "딱딱 끊어서", "부드럽게"\n- 작업: "노래 박자에 맞춰줘", "얼굴 위치 찾아줘", "녹화해줘"';
  else if (!understood) reply = '정확히 이해하지 못했어요. 예를 들어 "힙합 느낌으로 크게 끄덕이게" 또는 "120 BPM으로 좌우로 흔들어줘" 처럼 말해 주세요.';
  else {
    const lines = Object.keys(ch).map(k => `${NAMES[k]}: ${fmtVal(k, cur[k])} → ${fmtVal(k, ch[k])}`);
    const head = notes.length ? notes.join(' ') : ['요청대로 헤드밥을 다시 만들었어요.', '좋아요, 이렇게 바꿨어요.', '완성! 미리보기에서 확인해보세요.'][(Math.random() * 3) | 0];
    reply = head + (lines.length ? '\n' + lines.map(l => '- ' + l).join('\n') : '');
  }
  return { changes: ch, actions, reply, understood };
}
export const SUGGEST = ['힙합 느낌으로 크게 끄덕', '120 BPM 좌우로 흔들어줘', '부드럽고 잔잔하게', '케이팝 댄스처럼', '노래 박자에 맞춰줘', '얼굴 위치 찾아줘', '손은 가만히', '드럼 넣고 락 템포로', '알아서 추천해줘'];
