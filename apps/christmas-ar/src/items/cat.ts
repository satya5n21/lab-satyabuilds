import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { at, ball, clay, outlineSkinned, toon, tube, type Paint } from '../toon';
import { Blinker, Rig, clamp, damp, wrapAngle } from '../rig';
import { catFace, type Face } from '../face';
import { sound } from '../sound';
import { Item, type World } from './item';

const PAINT: Record<string, Paint> = {
  fur: [0xffb765, 0xf08a3c, 0xfffaf0],
  earInner: [0xffb5ac],
  collar: [0xc8262f],
  bell: [0xffd84d],
};
const WALK = 0.3, RUN = 1.05;

/** zoomies: tears around in circles. walk/run: heading for `goal`. bat: playing with the tree's baubles. */
type Mode = 'zoomies' | 'walk' | 'run' | 'sit' | 'bat';

export class Cat extends Item {
  /** Set by the app to show speech bubbles. */
  onSay: (text: string) => void = () => {};
  private face!: Face;
  private rig!: Rig;
  private mode: Mode = 'sit';
  private left = 4; // seconds until it gets bored of this mode
  private home = new THREE.Vector3();
  private goal = new THREE.Vector3();
  private lap = 0;
  private sit = 1;
  private gait = 0;
  private speed = 0;
  private headYaw = 0;
  private headPitch = 0;
  private hopT = -1;
  private happyUntil = 0;
  private mouthUntil = 0;
  private lastBat = 0;
  private lines = 0;
  private blink = new Blinker();

  private constructor() { super('Cat', 0.42, 0.21); }

  static async load(url: string) {
    const cat = new Cat();
    const { scene } = await new GLTFLoader().loadAsync(url);
    scene.updateWorldMatrix(true, true);
    cat.rig = new Rig(scene);
    const meshes: THREE.SkinnedMesh[] = [];
    scene.traverse((o) => { if ((o as THREE.SkinnedMesh).isSkinnedMesh) meshes.push(o as THREE.SkinnedMesh); });
    for (const m of meshes) {
      const kind = (m.material as THREE.Material).name;
      m.frustumCulled = false;
      if (kind === 'face') { cat.face = catFace(m, { dark: '#2b1a14', mid: '#6f9e3c', light: '#e4ef8c', lash: '#4a2618' }); continue; }
      m.material = toon(PAINT[kind]);
      if (kind !== 'earInner') outlineSkinned(m, 0x5a2f22, kind === 'fur' ? 0.0024 : 0.0014);
    }
    const hat = santaHat(0.062);
    hat.position.set(0.010, 0.330, 0.112);
    hat.rotation.set(-0.12, 0, -0.2);
    scene.add(hat);
    cat.rig.get('head').bone.attach(hat);
    scene.scale.setScalar(1.12);
    cat.body.add(scene);
    return cat;
  }

  /** The moment it lands it is off: a lap or so of zoomies round the spot where you put it. */
  protected onPlace() {
    this.home.copy(this.root.position);
    this.mode = 'zoomies';
    this.left = 3.6;
    this.lap = this.root.rotation.y;
    this.sit = 0;
    this.speed = RUN * 0.6;
    this.hopT = 0;
    this.mouthUntil = this.t + 0.7;
  }
  /** Sit still and look sweet (start screen, button pictures). */
  pose() { this.mode = 'sit'; this.left = Infinity; this.sit = 1; this.speed = 0; this.hopT = -1; this.mouthUntil = 0; }
  moveTo(x: number, z: number) {
    super.moveTo(x, z);
    this.home.copy(this.root.position);
    this.mode = 'sit';
    this.left = 1.5;
  }

  /** Come running to a spot on the floor. */
  call(to: THREE.Vector3) {
    this.goal.copy(to);
    this.home.copy(to);
    this.mode = 'run';
    this.left = 9;
    sound.mrrp();
  }

  tapped(world: World) {
    this.happyUntil = this.t + 2.4;
    this.mouthUntil = this.t + 0.6;
    this.mode = 'sit';
    this.left = 3.5;
    this.hopT = 0;
    const purr = this.lines % 2 === 1;
    purr ? sound.purr() : sound.meow();
    this.onSay(['Meow!', 'Purrrr…', 'Meowy Christmas!', 'Prrrp?'][this.lines++ % 4]);
    const head = this.top(new THREE.Vector3());
    world.sparkles.burst(head, [0xff8fa3, 0xffd23f], 10, { speed: 0.35, up: 0.5, size: 0.055 });
  }

