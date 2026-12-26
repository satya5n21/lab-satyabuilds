# Sunrise Terminal

A terminal window that runs **in the browser** and evaluates JavaScript with the
browser's own engine (V8 in Chrome/Edge, SpiderMonkey in Firefox, JavaScriptCore
in Safari). It sits on a minimal, animated sunrise.

No dependencies, no build step - just three files:

| File | What it does |
| --- | --- |
| `index.html` | page layout: sunrise scene + terminal window |
| `style.css` | sunrise animation and terminal styling |
| `terminal.js` | the REPL: input, history, autocomplete, JS evaluation |

## Run it

Double-click `site/index.html`, or serve the folder:

```bash
npm run dev:sunrise-terminal   # from the lab root
# or: python -m http.server 5194 --directory apps/sunrise-terminal/site
```

## What you can type

Anything that isn't a built-in command is run as JavaScript:

```js
1 + 2                       // ← 3
const xs = [1, 2, 3]        // top-level let/const/class persist between lines
xs.map(x => x * 2)          // ← [2, 4, 6]
{ a: 1, b: "two" }          // object literals print as objects
await fetch('/').then(r => r.status)   // top-level await works
console.log('hi', { x: 1 }) // console output is shown in the terminal
$_                          // the last result
```

Built-in commands: `help`, `clear` / `cls`, `date`, `echo`, `history` (`-c` clears),
`engine`, `sunrise` (replay the sunrise), `banner`.

Because `history` is a command, use `window.history` for the browser History API.

## Backgrounds

Switch with the `sunrise · clouds · meadow` buttons in the title bar, or the `bg`
command (`bg` lists them, `bg clouds` switches). The choice is remembered.

| Name | What |
| --- | --- |
| `sunrise` | the minimal CSS sunrise (default, no files needed) |
| `clouds` | video: sunrise above the clouds - `site/media/clouds.mp4` |
| `meadow` | video: tree on a meadow - `site/media/meadow.mp4` |

The clips are used with permission from their creators. They are kept small so the lab
stays light (about 470 KB for both, posters included):

- The `<video>` uses `preload="none"`, so nothing is downloaded until a visitor picks a
  video background. A small poster frame (`*-poster.webp`) shows while it loads.
- They are 640 px wide, silent H.264 MP4s. The page blurs and tints them, so the low
  resolution does not show, and H.264 plays in every browser.
- If a video fails to load, the terminal prints a message and falls back to sunrise.

To swap in another clip, make it loop smoothly (crossfade the last second into the
first), compress it, and grab a poster:

```bash
d=$(ffprobe -v error -show_entries format=duration -of csv=p=0 in.mp4)
ffmpeg -i in.mp4 -filter_complex \
  "[0:v]split[a][b];[a]trim=start=1,setpts=PTS-STARTPTS[m];[b]trim=0:1,setpts=PTS-STARTPTS[h];[m][h]xfade=transition=fade:duration=1:offset=$(echo "$d-2" | bc),scale=640:-2,format=yuv420p[v]" \
  -map "[v]" -an -c:v libx264 -crf 28 -preset veryslow -movflags +faststart site/media/clouds.mp4
ffmpeg -i site/media/clouds.mp4 -vf "select='eq(n\,0)',scale=480:-2" -frames:v 1 \
  -c:v libwebp -quality 50 site/media/clouds-poster.webp
```

## Keys

| Key | Action |
| --- | --- |
| Enter | run |
| Shift+Enter | new line |
| Up / Down | command history (saved in localStorage) |
| Tab | autocomplete globals, `obj.prop` chains and commands |
| Ctrl+L | clear screen |
| Ctrl+C | cancel the current line |

## Customise

- Quotes: `QUOTES` in `terminal.js`.
- Sunrise length: `--rise` in `style.css`.
- Colours: the `:root` variables in `style.css`.
