// Style: hero (bohater przodu), field (wzor powtarzalny: gestosc, kat), flap (akcent klapki), edge (obrzeze)
// ctx: {add(g, akcent, trim), w(szer), R(), dens, ang, seed, motif, hasText, texts}
import { U, pol, disc, ring, line, closed, arc, bez, poly, almond } from './geo.js';
import { KOLEKCJA } from './collection.js';
import { MOTIFS, spark, moon, blob, bow, coupe, leaf } from './motifs.js';

// punkty siatki obroconej o kat (rzedy przesuniete o pol kroku)
function lattice(ctx, step, box, fn, rowK = 0.87) {
  const [x0, y0, x1, y1] = box, cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, D = Math.hypot(x1 - x0, y1 - y0) / 2;
  const s = Math.sin(ctx.ang * Math.PI / 180), c = Math.cos(ctx.ang * Math.PI / 180), n = Math.ceil(D / (step * rowK)) + 1;
  for (let j = -n; j <= n; j++) {
    const m = Math.ceil(D / step) + 1;
    for (let i = -m; i <= m; i++) {
      const u = (i + (j & 1 ? 0.5 : 0)) * step, v = j * step * rowK;
      const x = cx + u * c - v * s, y = cy + u * s + v * c;
      if (x > x0 - step && x < x1 + step && y > y0 - step && y < y1 + step) fn([x, y], i, j);
    }
  }
}

function waves(ctx, box, base, amp, lam, grade) {
  const [x0, y0, x1, y1] = box, cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, D = Math.hypot(x1 - x0, y1 - y0) / 2;
  const s = Math.sin(ctx.ang * Math.PI / 180), c = Math.cos(ctx.ang * Math.PI / 180), step = base / ctx.dens;
  let i = 0;
  for (let v = -D; v <= D; v += step, i++) {
    const pts = [];
    for (let u = -D; u <= D; u += 2) {
      const vv = v + amp * Math.sin(u / lam + i * 1.9) + 0.3 * amp * Math.sin(u / (lam * 0.43) + i * 3.1);
      pts.push([cx + u * c - vv * s, cy + u * s + vv * c]);
    }
    const g = grade ? 2.2 - 1.2 * (v + D) / (2 * D) : 1.3;
    ctx.add(line(pts, ctx.w(g)), i % 2 === 0, true);
  }
}

