// Obrazek -> maska -> kontury (marching squares + uproszczenie). Wynik w jednostkach -0.5..0.5, y w gore.
export async function loadImage(src) {
  const im = new Image();
  im.src = src;
  await im.decode();
  return im;
}

function blur(a, w, h, r) {
  const t = new Float32Array(a.length), o = new Float32Array(a.length);
  for (let y = 0; y < h; y++) { let s = 0; for (let x = -r; x <= r; x++) s += a[y * w + Math.min(w - 1, Math.max(0, x))]; for (let x = 0; x < w; x++) { t[y * w + x] = s / (2 * r + 1); s += a[y * w + Math.min(w - 1, x + r + 1)] - a[y * w + Math.max(0, x - r)]; } }
  for (let x = 0; x < w; x++) { let s = 0; for (let y = -r; y <= r; y++) s += t[Math.min(h - 1, Math.max(0, y)) * w + x]; for (let y = 0; y < h; y++) { o[y * w + x] = s / (2 * r + 1); s += t[Math.min(h - 1, y + r + 1) * w + x] - t[Math.max(0, y - r) * w + x]; } }
  return o;
}

export function mask(im, mode, thr, invert) {
  const k = 420 / Math.max(im.width, im.height), w = Math.max(8, Math.round(im.width * k)), h = Math.max(8, Math.round(im.height * k));
  const cv = document.createElement('canvas');
  cv.width = w + 4; cv.height = h + 4;
  const cx = cv.getContext('2d', { willReadFrequently: true });
  cx.drawImage(im, 2, 2, w, h);
  const W = w + 4, H = h + 4, px = cx.getImageData(0, 0, W, H).data, N = W * H;
  const m = new Uint8Array(N), gray = new Float32Array(N);
  let transparent = 0;
  for (let i = 0; i < N; i++) {
    const a = px[i * 4 + 3];
    const x = i % W, y = (i / W) | 0;
    if (a < 128 && x >= 2 && y >= 2 && x < w + 2 && y < h + 2) transparent++;
    gray[i] = a < 128 ? 255 : 0.299 * px[i * 4] + 0.587 * px[i * 4 + 1] + 0.114 * px[i * 4 + 2];
  }
  const inner = (i) => { const x = i % W, y = (i / W) | 0; return x >= 2 && y >= 2 && x < w + 2 && y < h + 2; };
  if (transparent > w * h * 0.05) {
    for (let i = 0; i < N; i++) m[i] = inner(i) && px[i * 4 + 3] > 128 ? 1 : 0;
  } else if (mode === 'sylwetka') {
    // tlo: zalewanie od brzegow po kolorze podobnym do sasiada i do koloru brzegu
    const bg = new Uint8Array(N), q = [];
    const diff = (i, r, g, b) => Math.hypot(px[i * 4] - r, px[i * 4 + 1] - g, px[i * 4 + 2] - b);
    const add = (x, y) => { const i = y * W + x; if (!bg[i]) { bg[i] = 1; q.push([i, px[i * 4], px[i * 4 + 1], px[i * 4 + 2]]); } };
    for (let x = 2; x < w + 2; x++) { add(x, 2); }
    for (let y = 2; y < h + 2; y++) { add(2, y); add(w + 1, y); }
    const tol = 8 + thr / 3;
    while (q.length) {
      const [i, r, g, b] = q.pop();
      for (const j of [i - 1, i + 1, i - W, i + W]) {
        if (j < 0 || j >= N || bg[j] || !inner(j)) continue;
        if (diff(j, px[i * 4], px[i * 4 + 1], px[i * 4 + 2]) < tol * 0.6 && diff(j, r, g, b) < tol * 1.8) { bg[j] = 1; q.push([j, r, g, b]); }
      }
    }
    for (let i = 0; i < N; i++) m[i] = inner(i) && !bg[i] ? 1 : 0;
  } else {
    const b = mode === 'kartka' ? blur(gray, W, H, 18) : null;
    for (let i = 0; i < N; i++) m[i] = inner(i) && (b ? Math.min(255, gray[i] * 255 / Math.max(1, b[i])) : gray[i]) < thr ? 1 : 0;
  }
  if (invert) for (let i = 0; i < N; i++) m[i] = inner(i) ? 1 - m[i] : 0;
  return { m, W, H };
}

function dp(p, eps) {
  if (p.length < 3) return p;
  const [a, b] = [p[0], p[p.length - 1]], dx = b[0] - a[0], dy = b[1] - a[1], L = Math.hypot(dx, dy);
  let best = 0, k = 0;
  for (let i = 1; i < p.length - 1; i++) {
    const d = L < 1e-9 ? Math.hypot(p[i][0] - a[0], p[i][1] - a[1]) : Math.abs(dy * (p[i][0] - a[0]) - dx * (p[i][1] - a[1])) / L;
    if (d > best) { best = d; k = i; }
  }
  if (best <= eps) return [a, b];
  return dp(p.slice(0, k + 1), eps).slice(0, -1).concat(dp(p.slice(k), eps));
}

