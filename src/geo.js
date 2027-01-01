// Prymitywy 2D na bibliotece Manifold (CrossSection). Jednostki: mm.
export let M = null, CS = null, MF = null;
let arena = [];
const track = (o) => { arena.push(o); return o; };

export function initGeo(wasm) {
  M = wasm; CS = wasm.CrossSection; MF = wasm.Manifold;
  for (const [C, names] of [[CS, ['offset', 'add', 'subtract', 'intersect', 'translate', 'rotate', 'mirror', 'scale', 'simplify', 'extrude', 'transform']], [MF, ['add', 'subtract', 'translate', 'rotate', 'mirror']]]) {
    for (const n of names) {
      // metody leza na prototypie rzeczywistej instancji, nie na C.prototype
      const probe = C === CS ? new CS([[[0, 0], [1, 0], [1, 1]]], 'NonZero') : MF.cube([1, 1, 1]);
      let P = Object.getPrototypeOf(probe);
      while (P && !Object.prototype.hasOwnProperty.call(P, n)) P = Object.getPrototypeOf(P);
      probe.delete();
      const f = P && P[n];
      if (f && !f._t) { const g = function (...a) { return track(f.apply(this, a)); }; g._t = 1; P[n] = g; }
    }
  }
}
export function cleanup() { for (const o of arena) { try { o.delete(); } catch (e) {} } arena = []; }

export const TAU = Math.PI * 2;
export const pol = (c, r, a) => [c[0] + r * Math.cos(a * Math.PI / 180), c[1] + r * Math.sin(a * Math.PI / 180)];
export const area2 = (p) => { let s = 0; for (let i = 0, n = p.length; i < n; i++) { const a = p[i], b = p[(i + 1) % n]; s += a[0] * b[1] - b[0] * a[1]; } return s / 2; };
const ccw = (p) => (area2(p) < 0 ? p.slice().reverse() : p);

export const empty = () => track(new CS([], 'NonZero'));
export function U(list) {
  const l = list.filter((g) => g && !g.isEmpty());
  if (!l.length) return empty();
  return l.length === 1 ? l[0] : track(CS.union(l));
}
export const poly = (pts) => track(new CS([ccw(pts)], 'NonZero'));
// kontury parzyste/nieparzyste: orientacja wg glebokosci zagniezdzenia (biblioteka wypelnia tylko dodatnie)
const inside = (p, c) => { let r = false; for (let i = 0, n = c.length; i < n; i++) { const a = c[i], b = c[(i + 1) % n]; if ((a[1] > p[1]) !== (b[1] > p[1]) && p[0] < a[0] + (p[1] - a[1]) / (b[1] - a[1]) * (b[0] - a[0])) r = !r; } return r; };
export function orient(contours) {
  return contours.map((c, i) => {
    let depth = 0;
    contours.forEach((o, j) => { if (i !== j && inside(c[0], o)) depth++; });
    const a = area2(c);
    return (depth % 2 === 0) === (a > 0) ? c : c.slice().reverse();
  });
}
export const polyPos = (contours) => track(new CS(contours, 'Positive'));
export const polyEO = (contours) => track(new CS(orient(contours), 'Positive'));
export function circlePts(c, r, n) {
  n = n || Math.max(12, Math.min(64, Math.round(r * 5)));
  const p = [];
  for (let i = 0; i < n; i++) p.push([c[0] + r * Math.cos(TAU * i / n), c[1] + r * Math.sin(TAU * i / n)]);
  return p;
}
export const disc = (c, r) => poly(circlePts(c, r));
export const rect = (x0, y0, x1, y1) => poly([[x0, y0], [x1, y0], [x1, y1], [x0, y1]]);

