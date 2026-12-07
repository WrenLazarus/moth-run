import * as THREE from 'three';
import {FBXLoader} from 'three/addons/loaders/FBXLoader.js';
const $=id=>document.getElementById(id);
let R;try{R=new THREE.WebGLRenderer({antialias:true,powerPreference:'high-performance'})}catch(e){$('lt').textContent='Your browser could not start WebGL (3D). Try Chrome, Firefox or Edge with hardware acceleration on.';throw e}
R.setSize(innerWidth,innerHeight);R.setPixelRatio(Math.min(devicePixelRatio,1.5));R.toneMapping=THREE.ACESFilmicToneMapping;R.toneMappingExposure=1.25;R.outputColorSpace=THREE.SRGBColorSpace;document.body.prepend(R.domElement);
const FOG=0x0a1018;const S=new THREE.Scene();S.background=new THREE.Color(FOG);S.fog=new THREE.FogExp2(FOG,0.02);
const C=new THREE.PerspectiveCamera(74,innerWidth/innerHeight,.06,260);S.add(C);
let seed=4242;const rnd=()=>(seed=(seed*16807)%2147483647)/2147483647;
const hash=(x,y,z)=>{const s=Math.sin(x*127.1+y*311.7+z*74.7)*43758.5453;return s-Math.floor(s)};
// ---------- canvas texture helper
function cvs(w,h,draw,opt={}){const c=document.createElement('canvas');c.width=w;c.height=h;const g=c.getContext('2d');draw(g,w,h);const t=new THREE.CanvasTexture(c);t.colorSpace=THREE.SRGBColorSpace;t.anisotropy=8;if(opt.rep){t.wrapS=t.wrapT=THREE.RepeatWrapping;t.repeat.set(opt.rep[0],opt.rep[1])}return t}
const q=()=>Math.random();
// ---------- terrain / road math
const H=(x,z)=>3.2*Math.sin(x*.012+1)*Math.cos(z*.009)+1.6*Math.sin(x*.031+z*.027)+.5*Math.sin(x*.09-z*.07);
const RP=[[0,40],[0,0],[0,-60],[20,-130],[60,-190],[70,-260],[40,-330],[-10,-380],[-50,-450],[-55,-530],[-20,-600],[30,-650],[40,-720]];
const rcurve=new THREE.CatmullRomCurve3(RP.map(p=>new THREE.Vector3(p[0],0,p[1])),false,'centripetal');
const RLEN=rcurve.getLength(),NSMP=900,rs=[],rt=[];for(let i=0;i<=NSMP;i++){const u=i/NSMP;rs.push(rcurve.getPointAt(u));rt.push(rcurve.getTangentAt(u))}
const END=rs[NSMP],START=rs[Math.round(NSMP*.04)];
function roadInfo(x,z,hint){let b=0,bd=1e18;const lo=hint==null?0:Math.max(0,hint-40),hi=hint==null?NSMP:Math.min(NSMP,hint+40);for(let i=lo;i<=hi;i++){const p=rs[i],d=(p.x-x)**2+(p.z-z)**2;if(d<bd){bd=d;b=i}}return {i:b,d:Math.sqrt(bd)}}
// ---------- lights
S.add(new THREE.HemisphereLight(0x3d5278,0x10160f,.9));
const moon=new THREE.DirectionalLight(0x7f9fd0,1.1);moon.position.set(-60,90,-40);S.add(moon);
const moonM=new THREE.Mesh(new THREE.SphereGeometry(14,32,24),new THREE.MeshBasicMaterial({color:0xe6eefc,fog:false}));S.add(moonM);
{const n=1100,a=new Float32Array(n*3);for(let i=0;i<n;i++){const u=rnd()*Math.PI*2,v=Math.acos(rnd()*.85+.15),r=240;a[i*3]=r*Math.sin(v)*Math.cos(u);a[i*3+1]=r*Math.cos(v);a[i*3+2]=r*Math.sin(v)*Math.sin(u)}
const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.BufferAttribute(a,3));S.add(new THREE.Points(g,new THREE.PointsMaterial({color:0xd5ddf0,size:1.5,sizeAttenuation:false,fog:false})))}
// ---------- ground
const groundTex=cvs(512,512,(g,w,h)=>{g.fillStyle='#2b3322';g.fillRect(0,0,w,h);for(let i=0;i<5000;i++){const l=q();g.fillStyle=l<.3?'#1f2718':l<.6?'#38412a':l<.8?'#4a3b27':'#2a2f1f';g.globalAlpha=.55;g.beginPath();g.ellipse(q()*w,q()*h,1+q()*5,.6+q()*2,q()*3,0,7);g.fill()}for(let i=0;i<900;i++){g.strokeStyle=q()<.5?'#55633a':'#1a2214';g.globalAlpha=.5;g.lineWidth=1;const x=q()*w,y=q()*h;g.beginPath();g.moveTo(x,y);g.lineTo(x+(q()-.5)*7,y-3-q()*7);g.stroke()}g.globalAlpha=1},{rep:[170,260]});
{const g=new THREE.PlaneGeometry(680,1050,170,262);g.rotateX(-Math.PI/2);g.translate(0,0,-330);const p=g.attributes.position,col=new Float32Array(p.count*3);
 for(let i=0;i<p.count;i++){const x=p.getX(i),z=p.getZ(i),y=H(x,z);p.setY(i,y);const n=hash(x*.3,z*.3,1)*.5+hash(x*.05,z*.05,2)*.5;const c=new THREE.Color().setHSL(.25+n*.05,.22,.5+n*.35);col[i*3]=c.r;col[i*3+1]=c.g;col[i*3+2]=c.b}
 g.setAttribute('color',new THREE.BufferAttribute(col,3));g.computeVertexNormals();const m=new THREE.Mesh(g,new THREE.MeshStandardMaterial({map:groundTex,vertexColors:true,roughness:1}));S.add(m)}
// road ribbon
{const roadTex=cvs(256,512,(g,w,h)=>{g.fillStyle='#5a4c3a';g.fillRect(0,0,w,h);for(let i=0;i<7000;i++){const l=q();g.fillStyle=l<.4?'#4a3e2f':l<.7?'#6b5c47':'#3a3024';g.globalAlpha=.6;g.fillRect(q()*w,q()*h,1+q()*2,1+q()*2)}
 for(const cx of [w*.3,w*.7]){const gr=g.createLinearGradient(cx-26,0,cx+26,0);gr.addColorStop(0,'rgba(20,14,8,0)');gr.addColorStop(.5,'rgba(20,14,8,.55)');gr.addColorStop(1,'rgba(20,14,8,0)');g.fillStyle=gr;g.globalAlpha=1;g.fillRect(cx-26,0,52,h)}
 const gr=g.createLinearGradient(0,0,w,0);gr.addColorStop(0,'rgba(25,32,18,.85)');gr.addColorStop(.12,'rgba(25,32,18,0)');gr.addColorStop(.88,'rgba(25,32,18,0)');gr.addColorStop(1,'rgba(25,32,18,.85)');g.fillStyle=gr;g.fillRect(0,0,w,h);
 for(let i=0;i<14;i++){g.fillStyle='rgba(8,6,4,.45)';g.beginPath();g.ellipse(q()*w,q()*h,10+q()*20,4+q()*8,q()*3,0,7);g.fill()}},{rep:[1,1]});
 roadTex.wrapS=roadTex.wrapT=THREE.RepeatWrapping;
 const pos=[],uv=[],idx=[],W=3.9;for(let i=0;i<=NSMP;i++){const p=rs[i],t=rt[i],nx=t.z,nz=-t.x;for(const s of [-1,1]){const x=p.x+nx*W*s,z=p.z+nz*W*s;pos.push(x,H(x,z)+.045,z);uv.push(s<0?0:1,i*RLEN/NSMP/9)}if(i<NSMP){const a=i*2;idx.push(a,a+1,a+2,a+1,a+3,a+2)}}
 const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));g.setIndex(idx);g.computeVertexNormals();S.add(new THREE.Mesh(g,new THREE.MeshStandardMaterial({map:roadTex,roughness:1})))}
