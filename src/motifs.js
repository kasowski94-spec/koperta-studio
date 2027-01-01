// Ornamenty i motywy (rysunek azurowy). Kazdy: (c, r, kat_w_stopniach, w) -> CrossSection
import { U, pol, disc, ring, line, closed, arc, bez, almond, poly, TAU, boundary } from './geo.js';

const leaf = (p0, p1, wd, w) => U([closed(almond(p0, p1, wd), w), line([p0, p1], w)]);
export { leaf };

const heartPts = (c, r, a) => {
  const p = [];
  for (let i = 0; i < 40; i++) {
    const t = TAU * i / 40;
    const x = 16 * Math.sin(t) ** 3 / 16, y = (13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t)) / 16;
    const b = (a - 90) * Math.PI / 180;
    p.push([c[0] + r * (x * Math.cos(b) - y * Math.sin(b)), c[1] + r * (x * Math.sin(b) + y * Math.cos(b))]);
  }
  return p;
};

export function spark(c, R, w = 1) {
  let p = [];
  for (let i = 0; i < 4; i++) {
    const a = pol(c, R, 90 * i + 90), b = pol(c, R, 90 * i + 180);
    p = p.concat(bez(a, pol(c, R * 0.16, 90 * i + 105), pol(c, R * 0.16, 90 * i + 165), b, 10).slice(0, -1));
  }
  const g = poly(p).offset(Math.max(0.28, w * 0.28), 'Round');
  return R < 4.2 ? g : U([g.subtract(g.offset(-1.05 * w, 'Miter', 2)), disc(c, R * 0.13 + 0.35)]);
}

export function moon(c, R, rot = 25, w = 1) {
  const g = disc(c, R).subtract(disc(pol(c, R * 0.52, rot), R * 0.88));
  const inner = g.offset(-1.25 * w, 'Round');
  return inner.isEmpty() ? g : g.subtract(inner);
}

export function blob(c, rx, ry, ph, rot = 0, k = 3, amp = 0.16) {
  const p = [], b = rot * Math.PI / 180;
  for (let i = 0; i < 90; i++) {
    const t = TAU * i / 90, m = 1 + amp * Math.sin(k * t + ph) + amp * 0.5 * Math.sin(2 * t + ph * 2.3);
    const x = rx * m * Math.cos(t), y = ry * m * Math.sin(t);
    p.push([c[0] + x * Math.cos(b) - y * Math.sin(b), c[1] + x * Math.sin(b) + y * Math.cos(b)]);
  }
  return p;
}

const rot2 = (c, a) => {
  const s = Math.sin((a - 90) * Math.PI / 180), k = Math.cos((a - 90) * Math.PI / 180);
  return (x, y) => [c[0] + x * k - y * s, c[1] + x * s + y * k];
};

export function bow(c, s, w = 1.2, a = 90) {
  const P = rot2(c, a), Q = (u, v) => P(u * s, v * s), out = [];
  for (const f of [1, -1]) {
    const loop = bez(Q(f * .10, .06), Q(f * .42, .58), Q(f * 1.02, .50), Q(f * .98, .10)).concat(bez(Q(f * .98, .10), Q(f * .94, -.28), Q(f * .46, -.26), Q(f * .10, -.07)));
    out.push(line(loop, w * 1.1));
    if (s > 14) out.push(line(bez(Q(f * .14, .02), Q(f * .40, .34), Q(f * .78, .34), Q(f * .80, .10)), Math.max(0.86, w * 0.75)));
    out.push(line(bez(Q(f * .07, -.14), Q(f * .34, -.40), Q(f * .18, -.68), Q(f * .42, -.98)), w));
    out.push(line(bez(Q(f * .12, -.12), Q(f * .50, -.38), Q(f * .36, -.66), Q(f * .64, -.90)), w));
    out.push(line([Q(f * .42, -.98), Q(f * .52, -.84), Q(f * .64, -.90)], w));
  }
  out.push(ring(c, s * 0.12 + 0.4, w), disc(c, Math.max(0.8, s * 0.05)));
  return U(out);
}

export function coupe(c, s, a = 90, w = 1.1) {
  const P = rot2(c, a), Q = (x, y) => P(x * s, y * s);
  return U([
    line(bez(Q(-.42, .5), Q(-.40, .14), Q(-.14, .08), Q(0, .08)).concat(bez(Q(0, .08), Q(.14, .08), Q(.40, .14), Q(.42, .5))), w),
    line([Q(-.42, .5), Q(.42, .5)], w), line([Q(0, .08), Q(0, -.42)], w),
    line(bez(Q(-.24, -.45), Q(-.08, -.40), Q(.08, -.40), Q(.24, -.45)), w),
  ]);
}

