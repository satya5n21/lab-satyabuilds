import * as THREE from 'three';
import { at, ball, clay, glow, tube } from '../toon';
import { clamp } from '../rig';
import { sound } from '../sound';
import { santaHat } from './cat';
import type { World } from './item';

const INK = { ink: 0x3a1a1c, width: 0.0035 };
const LAPS = 1, LAP_TIME = 12;
export const FLIGHT = LAPS * LAP_TIME;

function reindeer(red: boolean) {
  const g = new THREE.Group();
  const fur = 0xb0713f, pale = 0xe9c79c, dark = 0x5d3820;
  const antler = (s: number) => [
    [tube([[0.018 * s, 0.215, 0.115], [0.045 * s, 0.26, 0.105], [0.06 * s, 0.31, 0.115]], 0.0062), dark],
    [tube([[0.036 * s, 0.245, 0.108], [0.066 * s, 0.258, 0.13]], 0.005), dark],
    [tube([[0.052 * s, 0.282, 0.108], [0.084 * s, 0.302, 0.095]], 0.005), dark],
    [at(ball(0.024, 0.009, 0.013, 10), 0.045 * s, 0.2, 0.108, 0, 0, 0.4 * s), fur],
    [at(ball(0.0085, 0.0085, 0.0085, 8), 0.0265 * s, 0.19, 0.15), 0x24140f],
  ] as [THREE.BufferGeometry, number][];
  g.add(clay([
    [at(new THREE.CapsuleGeometry(0.044, 0.1, 3, 9), 0, 0.09, 0, Math.PI / 2), fur],
    [at(new THREE.CapsuleGeometry(0.024, 0.07, 3, 9), 0, 0.14, 0.085, 0.45), fur],
    [at(ball(0.034, 0.033, 0.04), 0, 0.185, 0.125), fur],
    [at(ball(0.023, 0.02, 0.026), 0, 0.174, 0.163), pale],
    [at(ball(red ? 0.0145 : 0.0095), 0, 0.182, 0.19), red ? 0xff2a2a : 0x24140f],
    [at(ball(0.014, 0.018, 0.014, 10), 0, 0.12, -0.098), pale],
    [at(new THREE.TorusGeometry(0.028, 0.0075, 5, 12), 0, 0.135, 0.083, Math.PI / 2 + 0.45), 0xc8262f],
    [at(ball(0.0095), 0, 0.115, 0.108), 0xffc53d],
    ...antler(1), ...antler(-1),
  ], INK));
  const legs = [0.062, -0.062].map((z) => {
    const pair = clay([1, -1].flatMap((s) => [
      [at(new THREE.CapsuleGeometry(0.0115, 0.075, 3, 9), 0.024 * s, -0.045, 0), fur],
      [at(ball(0.014, 0.012, 0.016, 10), 0.024 * s, -0.092, 0.002), dark],
    ] as [THREE.BufferGeometry, number][]), INK);
    pair.position.set(0, 0.078, z);
    g.add(pair);
    return pair;
  });
  if (red) { const n = glow(0xff4040, 0.16, 0.95); n.position.set(0, 0.182, 0.2); g.add(n); }
  return { g, legs };
}