// obrys polilinii o szerokosci w z zaokraglonymi koncami (jedna operacja, NonZero)
export function line(pts, w) {
  const r = w / 2, cs = [], n = Math.max(8, Math.min(20, Math.round(r * 10)));
  const p = [pts[0]];
  for (let i = 1; i < pts.length; i++) {
    const q = p[p.length - 1];
    if (Math.hypot(pts[i][0] - q[0], pts[i][1] - q[1]) > 0.05 || i === pts.length - 1) p.push(pts[i]);
  }
  for (const q of p) cs.push(circlePts(q, r, n));
  for (let i = 0; i + 1 < p.length; i++) {
    const a = p[i], b = p[i + 1], dx = b[0] - a[0], dy = b[1] - a[1], L = Math.hypot(dx, dy);
    if (L < 1e-6) continue;
    const nx = -dy / L * r, ny = dx / L * r;
    cs.push([[a[0] - nx, a[1] - ny], [b[0] - nx, b[1] - ny], [b[0] + nx, b[1] + ny], [a[0] + nx, a[1] + ny]]);
  }
  return track(new CS(cs, 'NonZero'));
}
export const closed = (pts, w) => line([...pts, pts[0]], w);
export const ring = (c, r, w) => disc(c, r + w / 2).subtract(disc(c, Math.max(0.05, r - w / 2)));
export const arc = (c, r, a0, a1, w) => {
  const n = Math.max(8, Math.round(Math.abs(a1 - a0) * r / 70) + 6), p = [];
  for (let i = 0; i <= n; i++) p.push(pol(c, r, a0 + (a1 - a0) * i / n));
  return line(p, w);
};
export function bez(p0, p1, p2, p3, n = 32) {
  const out = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n, u = 1 - t;
    out.push([0, 1].map((k) => u * u * u * p0[k] + 3 * u * u * t * p1[k] + 3 * u * t * t * p2[k] + t * t * t * p3[k]));
  }
  return out;
}
export function almond(p0, p1, wd, n = 12) {
  const dx = p1[0] - p0[0], dy = p1[1] - p0[1], L = Math.hypot(dx, dy) || 1, nx = -dy / L, ny = dx / L;
  const side = (s, i) => {
    const k = s * wd / 2 * Math.sin(Math.PI * i / n);
    return [p0[0] + dx * i / n + nx * k, p0[1] + dy * i / n + ny * k];
  };
  const out = [];
  for (let i = 0; i <= n; i++) out.push(side(1, i));
  for (let i = n - 1; i > 0; i--) out.push(side(-1, i));
  return out;
}
export const polys = (g) => g.toPolygons();
export const areaOf = (g) => (g.isEmpty() ? 0 : g.area());
export function components(g) {
  if (g.isEmpty()) return [];
  const d = g.decompose(); d.forEach(track); return d;
}
export const boundary = (g, w) => g.subtract(g.offset(-w, 'Miter', 2));
export function rng(seed) {
  let a = (seed >>> 0) || 1;
  return () => {
    a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ---------- siatka rastrowa: odleglosc od wzoru (szukanie pustych miejsc) ----------
export function raster(contours, x0, y0, nx, ny, h) {
  const out = new Uint8Array(nx * ny);
  for (let j = 0; j < ny; j++) {
    const y = y0 + (j + 0.5) * h, xs = [];
    for (const c of contours) {
      for (let i = 0, n = c.length; i < n; i++) {
        const a = c[i], b = c[(i + 1) % n];
        if ((a[1] <= y) !== (b[1] <= y)) xs.push(a[0] + (y - a[1]) / (b[1] - a[1]) * (b[0] - a[0]));
      }
    }
    xs.sort((p, q) => p - q);
    for (let k = 0; k + 1 < xs.length; k += 2) {
      const i0 = Math.max(0, Math.ceil((xs[k] - x0) / h - 0.5)), i1 = Math.min(nx - 1, Math.floor((xs[k + 1] - x0) / h - 0.5));
      for (let i = i0; i <= i1; i++) out[j * nx + i] = 1;
    }
  }
  return out;
}
export function distField(occ, nx, ny) {
  const d = new Float32Array(nx * ny), INF = 1e9, D = Math.SQRT2;
  for (let i = 0; i < d.length; i++) d[i] = occ[i] ? 0 : INF;
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    const k = j * nx + i; let v = d[k];
    if (i) v = Math.min(v, d[k - 1] + 1);
    if (j) { v = Math.min(v, d[k - nx] + 1); if (i) v = Math.min(v, d[k - nx - 1] + D); if (i < nx - 1) v = Math.min(v, d[k - nx + 1] + D); }
    d[k] = v;
  }
  for (let j = ny - 1; j >= 0; j--) for (let i = nx - 1; i >= 0; i--) {
    const k = j * nx + i; let v = d[k];
    if (i < nx - 1) v = Math.min(v, d[k + 1] + 1);
    if (j < ny - 1) { v = Math.min(v, d[k + nx] + 1); if (i < nx - 1) v = Math.min(v, d[k + nx + 1] + D); if (i) v = Math.min(v, d[k + nx - 1] + D); }
    d[k] = v;
  }
  return d;
}
