import * as C from './sim/config';
import { ageAfter, yearsLeft } from './sim/ageing';
import { chat } from './sim/chat';
import { relationLabel } from './sim/family';
import { isClean } from './sim/filter';
import * as G from './sim/game';
import { INTERACTIONS, reached, STAGE_LABEL, type Anim } from './sim/interactions';
import type { Event as Night, GameState, Gender, Person } from './sim/types';
import { button, coins, dialog, h, icon, $ } from './ui/dom';
import { firstDraft, setup } from './ui/setup';
import { shift } from './ui/shift';
import { COATS } from './world/petactor';
import { PLACES, World, type PlaceId } from './world/engine';

const KEY = 'gameio.save.1';
const TABS = [['here', 'Here'], ['people', 'People'], ['places', 'Places'], ['family', 'Family'], ['story', 'Story']] as const;
type Tab = (typeof TABS)[number][0];
interface Action { label: string; note?: string; run: () => void; off?: string }

/** Joins the rules, the street and the interface. */
export class App {
  world: World;
  s!: GameState;
  private tab: Tab = 'here';
  private menu: { id: string; page: string } | null = null;
  private busy = false;
  private faces = new Map<string, string>();
  private chats: Record<string, { me: boolean; text: string }[]> = {};
  private talking: string | null = null;
  private bubbles: { id: string; el: HTMLElement; until: number }[] = [];
  private restore: unknown;

  constructor(restore: unknown) {
    this.restore = restore; this.world = new World($('view') as HTMLCanvasElement);
    this.world.onFrame = () => this.follow(); this.world.onPlace = () => { this.tab = this.tab === 'places' ? 'here' : this.tab; this.draw(); };
    this.pointer(); this.world.run(); addEventListener('resize', () => { if (this.s && !$('hud').hidden) this.centre(); });
    Object.assign(window, { app: this });
  }

  // ---- Starting and saving ----
  async start() {
    let text: string | null = null; try { text = localStorage.getItem(KEY); } catch { /* private mode */ }
    const r = this.restore as { save?: string } | undefined, s = G.load(r?.save ?? text ?? '');
    if (s) await this.enter(s); else await this.create();
  }
  snapshot() { return this.s ? { save: JSON.stringify(this.s) } : {}; }
  private keep() { try { localStorage.setItem(KEY, JSON.stringify(this.s)); } catch { /* not saved: the save code still works */ } }
  private async create() {
    const w = this.world, home = w.town.building('home').plan, at = { x: home.x + 3.4, z: -5.2 }; $('hud').hidden = true; $('setup').hidden = false; document.body.classList.add('setting');
    const { Actor } = await import('./world/actor'); let doll: InstanceType<typeof Actor> | null = null, key = '', timer = 0;
    const paint = (d: ReturnType<typeof firstDraft>) => {
      const k = JSON.stringify([d.looks, d.gender, d.age > 62]); if (k === key) return; key = k; clearTimeout(timer);
      timer = window.setTimeout(() => { doll?.remove(); doll = new Actor({ id: 'doll', name: '', gender: d.gender, age: d.age || 20, deathAge: 90, looks: { ...d.looks }, alive: true, care: 0 }, w.town, at, w.stage.scene); doll.heading = 0.25; doll.snap(); w.player = doll; }, doll ? 60 : 0);
    };
    const wide = () => innerWidth > 760, frame = () => { w.stage.look({ yaw: 0.2, pitch: 0.1, distance: wide() ? 5.4 : 7.5 }, true); w.stage.offset(wide() ? -innerWidth * 0.19 : 0, wide() ? 0 : innerHeight * 0.24); };
    frame(); addEventListener('resize', frame); w.stage.target.set(at.x, 1.1, at.z);
    const end = async (s: GameState) => { removeEventListener('resize', frame); clearTimeout(timer); doll?.remove(); $('setup').hidden = true; document.body.classList.remove('setting'); w.stage.offset(0, 0); await this.enter(s, true); };
    setTimeout(() => { $('cover').hidden = true; }, 350);
    setup($('setup'), firstDraft(), paint, (n) => void end(G.newGame(n)), () => this.codeDialog((s) => void end(s)));
  }
  private async enter(s: GameState, fresh = false) {
    this.s = s; const cover = $('cover'); cover.hidden = false; $('cover-text').textContent = 'Waking the street';
    await new Promise((r) => setTimeout(r, 30));
    await this.world.sync(s, (n, all) => { ($('cover-bar') as HTMLElement).style.width = `${(n / all) * 100}%`; });
    this.world.stage.look({ yaw: 0.42, pitch: 0.78, distance: 13.5 }, true); this.world.stage.target.copy(this.world.player.pos);
    this.keep(); $('hud').hidden = false; cover.hidden = true; this.draw(); this.centre();
    if (fresh) this.welcome(); else this.mail();
  }
  /** Keep the player in the middle of the view above the panel. */
  private centre() { this.world.stage.offset(0, $('panel').offsetHeight / 2); }
  private welcome() {
    dialog(`Welcome, ${this.s.player.name}`, (close) => [
      h('p', {}, 'This is your street. Click the ground to walk, a person to talk to them, and a building to go there. Drag to turn the camera and scroll to zoom.'),
      h('ul', { class: 'plain-list' }, h('li', {}, 'Each day gives you 10 energy. Work, people and play all use it. Sleep brings the next day.'), h('li', {}, 'Three shared activities make a friend, and then you can chat.'), h('li', {}, 'Dating takes at least seven different days together.')),
      h('footer', {}, button('Start my first day', close, { class: 'main' }))], { onClose: () => this.mail() });
  }
  private mail() { this.s.inbox.forEach((t, i) => setTimeout(() => this.toast(t), 500 + i * 900)); }

