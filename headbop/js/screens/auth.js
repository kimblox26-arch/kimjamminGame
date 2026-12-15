// 로그인 / 회원가입
import { h, $, $$, go, toast } from '../ui.js';
import { icon, mascot } from '../icons.js';
import { login, signup, guest } from '../store.js';

export function authScreen({ tab = 'login' } = {}) {
  const el = h(`<div class="auth">
    <div class="auth-deco"><span class="blob b1"></span><span class="blob b2"></span><span class="blob b3"></span>
      <svg class="auth-wave" viewBox="0 0 400 80" preserveAspectRatio="none"><path d="M0 40 Q50 0 100 40 T200 40 T300 40 T400 40 V80 H0z"/></svg></div>
    <div class="auth-top">${mascot('bob small')}<h1 class="logo-txt">HEADBOP</h1><p>사진 한 장으로 비트에 맞춰 끄덕이는 영상을 만들어요</p></div>
    <div class="auth-card">
      <div class="seg tabs"><button data-t="login">로그인</button><button data-t="signup">회원가입</button><i class="seg-ind"></i></div>
      <form class="auth-form" novalidate>
        <label class="fld only-signup"><span>${icon('user', 18)}</span><input name="name" placeholder="닉네임" autocomplete="nickname" maxlength="20"></label>
        <label class="fld"><span>${icon('mail', 18)}</span><input name="email" type="email" placeholder="이메일" autocomplete="email"></label>
        <label class="fld"><span>${icon('lock', 18)}</span><input name="pw" type="password" placeholder="비밀번호 (6자 이상)" autocomplete="current-password"><button type="button" class="pw-eye" aria-label="비밀번호 보기">${icon('eye', 18)}</button></label>
        <label class="fld only-signup"><span>${icon('lock', 18)}</span><input name="pw2" type="password" placeholder="비밀번호 확인" autocomplete="new-password"></label>
        <label class="chk only-signup"><input type="checkbox" name="agree"><i></i>이용약관 및 개인정보 처리방침에 동의해요</label>
        <p class="err"></p>
        <button class="btn pri big submit" type="submit"><span class="lbl">로그인</span><span class="spin"></span></button>
      </form>
      <div class="or"><span>또는</span></div>
      <button class="btn ghost big guest">${icon('guest', 20)}게스트로 둘러보기</button>
      <p class="auth-note">계정 정보는 이 기기에만 안전하게(암호화 해시) 저장돼요.</p>
    </div></div>`);
  const form = $('.auth-form', el), err = $('.err', form);
  const setTab = t => {
    tab = t; el.dataset.tab = t; $$('.tabs button', el).forEach(b => b.classList.toggle('on', b.dataset.t === t));
    $('.lbl', form).textContent = t === 'login' ? '로그인' : '가입하고 시작하기'; err.textContent = '';
    form.pw.autocomplete = t === 'login' ? 'current-password' : 'new-password';
  };
  setTab(tab);
  $('.tabs', el).onclick = e => { const t = e.target.closest('button')?.dataset.t; if (t) setTab(t); };
  $('.pw-eye', el).onclick = () => { const s = form.pw.type === 'password'; form.pw.type = form.pw2.type = s ? 'text' : 'password'; $('.pw-eye', el).innerHTML = icon(s ? 'eyeOff' : 'eye', 18); };
  const busy = b => { $('.submit', form).classList.toggle('busy', b); $('.submit', form).disabled = b; };
  form.onsubmit = async e => {
    e.preventDefault(); err.textContent = '';
    const email = form.email.value.trim(), pw = form.pw.value;
    const fail = m => { err.textContent = m; form.classList.remove('shake'); void form.offsetWidth; form.classList.add('shake'); };
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return fail('이메일 형식을 확인해 주세요.');
    if (pw.length < 6) return fail('비밀번호는 6자 이상이어야 해요.');
    if (tab === 'signup') {
      if (!form.elements.name.value.trim()) return fail('닉네임을 입력해 주세요.');
      if (pw !== form.pw2.value) return fail('비밀번호가 서로 달라요.');
      if (!form.agree.checked) return fail('약관에 동의해 주세요.');
    }
    busy(true);
    try {
      await new Promise(r => setTimeout(r, 600));
      const u = tab === 'login' ? await login(email, pw) : await signup({ email, name: form.elements.name.value, pw });
      toast(`${u.name}님, 환영해요!`); go('home', {}, { root: true });
    } catch (ex) { fail(ex.message); } finally { busy(false); }
  };
  $('.guest', el).onclick = async () => { const u = await guest(); toast(`${u.name}(으)로 둘러보는 중`); go('home', {}, { root: true }); };
  return { el };
}
