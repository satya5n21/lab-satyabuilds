import * as THREE from 'three';

/** Adds the greeting along the bottom and returns a JPEG. */
async function finish(c: HTMLCanvasElement) {
  const g = c.getContext('2d')!, w = c.width, h = c.height, u = Math.min(w, h) / 100;
  const fade = g.createLinearGradient(0, h - u * 34, 0, h);
  fade.addColorStop(0, 'rgba(90,12,24,0)');
  fade.addColorStop(1, 'rgba(90,12,24,.78)');
  g.fillStyle = fade;
  g.fillRect(0, h - u * 34, w, u * 34);
  await document.fonts.load(`${u * 9}px "Cherry Bomb One"`);
  g.fillStyle = '#fff';
  g.textAlign = 'center';
  g.font = `${u * 9}px "Cherry Bomb One", sans-serif`;
  g.fillText(`Merry Christmas ${new Date().getFullYear()}`, w / 2, h - u * 7.5);
  return new Promise<Blob>((ok, no) => c.toBlob((b) => (b ? ok(b) : no(new Error('Could not save the photo'))), 'image/jpeg', 0.92));
}

/** Camera and gyroscope mode: the video as shown on screen, with the 3D picture on top. Call right after rendering. */
export function snapPage(video: HTMLVideoElement, scene: HTMLCanvasElement) {
  const c = document.createElement('canvas'), g = c.getContext('2d')!;
  const w = (c.width = scene.width), h = (c.height = scene.height);
  g.fillStyle = '#4a2329';
  g.fillRect(0, 0, w, h);
  const vw = video.videoWidth, vh = video.videoHeight;
  if (vw && vh) {
    const s = Math.max(w / vw, h / vh);
    g.drawImage(video, (w - vw * s) / 2, (h - vh * s) / 2, vw * s, vh * s);
  }
  g.drawImage(scene, 0, 0);
  return finish(c);
}

let toByte: Uint8Array | null = null;
/** Linear half-float to an sRGB byte, for every possible half. */
function encodeTable() {
  if (toByte) return toByte;
  toByte = new Uint8Array(65536);
  for (let i = 0; i < 0x7c00; i++) { // positive, finite; the rest stay 0
    const v = Math.min(1, THREE.DataUtils.fromHalfFloat(i));
    toByte[i] = Math.round(255 * (v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055));
  }
  return toByte;
}

/** WebXR mode: the camera picture arrives as a GPU texture, so draw everything once more into a buffer we can read. */
export function snapXR(renderer: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.Camera, view: { texture: THREE.Texture; width: number; height: number }) {
  const k = Math.min(1, 1920 / Math.max(view.width, view.height));
  const w = Math.round(view.width * k), h = Math.round(view.height * k);
  const target = new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType });
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
    uniforms: { map: { value: view.texture } }, depthTest: false, depthWrite: false,
    vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
    fragmentShader: 'uniform sampler2D map; varying vec2 vUv; void main() { gl_FragColor = vec4(pow(texture2D(map, vUv).rgb, vec3(2.2)), 1.0); }',
  }));
  quad.frustumCulled = false;
  const back = new THREE.Scene();
  back.add(quad);
  const before = renderer.getRenderTarget(), half = new Uint16Array(w * h * 4);
  renderer.xr.enabled = false;
  try {
    renderer.setRenderTarget(target);
    renderer.render(back, camera);
    renderer.autoClear = false;
    renderer.clearDepth();
    renderer.render(scene, camera);
    renderer.readRenderTargetPixels(target, 0, 0, w, h, half);
  } finally {
    renderer.autoClear = true;
    renderer.xr.enabled = true;
    renderer.setRenderTarget(before);
    target.dispose();
    quad.geometry.dispose();
    quad.material.dispose();
  }
  const table = encodeTable();
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const g = c.getContext('2d')!, img = g.createImageData(w, h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const from = ((h - 1 - y) * w + x) * 4, to = (y * w + x) * 4;
    for (let a = 0; a < 3; a++) img.data[to + a] = table[half[from + a]];
    img.data[to + 3] = 255;
  }
  g.putImageData(img, 0, 0);
  return finish(c);
}
