import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { at, ball, clay, glow, glowMap, outline, spot, toon, tube } from '../toon';
import { clamp } from '../rig';
import { sound } from '../sound';
import { Item, type World } from './item';

const INK = 0x12352c;
/** Bottom to top: y of the point, rim radius, height, number of scallops round the rim. */
const TIERS = [
  { top: 0.80, r: 0.52, h: 0.50, n: 10 },
  { top: 1.03, r: 0.42, h: 0.44, n: 9 },
  { top: 1.24, r: 0.31, h: 0.38, n: 7 },
  { top: 1.42, r: 0.20, h: 0.31, n: 6 },
];
type Tier = (typeof TIERS)[number];
const BAUBLES = [0xe5383b, 0xffc53d, 0xf4f7fb, 0x3f9bd1];

/** A point on a tier: u runs round it, v from the tip (0) to the rim (1), then curls underneath. */
function onTier(t: Tier, u: number, v: number, out = new THREE.Vector3(), lift = 0) {
  const w = Math.min(v, 1), k = w ** 2.4;
  const c = 0.5 + 0.5 * Math.cos(t.n * u); // 1 at the tip of a branch
  let r = t.r * w ** 0.85 * (1 + 0.16 * k * (c - 0.5)) + lift;
  let y = t.top - t.h * w ** 1.12 - t.h * 0.17 * k * c + lift;
  if (v > 1) { r *= 1 - (v - 1) * 1.6; y += (v - 1) * 0.12; }
  return out.set(Math.sin(u) * r, y, Math.cos(u) * r);
}

