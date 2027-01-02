import { createHash } from 'crypto';
import * as esbuild from 'esbuild';
import fs from 'fs';

const r = (f) => fs.readFileSync(f);
const common = { bundle: true, format: 'iife', platform: 'browser', target: 'es2020', write: false, external: ['node:module', 'module'], define: { 'import.meta.url': '"https://local.invalid/x.js"' }, logLevel: 'warning', legalComments: 'inline' };
const worker = (await esbuild.build({ ...common, entryPoints: ['src/worker.js'], loader: { '.json': 'json' } })).outputFiles[0].text;
const druk = r('src/druk.md').toString();
const VERSION = JSON.parse(r('package.json')).version;
const consts = `const VERSION="${VERSION}",WASM_B64="${r('node_modules/manifold-3d/manifold.wasm').toString('base64')}",FONT_POIRET="${r('assets/PoiretOne-Regular.sub.ttf').toString('base64')}",FONT_CORMORANT="${r('assets/CormorantGaramond.sub.ttf').toString('base64')}",FONT_VIBES="${r('assets/GreatVibes-Regular.sub.ttf').toString('base64')}",WORKER_SRC=${JSON.stringify(worker)},DRUK_MD=${JSON.stringify(druk)};`;
const app = (await esbuild.build({ ...common, entryPoints: ['src/app.js'] })).outputFiles[0].text;
const safe = (s) => s.replace(/<\/script/gi, '<\\/script').replace(/<!--/g, '<\\!--');
const css = r('src/style.css').toString();

const page = (pwa) => `<!DOCTYPE html>
<html lang="pl">
<head>
<meta charset="utf-8">
<title>Koperta Studio</title>
<meta name="claude:search" content="Program do projektowania koronkowych kopert drukowanych w 3D na tiulu. Style, blokady warstw, trzy propozycje, podgląd składania 3D, eksport 3MF i STL oraz kontrola G-code.">
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<meta name="theme-color" content="#14110f">
${pwa ? '<link rel="manifest" href="manifest.webmanifest"><link rel="icon" href="icon-192.png"><link rel="apple-touch-icon" href="icon-192.png">' : ''}
<style>
${css}</style>
</head>
<body>
<div id="app">
<header><span class="logo">Koperta Studio</span><input id="name" aria-label="Nazwa projektu"><button class="ib" id="undo" title="Cofnij" aria-label="Cofnij"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 14L4 9l5-5M4 9h10a6 6 0 010 12h-3"/></svg></button><button class="ib" id="redo" title="Ponów" aria-label="Ponów"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 14l5-5-5-5M20 9H10a6 6 0 000 12h3"/></svg></button><button class="ib" id="fav" title="Do ulubionych" aria-label="Do ulubionych"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 20s-7.5-4.6-7.5-10.2A4.3 4.3 0 0112 7.2a4.3 4.3 0 017.500 2.600C19.500 15.400 12 20 12 20z"/></svg></button><button class="b primary" id="go">Pobierz</button></header>
<main id="stage">
<div id="views" class="seg" role="group" aria-label="Widok"><button data-v="front">Przód</button><button data-v="back">Tył</button><button data-v="pair">Oba</button><button data-v="3d">3D</button><button data-v="bed">Stół</button></div>
<div id="canvases"></div>
<div id="three-wrap" hidden><div id="three"></div><div class="bar3d"><button class="b" id="fold">Złóż</button><input type="range" id="foldr" min="0" max="100" value="0" aria-label="Stopień złożenia"><button class="b" id="card">Zaproszenie</button><button class="b" data-look="przod">Przód</button><button class="b" data-look="tyl">Wnętrze / tył</button><button class="b" data-look="skos">Skos</button></div></div>
<div id="toolbar" hidden></div>
<div class="status"><div id="zoom"><button id="mark" aria-pressed="false" title="Zaznacz zbyt pełne miejsce" aria-label="Zaznacz pustkę"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 4a8 8 0 108 8M12 9a3 3 0 103 3M19 2v6M16 5h6"/></svg></button><button id="zout" aria-label="Pomniejsz">−</button><button id="zoomv" aria-label="Przywróć 100%">100%</button><button id="zin" aria-label="Powiększ">+</button></div><span class="grow"></span><span id="busy" aria-hidden="true"></span><button class="chip" id="chip"></button></div>
</main>
<div id="grip" role="separator" aria-orientation="horizontal" aria-label="Wysokość podglądu" tabindex="0"></div>
<div id="tabs" role="tablist"></div>
<div id="panel"></div>
<nav id="nav" aria-label="Etapy pracy"></nav>
</div>
<div id="toast" role="status"></div>
<script>
${safe(consts)}
</script>
<script>
${safe(app)}
</script>
</body>
</html>`;

