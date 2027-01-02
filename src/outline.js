// Automatyczne wykrywanie obrysu rozlozonej koperty i dopasowanie dowolnego ksztaltu klapek bez obcinania.
export const KEYS = ['srodek', 'gora', 'prawa', 'dol', 'lewa'];

function dist(m, w, h) {
  const d = new Float32Array(w * h);
  for (let i = 0; i < d.length; i++) d[i] = m[i] ? 0 : 1e6;
  const pass = (from, to, step, nb) => {
    for (let i = from; i !== to; i += step) {
      const x = i % w, y = (i / w) | 0;
      for (const [dx, dy, c] of nb) { const u = x + dx, v = y + dy; if (u >= 0 && v >= 0 && u < w && v < h && d[v * w + u] + c < d[i]) d[i] = d[v * w + u] + c; }
    }
  };
  pass(0, w * h, 1, [[-1, 0, 1], [0, -1, 1], [-1, -1, 1.41], [1, -1, 1.41]]);
  pass(w * h - 1, -1, -1, [[1, 0, 1], [0, 1, 1], [1, 1, 1.41], [-1, 1, 1.41]]);
  return d;
}
function fillHoles(m, w, h) {
  const out = new Uint8Array(w * h), q = [];
  const add = (i) => { if (!m[i] && !out[i]) { out[i] = 1; q.push(i); } };
  for (let x = 0; x < w; x++) { add(x); add((h - 1) * w + x); }
  for (let y = 0; y < h; y++) { add(y * w); add(y * w + w - 1); }
  while (q.length) { const i = q.pop(), x = i % w; if (x) add(i - 1); if (x < w - 1) add(i + 1); if (i >= w) add(i - w); if (i < w * (h - 1)) add(i + w); }
  return out.map((v) => 1 - v);
}
function components(m, w, h, min) {
  const seen = new Uint8Array(w * h), res = [];
  for (let s = 0; s < w * h; s++) {
    if (!m[s] || seen[s]) continue;
    const q = [s], px = [];
    seen[s] = 1;
    while (q.length) {
      const i = q.pop(), x = i % w;
      px.push([x, (i / w) | 0]);
      for (const j of [x ? i - 1 : -1, x < w - 1 ? i + 1 : -1, i - w, i + w]) if (j >= 0 && j < w * h && m[j] && !seen[j]) { seen[j] = 1; q.push(j); }
    }
    if (px.length >= min) res.push(px);
  }
  return res.sort((a, b) => b.length - a.length);
}
const bbox = (px) => { let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9; for (const [x, y] of px) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; } return { x0, y0, x1: x1 + 1, y1: y1 + 1 }; };

