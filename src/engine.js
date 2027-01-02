import * as G from './geo.js';
import { STYLES, OCCASIONS } from './styles.js';
import { MOTIFS } from './motifs.js';
import { artToPrint, artGeo } from './art.js';
import { geom, bedOf, bedS, fits, ROZ } from './format.js';
import { template } from './outline.js';
import { connectors } from './seam.js';
import { repair } from './repair.js';
import opentype from 'opentype.js';

const { U, disc, line, ring, rect, poly, pol } = G;
export const L1 = 0.2, LH = 0.16, PAUZA = 0.36, BAZA = 0.68, PODLOGA = 0.52, MINW = 0.86;
export const MAGNES = { a: 8, b: 4, t: 1 }, BLASZKA = { d: 10, t: 1 };
export const PANELS = ['srodek', 'lewa', 'prawa', 'dol', 'gora'];

const FONTS = {};
export function setFont(name, buf) { FONTS[name] = opentype.parse(buf); }

// ---------- uklad ----------
export function layout(d) {
  const { W, H, G: g, dol } = d.size, bed = bedOf(d), gm = geom(d.size, bed), { s } = gm;
  if (!fits(W, H, bed)) throw new Error(`Koperta ${W}×${H} mm nie mieści się na stole ${bed.x}×${bed.y}. Wybierz mniejszą albo większy stół.`);
  const romb = poly([[s, 0], [0, s], [-s, 0], [0, -s]]);
  const tp = template(d.size, gm); // boki i dol: staly zaklad na skosach
  const P = {
    srodek: rect(-W / 2, -H / 2, W / 2, H / 2),
    gora: romb.intersect(gm.T < s - 0.01 ? poly([[-W / 2, gm.hinge], [W / 2, gm.hinge], [gm.half, gm.hinge + gm.sh], [0, gm.T], [-gm.half, gm.hinge + gm.sh]]) : rect(-W / 2, H / 2 + g, W / 2, s)),
    dol: poly(tp.dol), lewa: poly(tp.lewa.map(([x, y]) => [-x, y])), prawa: poly(tp.lewa),
  };
  // klapki z obrazka maja wlasny, dokladny ksztalt
  const art = d.layers?.back.style === 'wlasny' && d.layers.back.art?.v === 2 ? d.layers.back.art : null;
  const ag = art ? artGeo(art, d.size, bed) : null, full = poly([[bedS(bed), 0], [0, bedS(bed)], [-bedS(bed), 0], [0, -bedS(bed)]]);
  if (ag?.poly.gora) P.gora = poly(ag.poly.gora.map(([x, y]) => [-x, y])).intersect(full);
  // fold: widok <-> wydruk (przeksztalcenia samoodwrotne)
  const F = {
    srodek: [-1, 1, 0, 0], lewa: [-1, 1, -(W + g), 0], prawa: [-1, 1, W + g, 0],
    dol: [1, -1, 0, -(H + g)], gora: [1, -1, 0, H + g],
  };
  const anchor = {};
  for (const n of PANELS) {
    const b = fold(P[n], F[n]).bounds();
    anchor[n] = [(b.min[0] + b.max[0]) / 2, (b.min[1] + b.max[1]) / 2];
  }
  // zapiecie
  const vtip = P.gora.bounds().max[1], hinge = H / 2 + g;
  const rr = Math.max(Math.hypot(MAGNES.a, MAGNES.b) / 2, BLASZKA.d / 2) + 1.8;
  const off = art ? (ROZ + 4.6) / Math.sin(Math.atan2(W / 2, vtip - hinge)) : gm.off;
  const dolD = dol;
  let vm = vtip - off, dd = H - (vm - hinge);
  if (!(dd >= rr + 1 && dd <= dolD - rr - 1)) { dd = Math.min(Math.max(dd, rr + 1), dolD - rr - 1); vm = hinge + H - dd; }
  return { P, F, anchor, zap: { gora: [0, vm], dol: [0, -H / 2 - g - dd] }, rr, vtip, gm, bed, ag };
}
const foldPt = (p, f) => [p[0] * f[0] + f[2], p[1] * f[1] + f[3]];
const fold = (g, f) => {
  let r = g;
  if (f[0] < 0) r = r.mirror([1, 0]);
  if (f[1] < 0) r = r.mirror([0, 1]);
  return f[2] || f[3] ? r.translate(f[2], f[3]) : r;
};

// ---------- napisy ----------
export function textShape(t) {
  const font = FONTS[t.font] || FONTS.cormorant, size = 100;
  const path = font.getPath(t.text, 0, 0, size);
  const contours = []; let cur = [], x = 0, y = 0;
  const push = (px, py) => { cur.push([px, -py]); x = px; y = py; };
  for (const c of path.commands) {
    if (c.type === 'M') { if (cur.length > 2) contours.push(cur); cur = []; push(c.x, c.y); }
    else if (c.type === 'L') push(c.x, c.y);
    else if (c.type === 'Q') { const x0 = x, y0 = y; for (let i = 1; i <= 8; i++) { const k = i / 8, u = 1 - k; cur.push([u * u * x0 + 2 * u * k * c.x1 + k * k * c.x, -(u * u * y0 + 2 * u * k * c.y1 + k * k * c.y)]); } x = c.x; y = c.y; }
    else if (c.type === 'C') { const x0 = x, y0 = y; for (let i = 1; i <= 10; i++) { const k = i / 10, u = 1 - k; cur.push([u ** 3 * x0 + 3 * u * u * k * c.x1 + 3 * u * k * k * c.x2 + k ** 3 * c.x, -(u ** 3 * y0 + 3 * u * u * k * c.y1 + 3 * u * k * k * c.y2 + k ** 3 * c.y)]); } x = c.x; y = c.y; }
    else if (c.type === 'Z') { if (cur.length > 2) contours.push(cur); cur = []; }
  }
  if (cur.length > 2) contours.push(cur);
  if (!contours.length) return null;
  // litery moga sie nakladac (pismo odreczne): wspolny kierunek wg najwiekszego konturu
  let big = 0;
  for (const c of contours) { const v = G.area2(c); if (Math.abs(v) > Math.abs(big)) big = v; }
  let g = new G.CS(big < 0 ? contours.map((c) => c.slice().reverse()) : contours, 'Positive');
  if (g.isEmpty()) return null;
  const b = g.bounds(), w = b.max[0] - b.min[0], h = b.max[1] - b.min[1];
  const k = Math.min((t.width || 74) / w, (t.size || 20) / h);
  g = g.translate(-(b.min[0] + b.max[0]) / 2, -(b.min[1] + b.max[1]) / 2).scale([k, k]);
  g = g.offset(0.25 + (t.bold || 0), 'Round');
  return t.rot ? g.rotate(t.rot) : g;
}
// duze pola liter: kontur + rownolegla linia akcentowa (nigdy kratka)
function duo(g) {
  if (G.areaOf(g.offset(-1.5, 'Round')) < 14) return [g, G.empty()];
  return [g.subtract(g.offset(-1.15, 'Round')), g.offset(-2.0, 'Round').subtract(g.offset(-2.9, 'Round'))];
}

