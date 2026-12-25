import * as THREE from 'three';
import type { GameState, Person } from '../sim/types';
import type { Anim } from '../sim/interactions';
import { isWeekend, kids, living } from '../sim/game';
import { Actor } from './actor';
import { focus, Materials } from './batch';
import type { Building, Hit, Spot } from './building';
import type { P } from './nav';
import { PetActor } from './petactor';
import { PAIR, type PoseName } from './poses';
import { Stage } from './stage';
import { PLACES, Town, type PlaceId } from './town';

export type Target =
  | { kind: 'person'; id: string; label: string }
  | { kind: 'pet'; label: string }
  | { kind: 'thing'; act: string; label: string }
  | { kind: 'place'; id: PlaceId; label: string }
  | { kind: 'ground'; at: P };
type Role = 'neighbour' | 'family' | 'child' | 'partner';
interface Extra { role: Role; next: number; spot: string | null; stage: number }

const frame = () => new Promise<void>((r) => setTimeout(r, 0));
/** The living street: people, pets, camera, clicks and what everyone is doing. */
export class World {
  stage: Stage; town: Town; mats = new Materials();
  actors = new Map<string, Actor>();
  player!: Actor;
  pet: PetActor | null = null;
  time = 0;
  /** Called every frame, for labels that follow people. */
  onFrame: () => void = () => {};
  onPlace: (id: PlaceId | null) => void = () => {};
  place: PlaceId | null = null;
  held: string | null = null; // the person whose menu is open
  paused = false;
  private extra = new Map<string, Extra>();
  private people = new THREE.Group();
  private taken = new Map<string, string>();
  private timers: { at: number; done: () => void }[] = [];
  private command = 0;
  private hour = 0.15; private hourGoal = 0.15;
  private state!: GameState;
  private ray = new THREE.Raycaster();
  private slow = 0; private fast = false; private frames = 0;
  private inside: Building | null = null;
  private room = new THREE.PointLight('#ffd9a0', 0, 22, 1.1);
  private view: { at: THREE.Vector3 } | null = null;

  constructor(canvas: HTMLCanvasElement) {
    this.stage = new Stage(canvas, this.mats); this.town = new Town(this.mats);
    this.stage.scene.add(this.town.group, this.people, this.room); this.stage.quality(false); this.stage.resize();
    addEventListener('resize', () => this.stage.resize());
  }

  // ---- Who is here ----
  /** Bring the street in line with the saved game. Building people takes a moment, so it reports progress. */
  async sync(s: GameState, progress: (done: number, all: number) => void = () => {}) {
    this.state = s;
    const want: [Person, Role][] = [[s.player, 'neighbour'], ...s.neighbours.map((n): [Person, Role] => [n, s.bonds[n.id]?.stage === 'home' ? 'partner' : 'neighbour']), ...living(s).map((f): [Person, Role] => [f, kids(s).includes(f) ? 'child' : 'family'])];
    const ids = new Set(want.map(([p]) => p.id));
    for (const [id, a] of this.actors) if (!ids.has(id)) { a.remove(); this.actors.delete(id); this.extra.delete(id); this.leave(id); }
    let done = 0;
    for (const [p, role] of want) {
      const stage = p.age < 18 ? Math.floor(p.age) : p.age > 62 ? 101 : p.age > 55 ? 100 : 50, have = this.actors.get(p.id);
      if (!have) {
        const a = new Actor(p, this.town, { x: 0, z: 5 }, this.people); this.actors.set(p.id, a); this.extra.set(p.id, { role, next: 0, spot: null, stage });
        if (p === s.player) a.place(this.town.building('home').spots.mid, 0.4); else this.settle(a, true);
        a.snap(); progress(++done, want.length); await frame();
      } else {
        have.person = p; const x = this.extra.get(p.id)!; if (x.role !== role) { x.role = role; x.next = 0; }
        if (x.stage !== stage) { x.stage = stage; have.refresh(p); if (role === 'child') this.settle(have, true); await frame(); }
      }
    }
    this.player = this.actors.get(s.player.id)!;
    if (this.pet && this.pet.pet !== s.pet) { this.pet.remove(); this.pet = null; }
    if (s.pet && !this.pet) this.pet = new PetActor(s.pet, this.town, this.town.nav.nearest({ x: this.player.pos.x + 1, z: this.player.pos.z + 1 }), this.people);
    this.town.furnitureAtHome(s.furniture, s.babyDue >= 0 || kids(s).some((k) => k.age < 4));
    this.setHour(s.energy);
  }
  /** Send everyone away, before another save is loaded. */
  clear() { for (const a of this.actors.values()) a.remove(); this.actors.clear(); this.extra.clear(); this.taken.clear(); this.pet?.remove(); this.pet = null; this.held = null; this.command++; }
  setHour(energy: number) { this.hourGoal = 0.14 + Math.max(0, Math.min(1, (10 - energy) / 10)) * 0.66; }
  morning() { this.hour = 0.04; this.setHour(this.state.energy); for (const [id, x] of this.extra) if (id !== this.state.player.id) { x.next = 0; this.settle(this.actors.get(id)!, true); } }

