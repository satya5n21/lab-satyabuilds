import '@fontsource/cherry-bomb-one/latin-400.css';
import '@fontsource-variable/nunito/wght.css';
import './style.css';
import * as THREE from 'three';
import { startCamera, visibleFov, type CameraError } from './camera-feed';
import { greetingLink, readGreeting, share } from './greeting';
import { Cat } from './items/cat';
import { Dog } from './items/dog';
import type { Item, World } from './items/item';
import { Kid } from './items/kid';
import { Laptop } from './items/laptop';
import { Walker } from './items/walker';
import { Labels, type Findable } from './labels';
import { Bubbles, Sparkles } from './particles';
import { snapPage, snapXR } from './photo';
import { sound } from './sound';
import { DragTracker, MotionTracker, type Tracker } from './tracking';
import { XRWorld } from './xr';

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const video = $<HTMLVideoElement>('camera');
const canvas = $<HTMLCanvasElement>('scene');
const stage = $('stage');
const openButton = $<HTMLButtonElement>('open');
const root = document.documentElement;
const greeting = readGreeting();

/** How high people usually hold a phone. Without WebXR the floor is simply y = 0. */
const EYE = 1.4;

// ------------------------------------------------------------------ scene
const renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true, powerPreference: 'high-performance' });
renderer.setClearColor(0, 0);
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(40, 1, 0.05, 60);
scene.add(new THREE.HemisphereLight(0xffffff, 0xf3ead8, 1.9));
const sun = new THREE.DirectionalLight(0xffffff, 1.7);
sun.position.set(-1.2, 2.4, 1.8);
scene.add(sun);

const px = { value: 1 }; // half the picture height, in pixels, for sizing particles
const sparkles = new Sparkles(px);
const bubbles = new Bubbles(px);
scene.add(sparkles.points, bubbles.points);

/** Marks the spot on the floor where the next thing will land. */
const aim = new THREE.Group();
{
  const mat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.92, depthWrite: false });
  aim.add(new THREE.Mesh(new THREE.RingGeometry(0.135, 0.15, 48).rotateX(-Math.PI / 2), mat));
  const pad = (x: number, z: number, rx: number, rz: number) => aim.add(new THREE.Mesh(new THREE.CircleGeometry(1, 24).rotateX(-Math.PI / 2).scale(rx, 1, rz).translate(x, 0, z), mat));
  pad(0, 0.03, 0.042, 0.034); // a paw print in a ring
  for (const [x, z] of [[-0.062, -0.012], [-0.024, -0.05], [0.024, -0.05], [0.062, -0.012]]) pad(x, z, 0.016, 0.021);
  aim.visible = false;
  scene.add(aim);
}

const kid = new Kid();
const dog = new Dog();
const laptop = new Laptop();
let cats: Cat[] = [];
let walkers: Walker[] = [];
let items: Item[] = [];
const labels = new Labels($('labels'));
const world: World = { camera: new THREE.Vector3(), sparkles, laptop: null, obstacles: [], walkers: [] };

// ------------------------------------------------------------------ state
let tracker: Tracker | null = null;
let xr: XRWorld | null = null;
let live = false; // false while the start screen is showing
let wantPhoto = false;
let chosen: Item | null = null; // the one two fingers resize
const onFloor = new THREE.Vector3();
let hasFloor = false;

/** Pixels per point. Drops step by step on phones that can't keep up. */
let sharpness = Math.min(devicePixelRatio, 1.5);
const pace = { frames: 0, time: 0, before: 0, settled: false, warmup: 0 };
function keepUp(seconds: number) {
  if (xr || pace.settled || seconds > 0.25) return;
  if (pace.warmup > 0) { pace.warmup -= seconds; return; } // opening the camera or placing something stutters on any phone
  pace.frames++;
  pace.time += seconds;
  if (pace.time < 1) return;
  const ms = (pace.time / pace.frames) * 1000;
  pace.frames = pace.time = 0;
  if (pace.before && ms > pace.before * 0.93) { // it didn't help (battery saver, say), so look sharp instead
    sharpness += 0.25;
    pace.before = 0;
    pace.settled = true;
    resize();
    return;
  }
  pace.before = 0;
  if (ms < 20 || sharpness <= 1) return;
  pace.before = ms;
  sharpness = Math.max(1, sharpness - 0.25);
  resize();
}

