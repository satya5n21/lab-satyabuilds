import { rand, pick, damp } from '../core/math.js';
import { glowSprite, sparkleSprite } from './sprites.js';

const COLORS = ['255,255,255', '226,216,255', '255,240,210', '200,214,255'];

/**
 * Starfield canvas: twinkling stars with gentle parallax, occasional glints,
 * shooting stars and slow-rising dust motes.
 */
export class Background {
  constructor(canvas, motion) {
    this.c = canvas;
    this.g = canvas.getContext('2d');
    this.motion = motion;
    this.stars = [];
    this.motes = [];
    this.flares = [];
    this.shooting = null;
    this.nextShoot = rand(5, 10);
    this.nextFlare = 1;
    this.px = 0;
    this.py = 0;
    this.tx = 0;
    this.ty = 0;
    this.t = 0;
    this.glow = glowSprite('230,222,255', 32);
    this.moteGlow = glowSprite('190,170,255', 64);
    this.glint = sparkleSprite('220,205,255', 48);
  }

  resize(w, h, dpr) {
    this.w = w;
    this.h = h;
    this.dpr = dpr;
    this.c.width = Math.round(w * dpr);
    this.c.height = Math.round(h * dpr);
    const n = Math.min(340, Math.round((w * h) / 4200));
    this.stars = Array.from({ length: n }, () => {
      const depth = Math.random();
      return {
        x: rand(-20, w + 20),
        y: rand(-20, h * 0.92),
        r: depth > 0.92 ? rand(1.2, 1.9) : rand(0.35, 1.1),
        a: rand(0.35, 0.95),
        sp: rand(0.6, 2.4),
        ph: rand(0, 6.3),
        depth,
        color: pick(COLORS),
      };
    });
    this.stars.sort((a, b) => (a.color < b.color ? -1 : 1));
    const m = Math.round(Math.min(34, (w * h) / 42000));
    this.motes = Array.from({ length: m }, () => this.newMote(true));
  }

  newMote(anywhere) {
    return {
      x: rand(0, this.w),
      y: anywhere ? rand(0, this.h) : this.h + 20,
      r: rand(6, 22),
      vy: -rand(5, 14),
      a: rand(0.05, 0.16),
      ph: rand(0, 6.3),
    };
  }

  setPointer(x, y) {
    if (!this.w) return;
    this.tx = (x / this.w - 0.5) * -1;
    this.ty = (y / this.h - 0.5) * -1;
  }

  render(dt) {
    const { g, w, h, dpr } = this;
    if (!w) return;
    const reduced = this.motion.reduced;
    this.t += dt * (reduced ? 0.3 : 1);
    const t = this.t;
    this.px = damp(this.px, this.tx, 2, dt);
    this.py = damp(this.py, this.ty, 2, dt);

    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.clearRect(0, 0, w, h);

    // stars
    const par = reduced ? 4 : 14;
    let lastColor = null;
    for (const s of this.stars) {
      const tw = 0.62 + 0.38 * Math.sin(t * s.sp + s.ph);
      const x = s.x + this.px * par * s.depth;
      const y = s.y + this.py * par * s.depth;
      g.globalAlpha = s.a * tw;
      if (s.r > 1.15) {
        const size = s.r * 5;
        g.drawImage(this.glow, x - size, y - size, size * 2, size * 2);
      } else {
        if (s.color !== lastColor) {
          g.fillStyle = `rgb(${s.color})`;
          lastColor = s.color;
        }
        g.fillRect(x - s.r, y - s.r, s.r * 2, s.r * 2);
      }
    }

    // glints: a random star briefly flares
    this.nextFlare -= dt;
    if (this.nextFlare <= 0 && this.stars.length) {
      this.nextFlare = rand(0.7, 2.2) * (reduced ? 3 : 1);
      this.flares.push({ s: pick(this.stars), t: 0, dur: rand(1, 1.6) });
    }
    for (let i = this.flares.length - 1; i >= 0; i--) {
      const f = this.flares[i];
      f.t += dt;
      const k = f.t / f.dur;
      if (k >= 1) {
        this.flares.splice(i, 1);
        continue;
      }
      const size = 9 + 7 * f.s.depth;
      const x = f.s.x + this.px * par * f.s.depth;
      const y = f.s.y + this.py * par * f.s.depth;
      g.globalAlpha = Math.sin(k * Math.PI) * 0.9;
      g.save();
      g.translate(x, y);
      g.rotate(k * 0.6);
      g.drawImage(this.glint, -size, -size, size * 2, size * 2);
      g.restore();
    }

    // shooting star
    if (!reduced) {
      this.nextShoot -= dt;
      if (this.nextShoot <= 0 && !this.shooting) {
        this.nextShoot = rand(9, 20);
        const fromLeft = Math.random() < 0.5;
        const sp = rand(700, 1000);
        const ang = rand(0.25, 0.45);
        this.shooting = {
          x: fromLeft ? rand(-50, w * 0.4) : rand(w * 0.6, w + 50),
          y: rand(-20, h * 0.3),
          vx: (fromLeft ? 1 : -1) * Math.cos(ang) * sp,
          vy: Math.sin(ang) * sp,
          t: 0,
          dur: rand(0.8, 1.2),
        };
      }
    }
    const sh = this.shooting;
    if (sh) {
      sh.t += dt;
      sh.x += sh.vx * dt;
      sh.y += sh.vy * dt;
      const k = sh.t / sh.dur;
      if (k >= 1) this.shooting = null;
      else {
        const a = Math.sin(k * Math.PI);
        const len = 0.14;
        const grad = g.createLinearGradient(sh.x, sh.y, sh.x - sh.vx * len, sh.y - sh.vy * len);
        grad.addColorStop(0, `rgba(255,250,235,${0.9 * a})`);
        grad.addColorStop(1, 'rgba(200,180,255,0)');
        g.globalAlpha = 1;
        g.strokeStyle = grad;
        g.lineWidth = 1.6;
        g.lineCap = 'round';
        g.beginPath();
        g.moveTo(sh.x, sh.y);
        g.lineTo(sh.x - sh.vx * len, sh.y - sh.vy * len);
        g.stroke();
        g.globalAlpha = a;
        g.drawImage(this.glow, sh.x - 6, sh.y - 6, 12, 12);
      }
    }

    // dust motes
    for (let i = 0; i < this.motes.length; i++) {
      const m = this.motes[i];
      m.ph += dt * 0.6;
      m.y += m.vy * dt * (reduced ? 0.3 : 1);
      const x = m.x + Math.sin(m.ph) * 14 + this.px * 24;
      if (m.y < -40) this.motes[i] = this.newMote(false);
      g.globalAlpha = m.a * (0.7 + 0.3 * Math.sin(m.ph * 1.7));
      g.drawImage(this.moteGlow, x - m.r, m.y - m.r, m.r * 2, m.r * 2);
    }
    g.globalAlpha = 1;
  }
}
