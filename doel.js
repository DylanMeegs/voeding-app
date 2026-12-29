'use strict';
/* ---------- Gewicht, vet en kracht uit je health dashboard ----------
   Het script in Drive (koppeling.gs) haalt deze reeksen uit dashboard.html. Ze blijven op het toestel en gaan niet mee in de back-up. */
let HEALTH=null;
const setHealth=h=>{if(!h?.labels?.length||HEALTH&&(HEALTH.stamp||0)>(h.stamp||0))return false;HEALTH=h;tx('readwrite',o=>o.put(h,'big/health')).catch(()=>{});return true};
const serie=k=>HEALTH?HEALTH.labels.map((d,i)=>[d,HEALTH[k]?.[i]??null]):[];
const mean=a=>a.length?a.reduce((x,y)=>x+y,0)/a.length:null;
const median=a=>{const s=[...a].sort((x,y)=>x-y),n=s.length;return n?(s[(n-1)>>1]+s[n>>1])/2:null};
const nday=d=>Math.round(dt(d)/864e5);
/* Gemiddelde van de laatste metingen, als die niet te oud zijn. */
const recent=(k,n)=>{const L=serie(k).filter(([d,v])=>v!=null&&d>plus(today(),-n-14)).slice(-n);return L.length>=3?mean(L.map(x=>x[1])):null};
const weight=()=>recent('weight',7)??C().kg??null;
const fatPct=()=>recent('body_fat',14)??C().bf??null;
const ageNow=()=>{const b=C().dob;if(!b)return C().age||null;const t=today();return+t.slice(0,4)-+b.slice(0,4)-(t.slice(5)<b.slice(5)?1:0)};
/* Rechte lijn door punten [x,y]: helling per dag en de onzekerheid daarvan. */
function trend(p,noise=0){
  const n=p.length;if(n<4)return null;const mx=mean(p.map(a=>a[0])),my=mean(p.map(a=>a[1])),q=p.reduce((s,a)=>s+(a[0]-mx)**2,0);if(!q)return null;
  const b=p.reduce((s,a)=>s+(a[0]-mx)*(a[1]-my),0)/q,r=p.reduce((s,a)=>s+(a[1]-my-b*(a[0]-mx))**2,0)/(n-2);
  return{b,se:Math.sqrt((r+noise**2)/q),n,span:Math.max(...p.map(a=>a[0]))-Math.min(...p.map(a=>a[0]))};
}
/* Inname per dag. Voor dagen uit Cronometer geldt het getal van het health dashboard, dat onvolledige dagen (uit eten) aanvult.
   Voor dagen in deze app geldt wat je invulde; een dag die ver onder je normale inname ligt, telt niet mee. */