function santaAndSleigh() {
  const g = new THREE.Group();
  const side = new THREE.Shape();
  side.moveTo(-0.17, 0.05);
  side.bezierCurveTo(-0.2, 0.12, -0.21, 0.2, -0.19, 0.235);
  side.bezierCurveTo(-0.13, 0.22, -0.1, 0.15, -0.03, 0.135);
  side.bezierCurveTo(0.05, 0.12, 0.08, 0.13, 0.12, 0.185);
  side.bezierCurveTo(0.17, 0.2, 0.19, 0.16, 0.165, 0.12);
  side.bezierCurveTo(0.15, 0.07, 0.12, 0.05, 0.08, 0.05);
  side.closePath();
  const hull = new THREE.ExtrudeGeometry(side, { depth: 0.17, bevelEnabled: true, bevelSize: 0.008, bevelThickness: 0.008, bevelSegments: 1, curveSegments: 6 }).translate(0, 0, -0.085);
  const parts: [THREE.BufferGeometry, number][] = [
    [hull.rotateY(-Math.PI / 2), 0xc8262f],
    [at(ball(0.07, 0.075, 0.066), 0, 0.2, -0.02), 0xd3252f], // Santa
    [at(new THREE.TorusGeometry(0.066, 0.01, 5, 16), 0, 0.19, -0.02, Math.PI / 2), 0x24140f],
    [at(ball(0.012, 0.012, 0.006, 8), 0, 0.19, 0.055), 0xffc53d],
    [at(ball(0.045), 0, 0.295, -0.015), 0xffcfa8],
    [at(ball(0.044, 0.04, 0.03), 0, 0.272, 0.014), 0xfdfdfb],
    [at(ball(0.009), 0, 0.295, 0.034), 0xff9d86],
    [at(ball(0.0062, 0.0075, 0.005, 8), 0.016, 0.308, 0.028), 0x24140f],
    [at(ball(0.0062, 0.0075, 0.005, 8), -0.016, 0.308, 0.028), 0x24140f],
    [at(new THREE.CapsuleGeometry(0.018, 0.055, 3, 9), -0.066, 0.212, 0.035, 1.2, 0, 0.1), 0xd3252f],
    [at(ball(0.02), -0.066, 0.225, 0.076), 0xfdfdfb],
    [at(ball(0.075, 0.085, 0.06), 0, 0.24, -0.135), 0x9a6a3c], // the sack
    [at(ball(0.03, 0.02, 0.03), 0, 0.325, -0.135), 0x9a6a3c],
  ];
  for (const s of [1, -1]) {
    parts.push([tube([[0.075 * s, 0.075, -0.2], [0.08 * s, 0.012, -0.17], [0.08 * s, 0.004, 0], [0.08 * s, 0.006, 0.17], [0.08 * s, 0.04, 0.23], [0.08 * s, 0.085, 0.225], [0.08 * s, 0.085, 0.2]], 0.0075), 0xffc53d]);
    for (const z of [-0.1, 0.08]) parts.push([at(new THREE.CylinderGeometry(0.005, 0.005, 0.05, 8), 0.08 * s, 0.03, z), 0xffc53d]);
    parts.push([tube([[0.096 * s, 0.232, -0.19], [0.096 * s, 0.15, -0.035], [0.096 * s, 0.137, 0.03], [0.096 * s, 0.19, 0.125]], 0.006), 0xffc53d]);
  }
  g.add(clay(parts, INK));
  const hat = santaHat(0.042, 0.003);
  hat.position.set(0, 0.325, -0.018);
  hat.rotation.set(-0.15, 0.5, 0);
  const arm = clay([[at(new THREE.CapsuleGeometry(0.018, 0.06, 3, 9), 0, 0.04, 0), 0xd3252f], [at(ball(0.02), 0, 0.09, 0), 0xfdfdfb]], INK);
  arm.position.set(0.062, 0.232, -0.015);
  g.add(hat, arm);
  return { g, arm };
}

/** Flies out of the gift, circles round you (you have to turn to follow it), and dives back in. */
export class Sleigh {
  readonly group = new THREE.Group();
  /** Where Santa is, while flying. */
  readonly at = new THREE.Vector3();
  t = -1;
  private from = new THREE.Vector3();
  private centre = new THREE.Vector3();
  private radius = 2;
  private angle = 0;
  private santa = santaAndSleigh();
  private deer = [reindeer(true), reindeer(false), reindeer(false)];
  /** Metres behind the leader. */
  private train = [...this.deer.map((d, i) => ({ g: d.g, lag: i * 0.36 })), { g: this.santa.g, lag: 1.14 }];
  private reins: THREE.Mesh[];
  private a = new THREE.Vector3();
  private b = new THREE.Vector3();
  private nextBell = 0;

