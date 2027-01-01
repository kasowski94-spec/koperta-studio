// Rysowanie 2D: tiul, filament z cieniem i polyskiem
const cache = new WeakMap();
function path(polys) {
  const p = new Path2D();
  for (const c of polys) { c.forEach((q, i) => (i ? p.lineTo(q[0], q[1]) : p.moveTo(q[0], q[1]))); p.closePath(); }
  return p;
}
export function paths(dr) {
  let c = cache.get(dr);
  if (!c) {
    c = {};
    for (const [n, p] of Object.entries(dr.panels)) c[n] = { outline: path(p.outline), lace: path(p.lace), acc: path(p.acc) };
    cache.set(dr, c);
  }
  return c;
}

const nets = new Map();
function net(ctx, color) {
  let c = nets.get(color);
  if (!c) {
    c = document.createElement('canvas'); c.width = 12; c.height = 21;
    const x = c.getContext('2d');
    const light = lum(color) < 0.4;
    x.strokeStyle = light ? 'rgba(255,255,255,.13)' : 'rgba(0,0,0,.11)'; x.lineWidth = 0.9;
    const hex = (cx, cy) => { x.beginPath(); for (let i = 0; i < 7; i++) { const a = Math.PI / 3 * i + Math.PI / 2; x.lineTo(cx + 7 * Math.cos(a), cy + 7 * Math.sin(a)); } x.stroke(); };
    for (const [u, v] of [[0, 0], [12, 0], [6, 10.5], [0, 21], [12, 21]]) hex(u, v);
    nets.set(color, c);
  }
  return ctx.createPattern(c, 'repeat');
}
export const lum = (h) => { const n = parseInt(h.slice(1), 16); return (0.299 * (n >> 16) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255)) / 255; };

export function viewBox(dr, view) {
  if (view === 'bed') return { w: dr.bed.x, h: dr.bed.y };
  return { w: dr.W + 12, h: dr.H + 12 };
}
// macierz: wspolrzedne wydruku panelu -> piksele
function matrix(dr, view, n, S, ox, oy) {
  if (view === 'bed') { const c = Math.SQRT1_2 * S; return [c, -c, -c, -c, ox + dr.bed.x / 2 * S, oy + dr.bed.y / 2 * S]; }
  const t = dr.fold[n], { w, h } = viewBox(dr, view);
  return [t[0] * S, 0, 0, -t[1] * S, ox + (t[2] + w / 2) * S, oy + (h / 2 - t[3]) * S];
}

export function render(ctx, dr, view, colors, S, ox = 0, oy = 0) {
  const { w, h } = viewBox(dr, view), P = paths(dr);
  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = view === 'bed' ? '#1b1b1f' : colors.tulle;
  ctx.fillRect(ox, oy, w * S, h * S);
  if (view === 'bed') {
    ctx.strokeStyle = '#3a3a42'; ctx.lineWidth = 1;
    for (let i = 0; i <= Math.max(w, h); i += 20) { ctx.beginPath(); if (i <= w) { ctx.moveTo(ox + i * S, oy); ctx.lineTo(ox + i * S, oy + h * S); } if (i <= h) { ctx.moveTo(ox, oy + i * S); ctx.lineTo(ox + w * S, oy + i * S); } ctx.stroke(); }
    ctx.fillStyle = colors.tulle; ctx.globalAlpha = 0.9; ctx.fillRect(ox + (w / 2 - dr.pole - 1) * S, oy + (h / 2 - dr.pole - 1) * S, (2 * dr.pole + 2) * S, (2 * dr.pole + 2) * S); ctx.globalAlpha = 1;
  }
  ctx.fillStyle = net(ctx, colors.tulle); if (view !== 'bed') ctx.fillRect(ox, oy, w * S, h * S);
  const names = view === 'front' ? ['srodek'] : view === 'back' ? ['lewa', 'prawa', 'dol', 'gora'] : Object.keys(dr.panels);
  for (const n of names) {
    const m = matrix(dr, view, n, S, ox, oy), p = P[n];
    if (view === 'back') {
      ctx.setTransform(...m);
      ctx.shadowColor = 'rgba(0,0,0,.35)'; ctx.shadowBlur = 5 * S; ctx.shadowOffsetY = 1.2 * S;
      ctx.fillStyle = colors.tulle; ctx.globalAlpha = 0.9; ctx.fill(p.outline);
      ctx.shadowColor = 'transparent'; ctx.globalAlpha = 1;
    }
    for (const [pp, col] of [[p.lace, colors.lace], [p.acc, colors.accent]]) {
      // cien
      ctx.setTransform(m[0], m[1], m[2], m[3], m[4] + 0.45 * S, m[5] + 0.6 * S);
      ctx.fillStyle = 'rgba(0,0,0,.3)'; ctx.fill(pp);
      // polysk: jasniejsza krawedz od gory
      ctx.setTransform(m[0], m[1], m[2], m[3], m[4] - 0.14 * S, m[5] - 0.18 * S);
      ctx.fillStyle = col; ctx.fill(pp);
      ctx.fillStyle = 'rgba(255,255,255,.28)'; ctx.fill(pp);
      ctx.setTransform(...m);
      ctx.fillStyle = col; ctx.fill(pp);
    }
  }
  ctx.restore();
}

