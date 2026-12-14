// Records stage.html (which drives the live app in an iframe) to JPEG frames + ffmpeg concat list.
// Serve the site at http://localhost:8765, then from a folder where playwright is installed:
//   node /path/to/promo-video/features-promo/record.mjs     (frames + list.txt are written to the current folder)
import fs from 'fs';
import path from 'path';
import { createRequire } from 'module';
import { fileURLToPath } from 'url';
const { chromium } = createRequire(path.join(process.cwd(),'x.js'))('playwright');
const HERE=path.dirname(fileURLToPath(import.meta.url));
const OUT='frames'; fs.rmSync(OUT,{recursive:true,force:true}); fs.mkdirSync(OUT);
const ROOT=path.resolve(HERE,'../..');
const appSrc=fs.readFileSync(path.join(ROOT,'app.js'),'utf8');
const dark=JSON.parse(appSrc.match(/const DARK_LOGOS=(\[[^\]]*\])/)[1]);
const logos=JSON.parse(appSrc.match(/const LOGOS=(\{[^}]*\})/)[1]);
const logoList=Object.entries(logos).map(([d,f])=>['http://localhost:8765/'+f,dark.includes(d)]);

const b = await chromium.launch();
const ctx = await b.newContext({ viewport:{width:1280,height:720}, deviceScaleFactor:1.5 });
await ctx.addInitScript(()=>{ if(location.pathname==='/'){ localStorage.clear(); localStorage.setItem('career-tracker-user-name','Sara'); } });
const p = await ctx.newPage();
await p.route('http://localhost:8765/__stage.html',r=>r.fulfill({body:fs.readFileSync(path.join(HERE,'stage.html'),'utf8'),contentType:'text/html'}));
await p.goto('http://localhost:8765/__stage.html');
const W=ms=>p.waitForTimeout(ms);
const S=(fn,...a)=>p.evaluate(([fn,a])=>window.S[fn](...a),[fn,a]);
await S('logos',[...logoList,...logoList.slice(0,150-logoList.length)]); // pad to 15x10
await p.evaluate(()=>document.getElementById('app').src='http://localhost:8765/');
await W(3000); // logos + app load
const fr = p.frames().find(f=>f!==p.mainFrame());
const rawRect = sel => fr.locator(sel).first().evaluate(e=>{const b=e.getBoundingClientRect();return {x:b.x,y:b.y,w:b.width,h:b.height}});
const rect = async sel => p.evaluate(r=>window.S.map(r),await rawRect(sel));
const center = r=>[r.x+r.w/2, r.y+r.h/2];
async function moveXY(x,y,ms=800){await S('cursor',x,y,ms);await W(ms+60)}
async function moveTo(sel,ms=800){const [x,y]=center(await rect(sel));await moveXY(x,y,ms);return [x,y]}
async function click(sel,ms){const [x,y]=await moveTo(sel,ms);await S('ring',x,y);await fr.locator(sel).first().evaluate(e=>e.click());await W(300)}
async function type(sel,text,delay=110){await fr.locator(sel).first().focus();await fr.locator(sel).first().pressSequentially(text,{delay})}
async function zoomTo(sel,s,ms=1100,ax=640,ay=380){const c=await rawRect(sel);const cl=(v,lo)=>Math.max(lo,Math.min(0,v));
  const tx=cl(Math.round(ax-(c.x+c.w/2)*s),1280-1280*s),ty=cl(Math.round(ay-(c.y+c.h/2)*s),720-720*s);await S('zoom',tx,ty,s,ms);await W(ms+80)}
const STC={interested:'#7cc4e8',gdp:'#2fa89c',applied:'#c3a6f0',assessment:'#f0a46c',interview:'#f2c14e',offer:'#6fcf7f',rejected:'#f28b82',skip:'#7a7a7a'};
// open a fake dropdown under a <select>, move to option idx, pick it
async function pick(sel,idx,{max=9,colors=false,hold=500}={}){
  const r=await rect(sel); await moveXY(...center(r),700); await S('ring',...center(r));
  const opts=await fr.locator(sel).first().evaluate(e=>[...e.options].map(o=>[o.text,o.value]));
  if(typeof idx==='string') idx=opts.findIndex(o=>o[0]===idx);
  const off=Math.max(0,idx-max+2); const shown=opts.slice(off,off+max); idx-=off;
  const items=shown.map(([t,v])=>[t,colors?STC[v]:null]);
  await S('menu',r,items,(await p.evaluate(()=>Z.s))); await W(hold);
  const it=await S('menuItem',idx); await moveXY(it.x+40,it.y+it.h/2,600); await S('menuSel',idx); await W(250);
  await S('ring',it.x+40,it.y+it.h/2); await W(150); await S('menu',null);
  await fr.locator(sel).first().selectOption(shown[idx][1]); await W(350);
}

