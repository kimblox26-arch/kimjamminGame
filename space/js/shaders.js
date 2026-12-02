// 모든 GLSL 셰이더와 머티리얼 팩토리
import * as THREE from 'three';

export const MAXC = 40; // 행성당 셰이더가 기억하는 크레이터 수

// 공용 유니폼 (모든 행성 머티리얼이 같은 객체를 참조)
export const GU = {
  uLightPos: { value: new THREE.Vector3(2600, 700, 1500) },
  uLightCol: { value: new THREE.Color(1.0, 0.96, 0.9).multiplyScalar(1.55) },
  uFlashPos: { value: new THREE.Vector3() },
  uFlashCol: { value: new THREE.Color(0, 0, 0) },
  uNow: { value: 0 },
  uTime: { value: 0 },
  uCamPos: { value: new THREE.Vector3() },
};

export const NOISE = /* glsl */`
vec3 mod289(vec3 x){return x-floor(x*(1./289.))*289.;}
vec4 mod289(vec4 x){return x-floor(x*(1./289.))*289.;}
vec4 permute(vec4 x){return mod289(((x*34.)+1.)*x);}
vec4 taylorInvSqrt(vec4 r){return 1.79284291400159-0.85373472095314*r;}
float snoise(vec3 v){
  const vec2 C=vec2(1./6.,1./3.); const vec4 D=vec4(0.,.5,1.,2.);
  vec3 i=floor(v+dot(v,C.yyy)); vec3 x0=v-i+dot(i,C.xxx);
  vec3 g=step(x0.yzx,x0.xyz); vec3 l=1.-g; vec3 i1=min(g.xyz,l.zxy); vec3 i2=max(g.xyz,l.zxy);
  vec3 x1=x0-i1+C.xxx; vec3 x2=x0-i2+C.yyy; vec3 x3=x0-D.yyy;
  i=mod289(i);
  vec4 p=permute(permute(permute(i.z+vec4(0.,i1.z,i2.z,1.))+i.y+vec4(0.,i1.y,i2.y,1.))+i.x+vec4(0.,i1.x,i2.x,1.));
  float n_=0.142857142857; vec3 ns=n_*D.wyz-D.xzx;
  vec4 j=p-49.*floor(p*ns.z*ns.z);
  vec4 x_=floor(j*ns.z); vec4 y_=floor(j-7.*x_);
  vec4 x=x_*ns.x+ns.yyyy; vec4 y=y_*ns.x+ns.yyyy; vec4 h=1.-abs(x)-abs(y);
  vec4 b0=vec4(x.xy,y.xy); vec4 b1=vec4(x.zw,y.zw);
  vec4 s0=floor(b0)*2.+1.; vec4 s1=floor(b1)*2.+1.; vec4 sh=-step(h,vec4(0.));
  vec4 a0=b0.xzyw+s0.xzyw*sh.xxyy; vec4 a1=b1.xzyw+s1.xzyw*sh.zzww;
  vec3 p0=vec3(a0.xy,h.x); vec3 p1=vec3(a0.zw,h.y); vec3 p2=vec3(a1.xy,h.z); vec3 p3=vec3(a1.zw,h.w);
  vec4 norm=taylorInvSqrt(vec4(dot(p0,p0),dot(p1,p1),dot(p2,p2),dot(p3,p3)));
  p0*=norm.x;p1*=norm.y;p2*=norm.z;p3*=norm.w;
  vec4 m=max(.6-vec4(dot(x0,x0),dot(x1,x1),dot(x2,x2),dot(x3,x3)),0.); m=m*m;
  return 42.*dot(m*m,vec4(dot(p0,x0),dot(p1,x1),dot(p2,x2),dot(p3,x3)));
}
float fbm(vec3 p,int oct){float a=.5,s=0.;for(int i=0;i<7;i++){if(i>=oct)break;s+=a*snoise(p);p=p*2.03+vec3(1.7,9.2,3.1);a*=.5;}return s;}
vec3 hash33(vec3 p){p=fract(p*vec3(.1031,.1030,.0973));p+=dot(p,p.yxz+33.33);return fract((p.xxy+p.yxx)*p.zyx);}
float craterField(vec3 p){
  vec3 i=floor(p),f=fract(p);float h=0.;
  for(int x=-1;x<=1;x++)for(int y=-1;y<=1;y++)for(int z=-1;z<=1;z++){
    vec3 g=vec3(x,y,z);vec3 o=hash33(i+g);float r=.18+.3*o.x;float d=length(g+o-f)/r;
    if(d<1.6){h+=d<1.?(d*d-1.)*.5:0.;h+=exp(-pow((d-1.)*5.,2.))*.22;}
  }
  return h;
}
vec3 lavaRamp(float t){t=clamp(t,0.,1.);return mix(mix(vec3(.5,.03,0.),vec3(1.,.32,.02),smoothstep(0.,.5,t)),vec3(1.,.85,.5),smoothstep(.5,1.,t));}
`;

