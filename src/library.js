// Import zdjecia rozlozonej koperty: dopasowanie 8 punktow -> maska -> kontury w ukladzie (u,v) paneli.
import { isoLoops, loadImage } from './trace.js';
import { refine, canon, plan } from './fit.js';
import { geom } from './format.js';
import { KEYS, SIDE, detectOutline, template } from './outline.js';

export const SIZE = { W: 178, H: 102, G: 3.5, dol: 55 };

const GM = geom(SIZE), SZER = GM.s, TPL = template(SIZE, GM);
const NAMES = { srodek: 'środek', gora: 'górna', dol: 'dolna', lewa: 'lewa', prawa: 'prawa' };
const COLORS = { srodek: '#ff4fa3', gora: '#19c3ff', dol: '#ffb01a', lewa: '#3fd47a', prawa: '#a779ff' };

// obrys domyslny: szablon wpisany w zdjecie
export function defaultShape(w, h) {
  const top = SZER, bot = SIZE.H / 2 + SIZE.G + SIZE.dol, k = Math.min(w / (2 * SZER), h / (top + bot)) * 0.94;
  const p = ([x, y]) => [w / 2 + x * k, h / 2 + ((top - bot) / 2 - y) * k];
  return { srodek: TPL.srodek.map(p), gora: TPL.gora.map(p), dol: TPL.dol.map(p), prawa: TPL.lewa.map(p), lewa: TPL.prawa.map(p) };
}
// starszy zapis: 4 rogi + 4 czubki
const upgrade = (h) => (h && h.TL ? { srodek: [h.TL, h.TR, h.BR, h.BL], gora: [h.TL, h.TR, h.T], dol: [h.BL, h.BR, h.B], prawa: [h.TR, h.BR, h.R], lewa: [h.TL, h.BL, h.L] } : h);

function boxBlur(a, w, h, r) {
  const t = new Float32Array(a.length), o = new Float32Array(a.length), cl = (i, n) => (i < 0 ? 0 : i >= n ? n - 1 : i);
  for (let y = 0; y < h; y++) { let s = 0; for (let x = -r; x <= r; x++) s += a[y * w + cl(x, w)]; for (let x = 0; x < w; x++) { t[y * w + x] = s / (2 * r + 1); s += a[y * w + cl(x + r + 1, w)] - a[y * w + cl(x - r, w)]; } }
  for (let x = 0; x < w; x++) { let s = 0; for (let y = -r; y <= r; y++) s += t[cl(y, h) * w + x]; for (let y = 0; y < h; y++) { o[y * w + x] = s / (2 * r + 1); s += t[cl(y + r + 1, h) * w + x] - t[cl(y - r, h) * w + x]; } }
  return o;
}

export function prepare(data) {
  const { width: w, height: h, data: px } = data, gray = new Float32Array(w * h);
  for (let i = 0; i < w * h; i++) gray[i] = px[i * 4 + 3] < 128 ? 255 : 0.299 * px[i * 4] + 0.587 * px[i * 4 + 1] + 0.114 * px[i * 4 + 2];
  return { w, h, px, gray, soft: boxBlur(gray, w, h, Math.max(6, Math.round(Math.max(w, h) / 22))) };
}

// prog Otsu i to, ktora strona (ciemna czy jasna) jest w mniejszosci = wzor
export function autoOptions(img) {
  const hist = new Array(256).fill(0), n = img.gray.length;
  for (const v of img.gray) hist[v | 0]++;
  let sum = 0;
  for (let i = 0; i < 256; i++) sum += i * hist[i];
  let w = 0, s = 0, best = -1, thr = 128, below = 0;
  for (let i = 0; i < 256; i++) {
    w += hist[i]; s += i * hist[i];
    if (!w || w === n) continue;
    const v = w * (n - w) * (s / w - (sum - s) / (n - w)) ** 2;
    if (v > best) { best = v; thr = i + 1; below = w; }
  }
  return { mode: below < n / 2 ? 'ciemny' : 'jasny', thr, tol: 70, flat: false, lace: null, acc: null, thicken: 0, frame: 'prosta' };
}

