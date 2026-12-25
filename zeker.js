'use strict';
/* ---------- Hoe zeker zijn de calorieën? ----------
   Afgewogen eten telt als exact. Een foto, grove schatting of snel ingevuld getal krijgt een marge: [deel eraf, deel erbij].
   Foto's: in een voedingsproef zaten taalmodellen per maaltijd gemiddeld 17 tot 25% naast de echte calorieën, en bij het avondeten vaker
   te laag dan te hoog (arxiv.org/abs/2610.26538). Mensen schatten restaurantmaaltijden ook te laag, zware het meest (PMC3662831, PMC1551968).
   Daarom is de marge naar boven groter. De precieze getallen zijn een eigen keuze.
   Geschatte vitamines (x.e zonder kcal) maken de calorieën niet onzeker. */
function kcalMarge(x){
  if(!x)return null;
  if(x.id==='g_onbekend')return[.25,.3,'aangevuld'];
  if(x.id?.startsWith('g_'))return[.25,.5,'grof geschat'];
  if(x.s==='snel ingevuld')return[.2,.3,'snel ingevuld'];
  if(x.e?.kcal){const m=Math.min(40,Math.max(20,x.mk||25))/100;return[.8*m,1.6*m,/^schatting van/.test(x.s||'')?'foto of beschrijving':'geschat']}
  return null;
}
/* est = kcal uit schattingen; lo en hi = waar het totaal waarschijnlijk tussen ligt. */
function kcalRange(items){
  const L=[];let kc=0,est=0,lo=0,hi=0;
  for(const i of items){const x=food(i.f),k=kcalOf(i),m=kcalMarge(x);if(!x)continue;kc+=k;if(!m||!(k>0)){lo+=k;hi+=k;continue}est+=k;lo+=k*(1-m[0]);hi+=k*(1+m[1]);L.push({i,x,k,lo:k*(1-m[0]),hi:k*(1+m[1]),why:m[2]})}
  return{kc,est,lo,hi,L,h:(hi-lo)/2};
}
/* Voor gemiddelden: het midden van de marge, met minder gewicht naarmate de marge groter is. Het midden, omdat geschatte dagen vaak
   de grote dagen zijn: alleen minder zwaar tellen zou je gemiddelde te laag maken. Het health dashboard gebruikt dezelfde formule. */
const kcalWeigh=r=>({v:(r.lo+r.hi)/2,w:1/(1+(r.h/500)**2)});
const r50=n=>f(Math.round(n/50)*50,0);
/* Regel onder een dagtotaal, alleen als de marge er iets toe doet. */
const zekerLine=(items,d)=>{const r=kcalRange(items);return r.h>=50?`<button class="zk" data-a="zeker" data-id="${d}">Deels geschat: waarschijnlijk ${r50(r.lo)} tot ${r50(r.hi)} kcal</button>`:''};
const ZEKER={
zeker(e){
  const r=kcalRange(day(e.id).items),{w}=kcalWeigh(r);
  sheet(`<h3 tabindex="-1" autofocus style="outline:0">${r50(r.lo)} tot ${r50(r.hi)} kcal</h3><p>Je logde ${f(r.kc,0)} kcal. Daarvan is ${f(r.est,0)} kcal geschat. Foto’s en eigen schattingen vallen bij grote maaltijden vaker te laag uit dan te hoog.</p>
  <ul class="list" style="margin-top:10px">${r.L.sort((a,b)=>b.k-a.k).map(o=>`<li class="row" style="padding:10px 0"><span class="g"><b>${esc(o.x.n)}</b><br><span class="soft sm">${cap(o.why)}</span></span><span class="r"><b class="num">${f(o.k,0)}</b><br><span class="soft sm">${f(o.lo,0)} tot ${f(o.hi,0)}</span></span></li>`).join('')}</ul>
  <p class="soft sm" style="margin-top:12px">Voor je onderhoud en calorieadvies telt deze dag voor ${f(w*100,0)}% mee, met ${r50((r.lo+r.hi)/2)} kcal. Lijkt het totaal je te laag, tik dan in je dagboek op de maaltijd en maak hem groter.</p>`);
}
};
