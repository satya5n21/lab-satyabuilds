import { rand, pick } from '../core/math.js';

/** Minimum gap (ms) between repeats of the same sound, to keep things gentle. */
const GAPS = {
  pop: 70,
  giggle: 650,
  sparkle: 200,
  whoosh: 450,
  snore: 2500,
  yawn: 1500,
  eep: 600,
  coo: 700,
  grumble: 900,
  boing: 160,
  dizzy: 1500,
  chomp: 400,
  wake: 600,
  boo: 1000,
  raspberry: 1000,
  hic: 250,
  notice: 500,
  hum: 2200,
  sigh: 2000,
  shy: 1500,
  tick: 60,
};

/**
 * All sounds are synthesised with the Web Audio API — no downloads.
 * Disabled until the user explicitly turns sound on.
 */
export class Sound {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.enabled = false;
    this.volume = 0.7;
    this.last = Object.create(null);
    this.noiseBuf = null;
  }

  init() {
    if (this.ctx) return true;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return false;
    try {
      this.ctx = new AC();
    } catch {
      return false;
    }
    const c = this.ctx;
    this.master = c.createGain();
    this.master.gain.value = this.volume * 0.55;
    const comp = c.createDynamicsCompressor();
    comp.threshold.value = -20;
    comp.knee.value = 18;
    comp.ratio.value = 4;
    this.master.connect(comp).connect(c.destination);
    const len = Math.floor(c.sampleRate * 1.5);
    this.noiseBuf = c.createBuffer(1, len, c.sampleRate);
    const data = this.noiseBuf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    return true;
  }

  setEnabled(on) {
    this.enabled = on;
    if (on) {
      if (this.init()) this.ctx.resume?.();
    } else if (this.ctx) {
      this.ctx.suspend?.();
    }
  }

  setVolume(v) {
    this.volume = v;
    if (this.master) this.master.gain.setTargetAtTime(v * 0.55, this.ctx.currentTime, 0.05);
  }

  play(name, opts = {}) {
    if (!this.enabled || !this.ctx || this.volume <= 0) return;
    if (this.ctx.state === 'suspended') this.ctx.resume?.();
    const now = performance.now();
    const gap = GAPS[name] ?? 120;
    if (this.last[name] && now - this.last[name] < gap) return;
    this.last[name] = now;
    const fn = this[`_${name}`];
    if (fn) {
      try {
        fn.call(this, opts);
      } catch {
        /* never let audio break the experience */
      }
    }
  }

  // ---------- building blocks ----------

  /** Oscillator voice. `path` is [[seconds, freq], ...] for multi-point glides. */
  _osc({ type = 'sine', f0, f1, path, t0 = 0, dur, gain = 0.2, attack = 0.01, vibrato = 0, vibratoRate = 6, filter }) {
    const c = this.ctx;
    const t = c.currentTime + t0;
    const o = c.createOscillator();
    o.type = type;
    o.frequency.setValueAtTime(f0, t);
    if (path) {
      for (const [dt, f] of path) o.frequency.linearRampToValueAtTime(f, t + dt);
    } else if (f1) {
      o.frequency.exponentialRampToValueAtTime(f1, t + dur);
    }
    const g = c.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(gain, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    let node = o;
    if (vibrato) {
      const lfo = c.createOscillator();
      lfo.frequency.value = vibratoRate;
      const lg = c.createGain();
      lg.gain.value = vibrato;
      lfo.connect(lg).connect(o.frequency);
      lfo.start(t);
      lfo.stop(t + dur + 0.05);
    }
    if (filter) {
      const f = c.createBiquadFilter();
      f.type = filter.type;
      f.frequency.value = filter.freq;
      f.Q.value = filter.Q ?? 0.8;
      node.connect(f);
      node = f;
    }
    node.connect(g).connect(this.master);
    o.start(t);
    o.stop(t + dur + 0.05);
  }

  _noise({ t0 = 0, dur, gain = 0.1, type = 'bandpass', f0 = 800, f1, Q = 1, attack = 0.02 }) {
    const c = this.ctx;
    const t = c.currentTime + t0;
    const src = c.createBufferSource();
    src.buffer = this.noiseBuf;
    src.loop = true;
    const f = c.createBiquadFilter();
    f.type = type;
    f.Q.value = Q;
    f.frequency.setValueAtTime(f0, t);
    if (f1) f.frequency.exponentialRampToValueAtTime(f1, t + dur);
    const g = c.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(gain, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(f).connect(g).connect(this.master);
    src.start(t, Math.random());
    src.stop(t + dur + 0.05);
  }

  // ---------- sound palette ----------

  _pop() {
    const f = rand(560, 700);
    this._osc({ f0: f, f1: f * 0.3, dur: 0.11, gain: 0.32, attack: 0.004 });
    this._noise({ dur: 0.03, gain: 0.04, type: 'highpass', f0: 3000, attack: 0.002 });
  }

  _giggle() {
    const base = rand(820, 980);
    const notes = pick([
      [1, 1.19, 1.06, 1.33],
      [1.1, 1, 1.22, 1.12],
      [1, 1.12, 1.26],
    ]);
    notes.forEach((n, i) =>
      this._osc({
        type: 'triangle',
        f0: base * n,
        f1: base * n * 1.12,
        t0: i * 0.078,
        dur: 0.075,
        gain: 0.11,
        attack: 0.006,
        vibrato: 22,
        vibratoRate: 32,
      }),
    );
  }

  _sparkle() {
    const scale = [1568, 1760, 2093, 2349, 2637, 3136];
    for (let i = 0; i < 5; i++) {
      const f = pick(scale);
      this._osc({ f0: f, f1: f * 1.01, t0: i * 0.05, dur: 0.38, gain: 0.06, attack: 0.004 });
      this._osc({ f0: f * 2, f1: f * 2.02, t0: i * 0.05, dur: 0.2, gain: 0.015, attack: 0.004 });
    }
  }

  _whoosh({ intensity = 1 } = {}) {
    this._noise({ dur: 0.38, gain: 0.16 * Math.min(1.2, intensity), type: 'bandpass', f0: 320, f1: 1700, Q: 0.8, attack: 0.08 });
  }

  _snore() {
    this._noise({ dur: 1.4, gain: 0.07, type: 'lowpass', f0: 380, f1: 180, Q: 2, attack: 0.6 });
    this._osc({ f0: 78, f1: 62, dur: 1.4, gain: 0.04, attack: 0.6, type: 'triangle' });
    this._noise({ t0: 1.6, dur: 0.9, gain: 0.025, type: 'bandpass', f0: 1300, f1: 900, Q: 3, attack: 0.25 });
  }

  _yawn() {
    this._osc({
      type: 'sawtooth',
      f0: 360,
      path: [
        [0.3, 520],
        [1.1, 230],
      ],
      dur: 1.15,
      gain: 0.045,
      attack: 0.15,
      vibrato: 6,
      vibratoRate: 5,
      filter: { type: 'lowpass', freq: 1100 },
    });
  }

  _eep() {
    this._osc({ type: 'triangle', f0: 700, f1: 1500, dur: 0.16, gain: 0.13, attack: 0.005 });
    this._osc({ type: 'triangle', f0: 900, f1: 1750, t0: 0.12, dur: 0.12, gain: 0.1, attack: 0.005 });
  }

  _coo() {
    const k = rand(0.92, 1.1);
    this._osc({
      f0: 470 * k,
      path: [
        [0.15, 690 * k],
        [0.42, 560 * k],
      ],
      dur: 0.45,
      gain: 0.09,
      attack: 0.05,
      vibrato: 8,
      vibratoRate: 7,
    });
  }

  _shy() {
    this._osc({ f0: 620, path: [[0.12, 820], [0.32, 700]], dur: 0.34, gain: 0.06, attack: 0.04, vibrato: 10, vibratoRate: 9 });
  }

  _grumble() {
    this._osc({
      type: 'sawtooth',
      f0: 150,
      f1: 115,
      dur: 0.45,
      gain: 0.07,
      attack: 0.03,
      vibrato: 12,
      vibratoRate: 16,
      filter: { type: 'lowpass', freq: 620 },
    });
  }

  _boing({ intensity = 1 } = {}) {
    const k = Math.min(1, intensity);
    this._osc({ f0: 240 + 120 * k, f1: 90, dur: 0.24, gain: 0.05 + 0.18 * k, attack: 0.004, vibrato: 18, vibratoRate: 22 });
  }

  _dizzy() {
    this._osc({ f0: 900, path: [[0.9, 380]], dur: 0.95, gain: 0.06, attack: 0.05, vibrato: 60, vibratoRate: 9 });
  }

  _chomp() {
    for (let i = 0; i < 3; i++) {
      this._noise({ t0: i * 0.16, dur: 0.06, gain: 0.1, type: 'lowpass', f0: 900, attack: 0.004 });
      this._osc({ f0: 270, f1: 170, t0: i * 0.16, dur: 0.07, gain: 0.08, attack: 0.004 });
    }
  }

  _wake() {
    this._osc({ type: 'triangle', f0: 420, f1: 920, dur: 0.24, gain: 0.09, attack: 0.01 });
  }

  _boo() {
    this._osc({
      type: 'sawtooth',
      f0: 210,
      path: [[0.6, 150]],
      dur: 0.65,
      gain: 0.08,
      attack: 0.04,
      vibrato: 14,
      vibratoRate: 6,
      filter: { type: 'lowpass', freq: 760 },
    });
  }

  _raspberry() {
    this._osc({
      type: 'sawtooth',
      f0: 95,
      f1: 80,
      dur: 0.55,
      gain: 0.06,
      attack: 0.03,
      vibrato: 30,
      vibratoRate: 38,
      filter: { type: 'lowpass', freq: 900 },
    });
    this._noise({ dur: 0.5, gain: 0.04, type: 'bandpass', f0: 420, Q: 2, attack: 0.03 });
  }

  _hic() {
    this._osc({ type: 'triangle', f0: 520, f1: 980, dur: 0.08, gain: 0.1, attack: 0.004 });
  }

  _notice() {
    this._osc({ f0: 1200, f1: 1800, dur: 0.1, gain: 0.06, attack: 0.005 });
    this._osc({ f0: 1800, f1: 1820, t0: 0.1, dur: 0.12, gain: 0.05, attack: 0.005 });
  }

  _hum() {
    const melody = pick([
      [523, 587, 659, 784, 659],
      [659, 587, 523, 587, 659],
      [587, 659, 784, 880, 784],
    ]);
    melody.forEach((f, i) =>
      this._osc({ f0: f, f1: f * 1.005, t0: i * 0.22, dur: 0.28, gain: 0.045, attack: 0.04, vibrato: 4, vibratoRate: 6 }),
    );
  }

  _sigh() {
    this._noise({ dur: 0.9, gain: 0.045, type: 'lowpass', f0: 750, f1: 260, Q: 1, attack: 0.3 });
  }

  _tick() {
    this._osc({ f0: 900, f1: 620, dur: 0.05, gain: 0.04, attack: 0.003 });
  }
}