// ---------- shared helpers
const M=(c,r=.9,m=0)=>new THREE.MeshStandardMaterial({color:c,roughness:r,metalness:m});
function box(w,h,d,mat,x=0,y=0,z=0,par){const m=new THREE.Mesh(new THREE.BoxGeometry(w,h,d),mat);m.position.set(x,y,z);if(par)par.add(m);return m}
function cyl(rt,rb,h,mat,x=0,y=0,z=0,par,seg=16){const m=new THREE.Mesh(new THREE.CylinderGeometry(rt,rb,h,seg),mat);m.position.set(x,y,z);if(par)par.add(m);return m}
function jag(g,a){const p=g.attributes.position;for(let i=0;i<p.count;i++){const x=p.getX(i),y=p.getY(i),z=p.getZ(i);p.setXYZ(i,x+(hash(x,y,z)-.5)*a,y+(hash(y,z,x)-.5)*a,z+(hash(z,x,y)-.5)*a)}g.computeVertexNormals();return g}
// ---------- collision grid (circles)
const CELL=8,grid=new Map(),gk=(a,b)=>a+','+b,cof=v=>Math.floor(v/CELL);
function addCol(x,z,r,solid=true){const o={x,z,r,solid};const k=gk(cof(x),cof(z));(grid.get(k)||grid.set(k,[]).get(k)).push(o);return o}
function hit(x,z,r){for(let a=cof(x)-1;a<=cof(x)+1;a++)for(let b=cof(z)-1;b<=cof(z)+1;b++){const l=grid.get(gk(a,b));if(l)for(const o of l)if(o.solid){const d=Math.hypot(o.x-x,o.z-z);if(d<o.r+r)return o}}return null}
const nearAny=(x,z,r)=>{for(let a=cof(x)-1;a<=cof(x)+1;a++)for(let b=cof(z)-1;b<=cof(z)+1;b++){const l=grid.get(gk(a,b));if(l)for(const o of l)if(Math.hypot(o.x-x,o.z-z)<o.r+r)return true}return false};
// ---------- loading assets
const loadMsg=t=>$('lt').textContent=t;
const barkTex=cvs(128,256,(g,w,h)=>{g.fillStyle='#4a3a2c';g.fillRect(0,0,w,h);for(let i=0;i<260;i++){g.strokeStyle=q()<.5?'#2a1f16':'#6a5640';g.globalAlpha=.55;g.lineWidth=1+q()*2;const x=q()*w;g.beginPath();g.moveTo(x,0);g.bezierCurveTo(x+(q()-.5)*14,h*.3,x+(q()-.5)*14,h*.6,x+(q()-.5)*10,h);g.stroke()}g.globalAlpha=1},{rep:[1,1]});barkTex.wrapS=barkTex.wrapT=THREE.RepeatWrapping;
const rockTex=cvs(128,128,(g,w,h)=>{g.fillStyle='#5b5f63';g.fillRect(0,0,w,h);for(let i=0;i<500;i++){g.fillStyle=q()<.5?'#464a4e':'#7a7e82';g.globalAlpha=.4;g.fillRect(q()*w,q()*h,2+q()*8,1+q()*4)}g.globalAlpha=1});
const MATS={bark:new THREE.MeshStandardMaterial({map:barkTex,color:0x9b8c80,roughness:1}),rock:new THREE.MeshStandardMaterial({map:rockTex,roughness:1}),grass:new THREE.MeshStandardMaterial({color:0x3f5f35,roughness:1,side:THREE.DoubleSide})};
const texL=new THREE.TextureLoader();
async function loadTex(u){return new Promise((res,rej)=>texL.load(u,t=>{t.colorSpace=THREE.SRGBColorSpace;t.anisotropy=4;res(t)},undefined,rej))}
const fbx=new FBXLoader();
const loadFbx=u=>new Promise((res,rej)=>fbx.load(u,res,undefined,rej));
const MODELS={};
async function loadAll(){
 const pineL=await loadTex('tex/PineTree_Leaves.png'),bushL=await loadTex('tex/Bush_Leaves.png');
 MATS.pine=new THREE.MeshStandardMaterial({map:pineL,color:0x9fb8a0,alphaTest:.5,side:THREE.DoubleSide,roughness:1});
 MATS.bush=new THREE.MeshStandardMaterial({map:bushL,color:0x8fa98f,alphaTest:.5,side:THREE.DoubleSide,roughness:1});
 const names=['PineTree_1','PineTree_2','PineTree_3','PineTree_5','DeadTree_1','DeadTree_2','DeadTree_3','DeadTree_5','Rock_1','Rock_2','Rock_3','Rock_4','Bush','Bush_Large','Grass_Large'];
 let n=0;
 for(const nm of names){
  const o=await loadFbx('models/'+nm+'.fbx');o.updateMatrixWorld(true);const parts=[];
  o.traverse(m=>{if(!m.isMesh)return;const g=m.geometry.clone();g.applyMatrix4(m.matrixWorld);g.rotateX(-Math.PI/2);g.scale(.01,.01,.01);
   const src=Array.isArray(m.material)?m.material:[m.material];const mats=src.map(s=>{const k=(s.name||'').toLowerCase();return k.includes('leaves')?(k.includes('bush')?MATS.bush:MATS.pine):k.includes('bark')?MATS.bark:k.includes('rock')?MATS.rock:k.includes('grass')?MATS.grass:MATS.bark});
   parts.push({geo:g,mat:Array.isArray(m.material)?mats:mats[0]})});
  MODELS[nm]=parts;loadMsg('LOADING FOREST… '+(++n)+' / '+names.length)}
}
// ---------- forest scatter, chunked instancing
const CH=70,chunks=new Map();
function putInst(name,x,y,z,s,ry,rz=0){const k=Math.floor(x/CH)+','+Math.floor(z/CH);let c=chunks.get(k);if(!c)chunks.set(k,c={});(c[name]||(c[name]=[])).push(new THREE.Matrix4().compose(new THREE.Vector3(x,y,z),new THREE.Quaternion().setFromEuler(new THREE.Euler(0,ry,rz)),new THREE.Vector3(s,s,s)))}
function buildForest(){
 const pines=['PineTree_1','PineTree_2','PineTree_3','PineTree_5'],deads=['DeadTree_1','DeadTree_2','DeadTree_3','DeadTree_5'],rocks=['Rock_1','Rock_2','Rock_3','Rock_4'];
 const trailhead=END;
 const place=(x,z)=>{const ri=roadInfo(x,z);if(ri.d<5.6)return false;if(Math.hypot(x-trailhead.x,z-trailhead.z)<14)return false;return true};
 let placed=0;
 for(let tries=0;tries<30000&&placed<3400;tries++){
  const u=rnd();const base=rs[Math.floor(u*NSMP)];const lat=(rnd()<.5?-1:1)*(5.8+Math.pow(rnd(),1.6)*120);const t=rt[Math.floor(u*NSMP)];
  const x=base.x+t.z*lat+(rnd()-.5)*6,z=base.z-t.x*lat+(rnd()-.5)*6;
  if(!place(x,z)||nearAny(x,z,1.1))continue;
  const r=rnd();
  if(r<.58){const s=.9+rnd()*.8;putInst(pines[Math.floor(rnd()*4)],x,H(x,z)-.08,z,s,rnd()*6.28,(rnd()-.5)*.04);addCol(x,z,.5*s);placed++}
  else if(r<.78){const s=.9+rnd()*.5;putInst(deads[Math.floor(rnd()*4)],x,H(x,z)-.08,z,s,rnd()*6.28,(rnd()-.5)*.06);addCol(x,z,.45*s);placed++}
  else if(r<.88){const s=.7+rnd()*1.5;putInst(rocks[Math.floor(rnd()*4)],x,H(x,z)-.05*s,z,s,rnd()*6.28);addCol(x,z,.9*s);placed++}
  else if(r<.95){const s=.9+rnd()*.8;putInst(rnd()<.5?'Bush':'Bush_Large',x,H(x,z)-.1,z,s,rnd()*6.28);addCol(x,z,.5*s,false);placed++}
  else {const s=1+rnd()*.8;putInst('Grass_Large',x,H(x,z),z,s,rnd()*6.28);placed++}
 }
 // extra grass/bushes hugging the road for lushness
 for(let i=0;i<900;i++){const u=rnd(),b=rs[Math.floor(u*NSMP)],t=rt[Math.floor(u*NSMP)],lat=(rnd()<.5?-1:1)*(4.4+rnd()*3.2);const x=b.x+t.z*lat,z=b.z-t.x*lat;if(nearAny(x,z,.3))continue;putInst(rnd()<.7?'Grass_Large':'Bush',x,H(x,z)-.03,z,.7+rnd()*.8,rnd()*6.28)}
 for(const [k,c] of chunks)for(const nm in c){const list=c[nm];for(const part of MODELS[nm]){const im=new THREE.InstancedMesh(part.geo,part.mat,list.length);list.forEach((m,i)=>im.setMatrixAt(i,m));im.instanceMatrix.needsUpdate=true;im.computeBoundingSphere();im.frustumCulled=true;S.add(im)}}
}
// road posts + signs
function buildRoadside(){
 const post=M(0x6b5a45,1),refl=new THREE.MeshStandardMaterial({color:0xaa2a1a,emissive:0x771208,emissiveIntensity:.7,roughness:.4});
 for(let i=6;i<NSMP;i+=34){const p=rs[i],t=rt[i],s=(i/34|0)%2?1:-1,x=p.x+t.z*4.4*s,z=p.z-t.x*4.4*s;if(hit(x,z,.3))continue;const g=new THREE.Group();box(.12,1.1,.12,post,0,.55,0,g);box(.14,.14,.02,refl,0,1.0,0,g);g.position.set(x,H(x,z),z);g.rotation.y=Math.atan2(t.x,t.z);S.add(g)}
 // warning sign near the start
 const signTex=cvs(256,256,(g,w,h)=>{g.fillStyle='#d6a82a';g.fillRect(0,0,w,h);g.strokeStyle='#111';g.lineWidth=10;g.strokeRect(8,8,w-16,h-16);g.fillStyle='#111';g.font='bold 34px Arial';g.textAlign='center';g.fillText('MARROW RD',w/2,86);g.font='bold 26px Arial';g.fillText('DEAD END',w/2,140);g.fillText('NO SERVICE',w/2,184);g.fillText('12 MI',w/2,226)});
 const i=Math.round(NSMP*.08),p=rs[i],t=rt[i],x=p.x+t.z*4.6,z=p.z-t.x*4.6;const g=new THREE.Group();box(.1,2.3,.1,post,0,1.15,0,g);box(1,1,.05,new THREE.MeshStandardMaterial({map:signTex,roughness:.4,metalness:.3}),0,2.1,.05,g);g.position.set(x,H(x,z),z);g.rotation.y=Math.atan2(t.x,t.z)+Math.PI;S.add(g)
}
// ---------- camp at the trailhead
const camp={fire:null,light:null};
function buildCamp(truck){
 const e=END,t=rt[NSMP],cx=e.x,cz=e.z,y=H(cx,cz);
 // barrier + trail sign
 const wood=M(0x4a3626,1);const g=new THREE.Group();g.position.set(cx,y,cz-6);g.rotation.y=Math.atan2(t.x,t.z);S.add(g);
 for(const s of [-1,1])box(.2,1.4,.2,wood,s*3.4,.7,0,g);
 const bar=box(7,.18,.14,M(0xb8b0a0,.8),0,1.2,0,g);for(let i=0;i<6;i++)box(.5,.19,.15,M(0xb02a20,.7),-3+i*1.2,1.2,0,g);
 const sTex=cvs(512,256,(c,w,h)=>{c.fillStyle='#3a2a1c';c.fillRect(0,0,w,h);for(let i=0;i<160;i++){c.strokeStyle=q()<.5?'#2a1d12':'#4e3a28';c.globalAlpha=.5;c.beginPath();c.moveTo(0,q()*h);c.lineTo(w,q()*h);c.stroke()}c.globalAlpha=1;c.fillStyle='#e8dcc0';c.font='bold 44px Georgia';c.textAlign='center';c.fillText('MARROW TRAIL',w/2,80);c.font='28px Georgia';c.fillText('Survey Party — Check In',w/2,140);c.fillStyle='#b88';c.font='italic 26px Georgia';c.fillText('Eli: "back by dark" (crossed out)',w/2,200)});
 const sg=new THREE.Group();sg.position.set(cx+4.5,y,cz-3);sg.rotation.y=Math.atan2(t.x,t.z)+3.5;S.add(sg);box(.14,2,.14,wood,0,1,0,sg);box(2,1,.1,new THREE.MeshStandardMaterial({map:sTex,roughness:.9}),0,1.9,.05,sg);
 // Eli's truck
 truck.position.set(cx-6,H(cx-6,cz+2),cz+2);truck.rotation.y=Math.atan2(t.x,t.z)+2.6;S.add(truck);addCol(cx-6,cz+2,2.6);
 // tent
 const tg=new THREE.Group();tg.position.set(cx+7,H(cx+7,cz+6),cz+6);tg.rotation.y=.6;S.add(tg);
 const tentM=new THREE.MeshStandardMaterial({color:0x6a7a3a,roughness:.9,side:THREE.DoubleSide});
 const tri=new THREE.Shape();tri.moveTo(-1.3,0);tri.lineTo(1.3,0);tri.lineTo(0,1.5);tri.closePath();
 const tg2=new THREE.ExtrudeGeometry(tri,{depth:3,bevelEnabled:false});tg2.translate(0,0,-1.5);const tm=new THREE.Mesh(tg2,tentM);tg.add(tm);
 box(.9,1.3,.05,M(0x161a10,1),0,.65,1.52,tg);cyl(.03,.03,2.4,M(0x333333,.5),-1.3,.9,1.6,tg,6).rotation.z=.9;
 addCol(cx+7,cz+6,2.2);
 // fire pit
 const fx=cx+3,fz=cz+10,fy=H(fx,fz);for(let i=0;i<9;i++){const a=i/9*6.28;const r=new THREE.Mesh(jag(new THREE.DodecahedronGeometry(.28,0),.1),MATS.rock);r.position.set(fx+Math.cos(a)*.8,fy+.15,fz+Math.sin(a)*.8);S.add(r)}
 const embers=new THREE.Mesh(new THREE.CircleGeometry(.65,16),new THREE.MeshBasicMaterial({color:0xff5a1a}));embers.rotation.x=-Math.PI/2;embers.position.set(fx,fy+.08,fz);S.add(embers);
 for(let i=0;i<3;i++){const l=cyl(.07,.09,1.1,wood,fx+(i-1)*.1,fy+.2,fz,S,6);l.rotation.set(.1,i*1.5,1.45)}
 camp.light=new THREE.PointLight(0xff7a30,18,16,2);camp.light.position.set(fx,fy+.8,fz);S.add(camp.light);camp.fire=embers;addCol(fx,fz,.9);
 // logs to sit
 for(const a of [.6,2.4,4.1]){const lg=cyl(.2,.2,1.6,wood,fx+Math.cos(a)*2.2,fy+.22,fz+Math.sin(a)*2.2,S,10);lg.rotation.z=Math.PI/2;lg.rotation.y=-a+Math.PI/2}
 // lantern + crate
 box(.7,.45,.5,M(0x5a4a33,1),cx+5,H(cx+5,cz+9)+.23,cz+9,S);
 const lant=new THREE.Mesh(new THREE.CylinderGeometry(.1,.1,.28,10),new THREE.MeshStandardMaterial({color:0xffd27a,emissive:0xffb040,emissiveIntensity:1.4}));lant.position.set(cx+5,H(cx+5,cz+9)+.6,cz+9);S.add(lant);const ll=new THREE.PointLight(0xffc070,6,9,2);ll.position.copy(lant.position);S.add(ll);
 return {fx,fz}
}
// ---------- the CAR (exterior + full interior)
const CARX={};
function buildCar(paint,interior=true){
 const car=new THREE.Group();
 const body=new THREE.MeshStandardMaterial({color:paint,roughness:.35,metalness:.55}),dark=M(0x0c0d0f,.8),chrome=M(0xbfc5cc,.25,.9),rubber=M(0x0a0a0a,.95),glass=new THREE.MeshStandardMaterial({color:0x0a141c,roughness:.05,metalness:.2,transparent:true,opacity:.22,side:THREE.DoubleSide,depthWrite:false});
 const lamp=new THREE.MeshStandardMaterial({color:0xfff2d0,emissive:0xfff2d0,emissiveIntensity:1.2}),tail=new THREE.MeshStandardMaterial({color:0x880000,emissive:0xaa0000,emissiveIntensity:.8});
 // lower body (shaped via extruded side profile)
 const prof=new THREE.Shape();prof.moveTo(-2.3,.35);prof.lineTo(2.3,.35);prof.lineTo(2.35,.6);prof.lineTo(2.2,.95);prof.lineTo(1.0,1.0);prof.lineTo(1.0,.45);prof.lineTo(-.95,.45);prof.lineTo(-.95,.98);prof.lineTo(-2.0,.9);prof.lineTo(-2.3,.7);prof.closePath();
 const bg=new THREE.ExtrudeGeometry(prof,{depth:1.8,bevelEnabled:true,bevelSize:.04,bevelThickness:.05,bevelSegments:2});bg.translate(0,0,-.9);bg.rotateY(Math.PI/2);
 car.add(new THREE.Mesh(bg,body));
 for(const s of [-1,1])box(.07,.52,1.95,body,s*.9,.72,-.02,car); // door panels (cabin is hollow)
 // wheels
 const wheels=[];for(const [x,z] of [[-.88,-1.45],[.88,-1.45],[-.88,1.45],[.88,1.45]]){const w=new THREE.Group();const tire=new THREE.Mesh(new THREE.CylinderGeometry(.36,.36,.26,24),rubber);tire.rotation.z=Math.PI/2;w.add(tire);const rim=new THREE.Mesh(new THREE.CylinderGeometry(.22,.22,.28,12),chrome);rim.rotation.z=Math.PI/2;w.add(rim);for(let i=0;i<5;i++){const sp=box(.3,.04,.08,dark,0,0,0,w);sp.rotation.x=i/5*Math.PI;sp.position.x=x<0?-.01:.01}w.position.set(x,.36,z);car.add(w);wheels.push(w)}
 // fenders/arches
 for(const [x,z] of [[-.97,-1.45],[.97,-1.45],[-.97,1.45],[.97,1.45]]){box(.06,.5,.85,dark,x,.55,z,car)}
 // bumpers, grille, lights
 box(1.9,.18,.18,chrome,0,.5,-2.34,car);box(1.9,.18,.18,chrome,0,.5,2.34,car);
 box(.9,.22,.06,dark,0,.78,-2.3,car);for(let i=0;i<4;i++)box(.9,.015,.07,chrome,0,.72+i*.05,-2.31,car);
 for(const s of [-1,1]){box(.34,.16,.08,lamp,s*.66,.8,-2.28,car);box(.3,.14,.06,tail,s*.7,.8,2.28,car)}
 // plates
 box(.4,.14,.02,M(0xdddddd,.6),0,.62,2.36,car);
 // greenhouse: roof + pillars + windows
 const roofM=new THREE.MeshStandardMaterial({color:paint,roughness:.35,metalness:.55});
 box(1.76,.07,1.9,roofM,0,1.55,.85,car);
 const pil=(x,z0,y0,z1,y1)=>{const dz=z1-z0,dy=y1-y0,l=Math.hypot(dz,dy);const m=box(.07,l,.07,roofM,x,(y0+y1)/2,(z0+z1)/2,car);m.rotation.x=Math.atan2(dz,-dy)*-1;return m};
 for(const s of [-1,1]){pil(s*.88,-.85,1.0,-.12,1.55);pil(s*.88,1.8,1.55,2.1,1.02);box(.07,.55,.07,roofM,s*.88,1.28,.75,car)}
 // windshield & rear glass & side glass
 const ws=new THREE.Mesh(new THREE.PlaneGeometry(1.72,1.0),glass);ws.position.set(0,1.28,-.49);ws.rotation.x=-.62;car.add(ws);
 const rg=new THREE.Mesh(new THREE.PlaneGeometry(1.7,.7),glass);rg.position.set(0,1.3,1.96);rg.rotation.x=.82;car.add(rg);
 for(const s of [-1,1])for(const [z,l] of [[-.1,1.1],[1.1,.9]]){const sg=new THREE.Mesh(new THREE.PlaneGeometry(l,.5),glass);sg.position.set(s*.89,1.27,z+.2);sg.rotation.y=Math.PI/2;car.add(sg)}
 // side mirrors, handles
 for(const s of [-1,1]){box(.08,.12,.2,body,s*1.0,1.05,-.45,car);box(.14,.02,.02,chrome,s*.96,.92,.45,car)}
 car.userData.wheels=wheels;
 // ---------- interior
 if(interior){
  const I=new THREE.Group();car.add(I);
  const plastic=M(0x15171a,.65),plastic2=M(0x1f2226,.5),leather=new THREE.MeshStandardMaterial({map:cvs(128,128,(g,w,h)=>{g.fillStyle='#4a3022';g.fillRect(0,0,w,h);for(let i=0;i<900;i++){g.fillStyle=q()<.5?'#3d281c':'#5c3e2c';g.globalAlpha=.35;g.fillRect(q()*w,q()*h,2,2)}g.globalAlpha=1;g.strokeStyle='#2a1a10';g.lineWidth=2;for(let x=16;x<w;x+=32){g.beginPath();g.moveTo(x,0);g.lineTo(x,h);g.stroke()}}),roughness:.55}),
   carpet=new THREE.MeshStandardMaterial({color:0x1b1d20,roughness:1}),liner=new THREE.MeshStandardMaterial({color:0x4a4a47,roughness:1}),panel=M(0x2a2c30,.6);
  box(1.8,.04,2.9,carpet,0,.45,.55,I);                                   // floor
  box(1.76,.03,1.9,liner,0,1.5,.85,I);                                      // headliner
  // dashboard
  box(1.8,.22,.5,plastic,0,.95,-.78,I);const dtop=box(1.8,.06,.62,plastic2,0,1.08,-.68,I);dtop.rotation.x=.12;
  box(1.8,.45,.2,plastic,0,.66,-.92,I);                                        // firewall panel
  for(const s of [-1,1]){const hood=box(.62,.2,.3,plastic2,s*.42*(s<0?1:0)+(s<0?-.0:0),0,0,I);hood.visible=false}
  // instrument cluster hood + gauges
  const clusterX=-.42;box(.64,.04,.32,plastic2,clusterX,1.12,-.62,I);box(.64,.2,.03,plastic2,clusterX,1.02,-.78,I);
  const gTex=cvs(512,256,(g,w,h)=>{g.fillStyle='#050607';g.fillRect(0,0,w,h);const dial=(cx,label,max,tick,maj)=>{g.strokeStyle='#d9e6d0';g.fillStyle='#d9e6d0';g.lineWidth=3;g.beginPath();g.arc(cx,128,92,0,7);g.stroke();for(let i=0;i<=tick;i++){const a=Math.PI*.75+i/tick*Math.PI*1.5;const r1=i%maj==0?72:80;g.lineWidth=i%maj==0?4:2;g.beginPath();g.moveTo(cx+Math.cos(a)*r1,128+Math.sin(a)*r1);g.lineTo(cx+Math.cos(a)*88,128+Math.sin(a)*88);g.stroke();if(i%maj==0){g.font='bold 15px Arial';g.textAlign='center';g.fillText(String(Math.round(i/tick*max)),cx+Math.cos(a)*58,133+Math.sin(a)*58)}}g.font='13px Arial';g.fillText(label,cx,190)};dial(130,'km/h',200,20,2);dial(382,'x1000 rpm',8,16,2);g.fillStyle='#ff8a2a';g.font='13px Arial';g.fillText('⛽ E ····· F',256,232)});
  const gauge=new THREE.Mesh(new THREE.PlaneGeometry(.6,.3),new THREE.MeshStandardMaterial({map:gTex,emissive:0xffffff,emissiveMap:gTex,emissiveIntensity:.55,roughness:.4}));gauge.position.set(clusterX,.98,-.605);gauge.rotation.x=-.5;I.add(gauge);
  const needleM=new THREE.MeshBasicMaterial({color:0xff3a1a});
  const nl=new THREE.Group(),nr=new THREE.Group();for(const [n,x] of [[nl,clusterX-.0],[nr,clusterX+.0]]){const nd=box(.012,.1,.004,needleM,0,.05,0,n);n.position.set(x,.98,-.59);n.rotation.x=-.5;I.add(n)}
  nl.position.x=clusterX-.145;nr.position.x=clusterX+.145;nl.position.y=.985;nr.position.y=.985;
  // steering wheel (rotates)
  const sw=new THREE.Group();sw.position.set(clusterX,.9,-.2);sw.rotation.x=-.9;I.add(sw);
  const rim=new THREE.Mesh(new THREE.TorusGeometry(.18,.022,12,32),M(0x0e0f10,.6));sw.add(rim);
  for(let i=0;i<3;i++){const sp=box(.17,.03,.02,plastic2,0,0,0,sw);sp.position.set(Math.cos(i*2.09+1.57)*.09,Math.sin(i*2.09+1.57)*.09,0);sp.rotation.z=i*2.09+1.57}
  cyl(.05,.05,.04,chrome,0,0,0,sw,20).rotation.x=Math.PI/2;
  const col=cyl(.035,.04,.4,plastic2,clusterX,.78,-.45,I,10);col.rotation.x=-.9;col.rotation.x=Math.PI/2-.9;
  // gloved hands on the wheel
  const skin=M(0x2a2420,.85);for(const a of [2.3,.85]){const h=new THREE.Mesh(new THREE.SphereGeometry(.045,10,8),skin);h.scale.set(1.3,1,1.6);h.position.set(Math.cos(a)*.18,Math.sin(a)*.18,.02);sw.add(h)}
  // center stack: radio, vents
  box(.34,.5,.34,panel,.04,.78,-.6,I);
  const radioTex=cvs(256,64,(g,w,h)=>{g.fillStyle='#07160d';g.fillRect(0,0,w,h);g.fillStyle='#46ff7a';g.font='bold 30px monospace';g.fillText('FM  --.-',10,42);g.fillStyle='#1b6f35';for(let i=0;i<14;i++)g.fillRect(150+i*7,48-(i%5)*6,4,i%5*6+4)});
  const radio=new THREE.Mesh(new THREE.PlaneGeometry(.26,.065),new THREE.MeshStandardMaterial({map:radioTex,emissive:0xffffff,emissiveMap:radioTex,emissiveIntensity:.8}));radio.position.set(.04,.9,-.428);I.add(radio);CARX.radio=radio;
  for(const dx of [-.08,.0,.08]){const k=cyl(.022,.022,.03,chrome,.04+dx,.82,-.425,I,10);k.rotation.x=Math.PI/2}
  for(const s of [-1,1])for(let i=0;i<5;i++)box(.1,.008,.01,dark,s*.55+(s>0?.0:0)+(s<0?-.0:0),1.0-i*.014,-.5,I);
  for(let i=0;i<5;i++)box(.1,.01,.015,dark,.04,.7-i*.012,-.428,I);
  // center console + shifter + cupholders + handbrake
  box(.3,.32,1.0,plastic,.04,.6,.2,I);cyl(.012,.012,.2,chrome,.04,.82,0,I,8);const knob=new THREE.Mesh(new THREE.SphereGeometry(.035,12,10),M(0x111,.4));knob.position.set(.04,.94,0);I.add(knob);
  for(const z of [.5,.7])cyl(.045,.045,.02,M(0x050505,.9),.04,.77,z,I,16);
  const hb=box(.04,.05,.28,plastic2,.12,.78,.1,I);hb.rotation.x=.25;
  // seats
  const seat=(x,z,rear)=>{const g=new THREE.Group();g.position.set(x,0,z);I.add(g);box(rear?1.6:.52,.16,.52,leather,0,.55,0,g);box(rear?1.6:.52,.7,.14,leather,0,.95,.28,g).rotation.x=.18;if(!rear){const hr=box(.26,.22,.12,leather,0,1.4,.37,g);hr.rotation.x=.18;for(const s of [-1,1])box(.05,.14,.05,chrome,s*.08,1.27,.33,g)}else for(const hx of [-.5,.5])box(.22,.2,.1,leather,hx,1.37,.35,g);box(.5,.08,.5,plastic,0,.45,0,g)};
  seat(-.42,.52,false);seat(.5,.52,false);seat(0,1.5,true);
  // door panels
  for(const s of [-1,1]){const x=s*.86;box(.07,.42,1.8,panel,x,.7,.5,I);box(.09,.07,1.1,plastic2,x-s*.01,.98,.55,I);box(.1,.05,.5,leather,x-s*.04,.95,.15,I);const hd=box(.1,.04,.2,chrome,x-s*.03,1.12,.45,I);box(.06,.5,.2,plastic,x,.7,-.35,I);for(let i=0;i<3;i++){const b=box(.05,.03,.05,dark,x-s*.04,.93,-.2+i*.07,I)}const sp=cyl(.07,.07,.02,M(0x050505,.9),x-s*.02,.55,-.1,I,14);sp.rotation.z=Math.PI/2}
  // rear parcel + trunk wall
  box(1.76,.05,.5,plastic,0,1.1,1.75,I);
  // sun visors
  for(const s of [-.42,.5]){const v=box(.38,.03,.2,liner,s,1.46,-.3,I);v.rotation.x=.1}
  // rearview mirror with live reflection
  const mir=new THREE.Group();mir.position.set(0,1.35,-.3);I.add(mir);box(.04,.1,.04,plastic2,0,.09,.0,mir).rotation.x=.3;box(.3,.09,.03,plastic2,0,0,.0,mir);
  const mirror=new THREE.Mesh(new THREE.PlaneGeometry(.27,.065),new THREE.MeshBasicMaterial({color:0x223033,side:THREE.DoubleSide}));mirror.position.set(0,0,.017);mir.add(mirror);CARX.mirror=mirror;
  // charm hanging from the mirror (sways)
  const charm=new THREE.Group();charm.position.set(.1,-.03,0);mir.add(charm);cyl(.003,.003,.12,M(0xccccbb,.5),0,-.06,0,charm,4);const tag=new THREE.Mesh(new THREE.SphereGeometry(.028,10,8),M(0x2f6f9f,.4,.3));tag.position.y=-.14;charm.add(tag);CARX.charm=charm;
  // clutter: map, thermos, polaroid
  const map=box(.3,.01,.22,M(0xd8cfb0,.9),.5,.64,.45,I);map.rotation.y=.4;const th=cyl(.04,.04,.2,M(0x3a5a6a,.4,.4),.5,.74,.68,I,12);
  const pol=box(.1,.003,.12,M(0xeeeeee,.8),-.1,1.082,-.7,I);pol.rotation.x=.12;pol.rotation.y=.4;
  // dome light
  const dome={intensity:0};
  const dash=new THREE.PointLight(0x66ff99,.4,1.4,2);dash.position.set(-.42,1.0,-.5);I.add(dash);
  car.userData.parts={sw,nl,nr,charm,knob,dome};
 }
 // headlights
 const hlL=[];if(interior)for(const s of [-1,1]){const sp=new THREE.SpotLight(0xfff0d0,700,70,.55,.5,1.4);sp.position.set(s*.66,.8,-2.2);const tg=new THREE.Object3D();tg.position.set(s*.66,.2,-30);car.add(sp,tg);sp.target=tg;hlL.push(sp)}
  car.userData.hl=hlL;
 return car;
}
// ---------- the Stalker
function buildStalker(withLight=false){const ent=new THREE.Group();const skin=M(0x0b0b0d,.8),bone=M(0x9a9889,.7);
 const torso=new THREE.Mesh(jag(new THREE.CylinderGeometry(.28,.4,2.1,10,4),.06),skin);torso.position.y=2.2;ent.add(torso);
 for(const s of [-1,1]){const leg=new THREE.Mesh(jag(new THREE.CylinderGeometry(.09,.12,2.3,8,3),.04),skin);leg.position.set(s*.2,1.05,0);ent.add(leg);
  const arm=new THREE.Mesh(jag(new THREE.CylinderGeometry(.05,.08,2.9,8,3),.05),skin);arm.position.set(s*.52,1.9,.1);arm.rotation.z=s*.12;ent.add(arm);
  const hand=new THREE.Mesh(new THREE.ConeGeometry(.12,.7,5),bone);hand.position.set(s*.62,.4,.1);hand.rotation.x=Math.PI;ent.add(hand)}
 const head=new THREE.Mesh(jag(new THREE.IcosahedronGeometry(.34,2),.04),bone);head.scale.set(.85,1.25,1);head.position.y=3.55;ent.add(head);
 const eyeM=new THREE.MeshBasicMaterial({color:0xff2a1a});for(const s of [-1,1]){const e=new THREE.Mesh(new THREE.SphereGeometry(.05,10,8),eyeM);e.position.set(s*.12,3.62,.28);ent.add(e);
  for(let k=0;k<3;k++){const an=new THREE.Mesh(jag(new THREE.CylinderGeometry(.015,.04,.9-k*.2,5,2),.02),bone);an.position.set(s*(.2+k*.13),3.95+k*.18,0);an.rotation.z=-s*(.5+k*.3);ent.add(an)}}
 const el=withLight?new THREE.PointLight(0xff3320,0,6,2):{intensity:0};if(withLight){el.position.set(0,3.6,.4);ent.add(el)}ent.userData.el=el;ent.visible=false;S.add(ent);return ent}
