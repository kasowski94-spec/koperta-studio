// Laczenie rysunkow klapek na szwach zlozonej koperty: ze zdjecia kazda klapka jest narysowana osobno,
// wiec koncowki linii po obu stronach skosu sa dobierane w pary i laczone miekka krzywa.
// Uklad: widok zlozonej koperty od tylu; u wzdluz skosu klapki dolnej, v w glab klapki dolnej.
import { raster, bez, line } from './geo.js';

const H = 0.4, FAR = 13; // mm: krok siatki i zasieg szukania koncowek

// pierwszy tusz liczac od szwu: lokalne minima odleglosci = koncowki lisci, wasow i lodyg
function tips(shape, toUV, L, from, sign) {
  const cs = shape.toPolygons().map((c) => c.map(toUV)).map((c) => c.map(([u, v]) => [u, (v - from) * sign]));
  const nx = Math.ceil(L / H), ny = Math.ceil((FAR + 4) / H), m = raster(cs, 0, 0, nx, ny, H), d = new Float32Array(nx).fill(99);
  for (let i = 0; i < nx; i++) for (let j = 0; j * H < FAR; j++) if (m[j * nx + i]) { d[i] = j * H; break; }
  const out = [], R = Math.round(2.4 / H);
  for (let i = 1; i < nx - 1; i++) {
    if (d[i] > FAR - 1) continue;
    let ok = true, a = i;
    for (let k = -R; k <= R && ok; k++) if (i + k >= 0 && i + k < nx && (d[i + k] < d[i] || (d[i + k] === d[i] && k < 0))) ok = false;
    if (!ok) continue;
    while (a + 1 < nx && d[a + 1] === d[i] && a - i < 12) a++; // srodek plaskiego konca
    const c = (i + a) >> 1, r = Math.round(3.2 / H), j0 = Math.round(d[i] / H);
    // kierunek linii przy koncowce: glowna os tuszu w poblizu
    let n = 0, mx = 0, my = 0, xx = 0, xy = 0, yy = 0; const pts = [];
    for (let q = 0; q <= r; q++) for (let p = -r; p <= r; p++) { const x = c + p, y = j0 + q; if (p * p + q * q <= r * r && x >= 0 && x < nx && y < ny && m[y * nx + x]) { pts.push([p, q]); mx += p; my += q; n++; } }
    if (n < 4) continue;
    mx /= n; my /= n;
    for (const [p, q] of pts) { xx += (p - mx) ** 2; xy += (p - mx) * (q - my); yy += (q - my) ** 2; }
    const ang = Math.atan2(2 * xy, xx - yy) / 2, e = Math.hypot(xx - yy, 2 * xy) / (xx + yy || 1);
    let t = [Math.cos(ang), Math.sin(ang)]; if (t[1] > 0) t = [-t[0], -t[1]];
    // ku szwowi; linie prawie rownolegle do szwu dostaja lagodny skret
    t = [t[0] * e, t[1] * e - (1 - e) - 0.45]; const l = Math.hypot(...t);
    out.push({ u: (c + 0.5) * H, d: d[i], t: [t[0] / l, t[1] / l] });
  }
  return out;
}

// bottom, side: rysunki bez ramek (widok); O, t, n: poczatek, kierunek i normalna szwu; f: glebokosc ramki dolu
export function connectors(bottom, side, { O, t, n, L, f, w }) {
  const toUV = (p) => { const x = p[0] - O[0], y = p[1] - O[1]; return [x * t[0] + y * t[1], x * n[0] + y * n[1]]; };
  const at = (u, v) => [O[0] + t[0] * u + n[0] * v, O[1] + t[1] * u + n[1] * v];
  const B = tips(bottom, toUV, L, f - 0.2, 1), S = tips(side, toUV, L, 0, -1), pairs = [];
  B.forEach((b, i) => S.forEach((s, j) => { const du = Math.abs(b.u - s.u); if (du < 11 && b.d + s.d < 17) pairs.push({ i, j, b, s, c: du + 0.55 * (b.d + s.d) }); }));
  pairs.sort((a, b) => a.c - b.c);
  const used = [];
  for (const p of pairs) {
    const m = (p.b.u + p.s.u) / 2;
    if (m < 4 || m > L - 3) continue;
    if (used.every((q) => q.i !== p.i && q.j !== p.j && Math.abs((q.b.u + q.s.u) / 2 - m) > 5.5 && (q.b.u - p.b.u) * (q.s.u - p.s.u) > 0)) used.push(p);
  }
  return used.map(({ b, s }) => {
    const vb = f - 0.2 + b.d, vs = -s.d, k = 0.38 * Math.hypot(b.u - s.u, vb - vs) + 0.6, e = 0.9;
    const P = [b.u - b.t[0] * e, vb - b.t[1] * e], Q = [s.u - s.t[0] * e, vs + s.t[1] * e];
    return line(bez(P, [b.u + b.t[0] * k, vb + b.t[1] * k], [s.u + s.t[0] * k, vs - s.t[1] * k], Q, 20).map(([u, v]) => at(u, v)), w);
  });
}
