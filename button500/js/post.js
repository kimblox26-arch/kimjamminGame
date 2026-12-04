// 후처리: 멀티샘플 HDR → 블룸 → 색보정·비네트·필름 그레인 → 톤매핑(ACES)·sRGB
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';

export const QUALITY = {
  high: { pr: 2, samples: 4, bloom: true, shadow: 2048, tex: 1024, dust: true },
  medium: { pr: 1.5, samples: 2, bloom: true, shadow: 1024, tex: 1024, dust: true },
  low: { pr: 1, samples: 0, bloom: false, shadow: 1024, tex: 512, dust: false },
};

const Grade = {
  uniforms: { tDiffuse: { value: null }, uTime: { value: 0 }, uDark: { value: 0 }, uSat: { value: 1.08 }, uVig: { value: 0.55 } },
  vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
  fragmentShader: /* glsl */`
    uniform sampler2D tDiffuse; uniform float uTime, uDark, uSat, uVig; varying vec2 vUv;
    float rnd(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233)) + uTime * 61.7) * 43758.5453); }
    void main(){
      vec2 d = vUv - .5;
      // 가장자리 살짝 색수차
      float ca = dot(d, d) * 0.006;
      vec3 c = vec3(texture2D(tDiffuse, vUv + d * ca).r, texture2D(tDiffuse, vUv).g, texture2D(tDiffuse, vUv - d * ca).b);
      float l = dot(c, vec3(.2126, .7152, .0722));
      c = mix(vec3(l), c, uSat);
      c *= 1. - uVig * smoothstep(.25, .85, length(d * vec2(1.1, 1.)));
      c *= 1. - uDark * smoothstep(.12, .6, length(d));
      c *= 1. + (rnd(vUv) - .5) * .045;
      gl_FragColor = vec4(c, 1.);
    }`,
};

export class Post {
  constructor(renderer) { this.r = renderer; this.q = null; }

  setQuality(name) {
    const q = this.q = QUALITY[name] || QUALITY.high;
    const r = this.r;
    r.setPixelRatio(Math.min(devicePixelRatio, q.pr));
    const w = innerWidth, h = innerHeight, pr = r.getPixelRatio();
    this.composer?.dispose();
    const rt = new THREE.WebGLRenderTarget(w * pr, h * pr, { type: THREE.HalfFloatType, samples: q.samples });
    const c = this.composer = new EffectComposer(r, rt);
    this.rp = new RenderPass(new THREE.Scene(), new THREE.PerspectiveCamera());
    c.addPass(this.rp);
    this.bloom = null;
    if (q.bloom) { this.bloom = new UnrealBloomPass(new THREE.Vector2(w, h), 0.4, 0.35, 1); c.addPass(this.bloom); }
    this.grade = new ShaderPass(Grade); c.addPass(this.grade);
    c.addPass(new OutputPass());
    this.setSize(w, h);
  }
  setSize(w, h) { this.r.setSize(w, h); this.composer.setPixelRatio(this.r.getPixelRatio()); this.composer.setSize(w, h); }
  set dark(v) { this.grade.uniforms.uDark.value = v; }
  render(scene, cam, dt, look = {}) {
    this.rp.scene = scene; this.rp.camera = cam;
    const u = this.grade.uniforms;
    u.uTime.value = (u.uTime.value + dt) % 100;
    u.uSat.value = look.sat ?? 1.08; u.uVig.value = look.vig ?? 0.55;
    if (this.bloom) { this.bloom.strength = look.bloom ?? 0.55; this.bloom.threshold = look.threshold ?? 0.9; }
    this.r.toneMappingExposure = look.exposure ?? 1;
    this.composer.render(dt);
  }
}
