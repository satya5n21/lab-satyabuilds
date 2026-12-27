import * as THREE from 'three';

const vertex = /* glsl */ `
  attribute vec4 tint; attribute float size; varying vec4 vTint; uniform float px;
  void main() {
    vTint = tint;
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    gl_Position = projectionMatrix * mv;
    gl_PointSize = size * px * projectionMatrix[1][1] / max(0.1, -mv.z);
  }`;

/** One pool of twinkling dust for every burst and trail. */
export class Sparkles {
  private static readonly MAX = 500;
  readonly points: THREE.Points;
  private pos = new Float32Array(Sparkles.MAX * 3);
  private tint = new Float32Array(Sparkles.MAX * 4);
  private size = new Float32Array(Sparkles.MAX);
  private vel = new Float32Array(Sparkles.MAX * 3);
  private life = new Float32Array(Sparkles.MAX);
  private span = new Float32Array(Sparkles.MAX).fill(1);
  private base = new Float32Array(Sparkles.MAX);
  private next = 0;
  private c = new THREE.Color();

  constructor(px: { value: number }) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3));
    g.setAttribute('tint', new THREE.BufferAttribute(this.tint, 4));
    g.setAttribute('size', new THREE.BufferAttribute(this.size, 1));
    this.points = new THREE.Points(g, new THREE.ShaderMaterial({
      uniforms: { px }, vertexShader: vertex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      fragmentShader: /* glsl */ `
        varying vec4 vTint;
        void main() {
          vec2 p = abs(gl_PointCoord - 0.5) * 2.0;
          float star = max(0.0, 1.0 - pow(p.x, 0.55) - pow(p.y, 0.55)) * 3.0;
          float core = smoothstep(0.42, 0.0, length(p));
          gl_FragColor = vec4(mix(vTint.rgb, vec3(1.0), core * 0.7), vTint.a * clamp(star + core, 0.0, 1.0));
          #include <colorspace_fragment>
        }`,
    }));
    this.points.frustumCulled = false;
    this.points.renderOrder = 5;
  }

  emit(at: THREE.Vector3, color: number, { speed = 0.6, up = 0.6, size = 0.07, life = 1.1, spread = 0 } = {}) {
    const i = this.next, r = () => Math.random() * 2 - 1;
    this.next = (i + 1) % Sparkles.MAX;
    this.pos.set([at.x + r() * spread, at.y + r() * spread, at.z + r() * spread], i * 3);
    this.vel.set([r() * speed, r() * speed * 0.6 + up, r() * speed], i * 3);
    this.c.set(color).toArray(this.tint, i * 4);
    this.base[i] = size * (0.6 + Math.random() * 0.8);
    this.span[i] = this.life[i] = life * (0.6 + Math.random() * 0.8);
  }
  burst(at: THREE.Vector3, colors: number[], count: number, opts?: Parameters<Sparkles['emit']>[2]) {
    for (let i = 0; i < count; i++) this.emit(at, colors[i % colors.length], opts);
  }

  update(dt: number, t: number) {
    let alive = 0;
    for (let i = 0; i < Sparkles.MAX; i++) {
      if (this.life[i] <= 0) continue;
      this.life[i] -= dt;
      alive++;
      const k = Math.max(0, this.life[i] / this.span[i]);
      this.vel[i * 3 + 1] -= 0.9 * dt;
      for (let a = 0; a < 3; a++) {
        this.vel[i * 3 + a] *= 1 - 1.4 * dt;
        this.pos[i * 3 + a] += this.vel[i * 3 + a] * dt;
      }
      this.tint[i * 4 + 3] = Math.min(1, k * 2) * (0.7 + 0.3 * Math.sin(t * 22 + i));
      this.size[i] = k > 0 ? this.base[i] : 0;
    }
    // Nothing to draw or send to the GPU most of the time.
    this.points.visible = alive > 0;
    if (alive) for (const a of Object.values(this.points.geometry.attributes)) a.needsUpdate = true;
  }
}

/** Soap bubbles drifting up through a box that follows the camera, so they are always all around you. */
export class Bubbles {
  readonly points: THREE.Points;
  private u = { px: { value: 1 }, time: { value: 0 }, eye: { value: new THREE.Vector3() }, amount: { value: 0 } };
  on = false;
  constructor(px: { value: number }, count = 130) {
    this.u.px = px;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(count * 3).map(() => Math.random()), 3));
    this.points = new THREE.Points(g, new THREE.ShaderMaterial({
      uniforms: this.u, transparent: true, depthWrite: false,
      vertexShader: /* glsl */ `
        uniform float px, time, amount; uniform vec3 eye; varying float fade, hue;
        const vec3 BOX = vec3(6.0, 4.0, 6.0);
        void main() {
          float k = fract(position.x * 17.0 + position.z * 31.0);
          vec3 p = position * BOX;
          p.y += time * (0.1 + k * 0.14);
          p.x += sin(time * (0.5 + k) + position.z * 40.0) * 0.18;
          p.z += cos(time * (0.4 + k) + position.x * 40.0) * 0.18;
          vec3 d = mod(p - eye, BOX) - BOX * 0.5;
          vec4 mv = viewMatrix * vec4(eye + d, 1.0);
          float dist = length(d);
          fade = smoothstep(3.0, 1.8, dist) * smoothstep(0.35, 0.8, dist) * step(k, amount);
          hue = k * 6.3 + time * 0.5;
          gl_Position = projectionMatrix * mv;
          gl_PointSize = (0.05 + 0.08 * k) * px * projectionMatrix[1][1] / max(0.2, -mv.z);
        }`,
      fragmentShader: /* glsl */ `
        varying float fade, hue;
        void main() {
          vec2 p = gl_PointCoord * 2.0 - 1.0;
          float r = length(p);
          if (r > 1.0) discard;
          float rim = smoothstep(0.55, 0.93, r) * smoothstep(1.0, 0.94, r);
          float shine = smoothstep(0.2, 0.08, length(p - vec2(-0.38, -0.42)));
          vec3 film = 0.75 + 0.25 * cos(hue + p.x * 2.0 + p.y * 3.0 + vec3(0.0, 2.1, 4.2));
          gl_FragColor = vec4(mix(film, vec3(1.0), shine), fade * max(0.06 + rim * 0.7, shine * 0.95));
        }`,
    }));
    this.points.frustumCulled = false;
    this.points.renderOrder = 4;
  }
  update(dt: number, eye: THREE.Vector3) {
    this.u.time.value += dt;
    this.u.eye.value.copy(eye);
    this.u.amount.value = THREE.MathUtils.damp(this.u.amount.value, this.on ? 1 : 0, 2, dt);
    this.points.visible = this.u.amount.value > 0.01;
  }
}
