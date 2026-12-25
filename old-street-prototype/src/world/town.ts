import * as THREE from 'three';
import { Batch, Materials } from './batch';
import { Building, FLOOR, type Hit, type Plan, type Spot } from './building';
import { Foliage } from './foliage';
import * as I from './furniture';
import { Nav, type P } from './nav';

export type PlaceId = 'home' | 'family' | 'cafe' | 'office' | 'park' | 'shop' | 'hall';
export const PLACES: { id: PlaceId; label: string }[] = [
  { id: 'home', label: 'Your home' }, { id: 'family', label: 'Family house' }, { id: 'cafe', label: 'Café' }, { id: 'office', label: 'Office' },
  { id: 'park', label: 'Park' }, { id: 'shop', label: 'Shop' }, { id: 'hall', label: 'Party hall' },
];
const NORTH = -16.5, SOUTH = 16.5;
const PLANS: Plan[] = [
  { id: 'family', label: 'Family house', x: -36, z: NORTH, flip: false, w: 11, d: 7.5, wing: { x: 2.8, w: 4.6, p: 2 }, door: -2.6, roof: 'gable', walls: 'siding:#e9dcc0', accent: 'siding:#c9824f', trim: 'wood:#6f4a33', roofA: 'shingle:#a04c3c', roofB: 'shingle:#b45a44', floor: 'floor:#b98a5e', inner: 'plaster:#f0e2cb', porch: true, chimney: -4 },
  { id: 'home', label: 'Your home', x: -11, z: NORTH, flip: false, w: 12, d: 8, wing: { x: 1.4, w: 5, p: 2.2 }, door: -3.6, roof: 'gable', walls: 'siding:#7e93a3', accent: 'siding:#d3a26c', trim: 'wood:#7a4c34', roofA: 'shingle:#6f8f5c', roofB: 'shingle:#3f78a8', floor: 'floor:#c0895a', inner: 'plaster:#ece4d4', porch: true, chimney: -1.8 },
  { id: 'cafe', label: 'Café', x: 13, z: NORTH, flip: false, w: 11, d: 7.5, door: 0, doorWidth: 1.6, roof: 'flat', storeys: 1, h: 3.1, walls: 'siding:#3f7f7a', accent: 'wood:#e6c48f', trim: 'wood:#f0e3c8', floor: 'tiles', inner: 'plaster:#f3dfbd', awning: '#d2553d', sign: 'Copper Kettle Café', bigWindows: true },
  { id: 'office', label: 'Office', x: 36, z: NORTH, flip: false, w: 12, d: 8, door: 0, doorWidth: 1.6, roof: 'flat', storeys: 2, h: 2.9, walls: 'road:#f0b9a0', accent: 'wood:#365468', base: 'rock', trim: 'plaster:#efe4cf', floor: 'floor:#a98a70', inner: 'plaster:#dfe5e2', sign: 'Street Post Office', bigWindows: true },
  { id: 'shop', label: 'Shop', x: 10, z: SOUTH, flip: true, w: 11, d: 7.5, wing: { x: -2.9, w: 4.4, p: 1.8 }, door: 1.9, doorWidth: 1.5, roof: 'gable', walls: 'siding:#e7d3a6', accent: 'siding:#6b8f8d', trim: 'wood:#5a3f30', roofA: 'shingle:#516b86', roofB: 'shingle:#5f7d99', floor: 'floor:#b88f66', inner: 'plaster:#f1e6d0', sign: 'Paws & Parlour', bigWindows: true },
  { id: 'hall', label: 'Party hall', x: 35, z: SOUTH, flip: true, w: 14, d: 9.5, door: 0, doorWidth: 2, roof: 'gable', h: 3.3, walls: 'siding:#a5483a', accent: 'wood:#f0dfc0', trim: 'wood:#f1e4cb', roofA: 'shingle:#5b534e', floor: 'floor:#d29a62', inner: 'wood:#c79a6b', sign: 'Lantern Hall', bigWindows: true },
];

