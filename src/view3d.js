// Interaktywny podglad skladania 3D (three.js). Uklad wydruku: XY, +z = wnetrze koperty.
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';

const area = (p) => { let s = 0; for (let i = 0; i < p.length; i++) { const a = p[i], b = p[(i + 1) % p.length]; s += a[0] * b[1] - b[0] * a[1]; } return s / 2; };
const inside = (p, c) => { let r = false; for (let i = 0, n = c.length; i < n; i++) { const a = c[i], b = c[(i + 1) % n]; if ((a[1] > p[1]) !== (b[1] > p[1]) && p[0] < a[0] + (p[1] - a[1]) / (b[1] - a[1]) * (b[0] - a[0])) r = !r; } return r; };

function shapes(polys) {
  const outers = [], holes = [];
  for (const c of polys) (area(c) > 0 ? outers : holes).push(c);
  const list = outers.map((c) => ({ c, a: area(c), s: new THREE.Shape(c.map((p) => new THREE.Vector2(p[0], p[1]))) }));
  list.sort((x, y) => x.a - y.a);
  for (const h of holes) {
    const o = list.find((l) => inside(h[0], l.c));
    if (o) o.s.holes.push(new THREE.Path(h.map((p) => new THREE.Vector2(p[0], p[1]))));
  }
  return list.map((l) => l.s);
}