export function hull(points) {
  const p = points.slice().sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const cross = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const half = (list) => { const r = []; for (const q of list) { while (r.length > 1 && cross(r[r.length - 2], r[r.length - 1], q) <= 0) r.pop(); r.push(q); } r.pop(); return r; };
  return half(p).concat(half(p.reverse()));
}
// usuwa najmniej istotne wierzcholki
export function simplify(poly, maxN = 8, minArea = 0) {
  const p = poly.slice();
  const tri = (i) => { const a = p[(i + p.length - 1) % p.length], b = p[i], c = p[(i + 1) % p.length]; return Math.abs((b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])) / 2; };
  while (p.length > 3) {
    let k = 0, best = Infinity;
    for (let i = 0; i < p.length; i++) { const v = tri(i); if (v < best) { best = v; k = i; } }
    if (p.length <= maxN && best > minArea) break;
    p.splice(k, 1);
  }
  return p;
}
const corners = (px) => [(x, y) => -x - y, (x, y) => x - y, (x, y) => x + y, (x, y) => y - x].map((f) => { let b = -1e9, r = null; for (const [x, y] of px) { const v = f(x, y); if (v > b) { b = v; r = [x, y]; } } return r; });
// powieksza wielokat od srodka, az obejmie wszystkie punkty
const contains = (poly, p, eps = 0.01) => {
  let sign = 0;
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i], b = poly[(i + 1) % poly.length], L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, c = ((b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0])) / L;
    if (Math.abs(c) <= eps) continue;
    if (sign && Math.sign(c) !== sign) return false;
    sign = Math.sign(c);
  }
  return true;
};
function cover(poly, pts, margin) {
  const c = poly.reduce((a, q) => [a[0] + q[0] / poly.length, a[1] + q[1] / poly.length], [0, 0]);
  let out = poly;
  for (let k = 1; k < 1.35; k += 0.005) { out = poly.map(([x, y]) => [c[0] + (x - c[0]) * k, c[1] + (y - c[1]) * k]); if (pts.every((p) => contains(out, p))) break; }
  return out.map(([x, y]) => { const L = Math.hypot(x - c[0], y - c[1]) || 1; return [x + (x - c[0]) / L * margin, y + (y - c[1]) / L * margin]; });
}
// laczy punkty lezace prawie w tym samym miejscu
function merge(poly, d) {
  const p = poly.slice();
  for (let i = 0; i < p.length && p.length > 3; i++) {
    const j = (i + 1) % p.length;
    if (Math.hypot(p[j][0] - p[i][0], p[j][1] - p[i][1]) < d) { p[i] = [(p[i][0] + p[j][0]) / 2, (p[i][1] + p[j][1]) / 2]; p.splice(j, 1); i = -1; }
  }
  return p;
}
const outline = (px, grow) => {
  const pts = [];
  for (const [x, y] of px) pts.push([x, y], [x + 1, y], [x, y + 1], [x + 1, y + 1]);
  const h = hull(pts), b = bbox(px), near = Math.max(b.x1 - b.x0, b.y1 - b.y0) * 0.055;
  return cover(merge(simplify(h, 9, px.length * 0.003), near), h, grow);
};

// 1) klapki oddzielone szczelinami: osobne plamy
function bySeparate(m, d, w, h) {
  for (const r of [0, 1, 1.5, 2.5, 3.5, 5]) {
    const closed = fillHoles(d.map((v) => (v <= r ? 1 : 0)), w, h);
    const comps = components(closed, w, h, w * h * 0.012);
    if (comps.length < 5 || comps.length > 7) continue;
    const info = comps.map((px) => { const b = bbox(px); return { px, b, c: [(b.x0 + b.x1) / 2, (b.y0 + b.y1) / 2], fill: px.length / ((b.x1 - b.x0) * (b.y1 - b.y0)) }; });
    const center = info.filter((i) => i.fill > 0.9).sort((a, b) => b.px.length - a.px.length)[0];
    if (!center) continue;
    const res = {};
    for (const i of info) {
      if (i === center) continue;
      const dx = (i.c[0] - center.c[0]) / (center.b.x1 - center.b.x0), dy = (i.c[1] - center.c[1]) / (center.b.y1 - center.b.y0);
      const k = Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'prawa' : 'lewa') : dy > 0 ? 'dol' : 'gora';
      if (!res[k] || res[k].length < i.px.length) res[k] = i.px;
    }
    if (Object.keys(res).length < 4) continue;
    const c4 = corners(center.px).map(([x, y]) => [x + 0.5, y + 0.5]), mx = (c4[0][0] + c4[2][0]) / 2, my = (c4[0][1] + c4[2][1]) / 2;
    const out = { srodek: c4.map(([x, y]) => [x + Math.sign(x - mx) * 1.2, y + Math.sign(y - my) * 1.2]) };
    for (const [k, px] of Object.entries(res)) out[k] = outline(px, 1);
    return { center: center.b, shape: out };
  }
  return null;
}