  // ---- Small messages ----
  toast(text: string, bad = false) {
    const t = h('p', { class: bad ? 'toast bad' : 'toast' }, text); $('toasts').append(t); while ($('toasts').childElementCount > 4) $('toasts').firstElementChild!.remove(); setTimeout(() => t.remove(), 4500 + text.length * 45);
  }
  private bubble(id: string, text: string, kind = 'say') { const el = h('div', { class: `bubble ${kind}` }, text); $('labels').append(el); this.bubbles.push({ id, el, until: this.world.time + (kind === 'say' ? 2.6 + text.length * 0.03 : 1.8) }); }
  private result(r: G.Result) { if (r.text) this.toast(r.text, !r.ok); this.changed(); return r.ok; }
  private changed() { this.keep(); this.world.setHour(this.s.energy); this.draw(); }

  // ---- Moving labels ----
  private follow() {
    const w = this.world;
    this.bubbles = this.bubbles.filter((b) => { if (w.time > b.until) { b.el.remove(); return false; } const p = w.screen(b.id, 2.12), stack = this.bubbles.filter((o) => o.id === b.id).length > 1 && b.el.classList.contains('gain') ? 48 : 0; b.el.style.transform = `translate(${Math.round(p.x)}px, ${Math.round(p.y - stack)}px) translate(-50%, -100%)`; b.el.hidden = !p.seen; return true; });
    const m = $('ring'); if (this.menu && !m.hidden && innerWidth > 760) {
      const p = w.screen(this.menu.id, 1.15), r = 178, y = Math.min(Math.max(p.y, r + 34), innerHeight - r - $('panel').offsetHeight - 10), x = Math.min(Math.max(p.x, r + 80), innerWidth - 476); m.style.transform = `translate(${Math.round(x)}px, ${Math.round(y)}px)`;
    } else m.style.transform = '';
  }

  // ---- Pointer ----
  private pointer() {
    const c = $('view'), live = new Map<number, { x: number; y: number }>(); let moved = 0, pinch = 0;
    c.addEventListener('pointerdown', (e) => { live.set(e.pointerId, { x: e.clientX, y: e.clientY }); moved = 0; try { c.setPointerCapture(e.pointerId); } catch { /* pointer already gone */ } });
    c.addEventListener('pointermove', (e) => {
      const p = live.get(e.pointerId);
      if (!p) { this.hover(e); return; }
      const dx = e.clientX - p.x, dy = e.clientY - p.y; live.set(e.pointerId, { x: e.clientX, y: e.clientY }); moved += Math.abs(dx) + Math.abs(dy);
      if (live.size === 2) { const [a, b] = [...live.values()], d = Math.hypot(a.x - b.x, a.y - b.y); if (pinch) this.world.stage.zoom(pinch / d); pinch = d; } else if (moved > 6) this.world.stage.orbit(dx, dy);
    });
    const up = (e: PointerEvent) => { const was = live.delete(e.pointerId); pinch = 0; if (was && e.type === 'pointerup' && moved < 7 && !live.size) this.click(e.clientX, e.clientY); };
    c.addEventListener('pointerup', up); c.addEventListener('pointercancel', up); c.addEventListener('pointerleave', () => { $('tip').hidden = true; });
    c.addEventListener('wheel', (e) => { e.preventDefault(); this.world.stage.zoom(Math.exp(e.deltaY * 0.0012)); }, { passive: false });
    addEventListener('keydown', (e) => {
      if (/INPUT|SELECT|TEXTAREA/.test((e.target as HTMLElement).tagName) || document.querySelector('dialog[open]')) return;
      if (e.key === 'Escape') { this.closeMenu(); this.closeChat(); }
      const turn = { ArrowLeft: [-60, 0], ArrowRight: [60, 0], ArrowUp: [0, 40], ArrowDown: [0, -40] }[e.key]; if (turn && !(e.target as HTMLElement).closest?.('#panel, #ring')) { e.preventDefault(); this.world.stage.orbit(turn[0], turn[1]); }
      if (e.key === '+' || e.key === '=') this.world.stage.zoom(0.88); if (e.key === '-') this.world.stage.zoom(1.14);
    });
  }
  private hover(e: PointerEvent) {
    if (!this.s || $('hud').hidden || e.pointerType === 'touch') return;
    const t = this.world.pick(e.clientX, e.clientY), tip = $('tip'), text = t && t.kind !== 'ground' ? (t.kind === 'place' ? `Go to: ${t.label}` : t.label) : ''; $('view').style.cursor = text ? 'pointer' : ''; tip.hidden = !text; tip.textContent = text; tip.style.transform = `translate(${e.clientX + 14}px, ${e.clientY + 16}px)`;
  }
  private click(x: number, y: number) {
    if (!this.s || $('hud').hidden || this.busy) return; const t = this.world.pick(x, y); $('tip').hidden = true; if (this.menu) { this.closeMenu(); if (!t || t.kind === 'ground') return; } if (!t) return;
    if (t.kind === 'person') this.openMenu(t.id); else if (t.kind === 'pet') this.openMenu('pet'); else if (t.kind === 'place') void this.world.goPlace(t.id); else if (t.kind === 'ground') void this.world.walk(t.at);
    else { this.tab = 'here'; void this.useThing(t.act); }
  }

