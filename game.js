// WARLINE — world command. 3D globe + 2D strategy panels. Round 1.
import * as THREE from 'three';
'use strict';
const $=id=>document.getElementById(id);
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const hash=s=>{let h=2166136261;for(let i=0;i<s.length;i++){h^=s.charCodeAt(i);h=Math.imul(h,16777619);}return (h>>>0)/4294967296;};
const flag=c=>{const s=c.iso2;if(!s||s.length!==2||s.includes('-'))return '🏳️';
 try{return String.fromCodePoint(...[...s].map(ch=>127397+ch.charCodeAt(0)));}catch(e){return '🏳️';}};
const km=(a,b)=>{const r=Math.PI/180,dl=(b.ly-a.ly)*r,dn=(b.lx-a.lx)*r;
 const h=Math.sin(dl/2)**2+Math.cos(a.ly*r)*Math.cos(b.ly*r)*Math.sin(dn/2)**2;
 return 6371*2*Math.asin(Math.sqrt(h));};

// ---------- data ----------
const BYISO={};for(const c of COUNTRIES)BYISO[c.iso]=c;
const MONTHS=['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
const PALETTE=['#d97b6c','#c9a227','#8a6fb8','#5f9e5f','#b8763c','#4f7fae','#b85c8a','#7a8a3c','#a0522d','#6ba39e','#c2683c','#7f7fb8','#9e4f4f','#4f9e8a'];
const YOU_COLOR='#2fbfae';

// ---------- state ----------
let S=null;
function newGame(capitalIso){
 const owners={},ctry={},rel={};
 for(const c of COUNTRIES){
  owners[c.iso]={id:c.iso,allies:[],pwMul:1,elim:false};
  ctry[c.iso]={o:c.iso,eco:0,mil:0,fort:0};
 }
 for(const c of COUNTRIES)rel[c.iso]=Math.round((hash(c.iso+'rel')-0.5)*30);
 S={month:0,you:capitalIso,treasury:80+BYISO[capitalIso].pw,stability:70,
    owners,ctry,rel,wars:[],nextEv:9+((hash(capitalIso)*6)|0),won:false,over:false,paused:false,
    lastEffort:0,infamy:0};
 save();
}
function save(){if(!S)return;try{localStorage.setItem('warline-save-v1',JSON.stringify(S));}catch(e){}}
function load(){try{const s=localStorage.getItem('warline-save-v1');if(!s)return null;const d=JSON.parse(s);return d&&d.you?d:null;}catch(e){return null;}}
function wipe(){try{localStorage.removeItem('warline-save-v1');}catch(e){}}

// ---------- derived ----------
const ownerOf=iso=>S.ctry[iso].o;
const countriesOf=o=>COUNTRIES.filter(c=>S.ctry[c.iso].o===o&&!S.owners[o].elim);
function ownerPow(o,defIso){
 if(S.owners[o].elim)return 0;
 let p=0;
 for(const c of COUNTRIES){const st=S.ctry[c.iso];if(st.o!==o)continue;
  let pw=c.pw*(1+0.25*st.mil);
  if(defIso&&c.iso===defIso)pw*=1+0.15*st.fort;
  p+=pw;}
 return p*S.owners[o].pwMul;
}
function countryIncome(c){const st=S.ctry[c.iso];return Math.max(1,Math.round(c.pw*0.12))*(1+0.4*st.eco);}
function myIncome(){
 let inc=0;for(const c of countriesOf(S.you))inc+=countryIncome(c);
 inc*=0.5+S.stability/200;
 inc*=1+0.15*S.owners[S.you].allies.filter(a=>!S.owners[a].elim).length;
 return Math.max(1,Math.round(inc));
}
const atWar=(a,b)=>S.wars.some(w=>(w.a===a&&w.d===b)||(w.a===b&&w.d===a));
const isAlly=(a,b)=>S.owners[a].allies.includes(b);
function alliesPow(o){let p=0;for(const al of S.owners[o].allies)if(!S.owners[o].elim&&!S.owners[al].elim)p+=ownerPow(al)*0.5;return p;}
function ownerColor(o){
 if(o===S.you)return YOU_COLOR;
 if(countriesOf(o).length<2)return null; // neutral cream
 return PALETTE[(hash(o)*PALETTE.length)|0];
}
function ownerName(o){const c=BYISO[o];return c?c.n:o;}

// ---------- three / globe ----------
const renderer=new THREE.WebGLRenderer({canvas:$('c'),antialias:true});
renderer.setPixelRatio(Math.min(devicePixelRatio,2));
renderer.setClearColor(0x08161d);
const scene=new THREE.Scene();
const cam=new THREE.PerspectiveCamera(42,innerWidth/innerHeight,0.1,100);
cam.position.set(0,0,3);
const globe={rot:{x:0.35,y:2.2},zoom:3,dirty:true};
scene.add(new THREE.HemisphereLight(0xffffff,0x334455,1.15));
const dl=new THREE.DirectionalLight(0xfff2dd,0.9);dl.position.set(2,1.4,1.6);scene.add(dl);

const mapCvs=document.createElement('canvas');mapCvs.width=2048;mapCvs.height=1024;
const mapCtx=mapCvs.getContext('2d');
const noiseCvs=document.createElement('canvas');noiseCvs.width=256;noiseCvs.height=256;
{const nctx=noiseCvs.getContext('2d');const im=nctx.createImageData(256,256);
 for(let i=0;i<im.data.length;i+=4){const v=118+Math.random()*20|0;im.data[i]=v;im.data[i+1]=v;im.data[i+2]=v;im.data[i+3]=255;}
 nctx.putImageData(im,0,0);}

function unwrap(ring){
 const out=[[ring[0][0],ring[0][1]]];
 for(let i=1;i<ring.length;i++){let lon=ring[i][0];const prev=out[i-1][0];
  while(lon-prev>180)lon-=360;while(lon-prev<-180)lon+=360;out.push([lon,ring[i][1]]);}
 return out;
}
function pathCountry(ctx,c,offX){
 const px=lon=>(lon+180+offX)/360*2048, py=lat=>(90-lat)/180*1024;
 ctx.beginPath();
 for(const ring0 of c.rings){const ring=unwrap(ring0);
  ctx.moveTo(px(ring[0][0]),py(ring[0][1]));
  for(let i=1;i<ring.length;i++)ctx.lineTo(px(ring[i][0]),py(ring[i][1]));
  ctx.closePath();}
}
function shade(hex,amt){ // amt -1..1
 const n=parseInt(hex.slice(1),16);let r=n>>16,g=(n>>8)&255,b=n&255;
 if(amt>0){r+=(255-r)*amt;g+=(255-g)*amt;b+=(255-b)*amt;}else{r*=1+amt;g*=1+amt;b*=1+amt;}
 return `rgb(${r|0},${g|0},${b|0})`;
}
function drawMap(){
 const ctx=mapCtx;
 const og=ctx.createLinearGradient(0,0,0,1024);
 og.addColorStop(0,'#8fc4d8');og.addColorStop(0.5,'#5f9ebe');og.addColorStop(1,'#8fc4d8');
 ctx.fillStyle=og;ctx.fillRect(0,0,2048,1024);
 // graticule
 ctx.strokeStyle='rgba(255,255,255,0.05)';ctx.lineWidth=1;
 for(let lon=-150;lon<=150;lon+=30){ctx.beginPath();ctx.moveTo((lon+180)/360*2048,0);ctx.lineTo((lon+180)/360*2048,1024);ctx.stroke();}
 for(let lat=-60;lat<=60;lat+=30){ctx.beginPath();ctx.moveTo(0,(90-lat)/180*1024);ctx.lineTo(2048,(90-lat)/180*1024);ctx.stroke();}
 // countries
 for(const c of COUNTRIES){
  const o=S?ownerOf(c.iso):c.iso;
  const col=S?ownerColor(o):null;
  const j=(hash(c.iso)-0.5)*0.14;
  ctx.fillStyle=col?shade(col,j):shade('#e8dcc0',j*0.7);
  for(const off of [-360,0,360]){pathCountry(ctx,c,off);ctx.fill('evenodd');}
 }
 // borders
 ctx.strokeStyle='rgba(110,90,60,0.6)';ctx.lineWidth=1.5;
 for(const c of COUNTRIES)for(const off of [-360,0,360]){pathCountry(ctx,c,off);ctx.stroke();}
 // war glow
 if(S)for(const w of S.wars){const c=BYISO[w.targetIso];if(!c)continue;
  ctx.strokeStyle='rgba(235,70,45,0.95)';ctx.lineWidth=4;
  for(const off of [-360,0,360]){pathCountry(ctx,c,off);ctx.stroke();}}
 // ice caps
 ctx.fillStyle='#f2f2ea';ctx.fillRect(0,0,2048,46);ctx.fillRect(0,978,2048,46);
 // paper grain
 ctx.globalAlpha=0.05;ctx.drawImage(noiseCvs,0,0,2048,1024);ctx.globalAlpha=1;
 if(globe.tex)globe.tex.needsUpdate=true;
}
globe.tex=new THREE.CanvasTexture(mapCvs);
globe.tex.colorSpace=THREE.SRGBColorSpace;
const sphere=new THREE.Mesh(new THREE.SphereGeometry(1,64,48),new THREE.MeshLambertMaterial({map:globe.tex}));
scene.add(sphere);
const rim=new THREE.Mesh(new THREE.SphereGeometry(1.045,32,24),new THREE.MeshBasicMaterial({color:0x9fd4e8,transparent:true,opacity:0.18,side:THREE.BackSide}));
scene.add(rim);
{const n=300,pos=new Float32Array(n*3);
 for(let i=0;i<n;i++){const v=new THREE.Vector3().randomDirection().multiplyScalar(40);pos.set([v.x,v.y,v.z],i*3);}
 const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.BufferAttribute(pos,3));
 scene.add(new THREE.Points(g,new THREE.PointsMaterial({color:0xffffff,size:0.12})));}