// ---------- obrazek -> kontury (maska juz policzona w interfejsie, kontury w jednostkach -0.5..0.5) ----------
export function motifShape(m) {
  if (!m.contours || !m.contours.length) return null;
  const s = m.size;
  let g = G.polyEO(m.contours.map((c) => c.map(([x, y]) => [x * s, y * s])));
  g = g.simplify(0.08);
  g = U([g, g.subtract(g.offset(-MINW, 'Round')).offset(MINW / 2 - 0.05, 'Round')]); // nic cienszego niz 2 sciezki
  return m.rot ? g.rotate(m.rot) : g;
}

// ---------- wzor z obrazka ----------
function artShape(list, name, size, thicken, gm) {
  if (!list || !list.length) return G.empty();
  let cs = list.map((c) => c.map(([u, v]) => artToPrint(name, size, u, v, gm)));
  // po odbiciach kierunek moze sie odwrocic: suma pol konturow musi byc dodatnia
  if (cs.reduce((a, c) => a + G.area2(c), 0) < 0) cs = cs.map((c) => c.slice().reverse());
  let g = new G.CS(cs, 'Positive').simplify(0.08);
  if (thicken > 0) g = g.offset(thicken, 'Round');
  return U([g, g.subtract(g.offset(-MINW / 2, 'Round').offset(MINW / 2, 'Round')).offset(0.2, 'Round')]);
}

// wzor z obrazka, wersja 2: gladkie kontury, proste ramki
const artCache = new Map(); // gotowe ksztalty: zmiana koloru, napisu czy ramki nie liczy wzoru od nowa
function artShape2(list, name, ag, ly, thicken, rough, hold) {
  if (!list || !list.length) return G.empty();
  let sum = 0;
  for (const c of list) for (const p of c) sum = (sum * 31 + p[0] * 1e5 + p[1] * 7e5) % 1e9;
  const key = JSON.stringify([name, list.length, sum, ag.poly, ly.width, ly.density, !!ly.art?.fine, thicken, !!rough, hold.need]), hit = artCache.get(key);
  if (hit) { hold.need = hit.need; return hit.polys.length ? G.polyPos(hit.polys) : G.empty(); }
  const g = artShape3(list, name, ag, ly, thicken, rough, hold);
  if (artCache.size > 24) artCache.delete(artCache.keys().next().value);
  artCache.set(key, { need: hold.need, polys: g.isEmpty() ? [] : g.toPolygons() });
  return g;
}
function artShape3(list, name, ag, ly, thicken, rough, hold) {
  let cs = list.map((c) => c.map(([u, v]) => ag.print(name, u, v)));
  if (cs.reduce((a, c) => a + G.area2(c), 0) < 0) cs = cs.map((c) => c.slice().reverse());
  if (rough) cs = cs.map((c) => (c.length > 14 ? c.filter((_, k) => k % 2 === 0) : c)); // szybka przymiarka dla automatu
  let g = new G.CS(cs, 'Positive');
  const t = thicken + (ly.width - 1) * 0.5, simple = Math.max(0, 1 - ly.density);
  if (simple > 0.02) { // mniejsza gestosc: bez najdrobniejszych odnog i kropek
    g = g.offset(-0.55 * simple, 'Miter', 2).offset(0.55 * simple, 'Miter', 2);
    g = U(G.components(g).filter((p) => p.area() > 14 * simple));
  }
  if (g.isEmpty()) return g;
  // cienkie linie: caly rysunek pogrubiony rowno o tyle samo, dzieki czemu brzegi zostaja gladkie
  const fine = ly.art?.fine ? 0.25 : 0.38, open = (x, r) => x.subtract(x.offset(-r, 'Miter', 2).offset(r + 0.03, 'Miter', 2));
  if (hold.need === undefined) {
    const thin = open(g, fine), A = G.areaOf(thin);
    let per = 0;
    if (A > 4) for (const c of thin.toPolygons()) for (let k = 0; k < c.length; k++) { const a = c[k], b = c[(k + 1) % c.length]; per += Math.hypot(b[0] - a[0], b[1] - a[1]); }
    hold.need = per ? Math.round(Math.min(0.2, Math.max(0, fine - A / per) * Math.min(1, A / G.areaOf(g) / 0.08)) * 100) / 100 : 0;
  }
  const all = t + hold.need;
  if (Math.abs(all) > 0.01) g = g.offset(all, 'Round').simplify(0.03);
  const rest = open(g, fine * 0.8);
  if (G.areaOf(rest) > 6) g = U([g, rest.offset(0.1, 'Round')]);
  g = g.offset(0.14, 'Round').offset(-0.14, 'Round').simplify(0.03); // szpary, ktorych drukarka i tak nie zostawi
  const tiny = ly.art?.fine ? 0.35 : 0.6, cs2 = g.toPolygons(), ok = cs2.filter((c) => G.area2(c) > 0 || G.area2(c) < -tiny);
  return ok.length < cs2.length ? G.polyPos(ok) : g;
}
// proste linie ramki w miejscu linii z obrazka
function straightFrame(panel, bands, k) {
  const out = [];
  let used = 0;
  bands.forEach(([a, b], i) => {
    const w = Math.max(i ? MINW : 1.6, (b - a)) * k, from = i ? Math.max((a + b) / 2 - w / 2, used + 0.75) : 0;
    const o = from ? panel.offset(-from, 'Miter', 3) : panel;
    if (!o.isEmpty()) out.push(o.subtract(o.offset(-w, 'Miter', 3)));
    used = from + w;
  });
  return { g: U(out), used };
}

