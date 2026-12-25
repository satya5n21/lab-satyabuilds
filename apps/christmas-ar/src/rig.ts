import * as THREE from 'three';

/**
 * Poses bones with rotations expressed in the character's own axes (x = its left,
 * y = up, z = forward), whatever rest orientation the bones were exported with.
 * VRM models use the same convention, so animation code carries over to them.
 */
export class Rig {
  private bones = new Map<string, { bone: THREE.Object3D; rest: THREE.Quaternion; restPos: THREE.Vector3; parent: THREE.Quaternion; inv: THREE.Quaternion }>();
  private e = new THREE.Euler();
  private q = new THREE.Quaternion();
  private v = new THREE.Vector3();

  constructor(root: THREE.Object3D) {
    root.updateWorldMatrix(true, true);
    const rootInv = root.getWorldQuaternion(new THREE.Quaternion()).invert();
    root.traverse((o) => {
      if (!(o as THREE.Bone).isBone) return;
      const parent = o.parent!.getWorldQuaternion(new THREE.Quaternion()).premultiply(rootInv);
      this.bones.set(o.name, { bone: o, rest: o.quaternion.clone(), restPos: o.position.clone(), parent, inv: parent.clone().invert() });
    });
  }

  get(name: string) {
    const b = this.bones.get(name);
    if (!b) throw new Error(`Missing bone: ${name}`);
    return b;
  }

  rot(name: string, x: number, y = 0, z = 0) {
    const b = this.get(name);
    this.q.setFromEuler(this.e.set(x, y, z));
    b.bone.quaternion.copy(b.inv).multiply(this.q).multiply(b.parent).multiply(b.rest);
  }

  move(name: string, x: number, y: number, z: number) {
    const b = this.get(name);
    b.bone.position.copy(b.restPos).add(this.v.set(x, y, z).applyQuaternion(b.inv));
  }
}

export const damp = THREE.MathUtils.damp;
export const clamp = THREE.MathUtils.clamp;
export const wrapAngle = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

/** Random blinking: returns 0 open, 1 half, 2 shut. */
export class Blinker {
  private t = 0;
  private next = 1.5;
  update(dt: number) {
    this.t += dt;
    const k = this.t - this.next;
    if (k > 0.17) {
      this.t = 0;
      this.next = Math.random() < 0.18 ? 0.12 : 2 + Math.random() * 3.5;
      return 0;
    }
    return k < 0 ? 0 : k < 0.04 || k > 0.12 ? 1 : 2;
  }
}
