import { rand, pick } from '../core/math.js';
import { glowSprite, sparkleSprite, heartSprite } from './sprites.js';

const MAX = 320;

/**
 * Lightweight particle system drawn to the fx canvas.
 * Types: sparkle, heart, z, puff, crumb, note, mark, orbit, ripple, trail.
 */
export class Effects {
  constructor(motion) {
    this.motion = motion;
    this.list = [];
    this.sprites = {
      sparkleGold: sparkleSprite('255,220,140'),
      sparkleLav: sparkleSprite('200,180,255'),
      sparklePink: sparkleSprite('255,160,210'),
      heart: heartSprite(),
      glowWhite: glowSprite('235,228,255'),
      glowGold: glowSprite('255,214,120'),
    };
  }

  /** Scale a requested particle count for reduced motion. */
  n(count) {
    return Math.max(1, Math.round(count * this.motion.k));
  }

  emit(type, x, y, o = {}) {
    if (this.list.length >= MAX) this.list.shift();
    const p = {
      type,
      x,
      y,
      vx: 0,
      vy: 0,
      life: 0,
      max: 1,
      size: 12,
      rot: rand(0, Math.PI * 2),
      vr: 0,
      drag: 0,
      gravity: 0,
      seed: Math.random() * 10,
      ...defaults(type),
      ...o,
    };
    this.list.push(p);
    return p;
  }

  burst(type, x, y, count, o = {}) {
    const n = this.n(count);
    for (let i = 0; i < n; i++) {
      const a = rand(0, Math.PI * 2);
      const sp = rand(o.speedMin ?? 60, o.speed ?? 220) * (this.motion.reduced ? 0.5 : 1);
      this.emit(type, x, y, { vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, ...o });
    }
  }

  update(dt) {
    const list = this.list;
    for (let i = list.length - 1; i >= 0; i--) {
      const p = list[i];
      p.life += dt;
      if (p.life >= p.max) {
        list.splice(i, 1);
        continue;
      }
      if (p.type === 'orbit') {
        const c = p.center();
        p.angle += dt * 4.2;
        p.x = c.x + Math.cos(p.angle) * p.rx;
        p.y = c.y + Math.sin(p.angle) * p.ry;
        continue;
      }
      if (p.follow) {
        const c = p.follow();
        p.x = c.x + p.ox;
        p.y = c.y + p.oy - p.life * 18;
        continue;
      }
      if (p.drag) {
        const d = Math.exp(-p.drag * dt);
        p.vx *= d;
        p.vy *= d;
      }
      p.vy += p.gravity * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.rot += p.vr * dt;
      if (p.sway) p.x += Math.sin(p.life * 3 + p.seed) * p.sway * dt;
    }
  }