function intake(from){
  const H=Object.fromEntries(serie('kcal_in').filter(x=>x[1]!=null)),L=[];
  for(let d=from;d<today();d=plus(d,1)){const o=S.days[d],own=o?.items.length&&o.src!=='cron',z=own?kcalWeigh(kcalRange(o.items)):null,v=own?z.v:H[d]??(o?.items.length?total(o.items).kc:null);if(v)L.push({d,v,w:own?z.w:1,h:own?kcalRange(o.items).h:0,ok:!own&&H[d]!=null})}
  const m=median(L.map(x=>x.v));return L.filter(x=>x.ok||x.v>=m*.65);
}
/* Onderhoud = wat je at min wat je gewicht liet zien (7.700 kcal per kg). */
function energy(start){
  const marks=(HEALTH?.marks||[]).filter(d=>d<=today()),from=[plus(today(),-28),marks.at(-1)||'',start?plus(start,5):''].sort().pop();
  const w=serie('weight').filter(([d,v])=>v!=null&&d>=from),t=trend(w.map(([d,v])=>[nday(d),v])),I=intake(from);
  if(!t||t.n<8||t.span<13||I.length<10)return null;
  const W=I.reduce((a,x)=>a+x.w,0);if(W<8)return null;
  const wm=g=>I.reduce((a,x)=>a+x.w*g(x),0)/W,m=wm(x=>x.v),sd=Math.sqrt(wm(x=>(x.v-m)**2));
  /* Schattingen kunnen allemaal dezelfde kant op afwijken, dus hun marge middelt niet uit. */
  return{kcal:m-t.b*7700,err:Math.hypot(t.se*7700,sd/Math.sqrt(W),wm(x=>x.h)/2),intake:m,n:I.length,est:I.filter(x=>x.w<.9).length,week:t.b*7};
}
/* Kracht: geschat maximum per oefening en uitvoering over 12 weken, in procent per maand. */
function lifts(){
  const from=plus(today(),-84),L=[];
  for(const[n,v,p]of HEALTH?.lifts||[]){const q=p.filter(x=>x[0]>=from).map(x=>[nday(x[0]),Math.log(x[1])]),t=trend(q,.02);if(!t||t.span<21)continue;const b=t.b*3000,se=t.se*3000;L.push({n,v,b,s:b>Math.max(.5,se)?1:b<-Math.max(.5,se)?-1:0})}
  if(L.length<4)return null;
  const up=L.filter(x=>x.s>0).length,down=L.filter(x=>x.s<0).length,r=(up-down)/L.length;
  return{L,n:L.length,up,down,s:r>=.2?1:r<=-.2?-1:0};
}
/* ---------- Spier of vet: vetvrije massa over meerdere weken ----------
   Vetvrije massa = gewicht × (1 − vetpercentage). Vanaf SCHAAL komen alle metingen uit openScale. Oudere metingen rekent het dashboard om;
   die tellen mee voor je vetpercentage, maar niet voor deze trend, zodat een foutje in de omrekening nooit op spier of vet lijkt.
   Een weegschaal meet dit grof en vocht telt mee, dus pas na vier weken volgt een oordeel. */
const SCHAAL='2026-12-27';
function compFrom(){const p=C().plan;return[plus(today(),-56),SCHAAL,p?.sw&&p.start?plus(p.start,7):''].sort().pop()}
function composition(){
  const from=compFrom(),B=Object.fromEntries(serie('body_fat')),P=serie('weight').filter(([d,w])=>d>=from&&w!=null&&B[d]!=null).map(([d,w])=>[nday(d),w,w*B[d]/100]);
  const W=trend(P.map(x=>[x[0],x[1]])),F=trend(P.map(x=>[x[0],x[2]])),L=trend(P.map(x=>[x[0],x[1]-x[2]]));
  if(!W||W.n<12||W.span<27)return null;
  /* Metingen van dagen na elkaar lijken op elkaar; daarom telt de onzekerheid ruimer. */
  const sure=t=>Math.abs(t.b)>t.se*2.5?Math.sign(t.b):0,kg=W.b*W.span,l=sure(L),v=sure(F);let s='gemengd';
  if(kg>=.5){if(v>0&&F.b>=.6*W.b)s='vet';else if(l>0&&L.b>=.6*W.b)s='spier'}
  else if(kg<=-.5){if(l<0&&L.b<=.35*W.b)s='verlies';else if(v<0&&F.b<=.75*W.b)s='vetverlies'}
  else if(l>0&&v<0)s='ruil';
  return{s,w:kg,l:L.b*W.span,f:F.b*W.span,weeks:Math.round(W.span/7)};
}
/* ---------- Advies: cutten, onderhouden of bulken ----------
   De grenzen gaan over je werkelijke vetpercentage, dus ze schuiven niet mee met een andere weegschaal-app.
   Vetgrenzen voor mannen; voor vrouwen liggen ze 8 punten hoger. Een fase loopt door tot zijn eigen grens, zodat het advies niet heen en weer springt. */