/** Remembers a yes or no on this phone. */
const recall = (key: string, unset = false) => { try { return (localStorage.getItem(key) ?? (unset ? '1' : '0')) === '1'; } catch { return unset; } };
const remember = (key: string, yes: boolean) => { try { localStorage.setItem(key, yes ? '1' : '0'); } catch { /* private browsing */ } };

/** Walk-around AR runs floor tracking next to everything else, too much for some phones. Watch its first seconds and offer the other mode. */
const xrPace = { frames: 0, time: 0, done: false };
function watchXR(seconds: number) {
  if (xrPace.done || seconds > 1) return;
  xrPace.time += seconds;
  if (xrPace.time < 1.5) return; // starting up is always slow
  xrPace.frames++;
  if (xrPace.time < 5) return;
  xrPace.done = true;
  const slow = xrPace.frames / (xrPace.time - 1.5) < 24;
  remember('xr-slow', slow);
  if (!slow) return;
  smooth.checked = recall('smooth', true); // next time starts smooth, unless they chose otherwise
  $('toast').hidden = true;
  $('struggling').hidden = false;
}

function resize() {
  if (!xr) {
    renderer.setPixelRatio(Math.min(devicePixelRatio, sharpness));
    renderer.setSize(innerWidth, innerHeight, false);
    camera.aspect = innerWidth / innerHeight;
    camera.fov = live ? visibleFov(video, innerWidth, innerHeight) : 30;
    camera.updateProjectionMatrix();
  }
  px.value = (innerHeight * Math.min(devicePixelRatio, sharpness)) / 2;
}
addEventListener('resize', resize);
video.addEventListener('resize', resize);

let toastTimer = 0;
function toast(text: string, seconds = 5) {
  const el = $('toast');
  el.textContent = text;
  el.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => (el.hidden = true), seconds * 1000);
}

// ------------------------------------------------------------------ start screen
/** Fits the gang between the title and the panel, whatever the screen shape. */
function posterCamera() {
  const wide = innerWidth > innerHeight && innerHeight <= 520;
  const a = $('title').getBoundingClientRect(), b = $('start-panel').getBoundingClientRect();
  const x0 = wide ? a.right : 0, x1 = wide ? b.left : innerWidth, y0 = wide ? 0 : a.bottom, y1 = wide ? innerHeight * 0.92 : b.top - 8;
  const tan = Math.tan((camera.fov * Math.PI) / 360);
  const perPx = Math.max(1.22 / Math.max(120, y1 - y0), 1.42 / (x1 - x0)); // metres per pixel in the middle of the group
  const dist = (perPx * innerHeight) / (2 * tan);
  camera.position.set(0, 0.36 + dist * 0.16, dist);
  camera.lookAt(0, 0.36, 0);
  camera.setViewOffset(innerWidth, innerHeight, innerWidth / 2 - (x0 + x1) / 2, innerHeight / 2 - (y0 + y1) / 2 - 6, innerWidth, innerHeight);
}

function showPoster() {
  live = false;
  const group: [Item, number, number, number][] = [
    [kid, 0, -0.14, 0], [cats[0], -0.36, 0.12, 0.3], [dog, 0.37, 0.06, -0.3], [cats[2], -0.58, -0.22, 0.35], [cats[1], 0.62, -0.26, -0.35], [laptop, 0.02, 0.42, 0.12],
  ];
  for (const i of items) { i.scale = 1; i.placed = false; i.root.removeFromParent(); }
  for (const [i, x, z, yaw] of group) { scene.add(i.root); i.place(new THREE.Vector3(x, 0, z), yaw); }
  for (const w of walkers) w.pose();
  labels.clear();
}

if (greeting) {
  $('title').textContent = `${greeting.from} sent you a hello`;
  $('start-text').textContent = 'Open your camera, place the kid in your room, then tap to hear the message.';
}

// ------------------------------------------------------------------ opening and closing the camera
const CAMERA_HELP: Record<CameraError, string> = {
  insecure: 'The camera only works on a secure (https) page, so here is the gang without it.',
  denied: 'Camera access is off. Allow it in your browser’s site settings, then reload.',
  missing: 'No camera could be opened. If you came from another app, open this page in Safari or Chrome.',
};