const PLANET_VS = /* glsl */`
varying vec3 vDir; varying vec3 vWPos; varying vec3 vWNorm;
void main(){
  vDir=position;
  vec4 wp=modelMatrix*vec4(position,1.);
  vWPos=wp.xyz; vWNorm=normalize(mat3(modelMatrix)*normal);
  gl_Position=projectionMatrix*viewMatrix*wp;
}`;

const CRATER_UNIFORMS = /* glsl */`
uniform vec4 uCraters[MAXC]; uniform float uCBirth[MAXC]; uniform int uCCount; uniform float uNow;
`;

const PLANET_FS = /* glsl */`
uniform int uType; uniform float uSeed,uSea,uMolten,uBoil,uTime,uBump,uAtmoK;
uniform vec3 uLightPos,uLightCol,uFlashPos,uFlashCol,uCamPos,uAtmo,uC1,uC2,uC3;
varying vec3 vDir; varying vec3 vWPos; varying vec3 vWNorm;
${CRATER_UNIFORMS}
${NOISE}
vec3 bumpN(vec3 n,vec3 pos,float h,float k){
  vec3 dpx=dFdx(pos),dpy=dFdy(pos);float dhx=dFdx(h)*k,dhy=dFdy(h)*k;
  vec3 r1=cross(dpy,n),r2=cross(n,dpx);float det=dot(dpx,r1);
  vec3 grad=sign(det)*(dhx*r1+dhy*r2);
  return normalize(abs(det)*n-grad);
}
void main(){
  vec3 p=normalize(vDir);
  float lod=clamp(1.6-length(fwidth(p))*70.,0.,1.);
  vec3 q=p*2.+uSeed;
  vec3 alb=vec3(.5);float h=0.;float spec=0.;vec3 emis=vec3(0.);float bk=1.;float land=0.;float ocean=0.;
  if(uType==0){ // 지구형
    float c=fbm(q*.9,6)+.25*fbm(q*3.1,3);h=c;
    float lat=abs(p.y);
    if(c<uSea){
      float dep=clamp((uSea-c)*3.,0.,1.);
      alb=mix(vec3(.04,.22,.34),vec3(.008,.04,.13),dep);spec=1.;bk=.05;ocean=1.;
      if(uBoil>0.){alb=mix(alb,vec3(.22,.2,.19)*(.7+.3*snoise(q*9.)),uBoil);spec*=1.-uBoil;bk=mix(bk,1.,uBoil);}
    }else{
      land=1.;float e=(c-uSea)*2.4;float moist=fbm(q*1.7+5.,3);
      vec3 grass=vec3(.16,.33,.1),forest=vec3(.05,.19,.06),desert=vec3(.7,.52,.3),rock=vec3(.36,.31,.26),sand=vec3(.74,.66,.47);
      alb=mix(grass,forest,smoothstep(0.,.35,moist));
      alb=mix(alb,desert,smoothstep(.05,-.25,moist)*smoothstep(.65,.15,lat));
      alb=mix(sand,alb,smoothstep(0.,.03,e));
      alb=mix(alb,rock,smoothstep(.3,.55,e));
      alb=mix(alb,vec3(.95),smoothstep(.55,.75,e));
    }
    float ice=smoothstep(.8,.88,lat+fbm(q*2.,3)*.12);alb=mix(alb,vec3(.92,.95,1.),ice);spec*=1.-ice;
  }else if(uType==1){ // 사막(화성형)
    float c=fbm(q,6);h=c*.6+craterField(p*6.+uSeed)*.5*lod;
    alb=mix(vec3(.5,.2,.1),vec3(.78,.44,.24),smoothstep(-.35,.45,c));
    alb=mix(alb,vec3(.26,.13,.08),smoothstep(.05,.45,fbm(q*.6+3.,3))*.55);
    float cap=smoothstep(.86,.92,abs(p.y)+fbm(q*3.,3)*.06);alb=mix(alb,vec3(.95,.93,.9),cap);
  }else if(uType==2){ // 달형
    float c=fbm(q*1.2,5);float maria=smoothstep(.0,.22,fbm(q*.5+7.,3));
    h=c*.35+craterField(p*5.+uSeed)*.7;if(lod>0.)h+=craterField(p*13.+uSeed*2.)*.35*lod;
    alb=mix(vec3(.6,.59,.56),vec3(.27,.27,.28),maria);alb*=.85+.3*c;
  }else if(uType==3){ // 가스 거인
    float lat=p.y;float rs=.015+.03*sin(lat*9.+uSeed);float ang=uTime*rs;
    vec3 pr=vec3(cos(ang)*p.x-sin(ang)*p.z,p.y,sin(ang)*p.x+cos(ang)*p.z);
    float w=fbm(pr*vec3(2.,6.,2.)+uSeed,5);
    float b=lat*5.5+w*.85;float s=sin(b*3.1416);
    alb=mix(uC1,uC2,smoothstep(-.7,.7,s));
    alb=mix(alb,uC3,smoothstep(.3,.95,sin(b*1.7+1.))*.65);
    alb*=.9+.2*fbm(pr*vec3(8.,30.,8.),3);
    vec3 sc=normalize(vec3(.8,-.32,.5));float sd=length((pr-sc)*vec3(1.,1.9,1.))+snoise(pr*14.)*.03;
    alb=mix(alb,uC2*vec3(1.3,.75,.6),smoothstep(.2,.1,sd)*.85);
    bk=0.;
  }else if(uType==4){ // 용암
    float c=fbm(q*1.3,6);h=c;
    float cr=pow(1.-abs(snoise(q*2.4+vec3(0.,uTime*.02,0.))),14.)+pow(1.-abs(snoise(q*6.+3.)),20.)*.6;
    float pools=smoothstep(-.15,-.35,c);
    alb=mix(vec3(.07,.05,.05),vec3(.2,.15,.13),smoothstep(-.3,.5,c));
    emis=lavaRamp(.55+.45*snoise(q*7.+uTime*.15))*(cr*1.8+pools*2.4);
    h-=cr*.3;
  }else{ // 얼음
    float c=fbm(q,5);float cr=pow(1.-abs(snoise(q*3.)),18.)+pow(1.-abs(snoise(q*7.+4.)),24.)*.6;
    alb=mix(vec3(.72,.85,.94),vec3(.95,.98,1.),smoothstep(-.3,.4,c));alb=mix(alb,vec3(.2,.45,.65),clamp(cr,0.,1.)*.75);
    spec=.35;h=c*.5-cr*.35;
  }
  // 크레이터
  float heat=0.,bowl=0.,scorch=0.,rim=0.;
  for(int i=0;i<MAXC;i++){
    if(i>=uCCount)break;
    vec4 cc=uCraters[i];float a=acos(clamp(dot(p,cc.xyz),-1.,1.));float x=a/cc.w;
    float age=max(uNow-uCBirth[i],0.);
    float cool=exp(-age/(3.+cc.w*45.));
    bowl=max(bowl,smoothstep(1.,.7,x));
    rim=max(rim,exp(-pow((x-1.08)*5.,2.)));
    scorch=max(scorch,smoothstep(2.8,.9,x)*(.5+.5*exp(-age*.01)));
    heat=max(heat,cool*smoothstep(1.15,.15,x));
  }
  float crk=pow(1.-abs(snoise(p*22.+uSeed)),5.);
  if(uType==3){
    alb=mix(alb,vec3(.1,.07,.05),scorch*.8);
    emis+=lavaRamp(heat)*heat*1.5;
  }else{
    vec3 reg=mix(vec3(.3,.26,.23),vec3(dot(alb,vec3(.33)))*.8,.4)*(.7+.3*snoise(p*30.));
    alb=mix(alb,alb*.3,scorch*.75);
    alb=mix(alb,reg,bowl);
    alb+=rim*.06*(1.-heat);
    spec*=1.-max(bowl,scorch);ocean*=1.-bowl;
    emis+=lavaRamp(heat*.6)*heat*(.15+1.2*crk);
    h+=(crk*.15-.1)*bowl;
  }
  // 전 지표 용융
  if(uMolten>.001){
    float m=clamp(uMolten,0.,1.5);
    float mc=pow(1.-abs(snoise(p*5.+uSeed+vec3(uTime*.03))),4.)+pow(1.-abs(snoise(p*13.-uTime*.02)),8.)*.5;
    alb=mix(alb,vec3(.05,.035,.03),smoothstep(0.,.5,m));
    emis+=lavaRamp(.12+mc*.32)*min(m,1.)*(.07+.85*mc);
    spec*=1.-smoothstep(0.,.4,m);
  }
  // 조명
  vec3 gN=normalize(vWNorm);
  vec3 N=bk*lod>0.?bumpN(gN,vWPos,h,uBump*bk*lod):gN;
  vec3 L=normalize(uLightPos-vWPos);vec3 V=normalize(uCamPos-vWPos);
  float ndl=dot(N,L);
  float diff=max(ndl,0.)*smoothstep(-.12,.12,dot(gN,L));
  vec3 col=alb*uLightCol*diff+alb*.012;
  vec3 H=normalize(L+V);
  float fres=.04+.96*pow(1.-max(dot(N,V),0.),5.);
  col+=uLightCol*spec*(pow(max(dot(N,H),0.),120.)*.45+pow(max(dot(N,H),0.),12.)*.04+fres*.06)*diff;
  // 대기 산란 (낮쪽 테두리)
  col=mix(col,uAtmo*uLightCol*diff*.55,pow(1.-max(dot(gN,V),0.),2.5)*uAtmoK*.75);
  // 야간 도시 불빛
  if(uType==0){
    float night=1.-smoothstep(-.15,.05,dot(gN,L));
    float lights=smoothstep(.62,.8,snoise(p*45.)*.5+.5)*smoothstep(.1,.5,fbm(q*3.5,2)+.25);
    emis+=vec3(1.,.68,.32)*lights*land*night*.9*(1.-smoothstep(0.,.2,uMolten))*(1.-scorch);
  }
  // 충돌 섬광
  vec3 fd=uFlashPos-vWPos;float fl=1./(1.+dot(fd,fd)*.004);
  col+=alb*uFlashCol*fl*max(dot(gN,normalize(fd))+.25,0.);
  col+=emis;
  gl_FragColor=vec4(col,1.);
}`;

