/* ---------- username + PIN sync (Supabase) ----------
   Fill in the two values below to turn sync on (see SYNC_SETUP.md).
   Both are meant to be public: the database only answers through the
   PIN-checked functions in supabase/setup.sql.
   While either is empty the site works as before, saving in this browser only. */
const SYNC_URL='https://twbyoiqjsvuyawttxyig.supabase.co';   // e.g. https://abcdefgh.supabase.co
const SYNC_KEY='sb_publishable_WEWhrRApGZJdxQpUYFnHQg_OHsimCgb';   // the project's "publishable" (anon) key

/* Loaded before app.js. Everything from app.js (notes, LS, STORE, stats, render,
   toast, showHello…) is only touched inside functions, after app.js has run. */
const Sync=(()=>{
 const KEY='career-tracker-sync',on=!!(SYNC_URL&&SYNC_KEY);
 let st=null;                      // {user,name,token,version,dirty} while signed in
 try{st=on?JSON.parse(localStorage.getItem(KEY)):null}catch{}
 let busy=false,edits=0,pushT=0,retryT=0,stale=false,lastPull=0,state='ok';
 const keep=()=>{st?LS.set(KEY,JSON.stringify(st)):LS.del(KEY)};
 const setState=s=>{state=s;const el=document.querySelector('#syncState');if(el){el.textContent=label();el.dataset.s=s}};
 const label=()=>({ok:'✓ Synced',saving:'Saving…',offline:'Offline — will retry'})[state];

 async function rpc(fn,body,keepalive){
  const r=await fetch(`${SYNC_URL.replace(/\/+$/,'')}/rest/v1/rpc/${fn}`,{method:'POST',keepalive:!!keepalive,
   headers:{apikey:SYNC_KEY,Authorization:'Bearer '+SYNC_KEY,'Content-Type':'application/json'},body:JSON.stringify(body)});
  if(!r.ok)throw new Error('sync http '+r.status);return r.json()}

 /* per company, whichever side was edited last wins */
 function merge(local,remote){const out={...remote};for(const k in local)if(!out[k]||(local[k].updated||0)>(out[k].updated||0))out[k]=local[k];return out}
 const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
 /* the account's notes, with companies that changed name moved to their current name (renameNotes is in app.js) */
 const remoteNotes=d=>{const n=d&&d.notes&&typeof d.notes==='object'&&!Array.isArray(d.notes)?d.notes:{};if(typeof renameNotes==='function')renameNotes(n);return n};

 /* don't redraw the list under someone who is typing or has a card open:
    take the new notes now, redraw once they are done */
 const editing=()=>{const a=document.activeElement;return (typeof flip!=='undefined'&&!!flip)||!!(a&&/TEXTAREA|SELECT/.test(a.tagName)&&a.closest('#rows'))};
 function show(n){notes=n;LS.set(STORE,JSON.stringify(notes));stale=false;stats();render()}
 function adopt(n){if(same(n,notes))return;if(editing()){notes=n;LS.set(STORE,JSON.stringify(notes));stale=true;stats()}else show(n)}
 function redraw(){if(stale&&!editing()){stale=false;stats();render()}}
 function takeRemote(d){const r=remoteNotes(d),next=st.dirty?merge(notes,r):r;if(!same(next,r))st.dirty=true;adopt(next)}

 function lost(){st=null;keep();showHello();toast('This device was signed out — sign in again to keep syncing')}
 function later(){setState('offline');clearTimeout(retryT);retryT=setTimeout(()=>pull(true),15000)}

 async function push(keepalive){
  if(!st||!st.dirty||busy)return;busy=true;setState('saving');const at=edits;
  try{
   const r=await rpc('sync_push',{p_token:st.token,p_data:{notes},p_base:st.version},keepalive);
   if(!st){}
   else if(r.ok){st.version=r.version;st.dirty=edits!==at;keep();setState('ok')}
   else if(r.error==='conflict'){st.version=r.version;st.dirty=true;adopt(merge(notes,remoteNotes(r.data)));keep()}
   else if(r.error==='signed_out')lost();
   else{st.dirty=false;keep();setState('ok');toast(r.error==='too_big'?'Your notes are too large to sync':'Sync could not save your notes')}
  }catch{later()}
  busy=false;if(st&&st.dirty&&state!=='offline')schedule(300)}
 const schedule=ms=>{clearTimeout(pushT);pushT=setTimeout(()=>push(),ms)};

 async function pull(force){
  if(!st||busy)return;if(!force&&Date.now()-lastPull<20000)return;lastPull=Date.now();busy=true;
  try{
   const r=await rpc('sync_pull',{p_token:st.token,p_version:st.version});
   if(!st){}
   else if(!r.ok){if(r.error==='signed_out')lost()}
   else{if(r.username&&(r.username!==st.user||r.name!==st.name)){st.user=r.username;st.name=r.name;keep();LS.set(NAME_KEY,r.name);showHello()}
    if(r.data){st.version=r.version;takeRemote(r.data);keep()}redraw();if(state==='offline')setState('ok')}
  }catch{later()}
  busy=false;if(st&&st.dirty)schedule(300)}

 const MSG={username_taken:'That username is taken. Pick another one — or tap “Sign in” if the account is yours.',
  not_found:'No account with that username.',
  bad_username:'A username is 3–20 English letters or numbers (dots, dashes and underscores are fine), with no spaces.',
  bad_pin:'The PIN must be 6 to 8 digits.',bad_name:'Write a name of up to 40 letters.',
  no_code:'This account has no recovery code yet. On a device that is still signed in, open Account → Change PIN.',
  signed_out:'This device is no longer signed in. Sign in again first.',
  too_big:'Your notes are too large to sync.',bad_data:'Your notes could not be read.'};
 const NET='Could not reach the server. Check your connection and try again.';
 const count=n=>{const c=Object.keys(n).length;return c+' '+(c===1?'company':'companies')};
 function why(r){
  if(r.error==='wrong_pin'||r.error==='wrong_code')return `Wrong ${r.error==='wrong_pin'?'PIN':'recovery code'}. ${r.left} ${r.left===1?'try':'tries'} left before a 15-minute lock.`;
  if(r.error==='locked')return `Too many wrong tries. Try again in ${r.minutes} ${r.minutes===1?'minute':'minutes'}.`;
  return MSG[r.error]||'Something went wrong. Please try again.'}

 /* how: 'signup' {username,name,pin} | 'login' {username,pin} | 'reset' {username,code,pin}
    → {ok,name,msg,recovery?}  (recovery = a new recovery code to show once) */
 async function enter(how,f){
  if(!on)return{ok:false,msg:'Sync is not set up yet.'};
  const call={signup:['sync_signup',{p_username:f.username,p_name:f.name,p_pin:f.pin,p_data:{notes}}],
   login:['sync_login',{p_username:f.username,p_pin:f.pin}],
   reset:['sync_reset_pin',{p_username:f.username,p_code:f.code,p_pin:f.pin}]}[how];
  let r;try{r=await rpc(...call)}catch{return{ok:false,msg:NET}}
  if(!r.ok)return{ok:false,msg:why(r)};
  st={user:r.username,name:r.name,token:r.token,version:r.version,dirty:false};
  let msg='Account created — your notes now sync';
  if(how!=='signup'){
   const remote=remoteNotes(r.data),local=Object.keys(notes).length;
   const add=local&&!same(notes,remote)&&confirm(`This device already has notes for ${count(notes)}.\n\nOK — add them to your account\nCancel — discard them and load only your account's notes`);
   const next=add?merge(notes,remote):remote;
   if(!same(next,remote))st.dirty=true;
   show(next);msg=(how==='reset'?'PIN changed':'Signed in')+` — notes for ${count(next)} loaded`}
  keep();setState('ok');if(st.dirty)schedule(0);
  return{ok:true,name:r.name,msg,recovery:r.recovery}}

 /* small signed-in actions → {ok,msg?,…} */
 async function act(fn,extra){
  if(!st)return{ok:false,msg:MSG.signed_out};
  let r;try{r=await rpc(fn,{p_token:st.token,...extra})}catch{return{ok:false,msg:NET}}
  if(!r.ok){if(r.error==='signed_out')lost();return{ok:false,msg:why(r)}}
  return r}
 const changePin=pin=>act('sync_change_pin',{p_pin:pin});
 const newCode=()=>act('sync_new_recovery');
 async function rename(name){const r=await act('sync_rename',{p_name:name});if(r.ok&&st){st.name=r.name;keep()}return r}

 async function flush(){clearTimeout(pushT);for(let i=0;i<3&&st&&st.dirty;i++){if(busy)await new Promise(r=>setTimeout(r,400));else await push()}return !st||!st.dirty}

 /* returns true when this device is signed out and may be wiped */
 async function signOut(){
  if(!st)return true;
  if(!await flush()&&!confirm('Your latest changes could not be saved to your account.\n\nSign out anyway and lose them?'))return false;
  const t=st.token;st=null;keep();rpc('sync_logout',{p_token:t}).catch(()=>{});return true}

 /* returns true when the server copy is gone (or there was none) */
 async function removeAccount(){
  if(!st)return true;clearTimeout(pushT);
  try{const r=await rpc('sync_delete',{p_token:st.token});if(!r.ok&&r.error!=='signed_out')return false}catch{return false}
  st=null;keep();return true}

 function changed(){if(!st)return;edits++;st.dirty=true;keep();setState('saving');schedule(1200)}

 function init(){
  if(!on)return;
  document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible')pull();else if(st&&st.dirty&&!busy){clearTimeout(pushT);push(true)}});
  addEventListener('focus',()=>pull());
  document.addEventListener('focusout',()=>setTimeout(redraw,600));
  addEventListener('online',()=>pull(true));
  pull(true)}

 return{on,init,changed,enter,signOut,removeAccount,changePin,newCode,rename,user:()=>st&&(st.user||st.name),label}})();
