import { clamp, damp, rand, pick, chance, dist, smoothstep, easeInOutCubic, angleDiff, weighted, lerp } from '../core/math.js';
import { PRESETS } from './expressions.js';

/** Resting moods picked from happiness. */
const BASE_MOODS = new Set(['content', 'playful', 'lonely']);
/** Moods idle actions, shyness and sleepiness may interrupt. */
const CALM_MOODS = new Set(['content', 'playful', 'lonely', 'curious']);
/** Moods in which Ghostie drifts toward the cursor. */
const FOLLOW_MOODS = new Set(['content', 'playful', 'lonely', 'curious', 'happy', 'excited']);

const SAY = {
  giggle: ['hehe!', 'teehee', 'hihi!', 'that tickles!'],
  scared: ['eep!', 'AAH!', 'yikes!', 'boo yourself!'],
  shy: ['oh! hi…', 'eep… hello', '…hehe', 'too close!'],
  eat: ['yum!', 'nom nom!', 'mmm, starry!', 'delicious!', 'crunchy!'],
  excited: ['yay!', 'again! again!', 'wheee!', 'best. day. ever!'],
  annoyed: ['hmph!', 'hey!', 'quit poking!', 'grr…'],
  dizzy: ['woooah…', 'so… spinny…', 'the room is wobbly'],
  pet: ['mmm~', 'hehe ♥', 'more pls', 'so nice…'],
  grab: ['whoa!', 'hey!', 'up we go!'],
  throw: ['wheee!', 'weee!'],
  landed: ['again!', 'that was fun!', 'hehe, wheee!'],
  chase: ['a star!', 'ooh, snack!', 'mine!'],
  wake: ['huh? oh, hi!', 'wha—? hi!', '*blink blink*'],
  grumpyWake: ['hey! I was napping…', 'five more minutes…', 'mmph…'],
  lonely: ['…', 'anyone there?', '*sigh*'],
  curious: ['hm?', 'ooh?', 'what’s that?'],
};

export class Brain {
  constructor(world) {
    this.w = world;
    this.happiness = clamp(Number(world.prefs.get('happiness')) || 70, 0, 100);
    this.time = 0;
    this.mood = this.baseMood();
    this.moodT = 0;
    this.moodDur = Infinity;
    this.nextMood = null;
    this.lastInteract = 0;
    this.lastActivity = 0;
    this.lastWake = -99;
    this.overlays = [];
    this.clicks = [];
    this.idleT = rand(3, 5);
    this.wanderGoal = null;
    this.lookSeq = [];
    this.lookHold = 0;
    this.idleLook = null;
    this.idleLookT = 2;
    this.pet = { streak: 0, accum: 0, active: 0, last: -99, calm: 0 };
    this.cool = { shy: 3, scare: 2, bubble: 0, trick: 0, say: 0 };
    this.shyHover = 0;
    this.prevD = null;
    this.approach = 0;
    this.chase = null;
    this.eats = [];
    this.flight = null;
    this.drag = { shake: 0, lastAng: null, whee: false };
    this.zT = 0.5;
    this.snoreT = 2;
    this.yawnT = 3;
    this.spin = null;
    this.fleeGoal = null;
    this.shyGoal = null;
    this.restSpot = null;
    this.wakeSniff = 0;
    this.lastTrick = null;
    this.saveT = 5;
    this.sparkT = 0;
  }

  // ---------------------------------------------------------------- helpers
  get g() {
    return this.w.ghost;
  }
  get S() {
    return this.w.ghost.S;
  }

  baseMood() {
    const h = this.happiness;
    if (h >= 72) return 'playful';
    if (h < 28) return 'lonely';
    return 'content';
  }

  setMood(name, dur = Infinity, next = null) {
    const changed = this.mood !== name;
    this.mood = name;
    this.moodT = 0;
    this.moodDur = dur;
    this.nextMood = next;
    if (changed) this.enter(name);
  }

  settle() {
    const n = this.nextMood;
    if (n) this.setMood(n[0], n[1] ?? Infinity, n[2] ?? null);
    else this.setMood(this.baseMood());
  }

  interact() {
    this.lastInteract = this.time;
    this.lastActivity = this.time;
  }

  activity() {
    this.lastActivity = this.time;
  }

  addHappiness(d) {
    this.happiness = clamp(this.happiness + d, 0, 100);
  }

  overlay(name, dur, extra = {}) {
    this.overlays = this.overlays.filter((o) => o.name !== name);
    const o = { name, t: 0, dur, ...extra };
    this.overlays.push(o);
    return o;
  }

  has(name) {
    return this.overlays.some((o) => o.name === name);
  }

  say(text, { force = false, dur } = {}) {
    if (!text) return;
    if (!force && this.cool.say > 0) return;
    this.cool.say = 1.8;
    this.w.hud.say(Array.isArray(text) ? pick(text) : text, dur);
  }

  sound(name, opts) {
    this.w.sound.play(name, opts);
  }

  head() {
    return this.g.headPos();
  }

  mark(char, color) {
    const S = this.S;
    this.w.fx.emit('mark', 0, 0, {
      char,
      color,
      follow: () => this.head(),
      ox: 30 * S,
      oy: -58 * S,
      size: 26 * Math.max(0.8, S),
    });
  }

  isAsleep() {
    return this.mood === 'sleeping' || this.mood === 'sleepy';
  }

