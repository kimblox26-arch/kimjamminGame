// GPU 구슬 물리 엔진
// 모든 구슬 쌍에 대해 만유인력 + 접촉력(비선형 스프링 + 감쇠 + 마찰 + 약한 응집)을 계산한다.
// 접촉에서 잃은 운동에너지는 그 구슬의 열이 되어, 녹으면 빛나고 마찰·응집이 줄어든다.
import * as THREE from 'three';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';

const VS = `void main(){gl_Position=vec4(position.xy,0.,1.);}`;

const VEL_FS = /* glsl */`
precision highp float;precision highp int;
uniform sampler2D tPos,tVel,tProp;
uniform int uW,uN;
uniform float uDt,uG,uEps2,uK,uZeta,uMu,uRmax,uCool,uMelt,uCoh,uTime,uSettle,uDrag;
void main(){
  ivec2 ij=ivec2(gl_FragCoord.xy);
  int i=ij.y*uW+ij.x;
  vec4 pi=texelFetch(tPos,ij,0);
  vec4 vi=texelFetch(tVel,ij,0);
  if(i>=uN||pi.w<=0.){gl_FragColor=vi;return;}
  vec4 qi=texelFetch(tProp,ij,0);           // x 반지름, y 마찰 배율(기체 0), w 주인 천체 번호 + 응집 배율
  float ri=qi.x,mi=pi.w,oi=floor(qi.w),ci=fract(qi.w)/.9;
  bool young=vi.w<0.;                         // 막 생긴 천체: 열 없이 자리 잡기 (음수 열 = 남은 정착 시간)
  float w=sqrt(uK);
  vec3 acc=vec3(0.);float dis=0.;bool foreign=false;
  float reach=ri+uRmax;reach*=reach*1.1;
  for(int j=0;j<uN;j++){
    ivec2 jj=ivec2(j-(j/uW)*uW,j/uW);
    vec4 pj=texelFetch(tPos,jj,0);
    vec3 d=pj.xyz-pi.xyz;
    float r2=dot(d,d);
    float inv=inversesqrt(r2+uEps2);
    acc+=d*(uG*pj.w*inv*inv*inv);
    if(r2<reach&&j!=i&&pj.w>0.){
      vec4 qj=texelFetch(tProp,jj,0);
      float R=ri+qj.x;
      if(r2<R*R*1.0816){
        float dist=sqrt(r2)+1e-7;
        vec3 n=d/dist;
        vec4 vj=texelFetch(tVel,jj,0);
        vec3 vr=vj.xyz-vi.xyz;
        float vn=dot(vr,n);
        float me=mi*pj.w/(mi+pj.w);
        float ov=R-dist;
        float hot=clamp(max(vi.w,vj.w),0.,1.);
        bool other=floor(qj.w)!=oi;
        if(other&&vn<-.02*w*R)foreign=true;
        float zeta=(young&&!other)?.24:uZeta;
        if(ov>0.){
          float fs=uK*me*ov*(1.+4.*min(ov/R,.5));     // 깊이 눌릴수록 단단해짐
          float fd=2.*zeta*w*me*vn;                    // 감쇠 (가까워질 때 반발 증가)
          float fn=max(fs-fd,0.);
          acc-=n*(fn/mi);
          vec3 vt=vr-vn*n;
          float muE=uMu*min(qi.y,qj.y)*(1.-.85*hot);
          vec3 ft=vt*(2.*zeta*w*me*muE);
          float fl=length(ft),cap=muE*fn;
          if(fl>cap&&fl>0.)ft*=cap/fl;
          acc+=ft/mi;
          dis+=abs(fd*vn)+max(dot(ft,vt),0.);
        }else{
          acc+=n*(uCoh*min(ci,fract(qj.w)/.9)*uK*me*(-ov)*(1.-hot)/mi);  // 거의 닿은 이웃끼리 약한 응집
        }
      }
    }
  }
  vec3 v=(vi.xyz+acc*uDt)*(1.-min(uDrag*uDt,.5));   // uDrag: 평형 계산 때만 쓰는 전체 감쇠
  float h=vi.w;
  if(young&&!foreign)h=min(h+uDt/uSettle,0.);
  else{h=max(h,0.)+dis*.5*uDt/(mi*uMelt);h-=h*uCool*(1.+.4*h)*uDt;}
  gl_FragColor=vec4(v,h);
}`;

