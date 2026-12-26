'use strict';
/* ---------- Waar komt je eiwit, koolhydraten of vet vandaan? ----------
   Alle producten van een dag, week of maaltijd, van de grootste bijdrage naar de kleinste. */
const MACS=['prot','carb','fat','kcal'];
let MC=null;
/* t = uitkomst van avg() of total() met items en days erbij; n = naam van een maaltijd; m en d = terug naar die maaltijd. */
function macSheet(k,t){
  MC=t;const n=t.days.length||1,one=n===1,d=one?t.days[0]:null,u=k==='kcal'?' kcal':' g',g=onDay(d,()=>goal(k)),am=a=>f(a,a<10&&k!=='kcal'?1:0)+u;
  const L=contrib(k,t.items),max=L[0]?.a||1,unk=[...new Set(t.items.map(i=>i.f))].filter(id=>food(id)&&food(id).v[k]==null&&!food(id).sup).length;
  const sub=x=>{const I=t.items.filter(i=>i.f===x.id);
    if(!one)return`${I.length} keer deze periode`;
    const where=[...new Set(I.map(i=>i.m))].map(m=>mealOf(d,m)?.name).filter(Boolean);return(t.n?'':where.length?esc(where.join(', '))+' · ':'')+(I.length>2?`${I.length} keer`:I.map(amtText).join(' + '))};
  sheet(`<div class="chips" role="group" aria-label="Kies">${MACS.map(q=>`<button data-a="macK" data-k="${q}" aria-pressed="${q===k}"><i class="dot b-${q}"></i>${MKORT[q]}</button>`).join('')}</div>
  <h3 tabindex="-1" autofocus style="outline:0;margin-top:12px">${t.n?esc(t.n)+': ':''}${f(t.v[k],0)}${u}</h3><p class="soft sm">${one?`${f(t.v[k]/g*100,0)}% van je dagdoel van ${f(g,0)}${u}.`:`Gemiddeld per dag over ${n} dagen. Je doel is ${f(g,0)}${u}.`}${unk?` Van ${unk===1?'één product is dit':unk+' producten is dit'} onbekend.`:''}</p>
  ${L.length?`<ol class="list mcl">${L.map(c=>`<li><div class="row">${ico(foodIco(c.x))}<span class="g"><b>${esc(c.x.n)}</b><br><span class="soft sm">${sub(c.x)}</span></span><span class="r"><b class="num">${am(c.a/n)}</b><br><span class="soft sm">${c.r<.005?'minder dan 1':f(c.r*100,0)}%</span></span></div><span class="bar b-${k}"><i style="width:${(c.a/max*100).toFixed(1)}%"></i></span></li>`).join('')}</ol>`:'<p style="margin-top:12px">Hier staat nog niets.</p>'}
  ${t.m?`<button class="wide" style="margin-top:14px" data-a="mealNuts" data-id="${esc(t.m)}" data-d="${d}">Terug naar ${esc(t.n)}</button>`:'<button class="wide" style="margin-top:14px" data-a="close">Sluiten</button>'}`);
}
const MACDO={
mac(e){
  if(e.m){const L=day(e.d).items.filter(i=>i.m===e.m);return macSheet(e.k,{...total(L),items:L,days:[e.d],n:mName(e.d,e.m),m:e.m})}
  macSheet(e.k,avg(V.v==='week'?weekLog(V.wm):[V.v==='diary'?V.date:V.v==='report'?V.rd:today()]));
},
macK(e){macSheet(e.k,MC)}
};
