import { clamp, rand, lerp, easeInOutCubic, chance } from '../core/math.js';
import { foodStarSprite } from './sprites.js';

const MAX_STARS = 5;

/**
 * Edible glowing stars. A star flies in from the feed button, hovers and
 * drifts a little (sometimes playfully dodging), then gets eaten.
 */
export class Food {
  constructor(effects, motion) {
    this.fx = effects;
    this.motion = motion;
    this.stars = [];
    this.sprite = foodStarSprite();
    this.time = 0;
  }

  get full() {
    return this.stars.filter((s) => s.state !== 'eaten').length >= MAX_STARS;
  }

  spawn(fromX, fromY, toX, toY, bounds) {
    if (this.full) return null;
    const tx = clamp(toX, bounds.left, bounds.right);
    const ty = clamp(toY, bounds.top, bounds.bottom);
    const star = {
      x: fromX,
      y: fromY,
      sx: fromX,
      sy: fromY,
      tx,
      ty,
      cx: lerp(fromX, tx, 0.5) + rand(-80, 80),
      cy: Math.min(fromY, ty) - rand(80, 160),
      t: 0,
      flyDur: this.motion.reduced ? 0.45 : 0.75,
      state: 'flying',
      vx: 0,
      vy: 0,
      phase: rand(0, 6),
      rot: rand(-0.3, 0.3),
      scale: 0.5,
      dodges: chance(0.35) ? 1 : 0,
      eatT: 0,
      eatTarget: null,
      r: 12,
    };
    this.stars.push(star);
    return star;
  }

  has(star) {
    return this.stars.includes(star) && star.state !== 'eaten';
  }

  edible() {
    return this.stars.filter((s) => s.state === 'idle' || (s.state === 'flying' && s.t > 0.7));
  }

  nearest(x, y) {
    let best = null;
    let bd = Infinity;
    for (const s of this.stars) {
      if (s.state === 'eaten') continue;
      const d = Math.hypot(s.x - x, s.y - y);
      if (d < bd) {
        bd = d;
        best = s;
      }
    }
    return best;
  }

  consume(star, target) {
    star.state = 'eaten';
    star.eatT = 0;
    star.eatTarget = target;
  }

  /** Ask a star to hop away from an approaching ghost (once, sometimes). */
  maybeDodge(star, gx, gy, S) {
    if (star.state !== 'idle' || star.dodges <= 0) return false;
    const d = Math.hypot(star.x - gx, star.y - gy);
    if (d > 120 * S || d < 50 * S) return false;
    star.dodges--;
    const a = Math.atan2(star.y - gy, star.x - gx) + rand(-0.9, 0.9);
    const sp = rand(260, 360) * S;
    star.vx = Math.cos(a) * sp;
    star.vy = Math.sin(a) * sp;
    return true;
  }

  update(dt, bounds) {
    this.time += dt;
    for (let i = this.stars.length - 1; i >= 0; i--) {
      const s = this.stars[i];
      if (s.state === 'flying') {
        s.t = Math.min(1, s.t + dt / s.flyDur);
        const k = easeInOutCubic(s.t);
        const u = 1 - k;
        s.x = u * u * s.sx + 2 * u * k * s.cx + k * k * s.tx;
        s.y = u * u * s.sy + 2 * u * k * s.cy + k * k * s.ty;
        s.scale = 0.5 + 0.5 * k;
        if (Math.random() < dt * 40 * this.motion.k) {
          this.fx.emit('trail', s.x + rand(-4, 4), s.y + rand(-4, 4), { vx: rand(-20, 20), vy: rand(-20, 20) });
        }
        if (s.t >= 1) {
          s.state = 'idle';
          this.fx.burst('sparkle', s.x, s.y, 6, { speed: 120, color: 'gold' });
        }
      } else if (s.state === 'idle') {
        s.phase += dt;
        const d = Math.exp(-2.2 * dt);
        s.vx *= d;
        s.vy *= d;
        s.x += s.vx * dt + Math.sin(s.phase * 0.9) * 6 * dt;
        s.y += s.vy * dt + Math.cos(s.phase * 1.3) * 5 * dt;
        s.x = clamp(s.x, bounds.left, bounds.right);
        s.y = clamp(s.y, bounds.top, bounds.bottom);
      } else if (s.state === 'eaten') {
        s.eatT += dt / 0.22;
        const tgt = s.eatTarget?.() ?? s;
        s.x = lerp(s.x, tgt.x, Math.min(1, dt * 22));
        s.y = lerp(s.y, tgt.y, Math.min(1, dt * 22));
        s.scale = Math.max(0, 1 - s.eatT);
        if (s.eatT >= 1) this.stars.splice(i, 1);
      }
    }
  }

  draw(g) {
    const img = this.sprite;
    for (const s of this.stars) {
      const tw = 1 + Math.sin(this.time * 5 + s.phase * 3) * 0.08;
      const bob = s.state === 'idle' ? Math.sin(s.phase * 2.4) * 4 : 0;
      const size = 38 * s.scale * tw;
      g.save();
      g.translate(s.x, s.y + bob);
      g.rotate(s.rot + Math.sin(this.time * 1.5 + s.phase) * 0.18);
      g.globalAlpha = s.state === 'eaten' ? Math.max(0, s.scale) : 1;
      g.drawImage(img, -size, -size, size * 2, size * 2);
      g.restore();
    }
    g.globalAlpha = 1;
  }
}