  // ---------------------------------------------------------------- mood entry
  enter(name) {
    const fx = this.w.fx;
    const h = this.head();
    const S = this.S;
    this.w.hud.onMood(name);
    switch (name) {
      case 'dizzy':
        for (let i = 0; i < 3; i++) {
          fx.emit('orbit', h.x, h.y, {
            center: () => {
              const p = this.head();
              return { x: p.x, y: p.y - 50 * S };
            },
            angle: (i / 3) * Math.PI * 2,
            rx: 34 * S,
            ry: 9 * S,
            max: Math.min(4, this.moodDur || 3),
            size: 8 * Math.max(0.8, S),
          });
        }
        this.sound('dizzy');
        this.say(SAY.dizzy);
        break;
      case 'annoyed':
        this.sound('grumble');
        this.say(SAY.annoyed, { force: true });
        break;
      case 'excited':
        fx.burst('sparkle', h.x, h.y, 10, { speed: 260 });
        if (chance(0.5)) this.say(SAY.excited);
        break;
      case 'lonely':
        if (chance(0.5)) this.say(SAY.lonely);
        break;
      case 'curious':
        if (chance(0.35)) this.mark('?', '#d9ccff');
        break;
      case 'shy':
        this.sound('shy');
        this.say(SAY.shy);
        break;
      case 'sleepy':
        this.yawnT = 0.8;
        this.restSpot = this.pickRestSpot();
        break;
      case 'sleeping':
        this.zT = 0.4;
        this.snoreT = 1.5;
        break;
    }
  }

  pickRestSpot() {
    const gb = this.w.goalBounds;
    return {
      x: clamp(this.g.body.x + rand(-60, 60), gb.left, gb.right),
      y: lerp(gb.top, gb.bottom, 0.7),
    };
  }

  // ---------------------------------------------------------------- input events
  onClick() {
    const t = this.time;
    const g = this.g;
    const h = this.head();
    const S = this.S;
    this.interact();
    this.w.hud.dismissIntro();

    if (this.isAsleep()) {
      this.wake('click');
      return;
    }

    this.sound('pop');
    g.body.squish(2.6);
    g.body.kick(0, -240 * S);
    this.w.fx.burst('sparkle', h.x, h.y - 10 * S, 4, { speed: 160 });

    if (this.mood === 'annoyed') {
      // poking a grumpy ghost only makes it grumpier
      this.addHappiness(-1.5);
      this.setMood('annoyed', 3.2, this.nextMood);
      this.sound('grumble');
      this.say(SAY.annoyed);
      this.dodgeFrom(this.w.pointer.x, this.w.pointer.y, 420);
      return;
    }

    this.clicks = this.clicks.filter((c) => t - c < 3);
    this.clicks.push(t);
    const n = this.clicks.length;
    this.addHappiness(1.2);

    if (n >= 12) {
      this.clicks = [];
      this.addHappiness(-8);
      this.setMood('annoyed', 3.6);
      this.dodgeFrom(this.w.pointer.x, this.w.pointer.y, 500);
      return;
    }
    this.overlay('giggle', 0.55);
    if (n >= 4) {
      this.sound('giggle');
      const was = this.mood;
      this.setMood('excited', 1.6 + Math.min(2, n * 0.15));
      if (was === 'excited') this.w.fx.burst('sparkle', h.x, h.y, 4 + n, { speed: 200 + n * 15 });
      if (n === 7) this.say(SAY.excited, { force: true });
      return;
    }
    if (n <= 2 && this.cool.trick <= 0 && chance(0.2)) {
      this.trick();
      return;
    }
    this.sound('giggle');
    this.setMood('happy', 1.3 + n * 0.25);
    if (chance(0.4)) this.say(SAY.giggle);
  }

  onBackgroundTap(x, y, type) {
    this.activity();
    this.w.hud.dismissIntro();
    this.w.fx.emit('ripple', x, y);
    if (this.mood === 'sleeping') return;
    const h = this.head();
    const d = dist(x, y, h.x, h.y);
    if (type !== 'mouse' && d < this.g.radiusPx * 2.4 && this.cool.scare <= 0 && this.mood !== 'dizzy') {
      this.scare(x, y);
      return;
    }
    if (this.mood === 'sleepy') {
      this.wake('stir');
      return;
    }
    this.lookSeq = [{ x, y }];
    this.lookHold = 1.1;
    if (CALM_MOODS.has(this.mood) && !this.chase && chance(0.6)) {
      this.setMood('curious', 1.8);
      const gb = this.w.goalBounds;
      const a = Math.atan2(y - h.y, x - h.x);
      const step = Math.min(d * 0.45, 160 * this.S);
      this.wanderGoal = { x: clamp(h.x + Math.cos(a) * step, gb.left, gb.right), y: clamp(h.y + Math.sin(a) * step, gb.top, gb.bottom) };
    }
  }

  onPet(stepPx) {
    if (this.g.body.mode === 'drag') return;
    this.activity();
    this.pet.accum += stepPx;
    this.pet.active = 0.45;
    const strokeLen = 70 * this.S;
    let guard = 0;
    while (this.pet.accum >= strokeLen && guard++ < 4) {
      this.pet.accum -= strokeLen;
      this.petStroke();
    }
  }

  petStroke() {
    const t = this.time;
    const h = this.head();
    const S = this.S;
    this.interact();
    this.w.hud.dismissIntro();
    if (this.mood === 'sleeping' || this.mood === 'sleepy') {
      this.wake('pet');
    }
    const pet = this.pet;
    pet.streak += 1;
    pet.last = t;
    this.addHappiness(1.7 * (1 - this.happiness / 135));

    if (this.mood === 'annoyed') {
      pet.calm += 1;
      if (pet.calm >= 4) {
        pet.calm = 0;
        this.setMood('happy', 2);
        this.say('…okay, fine ♥', { force: true });
      }
      return;
    }
    if (this.mood === 'scared' && pet.streak < 2) return;

    if (pet.streak >= 2) this.setMood(pet.streak > 18 ? 'excited' : 'happy', 1.8);
    if (pet.streak % 3 === 0) this.w.fx.emit('heart', h.x + rand(-30, 30) * S, h.y - 40 * S);
    if (pet.streak % 2 === 0) this.sound('coo');
    if (pet.streak === 6) this.say(SAY.pet);
    if (pet.streak === 20) this.say('best day ever!', { force: true });
  }