// pole wartosci: >0 tam, gdzie jest wzor danej barwy (1 = koronka, 2 = akcent)
export function field(img, o, klass = 1) {
  const { w, h, px, gray, soft } = img, out = new Float32Array(w * h);
  const dist = (i, c) => Math.hypot(px[i * 4] - c[0], px[i * 4 + 1] - c[1], px[i * 4 + 2] - c[2]);
  for (let i = 0; i < w * h; i++) {
    let v;
    if (px[i * 4 + 3] < 128) v = -60;
    else if (o.mode === 'kolor') {
      const a = o.lace ? dist(i, o.lace) : 999, b = o.acc ? dist(i, o.acc) : 999;
      v = klass === 1 ? Math.min(o.tol - a, b - a) : Math.min(o.tol - b, a - b);
    } else {
      const g = o.flat ? gray[i] - soft[i] + 165 * (o.mode === 'ciemny') + 90 * (o.mode === 'jasny') : gray[i];
      v = klass === 2 ? -60 : o.mode === 'ciemny' ? o.thr - g : g - o.thr;
    }
    out[i] = Math.max(-90, Math.min(90, v || -0.01));
  }
  return out;
}
export function detect(img, o) {
  const a = field(img, o, 1), b = o.mode === 'kolor' && o.acc ? field(img, o, 2) : null, out = new Uint8Array(a.length);
  for (let i = 0; i < a.length; i++) out[i] = a[i] > 0 ? 1 : b && b[i] > 0 ? 2 : 0;
  return out;
}

const PX = 6; // probek na milimetr
const sampler = (f, w, h) => ([x, y]) => {
  const xi = Math.floor(x), yi = Math.floor(y), fx = x - xi, fy = y - yi;
  const at = (i, j) => (i < 0 || j < 0 || i >= w || j >= h ? -60 : f[j * w + i]);
  return at(xi, yi) * (1 - fx) * (1 - fy) + at(xi + 1, yi) * fx * (1 - fy) + at(xi, yi + 1) * (1 - fx) * fy + at(xi + 1, yi + 1) * fx * fy;
};
// linie ramki rownolegle do krawedzi: na jakiej glebokosci (mm) i jak grube
function bandsOf(polys, to, get) {
  const all = [];
  for (const [side, poly] of Object.entries(polys)) {
    const c = poly.reduce((a, q) => [a[0] + q[0] / poly.length, a[1] + q[1] / poly.length], [0, 0]), edges = [];
    for (let i = 0; i < poly.length; i++) {
      const a = poly[i], b = poly[(i + 1) % poly.length], L = Math.hypot(b[0] - a[0], b[1] - a[1]);
      if (L < 18) continue;
      const t = [(b[0] - a[0]) / L, (b[1] - a[1]) / L];
      let n = [t[1], -t[0]];
      if (n[0] * (c[0] - a[0]) + n[1] * (c[1] - a[1]) < 0) n = [-n[0], -n[1]];
      const cov = [];
      for (let q = 0; q < 90; q++) { let s = 0; for (let k = 0; k < 60; k++) { const u = L * (0.16 + 0.68 * k / 59), v = 0.05 + q * 0.1; if (get(to[side]([a[0] + t[0] * u + n[0] * v, a[1] + t[1] * u + n[1] * v])) > 0) s++; } cov.push(s / 60); }
      edges.push(cov);
    }
    if (!edges.length) continue;
    const med = edges[0].map((_, q) => { const v = edges.map((e) => e[q]).sort((a, b) => a - b); return v[v.length >> 1]; }), run = [];
    for (let q = 0, from = -1; q <= 90; q++) { const on = q < 90 && med[q] > 0.6; if (on && from < 0) from = q; if (!on && from >= 0) { if (q - from >= 2) run.push([from * 0.1, q * 0.1]); from = -1; } }
    // wzor moze przypadkiem wygladac jak linia: licza sie tylko linie blisko krawedzi
    const ok = []; for (const r of run) if (r[0] < (ok.length ? ok[ok.length - 1][1] + 4 : 1) && r[1] - r[0] < 4 && ok.length < 3) ok.push(r);
    all.push(ok);
  }
  const n = all.map((a) => a.length).sort((a, b) => a - b)[all.length >> 1] || 0, same = all.filter((a) => a.length === n);
  return Array.from({ length: n }, (_, i) => [0, 1].map((k) => +(same.reduce((s, a) => s + a[i][k], 0) / same.length).toFixed(2)));
}