// ---------- rozety ----------
export const ROSETTES = { auto: 'Wg stylu', platki: 'Płatki', promienie: 'Promienie', perly: 'Perły', muszla: 'Muszla', slonce: 'Słońce', koronka: 'Koronka' };
function rosette(z, rr, kind, k) {
  const out = [disc(z, rr + 0.4)];
  if (kind === 'promienie') for (let q = 0; q < 360; q += 15) out.push(line([pol(z, rr - 0.4, q), pol(z, rr + (q % 30 ? 2.6 : 4.2) * k, q)], 1.3));
  else if (kind === 'perly') for (let q = 0; q < 360; q += 30) out.push(disc(pol(z, rr + 1.9 * k, q), 1.9 * k));
  else if (kind === 'muszla') for (let q = 0; q < 360; q += 36) out.push(disc(pol(z, rr + 0.6, q), 3.1 * k));
  else if (kind === 'slonce') for (let q = 0; q < 360; q += 30) out.push(poly([pol(z, rr - 0.5, q - 11), pol(z, rr + 5 * k, q), pol(z, rr - 0.5, q + 11)]).offset(0.3, 'Round'));
  else if (kind === 'koronka') for (let q = 0; q < 360; q += 40) out.push(ring(pol(z, rr + 2.2 * k, q), 2.2 * k, 1.0));
  else for (let q = 0; q < 360; q += 45) { const p = G.almond(pol(z, rr - 0.4, q), pol(z, rr + 4.4 * k, q), 4.4 * k); out.push(G.closed(p, 1.0), line([p[0], pol(z, rr + 4.4 * k, q)], 0.9)); }
  return U(out);
}

// ---------- obrzeze klapki ----------
function edge(panel, kind, fr) {
  const lace = [], acc = [];
  const outer = 1.7 * fr.width;
  lace.push(G.boundary(panel, outer));
  const inner = panel.offset(-(outer + 2.5), 'Miter', 2);
  lace.push(G.boundary(inner, 0.9));
  const tor = panel.offset(-(outer + 1.15), 'Miter', 2);
  for (const c of tor.toPolygons()) {
    const L = [0];
    for (let i = 0; i < c.length; i++) { const a = c[i], b = c[(i + 1) % c.length]; L.push(L[i] + Math.hypot(b[0] - a[0], b[1] - a[1])); }
    const len = L[c.length];
    const at = (s) => { s = ((s % len) + len) % len; let i = 0; while (L[i + 1] < s) i++; const a = c[i], b = c[(i + 1) % c.length], t = (s - L[i]) / (L[i + 1] - L[i] || 1); return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, Math.atan2(b[1] - a[1], b[0] - a[0]) * 180 / Math.PI]; };
    const each = (step, f) => { const n = Math.max(3, Math.round(len / step)); for (let i = 0; i < n; i++) f(at(i * len / n), at((i + 0.5) * len / n), at((i + 1) * len / n), i); };
    if (kind === 'prazki') each(5, (p, m) => acc.push(line([p, m], 1.7)));
    else if (kind === 'kropki') each(5, (p) => acc.push(disc(p, 1.25)));
    else if (kind === 'falbanka') each(6.4, (p, m) => { acc.push(disc(m, 1.0)); lace.push(G.arc(m, 2.6, m[2] + 10, m[2] + 170, 0.95)); });
    else if (kind === 'zygzak') each(6.4, (p, m, q) => acc.push(line([pol(p, 1.1, p[2] - 90), pol(m, 1.1, m[2] + 90), pol(q, 1.1, q[2] - 90)], 0.9)));
    // szczebelki: lacza obie listwy ramki
    if (fr.rungs && !(fr.bezSzczebli && kind === 'kropki')) each(kind === 'gladka' ? 7 : 12.8, (p) => lace.push(line([pol(p, 1.6, p[2] + 90), pol(p, 1.6, p[2] - 90)], 0.9)));
  }
  return [U(lace), U(acc)];
}

// ---------- skala rysunku glownego ----------
function fitItems(items, c, k) {
  if (Math.abs(k - 1) < 0.06) return;
  for (const e of items) {
    const g = e.g.translate(-c[0], -c[1]).scale([k, k]).offset((1 - k) * 0.5, 'Round').translate(c[0], c[1]);
    if (!g.isEmpty()) e.g = g;
  }
}

// ---------- budowa ----------
// ustawienia wspolne dla calej koperty: nakladane na warstwy, same warstwy zostaja bez zmian
export const GLOBAL = { width: 1, density: 1, angle: 0, scale: 1, frame: 1 };
function withGlobal(d) {
  const g = { ...GLOBAL, ...d.global };
  if (Object.keys(GLOBAL).every((k) => g[k] === GLOBAL[k])) return d;
  const L = (l) => ({ ...l, width: l.width * g.width, density: l.density * g.density, angle: l.angle + g.angle });
  return {
    ...d, layers: { front: L(d.layers.front), back: L(d.layers.back), frame: { ...d.layers.frame, width: d.layers.frame.width * g.frame }, rosette: { ...d.layers.rosette, size: Math.min(1.4, d.layers.rosette.size * (1 + (g.scale - 1) / 2)) } },
    texts: d.texts.map((t) => ({ ...t, size: t.size * g.scale, width: t.width * g.scale, bold: (t.bold || 0) + (g.width - 1) * 0.4 })),
    ornaments: d.ornaments.map((o) => ({ ...o, size: o.size * g.scale, w: (o.w || 1.1) * g.width })),
    motif: d.motif ? { ...d.motif, size: d.motif.size * g.scale } : null,
  };
}

