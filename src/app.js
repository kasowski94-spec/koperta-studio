import { zipSync, unzipSync, strToU8, strFromU8 } from 'fflate';
import { STYLES, OCCASIONS, PALETTES, MOODS, GENERATOR_STYLES } from './styles.js';
import { openImport, autoImport } from './library.js';
import { BEDS, SIZES, DEFAULT_BED, GAP, ROZ, bedOf, fits, needBed, geom, autoDol, maxDol, maxSize } from './format.js';
import { VISIONS, ASK, makePrompt, templateCanvas } from './prompt.js';
import { naturalSize, artGeo } from './art.js';
import { embed, extract } from './pngmeta.js';
import { listFolder, download, hashOf, folderId } from './drive.js';
import { READY, STATUS, PRIO, FIELDS, toText } from './ideas.js';
import { init, handle } from './core.js';
import { render, viewBox, toCanvas, pair, mockup } from './render.js';
import { createView3D } from './view3d.js';
import { loadImage, mask, contours } from './trace.js';
import { parseGcode, checkGcode } from './gcode.js';

/* global VERSION, WASM_B64, FONT_POIRET, FONT_CORMORANT, FONT_VIBES, WORKER_SRC, DRUK_MD */
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const el = (tag, attrs = {}, ...kids) => {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v === undefined || v === null || v === false) continue;
    if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
    else if (k === 'class') e.className = v;
    else if (k === 'value') e.value = v;
    else if (k === 'checked') e.checked = !!v;
    else e.setAttribute(k, v === true ? '' : v);
  }
  for (const c of kids.flat()) if (c !== null && c !== undefined && c !== false) e.append(c.nodeType ? c : document.createTextNode(c));
  return e;
};
const clone = (o) => JSON.parse(JSON.stringify(o));
const b64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0)).buffer;
const MOTIF_NAMES = { kwiat: 'Kwiat', listek: 'Listek', klos: 'Kłos', obraczki: 'Obrączki', serce: 'Serce', gwiazda: 'Gwiazda', iskra: 'Iskra', ksiezyc: 'Księżyc', sniezka: 'Śnieżynka', krzyz: 'Krzyż', balon: 'Balon', koniczyna: 'Koniczyna', brylant: 'Brylant', wachlarz: 'Wachlarz', romb: 'Romb', perly: 'Perły', fajerwerk: 'Fajerwerk', kieliszek: 'Kieliszek', kokarda: 'Kokarda', motyl: 'Motyl', tulipan: 'Tulipan', zawijas: 'Zawijas', zegar: 'Zegar' };
const PANEL_NAMES = { srodek: 'Przód', gora: 'Klapka górna', dol: 'Klapka dolna', lewa: 'Klapka lewa', prawa: 'Klapka prawa' };
const FONT_NAMES = { poiret: 'Poiret (art déco)', cormorant: 'Cormorant (klasyka)', vibes: 'Great Vibes (pismo)' };

// ---------- opcje programu ----------
const REPO = 'kasowski94-spec/koperta-studio';
const DEFAULTS = {
  bed: { ...DEFAULT_BED }, pauza: '', size: 'std', kolory: 1, okazja: 'slub', wzmocnienia: true,
  motyw: 'ciemny', tekst: 100, akcent: '#d8b36a', start: 'start', widok: 'auto', ukryte: [],
  dopasuj: true, proporcje: 'rysunek', prompt: false, bank: { dens: 'srednia', sym: 'lustro', edge: 'auto', unikaj: '' }, gemini: 'https://gemini.google.com/app',
  folder: '', klucz: '', autoOdswiez: false, pewne: true,
  przedrostek: 'koperta', zip: ['3mf', 'stl', 'svg', 'png', 'json'], instrukcja: true,
  koszt: { filament: 0, tiul: 0, magnes: 0, praca: 0, narzut: 0 }, historia: 40, aktualizuj: true,
};
let S = JSON.parse(JSON.stringify(DEFAULTS));
function setS(fn, redraw = true) { fn(S); put('settings', S); applyLook(); if (redraw) { renderTabs(); renderPanel(); } }
function applyLook() {
  const r = document.documentElement, light = S.motyw === 'jasny' || (S.motyw === 'auto' && matchMedia('(prefers-color-scheme: light)').matches);
  r.dataset.theme = light ? 'light' : 'dark';
  r.style.setProperty('--gold', S.akcent);
  r.style.setProperty('--gold2', mixHex(S.akcent, light ? '#000000' : '#ffffff', light ? 0.3 : 0.4));
  $('#panel').style.zoom = S.tekst / 100;
  const m = $('meta[name=theme-color]'); if (m) m.content = light ? '#f4efe6' : '#14110f';
}
const mixHex = (a, b, t) => '#' + [1, 3, 5].map((i) => Math.round(parseInt(a.slice(i, i + 2), 16) * (1 - t) + parseInt(b.slice(i, i + 2), 16) * t).toString(16).padStart(2, '0')).join('');
const pauseCmd = (d = D) => S.pauza.trim() || BEDS[bedOf(d).k]?.pauza || 'PAUSE';
const bedName = (b) => `${BEDS[b.k]?.nazwa || 'Stół'} (${b.x}×${b.y})`;
// przy jednym kolorze akcent jest drukowany tym samym filamentem co koronka
const C = (d) => (d.colorMode === 1 ? { ...d.colors, accent: d.colors.lace } : d.colors);

// ---------- projekt ----------
const layer = (style, extra = {}) => ({ style, density: 1, width: 1, angle: 0, seed: 1, hero: true, fill: true, ...extra });
function fresh(occasion = 'slub', style) {
  const o = OCCASIONS[occasion], s = style || o.style[0], st = STYLES[s];
  const bed = { ...S.bed }, z = SIZES.find((x) => x.k === S.size) || SIZES[0], f = fits(z.W, z.H, bed) ? z : maxSize(bed);
  const d = {
    v: 2, name: `${o.nazwa} – ${st.nazwa}`, occasion, colorMode: S.kolory, bed, size: { W: 178, H: 102, G: GAP, dol: 55 },
    colors: { tulle: st.barwy[0], lace: st.barwy[1], accent: st.barwy[2] },
    layers: { front: layer(s), back: layer(s), frame: { style: 'auto', width: 1, rungs: true }, rosette: { type: 'auto', size: 1 } },
    reinforce: { corners: S.wzmocnienia, hinge: S.wzmocnienia, rosette: S.wzmocnienia },
    texts: [{ text: o.napis, font: st.font, panel: 'srodek', x: 0, y: -14, size: 20, width: 80, rot: 0 }],
    ornaments: [], motif: null,
    locks: { front: false, back: false, frame: false, rosette: false, colors: false, texts: true, ornaments: true },
  };
  return scaleTo(d, f.W, f.H);
}
// zmiana rozmiaru: napisy, ozdoby i motyw przesuwaja sie i rosna razem z koperta
const art2 = (d) => (d.layers.back.style === 'wlasny' && d.layers.back.art?.v === 2 ? d.layers.back.art : null);
const artDol = (d, W, H) => (art2(d) ? +artGeo(art2(d), { W, H, G: GAP }, bedOf(d)).D.dol?.toFixed(1) || null : null);
// rozmiar po wczytaniu: bez znieksztalcen albo zawsze domyslny
const sizeForArt = (d) => { const a = art2(d); if (!a || S.proporcje === 'rozmiar') return scaleTo(d, d.size.W, d.size.H); const n = naturalSize(a, bedOf(d)), z = SIZES.find((x) => x.k === S.size) || SIZES[0]; const W = Math.min(n.W, Math.max(z.W, 90)); return scaleTo(d, W, Math.round(W / a.nat.ratio)); };
function scaleTo(d, W, H, dol) {
  const kx = W / d.size.W, ky = H / d.size.H, q = (w, h) => Math.min(w / 178, h / 102), k = q(W, H) / q(d.size.W, d.size.H), r = (v) => +v.toFixed(2);
  for (const t of d.texts) { t.x = r(t.x * kx); t.y = r(t.y * ky); t.size = r(Math.max(5, t.size * k)); t.width = r(Math.max(12, t.width * kx)); }
  for (const o of d.ornaments) { o.x = r(o.x * kx); o.y = r(o.y * ky); o.size = r(Math.max(4, o.size * k)); }
  for (const m of d.pustki || []) { m.x = r(m.x * kx); m.y = r(m.y * ky); m.r = r(m.r * k); }
  if (d.motif) Object.assign(d.motif, { x: r(d.motif.x * kx), y: r(d.motif.y * ky), size: r(Math.max(8, d.motif.size * k)) });
  d.size = { W, H, G: GAP, dol: dol ?? artDol(d, W, H) ?? autoDol(W, H, bedOf(d)) };
  return d;
}
// starsze i cudze projekty: dopisz stol, a za duza koperte dopasuj
function normalize(d) {
  if (!d.bed) d.bed = { ...DEFAULT_BED };
  d.ornaments = d.ornaments || []; d.colorMode = d.colorMode === 2 ? 2 : 1;
  if (!fits(d.size.W, d.size.H, d.bed)) { const m = maxSize(d.bed, d.size.W / d.size.H); scaleTo(d, m.W, m.H); }
  const { W, H } = d.size, gd = Math.min(autoDol(W, H, d.bed), maxDol(W, H, d.bed)); // starsze klapki dolne moga byc za dlugie na nowy zaklad
  if (d.size.dol > maxDol(W, H, d.bed)) d.size.dol = gd;
  return d;
}
const valid = (d) => d && d.layers && d.layers.front && STYLES[d.layers.front.style] && STYLES[d.layers.back.style] && d.size && d.colors && Array.isArray(d.texts);

// ---------- pamiec lokalna ----------
const mem = new Map();
let dbp = null;
function db() {
  if (dbp) return dbp;
  dbp = new Promise((res) => {
    try {
      const r = indexedDB.open('koperta-studio', 1);
      r.onupgradeneeded = () => r.result.createObjectStore('kv');
      r.onsuccess = () => res(r.result);
      r.onerror = () => res(null);
    } catch (e) { res(null); }
  });
  return dbp;
}
async function get(k) {
  const d = await db();
  if (!d) return mem.get(k);
  return new Promise((res) => { try { const r = d.transaction('kv').objectStore('kv').get(k); r.onsuccess = () => res(r.result); r.onerror = () => res(undefined); } catch (e) { res(mem.get(k)); } });
}
async function put(k, v) {
  mem.set(k, v);
  const d = await db();
  if (d) try { d.transaction('kv', 'readwrite').objectStore('kv').put(v, k); } catch (e) { toast('Nie udało się zapisać w pamięci przeglądarki'); }
}

// kazdy wpis (biblioteka, ulubione, historia) ma wlasny klucz, wiec duza biblioteka nie spowalnia zapisu
let uidN = 0;
const uid = () => `${Date.now()}-${(uidN++).toString(36)}${Math.random().toString(36).slice(2, 5)}`;
async function loadAll(prefix) {
  const d = await db();
  if (!d) return [...mem].filter(([k]) => k.startsWith(prefix)).map(([, v]) => v);
  return new Promise((res) => { try { const r = d.transaction('kv').objectStore('kv').getAll(IDBKeyRange.bound(prefix, prefix + '\uffff')); r.onsuccess = () => res(r.result.sort((a, b) => b.ts - a.ts)); r.onerror = () => res([]); } catch (e) { res([]); } });
}
async function del(k) { mem.delete(k); const d = await db(); if (d) try { d.transaction('kv', 'readwrite').objectStore('kv').delete(k); } catch (e) { /* nic */ } }
const saveLib = (e) => put('lib:' + e.id, e);
const dropFrom = (list, e, prefix) => { const i = list.indexOf(e); if (i >= 0) list.splice(i, 1); del(prefix + e.id); };

// ---------- silnik w osobnym watku ----------
let worker, seq = 0;
const waiting = new Map();
const userFonts = {};
// Gdy otoczenie blokuje osobny watek (np. podglad pliku w czacie), silnik liczy w glownym watku.
let local = false, guard = null;
const engineData = () => ({ type: 'init', wasm: b64(WASM_B64), fonts: { poiret: b64(FONT_POIRET), cormorant: b64(FONT_CORMORANT), vibes: b64(FONT_VIBES), ...userFonts } });
function answer(data) {
  const w = waiting.get(data.id);
  if (!w) return;
  waiting.delete(data.id);
  data.ok ? w.res(data.out) : w.rej(new Error(data.error));
}
// jedno zadanie naraz, z przerwa na odrysowanie ekranu
let queue = Promise.resolve();
const runLocal = (msg) => { queue = queue.then(() => new Promise((r) => setTimeout(r, 30))).then(() => handle(msg)).then(answer); };
function useLocal(reason) {
  clearTimeout(guard);
  if (local) return;
  local = true;
  try { worker?.terminate(); } catch (e) { /* nic */ }
  worker = null;
  init(engineData()).catch((e) => {
    setBusy(false);
    const msg = `Ten podgląd blokuje silnik (${e.message || reason}). Otwórz kartę „Koperta Studio” albo zapisz plik i otwórz go w Chrome lub Safari.`;
    $('#canvases').replaceChildren(el('p', { class: 'fail' }, msg));
    toast('Silnik nie wystartował');
  });
  for (const w of waiting.values()) runLocal(w.msg);
}
function startWorker() {
  if (local) { init(engineData()).catch((e) => toast(e.message)); return; }
  try {
    worker = new Worker(URL.createObjectURL(new Blob([WORKER_SRC], { type: 'text/javascript' })));
  } catch (e) { useLocal(e.message); return; }
  worker.onmessage = (ev) => {
    if (ev.data.type === 'ready') clearTimeout(guard);
    else if (ev.data.type === 'fail') useLocal(ev.data.error);
    else answer(ev.data);
  };
  worker.onerror = (e) => useLocal(e.message || 'wątek zablokowany');
  guard = setTimeout(() => useLocal('brak odpowiedzi'), 12000);
  worker.postMessage(engineData());
}
function call(type, design, extra = {}) {
  return new Promise((res, rej) => {
    const id = ++seq, msg = { id, type, design: design && clone(design), pause: design ? pauseCmd(design) : undefined, ...extra };
    waiting.set(id, { res, rej, msg });
    if (local) runLocal(msg); else worker.postMessage(msg);
  });
}

// ---------- stan ----------
let D = null, DR = null, AN = null, view = 'pair', tab = 'start', sel = null, showMarks = false;
let undo = [], redo = [], favorites = [], history = [], library = [], lastSnap = '';
let building = false, dirty = false, anTimer = null, histTimer = null, view3d = null;

function change(fn, opts = {}) {
  undo.push(JSON.stringify(D));
  if (undo.length > 60) undo.shift();
  redo = [];
  fn(D);
  afterChange(opts);
}
function setDesign(d, opts = {}) { change(() => { D = normalize(clone(d)); }, opts); sel = null; }
function afterChange(opts = {}) {
  put('current', D);
  AN = null;
  rebuild();
  if (opts.panel !== false) renderPanel();
  renderTop(); renderTool();
  clearTimeout(histTimer);
  histTimer = setTimeout(() => snapshot(false), 6000);
}
function step(from, to) {
  if (!from.length) return;
  to.push(JSON.stringify(D));
  D = JSON.parse(from.pop());
  sel = null;
  afterChange();
}

async function rebuild() {
  if (building) { dirty = true; return; }
  building = true; setBusy(true);
  clearTimeout(anTimer);
  do {
    dirty = false;
    try {
      const out = await call('build', D);
      DR = out.draw;
      paint();
      if (checkMark) { checkMark = false; if (DR.miss) toast('Tu nie ma pełnego miejsca do otwarcia. Spróbuj trybu Okno.'); }
      if (view === '3d') show3d();
    } catch (e) { toast(e.message); }
  } while (dirty);
  building = false; setBusy(false);
  anTimer = setTimeout(analyzeNow, 500);
}
async function analyzeNow() {
  const snap = JSON.stringify(D);
  try {
    const out = await call('build', D, { analyze: true });
    if (JSON.stringify(D) !== snap) return;
    AN = out.analysis;
    renderChip();
    if (tab === 'check') renderPanel();
    if (showMarks) paint();
  } catch (e) { toast(e.message); }
}
function setBusy(b) { $('#busy').classList.toggle('on', b); }
let toastT;
function toast(msg) {
  const t = $('#toast');
  t.textContent = msg; t.classList.add('on');
  clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('on'), 3800);
}