export const STYLES = {
  A: {
    filler: (c, r, w, a, i) => U([arc([c[0], c[1] - r * 0.4], r, 20, 160, w), arc([c[0], c[1] - r * 0.4], r * 0.5, 20, 160, w), disc([c[0], c[1] - r * 0.4], w * 0.9)]),
    nazwa: 'Art Deco', font: 'poiret', opis: 'schodkowy portal, słońce, wachlarze', rozeta: 'promienie', edge: 'prazki',
    barwy: ['#1f2a44', '#f1ece0', '#d9ad4c'],
    field(ctx, box) {
      lattice(ctx, 15 / ctx.dens, box, (p) => {
        const r = 6.7 / ctx.dens, a = 90 + ctx.ang, b = pol(p, r * 0.5, a + 180);
        ctx.add(arc(b, r, a - 75, a + 75, ctx.w(1.2)), false);
        ctx.add(arc(b, r * 0.62, a - 75, a + 75, ctx.w(0.9)), true);
        ctx.add(U([disc(b, ctx.w(1.2) * 0.8), line([b, pol(b, r, a)], ctx.w(0.9))]), false);
      });
    },
    hero(ctx) {
      for (const [d, w, ac] of [[0, 1.4, false], [3.8, 0.9, true]]) {
        const x = 44 - d, t = 40 - d, b = -40 + d;
        ctx.add(closed([[-x, b], [-x, t - 17], [-x + 7, t - 17], [-x + 7, t - 8], [-x + 15, t - 8], [-x + 15, t], [x - 15, t], [x - 15, t - 8], [x - 7, t - 8], [x - 7, t - 17], [x, t - 17], [x, b]], ctx.w(w)), ac);
      }
      const o = ctx.hasText ? [0, 0] : [0, -20], r0 = ctx.hasText ? 8 : 15, L = ctx.hasText ? 17 : 30, n = Math.round(15 * ctx.dens);
      for (let i = 0; i < n; i++) {
        const a = 18 + 144 * i / (n - 1), d = i % 2 === 0, l = L * (d ? 1 : 0.64);
        ctx.add(line([pol(o, r0, a), pol(o, r0 + l, a)], ctx.w(d ? 1.5 : 1.0)), !d);
        if (d) ctx.add(disc(pol(o, r0 + l + 2.6, a), 1.1), true);
      }
      ctx.add(arc(o, r0 - 3, 0, 180, ctx.w(1.2)), true);
      if (!ctx.hasText) for (const [r, w, ac] of [[12, 1.3, false], [8, 0.9, true]]) ctx.add(arc([0, -34], r, 0, 180, ctx.w(w)), ac);
      ctx.add(line([[-24, -32], [24, -32]], ctx.w(0.9)), true);
    },
    flap(ctx, p) { // p: {c, name, u}
      const c = p.c;
      for (const [r, w, ac] of [[14, 1.3, false], [9.5, 0.9, true], [5, 1.3, false]]) ctx.add(arc([c[0], c[1] - 6], r, 0, 180, ctx.w(w)), ac);
      for (let i = 0; i < 7; i++) ctx.add(line([pol([c[0], c[1] - 6], 5, 30 * i), pol([c[0], c[1] - 6], 14, 30 * i)], ctx.w(0.9)), false);
    },
  },
  B: {
    filler: (c, r, w, a, i) => i % 2 ? ring(c, r * 0.45, w) : spark(c, r * 1.05, 1),
    nazwa: 'Nocne niebo', font: 'cormorant', opis: 'księżyc, iskry, gwiezdny pył', rozeta: 'perly', edge: 'kropki',
    barwy: ['#0b1230', '#eef0f8', '#e9c56b'],
    field(ctx, box) {
      lattice(ctx, 12.5 / ctx.dens, box, (p) => {
        const q = [p[0] + (ctx.R() - 0.5) * 4, p[1] + (ctx.R() - 0.5) * 4], k = ctx.R();
        if (k < 0.34) ctx.add(spark(q, (3.6 + ctx.R() * 2.6), ctx.scale), k < 0.14);
        else if (k < 0.5) ctx.add(ring(q, 2.1, ctx.w(1.0)), true);
        else { ctx.add(disc(q, ctx.w(1.25)), k > 0.85); ctx.add(disc([q[0] + 4.2, q[1] + 2.4], ctx.w(0.9) * 0.9), false); }
      });
    },
    hero(ctx) {
      if (ctx.hasText) { ctx.add(moon([0, 18], 18, 40 + ctx.ang, ctx.scale), false); ctx.add(spark([8, 22], 6.5, ctx.scale), true); }
      else { ctx.add(moon([-6, 0], 29, 30 + ctx.ang, ctx.scale * 1.3), false); ctx.add(spark([10, 9], 12, ctx.scale), true); ctx.add(spark([3, -11], 5, ctx.scale), false); }
      for (const [R, a0, a1, n] of [[33, 135, 225, 13], [33, -45, 45, 13], [40, 150, 210, 9], [40, -30, 30, 9]]) {
        const c = [0, ctx.hasText ? 12 : 0];
        for (let i = 0; i < n; i++) ctx.add(disc(pol(c, R, a0 + (a1 - a0) * i / (n - 1)), (1.4 - 0.55 * Math.abs(2 * i / (n - 1) - 1)) * Math.max(0.8, ctx.scale)), i % 2 === 1);
      }
    },
    flap(ctx, p) { ctx.add(spark(p.c, 10, ctx.scale), false); ctx.add(ring(p.c, 12.5, ctx.w(0.9)), true); },
  },
  C: {
    filler: (c, r, w, a, i) => MOTIFS.serce.f(c, r * 0.8, 90 + a, w),
    nazwa: 'Kokarda', font: 'vibes', opis: 'satynowa kokarda, falbanki, serduszka', rozeta: 'platki', edge: 'falbanka',
    barwy: ['#f6e9e4', '#8a2f45', '#c9a24b'],
    field(ctx, box) {
      lattice(ctx, 13.5 / ctx.dens, box, (p, i, j) => {
        if ((i + j) % 2 === 0) ctx.add(MOTIFS.serce.f(p, 3.6 / Math.sqrt(ctx.dens), 90 + ctx.ang, ctx.w(1.0)), false);
        else { ctx.add(ring(p, 1.9, ctx.w(1.0)), false); for (let k = 0; k < 4; k++) ctx.add(disc(pol(p, 4.2, 90 * k + 45 + ctx.ang), ctx.w(1.0) * 0.85), true); }
      });
    },
    hero(ctx) {
      ctx.add(bow(ctx.hasText ? [0, 22] : [0, 8], ctx.hasText ? 27 : 37, ctx.w(1.25), 90), false);
      for (const f of [1, -1]) {
        const p = bez([f * 30, -36], [f * 46, -28], [f * 60, -30], [f * 66, -14]);
        for (let i = 0; i < 9; i++) ctx.add(disc(p[Math.round(i * (p.length - 1) / 8)], 1.1 + 0.07 * i), i % 2 === 1);
      }
    },
    flap(ctx, p) { ctx.add(bow(p.c, 13, ctx.w(1.15), 90), false); },
  },
  D: {
    filler: (c, r, w, a, i) => U([ring(c, r * 0.68, w), disc([c[0] + r * 0.85, c[1] + r * 0.75], w * 0.8)]),
    nazwa: 'Fale', font: 'poiret', opis: 'morska toń, bąbelki, smugi światła', rozeta: 'muszla', edge: 'gladka',
    barwy: ['#0a2740', '#e9f6f4', '#2fb3c2'],
    field(ctx, box) {
      waves(ctx, box, 8.6, 3.4, 16, true);
    },
    hero(ctx) {
      const c = [0, ctx.hasText ? 14 : -6], R = ctx.hasText ? 17 : 28;
      for (let i = 0; i < 11; i++) { const a = 10 + 16 * i; ctx.add(line([pol(c, R * 0.28, a), pol(c, R, a)], ctx.w(1.0)), i % 2 === 1); ctx.add(arc(pol(c, R * 0.985, a), R * 0.14, a - 95, a + 95, ctx.w(1.2)), false); }
      ctx.add(arc(c, R * 0.28, 0, 180, ctx.w(1.6)), false);
      ctx.add(line([[c[0] - R, c[1]], [c[0] + R, c[1]]], ctx.w(1.4)), true);
    },
    flap(ctx, p) { let y = p.c[1] - 12, r = 1.4; for (let i = 0; i < 4; i++) { ctx.add(ring([p.c[0] + 3 * Math.sin(i * 1.7), y], r, ctx.w(0.95)), i % 2 === 1); y += 2 * r + 3; r += 0.8; } },
  },
  E: {
    filler: (c, r, w, a, i) => U([ring(c, r * 0.75, w), disc(c, w * 1.1)]),
    nazwa: 'Geometria', font: 'poiret', opis: 'koła, łuki i trójkąty w duchu Bauhausu', rozeta: 'perly', edge: 'kropki',
    barwy: ['#f1ead9', '#1c2a52', '#c4572e'],
    field(ctx, box) {
      lattice(ctx, 14 / ctx.dens, box, (p) => {
        const k = Math.floor(ctx.R() * 5), a = ctx.ang + 90 * Math.floor(ctx.R() * 4), r = 5.6 / Math.sqrt(ctx.dens), ac = ctx.R() < 0.4;
        if (k === 0) ctx.add(U([ring(p, r, ctx.w(1.2)), disc(p, ctx.w(1.4))]), ac);
        else if (k === 1) ctx.add(U([arc(p, r, a, a + 180, ctx.w(1.4)), arc(p, r * 0.5, a, a + 180, ctx.w(0.9))]), ac);
        else if (k === 2) ctx.add(closed([pol(p, r, a), pol(p, r, a + 120), pol(p, r, a + 240)], ctx.w(1.2)), ac);
        else if (k === 3) { for (let i = -1; i <= 1; i++) ctx.add(disc(pol(p, i * 4, a), ctx.w(1.2)), ac); }
        else ctx.add(U([arc(pol(p, r, a + 180), r * 2, a - 30, a + 30, ctx.w(1.2)), arc(pol(p, r, a + 180), r * 1.3, a - 40, a + 40, ctx.w(0.9))]), ac);
      }, 1);
    },
    hero(ctx) {
      const c = [0, ctx.hasText ? 8 : 0];
      for (const [r, w, ac] of [[30, 1.8, false], [22, 0.9, true], [13, 1.4, false]]) ctx.add(arc([c[0], c[1] - (ctx.hasText ? 0 : 12)], r, 0, 180, ctx.w(w)), ac);
      if (!ctx.hasText) { ctx.add(arc([0, -12], 30, 180, 360, ctx.w(0.9)), true); ctx.add(ring([0, -2], 5, ctx.w(1.4)), false); }
      for (const f of [1, -1]) { ctx.add(line([[f * 36, -20], [f * 36, 30]], ctx.w(1.4)), false); ctx.add(ring([f * 36, 35], 3, ctx.w(1.0)), true); }
    },
    flap(ctx, p) { for (const [r, w, ac] of [[14, 1.6, false], [9.5, 0.9, true], [5, 1.4, false]]) ctx.add(arc([p.c[0], p.c[1] - 5], r, 0, 180, ctx.w(w)), ac); },
  },
  F: {
    filler: (c, r, w, a, i) => closed(blob(c, r * 0.85, r * 0.62, i * 1.7, i * 47 + a), w),
    nazwa: 'Formy organiczne', font: 'cormorant', opis: 'miękkie kształty i swobodne kreski', rozeta: 'platki', edge: 'gladka',
    barwy: ['#161616', '#ece7da', '#d3a83f'],
    field(ctx, box) {
      lattice(ctx, 17 / ctx.dens, box, (p) => {
        const q = [p[0] + (ctx.R() - 0.5) * 6, p[1] + (ctx.R() - 0.5) * 6], r = (5 + ctx.R() * 3) / Math.sqrt(ctx.dens), ph = ctx.R() * 6, o = ctx.R() * 180 + ctx.ang;
        if (ctx.R() < 0.68) { ctx.add(closed(blob(q, r, r * 0.72, ph, o), ctx.w(1.3)), false); ctx.add(closed(blob([q[0] + 1, q[1] + 0.6], r * 0.45, r * 0.34, ph + 1.3, o + 30), ctx.w(0.9)), true); }
        else { ctx.add(line(bez(pol(q, r, o + 180), pol(q, r, o + 100), pol(q, r, o - 80), pol(q, r, o)), ctx.w(1.4)), true); ctx.add(disc(pol(q, r, o + 70), ctx.w(1.4)), false); }
      });
    },
    hero(ctx) {
      const y = ctx.hasText ? 20 : 2, s = ctx.hasText ? 0.7 : 1;
      ctx.add(closed(blob([0, y], 30 * s, 22 * s, 2.4, -14 + ctx.ang), ctx.w(1.8)), false);
      ctx.add(closed(blob([3, y + 2], 18 * s, 13 * s, 3.7, 16 + ctx.ang), ctx.w(1.0)), true);
      ctx.add(closed(blob([-3, y - 1], 8 * s, 6 * s, 0.9, 40), ctx.w(1.3)), false);
    },
    flap(ctx, p) { ctx.add(closed(blob(p.c, 13, 10, 1.7, 20 + ctx.ang), ctx.w(1.5)), false); ctx.add(closed(blob([p.c[0] + 2, p.c[1] + 1], 6, 5, 3.9, -30), ctx.w(0.9)), true); },
  },
  G: {
    filler: (c, r, w, a, i) => { const p = []; for (let k = 0; k <= 24; k++) p.push(pol(c, r * (1 - 0.72 * k / 24), a + i * 70 + 380 * k / 24)); return U([line(p, w), disc(p[24], w * 0.8)]); },
    nazwa: 'Secesja', font: 'cormorant', opis: 'wijące się pnącza i tulipany', rozeta: 'platki', edge: 'falbanka',
    barwy: ['#e9efe4', '#24473a', '#b5832f'],
    field(ctx, box) {
      lattice(ctx, 17 / ctx.dens, box, (p, i, j) => {
        const f = (i + j) & 1 ? 1 : -1, r = 7.4 / Math.sqrt(ctx.dens), a = ctx.ang;
        const sp = [];
        for (let k = 0; k <= 36; k++) { const t = k / 36; sp.push(pol(p, r * (1 - 0.75 * t), a + f * 400 * t)); }
        ctx.add(U([line(sp, ctx.w(1.25)), disc(sp[36], ctx.w(1.25) * 0.85)]), false);
        ctx.add(leaf(pol(p, r * 0.9, a - f * 20), pol(p, r * 1.6, a - f * 45), r * 0.55, ctx.w(0.9)), true);
      });
    },
    hero(ctx) {
      const top = ctx.hasText ? 10 : -6;
      for (const f of [1, -1]) {
        ctx.add(line(bez([f * 2, -40], [f * 50, -30], [f * 8, 20], [f * 40, 38]), ctx.w(1.8)), false);
        ctx.add(line(bez([f * 12, -38], [f * 60, -22], [f * 30, -2], [f * 60, 14]), ctx.w(1.0)), true);
        ctx.add(MOTIFS.tulipan.f([f * 25, top + 18], 11, 90 - f * 22, ctx.w(1.2)), false);
        ctx.add(leaf([f * 14, -26], [f * 36, -12], 10, ctx.w(1.0)), false);
      }
      ctx.add(MOTIFS.tulipan.f([0, ctx.hasText ? 23 : 8], ctx.hasText ? 13 : 26, 90, ctx.w(1.5)), false);
    },
    flap(ctx, p) { ctx.add(MOTIFS.tulipan.f(p.c, 14, 90, ctx.w(1.3)), false); for (const f of [1, -1]) ctx.add(line(bez([p.c[0] + f * 3, p.c[1] - 15], [p.c[0] + f * 24, p.c[1] - 10], [p.c[0] + f * 20, p.c[1] + 8], [p.c[0] + f * 11, p.c[1] + 4]), ctx.w(1.1)), true); },
  },
  H: {
    filler: (c, r, w, a, i) => { const g = [disc(c, w)]; for (let k = 0; k < 5; k++) g.push(ring(pol(c, r * 0.68, 72 * k + 90 + a), r * 0.3, 0.9)); return U(g); },
    nazwa: 'Folk', font: 'cormorant', opis: 'kwiaty ludowe i zielone listki (autorskie)', rozeta: 'muszla', edge: 'zygzak',
    barwy: ['#f4f1ea', '#a8232f', '#1f6a45'],
    field(ctx, box) {
      lattice(ctx, 15.5 / ctx.dens, box, (p, i, j) => {
        const r = 5.6 / Math.sqrt(ctx.dens);
        if ((j & 1) === 0) { const g = [ring(p, r * 0.3, ctx.w(1.1))]; for (let k = 0; k < 6; k++) g.push(ring(pol(p, r * 0.75, 60 * k + ctx.ang), r * 0.32, ctx.w(0.95))); ctx.add(U(g), false); }
        else { ctx.add(leaf(pol(p, r, ctx.ang + 180), pol(p, r, ctx.ang), r * 0.9, ctx.w(1.0)), true); ctx.add(disc(pol(p, r * 1.1, ctx.ang + 90), ctx.w(1.2)), false); ctx.add(disc(pol(p, r * 1.1, ctx.ang - 90), ctx.w(1.2)), false); }
      });
    },
    hero(ctx) {
      const c = [0, ctx.hasText ? 20 : 0], s = ctx.hasText ? 0.62 : 1;
      for (let k = 0; k < 8; k++) { const a = 45 * k + 22.5 + ctx.ang; ctx.add(leaf(pol(c, 11 * s, a), pol(c, 27 * s, a), 13 * s, ctx.w(1.2)), false); ctx.add(disc(pol(c, 31 * s, a), 1.5), true); }
      ctx.add(U([ring(c, 10 * s, ctx.w(1.4)), ring(c, 5 * s, ctx.w(1.0)), disc(c, 1.4)]), true);
      for (const f of [1, -1]) { ctx.add(MOTIFS.tulipan.f([f * 46, 0], 13, 90 - f * 60, ctx.w(1.2)), false); ctx.add(leaf([f * 36, -14], [f * 54, -32], 9, ctx.w(1.0)), true); }
    },
    flap(ctx, p) { for (let k = 0; k < 6; k++) ctx.add(leaf(pol(p.c, 4.5, 60 * k), pol(p.c, 14, 60 * k), 7, ctx.w(1.1)), false); ctx.add(ring(p.c, 3.2, ctx.w(1.2)), true); },
  },
  I: {
    filler: (c, r, w, a, i, m) => MOTIFS[m[1]].f(c, r * 0.9, 90 + a, w),
    nazwa: 'Okazja', font: 'vibes', opis: 'symbole okazji w rytmie', rozeta: 'promienie', edge: 'zygzak',
    barwy: ['#3d0d18', '#f4efe4', '#e2b65a'],
    field(ctx, box) {
      const [hero, small] = ctx.motifs;
      lattice(ctx, 16 / ctx.dens, box, (p, i, j) => {
        const big = (j & 1) === 0, r = (big ? 6.4 : 4.6) / Math.sqrt(ctx.dens);
        ctx.add(MOTIFS[big ? hero : small].f(p, r, 90 + ctx.ang * 1, ctx.w(1.0)), !big);
      });
    },
    hero(ctx) {
      const [hero] = ctx.motifs, y = ctx.hasText ? 19 : 0, r = ctx.hasText ? 15 : 24;
      ctx.add(MOTIFS[hero].f([0, y], r, 90, ctx.w(1.4)), false);
      const R = r + 7, n = Math.round(30 * ctx.dens);
      for (let i = 0; i < n; i++) ctx.add(disc(pol([0, y], R, 360 * i / n + ctx.ang), i % 2 ? 1.0 : 1.5), i % 2 === 1);
    },
    flap(ctx, p) { ctx.add(MOTIFS[ctx.motifs[0]].f(p.c, 13, 90, ctx.w(1.3)), false); ctx.add(ring(p.c, 16, ctx.w(0.9)), true); },
  },
};

