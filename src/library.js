// Import zdjecia rozlozonej koperty: dopasowanie 8 punktow -> maska -> kontury w ukladzie (u,v) paneli.
import { rawLoops, loadImage } from './trace.js';
import { ART_BOX, artToView } from './art.js';
import { geom } from './format.js';
import { KEYS, detectOutline, template, warp } from './outline.js';

const SIZE = { W: 178, H: 102, G: 3.5, dol: 55 };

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
  return { mode: below < n / 2 ? 'ciemny' : 'jasny', thr, tol: 70, flat: false, lace: null, acc: null, thicken: 0.1, frame: true };
}

// 0 = tlo, 1 = koronka, 2 = akcent
export function detect(img, o) {
  const { w, h, px, gray, soft } = img, out = new Uint8Array(w * h);
  const dist = (i, c) => Math.hypot(px[i * 4] - c[0], px[i * 4 + 1] - c[1], px[i * 4 + 2] - c[2]);
  for (let i = 0; i < w * h; i++) {
    if (px[i * 4 + 3] < 128) continue;
    if (o.mode === 'kolor') {
      const a = o.lace ? dist(i, o.lace) : 999, b = o.acc ? dist(i, o.acc) : 999;
      if (Math.min(a, b) < o.tol) out[i] = a <= b ? 1 : 2;
    } else {
      const g = o.flat ? gray[i] - soft[i] + 165 * (o.mode === 'ciemny') + 90 * (o.mode === 'jasny') : gray[i];
      if (o.mode === 'ciemny' ? g < o.thr : g > o.thr) out[i] = 1;
    }
  }
  return out;
}

export function toArt(img, map, shape, klass, margin, keep) {
  const res = {};
  const at = (x, y) => (x < 0 || y < 0 || x >= img.w || y >= img.h ? 0 : map[y * img.w + x] === klass ? 1 : 0);
  for (const [name, [u0, u1, v0, v1]] of Object.entries(ART_BOX)) {
    const a = artToView(name, SIZE, u0, v0), b = artToView(name, SIZE, u1, v1), side = name === 'lewa' || name === 'prawa';
    const wmm = side ? Math.abs(b[1] - a[1]) : Math.abs(b[0] - a[0]), hmm = side ? Math.abs(b[0] - a[0]) : Math.abs(b[1] - a[1]);
    const nx = Math.round(wmm * 4), ny = Math.round(hmm * 4), W = nx + 4, H = ny + 4, m = new Uint8Array(W * H);
    const to = warp(shape, name, TPL, margin, keep);
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
      const p = to(artToView(name, SIZE, u0 + (i + 0.5) / nx * (u1 - u0), v1 - (j + 0.5) / ny * (v1 - v0)));
      if (!p) continue;
      const xi = Math.floor(p[0] - 0.5), yi = Math.floor(p[1] - 0.5), fx = p[0] - 0.5 - xi, fy = p[1] - 0.5 - yi;
      const s = at(xi, yi) * (1 - fx) * (1 - fy) + at(xi + 1, yi) * fx * (1 - fy) + at(xi, yi + 1) * (1 - fx) * fy + at(xi + 1, yi + 1) * fx * fy;
      if (s >= 0.5) m[(j + 2) * W + i + 2] = 1;
    }
    res[name] = rawLoops({ m, W, H }, 0.8, 14).map((l) => l.map(([x, y]) => [+(u0 + (x - 2) / nx * (u1 - u0)).toFixed(4), +(v1 - (y - 2) / ny * (v1 - v0)).toFixed(4)]));
  }
  return res;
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
  const k = raw ? 1 : Math.min(1, 1200 / Math.max(source.width, source.height)), w = Math.round(source.width * k), ht = Math.round(source.height * k);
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
function findShape(img, o) {
  const r = detectOutline(detect(img, o), img.w, img.h), base = defaultShape(img.w, img.h);
  if (!r) return { h: base, method: 'brak', missing: KEYS.slice() };
  const missing = KEYS.filter((n) => !r.shape[n]), h = r.shape;
  for (const n of missing) h[n] = base[n];
  return { h, method: r.method, missing };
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
  const margin = o.frame ? 6 : 0.4, two = o.acc && o.mode === 'kolor';
  const panels = toArt(img, map, h, 1, margin, o.keep), acc = two ? toArt(img, map, h, 2, margin, o.keep) : null;
  if (!Object.values(panels).some((l) => l.length)) return null;
  return {
    name, handles: h, opts: o, src: cv.toDataURL('image/jpeg', 0.85), art: { panels, acc, thicken: o.thicken, frame: o.frame },
    colors: { lace: meanColor(img, map, h, 1), accent: acc ? meanColor(img, map, h, 2) : null, tulle: meanColor(img, map, h, 0) },
  };
}
// import bez okna: zwraca projekt i ocene, czy obrys jest pewny
export async function autoImport({ src, name, frame = false }) {
  const { cv, img } = toPage(await loadImage(src)), o = { ...autoOptions(img), frame };
  const { h, method, missing } = findShape(img, o), map = detect(img, o), ins = insideMask(img, h);
  let n = 0, out = 0;
  for (let i = 0; i < map.length; i++) if (map[i]) { n++; if (ins[i * 4 + 3] <= 100) out++; }
  const why = [], share = n / map.length;
  if (method === 'brak' || method === 'szacunek') why.push('obrys niepewny');
  if (missing.length && method !== 'brak') why.push('brak klapki: ' + missing.map((k) => NAMES[k]).join(', '));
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
  o = o || { ...autoOptions(img), frame: false };
  const auto = () => {
    const r = findShape(img, o);
    h = r.h;
    found = r.method === 'brak' ? 'Nie rozpoznałem obrysu, ustaw punkty ręcznie.' : r.missing.length ? `Nie znalazłem klapki: ${r.missing.map((n) => NAMES[n]).join(', ')}. Popraw jej punkty.` : r.method === 'szacunek' ? 'Obrys oszacowany, sprawdź punkty.' : 'Obrys wykryty automatycznie. Możesz poprawić punkty.';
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
      range('Pogrubienie linii', 'thicken', 0, 0.6, 0.05, (v) => '+' + v.toFixed(2) + ' mm'),
      check('Nie rozciągaj rysunku (zachowaj proporcje, mogą zostać puste brzegi)', 'keep'),
      check('Dodaj wzmocnioną ramkę programu (rysunek zmniejszy się, żeby zmieścić się w środku)', 'frame'),
      el('div', { class: 'row' },
        button('✨ Wykryj obrys', () => { auto(); recompute(); }, 'b primary'),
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