  // ---- The panel along the bottom ----
  face(id: string) {
    const p = this.person(id), key = p ? `${id}:${p.age < 18 ? Math.floor(p.age) : p.age > 62 ? 'old' : 'adult'}` : id; let f = this.faces.get(key); if (!f) { f = this.world.portrait(id); if (f) this.faces.set(key, f); } return f ?? '';
  }
  private person(id: string): Person | undefined { return id === this.s.player.id ? this.s.player : G.neighbour(this.s, id) ?? this.s.family.find((f) => f.id === id); }
  draw() {
    if (!this.s || $('hud').hidden) return; const s = this.s, hot = document.activeElement?.closest('#panel') ? document.activeElement!.getAttribute('data-k') : null;
    const month = s.day >= 28 ? `, day ${s.day + 1}` : `, day ${s.day + 1}`;
    const pips = h('div', { class: 'pips', role: 'img', 'aria-label': `Energy ${s.energy} of ${C.ENERGY_PER_DAY}` }, Array.from({ length: Math.max(C.ENERGY_PER_DAY, s.energy) }, (_, i) => h('i', { class: i < s.energy ? 'on' : '' })));
    $('me').replaceChildren(h('img', { src: this.face(s.player.id), alt: '', width: 72, height: 72 }), h('div', {}, h('strong', {}, s.player.name, h('small', {}, `, ${Math.floor(s.player.age)}`)), h('span', { class: 'day' }, G.DAY_NAMES[G.weekday(s)] + month), h('span', { class: 'energy' }, 'Energy', pips)));
    $('money').replaceChildren(h('div', { class: s.wallet < 0 ? 'sum owing' : 'sum' }, h('span', {}, 'Wallet'), coins(s.wallet)), button([h('span', {}, 'Savings jar'), coins(s.jar)], () => this.jarDialog(), { class: 'sum', 'data-k': 'jar' }), button([icon('sleep'), 'Sleep'], () => void this.sleep(), { class: 'main', 'data-k': 'sleep', disabled: this.busy }));
    $('tabs').replaceChildren(...TABS.map(([id, label]) => button([icon(id), h('span', {}, label)], () => { this.tab = id; this.draw(); }, { class: 'tab', role: 'tab', 'aria-selected': String(id === this.tab), 'aria-controls': 'strip', 'data-k': `tab-${id}` })));
    const strip = $('strip'), at = strip.dataset.tab === this.tab ? strip.scrollLeft : 0; strip.dataset.tab = this.tab; strip.replaceChildren(...this.strip()); strip.scrollLeft = at;
    if (hot) (document.querySelector(`#panel [data-k="${hot}"]`) as HTMLElement | null)?.focus({ preventScroll: true });
  }
  private strip(): HTMLElement[] {
    const s = this.s;
    if (this.tab === 'here') { const [title, list] = this.hereActions(); return [h('p', { class: 'where' }, title), ...list.map((a) => button([h('strong', {}, a.label), h('small', {}, a.off || a.note || '')], a.run, { class: 'act', disabled: !!a.off || this.busy, 'data-k': `do-${a.label}` }))]; }
    if (this.tab === 'people') return [...s.neighbours].sort((a, b) => s.bonds[b.id].points - s.bonds[a.id].points).map((n) => { const b = s.bonds[n.id]; return button([h('img', { src: this.face(n.id), alt: '', width: 64, height: 64 }), h('strong', {}, n.name), h('small', {}, STAGE_LABEL[b.stage]), h('i', { class: 'meter', style: `--v:${b.points}%` }), b.invited === s.day && h('b', { class: 'dot', title: 'Would like to see you today' })], () => this.openMenu(n.id), { class: 'person', 'data-k': n.id }); });
    if (this.tab === 'places') return PLACES.map((p) => button([h('strong', {}, p.label), h('small', {}, this.world.place === p.id ? 'You are here' : ({ home: 'Eat, save, sleep', family: 'Visit relatives', cafe: 'Coffee, 10 coins', office: 'Weekday shifts', park: 'Meet people', shop: 'Furniture and pets', hall: 'Weekend parties' } as Record<PlaceId, string>)[p.id])], () => { this.closeMenu(); void this.world.goPlace(p.id); }, { class: 'act place', disabled: this.busy, 'data-k': p.id }));
    if (this.tab === 'family') {
      const list: HTMLElement[] = G.living(s).map((f) => button([h('img', { src: this.face(f.id), alt: '', width: 64, height: 64 }), h('strong', {}, f.name), h('small', {}, `${relationLabel(f.relation)}, ${Math.floor(f.age)}`), h('i', { class: 'meter', style: `--v:${f.care}%` })], () => this.openMenu(f.id), { class: 'person', 'data-k': f.id }));
      if (s.pet) list.push(button([h('i', { class: `paw ${s.pet.kind}`, style: `--c:${COATS[s.pet.kind][s.pet.coat]}` }), h('strong', {}, s.pet.name), h('small', {}, `Your ${s.pet.kind}, ${s.pet.age < 1 ? 'puppy years' : Math.floor(s.pet.age)}`.replace('puppy years', s.pet.kind === 'cat' ? 'kitten' : 'puppy')), h('i', { class: 'meter', style: `--v:${s.pet.love}%` })], () => this.openMenu('pet'), { class: 'person', 'data-k': 'pet' }));
      const young = G.kids(s).length, canPlan = !s.partnerId || s.bonds[s.partnerId].stage === 'home';
      list.push(s.babyDue >= 0 ? h('p', { class: 'where' }, `A baby arrives in ${s.babyDue - s.day} day${s.babyDue - s.day === 1 ? '' : 's'}.`) : button([h('strong', {}, 'Welcome a baby'), h('small', {}, canPlan ? `Takes a week. ${C.BABY_PER_WEEK} coins a week` : 'Move in together first')], () => this.planBaby(), { class: 'act', disabled: !canPlan || young >= 3, 'data-k': 'baby' }));
      return list;
    }
    return [...s.album].reverse().slice(0, 40).map((a) => h('div', { class: 'memory' }, h('small', {}, `Day ${a.day + 1}`), h('span', {}, a.text)));
  }
  private hereActions(): [string, Action[]] {
    const s = this.s, w = this.world, go = (label: string, id: PlaceId, note: string): Action => ({ label, note, run: () => void w.goPlace(id) });
    const work = G.canWork(s);
    switch (w.place) {
      case 'home': return ['At home', [
        { label: 'Eat', note: 'Plus 2 energy', off: s.ate ? 'Eaten today' : '', run: () => void this.useThing('fridge') },
        { label: 'Savings jar', note: 'Put coins away', run: () => void this.useThing('jar') },
        ...(s.pet ? [{ label: `Feed ${s.pet.name}`, off: s.pet.fedDay === s.day ? 'Full' : '', note: 'Dinner time', run: () => void this.petCare('feed') }, { label: `Play with ${s.pet.name}`, off: s.pet.playedDay === s.day ? 'Worn out' : '', note: '1 energy', run: () => void this.petCare('play') }] : []),
        go('Go to work', 'office', G.isWeekend(s) ? 'Closed at the weekend' : `Earn ${G.shiftPay(s)} coins`), { label: 'Sleep', note: 'Start the next day', run: () => void this.sleep() }]];
      case 'cafe': return ['At the café', [{ label: 'Buy a coffee', note: `${C.COFFEE} coins, plus 1 energy`, off: s.coffeeToday ? 'One a day' : '', run: () => void this.useThing('coffee') }]];
      case 'office': return ['At the office', [{ label: 'Start your shift', note: `${G.shiftPay(s)} coins, ${C.SHIFT_ENERGY} energy`, off: work.ok ? '' : work.text, run: () => void this.useThing('work') }, { label: `Career level ${s.career.level}`, note: `${s.career.xp} of ${s.career.level * 100} to a promotion`, off: `${s.career.xp} of ${s.career.level * 100} to a promotion`, run: () => {} }]];
      case 'shop': return ['At the shop', [{ label: 'Browse furniture', note: 'From 30 coins', run: () => this.shopDialog() }, { label: 'Adopt a pet', note: `${C.ADOPT_PET} coins`, off: s.pet ? `You have ${s.pet.name}` : '', run: () => this.petDialog() }]];
      case 'hall': return ['At the party hall', [{ label: 'Join the party', note: `${C.PARTY} coins`, off: !G.isWeekend(s) ? 'Saturday and Sunday' : s.partied ? 'You are in' : '', run: () => { if (this.result(G.joinParty(s))) void this.dance(); } }, ...(s.partied && G.isWeekend(s) ? [{ label: 'Dance', note: 'Just for fun', run: () => void this.dance() }] : [])]];
      case 'family': return ['At the family house', G.living(s).filter((f) => !G.kids(s).includes(f)).map((f) => ({ label: `See ${f.name}`, note: relationLabel(f.relation), run: () => this.openMenu(f.id) })).concat(G.living(s).length ? [] : [{ label: 'Nobody lives here yet', note: '', run: () => {} }])];
      case 'park': return ['In the park', [...(s.pet ? [{ label: `Play with ${s.pet.name}`, off: s.pet.playedDay === s.day ? 'Worn out' : '', note: '1 energy', run: () => void this.petCare('play') }] : []), go('Go home', 'home', 'Back to your house')]];
      default: return ['Out on the street', [go('Go home', 'home', 'Eat, save, sleep'), go('Go to work', 'office', work.ok ? `Earn ${G.shiftPay(s)} coins` : work.text), go(G.isWeekend(s) ? 'Go to the party' : 'Go to the café', G.isWeekend(s) ? 'hall' : 'cafe', G.isWeekend(s) ? 'Everyone is there' : 'See who is around'), go('Go to the park', 'park', 'Meet people')]];
    }
  }

