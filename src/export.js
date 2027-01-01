import { zipSync, strToU8 } from 'fflate';
import PROFIL from '../assets/profil_k1c.json';
import { PAUZA } from './engine.js';

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

export function stl({ V, F }) {
  const n = F.length / 3, buf = new ArrayBuffer(84 + n * 50), d = new DataView(buf);
  d.setUint32(80, n, true);
  let o = 84;
  for (let i = 0; i < n; i++) {
    const p = [0, 1, 2].map((k) => F[i * 3 + k] * 3);
    const u = [0, 1, 2].map((k) => V[p[1] + k] - V[p[0] + k]), v = [0, 1, 2].map((k) => V[p[2] + k] - V[p[0] + k]);
    const nx = u[1] * v[2] - u[2] * v[1], ny = u[2] * v[0] - u[0] * v[2], nz = u[0] * v[1] - u[1] * v[0], L = Math.hypot(nx, ny, nz) || 1;
    [nx / L, ny / L, nz / L].forEach((x) => { d.setFloat32(o, x, true); o += 4; });
    for (const q of p) for (let k = 0; k < 3; k++) { d.setFloat32(o, V[q + k], true); o += 4; }
    o += 2;
  }
  return new Uint8Array(buf);
}

// meshes: [[nazwa, {V,F}]] -> jeden obiekt z czesciami; pauza na tiul zapisana w projekcie
export function threeMF(meshes, { profile = true, pause = 'PAUSE' } = {}) {
  const x = ['<?xml version="1.0" encoding="UTF-8"?><model unit="millimeter" xmlns="http://schemas.microsoft.com/3dmanufacturing/core/2015/02"><metadata name="Application">OrcaSlicer-2.5.5</metadata><metadata name="OrcaSlicer">2.5.5</metadata><resources>'];
  const f = (v) => +v.toFixed(4);
  meshes.forEach(([name, { V, F }], i) => {
    x.push(`<object id="${i + 1}" name="${esc(name)}" type="model"><mesh><vertices>`);
    for (let k = 0; k < V.length; k += 3) x.push(`<vertex x="${f(V[k])}" y="${f(V[k + 1])}" z="${f(V[k + 2])}"/>`);
    x.push('</vertices><triangles>');
    for (let k = 0; k < F.length; k += 3) x.push(`<triangle v1="${F[k]}" v2="${F[k + 1]}" v3="${F[k + 2]}"/>`);
    x.push('</triangles></mesh></object>');
  });
  const top = meshes.length + 1;
  x.push(`<object id="${top}" name="koperta" type="model"><components>`);
  for (let i = 1; i < top; i++) x.push(`<component objectid="${i}"/>`);
  x.push(`</components></object></resources><build><item objectid="${top}"/></build></model>`);
  const parts = meshes.map(([n], i) => `<part id="${i + 1}" subtype="normal_part"><metadata key="name" value="${esc(n)}"/><metadata key="extruder" value="1"/></part>`).join('');
  const files = {
    '[Content_Types].xml': strToU8('<?xml version="1.0"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="model" ContentType="application/vnd.ms-package.3dmanufacturing-3dmodel+xml"/></Types>'),
    '_rels/.rels': strToU8('<?xml version="1.0"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Target="/3D/3dmodel.model" Id="r0" Type="http://schemas.microsoft.com/3dmanufacturing/2013/01/3dmodel"/></Relationships>'),
    '3D/3dmodel.model': strToU8(x.join('')),
    'Metadata/model_settings.config': strToU8(`<?xml version="1.0" encoding="UTF-8"?><config><object id="${top}"><metadata key="name" value="koperta"/><metadata key="extruder" value="1"/>${parts}</object><plate><metadata key="plater_id" value="1"/><model_instance><metadata key="object_id" value="${top}"/><metadata key="instance_id" value="0"/></model_instance></plate></config>`),
  };
  // profil zawiera start G-code dla K1C, dlatego dla innych drukarek go nie dolaczamy
  if (profile) files['Metadata/project_settings.config'] = strToU8(JSON.stringify(PROFIL, null, 1));
  if (pause) files['Metadata/custom_gcode_per_layer.xml'] = strToU8(`<?xml version="1.0" encoding="utf-8"?><custom_gcodes_per_layer><plate><plate_info id="1"/><layer top_z="${PAUZA}" type="1" extruder="1" color="" extra="" gcode="${esc(pause)}"/><mode value="SingleExtruder"/></plate></custom_gcodes_per_layer>`);
  return zipSync(files, { level: 6 });
}

const pathD = (polys, f) => polys.map((c) => 'M' + c.map((p) => { const q = f(p); return q[0].toFixed(2) + ' ' + q[1].toFixed(2); }).join('L') + 'Z').join('');

// SVG w milimetrach: uklad na stole (jak w slicerze) albo przod i tyl zlozonej koperty
export function svg(dr, colors, mode) {
  const head = (w, h) => `<?xml version="1.0" encoding="UTF-8"?>\n<svg xmlns="http://www.w3.org/2000/svg" width="${w}mm" height="${h}mm" viewBox="0 0 ${w} ${h}">`;
  if (mode === 'stol') {
    const c = Math.SQRT1_2, { x: bx, y: by } = dr.bed, f = (p) => [bx / 2 + (p[0] - p[1]) * c, by / 2 - (p[0] + p[1]) * c];
    let s = head(bx, by);
    for (const [n, p] of Object.entries(dr.panels)) {
      s += `<g id="${n}"><path class="koronka" fill="${colors.lace}" d="${pathD(p.lace, f)}"/><path class="akcent" fill="${colors.accent}" d="${pathD(p.acc, f)}"/></g>`;
    }
    s += `<g id="gniazda" fill="none" stroke="#ff0000" stroke-width="0.2"><path d="${pathD([...dr.sockets.gora, ...dr.sockets.dol], f)}"/></g>`;
    return s + '</svg>';
  }
  const W = dr.W + 10, H = dr.H + 10;
  let s = head(W * 2 + 5, H);
  [['przod', ['srodek']], ['tyl', ['lewa', 'prawa', 'dol', 'gora']]].forEach(([id, names], i) => {
    const ox = i * (W + 5);
    s += `<g id="${id}"><rect x="${ox}" y="0" width="${W}" height="${H}" fill="${colors.tulle}"/>`;
    for (const n of names) {
      const t = dr.fold[n], f = (p) => [ox + p[0] * t[0] + t[2] + W / 2, H / 2 - (p[1] * t[1] + t[3])], p = dr.panels[n];
      s += `<g id="${id}-${n}">`;
      if (id === 'tyl') s += `<path fill="${colors.tulle}" fill-opacity="0.9" d="${pathD(p.outline, f)}"/>`;
      s += `<path fill="${colors.lace}" d="${pathD(p.lace, f)}"/><path fill="${colors.accent}" d="${pathD(p.acc, f)}"/></g>`;
    }
    s += '</g>';
  });
  return s + '</svg>';
}
