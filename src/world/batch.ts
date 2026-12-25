import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { makeSurfaces, type SurfaceKey } from './textures';

/** Tree trunks fade together with their leaves. */
export const BARK = 'wood:#6d5442';
/** Where the player stands, in view space. Trees and posts between the camera and the player open up around this point. */
export const focus = { value: new THREE.Vector4(0, 0, -1, 0) };
export function seeThrough(shader: { uniforms: Record<string, THREE.IUniform>; vertexShader: string; fragmentShader: string }, leafy = false) {
  shader.uniforms.focus = focus;
  shader.fragmentShader = 'uniform vec4 focus;\n' + shader.fragmentShader.replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>
    if (focus.w > 0.0 && vViewPosition.z < -focus.z - 0.9 && cameraPosition.y - dot(viewMatrix[1].xyz, vViewPosition) > ${leafy ? '0.9' : '1.5'}) {
      float gap = distance(-vViewPosition.xy / vViewPosition.z, focus.xy / -focus.z) * -focus.z;
      float solid = smoothstep(1.3, 2.4, gap)${leafy ? ' * smoothstep(-focus.z * 0.72, -focus.z * 0.86, vViewPosition.z)' : ''};
      if (solid < 0.02 || solid < fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453)) discard;
    }`);
}

/** Materials are shared by name: "siding:#aabbcc" is the siding surface tinted with that colour. */
export class Materials {
  private surfaces = makeSurfaces();
  private cache = new Map<string, THREE.MeshStandardMaterial>();
  glass = new THREE.MeshStandardMaterial({ color: '#8fb0b8', roughness: 0.08, metalness: 0.1, transparent: true, opacity: 0.45, emissive: '#ffc873', emissiveIntensity: 0 });
  lamp = new THREE.MeshStandardMaterial({ color: '#fff3d6', emissive: '#ffd58a', emissiveIntensity: 0.3 });

  get(key: string): THREE.Material {
    if (key === 'glass') return this.glass;
    if (key === 'lamp') return this.lamp;
    let m = this.cache.get(key);
    if (m) return m;
    const [name, color = '#ffffff'] = key.split(':');
    if (name === 'solid' || name === 'metal') m = new THREE.MeshStandardMaterial({ color, roughness: name === 'metal' ? 0.38 : 0.75, metalness: name === 'metal' ? 0.7 : 0 });
    else {
      const s = this.surfaces[name as SurfaceKey];
      m = new THREE.MeshStandardMaterial({ color, map: s.map, bumpMap: s.bump, bumpScale: s.bumpScale, roughness: s.rough });
    }
    m.onBeforeCompile = (sh) => seeThrough(sh, key === BARK);
    m.customProgramCacheKey = () => (key === BARK ? 'leafy' : 'plain');
    this.cache.set(key, m);
    return m;
  }
  size(key: string) { return this.surfaces[key.split(':')[0] as SurfaceKey]?.size ?? 1; }
}

const up = new THREE.Vector3(0, 1, 0);
/** Collects shapes, lays textures over them in world scale, and merges each material into one mesh. */
export class Batch {
  private parts = new Map<string, THREE.BufferGeometry[]>();
  constructor(private mats: Materials, public origin = new THREE.Matrix4()) {}

  add(key: string, geometry: THREE.BufferGeometry, matrix = new THREE.Matrix4()) {
    const g = geometry.index ? geometry.toNonIndexed() : geometry.clone();
    for (const name of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(name)) g.deleteAttribute(name);
    g.applyMatrix4(matrix);
    const p = g.attributes.position as THREE.BufferAttribute, uv = new Float32Array(p.count * 2), size = this.mats.size(key);
    const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), n = new THREE.Vector3(), t = new THREE.Vector3(), s = new THREE.Vector3();
    for (let i = 0; i < p.count; i += 3) {
      a.fromBufferAttribute(p, i); b.fromBufferAttribute(p, i + 1); c.fromBufferAttribute(p, i + 2);
      n.subVectors(b, a).cross(t.subVectors(c, a)).normalize();
      if (Math.abs(n.y) > 0.98 || n.lengthSq() < 0.5) { t.set(1, 0, 0); s.set(0, 0, -1); } else { t.crossVectors(up, n).normalize(); s.crossVectors(n, t); }
      [a, b, c].forEach((v, k) => { uv[(i + k) * 2] = v.dot(t) / size; uv[(i + k) * 2 + 1] = v.dot(s) / size; });
    }
    g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    const list = this.parts.get(key); if (list) list.push(g); else this.parts.set(key, [g]);
    return this;
  }
  box(key: string, x: number, y: number, z: number, w: number, h: number, d: number, ry = 0, rx = 0, rz = 0) {
    return this.add(key, new THREE.BoxGeometry(w, h, d), place(x, y, z, ry, rx, rz));
  }
  soft(key: string, x: number, y: number, z: number, w: number, h: number, d: number, r = 0.05, ry = 0, rx = 0, rz = 0) {
    return this.add(key, new RoundedBoxGeometry(w, h, d, 3, Math.min(r, w / 2.01, h / 2.01, d / 2.01)), place(x, y, z, ry, rx, rz));
  }
  tube(key: string, x: number, y: number, z: number, r0: number, r1: number, h: number, seg = 12, rx = 0, rz = 0) {
    return this.add(key, new THREE.CylinderGeometry(r1, r0, h, seg), place(x, y, z, 0, rx, rz));
  }
  ball(key: string, x: number, y: number, z: number, r: number, sy = 1, sx = 1, sz = 1) {
    return this.add(key, new THREE.SphereGeometry(r, 16, 12), new THREE.Matrix4().makeScale(sx, sy, sz).setPosition(x, y, z));
  }
  /** A six-sided slab from four bottom corners (anticlockwise from above) pushed up by a thickness. */
  slab(key: string, corners: [number, number, number][], thick: number) {
    const lo = corners.map((c) => new THREE.Vector3(...c)), hi = lo.map((v) => v.clone().setY(v.y + thick));
    const quads = [[hi[0], hi[1], hi[2], hi[3]], [lo[3], lo[2], lo[1], lo[0]], ...[0, 1, 2, 3].map((i) => [lo[i], lo[(i + 1) % 4], hi[(i + 1) % 4], hi[i]])];
    return this.add(key, fromTriangles(quads.flatMap(([a, b, c, d]) => [a, b, c, a, c, d])));
  }
  /** A triangular prism, for gable ends. */
  gable(key: string, a: [number, number, number], b: [number, number, number], top: [number, number, number], thick: THREE.Vector3) {
    const f = [a, b, top].map((v) => new THREE.Vector3(...v)), k = f.map((v) => v.clone().sub(thick));
    const t = [f[0], f[1], f[2], k[1], k[0], k[2]];
    for (let i = 0; i < 3; i++) { const j = (i + 1) % 3; t.push(k[i], k[j], f[j], k[i], f[j], f[i]); }
    return this.add(key, fromTriangles(t));
  }
  build(shadow = true): THREE.Group {
    const group = new THREE.Group();
    for (const [key, list] of this.parts) {
      const mesh = new THREE.Mesh(mergeGeometries(list), this.mats.get(key));
      mesh.castShadow = shadow && key !== 'glass'; mesh.receiveShadow = true;
      group.add(mesh); list.forEach((g) => g.dispose());
    }
    group.applyMatrix4(this.origin);
    return group;
  }
}
function fromTriangles(v: THREE.Vector3[]) {
  const g = new THREE.BufferGeometry().setFromPoints(v);
  g.computeVertexNormals();
  return g;
}
export function place(x: number, y: number, z: number, ry = 0, rx = 0, rz = 0) {
  return new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rx, ry, rz, 'YXZ')).setPosition(x, y, z);
}
