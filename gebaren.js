'use strict';
/* ---------- Regels in het dagboek: slepen, swipen en menu ----------
   Een regel is één product (k = "i:ID") of een maaltijd met hetzelfde groepsnummer (k = "r:GROEP").
   Naar links swipen: menu. Naar rechts: verwijderen. Ingedrukt houden, of slepen met de muis: verplaatsen. */
const inRow=(i,k)=>k[0]==='r'?i.r===k.slice(2):i.id===k.slice(2);
const rowItems=(k,d=V.date)=>day(d).items.filter(i=>inRow(i,k));
const rowName=L=>L[0].r?L[0].rn:food(L[0].f)?.n||'Verwijderd product';
const swRow=(k,name,html)=>V.sel?selRow(k,html):`<li class="sw" data-k="${esc(k)}"><button class="sw-del" data-a="rowDel" data-k="${esc(k)}" tabindex="-1" aria-label="${esc(name)} verwijderen">${svg('bin')}</button>${html}<button class="sw-more" data-a="rowMenu" data-k="${esc(k)}" aria-label="Opties voor ${esc(name)}">⋯</button></li>`;
/* Wijzigt de dag en geeft een functie terug die dat ongedaan maakt. */
function editDay(d,fn){const old=copy(day(d)),o=copy(old);fn(o);saveDay(d,o);
  /* Kwam er intussen iets binnen van een ander toestel, dan blijft dat staan. */
  return()=>{saveDay(d,mergeDay(copy(o),old,copy(day(d)),{}));render()}}
function rowDelete(k){const d=V.date,L=rowItems(k,d);if(!L.length)return render();const u=editDay(d,o=>o.items=o.items.filter(i=>!inRow(i,k)));closeSheet(true);render();toast(rowName(L)+' verwijderd',u)}

/* ---------- Verplaatsen ---------- */
/* Tijd bij het nieuwe eetmoment: de tijd die daar al staat, anders je gewone tijd. Een tussendoortje houdt zijn eigen tijd. */
function moveTime(n,d,m){
  const M=mealOf(d,m);if(isIntra(M))return setT(n);if(isSnack(M)&&n.t)return;
  const t=timeFor(d,m);setT(n,t,t?originT(d,m,t):0);
}
/* before = regel waar hij voor komt te staan; leeg is onderaan het eetmoment. */
function moveRow(k,m,before){
  const d=V.date,L=copy(rowItems(k,d));if(!L.length||before===k)return;
  const from=L[0].m;if(from!==m)for(const i of L){moveTime(i,d,m);i.m=m}
  const was=canon(day(d).items),u=editDay(d,o=>{
    o.items=o.items.filter(i=>!inRow(i,k));let at=before?o.items.findIndex(i=>inRow(i,before)):-1;
    if(at<0)at=o.items.reduce((a,i,n)=>i.m===m?n+1:a,o.items.length&&o.items.some(i=>i.m===m)?0:o.items.length);
    o.items.splice(at,0,...L);
  });
  render();if(from!==m)toast(`${rowName(L)} verplaatst naar ${mName(d,m).toLowerCase()}${L[0].t?', '+L[0].t:''}`,u);else if(canon(day(d).items)!==was)toast('Volgorde aangepast',u);
}