export function toArt(img, shape, o) {
  const pl = plan(shape), two = o.acc && o.mode === 'kolor', W = SIZE.W, H = W / pl.nat.ratio;
  const f1 = sampler(field(img, o, 1), img.w, img.h), f2 = two ? sampler(field(img, o, 2), img.w, img.h) : null;
  const any = two ? (p) => Math.max(f1(p), f2(p)) : f1;
  const art = { v: 2, nat: pl.nat, panels: {}, acc: two ? {} : null, poly: pl.poly, bands: [], frame: o.frame || 'prosta', thicken: o.thicken };
  const mm = {}, to = {};
  for (const k of Object.keys(pl.poly)) {
    // skala probkowania w mm: taka jak na kopercie szerokosci 178
    const sx = k === 'srodek' || k === 'gora' || k === 'dol' ? W / 2 : H / 2, sy = k === 'srodek' ? H / 2 : pl.nat[k] * 2 * sx;
    mm[k] = pl.poly[k].map(([u, v]) => [u * sx, v * sy]);
    to[k] = ([x, y]) => pl.to[k]([x / sx, y / sy]);
    const xs = mm[k].map((p) => p[0]), ys = mm[k].map((p) => p[1]), x0 = Math.min(...xs) - 1, y1 = Math.max(...ys) + 1, nx = Math.ceil((Math.max(...xs) + 1 - x0) * PX), ny = Math.ceil((y1 - Math.min(...ys) + 1) * PX);
    const trace = (get) => {
      const f = new Float32Array(nx * ny).fill(-60);
      for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) f[j * nx + i] = get(to[k]([x0 + i / PX, y1 - j / PX])) || -0.01;
      return isoLoops(f, nx, ny, 0.08 * PX, 0.5 * PX * PX, 0.2 * PX * PX).map((l) => l.map(([i, j]) => [+((x0 + i / PX) / sx).toFixed(5), +((y1 - j / PX) / sy).toFixed(5)]));
    };
    const name = Object.keys(SIDE).find((n) => SIDE[n] === k);
    art.panels[name] = trace(f1);
    if (two) art.acc[name] = trace(f2);
  }
  art.bands = bandsOf(mm, to, any);
  return { art };
}

const hex = (c) => '#' + c.map((v) => Math.round(v).toString(16).padStart(2, '0')).join('');
function meanColor(img, map, shape, klass) {
  const s = [0, 0, 0], xs = shape.srodek.map((p) => p[0]), ys = shape.srodek.map((p) => p[1]);
  const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
  let n = 0;
  for (let i = 0; i < 80; i++) for (let j = 0; j < 80; j++) {
    const x = (x0 + (i + 0.5) / 80 * (x1 - x0)) | 0, y = (y0 + (j + 0.5) / 80 * (y1 - y0)) | 0, k = y * img.w + x;
    if (x < 0 || y < 0 || x >= img.w || y >= img.h || map[k] !== klass) continue;
    for (let c = 0; c < 3; c++) s[c] += img.px[k * 4 + c];
    n++;
  }
  return n ? hex(s.map((v) => v / n)) : null;
}

