'use strict';
/* ---------- Wat past er vandaag nog? ----------
   Zoekt combinaties die passen bij de calorieën en macro's die over zijn, en bij stoffen waar je vandaag nog laag in zit.
   Producten die je de laatste tijd zelf at, gaan voor. */
const RKEYS=['kcal','prot','carb','fat','fib','na','sat'];
const RNO=/\(versie|workout|training|vitamin|supplement|creatin|capsule|calcium \d|omega|visolie|magpro|hydroload|\bpump\b|pre ?pro|energy|\bcola\b|elektrolyt|xanthan|extract|\bbier\b|\bwijn\b/i;
const RTOP=/saus|sauce|syrup|siroop|stroop|honey|honing|ketchup|mayonaise|mosterd|\bolie\b|\boil\b|boter|\bbutter\b|pindakaas|flour|bloem|poeder|powder|\bjam\b|zout\b/i;
/* Moet eerst gekookt worden: alleen als er ruimte is voor een maaltijd. */
const RCOOK=/\braw\b|\brauw\b|\bdry\b|ongekookt|fusilli|pasta|\brice\b|rijst\b|chicken|\bkip|beef|gehakt|biefstuk|varkens|salmon|zalm|makreel|haring|kabeljauw|mossel|potato|aardappel|broccoli|bloemkool|spruit|boerenkool|sperzie|green beans|linzen|quinoa|bonen|pompoen|bietjes|tofu|tempeh|unprepared/i;
const RFRESH=/banan|\bapple|\bappel|kiwi|berr|bessen|mango|carrot|wortel|spinach|spinazie|tomaat|tomato|paprika|capsicum|cucumber|komkommer|almond|amandel|walnut|noten|nuts|rijstwafel|rice cake/i;
/* Zoet of zuivel leggen we niet bij een warme maaltijd. */
const RSWEET=/banan|banaan|skyr|yog|kwark|pudding|milkshake|shake|\bwhey\b|choco|berr|bessen|kiwi|mango|\bapple|\bappel|smacks|cornflakes|oats|havervlok|havermout|noten|koek|cookie|reep|\bbar\b/i;
const restHot=i=>RCOOK.test(i.x.n)&&!RFRESH.test(i.x.n);
/* De dag waarvoor de ideeën zijn: vandaag, of een dag die je vooruit plant. */
let restDay=null;
const restLeft=(d=restDay||today())=>onDay(d,()=>restLeftOn(d));
function restLeftOn(d){
  const t=total(day(d).items),left={};for(const k of['kcal','prot','carb','fat'])left[k]=goal(k)-t.v[k];
  const max=left.kcal>900?700:left.kcal,s=max/left.kcal;
  /* Koolhydraten vullen op wat er na eiwit en vet aan calorieën overblijft. */
  const prot=Math.max(0,left.prot*s),fat=Math.max(0,left.fat*s);
  return{t,left,kcal:max,prot,fat,carb:Math.max(0,Math.min(left.carb*s,(max-prot*4-fat*9)/4)),part:s<1,na:Math.max(0,limit('na')-t.v.na),sat:Math.max(0,limit('sat')-t.v.sat),fibFull:t.v.fib>goal('fib')*1.4,
    low:STOF.filter(s=>s.d&&!s.hide&&s.k!=='fib'&&t.cov[s.k]>=MINCOV&&t.v[s.k]<goal(s.k)*.95).map(s=>({k:s.k,need:goal(s.k)-t.v[s.k]}))};
}
/* Producten met de hoeveelheden die je ervan zou nemen. */
function restPool(R){
  const u=usage(),from=plus(today(),-45),out=[],seen=[],cook=R.kcal>=400;
  const okay=x=>!x.hide&&!isSup(x)&&!/^g_/.test(x.id)&&x.v.kcal>0&&!RNO.test(x.n+' '+(x.b||''))&&!RTOP.test(x.n)&&(cook||RFRESH.test(x.n)||!RCOOK.test(x.n));
  const put1=(x,a,own)=>{
    const W=micWords(x).filter(w=>!MICWEAK.test(w));if(seen.some(s=>s.length&&W.length&&s.join()===W.join()))return;
    const L=[],base=a.u?Math.max(.5,Math.round(a.q*2)/2):0,step=a.u&&!/portie|snee|glas|schaal/i.test(a.u)?1:.5;
    /* Van iets dat al flink vult, stel je niet het dubbele voor. */
    for(const m of(x.v.kcal*a.g/100<150?[.5,1,1.5,2]:[.5,1,1.5])){
      const o=a.u?(q=>({u:a.u,q,g:a.g/a.q*q}))(Math.max(step,Math.round(base*m/step)*step)):{g:Math.max(10,Math.round(a.g*m/10)*10)};
      const v=Object.fromEntries(RKEYS.map(k=>[k,(x.v[k]||0)*o.g/100]));
      if(v.kcal<35||v.kcal>R.kcal*1.08||L.some(z=>Math.abs(z.o.g-o.g)<.01))continue;
      const mic=R.low.reduce((p,l)=>p+Math.min(l.need,(x.v[l.k]||0)*o.g/100)/goal(l.k),0);
      L.push({x,o,v,mic,W,own});
    }
    if(L.length){seen.push(W);out.push(...L)}
  };
  Object.keys(u).filter(id=>u[id].d>=from&&u[id].n>=2&&!((u[id].m.mi||0)>u[id].n/2)).sort((a,b)=>u[b].n-u[a].n).map(food).filter(x=>x&&okay(x)).slice(0,45).forEach(x=>put1(x,lastAmt(x),Math.min(1,u[x.id].n/40)));
  BASIS.filter(x=>x.t&&okay(x)&&!S.foods[x.id]?.hide).forEach(x=>put1(x,{u:x.p[0][0],q:1,g:x.p[0][1]},0));
  return out;
}
function restCost(L,R){
  const s=k=>L.reduce((a,i)=>a+i.v[k],0),k=s('kcal'),over=Math.max(0,k-R.kcal*1.03)/R.kcal;
  let c=Math.abs(k-R.kcal)/R.kcal*3+over*6+Math.max(0,R.prot-s('prot'))/Math.max(R.prot,20)*1.3+Math.max(0,s('fat')-Math.max(R.fat,4))/12+Math.max(0,R.carb-s('carb'))/Math.max(R.carb,30)*.9;
  c+=Math.max(0,s('na')-R.na)/800+Math.max(0,s('sat')-R.sat)/8+(R.fibFull?Math.max(0,s('fib')-5)/20:0);
  c-=Math.min(1.2,L.reduce((a,i)=>a+i.mic,0))*.9;
  for(const i of L)c+=.12-i.own*.35+(i.x.v.sug*4>i.x.v.kcal*.6&&!(i.x.v.fib>1)&&!RFRESH.test(i.x.n)?.35:0)+(R.ate.has(i.x.id)?.1:0);
  return c;
}
function restIdeas(n=9){
  const R=restLeft();if(!(R.left.kcal>=100))return{R,L:[]};
  R.ate=new Set(day(restDay||today()).items.map(i=>i.f));
  const P=restPool(R),mix=(a,b)=>!a.some(i=>i.x.id===b.x.id||i.W.some(w=>b.W.includes(w))||restHot(i)&&RSWEET.test(b.x.n)||restHot(b)&&RSWEET.test(i.x.n)),by=(a,b)=>a.c-b.c;
  let beam=P.map(i=>[i]),all=[];
  for(let d=0;d<3;d++){
    const r=beam.map(L=>({L,c:restCost(L,R)})).sort(by);all.push(...r.slice(0,150));if(d===2)break;
    beam=[];const has=new Set();
    for(const{L}of r.slice(0,60))for(const p of P)if(mix(L,p)&&L.reduce((a,i)=>a+i.v.kcal,p.v.kcal)<=R.kcal*1.08){const M=[...L,p],key=M.map(i=>i.x.id+':'+i.o.g).sort().join();if(!has.has(key)){has.add(key);beam.push(M)}}
  }
  /* Kies verschillende ideeën: een product komt hooguit in één van de drie op een rij voor. */
  const out=[];
  for(const o of all.sort(by)){if(out.length>=n)break;const near=out.slice(-(out.length%3));if(out.length%3&&near.some(q=>q.L.some(i=>o.L.some(j=>j.x.id===i.x.id||j.W.some(w=>i.W.includes(w))))))continue;if(out.some(q=>q.L.filter(i=>o.L.some(j=>j.x.id===i.x.id)).length>=Math.min(q.L.length,o.L.length)))continue;out.push(o)}
  return{R,L:out};
}
/* Eén zin over waar je op let. */
function restFocus(R){
  const p=R.left.prot,c=R.left.carb,g=R.left.fat,a=[];
  if(p>15)a.push(`nog ${f(p,0)} g eiwit`);if(c>20)a.push(`nog ${f(c,0)} g koolhydraten`);if(g>10)a.push(`nog ${f(g,0)} g vet`);
  const done=[p<=15&&'eiwit',g<=10&&'vet'].filter(Boolean);
  return`${a.length?`Je hebt ${andList(a)} over.`:'Je macro’s zitten al dicht bij je doel.'}${done.length?` Je ${andList(done)} ${done.length>1?'zitten':'zit'} al rond je doel${c>20?', dus kies vooral koolhydraten':''}.`:''}`;
}
let restNow=null;
function restSheet(at=0){
  const fut=restDay>today(),{R,L}=restNow=at?restNow:restIdeas(),h=fut?0:new Date().getHours(),low=R.low.filter(l=>l.need>goal(l.k)*.15).sort((a,b)=>b.need/goal(b.k)-a.need/goal(a.k)).slice(0,3);restNow.at=at;
  if(!(R.left.kcal>=100))return sheet(`<h3>Je zit al rond je calorieën</h3><p>${R.left.kcal<-50?`Je zit ${f(-R.left.kcal,0)} kcal boven je doel. Je hoeft niets meer aan te vullen.`:'Je hoeft niets meer aan te vullen.'}</p><button class="wide" data-a="close">Sluiten</button>`);
  let s=`<h3 tabindex="-1" autofocus style="outline:0">Nog ${f(R.left.kcal,0)} kcal over${fut?' voor '+dname(restDay).toLowerCase():''}</h3><p>${restFocus(R)}</p>`;
  if(low.length)s+=`<p class="soft sm">${fut?'Op deze dag':'Vandaag'} nog laag: ${andList(low.map(l=>low1(l.k)))}.</p>`;
  if(R.t.v.na>limit('na')*.95)s+='<p class="soft sm">Je zit al aan je zoutgrens. Zoute producten gaan daarom niet voor.</p>';
  if(R.part)s+=`<p class="soft sm">Dit zijn ideeën voor je volgende eetmoment, van ongeveer ${f(R.kcal,0)} kcal.</p>`;
  if(h>=21&&R.left.kcal>=500)s+='<p class="soft sm">Het is al laat. Een grote maaltijd vlak voor bed kan je slaap storen, dus je hoeft niet alles op te maken.</p>';
  s+=L.slice(at,at+3).map((o,i)=>{
    const v=k=>o.L.reduce((a,x)=>a+x.v[k],0),help=R.low.map(l=>({k:l.k,r:o.L.reduce((a,x)=>a+Math.min(l.need,(x.x.v[l.k]||0)*x.o.g/100),0)/goal(l.k)})).filter(z=>z.r>=.1).sort((a,b)=>b.r-a.r).slice(0,3);
    return`<div class="tip"><ul style="margin:0">${o.L.map(x=>`<li><b style="display:inline;font:inherit;font-weight:600">${esc(x.x.n)}</b>, ${amtText({f:x.x.id,...x.o})}</li>`).join('')}</ul><span class="sm">${f(v('kcal'),0)} kcal · ${f(v('prot'),0)} g eiwit · ${f(v('carb'),0)} g koolhydraten · ${f(v('fat'),0)} g vet${help.length?`<br>Vult ${andList(help.map(z=>low1(z.k)))} aan`:''}</span><button class="wide" style="margin-top:8px;background:var(--bg)" data-a="restAdd" data-n="${at+i}">Toevoegen aan dagboek</button></div>`}).join('')||'<p>Ik vond geen combinatie die goed past.</p>';
  s+=`<div class="menu" style="margin-top:14px">${L.length>3?`<button class="wide" data-a="restMore">${at+3<L.length?'Andere ideeën':'Terug naar de eerste ideeën'}</button>`:''}<button class="wide" data-a="close">Sluiten</button></div><p class="soft sm" style="margin-top:12px">Je hoeft niet precies op je doel uit te komen. Een dag er iets onder is geen probleem.</p>`;
  sheet(s);
}
const restCard=(d=today())=>{const r=restLeft(d);return r.t.kc>0&&r.left.kcal>=100?`<button class="adv" data-a="rest" data-id="${d}">${tegel('bord','var(--c-carb)')}<small>Nog ${f(r.left.kcal,0)} kcal over</small><b>Wat past er nog?</b><span>${d>today()?'Ideeën voor deze geplande dag.':'Ideeën die passen bij je dag van vandaag.'}</span></button>`:''};
const REST={
rest(e){restDay=e.id||today();restSheet()},
restMore(){const n=restNow.at+3;restNow.at=0;if(n<restNow.L.length)restSheet(n);else{restSheet()}},
restAdd(e){
  const o=restNow.L[+e.n],d=restDay||today(),fut=d>today(),m=fut&&mealIds(d).find(x=>!isIntra(x)&&!day(d).items.some(i=>i.m===x.id))?.id||guessMeal();if(!o)return;V.tpl=null;V.grp=null;
  const u=addItems(o.L.map(i=>({f:keep(i.x),...i.o})),d,m);closeSheet(true);render();toast('Toegevoegd aan '+mName(d,m).toLowerCase(),u);
}
};
