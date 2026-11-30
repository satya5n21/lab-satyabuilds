import './styles.css';
import { clamp } from './core/math.js';
import { Prefs } from './core/prefs.js';
import { createMotion } from './core/motion.js';
import { Sound } from './audio/sound.js';
import { Background } from './scene/background.js';
import { Effects } from './scene/effects.js';
import { Food } from './scene/food.js';
import { Ghost } from './ghost/ghost.js';
import { Brain } from './ghost/brain.js';
import { PointerInput } from './input/pointer.js';
import { Hud } from './ui/hud.js';

const $ = (s) => document.querySelector(s);

const prefs = new Prefs();
const motion = createMotion(prefs);
const sound = new Sound();
sound.volume = prefs.get('volume');

const bgCanvas = $('#bg-canvas');
const fxCanvas = $('#fx-canvas');
const fxCtx = fxCanvas.getContext('2d');

const world = {
  prefs,
  motion,
  sound,
  bounds: { left: 0, right: 0, top: 0, bottom: 0 }, // physics limits (whole viewport)
  goalBounds: { left: 0, right: 0, top: 0, bottom: 0 }, // where Ghostie chooses to hang out
};
world.fx = new Effects(motion);
world.food = new Food(world.fx, motion);
world.bg = new Background(bgCanvas, motion);
world.ghost = new Ghost($('#ghost'), motion);
world.hud = new Hud(world);
world.brain = new Brain(world);
world.pointer = new PointerInput($('#stage'), world);
world.ghost.body.onWall = (side, impact) => world.brain.onWallHit(side, impact);

// Sound stays off until the user turns it on. If it was on last visit, it is
// re-enabled on the first gesture (browsers require one to start audio).
if (prefs.get('sound')) {
  const arm = () => {
    if (prefs.get('sound')) sound.setEnabled(true);
    window.removeEventListener('pointerdown', arm, true);
    window.removeEventListener('keydown', arm, true);
  };
  window.addEventListener('pointerdown', arm, true);
  window.addEventListener('keydown', arm, true);
}

let W = 0;
let H = 0;
let dpr = 1;

function layout() {
  W = innerWidth;
  H = innerHeight;
  dpr = Math.min(2, window.devicePixelRatio || 1);
  fxCanvas.width = Math.round(W * dpr);
  fxCanvas.height = Math.round(H * dpr);
  world.bg.resize(W, H, dpr);

  const S = clamp(Math.min(W, H) / 560, 0.7, 1.2);
  const g = world.ghost;
  g.setScale(S);

  const R = 48 * S;
  const hem = 66 * S;
  const top = $('.hud-top').getBoundingClientRect().bottom;
  const bottom = $('.hud-bottom').getBoundingClientRect().top;
  const b = world.bounds;
  b.left = R * 1.05;
  b.right = W - R * 1.05;
  b.top = R * 1.05;
  b.bottom = H - hem;
  const gb = world.goalBounds;
  gb.left = R * 1.4 + 8;
  gb.right = W - R * 1.4 - 8;
  gb.top = Math.min(top + R + 34 * S, H * 0.45);
  gb.bottom = Math.max(gb.top + 20, bottom - hem - 8);
  if (gb.right < gb.left) gb.left = gb.right = W / 2;

  const body = g.body;
  if (!layout.done) {
    body.x = W / 2;
    body.y = clamp(H * 0.46, gb.top, gb.bottom);
    body.gx = body.x;
    body.gy = body.y;
    layout.done = true;
  } else {
    body.x = clamp(body.x, b.left, b.right);
    body.y = clamp(body.y, b.top, b.bottom);
  }
}
layout();
let resizeRaf = 0;
window.addEventListener('resize', () => {
  cancelAnimationFrame(resizeRaf);
  resizeRaf = requestAnimationFrame(layout);
});

// ---------- keyboard ----------
const ghostEl = $('#ghost');
window.addEventListener('keydown', (e) => {
  if (e.ctrlKey || e.metaKey || e.altKey) return;
  const tag = e.target?.tagName;
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
  const onGhost = e.target === ghostEl;
  const brain = world.brain;
  const key = e.key.toLowerCase();
  if (onGhost && (e.key === 'Enter' || e.key === ' ')) {
    e.preventDefault();
    brain.onClick();
  } else if (key === 'p' && tag !== 'BUTTON') {
    for (let i = 0; i < 2; i++) brain.onPet(40 * world.ghost.S);
  } else if (key === 'f' && tag !== 'BUTTON') {
    world.hud.feed();
  } else if (onGhost && e.key.startsWith('Arrow')) {
    e.preventDefault();
    const d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
    brain.onKeyNudge(d[0], d[1]);
  }
});

// ---------- main loop ----------
let last = performance.now();
let time = 0;
function frame(now) {
  const dt = Math.min(0.05, Math.max(0.001, (now - last) / 1000));
  last = now;
  time += dt;

  world.pointer.update(dt);
  world.ghost.body.update(dt, world.bounds, motion.k);
  world.brain.update(dt); // decides goals + renders Ghostie
  world.food.update(dt, world.goalBounds);
  world.fx.update(dt);
  world.bg.render(dt);

  fxCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
  fxCtx.clearRect(0, 0, W, H);
  world.food.draw(fxCtx);
  world.fx.draw(fxCtx);

  world.hud.update(dt);
  requestAnimationFrame(frame);
}
requestAnimationFrame((t) => {
  last = t;
  frame(t);
});

document.addEventListener('visibilitychange', () => {
  last = performance.now();
  if (document.hidden) world.brain.persist();
});
window.addEventListener('pagehide', () => world.brain.persist());

// Say hello once everything has settled in.
setTimeout(() => world.hud.showIntro(), 700);

if (import.meta.env.DEV) window.__ghostie = world;
