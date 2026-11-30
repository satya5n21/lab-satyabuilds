import { clamp, smoothstep } from '../core/math.js';

const INK = '#2b2150';
const R = 48; // head radius in SVG units
const H = 56; // hem baseline
export const GHOST_BOX = { w: 220, h: 236, ox: 110, oy: 108 };

const f = (n) => Math.round(n * 100) / 100;

function spiralPath(turns = 2.4, maxR = 7.5, steps = 46) {
  let d = '';
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const a = t * turns * Math.PI * 2;
    const r = t * maxR;
    d += `${i ? 'L' : 'M'}${f(Math.cos(a) * r)} ${f(Math.sin(a) * r)}`;
  }
  return d;
}

/** Closed Catmull-Rom spline through points → smooth cubic bezier path. */
function smoothClosed(pts) {
  const n = pts.length;
  let d = `M${f(pts[0][0])} ${f(pts[0][1])}`;
  for (let i = 0; i < n; i++) {
    const p0 = pts[(i - 1 + n) % n];
    const p1 = pts[i];
    const p2 = pts[(i + 1) % n];
    const p3 = pts[(i + 2) % n];
    const c1x = p1[0] + (p2[0] - p0[0]) / 6;
    const c1y = p1[1] + (p2[1] - p0[1]) / 6;
    const c2x = p2[0] - (p3[0] - p1[0]) / 6;
    const c2y = p2[1] - (p3[1] - p1[1]) / 6;
    d += `C${f(c1x)} ${f(c1y)} ${f(c2x)} ${f(c2y)} ${f(p2[0])} ${f(p2[1])}`;
  }
  return d + 'Z';
}

function bodyPath({ puff, sway, hemPhase, hemAmp, hemDrop, breathe }) {
  const pts = [];
  const r = R * (1 + breathe);
  // head dome, left → over the top → right
  const N = 14;
  for (let i = 0; i < N; i++) {
    const a = Math.PI + (i / N) * Math.PI;
    const side = Math.abs(Math.cos(a));
    const rr = r * (1 + puff * 0.1 * side * side);
    pts.push([Math.cos(a) * rr, Math.sin(a) * rr * (1 - puff * 0.03)]);
  }
  const flare = R * 0.09;
  const sideX = (y) => r + (y / H) * flare + puff * R * 0.11 * Math.max(0, 1 - y / 26);
  const swayAt = (y) => sway * Math.pow(Math.max(0, y) / H, 2);
  const sideYs = [0, 16, 32, 46];
  for (const y of sideYs) pts.push([sideX(y) + swayAt(y), y]);
  // wavy hem, right → left
  const M = 20;
  const xr = sideX(H) + sway;
  const xl = -sideX(H) + sway;
  const base = H + hemDrop;
  for (let i = 0; i <= M; i++) {
    const u = i / M;
    const x = xr + (xl - xr) * u;
    const edge = Math.sin(u * Math.PI);
    const wave = Math.cos(u * Math.PI * 2 * 2.5 + hemPhase) * hemAmp * (0.55 + 0.45 * edge);
    pts.push([x, base + wave + edge * 2.5]);
  }
  for (let i = sideYs.length - 1; i >= 0; i--) {
    const y = sideYs[i];
    pts.push([-sideX(y) + swayAt(y), y]);
  }
  return smoothClosed(pts);
}

