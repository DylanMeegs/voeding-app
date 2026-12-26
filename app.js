'use strict';
/* ---------- Database op dit toestel (IndexedDB) ----------
   Documenten met een pad: foods/ID, days/JJJJ-MM-DD, meals/ID, state/cfg, big/nevo (gaat niet mee in de back-up). */
let idb=null;
const idbOpen=()=>idb??=new Promise((ok,no)=>{const q=indexedDB.open('voeding-app',1);q.onupgradeneeded=()=>q.result.createObjectStore('docs');q.onsuccess=()=>ok(q.result);q.onerror=()=>no(q.error)});
const tx=async(mode,fn)=>{const d=await idbOpen();return new Promise((ok,no)=>{const t=d.transaction('docs',mode),q=fn(t.objectStore('docs'));t.oncomplete=()=>ok(q?.result);t.onerror=t.onabort=()=>no(t.error)})};
const allDocs=async()=>{const[k,v]=await Promise.all([tx('readonly',o=>o.getAllKeys()),tx('readonly',o=>o.getAll())]);return Object.fromEntries(k.map((p,i)=>[p,v[i]]))};
/* ---------- Basis ---------- */
const $=s=>document.querySelector(s);
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const uid=()=>Date.now().toString(36)+Math.random().toString(36).slice(2,7);
const copy=o=>JSON.parse(JSON.stringify(o));
const num=v=>{const s=String(v??'').trim().replace(',','.');if(!s)return null;const n=+s;return Number.isFinite(n)&&n>=0?n:null};
const f=(n,d=1)=>n==null?'':(+(+n).toFixed(d)).toLocaleString('nl-NL',{maximumFractionDigits:d});
const auto=n=>f(n,Math.abs(n)>=100?0:Math.abs(n)>=10?1:2);
const ymd=d=>d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');
const dt=s=>new Date(s+'T12:00');
const plus=(s,n)=>{const d=dt(s);d.setDate(d.getDate()+n);return ymd(d)};
const today=()=>ymd(new Date());
const dname=(s,o={weekday:'long',day:'numeric',month:'long'})=>{const t=today();return s===t?'Vandaag':s===plus(t,-1)?'Gisteren':s===plus(t,1)?'Morgen':dt(s).toLocaleDateString('nl-NL',o)};
const norm=s=>String(s||'').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'');
const sh=(k,v)=>v==null?'?':auto(v*(SK[k].x||1))+' '+SK[k].u;
const cap=s=>s.charAt(0).toUpperCase()+s.slice(1);
/* ---------- Gegevens ---------- */
const S={cfg:{},foods:{},days:{},meals:{}};let BASIS=[],NEVO=[];
const DEF={kcal:2500,meals:[{id:'m1',name:'Ontbijt'},{id:'m2',name:'Lunch'},{id:'m3',name:'Avondeten'},{id:'m4',name:'Tussendoor'}],model:'claude-opus-5-6',spend:{}};
const C=()=>S.cfg;
let useIdx=null,puts=0;
function put(path,v){
  puts++;setDoc(path,v);tell(path,v);
  tx('readwrite',o=>v===null?o.delete(path):o.put(copy(v),path)).catch(()=>toast('Opslaan lukte niet. Is het toestel vol?'));
  dirty();
}
/* Meer documenten in één keer: alles wordt bewaard, of niets. */
function putAll(L){
  if(!L.length)return Promise.resolve();puts++;for(const[k,v]of L){setDoc(k,v);tell(k,v)}dirty();
  return tx('readwrite',o=>{for(const[k,v]of L)o.put(copy(v),k)}).catch(()=>toast('Opslaan lukte niet. Is het toestel vol?'));
}
const saveCfg=()=>put('state/cfg',S.cfg);
const day=d=>S.days[d]||{items:[]};
const saveDay=(d,o)=>put('days/'+d,o);
const food=id=>S.foods[id]||pool().find(x=>x.id===id);
const pool=()=>NEVO.length?BASIS.concat(NEVO):BASIS;
/* Een product dat je gebruikt, wordt een eigen kopie. Zo blijft je dagboek kloppen als de lijst verandert. */
const keep=x=>{if(!S.foods[x.id]||S.foods[x.id].hide){const{hide,t,...r}=copy(x);put('foods/'+x.id,r)}return x.id};
/* De dag waarvoor de doelen gelden. Zonder keuze is dat vandaag; tijdens een proef kan een andere dag een ander doel hebben. */
let goalDay=null;
const onDay=(d,fn)=>{const o=goalDay;goalDay=d;try{return fn()}finally{goalDay=o}};
const goal=k=>{
  const c=C();if(['kcal','prot','fat','carb'].includes(k)&&planOn())return(trialOn(goalDay||today())?c.trial:c.plan)[k];
  if(k==='kcal')return c.kcal;
  if(k==='prot')return c.prot||(c.kg?c.kg*1.8:c.kcal*.2/4);
  if(k==='fat')return c.fat||c.kcal*.3/9;
  if(k==='carb')return c.carb||Math.max(0,(c.kcal-goal('prot')*4-goal('fat')*9)/4);
  const s=SK[k];if(!s.d)return null;
  const p={kcal:goal('kcal'),age:ageNow()||35};
  return c.sex?s.d({...p,sex:c.sex}):Math.max(s.d({...p,sex:'m'}),s.d({...p,sex:'v'}));
};
const limit=k=>SK[k].m?SK[k].m({kcal:goal('kcal')}):null;
/* Optellen. cov = welk deel van de calorieën komt van producten waarvan deze stof bekend is; est = welk deel van de hoeveelheid is geschat. */
function total(items){
  const v={},cv={},es={};let kc=0;
  for(const s of OPP)v[s.k]=0;
  for(const i of items){
    const x=food(i.f);if(!x)continue;const q=i.g/100,e=(x.v.kcal||0)*q;kc+=e;
    for(const{k}of OPP)if(x.v[k]!=null||x.sup){v[k]+=(x.v[k]||0)*q;cv[k]=(cv[k]||0)+e;if(x.e?.[k])es[k]=(es[k]||0)+x.v[k]*q}
  }
  /* Je lichaam maakt vitamine B3 uit eiwit: ongeveer 0,17 mg per gram. */
  v.b3+=v.prot*.17;v.o3=v.epa+v.dha;cv.o3=Math.min(cv.epa||0,cv.dha||0);es.o3=(es.epa||0)+(es.dha||0);
  const cov={},est={};for(const{k}of STOF){cov[k]=kc?(cv[k]||0)/kc:0;est[k]=v[k]?Math.min(1,(es[k]||0)/v[k]):0}
  return{v,cov,est,kc};
}
/* Een dag telt mee als hij volledig lijkt: minstens 800 kcal en 65% van je onderhoud. */
const minDay=()=>Math.max(800,(C().plan?.tdee||0)*.65);
const logged=d=>total(day(d).items).kc>=minDay();
/* Gemiddelde per dag. Vandaag telt niet mee zolang er andere volledige dagen zijn; onvolledige dagen ook niet. */
function period(n){
  const t=today();if(n===1)return avg([t]);
  const l=[];for(let i=1;i<=n;i++){const d=plus(t,-i);if(logged(d))l.push(d)}
  return avg(l.length?l:[t]);
}
function avg(days){
  const items=days.flatMap(d=>day(d).items),t=total(items);
  for(const k in t.v)t.v[k]/=days.length||1;
  return{...t,days,items};
}
/* Wat het scherm Voedingsstoffen laat zien: één regel, één dag of een periode. */
const nutT=()=>V.ni?{...total(V.ni.items),days:[V.nd],items:V.ni.items}:V.nd?avg([V.nd]):period(V.period);
const MINCOV=.6;
function part(k,t){
  if(t.cov[k]<MINCOV)return null;
  const v=t.v[k];if(k==='kcal'){const r=v/goal('kcal');return Math.max(0,1-Math.max(0,Math.abs(r-1)-.1)/.4)}
  const m=limit(k);if(m)return v<=m?1:Math.max(0,2-v/m);
  const d=goal(k);return d?Math.min(1,v/d):null;
}
function scores(t){
  if(!t.kc)return null;
  const out=SCORES.map(s=>{const p=s.k.map(k=>({k,s:part(k,t)})),ok=p.filter(x=>x.s!=null);return{...s,p,v:ok.length&&ok.length>=p.length/2?Math.round(ok.reduce((a,x)=>a+x.s,0)/ok.length*100):null}});
  const m=out.filter(s=>s.main&&s.v!=null);
  return{list:out,all:m.length>2?Math.round(m.reduce((a,s)=>a+s.v,0)/m.length):null};
}
const low1=k=>SK[k].n.replace(/ \(.*/,'').replace(/^IJ|^./,c=>c.toLowerCase());
const word=n=>n==null?'te weinig gegevens':n>=85?'heel goed':n>=70?'goed':n>=50?'kan beter':'laag';
const low=t=>STOF.filter(s=>s.d&&!s.hide&&t.cov[s.k]>=MINCOV&&t.v[s.k]/goal(s.k)<.85).map(s=>({k:s.k,r:t.v[s.k]/goal(s.k)})).sort((a,b)=>a.r-b.r);
const contrib=(k,items)=>{const o={};let sum=0;for(const i of items){const x=food(i.f);if(!x)continue;const g=v=>(x.v[v]||0)*i.g/100,a=k==='o3'?g('epa')+g('dha'):g(k);if(a)o[i.f]=(o[i.f]||0)+a;sum+=a}return Object.entries(o).map(([id,a])=>({x:food(id),a,r:a/sum})).sort((a,b)=>b.a-a.a)};
const valOf=(x,k)=>k==='o3'?(x.v.epa||0)+(x.v.dha||0):x.v[k]||0;
/* Welke gewone producten vullen de meeste tekorten tegelijk aan, per normale portie? */
function addTips(t){
  const L=low(t);if(!L.length)return[];
  const seen=[];
  return BASIS.filter(x=>x.t).map(x=>{const[pn,g]=x.p[0],w=L.map(l=>{const d=goal(l.k),a=valOf(x,l.k)*g/100;return{k:l.k,a,s:Math.min(1-l.r,a/d)}}).filter(o=>o.s>.04).sort((a,b)=>b.s-a.s);
    return{x,pn,g,w,s:w.reduce((a,o)=>a+o.s,0)-(x.v.kcal*g/100)/6000}}).filter(o=>o.w.length).sort((a,b)=>b.s-a.s)
    .filter(o=>{const key=norm(o.x.n).split(/[ ,]/)[0]+'|'+o.w[0].k;const n=seen.filter(z=>z.split('|')[1]===o.w[0].k).length;if(seen.includes(key)||n>0)return false;seen.push(key);return true}).slice(0,5);
}
const lessTips=t=>STOF.filter(s=>s.m&&t.cov[s.k]>=MINCOV&&t.v[s.k]>limit(s.k)*1.05).map(s=>({k:s.k,v:t.v[s.k],m:limit(s.k),top:contrib(s.k,t.items).slice(0,3)}));
const ulTips=t=>t.days.length>2?STOF.filter(s=>s.ul&&!s.nw&&t.v[s.k]>s.ul).map(s=>({k:s.k,v:t.v[s.k],ul:s.ul,top:contrib(s.k,t.items)[0]})):[];
/* ---------- Zoeken en vergelijkbare producten ---------- */
const toks=s=>norm(s).split(/[^a-z0-9%]+/).filter(w=>w.length>2&&!/^(met|van|het|een|zonder|voor|per|and|gram|the)$/.test(w));
function usage(){
  if(useIdx)return useIdx;const o={},from=plus(today(),-120);
  for(const d of Object.keys(S.days).sort())if(d>=from)for(const i of S.days[d].items){const u=o[i.f]??={n:0,m:{}};u.n++;u.m[i.m]=(u.m[i.m]||0)+1;u.g=i.g;u.q=i.q;u.u=i.u;u.d=d}
  return useIdx=o;
}
function search(q,meal){
  const u=usage(),w=norm(q).split(/\s+/).filter(Boolean),own=Object.values(S.foods).filter(x=>!x.hide);
  if(!w.length)return own.filter(x=>u[x.id]&&!x.fav).sort((a,b)=>(u[b.id].m[meal]||0)*3+u[b.id].n-(u[a.id].m[meal]||0)*3-u[a.id].n).slice(0,30);
  const ids=new Set(own.map(x=>x.id)),out=[];
  for(const x of own.concat(pool().filter(x=>!ids.has(x.id)))){
    const n=norm(x.n),h=x._h??=n+' '+norm(x.z)+' '+norm(x.b);if(!w.every(t=>h.includes(t)))continue;
    out.push({x,s:(x.fav?15:0)+(u[x.id]?20+u[x.id].n:0)+(n.startsWith(w[0])?10:0)+(n.split(/[ ,]/).includes(w[0])?6:0)+(ids.has(x.id)?3:0)+(x.id[0]==='u'?2:0)-n.length/20});
  }
  return out.sort((a,b)=>b.s-a.s).slice(0,40).map(o=>o.x);
}
/* Vergelijkbaar product op naam en macro's. */
function similar(name,v,n=6,raw){
  const T=toks(name),out=[];
  for(const x of pool()){
    let s=0;for(const b of new Set(toks(x.n+' '+(x.z||''))))s+=Math.max(0,...T.map(t=>t===b?1:b.length>3&&t.endsWith(b)?.8:b.length>4&&t.startsWith(b)?.5:0));
    if(s<.5)continue;
    const d=v.kcal==null?.5:(Math.abs((v.prot||0)-(x.v.prot||0))/10+Math.abs((v.fat||0)-(x.v.fat||0))/10+Math.abs((v.carb||0)-(x.v.carb||0))/15+Math.abs(v.kcal-(x.v.kcal||0))/100)/2;
    if(d<1.2)out.push({x,s:Math.min(2,s)-d});
  }
  const L=out.sort((a,b)=>b.s-a.s).slice(0,n);return raw?L:L.map(o=>o.x);
}
/* Vult alleen wat ontbreekt en zet er bij dat het een schatting is. */
function fill(x,src,label,all){
  let n=0;x.e??={};
  for(const{k,g}of OPP){
    if(MACRO.includes(k)&&!(['fib','sat','sug','na'].includes(k)&&x.v[k]==null))continue;
    if((x.v[k]!=null&&!(all&&x.e[k]))||src[k]==null)continue;
    let a=src[k];if(g==='vet'&&k!=='chol'&&src.fat>0&&x.v.fat!=null)a*=x.v.fat/src.fat;else if(x.ng&&src.kcal>0&&x.v.kcal>0)a*=x.v.kcal/src.kcal;
    if(k==='sat')a=Math.min(a,x.v.fat??a);if(k==='sug')a=Math.min(a,x.v.carb??a);
    x.v[k]=+a.toPrecision(3);x.e[k]=1;n++;
  }
  if(n)x.es=[...new Set([...(all?[]:x.es||[]),label])];
  return n;
}
const src=x=>(x.id[0]==='u'?'USDA, ':'')+x.s;
const missing=x=>x.sup?0:STOF.filter(s=>(s.g==='vit'||s.g==='min')&&x.v[s.k]==null).length;
const badge=x=>x.e&&Object.keys(x.e).length?'<span class="est">deels geschat</span>':missing(x)>12?'<span class="est">weinig micro’s</span>':'';
/* ---------- Open Food Facts ---------- */
const OFF='https://world.openfoodfacts.org/api/v2/product/',OFFS='https://search.openfoodfacts.org/search';
async function get(url){
  let r;try{r=await fetch(url,{credentials:'omit',signal:AbortSignal.timeout(20000)})}catch{throw Error('Geen verbinding met Open Food Facts. Controleer je internet en probeer het opnieuw.')}
  if(r.status===404)return{};
  if(!r.ok)throw Error(r.status===429?'Even te vaak gezocht bij Open Food Facts. Wacht een minuut.':'Open Food Facts reageert niet goed. Probeer het zo opnieuw.');
  return r.json();
}
function fromOff(p,code){
  const n=p.nutriments||{},E=p.nutriments_estimated||{},v={},g=k=>num(n[k+'_100g']);
  const kc=g('energy-kcal')??(g('energy-kj')??g('energy'))/4.184;if(kc>0||g('energy-kcal')===0||g('energy')===0)v.kcal=+(kc||0).toFixed(1);
  for(const s of OPP)if(s.o){const a=g(s.o[0]);if(a!=null&&a<=100)v[s.k]=+(a*s.o[1]).toPrecision(4)}
  if(v.na==null&&g('salt')!=null)v.na=g('salt')*400;
  const b=(Array.isArray(p.brands)?p.brands:String(p.brands||'').split(',')).map(x=>x.replace(/^\w\w:/,'').replace(/-/g,' ').trim()).filter(Boolean)[0]||'';
  const x={id:'o'+code,bc:String(code),n:String(p.product_name_nl||p.product_name||p.generic_name_nl||'Naamloos product').trim(),b:cap(b),v,e:{},p:[],s:'Open Food Facts',ing:p.ingredients_text_nl||p.ingredients_text||''};
  const q=num(p.serving_quantity);if(q>0&&q<2000)x.p.push(['1 portie',q]);
  if(v.kcal!=null){
    const est={};for(const s of OPP)if(s.o&&E[s.o[0]+'_100g']!=null)est[s.k]=E[s.o[0]+'_100g']*s.o[1];
    /* Lijkt het product sterk op een basisproduct, dan is dat betrouwbaarder dan de schatting uit de ingrediënten. */
    const off=()=>{if(Object.keys(est).length>5)fill(x,{...est,fat:null},'de ingrediënten (Open Food Facts)')},m=similar([x.n,p.generic_name_nl].filter(Boolean).join(' '),v,1,1)[0],cat=(p.categories_tags||[]).slice().reverse().map(c=>CAT[c.replace('en:','')]).find(Boolean),cx=cat&&BASIS.find(b=>b.n===cat);
    if(m?.s>=.6){fill(x,m.x.v,m.x.n);off()}else{off();const y=cx||(m?.s>=.2?m.x:null);if(y)fill(x,y.v,y.n)}
  }
  return x;
}
/* Soort product bij Open Food Facts naar een basisproduct, voor als de naam niets oplevert. */
const CAT=Object.fromEntries(`biscuits=Koek, chocolate chip|biscuits-and-cakes=Koek, chocolate chip|cookies=Koek, chocolate chip|cakes=Koek, chocolate chip|candies=Winegums|chocolates=Melkchocolade|dark-chocolates=Pure chocolade 70%|milk-chocolates=Melkchocolade|chocolate-spreads=Hazelnootpasta|crisps=Chips, naturel|potato-crisps=Chips, naturel|salty-snacks=Chips, naturel|popcorn=Popcorn|breads=Volkorenbrood|wholemeal-breads=Volkorenbrood|white-breads=Witbrood|breakfast-cereals=Muesli|mueslis=Muesli|yogurts=Halfvolle yoghurt|greek-style-yogurts=Griekse yoghurt, vol|fermented-milk-products=Halfvolle yoghurt|fermented-milk-drinks=Karnemelk|drinkable-yogurts=Karnemelk|dairy-drinks=Halfvolle melk|dairy-desserts=Halfvolle yoghurt|milks=Halfvolle melk|cheeses=Goudse kaas 48+|cream-cheeses=Roomkaas|ice-creams=Roomijs, vanille|butters=Roomboter|margarines=Margarine, zacht|plant-based-milk-alternatives=Sojadrink, naturel|soy-based-drinks=Sojadrink, naturel|almond-based-drinks=Amandeldrink|sodas=Cola|energy-drinks=Energydrank|fruit-juices=Appelsap|orange-juices=Sinaasappelsap|beers=Bier, pils|red-wines=Rode wijn|white-wines=Witte wijn|pizzas=Pizza kaas|pastas=Pasta, ongekookt|rices=Witte rijst, ongekookt|sausages=Knakworst|hams=Ham, gekookt|salamis=Salami|chicken-breasts=Kipfilet, vleeswaren|poultries=Kipfilet, rauw|beef=Mager rundergehakt, rauw|salmons=Zalm, rauw|tunas=Tonijn in water|fish-fingers=Vissticks|breaded-fish=Vissticks|soups=Tomatensoep|tomato-sauces=Tomatensaus voor pasta|pasta-sauces=Tomatensaus voor pasta|mayonnaises=Mayonaise|ketchup=Ketchup|hummus=Hummus|peanut-butters=Pindakaas|nuts=Gemengde noten|jams=Jam|honeys=Honing|protein-powders=Whey-eiwitpoeder|canned-legumes=Kikkererwten|frozen-vegetables=Doperwten|french-fries=Ovenfriet|tofu=Tofu`.split('|').map(l=>l.split('=')));
const FIELDS='categories_tags,code,product_name,product_name_nl,generic_name_nl,brands,quantity,serving_quantity,ingredients_text,ingredients_text_nl,nutriments,nutriments_estimated';
const bcKey=c=>String(c).replace(/\D/g,'').replace(/^0+/,'');
async function byCode(code){
  const own=Object.values(S.foods).find(x=>x.bc&&!x.hide&&bcKey(x.bc)===bcKey(code));if(own)return own;
  const r=await get(OFF+encodeURIComponent(code)+'.json?fields='+FIELDS+'&app_name=mijn-voeding');
  return r.product&&r.status!==0?fromOff(r.product,code):null;
}
async function offSearch(q){
  const u=q=>OFFS+'?'+new URLSearchParams({q,page_size:24,langs:'nl,en',fields:'code,product_name,product_name_nl,brands,quantity,nutriments'});
  const c=q.replace(/[^\p{L}\p{N}%.,' -]/gu,' ');
  let r=await get(u(c+' countries:"en:netherlands"'));if(!r.hits?.length)r=await get(u(c));
  const seen=new Set();
  return(r.hits||[]).filter(h=>h.product_name||h.product_name_nl).map(h=>({h,k:h.nutriments?.['energy-kcal_100g']})).filter(({h,k})=>{const id=norm((h.brands||[])[0]+h.product_name+Math.round(k||0));if(seen.has(id))return false;seen.add(id);return true}).sort((a,b)=>(b.k!=null)-(a.k!=null));
}
/* ---------- Gemini (gratis) of Claude ---------- */
const GKEY={get:()=>localStorage.getItem('voeding-gemini')||'',set:v=>v?localStorage.setItem('voeding-gemini',v):localStorage.removeItem('voeding-gemini')};
const hasKey=()=>!!(GKEY.get()||KEY.get()),who=()=>GKEY.get()?'Gemini':'Claude';
const KEY={get:()=>localStorage.getItem('voeding-claude')||'',set:v=>v?localStorage.setItem('voeding-claude',v):localStorage.removeItem('voeding-claude')};
const MODELS={'claude-opus-5-6':['Opus 5.6, nauwkeurigst',4,20],'claude-sonnet-5-6':['Sonnet 5.6, half zo duur',2,10],'claude-haiku-5-5':['Haiku 5.5, bijna gratis en minder nauwkeurig',.1,.5]};
const OBJ=p=>({type:'object',additionalProperties:false,required:Object.keys(p),properties:p}),STR={type:'string'},NUM={type:'number'};
const WAARDEN=OBJ(Object.fromEntries(OPP.map(s=>[s.k,NUM])));
const UITLEG='Sleutels in "waarden", altijd per 100 gram (of 100 ml), koolhydraten zonder vezels: '+OPP.map(s=>`${s.k} = ${s.q||s.n.replace('waarvan ','')+' in '+s.u}`).join('; ')+'.';
const JOBS={
  label:{effort:'low',schema:OBJ({probleem:STR,naam:STR,merk:STR,portie_naam:STR,portie_gram:NUM,ingredienten:STR,waarden:WAARDEN,gelezen:{type:'array',items:{type:'string',enum:OPP.map(s=>s.k)}}}),
    text:'Dit zijn foto’s van een verpakking: de voorkant, de voedingswaardetabel en soms de ingrediënten. Neem de voedingswaarden precies over van het etiket, omgerekend naar 100 gram. Reken zout om naar natrium (zout in gram × 400 = natrium in mg). Zet in "gelezen" de sleutels die echt op het etiket staan. Schat alle andere waarden, zoals vitamines en mineralen, uit het soort product, de ingrediënten en de macro’s. Portie_gram is 0 als er geen portie op staat. Is de voedingswaardetabel niet leesbaar, leg dat dan in één Nederlandse zin uit in "probleem"; laat dat anders leeg. Naam in het Nederlands, zonder merk.'},
  plate:{effort:'medium',schema:OBJ({probleem:STR,gerecht:STR,toelichting:STR,marge_procent:NUM,onderdelen:{type:'array',items:OBJ({naam:STR,gram:NUM,waarden:WAARDEN})}}),
    text:'Schat de voedingswaarde van deze maaltijd uit de foto en/of de beschrijving. Splits hem in de 1 tot 8 onderdelen die er het meest toe doen, met het gegeten gewicht per onderdeel in gram. Reken olie, boter, saus en suiker die je niet ziet maar die gebruikelijk zijn mee; restaurants gebruiken daar meer van dan thuis. Gebruik bord, bestek en verpakking om de grootte te schatten. De beschrijving van de gebruiker gaat voor op wat je denkt te zien. Zet in "toelichting" in één of twee korte Nederlandse zinnen je belangrijkste aannames, en in "marge_procent" hoeveel de calorieën er naar boven of beneden naast kunnen zitten. Is er geen eten te herkennen en is er geen beschrijving, leg dat uit in "probleem"; laat dat anders leeg. Namen in het Nederlands.'},
  micro:{effort:'low',schema:OBJ({probleem:STR,toelichting:STR,waarden:WAARDEN}),
    text:'Schat de ontbrekende voedingswaarden van dit product uit het soort product, de ingrediënten en de bekende waarden. Neem de bekende waarden ongewijzigd over. Zet in "toelichting" in één korte Nederlandse zin waar je de schatting op baseert. Laat "probleem" leeg, tenzij je niet weet wat het is.'}
};
JOBS.sup={effort:'low',schema:OBJ({probleem:STR,naam:STR,merk:STR,dosis:STR,stoffen:{type:'array',items:OBJ({stof:{type:'string',enum:SUPK},hoeveelheid:NUM,eenheid:{type:'string',enum:['g','mg','µg','IE']}})}}),
  text:'Dit zijn foto’s van het etiket van een voedingssupplement. Neem over hoeveel er van elke stof in één dagdosering zit, met precies de eenheid van het etiket. Gebruik bij mineralen de elementaire hoeveelheid als die er staat, niet het gewicht van de verbinding. Zet in "dosis" hoeveel dat is, zoals "2 capsules". Neem alleen stoffen op uit de lijst: '+SUPK.map(k=>k+' = '+(k==='na'?'natrium':SK[k].n)).join('; ')+'. Is het etiket niet leesbaar, leg dat dan in één Nederlandse zin uit in "probleem"; laat dat anders leeg.'};
const example=s=>s.type==='object'?Object.fromEntries(Object.entries(s.properties).map(([k,p])=>[k,example(p)])):s.type==='array'?[s.items.enum?'prot':example(s.items)]:s.type==='number'?0:'';
const prompt=(job,extra)=>JOBS[job].text+'\n\n'+UITLEG+(extra?'\n\n'+extra:'');
const manual=(job,extra)=>prompt(job,extra)+'\n\nAntwoord met alleen JSON in precies deze vorm, zonder uitleg eromheen:\n'+JSON.stringify(example(JOBS[job].schema));
async function claude(job,shots,extra){
  const model=MODELS[C().model]?C().model:DEF.model;let r;
  const body={model,max_tokens:16000,output_config:{effort:JOBS[job].effort,format:{type:'json_schema',schema:JOBS[job].schema}},messages:[{role:'user',content:[...shots.map(s=>({type:'image',source:{type:'base64',media_type:'image/jpeg',data:s.split(',')[1]}})),{type:'text',text:prompt(job,extra)}]}]};
  try{r=await fetch('https://api.anthropic.com/v1/messages',{method:'POST',headers:{'content-type':'application/json','x-api-key':KEY.get(),'anthropic-version':'2026-10-21','anthropic-dangerous-direct-browser-access':'true'},body:JSON.stringify(body),signal:AbortSignal.timeout(180000)})}
  catch{throw Error('Geen verbinding met Claude. Controleer je internet en probeer het opnieuw.')}
  const j=await r.json().catch(()=>({}));
  if(!r.ok){const m=j.error?.message||'';throw Error(r.status===401?'Claude accepteert je sleutel niet. Controleer hem bij Instellingen.':/credit|billing/i.test(m)?'Je tegoed bij Claude is op. Vul het aan in de Claude Console.':r.status===429||r.status===529?'Claude is nu te druk. Probeer het over een minuut opnieuw.':'Claude gaf een fout ('+r.status+'). '+m)}
  const[,pi,po]=MODELS[model],cost=((j.usage?.input_tokens||0)*pi+(j.usage?.output_tokens||0)*po)/1e6,mo=today().slice(0,7);
  C().spend={...C().spend,[mo]:(C().spend?.[mo]||0)+cost};saveCfg();
  if(j.stop_reason!=='end_turn')throw Error(j.stop_reason==='refusal'?'Claude wilde deze vraag niet beantwoorden. Probeer een andere foto of beschrijving.':'Claude gaf geen volledig antwoord. Probeer het nog een keer.');
  return parse(job,(j.content||[]).filter(b=>b.type==='text').pop()?.text);
}
/* Google zet per model een daglimiet op gratis gebruik. Is een model op of druk, dan neemt het volgende het over. */
const GEM=['gemini-3.8-flash','gemini-3.6-flash','gemini-3.5-flash-lite'],GAPI='https://generativelanguage.googleapis.com/v1beta/models';
async function gem(url,body,key=GKEY.get()){
  let r;try{r=await fetch(url,{method:body?'POST':'GET',headers:{'x-goog-api-key':key,...(body?{'content-type':'application/json'}:{})},...(body?{body:JSON.stringify(body)}:{}),signal:AbortSignal.timeout(120000)})}
  catch(e){throw Error(e.name==='TimeoutError'?'Gemini deed er te lang over. Probeer het nog een keer.':'Geen verbinding met Gemini. Controleer je internet en probeer het opnieuw.')}
  const j=await r.json().catch(()=>({}));return{ok:r.ok,status:r.status,j,msg:j.error?.message||''};
}
const badKey=r=>r.status===401||r.status===403||r.status===400&&/API.?key/i.test(r.msg);
async function gemini(job,shots,extra){
  const J=JOBS[job],img=shots.map(s=>({inlineData:{mimeType:'image/jpeg',data:s.split(',')[1]}}));let last;
  const ask=(m,strict)=>gem(GAPI+'/'+m+':generateContent',{contents:[{role:'user',parts:[...img,{text:strict?prompt(job,extra):manual(job,extra)}]}],generationConfig:{maxOutputTokens:16000,responseMimeType:'application/json',...(strict?{responseJsonSchema:J.schema,thinkingConfig:{thinkingLevel:J.effort.toUpperCase()}}:{})}});
  for(const m of GEM){
    let r=await ask(m,true);if(badKey(r))throw Error('Google accepteert je Gemini-sleutel niet. Controleer hem bij Instellingen.');
    if(r.status===400)r=await ask(m,false);
    if(r.ok){
      const c=r.j.candidates?.[0],t=(c?.content?.parts||[]).filter(p=>p.text&&!p.thought).map(p=>p.text).join('');
      if(!t||c.finishReason&&c.finishReason!=='STOP'){last={msg:'leeg'};continue}
      return parse(job,t);
    }
    last=r;if(![404,429,500,503].includes(r.status))break;
  }
  throw Error(last.status===429?'Je gratis limiet bij Gemini is bereikt. Wacht een minuut. Werkt het dan nog niet, dan kan het morgen weer.':last.msg==='leeg'?'Gemini gaf geen volledig antwoord. Probeer een andere foto of beschrijving.':[500,503].includes(last.status)?'Gemini is nu te druk. Probeer het over een minuut opnieuw.':'Gemini gaf een fout ('+last.status+'). '+last.msg);
}
const askAi=(...a)=>GKEY.get()?gemini(...a):claude(...a);
function parse(job,t){
  let o;try{o=JSON.parse(t.slice(t.indexOf('{'),t.lastIndexOf('}')+1))}catch{throw Error('Dit antwoord kan ik niet lezen. Plak het hele antwoord, van { tot en met }.')}
  if(o.probleem)throw Error(o.probleem);if(job==='sup'){if(!Array.isArray(o.stoffen))throw Error('In dit antwoord ontbreken de stoffen. Probeer het nog een keer.');return o}
  const w=x=>x&&typeof x==='object'&&num(x.kcal)!=null;
  if(job==='plate'?!Array.isArray(o.onderdelen)||!o.onderdelen.length||!o.onderdelen.every(i=>w(i.waarden)&&num(i.gram)):!w(o.waarden))throw Error('In dit antwoord ontbreken voedingswaarden. Probeer het nog een keer.');
  return o;
}
const clean=w=>Object.fromEntries(OPP.map(s=>[s.k,num(w[s.k])]).filter(([,v])=>v!=null));
const allEst=v=>Object.fromEntries(Object.keys(v).map(k=>[k,1]));
async function shrink(file,max){
  const b=await createImageBitmap(file,{imageOrientation:'from-image'}),r=Math.min(1,max/Math.max(b.width,b.height)),c=document.createElement('canvas');
  c.width=Math.round(b.width*r);c.height=Math.round(b.height*r);c.getContext('2d').drawImage(b,0,0,c.width,c.height);b.close();return c.toDataURL('image/jpeg',.85);
}
/* ---------- Google Drive (zie ook sync.js) ---------- */
/* Eén regel per dag, voor je health dashboard. Zout in gram; leeg = geen gegevens. Bij bron "cronometer" is de dag overgenomen uit Health Connect: die telt het dashboard daar al. Momenten: zie moments(). De laatste drie kolommen: hoeveel kcal geschat is en waar het totaal waarschijnlijk tussen ligt (zeker.js). */
function csv(){
  const L=STOF.filter(s=>!s.hide),rows=[['datum','bron','momenten','volledig',...L.map(s=>s.k==='kcal'?'kcal':(s.k==='na'?'zout':s.k)+'_'+s.u.replace('µ','u')),'kcal_geschat','kcal_laag','kcal_hoog'].join(',')];
  for(const d of Object.keys(S.days).sort()){if(d>today()||!S.days[d].items.length)continue;const t=total(S.days[d].items),cr=S.days[d].src==='cron'&&S.days[d].items.every(i=>i.m==='cron'),z=kcalRange(S.days[d].items);rows.push([d,cr?'cronometer':'app',S.days[d].src==='cron'?'':'"'+JSON.stringify(moments(d)).replace(/"/g,'""')+'"',t.kc>=minDay()?1:0,...L.map(s=>t.cov[s.k]?+(t.v[s.k]*(s.x||1)).toFixed(3):''),...(cr?['','','']:[z.est,z.lo,z.hi].map(n=>Math.round(n)))].join(','))}
  return rows.join('\n')+'\n';
}
/* Voegt dagen uit Cronometer toe zonder iets te overschrijven wat je zelf hebt ingevuld. */
async function addHistory(text){
  let o;try{o=JSON.parse(text)}catch{}
  if(o?.app!=='voeding-app'||o.type!=='historie'||!o.days||!o.foods)throw Error('Dit is niet het bestand met je historie.');
  const D=Object.entries(o.days).filter(([d,L])=>/^\d{4}-\d\d-\d\d$/.test(d)&&Array.isArray(L)&&(!S.days[d]?.items.length||S.days[d].src==='cron')),F=new Set(D.flatMap(([,L])=>L.map(i=>i.f)));
  await tx('readwrite',s=>{for(const id of F)if(o.foods[id]&&!S.foods[id])s.put(o.foods[id],'foods/'+id);for(const[d,L]of D)if(!S.days[d]?.items.length)s.put({items:L,src:'cron'},'days/'+d)});
  if(o.health)setHealth(o.health);
  await load();plan(!C().plan||C().plan.src==='formule');dirty();return D.length;
}
async function restore(text){
  let o;try{o=JSON.parse(text)}catch{}
  if(o?.type==='historie')return addHistory(text);
  if(o?.app!=='voeding-app'||!o.docs)throw Error('Dit is geen back-up van deze app.');
  await tx('readwrite',s=>{for(const p of['foods','days','meals'])s.delete(IDBKeyRange.bound(p+'/',p+'/\uffff'));for(const[k,v]of Object.entries(o.docs))if(/^(foods|days|meals)\/[\w.-]+$|^state\/cfg$/.test(k))s.put(v,k)});
  await load();dirty();
}
/* ---------- NEVO-bestand (csv of zip) ---------- */
async function unzip(buf){
  const d=new DataView(buf),u=new Uint8Array(buf);let e=buf.byteLength-22;while(e>=0&&d.getUint32(e,true)!==0x06054b50)e--;if(e<0)throw Error('Dit zipbestand kan ik niet openen.');
  let p=d.getUint32(e+16,true);const names=[];
  for(let i=d.getUint16(e+10,true);i--;){
    const m=d.getUint16(p+10,true),cs=d.getUint32(p+20,true),nl=d.getUint16(p+28,true),xl=d.getUint16(p+30,true),cl=d.getUint16(p+32,true),lo=d.getUint32(p+42,true),nm=new TextDecoder().decode(u.subarray(p+46,p+46+nl));names.push(nm);
    if(/\.csv$/i.test(nm)&&!/(detail|nutri|component|refer|recept|recipe)/i.test(nm.split('/').pop())){const s=lo+30+d.getUint16(lo+26,true)+d.getUint16(lo+28,true),raw=u.slice(s,s+cs);return m===0?raw.buffer:new Response(new Blob([raw]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer()}
    p+=46+nl+xl+cl;
  }
  throw Error('In dit zipbestand zit geen csv-bestand met producten. Wel gevonden: '+names.slice(0,5).join(', '));
}
function parseNevo(buf){
  let t;try{t=new TextDecoder('utf-8',{fatal:true}).decode(buf)}catch{t=new TextDecoder('windows-1252').decode(buf)}
  t=t.replace(/^\uFEFF/,'');const head=t.slice(0,t.indexOf('\n')),sep=['|',';','\t',','].sort((a,b)=>head.split(b).length-head.split(a).length)[0];
  const rows=[];let r=[],c='',q=false;
  for(let i=0;i<t.length;i++){const h=t[i];if(q){if(h==='"'){if(t[i+1]==='"'){c+='"';i++}else q=false}else c+=h}else if(h==='"'&&!c)q=true;else if(h===sep){r.push(c);c=''}else if(h==='\n'){r.push(c.replace(/\r$/,''));rows.push(r);r=[];c=''}else c+=h}
  if(c||r.length){r.push(c);rows.push(r)}
  const H=rows.shift().map(x=>x.trim()),code=H.map(x=>x.toUpperCase().replace(/\s*\(.*$/,'').replace(/\s/g,'')),col=(...re)=>{for(const x of re){const i=H.findIndex(h=>x.test(h));if(i>=0)return i}return-1};
  const iN=col(/voedingsmiddelnaam|dutch food name/i,/^productnaam|^naam/i),iC=col(/nevo-?code/i),iS=col(/synoni/i),iQ=col(/hoeveelheid|quantity/i),M=[];
  for(const s of OPP)if(s.c){const i=s.k==='kcal'?H.findIndex(h=>/^ENERC/i.test(h)&&/kcal/i.test(h)||/^ENERCC/i.test(h)):s.c.split('|').map(k=>code.indexOf(k)).find(i=>i>=0)??-1;if(i>=0){
    const u=(/\(([^)]*)\)\s*$/.exec(H[i])||[])[1]?.toLowerCase().replace('μ','µ').replace(/^(ug|mcg)$/,'µg'),want=s.k==='na'?'mg':s.u,W={g:1e6,mg:1e3,'µg':1};M.push([s.k,i,W[u]&&W[want]?W[u]/W[want]:1])}}
  if(iN<0||iC<0||M.length<15)throw Error('Dit lijkt niet op het NEVO-bestand. Ik zoek een csv met NEVO-codes, productnamen en voedingsstoffen.');
  const nr=x=>{const s=String(x??'').trim();return/^(sp|tr)/i.test(s)?0:num(s)};
  const out=rows.filter(r=>r[iN]&&r[iC]).map(r=>{const v={};for(const[k,i,m]of M){const a=nr(r[i]);if(a!=null)v[k]=+(a*m).toPrecision(4)}return{id:'n'+r[iC].trim().replace(/\W/g,''),n:r[iN].trim(),z:iS>=0?r[iS]:'',v,p:[],s:'NEVO-online, RIVM'+(iQ>=0&&/ml/i.test(r[iQ])?' (per 100 ml)':'')}}).filter(x=>x.v.kcal!=null);
  if(out.length<100)throw Error('Ik vond maar '+out.length+' producten in dit bestand. Is dit het volledige NEVO-bestand?');
  return out;
}
/* ---------- Vaste maaltijden ---------- */
const wd=d=>(dt(d).getDay()+6)%7;
const mealIds=d=>{const l=C().meals.filter(m=>!m.off).concat(day(d).extra||[]);for(const i of day(d).items)if(!l.some(m=>m.id===i.m))l.push(C().meals.find(m=>m.id===i.m)||{id:i.m,name:i.m==='cron'?'Uit Cronometer':'Overig'});return l};
const mName=(d,id)=>mealIds(d).find(m=>m.id===id)?.name||C().meals.find(m=>m.id===id)?.name||'Maaltijd';
const repOn=(m,d)=>m.rep?.on&&m.rep.from<=d&&m.rep.days.includes(wd(d));
const slot=id=>C().meals.some(m=>m.id===id&&!m.off)?id:C().meals.find(m=>!m.off).id;
function applyRep(d){
  const L=Object.entries(S.meals).filter(([id,m])=>repOn(m,d)&&!(day(d).ap||[]).includes(id));if(!L.length)return 0;
  const o=copy(day(d));o.ap??=[];
  for(const[id,m]of L){o.ap.push(id);const r='v.'+id+'.'+d;let k=0;for(const i of portion(m)){const n={...i,id:r+'.'+k++,m:slot(m.rep.meal),...(m.solo?{}:{r,rn:m.name,ri:id})},t=isIntra(mealOf(d,n.m))?'':m.rep.t||usualT(n.m);setT(n,t,2);o.items.push(n)}}
  saveDay(d,o);return L.length;
}
/* Eén portie van een maaltijd of recept. */
const portion=m=>{const n=m.por>0?m.por:1;return m.items.map(i=>({...i,g:+(i.g/n).toFixed(2),...(i.u?{q:+(i.q/n).toFixed(3)}:{})}))};
let lastDay='';
function roll(again){
  const t=today();if(lastDay===t&&!again)return;if(S.days[t]&&localStorage.getItem('voeding-csvdag')!==t){force=true;dirty()}
  const from=Object.values(S.meals).filter(m=>m.rep?.on).map(m=>m.rep.from).sort()[0];
  if(from)for(let d=[from,plus(t,-60)].sort().pop();d<=t;d=plus(d,1))applyRep(d);
  if(lastDay&&V.date===lastDay)V.date=t;const ch=lastDay;lastDay=t;plan();if(ch&&ch!==t)render();
}
/* ---------- Schermen ---------- */
const V={v:'home',date:today(),period:7,q:'',meal:'',tab:'meals'};
const ICO={bin:'<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v5M14 11v5"/>',scan:'<path d="M4 8V5h3M17 5h3v3M20 16v3h-3M7 19H4v-3M8 9v6M12 9v6M16 9v6"/>',cam:'<path d="M4 8h3l2-3h6l2 3h3v11H4z"/><circle cx="12" cy="13" r="3.5"/>',plus:'<path d="M12 5v14M5 12h14"/>',flash:'<path d="M13 3L5 14h6l-1 7 8-11h-6z"/>'};
const svg=n=>`<svg viewBox="0 0 24 24" aria-hidden="true">${ICO[n]}</svg>`;
/* Kleur van een balk: ok (goed), mid (kan beter), bad (let op) of leeg (grijs: nog bezig, onvolledig of te weinig bekend).
   Zolang een dag loopt, is te weinig nog geen probleem en te veel wel. */
const toneScore=n=>n==null?'':n>=70?'ok':n>=50?'mid':'bad';
const tonePlan=(k,v,open)=>{const r=v/goal(k);if(r<1&&open)return r>=.9?'ok':'';if(k==='prot')return r>=.9?'ok':r>=.7?'mid':'bad';const[a,b]=k==='kcal'?[.1,.25]:[.2,.5],d=Math.abs(r-1);return d<=a?'ok':d<=b?'mid':'bad'};
/* Eén dag boven de veilige bovengrens is geen ramp, een gemiddelde erboven wel. */
const overUl=(k,t)=>{const s=SK[k];return s.ul&&!s.nw&&t.v[k]>s.ul};
function toneNut(k,t,open){
  const s=SK[k],v=t.v[k],m=limit(k),unk=t.cov[k]<MINCOV;
  if(['kcal','prot','carb','fat'].includes(k))return tonePlan(k,v,open);
  if(m){const r=v/m;return r>1.25?'bad':r>1.05?'mid':open||unk?'':'ok'}
  if(overUl(k,t))return t.days?.length>2?'bad':'mid';
  const r=v/goal(k);return r>=.85?'ok':open||unk?'':r>=.5?'mid':'bad';
}
/* Een score telt onbekende stoffen niet mee. Laat dat zien, anders lijkt 100 volledig. */
const scoreGap=s=>{const n=s.p.filter(p=>p.s==null).length;return n?` <span class="soft sm">${n} ${n===1?'stof':'stoffen'} onbekend</span>`:''};
/* Is meer dan een derde onbekend, dan blijft de balk grijs, ook bij een hoge score. */
const toneGoal=(s,open)=>s.v==null||s.p.filter(p=>p.s==null).length>s.p.length/3||open&&s.v<70?'':toneScore(s.v);
const openDays=t=>t.days.some(d=>d>=today()||!logged(d));
const KLEUR='<p class="soft sm key"><span><i class="ok"></i>goed</span><span><i class="mid"></i>kan beter</span><span><i class="bad"></i>let op</span><span><i></i>nog bezig of onbekend</span></p>';
const bar=(r,tone='')=>`<span class="bar"><i class="${tone}" style="width:${Math.min(100,Math.max(0,r*100||0)).toFixed(1)}%"></i></span>`;
const macros=(v,open)=>`<div class="mac">${['prot','carb','fat'].map(k=>`<button data-a="mac" data-k="${k}" aria-label="${SK[k].n}: ${f(v[k],0)} van ${f(goal(k),0)} gram. Bekijk waar het uit komt."><span>${SK[k].n}</span><b>${f(v[k],0)}</b> <span style="display:inline">/ ${f(goal(k),0)} g</span>${bar(v[k]/goal(k),tonePlan(k,v[k],open))}</button>`).join('')}</div>`;
const left=v=>{const r=Math.round(goal('kcal')-v);return r>=0?`nog ${f(r,0)} kcal`:`${f(-r,0)} kcal boven je doel`};
const back=(t,extra='')=>`<div class="top"><button class="bare" data-a="back" aria-label="Terug">←</button><h1>${t}</h1>${extra}</div>`;
const amtText=i=>i.u?`${f(i.q,2)} × ${esc(i.u.replace(/^1 /,''))}${food(i.f)?.ng?'':` (${f(i.g,0)} g)`}`:`${f(i.g)} g`;
/* Hoeveelheid van een regel in zijn eigen eenheid lezen en wijzigen. */
const qOf=i=>String(+(+(i.u?i.q:i.g)).toFixed(2)).replace('.',',');
const setQ=(i,a)=>{if(!(a>0&&i.g>0))return;if(i.u){const per=i.g/i.q;i.q=a;i.g=+(per*a).toFixed(2)}else i.g=a};
const unitOf=i=>i.u?esc(i.u.replace(/^1 /,'')):'gram';
const kcalOf=i=>(food(i.f)?.v.kcal||0)*i.g/100;
const fItem=(x,a,extra='')=>`<li><button class="item" data-a="${a}" data-id="${esc(x.id)}" ${extra}><span><b>${x.fav?'★ ':''}${esc(x.n)}</b><small>${[x.b&&esc(x.b),x.s&&!x.b&&x.id[0]!=='u'?esc(x.s.split(',')[0]):'',x.v.prot!=null?f(x.v.prot,0)+' g eiwit':''].filter(Boolean).join(' · ')} ${badge(x)}</small></span><span><span class="num">${f(x.v.kcal,0)}</span><small class="soft sm r">per ${x.ng?'portie':'100 g'}</small></span></button></li>`;
const VIEW={
cmp:()=>cmpView(),
home(){
  const t=total(day(today()).items),c=C();
  let h=`<div class="hero"><div class="top"><h1 style="font-size:26px">Vandaag</h1><button class="bare" data-a="go" data-id="settings">Instellingen</button></div><div class="big">${f(t.v.kcal,0)}<span style="font-size:24px"> / ${f(goal('kcal'),0)} kcal</span></div><p>${left(t.v.kcal)}</p>${macros(t.v,true)}<div class="go"><button data-a="add">Eten toevoegen</button><button data-a="scan">Scan barcode</button></div></div>`;
  h+=trialCard()+restCard()+menuCard()+planCard()+weekCard()+reportCard()+cmpCard(cmpDays().find(d=>d<today())||cmpDays()[0]);
  if(!c.setup)h+=`<div class="note" style="margin-top:16px">Vul eerst je geboortedatum${weight()?'':', gewicht'} en geslacht in. Daarna rekent de app je calorieën en macro’s uit.<br><button data-a="go" data-id="settings">Invullen</button></div>`;
  else if(!LINK.get())h+=`<div class="note" style="margin-top:16px">Je dagboek staat nu alleen op dit toestel. Met Google Drive krijg je een back-up en komen je gewicht en vetpercentage vanzelf binnen.<br><button data-a="go" data-id="settings">Google Drive aanzetten</button></div>`;
  if(ask)h+=`<div class="note" style="margin-top:16px">Dit toestel en Google Drive verschillen. Kies welke gegevens je wilt houden, dan blijven je toestellen daarna vanzelf gelijk.<br><button data-a="sendNow">Kiezen</button></div>`;
  if(LINK.get()&&localStorage.getItem('voeding-oud')==='1')h+=`<div class="note" style="margin-top:16px">Je script in Drive is nog de oude versie. Met de nieuwe zie je hier ook wat er in Cronometer staat.<br><button data-a="newScript">Script bijwerken</button></div>`;
  const p=period(V.period),sc=scores(p);
  h+=`<h2>Hoe goed eet je?</h2><div class="chips" role="group" aria-label="Periode">${[[1,'Vandaag'],[7,'7 dagen'],[30,'30 dagen'],[90,'90 dagen']].map(([n,l])=>`<button data-a="period" data-n="${n}" aria-pressed="${V.period===n}">${l}</button>`).join('')}</div>`;
  if(!sc)return h+'<p class="soft" style="margin-top:14px">Zodra je eten invult, zie je hier je scores, je tekorten en tips.</p>';
  const real=p.days.length>1||p.days[0]!==today();
  h+=`<div class="score"><div class="big">${sc.all??'–'}</div><p><b>${cap(word(sc.all))}</b><br><span class="soft sm">van de 100. ${V.period===1||!real?'Alleen vandaag, dus nog niet volledig.':`Gemiddeld over ${p.days.length} volledig ingevulde ${p.days.length===1?'dag':'dagen'}, zonder vandaag.`}</span></p></div>`;
  const row=s=>`<button class="sc" data-a="score" data-id="${s.id}"><span>${s.n}${scoreGap(s)}</span><span class="num">${s.v??'?'}</span>${bar((s.v||0)/100,toneGoal(s,openDays(p)))}</button>`;
  h+=KLEUR+sc.list.filter(s=>s.main).map(row).join('')+`<div class="tools" style="margin-top:8px"><button data-a="nuts">Alle voedingsstoffen</button><button data-a="week">Weekrapport</button></div><h2>Per doel</h2>`+sc.list.filter(s=>!s.main).map(row).join('');
  const A=addTips(p),L=lessTips(p),U=ulTips(p),lo=low(p);
  h+=`<h2>Tips voor je voeding</h2>`;
  if(lo.length)h+=`<p style="margin-bottom:10px">Hier zit je het verst onder de aanbeveling: ${lo.slice(0,3).map(l=>`${low1(l.k)} (${f(l.r*100,0)}%)`).join(', ').replace(/, ([^,]*)$/,' en $1')}.</p>`;
  h+=A.map(o=>`<div class="tip"><b>Meer: ${esc(o.x.n)}</b><span class="sm">${esc(o.pn)} (${f(o.g,0)} g) geeft ${o.w.filter((w,i)=>!i||w.a/goal(w.k)>=.1).slice(0,3).map(w=>{const p=w.a/goal(w.k);return(p>1.5?'meer dan genoeg ':f(p*100,0)+'% van je ')+low1(w.k)}).join(', ')}.</span></div>`).join('');
  h+=L.map(o=>`<div class="tip"><b>Minder: ${SK[o.k].n.replace('waarvan ','').toLowerCase()==='verzadigd'?'verzadigd vet':SK[o.k].n.toLowerCase()}</b><span class="sm">Je zit op ${sh(o.k,o.v)} per dag en de grens is ${sh(o.k,o.m)}. Het meeste komt uit ${o.top.map(x=>`${esc(x.x.n)} (${f(x.r*100,0)}%)`).join(', ')}.</span></div>`).join('');
  h+=U.map(o=>`<div class="tip"><b>Let op: veel ${SK[o.k].n.toLowerCase()}</b><span class="sm">Gemiddeld ${sh(o.k,o.v)} per dag, boven de veilige bovengrens van ${sh(o.k,o.ul)}. Vooral uit ${esc(o.top?.x.n)}.</span></div>`).join('');
  if(!A.length&&!L.length&&!U.length)h+='<p class="soft">Geen duidelijke tekorten of overschotten in deze periode.</p>';
  if(lo.some(l=>l.k==='d'))h+='<p class="soft sm" style="margin-top:8px">Vitamine D maak je vooral zelf aan door zon. Uit eten alleen haalt bijna niemand genoeg.</p>';
  h+=`<h2>Calorieën per dag</h2>${chart()}`;
  return h+'<p class="soft sm" style="margin-top:20px">De scores en doelgroepen zijn een eigen berekening op basis van de aanbevelingen van het Voedingscentrum. Het is geen medisch advies.</p>';
},
diary(){
  const d=V.date,o=day(d),t=total(o.items);
  let h=`<div class="dn"><button data-a="date" data-n="-1" aria-label="Vorige dag">‹</button><button data-a="pickDate">${cap(dname(d,{weekday:'short',day:'numeric',month:'short'}))}</button><button data-a="date" data-n="1" aria-label="Volgende dag">›</button></div>
  <div class="sum"><div class="row"><span class="num g" style="text-align:left">${f(t.v.kcal,0)} / ${f(goal('kcal'),0)} kcal</span><span class="soft sm">${left(t.v.kcal)}</span></div>${bar(t.v.kcal/goal('kcal'),tonePlan('kcal',t.v.kcal,d>=today()||!logged(d)))}${macros(t.v,d>=today()||!logged(d))}${zekerLine(o.items,d)}</div>${o.items.length&&d<=today()?`<button class="wide" style="margin-top:14px" data-a="report" data-id="${d}">Dagrapport</button>`:''}`;
  const rest=Object.entries(S.meals).filter(([id,m])=>repOn(m,d)&&!(o.ap||[]).includes(id));
  if(rest.length&&d>today())h+=`<div class="note" style="margin-top:14px">Vaste maaltijden komen op de dag zelf vanzelf in je dagboek.<br><button data-a="rep">Nu al invullen</button></div>`;
  for(const m of mealIds(d)){
    const L=o.items.filter(i=>i.m===m.id),k=L.reduce((a,i)=>a+kcalOf(i),0);
    h+=`<section class="meal" data-m="${esc(m.id)}"><header><h3>${esc(m.name)}</h3>${timeBtn(m,L)}${L.length?`<button class="num mk" data-a="mealNuts" data-id="${esc(m.id)}" aria-label="Voedingswaarden van ${esc(m.name)}, ${f(k,0)} kcal">${f(k,0)}</button>`:''}<button class="bare" data-a="mealMenu" data-id="${m.id}" aria-label="Meer voor ${esc(m.name)}">⋯</button><button data-a="add" data-id="${m.id}" aria-label="Toevoegen aan ${esc(m.name)}">+</button></header>${L.length?`<ul class="list" style="margin-top:6px">${L.map((i,n)=>{if(i.r){if(L.findIndex(z=>z.r===i.r)!==n)return'';const G=L.filter(z=>z.r===i.r);return swRow('r:'+i.r,i.rn,`<button class="item" data-a="group" data-id="${i.r}"><span><b>${esc(i.rn)}</b><small>${G.length} ${G.length===1?'product':'producten'}: ${esc(G.map(z=>food(z.f)?.n||'?').join(', ')).slice(0,90)}</small></span><span class="num">${f(G.reduce((a,z)=>a+kcalOf(z),0),0)}</span></button>`)}const x=food(i.f);return swRow('i:'+i.id,x?.n||'Verwijderd product',`<button class="item" data-a="entry" data-id="${i.id}"><span><b>${esc(x?.n||'Verwijderd product')}</b><small>${i.t&&timesOf(L).length>1?i.t+' · ':''}${amtText(i)}${x?.b?' · '+esc(x.b):''}</small></span><span class="num">${f(kcalOf(i),0)}</span></button>`)}).join('')}</ul>`:''}</section>`;
  }
  if(d>=today())h+=restCard(d);
  h+=gestureHint(o)+cmpCard(d);
  return h+`<div class="tools" style="margin-top:28px"><button data-a="nuts" data-d="1">Alle voedingsstoffen</button><button data-a="copyDay">Dag kopiëren</button><button data-a="extra">Extra maaltijd</button>${o.items.length?'<button class="warn" data-a="clearDay">Dag leegmaken</button>':''}</div>`;
},
add(){
  const tpl=V.tpl&&S.meals[V.tpl];
  return back(tpl?esc(tpl.name):V.grp?'Bij '+esc(V.grp.rn):'Toevoegen')+`${tpl||V.grp?'':`<div class="two">${placeHtml()}</div>`}
  <div class="grid4" style="margin:12px 0"><button data-a="scan">${svg('scan')}Scan barcode</button><button data-a="go" data-id="plate">${svg('cam')}Foto van je bord</button><button data-a="newFood">${svg('plus')}Nieuw product</button><button data-a="quick">${svg('flash')}Snel invullen</button></div>
  <form data-s="off"><input id="q" type="search" enterkeyhint="search" autocomplete="off" placeholder="Zoek een product" aria-label="Zoek een product" value="${esc(V.q)}"></form>${tpl||V.grp?'':'<button class="wide" style="margin-top:12px" data-a="grof">Uit eten of feestje: grof schatten</button>'}<div id="res">${results()}</div>`;
},
foods(){
  return`<div class="top"><h1>Producten</h1><button data-a="newAsk">Nieuw</button></div><form data-s="off"><input id="q" type="search" enterkeyhint="search" autocomplete="off" placeholder="Zoek in producten, maaltijden en dagboek" aria-label="Zoek in producten, maaltijden en dagboek" value="${esc(V.q)}"></form><div id="res">${results()}</div>`;
},
nuts(){
  const t=nutT();
  let h=back('Voedingsstoffen')+`<p class="soft">${V.ni?'<b>'+esc(V.ni.n)+'</b>, '+f(t.v.kcal,0)+' kcal. De percentages zijn van je dagdoel':V.nd?cap(dname(V.nd)):V.period===1?'Vandaag':`Gemiddeld per dag over ${t.days.length} ${t.days.length===1?'dag':'dagen'}`}. Tik op een stof om te zien waar hij uit komt.</p>`+KLEUR;
  for(const g in GROEP)h+=`<h2>${GROEP[g]}</h2>`+STOF.filter(s=>s.g===g&&!s.hide).map(s=>{const k=s.k,d=['kcal','carb','fat','prot'].includes(k)?goal(k):s.d?goal(k):null,m=limit(k),v=t.v[k],cv=t.cov[k];
    const none=!t.kc||cv<.05;const over=m&&v>m*1.05;
    return`<button class="nut" data-a="nut" data-id="${k}"><b>${s.n}</b><span>${none?'geen gegevens':`${sh(k,v)}${d?` · <b>${f(v/d*100,0)}%</b>`:m?` · ${over?'boven':v>m*.97?'rond':'onder'} ${sh(k,m)}`:''}`}</span>${(d||m)&&!none?bar(v/(d||m),toneNut(k,t,!!V.ni||openDays(t))):''}${!none&&overUl(k,t)?`<small class="sm">Boven de veilige bovengrens van ${sh(k,s.ul)} per dag.</small>`:''}${!none&&cv<.9?`<small class="sm">Bekend voor ${f(cv*100,0)}% van je calorieën, dus waarschijnlijk hoger.</small>`:''}</button>`}).join('');
  return h;
},
food(){
  const x=V.d,per=V.per,q=per?per/100:1,inp=s=>`<label for="v_${s.k}">${s.k==='kcal'?'Calorieën':s.n} (${s.u})</label><input id="v_${s.k}" inputmode="decimal" data-c="val" data-k="${s.k}" class="${x.e?.[s.k]?'e':''}" value="${x.v[s.k]==null?'':String(+(x.v[s.k]*q*(s.x||1)).toPrecision(4)).replace('.',',')}">`;
  const est=Object.keys(x.e||{}).length;
  return back(S.foods[x.id]?'Product wijzigen':'Nieuw product')+`<div class="stack">
  ${V.msg?`<p class="note">${esc(V.msg)}</p>`:''}
  <button class="wide" data-a="labelFor">${svg('cam').replace('<svg','<svg style="width:20px;height:20px;fill:none;stroke:currentColor;stroke-width:2;vertical-align:-4px;margin-right:8px"')}Invullen met foto’s van het etiket</button>
  <label>Naam<input data-c="fld" data-k="n" value="${esc(x.n)}"></label>
  <div class="two"><label>Merk<input data-c="fld" data-k="b" value="${esc(x.b)}"></label><label>Barcode<input inputmode="numeric" data-c="fld" data-k="bc" value="${esc(x.bc)}"></label></div>
  ${porRows(x)}
  <label>Waarden hieronder gelden<select data-c="per"><option value="0">${x.ng?'per portie':'per 100 gram of ml'}</option>${!x.ng&&x.p[0]?.[1]?`<option value="${x.p[0][1]}" ${per?'selected':''}>per portie (${f(x.p[0][1])} g)</option>`:''}</select></label>
  <div class="vals">${STOF.filter(s=>MACRO.includes(s.k)).map(inp).join('')}</div>
  <div class="note"><b>Vitamines en mineralen</b><p class="sm">${est?`${est} waarden zijn geschat op basis van ${esc((x.es||['een vergelijkbaar product']).join(' en '))}. Ze staan met een stippellijn en grijs.`:missing(x)>5?'Nog niet bekend. Laat ze invullen vanuit een vergelijkbaar product.':'Ingevuld.'}</p><div class="tools"><button data-a="like">Kies vergelijkbaar product</button>${hasKey()?`<button data-a="micro">Laat ${who()} schatten</button>`:''}</div></div>
  <details ${V.open?'open':''}><summary>Alle waarden bekijken en wijzigen</summary><div class="vals">${OPP.filter(s=>!MACRO.includes(s.k)).map(inp).join('')}</div></details>
  <p class="soft sm">${x.s?'Bron: '+esc(src(x))+'.':''}${x.ing?' Ingrediënten: '+esc(x.ing):''}</p>
  <div id="chk">${checkHtml(x)}</div>${isSup(x)?'<button class="wide" data-a="supEdit">Invullen als supplement, per dosis</button>':''}
  <button class="pri wide" data-a="saveFood">${V.after?'Opslaan en toevoegen':'Opslaan'}</button>${S.foods[x.id]?'<button class="wide warn" data-a="hideFood">Uit mijn producten halen</button>':''}</div>`;
},
label(){return back('Etiket fotograferen')+`<p>${who()} leest de foto’s, vult de voedingswaarden in en schat de vitamines en mineralen. Je kunt alles daarna nog aanpassen.</p>
  <div class="shots" style="margin:14px 0">${[['Voorkant','front'],['Voedings-waarden','table'],['Ingrediënten (mag leeg)','ingr']].map(([l,k])=>shot(k,l)).join('')}</div>${askBox('label',V.sh.table||V.sh.front)}`},
plate(){return back('Foto van je bord')+`<p>${who()} schat wat je eet en hoeveel. Vertel erbij wat je weet, dan wordt de schatting beter.</p>
  <div class="shots" style="margin:14px 0">${shot('p1','Foto van je eten')}${shot('p2','Tweede foto (mag leeg)')}</div>
  <label>Beschrijving<textarea id="desc" rows="3" data-c="desc" placeholder="Bijvoorbeeld: pasta carbonara in een restaurant, bord bijna leeg gegeten">${esc(V.desc)}</textarea></label><div style="margin-top:14px">${askBox('plate',V.sh.p1||V.desc)}</div>`},
settings(){
  const c=C(),mo=c.spend?.[today().slice(0,7)]||0;
  return back('Instellingen')+`<div class="stack"><h2 style="margin-top:8px">Jouw doelen</h2>
  <div class="two"><label>Geboortedatum<input type="date" data-c="dob" max="${today()}" value="${c.dob||''}"></label><label>Geslacht<select data-c="cfg" data-k="sex"><option value="">Kies</option><option value="m" ${c.sex==='m'?'selected':''}>Man</option><option value="v" ${c.sex==='v'?'selected':''}>Vrouw</option></select></label></div>
  ${recent('weight',7)!=null?`<p>Gewicht ${f(weight(),1)} kg${recent('body_fat',14)!=null?` en vetpercentage ${f(fatPct(),1)}%`:''}, uit je health dashboard (tot en met ${stamp()}).</p>`:`<div class="two">${cfgIn('kg','Gewicht (kg)')}${cfgIn('bf','Vetpercentage')}</div><p class="soft sm">Koppel hieronder je Google Drive, dan komen gewicht en vetpercentage vanzelf uit je health dashboard.</p>`}
  ${healthErr?`<p class="sm">${esc(healthErr)}</p>`:''}
  ${c.phase==='self'?`<div class="two">${cfgIn('kcal','Calorieën per dag')}</div><div class="mac" style="margin-top:4px">${['prot','carb','fat'].map(k=>cfgIn(k,SK[k].n+' (g)',f(goal(k),0))).join('')}</div>`:c.plan?`<p>Doel: ${FASE[c.plan.ph]} op ${f(goal('kcal'),0)} kcal, met ${f(goal('prot'),0)} g eiwit, ${f(goal('carb'),0)} g koolhydraten en ${f(goal('fat'),0)} g vet.</p>`:''}
  <button class="wide" data-a="go" data-id="plan">Doel en advies bekijken</button>
  <h2>Maaltijden op een dag</h2><ul class="list">${c.meals.filter(m=>!m.off).map((m,i,a)=>`<li class="row" style="padding:6px 0"><input class="g" aria-label="Naam" data-c="mealName" data-id="${m.id}" value="${esc(m.name)}"><button data-a="mealUp" data-id="${m.id}" ${i?'':'disabled'} aria-label="Omhoog">↑</button><button data-a="mealOff" data-id="${m.id}" ${a.length>1?'':'disabled'} aria-label="Verwijderen">×</button></li>`).join('')}</ul><button class="wide" data-a="mealNew">Maaltijd erbij</button>
  <h2>Foto’s laten schatten</h2>${GKEY.get()?'<p>Gemini staat aan. Dat is gratis, met een limiet per dag. Je sleutel blijft op dit toestel.</p><button class="wide" data-a="gkeyDel">Gemini-sleutel verwijderen</button>':`<p>Met een gratis sleutel van Google leest Gemini je etiketten en schat het wat er op je bord ligt.</p><ol class="steps"><li>Open <a href="https://aistudio.google.com/apikey" target="_blank" rel="noopener">Google AI Studio</a> en log in met je Google-account.</li><li>Tik op Create API key en kopieer de sleutel. Zet geen betaling aan, dan blijft het gratis.</li><li>Plak de sleutel hieronder. Hij blijft op dit toestel en gaat niet mee in de back-up.</li></ol><label>Gemini-sleutel<input id="gkey" type="password" autocomplete="off"></label><p id="gmsg" class="sm" role="status"></p><button class="pri wide" data-a="gkeySet">Sleutel controleren en bewaren</button>`}
  <details><summary>Liever Claude, met een betaalde sleutel</summary>${KEY.get()?`<p>Je sleutel staat op dit toestel. Deze maand gebruikt: ongeveer $${f(mo,2)}.${GKEY.get()?' Zolang Gemini aanstaat, gebruikt de app Gemini.':''}</p><button class="wide" style="margin-top:10px" data-a="keyDel">Claude-sleutel verwijderen</button>`:`<p>Een Claude-abonnement telt hier niet. Je betaalt per foto via de <a href="https://platform.claude.com/settings/keys" target="_blank" rel="noopener">Claude Console</a>.</p><label style="margin-top:10px">API-sleutel<input id="key" type="password" autocomplete="off" placeholder="sk-ant-…"></label><p id="kmsg" class="sm" role="status"></p><button class="wide" data-a="keySet">Sleutel bewaren</button>`}
  <label style="margin-top:10px">Model<select data-c="cfg" data-k="model">${Object.entries(MODELS).map(([k,m])=>`<option value="${k}" ${k===c.model?'selected':''}>${m[0]}</option>`).join('')}</select></label></details>
  <h2>Nederlandse productentabel (NEVO)</h2><p>${NEVO.length?`${f(NEVO.length,0)} producten uit NEVO-online (RIVM) staan in de app.`:'De app heeft zelf '+BASIS.length+' basisproducten uit een Amerikaanse tabel. Met het gratis NEVO-bestand van het RIVM komen er ruim 2000 Nederlandse producten bij, ook met jodium.'}</p>
  ${NEVO.length?'':'<ol class="steps"><li>Vraag het bestand aan bij <a href="https://www.rivm.nl/en/dutch-food-composition-database/nevo-online-request-dataset" target="_blank" rel="noopener">het RIVM</a> en ga akkoord met de voorwaarden.</li><li>Kies het gedownloade bestand hieronder. Zip en csv werken allebei.</li></ol>'}
  <label class="file" style="display:grid">${NEVO.length?'Nieuwer bestand laden':'NEVO-bestand kiezen'}<input type="file" data-c="nevo" accept=".csv,.zip,.txt,text/csv,application/zip"></label><p id="nmsg" class="sm" role="status"></p>
  <h2>Google Drive en back-up</h2><p id="dstate">${esc(driveText())}</p>
  ${LINK.get()?'<div class="tools"><button data-a="sendNow">Nu gelijkzetten</button><button data-a="unlink">Ontkoppelen</button><button data-a="undoChoice">Vorige stand</button></div>':`<details><summary>Koppelen met je Google Drive</summary><ol class="steps"><li>Open op je computer <a href="https://script.google.com/home/projects/create" target="_blank" rel="noopener">een nieuw Google Script</a>.</li><li>Haal de code die er staat weg, plak de code van de knop hieronder en sla op. Staat er al een oude versie van deze koppeling, vervang dan daar de code.</li><li>Kies bovenaan de functie toestemming, klik op Uitvoeren en geef toestemming.</li><li>Klik op Implementeren, Nieuwe implementatie, type Web-app. Uitvoeren als: ik. Wie heeft toegang: Iedereen.</li><li>Kopieer de link die eindigt op /exec en plak hem hier. Houd hem geheim.</li></ol><button class="wide" style="margin-top:12px" data-a="copyCode">Code kopiëren</button><label style="margin-top:12px">Link van de web-app<input id="lurl" autocomplete="off" placeholder="https://script.google.com/macros/s/…/exec"></label><p id="lmsg" class="sm" role="status"></p><button class="pri wide" data-a="link">Koppelen</button></details>`}
  <div class="tools"><button data-a="saveFile">Bewaar als bestand</button><label class="file">Bestand terugzetten<input type="file" data-c="openFile" accept=".json,application/json"></label></div>
  <h2>Historie uit Cronometer</h2><p>${Object.values(S.days).some(d=>d.src==='cron')?`Er staan ${Object.values(S.days).filter(d=>d.src==='cron').length} dagen uit Cronometer in je dagboek.`:'Kies het bestand cronometer-historie.json dat Claude voor je maakte.'} Dagen die je in deze app hebt ingevuld, blijven zoals ze zijn.</p><label class="file" style="display:grid">Historie toevoegen<input type="file" data-c="hist" accept=".json,application/json"></label><p id="hmsg" class="sm" role="status"></p>
  <p class="soft sm">Productgegevens: Open Food Facts (ODbL), USDA SR28 en, als je die laadt, NEVO-online van het RIVM. Aanbevelingen: Voedingscentrum, mei 2025.</p></div>`;
}};
VIEW.plan=planView;VIEW.sup=supView;VIEW.grof=grView;VIEW.week=weekView;VIEW.menu=menuView;VIEW.shop=shopView;VIEW.report=reportView;
const cfgIn=(k,l,ph='')=>`<label>${l}<input inputmode="decimal" data-c="cfg" data-k="${k}" placeholder="${ph}" value="${C()[k]==null||(k==='kcal'&&!C().setup&&!C().phase)?'':String(C()[k]).replace('.',',')}"></label>`;
const shot=(k,l)=>`<div><label class="shot">${V.sh[k]?`<img src="${V.sh[k]}" alt="${l}">`:`<span>${l}</span>`}<input type="file" accept="image/*" capture="environment" data-c="shot" data-k="${k}"></label><label class="file sm" style="width:100%;margin-top:6px;padding:4px;font-size:14px">Uit galerij<input type="file" accept="image/*" data-c="shot" data-k="${k}"></label></div>`;
const askBox=(job,ok)=>V.busy?`<p class="note" role="status">${who()} kijkt mee. Dit duurt meestal 10 tot 40 seconden.</p>`:`<p id="amsg" class="sm" role="status">${esc(V.err)}</p>${hasKey()?`<button class="pri wide" data-a="ask" data-id="${job}" ${ok?'':'disabled'}>Laat ${who()} ${job==='label'?'lezen':'schatten'}</button>`:`<div class="stack"><ol class="steps"><li>Kopieer de opdracht en deel de foto’s met de Claude-app.</li><li>Plak de opdracht erbij en verstuur.</li><li>Kopieer het antwoord en plak het hieronder.</li></ol><button class="wide" data-a="share" data-id="${job}" ${ok?'':'disabled'}>Opdracht kopiëren en delen</button><label>Antwoord van Claude<textarea id="paste" rows="4"></textarea></label><button class="pri wide" data-a="paste" data-id="${job}">Verwerken</button><p class="soft sm">Met een gratis Gemini-sleutel gaat dit met één tik. Die stel je in bij Instellingen.</p></div>`}`;
const daysText=d=>d.length===7?'elke dag':d.length===5&&!d.includes(5)&&!d.includes(6)?'op werkdagen':'op '+d.slice().sort().map(i=>['ma','di','wo','do','vr','za','zo'][i]).join(', ');
/* Laatst gebruikte hoeveelheid, anders één portie of 100 gram. */
const lastAmt=x=>{const u=usage()[x.id],p=x.p?.[0];return u?{g:u.g,...(u.u?{q:u.q,u:u.u}:{})}:p&&(x.ng||!/^1 portie/i.test(p[0]))?{g:p[1],q:1,u:p[0]}:{g:p?.[1]||100}};
const offHtml=()=>!V.off?'':`<h2 style="font-size:20px;margin-top:18px">Winkelproducten</h2>${V.off.err?`<p>${esc(V.off.err)}</p>`:!V.off.l?'<p class="soft">Zoeken…</p>':V.off.l.length?`<ul class="list">${V.off.l.map(({h:x,k})=>`<li><button class="item" data-a="offPick" data-id="${esc(x.code)}"><span><b>${esc(x.product_name_nl||x.product_name)}</b><small>${[esc(cap(String((x.brands||[])[0]||'').replace(/^\w\w:/,'').replace(/-/g,' '))),esc(x.quantity)].filter(Boolean).join(' · ')}</small></span><span class="num">${k==null?'?':f(k,0)}</span></button></li>`).join('')}</ul>`:'<p class="soft">Niets gevonden. Maak het product zelf aan met Nieuw product.</p>'}`;
function results(){
  if(V.v==='foods')return foodsRes();
  const q=V.q.trim(),L=search(q,V.meal),w=norm(q);
  const F=q?[]:Object.values(S.foods).filter(x=>x.fav&&!x.hide).sort((a,b)=>(usage()[b.id]?.n||0)-(usage()[a.id]?.n||0)||a.n.localeCompare(b.n));
  const M=V.tpl||V.grp?[]:Object.entries(S.meals).filter(([,m])=>m.items.length&&!m.solo&&(!w||norm(m.name).includes(w)));
  let h='';
  if(F.length)h+=`<h2 style="font-size:20px;margin-top:18px">Favorieten</h2><ul class="list">${F.map(x=>{const a=lastAmt(x);return`<li class="row"><button class="item g" data-a="pick" data-id="${esc(x.id)}"><span><b>${esc(x.n)}</b><small>${amtText({f:x.id,...a})}${x.b?' · '+esc(x.b):''}</small></span><span class="num">${f((x.v.kcal||0)*a.g/100,0)}</span></button><button class="plus" data-a="favAdd" data-id="${esc(x.id)}" aria-label="${esc(x.n)} meteen toevoegen">+</button></li>`}).join('')}</ul>`;
  if(M.length)h+=`<h2 style="font-size:20px;margin-top:18px">Mijn maaltijden</h2><ul class="list">${M.map(([id,m])=>`<li class="row"><button class="item g" data-a="mealPick" data-id="${id}"><span><b>${esc(m.name)}</b><small>${m.items.length} ${m.items.length===1?'product':'producten'}</small></span><span class="num">${f(portion(m).reduce((a,i)=>a+kcalOf(i),0),0)}</span></button>${plusBtn('useTpl',id,m.name)}</li>`).join('')}</ul>`;
  if(q)h+=`<button class="wide" style="margin-top:12px" data-a="off">Zoek “${esc(q)}” in de winkelproducten</button>`;
  h+=offHtml();
  if(L.length)h+=`<h2 style="font-size:20px;margin-top:18px">${q?'Basis en eigen producten':'Vaak gebruikt'}</h2><ul class="list">${L.map(x=>fItem(x,'pick')).join('')}</ul>`;
  else if(q)h+='<p class="soft" style="margin-top:14px">Geen basisproduct gevonden.</p>';
  return h;
}
function chart(){
  const n=V.period===1?7:V.period,t=today(),D=Array.from({length:n},(_,i)=>plus(t,i-n+1)),v=D.map(d=>total(day(d).items).v.kcal||0),g=goal('kcal'),max=Math.max(g*1.15,...v)*1.04,W=640,H=170,B=22,w=W/n,y=a=>(H-B)*(1-a/max),bw=Math.min(26,Math.max(2,w-2));
  return`<div class="chart" data-chart><svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" role="img" aria-label="Calorieën per dag, doel ${f(g,0)}">${D.map((d,i)=>{const h=H-B-y(v[i]),r=Math.min(4,bw/2,h),x=i*w+(w-bw)/2;return`${v[i]?`<path fill="var(--acc)" ${v[i]<minDay()?'opacity=".45"':''} d="M${x} ${H-B}V${y(v[i])+r}q0 ${-r} ${r} ${-r}h${bw-2*r}q${r} 0 ${r} ${r}V${H-B}z"/>`:''}<rect data-t="${cap(dname(d,{weekday:'short',day:'numeric',month:'short'}))}: ${v[i]?f(v[i],0)+' kcal':'niets ingevuld'}" x="${i*w}" y="0" width="${w}" height="${H-B}" fill="transparent"/>`}).join('')}<line x1="0" x2="${W}" y1="${H-B}" y2="${H-B}" stroke="var(--line)"/><line x1="0" x2="${W}" y1="${y(g)}" y2="${y(g)}" stroke="var(--ink)" stroke-width="1.5" stroke-dasharray="5 4" vector-effect="non-scaling-stroke"/></svg><output></output></div><div class="row soft sm"><span class="g">${dt(D[0]).toLocaleDateString('nl-NL',{day:'numeric',month:'short'})}</span><span>Stippellijn: je doel van ${f(g,0)}</span><span class="g r">vandaag</span></div>`;
}
/* ---------- Tekenen en navigatie ---------- */
const TABS=[['home','Overzicht'],['diary','Dagboek'],['foods','Producten']];
let leaving=false;
function render(top){
  const y=scrollY;$('#view').innerHTML=onDay({diary:V.date,report:V.rd,nuts:V.nd,week:V.wm}[V.v]||null,()=>VIEW[V.v]());
  const main={report:V.rf==='home'?'home':'diary',add:V.tpl?'foods':'diary',plate:'diary',settings:'home',plan:'home',cmp:V.from==='diary'?'diary':'home',nuts:V.nd?'diary':'home',week:'home',menu:'home',shop:'home',grof:'diary',sup:'foods',food:'foods',label:'foods'}[V.v]||V.v;
  $('#nav div').innerHTML=TABS.map(([id,l])=>`<button data-a="tabGo" data-id="${id}" ${id===main?'aria-current="page"':''}>${l}</button>`).join('');
  scrollTo(0,top?0:y);hist();
}
/* De terugknop van Android sluit eerst een venster, gaat dan naar Overzicht en sluit daarna de app. */
function hist(){const want=V.v!=='home'||$('#dlg').open,on=!!history.state?.away;if(want&&!on)history.pushState({away:1},'');else if(!want&&on){leaving=true;history.back()}}
addEventListener('popstate',()=>{if(leaving){leaving=false;return}if($('#dlg').open){closeSheet(true);hist();return}if(V.v!=='home'){V.v='home';V.tpl=V.grp=null;render(true)}});
function go(v,o={}){V.more=false;if(!['add','food','label','plate'].includes(v)||V.v!=='add'&&v==='add'&&!['food','label','plate'].includes(V.v))V.tm=null;if(!['add','food','label','plate'].includes(v))V.grp=null;$('#toast').textContent='';if(!['label','plate','food','sup'].includes(v))V.sh={};V.from=V.v;Object.assign(V,o,{v});V.err='';closeSheet(true);render(true)}
let stopCam=null;
/* Laat de AI de ontbrekende stoffen van een product schatten. Geeft het aantal ingevulde waarden terug. */
async function aiFill(d,pre){
  const known=Object.fromEntries(Object.entries(d.v).filter(([k])=>!d.e?.[k])),o=await askAi('micro',[],`Product: ${d.n}${d.b?' van '+d.b:''}\nIngrediënten: ${d.ing||'onbekend'}\nBekend per ${d.ng?'portie':'100 gram'}: ${JSON.stringify(known)}`);
  const w=clean(o.waarden);pre?.(w);
  return fill(d,{...w,fat:null},who()+': '+o.toelichting,true);
}
function sheet(h,first){const d=$('#dlg');$('#sheet').innerHTML=h;if(!d.open)d.showModal();d.scrollTop=0;hist();if(first)setTimeout(()=>{const e=$(first);e?.focus();e?.select?.()},50)}
function closeSheet(quiet){stopCam?.();stopCam=null;if($('#dlg').open)$('#dlg').close();if(!quiet)hist()}
$('#dlg').addEventListener('click',e=>{if(e.target===$('#dlg'))closeSheet()});
$('#dlg').addEventListener('cancel',e=>{e.preventDefault();closeSheet()});
let tt=0,undo=null;
function toast(t,u){undo=u;$('#toast').innerHTML=esc(t)+(u?'<button data-a="undo">Ongedaan maken</button>':'');clearTimeout(tt);tt=setTimeout(()=>$('#toast').textContent='',u?7000:3500)}
const confirmBox=(t,b,fn,x='')=>{V.yes=fn;sheet(`<h3>${esc(t)}</h3>${x?`<p>${esc(x)}</p>`:''}<button class="wide warn" data-a="yes">${esc(b)}</button><button class="wide" data-a="close">Annuleren</button>`)};
/* ---------- Hoeveelheid kiezen ---------- */
let A=null;
function amount(x,entry,last){
  if(!entry)setPlace();
  const u=last||usage()[x.id],P=x.p||[];let q=entry?.q??u?.q,un=entry?entry.u:u?.u,g=entry?.g??u?.g;
  if(un&&!P.some(p=>p[0]===un))un='';
  if(!un)q=g;if(q==null){const p=P[0];if(p&&!/^1 portie/i.test(p[0])){un=p[0];q=1}else{un='';q=p?.[1]||100}}
  A={x,entry,un};
  const fv=!!S.foods[x.id]?.fav;if(x.ng&&!un){un=P[0][0];q=entry?entry.g/P[0][1]:1;A.un=un}
  sheet(`<div class="row"><h3 class="g">${esc(x.n)}</h3><button class="star" data-a="fav" aria-pressed="${fv}" aria-label="Favoriet">${fv?'★':'☆'}</button></div><p class="soft sm">${[esc(x.b),x.s?'Bron: '+esc(src(x)):''].filter(Boolean).join(' · ')}${x.es?.length?`<br>Vitamines en mineralen geschat op basis van ${esc(x.es.join(' en '))}.`:missing(x)>12?'<br>Vitamines en mineralen zijn nog niet bekend.':''}</p>
  <div class="amt"><button data-a="step" data-n="-1" aria-label="Minder">−</button><input id="aq" inputmode="decimal" aria-label="Hoeveelheid" value="${String(+(+q).toFixed(2)).replace('.',',')}"><button data-a="step" data-n="1" aria-label="Meer">+</button></div>
  <label>Eenheid<select id="au">${x.ng?'':'<option value="">gram of ml</option>'}${P.map(p=>`<option value="${esc(p[0])}" ${p[0]===un?'selected':''}>${esc(p[0])}${x.ng?'':` (${f(p[1])} g)`}</option>`).join('')}</select></label>
  ${x.ng?'':'<button class="bare" style="justify-self:start" data-a="porAsk">Portie erbij</button>'}
  <div class="prev" id="ap"></div>
  ${entry?`<div class="two"><label>Maaltijd<select id="am">${mealIds(V.date).map(m=>`<option value="${m.id}" ${m.id===entry.m?'selected':''}>${esc(m.name)}</option>`).join('')}</select></label>${isIntra(mealOf(V.date,entry.m))?'':`<label>Tijd<input id="at" type="time" value="${entry.t||''}"></label>`}</div><button class="pri wide" data-a="saveEntry">Opslaan</button><div class="tools"><button data-a="copyEntry">Kopiëren</button><button data-a="editA">Product bekijken</button><button class="warn" data-a="delEntry">Verwijderen</button></div>`:`${placeBox()}<button class="pri wide" data-a="addIt">Toevoegen${inPlace()?' aan je dagboek':V.tpl?'':' aan '+esc(V.grp?V.grp.rn:mName(V.date,V.meal).toLowerCase())}</button><button class="wide" data-a="editA">Product bekijken of wijzigen</button>`}`,'#aq');prev();
}
/* Gewicht of naam van een portie veranderd bij een product uit Cronometer: pas de regels die het al gebruiken aan.
   Wat in porties is gelogd, houdt zijn calorieën. Wat in grammen is gelogd, houdt zijn grammen. */
function reweigh(x){
  const s=x.sc||1,old=x.rn,nw=x.cp==null?x.p[0]?.[0]:x.cn??old,all=x.sa,cu=x.cu,is=i=>old&&(i.u===old||cu&&i.u===cu);for(const k of['sc','rn','sa','cp','cn','cu'])delete x[k];if(s===1&&(!old||old===nw))return[];
  return scaleItems(x.id,i=>{const m=is(i);if(all||m)i.g=+(i.g*s).toFixed(2);if(m)i.u=nw});
}
function scaleItems(id,fn){const L=[];for(const c of['days','meals'])for(const k in S[c])if(S[c][k].items.some(i=>i.f===id)){const o=copy(S[c][k]);for(const i of o.items)if(i.f===id)fn(i);if(!same(o,S[c][k]))L.push([c+'/'+k,o])}return L}
/* Waarden per 100 gram omrekenen naar een ander portiegewicht. Schattingen op basis van een ander product gelden al per 100 gram. */
const scaleV=(x,q)=>{for(const k in x.v)if(!x.e?.[k])x.v[k]=+(x.v[k]*q).toPrecision(5)};
/* De portie uit Cronometer: naam en gewicht zoals de overgenomen dagen ze gebruiken. */
function cronPor(id){const L=[];for(const d in S.days)if(S.days[d].src==='cron')for(const i of S.days[d].items)if(i.f===id&&i.m==='cron'&&i.u&&i.q>0)L.push([i.u,i.g/i.q]);if(!L.length)return null;L.sort((a,b)=>a[1]-b[1]);return L[L.length>>1]}
/* Welke portie van het product is dat? De naam kan intussen anders zijn, dan telt het gewicht. */
const cronIdx=(x,c)=>{const n=x.p.findIndex(p=>p[0]===c[0]);return n>=0?n:x.p.findIndex(p=>Math.abs(p[1]/c[1]-1)<.01)};
/* Tot 24-12-2026 veranderde een tweede gewicht alleen de portie en niet de waarden. Zet dat één keer per toestel recht. */
async function fixWeights(){
  if(localStorage.getItem('voeding-gewicht2'))return;const W=[];for(const x of Object.values(S.foods)){
    if(x.id[0]!=='c'||x.ng||x.p?.length!==1)continue;const c=cronPor(x.id),[u,g]=x.p[0];if(!c||!(g>0)||Math.abs(c[1]/g-1)<.01)continue;
    const y=copy(x);scaleV(y,c[1]/g);W.push(['foods/'+y.id,y]);
    /* Een dag kan al in de lijst staan door een ander product. */
    for(const[k,o]of scaleItems(y.id,i=>{if((i.u===u||i.u===c[0])&&i.q>0){i.u=u;i.g=+(i.q*g).toFixed(2)}})){const h=W.find(w=>w[0]===k);if(!h)W.push([k,o]);else h[1].items=h[1].items.map((i,n)=>i.f===y.id?o.items[n]:i)}
  }
  await putAll(W);localStorage.setItem('voeding-gewicht2','1');
}
/* ---------- Gelogde maaltijd aanpassen ---------- */
let G=null;
function adjust(id){const L=day(V.date).items.filter(i=>i.r===id);if(!L.length)return;G={id,name:L[0].rn,items:copy(L)};adjSheet()}
const adjSum=()=>{const t=total(G.items).v;return[['kcal','kcal'],['prot','eiwit'],['carb','koolh.'],['fat','vet']].map(([k,l])=>`<span><b>${f(t[k],0)}</b><span class="soft sm">${l}</span></span>`).join('')};
function adjSheet(){
  sheet(`<h3>${esc(G.name)} aanpassen</h3><div class="prev" id="gs">${adjSum()}</div>
  <ul class="list">${G.items.map((i,n)=>`<li class="row" style="padding:6px 0"><span class="g">${esc(food(i.f)?.n||'Verwijderd product')}<br><small class="soft sm"><span id="gk${n}">${f(kcalOf(i),0)}</span> kcal · ${unitOf(i)}</small></span><input style="width:84px" inputmode="decimal" aria-label="Hoeveelheid ${esc(food(i.f)?.n)}" data-g="${n}" value="${qOf(i)}"><button data-a="adjDel" data-n="${n}" aria-label="${esc(food(i.f)?.n)} weghalen">×</button></li>`).join('')}</ul>
  <button class="wide" data-a="adjAdd">Product erbij</button>
  <p class="sm">Hele maaltijd groter of kleiner</p><div class="days" style="grid-template-columns:repeat(5,1fr)">${[[.5,'½×'],[.75,'¾×'],[1.25,'1¼×'],[1.5,'1½×'],[2,'2×']].map(([n,l])=>`<button data-a="adjMul" data-n="${n}">${l}</button>`).join('')}</div>
  <button class="pri wide" data-a="adjSave">Opslaan</button><div class="tools"><button data-a="adjCopy">Kopiëren</button><button data-a="adjSplit">Losse regels maken</button><button class="warn" data-a="adjRemove">Verwijderen</button></div><p class="soft sm">Dit verandert alleen deze dag, niet je vaste maaltijd.</p>`);
}
function adjStore(fn){const d=V.date,o=copy(day(d)),old=copy(o),at=o.items.findIndex(i=>i.r===G.id);o.items=o.items.filter(i=>i.r!==G.id);o.items.splice(Math.max(0,at),0,...fn(G.items));saveDay(d,o);return()=>{saveDay(d,old);render()}}
function readA(){const q=num($('#aq').value),u=$('#au').value,p=A.x.p?.find(p=>p[0]===u);return q>0?{g:+(p?q*p[1]:q).toFixed(2),...(p?{q,u}:{})}:null}
function prev(){const r=readA(),v=k=>r&&A.x.v[k]!=null?f(A.x.v[k]*r.g/100,0):'–';$('#ap').innerHTML=[['kcal','kcal'],['prot','eiwit'],['carb','koolh.'],['fat','vet']].map(([k,l])=>`<span><b>${v(k)}</b><span class="soft sm">${l}</span></span>`).join('')}
function addItems(items,d=V.date,m=V.meal){
  if(V.tpl){const o=copy(S.meals[V.tpl]);o.items.push(...items.map(({f,g,q,u})=>({f,g,...(u?{q,u}:{})})));put('meals/'+V.tpl,o);return}
  const o=copy(day(d)),ids=[],G={};for(const i of items){const n={f:i.f,g:i.g,...(i.u?{q:i.q,u:i.u}:{}),...(V.grp?V.grp:i.r?{r:G[i.r]??=uid(),rn:i.rn,...(i.ri?{ri:i.ri}:{})}:{}),id:uid(),m:i.m||m};newT(n,i,d);ids.push(n.id);o.items.push(n)}
  saveDay(d,o);return()=>{const o=copy(day(d));o.items=o.items.filter(i=>!ids.includes(i.id));saveDay(d,o);render()};
}
const guessMeal=()=>{const L=C().meals.filter(m=>!m.off),h=new Date().getHours()+new Date().getMinutes()/60,t=[[/ontbijt/i,5,10.5],[/lunch/i,11.5,14.5],[/avond|diner/i,17,20.5]].find(([,a,b])=>h>=a&&h<b),x=t&&L.find(m=>t[0].test(m.name));return(x||L.find(m=>/tussen|snack/i.test(m.name))||L[0]).id};
const blank=(o={})=>({id:'e'+uid(),n:'',b:'',bc:'',v:{},e:{},p:[],s:'zelf ingevuld',...o});
const editFood=(x,o={})=>{if(x.sup)return supOpen(x,{msg:''});const d=copy({p:[],e:{},...x}),c=d.id?.[0]==='c'&&!d.ng&&cronPor(d.id),n=c?cronIdx(d,c):-1;if(n>=0){d.cp=n;d.cu=c[0]}return go('food',{swap:null,d,per:0,open:false,msg:'',after:false,...o})};
/* Kopiëren naar een andere dag of maaltijd. */
function copySheet(title,items,keepMeal){
  V.cp={items,keepMeal};
  sheet(`<h3>${esc(title)}</h3><label>Naar dag<input id="cd" type="date" value="${V.date===today()?plus(V.date,1):today()}"></label>${keepMeal?'':`<label>Maaltijd<select id="cm">${C().meals.filter(m=>!m.off).map(m=>`<option value="${m.id}" ${m.id===items[0].m?'selected':''}>${esc(m.name)}</option>`).join('')}</select></label>`}<label>Aantal dagen achter elkaar<input id="cn" inputmode="numeric" value="1"></label><button class="pri wide" data-a="doCopy">Kopiëren</button>`);
}
/* ---------- Barcode ---------- */
const FMT=['ean_13','ean_8','upc_a','upc_e'];let det=null;
async function detector(){
  if(det)return det;
  try{if('BarcodeDetector'in window&&(await BarcodeDetector.getSupportedFormats()).includes('ean_13'))return det=new BarcodeDetector({formats:FMT})}catch{}
  if(!window.BarcodeDetectionAPI)await new Promise((ok,no)=>{const s=document.createElement('script');s.src='barcode.js';s.onload=ok;s.onerror=()=>no(Error('De barcodelezer laden lukte niet. Controleer je internet.'));document.head.append(s)});
  const B=window.BarcodeDetectionAPI;B.prepareZXingModule({overrides:{locateFile:p=>p.endsWith('.wasm')?new URL('zxing_reader.wasm',location.href).href:p}});
  return det=new B.BarcodeDetector({formats:FMT});
}
async function scan(){
  sheet(`<h3>Scan de barcode</h3><video id="cam" muted playsinline></video><p id="smsg" role="status" class="sm">Camera starten…</p><form class="row" data-s="code"><input id="code" class="g" inputmode="numeric" placeholder="Of typ het nummer" aria-label="Barcode"><button>Zoek</button></form><div class="tools"><button data-a="torch" hidden>Lamp aan of uit</button><button data-a="close">Sluiten</button></div>`);
  let on=true,st=null;stopCam=()=>{on=false;st?.getTracks().forEach(t=>t.stop())};
  const say=t=>{const e=$('#smsg');if(e&&on)e.textContent=t};
  try{st=await navigator.mediaDevices.getUserMedia({video:{facingMode:'environment',width:{ideal:1280},height:{ideal:720}}})}
  catch{return say('De camera is niet beschikbaar. Geef de app toestemming voor de camera, of typ het nummer.')}
  if(!on)return st.getTracks().forEach(t=>t.stop());
  const v=$('#cam');v.srcObject=st;await v.play().catch(()=>{});
  const tr=st.getVideoTracks()[0];if(tr.getCapabilities?.().torch){const b=$('[data-a=torch]');b.hidden=false;let l=false;b.onclick=()=>tr.applyConstraints({advanced:[{torch:l=!l}]}).catch(()=>{})}
  let D;try{D=await detector()}catch(e){return say(e.message)}
  say('Houd de streepjescode in beeld.');let last='';
  while(on){
    if(v.readyState>1){const r=await D.detect(v).catch(()=>[]),c=r[0]?.rawValue;if(on&&c&&checkEan(c)){if(c===last){navigator.vibrate?.(60);stopCam();return found(c)}last=c}}
    await new Promise(r=>setTimeout(r,120));
  }
}
const checkEan=c=>{if(!/^\d{8}$|^\d{12,13}$/.test(c))return false;if(c.length===8)return true;const d=c.padStart(13,'0').split('').map(Number);return(10-d.slice(0,12).reduce((a,x,i)=>a+x*(i%2?3:1),0)%10)%10===d[12]};
async function found(code){
  stopCam?.();sheet(`<h3>Zoeken…</h3><p class="soft">Barcode ${esc(code)}</p>`);
  let x;try{x=await byCode(code)}catch(e){return sheet(`<h3>Zoeken lukte niet</h3><p>${esc(e.message)}</p><button class="pri wide" data-a="retry" data-id="${esc(code)}">Opnieuw proberen</button><button class="wide" data-a="own" data-id="${esc(code)}">Zelf invullen</button>`)}
  if(!$('#dlg').open)return;
  if(x&&x.v.kcal!=null)return amount(x);
  V.half=x;
  sheet(`<h3>${x?esc(x.n)+': voedingswaarden ontbreken':'Dit product ken ik nog niet'}</h3><p>Voeg het zelf toe. Daarna herkent de app deze barcode.</p><button class="pri wide" data-a="ownPhoto" data-id="${esc(code)}">Met foto’s van het etiket</button><button class="wide" data-a="own" data-id="${esc(code)}">Zelf invullen</button>`);
}
const halfFood=c=>blank({...(V.half?{n:V.half.n,b:V.half.b,p:V.half.p,ing:V.half.ing}:{}),bc:c});
/* ---------- Antwoord van de AI verwerken ---------- */
function answer(job,o){
  if(job==='sup')return supAnswer(o);
  if(job==='label'){
    const v=clean(o.waarden),read=new Set(o.gelezen||[]),e={};for(const k in v)if(!read.has(k))e[k]=1;
    const x={...V.d,v,e,es:[`het etiket en de ingrediënten (${who()})`],s:'etiket, gelezen door '+who(),n:o.naam||V.d.n,b:o.merk||V.d.b,ing:o.ingredienten||V.d.ing};
    if(num(o.portie_gram)){const p=[o.portie_naam||'1 portie',+o.portie_gram];x.p=x.cp==null?[p]:x.p.some(q=>q[0]===p[0])?x.p:[...x.p,p]}
    return go('food',{d:x,per:0,open:false,sh:{},msg:'Controleer de waarden met het etiket voordat je opslaat.'});
  }
  V.pl=o;plateSheet();
}
function plateSheet(){
  const o=V.pl,k=o.onderdelen.reduce((a,i)=>a+i.waarden.kcal*i.gram/100,0),s=n=>f(o.onderdelen.reduce((a,i)=>a+(i.waarden[n]||0)*i.gram/100,0),0);
  sheet(`<h3>${esc(o.gerecht||'Je maaltijd')}</h3><div class="prev"><span><b id="pk">${f(k,0)}</b><span class="soft sm">kcal</span></span><span><b>${s('prot')}</b><span class="soft sm">eiwit</span></span><span><b>${s('carb')}</b><span class="soft sm">koolh.</span></span><span><b>${s('fat')}</b><span class="soft sm">vet</span></span></div><p class="sm">Schatting, waarschijnlijk ${(m=>r50(k*(1-m[0]))+' tot '+r50(k*(1+m[1])))(kcalMarge({e:{kcal:1},mk:o.marge_procent}))} kcal. ${esc(o.toelichting)}</p>
  <div class="vals">${o.onderdelen.map((i,n)=>`<label for="pg${n}">${esc(i.naam)}<br><span class="soft sm">${f(i.waarden.kcal*i.gram/100,0)} kcal</span></label><input id="pg${n}" inputmode="decimal" data-c="pgram" data-n="${n}" aria-label="Gram ${esc(i.naam)}" value="${f(i.gram,0).replace('.','')}">`).join('')}</div><p class="soft sm">Getallen in gram. Zet iets op 0 om het weg te laten.</p><button class="pri wide" data-a="plateAdd">Toevoegen aan ${esc(mName(V.date,V.meal).toLowerCase())}</button>`);
}
/* ---------- Vaste maaltijd ---------- */
function tplSheet(id){
  const m=S.meals[id],r=m.rep||{on:false,days:[0,1,2,3,4,5,6],meal:C().meals[0].id};V.tid=id;
  sheet(`<label>Naam<input data-c="tplName" value="${esc(m.name)}"></label><ul class="list">${m.items.map((i,n)=>`<li class="row" style="padding:6px 0"><span class="g">${esc(food(i.f)?.n)}<br><small class="soft sm">${f(kcalOf(i),0)} kcal · ${unitOf(i)}</small></span><input style="width:84px" inputmode="decimal" aria-label="Hoeveelheid ${esc(food(i.f)?.n)}" data-c="tplG" data-n="${n}" value="${qOf(i)}"><button data-a="tplDel" data-n="${n}" aria-label="Verwijderen">×</button></li>`).join('')}</ul><button class="wide" data-a="tplAdd">Product erbij</button><label>Dit is voor hoeveel porties?<input inputmode="decimal" data-c="tplPor" value="${String(m.por||1).replace('.',',')}"></label>${m.por>1?`<p class="soft sm">Je logt steeds één portie van ${f(portion(m).reduce((a,i)=>a+kcalOf(i),0),0)} kcal.</p>`:''}
  <label class="chk"><input type="checkbox" data-c="repOn" ${r.on?'checked':''}>Vanzelf in mijn dagboek zetten</label>${r.on?`<div class="days">${['ma','di','wo','do','vr','za','zo'].map((l,i)=>`<button data-a="repDay" data-n="${i}" aria-pressed="${r.days.includes(i)}">${l}</button>`).join('')}</div><label>Bij maaltijd<select data-c="repMeal">${C().meals.filter(x=>!x.off).map(x=>`<option value="${x.id}" ${x.id===r.meal?'selected':''}>${esc(x.name)}</option>`).join('')}</select></label><label>Tijd (mag leeg)<input type="time" data-c="repTime" value="${r.t||''}"></label><p class="soft sm">Dagen die al ingevuld zijn, veranderen niet mee.</p>`:''}
  <button class="pri wide" data-a="tplDone">Klaar</button><button class="wide warn" data-a="tplRemove">Maaltijd verwijderen</button>`);
}
const setTpl=fn=>{const m=copy(S.meals[V.tid]);fn(m);put('meals/'+V.tid,m)};
/* ---------- Acties ---------- */
const DO={...ROW,...REPORT,...MICDO,...REST,...CHECK,...SUP,...GROF,...ZEKER,...MACDO,...WEEK,...MENU,
tabGo:e=>go(e.id,{tpl:null,q:'',off:null,...(e.id==='diary'?{date:today()}:{})}),go:e=>go(e.id,e.id==='plate'&&!V.sh?{sh:{}}:{}),
back(){const f=V.from;V.sh={};if(V.v==='sup')return supBack();if(V.v==='shop')return go('menu');if(V.v==='menu')return go('home');if(V.v==='grof')return go(f==='add'?'add':f==='home'?'home':'diary');if(V.v==='week')return go(V.wf==='report'||V.wf==='diary'?'diary':'home');if(V.v==='report'&&f==='week')return go('week');if(V.v==='food'&&V.after)return go('add');if(V.v==='plan')return go('home');if(V.v==='cmp')return go(f==='diary'?f:'home');if(V.v==='add')return V.tpl&&V.tb?.tid===V.tpl?tplBack():V.tpl?go('foods',{tpl:null}):go('diary');if(V.v==='plate')return go('add');if(V.v==='label')return go('food');if(V.v==='report')return go(V.rf==='home'?'home':'diary');if(V.v==='nuts')return V.nr?go('report'):go(V.nd?'diary':'home');if(V.v==='food')return go(f==='diary'||f==='add'||f==='report'?f:'foods');go('home')},
close:()=>closeSheet(),undo(){undo?.();undo=null;$('#toast').textContent=''},yes(){const y=V.yes;closeSheet(true);y();hist()},
period(e){V.period=+e.n;render()},
date(e){V.date=plus(V.date,+e.n);render(true)},
pickDate:()=>sheet(`<h3>Ga naar een dag</h3><input id="pd" type="date" data-c="goDate" value="${V.date}"><button class="wide" data-a="tabGo" data-id="diary">Vandaag</button>`),
nuts:e=>go('nuts',{ni:null,nr:0,nd:e.d?V.date:null}),
cmp:e=>go('cmp',{cd:e.id}),cmpDay(e){V.cd=e.id;render(true)},cmpTick:e=>cmpTick(e.id),cmpFind:e=>go('add',{tpl:null,grp:null,date:V.cd,meal:guessMeal(),q:e.id.split(',').slice(-2).join(' ').trim(),off:null}),
score(e){const t=V.v==='report'?avg([V.rd]):period(V.period),s=scores(t).list.find(s=>s.id===e.id);sheet(`<h3>${s.n}: ${s.v??'?'} van 100</h3><p class="soft sm">Het gemiddelde van deze stoffen. Haal je de aanbeveling, dan is een stof 100. Een stof met een grens is 100 zolang je eronder blijft.</p>${s.p.map(p=>`<div class="sc"><span>${SK[p.k].n.replace(/^waarvan v/,'V')} <span class="soft sm">${p.s==null?'':sh(p.k,t.v[p.k])+' van '+(limit(p.k)?'max. ':'')+sh(p.k,limit(p.k)||goal(p.k))}</span></span><span class="num">${p.s==null?'?':Math.round(p.s*100)}</span>${bar(p.s||0,p.s==null||p.s<.7&&openDays(t)?'':toneScore(p.s*100))}</div>`).join('')}${s.p.some(p=>p.s==null)?'<p class="soft sm">Bij een vraagteken is de stof van te weinig producten bekend. Die telt niet mee.</p>':''}`)},
nut(e){if(MACS.includes(e.id))return macSheet(e.id,{...nutT(),n:V.ni?.n});const t=nutT(),k=e.id,s=SK[k],d=s.d||MACRO.slice(0,3).includes(k)||k==='fat'?goal(k):null,n=t.days.length,top=contrib(k,t.items).slice(0,8);
  const rich=s.d?BASIS.filter(x=>x.t&&valOf(x,k)).map(x=>({x,a:valOf(x,k)*x.p[0][1]/100})).sort((a,b)=>b.a-a.a).slice(0,5):[];
  sheet(`<h3>${s.n}: ${sh(k,t.v[k])}</h3><p>${d?`Aanbevolen: ${sh(k,d)} per dag. `:''}${limit(k)?`Blijf onder ${sh(k,limit(k))} per dag. `:''}${s.ul?`Veilige bovengrens: ${sh(k,s.ul)}. `:''}${t.est[k]>.05?`Ongeveer ${f(t.est[k]*100,0)}% hiervan is geschat.`:''}</p>${top.length?`<h3 style="font-size:18px">Waar het uit komt</h3><ul class="list">${top.map(c=>`<li class="row" style="padding:8px 0"><span class="g">${esc(c.x.n)}</span><span>${sh(k,c.a/n)} · ${f(c.r*100,0)}%</span></li>`).join('')}</ul>`:''}${rich.length?`<h3 style="font-size:18px">Goede bronnen</h3><ul class="list">${rich.map(c=>`<li class="row" style="padding:8px 0"><span class="g">${esc(c.x.n)} <span class="soft sm">${esc(c.x.p[0][0])}, ${f(c.x.p[0][1],0)} g</span></span><span>${sh(k,c.a)}</span></li>`).join('')}</ul>`:''}<button class="wide" data-a="close">Sluiten</button>`)},
add:e=>go('add',{tpl:null,grp:null,q:'',off:null,meal:e.id||guessMeal(),...(V.v==='home'?{date:today()}:{})}),
scan(){if(V.v==='home')Object.assign(V,{tpl:null,grp:null,date:today(),meal:guessMeal(),q:'',off:null});scan()},
retry:e=>found(e.id),torch(){},
pick:e=>amount(food(e.id)),
async off(){const q=V.q.trim();if(!q)return;const o=V.off={};$('#res').innerHTML=results();try{o.l=await offSearch(q)}catch(e){o.err=e.message}if(V.off===o&&$('#res'))$('#res').innerHTML=results()},
offPick:e=>found(e.id),
step(e){const u=$('#au').value,i=$('#aq'),v=num(i.value)||0,s=u?.5:v>=100?10:5;i.value=String(Math.max(0,+(v+s*e.n).toFixed(2))).replace('.',',');prev()},
addIt(){const r=readA();if(!r)return toast('Vul een hoeveelheid in.');const u=addItems([{f:keep(A.x),...r}]);if(V.grp){const id=V.grp.r;V.grp=null;go('diary');adjust(id);return}closeSheet(true);if(V.v==='add'){V.q='';V.off=null}render();toast(A.x.n+' toegevoegd aan '+(V.tpl?'je maaltijd':mName(V.date,V.meal).toLowerCase()),u)},
entry(e){const i=day(V.date).items.find(i=>i.id===e.id);if(food(i.f))amount(food(i.f),i);else confirmBox('Dit product bestaat niet meer','Regel verwijderen',()=>{const o=copy(day(V.date));o.items=o.items.filter(x=>x.id!==i.id);saveDay(V.date,o);render()})},
saveEntry(){const r=readA();if(!r)return toast('Vul een hoeveelheid in.');const o=copy(day(V.date)),n=o.items.findIndex(i=>i.id===A.entry.id);o.items[n]={id:A.entry.id,f:A.entry.f,m:$('#am').value,...r};if($('#at')&&!isIntra(mealOf(V.date,$('#am').value)))setT(o.items[n],$('#at').value,$('#at').value===A.entry.t?A.entry.ta:0);saveDay(V.date,o);closeSheet(true);render()},
delEntry(){const o=copy(day(V.date)),old=copy(o),d=V.date;o.items=o.items.filter(i=>i.id!==A.entry.id);saveDay(d,o);closeSheet(true);render();toast('Verwijderd',()=>{saveDay(d,old);render()})},
group:e=>adjust(e.id),
mealTime:e=>timeSheet(e.id),timeDone(){const o=copy(day(V.date));for(const i of o.items)if(i.m===V.mid)delete i.ta;saveDay(V.date,o);closeSheet(true);render()},
mealPick:e=>mealSheet(S.meals[e.id],e.id),porStep(e){const i=$('#rq');i.value=String(Math.max(.5,(num(i.value)||0)+ +e.n)).replace('.',',');mealPrev()},
mealAdd(){const L=mealScaled();if(!L)return toast('Vul een aantal porties in.');const u=addItems(L),n=R.m.name;if(V.v==='add')go('diary');else{closeSheet(true);render()}toast(n+' toegevoegd aan '+mName(V.date,V.meal).toLowerCase(),u)},
toDay:e=>go('diary',{date:e.id}),moreFoods(){V.more=true;$('#res').innerHTML=results()},
again(e){const L=day(e.d).items,i=L.find(i=>i.id===e.id);if(i.r&&!hit(norm(V.q).split(/\s+/).filter(Boolean),food(i.f)?.n||'',food(i.f)?.b||'')||i.r&&hit(norm(V.q).split(/\s+/).filter(Boolean),i.rn))return mealSheet({name:i.rn,items:L.filter(x=>x.r===i.r)});amount(food(i.f),null,{g:i.g,q:i.q,u:i.u})},
porNew(){if(!V.d.p.length)V.d.p.push(['',0]);V.d.p.push(['',0]);render()},porDel(e){const x=V.d,n=+e.n;if(n===x.cp)return toast('Je Cronometer-dagen gebruiken deze portie. Je kunt de naam en het gewicht wel wijzigen.');if(n<x.cp)x.cp--;x.p.splice(n,1);V.per=0;render()},
porAsk(){const r=readA();sheet(`<h3>Portie van ${esc(A.x.n)}</h3><form class="stack" data-s="por"><label>Naam<input id="prn" placeholder="Bijvoorbeeld: 1 schep"></label><label>Gram of ml<input id="prg" inputmode="decimal" value="${r?String(r.g).replace('.',','):''}"></label><button class="pri wide">Bewaren</button></form>`,'#prn')},
adjDel(e){G.items.splice(+e.n,1);adjSheet()},
adjMul(e){for(const i of G.items)setQ(i,Math.max(.05,+((i.u?i.q:i.g)*e.n).toFixed(3)));adjSheet()},
adjSave(){const u=adjStore(x=>x);closeSheet(true);render();toast(G.items.length?G.name+' aangepast':G.name+' verwijderd',u)},
adjAdd(){const r={r:G.id,rn:G.name},first=G.items[0]||day(V.date).items.find(i=>i.r===G.id),m=first.m;if(first.ri)r.ri=first.ri;adjStore(x=>x);go('add',{tpl:null,grp:r,q:'',off:null,meal:m})},
adjCopy(){adjStore(x=>x);render();if(G.items.length)copySheet(G.name+' kopiëren',G.items)},
adjSplit(){const u=adjStore(L=>L.map(({r,rn,ri,...i})=>i));closeSheet(true);render();toast('Nu losse regels',u)},
adjRemove(){const u=adjStore(()=>[]);closeSheet(true);render();toast(G.name+' verwijderd',u)},
fav(e,b){const id=keep(A.x),on=!S.foods[id].fav,x=copy(S.foods[id]);if(on)x.fav=1;else delete x.fav;put('foods/'+id,x);b.textContent=on?'★':'☆';b.setAttribute('aria-pressed',on);if(V.v==='add'&&$('#res'))$('#res').innerHTML=results()},
favAdd(e){const x=food(e.id),u=addItems([{f:keep(x),...lastAmt(x)}]);if(V.grp){const id=V.grp.r;V.grp=null;go('diary');return adjust(id)}render();toast(x.n+' toegevoegd',u)},
phase(e){const c=C();if(e.id==='self'&&c.plan)for(const k of['kcal','prot','fat','carb'])c[k]=goal(k);c.phase=e.id;if(e.id==='self'){c.setup=!!(c.sex&&ageNow());saveCfg()}else{plan(true);saveCfg()}render()},
trialSet(e){const o=copy(C().trial);C().trial={...o,off:+e.n};saveCfg();render();toast(+e.n?'Proef gestopt':'Proef loopt weer',()=>{C().trial=o;saveCfg();render()})},
replan(){plan(true);render();syncHealth(true);toast('Opnieuw berekend')},
copyEntry:()=>copySheet(A.x.n+' kopiëren',[A.entry]),
editA:()=>editFood(A.x,{after:!A.entry&&V.v==='add'}),
mealMenu(e){const L=day(V.date).items.filter(i=>i.m===e.id),n=esc(mName(V.date,e.id)),y=day(plus(V.date,-1)).items.filter(i=>i.m===e.id);V.mid=e.id;sheet(`<h3>${n}</h3>${L.length?`<button class="wide" data-a="mealNuts" data-id="${esc(e.id)}">Voedingswaarden bekijken</button><button class="wide" data-a="copyMeal">Maaltijd kopiëren</button><button class="wide" data-a="mealSave">Bewaren als vaste maaltijd</button>`:''}${y.length?'<button class="wide" data-a="yesterday">Overnemen van de vorige dag</button>':''}${L.length?'<button class="wide warn" data-a="mealClear">Maaltijd leegmaken</button>':''}${(day(V.date).extra||[]).some(m=>m.id===e.id)&&!L.length?'<button class="wide warn" data-a="extraDel">Maaltijd weghalen</button>':''}${!L.length&&!y.length?'<p class="soft">Deze maaltijd is nog leeg.</p>':''}<button class="wide" data-a="close">Sluiten</button>`)},
copyMeal:()=>copySheet(mName(V.date,V.mid)+' kopiëren',day(V.date).items.filter(i=>i.m===V.mid)),
yesterday(){const u=addItems(day(plus(V.date,-1)).items.filter(i=>i.m===V.mid),V.date,V.mid);closeSheet(true);render();toast('Overgenomen',u)},
mealClear(){const d=V.date,old=copy(day(d)),o=copy(old);o.items=o.items.filter(i=>i.m!==V.mid);saveDay(d,o);closeSheet(true);render();toast('Leeggemaakt',()=>{saveDay(d,old);render()})},
mealSave(){const id=uid(),L=day(V.date).items.filter(i=>i.m===V.mid);put('meals/'+id,{name:mName(V.date,V.mid),items:L.map(({f,g,q,u})=>({f,g,...(u?{q,u}:{})})),rep:{on:false,days:[0,1,2,3,4,5,6],meal:slot(V.mid)}});V.tb=null;tplSheet(id)},
copyDay(){const L=day(V.date).items;L.length?copySheet('Hele dag kopiëren',L,true):toast('Deze dag is nog leeg.')},
doCopy(){const d=$('#cd').value,n=Math.min(31,Math.max(1,Math.round(num($('#cn').value)||1))),{items,keepMeal}=V.cp;if(!d)return toast('Kies een dag.');const m=$('#cm')?.value,U=[];for(let i=0;i<n;i++){const to=plus(d,i);if(keepMeal){const ex=(day(V.date).extra||[]).filter(x=>items.some(i=>i.m===x.id)&&!(day(to).extra||[]).some(y=>y.id===x.id));if(ex.length){const o=copy(day(to));o.extra=(o.extra||[]).concat(ex);saveDay(to,o)}}const tpl=V.tpl;V.tpl=null;U.push(addItems(items.map(i=>keepMeal||i.m===m?i:{...i,m,t:''}),to));V.tpl=tpl}closeSheet(true);render();toast(`Gekopieerd naar ${dname(d,{weekday:'short',day:'numeric',month:'short'}).toLowerCase()}${n>1?` en ${n-1} ${n===2?'dag':'dagen'} erna`:''}`,()=>U.forEach(u=>u()))},
extra:()=>sheet(`<h3>Extra maaltijd voor deze dag</h3><form class="stack" data-s="extra"><input id="ex" placeholder="Bijvoorbeeld: na de training" aria-label="Naam"><button class="pri wide">Toevoegen</button></form><p class="soft sm">Je vaste maaltijden pas je aan bij Instellingen.</p>`,'#ex'),
extraDel(){const o=copy(day(V.date));o.extra=o.extra.filter(m=>m.id!==V.mid);saveDay(V.date,o);closeSheet(true);render()},
clearDay(){const d=V.date,old=copy(day(d));saveDay(d,{...old,items:[]});render();toast('Dag leeggemaakt',()=>{saveDay(d,old);render()})},
rep(){applyRep(V.date);render()},
quick:()=>sheet(`<h3>Snel invullen</h3><form class="stack" data-s="quick"><label>Naam<input id="qn" placeholder="Snel ingevuld"></label><div class="two">${['kcal','prot','carb','fat'].map(k=>`<label>${SK[k].n} (${SK[k].u})<input id="q_${k}" inputmode="decimal"></label>`).join('')}</div><button class="pri wide">Toevoegen</button></form>`,'#q_kcal'),
newAsk:()=>sheet(`<h3>Wat wil je toevoegen?</h3><div class="menu"><button class="wide" data-a="newFood">Product</button><button class="wide" data-a="newSup">Supplement</button><button class="wide" data-a="close">Annuleren</button></div>`),
newFood:()=>editFood(blank(),{after:V.v==='add'}),own:e=>editFood(halfFood(e.id),{after:V.v==='add'||V.v==='home'}),
ownPhoto:e=>{const d=halfFood(e.id),after=V.v==='add'||V.v==='home';V.sh={};go('label',{swap:null,d,after,desc:'',sh:{}})},
labelFor:()=>go('label',{sh:{}}),editFood:e=>editFood(S.foods[e.id]),
saveFood(){const x=V.d;if(!x.n.trim())return toast('Geef het product een naam.');if(x.v.kcal==null)return toast('Vul de calorieën in.');checkedSave(x,()=>DO.storeFood())},
storeFood(){const x=V.d;x.n=x.n.trim();delete x._h;if(x.cp!=null)x.cn=x.p[x.cp]?.[0]?.trim()||'1 portie';cleanPor(x);const W=reweigh(x);if(!Object.keys(x.e||{}).length)delete x.es;putAll([['foods/'+x.id,copy(x)],...W]);if(V.swap)return swapFood(x);if(V.after){V.after=false;go('add',{q:'',off:null});amount(S.foods[x.id])}else{go(V.from==='diary'||V.from==='report'?V.from:'foods',{tab:'foods'});toast('Opgeslagen')}},
hideFood(){const x=V.v==='sup'?V.su.x:V.d;confirmBox(`${x.n} uit je lijst halen?`,'Uit de lijst halen',()=>{put('foods/'+x.id,{...S.foods[x.id],hide:1});for(const id in S.meals){const m=S.meals[id];if(m.solo&&m.rep?.on&&m.items[0]?.f===x.id)put('meals/'+id,{...copy(m),rep:{...m.rep,on:false}})}go('foods',{tab:'foods'})},'Dagen waarop je het at, blijven kloppen.')},
like(){const L=similar([V.d.n,V.d.b].join(' '),V.d.v,8);sheet(`<h3>Vergelijkbaar product</h3><p class="soft sm">Alleen wat nog ontbreekt of geschat is, wordt ingevuld.</p><input id="lq" type="search" data-c="likeQ" placeholder="Zoek een basisproduct" aria-label="Zoek een basisproduct"><ul class="list" id="ll">${L.map(x=>fItem(x,'likeIt')).join('')||'<li style="padding:10px 0">Niets gevonden op naam. Zoek hierboven.</li>'}</ul>`)},
likeIt(e){const m=food(e.id),n=fill(V.d,m.v,m.n,true);closeSheet(true);render();toast(n+' waarden ingevuld')},
async micro(){const d=V.d;if(!d.n||d.v.kcal==null)return toast('Vul eerst de naam en de calorieën in.');toast(who()+' schat de waarden…');try{await aiFill(d);if(V.d!==d)return;render();toast('Ingevuld door '+who())}catch(e){toast(e.message)}},
async ask(e){const job=e.id,shots=['front','table','ingr','p1','p2'].map(k=>V.sh[k]).filter(Boolean);V.busy=true;V.err='';render();try{const o=await askAi(job,shots,job==='plate'&&V.desc?'Beschrijving van de gebruiker: '+V.desc:'');V.busy=false;if(V.v===job){render();answer(job,o)}}catch(x){V.busy=false;V.err=x.message;if(V.v===job)render()}},
async share(e){const L=Object.values(V.sh).filter(Boolean),t=manual(e.id,e.id==='plate'&&V.desc?'Beschrijving van de gebruiker: '+V.desc:'');try{await navigator.clipboard.writeText(t)}catch{return toast('Kopiëren lukte niet.')}if(!L.length)return toast('Opdracht gekopieerd. Plak hem in de Claude-app.');try{const files=await Promise.all(L.map(async(u,i)=>new File([await(await fetchData(u))],`foto-${i+1}.jpg`,{type:'image/jpeg'})));if(navigator.canShare?.({files}))await navigator.share({files});else toast('Opdracht gekopieerd. Voeg de foto’s zelf toe in Claude.')}catch(x){if(x.name!=='AbortError')toast('Opdracht gekopieerd. Delen lukte niet, voeg de foto’s zelf toe in Claude.')}},
paste(e){try{answer(e.id,parse(e.id,$('#paste').value))}catch(x){$('#amsg').textContent=x.message}},
plateAdd(){const o=V.pl,L=o.onderdelen.filter(i=>i.gram>0).map(i=>{const v=clean(i.waarden),x={id:'a'+uid(),n:i.naam,b:'',v,e:allEst(v),es:[`een foto of beschrijving (${who()})`],p:[],s:'schatting van '+who(),...(o.marge_procent>0?{mk:Math.round(o.marge_procent)}:{})};put('foods/'+x.id,x);return{f:x.id,g:+i.gram}});if(!L.length)return toast('Er is niets om toe te voegen.');const u=addItems(L.length>1?L.map(i=>({...i,r:'n',rn:o.gerecht||'Maaltijd van foto'})):L);V.desc='';V.sh={};const t=V.tpl;go(t?'foods':'diary');toast(`${o.gerecht||'Maaltijd'} toegevoegd`,u)},
tab(e){V.tab=e.id;render()},
newTpl(){const id=uid();put('meals/'+id,{name:'Nieuwe maaltijd',items:[],rep:{on:false,days:[0,1,2,3,4,5,6],meal:slot('')}});render();V.tb=null;tplSheet(id)},
tpl(e){V.tb=null;tplSheet(e.id)},tplDel(e){setTpl(m=>m.items.splice(+e.n,1));tplSheet(V.tid)},tplAdd:()=>go('add',{grp:null,tpl:V.tid,q:'',off:null}),
tplDone(){applyRep(today());tplFinish();closeSheet(true);render()},
tplRemove(){const id=V.tid,m=S.meals[id];put('meals/'+id,null);closeSheet(true);render();toast('Verwijderd',()=>{put('meals/'+id,m);render()})},
repDay(e){setTpl(m=>{const i=m.rep.days.indexOf(+e.n);i<0?m.rep.days.push(+e.n):m.rep.days.splice(i,1)});tplSheet(V.tid)},
useTpl(e){const m=S.meals[e.id],u=addItems(portion(m).map(i=>({...i,r:'n',rn:m.name,ri:e.id})));go('diary');toast(m.name+' toegevoegd',u)},
mealUp(e){const L=C().meals,i=L.findIndex(m=>m.id===e.id);let j=i-1;while(j>0&&L[j].off)j--;[L[i],L[j]]=[L[j],L[i]];saveCfg();render()},
mealOff(e){C().meals.find(m=>m.id===e.id).off=1;saveCfg();render()},
mealNew(){C().meals.push({id:uid(),name:'Nieuwe maaltijd'});saveCfg();render()},
keySet(){const k=$('#key').value.trim();if(!/^sk-ant-\S{20,}$/.test(k))return $('#kmsg').textContent='Dit is geen sleutel van Claude. Hij begint met sk-ant-.';KEY.set(k);render();toast('Sleutel bewaard')},
keyDel(){KEY.set('');render()},
async gkeySet(e,b){
  const k=$('#gkey').value.trim(),say=t=>{const m=$('#gmsg');if(m)m.textContent=t};
  if(!/^[\w.-]{30,}$/.test(k)||/^sk-/.test(k))return say('Dit lijkt geen sleutel van Google AI Studio. Kopieer hem opnieuw.');
  b.disabled=true;say('Sleutel controleren…');
  try{const r=await gem(GAPI+'?pageSize=1',null,k);if(!r.ok)throw Error(badKey(r)?'Google accepteert deze sleutel niet. Kopieer hem opnieuw.':'Google gaf een fout ('+r.status+'). '+r.msg);GKEY.set(k);render();toast('Gemini staat aan')}
  catch(x){b.disabled=false;say(x.message)}
},
gkeyDel(){GKEY.set('');render()},
newScript:()=>sheet(`<h3>Script bijwerken</h3><p>Dit gaat het makkelijkst op je computer. Je link blijft hetzelfde.</p><ol class="steps"><li>Open <a href="https://script.google.com/home" target="_blank" rel="noopener">script.google.com</a> en kies het script van je voedingsapp.</li><li>Vervang alle code door de nieuwe en sla op. <button data-a="copyCode">Kopieer de code</button></li><li>Kies Implementeren, dan Implementaties beheren en tik op het potlood.</li><li>Kies bij Versie: Nieuwe versie. Tik op Implementeren.</li><li>Kom terug en tik op Controleren.</li></ol><p id="smsg" class="sm" role="status"></p><button class="pri wide" data-a="checkScript">Controleren</button>`),
async checkScript(){$('#smsg').textContent='Controleren…';await syncHealth(true);if(localStorage.getItem('voeding-oud')==='1'||healthErr){if($('#smsg'))$('#smsg').textContent=healthErr||'Drive gebruikt nog de oude versie. Controleer of je bij Versie “Nieuwe versie” koos.';return}closeSheet(true);render();toast('Je script is bijgewerkt')},
async copyCode(e,b){try{await navigator.clipboard.writeText(await(await fetch('koppeling.gs')).text());b.textContent='Gekopieerd'}catch{b.textContent='Kopiëren lukte niet'}},
async link(e,b){
  const url=$('#lurl').value.trim(),say=t=>{const m=$('#lmsg');if(m)m.textContent=t};
  if(!/^https:\/\/script\.google\.com\/macros\/s\/[\w-]+\/exec$/.test(url))return say('Plak de hele link. Hij begint met https://script.google.com/macros/s/ en eindigt op /exec.');
  b.disabled=true;say('Koppelen…');
  try{await drive({action:'load'},url);LINK.set(url);await resetSync();await sync({user:true});if(!ask&&!$('#dlg').open)render();syncHealth(true)}
  catch(x){b.disabled=false;say(x.message)}
},
async syncPick(e){closeSheet(true);await sync({choice:e.id});render();toast(driveErr||'Je toestel is gelijk met Google Drive')},
undoChoice:()=>confirmBox('Vorige stand terugzetten?','Terugzetten',()=>undoChoice(),'Je gaat terug naar de gegevens die bij je laatste keuze zijn vervangen. Dit geldt daarna op al je toestellen.'),
sendNow(){force=true;sync({user:true});syncHealth(true)},
unlink:()=>confirmBox('Ontkoppelen van Google Drive?','Ontkoppelen',()=>{LINK.set('');driveErr='';resetSync();render()},'Je dagboek blijft op dit toestel en in Drive staan. Er komen geen nieuwe back-ups meer bij.'),
saveFile(){const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([backup()],{type:'application/json'}));a.download='voeding-'+today()+'.json';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),9e3)}
};
const fetchData=async u=>{const b=atob(u.split(',')[1]),a=new Uint8Array(b.length);for(let i=0;i<b.length;i++)a[i]=b.charCodeAt(i);return new Blob([a],{type:'image/jpeg'})};
const SUBMIT={
shAdd(){const t=$('#shx').value.trim();if(!t)return;setMenu(m=>m.xtra.push({id:uid(),t}));render();$('#shx').focus()},
por(){const g=num($('#prg').value),n=$('#prn').value.trim();if(!n||!(g>0))return toast('Vul een naam en een gewicht in.');const id=keep(A.x),x=copy(S.foods[id]),e=A.entry;x.p=(x.p||[]).filter(p=>p[0]!==n).concat([[n,g]]);put('foods/'+id,x);const tm=V.tm,pl=[V.date,V.meal];amount(x,e);if(!e){V.tm=tm;[V.date,V.meal]=pl;if($('#place'))placeChange()}$('#au').value=n;$('#aq').value='1';prev()},
off(){document.activeElement?.blur();DO.off()},
code(){const c=$('#code').value.replace(/\D/g,'');if(c.length>=8)found(c);else $('#smsg').textContent='Een barcode heeft minstens 8 cijfers.'},
extra(){const n=$('#ex').value.trim();if(!n)return;const o=copy(day(V.date));(o.extra??=[]).push({id:uid(),name:n});saveDay(V.date,o);closeSheet(true);render()},
quick(){const v={};for(const k of['kcal','prot','carb','fat']){const a=num($('#q_'+k).value);if(a!=null)v[k]=a}v.kcal??=(v.prot||0)*4+(v.carb||0)*4+(v.fat||0)*9;if(!v.kcal)return toast('Vul de calorieën in.');const x=blank({n:$('#qn').value.trim()||'Snel ingevuld',v,p:[['1 keer',100]],s:'snel ingevuld'});put('foods/'+x.id,x);const u=addItems([{f:x.id,g:100,q:1,u:'1 keer'}]);closeSheet(true);render();toast('Toegevoegd',u)}
};
const CH={
dob(t){const c=C();if(t.value&&t.value<today())c.dob=t.value;else delete c.dob;delete c.age;plan(true);if(c.phase==='self')c.setup=!!(c.sex&&ageNow());saveCfg();render()},
addMeal(t){V.meal=t.value;V.tm=null;placeChange()},addDate(t){if(t.value){V.date=t.value;V.tm=null;placeChange()}},addTime:t=>V.tm=t.value,
setTime(t){const o=copy(day(V.date));for(const i of o.items)if(i.m===V.mid&&(i.t||'')===t.dataset.old)setT(i,t.value);saveDay(V.date,o);t.dataset.old=t.value},repTime(t){setTpl(m=>{if(t.value)m.rep.t=t.value;else delete m.rep.t})},repDay(t){if(t.value&&t.value<=today()){V.rd=t.value;closeSheet(true);render(true)}},goDate(t){if(t.value)go('diary',{date:t.value})},
fld:t=>V.d[t.dataset.k]=t.value,...SUPCH,...MENUCH,grName:t=>GG.name=t.value,desc(){render()},
pn(t){const n=+t.dataset.n,a=V.d.p[0]?.[0];if(V.d.ng){V.d.p=[[t.value.trim()||'1 portie',V.d.p[0]?.[1]||0]];V.d.rn=V.d.rn||a}else{if(n===V.d.cp)V.d.rn??=V.d.p[n][0];V.d.p[n]=[t.value.trim(),V.d.p[n]?.[1]||0]}},
pg(t){const g=num(t.value);if(V.d.ng){if(g){const x=V.d;for(const k in x.v)x.v[k]=+(x.v[k]*100/g).toPrecision(5);x.p=[[x.p[0]?.[0]||'1 portie',g]];x.sc=g/100;x.sa=1;x.cp=0;delete x.ng;render()}return}const n=+t.dataset.n;if(n===V.d.cp){const x=V.d,w=x.p[n][1];if(!g)return render();if(g!==w){scaleV(x,w/g);x.rn??=x.p[n][0];x.sc=(x.sc||1)*g/w}}V.d.p[n]=[V.d.p[n]?.[0]||'',g||0];if(V.per&&!n)V.per=g||0;render()},
per(t){V.per=+t.value;V.open=!!$('details')?.open;render()},
val(t){const k=t.dataset.k,a=numUnit(t.value,k),q=V.per?V.per/100:1;if(a==null)delete V.d.v[k];else V.d.v[k]=+(a/q/(SK[k].x||1)).toPrecision(6);if(V.d.e)delete V.d.e[k];t.classList.remove('e');if(a!=null&&/[a-zµμ]/i.test(t.value))t.value=String(a).replace('.',',');checkDraw()},
cfg(t){const k=t.dataset.k,c=C();if(k==='sex'||k==='model')c[k]=t.value;else{const a=num(t.value);if(k==='kcal'){if(a>=800)c.kcal=a}else if(a)c[k]=a;else delete c[k]}if(k==='sex'||k==='kg'||k==='bf')plan(true);if(c.phase==='self')c.setup=!!(c.sex&&ageNow());saveCfg();if(k!=='model')render()},
mealName(t){if(t.value.trim()){C().meals.find(m=>m.id===t.dataset.id).name=t.value.trim();saveCfg()}},
tplName:t=>{if(t.value.trim())setTpl(m=>m.name=t.value.trim())},
tplG(t){const g=num(t.value);if(g)setTpl(m=>setQ(m.items[+t.dataset.n],g));tplSheet(V.tid)},tplPor(t){const n=num(t.value);if(n>0)setTpl(m=>m.por=n);tplSheet(V.tid)},
repOn(t){setTpl(m=>{m.rep??={days:[0,1,2,3,4,5,6],meal:slot('')};m.rep.on=t.checked;m.rep.from=today()});if(t.checked){const m=S.meals[V.tid],o=copy(day(today()));if(m.items.length&&!(o.ap||[]).includes(V.tid)&&m.items.every(i=>o.items.some(x=>x.f===i.f&&x.m===slot(m.rep.meal)))){(o.ap??=[]).push(V.tid);saveDay(today(),o)}}tplSheet(V.tid)},repMeal:t=>setTpl(m=>m.rep.meal=t.value),
pgram(t){V.pl.onderdelen[+t.dataset.n].gram=num(t.value)||0;plateSheet()},
async shot(t){const fl=t.files[0];if(!fl)return;const d=$('#desc');if(d)V.desc=d.value;try{V.sh[t.dataset.k]=await shrink(fl,V.v==='label'?1700:1300)}catch{return toast('Deze foto kan ik niet openen.')}render()},
async nevo(t){const fl=t.files[0],say=x=>$('#nmsg').textContent=x;if(!fl)return;say('Bestand lezen…');try{let b=await fl.arrayBuffer();if(new Uint8Array(b,0,2).join()==='80,75'){if(/\.xlsx$/i.test(fl.name))throw Error('Dit is een Excel-bestand. Kies het csv- of zipbestand.');b=await unzip(b)}const L=parseNevo(b);await tx('readwrite',o=>o.put(L,'big/nevo'));NEVO=L;render();toast(f(L.length,0)+' producten geladen')}catch(e){say(e.message)}},
async hist(t){const x=await t.files[0]?.text(),say=m=>{const e=$('#hmsg');if(e)e.textContent=m};if(!x)return;say('Dagen toevoegen…');try{const n=await addHistory(x);render();toast(n+' dagen uit Cronometer toegevoegd')}catch(e){say(e.message)}},
async openFile(t){const x=await t.files[0]?.text();if(x)confirmBox('Back-up terugzetten?','Terugzetten',async()=>{try{await restore(x);render();toast('Back-up teruggezet')}catch(e){toast(e.message)}},'Dit vervangt alles wat nu in de app staat.')}
};
document.addEventListener('click',e=>{const b=e.target.closest('[data-a]');if(b&&!b.disabled)DO[b.dataset.a]?.(b.dataset,b);const r=e.target.closest('[data-t]');document.querySelectorAll('.chart output').forEach(o=>{if(!r)o.textContent=''});if(r)tip(r)});
function tip(r){const o=r.closest('.chart').querySelector('output'),c=r.closest('.chart').getBoundingClientRect(),b=r.getBoundingClientRect();o.textContent=r.dataset.t;o.style.left=Math.max(0,Math.min(c.width-o.offsetWidth,b.left-c.left+b.width/2-o.offsetWidth/2))+'px'}
document.addEventListener('pointermove',e=>{const r=e.target.closest?.('[data-t]');if(r)tip(r)});
document.addEventListener('change',e=>{const c=e.target.dataset.c;if(c)CH[c]?.(e.target);if(e.target.id==='au'){const p=A.x.p.find(p=>p[0]===e.target.value),/* Typte je al een gewicht voordat je gram koos, dan blijft dat getal staan. */ty=A.ty;A.ty=0;const g=ty>=20&&ty===num($('#aq').value)?ty:A.g||100;$('#aq').value=p?'1':String(g).replace('.',',');prev();const r=readA();if(r)A.g=r.g}});
document.addEventListener('input',e=>{const t=e.target;
  if(t.dataset.g){const i=G.items[+t.dataset.g],a=num(t.value);if(a>0){setQ(i,a);$('#gk'+t.dataset.g).textContent=f(kcalOf(i),0);$('#gs').innerHTML=adjSum()}}
  if(t.id==='rq')mealPrev();
  if(t.id==='aq'){A.ty=num(t.value);prev();const r=readA();if(r)A.g=r.g}
  if(t.id==='q'){V.q=t.value;V.off=null;$('#res').innerHTML=results()}
  if(t.id==='mq')$('#ml').innerHTML=micList(food(micId),t.value.trim());
  if(t.id==='lq'){const L=t.value.trim()?search(t.value,'').filter(x=>x.id[0]==='u'||x.id[0]==='n'):similar(V.d.n,V.d.v,8);$('#ll').innerHTML=L.slice(0,12).map(x=>fItem(x,'likeIt')).join('')}
  if(t.id==='desc'){const b=$('[data-a=ask],[data-a=share]');V.desc=t.value;if(b)b.disabled=!(V.desc.trim()||V.sh.p1)}
  if(t.dataset.c==='fld')V.d[t.dataset.k]=t.value;
  if(['supF','supDose','supKcal','supQ','grName'].includes(t.dataset.c))CH[t.dataset.c](t)});
document.addEventListener('submit',e=>{e.preventDefault();SUBMIT[e.target.dataset.s]?.()});
document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='hidden'){if(flag.d)sync({quick:true})}else{reload().then(()=>{roll();sync();syncHealth()})}});
addEventListener('online',()=>sync());setInterval(()=>roll(),60000);
function normCfg(v){const c={...copy(DEF),...copy(v)};if(!c.mi){c.mi=1;if(!c.meals.some(isIntra))c.meals.push({id:'mi',name:'Tijdens training',intra:1})}return c}
/* Een ander tabblad kan intussen iets hebben gewijzigd. */
async function reload(){if($('#dlg').open||typing())return;const n=puts,d=await allDocs();if(n!==puts)return;const now=docsOf(),o=Object.fromEntries(Object.entries(d).filter(([k])=>goodKey(k)));let ch=false;for(const k of new Set([...Object.keys(now),...Object.keys(o)]))if(k!=='state/cfg'&&!same(now[k],o[k])){setDoc(k,o[k]??null);ch=true}if(o['state/cfg']&&!same(o['state/cfg'],now['state/cfg']))S.cfg=normCfg(o['state/cfg']);if(ch)refresh()}
/* ---------- Start ---------- */
async function load(){
  const d=await allDocs();S.foods={};S.days={};S.meals={};S.cfg=normCfg(d['state/cfg']||{});NEVO=d['big/nevo']||[];HEALTH=d['big/health']||null;
  for(const[k,v]of Object.entries(d)){const[c,...r]=k.split('/');if(c==='foods'||c==='days'||c==='meals')S[c][r.join('/')]=v}
  useIdx=null;
}
(async()=>{
  V.sh={};V.desc='';
  try{BASIS=await(await fetch('basis.json')).json();await load()}catch(e){$('#view').innerHTML='<p style="padding-top:24px">De app kan niet starten: '+esc(e.message||e)+'. Sluit hem en open hem opnieuw.</p>';return}
  if(history.state?.away)history.replaceState(null,'');
  await fixWeights();roll();render(true);navigator.storage?.persist?.().catch(()=>{});if(localStorage.getItem('voeding-csv')!=='3'){localStorage.setItem('voeding-csv','3');force=true}await loadSY();sync();syncHealth();
})();
if('serviceWorker'in navigator)navigator.serviceWorker.register('sw.js').catch(()=>{});
