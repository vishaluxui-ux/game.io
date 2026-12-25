import * as THREE from 'three';

// All art is drawn in code at start-up: no image files, nothing borrowed from other games.
let seed = 11;
const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
const between = (a: number, b: number) => a + rnd() * (b - a);

function canvas(w: number, h = w): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  return [c, c.getContext('2d', { willReadFrequently: true })!];
}
function texture(c: HTMLCanvasElement, color: boolean): THREE.Texture {
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8;
  if (color) t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
const grey = (v: number) => { const n = Math.round(Math.max(0, Math.min(1, v)) * 255); return `rgb(${n},${n},${n})`; };
function speckle(g: CanvasRenderingContext2D, w: number, h: number, amount: number) {
  const d = g.getImageData(0, 0, w, h);
  for (let i = 0; i < d.data.length; i += 4) { const n = (rnd() - 0.5) * amount; d.data[i] += n; d.data[i + 1] += n; d.data[i + 2] += n; }
  g.putImageData(d, 0, 0);
}

export interface Surface { map: THREE.Texture; bump: THREE.Texture; size: number; bumpScale: number; rough: number }
type Paint = (g: CanvasRenderingContext2D, b: CanvasRenderingContext2D, n: number) => void;
function surface(size: number, bumpScale: number, rough: number, paint: Paint, n = 512): Surface {
  const [c, g] = canvas(n), [bc, b] = canvas(n);
  paint(g, b, n);
  return { map: texture(c, true), bump: texture(bc, false), size, bumpScale, rough };
}

/** Boards with grain. Vertical for siding, horizontal for floors. */
const boards = (count: number, vertical: boolean, vary: number): Paint => (g, b, n) => {
  const w = n / count;
  for (let i = 0; i < count; i++) {
    const v = 0.86 + between(-vary, vary);
    const rect = (x: number, y: number, ww: number, h: number, c: CanvasRenderingContext2D, s: string) => {
      c.fillStyle = s; if (vertical) c.fillRect(x, y, ww, h); else c.fillRect(y, x, h, ww);
    };
    rect(i * w, 0, w, n, g, grey(v)); rect(i * w, 0, w, n, b, grey(0.7));
    for (let k = 0; k < 26; k++) rect(i * w + between(2, w - 3), between(-60, n), between(0.6, 1.8), between(40, 260), g, `rgba(${rnd() < 0.6 ? '40,25,15' : '255,245,230'},${between(0.04, 0.13)})`);
    rect(i * w, 0, 3, n, g, 'rgba(20,12,8,.55)'); rect(i * w, 0, 4, n, b, grey(0.05));
    rect(i * w + 3, 0, 2, n, g, 'rgba(255,255,255,.2)');
    if (!vertical) { const x = between(0, n); rect(i * w, x, w, 3, g, 'rgba(20,12,8,.5)'); rect(i * w, x, w, 3, b, grey(0.1)); }
  }
};
const shingles: Paint = (g, b, n) => {
  const rows = 8, h = n / rows;
  g.fillStyle = '#777'; g.fillRect(0, 0, n, n); b.fillStyle = '#000'; b.fillRect(0, 0, n, n);
  for (let r = 0; r < rows; r++) {
    const cols = 6, w = n / cols, off = (r % 2) * w * 0.5;
    for (let c = -1; c <= cols; c++) {
      const x = c * w + off, y = r * h, v = between(0.72, 0.98);
      const wide = w - 3;
      for (const xx of [x]) {
        g.fillStyle = grey(v); g.fillRect(xx, y, wide, h);
        const sh = g.createLinearGradient(0, y, 0, y + h);
        sh.addColorStop(0, 'rgba(0,0,0,.42)'); sh.addColorStop(0.28, 'rgba(0,0,0,.04)'); sh.addColorStop(0.9, 'rgba(255,255,255,.12)'); sh.addColorStop(1, 'rgba(0,0,0,.4)');
        g.fillStyle = sh; g.fillRect(xx, y, wide, h);
        const bh = b.createLinearGradient(0, y, 0, y + h); bh.addColorStop(0, grey(0.15)); bh.addColorStop(1, grey(1));
        b.fillStyle = bh; b.fillRect(xx, y, wide, h);
      }
    }
  }
  speckle(g, n, n, 14);
};
/** Irregular stones from the two nearest cell centres. */
const stones = (cells: number, gap: number, tones: [number, number, number][]): Paint => (g, b, n) => {
  const pts: { x: number; y: number; c: [number, number, number]; v: number }[] = [];
  for (let i = 0; i < cells; i++) for (let j = 0; j < cells; j++) pts.push({ x: (i + between(0.15, 0.85)) / cells, y: (j + between(0.15, 0.85)) / cells, c: tones[Math.floor(rnd() * tones.length)], v: between(0.85, 1.1) });
  const d = g.createImageData(n, n), e = b.createImageData(n, n);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    let a = 9, a2 = 9, best = pts[0];
    const cx = Math.floor((x / n) * cells), cy = Math.floor((y / n) * cells);
    for (let i = -2; i <= 2; i++) for (let j = -2; j <= 2; j++) {
      const p = pts[((cx + i + cells) % cells) * cells + ((cy + j + cells) % cells)];
      let dx = Math.abs(p.x - x / n), dy = Math.abs(p.y - y / n);
      if (dx > 0.5) dx = 1 - dx; if (dy > 0.5) dy = 1 - dy;
      const q = Math.hypot(dx, dy * 1.35);
      if (q < a) { a2 = a; a = q; best = p; } else if (q < a2) a2 = q;
    }
    const edge = Math.min(1, (a2 - a) * cells / gap), k = (y * n + x) * 4, noise = (rnd() - 0.5) * 16;
    const shade = best.v * (0.55 + 0.45 * edge);
    for (let q = 0; q < 3; q++) { d.data[k + q] = edge < 0.25 ? 92 + noise : best.c[q] * shade + noise; e.data[k + q] = Math.sqrt(edge) * 255; }
    d.data[k + 3] = e.data[k + 3] = 255;
  }
  g.putImageData(d, 0, 0); b.putImageData(e, 0, 0);
};
const herringbone: Paint = (g, b, n) => {
  g.fillStyle = '#5d4a43'; g.fillRect(0, 0, n, n); b.fillStyle = '#222'; b.fillRect(0, 0, n, n);
  const u = n / 8, tones = ['#a4705f', '#96614f', '#b07e6b', '#8d5c50', '#a87764'];
  const brick = (x: number, y: number, w: number, h: number) => {
    for (const ox of [-n, 0, n]) for (const oy of [-n, 0, n]) {
      g.fillRect(x + ox + 2, y + oy + 2, w - 4, h - 4); b.fillRect(x + ox + 3, y + oy + 3, w - 6, h - 6);
    }
  };
  for (let i = -8; i < 16; i++) for (let j = 0; j < 4; j++) {
    const x = (i + j * 4) * u, y = i * u;
    g.fillStyle = tones[(((i * 3 + j) % 5) + 5) % 5]; b.fillStyle = '#ddd'; if (i >= 0 && i < 8) brick(((x % n) + n) % n, y, u * 2, u);
    g.fillStyle = tones[(((i * 7 + j * 2) % 5) + 5) % 5]; if (i >= 0 && i < 8) brick((((x + u * 2) % n) + n) % n, y - u + u, u, u * 2);
  }
  speckle(g, n, n, 20);
};
const paving: Paint = (g, b, n) => {
  g.fillStyle = '#c9b9a6'; g.fillRect(0, 0, n, n); b.fillStyle = '#bbb'; b.fillRect(0, 0, n, n);
  for (let i = 0; i < 2; i++) for (let j = 0; j < 2; j++) { g.fillStyle = `rgba(${rnd() < 0.5 ? '90,70,55' : '255,250,240'},${between(0.03, 0.12)})`; g.fillRect(i * n / 2, j * n / 2, n / 2, n / 2); }
  for (let k = 0; k < 60; k++) { g.fillStyle = `rgba(80,65,50,${between(0.02, 0.07)})`; g.beginPath(); g.ellipse(between(0, n), between(0, n), between(8, 50), between(6, 30), rnd() * 3, 0, 7); g.fill(); }
  for (const c of [g, b]) { c.fillStyle = c === g ? 'rgba(70,55,45,.6)' : '#111'; for (const p of [0, n / 2]) { c.fillRect(p, 0, 4, n); c.fillRect(0, p, n, 4); } }
  speckle(g, n, n, 18);
};
const grass: Paint = (g, b, n) => {
  g.fillStyle = '#66803f'; g.fillRect(0, 0, n, n); b.fillStyle = '#777'; b.fillRect(0, 0, n, n);
  const greens = ['#53702f', '#728c46', '#839850', '#4b672d', '#61803a', '#8f9c58'];
  for (let k = 0; k < 9000; k++) {
    const x = between(0, n), y = between(0, n), l = between(5, 13), a = between(-0.7, 0.7) - 1.57;
    g.strokeStyle = greens[Math.floor(rnd() * 6)]; g.globalAlpha = 0.55; g.lineWidth = between(0.8, 2);
    g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l); g.stroke();
  }
  g.globalAlpha = 1;
};
const plain = (amount: number): Paint => (g, b, n) => {
  g.fillStyle = '#eee'; g.fillRect(0, 0, n, n); b.fillStyle = '#888'; b.fillRect(0, 0, n, n); speckle(g, n, n, amount); speckle(b, n, n, 40);
};
const tiles: Paint = (g, b, n) => {
  for (let i = 0; i < 8; i++) for (let j = 0; j < 8; j++) { g.fillStyle = (i + j) % 2 ? '#f0ebe2' : '#c3cfd2'; g.fillRect(i * n / 8, j * n / 8, n / 8, n / 8); }
  b.fillStyle = '#ccc'; b.fillRect(0, 0, n, n); for (let i = 0; i < 8; i++) { b.fillStyle = '#222'; b.fillRect(i * n / 8, 0, 3, n); b.fillRect(0, i * n / 8, n, 3); }
};
const water: Paint = (g, b, n) => {
  g.fillStyle = '#5f9fb0'; g.fillRect(0, 0, n, n); b.fillStyle = '#777'; b.fillRect(0, 0, n, n);
  for (let k = 0; k < 260; k++) { const x = between(0, n), y = between(0, n), w = between(20, 90); for (const [c, s] of [[g, 'rgba(210,240,240,.12)'], [b, 'rgba(255,255,255,.3)']] as const) { c.fillStyle = s; c.beginPath(); c.ellipse(x, y, w, between(2, 6), 0, 0, 7); c.fill(); } }
};