export function makePlanetMaterial(pr, R) {
  const craters = Array.from({ length: MAXC }, () => new THREE.Vector4(0, 1, 0, 0.001));
  const births = new Array(MAXC).fill(-1e5);
  const c = pr.c || [[.8, .7, .5], [.6, .4, .3], [.9, .9, .85]];
  return new THREE.ShaderMaterial({
    uniforms: {
      ...GU,
      uType: { value: pr.ptype }, uSeed: { value: pr.seed ?? Math.random() * 50 }, uSea: { value: pr.sea ?? 0 },
      uMolten: { value: 0 }, uBoil: { value: 0 }, uBump: { value: R * 0.32 },
      uAtmo: { value: new THREE.Color(...(pr.atmo || [0, 0, 0])) }, uAtmoK: { value: pr.atmoK || 0 },
      uC1: { value: new THREE.Color(...c[0]) }, uC2: { value: new THREE.Color(...c[1]) }, uC3: { value: new THREE.Color(...c[2]) },
      uCraters: { value: craters }, uCBirth: { value: births }, uCCount: { value: 0 },
    },
    defines: { MAXC },
    vertexShader: PLANET_VS,
    fragmentShader: PLANET_FS,
    extensions: { derivatives: true },
  });
}

// 구름 껍질 (지표 머티리얼의 크레이터 유니폼을 공유)
const CLOUD_FS = /* glsl */`
uniform float uTime,uSeed,uCov,uLoss;uniform vec3 uLightPos,uLightCol,uCamPos,uCloudCol;
varying vec3 vDir; varying vec3 vWPos; varying vec3 vWNorm;
${CRATER_UNIFORMS}
${NOISE}
void main(){
  vec3 p=normalize(vDir);float a=uTime*.008;
  vec3 pr=vec3(cos(a)*p.x-sin(a)*p.z,p.y,sin(a)*p.x+cos(a)*p.z);
  vec3 q=pr*2.4+uSeed+vec3(0.,0.,uTime*.004);
  float w=fbm(q+fbm(q*1.6,3)*.7,5)*.5+.5;
  float c=smoothstep(uCov,uCov+.28,w);
  for(int i=0;i<MAXC;i++){
    if(i>=uCCount)break;
    vec4 cc=uCraters[i];float age=max(uNow-uCBirth[i],0.);
    float cr=cc.w*(1.6+min(age*.25,2.5));
    float x=acos(clamp(dot(p,cc.xyz),-1.,1.))/cr;
    c*=mix(1.,smoothstep(.6,1.,x),exp(-age*.015));
  }
  vec3 N=normalize(vWNorm);vec3 L=normalize(uLightPos-vWPos);
  float d=max(dot(N,L),0.)*smoothstep(-.15,.15,dot(N,L));
  vec3 col=uCloudCol*(uLightCol*d*.64+.01);
  gl_FragColor=vec4(col,c*(1.-uLoss)*.95);
}`;

