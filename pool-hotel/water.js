// The pool: GPU ripple simulation, refracted caustics, and the shaders that share them.
import * as THREE from './vendor/three.module.min.js';
import { POOL, WL, DEEP, SA, SB, SUN, SUN_E, STEPS, poolFloor, inPool } from './world.js?v=3';

const f = n => { const s = String(+n.toFixed(6)); const t = /[.e]/.test(s) ? s : s + '.0'; return n < 0 ? `(${t})` : t; };
const v3 = a => `vec3(${a.map(f).join(',')})`;
const RS = SUN.clone().negate(); { const eta = 1 / 1.33, c = -RS.y, k = 1 - eta * eta * (1 - c * c); RS.multiplyScalar(eta); RS.y += eta * c - Math.sqrt(k); } // refracted sun ray

export const U = { tSurf: { value: null }, tCaustic: { value: null }, tTile: { value: null }, uTime: { value: 0 }, uShimmer: { value: 1 }, uCam: { value: new THREE.Vector3() } };

export const POOL_GLSL = /* glsl */`
const vec4 POOL = vec4(${f(POOL.x0)},${f(POOL.z0)},${f(POOL.x1)},${f(POOL.z1)});
const float WL = ${f(WL)}; const vec3 SUN = ${v3(SUN.toArray())}; const vec3 SUN_E = ${v3(SUN_E)}; const vec3 RS = ${v3(RS.toArray())};
const vec3 ABSORB = vec3(.36,.075,.05); const vec3 SCATTER = vec3(.035,.34,.40);
uniform highp sampler2D tSurf, tCaustic; uniform sampler2D tTile; uniform float uTime;
vec2 poolUV(vec2 xz){ return (xz-POOL.xy)/(POOL.zw-POOL.xy); }
float inRect(vec2 q){ return step(0.,q.x)*step(0.,q.y)*step(q.x,1.)*step(q.y,1.); }
vec3 caustic(vec3 p){
  vec2 q = poolUV(p.xz - RS.xz/RS.y*(p.y-WL)); vec2 o = vec2(.0011,.0008);
  vec3 c = vec3(texture(tCaustic,q-o).r, texture(tCaustic,q).r, texture(tCaustic,q+o).r)*inRect(q);
  float sh = texture(tCaustic,q).g*inRect(q);
  return mix(vec3(sh), c, smoothstep(0.,1.1,WL-p.y)*.92+.05);
}
`;
const SHADE_GLSL = /* glsl */`
vec3 poolShade(vec3 p, vec3 n){
  vec3 a = abs(n); vec2 uv = a.y>.5 ? p.xz : a.x>.5 ? p.zy : p.xy;
  vec3 alb = texture(tTile, uv*.5).rgb;
  float d = WL-p.y;
  if(a.y<.5 && p.y>-.4) alb *= mix(vec3(.18,.42,.52), vec3(1), step(p.y,-.4)); // waterline band
  float fl = max(${f(DEEP)}, ${f(SA)}+${f(SB)}*p.x);
  vec2 w = min(p.xz-POOL.xy, POOL.zw-p.xz); float ao = a.y>.5 ? (1.-.32*exp(-3.*w.x))*(1.-.32*exp(-3.*w.y)) : (1.-.35*exp(-3.*max(p.y-fl,0.)))*(1.-.3*exp(-3.*(a.x>.5?w.y:w.x)));
  vec3 E;
  if(d>0.){
    float ndl = max(dot(n,-RS),0.);
    E = SUN_E*(SUN.y*.94/-RS.y)*ndl*caustic(p)*exp(-ABSORB*d/-RS.y);
    vec3 dif = exp(-ABSORB*d*1.25);
    E += (vec3(1.7,1.95,2.25)*(a.y>.5?1.:.62) + vec3(.35,.95,1.0)*smoothstep(0.,1.6,d))*dif*ao;
  } else E = vec3(1.4,1.35,1.3)*ao + SUN_E*max(dot(n,SUN),0.)*.35;
  return alb*E*.3183;
}
// convex pool volume: distance to wall/floor along a ray that starts inside
float tracePool(vec3 o, vec3 d, out vec3 n){
  float t=40., k; n=vec3(0,1,0);
  if(d.y<0.){ k=(${f(DEEP)}-o.y)/d.y; if(k<t) t=k; }
  float den=d.y-${f(SB)}*d.x; if(den<0.){ k=(${f(SA)}+${f(SB)}*o.x-o.y)/den; if(k<t){ t=k; n=normalize(vec3(${f(-SB)},1,0)); } }
  if(abs(d.x)>1e-5){ k=((d.x>0.?POOL.z:POOL.x)-o.x)/d.x; if(k<t){ t=k; n=vec3(-sign(d.x),0,0); } }
  if(abs(d.z)>1e-5){ k=((d.z>0.?POOL.w:POOL.y)-o.z)/d.z; if(k<t){ t=k; n=vec3(0,0,-sign(d.z)); } }
  return max(t,0.);
}
`;
const QUAD = 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,0.,1.); }';

