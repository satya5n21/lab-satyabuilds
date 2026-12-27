import * as THREE from 'three';
import { blobShadow } from '../toon';
import { clamp } from '../rig';
import type { Sparkles } from '../particles';
import type { Laptop } from './laptop';
import type { Walker } from './walker';

/** What items can see of the world around them. */
export interface World {
  camera: THREE.Vector3;
  sparkles: Sparkles;
  /** The laptop, once it is in the room. */
  laptop: Laptop | null;
  /** Everything standing on the floor. */
  obstacles: Item[];
  /** Those of them that move about. */
  walkers: Walker[];
}

/** Something you can put on the floor, drag, resize and tap. */
export abstract class Item {
  readonly root = new THREE.Group();
  /** Everything that hops and squashes; the shadow stays on the ground. */
  protected readonly body = new THREE.Group();
  readonly hitbox: THREE.Mesh;
  readonly shadow: THREE.Mesh;
  protected t = Math.random() * 10;
  /** Seconds since it was put down. */
  protected age = 0;
  placed = false;
  scale = 1;
  private grow = 1;
  private growV = 0;

  constructor(readonly name: string, readonly height: number, readonly radius: number) {
    this.shadow = blobShadow(radius * 1.45);
    this.shadow.position.y = 0.002;
    // A generous invisible shape makes small things easy to tap.
    this.hitbox = new THREE.Mesh(new THREE.CylinderGeometry(radius * 0.8, radius * 1.15, height * 1.1, 10), new THREE.MeshBasicMaterial({ visible: false }));
    this.hitbox.position.y = height * 0.55;
    this.hitbox.userData.item = this;
    this.root.add(this.body, this.shadow, this.hitbox);
  }

  place(at: THREE.Vector3, yaw: number) {
    this.placed = true;
    this.age = 0;
    this.grow = 0.15;
    this.growV = 0;
    this.root.position.copy(at);
    this.root.rotation.y = yaw;
    this.onPlace();
  }
  protected onPlace() {}
  /** Called while it is being dragged somewhere else. */
  moveTo(x: number, z: number) { this.root.position.x = x; this.root.position.z = z; }
  abstract tapped(world: World): void;

  top(out: THREE.Vector3) {
    return out.copy(this.root.position).setY(this.root.position.y + (this.height * 1.05 + this.body.position.y) * this.scale);
  }

  update(dt: number, world: World) {
    this.t += dt;
    this.age += dt;
    // Springy pop-in.
    for (let i = 0; i < 2; i++) {
      this.growV += ((1 - this.grow) * 170 - this.growV * 15) * (dt / 2);
      this.grow += this.growV * (dt / 2);
    }
    this.root.scale.setScalar(this.grow * this.scale);
    this.animate(dt, world);
  }
  protected abstract animate(dt: number, world: World): void;

  /** Height and squash of a hop, for k from 0 to 1. */
  protected hopPose(k: number, height: number) {
    let y = 0, squash = 0;
    if (k >= 0 && k < 1) {
      if (k < 0.18) squash = Math.sin((k / 0.18) * Math.PI) * 0.1;
      else if (k < 0.8) { const a = (k - 0.18) / 0.62; y = 4 * a * (1 - a) * height; squash = -0.05 * Math.sin(a * Math.PI); }
      else squash = Math.sin(((k - 0.8) / 0.2) * Math.PI) * 0.08;
    }
    this.body.position.y = y;
    this.body.scale.set(1 + squash * 0.6, 1 - squash, 1 + squash * 0.6);
    (this.shadow.material as THREE.MeshBasicMaterial).opacity = clamp(1 - y * 3, 0.3, 1);
  }
}