openButton.addEventListener('click', async () => {
  openButton.disabled = true;
  openButton.textContent = 'Opening camera…';
  sound.unlock();
  let problem: CameraError | null = null;
  if (!smooth.checked && (await XRWorld.supported())) xr = await XRWorld.start(renderer, $('ui'), recall('xr-slow'));
  if (xr) {
    root.classList.add('xr');
    Object.assign(xrPace, { frames: 0, time: 0, done: false });
    xr.session.addEventListener('end', () => { xr = null; renderer.xr.enabled = false; root.classList.remove('xr'); close(); });
  } else {
    // iPhones only show the motion prompt while the tap still counts, so it comes before the camera.
    tracker = await MotionTracker.start();
    problem = await startCamera(video);
    tracker ??= new DragTracker();
  }

  for (const i of items) { i.placed = false; i.root.removeFromParent(); }
  live = true;
  chosen = null;
  root.classList.add('live');
  $('start').hidden = true;
  $('hud').hidden = false;
  camera.clearViewOffset();
  camera.position.set(0, EYE, 0);
  resize();
  tracker?.update(camera, 0);
  refreshTray();
  if (problem) toast(CAMERA_HELP[problem], 9);
  else if (xr) toast('Move your phone slowly over the floor, then pick something below.', 8);
  else if (tracker!.kind === 'motion') toast('Point at the floor, then pick something below.', 8);
  else if (matchMedia('(pointer: coarse)').matches) toast('Motion sensors are off, so drag to look around. To use them, reload and allow motion access.', 9);
  else toast('Drag to look around, then pick something below.', 8);
});

/** Back to the start screen. */
function close() {
  if (!live) return;
  tracker?.stop();
  tracker = null;
  (video.srcObject as MediaStream | null)?.getTracks().forEach((t) => t.stop());
  video.srcObject = null;
  video.classList.remove('on');
  for (const s of document.querySelectorAll<HTMLElement>('.sheet')) s.hidden = true;
  setMusic(false);
  aim.visible = false;
  root.classList.remove('live');
  $('hud').hidden = true;
  $('struggling').hidden = true;
  $('start').hidden = false;
  openButton.disabled = false;
  openButton.textContent = 'Open camera';
  showPoster();
  resize();
}
const smooth = $<HTMLInputElement>('smooth');
smooth.checked = recall('smooth', recall('xr-slow'));
smooth.addEventListener('change', () => remember('smooth', smooth.checked));
$('stay').addEventListener('click', () => {
  $('struggling').hidden = true;
  smooth.checked = false;
  remember('smooth', false);
});
$('go-smooth').addEventListener('click', () => {
  smooth.checked = true;
  remember('smooth', true);
  // Our own 'end' listener was added first, so the start screen is back by the time this one runs.
  xr?.session.addEventListener('end', () => openButton.click());
  xr?.end();
});
$('leave').addEventListener('click', () => (xr ? xr.end() : close()));

// ------------------------------------------------------------------ placing things
const ray = new THREE.Raycaster();
const ndc = new THREE.Vector2();
const v = new THREE.Vector3();
const eye = new THREE.Vector3();

/** Where a line through the screen meets the floor, kept within comfortable reach. */
function floorAt(x: number, y: number, height: number, out: THREE.Vector3) {
  ray.setFromCamera(ndc.set(x, y), camera);
  const { origin, direction } = ray.ray;
  const drop = origin.y - height;
  const flat = v.copy(direction).setY(0);
  const slope = -direction.y / Math.max(1e-4, flat.length());
  const d = slope > 0.05 && drop > 0 ? THREE.MathUtils.clamp(drop / slope, 0.7, 4) : 4;
  if (flat.lengthSq() < 1e-6) flat.set(0, 0, -1);
  flat.setLength(d);
  return out.set(origin.x + flat.x, height, origin.z + flat.z);
}