const tri = new THREE.BufferGeometry();
tri.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3)); tri.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 2, 0, 0, 2], 2));
const fsMesh = new THREE.Mesh(tri), fsScene = new THREE.Scene(), fsCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1); fsMesh.frustumCulled = false; fsScene.add(fsMesh);
export function pass(r, mat, target) { fsMesh.material = mat; r.setRenderTarget(target); r.render(fsScene, fsCam); }
export const quadMat = (uniforms, fragmentShader, extra = {}) => new THREE.ShaderMaterial({ uniforms, vertexShader: QUAD, fragmentShader, depthTest: false, depthWrite: false, toneMapped: false, ...extra });

const NX = 256, NZ = 160, MAXD = 12;

// Small CPU twin of the ripple sim: gives floating things wave heights without a GPU readback.
class CpuWaves {
  constructor() { this.w = 64; this.h = 40; this.a = new Float32Array(2560); this.v = new Float32Array(2560); }
  drop(x, z, r, s) { const { w, h, a } = this, cx = (x - POOL.x0) / 12 * w - .5, cz = (z - POOL.z0) / 7.5 * h - .5, R = Math.max(r / .1875, 1.2), k = s * Math.min(1, (r / .1875 / R) ** 2); for (let j = Math.max(0, Math.floor(cz - R)); j <= Math.min(h - 1, cz + R); j++) for (let i = Math.max(0, Math.floor(cx - R)); i <= Math.min(w - 1, cx + R); i++) { const d = Math.hypot(i - cx, j - cz) / R; if (d < 1) a[j * w + i] += k * (.5 + .5 * Math.cos(d * Math.PI)); } }
  step() { const { w, h, a, v } = this; for (let j = 0, k = 0; j < h; j++) for (let i = 0; i < w; i++, k++) { const c = a[k]; v[k] = (v[k] + ((i ? a[k - 1] : c) + (i < w - 1 ? a[k + 1] : c) + (j ? a[k - w] : c) + (j < h - 1 ? a[k + w] : c) - 4 * c) * .0202) * .994; } for (let k = 0; k < a.length; k++) a[k] = (a[k] + v[k]) * .9985; }
  at(x, z) { const i = Math.min(this.w - 1, Math.max(0, Math.floor((x - POOL.x0) / 12 * this.w))), j = Math.min(this.h - 1, Math.max(0, Math.floor((z - POOL.z0) / 7.5 * this.h))); return this.a[j * this.w + i]; }
}