  onHold(dt) {
    // a still finger/cursor resting on Ghostie is a gentle hug
    this.onPet(dt * 110 * this.S);
  }

  onDragStart() {
    this.interact();
    this.w.hud.dismissIntro();
    const wasAsleep = this.isAsleep();
    if (wasAsleep) {
      this.lastWake = this.time;
      this.sound('wake');
    }
    this.chase = null;
    this.flight = null;
    this.drag = { shake: 0, lastAng: null, whee: false };
    this.setMood('held');
    this.overlay('surprise', 0.35);
    this.sound('pop');
    this.say(wasAsleep ? 'huh?! where are we going?' : SAY.grab, { force: wasAsleep });
  }

  onDragMove(vx, vy) {
    const sp = Math.hypot(vx, vy);
    const d = this.drag;
    if (sp > 380) {
      const ang = Math.atan2(vy, vx);
      if (d.lastAng != null) d.shake += Math.abs(angleDiff(d.lastAng, ang)) * Math.min(1, sp / 1100);
      d.lastAng = ang;
    }
    if (sp > 1500 && !d.whee) {
      d.whee = true;
      this.sound('whoosh');
      this.say(SAY.throw);
    }
  }

  onDragEnd(vx, vy) {
    const g = this.g;
    const sp = Math.hypot(vx, vy);
    g.body.release(vx, vy);
    this.interact();
    if (this.drag.shake > 9) {
      this.flight = null;
      this.setMood('dizzy', 3.2, this.afterDizzy());
      return;
    }
    if (sp > 650) {
      this.flight = { hits: 0, maxImpact: 0, sp };
      this.setMood('excited', Infinity);
      this.sound('whoosh', { intensity: sp / 1600 });
    } else {
      this.overlay('giggle', 0.4);
      this.setMood(this.happiness > 45 ? 'happy' : this.baseMood(), 1.2);
    }
  }

  onWallHit(side, impact) {
    if (impact < 140) return;
    const b = this.g.body;
    const S = this.S;
    const R = this.g.radiusPx;
    const cx = side === 'left' ? b.x - R : side === 'right' ? b.x + R : b.x;
    const cy = side === 'top' ? b.y - R : side === 'bottom' ? b.y + 60 * S : b.y;
    this.w.fx.burst('puff', cx, cy, Math.min(6, 2 + impact / 300), { speed: 90, alpha: 0.45 });
    this.sound('boing', { intensity: impact / 1400 });
    if (impact > 850) this.overlay('squeeze', 0.35);
    if (this.flight) {
      if (impact > 500) this.flight.hits++;
      this.flight.maxImpact = Math.max(this.flight.maxImpact, impact);
    }
  }

  onStarSpawned() {
    this.interact();
    this.w.hud.dismissIntro();
    if (this.isAsleep()) {
      if (this.wakeSniff <= 0) this.wakeSniff = 1.1;
    }
  }

  onKeyNudge(dx, dy) {
    this.interact();
    const S = this.S;
    if (this.isAsleep()) {
      this.wake('click');
      return;
    }
    this.g.body.kick(dx * 380 * S, dy * 380 * S);
    this.wanderGoal = null;
    this.overlay('giggle', 0.35);
  }

  // ---------------------------------------------------------------- reactions
  afterDizzy() {
    return this.happiness < 40 ? ['annoyed', 2.4] : ['curious', 1.6];
  }

  wake(reason) {
    const wasSleeping = this.mood === 'sleeping';
    const g = this.g;
    const S = this.S;
    this.activity();
    const recentlyWoken = this.time - this.lastWake < 25;
    this.lastWake = this.time;
    this.wakeSniff = 0;
    if (reason === 'pet') {
      this.setMood('happy', 2.2);
      this.overlay('yawn', 1.5, { delay: 0.6 });
      this.say(wasSleeping ? ['mm… hi ♥', 'that’s a nice way to wake up'] : 'mmm~', { force: true });
      return;
    }
    if (reason === 'star') {
      this.overlay('surprise', 0.5);
      this.sound('notice');
      this.setMood('curious', 1);
      this.say('…do I smell a star?', { force: true });
      return;
    }
    if (reason === 'stir') {
      this.setMood('curious', 1.4);
      this.overlay('yawn', 1.4);
      this.sound('yawn');
      return;
    }
    // poked awake
    this.overlay('startle', 0.55);
    g.body.squish(3);
    g.body.kick(0, -320 * S);
    this.sound('wake');
    if (wasSleeping && (this.happiness < 45 || recentlyWoken)) {
      this.setMood('annoyed', 2.6, ['sleepy', 6]);
      this.say(SAY.grumpyWake, { force: true });
    } else {
      this.setMood('curious', 1.8);
      this.say(SAY.wake, { force: true });
    }
  }

