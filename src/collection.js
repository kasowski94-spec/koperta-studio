// Kolekcja "Zielnik": osiem kompozycji roslinnych rysowanych krzywymi (wlasne projekty).
// Styl podaje hero (przod), gora (klapka zamykajaca) i tyl (boki + dol jako jeden ciagly rysunek). Uklad widoku, mm.
import { U, pol, disc, ring, line, closed, bez, poly, empty } from './geo.js';

const RAD = Math.PI / 180;
const ang = (a, b) => Math.atan2(b[1] - a[1], b[0] - a[0]) / RAD;
const at = (pts, t) => { const i = Math.min(pts.length - 2, Math.max(0, Math.floor(t * (pts.length - 1)))), k = t * (pts.length - 1) - i, a = pts[i], b = pts[i + 1]; return [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, ang(a, b)]; };
const MIN = 0.9;

// Scena: kazdy nowy element "lezy na wierzchu" i odcina spod siebie wczesniejsze (z waska szczelina).
class Scena {
  constructor(s = 1) { this.l = empty(); this.a = empty(); this.s = s; }
  w(v) { return Math.max(MIN, v * this.s); }
  put(e, halo = 0.75) {
    const o = e.sil && !e.sil.isEmpty() ? e.sil.offset(halo, 'Round') : null;
    if (o) { this.l = this.l.subtract(o); this.a = this.a.subtract(o); }
    if (e.ac) this.a = U([this.a, e.ink]); else this.l = U([this.l, e.ink]);
  }
  // element i jego lustrzane odbicie
  two(e, halo) { this.put(e, halo); this.put({ ink: e.ink.mirror([1, 0]), sil: e.sil && e.sil.mirror([1, 0]), ac: e.ac }, halo); }
  groszki(odst = 11.5, r = 1.05) {
    const z = U([this.l, this.a]).offset(odst * 0.36, 'Round'), d = [];
    for (let j = -5; j <= 5; j++) for (let i = -9; i <= 9; i++) d.push(disc([(i + (j & 1) / 2) * odst, j * odst * 0.866], r));
    this.l = U([this.l, ...d.filter((x) => x.intersect(z).isEmpty())]);
  }
  oddaj(ctx) {
    this.groszki(); if (!this.l.isEmpty()) ctx.add(this.l, false, true); if (!this.a.isEmpty()) ctx.add(this.a, true, true); }
}
const join = (...e) => ({ ink: U(e.map((x) => x.ink)), sil: U(e.map((x) => x.sil).filter(Boolean)), ac: e[0].ac });
const stack = (list, halo = 0.7) => { let ink = empty(), sil = []; for (const e of list) { ink = U([ink.subtract(e.sil.offset(halo, 'Round')), e.ink]); sil.push(e.sil); } return { ink, sil: U(sil) }; };
const move = (e, f) => ({ ink: f(e.ink), sil: e.sil && f(e.sil), ac: e.ac });

// ---------- lodygi i liscie ----------
function taper(pts, w0, w1) {
  const L = [], R = [], n = pts.length;
  pts.forEach((p, i) => { const a = ang(pts[Math.max(0, i - 1)], pts[Math.min(n - 1, i + 1)]), w = (w0 + (w1 - w0) * i / (n - 1)) / 2; L.push(pol(p, w, a + 90)); R.push(pol(p, w, a - 90)); });
  const g = U([poly([...L, ...R.reverse()]), disc(pts[n - 1], w1 / 2), disc(pts[0], w0 / 2)]);
  return { ink: g, sil: g };
}
// lisc: p nasada, a kierunek, L dlugosc, W szerokosc, k ugiecie (stopnie); typ: pelny, zylka, pol, lanca
function lisc(p, a, L, W, k = 0, typ = 'pol', w = 0.95) {
  const mid = [], n = 16; let q = [...p];
  for (let i = 0; i <= n; i++) { mid.push(q); q = pol(q, L / n, a - k / 2 + k * i / n); }
  const pro = (t) => W / 2 * Math.sin(Math.PI * Math.pow(t, 0.82)) ** 0.9 || 0;
  const side = (s, f = 1) => mid.map((m, i) => pol(m, pro(i / n) * f, at(mid, i / n)[2] + s * 90));
  const body = poly([...side(1), ...side(-1).reverse()]);
  if (typ === 'pelny' || W < 2.9) return { ink: body, sil: body };
  const rim = body.subtract(body.offset(-w, 'Round')), rib = (to, f, s) => line(side(s, f).slice(1, Math.round(n * to)), w * 0.95);
  const g = [rim, line(mid.slice(0, Math.round(n * 0.86)), w)];
  if (typ === 'pol') g.push(poly([...mid, ...side(1).reverse()]).offset(-0.02, 'Round'));
  if (typ === 'lanca' && W > 14) for (const s of [1, -1]) g.push(line(side(s, 0.48).slice(2, Math.round(n * 0.62)), MIN));
  if (typ === 'nerw') for (let i = 3; i < n - 3; i += 3) for (const s of [1, -1]) { const m = mid[i], e = pol(mid[i + 2], pro((i + 2) / n) * 0.92, at(mid, i / n)[2] + s * 90); g.push(line([m, e], MIN)); }
  return { ink: U(g).intersect(body), sil: body };
}
// galazka z liscmi: f(t, strona, i) -> lisc albo null
function galaz(pts, w0, w1, n, f, { od = 0.12, doo = 0.97, para = false } = {}) {
  const e = [taper(pts, w0, w1)];
  for (let i = 0; i < n; i++) { const t = od + (doo - od) * i / Math.max(1, n - 1), q = at(pts, t); for (const s of para ? [1, -1] : [i % 2 ? 1 : -1]) { const l = f(t, s, q, i); if (l) e.push(l); } }
  return join(...e);
}
const listki = (L0, L1, W0, W1, kat = 48, typ = 'pelny', ug = 18) => (t, s, q) => lisc([q[0], q[1]], q[2] + s * kat, L0 + (L1 - L0) * t, W0 + (W1 - W0) * t, -s * ug, typ);