// war markers
const warGeo=new THREE.BufferGeometry();
warGeo.setAttribute('position',new THREE.BufferAttribute(new Float32Array(24*3),3));
const warPts=new THREE.Points(warGeo,new THREE.PointsMaterial({color:0xff4a30,size:0.06,sizeAttenuation:true,transparent:true}));
sphere.add(warPts);
function ll2v(lat,lon,r=1){const phi=(90-lat)*Math.PI/180,theta=(lon+180)*Math.PI/180;
 return new THREE.Vector3(-r*Math.sin(phi)*Math.cos(theta),r*Math.cos(phi),r*Math.sin(phi)*Math.sin(theta));}
function updateWarMarkers(){
 const arr=warGeo.attributes.position.array;let i=0;
 if(S)for(const w of S.wars){if(i>=24)break;const c=BYISO[w.targetIso];if(!c)continue;
  const v=ll2v(c.ly,c.lx,1.01);arr[i*3]=v.x;arr[i*3+1]=v.y;arr[i*3+2]=v.z;i++;}
 for(let k=i;k<24;k++){arr[k*3]=0;arr[k*3+1]=-99;arr[k*3+2]=0;}
 warGeo.attributes.position.needsUpdate=true;
}

// ---------- picking ----------
const ray=new THREE.Raycaster();const mouse=new THREE.Vector2();
function pickCountry(cx,cy){
 mouse.set((cx/innerWidth)*2-1,-(cy/innerHeight)*2+1);
 ray.setFromCamera(mouse,cam);
 const hits=ray.intersectObject(sphere);
 if(!hits.length)return null;
 const q=sphere.getWorldQuaternion(new THREE.Quaternion()).invert();
 const p=hits[0].point.clone().applyQuaternion(q).normalize();
 const lat=Math.asin(clamp(p.y,-1,1))*180/Math.PI;
 let lon=Math.atan2(p.z,-p.x)*180/Math.PI-180;
 if(lon<-180)lon+=360;if(lon>180)lon-=360;
 let best=null,bestArea=1e9;
 for(const c of COUNTRIES){
  if(lat<c.miny-0.5||lat>c.maxy+0.5)continue;
  if(lon<c.minx-2&&lon>c.maxx+2&&!c.wrap)continue;
  if(inCountry(c,lon,lat)){const a=(c.maxx-c.minx)*(c.maxy-c.miny);if(a<bestArea){bestArea=a;best=c;}}
 }
 return best;
}
for(const c of COUNTRIES){
 let minx=9,maxx=-9,miny=9,maxy=-9;
 for(const ring of c.rings)for(const [x,y] of ring){if(x<minx)minx=x;if(x>maxx)maxx=x;if(y<miny)miny=y;if(y>maxy)maxy=y;}
 c.minx=minx;c.maxx=maxx;c.miny=miny;c.maxy=maxy;c.wrap=(maxx-minx)>180;
}
function inCountry(c,lon,lat){
 let inside=false;
 for(const ring0 of c.rings){
  const off=360*Math.round((lon-ring0[0][0])/360);
  let hit=false;
  for(let i=0,j=ring0.length-1;i<ring0.length;j=i++){
   const xi=ring0[i][0]+off,yi=ring0[i][1],xj=ring0[j][0]+off,yj=ring0[j][1];
   if(((yi>lat)!==(yj>lat))&&(lon<(xj-xi)*(lat-yi)/(yj-yi)+xi))hit=!hit;
  }
  if(hit)inside=!inside; // evenodd: holes toggle back
 }
 return inside;
}