fs.rmSync('dist', { recursive: true, force: true });
fs.mkdirSync('dist/pwa', { recursive: true });
fs.writeFileSync('dist/index.html', page(false));
fs.writeFileSync('dist/pwa/index.html', page(true));
const icons = [192, 512].flatMap((s) => [{ src: `icon-${s}.png`, sizes: `${s}x${s}`, type: 'image/png', purpose: 'any' }, { src: `icon-${s}.png`, sizes: `${s}x${s}`, type: 'image/png', purpose: 'maskable' }]);
fs.writeFileSync('dist/pwa/manifest.webmanifest', JSON.stringify({
  id: './', name: 'Koperta Studio', short_name: 'Koperty', description: 'Projektowanie koronkowych kopert drukowanych 3D na tiulu', lang: 'pl', start_url: './', scope: './', display: 'standalone', background_color: '#14110f', theme_color: '#14110f', icons,
  share_target: { action: './udostepnij', method: 'POST', enctype: 'multipart/form-data', params: { title: 'tytul', text: 'tekst', files: [{ name: 'pliki', accept: ['image/png', 'image/jpeg', 'image/webp'] }] } },
}, null, 1));
const ver = VERSION + '-' + createHash('sha1').update(fs.readFileSync('dist/pwa/index.html')).digest('hex').slice(0, 8);
fs.writeFileSync('dist/pwa/sw.js', `// Koperta Studio ${ver}
const C='koperta-${ver}',F=['./','manifest.webmanifest','icon-192.png','icon-512.png'];
self.addEventListener('install',e=>e.waitUntil(caches.open(C).then(c=>c.addAll(F.map(u=>new Request(u,{cache:'reload'}))))));
self.addEventListener('message',e=>{if(e.data==='skip')self.skipWaiting()});
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(n=>n.startsWith('koperta-')&&n!==C).map(n=>caches.delete(n)))).then(()=>self.clients.claim())));
self.addEventListener('fetch',e=>{
  const u=new URL(e.request.url);
  if(u.origin!==location.origin)return;
  if(e.request.method==='POST'&&u.pathname.endsWith('/udostepnij')){
    e.respondWith((async()=>{
      const c=await caches.open('ks-udostepnione'),f=(await e.request.formData()).getAll('pliki');
      await Promise.all(f.map((x,i)=>c.put('./plik-'+Date.now()+'-'+i,new Response(x,{headers:{'content-type':x.type||'image/png','x-nazwa':encodeURIComponent(x.name||'Wzór')}}))));
      return Response.redirect('./?udostepnione=1',303);
    })());
    return;
  }
  if(e.request.method!=='GET')return;
  if(e.request.mode==='navigate'){e.respondWith(caches.match('./',{cacheName:C}).then(r=>r||fetch(e.request)));return}
  e.respondWith(caches.match(e.request,{cacheName:C}).then(r=>r||fetch(e.request)));
});
`);
for (const s of [192, 512]) fs.copyFileSync(`assets/icons/icon-${s}.png`, `dist/pwa/icon-${s}.png`);
fs.writeFileSync('dist/pwa/.nojekyll', '');
console.log(VERSION, (fs.statSync('dist/index.html').size / 1e6).toFixed(2), 'MB');
