'use strict';
/* ---------- Weekmenu en boodschappenlijst ----------
   Vult wat er per dag overblijft na je vaste maaltijden met avondeten en tussendoortjes, passend bij je calorieën en macro's.
   Bewaard in de instellingen (cfg.menu), zodat al je toestellen het hebben:
   {days:{datum:{din:{id,it:[[product,gram]],rest:1 als het de dag ervoor al is gekookt}|null, sn:[{id,it}]}}, pers, cook:2 bij koken voor twee dagen, no:[soorten], chk:{naam:1}, xtra:[{id,t}]}. */
const MKIND={kip:'Kip',rund:'Rund',vis:'Vis',varken:'Varken',vega:'Vegetarisch'};
const menuOf=()=>C().menu||{days:{},pers:1,no:[],chk:{},xtra:[]};
const setMenu=fn=>{const m=copy(menuOf());fn(m);m.at=Date.now();C().menu=m;saveCfg()};
const dinSlot=()=>(C().meals.find(m=>!m.off&&/avond|diner/i.test(m.name))||C().meals.find(m=>m.id==='m3'&&!m.off)||C().meals.find(m=>!m.off)).id;
const snSlot=()=>{const L=C().meals.filter(m=>!m.off&&!isIntra(m)&&m.id!==dinSlot());return(L.find(m=>/pre.?workout/i.test(m.name))||L.find(m=>/tussen|snack/i.test(m.name))||L[0]||{id:dinSlot()}).id};
const lunSlot=()=>C().meals.find(m=>!m.off&&/lunch/i.test(m.name))?.id;
const isLun=s=>String(s?.id).startsWith('l_');
const bas=n=>BASIS.find(x=>x.n===n);
const partV=it=>{const v={kcal:0,prot:0,carb:0,fat:0};for(const[id,g]of it){const x=food(id);if(x)for(const k in v)v[k]+=(x.v[k]||0)*g/100}return v};
const addV=(...L)=>{const o={kcal:0,prot:0,carb:0,fat:0};for(const v of L)for(const k in o)o[k]+=v[k]||0;return o};
/* Wat er die dag al staat of nog vanzelf bij komt, zonder wat uit het weekmenu in het dagboek is gezet. */
const isMenu=i=>String(i.r||'').startsWith('w.');
function fixedItems(d){
  const o=day(d),L=o.items.filter(i=>!isMenu(i));
  for(const[id,m]of Object.entries(S.meals))if(repOn(m,d)&&!(o.ap||[]).includes(id))L.push(...portion(m).map(i=>({...i,m:slot(m.rep.meal)})));
  return L;
}
const itemsV=L=>partV(L.map(i=>[i.f,i.g]));
const placed=(d,k)=>day(d).items.filter(i=>i.r===`w.${d}.${k}`);
/* Eigen avondeten: bewaarde maaltijden die niet vanzelf worden ingevuld. */
const ownDinners=()=>Object.entries(S.meals).filter(([,m])=>!m.solo&&!m.rep?.on&&m.items.length>1&&!/ontbijt|lunch|snack/i.test(m.name)&&(m.rep?.meal===dinSlot()||/avond|diner/i.test(m.name))).map(([id,m])=>({id:'m:'+id,n:m.name,own:1,it:portion(m).map(i=>[i.f,i.g])})).filter(r=>{const v=partV(r.it);return v.kcal>=350&&v.prot>=15});
const recipe=id=>GERECHT.find(g=>g.id===id)||HAPJE.find(g=>g.id===id)||LUNCH.find(g=>g.id===id)||ownDinners().find(g=>g.id===id);
const STAP={'Ei, rauw':50,'Tortilla, tarwe':60,Volkorenbrood:35,Witbrood:35,Bagel:85,Rijstwafel:8,Banaan:60,Appel:75};
const rondG=(n,g)=>{const s=STAP[n]||(g<30?1:5);return Math.max(s,Math.round(g/s)*s)};
/* Schaalt een gerecht naar de calorieën en het eiwit die je zoekt. */
function fitDinner(r,want){
  let best=null;
  const mk=(k,e)=>r.own?r.it.map(([f,g])=>[f,+(g*k).toFixed(1)]):r.items.map(([n,g,role])=>[bas(n).id,rondG(n,g*(role==='k'?k:role==='e'?e:1))]);
  for(const k of[.5,.6,.7,.8,.9,1,1.1,1.2,1.3,1.4,1.5,1.6])for(const e of r.own?[1]:[.65,.75,.85,1,1.1,1.2,1.3]){
    const it=mk(k,e),v=partV(it),c=Math.abs(v.kcal-want.kcal)/want.kcal*3+Math.max(0,want.prot-v.prot)/40+Math.max(0,v.prot-want.prot-8)/30+Math.max(0,v.fat-want.fat)/25;
    if(!best||c<best.c)best={c,it,v};
  }
  return best;
}
const wantDinner=left=>({kcal:Math.max(500,left.kcal<=800?left.kcal:Math.min(1100,Math.max(750,left.kcal-650))),prot:Math.min(65,Math.max(25,left.prot*.85)),fat:Math.max(10,left.fat*.8)});
const goalV=d=>onDay(d,()=>Object.fromEntries(['kcal','prot','carb','fat'].map(k=>[k,goal(k)])));
const minus=(a,b)=>Object.fromEntries(Object.keys(a).map(k=>[k,a[k]-(b[k]||0)]));
function pickDinner(d,left,used,prev,no){
  const want=wantDinner(left),wk=wd(d)<5,cnt={};for(const id of used){const r=recipe(id);if(r?.kind)cnt[r.kind]=(cnt[r.kind]||0)+1}
  const carb=r=>r.items?.find(i=>i[2]==='k')?.[0]||'';
  const all=[...GERECHT,...ownDinners()],L=all.filter(r=>!(r.kind&&no.includes(r.kind))),R=(L.some(r=>!used.includes(r.id))?L.filter(r=>!used.includes(r.id)):L.length?L:all).map(r=>{
    const b=fitDinner(r,want);let c=b.c+Math.random()*.7;
    if(prev){if(r.kind&&r.kind===prev.kind)c+=.5;if(carb(r)&&carb(r)===carb(prev))c+=.3}
    if((cnt[r.kind]||0)>=2)c+=.4;if(wk&&r.min>30)c+=.25;if(r.own)c-=.3;
    return{r,b,c}}).sort((a,b)=>a.c-b.c)[0];
  return{id:R.r.id,it:R.b.it};
}
const snScale=(h,k)=>h.items.map(([n,g])=>[bas(n).id,rondG(n,g*k)]);
function pickSnacks(left,used){
  if(left.kcal<150)return[];
  const o=[];
  for(const h of HAPJE)for(const k of[.6,.8,1,1.2,1.4,1.6]){const it=snScale(h,k),v=partV(it);if(v.kcal<=left.kcal*1.1&&v.kcal<620)o.push({h,it,v})}
  const cost=L=>{const v=addV(...L.map(x=>x.v));return Math.abs(left.kcal-v.kcal)/120+Math.max(0,v.fat-Math.max(4,left.fat))/10+Math.max(0,left.prot-v.prot)/30+Math.max(0,v.prot-left.prot-8)/20+L.reduce((a,x)=>a+used.filter(id=>id===x.h.id).length*.3,0)+(L.length-1)*.15+Math.random()*.35};
  const C1=o.map(x=>({L:[x]}));
  if(left.kcal>450)for(const x of o)for(const y of o)if(x.h.id<y.h.id&&!x.h.items.some(i=>y.h.items.some(j=>j[0]===i[0]&&i[0]!=='Honing')))C1.push({L:[x,y]});
  let best=null;for(const c of C1){const s=cost(c.L);if(!best||s<best.s)best={s,L:c.L}}
  return best?best.L.map(x=>({id:x.h.id,it:x.it})):[];
}
/* Alleen als er een maaltijd Lunch is die op deze dag nog leeg blijft en er ruimte voor is. */
function pickLunch(d,left,used){
  const m=lunSlot();if(!m||left.kcal<450||fixedItems(d).some(i=>i.m===m&&kcalOf(i)>50))return null;
  const no=menuOf().no,L=LUNCH.filter(h=>!(no.includes('vis')&&/zalm|tonijn/i.test(h.n))&&!(no.includes('kip')&&/kip/i.test(h.n))),k=Math.min(1.3,Math.max(.8,(left.kcal>900?600:left.kcal)/550));
  const c=h=>used.filter(id=>id===h.id).length+Math.random()*.8,h=L.map(h=>({h,c:c(h)})).sort((a,b)=>a.c-b.c)[0]?.h;return h?{id:h.id,it:snScale(h,k)}:null;
}
const eats=d=>fixedItems(d).some(i=>i.m===dinSlot()&&kcalOf(i)>0);
const dayLeft=d=>minus(goalV(d),itemsV(fixedItems(d)));
/* Is dit avondeten de dag ervoor al meegekookt? */
const isRest=d=>{const m=menuOf(),x=m.days[d]?.din,y=m.days[plus(d,-1)]?.din;return!!(x?.rest&&y&&!y.rest&&y.id===x.id)};
/* Maakt nieuwe dagen vanaf morgen. Dagen die al in je dagboek staan, blijven zoals ze zijn. */
function makeMenu(n){
  const old=menuOf(),days={},used=[],sUsed=[];let prev=null;
  for(let i=1;i<=n;i++){
    const d=plus(today(),i);
    if(placed(d,'din').length||placed(d,'sn0').length||placed(d,'sn1').length){days[d]=old.days[d]||{din:null,sn:[]}}
    else{
      let left=dayLeft(d),din=null;
      if(!eats(d)&&left.kcal>=350){const y=days[plus(d,-1)]?.din;if(old.cook===2&&y&&!y.rest&&!placed(plus(d,-1),'din').length)din={id:y.id,it:fitDinner(recipe(y.id),wantDinner(left)).it,rest:1};else din=pickDinner(d,left,used,prev,old.no);left=minus(left,partV(din.it))}
      const l=pickLunch(d,left,sUsed);if(l)left=minus(left,partV(l.it));const sn=[...(l?[l]:[]),...pickSnacks(left,sUsed)];days[d]={din,sn};
    }
    const x=days[d];if(x.din){used.push(x.din.id);prev=recipe(x.din.id)}sUsed.push(...x.sn.map(s=>s.id));
  }
  if(old.days[today()])days[today()]=old.days[today()];
  setMenu(m=>{m.days=days;m.chk={};m.n=n});
}
/* Zet avondeten en tussendoortjes van een dag in het dagboek. Vaste kenmerken voorkomen dubbele regels op je andere toestel. */
function placeDay(d){
  const x=menuOf().days[d];if(!x)return 0;const o=copy(day(d));let n=0;
  const add=(p,k,m)=>{if(!p||placed(d,k).length)return;const r=`w.${d}.${k}`,t=usualT(m);p.it.forEach(([f,g],i)=>{const y=food(f);if(!y)return;const z={f:keep(y),g,id:r+'.'+i,m,r,rn:recipe(p.id)?.n||'Weekmenu'};setT(z,isIntra(mealOf(d,m))?'':t,2);o.items.push(z)});n++};
  add(x.din,'din',dinSlot());x.sn.forEach((s,i)=>add(s,'sn'+i,isLun(s)&&lunSlot()||snSlot()));
  if(n)saveDay(d,o);return n;
}
const menuDays=()=>Object.keys(menuOf().days).filter(d=>d>=today()).sort();
const dayFull=d=>{const x=menuOf().days[d];return x&&[['din',x.din],...x.sn.map((s,i)=>['sn'+i,s])].filter(p=>p[1]).every(([k])=>placed(d,k).length)};
const itText=it=>it.map(([id,g])=>[food(id),g]).filter(x=>x[0]);
/* Naam en gewicht zoals je het koopt. */
const buy=(x,g)=>{const k=KOOP[x.n];return k&&/^(b|u)/.test(x.id)||k&&bas(x.n)?.id===x.id?[k[0],g*k[1]]:[x.n,g]};
const gText=g=>g>=1000?f(g/1000,1)+' kg':f(g<30?Math.round(g):Math.round(g/5)*5,0)+' g';

