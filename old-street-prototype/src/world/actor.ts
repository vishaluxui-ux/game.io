import * as THREE from 'three';
import type { Person } from '../sim/types';
import { Character, JOINTS } from './character';
import type { P } from './nav';
import { pose, type PoseName } from './poses';
import type { Town } from './town';

const turnTo = (from: number, to: number, k: number) => { let d = (to - from) % (Math.PI * 2); if (d > Math.PI) d -= Math.PI * 2; if (d < -Math.PI) d += Math.PI * 2; return from + d * k; };
/** A person on the street: walks paths, holds poses, and can be busy with someone. */
export class Actor {
  body: Character;
  pos = new THREE.Vector3();
  heading = 0;
  busy = false;
  still: PoseName = 'idle';
  hit: THREE.Mesh;
  private path: P[] = [];
  private arrive: (() => void) | null = null;
  private now: PoseName = 'idle';
  private clock = 0;
  private side: 1 | -1 = 1;
  private face: number | null = null;
  private lift = 0;
  /** Extra height, for lying in a crib. */
  raise = 0;
  private slide: { x: number; z: number; done: () => void } | null = null;
  private seed = Math.random() * 10;
  constructor(public person: Person, private town: Town, at: P, scene: THREE.Object3D) {
    this.body = new Character(person); this.place(at);
    this.hit = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.4, 1.9 * this.body.height, 8).translate(0, 0.95 * this.body.height, 0), new THREE.MeshBasicMaterial({ visible: false }));
    this.body.group.add(this.hit); this.hit.scale.setScalar(1 / this.body.group.scale.x); scene.add(this.body.group);
  }
  get id() { return this.person.id; }
  get walking() { return this.path.length > 0; }
  place(at: P, heading = this.heading) { this.pos.set(at.x, this.town.height(at), at.z); this.lift = this.pos.y; this.heading = heading; this.face = null; this.path = []; this.arrive = null; this.slide = null; }
  go(to: P, done?: () => void, face?: number): boolean {
    this.act(null); this.path = this.town.nav.path(this.pos, to);
    if (!this.path.length) return false;
    this.arrive = done ?? null; this.face = face ?? null; return true;
  }
  /** Step straight to a point nearby, for getting close enough to hug. */
  glide(to: P, done: () => void) { this.path = []; this.arrive = null; this.slide = { ...to, done }; }
  stop() { this.path = []; this.arrive = null; }
  /** Hold a pose until told otherwise. */
  act(name: PoseName | null, side: 1 | -1 = 1) { this.now = name ?? this.still; this.side = side; this.clock = 0; if (!name) this.body.hold(null); }
  look(at: P) { this.face = Math.atan2(at.x - this.pos.x, at.z - this.pos.z); }
  turn(a: number) { this.face = a; }

  update(dt: number, time: number) {
    this.clock += dt;
    const speed = 2.05 * Math.sqrt(this.body.height);
    if (this.path.length) {
      let step = speed * dt;
      while (step > 0 && this.path.length) {
        const q = this.path[0], dx = q.x - this.pos.x, dz = q.z - this.pos.z, d = Math.hypot(dx, dz);
        if (d > 0.001) this.heading = turnTo(this.heading, Math.atan2(dx, dz), 1 - Math.exp(-dt * 12));
        if (d <= step) { this.pos.x = q.x; this.pos.z = q.z; this.path.shift(); step -= d; } else { this.pos.x += (dx / d) * step; this.pos.z += (dz / d) * step; step = 0; }
      }
      if (!this.path.length) { const f = this.arrive; this.arrive = null; this.now = this.still; f?.(); }
    } else if (this.slide) {
      const q = this.slide, dx = q.x - this.pos.x, dz = q.z - this.pos.z, d = Math.hypot(dx, dz), step = dt * 1.5;
      if (d <= step) { this.pos.x = q.x; this.pos.z = q.z; this.slide = null; q.done(); } else { this.pos.x += (dx / d) * step; this.pos.z += (dz / d) * step; }
      if (this.face !== null) this.heading = turnTo(this.heading, this.face, 1 - Math.exp(-dt * 9));
    } else if (this.face !== null) this.heading = turnTo(this.heading, this.face, 1 - Math.exp(-dt * 9));
    this.lift += (this.town.height(this.pos) - this.lift) * (1 - Math.exp(-dt * 14)); this.pos.y = this.lift;
    this.draw(dt, time);
  }
  /** Settle straight into the current pose, for a still picture. */
  snap() { this.lift = this.town.height(this.pos); this.pos.y = this.lift; this.draw(10, 1); }
  private draw(dt: number, time: number) {
    const p = pose(this.path.length ? 'walk' : this.now, this.path.length ? this.clock * (0.75 + 0.25 / this.body.height) : this.clock, this.side, this.seed), k = 1 - Math.exp(-dt * (this.path.length ? 22 : 8));
    for (const j of JOINTS) { const r = p.j[j] ?? [0, 0, 0], e = this.body.joints[j].rotation; e.x += (r[0] - e.x) * k; e.y += (r[1] - e.y) * k; e.z += (r[2] - e.z) * k; }
    const h = this.body.joints.hips.position; h.y += (0.92 + (p.y ?? 0) - h.y) * k;
    this.body.group.position.set(this.pos.x, this.pos.y + this.raise, this.pos.z); this.body.group.rotation.y = this.heading; this.body.blink(time);
  }
  /** Redraw after a birthday changes how someone looks. */
  refresh(p: Person) { this.person = p; const parent = this.body.group.parent!; const hit = this.hit; this.body.dispose(); this.body = new Character(p); hit.scale.setScalar(1 / this.body.group.scale.x); this.body.group.add(hit); parent.add(this.body.group); }
  remove() { this.body.dispose(); }
}
