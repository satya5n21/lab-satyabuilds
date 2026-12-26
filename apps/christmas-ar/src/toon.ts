import * as THREE from 'three';
import { mergeGeometries, mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

const ramp = new THREE.DataTexture(new Uint8Array([120, 120, 205, 255]), 4, 1, THREE.RedFormat);
ramp.minFilter = ramp.magFilter = THREE.NearestFilter;
ramp.needsUpdate = true;

export type Paint = [base: number, second?: number, third?: number];

/** Cel-shaded material. The mesh's UVs are paint masks: u blends in the second colour, 1 - v the third. */
export function toon([base, second = base, third = base]: Paint) {
  const mat = new THREE.MeshToonMaterial({ color: base, gradientMap: ramp });
  mat.defines = { ...mat.defines, USE_UV: '' };
  mat.customProgramCacheKey = () => 'toon-paint';
  mat.onBeforeCompile = (s) => {
    s.uniforms.paintB = { value: new THREE.Color(second) };
    s.uniforms.paintC = { value: new THREE.Color(third) };
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform vec3 paintB, paintC;')
      .replace(
        '#include <color_fragment>',
        `vec2 paint = smoothstep(0.44, 0.56, vec2(vUv.x, 1.0 - vUv.y));
         diffuseColor.rgb = mix(mix(diffuseColor.rgb, paintB, paint.x), paintC, paint.y);`,
      );
  };
  return mat;
}

/** After everything solid, so the GPU skips all of an outline except the thin edge that shows. */
const OUTLINES = 1;
const inks = new Map<string, THREE.Material>();
function ink(color: number, width: number) {
  const key = `${color}/${width}`;
  let mat = inks.get(key);
  if (!mat) {
    mat = new THREE.MeshBasicMaterial({ color, side: THREE.BackSide });
    mat.customProgramCacheKey = () => 'outline';
    mat.onBeforeCompile = (s) => {
      s.uniforms.inkWidth = { value: width };
      s.vertexShader = s.vertexShader
        .replace('#include <common>', '#include <common>\nuniform float inkWidth;')
        .replace('#include <begin_vertex>', 'vec3 transformed = position + normal * inkWidth;');
    };
    inks.set(key, mat);
  }
  return mat;
}

/** Adds an inverted-hull ink outline that follows the same skeleton. */
export function outlineSkinned(mesh: THREE.SkinnedMesh, color: number, width: number) {
  const hull = new THREE.SkinnedMesh(mesh.geometry, ink(color, width));
  hull.bind(mesh.skeleton, mesh.bindMatrix);
  hull.frustumCulled = false;
  hull.renderOrder = OUTLINES;
  mesh.parent!.add(hull);
}

/** Same for rigid meshes. Corners are welded first, so hard edges don't split the line. */
export function outline(mesh: THREE.Mesh, color = 0x3a1a1c, width = 0.004) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', mesh.geometry.getAttribute('position'));
  if (mesh.geometry.index) g.setIndex(mesh.geometry.index);
  const welded = mergeVertices(g, 1e-4);
  welded.computeVertexNormals();
  const hull = new THREE.Mesh(welded, ink(color, width));
  hull.renderOrder = OUTLINES;
  mesh.add(hull);
  return mesh;
}

const clayMat = new THREE.MeshToonMaterial({ vertexColors: true, gradientMap: ramp });

/** Models a rigid object from coloured shapes and bakes them into one mesh, so each costs two draw calls. */
export function clay(parts: [shape: THREE.BufferGeometry, color: number][], line: { ink?: number; width?: number } = {}) {
  const c = new THREE.Color();
  const baked = parts.map(([shape, color]) => {
    const g = shape.index ? shape.toNonIndexed() : shape;
    for (const name of Object.keys(g.attributes)) if (name !== 'position' && name !== 'normal') g.deleteAttribute(name);
    c.set(color);
    const n = g.getAttribute('position').count;
    g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(n * 3).map((_, i) => c.toArray()[i % 3]), 3));
    return g;
  });
  // Sharing corners between triangles means several times fewer points for the phone to process.
  return outline(new THREE.Mesh(mergeVertices(mergeGeometries(baked), 1e-5), clayMat), line.ink, line.width);
}

/** Shape helpers for `clay`: build at the origin, then put in place. */
export function at(g: THREE.BufferGeometry, x: number, y: number, z: number, rx = 0, ry = 0, rz = 0) {
  return g.applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rx, ry, rz)).setPosition(x, y, z));
}
export const ball = (rx: number, ry = rx, rz = rx, detail = 12) => new THREE.SphereGeometry(1, detail, Math.ceil(detail * 0.7)).scale(rx, ry, rz);
export const tube = (pts: [number, number, number][], r: number, closed = false, sides = 6) =>
  new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p)), closed), pts.length * 3, r, sides, closed);

/** Soft round spot, used for contact shadows and glows. */
export function spot(rgb: string, stops: [at: number, alpha: number][]) {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d')!;
  const grad = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  for (const [p, a] of stops) grad.addColorStop(p, `rgba(${rgb},${a})`);
  g.fillStyle = grad;
  g.fillRect(0, 0, 128, 128);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

const shadowMap = spot('30,16,20', [[0, 0.6], [0.45, 0.34], [1, 0]]);
export function blobShadow(radius: number) {
  const m = new THREE.Mesh(
    new THREE.PlaneGeometry(radius * 2, radius * 2).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({ map: shadowMap, transparent: true, depthWrite: false }),
  );
  m.renderOrder = -1;
  return m;
}

export const glowMap = spot('255,255,255', [[0, 1], [0.25, 0.45], [1, 0]]);
export function glow(color: number, size: number, opacity = 0.9) {
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowMap, color, opacity, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
  s.scale.setScalar(size);
  return s;
}