export class Town {
  group = new THREE.Group();
  nav = new Nav(-54, -30, 54, 30);
  foliage: Foliage;
  buildings: Building[] = [];
  hits: Hit[] = [];
  ground!: THREE.Mesh;
  parkSpots: Spot[] = [];
  streetSpots: Spot[] = [];
  lampLights: THREE.PointLight[] = [];
  private props: Batch;
  private leaves!: THREE.Group;
  private extras = new Map<string, THREE.Group>();

  constructor(readonly mats: Materials) {
    this.foliage = new Foliage(mats); this.props = new Batch(mats);
    this.land(); this.street();
    for (const p of PLANS) { const b = new Building(p, mats, this.nav); this.buildings.push(b); this.group.add(b.group); }
    this.furnish(); this.park(); this.gardens(); this.surroundings();
    for (const b of this.buildings) { b.finish(); this.hits.push(...b.hits); }
    this.leaves = this.foliage.build(); this.group.add(this.props.build(), this.leaves);
    for (const h of this.hits) this.group.add(h.box);
  }
  building(id: PlaceId) { return this.buildings.find((b) => b.plan.id === id)!; }
  inside(p: P) { return this.buildings.find((b) => b.contains(p)) ?? null; }
  height(p: P): number {
    if (this.inside(p)) return FLOOR;
    const z = Math.abs(p.z); if (z < 3.5) return 0; if (z < 6.3) return 0.14;
    for (const b of this.buildings) if (b.plan.porch && Math.abs(p.x - b.plan.x) < b.plan.w / 2 && Math.abs(p.z) > Math.abs(b.plan.z) - b.plan.d / 2 - 2) return FLOOR;
    return 0.1;
  }
  arrival(id: PlaceId): Spot { return id === 'park' ? this.parkSpots[0] : this.building(id).spots.entry; }

  /** Leaf shadows are the most expensive part of the picture. */
  leafShadows(on: boolean) { for (const m of this.leaves.children) { m.userData.casts ??= m.castShadow; m.castShadow = on && m.userData.casts; } }

  /** Bought furniture, a crib or party lights: things that appear and disappear. */
  show(name: string, on: boolean, make: (b: Batch) => void) {
    const have = this.extras.get(name);
    if (have) { have.visible = on; return; }
    if (!on) return;
    const b = new Batch(this.mats); make(b); const g = b.build(); this.extras.set(name, g); this.group.add(g);
  }
  furnitureAtHome(owned: string[], crib: boolean) {
    const home = this.building('home'), keep = home.inner;
    const spots: Record<string, () => void> = {
      rug: () => I.rug(home, 1.4, 3.6), lamp: () => I.lamp(home, 3.2, 1.5), plant: () => I.plant(home, 3.4, 5.4), shelf: () => I.shelf(home, -5.7, 1.2, 1),
      art: () => I.art(home, 1.6, -3.86), piano: () => I.piano(home, 5.4, 2.6, 3), crib: () => I.crib(home, 5, 0.6),
    };
    for (const [name, draw] of Object.entries(spots)) this.show(`home-${name}`, name === 'crib' ? crib : owned.includes(name), (b) => { b.origin = keep.origin; home.inner = b; draw(); home.inner = keep; });
  }