  scare(px, py) {
    const g = this.g;
    const b = g.body;
    const S = this.S;
    const h = this.head();
    let dx = h.x - px;
    let dy = h.y - py;
    const l = Math.hypot(dx, dy) || 1;
    dx /= l;
    dy /= l;
    const gb = this.w.goalBounds;
    const reach = 280 * S;
    let fx = h.x + dx * reach;
    let fy = h.y + dy * reach;
    // cornered? dash sideways instead
    if (fx < gb.left || fx > gb.right) fx = h.x - dx * reach * 0.2 + (h.x < (gb.left + gb.right) / 2 ? reach : -reach);
    if (fy < gb.top || fy > gb.bottom) fy = h.y + (h.y < (gb.top + gb.bottom) / 2 ? reach * 0.6 : -reach * 0.6);
    this.fleeGoal = { x: clamp(fx, gb.left, gb.right), y: clamp(fy, gb.top, gb.bottom) };
    const sp = 1200 * S * (this.w.motion.reduced ? 0.6 : 1);
    const fdx = this.fleeGoal.x - h.x;
    const fdy = this.fleeGoal.y - h.y;
    const fl = Math.hypot(fdx, fdy) || 1;
    b.mode = 'seek';
    b.vx = (fdx / fl) * sp;
    b.vy = (fdy / fl) * sp;
    this.overlay('panic', 0.5);
    this.setMood('scared', 1.5, ['curious', 2.6]);
    this.w.fx.burst('puff', h.x, h.y, 5, { speed: 140, alpha: 0.4 });
    this.sound('eep');
    this.sound('whoosh', { intensity: 0.8 });
    this.say(SAY.scared, { force: true });
    this.addHappiness(-2);
    this.cool.scare = 3.5;
    this.cool.shy = 5;
    this.chase = null;
    this.interact();
  }

  becomeShy(px, py) {
    const h = this.head();
    const S = this.S;
    const gb = this.w.goalBounds;
    let dx = h.x - px;
    let dy = h.y - py;
    const l = Math.hypot(dx, dy) || 1;
    this.shyGoal = {
      x: clamp(h.x + (dx / l) * 95 * S, gb.left, gb.right),
      y: clamp(h.y + (dy / l) * 70 * S - 10 * S, gb.top, gb.bottom),
    };
    this.setMood('shy', 2.4, ['curious', 1.6]);
    this.cool.shy = 8;
    this.addHappiness(0.5);
  }

  dodgeFrom(px, py, speed) {
    const h = this.head();
    const S = this.S;
    let dx = h.x - px;
    let dy = h.y - py;
    const l = Math.hypot(dx, dy) || 1;
    this.g.body.kick((dx / l) * speed * S, (dy / l) * speed * S * 0.6);
  }

  trick() {
    const reduced = this.w.motion.reduced;
    const options = reduced ? ['boo', 'raspberry', 'hiccup'] : ['spin', 'flip', 'boo', 'raspberry', 'hiccup', 'balloon'];
    let kind = pick(options);
    if (kind === this.lastTrick) kind = pick(options);
    this.lastTrick = kind;
    this.cool.trick = 6;
    const S = this.S;
    switch (kind) {
      case 'spin':
        this.spin = { kind: 'spin', t: 0, dur: 0.85, amount: pick([360, -360]) };
        this.overlay('giggle', 0.9);
        this.sound('whoosh', { intensity: 0.5 });
        this.sound('giggle');
        this.setMood('happy', 1.6);
        this.say('wheee~');
        break;
      case 'flip':
        this.spin = { kind: 'flip', t: 0, dur: 1.9 };
        this.overlay('giggle', 1.9);
        this.sound('whoosh', { intensity: 0.4 });
        this.setMood('happy', 2);
        this.say('upside-down ghost!', { force: true });
        break;
      case 'boo':
        this.overlay('boo', 1.3);
        this.sound('boo');
        this.say('BOO!', { force: true, dur: 1.2 });
        this.setMood('playful', 1.6);
        break;
      case 'raspberry':
        this.overlay('raspberry', 1.25);
        this.sound('raspberry');
        this.say('pbbbbt!', { force: true });
        this.setMood('playful', 1.5);
        break;
      case 'hiccup':
        this.overlay('hiccup', 1.9, { hops: 0 });
        this.setMood('curious', 2.2);
        break;
      case 'balloon':
        this.overlay('balloon', 1.3, {
          onEnd: () => {
            const a = rand(0, Math.PI * 2);
            this.g.body.kick(Math.cos(a) * 1100 * S, Math.sin(a) * 900 * S);
            this.w.fx.burst('puff', this.head().x, this.head().y + 30 * S, 6, { speed: 120 });
            this.sound('whoosh', { intensity: 1 });
            this.overlay('giggle', 0.8);
            this.say('pfffft!', { force: true });
          },
        });
        this.say('hold on…', { force: true });
        this.setMood('playful', 2.4);
        break;
    }
  }

  yawn() {
    this.overlay('yawn', 1.7);
    this.sound('yawn');
  }

  eat(star) {
    const g = this.g;
    const S = this.S;
    const fx = this.w.fx;
    this.w.food.consume(star, () => g.mouthPos());
    this.overlay('chomp', 0.75);
    this.overlay('glowup', 1);
    g.body.squish(2);
    fx.burst('sparkle', star.x, star.y, 16, { speed: 280, color: 'gold' });
    fx.burst('crumb', star.x, star.y, 10, { speed: 160 });
    const h = this.head();
    setTimeout(() => {
      fx.emit('heart', h.x - 20 * S, h.y - 44 * S);
      fx.emit('heart', h.x + 22 * S, h.y - 50 * S, { max: 1.6 });
    }, 250);
    this.sound('chomp');
    setTimeout(() => this.sound('sparkle'), 120);
    this.addHappiness(12);
    this.eats = this.eats.filter((t) => this.time - t < 8);
    this.eats.push(this.time);
    this.setMood(this.eats.length >= 3 ? 'excited' : 'happy', 2.2);
    this.say(SAY.eat, { force: true });
    this.chase = null;
    this.interact();
  }

