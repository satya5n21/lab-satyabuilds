import * as THREE from 'three';
import type { Item } from './items/item';

export interface Findable { name: string; at: THREE.Vector3 }

/** Speech bubbles above heads, and arrows at the screen edge pointing to things out of view. */
export class Labels {
  private bubbles = new Map<Item, { el: HTMLElement; until: number; half: number }>();
  /** Widths are measured once: reading layout every frame is slow on phones. */
  private finders = new Map<string, { el: HTMLElement; width: number; side: string }>();
  private v = new THREE.Vector3();
  constructor(private host: HTMLElement) {}

  say(item: Item, text: string, seconds = 2.2) {
    this.bubbles.get(item)?.el.remove();
    const el = document.createElement('div');
    el.className = 'bubble';
    const span = document.createElement('span');
    span.textContent = text;
    el.append(span);
    this.host.append(el);
    this.bubbles.set(item, { el, until: performance.now() + seconds * 1000, half: span.clientWidth / 2 + 10 });
  }
  clear() {
    this.host.replaceChildren();
    this.bubbles.clear();
    this.finders.clear();
  }

  update(camera: THREE.PerspectiveCamera, lost: Findable[]) {
    const w = innerWidth, h = innerHeight;
    for (const [item, b] of this.bubbles) {
      if (performance.now() > b.until || !item.placed) { b.el.remove(); this.bubbles.delete(item); continue; }
      const p = item.top(this.v).project(camera);
      b.el.style.visibility = p.z < 1 && Math.abs(p.x) < 1.1 ? 'visible' : 'hidden';
      const x = THREE.MathUtils.clamp(((p.x + 1) / 2) * w, b.half, w - b.half);
      b.el.style.transform = `translate(${x}px, ${Math.max(((1 - p.y) / 2) * h - 14, 70)}px)`;
    }

    for (const [name, { el }] of this.finders) if (!lost.some((l) => l.name === name)) { el.remove(); this.finders.delete(name); }
    const edge = Math.atan(1 / camera.projectionMatrix.elements[0]);
    lost.forEach(({ name, at }, row) => {
      let f = this.finders.get(name);
      if (!f) {
        const el = document.createElement('div');
        el.className = 'finder right';
        el.textContent = name;
        this.host.append(el);
        f = { el, width: el.offsetWidth, side: '' };
        this.finders.set(name, f);
      }
      const { el } = f;
      const local = this.v.copy(at).applyMatrix4(camera.matrixWorldInverse);
      const side = Math.atan2(local.x, -local.z);
      const seen = Math.abs(side) < edge + 0.05;
      if (el.hidden !== seen) el.hidden = seen;
      if (seen) return;
      const right = side > 0, where = right ? 'right' : 'left';
      if (f.side !== where) el.className = `finder ${(f.side = where)}`;
      el.style.transform = `translate(${right ? w - f.width - 12 : 12}px, ${h * 0.4 + row * 54}px)`;
    });
  }
}