export function makeCloudMaterial(pr, surfMat) {
  const u = surfMat.uniforms;
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: GU.uTime, uLightPos: GU.uLightPos, uLightCol: GU.uLightCol, uCamPos: GU.uCamPos, uNow: GU.uNow,
      uSeed: { value: Math.random() * 40 }, uCov: { value: pr.clouds }, uLoss: { value: 0 },
      uCloudCol: { value: new THREE.Color(...(pr.cloudCol || [1, 1, 1])) },
      uCraters: u.uCraters, uCBirth: u.uCBirth, uCCount: u.uCCount,
    },
    defines: { MAXC },
    vertexShader: PLANET_VS, fragmentShader: CLOUD_FS,
    transparent: true, depthWrite: false,
  });
}

// 대기 (광선 최근접 거리로 두께 근사)
export function makeAtmoMaterial(pr) {
  return new THREE.ShaderMaterial({
    uniforms: {
      uLightPos: GU.uLightPos, uCamPos: GU.uCamPos, uCenter: { value: new THREE.Vector3() },
      uR: { value: 1 }, uRa: { value: 1.1 }, uAtmo: { value: new THREE.Color(...(pr.atmo || [.4, .6, 1])) }, uK: { value: pr.atmoK || 0 },
    },
    vertexShader: `varying vec3 vWPos;void main(){vec4 wp=modelMatrix*vec4(position,1.);vWPos=wp.xyz;gl_Position=projectionMatrix*viewMatrix*wp;}`,
    fragmentShader: /* glsl */`
uniform vec3 uLightPos,uCamPos,uCenter,uAtmo;uniform float uR,uRa,uK;varying vec3 vWPos;
void main(){
  vec3 rd=normalize(vWPos-uCamPos);vec3 oc=uCenter-uCamPos;float t=dot(oc,rd);
  vec3 cp=uCamPos+rd*t;float b=length(cp-uCenter);
  float dens;
  if(b<uR){float f=b/uR;dens=.05+.45*pow(f,10.);}
  else{float x=clamp((b-uR)/(uRa-uR),0.,1.);dens=exp(-x*4.)*(1.-x)*1.15;}
  vec3 L=normalize(uLightPos-uCenter);
  vec3 sp=normalize(cp-uCenter);
  float sun=smoothstep(-.35,.45,dot(sp,L));
  float sunset=exp(-pow(dot(sp,L)*3.,2.));
  vec3 col=mix(uAtmo,vec3(1.,.45,.2),sunset*.55)*dens*sun*uK*1.4;
  gl_FragColor=vec4(col,1.);
}`,
    blending: THREE.AdditiveBlending, transparent: true, depthWrite: false,
  });
}