  private leave(id: string) { for (const [k, v] of this.taken) if (v === id) this.taken.delete(k); }
  /** Pick somewhere to be. */
  private settle(a: Actor, now = false) {
    const x = this.extra.get(a.id)!, choices: [string, Spot, PoseName][] = [];
    const add = (b: PlaceId, names: string[], pose: PoseName = 'idle') => { const spots = this.town.building(b).spots; for (const n of names) if (spots[n]) choices.push([`${b}-${n}`, spots[n], pose]); };
    a.raise = 0; a.still = 'idle';
    if (x.role === 'child' && a.person.age < 1.5) { const h = this.town.building('home'), p = h.world(5.02, 0.6); a.still = 'sleep'; a.place(p, Math.PI / 2); a.raise = 0.42; a.act(null); x.next = 1e9; return; }
    if (x.role === 'child') add('home', ['mid', 'nook', 'crib', 'pet']);
    else if (x.role === 'family') add('family', ['person0', 'person1', 'person2', 'person3', 'person4', 'person5', 'person6', 'person7']);
    else if (isWeekend(this.state)) add('hall', Array.from({ length: 9 }, (_, i) => `dance${i}`), 'dance');
    else {
      if (x.role === 'partner' && Math.random() < 0.6) add('home', ['sofa', 'nook', 'pet']);
      else { add('cafe', ['seat0', 'seat1', 'seat2', 'patio0', 'patio1']); add('office', ['work0', 'work1']); add('shop', ['browse']); this.town.parkSpots.forEach((s, i) => choices.push([`park-${i}`, s, 'idle'])); this.town.streetSpots.forEach((s, i) => choices.push([`street-${i}`, s, 'idle'])); }
    }
    this.leave(a.id); const free = choices.filter(([k]) => !this.taken.has(k)); x.next = this.time + 14 + Math.random() * 26;
    if (!free.length) return;
    const [key, spot, pose] = free[Math.floor(Math.random() * free.length)]; this.taken.set(key, a.id); x.spot = key;
    if (now) { a.place(spot, spot.face); a.still = pose; a.act(null); }
    else a.go(spot, () => { a.still = pose; a.act(null); }, spot.face);
  }

