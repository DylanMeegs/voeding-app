'use strict';
/* ---------- Dagrapport: hoe at je op één dag? ---------- */
const andList=a=>a.join(', ').replace(/, ([^,]*)$/,' en $1');
const usualBefore=d=>{const l=[];for(let i=1;i<=14&&l.length<7;i++){const q=plus(d,-i);if(logged(q))l.push(q)}return l.length>=3?avg(l):null};
/* Wat ging goed en wat kon beter. Bij een dag die nog loopt, tellen tekorten nog niet. */
function dayPoints(t,open){
  const good=[],less=[],k=t.v.kcal/goal('kcal'),p=t.v.prot/goal('prot'),name=x=>low1(x).replace('waarvan ','').replace(/^verzadigd$/,'verzadigd vet');
  if(k>1.1)less.push(`Je zat ${f(t.v.kcal-goal('kcal'),0)} kcal boven je doel.`);else if(k>=.9)good.push('Je calorieën zaten dicht bij je doel.');else if(!open)less.push(`Je zat ${f(goal('kcal')-t.v.kcal,0)} kcal onder je doel.`);
  if(p>=.9)good.push(`Genoeg eiwit: ${f(t.v.prot,0)} g.`);else if(!open)less.push(`Weinig eiwit: ${f(t.v.prot,0)} van ${f(goal('prot'),0)} g.`);
  const fv=t.v.fat-goal('fat'),cv=goal('carb')-t.v.carb;
  if(fv>goal('fat')*.2)less.push(`Vet lag ${f(fv,0)} g boven je doel. Vooral uit ${esc(andList(contrib('fat',t.items).slice(0,2).map(x=>x.x.n)))}.`);
  if(cv>goal('carb')*.2&&!open)less.push(`Koolhydraten lagen ${f(cv,0)} g onder je doel.`);
  const M=['sat','na'].filter(x=>t.cov[x]>=MINCOV),over=lessTips(t),under=M.filter(x=>!over.some(o=>o.k===x)&&t.v[x]<=limit(x));
  if(under.length&&!open)good.push(`${cap(andList(under.map(name)))} ${under.length>1?'bleven':'bleef'} onder de grens.`);
  for(const o of over)less.push(`Veel ${name(o.k)}: ${sh(o.k,o.v)}, de grens is ${sh(o.k,o.m)}. Vooral uit ${esc(andList(o.top.slice(0,2).map(x=>x.x.n)))}.`);
  const full=STOF.filter(s=>s.d&&!s.hide&&t.cov[s.k]>=MINCOV&&t.v[s.k]>=goal(s.k)*.95);
  if(full.length)good.push(`${full.length} ${full.length===1?'stof haalde':'stoffen haalden'} de aanbeveling, zoals ${andList(full.slice(0,3).map(s=>low1(s.k)))}.`);
  const lo=low(t);if(lo.length&&!open)less.push(`Het verst onder de aanbeveling: ${andList(lo.slice(0,3).map(l=>`${low1(l.k)} (${f(l.r*100,0)}%)`))}.`);
  return{good,less};
}
function dayMoments(d,kc){
  const order=mealIds(d).map(m=>m.name),L=moments(d).filter(m=>m[2]&&m[2]!=='Uit Cronometer').sort((a,b)=>a[0]&&b[0]?a[0].localeCompare(b[0]):order.indexOf(a[2])-order.indexOf(b[2]));
  if(!L.length)return'';const id=n=>mealIds(d).find(m=>m.name===n)?.id;
  return`<h2>Door de dag</h2><ul class="list">${L.map(m=>`<li style="padding:10px 0"><div class="row"><span class="g"><b>${esc(m[2])}</b> <span class="soft sm">${m[1]?'over je training':m[0]||'geen tijd'}</span></span>${id(m[2])?`<button class="num mk" data-a="mealNuts" data-id="${esc(id(m[2]))}" data-d="${d}" aria-label="Voedingswaarden van ${esc(m[2])}, ${f(m[3],0)} kcal">${f(m[3],0)}</button>`:`<span class="num">${f(m[3],0)}</span>`}</div>${bar(m[3]/kc)}<small class="soft">${f(m[3]/kc*100,0)}% van je calorieën · ${f(m[4],0)} g eiwit · ${f(m[5],0)} g koolhydraten · ${f(m[7],0)} g vet</small></li>`).join('')}</ul>`;
}
function reportView(){
  const d=V.rd,t=avg([d]),open=d===today(),full=logged(d),sc=scores(t);
  let h=back('Dagrapport')+`<div class="dn" style="padding:0 0 12px"><button data-a="repDate" data-n="-1" aria-label="Vorige dag">‹</button><button data-a="repPick">${cap(dname(d,{weekday:'short',day:'numeric',month:'short'}))}</button><button data-a="repDate" data-n="1" aria-label="Volgende dag" ${d>=today()?'disabled':''}>›</button></div>`;
  if(!t.kc)return h+`<p class="soft">Op deze dag heb je niets ingevuld.</p><button class="wide" style="margin-top:14px" data-a="toDay" data-id="${d}">Naar het dagboek</button>`;
  if(open)h+='<p class="note">Je dag is nog niet voorbij. Dit is de stand tot nu toe.</p>';
  else if(!full)h+='<p class="note">Deze dag lijkt niet volledig ingevuld. Het rapport kan daardoor te laag uitvallen.</p>';
  const part=open||!full,{good,less}=dayPoints(t,part),u=usualBefore(d);
  /* Een score zegt pas iets als er genoeg is ingevuld. */
  if(full)h+=`<div class="score"><div class="big">${sc.all??'–'}</div><p><b>${cap(word(sc.all))}</b><br><span class="soft sm">van de 100 voor voedingsstoffen${part?', op basis van wat er nu staat':''}. Je calorieën staan hieronder.</span></p></div>`;
  h+=`<div class="row"><span class="num g" style="text-align:left">${f(t.v.kcal,0)} / ${f(goal('kcal'),0)} kcal</span><span class="soft sm">${left(t.v.kcal)}</span></div>${bar(t.v.kcal/goal('kcal'),tonePlan('kcal',t.v.kcal,part))}${macros(t.v,part)}${zekerLine(day(d).items,d)}${KLEUR}`;
  if(u&&!part){const dk=t.v.kcal-u.v.kcal,dp=t.v.prot-u.v.prot,w=(n,e)=>Math.abs(n)<1?`evenveel ${e}`:`${f(Math.abs(n),0)} ${e} ${n>0?'meer':'minder'}`;h+=`<p class="soft sm" style="margin-top:12px">Vergeleken met je ${u.days.length} volledige dagen ervoor: ${w(dk,'kcal')} en ${w(dp,'g eiwit')}.</p>`}
  const ul=(n,L)=>L.length?`<h2>${n}</h2><div class="tip"><ul style="margin:0">${L.map(x=>`<li>${x}</li>`).join('')}</ul></div>`:'';
  h+=ul(part?'Wat gaat goed':'Wat ging goed',good)+ul(part?'Let hierop':'Wat kon beter',less);
  if(open)h+=restCard();
  h+=dayMoments(d,t.kc);
  const top=contrib('kcal',t.items).slice(0,5);
  h+=`<h2>Meeste calorieën uit</h2><ul class="list">${top.map(c=>`<li class="row" style="padding:8px 0"><span class="g">${esc(c.x.n)}</span><span>${f(c.a,0)} kcal · ${f(c.r*100,0)}%</span></li>`).join('')}</ul>`;
  if(full)h+=`<h2>Scores van deze dag</h2>`+sc.list.filter(s=>s.main).map(s=>`<button class="sc" data-a="score" data-id="${s.id}"><span>${s.n}${scoreGap(s)}</span><span class="num">${s.v??'?'}</span>${bar((s.v||0)/100,toneGoal(s,part))}</button>`).join('');
  h+=micSection(t.items);
  const A=part?[]:addTips(t).slice(0,2);
  if(A.length)h+=`<h2>${d===plus(today(),-1)?'Tip voor vandaag':'Dit had geholpen'}</h2>`+A.map(o=>`<div class="tip"><b>${esc(o.x.n)}</b><span class="sm">${esc(o.pn)} (${f(o.g,0)} g) vult vooral ${andList(o.w.slice(0,3).map(w=>low1(w.k)))} aan.</span></div>`).join('');
  return h+`<div class="tools" style="margin-top:28px"><button data-a="repNuts">Alle voedingsstoffen</button><button data-a="toDay" data-id="${d}">Naar het dagboek</button></div><p class="soft sm" style="margin-top:16px">Het rapport vergelijkt met je doelen van nu, ook bij oudere dagen. Eén dag onder een aanbeveling is geen tekort, kijk daarvoor naar je gemiddelde op Overzicht.</p>`;
}
/* Kaart op Overzicht met het rapport van gisteren. */
const reportCard=()=>onDay(plus(today(),-1),reportCardOf);
function reportCardOf(){
  const y=plus(today(),-1);if(!logged(y))return'';const t=avg([y]),s=scores(t);
  return`<button class="adv" data-a="report" data-id="${y}"><small>Dagrapport van gisteren</small><b>${s.all==null?f(t.v.kcal,0)+' kcal':cap(word(s.all))+', '+s.all+' van de 100'}</b><span>${f(t.v.kcal,0)} van ${f(goal('kcal'),0)} kcal en ${f(t.v.prot,0)} g eiwit</span></button>`;
}
const REPORT={
report:e=>go('report',{rd:e.id>today()?today():e.id,rf:V.v}),
repDate(e){const d=plus(V.rd,+e.n);if(d<=today()){V.rd=d;render(true)}},
repPick:()=>sheet(`<h3>Rapport van welke dag?</h3><input type="date" aria-label="Dag" max="${today()}" data-c="repDay" value="${V.rd}"><button class="wide" data-a="close">Sluiten</button>`),
repNuts:()=>go('nuts',{ni:null,nd:V.rd,nr:1})
};