// 항성 표면
export function makeStarMaterial(color) {
  return new THREE.ShaderMaterial({
    uniforms: { uTime: GU.uTime, uCamPos: GU.uCamPos, uColor: { value: new THREE.Color(color) }, uPulse: { value: 1 }, uSeed: { value: Math.random() * 30 } },
    vertexShader: PLANET_VS,
    fragmentShader: /* glsl */`
uniform float uTime,uPulse,uSeed;uniform vec3 uColor,uCamPos;
varying vec3 vDir; varying vec3 vWPos; varying vec3 vWNorm;
${NOISE}
void main(){
  vec3 p=normalize(vDir);
  float n=fbm(p*3.5+uSeed+vec3(uTime*.04),4);
  float g=snoise(p*28.+uTime*.25)*.5+.5;
  float spots=smoothstep(.45,.6,fbm(p*1.6+uSeed*2.+uTime*.01,3));
  vec3 col=uColor*(2.4+n*1.4+g*.7)*(1.-spots*.6);
  float mu=max(dot(normalize(vWNorm),normalize(uCamPos-vWPos)),0.);
  col*=.45+.55*pow(mu,.45);
  gl_FragColor=vec4(col*uPulse,1.);
}`,
  });
}

// 블랙홀 강착원반
export function makeDiskMaterial() {
  return new THREE.ShaderMaterial({
    uniforms: { uTime: GU.uTime, uCamPos: GU.uCamPos, uRin: { value: 1 }, uRout: { value: 4 }, uFeed: { value: 0 } },
    vertexShader: /* glsl */`
varying vec3 vL;varying vec3 vWPos;varying vec3 vTan;
void main(){vL=position;vec4 wp=modelMatrix*vec4(position,1.);vWPos=wp.xyz;
  float a=atan(position.y,position.x);vTan=normalize(mat3(modelMatrix)*vec3(-sin(a),cos(a),0.));
  gl_Position=projectionMatrix*viewMatrix*wp;}`,
    fragmentShader: /* glsl */`
uniform float uTime,uRin,uRout,uFeed;uniform vec3 uCamPos;varying vec3 vL;varying vec3 vWPos;varying vec3 vTan;
${NOISE}
void main(){
  float r=length(vL.xy);float t=clamp((r-uRin)/(uRout-uRin),0.,1.);float ang=atan(vL.y,vL.x);
  float om=2.2/pow(r/uRin,1.5);float a2=ang-uTime*om;
  float rr=r/uRin;
  float s=fbm(vec3(cos(a2)*rr*1.3,sin(a2)*rr*1.3,rr*2.5),4)*.5+.5;
  vec3 hot=mix(vec3(1.,.96,.88),vec3(1.,.55,.15),smoothstep(0.,.35,t));hot=mix(hot,vec3(.55,.1,.02),smoothstep(.35,1.,t));
  float inten=pow(1.-t,2.2)*3.2*(.35+s*1.3)*smoothstep(0.,.04,t)*smoothstep(1.,.75,t);
  vec3 V=normalize(uCamPos-vWPos);float dop=1.+.75*dot(vTan,V);
  gl_FragColor=vec4(hot*inten*dop*dop*(1.+uFeed*1.5),1.);
}`,
    blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, side: THREE.DoubleSide,
  });
}

