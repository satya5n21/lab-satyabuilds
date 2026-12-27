import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { at, clay, joint } from '../toon';
import { clamp } from '../rig';
import { sound } from '../sound';
import { Item } from './item';

const W = 0.4, D = 0.27, OPEN = -0.3; // the lid leans back a little
const SHELL = 0xcfd8e3, DECK = 0xb4c0cf, KEY = 0x36415a;
const LINE = { ink: 0x2b3347, width: 0.0024 };
const PW = 512, PH = 320;
const CODE = ['const pals = [cat, dog, kid];', '', 'function play(room) {', '  for (const pal of pals) {', '    pal.zoom(room);', '    pal.nap(5);', '  }', '}', '', 'play(yourRoom);', '// more treats please'];
const INK = ['#ffb86b', '#8be0d4', '#ff9db0', '#d6e2ff'];
const SCREENS = ['Code', 'Aquarium', 'Bouncing ball'] as const;

/** Opens itself when it lands. Tap to change what is on; the others come over and type. */
export class Laptop extends Item {
  private lid: THREE.Group;
  private g: CanvasRenderingContext2D;
  private map: THREE.CanvasTexture;
  private on = 0;
  private typed = 0;
  private boost = 0;
  private lastDraw = -1;
  private jolt = 0;

  constructor() {
    super('Laptop', 0.3, 0.25);
    const keys: [THREE.BufferGeometry, number][] = [];
    for (let row = 0; row < 4; row++) for (let i = 0; i < 11; i++) keys.push([at(new THREE.BoxGeometry(0.0255, 0.005, 0.0225), (i - 5) * 0.031, 0.0225, -0.082 + row * 0.028), KEY]);
    keys.push([at(new THREE.BoxGeometry(0.15, 0.005, 0.0225), 0, 0.0225, 0.03), KEY]);
    this.body.add(clay([
      [at(new RoundedBoxGeometry(W, 0.02, D, 3, 0.009), 0, 0.011, 0), SHELL],
      [at(new RoundedBoxGeometry(0.115, 0.003, 0.062, 2, 0.0015), 0, 0.0215, 0.086), DECK],
    ], LINE));
    const board = clay(keys);
    board.clear(); // keys are too small for outlines
    this.body.add(board);
    this.lid = joint(this.body, 0, 0.022, -D / 2 + 0.006, clay([
      [at(new RoundedBoxGeometry(W, 0.262, 0.013, 3, 0.006), 0, 0.133, -0.004), SHELL],
      [at(new RoundedBoxGeometry(W - 0.014, 0.246, 0.004, 2, 0.002), 0, 0.134, 0.0025), KEY],
      [at(new THREE.CylinderGeometry(0.026, 0.026, 0.003, 24), 0, 0.14, -0.011, Math.PI / 2), 0xffc233],
    ], LINE));
    const c = document.createElement('canvas');
    c.width = PW;
    c.height = PH;
    this.g = c.getContext('2d')!;
    this.map = new THREE.CanvasTexture(c);
    this.map.colorSpace = THREE.SRGBColorSpace;
    const screen = new THREE.Mesh(new THREE.PlaneGeometry(0.364, 0.2275), new THREE.MeshBasicMaterial({ map: this.map }));
    screen.position.set(0, 0.135, 0.0056);
    this.lid.add(screen);
  }

  protected onPlace() { this.typed = 0; this.lastDraw = -1; }
  tapped() {
    this.on = (this.on + 1) % SCREENS.length;
    this.typed = 0;
    this.lastDraw = -1;
    sound.chime();
    this.jolt = 1;
  }
  get showing() { return SCREENS[this.on]; }
  /** Somebody pressed a few keys. */
  type() { this.boost += 5; this.jolt = 0.4; }