export class Water {
  constructor(renderer, tile) {
    this.r = renderer; this.queue = []; this.acc = 0; this.cpu = new CpuWaves(); U.tTile.value = tile;
    const gl = renderer.getContext(), full = !!gl.getExtension('EXT_color_buffer_float') && !!gl.getExtension('OES_texture_float_linear');
    const rt = (w, h, type, o = {}) => new THREE.WebGLRenderTarget(w, h, { type, format: THREE.RGBAFormat, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false, ...o });
    this.rt = rt; const type = full ? THREE.FloatType : THREE.HalfFloatType;
    this.sim = [rt(NX, NZ, type), rt(NX, NZ, type)]; this.surf = rt(512, 320, THREE.HalfFloatType); U.tSurf.value = this.surf.texture;
    for (const t of this.sim) { renderer.setRenderTarget(t); renderer.setClearColor(0, 0); renderer.clear(); }
    this.drops = Array.from({ length: MAXD }, () => new THREE.Vector4());
    this.simMat = quadMat({ tSim: { value: null }, uD: { value: this.drops }, uN: { value: 0 } }, /* glsl */`
      varying vec2 vUv; uniform highp sampler2D tSim; uniform vec4 uD[${MAXD}]; uniform int uN;
      void main(){ vec2 e=vec2(1./${f(NX)},1./${f(NZ)}); vec2 s=texture(tSim,vUv).rg;
        float a=texture(tSim,vUv-vec2(e.x,0)).r+texture(tSim,vUv+vec2(e.x,0)).r+texture(tSim,vUv-vec2(0,e.y)).r+texture(tSim,vUv+vec2(0,e.y)).r;
        float b=texture(tSim,vUv-e).r+texture(tSim,vUv+e).r+texture(tSim,vUv+vec2(e.x,-e.y)).r+texture(tSim,vUv+vec2(-e.x,e.y)).r;
        float lap=(4.*a+b-20.*s.r)/6.; // isotropic 9-point laplacian: round ripples
        s.g=(s.g+lap*.32)*.9945; s.r=(s.r+s.g)*.9988+lap*.012;
        vec2 p=vUv*vec2(12.,7.5);
        for(int i=0;i<uN;i++){ float d=length(p-uD[i].xy)/uD[i].z; if(d<1.) s.r+=uD[i].w*(.5+.5*cos(d*3.14159)); }
        gl_FragColor=vec4(clamp(s.r,-.4,.4),s.g,0.,1.); }`);
    const waves = []; let seed = 5; const R = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    for (let i = 0; i < 13; i++) { const L = .42 * Math.pow(1.17, i), k = 6.2832 / L, a = i * 2.4 + R(), w = Math.sqrt(9.8 * k * .55), A = .021 / k * (.7 + .6 * R()); waves.push(`W(${f(Math.cos(a) * k)},${f(Math.sin(a) * k)},${f(w)},${f(A)},${f(R() * 6.28)})`); }
    this.surfMat = quadMat({ tSim: { value: null }, uTime: U.uTime }, /* glsl */`
      varying vec2 vUv; uniform highp sampler2D tSim; uniform float uTime;
      #define W(kx,kz,w,A,ph) { float t=kx*p.x+kz*p.y-w*uTime+ph; h+=A*sin(t); g+=vec2(kx,kz)*A*cos(t); }
      void main(){ vec2 e=vec2(1./${f(NX)},1./${f(NZ)}); vec2 p=vUv*vec2(12.,7.5); p+=.09*vec2(sin(p.y*1.7+uTime*.31),sin(p.x*1.3-uTime*.27)); float h=0.; vec2 g=vec2(0);
        ${waves.join('\n        ')}
        float m=.72+.28*sin(p.x*.55+uTime*.13)*sin(p.y*.7-uTime*.1); h*=m; g*=m;
        h+=texture(tSim,vUv).r; g+=vec2(texture(tSim,vUv+vec2(e.x,0)).r-texture(tSim,vUv-vec2(e.x,0)).r, texture(tSim,vUv+vec2(0,e.y)).r-texture(tSim,vUv-vec2(0,e.y)).r)/(2.*${f(12 / NX)});
        g/=max(1.,length(g)/1.3); gl_FragColor=vec4(h,g,1.); }`);
    this.caMat = new THREE.ShaderMaterial({
      uniforms: { ...U, tShadow: { value: null }, uShadowM: { value: new THREE.Matrix4() }, uHasSh: { value: 0 } }, depthTest: false, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor,
      vertexShader: POOL_GLSL + /* glsl */`uniform mat4 uShadowM; varying vec2 vOld, vNew; varying vec3 vSh; varying float vEdge;
        void main(){ vec2 s=mix(POOL.xy,POOL.zw,uv); vec4 q=textureLod(tSurf,uv,0.); vec3 r=refract(-SUN,normalize(vec3(-q.y,1.,-q.z)),.7519);
          float y=max(${f(DEEP)},${f(SA)}+${f(SB)}*(s.x+RS.x/RS.y*-1.6)); y=clamp(y,-1.9,-1.1)-WL; vec2 l=s+r.xz*(y/r.y)-RS.xz*(y/RS.y);
          vOld=s; vNew=l; vSh=(uShadowM*vec4(s.x,WL,s.y,1.)).xyz; gl_Position=vec4(poolUV(l)*2.-1.,0.,1.); }`,
      fragmentShader: /* glsl */`#include <packing>
        varying vec2 vOld, vNew; varying vec3 vSh; uniform sampler2D tShadow; uniform float uHasSh;
        float sh(vec2 o){ return step(vSh.z-.0025, unpackRGBAToDepth(texture(tShadow,vSh.xy+o))); }
        void main(){ vec2 a=dFdx(vOld),b=dFdy(vOld),c=dFdx(vNew),d=dFdy(vNew); float k=abs(a.x*b.y-a.y*b.x)/max(abs(c.x*d.y-c.y*d.x),1e-9);
          float s=1.; if(uHasSh>.5){ float e=.0009; s=.25*(sh(vec2(e,e))+sh(vec2(-e,e))+sh(vec2(e,-e))+sh(vec2(-e,-e))); }
          gl_FragColor=vec4(min(k,9.)*s, s*min(k,1.), 0., 1.); }`,
    });
    this.caMesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1, 8, 8), this.caMat); this.caMesh.frustumCulled = false; this.caScene = new THREE.Scene(); this.caScene.add(this.caMesh);
  }
  setQuality(q) {
    this.caustic?.dispose(); this.caustic = this.rt([512, 768, 1024][q], [320, 480, 640][q], THREE.HalfFloatType); U.tCaustic.value = this.caustic.texture;
    this.caMesh.geometry.dispose(); this.caMesh.geometry = new THREE.PlaneGeometry(1, 1, [128, 200, 256][q], [80, 125, 160][q]);
  }
  // add height s (m) in radius r; negative pushes down
  drop(x, z, r, s) { if (!inPool(x, z)) return; if (this.queue.length < 60) this.queue.push([x - POOL.x0, z - POOL.z0, Math.max(r, .09), s]); this.cpu.drop(x, z, r, s); }
  // moving body: volume leaves the old spot and enters the new one
  displace(x0, z0, x1, z1, r, s) { this.drop(x0, z0, r, s); this.drop(x1, z1, r, -s); }
  height(x, z) { return WL + this.cpu.at(x, z); }
  update(dt, light) {
    const r = this.r; this.acc = Math.min(this.acc + dt, 5 / 60);
    while (this.acc >= 1 / 60) {
      this.acc -= 1 / 60; const n = Math.min(MAXD, this.queue.length); for (let i = 0; i < n; i++) this.drops[i].fromArray(this.queue[i]); this.queue.splice(0, n);
      this.simMat.uniforms.uN.value = n; this.simMat.uniforms.tSim.value = this.sim[0].texture; pass(r, this.simMat, this.sim[1]); this.sim.reverse(); this.cpu.step();
    }
    this.surfMat.uniforms.tSim.value = this.sim[0].texture; pass(r, this.surfMat, this.surf);
    const sh = light.shadow; if (sh.map) { this.caMat.uniforms.tShadow.value = sh.map.texture; this.caMat.uniforms.uShadowM.value.copy(sh.matrix); this.caMat.uniforms.uHasSh.value = 1; }
    r.setRenderTarget(this.caustic); r.setClearColor(0, 0); r.clear(); r.render(this.caScene, fsCam);
  }
}

