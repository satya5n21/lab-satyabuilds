import * as THREE from 'three';

/** Turns the virtual camera to match the real one. Used wherever WebXR floor tracking is missing (iPhones, mostly). */
export interface Tracker {
  readonly kind: 'motion' | 'drag';
  update(camera: THREE.PerspectiveCamera, dt: number): void;
  /** A finger dragging over empty space, in pixels. */
  look(dx: number, dy: number): void;
  stop(): void;
}

const UP = new THREE.Vector3(0, 1, 0);

/** Phone gyroscope/compass fusion: turning works, walking does not (no position). */
export class MotionTracker implements Tracker {
  readonly kind = 'motion';
  private target = new THREE.Quaternion();
  private yaw: THREE.Quaternion | null = null;
  private fresh = true;
  private listener = (e: DeviceOrientationEvent) => { this.read(e); };

  /** Must be called straight from a tap: iPhones show a permission prompt. Resolves null if there is no usable sensor. */
  static async start(): Promise<MotionTracker | null> {
    const DOE = window.DeviceOrientationEvent as unknown as { requestPermission?: () => Promise<string> } | undefined;
    if (!DOE) return null;
    if (DOE.requestPermission) {
      try { if ((await DOE.requestPermission()) !== 'granted') return null; } catch { return null; }
    }
    const tracker = new MotionTracker();
    window.addEventListener('deviceorientation', tracker.listener);
    for (let i = 0; i < 30 && !tracker.yaw; i++) await new Promise((r) => setTimeout(r, 50));
    if (tracker.yaw) return tracker;
    tracker.stop();
    return null;
  }

  private read(e: DeviceOrientationEvent) {
    if (e.alpha === null || e.beta === null || e.gamma === null) return;
    const r = THREE.MathUtils.degToRad;
    const screenAngle = r(screen.orientation?.angle ?? (window as { orientation?: number }).orientation ?? 0);
    const q = new THREE.Quaternion()
      .setFromEuler(new THREE.Euler(r(e.beta), r(e.alpha), -r(e.gamma), 'YXZ'))
      .multiply(new THREE.Quaternion(-Math.SQRT1_2, 0, 0, Math.SQRT1_2)) // the camera looks out of the back
      .multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), -screenAngle));
    if (!this.yaw) {
      // Whatever direction the phone points at first becomes "forward" (-z).
      const f = new THREE.Vector3(0, 0, -1).applyQuaternion(q);
      if (Math.abs(f.y) > 0.9) f.set(0, f.y < 0 ? 1 : -1, 0).applyQuaternion(q);
      this.yaw = new THREE.Quaternion().setFromAxisAngle(UP, Math.atan2(f.x, -f.z));
    }
    this.target.copy(this.yaw).multiply(q);
  }

  update(camera: THREE.PerspectiveCamera, dt: number) {
    // Light smoothing hides sensor jitter; large moves catch up at once.
    const gap = camera.quaternion.angleTo(this.target);
    camera.quaternion.slerp(this.target, this.fresh ? 1 : 1 - Math.exp(-dt * (30 + gap * 240)));
    this.fresh = false;
  }
  look() {}
  stop() { window.removeEventListener('deviceorientation', this.listener); }
}

/** Computers and phones without motion sensors: drag to look around. */
export class DragTracker implements Tracker {
  readonly kind = 'drag';
  private yaw = 0;
  private pitch = -0.34;
  private e = new THREE.Euler();
  look(dx: number, dy: number) {
    this.yaw += dx * 0.004;
    this.pitch = THREE.MathUtils.clamp(this.pitch + dy * 0.004, -1.3, 1);
  }
  update(camera: THREE.PerspectiveCamera) {
    camera.quaternion.setFromEuler(this.e.set(this.pitch, this.yaw, 0, 'YXZ'));
  }
  stop() {}
}