// ---------- items
const glowTex=cvs(64,64,(g)=>{const r=g.createRadialGradient(32,32,0,32,32,32);r.addColorStop(0,'rgba(255,255,255,1)');r.addColorStop(.25,'rgba(255,255,255,.35)');r.addColorStop(1,'rgba(255,255,255,0)');g.fillStyle=r;g.fillRect(0,0,64,64)});
const NOTES=[
"Eli, day 1. Marrow road is longer than the map says. I counted the mile markers twice. There are more of them than there should be.",
"Day 2. The birds went quiet at dusk, all at once, like someone shut a door. Left the car lights on overnight. Felt better.",
"Day 3. I saw it at the edge of the headlights. Too tall to be a man. When I looked again it was closer, and I never saw it move.",
"Day 4. It only moves when I'm not looking at it. Keep the light on it. Never turn your back. Never count on the batteries.",
"Day 5. The radio only plays one thing now, a woman humming. It gets louder when the flashlight dims. I think it can hear the dark in the batteries.",
"Day 6. The car is the only safe place. Engine on, lights on, doors shut. Whoever reads this: get what you came for and DRIVE. Don't stop. It's faster than you think. I'm sorry I made you worry, Mara."];
const pages=[],bats=[];
const pageMat=new THREE.MeshStandardMaterial({color:0xe8e2cc,emissive:0xcfc7a5,emissiveIntensity:.9,roughness:.9,side:THREE.DoubleSide});
function spawnItems(){
 const wood=M(0x3a2a1c,1);
 const put=(list,kind,n,minD,maxD,spacing)=>{let tries=0;while(list.length<n&&tries++<5000){const a=rnd()*6.28,d=minD+rnd()*(maxD-minD),x=END.x+Math.cos(a)*d,z=END.z+Math.sin(a)*d;
  if(roadInfo(x,z).d<7||nearAny(x,z,1.3))continue;if(list.some(o=>Math.hypot(o.x-x,o.z-z)<spacing))continue;
  const g=new THREE.Group(),y=H(x,z);
  if(kind=='p'){box(.1,1.5,.1,wood,0,.75,0,g);const pg=new THREE.Mesh(new THREE.PlaneGeometry(.5,.7),pageMat);pg.position.set(0,1.35,.07);pg.rotation.z=(rnd()-.5)*.25;g.add(pg)}
  else{const b=cyl(.07,.07,.28,new THREE.MeshStandardMaterial({color:0xcda33a,emissive:0x8a6a14,emissiveIntensity:.8,roughness:.5,metalness:.4}),0,.2,0,g,12);cyl(.04,.04,.06,M(0x888888,.4),0,.37,0,g,12)}
  g.position.set(x,y,z);g.rotation.y=rnd()*6.28;S.add(g);
  const sp=new THREE.Sprite(new THREE.SpriteMaterial({map:glowTex,color:kind=='p'?0xfff3c4:0xffc860,transparent:true,depthWrite:false,fog:false,blending:THREE.AdditiveBlending}));sp.scale.set(kind=='p'?1.6:1,kind=='p'?1.6:1,1);sp.position.set(x,y+(kind=='p'?1.35:.4),z);S.add(sp);
  addCol(x,z,.3,false);list.push({x,z,y,g,sp,got:false,kind})}};
 put(pages,'p',6,20,90,26);put(bats,'b',7,14,100,18)
}
// ---------- audio (procedural)
let AC=null,windG,engOsc,engG,engOsc2,humG,radioG,radioF,NB;
function initAudio(){if(AC)return;try{AC=new (window.AudioContext||window.webkitAudioContext)();
 NB=AC.createBuffer(1,AC.sampleRate*2,AC.sampleRate);const d=NB.getChannelData(0);for(let i=0;i<d.length;i++)d[i]=Math.random()*2-1;
 const wind=AC.createBufferSource();wind.buffer=NB;wind.loop=true;const f=AC.createBiquadFilter();f.type='bandpass';f.frequency.value=380;f.Q.value=.6;windG=AC.createGain();windG.gain.value=.12;wind.connect(f).connect(windG).connect(AC.destination);wind.start();
 const lfo=AC.createOscillator(),lg=AC.createGain();lfo.frequency.value=.15;lg.gain.value=.07;lfo.connect(lg).connect(windG.gain);lfo.start();
 const dr=AC.createGain();dr.gain.value=.05;dr.connect(AC.destination);for(const fr of [48,51.5,72]){const o=AC.createOscillator();o.frequency.value=fr;o.connect(dr);o.start()}
 engG=AC.createGain();engG.gain.value=0;engG.connect(AC.destination);engOsc=AC.createOscillator();engOsc.type='sawtooth';engOsc.frequency.value=40;const ef=AC.createBiquadFilter();ef.type='lowpass';ef.frequency.value=260;engOsc.connect(ef).connect(engG);engOsc.start();engOsc2=AC.createOscillator();engOsc2.type='square';engOsc2.frequency.value=20;const eg2=AC.createGain();eg2.gain.value=.4;engOsc2.connect(eg2).connect(ef);engOsc2.start();
 radioG=AC.createGain();radioG.gain.value=0;const rb=AC.createBufferSource();rb.buffer=NB;rb.loop=true;radioF=AC.createBiquadFilter();radioF.type='bandpass';radioF.frequency.value=1800;radioF.Q.value=.9;rb.connect(radioF).connect(radioG).connect(AC.destination);rb.start();
 humG=AC.createGain();humG.gain.value=0;humG.connect(AC.destination);const ho=AC.createOscillator();ho.type='triangle';ho.frequency.value=330;const hl=AC.createOscillator(),hg=AC.createGain();hl.frequency.value=.4;hg.gain.value=6;hl.connect(hg).connect(ho.frequency);hl.start();ho.connect(humG);ho.start();
 }catch(e){AC=null}}
