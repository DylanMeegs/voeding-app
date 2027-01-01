'use strict';
/* ---------- Tijdstippen ----------
   Elke regel in het dagboek heeft een tijd (t). Eten tijdens de training heeft er geen: het health dashboard verdeelt dat over de training. */
const isIntra=m=>!!m&&(!!m.intra||/\bintra|(tijdens|onder|during).*(training|workout|gym|sport)/i.test(m.name));
const isSnack=m=>/tussen|snack/i.test(m?.name||'');
const mealOf=(d,id)=>mealIds(d).find(m=>m.id===id)||C().meals.find(m=>m.id===id);
const nowT=()=>{const n=new Date();return String(n.getHours()).padStart(2,'0')+':'+String(n.getMinutes()).padStart(2,'0')};
/* Je gewone tijd voor deze maaltijd: de middelste van de laatste 21 dagen. */
function usualT(id){const L=[];for(let i=1;i<=21;i++){const t=day(plus(today(),-i)).items.filter(x=>x.m===id&&x.t).map(x=>x.t).sort()[0];if(t)L.push(t)}return L.sort()[(L.length-1)>>1]||''}
/* Voorstel voor de tijd. Alleen "nu" als dat bij de maaltijd past, zodat achteraf invullen geen verkeerde tijd geeft. */
function timeFor(d,id){
  const m=mealOf(d,id);if(!m||id==='cron'||isIntra(m))return'';
  const own=day(d).items.filter(i=>i.m===id&&i.t).map(i=>i.t);if(own.length&&!isSnack(m))return own.at(-1);
  if(d===today()&&(guessMeal()===id||!/ontbijt|lunch|avond|diner/i.test(m.name)))return nowT();
  return isSnack(m)?'':usualT(id);
}
const curT=()=>V.tm??timeFor(V.date,V.meal);
/* Herkomst van een tijd (ta): niets = zelf ingesteld of bevestigd, 1 = moment van loggen, 2 = overgenomen van je gewone tijd of een andere dag. */
const setT=(n,t,ta)=>{delete n.t;delete n.ta;if(t&&/^\d\d:\d\d$/.test(t)){n.t=t;if(ta)n.ta=ta}};
const originT=(d,m,t)=>{const o=day(d).items.find(i=>i.m===m&&i.t===t);return o?o.ta||0:t===nowT()&&d===today()?1:2};
function newT(n,i,d){
  if(isIntra(mealOf(d,n.m)))return setT(n);
  if(i.t)return setT(n,i.t,2);
  const here=d===V.date&&n.m===V.meal,t=here?curT():timeFor(d,n.m);setT(n,t,here&&V.tm!=null?0:originT(d,n.m,t));
}
const timesOf=L=>[...new Set(L.map(i=>i.t||''))].sort();
const timeText=L=>{const T=timesOf(L).filter(Boolean);return T.length>1?T[0]+'–'+T.at(-1):T[0]||'Tijd?'};
const timeBtn=(m,L)=>!L.length?'':isIntra(m)?'<span class="soft sm">over je training</span>':`<button class="time" data-a="mealTime" data-id="${m.id}" aria-label="Tijd van ${esc(m.name)} wijzigen">${timeText(L)}</button>`;
function timeSheet(id){
  const L=day(V.date).items.filter(i=>i.m===id);V.mid=id;
  sheet(`<h3>Wanneer at je dit?</h3>${timesOf(L).map(t=>`<label>${esc([...new Set(L.filter(i=>(i.t||'')===t).map(i=>i.rn||food(i.f)?.n||'?'))].join(', '))}<input type="time" data-c="setTime" data-old="${t}" value="${t}"></label>`).join('')}<p class="soft sm">Je health dashboard gebruikt deze tijden voor je slaap en je training. De tijd van één product wijzig je door erop te tikken.</p><button class="pri wide" data-a="timeDone">Klaar</button>`);
}
/* Overzicht voor het dashboard, per eetmoment: tijd, tijdens training, naam, kcal, eiwit, koolhydraten zonder vezels, suiker, vet, cafeïne, vezels en herkomst van de tijd (0, 1 of 2). */
function moments(d){
  const M=new Map();for(const i of day(d).items){const k=i.m+'|'+(i.t||'');M.has(k)?M.get(k).push(i):M.set(k,[i])}
  return[...M.values()].map(L=>{const m=mealOf(d,L[0].m),v=total(L).v,n=x=>+(x||0).toFixed(1);return[L[0].t||'',isIntra(m)?1:0,m?.name||'',n(v.kcal),n(v.prot),n(v.carb),n(v.sug),n(v.fat),n(v.caf),n(v.fib),Math.max(...L.map(i=>i.ta||0))]});
}
/* Keuze van maaltijd, dag en tijd, voor als je niet vanuit een maaltijd toevoegt. */
const inPlace=()=>V.v!=='add';
/* Vanuit een dag (dagboek, scan, nieuw product) blijft die dag staan. Vanuit Inzicht of Producten is het vandaag. */
const DAYVIEW=['diary','add','food','label','plate','grof','sup'];
function setPlace(){if(inPlace())Object.assign(V,{tpl:null,grp:null,date:DAYVIEW.includes(V.v)&&!(V.v==='food'&&V.from==='foods')?V.date:today(),meal:guessMeal(),tm:null})}
const mealOpts=(d,id)=>mealIds(d).filter(m=>m.id!=='cron').map(m=>`<option value="${esc(m.id)}" ${m.id===id?'selected':''}>${esc(m.name)}</option>`).join('');
const timeField=()=>isIntra(mealOf(V.date,V.meal))?'<p class="soft sm" style="align-self:center">Wordt verdeeld over je training.</p>':`<label>Tijd<input type="time" data-c="addTime" value="${curT()}"></label>`;
const placeHtml=()=>`<label class="full">Maaltijd<select data-c="addMeal">${mealOpts(V.date,V.meal)}</select></label><label>Dag<input type="date" data-c="addDate" value="${V.date}"></label>${timeField()}`;
const placeBox=()=>inPlace()?`<div class="two" id="place">${placeHtml()}</div>`:'';
const placeChange=()=>{if($('#dlg').open&&$('#place'))$('#place').innerHTML=placeHtml();else render()};
/* ---------- Maaltijd of recept toevoegen, met porties ---------- */
let R=null;
function mealSheet(m,id){
  if(!m.items.length)return toast('In deze maaltijd zitten nog geen producten.');
  setPlace();R={m,id};
  sheet(`<h3>${esc(m.name)}</h3><p class="soft sm">${esc(m.items.map(i=>food(i.f)?.n||'?').join(', '))}</p><p class="sm">Hoeveel porties?</p>
  <div class="amt"><button data-a="porStep" data-n="-0.5" aria-label="Minder">−</button><input id="rq" inputmode="decimal" aria-label="Aantal porties" value="1"><button data-a="porStep" data-n="0.5" aria-label="Meer">+</button></div>
  <div class="prev" id="rp"></div>${placeBox()}<button class="pri wide" data-a="mealAdd">Toevoegen aan je dagboek</button>${id?`<button class="wide" data-a="tpl" data-id="${esc(id)}">Maaltijd wijzigen</button>`:''}`);
  mealPrev();
}
const mealScaled=()=>{const n=num($('#rq').value);return n>0?portion(R.m).map(({f,g,q,u})=>({f,g:+(g*n).toFixed(2),...(u?{q:+(q*n).toFixed(3),u}:{}),r:'n',rn:R.m.name,...(R.id||R.m.ri?{ri:R.id||R.m.ri}:{})})):null};
function mealPrev(){const L=mealScaled(),v=L&&total(L).v;$('#rp').innerHTML=[['kcal','kcal'],['prot','eiwit'],['carb','koolh.'],['fat','vet']].map(([k,l])=>`<span><b>${v?f(v[k],0):'–'}</b><span class="soft sm">${l}</span></span>`).join('')}
/* ---------- Zoeken in producten, maaltijden en dagboek ---------- */
const hit=(w,...s)=>{const h=norm(s.join(' '));return w.every(t=>h.includes(t))};
/* Wanneer at je dit? De nieuwste dagen eerst. */
function diaryHits(w,max=25){
  const out=[];
  for(const d of Object.keys(S.days).sort().reverse()){
    const seen=new Set();
    for(const i of S.days[d].items){
      if(out.length>=max)return out;
      if(i.r&&hit(w,i.rn)){if(!seen.has(i.r)){seen.add(i.r);out.push({d,i,G:S.days[d].items.filter(x=>x.r===i.r)})}continue}
      const x=food(i.f);if(x&&hit(w,x.n,x.b,x.z||''))out.push({d,i,x});
    }
  }
  return out;
}
const plusBtn=(a,id,n,x='')=>`<button class="plus" data-a="${a}" data-id="${esc(id)}" ${x} aria-label="${esc(n)} toevoegen aan je dagboek">+</button>`;
const rowPlus=(li,btn)=>li.replace('<li><button class="item"','<li class="row"><button class="item g"').replace(/<\/li>$/,btn+'</li>');
const mealRow=(id,m)=>`<li class="row"><button class="item g" data-a="tpl" data-id="${id}"><span><b>${esc(m.name)}</b><small>${m.items.length} ${m.items.length===1?'product':'producten'}${m.por>1?` · recept voor ${f(m.por,1)} porties`:''}${m.rep?.on?' · vanzelf '+daysText(m.rep.days):''}</small></span><span class="num">${f(portion(m).reduce((a,i)=>a+kcalOf(i),0),0)}</span></button>${plusBtn('mealPick',id,m.name)}</li>`;
const foodRow=x=>rowPlus(fItem(x,S.foods[x.id]&&!S.foods[x.id].hide?'editFood':'pick'),plusBtn('pick',x.id,x.n));
const kop=t=>`<h2 style="font-size:20px;margin-top:18px">${t}</h2>`;
function foodsRes(){
  const q=V.q.trim();if(asCode(q))return codeRes(asCode(q));const w=norm(q).split(/\s+/).filter(Boolean),M=Object.entries(S.meals).sort((a,b)=>a[1].name.localeCompare(b[1].name));
  if(!w.length){
    let h=`<div class="chips" style="margin-top:14px"><button data-a="tab" data-id="meals" aria-pressed="${V.tab==='meals'}">Mijn maaltijden</button><button data-a="tab" data-id="foods" aria-pressed="${V.tab==='foods'}">Mijn producten</button></div>`;
    if(V.tab==='meals')return h+`<ul class="list" style="margin-top:14px">${M.map(([id,m])=>mealRow(id,m)).join('')}</ul>${M.length?'':'<p class="soft">Een vaste maaltijd voeg je met één tik toe, of laat je elke dag vanzelf invullen. Je kunt ook een maaltijd uit je dagboek bewaren: tik in je dagboek op de naam van het eetmoment.</p>'}<button class="wide" style="margin-top:14px" data-a="newTpl">Nieuwe maaltijd</button>`;
    const u=usage(),L=Object.values(S.foods).filter(x=>!x.hide).sort((a,b)=>(b.fav||0)-(a.fav||0)||(u[b.id]?.n||0)-(u[a.id]?.n||0)||a.n.localeCompare(b.n));
    return h+`<ul class="list" style="margin-top:14px">${L.map(foodRow).join('')}</ul>${L.length?'':'<p class="soft">Producten die je gebruikt of zelf toevoegt, komen hier te staan.</p>'}`;
  }
  const mm=M.filter(([,m])=>!m.solo&&hit(w,m.name)||m.items.some(i=>hit(w,food(i.f)?.n||''))),L=search(q,''),H=diaryHits(w);let h='';
  if(mm.length)h+=kop('Mijn maaltijden')+`<ul class="list">${mm.map(([id,m])=>mealRow(id,m)).join('')}</ul>`;
  if(L.length)h+=kop('Producten')+`<ul class="list">${L.slice(0,V.more?40:8).map(foodRow).join('')}</ul>${L.length>8&&!V.more?'<button class="wide" style="margin-top:8px" data-a="moreFoods">Meer producten</button>':''}`;
  if(H.length)h+=kop('In je dagboek')+`<ul class="list">${H.map(({d,i,x,G})=>`<li class="row"><button class="item g" data-a="toDay" data-id="${d}"><span><b>${esc(G?i.rn:x.n)}</b><small>${cap(dname(d,{weekday:'short',day:'numeric',month:'short'}))} · ${esc(mealOf(d,i.m)?.name||(i.m==='cron'?'Cronometer':'Overig'))}${i.t?' '+i.t:''} · ${G?G.length+(G.length===1?' product':' producten'):amtText(i)}</small></span><span class="num">${f(G?G.reduce((a,z)=>a+kcalOf(z),0):kcalOf(i),0)}</span></button>${plusBtn('again',i.id,G?i.rn:x.n,`data-d="${d}"`)}</li>`).join('')}</ul>`;
  if(!mm.length&&!L.length&&!H.length)h+='<p class="soft" style="margin-top:14px">Niets gevonden.</p>';
  h+=`<button class="wide" style="margin-top:12px" data-a="off">Zoek “${esc(q)}” in de winkelproducten</button>`;
  return h+offHtml();
}
/* ---------- Porties van een product ---------- */
const porRows=x=>x.ng?`<div class="two"><label>Naam van één portie<input data-c="pn" data-n="0" placeholder="1 stuk" value="${esc(x.p[0]?.[0])}"></label><label>Gram per portie<input inputmode="decimal" data-c="pg" data-n="0" value=""></label></div><p class="soft sm">Cronometer geeft niet door hoeveel gram een portie was. Vul je het hier in, dan kun je dit product ook in grammen invoeren en meer porties maken.</p>`
  :`<fieldset class="por"><legend>Porties</legend>${(x.p.length?x.p:[['','']]).map((p,n)=>`<div class="row"><input class="g" data-c="pn" data-n="${n}" placeholder="1 stuk, 1 schep…" aria-label="Naam van portie ${n+1}" value="${esc(p[0])}"><input inputmode="decimal" data-c="pg" data-n="${n}" aria-label="Gram van portie ${n+1}" placeholder="gram" value="${p[1]?String(p[1]).replace('.',','):''}"><span class="soft sm">g</span><button data-a="porDel" data-n="${n}" aria-label="Portie ${n+1} weghalen">×</button></div>`).join('')}<button class="wide" data-a="porNew">Portie erbij</button>${x.cp!=null&&x.p[x.cp]?`<p class="soft sm">${esc(x.p[x.cp][0])} van ${f(x.p[x.cp][1])} g is ${f((x.v.kcal||0)*x.p[x.cp][1]/100,0)} kcal, zoals in Cronometer. Klopt het gewicht niet? Verander het hier, dan rekent de app alle waarden per 100 gram opnieuw uit.</p>`:''}</fieldset>`;
const cleanPor=x=>{const seen=new Set();if(!x.ng)x.p=x.p.filter(p=>p[1]>0).map(([n,g])=>[(n||'').trim()||'1 portie',g]).filter(([n])=>!seen.has(n)&&seen.add(n))};