// 중력 렌즈 후처리
export const LensShader = {
  uniforms: { tDiffuse: { value: null }, uBH: { value: [0, 1, 2, 3].map(() => new THREE.Vector4()) }, uCount: { value: 0 }, uAspect: { value: 1 } },
  vertexShader: `varying vec2 vUv;void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
  fragmentShader: /* glsl */`
uniform sampler2D tDiffuse;uniform vec4 uBH[4];uniform int uCount;uniform float uAspect;varying vec2 vUv;
void main(){
  vec2 uv=vUv;float shadow=1.;vec2 asp=vec2(uAspect,1.);
  for(int i=0;i<4;i++){
    if(i>=uCount)break;
    vec4 b=uBH[i];vec2 d=(vUv-b.xy)*asp;float r=max(length(d),1e-4);
    float E=b.z*2.6;
    float src=r-E*E/r;
    float taper=smoothstep(E*14.,E*4.,r);
    vec2 dir=d/r;
    uv+=dir*(src-r)*taper/asp;
    shadow*=smoothstep(b.z*2.2,b.z*2.7,r);
  }
  vec3 c=texture2D(tDiffuse,uv).rgb*shadow;
  gl_FragColor=vec4(c,1.);
}`,
};

// 최종 색보정: 비네팅 + 약한 색수차 + 필름 그레인
export const GradeShader = {
  uniforms: { tDiffuse: { value: null }, uTime: { value: 0 }, uAspect: { value: 1 }, uVig: { value: .38 }, uCA: { value: .0028 }, uGrain: { value: .035 } },
  vertexShader: `varying vec2 vUv;void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
  fragmentShader: /* glsl */`
uniform sampler2D tDiffuse;uniform float uTime,uAspect,uVig,uCA,uGrain;varying vec2 vUv;
float hash(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453);}
void main(){
  vec2 d=vUv-.5;vec2 da=d*vec2(uAspect,1.);float r2=dot(da,da);
  vec2 o=d*uCA*(.4+r2*2.5);
  vec3 c=vec3(texture2D(tDiffuse,vUv+o).r,texture2D(tDiffuse,vUv).g,texture2D(tDiffuse,vUv-o).b);
  c*=1.-uVig*smoothstep(.04,.85,r2);
  float g=hash(vUv*vec2(1733.,977.)+fract(uTime*7.31))-.5;
  c+=g*uGrain*(.04+min(dot(c,vec3(.33)),1.)*.5);
  gl_FragColor=vec4(max(c,0.),1.);
}`,
};

