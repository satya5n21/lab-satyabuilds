import { damp } from '../core/math.js';

/**
 * Every facial / body parameter Ghostie has. Moods are just target values for
 * these; the current face continuously eases toward the target, so transitions
 * between any two moods are always smooth.
 */
export const BASE = {
  eyeOpen: 1, // 0 closed .. 1 open (lids)
  eyeScale: 1, // overall eye size
  eyeHappy: 0, // ^ ^ arcs
  eyeSqueeze: 0, // > < squeezed shut
  eyeSpiral: 0, // dizzy spirals
  shine: 1, // highlight size
  browAmt: 0,
  browAngle: 0, // >0 worried (inner up), <0 angry (inner down)
  browLift: 0,
  mouthW: 9,
  mouthCurve: 0.55, // >0 smile, <0 frown
  mouthOpen: 0.05,
  mouthRound: 0, // 'o' shape
  mouthWave: 0, // squiggle
  tongueOut: 0,
  blush: 0.25,
  blushLines: 0,
  puff: 0, // puffed cheeks
  anger: 0, // anger mark
  sweat: 0,
  armUp: 0,
  armWave: 0,
  armFront: 0, // hands covering face (shy)
  tremble: 0,
  bounce: 0,
  floatAmp: 1,
  floatSpeed: 1,
  glow: 0.55,
  size: 1,
  tilt: 0,
  lookDown: 0,
  hemSpeed: 1,
};

const P = (o) => ({ ...BASE, ...o });

export const PRESETS = {
  content: P({}),
  playful: P({
    eyeScale: 1.05,
    shine: 1.15,
    mouthCurve: 0.9,
    mouthOpen: 0.28,
    mouthW: 12,
    blush: 0.45,
    bounce: 0.3,
    armUp: 0.25,
    armWave: 0.35,
    glow: 0.7,
    floatSpeed: 1.2,
  }),
  happy: P({
    eyeHappy: 1,
    mouthCurve: 1,
    mouthOpen: 0.5,
    mouthW: 14,
    blush: 0.9,
    bounce: 0.65,
    armUp: 0.55,
    armWave: 0.6,
    glow: 0.85,
    floatSpeed: 1.3,
  }),
  curious: P({
    eyeScale: 1.2,
    shine: 1.3,
    browAmt: 0.7,
    browAngle: 0.25,
    browLift: 2,
    mouthW: 6,
    mouthCurve: 0,
    mouthOpen: 0.35,
    mouthRound: 1,
    tilt: 9,
    armUp: 0.15,
    glow: 0.6,
  }),
  shy: P({
    eyeOpen: 0.8,
    eyeScale: 0.95,
    browAmt: 0.55,
    browAngle: 0.8,
    blush: 1,
    blushLines: 1,
    mouthW: 6,
    mouthCurve: 0.45,
    mouthOpen: 0,
    armFront: 1,
    size: 0.93,
    tilt: -8,
    lookDown: 0.6,
    floatAmp: 0.7,
    glow: 0.65,
  }),
  scared: P({
    eyeScale: 1.3,
    shine: 0.55,
    browAmt: 1,
    browAngle: 1,
    browLift: 1,
    mouthW: 9,
    mouthCurve: -0.6,
    mouthOpen: 0.85,
    mouthRound: 0.7,
    sweat: 1,
    tremble: 1,
    armUp: 1,
    armWave: 0.4,
    blush: 0,
    glow: 0.4,
    size: 0.96,
  }),
  dizzy: P({
    eyeSpiral: 1,
    mouthW: 11,
    mouthWave: 1,
    mouthCurve: 0,
    mouthOpen: 0.15,
    blush: 0.3,
    armUp: 0.35,
    armWave: 0.8,
    floatSpeed: 0.8,
    glow: 0.5,
  }),
  sleepy: P({
    eyeOpen: 0.38,
    mouthW: 7,
    mouthCurve: 0.2,
    mouthOpen: 0.04,
    floatAmp: 0.7,
    floatSpeed: 0.6,
    glow: 0.4,
    blush: 0.2,
    hemSpeed: 0.5,
    tilt: 4,
  }),
  sleeping: P({
    eyeOpen: 0,
    mouthW: 5,
    mouthCurve: 0,
    mouthOpen: 0.25,
    mouthRound: 1,
    floatAmp: 0.5,
    floatSpeed: 0.4,
    glow: 0.32,
    blush: 0.35,
    hemSpeed: 0.35,
    tilt: 7,
  }),
  excited: P({
    eyeScale: 1.15,
    shine: 1.55,
    mouthW: 16,
    mouthCurve: 1,
    mouthOpen: 0.9,
    blush: 0.9,
    bounce: 1.35,
    armUp: 1,
    armWave: 1,
    glow: 1,
    floatSpeed: 1.6,
    size: 1.04,
  }),
  annoyed: P({
    eyeOpen: 0.62,
    browAmt: 1,
    browAngle: -1,
    mouthW: 7,
    mouthCurve: -0.5,
    mouthOpen: 0,
    puff: 1,
    anger: 1,
    blush: 0.75,
    tilt: -6,
    glow: 0.45,
  }),
  lonely: P({
    eyeOpen: 0.85,
    browAmt: 0.8,
    browAngle: 0.85,
    mouthW: 8,
    mouthCurve: -0.55,
    lookDown: 0.5,
    floatAmp: 0.6,
    floatSpeed: 0.7,
    glow: 0.3,
    blush: 0,
    size: 0.96,
    hemSpeed: 0.6,
  }),
  held: P({
    eyeScale: 1.15,
    mouthW: 9,
    mouthRound: 0.8,
    mouthOpen: 0.7,
    mouthCurve: 0.4,
    armUp: 1,
    armWave: 0.9,
    blush: 0.5,
    glow: 0.75,
  }),
  chasing: P({
    eyeScale: 1.15,
    shine: 1.4,
    mouthW: 11,
    mouthCurve: 0.8,
    mouthOpen: 0.45,
    armUp: 0.7,
    armWave: 0.6,
    blush: 0.5,
    glow: 0.8,
    floatSpeed: 1.4,
  }),
};

export const MOOD_LABELS = {
  content: 'Content',
  playful: 'Playful',
  happy: 'Happy',
  curious: 'Curious',
  shy: 'Shy',
  scared: 'Scared',
  dizzy: 'Dizzy',
  sleepy: 'Sleepy',
  sleeping: 'Asleep',
  excited: 'Excited',
  annoyed: 'Annoyed',
  lonely: 'Lonely',
  held: 'Wheee!',
  chasing: 'Hungry',
};

/** How quickly each parameter follows its target (higher = snappier). */
const RATES = {
  eyeOpen: 10,
  eyeScale: 10,
  eyeHappy: 12,
  eyeSqueeze: 16,
  eyeSpiral: 8,
  shine: 8,
  mouthW: 12,
  mouthCurve: 12,
  mouthOpen: 14,
  mouthRound: 12,
  mouthWave: 10,
  tongueOut: 12,
  armUp: 7,
  armFront: 7,
  tremble: 10,
  size: 7,
  tilt: 5,
  blush: 4,
};
const KEYS = Object.keys(BASE);

export class Expression {
  constructor() {
    this.cur = { ...BASE };
    this.out = { ...BASE };
  }
  blend(target, dt) {
    const c = this.cur;
    for (const k of KEYS) c[k] = damp(c[k], target[k], RATES[k] ?? 6, dt);
    Object.assign(this.out, c);
    return this.out;
  }
}
