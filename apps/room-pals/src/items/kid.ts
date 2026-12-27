import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { at, ball, clay, joint, tube } from '../toon';
import { clamp, damp } from '../rig';
import { kidFace } from '../face';
import { sound } from '../sound';
import type { World } from './item';
import { Walker } from './walker';

const SKIN = 0xf3b98d, HAIR = 0x4a2b23, HOOD = 0xffc233, HOOD_DARK = 0xe59a1a, SHORTS = 0x2f5f9e, SHOE = 0xe8553f, WHITE = 0xfffaf2;
const LINE = { ink: 0x4a2620, width: 0.003 };

/** A cartoon kid in a yellow hoodie: big head, small body, a few hinged parts. */
export class Kid extends Walker {
  protected readonly walkSpeed = 0.36;
  protected readonly runSpeed = 0.95;
  protected readonly hopHeight = 0.13;
  protected readonly reach = 0.26;
  /** Set when a friend sent a message: the kid is the one who delivers it. */
  onTap: (() => boolean) | null = null;
  private lines = 0;
  private dance = 0;
  private waveUntil = 0;
  private torso = new THREE.Group();
  private head: THREE.Group;
  private arms: THREE.Group[];
  private legs: THREE.Group[];
  private face = kidFace(0.166, 0.156, 0.15);

  constructor() {
    super('Kid', 0.72, 0.22);
    this.body.add(this.torso);
    this.torso.add(clay([
      [at(new THREE.CylinderGeometry(0.068, 0.106, 0.17, 24, 4), 0, 0.1, 0), HOOD],
      [at(ball(0.07, 0.045, 0.066, 20), 0, 0.185, 0), HOOD],
      [at(new THREE.TorusGeometry(0.098, 0.016, 8, 28), 0, 0.022, 0, Math.PI / 2), HOOD_DARK],
      [at(new THREE.TorusGeometry(0.066, 0.027, 10, 24), 0, 0.2, -0.016, Math.PI / 2 - 0.25), HOOD_DARK],
      [at(new RoundedBoxGeometry(0.09, 0.05, 0.03, 3, 0.012), 0, 0.07, 0.088, -0.2), HOOD_DARK],
      [tube([[0.022, 0.18, 0.076], [0.026, 0.15, 0.09], [0.024, 0.122, 0.094]], 0.0045), WHITE],
      [tube([[-0.022, 0.18, 0.076], [-0.026, 0.15, 0.09], [-0.024, 0.122, 0.094]], 0.0045), WHITE],
      [at(ball(0.09, 0.05, 0.08, 20), 0, 0.005, 0), SHORTS],
    ], LINE));
    const lock = (x: number, y: number, z: number, r: number, tilt: number): [THREE.BufferGeometry, number] => [at(ball(r, r * 0.62, r * 0.55, 14), x, y, z, 0.5, 0, tilt), HAIR];
    this.head = joint(this.torso, 0, 0.365, 0.004, clay([
      [ball(0.166, 0.156, 0.15, 28), SKIN],
      [at(ball(0.028, 0.034, 0.02, 14), 0.164, -0.018, 0), SKIN],
      [at(ball(0.028, 0.034, 0.02, 14), -0.164, -0.018, 0), SKIN],
      // Hair: a cap pushed back off the face, a fringe, and a tuft that won't lie down.
      [at(ball(0.178, 0.16, 0.152, 28), 0, 0.034, -0.032), HAIR],
      lock(-0.088, 0.116, 0.088, 0.062, 0.55), lock(-0.02, 0.134, 0.104, 0.068, 0.2), lock(0.06, 0.126, 0.098, 0.066, -0.35), lock(0.118, 0.09, 0.07, 0.05, -0.8),
      [tube([[0, 0.17, -0.02], [0.012, 0.215, -0.02], [0.05, 0.236, -0.01]], 0.015, false, 8), HAIR],
      [tube([[0, 0.17, -0.03], [-0.02, 0.205, -0.03], [-0.052, 0.21, -0.03]], 0.013, false, 8), HAIR],
    ], LINE));
    this.head.add(this.face.group);
    this.arms = [1, -1].map((s) => joint(this.torso, s * 0.07, 0.178, 0, clay([
      [at(new THREE.CapsuleGeometry(0.029, 0.082, 6, 14), 0, -0.058, 0), HOOD],
      [at(new THREE.TorusGeometry(0.026, 0.009, 8, 18), 0, -0.112, 0, Math.PI / 2), HOOD_DARK],
      [at(ball(0.029, 0.031, 0.027, 16), 0, -0.136, 0), SKIN],
    ], LINE)));
    this.legs = [1, -1].map((s) => joint(this.torso, s * 0.044, 0, 0, clay([
      [at(new THREE.CylinderGeometry(0.043, 0.05, 0.07, 18), 0, -0.035, 0), SHORTS],
      [at(new THREE.CylinderGeometry(0.026, 0.026, 0.08, 14), 0, -0.1, 0), SKIN],
      [at(new THREE.CylinderGeometry(0.029, 0.029, 0.026, 14), 0, -0.137, 0), WHITE],
      [at(ball(0.041, 0.03, 0.062, 18), 0, -0.162, 0.018), SHOE],
      [at(new RoundedBoxGeometry(0.08, 0.016, 0.122, 3, 0.007), 0, -0.182, 0.018), WHITE],
    ], LINE)));
  }

