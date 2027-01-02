import { geom, bedS, maxDol, GAP, ROZ } from './format.js';
import { homography } from './fit.js';
// Wzor z obrazka: kontury w ukladzie (u,v) kazdego panelu, dzieki temu dzialaja przy kazdym rozmiarze koperty.
// Widok = rozlozona koperta od zewnatrz; wydruk = lustro w poziomie. Panel 'prawa' (wydruk) lezy w widoku po lewej.
export const ART_BOX = { srodek: [-1, 1, -1, 1], gora: [-1, 1, 0, 1], dol: [-1, 1, 0, 1], lewa: [-1, 1, 0, 1], prawa: [-1, 1, 0, 1] };
export function artToView(name, size, u, v, g = geom(size)) {
  const { W, H, G, dol } = size, { s, T } = g;
  if (name === 'srodek') return [u * W / 2, v * H / 2];
  if (name === 'gora') return [u * W / 2, H / 2 + G + v * (T - H / 2 - G)];
  if (name === 'dol') return [u * W / 2, -(H / 2 + G) - v * dol];
  const x = W / 2 + G + v * (s - W / 2 - G);
  return [name === 'prawa' ? -x : x, u * H / 2];
}
export const artToPrint = (name, size, u, v, g) => { const p = artToView(name, size, u, v, g); return [-p[0], p[1]]; };

