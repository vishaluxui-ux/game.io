import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { Pet } from '../sim/types';
import type { P } from './nav';
import type { Town } from './town';

export const COATS = { dog: ['#c98d52', '#4b4642', '#e9d9b8'], cat: ['#d98b45', '#3d3a39', '#cfc6ba'] };
const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85 });
function mesh(list: [THREE.BufferGeometry, string, number, number, number, number, number, number, number?][]) {
  const m = new THREE.Mesh(mergeGeometries(list.map(([g, col, x, y, z, sx, sy, sz, rx = 0]) => {
    const n = g.toNonIndexed(); n.deleteAttribute('uv'); n.applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, 0, 0)), new THREE.Vector3(sx, sy, sz)));
    const c = new THREE.Color(col), a = new Float32Array(n.attributes.position.count * 3); for (let i = 0; i < a.length; i += 3) a.set([c.r, c.g, c.b], i); n.setAttribute('color', new THREE.BufferAttribute(a, 3)); return n;
  })), mat); m.castShadow = true; m.receiveShadow = true; return m;
}
const ball = () => new THREE.SphereGeometry(1, 16, 12);
/** A cat or dog that follows its person around. */
export class PetActor {
  group = new THREE.Group(); hit: THREE.Mesh; pos = new THREE.Vector3(); heading = 0;
  private legs: THREE.Object3D[] = []; private tail = new THREE.Object3D(); private head = new THREE.Object3D(); private body = new THREE.Object3D();
  private path: P[] = []; private wait = 0; private happy = 0; private stride = 0; private sat = 0;
  constructor(readonly pet: Pet, private town: Town, at: P, scene: THREE.Object3D) {
    const dog = pet.kind === 'dog', c = COATS[pet.kind][pet.coat], pale = new THREE.Color(c).lerp(new THREE.Color('#fff6e4'), 0.6).getStyle(), dark = new THREE.Color(c).multiplyScalar(0.6).getStyle(), k = dog ? 1 : 0.74;
    this.body.add(mesh([[ball(), c, 0, 0.36 * k, 0.12, 0.115 * k, 0.12 * k, 0.17], [ball(), c, 0, 0.35 * k, -0.12, 0.1 * k, 0.105 * k, 0.17], [ball(), pale, 0, 0.32 * k, 0.17, 0.09 * k, 0.1 * k, 0.12], [ball(), c, 0, 0.44 * k, 0.25, 0.07 * k, 0.11 * k, 0.08, 0.5]]));
    const f = dog ? 0.095 : 0.03;
    this.head.position.set(0, 0.56 * k, 0.31); this.head.add(mesh([
      [ball(), c, 0, 0, 0, 0.09 * (dog ? 1 : 0.92), 0.083, 0.09], [ball(), pale, 0, -0.026, 0.055 + f * 0.4, 0.045, 0.036, 0.04 + f * 0.55], [ball(), '#211a18', 0, -0.006, 0.075 + f, 0.015, 0.011, 0.011],
      ...[-1, 1].flatMap((s) => [[ball(), '#191210', s * 0.037, 0.018, 0.078, 0.0115, 0.013, 0.008], [ball(), '#ffffff', s * 0.037 + 0.003, 0.023, 0.085, 0.003, 0.003, 0.002],
        dog ? [ball(), dark, s * 0.088, 0.005, -0.012, 0.02, 0.068, 0.042] : [new THREE.ConeGeometry(1, 2, 4), c, s * 0.05, 0.085, -0.005, 0.032, 0.036, 0.018]] as [THREE.BufferGeometry, string, number, number, number, number, number, number][]),
    ])); this.body.add(this.head);
    for (const z of [0.2, -0.2]) for (const s of [-1, 1]) { const l = new THREE.Object3D(); l.position.set(s * 0.065 * k, 0.31 * k, z); l.add(mesh([[new THREE.CapsuleGeometry(0.03 * k, 0.22 * k, 4, 10), c, 0, -0.13 * k, 0, 1, 1, 1], [ball(), pale, 0, -0.275 * k, 0.015, 0.037 * k, 0.028 * k, 0.05 * k]])); this.legs.push(l); this.body.add(l); }
    this.tail.position.set(0, 0.4 * k, -0.27); this.tail.add(mesh([[new THREE.CapsuleGeometry(dog ? 0.021 : 0.016, dog ? 0.2 : 0.3, 4, 10), c, 0, dog ? 0.1 : 0.15, -0.03, 1, 1, 1, -0.25]])); this.body.add(this.tail); this.group.add(this.body);
    const grown = pet.age < 1 ? 0.62 + pet.age * 0.38 : 1; this.group.scale.setScalar(grown * 1.12);
    this.hit = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.9, 0.95).translate(0, 0.4, 0), new THREE.MeshBasicMaterial({ visible: false })); this.group.add(this.hit); this.pos.set(at.x, 0, at.z); scene.add(this.group);
  }
  cheer() { this.happy = 3; }
  update(dt: number, t: number, owner: P & { heading: number }) {
    const d = Math.hypot(owner.x - this.pos.x, owner.z - this.pos.z); this.wait -= dt; this.happy -= dt;
    if (d > 2.6 && this.wait < 0) { this.wait = 0.7; this.path = this.town.nav.path(this.pos, { x: owner.x - Math.sin(owner.heading + 0.9) * 1.1, z: owner.z - Math.cos(owner.heading + 0.9) * 1.1 }); }
    let moving = false;
    if (this.path.length && d > 1) {
      const q = this.path[0], dx = q.x - this.pos.x, dz = q.z - this.pos.z, l = Math.hypot(dx, dz), step = dt * (d > 5 ? 3.6 : 2.3); moving = true;
      let turn = (Math.atan2(dx, dz) - this.heading) % 6.2832; if (turn > 3.1416) turn -= 6.2832; if (turn < -3.1416) turn += 6.2832; this.heading += turn * Math.min(1, dt * 10);
      if (l <= step) { this.pos.x = q.x; this.pos.z = q.z; this.path.shift(); } else { this.pos.x += dx / l * step; this.pos.z += dz / l * step; }
    } else this.path = [];
    this.stride += dt * (moving ? 15 : 0); this.sat += ((moving || this.happy > 0 ? 0 : 1) - this.sat) * Math.min(1, dt * 4);
    this.legs.forEach((l, i) => { l.rotation.x = moving ? Math.sin(this.stride + (i === 0 || i === 3 ? 0 : Math.PI)) * 0.6 : i > 1 ? -this.sat * 1.1 : this.sat * 0.42; });
    this.body.rotation.x = -this.sat * 0.42; this.body.position.y = -this.sat * 0.055;
    this.head.rotation.set(this.sat * 0.36 + Math.sin(t * 1.3) * 0.05, Math.sin(t * 0.7) * 0.3 * this.sat, this.happy > 0 ? Math.sin(t * 6) * 0.15 : 0);
    this.tail.rotation.set(-0.75, 0, Math.sin(t * (this.happy > 0 ? 18 : this.pet.kind === 'dog' ? 7 : 2)) * 0.5);
    this.pos.y += (this.town.height(this.pos) - this.pos.y) * Math.min(1, dt * 14); this.group.position.copy(this.pos); if (this.happy > 0) this.group.position.y += Math.abs(Math.sin(t * 9)) * 0.07; this.group.rotation.y = this.heading;
  }
  remove() { this.group.removeFromParent(); }
}
