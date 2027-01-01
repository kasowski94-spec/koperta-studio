// Dokladne krawedzie czesci koperty na zdjeciu: proste dopasowane do zewnetrznej linii ramki.
// Czesc = wielokat z malej liczby punktow; linie proste zostaja proste az do wydruku.
const sub = (a, b) => [a[0] - b[0], a[1] - b[1]], dot = (a, b) => a[0] * b[0] + a[1] * b[1], len = (a) => Math.hypot(a[0], a[1]);
const mid = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], cen = (p) => p.reduce((a, q) => [a[0] + q[0] / p.length, a[1] + q[1] / p.length], [0, 0]);
// krawedz srodka, przy ktorej wisi klapka (po stronie zdjecia)
const HINGE = { gora: [0, 1], prawa: [1, 2], dol: [3, 2], lewa: [0, 3] };
export function hingeOf(side, quad) {
  const [i, j] = HINGE[side], a = quad[i], b = quad[j], t = sub(b, a), L = len(t) || 1;
  let n = [t[1] / L, -t[0] / L];
  if (dot(n, sub(mid(a, b), cen(quad))) < 0) n = [-n[0], -n[1]];
  return { a, b, t: [t[0] / L, t[1] / L], n, L };
}
const cross2 = (l, m) => { const d = l.n[0] * m.n[1] - l.n[1] * m.n[0]; return Math.abs(d) < 1e-6 ? null : [(l.c * m.n[1] - m.c * l.n[1]) / d, (l.n[0] * m.c - m.n[0] * l.c) / d]; };

// pierwszy tusz od zewnatrz wzdluz promieni ze srodka wielokata
function edgePoints(f, w, h, poly) {
  const c = cen(poly), out = [], at = (x, y) => { const i = Math.round(x), j = Math.round(y); return i < 0 || j < 0 || i >= w || j >= h ? -1 : f[j * w + i]; };
  for (let k = 0; k < 900; k++) {
    const a = k * Math.PI / 450, d = [Math.cos(a), Math.sin(a)];
    let R = 0;
    for (let i = 0; i < poly.length; i++) {
      const p = sub(poly[i], c), q = sub(poly[(i + 1) % poly.length], c), e = sub(q, p), den = d[0] * e[1] - d[1] * e[0];
      if (Math.abs(den) < 1e-9) continue;
      const r = (p[0] * e[1] - p[1] * e[0]) / den, s = (p[0] * d[1] - p[1] * d[0]) / den;
      if (r > 0 && s >= -1e-6 && s <= 1 + 1e-6) R = Math.max(R, r);
    }
    for (let r = R + 2; r > R * 0.6; r -= 0.5) {
      const v = at(c[0] + d[0] * r, c[1] + d[1] * r);
      if (v > 0) { const o = at(c[0] + d[0] * (r + 1), c[1] + d[1] * (r + 1)), s = r + (o < 0 ? v / (v - o) : 0); out.push({ p: [c[0] + d[0] * s, c[1] + d[1] * s], w: 1 }); break; }
    }
  }
  // waga = dlugosc konturu, zeby dalekie i bliskie krawedzie liczyly sie tak samo
  const gaps = out.map((q, i) => len(sub(q.p, out[(i + 1) % out.length].p))), m = gaps.slice().sort((a, b) => a - b)[gaps.length >> 1] || 1;
  out.forEach((q, i) => { q.w = Math.min(4 * m, (gaps[i] + gaps[(i + out.length - 1) % out.length]) / 2); });
  return { pts: out, c };
}
function lsq(pts, c) {
  let W = 0, mx = 0, my = 0, xx = 0, xy = 0, yy = 0;
  for (const { p, w } of pts) { W += w; mx += p[0] * w; my += p[1] * w; }
  mx /= W; my /= W;
  for (const { p, w } of pts) { const x = p[0] - mx, y = p[1] - my; xx += x * x * w; xy += x * y * w; yy += y * y * w; }
  const a = Math.atan2(2 * xy, xx - yy) / 2;
  let n = [-Math.sin(a), Math.cos(a)];
  if (dot(n, [mx - c[0], my - c[1]]) < 0) n = [-n[0], -n[1]];
  return { n, c: dot(n, [mx, my]), w: W };
}
function lines(pts, c, tol, max = 9) {
  const total = pts.reduce((a, q) => a + q.w, 0), res = [];
  let rest = pts, seed = 7;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  while (res.length < max && rest.length > 12) {
    let best = null;
    for (let it = 0; it < 260; it++) {
      const a = rest[(rnd() * rest.length) | 0].p, b = rest[(rnd() * rest.length) | 0].p, d = sub(b, a), L = len(d);
      if (L < 25 * tol) continue;
      const n = [-d[1] / L, d[0] / L], k = dot(n, a);
      let s = 0;
      for (const q of rest) if (Math.abs(dot(n, q.p) - k) < tol) s += q.w;
      if (!best || s > best.s) best = { s, n, k };
    }
    if (!best) break;
    let inl = rest.filter((q) => Math.abs(dot(best.n, q.p) - best.k) < tol), l = lsq(inl, c);
    for (let i = 0; i < 3; i++) { inl = rest.filter((q) => Math.abs(dot(l.n, q.p) - l.c) < tol * (i < 2 ? 1 : 0.7)); if (inl.length < 6) break; l = lsq(inl, c); }
    l.share = l.w / total;
    if (l.share < 0.028) break;
    res.push(l);
    rest = rest.filter((q) => Math.abs(dot(l.n, q.p) - l.c) > tol * 1.6);
  }
  return res;
}