export function makeSurfaces() {
  return {
    siding: surface(2.4, 2.2, 0.82, boards(8, true, 0.05)),
    floor: surface(2, 0.8, 0.6, boards(9, false, 0.09)),
    wood: surface(1.4, 0.7, 0.62, boards(3, true, 0.04)),
    shingle: surface(2.6, 5, 0.85, shingles),
    stone: surface(1.9, 4, 0.92, stones(6, 0.32, [[166, 140, 112], [142, 120, 100], [184, 160, 132], [128, 112, 100], [172, 134, 98]])),
    cobble: surface(2.4, 3, 0.95, stones(8, 0.4, [[186, 168, 142], [168, 150, 128], [200, 184, 158]])),
    rock: surface(3, 4, 0.95, stones(4, 0.5, [[158, 148, 132], [140, 132, 120]])),
    road: surface(2.6, 2, 0.9, herringbone),
    paving: surface(3.2, 1.6, 0.92, paving),
    grass: surface(5, 1, 1, grass),
    plaster: surface(2, 0.15, 0.9, plain(8)),
    fabric: surface(0.6, 0.6, 0.95, plain(26)),
    tiles: surface(2.4, 0.5, 0.35, tiles),
    water: surface(5, 1.4, 0.12, water),
  };
}
export type SurfaceKey = keyof ReturnType<typeof makeSurfaces>;