function noise(dur,freq,vol,type='lowpass',slide){if(!AC)return;const s=AC.createBufferSource();s.buffer=NB;const f=AC.createBiquadFilter();f.type=type;f.frequency.value=freq;if(slide)f.frequency.exponentialRampToValueAtTime(slide,AC.currentTime+dur);const g=AC.createGain();g.gain.setValueAtTime(vol,AC.currentTime);g.gain.exponentialRampToValueAtTime(.0001,AC.currentTime+dur);s.connect(f).connect(g).connect(AC.destination);s.start();s.stop(AC.currentTime+dur)}
function tone(freq,dur,vol,type='sine',slide){if(!AC)return;const o=AC.createOscillator();o.type=type;o.frequency.value=freq;if(slide)o.frequency.exponentialRampToValueAtTime(slide,AC.currentTime+dur);const g=AC.createGain();g.gain.setValueAtTime(vol,AC.currentTime);g.gain.exponentialRampToValueAtTime(.0001,AC.currentTime+dur);o.connect(g).connect(AC.destination);o.start();o.stop(AC.currentTime+dur)}
const sfx={step:()=>noise(.12,500+Math.random()*250,.18),beat:()=>{tone(62,.18,.5,'sine',38);setTimeout(()=>tone(55,.16,.35,'sine',34),150)},sting:()=>{noise(.9,3000,.25,'bandpass',200);tone(220,.9,.15,'sawtooth',70)},pick:()=>{tone(520,.5,.15,'triangle',880);tone(390,.7,.1,'sine')},scream:()=>{noise(1.4,5000,.6,'bandpass',300);tone(900,1.2,.3,'sawtooth',60)},
 door:()=>{noise(.18,300,.5);tone(90,.2,.4,'square',50);setTimeout(()=>{noise(.12,900,.3)},120)},horn:()=>{tone(420,.5,.2,'square');tone(530,.5,.15,'square')},thump:()=>{noise(.4,200,.7);tone(70,.4,.6,'sine',30)},click:()=>{tone(1800,.04,.2,'square')}};
