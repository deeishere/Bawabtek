/* Bawabtek admin — company manager.
   Reads lines 1, 3 and 4 of app.js (companies, LOGOS, DARK_LOGOS) and keeps edits as a draft in
   this browser. Publish writes the new app.js to GitHub (GitHub Pages then redeploys), together
   with the two copies of the list that need no script: companies.json and the plain list inside
   index.html. Download is the manual fallback. */
// Password: set with `python3 set_admin_password.py` (stores only a salted PBKDF2 hash, never the password).
const ADMIN_PASS={"salt": "baca58dd8c613bbfc0dddb52072c7fde", "hash": "a1183126535847cf02ecd451ae81a4df24e345ee69808b0e5722039b2e2d319a", "iter": 200000};
const $=s=>document.querySelector(s);
const esc=s=>String(s??'').replace(/[&<>"']/g,ch=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));
const LS={get:k=>{try{return localStorage.getItem(k)}catch{return null}},set:(k,v)=>{try{localStorage.setItem(k,v)}catch{}},del:k=>{try{localStorage.removeItem(k)}catch{}}};
const DRAFT='bawabtek-admin-draft-v1';
const FIELDS=['name','category','domain','city','site','careers','gdp','gdpName','linkedin'];
const KEY_ORDER=['name','category','domain','city','site','gdp','gdpName','careers','linkedin'];

let src={lines:[],companies:[],logos:{},dark:[],from:'site'}; // what app.js holds at the source
let companies=[],logos={},dark=[];                // working copy
let pending={};                                    // uploaded logo files not yet published: path → {type,b64}
let upload=null;                                   // logo picked in the open edit dialog
const logoSrc=p=>pending[p]?`data:${pending[p].type};base64,${pending[p].b64}`:p;
const hasLogo=p=>!!pending[p]||!logoFiles||logoFiles.has(p);
let logoFiles=null;                                // files in logos/ (null = listing unavailable)
let editing=-1,filter={q:'',cat:'',issue:''};

/* ---------- GitHub ---------- */
const GH_KEY='bawabtek-admin-github';
let gh={repo:'deeishere/Bawabtek',branch:'main',token:'',...JSON.parse(LS.get(GH_KEY)||'{}')};
const ghOn=()=>!!gh.token;
async function ghApi(path,opt={}){
 const r=await fetch(`https://api.github.com/repos/${gh.repo}${path?'/'+path:''}`,{...opt,cache:'no-store',headers:{Accept:'application/vnd.github+json','X-GitHub-Api-Version':'2022-11-28',Authorization:'Bearer '+gh.token,...(opt.body?{'Content-Type':'application/json'}:{})}});
 const j=await r.json().catch(()=>({}));
 if(!r.ok){const e=new Error(j.message||('GitHub error '+r.status));e.status=r.status;throw e}
 return j;
}
const b64dec=s=>new TextDecoder().decode(Uint8Array.from(atob(s.replace(/\s/g,'')),c=>c.charCodeAt(0)));
const b64enc=s=>{const b=new TextEncoder().encode(s);let o='';for(let i=0;i<b.length;i+=0x8000)o+=String.fromCharCode(...b.subarray(i,i+0x8000));return btoa(o)};
const ref=()=>'ref='+encodeURIComponent(gh.branch);
async function ghFetchApp(){const j=await ghApi(`contents/app.js?${ref()}`);return {text:b64dec(j.content),sha:j.sha}}
const ghErr=e=>e.status===401?'GitHub rejected the token (expired or mistyped).':e.status===403||e.status===404?'This token can\'t reach '+gh.repo+'. It needs Contents: Read and write on that repository.':e.status===409||e.status===422?'GitHub\'s copy changed while publishing. Reload and try again.':e.message;

/* ---------- load ---------- */
const grab=(line,prefix)=>{const s=(line||'').trim();if(!s.startsWith(prefix))throw new Error('Unexpected app.js layout near: '+s.slice(0,40));return JSON.parse(s.slice(prefix.length).replace(/;$/,''))};
const parse=txt=>{const lines=txt.split('\n');return {lines,companies:grab(lines[0],'const companies = '),logos:grab(lines[2],'const LOGOS='),dark:grab(lines[3],'const DARK_LOGOS=')}};
async function load(){
 let txt=null,from='site',ghFail='';
 if(ghOn()){try{txt=(await ghFetchApp()).text;from='github'}catch(e){ghFail=ghErr(e)}}
 if(txt==null)txt=await (await fetch('app.js?admin='+Date.now(),{cache:'no-store'})).text();
 src={...parse(txt),from};
 logoFiles=null;
 try{
  if(from==='github'){
   const list=await ghApi(`contents/logos?${ref()}`);
   logoFiles=new Set(list.filter(f=>f.type==='file').map(f=>'logos/'+f.name));
  }else{
   const html=await (await fetch('logos/')).text();
   const found=[...html.matchAll(/href="([^"?/]+\.(?:png|svg|jpe?g|webp))"/gi)].map(m=>'logos/'+decodeURIComponent(m[1]));
   logoFiles=found.length?new Set(found):null;
  }
 }catch{logoFiles=null}
 const d=JSON.parse(LS.get(DRAFT)||'null');
 if(d&&d.base===fingerprint(src)){({companies,logos,dark}=d);pending=d.pending||{}}
 else{if(d&&JSON.stringify([d.companies,d.logos,d.dark])!==JSON.stringify([src.companies,src.logos,src.dark]))toast('app.js changed since this draft was made, so the draft was dropped');reset()}
 renderSource(ghFail);
 refresh();
}
// Fingerprint of the three data lines, so a draft only applies to the version it was made from.
const fingerprint=s=>{let h=0;for(const ch of s.lines[0]+'\n'+s.lines[2]+'\n'+s.lines[3])h=(h*31+ch.charCodeAt(0))|0;return h+':'+s.companies.length};
function renderSource(fail){
 const b=$('#ghBtn');b.classList.toggle('on',ghOn()&&!fail);
 b.innerHTML=ghOn()?(fail?'⚠︎ GitHub':'● GitHub'):'Connect GitHub';
 $('#srcInfo').innerHTML=fail?`<span class="err">${esc(fail)}</span> Showing this site's copy instead.`:
  src.from==='github'?`Data from GitHub: <span class="mono">${esc(gh.repo)}</span> · <span class="mono">${esc(gh.branch)}</span>`:
  'Data from this site\'s app.js. Connect GitHub to publish changes.';
}
function reset(){companies=structuredClone(src.companies);logos={...src.logos};dark=[...src.dark];pending={}}
// Drop uploads no company points at any more.
const prunePending=()=>{const used=new Set(Object.values(logos));for(const p in pending)if(!used.has(p))delete pending[p]};
function save(){
 prunePending();
 try{localStorage.setItem(DRAFT,JSON.stringify({base:fingerprint(src),companies,logos,dark,pending}))}
 catch{toast('Draft too big to keep in this browser: publish soon, or it is lost on reload')}
}

/* ---------- checks ---------- */
const ISSUES={
 dupName:{label:'Duplicate name',sev:'err'},
 dupDomain:{label:'Duplicate domain',sev:'err'},
 badDomain:{label:'Domain has http/www or a path',sev:'err'},
 gdpPair:{label:'GDP link without name (or the reverse)',sev:'err'},
 badUrl:{label:'Link is not https',sev:'warn'},
 logoMissingFile:{label:'Logo file not in logos/',sev:'err'},
 noLogo:{label:'No local logo',sev:'info'},
 noCareers:{label:'No careers page',sev:'info'},
 noLinkedin:{label:'No LinkedIn page',sev:'info'},
 rareCategory:{label:'Category used only once',sev:'warn'},
};
function check(){
 const by=(f)=>companies.reduce((m,c)=>{const k=(c[f]||'').toLowerCase().trim();if(k)(m[k]=m[k]||[]).push(c);return m},{});
 const names=by('name'),doms=by('domain'),cats=by('category');
 return companies.map(c=>{
  const out=[];
  if(names[c.name.toLowerCase().trim()].length>1)out.push('dupName');
  if(c.domain&&doms[c.domain.toLowerCase().trim()].length>1)out.push('dupDomain');
  if(!c.domain||/^https?:|^www\.|\/|\s/i.test(c.domain))out.push('badDomain');
  if(!!c.gdp!==!!c.gdpName)out.push('gdpPair');
  if(['site','careers','gdp','linkedin'].some(f=>c[f]&&!/^https:\/\//.test(c[f])))out.push('badUrl');
  const lp=logos[c.domain];
  if(lp&&!hasLogo(lp))out.push('logoMissingFile');
  if(!lp)out.push('noLogo');
  if(!c.careers)out.push('noCareers');
  if(!c.linkedin)out.push('noLinkedin');
  if(c.category&&cats[c.category.toLowerCase().trim()].length===1)out.push('rareCategory');
  return out;
 });
}

/* ---------- render ---------- */
let issues=[];
function refresh(){issues=check();save();renderStats();renderBars();renderIssues();renderFilters();renderTable();renderChanges()}

function renderStats(){
 const n=companies.length,pct=k=>n?Math.round(companies.filter(k).length/n*100):0,cnt=k=>companies.filter(k).length;
 const errs=issues.filter(l=>l.some(i=>ISSUES[i].sev==='err')).length;
 const tiles=[
  ['Companies',n,'',  'var(--accent2)'],
  ['With GDP page',cnt(c=>c.gdp),pct(c=>c.gdp)+'%','var(--violet)'],
  ['With careers page',cnt(c=>c.careers),pct(c=>c.careers)+'%','var(--blue)'],
  ['With LinkedIn',cnt(c=>c.linkedin),pct(c=>c.linkedin)+'%','var(--green)'],
  ['With local logo',cnt(c=>logos[c.domain]),pct(c=>logos[c.domain])+'%','var(--amber)'],
  ['Entries with errors',errs,'',errs?'var(--red)':'var(--green)'],
 ];
 $('#stats').innerHTML=tiles.map(([l,v,s,c])=>`<div class="stat" style="--c:${c}"><b>${v}</b><span>${l}${s?` · ${s}`:''}</span></div>`).join('');
}
function bars(el,field){
 const m={};companies.forEach(c=>{const k=c[field]||'—';m[k]=(m[k]||0)+1});
 const rows=Object.entries(m).sort((a,b)=>b[1]-a[1]||a[0].localeCompare(b[0])),max=rows[0]?.[1]||1;
 $(el).innerHTML=rows.map(([k,v])=>`<button class="bar" data-f="${field}" data-v="${esc(k)}" title="Filter by ${esc(k)}"><span class="bl">${esc(k)}</span><span class="bt"><i style="width:${v/max*100}%"></i></span><b>${v}</b></button>`).join('');
}
function renderBars(){bars('#byCat','category');bars('#byCity','city');$('#catCount').textContent=new Set(companies.map(c=>c.category)).size;$('#cityCount').textContent=new Set(companies.map(c=>c.city)).size}

function renderIssues(){
 const counts={};issues.flat().forEach(i=>counts[i]=(counts[i]||0)+1);
 const keys=Object.keys(ISSUES).filter(k=>counts[k]);
 let extra='';
 if(logoFiles){
  const used=new Set(Object.values(logos)),unused=[...logoFiles].filter(f=>!used.has(f)).sort();
  const orphan=Object.keys(logos).filter(d=>!companies.some(c=>c.domain===d));
  if(unused.length)extra+=`<details class="iss warn"><summary><span class="dot"></span>Logo files not used by any company<b>${unused.length}</b></summary><div class="mono">${unused.map(esc).join('<br>')}</div></details>`;
  if(orphan.length)extra+=`<details class="iss warn"><summary><span class="dot"></span>LOGOS entries with no matching company<b>${orphan.length}</b></summary><div class="mono">${orphan.map(esc).join('<br>')}</div></details>`;
 }else extra='<p class="muted small">Couldn\'t list the logos/ folder, so logo-file checks are off. Open this page through the local server (python3 -m http.server).</p>';
 $('#issues').innerHTML=(keys.length?keys.map(k=>`<button class="iss ${ISSUES[k].sev}${filter.issue===k?' on':''}" data-issue="${k}"><span class="dot"></span>${ISSUES[k].label}<b>${counts[k]}</b></button>`).join(''):'<p class="muted">No issues found.</p>')+extra;
}

function renderFilters(){
 const cats=[...new Set(companies.map(c=>c.category))].sort();
 $('#fCat').innerHTML='<option value="">All categories</option>'+cats.map(c=>`<option${c===filter.cat?' selected':''}>${esc(c)}</option>`).join('');
 $('#fIssue').innerHTML='<option value="">Any health</option>'+Object.entries(ISSUES).map(([k,v])=>`<option value="${k}"${k===filter.issue?' selected':''}>${esc(v.label)}</option>`).join('');
 $('#catList').innerHTML=cats.map(c=>`<option value="${esc(c)}">`).join('');
 $('#cityList').innerHTML=[...new Set(companies.map(c=>c.city))].sort().map(c=>`<option value="${esc(c)}">`).join('');
}

const linkCell=(u,label)=>u?`<a href="${esc(u)}" target="_blank" rel="noopener" class="ok" title="${esc(u)}">${label}</a>`:'<span class="miss">—</span>';
function renderTable(){
 const q=filter.q.toLowerCase();
 const rows=companies.map((c,i)=>({c,i})).filter(({c,i})=>
  (!filter.cat||c.category===filter.cat)&&(!filter.city||c.city===filter.city)&&
  (!filter.issue||issues[i].includes(filter.issue))&&
  (!q||[c.name,c.domain,c.category,c.city,c.gdpName].join(' ').toLowerCase().includes(q)));
 const changed=changedSet();
 $('#tbody').innerHTML=rows.map(({c,i})=>{
  const lp=logos[c.domain];
  const tags=issues[i].filter(k=>ISSUES[k].sev!=='info').map(k=>`<span class="tag ${ISSUES[k].sev}">${ISSUES[k].label}</span>`).join('');
  return `<tr${changed.has(c.name)?' class="chg"':''}>
   <td><span class="lg${dark.includes(c.domain)?' dk':''}">${lp?`<img src="${esc(logoSrc(lp))}" alt="" onerror="this.replaceWith('?')">`:'<em>—</em>'}</span></td>
   <td><b>${esc(c.name)}</b>${tags?`<div class="tags">${tags}</div>`:''}</td>
   <td>${esc(c.category)}</td><td>${esc(c.city)}</td><td class="mono">${esc(c.domain)}</td>
   <td>${linkCell(c.careers,'Careers')}</td><td>${linkCell(c.gdp,'GDP')}</td><td>${linkCell(c.linkedin,'LinkedIn')}</td>
   <td class="act"><button class="btn sm" data-edit="${i}">Edit</button></td></tr>`}).join('');
 $('#shown').textContent=`${rows.length} of ${companies.length} shown`;
 $('#empty').hidden=rows.length>0;
 const f=[filter.cat,filter.city&&('City: '+filter.city),filter.issue&&ISSUES[filter.issue].label].filter(Boolean);
 $('#active').innerHTML=f.length?`Filtered by ${f.map(esc).join(' · ')} <button class="linkish" id="clearF">Clear</button>`:'';
}

/* ---------- change tracking ---------- */
function diff(){
 const key=c=>c.name,before=new Map(src.companies.map(c=>[key(c),c])),after=new Map(companies.map(c=>[key(c),c]));
 const added=companies.filter(c=>!before.has(key(c))).map(key);
 const removed=src.companies.filter(c=>!after.has(key(c))).map(key);
 const edited=companies.filter(c=>before.has(key(c))&&JSON.stringify(c)!==JSON.stringify(before.get(key(c)))).map(key);
 const logosChanged=JSON.stringify(logos)!==JSON.stringify(src.logos)||JSON.stringify(dark)!==JSON.stringify(src.dark);
 const uploads=Object.keys(pending);
 return {added,removed,edited,logosChanged,uploads,total:added.length+removed.length+edited.length+(logosChanged?1:0)+uploads.length};
}
const changedSet=()=>{const d=diff();return new Set([...d.added,...d.edited])};
function renderChanges(){
 const d=diff(),bar=$('#changes');
 bar.hidden=!d.total;
 if(!d.total)return;
 const parts=[d.added.length&&`${d.added.length} added`,d.edited.length&&`${d.edited.length} edited`,d.removed.length&&`${d.removed.length} removed`,d.uploads.length&&`${d.uploads.length} logo${d.uploads.length>1?'s':''} uploaded`,d.logosChanged&&!d.uploads.length&&'logo map changed'].filter(Boolean);
 $('#chgText').innerHTML=`<b>Unsaved draft:</b> ${parts.join(', ')}. <span class="muted">Click <b>Publish to site</b> to make it live.</span>`;
 $('#chgList').innerHTML=[...d.added.map(n=>`<li class="a">+ ${esc(n)}</li>`),...d.edited.map(n=>`<li class="e">~ ${esc(n)}</li>`),...d.removed.map(n=>`<li class="r">− ${esc(n)}</li>`)].join('');
}

/* ---------- edit form ---------- */
const form=()=>$('#editForm');
function openEdit(i){
 editing=i;const c=i>=0?companies[i]:{};
 $('#dlgTitle').textContent=i>=0?'Edit '+c.name:'Add a company';
 FIELDS.forEach(f=>form().elements[f].value=c[f]||'');
 form().elements.logo.value=(c.domain&&logos[c.domain])||'';
 form().elements.dark.checked=!!(c.domain&&dark.includes(c.domain));
 upload=null;form().elements.logoFile.value='';
 $('#delBtn').hidden=i<0;$('#formErr').textContent='';
 updateLogoHint();
 $('#dlg').showModal();form().elements.name.focus();
}
function updateLogoHint(){
 const d=form().elements.domain.value.trim().toLowerCase(),guess=d?`logos/${d.replace(/\./g,'-')}`:'';
 const found=logoFiles&&guess?['.svg','.png'].map(x=>guess+x).find(p=>logoFiles.has(p)):null;
 const cur=form().elements.logo.value.trim();
 $('#logoHint').innerHTML=!d?'':found&&cur!==found?`Found <span class="mono">${esc(found)}</span> <button type="button" class="linkish" id="useLogo" data-p="${esc(found)}">Use it</button>`:
  upload&&cur===upload.path?`New upload, saved as <span class="mono">${esc(upload.path)}</span> (${Math.ceil(upload.b64.length*3/4/1024)} KB) <button type="button" class="linkish" id="dropUpload">Remove</button>`:
  cur?(pending[cur]?'Uploaded in this draft, not published yet.':!hasLogo(cur)?'<span class="err">That file isn\'t in logos/.</span> Upload one from your computer.':''):`Expected name: <span class="mono">${esc(guess)}.svg</span> or <span class="mono">.png</span>. Leave empty to use the favicon.`;
 const img=$('#logoPrev');img.hidden=!cur;if(cur)img.src=upload&&cur===upload.path?`data:${upload.type};base64,${upload.b64}`:logoSrc(cur);img.parentElement.classList.toggle('dk',form().elements.dark.checked);
}
const LOGO_TYPES={'image/png':'png','image/svg+xml':'svg','image/jpeg':'png','image/webp':'png'};
const fileB64=f=>new Promise((ok,no)=>{const r=new FileReader();r.onload=()=>ok(String(r.result).split(',')[1]);r.onerror=no;r.readAsDataURL(f)});
// Raster logos are shrunk to at most 400px and saved as PNG, so the repo stays small.
async function shrink(file){
 const url=URL.createObjectURL(file);
 try{
  const img=await new Promise((ok,no)=>{const i=new Image();i.onload=()=>ok(i);i.onerror=()=>no(new Error('not an image'));i.src=url});
  const k=Math.min(1,400/Math.max(img.naturalWidth,img.naturalHeight)),c=document.createElement('canvas');
  c.width=Math.max(1,Math.round(img.naturalWidth*k));c.height=Math.max(1,Math.round(img.naturalHeight*k));
  c.getContext('2d').drawImage(img,0,0,c.width,c.height);
  return c.toDataURL('image/png').split(',')[1];
 }finally{URL.revokeObjectURL(url)}
}
async function pickLogo(file){
 const el=form().elements,m=$('#logoHint');
 if(!file)return;
 const domain=el.domain.value.trim().toLowerCase().replace(/^https?:\/\//,'').replace(/^www\./,'').replace(/\/.*$/,'');
 if(!domain){m.innerHTML='<span class="err">Fill in the domain first: the logo file is named after it.</span>';el.logoFile.value='';return}
 const ext=LOGO_TYPES[file.type];
 if(!ext){m.innerHTML='<span class="err">Use a PNG, SVG, JPG or WebP image.</span>';el.logoFile.value='';return}
 try{
  let b64;
  if(ext==='svg'){
   if(file.size>200*1024)throw new Error('That SVG is over 200 KB. Try a simpler file or a PNG.');
   const txt=await file.text();
   if(!/<svg[\s>]/i.test(txt))throw new Error('That file isn\'t a valid SVG.');
   b64=await fileB64(file);
  }else{
   if(file.size>8*1024*1024)throw new Error('That image is over 8 MB.');
   b64=await shrink(file);
  }
  upload={path:`logos/${domain.replace(/\./g,'-')}.${ext}`,type:ext==='svg'?'image/svg+xml':'image/png',b64};
  el.logo.value=upload.path;updateLogoHint();
 }catch(err){m.innerHTML=`<span class="err">${esc(err.message)}</span>`;el.logoFile.value=''}
}
function readForm(){
 const el=form().elements,o={};
 FIELDS.forEach(f=>{const v=el[f].value.trim();if(v)o[f]=v});
 if(o.domain)o.domain=o.domain.toLowerCase().replace(/^https?:\/\//,'').replace(/^www\./,'').replace(/\/.*$/,'');
 return o;
}
function validate(o){
 const e=[];
 ['name','category','domain','city'].forEach(f=>{if(!o[f])e.push(`${f} is required`)});
 if(!!o.gdp!==!!o.gdpName)e.push('GDP link and GDP program name go together: fill both or neither');
 ['site','careers','gdp','linkedin'].forEach(f=>{if(o[f]&&!/^https:\/\/\S+$/.test(o[f]))e.push(`${f} must be a full https:// link`)});
 if(o.name&&companies.some((c,i)=>i!==editing&&c.name.toLowerCase()===o.name.toLowerCase()))e.push('Another company already has this name');
 if(o.domain&&companies.some((c,i)=>i!==editing&&c.domain===o.domain))e.push('Another company already uses this domain');
 return e;
}
function ordered(o,prev){
 const keys=prev?[...Object.keys(prev).filter(k=>k in o),...KEY_ORDER.filter(k=>k in o&&!(k in prev))]:KEY_ORDER.filter(k=>k in o);
 return Object.fromEntries(keys.map(k=>[k,o[k]]));
}
function submitEdit(ev){
 ev.preventDefault();
 const o=readForm(),errs=validate(o);
 if(errs.length){$('#formErr').innerHTML=errs.map(esc).join('<br>');return}
 const prev=editing>=0?companies[editing]:null,el=form().elements;
 const entry=ordered(o,prev);
 if(prev&&prev.domain!==entry.domain){delete logos[prev.domain];dark=dark.filter(d=>d!==prev.domain)}
 const lp=el.logo.value.trim();
 if(upload&&lp===upload.path)pending[lp]={type:upload.type,b64:upload.b64};
 if(lp)logos[entry.domain]=lp;else delete logos[entry.domain];
 dark=dark.filter(d=>d!==entry.domain);if(el.dark.checked)dark.push(entry.domain);
 if(prev)companies[editing]=entry;
 else{ // insert after the last company in the same category, so the source stays grouped
  let at=-1;companies.forEach((c,i)=>{if(c.category===entry.category)at=i});
  companies.splice(at<0?companies.length:at+1,0,entry);
 }
 $('#dlg').close();refresh();toast(prev?'Saved to draft':'Added to draft');
}
function deleteCurrent(){
 const c=companies[editing];
 if(!confirm(`Remove ${c.name} from the draft? Nothing changes on the site until you publish.`))return;
 companies.splice(editing,1);
 if(!companies.some(x=>x.domain===c.domain)){delete logos[c.domain];dark=dark.filter(d=>d!==c.domain)}
 $('#dlg').close();refresh();toast('Removed from draft');
}

/* ---------- export ---------- */
// Match app.js's existing style: Python-like json.dumps with ", " and ": " separators.
const ser=v=>Array.isArray(v)?'['+v.map(ser).join(', ')+']':v&&typeof v==='object'?'{'+Object.entries(v).map(([k,x])=>JSON.stringify(k)+': '+ser(x)).join(', ')+'}':JSON.stringify(v);
function buildAppJs(){
 const lines=[...src.lines];
 lines[0]='const companies = '+ser(companies)+';';
 lines[2]='const LOGOS='+ser(logos)+';';
 lines[3]='const DARK_LOGOS='+ser(dark)+';';
 return lines.join('\n');
}
/* companies.json is the public copy of the list for programs that read the site without running
   its script (AI agents, scrapers). It always goes out together with app.js.
   The layout must stay identical to build() in make_companies_json.py. */
const JSON_ABOUT={name:'Bawabtek — Saudi Company Career Tracker',url:'https://bawabtek.doaa.engineer/',about:'Saudi companies with links to their careers pages and graduate programs. Public and read-only; no sign-in is needed. This is the same list the website shows.'};
const JSON_FIELDS={
 name:'Company name. A former or local name may follow in brackets.',
 category:'Sector or parent group.',
 domain:'Main website domain. The website is https://<domain> unless "site" is given.',
 city:'City of the Saudi office. Left out when not known.',
 site:'Website address, given only when it is not https://<domain>.',
 careers:'Careers page. Left out when no real careers page was found.',
 gdp:'Graduate program page. Left out when no graduate program was found.',
 gdpName:'Name of that graduate program. Present whenever "gdp" is.',
 linkedin:'Company page on LinkedIn. Left out when not recorded.'};
const today=()=>{const d=new Date(),p=n=>String(n).padStart(2,'0');return d.getFullYear()+'-'+p(d.getMonth()+1)+'-'+p(d.getDate())};
function buildCompaniesJson(list=companies,updated=today()){
 const top=JSON.stringify({...JSON_ABOUT,updated,count:list.length,fields:JSON_FIELDS},null,1).slice(0,-2); // drop the closing "\n}"
 return top+',\n "companies": [\n'+list.map(c=>'  '+ser(c)).join(',\n')+'\n ]\n}\n';
}
/* index.html carries a plain HTML copy of the list inside #rows, between the two markers, plus the
   two totals in the stats row, so readers that don't run scripts still see every company. The
   page's script replaces that copy with the real cards as soon as it runs.
   The markup must stay identical to static_list() and apply_static() in make_companies_json.py. */
const STATIC_A='<!--static-list:start-->',STATIC_B='<!--static-list:end-->';
function buildStaticList(list=companies){
 const link=(href,label)=>`<a href="${esc(href)}">${esc(label)}</a>`;
 const rows=list.map(c=>{const web=c.site||(c.domain?'https://'+c.domain:'');
  return '<li>'+[`<b>${esc(c.name)}</b>`,esc(c.category),esc(c.city),web&&link(web,'Website'),c.careers&&link(c.careers,'Careers'),c.gdp&&link(c.gdp,c.gdpName?'Graduate program: '+c.gdpName:'Graduate program'),c.linkedin&&link(c.linkedin,'LinkedIn')].filter(Boolean).join(' · ')+'</li>'});
 const intro=`All ${list.length} companies in this tracker, each with its website and, where one exists, its careers page and graduate program. No sign-in is needed to read this list. The same list as JSON: <a href="companies.json">https://bawabtek.doaa.engineer/companies.json</a>. Search, filters and personal notes need JavaScript.`;
 return '\n<div class="static-list"><p>'+intro+'</p>\n<ul>\n'+rows.join('\n')+'\n</ul></div>\n';
}
// index.html with the plain list and the two totals refreshed, or null if it has no markers.
function applyStatic(html,list=companies){
 const a=html.indexOf(STATIC_A),b=html.indexOf(STATIC_B);
 if(a<0||b<a)return null;
 html=html.slice(0,a+STATIC_A.length)+buildStaticList(list)+html.slice(b);
 for(const[id,n]of[['sTotal',list.length],['sGdp',list.filter(c=>c.gdp).length]])html=html.replace(new RegExp(`(<b id="${id}">)\\d+(</b>)`),(m,p,q)=>p+n+q);
 return html;
}
// app.js is cached for hours under its ?v= address, so each publish moves index.html to the next number.
const bumpVersion=html=>html.replace(/(<script src="app\.js\?v=)(\d+)(")/,(m,a,n,b)=>a+(+n+1)+b);
function commitMessage(d){
 const parts=[d.added.length&&'add '+d.added.join(', '),d.edited.length&&'edit '+d.edited.join(', '),!d.added.length&&!d.edited.length&&d.uploads.length&&'upload '+d.uploads.map(p=>p.replace('logos/','')).join(', '),d.removed.length&&'remove '+d.removed.join(', '),d.logosChanged&&!d.added.length&&!d.edited.length&&!d.removed.length&&'update logo map'].filter(Boolean);
 let title='Admin: '+parts.join('; ');if(title.length>72)title=`Admin: ${d.added.length} added, ${d.edited.length} edited, ${d.removed.length} removed`;
 const body=[...d.added.map(n=>'+ '+n),...d.edited.map(n=>'~ '+n),...d.removed.map(n=>'- '+n),...d.uploads.map(p=>'logo '+p)].join('\n');
 return title+(body?'\n\n'+body:'')+'\n\nPublished from admin.html';
}
async function publish(){
 if(!ghOn())return openGh();
 const d=diff();if(!d.total)return;
 const btn=$('#pubBtn');btn.disabled=true;btn.textContent='Publishing…';
 try{
  // Everything goes out as ONE commit (app.js + companies.json + index.html + any uploaded logos), via the Git data API.
  const head=(await ghApi(`git/ref/heads/${encodeURIComponent(gh.branch)}`)).object.sha;
  const base=(await ghApi(`git/commits/${head}`)).tree.sha;
  const remote=b64dec((await ghApi(`contents/app.js?ref=${head}`)).content),rp=parse(remote);
  if(fingerprint(rp)!==fingerprint(src)&&!confirm('The company list on GitHub changed after this page loaded (another tab, or a direct edit to app.js). Publishing now replaces those changes with your draft.\n\nPublish anyway?'))return;
  const lines=[...rp.lines];
  lines[0]='const companies = '+ser(companies)+';';lines[2]='const LOGOS='+ser(logos)+';';lines[3]='const DARK_LOGOS='+ser(dark)+';';
  const text=lines.join('\n');
  // The plain list lives in index.html, so GitHub's current copy of the page is refreshed too.
  const oldPage=b64dec((await ghApi(`contents/index.html?ref=${head}`)).content);
  const page=bumpVersion(applyStatic(oldPage)??oldPage);
  const files=[['app.js',b64enc(text)],['companies.json',b64enc(buildCompaniesJson())],['index.html',b64enc(page)],...Object.entries(pending).map(([p,f])=>[p,f.b64])];
  const tree=[];
  for(const[path,content]of files){
   btn.textContent=`Uploading ${tree.length+1}/${files.length}…`;
   const blob=await ghApi('git/blobs',{method:'POST',body:JSON.stringify({content,encoding:'base64'})});
   tree.push({path,mode:'100644',type:'blob',sha:blob.sha});
  }
  btn.textContent='Publishing…';
  const t=await ghApi('git/trees',{method:'POST',body:JSON.stringify({base_tree:base,tree})});
  const c=await ghApi('git/commits',{method:'POST',body:JSON.stringify({message:commitMessage(d),tree:t.sha,parents:[head]})});
  await ghApi(`git/refs/heads/${encodeURIComponent(gh.branch)}`,{method:'PATCH',body:JSON.stringify({sha:c.sha,force:false})});
  const uploaded=Object.keys(pending);
  src={...parse(text),from:'github'};if(logoFiles)uploaded.forEach(p=>logoFiles.add(p));reset();refresh();renderSource();
  const local=/^(localhost|127\.0\.0\.1|\[::1\])$/.test(location.hostname);
  $('#published').hidden=false;
  $('#published').innerHTML=`<b>Published.</b> The live site updates in about a minute. <a href="${esc(c.html_url)}" target="_blank" rel="noopener">See the commit</a>${local?' · Your local folder is now behind: run <span class="mono">git pull</span> there.':''} <button class="linkish" id="pubClose">Dismiss</button>`;
  toast('Published to GitHub');
 }catch(e){alert('Not published. '+ghErr(e))}
 finally{btn.disabled=false;btn.innerHTML='Publish to site'}
}

/* ---------- GitHub settings dialog ---------- */
function openGh(){
 const f=$('#ghForm');f.elements.token.value=gh.token;f.elements.repo.value=gh.repo;f.elements.branch.value=gh.branch;
 $('#ghMsg').textContent='';$('#ghOff').hidden=!ghOn();$('#ghDlg').showModal();(gh.token?f.elements.repo:f.elements.token).focus();
}
async function saveGh(e){
 e.preventDefault();
 const f=$('#ghForm'),m=$('#ghMsg'),next={token:f.elements.token.value.trim(),repo:f.elements.repo.value.trim().replace(/^https:\/\/github\.com\//,'').replace(/\.git$/,''),branch:f.elements.branch.value.trim()||'main'};
 if(!/^[\w.-]+\/[\w.-]+$/.test(next.repo)){m.className='err';m.textContent='Repository should look like owner/name.';return}
 const old=gh;gh=next;m.className='';m.textContent='Checking…';
 try{
  const r=await ghApi('');
  if(!r.permissions?.push)throw Object.assign(new Error(''),{status:403});
  await ghFetchApp();
 }catch(err){gh=old;m.className='err';m.textContent=ghErr(err);return}
 LS.set(GH_KEY,JSON.stringify(gh));$('#ghDlg').close();toast('Connected to GitHub');load();
}
function download(name,text,type){const blob=new Blob([text],{type}),a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000)}
function toast(m){const t=$('#toast');t.textContent=m;t.classList.add('show');clearTimeout(toast.t);toast.t=setTimeout(()=>t.classList.remove('show'),2200)}

/* ---------- events ---------- */
document.addEventListener('click',e=>{
 const t=e.target.closest('[data-edit],[data-issue],.bar,#clearF,#useLogo,#pubClose,#dropUpload');
 if(!t)return;
 if(t.dataset.edit!==undefined)openEdit(+t.dataset.edit);
 else if(t.dataset.issue){filter.issue=filter.issue===t.dataset.issue?'':t.dataset.issue;renderIssues();renderFilters();renderTable();$('#list').scrollIntoView({behavior:'smooth'})}
 else if(t.classList.contains('bar')){if(t.dataset.f==='category'){filter.cat=t.dataset.v;filter.city=''}else{filter.city=t.dataset.v;filter.cat=''}renderFilters();renderTable();$('#list').scrollIntoView({behavior:'smooth'})}
 else if(t.id==='clearF'){filter={q:filter.q,cat:'',city:'',issue:''};renderIssues();renderFilters();renderTable()}
 else if(t.id==='useLogo'){form().elements.logo.value=t.dataset.p;updateLogoHint()}
 else if(t.id==='pubClose')$('#published').hidden=true;
 else if(t.id==='dropUpload'){upload=null;form().elements.logoFile.value='';form().elements.logo.value='';updateLogoHint()}
});
$('#q').addEventListener('input',e=>{filter.q=e.target.value;renderTable()});
$('#fCat').addEventListener('change',e=>{filter.cat=e.target.value;renderTable()});
$('#fIssue').addEventListener('change',e=>{filter.issue=e.target.value;renderIssues();renderTable()});
$('#addBtn').onclick=()=>openEdit(-1);
$('#editForm').addEventListener('submit',submitEdit);
$('#cancelBtn').onclick=()=>$('#dlg').close();
$('#delBtn').onclick=deleteCurrent;
['domain','logo'].forEach(f=>form().elements[f].addEventListener('input',updateLogoHint));
form().elements.dark.addEventListener('change',updateLogoHint);
$('#pubBtn').onclick=publish;
$('#ghBtn').onclick=openGh;
$('#ghForm').addEventListener('submit',saveGh);
$('#ghCancel').onclick=()=>$('#ghDlg').close();
$('#ghOff').onclick=()=>{if(!confirm('Forget the GitHub token on this device?'))return;gh={...gh,token:''};LS.set(GH_KEY,JSON.stringify(gh));$('#ghDlg').close();toast('GitHub disconnected');load()};
$('#dlBtn').onclick=()=>{
 download('app.js',buildAppJs(),'text/javascript');
 setTimeout(()=>download('companies.json',buildCompaniesJson(),'application/json'),300);
 const ups=Object.entries(pending);
 ups.forEach(([p,f],i)=>setTimeout(()=>download(p.split('/').pop(),Uint8Array.from(atob(f.b64),c=>c.charCodeAt(0)),f.type),300*(i+2)));
 // index.html is not downloaded: a copy from here could overwrite newer local edits to the page.
 toast((ups.length?`app.js, companies.json and ${ups.length} logo file(s) downloaded: put the logos in logos/`:'app.js and companies.json downloaded — replace the ones in the project folder')+', then run make_companies_json.py');
};
form().elements.logoFile.addEventListener('change',e=>pickLogo(e.target.files[0]));
$('#discardBtn').onclick=()=>{if(confirm('Throw away every change in this draft?')){reset();refresh();toast('Draft discarded')}};
$('#reloadBtn').onclick=()=>load().then(()=>toast(src.from==='github'?'Reloaded from GitHub':'Reloaded from app.js'));
document.addEventListener('keydown',e=>{if(e.key==='/'&&!/INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName)&&!document.querySelector('dialog[open]')){e.preventDefault();$('#q').focus()}});

const tb=$('#themeBtn');
function setTheme(t){document.documentElement.dataset.theme=t;tb.innerHTML=t==='dark'?'<svg><use href="#i-sun"/></svg>Light':'<svg><use href="#i-moon"/></svg>Dark';LS.set('company-theme',t)}
tb.onclick=()=>setTheme(document.documentElement.dataset.theme==='dark'?'light':'dark');
setTheme(LS.get('company-theme')||'dark');

const start=()=>load().catch(err=>{$('#loadErr').hidden=false;$('#loadErr').textContent='Could not read app.js: '+err.message+'. Open this page through a web server (python3 -m http.server 8766), not as a file.'});

/* ---------- password gate ---------- */
const SESS='bawabtek-admin-key';
const hex=b=>[...new Uint8Array(b)].map(x=>x.toString(16).padStart(2,'0')).join('');
/* Plain-JS PBKDF2-HMAC-SHA256, used when crypto.subtle is missing (file:// or plain http). */
const K256=new Uint32Array([0x428a2f98,0x71374491,0xb5c0fbcf,0xe9b5dba5,0x3956c25b,0x59f111f1,0x923f82a4,0xab1c5ed5,0xd807aa98,0x12835b01,0x243185be,0x550c7dc3,0x72be5d74,0x80deb1fe,0x9bdc06a7,0xc19bf174,0xe49b69c1,0xefbe4786,0x0fc19dc6,0x240ca1cc,0x2de92c6f,0x4a7484aa,0x5cb0a9dc,0x76f988da,0x983e5152,0xa831c66d,0xb00327c8,0xbf597fc7,0xc6e00bf3,0xd5a79147,0x06ca6351,0x14292967,0x27b70a85,0x2e1b2138,0x4d2c6dfc,0x53380d13,0x650a7354,0x766a0abb,0x81c2c92e,0x92722c85,0xa2bfe8a1,0xa81a664b,0xc24b8b70,0xc76c51a3,0xd192e819,0xd6990624,0xf40e3585,0x106aa070,0x19a4c116,0x1e376c08,0x2748774c,0x34b0bcb5,0x391c0cb3,0x4ed8aa4a,0x5b9cca4f,0x682e6ff3,0x748f82ee,0x78a5636f,0x84c87814,0x8cc70208,0x90befffa,0xa4506ceb,0xbef9a3f7,0xc67178f2]);
const H0=[0x6a09e667,0xbb67ae85,0x3c6ef372,0xa54ff53a,0x510e527f,0x9b05688c,0x1f83d9ab,0x5be0cd19];
const W=new Uint32Array(64);
function compress(st,blk){ // st: Uint32Array(8) updated in place; blk: 16 words
 for(let i=0;i<16;i++)W[i]=blk[i];
 for(let i=16;i<64;i++){const a=W[i-15],b=W[i-2];W[i]=(((a>>>7|a<<25)^(a>>>18|a<<14)^(a>>>3))+W[i-7]+((b>>>17|b<<15)^(b>>>19|b<<13)^(b>>>10))+W[i-16])|0}
 let[a,b,c,d,e,f,g,h]=st;
 for(let i=0;i<64;i++){
  const t1=(h+((e>>>6|e<<26)^(e>>>11|e<<21)^(e>>>25|e<<7))+((e&f)^(~e&g))+K256[i]+W[i])|0;
  const t2=(((a>>>2|a<<30)^(a>>>13|a<<19)^(a>>>22|a<<10))+((a&b)^(a&c)^(b&c)))|0;
  h=g;g=f;f=e;e=(d+t1)|0;d=c;c=b;b=a;a=(t1+t2)|0}
 st[0]+=a;st[1]+=b;st[2]+=c;st[3]+=d;st[4]+=e;st[5]+=f;st[6]+=g;st[7]+=h;
}
function sha256(bytes){ // whole-message hash, used for long keys and the first HMAC round
 const st=new Uint32Array(H0),len=bytes.length,n=((len+9+63)>>6)<<6,buf=new Uint8Array(n);
 buf.set(bytes);buf[len]=0x80;const dv=new DataView(buf.buffer);dv.setUint32(n-4,len*8);dv.setUint32(n-8,Math.floor(len/2**29));
 const blk=new Uint32Array(16);
 for(let o=0;o<n;o+=64){for(let i=0;i<16;i++)blk[i]=dv.getUint32(o+i*4);compress(st,blk)}
 return st;
}
const words2bytes=w=>{const b=new Uint8Array(w.length*4),dv=new DataView(b.buffer);w.forEach((x,i)=>dv.setUint32(i*4,x));return b};
function pbkdf2js(pass,salt,iter){
 let key=new TextEncoder().encode(pass);if(key.length>64)key=words2bytes(sha256(key));
 const ip=new Uint8Array(64).fill(0x36),op=new Uint8Array(64).fill(0x5c);key.forEach((x,i)=>{ip[i]^=x;op[i]^=x});
 const stI=new Uint32Array(H0),stO=new Uint32Array(H0),blk=new Uint32Array(16);
 const dvI=new DataView(ip.buffer),dvO=new DataView(op.buffer);
 for(let i=0;i<16;i++)blk[i]=dvI.getUint32(i*4);compress(stI,blk);
 for(let i=0;i<16;i++)blk[i]=dvO.getUint32(i*4);compress(stO,blk);
 const hmac=msg=>{ // msg: bytes; returns 8 words
  const inner=new Uint32Array(stI),n=((64+msg.length+9+63)>>6)<<6,buf=new Uint8Array(n-64);
  buf.set(msg);buf[msg.length]=0x80;const dv=new DataView(buf.buffer),bits=(64+msg.length)*8;dv.setUint32(buf.length-4,bits);
  for(let o=0;o<buf.length;o+=64){for(let i=0;i<16;i++)blk[i]=dv.getUint32(o+i*4);compress(inner,blk)}
  const outer=new Uint32Array(stO);for(let i=0;i<8;i++)blk[i]=inner[i];blk[8]=0x80000000;for(let i=9;i<15;i++)blk[i]=0;blk[15]=(64+32)*8;compress(outer,blk);return outer};
 const s1=new Uint8Array(salt.length+4);s1.set(salt);s1[salt.length+3]=1;
 let u=hmac(s1);const t=new Uint32Array(u);
 // Later rounds hash a fixed 32-byte message: reuse one padded block.
 const inner=new Uint32Array(8),outer=new Uint32Array(8);
 for(let r=1;r<iter;r++){
  inner.set(stI);for(let i=0;i<8;i++)blk[i]=u[i];blk[8]=0x80000000;for(let i=9;i<15;i++)blk[i]=0;blk[15]=(64+32)*8;compress(inner,blk);
  outer.set(stO);for(let i=0;i<8;i++)blk[i]=inner[i];blk[8]=0x80000000;for(let i=9;i<15;i++)blk[i]=0;blk[15]=(64+32)*8;compress(outer,blk);
  u=outer;for(let i=0;i<8;i++)t[i]^=u[i];
 }
 return hex(words2bytes(t).buffer);
}
async function derive(pass){
 const salt=new Uint8Array(ADMIN_PASS.salt.match(/../g).map(h=>parseInt(h,16)));
 if(!window.crypto?.subtle){await new Promise(r=>setTimeout(r,30));return pbkdf2js(pass,salt,ADMIN_PASS.iter)}
 const k=await crypto.subtle.importKey('raw',new TextEncoder().encode(pass),'PBKDF2',false,['deriveBits']);
 return hex(await crypto.subtle.deriveBits({name:'PBKDF2',hash:'SHA-256',salt,iterations:ADMIN_PASS.iter},k,256));
}
function unlock(key){try{sessionStorage.setItem(SESS,key)}catch{}document.body.classList.remove('locked');$('#gate').remove();start()}
(function gate(){
 const g=$('#gate'),f=$('#gateForm'),msg=$('#gateMsg');
 if(!ADMIN_PASS.hash){f.hidden=true;msg.innerHTML='No password is set yet. In the project folder run <span class="mono">python3 set_admin_password.py</span>, then reload.';return}
 let saved=null;try{saved=sessionStorage.getItem(SESS)}catch{}
 if(saved===ADMIN_PASS.hash)return unlock(saved);
 f.elements.pass.focus();
 let tries=0;
 f.addEventListener('submit',async e=>{
  e.preventDefault();const b=f.querySelector('button');b.disabled=true;msg.textContent='Checking…';
  const key=await derive(f.elements.pass.value);
  if(key===ADMIN_PASS.hash)return unlock(key);
  tries++;f.elements.pass.value='';msg.textContent='Wrong password.';
  setTimeout(()=>{b.disabled=false;f.elements.pass.focus()},Math.min(tries*700,5000)); // slow down guessing
 });
})();
$('#lockBtn').onclick=()=>{try{sessionStorage.removeItem(SESS)}catch{}location.reload()};