  // ---- Using things ----
  private async doing(f: () => Promise<void>) { if (this.busy) return; this.busy = true; this.closeMenu(); this.draw(); try { await f(); } finally { this.busy = false; this.draw(); } }
  private async useThing(act: string) {
    const w = this.world, s = this.s;
    if (act === 'bed') return this.sleep(); if (act === 'shop') return this.shopDialog();
    await this.doing(async () => {
      const hit = w.thing(act); if (!hit) return; if (!(await w.walk(hit.spot))) return;
      if (act === 'fridge') { if (s.ate) return void this.result(G.eat(s)); await w.solo('cook', 2.4, 'spoon'); this.result(G.eat(s)); }
      if (act === 'jar') this.jarDialog();
      if (act === 'coffee') { const r = G.buyCoffee(s); if (this.result(r)) await w.solo('drink', 4, 'cup'); }
      if (act === 'work') { const c = G.canWork(s); if (!c.ok) return void this.result(c); w.sit('office', 0, -1.86, Math.PI); w.player.act('type'); await new Promise<void>((r) => shift((a) => { this.result(G.finishShift(s, a)); r(); }, r)); w.player.act(null); w.player.place(w.town.building('office').spots.desk); }
    });
  }
  private async petCare(what: 'feed' | 'play') { await this.doing(async () => { const w = this.world; if (!w.pet) return; if (!(await w.walk(w.town.nav.nearest({ x: w.pet.pos.x + 0.6, z: w.pet.pos.z + 0.3 })))) return; w.player.look(w.pet.pos); const r = G.petCare(this.s, what); if (r.ok) { w.pet.cheer(); await w.solo('crouch', 2.6); } this.result(r); }); }
  private async dance() { await this.doing(async () => { const w = this.world, p = w.town.building('hall').world(0.4, 2.2); if (await w.walk(p)) await w.solo('dance', 6); }); }

