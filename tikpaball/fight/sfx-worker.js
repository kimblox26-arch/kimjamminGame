// 틱파볼: 볼파이트 효과음을 화면 뒤에서 미리 만들어 주는 일꾼 (tools/patch-fight.py 가 game.js 에서 뽑아 만듦)
const SFXE=(()=>{
  const SR=32000,TAU=Math.PI*2;
  let sd=1;
  const rnd=()=>{sd^=sd<<13;sd^=sd>>>17;sd^=sd<<5;return (sd>>>0)/4294967296};
  const nz=()=>rnd()*2-1,rr=(a,b)=>a+(b-a)*rnd(),N=s=>Math.max(1,Math.round(s*SR));
  /* 값: 숫자 / [시작,끝(,걸리는 시간)] 지수 변화 / 함수(t) */
  const P=(v,dur)=>{if(typeof v==='function')return v;if(Array.isArray(v)){const a=v[0],b=v[1],d=v[2]||dur;if(a===b)return()=>a;const r=Math.log(b/a)/d;return t=>a*Math.exp(r*(t<d?t:d))}return()=>v};
  const ENV=(att,dec,dur)=>t=>{let x=t<att?t/att:Math.exp(-(t-att)/dec);const r=dur-t;return r<.012?x*Math.max(0,r/.012):x};
  const SIN=(dur,p)=>t=>{const v=Math.sin(Math.PI*Math.min(1,Math.max(0,t/dur)));return p===1?v:Math.pow(v,p||1)};
  const RISE=(dur,p,rel)=>{rel=rel||.015;const top=Math.pow((dur-rel)/dur,p);return t=>t>dur-rel?top*Math.max(0,(dur-t)/rel):Math.pow(Math.max(0,t)/dur,p)};
  const blep=(t,dt)=>{if(t<dt){t/=dt;return t+t-t*t-1}if(t>1-dt){t=(t-1)/dt;return t*t+t+t+1}return 0};
  /* 바이쿼드 필터 */
  const BQ=()=>({b0:1,b1:0,b2:0,a1:0,a2:0,x1:0,x2:0,y1:0,y2:0});
  function bqSet(f,ty,fr,q){fr=Math.min(SR*.45,Math.max(12,fr));const w=TAU*fr/SR,c=Math.cos(w),s=Math.sin(w),al=s/(2*(q||.707)),a0=1+al;let b0,b1,b2;
    if(ty==='lp'){b0=(1-c)/2;b1=1-c;b2=b0}else if(ty==='hp'){b0=(1+c)/2;b1=-(1+c);b2=b0}else{b0=al;b1=0;b2=-al}
    f.b0=b0/a0;f.b1=b1/a0;f.b2=b2/a0;f.a1=-2*c/a0;f.a2=(1-al)/a0}
  const bq=(f,x)=>{const y=f.b0*x+f.b1*f.x1+f.b2*f.x2-f.a1*f.y1-f.a2*f.y2;f.x2=f.x1;f.x1=x;f.y2=f.y1;f.y1=y;return y};
  /* 진동자: ty 0 사인 · 1 삼각 · 2 톱니(부드럽게) / fmr·fmi: FM(종·금속 소리) / drive: 세게 누를수록 찌그러져 더 묵직하게 */
  function osc(o,t0,dur,f,a,ty,op){
    op=op||{};const F=P(f,dur),A=typeof a==='function'?a:ENV(.002,a,dur),s0=N(t0),n=Math.min(N(dur),o.length-s0);if(n<=0)return;const tf=N(dur)>n?Math.min(N(.025),n):0;   // 버퍼 끝에서 잘리면 살짝 줄여서 끊김 없게
    const drv=op.drive||0,dn=drv?Math.tanh(drv):1,vol=op.vol==null?1:op.vol,vib=op.vib||0,vr=op.vr||6,fmr=op.fmr||0,FI=op.fmi!=null?P(op.fmi,dur):null;
    let ph=rnd(),mp=rnd(),inc=0,am=0,da=0,fi=0;
    for(let i=0;i<n;i++){
      if((i&15)===0){const t=i/SR;inc=F(t)*(vib?1+vib*Math.sin(TAU*vr*t):1)/SR;const a0=A(t);am=a0;da=(A(Math.min(dur,t+16/SR))-a0)/16;if(FI)fi=FI(t)}
      ph+=inc;if(ph>=1)ph-=1;
      let v;
      if(ty===1)v=1-4*Math.abs(ph-.5);
      else if(ty===2)v=2*ph-1-blep(ph,inc);
      else if(fmr){mp+=inc*fmr;mp-=Math.floor(mp);v=Math.sin(TAU*ph+fi*Math.sin(TAU*mp))}
      else v=Math.sin(TAU*ph);
      v*=am;if(drv)v=Math.tanh(v*drv)/dn;if(tf&&i>n-tf)v*=(n-i)/tf;
      o[s0+i]+=v*vol;am+=da;
    }
  }
  /* 잡음 + 필터(최대 여러 개, 주파수가 시간에 따라 바뀜) */
  function noise(o,t0,dur,a,flt,op){
    op=op||{};const A=typeof a==='function'?a:ENV(op.att||.001,a,dur),s0=N(t0),n=Math.min(N(dur),o.length-s0);if(n<=0)return;const tf=N(dur)>n?Math.min(N(.025),n):0;
    const fs=(flt||[]).map(x=>({t:x.t,F:P(x.f,dur),q:x.q||.707,s:BQ()})),drv=op.drive||0,dn=drv?Math.tanh(drv):1,vol=op.vol==null?1:op.vol,fl=op.flut||0;
    let am=0,da=0,g=1;
    for(let i=0;i<n;i++){
      if((i&15)===0){const t=i/SR;for(const f of fs)bqSet(f.s,f.t,f.F(t),f.q);const a0=A(t);am=a0;da=(A(Math.min(dur,t+16/SR))-a0)/16;if(fl&&(i&127)===0)g=1-fl*rnd()}
      let v=nz();for(let k=0;k<fs.length;k++)v=bq(fs[k].s,v);
      v*=am*g;if(drv)v=Math.tanh(v*drv)/dn;if(tf&&i>n-tf)v*=(n-i)/tf;
      o[s0+i]+=v*vol;am+=da;
    }
  }
  /* 감쇠하는 사인 한 개 (나무·금속이 '딱/챙' 울리는 성분) */
  function ping(o,t0,f,dec,vol,gl){
    const dur=Math.min(dec*7,3),s0=N(t0),n=Math.min(N(dur),o.length-s0);if(n<=0)return;
    let ph=rnd(),inc=f/SR,am=vol;const k=Math.exp(-1/(dec*SR)),at=N(.0008),g=gl?Math.pow(gl,1/n):1,tf=Math.min(N(.025),n);
    for(let i=0;i<n;i++){ph+=inc;if(ph>=1)ph-=1;inc*=g;let v=Math.sin(TAU*ph)*am;if(i<at)v*=i/at;if(i>n-tf)v*=(n-i)/tf;o[s0+i]+=v;am*=k}
  }
  /* 킥: 높은 음에서 순식간에 떨어지는 저음 펀치 (찌그러뜨려서 폰 스피커에서도 묵직하게 들림) */
  function kick(o,t0,{f0=150,f1=45,pd=.04,ad=.12,dur=.4,vol=1,drive=3,att=.0008}){
    const s0=N(t0),n=Math.min(N(dur),o.length-s0);if(n<=0)return;
    const ka=Math.exp(-1/(ad*SR)),kp=Math.exp(-1/(pd*SR)),an=N(att),fd0=N(Math.min(.03,dur*.2));
    let ph=0,fd=f0-f1,am=1;
    for(let i=0;i<n;i++){ph+=(f1+fd)/SR;fd*=kp;if(ph>=1)ph-=1;const dr=1+(drive-1)*Math.sqrt(am);let v=Math.tanh(Math.sin(TAU*ph)*dr)/Math.tanh(dr)*am;am*=ka;if(i<an)v*=i/an;if(i>n-fd0)v*=(n-i)/fd0;o[s0+i]+=v*vol}   // 처음엔 세게 찌그러져 '퍽', 꼬리는 깨끗하게 · 크기는 정해진 대로 줄어듦
  }
  const snap=(o,t,op)=>{op=op||{};const d=op.dur||.008;noise(o,t,d*1.5,ENV(.0002,d/3,d*1.5),[{t:'hp',f:op.hp||2500,q:.7}],{vol:(op.vol==null?1:op.vol)*1.3})};
  const smack=(o,t,op)=>{op=op||{};const d=op.dur||.1;noise(o,t,d,ENV(.0005,op.dec||.02,d),[{t:'bp',f:op.f||1500,q:op.q||.9}],{vol:(op.vol==null?1:op.vol)*2.2})};
  const thump=(o,t,op)=>{op=op||{};const d=op.dur||.2;noise(o,t,d,ENV(.001,op.dec||.04,d),[{t:'lp',f:op.f||500,q:.7}],{vol:(op.vol==null?1:op.vol)*1.8})};
  const whoosh=(o,t,dur,op)=>{op=op||{};noise(o,t,dur,SIN(dur,op.p||1.5),[{t:'bp',f:op.f||[600,2400],q:op.q||1.2}],{vol:(op.vol==null?1:op.vol)*2})};
  const swell=(o,t,dur,op)=>{op=op||{};noise(o,t,dur,RISE(dur,op.p||2.2),[{t:op.ft||'bp',f:op.f||[300,5000],q:op.q||.9}],{vol:(op.vol==null?1:op.vol)*1.8})};
  const boom=(o,t,dur,op)=>{op=op||{};noise(o,t,dur,ENV(.002,op.dec||.25,dur),[{t:'lp',f:op.f||[3000,150],q:.8}],{vol:(op.vol==null?1:op.vol)*1.9,drive:op.drive||0})};
  const metal=(o,t,op)=>{op=op||{};const f=op.f||1500,R=op.rat||[1,2.76,5.40,8.93],D=op.dec||[.45,.3,.18,.1],M=op.amp||[1,.6,.45,.3],v=op.vol==null?1:op.vol;
    R.forEach((r,i)=>ping(o,t,f*r*rr(.996,1.004),D[i]||D[D.length-1],(M[i]||.2)*v,op.gl));snap(o,t,{vol:v*.45,hp:3000,dur:.004})};
  const bell=(o,t,op)=>{const dec=op.dec||.5,dur=op.dur||Math.min(3,dec*5),i0=op.i0==null?2:op.i0,id=op.id||.15;osc(o,t,dur,op.f,ENV(op.att||.002,dec,dur),0,{fmr:op.r||2,fmi:x=>i0*Math.exp(-x/id),vol:op.vol==null?1:op.vol})};
  const bubble=(o,t,op)=>{const d=op.dur||.06;osc(o,t,d,[op.f0||350,op.f1||1100],ENV(.001,d/3,d),0,{vol:op.vol==null?1:op.vol})};
  function crunch(o,t0,op){   // 파편: 짧은 잡음 알갱이 여러 개 (부서지는·으스러지는 소리)
    const n=op.n||20,span=op.span||.2,f0=op.f0||600,f1=op.f1||3500,q=op.q||2.5,g0=op.g0||.002,g1=op.g1||.01,vol=op.vol==null?.5:op.vol,fall=op.fall==null?1.5:op.fall,early=op.early||1.6,f=BQ();
    for(let k=0;k<n;k++){const u=Math.pow(rnd(),early),s=N(t0+u*span),len=N(rr(g0,g1)),ring=N(.012),amp=vol*Math.pow(1-u,fall)*rr(.35,1)*2.4;
      bqSet(f,'bp',f0*Math.pow(f1/f0,rnd()),q*rr(.7,1.3));f.x1=f.x2=f.y1=f.y2=0;
      for(let i=0;i<len+ring&&s+i<o.length;i++){const e=i<len?(1-i/len)*(1-i/len):0;o[s+i]+=bq(f,nz()*e)*amp}}
  }
  function sparkle(o,t0,op){   // 반짝이: 높은 종소리 알갱이
    const n=op.n||10,span=op.span||.4,f0=op.f0||2500,f1=op.f1||7000,dec=op.dec||.06,vol=op.vol==null?.3:op.vol,early=op.early||1.3;
    for(let k=0;k<n;k++){const u=Math.pow(rnd(),early);bell(o,t0+u*span,{f:f0*Math.pow(f1/f0,rnd()),r:2,i0:1.1,id:.02,dec,vol:vol*rr(.45,1)*(1-u*.55)})}
  }
  function saws(o,t0,dur,op){  // 톱니 여러 개를 살짝 어긋나게 겹친 두꺼운 소리 (마법·에너지)
    const F=P(op.f,dur),A=typeof op.a==='function'?op.a:ENV(.01,op.a||dur,dur),L=op.lp?P(op.lp,dur):null,q=op.q||.9,nn=op.n||5,det=op.det||.012,vol=op.vol==null?.5:op.vol,drv=op.drive||0,dn=drv?Math.tanh(drv):1;
    const s0=N(t0),cnt=Math.min(N(dur),o.length-s0);if(cnt<=0)return;const tf=N(dur)>cnt?Math.min(N(.025),cnt):0;
    const ph=[],dt=[];for(let k=0;k<nn;k++){ph.push(rnd());dt.push(1+(nn>1?det*(2*k/(nn-1)-1):0)+rr(-.0015,.0015))}
    const f1=BQ(),f2=BQ(),sc=1/Math.sqrt(nn);let base=0,am=0,da=0;
    for(let i=0;i<cnt;i++){
      if((i&15)===0){const t=i/SR;base=F(t)/SR;if(L){const c=L(t);bqSet(f1,'lp',c,q);bqSet(f2,'lp',c,.6)}const a0=A(t);am=a0;da=(A(Math.min(dur,t+16/SR))-a0)/16}
      let v=0;for(let k=0;k<nn;k++){const inc=base*dt[k];let p=ph[k]+inc;if(p>=1)p-=1;ph[k]=p;v+=2*p-1-blep(p,inc)}
      v*=sc;if(L)v=bq(f2,bq(f1,v));v*=am;if(drv)v=Math.tanh(v*drv)/dn;if(tf&&i>cnt-tf)v*=(cnt-i)/tf;o[s0+i]+=v*vol;am+=da}
  }
  /* 잔향 (작은 방 ~ 큰 홀) */
  function reverb(x,op){
    const size=op.size||.8,damp=op.damp==null?.3:op.damp,mix=op.mix==null?.25:op.mix,ext=N(op.len||.8),L=x.length+ext,y=new Float32Array(L),sc=SR/44100,pd=N(op.pre||.006);
    const cb=[1116,1188,1277,1356,1422,1491,1557,1617].map(d=>({b:new Float32Array(Math.round(d*sc)),i:0,f:0})),ab=[556,441,341,225].map(d=>({b:new Float32Array(Math.round(d*sc)),i:0}));
    const hp=BQ();bqSet(hp,'hp',op.hp||180,.7);
    for(let i=0;i<L;i++){
      const j=i-pd,xin=j>=0&&j<x.length?x[j]:0,inp=bq(hp,xin)*.06;let out=0;
      for(const c of cb){const v=c.b[c.i];c.f=v*(1-damp)+c.f*damp;c.b[c.i]=inp+c.f*size;if(++c.i>=c.b.length)c.i=0;out+=v}
      for(const a of ab){const bo=a.b[a.i],v=-out+bo;a.b[a.i]=out+bo*.5;if(++a.i>=a.b.length)a.i=0;out=v}
      y[i]=(i<x.length?x[i]:0)+out*mix*2.2;
    }
    return y;
  }
  function post(x,op){
    op=op||{};
    if(op.drive){const d=op.drive,dn=Math.tanh(d);let pk=0;for(let i=0;i<x.length;i++)pk=Math.max(pk,Math.abs(x[i]));if(pk>0)for(let i=0;i<x.length;i++)x[i]=Math.tanh(x[i]/pk*d)/dn*pk}
    if(op.rev)x=reverb(x,op.rev);
    const h=BQ();bqSet(h,'hp',op.hp||28,.7);for(let i=0;i<x.length;i++)x[i]=bq(h,x[i]);   // 아주 낮은 웅웅거림(DC) 제거
    let pk=0;for(let i=0;i<x.length;i++)pk=Math.max(pk,Math.abs(x[i]));if(!(pk>0))return x;
    if(op.keep){const g=(op.peak||.9)/pk;for(let i=0;i<x.length;i++)x[i]*=g;return x}   // 반복 재생용: 길이 그대로
    let end=x.length;const th=pk*.0025;while(end>1&&Math.abs(x[end-1])<th)end--;   // 들리지 않는 꼬리는 잘라 냄
    end=Math.min(x.length,end+N(.01));const fo=Math.min(N(.03),end>>2);
    const g=(op.peak||.9)/pk,y=new Float32Array(end);for(let i=0;i<end;i++){let v=x[i]*g;if(i>end-fo)v*=(end-i)/fo;y[i]=v}
    return y;
  }
  function loopify(x,len,xf){const L=N(len),X=N(xf),y=new Float32Array(L);for(let i=0;i<L;i++)y[i]=x[i];for(let i=0;i<X;i++){const u=i/X;y[i]=x[i]*Math.sin(u*Math.PI/2)+x[L+i]*Math.cos(u*Math.PI/2)}return y}
  const H={SR,TAU,rnd,nz,rr,N,P,ENV,SIN,RISE,osc,noise,ping,kick,snap,smack,thump,whoosh,swell,boom,metal,bell,bubble,crunch,sparkle,saws,reverb,post,loopify};
  const D={};   // 소리 목록 (아래에서 채움)
  const hash=s=>{let h=2166136261;for(let i=0;i<s.length;i++){h^=s.charCodeAt(i);h=Math.imul(h,16777619)}return h>>>0};
  function render(name,v){const d=D[name];if(!d)return null;sd=(hash(name)+(v|0)*7919+1)>>>0||1;for(let i=0;i<4;i++)rnd();
    let o=new Float32Array(N(d.len));const r=d.fn(o,v|0,H);if(r)o=r;
    if(!d.loop){const f=Math.min(N(.03),o.length>>2);for(let i=0;i<f;i++)o[o.length-1-i]*=i/f}   // 끝에서 뚝 끊기지 않게
    return d.loop?loopify(post(o,Object.assign({keep:1},d.post)),d.loop,d.xf||.4):post(o,d.post)}
  return {SR,D,H,render};
})();
/* ---------- 효과음 목록: 스킬마다 어울리는 소리 (len: 길이 · v: 변형 수 · vol: 크기 · gap: 같은 소리 최소 간격) ---------- */
(()=>{const {TAU,rnd,rr,ENV,SIN,RISE,osc,noise,ping,kick,snap,smack,thump,whoosh,swell,boom,metal,bell,bubble,crunch,sparkle,saws}=SFXE.H;
const D=SFXE.D;
const core=(o,t,op)=>{const s=op.s||1;   // 타격의 뼈대: 순간 '딱' + 중음 '팍' + 몸통 '퍽' + 짧은 저음 (폰 스피커에서도 잘 들리게 중음을 두껍게)
  snap(o,t,{vol:(op.sn==null?.9:op.sn)*s,dur:op.sd||.007,hp:op.hp||2800});
  smack(o,t,{f:op.f||1600,q:op.q||.85,dec:op.dec||.022,dur:.12,vol:(op.mid==null?1.3:op.mid)*s});
  smack(o,t,{f:op.body||400,q:.8,dec:op.bd||.035,dur:.18,vol:(op.bv==null?1.4:op.bv)*s});
  kick(o,t,{f0:op.k0||260,f1:op.k1||85,pd:op.pd||.02,ad:op.ad||.05,dur:op.kdur||.22,vol:(op.kv==null?.6:op.kv)*s,drive:op.drv||6})};
const add=(k,d)=>{D[k]=Object.assign({v:1,vol:1,gap:.03,jit:.03},d)};
/* ===== 기본 타격 ===== */
add('punch',{len:.32,v:3,vol:1.73,gap:.04,jit:.05,post:{drive:2.6,hp:60,rev:{size:.55,damp:.4,mix:.07,len:.2}},fn(o){   // 주먹 타격: '퍽!'
  core(o,0,{f:rr(1500,1900),dec:.022,body:rr(380,460),bd:.035,bv:1.7,mid:1.7,k0:rr(230,260),k1:80,ad:.055,kv:.45});
  smack(o,0,{f:3300,q:1.1,dec:.008,dur:.04,vol:.6})}});
add('slam',{len:1.3,vol:1.43,gap:.1,post:{drive:2.2,hp:35,rev:{size:.8,damp:.4,mix:.25,len:.8}},fn(o){   // 보스 내려찍기: '쿠-콰광'
  core(o,0,{f:700,q:.6,dec:.05,body:260,bd:.09,bv:1.8,mid:1.4,sn:1.2,sd:.016,hp:1800,k0:150,k1:32,pd:.07,ad:.3,kdur:1.1,kv:.95});
  for(let k=0;k<6;k++)ping(o,rr(0,.03),rr(400,1400),rr(.02,.05),rr(.3,.5));
  crunch(o,.01,{n:50,span:.7,f0:300,f1:2500,q:2,vol:.85,fall:1.4});
  boom(o,0,1.1,{f:[2600,110],dec:.3,vol:.9,drive:1.5})}});
/* ===== 태권히어로 ===== */
/* ===== 쓰러짐 ===== */
add('pop',{len:1.5,v:2,vol:1.43,gap:.1,post:{drive:2,hp:35,rev:{size:.85,damp:.4,mix:.28,len:1}},fn(o){   // 터져서 쓰러짐: '펑!' + 와르르
  core(o,0,{f:900,q:.5,dec:.035,body:320,bd:.08,bv:1.7,mid:1.5,sn:1.5,sd:.02,hp:1200,k0:160,k1:32,pd:.06,ad:.28,kdur:1.1,kv:.95});
  boom(o,0,1.2,{f:[5200,140],dec:.32,vol:1,drive:2});
  crunch(o,.01,{n:60,span:.85,f0:300,f1:3000,q:2,vol:.85,fall:1.3});
  for(let k=0;k<6;k++)ping(o,rr(.01,.25),rr(2500,6000),rr(.03,.08),rr(.1,.2))}});
/* ===== 낭만박상환 ===== */
/* ===== 제리얌 ===== */
/* ===== 숏타민 ===== */
add('dodge',{len:.22,v:2,vol:0.61,gap:.08,jit:.06,fn(o){          // 회피: 공기를 가르는 '슉!'
  noise(o,0,.16,SIN(.16,1.6),[{t:'bp',f:[3800,900],q:1.3}],{vol:2});
  noise(o,0,.09,SIN(.09,2),[{t:'hp',f:5000,q:.7}],{vol:.4});
  thump(o,0,{f:450,dec:.03,dur:.08,vol:.18})}});
add('kcok',{len:.8,vol:.7,gap:.05,post:{rev:{size:.6,mix:.18,len:.5}},fn(o){   // 김치스시 성공: 맑은 '띠리링↑'
  [[1046.5,0],[1318.5,.07],[1568,.14],[2093,.21]].forEach(([f,t])=>bell(o,t,{f,r:2,i0:1,id:.04,dec:.22,vol:.32}));
  sparkle(o,.18,{n:8,span:.25,f0:3500,f1:8000,vol:.14})}});
/* ===== 백기철 판타지 ===== */
add('drain',{len:0.6,vol:0.31,gap:.12,post:{rev:{size:.7,mix:.2,len:.35}},fn(o){   // 체력 베끼기: 영혼이 '슈우욱' 빨려 옴
  swell(o,0,.24,{f:[350,2800],q:1.6,vol:.6,p:2});
  osc(o,0,.28,[300,950],SIN(.28,1.2),0,{vol:.28,vib:.04,vr:9});
  osc(o,0,.28,[450,1425],SIN(.28,1.2),0,{vol:.12,vib:.04,vr:9});
  bell(o,.22,{f:2093,r:2,i0:1,id:.03,dec:.15,vol:.25});
  osc(o,.21,.08,[600,180],ENV(.002,.02,.08),0,{vol:.3})}});
add('curse',{len:1.1,vol:0.81,gap:.2,post:{rev:{size:.8,mix:.3,len:.7}},fn(o){   // 디버프 걸기: 어두운 '우웅↓' + 쇠사슬 '찰캉'
  noise(o,0,.6,SIN(.6,1.2),[{t:'bp',f:[2400,300],q:1.2}],{vol:1.1});
  saws(o,0,.75,{f:[146.8,98],n:5,det:.02,a:t=>Math.min(1,t/.03)*Math.exp(-t/.3),lp:[2200,350],vol:.35,drive:1.5});
  osc(o,0,.6,[73.4,49],ENV(.01,.25,.6),0,{vol:.5,drive:2});
  metal(o,.02,{f:820,rat:[1,2.3,3.7],dec:[.25,.15,.1],vol:.2})}});
/* ===== 어둠속성 김켈리 ===== */
add('bhSummon',{len:2.6,vol:3.72,gap:.3,post:{rev:{size:.92,damp:.4,mix:.32,len:1.4}},fn(o){   // 우주의 반응: 차오르는 우주의 울림 → 1초 뒤 '부우웅-쾅'
  osc(o,0,1,[38,58],t=>Math.pow(t,1.6),0,{vol:.7,drive:2.5});
  noise(o,0,1,RISE(1,2.6,.01),[{t:'lp',f:[250,4500],q:1.2}],{vol:1.6});
  saws(o,0,1,{f:[55,82.4],n:5,det:.015,a:t=>t*t,lp:[300,2000],vol:.3});
  for(const f of [620,740,910])osc(o,.1,.9,f,t=>Math.pow(t/.9,2)*.9,0,{fmr:1.41,fmi:1.5,vib:.012,vr:5,vol:.05});
  const b=1;
  snap(o,b,{vol:.9,dur:.02,hp:1200});
  kick(o,b,{f0:95,f1:22,pd:.12,ad:.5,dur:1.5,vol:1.5,drive:5});
  boom(o,b,1.4,{f:[2800,70],dec:.4,vol:.8,drive:2});
  noise(o,b,1.2,ENV(.005,.35,1.2),[{t:'bp',f:[1600,120],q:1.5}],{vol:.9})}});
add('bhEnd',{len:1.8,vol:0.98,gap:.3,post:{rev:{size:.88,mix:.3,len:.9}},fn(o){   // 우주의 반응이 사라짐: 빨려 들어가다 '뽁'
  noise(o,0,1.35,t=>Math.min(1,t/.15)*(1-.3*t),[{t:'bp',f:[2400,90],q:1.4}],{vol:1.6});
  osc(o,0,1.4,[160,28],t=>Math.min(1,t/.1)*Math.exp(-t/.9),0,{vol:.6,drive:2.5});
  saws(o,0,1.3,{f:[110,40],n:4,det:.02,a:SIN(1.3,1),lp:[1500,200],vol:.25});
  kick(o,1.4,{f0:110,f1:40,pd:.03,ad:.08,dur:.3,vol:.8,drive:3});snap(o,1.4,{vol:.4,dur:.008,hp:1500})}});
add('truth',{len:2.3,vol:1.73,gap:.3,post:{drive:1.8,rev:{size:.88,damp:.35,mix:.3,len:1}},fn(o){   // 진실이 거짓으로: 지지직 차오르다 → 봉인 '철컹!' + 어둡게 꺼짐
  swell(o,0,.92,{f:[700,7000],ft:'hp',q:.7,vol:.55,p:2.5});
  for(let k=0;k<9;k++){const t=.3+k*.065+rr(-.01,.01),d=rr(.025,.05);
    saws(o,t,d,{f:rr(180,420),n:3,det:.03,a:ENV(.001,d*.6,d),lp:2500,vol:.25});noise(o,t,d,ENV(.001,d*.5,d),[{t:'bp',f:rr(1500,4000),q:4}],{vol:.5})}
  osc(o,0,.92,[50,70],t=>Math.pow(t/.92,2),0,{vol:.4,drive:2});
  const b=.95;
  snap(o,b,{vol:1.1,dur:.012,hp:1800});
  kick(o,b,{f0:110,f1:28,pd:.07,ad:.3,dur:1.1,vol:1.35,drive:5});
  for(const t of [b,b+.07,b+.13])metal(o,t,{f:rr(700,1000),rat:[1,2.4,3.9,5.6],dec:[.12,.08,.05,.03],amp:[1,.6,.45,.3],vol:.4});
  saws(o,b,1,{f:[220,55],n:5,det:.025,a:t=>Math.min(1,t/.02)*Math.exp(-t/.35),lp:[2500,300],vol:.35,drive:1.5});
  boom(o,b,.9,{f:[2000,100],dec:.25,vol:.5})}});
add('kdCharge',{len:1.5,vol:0.98,gap:.3,post:{rev:{size:.8,mix:.22,len:.5}},fn(o){   // 검기 모으기 (1.4초): 기운이 점점 차오름
  const d=1.4;
  saws(o,0,d,{f:[110,220],n:5,det:.012,a:t=>(.15+.85*Math.pow(t/d,1.6))*(1-.25*(.5+.5*Math.sin(TAU*(6*t+4*t*t)))),lp:[300,3500],q:1.2,vol:.4});
  noise(o,0,d,RISE(d,2.2,.02),[{t:'bp',f:[400,6000],q:1.2}],{vol:1.1});
  osc(o,.2,d-.2,[1700,2300],t=>Math.pow(t/(d-.2),2),0,{fmr:2.76,fmi:t=>.5+2*t,vol:.12});
  osc(o,0,d,[55,70],t=>Math.pow(t/d,1.5),0,{vol:.45,drive:2.5})}});
add('kdDraw',{len:0.9,vol:0.33,gap:.2,post:{rev:{size:.75,mix:.25,len:.5}},fn(o){   // 검기가 생김: 칼을 뽑는 '스르릉'
  noise(o,0,.35,SIN(.35,1),[{t:'bp',f:[2600,5200],q:5}],{vol:1.4});
  metal(o,.05,{f:2200,rat:[1,2.76,5.4],dec:[.5,.3,.15],amp:[1,.5,.3],vol:.25})}});
add('kdFire',{len:.9,vol:1.57,gap:.1,post:{rev:{size:.8,mix:.22,len:.6}},fn(o){   // 검기 날리기: '촤악-슈웅'
  snap(o,0,{vol:1.1,dur:.012,hp:2600});
  noise(o,0,.16,ENV(.001,.05,.16),[{t:'bp',f:[4200,800],q:1.5}],{vol:2.3});
  osc(o,0,.3,[1600,280],ENV(.002,.09,.3),0,{fmr:1.41,fmi:t=>3*Math.exp(-t/.08),vol:.35});
  kick(o,0,{f0:130,f1:48,pd:.04,ad:.1,dur:.35,vol:.9,drive:3});
  whoosh(o,.02,.5,{f:[2600,400],q:.9,vol:.6,p:.8});
  metal(o,0,{f:2550,rat:[1,2.76],dec:[.3,.15],amp:[1,.4],vol:.18})}});
add('kdHit',{len:1.4,vol:1.18,gap:.1,post:{drive:2.2,hp:40,rev:{size:.85,damp:.35,mix:.28,len:.9}},fn(o){   // 검기 맞음: X자 '촥촥' + 폭발 '콰앙'
  for(const s of [0,.045]){noise(o,s,.08,ENV(.0005,.025,.08),[{t:'bp',f:[5500,1300],q:1.6}],{vol:2.6});snap(o,s,{vol:1,dur:.006,hp:3500})}
  const b=.045;
  core(o,b,{f:1000,q:.6,dec:.04,body:320,bd:.07,bv:1.7,mid:1.3,sn:1,k0:170,k1:36,pd:.055,ad:.22,kdur:.9,kv:.95});
  crunch(o,b,{n:32,span:.45,f0:500,f1:4500,q:2.4,vol:.75});
  boom(o,b,.9,{f:[3200,150],dec:.24,vol:.75,drive:1.5});
  osc(o,b,.7,[2400,700],ENV(.003,.2,.7),0,{fmr:1.5,fmi:t=>2.5*Math.exp(-t/.15),vol:.3});
  sparkle(o,b+.02,{n:10,span:.4,f0:2000,f1:7000,vol:.25})}});
add('kdSwish',{len:.12,v:2,vol:0.53,gap:.03,jit:.08,fn(o){          // 소닉피어스 찌를 때마다: 가는 '쉭' (보내 준 효과음이 주인공)
  noise(o,0,.07,SIN(.07,1.5),[{t:'bp',f:[2500,6000],q:1.6}],{vol:2});snap(o,0,{vol:.3,dur:.004,hp:4000})}});
/* ===== 목박사 (세포·바이러스: 말랑하고 끈적한 소리) ===== */
add('mkCell',{len:.25,v:2,vol:0.81,gap:.08,post:{rev:{size:.5,mix:.1,len:.15}},fn(o){   // 세포 생김: '뽀록'
  bubble(o,0,{f0:330,f1:1050,dur:.065,vol:.8});bubble(o,.045,{f0:600,f1:1600,dur:.05,vol:.45});thump(o,0,{f:600,dec:.02,dur:.06,vol:.2})}});
add('mkVirus',{len:.45,v:2,vol:1.3,gap:.08,fn(o){                  // 바이러스 생김: '꾸르륵'
  for(let k=0;k<5;k++)bubble(o,k*.05+rr(0,.02),{f0:rr(110,160),f1:rr(260,420),dur:.07,vol:.6});
  noise(o,0,.3,ENV(.02,.12,.3),[{t:'lp',f:500,q:1}],{vol:1,drive:2})}});
add('mkBoing',{len:.2,v:2,vol:0.77,gap:.07,jit:.08,fn(o){            // 튕김: 말랑한 '뽀잉'
  osc(o,0,.14,t=>(230+300*Math.exp(-t/.03))*(1+.06*Math.sin(TAU*22*t)*Math.exp(-t/.06)),ENV(.001,.04,.14),0,{vol:.7});
  thump(o,0,{f:900,dec:.008,dur:.03,vol:.25})}});
add('mkAbsorb',{len:0.5,vol:0.34,gap:.05,post:{rev:{size:.6,mix:.15,len:.25}},fn(o){   // 흡수: '쪼옥' + 회복 띵
  noise(o,0,.1,SIN(.1,1),[{t:'bp',f:[700,2600],q:4}],{vol:1.2});
  osc(o,0,.1,[300,900],ENV(.003,.03,.1),0,{vol:.35});
  bell(o,.08,{f:1760,r:2,i0:.8,id:.03,dec:.15,vol:.25})}});
const splat=(o,v)=>{noise(o,0,.26,ENV(.001,.04,.26),[{t:'bp',f:[1800,450,.16],q:.7}],{vol:2.4*v});noise(o,0,.26,ENV(.002,.045,.26),[{t:'bp',f:[1500,320,.16],q:3.5}],{vol:2*v});smack(o,0,{f:380,q:.8,dec:.04,dur:.15,vol:1.3*v});kick(o,0,{f0:220,f1:80,pd:.02,ad:.05,dur:.18,vol:.45*v,drive:5})};
add('mkHit',{post:{drive:2.4,hp:70},len:.3,v:2,vol:1.3,gap:.04,fn(o){splat(o,1)}});          // 바이러스가 터짐: '철퍽'
add('mkHitBig',{len:.9,vol:1.73,gap:.04,post:{drive:2.4,hp:45,rev:{size:.7,mix:.2,len:.5}},fn(o){   // 니파: 더 크게 '콰직 철퍽'
  splat(o,1.1);snap(o,0,{vol:.9,dur:.01,hp:2000});
  crunch(o,0,{n:20,span:.25,f0:600,f1:3000,vol:.7});
  kick(o,0,{f0:170,f1:40,pd:.04,ad:.18,dur:.55,vol:.75,drive:6});boom(o,0,.5,{f:[2000,150],dec:.15,vol:.7})}});
add('mkHitPsn',{post:{drive:2,hp:70},len:.5,vol:0.73,gap:.04,fn(o){                        // 독 바이러스: '철퍽' + 보글보글 치익
  splat(o,.9);
  for(let k=0;k<6;k++)bubble(o,.06+rr(0,.3),{f0:rr(450,800),f1:rr(1000,1700),dur:.045,vol:.3});
  noise(o,.04,.35,SIN(.35,1),[{t:'hp',f:3000,q:.7}],{vol:.35,flut:.8})}});
add('mkPsn',{len:.4,vol:0.67,gap:.2,fn(o){                           // 독 피해: 치익 + 보글
  noise(o,0,.3,SIN(.3,1),[{t:'hp',f:2800,q:.7}],{vol:.8,flut:.8});
  for(let k=0;k<3;k++)bubble(o,k*.06+rr(0,.02),{f0:rr(380,600),f1:rr(800,1300),dur:.05,vol:.4})}});
add('mkWarn',{len:.25,vol:0.46,gap:.15,fn(o){                       // 천연두 경고: '삐빅'
  for(const [t,f] of [[0,1400],[.085,1750]]){osc(o,t,.07,f,ENV(.002,.03,.07),0,{vol:.6});osc(o,t,.07,f*2,ENV(.002,.02,.07),0,{vol:.18});osc(o,t,.07,f*3,ENV(.002,.012,.07),0,{vol:.08})}}});
add('mkBoom',{len:1.2,vol:1.07,gap:.08,post:{drive:2,hp:40,rev:{size:.75,mix:.25,len:.7}},fn(o){   // 천연두 자폭: '퍼엉' + 끈적하게 튀는 파편
  core(o,0,{f:800,q:.6,dec:.04,body:300,bd:.08,bv:1.7,mid:1.2,sn:1,sd:.015,hp:1500,k0:160,k1:34,pd:.05,ad:.25,kdur:.9,kv:.9});
  boom(o,0,.9,{f:[4500,140],dec:.25,vol:.9,drive:2});
  noise(o,0,.25,ENV(.002,.07,.25),[{t:'bp',f:[1300,250],q:3}],{vol:1.8});
  crunch(o,.02,{n:26,span:.6,f0:300,f1:1600,q:3,vol:.6})}});
add('mkSlash',{len:.7,vol:1.18,gap:.06,post:{rev:{size:.7,mix:.18,len:.5}},fn(o){   // 대식세포 베기: '슈샥' + '챙' + '퍽'
  whoosh(o,0,.12,{f:[1200,5200],q:1.3,vol:.7,p:1});
  const h=.07;
  snap(o,h,{vol:.9,dur:.006,hp:3000});
  metal(o,h,{f:2350,rat:[1,1.64,2.38],dec:[.35,.2,.12],amp:[1,.55,.35],vol:.35});
  kick(o,h,{f0:190,f1:60,pd:.025,ad:.06,dur:.2,vol:.8,drive:3});
  smack(o,h,{f:1600,q:.8,dec:.015,dur:.07,vol:.7})}});
/* ===== 산와머니 ===== */
/* ===== 권루트 ===== */
add('rose',{len:.25,v:2,vol:1.43,gap:.06,jit:.06,fn(o){              // 장미에 맞음: 꽃잎이 '쉭-톡'
  noise(o,0,.06,SIN(.06,1.4),[{t:'bp',f:[5000,1800],q:1.4}],{vol:1.4});
  osc(o,0,.15,[1080,980],ENV(.001,.04,.15),0,{vol:.35});snap(o,0,{vol:.3,dur:.004,hp:3000})}});
add('krWall',{len:.8,vol:1.43,gap:.08,post:{drive:2.4,hp:50,rev:{size:.65,mix:.14,len:.4}},fn(o){   // 측면대측면 빨간 벽: '쾅!' + 불길 '화륵'
  core(o,0,{f:1500,dec:.022,body:380,bd:.045,bv:1.5,mid:1.3,sn:1.1,sd:.01,hp:2400,k0:220,k1:60,pd:.035,ad:.11,kdur:.4,kv:.7});
  noise(o,0,.65,ENV(.02,.15,.65),[{t:'bp',f:[800,2800,.4],q:.9}],{vol:1.6});
  crunch(o,.01,{n:12,span:.35,f0:2500,f1:7000,q:1.2,g0:.0006,g1:.002,vol:.6,fall:.8,early:1})}});
/* ===== 엄....edit ===== */
/* ===== 보스 ===== */
/* ===== 승리·알림 (게임 밖에서도 나는 소리) ===== */
add('portal',{len:.6,vol:.55,gap:.08,post:{rev:{size:.75,mix:.22,len:.4}},fn(o){   // 포탈 이동: 소용돌이로 '휘융' 빨려 들어갔다 '퐁' 나옴
  noise(o,0,.32,t=>Math.sin(Math.PI*Math.min(1,t/.32))*(.6+.4*Math.sin(TAU*18*t)),[{t:'bp',f:[2600,500],q:2.2}],{vol:2.4});
  osc(o,0,.3,[520,140],SIN(.3,1.3),0,{vol:.35,vib:.08,vr:18});
  kick(o,.28,{f0:260,f1:90,pd:.02,ad:.05,dur:.18,vol:.5,drive:3});
  noise(o,.28,.12,ENV(.002,.03,.12),[{t:'bp',f:[700,2200],q:1.4}],{vol:1.2})}});
add('victory',{len:2.6,vol:1.18,gap:.5,post:{rev:{size:.85,damp:.3,mix:.28,len:1}},fn(o){   // 승리: 금관 '빰-빠-빠-밤!' + 반짝
  const br=(t,f,d,v)=>{saws(o,t,d,{f,n:4,det:.006,a:ENV(.012,d*.6,d),lp:x=>900+4200*Math.exp(-x/.09),q:1,vol:v});saws(o,t,d,{f:f/2,n:3,det:.006,a:ENV(.012,d*.6,d),lp:x=>600+2000*Math.exp(-x/.09),vol:v*.55})};
  [[523.25,0],[659.25,.11],[783.99,.22],[1046.5,.36]].forEach(([f,t])=>br(t,f,.3,.32));
  for(const f of [523.25,659.25,783.99])br(.52,f*2,1.1,.2);
  [1046.5,1318.5,1568].forEach(f=>bell(o,.52,{f:f*2,r:2,i0:1,id:.05,dec:.6,vol:.18}));
  noise(o,.48,1.2,ENV(.005,.45,1.2),[{t:'hp',f:5000,q:.7}],{vol:.35});
  kick(o,.52,{f0:120,f1:45,pd:.04,ad:.15,dur:.4,vol:.7,drive:2});
  sparkle(o,.55,{n:22,span:1,f0:3000,f1:9000,vol:.2})}});
})();
onmessage=e=>{for(const [k,v] of e.data){let x=null;try{x=SFXE.render(k,v)}catch(_){}if(x)postMessage({key:k+'#'+v,x},[x.buffer])}postMessage({done:1})};
