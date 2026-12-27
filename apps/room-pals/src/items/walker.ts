import * as THREE from 'three';
import { Blinker, clamp, damp, wrapAngle } from '../rig';
import { Item, type World } from './item';

/** zoomies: tears around in circles. walk/run: heading for `goal`. type: at the laptop. rest: sitting, or standing about. */
export type Mode = 'zoomies' | 'walk' | 'run' | 'rest' | 'type';

/** Someone who wanders about, comes when called and is curious about the laptop. Subclasses only pose the body. */
export abstract class Walker extends Item {
  /** Set by the app to show speech bubbles. */
  onSay: (text: string) => void = () => {};
  protected mode: Mode = 'rest';
  protected left = 4; // seconds until it gets bored of this mode
  protected readonly home = new THREE.Vector3();
  private goal = new THREE.Vector3();
  private lap = 0;
  /** 0 moving, 1 settled down. */
  protected rest = 1;
  protected gait = 0;
  protected speed = 0;
  protected headYaw = 0;
  protected headPitch = 0;
  protected hopT = -1;
  protected happyUntil = 0;
  protected mouthUntil = 0;
  protected typing = false;
  protected lastTap = 0;
  protected blink = new Blinker();
  protected readonly walkSpeed: number = 0.3;
  protected readonly runSpeed: number = 1.05;
  protected readonly hopHeight: number = 0.12;
  /** How far in front of the laptop's middle it settles. */
  protected readonly reach: number = 0.24;

  protected startZoomies() {
    this.home.copy(this.root.position);
    this.mode = 'zoomies';
    this.left = 3.6;
    this.lap = this.root.rotation.y;
    this.rest = 0;
    this.speed = this.runSpeed * 0.6;
    this.hopT = 0;
  }
  /** Keep still and look sweet (start screen, button pictures). */
  pose() { this.mode = 'rest'; this.left = Infinity; this.rest = 1; this.speed = 0; this.hopT = -1; this.mouthUntil = this.happyUntil = 0; }
  moveTo(x: number, z: number) {
    super.moveTo(x, z);
    this.home.copy(this.root.position);
    this.mode = 'rest';
    this.left = 1.5;
  }
  /** Come running to a spot on the floor. */
  call(to: THREE.Vector3) {
    this.goal.copy(to);
    this.home.copy(to);
    this.mode = 'run';
    this.left = 9;
  }
  protected cheer(seconds = 2.4) {
    this.happyUntil = this.t + seconds;
    this.mouthUntil = this.t + 0.6;
    this.mode = 'rest';
    this.left = 3.5;
    this.hopT = 0;
  }

  /** Something to say when the first excitement is over. */
  protected abstract settled(): void;
  protected abstract tapKey(): void;
  protected abstract act(dt: number, world: World, look: { yaw: number; pitch: number }): void;

  private next(world: World) {
    if (this.mode === 'zoomies') {
      this.mode = 'rest';
      this.left = 2.5;
      this.mouthUntil = this.t + 0.6;
      this.settled();
      return;
    }
    if (this.mode !== 'rest') { this.mode = 'rest'; this.left = 3 + Math.random() * 3; return; }
    const p = this.root.position, laptop = world.laptop;
    if (laptop && Math.abs(laptop.root.position.y - p.y) < 0.15 && !world.walkers.some((w) => w.mode === 'type') && Math.random() < 0.4) {
      const yaw = laptop.root.rotation.y, d = laptop.radius * laptop.scale * 0.5 + this.reach * this.scale;
      this.goal.set(laptop.root.position.x + Math.sin(yaw) * d, p.y, laptop.root.position.z + Math.cos(yaw) * d);
      this.mode = 'type';
      this.left = 9;
      return;
    }
    const a = Math.random() * Math.PI * 2, r = 0.35 + Math.random() * 0.5;
    this.goal.set(this.home.x + Math.cos(a) * r, p.y, this.home.z + Math.sin(a) * r);
    this.mode = 'walk';
    this.left = 7;
  }