// ---------- powiekszenie i zaznaczanie pustek ----------
let zoom = 1, tool = null;
const ZMAX = 5;
function setZoom(z, at) {
  const h = $('#canvases'), old = zoom;
  zoom = Math.min(ZMAX, Math.max(1, z)); if (zoom < 1.08) zoom = 1;
  if (zoom === old || view === '3d') return;
  const r = h.getBoundingClientRect(), px = at ? at[0] - r.left : r.width / 2, py = at ? at[1] - r.top : r.height / 2, fx = (h.scrollLeft + px) / h.scrollWidth, fy = (h.scrollTop + py) / h.scrollHeight;
  paint();
  h.scrollLeft = fx * h.scrollWidth - px; h.scrollTop = fy * h.scrollHeight - py;
  $('#zoomv').textContent = Math.round(zoom * 100) + '%';
}
const inPoly = (p, c) => { let t = false; for (let i = 0, n = c.length; i < n; i++) { const a = c[i], b = c[(i + 1) % n]; if ((a[1] > p[1]) !== (b[1] > p[1]) && p[0] < a[0] + (p[1] - a[1]) / (b[1] - a[1]) * (b[0] - a[0])) t = !t; } return t; };
// czesc koperty widoczna w tym miejscu podgladu
function panelAt(v, x, y) {
  return (v === 'front' ? ['srodek'] : ['gora', 'dol', 'lewa', 'prawa']).find((n) => { const f = DR.fold[n]; return DR.panels[n].outline.some((c) => inPoly([x * f[0] + f[2], y * f[1] + f[3]], c)); });
}
function setTool(on) {
  tool = on ? tool || { tryb: 'kontur', r: 5 } : null;
  $('#mark').setAttribute('aria-pressed', String(!!tool));
  if (tool && (view === '3d' || view === 'bed')) setView('front');
  $('#app').classList.toggle('marking', !!tool);
  renderTool(); paint();
}
function renderTool() {
  const box = $('#toolbar'), n = (D.pustki || []).length;
  box.hidden = !tool;
  if (!tool) return;
  box.replaceChildren(
    el('p', {}, 'Dotknij zbyt pełnego miejsca. Dotknięcie kółka usuwa pustkę.'),
    el('div', { class: 'seg' }, [['kontur', 'Kontur'], ['okno', 'Okno']].map(([k, t]) => el('button', { type: 'button', 'aria-pressed': String(tool.tryb === k), onclick: () => { tool.tryb = k; renderTool(); } }, t))),
    el('input', { type: 'range', min: 2, max: 15, step: 0.5, value: tool.r, 'aria-label': 'Wielkość zaznaczenia', oninput: (e) => { tool.r = +e.target.value; } }),
    btn(`Wyczyść (${n})`, () => n && change((d) => { d.pustki = []; }), 'b small'),
    btn('Gotowe', () => setTool(false), 'b small primary'));
}
function markAt(v, x, y) {
  const list = D.pustki || [], near = list.findIndex((m) => { const a = DR.anchor[m.panel]; return visibleIn(v, m.panel) && Math.hypot(a[0] + m.x - x, a[1] + m.y - y) < Math.max(2.5, m.r * 0.7); });
  if (near >= 0) { change((d) => { d.pustki.splice(near, 1); }); return; }
  const panel = panelAt(v, x, y);
  if (!panel) return;
  const a = DR.anchor[panel];
  change((d) => { (d.pustki ||= []).push({ panel, x: +(x - a[0]).toFixed(1), y: +(y - a[1]).toFixed(1), r: tool.r, tryb: tool.tryb }); });
  checkMark = true;
}
let checkMark = false;

// ---------- podglad 2D ----------
const VIEWS = { pair: ['front', 'back'], front: ['front'], back: ['back'], bed: ['bed'] };
function paint() {
  if (!DR || view === '3d') return;
  const host = $('#canvases');
  const list = VIEWS[view];
  const vk = view + DR.bed.x + DR.bed.y;
  if (host.dataset.v !== vk) {
    host.dataset.v = vk;
    host.replaceChildren(...list.map((v) => {
      const c = el('canvas', { 'data-view': v, 'aria-label': v === 'front' ? 'Przód koperty' : v === 'back' ? 'Tył koperty' : 'Układ na stole' });
      bindCanvas(c);
      return el('figure', {}, el('figcaption', {}, v === 'front' ? 'Przód' : v === 'back' ? 'Tył (zamknięta)' : `Na stole ${DR.bed.x}×${DR.bed.y}`), c);
    }));
  }
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const st = $('#stage'), availW = host.clientWidth || st.clientWidth, availH = Math.max(160, host.clientHeight);
  for (const c of $$('canvas', host)) {
    const v = c.dataset.view, b = viewBox(DR, v);
    const per = (availH - list.length * 22) / list.length;
    const wide = window.innerWidth >= 900 || list.length === 1;
    const K = Math.max(0.6, Math.min(availW / b.w, wide ? per / b.h : availW / b.w));
    const Q = K * zoom, q = Math.min(dpr, 4096 / (Math.max(b.w, b.h) * Q));
    c.style.width = b.w * Q + 'px'; c.style.height = b.h * Q + 'px';
    c.width = Math.round(b.w * Q * q); c.height = Math.round(b.h * Q * q);
    const ctx = c.getContext('2d');
    render(ctx, DR, v, C(D), Q * q);
    overlay(ctx, v, Q * q);
  }
}
const vxy = (v, x, y, S) => { const b = viewBox(DR, v); return [(x + b.w / 2) * S, (b.h / 2 - y) * S]; };
const visibleIn = (v, panel) => (v === 'front' ? panel === 'srodek' : v === 'back' ? panel !== 'srodek' : false);
function overlay(ctx, v, S) {
  ctx.save();
  for (const h of DR.handles) {
    if (!visibleIn(v, h.panel) || !sel || sel.kind !== h.kind || sel.id !== h.id) continue;
    const b = h, [x0, y0] = vxy(v, b.x0, b.y1, S), [x1, y1] = vxy(v, b.x1, b.y0, S);
    ctx.setLineDash([6, 5]); ctx.lineWidth = 2; ctx.strokeStyle = '#ff4fa3';
    ctx.strokeRect(x0 - 4, y0 - 4, x1 - x0 + 8, y1 - y0 + 8);
  }
  if (tool && v !== 'bed') {
    for (const m of D.pustki || []) {
      if (!visibleIn(v, m.panel)) continue;
      const a = DR.anchor[m.panel], [x, y] = vxy(v, a[0] + m.x, a[1] + m.y, S);
      for (const [w, col] of [[4, '#000a'], [2, '#4fd8ff']]) { ctx.setLineDash(m.tryb === 'okno' ? [] : [5, 4]); ctx.lineWidth = w; ctx.strokeStyle = col; ctx.beginPath(); ctx.arc(x, y, m.r * S, 0, 7); ctx.stroke(); }
    }
  }
  if (showMarks && AN && v !== 'bed') {
    ctx.setLineDash([]);
    for (const m of AN.marks) {
      if (!visibleIn(v, m.panel)) continue;
      const t = DR.fold[m.panel], [x, y] = vxy(v, m.x * t[0] + t[2], m.y * t[1] + t[3], S);
      ctx.strokeStyle = m.t === 'thin' ? '#ff2d2d' : m.t === 'fat' ? '#ff9f1a' : '#19c3ff';
      ctx.lineWidth = 2.5; ctx.beginPath(); ctx.arc(x, y, m.t === 'empty' ? m.r * S : 9, 0, 7); ctx.stroke();
    }
  }
  ctx.restore();
}
function bindCanvas(c) {
  let drag = null;
  const mm = (ev) => {
    const r = c.getBoundingClientRect(), b = viewBox(DR, c.dataset.view);
    return [(ev.clientX - r.left) / r.width * b.w - b.w / 2, b.h / 2 - (ev.clientY - r.top) / r.height * b.h];
  };
  c.addEventListener('pointerdown', (ev) => {
    if (!DR || fingers.size > 1) return;
    const [x, y] = mm(ev), pan = () => { if (zoom > 1) { drag = { pan: true, px: ev.clientX, py: ev.clientY, moved: false }; c.setPointerCapture(ev.pointerId); } };
    if (tool && c.dataset.view !== 'bed') { drag = { mark: [x, y], pan: zoom > 1, px: ev.clientX, py: ev.clientY, moved: false }; c.setPointerCapture(ev.pointerId); return; }
    if (c.dataset.view === 'bed') { pan(); return; }
    const hit = DR.handles.filter((h) => visibleIn(c.dataset.view, h.panel) && x > h.x0 - 3 && x < h.x1 + 3 && y > h.y0 - 3 && y < h.y1 + 3)
      .sort((a, b) => (a.x1 - a.x0) * (a.y1 - a.y0) - (b.x1 - b.x0) * (b.y1 - b.y0))[0];
    if (!hit) { if (sel) { sel = null; paint(); renderPanel(); } pan(); return; }
    sel = { kind: hit.kind, id: hit.id };
    const it = item(sel);
    const mirrored = sel.kind === 'orn' && it.mirror && Math.abs(it.x) > 0.5 && (hit.x0 + hit.x1) / 2 - DR.anchor[hit.panel][0] < 0 !== it.x < 0;
    drag = { x, y, ix: it.x, iy: it.y, mirrored, moved: false, hit };
    c.setPointerCapture(ev.pointerId);
    paint();
    tab = sel.kind === 'text' ? 'text' : 'orn';
    renderTabs(); renderPanel();
  });
  c.addEventListener('pointermove', (ev) => {
    if (!drag) return;
    if (fingers.size > 1) { drag = null; return; }
    if (drag.mark || drag.pan) {
      const dx = ev.clientX - drag.px, dy = ev.clientY - drag.py;
      if (!drag.moved && Math.hypot(dx, dy) < 7) return;
      drag.moved = true;
      if (drag.pan) { const h = $('#canvases'); h.scrollLeft -= dx; h.scrollTop -= dy; drag.px = ev.clientX; drag.py = ev.clientY; }
      return;
    }
    const [x, y] = mm(ev), dx = x - drag.x, dy = y - drag.y;
    if (!drag.moved && Math.hypot(dx, dy) < 1) return;
    drag.moved = true; drag.dx = dx; drag.dy = dy;
    paint();
    const ctx = c.getContext('2d'), S = c.width / viewBox(DR, c.dataset.view).w, h = drag.hit;
    const [a, b] = vxy(c.dataset.view, h.x0 + dx, h.y1 + dy, S), [d, e] = vxy(c.dataset.view, h.x1 + dx, h.y0 + dy, S);
    ctx.strokeStyle = '#ffd24f'; ctx.lineWidth = 3; ctx.strokeRect(a, b, d - a, e - b);
  });
  c.addEventListener('pointerup', () => {
    if (drag?.mark || drag?.pan) { const g = drag; drag = null; if (g.mark && !g.moved) markAt(c.dataset.view, ...g.mark); return; }
    if (drag && drag.moved) {
      const s = sel, g = drag;
      change(() => {
        const it = item(s);
        it.x = +(g.ix + (g.mirrored ? -g.dx : g.dx)).toFixed(1);
        it.y = +(g.iy + g.dy).toFixed(1);
      });
      sel = s;
    }
    drag = null;
  });
  c.addEventListener('pointercancel', () => { drag = null; paint(); });
}
// dwa palce: powiekszanie; Ctrl + kolko myszy tak samo
const fingers = new Map();
function bindZoom() {
  const h = $('#canvases');
  let start = null;
  const two = () => { const [a, b] = [...fingers.values()]; return { d: Math.hypot(a[0] - b[0], a[1] - b[1]), c: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2] }; };
  h.addEventListener('pointerdown', (e) => { if (e.pointerType !== 'touch') return; fingers.set(e.pointerId, [e.clientX, e.clientY]); if (fingers.size === 2) start = { ...two(), z: zoom }; }, true);
  h.addEventListener('pointermove', (e) => { if (!fingers.has(e.pointerId)) return; fingers.set(e.pointerId, [e.clientX, e.clientY]); if (fingers.size === 2 && start) { const t = two(), z = start.z * t.d / start.d; if (Math.abs(z / zoom - 1) > 0.06) setZoom(z, t.c); } }, true);
  for (const k of ['pointerup', 'pointercancel']) window.addEventListener(k, (e) => { fingers.delete(e.pointerId); if (fingers.size < 2) start = null; }, true);
  h.addEventListener('wheel', (e) => { if (!e.ctrlKey && !e.metaKey) return; e.preventDefault(); setZoom(zoom * (e.deltaY < 0 ? 1.2 : 1 / 1.2), [e.clientX, e.clientY]); }, { passive: false });
}
const filePick = (label, attrs) => el('label', { class: 'b filebtn2' }, label, el('input', { type: 'file', ...attrs }));
const item = (s) => (s.kind === 'text' ? D.texts[s.id] : s.kind === 'orn' ? D.ornaments[s.id] : D.motif);

// ---------- 3D ----------
function show3d() {
  if (!view3d) {
    try { view3d = createView3D($('#three')); } catch (e) { toast('Ta przeglądarka nie obsługuje 3D (WebGL)'); return; }
  }
  view3d.setVisible(true);
  if (DR) view3d.update(DR, C(D), D.texts.find((t) => t.panel === 'srodek')?.text);
}
function setView(v) {
  view = v;
  $$('#views button').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.v === v)));
  $('#canvases').hidden = v === '3d';
  $('#three-wrap').hidden = v !== '3d'; $('#zoom').hidden = v === '3d';
  if (v === '3d' && tool) setTool(false);
  if (v === '3d') show3d();
  else { view3d?.setVisible(false); paint(); }
}

// ---------- kontrolki ----------
const slider = (label, value, min, max, stp, on, fmt = (v) => v) => {
  const out = el('output', {}, fmt(value));
  const i = el('input', { type: 'range', min, max, step: stp, value, 'aria-label': label, oninput: (e) => { out.textContent = fmt(+e.target.value); }, onchange: (e) => on(+e.target.value) });
  return el('label', { class: 'sl' }, el('span', {}, label), i, out);
};
const select = (label, value, options, on) => el('label', { class: 'sel' }, el('span', {}, label), el('select', { onchange: (e) => on(e.target.value) }, options.map(([v, t]) => { const o = el('option', { value: v }, t); if (v === value) o.selected = true; return o; })));
const toggle = (label, value, on) => el('label', { class: 'tg' }, el('input', { type: 'checkbox', checked: value, onchange: (e) => on(e.target.checked) }), el('span', {}, label));
const btn = (label, on, cls) => el('button', { type: 'button', class: cls || 'b', onclick: on }, label);
const section = (title, ...kids) => el('section', {}, el('h3', {}, title), ...kids);
const lock = (k) => el('button', { type: 'button', class: 'lock', 'aria-pressed': String(D.locks[k]), title: D.locks[k] ? 'Zablokowane: generator tego nie zmieni' : 'Odblokowane', onclick: () => change((d) => { d.locks[k] = !d.locks[k]; }) }, svg(D.locks[k] ? 'M6 11h12v9H6zM8.5 11V7.5a3.5 3.5 0 017 0V11' : 'M6 11h12v9H6zM8.5 11V7.5a3.5 3.5 0 016.8-1.2'));

