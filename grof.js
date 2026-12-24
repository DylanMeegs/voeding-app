'use strict';
/* ---------- Grof schatten: uit eten, feestje of kerstdiner ----------
   Elk gerecht is opgebouwd uit basisproducten, in grammen zoals een restaurant ze ongeveer serveert, met vet en saus erbij.
   Het blijft een ruwe schatting. */
const GR=[
['Vooraf',[
['Brood met kruidenboter','2 stukken',[['Witbrood',60],['Roomboter',20]]],
['Soep, helder','1 kom',[['Kippensoep',300]]],
['Soep, gebonden','1 kom',[['Tomatensoep',270],['Slagroom',30]]],
['Carpaccio','1 bord',[['Biefstuk, bereid',80],['Parmezaanse kaas',15],['Pesto',20],['Rucola',15],['Pompoenpitten',5]]],
['Gerookte zalm','1 bord',[['Gerookte zalm',80],['Witbrood',30],['Roomkaas',20]]],
['Garnalencocktail','1 glas',[['Garnalen, bereid',80],['Mayonaise',25],['Sla',30],['Ketchup',10]]],
['Salade met geitenkaas','1 bord',[['Zachte geitenkaas',50],['Sla',60],['Walnoten',15],['Honing',10],['Olijfolie',10]]],
['Borrelhapjes','1 handvol',[['Braadworst',30],['Goudse kaas 48+',25],['Chips, naturel',15],['Olijven',15]]]]],
['Hoofdgerecht',[
['Rollade of gebraden vlees','1 portie',[['Karbonade, bereid',140],['Roomboter',10]]],
['Biefstuk','1 stuk',[['Biefstuk, bereid',180],['Roomboter',12]]],
['Kalkoen of kip','1 portie',[['Kalkoenfilet, bereid',160],['Roomboter',10]]],
['Vis','1 moot',[['Zalm, bereid',150],['Roomboter',12]]],
['Gourmet, alleen vlees en vis','1 persoon',[['Biefstuk, bereid',70],['Kipfilet, bereid',70],['Braadworst',40],['Spek, gebakken',20],['Garnalen, bereid',30],['Roomboter',15]]],
['Kaasfondue met brood','1 persoon',[['Emmentaler',180],['Witbrood',150],['Witte wijn',60]]],
['Raclette, alleen kaas','1 persoon',[['Goudse kaas 48+',150]]],
['Stoofvlees','1 portie',[['Rundvlees, gestoofd',170],['Ui',50],['Roomboter',12],['Tarwebloem',5]]],
['Vegetarisch hoofdgerecht','1 portie',[['Champignons, gebakken',100],['Pasta, gekookt',150],['Roomkaas',30],['Parmezaanse kaas',20],['Olijfolie',12]]],
['Pizza','1 hele',[['Pizza kaas',420]]],
['Hamburger','1 stuk',[['Hamburger met broodje',250]]],
['Pasta met roomsaus','1 bord',[['Pasta, gekookt',300],['Slagroom',60],['Spek, gebakken',40],['Parmezaanse kaas',20]]],
['Pasta met tomatensaus en gehakt','1 bord',[['Pasta, gekookt',300],['Rundergehakt, bereid',100],['Tomatensaus voor pasta',150],['Parmezaanse kaas',15],['Olijfolie',10]]],
['Sushi','12 stuks',[['Witte rijst, gekookt',280],['Zalm, rauw',90],['Suiker',8],['Mayonaise',12],['Sojasaus',15]]],
['Curry met rijst','1 bord',[['Kippendij, bereid',150],['Kokosmelk',120],['Witte rijst, gekookt',250],['Zonnebloemolie',12],['Ui',40]]],
['Nasi of bami','1 bord',[['Witte rijst, gekookt',350],['Kippendij, bereid',80],['Ei, gebakken',50],['Zonnebloemolie',20],['Sojasaus',15]]],
['Kapsalon','1 bak',[['Friet',300],['Kippendij, bereid',150],['Goudse kaas 48+',60],['Mayonaise',50],['Sla',40]]]]],
['Erbij',[
['Aardappelgratin','1 schep',[['Aardappel, gekookt',150],['Slagroom',50],['Goudse kaas 48+',20]]],
['Aardappelkroketjes of gebakken aardappel','1 portie',[['Ovenfriet',150],['Zonnebloemolie',5]]],
['Friet','1 portie',[['Friet',175]]],
['Aardappelpuree','1 schep',[['Aardappelpuree',200]]],
['Rijst','1 schep',[['Witte rijst, gekookt',180]]],
['Groente met boter','1 schep',[['Sperziebonen',100],['Wortel, gekookt',50],['Roomboter',8]]],
['Rode kool','1 schep',[['Rode kool, gekookt',150],['Suiker',8],['Appelmoes',20]]],
['Stoofpeertjes','2 stuks',[['Peer',150],['Suiker',20]]],
['Huzaren- of aardappelsalade','1 schep',[['Aardappel, gekookt',100],['Mayonaise',35],['Doperwten',20],['Ham, gekookt',15]]],
['Salade met dressing','1 schaaltje',[['Sla',60],['Tomaat',40],['Komkommer',30],['Olijfolie',12]]],
['Jus of vleessaus','1 lepel',[['Roomboter',12],['Tarwebloem',4],['Ui',10]]],
['Mayonaise of koude saus','1 lepel',[['Mayonaise',25]]],
['Stokbrood','2 stukken',[['Witbrood',60]]]]],
['Toe',[
['IJs','2 bollen',[['Roomijs, vanille',120]]],
['Dame blanche','1 coupe',[['Roomijs, vanille',150],['Pure chocolade 70%',25],['Slagroom',40]]],
['Tiramisu','1 stuk',[['Roomkaas',70],['Slagroom',30],['Suiker',20],['Ei, rauw',25],['Speculaas, boterkoekje',25],['Cacaopoeder',3]]],
['Chocolademousse','1 schaaltje',[['Pure chocolade 70%',40],['Slagroom',50],['Suiker',10],['Ei, rauw',30]]],
['Taart of gebak','1 punt',[['Appeltaart',150],['Slagroom',20]]],
['Kerststol met spijs','1 plak',[['Witbrood',50],['Rozijnen',20],['Amandelen',12],['Suiker',14],['Roomboter',10]]],
['Kaasplankje','1 persoon',[['Brie',35],['Goudse kaas 48+',30],['Druiven',50],['Witbrood',25]]],
['Oliebol','1 stuk',[['Witbrood',45],['Zonnebloemolie',10],['Rozijnen',10],['Suiker',6]]],
['Chocola of bonbons','3 stuks',[['Melkchocolade',35]]]]],
['Drinken',[
['Rode wijn','1 glas',[['Rode wijn',150]]],
['Witte wijn of bubbels','1 glas',[['Witte wijn',130]]],
['Bier','1 glas',[['Bier, pils',250]]],
['Cocktail','1 glas',[['Sterke drank 40%',50],['Cola',120],['Suiker',5]]],
['Frisdrank','1 glas',[['Cola',250]]],
['Vruchtensap','1 glas',[['Sinaasappelsap',200]]],
['Koffie verkeerd of cappuccino','1 kop',[['Koffie, zwart',100],['Volle melk',120]]]]]];
const grId=n=>'g_'+norm(n).replace(/[^a-z0-9]+/g,'-');
/* Een gerecht als product: waarden per 100 gram, alles als schatting gemerkt. */
const grCache={};
function grFood(n,por,parts){
  if(grCache[n])return grCache[n];const L=parts.filter(p=>p[1]).map(([b,g])=>({x:BASIS.find(x=>x.n===b),g})),w=L.reduce((a,p)=>a+p.g,0),v={};
  for(const{k}of OPP)if(L.every(p=>p.x.v[k]!=null||p.g/w<.1))v[k]=+(L.reduce((a,p)=>a+(p.x.v[k]||0)*p.g,0)/w).toPrecision(4);
  return grCache[n]={id:grId(n),n,b:'',v,e:allEst(v),es:['een ruwe schatting van het gerecht'],p:[[por,w]],s:'ruwe schatting'};
}
const GRSIZE={.7:'Klein',1:'Gewoon',1.4:'Groot'};
let GG=null;
const grAll=()=>GR.flatMap(([,L])=>L);
const grSum=()=>{const v={kcal:0,prot:0,carb:0,fat:0};for(const n in GG.n){const x=grFood(...grAll().find(d=>d[0]===n)),g=x.p[0][1]*GG.n[n]*GG.size/100;for(const k in v)v[k]+=(x.v[k]||0)*g}return v};
const grTotal=()=>{const v=grSum();return v.kcal?`<b>${f(v.kcal,0)} kcal</b> <span class="soft sm">waarschijnlijk tussen ${f(Math.round(v.kcal*.75/50)*50,0)} en ${f(Math.round(v.kcal*1.25/50)*50,0)}</span><br><span class="sm">${f(v.prot,0)} g eiwit · ${f(v.carb,0)} g koolhydraten · ${f(v.fat,0)} g vet</span>`:'<span class="soft">Tik aan wat je ongeveer at of gaat eten.</span>'};
function grView(){
  return back('Grof schatten')+`<p class="soft">Voor uit eten of een feestje. Kies wat het dichtst in de buurt komt, het hoeft niet precies.</p>
  <div class="two" style="margin-top:12px"><label class="full">Naam<input data-c="grName" value="${esc(GG.name)}" placeholder="Bijvoorbeeld Kerstdiner"></label>${placeHtml()}</div>
  <p class="sm" style="margin:14px 0 6px">Hoe groot waren de porties?</p><div class="chips" role="group" aria-label="Portiegrootte">${Object.entries(GRSIZE).sort((a,b)=>a[0]-b[0]).map(([k,l])=>`<button data-a="grSize" data-n="${k}" aria-pressed="${GG.size===+k}">${l}</button>`).join('')}</div>
  ${GR.map(([h,L])=>`<h2>${h}</h2><ul class="list">${L.map(d=>{const x=grFood(...d),n=GG.n[d[0]]||0;return`<li class="row gr ${n?'on':''}"><button class="item g" data-a="grAdd" data-id="${esc(d[0])}"><span><b>${esc(d[0])}</b><small>${esc(d[1])} · ${f(x.v.kcal*x.p[0][1]*GG.size/100,0)} kcal</small></span></button>${n?`<button class="plus" data-a="grMin" data-id="${esc(d[0])}" aria-label="${esc(d[0])} minder">−</button><b class="cnt">${f(n)}</b>`:''}<button class="plus" data-a="grAdd" data-id="${esc(d[0])}" aria-label="${esc(d[0])} erbij">+</button></li>`}).join('')}</ul>`).join('')}
  <h2>Weet je het echt niet?</h2><div class="note">Vul de dag aan tot een totaal dat je redelijk lijkt. Voor je gemiddelde is dat beter dan een lege avond.<div class="row" style="margin-top:8px"><input class="g" id="grt" inputmode="numeric" aria-label="Totaal voor de dag in kcal" value="${Math.round(goal('kcal')*1.2/100)*100}"><button data-a="grFill">Aanvullen</button></div></div>
  <div class="grbar"><div id="grs">${grTotal()}</div><button class="pri" data-a="grSave" ${Object.keys(GG.n).length?'':'disabled'}>Toevoegen</button></div>`;
}
const GROF={
grof(){V.tpl=V.grp=null;const h=new Date().getHours(),m=V.v==='add'?V.meal:guessMeal(),d=V.v==='add'?V.date:today();GG={n:{},size:1,name:''};go('grof',{date:d,meal:m,tm:null})},
grSize(e){GG.size=+e.n;render()},
grAdd(e){GG.n[e.id]=(GG.n[e.id]||0)+1;render()},
grMin(e){const n=GG.n[e.id]-.5;if(n>=.5)GG.n[e.id]=n;else delete GG.n[e.id];render()},
grSave(){
  const d=V.date,r=uid(),rn=GG.name.trim()||'Uit eten',L=Object.keys(GG.n).map(n=>{const x=grFood(...grAll().find(d=>d[0]===n)),q=+(GG.n[n]*GG.size).toFixed(2);return{f:keep(x),g:+(x.p[0][1]*q).toFixed(1),q,u:x.p[0][0],r,rn}});
  if(!L.length)return;const u=addItems(L,d,V.meal);go('diary',{date:d});toast(rn+' toegevoegd',u);
},
grFill(){
  const d=V.date,want=num($('#grt').value),have=total(day(d).items).kc,k=want-have;if(!(want>0&&want<=9000))return toast('Vul een totaal in tussen 1 en 9.000 kcal.');if(k<50)return toast(`Je zit op deze dag al op ${f(have,0)} kcal.`);
  /* Verdeling van een gemiddelde maaltijd buiten de deur: 15% eiwit, 40% vet en 45% koolhydraten. */
  const x=blank({id:'g_onbekend',n:'Onbekend eten',v:{kcal:1000,prot:37.5,fat:44.4,carb:112.5},e:{prot:1,fat:1,carb:1},p:[['1.000 kcal',100]],es:['een ruwe schatting'],s:'ruwe schatting'});
  const u=addItems([{f:keep(x),g:+(k/10).toFixed(1)}],d,V.meal);go('diary',{date:d});toast(`${f(k,0)} kcal aangevuld`,u);
}
};