// zdjecie -> plotno z marginesem w kolorze tla, zeby punkty przy krawedzi dalo sie chwycic
function toPage(source, { turn = 0, flip = false, raw = false } = {}) {
  const k = raw ? 1 : Math.min(1, 1800 / Math.max(source.width, source.height)), w = Math.round(source.width * k), ht = Math.round(source.height * k);
  const pad = raw ? 0 : Math.round(Math.max(w, ht) * 0.035), n = document.createElement('canvas');
  n.width = (turn ? ht : w) + 2 * pad; n.height = (turn ? w : ht) + 2 * pad;
  const c = n.getContext('2d', { willReadFrequently: true }), edge = document.createElement('canvas').getContext('2d');
  edge.drawImage(source, 0, 0, 1, 1, 0, 0, 1, 1);
  const [er, eg, eb, ea] = edge.getImageData(0, 0, 1, 1).data;
  c.fillStyle = ea > 128 ? `rgb(${er},${eg},${eb})` : '#fff'; c.fillRect(0, 0, n.width, n.height);
  c.translate(n.width / 2, n.height / 2);
  if (turn) c.rotate(Math.PI / 2);
  if (flip) c.scale(-1, 1);
  c.drawImage(source, -w / 2, -ht / 2, w, ht);
  return { cv: n, img: prepare(c.getImageData(0, 0, n.width, n.height)) };
}
const full = (img, o) => { const a = field(img, o, 1); if (o.mode === 'kolor' && o.acc) { const b = field(img, o, 2); for (let i = 0; i < a.length; i++) a[i] = Math.max(a[i], b[i]); } return a; };
function findShape(img, o) {
  const r = detectOutline(detect(img, o), img.w, img.h), base = defaultShape(img.w, img.h);
  if (!r) return { h: base, method: 'brak', missing: KEYS.slice(), bad: [] };
  const missing = KEYS.filter((n) => !r.shape[n]), { shape, bad } = refine(full(img, o), img.w, img.h, r.shape);
  for (const n of missing) shape[n] = base[n];
  return { h: shape, method: r.method, missing, bad };
}
// maska obrysu i udzial wzoru poza nim
function insideMask(img, h) {
  const mc = document.createElement('canvas');
  mc.width = img.w; mc.height = img.h;
  const x = mc.getContext('2d', { willReadFrequently: true });
  x.fillStyle = x.strokeStyle = '#fff'; x.lineWidth = Math.max(3, img.w / 250); x.lineJoin = 'round';
  for (const n of KEYS) { x.beginPath(); h[n].forEach((p, i) => (i ? x.lineTo(...p) : x.moveTo(...p))); x.closePath(); x.fill(); x.stroke(); }
  return x.getImageData(0, 0, img.w, img.h).data;
}
function result(name, cv, img, map, h, o) {
  const { art } = toArt(img, h, o);
  if (!Object.values(art.panels).some((l) => l.length)) return null;
  return {
    name, handles: h, opts: o, src: cv.toDataURL('image/jpeg', 0.9), art,
    colors: { lace: meanColor(img, map, h, 1), accent: art.acc ? meanColor(img, map, h, 2) : null, tulle: meanColor(img, map, h, 0) },
  };
}
// import bez okna: zwraca projekt i ocene, czy obrys jest pewny
export async function autoImport({ src, name, frame = 'prosta', opts, raw = false }) {
  const { cv, img } = toPage(await loadImage(src), { raw }), o = { ...autoOptions(img), ...opts, frame };
  const { h, method, missing, bad } = findShape(img, o), map = detect(img, o), ins = insideMask(img, h);
  let n = 0, out = 0;
  for (let i = 0; i < map.length; i++) if (map[i]) { n++; if (ins[i * 4 + 3] <= 100) out++; }
  const why = [], share = n / map.length;
  if (method === 'brak' || method === 'szacunek') why.push('obrys niepewny');
  if (missing.length && method !== 'brak') why.push('brak klapki: ' + missing.map((k) => NAMES[k]).join(', '));
  if (bad.length) why.push('niepewna krawędź: ' + bad.map((k) => NAMES[k]).join(', '));
  if (n && out / n > 0.015) why.push(`${(100 * out / n).toFixed(1)}% wzoru poza obrysem`);
  if (share < 0.02 || share > 0.5) why.push('wzór za blady albo za ciemny');
  const r = result(name, cv, img, map, h, o);
  return r ? { ...r, sure: !why.length, why: why.join(', ') } : null;
}