// wzor wczytany ze zdjecia: rysuje go silnik z danych warstwy (layer.art)
STYLES.wlasny = {
  nazwa: 'Z obrazka', font: 'cormorant', opis: 'wzór z Twojego pliku', rozeta: 'platki', edge: 'gladka', barwy: ['#f4efe6', '#6d2436', '#b9975b'],
  filler: (c, r, w) => U([ring(c, r * 0.68, w), disc(c, w)]), field() {}, hero() {}, flap() {},
};
Object.assign(STYLES, KOLEKCJA);
export const GENERATOR_STYLES = Object.keys(STYLES).filter((k) => k !== 'wlasny');

export const OCCASIONS = {
  slub: { nazwa: 'Ślub', motifs: ['obraczki', 'listek'], napis: 'A & P', style: ['C', 'A', 'G'] },
  komunia: { nazwa: 'Komunia', motifs: ['krzyz', 'klos'], napis: 'Zosia', style: ['G', 'H', 'I'] },
  urodziny: { nazwa: 'Urodziny', motifs: ['balon', 'gwiazda'], napis: '18', style: ['E', 'I', 'F'] },
  swieta: { nazwa: 'Święta', motifs: ['sniezka', 'gwiazda'], napis: 'Wesołych Świąt', style: ['I', 'B', 'H'] },
  sylwester: { nazwa: 'Sylwester', motifs: ['fajerwerk', 'zegar'], napis: '2027', style: ['A', 'B', 'I'] },
  voucher: { nazwa: 'Voucher', motifs: ['wachlarz', 'romb'], napis: 'Voucher', style: ['A', 'E', 'F'] },
  pieniadze: { nazwa: 'Pieniądze', motifs: ['koniczyna', 'listek'], napis: 'Na szczęście', style: ['I', 'H', 'A'] },
  bizuteria: { nazwa: 'Biżuteria', motifs: ['brylant', 'perly'], napis: 'Dla Ciebie', style: ['C', 'F', 'D'] },
};