const FASE={cut:'cutten',main:'onderhouden',bulk:'bulken'};
const GRENS={cutTot:12,bulkVan:14.5,bulkTot:17};
function decide(fat,cur,weeks,lift,ready){
  if(fat==null)return'main';
  if(cur==='cut'){if(fat<=GRENS.cutTot)return'bulk';if(weeks>=12||lift?.s<0&&ready!=null&&ready<45)return'main';return'cut'}
  if(cur==='bulk')return fat>=GRENS.bulkTot?'cut':'bulk';
  if(fat<=GRENS.bulkVan)return'bulk';if(fat>=GRENS.bulkTot)return'cut';
  return lift?.s>0?'main':'cut';
}
function advice(){
  const c=C(),off=c.sex==='v'?8:0,raw=fatPct(),fat=raw==null?null:raw-off,p=c.plan,weeks=p?(nday(today())-nday(p.start))/7:0,L=lifts(),ready=recent('readiness',14);
  const cur=p?.rest&&weeks<2?null:p?.ph==='main'?null:p?.ph;
  let ph=decide(fat,cur,weeks,L,ready);if(p?.rest&&weeks<2&&c.phase!=='main')ph='main';
  const robust=fat!=null&&[-3,3].every(s=>decide(fat+s,cur,weeks,L,ready)===ph);
  return{ph,fat:raw,off,L,ready,weeks,robust,comp:composition(),rest:ph==='main'&&(p?.ph==='cut'||!!p?.rest)};
}
/* Tempo in procent van je gewicht per week. */
function rate(ph,a){
  if(ph==='main')return 0;const fat=a.fat==null?null:a.fat-a.off;
  const s=a.comp?.s;
  if(ph==='bulk')return s==='spier'?.3:s==='vet'?a.L?.s>0?.1:.2:a.L?.s>0?.2:.3;
  return s==='verlies'?-.4:fat!=null&&fat<=14||a.L?.s<0?-.5:-.7;
}
/* Macro's voor een krachtsporter: genoeg eiwit om te herstellen, 0,8 gram vet per kg (binnen 0,6 tot 1), de rest koolhydraten voor je training. */
const EIWIT={cut:2.2,main:1.8,bulk:1.8};
function split(ph,kcal,kg){const prot=Math.round(EIWIT[ph]*kg/5)*5,fat=Math.round(.8*kg/5)*5;return{prot,fat,carb:Math.max(0,Math.round((kcal-prot*4-fat*9)/4))}}
/* Rekent één keer per week opnieuw, of meteen als je doel verandert. Per week schuift je onderhoud hooguit 150 kcal, zodat vocht je doel niet laat springen. */
function plan(force){
  const c=C();if(c.phase==='self'){return}
  if(makeTrial())saveCfg();
  const kg=weight();if(!kg||!c.sex||!ageNow())return;
  const p=c.plan,t=today(),a=advice(),chosen=FASE[c.phase]?c.phase:null,due=!p||force||t>=plus(p.at,7);
  const ph=chosen||(due||p.chosen?a.ph:p.ph),sw=p&&p.ph!==ph,e=energy(p?.sw&&p.src==='data'?p.start:null);
  /* Een plan met de oude vetregel krijgt meteen de nieuwe verdeling, met dezelfde calorieën. */
  if(p&&p.mv!==2){c.plan={...p,mv:2,...split(p.ph,p.kcal,p.kg)};if(!due&&!sw){saveCfg();return}}
  if(!due&&!sw&&!(p.src==='formule'&&e))return;
  let tdee,src='data',err=null;
  if(e){tdee=e.kcal;err=e.err;if(p?.src==='data'&&!force)tdee=Math.min(p.tdee+150,Math.max(p.tdee-150,tdee))}
  else if(p?.src==='data'){tdee=p.tdee;err=p.err}
  else{tdee=kg*36;src='formule'}
  const r=rate(ph,a),kcal=Math.max(c.sex==='v'?1300:1700,Math.round((tdee+r*kg/100*1100)/50)*50);
  c.plan={at:t,mv:2,ph,start:sw||!p?t:p.start,sw:sw||!p&&ph!=='main'?1:p?.sw||0,rest:!chosen&&a.rest?1:0,chosen:chosen?1:0,src,tdee:Math.round(tdee),err:err&&Math.round(err),kg:+kg.toFixed(1),rate:r,was:p&&p.kcal!==kcal?p.kcal:p?.kcal===kcal?null:p?.was??null,kcal,...split(ph,kcal,kg)};
  c.setup=true;makeTrial();saveCfg();
}
/* ---------- Proef: een vaste periode iets meer eten ----------
   Het doel is wat je in de maanden ervoor echt at plus een vast aantal kcal. Het staat de hele proef vast, dus de wekelijkse berekening
   schuift het niet op. Eiwit en vet blijven gelijk; de rest komt uit koolhydraten. De proef geldt alleen zolang je doel bulken is. */
