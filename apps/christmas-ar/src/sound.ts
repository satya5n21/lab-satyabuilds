/** Every sound is synthesised, so there is nothing to download. Tunes are traditional and out of copyright. */
const hz = (midi: number) => 440 * 2 ** ((midi - 69) / 12);

// [midi note (0 = rest), beats]
const JINGLE: [number, number][] = [
  [76, 1], [76, 1], [76, 2], [76, 1], [76, 1], [76, 2], [76, 1], [79, 1], [72, 1.5], [74, 0.5], [76, 4],
  [77, 1], [77, 1], [77, 1.5], [77, 0.5], [77, 1], [76, 1], [76, 1], [76, 0.5], [76, 0.5], [76, 1], [74, 1], [74, 1], [76, 1], [74, 2], [79, 2],
  [76, 1], [76, 1], [76, 2], [76, 1], [76, 1], [76, 2], [76, 1], [79, 1], [72, 1.5], [74, 0.5], [76, 4],
  [77, 1], [77, 1], [77, 1.5], [77, 0.5], [77, 1], [76, 1], [76, 1], [76, 0.5], [76, 0.5], [79, 1], [79, 1], [77, 1], [74, 1], [72, 4],
];
const DECK_A: [number, number][] = [[79, 1.5], [77, 0.5], [76, 1], [74, 1], [72, 1], [74, 1], [76, 1], [72, 1], [74, 0.5], [76, 0.5], [77, 0.5], [74, 0.5], [76, 1.5], [74, 0.5], [72, 1], [71, 1], [72, 2]];
const DECK_B: [number, number][] = [[74, 1.5], [76, 0.5], [77, 1], [74, 1], [76, 1.5], [77, 0.5], [79, 1], [74, 1], [76, 0.5], [78, 0.5], [79, 1], [81, 0.5], [83, 0.5], [84, 1], [83, 1], [81, 1], [79, 2]];
const SONG = [...JINGLE, [0, 2], ...DECK_A, ...DECK_A, ...DECK_B, ...DECK_A, [0, 2]] as [number, number][];

class Sound {
  private ctx: AudioContext | null = null;
  private out!: GainNode;
  private musicOut!: GainNode;
  private noise!: AudioBuffer;
  private timer = 0;
  private next = 0;
  private i = 0;

  /** Must be called from a tap; browsers keep audio off until then. */
  unlock() {
    if (!this.ctx) {
      try { this.ctx = new AudioContext(); } catch { return; }
      const c = this.ctx;
      const limit = c.createDynamicsCompressor();
      limit.connect(c.destination);
      this.out = c.createGain();
      this.out.gain.value = 0.5;
      this.out.connect(limit);
      this.musicOut = c.createGain();
      this.musicOut.gain.value = 0.32;
      this.musicOut.connect(limit);
      this.noise = c.createBuffer(1, c.sampleRate, c.sampleRate);
      const d = this.noise.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    }
    void this.ctx.resume();
  }

  private tone(f: number, when: number, length: number, level: number, type: OscillatorType = 'sine', to = this.out) {
    const c = this.ctx!, o = c.createOscillator(), g = c.createGain();
    o.type = type;
    o.frequency.value = f;
    g.gain.setValueAtTime(0, when);
    g.gain.linearRampToValueAtTime(level, when + 0.005);
    g.gain.exponentialRampToValueAtTime(0.0001, when + length);
    o.connect(g).connect(to);
    o.start(when);
    o.stop(when + length + 0.05);
    return o;
  }
  private celesta(midi: number, when: number, level: number, to = this.out) {
    this.tone(hz(midi), when, 1.3, level, 'sine', to);
    this.tone(hz(midi) * 4, when, 0.35, level * 0.22, 'sine', to);
    this.tone(hz(midi) * 2.001, when, 0.7, level * 0.16, 'triangle', to);
  }
  private hiss(when: number, length: number, level: number, freq: number, q = 1) {
    const c = this.ctx!, s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
    s.buffer = this.noise;
    f.type = 'bandpass';
    f.frequency.value = freq;
    f.Q.value = q;
    g.gain.setValueAtTime(level, when);
    g.gain.exponentialRampToValueAtTime(0.0001, when + length);
    s.connect(f).connect(g).connect(this.out);
    s.start(when, Math.random() * 0.5, length + 0.05);
  }
  private run(fn: (now: number) => void) { if (this.ctx?.state === 'running') fn(this.ctx.currentTime + 0.01); }

