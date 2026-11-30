const KEY = 'ghostie.prefs.v1';
const DEFAULTS = {
  sound: false,
  volume: 0.7,
  motion: 'auto', // 'auto' | 'reduced' | 'full'
  hints: true,
  happiness: 70,
};

function read() {
  try {
    const raw = localStorage.getItem(KEY);
    return raw ? { ...DEFAULTS, ...JSON.parse(raw) } : { ...DEFAULTS };
  } catch {
    return { ...DEFAULTS };
  }
}

/** Tiny persisted preference store (localStorage, fails silently). */
export class Prefs {
  constructor() {
    this.data = read();
    this.listeners = new Set();
  }
  get(key) {
    return this.data[key];
  }
  set(key, value) {
    if (this.data[key] === value) return;
    this.data[key] = value;
    this.save();
    this.listeners.forEach((fn) => fn(key, value));
  }
  /** Update without notifying listeners (used for frequently-saved values). */
  quietSet(key, value) {
    this.data[key] = value;
  }
  save() {
    try {
      localStorage.setItem(KEY, JSON.stringify(this.data));
    } catch {
      /* storage unavailable — ignore */
    }
  }
  onChange(fn) {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }
}