// ---------- input ----------
let drag=null,lastTouch=0;const ptrs=new Map();let pinchD=0;
addEventListener('pointerdown',e=>{
 if(e.target.closest('#sheet,#topBar,.modal,#stat,#wars,#searchResults,.glbl,#pickTitle,#ticker'))return;
 ptrs.set(e.pointerId,{x:e.clientX,y:e.clientY});
 if(ptrs.size===2){const a=[...ptrs.values()];pinchD=Math.hypot(a[0].x-a[1].x,a[0].y-a[1].y);drag=null;}
 else drag={x:e.clientX,y:e.clientY,moved:0};
});
addEventListener('pointermove',e=>{
 if(ptrs.has(e.pointerId))ptrs.set(e.pointerId,{x:e.clientX,y:e.clientY});
 if(ptrs.size===2){
  const a=[...ptrs.values()];const d=Math.hypot(a[0].x-a[1].x,a[0].y-a[1].y);
  globe.zoom=clamp(globe.zoom-(d-pinchD)*0.006,1.7,4.2);pinchD=d;drag=null;return;
 }
 if(!drag)return;
 const dx=e.clientX-drag.x,dy=e.clientY-drag.y;drag.moved+=Math.abs(dx)+Math.abs(dy);
 globe.rot.y+=dx*0.005;globe.rot.x=clamp(globe.rot.x+dy*0.005,-1.2,1.2);
 drag.x=e.clientX;drag.y=e.clientY;lastTouch=performance.now();
});
addEventListener('pointerup',e=>{
 ptrs.delete(e.pointerId);
 if(drag&&drag.moved<8){
  const c=pickCountry(e.clientX,e.clientY);
  if(c){selectCountry(c.iso);}
 }
 drag=null;
});
addEventListener('pointercancel',e=>{ptrs.delete(e.pointerId);drag=null;});
addEventListener('wheel',e=>{globe.zoom=clamp(globe.zoom+e.deltaY*0.002,1.7,4.2);},{passive:true});

function faceCountry(c){globe.rot.y=-(c.lx+180)*Math.PI/180+Math.PI/2+Math.PI;globe.rot.x=clamp(c.ly*Math.PI/180*0.9,-1,1);}

// ---------- selection / sheet ----------
let sel=null;
function selectCountry(iso){sel=iso;renderSheet();}
$('shClose').onclick=()=>{sel=null;$('sheet').classList.add('hidden');};