function svgMarkup() {
  const eye = (side) => `
    <g data-eye="${side}">
      <g data-move>
        <clipPath id="g-clip-${side}"><rect data-clip x="-14" y="-14" width="28" height="28" /></clipPath>
        <g data-ball clip-path="url(#g-clip-${side})">
          <ellipse data-iris cx="0" cy="0" rx="7" ry="9.5" fill="${INK}" />
          <circle data-hl1 cx="2" cy="-3.2" r="2.8" fill="#fff" />
          <circle data-hl2 cx="-2.2" cy="3" r="1.3" fill="#fff" opacity="0.9" />
        </g>
        <path data-lid fill="none" stroke="${INK}" stroke-width="2.6" stroke-linecap="round" />
      </g>
      <path data-happy d="M-7 2.5Q0 -6.5 7 2.5" fill="none" stroke="${INK}" stroke-width="3" stroke-linecap="round" />
      <path data-squeeze fill="none" stroke="${INK}" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round" />
      <g data-spiral><path d="${spiralPath()}" fill="none" stroke="${INK}" stroke-width="2.1" stroke-linecap="round" /></g>
      <path data-brow fill="none" stroke="${INK}" stroke-width="2.4" stroke-linecap="round" />
    </g>`;
  return `
  <svg viewBox="${-GHOST_BOX.ox} ${-GHOST_BOX.oy} ${GHOST_BOX.w} ${GHOST_BOX.h}" aria-hidden="true" focusable="false">
    <defs>
      <radialGradient id="g-glow" cx="0.5" cy="0.5" r="0.5">
        <stop offset="0" stop-color="#d9ccff" stop-opacity="0.55" />
        <stop offset="0.45" stop-color="#a48cff" stop-opacity="0.2" />
        <stop offset="1" stop-color="#7d64ff" stop-opacity="0" />
      </radialGradient>
      <radialGradient id="g-shadow" cx="0.5" cy="0.5" r="0.5">
        <stop offset="0" stop-color="#050318" stop-opacity="0.55" />
        <stop offset="1" stop-color="#050318" stop-opacity="0" />
      </radialGradient>
      <linearGradient id="g-body" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stop-color="#ffffff" />
        <stop offset="0.55" stop-color="#f6f2ff" />
        <stop offset="1" stop-color="#d8cdfd" stop-opacity="0.92" />
      </linearGradient>
      <radialGradient id="g-shade" cx="0.36" cy="0.26" r="0.82">
        <stop offset="0" stop-color="#ffffff" stop-opacity="0" />
        <stop offset="0.62" stop-color="#d6caff" stop-opacity="0" />
        <stop offset="1" stop-color="#9c86f5" stop-opacity="0.42" />
      </radialGradient>
      <radialGradient id="g-blush" cx="0.5" cy="0.5" r="0.5">
        <stop offset="0" stop-color="#ff86b6" stop-opacity="0.95" />
        <stop offset="0.6" stop-color="#ff9cc7" stop-opacity="0.5" />
        <stop offset="1" stop-color="#ff9cc7" stop-opacity="0" />
      </radialGradient>
      <clipPath id="g-mouth-clip"><path data-mouth-clip /></clipPath>
    </defs>
    <ellipse data-shadow cx="0" cy="104" rx="46" ry="8" fill="url(#g-shadow)" />
    <circle data-glow cx="0" cy="8" r="104" fill="url(#g-glow)" />
    <g data-rig>
      <g data-arms-back>
        <g data-arm="l"><ellipse cx="9" cy="0" rx="12" ry="6.8" fill="#efe9ff" /></g>
        <g data-arm="r"><ellipse cx="9" cy="0" rx="12" ry="6.8" fill="#efe9ff" /></g>
      </g>
      <path data-body fill="url(#g-body)" />
      <path data-shade fill="url(#g-shade)" />
      <ellipse cx="-18" cy="-30" rx="11" ry="6" transform="rotate(-28 -18 -30)" fill="#fff" opacity="0.85" />
      <g data-face>
        <g data-blush>
          <ellipse data-cheek="l" cx="-27" cy="9" rx="8" ry="4.6" fill="url(#g-blush)" />
          <ellipse data-cheek="r" cx="27" cy="9" rx="8" ry="4.6" fill="url(#g-blush)" />
          <path data-blush-lines d="M-31 7l-2 3.6M-27 7l-2 3.6M-23 7l-2 3.6M23 7l2 3.6M27 7l2 3.6M31 7l2 3.6"
            stroke="#ff6fa6" stroke-width="1.3" stroke-linecap="round" fill="none" />
        </g>
        <g transform="translate(-16 -6)">${eye('l')}</g>
        <g transform="translate(16 -6)">${eye('r')}</g>
        <g data-mouth-wrap transform="translate(0 15)">
          <ellipse data-tongue-out cx="1.5" cy="4" rx="4" ry="4.5" fill="#ff8ab8" stroke="${INK}" stroke-width="1.6" />
          <path data-mouth fill="#3b2462" stroke="${INK}" stroke-width="2.4" stroke-linejoin="round" stroke-linecap="round" />
          <ellipse data-tongue cx="0" cy="4" rx="3.5" ry="3" fill="#ff7fae" clip-path="url(#g-mouth-clip)" />
          <path data-mouth-wave fill="none" stroke="${INK}" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" />
        </g>
        <path data-sweat d="M0 -6C3 -1 4 2 4 3.5A4 4 0 1 1 -4 3.5C-4 2 -3 -1 0 -6Z" fill="#b5e0ff" stroke="#7fb4ea" stroke-width="1" />
        <path data-anger d="M-6 -2Q-2 -2 -2 -6M2 -6Q2 -2 6 -2M6 2Q2 2 2 6M-2 6Q-2 2 -6 2"
          fill="none" stroke="#ff5f8a" stroke-width="2.3" stroke-linecap="round" />
      </g>
      <g data-hands>
        <ellipse data-hand="l" cx="-21" cy="17" rx="8.5" ry="6.8" fill="#fbf9ff" stroke="#c7b9ff" stroke-width="1.2" />
        <ellipse data-hand="r" cx="21" cy="17" rx="8.5" ry="6.8" fill="#fbf9ff" stroke="#c7b9ff" stroke-width="1.2" />
      </g>
    </g>
  </svg>`;
}

