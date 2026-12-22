// Sky, lit materials, and the frame: reflection -> scene -> water/glass -> bloom -> tonemap.
import * as THREE from './vendor/three.module.min.js';
import { SUN, SUN_E, WL, POOL } from './world.js?v=3';
import { U, VIEW, POOL_GLSL, DEPTH_GLSL, pass, quadMat } from './water.js?v=3';

const SKY = /* glsl */`
float h21(vec2 p){ p=fract(p*vec2(123.34,345.45)); p+=dot(p,p+34.345); return fract(p.x*p.y); }
float vn(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+1.),f.x),f.y); }
float fbm(vec2 p){ float a=.5,r=0.; for(int i=0;i<6;i++){ r+=a*vn(p); p=mat2(1.6,1.2,-1.2,1.6)*p+7.1; a*=.5; } return r; }
vec3 air(vec3 d,vec3 S){ float h=max(d.y,0.),s=max(dot(d,S),0.),k=pow(1.-h,4.5); vec3 c=mix(vec3(.10,.31,.68),mix(vec3(.62,.77,.92),vec3(1.05,.82,.58),s*s),k); c+=vec3(1.,.62,.32)*(pow(s,6.)*.5+pow(s,48.)*1.3)+vec3(1.,.85,.6)*pow(s,700.)*14.; return c; }
vec3 skyColor(vec3 d,vec3 S){
  vec3 c=air(d,S); float az=atan(d.x,d.z);
  if(d.y>0.){ vec2 p=d.xz/(d.y+.16); float n=fbm(p*vec2(.55,1.1)+vec2(3.,1.)),m=fbm(p*vec2(.55,1.1)+vec2(3.,1.)+S.xz*.12); float a=smoothstep(.5,.82,n)*smoothstep(0.02,.2,d.y); float lit=clamp(.6+(n-m)*3.,0.,1.); c=mix(c,mix(vec3(.72,.69,.72),vec3(1.5,1.18,.88),lit)+vec3(1.,.6,.3)*pow(max(dot(d,S),0.),10.),a*.75); }
  float isl=.045*pow(max(0.,sin(az*2.+2.2)),2.)*(.7+.5*vn(vec2(az*9.,1.))+.2*vn(vec2(az*34.,2.))); // headlands across the bay
  if(d.y<isl && d.y>-.012) c=mix(vec3(.30,.33,.42),air(vec3(d.x,.02,d.z),S),.52);
  if(d.y<=-.004){ float t=1./max(-d.y,.004); vec2 p=d.xz*t; float w=fbm(p*vec2(1.3,2.3)); float F=pow(1.-min(-d.y,1.),6.); vec3 sea=mix(vec3(.02,.13,.2),air(normalize(vec3(d.x,.12+.1*w,d.z)),S)*.75,.12+.75*F);
    float g=pow(max(dot(normalize(vec3(d.x,0,d.z)),normalize(vec3(S.x,0,S.z))),0.),60.); sea+=vec3(1.,.72,.42)*g*smoothstep(.45,.75,w)*1.6; c=mix(sea,air(vec3(d.x,.01,d.z),S),exp(-max(-d.y-.004,0.)*22.)*.55); }
  return c; }`;

export function makeSky(r) {
  const sc = new THREE.Scene(), m = new THREE.Mesh(new THREE.SphereGeometry(10, 32, 16), new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, toneMapped: false, uniforms: { S: { value: SUN } }, vertexShader: 'varying vec3 d; void main(){ d=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }', fragmentShader: SKY + 'varying vec3 d; uniform vec3 S; void main(){ gl_FragColor=vec4(skyColor(normalize(d),S),1.); }' }));
  sc.add(m); const rt = new THREE.WebGLCubeRenderTarget(1024, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter }); new THREE.CubeCamera(.1, 20, rt).update(r, sc);
  const pm = new THREE.PMREMGenerator(r), env = pm.fromScene(sc, 0, .1, 30).texture; pm.dispose(); return { cube: rt.texture, env };
}