function bar(label,v,mx,fmt){return `<div class="bl"><span>${label}</span><div class="tr"><div class="fl" style="width:${clamp(v/mx*100,0,100)}%"></div></div><b>${fmt||v}</b></div>`;}
function renderSheet(){
 if(!sel){$('sheet').classList.add('hidden');return;}
 const c=BYISO[sel];if(!c)return;
 const st=S?S.ctry[sel]:{o:sel,eco:0,mil:0,fort:0};
 $('sheet').classList.remove('hidden');
 $('shFlag').textContent=flag(c);
 $('shName').textContent=c.n;
 const phase=S&&S.you?'game':'pick';
 let sub=c.c+' · '+c.iso;
 if(phase==='game'){
  const o=st.o;
  sub=(o===S.you?'👑 Your nation':ownerName(o)+(isAlly(o,S.you)?' · 🤝 ally':''))+' · rel '+(o===S.you?'—':(S.rel[o]??0));
 }
 $('shSub').textContent=sub;
 let bars='',acts='';
 if(phase==='pick'){
  bars=bar('Power',c.pw,100)+bar('Income',Math.max(1,Math.round(c.pw*0.12)),15,'+'+Math.max(1,Math.round(c.pw*0.12))+'/mo');
  acts=`<button class="gold" id="actRule">👑 Rule this nation<small>احكم هالدولة</small></button>`;
 }else if(st.o===S.you){
  const ecoC=Math.round(45*Math.pow(st.eco+1,1.7)),milC=Math.round(55*Math.pow(st.mil+1,1.7)),fortC=Math.round(35*Math.pow(st.fort+1,1.6));
  bars=bar('Power',Math.round(c.pw*(1+0.25*st.mil)),120)+bar('Income',Math.round(countryIncome(c)),25,'+'+Math.round(countryIncome(c))+'/mo')
      +bar('Economy',st.eco,5)+bar('Military',st.mil,5)+(st.fort?bar('Fort',st.fort,5):'');
  acts=`<button id="actEco" ${S.treasury<ecoC?'disabled':''}>🏭 Economy ${st.eco+1}<small>${ecoC} 🪙 · دخل أكبر</small></button>`
      +`<button id="actMil" ${S.treasury<milC?'disabled':''}>⚔️ Military ${st.mil+1}<small>${milC} 🪙 · قوة أكبر</small></button>`
      +`<button class="ghost" id="actFort" ${S.treasury<fortC?'disabled':''}>🧱 Fortify ${st.fort+1}<small>${fortC} 🪙 · تحصين</small></button>`;
 }else{
  const o=st.o;
  const myP=ownerPow(S.you),theirP=ownerPow(o,sel)+(isAlly(o,S.you)?0:alliesPow(o));
  const war=S.wars.find(w=>(w.a===S.you&&w.d===o)||(w.a===o&&w.d===S.you));
  bars=bar('Their power',Math.round(theirP),Math.max(myP,theirP,1))
      +bar('Your power',Math.round(myP),Math.max(myP,theirP,1))
      +bar('Relation',(S.rel[o]??0)+100,200,(S.rel[o]??0));
  if(war){
   const youAtk=war.a===S.you;
   acts=`<div style="width:100%;font-size:12px;margin-bottom:2px">⚔️ War progress · تقدم الحرب</div>`
    +`<div class="bl" style="width:100%"><div class="tr"><div class="fl" style="width:${clamp((war.prog+100)/2,0,100)}%;background:${youAtk?'#7fd4d4':'#ff8a6a'}"></div></div><b>${Math.round(war.prog)}%</b></div>`;
   if(youAtk){
    const canEff=S.treasury>=40&&S.month-S.lastEffort>=2;
    acts+=`<button id="actEff" ${canEff?'':'disabled'}>🔥 War effort<small>40 🪙 · +8 front</small></button>`
         +`<button class="ghost" id="actWithdraw">🏳️ Withdraw<small>انسحاب · lose 10% 🪙</small></button>`;
   }else{
    acts+=`<button class="warn" id="actTribute">🕊️ Sue for peace<small>هدنة · pay 25% 🪙</small></button>`;
   }
  }else if(isAlly(o,S.you)){
   acts=`<button class="ghost" id="actBreak">💔 Break alliance<small>كسر التحالف</small></button>`;
  }else{
   const atkC=25+Math.round(ownerPow(o)*0.6);
   const winP=clamp(Math.round(50+(myP-theirP)/(myP+theirP+1)*90),4,96);
   const ch=clamp(Math.round(45+(S.rel[o]??0)+(myP-theirP)/5),5,95);
   acts=`<button class="warn" id="actAttack" ${S.treasury<atkC?'disabled':''}>⚔️ Attack<small>${atkC} 🪙 · win ~${winP}% · هجوم</small></button>`
       +`<button id="actAlly" ${S.treasury<30?'disabled':''}>🤝 Alliance<small>30 🪙 · ~${ch}% · تحالف</small></button>`
       +`<button class="ghost" id="actGift" ${S.treasury<25?'disabled':''}>🎁 Gift<small>25 🪙 · +15 rel · هدية</small></button>`;
  }
 }
 $('shBars').innerHTML=bars;
 $('shActions').innerHTML=acts;
 // wire actions
 const on=(id,fn)=>{const el=$(id);if(el)el.onclick=fn;};
 on('actRule',()=>startGame(c.iso));
 on('actEco',()=>{const cost=Math.round(45*Math.pow(st.eco+1,1.7));if(S.treasury<cost)return;S.treasury-=cost;st.eco++;toast(`🏭 ${c.n}: economy ${st.eco}`);afterAction();});
 on('actMil',()=>{const cost=Math.round(55*Math.pow(st.mil+1,1.7));if(S.treasury<cost)return;S.treasury-=cost;st.mil++;toast(`⚔️ ${c.n}: military ${st.mil}`);afterAction();});
 on('actFort',()=>{const cost=Math.round(35*Math.pow(st.fort+1,1.6));if(S.treasury<cost)return;S.treasury-=cost;st.fort++;toast(`🧱 ${c.n} fortified`);afterAction();});
 on('actGift',()=>{if(S.treasury<25)return;S.treasury-=25;S.rel[st.o]=clamp((S.rel[st.o]??0)+15,-100,100);toast(`🎁 Gift sent to ${ownerName(st.o)}`);afterAction();});
 on('actAlly',()=>{if(S.treasury<30)return;S.treasury-=30;const o=st.o;
  const myP=ownerPow(S.you),ch=clamp(45+(S.rel[o]??0)+(myP-ownerPow(o))/5,5,95)/100;
  if(Math.random()<ch){S.owners[S.you].allies.push(o);S.owners[o].allies.push(S.you);S.rel[o]=60;
   news(`🤝 <b>${ownerName(o)}</b> accepted your alliance`);toast('🤝 Alliance signed!');}
  else{S.rel[o]=clamp((S.rel[o]??0)-8,-100,100);news(`❌ <b>${ownerName(o)}</b> refused your alliance`);toast('❌ Alliance refused');}
  afterAction();});
 on('actBreak',()=>{const o=st.o;
  S.owners[S.you].allies=S.owners[S.you].allies.filter(x=>x!==o);
  S.owners[o].allies=S.owners[o].allies.filter(x=>x!==S.you);
  S.rel[o]=clamp((S.rel[o]??0)-25,-100,100);news(`💔 You broke the alliance with <b>${ownerName(o)}</b>`);afterAction();});
 on('actAttack',()=>{const o=st.o;const cost=25+Math.round(ownerPow(o)*0.6);if(S.treasury<cost)return;
  S.treasury-=cost;S.rel[o]=-80;startWar(S.you,o,c.iso);afterAction();});
 on('actEff',()=>{const w=S.wars.find(w=>w.a===S.you);if(!w||S.treasury<40||S.month-S.lastEffort<2)return;
  S.treasury-=40;S.lastEffort=S.month;w.prog+=8;toast('🔥 War effort pushed the front');afterAction();});
 on('actWithdraw',()=>{const w=S.wars.find(w=>w.a===S.you);if(!w)return;
  S.treasury=Math.round(S.treasury*0.9);endWar(w,false);afterAction();});
 on('actTribute',()=>{const w=S.wars.find(w=>w.d===S.you);if(!w)return;
  const pay=Math.round(S.treasury*0.25);S.treasury-=pay;S.rel[w.a]=clamp((S.rel[w.a]??0)+25,-100,100);
  news(`🕊️ You paid <b>${pay} 🪙</b> tribute to <b>${ownerName(w.a)}</b>`);endWar(w,false);afterAction();});
}
function afterAction(){save();globe.dirty=true;renderSheet();renderStat();renderWars();}

