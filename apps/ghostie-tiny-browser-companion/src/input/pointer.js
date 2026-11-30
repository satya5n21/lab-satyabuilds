import { clamp, lerp } from '../core/math.js';

/**
 * Pointer tracking + gesture recognition for mouse, pen and touch.
 *
 * Over Ghostie:
 *  - quick press & release     → click (poke)
 *  - press & move (mouse/pen)  → drag; release → throw
 *  - touch: straight move      → drag
 *  - touch: back-and-forth rub → pet
 *  - press & hold still        → hug (gentle pet)
 * Mouse hovering across Ghostie's body also counts as petting.
 */
export class PointerInput {
  constructor(stage, world) {
    this.stage = stage;
    this.w = world;
    this.x = innerWidth / 2;
    this.y = innerHeight * 0.4;
    this.vx = 0;
    this.vy = 0;
    this.speed = 0;
    this.present = false;
    this.lastMove = -1e9;
    this.lastT = performance.now();
    this.type = 'mouse';
    this.press = null;

    this.onDown = this.onDown.bind(this);
    this.onMove = this.onMove.bind(this);
    this.onUp = this.onUp.bind(this);
    this.onCancel = this.onCancel.bind(this);

    stage.addEventListener('pointerdown', this.onDown);
    window.addEventListener('pointermove', this.onMove, { passive: true });
    window.addEventListener('pointerup', this.onUp);
    window.addEventListener('pointercancel', this.onCancel);
    stage.addEventListener('contextmenu', (e) => e.preventDefault());
    document.addEventListener('mouseleave', () => (this.present = false));
    window.addEventListener('blur', () => {
      this.present = false;
      if (this.press) this.onCancel({ pointerId: this.press.id });
    });
  }

  /** Seconds since the pointer last moved. */
  get idle() {
    return (performance.now() - this.lastMove) / 1000;
  }

  get pressing() {
    return !!this.press;
  }

  track(e) {
    const now = performance.now();
    const dt = Math.max(1, now - this.lastT) / 1000;
    const nx = e.clientX;
    const ny = e.clientY;
    const dx = nx - this.x;
    const dy = ny - this.y;
    const step = Math.hypot(dx, dy);
    if (dt < 0.15 && this.present) {
      this.vx = lerp(this.vx, dx / dt, 0.4);
      this.vy = lerp(this.vy, dy / dt, 0.4);
    } else {
      this.vx = 0;
      this.vy = 0;
    }
    this.speed = Math.hypot(this.vx, this.vy);
    this.x = nx;
    this.y = ny;
    this.lastT = now;
    this.lastMove = now;
    this.present = true;
    this.type = e.pointerType || 'mouse';
    return step;
  }

  onDown(e) {
    if (e.button != null && e.button > 0) return;
    if (this.press) return; // ignore extra fingers
    this.track(e);
    this.vx = this.vy = this.speed = 0;
    const w = this.w;
    w.hud.closePanel();
    w.brain.activity();
    const touch = e.pointerType !== 'mouse';
    const g = w.ghost;
    if (g.hitTest(this.x, this.y, touch ? 1.3 : 1.05)) {
      e.preventDefault();
      this.press = {
        id: e.pointerId,
        type: e.pointerType,
        sx: this.x,
        sy: this.y,
        t0: performance.now(),
        path: 0,
        mode: 'pending',
        ox: this.x - g.body.x,
        oy: this.y - g.body.y,
        samples: [{ x: this.x, y: this.y, t: performance.now() }],
      };
      try {
        this.stage.setPointerCapture(e.pointerId);
      } catch {
        /* ignore */
      }
    } else {
      w.brain.onBackgroundTap(this.x, this.y, e.pointerType);
    }
  }