export function contours(bitmap) {
  const loops = rawLoops(bitmap);
  return normalize(loops);
}
// petle w pikselach maski
export function rawLoops({ m, W, H }, eps = 0.9, minArea = 25) {
  // krawedzie miedzy pikselami, skierowane tak, ze wnetrze jest zawsze po tej samej stronie
  const next = new Map(), key = (x, y) => y * (W + 1) + x;
  const add = (x0, y0, x1, y1) => { const k = key(x0, y0); if (!next.has(k)) next.set(k, []); next.get(k).push([x1, y1]); };
  const at = (x, y) => (x >= 0 && y >= 0 && x < W && y < H ? m[y * W + x] : 0);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    if (!at(x, y)) continue;
    if (!at(x, y - 1)) add(x, y, x + 1, y);
    if (!at(x + 1, y)) add(x + 1, y, x + 1, y + 1);
    if (!at(x, y + 1)) add(x + 1, y + 1, x, y + 1);
    if (!at(x - 1, y)) add(x, y + 1, x, y);
  }
  const loops = [];
  for (const [k, list] of next) {
    while (list.length) {
      let p = [k % (W + 1), (k / (W + 1)) | 0], q = list.pop();
      const loop = [p];
      let guard = 0;
      while (q && guard++ < 200000) {
        loop.push(q);
        const l = next.get(key(q[0], q[1]));
        q = l && l.length ? l.pop() : null;
      }
      // srodki krawedzi wygladzaja schodki
      const mid = [];
      for (let i = 0; i + 1 < loop.length; i++) mid.push([(loop[i][0] + loop[i + 1][0]) / 2, (loop[i][1] + loop[i + 1][1]) / 2]);
      if (mid.length < 8) continue;
      const half = mid.length >> 1;
      const s = dp(mid.slice(0, half + 1), eps).slice(0, -1).concat(dp(mid.slice(half).concat([mid[0]]), eps).slice(0, -1));
      let A = 0;
      for (let i = 0; i < s.length; i++) { const a = s[i], b = s[(i + 1) % s.length]; A += a[0] * b[1] - b[0] * a[1]; }
      if (s.length >= 3 && Math.abs(A / 2) > minArea) loops.push(s);
    }
  }
  return loops;
}
function normalize(loops) {
  if (!loops.length) return [];
  let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
  for (const l of loops) for (const [x, y] of l) { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); }
  const k = 1 / Math.max(x1 - x0, y1 - y0);
  return loops.map((l) => l.map(([x, y]) => [+((x - (x0 + x1) / 2) * k).toFixed(4), +(-(y - (y0 + y1) / 2) * k).toFixed(4)]));
}

// gladkie kontury z pola wartosci (>0 = tusz): polozenie krawedzi liczone miedzy pikselami
export function isoLoops(f, W, H, eps = 0.25, minIsland = 20, minHole = 9) {
  const next = new Map(), T = (i, j) => 2 * (j * W + i), L = (i, j) => 2 * (j * W + i) + 1;
  for (let j = 0; j + 1 < H; j++) for (let i = 0; i + 1 < W; i++) {
    const a = f[j * W + i], b = f[j * W + i + 1], c = f[(j + 1) * W + i + 1], d = f[(j + 1) * W + i];
    const k = (a > 0 ? 1 : 0) | (b > 0 ? 2 : 0) | (c > 0 ? 4 : 0) | (d > 0 ? 8 : 0);
    if (!k || k === 15) continue;
    const t = T(i, j), r = L(i + 1, j), m = T(i, j + 1), l = L(i, j), on = a + b + c + d > 0;
    switch (k) {
      case 1: next.set(l, t); break; case 2: next.set(t, r); break; case 4: next.set(r, m); break; case 8: next.set(m, l); break;
      case 3: next.set(l, r); break; case 6: next.set(t, m); break; case 12: next.set(r, l); break; case 9: next.set(m, t); break;
      case 7: next.set(l, m); break; case 14: next.set(t, l); break; case 13: next.set(r, t); break; case 11: next.set(m, r); break;
      case 5: if (on) { next.set(r, t); next.set(l, m); } else { next.set(l, t); next.set(r, m); } break;
      case 10: if (on) { next.set(t, l); next.set(m, r); } else { next.set(t, r); next.set(m, l); } break;
    }
  }
  const pt = (e) => { const q = e >> 1, i = q % W, j = (q / W) | 0, a = f[q], b = e & 1 ? f[q + W] : f[q + 1], t = a / (a - b); return e & 1 ? [i, j + t] : [i + t, j]; };
  const loops = [];
  while (next.size) {
    const first = next.keys().next().value;
    let e = first, p = [];
    do { const n = next.get(e); next.delete(e); p.push(pt(e)); e = n; } while (e !== undefined && e !== first && next.has(e));
    if (p.length < 6) continue;
    // wygladzanie bez kurczenia (Taubin)
    for (let it = 0; it < 4; it++) for (const k of [0.5, -0.52]) { const n = p.length; p = p.map((q, i) => { const a = p[(i + n - 1) % n], b = p[(i + 1) % n]; return [q[0] + k * ((a[0] + b[0]) / 2 - q[0]), q[1] + k * ((a[1] + b[1]) / 2 - q[1])]; }); }
    let A = 0;
    for (let i = 0; i < p.length; i++) { const a = p[i], b = p[(i + 1) % p.length]; A += a[0] * b[1] - b[0] * a[1]; }
    if (Math.abs(A / 2) < (A < 0 ? minIsland : minHole)) continue;
    const half = p.length >> 1, s = dp(p.slice(0, half + 1), eps).slice(0, -1).concat(dp(p.slice(half).concat([p[0]]), eps).slice(0, -1));
    if (s.length >= 3) loops.push(s);
  }
  return loops;
}
