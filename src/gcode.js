// Kontrola pocietego G-code (Creality Print / OrcaSlicer) przed drukiem na tiulu
export function parseGcode(text) {
  const layers = [], pauses = [], meta = {}, names = ['layer_height', 'initial_layer_print_height', 'nozzle_temperature', 'nozzle_temperature_initial_layer', 'textured_plate_temp', 'textured_plate_temp_initial_layer', 'filament_type', 'filament_flow_ratio', 'nozzle_diameter', 'printer_model', 'brim_type', 'enable_support'];
  let x = 0, y = 0, z = 0, cur = null, rel = true, e = 0, lowTravel = 0, eTotal = 0, time = '', paused = false;
  const bb = [1e9, 1e9, -1e9, -1e9];
  const newLayer = (h) => { cur = { z: h, seg: [] }; layers.push(cur); };
  for (const raw of text.split('\n')) {
    const l = raw.trim();
    if (!l) continue;
    if (l[0] === ';') {
      let m;
      if ((m = l.match(/^; (\w+) = (.*)/)) && names.includes(m[1])) meta[m[1]] = m[2].trim();
      else if (l.startsWith(';Z:')) newLayer(parseFloat(l.slice(3)));
      else if ((m = l.match(/estimated printing time.*?[=:]\s*(.+)$/i))) time = m[1];
      continue;
    }
    if (/^(PAUSE\b|M600\b|M601\b|M0\b|M25\b|M400 U1)/.test(l)) { pauses.push(cur ? cur.z : null); paused = true; continue; }
    if (l.startsWith('M82')) rel = false;
    if (l.startsWith('M83')) rel = true;
    if (l.startsWith('G92')) { const m = l.match(/E(-?[\d.]+)/); if (m) e = parseFloat(m[1]); continue; }
    if (!/^G[0123] /.test(l)) continue;
    const p = {};
    for (const m of l.split(';')[0].matchAll(/\b([XYZE])(-?\d*\.?\d+)/g)) p[m[1]] = parseFloat(m[2]);
    const nx = p.X ?? x, ny = p.Y ?? y, nz = p.Z ?? z;
    let de = 0;
    if (p.E !== undefined) { de = rel ? p.E : p.E - e; e = p.E; }
    const moved = p.X !== undefined || p.Y !== undefined;
    if (cur && moved && de > 0) {
      cur.seg.push(x, y, nx, ny);
      eTotal += de;
      bb[0] = Math.min(bb[0], x, nx); bb[1] = Math.min(bb[1], y, ny); bb[2] = Math.max(bb[2], x, nx); bb[3] = Math.max(bb[3], y, ny);
    } else if (paused && moved && nz < 0.6 && Math.hypot(nx - x, ny - y) > 5) lowTravel++;
    x = nx; y = ny; z = nz;
  }
  return { layers: layers.filter((a) => a.seg.length), pauses, meta, bb, lowTravel, grams: eTotal * Math.PI * 0.875 ** 2 / 1000 * 1.27, time };
}

export function checkGcode(g, design, bed = { x: 220, y: 220 }) {
  const out = [], add = (ok, name, info, level = 'err') => out.push({ ok, name, info, level });
  const zs = g.layers.map((l) => +l.z.toFixed(2));
  add(g.layers.length > 0, 'Warstwy', zs.length ? zs.join(', ') + ' mm' : 'nie znaleziono znaczników ;Z: (to nie jest G-code z Orca / Creality Print?)');
  add(g.pauses.length === 1 && g.pauses[0] !== null && Math.abs(g.pauses[0] - 0.36) < 0.01, 'Pauza na tiul', g.pauses.length ? `${g.pauses.length} × przed warstwą ${g.pauses.join(', ')} (ma być jedna, przed 0.36)` : 'brak pauzy, tiul nie zostanie wtopiony');
  add(zs.length > 1 && Math.abs(zs[0] - 0.2) < 0.01 && Math.abs(zs[1] - 0.36) < 0.01, 'Wysokość warstw', `pierwsze: ${zs.slice(0, 2).join(' / ')} (wzorzec 0,2 + 0,16)`, 'warn');
  const has = g.layers.length > 0;
  const m = has ? Math.min(g.bb[0], g.bb[1], bed.x - g.bb[2], bed.y - g.bb[3]) : -1;
  add(has && m >= 4, 'Margines na tiul', has ? `X ${g.bb[0].toFixed(1)}–${g.bb[2].toFixed(1)}, Y ${g.bb[1].toFixed(1)}–${g.bb[3].toFixed(1)}; margines ${m.toFixed(1)} mm` : 'brak ruchów drukujących');
  if (design && has) {
    const w = g.bb[2] - g.bb[0], h = g.bb[3] - g.bb[1], W = design[2] - design[0], H = design[3] - design[1];
    add(Math.abs(w - W) < 2.5 && Math.abs(h - H) < 2.5, 'Zgodność z otwartym projektem', `G-code ${w.toFixed(1)}×${h.toFixed(1)} mm, projekt ${W.toFixed(1)}×${H.toFixed(1)} mm`, 'warn');
  }
  add(zs.length > 0 && Math.max(...zs) <= 1.7, 'Maksymalna wysokość', zs.length ? `${Math.max(...zs)} mm (rozety do 1,64)` : '-', 'warn');
  add(g.lowTravel === 0, 'Przejazdy po pauzie nisko nad tiulem', g.lowTravel ? `${g.lowTravel} przejazdów poniżej 0,6 mm` : 'nie wykryto', 'warn');
  const t = g.meta.filament_type;
  add(!t || /PETG/i.test(t), 'Filament', t ? `${t} (wzorzec: CR-PETG)` : 'brak informacji w pliku', 'warn');
  const n = parseFloat(g.meta.nozzle_diameter || '0.4');
  add(Math.abs(n - 0.4) < 0.01, 'Dysza', `${n} mm`, 'warn');
  add(!/1|true/.test(g.meta.enable_support || '0'), 'Podpory', /1|true/.test(g.meta.enable_support || '0') ? 'włączone, wyłącz' : 'wyłączone / brak', 'warn');
  return out;
}