  constructor() {
    const mat = new THREE.MeshBasicMaterial({ color: 0x7a1c22 });
    this.reins = [0, 1, 2].map(() => new THREE.Mesh(new THREE.BoxGeometry(0.006, 0.006, 1).translate(0, 0, 0.5), mat));
    this.group.add(...this.train.map((c) => c.g), ...this.reins);
    this.group.visible = false;
  }
  get flying() { return this.t >= 0; }

  launch(from: THREE.Vector3, viewer: THREE.Vector3) {
    this.t = 0;
    this.nextBell = 0;
    this.from.copy(from);
    this.centre.copy(viewer);
    this.angle = Math.atan2(from.x - viewer.x, from.z - viewer.z);
    this.radius = clamp(Math.hypot(from.x - viewer.x, from.z - viewer.z), 2.5, 3.2);
  }
  stop() { this.t = -1; this.group.visible = false; }
  /** Shows it for one hidden render at start-up, so its first flight doesn't stutter. */
  warmUp(on: boolean) { this.group.visible = on; }

  /** How far out of the box the sleigh is: 0 inside, 1 on its round. */
  private out(t: number) {
    return THREE.MathUtils.smootherstep(t, 0, 2.2) * (1 - THREE.MathUtils.smootherstep(t, FLIGHT - 1.8, FLIGHT));
  }
  private path(t: number, p: THREE.Vector3) {
    const k = this.out(t), a = this.angle + (t / LAP_TIME) * Math.PI * 2;
    p.set(this.centre.x + Math.sin(a) * this.radius, this.centre.y + 0.12 + 0.2 * Math.sin(a * 2 + 1), this.centre.z + Math.cos(a) * this.radius);
    p.lerp(this.from, 1 - k);
    p.y += Math.sin(k * Math.PI) * 0.35;
    return p;
  }

  update(dt: number, world: World) {
    if (!this.flying) return;
    this.t += dt;
    const speed = (Math.PI * 2 * this.radius) / LAP_TIME, lagEnd = 1.14 / speed;
    if (this.t > FLIGHT + lagEnd) return this.stop();
    this.group.visible = true;
    for (const { g, lag } of this.train) {
      const t = clamp(this.t - lag / speed, 0, FLIGHT);
      this.path(t, g.position);
      this.path(Math.min(FLIGHT, t + 0.06), this.a);
      if (this.a.distanceToSquared(g.position) > 1e-7) { g.up.set(0, 1, 0); g.lookAt(this.a); }
      g.rotateZ(-0.16); // lean into the turn
      g.scale.setScalar(Math.max(0.001, 1.25 * Math.min(1, this.out(t) * 1.6)));
    }
    this.deer.forEach(({ g, legs }, i) => {
      const s = Math.sin(this.t * 13 - i * 0.9);
      legs[0].rotation.x = -0.35 - s * 0.6;
      legs[1].rotation.x = 0.35 + s * 0.6;
      g.position.y += s * 0.012;
    });
    this.santa.arm.rotation.z = -0.5 + Math.sin(this.t * 9) * 0.45;
    this.reins.forEach((r, i) => { // from each reindeer back to whoever follows
      const front = this.train[i].g, back = this.train[i + 1].g, last = i === 2;
      front.localToWorld(this.a.set(0, 0.13, 0.05));
      back.localToWorld(last ? this.b.set(-0.06, 0.22, 0.08) : this.b.set(0, 0.13, 0.09));
      r.position.copy(this.a);
      r.lookAt(this.b);
      r.scale.set(1, 1, Math.max(0.001, this.a.distanceTo(this.b)));
    });
    this.santa.g.localToWorld(this.at.set(0, 0.2, 0));
    this.santa.g.localToWorld(this.a.set(0, 0.03, -0.2));
    for (let i = 0; i < 2; i++) if (Math.random() < dt * 50) world.sparkles.emit(this.a, [0xffd23f, 0xffffff, 0xffb3b3][i + (Math.random() < 0.3 ? 1 : 0)], { speed: 0.12, up: 0.05, size: 0.075, life: 1.7, spread: 0.05 });
    if (this.t > this.nextBell) { this.nextBell += 0.3; sound.bell(0.35 * this.out(this.t)); }
  }
}
