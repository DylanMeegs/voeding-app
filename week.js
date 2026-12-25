'use strict';
/* ---------- Weekrapport ----------
   Maandag tot en met zondag, naast de week ervoor, met een paar concrete punten voor de week erna. */
const monday=d=>plus(d,-wd(d));
const weekDays=m=>Array.from({length:7},(_,i)=>plus(m,i));
const weekLog=m=>weekDays(m).filter(d=>d<today()&&logged(d));
const dagen=n=>`${n} ${n===1?'dag':'dagen'}`;
/* Gewicht: gemiddelde van de week, zodat één meting niet telt. */
const weekKg=m=>{const L=serie('weight').filter(([d,v])=>v!=null&&d>=m&&d<=plus(m,6)).map(x=>x[1]);return L.length>=2?mean(L):null};
const weekNr=m=>{const t=dt(plus(m,3)),y=new Date(t.getFullYear(),0,4,12),a=(y.getDay()+6)%7;return 1+Math.round((t-y)/864e5/7+(a-3)/7)};
function weekPoints(m,L,t){
  const good=[],less=[],each=L.map(d=>({d,v:total(day(d).items).v})),n=L.length,cnt=fn=>each.filter(fn).length,g=goal,most=Math.ceil(n*.7);
  const k=t.v.kcal/g('kcal'),near=cnt(x=>Math.abs(x.v.kcal/g('kcal')-1)<=.1),pr=cnt(x=>x.v.prot>=g('prot')*.9),fat=cnt(x=>x.v.fat>g('fat')*1.3);
  if(Math.abs(k-1)<=.05)good.push(`Gemiddeld ${f(t.v.kcal,0)} kcal, vrijwel op je doel.`);else less.push(`Gemiddeld ${f(Math.abs(t.v.kcal-g('kcal')),0)} kcal per dag ${k>1?'boven':'onder'} je doel.`);
  const v=each.map(x=>x.v.kcal),sp=Math.max(...v)-Math.min(...v);if(n>=5&&near>=most)good.push(`${near} van de ${n} dagen dicht bij je calorieën.`);else if(n>=5&&sp>1200)less.push(`Je dagen verschilden veel: van ${f(Math.min(...v),0)} tot ${f(Math.max(...v),0)} kcal.`);
  if(pr>=most)good.push(`Genoeg eiwit op ${pr} van de ${n} dagen.`);else less.push(`Op ${dagen(n-pr)} te weinig eiwit.`);
  if(fat>=Math.max(2,n*.4))less.push(`Op ${dagen(fat)} ruim boven je vetdoel. Vooral uit ${esc(andList(contrib('fat',t.items).slice(0,2).map(x=>x.x.n)))}.`);
  for(const o of lessTips(t))less.push(`Gemiddeld te veel ${low1(o.k).replace('waarvan ','').replace(/^verzadigd$/,'verzadigd vet')}: ${sh(o.k,o.v)}, de grens is ${sh(o.k,o.m)}. Vooral uit ${esc(andList(o.top.slice(0,2).map(x=>x.x.n)))}.`);
  for(const u of ulTips(t))less.push(`${SK[u.k].n} zit gemiddeld boven de veilige bovengrens: ${sh(u.k,u.v)}, de grens is ${sh(u.k,u.ul)}. Vooral uit ${esc(u.top.x.n)}.`);
  const full=STOF.filter(s=>s.d&&!s.hide&&t.cov[s.k]>=MINCOV&&t.v[s.k]>=g(s.k)*.95);if(full.length>3)good.push(`${full.length} vitamines, mineralen en andere stoffen haalden gemiddeld de aanbeveling.`);
  const lo=low(t);if(lo.length)less.push(`Gemiddeld laag: ${andList(lo.slice(0,3).map(l=>`${low1(l.k)} (${f(l.r*100,0)}%)`))}.`);
  return{good,less,each,fat,pr};
}
/* Hooguit drie dingen om volgende week te doen, het belangrijkste eerst. */
function weekPlan(m,L,t,P){
  const out=[],n=L.length,dk=onDay(plus(m,7),()=>goal('kcal'))-t.v.kcal;
  if(weekDays(m).filter(d=>d<today()).length-n>=2)out.push('Vul meer dagen volledig in. Dan zegt je gemiddelde meer en klopt ook je calorieadvies beter.');
  if(Math.abs(dk)>goal('kcal')*.05)out.push(dk>0?`Eet ongeveer ${f(Math.round(dk/50)*50,0)} kcal per dag meer. Dat is bijvoorbeeld ${dk>350?'een extra eetmoment met havermout of brood':'een banaan en een paar rijstwafels'}.`:`Eet ongeveer ${f(Math.round(-dk/50)*50,0)} kcal per dag minder. Kijk eerst naar ${esc(contrib('kcal',t.items).filter(c=>!/\bei\b|egg|kip|chicken|skyr|kwark/i.test(c.x.n))[0]?.x.n||'je snacks')}, daar haalde je de meeste calorieën uit.`);
  if(P.pr<Math.ceil(n*.7))out.push(`Zet op dagen met weinig eiwit één portie extra klaar, zoals 250 g skyr of kwark. Dat is ongeveer 25 g eiwit.`);
  if(P.fat>=Math.max(2,n*.4))out.push(`Neem minder van ${esc(contrib('fat',t.items)[0].x.n)} en vul aan met koolhydraten.`);
  for(const u of ulTips(t).slice(0,1))out.push(`Kijk of je minder ${low1(u.k)} kunt nemen, bijvoorbeeld uit ${esc(u.top.x.n)}.`);
  for(const o of addTips(t).slice(0,2))out.push(`Eet een paar keer ${esc(o.x.n.toLowerCase())} (${esc(o.pn)}), voor meer ${andList(o.w.slice(0,2).map(w=>low1(w.k)))}.`);
  for(const o of lessTips(t).slice(0,1))out.push(`Neem minder ${esc(o.top[0]?.x.n||'')}, voor minder ${low1(o.k).replace('waarvan ','').replace(/^verzadigd$/,'verzadigd vet')}.`);
  return out.slice(0,3);
}
function weekBars(m){
  const g=goal('kcal'),D=weekDays(m).map(d=>({d,k:total(day(d).items).kc,ok:logged(d),open:d>=today()})),max=Math.max(g*1.15,...D.map(x=>x.k));
  return`<div class="wk" role="group" aria-label="Calorieën per dag"><span class="wkg" style="bottom:calc(24px + ${(g/max*100).toFixed(1)}px)"></span>${D.map(x=>`<button data-a="report" data-id="${x.d}" ${x.k&&x.d<=today()?'':'disabled'} aria-label="${cap(dname(x.d,{weekday:'long'}))}: ${x.k?f(x.k,0)+' kcal':'niets ingevuld'}"><span class="wkb"><i class="${x.k?x.open||!x.ok?'':tonePlan('kcal',x.k):''}" style="height:${(x.k/max*100).toFixed(1)}px"></i></span><small>${['ma','di','wo','do','vr','za','zo'][wd(x.d)]}</small></button>`).join('')}</div><p class="soft sm">Stippellijn: je doel van ${f(g,0)} kcal. Tik op een dag voor het dagrapport.</p>`;
}
function weekView(){
  const m=V.wm,L=weekLog(m),now=monday(today()),t=L.length?avg(L):null,q=plus(m,-7),QL=weekLog(q),p=QL.length>=3?avg(QL):null,run=m===now;
  let h=back('Weekrapport')+`<div class="dn" style="padding:0 0 12px"><button data-a="weekGo" data-n="-7" aria-label="Vorige week">‹</button><b style="text-align:center;flex:1">Week ${weekNr(m)}<br><span class="soft sm" style="font-weight:400">${dt(m).toLocaleDateString('nl-NL',{day:'numeric',month:'short'})} t/m ${dt(plus(m,6)).toLocaleDateString('nl-NL',{day:'numeric',month:'short'})}</span></b><button data-a="weekGo" data-n="7" aria-label="Volgende week" ${run?'disabled':''}>›</button></div>`;
  h+=weekBars(m);
  if(!t)return h+`<p class="note">${run?'Deze week heeft nog geen volledig ingevulde dag. Vandaag telt pas mee als hij voorbij is.':'In deze week staat geen volledig ingevulde dag.'}</p>`;
  const sc=scores(t),P=weekPoints(m,L,t),ds=(a,b,u,d=0)=>{const x=a-b;return Math.abs(x)<(d?.05:1)?`gelijk`:`${x>0?'+':'−'}${f(Math.abs(x),d)}${u}`};
  h+=`<div class="score"><div class="big">${sc.all??'–'}</div><p><b>${cap(word(sc.all))}</b><br><span class="soft sm">van de 100 voor voedingsstoffen, over ${L.length} volledig ingevulde ${L.length===1?'dag':'dagen'}${run?', de week loopt nog':''}.</span></p></div>`;
  h+=`<div class="row" style="margin-top:14px"><span class="num g" style="text-align:left">${f(t.v.kcal,0)} / ${f(goal('kcal'),0)} kcal</span><span class="soft sm">gemiddeld per dag</span></div>${bar(t.v.kcal/goal('kcal'),tonePlan('kcal',t.v.kcal))}${macros(t.v)}${KLEUR}`;
  const a=weekKg(m),b=weekKg(q),rows=[];
  if(p)rows.push(['Calorieën',f(t.v.kcal,0),ds(t.v.kcal,p.v.kcal,'')],['Eiwit',f(t.v.prot,0)+' g',ds(t.v.prot,p.v.prot,' g')],['Koolhydraten',f(t.v.carb,0)+' g',ds(t.v.carb,p.v.carb,' g')],['Vet',f(t.v.fat,0)+' g',ds(t.v.fat,p.v.fat,' g')],['Vezels',f(t.v.fib,0)+' g',ds(t.v.fib,p.v.fib,' g')]);
  if(a!=null)rows.push(['Gewicht',f(a,1)+' kg',b!=null?ds(a,b,' kg',1):'–']);
  if(rows.length)h+=`<h2>${p?'Vergeleken met de week ervoor':'Je gewicht'}</h2><table class="cmp"><thead><tr><th></th><th scope="col">${run?'Deze week':'Week '+weekNr(m)}</th><th scope="col">Verschil</th></tr></thead><tbody>${rows.map(r=>`<tr><th scope="row">${r[0]}</th><td>${r[1]}</td><td>${r[2]}</td></tr>`).join('')}</tbody></table>`;
  if(a!=null&&b!=null&&C().plan?.ph&&C().phase!=='self'){const x=a-b,ph=C().plan.ph;h+=`<p class="soft sm" style="margin-top:8px">${ph==='bulk'?x>.6?'Dat is snel voor een bulk. Eén week zegt nog weinig, maar houd het in de gaten.':x>0?'Dat past bij rustig bulken.':'Bij bulken hoort je gewicht langzaam te stijgen. Eén week zegt nog weinig.':ph==='cut'?x<-1?'Dat gaat hard. Eén week zegt nog weinig, maar houd je kracht in de gaten.':x<0?'Dat past bij cutten.':'Bij cutten hoort je gewicht langzaam te dalen. Eén week zegt nog weinig.':'Bij onderhouden mag je gewicht wat schommelen.'}</p>`}
  const ul=(n,A)=>A.length?`<h2>${n}</h2><div class="tip"><ul style="margin:0">${A.map(x=>`<li>${x}</li>`).join('')}</ul></div>`:'';
  h+=ul(run?'Wat gaat goed':'Wat ging goed',P.good)+ul('Wat kan beter',P.less);
  const W=weekPlan(m,L,t,P);if(W.length)h+=`<h2>${run?'Voor de rest van de week':m===plus(now,-7)?'Voor deze week':'Voor de week erna'}</h2><ol class="steps">${W.map(x=>`<li>${x}</li>`).join('')}</ol>`;
  const top=contrib('kcal',t.items).slice(0,5);h+=`<h2>Meeste calorieën uit</h2><ul class="list">${top.map(c=>`<li class="row" style="padding:8px 0"><span class="g">${esc(c.x.n)}</span><span>${f(c.a/L.length,0)} kcal per dag · ${f(c.r*100,0)}%</span></li>`).join('')}</ul>`;
  const mi=weekDays(m).filter(d=>d<today()&&!logged(d));if(mi.length)h+=`<p class="soft sm" style="margin-top:14px">${cap(andList(mi.map(d=>dname(d,{weekday:'long'}).toLowerCase())))} ${mi.length>1?'tellen':'telt'} niet mee, omdat ${mi.length>1?'die dagen':'die dag'} niet volledig ${mi.length>1?'zijn':'is'} ingevuld.</p>`;
  return h+'<p class="soft sm" style="margin-top:12px">Het rapport vergelijkt met je doelen van nu, ook bij oudere weken.</p>';
}
/* Van maandag tot en met woensdag staat het rapport van vorige week op Overzicht. */
function weekCard(){
  const m=plus(monday(today()),-7),L=weekLog(m);if(wd(today())>2||L.length<3)return'';const t=avg(L);
  return`<button class="adv" data-a="week" data-id="${m}"><small>Weekrapport van vorige week</small><b>Gemiddeld ${f(t.v.kcal,0)} kcal</b><span>Wat goed ging en waar je deze week op let.</span></button>`;
}
const WEEK={
week(e){const m=e.id||(weekLog(monday(today())).length>=3?monday(today()):plus(monday(today()),-7));go('week',{wm:m,wf:V.v})},
weekGo(e){const m=plus(V.wm,+e.n);if(m<=today()){V.wm=m;render(true)}}
};