export function build(d0, opts = {}) {
  const t0 = Date.now(), d = withGlobal(d0);
  const lay = layout(d), { P, F, anchor, zap, rr } = lay;
  const occ = OCCASIONS[d.occasion] || OCCASIONS.slub;
  const stF = STYLES[d.layers.front.style], stB = STYLES[d.layers.back.style];
  const mk = (layer, seedOff) => {
    const items = [];
    const ctx = {
      items, ang: layer.angle, dens: layer.density, scale: layer.width, seed: layer.seed, motifs: occ.motifs,
      w: (v) => Math.max(MINW, v * layer.width), R: G.rng(layer.seed * 7919 + seedOff),
      add: (g, ac, trim) => items.push({ g, ac: !!ac, trim: !!trim }), hasText: false,
    };
    return ctx;
  };
  // elementy uzytkownika (napisy, ornamenty, obrazek) w ukladzie widoku
  const user = { srodek: [], lewa: [], prawa: [], dol: [], gora: [] };
  const handles = [];
  const place = (panel, x, y, g, kind, id, thick) => {
    if (!g) return;
    const moved = g.translate(anchor[panel][0] + x, anchor[panel][1] + y);
    user[panel].push({ g: fold(moved, F[panel]), kind, thick });
    const b = moved.bounds(); // uklad widoku
    handles.push({ kind, id, panel, x0: b.min[0], y0: b.min[1], x1: b.max[0], y1: b.max[1] });
  };
  d.texts.forEach((t, i) => t.text.trim() && place(t.panel, t.x, t.y, textShape(t), 'text', i));
  d.ornaments.forEach((o, i) => {
    const m = MOTIFS[o.type]; if (!m) return;
    place(o.panel, o.x, o.y, m.f([0, 0], o.size, o.rot, Math.max(MINW, o.w || 1.1)), 'orn', i);
    if (o.mirror && Math.abs(o.x) > 0.5) place(o.panel, -o.x, o.y, m.f([0, 0], o.size, 180 - o.rot, Math.max(MINW, o.w || 1.1)), 'orn', i);
  });
  if (d.motif) place(d.motif.panel, d.motif.x, d.motif.y, motifShape(d.motif), 'motif', 0);

  const frontText = d.texts.some((t) => t.panel === 'srodek' && t.text.trim()) || (d.motif && d.motif.panel === 'srodek');
  // bohater i pole przodu (widok odbiorcy)
  const front = mk(d.layers.front, 1); front.hasText = !!frontText;
  const W = d.size.W, H = d.size.H;
  const kSize = Math.min(W / 178, H / 102); // rysunek glowny rosnie z koperta, linie zostaja podobnej grubosci
  const fbox = [-W / 2, -H / 2, W / 2, H / 2];
  const hero = mk(d.layers.front, 2); hero.hasText = !!frontText;
  if (d.layers.front.hero !== false || stF.kolekcja) {
    // bohater mieszany z obrazkiem: gdy jest wlasny motyw na przodzie, bohater stylu ustepuje
    if (!(d.motif && d.motif.panel === 'srodek')) stF.hero(hero);
  }
  fitItems(hero.items, [0, 0], kSize);
  stF.field(front, fbox);
  // tyl: jedno ciagle pole w ukladzie widoku zamknietej koperty
  const back = mk(d.layers.back, 3);
  const vb = [-W / 2 - 2, -H / 2 - 2, W / 2 + 2, H / 2 + 2];
  for (const n of ['lewa', 'prawa', 'dol', 'gora']) { const b = fold(P[n], F[n]).bounds(); vb[0] = Math.min(vb[0], b.min[0]); vb[1] = Math.min(vb[1], b.min[1]); vb[2] = Math.max(vb[2], b.max[0]); vb[3] = Math.max(vb[3], b.max[1]); }
  stB.field(back, vb);
  // style kolekcji: osobny rysunek klapki zamykajacej i jeden ciagly rysunek bokow z dolem
  const top = stB.gora ? mk(d.layers.back, 4) : null;
  if (top) { stB.tyl(back); stB.gora(top); fitItems(back.items, [0, 0], kSize); fitItems(top.items, [0, 0], kSize); }

  const heroShape = U(hero.items.map((e) => e.g));
  // strefa bohatera: wzor tla omija go z odstepem
  const heroZone = heroShape.isEmpty() ? G.empty() : heroShape.offset(2.4, 'Round');

  const edgeKind = d.layers.frame.style === 'auto' ? stB.edge : d.layers.frame.style;
  const rosKind = d.layers.rosette.type === 'auto' ? stB.rozeta : d.layers.rosette.type;
  const parts = {}, empties = [], hold = {}, auto = d.auto !== false;
  let voids = 0, miss = 0;
  // rysunek z obrazka w jednym panelu: ksztalt, strefa bez ramki i sama ramka
  const artOf = (name) => {
    const isF = name === 'srodek', ly = d.layers[isF ? 'front' : 'back'], art = ly.style === 'wlasny' ? ly.art : null, panel = P[name], fr = d.layers.frame;
    if (art?.v !== 2) return null;
    const bands = art.bands || [], last = bands[bands.length - 1], mode = bands.length || art.frame === 'obraz' ? art.frame : 'mocna';
    const prog = 1.7 * fr.width + 2.5 + 0.9; // glebokosc ramki programu
    const artMap = lay.ag && ly === d.layers.back ? lay.ag : artGeo(art, d.size, lay.bed);
    let depth = 0, frame = null;
    if (mode === 'prosta') { frame = straightFrame(panel, bands, fr.width); depth = Math.max((last[0] + last[1]) / 2, frame.used - 0.35); } else if (mode === 'mocna') depth = Math.max(last ? last[1] + 0.15 : 0, prog - 0.35);
    else frame = { g: G.empty() };
    const clip = depth ? panel.offset(-depth, 'Miter', 3) : panel, get = (l) => (clip.isEmpty() ? G.empty() : artShape2(l, name, artMap, ly, art.thicken, opts.rough, hold).intersect(clip));
    return { a: get(art.panels[name]), b: get(art.acc?.[name]), depth, frame };
  };
  const arts = {}, joins = { dol: [], lewa: [], prawa: [] };
  for (const n of PANELS) if (!opts.only || opts.only.includes(n)) arts[n] = artOf(n);
  // szwy: linie klapki dolnej i bocznych spotykaja sie na skosach
  if (arts.dol && arts.lewa && arts.prawa && d.szwy !== false) {
    const q = Math.SQRT1_2, { sb } = lay.gm, full = (n) => fold(U([arts[n].a, arts[n].b]), F[n]);
    const low = full('dol'), w = Math.max(MINW, 1.15 * d.layers.back.width);
    for (const [n, x] of [['lewa', -1], ['prawa', 1]]) {
      const list = connectors(low, full(n), { O: [x * W / 2, -H / 2 + sb], t: [-x * q, q], n: [-x * q, -q], L: (d.size.dol - sb) / q, f: arts.dol.depth, w });
      for (const g of list) { joins.dol.push(fold(g, F.dol)); joins[n].push(fold(g, F[n])); }
    }
  }
  for (const name of PANELS) {
    if (opts.only && !opts.only.includes(name)) { parts[name] = { lace: G.empty(), acc: G.empty() }; continue; }
    const panel = P[name], f = F[name], isF = name === 'srodek';
    const fr = { ...d.layers.frame, bezSzczebli: !!(name === 'srodek' ? stF : stB).kolekcja };
    const inset = 1.7 * fr.width + 3.9;
    let area = panel.offset(-inset, 'Miter', 2);
    const z = zap[name];
    if (z) area = area.subtract(disc(z, rr + 5.8));
    const keep = user[name].map((u) => u.g.offset(2.2, 'Round'));
    if (keep.length) area = area.subtract(U(keep.map((k) => G.polyEO(k.toPolygons().filter((c) => G.area2(c) > 0)))));
    const lace = [], acc = [];
    const take = (items, clip, xf, cut) => {
      const cb = clip.isEmpty() ? null : clip.bounds();
      if (!cb) return;
      for (const e of items) {
        let g = xf ? fold(e.g, f) : e.g;
        const b = g.bounds();
        if (b.max[0] < cb.min[0] || b.min[0] > cb.max[0] || b.max[1] < cb.min[1] || b.min[1] > cb.max[1]) continue;
        const c = g.intersect(clip);
        if (c.isEmpty()) continue;
        if (e.trim || cut) {
          for (const p of G.components(c)) if (p.area() >= 4) (e.ac ? acc : lace).push(p);
        } else if (c.area() >= 0.93 * g.area()) (e.ac ? acc : lace).push(c);
      }
    };
    if (isF) {
      take(hero.items, area, true);
      take(front.items, heroZone.isEmpty() ? area : area.subtract(fold(heroZone, f)), true);
    } else {
      // akcent klapki (bohater tylu)
      const fl = mk(d.layers.back, 10 + PANELS.indexOf(name));
      let fzone = G.empty();
      if (name === 'gora' && d.layers.back.hero !== false && !user[name].length) {
        const a = anchor[name], c = [a[0], a[1]];
        if (name === 'gora') c[1] = a[1] + 3;
        if (name === 'dol') c[1] = -H / 2 + 14;
        stB.flap(fl, { c, name });
        fitItems(fl.items, c, kSize);
        const s = U(fl.items.map((e) => e.g));
        fzone = s.isEmpty() ? s : fold(s.offset(2.2, 'Round'), f);
        take(fl.items, area, true);
      }
      take(name === 'gora' && top ? top.items : back.items, fzone.isEmpty() ? area : area.subtract(fzone), true, name !== 'gora');
    }
    // wzor z obrazka
    const ly = d.layers[isF ? 'front' : 'back'], art = ly.style === 'wlasny' ? ly.art : null;
    let artFrame = null;
    if (art?.v === 2) {
      const A = arts[name], un = (g) => (keep.length && !g.isEmpty() ? g.subtract(U(keep)) : g);
      artFrame = A.frame;
      for (const [g, l] of [[A.a, lace], [A.b, acc]]) { const k = un(g); if (!k.isEmpty()) l.push(k); }
      if (joins[name]?.length) lace.push(un(U(joins[name])).intersect(panel));
    } else if (art) {
      let clip = art.frame ? panel.offset(-2, 'Miter', 2) : panel;
      // obraz jest juz dopasowany do wnetrza panelu (library.js), przycinanie to tylko zabezpieczenie
      if (keep.length) clip = clip.subtract(U(keep));
      const a = artShape(art.panels[name], name, d.size, ly.width - 1 + art.thicken, lay.gm).intersect(clip);
      const b = artShape(art.acc?.[name], name, d.size, ly.width - 1 + art.thicken, lay.gm).intersect(clip);
      if (!a.isEmpty()) lace.push(a);
      if (!b.isEmpty()) acc.push(b);
    }
    // bez duzych pustych pol
    let lg = U(lace), ag = U(acc);
    const fillArea = z ? area.subtract(disc(z, rr + 7)) : area;
    const wantFill = ly.fill !== false || (art && ly.density > 1.04);
    if (wantFill || auto) {
      // bez wypelniania automat dosypuje tylko tam, gdzie pustka jest za duza na druk
      const extra = fillGaps(fillArea, U([lg, ag, ...user[name].map((u) => u.g)]), d.layers[isF ? 'front' : 'back'], isF ? stF : stB, occ, wantFill ? 0 : (isF ? stF : stB).groszek ? 6.4 : 7.6);
      if (extra.lace.length) lg = U([lg, ...extra.lace]);
      if (extra.acc.length) ag = U([ag, ...extra.acc]);
      empties.push(...extra.left.map((p) => ({ panel: name, ...p })));
    }
    // obrzeze (klapki i przod)
    const [el, ea] = artFrame ? [artFrame.g, G.empty()] : art && art.v !== 2 && !art.frame ? [G.empty(), G.empty()] : edge(panel, edgeKind, fr);
    lg = U([lg, el]); ag = U([ag, ea]);
    // wzmocnienia
    if (d.reinforce.corners) {
      const b = panel.bounds(), tips = panel.toPolygons()[0] || [];
      for (let i = 0; i < tips.length; i++) {
        const p = tips[i], a = tips[(i + tips.length - 1) % tips.length], c = tips[(i + 1) % tips.length];
        const u = [a[0] - p[0], a[1] - p[1]], v = [c[0] - p[0], c[1] - p[1]], lu = Math.hypot(...u), lv = Math.hypot(...v);
        if (lu < 8 || lv < 8 || z && Math.hypot(p[0] - z[0], p[1] - z[1]) < rr + 12) continue;
        const q = (k, w) => [p[0] + u[0] / lu * k, p[1] + u[1] / lu * k], s = (k) => [p[0] + v[0] / lv * k, p[1] + v[1] / lv * k];
        lg = U([lg, line([q(8), s(8)], 1.2).intersect(panel)]);
      }
    }
    if (d.reinforce.hinge && name !== 'srodek') {
      // druga listwa przy zawiasie
      const b = panel.bounds();
      let bar = null;
      if (name === 'gora') bar = rect(b.min[0], b.min[1] + 3.4, b.max[0], b.min[1] + 4.8);
      if (name === 'dol') bar = rect(b.min[0], b.max[1] - 4.8, b.max[0], b.max[1] - 3.4);
      if (name === 'lewa') bar = rect(b.max[0] - 4.8, b.min[1], b.max[0] - 3.4, b.max[1]);
      if (name === 'prawa') bar = rect(b.min[0] + 3.4, b.min[1], b.min[0] + 4.8, b.max[1]);
      lg = U([lg, bar.intersect(panel)]);
    }
    // napisy / ornamenty / obrazek
    for (const u of user[name]) {
      const clip = panel.offset(-2, 'Miter', 2);
      if (u.kind === 'orn') { lg = U([lg, u.g.intersect(clip)]); continue; }
      const [kon, echo] = duo(u.g);
      lg = U([lg, kon.intersect(clip)]); ag = U([ag, echo.intersect(clip)]);
    }
    // rozeta w miejscu magnesu / blaszki
    if (z) {
      // rozeta miesci sie w klapce: platki nie sa ucinane na czubku
      let k = d.layers.rosette.size;
      while (k > 0.3 && !disc(z, rr + 4.8 * k + 0.95).subtract(panel).isEmpty()) k -= 0.05;
      let ro = rosette(z, rr, rosKind, k);
      const halo = rr + 4.8 * k + 0.4;
      lg = U([lg.subtract(disc(z, halo + 0.6)), ro]);
      ag = ag.subtract(disc(z, halo + 0.6).subtract(disc(z, rr)));
      ag = U([ag, ring(z, halo + 0.5, 0.9).intersect(panel)]);
      if (d.reinforce.rosette) {
        // konstrukcyjne zebra: od rozety do listew ramki
        const dirs = name === 'gora' ? [45, 135, 90] : [180, 0, 270];
        const ribs = dirs.map((a) => line([pol(z, rr, a), pol(z, 80, a)], 1.3));
        let rib = U(ribs).intersect(panel.offset(-1, 'Miter', 2));
        const near = G.components(rib.intersect(disc(z, name === 'gora' ? 30 : 34)));
        lg = U([lg, ...near]);
      }
    }
    ag = ag.intersect(panel);
    lg = lg.intersect(panel).subtract(ag);
    const clean = (g) => U(G.components(g.simplify(0.035)).filter((p) => p.area() >= 1.5));
    lg = clean(lg); ag = clean(ag);
    const marks = (d.pustki || []).filter((m) => m.panel === name).map((m) => ({ c: foldPt([anchor[name][0] + m.x, anchor[name][1] + m.y], f), r: m.r, okno: m.tryb === 'okno' }));
    if (auto || marks.length) {
      const fine = !!(art && art.fine), r = repair(U([lg, ag]), { lim: fine ? 0.24 : 0.38, wall: fine ? 0.8 : 1, keep: z ? disc(z, rr + 2) : null, k: z ? z.join() : '', marks, auto });
      voids += r.n; miss += r.miss; r.g = r.g.intersect(panel);
      ag = ag.isEmpty() ? ag : r.g.intersect(ag.offset(0.2, 'Round').subtract(lg)); lg = r.g.subtract(ag);
    }
    parts[name] = { lace: lg, acc: ag };
  }
  // przod = strona od stolu: geometria bohatera i pola byla w widoku, fold() juz ja odbil
  // wnetrza liter (np. w 8 albo O) to nie pustka we wzorze
  const inText = Object.fromEntries(PANELS.map((n) => [n, user[n].flatMap((u) => u.g.toPolygons().filter((c) => G.area2(c) > 0))]));
  return { lay, parts, handles, rr, empties, inText, voids, miss, joins: joins.dol.length, rosKind, edgeKind, ms: Date.now() - t0 };
}

