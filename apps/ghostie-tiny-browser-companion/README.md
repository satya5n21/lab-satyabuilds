# Ghostie — your tiny browser companion 👻

A small ghost that lives in your browser window. It notices your cursor, reacts when
you poke, pet, toss or feed it, and naps when you leave it alone.

```bash
npm install      # from the repo root (npm workspace)
npm run dev      # http://127.0.0.1:5194
npm run build    # static build in dist/
```

## Ways to play
- **Click / tap** Ghostie to make it giggle. Click quickly and it gets excited; keep poking and it gets annoyed. Sometimes it does a trick.
- **Pet** it by gliding the cursor slowly over its body. On touch screens, rub gently or press and hold.
- **Drag and flick** to throw it. Shaking it around while you hold it makes it dizzy.
- **Swoop in fast** to scare it. Hover close and still and it gets shy.
- **Feed a star** with the button at the bottom, or press `F`.
- **Leave it alone** and it looks around, wanders, yawns, and falls asleep.

Keyboard: focus Ghostie with Tab, then use `Enter`/`Space` to poke, `P` to pet, `F` to feed, and the arrow keys to nudge it.

## Structure
```
src/
  main.js              boot, layout, main rAF loop, keyboard
  core/                math helpers, localStorage prefs, reduced-motion state
  ghost/body.js        physics: spring seeking, drag, throw, walls, squash/tilt springs
  ghost/expressions.js mood presets + smooth parameter blending
  ghost/view.js        procedural SVG ghost (body path, eyes, mouth, arms…)
  ghost/ghost.js       turns body + expression into a pose each frame (float, blink, look)
  ghost/brain.js       personality: moods, happiness, reactions, idle/sleep, feeding
  input/pointer.js     mouse/touch gesture recognition (click, drag, pet, hold)
  scene/               starfield background, particles, edible stars
  audio/sound.js       Web Audio sounds, all generated in code (off by default)
  ui/hud.js            header, settings, happiness meter, hints, speech bubble
```

There's no backend and nothing to download: the ghost is SVG, the effects are drawn on a canvas, and the sounds are generated in code. Preferences and happiness are saved in `localStorage`.
