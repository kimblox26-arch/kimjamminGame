// 실제 탐사선 사진 텍스처 불러오기 (NASA / JPL / USGS 등, 출처는 README와 설정 화면)
import * as THREE from 'three';

const BASE = './textures/';
// 덩어리 천체가 쓰는 작은 천체 사진 묶음 (텍스처 배열의 층 순서)
export const LAYERS = ['vesta', 'enceladus', 'ceres', 'mercury', 'io', 'phobos', 'deimos', 'callisto', 'moon', 'mars', 'europa', 'ganymede'];
export const LAYER = Object.fromEntries(LAYERS.map((k, i) => [k, i]));
const BODY_MAPS = ['moon', 'mars', 'mercury', 'venus', 'jupiter', 'saturn', 'uranus', 'neptune', 'sun', 'io', 'europa', 'ganymede', 'callisto', 'ceres', 'vesta', 'phobos', 'deimos', 'enceladus'];

export const TX = { maps: {}, earth: {}, ring: null, layers: null };

export function loadAssets(onProgress, renderer, opts = {}) {
  return new Promise((resolve) => {
    const mgr = new THREE.LoadingManager();
    mgr.onProgress = (_u, l, t) => onProgress?.(l / t);
    mgr.onError = (u) => console.warn('텍스처를 불러오지 못함:', u);
    const tl = new THREE.TextureLoader(mgr);
    const aniso = Math.min(8, renderer.capabilities.getMaxAnisotropy());
    const load = (p, srgb = true) => { const t = tl.load(BASE + p); if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = aniso; return t; };
    for (const n of BODY_MAPS) TX.maps[n] = load(`bodies/${n}-1024.webp`);
    TX.ring = load('bodies/saturn-ring-2048.webp');
    TX.earth.day = load('planets/earth_atmos_2048.jpg');
    TX.earth.night = load('planets/earth_lights_2048.png');
    TX.earth.spec = load('planets/earth_specular_2048.jpg', false);
    TX.earth.norm = load('planets/earth_normal_2048.jpg', false);
    TX.earth.clouds = load('planets/earth_clouds_1024.png', false);
    mgr.onLoad = () => { if (opts.layers !== false) TX.layers = buildLayers(); resolve(TX); };
  });
}

// 작은 천체 지도들을 하나의 2D 텍스처 배열로 (덩어리 하나가 여러 재질을 섞어 쓸 수 있게)
function buildLayers() {
  const W = 1024, H = 512, n = LAYERS.length;
  const c = document.createElement('canvas'); c.width = W; c.height = H;
  const g = c.getContext('2d', { willReadFrequently: true });
  const data = new Uint8Array(W * H * 4 * n);
  LAYERS.forEach((k, i) => {
    g.fillStyle = '#777'; g.fillRect(0, 0, W, H);
    try { g.drawImage(TX.maps[k].image, 0, 0, W, H); } catch (e) { /* 실패하면 회색 */ }
    data.set(g.getImageData(0, 0, W, H).data, i * W * H * 4);
  });
  const t = new THREE.DataArrayTexture(data, W, H, n);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = THREE.RepeatWrapping; t.wrapT = THREE.ClampToEdgeWrapping;
  t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter;
  t.generateMipmaps = true; t.needsUpdate = true;
  return t;
}