  protected animate(dt: number, world: World) {
    const p = this.root.position;
    this.left -= dt;
    if (this.left < 0) this.next(world);

    const look = world.camera;
    const toLook = { yaw: Math.atan2(look.x - p.x, look.z - p.z), pitch: Math.atan2(look.y - (p.y + this.height * 0.75 * this.scale), Math.hypot(look.x - p.x, look.z - p.z)) };
    let want = toLook.yaw, pace = 0;
    this.typing = false;
    if (this.mode === 'zoomies') {
      this.lap += dt * 3.1 * (this.runSpeed / 1.05);
      const r = 0.46 * this.scale;
      this.goal.set(this.home.x + Math.sin(this.lap) * r, p.y, this.home.z + Math.cos(this.lap) * r);
      want = Math.atan2(this.goal.x - p.x, this.goal.z - p.z);
      pace = this.runSpeed;
      if (this.hopT < 0 && Math.random() < dt * 1.2) this.hopT = 0;
    } else if (this.mode !== 'rest') {
      const gap = Math.hypot(this.goal.x - p.x, this.goal.z - p.z);
      if (gap > 0.07) {
        want = Math.atan2(this.goal.x - p.x, this.goal.z - p.z);
        pace = this.mode === 'run' ? Math.min(this.runSpeed, 0.25 + gap * 2) : this.walkSpeed;
      } else if (this.mode === 'type' && world.laptop) {
        this.typing = true;
        this.left = Math.min(this.left, 4.4);
        want = Math.atan2(world.laptop.root.position.x - p.x, world.laptop.root.position.z - p.z);
        if (this.t - this.lastTap > 0.5) { this.lastTap = this.t; world.laptop.type(); this.tapKey(); }
      } else this.left = 0;
    }

    const off = wrapAngle(want - this.root.rotation.y);
    if (pace) pace *= this.rest < 0.35 ? clamp(Math.cos(off), 0.12, 1) : 0;
    // Someone at rest only shuffles round when you are well off to the side.
    const turn = this.mode !== 'rest' ? off * 6 : Math.abs(off) > 0.5 || this.rest < 0.9 ? off * 2.5 : 0;
    this.root.rotation.y += clamp(turn, -6, 6) * dt;
    this.speed = damp(this.speed, pace, 7, dt);
    const step = this.speed * dt * this.scale;
    p.x += Math.sin(this.root.rotation.y) * step;
    p.z += Math.cos(this.root.rotation.y) * step;
    for (const o of world.obstacles) { // slide round whatever is in the way
      if (o === this || (this.mode === 'type' && o === world.laptop)) continue;
      const dx = p.x - o.root.position.x, dz = p.z - o.root.position.z, d = Math.hypot(dx, dz) || 1e-3;
      const min = o.radius * o.scale * 0.85 + this.radius * 0.62 * this.scale;
      if (d < min && Math.abs(o.root.position.y - p.y) < 0.3) {
        const push = Math.min(min - d, 1.6 * dt); // ease apart instead of jumping
        p.x += (dx / d) * push;
        p.z += (dz / d) * push;
      }
    }
    this.rest = damp(this.rest, this.mode === 'rest' || this.typing ? 1 : 0, this.mode === 'run' ? 12 : 6, dt);

    if (this.hopT >= 0) { this.hopT += dt / 0.55; if (this.hopT >= 1) this.hopT = -1; }
    this.hopPose(this.hopT, this.hopHeight);

    const watching = this.mode === 'rest' || this.typing;
    this.headYaw = damp(this.headYaw, watching && !this.typing ? clamp(wrapAngle(toLook.yaw - this.root.rotation.y), -0.95, 0.95) : 0, 6, dt);
    this.headPitch = damp(this.headPitch, this.typing ? -0.3 : watching ? clamp(toLook.pitch, -0.2, 0.75) : 0, 6, dt);
    this.act(dt, world, toLook);
  }

  /** Eyelids: 0 open, 1 half, 2 shut. */
  protected eyes(dt: number) {
    const lids = this.blink.update(dt);
    return this.t < this.happyUntil ? 'happy' as const : lids === 2 ? 'shut' as const : lids === 1 ? 'half' as const : 'open' as const;
  }
}
