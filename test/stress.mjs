import Module from 'manifold-3d';
import fs from 'fs';
import * as E from '../src/engine.js';
import { STYLES, OCCASIONS } from '../src/styles.js';
const wasm = await Module(); wasm.setup(); E.G.initGeo(wasm);
for (const [n,f] of [['poiret','PoiretOne-Regular'],['cormorant','CormorantGaramond'],['vibes','GreatVibes-Regular']]) { const b=fs.readFileSync(`assets/${f}.sub.ttf`); E.setFont(n,b.buffer.slice(b.byteOffset,b.byteOffset+b.length)); }
const R=E.G.rng(5), pick=a=>a[Math.floor(R()*a.length)], S=Object.keys(STYLES), O=Object.keys(OCCASIONS);
let bad=0, warns={};
const sizes=[[178,102,55],[140,80,40],[178,102,70],[150,115,60],[185,90,45]];
const FROM=+process.argv[2]||0, TO=+process.argv[3]||45;
for(let i=0;i<TO;i++){
 const [W,H,dol]=sizes[i%5];
 const l=()=>({style:pick(S),density:0.65+R()*0.85,width:0.85+R()*0.65,angle:pick([-90,-45,-15,0,15,30,75,90]),seed:1+Math.floor(R()*900),hero:R()<0.85,fill:R()<0.9});
 const occ=pick(O);
 const d={occasion:occ,colorMode:2,size:{W,H,G:3.5,dol},layers:{front:l(),back:l(),frame:{style:pick(['auto','prazki','kropki','falbanka','zygzak','gladka']),width:1+R()*0.6,rungs:R()<0.5},rosette:{type:pick(['auto','platki','promienie','perly','muszla','slonce','koronka']),size:0.8+R()*0.5}},
  reinforce:{corners:R()<0.5,hinge:R()<0.5,rosette:R()<0.5},texts:[{text:pick(['Łucja & Żaneta','18','Wesołych Świąt','X']),font:pick(['poiret','cormorant','vibes']),panel:pick(E.PANELS),x:(R()-0.5)*40,y:(R()-0.5)*20,size:8+R()*30,width:20+R()*100,rot:pick([0,0,45,-90])}],
  ornaments:[{type:pick(['motyl','serce','kokarda','zegar']),panel:pick(E.PANELS),x:(R()-0.5)*80,y:(R()-0.5)*30,size:4+R()*30,rot:R()*360,mirror:R()<0.5}],motif:null};
 if(i<FROM) continue;
 try{ const r=E.build(d); const a=E.analyze(d,r); const m=E.meshes(d,r);
  for(const c of a.checks) if(!c.ok){ if(c.level==='err'){bad++;console.log(i,c.name,c.info,W,H,dol);} else warns[c.name]=(warns[c.name]||0)+1; }
  if(!m.ok){bad++;console.log(i,'mesh');}
 }catch(e){bad++;console.log(i,'EXC',e.message,W,H,dol);}
 E.G.cleanup(); if(i%5===4) console.log(i, "rss", Math.round(process.memoryUsage().rss/1e6), "ext", Math.round(process.memoryUsage().arrayBuffers/1e6));
}
console.log('errors',bad,'warnings',warns);
