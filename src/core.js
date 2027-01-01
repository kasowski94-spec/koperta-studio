import { BEDS, bedOf } from './format.js';
import Module from 'manifold-3d';
import * as E from './engine.js';
import { stl, threeMF, svg } from './export.js';

let ready = null;
export function init({ wasm, fonts }) {
  ready = (async () => {
    const m = await Module({ wasmBinary: wasm });
    m.setup(); E.G.initGeo(m);
    for (const [n, b] of Object.entries(fonts)) E.setFont(n, b);
  })();
  return ready;
}

// automatyczne dopasowanie: szuka grubosci i gestosci, przy ktorych najmniej detali jest za cienkich albo zlanych
function tune(d) {
  const art = ['front', 'back'].some((k) => d.layers[k].art && d.layers[k].style === 'wlasny'), only = art ? ['srodek'] : ['srodek', 'gora'];
  const at = (g) => { const x = { ...d, global: { ...E.GLOBAL, ...d.global, ...g } }, r = E.analyze(x, E.build(x, { only, rough: true }), true, only).level; E.G.cleanup(); return r; };
  let best = null, start = null;
  // kara za linie za cienkie, szpary i plamy, ale tez za zalanie wzoru filamentem
  const cost = (l, g) => l.thin / 40 + l.gap / 60 + l.fat / 2 + Math.max(0, l.empty - 15) / 2 + Math.max(0, l.area / start.area - 1) * 7 + Math.abs(g.width - 1) * 1.5 + Math.abs(g.density - 1) * 2;
  const attempt = (g) => { const l = at(g); if (!start) start = l; const c = cost(l, g); if (!best || c < best.c - 0.02) best = { c, g, l }; return c; };
  const c0 = attempt({ width: 1, density: 1 });
  if (c0 > 0.35) {
    const c1 = attempt({ width: 1.15, density: 1 });
    if (c1 < c0) attempt({ width: 1.3, density: 1 }); else attempt({ width: 0.9, density: 1 });
    const c2 = attempt({ width: best.g.width, density: 0.85 });
    if (!art && c2 > best.c) attempt({ width: best.g.width, density: 1.1 });
  }
  return { global: best.g, before: start, after: best.l };
}

// ostatnio policzony projekt: kontrola i eksport nie licza go drugi raz
let last = { key: '', res: null };
function run(msg) {
  const d = msg.design;
  const key = JSON.stringify(d ? { ...d, name: 0, lib: 0, locks: 0 } : '');
  if (key !== last.key || !d) { last = { key: '', res: null }; E.G.cleanup(); }
  if (msg.type === 'tune') { last = { key: '', res: null }; E.G.cleanup(); return tune(d); }
  const bed = bedOf(d || {}), opt = { profile: !!BEDS[bed.k]?.profil, pause: msg.pause || BEDS[bed.k]?.pauza || 'PAUSE' };
  if (msg.type === 'coupon') {
    last = { key: '', res: null };
    const m = E.coupon(msg.design?.bed);
    return { files: { 'kupon_test.3mf': threeMF([['kupon_test', m]], opt), 'kupon_test.stl': stl(m) } };
  }
  const res = last.res || E.build(d);
  last = { key, res };
  const out = { draw: E.draw(d, res) };
  if (msg.analyze) out.analysis = E.analyze(d, res);
  if (msg.type === 'export') {
    const m = E.meshes(d, res), n = msg.name, files = {};
    const want = (k) => msg.what.includes(k);
    if (!m.ok) throw new Error('Siatka nie jest szczelna, eksport przerwany.');
    if (want('3mf')) {
      files[`${n}_1kolor.3mf`] = threeMF([[n, m.one]], opt);
      if (m.lace) files[`${n}_2kolory.3mf`] = threeMF([['kolor1_koronka', m.lace], ['kolor2_akcent', m.acc]], opt);
    }
    if (want('stl')) {
      files[`${n}_1kolor.stl`] = stl(m.one);
      if (m.lace) { files[`${n}_kolor1_koronka.stl`] = stl(m.lace); files[`${n}_kolor2_akcent.stl`] = stl(m.acc); }
    }
    if (want('svg')) { files[`${n}_zlozona.svg`] = svg(out.draw, d.colors, 'view'); files[`${n}_stol.svg`] = svg(out.draw, d.colors, 'stol'); }
    out.files = files;
  }
  return out;
}

export async function handle(msg) {
  try {
    await ready;
    return { id: msg.id, ok: true, out: run(msg) };
  } catch (e) {
    last = { key: '', res: null };
    return { id: msg.id, ok: false, error: String((e && e.message) || e) };
  } finally {
    if (!last.res) try { E.G.cleanup(); } catch (e) { /* nic */ }
  }
}