  // ---------------------------------------------------------------- main update
  update(dt) {
    const w = this.w;
    const g = this.g;
    const b = g.body;
    const p = w.pointer;
    const S = this.S;
    const R = g.radiusPx;
    this.time += dt;
    const t = this.time;

    for (const k in this.cool) this.cool[k] = Math.max(0, this.cool[k] - dt);

    // overlays
    for (const o of this.overlays) o.t += dt;
    const ended = this.overlays.filter((o) => o.t >= o.dur + (o.delay || 0));
    if (ended.length) {
      this.overlays = this.overlays.filter((o) => !ended.includes(o));
      ended.forEach((o) => o.onEnd?.());
    }
    this.tickOverlays(dt);

    // mood timer
    this.moodT += dt;
    if (this.moodT >= this.moodDur) this.settle();

    // happiness drifts down when ignored
    const ignored = t - this.lastInteract;
    if (this.mood === 'sleeping') this.addHappiness(-0.03 * dt);
    else if (ignored > 25) this.addHappiness(-0.2 * dt);
    if (BASE_MOODS.has(this.mood) && this.mood !== this.baseMood()) this.setMood(this.baseMood());

    // pointer proximity
    const pActive = p.present && p.idle < 2.5;
    const h = this.head();
    const d = dist(p.x, p.y, h.x, h.y);
    if (pActive) {
      if (this.prevD != null) this.approach = damp(this.approach, (this.prevD - d) / dt, 16, dt);
      this.prevD = d;
    } else {
      this.prevD = null;
      this.approach = damp(this.approach, 0, 10, dt);
    }
    const onBody = p.present && g.hitTest(p.x, p.y);
    if (t - this.pet.last > 2.5) this.pet.streak = 0;
    this.pet.active = Math.max(0, this.pet.active - dt);

    const dragging = b.mode === 'drag';
    if (!dragging && pActive && p.type === 'mouse' && !onBody && !p.pressing) {
      if (this.approach > 950 && d < R * 2.7 && this.cool.scare <= 0 && this.mood !== 'dizzy' && this.mood !== 'scared') {
        this.scare(p.x, p.y);
      } else if (d < R * 2.1 && p.speed < 260 && CALM_MOODS.has(this.mood) && this.cool.shy <= 0 && !this.chase) {
        this.shyHover += dt;
        if (this.shyHover > 0.5) {
          this.shyHover = 0;
          this.becomeShy(p.x, p.y);
        }
      } else this.shyHover = 0;
    } else this.shyHover = 0;

    if (dragging) this.drag.shake = Math.max(0, this.drag.shake - dt * 2.4);

    // throw flight finished?
    if (this.flight && b.mode !== 'free') {
      const f = this.flight;
      this.flight = null;
      if (f.hits >= 2 || f.maxImpact > 1750) this.setMood('dizzy', 3, this.afterDizzy());
      else if (f.sp > 1100) {
        this.setMood('happy', 1.6);
        this.say(SAY.landed);
      } else this.settle();
    }

    this.updateFeeding(dt);
    this.updateSleep(dt);
    this.updateIdle(dt, pActive);
    this.updateGoal(dt, pActive, d, onBody);
    this.updateLook(dt, pActive);
    this.updateSpin(dt);
    this.ambientFx(dt);

    // compose target expression
    const T = { ...PRESETS[this.mood] };
    this.preOverlays(T);
    if (this.pet.active > 0 && this.mood !== 'annoyed') {
      const s = Math.min(1, this.pet.streak / 10);
      T.blush = Math.max(T.blush, 0.8 + s * 0.3);
      T.blushLines = Math.max(T.blushLines, s * 0.7);
      T.eyeHappy = Math.max(T.eyeHappy, 0.9);
      T.mouthCurve = Math.max(T.mouthCurve, 0.9);
      T.glow += s * 0.3;
    }
    if (dragging) T.eyeSpiral = Math.max(T.eyeSpiral, smoothstep(5, 10, this.drag.shake));
    g.update(dt, t, T, (out) => this.postOverlays(out));

    // persist happiness occasionally
    this.saveT -= dt;
    if (this.saveT <= 0) {
      this.saveT = 5;
      this.persist();
    }
  }

  persist() {
    this.w.prefs.quietSet('happiness', Math.round(this.happiness));
    this.w.prefs.save();
  }

  tickOverlays(dt) {
    const S = this.S;
    for (const o of this.overlays) {
      if (o.name === 'hiccup') {
        const hops = [0.15, 0.8, 1.45];
        while (o.hops < hops.length && o.t >= hops[o.hops]) {
          o.hops++;
          this.g.body.kick(0, -230 * S);
          this.g.body.squish(2.2);
          this.sound('hic');
          this.say('hic!', { force: true, dur: 0.6 });
        }
      } else if (o.name === 'hum') {
        o.noteT = (o.noteT ?? 0) - dt;
        if (o.noteT <= 0) {
          o.noteT = 0.4;
          const h = this.head();
          this.w.fx.emit('note', h.x + rand(10, 30) * S, h.y - 30 * S);
        }
      }
    }
  }