  draw(g) {
    const s = this.sprites;
    for (const p of this.list) {
      const k = p.life / p.max;
      switch (p.type) {
        case 'sparkle':
        case 'trail': {
          const pop = k < 0.2 ? k / 0.2 : 1 - (k - 0.2) / 0.8;
          const size = p.size * (0.4 + 0.6 * pop);
          g.globalAlpha = Math.min(1, pop * 1.3) * (p.alpha ?? 1);
          const img = p.color === 'lav' ? s.sparkleLav : p.color === 'pink' ? s.sparklePink : s.sparkleGold;
          g.save();
          g.translate(p.x, p.y);
          g.rotate(p.rot);
          g.drawImage(img, -size, -size, size * 2, size * 2);
          g.restore();
          break;
        }
        case 'heart': {
          const a = k < 0.15 ? k / 0.15 : k > 0.6 ? 1 - (k - 0.6) / 0.4 : 1;
          const size = p.size * (0.6 + 0.4 * Math.min(1, k * 5));
          g.globalAlpha = a;
          g.save();
          g.translate(p.x, p.y);
          g.rotate(Math.sin(p.life * 4 + p.seed) * 0.25);
          g.drawImage(s.heart, -size, -size, size * 2, size * 2);
          g.restore();
          break;
        }
        case 'z': {
          const a = k < 0.2 ? k / 0.2 : 1 - (k - 0.2) / 0.8;
          const size = p.size * (0.6 + k * 0.9);
          g.globalAlpha = a * 0.85;
          g.font = `600 ${size.toFixed(1)}px Fredoka, ui-rounded, system-ui, sans-serif`;
          g.fillStyle = '#d9ccff';
          g.shadowColor = 'rgba(185,167,255,0.9)';
          g.shadowBlur = 10;
          g.save();
          g.translate(p.x, p.y);
          g.rotate(-0.2 + Math.sin(p.life * 2) * 0.15);
          g.fillText(p.char || 'z', 0, 0);
          g.restore();
          g.shadowBlur = 0;
          break;
        }
        case 'puff': {
          const size = p.size * (0.5 + k * 1.2);
          g.globalAlpha = (1 - k) * (p.alpha ?? 0.5);
          g.drawImage(s.glowWhite, p.x - size, p.y - size, size * 2, size * 2);
          break;
        }
        case 'crumb': {
          g.globalAlpha = 1 - k;
          const size = p.size * (1 - k * 0.5);
          g.drawImage(s.glowGold, p.x - size, p.y - size, size * 2, size * 2);
          break;
        }
        case 'note': {
          const a = k < 0.15 ? k / 0.15 : 1 - (k - 0.15) / 0.85;
          g.globalAlpha = a;
          drawNote(g, p.x, p.y, p.size, p.color, Math.sin(p.life * 3 + p.seed) * 0.3);
          break;
        }
        case 'mark': {
          const pop = Math.min(1, k * 6);
          const sc = pop < 1 ? 0.4 + pop * 0.8 : 1.2 - Math.min(0.2, (k - 0.17) * 2);
          g.globalAlpha = k > 0.75 ? 1 - (k - 0.75) / 0.25 : 1;
          g.font = `600 ${(p.size * sc).toFixed(1)}px Fredoka, ui-rounded, system-ui, sans-serif`;
          g.textAlign = 'center';
          g.fillStyle = p.color || '#ffe39a';
          g.shadowColor = 'rgba(255,214,110,0.8)';
          g.shadowBlur = 12;
          g.fillText(p.char, p.x, p.y);
          g.shadowBlur = 0;
          g.textAlign = 'start';
          break;
        }
        case 'orbit': {
          const a = Math.min(1, k * 6, (1 - k) * 4);
          const front = Math.sin(p.angle) > 0;
          g.globalAlpha = a * (front ? 1 : 0.55);
          const size = p.size * (front ? 1 : 0.75);
          g.save();
          g.translate(p.x, p.y);
          g.rotate(p.life * 3);
          g.drawImage(s.sparkleGold, -size, -size, size * 2, size * 2);
          g.restore();
          break;
        }
        case 'ripple': {
          g.globalAlpha = (1 - k) * 0.5;
          g.strokeStyle = '#d9ccff';
          g.lineWidth = 1.5;
          g.beginPath();
          g.arc(p.x, p.y, 6 + k * p.size, 0, Math.PI * 2);
          g.stroke();
          break;
        }
      }
    }
    g.globalAlpha = 1;
  }
}

function defaults(type) {
  switch (type) {
    case 'sparkle':
      return { max: rand(0.55, 0.95), size: rand(7, 14), drag: 3, vr: rand(-3, 3), color: pick(['gold', 'gold', 'lav', 'pink']) };
    case 'trail':
      return { max: rand(0.3, 0.55), size: rand(4, 8), drag: 4, color: 'gold' };
    case 'heart':
      return { max: rand(1.3, 1.7), size: rand(10, 15), vy: rand(-70, -50), vx: rand(-20, 20), sway: 28 };
    case 'z':
      return { max: rand(2.4, 3), size: rand(12, 16), vx: rand(14, 24), vy: rand(-30, -22), sway: 16, char: pick(['z', 'z', 'Z']) };
    case 'puff':
      return { max: rand(0.45, 0.7), size: rand(10, 18), drag: 5 };
    case 'crumb':
      return { max: rand(0.5, 0.8), size: rand(2.5, 4.5), gravity: 260, drag: 1.5 };
    case 'note':
      return { max: rand(1.6, 2.1), size: rand(9, 12), vy: rand(-45, -32), vx: rand(-15, 25), sway: 30, color: pick(['#d9ccff', '#ffc2dc', '#ffe39a']) };
    case 'mark':
      return { max: 1, size: 26, ox: 0, oy: 0 };
    case 'orbit':
      return { max: 3, size: 7, angle: 0, rx: 40, ry: 12 };
    case 'ripple':
      return { max: 0.6, size: 34 };
    default:
      return {};
  }
}

function drawNote(g, x, y, size, color, rot) {
  g.save();
  g.translate(x, y);
  g.rotate(rot);
  g.fillStyle = color;
  g.strokeStyle = color;
  g.lineWidth = size * 0.16;
  g.shadowColor = color;
  g.shadowBlur = 8;
  g.beginPath();
  g.ellipse(0, 0, size * 0.42, size * 0.3, -0.4, 0, Math.PI * 2);
  g.fill();
  g.beginPath();
  g.moveTo(size * 0.36, -size * 0.1);
  g.lineTo(size * 0.36, -size * 1.2);
  g.quadraticCurveTo(size * 0.7, -size * 1.0, size * 0.85, -size * 0.6);
  g.stroke();
  g.restore();
  g.shadowBlur = 0;
}