// shape: {srodek, gora, prawa, dol, lewa} z grubsza; f: pole (>0 = tusz)
export function refine(f, w, h, shape) {
  const tol = Math.max(1.2, Math.max(w, h) / 750), out = {}, bad = [];
  const C = edgePoints(f, w, h, shape.srodek), L = lines(C.pts, C.c, tol);
  const dirs = [[0, -1], [1, 0], [0, 1], [-1, 0]].map((d) => L.filter((l) => dot(l.n, d) > 0.85).sort((a, b) => b.share - a.share)[0]);
  let quad = shape.srodek;
  if (dirs.every(Boolean)) { const [t, r, b, l] = dirs, q = [cross2(l, t), cross2(t, r), cross2(r, b), cross2(b, l)]; if (q.every(Boolean)) quad = q; } else bad.push('srodek');
  out.srodek = quad;
  for (const side of ['gora', 'prawa', 'dol', 'lewa']) {
    const poly = shape[side];
    if (!poly) continue;
    const H = hingeOf(side, quad), E = edgePoints(f, w, h, poly), ls = lines(E.pts, E.c, tol);
    const u = (l) => dot(l.n, H.t), v = (l) => dot(l.n, H.n);
    const hinge = ls.filter((l) => v(l) < -0.94).sort((a, b) => b.share - a.share)[0] || { n: [-H.n[0], -H.n[1]], c: -dot(H.n, H.a) };
    const s1 = ls.filter((l) => l !== hinge && u(l) < -0.25 && v(l) > 0.05).sort((a, b) => b.share - a.share)[0], s2 = ls.filter((l) => l !== hinge && u(l) > 0.25 && v(l) > 0.05).sort((a, b) => b.share - a.share)[0];
    let end = ls.filter((l) => v(l) > 0.94).sort((a, b) => b.share - a.share)[0];
    if (!end && s1 && s2) {
      // czubek moze byc sciety krotka krawedzia: punkty lezace wyraznie przed przecieciem skosow
      const X = cross2(s1, s2), top = Math.max(...E.pts.map((q) => dot(H.n, q.p)));
      if (X && dot(H.n, X) - top > 0.02 * H.L) { const near = E.pts.filter((q) => dot(H.n, q.p) > top - 2.5 * tol).sort((a, b) => dot(H.n, b.p) - dot(H.n, a.p)); if (near.length > 3) end = { n: H.n, c: dot(H.n, near[near.length >> 1].p), share: 0.03 }; }
    }
    if (!s1 || !s2) { out[side] = canon(side, poly, quad).poly; bad.push(side); continue; }
    let A = cross2(hinge, s1), B = cross2(hinge, s2);
    const tip = cross2(s1, s2);
    if (!A || !B || !tip) { out[side] = canon(side, poly, quad).poly; bad.push(side); continue; }
    // ramiona: skos zaczyna sie dopiero kawalek od zawiasu, a podstawa ma szerokosc srodka
    const wing = [dot(sub(H.a, A), H.t), dot(sub(B, H.b), H.t)], lim = [0.012 * H.L, 0.22 * H.L], pts = [];
    const cut = (l, corner) => cross2(l, { n: H.t, c: dot(H.t, corner) });
    const filled = (P) => E.pts.some((q) => len(sub(q.p, P)) < 0.012 * H.L);
    if (wing[0] > lim[0] && wing[0] < lim[1] && !filled(A)) { const S = cut(s1, H.a), a = cross2(hinge, { n: H.t, c: dot(H.t, H.a) }); pts.push(S, a); } else pts.push(A);
    if (wing[1] > lim[0] && wing[1] < lim[1] && !filled(B)) { const S = cut(s2, H.b), b = cross2(hinge, { n: H.t, c: dot(H.t, H.b) }); pts.push(b, S); } else pts.push(B);
    const e1 = end && cross2(end, s2), e2 = end && cross2(end, s1);
    if (e1 && e2 && dot(sub(e1, e2), H.t) > 0.03 * H.L) pts.push(e1, e2); else pts.push(tip);
    out[side] = pts;
  }
  return { shape: out, bad };
}