  private land() {
    const geo = new THREE.PlaneGeometry(260, 200, 130, 100).rotateX(-Math.PI / 2), p = geo.attributes.position, color = new Float32Array(p.count * 3), uv = geo.attributes.uv;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), z = p.getZ(i), n = Math.sin(x * 0.21 + Math.sin(z * 0.13) * 2) * Math.cos(z * 0.19 + Math.sin(x * 0.09) * 2) * 0.5 + Math.sin(x * 0.63 + z * 0.41) * 0.2;
      const far = Math.max(0, Math.abs(z) - 32, Math.abs(x) - 58);
      p.setY(i, 0.1 + far * far * 0.0035 * (1 + 0.4 * Math.sin(x * 0.07)) - (Math.abs(z) < 6 ? 0.3 : 0));
      color.set([0.92 + n * 0.13, 0.95 + n * 0.09, 0.82 + n * 0.08], i * 3); uv.setXY(i, x / 5, z / 5);
    }
    geo.setAttribute('color', new THREE.BufferAttribute(color, 3)); geo.computeVertexNormals();
    const m = (this.mats.get('grass') as THREE.MeshStandardMaterial).clone(); m.vertexColors = true;
    this.ground = new THREE.Mesh(geo, m); this.ground.receiveShadow = true; this.group.add(this.ground);
  }

  private street() {
    const b = this.props, L = 190;
    b.box('road', 0, -0.05, 0, L, 0.1, 7);
    for (const s of [-1, 1]) {
      b.box('paving', 0, 0.06, s * 4.95, L, 0.16, 2.7); b.box('paving:#e8c79c', 0, 0.06, s * 3.52, L, 0.2, 0.24);
      for (let x = -48; x <= 48; x += 16) this.streetLamp(x + (s > 0 ? 8 : 0), s * 4);
      for (const x of [-26, 24]) { b.box('solid:#2f2a28', x, 0.012, s * 3.2, 1.3, 0.02, 0.5); for (let i = 0; i < 7; i++) b.box('metal:#7d6a58', x - 0.54 + i * 0.18, 0.026, s * 3.2, 0.06, 0.02, 0.5); }
    }
    for (const [x, z] of [[-23, -5.9], [1, 5.9], [24.5, -5.9], [22, 5.9]]) { // slatted bins
      for (let i = 0; i < 12; i++) { const a = (i / 12) * 6.283; b.box('wood:#4a3228', x + Math.cos(a) * 0.27, 0.6, z + Math.sin(a) * 0.27, 0.06, 0.95, 0.06, -a, 0, 0); }
      b.tube('metal:#3a3230', x, 0.3, z, 0.26, 0.26, 0.05, 16); b.tube('metal:#3a3230', x, 0.85, z, 0.3, 0.3, 0.05, 16); this.nav.fill(x - 0.3, z - 0.3, x + 0.3, z + 0.3, 1);
    }
    for (const [x, z, r] of [[-20, -5.4, 0], [4, -5.4, 0], [22, -5.4, 0], [-10, 5.4, Math.PI], [20, 5.4, Math.PI]] as const) {
      this.bench(x, z, r); this.streetSpots.push({ x, z: z + (z < 0 ? 0.7 : -0.7), face: r });
    }
    for (const x of [-42, -28, -6, 8, 18, 30, 44]) this.streetSpots.push({ x, z: -4.9, face: 0 }, { x: x + 3, z: 4.9, face: Math.PI });
    this.nav.fill(-54, -30, -52, 30, 1); this.nav.fill(52, -30, 54, 30, 1);
  }
  private streetLamp(x: number, z: number) {
    const b = this.props, s = z > 0 ? -1 : 1;
    b.tube('metal:#33414a', x, 0.35, z, 0.13, 0.08, 0.5); b.tube('metal:#33414a', x, 1.9, z, 0.055, 0.045, 3.2);
    b.box('metal:#33414a', x, 3.45, z + s * 0.3, 0.05, 0.05, 0.7); b.tube('metal:#33414a', x, 3.42, z + s * 0.62, 0.2, 0.06, 0.16, 8); b.tube('lamp', x, 3.2, z + s * 0.62, 0.1, 0.15, 0.3, 8);
    this.nav.fill(x - 0.2, z - 0.2, x + 0.2, z + 0.2, 1);
  }
  private bench(x: number, z: number, ry: number) {
    const b = this.props, c = Math.cos(ry), f = (k: string, lx: number, y: number, lz: number, w: number, h: number, d: number, rx = 0) => b.box(k, x + lx * c, y, z + lz * c, w, h, d, ry, rx);
    for (let i = 0; i < 4; i++) f('wood:#c47a48', 0, 0.56, -0.2 + i * 0.13, 1.7, 0.04, 0.11);
    for (let i = 0; i < 3; i++) f('wood:#c47a48', 0, 0.74 + i * 0.15, -0.3 - i * 0.035, 1.7, 0.11, 0.035);
    for (const s of [-1, 1]) { f('metal:#4b3a30', s * 0.72, 0.34, 0, 0.06, 0.44, 0.5); f('metal:#4b3a30', s * 0.72, 0.8, -0.33, 0.06, 0.6, 0.05, -0.2); f('metal:#4b3a30', s * 0.76, 0.76, 0, 0.06, 0.05, 0.5); }
    this.nav.fill(x - 0.9, z - 0.35, x + 0.9, z + 0.35, 1);
  }

  private furnish() {
    const h = this.building('home');
    I.bed(h, 4.6, -2.8); h.spot('bed', 3.2, -2.4, Math.PI / 2).hit('bed', 'Bed', 4.6, 0.8, -2.8, 1.9, 1.3, 2.3, 'bed');
    I.kitchen(h, -3.4, -3.55); h.spot('stove', -4.1, -2.7, Math.PI); I.fridge(h, -5.4, -3.5); h.spot('fridge', -5.2, -2.6, Math.PI).hit('fridge', 'Kitchen', -3.9, 1.1, -3.5, 4, 2.2, 1, 'fridge');
    I.table(h, -3.6, -0.6); I.chair(h, -3.9, 0.15, 2); I.chair(h, -3.3, -1.3); h.block(-3.6, -0.6, 1.4, 1);
    I.sofa(h, 1.4, 0.7, 0); h.spot('sofa', 1.4, 1.6, 0); I.desk(h, 1.6, -3.4); I.chair(h, 1.6, -2.7, 2); h.spot('desk', 1.6, -2.5, Math.PI).hit('jar', 'Savings jar', 1.6, 0.8, -3.4, 1.7, 1.4, 0.9, 'desk');
    h.inner.tube('glass', 1.05, FLOOR + 0.9, -3.3, 0.1, 0.1, 0.24); h.inner.tube('metal:#d9a441', 1.05, FLOOR + 0.84, -3.3, 0.085, 0.085, 0.1);
    h.spot('mid', 0, -1.2).spot('nook', 0.4, 4.4, 0).spot('crib', 4.2, 1.5, Math.PI / 2).spot('pet', -0.8, 1.6, 0);

    const f = this.building('family');
    I.kitchen(f, -3, -3.3); I.fridge(f, -4.8, -3.25); I.table(f, -2.8, -0.6, 0, '#a8714a'); I.chair(f, -3.1, 0.15, 2); I.chair(f, -2.5, -1.3); I.sofa(f, 2.8, 0.4, 0, '#4f7d74'); I.rug(f, 2.8, 2.6, 0, '#c08a3e'); I.shelf(f, 4.9, -1.5, 3); I.plant(f, 4.5, 4.9); I.art(f, 1.4, -3.6); I.piano(f, 1.6, -3.2); I.lamp(f, 4.6, 0.6);
    [[-1, -1.8], [0.3, 1.2], [2.8, 2.8], [1.9, 4.3], [3.7, 4.1], [-4.2, 1.6], [-1.2, 1.7], [0.4, -1.6]].forEach(([x, z], i) => f.spot(`person${i}`, x, z, (i * 1.7) % 6.28));

    const c = this.building('cafe');
    I.counter(c, 0.6, -1.9, 0, 5, '#2f6660', '#e6c48f'); I.shelf(c, -1.2, -3.45); I.shelf(c, 2.4, -3.45);
    c.inner.soft('metal:#c9702f', 0, FLOOR + 1.2, -1.95, 0.8, 0.5, 0.5, 0.08); c.inner.ball('metal:#d98a45', 0, FLOOR + 1.5, -1.95, 0.24); c.inner.soft('solid:#f7efe0', 1.6, FLOOR + 1.02, -1.9, 0.6, 0.12, 0.34);
    for (let i = 0; i < 4; i++) c.inner.ball(`solid:${['#c98a4a', '#8a4f33', '#e3b56b', '#b5402f'][i]}`, 1.4 + i * 0.13, FLOOR + 1.12, -1.9, 0.055);
    c.spot('counter', 0.6, -1, Math.PI).hit('coffee', 'Coffee counter', 0.6, 0.9, -1.9, 5, 1.8, 0.9, 'counter');
    [[-3.6, 1.6], [3.6, 1.6], [-3.8, -1.4]].forEach(([x, z], i) => { I.cafeTable(c, x, z); I.chair(c, x - 0.7, z, 1); I.chair(c, x + 0.7, z, 3); c.spot(`seat${i}`, x, z + 0.9, 0); });
    for (const x of [-3.7, 3.7]) { I.cafeTable(c, x, 5.2); I.chair(c, x - 0.7, 5.2, 1); I.chair(c, x + 0.7, 5.2, 3); } c.spot('patio0', -2.3, 5.4, -0.6).spot('patio1', 2.3, 5.4, 0.6);

    const o = this.building('office');
    for (const [x, z] of [[-3.8, -2.6], [0, -2.6], [3.8, -2.6], [-3.8, 0.6], [3.8, 0.6]]) { I.desk(o, x, z); I.chair(o, x, z + 0.72, 2); }
    I.shelf(o, -5.65, -1, 1); I.shelf(o, 5.65, -1, 3); I.plant(o, -5.2, 3.2); I.plant(o, 5.2, 3.2); I.rug(o, 0, 1.8, 0, '#365468');
    o.spot('desk', 0, -1.3, Math.PI).spot('work0', -2.2, 1.8).spot('work1', 2.2, 1.9); o.hit('work', 'Your desk', 0, 0.8, -2.5, 1.8, 1.5, 1.4, 'desk');

    const s = this.building('shop');
    I.counter(s, 2.2, -2.2, 0, 3.4, '#5b7f7d', '#d9b98a'); I.shelf(s, -4.4, -3.45); I.shelf(s, -2.9, -3.45); I.rug(s, -2.9, 0.8, 0, '#516b86'); I.lamp(s, -5, 1.4); I.plant(s, -4.6, 4.8); I.sofa(s, -2.9, -1.4, 0, '#d99a4a'); I.art(s, 0.2, -3.6);
    s.spot('counter', 2.2, -1.2, Math.PI).hit('shop', 'Shop counter', 2.2, 0.8, -2.2, 3.6, 1.6, 0.9, 'counter').spot('browse', -2.6, 1.4, 1);
    for (const [x, col] of [[4.2, '#c98d52'], [4.7, '#4b4642']] as const) { s.inner.soft('fabric:#d8c3a0', x, FLOOR + 0.12, 1.4, 0.44, 0.2, 0.6, 0.1); s.inner.ball(`fabric:${col}`, x, FLOOR + 0.26, 1.4, 0.15, 0.6, 1, 1.3); }

    const p = this.building('hall');
    p.inner.box('wood:#8a4f33', 0, FLOOR + 0.15, -3.7, 6, 0.3, 1.8); p.block(0, -3.7, 6, 1.8); I.piano(p, -1.8, -3.6); for (const x of [2.4, 3]) p.inner.soft('solid:#24282c', x - 0.4, FLOOR + 0.8, -3.9, 0.55, 1, 0.5, 0.04);
    I.counter(p, 5.6, -0.4, 3, 4, '#7a3a2e', '#e6c48f'); for (const [x, z] of [[-5.6, -2.5], [-5.6, 0.4], [-5.6, 3]]) I.cafeTable(p, x, z);
    const tones = ['#e0574a', '#f0b34d', '#4fa3a0', '#6f7fc4']; for (let i = 0; i < 6; i++) for (let j = 0; j < 4; j++) p.inner.box(`solid:${tones[(i + j * 3) % 4]}`, -2.5 + i, FLOOR + 0.006, -1.2 + j, 0.96, 0.012, 0.96);
    for (let k = 0; k < 4; k++) for (let i = 0; i <= 16; i++) { const t = i / 16, x = -6.6 + 13.2 * t; p.inner.ball(i % 2 ? 'lamp' : 'solid:#e0a13a', x, FLOOR + 3.1 - Math.sin(t * Math.PI) * 0.45, -3 + k * 2.2, 0.07); }
    for (let i = 0; i < 9; i++) p.spot(`dance${i}`, -2.4 + (i % 5) * 1.2, -0.8 + Math.floor(i / 5) * 1.7, (i * 2.1) % 6.28);
  }

  private park() {
    const b = this.props, x0 = -24, z0 = 17;
    b.tube('cobble', x0, 0.05, z0, 6.2, 6.2, 0.14, 48); b.box('cobble', x0, 0.05, 9.4, 3, 0.135, 7); b.box('cobble', x0 - 9, 0.05, z0, 8, 0.135, 2.2); b.box('cobble', x0 + 8.5, 0.05, z0, 7, 0.135, 2.2);
    // Fountain
    b.tube('rock:#e6dcc8', x0, 0.35, z0, 2.3, 2.2, 0.55, 32); b.tube('water', x0, 0.6, z0, 1.95, 1.95, 0.06, 32); b.tube('rock:#e6dcc8', x0, 0.9, z0, 0.42, 0.28, 1, 16); b.tube('rock:#e6dcc8', x0, 1.45, z0, 0.4, 1.05, 0.24, 24); b.tube('water', x0, 1.56, z0, 0.95, 0.95, 0.04, 24); b.tube('rock:#e6dcc8', x0, 1.85, z0, 0.16, 0.1, 0.6, 12); b.ball('rock:#e6dcc8', x0, 2.2, z0, 0.2);
    this.nav.fill(x0 - 2.4, z0 - 2.4, x0 + 2.4, z0 + 2.4, 1);
    for (const [x, z, r] of [[x0 - 4.8, z0 - 3.6, 0], [x0 + 4.8, z0 - 3.6, 0], [x0 - 3, z0 + 5.4, Math.PI], [x0 + 3, z0 + 5.4, Math.PI]] as const) this.bench(x, z, r);
    this.parkSpots = [[0, -4.2, Math.PI], [-3.5, 0, 1.6], [3.5, 0.4, -1.6], [-2.2, 3.4, 2.4], [2.4, 3.3, -2.4], [-9, 0.3, 1], [8.6, -0.3, -1]].map(([x, z, face]) => ({ x: x0 + x, z: z0 + z, face }));
    // Swings, a pergola and a low stone wall
    const sx = -40, sz = 18; for (const s of [-1, 1]) for (const q of [-1, 1]) b.box('metal:#3f7f7a', sx + s * 1.9, 1.15, sz + q * 0.5, 0.09, 2.4, 0.09, 0, -q * 0.4); b.box('metal:#3f7f7a', sx, 2.25, sz, 4, 0.1, 0.1);
    for (const x of [-0.9, 0.9]) { for (const s of [-0.24, 0.24]) b.box('metal:#8c979a', sx + x + s, 1.4, sz, 0.02, 1.7, 0.02); b.box('wood:#c47a48', sx + x, 0.56, sz, 0.56, 0.05, 0.24); } this.nav.fill(sx - 2.1, sz - 0.7, sx + 2.1, sz + 0.7, 1);
    const px = -11, pz = 19; for (const i of [-1, 1]) for (const j of [-1, 1]) { b.box('stone', px + i * 1.8, 0.5, pz + j * 1.5, 0.5, 0.9, 0.5); b.box('wood:#8a5638', px + i * 1.8, 1.7, pz + j * 1.5, 0.2, 1.9, 0.2); this.nav.fill(px + i * 1.8 - 0.3, pz + j * 1.5 - 0.3, px + i * 1.8 + 0.3, pz + j * 1.5 + 0.3, 1); }
    for (const j of [-1, 1]) b.box('wood:#8a5638', px, 2.7, pz + j * 1.5, 4.8, 0.18, 0.16); for (let i = 0; i < 9; i++) b.box('wood:#a06a45', px - 2.2 + i * 0.55, 2.84, pz, 0.1, 0.12, 4);
    this.parkSpots.push({ x: px, z: pz, face: Math.PI });
    for (const [x, w] of [[-43, 14], [-29, 6.6], [-16.5, 9]]) { b.box('stone', x, 0.36, 7.2, w, 0.6, 0.42); b.box('rock:#e2d5bd', x, 0.7, 7.2, w + 0.1, 0.1, 0.54); this.nav.fill(x - w / 2, 6.9, x + w / 2, 7.5, 1); }
    const f = this.foliage;
    for (const [x, z, s] of [[-44, 12, 1.15], [-34, 25, 1.2], [-17, 26, 1.1], [-46, 24, 1.05], [-33, 11, 0.95], [-14, 12, 1], [-25.5, 27, 1.1]]) this.tree('oak', x, z, s);
    for (const [x, z] of [[-6, 25], [-39, 27.5]]) this.tree('pine', x, z, 1.1);
    for (let i = 0; i < 26; i++) { const a = (i / 26) * 6.283; if (Math.abs(Math.cos(a)) > 0.93 || Math.sin(a) < -0.93) continue; const r = 7; f.add((['lupinBlue', 'lupinPink', 'lavender', 'daisy'] as const)[i % 4], x0 + Math.cos(a) * r, z0 + Math.sin(a) * r, 0.9, 0.1); }
    for (let x = -49; x < -8; x += 1.5) if (Math.abs(x + 24) > 2.4) f.add(x % 4.5 < 1.5 ? 'rose' : 'bush', x, 8, 0.75, 0.1);
  }
  private tree(kind: 'oak' | 'maple' | 'pine', x: number, z: number, s = 1) { this.foliage.add(kind, x, z, s, 0.05); this.nav.fill(x - 0.4, z - 0.4, x + 0.4, z + 0.4, 1); }

  private gardens() {
    const b = this.props, f = this.foliage;
    for (const h of this.buildings) {
      const { x, z, w, d, wing, door, flip, porch } = h.plan, s = flip ? -1 : 1, front = z + s * (d / 2), edge = s * -6.3, dx = x + s * door;
      const from = front + s * (porch ? 2 : 0.1), mid = (from + edge) / 2;
      b.box('cobble', dx, 0.055, mid, (h.plan.doorWidth ?? 1.3) + 0.7, 0.13, Math.abs(edge - from));
      if (h.plan.id === 'cafe') b.box('cobble', x, 0.05, front + s * 1.9, w + 1, 0.12, 3.8);
      const kinds = ['lupinBlue', 'lupinPink', 'lavender', 'lupinPink', 'lupinBlue', 'daisy'] as const; let k = 0;
      if (wing) for (let i = -wing.w / 2 + 0.1; i <= wing.w / 2 + 0.1; i += 0.42) f.add(kinds[k++ % 5], x + s * (wing.x + i), front + s * (wing.p + 0.65), 1, 0.1);
      if (wing) this.nav.fill(x + s * (wing.x - wing.w / 2), front + s * wing.p, x + s * (wing.x + wing.w / 2), front + s * (wing.p + 0.95), 1);
      if (!wing && h.plan.id !== 'cafe') for (let i = -w / 2 + 0.3; i <= w / 2 - 0.2; i += 0.5) if (Math.abs(i - door) > 1.7) { f.add(kinds[k++ % 6], x + s * i, front + s * 0.7, 0.9, 0.1); }
      for (const e of [-1, 1]) for (let i = 0; i < 6; i++) f.add(i % 3 ? 'bush' : 'lavender', x + e * (w / 2 + 0.75), z - d / 2 + 0.7 + i * (d / 6), i % 3 ? 0.72 : 0.95, 0.1);
      for (const e of [-1, 1]) for (let q = 0; q < 2; q++) { // path lanterns
        const lx = dx + e * 1.25, lz = mid + s * (q * 2.4 - 1.4); if (Math.abs(lz) < 6.6) continue; b.tube('wood:#6b452c', lx, 0.3, lz, 0.045, 0.045, 0.5, 8); b.box('metal:#4a3228', lx, 0.58, lz, 0.2, 0.05, 0.2); b.box('lamp', lx, 0.7, lz, 0.11, 0.2, 0.11); b.add('metal:#4a3228', new THREE.ConeGeometry(0.19, 0.14, 4), new THREE.Matrix4().makeRotationY(0.785).setPosition(lx, 0.88, lz));
      }
      for (let i = 0; i < 16; i++) { const a = i * 2.399, r = 5 + (i % 5) * 1.4, tx = x + Math.cos(a) * r * 1.3, tz = front + s * (1.6 + (i % 4)); if (Math.abs(tx - dx) > 1.4 && Math.abs(tz) > 6.7) f.add('tuft', tx, tz, 0.9, 0.1); }
    }
    for (const [x, z] of [[-29.6, -7.2], [-4.2, -7.2]]) { // mailboxes
      b.box('wood:#6b452c', x, 0.6, z, 0.1, 1.1, 0.1); b.soft('metal:#e8e2d2', x, 1.24, z, 0.28, 0.28, 0.52, 0.1); b.box('solid:#c8452f', x + 0.16, 1.36, z - 0.1, 0.02, 0.18, 0.08);
    }
    // Between the lots: trees, rocks and hedges, as leafy as the reference picture.
    for (const [k, x, z, s] of [['oak', -48, -14, 1.1], ['oak', -24, -21, 1.25], ['maple', -23.5, -10, 0.95], ['pine', -2.4, -11, 1], ['oak', 1, -23, 1.2], ['maple', 24.5, -12, 1], ['oak', 24.5, -23, 1.2], ['oak', 48, -20, 1.15], ['maple', 46.5, -9.5, 0.9], ['pine', 0.5, 12, 1.05], ['oak', 1, 22, 1.2], ['maple', 21, 10.5, 0.95], ['oak', 22, 23, 1.2], ['oak', 47.5, 20, 1.1], ['pine', 46.5, 10, 0.95]] as const) this.tree(k, x, z, s);
    for (const [x, z, s] of [[-4.6, -9.2, 0.6], [-3.8, -8.8, 0.4], [-22, -11.4, 0.6], [22.8, -9.6, 0.5], [2, 9.6, 0.55], [23, 12.6, 0.6]]) { b.add('rock', new THREE.DodecahedronGeometry(s, 1), new THREE.Matrix4().makeScale(1.3, 0.75, 1).setPosition(x, 0.2, z)); f.add('lavender', x + 0.7, z + 0.2, 0.9, 0.1); f.add('daisy', x - 0.8, z + 0.3, 0.8, 0.1); }
    for (let x = -50; x < 51; x += 3.4) { if (this.buildings.every((h) => h.plan.flip || Math.abs(h.plan.x - x) > 1.9 || true) && Math.abs((x + 200) % 25 - 14) > 3) f.add('tuft', x, -6.8, 0.8, 0.1); }
  }

  private surroundings() {
    const f = this.foliage, b = this.props; let q = 0; const n = () => { q = (q * 9301 + 49297) % 233280; return q / 233280; };
    for (let x = -74; x <= 74; x += 4.2) for (const s of [-1, 1]) for (let r = 0; r < 2; r++) {
      const xx = x + n() * 3, zz = s * (31 + r * 7 + n() * 4); f.add(n() < 0.18 ? 'pine' : n() < 0.75 ? 'oak' : 'maple', xx, zz, 1.05 + n() * 0.55, 0.1 + Math.max(0, Math.abs(zz) - 32) ** 2 * 0.0035);
    }
    for (const s of [-1, 1]) for (let z = -28; z <= 28; z += 6) if (Math.abs(z) > 7) f.add(n() < 0.3 ? 'pine' : 'oak', s * (57 + n() * 5), z, 1.15, 0.1);
    // Town blocks beyond the trees
    for (const [x, z, w, h, col] of [[-62, -52, 22, 15, '#d9a27c'], [-30, -56, 18, 12, '#e3c79a'], [22, -56, 24, 16, '#cf9a78'], [58, -52, 20, 13, '#e0cfae'], [84, 0, 14, 12, '#d9b38a'], [-86, 0, 14, 14, '#cfa584'], [-40, 56, 24, 14, '#e0c29a'], [30, 56, 22, 12, '#d6a683']] as const) {
      b.box(`plaster:${col}`, x, h / 2, z, w, h, 10); b.box('plaster:#f2e6cf', x, h + 0.2, z, w + 1, 0.6, 11); const s = z > 0 ? -1 : 1;
      for (let i = 0; i < Math.floor(w / 3); i++) for (let j = 0; j < Math.floor(h / 3.4); j++) b.box('solid:#51606a', x - w / 2 + 2 + i * 3, 2.5 + j * 3.4, z + s * 5.02, 1.3, 1.9, 0.12);
    }
  }
}
