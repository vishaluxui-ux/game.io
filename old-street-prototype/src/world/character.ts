import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { CLOTH_COLORS, HAIR_COLORS, TONES } from '../sim/config';
import type { Person } from '../sim/types';
import { blend, blob, pill, sculpt, type Layer, type Prim } from './sculpt';

export const JOINTS = ['hips', 'spine', 'neck', 'head', 'armL', 'elbowL', 'handL', 'armR', 'elbowR', 'handR', 'legL', 'kneeL', 'footL', 'legR', 'kneeR', 'footR'] as const;
export type Joint = (typeof JOINTS)[number];
const skinMaterial = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.68 });

type V3 = readonly [number, number, number];
/** Collects coloured shapes for one joint. */
class Parts {
  list: THREE.BufferGeometry[] = [];
  add(g: THREE.BufferGeometry, color: THREE.ColorRepresentation, at: V3 = [0, 0, 0], scale: V3 = [1, 1, 1], rot: V3 = [0, 0, 0]) {
    const n = g.index ? g.toNonIndexed() : g; n.deleteAttribute('uv');
    n.applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(...at), new THREE.Quaternion().setFromEuler(new THREE.Euler(...rot)), new THREE.Vector3(...scale)));
    const c = new THREE.Color(color), a = new Float32Array(n.attributes.position.count * 3); for (let i = 0; i < a.length; i += 3) { a[i] = c.r; a[i + 1] = c.g; a[i + 2] = c.b; }
    n.setAttribute('color', new THREE.BufferAttribute(a, 3)); this.list.push(n); return this;
  }
  ball(color: THREE.ColorRepresentation, at: V3, r: V3) { return this.add(new THREE.SphereGeometry(1, 20, 14), color, at, r); }
}
const shade = (c: string, f: number) => new THREE.Color(c).multiplyScalar(f);
const shade2 = (c: THREE.Color, f: number) => c.clone().multiplyScalar(f);

/** Height as a share of an adult's. */
export function heightAt(age: number): number {
  const stops: [number, number][] = [[0, 0.32], [1, 0.42], [4, 0.58], [10, 0.78], [14, 0.93], [18, 1], [65, 1], [90, 0.95]];
  for (let i = 1; i < stops.length; i++) if (age <= stops[i][0]) { const [a, x] = stops[i - 1], [b, y] = stops[i]; return x + ((y - x) * (age - a)) / (b - a); }
  return 0.95;
}

const bodyMaterial = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.78 });
const smooth = THREE.MathUtils.smoothstep;
type V = [number, number, number];

export class Character {
  group = new THREE.Group();
  joints = {} as Record<Joint, THREE.Bone>;
  props: Record<'cup' | 'flower' | 'gift' | 'spoon', THREE.Object3D>;
  private lids: THREE.Object3D[] = [];
  private blinkAt = 1 + Math.random() * 4;
  readonly height: number;

