import { BEDS, bedOf, autoDol } from './format.js';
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

// Automatyczne dopasowanie: naprawa miejsc pod druk, a gdy to nie wystarcza, coraz mocniejsze uproszczenie wzoru.
// Kazda proba jest sprawdzana pelna kontrola, wiec wynik zgadza sie z tym, co pokaze zakladka Kontrola.
function tune(d) {
  const g0 = { ...E.GLOBAL, ...d.global }, out = { auto: true, global: g0, dol: null };
  const test = (x) => { const r = E.build(x), l = E.analyze(x, r, true).level, grip = E.gripOk(r); E.G.cleanup(); return { l, grip, left: E.issues(l) }; };
  const before = test(d);
  if (!before.grip) out.dol = autoDol(d.size.W, d.size.H, bedOf(d));
  const size = out.dol ? { ...d.size, dol: out.dol } : d.size;
  let best = null;
  for (const [w, k] of [[g0.width, g0.density], [1, 1], [1, 0.85], [0.9, 0.85], [0.9, 0.7], [0.85, 0.6]]) {
    const global = { ...g0, width: w, density: k }, t = test({ ...d, size, auto: true, global });
    if (!best || t.left.length < best.left.length) best = { ...t, global };
    if (!best.left.length) break;
  }
  return { ...out, global: best.global, before, after: best };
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