/* ---------- Schermen ---------- */
function menuView(){
  const m=menuOf(),D=menuDays(),pers=m.pers||1,open=D.filter(d=>d>=today()&&!dayFull(d)&&(m.days[d].din||m.days[d].sn.length));
  let h=back('Weekmenu')+`<p class="soft">Avondeten en tussendoortjes die passen bij je doel van ${f(goal('kcal'),0)} kcal${C().trial&&planOn()&&trialNext()?` (vanaf ${dname(C().trial.from,{weekday:'long',day:'numeric',month:'long'}).toLowerCase()} ${f(C().trial.kcal,0)} kcal)`:''}. Je vaste maaltijden en wat je al hebt gepland, zijn meegeteld.</p>`;
  h+=`<details class="mset" ${D.length&&!V.ms?'':'open'}><summary>${D.length?'Nieuw menu of voorkeuren':'Voorkeuren'}</summary><p class="sm" style="margin:10px 0 6px">Hoeveel dagen, vanaf morgen?</p><div class="chips" role="group" aria-label="Aantal dagen">${[3,5,7].map(n=>`<button data-a="mnN" data-n="${n}" aria-pressed="${(m.n||7)===n}">${n} dagen</button>`).join('')}</div>
  <p class="sm" style="margin:12px 0 6px">Voor hoeveel mensen kook je avondeten?</p><div class="chips" role="group" aria-label="Aantal personen">${[1,2,3,4].map(n=>`<button data-a="mnP" data-n="${n}" aria-pressed="${pers===n}">${n}</button>`).join('')}</div>
  <p class="sm" style="margin:12px 0 6px">Hoe vaak wil je koken?</p><div class="chips" role="group" aria-label="Hoe vaak koken">${[[1,'Elke dag'],[2,'Eén keer voor twee dagen']].map(([n,l])=>`<button data-a="mnC" data-n="${n}" aria-pressed="${(m.cook||1)===n}">${l}</button>`).join('')}</div>
  <p class="sm" style="margin:12px 0 6px">Wat wil je eten?</p><div class="chips" role="group" aria-label="Soorten avondeten">${Object.entries(MKIND).map(([k,l])=>`<button data-a="mnK" data-id="${k}" aria-pressed="${!m.no.includes(k)}">${l}</button>`).join('')}</div>
  <button class="pri wide" style="margin-top:14px" data-a="mnMake">${D.length?'Nieuw menu maken':'Weekmenu maken'}</button></details>`;
  if(!D.length)return h;
  h+=`<div class="tools" style="margin-top:14px"><button class="pri" data-a="shop">Boodschappenlijst</button>${open.length?`<button data-a="mnAll">Alles in mijn dagboek</button>`:''}</div>`;
  for(const d of D){
    const x=m.days[d],full=dayFull(d),fx=fixedItems(d),pv=(k,p)=>{const L=placed(d,k);return L.length?itemsV(L):p?partV(p.it):null};
    const dv=pv('din',x.din),sv=x.sn.map((s,i)=>pv('sn'+i,s)),t=addV(itemsV(fx),...[dv,...sv].filter(Boolean));
    const row=(k,p,v,sub)=>{const r=recipe(p.id),n=placed(d,k)[0]?.rn||r?.n||'Gerecht';return`<li><button class="item" data-a="mnDish" data-id="${d}" data-k="${k}"><span><b>${esc(n)}</b><small>${sub}</small></span><span class="num">${f(v.kcal,0)}</span></button></li>`};
    h+=`<section class="mday"><header class="row"><h2 class="g">${cap(dname(d,{weekday:'long',day:'numeric',month:'short'}))}</h2>${full&&(x.din||x.sn.length)?'<span class="soft sm">In je dagboek</span>':x.din||x.sn.length?`<button data-a="mnDay" data-id="${d}">Zet in dagboek</button>`:''}</header>
    <ul class="list">${x.sn.map((s,i)=>row('sn'+i,s,sv[i],isLun(s)?'Lunch':'Tussendoor')).join('')}${x.din?row('din',x.din,dv,`Avondeten${isRest(d)?' · al gekookt':recipe(x.din.id)?.min?' · '+recipe(x.din.id).min+' minuten':''} · ${f(dv.prot,0)} g eiwit · ${f(dv.carb,0)} g koolh. · ${f(dv.fat,0)} g vet`):`<li><button class="item" data-a="mnPick" data-id="${d}"><span><b>${eats(d)?'Avondeten staat al in je dagboek':'Geen avondeten gepland'}</b><small>${eats(d)?'Tik om er toch iets bij te kiezen':'Tik om iets te kiezen'}</small></span></button></li>`}</ul>
    <p class="soft sm" style="margin-top:6px">Hele dag: <b>${f(t.kcal,0)}</b> kcal · ${f(t.prot,0)} g eiwit · ${f(t.carb,0)} g koolhydraten · ${f(t.fat,0)} g vet</p></section>`;
  }
  return h+'<p class="soft sm" style="margin-top:16px">Alle gewichten zijn voor jou alleen, behalve in het recept en op de boodschappenlijst als je voor meer mensen kookt.</p>';
}
function dishSheet(d,k){
  const x=menuOf().days[d];if(!x)return;const p=k==='din'?x.din:x.sn[+k.slice(2)];if(!p)return;
  const r=recipe(p.id),L=placed(d,k),it=L.length?L.map(i=>[i.f,i.g]):p.it,v=partV(it),pers=k==='din'?menuOf().pers||1:1,rest=k==='din'&&isRest(d),two=k==='din'&&!rest&&isRest(plus(d,1)),next=two?menuOf().days[plus(d,1)].din.it:[];
  /* Bij koken voor twee dagen staat alles voor beide dagen in de lijst van de eerste dag. */
  const tot=[...it];for(const[f,g]of next){const i=tot.findIndex(z=>z[0]===f);if(i<0)tot.push([f,g]);else tot[i]=[f,tot[i][1]+g]}
  sheet(`<h3 tabindex="-1" autofocus style="outline:0">${esc(L[0]?.rn||r?.n||'Gerecht')}</h3><p class="soft sm">${r?.min?r.min+' minuten · ':''}${f(v.kcal,0)} kcal · ${f(v.prot,0)} g eiwit · ${f(v.carb,0)} g koolhydraten · ${f(v.fat,0)} g vet${pers>1?' per persoon':''}</p>
  ${rest?'<p>Dit heb je de dag ervoor al gekookt. Hieronder staat wat er in jouw portie zit.</p>':two?`<p>Je kookt meteen voor twee dagen. Jouw portie is vandaag ${f(v.kcal/partV(tot).kcal*100,0)}% van het geheel${pers>1?', gedeeld door '+pers:''}. Bewaar de rest afgedekt in de koelkast.</p>`:''}
  <h4>Ingrediënten${two?' voor twee dagen':''}${pers>1?` voor ${pers} personen`:''}</h4><ul class="ing">${itText(tot).map(([y,g])=>{const[n,w]=buy(y,g*pers);return`<li><b>${gText(w)}</b> ${esc(n)}</li>`}).join('')}</ul>
  ${pers>1?`<p class="soft sm">Jouw deel is 1/${pers}. Eten anderen minder, weeg dan je eigen portie af.</p>`:''}
  ${r?.steps&&!rest?`<h4>Zo maak je het</h4><ol class="steps">${r.steps.map(s=>`<li>${esc(s)}</li>`).join('')}</ol><p class="soft sm">Kruiden naar smaak. Vlees, vis en droge rijst of pasta zijn vóór het koken gewogen.</p>`:''}
  <div class="menu" style="margin-top:14px">${L.length?`<button class="wide" data-a="mnOpen" data-id="${d}">Bekijken in je dagboek</button>`:`<button class="wide" data-a="mnPick" data-id="${d}" data-k="${k}">${k==='din'?'Ander gerecht':'Iets anders'}</button><button class="wide" data-a="mnDrop" data-id="${d}" data-k="${k}">${k==='din'?'Niet koken op deze dag':'Weghalen'}</button>`}<button class="wide" data-a="close">Sluiten</button></div>`);
}
/* Kiezen uit alle gerechten of tussendoortjes, al omgerekend naar deze dag. */
function pickSheet(d,k='din'){
  const x=menuOf().days[d],no=menuOf().no,din=k==='din';let left=dayLeft(d);
  if(!din){if(x.din)left=minus(left,partV(x.din.it));x.sn.forEach((s,i)=>{if('sn'+i!==k)left=minus(left,partV(s.it))})}
  const L=din?[...ownDinners(),...GERECHT.filter(r=>!no.includes(r.kind))].map(r=>({r,it:fitDinner(r,wantDinner(left)).it})):(isLun(x.sn[+k.slice(2)])?LUNCH:HAPJE).map(h=>{const base=partV(snScale(h,1)).kcal,s=Math.min(1.4,Math.max(.6,left.kcal/base));return{r:h,it:snScale(h,s)}});
  V.mp={d,k,L};
  sheet(`<h3 tabindex="-1" autofocus style="outline:0">${din?'Avondeten':isLun(x.sn[+k.slice(2)])?'Lunch':'Tussendoor'} voor ${dname(d,{weekday:'long',day:'numeric',month:'short'}).toLowerCase()}</h3><ul class="list">${L.map((o,i)=>{const v=partV(o.it);return`<li><button class="item" data-a="mnSet" data-n="${i}"><span><b>${esc(o.r.n)}</b><small>${o.r.own?'Eigen maaltijd · ':''}${o.r.min?o.r.min+' minuten · ':''}${f(v.prot,0)} g eiwit · ${f(v.carb,0)} g koolh. · ${f(v.fat,0)} g vet</small></span><span class="num">${f(v.kcal,0)}</span></button></li>`}).join('')}</ul><button class="wide" style="margin-top:12px" data-a="close">Sluiten</button>`);
}