  updateFeeding(dt) {
    const food = this.w.food;
    const g = this.g;
    const b = g.body;
    const S = this.S;

    if (this.wakeSniff > 0) {
      this.wakeSniff -= dt;
      if (this.wakeSniff <= 0) this.wake('star');
      return;
    }
    if (this.isAsleep()) return;

    // eat anything that ends up at the mouth (even while being carried)
    const m = g.mouthPos();
    for (const s of food.edible()) {
      if (dist(m.x, m.y, s.x, s.y) < 26 * S + s.r) {
        this.eat(s);
        return;
      }
    }
    if (b.mode === 'drag' || this.mood === 'scared' || this.mood === 'dizzy') {
      this.chase = null;
      return;
    }

    if (this.chase && !food.has(this.chase.star)) this.chase = null;
    if (!this.chase) {
      const star = food.nearest(b.x, b.y);
      if (star) {
        this.chase = { star, phase: 'notice', t: 0 };
        this.mark('!');
        this.sound('notice');
        this.overlay('surprise', 0.4);
        this.setMood('curious', Infinity);
        this.wanderGoal = null;
      } else if (this.mood === 'chasing') this.settle();
      return;
    }
    const c = this.chase;
    c.t += dt;
    if (c.phase === 'notice' && c.t > 0.45 && c.star.state === 'idle') {
      c.phase = 'go';
      this.setMood('chasing', Infinity);
      if (chance(0.5)) this.say(SAY.chase);
    }
    if (c.phase === 'go' && food.maybeDodge(c.star, m.x, m.y, S)) {
      this.say(['hey, come back!', 'sneaky star!']);
      this.sound('giggle');
    }
  }

  updateSleep(dt) {
    const idle = this.time - this.lastActivity;
    const fx = this.w.fx;
    const S = this.S;
    if (this.mood === 'sleeping') {
      this.zT -= dt;
      if (this.zT <= 0) {
        this.zT = rand(1, 1.6) / Math.max(0.5, this.w.motion.k);
        const h = this.head();
        fx.emit('z', h.x + 26 * S, h.y - 40 * S, { size: rand(12, 17) * Math.max(0.8, S) });
        if (chance(0.03)) this.say(['mmm… stars…', 'zzz… boo…', '*snore*']);
      }
      this.snoreT -= dt;
      if (this.snoreT <= 0) {
        this.snoreT = rand(3.6, 4.6);
        this.sound('snore');
      }
      return;
    }
    if (this.mood === 'sleepy') {
      if (idle < 0.25 && this.moodT > 1.5) {
        this.wake('stir');
        return;
      }
      this.yawnT -= dt;
      if (this.yawnT <= 0) {
        this.yawnT = rand(3.5, 6);
        this.yawn();
      }
      if (this.moodT > 11) this.setMood('sleeping');
      return;
    }
    const after = this.happiness < 30 ? 20 : this.happiness > 75 ? 42 : 30;
    if (CALM_MOODS.has(this.mood) && !this.chase && this.g.body.mode === 'seek' && idle > after) {
      this.setMood('sleepy');
    }
  }

  updateIdle(dt, pActive) {
    const b = this.g.body;
    if (!CALM_MOODS.has(this.mood) || this.chase || b.mode !== 'seek' || this.spin) return;
    this.idleT -= dt * (pActive ? 0.4 : 1);
    if (this.idleT > 0) return;
    const h = this.happiness;
    const idle = this.time - this.lastActivity;
    const reduced = this.w.motion.reduced;
    this.idleT = rand(3.5, 7.5) * (h < 30 ? 1.4 : 1);
    const action = weighted([
      ['look', 3],
      ['wander', pActive ? 0.6 : 3],
      ['yawn', idle > 12 || h < 35 ? 1.6 : 0.3],
      ['twirl', reduced ? 0 : h > 65 ? 1.1 : 0.15],
      ['hum', h > 55 ? 1 : 0.1],
      ['sigh', h < 35 ? 1.6 : 0],
    ]);
    const gb = this.w.goalBounds;
    const S = this.S;
    switch (action) {
      case 'look': {
        const n = Math.floor(rand(2, 4.99));
        this.lookSeq = Array.from({ length: n }, () => ({ x: rand(0, innerWidth), y: rand(0, innerHeight) }));
        this.lookHold = rand(0.4, 0.9);
        if (this.mood !== 'lonely' && chance(0.5)) this.setMood('curious', 2);
        break;
      }
      case 'wander': {
        const a = rand(0, Math.PI * 2);
        const r = rand(120, 380) * S;
        this.wanderGoal = { x: clamp(b.x + Math.cos(a) * r, gb.left, gb.right), y: clamp(b.y + Math.sin(a) * r * 0.7, gb.top, gb.bottom) };
        break;
      }
      case 'yawn':
        this.yawn();
        break;
      case 'twirl':
        this.spin = { kind: 'spin', t: 0, dur: 1.1, amount: pick([360, -360]) };
        this.overlay('giggle', 1.1);
        if (chance(0.4)) this.say('la la la~');
        break;
      case 'hum':
        this.overlay('hum', 2.4);
        this.sound('hum');
        break;
      case 'sigh':
        this.overlay('sigh', 1.4);
        this.sound('sigh');
        this.say(SAY.lonely);
        break;
    }
  }

