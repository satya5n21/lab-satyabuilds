import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { at, ball, clay, spot, tube } from '../toon';
import { clamp } from '../rig';
import { sound } from '../sound';
import { Item, type World } from './item';
import { FLIGHT, Sleigh } from './sleigh';

const S = 0.34, H = 0.26, LID = 0.075;
const BOX = 0x2b8c94, LIDC = 0x349ea6, RIBBON = 0xe5383b;

/** Tap it: it rattles, the lid flies off, and Santa's sleigh comes out. */
export class Gift extends Item {
  readonly sleigh = new Sleigh();
  /** Called when the lid comes off, and when the sleigh is back inside. */
  onOpen: () => void = () => {};
  onDone: () => void = () => {};
  private state: 'shut' | 'rattling' | 'open' = 'shut';
  private since = 0;
  private lid: THREE.Mesh;
  private beam: THREE.Mesh;
  private hopT = -1;
  private nextHop = 2;
  private v = new THREE.Vector3();

  constructor() {
    super('Gift', H + LID + 0.1, 0.26);
    this.body.add(clay([
      [at(new RoundedBoxGeometry(S, H, S, 3, 0.012), 0, H / 2, 0), BOX],
      [at(new RoundedBoxGeometry(S * 1.02, H, 0.07, 2, 0.004), 0, H / 2, 0), RIBBON],
      [at(new RoundedBoxGeometry(0.07, H, S * 1.02, 2, 0.004), 0, H / 2, 0), RIBBON],
    ]));
    const bow = (s: number): [THREE.BufferGeometry, number][] => [
      [tube([[0, 0.012, 0], [0.05 * s, 0.075, 0.012], [0.115 * s, 0.085, 0], [0.105 * s, 0.03, -0.008], [0.04 * s, 0.01, 0]], 0.0155, true), RIBBON],
      [tube([[0, 0.01, 0.01], [0.05 * s, 0.012, 0.06], [0.085 * s, 0.006, 0.115]], 0.0145), RIBBON],
    ];
    this.lid = clay([
      [at(new RoundedBoxGeometry(S * 1.1, LID, S * 1.1, 3, 0.012), 0, LID / 2, 0), LIDC],
      [at(new RoundedBoxGeometry(S * 1.115, LID * 1.04, 0.074, 2, 0.004), 0, LID / 2, 0), RIBBON],
      [at(new RoundedBoxGeometry(0.074, LID * 1.04, S * 1.115, 2, 0.004), 0, LID / 2, 0), RIBBON],
      ...[...bow(1), ...bow(-1)].map(([g, c]) => [at(g, 0, LID, 0), c] as [THREE.BufferGeometry, number]),
      [at(ball(0.03, 0.026, 0.026), 0, LID + 0.022, 0), RIBBON],
    ]);
    this.lid.position.y = H;
    // Light pouring out while it is open.
    const cone = new THREE.CylinderGeometry(0.34, 0.15, 0.9, 28, 1, true).translate(0, 0.45, 0);
    const fade = document.createElement('canvas');
    fade.width = 1; fade.height = 64;
    const g = fade.getContext('2d')!, grad = g.createLinearGradient(0, 0, 0, 64);
    grad.addColorStop(0, 'rgba(255,226,150,0)');
    grad.addColorStop(1, 'rgba(255,226,150,.75)');
    g.fillStyle = grad;
    g.fillRect(0, 0, 1, 64);
    this.beam = new THREE.Mesh(cone, new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(fade), transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, opacity: 0 }));
    this.beam.position.y = H * 0.9;
    const inside = new THREE.Mesh(new THREE.PlaneGeometry(S * 0.9, S * 0.9).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: spot('255,232,170', [[0, 1], [0.6, 0.95], [1, 0.8]]) }));
    inside.position.y = H + 0.003;
    this.body.add(this.lid, this.beam, inside);
  }

  protected onPlace() {
    this.state = 'shut';
    this.sleigh.stop();
    this.hopT = 0;
    this.nextHop = 3;
  }

  tapped() {
    if (this.state !== 'shut') return;
    this.state = 'rattling';
    this.since = 0;
    this.hopT = -1;
    sound.rattle();
  }
  get isShut() { return this.state === 'shut'; }

  protected animate(dt: number, world: World) {
    this.since += dt;
    const { since, lid } = this;
    if (this.state === 'shut') {
      // Something inside wants out.
      this.nextHop -= dt;
      if (this.nextHop < 0) { this.hopT = 0; this.nextHop = 2.5 + Math.random() * 2; }
      if (this.hopT >= 0) { this.hopT += dt / 0.5; if (this.hopT >= 1) this.hopT = -1; }
      this.hopPose(this.hopT, 0.05);
      this.body.rotation.z = this.hopT >= 0 ? Math.sin(this.hopT * 18) * 0.05 : 0;
    } else if (this.state === 'rattling') {
      const k = Math.min(1, since / 0.9);
      this.body.rotation.z = Math.sin(since * 46) * 0.06 * k;
      this.body.scale.set(1 + 0.05 * k, 1 - 0.07 * k * Math.abs(Math.sin(since * 23)), 1 + 0.05 * k);
      if (since > 0.95) {
        this.state = 'open';
        this.since = 0;
        this.body.rotation.z = 0;
        this.body.scale.setScalar(1);
        const mouth = this.root.localToWorld(this.v.set(0, H, 0));
        world.sparkles.burst(mouth, [0xffd23f, 0xffffff, 0xe5383b, 0x57d68d], 70, { speed: 1, up: 1.7, size: 0.085, life: 1.5 });
        this.sleigh.launch(mouth, world.camera);
        sound.fanfare();
        this.onOpen();
      }
    } else if (since > FLIGHT + 1.2) {
      this.state = 'shut';
      this.nextHop = 4;
      lid.position.set(0, H, 0);
      lid.rotation.set(0, 0, 0);
      sound.pop();
      this.onDone();
    }

    let light = 0;
    if (this.state === 'open') {
      // The lid tumbles off, lies beside the box, and hops back on at the end.
      const off = clamp(since / 0.75, 0, 1), back = clamp((since - FLIGHT - 0.55) / 0.6, 0, 1);
      const k = off * (1 - back), arc = Math.sin((back > 0 ? 1 - back : off) * Math.PI);
      lid.position.set(-0.4 * k, H * (1 - k) + 0.012 * k + arc * 0.4, -0.06 * k);
      lid.rotation.z = k * 0.28 + arc * 0.9;
      lid.rotation.y = k * 0.7;
      light = 1 - clamp((since - FLIGHT) / 0.8, 0, 1);
    }
    const beam = this.beam.material as THREE.MeshBasicMaterial;
    beam.opacity = light * (0.7 + 0.1 * Math.sin(this.t * 5));
    this.beam.visible = light > 0.01;
    this.sleigh.update(dt, world);
  }
}