/** The free spot nearest to where you asked, preferably one you can see, so things don't end up inside each other. */
function freeSpot(p: THREE.Vector3, item: Item) {
  const room = item.radius;
  const others = items.filter((o) => o !== item && o.placed);
  const columns = others.map((o) => ({ x: o.root.position.clone().project(camera).x, gap: 0.4 }));
  const reach = Math.hypot(p.x - eye.x, p.z - eye.z);
  let best = p, bestCost = Infinity;
  for (const r of [0, 0.3, 0.55, 0.8, 1.1, 1.4]) for (let i = 0; i < (r ? 16 : 1); i++) {
    const a = (i / 16) * Math.PI * 2, c = new THREE.Vector3(p.x + Math.sin(a) * r, p.y, p.z + Math.cos(a) * r);
    if (others.some((o) => Math.hypot(o.root.position.x - c.x, o.root.position.z - c.z) < o.radius * o.scale + room)) continue;
    if (Math.hypot(c.x - eye.x, c.z - eye.z) < 0.7) continue;
    const s = v.copy(c).project(camera);
    // The bottom of the screen is behind the buttons.
    const cost = r + Math.max(0, Math.hypot(c.x - eye.x, c.z - eye.z) - reach) * 2 + Math.max(0, Math.abs(s.x) - 0.5) * 4 + Math.max(0, -0.35 - s.y) * 4 + Math.max(0, s.y - 0.6) * 4
      + columns.reduce((sum, o) => sum + Math.max(0, o.gap - Math.abs(o.x - s.x)) * 3, 0); // don't stand in front of each other
    if (cost < bestCost) { best = c; bestCost = cost; }
  }
  return best;
}

const HINTS = new Map<Item, string>();
function put(item: Item, where: THREE.Vector3) {
  const p = freeSpot(where.clone(), item);
  scene.add(item.root);
  item.place(p, Math.atan2(eye.x - p.x, eye.z - p.z));
  chosen = item;
  sound.pop();
  sparkles.burst(p, [0xffffff, 0xffd23f], 18, { speed: 0.7, up: 0.7 });
  if (item instanceof Cat || item === dog || item === kid) (item as Cat | Dog | Kid).greet();
  refreshTray();
  const hint = HINTS.get(item);
  if (hint) { toast(hint, 6); HINTS.delete(item); }
}

/** What a tap on the empty floor would place, and which button is highlighted. */
const upNext = () => (greeting && !kid.placed ? kid : items.find((i) => !i.placed));

const buttons = new Map<Item, HTMLButtonElement>();
function refreshTray() {
  pace.settled = false; // there is more to draw now, so check the speed again
  pace.frames = pace.time = pace.before = 0;
  pace.warmup = 1.5;
  world.laptop = laptop.placed ? laptop : null;
  world.obstacles = items.filter((i) => i.placed);
  world.walkers = walkers.filter((w) => w.placed);
  const next = upNext();
  for (const [item, b] of buttons) {
    b.classList.toggle('placed', item.placed);
    b.classList.toggle('next', item === next);
    b.setAttribute('aria-label', item.placed ? `Move the ${item.name.toLowerCase()} here` : `Place the ${item.name.toLowerCase()}`);
  }
}

/** The buttons show the real models, drawn once at start-up. */
function buildTray() {
  const size = 240, cam = new THREE.PerspectiveCamera(20, 1, 0.1, 20);
  renderer.setPixelRatio(1);
  renderer.setSize(size, size, false);
  const hide = [bubbles.points, sparkles.points];
  hide.forEach((o) => (o.visible = false));
  for (const item of items) {
    scene.add(item.root);
    item.root.position.set(0, 0, 0);
    item.root.rotation.y = item === kid ? 0.2 : 0.42;
    item.shadow.visible = false;
    for (let i = 0; i < 40; i++) item.update(0.03, world);
    if (item instanceof Walker) { item.pose(); for (let i = 0; i < 20; i++) item.update(0.03, world); }
    const h = (item === laptop ? 0.52 : item.height) * 1.22, d = h / 2 / Math.tan(THREE.MathUtils.degToRad(10));
    cam.position.set(0, h * 0.44 + d * 0.16, d * 1.02);
    cam.lookAt(0, h * 0.44, 0);
    renderer.render(scene, cam);
    const b = document.createElement('button');
    b.type = 'button';
    const img = new Image();
    img.src = canvas.toDataURL();
    img.alt = '';
    b.append(img, item.name);
    b.addEventListener('click', () => {
      const at = xr?.hasHit ? xr.hit : floorAt(0, -0.05, floorY(), new THREE.Vector3());
      put(item, at);
    });
    $('tray').append(b);
    buttons.set(item, b);
    item.shadow.visible = true;
    item.root.removeFromParent();
  }
  // Draw everything once, so nothing has to be prepared the first time it appears.
  hide.forEach((o) => (o.visible = true));
  for (const item of items) scene.add(item.root);
  scene.traverse((o) => { o.userData.culled = o.frustumCulled; o.frustumCulled = false; });
  renderer.render(scene, cam);
  scene.traverse((o) => { o.frustumCulled = o.userData.culled; });
  for (const item of items) item.root.removeFromParent();
}