// 2) klapki stykaja sie: srodek z dlugich linii ramki, klapki = reszta sylwetki
function byLines(m, d, w, h) {
  const sil = fillHoles(d.map((v) => (v <= 3.5 ? 1 : 0)), w, h), comps = components(sil, w, h, w * h * 0.01);
  if (!comps.length) return null;
  const all = comps.flat(), b = bbox(all), bw = b.x1 - b.x0, bh = b.y1 - b.y0;
  const thick = d.map((v) => (v <= 1 ? 1 : 0));
  const run = (n, len, at) => Array.from({ length: n }, (_, i) => { let best = 0, cur = 0; for (let j = 0; j < len; j++) { cur = at(i, j) ? cur + 1 : 0; if (cur > best) best = cur; } return best; });
  const cols = run(w, h, (x, y) => thick[y * w + x]), rows = run(h, w, (y, x) => thick[y * w + x]);
  const peaks = (a, min) => a.map((v, i) => i).filter((i) => a[i] >= min && a[i] >= (a[i - 1] || 0) && a[i] >= (a[i + 1] || 0));
  const xs = peaks(cols, bh * 0.22), ys = peaks(rows, bw * 0.3), cx = (b.x0 + b.x1) / 2;
  let best = null;
  for (const x0 of xs) for (const x1 of xs) {
    const W = x1 - x0;
    if (W < bw * 0.42 || W > bw * 0.78 || Math.abs((x0 + x1) / 2 - cx) > bw * 0.06) continue;
    for (const y0 of ys) for (const y1 of ys) {
      const H = y1 - y0;
      if (H < W * 0.42 || H > W * 0.8 || y0 < b.y0 + bh * 0.12 || y1 > b.y1 - bh * 0.08) continue;
      const score = Math.min(cols[x0], H * 1.2) / H + Math.min(cols[x1], H * 1.2) / H + Math.min(rows[y0], W * 1.2) / W + Math.min(rows[y1], W * 1.2) / W + (W / bw) * 0.4;
      if (!best || score > best.score) best = { x0, x1: x1 + 1, y0, y1: y1 + 1, score };
    }
  }
  const sure = !!best;
  // wybrana linia ramki moze byc wewnetrzna: przesuwamy sie na zewnetrzna krawedz
  if (best) {
    const out = (a, i, step) => { const min = a[i] * 0.75, reach = 4; let last = i; for (let j = i + step, miss = 0; j >= 0 && j < a.length && miss <= 1 && Math.abs(j - i) <= reach; j += step) { if (a[j] >= min) { last = j; miss = 0; } else miss++; } return last; };
    best.x0 = out(cols, best.x0, -1); best.x1 = out(cols, best.x1 - 1, 1) + 1; best.y0 = out(rows, best.y0, -1); best.y1 = out(rows, best.y1 - 1, 1) + 1;
  }
  if (!best) { const W = bw * 0.6, H = W * 0.573, cy = b.y0 + bh * 0.575; best = { x0: cx - W / 2, x1: cx + W / 2, y0: cy - H / 2, y1: cy + H / 2 }; }
  const { x0, x1, y0, y1 } = best, reg = { gora: [], dol: [], lewa: [], prawa: [] };
  for (const [x, y] of all) {
    const o = { lewa: x0 - x, prawa: x - x1, gora: y0 - y, dol: y - y1 };
    const k = Object.keys(o).reduce((a, c) => (o[c] > o[a] ? c : a));
    if (o[k] > 2) reg[k].push([x, y]);
  }
  const shape = { srodek: [[x0, y0], [x1, y0], [x1, y1], [x0, y1]] };
  for (const [k, px] of Object.entries(reg)) if (px.length > w * h * 0.004) shape[k] = outline(px, 0.5);
  return { center: best, shape, sure };
}

// map: maska wzoru (0/1) w rozdzielczosci w x h; wynik w pikselach tej maski
export function detectOutline(map, w, h) {
  const k = Math.min(1, 480 / Math.max(w, h)), sw = Math.round(w * k), sh = Math.round(h * k), m = new Uint8Array(sw * sh);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (map[y * w + x]) m[Math.min(sh - 1, (y * k) | 0) * sw + Math.min(sw - 1, (x * k) | 0)] = 1;
  const d = dist(m, sw, sh);
  const sep = bySeparate(m, d, sw, sh), r = sep || byLines(m, d, sw, sh);
  if (!r) return null;
  const shape = {};
  for (const [n, p] of Object.entries(r.shape)) shape[n] = p.map(([x, y]) => [Math.max(0, Math.min(w, x / k)), Math.max(0, Math.min(h, y / k))]);
  return { shape, method: sep ? 'szczeliny' : r.sure ? 'ramka' : 'szacunek' };
}