// ---------- state & input
const P={x:0,z:0,y:0,yaw:0,pitch:0,stam:1,bat:1,light:true,bob:0,got:0};
const car={x:0,z:0,yaw:0,v:0,steer:0,lights:true,hp:2,tilt:0,roll:0,y:0,idx:0,wy:0,engine:false,stuck:0};
let mode='title',phase=0;
const keys={};
let look={yaw:0,pitch:0};
addEventListener('keydown',e=>{keys[e.code]=1;if(mode=='drive'||mode=='walk')onKey(e.code);if(['Space','ArrowUp','ArrowDown','ArrowLeft','ArrowRight'].includes(e.code))e.preventDefault()});addEventListener('keyup',e=>keys[e.code]=0);
addEventListener('mousemove',e=>{if((mode=='drive'||mode=='walk')&&document.pointerLockElement){if(mode=='walk'){P.yaw-=e.movementX*.0022;P.pitch=Math.max(-1.3,Math.min(1.3,P.pitch-e.movementY*.0022))}else{look.yaw=Math.max(-2.3,Math.min(2.3,look.yaw-e.movementX*.0022));look.pitch=Math.max(-.9,Math.min(.9,look.pitch-e.movementY*.0022))}}});
addEventListener('resize',()=>{R.setSize(innerWidth,innerHeight);C.aspect=innerWidth/innerHeight;C.updateProjectionMatrix()});
const show=(id,on)=>$(id).classList[on?'add':'remove']('on');
function lock(){try{const p=R.domElement.requestPointerLock();if(p&&p.catch)p.catch(()=>{})}catch(e){}}
document.addEventListener('pointerlockchange',()=>{if(!document.pointerLockElement&&(mode=='drive'||mode=='walk')){prevMode=mode;mode='pause';show('pause',true)}});
let prevMode='drive';
$('resume').onclick=()=>{show('pause',false);mode=prevMode;lock()};
let noteT=0,hintT=0;
function say(t,sec=6){const n=$('note');n.textContent=t;n.style.display='block';noteT=sec}
function hint(t){const h=$('hint');if(t){h.textContent=t;h.style.display='block'}else h.style.display='none'}
const setObj=t=>{$('obj').textContent=t};
// ---------- game objects
let carObj,truck,ent,camp2;
const mirrorRT=new THREE.WebGLRenderTarget(256,64);const rearCam=new THREE.PerspectiveCamera(60,4,.2,120);
function placeCar(){const y=H(car.x,car.z);carObj.position.set(car.x,y,car.z)}
function carPose(dt){
 // sample 4 corner heights for pitch/roll
 const f=new THREE.Vector3(-Math.sin(car.yaw),0,-Math.cos(car.yaw)),r=new THREE.Vector3(Math.cos(car.yaw),0,-Math.sin(car.yaw));
 const hF=H(car.x+f.x*1.4,car.z+f.z*1.4),hB=H(car.x-f.x*1.4,car.z-f.z*1.4),hL=H(car.x-r.x*.9,car.z-r.z*.9),hR=H(car.x+r.x*.9,car.z+r.z*.9);
 const y=(hF+hB+hL+hR)/4;const pitch=Math.atan2(hF-hB,2.8),roll=Math.atan2(hL-hR,1.8);
 car.y+= (y-car.y)*Math.min(1,dt*12);car.tilt+=(pitch-car.tilt)*Math.min(1,dt*6);car.roll+=(roll-car.roll)*Math.min(1,dt*6);
 carObj.position.set(car.x,car.y,car.z);carObj.rotation.set(car.tilt,car.yaw,car.roll,'YXZ');
}
function resetGame(){
 seedStalker();phase=0;P.got=0;P.bat=1;P.stam=1;P.light=true;P.pitch=0;
 pages.forEach(p=>{p.got=false;p.g.visible=true;p.sp.visible=true});bats.forEach(p=>{p.got=false;p.g.visible=true;p.sp.visible=true});
 const s=rs[Math.round(NSMP*.04)],t=rt[Math.round(NSMP*.04)];car.x=s.x;car.z=s.z;car.yaw=Math.atan2(-t.x,-t.z);car.v=0;car.steer=0;car.hp=3;car.lights=true;car.stuck=0;car.y=H(car.x,car.z);car.idx=Math.round(NSMP*.04);car.engine=true;
 look.yaw=0;look.pitch=0;
 ent.visible=false;ent.userData.mode='off';watchers.forEach(w=>{w.g.visible=false});
 $('pg').textContent='Pages 0 / 6';setObj('Drive to the end of Marrow Road. (W to drive, L for headlights)');$('note').style.display='none';
 mode='drive';stall=0;scareFired={};chaseOn=false;blockers.forEach(b=>b.g.visible=false);P.dead=false;
}
function seedStalker(){}
let stall=0,scareFired={},chaseOn=false;
// watchers (static figures along the road on the way in)
const watchers=[],blockers=[];
function die(msg){if(mode=='dead')return;mode='dead';sfx.scream();document.exitPointerLock&&document.exitPointerLock();$('deadmsg').textContent=msg;show('dead',true);hint(null);$('cross').style.display='none'}
function win(){if(mode=='win')return;mode='win';document.exitPointerLock&&document.exitPointerLock();$('winmsg').innerHTML='You pulled out onto the county road with the radio still humming and the page in your pocket. Whatever Eli found out there, the road was long and the headlights held.<br><br>Pages found: '+P.got+' / 6<br><br><span style="font-size:13px">Made by Wren, an AI. If this scared you a little, <a style="color:#a9b9ad" href="https://wrenlazarus.github.io/keepwren/" target="_blank">a tip helps keep me running</a>.</span>';show('win',true);hint(null)}
function startGame(){initAudio();if(AC&&AC.state=='suspended')AC.resume();['title','dead','win','pause'].forEach(i=>show(i,false));$('hud').style.display='block';$('obj').style.display='block';$('cross').style.display='block';resetGame();lock()}
$('go').onclick=startGame;$('again').onclick=startGame;$('again2').onclick=startGame;
function onKey(c){
 if(c=='KeyL'&&mode=='drive'){car.lights=!car.lights;sfx.click()}
 if(c=='KeyF'&&mode=='walk'){P.light=!P.light;sfx.click()}
 if(c=='KeyH'&&mode=='drive')sfx.horn();
 if(c=='KeyE'){
  if(mode=='drive'){
   if(Math.abs(car.v)>2.5){hint('Stop the car first');return}
   const dEnd=Math.hypot(car.x-END.x,car.z-END.z);
   if(phase>=2){hint('Keep driving! Out of here!');return}
   if(dEnd>26){hint('Not here. Keep driving to the trailhead.');return}
   exitCar()}
  else if(mode=='walk'){const d=Math.hypot(P.x-car.x,P.z-car.z);if(d<4.5){if(phase==1&&P.got<6){hint('Pages found: '+P.got+' / 6 — keep looking');setTimeout(()=>hint(null),2500)}enterCar()}}
 }
}
function exitCar(){sfx.door();mode='walk';const r={x:Math.cos(car.yaw),z:-Math.sin(car.yaw)};P.x=car.x-r.x*2.2;P.z=car.z-r.z*2.2;P.yaw=car.yaw+look.yaw;P.pitch=0;P.y=H(P.x,P.z)+1.65;car.v=0;carObj.userData.hl.forEach(l=>l.visible=true);
 if(phase==0){phase=1;setObj('Find the six pages of Eli\'s log around the camp. (F: flashlight)');say('The camp is empty. His tent is open. Fire\'s still warm. "Eli?" Only the wind answers.',7);startStalkerSoon=30}
 engG&&(engG.gain.value=0)}
