# Pocket Bolt

A tiny Claude that lives in your phone's camera: the terracotta pixel mascot, rebuilt in 3D on its original grid. Everything is in `site/index.html` (no build step).
Three.js, MediaPipe and its hand model load from CDNs, so it needs a network connection.

| Command (from the repository root) | What it does |
|---|---|
| `npm run dev:pocket-bolt` | Run on this computer |
| `npm run phone:pocket-bolt` | Serve over https on your Wi-Fi, to try on a phone |

## Playing

- **Open palm**: he flies over and sits on it.
- **Pinch** near him: lifts him by the top of his head. Let go and he drops, bounces and gets dizzy.
- **Poke** with one finger: he giggles and spins.
- Tapping pokes him and dragging lifts him, with or without a camera.

## How it works

- Hand tracking runs in a worker on a small copy of the picture, one picture at a time, so drawing never waits for it. If workers can't do it, the page does; if the GPU can't, the CPU does.
- Hand points go through a One Euro filter (still hands are smoothed hard, fast ones barely), then glide between results on every drawn frame. Gestures must last a moment before they count.
- The hand's real size against its size on screen gives its distance, so he shrinks and grows with it.
- If drawing drops below 45 fps he is drawn less sharply, then hands are read less often.

Open the page with `#debug` to see both frame rates and the tracked points (`#debug-cpu` skips the GPU for tracking).

## Keep MediaPipe on 0.10.x

From 1.0, `@mediapipe/tasks-vision` sends usage metrics to Google and makes the site responsible for
getting visitors' consent. 0.10.35 has no such code.
