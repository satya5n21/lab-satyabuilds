import * as THREE from 'three';

// Faces are flat decals drawn on canvases and swapped per expression, layered on the head's "face" sheet.
const SIZE = 1024;
/** Drawn at 1024 but stored smaller: there can be seven faces in the room, each with several expressions. */
const STORED = 512;
type G = CanvasRenderingContext2D;

function layer(draw: (g: G) => void) {
  const c = document.createElement('canvas');
  c.width = c.height = STORED;
  const g = c.getContext('2d')!;
  g.scale(STORED / SIZE, STORED / SIZE);
  g.lineCap = g.lineJoin = 'round';
  draw(g);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.flipY = false; // glTF UVs start at the top
  t.anisotropy = 4;
  return t;
}

/** Cats with the same eyes or lashes share their pictures. */
const shared = new Map<string, THREE.Texture>();
function once(key: string, draw: (g: G) => void) {
  let t = shared.get(key);
  if (!t) shared.set(key, (t = layer(draw)));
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

  constructor(sheet: THREE.Mesh, eyes: EyeSet, mouths: MouthSet) {
    this.eyeMap = eyes;
    this.mouthMap = mouths;
    const make = (map: THREE.Texture, factor: number) =>
      new THREE.MeshBasicMaterial({ map, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: factor, polygonOffsetUnits: factor });
    this.mouthMat = make(mouths.smile, -1);
    this.eyeMat = make(eyes.open, -2);
    sheet.material = this.mouthMat;
    sheet.renderOrder = 1;
    let top = new THREE.Mesh(sheet.geometry, this.eyeMat);
    if (sheet instanceof THREE.SkinnedMesh) {
      const skinned = new THREE.SkinnedMesh(sheet.geometry, this.eyeMat);
      skinned.bind(sheet.skeleton, sheet.bindMatrix);
      top = skinned;
    }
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
    open: once(`cat open ${s.mid}${s.lash}`, (g) => mirrored(g, () => ball(g, 1))),
    half: once(`cat half ${s.lash}`, (g) => mirrored(g, () => ball(g, 0))),
    shut: once(`cat shut ${s.lash}`, (g) => mirrored(g, () => stroke(g, s.lash, 24, (p) => { p.moveTo(X - W, Y + 6); p.quadraticCurveTo(X, Y + 74, X + W, Y + 6); }))),
    happy: once(`cat happy ${s.lash}`, (g) => mirrored(g, () => stroke(g, s.lash, 26, (p) => { p.moveTo(X - W, Y + 44); p.quadraticCurveTo(X, Y - 90, X + W, Y + 44); }))),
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
    smile: once(`cat smile ${s.lash}`, (g) => { base(g); lips(g); }),
    open: once(`cat mouth ${s.lash}`, (g) => {
      base(g);
      ellipse(g, 512, 704, 36, 42, '#8a3b46');
      ellipse(g, 512, 722, 23, 20, '#f58a90');
      lips(g);
    }),
  };
  return new Face(sheet, eyes, mouths);
}

// ---------------------------------------------------------------- dog and kid: the head is a plain ellipsoid

/** The front of an ellipsoid, just above its surface, with the picture projected straight on from the front. */
function sheetFor(rx: number, ry: number, rz: number) {
  const g = new THREE.SphereGeometry(1.012, 32, 24, Math.PI * 0.08, Math.PI * 0.84, Math.PI * 0.12, Math.PI * 0.76); // the +z half
  const p = g.getAttribute('position'), uv = g.getAttribute('uv');
  for (let i = 0; i < p.count; i++) uv.setXY(i, 0.5 + p.getX(i) / 2.1, 0.5 - p.getY(i) / 2.1);
  return new THREE.Mesh(g.scale(rx, ry, rz));
}
function wear(size: [number, number, number], eyes: EyeSet, mouths: MouthSet) {
  const group = new THREE.Group(), sheet = sheetFor(...size);
  group.add(sheet);
  const face = new Face(sheet, eyes, mouths);
  return { group, eyes: (e: Eyes) => face.eyes(e), mouth: (m: Mouth) => face.mouth(m) };
}

/** Big glossy eyes at x, y (and mirrored), with their blink and smile. */
function glossy(X: number, Y: number, W: number, H: number, dark: string, light: string, lash: string): EyeSet {
  return {
    open: layer((g) => mirrored(g, () => {
      ellipse(g, X, Y, W, H, lash);
      const iris = g.createLinearGradient(0, Y - H * 0.2, 0, Y + H);
      iris.addColorStop(0, dark);
      iris.addColorStop(1, light);
      ellipse(g, X, Y + 6, W * 0.8, H * 0.84, iris);
      ellipse(g, X - W * 0.26, Y - H * 0.36, W * 0.34, H * 0.3, '#ffffff');
      ellipse(g, X + W * 0.3, Y + H * 0.4, W * 0.16, H * 0.13, '#ffffff');
    })),
    half: layer((g) => mirrored(g, () => { ellipse(g, X, Y + H * 0.25, W, H * 0.5, lash); })),
    shut: layer((g) => mirrored(g, () => stroke(g, lash, 18, (p) => { p.moveTo(X - W, Y + 8); p.quadraticCurveTo(X, Y + 46, X + W, Y + 8); }))),
    happy: layer((g) => mirrored(g, () => stroke(g, lash, 20, (p) => { p.moveTo(X - W, Y + 26); p.quadraticCurveTo(X, Y - 62, X + W, Y + 26); }))),
  };
}
const cheeks = (g: G, x: number, y: number) => mirrored(g, () => { g.globalAlpha = 0.45; ellipse(g, x, y, 58, 36, '#ff7f7a'); g.globalAlpha = 1; });

export function dogFace(...size: [number, number, number]) {
  const brows = layer((g) => {
    cheeks(g, 784, 596);
    mirrored(g, () => ellipse(g, 652, 306, 40, 20, '#a9672f'));
  });
  return wear(size, glossy(686, 446, 56, 70, '#2a1712', '#8a5230', '#2a1712'), { smile: brows });
}

export function kidFace(...size: [number, number, number]) {
  const lash = '#3a1f1a';
  const base = (g: G) => {
    cheeks(g, 762, 668);
    mirrored(g, () => stroke(g, '#4a2b23', 17, (p) => { p.moveTo(622, 408); p.quadraticCurveTo(672, 376, 724, 402); }));
    stroke(g, '#d98a62', 13, (p) => { p.moveTo(498, 628); p.quadraticCurveTo(512, 642, 526, 628); });
  };
  return wear(size, glossy(672, 536, 56, 78, '#33201c', '#9a5b36', lash), {
    smile: layer((g) => { base(g); stroke(g, lash, 15, (p) => { p.moveTo(446, 700); p.quadraticCurveTo(512, 764, 578, 700); }); }),
    open: layer((g) => {
      base(g);
      const m = new Path2D('M438 692 Q512 712 586 692 Q578 796 512 798 Q446 796 438 692Z');
      g.fillStyle = '#8a2f38';
      g.fill(m);
      g.save(); g.clip(m); ellipse(g, 512, 792, 48, 34, '#f58a90'); g.restore();
      stroke(g, lash, 12, (p) => p.addPath(m));
    }),
  });
}