// ---- Leaf and flower cards, drawn once and cut out by their alpha ----
function card(w: number, h: number, paint: (g: CanvasRenderingContext2D, w: number, h: number) => void): THREE.Texture {
  const [c, g] = canvas(w, h); paint(g, w, h);
  // Spread colour under transparent pixels so that distant leaves do not get dark edges.
  const d = g.getImageData(0, 0, w, h); let r = 0, gr = 0, b = 0, n = 0;
  for (let i = 0; i < d.data.length; i += 4) if (d.data[i + 3] > 128) { r += d.data[i]; gr += d.data[i + 1]; b += d.data[i + 2]; n++; }
  for (let i = 0; i < d.data.length; i += 4) if (d.data[i + 3] < 8) { d.data[i] = r / n; d.data[i + 1] = gr / n; d.data[i + 2] = b / n; d.data[i + 3] = 1; }
  g.putImageData(d, 0, 0);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return t;
}
function leaf(g: CanvasRenderingContext2D, x: number, y: number, a: number, l: number, w: number, color: string) {
  g.save(); g.translate(x, y); g.rotate(a); g.fillStyle = color; g.beginPath(); g.moveTo(0, 0);
  g.quadraticCurveTo(l * 0.45, -w, l, 0); g.quadraticCurveTo(l * 0.45, w, 0, 0); g.fill();
  g.strokeStyle = 'rgba(255,255,220,.25)'; g.lineWidth = 1; g.beginPath(); g.moveTo(l * 0.1, 0); g.lineTo(l * 0.9, 0); g.stroke(); g.restore();
}
export function makeCards() {
  const leaves = (tones: string[]) => card(256, 256, (g, w) => {
    for (let k = 0; k < 130; k++) { const r = Math.sqrt(rnd()) * w * 0.38, a = rnd() * 7; leaf(g, w / 2 + Math.cos(a) * r, w / 2 + Math.sin(a) * r, a + between(-0.9, 0.9), between(18, 34), between(6, 11), tones[Math.floor(rnd() * tones.length)]); }
  });
  const spire = (tones: string[]) => card(128, 256, (g, w, h) => {
    for (let s = 0; s < 3; s++) {
      const x = w * (0.25 + s * 0.25), tall = h * between(0.72, 0.96);
      g.strokeStyle = '#5a7f3a'; g.lineWidth = 4; g.beginPath(); g.moveTo(x, h); g.lineTo(x + between(-8, 8), h - tall); g.stroke();
      for (let k = 0; k < 6; k++) leaf(g, x, h - k * 14, -1.57 + between(-1.1, 1.1), between(26, 48), 6, '#5f8a3e');
      for (let y = h - tall; y < h * 0.62; y += 7) { const ww = 5 + (y - (h - tall)) * 0.09; for (const q of [-1, 0, 1]) { g.fillStyle = tones[Math.floor(rnd() * tones.length)]; g.beginPath(); g.ellipse(x + q * ww + between(-2, 2), y, 5.5, 5, 0, 0, 7); g.fill(); } }
    }
  });
  const blossom = (tones: string[]) => card(256, 256, (g, w) => {
    for (let k = 0; k < 110; k++) { const r = Math.sqrt(rnd()) * w * 0.4, a = rnd() * 7; leaf(g, w / 2 + Math.cos(a) * r, w / 2 + Math.sin(a) * r, a, between(16, 30), 8, ['#3f6d2f', '#55843a', '#2f5a28'][k % 3]); }
    for (let k = 0; k < 16; k++) {
      const r = Math.sqrt(rnd()) * w * 0.36, a = rnd() * 7, x = w / 2 + Math.cos(a) * r, y = w / 2 + Math.sin(a) * r, s = between(9, 14);
      g.fillStyle = tones[k % tones.length]; for (let q = 0; q < 5; q++) { g.beginPath(); g.ellipse(x + Math.cos(q * 1.257) * s * 0.6, y + Math.sin(q * 1.257) * s * 0.6, s * 0.6, s * 0.5, q * 1.257, 0, 7); g.fill(); }
      g.fillStyle = '#f2c94c'; g.beginPath(); g.arc(x, y, s * 0.3, 0, 7); g.fill();
    }
  });
  return {
    oak: leaves(['#4a6b30', '#587a38', '#678842', '#3c5a2a', '#7a964e']),
    maple: leaves(['#7a8236', '#908f40', '#67753a', '#a39a50']),
    hedge: leaves(['#3d6b2c', '#4c7d34', '#2f5a26']),
    pine: card(256, 256, (g, w) => {
      for (let k = 0; k < 420; k++) { const x = between(0, 1), y = w * 0.5 + between(-1, 1) * w * 0.4 * (1 - x); g.strokeStyle = ['#2f5c36', '#3d6f3f', '#274f30', '#4d7f49'][k % 4]; g.lineWidth = 3; g.beginPath(); g.moveTo(x * w * 0.9, w * 0.5 + (y - w * 0.5) * 0.7); g.lineTo(x * w * 0.9 + 24, y); g.stroke(); }
    }),
    lupinBlue: spire(['#5a5fc4', '#7a7be0', '#8f7fd8']),
    lupinPink: spire(['#e07a8f', '#f09aa0', '#e8a27a']),
    lavender: spire(['#8a62c0', '#a583d6']),
    rose: blossom(['#d8382f', '#e8574a']),
    daisy: blossom(['#ffffff', '#f7efd8']),
    tuft: card(128, 128, (g, w) => { for (let k = 0; k < 46; k++) { const x = between(w * 0.25, w * 0.75); g.strokeStyle = ['#5f7f3c', '#768f48', '#4d6d33'][k % 3]; g.lineWidth = 3; g.beginPath(); g.moveTo(x, w); g.quadraticCurveTo(x, w * 0.5, x + (x - w / 2) * 1.2 + between(-10, 10), between(8, 60)); g.stroke(); } }),
  };
}
export type CardKey = keyof ReturnType<typeof makeCards>;
