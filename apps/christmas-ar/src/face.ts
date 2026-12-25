import * as THREE from 'three';

// Faces are flat decals drawn on canvases and swapped per expression, layered on the head's "face" sheet.
const SIZE = 1024;
type G = CanvasRenderingContext2D;

function layer(draw: (g: G) => void) {
  const c = document.createElement('canvas');
  c.width = c.height = SIZE;
  const g = c.getContext('2d')!;
  g.lineCap = g.lineJoin = 'round';
  draw(g);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.flipY = false; // glTF UVs start at the top
  t.anisotropy = 4;
  return t;
}

function mirrored(g: G, draw: (g: G) => void) {
  draw(g);
  g.save();
  g.translate(SIZE, 0);
  g.scale(-1, 1);
  draw(g);
  g.restore();
}

function ellipse(g: G, x: number, y: number, rx: number, ry: number, fill: string | CanvasGradient) {
  g.beginPath();
  g.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
  g.fillStyle = fill;
  g.fill();
}

function stroke(g: G, color: string, width: number, path: (p: Path2D) => void) {
  const p = new Path2D();
  path(p);
  g.strokeStyle = color;
  g.lineWidth = width;
  g.stroke(p);
}

export type Eyes = 'open' | 'half' | 'shut' | 'happy' | 'sad' | 'surprised';
export type Mouth = 'smile' | 'open' | 'small' | 'wide' | 'frown';
/** Faces may leave out the subtler expressions; the plain one is used instead. */
type EyeSet = Partial<Record<Eyes, THREE.Texture>> & { open: THREE.Texture };
type MouthSet = Partial<Record<Mouth, THREE.Texture>> & { smile: THREE.Texture };

export interface EyeStyle { dark: string; mid: string; light: string; lash: string }

/** A whole face: call `eyes()` / `mouth()` to change expression. */
export class Face {
  private eyeMap: EyeSet;
  private mouthMap: MouthSet;
  private eyeMat: THREE.MeshBasicMaterial;
  private mouthMat: THREE.MeshBasicMaterial;

  constructor(sheet: THREE.SkinnedMesh, eyes: EyeSet, mouths: MouthSet) {
    this.eyeMap = eyes;
    this.mouthMap = mouths;
    const make = (map: THREE.Texture, factor: number) =>
      new THREE.MeshBasicMaterial({ map, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: factor, polygonOffsetUnits: factor });
    this.mouthMat = make(mouths.smile, -1);
    this.eyeMat = make(eyes.open, -2);
    sheet.material = this.mouthMat;
    sheet.renderOrder = 1;
    const top = new THREE.SkinnedMesh(sheet.geometry, this.eyeMat);
    top.bind(sheet.skeleton, sheet.bindMatrix);
    top.renderOrder = 2;
    top.frustumCulled = false;
    sheet.parent!.add(top);
  }
  eyes(e: Eyes) { this.eyeMat.map = this.eyeMap[e] ?? this.eyeMap.open; }
  mouth(m: Mouth) { this.mouthMat.map = this.mouthMap[m] ?? this.mouthMap.smile; }
}

// ---------------------------------------------------------------- cat (sheet is 0.20 m wide)

export function catFace(sheet: THREE.SkinnedMesh, s: EyeStyle) {
  const X = 756, Y = 500, W = 88, H = 104;

  const ball = (g: G, open: number) => {
    g.save();
    g.beginPath();
    g.rect(X - 200, Y - H * 1.3 + (1 - open) * H * 1.3, 400, H * 3);
    g.clip();
    ellipse(g, X, Y, W + 12, H + 12, s.lash);
    const iris = g.createLinearGradient(0, Y - H, 0, Y + H);
    iris.addColorStop(0, s.mid);
    iris.addColorStop(1, s.light);
    ellipse(g, X, Y, W, H, iris);
    ellipse(g, X - 4, Y, W * 0.66, H * 0.8, s.dark);
    ellipse(g, X - 26, Y - 40, 27, 32, '#ffffff');
    ellipse(g, X + 24, Y + 36, 13, 15, '#ffffff');
    g.restore();
    if (open < 1) stroke(g, s.lash, 18, (p) => { p.moveTo(X - W - 6, Y); p.lineTo(X + W + 6, Y); });
  };
  const eyes: EyeSet = {
    open: layer((g) => mirrored(g, () => ball(g, 1))),
    half: layer((g) => mirrored(g, () => ball(g, 0))),
    shut: layer((g) => mirrored(g, () => stroke(g, s.lash, 24, (p) => { p.moveTo(X - W, Y + 6); p.quadraticCurveTo(X, Y + 74, X + W, Y + 6); }))),
    happy: layer((g) => mirrored(g, () => stroke(g, s.lash, 26, (p) => { p.moveTo(X - W, Y + 44); p.quadraticCurveTo(X, Y - 90, X + W, Y + 44); }))),
  };

  const base = (g: G) => {
    mirrored(g, () => {
      g.globalAlpha = 0.4;
      ellipse(g, X + 74, Y + 140, 56, 34, '#ff8e8e');
      g.globalAlpha = 1;
      for (const [y0, y1] of [[636, 610], [672, 684]]) stroke(g, 'rgba(255,255,255,.95)', 9, (p) => { p.moveTo(742, y0); p.lineTo(960, y1); });
    });
    const nose = new Path2D('M478 590 Q512 578 546 590 Q540 622 512 632 Q484 622 478 590Z');
    g.fillStyle = '#e8717c';
    g.fill(nose);
  };
  const lips = (g: G) =>
    mirrored(g, () => stroke(g, s.lash, 13, (p) => { p.moveTo(512, 632); p.quadraticCurveTo(516, 688, 560, 686); p.quadraticCurveTo(594, 684, 598, 654); }));
  const mouths: MouthSet = {
    smile: layer((g) => { base(g); lips(g); }),
    small: layer((g) => { base(g); lips(g); }),
    open: layer((g) => {
      base(g);
      ellipse(g, 512, 704, 36, 42, '#8a3b46');
      ellipse(g, 512, 722, 23, 20, '#f58a90');
      lips(g);
    }),
  };
  return new Face(sheet, eyes, mouths);
}
