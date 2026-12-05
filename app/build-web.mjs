// handvr/ 와 vendor/three 를 www/ 로 복사 (상대 경로 ../vendor 가 그대로 맞게)
import { cpSync, rmSync, mkdirSync, writeFileSync } from 'node:fs';
const root = new URL('../', import.meta.url), www = new URL('www/', import.meta.url);
rmSync(www, { recursive: true, force: true });
mkdirSync(www);
cpSync(new URL('handvr/', root), new URL('handvr/', www), { recursive: true });
cpSync(new URL('vendor/three/', root), new URL('vendor/three/', www), { recursive: true });
writeFileSync(new URL('index.html', www),
  '<!DOCTYPE html><meta charset="utf-8"><script>location.replace("handvr/index.html" + location.search)</script>\n');
console.log('www/ 준비 완료');