/* ---------- Menu ---------- */
/* De bewaarde maaltijd of het recept waar deze regel van komt, als die er nog is. */
const repTid=L=>{const id=L[0].id.startsWith('v.')?L[0].id.split('.')[1]:null;return id&&S.meals[id]?id:null};
const origTid=L=>{if(L[0].ri&&S.meals[L[0].ri])return L[0].ri;return repTid(L)||Object.keys(S.meals).find(id=>!S.meals[id].solo&&S.meals[id].name===L[0].rn)||null};
const bare=L=>L.map(({f,g,q,u})=>({f,g,...(u?{q,u}:{})}));
function rowMenu(k){
  shut();const L=rowItems(k);if(!L.length)return;const g=!!L[0].r,b=(a,t,c='')=>`<button class="wide ${c}" data-a="${a}" data-k="${esc(k)}">${t}</button>`,known=g||food(L[0].f);
  sheet(`<h3>${esc(rowName(L))}</h3><p class="soft sm">${f(L.reduce((a,i)=>a+kcalOf(i),0),0)} kcal · ${esc(mName(V.date,L[0].m))}</p><div class="menu">
  ${known?b('rowRep',repTid(L)&&S.meals[repTid(L)].rep?.on?'Herhalen wijzigen of stoppen':'Herhalen'):''}
  ${g?(origTid(L)?b('rowOrig','Oorspronkelijke maaltijd bewerken'):b('rowKeep','Bewaren als maaltijd'))+b('rowCopyMeal','Kopie van maaltijd bewerken')+b('rowAdjust','Maaltijd aanpassen, alleen hier')+b('rowSplit','Opsplitsen in losse producten'):known?b('rowCopyFood','Kopie van product bewerken'):''}
  ${known?b('rowMove','Verplaatsen')+b('rowCopy','Kopiëren')+b('rowNuts','Voedingsoverzicht'):''}${b('selFrom','Meerdere selecteren')}${b('rowDel','Verwijderen','warn')}</div>`);
}
/* Herhalen: vanaf de dag erna komt deze regel vanzelf in je dagboek. */
let P=null;
function repSheet(k){
  const L=rowItems(k),g=!!L[0].r;let tid=repTid(L);
  if(!tid&&g){const o=origTid(L);if(o&&canon(bare(portion(S.meals[o])))===canon(bare(L)))tid=o}
  const r=tid&&S.meals[tid].rep,on=!!r?.on;
  P={tid,on,solo:!g,name:rowName(L),items:bare(L),days:on?[...r.days]:[0,1,2,3,4,5,6],meal:slot(on?r.meal:L[0].m),t:on?r.t||'':L[0].t||'',from:plus(V.date>today()?V.date:today(),1)};repDraw();
}
function repDraw(){
  sheet(`<h3>${esc(P.name)} herhalen</h3><p class="soft sm">${P.on?'Dit staat nu op herhalen.':`Komt vanaf ${dname(P.from).toLowerCase()} vanzelf in je dagboek.`}</p><div class="days">${['ma','di','wo','do','vr','za','zo'].map((l,i)=>`<button data-a="rpDay" data-n="${i}" aria-pressed="${P.days.includes(i)}">${l}</button>`).join('')}</div>
  <label>Bij maaltijd<select id="rpm">${C().meals.filter(x=>!x.off).map(x=>`<option value="${x.id}" ${x.id===P.meal?'selected':''}>${esc(x.name)}</option>`).join('')}</select></label><label>Tijd (mag leeg)<input type="time" id="rpt" value="${P.t}"></label>
  <button class="pri wide" data-a="rpSave">${P.on?'Opslaan':'Herhalen'}</button>${P.on?'<button class="wide warn" data-a="rpStop">Stoppen met herhalen</button>':''}<p class="soft sm">Dagen die al zijn ingevuld, veranderen niet.</p>`);
}
/* Een kopie van een product vervangt het product in deze ene regel. */
function swapFood(x){
  const{d,id}=V.swap;V.swap=null;let u=null;
  if(day(d).items.some(i=>i.id===id))u=editDay(d,o=>{const i=o.items.find(i=>i.id===id);i.f=x.id;if(i.u){const p=x.p.find(p=>p[0]===i.u)||(x.p.length===1?x.p[0]:null);if(p){i.u=p[0];i.g=+(i.q*p[1]).toFixed(2)}else{delete i.u;delete i.q}}});
  go('diary',{date:d});toast('Kopie bewaard en in je dagboek gezet',u);
}
/* Terug naar de maaltijd die je vanuit het dagboek bewerkt. */
function tplBack(){const b=V.tb;go('diary',{tpl:null,date:b.d});V.tb=b;tplSheet(b.tid)}
function tplFinish(){
  const b=V.tb;V.tb=null;if(!b||b.tid!==V.tid||!S.meals[b.tid])return false;const m=S.meals[b.tid];
  if(!b.swap){toast('Opgeslagen. Wat al in je dagboek staat, blijft zo.');return true}
  const L=rowItems(b.k,b.d);if(!L.length||!m.items.length)return false;
  const u=editDay(b.d,o=>{const at=o.items.findIndex(i=>inRow(i,b.k)),{m:meal,r,t,ta}=L[0];o.items=o.items.filter(i=>!inRow(i,b.k));o.items.splice(at,0,...bare(portion(m)).map(i=>({...i,id:uid(),m:meal,r,rn:m.name,ri:b.tid,...(t?{t,...(ta?{ta}:{})}:{})})))});
  toast('Kopie bewaard en in je dagboek gezet',u);return true;
}
const ROW={
rowDel:e=>rowDelete(e.k),rowMenu:e=>rowMenu(e.k),rowRep:e=>repSheet(e.k),rowCopy(e){const L=rowItems(e.k);copySheet(rowName(L)+' kopiëren',L)},
/* Alles van één eetmoment bij elkaar, bijvoorbeeld je hele ontbijt. */
mealNuts(e){
  const d=e.d||V.date,L=day(d).items.filter(i=>i.m===e.id);if(!L.length)return;
  const t=total(L),r=kcalRange(L),pct=k=>onDay(d,()=>f(t.v[k]/goal(k)*100,0)),none=k=>t.cov[k]<.05,R=[...L].sort((a,b)=>kcalOf(b)-kcalOf(a));
  sheet(`<h3 tabindex="-1" autofocus style="outline:0">${esc(mName(d,e.id))}</h3><div class="prev">${[['kcal','kcal',''],['prot','eiwit',' g'],['carb','koolh.',' g'],['fat','vet',' g']].map(([k,l,u])=>`<button data-a="mac" data-k="${k}" data-m="${esc(e.id)}" data-d="${d}"><b>${f(t.v[k],0)}${u}</b><span class="soft sm">${l}<br>${pct(k)}%</span></button>`).join('')}</div>
  <p class="soft sm">Percentages van je dagdoel. Tik op een getal om te zien waar het uit komt.${r.h>=50?` Deels geschat: waarschijnlijk ${r50(r.lo)} tot ${r50(r.hi)} kcal.`:''}</p>
  <ul class="list">${[['fib','Vezels'],['sug','Suikers'],['sat','Verzadigd vet'],['na','Zout']].map(([k,l])=>`<li class="row" style="padding:8px 0"><span class="g">${l}</span><span class="num">${none(k)?'onbekend':(t.cov[k]<.9?'minstens ':'')+sh(k,t.v[k])}</span></li>`).join('')}</ul>
  <h3 style="font-size:18px;margin-top:16px">Waar het uit komt</h3><ul class="list">${R.map(i=>{const x=food(i.f),v=k=>f((x?.v[k]||0)*i.g/100,0);return`<li class="row" style="padding:8px 0"><span class="g"><b>${esc(x?.n||'Verwijderd product')}</b><br><span class="soft sm">${amtText(i)} · ${v('prot')} g eiwit · ${v('carb')} g koolh. · ${v('fat')} g vet</span></span><span class="num">${f(kcalOf(i),0)}</span></li>`}).join('')}</ul>
  <button class="pri wide" style="margin-top:14px" data-a="mealNutsAll" data-id="${esc(e.id)}" data-d="${d}">Alle vitamines en mineralen</button>`);
},
mealNutsAll(e){go('nuts',{nd:e.d,nr:V.v==='report'?1:0,ni:{n:mName(e.d,e.id),items:copy(day(e.d).items.filter(i=>i.m===e.id))}})},
rowNuts(e){const L=rowItems(e.k);go('nuts',{nd:V.date,nr:0,ni:{n:rowName(L),items:copy(L)}})},
rowMove(e){const L=rowItems(e.k);sheet(`<h3>${esc(rowName(L))} verplaatsen</h3><div class="menu">${mealIds(V.date).filter(m=>m.id!=='cron').map(m=>`<button class="wide" data-a="rowTo" data-k="${esc(e.k)}" data-id="${esc(m.id)}" ${m.id===L[0].m?'disabled':''}>${esc(m.name)}</button>`).join('')}</div>`)},
rowTo(e){closeSheet(true);moveRow(e.k,e.id)},
rowAdjust:e=>adjust(e.k.slice(2)),
rowSplit(e){const L=rowItems(e.k),u=editDay(V.date,o=>{for(const i of o.items)if(inRow(i,e.k)){delete i.r;delete i.rn;delete i.ri}});closeSheet(true);render();toast(rowName(L)+' opgesplitst',u)},
rowOrig(e){const L=rowItems(e.k),tid=origTid(L);tplSheet(tid);V.tb={tid,d:V.date,k:e.k}},
rowKeep(e){const L=rowItems(e.k),tid=uid();put('meals/'+tid,{name:L[0].rn,items:bare(L),rep:{on:false,days:[0,1,2,3,4,5,6],meal:slot(L[0].m)}});editDay(V.date,o=>{for(const i of o.items)if(inRow(i,e.k))i.ri=tid});tplSheet(tid);V.tb={tid,d:V.date,k:e.k}},
rowCopyMeal(e){const L=rowItems(e.k),tid=uid();put('meals/'+tid,{name:L[0].rn+' (kopie)',items:bare(L),rep:{on:false,days:[0,1,2,3,4,5,6],meal:slot(L[0].m)}});tplSheet(tid);V.tb={tid,d:V.date,k:e.k,swap:1}},
rowCopyFood(e){const i=rowItems(e.k)[0],{fav,hide,_h,bc,...x}=copy(food(i.f));editFood({...x,id:'e'+uid(),n:x.n+' (kopie)'},{swap:{d:V.date,id:i.id},msg:'Je bewerkt een kopie. Het oorspronkelijke product blijft zoals het is. Na opslaan staat de kopie op deze plek in je dagboek.'})},
rpDay(e){P.meal=$('#rpm').value;P.t=$('#rpt').value;const i=P.days.indexOf(+e.n);i<0?P.days.push(+e.n):P.days.splice(i,1);repDraw()},
rpSave(){
  if(!P.days.length)return toast('Kies minstens één dag.');
  const id=P.tid||uid(),old=S.meals[id]&&copy(S.meals[id]),t=$('#rpt').value,rep={on:true,days:[...P.days].sort(),meal:$('#rpm').value,from:P.on?old.rep.from:P.from,...(t?{t}:{})};
  put('meals/'+id,{...(old||{name:P.name,items:P.items,...(P.solo?{solo:1}:{})}),rep});closeSheet(true);render();toast(P.name+' staat op herhalen',()=>{put('meals/'+id,old||null);render()});
},
rpStop(){const id=P.tid,old=copy(S.meals[id]);put('meals/'+id,old.solo?null:{...old,rep:{...old.rep,on:false}});closeSheet(true);render();toast('Herhalen gestopt',()=>{put('meals/'+id,old);render()})}
};