export const PALETTES = [
  ['Noc i złoto', '#0b1230', '#e9c56b', '#eef0f8'], ['Perła i złoto', '#1f2a44', '#f1ece0', '#d9ad4c'], ['Bordo', '#f6e9e4', '#8a2f45', '#c9a24b'],
  ['Morska toń', '#0a2740', '#e9f6f4', '#2fb3c2'], ['Butelkowa', '#eef1ee', '#1f5c46', '#b8902f'], ['Szałwia', '#dfe6da', '#3f5c4a', '#a4713d'],
  ['Czarna elegancja', '#161616', '#ece7da', '#d3a83f'], ['Lawenda', '#1b1030', '#cdb8f2', '#5fe0c0'], ['Folk', '#f4f1ea', '#a8232f', '#1f6a45'],
  ['Pudrowy róż', '#f8e1e4', '#b4546a', '#7d6a58'], ['Granat i cegła', '#f1ead9', '#1c2a52', '#c4572e'], ['Czysta biel', '#2b2f38', '#f7f5f0', '#f7f5f0'],
];

export const MOODS = {
  elegancki: { nazwa: 'Elegancki', style: ['A', 'G', 'E'], pal: [1, 6, 4], dens: 0.95, w: 1.0 },
  romantyczny: { nazwa: 'Romantyczny', style: ['C', 'G', 'H'], pal: [2, 9, 5], dens: 1.05, w: 0.95 },
  magiczny: { nazwa: 'Magiczny', style: ['B', 'D', 'I'], pal: [0, 3, 7], dens: 1.0, w: 1.0 },
  nowoczesny: { nazwa: 'Nowoczesny', style: ['E', 'F', 'A'], pal: [10, 6, 11], dens: 0.85, w: 1.15 },
  ludowy: { nazwa: 'Ludowy', style: ['H', 'G', 'I'], pal: [8, 4, 10], dens: 1.05, w: 1.05 },
  radosny: { nazwa: 'Radosny', style: ['I', 'E', 'D'], pal: [10, 3, 8], dens: 1.15, w: 1.05 },
};