// ---------- kwiaty ----------
function platek(c, r0, r1, a, sp, { fal = 0, k = 3, wc = 0, ost = 0.3, zyl = 0, w = 0.95, dno = 0.35 } = {}) {
  const p = [], n = 36;
  for (let i = 0; i <= n; i++) { const s = -1 + 2 * i / n, b = Math.abs(s); p.push(pol(c, r0 + (r1 - r0) * (1 - ost * b ** 2.6 - (b > 0.86 ? (b - 0.86) * 2.4 : 0)) + fal * Math.cos(k * Math.PI * s) - wc * Math.exp(-((s / 0.22) ** 2)), a + sp * s)); }
  p.push(pol(c, r0, a + sp * dno)); p.push(pol(c, r0, a - sp * dno));
  const sil = poly(p).offset(-0.8, 'Round').offset(0.8, 'Round'), g = [sil.subtract(sil.offset(-w, 'Round'))];
  for (let i = 0; i < zyl; i++) { const s = zyl === 1 ? 0 : -0.52 + 1.04 * i / (zyl - 1); g.push(line([pol(c, r0 + (r1 - r0) * 0.3, a + sp * s * 0.62), pol(c, r0 + (r1 - r0) * (0.72 - 0.12 * Math.abs(s)), a + sp * s)], MIN)); }
  return { ink: U(g).intersect(sil), sil };
}
function piwonia(c, R, rot = 0, pelna = R > 15) {
  const e = [], war = pelna ? [[1, 8, 30, 3], [0.76, 7, 33, 2], [0.53, 6, 38, 0]] : [[1, 7, 34, R > 10 ? 1 : 0], [0.64, 5, 44, 0]];
  war.forEach(([f, n, sp, z], j) => { for (const par of [0, 1]) for (let i = par; i < n; i += 2) e.push(platek(c, R * 0.1, R * f * (i % 3 ? 1 : 0.95), rot + 360 * i / n + j * 23, sp, { fal: R * 0.022, k: 3, wc: R * 0.05 * f, zyl: z, ost: 0.22 })); });
  const r = R * (pelna ? 0.3 : 0.34), g = [ring(c, r, 1)];
  if (r > 3.6) for (let i = 0; i < 3; i++) { const p = []; for (let k = 0; k <= 12; k++) p.push(pol(c, r * (0.66 - 0.3 * k / 12), rot + 120 * i + 11 * k)); g.push(line(p, MIN)); } else g.push(disc(c, r * 0.36));
  e.push({ ink: U(g), sil: disc(c, r + 0.5) });
  return { ...stack(e), ac: true };
}
function mak(c, R, rot = 0) {
  const e = [];
  for (const i of [0, 2, 1, 3]) e.push(platek(c, R * 0.1, R * (i % 2 ? 0.93 : 1), rot + 90 * i, 56, { fal: R * 0.03, k: 4, ost: 0.16, zyl: R > 13 ? 5 : R > 9 ? 3 : 0 }));
  const g = [ring(c, R * 0.17, 1.1)], n = R > 12 ? 14 : 9;
  for (let i = 0; i < n; i++) { const a = 360 * i / n + rot; g.push(disc(pol(c, R * 0.36, a), Math.max(0.62, R * 0.045))); }
  if (R > 10) for (let i = 0; i < 6; i++) g.push(line([c, pol(c, R * 0.17, 60 * i + rot)], MIN)); else g.push(disc(c, R * 0.06));
  const s = stack(e);
  return { ink: U([s.ink.subtract(disc(c, R * 0.43)), ...g]), sil: s.sil, ac: true };
}
function roza(c, R, rot = 90) {
  const e = [], big = R > 8.8;
  for (const i of [0, 2, 4, 1, 3]) e.push(platek(c, R * 0.1, R, rot + 72 * i, 41, { wc: R * 0.1, ost: 0.2, zyl: R > 12 ? 2 : 0, w: 1 }));
  const s = stack(e, 0.6), cl = big ? 0.47 : 0.34, g = [disc(c, Math.max(1, R * 0.13))];
  if (big) for (let i = 0; i < 10; i++) g.push(disc(pol(c, R * 0.33, 36 * i + rot), Math.max(0.6, R * 0.055)));
  return { ink: U([s.ink.subtract(disc(c, R * cl)), ...g]), sil: s.sil, ac: true };
}
// paczek z dzialkami kielicha
function pak(p, a, L, W = L * 0.55) {
  const b = lisc(p, a, L, W, 0, 'zylka'), d = [lisc(p, a + 24, L * 0.6, 1.7, -22, 'pelny'), lisc(p, a - 24, L * 0.6, 1.7, 22, 'pelny')];
  return { ink: U([b.ink, ...d.map((x) => x.ink)]), sil: U([b.sil, ...d.map((x) => x.sil)]), ac: true };
}
function lawenda(pts, n = 8, s = 1) {
  let len = 0; for (let i = 1; i < pts.length; i++) len += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
  const k = [], m = Math.max(4, Math.min(n - 1, 1 + Math.floor(len * 0.43 / (4.5 * s)))), pl = (p, a, L, W) => { const e = pol(p, L, a), q = pol(p, L * 0.58, a); return U([line([p, e], W * 0.62), disc(q, W / 2), disc(pol(p, L * 0.8, a), W * 0.42)]); };
  for (let i = 0; i < m; i++) {
    const t = i ? 0.55 + 0.43 * i / (m - 1) : 0.44, q = at(pts, t), f = s * (i ? 1.08 - 0.5 * (i / m) ** 1.6 : 0.8);
    for (const d of i && i < m - 1 ? [-82, -36, 36, 82] : [-60, 60]) k.push(pl([q[0], q[1]], q[2] + d, 3.7 * f, 1.9 * f));
  }
  const q = at(pts, 1); k.push(pl([q[0], q[1]], q[2], 3 * s, 1.8 * s));
  const g = U(k), st = taper(pts, 1.25, 0.95); return [{ ink: U([st.ink, g]), sil: U([st.sil, g]), ac: true }];
}
function dzwonek(p, r, a = -90) {
  const P = (x, y) => { const q = pol(p, y * r, a); return pol(q, x * r, a + 90); }, pts = [];
  for (let i = 0; i <= 12; i++) { const t = i / 12; pts.push(P(-0.2 - 0.62 * Math.sin(t * Math.PI / 2) - 0.16 * t ** 5, 1.7 * t ** 1.25)); }
  for (let j = 0; j < 3; j++) for (let i = 1; i < 6; i++) pts.push(P(-0.98 + (j + i / 6) * 1.96 / 3, 1.7 + 0.3 * Math.sin(Math.PI * i / 6)));
  for (let i = 12; i >= 0; i--) { const t = i / 12; pts.push(P(0.2 + 0.62 * Math.sin(t * Math.PI / 2) + 0.16 * t ** 5, 1.7 * t ** 1.25)); }
  const sil = poly(pts).offset(0.1, 'Round');
  return { ink: r < 1.75 ? sil : sil.subtract(sil.offset(-0.95, 'Round')), sil, ac: true };
}
// grono konwalii: dzwonki wisza po zewnetrznej stronie luku
function konwalia(pts, n, r0, r1) {
  const st = [taper(pts, 1.3, 0.95)], d = [];
  for (let i = 0; i < n; i++) { const t = 0.4 + 0.6 * i / (n - 1), q = at(pts, t), r = r0 + (r1 - r0) * i / (n - 1), x = Math.sign(pts[pts.length - 1][0] - pts[0][0]) || 1, e = [q[0] + x * r * 0.35, q[1] - r * 0.9 - 0.8]; st.push({ ink: line([q, [e[0], q[1] - 0.2], e], MIN), sil: line([q, e], MIN) }); d.push(dzwonek(e, r)); }
  return [join(...st), { ...join(...d), ac: true }];
}
function puch(p, a, s) { // nasionko dmuchawca
  const e = pol(p, 6.4 * s, a), g = [lisc(pol(p, -1.4 * s, a), a, 3.2 * s, 1.5, 0, 'pelny').ink, line([p, e], MIN)];
  for (let i = -3; i <= 3; i++) g.push(line([e, pol(e, 4.3 * s * (1 - 0.03 * i * i), a + i * 25)], MIN));
  const ink = U(g); return { ink, sil: ink };
}
function dmuchawiec(c, R) {
  const g = [ring(c, R * 0.12, 1.1)], sh = [[0.98, 20, 0], [0.63, 13, 8]];
  for (const [f, n, o] of sh) for (let i = 0; i < n; i++) {
    const a = 360 * i / n + o, e = pol(c, R * f * 0.78, a); g.push(line([pol(c, R * 0.14, a), e], MIN));
    for (const d of [-52, -18, 18, 52]) g.push(line([e, pol(e, R * 0.2 * (f > 0.9 ? 1 : 0.72), a + d)], MIN));
  }
  const ink = U(g); return { ink, sil: disc(c, R * 1.0), ac: true };
}
function eukaliptus(pts, n, r0, r1, w = 1.35) {
  let len = 0; for (let i = 1; i < pts.length; i++) len += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
  const e = [taper(pts, w, 0.95)], L = []; let d = len * 0.07, i = 0;
  while (d <= len) {
    const t = d / len, q = at(pts, t), r = r0 + (r1 - r0) * t;
    for (const s of [1, -1]) {
      const a = q[2] + s * 62, l = lisc(pol([q[0], q[1]], 0.5, a), a, r * 2.25, r * 1.85, -s * 10, 'pol', 0.9);
      // zaokraglony czubek: lisc eukaliptusa jest prawie okragly
      const sil = l.sil.offset(-r * 0.55, 'Round').offset(r * 0.55, 'Round'), rim = sil.subtract(sil.offset(-0.9, 'Round'));
      L.push({ ink: r * 1.85 < 2.9 ? sil : U([l.ink.intersect(sil), rim]), sil });
    }
    i++; d += r * 1.95 + 0.9;
  }
  L.push((() => { const q = at(pts, 1), g = lisc([q[0], q[1]], q[2], 2.6 * r1, 2.4, 0, 'pelny'); return g; })());
  const b = join(...e), l = stack(L, 0.6);
  return { ink: U([b.ink.subtract(U(L.map((x) => x.sil.offset(-0.3, 'Round')))), l.ink]), sil: U([b.sil, l.sil]) };
}
function powojnik(c, R, rot = 90) { // nocny kwiat: okragla korona z gwiazda
  const p = []; for (let i = 0; i < 100; i++) { const a = 3.6 * i; p.push(pol(c, R * (1 - 0.075 * Math.cos(5 * a * RAD) ** 2 * (Math.cos(5 * a * RAD) < 0 ? 1 : 0.2)), a + rot)); }
  const sil = poly(p), g = [sil.subtract(sil.offset(-1, 'Round'))];
  for (let i = 0; i < 5; i++) { const a = rot + 72 * i; g.push(lisc(pol(c, R * 0.2, a), a, R * 0.72, Math.min(2.7, R * 0.22), 0, 'pelny').ink); if (R > 9) g.push(line([pol(c, R * 0.52, a + 36), pol(c, R * 0.8, a + 36)], MIN)); }
  g.push(ring(c, Math.max(1.5, R * 0.16), 0.95));
  return { ink: U(g).intersect(sil), sil, ac: true };
}
function cma(c, s) { // cma widziana z gory, s = polowa rozpietosci
  const P = (x, y) => [c[0] + x * s, c[1] + y * s], half = (k) => {
    const gor = [...bez(P(k * 0.05, 0.1), P(k * 0.3, 0.55), P(k * 0.8, 0.72), P(k, 0.62)), ...bez(P(k, 0.62), P(k * 0.98, 0.3), P(k * 0.8, 0.06), P(k * 0.5, -0.04)), P(k * 0.05, 0)];
    const dol = [...bez(P(k * 0.05, 0.02), P(k * 0.35, 0.05), P(k * 0.66, -0.05), P(k * 0.62, -0.34)), ...bez(P(k * 0.62, -0.34), P(k * 0.5, -0.6), P(k * 0.24, -0.66), P(k * 0.05, -0.16))];
    const A = poly(gor), B = poly(dol), ob = (g) => g.subtract(g.offset(-1, 'Round'));
    const wz = U([ring(P(k * 0.66, 0.38), s * 0.1, 0.95), line([P(k * 0.14, 0.13), P(k * 0.5, 0.38)], MIN), line([P(k * 0.2, 0.05), P(k * 0.62, 0.17)], MIN)].concat([disc(P(k * 0.38, -0.3), Math.max(1, s * 0.07))]));
    return stack([{ ink: U([ob(B), wz.intersect(B)]), sil: B }, { ink: U([ob(A), wz.intersect(A)]), sil: A }], 0.6);
  };
  const b = lisc(P(0, 0.28), -90, s * 0.72, Math.max(2.2, s * 0.16), 0, 'pelny'), cz = [1, -1].map((k) => line(bez(P(k * 0.03, 0.26), P(k * 0.06, 0.45), P(k * 0.2, 0.5), P(k * 0.26, 0.66)), MIN));
  const e = stack([half(1), half(-1), b]);
  return { ink: U([e.ink, ...cz]), sil: U([e.sil, ...cz]), ac: true };
}
function gwiazdka(c, R) { const p = []; for (let i = 0; i < 4; i++) p.push(...bez(pol(c, R, 90 * i), pol(c, R * 0.16, 90 * i + 15), pol(c, R * 0.16, 90 * i + 75), pol(c, R, 90 * i + 90), 10).slice(0, -1)); const g = poly(p).offset(0.3, 'Round'); return { ink: g, sil: g, ac: true }; }
function ksiezyc(c, R, rot) { const sil = disc(c, R).subtract(disc(pol(c, R * 0.5, rot), R * 0.84)); return { ink: sil.subtract(sil.offset(-1.25, 'Round')), sil: disc(c, R) }; }
const kropka = (c, r = 1.05) => ({ ink: disc(c, r), sil: disc(c, r), ac: true });