const POS_FS = /* glsl */`
precision highp float;precision highp int;
uniform sampler2D tPos,tVel;uniform float uDt;
void main(){
  ivec2 ij=ivec2(gl_FragCoord.xy);
  vec4 p=texelFetch(tPos,ij,0);
  if(p.w>0.)p.xyz+=texelFetch(tVel,ij,0).xyz*uDt;
  gl_FragColor=p;
}`;

// 지정한 범위의 구슬만 CPU 값으로 바꿔 쓰기 (생성·삭제)
const WRITE_FS = /* glsl */`
precision highp float;precision highp int;
uniform sampler2D tSrc,tStage;uniform int uW,uStart,uEnd;
void main(){
  ivec2 ij=ivec2(gl_FragCoord.xy);int i=ij.y*uW+ij.x;
  gl_FragColor=(i>=uStart&&i<uEnd)?texelFetch(tStage,ij,0):texelFetch(tSrc,ij,0);
}`;

export class MarbleSim {
  constructor(renderer, cap) {
    this.r = renderer;
    const W = cap >= 8192 ? 128 : 64, H = Math.ceil(cap / W);
    this.W = W; this.H = H; this.cap = W * H; this.n = 0; this.time = 0;
    const opt = { type: THREE.FloatType, format: THREE.RGBAFormat, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, depthBuffer: false, stencilBuffer: false, generateMipmaps: false };
    this.pos = [new THREE.WebGLRenderTarget(W, H, opt), new THREE.WebGLRenderTarget(W, H, opt)];
    this.vel = [new THREE.WebGLRenderTarget(W, H, opt), new THREE.WebGLRenderTarget(W, H, opt)];
    this.cur = 0;
    const dt = (arr, type, fmt = THREE.RGBAFormat) => { const t = new THREE.DataTexture(arr, W, H, fmt, type); t.minFilter = t.magFilter = THREE.NearestFilter; t.needsUpdate = true; return t; };
    this.propData = new Float32Array(this.cap * 4); this.prop = dt(this.propData, THREE.FloatType);
    this.colData = new Uint8Array(this.cap * 4); this.col = dt(this.colData, THREE.UnsignedByteType); this.col.colorSpace = THREE.SRGBColorSpace;
    this.stPos = new Float32Array(this.cap * 4); this.stagePos = dt(this.stPos, THREE.FloatType);
    this.stVel = new Float32Array(this.cap * 4); this.stageVel = dt(this.stVel, THREE.FloatType);
    this.owner = new Int16Array(this.cap).fill(-1);
    this.rmax = 0;
    this.quad = new FullScreenQuad();
    this.P = { dt: .005, G: 1, eps2: .01, K: 4400, zeta: .2, mu: .5, cool: .04, melt: 4.8, coh: .6, settle: 1, drag: 0 };
    this.matV = new THREE.ShaderMaterial({
      uniforms: {
        tPos: { value: null }, tVel: { value: null }, tProp: { value: this.prop }, uW: { value: W }, uN: { value: 0 },
        uDt: { value: 0 }, uG: { value: 1 }, uEps2: { value: .01 }, uK: { value: 1 }, uZeta: { value: .3 }, uMu: { value: .5 }, uRmax: { value: 0 },
        uCool: { value: 0 }, uMelt: { value: 4.8 }, uCoh: { value: .6 }, uTime: { value: 0 }, uSettle: { value: .6 }, uDrag: { value: 0 },
      }, vertexShader: VS, fragmentShader: VEL_FS, depthTest: false, depthWrite: false,
    });
    this.matP = new THREE.ShaderMaterial({ uniforms: { tPos: { value: null }, tVel: { value: null }, uDt: { value: 0 } }, vertexShader: VS, fragmentShader: POS_FS, depthTest: false, depthWrite: false });
    this.matW = new THREE.ShaderMaterial({ uniforms: { tSrc: { value: null }, tStage: { value: null }, uW: { value: W }, uStart: { value: 0 }, uEnd: { value: 0 } }, vertexShader: VS, fragmentShader: WRITE_FS, depthTest: false, depthWrite: false });
    this.readPos = new Float32Array(this.cap * 4); this.readVel = new Float32Array(this.cap * 4);
    this.clear();
  }
  _draw(mat, target) { this.quad.material = mat; this.r.setRenderTarget(target); this.quad.render(this.r); }
  clear() {
    const r = this.r, prev = r.getClearAlpha(), pc = r.getClearColor(new THREE.Color());
    r.setClearColor(0x000000, 0);
    for (const t of [...this.pos, ...this.vel]) { r.setRenderTarget(t); r.clear(); }
    r.setRenderTarget(null); r.setClearColor(pc, prev);
    this.n = 0; this.rmax = 0; this.time = 0;
    this.propData.fill(0); this.colData.fill(0); this.owner.fill(-1);
    this.prop.needsUpdate = this.col.needsUpdate = true;
  }
  get posTex() { return this.pos[this.cur].texture; }
  get velTex() { return this.vel[this.cur].texture; }
  get velOldTex() { return this.vel[1 - this.cur].texture; }
  // [start, end) 범위를 stPos/stVel 값으로 덮어씀
  write(start, end) {
    this.stagePos.needsUpdate = this.stageVel.needsUpdate = true;
    const a = this.cur, b = 1 - a, u = this.matW.uniforms;
    u.uStart.value = start; u.uEnd.value = end;
    u.tSrc.value = this.pos[a].texture; u.tStage.value = this.stagePos; this._draw(this.matW, this.pos[b]);
    u.tSrc.value = this.vel[a].texture; u.tStage.value = this.stageVel; this._draw(this.matW, this.vel[b]);
    // 이전 속도 버퍼도 같은 값으로 (열 변화율 표시가 튀지 않게)
    u.tSrc.value = this.vel[b].texture; this._draw(this.matW, this.vel[a]);
    this.cur = b;
    this.r.setRenderTarget(null);
    this.prop.needsUpdate = this.col.needsUpdate = true;
  }
  step(n) {
    const P = this.P, v = this.matV.uniforms, p = this.matP.uniforms;
    v.uN.value = this.n; v.uDt.value = P.dt; v.uG.value = P.G; v.uEps2.value = P.eps2; v.uK.value = P.K; v.uZeta.value = P.zeta; v.uMu.value = P.mu;
    v.uRmax.value = this.rmax; v.uCool.value = P.cool; v.uMelt.value = P.melt; v.uCoh.value = P.coh; v.uSettle.value = P.settle; v.uDrag.value = P.drag;
    p.uDt.value = P.dt;
    for (let k = 0; k < n; k++) {
      const a = this.cur, b = 1 - a;
      v.uTime.value = this.time;
      v.tPos.value = this.pos[a].texture; v.tVel.value = this.vel[a].texture; this._draw(this.matV, this.vel[b]);
      p.tPos.value = this.pos[a].texture; p.tVel.value = this.vel[b].texture; this._draw(this.matP, this.pos[b]);
      this.cur = b; this.time += P.dt;
    }
    this.r.setRenderTarget(null);
  }
  // GPU 상태를 CPU로 읽기 (덩어리 분석용)
  read() {
    const H = Math.max(1, Math.ceil(this.n / this.W));
    this.r.readRenderTargetPixels(this.pos[this.cur], 0, 0, this.W, H, this.readPos);
    this.r.readRenderTargetPixels(this.vel[this.cur], 0, 0, this.W, H, this.readVel);
  }
}

