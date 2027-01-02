import Module from 'manifold-3d'; import fs from 'fs';
import * as E from '../src/engine.js'; import { STYLES, GENERATOR_STYLES } from '../src/styles.js';
import { SIZES, BEDS, fits, autoDol, needBed, maxSize, geom } from '../src/format.js';
const wasm=await Module(); wasm.setup(); E.G.initGeo(wasm);
for (const [n,f] of [['poiret','PoiretOne-Regular'],['cormorant','CormorantGaramond'],['vibes','GreatVibes-Regular']]) { const b=fs.readFileSync(`assets/${f}.sub.ttf`); E.setFont(n,b.buffer.slice(b.byteOffset,b.byteOffset+b.length)); }
for (const [k,b] of Object.entries(BEDS)) console.log(k, 'max', JSON.stringify(maxSize(b)), SIZES.filter(s=>fits(s.W,s.H,b)).map(s=>s.k).join(' '));
const out={}, [cz, ile] = (process.env.CZESC || '0/1').split('/').map(Number);
for (const sz of SIZES) {
  const bk=Object.keys(BEDS).filter(k=>k!=='wlasny'&&k!=='b220').sort((a,b)=>BEDS[a].x-BEDS[b].x).find(k=>k==='k1c'&&fits(sz.W,sz.H,BEDS.k1c)) || Object.keys(BEDS).find(k=>fits(sz.W,sz.H,BEDS[k]));
  const bed={k:bk,x:BEDS[bk].x,y:BEDS[bk].y}, kk=Math.min(sz.W/178,sz.H/102);
  for (const [si, st] of GENERATOR_STYLES.entries()) { if (si % ile !== cz) continue;
    const l={style:st,density:1,width:1,angle:0,seed:1,hero:true,fill:true};
    const d={occasion:'slub',colorMode:2,bed,size:{W:sz.W,H:sz.H,G:3.5,dol:autoDol(sz.W,sz.H,bed)},layers:{front:{...l},back:{...l},frame:{style:'auto',width:1,rungs:true},rosette:{type:'auto',size:1}},reinforce:{corners:true,hinge:true,rosette:true},texts:[{text:'A & P',font:STYLES[st].font,panel:'srodek',x:0,y:-14*sz.H/102,size:20*kk,width:80*kk,rot:0}],ornaments:[],motif:null};
    try { const r=E.build(d),a=E.analyze(d,r); const z=r.lay.zap, w=a.checks.filter(c=>!c.ok).map(c=>c.level+':'+c.name.slice(0,18)+' '+c.info.slice(0,22));
      const dd=-sz.H/2-3.5-z.dol[1]; if(st==='A') console.log(sz.k,bk,'need',needBed(sz.W,sz.H),'dol',d.size.dol,'zam',(sz.H-(z.gora[1]-sz.H/2-3.5)).toFixed(1),dd.toFixed(1),JSON.stringify(a.stats.bbox));
      if(w.length) console.log('  ',sz.k,st,w.join(' | '));
      if(['A','G','E'].includes(st)) out[sz.k+'_'+st]={d,draw:E.draw(d,r)};
    } catch(e){ console.log('  EXC',sz.k,st,e.message); }
    E.G.cleanup();
  }
}
fs.writeFileSync(`/tmp/sizes${ile > 1 ? '_' + cz : ''}.json`,JSON.stringify(out));
