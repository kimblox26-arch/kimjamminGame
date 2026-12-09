// 거울: 가상 카메라로 장면을 반사시켜 렌더 (플레이어 모습이 비침)
import * as THREE from 'three';

export class Mirror extends THREE.Mesh {
  constructor(w, h, res = 512) {
    const rt = new THREE.WebGLRenderTarget(res, Math.round(res * h / w), { type: THREE.HalfFloatType, samples: 4 });
    const mat = new THREE.ShaderMaterial({
      uniforms: { tDiffuse: { value: rt.texture }, textureMatrix: { value: new THREE.Matrix4() }, tint: { value: new THREE.Color(0.9, 0.94, 0.95) } },
      vertexShader: `uniform mat4 textureMatrix; varying vec4 vUv; varying vec2 vU;
        void main(){ vU = uv; vUv = textureMatrix * vec4(position,1.0); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
      fragmentShader: `uniform sampler2D tDiffuse; uniform vec3 tint; varying vec4 vUv; varying vec2 vU;
        float h(vec2 p){ return fract(sin(dot(p, vec2(12.9898,78.233))) * 43758.5453); }
        void main(){
          vec3 c = texture2DProj(tDiffuse, vUv).rgb * tint;
          vec2 e = min(vU, 1.0 - vU); float edge = smoothstep(0.0, 0.06, min(e.x, e.y));
          c *= mix(0.75, 1.0, edge);
          c += 0.015 * h(floor(vU * 300.0)); // 미세한 얼룩
          gl_FragColor = vec4(c, 1.0);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    });
    super(new THREE.PlaneGeometry(w, h), mat);
    this.rt = rt; this.res = res; this.ratio = h / w;
    const cam = new THREE.PerspectiveCamera();
    const plane = new THREE.Plane(), normal = new THREE.Vector3(), mpos = new THREE.Vector3(), cpos = new THREE.Vector3();
    const rot = new THREE.Matrix4(), look = new THREE.Vector3(), clip = new THREE.Vector4(), view = new THREE.Vector3(), target = new THREE.Vector3(), q = new THREE.Vector4();
    const tm = mat.uniforms.textureMatrix.value;
    this.onBeforeRender = (renderer, scene, camera) => {
      mpos.setFromMatrixPosition(this.matrixWorld); cpos.setFromMatrixPosition(camera.matrixWorld);
      rot.extractRotation(this.matrixWorld); normal.set(0, 0, 1).applyMatrix4(rot);
      view.subVectors(mpos, cpos); if (view.dot(normal) > 0) return;
      view.reflect(normal).negate().add(mpos);
      rot.extractRotation(camera.matrixWorld); look.set(0, 0, -1).applyMatrix4(rot).add(cpos);
      target.subVectors(mpos, look).reflect(normal).negate().add(mpos);
      cam.position.copy(view); cam.up.set(0, 1, 0).applyMatrix4(rot).reflect(normal); cam.lookAt(target);
      cam.far = camera.far; cam.updateMatrixWorld(); cam.projectionMatrix.copy(camera.projectionMatrix);
      tm.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1);
      tm.multiply(cam.projectionMatrix).multiply(cam.matrixWorldInverse).multiply(this.matrixWorld);
      plane.setFromNormalAndCoplanarPoint(normal, mpos).applyMatrix4(cam.matrixWorldInverse);
      clip.set(plane.normal.x, plane.normal.y, plane.normal.z, plane.constant);
      const e = cam.projectionMatrix.elements;
      q.x = (Math.sign(clip.x) + e[8]) / e[0]; q.y = (Math.sign(clip.y) + e[9]) / e[5]; q.z = -1; q.w = (1 + e[10]) / e[14];
      clip.multiplyScalar(2 / clip.dot(q));
      e[2] = clip.x; e[6] = clip.y; e[10] = clip.z + 1 - 0.003; e[14] = clip.w;
      this.visible = false;
      const cur = renderer.getRenderTarget(), sh = renderer.shadowMap.autoUpdate;
      renderer.shadowMap.autoUpdate = false;
      renderer.setRenderTarget(rt); renderer.state.buffers.depth.setMask(true);
      if (renderer.autoClear === false) renderer.clear();
      renderer.render(scene, cam);
      renderer.shadowMap.autoUpdate = sh; renderer.setRenderTarget(cur);
      const vp = camera.viewport; if (vp !== undefined) renderer.state.viewport(vp);
      this.visible = true;
    };
  }
  setRes(res) { this.rt.setSize(res, Math.round(res * this.ratio)); }
}
