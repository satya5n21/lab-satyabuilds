import * as THREE from 'three';
import { at, ball, clay, joint, tube } from '../toon';
import { clamp, damp } from '../rig';
import { dogFace } from '../face';
import { sound } from '../sound';
import type { World } from './item';
import { Walker } from './walker';

const FUR = 0xe0a458, DARK = 0xa9672f, CREAM = 0xfff1d8, NOSE = 0x33232a, COLLAR = 0x2f6fd0, TAG = 0xffd84d;
const LINE = { ink: 0x54301c, width: 0.0028 };

/** A chubby puppy made of a few hinged parts. */
export class Dog extends Walker {
  protected readonly walkSpeed = 0.34;
  protected readonly runSpeed = 1.15;
  protected readonly hopHeight = 0.1;
  protected readonly reach = 0.3;
  private lines = 0;
  private trunk = new THREE.Group();
  private head: THREE.Group;
  private ears: THREE.Group[];
  private legs: THREE.Group[];
  private tail: THREE.Group;
  private tongue: THREE.Group;
  private face = dogFace(0.133, 0.122, 0.122);
  private wag = 0;

  constructor() {
    super('Dog', 0.47, 0.24);
    this.body.add(this.trunk);
    // The trunk turns around the hips, so sitting is one rotation.
    this.trunk.add(clay([
      [at(ball(0.092, 0.09, 0.15, 20), 0, 0.012, 0.095), FUR],
      [at(ball(0.078, 0.082, 0.07, 18), 0, -0.004, 0.186), CREAM],
      [at(ball(0.086, 0.086, 0.086, 18), 0, 0.012, 0), FUR],
    ], LINE));
    this.head = joint(this.trunk, 0, 0.15, 0.225, clay([
      [ball(0.133, 0.122, 0.122, 26), FUR],
      [at(ball(0.066, 0.047, 0.056, 20), 0, -0.038, 0.105), CREAM],
      [at(ball(0.023, 0.017, 0.015, 14), 0, -0.012, 0.158), NOSE],
      [at(new THREE.TorusGeometry(0.076, 0.014, 8, 26), 0, -0.106, -0.012, Math.PI / 2 + 0.25), COLLAR],
      [at(ball(0.017, 0.019, 0.009, 12), 0, -0.136, 0.072), TAG],
    ], LINE));
    this.head.add(this.face.group);
    this.ears = [1, -1].map((s) => joint(this.head, s * 0.103, 0.078, -0.012, clay([
      [at(ball(0.033, 0.078, 0.05, 18), s * 0.022, -0.062, 0, 0, 0, s * 0.22), DARK],
    ], LINE)));
    this.legs = [[1, 0.17], [-1, 0.17], [1, 0.005], [-1, 0.005]].map(([s, z]) => joint(this.trunk, s * 0.052, -0.035, z, clay([
      [at(new THREE.CapsuleGeometry(0.03, 0.06, 6, 14), 0, -0.05, 0), FUR],
      [at(ball(0.036, 0.024, 0.044, 16), 0, -0.101, 0.012), CREAM],
    ], LINE)));
    this.tail = joint(this.trunk, 0, 0.06, -0.072, clay([
      [tube([[0, 0, 0], [0, 0.045, -0.04], [0, 0.1, -0.045], [0, 0.132, -0.015]], 0.02, false, 10), FUR],
      [at(ball(0.024, 0.024, 0.024, 14), 0, 0.134, -0.012), CREAM],
    ], LINE));
    this.tongue = joint(this.head, 0, -0.07, 0.142, clay([[at(ball(0.018, 0.03, 0.008, 14), 0, -0.018, 0), 0xf4828c]], { ink: 0x8a3b46, width: 0.0018 }));
  }

  protected onPlace() { this.startZoomies(); }
  greet() { sound.woof(); }
  protected settled() { sound.woof(); this.onSay('Woof!'); }
  protected tapKey() { sound.key(); }

  tapped(world: World) {
    this.cheer(3);
    sound.woof();
    this.onSay(['Woof woof!', 'Best day ever!', 'Belly rub?', 'Arf!'][this.lines++ % 4]);
    world.sparkles.burst(this.top(new THREE.Vector3()), [0xff8fa3, 0xffd23f], 10, { speed: 0.35, up: 0.5, size: 0.055 });
  }

  protected act(dt: number) {
    const { t, rest: sit } = this, happy = t < this.happyUntil;
    const stride = Math.min(1, this.speed / this.walkSpeed), gallop = clamp((this.speed - 0.5) / 0.4, 0, 1);
    this.gait += dt * (6 + this.speed * 13) * Math.min(1, this.speed * 8);
    const bound = Math.sin(this.gait), lean = sit * 0.62;
    this.trunk.position.set(0, 0.16 - sit * 0.075 + Math.abs(bound) * (0.006 + 0.025 * gallop) * stride, -0.09 - sit * 0.02);
    this.trunk.rotation.set(-lean + bound * 0.14 * gallop, 0, bound * 0.035 * stride * (1 - gallop));
    this.trunk.scale.y = 1 + Math.sin(t * (happy ? 9 : 3)) * 0.012;
    this.head.rotation.set(lean - this.headPitch * 0.8 - bound * 0.1 * gallop, this.headYaw * 0.85, Math.sin(t * 0.55) * 0.14 * sit);
    const step = [[0, 0], [Math.PI, 0.5], [Math.PI + 0.4, 3.1], [0.4, 2.6]];
    this.legs.forEach((leg, i) => {
      const [walk, run] = step[i], front = i < 2;
      let x = Math.sin(this.gait + walk + (run - walk) * gallop) * (0.55 + 0.3 * gallop) * stride + (front ? lean * 0.92 : lean - sit * 1.3);
      if (this.typing && i === 1) x = -0.35 - 0.4 * Math.sin((t - this.lastTap) * 12.5);
      leg.rotation.x = x;
      leg.rotation.z = front ? 0 : (i === 2 ? 1 : -1) * sit * 0.32;
    });
    // Never quite stops wagging.
    this.wag += dt * (happy ? 26 : 13);
    this.tail.rotation.set(sit * 0.25, 0, Math.sin(this.wag) * (happy ? 0.75 : 0.42));
    this.ears.forEach((ear, i) => {
      const s = i ? -1 : 1, flap = Math.abs(bound) * 0.7 * gallop + Math.max(0, this.body.position.y * 5);
      ear.rotation.z = damp(ear.rotation.z, s * (0.05 + flap), 14, dt);
    });
    const pant = happy || gallop > 0.3 || this.mode === 'rest';
    this.tongue.visible = pant;
    this.tongue.scale.y = 1 + Math.sin(t * 11) * 0.12;
    this.face.eyes(this.eyes(dt));
  }
}