export function poolShell() { // basin + steps, shaded by the same function the water uses for refraction
  const P = [], N = [], q = (a, b, c, d, n) => { for (const v of [a, b, c, a, c, d]) { P.push(...v); N.push(...n); } };
  const { x0, x1, z0, z1 } = POOL, T = -.05, B = DEEP - .1, s = 1 / Math.hypot(1, SB), xk = (DEEP - SA) / SB, y = x => Math.max(DEEP, SA + SB * x);
  q([x0, y(x0), z1], [xk, DEEP, z1], [xk, DEEP, z0], [x0, y(x0), z0], [-SB * s, s, 0]); q([xk, DEEP, z1], [x1, DEEP, z1], [x1, DEEP, z0], [xk, DEEP, z0], [0, 1, 0]);
  q([x0, B, z0], [x1, B, z0], [x1, T, z0], [x0, T, z0], [0, 0, 1]); q([x1, B, z1], [x0, B, z1], [x0, T, z1], [x1, T, z1], [0, 0, -1]);
  q([x0, B, z1], [x0, B, z0], [x0, T, z0], [x0, T, z1], [1, 0, 0]); q([x1, B, z0], [x1, B, z1], [x1, T, z1], [x1, T, z0], [-1, 0, 0]);
  for (const [a, b, h] of STEPS) { q([a, h, z1], [b, h, z1], [b, h, z0], [a, h, z0], [0, 1, 0]); q([b, B, z1], [b, B, z0], [b, h, z0], [b, h, z1], [1, 0, 0]); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3));
  return new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: U, toneMapped: false, vertexShader: 'varying vec3 vP,vN; void main(){ vP=position; vN=normal; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }', fragmentShader: POOL_GLSL + SHADE_GLSL + 'varying vec3 vP,vN; void main(){ gl_FragColor=vec4(poolShade(vP,normalize(vN)),1.); }' }));
}