function tierGeometry(t: Tier) {
  const U = 72, V = 15, END = 1.4;
  const pos: number[] = [], uv: number[] = [], idx: number[] = [];
  const p = new THREE.Vector3();
  for (let j = 0; j <= V; j++) for (let i = 0; i < U; i++) {
    const u = (i / U) * Math.PI * 2, v = 0.02 + (j / V) * (END - 0.02);
    onTier(t, u, v, p);
    pos.push(p.x, p.y, p.z);
    const c = 0.5 + 0.5 * Math.cos(t.n * u);
    const light = v < 1.02 ? 0.5 + (v - (0.62 - 0.16 * c)) * 6 : 0;
    const snow = v < 1.06 ? 0.5 + (v - (0.96 - 0.17 * c)) * 7 : 0;
    uv.push(clamp(light, 0, 1), 1 - clamp(snow, 0, 1));
    if (j === V) continue;
    const a = j * U + i, b = j * U + ((i + 1) % U);
    idx.push(a, a + U, b, b, a + U, b + U);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

function starGeometry(r: number) {
  const s = new THREE.Shape();
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2 + Math.PI / 2, k = i % 2 ? r * 0.5 : r;
    s[i ? 'lineTo' : 'moveTo'](Math.cos(a) * k, Math.sin(a) * k);
  }
  return new THREE.ExtrudeGeometry(s, { depth: r * 0.14, bevelEnabled: true, bevelSize: r * 0.12, bevelThickness: r * 0.18, bevelSegments: 2 }).translate(0, 0, -r * 0.07);
}

function present(size: [number, number, number], box: number, ribbon: number): [THREE.BufferGeometry, number][] {
  const [w, h, d] = size;
  return [
    [new RoundedBoxGeometry(w, h, d, 1, 0.008), box],
    [new RoundedBoxGeometry(w * 1.03, h * 1.03, d * 0.2, 1, 0.004), ribbon],
    [new RoundedBoxGeometry(w * 0.2, h * 1.03, d * 1.03, 1, 0.004), ribbon],
    [at(ball(w * 0.2, w * 0.1, w * 0.1, 8), -w * 0.17, h * 0.56, 0, 0, 0, -0.4), ribbon],
    [at(ball(w * 0.2, w * 0.1, w * 0.1, 8), w * 0.17, h * 0.56, 0, 0, 0, 0.4), ribbon],
  ];
}

/** Ways the lights can behave: which colour bulb i has, and how bright it is at time t. */
const LIGHTS: { name: string; colors: number[]; level: (i: number, t: number) => number }[] = [
  { name: 'Warm twinkle', colors: [0xffd27a], level: (i, t) => 0.62 + 0.38 * Math.sin(t * 2.4 + i * 2.1) },
  { name: 'Rainbow chase', colors: [0xff5a5f, 0xffc53d, 0x57d68d, 0x5ab8ff, 0xff8ad8], level: (i, t) => ((i + Math.floor(t * 5)) % 5 < 2 ? 1 : 0.25) },
  { name: 'Red and white', colors: [0xff4d4d, 0xffffff], level: (i, t) => ((i + Math.floor(t * 1.6)) % 2 ? 1 : 0.2) },
  { name: 'Ice blue', colors: [0xaee3ff, 0xffffff], level: (i, t) => 0.55 + 0.45 * Math.sin(t * 1.3 - i * 0.55) },
];

export class Tree extends Item {
  private tiers: { group: THREE.Group; bulbs: THREE.InstancedMesh; halos: THREE.Points; count: number; first: number }[] = [];
  private star = new THREE.Group();
  private floorGlow: THREE.Mesh;
  private mode = 0;
  private sway = 0;
  private swayV = 0;
  private lit = false;
  private c = new THREE.Color();
  private v = new THREE.Vector3();

  constructor() {
    super('Tree', 1.55, 0.46);
    this.body.add(clay([
      [at(new THREE.CylinderGeometry(0.055, 0.07, 0.3, 14), 0, 0.26, 0), 0x7a4a2e],
      [at(new THREE.CylinderGeometry(0.165, 0.12, 0.2, 28), 0, 0.1, 0), 0xc8262f],
      [at(new THREE.TorusGeometry(0.163, 0.02, 10, 32), 0, 0.195, 0, Math.PI / 2), 0xffc53d],
      [at(new THREE.CylinderGeometry(0.155, 0.155, 0.02, 24), 0, 0.195, 0), 0xf4f7fb],
      ...present([0.17, 0.13, 0.15], 0x3f9bd1, 0xf4f7fb).map(([g, c]) => [at(g, 0.27, 0.065, 0.2, 0, 0.5), c] as [THREE.BufferGeometry, number]),
      ...present([0.13, 0.17, 0.13], 0xf4f7fb, 0xe5383b).map(([g, c]) => [at(g, -0.28, 0.085, 0.17, 0, -0.3), c] as [THREE.BufferGeometry, number]),
      ...present([0.12, 0.08, 0.1], 0xffc53d, 0xc8262f).map(([g, c]) => [at(g, -0.12, 0.04, 0.32, 0, 0.25), c] as [THREE.BufferGeometry, number]),
    ], { ink: 0x3a1a1c, width: 0.0045 }));

    let first = 0;
    for (const t of TIERS) {
      const group = new THREE.Group();
      const green = outline(new THREE.Mesh(tierGeometry(t), toon([0x17694a, 0x2a8f5d, 0xf6fafd])), INK, 0.005);
      const ornaments: [THREE.BufferGeometry, number][] = [];
      for (let i = 0; i < t.n; i++) {
        const u = (i / t.n) * Math.PI * 2, p = onTier(t, u, 0.98);
        const y = p.y - 0.045;
        if (i % 3 === 2) { // candy cane
          const hook = tube([[0, -0.05, 0], [0, 0.0, 0], [0, 0.03, 0], [0.014, 0.05, 0], [0.034, 0.05, 0], [0.044, 0.03, 0]], 0.0095);
          ornaments.push([at(hook, p.x * 1.02, y, p.z * 1.02, 0, u), 0xf4f7fb]);
          for (const [x, yy, tilt] of [[0, -0.035, 0.5], [0, -0.008, 0.5], [0, 0.02, 0.5], [0.024, 0.053, 1.7]])
            ornaments.push([at(at(new THREE.TorusGeometry(0.0085, 0.0036, 4, 8), x, yy, 0, Math.PI / 2, tilt), p.x * 1.02, y, p.z * 1.02, 0, u), 0xe5383b]);
        } else {
          ornaments.push([at(ball(0.036), p.x, y, p.z), BAUBLES[(i + t.n) % BAUBLES.length]]);
          ornaments.push([at(new THREE.CylinderGeometry(0.009, 0.011, 0.014, 10), p.x, y + 0.038, p.z), 0xffc53d]);
        }
      }
      const at0 = (u: number) => onTier(t, u, 0.56 + 0.07 * Math.cos(u * 4), new THREE.Vector3(), 0.008);
      const wire: [number, number, number][] = [];
      for (let i = 0; i < 24; i++) wire.push(at0((i / 24) * Math.PI * 2).toArray());
      group.add(new THREE.Mesh(tube(wire, 0.0045, true, 4), new THREE.MeshBasicMaterial({ color: INK }))); // too thin to need an outline
      group.add(green, clay(ornaments, { ink: 0x3a1a1c, width: 0.0035 }));

      const count = Math.round(t.r * 34);
      const bulbs = new THREE.InstancedMesh(new THREE.SphereGeometry(0.0125, 6, 5), new THREE.MeshBasicMaterial(), count);
      const spots = new Float32Array(count * 3);
      const m = new THREE.Matrix4();
      for (let i = 0; i < count; i++) {
        const p = at0((i / count) * Math.PI * 2);
        bulbs.setMatrixAt(i, m.makeTranslation(p));
        bulbs.setColorAt(i, this.c.set(0xffffff));
        p.toArray(spots, i * 3);
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(spots, 3));
      g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(count * 3), 3));
      const halos = new THREE.Points(g, new THREE.PointsMaterial({ map: glowMap, size: 0.1, vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
      halos.renderOrder = 3;
      group.add(bulbs, halos);
      this.tiers.push({ group, bulbs, halos, count, first });
      first += count;
      this.body.add(group);
    }

    this.star.add(clay([[starGeometry(0.095), 0xffd23f]], { ink: 0x6b3a10, width: 0.005 }), glow(0xffd88a, 0.5, 0.75));
    this.body.add(this.star);
    this.floorGlow = new THREE.Mesh(
      new THREE.PlaneGeometry(1.6, 1.6).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({ map: spot('255,214,140', [[0, 0.55], [0.4, 0.28], [1, 0]]), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }),
    );
    this.floorGlow.position.y = 0.004;
    this.root.add(this.floorGlow);
  }

  protected onPlace() { this.lit = false; }
  /** Skip the building animation (used for the start screen and the pictures on the buttons). */
  finish() { this.age = 10; this.lit = true; }

  tapped(world: World) {
    this.mode = (this.mode + 1) % LIGHTS.length;
    this.nudge(0.9);
    sound.chime(this.mode);
    for (let i = 0; i < 16; i++) {
      const t = TIERS[i % TIERS.length];
      onTier(t, Math.random() * 7, 0.9, this.v);
      world.sparkles.emit(this.root.localToWorld(this.v), LIGHTS[this.mode].colors[i % LIGHTS[this.mode].colors.length], { speed: 0.3, up: 0.2 });
    }
  }
  get lights() { return LIGHTS[this.mode].name; }
  /** The cat bats at it. */
  nudge(push = 0.5) { this.swayV += push; }

  protected animate(dt: number, world: World) {
    const { age, t } = this;
    // It builds itself: branches from the bottom up, then the star drops on.
    const spring = (from: number) => {
      const k = age - from;
      return k <= 0 ? 0.0001 : 1 - Math.exp(-7 * k) * Math.cos(13 * k);
    };
    this.swayV += (-this.sway * 90 - this.swayV * 5) * dt;
    this.sway += this.swayV * dt;

    const { colors, level } = LIGHTS[this.mode];
    this.tiers.forEach((tier, n) => {
      const s = spring(0.12 + n * 0.17);
      const y = TIERS[n].top - TIERS[n].h;
      tier.group.scale.setScalar(s);
      tier.group.visible = s > 0.01; // the halos don't shrink with the branches
      tier.group.position.y = y * (1 - s);
      tier.group.rotation.z = this.sway * 0.05 * (n + 1);
      tier.group.position.x = -this.sway * 0.03 * (n + 1) * (n + 1) * 0.4;
      const halo = tier.halos.geometry.getAttribute('color') as THREE.BufferAttribute;
      for (let i = 0; i < tier.count; i++) {
        const id = tier.first + i, on = this.lit ? level(id, t) : 0.08;
        this.c.set(colors[id % colors.length]);
        halo.setXYZ(i, this.c.r * on * 0.8, this.c.g * on * 0.8, this.c.b * on * 0.8);
        tier.bulbs.setColorAt(i, this.c.multiplyScalar(0.45 + 0.55 * on));
      }
      halo.needsUpdate = true;
      tier.bulbs.instanceColor!.needsUpdate = true;
    });

    const drop = clamp((age - 0.85) / 0.4, 0, 1);
    this.star.visible = drop > 0;
    this.star.position.set(-this.sway * 0.2, 1.5 + (1 - drop * drop) * 0.7, 0);
    this.star.rotation.y = (1 - drop) * 9 + Math.sin(t * 0.8) * 0.35;
    if (drop === 1 && !this.lit) {
      this.lit = true;
      this.nudge(0.6);
      sound.chime(0);
      world.sparkles.burst(this.star.getWorldPosition(this.v), [0xffd23f, 0xffffff, 0xffe9a8], 26, { speed: 0.8, up: 0.5 });
    }
    const pulse = this.lit ? 0.75 + 0.1 * Math.sin(t * 2) : 0;
    const floor = this.floorGlow.material as THREE.MeshBasicMaterial;
    floor.opacity += (pulse - floor.opacity) * Math.min(1, dt * 4);
    floor.color.lerp(this.c.set(colors[0]), Math.min(1, dt * 3));
  }
}
