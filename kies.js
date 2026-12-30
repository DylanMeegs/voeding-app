'use strict';
/* ---------- Meerdere regels kiezen en hele dagen kopiëren ----------
   V.sel = gekozen regels in het dagboek ("i:ID" of "r:GROEP"), leeg buiten de kiesstand. V.selD = de dag waarop je kiest. */
const selRows=(d=V.date,m)=>[...new Set(day(d).items.filter(i=>!m||i.m===m).map(i=>i.r?'r:'+i.r:'i:'+i.id))];
const selItems=()=>day(V.date).items.filter(i=>V.sel.some(k=>inRow(i,k)));
/* Een andere dag, of een regel die intussen weg is: niet meer gekozen. */
function selCheck(){if(!V.sel)return;if(V.selD!==V.date||!day(V.date).items.length)V.sel=null;else{const R=selRows();V.sel=V.sel.filter(k=>R.includes(k))}}
const selRow=(k,html)=>`<li class="pick">${html.replace(/data-a="(entry|group)"/,`data-a="selTog" data-k="${esc(k)}" aria-pressed="${V.sel.includes(k)}"`).replace('>','><i class="tick" aria-hidden="true"></i>')}</li>`;
const selAll=m=>{const R=selRows(V.date,m);return R.length>0&&R.every(k=>V.sel.includes(k))};
function selBar(){
  const n=V.sel.length,off=n?'':'disabled';
  return`<div class="selbar" role="region" aria-label="Gekozen regels"><div><p aria-live="polite"><b>${n?n+' gekozen':'Tik op wat je wilt kiezen'}</b>${n?` <span class="soft">${f(selItems().reduce((a,i)=>a+kcalOf(i),0),0)} kcal</span>`:''}</p><button class="bare" data-a="selAll">${selAll()?'Niets':'Alles'}</button><button class="bare" data-a="selEnd">Klaar</button></div><div><button class="pri" data-a="selCopy" ${off}>Kopiëren</button><button class="warn" data-a="selDel" ${off}>Verwijderen</button></div></div>`;
}
const selStart=L=>{V.sel=L;V.selD=V.date;closeSheet(true);shut();render()};

/* ---------- Kopiëren ---------- */
const fromRep=(i,id)=>i.id?.startsWith('v.'+id+'.');
/* Welke regels staan al op die dag? Vergeleken per eetmoment, op product. */
const zelfde=i=>{const x=food(i.f);return x?.n?(x.n+'|'+(x.b||'')).toLowerCase():i.f};
function alGelogd(L,D){
  const weg=new Set();
  const vrij=[...D.items],sl=i=>i.m+'|'+zelfde(i),rij=k=>L.filter(i=>inRow(i,k)),rest=[];
  for(const k of new Set(L.map(i=>i.r?'r:'+i.r:'i:'+i.id))){
    const over=[...vrij];
    if(rij(k).every(i=>{const n=over.findIndex(x=>sl(x)===sl(i));return n>=0&&over.splice(n,1)})){vrij.splice(0,vrij.length,...over);rij(k).forEach(i=>weg.add(i))}else rest.push(k);
  }
  /* Een maaltijd die er niet helemaal staat, komt mee zonder de producten die er al los staan. */
  for(const k of rest)for(const i of rij(k)){const n=vrij.findIndex(x=>!x.r&&sl(x)===sl(i));if(n>=0){vrij.splice(n,1);weg.add(i)}}
  return weg;
}
function zetRegels(D,L,to,from){
  const ex=(day(from||V.date).extra||[]).filter(x=>L.some(i=>i.m===x.id)&&!(D.extra||[]).some(y=>y.id===x.id));if(ex.length)D.extra=(D.extra||[]).concat(copy(ex));
  const G={};for(const i of L){const n={f:i.f,g:i.g,...(i.u?{q:i.q,u:i.u}:{}),...(i.r?{r:G[i.r]??=uid(),rn:i.rn,...(i.ri?{ri:i.ri}:{})}:{}),id:uid(),m:i.m};newT(n,i,to);D.items.push(n)}
}
/* Zet regels op een dag. o.meal = andere maaltijd, o.from = dag waar ze vandaan komen, o.whole = hele dag, o.replace = vervangen wat er staat.
   Een maaltijd op herhalen komt nooit dubbel: staat hij er al, dan slaat een hele dag hem over; komt hij nog, dan telt de kopie.
   Een hele dag slaat ook over wat al bij hetzelfde eetmoment staat, hoeveel gram dat ook is. Wat is overgeslagen komt in o.skip. */