const GRID = 0.9;
function fillGaps(area, occupied, layer, style, occ, least = 0) {
  const out = { lace: [], acc: [], left: [] };
  if (area.isEmpty()) return out;
  const b = area.bounds(), x0 = b.min[0] - 2, y0 = b.min[1] - 2, nx = Math.ceil((b.max[0] - x0 + 2) / GRID), ny = Math.ceil((b.max[1] - y0 + 2) / GRID);
  const busy = G.raster(occupied.toPolygons(), x0, y0, nx, ny, GRID), ins = G.raster(area.toPolygons(), x0, y0, nx, ny, GRID);
  for (let i = 0; i < busy.length; i++) if (!ins[i]) busy[i] = 1;
  for (let it = 0; it < (style.groszek ? 160 : 70); it++) {
    const df = G.distField(busy, nx, ny);
    let best = 0, k = -1;
    for (let i = 0; i < df.length; i++) if (df[i] > best) { best = df[i]; k = i; }
    const R = best * GRID;
    if (R < Math.max(least, 5.4 / Math.max(1, layer.density)) || k < 0) break;
    const c = [x0 + (k % nx + 0.5) * GRID, y0 + (Math.floor(k / nx) + 0.5) * GRID], r = Math.min(R - 1.8, 4.6), w = Math.max(MINW, layer.width);
    const ac = it % 3 === 1;
    (ac ? out.acc : out.lace).push(style.filler(c, r, w, layer.angle, it, occ.motifs));
    const cells = Math.ceil(((style.groszek || r) + 0.6) / GRID), ci = k % nx, cj = Math.floor(k / nx);
    for (let j = -cells; j <= cells; j++) for (let i = -cells; i <= cells; i++) if (i * i + j * j <= cells * cells) { const u = ci + i, v = cj + j; if (u >= 0 && v >= 0 && u < nx && v < ny) busy[v * nx + u] = 1; }
  }
  return out;
}