// 하늘 배경 (성운 + 은하수)
export function makeSkyMaterial() {
  return new THREE.ShaderMaterial({
    uniforms: {},
    vertexShader: `varying vec3 vDir;void main(){vDir=position;vec4 wp=modelMatrix*vec4(position,1.);gl_Position=projectionMatrix*viewMatrix*wp;}`,
    fragmentShader: /* glsl */`
varying vec3 vDir;
${NOISE}
void main(){
  vec3 d=normalize(vDir);
  float n=fbm(d*2.2+1.3,5)*.5+.5;float n2=fbm(d*4.5+7.,4)*.5+.5;
  float band=exp(-pow(dot(d,normalize(vec3(.35,1.,.15)))*3.2,2.));
  vec3 col=vec3(.2,.08,.38)*pow(n,3.2)*.42+vec3(.03,.16,.36)*pow(n2,3.5)*.38;
  col+=vec3(.55,.5,.46)*band*pow(n*n2,1.4)*.32;
  col*=1.-band*smoothstep(.5,.72,n2)*.7;
  gl_FragColor=vec4(col,1.);
}`,
    side: THREE.BackSide, depthWrite: false,
  });
}

// 별 점 / 불꽃 입자 공용
export function makePointsMaterial(additive) {
  return new THREE.ShaderMaterial({
    uniforms: { uScale: { value: 500 }, uTime: GU.uTime },
    vertexShader: /* glsl */`
attribute vec4 aColor;attribute float aSize;varying vec4 vC;uniform float uScale;
void main(){vC=aColor;vec4 mv=modelViewMatrix*vec4(position,1.);vC.a*=smoothstep(aSize*1.5,aSize*7.,-mv.z);gl_PointSize=clamp(aSize*uScale/-mv.z,1.,200.);gl_Position=projectionMatrix*mv;}`,
    fragmentShader: additive ? /* glsl */`
varying vec4 vC;void main(){float r=length(gl_PointCoord-.5)*2.;float a=smoothstep(1.,0.,r);a*=a;gl_FragColor=vec4(vC.rgb*a*vC.a,1.);}`
      : /* glsl */`
varying vec4 vC;void main(){float r=length(gl_PointCoord-.5)*2.;float a=smoothstep(1.,.1,r);gl_FragColor=vec4(vC.rgb,a*a*vC.a);}`,
    blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
    transparent: true, depthWrite: false,
  });
}