// ---------- dopasowanie ksztaltow ----------
// ksztalty szablonu w widoku (y w gore); panel 'prawa' (wydruk) jest w widoku po lewej
export function template(size, g) {
  const { s, T } = g, { W, H, G, dol } = size, a = W / 2, b = H / 2 + G, tip = s - a, low = b + dol, h = H / 2, x = a + G, e = Math.max(0, h + g.ss - g.side), w = g.reach - dol, k = Math.max(0, g.ss), j = h + Math.min(0, g.ss);
  const side = [[x, -j], [x, j], ...(k ? [[x + k, h]] : []), ...(e > 0.05 ? [[x + g.side, e], [x + g.side, -e]] : [[x + g.side, 0]]), ...(k ? [[x + k, -h]] : [])];
  return {
    srodek: [[-a, H / 2], [a, H / 2], [a, -H / 2], [-a, -H / 2]],
    gora: [[-a, b], [a, b], [a, Math.max(b, tip)], [0, T], [-a, Math.max(b, tip)]],
    dol: [[-a, -b], [a, -b], [a, -b - g.sb], [w, -low], [-w, -low], [-a, -b - g.sb]],
    lewa: side,
    prawa: side.map(([x, y]) => [-x, y]),
  };
}
// nazwa panelu wydruku -> strona zdjecia
export const SIDE = { srodek: 'srodek', gora: 'gora', dol: 'dol', lewa: 'prawa', prawa: 'lewa' };

function span(poly, t, n, b) {
  let lo = Infinity, hi = -Infinity;
  for (let i = 0; i < poly.length; i++) {
    const p = poly[i], q = poly[(i + 1) % poly.length], bp = p[0] * n[0] + p[1] * n[1], bq = q[0] * n[0] + q[1] * n[1];
    if ((bp - b) * (bq - b) > 0) continue;
    const ap = p[0] * t[0] + p[1] * t[1], aq = q[0] * t[0] + q[1] * t[1];
    for (const a of Math.abs(bq - bp) < 1e-9 ? [ap, aq] : [ap + (aq - ap) * (b - bp) / (bq - bp)]) { if (a < lo) lo = a; if (a > hi) hi = a; }
  }
  return [lo, hi];
}
const range = (poly, n) => { const v = poly.map((p) => p[0] * n[0] + p[1] * n[1]); return [Math.min(...v), Math.max(...v)]; };
const inset = (poly, mm) => {
  const c = poly.reduce((a, q) => [a[0] + q[0] / poly.length, a[1] + q[1] / poly.length], [0, 0]);
  const x = range(poly, [1, 0]), y = range(poly, [0, 1]);
  const kx = Math.max(0.5, 1 - 2 * mm / (x[1] - x[0])), ky = Math.max(0.5, 1 - 2 * mm / (y[1] - y[0]));
  return poly.map(([px, py]) => [c[0] + (px - c[0]) * kx, c[1] + (py - c[1]) * ky]);
};