// ---------- wars ----------
function startWar(a,d,targetIso){
 if(atWar(a,d))return;
 S.wars.push({a,d,targetIso,prog:0,age:0});
 const an=a===S.you?'You':ownerName(a),dn=d===S.you?'you':ownerName(d);
 news(`⚔️ <b>${an}</b> declared war on <b>${dn}</b> over ${BYISO[targetIso].n}`);
 if(d===S.you)toast(`🚨 ${ownerName(a)} declared war on you!`);
 globe.dirty=true;
}
function endWar(w,attackerWon){
 S.wars=S.wars.filter(x=>x!==w);
 const an=w.a===S.you?'You':ownerName(w.a),dn=w.d===S.you?'you':ownerName(w.d);
 if(attackerWon){
  const c=BYISO[w.targetIso];
  S.ctry[w.targetIso].o=w.a;S.ctry[w.targetIso].fort=0;
  news(`🏳️ <b>${an}</b> conquered <b>${c.n}</b> from ${dn}`);
  if(w.a===S.you){S.infamy++;S.stability=clamp(S.stability-6,0,100);
   for(const o in S.rel)if(o!==S.you&&!S.owners[o].elim)S.rel[o]=clamp(S.rel[o]-(km(BYISO[w.targetIso],BYISO[o])<3500?12:5),-100,100);
   toast(`🏆 ${c.n} is yours!`);}
  if(w.d===S.you){S.stability=clamp(S.stability-10,0,100);toast(`💥 You lost ${c.n}!`);
   if(w.targetIso===S.you)gameOver(false);}
  const left=countriesOf(w.d);
  if(!left.length&&w.d!==w.a){S.owners[w.d].elim=true;
   for(const o in S.owners)S.owners[o].allies=S.owners[o].allies.filter(x=>x!==w.d);
   news(`☠️ <b>${ownerName(w.d)}</b> was wiped off the map`);}
  if(w.a===S.you&&countriesOf(S.you).length>=15&&!S.won){S.won=true;gameOver(true);}
 }else{
  news(`🕊️ War between <b>${an}</b> and <b>${dn}</b> ended with no gains`);
 }
 globe.dirty=true;updateWarMarkers();save();
}
function tickWars(){
 for(const w of [...S.wars]){
  let A=ownerPow(w.a),D=ownerPow(w.d,w.targetIso);
  D+=alliesPow(w.d);
  const delta=clamp(((A-D)/(A+D))*45+(Math.random()-0.5)*14,-12,12);
  w.prog=clamp(w.prog+delta,-100,100);
  w.age=(w.age||0)+1;
  if(w.prog>=100)endWar(w,true);
  else if(w.prog<=-100||w.age>48)endWar(w,false);
 }
}

