import { chromium } from 'playwright';
import fs from 'fs';
const OUT='frames'; fs.rmSync(OUT,{recursive:true,force:true}); fs.mkdirSync(OUT);
const b = await chromium.launch();
const ctx = await b.newContext({ viewport:{width:1280,height:720}, deviceScaleFactor:1.5, acceptDownloads:true });
const p = await ctx.newPage();
await p.route('http://localhost:8765/__stage.html',r=>r.fulfill({body:fs.readFileSync('stage.html','utf8'),contentType:'text/html'}));
await p.goto('http://localhost:8765/__stage.html');
const cdp = await ctx.newCDPSession(p);
const frames=[];
cdp.on('Page.screencastFrame', async f=>{
  const i=frames.length; frames.push(f.metadata.timestamp);
  fs.writeFileSync(`${OUT}/${String(i).padStart(5,'0')}.jpg`, Buffer.from(f.data,'base64'));
  cdp.send('Page.screencastFrameAck',{sessionId:f.sessionId}).catch(()=>{});
});
const W=ms=>p.waitForTimeout(ms);
const S=(fn,...a)=>p.evaluate(([fn,a])=>window.S[fn](...a),[fn,a]);
// load app in iframe
await p.evaluate(()=>document.getElementById('app').src='http://localhost:8765/');
await W(2500);
const fr = p.frames().find(f=>f!==p.mainFrame());
const rect = async sel => { const r=await fr.locator(sel).first().evaluate(e=>{const b=e.getBoundingClientRect();return {x:b.x,y:b.y,w:b.width,h:b.height}}); return p.evaluate(r=>window.S.map(r),r); };
const center = r=>[r.x+r.w/2, r.y+r.h/2];
async function moveTo(sel,ms=900,dx=0,dy=0){const r=await rect(sel);const [x,y]=center(r);await S('cursor',x+dx,y+dy,ms);await W(ms+80);return [x+dx,y+dy]}
async function click(sel,ms){const [x,y]=await moveTo(sel,ms);await S('ring',x,y);await fr.locator(sel).first().evaluate(e=>e.click());await W(350)}
async function type(sel,text,delay=75){await fr.locator(sel).first().focus();await fr.locator(sel).first().pressSequentially(text,{delay})}

await cdp.send('Page.startScreencast',{format:'jpeg',quality:92,maxWidth:1920,maxHeight:1080,everyNthFrame:1});
const t0=Date.now(); const mark=l=>console.log(((Date.now()-t0)/1000).toFixed(1),l);

// 1 Intro
await W(400); await S('layer','intro',true); mark('intro'); await W(3800);
await S('layer','intro',false); await W(700);
// 2 Problem
await S('layer','problem',true); mark('problem'); await W(4600);
await S('layer','problem',false); await W(700);
// 3 How-to overview
await S('layer','howto',true); mark('howto'); await W(4200);
await S('layer','howto',false); await W(600);

// 4 App reveal with welcome modal
await S('zoom',160,90,0.75,10); await W(50);
await S('app',true,true); mark('app'); await W(900);
await S('zoom',0,0,1,1200); await W(1300);
await S('cap','Step 1','Type your name to get started','No account, no password — it stays on your device');
await W(600);
await moveTo('#welcomeName',800);
await type('#welcomeName','Sara',140); await W(500);
await click('#welcomeForm button',700); await S('app',true,false); await W(1400);

// 5 Stats overview
await S('cap','','145 Saudi companies in one place','65 link straight to a real Graduate Development Program page');
await S('hl',await rect('.stats')); await S('hideCursor'); await W(3600); await S('hl',null); await W(400);

// 6 Search & filter
await S('cap','Step 2','Search and filter','By category, city, status — or jump to companies with a GDP');
await W(500);
await click('.chip[data-g="__gdp"]',900); await W(1300);
await click('#search',800); await type('#search','stc',180); await W(1500);
await S('hideCursor');

// 7 GDP link — zoom into the first card
const c1 = await fr.locator('.card').first().evaluate(e=>{const b=e.getBoundingClientRect();return {x:b.x,y:b.y,w:b.width,h:b.height}});
const s=1.9, cl=(v,lo)=>Math.max(lo,Math.min(0,v)), tx=cl(Math.round(560-(c1.x+c1.w/2)*s),1280-1280*s), ty=cl(Math.round(330-(c1.y+c1.h/2)*s),720-720*s);
await S('zoom',tx,ty,s,1200); await W(1300);
await S('cap','Step 3','One click to the official graduate program page','Deadlines change through the year — check them there');
await moveTo('.card .gdpbar',900); await S('hl',await rect('.card .gdpbar'),5); await W(2600); await S('hl',null);
await moveTo('.card .lrow',700); await S('cap','Step 3','Plus website, careers page, LinkedIn and job search links'); await W(2600);

// 8 Track: star, status, comment
await S('cap','Step 4','Track your applications','Star it, set a status, add your own notes');
await W(400);
await click('.card .star',800); await W(900);
await moveTo('.card select.status',800); await S('ring',...center(await rect('.card select.status')));
await fr.locator('.card select.status').first().selectOption('applied'); await W(1200);
await click('.card textarea',700); await fr.locator('.card textarea').first().press('End');
await type('.card textarea','\nFollow up with HR in 2 weeks.',60); await W(600);
await S('cap','Step 4','Everything saves automatically','✓ Saved — right in your browser'); await W(2400);
await S('hideCursor');

// 9 zoom back out, show stats changed
await S('zoom',0,0,1,1200); await W(1300);
await fr.evaluate(()=>window.scrollTo({top:0,behavior:'smooth'})); await W(600);
await S('cap','','Your dashboard updates live','Starred, applied and noted — at a glance');
await S('hl',await rect('.stats')); await W(3000); await S('hl',null); await W(300);

// 10 Backup / export
await S('cap','Step 5','Back up your notes or export to CSV','Restore them on any browser, or open in Excel');
await moveTo('#backupBtn',900); await W(1100);
await click('#exportBtn',600); await W(1800);
// theme toggle
await S('cap','','Light or dark — your choice');
await click('#themeBtn',700); await W(1800); await click('#themeBtn',500); await W(900);
await S('hideCursor'); await S('cap'); 

// 11 Outro
await S('zoom',160,90,0.75,1000); await S('app',false,true); await W(900);
await S('layer','outro',true); mark('outro'); await W(5200);
await S('layer','outro',false); await W(900);
mark('end');
await cdp.send('Page.stopScreencast'); await W(300);
const end = frames.at(-1)+0.04;
let list='';
for(let i=0;i<frames.length;i++){const d=((i+1<frames.length?frames[i+1]:end)-frames[i]).toFixed(4);list+=`file '${OUT}/${String(i).padStart(5,'0')}.jpg'\nduration ${d}\n`}
list+=`file '${OUT}/${String(frames.length-1).padStart(5,'0')}.jpg'\n`;
fs.writeFileSync('list.txt',list);
console.log('frames',frames.length,'dur',(end-frames[0]).toFixed(1));
await b.close();
