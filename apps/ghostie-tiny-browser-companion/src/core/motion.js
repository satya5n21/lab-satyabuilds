/**
 * Reduced-motion state. `k` is a global multiplier for motion amplitude
 * and particle counts so every module can scale its effects consistently.
 */
export function createMotion(prefs) {
  const mq = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : null;
  const motion = {
    reduced: false,
    k: 1,
    update() {
      const mode = prefs.get('motion');
      motion.reduced = mode === 'reduced' || (mode === 'auto' && !!mq?.matches);
      motion.k = motion.reduced ? 0.35 : 1;
      document.documentElement.classList.toggle('reduced-motion', motion.reduced);
    },
  };
  mq?.addEventListener?.('change', motion.update);
  prefs.onChange((key) => key === 'motion' && motion.update());
  motion.update();
  return motion;
}