/** Renders Ghostie as an SVG. Purely a function of (expression, pose). */
export class GhostView {
  constructor(root) {
    this.root = root;
    root.innerHTML = svgMarkup();
    const $ = (sel) => root.querySelector(sel);
    this.svg = $('svg');
    this.el = {
      shadow: $('[data-shadow]'),
      glow: $('[data-glow]'),
      rig: $('[data-rig]'),
      body: $('[data-body]'),
      shade: $('[data-shade]'),
      face: $('[data-face]'),
      cheekL: $('[data-cheek="l"]'),
      cheekR: $('[data-cheek="r"]'),
      blushLines: $('[data-blush-lines]'),
      mouth: $('[data-mouth]'),
      mouthClip: $('[data-mouth-clip]'),
      mouthWave: $('[data-mouth-wave]'),
      tongue: $('[data-tongue]'),
      tongueOut: $('[data-tongue-out]'),
      sweat: $('[data-sweat]'),
      anger: $('[data-anger]'),
      armsBack: $('[data-arms-back]'),
      armL: $('[data-arm="l"]'),
      armR: $('[data-arm="r"]'),
      hands: $('[data-hands]'),
      handL: $('[data-hand="l"]'),
      handR: $('[data-hand="r"]'),
    };
    this.eyes = ['l', 'r'].map((side) => {
      const g = root.querySelector(`[data-eye="${side}"]`);
      const q = (s) => g.querySelector(s);
      return {
        s: side === 'l' ? -1 : 1,
        move: q('[data-move]'),
        clip: q('[data-clip]'),
        ball: q('[data-ball]'),
        iris: q('[data-iris]'),
        hl1: q('[data-hl1]'),
        hl2: q('[data-hl2]'),
        lid: q('[data-lid]'),
        happy: q('[data-happy]'),
        squeeze: q('[data-squeeze]'),
        spiral: q('[data-spiral]'),
        brow: q('[data-brow]'),
      };
    });
    this.scale = 1;
  }

  setScale(S) {
    this.scale = S;
    this.svg.setAttribute('width', f(GHOST_BOX.w * S));
    this.svg.setAttribute('height', f(GHOST_BOX.h * S));
  }