  // ---- Commands ----
  wait(seconds: number) { return new Promise<void>((done) => this.timers.push({ at: this.time + seconds, done })); }
  /** Walk somewhere. Resolves false when another command replaces this one. */
  walk(to: P & { face?: number }): Promise<boolean> {
    const me = ++this.command; this.view = null;
    return new Promise((r) => { if (Math.hypot(to.x - this.player.pos.x, to.z - this.player.pos.z) < 0.3) { if (to.face !== undefined) this.player.turn(to.face); r(true); return; } if (!this.player.go(to, () => r(me === this.command), to.face)) r(false); const poll = () => { if (me !== this.command) r(false); else if (this.player.walking) this.timers.push({ at: this.time + 0.3, done: poll }); }; poll(); });
  }
  goPlace(id: PlaceId) { return this.walk(this.town.arrival(id)); }
  goSpot(id: PlaceId, spot: string) { return this.walk(this.town.building(id).spots[spot]); }
  thing(act: string): Hit | undefined { return this.town.hits.find((h) => h.act === act); }
  /** Walk up to someone and face them. */
  async approach(id: string, gap = 1.1): Promise<boolean> {
    const a = this.actors.get(id); if (!a) return false;
    a.stop(); a.busy = true; a.act(null); a.look(this.player.pos); const spot = this.near(a, gap), ok = await this.walk(spot);
    if (!ok) { if (this.held !== id) a.busy = false; return false; }
    this.player.look(a.pos); a.look(this.player.pos); await this.wait(0.25); return true;
  }
  private near(a: Actor, gap: number): P {
    const base = Math.atan2(this.player.pos.x - a.pos.x, this.player.pos.z - a.pos.z), nav = this.town.nav;
    for (let i = 0; i < 16; i++) { const t = base + (i % 2 ? 1 : -1) * Math.ceil(i / 2) * 0.4, p = { x: a.pos.x + Math.sin(t) * gap, z: a.pos.z + Math.cos(t) * gap }; if (nav.isFree(p.x, p.z) && this.town.inside(p) === this.town.inside(a.pos)) return p; }
    return nav.nearest(a.pos);
  }
  /** Play an interaction between the player and someone else. */
  async pair(id: string, name: Anim | 'gift') {
    const a = this.player, b = this.actors.get(id), p = PAIR[name]; if (!b || !p) return;
    const mine = this.command, h = Math.atan2(b.pos.x - a.pos.x, b.pos.z - a.pos.z), mx = (a.pos.x + b.pos.x) / 2, mz = (a.pos.z + b.pos.z) / 2, k = p.gap / 2 * Math.max(0.8, (a.body.height + b.body.height) / 2), oa = { x: a.pos.x, z: a.pos.z }, ob = { x: b.pos.x, z: b.pos.z };
    a.busy = b.busy = true;
    // Beside: both face the camera side, the second person on the first one's left.
    const face = p.beside ? h - Math.PI / 2 : h, dir = { x: Math.sin(h), z: Math.cos(h) };
    a.turn(face); b.turn(p.beside ? face : h + Math.PI);
    await Promise.all([[a, -1], [b, 1]].map(([q, s]) => new Promise<void>((r) => (q as Actor).glide({ x: mx + dir.x * k * (s as number), z: mz + dir.z * k * (s as number) }, r))));
    const small = b.body.height < 0.75 && ['hug', 'talk', 'cook'].includes(name) ? 'crouch' : null;
    a.act(small ?? p.a, 1); b.act(p.b, -1); if (p.prop) { a.body.hold(p.prop); if (p.both) b.body.hold(p.prop); }
    if (p.prop && !p.both) { await this.wait(1.1); a.body.hold(null); b.body.hold(p.prop); }
    await this.wait(p.time - (p.prop && !p.both ? 1.1 : 0));
    a.act(null); b.act(null); if (this.command === mine && p.gap < 0.9) { b.glide(ob, () => {}); a.glide(oa, () => {}); await this.wait(0.45); }
    a.busy = false; if (this.held !== id) this.release(id);
  }
  /** A gentle no. */
  async refuse(id: string) { const b = this.actors.get(id); if (!b) return; b.act('listen'); this.player.act('sad'); await this.wait(1.5); this.player.act(null); b.act(null); if (this.held !== id) this.release(id); }
  hold(id: string | null) {
    const old = this.held; this.held = id; if (old && old !== id) this.release(old);
    if (id) { const a = this.actors.get(id); if (a) { a.busy = true; a.stop(); a.act(null); a.look(this.player.pos); } }
  }
  private release(id: string) { const a = this.actors.get(id), x = this.extra.get(id); if (a) a.busy = false; if (x && x.next < 1e8) x.next = this.time + 6 + Math.random() * 8; }
  /** The player does something alone for a while. */
  async solo(pose: PoseName, seconds: number, prop: 'cup' | 'spoon' | null = null) { this.player.act(pose); this.player.body.hold(prop); await this.wait(seconds); this.player.act(null); }
  sit(id: PlaceId, x: number, z: number, face: number) { this.command++; const b = this.town.building(id); this.player.place(b.world(x, z), face + (b.plan.flip ? Math.PI : 0)); }