  pop() { this.run((t) => { const o = this.tone(260, t, 0.16, 0.5); o.frequency.exponentialRampToValueAtTime(720, t + 0.09); }); }
  chime(shift = 0) { this.run((t) => [72, 76, 79, 84].forEach((n, i) => this.celesta(n + shift * 2, t + i * 0.07, 0.24))); }
  bell(level = 1) { this.run((t) => { for (const f of [4200, 5650, 7100]) this.tone(f, t, 0.13, 0.045 * level); this.hiss(t, 0.07, 0.12 * level, 7500, 2); }); }
  rattle() { this.run((t) => { for (let i = 0; i < 9; i++) { this.hiss(t + i * 0.1, 0.06, 0.35, 1100 + (i % 3) * 400, 1.5); this.tone(95 + (i % 2) * 20, t + i * 0.1, 0.07, 0.3, 'triangle'); } }); }
  fanfare() { this.run((t) => { [67, 72, 76, 79, 84, 88].forEach((n, i) => this.celesta(n, t + i * 0.09, 0.28)); this.hiss(t, 0.9, 0.22, 3200, 0.6); }); }
  shutter() { this.run((t) => { this.hiss(t, 0.04, 0.6, 2600, 1); this.hiss(t + 0.09, 0.05, 0.45, 1800, 1); }); }

  /** A sawtooth through two moving formants: "m-ee-ow". */
  private voice(length: number, pitch: number[], f1: number[], f2: number[], level: number) {
    this.run((t) => {
      const c = this.ctx!, o = c.createOscillator(), g = c.createGain();
      o.type = 'sawtooth';
      o.frequency.setValueCurveAtTime(pitch, t, length);
      for (const [curve, q, amp] of [[f1, 5, 1], [f2, 8, 0.6]] as const) {
        const f = c.createBiquadFilter(), a = c.createGain();
        f.type = 'bandpass';
        f.Q.value = q;
        f.frequency.setValueCurveAtTime(curve, t, length);
        a.gain.value = amp;
        o.connect(f).connect(a).connect(g);
      }
      g.gain.setValueCurveAtTime([0, level, level * 0.9, level * 0.6, 0], t, length);
      g.connect(this.out);
      o.start(t);
      o.stop(t + length + 0.02);
    });
  }
  meow() { this.voice(0.55, [520, 760, 800, 690, 520], [420, 800, 1000, 900, 500], [1500, 2600, 2300, 1500, 1000], 0.7); }
  mrrp() { this.voice(0.22, [430, 520, 720], [500, 700, 900], [1600, 2000, 2400], 0.55); }
  purr() { this.run((t) => { for (let i = 0; i < 34; i++) this.hiss(t + i * 0.042, 0.035, 0.32 * Math.sin((i / 34) * Math.PI) + 0.02, 190 + (i > 16 ? 50 : 0), 1.2); }); }

  get playing() { return this.timer !== 0; }
  music(on: boolean) {
    clearInterval(this.timer);
    this.timer = 0;
    if (!on || !this.ctx) return;
    this.i = 0;
    this.next = this.ctx.currentTime + 0.15;
    const beat = 0.3;
    this.timer = window.setInterval(() => {
      const c = this.ctx!;
      if (c.state !== 'running') return;
      if (this.next < c.currentTime) this.next = c.currentTime + 0.05; // the page was asleep
      while (this.next < c.currentTime + 0.4) {
        const [note, beats] = SONG[this.i];
        if (note) {
          this.celesta(note, this.next, 0.5, this.musicOut);
          if (beats >= 1) this.celesta(note - 12, this.next, 0.18, this.musicOut);
        }
        this.next += beats * beat;
        this.i = (this.i + 1) % SONG.length;
      }
    }, 100);
  }
  /** Quiet while the page is in the background. */
  sleep(yes: boolean) { if (this.ctx) void (yes ? this.ctx.suspend() : this.ctx.resume()); }
}

export const sound = new Sound();