  render(e, p, t) {
    const S = this.scale;
    const el = this.el;
    this.root.style.transform = `translate3d(${f(p.x - GHOST_BOX.ox * S)}px, ${f(p.y - GHOST_BOX.oy * S)}px, 0)`;

    // glow + shadow
    el.glow.setAttribute('opacity', f(clamp(e.glow, 0, 1.4) * (0.88 + 0.12 * Math.sin(t * 2.1))));
    el.glow.setAttribute('transform', `translate(0 ${f(p.bob)}) scale(${f(0.92 + e.glow * 0.12)})`);
    const sh = clamp(1 - p.bob / 50, 0.6, 1.25);
    el.shadow.setAttribute('transform', `scale(${f(sh * e.size)} ${f(sh)})`);
    el.shadow.setAttribute('opacity', f(0.75 * sh - 0.1));

    // rig transform: bob, tilt, stretch along velocity, squash
    const st = p.stretch;
    const a = p.stretchAngle;
    el.rig.setAttribute(
      'transform',
      `translate(${f(p.tremX + p.swayX)} ${f(p.bob + p.tremY)}) rotate(${f(p.tilt)} 0 20)` +
        (st > 0.002 ? ` rotate(${f(a)}) scale(${f(1 + st)} ${f(1 - st * 0.55)}) rotate(${f(-a)})` : '') +
        ` scale(${f(p.sx * e.size)} ${f(p.sy * e.size)})`,
    );

    // body
    const d = bodyPath(p);
    el.body.setAttribute('d', d);
    el.shade.setAttribute('d', d);

    // arms
    const armUp = clamp(e.armUp, 0, 1);
    const wave = Math.sin(t * 9) * 22 * e.armWave;
    const baseA = 38 - armUp * 86;
    const back = 1 - clamp(e.armFront, 0, 1);
    el.armsBack.setAttribute('opacity', f(back));
    el.armL.setAttribute('transform', `translate(${f(-R + 7 - e.puff * 3)} 16) scale(-1 1) rotate(${f(baseA + wave)})`);
    el.armR.setAttribute('transform', `translate(${f(R - 7 + e.puff * 3)} 16) rotate(${f(baseA - wave)})`);
    const front = clamp(e.armFront, 0, 1);
    el.hands.setAttribute('opacity', f(front));
    if (front > 0.01) {
      const hy = (1 - front) * 18;
      const wig = Math.sin(t * 3) * 1.2;
      el.handL.setAttribute('transform', `translate(${f(-10 * (1 - front))} ${f(hy + wig)}) rotate(-22 -21 17)`);
      el.handR.setAttribute('transform', `translate(${f(10 * (1 - front))} ${f(hy - wig)}) rotate(22 21 17)`);
    }

    // face shifts toward the look direction → a little head turn
    el.face.setAttribute('transform', `translate(${f(p.lookX * 5)} ${f(p.lookY * 3.5 + e.lookDown * 3)})`);

    // eyes
    for (const eye of this.eyes) this.renderEye(eye, e, p, t);

    // cheeks
    const blush = clamp(e.blush, 0, 1.2);
    const cheekRx = 8 + e.puff * 3.5;
    const cheekRy = 4.6 + e.puff * 2;
    for (const c of [el.cheekL, el.cheekR]) {
      c.setAttribute('rx', f(cheekRx));
      c.setAttribute('ry', f(cheekRy));
      c.setAttribute('opacity', f(blush));
    }
    el.blushLines.setAttribute('opacity', f(clamp(e.blushLines, 0, 1) * blush));

    this.renderMouth(e, t);

    // extras
    const sweat = clamp(e.sweat, 0, 1);
    el.sweat.setAttribute('opacity', f(sweat));
    if (sweat > 0.01) el.sweat.setAttribute('transform', `translate(-37 ${f(-24 + ((t * 14) % 9))})`);
    const anger = clamp(e.anger, 0, 1);
    el.anger.setAttribute('opacity', f(anger));
    if (anger > 0.01) el.anger.setAttribute('transform', `translate(31 -35) scale(${f(0.9 + 0.15 * Math.sin(t * 10))})`);
  }