// zbior pomocniczy: wolne miejsce na imiona w srodku przodu
export const POLE_NAPISU = { x: 0, y: 0, width: 88, size: 20 };
const styl = (o) => ({ field() {}, flap() {}, filler: (c) => disc(c, 1.05), groszek: 2, kolekcja: true, font: 'cormorant', edge: 'gladka', rozeta: 'platki', ...o, hero: wrap(o.hero), gora: wrap(o.gora), tyl: wrap(o.tyl) });
const wrap = (f) => (ctx) => { const S = new Scena(ctx.scale); f(S, ctx); S.oddaj(ctx); };

export const KOLEKCJA = {
  Z1: styl({
    nazwa: 'Lawenda', opis: 'smukłe kłosy i wąskie listki', barwy: ['#8f7fb5', '#f6f1e6', '#f6f1e6'], edge: 'kropki', rozeta: 'perly', font: 'vibes',
    hero(S, ctx) {
      const t = ctx.hasText;
      const K = t ? [[78, -42, 80, 0, 66, 26, 4], [68, -43, 70, -10, 60, 6, 18], [58, -43, 62, -22, 72, 14, 40], [46, -43, 48, -34, 60, -22, 0]] : [[6, -43, 8, -5, 7, 26, 4], [14, -43, 20, -8, 26, 18, 10], [22, -43, 34, -14, 44, 8, 20], [31, -43, 48, -20, 62, -2, 25], [42, -43, 60, -28, 77, -16, 30]];
      if (t) {
        for (const [x0, y0, x1, y1, x2, y2] of [[80, -43, 84, -10, 76, 38], [70, -43, 74, -14, 62, 40], [60, -43, 64, -22, 54, 20], [48, -43, 52, -34, 42, -14]]) for (const e of lawenda(bez([x0, y0], [x0, (y0 + y1) / 2], [x1, y1], [x2, y2 - 3]), 9, 1)) S.two(e);
        for (const [x0, a, L] of [[76, 62, 24], [66, 120, 22], [54, 60, 16], [44, 150, 20], [36, 20, 12]]) S.two(lisc([x0, -43], a, L, 2.5, 24, 'pelny'), 0.5);
        for (const [x, y, x2, y2] of [[42, 42, 12, 34], [44, 36, 6, 25]]) for (const e of lawenda(bez([x, y], [x - 12, y + 1], [x2 + 12, y2 + 5], [x2, y2]), 8, 0.8)) S.two(e);
        for (const [x, y, x2, y2] of [[34, -43, 8, -28]]) for (const e of lawenda(bez([x, y], [x - 8, y + 3], [x2 + 10, y2 - 6], [x2, y2]), 7, 0.85)) S.two(e);
        return;
      }
      for (const [x0, y0, x1, y1, x2, y2] of [[5, -43, 8, 0, 9, 38], [11, -43, 24, 0, 27, 36], [17, -43, 38, -6, 46, 30], [23, -43, 52, -16, 64, 22], [29, -43, 62, -28, 77, 6], [36, -43, 64, -38, 79, -18]]) for (const e of lawenda(bez([x0, y0], [x0 + 1, (y0 + y1) / 2], [x1, y1], [x2, y2 - 3]), 10, 1.12)) S.two(e);
      for (const [x0, a, L] of [[3, 82, 22], [14, 66, 30], [24, 44, 26], [34, 26, 24], [46, 12, 20]]) S.two(lisc([x0, -43], a, L, 2.6, 26, 'pelny'), 0.5);
      S.put(gal(bez([-15, -41], [-5, -36], [5, -36], [15, -41])), 0.6);
    },
    gora(S) {
      for (const [x0, y0, x1, y1, x2, y2] of [[4, 44, 6, 20, 7, -8], [12, 44, 16, 24, 20, -4], [21, 44, 28, 28, 34, 6], [31, 44, 40, 34, 48, 19], [42, 44, 52, 40, 62, 32]]) for (const e of lawenda(bez([x0, y0], [x0, (y0 + y1) / 2], [x1, y1], [x2, y2 + 3]), 8, 1)) S.two(e);
      for (const [x0, a, L] of [[9, -84, 16], [17, -70, 20], [27, -55, 20], [38, -38, 18], [54, -14, 14]]) S.two(lisc([x0, 44], a, L, 2.4, -20, 'pelny'), 0.5);
    },
    tyl(S) {
      for (const [x0, y0, x1, y1, x2, y2] of [[80, -45, 82, -10, 78, 26], [76, -45, 70, -14, 62, 8], [70, -45, 54, -24, 46, -8], [62, -45, 40, -36, 28, -26], [54, -46, 34, -44, 18, -42], [80, 42, 66, 36, 56, 26]]) for (const e of lawenda(bez([x0, y0], [x0 - 1, (y0 + y1) / 2], [x1, y1], [x2, y2]), 9, 1)) S.two(e);
      for (const [x0, y0, a, L] of [[78, -30, 112, 16], [70, -36, 138, 22], [58, -42, 158, 20], [82, -20, 96, 18]]) S.two(lisc([x0, y0], a, L, 2.4, 20, 'pelny'), 0.5);
      for (const e of lawenda(bez([0, -14], [6, -12], [18, -4], [26, 1]), 6, 0.8)) S.two(e);
    },
  }),
  Z2: styl({
    nazwa: 'Eukaliptus', opis: 'okrągłe liście w lekkim wieńcu', barwy: ['#a9bba3', '#fbf8f0', '#fbf8f0'], rozeta: 'koronka',
    hero(S, ctx) {
      const t = ctx.hasText;
      S.two(eukaliptus(bez([3, -35], [40, -40], [70, -30], [75, 4]), 9, 3.9, 2.8));
      S.two(eukaliptus(bez([76, 36], [50, 38], [26, 37], [6, 35]), 9, 3.5, 2.5));
      S.two(eukaliptus(bez([74, 27], [66, 22], [60, 14], [58, 2]), 6, 3.6, 2.3));
      S.two(galaz(bez([36, -25], [46, -22], [54, -17], [57, -6]), 1.1, 0.9, 8, listki(7, 4.5, 2.6, 2, 40)));
      if (!t) {
        for (const q of [[[2, -22], [17, -22], [25, -10], [24, 2]], [[24, 6], [22, 17], [13, 23], [3, 23]]]) S.two(eukaliptus(bez(...q), 6, 2.9, 2.2));
        S.two(galaz(bez([40, -12], [45, -2], [47, 8], [43, 22]), 1, 0.9, 7, listki(6, 4, 2.3, 1.9, 42)));
        S.put(roza([0, 0.5], 12));
      } else S.two(galaz(bez([34, -28], [24, -27], [14, -26], [6, -23]), 1, 0.9, 7, listki(6, 4, 2.3, 1.9, 42)));
    },
    gora(S) {
      S.two(eukaliptus(bez([2, 40], [30, 46], [52, 42], [68, 39]), 8, 4.6, 2.3));
      S.two(eukaliptus(bez([3, 36], [22, 32], [36, 22], [44, 15]), 6, 4.8, 2.4));
      S.two(eukaliptus(bez([2, 32], [10, 18], [20, 6], [27, 0]), 6, 4.8, 2.3));
      S.put(eukaliptus(bez([0, 34], [0, 20], [0, 5], [0, -8]), 6, 4.4, 2.2));
      S.put(roza([0, 37], 6.6, -90));
    },
    tyl(S) {
      S.two(eukaliptus(bez([82, -44], [84, -10], [80, 20], [70, 40]), 12, 4.6, 2.6));
      S.two(eukaliptus(bez([80, -44], [68, -20], [58, -6], [46, 2]), 8, 5, 2.4));
      S.two(eukaliptus(bez([76, -45], [52, -34], [34, -22], [20, -8]), 10, 4.8, 2.4));
      S.two(eukaliptus(bez([70, -46], [46, -45], [30, -44], [16, -42]), 7, 3.8, 2.2));
      S.two(galaz(bez([66, 20], [60, 16], [54, 12], [48, 11]), 1, 0.9, 5, listki(6, 4, 2.3, 1.9, 42)));
    },
  }),
  Z3: styl({
    nazwa: 'Konwalia', opis: 'dzwonki na łukach i szerokie liście', barwy: ['#f3efe4', '#b98b2f', '#b98b2f'], edge: 'falbanka', rozeta: 'perly', font: 'vibes',
    hero(S, ctx) {
      const t = ctx.hasText, K = (p, n, a, b) => { for (const e of konwalia(p, n, a, b)) S.two(e); };
      if (t) {
        S.two(lisc([79, -43], 100, 76, 13, 16, 'lanca')); S.two(lisc([70, -43], 128, 58, 11, -28, 'lanca'));
        K(bez([74, -43], [72, 10], [66, 44], [46, 34]), 6, 3.7, 2); K(bez([62, -43], [54, -24], [44, -22], [34, -28]), 4, 3.2, 1.9);
        S.two(lisc([58, -42], 176, 48, 6, -10, 'lanca')); K(bez([52, 42], [36, 43], [22, 42], [9, 38]), 5, 3, 1.9); return;
      }
      S.two(lisc([5, -43], 62, 74, 15, -30, 'lanca')); S.two(lisc([8, -43], 24, 74, 13, 16, 'lanca')); S.put(lisc([0, -43], 90, 56, 13, 0, 'lanca'));
      K(bez([5, -43], [10, 30], [22, 48], [38, 34]), 6, 4, 2.2); K(bez([8, -43], [36, -8], [58, 34], [77, 18]), 7, 4, 2.1);
      K(bez([12, -43], [44, -30], [62, -6], [78, -12]), 5, 3.6, 2); K(bez([1, 12], [2, 34], [6, 42], [15, 38]), 4, 2.9, 2);
    },
    gora(S) {
      const K = (p, n, a, b) => { for (const e of konwalia(p, n, a, b)) S.two(e); };
      S.two(lisc([3, 44], -58, 52, 10, 18, 'lanca')); S.two(lisc([7, 44], -20, 64, 9, 12, 'lanca')); S.put(lisc([0, 44], -90, 50, 10, 0, 'lanca'));
      K(bez([5, 44], [14, 36], [20, 24], [24, 8]), 5, 3.4, 2); K(bez([10, 44], [30, 40], [42, 30], [48, 22]), 5, 3.4, 2); K(bez([20, 45], [44, 46], [60, 42], [68, 41]), 4, 2.7, 1.8);
    },
    tyl(S) {
      const K = (p, n, a, b) => { for (const e of konwalia(p, n, a, b)) S.two(e); };
      S.two(lisc([83, -45], 98, 84, 12, 14, 'lanca')); S.two(lisc([80, -45], 132, 76, 13, 14, 'lanca')); S.two(lisc([76, -46], 166, 66, 9, 10, 'lanca'));
      K(bez([82, -45], [74, -6], [66, 18], [50, 8]), 6, 3.8, 2); K(bez([78, -45], [56, -22], [40, -8], [24, -12]), 6, 3.7, 2); K(bez([82, -10], [80, 20], [74, 34], [62, 32]), 4, 3.2, 2);
      S.two(galaz(bez([4, -10], [12, -6], [20, -2], [30, 0]), 1, 0.9, 6, listki(6, 4, 2.3, 1.9, 42)));
    },
  }),
  Z4: styl({
    nazwa: 'Dmuchawiec', opis: 'puch i nasionka niesione wiatrem', barwy: ['#1d2b4a', '#f7f5ee', '#f7f5ee'], edge: 'kropki', rozeta: 'promienie', font: 'poiret',
    hero(S, ctx) {
      const t = ctx.hasText;
      if (t) {
        S.put(taper(bez([-50, -43], [-54, -20], [-60, -4], [-60, 14]), 1.7, 1.2)); S.put(dmuchawiec([-60, 20], 22));
        for (const [x, y, a, s] of [[-28, 34, 40, 1], [-12, 27, 15, 0.9], [6, 36, 48, 1], [24, 28, 22, 0.9], [40, 36, 50, 1], [56, 22, 28, 1.05], [70, 32, 55, 1.1], [72, 4, 30, 1.05], [58, -14, 55, 0.95], [70, -32, 30, 1]]) S.put(puch([x, y], a, s));
        for (const [x, a, L] of [[-52, 148, 32], [-46, 32, 34], [-50, 112, 22], [-38, 12, 40]]) S.put(lisc([x, -42], a, L, 7, a > 90 ? 22 : -22, 'zylka'));
        S.put(taper(bez([16, -43], [20, -38], [26, -33], [32, -30]), 1.2, 0.95)); S.put(pak([32, -30], 30, 9)); S.put(lisc([14, -42], 10, 34, 6.4, 12, 'zylka'));
        return;
      }
      S.put(taper(bez([-22, -43], [-30, -20], [-44, -8], [-46, 6]), 1.8, 1.25)); S.put(dmuchawiec([-46, 12], 30));
      S.put(taper(bez([-14, -43], [-8, -30], [-2, -24], [0, -14]), 1.5, 1.1)); S.put(dmuchawiec([1, -8], 17));
      for (const [x, y, a, s] of [[-10, 24, 50, 1.1], [8, 30, 30, 1], [10, 12, 48, 1], [26, 20, 20, 1.1], [30, 36, 40, 0.9], [26, -2, 30, 1.15], [44, 6, 52, 1.1], [48, 26, 34, 1.2], [64, 14, 22, 1.1], [66, 34, 48, 1], [44, -14, 18, 1.1], [62, -8, 40, 1.2], [60, -28, 24, 1.1], [40, -32, 42, 1], [26, -20, 60, 0.95], [74, -36, 70, 0.9]]) S.put(puch([x, y], a, s));
      for (const [x, a, L] of [[-26, 158, 40], [-22, 128, 26], [-30, 176, 48], [-8, 24, 40], [-4, 6, 52]]) S.put(lisc([x, -42], a, L, 7.4, a > 90 ? -20 : 20, 'zylka'));
    },
    gora(S) {
      S.put(taper([[0, 45], [0, 39]], 1.5, 1.2)); S.put(dmuchawiec([0, 17], 24));
      for (const [x, y, a, s] of [[30, 30, -20, 1.1], [30, 14, -48, 1], [44, 40, 10, 0.95], [46, 26, -28, 1], [60, 39, -8, 0.95], [18, -6, -72, 0.9]]) S.two(puch([x, y], a, s));
    },
    tyl(S) {
      S.two(taper(bez([70, -46], [70, -36], [68, -30], [66, -24]), 1.6, 1.2)); S.two(dmuchawiec([64, -14], 19));
      for (const [x, y, a, s] of [[80, 10, 100, 1], [66, 12, 120, 1.1], [52, 8, 150, 1], [78, 28, 95, 1.1], [64, 28, 130, 0.9], [44, -4, 170, 0.95], [40, -20, 150, 1.05], [26, -34, 160, 1], [28, -10, 120, 1], [14, -6, 110, 0.9], [44, -36, 165, 1], [8, -44, 175, 0.9], [84, -38, 88, 0.95]]) S.two(puch([x, y], a, s));
    },
  }),
  Z5: styl({
    nazwa: 'Mak', opis: 'duże polne maki, pąki i trawy', barwy: ['#f4efe5', '#a61f2b', '#a61f2b'], edge: 'zygzak', rozeta: 'slonce',
    hero(S, ctx) {
      const t = ctx.hasText, traw = (x, a, L, k) => S.two(lisc([x, -43], a, L, 2.5, k, 'pelny'), 0.5);
      const pk = (p, b) => { S.two(taper(p, 1.2, 0.95)); const q = at(p, 1); S.two(pak([q[0], q[1]], q[2], b)); };
      if (t) {
        for (const [x, a, L, k] of [[80, 96, 46, 10], [72, 104, 40, 16], [60, 130, 24, 20], [44, 150, 26, 18], [30, 160, 22, 12]]) traw(x, a, L, k);
        S.two(taper(bez([72, -43], [70, -20], [64, 0], [62, 16]), 1.5, 1.1)); S.two(taper(bez([64, -43], [62, -36], [60, -32], [60, -30]), 1.4, 1.1));
        pk(bez([52, -43], [44, -36], [36, -34], [28, -28]), 9); pk(bez([66, 30], [52, 42], [36, 44], [24, 37]), 9); pk(bez([40, 42], [30, 36], [20, 30], [12, 27]), 7);
        S.two(mak([62, 20], 19, 20)); S.two(mak([61, -24], 13.5, 50)); return;
      }
      for (const [x, a, L, k] of [[6, 88, 34, 10], [16, 60, 44, -20], [30, 44, 50, -24], [40, 24, 44, 10], [56, 10, 28, 20], [22, 96, 26, 30], [70, 70, 30, -16]]) traw(x, a, L, k);
      S.two(taper(bez([10, -43], [22, -26], [38, -10], [46, 4]), 1.6, 1.1)); S.two(taper(bez([20, -43], [40, -36], [56, -30], [66, -24]), 1.5, 1.1)); S.put(taper([[0, -43], [0, -4]], 1.8, 1.2));
      pk(bez([14, -43], [30, -10], [66, 0], [72, 24]), 11); pk(bez([6, -43], [18, 10], [22, 30], [30, 37]), 9); pk(bez([30, -42], [34, -30], [36, -24], [30, -16]), 8);
      S.two(mak([50, 13], 18.5, 25)); S.two(mak([67, -22], 13.5, 60)); S.put(mak([0, 9], 26, 45));
    },
    gora(S) {
      for (const [x, a, L, k] of [[14, -40, 50, -14], [20, -20, 52, -10], [6, -70, 34, 10]]) S.two(lisc([x, 44], a, L, 2.5, k, 'pelny'), 0.5);
      for (const [p, b] of [[bez([10, 44], [24, 30], [30, 16], [28, 6]), 9], [bez([20, 44], [48, 44], [58, 42], [64, 39]), 8], [bez([8, 44], [12, 20], [14, 4], [10, -5]), 7]]) { S.two(taper(p, 1.2, 0.95)); const q = at(p, 1); S.two(pak([q[0], q[1]], q[2], b)); }
      S.two(mak([38, 29], 12.5, 20)); S.put(mak([0, 24], 19, 45));
    },
    tyl(S) {
      for (const [x, y, a, L, k] of [[82, -44, 94, 60, 8], [76, -45, 110, 50, 14], [72, -46, 140, 56, 10], [64, -46, 160, 56, 8], [84, -10, 100, 44, 20], [40, -46, 168, 30, 10]]) S.two(lisc([x, y], a, L, 2.5, k, 'pelny'), 0.5);
      for (const [p, b] of [[bez([74, -46], [56, -30], [46, -20], [38, -4]), 9], [bez([60, -46], [40, -44], [28, -38], [18, -42]), 8], [bez([80, -30], [78, 10], [72, 24], [62, 28]), 9]]) { S.two(taper(p, 1.25, 0.95)); const q = at(p, 1); S.two(pak([q[0], q[1]], q[2], b)); }
      S.two(mak([66, -24], 17.5, 10)); S.two(mak([66, 8], 12.5, 40)); S.two(mak([34, -27], 11.5, 30));
    },
  }),
  Z6: styl({
    nazwa: 'Piwonia', opis: 'pełne kwiaty, pąki i żyłkowane liście', barwy: ['#e9c3c4', '#fbf6ea', '#fbf6ea'], edge: 'falbanka', rozeta: 'platki', font: 'vibes',
    hero(S, ctx) {
      const t = ctx.hasText, L = (x, y, a, l, w, k = 14, ty = 'nerw') => S.two(lisc([x, y], a, l, w, k, ty)), g = (p, n, o = listki(8, 5, 3, 2.2, 44)) => S.two(galaz(p, 1.3, 0.95, n, o));
      if (t) {
        g(bez([50, -36], [34, -42], [18, -38], [5, -33]), 9); g(bez([46, 36], [32, 44], [18, 40], [5, 35]), 9); g(bez([74, 8], [82, 18], [80, 32], [74, 42]), 7);
        for (const a of [[64, 20, 150, 24, 9], [64, 22, 110, 24, 9], [66, 20, 28, 24, 9], [70, 10, 70, 32, 9], [60, -22, 172, 26, 9], [58, -28, 205, 26, 9], [64, -26, 320, 24, 9], [66, -14, 20, 20, 9], [52, 2, 160, 14, 6], [54, -4, 200, 14, 6]]) L(...a);
        S.two(pak([40, 24], 168, 11, 6)); S.two(pak([38, -28], 176, 10, 6)); S.two(piwonia([62, -22], 15.5, 20)); S.two(piwonia([62, 18], 19.5, 5)); return;
      }
      g(bez([26, -14], [44, -30], [60, -40], [78, -38]), 12); g(bez([26, 16], [44, 34], [60, 42], [78, 38]), 12); g(bez([8, -26], [14, -38], [26, -42], [40, -41]), 8); g(bez([8, 26], [14, 38], [26, 42], [40, 41]), 8); g(bez([62, 0], [72, 2], [76, -2], [82, 0]), 5);
      for (const a of [[20, 14, 42, 30, 11], [22, 8, 20, 30, 11, -10], [20, -14, -42, 30, 11, -14], [22, -8, -20, 30, 11, 10], [6, 22, 74, 24, 10], [6, -22, -74, 24, 10, -14], [54, 14, 62, 28, 10], [54, -14, -62, 28, 10, -14], [62, 12, 28, 22, 9], [62, -12, -28, 22, 9, -14]]) L(...a);
      S.two(pak([40, 26], 50, 12, 7)); S.two(pak([40, -26], -50, 12, 7)); S.two(piwonia([56, 0], 17, 12)); S.put(piwonia([0, 0], 27.5, 0));
    },
    gora(S) {
      const L = (x, y, a, l, w, k = 14) => S.two(lisc([x, y], a, l, w, k, 'nerw'));
      for (const p of [bez([14, 38], [34, 46], [52, 42], [70, 41]), bez([14, 14], [22, 6], [26, 2], [28, -2]), bez([24, 24], [40, 24], [46, 20], [52, 20])]) S.two(galaz(p, 1.25, 0.95, 9, listki(8, 5, 3, 2.2, 44)));
      for (const a of [[12, 34, 12, 30, 9, -10], [12, 28, -12, 32, 10, 8], [10, 18, -42, 28, 10, 8], [4, 12, -72, 24, 9, 8], [44, 34, -12, 20, 8, 6]]) L(...a);
      S.put(pak([0, 6], -90, 12, 7)); S.two(piwonia([42, 33], 11, 0)); S.put(piwonia([0, 23], 20.5, 90));
    },
    tyl(S) {
      const L = (x, y, a, l, w, k = 14) => S.two(lisc([x, y], a, l, w, k, 'nerw'));
      for (const p of [bez([80, -10], [85, 10], [82, 28], [74, 42]), bez([48, -40], [34, -46], [24, -44], [12, -42]), bez([54, -18], [44, -12], [34, -6], [22, -4]), bez([64, 20], [58, 26], [54, 22], [46, 14]), bez([82, -44], [84, -30], [84, -20], [83, -10])]) S.two(galaz(p, 1.3, 0.95, 10, listki(8, 5, 3, 2.2, 44)));
      for (const a of [[60, -34, 190, 30, 10], [56, -28, 160, 34, 11], [58, -20, 130, 28, 10], [70, -12, 96, 28, 10], [76, -36, 300, 14, 7], [60, 12, 190, 22, 8], [70, 14, 60, 22, 8], [34, -28, 200, 20, 8], [34, -26, 150, 20, 8]]) L(...a);
      S.two(piwonia([36, -27], 11, 10)); S.two(piwonia([66, 7], 12, 30)); S.two(piwonia([65, -25], 18.5, 0));
    },
  }),
  Z7: styl({
    nazwa: 'Dzika róża', opis: 'serce z gałęzi dzikiej róży', barwy: ['#f1d3d3', '#8c1d33', '#8c1d33'], edge: 'falbanka', rozeta: 'platki', font: 'vibes',
    hero(S, ctx) {
      const t = ctx.hasText, gr = (p, n, a = 9, b = 6) => S.two(galaz(p, 1.5, 1, n, listki(a, b, 4.6, 3.2, 50, 'pol'))), ow = (x, y, a) => S.two(pak([x, y], a, 7.5, 4.6));
      const dx = t ? 0 : 0, serce = [...bez([0, -40], [30, -22], [50, 2], [40, 24], 20), ...bez([40, 24], [32, 42], [6, 42], [0, 20], 20).slice(1)];
      if (!t) { gr(serce, 20, 7.5, 6.5); gr(bez([46, -12], [60, -20], [70, -30], [79, -40]), 9); gr(bez([46, 10], [62, 8], [74, 18], [79, 38]), 10); gr(bez([24, -30], [40, -40], [54, -42], [66, -41]), 7, 8, 5); gr(bez([62, -2], [70, -4], [76, -6], [82, -14]), 5, 7, 5); gr(bez([48, 30], [56, 40], [62, 42], [70, 42]), 5, 7, 5);
        gr(bez([0, -22], [8, -16], [20, 0], [22, 14]), 6, 7, 5); S.put(taper([[0, -24], [0, -10]], 1.4, 1.1)); }
      else { gr(bez([6, -38], [40, -44], [76, -34], [76, 0]), 17); gr(bez([76, 0], [78, 34], [40, 46], [6, 36]), 17); gr(bez([72, -12], [62, -16], [56, -22], [40, -24]), 6, 7, 5); gr(bez([72, 12], [64, 16], [58, 22], [44, 24]), 6, 7, 5); ow(36, -25, 176); ow(40, 25, 176); ow(60, 0, 180); }
      if (!t) { ow(58, 24, 40); ow(57, -30, -20); ow(22, 15, 80); S.two(roza([64, 6], 11, 80)); S.two(roza([66, -24], 8.5, 60)); S.two(roza([39, 24], 11.5, 50)); S.two(roza([35, -10], 10, 110)); S.two(roza([17, -28], 8.5, 200)); S.put(roza([0, 0], 13.5)); S.put(roza([0, 27], 7.5, -90)); }
      else { S.two(roza([74, 0], 10, 60)); S.two(roza([60, -32], 12, 100)); S.two(roza([60, 32], 12, 20)); S.two(roza([26, -37], 8, 50)); S.two(roza([26, 37], 8, 10)); S.put(roza([0, -35], 9.5)); S.put(roza([0, 34], 9.5, -90)); }
    },
    gora(S) {
      const gr = (p, n, a = 8, b = 5.5) => S.two(galaz(p, 1.4, 1, n, listki(a, b, 4.4, 3.1, 50, 'pol')));
      gr(bez([4, 38], [30, 46], [52, 42], [70, 41]), 12); gr(bez([6, 30], [24, 24], [40, 24], [54, 22]), 10); gr(bez([4, 20], [14, 10], [22, 4], [29, 0]), 7); S.put(galaz(bez([0, 20], [0, 8], [0, 0], [0, -8]), 1.3, 1, 5, listki(7, 5, 4, 3, 50, 'pol'), { para: true }));
      S.two(roza([48, 33], 9, 30)); S.two(roza([26, 27], 10, 80)); S.two(roza([19, 6], 8, 20)); S.put(roza([0, 27], 14, -90));
    },
    tyl(S) {
      const gr = (p, n, a = 8.5, b = 5.5) => S.two(galaz(p, 1.5, 1, n, listki(a, b, 4.5, 3.1, 50, 'pol'))), ow = (x, y, a) => S.two(pak([x, y], a, 7.5, 4.6));
      gr(bez([78, -46], [86, -10], [84, 18], [72, 42]), 17); gr(bez([78, -44], [62, -20], [56, -4], [42, 2]), 13); gr(bez([74, -46], [50, -34], [30, -20], [18, -6]), 14); gr(bez([68, -46], [44, -46], [30, -46], [12, -42]), 11, 7.5, 5); gr(bez([78, 6], [70, 14], [62, 20], [52, 14]), 7, 7, 5);
      ow(52, 13, 200); ow(20, -8, 120); S.two(roza([72, -30], 13, 40)); S.two(roza([76, 6], 9.5, 80)); S.two(roza([56, -8], 10, 10)); S.two(roza([45, -32], 10.5, 60)); S.two(roza([24, -42], 6.5, 90)); S.two(roza([70, 30], 7.5, 90));
    },
  }),
  Z8: styl({
    nazwa: 'Nocny ogród', opis: 'ćmy, księżyc i kwiaty otwierane nocą', barwy: ['#14161f', '#d9ae4a', '#d9ae4a'], edge: 'kropki', rozeta: 'promienie',
    hero(S, ctx) {
      const t = ctx.hasText, gr = (p, n, a = 9, b = 5.5) => S.two(galaz(p, 1.4, 0.95, n, listki(a, b, 4.8, 3.1, 52, 'pol')));
      if (t) {
        gr(bez([4, -40], [34, -45], [66, -42], [74, -10]), 14); gr(bez([78, -6], [82, 16], [74, 34], [58, 40]), 9); gr(bez([64, -20], [54, -18], [48, -22], [38, -25]), 6, 7, 5);
        for (const [x, y, r] of [[40, 36, 3.6], [52, 26, 2.6], [28, 26, 3], [54, 4, 3.4], [22, -27, 2.8]]) S.two(gwiazdka([x, y], r)); for (const [x, y] of [[34, 30], [46, 33], [56, -6], [60, 12], [32, 42], [20, 35], [14, -28], [8, -26]]) S.two(kropka([x, y]));
        S.two(powojnik([68, 24], 12, 70)); S.two(powojnik([70, -12], 10, 90)); S.two(powojnik([46, -36], 9, 90)); S.two(powojnik([20, -39], 6, 90)); S.put(cma([0, 33], 17)); return;
      }
      gr(bez([0, -41], [30, -44], [64, -44], [78, -22]), 15); gr(bez([78, -20], [84, 6], [80, 28], [66, 41]), 13); gr(bez([60, -34], [50, -22], [44, -16], [36, -14]), 7, 8, 5); gr(bez([76, 4], [66, 4], [58, 0], [50, 2]), 6, 8, 5); gr(bez([70, 38], [56, 43], [44, 42], [32, 41]), 8, 8, 5);
      S.put(ksiezyc([0, 32], 11.5, 90)); for (const [x, y, r] of [[28, 30, 4.4], [40, 22, 3.4], [50, 32, 3], [38, 8, 3], [22, 42, 2.6], [26, -24, 3.4], [52, 14, 3.4]]) S.two(gwiazdka([x, y], r)); for (const [x, y] of [[33, 35], [34, 25], [46, 25], [44, 15], [23, 36], [18, -27], [34, -24], [8, -27], [43, 36], [57, 24], [32, 15]]) S.two(kropka([x, y]));
      S.two(powojnik([68, 16], 11.5, 100)); S.two(powojnik([72, -18], 9.5, 70)); S.two(powojnik([52, -32], 12, 90)); S.two(powojnik([26, -37], 7.2, 90)); S.put(powojnik([0, -36], 8.5, 90)); S.put(cma([0, -3], 31));
    },
    gora(S) {
      const gr = (p, n, a = 8, b = 5) => S.two(galaz(p, 1.35, 0.95, n, listki(a, b, 4.6, 3, 52, 'pol')));
      gr(bez([4, 42], [30, 46], [54, 43], [70, 41]), 12); gr(bez([10, 2], [22, 2], [28, 10], [40, 14]), 7);
      for (const [x, y, r] of [[30, 20, 3.4], [40, 29, 3.4], [56, 31, 3], [18, -6, 3], [0, 0, 4]]) S.two(gwiazdka([x, y], r)); for (const [x, y] of [[34, 26], [48, 26], [24, 14], [47, 20], [9, -6], [25, 1]]) S.two(kropka([x, y]));
      S.two(powojnik([46, 38], 7.4, -90)); S.two(powojnik([22, 9], 7, -90)); S.put(ksiezyc([0, 38], 7.5, 90)); S.put(cma([0, 14], 23));
    },
    tyl(S) {
      const gr = (p, n, a = 8.5, b = 5.5) => S.two(galaz(p, 1.4, 0.95, n, listki(a, b, 4.8, 3.1, 52, 'pol')));
      gr(bez([80, -46], [86, -10], [84, 18], [70, 42]), 16); gr(bez([78, -45], [60, -24], [50, -10], [40, 2]), 12); gr(bez([70, -46], [46, -42], [30, -32], [18, -8]), 13); gr(bez([64, -47], [44, -47], [30, -46], [14, -43]), 9, 7, 5);
      for (const [x, y, r] of [[60, 14, 3.6], [52, 6, 2.8], [30, -12, 3.2], [66, 24, 3]]) S.two(gwiazdka([x, y], r)); for (const [x, y] of [[56, 10], [64, 18], [36, -8], [26, -4], [8, -8], [46, 1], [60, 22]]) S.two(kropka([x, y]));
      S.two(powojnik([72, -32], 12.5, 60)); S.two(powojnik([78, 2], 9, 90)); S.two(powojnik([55, -12], 10, 120)); S.two(powojnik([42, -38], 9.5, 90)); S.two(powojnik([76, 28], 7, 90)); S.two(powojnik([20, -41], 6, 90));
    },
  }),
};
function gal(p) { return galaz(p, 1, 0.9, 9, listki(5, 4, 2.2, 1.9, 42)); }