/** WebXR reports the real height; before the first hit, and without WebXR, the floor is 0. */
const floorY = () => (xr && hasFloor ? onFloor.y : 0);

// ------------------------------------------------------------------ touching things
interface Finger { x: number; y: number; x0: number; y0: number; moved: boolean }
const fingers = new Map<number, Finger>();
let grabbed: Item | null = null;
let pinch: { gap: number; angle: number; scale: number; yaw: number } | null = null;

const toNdc = (f: { x: number; y: number }): [number, number] => [(f.x / innerWidth) * 2 - 1, 1 - (f.y / innerHeight) * 2];
function itemAt(f: { x: number; y: number }) {
  ray.setFromCamera(ndc.set(...toNdc(f)), camera);
  const hit = ray.intersectObjects(items.filter((i) => i.placed).map((i) => i.hitbox), false)[0];
  return (hit?.object.userData.item as Item | undefined) ?? null;
}
const spread = () => {
  const [a, b] = [...fingers.values()];
  return { gap: Math.hypot(a.x - b.x, a.y - b.y), angle: Math.atan2(b.y - a.y, b.x - a.x) };
};

stage.addEventListener('pointerdown', (e) => {
  try { stage.setPointerCapture(e.pointerId); } catch { /* the finger is already gone */ }
  const f = { x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY, moved: false };
  fingers.set(e.pointerId, f);
  if (fingers.size === 1) {
    grabbed = itemAt(f);
    if (grabbed) chosen = grabbed;
  } else if (fingers.size === 2 && chosen?.placed) {
    pinch = { ...spread(), scale: chosen.scale, yaw: chosen.root.rotation.y };
    for (const o of fingers.values()) o.moved = true;
  }
});
stage.addEventListener('pointermove', (e) => {
  const f = fingers.get(e.pointerId);
  if (!f) return;
  const dx = e.clientX - f.x, dy = e.clientY - f.y;
  f.x = e.clientX;
  f.y = e.clientY;
  if (Math.hypot(f.x - f.x0, f.y - f.y0) > 9) f.moved = true;
  if (pinch && chosen && fingers.size === 2) {
    const now = spread();
    chosen.scale = THREE.MathUtils.clamp(pinch.scale * (now.gap / Math.max(20, pinch.gap)), 0.35, 2.4);
    if (!(chosen instanceof Walker)) chosen.root.rotation.y = pinch.yaw - (now.angle - pinch.angle);
  } else if (fingers.size === 1 && f.moved) {
    if (grabbed) {
      floorAt(...toNdc(f), grabbed.root.position.y, v2);
      grabbed.moveTo(v2.x, v2.z);
    } else tracker?.look(dx, dy);
  }
});
const v2 = new THREE.Vector3();
function lift(e: PointerEvent) {
  const f = fingers.get(e.pointerId);
  fingers.delete(e.pointerId);
  if (fingers.size < 2) pinch = null;
  if (!f || f.moved || e.type === 'pointercancel') { if (!fingers.size) grabbed = null; return; }
  if (grabbed) {
    grabbed.tapped(world);
    if (grabbed === laptop) toast(laptop.showing, 1.8);
  } else {
    // Tapping the floor calls everyone over; in an empty room it places the next thing.
    const at = floorAt(...toNdc(f), floorY(), new THREE.Vector3());
    const pals = walkers.filter((w) => w.placed), next = upNext();
    if (pals.length) {
      const r = pals.length > 1 ? 0.2 + pals.length * 0.055 : 0; // gather round the spot, not on top of each other
      pals.forEach((w, i) => {
        const a = (i / pals.length) * Math.PI * 2;
        w.call(new THREE.Vector3(at.x + Math.sin(a) * r, w.root.position.y, at.z + Math.cos(a) * r));
      });
      if (pals.some((w) => w instanceof Cat)) sound.mrrp(); else if (dog.placed) sound.woof(); else sound.giggle();
      sparkles.burst(at, [0xffffff], 8, { speed: 0.4, up: 0.25, size: 0.05 });
    } else if (next) put(next, at);
  }
  grabbed = null;
}
stage.addEventListener('pointerup', lift);
stage.addEventListener('pointercancel', lift);

