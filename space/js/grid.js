// 시공간 격자: 3D 격자(질량 쪽으로 휘어짐) / 평면 고무막(중력 우물)
import * as THREE from 'three';

const MAXM = 16;

const VS = /* glsl */`
uniform vec4 uM[${MAXM}];uniform float uMR[${MAXM}];uniform int uN;uniform int uMode;
uniform vec3 uCenter,uCamPos;uniform float uExt,uK,uDrop;
varying float vW;varying float vFade;
void main(){
  vec3 p=position+uCenter;float w=0.;
  if(uMode==1){
    p.y=uCenter.y-uDrop;
    float depth=0.;
    for(int i=0;i<${MAXM};i++){if(i>=uN)break;vec2 d=p.xz-uM[i].xz;depth+=uM[i].w/sqrt(dot(d,d)+uMR[i]*uMR[i]);}
    depth*=uK*.07;
    float dd=min(depth,uExt*.9);
    p.y-=dd;w=dd/(uExt*.12);
    vFade=1.-smoothstep(uExt*.55,uExt,length(position.xz));
  }else{
    vec3 disp=vec3(0.);
    for(int i=0;i<${MAXM};i++){if(i>=uN)break;vec3 dv=uM[i].xyz-p;float r=length(dv)+1e-3;
      float pull=uK*.35*uM[i].w/(r*r+uMR[i]*uMR[i]);pull=min(pull,r*.86);disp+=dv/r*pull;w+=pull;}
    p+=disp;w/=uExt*.04;
    vec3 a=abs(position);vFade=1.-smoothstep(uExt*.5,uExt,max(a.x,max(a.y,a.z)));
  }
  vW=w;
  vFade*=smoothstep(2.,18.,distance(p,uCamPos));
  gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
}`;
const FS = /* glsl */`
uniform float uA;varying float vW;varying float vFade;
void main(){
  float w=clamp(vW,0.,1.5);
  vec3 c=mix(vec3(.45,.6,1.),vec3(1.,.55,.95),smoothstep(.15,.9,w));
  c=mix(c,vec3(1.,.8,.4),smoothstep(.9,1.5,w));
  gl_FragColor=vec4(c*vFade*uA*(.55+w*.9),1.);
}`;

export class SpacetimeGrid {
  constructor(scene) {
    this.uniforms = {
      uM: { value: Array.from({ length: MAXM }, () => new THREE.Vector4()) },
      uMR: { value: new Array(MAXM).fill(1) }, uN: { value: 0 }, uMode: { value: 0 },
      uCenter: { value: new THREE.Vector3() }, uCamPos: { value: new THREE.Vector3() },
      uExt: { value: 120 }, uK: { value: 1 }, uDrop: { value: 20 }, uA: { value: .3 },
    };
    this.mat = new THREE.ShaderMaterial({
      uniforms: this.uniforms, vertexShader: VS, fragmentShader: FS,
      blending: THREE.AdditiveBlending, transparent: true, depthWrite: false,
    });
    this.mesh = new THREE.LineSegments(new THREE.BufferGeometry(), this.mat);
    this.mesh.frustumCulled = false;
    scene.add(this.mesh);
    this.mode = 0; // 0: 3D, 1: 평면, 2: 끔
    this.ext = 0;
  }
  build(ext) {
    this.ext = ext;
    const pts = [];
    if (this.mode === 0) {
      const n = 11, seg = 56, s = ext * 2 / (n - 1);
      this.spacing = s;
      for (let a = 0; a < 3; a++) for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
        const u = -ext + i * s, v = -ext + j * s;
        for (let k = 0; k < seg; k++) {
          const t0 = -ext + (k / seg) * 2 * ext, t1 = -ext + ((k + 1) / seg) * 2 * ext;
          if (a === 0) pts.push(t0, u, v, t1, u, v);
          else if (a === 1) pts.push(u, t0, v, u, t1, v);
          else pts.push(u, v, t0, u, v, t1);
        }
      }
    } else {
      const n = 61, seg = 120, s = ext * 2 / (n - 1);
      this.spacing = s;
      for (let i = 0; i < n; i++) {
        const u = -ext + i * s;
        for (let k = 0; k < seg; k++) {
          const t0 = -ext + (k / seg) * 2 * ext, t1 = -ext + ((k + 1) / seg) * 2 * ext;
          pts.push(t0, 0, u, t1, 0, u, u, 0, t0, u, 0, t1);
        }
      }
    }
    this.mesh.geometry.dispose();
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
    this.mesh.geometry = g;
    this.uniforms.uExt.value = ext;
    this.uniforms.uMode.value = this.mode;
    this.uniforms.uA.value = this.mode === 0 ? .15 : .26;
  }
  setMode(m, ext) { this.mode = m; this.mesh.visible = m !== 2; if (m !== 2) this.build(ext || this.ext); }
  update(bodies, target, camPos, G, drop) {
    if (!this.mesh.visible) return;
    const u = this.uniforms, s = this.spacing;
    u.uCenter.value.set(Math.round(target.x / s) * s, Math.round(target.y / s) * s, Math.round(target.z / s) * s);
    if (this.mode === 1) u.uCenter.value.y = target.y;
    u.uCamPos.value.copy(camPos);
    u.uK.value = G; u.uDrop.value = drop;
    const list = bodies.filter(b => b.alive && b.mass > 0.5).sort((a, b) => b.mass - a.mass).slice(0, MAXM);
    list.forEach((b, i) => { u.uM.value[i].set(b.pos.x, b.pos.y, b.pos.z, b.mass); u.uMR.value[i] = Math.max(b.kind === 'bh' ? b.radius * 1.2 : b.radius, .5); });
    u.uN.value = list.length;
  }
}