  updateGoal(dt, pActive, d, onBody) {
    const g = this.g;
    const b = g.body;
    if (b.mode !== 'seek') return;
    const p = this.w.pointer;
    const gb = this.w.goalBounds;
    const S = this.S;
    const R = g.radiusPx;
    const m = this.mood;
    let gx = b.gx;
    let gy = b.gy;
    let k = 3;
    let zeta = 0.9;
    let max = 520 * S;

    if (this.chase && this.chase.phase === 'go') {
      const s = this.chase.star;
      gx = s.x;
      gy = s.y - 16 * S;
      k = 10;
      zeta = 0.72;
      max = 950 * S;
    } else if (this.chase) {
      gx = b.x;
      gy = b.y;
      k = 2;
    } else if (m === 'scared' && this.fleeGoal) {
      gx = this.fleeGoal.x;
      gy = this.fleeGoal.y;
      k = 9;
      zeta = 0.95;
      max = 1400 * S;
    } else if (m === 'shy' && this.shyGoal) {
      gx = this.shyGoal.x;
      gy = this.shyGoal.y;
      k = 3.5;
    } else if (m === 'dizzy') {
      gx = b.x + Math.sin(this.time * 1.6) * 30 * S;
      gy = b.y + Math.cos(this.time * 1.1) * 16 * S;
      k = 1.2;
      max = 140 * S;
    } else if (this.pet.active > 0 || (onBody && p.type === 'mouse' && pActive)) {
      gx = b.x + (p.x - b.x) * 0.02;
      gy = b.y + (p.y - b.y) * 0.02;
      k = 5;
    } else if ((m === 'sleeping' || m === 'sleepy') && this.restSpot) {
      gx = this.restSpot.x;
      gy = this.restSpot.y;
      k = 0.7;
      max = 60 * S;
    } else if (pActive && FOLLOW_MOODS.has(m) && d < 520 * Math.max(0.8, S)) {
      const keep = R * 3;
      const h = this.head();
      if (d > keep) {
        gx = p.x - ((p.x - h.x) / d) * keep;
        gy = p.y - ((p.y - h.y) / d) * keep;
        k = m === 'lonely' ? 1.8 : 2.6;
        max = 420 * S;
      } else {
        gx = b.x;
        gy = b.y;
        k = 3;
      }
      this.wanderGoal = null;
    } else if (this.wanderGoal) {
      gx = this.wanderGoal.x;
      gy = this.wanderGoal.y;
      k = 1.6;
      max = 240 * S;
      if (dist(b.x, b.y, gx, gy) < 12) this.wanderGoal = null;
    }
    b.seek(clamp(gx, gb.left, gb.right), clamp(gy, gb.top, gb.bottom), k, zeta, max);
  }

  updateLook(dt, pActive) {
    const g = this.g;
    const b = g.body;
    const p = this.w.pointer;
    const h = this.head();
    const m = this.mood;
    let target = null;

    if (m === 'sleeping') target = null;
    else if (this.has('panic')) target = null;
    else if (this.chase) target = this.chase.star;
    else if (b.mode === 'drag' || this.flight) target = { x: h.x + b.svx * 0.3, y: h.y + b.svy * 0.3 };
    else if (this.lookSeq.length) {
      this.lookHold -= dt;
      target = this.lookSeq[0];
      if (this.lookHold <= 0) {
        this.lookSeq.shift();
        this.lookHold = rand(0.4, 0.9);
      }
    } else if (p.present && (pActive || p.idle < 6)) target = { x: p.x, y: p.y };
    else {
      this.idleLookT -= dt;
      if (this.idleLookT <= 0) {
        this.idleLookT = rand(1.5, 4.5);
        this.idleLook = chance(0.35) ? null : { x: h.x + rand(-300, 300), y: h.y + rand(-200, 200) };
      }
      target = this.idleLook;
    }

    if (m === 'shy' && target) {
      // looks away, then sneaks a peek
      const peek = Math.sin(this.moodT * 2.2) > 0.55;
      if (!peek) target = { x: h.x - (target.x - h.x), y: h.y + 140 };
    }
    if (m === 'dizzy') target = { x: h.x + Math.cos(this.time * 3) * 120, y: h.y + Math.sin(this.time * 3) * 80 };
    g.lookAt(target);
  }

  updateSpin(dt) {
    const s = this.spin;
    if (!s) {
      this.g.extraRot = damp(this.g.extraRot, 0, 10, dt);
      return;
    }
    s.t += dt;
    const k = Math.min(1, s.t / s.dur);
    if (s.kind === 'spin') this.g.extraRot = easeInOutCubic(k) * s.amount;
    else if (s.kind === 'flip') {
      const e = k < 0.2 ? easeInOutCubic(k / 0.2) : k > 0.8 ? 1 - easeInOutCubic((k - 0.8) / 0.2) : 1;
      this.g.extraRot = e * 180;
    }
    if (k >= 1) {
      this.spin = null;
      this.g.extraRot = 0;
    }
  }

  ambientFx(dt) {
    const fx = this.w.fx;
    const S = this.S;
    const h = this.head();
    const k = this.w.motion.k;
    this.sparkT -= dt;
    if (this.sparkT > 0) return;
    this.sparkT = 0.12;
    const m = this.mood;
    let rate = 0;
    if (m === 'excited') rate = 0.8;
    else if (m === 'happy') rate = 0.2;
    else if (m === 'playful') rate = 0.06;
    else if (m === 'chasing') rate = 0.15;
    if (Math.random() < rate * k) {
      const a = rand(0, Math.PI * 2);
      const r = rand(45, 75) * S;
      fx.emit('sparkle', h.x + Math.cos(a) * r, h.y + Math.sin(a) * r * 0.9, { size: rand(5, 10), vy: -20 });
    }
    if (m === 'annoyed' && Math.random() < 0.12 * k) {
      fx.emit('puff', h.x + pick([-1, 1]) * 30 * S, h.y - 48 * S, { vy: -60, size: 8, alpha: 0.35 });
    }
  }

