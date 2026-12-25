'use strict';
/* ---------- Gelijk houden via Google Drive ----------
   Elk toestel leest eerst de stand in Drive, voegt die samen met zijn eigen stand en schrijft pas dan terug.
   `seen` in de back-up telt per toestel welke bewaaracties erin zitten. Een eerder bewaarde stand (BASES) mag alleen
   als vergelijking dienen als de stand in Drive daarop voortbouwt. Zo lijkt gelijktijdig opslaan nooit op verwijderen.
   Koppellink, sleutels, NEVO en dashboardcijfers blijven per toestel. */
const LINK={get:()=>localStorage.getItem('voeding-drive')||'',set:v=>v?localStorage.setItem('voeding-drive',v):localStorage.removeItem('voeding-drive')};
const flag={get d(){return localStorage.getItem('voeding-dirty')==='1'},set d(v){localStorage.setItem('voeding-dirty',v?'1':'0')}};
const devId=()=>{let i=localStorage.getItem('voeding-id');if(!i)localStorage.setItem('voeding-id',i=uid());return i};
const isObj=x=>!!x&&typeof x==='object'&&!Array.isArray(x);
/* Vaste volgorde van velden, zonder zoekcache, zodat gelijke inhoud ook gelijke tekst geeft. */
const canon=x=>x===undefined?'':JSON.stringify(x,(k,v)=>k==='_h'?undefined:isObj(v)?Object.fromEntries(Object.keys(v).sort().map(n=>[n,v[n]])):v);
const same=(a,b)=>a===b||canon(a)===canon(b);
const docsOf=()=>{const o={'state/cfg':S.cfg};for(const c of['foods','days','meals'])for(const[k,v]of Object.entries(S[c]))o[c+'/'+k]=v;return JSON.parse(JSON.stringify(o,(k,v)=>k==='_h'?undefined:v))};
const goodKey=k=>/^(foods|days|meals)\/[\w.-]+$|^state\/cfg$/.test(k);