export function toCanvas(dr, view, colors, width) {
  const { w, h } = viewBox(dr, view), S = width / w, cv = document.createElement('canvas');
  cv.width = width; cv.height = Math.round(h * S);
  render(cv.getContext('2d'), dr, view, colors, S);
  return cv;
}

export function pair(dr, colors, width, label) {
  const a = toCanvas(dr, 'front', colors, width), b = toCanvas(dr, 'back', colors, width), cv = document.createElement('canvas');
  const top = label ? 34 : 0;
  cv.width = width; cv.height = top + a.height + 8 + b.height;
  const x = cv.getContext('2d');
  x.fillStyle = '#fff'; x.fillRect(0, 0, cv.width, cv.height);
  if (label) { x.fillStyle = '#222'; x.font = '600 18px system-ui'; x.fillText(label, 10, 23); }
  x.drawImage(a, 0, top); x.drawImage(b, 0, top + a.height + 8);
  return cv;
}

// mockup prezentacyjny: koperta na lnianym tle
export function mockup(dr, colors) {
  const cv = document.createElement('canvas'); cv.width = 1600; cv.height = 1600;
  const x = cv.getContext('2d');
  const dark = lum(colors.tulle) < 0.45;
  const g = x.createRadialGradient(600, 500, 100, 800, 800, 1200);
  g.addColorStop(0, dark ? '#efe8dc' : '#5b5048'); g.addColorStop(1, dark ? '#cbbfae' : '#2b2521');
  x.fillStyle = g; x.fillRect(0, 0, 1600, 1600);
  x.globalAlpha = 0.06; x.strokeStyle = dark ? '#000' : '#fff';
  for (let i = 0; i < 1600; i += 5) { x.beginPath(); x.moveTo(i, 0); x.lineTo(i + 30, 1600); x.moveTo(0, i); x.lineTo(1600, i - 20); x.stroke(); }
  x.globalAlpha = 1;
  for (const [view, ang, cx, cy] of [['back', 0.09, 900, 1080], ['front', -0.07, 720, 530]]) {
    const im = toCanvas(dr, view, colors, 1180);
    x.save(); x.translate(cx, cy); x.rotate(ang);
    x.shadowColor = 'rgba(0,0,0,.45)'; x.shadowBlur = 45; x.shadowOffsetY = 22;
    x.fillStyle = colors.tulle; x.fillRect(-im.width / 2, -im.height / 2, im.width, im.height);
    x.shadowColor = 'transparent';
    x.drawImage(im, -im.width / 2, -im.height / 2);
    x.restore();
  }
  return cv;
}