  // ---- People ----
  openMenu(id: string, page = 'top') {
    if (this.busy) return; if (id !== 'pet' && !this.world.actors.get(id)) return;
    this.menu = { id, page }; if (id !== 'pet') { this.world.hold(id); const a = this.world.actors.get(id)!; const far = Math.hypot(a.pos.x - this.world.player.pos.x, a.pos.z - this.world.player.pos.z) > 9 || this.world.hidden(id); this.world.peek(far ? a.pos : null); } this.ring();
  }
  closeMenu() { if (!this.menu) return; this.menu = null; $('ring').hidden = true; this.world.hold(null); this.world.peek(null); }
  private ring() {
    const { id, page } = this.menu!, s = this.s, el = $('ring'), items: { label: string; note?: string; run: () => void; off?: boolean; kind?: string }[] = []; const to = (p: string) => () => { this.menu!.page = p; this.ring(); };
    let title = '', sub = '', more = '', meter = -1; const n = G.neighbour(s, id), f = s.family.find((x) => x.id === id);
    if (id === 'pet' && s.pet) { title = s.pet.name; sub = `Your ${s.pet.kind}`; meter = s.pet.love; items.push({ label: 'Feed', run: () => void this.petCare('feed'), off: s.pet.fedDay === s.day }, { label: 'Play', note: '1 energy', run: () => void this.petCare('play'), off: s.pet.playedDay === s.day }); }
    else if (n) {
      const b = s.bonds[id], step = G.nextStep(s, id), acts = G.available(s, id).filter((i) => !i.romantic || G.attracted(s, n)); title = `${n.name}, ${Math.floor(n.age)}`; sub = `${STAGE_LABEL[b.stage]}. ${n.job}, ${this.world.whereabouts(id)}`; more = n.bio; meter = b.points;
      const act = (i: (typeof INTERACTIONS)[number]) => ({ label: i.label, note: [i.energy ? `${i.energy} energy` : 'Free', i.cost ? `${i.cost} coins` : ''].filter(Boolean).join(', '), run: () => void this.interact(id, i.id), off: s.energy < i.energy || s.wallet < i.cost, kind: i.romantic ? 'warm' : '' });
      if (page === 'top' && b.stage === 'stranger') { items.push(...acts.map(act)); if (step) more = `${step.needs[0]} to become friends.`; }
      else if (page === 'top') {
        items.push({ label: 'Friendly', run: to('stranger') }, { label: 'Spend time', run: to('friend') }); if (reached(b.stage, 'dating')) items.push({ label: 'Romantic', run: to('dating'), kind: 'warm' });
        items.push({ label: 'Chat', run: () => this.openChat(id) }); if (step) items.push({ label: step.label, note: step.ready ? 'Ready' : 'Not yet', run: () => step.ready ? void this.advance(id) : (this.toast(`Still needed: ${step.needs.join(', ')}.`)), kind: 'warm' });
        if (reached(b.stage, 'partner')) items.push({ label: 'Shared jar', run: () => { this.closeMenu(); this.jarDialog(true); } }); if (reached(b.stage, 'dating')) items.push({ label: 'Step back', run: () => this.stepBack(id) }); if (step && !step.ready) more = `${step.label}: ${step.needs.join(', ')}.`;
      } else { items.push(...acts.filter((i) => (page === 'dating' ? reached(i.stage, 'dating') : i.stage === page)).map(act), { label: 'Back', run: to('top') }); }
    } else if (f) { title = `${f.name}, ${Math.floor(f.age)}`; sub = relationLabel(f.relation); meter = f.care; const [lo, hi] = yearsLeft(f.age); more = f.age > 55 ? `Between ${lo < 1 ? 'a few months' : `${lo.toFixed(1)} years`} and ${hi.toFixed(1)} real years left together.` : 'Care fades slowly. Visit often.'; items.push(...G.familyActions(f).map((a) => ({ label: a.label, note: `${a.energy} energy`, run: () => void this.familyAct(id, a.id), off: s.energy < a.energy }))); }
    const r = 142; el.hidden = false;
    el.replaceChildren(h('div', { class: 'hub' }, h('strong', {}, title), h('small', {}, sub), meter >= 0 && h('i', { class: 'meter', style: `--v:${meter}%`, role: 'img', 'aria-label': `Closeness ${Math.round(meter)} of 100` }), more && h('p', {}, more), button(icon('close'), () => this.closeMenu(), { class: 'round', 'aria-label': 'Close' })),
      ...items.map((i, k) => { const a = -Math.PI / 2 + (k / items.length) * Math.PI * 2; return button([i.label, i.note && h('small', {}, i.note)], i.run, { class: `choice ${i.kind ?? ''}`, disabled: i.off, style: `--x:${Math.round(Math.cos(a) * r * 1.22)}px;--y:${Math.round(Math.sin(a) * r)}px` }); }));
    this.follow(); (el.querySelector('.choice:not(:disabled)') as HTMLElement | null)?.focus({ preventScroll: true });
  }
  private async interact(id: string, action: string) {
    await this.doing(async () => {
      const w = this.world, i = INTERACTIONS.find((x) => x.id === action)!; if (!(await w.approach(id, i.id === 'wave' ? 2.2 : 1.1))) return;
      const o = G.interact(this.s, id, action); if (!o.ok) { this.toast(o.text, true); return; }
      this.changed(); if (!o.accepted) { this.bubble(id, o.text); await w.refuse(id); return; }
      const anim: Anim | 'gift' = action === 'gift' ? 'gift' : i.anim; const done = w.pair(id, anim); await w.wait(0.7); this.bubble(id, o.text); if (o.gain) this.bubble(id, `Closeness +${o.gain}`, 'gain'); await done;
      if (o.friend) this.toast(`You and ${G.neighbour(this.s, id)?.name} are friends now. You can chat any time.`);
    });
    if (G.neighbour(this.s, id)) this.openMenu(id, INTERACTIONS.find((x) => x.id === action)!.romantic ? 'dating' : 'top');
  }
  private async familyAct(id: string, action: string) {
    const f = this.s.family.find((x) => x.id === id)!;
    await this.doing(async () => {
      const w = this.world; if (!(await w.approach(id))) return; const r = G.familyAct(this.s, id, action); this.changed(); if (!r.ok) { this.toast(r.text, true); return; }
      const anim = ({ talk: 'talk', hug: 'hug', advice: 'talk', help: 'cook', play: 'dance', study: 'talk', care: 'talk' } as Record<string, Anim>)[action]; if (f.age < 1.5) { this.bubble(id, r.text); await w.solo('cook', 3); w.actors.get(id)!.busy = false; return; }
      const done = w.pair(id, anim); await w.wait(0.7); this.bubble(id, r.text); await done;
    });
  }
  private async advance(id: string) {
    await this.doing(async () => { const w = this.world; if (!(await w.approach(id))) return; const r = G.advance(this.s, id); this.changed(); if (!r.ok) { this.toast(r.text, true); return; } const st = this.s.bonds[id].stage, done = w.pair(id, st === 'dating' ? 'hands' : 'hug'); await w.wait(0.6); this.bubble(id, r.text); await done; const n = G.neighbour(this.s, id)!.name; this.toast(st === 'dating' ? `You and ${n} are dating.` : st === 'partner' ? `You and ${n} are partners. Save ${C.HOME_DEPOSIT} coins together to move in.` : `${n} lives with you now. Rent and baby costs are split.`); await w.sync(this.s); });
  }
  private stepBack(id: string) { const n = G.neighbour(this.s, id)!; this.closeMenu(); dialog(`Step back from ${n.name}?`, (close) => [h('p', {}, 'You go back to being friends. It costs nothing, and half of any shared savings comes back to you.'), h('footer', {}, button('Stay together', close, { class: 'plain' }), button('Step back', () => { close(); this.result(G.stepBack(this.s, id)); void this.world.sync(this.s); }, { class: 'main' }))]); }