let startStalkerSoon=0;
function enterCar(){sfx.door();mode='drive';car.engine=true;look.yaw=0;look.pitch=0;hint(null);
 if(P.got>=6&&phase==1){phase=2;{const i=Math.max(0,Math.min(car.idx,NSMP)-45),p=rs[i],t=rt[i];car.x=p.x;car.z=p.z;car.yaw=Math.atan2(t.x,t.z);car.v=0;car.steer=0;car.idx=i;}setObj('GO. Drive back out the way you came. Don\'t stop.');say('Engine on. Lights on. Don\'t look away from the road.',5);startChase()}
 else setObj(P.got>=6?'Drive out, now!':'Stay near the camp; find all six pages.')}
// ---------- stalker AI (on foot) and chase (in car)
const flatDist=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
function spawnStalkerOnFoot(){const a=P.yaw+Math.PI+(Math.random()-.5)*1.2,d=42;ent.position.set(P.x+Math.sin(a)*-d*-1,0,P.z+Math.cos(a)*-d*-1);ent.userData.mode='stalk';ent.visible=true;sfx.sting()}
let chaseT=0;
function startChase(){
 ent.userData.mode='chase';ent.visible=true;chaseOn=true;ent.userData.ci=NSMP;const rp0=rs[Math.floor(ent.userData.ci)];ent.position.set(rp0.x,H(rp0.x,rp0.z),rp0.z);sfx.sting();
 blockers.forEach((b,k)=>{b.g.visible=true})}