// zmierzony zaklad: szerokosc pasa, w ktorym zlozone boki leza pod klapka dolna
function overlap(lay) {
  const low = fold(lay.P.dol, lay.F.dol);
  return Math.min(...['lewa', 'prawa'].map((n) => {
    const s = low.intersect(fold(lay.P[n], lay.F[n]));
    let a = 0, b = 20;
    for (let i = 0; i < 12; i++) { const m = (a + b) / 2; if (!s.isEmpty() && !s.offset(-m / 2, 'Miter', 2).isEmpty()) a = m; else b = m; }
    return a;
  }));
}

// ---------- kontrola geometrii ----------
// progi kontroli w jednym miejscu: uzywa ich i zakladka Kontrola, i automat
export const issues = (l) => [l.thin >= Math.max(25, l.area * 0.005) && 'thin', l.gap >= 90 && 'gap', l.fat > 6 && 'fat', l.empty > 17 && 'empty'].filter(Boolean);
export const gripOk = ({ lay, rr }) => ['gora', 'dol'].every((n) => disc(lay.zap[n], rr + 0.6).subtract(lay.P[n]).isEmpty());
export function analyze(d, res, fast = false, only = PANELS) {
  const { parts, lay, rr } = res, { P, zap } = lay;
  const checks = [], marks = [];
  const add = (ok, name, info, level = 'err') => checks.push({ ok, name, info, level });
  let thinA = 0, gapA = 0, fatA = 0, area = 0, maxEmpty = 0, islands = 0;
  const fine = ['front', 'back'].some((k) => d.layers[k].style === 'wlasny' && d.layers[k].art?.fine), lim = fine ? 0.24 : 0.38;
  for (const n of only) {
    const all = U([parts[n].lace, parts[n].acc]); area += G.areaOf(all); islands += G.components(all).length;
    const thin = all.subtract(all.offset(-lim, 'Miter', 2).offset(lim + 0.07, 'Miter', 2));
    for (const c of G.components(thin)) if (c.area() > 0.8) { thinA += c.area(); const b = c.bounds(); marks.push({ t: 'thin', panel: n, x: (b.min[0] + b.max[0]) / 2, y: (b.min[1] + b.max[1]) / 2 }); }
    const gap = all.offset(0.2, 'Miter', 2).offset(-0.2, 'Miter', 2).subtract(all);
    for (const c of G.components(gap)) if (c.area() > 0.6) gapA += c.area();
    let fat = all;
    if (zap[n]) fat = fat.subtract(disc(zap[n], rr + 2));
    for (const c of G.components(fat.offset(-1.7, 'Miter', 2))) if (c.area() > 2) { fatA++; const b = c.bounds(); marks.push({ t: 'fat', panel: n, x: (b.min[0] + b.max[0]) / 2, y: (b.min[1] + b.max[1]) / 2 }); }
    // najwieksze puste kolo
    const inner = P[n].offset(-3, 'Miter', 2), b = inner.bounds(), x0 = b.min[0] - 2, y0 = b.min[1] - 2, nx = Math.ceil((b.max[0] - x0 + 2) / GRID), ny = Math.ceil((b.max[1] - y0 + 2) / GRID);
    const occ = G.raster(all.toPolygons(), x0, y0, nx, ny, GRID), txt = res.inText[n].length ? G.raster(res.inText[n], x0, y0, nx, ny, GRID) : null, ins = G.raster(inner.toPolygons(), x0, y0, nx, ny, GRID);
    for (let i = 0; i < occ.length; i++) if (!ins[i] || (txt && txt[i])) occ[i] = 1;
    const df = G.distField(occ, nx, ny);
    let best = 0, k = 0;
    for (let i = 0; i < df.length; i++) if (df[i] > best) { best = df[i]; k = i; }
    const dia = 2 * best * GRID;
    if (dia > maxEmpty) maxEmpty = dia;
    if (dia > 17) marks.push({ t: 'empty', panel: n, x: x0 + (k % nx + 0.5) * GRID, y: y0 + (Math.floor(k / nx) + 0.5) * GRID, r: dia / 2 });
  }
  const level = { area, thin: thinA, gap: gapA, fat: fatA, empty: maxEmpty }, bad = issues(level);
  if (fast) return { level };
  const m3 = meshes(d, res, false);
  const margin = Math.min(m3.bbox[0], m3.bbox[1], lay.bed.x - m3.bbox[2], lay.bed.y - m3.bbox[3]);
  add(margin >= 4, 'Margines na stole', `${margin.toFixed(1)} mm (min. 4)`);
  const grip = gripOk(res);
  add(grip, 'Zapięcie', grip ? 'magnes trafia dokładnie w blaszkę' : 'klapki za krótkie: gniazdo wychodzi poza klapkę');
  const ov = overlap(lay);
  add(ov >= 4.9, 'Zakład boków i dołu', ov >= 4.9 ? `${ov.toFixed(1)} mm na całym skosie` : `${ov.toFixed(1)} mm zamiast 5: przy tym rozmiarze stół nie mieści szerszych klapek`, 'warn');
  add(m3.floors, 'Dno gniazd zadrukowane', m3.floors ? 'magnes i blaszka mają pełne dno' : 'gniazdo byłoby przelotowe');
  add(m3.ok, 'Bryła szczelna (2-manifold)', m3.ok ? 'siatka poprawna' : 'błąd siatki');
  add(!bad.includes('thin'), `Detale cieńsze niż ~${fine ? '0,5' : '0,8'} mm`, `${thinA.toFixed(0)} mm² (ostre czubki slicer może pominąć)`, 'warn');
  add(!bad.includes('gap'), 'Szczeliny węższe niż 0,4 mm', `${gapA.toFixed(0)} mm² (mogą się zlać)`, 'warn');
  add(!bad.includes('fat'), 'Duże pełne plamy', `${fatA} miejsc szerszych niż 3,4 mm`, 'warn');
  add(!bad.includes('empty'), 'Największe puste pole', `ø ${maxEmpty.toFixed(1)} mm (zalecane ≤ 17)`, 'warn');
  const grams = m3.volume / 1000 * 1.27;
  return { checks, marks, stats: { area: Math.round(area), islands, grams: +grams.toFixed(1), margin: +margin.toFixed(1), bbox: m3.bbox.map((v) => +v.toFixed(1)), height: m3.height } };
}