  // ---- Chat ----
  private openChat(id: string) {
    const n = G.neighbour(this.s, id)!; this.closeMenu(); this.talking = id; const log = (this.chats[id] ??= [{ me: false, text: `Hey ${this.s.player.name}! What is up?` }]), box = $('chat');
    const list = h('div', { class: 'log', role: 'log' }), input = h('input', { type: 'text', id: 'chat-text', maxlength: 200, autocomplete: 'off', placeholder: 'Write a message', 'aria-label': `Message to ${n.name}` });
    const show = () => { list.replaceChildren(...log.map((m) => h('p', { class: m.me ? 'me' : 'them' }, m.text))); list.scrollTop = 1e6; };
    const send = (e: Event) => { e.preventDefault(); const r = chat(this.s, id, input.value); if (!r) return; input.value = ''; log.push({ me: true, text: r.sent }); show(); this.keep(); setTimeout(() => { log.push({ me: false, text: r.reply }); if (this.talking === id) show(); }, 700 + Math.random() * 700); };
    box.replaceChildren(h('header', {}, h('img', { src: this.face(id), alt: '', width: 40, height: 40 }), h('h2', {}, n.name), button(icon('close'), () => this.closeChat(), { class: 'round', 'aria-label': 'Close chat' })), list, h('form', { on: { submit: send } }, input, h('button', { class: 'main' }, 'Send'))); box.hidden = false; show(); input.focus();
  }
  private closeChat() { this.talking = null; $('chat').hidden = true; }