// ---------- AI ----------
function tickAI(){
 const myP=S.you?ownerPow(S.you):0;
 for(const c of COUNTRIES){
  const o=c.iso,ow=S.owners[o];
  if(ow.elim||o===S.you)continue;
  ow.pwMul=Math.min(2.2,ow.pwMul*1.0025);
  if(S.wars.some(w=>w.a===o||w.d===o))continue;
  // alliances
  if(ow.allies.length<2&&Math.random()<0.008){
   const cand=COUNTRIES.filter(x=>{const oo=x.iso;return oo!==o&&oo!==S.you&&!S.owners[oo].elim&&!isAlly(o,oo)&&!atWar(o,oo)&&S.owners[oo].allies.length<2&&Math.abs(ownerPow(oo)-ownerPow(o))<ownerPow(o)*0.8+30;});
   if(cand.length&&Math.random()<0.5){const p=cand[(Math.random()*cand.length)|0].iso;
    ow.allies.push(p);S.owners[p].allies.push(o);
    news(`🤝 <b>${ownerName(o)}</b> and <b>${ownerName(p)}</b> signed an alliance`);}
  }
  if(ow.allies.length&&Math.random()<0.004){
   const p=ow.allies[0];ow.allies.shift();S.owners[p].allies=S.owners[p].allies.filter(x=>x!==o);
   news(`💔 <b>${ownerName(o)}</b> left its alliance with <b>${ownerName(p)}</b>`);
  }
  // wars
  const myPow=ownerPow(o);
  const wantPlayer=S.you&&S.rel[o]<-25&&myPow>myP*1.15;
  if(Math.random()<(wantPlayer?0.04:0.006)){
   // choose target country in range
   const mine=countriesOf(o);if(!mine.length)continue;
   let best=null,bestScore=1e9;
   for(const home of mine)for(const t of COUNTRIES){
    const to=S.ctry[t.iso].o;
    if(to===o||S.owners[to].elim||isAlly(o,to)||atWar(o,to))continue;
    const d=km(home,t);if(d>3200)continue;
    if(to===S.you&&!(S.rel[o]<-25&&myPow>myP*1.15))continue;
    if(to!==S.you&&Math.random()<0.5)continue; // thin out AI-AI aggression
    const dp=ownerPow(to,t.iso)+alliesPow(to);
    const score=dp+d*0.01;
    if(score<bestScore){bestScore=score;best=t;}
   }
   if(best&&myPow>bestScore*1.15)startWar(o,S.ctry[best.iso].o,best.iso);
  }
 }
}

// ---------- events ----------
const EVENTS=[
 {icon:'🌵',title:'Drought',body:'A drought hits your farms. Send aid to the regions, or save the treasury?',
  a:{t:'Send aid',s:'-60 🪙 · +8 🕊️',f(){spend(60);S.stability=clamp(S.stability+8,0,100);}},
  b:{t:'Save the coins',s:'-10 🕊️ · income dip',f(){S.stability=clamp(S.stability-10,0,100);S.evPen=6;}}},
 {icon:'🛢️',title:'Oil strike',body:'Engineers found oil in one of your provinces. Invest in the field, or sell the rights?',
  a:{t:'Invest',s:'-40 🪙 · +1 economy',f(){if(spend(40)){const c=richestMine();S.ctry[c.iso].eco++;}}},
  b:{t:'Sell rights',s:'+140 🪙',f(){S.treasury+=140;}}},
 {icon:'🔥',title:'Unrest',body:'Protesters march in conquered cities. Send security forces, or address their demands?',
  minOwn:3,
  a:{t:'Security forces',s:'-50 🪙 · +5 🕊️',f(){spend(50);S.stability=clamp(S.stability+5,0,100);}},
  b:{t:'Negotiate',s:'-12 🕊️',f(){S.stability=clamp(S.stability-12,0,100);}}},
 {icon:'🧪',title:'Defecting scientist',body:'A foreign weapons scientist wants asylum. Grant it, or send them back?',
  a:{t:'Grant asylum',s:'-30 🪙 · +1 military',f(){if(spend(30)){const c=richestMine();S.ctry[c.iso].mil++;}}},
  b:{t:'Send back',s:'+10 rel worldwide',f(){for(const o in S.rel)if(o!==S.you)S.rel[o]=clamp(S.rel[o]+10,-100,100);}}},
 {icon:'🌍',title:'Earthquake abroad',body:'A devastating earthquake hits a foreign nation. Send rescue teams?',
  a:{t:'Send rescue',s:'-40 🪙 · +20 rel',f(){if(spend(40)){const o=randAI();if(o){S.rel[o]=clamp(S.rel[o]+20,-100,100);}S.stability=clamp(S.stability+3,0,100);}}},
  b:{t:'Stay home',s:'-5 rel',f(){const o=randAI();if(o)S.rel[o]=clamp(S.rel[o]-5,-100,100);}}},
 {icon:'🏺',title:'Ancient treasure',body:'Builders uncovered ancient ruins full of gold artifacts.',
  a:{t:'National museum',s:'+4 🕊️',f(){S.stability=clamp(S.stability+4,0,100);}},
  b:{t:'Sell quietly',s:'+90 🪙',f(){S.treasury+=90;}}},
];
function spend(n){if(S.treasury<n){toast('Not enough 🪙');return false;}S.treasury-=n;return true;}
function richestMine(){const m=countriesOf(S.you);return m.reduce((a,b)=>countryIncome(b)>countryIncome(a)?b:a,m[0]);}
function randAI(){const alive=COUNTRIES.filter(c=>!S.owners[c.iso].elim&&c.iso!==S.you);return alive.length?alive[(Math.random()*alive.length)|0].iso:null;}
function maybeEvent(){
 if(S.month<S.nextEv)return;
 S.nextEv=S.month+7+((Math.random()*7)|0);
 const pool=EVENTS.filter(e=>!e.minOwn||countriesOf(S.you).length>=e.minOwn);
 const ev=pool[(Math.random()*pool.length)|0];
 $('evIcon').textContent=ev.icon;$('evTitle').textContent=ev.title;$('evBody').textContent=ev.body;
 $('evBtns').innerHTML='';
 for(const k of ['a','b']){const opt=ev[k];const b=document.createElement('button');
  b.innerHTML=`${opt.t}<small>${opt.s}</small>`;
  b.onclick=()=>{opt.f();$('eventModal').classList.add('hidden');evOpen=false;afterAction();};
  $('evBtns').appendChild(b);}
 $('eventModal').classList.remove('hidden');evOpen=true;
}