export const DEPTH_GLSL = /* glsl */`
uniform highp sampler2D tDepth; uniform sampler2D tScene; uniform mat4 uVP, uIVP;
void depthDiscard(){ if(gl_FragCoord.z > texelFetch(tDepth,ivec2(gl_FragCoord.xy),0).r+2e-6) discard; }
vec3 worldAt(vec2 uv){ vec4 q=uIVP*vec4(vec3(uv,texture(tDepth,uv).r)*2.-1.,1.); return q.xyz/q.w; }
`;
export const VIEW = { tDepth: { value: null }, tScene: { value: null }, uVP: { value: new THREE.Matrix4() }, uIVP: { value: new THREE.Matrix4() }, uUnder: { value: 0 } };

export function waterSurface(refl) {
  const mat = new THREE.ShaderMaterial({
    uniforms: { ...U, ...VIEW, ...refl }, side: THREE.DoubleSide, depthTest: false, depthWrite: false, toneMapped: false,
    vertexShader: POOL_GLSL + 'varying vec3 vP; void main(){ vec3 p=vec3(0); p.xz=mix(POOL.xy,POOL.zw,uv); p.y=WL+min(textureLod(tSurf,uv,0.).r,.11); vP=p; gl_Position=projectionMatrix*viewMatrix*vec4(p,1.); }',
    fragmentShader: POOL_GLSL + SHADE_GLSL + DEPTH_GLSL + /* glsl */`
      varying vec3 vP; uniform vec3 uCam; uniform sampler2D tRefl; uniform mat4 uReflVP; uniform float uUnder;
      vec3 through(vec3 o, vec3 d, out float len){ // colour seen along a ray inside the pool
        vec3 n; len=tracePool(o,d,n); vec3 P=o+d*len; vec3 col=poolShade(P,n);
        vec4 c=uVP*vec4(P,1.); vec2 s=c.xy/c.w*.5+.5;
        if(c.w>.05 && inRect(s)>.5){ vec3 Q=worldAt(s); // use the real rendered pixel when it is really in the pool
          if(Q.y<WL+.05 && inRect(poolUV(Q.xz)*.998+.001)>.5){ vec2 b=min(s,1.-s); float k=smoothstep(0.,.03,min(b.x,b.y))*smoothstep(WL+.05,WL,Q.y); col=mix(col,texture(tScene,s).rgb,k); len=mix(len,min(len,distance(Q,o)),k); } }
        vec3 T=exp(-ABSORB*len); return col*T+SCATTER*(1.-T)*.62; }
      void main(){ depthDiscard();
        vec2 uv=poolUV(vP.xz); vec4 s=texture(tSurf,uv); vec3 V=uCam-vP; float D=length(V); V/=D;
        vec3 n=normalize(vec3(-s.y,1.,-s.z)); vec3 col;
        if(uUnder<.5){
          n=normalize(mix(n,vec3(0,1,0),.55*smoothstep(4.,26.,D))); if(dot(n,V)<.02) n=normalize(n+V*(.02-dot(n,V))*1.2);
          float F=.02+.98*pow(1.-clamp(dot(n,V),0.,1.),5.), len;
          col=through(vP,refract(-V,n,.7519),len);
          vec3 R=reflect(-V,n); R.y=abs(R.y)+.004; R=normalize(R); vec4 q=uReflVP*vec4(vP+R*9.,1.); vec3 rf=texture(tRefl,clamp(q.xy/q.w,.003,.997)).rgb;
          float sh=texture(tCaustic,uv).g, rs=max(dot(R,SUN),0.); rf+=sh*vec3(1.,.8,.55)*(260.*pow(rs,1800.)+9.*pow(rs,160.));
          col=mix(col,min(rf,40.),F)+SCATTER*max(s.x,0.)*1.6;
          float lip=min(min(vP.x-POOL.x,POOL.z-vP.x),min(vP.z-POOL.y,POOL.w-vP.z)); col*=.8+.2*smoothstep(0.,.05,lip);
        } else {
          vec3 m=-n; float len; vec3 d=refract(-V,m,1.33); vec3 R=reflect(-V,m); R.y=-abs(R.y)-.01; vec3 tir=through(vP,normalize(R),len);
          if(dot(d,d)<.01) col=tir; else { float F=.02+.98*pow(1.-abs(d.y),5.); vec4 c=uVP*vec4(vP+d*7.,1.); vec2 q=c.xy/c.w*.5+.5; vec3 up=texture(tScene,clamp(q,.002,.998)).rgb; col=mix(up,tir,F); col+=vec3(1.,.8,.55)*60.*pow(max(dot(d,SUN),0.),700.); }
          vec3 T=exp(-ABSORB*D); col=col*T+SCATTER*(1.-T)*.62;
        }
        gl_FragColor=vec4(col,1.); }`,
  });
  const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1, 160, 100), mat); m.frustumCulled = false; return m;
}
export { poolFloor };