function netTexture(color) {
  const c = document.createElement('canvas');
  c.width = 64; c.height = 111;
  const x = c.getContext('2d');
  x.fillStyle = color; x.globalAlpha = 0.2; x.fillRect(0, 0, 64, 111);
  x.globalAlpha = 0.75; x.strokeStyle = color; x.lineWidth = 2.4;
  const hex = (cx, cy) => { x.beginPath(); for (let i = 0; i < 7; i++) { const a = Math.PI / 3 * i + Math.PI / 2; x.lineTo(cx + 37 * Math.cos(a), cy + 37 * Math.sin(a)); } x.stroke(); };
  for (const [u, v] of [[0, 0], [64, 0], [32, 55.5], [0, 111], [64, 111]]) hex(u, v);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(1 / 7, 1 / 12);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export function createView3D(host) {
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
  renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
  host.appendChild(renderer.domElement);
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(35, 1, 1, 3000);
  camera.position.set(0, -260, 330);
  const controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true; controls.minDistance = 90; controls.maxDistance = 900;
  scene.add(new THREE.HemisphereLight(0xffffff, 0x554a40, 1.5));
  const key = new THREE.DirectionalLight(0xfff2dd, 1.8); key.position.set(120, -80, 260); scene.add(key);
  const back = new THREE.DirectionalLight(0xdde6ff, 1.4); back.position.set(-150, 90, -220); scene.add(back);
  let root = new THREE.Group(); scene.add(root);
  let flaps = {}, card = null, t = 0, target = 0, cardT = 0, cardTarget = 0, data = null, alive = true, visible = true;

  const disposeAll = (o) => o.traverse((m) => { if (m.geometry) m.geometry.dispose(); if (m.material) { if (m.material.map) m.material.map.dispose(); m.material.dispose(); } });

  function update(dr, colors, names) {
    disposeAll(root); scene.remove(root); root = new THREE.Group(); scene.add(root); flaps = {};
    data = dr;
    root.scale.setScalar(Math.min(178 / dr.W, 125 / dr.H)); // kazda koperta wypelnia kadr tak samo
    const { W, H, G } = dr;
    const filament = (c) => new THREE.MeshPhysicalMaterial({ color: c, roughness: 0.38, metalness: 0.12, clearcoat: 0.5, clearcoatRoughness: 0.35, sheen: 0.4 });
    const mLace = filament(colors.lace), mAcc = filament(colors.accent);
    const mTulle = new THREE.MeshStandardMaterial({ map: netTexture(colors.tulle), transparent: true, side: THREE.DoubleSide, roughness: 0.9, depthWrite: false });
    const hinges = { srodek: null, gora: [0, H / 2 + G / 2, 'x', 1, 3], dol: [0, -H / 2 - G / 2, 'x', -1, 2], lewa: [-W / 2 - G / 2, 0, 'y', 1, 1], prawa: [W / 2 + G / 2, 0, 'y', -1, 1.4] };
    // tiul: prostokat z zawiasami
    for (const [n, p] of Object.entries(dr.panels)) {
      const g = new THREE.Group(), inner = new THREE.Group();
      const h = hinges[n];
      if (h) { g.position.set(h[0], h[1], 0); inner.position.set(-h[0], -h[1], 0); flaps[n] = { g, axis: h[2], sign: h[3], order: h[4] }; }
      g.add(inner); root.add(g);
      const tg = new THREE.ShapeGeometry(shapes(p.outline));
      const tm = new THREE.Mesh(tg, mTulle); tm.position.z = 0.3; tm.renderOrder = 1; inner.add(tm);
      for (const [polys, mat] of [[p.lace, mLace], [p.acc, mAcc]]) {
        if (!polys.length) continue;
        inner.add(new THREE.Mesh(new THREE.ExtrudeGeometry(shapes(polys), { depth: 0.9, bevelEnabled: false, curveSegments: 4 }), mat));
      }
      if (dr.zap[n]) {
        const z = dr.zap[n], ring = new THREE.Mesh(new THREE.TorusGeometry(dr.rr - 0.6, 0.9, 10, 40), mLace);
        ring.position.set(z[0], z[1], 1.3); inner.add(ring);
        const metal = new THREE.MeshStandardMaterial({ color: 0xbfc4cc, metalness: 0.9, roughness: 0.25 });
        const m = n === 'gora' ? new THREE.Mesh(new THREE.BoxGeometry(8, 4, 1.2), metal) : new THREE.Mesh(new THREE.CylinderGeometry(5, 5, 1, 36).rotateX(Math.PI / 2), metal);
        m.position.set(z[0], z[1], 1.1); inner.add(m);
      }
    }
    // tiul w szczelinach zawiasow
    for (const [w, h, x, y] of [[W, G, 0, H / 2 + G / 2], [W, G, 0, -H / 2 - G / 2], [G, H, -W / 2 - G / 2, 0], [G, H, W / 2 + G / 2, 0]]) {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mTulle); m.position.set(x, y, 0.3); root.add(m);
    }
    // karta zaproszenia w srodku
    const cv = document.createElement('canvas'); cv.width = 660; cv.height = 356;
    const cx = cv.getContext('2d');
    cx.fillStyle = '#fbf7ee'; cx.fillRect(0, 0, 660, 356);
    cx.strokeStyle = '#b9975b'; cx.lineWidth = 4; cx.strokeRect(18, 18, 624, 320); cx.lineWidth = 1.5; cx.strokeRect(28, 28, 604, 300);
    cx.fillStyle = '#3a2f22'; cx.textAlign = 'center';
    cx.font = '26px Georgia, serif'; cx.fillText('Z A P R O S Z E N I E', 330, 100);
    cx.font = 'italic 54px Georgia, serif'; cx.fillText(names || 'z radością zapraszamy', 330, 200, 580);
    cx.font = '20px Georgia, serif'; cx.fillText('miejsce · data · godzina', 330, 275);
    const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace;
    card = new THREE.Mesh(new THREE.PlaneGeometry(W - 13, H - 13), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.85 }));
    card.position.set(0, 0, 1.5); card.visible = false; root.add(card);
    card.add(new THREE.Mesh(card.geometry.clone(), new THREE.MeshBasicMaterial({ color: '#efe8da', side: THREE.BackSide })));
    apply();
  }

  function apply() {
    const ease = (v) => v < 0.5 ? 4 * v * v * v : 1 - Math.pow(-2 * v + 2, 3) / 2;
    const window_ = { lewa: [0, 0.38], prawa: [0.08, 0.46], dol: [0.34, 0.7], gora: [0.62, 1] };
    for (const [n, f] of Object.entries(flaps)) {
      const [a, b] = window_[n], k = ease(Math.min(1, Math.max(0, (t - a) / (b - a))));
      f.g.rotation[f.axis] = f.sign * Math.PI * k;
      f.g.position.z = (f.order * 1.7 + 1) * k; // karta lezy miedzy przodem a zlozonymi klapkami
    }
    if (card) {
      card.visible = data !== null && (cardT > 0.001 || t > 0.01 || cardTarget > 0);
      card.position.y = cardT * (data.H * 1.15);
      card.position.z = 1.3 + cardT * 12;
    }
  }

  function resize() {
    const w = host.clientWidth, h = host.clientHeight;
    if (!w || !h) return;
    renderer.setSize(w, h, false);
    renderer.domElement.style.width = '100%'; renderer.domElement.style.height = '100%';
    camera.aspect = w / h; camera.updateProjectionMatrix();
  }
  new ResizeObserver(resize).observe(host);
  let last = performance.now();
  function loop(now) {
    if (!alive) return;
    requestAnimationFrame(loop);
    const dt = Math.min(0.05, (now - last) / 1000); last = now;
    if (!visible) return;
    const step = (v, to, sp) => v < to ? Math.min(to, v + dt * sp) : Math.max(to, v - dt * sp);
    t = step(t, target, 0.55); cardT = step(cardT, cardTarget, 1.1);
    apply(); controls.update(); renderer.render(scene, camera);
  }
  resize(); requestAnimationFrame(loop);

  return {
    update,
    setVisible(v) { visible = v; if (v) resize(); },
    fold(v, now) { target = v; if (now) t = v; },
    get folded() { return target; },
    card(v) { cardTarget = v; },
    get cardOut() { return cardTarget; },
    look(side) {
      const d = 400;
      if (side === 'przod') camera.position.set(0, -40, -d);
      else if (side === 'tyl') camera.position.set(0, -40, d);
      else camera.position.set(0, -260, 330);
      camera.up.set(0, 1, 0); controls.target.set(0, 0, 0); controls.update();
    },
    snapshot() { renderer.render(scene, camera); return renderer.domElement.toDataURL('image/png'); },
    dispose() { alive = false; renderer.dispose(); },
  };
}