// ---------- panele ----------
const TABS = [['start', 'Kreator'], ['lib', 'Biblioteka'], ['studio', 'Warianty'], ['layers', 'Wzór'], ['text', 'Napisy'], ['orn', 'Ozdoby'], ['color', 'Kolory'], ['size', 'Rozmiar'], ['check', 'Kontrola'], ['export', 'Pliki'], ['opts', 'Opcje'], ['ideas', 'Pomysły']];
// cztery etapy pracy; w kazdym najwyzej piec zakladek, wiec nic nie ucieka poza ekran
const GROUPS = [['zacznij', 'Zacznij', ['start', 'lib', 'studio'], 'M12 3l1.9 5.6L19.5 10.5l-5.6 1.9L12 18l-1.9-5.6L4.5 10.5l5.6-1.9zM19 16v4M17 18h4'], ['edytuj', 'Edytuj', ['layers', 'text', 'orn', 'color', 'size'], 'M4 20l1-4L16 5l3 3L8 19zM14 7l3 3'], ['drukuj', 'Drukuj', ['check', 'export'], 'M7 9V4h10v5M7 17H4V9h16v8h-3M7 14h10v6H7z'], ['wiecej', 'Więcej', ['opts', 'ideas'], 'M4 7h16M4 12h16M4 17h16']];
const ALWAYS = ['start', 'size', 'export', 'opts'];
const shown = () => TABS.filter(([k]) => ALWAYS.includes(k) || !S.ukryte.includes(k));
const groupOf = (k) => GROUPS.find((g) => g[2].includes(k)), lastIn = {};
const goTab = (k) => { tab = k; renderTabs(); renderPanel(); $('#panel').scrollTop = 0; if (stageH() < 12) setStage(46); };
const svg = (d) => { const n = document.createElementNS('http://www.w3.org/2000/svg', 'svg'), q = document.createElementNS('http://www.w3.org/2000/svg', 'path'); n.setAttribute('viewBox', '0 0 24 24'); n.setAttribute('aria-hidden', 'true'); q.setAttribute('d', d); n.append(q); return n; };
function renderTabs() {
  const g = groupOf(tab), vis = shown(); lastIn[g[0]] = tab;
  $('#nav').replaceChildren(...GROUPS.map(([k, t, list, d]) => el('button', { type: 'button', 'aria-current': k === g[0] ? 'page' : null, onclick: () => goTab(lastIn[k] && vis.some(([x]) => x === lastIn[k]) ? lastIn[k] : list.find((x) => vis.some(([y]) => y === x))) }, svg(d), el('span', {}, t), k === 'drukuj' ? el('i', { id: 'navdot' }) : null)));
  $('#tabs').replaceChildren(...vis.filter(([k]) => g[2].includes(k)).map(([k, t]) => el('button', { type: 'button', role: 'tab', 'aria-selected': String(tab === k), onclick: () => goTab(k) }, t)));
  renderChip();
}
// wysokosc podgladu na telefonie: uchwyt miedzy podgladem a panelem
const stageH = () => S.podglad || 46;
function setStage(v, save) { S.podglad = Math.round(Math.min(72, Math.max(22, v))); $('#app').style.setProperty('--stage', S.podglad + '%'); if (save) put('settings', S); paint(); }
function bindGrip() {
  const g = $('#grip'); let on = false;
  g.addEventListener('pointerdown', (e) => { on = true; g.setPointerCapture(e.pointerId); });
  g.addEventListener('pointermove', (e) => { if (!on) return; const a = $('#app').getBoundingClientRect(), top = $('#stage').getBoundingClientRect().top; setStage(100 * (e.clientY - top) / a.height); });
  for (const k of ['pointerup', 'pointercancel']) g.addEventListener(k, () => { if (on) setStage(stageH(), true); on = false; });
  g.addEventListener('keydown', (e) => { const d = { ArrowUp: -5, ArrowDown: 5 }[e.key]; if (d) { e.preventDefault(); setStage(stageH() + d, true); } });
}
function renderTop() {
  $('#name').value = D.name;
  $('#undo').disabled = !undo.length; $('#redo').disabled = !redo.length;
  renderChip();
}
function renderChip() {
  const c = $('#chip'), dot = $('#navdot');
  if (dot) dot.className = !AN ? '' : AN.checks.some((x) => !x.ok && x.level === 'err') ? 'err' : AN.checks.some((x) => !x.ok) ? 'warn' : 'ok';
  if (!AN) { c.textContent = '… sprawdzam'; c.className = 'chip'; return; }
  const err = AN.checks.filter((x) => !x.ok && x.level === 'err').length, warn = AN.checks.filter((x) => !x.ok && x.level === 'warn').length;
  const pl = (n, one, few, many) => (n === 1 ? one : n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 10 || n % 100 > 20) ? few : many);
  c.textContent = err ? `✖ ${err} ${pl(err, 'błąd', 'błędy', 'błędów')}` : warn ? `⚠ ${warn} ${pl(warn, 'uwaga', 'uwagi', 'uwag')}` : '✓ gotowe do druku';
  c.className = 'chip ' + (err ? 'err' : warn ? 'warn' : 'ok');
}
const unfolded = new Set(['layersWzór z obrazka']);
function renderPanel() {
  const p = $('#panel'), y = p.scrollTop;
  p.replaceChildren(...PANELS[tab]());
  // dlugie listy ustawien: zwijane sekcje, pierwsza zawsze otwarta, program pamieta rozwiniete
  if (tab === 'layers' || tab === 'opts') [...p.children].slice(1).forEach((s) => {
    const h = s.tagName === 'SECTION' && s.firstElementChild; if (!h || h.tagName !== 'H3') return;
    const key = tab + h.textContent, d = el('details', { class: 'fold', id: s.id || null, open: unfolded.has(key), ontoggle: (e) => { unfolded[e.target.open ? 'add' : 'delete'](key); } }, el('summary', {}, h.textContent));
    h.remove(); d.append(...s.childNodes); s.replaceWith(d);
  });
  p.scrollTop = y;
}