// ------------------------------------------------------------------ messages from friends
let opened = false;
if (greeting) kid.onTap = () => {
  if (opened) return false;
  opened = true;
  sound.chime();
  $('card-title').textContent = 'A message for you';
  $('card-text').textContent = greeting.message;
  $('card-from').textContent = `From ${greeting.from}`;
  openSheet('card');
  return true;
};

function openSheet(id: string) { $(id).hidden = false; }
for (const b of document.querySelectorAll<HTMLElement>('[data-close]')) b.addEventListener('click', () => (b.closest<HTMLElement>('.sheet')!.hidden = true));
addEventListener('keydown', (e) => { if (e.key === 'Escape') for (const s of document.querySelectorAll<HTMLElement>('.sheet')) s.hidden = true; });

const compose = () => { $('card').hidden = true; openSheet('compose'); $('from').focus({ preventScroll: true }); };
$('send').addEventListener('click', compose);
$('card-send').addEventListener('click', compose);
$('compose').addEventListener('submit', async (e) => {
  e.preventDefault();
  const from = $<HTMLInputElement>('from').value.trim(), message = $<HTMLTextAreaElement>('message').value.trim();
  const note = $('compose-note');
  if (!from || !message) { note.textContent = 'Add your name and a message first.'; return; }
  const url = greetingLink({ from, message });
  const how = await share({ title: 'A hello for you', text: `${from} sent a pal to say hello. Open it in your room:`, url });
  if (how === 'shared') { $('compose').hidden = true; toast('Your hello is on its way.'); }
  else if (how === 'copied') note.textContent = 'Link copied. Paste it into a message.';
  else if (how === 'failed') note.textContent = `Copy this link: ${url}`;
});

// ------------------------------------------------------------------ photo, bubbles, music
let photoFile: File | null = null;
$('shutter').addEventListener('click', () => { wantPhoto = true; });

/** Runs inside the frame that was just drawn, while its pixels are still there. */
async function takePhoto(frame?: XRFrame) {
  wantPhoto = false;
  let picture: Promise<Blob>;
  try {
    if (xr) {
      const view = frame && xr.cameraView(frame);
      if (!view) return toast('Take a screenshot here, or use smooth mode for the photo button.', 5);
      picture = snapXR(renderer, scene, camera, view);
    } else {
      // One extra-sharp frame just for the photo.
      const usual = sharpness;
      sharpness = 2.5;
      resize();
      renderer.render(scene, camera);
      picture = snapPage(video, canvas);
      sharpness = usual;
      resize();
      renderer.render(scene, camera);
    }
    sound.shutter();
    document.body.classList.remove('flash');
    void document.body.offsetWidth;
    document.body.classList.add('flash');
    const blob = await picture;
    photoFile = new File([blob], 'my-room-pals.jpg', { type: 'image/jpeg' });
    const url = URL.createObjectURL(blob), img = $<HTMLImageElement>('photo-img');
    if (img.src) URL.revokeObjectURL(img.src);
    img.src = url;
    $<HTMLAnchorElement>('photo-save').href = url;
    $('photo-share').hidden = !navigator.canShare?.({ files: [photoFile] });
    openSheet('photo');
  } catch (e) {
    console.error(e);
    toast('That photo didn’t work. Take a screenshot instead.');
  }
}
$('photo-share').addEventListener('click', () => { if (photoFile) void share({ files: [photoFile] }); });

$('bubbles').setAttribute('aria-pressed', String(bubbles.on));
$('bubbles').addEventListener('click', () => { bubbles.on = !bubbles.on; $('bubbles').setAttribute('aria-pressed', String(bubbles.on)); });
function setMusic(on: boolean) { sound.music(on); $('music').setAttribute('aria-pressed', String(on && sound.playing)); }
$('music').addEventListener('click', () => { sound.unlock(); setMusic(!sound.playing); });
document.addEventListener('visibilitychange', () => sound.sleep(document.hidden));

// ------------------------------------------------------------------ every frame
const clock = new THREE.Timer();
clock.connect(document);
const lost: Findable[] = [];
const spots = new Map<Item, Findable>();

const inView = (p: THREE.Vector3) => { const q = v.copy(p).project(camera); return q.z < 1 && Math.abs(q.x) < 1; };