  constructor(p: Person) {
    const k = p.looks, hair = p.age > 62 ? HAIR_COLORS[6 + (k.hairColor % 2)] : HAIR_COLORS[k.hairColor], fem = p.gender === 'woman', masc = p.gender === 'man';
    // Skin and cloth are drawn a little deeper than their swatches, because strong sunlight lifts them.
    const skin = new THREE.Color(TONES[k.tone - 1]).multiply(new THREE.Color(0.9, 0.79, 0.7)), top = shade(CLOTH_COLORS[k.topColor], 0.8), legs = shade(CLOTH_COLORS[k.legColor], 0.72);
    this.height = heightAt(p.age);
    const wide = masc ? 0.178 : fem ? 0.152 : 0.165;
    const J = (name: Joint, parent: THREE.Object3D, x: number, y: number, z = 0) => { const o = new THREE.Bone(); o.position.set(x, y, z); parent.add(o); return (this.joints[name] = o); };
    const hips = J('hips', this.group, 0, 0.92), spine = J('spine', hips, 0, 0.1), neck = J('neck', spine, 0, 0.43, -0.01), head = J('head', neck, 0, 0.066, 0.012);
    for (const [side, s] of [['L', 1], ['R', -1]] as const) {
      const arm = J(`arm${side}`, spine, s * wide, 0.345); arm.rotation.z = s * 0.75; J(`hand${side}`, J(`elbow${side}`, arm, 0, -0.265), 0, -0.24);
      J(`foot${side}`, J(`knee${side}`, J(`leg${side}`, hips, s * 0.083, -0.04), 0, -0.41), 0, -0.4);
    }
    this.group.updateMatrixWorld(true);
    this.body(skin, top, legs, k.top, fem, masc, p.age);
    this.face(head, skin, hair, k, fem, masc, p.age);
    const prop = (make: (x: Parts) => void) => { const x = new Parts(); make(x); const m = new THREE.Mesh(mergeGeometries(x.list), skinMaterial); m.castShadow = true; m.visible = false; m.position.set(0, -0.08, 0.03); this.joints.handR.add(m); return m; };
    this.props = {
      cup: prop((x) => { x.add(new THREE.CylinderGeometry(0.034, 0.027, 0.09, 16), '#f6efe2', [0, 0, 0.03], [1, 1, 1], [Math.PI / 2, 0, 0]); x.add(new THREE.CylinderGeometry(0.035, 0.032, 0.035, 16), '#b5573f', [0, 0, 0.03], [1, 1, 1], [Math.PI / 2, 0, 0]); x.add(new THREE.CylinderGeometry(0.03, 0.03, 0.004, 16), '#3b2114', [0, 0, 0.076], [1, 1, 1], [Math.PI / 2, 0, 0]); }),
      flower: prop((x) => { x.add(new THREE.CylinderGeometry(0.005, 0.005, 0.26, 6), '#4f7d3a', [0, 0, 0.1], [1, 1, 1], [Math.PI / 2, 0, 0]); for (let i = 0; i < 7; i++) x.ball('#d8382f', [Math.cos(i) * 0.02, Math.sin(i) * 0.02, 0.235], [0.026, 0.026, 0.03]); x.ball('#a82620', [0, 0, 0.25], [0.022, 0.022, 0.022]); x.ball('#4f7d3a', [0.03, 0, 0.12], [0.03, 0.006, 0.014]); }),
      gift: prop((x) => { x.add(new THREE.BoxGeometry(0.15, 0.12, 0.15), '#2f6690', [0, -0.02, 0.06]); x.add(new THREE.BoxGeometry(0.155, 0.125, 0.03), '#f0b34d', [0, -0.02, 0.06]); x.add(new THREE.BoxGeometry(0.03, 0.125, 0.155), '#f0b34d', [0, -0.02, 0.06]); }),
      spoon: prop((x) => { x.add(new THREE.CylinderGeometry(0.007, 0.007, 0.24, 8), '#b98552', [0, -0.08, 0]); x.ball('#b98552', [0, -0.21, 0], [0.026, 0.034, 0.01]); }),
    };
    const kid = p.age < 16 ? 1 + (16 - p.age) * 0.032 : 1; head.scale.setScalar(1.1 * kid);
    this.group.scale.setScalar(this.height * (fem ? 0.965 : masc ? 1.02 : 0.99));
  }