  // ---- Dialogs ----
  private jarDialog(shared = false) {
    this.closeMenu(); const s = this.s; dialog(shared ? 'Shared jar' : 'Savings jar', () => {
      const box = h('div', {}); const show = (): void => { const n = shared ? s.sharedJar : s.jar; box.replaceChildren(h('div', { class: 'jar' }, h('i', { style: `--v:${Math.min(100, (n / (shared ? C.HOME_DEPOSIT : 500)) * 100)}%` }), h('div', {}, h('p', { class: 'big' }, coins(n)), h('p', { class: 'hint' }, shared ? `The deposit for a home together is ${C.HOME_DEPOSIT} coins. Your partner adds ${C.PARTNER_SAVES} every Sunday.` : 'Savings pay for a broken boiler or a short week. They pass on to your family too.'))), h('p', {}, 'In your wallet: ', coins(s.wallet)), h('div', { class: 'segments' }, [10, 25, 50, 100].map((a) => button(`Add ${a}`, () => { this.result(G.save(s, a, shared)); show(); }, { class: 'segment', disabled: s.wallet < a })), !shared && button('Take out 25', () => { this.result(G.save(s, -25)); show(); }, { class: 'segment', disabled: s.jar < 25 }))); }; show(); return [box];
    });
  }
  private shopDialog() { this.closeMenu(); const s = this.s; dialog('Furniture', () => { const box = h('div', { class: 'goods' }); const show = (): void => box.replaceChildren(...G.FURNITURE.map((f) => h('div', {}, h('strong', {}, f.label), s.furniture.includes(f.id) ? h('small', {}, 'At home') : button(['Buy ', coins(f.cost)], () => { this.result(G.buyFurniture(s, f.id)); void this.world.sync(s); show(); }, { class: 'segment', disabled: s.wallet < f.cost })))); show(); return [h('p', { class: 'hint' }, 'Everything you buy appears in your home.'), box]; }); }
  private petDialog() {
    let kind: 'dog' | 'cat' = 'dog', coat = 0, name = ''; const names = { dog: ['Golden', 'Charcoal', 'Cream'], cat: ['Ginger', 'Black', 'Silver'] };
    dialog('Adopt a pet', (close) => { const box = h('div', { class: 'fields' }); const show = (): void => box.replaceChildren(h('fieldset', {}, h('legend', {}, 'Who is coming home?'), h('div', { class: 'segments' }, (['dog', 'cat'] as const).map((k) => button(k === 'dog' ? 'Dog' : 'Cat', () => { kind = k; show(); }, { class: 'segment', 'aria-pressed': String(k === kind) })))), h('fieldset', {}, h('legend', {}, 'Coat'), h('div', { class: 'swatches' }, COATS[kind].map((c, i) => button('', () => { coat = i; show(); }, { class: 'swatch', style: `--c:${c}`, 'aria-label': names[kind][i], 'aria-pressed': String(i === coat) }))))); show();
      const field = h('input', { type: 'text', id: 'pet-name', maxlength: 16, autocomplete: 'off', on: { input: (e) => { name = (e.target as HTMLInputElement).value; } } }), problem = h('p', { class: 'problem', role: 'alert' });
      return [box, h('div', { class: 'field' }, h('label', { for: 'pet-name' }, 'Name'), field), h('p', { class: 'hint' }, `Adoption costs ${C.ADOPT_PET} coins, and food is ${C.PET_PER_WEEK} a week.`), problem, h('footer', {}, button('Adopt', () => { if (!name.trim() || !isClean(name)) { problem.textContent = name.trim() ? 'Choose a different name.' : 'Give your pet a name.'; return; } if (this.result(G.adoptPet(this.s, kind, name.trim(), coat))) { close(); void this.world.sync(this.s); } }, { class: 'main' }))]; });
  }
  private planBaby() { dialog('Welcome a baby?', (close) => [h('p', {}, `It takes a week to get ready. A child costs ${C.BABY_PER_WEEK} coins a week, split if you live with a partner, and grows up in about two real years.`), h('footer', {}, button('Not yet', close, { class: 'plain' }), button('Yes, get ready', () => { close(); this.result(G.planBaby(this.s)); void this.world.sync(this.s); }, { class: 'main' }))]); }
  private ask(title: string, body: (done: () => void) => (Node | string)[]) { return new Promise<void>((r) => { dialog(title, (close) => body(close), { must: true, onClose: r }); }); }