/* ---------- Samenvoegen ---------- */
/* b = laatste gedeelde stand, l = dit toestel, r = Drive. Hebben beide hetzelfde gewijzigd, dan wint dit toestel. */
function merge3(b,l,r){
  if(same(l,r))return l;
  if(b!==undefined){if(same(l,b))return r;if(same(r,b))return l}
  if(l===undefined)return r;if(r===undefined)return l;
  if(isObj(l)&&isObj(r)){const o={},B=isObj(b)?b:{};for(const k of new Set([...Object.keys(l),...Object.keys(r)])){const v=merge3(B[k],l[k],r[k]);if(v!==undefined)o[k]=v}return o}
  if(Array.isArray(l)&&Array.isArray(r))return mergeList(Array.isArray(b)?b:[],l,r);
  return l;
}
function mergeList(b,l,r){
  const key=x=>isObj(x)&&x.id!=null?'#'+x.id:canon(x),M=a=>new Map(a.map(x=>[key(x),x])),B=M(b),L=M(l),R=M(r),out=[];
  for(const k of new Set([...L.keys(),...R.keys()])){const x=B.get(k),y=L.get(k),z=R.get(k),v=y&&z&&isObj(y)?(x&&same(y,x)?z:y):merge3(x,y,z);if(v!==undefined)out.push(v)}
  return out;
}
/* Een vaste maaltijd die het ene toestel net klaarzette en het andere al had weggehaald, blijft weg. */
const removedRep=(i,own,other,meals)=>{
  const id=i.id?.startsWith('v.')?i.id.split('.')[1]:null;if(!id||!other.ap?.includes(id)||other.items.some(x=>x.id===i.id))return false;
  const n=+i.id.split('.').pop(),p=meals['meals/'+id]&&portion(meals['meals/'+id])[n];return!!p&&p.f===i.f&&p.g===i.g&&i.ta===2;
};
function mergeDay(b,l,r,meals){
  if(same(l,r))return l;
  if(b!==undefined){if(same(l,b))return r;if(same(r,b))return l}
  if(!l||!r)return l||r;
  if((l.src==='cron')!==(r.src==='cron')&&!(b&&b.src==='cron')){const own=l.src==='cron'?r:l;if(own.items.length)return own}
  const o=merge3(b,l,r);
  if(!b)o.items=o.items.filter(i=>!removedRep(i,l,r,meals)&&!removedRep(i,r,l,meals));
  return o;
}
function mergeDocs(B,L,R){
  const o={},all={...R,...L};
  for(const k of new Set([...Object.keys(L),...Object.keys(R)])){
    const b=B[k],l=L[k],r=R[k];let v;
    if(k.startsWith('days/'))v=mergeDay(b,l,r,all);
    else if(k==='state/cfg'){v=merge3(b,l,r);if(l?.plan&&r?.plan&&v&&!same(l.plan,r.plan)&&!(b&&(same(l.plan,b.plan)||same(r.plan,b.plan))))v.plan=(r.plan.at>l.plan.at?r:l).plan;
      /* Een weekmenu is één geheel: het nieuwste telt, met de vinkjes en eigen boodschappen van beide. */
      if(l?.menu&&r?.menu&&v?.menu&&!same(l.menu,r.menu)&&!(b?.menu&&(same(l.menu,b.menu)||same(r.menu,b.menu))))v.menu={...((r.menu.at||0)>(l.menu.at||0)?r:l).menu,xtra:v.menu.xtra,...(same(l.menu.days,r.menu.days)?{chk:v.menu.chk}:{})}}
    else if(same(l,r))v=l;
    else if(b!==undefined&&same(l,b))v=r;else if(b!==undefined&&same(r,b))v=l;else v=l===undefined?r:l;
    if(v!==undefined)o[k]=v;
  }
  /* Een product dat nog in een dag of maaltijd staat, mag niet verdwijnen. */
  for(const[k,v]of Object.entries(o))if(/^(days|meals)\//.test(k))for(const i of v.items||[]){const f='foods/'+i.f;if(!o[f]&&(all[f]||B[f]))o[f]=all[f]||B[f]}
  return o;
}

/* ---------- Bewaarde standen ---------- */
let SY=null;
const loadSY=async()=>SY??=await tx('readonly',o=>o.get('big/sync'))||{on:false,mine:{},bases:[]};
const covers=(a,b)=>Object.keys(b).length>0&&Object.entries(b).every(([k,n])=>(a[k]||0)>=n);
const joinSeen=(a,b)=>{const o={...a};for(const[k,n]of Object.entries(b))o[k]=Math.max(o[k]||0,n);return o};
/* Een back-up van een oude versie heeft geen tellers en kan dus nooit als vergelijking dienen. */
const keepBase=(seen,docs)=>{if(Object.keys(seen).length)SY.bases=[{seen,docs},...SY.bases.filter(x=>!same(x.seen,seen))].slice(0,4)};
const saveSY=()=>tx('readwrite',o=>o.put(SY,'big/sync'));
const resetSync=()=>{SY={on:false,mine:SY?.mine||{},bases:[]};ask=null;lastMerge=0;return saveSY()};
/* Neemt een stand over in het geheugen en in de database, zonder tussenstap. Geeft terug of er iets veranderde. */
function adopt(docs){
  const now=docsOf(),ch=[];
  for(const k of new Set([...Object.keys(now),...Object.keys(docs)]))if(!same(now[k],docs[k]))ch.push([k,docs[k]]);
  if(!ch.length)return false;
  for(const[k,v]of ch){setDoc(k,v===undefined?null:copy(v));tell(k,v===undefined?null:v)}
  tx('readwrite',o=>{for(const[k,v]of ch)v===undefined?o.delete(k):o.put(v,k)}).catch(()=>toast('Opslaan lukte niet. Is het toestel vol?'));
  return true;
}
function setDoc(path,v){
  const[c,id]=path.split('/');
  if(c==='state')S.cfg=path==='state/cfg'&&v!==S.cfg?normCfg(v):v;else if(v===null)delete S[c][id];else S[c][id]=v;
  if(c==='days')useIdx=null;
}
/* Andere tabbladen op hetzelfde toestel. */
const bc='BroadcastChannel'in window?new BroadcastChannel('voeding'):null;
const tell=(k,v)=>bc?.postMessage([k,v===null?null:copy(v)]);
if(bc)bc.onmessage=e=>{setDoc(...e.data);refresh()};

/* ---------- Verbinding ---------- */
let timer=0,sending=false,driveErr='',ask=null,asked=false,lastMerge=0,force=false,stale=false;
function dirty(){flag.d=true;clearTimeout(timer);if(LINK.get())timer=setTimeout(sync,2500)}
async function drive(body,url=LINK.get()){
  let r,j;try{r=await fetch(url,{method:'POST',body:JSON.stringify(body),credentials:'omit',signal:AbortSignal.timeout(90000)})}catch{throw Error('Geen verbinding met Google Drive. De app probeert het later opnieuw.')}
  try{j=await r.json()}catch{throw Error('De koppeling geeft geen goed antwoord. Controleer of bij Wie heeft toegang "Iedereen" staat.')}
  if(!j.ok)throw Error('Google Drive gaf een fout: '+j.error);return j;
}
const backup=(docs=docsOf(),seen)=>JSON.stringify({app:'voeding-app',v:1,at:new Date().toISOString(),...(seen?{seen}:{}),docs});
/* Schrijft de huidige stand. De stand wordt vooraf bewaard: ook als het antwoord wegvalt, weet dit toestel wat er in Drive kan staan. */
async function write(){
  const me=devId();SY.mine={...SY.mine,[me]:(SY.mine[me]||0)+1};const docs=docsOf(),seen=SY.mine;
  keepBase(seen,docs);await saveSY();await drive({action:'save',backup:backup(docs,seen),csv:csv()});localStorage.setItem('voeding-csvdag',today());
}
function readRemote(text){
  if(!text)return null;let o;try{o=JSON.parse(text)}catch{throw Error('De back-up in Drive is niet leesbaar. Er is niets overschreven.')}
  if(o?.app!=='voeding-app'||!o.docs)throw Error('De back-up in Drive is niet leesbaar. Er is niets overschreven.');
  return{at:o.at,seen:isObj(o.seen)?o.seen:{},docs:Object.fromEntries(Object.entries(o.docs).filter(([k])=>goodKey(k)))};
}
const DEFB=()=>({'state/cfg':{...copy(DEF),mi:1}});
/* Is a helemaal terug te vinden in c? Volgorde en instellingen tellen niet mee. */
const inside=(a,c)=>{const m=mergeDocs({},a,c),s=x=>x?.items?{...x,items:[...x.items].sort((p,q)=>canon(p)<canon(q)?-1:1)}:x;return Object.keys(m).every(k=>k==='state/cfg'||same(s(m[k]),s(c[k])))};
async function sync(o={}){
  if(!LINK.get()||sending)return;
  sending=true;flag.d=false;driveState();
  try{
    const run=async lock=>{if(lock===null){flag.d=true;clearTimeout(timer);timer=setTimeout(sync,4000);return}await step(o)};
    if(navigator.locks)await navigator.locks.request('voeding-sync',{ifAvailable:true},run);else await run();
    driveErr='';
  }catch(e){driveErr=e.message;flag.d=true;clearTimeout(timer);timer=setTimeout(sync,120000)}
  sending=false;driveState();
  if(flag.d&&!driveErr&&!ask){clearTimeout(timer);timer=setTimeout(sync,2500)}
}
async function step({quick,choice,user}){
  SY=null;await loadSY();
  /* Bij het wegleggen van de telefoon is er vaak geen tijd om eerst te lezen. */
  if(quick&&SY.on&&!ask&&Date.now()-lastMerge<6e5){await write();return done()}
  const url=LINK.get(),R=readRemote((await drive({action:'load'})).backup);if(LINK.get()!==url)return;
  const L=docsOf(),empty=!Object.keys(L).some(k=>k!=='state/cfg');let M;
  if(!R)M=L;
  else if(choice==='local'||choice==='drive'){await tx('readwrite',s=>s.put({at:new Date().toISOString(),docs:choice==='local'?R.docs:L},'big/oud'));M=choice==='local'?docsOf():R.docs}
  else if(choice==='merge'){await tx('readwrite',s=>s.put({at:new Date().toISOString(),docs:L},'big/oud'));M=mergeDocs(DEFB(),docsOf(),R.docs)}
  else if(SY.on){const b=SY.bases.find(x=>covers(R.seen,x.seen));M=mergeDocs(b?b.docs:{},L,R.docs)}
  else if(empty||inside(L,R.docs))M=mergeDocs(DEFB(),{...L,'state/cfg':merge3(DEFB()['state/cfg'],R.docs['state/cfg'],L['state/cfg'])},R.docs);
  else if(inside(R.docs,L))M=mergeDocs(DEFB(),L,R.docs);
  else{ask={R,L};flag.d=true;if(user||!asked){if(user||!$('#dlg').open&&!typing()){asked=true;askSheet()}}return}
  ask=null;
  const news=adopt(M);
  if(R){SY.mine=joinSeen(SY.mine,R.seen);keepBase(R.seen,R.docs)}
  SY.on=true;lastMerge=Date.now();
  if(news){roll(true);plan();stale=true;refresh();if(!choice)toast('Bijgewerkt vanaf je andere toestel')}
  flag.d=false;clearTimeout(timer);
  if(!R||force||!same(docsOf(),R.docs))await write();else await saveSY();
  force=false;done();
}
const done=()=>localStorage.setItem('voeding-sent',new Date().toISOString());
const typing=()=>/INPUT|SELECT|TEXTAREA/.test(document.activeElement?.tagName);
/* Ververst het scherm pas als je nergens mee bezig bent. */
function refresh(){stale=true;if($('#dlg').open||typing()||busy()||['food','label','plate'].includes(V.v))return;stale=false;render()}
const driveText=()=>!LINK.get()?'Je dagboek staat alleen op dit toestel.':sending?'Gelijkzetten met Google Drive…':driveErr||(ask?'Dit toestel en Google Drive verschillen. Kies eerst welke gegevens je wilt houden.':flag.d?'Je laatste wijzigingen worden zo verstuurd.':localStorage.getItem('voeding-sent')?'Gelijk met Google Drive op '+new Date(localStorage.getItem('voeding-sent')).toLocaleString('nl-NL',{day:'numeric',month:'short',hour:'2-digit',minute:'2-digit'})+'. Je andere gekoppelde toestellen nemen dit over.':'Nog niet gelijkgezet.');
const driveState=()=>{const e=$('#dstate');if(e)e.textContent=driveText()};
function askSheet(){
  const sum=D=>{const own=Object.entries(D).filter(([k,v])=>k.startsWith('days/')&&v.items?.some(i=>i.m!=='cron')).map(([k])=>k.slice(5)).sort(),n=Object.keys(D).filter(k=>k.startsWith('days/')).length,m=Object.keys(D).filter(k=>k.startsWith('meals/')).length;
    return`${n} dagen, waarvan ${own.length} zelf ingevuld${own.length?' (laatste: '+dname(own.at(-1),{day:'numeric',month:'long'}).toLowerCase()+')':''}, en ${m} ${m===1?'maaltijd of recept':'maaltijden en recepten'}`};
  sheet(`<h3>Welke gegevens wil je houden?</h3><p>Dit toestel en Google Drive zijn niet gelijk. Daarna blijven je toestellen vanzelf gelijk.</p><ul class="list"><li class="row" style="padding:10px 0"><span><b>Dit toestel</b><br><small>${sum(ask.L)}</small></span></li><li class="row" style="padding:10px 0"><span><b>Google Drive</b><br><small>${sum(ask.R.docs)}</small></span></li></ul><button class="pri wide" data-a="syncPick" data-id="merge">Samenvoegen</button><button class="wide" data-a="syncPick" data-id="drive">Neem alles uit Google Drive over</button><button class="wide" data-a="syncPick" data-id="local">Houd alleen dit toestel</button><p class="soft sm">Bij Samenvoegen gaat niets verloren. Wat je vervangt, kun je bij Instellingen terughalen.</p>`);
}
/* Zet de stand terug die bij de laatste keuze is vervangen. Geldt daarna op al je toestellen. */
async function undoChoice(){
  const o=await tx('readonly',s=>s.get('big/oud'));if(!o)return toast('Er is geen vorige stand bewaard.');
  await tx('readwrite',s=>s.put({at:new Date().toISOString(),docs:docsOf()},'big/oud'));adopt(o.docs);dirty();render();toast('Vorige stand teruggezet');
}
document.getElementById('dlg').addEventListener('close',()=>{if(stale)setTimeout(refresh,300)});
document.addEventListener('focusout',()=>{if(stale)setTimeout(refresh,300)});
setInterval(()=>{if(document.visibilityState==='visible'&&Date.now()-lastMerge>3e5)sync()},6e4);
