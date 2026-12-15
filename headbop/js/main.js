// 앱 시작: 로딩 → 로그인/회원가입 → 메인
import { initRouter, screens, go, h } from './ui.js';
import { loadingScreen } from './screens/loading.js';
import { authScreen } from './screens/auth.js';
import { homeScreen, settingsScreen, howtoScreen } from './screens/home.js';
import { editorScreen } from './screens/editor.js';
import { shortsScreen, watchScreen, channelScreen, subsScreen, uploadScreen } from './screens/social.js';
import { me, openDB, seedDemo, applyTheme } from './store.js';
import { getWarp, demoImage, resolveProject, thumbOf } from './engine.js';

Object.assign(screens, { auth: authScreen, home: homeScreen, settings: settingsScreen, howto: howtoScreen, editor: editorScreen, shorts: shortsScreen, watch: watchScreen, channel: channelScreen, subs: subsScreen, upload: uploadScreen });
applyTheme();
const app = document.getElementById('app');
initRouter(app);
history.replaceState(null, '');
history.pushState(null, '');

const wait = ms => new Promise(r => setTimeout(r, ms));
const tasks = [
  { label: '저장소 여는 중', run: () => openDB() },
  { label: '애니메이션 엔진 예열 중', run: async () => { getWarp(); await wait(200); } },
  { label: 'AI 박자 분석기 준비 중', run: () => wait(350) },
  { label: '캐릭터 그리는 중', w: 2, run: async () => { for (const [s, p] of [[11, 0], [12, 0], [21, 1], [22, 1], [31, 2], [32, 2], [41, 3], [42, 3]]) { demoImage(s, p); await wait(30); } } },
  { label: '데모 채널 불러오는 중', w: 2, run: () => seedDemo(async proj => thumbOf(await resolveProject(proj))) },
  { label: '스튜디오 세팅 중', run: () => wait(250) },
];
screens.loading = () => loadingScreen({ tasks, onDone: () => go(me() ? 'home' : 'auth', {}, { root: true }) });
go('loading', {}, { root: true });

window.addEventListener('unhandledrejection', e => console.warn('unhandled', e.reason));
export { h };
