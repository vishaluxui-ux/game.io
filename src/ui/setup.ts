import { CLOTH_COLORS, CLOTH_COLOR_NAMES, HAIR_COLORS, HAIR_COLOR_NAMES, MAX_FAMILY, TONES } from '../sim/config';
import { ageProblem, RELATIONS, typicalAge } from '../sim/family';
import { isClean } from '../sim/filter';
import type { NewGame } from '../sim/game';
import type { Gender, HairStyle, Interest, Relation, Top } from '../sim/types';
import { COUNTRIES } from './countries';
import { button, h } from './dom';

type Draft = Omit<NewGame, 'seed'> & { hasFamily: boolean };
export const firstDraft = (): Draft => ({ name: '', gender: 'woman', age: 20, looks: { tone: 5, hair: 'long', hairColor: 1, top: 'dress', topColor: 3, legColor: 6 }, country: '', interest: 'everyone', gentle: false, family: [], hasFamily: false });
const STEPS = ['You', 'Your life', 'Family'];

/** Three short steps: how you look, how you live, and an optional family. */
export function setup(root: HTMLElement, draft: Draft, preview: (d: Draft) => void, done: (n: NewGame) => void, load: () => void) {
  let step = 0, tried = false;
  const segments = <T extends string>(label: string, list: [T, string][], now: T, set: (v: T) => void) => h('fieldset', {}, h('legend', {}, label), h('div', { class: 'segments' }, list.map(([v, t]) => button(t, () => { set(v); draw(); }, { 'aria-pressed': String(v === now), class: 'segment' }))));
  const swatches = (label: string, colors: string[], names: string[], now: number, set: (i: number) => void) => h('fieldset', {}, h('legend', {}, label), h('div', { class: 'swatches' }, colors.map((c, i) => button('', () => { set(i); draw(); }, { class: 'swatch', style: `--c:${c}`, 'aria-pressed': String(i === now), 'aria-label': names[i], title: names[i] }))));
  const nameProblem = (n: string) => !n.trim() ? 'Enter a name.' : !isClean(n) ? 'Choose a different name.' : '';
  const problems = () => {
    if (step === 0) return [nameProblem(draft.name), draft.age < 18 || draft.age > 79 || !Number.isFinite(draft.age) ? 'Your character must be 18 to 79.' : ''].filter(Boolean);
    if (step === 1) return draft.country ? [] : ['Choose your country.'];
    return draft.hasFamily ? draft.family.flatMap((f) => [nameProblem(f.name) && `${RELATIONS.find((r) => r.id === f.relation)!.label}: ${nameProblem(f.name)}`, ageProblem(f.relation, f.age, draft.age)]).filter((x): x is string => !!x) : [];
  };
  const field = (id: string, label: string, control: HTMLElement) => { control.id = id; return h('div', { class: 'field' }, h('label', { for: id }, label), control); };
  const problemBox = h('p', { class: 'problem', role: 'alert' });
  const check = () => { problemBox.textContent = tried ? problems().join(' ') : ''; };

  const you = () => [
    h('div', { class: 'pair' },
      field('name', 'Name', h('input', { type: 'text', maxlength: 16, value: draft.name, autocomplete: 'off', on: { input: (e) => { draft.name = (e.target as HTMLInputElement).value; check(); } } })),
      field('age', 'Age', h('input', { type: 'number', min: 18, max: 79, value: draft.age, on: { change: (e) => { draft.age = Math.floor(Number((e.target as HTMLInputElement).value)); check(); preview(draft); } } }))),
    segments<Gender>('Gender', [['woman', 'Woman'], ['man', 'Man'], ['nonbinary', 'Non-binary']], draft.gender, (v) => { draft.gender = v; if (v === 'man' && draft.looks.top === 'dress') draft.looks.top = 'tee'; }),
    swatches('Skin tone', TONES, TONES.map((_, i) => `Skin tone ${i + 1} of 10`), draft.looks.tone - 1, (i) => { draft.looks.tone = i + 1; }),
    segments<HairStyle>('Hair', [['crop', 'Crop'], ['bob', 'Bob'], ['long', 'Long'], ['bun', 'Bun'], ['curls', 'Curls'], ['bald', 'None']], draft.looks.hair, (v) => { draft.looks.hair = v; }),
    draft.looks.hair !== 'bald' && swatches('Hair colour', HAIR_COLORS, HAIR_COLOR_NAMES, draft.looks.hairColor, (i) => { draft.looks.hairColor = i; }),
    segments<Top>('Clothes', [['tee', 'T-shirt'], ['shirt', 'Shirt'], ['dress', 'Dress']], draft.looks.top, (v) => { draft.looks.top = v; }),
    swatches(draft.looks.top === 'dress' ? 'Dress colour' : 'Top colour', CLOTH_COLORS, CLOTH_COLOR_NAMES, draft.looks.topColor, (i) => { draft.looks.topColor = i; }),
    draft.looks.top !== 'dress' && swatches('Trouser colour', CLOTH_COLORS, CLOTH_COLOR_NAMES, draft.looks.legColor, (i) => { draft.looks.legColor = i; }),
  ];
  const life = () => [
    field('country', 'Your country', h('select', { on: { change: (e) => { draft.country = (e.target as HTMLSelectElement).value; check(); } } }, h('option', { value: '' }, 'Choose a country'), COUNTRIES.map((c) => h('option', { value: c.id, selected: c.id === draft.country }, c.name)))),
    segments<Interest>('Who would you like to date?', [['women', 'Women'], ['men', 'Men'], ['everyone', 'Everyone'], ['friends', 'Only friends']], draft.interest, (v) => { draft.interest = v; }),
    segments<'no' | 'yes'>('When someone reaches the end of their life', [['no', 'They pass away'], ['yes', 'They retire to the countryside']], draft.gentle ? 'yes' : 'no', (v) => { draft.gentle = v === 'yes'; }),
    h('p', { class: 'hint' }, 'You start with 200 coins and an empty savings jar. Rent is 200 a week and a shift pays 100.'),
  ];
  const add = () => { const relation = (['mother', 'father', 'sister', 'brother', 'grandmother', 'grandfather', 'aunt', 'uncle'] as Relation[])[draft.family.length] ?? 'cousin'; const rule = RELATIONS.find((r) => r.id === relation)!; draft.family.push({ name: '', relation, gender: rule.gender, age: typicalAge(relation, draft.age), tone: draft.looks.tone }); };
  const family = () => [
    segments<'no' | 'yes'>('Do you want to start with a family?', [['no', 'No, just me'], ['yes', 'Yes']], draft.hasFamily ? 'yes' : 'no', (v) => { draft.hasFamily = v === 'yes'; if (draft.hasFamily && !draft.family.length) { add(); add(); } }),
    draft.hasFamily && h('fieldset', {}, h('legend', {}, `How many members? ${draft.family.length}`), h('div', { class: 'segments' }, button('Remove one', () => { draft.family.pop(); draw(); }, { class: 'segment', disabled: draft.family.length <= 1 }), button('Add one', () => { add(); draw(); }, { class: 'segment', disabled: draft.family.length >= MAX_FAMILY }))),
    draft.hasFamily && h('ol', { class: 'members' }, draft.family.map((f, i) => h('li', {},
      field(`rel${i}`, 'Relationship', h('select', { on: { change: (e) => { f.relation = (e.target as HTMLSelectElement).value as Relation; f.gender = RELATIONS.find((r) => r.id === f.relation)!.gender; f.age = typicalAge(f.relation, draft.age); draw(`rel${i}`); } } }, RELATIONS.map((r) => h('option', { value: r.id, selected: r.id === f.relation }, r.label)))),
      field(`fname${i}`, 'Name', h('input', { type: 'text', maxlength: 16, value: f.name, autocomplete: 'off', on: { input: (e) => { f.name = (e.target as HTMLInputElement).value; check(); } } })),
      field(`fage${i}`, 'Age', h('input', { type: 'number', min: 0, max: 79, value: f.age, on: { input: (e) => { f.age = Math.floor(Number((e.target as HTMLInputElement).value)); check(); } } })),
      field(`ftone${i}`, 'Skin tone', h('input', { type: 'range', min: 1, max: 10, value: f.tone, style: `--c:${TONES[f.tone - 1]}`, on: { input: (e) => { const t = e.target as HTMLInputElement; f.tone = Number(t.value); t.style.setProperty('--c', TONES[f.tone - 1]); } } }))))),
    draft.hasFamily && h('p', { class: 'hint' }, 'They live in the house next door. They grow older with you, so visit them often.'),
  ];
  const next = () => {
    tried = true; if (problems().length) { check(); return; } tried = false;
    if (step < 2) { step++; draw(); root.scrollTop = 0; (root.querySelector('h1') as HTMLElement).focus(); return; }
    const { hasFamily, ...n } = draft; done({ ...n, name: n.name.trim(), family: hasFamily ? n.family.map((f) => ({ ...f, name: f.name.trim() })) : [], seed: Math.floor(Math.random() * 2 ** 31) });
  };
  function draw(focus?: string) {
    const keep = focus ?? (document.activeElement?.id || ''), label = document.activeElement?.getAttribute('aria-label') ?? document.activeElement?.textContent, scroll = root.scrollTop;
    root.replaceChildren(
      h('nav', { 'aria-label': 'Setup steps' }, STEPS.map((s, i) => button(s, () => { if (i < step) { step = i; tried = false; draw(); } }, { class: 'step', 'aria-current': i === step ? 'step' : false, disabled: i > step }))),
      h('h1', { tabindex: -1 }, ['Who will you be?', 'How will you live?', 'Who is with you?'][step]),
      h('div', { class: 'fields' }, [you, life, family][step]().filter((x) => x !== false)), problemBox,
      h('footer', {}, step > 0 && button('Back', () => { step--; tried = false; draw(); }, { class: 'plain' }), step === 0 && button('Use a save code', load, { class: 'plain' }), button(step < 2 ? 'Next' : 'Move in', next, { class: 'main' })));
    check(); preview(draft); root.scrollTop = scroll;
    if (keep) document.getElementById(keep)?.focus(); else if (label) [...root.querySelectorAll('button')].find((b) => (b.getAttribute('aria-label') ?? b.textContent) === label)?.focus();
  }
  draw();
}