// ---------- bryly 3D ----------
const height = (t) => +(PODLOGA + LH * Math.ceil((t + 0.08) / LH)).toFixed(2);
function sockets(lay) {
  const a = MAGNES.a + 0.3, b = MAGNES.b + 0.3, m = lay.zap.gora;
  return [rect(m[0] - a / 2, m[1] - b / 2, m[0] + a / 2, m[1] + b / 2), disc(lay.zap.dol, BLASZKA.d / 2 + 0.2)];
}
const toBed = (g, bed) => g.rotate(45).translate(bed.x / 2, bed.y / 2);
function solid(flat, lay, rr) {
  const [gm, gb] = sockets(lay), holes = toBed(U([gm, gb]), lay.bed);
  const bed = toBed(flat, lay.bed).simplify(0.02);
  if (bed.isEmpty()) return null;
  const up = bed.subtract(holes);
  const parts = [bed.extrude(BAZA).subtract(holes.extrude(1).translate([0, 0, PODLOGA]))];
  for (const [z, t] of [[lay.zap.gora, MAGNES.t], [lay.zap.dol, BLASZKA.t]]) {
    const ro = toBed(disc(z, rr), lay.bed).subtract(holes).intersect(up);
    if (G.areaOf(ro) > 0.5 * Math.PI * rr * rr - 45) parts.push(ro.extrude(height(t) - BAZA).translate([0, 0, BAZA]));
  }
  return G.MF.union(parts);
}
function meshOf(m) {
  const mesh = m.getMesh(), n = mesh.numProp, V = new Float32Array(mesh.vertProperties.length / n * 3);
  for (let i = 0; i < V.length / 3; i++) for (let k = 0; k < 3; k++) V[i * 3 + k] = mesh.vertProperties[i * n + k];
  return { V, F: new Uint32Array(mesh.triVerts) };
}
export function meshes(d, res, split = true) {
  const { parts, lay, rr } = res;
  const lace = U(PANELS.map((n) => parts[n].lace)), acc = U(PANELS.map((n) => parts[n].acc));
  const all = U([lace, acc]);
  const one = solid(all, lay, rr);
  const out = { one: meshOf(one), ok: one.status() === 'NoError' && !one.isEmpty(), volume: one.volume() };
  if (split && d.colorMode === 2 && !acc.isEmpty()) {
    const a = solid(lace, lay, rr), b = solid(acc, lay, rr);
    out.lace = meshOf(a); out.acc = meshOf(b);
    out.ok = out.ok && a.status() === 'NoError' && b.status() === 'NoError';
    a.delete(); b.delete();
  }
  const bb = one.boundingBox();
  out.bbox = [bb.min[0], bb.min[1], bb.max[0], bb.max[1]];
  out.height = +bb.max[2].toFixed(2);
  const bed = toBed(all, lay.bed), holes = toBed(U(sockets(lay)), lay.bed);
  out.floors = G.areaOf(holes.subtract(bed.offset(0.02, 'Round'))) < 0.5;
  one.delete();
  return out;
}

