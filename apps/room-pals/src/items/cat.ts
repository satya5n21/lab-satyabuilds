import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { clone } from 'three/examples/jsm/utils/SkeletonUtils.js';
import { outlineSkinned, toon, type Paint } from '../toon';
import { Rig, clamp } from '../rig';
import { catFace, type EyeStyle, type Face } from '../face';
import { sound } from '../sound';
import type { World } from './item';
import { Walker } from './walker';

interface Coat { name: string; fur: Paint; ear: number; collar: number; ink: number; eyes: EyeStyle }

const GREEN = { dark: '#2b1a14', mid: '#6f9e3c', light: '#e4ef8c' };
const BLUE = { dark: '#16233c', mid: '#3f86c9', light: '#b9ecff' };
const AMBER = { dark: '#2a1608', mid: '#d98a1c', light: '#ffe98a' };

/** Fur is base, patches, then muzzle, tummy and paws. */
export const COATS: Coat[] = [
  { name: 'Ginger cat', fur: [0xffb765, 0xf08a3c, 0xfffaf0], ear: 0xffb5ac, collar: 0x1f8f88, ink: 0x5a2f22, eyes: { ...GREEN, lash: '#4a2618' } },
  { name: 'Grey cat', fur: [0xa9b6c6, 0x74859b, 0xf6f8fb], ear: 0xf6b7bd, collar: 0xf2b632, ink: 0x333c4c, eyes: { ...BLUE, lash: '#2c3444' } },
  { name: 'Black cat', fur: [0x4a4658, 0x353142, 0xf4f1f5], ear: 0xd98f9f, collar: 0xe8553f, ink: 0x17141f, eyes: { ...AMBER, lash: '#15121c' } },
  { name: 'White cat', fur: [0xfffdf8, 0xf1e4d6, 0xffffff], ear: 0xffb5ac, collar: 0x4c8fe0, ink: 0x6b5750, eyes: { ...BLUE, lash: '#4b3a38' } },
  { name: 'Pink cat', fur: [0xffb3cb, 0xf583ab, 0xfff5f8], ear: 0xff8fb0, collar: 0x36a5a0, ink: 0x7a3350, eyes: { ...GREEN, lash: '#5c2440' } },
];

export class Cat extends Walker {
  private lines = 0;
  private rig: Rig;
  private face!: Face;

  private constructor(source: THREE.Object3D, coat: Coat) {
    super(coat.name, 0.42, 0.21);
    const model = clone(source);
    model.updateWorldMatrix(true, true);
    this.rig = new Rig(model);
    const paint: Record<string, Paint> = { fur: coat.fur, earInner: [coat.ear], collar: [coat.collar], bell: [0xffd84d] };
    const meshes: THREE.SkinnedMesh[] = [];
    model.traverse((o) => { if ((o as THREE.SkinnedMesh).isSkinnedMesh) meshes.push(o as THREE.SkinnedMesh); });
    for (const m of meshes) {
      const kind = (m.material as THREE.Material).name;
      m.frustumCulled = false;
      if (kind === 'face') { this.face = catFace(m, coat.eyes); continue; }
      m.material = toon(paint[kind]);
      if (kind !== 'earInner') outlineSkinned(m, coat.ink, kind === 'fur' ? 0.0024 : 0.0014);
    }
    model.scale.setScalar(1.12);
    this.body.add(model);
  }

  /** One download, a cat in every colour. */
  static async load(url: string) {
    const { scene } = await new GLTFLoader().loadAsync(url);
    return COATS.map((coat) => new Cat(scene, coat));
  }

  /** The moment it lands it is off: a lap or so of zoomies round the spot where you put it. */
  protected onPlace() { this.startZoomies(); this.mouthUntil = this.t + 0.7; }
  greet() { sound.mrrp(); }
  protected settled() { sound.meow(); this.onSay('Meow!'); }
  protected tapKey() { sound.key(); }

  tapped(world: World) {
    this.cheer();
    if (this.lines % 2 === 1) sound.purr(); else sound.meow();
    this.onSay(['Meow!', 'Purrrr…', 'Mrow?', 'Prrrp!'][this.lines++ % 4]);
    world.sparkles.burst(this.top(new THREE.Vector3()), [0xff8fa3, 0xffd23f], 10, { speed: 0.35, up: 0.5, size: 0.055 });
  }

  protected act(dt: number) {
    const { t, rig, rest: sit } = this;
    const stride = Math.min(1, this.speed / this.walkSpeed), gallop = clamp((this.speed - 0.45) / 0.4, 0, 1);
    this.gait += dt * (6 + this.speed * 14) * Math.min(1, this.speed * 8);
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
      if (this.typing && name === 'rightFrontLeg') x = lean * 0.75 - 0.75 - 0.45 * Math.sin((t - this.lastTap) * 12.5);
      rig.rot(name, x, 0, 0);
    }
    const flick = t < this.happyUntil ? 2 : 1;
    for (let i = 1; i <= 4; i++) {
      const wave = Math.sin(t * 1.9 * flick - i * 0.7);
      rig.rot(`tail${i}`, i === 1 ? lean * 0.6 - gallop * 0.5 : 0, wave * 0.22, wave * 0.1);
    }
    rig.rot('leftEar', 0, 0, Math.max(0, Math.sin(t * 0.9) - 0.97) * 7.5 * Math.sin(t * 40));
    this.face.eyes(this.eyes(dt));
    this.face.mouth(t < this.mouthUntil ? 'open' : 'smile');
  }
}
