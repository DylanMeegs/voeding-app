'use strict';
/* ---------- Barcodes op kreukels en bolle zakken ----------
   Gewone lezers verwachten rechte streepjes van gelijke breedte. Deze lezer (alleen EAN-13 en UPC-A) laat elk cijfer los uitrekken of krimpen,
   vergelijkt het met een wazige versie van alle cijfers en telt het bewijs van veel lijnen over de hoogte bij elkaar op.
   Het controlecijfer moet kloppen en de op één na beste code moet duidelijk slechter zijn.
   elastic(grijs,breedte,hoogte) geeft {code,cost,gap} of null. */
const Streep=(()=>{
  const LC=['0001101','0011001','0010011','0111101','0100011','0110001','0101111','0111011','0110111','0001011'];
  const PAR=['000000','001011','001101','001110','010011','011001','011100','010101','010110','011010'];
  const inv=s=>s.replace(/./g,c=>1-c),rev=s=>[...s].reverse().join('');
  const SYM=[...LC,...LC.map(s=>rev(inv(s))),...LC.map(inv)]; /* 0-9 L, 10-19 G, 20-29 R; 1 = donker */
  const Q=3.5,LMIN=18,LMAX=33,NL=LMAX-LMIN+1,CAP=3;
  const erf=x=>{const t=1/(1+.3275911*Math.abs(x)),y=1-(((((1.061405429*t-1.453152027)*t)+1.421413741)*t-.284496736)*t+.254829592)*t*Math.exp(-x*x);return x<0?-y:y};
  /* Wazig sjabloon: waarde in het midden van elk monster, met de buren erbij. */
  const tpl=(bits,pre,post,len,sig)=>{const s=pre+bits+post,o=pre.length,n=bits.length,r=new Float32Array(len);
    for(let i=0;i<len;i++){const x=(i+.5)*n/len+o;let a=0;for(let j=0;j<s.length;j++)if(s[j]==='1'){const l=j===0?-99:j,h=j===s.length-1?199:j+1;a+=(erf((h-x)/sig/1.4142)-erf((l-x)/sig/1.4142))/2}r[i]=a}return r};
  const TS={};
  const temps=sig=>TS[sig]||(TS[sig]={
    d:SYM.map((b,k)=>Array.from({length:NL},(_,i)=>k<20?tpl(b,'01','01',LMIN+i,sig):tpl(b,'10','10',LMIN+i,sig))),
    a:[8,9,10,11,12,13,14].map(l=>tpl('101','000','00',l,sig)),m:[13,14,15,16,17,18,19,20,21,22].map(l=>tpl('01010','11','11',l,sig)),z:[8,9,10,11,12,13,14].map(l=>tpl('101','00','000',l,sig))});
  /* Gebieden met evenwijdige streepjes zoeken. */
  function find(g,w,h){
    const B=16,bw=w/B|0,bh=h/B|0,n=bw*bh,X=new Float32Array(n),Y=new Float32Array(n),Z=new Float32Array(n);
    for(let j=0;j<bh;j++)for(let i=0;i<bw;i++){let a=0,b=0,c=0;
      for(let y=Math.max(1,j*B);y<Math.min(h-1,(j+1)*B);y+=2)for(let x=Math.max(1,i*B);x<Math.min(w-1,(i+1)*B);x++){const p=y*w+x,u=g[p+1]-g[p-1],v=g[p+w]-g[p-w];a+=u*u;b+=v*v;c+=u*v}
      X[j*bw+i]=a;Y[j*bw+i]=b;Z[j*bw+i]=c}
    const E=new Float32Array(n),A=new Float32Array(n),ok=new Uint8Array(n);let mx=0;
    for(let j=0;j<bh;j++)for(let i=0;i<bw;i++){let a=0,b=0,c=0;for(let y=Math.max(0,j-1);y<=Math.min(bh-1,j+1);y++)for(let x=Math.max(0,i-1);x<=Math.min(bw-1,i+1);x++){const q=y*bw+x;a+=X[q];b+=Y[q];c+=Z[q]}
      const q=j*bw+i,co=Math.hypot(a-b,2*c)/(a+b+1);E[q]=a+b;A[q]=Math.atan2(2*c,a-b)/2;ok[q]=co>.7?1:0;if(ok[q]&&E[q]>mx)mx=E[q]}
    const seen=new Uint8Array(n),out=[];
    for(let s=0;s<n;s++){if(!ok[s]||seen[s]||E[s]<mx*.12)continue;
      const st=[s],c=[];seen[s]=1;let sa=0,sb=0,sc=0;
      while(st.length){const q=st.pop(),x=q%bw,y=q/bw|0;c.push(q);sa+=X[q];sb+=Y[q];sc+=Z[q];
        for(const [u,v] of [[x-1,y],[x+1,y],[x,y-1],[x,y+1]]){if(u<0||v<0||u>=bw||v>=bh)continue;const r=v*bw+u;if(seen[r]||!ok[r]||E[r]<mx*.12||Math.abs(Math.sin(A[r]-A[q]))>.3)continue;seen[r]=1;st.push(r)}}
      if(c.length<12)continue;
      const t=Math.atan2(2*sc,sa-sb)/2,ux=Math.cos(t),uy=Math.sin(t),P=[],V=[];let e=0;
      for(const q of c){const x=(q%bw+.5)*B,y=((q/bw|0)+.5)*B;P.push(x*ux+y*uy);V.push(-x*uy+y*ux);e+=E[q]}
      P.sort((a,b)=>a-b);V.sort((a,b)=>a-b);const k=f=>Math.min(P.length-1,P.length*f|0);
      out.push({ux,uy,a:P[k(.01)]-B/2,b:P[k(.99)]+B/2,c:V[k(.06)],d:V[k(.94)],e});
    }
    return out.filter(r=>r.b-r.a>110).sort((a,b)=>b.e-a.e).slice(0,2);
  }
  /* Eén lijn, met Q monsters per streepjesbreedte, plaatselijk op contrast gebracht: 0 = licht, 1 = donker. */
  function line(g,w,h,r,v,m){
    /* Valt een uiteinde buiten beeld, dan zou de lezer de laatste cijfers raden. */
    for(const u of[r.a-2*m,r.b+2*m]){const x=u*r.ux-v*r.uy,y=u*r.uy+v*r.ux;if(x<0||y<0||x>w-1||y>h-1)return null}
    const pad=9*m,a=r.a-pad,n=Math.round((r.b-r.a+2*pad)/m*Q),p=new Float32Array(n);
    for(let i=0;i<n;i++){const u=a+(i+.5)*m/Q;let s=0;
      for(let k=-1;k<2;k++){const x=u*r.ux-(v+k*1.5)*r.uy,y=u*r.uy+(v+k*1.5)*r.ux,cx=Math.min(w-1.01,Math.max(0,x)),cy=Math.min(h-1.01,Math.max(0,y)),x0=cx|0,y0=cy|0,fx=cx-x0,fy=cy-y0,q=y0*w+x0;
        s+=(g[q]*(1-fx)+g[q+1]*fx)*(1-fy)+(g[q+w]*(1-fx)+g[q+w+1]*fx)*fy}
      p[i]=s/3}
    /* Het wit verloopt met het licht mee; hoe donker de inkt daarbij is, geldt voor de hele lijn. Zo lijkt een dun streepje niet dikker dan het is. */
    const W=Math.round(9*Q),hi=new Float32Array(n),o=new Float32Array(n),S=W>>1;
    for(let i=0;i<n;i++){let u=1;for(let j=Math.max(0,i-W);j<=Math.min(n-1,i+W);j++)if(p[j]>u)u=p[j];hi[i]=u}
    for(let i=0;i<n;i++){let u=0,c=0;for(let j=Math.max(0,i-S);j<=Math.min(n-1,i+S);j+=2){u+=hi[j];c++}o[i]=1-p[i]/(u/c)}
    const ink=Float32Array.from(o).sort()[n*.96|0];if(ink<.08)return null;
    for(let i=0;i<n;i++)o[i]=Math.min(1.1,Math.max(-.1,o[i]/ink));
    return o;
  }
  /* Kleinste kosten per cijferplaats en teken, met alle indelingen van de lijn. */
  const INF=1e9;
  function marg(p,T){
    const n=p.length,C=new Float32Array(30*n*NL).fill(INF);
    for(let k=0;k<30;k++)for(let l=0;l<NL;l++){const t=T.d[k][l],L=LMIN+l,f=7/L,pen=.15*((L-24.5)/5)**2;
      for(let x=0;x+L<=n;x++){let s=0;for(let i=0;i<L;i++){const d=p[x+i]-t[i];s+=d*d}C[(k*n+x)*NL+l]=s*f+pen}}
    const seg=(ts,x0,mod,to,from)=>{for(let x=0;x<=n;x++){if(from[x]>=INF)continue;for(const t of ts){const L=t.length;if(x+L>n)continue;let s=0;for(let i=0;i<L;i++){const d=p[x+i]-t[i];s+=d*d}s=s*mod/L+from[x];if(s<to[x+L])to[x+L]=s}}};
    const back=(ts,mod,to,from)=>{for(let x=0;x<=n;x++)for(const t of ts){const L=t.length;if(x+L>n||from[x+L]>=INF)continue;let s=0;for(let i=0;i<L;i++){const d=p[x+i]-t[i];s+=d*d}s=s*mod/L+from[x+L];if(s<to[x])to[x]=s}};
    const nw=()=>new Float32Array(n+1).fill(INF),qz=Math.round(6*Q),ps=new Float32Array(n+1);for(let i=0;i<n;i++)ps[i+1]=ps[i]+Math.max(0,p[i])**2;
    const F=[nw()],Bk=[],s0=nw();for(let x=qz;x<=n;x++)s0[x]=(ps[x]-ps[x-qz])/Q;
    seg(T.a,0,3,F[0],s0);
    const best=(a,b)=>{const r=new Float32Array(n*NL).fill(INF);for(let k=a;k<b;k++)for(let i=0,o=k*n*NL;i<r.length;i++)if(C[o+i]<r[i])r[i]=C[o+i];return r},SL=best(0,20),SR=best(20,30);
    const fw=(from,S)=>{const t=nw();for(let x=0;x<n;x++)if(from[x]<INF)for(let l=0;l<NL;l++){const c=S[x*NL+l];if(c<INF&&from[x]+c<t[x+LMIN+l])t[x+LMIN+l]=from[x]+c}return t};
    const bw=(from,S)=>{const t=nw();for(let x=0;x<n;x++)for(let l=0;l<NL;l++){const c=S[x*NL+l];if(c<INF&&from[x+LMIN+l]+c<t[x])t[x]=from[x+LMIN+l]+c}return t};
    for(let d=0;d<5;d++)F.push(fw(F[d],SL));
    const mid=nw();seg(T.m,0,5,mid,fw(F[5],SL));F.push(mid);for(let d=6;d<11;d++)F.push(fw(F[d],SR));
    const e0=nw();for(let x=0;x+qz<=n;x++)e0[x]=(ps[x+qz]-ps[x])/Q;
    Bk[12]=nw();back(T.z,3,Bk[12],e0);for(let d=11;d>6;d--)Bk[d]=bw(Bk[d+1],SR);
    const b6=bw(Bk[7],SR);Bk[6]=nw();back(T.m,5,Bk[6],b6);for(let d=5;d>0;d--)Bk[d]=bw(Bk[d+1],SL);
    /* Bk[d] = na cijfer d-1; na cijfer 5 komt eerst het midden. */
    const M=new Float32Array(12*20).fill(INF);let all=INF;
    for(let d=0;d<12;d++){const a=d<6?0:20,z=d<6?20:10;for(let k=0;k<z;k++){let m=INF;const o=(a+k)*n*NL;for(let x=0;x<n;x++){const f=F[d][x];if(f>=INF)continue;for(let l=0;l<NL;l++){const c=C[o+x*NL+l];if(c>=INF)continue;const s=f+c+Bk[d+1][x+LMIN+l];if(s<m)m=s}}M[d*20+k]=m;if(m<all)all=m}}
    return all<INF?{M,all}:null;
  }
  /* Beste en op één na beste code die aan het controlecijfer voldoet. */
  function pick(M){
    let L=[];
    for(let f=0;f<10;f++){let st=Array.from({length:10},()=>[]);st[f]=[[0,String(f)]];
      for(let d=0;d<12;d++){const nx=Array.from({length:10},()=>[]),w=d%2?1:3;for(let c=0;c<10;c++)for(const [s,t] of st[c])for(let k=0;k<10;k++)nx[(c+k*w)%10].push([s+M[d*20+k+(d<6&&PAR[f][d]==='1'?10:0)],t+k]);
        st=nx.map(a=>a.sort((x,y)=>x[0]-y[0]).slice(0,2))}
      L.push(...st[0])}
    L.sort((a,b)=>a[0]-b[0]);return{code:L[0][1],s:L[0][0],gap:L[1][0]-L[0][0]};
  }
  function elastic(g,w,h,rows=12){
    let top=null;
    for(const r of find(g,w,h)){
      const m=(r.b-r.a)/95;if(m<1.3)continue;
      for(const dir of [1,-1]){
        const sig=.6,S=new Float32Array(240);let cnt=0,cost=0;const R=[];
        for(let i=0;i<rows;i++){if(i===4&&R.length&&Math.min(...R.map(x=>x.all))>CAP*3)break; /* duidelijk geen barcode, of andersom */
          const p=line(g,w,h,r,r.c+(r.d-r.c)*((i*5%rows)+.5)/rows,m);if(!p)continue;if(dir<0)p.reverse();const q=marg(p,temps(sig));if(q)R.push(q)}
        if(R.length<4)continue;R.sort((a,b)=>a.all-b.all);
        for(const q of R.slice(0,Math.ceil(R.length*.75))){cnt++;cost+=q.all;for(let i=0;i<240;i++)S[i]+=Math.min(CAP,q.M[i]-q.all)}
        const o=pick(S);o.cost=cost/cnt;o.gap/=cnt;o.miss=o.s/cnt;if(!top||o.cost+o.miss<top.cost+top.miss)top={...o,sig,dir,m};
      }
    }
    return top;
  }
  return{elastic,find};
})();
if(typeof module!=='undefined')module.exports=Streep;
if(typeof WorkerGlobalScope!=='undefined')onmessage=e=>{const{d,w,h}=e.data,g=new Uint8Array(w*h);for(let i=0,j=0;i<g.length;i++,j+=4)g[i]=(d[j]*77+d[j+1]*150+d[j+2]*29)>>8;let r=null;try{r=Streep.elastic(g,w,h)}catch{}postMessage(r)};
