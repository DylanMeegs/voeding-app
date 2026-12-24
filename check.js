'use strict';
/* ---------- Klopt dit wel? ----------
   Vangt invoer die niet kan, zoals 600 gram visolie in een capsule, en stelt zo mogelijk zelf de verbetering voor. */
const UG={g:1e6,mg:1e3,'µg':1};
/* 1 IE in µg: vitamine D 0,025, vitamine A 0,3 (retinol), vitamine E 670 (natuurlijke vorm). */
const IEUG={d:.025,a:.3,e:670};
/* "600 mg", "2500 IE" of gewoon "0,6": geeft het getal in de eenheid van het veld. */
function numUnit(t,k){
  const m=/^\s*(\d+(?:[.,]\d+)?)\s*(mg|g|gram|µg|μg|ug|mcg|ie|iu)?\s*$/i.exec(String(t??''));if(!m)return num(t);
  const n=num(m[1]),s=SK[k];let u=(m[2]||'').toLowerCase().replace('μ','µ').replace(/^(ug|mcg)$/,'µg').replace('gram','g');if(!u||!UG[s.u])return n;
  const ug=/^i[eu]$/.test(u)?(IEUG[k]?n*IEUG[k]:null):n*UG[u];return ug==null?n:+(ug/UG[s.u]).toPrecision(6);
}
/* Waarden in x.v gelden per 100 g, of per portie als het gewicht onbekend is (ng). */
function foodCheck(x){
  const v=x.v||{},out=[],n=k=>v[k]||0,add=(k,t,fix,hard=true)=>out.push({k,t,fix,hard}),por=x.ng?1:(x.p?.[0]?.[1]||100)/100;
  const om=n('epa')+n('dha')+n('ala');
  if(om>Math.max(n('fat')*1.3+.5,x.ng?20:0)&&(om>5||v.fat!=null))add('epa',om>=50?'De omega 3-waarden zijn in gram. Dit lijkt in milligram ingevuld.':'Er staat meer omega 3 in dan vet.',om>=50?{t:'Omrekenen van mg naar g',f:y=>{for(const k of['epa','dha','ala'])if(y.v[k])y.v[k]=+(y.v[k]/1000).toPrecision(5)}}:null);
  const mac=n('prot')*4+n('carb')*4+n('fat')*9+n('fib')*2+n('alc')*7;
  if(v.kcal>60&&mac>40&&Math.abs(v.kcal/mac-4.184)<.35)add('kcal',`Dit lijkt in kilojoule ingevuld. Uit de macro’s volgt ongeveer ${f(mac,0)} kcal.`,{t:'Omrekenen naar kcal',f:y=>{y.v.kcal=+(y.v.kcal/4.184).toPrecision(4)}});
  else if(!x.ng&&v.kcal>905)add('kcal','Meer dan 900 kcal per 100 gram kan niet, zelfs pure olie haalt dat niet.');
  else if(v.kcal!=null&&mac>30&&mac-v.kcal>Math.max(40,mac*.35))add('kcal',`Uit de macro’s volgt ongeveer ${f(mac,0)} kcal, maar er staat ${f(v.kcal,0)}.`,null,false);
  else if(v.kcal>60&&v.prot!=null&&v.carb!=null&&v.fat!=null&&!v.alc&&v.kcal-mac>Math.max(60,v.kcal*.4))add('kcal',`Er staat ${f(v.kcal,0)} kcal, maar uit de macro’s volgt ongeveer ${f(mac,0)} kcal.`,null,false);
  const sum=n('prot')+n('carb')+n('fat')+n('fib');if(!x.ng&&sum>106)add('carb',`Eiwit, koolhydraten, vet en vezels zijn samen ${f(sum,0)} g per 100 g. Dat kan niet.`);
  if(v.sat!=null&&v.fat!=null&&v.sat>v.fat*1.1+.3)add('sat','Er staat meer verzadigd vet in dan vet.');
  if(v.sug!=null&&v.carb!=null&&v.sug>v.carb*1.1+1.5)add('sug','Er staan meer suikers in dan koolhydraten.');
  if(!x.ng&&v.na>40500)add('na','Meer zout dan 100 gram per 100 gram kan niet.');
  for(const s of STOF){
    const a=v[s.k];if(!a||s.k==='epa'||s.k==='dha'||!UG[s.u])continue;
    if(!x.ng&&a*UG[s.u]>101e6&&!MACRO.includes(s.k)){add(s.k,`${s.n}: ${sh(s.k,a)} per 100 gram kan niet. Kijk of de eenheid klopt.`);continue}
    if(s.g!=='vit'&&s.g!=='min'||!s.ul||s.nw)continue;const one=a*por;
    if(one>s.ul*20)add(s.k,`${s.n}: ${sh(s.k,one)} per portie is veel meer dan de veilige bovengrens van ${sh(s.k,s.ul)} per dag. Kijk of de eenheid klopt.`);
    else if(one>s.ul)add(s.k,`${s.n}: ${sh(s.k,one)} per portie is meer dan de veilige bovengrens van ${sh(s.k,s.ul)} per dag.`,null,false);
  }
  return out;
}
const checkHtml=x=>{const L=foodCheck(x);return L.length?`<div class="note"><b>Klopt dit?</b><ul style="margin:4px 0 0;padding-left:20px">${L.map((c,i)=>`<li>${esc(c.t)}${c.fix?`<br><button data-a="chkFix" data-n="${i}">${esc(c.fix.t)}</button>`:''}</li>`).join('')}</ul></div>`:''};
const checkDraw=()=>{const e=$('#chk');if(e&&V.d)e.innerHTML=checkHtml(V.d)};
/* Vraagt eerst om bevestiging als iets niet kan. */
function checkedSave(x,go){
  const L=foodCheck(x).filter(c=>c.hard);if(!L.length)return go();
  confirmBox('Klopt dit wel?','Toch opslaan',go,L.map(c=>c.t).join(' '));
}
const CHECK={chkFix(e){const c=foodCheck(V.d)[+e.n];if(!c?.fix)return;c.fix.f(V.d);render();toast('Omgerekend')}};