let wizard = { mood: 'elegancki', occasion: null };
const PANELS = {
  start() {
    const occ = wizard.occasion || D.occasion;
    wizard.occasion = occ;
    const chips = (items, cur, on) => el('div', { class: 'chips' }, items.map(([k, t]) => el('button', { type: 'button', 'aria-pressed': String(k === cur), onclick: () => on(k) }, t)));
    const out = el('div', { class: 'cards' });
    return [
      el('div', { class: 'quick' },
        btn(`${D.size.W}×${D.size.H} mm`, () => goTab('size'), 'b small'), btn(`${BEDS[bedOf(D).k].nazwa}`, () => goTab('size'), 'b small'), btn(D.colorMode === 2 ? '2 kolory' : '1 kolor', () => goTab('color'), 'b small')),
      installBox(),
      section('Kreator z nastroju',
        el('p', { class: 'hint' }, 'Wybierz okazję i klimat. Dostaniesz trzy kompletne kolekcje: wzór, kolory i krój liter.'),
        chips(Object.entries(OCCASIONS).map(([k, o]) => [k, o.nazwa]), occ, (k) => { wizard.occasion = k; renderPanel(); }),
        chips(Object.entries(MOODS).map(([k, o]) => [k, o.nazwa]), wizard.mood, (k) => { wizard.mood = k; renderPanel(); }),
        btn('Pokaż kolekcje', () => proposals(out, moodSet(occ, wizard.mood)), 'b primary'), out,
        toggle('Przygotuj też prompt do Nano Banana', S.prompt, (v) => setS((o) => { o.prompt = v; }))),
      S.prompt ? promptBox(occ) : null,
      section('Style', el('div', { class: 'styles' }, GENERATOR_STYLES.map((k) => [k, STYLES[k]]).map(([k, s]) => el('button', { type: 'button', class: 'style', 'aria-pressed': String(D.layers.front.style === k && D.layers.back.style === k), onclick: () => change((d) => {
        if (!d.locks.front) d.layers.front.style = k;
        if (!d.locks.back) d.layers.back.style = k;
        if (!d.locks.colors) d.colors = { tulle: s.barwy[0], lace: s.barwy[1], accent: s.barwy[2] };
        for (const t of d.texts) t.font = s.font;
        d.name = `${OCCASIONS[d.occasion].nazwa} – ${s.nazwa}`;
      }) }, el('i', { style: `background:${s.barwy[0]};border-color:${s.barwy[2]};color:${s.barwy[1]}` }, 'Aa'), el('b', {}, s.nazwa), el('small', {}, s.opis))))),
      section('Okazja', select('Rodzaj koperty', D.occasion, Object.entries(OCCASIONS).map(([k, o]) => [k, o.nazwa]), (v) => change((d) => {
        const old = OCCASIONS[d.occasion].napis;
        d.occasion = v;
        for (const t of d.texts) if (t.text === old) t.text = OCCASIONS[v].napis;
        d.name = `${OCCASIONS[v].nazwa} – ${STYLES[d.layers.front.style].nazwa}`;
      })), btn('Nowy czysty projekt', () => setDesign(fresh(D.occasion)))),
    ].filter(Boolean);
  },

  lib() {
    const q = libView.q.toLowerCase(), cols = [...new Set(library.map((f) => f.folder).filter(Boolean))].sort();
    const check = library.filter((f) => f.status === 'check');
    const list = library.filter((f) => f.status !== 'check' && (!q || f.name.toLowerCase().includes(q)) && (!libView.col || (libView.col === '·' ? !f.folder : f.folder === libView.col)));
    const tile = (f) => el('div', { class: 'g' },
      el('button', { type: 'button', class: 'gb', onclick: () => openEntry(f) }, el('img', { src: f.thumb, alt: '', loading: 'lazy' }), el('span', {}, f.name), el('small', {}, f.status === 'check' ? '⚠ ' + f.why : `${f.design.size.W}×${f.design.size.H} · ${time(f.ts)}`)),
      el('details', { class: 'more' }, el('summary', {}, 'Więcej'),
        f.src ? btn('Dopasowanie', () => importImage({ src: f.src, handles: clone(f.handles), opts: clone(f.opts), name: f.name }, f), 'b small') : null,
        btn('Zapisz tu bieżący projekt', () => { if (!DR) return; Object.assign(f, { design: clone(D), thumb: thumb(pair(DR, C(D), 480)), ts: Date.now(), dirty: true, status: 'ok' }); saveLib(f); renderPanel(); toast('Zapisano bieżący projekt jako ' + f.name); }, 'b small'),
        btn('Wyślij (na Dysk)', () => sendProject(f), 'b small'),
        btn('Zmień nazwę', () => { const n = window.prompt('Nowa nazwa', f.name); if (n && n.trim()) { f.name = n.trim().slice(0, 60); f.design.name = f.name; f.dirty = true; saveLib(f); renderPanel(); } }, 'b small'),
        sure('Usuń', () => { dropFrom(library, f, 'lib:'); renderPanel(); })));
    const more = list.length > libView.n;
    return [
      section('Nowy wzór ze zdjęcia lub z Nano Banana',
        el('p', { class: 'hint' }, 'Rozłożona koperta (środek i klapki) widziana od zewnątrz. Możesz wybrać kilka plików naraz. Obrys wykryje się sam.'),
        el('label', { class: 'b primary filebtn' }, 'Wybierz grafiki', el('input', { type: 'file', accept: 'image/*', multiple: true, onchange: (e) => { const fs = [...e.target.files]; e.target.value = ''; takeFiles(fs); } })),
        el('div', { class: 'row' }, btn('Wklej obraz', pasteImage), btn('Dodaj bieżący projekt', () => { if (DR) { addToLibrary({ name: D.name, design: clone(D), dirty: true }); toast('Dodano do biblioteki'); } }))),
      section('Folder na Dysku Google',
        S.folder && S.klucz ? el('div', {},
          btn(job ? 'Przerwij' : 'Odśwież bibliotekę', () => (job ? (job.stop = true) : refreshDrive()), 'b primary big'),
          el('p', { class: 'hint', id: 'jobinfo' }, job?.text || lastJob || 'Pobiera nowe grafiki i projekty z folderu. To, co już masz, zostaje.'))
          : el('div', {}, el('p', { class: 'hint' }, 'Wspólna biblioteka telefonu i komputera: wrzucasz grafiki do folderu, a tu naciskasz Odśwież.'), btn('Połącz folder (jednorazowo)', () => { goTab('opts'); const o = $('#opt-dysk'); if (o) { o.open = true; o.scrollIntoView(); } }, 'b primary'))),
      check.length ? section(`Do zatwierdzenia (${check.length})`, el('p', { class: 'hint' }, 'Program nie jest pewny obrysu. Otwórz, popraw punkty i zapisz.'), el('div', { class: 'gal' }, check.map(tile))) : null,
      section(`Moje wzory (${library.length - check.length})`,
        library.length > 6 ? el('input', { type: 'search', class: 'txt', placeholder: 'Szukaj po nazwie', value: libView.q, 'aria-label': 'Szukaj', onchange: (e) => { libView.q = e.target.value; libView.n = 24; renderPanel(); } }) : null,
        cols.length ? el('div', { class: 'chips' }, [['', 'Wszystkie'], ...cols.map((c) => [c, c]), ['·', 'Bez kolekcji']].map(([k, t]) => el('button', { type: 'button', 'aria-pressed': String(libView.col === k), onclick: () => { libView.col = k; libView.n = 24; renderPanel(); } }, t))) : null,
        list.length ? el('div', { class: 'gal' }, list.slice(0, libView.n).map(tile)) : el('p', { class: 'hint' }, library.length ? 'Nic nie pasuje do wyszukiwania.' : 'Tu trafią Twoje wzory. Otwarty wzór edytujesz jak każdy projekt.'),
        more ? btn('Pokaż więcej', () => { libView.n += 24; renderPanel(); }) : null),
      section('12 nowych wizji do wygenerowania',
        el('p', { class: 'hint' }, 'Skopiuj prompt, w Gemini dołącz pusty szablon i wygeneruj. Zapisz wynik w folderze na Dysku albo wgraj go tutaj.'),
        el('div', { class: 'row' }, btn('Pusty szablon', saveTemplate), btn('Otwórz Gemini', openGemini), btn('Kopiuj wszystkie prompty', () => copy(VISIONS.map((v) => `### ${v.nazwa}\n\n${promptFor({ vision: v.k, motyw: '' })}`).join('\n\n\n'), 'Skopiowano 12 promptów'))),
        el('div', { class: 'vis' }, VISIONS.map((v) => el('div', { class: 'vi' }, el('b', {}, v.nazwa), el('small', {}, v.opis), btn('Kopiuj prompt', () => copy(promptFor({ vision: v.k, motyw: '' }), `Skopiowano: ${v.nazwa}`), 'b small'))))),
    ].filter(Boolean);
  },

  size() {
    const { W, H, dol } = D.size, bed = bedOf(D), g = geom(D.size, bed), dd = H - (g.T - g.off - g.hinge), lo = Math.ceil(dd + ROZ + 1), hi = Math.floor(maxDol(W, H, bed)), m = maxSize(bed, W / H);
    const cur = SIZES.find((z) => z.W === W && z.H === H);
    return [
      section('Rozmiar koperty',
        el('div', { class: 'sizes' }, SIZES.map((z) => { const ok = fits(z.W, z.H, bed); return el('button', { type: 'button', class: 'size', 'aria-pressed': String(z === cur), disabled: !ok, onclick: () => resize(z.W, z.H) }, el('i', { style: `width:${z.W / 4.2}px;height:${z.H / 4.2}px` }), el('b', {}, z.nazwa), el('small', {}, `${z.W}×${z.H} mm`), el('small', {}, ok ? z.opis : `stół od ${needBed(z.W, z.H)} mm`)); })),
        cur ? null : el('p', { class: 'hint' }, `Teraz: własny rozmiar ${W}×${H} mm.`)),
      section('Własny rozmiar',
        slider('Szerokość', W, 90, 300, 1, (v) => resize(v, H), (v) => v + ' mm'), slider('Wysokość', H, 60, 200, 1, (v) => resize(W, v), (v) => v + ' mm'),
        hi > lo ? slider('Klapka dolna', dol, lo, hi, 0.5, (v) => change((d) => { d.size.dol = v; }), (v) => v + ' mm') : null,
        el('div', { class: 'row' }, btn(`Największa na tym stole (${m.W}×${m.H})`, () => resize(m.W, m.H)), btn('Ustaw jako domyślny', () => { if (!cur) { toast('Domyślny może być tylko rozmiar z listy'); return; } setS((o) => { o.size = cur.k; }); toast('Nowe projekty zaczną od ' + cur.nazwa); })),
        el('p', { class: 'hint' }, `Wkładka do środka: do około ${W - 13}×${H - 13} mm. Magnes 8×4×1 i blaszka ø10 zostają takie same w każdym rozmiarze.`)),
      section('Stół drukarki', bedPicker(bed, (b) => setBed(b)),
        btn('Ustaw jako domyślną drukarkę', () => { setS((o) => { o.bed = { ...bedOf(D) }; }); toast('Zapisano: ' + bedName(bedOf(D))); }),
        BEDS[bed.k].profil ? el('p', { class: 'hint' }, '3MF zawiera profil K1C i pauzę na tiul.') : el('p', { class: 'hint warn' }, 'Dla tej drukarki 3MF nie ma profilu. W slicerze wybierz swoją drukarkę, warstwy 0,2 + 0,16 i sprawdź, czy jest pauza przed warstwą 0,36. Potem wgraj G-code w Kontroli.')),
    ];
  },

  layers() {
    const L = D.layers;
    const arts = ['front', 'back'].filter((k) => L[k].style === 'wlasny' && L[k].art);
    const fr0 = arts.length && L[arts[0]].art.frame, entry = library.find((x) => x.id === D.lib);
    const artBox = arts.length ? section('Wzór z obrazka',
      L[arts[0]].art.v === 2 ? select('Ramka', fr0, [['prosta', 'Prosta, jak na obrazku'], ['mocna', 'Wzmocniona'], ['obraz', 'Bez zmian (ślad z obrazka)']], (v) => change((d) => { for (const k of arts) d.layers[k].art.frame = v; }))
        : toggle('Wzmocniona ramka programu na krawędziach', fr0, (v) => change((d) => { for (const k of arts) d.layers[k].art.frame = v; })),
      el('p', { class: 'hint' }, 'Ramka nie zmienia wymiarów koperty ani rysunku. Mniejsza gęstość usuwa najdrobniejsze detale, większa dosypuje drobne elementy w puste miejsca.'),
      L[arts[0]].art.v === 2 ? toggle('Drobniejsze detale: linie od 0,5 mm zamiast 0,8 (lżejszy wzór, delikatniejszy druk)', !!L[arts[0]].art.fine, (v) => change((d) => { for (const k of arts) d.layers[k].art.fine = v; })) : null,
      fitInfo(),
      entry?.src ? btn('Popraw dopasowanie do zdjęcia', () => importImage({ src: entry.src, handles: clone(entry.handles), opts: clone(entry.opts), name: entry.name }, entry)) : null) : null;
    const patt = (k, title) => section(title,
      el('div', { class: 'row' }, lock(k), select('Wzór', L[k].style, Object.entries(STYLES).filter(([s]) => s !== 'wlasny' || L[k].art).map(([s, o]) => [s, o.nazwa]), (v) => change((d) => { d.layers[k].style = v; }))),
      slider('Gęstość', L[k].density, 0.65, 1.5, 0.05, (v) => change((d) => { d.layers[k].density = v; }), (v) => Math.round(v * 100) + '%'),
      slider('Grubość linii', L[k].width, 0.85, 1.5, 0.05, (v) => change((d) => { d.layers[k].width = v; }), (v) => Math.round(v * 100) + '%'),
      slider('Kąt wzoru', L[k].angle, -90, 90, 5, (v) => change((d) => { d.layers[k].angle = v; }), (v) => v + '°'),
      el('div', { class: 'row' }, toggle(k === 'front' ? 'Bohater na środku' : 'Akcenty klapek', L[k].hero, (v) => change((d) => { d.layers[k].hero = v; })), toggle('Wypełniaj puste miejsca', L[k].fill, (v) => change((d) => { d.layers[k].fill = v; })), btn('Inny układ', () => change((d) => { d.layers[k].seed = (d.layers[k].seed % 997) + 1; }))));
    return [
      globalBox(),
      ...(artBox ? [artBox] : []),
      patt('front', 'Przód'), patt('back', 'Tył (cztery klapki)'),
      section('Obrzeże klapek',
        el('div', { class: 'row' }, lock('frame'), select('Ozdoba', L.frame.style, [['auto', 'Wg stylu'], ['prazki', 'Prążki deco'], ['kropki', 'Kropki'], ['falbanka', 'Falbanka'], ['zygzak', 'Zygzak'], ['gladka', 'Gładka']], (v) => change((d) => { d.layers.frame.style = v; }))),
        slider('Grubość ramki', L.frame.width, 1, 1.6, 0.05, (v) => change((d) => { d.layers.frame.width = v; }), (v) => (1.7 * v).toFixed(1) + ' mm'),
        toggle('Szczebelki między listwami', L.frame.rungs, (v) => change((d) => { d.layers.frame.rungs = v; }))),
      section('Wzmocnienia klapek',
        toggle('Poprzeczki w narożach', D.reinforce.corners, (v) => change((d) => { d.reinforce.corners = v; })),
        toggle('Druga listwa przy zawiasie', D.reinforce.hinge, (v) => change((d) => { d.reinforce.hinge = v; })),
        toggle('Żebra łączące rozetę z ramką', D.reinforce.rosette, (v) => change((d) => { d.reinforce.rosette = v; }))),
      section('Rozeta i zapięcie',
        el('div', { class: 'row' }, lock('rosette'), select('Rozeta', L.rosette.type, [['auto', 'Wg stylu'], ['platki', 'Płatki'], ['promienie', 'Promienie'], ['perly', 'Perły'], ['muszla', 'Muszla'], ['slonce', 'Słońce'], ['koronka', 'Koronka']], (v) => change((d) => { d.layers.rosette.type = v; }))),
        slider('Wielkość rozety', L.rosette.size, 0.8, 1.3, 0.05, (v) => change((d) => { d.layers.rosette.size = v; }), (v) => Math.round(v * 100) + '%'),
        el('p', { class: 'hint' }, 'Gniazda są stałe: magnes 8×4×1 w klapce górnej, blaszka ø10 w dolnej.')),
    ];
  },

  text() {
    const rows = D.texts.map((t, i) => section(`Napis ${i + 1}`,
      el('input', { type: 'text', class: 'txt', value: t.text, maxlength: 60, 'aria-label': 'Treść napisu', onchange: (e) => change((d) => { d.texts[i].text = e.target.value; }) }),
      select('Krój', t.font, [...Object.entries(FONT_NAMES), ...Object.keys(userFonts).map((k) => [k, 'Własny: ' + k])], (v) => change((d) => { d.texts[i].font = v; })),
      select('Miejsce', t.panel, Object.entries(PANEL_NAMES), (v) => change((d) => { Object.assign(d.texts[i], { panel: v, x: 0, y: v === 'srodek' ? -14 : v === 'gora' ? 6 : 0, size: v === 'srodek' ? 20 : 11, width: v === 'srodek' ? 80 : v === 'lewa' || v === 'prawa' ? 26 : 50 }); })),
      slider('Wysokość', t.size, 5, 70, 1, (v) => change((d) => { d.texts[i].size = v; }), (v) => Math.round(v) + ' mm'),
      slider('Maks. szerokość', t.width, 12, 220, 2, (v) => change((d) => { d.texts[i].width = v; }), (v) => Math.round(v) + ' mm'),
      slider('Obrót', t.rot || 0, -90, 90, 5, (v) => change((d) => { d.texts[i].rot = v; }), (v) => v + '°'),
      btn('Usuń napis', () => change((d) => { d.texts.splice(i, 1); sel = null; }), 'b danger')));
    const a = el('input', { type: 'text', class: 'ini', maxlength: 2, placeholder: 'A', 'aria-label': 'Pierwszy inicjał' });
    const b = el('input', { type: 'text', class: 'ini', maxlength: 2, placeholder: 'P', 'aria-label': 'Drugi inicjał' });
    return [
      el('p', { class: 'hint' }, 'Napis przeciągniesz palcem lub myszą bezpośrednio na podglądzie.'),
      section('Inicjały w wieńcu', el('div', { class: 'row' }, a, el('span', {}, '&'), b, btn('Dodaj monogram', () => {
        const x = a.value.trim(), y = b.value.trim();
        if (!x && !y) { toast('Wpisz przynajmniej jeden inicjał'); return; }
        change((d) => {
          d.texts = d.texts.filter((t) => t.panel !== 'srodek');
          d.texts.push({ text: x && y ? `${x} & ${y}` : x || y, font: 'cormorant', panel: 'srodek', x: 0, y: 2, size: 28, width: 60, rot: 0 });
          d.ornaments = d.ornaments.filter((o) => !o.wreath);
          for (const [oy, rot] of [[-20, 35], [-4, 72], [13, 108], [28, 145]]) d.ornaments.push({ type: 'listek', panel: 'srodek', x: -42 + Math.abs(oy - 4) * 0.22, y: oy, size: 9, rot: 180 - rot, mirror: true, wreath: true });
          d.layers.front.hero = false;
        });
      }, 'b primary'))),
      ...rows,
      btn('+ Dodaj napis', () => change((d) => { d.texts.push({ text: 'Napis', font: STYLES[d.layers.front.style].font, panel: 'gora', x: 0, y: 6, size: 11, width: 50, rot: 0 }); }), 'b primary'),
      section('Własny font (TTF / OTF)', filePick('Wybierz plik czcionki', { accept: '.ttf,.otf,.woff', onchange: async (e) => {
        const f = e.target.files[0];
        if (!f) return;
        const key = f.name.replace(/\.\w+$/, '').slice(0, 30);
        userFonts[key] = await f.arrayBuffer();
        put('fonts', userFonts);
        worker?.terminate(); waiting.clear(); building = false; startWorker();
        toast(`Dodano font „${key}”`);
        rebuild(); renderPanel();
      } })),
    ];
  },

  orn() {
    const add = (type) => change((d) => {
      d.ornaments.push({ type, panel: 'srodek', x: -58, y: 16, size: 12, rot: 90, mirror: true });
      sel = { kind: 'orn', id: d.ornaments.length - 1 };
    });
    const list = D.ornaments.map((o, i) => {
      const open = sel && sel.kind === 'orn' && sel.id === i;
      return el('div', { class: 'item' + (open ? ' open' : '') },
        el('button', { type: 'button', class: 'itemh', onclick: () => { sel = open ? null : { kind: 'orn', id: i }; paint(); renderPanel(); } }, `${MOTIF_NAMES[o.type]} · ${PANEL_NAMES[o.panel]}`),
        open ? el('div', {},
          select('Miejsce', o.panel, Object.entries(PANEL_NAMES), (v) => change((d) => { Object.assign(d.ornaments[i], { panel: v, x: 0, y: 0 }); })),
          slider('Rozmiar', o.size, 4, 60, 1, (v) => change((d) => { d.ornaments[i].size = v; }), (v) => Math.round(v) + ' mm'),
          slider('Obrót', o.rot, 0, 360, 5, (v) => change((d) => { d.ornaments[i].rot = v; }), (v) => v + '°'),
          toggle('Lustrzane odbicie', o.mirror, (v) => change((d) => { d.ornaments[i].mirror = v; })),
          btn('Usuń', () => change((d) => { d.ornaments.splice(i, 1); sel = null; }), 'b danger')) : null);
    });
    const m = D.motif;
    const retrace = async (patch) => {
      const base = { ...D.motif, ...patch };
      const c = contours(mask(await loadImage(base.src), base.mode, base.thr, base.invert));
      if (!c.length) toast('Nic nie widać: przesuń próg albo zmień tryb');
      change((d) => { d.motif = { ...base, contours: c }; });
    };
    return [
      section('Twój motyw ze zdjęcia, logo lub rysunku dziecka',
        filePick('Wybierz obraz', { accept: 'image/*', onchange: async (e) => {
          const f = e.target.files[0];
          if (!f) return;
          try {
            const url = URL.createObjectURL(f), im = await loadImage(url);
            const k = Math.min(1, 640 / Math.max(im.width, im.height)), cv = document.createElement('canvas');
            cv.width = Math.round(im.width * k); cv.height = Math.round(im.height * k);
            cv.getContext('2d').drawImage(im, 0, 0, cv.width, cv.height);
            URL.revokeObjectURL(url);
            const src = cv.toDataURL('image/png');
            const base = { src, mode: 'kartka', thr: 205, invert: false, size: 46, x: 0, y: 12, rot: 0, panel: 'srodek' };
            const c = contours(mask(await loadImage(src), base.mode, base.thr, false));
            change((d) => { d.motif = { ...base, contours: c }; d.layers.front.hero = false; for (const t of d.texts) if (t.panel === 'srodek') { t.y = -27; t.size = Math.min(t.size, 15); } });
          } catch (err) { toast('Nie udało się wczytać obrazka (użyj JPG lub PNG)'); }
        } }),
        m ? el('div', {},
          el('img', { src: m.src, alt: 'Wgrany obrazek', class: 'preview' }),
          select('Sposób', m.mode, [['kartka', 'Rysunek na kartce (wyrównuje cienie)'], ['kontur', 'Czyste logo / szkic'], ['sylwetka', 'Sylwetka ze zdjęcia']], (v) => retrace({ mode: v, thr: v === 'sylwetka' ? 60 : v === 'kontur' ? 140 : 205 })),
          slider('Czułość / próg', m.thr, m.mode === 'sylwetka' ? 10 : 60, m.mode === 'sylwetka' ? 200 : 245, 5, (v) => retrace({ thr: v })),
          toggle('Odwróć', m.invert, (v) => retrace({ invert: v })),
          select('Miejsce', m.panel, Object.entries(PANEL_NAMES), (v) => change((d) => { Object.assign(d.motif, { panel: v, x: 0, y: v === 'srodek' ? 12 : 0, size: v === 'srodek' ? 46 : 24 }); })),
          slider('Rozmiar', m.size, 8, 150, 1, (v) => change((d) => { d.motif.size = v; }), (v) => Math.round(v) + ' mm'),
          slider('Obrót', m.rot, -180, 180, 5, (v) => change((d) => { d.motif.rot = v; }), (v) => v + '°'),
          btn('Usuń motyw', () => change((d) => { d.motif = null; d.layers.front.hero = true; }), 'b danger')) : el('p', { class: 'hint' }, 'Portrety i zwierzęta: tryb „sylwetka”, najlepiej na jednolitym tle.')),
      section('Dodaj ornament', el('div', { class: 'grid' }, Object.entries(MOTIF_NAMES).map(([k, t]) => btn(t, () => add(k), 'b small')))),
      section(`Na kopercie (${D.ornaments.length})`, el('div', { class: 'row' }, lock('ornaments'), el('span', { class: 'hint' }, 'blokada chroni ozdoby w generatorze')), ...list,
        D.ornaments.length ? btn('Usuń wszystkie', () => change((d) => { d.ornaments = []; sel = null; }), 'b danger') : null),
    ];
  },

  color() {
    const pick = (label, k) => el('label', { class: 'col' }, el('input', { type: 'color', value: D.colors[k], onchange: (e) => change((d) => { d.colors[k] = e.target.value; }) }), el('span', {}, label));
    return [
      section('Palety', el('div', { class: 'row' }, lock('colors'), el('span', { class: 'hint' }, 'zablokuj, by generator nie ruszał kolorów')),
        el('div', { class: 'pals' }, PALETTES.map(([n, t, l, a]) => el('button', { type: 'button', class: 'pal', onclick: () => change((d) => { d.colors = { tulle: t, lace: l, accent: a }; }) }, el('i', { style: `background:linear-gradient(90deg,${t} 0 50%,${l} 50% 75%,${a} 75%)` }), n)))),
      section('Własne kolory', el('div', { class: 'row' }, pick('Tiul', 'tulle'), pick('Koronka', 'lace'), D.colorMode === 2 ? pick('Akcent', 'accent') : null)),
      section('Liczba kolorów', colorSwitch()),
    ];
  },

  studio() {
    const three = el('div', { class: 'cards' }), cross = el('div', { class: 'cards' });
    const sources = [['cur', 'Bieżący projekt'], ...favorites.map((f) => ['f' + f.id, '♥ ' + f.name]), ...library.map((f) => ['l' + f.id, '' + f.name]), ...history.slice(0, 15).map((h) => ['h' + h.id, `${time(h.ts)} ${h.name}`])];
    const src = (k) => (k === 'cur' ? D : (k[0] === 'f' ? favorites : k[0] === 'l' ? library : history).find((x) => String(x.id) === k.slice(1))?.design || D);
    const mixSel = {};
    const parts = [['front', 'Przód'], ['back', 'Tył'], ['frame', 'Obrzeże'], ['rosette', 'Rozeta'], ['colors', 'Kolory'], ['texts', 'Napisy'], ['ornaments', 'Ozdoby i motyw']];
    const parents = { a: 'cur', b: favorites[0] ? 'f' + favorites[0].id : 'cur', t: 0.5 };
    return [
      section('Generator trzech propozycji',
        el('p', { class: 'hint' }, 'Zablokowane warstwy (kłódka) zostają, reszta się zmienia.'),
        el('div', { class: 'locks' }, parts.slice(0, 5).concat([['texts', 'Napisy'], ['ornaments', 'Ozdoby']]).map(([k, t]) => el('span', {}, lock(k), t))),
        el('div', { class: 'row' }, btn('Delikatne warianty', () => proposals(three, [0, 1, 2].map(() => mutate(D, false)))), btn('Trzy nowe propozycje', () => proposals(three, mutateThree(D)), 'b primary')),
        three),
      section('Mikser (remiksowanie)',
        el('p', { class: 'hint' }, 'Weź przód z jednego projektu, tył z drugiego, kolory z trzeciego. Zablokowane warstwy zostają.'),
        ...parts.map(([k, t]) => { mixSel[k] = 'cur'; return select(t, 'cur', sources, (v) => { mixSel[k] = v; }); }),
        btn('Zmiksuj', () => change((d) => {
          const now = clone(d);
          for (const [k] of parts) {
            if (now.locks[k] && k !== 'texts' && k !== 'ornaments') continue;
            const s = mixSel[k] === 'cur' ? now : clone(src(mixSel[k]));
            if (k === 'colors') d.colors = s.colors;
            else if (k === 'texts') d.texts = s.texts;
            else if (k === 'ornaments') { d.ornaments = s.ornaments; d.motif = s.motif; }
            else d.layers[k] = s.layers[k];
          }
          d.name = 'Remiks ' + new Date().toLocaleTimeString('pl-PL', { hour: '2-digit', minute: '2-digit' });
        }), 'b primary')),
      section('Krzyżowanie projektów',
        el('p', { class: 'hint' }, 'Dwoje rodziców, troje potomków. Suwak mówi, do kogo mają być bardziej podobni.'),
        select('Rodzic A', parents.a, sources, (v) => { parents.a = v; }), select('Rodzic B', parents.b, sources, (v) => { parents.b = v; }),
        slider('A ↔ B', 0.5, 0, 1, 0.1, (v) => { parents.t = v; }, (v) => `${Math.round((1 - v) * 100)}% A / ${Math.round(v * 100)}% B`),
        btn('Skrzyżuj', () => proposals(cross, [0, 1, 2].map((i) => breed(src(parents.a), src(parents.b), parents.t, i))), 'b primary'), cross),
      section(`Ulubione (${favorites.length})`, gallery(favorites, 'fav')),
      section(`Historia wersji (${history.length})`, btn('Zapisz wersję teraz', () => snapshot(true)), gallery(history, 'hist')),
    ];
  },

  check() {
    const res = el('div', {}), viewer = el('div', {});
    const bad = AN ? AN.checks.filter((c) => !c.ok) : [], err = bad.some((c) => c.level === 'err'), good = AN ? AN.checks.filter((c) => c.ok) : [];
    const row = (c) => el('li', { class: c.ok ? 'ok' : c.level }, el('b', {}, c.name), el('span', {}, c.info));
    const places = AN ? AN.marks.length : 0;
    return [
      el('section', { class: 'verdictbox ' + (!AN ? '' : err ? 'err' : bad.length ? 'warn' : 'ok') },
        el('h3', {}, !AN ? 'Sprawdzam projekt…' : err ? 'Nie drukuj jeszcze' : bad.length ? 'Da się drukować, ale są uwagi' : 'Gotowe do druku'),
        AN ? el('p', { class: 'hint' }, `${(AN.stats.bbox[2] - AN.stats.bbox[0]).toFixed(0)} × ${(AN.stats.bbox[3] - AN.stats.bbox[1]).toFixed(0)} mm na stole, wysokość ${AN.stats.height} mm, około ${AN.stats.grams} g filamentu.${D.auto !== false && DR?.voids ? ` Otwarte pełne miejsca: ${DR.voids}.` : ''}`) : null,
        bad.length ? el('ul', { class: 'checks' }, bad.map(row)) : null,
        el('div', { class: 'row' }, bad.length || D.auto === false ? btn('Napraw automatycznie', autoTune, 'b primary') : AN ? btn('Przejdź do plików', () => goTab('export'), 'b primary') : null,
          btn('Zaznacz pustkę', () => setTool(true)),
          places ? btn(showMarks ? 'Ukryj miejsca' : `Pokaż miejsca (${places})`, () => { showMarks = !showMarks; if (showMarks && view !== 'front' && view !== 'back' && view !== 'pair') setView(AN.marks[0].panel === 'srodek' ? 'front' : 'back'); paint(); renderPanel(); }) : null),
        showMarks && places ? el('p', { class: 'hint' }, 'Czerwone: za cienkie. Pomarańczowe: za pełne. Niebieskie: za puste.') : null),
      good.length ? el('details', { class: 'fold' }, el('summary', {}, `Co przeszło kontrolę (${good.length})`), el('ul', { class: 'checks' }, good.map(row))) : null,
      section('Kontrola G-code przed drukiem',
        el('p', { class: 'hint' }, 'Wgraj plik .gcode (albo .gcode.3mf) z Creality Print lub OrcaSlicer. Plik zostaje na Twoim urządzeniu.'),
        filePick('Wybierz plik G-code', { accept: '.gcode,.gco,.3mf,text/plain', onchange: (e) => e.target.files[0] && runGcode(e.target.files[0], res, viewer) }), res, viewer),
    ];
  },

  export() {
    const names = el('textarea', { rows: 5, placeholder: 'Jedna osoba w wierszu, np.\nBabcia Zosia\nKasia i Tomek', 'aria-label': 'Lista gości' });
    const idx = el('select', {}, D.texts.map((t, i) => el('option', { value: i }, t.text || `Napis ${i + 1}`)));
    return [
      section('Paczka do druku',
        btn('ZIP ze wszystkim', () => doExport(S.zip, true), 'b primary big'),
        el('div', { class: 'grid' }, ['3mf', 'stl', 'svg', 'png', 'json'].map((k) => btn(k.toUpperCase(), () => doExport([k], false)))),
        el('p', { class: 'hint' }, `${bedName(bedOf(D))}, ${D.colorMode === 2 ? '2 kolory (wymaga CFS lub innego podajnika)' : '1 kolor'}. 3MF ma zapisaną pauzę przed warstwą 0,36${BEDS[bedOf(D).k].profil ? ' i profil K1C' : ', bez profilu drukarki'}. Otwórz go w OrcaSlicer lub Creality Print jako projekt, nie skaluj i nie obracaj.`),
        el('p', { class: 'hint' }, 'Na telefonie plik zapisze się w Pobranych. Stamtąd prześlij go na komputer (np. przez Dysk) i potnij w slicerze.')),
      costBox(),
      section('Prezentacja', el('div', { class: 'row' }, btn('Mockup PNG', async () => DR && save(fname() + '_mockup.png', await png(mockup(DR, C(D))))), btn('Udostępnij podgląd', async () => DR && shareFile(fname() + '.png', await png(pair(DR, C(D), 1400)), false)), btn('Zrzut widoku 3D', async () => { setView('3d'); setTimeout(async () => save(fname() + '_3d.png', await (await fetchData(view3d.snapshot()))), 900); }))),
      section('Seria imienna dla gości',
        el('p', { class: 'hint' }, 'Każda osoba dostaje własne 3MF i podgląd. Wybierz, który napis ma się zmieniać.'),
        el('label', { class: 'sel' }, el('span', {}, 'Podmieniaj'), idx), names,
        btn('Utwórz serię (ZIP)', () => guests(names.value, +idx.value), 'b primary')),
      section('Projekt', el('p', { class: 'hint' }, 'Projekt można wysłać jako obrazek PNG: wygląda jak podgląd, a program odczyta z niego wszystko.'),
        btn('Wyślij projekt (PNG)', () => sendProject()),
        el('p', { class: 'hint' }, 'Wczytaj projekt z pliku PNG lub JSON:'),
        filePick('Wybierz zapisany projekt', { accept: '.json,.png,application/json,image/png', onchange: async (e) => {
          try {
            const f = e.target.files[0], d = /\.png$/i.test(f.name) ? extract(new Uint8Array(await f.arrayBuffer()))?.design : JSON.parse(await f.text());
            if (!valid(d)) throw new Error();
            setDesign(normalize({ ...fresh(d.occasion), ...d, bed: d.bed || { ...DEFAULT_BED } }));
          } catch (err) { toast('To nie jest plik projektu Koperta Studio'); }
        } })),
      section('Przed pierwszym drukiem', btn('Kupon testowy magnesu i linii (3MF)', async () => {
        try { const out = await call('coupon', D); await save('kupon_test.3mf', out.files['kupon_test.3mf']); } catch (e) { toast(e.message); }
      }), el('details', {}, el('summary', {}, 'Instrukcja druku'), el('pre', {}, DRUK_MD))),
    ].filter(Boolean);
  },

  opts() {
    const T = (k, label, ph, type = 'text') => el('label', { class: 'sel' }, el('span', {}, label), el('input', { type, class: 'txt', value: S[k], placeholder: ph, autocomplete: 'off', onchange: (e) => setS((o) => { o[k] = e.target.value.trim(); }) }));
    const money = (k, label, unit) => el('label', { class: 'sel' }, el('span', {}, label), el('span', { class: 'row' }, el('input', { type: 'number', class: 'txt num', min: 0, step: '0.01', value: S.koszt[k] || '', placeholder: '0', onchange: (e) => setS((o) => { o.koszt[k] = Math.max(0, +e.target.value || 0); }) }), unit));
    const code = el('input', { type: 'text', class: 'txt', placeholder: 'Wklej kod z drugiego urządzenia', 'aria-label': 'Kod ustawień' });
    return [
      section('Drukarka domyślna', bedPicker(S.bed, (b) => setS((o) => { o.bed = b; })),
        el('label', { class: 'sel' }, el('span', {}, 'Komenda pauzy'), el('input', { type: 'text', class: 'txt', value: S.pauza, placeholder: BEDS[S.bed.k].pauza + ' (domyślna)', onchange: (e) => setS((o) => { o.pauza = e.target.value.trim(); }) })),
        btn('Zastosuj do otwartego projektu', () => { setBed({ ...S.bed }); toast('Ustawiono: ' + bedName(S.bed)); })),
      section('Nowe projekty',
        select('Rozmiar', S.size, SIZES.map((z) => [z.k, `${z.nazwa} (${z.W}×${z.H})`]), (v) => setS((o) => { o.size = v; })),
        select('Kolory', String(S.kolory), [['1', '1 kolor'], ['2', '2 kolory (CFS)']], (v) => setS((o) => { o.kolory = +v; })),
        select('Okazja', S.okazja, Object.entries(OCCASIONS).map(([k, o]) => [k, o.nazwa]), (v) => setS((o) => { o.okazja = v; })),
        toggle('Wzmocnienia klapek i żebra rozety', S.wzmocnienia, (v) => setS((o) => { o.wzmocnienia = v; }))),
      section('Wygląd',
        select('Motyw', S.motyw, [['ciemny', 'Ciemny'], ['jasny', 'Jasny'], ['auto', 'Jak w telefonie']], (v) => setS((o) => { o.motyw = v; })),
        slider('Wielkość tekstu', S.tekst, 85, 140, 5, (v) => setS((o) => { o.tekst = v; }), (v) => v + '%'),
        el('div', { class: 'row' }, 'Kolor przycisków', ...['#d8b36a', '#e08b9b', '#7fb8d8', '#8cc79a', '#b79be0'].map((c) => el('button', { type: 'button', class: 'dot', 'aria-label': 'Kolor ' + c, 'aria-pressed': String(S.akcent === c), style: `background:${c}`, onclick: () => setS((o) => { o.akcent = c; }) }))),
        select('Po otwarciu', S.start, TABS.map(([k, t]) => [k, t]), (v) => setS((o) => { o.start = v; })),
        select('Podgląd', S.widok, [['auto', 'Automatycznie'], ['pair', 'Przód i tył'], ['front', 'Przód'], ['back', 'Tył'], ['bed', 'Stół']], (v) => { setS((o) => { o.widok = v; }); if (v !== 'auto') setView(v); })),
      section('Widoczne zakładki', el('p', { class: 'hint' }, 'Ukryj to, czego nie używasz. Nic nie zginie, zawsze możesz je przywrócić.'),
        el('div', { class: 'two' }, TABS.filter(([k]) => !ALWAYS.includes(k)).map(([k, t]) => toggle(t, !S.ukryte.includes(k), (v) => setS((o) => { o.ukryte = v ? o.ukryte.filter((x) => x !== k) : [...o.ukryte, k]; }))))),
      section('Nano Banana',
        toggle('Przygotuj prompt po ankiecie w Start', S.prompt, (v) => setS((o) => { o.prompt = v; })),
        select('Rozmiar po wczytaniu', S.proporcje, [['rysunek', 'Bez zniekształceń'], ['rozmiar', 'Zawsze mój domyślny']], (v) => setS((o) => { o.proporcje = v; })),
        toggle('Po wczytaniu grafiki dopasuj grubość i gęstość do druku', S.dopasuj, (v) => setS((o) => { o.dopasuj = v; })),
        toggle('Pewne grafiki zapisuj od razu, bez okna dopasowania', S.pewne, (v) => setS((o) => { o.pewne = v; })),
        T('gemini', 'Adres Gemini', DEFAULTS.gemini)),
      el('section', { id: 'opt-dysk' }, el('h3', {}, 'Folder na Dysku Google'),
        T('folder', 'Link do folderu', 'https://drive.google.com/drive/folders/…'),
        T('klucz', 'Klucz API', 'Klucz z Google Cloud', 'password'),
        toggle('Odświeżaj po uruchomieniu programu', S.autoOdswiez, (v) => setS((o) => { o.autoOdswiez = v; })),
        el('div', { class: 'row' }, btn('Sprawdź połączenie', testDrive, 'b primary'), sure('Pobierz wszystko od nowa', async () => { await put('known', {}); goTab('lib'); refreshDrive(); })),
        el('details', {}, el('summary', {}, 'Jak to ustawić (raz, około 5 kroków)'), el('ol', {},
          el('li', {}, 'Na Dysku Google utwórz folder, np. „Koperta Studio”. Udostępnij → Dostęp ogólny → ', el('b', {}, 'Każda osoba mająca link, przeglądający'), '. Skopiuj link i wklej go wyżej.'),
          el('li', {}, 'Otwórz ', link('https://console.cloud.google.com/projectcreate', 'Google Cloud'), ' i utwórz projekt, np. „koperta-studio”.'),
          el('li', {}, 'Włącz ', link('https://console.cloud.google.com/apis/library/drive.googleapis.com', 'Google Drive API'), ' w tym projekcie.'),
          el('li', {}, 'W ', link('https://console.cloud.google.com/apis/credentials', 'Danych logowania'), ' wybierz Utwórz dane logowania → Klucz API.'),
          el('li', {}, 'Ogranicz klucz: interfejs tylko ', el('b', {}, 'Google Drive API'), ', witryny tylko ', el('b', {}, location.origin + '/*'), '. Skopiuj klucz i wklej go wyżej.'))),
        el('p', { class: 'hint' }, 'Folder zobaczy każdy, kto zna link. Nie wrzucaj tam projektów z nazwiskami klientów. Podfoldery stają się kolekcjami w bibliotece.')),
      section('Pliki',
        T('przedrostek', 'Początek nazwy', 'koperta'),
        el('p', { class: 'hint' }, 'Co ma być w ZIP ze wszystkim:'),
        el('div', { class: 'two' }, ['3mf', 'stl', 'svg', 'png', 'json'].map((k) => toggle(k.toUpperCase(), S.zip.includes(k), (v) => setS((o) => { const z = v ? [...o.zip, k] : o.zip.filter((x) => x !== k); o.zip = z.length ? z : ['3mf']; }))), toggle('Instrukcja', S.instrukcja, (v) => setS((o) => { o.instrukcja = v; })))),
      section('Ceny do wyceny', el('p', { class: 'hint' }, 'Wpisz swoje ceny, a w Eksporcie zobaczysz koszt jednej koperty.'),
        money('filament', 'Filament', 'zł/kg'), money('tiul', 'Tiul', 'zł/szt.'), money('magnes', 'Magnes i blaszka', 'zł/szt.'), money('praca', 'Praca i prąd', 'zł/szt.'), money('narzut', 'Narzut', '%')),
      section('Kopia i drugie urządzenie',
        el('p', { class: 'hint' }, 'Kopia zawiera bibliotekę, ulubione, pomysły, fonty i opcje.'),
        el('div', { class: 'row' }, btn('Zapisz pełną kopię', backup, 'b primary'), el('label', { class: 'b filebtn2' }, 'Wczytaj kopię', el('input', { type: 'file', accept: '.zip,application/zip', onchange: (e) => e.target.files[0] && restore(e.target.files[0]) }))),
        slider('Wersji w historii', S.historia, 10, 100, 10, (v) => setS((o) => { o.historia = v; })),
        el('p', { class: 'hint' }, 'Przenieś same opcje (z folderem i kluczem) na drugie urządzenie. Kodu nikomu nie pokazuj.'),
        el('div', { class: 'row' }, btn('Kopiuj kod opcji', () => copy('KS1.' + btoa(unescape(encodeURIComponent(JSON.stringify(S)))), 'Skopiowano kod. Wklej go na drugim urządzeniu.')), code, btn('Zastosuj', () => {
          try { const o = JSON.parse(decodeURIComponent(escape(atob(code.value.trim().replace(/^KS1\./, ''))))); setS((x) => Object.assign(x, mergeS(o))); toast('Opcje przeniesione'); } catch (e) { toast('To nie jest kod opcji'); }
        }))),
      section('Program', el('p', {}, `Koperta Studio ${VERSION}`),
        toggle('Aktualizuj automatycznie', S.aktualizuj, (v) => setS((o) => { o.aktualizuj = v; })),
        el('div', { class: 'row' }, btn('Sprawdź aktualizację', checkUpdate), sure('Przywróć opcje domyślne', () => { const { folder, klucz } = S; S = mergeS({ folder, klucz }); setS(() => {}); toast('Przywrócono opcje. Folder i projekty zostały.'); }))),
    ];
  },

  ideas() {
    const mine = ideas.slice().sort((a, b) => b.ts - a.ts);
    const form = draft ? section(draft.id ? 'Edytuj pomysł' : 'Nowy pomysł',
      ...FIELDS.map(([k, t, ph], i) => el('label', { class: 'fld' }, el('span', {}, t), el(i ? 'textarea' : 'input', { class: 'txt', rows: i ? 3 : null, placeholder: ph, value: draft[k] || '', oninput: (e) => { draft[k] = e.target.value; } }))),
      select('Priorytet', draft.priorytet || 'sredni', Object.entries(PRIO), (v) => { draft.priorytet = v; }),
      select('Gdzie', draft.gdzie || 'telefon i komputer', ['telefon i komputer', 'telefon', 'komputer'].map((x) => [x, x]), (v) => { draft.gdzie = v; }),
      el('div', { class: 'row' }, btn('Zapisz pomysł', () => {
        if (!draft.tytul?.trim()) { toast('Wpisz tytuł'); return; }
        const old = ideas.find((x) => x.id === draft.id);
        if (old) Object.assign(old, draft); else ideas.push({ status: 'nowy', priorytet: 'sredni', ...draft, id: uid(), ts: Date.now() });
        draft = null; put('ideas', ideas); renderPanel(); toast('Zapisano pomysł');
      }, 'b primary'), btn('Anuluj', () => { draft = null; renderPanel(); }))) : null;
    return [
      form || section('Pomysły na rozbudowę', el('p', { class: 'hint' }, 'Zapisuj, czego brakuje. Gotowy opis wklejasz do rozmowy z Claude i od razu wiadomo, co zbudować.'), el('div', { class: 'row' }, btn('+ Nowy pomysł z szablonu', () => { draft = {}; renderPanel(); $('#panel').scrollTop = 0; }, 'b primary'), mine.length > 1 ? btn('Kopiuj wszystkie otwarte', () => copy(mine.filter((i) => i.status !== 'zrobione').map((i) => toText(i, VERSION)).join('\n\n---\n\n'), 'Skopiowano pomysły')) : null)),
      section(`Moje pomysły (${mine.length})`, mine.length ? null : el('p', { class: 'hint' }, 'Jeszcze pusto.'), ...mine.map((i) => el('details', { class: 'idea' }, el('summary', {}, el('b', {}, i.tytul), el('small', {}, `${STATUS[i.status]} · ${PRIO[i.priorytet]}`)),
        ...FIELDS.slice(1).filter(([k]) => i[k]).map(([k, t]) => el('p', {}, el('small', {}, t), el('br'), i[k])),
        select('Status', i.status, Object.entries(STATUS), (v) => { i.status = v; put('ideas', ideas); renderPanel(); }),
        el('div', { class: 'row' }, btn('Kopiuj dla Claude', () => copy(toText(i, VERSION), 'Skopiowano. Wklej w rozmowie z Claude.'), 'b small'), btn('Edytuj', () => { draft = { ...i }; renderPanel(); $('#panel').scrollTop = 0; }, 'b small'),
          btn('Zgłoś na GitHub', () => window.open(`https://github.com/${REPO}/issues/new?title=${encodeURIComponent(i.tytul)}&body=${encodeURIComponent(toText(i, VERSION))}`, '_blank', 'noopener'), 'b small'), sure('Usuń', () => { ideas.splice(ideas.indexOf(i), 1); put('ideas', ideas); renderPanel(); }))))),
      section('Gotowe propozycje', ...READY.map((r) => el('details', { class: 'idea' }, el('summary', {}, el('b', {}, r.tytul), el('small', {}, PRIO[r.priorytet])), el('p', {}, r.problem), el('p', {}, r.dzialanie),
        ideas.some((i) => i.tytul === r.tytul) ? el('p', { class: 'hint' }, '✓ Jest w moich pomysłach') : btn('Dodaj do moich', () => { ideas.push({ ...r, id: uid(), ts: Date.now(), status: 'nowy' }); put('ideas', ideas); renderPanel(); }, 'b small')))),
      el('p', { class: 'hint' }, 'Zgłoszenia na GitHubie są publiczne.'),
    ];
  },
};

