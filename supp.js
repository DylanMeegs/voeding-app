'use strict';
/* ---------- Supplementen ----------
   Vul in wat er op het potje staat, per dosis en in de eenheid van het etiket. Wat je niet invult, telt als 0. */
const SUPK=['d','c','b1','b2','b3','b5','b6','b11','b12','a','e','k1','cho','ca','mg','zn','fe','k','p','cu','mn','se','i','epa','dha','ala','caf','na'];
const SUPNAME=/vitamin|supplement|creatin|capsule|tablet|calcium|magnesium|magpro|omega|visolie|\bd3\b|\bzink\b|multi/i;
const isSup=x=>!!x.sup||SUPNAME.test(x.n)&&(x.v.kcal||0)*(x.ng?1:(x.p?.[0]?.[1]||100)/100)<30;
/* Van een supplement waarvan al iets is ingevuld, ontbreekt de rest niet: dat zit er gewoon niet in. */
const supKnown=x=>!!x.sup||isSup(x)&&SUPK.some(k=>x.v[k]>1e-9&&k!=='na');
const supUnits=k=>[...(SK[k].u==='g'||k==='na'?['mg','g']:SK[k].u==='mg'?['mg','µg','g']:['µg','mg']),...(IEUG[k]?['IE']:[])];
const supUg=(k,u)=>u==='IE'?IEUG[k]:UG[u],supBase=k=>k==='na'?1e3:UG[SK[k].u];
const supDose=x=>x.ng?100:x.p?.[0]?.[1]||100;
/* Naar de vorm van het invulscherm en terug. */
function supOpen(x,o={}){
  const y=x?copy(x):blank({ng:1,s:'etiket van het supplement'}),w=supDose(y)/100,rows=SUPK.filter(k=>y.v[k]>1e-9).map(k=>{const ug=y.v[k]*w*supBase(k),u=supUnits(k).find(u=>u!=='IE'&&ug/supUg(k,u)>=1)||supUnits(k)[0];return{k,u,q:+(ug/supUg(k,u)).toPrecision(6)}});
  if(!rows.length)rows.push({k:'d',u:'µg',q:null});
  go('sup',{su:{back:V.v==='report'?'report':'foods',x:y,rows,dose:y.p?.[0]?.[0]||'1 capsule',old:y.p?.[0]?.[0],kcal:y.v.kcal?+(y.v.kcal*w).toFixed(1):null,each:!x,isNew:!x||!S.foods[x.id]},sh:{},...o});
}
const supAmount=r=>r.q>0?r.q*supUg(r.k,r.u)/supBase(r.k):0;
function supInfo(r){
  const a=supAmount(r),s=SK[r.k];if(!a)return'';
  const d=s.d?goal(r.k):null,over=s.ul&&!s.nw&&a>s.ul;
  return`${r.u!==s.u&&r.k!=='na'?sh(r.k,a)+(d?', ':''):''}${d?f(a/d*100,0)+'% van de aanbeveling':''}${over?`<br><b>Boven de veilige bovengrens van ${sh(r.k,s.ul)} per dag. Klopt de eenheid?</b>`:''}`;
}
function supView(){
  const s=V.su,used=s.rows.map(r=>r.k);
  return back(s.isNew?'Supplement toevoegen':'Supplement wijzigen')+`<div class="stack">
  <p class="soft">Neem over wat er op het potje staat, per dosis die je neemt.</p>
  ${hasKey()?`<details ${V.busy||V.err||Object.keys(V.sh).length?'open':''}><summary>Invullen met een foto van het etiket</summary><div class="shots" style="margin:10px 0">${shot('table','Etiket')}${shot('front','Voorkant (mag leeg)')}</div>${askBox('sup',V.sh.table||V.sh.front)}</details>`:''}
  ${V.msg?`<p class="note">${esc(V.msg)}</p>`:''}
  <label>Naam<input data-c="supF" data-k="n" value="${esc(s.x.n)}" placeholder="Bijvoorbeeld Vitamine D3"></label>
  <div class="two"><label>Merk<input data-c="supF" data-k="b" value="${esc(s.x.b)}"></label><label>Eén dosis is<input data-c="supDose" value="${esc(s.dose)}" placeholder="2 capsules"></label></div>
  <div class="suprows">${s.rows.map((r,n)=>`<fieldset class="suprow"><legend class="vh">Stof ${n+1}</legend><select data-c="supK" data-n="${n}" aria-label="Stof">${SUPK.filter(k=>k===r.k||!used.includes(k)).map(k=>`<option value="${k}" ${k===r.k?'selected':''}>${k==='na'?'Natrium':k==='ala'?'ALA (plantaardige omega 3)':SK[k].n}</option>`).join('')}</select><input inputmode="decimal" data-c="supQ" data-n="${n}" aria-label="Hoeveelheid" placeholder="0" value="${r.q==null?'':String(r.q).replace('.',',')}"><select data-c="supU" data-n="${n}" aria-label="Eenheid">${supUnits(r.k).map(u=>`<option ${u===r.u?'selected':''}>${u}</option>`).join('')}</select><button data-a="supDel" data-n="${n}" aria-label="Stof weghalen">×</button><small class="soft" id="si${n}">${supInfo(r)}</small></fieldset>`).join('')}</div>
  <button class="wide" data-a="supNew">Stof erbij</button>
  <label>Calorieën per dosis (mag leeg)<input inputmode="decimal" data-c="supKcal" value="${s.kcal==null?'':String(s.kcal).replace('.',',')}"></label>
  ${s.isNew?`<label class="chk"><input type="checkbox" data-c="supEach" ${s.each?'checked':''}>Elke dag vanzelf in mijn dagboek zetten</label>`:''}
  <button class="pri wide" data-a="supSave">Opslaan</button>${s.isNew?'':'<button class="wide warn" data-a="hideFood">Uit mijn producten halen</button>'}
  <p class="soft sm">Bij magnesium, calcium en zink telt het gewicht van de stof zelf (elementair), niet van de hele verbinding. Creatine en andere stoffen die de app niet volgt, hoef je niet in te vullen.</p></div>`;
}
function supFood(){
  const s=V.su,x=copy(s.x),w=supDose(x)/100,dose=s.dose.trim()||'1 dosis';
  x.n=x.n.trim();x.sup=1;x.p=[[dose,x.p?.[0]?.[1]||100],...(x.p||[]).slice(1)];x.e={};delete x.es;delete x._h;
  for(const k of SUPK)delete x.v[k];for(const r of s.rows){const a=supAmount(r);if(a)x.v[r.k]=+(a/w).toPrecision(6)}
  const om=((x.v.epa||0)+(x.v.dha||0)+(x.v.ala||0)),oldFat=x.v.fat||0;if(om>oldFat)x.v.fat=+om.toPrecision(5);
  x.v.kcal=s.kcal!=null?+(s.kcal/w).toPrecision(6):+((x.v.fat||0)*9).toPrecision(5);
  return x;
}
/* Antwoord van de AI over het etiket. */
function supAnswer(o){
  const s=V.su,rows=(o.stoffen||[]).filter(r=>SUPK.includes(r.stof)&&r.hoeveelheid>0).map(r=>{const u=String(r.eenheid).replace('μ','µ').replace(/^(ug|mcg)$/i,'µg').replace(/^iu$/i,'IE');return{k:r.stof,u:supUnits(r.stof).includes(u)?u:UG[u]?supUnits(r.stof)[0]:null,q:r.hoeveelheid,raw:u}}).filter(r=>r.u).map(r=>({k:r.k,u:r.u,q:r.u===r.raw?r.q:+(r.q*UG[r.raw]/UG[r.u]).toPrecision(6)})).filter((r,i,A)=>A.findIndex(z=>z.k===r.k)===i);
  if(!rows.length)throw Error('Ik vond geen vitamines of mineralen op dit etiket. Vul ze hieronder zelf in.');
  s.rows=rows;if(o.naam)s.x.n=o.naam;if(o.merk)s.x.b=o.merk;if(o.dosis)s.dose=o.dosis;V.sh={};V.msg='Controleer de waarden met het etiket voordat je opslaat.';render();
}
const supBack=()=>V.su.back==='report'?go('report',{rd:V.rd}):go('foods',{tab:'foods'});
const SUP={
newSup:()=>supOpen(null,{msg:''}),
supEdit(){const x=V.d;supOpen(S.foods[x.id]||x,{msg:''})},
supNew(){const s=V.su,k=SUPK.find(k=>!s.rows.some(r=>r.k===k));if(!k)return;s.rows.push({k,u:supUnits(k)[0],q:null});render()},
supDel(e){V.su.rows.splice(+e.n,1);render()},
supSave(){
  const s=V.su;if(!s.x.n.trim())return toast('Geef het supplement een naam.');
  const x=supFood();if(!SUPK.some(k=>x.v[k]>0)&&s.isNew&&!x.n)return;
  checkedSave(x,()=>{
    const nw=x.p[0][0],W=s.old&&s.old!==nw&&!s.isNew?scaleItems(x.id,i=>{if(i.u===s.old)i.u=nw}):[];
    putAll([['foods/'+x.id,x],...W]);
    if(s.isNew&&s.each){const m=C().meals.find(m=>!m.off&&/ontbijt/i.test(m.name))||C().meals.find(m=>!m.off);put('meals/'+uid(),{name:x.n,solo:1,items:[{f:x.id,g:x.p[0][1],q:1,u:nw}],rep:{on:true,days:[0,1,2,3,4,5,6],meal:m.id,from:today()}});applyRep(today())}
    useIdx=null;supBack();toast(s.isNew&&s.each?x.n+' staat elke dag in je dagboek':x.n+' is opgeslagen');
  });
}
};
const SUPCH={
supF:t=>V.su.x[t.dataset.k]=t.value,supDose:t=>V.su.dose=t.value,supEach:t=>V.su.each=t.checked,supKcal:t=>V.su.kcal=num(t.value),
supK(t){const r=V.su.rows[+t.dataset.n];r.k=t.value;if(!supUnits(r.k).includes(r.u))r.u=supUnits(r.k)[0];render()},
supU(t){V.su.rows[+t.dataset.n].u=t.value;supShow(+t.dataset.n)},
supQ(t){const r=V.su.rows[+t.dataset.n];r.q=num(t.value);supShow(+t.dataset.n)}
};
const supShow=n=>{const e=$('#si'+n);if(e)e.innerHTML=supInfo(V.su.rows[n])};
