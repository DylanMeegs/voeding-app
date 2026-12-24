'use strict';
/* ---------- Welke producten missen vitamines en mineralen? ----------
   Het dagrapport laat per product zien wat onbekend is. Je vult dat aan vanuit een vergelijkbaar product. */
const MIC=STOF.filter(s=>s.g==='vit'||s.g==='min');
/* Stoffen die in geen enkel basisproduct staan (jodium zonder NEVO), kun je zo niet aanvullen. */
const micCan=()=>{const P=pool();return MIC.filter(s=>P.some(x=>x.v[s.k]!=null))};
const micGap=(x,L=micCan())=>L.filter(s=>x.v[s.k]==null).map(s=>s.k);
const micEst=x=>MIC.filter(s=>x.e?.[s.k]&&x.v[s.k]!=null).length;
const MICBIG=6;
/* Engelse namen uit Cronometer en merknamen, naar de namen van de basisproducten. */
const MICNL=[[/\beggs?\b/g,'eieren'],[/kruidnoten|pepernoten/g,'speculaas'],[/sri ?racha/g,'ketchup'],[/green beans/g,'sperziebonen'],[/blueberr\w*/g,'blauwe bessen'],[/chicken thigh\w*/g,'kippendij'],[/chicken breast\w*/g,'kipfilet'],[/dark chocolate/g,'pure chocolade'],[/milk chocolate/g,'melkchocolade'],[/sourdough bread/g,'witbrood volkorenbrood'],[/peanut butter/g,'pindakaas'],[/sweet potato\w*/g,'zoete aardappel'],[/olive oil/g,'olijfolie'],[/greek yog\w*/g,'griekse yoghurt'],[/ground beef|minced beef/g,'rundergehakt'],[/protein oats|havervlokken|\boats\b|oatmeal/g,'havermout'],[/designer|flavor powder|protein powder|\bwhey\b|milkshake/g,'whey-eiwitpoeder'],[/fusilli|penne|spaghetti|macaroni|tagliatelle/g,'pasta'],[/rijstpudding|rice pudding/g,'witte rijst'],[/monster energy|red ?bull|energy drink/g,'energydrank'],[/snackgroente\w*/g,'cherrytomaatjes komkommer paprika'],[/haribo|gummi\w*|gummy/g,'winegums'],[/whole ?grain|whole ?wheat/g,'volkoren'],[/\braw\b/g,'rauw'],[/\b(cooked|boiled)\b/g,'gekookt']];
const MICWEAK=/^(rauw|gekookt|bereid|gebakken|ongekookt|naturel|vers|zure|fijn|thuis)$/;
function micWords(x){let n=norm(x.n+' '+(x.b||''));for(const[a,b]of MICNL)n=n.replace(a,b);return[...new Set(toks(n).map(w=>norm(ENG[w]||w)))]}
/* Naam telt het zwaarst, daarna hoe de calorieën over eiwit, vet en koolhydraten verdeeld zijn. */
function micLike(x,n=8){
  const T=micWords(x),sh=v=>{const p=(v.prot||0)*4,g=(v.fat||0)*9,c=(v.carb||0)*4,s=p+g+c||1;return[p/s,g/s,c/s]},a=sh(x.v),L=micCan(),need=micGap(x,L),out=[];
  for(const y of pool()){
    if(y.id===x.id||need.length&&!need.some(k=>y.v[k]!=null))continue;
    const W=toks(y.n+' '+(y.z||'')),hit=T.map(t=>(MICWEAK.test(t)?.2:1)*Math.max(0,...W.map(w=>w===t?1:w.length>3&&t.endsWith(w)?.7:w.length>4&&t.startsWith(w)?.5:0)));
    const s=hit.reduce((p,q)=>p+q,0);if(s<.5)continue;
    const b=sh(y.v),d=a.reduce((p,q,i)=>p+Math.abs(q-b[i]),0)/2,k=x.ng||x.v.kcal==null?0:Math.min(1,Math.abs(x.v.kcal-(y.v.kcal||0))/200);
    out.push({y,s:Math.min(2,s)-d-k*.8});
  }
  return out.sort((p,q)=>q.s-p.s).slice(0,n).map(o=>o.y);
}
/* De producten van een dag: veel onbekend, een paar stoffen onbekend, aangevuld en bewust zo gelaten. */
function micDay(items){
  const L=micCan(),o={big:[],few:[],est:[],ok:[],full:0},kc={};
  for(const i of items)kc[i.f]=(kc[i.f]||0)+kcalOf(i);
  for(const id of Object.keys(kc)){
    const x=food(id);if(!x)continue;const gap=micGap(x,L),r={x,gap,est:micEst(x),kc:kc[id]};
    if(gap.length&&x.mok)o.ok.push(r);else if(gap.length>=MICBIG)o.big.push(r);else if(r.est)o.est.push(r);else if(gap.length)o.few.push(r);else o.full++;
  }
  for(const k of['big','few','est','ok'])o[k].sort((a,b)=>b.kc-a.kc);
  return o;
}
const micNames=g=>andList(g.map(low1));
const micRow=(r,t)=>`<li><button class="item" data-a="mic" data-id="${esc(r.x.id)}"><span><b>${esc(r.x.n)}</b><small>${t}</small></span><span><span class="num">${f(r.kc,0)}</span><small class="soft sm r">kcal</small></span></button></li>`;
function micSection(items){
  const o=micDay(items),n=micCan().length,not=o.big.length+o.few.length;if(!not&&!o.est.length&&!o.ok.length)return'';
  const all=not+o.est.length+o.ok.length+o.full,tot=items.reduce((a,i)=>a+kcalOf(i),0)||1,part=o.big.reduce((a,r)=>a+r.kc,0)/tot;
  const det=(t,L,w)=>L.length?`<details data-m="${t}" ${V.mo?.includes(t)?'open':''}><summary>${t} (${L.length})</summary><ul class="list">${L.map(r=>micRow(r,w(r))).join('')}</ul></details>`:'';
  let h='<h2>Vitamines en mineralen per product</h2>';
  h+=o.big.length?`<p class="soft sm">Van ${o.big.length} van je ${all} producten is veel onbekend, samen ${f(part*100,0)}% van je calorieën. Tik op een product om het aan te vullen vanuit een vergelijkbaar product.</p><ul class="list">${o.big.map(r=>micRow(r,`${r.gap.length} van ${n} onbekend${r.est?`, ${r.est} geschat`:''}`)).join('')}</ul>`:'<p class="soft sm">Er zijn geen producten waarvan veel onbekend is.</p>';
  h+=det('Mist een paar stoffen',o.few,r=>'Mist '+micNames(r.gap));
  h+=det('Aangevuld met een schatting',o.est,r=>`${r.est} geschat${r.x.es?.length?' op basis van '+esc(r.x.es.join(' en ')):''}${r.gap.length?'. Mist nog '+micNames(r.gap):''}`);
  h+=det('Zo gelaten',o.ok,r=>`${r.gap.length} van ${n} onbekend`);
  const no=MIC.filter(s=>!micCan().includes(s)&&items.some(i=>food(i.f)?.v[s.k]==null));
  if(no.length)h+=`<p class="soft sm">${cap(micNames(no.map(s=>s.k)))} telt hier niet mee, omdat de basisproducten daar geen waarde voor hebben.</p>`;
  return h;
}
const micList=(x,q)=>(q?search(q,'').filter(y=>(y.id[0]==='u'||y.id[0]==='n')&&y.id!==x.id).slice(0,12):micLike(x)).map(y=>fItem(y,'micIt')).join('')||`<li style="padding:10px 0">${q?'Niets gevonden.':'Niets gevonden op naam. Zoek hierboven.'}</li>`;
let micId=null;
/* Uitgeklapte lijsten blijven open, zodat je meteen verder kunt met het volgende product. */
const micSave=(x,t)=>{V.mo=[...document.querySelectorAll('details[data-m]')].filter(d=>d.open).map(d=>d.dataset.m);const old=copy(S.foods[x.id]||food(x.id));put('foods/'+x.id,x);closeSheet(true);render();toast(t,()=>{put('foods/'+x.id,old);render()})};
const micOwn=()=>{const{t,_h,...x}=copy(food(micId));return x};
const MICDO={
mic(e){
  micId=e.id;const x=food(e.id),gap=micGap(x),n=micCan().length,est=micEst(x),none=x.ng&&!(x.v.kcal>0);
  sheet(`<h3 tabindex="-1" autofocus style="outline:0">${esc(x.n)}</h3><p class="soft sm">${gap.length?gap.length>=n?'Alle vitamines en mineralen zijn onbekend.':`Onbekend: ${micNames(gap)}.`:'Alles is ingevuld.'}${est?` ${est} waarden zijn geschat.`:''}</p>`+
  (none?'<p>Dit product heeft geen calorieën en geen gewicht. Neem de waarden daarom over van het etiket.</p>':
  `<p class="sm">Kies wat er het meest op lijkt. Alleen wat onbekend of geschat is, wordt ingevuld, voor alle dagen waarop je dit at.</p><input id="mq" type="search" placeholder="Zoek een basisproduct" aria-label="Zoek een basisproduct"><ul class="list" id="ml">${micList(x)}</ul>`)+
  `<div class="menu" style="margin-top:14px">${hasKey()&&!none?`<button class="wide" data-a="micAi">Laat ${who()} schatten</button>`:''}<button class="wide" data-a="micEdit">${none?'Waarden van het etiket invullen':'Product bekijken of wijzigen'}</button>${gap.length?`<button class="wide" data-a="micOk">${x.mok?'Weer in de lijst zetten':'Zo laten, niet meer tonen'}</button>`:''}<button class="wide" data-a="close">Sluiten</button></div>`);
},
micIt(e){const x=micOwn(),y=food(e.id),n=fill(x,y.v,y.n,true);if(!n)return toast('Dit product heeft geen waarden die hier ontbreken.');delete x.mok;micSave(x,`${n} waarden ingevuld vanuit ${y.n}`)},
micOk(){const x=micOwn(),on=x.mok;if(on)delete x.mok;else x.mok=1;micSave(x,on?'Staat weer in de lijst':'Blijft zoals het is')},
micEdit(){const x=micOwn();closeSheet(true);editFood(x)},
async micAi(){
  const id=micId,x=micOwn(),was=JSON.stringify(x.v);toast(who()+' schat de waarden…');
  try{const n=await aiFill(x);if(!n)return toast(who()+' kon niets invullen.');
    /* Is het product ondertussen gewijzigd, dan gaat die wijziging voor. */
    if(JSON.stringify(food(id).v)!==was)return toast('Het product is ondertussen gewijzigd. Probeer het opnieuw.');
    delete x.mok;if(micId!==id||!$('#dlg').open){put('foods/'+id,x);return toast(`${x.n} is ingevuld door ${who()}`)}
    delete x.mok;micSave(x,`${n} waarden ingevuld door ${who()}`)}catch(e){toast(e.message)}
}
};