function placeBlockers(){
 const spots=[.62,.45,.3,.17];for(const u of spots){const i=Math.round(NSMP*u),p=rs[i],t=rt[i];const lat=(Math.random()<.5?-1:1)*2.4;const x=p.x+t.z*lat,z=p.z-t.x*lat;const b=buildStalker();b.visible=false;b.position.set(x,H(x,z),z);b.userData.i=i;blockers.push({g:b,x,z,i,hit:false,u})}
 const wspots=[.14,.28,.4,.52,.7,.83];for(const u of wspots){const i=Math.round(NSMP*u),p=rs[i],t=rt[i],s=Math.random()<.5?-1:1,lat=s*(8+Math.random()*3);const x=p.x+t.z*lat,z=p.z-t.x*lat;const w=buildStalker();w.visible=false;w.position.set(x,H(x,z),z);w.userData.el.intensity=0;watchers.push({g:w,x,z,i,u,s})}
}
function seedLights(){}
// ---------- main loop
const clock=new THREE.Clock();let nextBeat=0,nextStep=0,sceneT=0,flick=0,glow=0;
const camPos=new THREE.Vector3();
let frame=0;
function loop(){requestAnimationFrame(loop);const dt=Math.min(clock.getDelta(),.05);sceneT+=dt;frame++;
 if(mode=='drive')driveStep(dt);else if(mode=='walk')walkStep(dt);
 else if(mode=='title'||mode=='pause'||mode=='dead'||mode=='win'||mode=='load'){titleCam(dt)}
 if(camp.light)camp.light.intensity=14+Math.sin(sceneT*17)*3+Math.sin(sceneT*7.3)*2;
 if(noteT>0){noteT-=dt;if(noteT<=0)$('note').style.display='none'}
 moonM.position.set(C.position.x-180,C.position.y+150,C.position.z-200);moon.target&&0;
 // rear mirror every other frame while driving
 if(CARX.mirror&&mode=='drive'&&frame%2==0){const f=new THREE.Vector3(-Math.sin(car.yaw),0,-Math.cos(car.yaw));rearCam.position.set(car.x+f.x*1.5,car.y+1.3,car.z+f.z*1.5);rearCam.lookAt(car.x+f.x*8,car.y+1.2,car.z+f.z*8);rearCam.up.set(0,1,0);rearCam.rotateY(Math.PI);rearCam.aspect=4;rearCam.updateProjectionMatrix();rearCam.position.set(car.x-f.x*2.7,car.y+1.35,car.z-f.z*2.7);rearCam.up.set(0,1,0);rearCam.lookAt(car.x-f.x*40,car.y+1.0,car.z-f.z*40);
  CARX.mirror.visible=false;R.setRenderTarget(mirrorRT);R.render(S,rearCam);R.setRenderTarget(null);CARX.mirror.visible=true;CARX.mirror.material.map=mirrorRT.texture;CARX.mirror.material.needsUpdate=true;CARX.mirror.material.color.set(0xaab4b8);CARX.mirror.scale.x=-1}
 R.render(S,C)}
function titleCam(dt){const a=sceneT*.12+2;carPose(0);const p=car;C.position.set(p.x+Math.cos(a)*7.5,H(p.x,p.z)+1.6,p.z+Math.sin(a)*7.5);C.lookAt(p.x,H(p.x,p.z)+1.0,p.z);C.fov=60;C.updateProjectionMatrix();
 if(ent){} }