// ---------- cala koperta ----------
const G0 = { width: 1, density: 1, angle: 0, scale: 1, frame: 1 };
function globalBox() {
  const g = { ...G0, ...D.global }, pcf = (v) => Math.round(v * 100) + '%', set = (k) => (v) => change((d) => { d.global = { ...G0, ...d.global, [k]: v }; });
  const moved = Object.keys(G0).some((k) => g[k] !== G0[k]);
  return section('Cała koperta',
    el('p', { class: 'hint' }, 'Zmienia naraz przód, tył, ramki, napisy i ozdoby. Ustawienia warstw niżej zostają.'),
    btn('Dopasuj automatycznie do druku', autoTune, 'b primary big'),
    toggle('Otwieraj pełne miejsca i naprawiaj cienkie linie', D.auto !== false, (v) => change((d) => { d.auto = v; })),
    D.layers.back.style === 'wlasny' ? toggle('Łącz linie boków i dołu na szwach', D.szwy !== false, (v) => change((d) => { d.szwy = v; })) : null,
    el('div', { class: 'row' }, btn('Zaznacz pustkę na podglądzie', () => setTool(true)), D.pustki?.length ? btn(`Usuń zaznaczone (${D.pustki.length})`, () => change((d) => { d.pustki = []; })) : null),
    slider('Grubość linii', g.width, 0.8, 1.6, 0.05, set('width'), pcf),
    slider('Gęstość', g.density, 0.6, 1.5, 0.05, set('density'), pcf),
    slider('Ramki', g.frame, 0.9, 1.6, 0.05, set('frame'), pcf),
    slider('Napisy i ozdoby', g.scale, 0.6, 1.6, 0.05, set('scale'), pcf),
    slider('Kąt wzoru', g.angle, -90, 90, 5, set('angle'), (v) => v + '°'),
    moved ? btn('Przywróć 100%', () => change((d) => { d.global = { ...G0 }; })) : null);
}
function fitInfo() {
  const a = art2(D);
  if (!a) return null;
  const n = naturalSize(a, bedOf(D)), q = Math.round(100 * artGeo(a, D.size, bedOf(D)).squeeze), z = SIZES.find((x) => x.k === S.size) || SIZES[0];
  return el('div', {}, el('p', { class: 'hint' + (q < 84 ? ' warn' : '') }, q < 84 ? `Przy ${D.size.W}×${D.size.H} mm klapki są miejscami ściśnięte do ${q}%, bo tyle mieści stół. Nic nie jest ucięte.` : `Proporcje rysunku są zachowane (${D.size.W}×${D.size.H} mm).`),
    el('div', { class: 'row' }, D.size.W !== n.W ? btn(`Bez zniekształceń: ${n.W}×${n.H}`, () => change((d) => scaleTo(d, n.W, n.H))) : null, D.size.W !== z.W ? btn(`Pełny rozmiar: ${z.W}×${z.H}`, () => resize(z.W, z.H)) : null));
}
async function tuned(d) { const t = await call('tune', d); d.auto = true; d.global = { ...G0, ...t.global }; if (t.dol) d.size.dol = t.dol; return t; }
const ISSUE = { thin: 'za cienkie linie', gap: 'zlewające się szpary', fat: 'pełne plamy', empty: 'duża pustka' };
async function autoTune() {
  setBusy(true); toast('Dopasowuję i sprawdzam wynik. To może potrwać kilkanaście sekund.');
  try {
    const snap = JSON.stringify(D), d = clone(D), t = await tuned(d), g = d.global;
    if (JSON.stringify(D) !== snap) { toast('Projekt zmienił się w trakcie. Uruchom dopasowanie jeszcze raz.'); setBusy(false); return; }
    change((x) => { x.auto = true; x.global = d.global; x.size = d.size; });
    const was = t.before.left.map((k) => ISSUE[k]).join(', ');
    toast(t.after.left.length ? `Zostało: ${t.after.left.map((k) => ISSUE[k]).join(', ')}. Pokaż miejsca w Kontroli i zaznacz je ręcznie.` : `Wzór przechodzi kontrolę${was ? `. Poprawione: ${was}` : ''}. Linie ${Math.round(g.width * 100)}%, gęstość ${Math.round(g.density * 100)}%.`);
  } catch (e) { toast(e.message); }
  setBusy(false);
}