export const MOTIFS = {
  kwiat: { nazwa: 'Kwiat', f: (c, r, a, w) => { const g = [ring(c, r * 0.24, w)]; for (let i = 0; i < 6; i++) { const d = a + 60 * i; g.push(leaf(pol(c, r * 0.22, d), pol(c, r, d), r * 0.55, w)); } return U(g); } },
  listek: { nazwa: 'Listek', f: (c, r, a, w) => { const p0 = pol(c, r, a + 180), p1 = pol(c, r, a), g = [leaf(p0, p1, r * 0.95, w)]; for (const t of [0.3, 0.55]) { const m = [p0[0] + (p1[0] - p0[0]) * t, p0[1] + (p1[1] - p0[1]) * t]; g.push(line([m, pol(m, r * 0.42, a + 55)], w), line([m, pol(m, r * 0.42, a - 55)], w)); } return U(g); } },
  klos: { nazwa: 'Kłos', f: (c, r, a, w) => { const p0 = pol(c, r, a + 180), p1 = pol(c, r * 0.55, a); const g = [line([p0, p1], w), leaf(p1, pol(c, r * 1.05, a), r * 0.42, w)]; for (const t of [0.4, 0.75]) { const m = [p0[0] + (p1[0] - p0[0]) * t, p0[1] + (p1[1] - p0[1]) * t]; g.push(leaf(m, pol(m, r * 0.7, a + 42), r * 0.4, w), leaf(m, pol(m, r * 0.7, a - 42), r * 0.4, w)); } return U(g); } },
  obraczki: { nazwa: 'Obrączki', f: (c, r, a, w) => U([ring(pol(c, r * 0.38, a - 90), r * 0.6, w * 1.2), ring(pol(c, r * 0.38, a + 90), r * 0.6, w * 1.2)]) },
  serce: { nazwa: 'Serce', f: (c, r, a, w) => r > 5 ? U([closed(heartPts(c, r, a), w), closed(heartPts(c, r * 0.55, a), w * 0.9)]) : closed(heartPts(c, r, a), w) },
  gwiazda: { nazwa: 'Gwiazda', f: (c, r, a, w) => { const o = []; for (let i = 0; i < 10; i++) o.push(pol(c, i % 2 ? r * 0.45 : r, a + 36 * i)); const g = [closed(o, w), ring(c, r * 0.18, w)]; if (r > 6) for (let i = 0; i < 5; i++) g.push(line([pol(c, r * 0.18, a + 72 * i), o[2 * i]], w)); return U(g); } },
  iskra: { nazwa: 'Iskra', f: (c, r, a, w) => spark(c, r, w) },
  ksiezyc: { nazwa: 'Księżyc', f: (c, r, a, w) => moon(c, r, a - 50, w) },
  sniezka: { nazwa: 'Śnieżynka', f: (c, r, a, w) => { const g = [ring(c, r * 0.22, w)]; for (let i = 0; i < 6; i++) { const d = a + 60 * i; g.push(line([pol(c, r * 0.2, d), pol(c, r, d)], w)); const m = pol(c, r * 0.6, d); g.push(line([m, pol(m, r * 0.34, d + 50)], w), line([m, pol(m, r * 0.34, d - 50)], w)); } return U(g); } },
  krzyz: { nazwa: 'Krzyż', f: (c, r, a, w) => { const P = rot2(c, a), a_ = r * 0.2, t = r, d = r * 0.28; const k = [[-a_, -t * 0.9], [a_, -t * 0.9], [a_, d - a_], [r * 0.68, d - a_], [r * 0.68, d + a_], [a_, d + a_], [a_, t], [-a_, t], [-a_, d + a_], [-r * 0.68, d + a_], [-r * 0.68, d - a_], [-a_, d - a_]].map(([x, y]) => P(x, y)); const g = [closed(k, w)]; if (r > 7) for (const q of [45, 135]) g.push(line([P(...pol([0, d], r * 0.5, q)), P(...pol([0, d], r * 0.85, q))], w)); return U(g); } },
  balon: { nazwa: 'Balon', f: (c, r, a, w) => { const P = rot2(c, a), p = []; for (let i = 0; i < 32; i++) { const t = TAU * i / 32; p.push(P(r * 0.62 * Math.cos(t), r * 0.25 + r * 0.72 * Math.sin(t))); } return U([closed(p, w), line([P(0, -r * 0.47), P(r * 0.2, -r * 0.72), P(-r * 0.1, -r)], w), line([P(-r * 0.3, r * 0.3), P(-r * 0.15, r * 0.6)], w)]); } },
  koniczyna: { nazwa: 'Koniczyna', f: (c, r, a, w) => { const g = [line([pol(c, r * 0.1, a + 225), pol(c, r * 1.05, a + 225)], w), disc(c, Math.max(0.9, r * 0.1))]; for (let i = 0; i < 4; i++) g.push(closed(heartPts(pol(c, r * 0.55, a + 90 * i), r * 0.44, a + 90 * i), w)); return U(g); } },
  brylant: { nazwa: 'Brylant', f: (c, r, a, w) => { const P = rot2(c, a), q = (x, y) => P(x * r, y * r); const top = [q(-.55, .55), q(.55, .55), q(1, .1), q(0, -1), q(-1, .1)]; return U([closed(top, w), line([top[4], top[2]], w), line([q(-.4, .1), q(0, -1)], w), line([q(.4, .1), q(0, -1)], w), line([top[0], q(-.4, .1), q(0, .55), q(.4, .1), top[1]], w)]); } },
  wachlarz: { nazwa: 'Wachlarz', f: (c, r, a, w) => { const base = pol(c, r * 0.6, a + 180), g = []; for (const k of [0.5, 1.0, 1.5]) g.push(arc(base, r * k, a - 60, a + 60, w)); for (const d of [-60, -30, 0, 30, 60]) g.push(line([base, pol(base, r * 1.5, a + d)], w)); return U(g); } },
  romb: { nazwa: 'Romb', f: (c, r, a, w) => { const o = [0, 1, 2, 3].map((i) => pol(c, i % 2 ? r * 0.65 : r, a + 90 * i)), n = [0, 1, 2, 3].map((i) => pol(c, i % 2 ? r * 0.28 : r * 0.45, a + 90 * i)); return U([closed(o, w), closed(n, w)]); } },
  perly: { nazwa: 'Perły', f: (c, r, a, w) => { const g = [ring(c, r * 0.35, w), ring(c, r * 0.65, w)]; for (let i = 0; i < 8; i++) g.push(disc(pol(c, r * 0.86, a + 45 * i), Math.max(0.6, r * 0.14))); return U(g); } },
  fajerwerk: { nazwa: 'Fajerwerk', f: (c, r, a, w) => { const g = [ring(c, r * 0.16, w)]; for (let i = 0; i < 10; i++) { const d = a + 36 * i, L = r * (i % 2 ? 0.6 : 0.84); g.push(line([pol(c, r * 0.14, d), pol(c, L, d)], w), disc(pol(c, L + 1, d), 0.9)); } return U(g); } },
  kieliszek: { nazwa: 'Kieliszek', f: (c, r, a, w) => coupe(c, r * 1.9, a, w) },
  kokarda: { nazwa: 'Kokarda', f: (c, r, a, w) => bow(c, r, w, a) },
  motyl: { nazwa: 'Motyl', f: (c, r, a, w) => { const P = rot2(c, a), q = (x, y) => P(x * r, y * r), g = []; for (const f of [1, -1]) { g.push(line(bez(q(0, .1), q(f * .3, 1.0), q(f * 1.15, .95), q(f * .9, .3)).concat(bez(q(f * .9, .3), q(f * .75, 0), q(f * .35, 0), q(0, 0))), w)); g.push(line(bez(q(0, -.05), q(f * .7, -.05), q(f * .85, -.6), q(f * .45, -.75)).concat(bez(q(f * .45, -.75), q(f * .2, -.8), q(f * .05, -.4), q(0, -.1))), w)); g.push(line(bez(q(0, .3), q(f * .05, .6), q(f * .15, .75), q(f * .3, .9), 12), w)); g.push(disc(q(f * .6, .45), Math.max(0.7, r * .09))); } g.push(line([q(0, .35), q(0, -.55)], w * 1.5)); return U(g); } },
  tulipan: { nazwa: 'Tulipan', f: (c, r, a, w) => { const P = rot2(c, a), q = (x, y) => P(x * r, y * r); return U([line(bez(q(0, -.05), q(-.75, .05), q(-.6, .75), q(-.45, .95)), w), line(bez(q(0, -.05), q(.75, .05), q(.6, .75), q(.45, .95)), w), line(bez(q(-.45, .95), q(-.2, .7), q(-.1, .6), q(0, 1.0)), w), line(bez(q(.45, .95), q(.2, .7), q(.1, .6), q(0, 1.0)), w), line([q(0, -.05), q(0, -1)], w), line(bez(q(0, -.85), q(-.35, -.75), q(-.6, -.5), q(-.6, -.15)), w), line(bez(q(0, -.85), q(.35, -.75), q(.6, -.5), q(.6, -.15)), w)]); } },
  zawijas: { nazwa: 'Zawijas', f: (c, r, a, w) => { const p = []; for (let i = 0; i <= 60; i++) { const t = i / 60; p.push(pol(c, r * (1 - 0.82 * t), a + 500 * t)); } return U([line(p, w), disc(p[p.length - 1], Math.max(0.8, w * 0.8))]); } },
  zegar: { nazwa: 'Zegar (północ)', f: (c, r, a, w) => { const g = [ring(c, r * 0.9, w * 1.2), disc(c, 1), line([c, pol(c, r * 0.5, a + 2)], w * 1.3), line([c, pol(c, r * 0.72, a - 24)], w)]; for (let i = 0; i < 12; i++) g.push(line([pol(c, r * (i % 3 ? 0.76 : 0.66), 30 * i), pol(c, r * 0.9, 30 * i)], w)); return U(g); } },
};