// funkcja: punkt szablonu (widok, mm) -> punkt zdjecia albo null; caly obrys ze zdjecia trafia do srodka klapki
export function warp(shape, name, tpl, margin, keep = false) {
  const side = SIDE[name], img = shape[side], T = inset(tpl[name], margin), q = shape.srodek;
  if (!img) return () => null;
  if (keep) return uniform(shape, side, T);
  if (side === 'srodek') {
    const x = range(T, [1, 0]), y = range(T, [0, 1]);
    const mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
    return ([px, py]) => {
      const u = (px - x[0]) / (x[1] - x[0]), v = (y[1] - py) / (y[1] - y[0]);
      return u < 0 || u > 1 || v < 0 || v > 1 ? null : mix(mix(q[0], q[1], u), mix(q[3], q[2], u), v);
    };
  }
  // os wzdluz zawiasu (t) i na zewnatrz (n): w szablonie i na zdjeciu
  const Tt = side === 'gora' || side === 'dol' ? [1, 0] : [0, 1];
  const Tn = { gora: [0, 1], dol: [0, -1], lewa: [-1, 0], prawa: [1, 0] }[side];
  const [p0, p1] = { gora: [q[0], q[1]], dol: [q[3], q[2]], lewa: [q[3], q[0]], prawa: [q[2], q[1]] }[side];
  const L = Math.hypot(p1[0] - p0[0], p1[1] - p0[1]) || 1, It = [(p1[0] - p0[0]) / L, (p1[1] - p0[1]) / L];
  let In = [It[1], -It[0]];
  const c = q.reduce((a, p) => [a[0] + p[0] / 4, a[1] + p[1] / 4], [0, 0]);
  if ((p0[0] + p1[0]) / 2 * In[0] + (p0[1] + p1[1]) / 2 * In[1] < c[0] * In[0] + c[1] * In[1]) In = [-In[0], -In[1]];
  const tr = range(T, Tn), ir = range(img, In), N = 240, table = [];
  for (let i = 0; i <= N; i++) {
    const f = Math.min(0.998, Math.max(0.002, i / N));
    table.push([span(T, Tt, Tn, tr[0] + f * (tr[1] - tr[0])), span(img, It, In, ir[0] + f * (ir[1] - ir[0]))]);
  }
  return ([px, py]) => {
    const b = px * Tn[0] + py * Tn[1], f = (b - tr[0]) / (tr[1] - tr[0]);
    if (f < 0 || f > 1) return null;
    const [ts, is] = table[Math.round(f * N)], a = px * Tt[0] + py * Tt[1];
    if (a < ts[0] || a > ts[1]) return null;
    const s = ts[1] > ts[0] ? (a - ts[0]) / (ts[1] - ts[0]) : 0.5, ia = is[0] + s * (is[1] - is[0]), ib = ir[0] + f * (ir[1] - ir[0]);
    return [It[0] * ia + In[0] * ib, It[1] * ia + In[1] * ib];
  };
}

// bez rozciagania: jedna skala dla obu kierunkow, caly obrys ze zdjecia miesci sie w klapce
function uniform(shape, side, T) {
  const q = shape.srodek, img = shape[side], mid = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
  // os: w prawo i w gore (widok) oraz odpowiadajace im kierunki na zdjeciu
  const unit = (a, b) => { const L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [(b[0] - a[0]) / L, (b[1] - a[1]) / L]; };
  const ex = unit(mid(q[0], q[3]), mid(q[1], q[2])), ey = unit(mid(q[3], q[2]), mid(q[0], q[1]));
  const local = img.map((p) => [p[0] * ex[0] + p[1] * ex[1], p[0] * ey[0] + p[1] * ey[1]]);
  const mm = (l) => { const x = l.map((p) => p[0]), y = l.map((p) => p[1]); return [Math.min(...x), Math.max(...x), Math.min(...y), Math.max(...y)]; };
  const [ix0, ix1, iy0, iy1] = mm(local), [tx0, tx1, ty0, ty1] = mm(T);
  // punkt zaczepienia: krawedz przy zawiasie
  const ax = side === 'lewa' ? 1 : side === 'prawa' ? 0 : 0.5, ay = side === 'gora' ? 0 : side === 'dol' ? 1 : 0.5;
  const at = (x0, x1, t) => x0 + (x1 - x0) * t;
  const fits = (k) => local.every(([x, y]) => contains(T, [at(tx0, tx1, ax) + (x - at(ix0, ix1, ax)) / k, at(ty0, ty1, ay) + (y - at(iy0, iy1, ay)) / k], 0.3));
  let lo = 0.01, hi = 100;
  for (let i = 0; i < 50; i++) { const m = (lo + hi) / 2; if (fits(m)) hi = m; else lo = m; }
  return ([px, py]) => {
    const x = at(ix0, ix1, ax) + (px - at(tx0, tx1, ax)) * hi, y = at(iy0, iy1, ay) + (py - at(ty0, ty1, ay)) * hi;
    const p = [ex[0] * x + ey[0] * y, ex[1] * x + ey[1] * y];
    return contains(img, p) ? p : null;
  };
}