// ---------- wspolne elementy opcji ----------
const link = (href, t) => el('a', { href, target: '_blank', rel: 'noopener' }, t);
// przycisk wymagajacy drugiego nacisniecia
const sure = (label, on) => btn(label, (e) => { const b = e.currentTarget; if (b.dataset.sure) on(); else { b.dataset.sure = 1; b.textContent = 'Na pewno?'; setTimeout(() => { if (b.isConnected) { delete b.dataset.sure; b.textContent = label; } }, 4000); } }, 'b small danger');
function bedPicker(bed, on) {
  const num = (k) => el('input', { type: 'number', class: 'txt num', min: 120, max: 600, value: bed[k], 'aria-label': k === 'x' ? 'Szerokość stołu' : 'Głębokość stołu', onchange: (e) => on({ ...bed, [k]: Math.min(600, Math.max(120, Math.round(+e.target.value) || 220)) }) });
  return el('div', {}, select('Drukarka', bed.k, Object.entries(BEDS).map(([k, b]) => [k, k === 'wlasny' ? b.nazwa : `${b.nazwa} (${b.x}×${b.y})`]), (k) => on(k === 'wlasny' ? { k, x: bed.x, y: bed.y } : { k, x: BEDS[k].x, y: BEDS[k].y })),
    bed.k === 'wlasny' ? el('div', { class: 'row' }, num('x'), '×', num('y'), 'mm') : null);
}
function setBed(b) {
  change((d) => {
    d.bed = { ...b };
    const { W, H, dol } = d.size;
    if (!fits(W, H, b)) { const m = maxSize(b, W / H); scaleTo(d, m.W, m.H); toast(`Koperta zmniejszona do ${m.W}×${m.H} mm, żeby zmieściła się na stole`); } else d.size.dol = artDol(d, W, H) ?? (W === 178 && H === 102 && dol === 55 ? 55 : autoDol(W, H, b));
  });
}
function resize(W, H) {
  const b = bedOf(D);
  if (!fits(W, H, b)) { const m = maxSize(b, W / H); toast(`Za duża na stół ${b.x}×${b.y}. Przy tych proporcjach największa to ${m.W}×${m.H} mm.`); renderPanel(); return; }
  if (W < H * 0.9) { toast('Szerokość nie może być mniejsza niż wysokość'); renderPanel(); return; }
  change((d) => scaleTo(d, W, H));
}
const colorSwitch = () => el('div', {}, el('div', { class: 'chips' }, [[1, '1 kolor'], [2, '2 kolory']].map(([v, t]) => el('button', { type: 'button', 'aria-pressed': String(D.colorMode === v), onclick: () => change((d) => { d.colorMode = v; if (v === 2 && d.colors.accent === d.colors.lace) d.colors.accent = STYLES[d.layers.front.style].barwy[2]; }) }, t))),
  el('p', { class: 'hint' }, D.colorMode === 2 ? 'Wymaga podajnika wielu filamentów, np. CFS. W paczce będzie też wersja 1-kolorowa.' : 'Akcenty drukują się tym samym filamentem. Kolor akcentu zostaje zapamiętany na później.'));
function costBox() {
  const k = S.koszt, g = AN?.stats.grams;
  if (!Object.values(k).some(Boolean)) return section('Koszt', el('p', { class: 'hint' }, 'Wpisz ceny w Opcjach, a zobaczysz koszt jednej koperty.'), btn('Ustaw ceny', () => goTab('opts')));
  if (!g) return section('Koszt', el('p', { class: 'hint' }, 'Liczę…'));
  const zl = (v) => v.toFixed(2).replace('.', ',') + ' zł', f = g / 1000 * k.filament, own = f + k.tiul + k.magnes + k.praca, all = own * (1 + k.narzut / 100);
  return section('Koszt jednej koperty', el('p', {}, el('b', {}, zl(all)), k.narzut ? ` (koszt własny ${zl(own)} + ${k.narzut}%)` : ''), el('p', { class: 'hint' }, `Filament ok. ${g} g: ${zl(f)}, tiul ${zl(k.tiul)}, magnes i blaszka ${zl(k.magnes)}, praca ${zl(k.praca)}. Waga z objętości modelu, bez czyszczenia dyszy.`));
}
async function copy(text, ok) {
  try { await navigator.clipboard.writeText(text); toast(ok); } catch (e) {
    const t = el('textarea', { class: 'txt', rows: 10 }, text); t.value = text; document.body.append(t); t.select();
    const done = document.execCommand('copy'); t.remove(); toast(done ? ok : 'Przeglądarka nie pozwala kopiować. Zaznacz tekst ręcznie.');
  }
}
const openGemini = () => window.open(S.gemini || DEFAULTS.gemini, '_blank', 'noopener');
const promptFor = (x = {}) => makePrompt({ size: D.size, bed: bedOf(D), occasion: { k: wizard.occasion || D.occasion, nazwa: OCCASIONS[wizard.occasion || D.occasion].nazwa }, mood: wizard.mood, vision: wizard.vision, motyw: wizard.motyw, ...S.bank, ...x });
const saveTemplate = async () => shareFile(`szablon_${D.size.W}x${D.size.H}.png`, await png(templateCanvas(D)), false);
function promptBox() {
  const out = el('textarea', { rows: 9, readonly: true, class: 'txt prompt', 'aria-label': 'Prompt do Nano Banana' });
  const fill = () => { out.value = promptFor(); };
  const opt = (label, key) => select(label, S.bank[key], ASK[key], (v) => { S.bank[key] = v; put('settings', S); fill(); });
  fill();
  return section('Prompt do Nano Banana', el('p', { class: 'hint' }, 'Powstaje z ankiety wyżej i z rozmiaru Twojej koperty.'),
    select('Wizja', wizard.vision || '', [['', 'Wg okazji i nastroju'], ...VISIONS.map((v) => [v.k, v.nazwa])], (v) => { wizard.vision = v; fill(); }),
    el('label', { class: 'sel' }, el('span', {}, 'Własny motyw'), el('input', { type: 'text', class: 'txt', value: wizard.motyw || '', placeholder: 'np. lawenda i pszczoły', oninput: (e) => { wizard.motyw = e.target.value; fill(); } })),
    opt('Gęstość', 'dens'), opt('Układ', 'sym'), opt('Brzeg klapek', 'edge'),
    el('label', { class: 'sel' }, el('span', {}, 'Unikaj'), el('input', { type: 'text', class: 'txt', value: S.bank.unikaj, placeholder: 'np. serduszka', oninput: (e) => { S.bank.unikaj = e.target.value; put('settings', S); fill(); } })),
    out,
    el('ol', { class: 'steps' },
      el('li', {}, btn('Kopiuj prompt', () => copy(out.value, 'Skopiowano prompt'), 'b primary')),
      el('li', {}, btn('Pusty szablon', saveTemplate), ' dołącz go w Gemini jako obraz'),
      el('li', {}, btn('Otwórz Gemini', openGemini), ' wklej prompt i wygeneruj'),
      el('li', {}, el('label', { class: 'b filebtn2' }, 'Wgraj wynik', el('input', { type: 'file', accept: 'image/*', multiple: true, onchange: (e) => { const fs = [...e.target.files]; e.target.value = ''; takeFiles(fs); } })), btn('Wklej obraz', pasteImage))));
}
const time = (ts) => new Date(ts).toLocaleString('pl-PL', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });

// ---------- generator ----------
const rnd = (a) => a[Math.floor(Math.random() * a.length)];
const between = (a, b, s) => +(Math.round((a + Math.random() * (b - a)) / s) * s).toFixed(2);
function mutate(base, bold, styleKey, palIdx) {
  const d = clone(base), L = d.locks;
  for (const k of ['front', 'back']) {
    if (L[k]) continue;
    const l = d.layers[k];
    l.seed = 1 + Math.floor(Math.random() * 900);
    l.density = between(0.85, 1.2, 0.05); l.width = between(0.95, 1.25, 0.05);
    l.angle = rnd([0, 0, -30, -15, 15, 30, 45]);
    if (bold) l.style = styleKey || rnd(GENERATOR_STYLES);
  }
  if (!L.frame) { d.layers.frame.width = between(1, 1.3, 0.05); if (bold) d.layers.frame.style = rnd(['auto', 'prazki', 'kropki', 'falbanka', 'zygzak', 'gladka']); }
  if (!L.rosette) { d.layers.rosette.size = between(0.9, 1.2, 0.05); if (bold) d.layers.rosette.type = rnd(['auto', 'platki', 'promienie', 'perly', 'muszla', 'slonce', 'koronka']); }
  if (!L.colors && bold) {
    const p = PALETTES[palIdx ?? Math.floor(Math.random() * PALETTES.length)];
    d.colors = { tulle: p[1], lace: p[2], accent: p[3] };
  }
  if (bold && !L.front) for (const t of d.texts) t.font = STYLES[d.layers.front.style].font;
  d.name = `${OCCASIONS[d.occasion].nazwa} – ${STYLES[d.layers.front.style].nazwa}`;
  return d;
}
function mutateThree(base) {
  const keys = GENERATOR_STYLES.slice().sort(() => Math.random() - 0.5).slice(0, 3);
  const pals = PALETTES.map((_, i) => i).sort(() => Math.random() - 0.5).slice(0, 3);
  return keys.map((k, i) => mutate(base, true, k, pals[i]));
}
function moodSet(occ, mood) {
  const m = MOODS[mood], o = OCCASIONS[occ];
  return m.style.map((s, i) => {
    const d = clone(D), st = STYLES[s], p = PALETTES[m.pal[i]];
    const old = OCCASIONS[d.occasion].napis;
    d.occasion = occ;
    for (const t of d.texts) { if (t.text === old) t.text = o.napis; t.font = st.font; }
    for (const k of ['front', 'back']) if (!d.locks[k]) Object.assign(d.layers[k], { style: s, density: m.dens, width: m.w, angle: 0, seed: i * 31 + 2 });
    if (!d.locks.frame) d.layers.frame.style = 'auto';
    if (!d.locks.rosette) d.layers.rosette.type = 'auto';
    if (!d.locks.colors) d.colors = { tulle: p[1], lace: p[2], accent: p[3] };
    d.name = `${o.nazwa} ${m.nazwa.toLowerCase()} – ${st.nazwa}`;
    return d;
  });
}
function breed(a, b, t, i) {
  const d = clone(a);
  const gene = () => (Math.random() < t ? b : a);
  const mix = (x, y) => +(x + (y - x) * Math.min(1, Math.max(0, t + (Math.random() - 0.5) * 0.4))).toFixed(2);
  for (const k of ['front', 'back']) {
    const g = i === 0 && k === 'front' ? a : i === 0 ? b : i === 1 && k === 'front' ? b : i === 1 ? a : gene();
    d.layers[k] = { ...clone(g.layers[k]), density: mix(a.layers[k].density, b.layers[k].density), width: mix(a.layers[k].width, b.layers[k].width), angle: Math.round(mix(a.layers[k].angle, b.layers[k].angle) / 5) * 5, seed: 1 + Math.floor(Math.random() * 900) };
  }
  d.layers.frame = clone(gene().layers.frame);
  d.layers.rosette = clone(gene().layers.rosette);
  d.colors = clone(gene().colors);
  for (const k of ['front', 'back', 'frame', 'rosette']) if (D.locks[k]) d.layers[k] = clone(D.layers[k]);
  if (D.locks.colors) d.colors = clone(D.colors);
  d.locks = clone(D.locks);
  if (D.locks.texts) d.texts = clone(D.texts);
  if (D.locks.ornaments) { d.ornaments = clone(D.ornaments); d.motif = clone(D.motif); d.occasion = D.occasion; }
  d.name = `Potomek ${i + 1}: ${STYLES[d.layers.front.style].nazwa} × ${STYLES[d.layers.back.style].nazwa}`;
  return d;
}
async function proposals(host, designs) {
  host.replaceChildren(...designs.map(() => el('div', { class: 'card loading' }, 'Rysuję…')));
  for (let i = 0; i < designs.length; i++) {
    const d = designs[i], card = host.children[i];
    try {
      const out = await call('build', d);
      if (!card.isConnected) return;
      const cv = pair(out.draw, C(d), 640);
      card.className = 'card';
      card.replaceChildren(el('b', {}, d.name), cv, el('div', { class: 'row' },
        btn('Wybierz', () => { setDesign(d, { panel: false }); toast('Wczytano propozycję (możesz ją cofnąć)'); }, 'b primary'),
        btn('Ulubione', () => addFavorite(d, cv))));
    } catch (e) { card.textContent = e.message; }
  }
}
const thumb = (cv) => { const c = document.createElement('canvas'); c.width = 240; c.height = Math.round(cv.height * 240 / cv.width); c.getContext('2d').drawImage(cv, 0, 0, c.width, c.height); return c.toDataURL('image/jpeg', 0.8); };
function addFavorite(d, cv) {
  const f = { id: uid(), ts: Date.now(), name: d.name, design: clone(d), thumb: thumb(cv || pair(DR, C(d), 480)) };
  favorites.unshift(f); put('fav:' + f.id, f);
  toast('Dodano do ulubionych');
}
async function snapshot(manual) {
  if (!DR || building) { if (!manual) return; }
  const s = JSON.stringify(D);
  if (s === lastSnap) { if (manual) toast('Ta wersja jest już zapisana'); return; }
  if (!DR) return;
  lastSnap = s;
  const e = { id: uid(), ts: Date.now(), name: D.name, manual, design: clone(D), thumb: thumb(pair(DR, C(D), 480)) };
  history.unshift(e); put('his:' + e.id, e);
  while (history.length > S.historia) { const i = history.map((h) => h.manual).lastIndexOf(false); dropFrom(history, history[i < 0 ? history.length - 1 : i], 'his:'); }
  if (manual) { toast('Zapisano wersję'); renderPanel(); }
}
function addToLibrary(entry) {
  const e = { id: uid(), ts: Date.now(), status: 'ok', thumb: thumb(pair(DR, C(entry.design), 480)), ...entry };
  library.unshift(e); saveLib(e); renderPanel();
  return e;
}
// przod trzyma tylko srodek, tyl tylko klapki: projekt jest dwa razy mniejszy
function splitArt(a, k) {
  const keep = (o) => o && Object.fromEntries(Object.entries(o).map(([n, v]) => [n, (n === 'srodek') === (k === 'front') ? v : []]));
  return { ...a, panels: keep(a.panels), acc: keep(a.acc) };
}
// wynik importu -> projekt z nowym wzorem
function designFrom(r, base) {
  if (base) { const d = clone(base); d.name = r.name; for (const k of ['front', 'back']) if (d.layers[k].style === 'wlasny') Object.assign(d.layers[k], { art: splitArt(r.art, k) }); return sizeForArt(d); }
  const d = fresh(D.occasion, 'wlasny');
  d.texts = [];
  d.reinforce = { corners: false, hinge: false, rosette: false };
  for (const k of ['front', 'back']) Object.assign(d.layers[k], { fill: false, hero: false, art: splitArt(r.art, k) });
  Object.assign(d.locks, { front: true, back: true, colors: true });
  const L = (h) => { const n = parseInt(h.slice(1), 16); return (0.299 * (n >> 16) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255)) / 255; };
  const { lace, tulle, accent } = r.colors;
  if (lace && tulle && L(lace) < 0.2 && L(tulle) > 0.88) {
    // czarno-biala grafika z generatora: dobierz palete, zeby biblioteka zyla
    let h = 0; for (const c of r.name) h = (h * 31 + c.charCodeAt(0)) >>> 0;
    const v = VISIONS.find((x) => r.name.toLowerCase().replace(/ł/g, 'l').normalize('NFD').replace(/[̀-ͯ]/g, '').includes(x.k.slice(0, 6))), p = PALETTES[v ? v.pal : h % PALETTES.length];
    d.colors = { tulle: p[1], lace: p[2], accent: p[3] };
  } else d.colors = { tulle: tulle || d.colors.tulle, lace: lace || d.colors.lace, accent: accent || lace || d.colors.accent };
  if (accent) d.colorMode = 2;
  d.name = r.name;
  return sizeForArt(d);
}
const idle = () => new Promise((res) => { const w = () => (building ? setTimeout(w, 120) : res()); setTimeout(w, 60); });
// okno dopasowania; old = poprawiany wpis biblioteki
async function importImage(start, old) {
  const r = await openImport(start, el);
  if (!r) return;
  const d = designFrom(r, old?.design);
  if (S.dopasuj) { setBusy(true); toast('Dopasowuję do druku…'); try { await tuned(d); } catch (e) { /* zostaje 100% */ } setBusy(false); }
  const id = old?.id || uid();
  d.lib = id;
  setDesign(d);
  await idle();
  const e = { id, name: r.name, design: clone(D), src: r.src, handles: r.handles, opts: r.opts, status: 'ok', why: '', dirty: true };
  if (old) { Object.assign(old, e, { thumb: thumb(pair(DR, C(D), 480)) }); saveLib(old); renderPanel(); } else addToLibrary(e);
  toast('Zapisane w bibliotece. Możesz edytować.');
}
function openEntry(f) {
  if (f.status === 'check') { importImage({ src: f.src, handles: clone(f.handles), opts: clone(f.opts), name: f.name }, f); return; }
  setDesign({ ...f.design, lib: f.id }); toast('Otwarto: ' + f.name);
}
const cleanName = (n) => n.replace(/\.\w+$/, '').replace(/^KS[_-]/i, '').replace(/[_-]?\d{8}$/, '').replace(/[_]+/g, ' ').trim().slice(0, 50) || 'Wzór';
// wzory z wersji 1.0.0 mialy krzywe krawedzie i odsuniete klapki: licz je od nowa z zapisanego zdjecia
async function upgradeOld() {
  const isOld = (d) => ['front', 'back'].some((k) => d.layers[k].style === 'wlasny' && d.layers[k].art && d.layers[k].art.v !== 2);
  const list = library.filter((f) => f.src && isOld(f.design));
  if (!list.length) return;
  let n = 0;
  for (const f of list) {
    toast(`Poprawiam zapisane wzory: ${n + 1} z ${list.length}…`);
    try {
      const r = await autoImport({ src: f.src, name: f.name, raw: true });
      if (!r) continue;
      const open = isOld(D) && (D.lib === f.id || D.name === f.name || D.name === f.design.name);
      const fix = async (d) => { for (const k of ['front', 'back']) if (d.layers[k].style === 'wlasny') d.layers[k].art = splitArt(r.art, k); sizeForArt(d); if (S.dopasuj) await tuned(d); return d; };
      const d = await fix(clone(f.design)), out = await call('build', d);
      Object.assign(f, { design: d, src: r.src, handles: r.handles, opts: r.opts, status: r.sure ? 'ok' : 'check', why: r.why, thumb: thumb(pair(out.draw, C(d), 480)) });
      saveLib(f); n++;
      if (open) setDesign({ ...(await fix(clone(D))), lib: f.id });
    } catch (e) { /* zostaje stara wersja */ }
  }
  renderPanel(); toast(`Poprawiono wzory ze zdjęć: ${n}`);
}
// plik (bajty) -> wpis biblioteki; projekt w PNG albo grafika do wektoryzacji
async function entryFrom(u8, name, mime) {
  const meta = extract(u8);
  if (meta && valid(meta.design)) {
    const d = normalize(meta.design), out = await call('build', d);
    return { name: meta.name || d.name, design: d, pid: meta.pid, ts: meta.ts || Date.now(), thumb: thumb(pair(out.draw, C(d), 480)), status: 'ok', project: true };
  }
  const url = URL.createObjectURL(new Blob([u8], { type: mime || 'image/png' }));
  try {
    const r = await autoImport({ src: url, name });
    if (!r) throw new Error('nie widać wzoru');
    const d = designFrom(r);
    if (S.dopasuj) await tuned(d);
    const out = await call('build', d);
    return { name, design: d, src: r.src, handles: r.handles, opts: r.opts, ts: Date.now(), thumb: thumb(pair(out.draw, C(d), 480)), status: r.sure ? 'ok' : 'check', why: r.why };
  } finally { URL.revokeObjectURL(url); }
}
// dodaje wpis; ten sam projekt z drugiego urzadzenia zastepuje starszy, a zmieniony tu i tam zostaje w dwoch wersjach
function merge(e) {
  const old = e.pid && library.find((x) => x.pid === e.pid);
  if (old) {
    if (old.ts >= e.ts) return 'stary';
    if (!old.dirty) { Object.assign(old, e); saveLib(old); return 'zmiana'; }
    e.name += ' (z drugiego urządzenia)'; e.design.name = e.name; e.pid = uid();
  }
  const n = { id: uid(), ...e };
  library.unshift(n); saveLib(n);
  return n;
}
async function takeFiles(files) {
  if (!files.length) return;
  let ok = 0, chk = 0, bad = 0, last = null;
  setBusy(true);
  for (const [i, f] of files.entries()) {
    toast(`Wczytuję ${i + 1} z ${files.length}…`);
    try {
      const e = await entryFrom(new Uint8Array(await f.arrayBuffer()), cleanName(f.name || 'Wzór'), f.type);
      if (files.length === 1 && !e.project && (e.status === 'check' || !S.pewne)) { setBusy(false); await importImage({ src: e.src, handles: e.handles, opts: e.opts, name: e.name }); return; }
      const n = merge(e);
      if (typeof n === 'object') last = n;
      e.status === 'check' ? chk++ : ok++;
    } catch (err) { bad++; }
  }
  setBusy(false);
  if (files.length === 1 && last) setDesign({ ...last.design, lib: last.id });
  goTab('lib');
  toast(files.length === 1 ? (ok ? 'Dodano do biblioteki. Możesz edytować.' : 'Nie udało się wczytać obrazka (użyj PNG lub JPG)') : `Dodano: ${ok}${chk ? `, do zatwierdzenia: ${chk}` : ''}${bad ? `, nieudane: ${bad}` : ''}`);
}
async function pasteImage() {
  try {
    for (const it of await navigator.clipboard.read()) { const t = it.types.find((x) => x.startsWith('image/')); if (t) { await takeFiles([new File([await it.getType(t)], 'Wklejony wzór.png', { type: t })]); return; } }
    toast('W schowku nie ma obrazu');
  } catch (e) { toast('Przeglądarka nie dała dostępu do schowka. Użyj „Wybierz grafiki”.'); }
}
// udostepnia przez systemowe menu (telefon) albo zapisuje plik
async function shareFile(name, data, asProject = true) {
  const f = new File([data], name, { type: 'image/png' });
  if (/Android|iPhone|iPad/i.test(navigator.userAgent) && !window.claude && navigator.canShare?.({ files: [f] })) {
    try { await navigator.share({ files: [f] }); return true; } catch (e) { if (e.name === 'AbortError') return false; }
  }
  await save(name, data);
  if (asProject) toast('Zapisano. Wrzuć ten plik do folderu na Dysku.');
  return true;
}
async function sendProject(f) {
  setBusy(true);
  try {
    const d = f ? f.design : D, out = await call('build', d), ts = Date.now(), pid = f?.pid || uid();
    const data = embed(await png(pair(out.draw, C(d), 1000)), { v: 1, program: VERSION, pid, ts, name: f ? f.name : d.name, design: d });
    if (await shareFile(`projekt_${fname(d)}.png`, data) && f) { Object.assign(f, { pid, ts, dirty: false }); saveLib(f); }
  } catch (e) { toast(e.message); } finally { setBusy(false); }
}

// ---------- folder na Dysku Google ----------
let job = null, lastJob = '', draft = null, ideas = [];
const libView = { q: '', col: '', n: 24 };
const say = (t) => { if (job) job.text = t; lastJob = t; const e = $('#jobinfo'); if (e) e.textContent = t; };
async function testDrive() {
  toast('Sprawdzam…');
  try { const l = await listFolder(S.folder, S.klucz); toast(`Połączono. Grafik i projektów w folderze: ${l.length}`); } catch (e) { toast(e.message); }
}
async function refreshDrive(quiet) {
  if (job) return;
  job = { stop: false }; if (tab === 'lib') renderPanel();
  let ok = 0, chk = 0, bad = 0, upd = 0;
  try {
    say('Sprawdzam folder…');
    const known = (await get('known')) || {}, list = (await listFolder(S.folder, S.klucz)).filter((f) => known[f.id] !== hashOf(f));
    for (const [i, f] of list.entries()) {
      if (job.stop) break;
      say(`Pobieram ${i + 1} z ${list.length}: ${f.name}`);
      try {
        const e = await entryFrom(await download(f, S.klucz), cleanName(f.name), f.mimeType);
        if (!e.project) { e.folder = f.folder; e.driveId = f.id; const o = library.find((x) => x.driveId === f.id); if (o && !o.dirty) { dropFrom(library, o, 'lib:'); upd++; } else if (o) e.name += ' (nowa wersja)'; } else if (f.folder) e.folder = f.folder;
        const r = merge(e);
        if (r === 'zmiana') upd++; else if (r !== 'stary') e.status === 'check' ? chk++ : ok++;
        known[f.id] = hashOf(f); await put('known', known);
        if (tab === 'lib' && i % 4 === 3) renderPanel();
      } catch (e) { bad++; if (/odmawia|internetu|połączyć/.test(e.message)) throw e; }
    }
    say(list.length ? `Gotowe. Nowe: ${ok}${chk ? `, do zatwierdzenia: ${chk}` : ''}${upd ? `, zaktualizowane: ${upd}` : ''}${bad ? `, nieudane: ${bad}` : ''}.` : `Wszystko aktualne (${new Date().toLocaleTimeString('pl-PL', { hour: '2-digit', minute: '2-digit' })}).`);
    if (!quiet || list.length) toast(lastJob);
  } catch (e) { say(e.message); if (!quiet) toast(e.message); } finally { job = null; if (tab === 'lib') renderPanel(); }
}

