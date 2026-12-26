'use strict';
/* ---------- Foto's maken en bewaren ----------
   De camera zit in de app zelf. De losse camera-app van Android neemt zoveel geheugen dat het toestel onze app soms afsluit;
   daarna begint die opnieuw en is de foto weg ("low memory"). Daarom ook een concept: foto's en tekst waar je mee bezig was. */
const shot=(k,l)=>`<div><button class="shot" data-a="snap" data-k="${k}" data-l="${esc(l)}" aria-label="${esc(l)}: ${V.sh[k]?'opnieuw fotograferen':'foto maken'}">${V.sh[k]?`<img src="${V.sh[k]}" alt="">`:`<span>${svg('cam')}<br>${l}</span>`}</button><label class="file sm" style="width:100%;margin-top:6px;padding:4px;font-size:14px">Uit galerij<input type="file" accept="image/*" data-c="shot" data-k="${k}"></label></div>`;
const shotMax=()=>V.v==='plate'?1300:1700;
function toJpeg(src,w,h,max){
  const r=Math.min(1,max/Math.max(w,h)),c=document.createElement('canvas');c.width=Math.round(w*r);c.height=Math.round(h*r);
  c.getContext('2d').drawImage(src,0,0,c.width,c.height);const u=c.toDataURL('image/jpeg',.85);c.width=c.height=0;return u;
}
/* Via een img in plaats van createImageBitmap: de browser hoeft een grote foto dan niet op vol formaat vast te houden. */
async function shrink(file,max){
  const u=URL.createObjectURL(file),i=new Image();
  try{await new Promise((ok,no)=>{i.onload=ok;i.onerror=()=>no(Error('foto'));i.src=u});return toJpeg(i,i.naturalWidth,i.naturalHeight,max)}finally{i.src='';URL.revokeObjectURL(u)}
}
function setShot(k,u){V.sh[k]=u;saveDraft();render()}
async function snap(k,l){
  const d=$('#desc');if(d)V.desc=d.value;
  sheet(`<h3>${esc(l.replace('-',''))}</h3><video id="cam" class="snapv" muted playsinline></video><p id="smsg" role="status" class="sm">Camera starten…</p><button class="pri wide" id="snapb" data-a="snapIt" data-k="${k}" disabled>Maak foto</button><div class="tools"><button data-a="torch" hidden>Lamp aan of uit</button><button data-a="close">Annuleren</button></div>`);
  let on=true,st=null;stopCam=()=>{on=false;st?.getTracks().forEach(t=>t.stop())};
  try{st=await navigator.mediaDevices.getUserMedia({video:{facingMode:'environment',width:{ideal:1920},height:{ideal:1440}}})}
  catch{
    const m=$('#smsg');if(!on||!m)return;$('#cam').remove();$('#snapb').remove();
    m.innerHTML=`De camera is niet beschikbaar. Geef de app toestemming voor de camera in de instellingen van je browser, of kies hieronder een andere manier.`;
    m.insertAdjacentHTML('afterend',`<label class="file" style="display:grid">Uit galerij<input type="file" accept="image/*" data-c="shot" data-k="${k}"></label><label class="file" style="display:grid">Met de camera-app<input type="file" accept="image/*" capture="environment" data-c="shot" data-k="${k}"></label>`);return;
  }
  if(!on)return st.getTracks().forEach(t=>t.stop());
  const v=$('#cam');v.srcObject=st;await v.play().catch(()=>{});if(!on)return;
  const tr=st.getVideoTracks()[0];if(tr.getCapabilities?.().torch){const b=$('[data-a=torch]');b.hidden=false;let z=false;b.onclick=()=>tr.applyConstraints({advanced:[{torch:z=!z}]}).catch(()=>{})}
  $('#smsg').textContent=V.v==='plate'?'Zorg dat je hele bord in beeld is.':'Houd de tekst scherp en recht in beeld.';$('#snapb').disabled=false;
}
/* ---------- Concept ---------- */
const DRAFT='voeding-concept',DVIEW=['plate','label','food','sup'],DKEYS=['v','from','date','meal','tm','tpl','grp','desc','sh','d','su','after','swap','per','open','rd','rf','msg'];
function saveDraft(){
  if(!DVIEW.includes(V.v)||V.v==='plate'&&!V.desc&&!Object.keys(V.sh).length){try{localStorage.removeItem(DRAFT)}catch{}return}
  const o={at:Date.now()};for(const k of DKEYS)if(V[k]!==undefined)o[k]=V[k];if(V.v==='plate'&&V.pl&&$('#pk'))o.pl=V.pl;
  try{localStorage.setItem(DRAFT,JSON.stringify(o))}catch{try{localStorage.setItem(DRAFT,JSON.stringify({...o,sh:{}}))}catch{}}
}
/* Bij het starten: ga verder waar je was, als dat minder dan een uur geleden is. */
function openDraft(){
  let o;try{o=JSON.parse(localStorage.getItem(DRAFT))}catch{}
  if(!o||!DVIEW.includes(o.v)||!(Date.now()-o.at<36e5)||o.v==='sup'&&!o.su||(o.v==='food'||o.v==='label')&&!o.d||o.tpl&&!S.meals[o.tpl])return false;
  delete o.at;Object.assign(V,o,{sh:o.sh||{},desc:o.desc||''});return true;
}
const FOTO={
snap:e=>snap(e.k,e.l),
snapIt(e){const v=$('#cam');if(!v?.videoWidth)return;let u;try{u=toJpeg(v,v.videoWidth,v.videoHeight,shotMax())}catch{return toast('De foto maken lukte niet. Probeer het nog een keer.')}navigator.vibrate?.(30);closeSheet(true);setShot(e.k,u)}
};
/* ---------- Maaltijd uit een link ----------
   Claude kan een maaltijd klaarzetten als link: #eten= met daarachter ingepakte JSON, in dezelfde vorm als een antwoord op een foto,
   plus datum, tijd en maaltijd. Het deel na # gaat nooit naar een server. Er komt pas iets in het dagboek na een tik op Toevoegen. */