/* ---------- Boodschappen ---------- */
const AFD=[['Groente en fruit',/spinazie|spinach|broccoli|bloemkool|paprika|tomaat|tomaten$|cherrytom|komkommer|\bsla\b|rucola|wortel|\bui\b|knoflook|prei|courgette|kool\b|kool,|spruit|champignon|aardappel|krieltjes|citroen|banaan|banana|\bappel\b|kiwi|druiven|sperzie|green beans|groenten|fruit|avocado|mango|peer|mandarijn|carrot|cucumber|potato|capsicum|bessen|berr|frambo/i],
['Vlees, vis en vega',/kip|chicken|gehakt|beef|biefstuk|kalkoen|varkens|zalm|salmon|kabeljauw|tilapia|garnalen|tonijn|tofu|tempeh|ham\b|vlees|vis\b/i],
['Zuivel en eieren',/skyr|kwark|yoghurt|yogurt|melk$|melk\b|kaas|feta|boter\b|eieren|\bei\b|\begg|ricotta|slagroom|pudding/i],
['Brood en ontbijt',/brood|bread|bagel|tortilla|rijstwafel|rice cake|wasa|havermout|havervlok|oats|muesli|cornflakes|smacks|jam\b|pindakaas|peanut|honing|honey|cruesli|beschuit|cracker/i],
['Rijst, pasta en blikken',/rijst|rice|pasta|fusilli|spaghetti|mie\b|couscous|linzen|bonen|beans|mais|tomatenblokjes|tomatenpuree|tomatensaus|appelmoes|kokosmelk|olijven|quinoa/i],
['Diepvries',/diepvries|frozen|vriesvers|friet|doperwten|edamame|roomijs/i],
['Drinken',/monster|\bcola|\bcoke|energy|\bwater\b|\blimo|\bsap|koffie|\bthee/i]];
const HUIS=/^(olijfolie|zonnebloemolie|sojasaus|mosterd|honing|knoflook|sesamzaad|roomboter)$/i;
const SHOPNL=[[/^skyr naturel/i,'Skyr naturel'],[/^egg,/i,'Eieren'],[/^banan/i,'Banaan'],[/^spinach/i,'Spinazie'],[/^kiwi/i,'Kiwi'],[/^carrots?,/i,'Wortel'],[/^green beans/i,'Sperziebonen'],[/^blueberries/i,'Blauwe bessen, diepvries'],[/^broccoli, frozen/i,'Broccoli, diepvries']];
const STUKS={Eieren:50,Banaan:120,Citroen:60,Appel:150,Kiwi:75,Bagel:85,'Tortilla, tarwe':60,'Tomatenblokjes, blik':400,'Rode paprika':150,Komkommer:350,Ui:100,'Tonijn in water':110,Tomaat:90,Rijstwafel:8,Courgette:300,Sla:200,Tomatenpuree:70};
const stukNm={'Tomatenblokjes, blik':['blik','blikken'],'Tonijn in water':['blikje','blikjes'],Tomatenpuree:['blikje','blikjes'],Sla:['krop','kroppen']};
function shopList(all=V.sa!==false){
  const m=menuOf(),pers=m.pers||1,O={},put1=(x,i,g,k=1)=>{
    if(!x||isSup(x)||/^g_/.test(x.id)||/creatin|flavor|flavour|\bwater$/i.test(x.n)||!(x.v.kcal>0)&&!/cola|monster/i.test(x.n))return;
    let[n,w]=buy(x,g*k);if(!x.b||/^c/.test(x.id)&&/raw|fresh|frozen/i.test(x.n))n=SHOPNL.find(s=>s[0].test(n))?.[1]||n;
    const o=O[n]??={n,g:0,por:0,b:x.b||'',u:null};if(x.ng)o.por+=g/100*k;else o.g+=w;
    if(!STUKS[n]&&!x.ng&&i?.u&&i.q&&!/portie|gram|\bg\b|lepel|\d/i.test(i.u.replace(/^1 /,''))){o.u=[i.u.replace(/^1 /,''),i.g/i.q]}
  };
  for(const d of menuDays()){
    if(d<=today())continue;const x=m.days[d];
    for(const[k,p]of[['din',x.din],...x.sn.map((s,i)=>['sn'+i,s])]){const L=placed(d,k),f=k==='din'?pers:1;if(L.length)for(const i of L)put1(food(i.f),i,i.g,f);else if(p)for(const[id,g]of p.it)put1(food(id),null,g,f)}
    if(all)for(const i of fixedItems(d))put1(food(i.f),i,i.g);
  }
  const G={};
  for(const o of Object.values(O)){
    const s=STUKS[o.n],a=[];
    if(o.g){if(s){const n=Math.ceil(o.g/s-.1)||1;a.push(o.n==='Rijstwafel'?`${n} stuks`:`${n} ${stukNm[o.n]?stukNm[o.n][n>1?1:0]:n>1?'stuks':'stuk'}`)}else if(o.u)a.push(`${Math.ceil(o.g/o.u[1]-.1)} ${o.u[0]==='snee'?'sneetjes':'× '+o.u[0]}`);else a.push(/melk$|monster|\bcola\b|\bcoke/i.test(o.n)?gText(o.g).replace('kg','liter').replace(/ g$/,' ml'):gText(Math.max(o.g,5)))}
    if(o.por)a.push(`${f(Math.ceil(o.por*2)/2)} ${o.por>1?'porties':'portie'}`);
    o.a=a.join(' + ');const dep=HUIS.test(o.n)?'Heb je misschien nog in huis':/monster|\bcola\b|\bcoke/i.test(o.n)?'Drinken':/diepvries|frozen|vriesvers|forest fruit/i.test(o.n)?'Diepvries':/honing|pindakaas/i.test(o.n)?'Brood en ontbijt':/tomatenblok|tomatenpuree|tomatensaus|kokosmelk|appelmoes|rijstwafel|rice cake/i.test(o.n)?(/wafel|cake/i.test(o.n)?'Brood en ontbijt':'Rijst, pasta en blikken'):AFD.find(z=>z[1].test(o.n))?.[0]||'Overig';
    (G[dep]??=[]).push(o);
  }
  return[...AFD.map(a=>a[0]),'Overig','Heb je misschien nog in huis'].filter(k=>G[k]).map(k=>[k,G[k].sort((a,b)=>a.n.localeCompare(b.n,'nl'))]);
}
function shopView(){
  const m=menuOf(),all=V.sa!==false,G=shopList(all),n=G.reduce((a,g)=>a+g[1].length,0)+m.xtra.length,done=G.flatMap(g=>g[1]).filter(o=>m.chk[o.n]).length+m.xtra.filter(x=>m.chk['x:'+x.id]).length,D=menuDays().filter(d=>d>today());
  const li=(key,t,a,x='')=>`<li class="row"><label class="chk g ${m.chk[key]?'off':''}"><input type="checkbox" data-c="shChk" data-k="${esc(key)}" ${m.chk[key]?'checked':''}><span>${t}</span><span class="soft">${a}</span></label>${x}</li>`;
  if(!D.length)return back('Boodschappenlijst')+'<p class="note">Maak eerst een weekmenu, dan staat hier wat je nodig hebt.</p>';
  let h=back('Boodschappenlijst')+`<p class="soft">Voor ${dname(D[0],{weekday:'long',day:'numeric',month:'short'}).toLowerCase()}${D.length>1?' t/m '+dname(D.at(-1),{weekday:'long',day:'numeric',month:'short'}).toLowerCase():''}${(m.pers||1)>1?`, avondeten voor ${m.pers} personen`:''}. <span id="shn">${done} van ${n}</span> afgevinkt.</p>
  <div class="chips" style="margin-top:12px" role="group" aria-label="Wat staat er op de lijst"><button data-a="shAll" data-n="1" aria-pressed="${all}">Alles</button><button data-a="shAll" data-n="0" aria-pressed="${!all}">Alleen uit het weekmenu</button></div>`;
  for(const[k,L]of G)h+=`<h2>${k}</h2><ul class="list shop">${L.map(o=>li(o.n,`${esc(o.n)}${o.b?` <small class="soft">${esc(o.b)}</small>`:''}`,o.a)).join('')}</ul>`;
  h+=`<h2>Zelf toegevoegd</h2><ul class="list shop">${m.xtra.map(x=>li('x:'+x.id,esc(x.t),'',`<button class="bare" data-a="shDel" data-id="${x.id}" aria-label="${esc(x.t)} weghalen">×</button>`)).join('')}</ul><form data-s="shAdd" class="row" style="margin-top:10px"><input class="g" id="shx" placeholder="Bijvoorbeeld wc-papier" aria-label="Zelf iets toevoegen" autocomplete="off"><button>Toevoegen</button></form>
  <button class="wide" style="margin-top:18px" data-a="shShare">Lijst delen of kopiëren</button><p class="soft sm" style="margin-top:12px">Bij producten uit Cronometer zonder gewicht zie je porties. Supplementen staan er niet op.</p>`;
  return h;
}
function menuCard(){
  const x=menuOf().days[today()],L=menuDays().filter(d=>d>today());
  if(x?.din){const r=recipe(x.din.id);return`<button class="adv" data-a="mnTon">${gi('avond')}<small>Vanavond uit je weekmenu</small><b>${esc(placed(today(),'din')[0]?.rn||r?.n||'Avondeten')}</b><span>${isRest(today())?'Al gekookt. ':r?.min?r.min+' minuten. ':''}Tik voor het recept.</span></button>`}
  return`<button class="adv" data-a="weekmenu">${gi('agenda')}<small>Weekmenu</small><b>${L.length?`${L.length} ${L.length>1?'dagen':'dag'} gepland`:'Wat eet je deze week?'}</b><span>${L.length?'Bekijk je menu en boodschappenlijst.':'Avondeten en tussendoortjes die passen bij je doel, met boodschappenlijst.'}</span></button>`;
}
const MENU={
weekmenu(){V.ms=0;go('menu')},shop:()=>go('shop'),
mnN(e){setMenu(m=>m.n=+e.n);V.ms=1;render()},mnP(e){setMenu(m=>m.pers=+e.n);V.ms=1;render()},
mnC(e){setMenu(m=>m.cook=+e.n);V.ms=1;render()},
mnK(e){const m=menuOf(),off=m.no.includes(e.id);if(!off&&m.no.length>=Object.keys(MKIND).length-1)return toast('Laat minstens één soort aan staan.');setMenu(m=>{m.no=off?m.no.filter(k=>k!==e.id):[...m.no,e.id]});V.ms=1;render()},
mnMake(){const old=copy(menuOf());makeMenu(old.n||7);V.ms=0;render(true);toast('Weekmenu gemaakt',Object.keys(old.days).length?()=>{C().menu=old;saveCfg();render()}:undefined)},
mnDish:e=>dishSheet(e.id,e.k),mnTon:()=>dishSheet(today(),'din'),mnPick:e=>pickSheet(e.id,e.k||'din'),mnOpen:e=>go('diary',{date:e.id}),
mnSet(e){const{d,k,L}=V.mp,o=L[+e.n];if(!o)return;setMenu(m=>{const p={id:o.r.id,it:o.it},x=m.days[d]??={din:null,sn:[]};if(k==='din')x.din=p;else{const i=+k.slice(2);if(x.sn.some((s,j)=>j!==i&&s.id===p.id))return;x.sn[i]=p}});closeSheet(true);render()},
mnDrop(e){const old=copy(menuOf());setMenu(m=>{const x=m.days[e.id];if(e.k==='din')x.din=null;else x.sn.splice(+e.k.slice(2),1)});closeSheet(true);render();toast('Weggehaald',()=>{C().menu=old;saveCfg();render()})},
mnDay(e){const d=e.id,old=copy(day(d)).items.map(i=>i.id);if(placeDay(d)){render();toast(cap(dname(d,{weekday:'long'}))+' staat in je dagboek',()=>{const o=copy(day(d));o.items=o.items.filter(i=>old.includes(i.id)||!isMenu(i));saveDay(d,o);render()})}},
mnAll(){const D=menuDays().filter(d=>!dayFull(d)),had=Object.fromEntries(D.map(d=>[d,day(d).items.map(i=>i.id)]));const n=D.filter(placeDay).length;render();toast(`${n} ${n===1?'dag staat':'dagen staan'} in je dagboek`,()=>{for(const d of D){const o=copy(day(d));o.items=o.items.filter(i=>had[d].includes(i.id)||!isMenu(i));saveDay(d,o)}render()})},
shAll(e){V.sa=e.n==='1';render()},shDel(e){setMenu(m=>{m.xtra=m.xtra.filter(x=>x.id!==e.id);delete m.chk['x:'+e.id]});render()},
async shShare(){
  const m=menuOf(),t=[...shopList().map(([k,L])=>[k,L.filter(o=>!m.chk[o.n]).map(o=>`- ${o.n}: ${o.a}`)]),['Zelf toegevoegd',m.xtra.filter(x=>!m.chk['x:'+x.id]).map(x=>'- '+x.t)]].filter(x=>x[1].length).map(([k,L])=>k+'\n'+L.join('\n')).join('\n\n');
  try{if(navigator.share&&matchMedia('(pointer:coarse)').matches)await navigator.share({title:'Boodschappen',text:t});else{await navigator.clipboard.writeText(t);toast('Lijst gekopieerd')}}catch(e){if(e.name!=='AbortError')toast('Delen lukte niet.')}
}
};
const MENUCH={shChk(t){const k=t.dataset.k;setMenu(m=>{if(t.checked)m.chk[k]=1;else delete m.chk[k]});t.closest('label').classList.toggle('off',t.checked);const B=[...document.querySelectorAll('[data-c=shChk]')];$('#shn').textContent=`${B.filter(b=>b.checked).length} van ${B.length}`}};