// ---------- kopia zapasowa ----------
const u8b64 = (u8) => { let t = ''; for (let i = 0; i < u8.length; i += 32768) t += String.fromCharCode(...u8.subarray(i, i + 32768)); return btoa(t); };
function mergeS(o) { const x = JSON.parse(JSON.stringify(DEFAULTS)); for (const k of Object.keys(x)) if (o && o[k] !== undefined && typeof o[k] === typeof x[k]) x[k] = x[k] && typeof x[k] === 'object' && !Array.isArray(x[k]) ? { ...x[k], ...o[k] } : o[k]; if (!BEDS[x.bed.k]) x.bed = { ...DEFAULT_BED }; return x; }
async function backup() {
  setBusy(true);
  try {
    const fonts = Object.fromEntries(Object.entries(userFonts).map(([k, v]) => [k, u8b64(new Uint8Array(v))]));
    const all = { program: VERSION, data: new Date().toISOString(), S, current: D, library, favorites, history, ideas, known: (await get('known')) || {}, fonts };
    await save(`koperta_studio_kopia_${new Date().toISOString().slice(0, 10)}.zip`, zipSync({ 'kopia.json': strToU8(JSON.stringify(all)) }, { level: 6 }));
  } catch (e) { toast(e.message); } finally { setBusy(false); }
}
async function restore(file) {
  try {
    const z = unzipSync(new Uint8Array(await file.arrayBuffer())), a = JSON.parse(strFromU8(z['kopia.json']));
    let n = 0;
    for (const [src, list, pre] of [[a.library, library, 'lib:'], [a.favorites, favorites, 'fav:'], [a.history, history, 'his:']]) for (const e of src || []) {
      if (!valid(e.design) || list.some((x) => String(x.id) === String(e.id))) continue;
      normalize(e.design); list.push(e); put(pre + e.id, e); n++;
    }
    for (const l of [library, favorites, history]) l.sort((x, y) => y.ts - x.ts);
    for (const i of a.ideas || []) if (!ideas.some((x) => x.id === i.id)) ideas.push(i);
    put('ideas', ideas); put('known', { ...((await get('known')) || {}), ...a.known });
    for (const [k, v] of Object.entries(a.fonts || {})) userFonts[k] = b64(v);
    put('fonts', userFonts);
    setS((o) => Object.assign(o, mergeS(a.S)));
    if (Object.keys(a.fonts || {}).length) { worker?.terminate(); waiting.clear(); building = false; startWorker(); rebuild(); }
    toast(`Wczytano kopię: ${n} projektów`);
  } catch (e) { toast('To nie jest kopia Koperta Studio'); }
}

// ---------- instalacja i aktualizacje ----------
let installEvent = null, reg = null, swapping = false;
window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); installEvent = e; if (tab === 'start') renderPanel(); });
window.addEventListener('appinstalled', () => { installEvent = null; if (tab === 'start') renderPanel(); });
const standalone = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone;
function installBox() {
  if (window.claude || standalone() || !document.querySelector('link[rel=manifest]')) return null;
  if (installEvent) return section('Zainstaluj program', el('p', { class: 'hint' }, 'Dostaniesz ikonę i własne okno. Działa bez internetu i sam się aktualizuje.'), btn('Zainstaluj', async () => { installEvent.prompt(); await installEvent.userChoice; installEvent = null; renderPanel(); }, 'b primary'));
  return el('details', { class: 'hint inst' }, el('summary', {}, 'Jak zainstalować na tym urządzeniu'), el('p', {}, 'Android i Windows (Chrome, Edge): menu ⋮ → Zainstaluj aplikację. iPhone (Safari): Udostępnij → Do ekranu początkowego.'));
}
const swap = () => { if (reg?.waiting) { swapping = true; reg.waiting.postMessage('skip'); } };
function offer() {
  if (!reg?.waiting) return;
  if (S.aktualizuj && (performance.now() < 10000 || document.hidden)) { swap(); return; }
  if ($('#update')) return;
  document.body.append(el('div', { id: 'update', role: 'status' }, 'Jest nowa wersja programu.', btn('Odśwież', swap, 'b primary'), btn('Później', () => $('#update').remove())));
}
async function checkUpdate() {
  if (!reg) { toast(window.claude ? 'Ta wersja w Claude aktualizuje się po ponownym otwarciu' : 'Aktualizacje działają w wersji ze strony programu'); return; }
  try { await reg.update(); } catch (e) { toast('Brak internetu'); return; }
  setTimeout(() => { if (reg.waiting || reg.installing) { toast('Pobieram nową wersję…'); } else toast(`Masz najnowszą wersję (${VERSION})`); }, 800);
}
async function startPwa() {
  if (!('serviceWorker' in navigator) || !location.protocol.startsWith('http') || window.claude || !document.querySelector('link[rel=manifest]')) return;
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (swapping) location.reload(); });
  try { reg = await navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' }); } catch (e) { return; }
  offer();
  reg.addEventListener('updatefound', () => { const w = reg.installing; w?.addEventListener('statechange', () => { if (w.state === 'installed' && navigator.serviceWorker.controller) offer(); }); });
  document.addEventListener('visibilitychange', () => { if (document.hidden) offer(); else reg.update().catch(() => {}); });
  navigator.storage?.persist?.();
}
// pliki przekazane przez „Udostepnij” w telefonie (zapisal je sw.js)
async function takeShared() {
  if (!/[?&]udostepnione/.test(location.search) || !('caches' in window)) return;
  window.history.replaceState(null, '', location.pathname);
  const c = await caches.open('ks-udostepnione'), files = [];
  for (const k of await c.keys()) { const r = await c.match(k); files.push(new File([await r.blob()], decodeURIComponent(r.headers.get('x-nazwa') || 'Wzór'), { type: r.headers.get('content-type') })); await c.delete(k); }
  await takeFiles(files);
}

function gallery(list, kind) {
  if (!list.length) return el('p', { class: 'hint' }, kind === 'fav' ? 'Serduszko u góry dodaje projekt do ulubionych.' : 'Wersje zapisują się same co kilka sekund po zmianie.');
  return el('div', { class: 'gal' }, list.map((f) => el('div', { class: 'g' },
    el('button', { type: 'button', class: 'gb', onclick: () => { setDesign(f.design); toast('Przywrócono'); } }, el('img', { src: f.thumb, alt: '' }), el('span', {}, `${f.manual ? '★ ' : ''}${f.name}`), el('small', {}, time(f.ts))),
    el('button', { type: 'button', class: 'x', 'aria-label': 'Usuń', onclick: () => { dropFrom(list, f, kind === 'fav' ? 'fav:' : 'his:'); renderPanel(); } }, '×'))));
}

// ---------- eksport ----------
const plain = (t) => t.toLowerCase().replace(/ł/g, 'l').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '').slice(0, 48);
const fname = (d = D) => `${plain(S.przedrostek) || 'koperta'}_${plain(d.name) || 'projekt'}_${d.size.W}x${d.size.H}`;
const png = (cv) => new Promise((res) => cv.toBlob(async (b) => res(new Uint8Array(await b.arrayBuffer())), 'image/png'));
const fetchData = async (url) => b64(url.split(',')[1]);
let dl;
async function save(filename, data) {
  const blob = new Blob([data], { type: 'application/octet-stream' });
  try {
    if (window.claude?.use) {
      dl = dl || (await window.claude.use('downloads'));
      if (!dl) { toast('Pobieranie jest niedostępne w tym widoku'); return; }
      await dl.save({ filename, data: blob });
    } else {
      const a = el('a', { href: URL.createObjectURL(blob), download: filename });
      document.body.append(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(a.href), 30000);
    }
    toast('Zapisano ' + filename);
  } catch (e) {
    if (e && e.code === 'declined') return;
    toast('Nie udało się zapisać pliku: ' + (e.code || e.message));
  }
}
async function buildFiles(design, what, name) {
  const out = await call('export', design, { what: what.filter((k) => ['3mf', 'stl', 'svg'].includes(k)), name, analyze: true });
  const files = { ...out.files };
  for (const k of Object.keys(files)) if (typeof files[k] === 'string') files[k] = strToU8(files[k]);
  if (what.includes('png')) {
    files[`${name}_przod_tyl.png`] = await png(pair(out.draw, C(design), 1600));
    files[`${name}_1kolor.png`] = await png(pair(out.draw, { tulle: '#f0eeeb', lace: '#1c1c1e', accent: '#1c1c1e' }, 1600));
    files[`${name}_stol.png`] = await png(toCanvas(out.draw, 'bed', C(design), 1400));
    files[`${name}_mockup.png`] = await png(mockup(out.draw, C(design)));
  }
  if (what.includes('json')) files[`${name}.json`] = strToU8(JSON.stringify(design, null, 1));
  return { files, analysis: out.analysis };
}
async function doExport(what, zip) {
  setBusy(true); toast('Przygotowuję pliki…');
  try {
    const name = fname(), { files, analysis } = await buildFiles(D, what, name);
    const errs = analysis.checks.filter((c) => !c.ok && c.level === 'err');
    if (errs.length) { toast('Eksport wstrzymany: ' + errs.map((e) => e.name).join(', ')); return; }
    const keys = Object.keys(files);
    if (!zip && keys.length === 1) await save(keys[0], files[keys[0]]);
    else {
      if (zip) {
        files['raport.json'] = strToU8(JSON.stringify({ projekt: D.name, kontrola: analysis.checks, dane: analysis.stats, uwaga: 'Nie zastępuje cięcia w slicerze i próbnego wydruku.' }, null, 1));
        if (S.instrukcja) files['INSTRUKCJA_DRUKU.md'] = strToU8(DRUK_MD);
      }
      await save(`${name}${zip ? '' : '_' + what.join('_')}.zip`, zipSync(files, { level: 6 }));
    }
  } catch (e) { toast(e.message); } finally { setBusy(false); }
}
async function guests(text, idx) {
  const list = text.split('\n').map((s) => s.trim()).filter(Boolean).slice(0, 40);
  if (!list.length) { toast('Wpisz listę gości'); return; }
  if (!D.texts[idx]) { toast('Dodaj najpierw napis, który ma się zmieniać'); return; }
  setBusy(true);
  try {
    const all = {};
    for (let i = 0; i < list.length; i++) {
      toast(`Seria: ${i + 1} z ${list.length}`);
      const d = clone(D);
      d.texts[idx].text = list[i];
      const name = `${String(i + 1).padStart(2, '0')}_${list[i].replace(/[^\p{L}\p{N}]+/gu, '_').slice(0, 30)}`;
      const { files, analysis } = await buildFiles(d, ['3mf'], name);
      if (analysis.checks.some((c) => !c.ok && c.level === 'err')) throw new Error(`Błąd geometrii dla: ${list[i]}`);
      const out = await call('build', d);
      files[`${name}.png`] = await png(pair(out.draw, C(d), 1000, list[i]));
      Object.assign(all, files);
    }
    all['INSTRUKCJA_DRUKU.md'] = strToU8(DRUK_MD);
    await save(fname() + '_seria.zip', zipSync(all, { level: 6 }));
  } catch (e) { toast(e.message); } finally { setBusy(false); }
}

// ---------- G-code ----------
async function runGcode(file, res, viewer) {
  res.replaceChildren(el('p', {}, 'Czytam plik…')); viewer.replaceChildren();
  try {
    let text;
    if (/\.3mf$/i.test(file.name)) {
      const z = unzipSync(new Uint8Array(await file.arrayBuffer()), { filter: (f) => /\.gcode$/i.test(f.name) });
      const k = Object.keys(z)[0];
      if (!k) throw new Error('W tym 3MF nie ma pociętego G-code. Wyeksportuj „plik pocięty” ze slicera.');
      text = strFromU8(z[k]);
    } else text = await file.text();
    const g = parseGcode(text);
    const checks = checkGcode(g, AN?.stats.bbox, bedOf(D));
    const bad = checks.filter((c) => !c.ok);
    res.replaceChildren(
      el('p', { class: 'verdict ' + (bad.some((c) => c.level === 'err') ? 'err' : bad.length ? 'warn' : 'ok') }, bad.some((c) => c.level === 'err') ? 'Nie drukuj: popraw pozycje ✖' : bad.length ? 'Sprawdź uwagi przed drukiem' : 'Te kontrole przeszły'),
      el('ul', { class: 'checks' }, checks.map((c) => el('li', { class: c.ok ? 'ok' : c.level }, el('b', {}, (c.ok ? '✓ ' : c.level === 'err' ? '✖ ' : '⚠ ') + c.name), el('span', {}, c.info)))),
      el('p', { class: 'hint' }, `${g.time ? 'Czas wg slicera: ' + g.time + ' · ' : ''}ok. ${g.grams.toFixed(1)} g`));
    if (!g.layers.length) return;
    const B = bedOf(D), K = 660 / Math.max(B.x, B.y), cw = Math.round(B.x * K), ch = Math.round(B.y * K), cv = el('canvas', { width: cw, height: ch, class: 'gc' });
    const draw = (n) => {
      const x = cv.getContext('2d');
      x.fillStyle = '#16161a'; x.fillRect(0, 0, cw, ch);
      x.strokeStyle = '#2d2d35'; for (let i = 0; i <= Math.max(B.x, B.y); i += 20) { x.beginPath(); x.moveTo(i * K, 0); x.lineTo(i * K, ch); x.moveTo(0, i * K); x.lineTo(cw, i * K); x.stroke(); }
      for (let l = 0; l <= n; l++) {
        const q = g.layers[l].seg;
        x.strokeStyle = l === n ? '#ffd27a' : 'rgba(150,150,170,.28)'; x.lineWidth = 1.3; x.beginPath();
        for (let i = 0; i < q.length; i += 4) { x.moveTo(q[i] * K, ch - q[i + 1] * K); x.lineTo(q[i + 2] * K, ch - q[i + 3] * K); }
        x.stroke();
      }
    };
    viewer.replaceChildren(slider('Warstwa', 1, 1, g.layers.length, 1, (v) => draw(v - 1), (v) => `${v} / ${g.layers.length} (${g.layers[v - 1].z} mm)`), cv);
    $('input', viewer).addEventListener('input', (e) => draw(e.target.value - 1));
    draw(0);
  } catch (e) { res.replaceChildren(el('p', { class: 'verdict err' }, e.message)); }
}

// ---------- start ----------
async function boot() {
  const [cur, fav, his, lib, fonts, set, ide] = await Promise.all([get('current'), loadAll('fav:'), loadAll('his:'), loadAll('lib:'), get('fonts'), get('settings'), get('ideas')]);
  S = mergeS(set || {}); ideas = ide || [];
  favorites = fav; history = his; library = lib;
  // przeniesienie danych ze starszej wersji programu
  for (const [k, list, pre] of [['library', library, 'lib:'], ['favorites', favorites, 'fav:'], ['history', history, 'his:']]) {
    const old = await get(k);
    if (Array.isArray(old) && old.length) { for (const e of old) if (valid(e.design)) { normalize(e.design); list.push(e); await put(pre + e.id, e); } list.sort((a, b) => b.ts - a.ts); }
    if (old) await del(k);
  }
  D = valid(cur) ? normalize(cur) : fresh(S.okazja);
  tab = shown().some(([k]) => k === S.start) ? S.start : 'start';
  applyLook();
  Object.assign(userFonts, fonts || {});
  startWorker();
  $('#undo').addEventListener('click', () => step(undo, redo));
  $('#redo').addEventListener('click', () => step(redo, undo));
  $('#fav').addEventListener('click', () => DR && addFavorite(D));
  $('#name').addEventListener('change', (e) => change((d) => { d.name = e.target.value || 'Bez nazwy'; }));
  $('#chip').addEventListener('click', () => goTab('check'));
  $('#go').addEventListener('click', () => goTab('export'));
  $('#mark').addEventListener('click', () => setTool(!tool));
  $('#zin').addEventListener('click', () => setZoom(zoom * 1.5)); $('#zout').addEventListener('click', () => setZoom(zoom / 1.5)); $('#zoomv').addEventListener('click', () => setZoom(1));
  bindZoom(); bindGrip(); setStage(stageH());
  $$('#views button').forEach((b) => b.addEventListener('click', () => setView(b.dataset.v)));
  $('#fold').addEventListener('click', () => { const v = view3d.folded ? 0 : 1; if (!v) view3d.card(0); view3d.fold(v); $('#foldr').value = v * 100; $('#fold').textContent = v ? 'Otwórz' : 'Złóż'; });
  $('#foldr').addEventListener('input', (e) => view3d.fold(e.target.value / 100, true));
  $('#card').addEventListener('click', () => { view3d.fold(0); $('#foldr').value = 0; $('#fold').textContent = 'Złóż'; view3d.card(view3d.cardOut ? 0 : 1); });
  $$('[data-look]').forEach((b) => b.addEventListener('click', () => view3d.look(b.dataset.look)));
  document.addEventListener('keydown', (e) => {
    if (/INPUT|TEXTAREA|SELECT/.test(e.target.tagName)) return;
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') { e.preventDefault(); e.shiftKey ? step(redo, undo) : step(undo, redo); }
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') { e.preventDefault(); step(redo, undo); }
  });
  let rt;
  window.addEventListener('resize', () => { clearTimeout(rt); rt = setTimeout(paint, 150); });
  renderTabs(); renderTop(); renderPanel(); setView(S.widok !== 'auto' ? S.widok : window.innerWidth >= 900 ? 'pair' : 'front'); rebuild();
  document.addEventListener('paste', (e) => { const f = [...(e.clipboardData?.files || [])].filter((x) => x.type.startsWith('image/')); if (f.length) { e.preventDefault(); takeFiles(f); } });
  matchMedia('(prefers-color-scheme: light)').addEventListener?.('change', applyLook);
  startPwa();
  await idle();
  await upgradeOld();
  await takeShared();
  if (S.autoOdswiez && S.folder && S.klucz && navigator.onLine && !window.claude) refreshDrive(true);
}
boot();