  renderEye(eye, e, p, t) {
    const s = eye.s;
    const sc = e.eyeScale;
    const rx = 7 * sc;
    const ry = 9.5 * sc;
    const open = clamp(e.eyeOpen * p.blink, 0, 1);
    const happy = clamp(e.eyeHappy, 0, 1);
    const squeeze = clamp(e.eyeSqueeze, 0, 1);
    const spiral = clamp(e.eyeSpiral, 0, 1);
    const ballVis = (1 - happy) * (1 - squeeze) * (1 - spiral);

    eye.move.setAttribute('transform', `translate(${f(p.lookX * 3.4)} ${f(p.lookY * 2.8)})`);
    eye.ball.setAttribute('opacity', f(ballVis));
    eye.iris.setAttribute('rx', f(rx));
    eye.iris.setAttribute('ry', f(ry));
    // lids: top comes down, bottom comes up, meeting a little below centre
    const closed = 1 - open;
    const meet = ry * 0.25;
    const top = -ry - 1 + (meet + ry + 1) * closed;
    const bottom = ry + 1 - (ry + 1 - meet) * closed;
    eye.clip.setAttribute('y', f(top));
    eye.clip.setAttribute('height', f(Math.max(0.01, bottom - top)));
    const shine = clamp(e.shine, 0.3, 1.8);
    eye.hl1.setAttribute('cx', f(2 * sc - p.lookX * 0.9));
    eye.hl1.setAttribute('cy', f(-3.2 * sc - p.lookY * 0.7));
    eye.hl1.setAttribute('r', f(2.8 * sc * shine));
    eye.hl2.setAttribute('cx', f(-2.2 * sc));
    eye.hl2.setAttribute('cy', f(3 * sc));
    eye.hl2.setAttribute('r', f(1.3 * sc * shine));

    const lidVis = smoothstep(0.97, 0.75, open) * ballVis;
    eye.lid.setAttribute('opacity', f(lidVis));
    if (lidVis > 0.01) {
      const sag = 4.2 * smoothstep(0.35, 0, open);
      const w = rx + 1;
      eye.lid.setAttribute('d', `M${f(-w)} ${f(top)}Q0 ${f(top + sag * 2)} ${f(w)} ${f(top)}`);
    }

    eye.happy.setAttribute('opacity', f(happy * (1 - squeeze) * (1 - spiral)));
    eye.happy.setAttribute('transform', `scale(${f(sc)})`);
    const sqV = squeeze * (1 - spiral);
    eye.squeeze.setAttribute('opacity', f(sqV));
    if (sqV > 0.01) eye.squeeze.setAttribute('d', `M${s * 6} -5L${-s * 5} 0L${s * 6} 5`);
    eye.spiral.setAttribute('opacity', f(spiral));
    if (spiral > 0.01) eye.spiral.setAttribute('transform', `rotate(${f((t * 400 * s) % 360)}) scale(${f(sc)})`);

    const brow = clamp(e.browAmt, 0, 1);
    eye.brow.setAttribute('opacity', f(brow));
    if (brow > 0.01) {
      const by = -15 * sc - e.browLift;
      const ang = e.browAngle;
      const innerY = by - ang * 3.5;
      const outerY = by + ang * 1.8;
      eye.brow.setAttribute('d', `M${f(-s * 6)} ${f(innerY)}Q${f(s * 1)} ${f(by - 2.4)} ${f(s * 7)} ${f(outerY)}`);
    }
  }

  renderMouth(e, t) {
    const el = this.el;
    const w = Math.max(3, e.mouthW);
    const hw = w / 2;
    const c = e.mouthCurve * 7;
    const o = clamp(e.mouthOpen, 0, 1.2);
    const r = clamp(e.mouthRound, 0, 1);
    const up = c - o * (3 + 7 * r);
    const low = c + o * (9 + 2 * r);
    const d = `M${f(-hw)} 0Q0 ${f(up)} ${f(hw)} 0Q0 ${f(low)} ${f(-hw)} 0Z`;
    const wave = clamp(e.mouthWave, 0, 1);
    el.mouth.setAttribute('d', d);
    el.mouth.setAttribute('opacity', f(1 - wave));
    el.mouthClip.setAttribute('d', d);
    const tongueVis = smoothstep(0.25, 0.6, o) * (1 - r * 0.75) * (1 - wave);
    el.tongue.setAttribute('opacity', f(tongueVis));
    if (tongueVis > 0.01) {
      el.tongue.setAttribute('cy', f(low * 0.5 + 0.5));
      el.tongue.setAttribute('rx', f(hw * 0.55));
    }
    el.mouthWave.setAttribute('opacity', f(wave));
    if (wave > 0.01) {
      let wd = '';
      const n = 8;
      for (let i = 0; i <= n; i++) {
        const u = i / n;
        const x = -hw + u * w;
        const y = Math.sin(u * Math.PI * 3 + t * 6) * 1.9;
        wd += `${i ? 'L' : 'M'}${f(x)} ${f(y)}`;
      }
      el.mouthWave.setAttribute('d', wd);
    }
    const tongueOut = clamp(e.tongueOut, 0, 1);
    el.tongueOut.setAttribute('opacity', f(tongueOut));
    if (tongueOut > 0.01) el.tongueOut.setAttribute('transform', `translate(0 ${f(-2 + tongueOut * 2)}) scale(1 ${f(0.4 + tongueOut * 0.6)})`);
  }
}