// ---------- wzor z obrazka, wersja 2 ----------
// Kazda klapka zaczyna sie na zawiasie na cala szerokosc srodka. Gdy stol jest za maly, klapka jest skracana,
// ale linie proste zostaja proste i nic nie jest ucinane.
export const SIDE2 = { gora: 'gora', dol: 'dol', lewa: 'prawa', prawa: 'lewa' };
// zakres u wielokata klapki na wysokosci v
function spanAt(p, v) {
  const t = Math.min(0.998, Math.max(0.002, v));
  let l = Infinity, r = -Infinity;
  for (let i = 0; i < p.length; i++) {
    const a = p[i], b = p[(i + 1) % p.length];
    if ((a[1] - t) * (b[1] - t) > 0 || a[1] === b[1]) continue;
    const u = a[0] + (t - a[1]) / (b[1] - a[1]) * (b[0] - a[0]);
    l = Math.min(l, u); r = Math.max(r, u);
  }
  return l < r ? [l, r] : [-1, 1];
}
export function artGeo(art, size, bed) {
  const { W, H } = size, s = bedS(bed), hinge = H / 2 + GAP, nat = art.nat, dist = { gora: hinge, dol: hinge, lewa: W / 2 + GAP, prawa: W / 2 + GAP }, base = { gora: W, dol: W, lewa: H, prawa: H };
  const gm = geom({ W, H, G: GAP }, bed), want = {}, D = {};
  for (const k of ['gora', 'dol', 'lewa', 'prawa']) if (nat[k]) { want[k] = nat[k] * base[k]; D[k] = Math.min(want[k], s - dist[k], k === 'gora' ? H - 6 : k === 'dol' ? maxDol(W, H, bed) : gm.side); }
  if (D.gora && D.dol) {
    const off = () => (ROZ + 4.6) / Math.sin(Math.atan2(W / 2, D.gora)), need = () => H + off() + ROZ + 1.7;
    for (let i = 0; i < 90 && D.gora + D.dol < need(); i++) { D.gora = Math.min(H - 6, s - hinge, D.gora * 1.012); D.dol = Math.min(maxDol(W, H, bed), D.dol * 1.012); }
  }
  if (size.dol && D.dol) D.dol = size.dol;
  for (const k of ['lewa', 'prawa']) if (D[k]) D[k] = gm.side;
  // waski sciety czubek: cala klapka skraca sie rownomiernie, zeby rog zmiescil sie na stole
  const tipW = (k) => { const e = art.poly[k].filter(([, v]) => v > 0.97); return e.reduce((a, q) => a + Math.abs(q[0]), 0) / (e.length || 1) * base[k] / 2; };
  for (const k of ['gora']) if (D[k]) { const e = tipW(k); if (e < 0.35 * base[k] / 2) D[k] = Math.min(D[k], s - dist[k] - e); }
  const fn = {}, poly = { srodek: [[-W / 2, H / 2], [W / 2, H / 2], [W / 2, -H / 2], [-W / 2, -H / 2]] };
  let squeeze = 1;
  for (const k of Object.keys(D)) {
    const b = base[k] / 2, p = art.poly[k];
    if (k !== 'gora') {
      // boki i dol maja ksztalt wynikajacy z zakladu: kazdy wiersz rysunku rozklada sie na cala szerokosc klapki
      const half = (y) => Math.max(1.2, Math.min(b, b + (k === 'dol' ? gm.sb : gm.ss) - y));
      fn[k] = (u, v) => { const y = v * D[k], [l, r] = spanAt(p, v); return r - l < 1e-3 ? [0, y] : [((u - l) / (r - l) * 2 - 1) * half(y), y]; };
      continue;
    }
    const room = s - dist[k], low = p.filter(([, v]) => v > 0.015 && v < 0.55), end = p.filter(([, v]) => v > 0.97);
    const vs = low.length ? low.reduce((a, q) => a + q[1], 0) / low.length : 0, us = low.length ? low.reduce((a, q) => a + Math.abs(q[0]), 0) / low.length : 1, ue = end.reduce((a, q) => a + Math.abs(q[0]), 0) / (end.length || 1);
    const y0 = vs * D[k], y1 = Math.min(y0, Math.max(1.2, room - us * b)), e0 = ue * b, e1 = Math.min(e0, Math.max(1.5, room - D[k]));
    squeeze = Math.min(squeeze, D[k] / want[k], vs ? y1 / y0 : 1, e0 > 2 ? e1 / e0 : 1);
    if (y0 - y1 < 0.05 && e0 - e1 < 0.05) fn[k] = (u, v) => [u * b, v * D[k]];
    else {
      const lowf = vs > 0.01 ? y1 / vs : D[k], top = ue > 0.03 ? homography([[-us, vs], [us, vs], [ue, 1], [-ue, 1]], [[-us * b, y1], [us * b, y1], [e1, D[k]], [-e1, D[k]]]) : ([u, v]) => [u * b, y1 + (v - vs) / (1 - vs) * (D[k] - y1)];
      fn[k] = (u, v) => (v <= vs ? [u * b, v * lowf] : top([u, v]));
    }
  }
  const view = (k, u, v) => {
    if (k === 'srodek' || !fn[k]) return [u * W / 2, v * H / 2];
    const [x, y] = fn[k](u, v), e = dist[k] + y;
    return k === 'gora' ? [x, e] : k === 'dol' ? [x, -e] : k === 'prawa' ? [e, x] : [-e, x];
  };
  for (const k of Object.keys(D)) poly[k] = art.poly[k].map(([u, v]) => view(k, u, v));
  return { D, want, squeeze, poly, view, print: (name, u, v) => { const p = view(SIDE2[name] || name, u, v); return [-p[0], p[1]]; } };
}
// najwieksza koperta w proporcjach rysunku, przy ktorej stol nie wymusza skracania klapek
export function naturalSize(art, bed) {
  const r = art.nat.ratio, ok = (W) => { const H = W / r, g = artGeo(art, { W, H, G: GAP }, bed), cap = g.want.gora ? Math.min(1, (H - 6) / g.want.gora) : 1; return g.squeeze >= Math.min(0.95, cap - 0.01) && geom({ W, H, G: GAP }, bed).zaklad > 4.99; };
  let lo = 60, hi = 320;
  for (let i = 0; i < 24; i++) { const m = (lo + hi) / 2; if (ok(m)) lo = m; else hi = m; }
  const W = Math.floor(lo);
  return { W, H: Math.round(W / r) };
}