  // ---- Camera and clicks ----
  /** Look at someone or somewhere without walking there. */
  peek(at: P | null, distance?: number) { this.view = at ? { at: new THREE.Vector3(at.x, 1, at.z) } : null; if (distance) this.stage.look({ distance }); }
  private point = new THREE.Vector2();
  pick(px: number, py: number): Target | null {
    const e = this.stage.renderer.domElement.getBoundingClientRect(); this.point.set(((px - e.left) / e.width) * 2 - 1, 1 - ((py - e.top) / e.height) * 2); this.ray.setFromCamera(this.point, this.stage.camera);
    const seen = (p: P) => { const b = this.town.inside(p); return !b || b === this.inside; };
    let best: Target | null = null, d = 1e9;
    for (const [id, a] of this.actors) { if (a === this.player || !seen(a.pos)) continue; const h = this.ray.intersectObject(a.hit)[0]; if (h && h.distance < d) { d = h.distance; best = { kind: 'person', id, label: a.person.name }; } }
    if (this.pet && seen(this.pet.pos)) { const h = this.ray.intersectObject(this.pet.hit)[0]; if (h && h.distance < d) { d = h.distance; best = { kind: 'pet', label: this.pet.pet.name }; } }
    if (best) return best;
    if (this.inside) for (const t of this.inside.hits) { const h = this.ray.intersectObject(t.box)[0]; if (h && h.distance < d) { d = h.distance; best = { kind: 'thing', act: t.act, label: t.label }; } }
    if (best) return best;
    const box = new THREE.Box3(), v = new THREE.Vector3();
    for (const b of this.town.buildings) { if (b === this.inside) continue; const { x, z, w, d: dd } = b.plan; box.min.set(x - w / 2, 0, z - dd / 2); box.max.set(x + w / 2, 4.5, z + dd / 2); if (this.ray.ray.intersectBox(box, v)) { const q = v.distanceTo(this.ray.ray.origin); if (q < d) { d = q; best = { kind: 'place', id: b.plan.id as PlaceId, label: b.plan.label }; } } }
    if (best) return best;
    const g = this.ray.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 1, 0), -0.12), v);
    return g && Math.abs(g.x) < 53 && Math.abs(g.z) < 29 ? { kind: 'ground', at: { x: g.x, z: g.z } } : null;
  }
  /** Where something is on the page, in pixels. */
  screen(id: string, up = 1.95): { x: number; y: number; seen: boolean } {
    const a = this.actors.get(id), p = a ? a.pos : id === 'pet' && this.pet ? this.pet.pos : this.player.pos, v = new THREE.Vector3(p.x, p.y + (a ? up * a.body.height : 0.9), p.z).project(this.stage.camera), e = this.stage.renderer.domElement;
    return { x: (v.x * 0.5 + 0.5) * e.clientWidth, y: (0.5 - v.y * 0.5) * e.clientHeight, seen: v.z < 1 && Math.abs(v.x) < 1.05 && Math.abs(v.y) < 1.1 };
  }
  hidden(id: string) { const a = this.actors.get(id); if (!a) return true; const b = this.town.inside(a.pos); return !!b && b !== this.inside; }
  whereabouts(id: string): string { const a = this.actors.get(id); if (!a) return ''; const b = this.town.inside(a.pos); if (b) return b.plan.id === 'home' ? 'at your home' : `at the ${b.plan.label.toLowerCase()}`; return a.pos.z > 7.5 && a.pos.x < -8 ? 'in the park' : 'out on the street'; }

  // ---- Every frame ----
  step(dt: number) {
    this.time += dt;
    const due = this.timers.filter((t) => t.at <= this.time); if (due.length) { this.timers = this.timers.filter((t) => t.at > this.time); for (const t of due) t.done(); }
    if (!this.player) return;
    if (!this.actors.size) { this.player.update(dt, this.time); this.town.foliage.time.value = this.time; return; } // the setup preview
    for (const [id, a] of this.actors) { const x = this.extra.get(id)!; if (a !== this.player && !a.busy && !a.walking && this.time > x.next) this.settle(a); a.update(dt, this.time); }
    this.pet?.update(dt, this.time, { x: this.player.pos.x, z: this.player.pos.z, heading: this.player.heading });
    this.town.foliage.time.value = this.time;
    const here = this.town.inside(this.player.pos), p = this.player.pos;
    if (here !== this.inside) { this.inside = here; this.stage.look(here ? { pitch: 0.78, distance: 13.5 } : { pitch: 0.4, distance: 17 }); }
    const place = here ? (here.plan.id as PlaceId) : p.z > 7.6 && p.x < -7 ? 'park' : null; if (place !== this.place) { this.place = place; this.onPlace(place); }
    const party = place === 'hall' && isWeekend(this.state); this.hour += ((party ? 0.93 : this.hourGoal) - this.hour) * (1 - Math.exp(-dt * 0.7)); this.stage.time(this.hour);
    if (here) this.room.position.set(here.plan.x, 4.2, here.plan.z); this.room.intensity = here ? 26 * THREE.MathUtils.smoothstep(this.hour, 0.6, 0.85) : 0;
    if (party) this.room.color.setHSL(0.09 + Math.sin(this.time * 0.8) * 0.05, 0.85, 0.72); else this.room.color.set('#ffd9a0');
  }
  draw(dt: number) {
    if (!this.player) { this.stage.render(); return; }
    const p = this.player.pos; this.stage.update(dt, this.view?.at ?? new THREE.Vector3(p.x, p.y + 1.05, p.z));
    for (const b of this.town.buildings) b.cutaway(b === this.inside, this.stage.view);
    this.stage.camera.updateMatrixWorld(); const v = new THREE.Vector3(p.x, p.y + 1.1, p.z).applyMatrix4(this.stage.camera.matrixWorldInverse); focus.value.set(v.x, v.y, v.z, this.view ? 0 : 1);
    this.stage.render(); this.onFrame();
  }
  run() {
    let last = performance.now();
    const loop = (now: number) => {
      requestAnimationFrame(loop); const real = (now - last) / 1000, dt = Math.min(0.05, real); last = now; if (this.paused) return;
      // Lower the resolution once if the machine cannot keep up.
      if (!this.fast && ++this.frames > 60 && real < 0.5) { this.slow = this.slow * 0.97 + real * 0.03; if (this.slow > 0.03 && this.frames > 200) this.setFast(true); }
      this.step(dt); this.draw(dt);
    };
    requestAnimationFrame(loop);
  }
  setFast(on: boolean) { this.fast = on; this.town.leafShadows(!on); this.stage.quality(on); this.stage.resize(); }
  get isFast() { return this.fast; }

  // ---- Portraits ----
  private studio: THREE.Scene | null = null;
  portrait(id: string, size = 144): string {
    const a = this.actors.get(id); if (!a) return '';
    if (!this.studio) { this.studio = new THREE.Scene(); this.studio.background = new THREE.Color('#a9c3cf'); const l = new THREE.DirectionalLight('#fff0d8', 2.6); l.position.set(1.2, 1.6, 2); this.studio.add(l, new THREE.HemisphereLight('#e6f0f5', '#b08a6a', 1.7)); }
    const g = a.body.group, home = g.parent!, pos = g.position.clone(), rot = g.rotation.y, joints = Object.values(a.body.joints).map((j) => j.rotation.clone());
    for (const j of Object.values(a.body.joints)) j.rotation.set(0, 0, 0); a.body.joints.armL.rotation.z = 0.1; a.body.joints.armR.rotation.z = -0.1;
    const hip = a.body.joints.hips.position.y; a.body.joints.hips.position.y = 0.92; this.studio.add(g); g.position.set(0, 0, 0); g.rotation.y = 0.28;
    const kid = a.person.age < 16, y = 1.6 * g.scale.x, cam = new THREE.PerspectiveCamera(24, 1, 0.1, 20), r = this.stage.renderer; cam.position.set(0, y + 0.05, (kid ? 1.65 : 1.25) * Math.max(0.55, g.scale.x)); cam.lookAt(0, y, 0);
    const dpr = r.getPixelRatio(), shadows = r.shadowMap.enabled; r.shadowMap.autoUpdate = false; r.setViewport(0, 0, size / dpr, size / dpr); r.setScissor(0, 0, size / dpr, size / dpr); r.setScissorTest(true); r.render(this.studio, cam); r.setScissorTest(false);
    const c = document.createElement('canvas'); c.width = c.height = size; const el = r.domElement; c.getContext('2d')!.drawImage(el, 0, el.height - size, size, size, 0, 0, size, size);
    r.shadowMap.autoUpdate = true; r.shadowMap.enabled = shadows; r.setViewport(0, 0, el.width / dpr, el.height / dpr);
    home.add(g); g.position.copy(pos); g.rotation.y = rot; a.body.joints.hips.position.y = hip; Object.values(a.body.joints).forEach((j, i) => j.rotation.copy(joints[i]));
    return c.toDataURL('image/jpeg', 0.85);
  }
}
export { PLACES, type PlaceId };
