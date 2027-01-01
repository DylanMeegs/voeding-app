'use strict';
/* ---------- Camera kiezen ----------
   Een telefoon heeft vaak meer camera's achterop en de browser pakt niet altijd de beste: soms de groothoek of de telelens.
   Android noemt ze "camera2 0, facing back", "camera2 2, facing back" enzovoort; het laagste nummer is de hoofdcamera.
   Met de knop kies je zelf een andere. Die keuze blijft op dit toestel bewaard. */
const CAM={get:()=>localStorage.getItem('voeding-camera')||'',set:v=>v?localStorage.setItem('voeding-camera',v):localStorage.removeItem('voeding-camera')};
const camNr=l=>+(l.match(/camera2? (\d+)/i)?.[1]??99);
async function rearCams(){
  const L=(await navigator.mediaDevices.enumerateDevices().catch(()=>[])).filter(d=>d.kind==='videoinput'&&d.deviceId&&/back|rear|environment|achter/i.test(d.label)&&!/front|voor/i.test(d.label));
  return L.sort((a,b)=>camNr(a.label)-camNr(b.label));
}
async function openCam(size,want){
  const ask=v=>navigator.mediaDevices.getUserMedia({video:{...size,...v}}),stop=s=>s.getTracks().forEach(t=>t.stop()),id=s=>s.getVideoTracks()[0].getSettings?.().deviceId;
  let st=null,pick=want||CAM.get();
  if(pick)try{st=await ask({deviceId:{exact:pick}})}catch{CAM.set('');pick=''}
  st??=await ask({facingMode:'environment'});
  const L=await rearCams();
  if(!pick&&L.length>1&&camNr(L[0].label)<99&&id(st)!==L[0].deviceId){
    /* Eerst stoppen: Android geeft maar één camera tegelijk vrij. */
    stop(st);try{st=await ask({deviceId:{exact:L[0].deviceId}})}catch{st=await ask({facingMode:'environment'})}
  }
  const tr=st.getVideoTracks()[0],c=tr.getCapabilities?.()||{};
  if(c.focusMode?.includes?.('continuous'))await tr.applyConstraints({advanced:[{focusMode:'continuous'}]}).catch(()=>{});
  return{st,tr,caps:c,cams:L,n:L.findIndex(d=>d.deviceId===id(st))};
}
/* Zet de knoppen voor lamp en camera klaar. redo(id) opent het scherm opnieuw met een andere camera. */
function camTools(o,redo){
  const t=$('[data-a=torch]'),w=$('[data-a=camSwap]');
  if(t&&o.caps.torch){let z=false;t.hidden=false;t.onclick=()=>o.tr.applyConstraints({advanced:[{torch:z=!z}]}).catch(()=>{})}
  if(w&&o.cams.length>1){w.hidden=false;w.textContent=`Andere camera (${o.n+1} van ${o.cams.length})`;w.onclick=()=>{w.disabled=true;const id=o.cams[(o.n+1)%o.cams.length].deviceId;CAM.set(id);stopCam?.();redo(id)}}
}
/* ---------- Barcode ---------- */
const FMT=['ean_13','ean_8','upc_a','upc_e'];let det=null;
async function detector(){
  if(det)return det;
  try{if('BarcodeDetector'in window&&(await BarcodeDetector.getSupportedFormats()).includes('ean_13'))return det=new BarcodeDetector({formats:FMT})}catch{}
  if(!window.BarcodeDetectionAPI)await new Promise((ok,no)=>{const s=document.createElement('script');s.src='barcode.js';s.onload=ok;s.onerror=()=>no(Error('De barcodelezer laden lukte niet. Controleer je internet.'));document.head.append(s)});
  const B=window.BarcodeDetectionAPI;B.prepareZXingModule({overrides:{locateFile:p=>p.endsWith('.wasm')?new URL('zxing_reader.wasm',location.href).href:p}});
  return det=new B.BarcodeDetector({formats:FMT});
}
/* Tweede lezer voor kreukels (streep.js), in een eigen draad zodat het beeld soepel blijft. Eén beeld tegelijk. */
function creaseReader(hit){
  let w;try{w=new Worker('streep.js')}catch{return null}
  const cv=document.createElement('canvas'),cx=cv.getContext('2d',{willReadFrequently:true}),seen={};let busy=false;
  w.onmessage=e=>{busy=false;const c=e.data&&trust(e.data,seen);if(c)hit(c)};w.onerror=()=>{busy=true};
  return{look(v){if(busy)return;const r=Math.min(1,1280/Math.max(v.videoWidth,v.videoHeight)),W=cv.width=Math.round(v.videoWidth*r),H=cv.height=Math.round(v.videoHeight*r);cx.drawImage(v,0,0,W,H);const d=cx.getImageData(0,0,W,H).data;busy=true;w.postMessage({d,w:W,h:H},[d.buffer])},stop(){w.terminate();cv.width=cv.height=0}};
}
/* Zeker genoeg: dezelfde code in twee verschillende beelden, allebei met duidelijk bewijs. */
function trust(r,seen){
  if(!checkEan(r.code)||r.cost+r.miss>3.4||r.gap<.12)return'';
  return(seen[r.code]=(seen[r.code]||0)+1)>1?r.code:'';
}
async function scan(want){
  sheet(`<h3>Scan de barcode</h3><video id="cam" muted playsinline></video><p id="smsg" role="status" class="sm">Camera starten…</p><form class="row" data-s="code"><input id="code" class="g" inputmode="numeric" placeholder="Of typ het nummer" aria-label="Barcode"><button>Zoek</button></form><div class="tools"><button data-a="torch" hidden>Lamp aan of uit</button><button data-a="camSwap" hidden>Andere camera</button><button data-a="close">Sluiten</button></div>`);
  let on=true,o=null,cr=null;const stop=()=>{on=false;o?.st.getTracks().forEach(t=>t.stop());cr?.stop();cr=null};stopCam=stop;
  const say=t=>{const e=$('#smsg');if(e&&on)e.textContent=t};
  try{o=await openCam({width:{ideal:1920},height:{ideal:1080}},want)}
  catch{return say('De camera is niet beschikbaar. Geef de app toestemming voor de camera, of typ het nummer.')}
  if(!on)return stop();
  /* Iets inzoomen: dan kun je de telefoon verder weg houden, waar de hoofdcamera wel kan scherpstellen. */
  const z=o.caps.zoom;if(z?.max>z?.min){const t=z.min>=50?z.min*1.5:1.5;if(t<=z.max&&t>=z.min)o.tr.applyConstraints({advanced:[{zoom:t}]}).catch(()=>{})}
  camTools(o,scan);
  const v=$('#cam');v.srcObject=o.st;await v.play().catch(()=>{});
  const done=c=>{if(!on)return;navigator.vibrate?.(60);stop();found(c)};
  if(!on)return;cr=creaseReader(done);
  let D=null;detector().then(d=>D=d,e=>{if(!cr)say(e.message)});
  say('Houd de streepjescode in beeld, op ongeveer 20 cm.');let last='';const t0=Date.now();let hint=false;
  while(on){
    if(v.readyState>1&&v.videoWidth){cr?.look(v);if(D){const r=await D.detect(v).catch(()=>[]),c=r[0]?.rawValue;if(on&&c&&checkEan(c)){if(c===last)return done(c);last=c}}}
    if(!hint&&Date.now()-t0>7000){hint=true;say('Lukt het niet? Trek de verpakking strak, houd de telefoon iets verder weg of zet de lamp aan.')}
    await new Promise(r=>setTimeout(r,120));
  }
}
const checkEan=c=>{if(!/^\d{8}$|^\d{12,13}$/.test(c))return false;if(c.length===8)return true;const d=c.padStart(13,'0').split('').map(Number);return(10-d.slice(0,12).reduce((a,x,i)=>a+x*(i%2?3:1),0)%10)%10===d[12]};
/* Een ingetypt nummer, ook in een zoekveld. */
const asCode=q=>{const c=String(q).replace(/[\s.-]/g,'');return/^\d{8,14}$/.test(c)?c:''};
const codeErr=c=>c.length<8?'Een barcode heeft minstens 8 cijfers.':checkEan(c)?'':/^\d{12,13}$/.test(c)?'Dit nummer klopt niet. Kijk of je alle cijfers goed hebt overgenomen.':'Een barcode heeft 8, 12 of 13 cijfers. Je hebt er '+c.length+' ingevuld.';
const codeRes=c=>{const e=codeErr(c);return e?`<p class="soft" style="margin-top:14px">${e}</p>`:`<button class="pri wide" style="margin-top:12px" data-a="offPick" data-id="${c}">Zoek barcode ${c}</button>`};