  protected animate(dt: number) {
    const k = clamp((this.age - 0.35) / 0.7, 0, 1), ease = 1 - (1 - k) ** 3;
    this.lid.rotation.x = Math.PI / 2 + (OPEN - Math.PI / 2) * ease;
    this.jolt = Math.max(0, this.jolt - dt * 4);
    this.body.scale.y = 1 - this.jolt * 0.06;
    const extra = Math.min(this.boost, dt * 40);
    this.boost -= extra;
    this.typed += dt * 9 + extra;
    // The picture is only sent to the GPU twelve times a second.
    if (this.t - this.lastDraw < 1 / 12 && this.lastDraw >= 0) return;
    this.lastDraw = this.t;
    this.draw();
    this.map.needsUpdate = true;
  }

  private draw() {
    const { g, t } = this;
    g.lineCap = 'round';
    if (this.on === 0) {
      g.fillStyle = '#1d2540';
      g.fillRect(0, 0, PW, PH);
      ['#ff6f61', '#ffc233', '#4fd08b'].forEach((c, i) => { g.fillStyle = c; g.beginPath(); g.arc(22 + i * 22, 20, 7, 0, 7); g.fill(); });
      g.font = '700 19px ui-monospace, Consolas, monospace';
      const total = CODE.reduce((n, l) => n + l.length + 1, 0);
      let left = this.typed % (total + 30);
      for (let i = 0; i < CODE.length && left > 0; i++) {
        const line = CODE[i].slice(0, Math.floor(left)), y = 60 + i * 24;
        g.fillStyle = INK[i % INK.length];
        g.fillText(line, 24, y);
        if (left < CODE[i].length + 1) { g.fillStyle = '#fff'; g.fillRect(26 + g.measureText(line).width, y - 16, 9, 20); }
        left -= CODE[i].length + 1;
      }
    } else if (this.on === 1) {
      const sea = g.createLinearGradient(0, 0, 0, PH);
      sea.addColorStop(0, '#5fd4e6');
      sea.addColorStop(1, '#1b6fa8');
      g.fillStyle = sea;
      g.fillRect(0, 0, PW, PH);
      g.fillStyle = '#f3d79a';
      g.beginPath(); g.ellipse(PW / 2, PH + 20, 330, 60, 0, 0, 7); g.fill();
      g.strokeStyle = '#2fa36b';
      g.lineWidth = 12;
      for (const x of [70, 100, 410, 446]) { g.beginPath(); g.moveTo(x, PH - 20); g.quadraticCurveTo(x + Math.sin(t + x) * 26, PH - 70, x + Math.sin(t * 1.2 + x) * 20, PH - 118); g.stroke(); }
      ['#ff8a3d', '#ffd23f', '#ff7fa5', '#ffffff'].forEach((c, i) => {
        const way = i % 2 ? -1 : 1, run = (t * (34 + i * 13) + i * 170) % (PW + 120) - 60, x = way > 0 ? run : PW - run, y = 70 + i * 50 + Math.sin(t * 2 + i) * 10;
        g.save(); g.translate(x, y); g.scale(way, 1); g.fillStyle = c;
        g.beginPath(); g.ellipse(0, 0, 30, 19, 0, 0, 7); g.fill();
        g.beginPath(); g.moveTo(-24, 0); g.lineTo(-50, -17); g.lineTo(-50, 17); g.fill();
        g.fillStyle = '#20304a'; g.beginPath(); g.arc(14, -4, 4, 0, 7); g.fill();
        g.restore();
      });
    } else {
      g.fillStyle = '#ffe9b8';
      g.fillRect(0, 0, PW, PH);
      const fold = (v: number, span: number) => span - Math.abs((v % (span * 2)) - span);
      const x = 42 + fold(t * 150, PW - 84), y = 42 + fold(t * 115, PH - 84);
      g.fillStyle = 'rgba(80,40,20,.14)'; g.beginPath(); g.ellipse(x, PH - 14, 34, 7, 0, 0, 7); g.fill();
      g.fillStyle = '#e8553f'; g.beginPath(); g.arc(x, y, 36, 0, 7); g.fill();
      g.strokeStyle = '#fffaf2'; g.lineWidth = 7;
      g.beginPath(); g.arc(x, y, 20, t * 3, t * 3 + 2.4); g.stroke();
    }
  }
}