// uporzadkowanie dowolnego wielokata klapki: [B przy zawiasie, ..., A przy zawiasie], czubek i glebokosc
export function canon(side, poly, quad) {
  const H = hingeOf(side, quad), d = (p) => dot(sub(p, H.a), H.n), s = (p) => dot(sub(p, H.a), H.t);
  const ds = poly.map(d), lo = Math.min(...ds), hi = Math.max(...ds), D = hi - lo || 1;
  const near = poly.map((p, i) => i).filter((i) => ds[i] < lo + 0.12 * D);
  const pick = near.length >= 2 ? near : poly.map((p, i) => i).sort((a, b) => ds[a] - ds[b]).slice(0, 2);
  // rog przy zawiasie: skrajny w bok, a z kilku skrajnych ten najblizej zawiasu (ramie lezy tuz nad nim)
  const smin = Math.min(...pick.map((i) => s(poly[i]))), smax = Math.max(...pick.map((i) => s(poly[i]))), tolS = 0.04 * (smax - smin);
  const low = (l) => l.reduce((a, b) => (ds[b] < ds[a] ? b : a)), ia = low(pick.filter((i) => s(poly[i]) <= smin + tolS)), ib = low(pick.filter((i) => s(poly[i]) >= smax - tolS));
  const A = poly[ia], B = poly[ib], ramiona = new Set([ia, ib]);
  const far = poly.filter((p) => d(p) > hi - 0.06 * D), l = far.reduce((a, b) => (s(b) < s(a) ? b : a)), r = far.reduce((a, b) => (s(b) > s(a) ? b : a));
  const rest = poly.filter((p, i) => !ramiona.has(i) && d(p) <= hi - 0.06 * D && d(p) > lo + 0.02 * D);
  const right = rest.filter((p) => s(p) > (s(A) + s(B)) / 2).sort((a, b) => d(a) - d(b)), left = rest.filter((p) => s(p) <= (s(A) + s(B)) / 2).sort((a, b) => d(b) - d(a));
  const flat = s(r) - s(l) > 0.03 * H.L, end = flat ? [r, l] : [mid(l, r)];
  return { A, B, end, tip: mid(l, r), poly: [A, B, ...right, ...end, ...left], right, left, flat, base: len(sub(B, A)) || 1, depth: d(mid(l, r)) - (d(A) + d(B)) / 2 };
}

// przeksztalcenie rzutowe z 4 par punktow: p -> q
export function homography(P, Q) {
  const M = [];
  for (let i = 0; i < 4; i++) { const [x, y] = P[i], [u, v] = Q[i]; M.push([x, y, 1, 0, 0, 0, -u * x, -u * y, u], [0, 0, 0, x, y, 1, -v * x, -v * y, v]); }
  for (let i = 0; i < 8; i++) {
    let k = i; for (let r = i + 1; r < 8; r++) if (Math.abs(M[r][i]) > Math.abs(M[k][i])) k = r;
    [M[i], M[k]] = [M[k], M[i]];
    for (let r = 0; r < 8; r++) if (r !== i) { const m = M[r][i] / M[i][i]; for (let c = i; c < 9; c++) M[r][c] -= m * M[i][c]; }
  }
  const a = M.map((r, i) => r[8] / r[i]);
  return ([x, y]) => { const z = a[6] * x + a[7] * y + 1; return [(a[0] * x + a[1] * y + a[2]) / z, (a[3] * x + a[4] * y + a[5]) / z]; };
}
const affine = (P, Q) => homography([...P, [P[1][0] + P[2][0] - P[0][0], P[1][1] + P[2][1] - P[0][1]]], [...Q, [Q[1][0] + Q[2][0] - Q[0][0], Q[1][1] + Q[2][1] - Q[0][1]]]);

// Naturalne proporcje rysunku: nic nie jest jeszcze dopasowywane do stolu.
// uv: u wzdluz zawiasu (-1..1, w prawo albo w gore), v od zawiasu (0) do czubka (1).
export function plan(shape) {
  const q = shape.srodek, w = (len(sub(q[1], q[0])) + len(sub(q[2], q[3]))) / 2, h = (len(sub(q[3], q[0])) + len(sub(q[2], q[1]))) / 2;
  const R = [[-1, 1], [1, 1], [1, -1], [-1, -1]], poly = { srodek: R }, to = { srodek: homography(R, q) }, nat = { ratio: w / h };
  for (const side of ['gora', 'dol', 'lewa', 'prawa']) {
    if (!shape[side]) continue;
    const k = canon(side, shape[side], q), up = side === 'lewa' || side === 'prawa' ? 1 : -1, Q = [[up, 0], [-up, 0], [0, 1]], P = [k.A, k.B, k.tip];
    const f = affine(P, Q);
    poly[side] = k.poly.map(f);
    to[side] = affine(Q, P);
    nat[side] = k.depth / k.base; // glebokosc w szerokosciach podstawy
  }
  return { poly, to, nat };
}