  // ---- Nights ----
  private async sleep() {
    await this.doing(async () => {
      const w = this.world, bed = w.thing('bed')!; if (!(await w.walk(bed.spot))) return;
      w.sit('home', 4.6, -2.75, 0); w.player.act('sleep'); await w.wait(1.3); await this.night(() => G.sleep(this.s)); w.player.act(null); w.player.place(bed.spot, 0.3);
    });
  }
  private async skip(days: number) { await this.doing(async () => { await this.night(() => G.skip(this.s, days)); }); }
  private async night(run: () => Night[]) {
    const cover = $('cover'), w = this.world; cover.hidden = false; cover.classList.add('night'); $('cover-text').textContent = 'Good night'; ($('cover-bar') as HTMLElement).style.width = '0'; await new Promise((r) => setTimeout(r, 600));
    const events = run(); this.keep(); await w.sync(this.s); w.morning(); $('cover-text').textContent = `${G.DAY_NAMES[G.weekday(this.s)]}, day ${this.s.day + 1}`; this.draw(); await new Promise((r) => setTimeout(r, 700)); cover.hidden = true; cover.classList.remove('night');
    const farewells = events.filter((e) => e.kind === 'farewell'), notes = events.filter((e) => e.kind === 'note'); notes.slice(-4).forEach((e) => this.toast(e.text));
    if (farewells.length) await this.ask(farewells.length > 1 ? 'Farewells' : this.s.gentle ? `Farewell, ${farewells[0].who}` : `In memory of ${farewells[0].who}`, (done) => [...farewells.slice(-8).map((e) => h('p', {}, e.text)), h('p', { class: 'hint' }, 'The memory is kept in your story.'), h('footer', {}, button('Continue', done, { class: 'main' }))]);
    for (const e of events) {
      if (e.kind === 'week') { const k = e.week; await this.ask('Your week', (done) => [h('dl', { class: 'week' }, ([['Earned', k.earned], ['Rent, food and bills', -k.bills], ['Fun and gifts', -k.fun], ['Put into savings', k.saved]] as [string, number][]).flatMap(([a, n]) => [h('dt', {}, a), h('dd', {}, coins(n))])), h('p', {}, e.wallet < 0 ? `You owe ${Math.round(-e.wallet)} coins. A shift or two will sort it out.` : k.saved > 0 ? 'You paid yourself first this week. Well done.' : 'Nothing went into the jar this week. Even 10 coins is a start.'), h('footer', {}, button('Start the new week', done, { class: 'main' }))]); }
      if (e.kind === 'baby') await this.babyDialog();
      if (e.kind === 'player-end') await this.heirDialog(e.text);
    }
    this.changed(); await w.sync(this.s); this.mail();
  }
  private async babyDialog() {
    let gender: Gender = 'woman', name = ''; await this.ask('Your baby is here', (done) => { const pick = h('div', { class: 'segments' }), problem = h('p', { class: 'problem', role: 'alert' }), show = (): void => pick.replaceChildren(...([['woman', 'Girl'], ['man', 'Boy'], ['nonbinary', 'Child']] as [Gender, string][]).map(([g, t]) => button(t, () => { gender = g; show(); }, { class: 'segment', 'aria-pressed': String(g === gender) }))); show(); return [pick, h('div', { class: 'field' }, h('label', { for: 'baby-name' }, 'Name'), h('input', { type: 'text', id: 'baby-name', maxlength: 16, autocomplete: 'off', on: { input: (e) => { name = (e.target as HTMLInputElement).value; } } })), problem, h('footer', {}, button('Welcome home', () => { if (!name.trim() || !isClean(name)) { problem.textContent = name.trim() ? 'Choose a different name.' : 'Choose a name.'; return; } G.welcomeBaby(this.s, name.trim(), gender); done(); }, { class: 'main' }))]; });
    await this.world.sync(this.s); this.toast(`${name.trim()} is asleep in the crib. The Family tab shows how they grow.`);
  }
  private async heirDialog(text: string) {
    const list = G.heirs(this.s); await this.ask('A full life', (done) => [h('p', {}, text), h('p', {}, list.length ? 'Who will carry the story on? The home, the savings and the pet pass to them.' : 'Nobody in the family is old enough, so a distant relative inherits the home and the savings.'), h('div', { class: 'heirs' }, (list.length ? list : [null]).map((p) => button([p && h('img', { src: this.face(p.id), alt: '', width: 72, height: 72 }), h('strong', {}, p ? p.name : 'Meet the relative'), p && h('small', {}, `${relationLabel(p.relation)}, ${Math.floor(p.age)}`)], () => { G.continueAs(this.s, p?.id ?? null); done(); }, { class: 'person' })))]);
    this.world.player.act(null); await this.world.sync(this.s); this.world.player.place(this.world.town.building('home').spots.mid, 0.4); this.toast(`You are now ${this.s.player.name}.`);
  }
  settings() {
    this.closeMenu(); dialog('Settings', (close) => [
      h('section', {}, h('h3', {}, 'Test the ageing'), h('p', { class: 'hint' }, 'These jump ahead in time so that you can see people grow up and grow old. Shifts are worked for you.'), h('div', { class: 'segments' }, ([['1 month', 30], ['6 months', 182], ['1 year', 365]] as const).map(([t, d]) => button(`Skip ${t}`, () => { close(); void this.skip(d); }, { class: 'segment' })), button('Add 500 coins', () => { this.s.wallet += 500; this.changed(); }, { class: 'segment' }), button('Refill energy', () => { this.s.energy = C.ENERGY_PER_DAY; this.changed(); }, { class: 'segment' })), h('p', { class: 'hint' }, `In a year you will be ${Math.floor(ageAfter(this.s.player.age, 365))}.`)),
      h('section', {}, h('h3', {}, 'Picture quality'), h('div', { class: 'segments' }, button('Smooth', () => { this.world.setFast(true); this.toast('Lighter picture, faster movement.'); }, { class: 'segment' }), button('Detailed', () => { this.world.setFast(false); this.toast('Sharper picture and shadows.'); }, { class: 'segment' }))),
      h('section', {}, h('h3', {}, 'Your save'), h('p', { class: 'hint' }, 'The game is saved in this browser only. Copy the save code to move it somewhere else.'), h('div', { class: 'segments' }, button('Save code', () => { close(); this.codeDialog((s) => void this.enter(s)); }, { class: 'segment' }), button('Start again', () => { close(); this.restart(); }, { class: 'segment' })))]);
  }
  private restart() { dialog('Start again?', (close) => [h('p', {}, `This erases ${this.s.player.name}'s story from this browser. Copy the save code first if you want to keep it.`), h('footer', {}, button('Keep playing', close, { class: 'plain' }), button('Erase and start again', () => { close(); try { localStorage.removeItem(KEY); } catch { /* nothing saved */ } this.world.clear(); this.faces.clear(); this.chats = {}; void this.create(); }, { class: 'main' }))]); }
  private codeDialog(use: (s: GameState) => void) {
    dialog('Save code', (close) => { const text = h('textarea', { id: 'save-code', rows: 6, spellcheck: 'false', 'aria-label': 'Save code' }), said = h('p', { class: 'hint', role: 'status' }); if (this.s) text.value = btoa(unescape(encodeURIComponent(JSON.stringify(this.s))));
      return [h('p', { class: 'hint' }, this.s ? 'Copy this to keep it, or paste another code and load it.' : 'Paste a save code to carry on from it.'), text, said, h('footer', {}, !!this.s && button('Copy', () => { text.select(); navigator.clipboard?.writeText(text.value).then(() => { said.textContent = 'Copied.'; }, () => { said.textContent = 'Press Ctrl or Command and C to copy.'; }); }, { class: 'plain' }) || '', button('Load this code', () => { let s: GameState | null = null; try { s = G.load(decodeURIComponent(escape(atob(text.value.trim())))); } catch { /* not a code */ } if (!s) { said.textContent = 'That is not a complete save code.'; return; } close(); this.faces.clear(); this.world.clear(); use(s); }, { class: 'main' }))]; });
  }
}