// Baked irradiance per vertex + caustics under water + light bounced up off the pool
function inject(mat, o = {}) {
  mat.onBeforeCompile = s => {
    Object.assign(s.uniforms, U);
    s.vertexShader = 'attribute vec3 bake; varying vec3 vBake, vWP; uniform float uTime;\n' + s.vertexShader
      .replace('#include <begin_vertex>', '#include <begin_vertex>\n vBake=bake*bake*16.;' + (o.sway ? ' float sw=smoothstep(2.5,6.,position.y)*.07+smoothstep(.1,1.2,position.y)*.008; transformed.x+=sin(uTime*1.1+position.x*.9+position.z*.6)*sw; transformed.z+=cos(uTime*.83+position.x*.7)*sw*.7;' : ''))
      .replace('#include <project_vertex>', '#include <project_vertex>\n vWP=(modelMatrix*vec4(transformed,1.)).xyz;');
    s.fragmentShader = 'varying vec3 vBake, vWP; uniform float uShimmer;\n' + POOL_GLSL + s.fragmentShader
      .replace('#include <lights_fragment_maps>', '#include <lights_fragment_maps>\n irradiance+=vBake; iblIrradiance=vec3(0.); radiance*=clamp(dot(vBake,vec3(.4))*.55,.03,1.);')
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
        vec3 wn=inverseTransformDirection(normal,viewMatrix);
        if(vWP.y<WL && inRect(poolUV(vWP.xz))>.5){ float d=WL-vWP.y; vec3 T=exp(-ABSORB*d*1.4); reflectedLight.directDiffuse*=mix(vec3(1.),caustic(vWP),smoothstep(0.,.3,d))*T; reflectedLight.indirectDiffuse*=T; reflectedLight.directSpecular*=.2; }
        else if(uShimmer>.5){ vec3 r=vec3(-SUN.x,SUN.y,-SUN.z); float f=dot(wn,r); if(f>0.){ vec2 e=vWP.xz-r.xz/r.y*(vWP.y-WL); vec2 q=poolUV(e); float k=inRect(q); if(k>0.){ float far=(vWP.y-WL); vec2 w=(texture(tSurf,q).gb)*min(far,3.)*.05; float c=max(texture(tCaustic,q+w).r-.42,0.); reflectedLight.directDiffuse+=diffuseColor.rgb*SUN_E*.3183*f*.13*c*smoothstep(.4,1.5,far); } } }`);
  }; mat.customProgramCacheKey = () => 'lido' + (o.sway ? 1 : 0); return mat;
}
export function makeMaterials(T) {
  const S = (t, rough, o = {}, io) => inject(new THREE.MeshStandardMaterial({ ...(t && { map: t[0], normalMap: t[1] }), roughness: rough, vertexColors: true, shadowSide: THREE.DoubleSide, ...o }), io);
  return {
    stucco: S(T.stucco, .92), plaster: S(T.plaster, .9), parquet: S(T.parquet, .42), checker: S(T.checker, .22), deck: S(T.deck, .74), coping: S(T.coping, .55), grass: S(T.grass, .95), hedge: S(T.hedge, .85),
    wood: S(T.wood, .52), cloth: S(T.cloth, .95, { side: THREE.DoubleSide }), paint: S(null, .5), metal: S(null, .26, { metalness: .9 }), leaf: S(null, .55, { side: THREE.DoubleSide, color: new THREE.Color(.13, .22, .07) }, { sway: 1 }), far: S(T.grass, 1), toy: S(null, .3),
    glow: new THREE.MeshBasicMaterial({ color: new THREE.Color(5, 5, 5), vertexColors: true, toneMapped: false }),
  };
}
export function glassMaterial(cube) {
  return new THREE.ShaderMaterial({
    uniforms: { ...VIEW, tSky: { value: cube }, uCam: U.uCam }, transparent: true, depthTest: false, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, toneMapped: false,
    vertexShader: 'varying vec3 vP,vN; void main(){ vec4 p=modelMatrix*vec4(position,1.); vP=p.xyz; vN=mat3(modelMatrix)*normal; gl_Position=projectionMatrix*viewMatrix*p; }',
    fragmentShader: DEPTH_GLSL + 'varying vec3 vP,vN; uniform vec3 uCam; uniform samplerCube tSky; void main(){ depthDiscard(); vec3 V=normalize(uCam-vP),n=normalize(vN); if(dot(n,V)<0.) n=-n; float F=.05+.9*pow(1.-dot(n,V),5.); vec3 R=reflect(-V,n); vec3 e=min(texture(tSky,R).rgb,vec3(3.)); if(uCam.z<-.1) e=vec3(.32,.24,.17); gl_FragColor=vec4(e*F,F*.6+.03); }',
  });
}

export class Frame {
  constructor(r, scene, over, cam) {
    Object.assign(this, { r, scene, over, cam }); this.mirror = new THREE.PerspectiveCamera(); this.refl = { tRefl: { value: null }, uReflVP: { value: new THREE.Matrix4() } };
    this.copy = quadMat({ ...VIEW, uCam: U.uCam }, DEPTH_GLSL + `varying vec2 vUv; uniform vec3 uCam; uniform float uUnder; void main(){ vec3 c=texelFetch(tScene,ivec2(gl_FragCoord.xy),0).rgb; if(uUnder>.5){ float d=min(distance(worldAt(vUv),uCam),30.); vec3 T=exp(-vec3(.36,.075,.05)*d); c=c*T+vec3(.035,.34,.40)*(1.-T)*.62; } gl_FragColor=vec4(min(c,60.),1.); }`);
    this.down = quadMat({ t: { value: null } }, 'varying vec2 vUv; uniform sampler2D t; void main(){ vec2 e=1.5/vec2(textureSize(t,0)); vec3 c=vec3(0); for(int i=0;i<4;i++){ vec3 s=texture(t,vUv+e*vec2(float(i&1)*2.-1.,float(i>>1)*2.-1.)).rgb; float l=max(s.r,max(s.g,s.b)); c+=min(s,20.)*smoothstep(2.4,5.,l)/(1.+l*.12); } gl_FragColor=vec4(c*.25,1.); }');
    this.blur = quadMat({ t: { value: null }, d: { value: new THREE.Vector2() } }, 'varying vec2 vUv; uniform sampler2D t; uniform vec2 d; void main(){ vec3 c=vec3(0); float w=0.; for(int i=-6;i<=6;i++){ float g=exp(-float(i*i)*.09); c+=texture(t,vUv+d*float(i)*1.4).rgb*g; w+=g; } gl_FragColor=vec4(c/w,1.); }');
    this.final = quadMat({ t: { value: null }, b: { value: null }, uB: { value: 0 }, uTime: U.uTime, uUnder: VIEW.uUnder, uFade: { value: 0 } }, `varying vec2 vUv; uniform sampler2D t,b; uniform float uB,uTime,uUnder,uFade;
      vec3 aces(vec3 v){ v=mat3(.59719,.076,.0284,.35458,.90834,.13383,.04823,.01566,.83777)*v; v=(v*(v+.0245786)-.000090537)/(v*(.983729*v+.4329510)+.238081); return clamp(mat3(1.60475,-.10208,-.00327,-.53108,1.10813,-.07276,-.07367,-.00605,1.07602)*v,0.,1.); }
      void main(){ vec2 uv=vUv; if(uUnder>.5) uv=clamp(uv+.0022*vec2(sin(uv.y*17.+uTime*1.7),cos(uv.x*15.+uTime*1.4)),.001,.999); vec3 c=texture(t,uv).rgb+texture(b,uv).rgb*uB; vec2 q=uv-.5; c*=1.-.42*dot(q,q); c=aces(c*.92); c=mix(c*12.92,1.055*pow(c,vec3(1./2.4))-.055,step(.0031308,c)); c+=(fract(sin(dot(gl_FragCoord.xy,vec2(12.9898,78.233)))*43758.5453)-.5)/255.; gl_FragColor=vec4(c*(1.-uFade),1.); }`);
    this.box = new THREE.Box3(new THREE.Vector3(POOL.x0, WL - .1, POOL.z0), new THREE.Vector3(POOL.x1, WL + .1, POOL.z1)); this.fr = new THREE.Frustum(); this.q = 2;
  }
  resize(w, h, q, scale) {
    const r = this.r; this.q = q; const dpr = Math.min(devicePixelRatio || 1, [1, 1, 1.5][q]) * scale; r.setPixelRatio(1); const W = Math.max(2, Math.round(w * dpr)), H = Math.max(2, Math.round(h * dpr)); r.setSize(W, H, false);
    for (const k of ['A', 'B', 'R', 'b1', 'b2']) { this[k]?.depthTexture?.dispose(); this[k]?.dispose(); }
    const hf = { type: THREE.HalfFloatType }; this.A = new THREE.WebGLRenderTarget(W, H, { ...hf, samples: [0, 2, 4][q], depthTexture: new THREE.DepthTexture(W, H, THREE.UnsignedIntType) }); this.B = new THREE.WebGLRenderTarget(W, H, { ...hf, depthBuffer: false });
    const s = [.35, .5, .6][q]; this.R = new THREE.WebGLRenderTarget(Math.ceil(W * s), Math.ceil(H * s), hf); const bw = Math.ceil(W / 4), bh = Math.ceil(H / 4); this.b1 = new THREE.WebGLRenderTarget(bw, bh, { ...hf, depthBuffer: false }); this.b2 = this.b1.clone();
    VIEW.tScene.value = this.A.texture; VIEW.tDepth.value = this.A.depthTexture; this.refl.tRefl.value = this.R.texture; this.final.uniforms.t.value = this.B.texture; this.final.uniforms.b.value = this.b1.texture; this.final.uniforms.uB.value = q ? .1 : 0; this.cam.aspect = w / h; this.cam.updateProjectionMatrix();
  }
  render(surfaceY) {
    const { r, cam, mirror } = this; cam.updateMatrixWorld(); const p = cam.position, under = p.y < surfaceY; U.uCam.value.copy(p); VIEW.uUnder.value = under ? 1 : 0;
    VIEW.uVP.value.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse); VIEW.uIVP.value.copy(VIEW.uVP.value).invert(); this.fr.setFromProjectionMatrix(VIEW.uVP.value);
    if (!under && this.fr.intersectsBox(this.box)) {
      const e = cam.matrixWorld.elements, f = new THREE.Vector3(-e[8], e[9], -e[10]); mirror.position.set(p.x, 2 * WL - p.y, p.z); mirror.up.set(e[4], -e[5], e[6]); mirror.lookAt(p.x + f.x, mirror.position.y + f.y, p.z + f.z); mirror.updateMatrixWorld(); mirror.projectionMatrix.copy(cam.projectionMatrix);
      this.refl.uReflVP.value.set(.5, 0, 0, .5, 0, .5, 0, .5, 0, 0, .5, .5, 0, 0, 0, 1).multiply(mirror.projectionMatrix).multiply(mirror.matrixWorldInverse);
      const pl = new THREE.Plane(new THREE.Vector3(0, 1, 0), -WL).applyMatrix4(mirror.matrixWorldInverse), c = new THREE.Vector4(pl.normal.x, pl.normal.y, pl.normal.z, pl.constant), P = mirror.projectionMatrix.elements; // clip everything below the water
      const q = new THREE.Vector4((Math.sign(c.x) + P[8]) / P[0], (Math.sign(c.y) + P[9]) / P[5], -1, (1 + P[10]) / P[14]); c.multiplyScalar(2 / c.dot(q)); P[2] = c.x; P[6] = c.y; P[10] = c.z + 1; P[14] = c.w; mirror.projectionMatrixInverse.copy(mirror.projectionMatrix).invert();
      r.setRenderTarget(this.R); r.clear(); r.render(this.scene, mirror);
    }
    r.setRenderTarget(this.A); r.clear(); r.render(this.scene, cam);
    pass(r, this.copy, this.B); r.render(this.over, cam);
    if (this.q) { this.down.uniforms.t.value = this.B.texture; pass(r, this.down, this.b1); const u = this.blur.uniforms; for (let i = 1; i < 3; i++) { u.t.value = this.b1.texture; u.d.value.set(i / this.b1.width, 0); pass(r, this.blur, this.b2); u.t.value = this.b2.texture; u.d.value.set(0, i / this.b1.height); pass(r, this.blur, this.b1); } }
    pass(r, this.final, null);
  }
}