export function makeStarfieldMaterial() {
  return new THREE.ShaderMaterial({
    uniforms: { uTime: GU.uTime, uPR: { value: 1 } },
    vertexShader: /* glsl */`
attribute vec3 aColor;attribute float aSize;attribute float aPhase;varying vec3 vC;uniform float uTime,uPR;
void main(){vC=aColor*(.75+.25*sin(uTime*(1.5+aPhase)+aPhase*20.));gl_PointSize=aSize*uPR;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader: `varying vec3 vC;void main(){float r=length(gl_PointCoord-.5)*2.;float a=exp(-r*r*5.);gl_FragColor=vec4(vC*a,1.);}`,
    blending: THREE.AdditiveBlending, transparent: true, depthWrite: false,
  });
}

// 충격파 링 (평면) / 구형 충격파
export function makeRingMaterial() {
  return new THREE.ShaderMaterial({
    uniforms: { uA: { value: 1 }, uColor: { value: new THREE.Color(1, .7, .4) }, uW: { value: .08 } },
    vertexShader: `varying vec2 vUv;void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader: `uniform float uA,uW;uniform vec3 uColor;varying vec2 vUv;void main(){float r=length(vUv*2.-1.);float a=exp(-pow((r-.88)/uW,2.))+smoothstep(.9,0.,r)*.025;a*=smoothstep(1.,.95,r);gl_FragColor=vec4(uColor*a*uA*.7,1.);}`,
    blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, side: THREE.DoubleSide,
  });
}
export function makeShellMaterial() {
  return new THREE.ShaderMaterial({
    uniforms: { uA: { value: 1 }, uColor: { value: new THREE.Color(1, .8, .6) }, uCamPos: GU.uCamPos },
    vertexShader: `varying vec3 vN;varying vec3 vW;void main(){vec4 wp=modelMatrix*vec4(position,1.);vW=wp.xyz;vN=normalize(mat3(modelMatrix)*normal);gl_Position=projectionMatrix*viewMatrix*wp;}`,
    fragmentShader: `uniform float uA;uniform vec3 uColor,uCamPos;varying vec3 vN;varying vec3 vW;void main(){float f=pow(1.-abs(dot(normalize(vN),normalize(uCamPos-vW))),3.);gl_FragColor=vec4(uColor*f*uA,1.);}`,
    blending: THREE.AdditiveBlending, transparent: true, depthWrite: false,
  });
}

// 궤적 선 (끝으로 갈수록 투명)
export function makeTrailMaterial(color) {
  return new THREE.ShaderMaterial({
    uniforms: { uColor: { value: new THREE.Color(color) }, uA: { value: .55 } },
    vertexShader: `attribute float aT;varying float vT;void main(){vT=aT;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader: `uniform vec3 uColor;uniform float uA;varying float vT;void main(){gl_FragColor=vec4(uColor*vT*vT*uA,1.);}`,
    blending: THREE.AdditiveBlending, transparent: true, depthWrite: false,
  });
}

// 표준 머티리얼에 '열(heat)' 발광 추가 (instanced=true면 인스턴스 속성 사용)
export function addHeat(mat, instanced) {
  mat.userData.uHeat = { value: 0 };
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uHeat = mat.userData.uHeat;
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', `#include <common>\n${instanced ? 'attribute float aHeat;' : 'uniform float uHeat;'}\nvarying float vHeat;`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>\nvHeat=${instanced ? 'aHeat' : 'uHeat'};`);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying float vHeat;')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance+=mix(vec3(.9,.1,0.),vec3(1.,.55,.18),vHeat)*vHeat*vHeat*2.4;');
  };
  return mat;
}

// 방사형 그라디언트 텍스처 (섬광/코로나)
export function glowTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const g = c.getContext('2d'); const gr = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.15, 'rgba(255,255,255,.75)');
  gr.addColorStop(0.4, 'rgba(255,255,255,.18)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