/* ---------- Gebaren ---------- */
let gb=null,opened=null,noClick=0;
const slide=(li,x,anim)=>{const b=li.querySelector('.item');b.style.transition=anim?'transform .18s':'';b.style.transform=x?`translateX(${x}px)`:'';li.classList.toggle('to-del',x>0);li.classList.toggle('to-more',x<0)};
const shut=()=>{if(opened?.isConnected)slide(opened,0,true);opened=null;if(stale)setTimeout(refresh,300)};
const busy=()=>!!gb?.on||!!opened?.isConnected;
const learned=()=>{localStorage.setItem('voeding-gebaar','1')};
function pick(){
  const li=gb.li,r=li.getBoundingClientRect(),g=li.cloneNode(true);shut();gb.on='drag';slide(li,0);
  g.className='sw ghost';g.style.cssText=`left:${r.left}px;top:${r.top}px;width:${r.width}px`;g.setAttribute('aria-hidden','true');document.body.append(g);
  gb.g=g;gb.dy=gb.y0-r.top;li.classList.add('lift');document.body.classList.add('dragging');navigator.vibrate?.(30);dragTo();
  const step=()=>{if(gb?.on!=='drag')return;const top=($('.vast')?.offsetHeight||0)+30,bot=innerHeight-$('#nav').offsetHeight-($('.duim')?.offsetHeight||0)-50,s=gb.y<top?-Math.min(12,(top-gb.y)/5+2):gb.y>bot?Math.min(12,(gb.y-bot)/5+2):0;if(s){scrollBy(0,s);dragTo()}requestAnimationFrame(step)};requestAnimationFrame(step);
}
function dragTo(){
  gb.g.style.top=gb.y-gb.dy+'px';let sec=null,best=1e9;
  for(const s of document.querySelectorAll('.meal[data-m]')){if(s.dataset.m==='cron'&&!s.contains(gb.li))continue;const r=s.getBoundingClientRect(),q=gb.y<r.top?r.top-gb.y:gb.y>r.bottom?gb.y-r.bottom:0;if(q<best){best=q;sec=s}}
  document.querySelectorAll('.drop,.ins').forEach(e=>e.classList.remove('drop','ins'));if(!sec)return gb.to=null;
  const next=[...sec.querySelectorAll('.sw')].find(l=>{if(l===gb.li)return false;const r=l.getBoundingClientRect();return gb.y<r.top+r.height/2});
  sec.classList.add('drop');next?.classList.add('ins');gb.to={m:sec.dataset.m,before:next?.dataset.k||null};
}
function endGb(){
  if(!gb)return;clearTimeout(gb.tm);gb.g?.remove();gb.li.classList.remove('lift');document.body.classList.remove('dragging');document.querySelectorAll('.drop,.ins').forEach(e=>e.classList.remove('drop','ins'));gb=null;
}
document.addEventListener('pointerdown',e=>{
  noClick=0;if(gb||e.button||!e.isPrimary)return;const li=e.target.closest?.('#view .sw');if(opened&&opened!==li)shut();
  if(!li||!e.target.closest('.item'))return;
  gb={li,id:e.pointerId,x0:e.clientX,y0:e.clientY,x:e.clientX,y:e.clientY,mouse:e.pointerType==='mouse',base:opened===li?new DOMMatrix(getComputedStyle(li.querySelector('.item')).transform).m41:0};
  if(!gb.mouse)gb.tm=setTimeout(()=>{if(gb&&!gb.on)pick()},380);
});
document.addEventListener('pointermove',e=>{
  if(!gb||e.pointerId!==gb.id)return;gb.x=e.clientX;gb.y=e.clientY;const dx=gb.x-gb.x0,dy=gb.y-gb.y0;
  if(!gb.on){
    if(Math.hypot(dx,dy)<8)return;clearTimeout(gb.tm);
    if(Math.abs(dx)>Math.abs(dy)*1.2){gb.on='swipe';try{gb.li.setPointerCapture(gb.id)}catch{}}else if(gb.mouse)return pick();else return endGb();
  }
  if(gb.on==='drag')return dragTo();
  const w=gb.li.offsetWidth;slide(gb.li,Math.max(-w,Math.min(w,gb.base+dx)));gb.li.classList.toggle('full',Math.abs(gb.base+dx)>w*.55);
});
document.addEventListener('pointerup',e=>{
  if(!gb||e.pointerId!==gb.id)return;const{on,li,to,base,x,x0}=gb,k=li.dataset.k,v=base+x-x0,w=li.offsetWidth;
  if(!on)return endGb();noClick=Date.now()+400;endGb();li.classList.remove('full');learned();
  if(on==='drag'){if(to&&to.before!==k)moveRow(k,to.m,to.before);if(stale)refresh();return}
  if(v>w*.55){opened=null;return rowDelete(k)}
  if(v<-w*.55){slide(li,0,true);opened=null;return rowMenu(k)}
  if(Math.abs(v)>36&&!(base&&Math.sign(v)===Math.sign(base)&&Math.abs(v)<Math.abs(base)-15)){if(opened&&opened!==li)shut();slide(li,Math.sign(v)*72,true);opened=li}else{slide(li,0,true);opened=null;if(stale)refresh()}
});
document.addEventListener('pointercancel',e=>{if(!gb||e.pointerId!==gb.id)return;const li=gb.li;endGb();li.classList.remove('full');slide(li,0,true);opened=null});
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&gb?.on){const li=gb.li;endGb();slide(li,0,true);noClick=Date.now()+1e4}});
/* Tijdens het slepen mag de pagina niet mee scrollen. */
document.addEventListener('touchmove',e=>{if(gb?.on&&e.cancelable)e.preventDefault()},{passive:false});
document.addEventListener('contextmenu',e=>{const li=e.target.closest?.('#view .sw');if(!li)return;e.preventDefault();if(e.pointerType==='mouse'&&!gb?.on)rowMenu(li.dataset.k)});
document.addEventListener('click',e=>{
  if(Date.now()<noClick){noClick=0;e.preventDefault();e.stopPropagation();return}
  if(opened&&e.target.closest('.sw')===opened&&e.target.closest('.item')){e.preventDefault();e.stopPropagation();shut()}
},true);
const gestureHint=o=>localStorage.getItem('voeding-gebaar')||!o.items.length?'':`<p class="soft sm" style="margin-top:14px">${matchMedia('(hover:hover) and (pointer:fine)').matches?'Sleep een regel naar een ander eetmoment. Alle opties staan onder ⋯.':'Swipe een regel naar links voor opties en naar rechts om te verwijderen. Houd hem ingedrukt om hem te verplaatsen.'}</p>`;
