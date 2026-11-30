import { clamp, damp } from '../core/math.js';

/**
 * Ghostie's physical body: position, velocity and the springs that drive
 * squash/stretch and tilt. Three modes:
 *  - seek: a damped spring pulls toward a goal (smooth accel / decel)
 *  - drag: follows the pointer with a tiny lag
 *  - free: thrown — momentum, air drag, light gravity, bouncy walls
 */
export class Body {
  constructor(x = 0, y = 0) {
    this.x = x;
    this.y = y;
    this.vx = 0;
    this.vy = 0;
    this.mode = 'seek';
    this.gx = x;
    this.gy = y;
    this.k = 3;
    this.zeta = 0.9;
    this.maxSpeed = 500;
    this.freeT = 0;
    this.dragX = x;
    this.dragY = y;
    // visual springs
    this.sq = 0; // + = taller, - = squashed
    this.sqV = 0;
    this.tilt = 0;
    this.tiltV = 0;
    this.stretch = 0;
    this.stretchAngle = 0;
    this.svx = 0; // smoothed velocity
    this.svy = 0;
    this.onWall = null;
  }

  get speed() {
    return Math.hypot(this.vx, this.vy);
  }

  seek(gx, gy, k = 3, zeta = 0.9, maxSpeed = 500) {
    this.gx = gx;
    this.gy = gy;
    this.k = k;
    this.zeta = zeta;
    this.maxSpeed = maxSpeed;
  }

  kick(vx, vy) {
    this.vx += vx;
    this.vy += vy;
  }

  startDrag() {
    this.mode = 'drag';
    this.dragX = this.x;
    this.dragY = this.y;
  }

  dragTo(x, y) {
    this.dragX = x;
    this.dragY = y;
  }

  release(vx, vy) {
    this.mode = 'free';
    this.vx = vx;
    this.vy = vy;
    this.freeT = 0.25;
  }

  squish(amount) {
    this.sqV -= amount;
  }

  update(dt, bounds, motionK = 1) {
    const prevX = this.x;
    const prevY = this.y;

    if (this.mode === 'drag') {
      const b = bounds;
      const tx = clamp(this.dragX, b.left, b.right);
      const ty = clamp(this.dragY, b.top, b.bottom);
      this.x = damp(this.x, tx, 26, dt);
      this.y = damp(this.y, ty, 26, dt);
      this.vx = (this.x - prevX) / dt;
      this.vy = (this.y - prevY) / dt;
    } else if (this.mode === 'free') {
      this.vy += 420 * dt; // gentle, floaty gravity
      const drag = Math.exp(-0.9 * dt);
      this.vx *= drag;
      this.vy *= drag;
      this.x += this.vx * dt;
      this.y += this.vy * dt;
      this.freeT -= dt;
      this.collide(bounds, 0.62);
      if (this.freeT <= 0 && this.speed < 170) {
        this.mode = 'seek';
        this.gx = this.x;
        this.gy = this.y;
      }
    } else {
      const c = 2 * this.zeta * Math.sqrt(this.k);
      let ax = (this.gx - this.x) * this.k - this.vx * c;
      let ay = (this.gy - this.y) * this.k - this.vy * c;
      const a = Math.hypot(ax, ay);
      const maxA = 3200;
      if (a > maxA) {
        ax *= maxA / a;
        ay *= maxA / a;
      }
      this.vx += ax * dt;
      this.vy += ay * dt;
      const s = this.speed;
      if (s > this.maxSpeed) {
        // ease down to the speed cap instead of clipping hard
        const f = damp(s, this.maxSpeed, 6, dt) / s;
        this.vx *= f;
        this.vy *= f;
      }
      this.x += this.vx * dt;
      this.y += this.vy * dt;
      this.collide(bounds, 0.45);
    }

    // ---- visual springs ----
    this.svx = damp(this.svx, this.vx, 10, dt);
    this.svy = damp(this.svy, this.vy, 10, dt);

    const sqA = -230 * this.sq - 11 * this.sqV;
    this.sqV += sqA * dt;
    this.sq = clamp(this.sq + this.sqV * dt, -0.32, 0.32);

    const targetTilt = clamp(this.svx * 0.026, -24, 24) * motionK;
    const tA = (targetTilt - this.tilt) * 70 - this.tiltV * 9;
    this.tiltV += tA * dt;
    this.tilt += this.tiltV * dt;

    const sp = Math.hypot(this.svx, this.svy);
    const targetStretch = this.mode === 'seek' ? clamp((sp - 380) / 3200, 0, 0.14) : clamp((sp - 120) / 2400, 0, 0.3);
    this.stretch = damp(this.stretch, targetStretch * motionK, 12, dt);
    if (sp > 30) {
      const ang = Math.atan2(this.svy, this.svx) * (180 / Math.PI);
      // follow the direction smoothly, taking the short way round
      let d = ang - this.stretchAngle;
      while (d > 180) d -= 360;
      while (d < -180) d += 360;
      this.stretchAngle += d * Math.min(1, dt * 14);
    }
  }

  collide(b, restitution) {
    const hit = (side, impact) => {
      if (side === 'top' || side === 'bottom') this.sqV -= impact * 0.0024;
      else this.sqV += impact * 0.002;
      this.onWall?.(side, impact);
    };
    if (this.x < b.left) {
      this.x = b.left;
      if (this.vx < 0) {
        const imp = -this.vx;
        this.vx = imp * restitution;
        hit('left', imp);
      }
    } else if (this.x > b.right) {
      this.x = b.right;
      if (this.vx > 0) {
        const imp = this.vx;
        this.vx = -imp * restitution;
        hit('right', imp);
      }
    }
    if (this.y < b.top) {
      this.y = b.top;
      if (this.vy < 0) {
        const imp = -this.vy;
        this.vy = imp * restitution;
        hit('top', imp);
      }
    } else if (this.y > b.bottom) {
      this.y = b.bottom;
      if (this.vy > 0) {
        const imp = this.vy;
        this.vy = -imp * restitution;
        this.vx *= 0.85;
        hit('bottom', imp);
      }
    }
  }
}
