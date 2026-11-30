import { clamp, damp, rand, chance } from '../core/math.js';
import { Body } from './body.js';
import { Expression } from './expressions.js';
import { GhostView } from './view.js';

/**
 * Ghostie's "puppet": owns the physical body, the blended expression and the
 * SVG view, and turns them into a pose every frame. The Brain decides *what*
 * to do; this class decides *how it looks* doing it.
 */
export class Ghost {
  constructor(root, motion) {
    this.motion = motion;
    this.view = new GhostView(root);
    this.body = new Body(innerWidth / 2, innerHeight / 2);
    this.expr = new Expression();
    this.S = 1;
    this.phase = rand(0, 6);
    this.bouncePhase = 0;
    this.hemPhase = 0;
    this.sway = 0;
    this.swayV = 0;
    this.look = { x: 0, y: 0 };
    this.lookTarget = null;
    this.blinkT = rand(1.5, 3.5);
    this.blinkP = -1;
    this.doubleBlink = false;
    this.blinkPause = 0;
    this.extraRot = 0;
    this.bobPx = 0;
    this.out = this.expr.out;
    this.pose = {
      x: 0,
      y: 0,
      bob: 0,
      tilt: 0,
      sx: 1,
      sy: 1,
      stretch: 0,
      stretchAngle: 0,
      sway: 0,
      swayX: 0,
      hemPhase: 0,
      hemAmp: 5.5,
      hemDrop: 0,
      breathe: 0,
      puff: 0,
      lookX: 0,
      lookY: 0,
      tremX: 0,
      tremY: 0,
      blink: 1,
    };
  }

  setScale(S) {
    this.S = S;
    this.view.setScale(S);
  }

  get radiusPx() {
    return 48 * this.S;
  }

  headPos() {
    return { x: this.body.x, y: this.body.y + this.bobPx };
  }

  mouthPos() {
    return { x: this.body.x + this.look.x * 5 * this.S, y: this.body.y + this.bobPx + 16 * this.S * this.out.size };
  }

  /** Ellipse hit test around the body (pad > 1 makes it more forgiving). */
  hitTest(px, py, pad = 1) {
    const s = this.S * this.out.size;
    const lx = (px - this.body.x) / s;
    const ly = (py - this.body.y - this.bobPx) / s;
    const ex = lx / (54 * pad);
    const ey = (ly - 6) / (64 * pad);
    return ex * ex + ey * ey <= 1;
  }

  lookAt(target) {
    this.lookTarget = target;
  }

  blink() {
    if (this.blinkP < 0) this.blinkP = 0;
  }

  update(dt, t, target, post) {
    const m = this.motion;
    const b = this.body;
    const e = this.expr.blend(target, dt);
    post?.(e);

    // --- blinking ---
    this.blinkT -= dt;
    if (this.blinkT <= 0 && this.blinkP < 0 && this.blinkPause <= 0) {
      this.blinkP = 0;
      this.doubleBlink = chance(0.2);
      this.blinkT = rand(2.2, 5.5);
    }
    let blink = 1;
    if (this.blinkPause > 0) {
      this.blinkPause -= dt;
      if (this.blinkPause <= 0) this.blinkP = 0;
    } else if (this.blinkP >= 0) {
      this.blinkP += dt / 0.16;
      blink = 1 - Math.sin(Math.min(1, this.blinkP) * Math.PI);
      if (this.blinkP >= 1) {
        this.blinkP = -1;
        if (this.doubleBlink) {
          this.doubleBlink = false;
          this.blinkPause = 0.12; // short pause, then blink again
        }
      }
    }

    // --- look ---
    let lx = 0;
    let ly = 0.15;
    const head = this.headPos();
    if (this.lookTarget) {
      const dx = this.lookTarget.x - head.x;
      const dy = this.lookTarget.y - (head.y - 6 * this.S);
      const d = Math.hypot(dx, dy) || 1;
      const mag = clamp(d / (150 * this.S), 0, 1);
      lx = (dx / d) * mag;
      ly = (dy / d) * mag;
    }
    ly = clamp(ly + e.lookDown * 0.5, -1, 1.2);
    this.look.x = damp(this.look.x, lx, 13, dt);
    this.look.y = damp(this.look.y, ly, 13, dt);

    // --- float & bounce ---
    const k = m.k;
    this.phase += dt * 1.7 * e.floatSpeed;
    let bob = Math.sin(this.phase) * 6.5 * e.floatAmp * (m.reduced ? 0.45 : 1);
    this.bouncePhase += dt * 7.2 * (0.7 + 0.3 * e.floatSpeed);
    const hop = Math.abs(Math.sin(this.bouncePhase));
    const bounce = e.bounce * k;
    bob -= hop * 9 * bounce;
    const land = Math.pow(1 - hop, 6) * bounce;
    let sx = 1 + land * 0.11;
    let sy = 1 - land * 0.11;
    const breath = Math.sin(this.phase + 1);
    sy += breath * 0.018;
    sx -= breath * 0.012;
    sy *= 1 + b.sq;
    sx *= 1 - b.sq * 0.7;

    // --- tail sway lags behind horizontal motion (wobbly spring) ---
    const swayTarget = clamp(-b.svx * 0.02, -16, 16) * k + Math.sin(t * 1.3) * 2.2;
    const swA = (swayTarget - this.sway) * 40 - this.swayV * 6;
    this.swayV += swA * dt;
    this.sway += this.swayV * dt;
    this.hemPhase += dt * (2.3 + Math.min(6, Math.hypot(b.svx, b.svy) * 0.006)) * e.hemSpeed * (m.reduced ? 0.6 : 1);

    // --- wobble while dizzy + tremble ---
    const dizzy = e.eyeSpiral;
    const wobble = Math.sin(t * 4.6) * 11 * dizzy * k;
    const tremble = e.tremble * k;

    const p = this.pose;
    this.bobPx = bob * this.S;
    p.x = b.x;
    p.y = b.y;
    p.bob = bob;
    p.tilt = b.tilt + e.tilt + wobble + this.extraRot;
    p.sx = sx;
    p.sy = sy;
    p.stretch = b.stretch;
    p.stretchAngle = b.stretchAngle;
    p.sway = this.sway;
    p.swayX = Math.sin(t * 2.4) * 4 * dizzy * k;
    p.hemPhase = this.hemPhase;
    p.hemAmp = 5.5;
    p.hemDrop = clamp(-b.svy * 0.006, -4, 9);
    p.breathe = breath * 0.006;
    p.puff = e.puff;
    p.lookX = this.look.x;
    p.lookY = this.look.y;
    p.tremX = tremble ? (Math.random() - 0.5) * 2.4 * tremble : 0;
    p.tremY = tremble ? (Math.random() - 0.5) * 1.4 * tremble : 0;
    p.blink = blink;
    this.out = e;
    this.view.render(e, p, t);
  }
}