  private next(world: World) {
    if (this.mode === 'zoomies') {
      this.mode = 'sit';
      this.left = 2.5;
      this.mouthUntil = this.t + 0.6;
      sound.meow();
      this.onSay('Meow!');
      return;
    }
    if (this.mode !== 'sit') { this.mode = 'sit'; this.left = 3 + Math.random() * 3; return; }
    const p = this.root.position, tree = world.tree;
    if (tree && Math.random() < 0.45) {
      // Walk up to the edge of the tree nearest to it, then play with the baubles.
      const d = this.goal.copy(p).sub(tree.root.position).setY(0);
      if (d.lengthSq() < 1e-4) d.set(0, 0, 1);
      d.setLength(tree.radius * tree.scale + 0.24 * this.scale).add(tree.root.position);
      d.y = p.y;
      this.mode = 'bat';
      this.left = 9;
      return;
    }
    const a = Math.random() * Math.PI * 2, r = 0.35 + Math.random() * 0.5;
    this.goal.set(this.home.x + Math.cos(a) * r, p.y, this.home.z + Math.sin(a) * r);
    this.mode = 'walk';
    this.left = 7;
  }

  protected animate(dt: number, world: World) {
    const { t, rig } = this;
    const p = this.root.position;
    this.left -= dt;
    if (this.left < 0) this.next(world);
    // Nothing beats a flying sleigh.
    if (world.spectacle && (this.mode === 'walk' || this.mode === 'bat')) { this.mode = 'sit'; this.left = 3; }

    const look = world.spectacle ?? world.camera;
    const toLook = { yaw: Math.atan2(look.x - p.x, look.z - p.z), pitch: Math.atan2(look.y - (p.y + 0.3 * this.scale), Math.hypot(look.x - p.x, look.z - p.z)) };
    let want = toLook.yaw, pace = 0, batting = false;
    if (this.mode === 'zoomies') {
      this.lap += dt * 3.1;
      const r = 0.46 * this.scale;
      this.goal.set(this.home.x + Math.sin(this.lap) * r, p.y, this.home.z + Math.cos(this.lap) * r);
      want = Math.atan2(this.goal.x - p.x, this.goal.z - p.z);
      pace = RUN;
      if (this.hopT < 0 && Math.random() < dt * 1.2) this.hopT = 0;
    } else if (this.mode !== 'sit') {
      const gap = Math.hypot(this.goal.x - p.x, this.goal.z - p.z);
      if (gap > 0.07) {
        want = Math.atan2(this.goal.x - p.x, this.goal.z - p.z);
        pace = this.mode === 'run' ? Math.min(RUN, 0.25 + gap * 2) : WALK;
      } else if (this.mode === 'bat' && world.tree) {
        batting = true;
        this.left = Math.min(this.left, 3.4);
        want = Math.atan2(world.tree.root.position.x - p.x, world.tree.root.position.z - p.z);
        if (t - this.lastBat > 0.75) { this.lastBat = t; world.tree.nudge(0.35); sound.bell(0.25); }
      } else this.left = 0;
    }

    const off = wrapAngle(want - this.root.rotation.y);
    if (pace) pace *= this.sit < 0.35 ? clamp(Math.cos(off), 0.12, 1) : 0;
    // A seated cat only shuffles round when you are well off to the side.
    const turn = this.mode !== 'sit' ? off * 6 : Math.abs(off) > 0.5 || this.sit < 0.9 ? off * 2.5 : 0;
    this.root.rotation.y += clamp(turn, -6, 6) * dt;
    this.speed = damp(this.speed, pace, 7, dt);
    const step = this.speed * dt * this.scale;
    p.x += Math.sin(this.root.rotation.y) * step;
    p.z += Math.cos(this.root.rotation.y) * step;
    for (const o of world.obstacles) { // slide round whatever is in the way
      const dx = p.x - o.root.position.x, dz = p.z - o.root.position.z, d = Math.hypot(dx, dz) || 1e-3;
      const min = o.radius * o.scale * 0.95 + 0.13 * this.scale;
      if (d < min && Math.abs(o.root.position.y - p.y) < 0.3) { p.x += (dx / d) * (min - d); p.z += (dz / d) * (min - d); }
    }
    this.sit = damp(this.sit, this.mode === 'sit' || batting ? 1 : 0, this.mode === 'run' ? 12 : 6, dt);
    this.gait += dt * (6 + this.speed * 14) * Math.min(1, this.speed * 8);

    if (this.hopT >= 0) { this.hopT += dt / 0.55; if (this.hopT >= 1) this.hopT = -1; }
    this.hopPose(this.hopT, 0.12);

    // ---- pose
    const sit = this.sit, stride = Math.min(1, this.speed / WALK), gallop = clamp((this.speed - 0.45) / 0.4, 0, 1);
    const watching = this.mode === 'sit' || batting;
    const lookOff = wrapAngle(toLook.yaw - this.root.rotation.y);
    this.headYaw = damp(this.headYaw, watching && !batting ? clamp(lookOff, -0.95, 0.95) : 0, 6, dt);
    this.headPitch = damp(this.headPitch, batting ? 0.35 : watching ? clamp(toLook.pitch, -0.2, 0.75) : 0, 6, dt);
    const breath = Math.sin(t * 2.6), lean = sit * 0.72, bound = Math.sin(this.gait);
    rig.move('hips', 0, -sit * 0.055 + Math.abs(bound) * (0.006 + 0.022 * gallop) * stride, -sit * 0.02);
    rig.rot('hips', -lean + bound * 0.16 * gallop, 0, bound * 0.04 * stride * (1 - gallop));
    rig.rot('chest', lean * 0.25 + breath * 0.012 - bound * 0.12 * gallop, 0, 0);
    rig.rot('head', lean * 0.75 - this.headPitch - 0.1 * gallop, this.headYaw, Math.sin(t * 0.6) * 0.08 * sit);
    // Walking uses diagonal pairs; running gathers front and back legs together.
    const legs = [['leftFrontLeg', 0, 0], ['rightBackLeg', 0.4, 2.6], ['rightFrontLeg', Math.PI, 0.5], ['leftBackLeg', Math.PI + 0.4, 3.1]] as const;
    for (const [name, walk, run] of legs) {
      const phase = walk + (run - walk) * gallop;
      let x = Math.sin(this.gait + phase) * (0.55 + 0.3 * gallop) * stride + (name.includes('Front') ? lean * 0.75 : lean - sit * 1.25);
      if (batting && name === 'rightFrontLeg') x = lean * 0.75 - 1.15 - 0.55 * Math.sin((t - this.lastBat) * 8.4);
      rig.rot(name, x, 0, 0);
    }
    const flick = t < this.happyUntil ? 2 : 1;
    for (let i = 1; i <= 4; i++) {
      const wave = Math.sin(t * 1.9 * flick - i * 0.7);
      rig.rot(`tail${i}`, i === 1 ? lean * 0.6 - gallop * 0.5 : 0, wave * 0.22, wave * 0.1);
    }
    rig.rot('leftEar', 0, 0, Math.max(0, Math.sin(t * 0.9) - 0.97) * 7.5 * Math.sin(t * 40));

    const lids = this.blink.update(dt);
    this.face.eyes(t < this.happyUntil ? 'happy' : lids === 2 ? 'shut' : lids === 1 ? 'half' : 'open');
    this.face.mouth(t < this.mouthUntil || world.spectacle ? 'open' : 'smile');
  }
}

/** Origin at the centre of the brim; the tip flops to one side. */
export function santaHat(r: number, line = 0.0018) {
  const cone = new THREE.CylinderGeometry(r * 0.12, r, r * 2.1, 20, 8, false).translate(0, r * 1.05, 0);
  const p = cone.getAttribute('position');
  for (let i = 0; i < p.count; i++) {
    const k = p.getY(i) / (r * 2.1);
    p.setX(i, p.getX(i) + r * 1.15 * k * k);
    p.setY(i, p.getY(i) - r * 0.75 * k * k * k);
  }
  cone.computeVertexNormals();
  const brim: [number, number, number][] = Array.from({ length: 12 }, (_, i) => [Math.cos((i / 12) * Math.PI * 2) * r, 0, Math.sin((i / 12) * Math.PI * 2) * r]);
  return clay([
    [cone, 0xd3252f],
    [tube(brim, r * 0.27, true), 0xfdfdfb],
    [at(ball(r * 0.36), r * 1.22, r * 1.3, 0), 0xfdfdfb],
  ], { ink: 0x5a1f22, width: line });
}