// ---------- sim ----------
let evOpen=false;
function monthTick(){
 if(!S||!S.you||S.over||S.paused||evOpen)return;
 S.month++;
 // income
 let inc=myIncome();
 if(S.evPen){inc=Math.round(inc*0.7);S.evPen--;}
 S.treasury+=inc;
 // stability drift
 const inWar=S.wars.some(w=>w.a===S.you||w.d===S.you);
 S.stability=clamp(S.stability+(inWar?-2:1),0,100);
 // rebellion
 if(S.stability<40)for(const c of countriesOf(S.you)){
  if(c.iso===S.you)continue;
  if(Math.random()<0.02){S.ctry[c.iso].o=c.iso;
   news(`🔥 <b>${c.n}</b> rebelled and left your rule`);toast(`🔥 Rebellion in ${c.n}!`);globe.dirty=true;}
 }
 tickAI();tickWars();maybeEvent();
 // infamy decay of relations toward 0
 for(const o in S.rel){if(o===S.you)continue;const r=S.rel[o];if(!atWar(o,S.you))S.rel[o]=r>0?r-0.2:r+0.2;}
 if(S.month%2===0)save();
 renderStat();renderWars();if(sel)renderSheet();
}

// ---------- UI ----------
const tq=[];let tBusy=false;
function news(html){tq.push(html);pumpTicker();}
function pumpTicker(){
 if(tBusy||!tq.length)return;tBusy=true;
 const el=$('ticker');$('tickTxt').innerHTML=tq.shift();
 el.classList.remove('hidden');el.style.opacity=1;
 setTimeout(()=>{el.style.opacity=0.25;setTimeout(()=>{tBusy=false;pumpTicker();},400);},4200);
}
let msgT=null;
function toast(t){const el=$('msg');el.textContent=t;el.classList.remove('hidden');
 clearTimeout(msgT);msgT=setTimeout(()=>el.classList.add('hidden'),2600);}
function renderStat(){
 if(!S||!S.you)return;
 const cap=BYISO[S.you];
 $('statName').textContent=flag(cap)+' '+cap.n+(countriesOf(S.you).length>1?' · '+(countriesOf(S.you).length)+' lands':'');
 $('sTreasury').textContent=Math.round(S.treasury);
 $('sIncome').textContent=myIncome();
 $('sPower').textContent=Math.round(ownerPow(S.you));
 $('sStab').textContent=Math.round(S.stability);
 $('sDate').textContent=MONTHS[S.month%12]+' '+(2026+((S.month/12)|0));
}
function renderWars(){
 const wrap=$('wars');
 const mine=S?S.wars.filter(w=>w.a===S.you||w.d===S.you):[];
 if(!mine.length){wrap.classList.add('hidden');wrap.innerHTML='';return;}
 wrap.classList.remove('hidden');
 wrap.innerHTML=mine.map(w=>{
  const youAtk=w.a===S.you,foe=youAtk?w.d:w.a;
  return `<div class="war"><div class="wt"><span class="you">⚔️ ${youAtk?'You →':'🚨 '+ownerName(foe)+' →'}</span><span>${ownerName(foe)}</span></div>
   <div class="wbarWrap"><div class="wbar" style="width:${clamp((w.prog+100)/2,0,100)}%"></div></div>
   <div class="wact">${youAtk?'<span style="font-size:11px;opacity:.8">front '+Math.round(w.prog)+'% · push from the country panel</span>':'<span style="font-size:11px;opacity:.8">defend! open their country for options</span>'}</div></div>`;
 }).join('');
}
function gameOver(win){
 S.over=true;save();
 $('endIcon').textContent=win?'🏆':'💥';
 $('endTitle').textContent=win?'SUPERPOWER':'HOMELAND LOST';
 $('endBody').textContent=win?`You rule ${countriesOf(S.you).length} nations after ${S.month} months. The world salutes you. العالم كله تحت إيدك.`:`Your capital fell after ${S.month} months. Empires rise again. خسرت عاصمتك، جرّب من جديد.`;
 $('btnEndGo').classList.toggle('hidden',!win);
 $('endModal').classList.remove('hidden');
}
$('btnEndGo').onclick=()=>{$('endModal').classList.add('hidden');S.over=false;};
$('btnEndNew').onclick=()=>{wipe();location.reload();};

// menu / help / pause
$('btnMenu').onclick=()=>$('menuModal').classList.remove('hidden');
$('btnCloseMenu').onclick=()=>$('menuModal').classList.add('hidden');
$('btnHelp').onclick=()=>{$('menuModal').classList.add('hidden');$('helpModal').classList.remove('hidden');};
$('btnCloseHelp').onclick=()=>$('helpModal').classList.add('hidden');
$('btnRestart').onclick=()=>{if(confirm('Start a new campaign? Current save is wiped.')){wipe();location.reload();}};
$('btnPause').onclick=()=>{S.paused=!S.paused;$('btnPause').textContent=S.paused?'▶':'⏸';toast(S.paused?'⏸ Paused':'▶ Resumed');};

// search
$('search').addEventListener('input',()=>{
 const q=$('search').value.trim().toLowerCase();const box=$('searchResults');
 if(q.length<2){box.innerHTML='';return;}
 const hits=COUNTRIES.filter(c=>c.n.toLowerCase().includes(q)).slice(0,6);
 box.innerHTML='';
 for(const c of hits){const b=document.createElement('button');b.className='sr';
  b.textContent=flag(c)+' '+c.n;
  b.onclick=()=>{box.innerHTML='';$('search').value='';faceCountry(c);selectCountry(c.iso);};
  box.appendChild(b);}
});