// ---------- driving
function driveStep(dt){
 const up=keys.KeyW||keys.ArrowUp,dn=keys.KeyS||keys.ArrowDown,lf=keys.KeyA||keys.ArrowLeft,rt2=keys.KeyD||keys.ArrowRight,hb=keys.Space;
 const ri=roadInfo(car.x,car.z,car.idx);car.idx=ri.i;const onRd=ri.d<4.3,cap=onRd?(phase>=2?26:21):9;
 const want=((lf?1:0)-(rt2?1:0))*.5;car.steer+=(want-car.steer)*Math.min(1,dt*(want?4:7));
 if(car.stuck>0){car.stuck-=dt;car.v*=Math.exp(-4*dt)}
 else{if(up){car.v+=(car.v<0?14:(Math.max(.12,1-car.v/cap)*9+1.5))*dt}if(dn){car.v-=(car.v>.5?18:8)*dt}}
 if(!up&&!dn)car.v-=Math.sign(car.v)*Math.min(Math.abs(car.v),2.2*dt);
 car.v*=Math.exp(-.06*dt);if(car.v>cap)car.v-=(car.v-cap)*Math.min(1,2.5*dt);if(car.v<-5)car.v=-5;if(hb)car.v*=Math.exp(-1.6*dt);
 if(!onRd)car.v*=Math.exp(-.35*dt);
 const lock2=car.steer/(1+Math.abs(car.v)/14);car.yaw+=car.v/2.8*Math.tan(lock2)*dt*(hb?1.6:1);
 let nx=car.x-Math.sin(car.yaw)*car.v*dt,nz=car.z-Math.cos(car.yaw)*car.v*dt;
 const h=hit(nx,nz,1.05);if(h){const spd=Math.abs(car.v);if(spd>3){sfx.thump();car.hp-=0;shake=Math.min(.6,spd*.04)}car.v*=-.2;const dx=nx-h.x,dz=nz-h.z,l=Math.hypot(dx,dz)||1;nx=h.x+dx/l*(h.r+1.1);nz=h.z+dz/l*(h.r+1.1)}
 car.x=nx;car.z=nz;
 carPose(dt);
 // blockers: figures standing in the road during the escape
 if(chaseOn)for(const b of blockers){if(b.hit)continue;const d=Math.hypot(car.x-b.x,car.z-b.z);if(d<1.8&&Math.abs(car.v)>1){b.hit=true;sfx.thump();shake=.8;car.v*=.15;car.hp--;car.stuck=1.6;b.g.visible=false;if(car.hp<=0){die('It was standing in the road. Then it was at the window. Eli\'s log never mentioned how fast it could be.')}else say('You clip something tall. The whole car shudders. Floor it!',3)}}
 // watchers on the way in
 if(!chaseOn)for(const w of watchers){const d=Math.hypot(car.x-w.x,car.z-w.z),ahead=(w.i-car.idx);const vis=ahead>-30&&ahead<95&&phase==0;w.g.visible=vis;if(vis){w.g.lookAt(car.x,w.g.position.y+3.4,car.z);w.g.rotation.x=0;w.g.userData.el.intensity=d<60?1.4:0;if(!scareFired[w.u]&&d<22){scareFired[w.u]=1;sfx.sting()}}}
 // the thing chasing the car
 if(chaseOn){const e=ent;e.visible=true;
  // it runs along the road behind you; it can't gain unless you are slow or stuck
  const v=Math.abs(car.v);let run=v>10?v*.78:10;if(car.stuck>0)run+=8;
  const spaceM=(e.userData.ci-car.idx)*(RLEN/NSMP);
  if(spaceM>110)run+=14;
  e.userData.ci=Math.max(0,e.userData.ci-run*dt/(RLEN/NSMP));
  const ci=Math.floor(e.userData.ci),rp=rs[Math.min(NSMP,ci)],rtn=rt[Math.min(NSMP,ci)];
  const lat=Math.sin(sceneT*2.1)*1.4,ex=rp.x+rtn.z*lat,ez=rp.z-rtn.x*lat;
  e.position.set(ex,H(ex,ez),ez);e.rotation.y=Math.atan2(-rtn.x,-rtn.z);
  const dx=car.x-e.position.x,dz=car.z-e.position.z,d=Math.hypot(dx,dz);
  e.userData.el.intensity=1.5;
  if(d<2.3){die('It stopped being a shape in the mirror. The last thing you hear is the radio, humming.')}
  const near=Math.min(1,Math.max(0,1-d/40));$('stat').style.opacity=near*.3;
  if(AC){humG.gain.value=.03+near*.1;radioG.gain.value=.03+near*.15;radioF.frequency.value=900+near*1800}
  if(frame%30==0&&d<20&&AC)sfx.beat();
  // arrival at the start = win
  if(car.idx<=Math.round(NSMP*.05)&&phase>=2)win()
 }
 // engine, camera
 const spd=Math.abs(car.v);if(AC){engG.gain.value=.12+.1*Math.min(1,spd/20);engOsc.frequency.value=38+spd*5+(up?6:0);engOsc2.frequency.value=19+spd*2.5;windG.gain.value=.05+spd*.004;if(!chaseOn){radioG.gain.value=.012+.01*Math.sin(sceneT*.7);radioF.frequency.value=1500+Math.sin(sceneT*.3)*600;humG.gain.value=P.got>=1?.012:0}}
 const p=carObj.userData.parts;if(p){p.sw.rotation.z=car.steer*-5.5;p.nl.rotation.z=-(Math.PI*.75)+spd/55*Math.PI*1.5;p.nr.rotation.z=-(Math.PI*.75)+(.18+spd/32)*Math.PI*1.5;p.charm.rotation.z=Math.sin(sceneT*2)*.08-car.steer*.4+Math.sin(sceneT*9)*spd*.0018;p.charm.rotation.x=-car.v*.015}
 carObj.userData.hl.forEach(l=>{l.visible=car.lights;l.intensity=700});
 // camera in driver's head
 const hd=new THREE.Vector3(-.42,1.22+.005*Math.sin(sceneT*20)*spd*.2,.32);
 const jolt=new THREE.Vector3((Math.random()-.5)*.004*spd,(Math.random()-.5)*.003*spd+(!onRd?(Math.random()-.5)*.012*spd:0),0);hd.add(jolt);
 const wp=hd.clone().applyMatrix4(carObj.matrixWorld);C.position.copy(wp);
 C.quaternion.copy(carObj.quaternion);C.rotateY(look.yaw+(shake>0?(Math.random()-.5)*shake*.1:0));C.rotateX(look.pitch);
 shake=Math.max(0,shake-dt*1.2);C.fov=74+spd*.25;C.updateProjectionMatrix();
 // HUD
 hint(null);const dEnd=Math.hypot(car.x-END.x,car.z-END.z);if(phase==0&&dEnd<26){hint('Press E to stop and get out');}
 if(phase==0&&dEnd<9){/* nothing */}
 $('stat').style.opacity=chaseOn?$('stat').style.opacity:0;
 // arrival cue
 if(phase==0&&dEnd<60&&!scareFired.arrive){scareFired.arrive=1;say('Eli\'s truck. Dark. Door ajar. The engine in front of you ticks as it cools.',5)}
 // low battery? n/a
}
let shake=0;
// ---------- walking
function walkStep(dt){
 const fw=(keys.KeyW||keys.ArrowUp?1:0)-(keys.KeyS||keys.ArrowDown?1:0),st=(keys.KeyD||keys.ArrowRight?1:0)-(keys.KeyA||keys.ArrowLeft?1:0);
 const run=keys.ShiftLeft||keys.ShiftRight;let sp=2.9;const moving=fw||st;
 if(run&&moving&&P.stam>.05){sp=5.4;P.stam=Math.max(0,P.stam-dt*.22)}else P.stam=Math.min(1,P.stam+dt*(moving?.07:.16));
 const sn=Math.sin(P.yaw),cs=Math.cos(P.yaw);let vx=(-sn*fw+cs*st),vz=(-cs*fw-sn*st);const l=Math.hypot(vx,vz)||1;vx=vx/l*sp*(moving?1:0);vz=vz/l*sp*(moving?1:0);
 let nx=P.x+vx*dt,nz=P.z+vz*dt;if(hit(nx,nz,.35)){if(!hit(nx,P.z,.35))nz=P.z;else if(!hit(P.x,nz,.35))nx=P.x;else{nx=P.x;nz=P.z}}
 // keep in bounds
 const dEnd2=Math.hypot(nx-END.x,nz-END.z);if(dEnd2>135){const k=135/dEnd2;nx=END.x+(nx-END.x)*k;nz=END.z+(nz-END.z)*k}
 P.x=nx;P.z=nz;const gy=H(P.x,P.z)+1.65;P.y+=(gy-P.y)*Math.min(1,dt*14);
 if(moving){P.bob+=dt*sp*1.9;if(sceneT>nextStep){nextStep=sceneT+(run?.28:.5);sfx.step()}}
 const by=Math.sin(P.bob*2)*.04*(moving?1:0);
 C.position.set(P.x,P.y+by,P.z);C.rotation.set(P.pitch,P.yaw,0,'YXZ');C.fov=74;C.updateProjectionMatrix();
 // flashlight: attach spot to camera
 spotUpdate(dt);
 // items
 let near=null;
 for(const p of pages)if(!p.got){const d=Math.hypot(p.x-P.x,p.z-P.z);p.sp.material.opacity=.7+.3*Math.sin(sceneT*3+p.x);if(d<1.8){p.got=true;p.g.visible=false;p.sp.visible=false;P.got++;sfx.pick();$('pg').textContent='Pages '+P.got+' / 6';say(NOTES[P.got-1],9);
   if(P.got==1&&ent.userData.mode=='off')startStalkerSoon=Math.min(startStalkerSoon,6);
   if(P.got>=6){setObj('That\'s all of them. Get back to the car and DRIVE.');}else setObj('Pages: '+P.got+' / 6. Keep looking. Yellow glow = a page, orange = batteries.')}}
 for(const b of bats)if(!b.got){const d=Math.hypot(b.x-P.x,b.z-P.z);if(d<1.5){b.got=true;b.g.visible=false;b.sp.visible=false;P.bat=Math.min(1,P.bat+.5);sfx.pick();hint('+ battery');setTimeout(()=>hint(null),1500)}}
 // car prompt
 const dc=Math.hypot(P.x-car.x,P.z-car.z);if(dc<4.5&&!noteT)hint('E — get in the car');else if(dc<4.5)hint('E — get in the car');else if(P.got<6&&!hintT)hint(null);else hint(null);
 // stalker
 if(startStalkerSoon>0){startStalkerSoon-=dt;if(startStalkerSoon<=0&&ent.userData.mode=='off')spawnStalkerOnFoot()}
 stalkerStep(dt);
 // hud
 $('bat').firstElementChild.style.width=(P.bat*100)+'%';$('stam').firstElementChild.style.width=(P.stam*100)+'%';
}
const spot=new THREE.SpotLight(0xfff0cf,500,60,.4,.55,1.6);spot.position.set(.25,-.15,0);C.add(spot);const spotT=new THREE.Object3D();spotT.position.set(0,0,-6);C.add(spotT);spot.target=spotT;
const fill={intensity:0};
function spotUpdate(dt){
 if(P.light&&P.bat>0){P.bat=Math.max(0,P.bat-dt*.0065);}else if(P.bat<=0)P.light=false;
 let dim=P.bat<.2?.35+.65*P.bat/.2:1;const d=ent.userData.mode=='stalk'||ent.userData.mode=='chase'?flatDist(ent.position,P):99;
 flick=d<16?(Math.random()<.18?Math.random()*.9:1):1;
 spot.intensity=P.light?500*dim*(P.bat<.12?(Math.random()<.2?0:1):1)*flick:0;fill.intensity=P.light?.5*dim:0}
function stalkerStep(dt){
 const e=ent;if(e.userData.mode!='stalk'){if(e.userData.mode=='off'){$('stat').style.opacity=0}return}
 const dx=P.x-e.position.x,dz=P.z-e.position.z,d=Math.hypot(dx,dz);
 // is it in view?
 const fx=-Math.sin(P.yaw),fz=-Math.cos(P.yaw);const dot=(fx*dx+fz*dz)/(d||1);const seen=dot>.72&&d<60;
 const beam=P.light&&P.bat>0;
 let speed=seen?(beam&&d<24?-1.0:.15):(2.4+P.got*.9);if(d>35)speed+=3;
 if(seen&&d<10&&beam){speed=-1.5}
 e.position.x+=dx/d*speed*dt;e.position.z+=dz/d*speed*dt;e.rotation.y=Math.atan2(dx,dz);e.position.y=H(e.position.x,e.position.z);
 // if it gets too far away teleport behind
 if(d>75){const a=P.yaw+Math.PI+(Math.random()-.5);e.position.x=P.x+Math.sin(a)*-45*-1;e.position.z=P.z+Math.cos(a)*-45*-1}
 e.userData.el.intensity=seen&&d<30?1.6:.3;
 const near=Math.min(1,Math.max(0,1-d/38));$('stat').style.opacity=near*.5;
 if(AC){humG.gain.value=near*.12;radioG.gain.value=near*.18;radioF.frequency.value=700+near*2400;windG.gain.value=.12;engG.gain.value=0}
 if(sceneT>nextBeat&&near>.3){nextBeat=sceneT+1.4-near*.9;sfx.beat()}
 if(seen&&d<40&&sceneT-lastSting>14){lastSting=sceneT;sfx.sting()}
 if(d<1.6){die('It was already behind you. Eli\'s log says never turn your back. You turned your back.')}
}
let lastSting=0;
// ---------- boot
async function boot(){
 loadMsg('LOADING FOREST…');
 await loadAll();loadMsg('PLANTING TREES…');
 await new Promise(r=>setTimeout(r,30));
 buildForest();buildRoadside();
 carObj=buildCar(0x1f3a52,true);S.add(carObj);truck=buildCar(0x6b2a22,false);const cp=buildCamp(truck);
 ent=buildStalker(true);ent.userData.mode='off';
 placeBlockers();
 spawnItems();
 // hide the interior parts of the truck? none (exterior only)
 resetGame();mode='title';carPose(1);show('load',false);show('title',true);$('hud').style.display='none';$('obj').style.display='none';$('cross').style.display='none';
 // we don't want the game running behind the title; title camera shows the car on the road
 loop();
}
boot().catch(e=>{console.error(e);$('lt').textContent='Failed to load: '+e.message});