  protected onPlace() {
    this.home.copy(this.root.position);
    this.mode = 'rest';
    this.left = 4.5;
    this.rest = 1;
    this.speed = this.dance = 0;
    this.hopT = 0;
    this.waveUntil = this.t + 3;
    this.mouthUntil = this.t + 1.2;
    this.onSay('Hi there!');
  }
  greet() { sound.giggle(); }
  /** Waves on the start screen and in the button picture. */
  pose() { super.pose(); this.dance = 0; this.waveUntil = Infinity; }
  protected settled() {}
  protected tapKey() { sound.key(); }

  tapped(world: World) {
    if (this.onTap?.()) return;
    sound.giggle();
    this.waveUntil = 0;
    this.cheer(4);
    this.left = 4.5;
    this.dance = 4;
    this.onSay(['Dance party!', 'Hee hee!', 'Watch this!', 'Again, again!'][this.lines++ % 4]);
    world.sparkles.burst(this.top(new THREE.Vector3()), [0xffd23f, 0x6fd3ff, 0xff8fa3], 14, { speed: 0.4, up: 0.5, size: 0.06 });
  }

  protected act(dt: number) {
    const { t } = this;
    if (this.mode !== 'rest') this.dance = 0;
    this.dance = Math.max(0, this.dance - dt);
    const boogie = clamp(this.dance * 3, 0, 1), beat = t * 9;
    const waving = t < this.waveUntil && this.mode === 'rest';
    const stride = Math.min(1, this.speed / this.walkSpeed), run = clamp((this.speed - 0.45) / 0.4, 0, 1);
    this.gait += dt * (6 + this.speed * 9) * Math.min(1, this.speed * 8);
    const swing = Math.sin(this.gait), breath = Math.sin(t * 2.4), crouch = this.typing ? 1 : 0;

    this.torso.position.set(Math.sin(beat / 2) * 0.03 * boogie, 0.19 + Math.abs(swing) * 0.018 * stride + Math.abs(Math.sin(beat)) * 0.022 * boogie, 0);
    this.torso.rotation.x = damp(this.torso.rotation.x, 0.1 * stride + 0.16 * run + 0.42 * crouch, 9, dt);
    this.torso.rotation.y = swing * 0.1 * stride + Math.sin(beat / 2) * 0.35 * boogie;
    this.torso.rotation.z = Math.sin(beat / 2) * 0.12 * boogie;
    this.head.rotation.set(-this.headPitch * 0.6 - this.torso.rotation.x * 0.5, this.headYaw * 0.8 - this.torso.rotation.y, Math.sin(t * 0.7) * 0.05 + Math.sin(beat) * 0.1 * boogie);

    this.arms.forEach((arm, i) => {
      const s = i ? -1 : 1;
      let x = -s * swing * (0.6 + 0.4 * run) * stride, z = s * (0.42 + breath * 0.03);
      if (this.typing) { x = -1.05 + 0.22 * Math.sin((t - this.lastTap) * 12.5 + i * Math.PI); z = s * 0.12; }
      if (waving && i) { x = 0; z = -2.0 + Math.sin(t * 9) * 0.25; }
      x += (Math.sin(beat + i * Math.PI) * 0.4 - x) * boogie;
      z += (s * (1.75 + Math.sin(beat / 2 + i * Math.PI) * 0.75) - z) * boogie;
      arm.rotation.x = damp(arm.rotation.x, x, 16, dt);
      arm.rotation.z = damp(arm.rotation.z, z, 16, dt);
    });
    this.legs.forEach((leg, i) => {
      const s = i ? -1 : 1;
      leg.rotation.x = s * swing * (0.6 + 0.3 * run) * stride - this.torso.rotation.x + Math.max(0, s * Math.sin(beat)) * -0.45 * boogie;
      leg.rotation.z = s * 0.05 - this.torso.rotation.z;
    });
    this.face.eyes(this.eyes(dt));
    this.face.mouth(t < this.mouthUntil || boogie > 0 || run > 0.3 ? 'open' : 'smile');
  }
}