// kupon testowy gniazd i linii
export function coupon(bed = { x: 220, y: 220 }) {
  const plate = rect(0, 0, 60, 34).subtract(rect(1.6, 1.6, 58.4, 32.4));
  const g = [plate];
  [0.45, 0.86, 1.2, 1.6].forEach((w, i) => g.push(line([[1, 4 + i * 4], [28, 4 + i * 4]], w)));
  for (let i = 4; i < 7; i++) g.push(line([[1, 4 + i * 4], [28, 4 + i * 4]], 0.86));
  const a = [37.5, 17], b = [51.5, 17];
  g.push(disc(a, 6.6), disc(b, 7.2), line([a, b], 0.86), line([[28, 17], a], 0.86), line([b, [59, 17]], 0.86));
  const base = U(g), ga = rect(a[0] - 4.15, a[1] - 2.15, a[0] + 4.15, a[1] + 2.15), gb = disc(b, 5.2), holes = U([ga, gb]);
  const ro = U([disc(a, 6.2).subtract(ga), disc(b, 6.8).subtract(gb)]);
  const m = G.MF.union([base.extrude(PODLOGA), base.subtract(holes).extrude(BAZA - PODLOGA).translate([0, 0, PODLOGA]), ro.extrude(height(1) - BAZA).translate([0, 0, BAZA])]).translate([bed.x / 2 - 30, bed.y / 2 - 17, 0]);
  const out = meshOf(m);
  m.delete();
  return out;
}

// dane do rysowania
export function draw(d, res) {
  const { parts, lay } = res, { P, F, anchor, zap } = lay;
  const out = { panels: {}, fold: F, anchor, zap, rr: res.rr, W: d.size.W, H: d.size.H, G: d.size.G, bed: lay.bed, pole: (lay.ag ? Math.max(...PANELS.flatMap((n) => P[n].toPolygons().flat().map((p) => Math.abs(p[0]) + Math.abs(p[1])))) : Math.max(lay.gm.s, lay.gm.reach + lay.gm.hinge)) / Math.SQRT2, handles: res.handles, rosKind: res.rosKind, edgeKind: res.edgeKind, voids: res.voids, miss: res.miss, ms: res.ms };
  const [gm, gb] = sockets(lay);
  out.sockets = { gora: gm.toPolygons(), dol: gb.toPolygons() };
  for (const n of PANELS) out.panels[n] = { outline: P[n].toPolygons(), lace: parts[n].lace.toPolygons(), acc: parts[n].acc.toPolygons() };
  return out;
}
export { G };