  private body(skin: THREE.Color, top: THREE.Color, legs: THREE.Color, style: string, fem: boolean, masc: boolean, age: number) {
    const B = (j: Joint) => JOINTS.indexOf(j), at = (j: Joint, x = 0, y = 0, z = 0): V => this.joints[j].localToWorld(new THREE.Vector3(x, y, z)).toArray() as V;
    const dress = style === 'dress', long = style === 'shirt', w = masc ? 1.07 : fem ? 0.94 : 1, a = fem ? 0.86 : masc ? 1.12 : 1, sh = this.joints.armL.position.x, grown = fem && age > 13;
    const torso: Prim[] = [
      blob([0, 0.93, -0.008], [0.152 * (fem ? 1.05 : 1), 0.1, 0.108], 0.05, B('hips')), pill([-0.045, 1.05, 0], [0.045, 1.05, 0], 0.092 * w, 0.092 * w, 0.07, B('spine')),
      blob([0, 1.23, 0.002], [0.138 * w, 0.15, 0.1 * w], 0.07, B('spine')), pill([-sh * 0.72, 1.355, -0.012], [sh * 0.72, 1.355, -0.012], 0.062 * a, 0.062 * a, 0.07, B('spine')),
      pill([0, 1.37, -0.015], [0, 1.45, -0.012], 0.075, 0.05, 0.05, B('spine')),
      ...(grown ? [blob([0.056, 1.25, 0.058], [0.062, 0.066, 0.052], 0.055, B('spine')), blob([-0.056, 1.25, 0.058], [0.062, 0.066, 0.052], 0.055, B('spine'))] : [blob([0, 1.28, 0.03], [0.12 * w, 0.075, 0.075], 0.06, B('spine'))]),
    ];
    const sides = ['L', 'R'] as const, upper: Prim[] = [], fore: Prim[] = [], hands: Prim[] = [], thigh: Prim[] = [], shin: Prim[] = [], shoe: Prim[] = [], bare: Prim[] = [], q = fem ? 0.98 : 1.04;
    for (const n of sides) {
      const s = n === 'L' ? 1 : -1;
      upper.push(pill(at(`arm${n}`, 0, 0.005), at(`arm${n}`, 0, -0.13), 0.05 * a, 0.043 * a, 0.05, B(`arm${n}`)), pill(at(`arm${n}`, 0, -0.12), at(`elbow${n}`), 0.043 * a, 0.036 * a, 0.006, B(`arm${n}`)));
      fore.push(pill(at(`elbow${n}`), at(`elbow${n}`, 0, -0.09), 0.036 * a, 0.037 * a, 0.006, B(`elbow${n}`)), pill(at(`elbow${n}`, 0, -0.08), at(`hand${n}`, 0, 0.005), 0.037 * a, 0.024 * a, 0.006, B(`elbow${n}`)));
      const H = B(`hand${n}`), g = masc ? 1.1 : 1; hands.push(pill(at(`hand${n}`, 0, 0.02), at(`hand${n}`, 0, -0.03, 0.002), 0.023, 0.023, 0.02, H), blob(at(`hand${n}`, 0, -0.055, 0.003), [0.034 * g, 0.04 * g, 0.035 * g], 0.015, H));
      // The palm faces the body, so fingers are spread along z and curl gently inwards.
      for (let i = 0; i < 4; i++) { const z = 0.028 - i * 0.0175, l = [0.036, 0.042, 0.038, 0.028][i]; hands.push(pill(at(`hand${n}`, 0, -0.082, z), at(`hand${n}`, -s * 0.006, -0.085 - l, z * 1.03), 0.0092 * g, 0.0082 * g, 0.006, H), pill(at(`hand${n}`, -s * 0.006, -0.085 - l, z * 1.03), at(`hand${n}`, -s * 0.021, -0.085 - l * 1.75, z), 0.0082 * g, 0.0068 * g, 0.004, H)); }
      hands.push(pill(at(`hand${n}`, -s * 0.004, -0.035, 0.026), at(`hand${n}`, -s * 0.014, -0.082, 0.05), 0.012, 0.009, 0.014, H));
      const lx = s * 0.083; thigh.push(pill([lx * 1.02, 0.87, -0.004], [lx, 0.66, 0.004], 0.083 * q, 0.066 * q, 0.03, B(`leg${n}`)), pill([lx, 0.67, 0.004], [lx, 0.47, 0.006], 0.066 * q, 0.055 * q, 0.006, B(`leg${n}`)));
      shin.push(pill([lx, 0.47, 0.004], [lx, 0.33, -0.008], 0.055 * q, 0.053 * q, 0.006, B(`knee${n}`)), pill([lx, 0.34, -0.008], [lx, 0.1, -0.004], 0.053 * q, 0.049 * q, 0.006, B(`knee${n}`)));
      bare.push(pill([lx, 0.62, 0.004], [lx, 0.47, 0.006], 0.058, 0.044, 0.03, B(`leg${n}`)), pill([lx, 0.47, 0.004], [lx, 0.35, -0.012], 0.044, 0.046, 0.006, B(`knee${n}`)), pill([lx, 0.35, -0.012], [lx, 0.09, -0.006], 0.046, 0.026, 0.006, B(`knee${n}`)));
      const F = B(`foot${n}`); shoe.push(pill([lx, 0.05, -0.022], [lx, dress ? 0.05 : 0.085, -0.012], 0.041, 0.039, 0.03, F), pill([lx, 0.04, 0.0], [lx * 1.05, 0.032, 0.115], 0.038, 0.036, 0.03, F));
    }
    const pickWeights = (prims: Prim[]) => (x: number, y: number, z: number): [number, number][] => {
      const d = prims.map((o) => o.d(x, y, z)), m = Math.min(...d), out = new Map<number, number>();
      prims.forEach((o, i) => { const name = JOINTS[o.bone], cross = (name.endsWith('L') && x < 0) || (name.endsWith('R') && x > 0) ? 0.1 : 1; out.set(o.bone, Math.max(out.get(o.bone) ?? 0, Math.exp(-(d[i] - m) / 0.016) * cross)); }); return [...out];
    };
    const L = (prims: Prim[], grow: number, color: Layer['color'], min: V, max: V, h: number, cut?: (x: number, y: number, z: number) => number): Layer => { const f = blend(prims, grow); return { f: cut ? (x, y, z) => Math.max(f(x, y, z), cut(x, y, z)) : f, min, max, h, color, weights: pickWeights(prims) }; };
    const R = Math.max(...sides.map((n) => Math.abs(at(`hand${n}`, 0, -0.2)[0]))) + 0.06, handY = at('handL', 0, -0.2)[1] - 0.03, elbowY = at('elbowL')[1];
    const dir = [Math.sin(0.75), Math.cos(0.75)], along = (x: number, y: number) => (Math.abs(x) - sh) * dir[0] + (1.365 - y) * dir[1], sleeve = long ? 0.485 : dress ? 0.095 : 0.165;
    const fold = (x: number, y: number, z: number) => (Math.sin(y * 48 + x * 22 + Math.sin(z * 30) * 1.5) * 0.0016 + Math.sin(y * 27 - Math.abs(x) * 35) * 0.0014) * (y < 1.14 || Math.abs(x) > 0.2 ? 1 : 0.35);
    const cloth = (c: THREE.Color) => (x: number, y: number, z: number) => c.clone().multiplyScalar(0.97 + Math.sin(x * 900 + y * 700) * Math.sin(z * 800 - y * 500) * 0.03);
    const collar = dress ? 0.075 : long ? 0.03 : 0.055, hem = dress ? 0.96 : 0.9;
    const topPrims = [...torso, ...upper, ...(long ? fore : [])];
    const layers: Layer[] = [
      { ...L(topPrims, 0.009, cloth(top), [-R, hem - 0.06, -0.19], [R, 1.49, 0.2], 0.0125), f: ((f) => (x: number, y: number, z: number) => Math.max(f(x, y, z) + fold(x, y, z), hem - y, y - 1.455 + collar * smooth(z, -0.05, 0.09) * (1 - smooth(Math.abs(x), 0.03, 0.1)) + (long ? 0 : 0.012), Math.min(along(x, y) - sleeve, Math.abs(x) - 0.2)))(blend(topPrims, long ? 0.011 : 0.009)) },
      L([pill([0, 1.32, -0.004], [0, 1.41, -0.012], 0.082, 0.056, 0.04, B('spine')), pill([0, 1.41, -0.012], [0, 1.57, 0.002], fem ? 0.043 : 0.052 * w, fem ? 0.041 : 0.05 * w, 0.045, B('neck')), pill([-sh * 0.55, 1.375, -0.012], [sh * 0.55, 1.375, -0.012], 0.044, 0.044, 0.06, B('spine'))], 0, () => skin, [-0.17, 1.28, -0.11], [0.17, 1.63, 0.11], 0.0115),
      ...sides.map((n) => { const s = n === 'L' ? 1 : -1, mine = (o: Prim) => JOINTS[o.bone].endsWith(n), x0 = long ? 0.42 : sh; return L([...(long ? [] : upper), ...fore].filter(mine), 0, () => skin, s > 0 ? [x0, elbowY - 0.24, -0.07] : [-R, elbowY - 0.24, -0.07], s > 0 ? [R, 1.43, 0.07] : [-x0, 1.43, 0.07], 0.012, long ? (_x, y) => y - elbowY + 0.1 : undefined); }),
      ...sides.map((n) => { const s = n === 'L' ? 1 : -1, x0 = at(`hand${n}`, 0, 0.03)[0] * s - 0.05; return L(hands.filter((o) => JOINTS[o.bone].endsWith(n)), 0, () => skin, s > 0 ? [x0, handY, -0.05] : [-R, handY, -0.05], s > 0 ? [R, at(`hand${n}`, 0, 0.06)[1], 0.075] : [-x0, at(`hand${n}`, 0, 0.06)[1], 0.075], 0.0058); }),
      L(shoe, 0.004, (_x, y) => y < 0.022 ? new THREE.Color('#d9cfbd') : dress ? top.clone().multiplyScalar(0.55) : new THREE.Color('#3b2a21'), [-0.15, -0.02, -0.09], [0.15, 0.15, 0.18], 0.0095, (_x, y) => Math.max(0.002 - y, y - (dress ? 0.062 : 0.12))),
    ];
    if (dress) {
      layers.push(L(bare, 0, () => skin, [-0.16, 0.04, -0.09], [0.16, 0.66, 0.09], 0.0125));
      const skirt = (x: number, y: number, z: number) => { const t = THREE.MathUtils.clamp((1.03 - y) / 0.5, 0, 1), zz = z / (0.76 + t * 0.12), ang = Math.atan2(x, zz), r = 0.122 + 0.075 * Math.sqrt(t) + t * 0.055 + Math.sin(ang * 9) * 0.011 * t * t; return Math.max((Math.hypot(x, zz) - r) * 0.86, y - 1.03, 0.52 - y); };
      layers.push({ f: skirt, min: [-0.29, 0.49, -0.27], max: [0.29, 1.06, 0.27], h: 0.0125, color: cloth(top), weights: (x, y) => { const g = smooth(1 - y, 0.02, 0.3) * 0.82, r = smooth(x, -0.1, 0.1); return [[B('hips'), 1 - g], [B('legL'), g * r], [B('legR'), g * (1 - r)]]; } });
      layers.push(L([pill([-0.047, 1.035, 0], [0.047, 1.035, 0], 0.094 * w, 0.094 * w, 0.05, B('spine')), blob([0, 1.02, 0], [0.13, 0.05, 0.1], 0.05, B('hips'))], 0.014, () => top.clone().multiplyScalar(0.6), [-0.2, 1.0, -0.15], [0.2, 1.08, 0.15], 0.0115, (_x, y) => Math.abs(y - 1.035) - 0.018));
    } else {
      const pants = [torso[0], torso[1], ...thigh, ...shin], f = blend(pants, 0.004);
      layers.push({ ...L(pants, 0.004, cloth(legs), [-0.2, 0.05, -0.16], [0.2, 1.03, 0.16], 0.0125), f: (x, y, z) => Math.max(f(x, y, z) + Math.sin(y * 60 + Math.abs(x) * 40) * 0.0013 * (1 - smooth(Math.abs(y - 0.45), 0.03, 0.16)), y - 0.99, 0.075 - y) });
    }
    const mesh = new THREE.SkinnedMesh(sculpt(layers), bodyMaterial); mesh.castShadow = mesh.receiveShadow = true; mesh.frustumCulled = false;
    this.group.add(mesh); this.group.updateMatrixWorld(true); mesh.bind(new THREE.Skeleton(JOINTS.map((j) => this.joints[j])));
    if (long) { const x = new Parts(), f = layers[0].f; for (let i = 0; i < 5; i++) { const y = 1.375 - i * 0.078; let z = 0.16; while (z > 0 && f(0, y, z) > 0) z -= 0.002; x.ball('#efe6d6', [0, y - 1.02, z + 0.001], [0.0065, 0.0065, 0.004]); } const m = new THREE.Mesh(mergeGeometries(x.list), skinMaterial); this.joints.spine.add(m); }
  }

