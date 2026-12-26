# Christmas in your room

A website that opens the phone's camera and lets people put a Christmas tree, a playful cat and a surprise gift in their own room. No app to install.

| Command | What it does |
|---|---|
| `npm run dev` | Run on this computer (drag to look around) |
| `npm run phone` | Serve over HTTPS on your Wi-Fi and print a QR code for your phone |
| `npm run build` | Type-check and build the site into `dist/` |

`dist/` is a plain static site. It works on any host, at the root of a domain or in a folder, as long as the address is **https** (phones refuse the camera otherwise).

## What people can do

- **Tree**: builds itself branch by branch. Tap it to change the lights.
- **Cat**: starts running the moment it lands. Tap the floor to call it, tap the cat to pet it. It walks round the other things, bats at the baubles, and stares at Santa.
- **Gift**: tap it and Santa's sleigh flies out and circles round you, so you have to turn to follow it.
- Drag to move, pinch to resize, twist two fingers to turn.
- Take a photo, let it snow, play music.
- **Send a gift**: makes a link with a message inside. Whoever opens it places the gift in their room and taps it to read the message. The message lives after the `#` in the link, so it never reaches a server.

## Two kinds of AR

| Phone | How it works | Walking around |
|---|---|---|
| Android with Chrome and ARCore | WebXR finds the real floor (`src/xr.ts`) | Yes |
| iPhone, and everything else | Camera plus motion sensors (`src/tracking.ts`) | Turning only; Safari has no WebXR |

If WebXR fails to start, the site falls back to the second kind by itself. WebXR is heavy: floor tracking alone holds budget phones (such as those with a Mali-G72) below 20 fps, so the site watches its first seconds and offers the second kind as **Smooth mode**. A phone that was slow starts in Smooth mode next time, unless its owner chose otherwise with the switch on the start screen. (Measured on a Mali-G72: 18–20 fps in WebXR, 60 fps in Smooth mode.) Photos in WebXR need the browser to share camera pictures, which is skipped on phones that were slow last time.

## Where things are

- `src/main.ts`: screens, placing, gestures, the frame loop
- `src/items/`: `tree.ts`, `cat.ts`, `gift.ts`, `sleigh.ts`, and what they share in `item.ts`
- `src/toon.ts`: the cartoon look (`clay` turns coloured shapes into one outlined mesh)
- `src/particles.ts`: sparkles and snow
- `src/speed.ts`: while `npm run phone` runs, prints the phone's frame rate in the terminal (not in the built site)
- `src/photo.ts`, `src/greeting.ts`, `src/sound.ts`: photos, gift links, sounds (all synthesised; the tunes are out of copyright)
- `public/models/cat.glb`: Mikan, built by `make_models.py` in the Chibi AR project with `nu` and `nv` in `surface()` scaled to 60%, so phones have less to draw