  onMove(e) {
    const pr = this.press;
    if (pr && e.pointerId !== pr.id) return;
    const step = this.track(e);
    const w = this.w;
    w.brain.activity();
    w.bg.setPointer(this.x, this.y);

    if (pr) {
      this.handlePressMove(step);
      return;
    }
    if (this.type === 'mouse') {
      const over = w.ghost.hitTest(this.x, this.y);
      this.stage.classList.toggle('is-over-ghost', over);
      if (over && this.speed > 25 && this.speed < 1900) w.brain.onPet(step);
    }
  }

  handlePressMove(step) {
    const pr = this.press;
    const w = this.w;
    const now = performance.now();
    pr.path += step;
    const net = Math.hypot(this.x - pr.sx, this.y - pr.sy);
    pr.samples.push({ x: this.x, y: this.y, t: now });
    while (pr.samples.length > 2 && now - pr.samples[0].t > 110) pr.samples.shift();

    if (pr.mode === 'pending' || pr.mode === 'hold') {
      if (pr.type !== 'touch') {
        if (net > 5) this.beginDrag();
      } else if (net > 26 && net / pr.path > 0.72) {
        this.beginDrag();
      } else if (pr.path > 34) {
        pr.mode = 'pet';
      }
    }
    if (pr.mode === 'drag') {
      w.ghost.body.dragTo(this.x - pr.ox, this.y - pr.oy);
      w.brain.onDragMove(this.vx, this.vy);
    } else if (pr.mode === 'pet') {
      if (w.ghost.hitTest(this.x, this.y, 1.4)) w.brain.onPet(step);
    }
  }

  beginDrag() {
    const pr = this.press;
    const b = this.w.ghost.body;
    pr.mode = 'drag';
    // re-anchor so the ghost doesn't jump
    pr.ox = clamp(pr.ox, -40, 40);
    pr.oy = clamp(pr.oy, -40, 50);
    b.startDrag();
    this.stage.classList.add('is-grabbing');
    this.w.brain.onDragStart();
  }

  releaseVelocity() {
    const s = this.press.samples;
    const a = s[0];
    const z = s[s.length - 1];
    const dt = (z.t - a.t) / 1000;
    let vx = this.vx;
    let vy = this.vy;
    if (dt > 0.012) {
      vx = (z.x - a.x) / dt;
      vy = (z.y - a.y) / dt;
    }
    // if the finger stopped before letting go, don't fling
    if (performance.now() - z.t > 90) {
      vx = 0;
      vy = 0;
    }
    const sp = Math.hypot(vx, vy);
    const max = 3200;
    if (sp > max) {
      vx *= max / sp;
      vy *= max / sp;
    }
    return { vx, vy };
  }

  onUp(e) {
    const pr = this.press;
    if (!pr || e.pointerId !== pr.id) return;
    const w = this.w;
    const dur = performance.now() - pr.t0;
    if (pr.mode === 'pending' && dur < 500) w.brain.onClick();
    else if (pr.mode === 'drag') {
      const v = this.releaseVelocity();
      w.brain.onDragEnd(v.vx, v.vy);
    }
    this.endPress(e.pointerId);
  }

  onCancel(e) {
    const pr = this.press;
    if (!pr || (e.pointerId != null && e.pointerId !== pr.id)) return;
    if (pr.mode === 'drag') this.w.brain.onDragEnd(0, 0);
    this.endPress(pr.id);
  }

  endPress(id) {
    this.press = null;
    this.stage.classList.remove('is-grabbing');
    try {
      this.stage.releasePointerCapture(id);
    } catch {
      /* ignore */
    }
  }

  update(dt) {
    // velocity decays when the pointer rests
    if (performance.now() - this.lastT > 50) {
      const d = Math.exp(-12 * dt);
      this.vx *= d;
      this.vy *= d;
      this.speed = Math.hypot(this.vx, this.vy);
    }
    const pr = this.press;
    if (pr && (pr.mode === 'pending' || pr.mode === 'hold')) {
      const held = performance.now() - pr.t0;
      if (held > 450 && pr.path < 14) {
        pr.mode = 'hold';
        this.w.brain.onHold(dt);
      }
    }
  }
}
