import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { makeCards, type CardKey } from './textures';
import { BARK, seeThrough, type Materials } from './batch';

let seed = 5;
const rnd = () => { seed = (seed * 48271) % 2147483647; return seed / 2147483647; };
const between = (a: number, b: number) => a + rnd() * (b - a);

export type PlantKind = 'oak' | 'maple' | 'pine' | 'bush' | 'rose' | 'daisy' | 'lupinBlue' | 'lupinPink' | 'lavender' | 'tuft';

/** Trees and flowers made of small cut-out cards, drawn with instancing so that a full street stays fast. */
export class Foliage {
  private cards = makeCards();
  private mats = new Map<CardKey, THREE.MeshLambertMaterial>();
  private spots = new Map<PlantKind, THREE.Matrix4[]>();
  readonly time = { value: 0 };
  constructor(private materials: Materials) {}

  add(kind: PlantKind, x: number, z: number, scale = 1, y = 0) {
    const s = scale * between(0.88, 1.12);
    const m = new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), rnd() * 6.28), new THREE.Vector3(s, s * between(0.92, 1.1), s));
    const list = this.spots.get(kind); if (list) list.push(m); else this.spots.set(kind, [m]);
  }

  private material(card: CardKey, sway: number) {
    let m = this.mats.get(card);
    if (m) return m;
    m = new THREE.MeshLambertMaterial({ map: this.cards[card], alphaTest: 0.45, side: THREE.DoubleSide, vertexColors: true });
    m.onBeforeCompile = (sh) => {
      seeThrough(sh, true);
      sh.uniforms.uTime = this.time;
      sh.vertexShader = 'uniform float uTime;\n' + sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
        #ifdef USE_INSTANCING
        vec2 at = instanceMatrix[3].xz;
        #else
        vec2 at = vec2(0.0);
        #endif
        float bend = max(0.0, position.y) * ${sway.toFixed(3)};
        transformed.x += sin(uTime * 1.3 + at.x * 0.7 + position.y * 0.8) * bend;
        transformed.z += cos(uTime * 1.1 + at.y * 0.6 + position.x) * bend * 0.7;`);
      // Cards keep their outward normals on both sides, so a crown shades like one soft shape.
      sh.fragmentShader = sh.fragmentShader.replace('#include <normal_fragment_begin>', THREE.ShaderChunk.normal_fragment_begin.replace('gl_FrontFacing ? 1.0 : - 1.0', '1.0'));
    };
    this.mats.set(card, m);
    return m;
  }

  /** Cards scattered over a set of round blobs. */
  private crown(blobs: [number, number, number, number, number][], per: number, size: number) {
    const parts: THREE.BufferGeometry[] = [];
    const floor = Math.min(...blobs.map((b) => b[1] - b[4])), top = Math.max(...blobs.map((b) => b[1] + b[4]));
    for (const [bx, by, bz, r, ry] of blobs) for (let i = 0; i < per; i++) {
      const u = rnd() * 2 - 1, a = rnd() * 6.283, q = Math.sqrt(1 - u * u), deep = 0.62 + 0.38 * Math.sqrt(rnd());
      const n = new THREE.Vector3(q * Math.cos(a), u, q * Math.sin(a));
      const g = new THREE.PlaneGeometry(size, size);
      g.applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rnd() * 6.3, rnd() * 6.3, rnd() * 6.3)));
      const c = new THREE.Vector3(bx + n.x * r * deep, by + n.y * ry * deep, bz + n.z * r * deep);
      g.translate(c.x, c.y, c.z);
      const light = 0.5 + 0.5 * ((c.y - floor) / (top - floor)) * (0.55 + 0.45 * deep) + between(-0.06, 0.06);
      paint(g, n.clone().multiplyScalar(0.75).setY(n.y * 0.6 + 0.45).normalize(), light);
      parts.push(g);
    }
    return mergeGeometries(parts);
  }
  /** Upright crossed cards, for flowers and grass. */
  private clump(count: number, spread: number, w: number, h: number) {
    const parts: THREE.BufferGeometry[] = [];
    for (let i = 0; i < count; i++) {
      const g = new THREE.PlaneGeometry(w, h).translate(0, h / 2, 0);
      const s = between(0.75, 1.15), a = rnd() * 6.283, r = Math.sqrt(rnd()) * spread;
      g.applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(between(-0.15, 0.15), rnd() * 3.14, between(-0.15, 0.15))));
      g.scale(s, s, s); g.translate(Math.cos(a) * r, 0, Math.sin(a) * r);
      paint(g, new THREE.Vector3(0, 1, 0.25).normalize(), between(0.85, 1.05), h);
      parts.push(g);
    }
    return mergeGeometries(parts);
  }

  build(): THREE.Group {
    const group = new THREE.Group();
    const instance = (geo: THREE.BufferGeometry, mat: THREE.Material, at: THREE.Matrix4[], shadow: boolean) => {
      const m = new THREE.InstancedMesh(geo, mat, at.length); at.forEach((x, i) => m.setMatrixAt(i, x));
      m.castShadow = shadow; m.receiveShadow = true; group.add(m);
    };
    const bark = this.materials.get(BARK);
    const trunk = (branches: [number, number, number][], h: number, r: number) => {
      const parts = [new THREE.CylinderGeometry(r * 0.6, r * 1.25, h, 9).translate(0, h / 2, 0)];
      for (const [x, y, z] of branches) {
        const from = new THREE.Vector3(0, h * 0.72, 0), to = new THREE.Vector3(x, y, z), d = to.clone().sub(from);
        parts.push(new THREE.CylinderGeometry(r * 0.2, r * 0.5, d.length(), 7).applyMatrix4(new THREE.Matrix4().compose(from.clone().add(to).multiplyScalar(0.5), new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.clone().normalize()), new THREE.Vector3(1, 1, 1))));
      }
      return mergeGeometries(parts);
    };
    for (const [kind, at] of this.spots) {
      if (kind === 'oak' || kind === 'maple') {
        const blobs: [number, number, number, number, number][] = kind === 'oak'
          ? [[0, 6.2, 0, 2.1, 1.6], [1.9, 5.1, 0.6, 1.6, 1.1], [-1.8, 5.3, -0.5, 1.7, 1.2], [0.4, 5, 1.9, 1.5, 1.1], [-0.4, 5.2, -1.9, 1.6, 1.1], [0.6, 7.3, -0.3, 1.3, 1]]
          : [[0, 5.4, 0, 1.6, 1.9], [0.9, 4.4, 0.4, 1.2, 1], [-0.9, 4.6, 0.3, 1.2, 1], [0, 6.8, 0, 1, 1]];
        instance(this.crown(blobs, 62, 1.25), this.material(kind, 0.007), at, true);
        instance(trunk(blobs.slice(1, 5).map((b) => [b[0] * 0.8, b[1] - 0.3, b[2] * 0.8]), 4.4, 0.26), bark, at, true);
      } else if (kind === 'pine') {
        const parts: THREE.BufferGeometry[] = [];
        for (let ring = 0; ring < 13; ring++) {
          const y = 0.7 + ring * 0.42, r = 2.05 * (1 - ring / 13.6), n = Math.max(5, Math.round(13 - ring * 0.6));
          for (let i = 0; i < n; i++) {
            const a = (i / n) * 6.283 + ring * 0.7 + between(-0.12, 0.12);
            for (const tilt of [0, 1.1]) {
              const g = new THREE.PlaneGeometry(r, r * 0.62).translate(r / 2, 0, 0);
              g.applyMatrix4(new THREE.Matrix4().makeRotationX(-1.57 + tilt)); g.applyMatrix4(new THREE.Matrix4().makeRotationZ(-0.42)); g.applyMatrix4(new THREE.Matrix4().makeRotationY(-a)); g.translate(0, y, 0);
              paint(g, new THREE.Vector3(Math.cos(a) * 0.7, 0.6, Math.sin(a) * 0.7).normalize(), 0.62 + ring * 0.035); parts.push(g);
            }
          }
        }
        instance(mergeGeometries(parts), this.material('pine', 0.004), at, true); instance(trunk([], 5.2, 0.17), bark, at, true);
      } else if (kind === 'bush') instance(this.crown([[0, 0.5, 0, 0.75, 0.55], [0.5, 0.42, 0.2, 0.5, 0.42], [-0.45, 0.4, -0.15, 0.52, 0.42]], 26, 0.7), this.material('hedge', 0.01), at, true);
      else if (kind === 'rose' || kind === 'daisy') instance(this.crown([[0, 0.38, 0, 0.62, 0.42], [0.35, 0.3, 0.25, 0.4, 0.32]], 24, 0.55), this.material(kind, 0.012), at, true);
      else if (kind === 'tuft') instance(this.clump(9, 0.35, 0.5, 0.42), this.material('tuft', 0.1), at, false);
      else instance(this.clump(10, 0.34, 0.42, 0.95), this.material(kind, 0.05), at, true);
    }
    return group;
  }
}
function paint(g: THREE.BufferGeometry, n: THREE.Vector3, light: number, fadeHeight = 0) {
  const p = g.attributes.position, normal = new Float32Array(p.count * 3), color = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) {
    normal.set([n.x, n.y, n.z], i * 3);
    const l = fadeHeight ? light * (0.55 + 0.45 * Math.min(1, p.getY(i) / fadeHeight)) : light;
    color.set([l * 1.02, l, l * 0.94], i * 3);
  }
  g.setAttribute('normal', new THREE.BufferAttribute(normal, 3)); g.setAttribute('color', new THREE.BufferAttribute(color, 3));
}