const cdp = await ctx.newCDPSession(p);
const frames=[];
cdp.on('Page.screencastFrame', async f=>{
  const i=frames.length; frames.push(f.metadata.timestamp);
  fs.writeFileSync(`${OUT}/${String(i).padStart(5,'0')}.jpg`, Buffer.from(f.data,'base64'));
  cdp.send('Page.screencastFrameAck',{sessionId:f.sessionId}).catch(()=>{});
});
await cdp.send('Page.startScreencast',{format:'jpeg',quality:92,maxWidth:1920,maxHeight:1080,everyNthFrame:1});
const t0=Date.now(); const mark=l=>console.log(((Date.now()-t0)/1000).toFixed(1),l);

// 1 Hook
await W(300); await S('layer','hook1',true); mark('hook'); await W(1900);
await S('layer','hook1',false); await W(450);
await S('layer','hook2',true); await W(2500);
await S('layer','hook2',false); await W(500);
// 2 Logo wall + counter
await S('layer','wall',true); mark('wall'); await W(1000); await S('count',145,1800); await W(3900);
await S('layer','wall',false); await W(550);
// 3 Feature trio
await S('layer','feats',true); mark('feats'); await W(3200);
await S('layer','feats',false); await W(450);

// 4 App reveal
await S('zoom',160,90,0.75,10); await W(50);
await S('app',true,true); mark('app'); await W(700);
await S('zoom',0,0,1,1100); await S('app',true,false); await W(1200);
await S('cap','','146 companies, ready to explore','Logos, careers pages, LinkedIn & graduate-program links');
await S('hl',await rect('.stats')); await W(2600); await S('hl',null); await W(300);

// 5 Search
await S('cap','1','Search instantly','Company, category — even your own notes');
await moveTo('#search',800); await S('ring',...center(await rect('#search'))); await W(200);
await type('#search','bank',220); await W(1300);

// 6 Status (zoom on first result)
await S('cap','2','Track every application','Set a status on any company in one click');
await zoomTo('.card select.status',2.1,1100,560,330);
await pick('.card:nth-child(1) select.status',3,{colors:true,hold:700}); // Applied
await W(1000);
await S('zoom',0,0,1,900); await W(950);
await pick('.card:nth-child(2) select.status',5,{colors:true,hold:350}); // Interviewing
await pick('.card:nth-child(3) select.status',6,{colors:true,hold:350}); // Offer
await click('.card:nth-child(3) .star',600); await W(500);
await S('hideCursor');
await S('cap','2','Your dashboard updates live','Starred, applied and interviewing — at a glance');
await S('hl',await rect('.stats')); await W(2300); await S('hl',null); await W(300);

// 7 Filters
await S('cap','3','Filter by category, city & status','Narrow 146 companies down to the ones that matter');
await fr.locator('#search').fill(''); await fr.locator('#search').dispatchEvent('input'); await W(300);
await click('.chip[data-g="__gdp"]',700); await W(800);
await pick('#cityF','Riyadh',{hold:400}); await W(700);
await click('.chip[data-g=""]',700); await fr.locator('#cityF').selectOption(''); await W(500);
await pick('#statusF','Offer',{colors:true,hold:450}); await W(1700);
await fr.locator('#statusF').selectOption(''); await W(200);
await pick('#sort','Sort: Status',{hold:400}); await W(1400);
await S('hideCursor'); await S('cap');

// 8 Outro
await S('zoom',160,90,0.75,1000); await S('app',false,true); await W(800);
await S('layer','outro',true); mark('outro'); await W(4800);
await S('layer','outro',false); await W(700);
mark('end');
await cdp.send('Page.stopScreencast'); await W(300);
const end = frames.at(-1)+0.04;
let list='';
for(let i=0;i<frames.length;i++){const d=((i+1<frames.length?frames[i+1]:end)-frames[i]).toFixed(4);list+=`file '${OUT}/${String(i).padStart(5,'0')}.jpg'\nduration ${d}\n`}
list+=`file '${OUT}/${String(frames.length-1).padStart(5,'0')}.jpg'\n`;
fs.writeFileSync('list.txt',list);
console.log('frames',frames.length,'dur',(end-frames[0]).toFixed(1));
await b.close();
