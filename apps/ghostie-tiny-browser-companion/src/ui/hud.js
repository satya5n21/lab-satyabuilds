import { clamp, pick } from '../core/math.js';
import { MOOD_LABELS } from '../ghost/expressions.js';

const isTouch = () => window.matchMedia?.('(hover: none)').matches;

const HINTS = {
  intro: () => (isTouch() ? 'Tap, drag or gently rub Ghostie' : 'Say hi — move your cursor near Ghostie'),
  content: () =>
    pick(
      isTouch()
        ? ['Rub Ghostie gently to pet it', 'Drag and flick to toss Ghostie', 'Tap the star to feed Ghostie', 'Tap Ghostie for a giggle']
        : [
            'Glide your cursor over Ghostie to pet it',
            'Grab Ghostie and give it a toss',
            'Ghostie loves stars — try feeding one',
            'Click Ghostie for a giggle',
          ],
    ),
  playful: () => pick(['Ghostie’s feeling playful — try a toss!', 'Click a few times for a surprise…', 'Swoop in fast if you dare']),
  happy: () => 'Ghostie loves that ♥',
  curious: () => 'Ghostie is curious…',
  shy: () => 'Too close! Ghostie’s feeling shy — try a gentle pet',
  scared: () => 'Eep! You spooked the ghost',
  dizzy: () => 'Whoa… Ghostie is seeing stars',
  sleepy: () => 'Ghostie is getting sleepy… keep it company?',
  sleeping: () => (isTouch() ? 'Shh… Ghostie is dreaming. Tap to wake' : 'Shh… Ghostie is dreaming. Click to wake'),
  excited: () => 'Ghostie is SO excited!',
  annoyed: () => 'Hmph! Give Ghostie a little space — or a pet',
  lonely: () => 'Ghostie feels lonely… a star might cheer it up',
  held: () => 'Wheee! Let go with a flick to toss',
  chasing: () => 'Ghostie spotted a star!',
};

/** All DOM UI: header controls, settings, bottom dock, hint and speech bubble. */
export class Hud {
  constructor(world) {
    this.w = world;
    const $ = (s) => document.querySelector(s);
    this.el = {
      bubble: $('#bubble'),
      bubbleText: $('#bubble .bubble-text'),
      bubbleAction: $('#bubble .bubble-action'),
      hint: $('#hint'),
      meter: $('#meter'),
      moodLabel: $('#mood-label'),
      feed: $('#feed-btn'),
      sound: $('#sound-btn'),
      settingsBtn: $('#settings-btn'),
      panel: $('#settings'),
      panelClose: $('#settings .panel-close'),
      volume: $('#volume'),
      hints: $('#hints-toggle'),
      motionBtns: [...document.querySelectorAll('[data-motion]')],
      nap: $('#nap-btn'),
      reset: $('#reset-btn'),
    };
    this.bubbleT = 0;
    this.bubbleW = 0;
    // Bubble size and header height are cached; re-measure when they can change.
    const remeasure = () => (this.bubbleW = 0);
    window.addEventListener('resize', remeasure);
    document.fonts?.ready.then(remeasure);
    document.fonts?.addEventListener?.('loadingdone', remeasure);
    this.intro = false;
    this.hintKey = null;
    this.hintT = 0;
    this.lastH = -1;
    this.mood = null;
    this.moodLabel = null;
    this.bind();
  }