async function openLink(){
  const m=/^#eten=([\w-]+)$/.exec(location.hash);if(!m)return false;
  history.replaceState(history.state,'',location.pathname);
  try{
    const b=Uint8Array.from(atob(m[1].replace(/-/g,'+').replace(/_/g,'/')),c=>c.charCodeAt(0));
    const o=parse('plate',await new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).text());
    const d=/^\d{4}-\d\d-\d\d$/.test(o.datum)&&!isNaN(Date.parse(o.datum))?o.datum:today(),L=C().meals.filter(x=>!x.off),want=norm(o.maaltijd),has=r=>L.find(x=>r.test(norm(x.name)));
    const ml=want&&L.find(x=>norm(x.name).includes(want))||/dessert|toetje/.test(want)&&(has(/des+ert|toetje/)||has(/tussen|snack/)),t=/^\d\d:\d\d$/.test(o.tijd)?o.tijd:null;
    for(const i of o.onderdelen){i.naam=String(i.naam||'Onbekend').slice(0,80);i.gram=num(i.gram)}o.gerecht=String(o.gerecht||'Maaltijd').slice(0,80);o.toelichting=String(o.toelichting||'').slice(0,300);
    if(day(d).items.some(i=>i.rn===o.gerecht)){go('diary',{date:d});toast(o.gerecht+' staat al in je dagboek');return true}
    go('plate',{tpl:null,grp:null,date:d,meal:(ml||{id:guessMeal()}).id,tm:t,sh:{},desc:''});V.pl=o;plateSheet();
    $('#sheet h3').insertAdjacentHTML('afterend',`<p class="soft sm">Klaargezet door Claude voor ${esc(dname(d,{weekday:'long',day:'numeric',month:'long'}).toLowerCase())}${t?' om '+t:''}. Het staat pas in je dagboek als je op Toevoegen tikt.</p>`);
  }catch{toast('Deze link kan ik niet lezen.')}
  return true;
}
addEventListener('hashchange',()=>{if(location.hash.startsWith('#eten='))openLink()});