// 구슬 그리기: 화면을 향한 사각형에 구를 그려 넣고(깊이까지 계산), 실제 사진 색 + 햇빛 + 그림자 + 열 발광
export function makeMarbleMaterial(sim) {
  return new THREE.ShaderMaterial({
    uniforms: {
      tPos: { value: null }, tVel: { value: null }, tVelOld: { value: null }, tProp: { value: sim.prop }, tCol: { value: sim.col },
      uW: { value: sim.W }, uPx: { value: 500 }, uDt: { value: .005 }, uLightV: { value: new THREE.Vector3(0, 0, 1) }, uLightCol: { value: new THREE.Color(1.42, 1.36, 1.28) },
      uOcc: { value: Array.from({ length: 8 }, () => new THREE.Vector4()) }, uOccN: { value: 0 }, uShock: { value: 1 },
      uCut: { value: 0 }, uCutC: { value: new THREE.Vector3() }, uSizeMul: { value: 1.3 },
    },
    vertexShader: /* glsl */`
precision highp float;precision highp int;
uniform sampler2D tPos,tVel,tVelOld,tProp,tCol;uniform int uW;uniform float uPx,uDt,uCut,uSizeMul;uniform vec3 uCutC;
varying vec2 vUv;varying vec3 vC;varying float vR;varying vec3 vCol;varying float vHeat;varying float vShock;
void main(){
  int i=gl_InstanceID;ivec2 ij=ivec2(i-(i/uW)*uW,i/uW);
  vec4 p=texelFetch(tPos,ij,0);
  if(p.w<=0.){gl_Position=vec4(2.,2.,2.,1.);return;}
  float r=texelFetch(tProp,ij,0).x*uSizeMul;
  vec4 v=texelFetch(tVel,ij,0);float ho=texelFetch(tVelOld,ij,0).w;
  vec4 mv=viewMatrix*vec4(p.xyz,1.);
  if(uCut>.5&&mv.z>uCutC.z){gl_Position=vec4(2.,2.,2.,1.);return;}
  float px=r*uPx/max(-mv.z,1e-5);
  float rr=px<1.1?r*1.1/px:r;
  vC=mv.xyz;vR=rr;vUv=position.xy;
  mv.xy+=position.xy*rr;
  vCol=texelFetch(tCol,ij,0).rgb;
  vHeat=v.w;vShock=max(v.w-ho,0.)/uDt;
  gl_Position=projectionMatrix*mv;
}`,
    fragmentShader: /* glsl */`
precision highp float;
uniform mat4 projectionMatrix;
uniform vec3 uLightV,uLightCol;uniform vec4 uOcc[8];uniform int uOccN;uniform float uShock;
varying vec2 vUv;varying vec3 vC;varying float vR;varying vec3 vCol;varying float vHeat;varying float vShock;
// 흑체 복사 색 (온도 K)
vec3 blackbody(float t){
  float x=clamp((t-800.)/5200.,0.,1.);
  vec3 c=mix(vec3(1.,.16,0.),vec3(1.,.5,.1),smoothstep(0.,.15,x));
  c=mix(c,vec3(1.,.83,.52),smoothstep(.15,.45,x));
  return mix(c,vec3(1.,.97,.93),smoothstep(.45,1.,x));
}
void main(){
  float r2=dot(vUv,vUv);if(r2>1.)discard;
  vec3 n=vec3(vUv,sqrt(1.-r2));
  vec3 p=vC+n*vR;
  vec4 cl=projectionMatrix*vec4(p,1.);gl_FragDepth=cl.z/cl.w*.5+.5;
  // 큰 덩어리(행성)가 햇빛을 가리는지 → 밤쪽은 어둡게
  float sh=1.;
  for(int k=0;k<8;k++){
    if(k>=uOccN)break;
    vec4 o=uOcc[k];vec3 oc=p-o.xyz;float b=dot(oc,uLightV);float c=dot(oc,oc)-o.w*o.w;
    if(c<0.)sh=min(sh,smoothstep(-.25,.15,dot(normalize(oc),uLightV)));
    else if(b<0.&&b*b-c>0.)sh=min(sh,1.-smoothstep(0.,o.w*o.w*.08,b*b-c));
  }
  // 큰 천체 안의 구슬은 천체 전체의 둥근 면을 따라 빛을 받음 → 매끈한 행성처럼 보임
  vec3 nb=n;
  for(int k=0;k<8;k++){
    if(k>=uOccN)break;
    vec4 o=uOcc[k];vec3 d=vC-o.xyz;
    if(dot(d,d)<o.w*o.w*1.5){nb=normalize(mix(n,normalize(d),.72));break;}
  }
  float diff=max(dot(nb,uLightV),0.)*sh;
  vec3 col=vCol*(uLightCol*diff+vec3(.03,.035,.05))+vec3(.15,.22,.4)*pow(1.-n.z,3.)*.05;
  // 열(비에너지, 1 = 1 MJ/kg) → 온도 → 흑체 빛
  float T=300.+830.*max(vHeat,0.);
  if(T>750.){
    float I=min(.78,pow((T-750.)/1900.,2.));
    col=mix(col,col*.25,clamp((T-900.)/900.,0.,.8))+blackbody(min(T,4500.))*I*(.8+.35*n.z);
  }
  col+=vec3(1.,.82,.6)*clamp((vShock-1.)*.025,0.,1.2)*uShock;
  gl_FragColor=vec4(col,1.);
}`,
  });
}
