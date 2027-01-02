// Auto-dopasowanie: trudne, losowe projekty maja po nim przejsc kontrole bez uwag. node test/auto.mjs [ile]
import fs from 'fs';
import * as esbuild from 'esbuild';
const out = `/tmp/ks-core-${process.pid}.mjs`;
// CZESC=0/4 liczy co czwarty projekt: cztery procesy naraz koncza sie czterokrotnie szybciej
const [cz, ile] = (process.env.CZESC || '0/1').split('/').map(Number);
await esbuild.build({ entryPoints: ['src/core.js'], bundle: true, format: 'esm', platform: 'node', outfile: out, loader: { '.json': 'json' }, logLevel: 'error', banner: { js: "import{createRequire as cR}from'module';const require=cR(import.meta.url);" } });
const C = await import(out), { STYLES, GENERATOR_STYLES } = await import('../src/styles.js'), { autoDol, BEDS, SIZES, fits } = await import('../src/format.js');
const buf = (f) => { const b = fs.readFileSync(f); return b.buffer.slice(b.byteOffset, b.byteOffset + b.length); };
await C.init({ wasm: buf('node_modules/manifold-3d/manifold.wasm'), fonts: { poiret: buf('assets/PoiretOne-Regular.sub.ttf'), cormorant: buf('assets/CormorantGaramond.sub.ttf'), vibes: buf('assets/GreatVibes-Regular.sub.ttf') } });
let seed = 11; const R = () => (seed = (seed * 16807) % 2147483647) / 2147483647, pick = (a) => a[Math.floor(R() * a.length)];
const N = +process.argv[2] || 20, bed = { k: 'k1c', x: 220, y: 220 }; let bad = 0;
const list = process.argv[3] ? [JSON.parse(fs.readFileSync(process.argv[3]))] : Array.from({ length: N }, () => {
  const z = pick(SIZES.filter((s) => fits(s.W, s.H, bed))), L = () => ({ style: pick(GENERATOR_STYLES), density: 0.65 + R() * 0.85, width: 0.85 + R() * 0.65, angle: pick([-90, -45, 0, 15, 30, 75]), seed: 1 + Math.floor(R() * 900), hero: R() < 0.85, fill: R() < 0.6 });
  return { occasion: pick(['slub', 'swieta', 'urodziny']), colorMode: 1 + (R() < 0.5), bed, auto: false, size: { W: z.W, H: z.H, G: 3.5, dol: autoDol(z.W, z.H, bed) }, layers: { front: L(), back: L(), frame: { style: pick(['auto', 'kropki', 'falbanka', 'gladka']), width: 1 + R() * 0.6, rungs: R() < 0.5 }, rosette: { type: 'auto', size: 0.8 + R() * 0.5 } }, reinforce: { corners: R() < 0.5, hinge: R() < 0.5, rosette: R() < 0.5 }, texts: [{ text: pick(['Łucja & Żaneta', '18']), font: pick(['poiret', 'cormorant', 'vibes']), panel: 'srodek', x: 0, y: -10, size: 8 + R() * 30, width: 20 + R() * 90, rot: 0 }], ornaments: [], motif: null };
});
for (const [i, d] of list.entries()) {
  if (i % ile !== cz) continue;
  const t0 = Date.now(), t = (await C.handle({ id: 1, type: 'tune', design: d })); if (!t.ok) throw new Error(t.error);
  const g = t.out, x = { ...d, auto: g.auto, global: g.global, size: g.dol ? { ...d.size, dol: g.dol } : d.size }, t1 = Date.now();
  const a = (await C.handle({ id: 2, type: 'build', design: x, analyze: true })).out.analysis, w = a.checks.filter((c) => !c.ok);
  if (w.length) bad++;
  console.log(i, d.size.W + 'x' + d.size.H, d.layers.front.style + d.layers.back.style, 'przed:', g.before.left.join(',') || '-', '| po:', w.map((c) => c.name + ' ' + c.info).join('; ') || 'czysto', `| ${g.global.width}/${g.global.density} ${((t1 - t0) / 1000).toFixed(1)} s`);
}
console.log(bad ? `NIE PRZESZŁO: ${bad}` : 'Wszystkie czyste');
process.exit(bad ? 1 : 0);
