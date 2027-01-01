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

function run(msg) {
  const d = msg.design;
  const bed = bedOf(d || {}), opt = { profile: !!BEDS[bed.k]?.profil, pause: msg.pause || BEDS[bed.k]?.pauza || 'PAUSE' };
  if (msg.type === 'coupon') {
    const m = E.coupon(msg.design?.bed);
    return { files: { 'kupon_test.3mf': threeMF([['kupon_test', m]], opt), 'kupon_test.stl': stl(m) } };
  }
  const res = E.build(d);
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
    return { id: msg.id, ok: false, error: String((e && e.message) || e) };
  } finally {
    try { E.G.cleanup(); } catch (e) { /* nic */ }
  }
}