  // ---------------------------------------------------------------- overlays
  preOverlays(T) {
    for (const o of this.overlays) {
      if (o.t < (o.delay || 0)) continue;
      const k = clamp((o.t - (o.delay || 0)) / o.dur, 0, 1);
      const env = Math.sin(k * Math.PI);
      switch (o.name) {
        case 'giggle':
          T.eyeHappy = Math.max(T.eyeHappy, Math.min(1, env * 1.6));
          T.mouthOpen = Math.max(T.mouthOpen, 0.6 * env);
          T.mouthCurve = lerp(T.mouthCurve, 1, env);
          T.mouthRound *= 1 - env;
          T.blush = Math.max(T.blush, 0.4 + 0.4 * env);
          T.armUp = Math.max(T.armUp, 0.6 * env);
          break;
        case 'panic':
          T.eyeSqueeze = 1;
          T.mouthOpen = 0.95;
          T.mouthRound = 0.6;
          T.mouthCurve = -0.4;
          T.armUp = 1;
          T.tremble = 1.3;
          T.blush = 0;
          break;
        case 'squeeze':
          T.eyeSqueeze = Math.max(T.eyeSqueeze, Math.min(1, env * 2));
          T.mouthCurve = Math.min(T.mouthCurve, -0.3);
          break;
        case 'surprise':
        case 'startle':
          T.eyeScale = Math.max(T.eyeScale, 1.32);
          T.eyeOpen = 1;
          T.eyeHappy = 0;
          T.eyeSpiral = 0;
          T.mouthRound = 1;
          T.mouthOpen = Math.max(T.mouthOpen, 0.55);
          T.mouthW = 7;
          T.browAmt = 1;
          T.browAngle = 0.2;
          T.browLift = 3;
          if (o.name === 'startle') T.tremble = 0.6;
          break;
        case 'boo': {
          const grow = smoothstep(0, 0.25, k) * (1 - smoothstep(0.75, 1, k));
          T.size = 1 + 0.28 * grow;
          T.mouthW = lerp(T.mouthW, 17, grow);
          T.mouthOpen = lerp(T.mouthOpen, 1, grow);
          T.mouthRound = lerp(T.mouthRound, 0.4, grow);
          T.mouthCurve = lerp(T.mouthCurve, -0.2, grow);
          T.armUp = Math.max(T.armUp, grow);
          T.armWave = Math.max(T.armWave, grow);
          T.browAmt = grow;
          T.browAngle = -0.7;
          T.eyeHappy = k > 0.75 ? 1 : 0;
          break;
        }
        case 'raspberry':
          T.tongueOut = smoothstep(0, 0.15, k) * (1 - smoothstep(0.85, 1, k));
          T.mouthW = 8;
          T.mouthOpen = 0.05;
          T.mouthCurve = 0.25;
          T.mouthRound = 0;
          T.eyeHappy = 0.9;
          break;
        case 'balloon': {
          const s = smoothstep(0, 0.85, k);
          T.size = 1 + 0.4 * s;
          T.puff = 0.8 * s;
          T.mouthW = 5;
          T.mouthOpen = 0;
          T.mouthCurve = 0.2;
          T.eyeScale = 1.15;
          T.blush = 0.9;
          T.tremble = s > 0.8 ? 0.5 : 0;
          break;
        }
        case 'hum':
          T.eyeHappy = 0.85;
          T.mouthRound = 0.8;
          T.mouthW = 6;
          T.mouthCurve = 0.2;
          T.armWave = Math.max(T.armWave, 0.5);
          break;
        case 'sigh':
          T.eyeOpen = 0.25;
          T.mouthW = 6;
          T.mouthRound = 0.6;
          T.mouthOpen = 0.25 * env;
          T.lookDown = 0.8;
          T.size = 1 - 0.04 * env;
          break;
        case 'glowup':
          T.glow += 0.6 * (1 - k);
          break;
        case 'hiccup':
          T.eyeScale = Math.max(T.eyeScale, 1.2);
          T.mouthRound = 1;
          T.mouthW = 6;
          T.mouthOpen = 0.3;
          break;
      }
    }
  }

  postOverlays(out) {
    for (const o of this.overlays) {
      if (o.t < (o.delay || 0)) continue;
      const lt = o.t - (o.delay || 0);
      const k = clamp(lt / o.dur, 0, 1);
      if (o.name === 'chomp') {
        const env = Math.sin(k * Math.PI);
        out.mouthOpen = Math.abs(Math.sin(lt * 17)) * 0.85 * env + out.mouthOpen * (1 - env);
        out.mouthRound = lerp(out.mouthRound, 0.3, env);
        out.mouthW = lerp(out.mouthW, 11, env);
        out.mouthCurve = lerp(out.mouthCurve, 0.6, env);
        out.eyeHappy = Math.max(out.eyeHappy, 0.95 * env);
      } else if (o.name === 'yawn') {
        const y = Math.pow(Math.sin(k * Math.PI), 1.5);
        out.mouthOpen = Math.max(out.mouthOpen, y * 1.1);
        out.mouthRound = lerp(out.mouthRound, 1, y);
        out.mouthW = lerp(out.mouthW, 9, y);
        out.mouthCurve = lerp(out.mouthCurve, 0, y);
        out.mouthWave *= 1 - y;
        out.eyeOpen *= 1 - 0.85 * y;
        out.eyeHappy *= 1 - y;
        out.armUp = Math.max(out.armUp, y * 0.9);
        out.size *= 1 + 0.05 * y;
      }
    }
    if (this.mood === 'sleepy') out.eyeOpen *= 0.82 + 0.18 * Math.sin(this.time * 0.9);
    if (this.mood === 'sleeping') out.mouthOpen *= 0.75 + 0.25 * Math.sin(this.time * 1.4);
  }
}
