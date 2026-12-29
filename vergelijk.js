'use strict';
/* ---------- Vergelijken met Cronometer ----------
   Hulp bij het overstappen: de losse producten die Cronometer de laatste 14 dagen naar Health Connect schreef, komen via het health dashboard binnen.
   Ze komen nooit in het dagboek en tellen nergens mee. */
const cronDays=()=>HEALTH?.cron?.days||{};
/* Alleen dagen vanaf het moment dat je zelf in deze app logt. */
const cmpDays=()=>{const own=Object.keys(S.days).filter(d=>S.days[d].items.length&&S.days[d].src!=='cron').sort()[0];return own?Object.keys(cronDays()).filter(d=>d>=own&&d<=today()&&S.days[d]?.src!=='cron').sort().reverse():[]};
/* Cronometer gebruikt vaak Engelse namen. */
const ENG={egg:'ei',eggs:'ei',spinach:'spinazie',banana:'banaan',bread:'brood',rice:'rijst',salmon:'zalm',blueberries:'bosbessen',strawberries:'aardbeien',raspberries:'frambozen',apple:'appel',orange:'sinaasappel',kiwifruit:'kiwi',beans:'bonen',chocolate:'chocolade',oats:'haver',oatmeal:'havermout',milk:'melk',chicken:'kip',beef:'rund',cheese:'kaas',potato:'aardappel',potatoes:'aardappel',yogurt:'yoghurt',butter:'boter',honey:'honing',tomato:'tomaat',onion:'ui',carrots:'wortel',cucumber:'komkommer',nuts:'noten',walnuts:'walnoten',almonds:'amandelen',peanut:'pinda',oil:'olie',tuna:'tonijn',ham:'ham',cream:'room',mushrooms:'champignons',peppers:'paprika',broccoli:'broccoli'};
const woorden=s=>[...new Set(norm(s).split(/[^a-z0-9]+/).filter(w=>w.length>1).map(w=>ENG[w]||w))];
const lijkt=(a,b)=>{const A=woorden(a),B=woorden(b);return A.length&&B.length?A.filter(w=>B.some(x=>x===w||w.length>3&&x.length>3&&(x.startsWith(w)||w.startsWith(x)))).length/Math.min(A.length,B.length):0};
/* Koolhydraten met vezels, net als in Cronometer. */
const vier=items=>{const v=total(items).v;return[v.kcal,v.prot,v.carb+v.fib,v.fat]};
const verschil=(a,b)=>(4*Math.abs(a[1]-b[1])+4*Math.abs(a[2]-b[2])+9*Math.abs(a[3]-b[3]))/Math.max(a[0],b[0],60);
/* Koppelt elk product uit Cronometer aan hooguit één regel (of samengestelde maaltijd) in de app, de beste combinaties eerst. */
function compare(d){
  const items=day(d).items.filter(i=>food(i.f)),seen={},done=C().cmp?.[d]||[],groups=[...new Set(items.map(i=>i.r).filter(Boolean))];
  const cron=(cronDays()[d]||[]).map(([n,...v])=>{const k=n+'|'+Math.round(v[0]);seen[k]=(seen[k]||0)+1;return{n,v,key:k+'|'+seen[k]}});
  const app=[...items.map(i=>({n:food(i.f).n+' '+(food(i.f).b||''),show:food(i.f).n,ids:[i.id],v:vier([i])})),...groups.map(r=>{const G=items.filter(i=>i.r===r);return{n:G[0].rn,show:G[0].rn,ids:G.map(i=>i.id),v:vier(G)}}).filter(g=>g.ids.length>1)];
  const P=[];
  cron.forEach((c,x)=>app.forEach((a,y)=>{
    const s=lijkt(c.n,a.n),m=verschil(c.v,a.v),kc=Math.abs(c.v[0]-a.v[0])/Math.max(c.v[0],a.v[0],20);
    if(s>=.5&&kc<=.5||c.v[0]>=30&&kc<=.12&&m<=.15)P.push({x,y,cost:m+kc-s});
  }));
  const used=new Set(),hit=new Map();
  for(const{x,y}of P.sort((a,b)=>a.cost-b.cost)){if(hit.has(x)||app[y].ids.some(i=>used.has(i)))continue;hit.set(x,app[y]);app[y].ids.forEach(i=>used.add(i))}
  const L=cron.map((c,x)=>({...c,app:hit.get(x)||null,man:!hit.has(x)&&done.includes(c.key)}));
  const sum=cron.reduce((s,c)=>s.map((a,i)=>a+c.v[i]),[0,0,0,0]);
  return{ok:L.filter(c=>c.app||c.man),miss:L.filter(c=>!c.app&&!c.man),extra:items.filter(i=>!used.has(i.id)),sum,app:vier(items),n:cron.length};
}
const cmpCard=d=>{if(!cmpDays().includes(d))return'';const r=compare(d);return`<button class="adv" data-a="cmp" data-id="${d}">${tegel('trend','var(--c-prot)')}<small>Vergelijken met Cronometer</small><b>${r.ok.length} van de ${r.n} afgestreept</b><span class="sm">${r.miss.length?`${r.miss.length} ${r.miss.length===1?'product staat':'producten staan'} nog niet in deze app. Bekijk welke.`:'Alles uit Cronometer staat ook in deze app.'}</span></button>`};
const cmpView=()=>{
  const D=cmpDays(),d=D.includes(V.cd)?V.cd:D[0];
  if(!d)return back('Vergelijken')+'<p>Er zijn geen dagen die in Cronometer en in deze app staan. Stop je met Cronometer, dan is dat precies de bedoeling.</p>';
  V.cd=d;const r=compare(d),N=['Calorieën','Eiwit','Koolhydraten','Vet'],kc=n=>`<span class="num">${f(n,0)}</span>`;
  let h=back('Vergelijken')+`<div class="chips" role="group" aria-label="Dag">${D.map(x=>`<button data-a="cmpDay" data-id="${x}" aria-pressed="${x===d}">${cap(dname(x,{weekday:'short',day:'numeric',month:'short'}))}</button>`).join('')}</div>`;
  h+=`<table class="cmp"><thead><tr><th></th><th scope="col">Cronometer</th><th scope="col">Deze app</th><th scope="col">Verschil</th></tr></thead><tbody>${N.map((n,i)=>`<tr><th scope="row">${n}</th><td>${f(r.sum[i],0)}</td><td>${f(r.app[i],0)}</td><td>${Math.round(r.app[i]-r.sum[i])?sgn(r.app[i]-r.sum[i],0):'0'}</td></tr>`).join('')}</tbody></table><p class="soft sm">Calorieën in kcal, de rest in gram. Koolhydraten zijn hier met vezels, zoals Cronometer ze telt.${HEALTH.cron.export?` Export van ${esc(HEALTH.cron.export)}. Wat je daarna in Cronometer invulde, staat hier nog niet.`:''}</p>`;
  h+=`<h2>Nog af te strepen</h2>`+(r.miss.length?`<ul class="list">${r.miss.map(c=>`<li class="row cmpr"><button class="tick" data-a="cmpTick" data-id="${esc(c.key)}" aria-label="${esc(c.n)} afstrepen"></button><span class="g"><b>${esc(c.n)}</b><small>${f(c.v[1],0)} eiwit · ${f(c.v[2],0)} koolh. · ${f(c.v[3],0)} vet</small></span>${kc(c.v[0])}<button data-a="cmpFind" data-id="${esc(c.n)}">Zoek</button></li>`).join('')}</ul><p class="soft sm" style="margin-top:8px">Met Zoek voeg je het toe aan deze app. Staat het er al onder een andere naam, tik dan op het rondje.</p>`:'<p>Alles uit Cronometer staat ook in deze app.</p>');
  if(r.ok.length)h+=`<h2>Afgestreept</h2><ul class="list">${r.ok.map(c=>`<li class="row cmpr">${c.man?`<button class="tick on" data-a="cmpTick" data-id="${esc(c.key)}" aria-label="${esc(c.n)} niet meer afstrepen">✓</button>`:'<span class="tick on" aria-hidden="true">✓</span>'}<span class="g"><b>${esc(c.n)}</b><small>${c.app?`In deze app: ${esc(c.app.show)}, ${f(c.app.v[0],0)} kcal`:'Zelf afgestreept'}</small></span>${kc(c.v[0])}</li>`).join('')}</ul>`;
  if(r.extra.length)h+=`<h2>Alleen in deze app</h2><ul class="list">${r.extra.map(i=>`<li class="row cmpr"><span class="g"><b>${esc(food(i.f).n)}</b></span>${kc(kcalOf(i))}</li>`).join('')}</ul>`;
  return h+'<p class="soft sm" style="margin-top:20px">Dit is alleen een controle. Je dagboek verandert niet en je health dashboard telt per dag maar één bron: die met de meeste calorieën.</p>';
};
function cmpTick(k){
  const c=C(),m={...c.cmp},L=m[V.cd]||[];m[V.cd]=L.includes(k)?L.filter(x=>x!==k):[...L,k];
  for(const d in m)if(d<plus(today(),-21)||!m[d].length)delete m[d];
  c.cmp=m;saveCfg();render();
}
