// Naprawa pod druk: dziala na gotowym ksztalcie panelu, tymi samymi miarami co kontrola geometrii.
// Zlane szpary zamyka, pelne miejsca zamienia w kontur z pustym srodkiem, za cienkie linie pogrubia.
import { U, components, disc, line, area2, polyPos } from './geo.js';

export const FAT = 1.7; // polowa szerokosci, od ktorej miejsce jest "pelne"

// zylka: w duzej pustce zostaje linia wzdluz dluzszej osi, zeby pole nie bylo wiotkie
function vein(c, w) {
  let n = 0, x = 0, y = 0, xx = 0, xy = 0, yy = 0;
  const b = c.bounds(), pts = [], s = 0.6, poly = c.toPolygons();
  for (const p of poly) for (let i = 0; i < p.length; i++) { const a = p[i], q = p[(i + 1) % p.length], L = Math.hypot(q[0] - a[0], q[1] - a[1]), k = Math.max(1, Math.round(L / s)); for (let j = 0; j < k; j++) pts.push([a[0] + (q[0] - a[0]) * j / k, a[1] + (q[1] - a[1]) * j / k]); }
  for (const p of pts) { x += p[0]; y += p[1]; n++; }
  x /= n; y /= n;
  for (const p of pts) { xx += (p[0] - x) ** 2; xy += (p[0] - x) * (p[1] - y); yy += (p[1] - y) ** 2; }
  const a = Math.atan2(2 * xy, xx - yy) / 2, R = Math.hypot(b.max[0] - b.min[0], b.max[1] - b.min[1]);
  return line([[x - Math.cos(a) * R, y - Math.sin(a) * R], [x + Math.cos(a) * R, y + Math.sin(a) * R]], w);
}
// pustki w miejscach szerszych niz 2r; sciany maja grubosc w
export function cavities(g, r, w, min) {
  const out = [];
  for (const c of components(g.offset(-r, 'Round').simplify(0.03).offset(r - w, 'Round').simplify(0.03))) {
    if (c.area() < min) continue;
    const wide = !c.offset(-2.1, 'Round').isEmpty();
    if (!wide) { out.push(c); continue; }
    for (const p of components(c.subtract(vein(c, w)).offset(-0.24, 'Round').offset(0.24, 'Round'))) if (p.area() > 0.6) out.push(p);
  }
  return out;
}

// wynik dla niezmienionego panelu zostaje w pamieci: zmiana napisu na przodzie nie liczy od nowa klapek
const memo = new Map();
export function repair(all, o) {
  let h = 0, n = 0;
  for (const c of all.toPolygons()) for (const p of c) { h = (h * 31 + p[0] * 1e4 + p[1] * 7e4) % 1e12; n++; }
  const key = [h, n, o.lim, o.wall, o.auto, o.k, JSON.stringify(o.marks || [])].join('|'), hit = memo.get(key);
  if (hit) return { ...hit, g: hit.p.length ? polyPos(hit.p) : all.subtract(all) };
  const r = work(all, o);
  if (memo.size > 30) memo.delete(memo.keys().next().value);
  memo.set(key, { p: r.g.toPolygons(), n: r.n, miss: r.miss });
  return r;
}
function work(all, { lim, wall, keep, marks = [], auto = true }) {
  const open = (g) => g.offset(-lim, 'Miter', 2).offset(lim + 0.07, 'Miter', 2), close = (g) => U([g, g.offset(0.215, 'Miter', 2).offset(-0.215, 'Miter', 2)]);
  const free = (g) => (keep ? g.subtract(keep) : g);
  let g = auto ? close(all.simplify(0.03)).simplify(0.03) : all, n = 0, miss = 0;
  // zaznaczone recznie: nizszy prog pelnosci, a tryb "okno" wycina czysta pustke z obwodka
  for (const m of marks) {
    const zone = disc(m.c, m.r);
    if (m.okno) { const hole = free(zone.offset(-wall, 'Round')); g = U([g.subtract(hole), zone.subtract(hole).intersect(U([g.offset(1.5, 'Round'), zone]))]); n++; continue; }
    const cav = cavities(free(g), Math.max(1.12, wall * 1.2), Math.min(wall, 0.88), 0.25).filter((c) => !c.intersect(zone).isEmpty());
    if (cav.length) { g = g.subtract(U(cav).intersect(zone.offset(1.5, 'Round'))); n += cav.length; } else miss++;
  }
  if (!auto) return { g, n, miss };
  for (let it = 0; it < 3; it++) {
    const cav = cavities(free(g), FAT - 0.1, wall, 0.9);
    if (cav.length) { g = g.subtract(U(cav)); n += cav.length; }
    if (it && !cav.length && it < 2) it = 2;
    const thin = components(g.subtract(open(g))).filter((c) => c.area() > 0.7);
    if (!thin.length) break;
    // linie pogrubiamy, a czubki, ktorych dysza i tak nie zrobi, przycinamy w ostatnim kroku
    if (it < 2) {
      g = close(U([g, ...thin.map((c) => { let per = 0; for (const p of c.toPolygons()) for (let i = 0; i < p.length; i++) { const a = p[i], b = p[(i + 1) % p.length]; per += Math.hypot(b[0] - a[0], b[1] - a[1]); } return c.offset(Math.min(0.3, Math.max(0.08, lim + 0.04 - c.area() / per)), 'Round'); })])).simplify(0.03);
    } else g = U(components(g.subtract(U(thin))).filter((p) => p.area() > 1.5));
  }
  // bez wlosowatych szczelin i otworkow, ktorych dysza i tak nie zostawi
  g = g.offset(0.13, 'Round').offset(-0.22, 'Round').offset(0.09, 'Round').simplify(0.03);
  const cs = g.toPolygons(), ok = cs.filter((c) => { const a = area2(c); return a > 1.5 || a < -(lim < 0.3 ? 0.4 : 0.8); });
  if (ok.length < cs.length) g = polyPos(ok);
  // zamkniety otworek moze dac nowe pelne miejsce
  const last = cavities(free(g), FAT - 0.1, wall, 0.9);
  return { g: last.length ? g.subtract(U(last)) : g, n: n + last.length, miss };
}
