import { button, dialog, h } from './dom';

const STREETS = [['Maple Lane', '#4f7d4a'], ['Harbour Road', '#2f6690'], ['Mill Street', '#c4532f'], ['Orchard Way', '#8a5a94']] as const;
const NAMES = ['A. Bose', 'J. Kim', 'M. Rossi', 'S. Okafor', 'L. Novak', 'P. Silva', 'D. Hughes', 'N. Haddad', 'E. Berg', 'T. Mori', 'R. Costa', 'K. Mensah'];
const COUNT = 24, SECONDS = 150;
/** Sort the post: read each letter and send it to the right bin. Fragile parcels always go to the counter. */
export function shift(finish: (accuracy: number) => void, leave: () => void) {
  let n = 0, right = 0, left = SECONDS, bin = 0, over = false, streak = 0;
  const letter = h('div', { class: 'letter' }), status = h('p', { class: 'shift-status' }), said = h('p', { class: 'hint', role: 'status' }), bins = h('div', { class: 'bins' });
  const deal = () => {
    const street = Math.floor(Math.random() * 4), fragile = n > 5 && Math.random() < 0.22, number = 1 + Math.floor(Math.random() * 98); bin = fragile ? 4 : street;
    // From the middle of the shift, some stamps have the wrong colour, so reading matters.
    const colour = n > 11 && Math.random() < 0.45 ? STREETS[(street + 1 + Math.floor(Math.random() * 3)) % 4][1] : STREETS[street][1];
    letter.replaceChildren(h('i', { class: 'stamp', style: `--c:${colour}` }), h('p', {}, NAMES[Math.floor(Math.random() * NAMES.length)], h('br'), h('strong', {}, `${number} ${STREETS[street][0]}`)), fragile ? h('b', { class: 'fragile' }, 'Fragile') : ''); letter.classList.remove('in'); void letter.offsetWidth; letter.classList.add('in');
  };
  const show = () => { status.textContent = `Letter ${Math.min(n + 1, COUNT)} of ${COUNT}. ${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')} left.`; };
  const end = (done: boolean) => { if (over) return; over = true; clearInterval(tick); removeEventListener('keydown', key); box.close(); if (done) finish(right / COUNT); else leave(); };
  const put = (i: number) => {
    if (over) return; const ok = i === bin; if (ok) { right++; streak++; } else streak = 0;
    said.textContent = ok ? (streak > 4 ? `${streak} in a row!` : 'Right.') : `That one was for ${bin === 4 ? 'the counter' : STREETS[bin][0]}.`; const b = bins.children[i]; b.classList.remove('yes', 'no'); void (b as HTMLElement).offsetWidth; b.classList.add(ok ? 'yes' : 'no');
    n++; if (n >= COUNT) return end(true); deal(); show();
  };
  [...STREETS.map(([s, c]) => [s, c]), ['Counter (fragile)', '#33383f']].forEach(([s, c], i) => bins.append(button([h('kbd', {}, i + 1), s], () => put(i), { class: 'bin', style: `--c:${c}` })));
  const key = (e: KeyboardEvent) => { const i = Number(e.key) - 1; if (i >= 0 && i < 5) { e.preventDefault(); put(i); } };
  const box = dialog('Sort the post', () => [h('p', { class: 'hint' }, 'Read the address and choose its bin. Fragile post always goes to the counter. Good sorting brings a promotion closer.'), status, letter, bins, said, h('footer', {}, button('Leave without pay', () => end(false), { class: 'plain' }))], { must: true, wide: true });
  const tick = setInterval(() => { if (document.hidden) return; left--; show(); if (left <= 0) end(true); }, 1000);
  addEventListener('keydown', key); deal(); show(); (bins.children[0] as HTMLElement).focus();
}