// ---------- okno dopasowania ----------
export async function openImport({ src, handles, opts, name }, el) {
  let cv = document.createElement('canvas'), img, h = upgrade(handles), o = opts, map, drag = null, pick = null, layer, found = '';
  const setImage = async (source, turn = 0, flip = false) => { ({ cv, img } = toPage(source, { turn, flip, raw: source === cv || !!handles })); };
  await setImage(await loadImage(src));
  o = o ? { ...o, frame: typeof o.frame === 'string' ? o.frame : 'prosta' } : autoOptions(img);
  const auto = () => {
    const r = findShape(img, o);
    h = r.h;
    found = r.bad.length ? `Sprawdź krawędzie: ${r.bad.map((n) => NAMES[n]).join(', ')}.` : r.method === 'brak' ? 'Nie rozpoznałem obrysu, ustaw punkty ręcznie.' : r.missing.length ? `Nie znalazłem klapki: ${r.missing.map((n) => NAMES[n]).join(', ')}. Popraw jej punkty.` : r.method === 'szacunek' ? 'Obrys oszacowany, sprawdź punkty.' : 'Obrys wykryty automatycznie. Możesz poprawić punkty.';
  };
  if (!h) auto();

  return new Promise((done) => {
    const view = el('canvas', { class: 'fit', 'aria-label': 'Zdjęcie z punktami dopasowania' });
    const tint = document.createElement('canvas');
    const status = el('p', { class: 'hint' });
    const redraw = () => {
      view.width = img.w; view.height = img.h;
      const c = view.getContext('2d'), unit = img.w / (view.clientWidth || img.w);
      c.drawImage(cv, 0, 0);
      c.drawImage(tint, 0, 0);
      c.lineJoin = 'round';
      const dot = (p, r, fill) => { c.beginPath(); c.arc(p[0], p[1], r * unit, 0, 7); c.fillStyle = fill; c.fill(); c.lineWidth = 1.5 * unit; c.strokeStyle = '#fff'; c.stroke(); };
      for (const n of KEYS) {
        c.beginPath();
        h[n].forEach((p, i) => (i ? c.lineTo(...p) : c.moveTo(...p)));
        c.closePath();
        c.lineWidth = 4 * unit; c.strokeStyle = '#000a'; c.stroke();
        c.lineWidth = 2 * unit; c.strokeStyle = COLORS[n]; c.stroke();
      }
      for (const n of KEYS) {
        if (n !== 'srodek') h[n].forEach((p, i) => { const q = h[n][(i + 1) % h[n].length]; if (Math.hypot(q[0] - p[0], q[1] - p[1]) > 46 * unit) dot([(p[0] + q[0]) / 2, (p[1] + q[1]) / 2], 4.5, '#0008'); });
        for (const p of h[n]) dot(p, 8, COLORS[n] + 'dd');
      }
      if (drag) {
        // lupa w przeciwleglym rogu
        const r = 58 * unit, [x, y] = h[drag.n][drag.i], cx = x < img.w / 2 ? img.w - r - 6 * unit : r + 6 * unit, cy = r + 6 * unit;
        c.save(); c.beginPath(); c.arc(cx, cy, r, 0, 7); c.clip();
        c.fillStyle = '#fff'; c.fillRect(cx - r, cy - r, 2 * r, 2 * r);
        c.drawImage(cv, x - r / 3, y - r / 3, r / 1.5, r / 1.5, cx - r, cy - r, 2 * r, 2 * r);
        c.strokeStyle = '#ff2d7a'; c.lineWidth = 1.5 * unit;
        c.beginPath(); c.moveTo(cx - r, cy); c.lineTo(cx + r, cy); c.moveTo(cx, cy - r); c.lineTo(cx, cy + r); c.stroke();
        c.restore();
      }
    };
    const recompute = () => {
      map = detect(img, o);
      tint.width = img.w; tint.height = img.h;
      paintTint();
      redraw();
    };
    // wzor poza obrysem (pomaranczowy) nie trafi do projektu
    const paintTint = () => {
      const inside = insideMask(img, h);
      const c = tint.getContext('2d'), d = c.createImageData(img.w, img.h);
      let n = 0, out = 0;
      for (let i = 0; i < map.length; i++) if (map[i]) {
        n++;
        const ok = inside[i * 4 + 3] > 100;
        if (!ok) out++;
        d.data.set(!ok ? [255, 140, 0, 255] : map[i] === 1 ? [255, 0, 140, 170] : [0, 190, 255, 170], i * 4);
      }
      c.putImageData(d, 0, 0);
      const pc = n ? 100 * out / n : 0;
      status.textContent = !n ? (o.mode === 'kolor' ? 'Naciśnij „Wskaż kolor wzoru” i dotknij linii na zdjęciu.' : 'Nic nie wykryto. Przesuń próg.')
        : `${found} ${pc < 0.5 ? '✓ Cały wzór mieści się w obrysie.' : `⚠ Poza obrysem: ${pc.toFixed(1)}% wzoru (pomarańczowe).`}`;
    };
    const at = (ev) => { const r = view.getBoundingClientRect(); return [(ev.clientX - r.left) / r.width * img.w, (ev.clientY - r.top) / r.height * img.h]; };
    view.addEventListener('pointerdown', (ev) => {
      const p = at(ev), unit = img.w / view.clientWidth;
      if (pick) {
        const k = ((p[1] | 0) * img.w + (p[0] | 0)) * 4;
        o[pick] = [img.px[k], img.px[k + 1], img.px[k + 2]]; o.mode = 'kolor'; pick = null;
        controls(); recompute(); return;
      }
      let best = [26 * unit, null];
      for (const n of KEYS) h[n].forEach((q, i) => { const dd = Math.hypot(q[0] - p[0], q[1] - p[1]); if (dd < best[0]) best = [dd, { n, i }]; });
      if (!best[1]) {
        // dotkniecie srodka krawedzi dodaje punkt
        for (const n of KEYS) if (n !== 'srodek') h[n].forEach((q, i) => { const r = h[n][(i + 1) % h[n].length], dd = Math.hypot((q[0] + r[0]) / 2 - p[0], (q[1] + r[1]) / 2 - p[1]); if (dd < best[0]) best = [dd, { n, i: i + 1, add: true }]; });
        if (best[1]?.add) h[best[1].n].splice(best[1].i, 0, p);
      }
      if (best[1]) { drag = best[1]; view.setPointerCapture(ev.pointerId); redraw(); }
    });
    view.addEventListener('pointermove', (ev) => {
      if (!drag) return;
      const p = at(ev);
      h[drag.n][drag.i] = [Math.max(0, Math.min(img.w, p[0])), Math.max(0, Math.min(img.h, p[1]))];
      redraw();
    });
    const drop = () => {
      if (!drag) return;
      // punkt upuszczony na sasiedni: usuwamy go
      const s = h[drag.n], a = s[drag.i], unit = img.w / view.clientWidth;
      if (drag.n !== 'srodek' && s.length > 3 && [1, s.length - 1].some((k) => { const b = s[(drag.i + k) % s.length]; return Math.hypot(a[0] - b[0], a[1] - b[1]) < 14 * unit; })) s.splice(drag.i, 1);
      drag = null; found = 'Obrys poprawiony ręcznie.'; paintTint(); redraw();
    };
    view.addEventListener('pointerup', drop);
    view.addEventListener('pointercancel', drop);

    const title = el('input', { type: 'text', class: 'txt', value: name, maxlength: 60, 'aria-label': 'Nazwa wzoru' });
    const box = el('div', {});
    const range = (label, key, min, max, step, fmt, live) => {
      const out = el('output', {}, fmt(o[key]));
      return el('label', { class: 'sl' }, el('span', {}, label), el('input', { type: 'range', min, max, step, value: o[key], 'aria-label': label, oninput: (e) => { o[key] = +e.target.value; out.textContent = fmt(o[key]); }, onchange: () => live && recompute() }), out);
    };
    const check = (label, key, live) => el('label', { class: 'tg' }, el('input', { type: 'checkbox', checked: o[key], onchange: (e) => { o[key] = e.target.checked; if (live) recompute(); } }), el('span', {}, label));
    const button = (label, on, cls = 'b') => el('button', { type: 'button', class: cls, onclick: on }, label);
    const controls = () => box.replaceChildren(
      el('label', { class: 'sel' }, el('span', {}, 'Wykrywanie'), el('select', { onchange: (e) => { o.mode = e.target.value; controls(); recompute(); } },
        [['ciemny', 'Ciemny wzór na jasnym tle'], ['jasny', 'Jasny wzór na ciemnym tle'], ['kolor', 'Według koloru']].map(([v, t]) => { const x = el('option', { value: v }, t); x.selected = v === o.mode; return x; }))),
      el('div', { class: 'row' }, button(o.lace ? '✓ Kolor wzoru' : 'Wskaż kolor wzoru', () => { pick = 'lace'; status.textContent = 'Dotknij linii wzoru na zdjęciu.'; view.scrollIntoView({ block: 'nearest' }); }), button(o.acc ? '✓ Drugi kolor' : 'Wskaż drugi kolor', () => { pick = 'acc'; status.textContent = 'Dotknij drugiego koloru na zdjęciu.'; view.scrollIntoView({ block: 'nearest' }); }),
        o.acc ? button('Usuń drugi', () => { o.acc = null; controls(); recompute(); }) : null),
      o.mode === 'kolor' ? range('Tolerancja koloru', 'tol', 20, 160, 5, (v) => v, true) : range('Próg', 'thr', 10, 250, 2, (v) => v, true),
      o.mode !== 'kolor' ? check('Wyrównaj cienie (zdjęcie aparatem)', 'flat', true) : el('span', {}),
      el('label', { class: 'sel' }, el('span', {}, 'Ramka'), el('select', { onchange: (e) => { o.frame = e.target.value; } }, [['prosta', 'Prosta, w miejscu ramki z obrazka'], ['mocna', 'Wzmocniona ramka programu'], ['obraz', 'Dokładnie jak na obrazku']].map(([v, t]) => { const x = el('option', { value: v }, t); x.selected = v === o.frame; return x; }))),
      el('div', { class: 'row' },
        button('✨ Wykryj obrys', () => { auto(); recompute(); }, 'b primary'),
        button('🧲 Dociągnij punkty do ramki', () => { const r = refine(full(img, o), img.w, img.h, h); h = r.shape; found = r.bad.length ? `Nie znalazłem prostej krawędzi: ${r.bad.map((n) => NAMES[n]).join(', ')}.` : 'Punkty dociągnięte do ramki.'; recompute(); }),
        button('Obróć 90°', async () => { await setImage(cv, 1); auto(); recompute(); }),
        button('Odbij lustrzanie', async () => { await setImage(cv, 0, true); auto(); recompute(); }),
        button('Szablon od nowa', () => { h = defaultShape(img.w, img.h); found = ''; recompute(); })));
    const close = (result) => { layer.remove(); done(result); };
    layer = el('div', { class: 'modal', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Wzór ze zdjęcia' },
      el('div', { class: 'sheet' },
        el('h3', {}, 'Dopasuj kopertę do zdjęcia'),
        el('p', { class: 'hint' }, 'Każda część ma swój kolor. Przeciągnij punkt, by poprawić. Czarna kropka na krawędzi dodaje punkt, upuszczenie punktu na sąsiedni go usuwa.'),
        view, status, box, title,
        el('div', { class: 'row end' }, button('Anuluj', () => close(null)), button('Zapisz do biblioteki', () => {
          const r = result(title.value.trim() || 'Mój wzór', cv, img, map, h, o);
          if (!r) { status.textContent = 'Nie ma czego zapisać: w obrysie koperty nic nie wykryto.'; return; }
          close(r);
        }, 'b primary'))));
    document.body.append(layer);
    controls();
    recompute();
  });
}