const PROEF={from:'2026-12-28',to:'2027-02-21',since:'2026-11-01',until:'2026-12-24',add:200};
function makeTrial(){
  const c=C();if(c.trial||today()>PROEF.to||c.plan?.ph!=='bulk')return false;
  const v=serie('kcal_in').filter(([d,x])=>x>0&&d>=PROEF.since&&d<=PROEF.until).map(x=>x[1]);if(v.length<40)return false;
  const base=Math.round(mean(v)),kcal=Math.round((base+PROEF.add)/50)*50,{prot,fat}=c.plan;
  c.trial={from:PROEF.from,to:PROEF.to,add:PROEF.add,base,kcal,prot,fat,carb:Math.round((kcal-prot*4-fat*9)/4)};return true;
}
const trialLive=()=>{const t=C().trial;return t&&!t.off&&C().phase!=='self'&&C().plan?.ph==='bulk'?t:null};
const trialOn=d=>{const t=trialLive();return!!t&&d>=t.from&&d<=t.to};
const trialNext=()=>{const t=trialLive();return!!t&&today()<t.from};
/* Kilo's per week vanaf de derde week. Daarvoor telt extra vocht nog te veel mee. */
function trialPace(){
  const t=trialLive();if(!t||!trialOn(today()))return null;
  const w=trend(serie('weight').filter(([d,v])=>v!=null&&d>=[plus(t.from,14),plus(today(),-28)].sort().pop()).map(([d,v])=>[nday(d),v]));
  return w&&w.n>=8&&w.span>=10&&w.se*7<.2?w.b*7:null;
}
const dlong=d=>dname(d,{day:'numeric',month:'long'}).toLowerCase();
const trialFast=()=>trialPace()>.3;
const trialCard=()=>{
  const t=trialLive();if(!t)return'';
  if(trialFast())return`<button class="adv" data-a="go" data-id="plan">${tegel('lamp','var(--c-carb)')}<small>Je proef met extra eten</small><b>Je komt te snel aan</b><span class="sm">${sgn(trialPace(),2)} kg per week. De afspraak was hooguit 0,3. Tik om de proef te stoppen.</span></button>`;
  if(today()>t.to&&today()<=plus(t.to,14))return`<button class="adv" data-a="go" data-id="plan">${tegel('lamp','var(--c-carb)')}<small>Je proef met extra eten</small><b>De 8 weken zijn voorbij</b><span class="sm">Vraag Claude om je kracht en gewicht met de weken ervoor te vergelijken.</span></button>`;
  return'';
};
function trialView(){
  const t=C().trial;if(!t||C().phase==='self'||C().plan?.ph!=='bulk'||today()>plus(t.to,14))return'';
  const btn=(n,l)=>`<button class="wide" style="margin-top:10px" data-a="trialSet" data-n="${n}">${l}</button>`,pace=trialPace();
  if(t.off)return today()>t.to?'':`<h2>Proef gestopt</h2><p>Je doel volgt weer de gewone berekening.</p>${btn(0,'Proef weer aanzetten')}`;
  const wk=Math.floor((nday(today())-nday(t.from))/7)+1;
  return`<h2>Proef: 8 weken meer eten</h2><p>${today()<t.from?`Begint op ${dlong(t.from)} en loopt tot en met ${dlong(t.to)}.`:today()>t.to?`Afgelopen op ${dlong(t.to)}.`:`Week ${wk} van 8, tot en met ${dlong(t.to)}.`} Je doel is dan elke dag ${f(t.kcal,0)} kcal: ongeveer ${f(t.add,0)} meer dan de ${f(t.base,0)} kcal die je sinds ${dlong(PROEF.since)} gemiddeld at. Dat wordt ${f(t.carb,0)} g koolhydraten, met ${f(t.prot,0)} g eiwit en ${f(t.fat,0)} g vet zoals nu.</p>
  <p style="margin-top:8px">${pace==null?'Vanaf de derde week houdt de app je gewicht in de gaten. Gaat er meer dan 0,3 kg per week bij, dan raadt hij aan te stoppen.':pace>.3?`<b>Je komt ${f(pace,2)} kg per week aan. Dat is meer dan 0,3, dus stop met de extra calorieën.</b>`:`Je gewicht verandert nu met ${sgn(pace,2)} kg per week. Dat blijft onder de grens van 0,3.`}</p>${today()<=t.to?btn(1,'Proef stoppen'):''}`;
}
const planOn=()=>C().phase!=='self'&&!!C().plan;
/* Haalt nieuwe cijfers op via je eigen koppeling, hooguit eens per 3 uur. */
let healthErr='',healthBusy=false;
async function syncHealth(force){
  if(!LINK.get()||healthBusy||!force&&Date.now()-(+localStorage.getItem('voeding-health')||0)<108e5)return;
  healthBusy=true;
  try{const j=await drive({action:'health',have:HEALTH?.cron===undefined?0:HEALTH.stamp||0});healthErr='';if(j.health)localStorage.setItem('voeding-oud','cron'in j.health?'0':'1');localStorage.setItem('voeding-health',Date.now());if(j.health&&setHealth(j.health)){plan();if(!$('#dlg').open&&['home','plan','settings'].includes(V.v)&&!/INPUT|SELECT/.test(document.activeElement?.tagName))render()}}
  catch(e){healthErr=/onbekende actie/.test(e.message)?'Je script in Drive is nog de oude versie. Plak de nieuwe code en implementeer opnieuw.':e.message}
  healthBusy=false;
}
/* ---------- Scherm Advies ---------- */
const sgn=(n,d)=>{const r=+n.toFixed(d);return(r<0?'−':r>0?'+':'')+f(Math.abs(r),d)};
const stamp=()=>HEALTH?dname(HEALTH.labels.at(-1),{day:'numeric',month:'long'}).toLowerCase():'';
function compText(a){
  const c=a.comp,k=x=>sgn(x,1)+' kg',trial=trialOn(today())?' Tijdens je proef blijft je doel vast; daarna telt dit mee.':'';
  if(!c){const d=plus(compFrom(),28);return['Spier of vet: nog te vroeg',d>today()?`Vanaf ongeveer ${dlong(d)} zie je hier of je vooral spier of vet aankomt. Weeg je liefst elke ochtend.`:'Er zijn te weinig wegingen met een vetpercentage. Weeg je liefst elke ochtend.']}
  const n=`In ${c.weeks} weken: gewicht ${k(c.w)}, vetvrije massa ${k(c.l)}, vet ${k(c.f)}.`,bulk=a.ph==='bulk',cut=a.ph==='cut';
  const T={vet:['Je komt vooral vet aan',bulk?' Daarom gaat het aankomen rustiger.':''],spier:['Je komt vooral vetvrije massa aan',bulk?' Er is dus ruimte voor een iets groter overschot.':''],verlies:['Je verliest ook vetvrije massa',cut?' Daarom gaat het afvallen rustiger.':''],vetverlies:['Je verliest vooral vet',cut?' Zo hoort het.':''],ruil:['Je ruilt vet in voor vetvrije massa',' Je gewicht blijft gelijk, maar je lichaam verandert wel.'],gemengd:['Spier of vet: geen duidelijk verschil',' Je calorieën veranderen hierdoor niet.']}[c.s];
  return[T[0],n+T[1]+(c.s==='gemengd'?'':trial)+' Vocht telt mee in vetvrije massa.'];
}
function reasons(){
  const a=advice(),e=energy(),R=[],fat=a.fat,L=a.L,b=x=>f(x+a.off,1);
  if(fat==null)R.push(['Vetpercentage onbekend','Zonder vetpercentage kan ik geen richting kiezen. Koppel je health dashboard of vul het in bij Instellingen.']);
  else if(a.ph==='bulk')R.push([`Je vetpercentage is laag: ${f(fat,1)}%`,`Tot ongeveer ${b(GRENS.bulkVan)}% heb je ruimte om aan te komen. Cutten zou je nu vooral kracht en spiermassa kosten.${a.robust?' Ook als je weegschaal er 3 punten naast zit, blijft dit advies gelijk.':''}`]);
  else if(a.ph==='cut')R.push([`Je vetpercentage is ${f(fat,1)}%`,`Eerst terug naar ongeveer ${b(GRENS.cutTot)}% geeft je daarna een lange periode om te bulken.${a.robust?'':' Je zit dicht bij een grens, dus dit is geen hard advies.'}`]);
  else R.push([`Je vetpercentage is ${f(fat,1)}%`,a.rest?'Je cut duurt lang genoeg of kost je kracht. Eet twee weken op onderhoud en ga dan verder.':'Je zit in het midden en wordt op onderhoud nog sterker. Dan is aankomen of afvallen nu niet nodig.']);
  if(e){const w=e.week/(weight()||80)*100;R.push([Math.abs(w)<.12?'Je gewicht staat stil':w>0?'Je komt aan':'Je valt af',`${sgn(e.week,2)} kg per week over de laatste weken, bij gemiddeld ${f(e.intake,0)} kcal per dag.${e.est?` ${e.est===1?'Eén dag is':e.est+' dagen zijn'} deels geschat en ${e.est===1?'telt':'tellen'} minder zwaar mee.`:''}${a.ph==='bulk'&&w<.12?' Zonder overschot groei je op jouw niveau maar langzaam.':''}`])}
  if(L)R.push([L.s>0?'Je wordt sterker':L.s<0?'Je kracht loopt terug':'Je kracht is wisselend',`Over 12 weken gaan ${L.up} van de ${L.n} oefeningen vooruit, ${L.down} achteruit en staan er ${L.n-L.up-L.down} stil.${a.ph==='bulk'?L.s>0?' Een klein overschot is dan genoeg.':' Daarom krijg je een iets groter overschot.':a.ph==='cut'&&L.s<0?' Daarom gaat het afvallen rustiger.':''}`]);
  if(fat!=null&&HEALTH)R.push(compText(a));
  if(a.ready!=null&&a.ready<50)R.push(['Je herstel is matig',`Je herstelscore was de laatste twee weken gemiddeld ${f(a.ready,0)} van 100. ${a.ph==='cut'?'Let op dat je tekort niet te groot wordt.':'Meer koolhydraten helpen, maar slaap en rust tellen zwaarder.'}`]);
  return R;
}
const uitleg=p=>`Je onderhoud is ongeveer ${f(p.tdee,0)} kcal${p.err?` (${f(Math.max(50,Math.round(p.err/10)*10),0)} meer of minder)`:p.src==='formule'?', een ruwe schatting uit je gewicht':''}. ${p.rate?`Voor ${sgn(p.rate,1)}% per week (${sgn(p.rate*p.kg/100,2)} kg) komt daar ${f(Math.abs(p.kcal-p.tdee),0)} kcal ${p.rate>0?'bij':'af'}.`:'Daar blijf je op zitten.'}`;
const planCard=()=>{const c=C(),a=advice();if(!planOn())return'';const p=c.plan;return`<button class="adv" data-a="go" data-id="plan">${tegel('lamp','var(--c-carb)')}<small>${p.chosen?'Jouw keuze':'Mijn advies'}</small><b>${cap(FASE[p.ph])} op ${f(goal('kcal'),0)} kcal</b><span class="sm">${trialNext()?`Vanaf ${dlong(c.trial.from)} ${f(c.trial.kcal,0)} kcal, 8 weken lang. `:trialOn(today())?`Proef tot en met ${dlong(c.trial.to)}. `:''}${p.chosen&&a.ph!==p.ph?`Let op: ik raad ${FASE[a.ph]} aan. `:reasons().slice(0,1).map(r=>r[0]+'. ').join('')}Bekijk waarom.</span></button>`};
const planView=()=>{
  const c=C(),p=c.plan,a=advice(),self=c.phase==='self';
  let h=back('Jouw doel');
  if(!p&&!self)return h+'<p>Vul eerst je geboortedatum, geslacht en gewicht in bij Instellingen.</p><button class="pri wide" style="margin-top:14px" data-a="go" data-id="settings">Naar Instellingen</button>';
  h+=`<p class="soft">Mijn advies</p><p class="bigw">${cap(FASE[a.ph])}</p><p>${a.fat==null?'Voorlopig, want je vetpercentage is onbekend.':a.robust?'Dit is een duidelijk advies.':'Dit is een voorzichtig advies.'}</p>`;
  h+=reasons().map(([t,x])=>`<div class="tip" style="margin-top:8px"><b>${esc(t)}</b><span class="sm">${esc(x)}</span></div>`).join('');
  h+=`<h2>Waar wil je op sturen?</h2><div class="chips" style="flex-wrap:wrap" role="group" aria-label="Doel">${[['auto','Volg het advies'],['cut','Cutten'],['main','Onderhouden'],['bulk','Bulken'],['self','Zelf invullen']].map(([k,l])=>`<button data-a="phase" data-id="${k}" aria-pressed="${(c.phase||'auto')===k}">${l}</button>`).join('')}</div>`;
  if(self)return h+'<p style="margin-top:12px">Je calorieën en macro’s vul je zelf in bij Instellingen.</p><button class="wide" style="margin-top:12px" data-a="go" data-id="settings">Naar Instellingen</button>';
  h+=trialView()+`<h2>${trialOn(today())?'Zonder proef: ':''}${f(p.kcal,0)} kcal per dag</h2><p>${uitleg(p)}${p.was?` Vorige keer was je doel ${f(p.was,0)} kcal.`:''}</p>
  <ul class="list" style="margin-top:10px">${[['prot','Eiwit',4,`${f(p.prot/p.kg,1)} gram per kg. Genoeg voor herstel${p.ph==='cut'?', en extra om spieren te houden tijdens het cutten':', meer levert weinig op'}.`],['fat','Vet',9,`${f(p.fat/p.kg,1)} gram per kg. Sporters houden meestal 0,6 tot 1 aan. Zo blijft er meer over voor koolhydraten.`],['carb','Koolhydraten',4,`${f(p.carb/p.kg,1)} gram per kg. Alles wat overblijft, als brandstof voor je training.`]].map(([k,n,q,x])=>`<li class="row" style="padding:10px 0"><span class="g"><b>${n}</b><br><span class="soft sm">${x}</span></span><span class="r"><b class="num">${f(p[k],0)} g</b><br><span class="soft sm">${f(p[k]*q/p.kcal*100,0)}%</span></span></li>`).join('')}</ul>
  <p style="margin-top:12px">${p.ph==='bulk'?`Je bulkt door tot je weegschaal ongeveer ${f(GRENS.bulkTot+a.off,0)}% vet aangeeft.`:p.ph==='cut'?`Je cut door tot ongeveer ${f(GRENS.cutTot+a.off,0)}% vet, met na 12 weken twee weken onderhoud.`:'Elke week kijk ik of een andere richting beter past.'} De app rekent elke week opnieuw. De volgende keer is ${dname(plus(p.at,7),{weekday:'long',day:'numeric',month:'long'}).toLowerCase()}.</p>
  <button class="wide" style="margin-top:12px" data-a="replan">Nu opnieuw berekenen</button>
  <p class="soft sm" style="margin-top:16px">${HEALTH?`Cijfers uit je health dashboard tot en met ${stamp()}.`:'Nog geen cijfers uit je health dashboard.'} ${esc(healthErr)} Tempo, eiwit en vet volgen de adviezen voor krachtsporters van <a href="https://pmc.ncbi.nlm.nih.gov/articles/PMC6680710/" target="_blank" rel="noopener">Iraki e.a. (2019)</a> en <a href="https://pmc.ncbi.nlm.nih.gov/articles/PMC4033492/" target="_blank" rel="noopener">Helms e.a. (2014)</a>. De vetgrenzen zijn een eigen keuze en gelden voor het vetpercentage van openScale. Een weegschaal meet dat niet precies. Dit is geen medisch advies.</p>`;
  return h;
};
