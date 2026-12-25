type Child = Node | string | number | null | undefined | false;
type Props = Record<string, unknown> & { on?: Record<string, (e: Event) => void> };
/** Small element builder. Text always goes in as text, never as markup. */
export function h<K extends keyof HTMLElementTagNameMap>(tag: K, props: Props = {}, ...kids: (Child | Child[])[]): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (k === 'on') for (const [n, f] of Object.entries(v as object)) e.addEventListener(n, f as EventListener);
    else if (v === false || v === undefined || v === null) continue;
    else if (k === 'class') e.className = String(v);
    else if (k === 'style') e.style.cssText = String(v);
    else if (k === 'value') (e as HTMLInputElement).value = String(v);
    else if (k === 'checked' || k === 'disabled' || k === 'selected') (e as unknown as Record<string, unknown>)[k] = Boolean(v);
    else e.setAttribute(k, v === true ? '' : String(v));
  }
  e.append(...kids.flat().filter((c): c is Node | string | number => c !== null && c !== undefined && c !== false).map((c) => (c instanceof Node ? c : String(c))));
  return e;
}
export const button = (label: Child | Child[], click: () => void, props: Props = {}) => h('button', { type: 'button', ...props, on: { click } }, label);
export const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;

const PATHS: Record<string, string> = {
  here: 'M12 21s7-6.2 7-11.5A7 7 0 0 0 5 9.5C5 14.8 12 21 12 21Zm0-8.6a2.7 2.7 0 1 0 0-5.4 2.7 2.7 0 0 0 0 5.4Z',
  people: 'M9 11.5A3.75 3.75 0 1 0 9 4a3.75 3.75 0 0 0 0 7.5ZM2 20c0-3.6 3.1-6 7-6s7 2.4 7 6H2Zm14.5-9a3 3 0 1 0-1.6-5.5 5.6 5.6 0 0 1 0 5 3 3 0 0 0 1.6.5Zm1.4 9H22c0-3-2.2-5.2-5.3-5.6A7.7 7.7 0 0 1 17.9 20Z',
  places: 'M3 11.2 12 4l9 7.2-1.3 1.5L18.5 12v8h-4.8v-5.2h-3.4V20H5.5v-8l-1.2.7L3 11.2Z',
  family: 'M12 20.5S3.5 15.6 3.5 9.6A4.6 4.6 0 0 1 12 7.1a4.6 4.6 0 0 1 8.5 2.5c0 6-8.5 10.9-8.5 10.9Z',
  story: 'M5 4h6.2c.5 0 .8.3.8.8 0-.5.3-.8.8-.8H19a1 1 0 0 1 1 1v13.5h-6.3c-.9 0-1.7.6-1.7 1.5 0-.9-.8-1.5-1.7-1.5H4V5a1 1 0 0 1 1-1Zm1.8 4v1.6h3.6V8H6.800Zm0 3.6v1.600h3.600v-1.600H6.800Zm6.800-3.600v1.600h3.600V8h-3.600Zm0 3.600v1.600h3.600v-1.600h-3.600Z',
  sleep: 'M20 14.500A8.500 8.500 0 0 1 9.500 4 8.500 8.500 0 1 0 20 14.500Z',
  gear: 'M10.300 3h3.400l.500 2.500 1.700 1 2.400-.900 1.700 3-1.900 1.600v2l1.900 1.600-1.700 3-2.400-.900-1.700 1-.500 2.500h-3.400l-.500-2.500-1.700-1-2.400.900-1.700-3L5.900 13v-2L4 9.400l1.700-3 2.400.900 1.700-1L10.300 3ZM12 14.800a2.800 2.800 0 1 0 0-5.600 2.800 2.800 0 0 0 0 5.600Z',
  close: 'm6.400 5 5.600 5.600L17.600 5 19 6.400 13.400 12l5.600 5.600-1.400 1.400-5.600-5.600L6.400 19 5 17.600l5.600-5.600L5 6.400 6.400 5Z',
  back: 'M14.500 5.500 8 12l6.500 6.500 1.500-1.400L10.900 12 16 6.900l-1.500-1.400Z',
};
export function icon(name: string) {
  const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'), p = document.createElementNS('http://www.w3.org/2000/svg', 'path');
  s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('aria-hidden', 'true'); s.setAttribute('class', 'icon'); p.setAttribute('d', PATHS[name]); p.setAttribute('fill', 'currentColor'); p.setAttribute('fill-rule', 'evenodd'); s.append(p); return s;
}

/** A dialog that keeps focus inside and gives it back when closed. */
export function dialog(title: string, body: (close: () => void) => (Node | string)[], opts: { wide?: boolean; must?: boolean; onClose?: () => void } = {}) {
  const from = document.activeElement as HTMLElement | null, d = h('dialog', { class: opts.wide ? 'card wide' : 'card', 'aria-label': title });
  let open = true; const close = () => { if (!open) return; open = false; d.close(); d.remove(); opts.onClose?.(); from?.focus?.(); };
  d.append(h('header', {}, h('h2', {}, title), !opts.must && button(icon('close'), close, { class: 'round', 'aria-label': 'Close' })), ...body(close));
  d.addEventListener('cancel', (e) => { e.preventDefault(); if (!opts.must) close(); });
  document.body.append(d); d.showModal(); return { close, el: d };
}
export const coins = (n: number) => h('span', { class: 'coins' }, h('i', { class: 'coin', 'aria-hidden': 'true' }), `${Math.round(n)}`, h('span', { class: 'sr' }, ' coins'));