  bind() {
    const { el, w } = this;
    const prefs = w.prefs;

    el.sound.addEventListener('click', () => {
      const on = !prefs.get('sound');
      prefs.set('sound', on);
      w.sound.setEnabled(on);
      if (on) w.sound.play('pop');
      this.syncSound();
    });
    this.syncSound();

    el.settingsBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      this.togglePanel();
    });
    el.panelClose.addEventListener('click', () => this.closePanel(true));
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && !el.panel.hidden) this.closePanel(true);
    });
    document.addEventListener('pointerdown', (e) => {
      if (!el.panel.hidden && !el.panel.contains(e.target) && !el.settingsBtn.contains(e.target)) this.closePanel();
    });

    el.volume.value = prefs.get('volume');
    el.volume.addEventListener('input', () => {
      const v = Number(el.volume.value);
      prefs.set('volume', v);
      w.sound.setVolume(v);
    });
    el.volume.addEventListener('change', () => w.sound.play('tick'));

    el.hints.checked = !!prefs.get('hints');
    el.hints.addEventListener('change', () => {
      prefs.set('hints', el.hints.checked);
      el.hint.classList.toggle('is-hidden', !el.hints.checked);
    });
    el.hint.classList.toggle('is-hidden', !prefs.get('hints'));

    const syncMotion = () =>
      el.motionBtns.forEach((b) => b.setAttribute('aria-checked', String(b.dataset.motion === prefs.get('motion'))));
    el.motionBtns.forEach((b) =>
      b.addEventListener('click', () => {
        prefs.set('motion', b.dataset.motion);
        syncMotion();
        w.sound.play('tick');
      }),
    );
    syncMotion();

    el.nap.addEventListener('click', () => {
      this.closePanel();
      w.brain.lastActivity = -999;
      w.brain.setMood('sleepy');
      w.sound.play('yawn');
    });
    el.reset.addEventListener('click', () => {
      w.brain.happiness = 70;
      w.brain.setMood(w.brain.baseMood());
      w.brain.persist();
      w.sound.play('tick');
      this.closePanel();
      this.say('fresh start!');
    });

    el.feed.addEventListener('click', () => this.feed());

    el.bubbleAction.addEventListener('click', () => {
      this.dismissIntro();
      w.brain.interact();
      w.brain.overlay('giggle', 0.7);
      w.brain.setMood('excited', 1.8);
      w.sound.play('giggle');
    });
  }

  feed() {
    const w = this.w;
    const el = this.el.feed;
    if (w.food.full) {
      el.classList.remove('is-full');
      void el.offsetWidth;
      el.classList.add('is-full');
      this.say('my tummy’s full of stars!');
      return;
    }
    const r = el.querySelector('.feed-orb').getBoundingClientRect();
    const h = w.ghost.headPos();
    const S = w.ghost.S;
    const a = Math.random() * Math.PI * 2;
    const d = (150 + Math.random() * 120) * S;
    const star = w.food.spawn(r.left + r.width / 2, r.top + r.height / 2, h.x + Math.cos(a) * d, h.y + Math.sin(a) * d * 0.7, w.goalBounds);
    if (!star) return;
    el.classList.remove('is-pop');
    void el.offsetWidth;
    el.classList.add('is-pop');
    w.sound.play('sparkle');
    w.brain.onStarSpawned(star);
  }

  syncSound() {
    const on = !!this.w.prefs.get('sound');
    this.el.sound.setAttribute('aria-pressed', String(on));
    this.el.sound.setAttribute('aria-label', on ? 'Mute sound' : 'Turn sound on');
    this.el.sound.title = on ? 'Sound on' : 'Sound off';
  }

  togglePanel() {
    if (this.el.panel.hidden) this.openPanel();
    else this.closePanel(true);
  }
  openPanel() {
    const { panel, settingsBtn } = this.el;
    panel.hidden = false;
    settingsBtn.setAttribute('aria-expanded', 'true');
    panel.querySelector('input, button')?.focus({ preventScroll: true });
  }
  closePanel(refocus = false) {
    const { panel, settingsBtn } = this.el;
    if (panel.hidden) return;
    panel.hidden = true;
    settingsBtn.setAttribute('aria-expanded', 'false');
    if (refocus) settingsBtn.focus({ preventScroll: true });
  }

  // ---------- speech bubble ----------
  showIntro() {
    const b = this.el.bubble;
    this.intro = true;
    b.classList.add('is-intro', 'is-interactive');
    this.el.bubbleText.textContent = "Hey! I'm Ghostie. Want to play?";
    this.el.bubbleAction.hidden = false;
    this.bubbleT = 14;
    this.bubbleW = 0;
    requestAnimationFrame(() => b.classList.add('is-visible'));
    this.setHint('intro');
  }

  dismissIntro() {
    if (!this.intro) return;
    this.intro = false;
    this.bubbleT = 0;
    const b = this.el.bubble;
    b.classList.remove('is-visible', 'is-interactive');
    setTimeout(() => {
      if (!this.intro) {
        b.classList.remove('is-intro');
        this.el.bubbleAction.hidden = true;
      }
    }, 250);
    this.hintKey = null;
  }

  say(text, dur = 1.9) {
    if (this.intro) return;
    const b = this.el.bubble;
    this.el.bubbleText.textContent = text;
    this.bubbleT = dur;
    this.bubbleW = 0;
    b.classList.remove('is-visible');
    void b.offsetWidth;
    b.classList.add('is-visible');
  }

  // ---------- state ----------
  onMood(mood) {
    this.mood = mood;
    if (!this.intro) this.setHint(mood);
  }

  setHint(key, force = false) {
    if (!force && key === this.hintKey) return;
    this.hintKey = key;
    this.hintT = 0;
    const gen = HINTS[key] || HINTS.content;
    const text = gen();
    const el = this.el.hint;
    if (el.textContent === text) return;
    el.classList.add('is-swapping');
    clearTimeout(this.hintSwap);
    this.hintSwap = setTimeout(() => {
      el.textContent = text;
      el.classList.remove('is-swapping');
    }, 220);
  }

  update(dt) {
    const w = this.w;
    const brain = w.brain;

    // happiness meter (only touch the DOM when something changed)
    const h = Math.round(brain.happiness);
    if (h !== this.lastH) {
      this.lastH = h;
      this.el.meter.style.setProperty('--h', (h / 100).toFixed(2));
      this.el.meter.setAttribute('aria-valuenow', String(h));
      this.el.meter.setAttribute('aria-valuetext', `${h} out of 100 — ${MOOD_LABELS[brain.mood] || ''}`);
      this.el.meter.title = `Happiness ${h}/100`;
    }
    const label = MOOD_LABELS[brain.mood] || 'Content';
    if (label !== this.moodLabel) {
      this.moodLabel = label;
      this.el.moodLabel.textContent = label;
    }

    // rotate tips while nothing in particular is happening
    this.hintT += dt;
    if (!this.intro && this.hintT > 11 && ['content', 'playful'].includes(brain.mood)) this.setHint(brain.mood, true);

    // bubble follows Ghostie's head
    const g = w.ghost;
    const head = g.headPos();
    const top = head.y - (48 * g.out.size + 22) * g.S;
    const bub = this.el.bubble;
    if (this.bubbleT > 0) {
      this.bubbleT -= dt;
      if (this.bubbleT <= 0) {
        if (this.intro) this.dismissIntro();
        else bub.classList.remove('is-visible');
      }
    }
    if (!this.bubbleW) {
      this.bubbleW = bub.firstElementChild.offsetWidth || 120;
      this.bubbleH = bub.firstElementChild.offsetHeight || 40;
      this.headerBottom = document.querySelector('.hud-top').getBoundingClientRect().bottom;
    }
    const half = this.bubbleW / 2 + 10;
    const x = clamp(head.x, half, innerWidth - half);
    // not enough room above Ghostie? speak from below instead
    const below = top - this.bubbleH - 8 < this.headerBottom;
    if (below !== this.bubbleBelow) {
      this.bubbleBelow = below;
      bub.classList.toggle('is-below', below);
    }
    const y = below ? head.y + (70 * g.out.size + 12) * g.S : top;
    bub.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0)`;
  }
}