// labels
const labelPool=[];
for(let i=0;i<14;i++){const el=document.createElement('button');el.className='glbl';el.style.display='none';$('globeLabels').appendChild(el);labelPool.push(el);}
function renderLabels(){
 const q=sphere.getWorldQuaternion(new THREE.Quaternion());
 const wp=new THREE.Vector3();const cand=[];
 const seen=new Set();
 const want=[];
 if(sel)want.push(sel);
 if(S&&S.you){want.push(S.you);
  for(const w of S.wars)want.push(w.targetIso);
  for(const c of COUNTRIES)if(S.ctry[c.iso].o===S.you)want.push(c.iso);
 }
 for(const c of COUNTRIES)want.push(c.iso); // fill rest by data order (sorted by gdp)
 for(const iso of want){
  if(cand.length>=40)break;
  if(seen.has(iso))continue;seen.add(iso);
  const c=BYISO[iso];if(!c)continue;
  wp.copy(ll2v(c.ly,c.lx)).applyQuaternion(q);
  if(wp.z<0.05)continue;
  const v=wp.clone().project(cam);
  if(v.z>1||Math.abs(v.x)>0.98||Math.abs(v.y)>0.98)continue;
  cand.push({c,sx:(v.x*0.5+0.5)*innerWidth,sy:(-v.y*0.5+0.5)*innerHeight,dc:v.x*v.x+v.y*v.y});
 }
 cand.sort((a,b)=>a.dc-b.dc);
 const top=[];const used=new Set();
 // priority: selected, wars, mine, then rest
 const pri=x=>x.c.iso===sel?0:(S&&S.wars.some(w=>w.targetIso===x.c.iso))?1:(S&&S.you&&S.ctry[x.c.iso].o===S.you)?2:3;
 cand.sort((a,b)=>pri(a)-pri(b)||a.dc-b.dc);
 const maxL=innerWidth<1000?6:labelPool.length;
 for(const x of cand){if(top.length>=maxL)break;top.push(x);}
 for(let k=0;k<labelPool.length;k++){
  const el=labelPool[k];
  if(k<top.length){
   const x=top[k],c=x.c;
   const atW=S&&S.wars.some(w=>w.targetIso===c.iso);
   const isMine=S&&S.you&&S.ctry[c.iso].o===S.you;
   const col=S?ownerColor(S.ctry[c.iso].o):null;
   el.className='glbl'+(isMine?' mine':'')+(atW?' war':'');
   el.style.display='block';el.style.left=x.sx+'px';el.style.top=x.sy+'px';
   el.style.borderColor=isMine?YOU_COLOR:(atW?'#ff5a3c':(col||'#ffb040'));
   const txt=(atW?'🔥 ':'')+flag(c)+' '+c.n;
   if(el.textContent!==txt)el.textContent=txt;
   el.onclick=()=>{selectCountry(c.iso);};
  }else el.style.display='none';
 }
}

// ---------- render loop ----------
function resize(){renderer.setSize(innerWidth,innerHeight);cam.aspect=innerWidth/innerHeight;cam.updateProjectionMatrix();}
addEventListener('resize',resize);resize();
let last=0;
function loop(t){
 requestAnimationFrame(loop);
 if(globe.dirty){drawMap();globe.dirty=false;}
 if(performance.now()-lastTouch>4000&&!drag&&ptrs.size===0)globe.rot.y+=0.0006;
 sphere.rotation.y=globe.rot.y;
 sphere.rotation.x=globe.rot.x*0.6;
 cam.position.z+=(globe.zoom-cam.position.z)*0.15;
 cam.lookAt(0,0,0);
 warPts.material.size=0.05+0.03*Math.sin(t*0.006);
 renderer.render(scene,cam);
 renderLabels();
}
requestAnimationFrame(loop);
setInterval(monthTick,3500);

// debug/testing handle
window.__WL={get S(){return S},ownerPow,countriesOf,selectCountry,tick:monthTick,newGame,startGame,faceCountry};

// ---------- boot ----------
function startGame(capIso){
 newGame(capIso);
 $('pickTitle').classList.add('hidden');
 $('stat').classList.remove('hidden');$('topBar').classList.remove('hidden');$('ticker').classList.remove('hidden');
 sel=null;$('sheet').classList.add('hidden');
 globe.dirty=true;renderStat();
 news(`👑 You now rule <b>${BYISO[capIso].n}</b>. The world is watching.`);
 toast('👑 Long live your nation!');
 save();
}
function enterWorld(){
 $('loading').style.transition='opacity .5s';$('loading').style.opacity=0;
 setTimeout(()=>$('loading').classList.add('hidden'),520);
 if(S&&S.you){
  $('stat').classList.remove('hidden');$('topBar').classList.remove('hidden');$('ticker').classList.remove('hidden');
  renderStat();renderWars();news(`🌍 Welcome back, ruler of <b>${ownerName(S.you)}</b>`);
 }else{
  $('pickTitle').classList.remove('hidden');
 }
 globe.dirty=true;
}
(function boot(){
 const steps=['Drawing the planet…','Painting nations…','Hiring generals…','Ready.'];
 let i=0;
 const iv=setInterval(()=>{
  $('bar').style.width=Math.min(96,(i+1)*25)+'%';$('tip').textContent=steps[Math.min(i,steps.length-1)];i++;
  if(i>steps.length){clearInterval(iv);
   $('bar').style.width='100%';
   const sv=load();
   if(sv){S=sv;$('btnContinue').classList.remove('hidden');}
   $('startBtns').classList.remove('hidden');$('tip').textContent='';
  }
 },260);
 $('btnNew').onclick=()=>{
  if(S&&S.you&&!S.over){if(!confirm('Wipe the saved campaign and start over?'))return;}
  wipe();S=null;enterWorld();
 };
 $('btnContinue').onclick=()=>enterWorld();
})();