let report: ((start: number) => void) | null = null;
function draw(now?: number, frame?: XRFrame) {
  const start = performance.now();
  clock.update(now);
  const dt = Math.min(clock.getDelta(), 0.1);
  if (live) (xr ? watchXR : keepUp)(clock.getDelta());
  if (live) {
    if (xr && frame) {
      xr.update(frame);
      if (xr.hasHit) { onFloor.copy(xr.hit); hasFloor = true; }
    } else tracker?.update(camera, Math.min(clock.getDelta(), 0.25)); // real time, so the view never trails behind on a slow phone
  } else posterCamera();
  camera.updateMatrixWorld();
  camera.getWorldPosition(eye);
  world.camera.copy(eye);

  aim.visible = live && !wantPhoto && items.some((i) => !i.placed) && (!xr || xr.hasHit);
  if (aim.visible) {
    if (xr) aim.position.copy(xr.hit); else floorAt(0, -0.05, 0, aim.position);
    aim.position.y += 0.004;
    aim.rotation.y += dt * 0.4;
  }
  for (const i of items) if (i.placed) i.update(dt, world);
  sparkles.update(dt, clock.getElapsed());
  bubbles.update(dt, eye);

  renderer.render(scene, camera);
  if (wantPhoto && live) void takePhoto(frame);

  if (live) {
    lost.length = 0;
    // Arrows for the first few only; seven would bury the picture.
    for (const w of world.walkers) {
      if (lost.length === 3) break;
      let spot = spots.get(w);
      if (!spot) spots.set(w, (spot = { name: w.name, at: new THREE.Vector3() }));
      w.top(spot.at);
      if (!inView(spot.at)) lost.push(spot);
    }
    labels.update(camera, lost);
    report?.(start);
  }
}

// ------------------------------------------------------------------ start-up
// Ask early: the first answer can be slow, later ones are instant. Only phones that can do both get the switch.
void XRWorld.supported().then((yes) => { $('smooth-row').hidden = !yes; });

async function boot() {
  cats = await Cat.load(`${import.meta.env.BASE_URL}models/cat.glb`);
  walkers = [cats[0], dog, kid, ...cats.slice(1)];
  items = [cats[0], dog, kid, laptop, ...cats.slice(1)];
  for (const w of walkers) w.onSay = (text) => { if (live) labels.say(w, text); };
  buildTray();
  HINTS.set(cats[0], 'Tap the floor and everyone comes running. Tap the cat to pet it.');
  HINTS.set(dog, 'Tap the dog for a wag and a woof.');
  HINTS.set(kid, greeting ? `Tap the kid to hear what ${greeting.from} says.` : 'Tap the kid to start a dance party.');
  HINTS.set(laptop, 'Tap the laptop to change what’s on. Pinch to resize, drag to move.');
  resize();
  showPoster();
  renderer.setAnimationLoop(draw);
  openButton.textContent = 'Open camera';
  openButton.disabled = false;

  // On a computer, offer a code to carry on with a phone.
  if (!matchMedia('(pointer: coarse)').matches && !/^(localhost|127\.|\[::1\])/.test(location.hostname)) {
    const QR = await import('qrcode');
    await QR.toCanvas($<HTMLCanvasElement>('qr'), location.href, { width: 168, margin: 2, color: { dark: '#12302f', light: '#ffffff' } });
    $('desk').hidden = false;
  }
}

boot().catch((e) => {
  console.error(e);
  $('start-text').textContent = 'Room Pals couldn’t load. Check your connection and reload the page.';
  openButton.textContent = 'Reload';
  openButton.disabled = false;
  openButton.addEventListener('click', () => location.reload(), { capture: true });
});

// `npm run phone` only: prints how fast the phone is running in the terminal. Not part of the built site.
if (import.meta.env.DEV && import.meta.env.MODE === 'phone') {
  void import('./speed').then(({ speedReport }) => {
    report = speedReport(renderer, video, () => ({
      mode: xr ? `walk-around AR${recall('xr-slow') ? ' (light)' : ''}` : `smooth (${tracker?.kind ?? ''})`, bubbles: bubbles.on,
      placed: items.filter((i) => i.placed).map((i) => i.name.toLowerCase()).join('+') || 'nothing',
    }));
  });
}
if (import.meta.env.DEV) Object.assign(window, { ar: { renderer, sparkles, get cats() { return cats; }, dog, kid, laptop, get items() { return items; }, camera, scene, world, bubbles, get live() { return live; }, get xr() { return xr; } } });