  private face(head: THREE.Object3D, skin: THREE.Color, hair: string, k: Person['looks'], fem: boolean, masc: boolean, age: number) {
    const young = age < 13, jaw = masc ? 1.12 : fem ? 0.93 : 1, both = (f: (s: number) => Prim[]) => [-1, 1].flatMap(f);
    const prims: Prim[] = [
      blob([0, 0.135, -0.014], [0.079, 0.09, 0.096], 0.03), blob([0, 0.085, 0.026], [0.063, 0.084, 0.066], 0.04), blob([0, 0.045, 0.036], [0.046 * jaw, 0.034, 0.048], 0.035), blob([0, 0.02, 0.066], [0.02 * jaw, 0.015, 0.018], 0.03), pill([0, -0.01, -0.012], [0, 0.06, -0.016], 0.043, 0.05, 0.03),
      ...both((s) => [blob([s * 0.037, 0.074, 0.058], [0.025, young ? 0.026 : 0.022, 0.024], 0.03), pill([s * 0.012, 0.1335, 0.085], [s * 0.046, 0.134, 0.065], masc ? 0.011 : 0.0085, 0.008, 0.022), blob([s * 0.08, 0.094, -0.006], [0.01, 0.029, 0.018], 0.008), blob([s * 0.0105, 0.0775, 0.1], [0.0085, 0.007, 0.01], 0.008)]),
      pill([0, 0.12, 0.088], [0, 0.088, 0.106], 0.0068, young ? 0.0075 : 0.009, 0.018), blob([0, 0.0815, 0.1075], [0.0105, 0.0095, 0.0105], 0.01),
    ];
    const base = blend(prims), eyes: V[] = [[0.0335, 0.1085, 0.0735], [-0.0335, 0.1085, 0.0735]];
    const f = (x: number, y: number, z: number) => { let d = base(x, y, z); for (const e of eyes) { const o = Math.sqrt((x - e[0]) ** 2 + ((y - e[1]) * 1.3) ** 2 + (z - e[2] - 0.012) ** 2) - 0.0195, h = Math.max(0.012 - Math.abs(d + o), 0) / 0.012; d = Math.max(d, -o) + h * h * 0.003; } return d; };
    const warm = skin.clone().lerp(new THREE.Color('#c2503f'), 0.22);
    const add = (g: THREE.BufferGeometry, to: THREE.Object3D = head) => { const m = new THREE.Mesh(g, skinMaterial); m.castShadow = m.receiveShadow = true; to.add(m); return m; };
    add(sculpt([{ f, min: [-0.1, -0.02, -0.12], max: [0.1, 0.235, 0.13], h: 0.0056, color: (x, y, z) => { const blush = Math.exp(-(((Math.abs(x) - 0.04) / 0.02) ** 2 + ((y - 0.073) / 0.018) ** 2)) * (z > 0.03 ? 0.6 : 0) + Math.exp(-((x / 0.012) ** 2 + ((y - 0.081) / 0.01) ** 2)) * (z > 0.09 ? 0.3 : 0); return skin.clone().lerp(warm, blush); } }]));
    const surface = (x: number, y: number) => { let z = 0.14; for (let i = 0; i < 60 && f(x, y, z) > 0.0004; i++) z -= Math.max(0.0006, f(x, y, z) * 0.7); return z; };
    const P = new Parts(), iris = ['#4a2f1c', '#5d4427', '#3f6a55', '#3f6f96'][(k.hairColor + k.tone) % 4], tube = (pts: [number, number][], r: number, c: THREE.ColorRepresentation, out = 0) => P.add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map(([x, y]) => new THREE.Vector3(x, y, surface(x, y) + out))), 14, r, 7), c);
    const lash = new THREE.Color('#1b1310'), eyeR = 0.0168;
    for (const e of eyes) {
      const s = Math.sign(e[0]); P.ball('#e6ded4', e, [eyeR, eyeR, eyeR]);
      P.add(new THREE.SphereGeometry(eyeR * 1.012, 20, 8, 0, Math.PI * 2, 0, 0.62), iris, e, [1, 1, 1], [Math.PI / 2, 0, -s * 0.0]); P.add(new THREE.SphereGeometry(eyeR * 1.022, 16, 6, 0, Math.PI * 2, 0, 0.3), '#0d0907', e, [1, 1, 1], [Math.PI / 2, 0, 0]); P.ball('#ffffff', [e[0] + 0.0045, e[1] + 0.005, e[2] + eyeR * 0.96], [0.0019, 0.0019, 0.0012]);
      P.add(new THREE.SphereGeometry(eyeR * 1.07, 20, 10, 0, Math.PI * 2, 0, 1.24), skin, e, [1, 1, 1], [Math.PI + 0.12, 0, s * 0.06]);
      const lid = new THREE.Object3D(); lid.position.set(...e); const q = new Parts(); q.add(new THREE.SphereGeometry(eyeR * 1.09, 20, 12, 0, Math.PI * 2, 0, 1.34), shade2(skin, 0.95)); q.add(new THREE.TorusGeometry(eyeR * 1.09 * Math.sin(1.34), fem ? 0.0014 : 0.0009, 6, 28), lash, [0, eyeR * 1.09 * Math.cos(1.34), 0], [1, 1, 1], [Math.PI / 2, 0, 0]);
      const m = add(mergeGeometries(q.list), lid); m.rotation.z = -s * 0.07; head.add(lid); this.lids.push(lid);
      if (fem && !young) tube([[e[0] + s * 0.012, e[1] + 0.006], [e[0] + s * 0.0205, e[1] + 0.0085]], 0.0011, lash, 0.001);
      tube([[s * 0.015, 0.1345], [s * 0.028, 0.1395], [s * 0.041, 0.1395], [s * 0.051, 0.134]], fem || young ? 0.0024 : 0.0034, shade(hair, 0.62));
    }
    const lip = skin.clone().lerp(new THREE.Color(fem && !young ? '#a02c38' : '#94443a'), 0.5);
    tube([[-0.0245, 0.0545], [-0.01, 0.0563], [0, 0.0548], [0.01, 0.0563], [0.0245, 0.0545]], 0.0031, lip, -0.0004); tube([[-0.0225, 0.0535], [-0.01, 0.0483], [0, 0.0468], [0.01, 0.0483], [0.0225, 0.0535]], 0.0039, lip.clone().lerp(skin, 0.18), -0.0006);
    tube([[-0.0262, 0.0553], [-0.01, 0.0522], [0, 0.0514], [0.01, 0.0522], [0.0262, 0.0553]], 0.0011, shade2(lip, 0.4), 0.0024);
    if (age > 55) for (const s of [-1, 1]) { tube([[s * 0.021, 0.081], [s * 0.03, 0.068], [s * 0.032, 0.056]], 0.0011, shade2(skin, 0.72), -0.0004); tube([[s * 0.006, 0.163], [s * 0.022, 0.1655], [s * 0.037, 0.163]], 0.001, shade2(skin, 0.75), -0.0004); }
    add(mergeGeometries(P.list)); this.hair(add, k.hair, hair, young);
  }

  private hair(add: (g: THREE.BufferGeometry) => THREE.Mesh, style: string, color: string, young: boolean) {
    if (style === 'bald') return;
    const skull = (g: number): Prim[] => [blob([0, 0.137, -0.016], [0.079 + g, 0.09 + g, 0.096 + g], 0.02), blob([0, 0.09, -0.03], [0.068 + g, 0.08, 0.07 + g], 0.03)];
    const extra: Prim[] = [], c = new THREE.Color(color), dark = shade(color, 0.62); let grow = 0.013, low = -0.02, h = 0.0066;
    if (style === 'crop') for (let i = 0; i < 6; i++) extra.push(pill([-0.05 + i * 0.02, 0.224, 0.0], [-0.056 + i * 0.024, 0.207 - Math.abs(i - 2.5) * 0.004, 0.083 - Math.abs(i - 2.5) * 0.006], 0.019, 0.014, 0.012));
    if (style === 'bun') { extra.push(blob([0, 0.262, -0.045], [0.044, 0.038, 0.044], 0.01), pill([-0.02, 0.232, -0.042], [0.02, 0.232, -0.042], 0.022, 0.022, 0.012)); grow = 0.01; }
    if (style === 'curls') { grow = 0.016; h = 0.0072; for (let i = 0; i < 64; i++) { const y = 1 - (i / 63) * 1.35, a = i * 2.39996, q = Math.sqrt(Math.max(0, 1 - y * y)), z = Math.cos(a) * q; if (y < 0.42 && z > 0.25) continue; extra.push(blob([Math.sin(a) * q * 0.1, 0.135 + y * 0.115, z * 0.112 - 0.012], [0.026, 0.026, 0.026], 0.009)); } }
    const len = style === 'bob' ? 0.012 : style === 'long' ? (young ? -0.1 : -0.17) : 0;
    if (style === 'bob' || style === 'long') { low = len;
      extra.push(...[-1, 1].flatMap((s) => [pill([s * 0.028, 0.215, 0.062], [s * 0.081, 0.13, 0.045], 0.019, 0.019, 0.02), pill([s * 0.081, 0.13, 0.043], [s * (style === 'bob' ? 0.083 : 0.092), Math.max(len + 0.02, -0.03), style === 'bob' ? 0.032 : 0.02], 0.019, 0.022, 0.02), pill([s * 0.05, 0.12, -0.075], [s * 0.056, len + 0.03, style === 'bob' ? -0.06 : -0.078], 0.042, 0.036, 0.04), pill([s * 0.083, 0.12, -0.02], [s * 0.087, len + 0.03, -0.035], 0.026, 0.03, 0.03)])); }
    const cap = blend(skull(grow)), more = extra.length ? blend(extra) : null, strand = style === 'curls' ? 0.0008 : 0.0022;
    const f = (x: number, y: number, z: number) => {
      const wave = Math.sin(Math.atan2(x, z + 0.02) * 26 + y * 14) * strand; let d = Math.max(cap(x, y, z), (0.172 + 0.95 * (z - 0.085) - y) * 0.72 + Math.max(0, Math.abs(x) - 0.05) * 0.25);
      if (more) { const e = more(x, y, z), q = Math.max(0.016 - Math.abs(d - e), 0) / 0.016; d = Math.min(d, e) - q * q * 0.004; } return Math.max(d + wave, low - y - Math.sin(Math.atan2(x, z) * 9) * 0.006);
    };
    add(sculpt([{ f, min: [-0.15, low - 0.03, -0.17], max: [0.15, 0.32, 0.14], h, color: (x, y, z) => c.clone().lerp(dark, THREE.MathUtils.clamp(0.32 + Math.sin(Math.atan2(x, z + 0.02) * 26 + y * 14) * 0.24 + Math.sin(x * 300 + z * 190) * 0.1 - (y - 0.1) * 0.8, 0, 0.85)) }]));
  }
  hold(prop: keyof Character['props'] | null) { for (const [k, o] of Object.entries(this.props)) o.visible = k === prop; }
  blink(t: number) { if (t > this.blinkAt) { const shut = t < this.blinkAt + 0.13; for (const l of this.lids) l.rotation.x = shut ? 0.45 : 0; if (!shut) this.blinkAt = t + 1.5 + Math.random() * 4.5; } }
  dispose() { this.group.traverse((o) => { if (o instanceof THREE.Mesh) o.geometry.dispose(); if (o instanceof THREE.SkinnedMesh) o.skeleton.dispose(); }); this.group.removeFromParent(); }
}