function copyInto(items,to,o={}){
  return editDay(to,D=>{
    if(o.replace){D.items=[];delete D.src}
    let L=items.map(i=>o.meal&&o.meal!==i.m?{...i,m:o.meal,t:''}:i);const had=copy(D),weg=new Set();
    for(const[id,m]of Object.entries(S.meals)){
      if(!repOn(m,to))continue;const ap=(D.ap||[]).includes(id),P=portion(m),ms=slot(m.rep.meal);
      const own=L.filter(i=>o.whole&&fromRep(i,id)||i.m===ms&&(fromRep(i,id)||i.ri===id||m.solo&&P.some(p=>p.f===i.f)));
      if(o.whole&&own.length&&D.items.some(i=>fromRep(i,id))){own.forEach(i=>weg.add(i));had.items=had.items.filter(i=>!fromRep(i,id))}
      else if(!ap&&(o.replace||own.length&&own.length>=P.length))(D.ap??=[]).push(id);
    }
    if(o.whole&&!o.replace)alGelogd(L.filter(i=>!weg.has(i)),had).forEach(i=>weg.add(i));
    o.skip?.push(...L.filter(i=>weg.has(i)));zetRegels(D,L.filter(i=>!weg.has(i)),to,o.from);
  });
}
const span=(d,n)=>Array.from({length:n},(_,i)=>plus(d,i));
const dayWord=d=>dname(d,{weekday:'short',day:'numeric',month:'short'}).toLowerCase();
const copied=(d,n)=>`Gekopieerd naar ${dayWord(d)}${n>1?` en ${n-1} ${n===2?'dag':'dagen'} erna`:''}`;
/* Hele dag. Staat er al iets wat je zelf invulde, dan vraagt de app of het erbij moet of ervoor in de plaats. */
function dayCopy(from,to,n=1,how){
  if(!day(from).items.length)return toast(cap(dayWord(from))+' is leeg.');
  const T=span(to,n).filter(d=>d!==from);if(!T.length)return toast('Kies een andere dag.');
  const full=T.filter(d=>day(d).items.some(i=>!i.id?.startsWith('v.')));
  if(full.length&&!how){
    V.dc={from,to,n};
    return sheet(`<h3>Er staat al eten in je dagboek</h3><p class="soft">${full.length===1?`Op ${dayWord(full[0])} staat al ${f(total(day(full[0]).items).v.kcal,0)} kcal.`:`Op ${full.length} van deze dagen staat al iets.`} Bij Erbij zetten slaat de app over wat al bij hetzelfde eetmoment staat.</p><div class="menu"><button class="pri wide" data-a="dayHow" data-id="add">Erbij zetten</button><button class="wide warn" data-a="dayHow" data-id="replace">Vervangen</button><button class="wide" data-a="close">Annuleren</button></div>`);
  }
  const items=copy(day(from).items),K=[],U=T.map(d=>{const skip=[],u=copyInto(items,d,{from,whole:true,replace:how==='replace',skip});K.push(skip);return u});
  const namen=[...new Set(K.flatMap(L=>L.map(i=>i.r&&items.filter(x=>x.r===i.r).every(x=>L.some(y=>y.id===x.id))?i.rn:food(i.f)?.n||'Verwijderd product')))],alles=K.every(L=>L.length===items.length),terug=()=>U.forEach(u=>u());
  closeSheet(true);render();const klaar=T.length===1&&T[0]===V.date?`${cap(dayWord(from))} overgenomen`:copied(T[0],T.length);if(!namen.length)return toast(klaar,terug);
  /* Zeggen wat is overgeslagen, met een knop om het er toch bij te zetten. */
  const wat=namen.length>2?`${namen.length} dingen stonden er al`:`${namen.join(' en ')} ${namen.length>1?'stonden':'stond'} er al`;
  toast(alles?'Niets toegevoegd, alles stond er al.':`${klaar}. ${wat}.`,alles?null:terug,['Toch toevoegen',()=>{const N=T.map((d,n)=>K[n].length?editDay(d,D=>zetRegels(D,K[n],d,from)):()=>{});render();toast('Toch toegevoegd',()=>{N.forEach(u=>u());terug()})}]);
}
function daySheet(){
  const d=V.date,has=day(d).items.length,p=plus(d,-1),k=x=>f(total(day(x).items).v.kcal,0)+' kcal';
  sheet(`<h3>Dag kopiëren</h3>${has?`<p class="soft sm">${cap(dayWord(d))}, ${k(d)}</p><div class="menu">${d!==today()?'<button class="pri wide" data-a="dayToday">Deze dag naar vandaag kopiëren</button>':''}<button class="wide" data-a="dayOut">Deze dag naar andere dagen kopiëren</button></div>`:''}
  <h3 style="font-size:16px;margin-top:16px">Een andere dag hierheen kopiëren</h3><div class="menu">${day(p).items.length?`<button class="wide" data-a="dayPrev">Vorige dag overnemen (${k(p)})</button>`:'<p class="soft sm">De vorige dag is leeg.</p>'}</div>
  <label>Of kies zelf een dag<input id="df" type="date" value="${plus(d,-7)}"></label><button class="wide" data-a="dayIn">Gekozen dag overnemen</button>`);
}
const KIES={
selOn:()=>selStart([]),
selFrom:e=>selStart([e.k]),
selMeal(e){const R=selRows(V.date,e.id);if(!V.sel)return selStart(R);V.sel=selAll(e.id)?V.sel.filter(k=>!R.includes(k)):[...new Set(V.sel.concat(R))];render()},
selTog(e){V.sel=V.sel.includes(e.k)?V.sel.filter(k=>k!==e.k):V.sel.concat(e.k);render();[...document.querySelectorAll('[data-a=selTog]')].find(b=>b.dataset.k===e.k)?.focus({preventScroll:true})},
selAll(){V.sel=selAll()?[]:selRows();render()},
selEnd(){V.sel=null;render()},
selCopy(){const L=selItems();if(L.length)copySheet(`${V.sel.length===1?rowName(rowItems(V.sel[0])):V.sel.length+' regels'} kopiëren`,L,false,true)},
selDel(){const K=V.sel,n=K.length;if(!n)return;const u=editDay(V.date,o=>o.items=o.items.filter(i=>!K.some(k=>inRow(i,k))));V.sel=null;render();toast(n===1?'1 regel verwijderd':n+' regels verwijderd',u)},
copyDay:()=>daySheet(),
dayToday:()=>dayCopy(V.date,today()),
dayPrev:()=>dayCopy(plus(V.date,-1),V.date),
dayIn(){const d=$('#df').value;if(!d)return toast('Kies een dag.');dayCopy(d,V.date)},
dayOut:()=>copySheet('Hele dag kopiëren',day(V.date).items,true),
dayHow:e=>dayCopy(V.dc.from,V.dc.to,V.dc.n,e.id),
doCopy(){
  const d=$('#cd').value,n=Math.min(31,Math.max(1,Math.round(num($('#cn').value)||1))),{items,keepMeal}=V.cp;if(!d)return toast('Kies een dag.');
  if(keepMeal)return dayCopy(V.date,d,n);
  const meal=$('#cm').value,L=copy(items),U=span(d,n).map(to=>copyInto(L,to,{meal}));V.sel=null;closeSheet(true);render();toast(copied(d,n),()=>U.forEach(u=>u()));
}
};
