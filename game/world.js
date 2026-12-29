// Maré Baixa — cenário: praia, mar, céu, vila e vegetação (tudo procedural)
import * as THREE from 'three';
import { AS, realPerson, netMat } from './assets.js';
import { makeCrab, makeClam } from './animals.js';
import { SWASH, WIND, WIND_APPLY, TRANSLUZ, AR, RIP } from './efeitos.js';

/* ---------- utilidades ---------- */
let seed = 7;
export const rnd = () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };
export const rr = (a, b) => a + rnd() * (b - a);
export const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
export const lerp = (a, b, t) => a + (b - a) * t;
export const sstep = (a, b, v) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };
const hash = (x, y) => { const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return s - Math.floor(s); };
const noise = (x, y) => {
  const i = Math.floor(x), j = Math.floor(y), f = x - i, g = y - j;
  const u = f * f * (3 - 2 * f), v = g * g * (3 - 2 * g);
  return lerp(lerp(hash(i, j), hash(i + 1, j), u), lerp(hash(i, j + 1), hash(i + 1, j + 1), u), v);
};

/* ---------- relevo ---------- */
// O mar fica em -z. "d" é a distância até a linha média da água (positivo = terra).
export const coast = x => -110 * (1 - Math.exp(-x * x / 92000)) + 3 * Math.sin(x * 0.045);
export const COROA = { x: 20, z: -100 };
// Trilha estreita que liga a praia (d≈21) à rua da vila (d≈47)
export const pathX = d => 2.4 * Math.sin((d - 20) * .16);
export function walkable(x, z) {
  const d = z - coast(x);
  if (d < 23) return true;
  if (d < 48) return Math.abs(x - pathX(d)) < 1.5;
  return Math.abs(x) < 57 && d < 101;
}
export function heightAt(x, z) {
  const d = z - coast(x);
  let h;
  if (d < -25) h = Math.max(-7, -1.1 + (d + 25) * 0.05);
  else if (d < 0) h = -1.1 * -d / 25;
  else if (d < 14) h = 1.4 * sstep(-2, 14, d) - 0.042 * (1 - d / 14);
  else h = 1.4 + 0.9 * sstep(14, 28, d);
  h += (noise(x * .35, z * .35) - .5) * .1 * sstep(-30, -4, d);
  const vila = sstep(44, 49, d) * (1 - sstep(104, 112, d)) * (1 - sstep(62, 80, Math.abs(x)));
  h += (noise(x * .13, z * .13) - .3) * 1.1 * sstep(15, 24, d) * (1 - vila) * (1 - sstep(24, 32, d) * .4);
  if (d > 112) h += Math.min((d - 112) * .16, 20) * (.55 + noise(x * .018, z * .018) * .9);
  const e = Math.exp(-(((x - COROA.x) / 48) ** 2) - (((z - COROA.z) / 13) ** 2));
  return lerp(h, 1.05, sstep(.12, .85, e));
}

/* ---------- construtor de malhas com cor por vértice ---------- */
class Builder {
  p = []; c = []; w = [];
  tri(a, b, c, col, w = [0, 0, 0]) { this.p.push(...a, ...b, ...c); for (let i = 0; i < 3; i++) this.c.push(col.r, col.g, col.b); this.w.push(...w); }
  quad(a, b, c, d, col, w = 0) { const k = [w, w, w]; this.tri(a, b, c, col, k); this.tri(a, c, d, col, k); }
  build(up = 0) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3));
    g.setAttribute('sw', new THREE.Float32BufferAttribute(this.w, 1));
    g.computeVertexNormals();
    if (up) { const n = g.attributes.normal; for (let i = 0; i < n.count; i++) { const v = new THREE.Vector3().fromBufferAttribute(n, i); if (v.y < 0) v.negate(); v.lerp(new THREE.Vector3(0, 1, 0), up).normalize(); n.setXYZ(i, v.x, v.y, v.z); } }
    return g;
  }
}
const C = h => new THREE.Color(h);
export const std = (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: .85, ...o });
export const mesh = (g, m, x = 0, y = 0, z = 0) => { const o = new THREE.Mesh(g, typeof m === 'object' ? m : std(m)); o.position.set(x, y, z); o.castShadow = o.receiveShadow = true; return o; };
export const box = (w, h, d, m, x, y, z) => mesh(new THREE.BoxGeometry(w, h, d), m, x, y, z);
export const cyl = (a, b, h, m, x, y, z, s = 12) => mesh(new THREE.CylinderGeometry(a, b, h, s), m, x, y, z);
export const ball = (r, m, x, y, z) => mesh(new THREE.SphereGeometry(r, 18, 14), m, x, y, z);

export const U = { time: { value: 0 }, tide: { value: 0 }, sun: { value: new THREE.Vector3(0, 1, 0) }, sunCol: { value: C('#fff') }, zen: { value: C('#3f78c4') }, hor: { value: C('#bcd6e8') }, day: { value: 1 }, sky: { value: null }, rip: { value: RIP }, hmap: { value: null } };

const NOISE = `
float h2(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float n2(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h2(i),h2(i+vec2(1,0)),f.x),mix(h2(i+vec2(0,1)),h2(i+vec2(1,1)),f.x),f.y);}
float f2(vec2 p){float s=0.,a=.5;for(int i=0;i<4;i++){s+=a*n2(p);p=p*2.03+7.1;a*=.5;}return s;}
`;

// renda de espuma: paredes finas entre bolhas (diferença entre as duas células mais próximas)
const LACE = `
float lace(vec2 p,float w){p+=.5*vec2(n2(p*1.3),n2(p*1.3+7.));vec2 i=floor(p),f=fract(p);float a=9.,b=9.;for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){vec2 o=vec2(x,y),c=i+o;vec2 r=o+vec2(h2(c),h2(c+17.3))-f;float d=dot(r,r);if(d<a){b=a;a=d;}else if(d<b)b=d;}
float q=sqrt(b)-sqrt(a);return 1.-smoothstep(w*.18,w*.62,q+.16*n2(p*6.));}
// manchas grandes decidem onde há espuma; a renda fina só aparece dentro delas
float espuma(vec2 p,float forca){float m=f2(p*vec2(.55,.9)+3.);float k=smoothstep(.62-.32*forca,.78-.1*forca,m+.12*n2(p*4.));if(k<.01)return 0.;return k*clamp(lace(p*3.1,.55+.5*k)*.75+lace(p*7.3+4.,.8)*.4*k,0.,1.);}
`;
// onda chegando na praia: período fixo, velocidade raiz(g·h) e altura limitada pelo fundo. x altura, y inclinação, z quebra
const BORE = `
vec3 bore(float h,float x){h=max(h,.004);float c=sqrt(9.81*h),tr=2.*sqrt(h/9.81)/.047,f=fract(wPh(x,uTime+tr));
float lim=.5*h,H=min(.11,lim)*(1.-smoothstep(.45,1.35,h)),fr=1.-f,at=exp(-f/.13),fe=exp(-fr/.035),p=max(at,fe);
float dp=(at>fe?-at/.13:fe/.035)*smoothstep(0.,.045,f)*smoothstep(0.,.03,fr);return vec3(H*p,clamp(H*dp/(c*7.),-1.2,1.2),(1.-smoothstep(.16,.34,h))*max(fe,exp(-f*7./1.1)));}
`;

/* ---------- areia ---------- */
function terrain() {
  const nx = 270, nz = 230, pos = [], col = [], idx = [];
  const dry = C('#f0e2c6'), wet = C('#c3ad8a'), green = C('#5d6f35'), dirt = C('#dccaa6'), hill = C('#3e5a2c'), t = new THREE.Color();
  for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) {
    const u = i / nx * 2 - 1, v = j / nz * 2 - 1;
    const x = 150 * u + 900 * u ** 5, z = -10 + 110 * v + 260 * v ** 5, d = z - coast(x), y = heightAt(x, z);
    pos.push(x, y, z);
    t.copy(wet).lerp(dry, sstep(-6, 5, d));
    const inV = Math.abs(x) < 66 && d > 47 && d < 104, n = noise(x * .3, z * .3);
    if (inV) t.lerp(dirt, .7).lerp(green, sstep(.62, .85, n) * .55);
    else t.lerp(green, sstep(19, 30, d + n * 9 - 4) * .85).lerp(hill, sstep(108, 128, d));
    if (Math.hypot((x - COROA.x) / 3, z - COROA.z) < 20) t.copy(dry);
    col.push(t.r, t.g, t.b);
    if (i < nx && j < nz) { const a = j * (nx + 1) + i; idx.push(a, a + nx + 1, a + 1, a + 1, a + nx + 1, a + nx + 2); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(idx); g.computeVertexNormals();
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .95 });
  m.onBeforeCompile = s => {
    s.uniforms.uTide = U.tide; s.uniforms.uTime = U.time; s.uniforms.tSky = U.sky; s.uniforms.uDay = U.day; s.uniforms.tSand = { value: AS.sand }; s.uniforms.tSandN = { value: AS.sandN }; s.uniforms.tCob = { value: AS.cobble }; s.uniforms.tCobN = { value: AS.cobbleN };
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vW;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvW=position;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
varying vec3 vW;uniform float uTide,uTime,uDay;uniform samplerCube tSky;uniform sampler2D tSand,tSandN,tCob,tCobN;float gWet,gPav,gRua,gFilm,gFoam;${NOISE}${SWASH}${LACE}
float coastf(float x){return -110.*(1.-exp(-x*x/92000.))+3.*sin(x*.045);}
float sandH(vec2 p,float px){
  float h=n2(p*3.)*.05+n2(p*14.)*.014;
  vec2 q=p*1.3,i=floor(q);float r=h2(i);
  if(r>.5){vec2 o=(fract(q)-.5)-(vec2(h2(i+3.),h2(i+9.))-.5)*.35;float a=(h2(i+5.)-.5)*1.3+(r>.85?1.5:0.);o=mat2(cos(a),-sin(a),sin(a),cos(a))*o;
    float w=o.x>.02?.075:.058;float e=length(vec2(max(abs(o.x)-.11,0.),o.y)/w);
    h+=(-.03*(1.-smoothstep(.55,1.05,e))+.007*smoothstep(.9,1.2,e)*(1.-smoothstep(1.2,1.9,e)))*step(uTide+.22,vW.y);}
  float d=p.y-coastf(p.x);
  float tr=min(abs(d-5.2),abs(d-6.9));
  h-=(1.-smoothstep(.1,.16+px,tr))*(.022+.018*smoothstep(.4,.6,abs(fract(p.x*4.)*2.-1.))*(1.-smoothstep(.02,.07,px)))*(1.-smoothstep(.05,.2,px));
  return h;}`)
      .replace('#include <color_fragment>', `#include <color_fragment>
gWet=1.-smoothstep(uTide+.08,uTide+.34,vW.y+n2(vW.xz*.6)*.12);gFilm=0.;gFoam=0.;
if(vW.y<uTide+.2&&vW.y>uTide-.14){ // lâmina que sobe e desce: guarda há quanto tempo a água saiu de cada ponto
float q=vW.y-uTide+(n2(vW.xz*vec2(.8,1.1))-.5)*.024,p=wPh(vW.x,uTime),n=floor(p),s=p-n,R=wReach(n,vW.x),R0=wReach(n-1.,vW.x),L=R*wUp(s);
float cob=smoothstep(-.001,.004,L-q),sai=.35+.65*pow(clamp(1.-q/R,0.,1.),.588),sai0=.35+.65*pow(clamp(1.-q/R0,0.,1.),.588);
float idade=cob>.5?0.:(s>.35&&q<R)?max(0.,s-sai)*7.:q<R0?(s+1.-sai0)*7.:99.;
gFilm=max(cob,exp(-idade/3.2));gWet=max(gWet,gFilm);
float perto=1.-smoothstep(25.,60.,length(vViewPosition)),borda=exp(-abs(L-q)/(.006+.012*s))*cob*(1.-smoothstep(.55,1.,s));
float rend=(cob>.01||idade<6.)&&q>-.14?espuma(vW.xz+vec2(0.,s*.3),1.-.55*s):0.;
gFoam=clamp(borda*(.5+.5*n2(vW.xz*7.))+rend*cob*(1.-.6*s)*.85+rend*exp(-idade/1.3)*(1.-cob)*.5,0.,1.)*mix(.7,1.,perto)*smoothstep(-.14,-.05,q);gFilm*=smoothstep(-.07,-.01,q);}
if(vW.y<uTide+.3&&vW.y>uTide-.02){float poca=smoothstep(.53,.62,f2(vW.xz*vec2(.13,.3)+5.))*(1.-smoothstep(uTide+.1,uTide+.3,vW.y))*smoothstep(uTide-.02,uTide+.03,vW.y);gFilm=max(gFilm,poca*.9);} // poças rasas que a maré deixa
diffuseColor.rgb*=mix(1.,.56,gWet)*(.9+.2*n2(vW.xz*30.)*(1.-smoothstep(5.,30.,length(vViewPosition))));
diffuseColor.rgb*=.93+.14*f2(vW.xz*.4);
{vec3 a=texture2D(tSand,vW.xz*.42).rgb,b=texture2D(tSand,vW.zx*.13+.37).rgb;float l=dot(a,vec3(.33)),m=dot(b,vec3(.33)),k=1.-smoothstep(8.,45.,length(vViewPosition));vec3 av=textureLod(tSand,vec2(.5),9.).rgb;float q=dot(av,vec3(.33));diffuseColor.rgb*=mix(1.,l/q,.85*k+.1)*mix(1.,m/q,.5);}
float dd=vW.z-coastf(vW.x),ax=abs(vW.x);gPav=0.;gRua=0.;
{float px=2.4*sin((dd-20.)*.16),e=abs(vW.x-px)+(n2(vW.xz*1.7)-.5)*.7;
float tr=(1.-smoothstep(1.,1.75,e))*smoothstep(17.,22.,dd)*(1.-smoothstep(49.,50.,dd));
diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.62,.5,.35)*(.45+.55*dot(texture2D(tSand,vW.xz*.55).rgb,vec3(.33))/dot(textureLod(tSand,vec2(.5),9.).rgb,vec3(.33)))*(.8+.35*f2(vW.xz*1.3)),tr*.9);
float belt=smoothstep(22.,26.,dd)*(1.-smoothstep(46.,49.,dd))*(1.-tr);diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.13,.13,.055)*(.7+.7*n2(vW.xz*5.)),belt*.8);
float rua=step(49.5,dd)*step(dd,55.5)*step(ax,60.),pr=step(55.8,dd)*step(dd,80.)*step(ax,19.),meio=max(step(55.5,dd)*step(dd,55.8)*step(ax,60.),step(19.,ax)*step(ax,19.3)*step(55.8,dd)*step(dd,80.));
if(rua>.5){diffuseColor.rgb=texture2D(tCob,vW.xz*.4).rgb*1.15*(.85+.3*n2(vW.xz*.5));gPav=1.;gRua=1.;}
if(pr>.5){vec2 q=vec2(vW.x,dd-67.);float w=sin(q.x*1.6)*.34,b=smoothstep(.46,.54,abs(fract((q.y+w)*.5)-.5)*2.);float ring=step(6.6,length(q))*step(length(q),7.);
float edge=max(step(18.2,ax),max(step(dd,56.6),step(79.2,dd)));vec3 st=mix(vec3(.72,.68,.60),vec3(.17,.17,.18),max(b*step(7.,length(q))*(1.-edge),ring));
vec2 k=vW.xz*13.;vec2 kc=fract(k+.35*n2(k*.4));float jt=smoothstep(0.,.13,kc.x)*smoothstep(1.,.87,kc.x)*smoothstep(0.,.13,kc.y)*smoothstep(1.,.87,kc.y);float far=smoothstep(5.,22.,length(vViewPosition));st*=(.84+.26*h2(floor(k+.35*n2(k*.4))))*mix(mix(.6,1.,jt),.92,far);st*=.86+.22*f2(vW.xz*.9);diffuseColor.rgb=st;gPav=1.;}
if(meio>.5){diffuseColor.rgb=vec3(.7,.68,.62);gPav=1.;}}
diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.88,.9,.88),gFoam*.9);
if(vW.y<uTide){float k=smoothstep(0.,.9,uTide-vW.y);diffuseColor.rgb+=vec3(.07,.09,.06)*pow(1.-abs(n2(vW.xz*2.3+uTime*.35)-n2(vW.xz*2.9-uTime*.3+9.)),9.)*(1.-k)*smoothstep(0.,.15,uTide-vW.y);}`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor=mix(mix(.96,.42,gWet),.9,gFoam);')
      .replace('#include <opaque_fragment>', `{vec3 Ns=normalize(mix(normal,(viewMatrix*vec4(0.,1.,0.,0.)).xyz,.45+.5*gFilm)),Vs=normalize(vViewPosition);vec3 Rs=inverseTransformDirection(reflect(-Vs,Ns),viewMatrix);Rs.y=abs(Rs.y);
float Fs=.02+.98*pow(1.-clamp(dot(Ns,Vs),0.,1.),5.),esp=max(gFilm,gWet*.28)*(1.-gFoam)*(1.-gPav);
outgoingLight=mix(outgoingLight,textureLod(tSky,Rs,mix(4.5,.6,gFilm)).rgb,clamp(Fs*1.25,0.,1.)*esp);}
#include <opaque_fragment>`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
{float kd=1.-smoothstep(10.,40.,length(vViewPosition));vec3 tn=(gRua>.5?texture2D(tCobN,vW.xz*.4).xyz:texture2D(tSandN,vW.xz*.42).xyz)*2.-1.;tn.xy*=kd*(gRua>.5?1.1:.9*(1.-gPav)*(1.-gWet*.6));vec3 wn=normalize(vec3(tn.x,tn.z,-tn.y));vec3 up=(viewMatrix*vec4(0.,1.,0.,0.)).xyz;normal=normalize(normal+(viewMatrix*vec4(wn,0.)).xyz-up);}
{float hk=(1.-smoothstep(9.,38.,length(vViewPosition)))*(1.-gWet*.55)*(1.-gFilm*.85)*(1.-gPav*.9);vec2 fw=fwidth(vW.xz);float px=length(fw);hk*=1.-smoothstep(.04,.16,px);float H=hk>.004?sandH(vW.xz,px):0.;
vec3 sx=dFdx(-vViewPosition),sy=dFdy(-vViewPosition),R1=cross(sy,normal),R2=cross(normal,sx);float dt=dot(sx,R1);
normal=normalize(abs(dt)*normal-sign(dt)*hk*(dFdx(H)*R1+dFdy(H)*R2));}`);
  };
  const o = new THREE.Mesh(g, m); o.receiveShadow = true; o.frustumCulled = false; return o;
}

/* ---------- mar ---------- */
function water() {
  const nx = 260, nz = 210, pos = [], hs = [], idx = [];
  for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) {
    const u = i / nx * 2 - 1, v = j / nz, x = 150 * u + 2100 * u ** 5, z = 22 - 170 * v - 2100 * v ** 6;
    pos.push(x, 0, z); hs.push(heightAt(x, z));
    if (i < nx && j < nz) { const a = j * (nx + 1) + i; idx.push(a, a + 1, a + nx + 1, a + 1, a + nx + 2, a + nx + 1); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('aH', new THREE.Float32BufferAttribute(hs, 1)); g.setIndex(idx);
  // relevo em textura: a profundidade passa a ser lida por pixel, sem os dentes da malha
  const B = [-150, -215, 300, 260], tw = 1024, th = 640, hd = new Uint16Array(tw * th); for (let j = 0; j < th; j++) for (let i = 0; i < tw; i++) hd[j * tw + i] = THREE.DataUtils.toHalfFloat(heightAt(B[0] + (i + .5) / tw * B[2], B[1] + (j + .5) / th * B[3]));
  const hm = new THREE.DataTexture(hd, tw, th, THREE.RedFormat, THREE.HalfFloatType); hm.minFilter = hm.magFilter = THREE.LinearFilter; hm.needsUpdate = true; U.hmap.value = hm;
  const m = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide,
    uniforms: { uTime: U.time, uTide: U.tide, uSun: U.sun, uSunCol: U.sunCol, uZen: U.zen, uHor: U.hor, uDay: U.day, tSky: U.sky, uRip: U.rip, tH: U.hmap },
    vertexShader: `attribute float aH;varying float vH;varying vec3 vP;uniform float uTime,uTide;${NOISE}${SWASH}${BORE}
void main(){vec3 p=position;float dep=uTide-aH,k=smoothstep(.5,2.6,dep);
p.y=uTide+k*(.09*sin(p.x*.5+p.z*.35+uTime*1.2)+.06*sin(p.z*.9-p.x*.2+uTime*1.7))+bore(dep,p.x).x;
vH=aH;vP=p;gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);}`,
    fragmentShader: `varying float vH;varying vec3 vP;uniform float uTime,uTide,uDay;uniform vec3 uSun,uSunCol,uZen,uHor;uniform samplerCube tSky;uniform sampler2D tH;uniform vec4 uRip[8];${NOISE}${SWASH}${BORE}${LACE}
float wv(vec2 p){return f2(p*vec2(.55,1.1)+vec2(uTime*.12,uTime*.42))+.45*n2(p*vec2(1.7,3.1)+vec2(-uTime*.3,uTime*.8))+.14*n2(p*7.+uTime);}
void main(){vec2 hu=(vP.xz-vec2(${B[0]}.,${B[1]}.))/vec2(${B[2]}.,${B[3]}.),hb=step(abs(hu-.5),vec2(.499));float dentro=hb.x*hb.y;
float H=mix(vH,texture2D(tH,hu).r,dentro),dep=vP.y-H;if(dep<0.)discard;float fundo=max(uTide-H,0.);
vec3 V=cameraPosition-vP;float dist=length(V);V/=dist;
float e=.06+dist*.006;float a=wv(vP.xz),b=wv(vP.xz+vec2(e,0)),c=wv(vP.xz+vec2(0,e));
float amp=.21*smoothstep(0.,.8,dep)/(1.+dist*.012);vec2 g=vec2(a-b,a-c)/e*amp;
{float mk=(1.-smoothstep(8.,40.,dist))*smoothstep(.02,.4,dep);if(mk>0.){vec2 q=vP.xz*6.+vec2(uTime*.5,uTime*1.1),k=vP.zx*11.-vec2(uTime*1.3,uTime*.4);float o=n2(q),u=n2(k);g+=mk*vec2(.16*(o-n2(q+vec2(.25,0.)))+.12*(u-n2(k+vec2(0.,.25))),.16*(o-n2(q+vec2(0.,.25)))+.12*(u-n2(k+vec2(.25,0.))))*2.4;}}
vec3 br=bore(fundo,vP.x);g.y+=br.y*(1.-smoothstep(60.,140.,dist));
float anel=0.;if(dist<45.)for(int i=0;i<8;i++){vec4 r=uRip[i];float t=uTime-r.z;if(t<3.2){vec2 q=vP.xz-r.xy;float l=length(q)+.001,f=l-t*.85;float k=cos(f*17.)*exp(-f*f*(9./(1.+t*2.)))*exp(-t*1.3)*r.w*smoothstep(0.,.06,dep);g+=q/l*k*.5;anel+=k;}}
vec3 N=normalize(vec3(g.x,1.,g.y));
// Beer-Lambert: cada cor se apaga no seu ritmo, no caminho do sol até o fundo e do fundo até o olho
float cv=max(V.y,.02),dentroAgua=1./sqrt(1.-(1.-cv*cv)/1.777);float d=fundo*(dentroAgua+.85);
vec3 T=exp(-d*vec3(.95,.175,.20));float patchy=f2(vP.xz*vec2(.02,.05)+3.);
vec3 agua=mix(vec3(.035,.30,.30),vec3(.010,.115,.215),smoothstep(1.2,5.,fundo+patchy*2.2-.9));agua*=mix(1.,.72,smoothstep(.5,.66,patchy)*smoothstep(.9,2.,fundo));
vec3 areia=vec3(.40,.34,.24);float luz=.10+.90*uDay;
float A=1.-T.r;vec3 col=(areia*(T-T.r)+agua*(1.-T))*luz/max(A,.004);
col+=vec3(.03,.10,.08)*(a-.55)*uDay*smoothstep(.2,1.,fundo);
// reflexo: a sonda do céu cobre tudo e o Fresnel pesa contra a cor de dentro
vec3 R=reflect(-V,N);R.y=abs(R.y)+.01;float F=.02+.98*pow(1.-clamp(dot(N,V)+.05+.09*smoothstep(10.,220.,dist),0.,1.),5.);F*=smoothstep(0.,.05,dep);
vec3 ceu=textureLod(tSky,R,2.4+1.4*smoothstep(4.,90.,dist)).rgb;
vec3 S=normalize(uSun);float lp=1.-smoothstep(5.,40.,dist),sp=pow(max(dot(R,S),0.),mix(110.,260.,lp));
if(lp>0.&&sp>.004){vec2 c=vP.xz*9.+g*5.;float fi=pow(1.-abs(n2(c+vec2(uTime*.9,0.))-n2(c.yx*1.35-vec2(0.,uTime*1.2))),26.);sp*=mix(1.,fi*smoothstep(.25,.7,n2(vP.xz*23.+uTime*2.5)),lp);} // de perto o brilho se parte em fios e faíscas
float X=1.-(1.-A)*(1.-F);col=(col*A*(1.-F)+ceu*F)/max(X,.004)+uSunCol*sp*1.7*step(0.,S.y);
// espuma: nasce onde a onda quebra por falta de fundo e se desfaz atrás dela
float fn=n2(vP.xz*3.+uTime*.4)*.6+n2(vP.xz*9.-uTime*.3)*.4,foam=0.;
if(fundo<1.6&&dist<160.){if(br.z>.01)foam=br.z*(.3*smoothstep(.3,.7,fn)+espuma(vP.xz+vec2(0.,uTime*.06),.6+.4*br.z));if(fundo<.4)foam+=espuma(vP.xz*.8+9.,.35)*(1.-smoothstep(.02,.4,fundo))*.5;}
foam+=smoothstep(.9,1.08,a)*.3*smoothstep(1.5,3.,dep)*(1.-smoothstep(60.,200.,dist));
foam+=smoothstep(.15,1.2,anel)*.36;foam=clamp(foam,0.,1.)*smoothstep(0.,.03,dep);col*=1.-.35*clamp(-anel,0.,1.);col=mix(col,vec3(.9,.93,.92)*(.14+.86*uDay),foam*.88);
float al=max(X,foam*.92);
vec3 ar=${AR.replace('DIST', 'dist')};col=col*ar+uHor*(1.-ar);
gl_FragColor=vec4(col,al);
#include <tonemapping_fragment>
#include <colorspace_fragment>
}`});
  const o = new THREE.Mesh(g, m); o.frustumCulled = false; o.renderOrder = 2; return o;
}

/* ---------- céu ---------- */
export function sky(sonda) {
  const m = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false,
    uniforms: { uTime: U.time, uSun: U.sun, uSunCol: U.sunCol, uZen: U.zen, uHor: U.hor, uDay: U.day, uDisco: { value: sonda ? 0 : 1 } },
    vertexShader: 'varying vec3 vD;void main(){vD=position;gl_Position=projectionMatrix*vec4(mat3(viewMatrix)*position,1.);gl_Position.z=gl_Position.w*.99999;}',
    fragmentShader: `varying vec3 vD;uniform float uTime,uDay,uDisco;uniform vec3 uSun,uSunCol,uZen,uHor;${NOISE}
float h3(vec3 p){p=fract(p*.3183+.1);p*=17.;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}
float n3(vec3 x){vec3 i=floor(x),f=fract(x);f=f*f*(3.-2.*f);
return mix(mix(mix(h3(i),h3(i+vec3(1,0,0)),f.x),mix(h3(i+vec3(0,1,0)),h3(i+vec3(1,1,0)),f.x),f.y),mix(mix(h3(i+vec3(0,0,1)),h3(i+vec3(1,0,1)),f.x),mix(h3(i+vec3(0,1,1)),h3(i+vec3(1,1,1)),f.x),f.y),f.z);}
float f3(vec3 p){float s=0.,a=.5;for(int i=0;i<5;i++){s+=a*n3(p);p=p*2.05+3.7;a*=.5;}return s;}
void main(){vec3 d=normalize(vD);float y=max(d.y,0.);vec3 S=normalize(uSun);
vec3 col=mix(uHor,uZen,pow(smoothstep(0.,.75,y),.6));float sd=max(dot(d,S),0.);
col+=uSunCol*(pow(sd,14.)*.16+pow(sd,160.)*.6);col+=uSunCol*smoothstep(.9993,.9997,sd)*5.*uDisco;
if(d.y>-.02){
vec2 q=d.xz/(d.y+.16);float ci=f2(vec2(q.x*.5+q.y*.35,q.y*1.9-q.x*.8)+uTime*.004);ci*=f2(q*.6+4.);
col=mix(col,mix(uHor,vec3(1),.5)*(.12+.88*uDay),smoothstep(.2,.46,ci)*.55*smoothstep(.02,.25,y));
vec3 p=d*vec3(3.4,6.2,3.4)+vec3(uTime*.006,0,uTime*.003);
float th=mix(.40,.72,smoothstep(.03,.62,y));float n=f3(p);float den=smoothstep(th,th+.09,n);
if(den>.001){float l=f3(p+vec3(S.x,S.y*1.4+.35,S.z)*.34);float lit=clamp(.5+(n-l)*4.2-(n-th)*1.5,0.,1.);
vec3 dark=mix(uHor*.42,uZen*.6+vec3(.1),.4)*(.5+.5*uDay),lt=mix(vec3(1.25),uSunCol*1.2,.35)*(.07+1.*uDay);
vec3 cc=mix(dark,lt,smoothstep(.0,.85,lit));cc+=uSunCol*pow(sd,7.)*(1.-den)*.6;
col=mix(col,cc,den*smoothstep(-.01,.05,d.y)*.96);}
vec3 sc=floor(d*190.);float st=step(.9975,h3(sc))*(1.-smoothstep(.12,.42,length(d*190.-sc-.5)))*1.6;col+=st*(1.-smoothstep(.1,.35,uDay))*(1.-den)*.6;}
col=mix(uHor,col,smoothstep(-.01,.07,d.y));
gl_FragColor=vec4(col,1.);
#include <tonemapping_fragment>
#include <colorspace_fragment>
}`});
  const o = new THREE.Mesh(new THREE.SphereGeometry(10, 32, 20), m); o.frustumCulled = false; o.renderOrder = 1; return o;
}

/* ---------- vegetação ---------- */
const leafMat = new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: .7 });
leafMat.onBeforeCompile = s => {
  s.uniforms.uTime = U.time;
  s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float sw;uniform float uTime;' + WIND).replace('#include <begin_vertex>', '#include <begin_vertex>' + WIND_APPLY);
};
// folha de coqueiro e capim desenhados em alta resolução e recortados por transparência
let frondMat, bushMat, grassMat, barkMat, wrackMat;
const swayInto = m => { m.onBeforeCompile = s => { s.uniforms.uTime = U.time; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float sw;uniform float uTime;' + WIND).replace('#include <begin_vertex>', '#include <begin_vertex>' + WIND_APPLY); s.fragmentShader = s.fragmentShader.replace('#include <lights_fragment_end>', TRANSLUZ); if (m.userData.atlas) {
    s.vertexShader = s.vertexShader.replace('#include <uv_vertex>', `#include <uv_vertex>
#ifdef USE_INSTANCING
{float h=fract(sin(instanceMatrix[3][0]*12.98+instanceMatrix[3][2]*78.23)*43758.5+uv2k);vec2 c=vec2(mod(floor(h*4.),2.),floor(floor(h*4.)/2.));vMapUv=(clamp(uv,.02,.98)+c)*.5;vTint=.78+.44*fract(h*7.3);}
#endif`).replace('#include <common>', '#include <common>\nattribute float uv2k;varying float vTint;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vTint;').replace('#include <map_fragment>', '#include <map_fragment>\ndiffuseColor.rgb*=vTint/pow(max(diffuseColor.a,.05),2.2);diffuseColor.rgb=mix(diffuseColor.rgb,diffuseColor.rgb*vec3(.8,1.12,.62),.75);'); } }; return m; };
function initPlants() {
  const frond = canvasTex(512, 1024, (g, W, H) => { // raque no centro, folíolos longos dos dois lados
    g.clearRect(0, 0, W, H); g.lineCap = 'round';
    for (let pass = 0; pass < 2; pass++) for (let i = 0; i < 96; i++) for (const s of [-1, 1]) {
      const t = (i + rnd() * .6) / 96, y = H * (.985 - t * .9), l = W * .485 * Math.pow(Math.sin(Math.PI * (t * .8 + .16)), .7) * rr(.88, 1.04), up = lerp(.35, 1.5, t) * l * .62, x0 = W / 2, x1 = x0 + s * l * Math.cos(t * .75), y1 = y - up * rr(.85, 1.1), cx = x0 + s * l * .55, cy = y - up * .72, w = pass ? 5.5 : 7;
      if (y1 < 4) continue; const gr = g.createLinearGradient(x0, y, x1, y1), L = rr(24, 37), hu = rr(78, 98); gr.addColorStop(0, `hsl(${hu} 42% ${L * .8}%)`); gr.addColorStop(.7, `hsl(${hu} 44% ${L}%)`); gr.addColorStop(1, `hsl(${rnd() < .25 ? 48 : hu - 12} 45% ${L * 1.15}%)`); g.fillStyle = gr;
      g.beginPath(); g.moveTo(x0, y + w * .4); g.quadraticCurveTo(cx, cy + w, x1, y1); g.quadraticCurveTo(cx, cy - w * .8, x0, y - w * .6); g.fill();
      if (pass) { g.strokeStyle = `hsla(70 45% ${L + 16}% / .55)`; g.lineWidth = 1; g.beginPath(); g.moveTo(x0, y); g.quadraticCurveTo(cx, cy, x1, y1); g.stroke(); }
    }
    const rg = g.createLinearGradient(W / 2 - 7, 0, W / 2 + 7, 0); rg.addColorStop(0, '#75742f'); rg.addColorStop(.5, '#b9b364'); rg.addColorStop(1, '#6c6a2c'); g.fillStyle = rg; g.beginPath(); g.moveTo(W / 2 - 8, H); g.lineTo(W / 2 - 1.5, 50); g.lineTo(W / 2 + 1.5, 50); g.lineTo(W / 2 + 8, H); g.fill();
  });
  const grass = canvasTex(512, 512, (g, W) => { for (let i = 0; i < 150; i++) { const x = W * (.5 + (rnd() - .5) * .55), h = W * rr(.35, .97), b = (x / W - .5) * W * .9 + rr(-60, 90), w = rr(2, 4.5), gr = g.createLinearGradient(0, W, 0, W - h), L = rr(22, 42), hu = rr(66, 96); gr.addColorStop(0, `hsl(${hu - 10} 32% ${L * .6}%)`); gr.addColorStop(1, `hsl(${hu - 8} 42% ${L}%)`); g.fillStyle = gr; g.beginPath(); g.moveTo(x - w, W); g.quadraticCurveTo(x - w + b * .15, W - h * .6, x + b, W - h); g.quadraticCurveTo(x + w + b * .15, W - h * .6, x + w, W); g.fill(); } });
  for (const t of [frond, grass]) { t.premultiplyAlpha = true; t.needsUpdate = true; }
  const o = { side: THREE.DoubleSide, alphaTest: .32, alphaToCoverage: true, roughness: .75 }, un = '#include <map_fragment>\ndiffuseColor.rgb/=pow(max(diffuseColor.a,.05),2.2);';
  frondMat = swayInto(new THREE.MeshStandardMaterial({ ...o, map: frond, roughness: .55, emissive: '#2c3d10', emissiveIntensity: .1 })); grassMat = swayInto(new THREE.MeshStandardMaterial({ ...o, map: grass }));
  for (const m of [frondMat, grassMat]) { const f = m.onBeforeCompile; m.onBeforeCompile = s => { f(s); s.fragmentShader = s.fragmentShader.replace('#include <map_fragment>', un); }; }
  bushMat = new THREE.MeshStandardMaterial({ ...o, map: AS.bush, roughness: .85, alphaTest: .4 }); bushMat.userData.atlas = 1; swayInto(bushMat); bushMat.customProgramCacheKey = () => 'bush'; grassMat.customProgramCacheKey = frondMat.customProgramCacheKey = () => 'frond';
  // a sombra usa o mesmo deslocamento, senão ficaria parada embaixo da folha que balança
  for (const m of [frondMat, bushMat, grassMat]) { const d = new THREE.MeshDepthMaterial({ map: m.map, alphaTest: m.alphaTest, side: THREE.DoubleSide }); d.userData.atlas = m.userData.atlas; swayInto(d); d.customProgramCacheKey = () => m.userData.atlas ? 'd-bush' : 'd-frond'; m.userData.depth = d; }
  wrackMat = new THREE.MeshStandardMaterial({ map: wrackTex(), alphaTest: .42, alphaToCoverage: true, side: THREE.DoubleSide, roughness: .8 });
  AS.bark.repeat.set(2, 7); AS.barkN.repeat.set(2, 7); barkMat = new THREE.MeshStandardMaterial({ map: AS.bark, normalMap: AS.barkN, normalScale: new THREE.Vector2(1.3, 1.3), roughness: .95, color: '#d8cdbd' });
}
const cards = (P, U2, N, Sw, K, I) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U2, 2)); g.setAttribute('sw', new THREE.Float32BufferAttribute(Sw, 1)); if (K) g.setAttribute('uv2k', new THREE.Float32BufferAttribute(K, 1)); g.setIndex(I); if (N) g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); else g.computeVertexNormals(); return g; };
const lean = (t, H) => H * .13 * t * t;
function palmLeaves(H, L, n) {
  const P = [], T = [], N = [], Sw = [], I = [], o = [lean(1, H), H, 0], up = new THREE.Vector3(0, 1, 0);
  for (let f = 0; f < n; f++) {
    const az = f * 2.4 + rr(-.2, .2), el = lerp(1.35, -.25, Math.pow(f / n, .8)) + rr(-.12, .12), len = L * rr(.88, 1.1) * (el > 1.1 ? .8 : 1), dx = Math.cos(az), dz = Math.sin(az), tw = rr(-.35, .35);
    let p = new THREE.Vector3(...o), a = el; const S = 9;
    for (let i = 0; i <= S; i++) {
      const t = i / S, d = new THREE.Vector3(dx * Math.cos(a) + .34 * t, Math.sin(a), dz * Math.cos(a) + .1 * t).normalize(); if (i) p = p.clone().addScaledVector(d, len / S); a -= (.1 + .17 * t) * (1.1 - el * .2);
      const side = new THREE.Vector3().crossVectors(d, up).normalize(), nn = new THREE.Vector3().crossVectors(side, d).normalize(); side.applyAxisAngle(d, tw * t); const w = len * .19, dr = .4 + .45 * t; // folíolos pendem dos dois lados
      for (const k of [-1, 0, 1]) { const q = p.clone().addScaledVector(side, k * w * .88).addScaledVector(nn, k ? -w * dr : 0); P.push(q.x, q.y, q.z); T.push(.5 + k * .47, .004 + t * .985); const no = nn.clone().lerp(up, .45).addScaledVector(side, k * .35).normalize(); N.push(no.x, no.y, no.z); Sw.push(t * t * (k ? 1.25 : 1)); }
      if (i) { const b = P.length / 3 - 6; I.push(b, b + 1, b + 3, b + 1, b + 4, b + 3, b + 1, b + 2, b + 4, b + 2, b + 5, b + 4); }
    }
  }
  return cards(P, T, N, Sw, null, I);
}
function palmTrunk(H) { const g = new THREE.CylinderGeometry(1, 1, 1, 14, 22, true), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const t = p.getY(i) + .5, r = .13 + .05 * (1 - t) + .13 * Math.exp(-t * 16) + .006 * Math.sin(t * H * 26); p.setXYZ(i, p.getX(i) * r + lean(t, H), t * H, p.getZ(i) * r); } g.computeVertexNormals(); return g; }
function coconuts(H) { const b = new Builder(), v = new THREE.Vector3(); for (let i = 0; i < 9; i++) { const s = new THREE.IcosahedronGeometry(.115, 2), a = i * 2.4, p = s.attributes.position, c = C(i % 3 ? '#6f8a35' : '#a8843c'); const o = [lean(1, H) + Math.cos(a) * .24, H - .2 - (i % 3) * .1, Math.sin(a) * .24]; for (let k = 0; k < p.count; k += 3) b.tri(...[0, 1, 2].map(j => { v.fromBufferAttribute(p, k + j); return [v.x + o[0], v.y * 1.2 + o[1], v.z + o[2]]; }), c); } return b.build(); }
function bush() { // cinco planos cruzados com a moita real
  const P = [], T = [], N = [], Sw = [], K = [], I = [], w = 1.15, h = 1.05;
  [[0, 0, 0], [1.05, .06, .1], [2.1, -.08, -.06], [.5, .26, .34], [2.6, -.3, .3]].forEach(([a, ox, oz], i) => { const c = Math.cos(a), s = Math.sin(a), k = i > 2 ? .8 : 1, tl = i > 2 ? .28 : 0; for (const [u, v] of [[0, 0], [1, 0], [1, 1], [0, 1]]) { const x = (u * 2 - 1) * w * k; P.push(x * c + ox - s * tl * v, v * h * k, x * s + oz + c * tl * v); T.push(u, v); const n = new THREE.Vector3(x * c * .5, .95, x * s * .5).normalize(); N.push(n.x, n.y, n.z); Sw.push(v * .22); K.push(i * .27); } const b = i * 4; I.push(b, b + 1, b + 2, b, b + 2, b + 3); });
  return cards(P, T, N, Sw, K, I);
}
function tuft() { const P = [], T = [], N = [], Sw = [], I = []; for (let i = 0; i < 3; i++) { const a = i * 1.047, c = Math.cos(a) * .5, s = Math.sin(a) * .5; for (const [u, v] of [[0, 0], [1, 0], [1, 1], [0, 1]]) { const x = u * 2 - 1; P.push(x * c, v * .85 - .03, x * s); T.push(u, v); N.push(0, 1, 0); Sw.push(v * .5); } const b = i * 4; I.push(b, b + 1, b + 2, b, b + 2, b + 3); } return cards(P, T, N, Sw, null, I); }
// sargaço seco: emaranhado pintado em alta resolução (fios ramificados, folhinhas e bolhas de ar)
function wrackTex() {
  return canvasTex(1024, 512, (g, W, H) => {
    g.clearRect(0, 0, W, H); g.fillStyle = 'rgba(96,60,32,.08)'; g.fillRect(0, 0, W, H); g.lineCap = g.lineJoin = 'round'; const gs = () => (rnd() + rnd() + rnd()) / 1.5 - 1;
    for (let pass = 0; pass < 3; pass++) for (let i = 0; i < [150, 150, 95][pass]; i++) {
      let x = W * (.5 + gs() * .4), y = H * (.5 + gs() * .36), a = rnd() * 6.28, L = [rr(15, 21), rr(20, 31), rr(30, 47)][pass]; const hu = rr(27, 47), n = 7 + rnd() * 13 | 0, cor = k => `hsl(${hu} ${rr(22, 38)}% ${L * k}%)`; let w = rr(2, 4.2);
      for (let k = 0; k < n; k++) {
        a += rr(-.55, .55); const l = rr(6, 13), nx = x + Math.cos(a) * l, ny = y + Math.sin(a) * l; if (nx < 14 || nx > W - 14 || ny < 14 || ny > H - 14) break;
        g.strokeStyle = cor(1); g.lineWidth = w *= .95; g.beginPath(); g.moveTo(x, y); g.lineTo(nx, ny); g.stroke();
        if (rnd() < .75) { const b = a + (rnd() < .5 ? 1 : -1) * rr(.5, 1.1), q = rr(9, 20); g.fillStyle = cor(rr(.8, 1.2)); g.beginPath(); g.ellipse(nx + Math.cos(b) * q * .55, ny + Math.sin(b) * q * .55, q * .55, rr(1.6, 3.4), b, 0, 7); g.fill(); }
        if (pass && rnd() < .16) { const r = rr(2.4, 4.2), bx = nx + rr(-6, 6), by = ny + rr(-6, 6); g.fillStyle = cor(.8); g.beginPath(); g.arc(bx, by, r, 0, 7); g.fill(); g.fillStyle = `hsl(${hu + 6} 45% ${L * 1.6}%)`; g.beginPath(); g.arc(bx - r * .3, by - r * .3, r * .45, 0, 7); g.fill(); }
        x = nx; y = ny;
      }
    }
  });
}
// dois mantos amassados: um rente à areia, outro solto por cima com dobras
function wrack() {
  const P = [], T = [], N = [], Sw = [], I = [];
  for (let c = 0; c < 2; c++) { const nx = 7, nz = 4, o = P.length / 3, sc = c ? .78 : 1; for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) { const u = i / nx, v = j / nz, e = Math.sin(u * Math.PI) * Math.sin(v * Math.PI), x = (u - .5) * 1.25 * sc, z = (v - .5) * .62 * sc; P.push(x, .006 + c * .006 + e * (c ? .025 + .05 * hash(i + 3, j + 5) : .012), z); T.push(c ? 1 - u : u, c ? 1 - v : v); N.push(rr(-.3, .3), 1, rr(-.3, .3)); Sw.push(0); if (i < nx && j < nz) { const a = o + j * (nx + 1) + i; I.push(a, a + nx + 1, a + 1, a + 1, a + nx + 1, a + nx + 2); } } }
  return cards(P, T, N, Sw, null, I);
}
// planta em lotes por região: cada lote tem seu limite e sai da conta quando está fora da tela (ou da sombra)
function scatter(scene, geo, list, mat = leafMat, shadow = true, cell = 48) {
  const lotes = {}, o = new THREE.Object3D(), up = new THREE.Vector3(0, 1, 0), n = new THREE.Vector3(), q = new THREE.Quaternion(); for (const p of list) (lotes[Math.floor(p.x / cell)] ??= []).push(p);
  for (const l of Object.values(lotes)) {
    const im = new THREE.InstancedMesh(geo, mat, l.length);
    l.forEach((p, i) => { o.position.set(p.x, p.y ?? heightAt(p.x, p.z) - (p.sink || 0), p.z); o.rotation.set(0, p.r ?? 0, 0); if (p.deita) { n.set(heightAt(p.x - .4, p.z) - heightAt(p.x + .4, p.z), .8, heightAt(p.x, p.z - .4) - heightAt(p.x, p.z + .4)).normalize(); o.quaternion.premultiply(q.setFromUnitVectors(up, n)); } o.scale.set(p.s, p.s * (p.sy || 1), p.s); o.updateMatrix(); im.setMatrixAt(i, o.matrix); });
    im.castShadow = shadow; im.receiveShadow = true; if (mat.userData.depth) im.customDepthMaterial = mat.userData.depth; im.computeBoundingSphere(); im.boundingSphere.radius += 1.5; scene.add(im);
  }
}

/* ---------- texturas ---------- */
export function canvasTex(w, h, draw) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}
let roofMat, thatchMat, shutterTex, doorTex; const wallMats = {};
function initMats() {
  roofMat = new THREE.MeshStandardMaterial({ map: AS.tile, normalMap: AS.tileN, normalScale: new THREE.Vector2(1.4, 1.4), side: THREE.DoubleSide, roughness: .9 });
  thatchMat = new THREE.MeshStandardMaterial({ map: AS.thatch, normalMap: AS.thatchN, side: THREE.DoubleSide, roughness: 1 });
  shutterTex = canvasTex(256, 512, (g, W, H) => { g.fillStyle = '#d6d6d6'; g.fillRect(0, 0, W, H); for (let i = 0; i < 17; i++) { const y = 34 + i * 26.5, l = g.createLinearGradient(0, y, 0, y + 25); l.addColorStop(0, '#fff'); l.addColorStop(.7, '#bdbdbd'); l.addColorStop(1, '#3c3c3c'); g.fillStyle = l; g.fillRect(30, y, W - 60, 25); } g.strokeStyle = 'rgba(0,0,0,.45)'; g.lineWidth = 4; g.strokeRect(28, 32, W - 56, H - 62); g.strokeRect(1, 1, W - 2, H - 2); for (let i = 0; i < 260; i++) { g.fillStyle = `rgba(60,45,30,${rnd() * .16})`; g.fillRect(rnd() * W, rnd() * H, 2, 8 + rnd() * 34); } });
  doorTex = canvasTex(256, 512, (g, W, H) => { g.fillStyle = '#dedede'; g.fillRect(0, 0, W, H); for (const [y, h] of [[26, 200], [252, 232]]) for (const x of [22, 136]) { g.fillStyle = '#4a4a4a'; g.fillRect(x, y, 98, h); g.fillStyle = '#f4f4f4'; g.fillRect(x + 5, y + 6, 93, h - 6); const l = g.createLinearGradient(x, y, x + 98, y + h); l.addColorStop(0, '#b9b9b9'); l.addColorStop(1, '#ececec'); g.fillStyle = l; g.fillRect(x + 12, y + 14, 74, h - 28); } g.fillStyle = '#333'; g.fillRect(W / 2 - 1, 0, 3, H); for (let i = 0; i < 320; i++) { g.fillStyle = `rgba(60,45,30,${rnd() * .17})`; g.fillRect(rnd() * W, rnd() * H, 2, 10 + rnd() * 50); } });
}
const wall = c => wallMats[c] ??= (() => { const m = new THREE.MeshStandardMaterial({ color: c, roughness: .93, normalMap: AS.plasterN, normalScale: new THREE.Vector2(.8, .8) }); // reboco real tingido, mais sujo perto do chão
  m.onBeforeCompile = s => { s.uniforms.tP = { value: AS.plaster }; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vQ;varying float vHt;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvQ=uv;vHt=(modelMatrix*vec4(position,1.)).y;'); s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D tP;varying vec2 vQ;varying float vHt;').replace('#include <color_fragment>', `#include <color_fragment>
float l=dot(texture2D(tP,vQ).rgb,vec3(.33)),l2=dot(texture2D(tP,vQ*.31+.2).rgb,vec3(.33)),av=dot(textureLod(tP,vec2(.5),9.).rgb,vec3(.33));diffuseColor.rgb*=mix(1.,l/av,.8)*mix(1.,l2/av,.9);float dirt=1.-smoothstep(2.3,3.3,vHt+l2/av*.5-.5);diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.36,.29,.2),dirt*.42);`); }; m.customProgramCacheKey = () => 'wall'; return m; })();
// caixa com textura em escala real (metros), sem esticar
export function tbox(w, h, d, m, x, y, z, k = .5) { const o = box(w, h, d, m, x, y, z), g = o.geometry, p = g.attributes.position, n = g.attributes.normal, u = g.attributes.uv; for (let i = 0; i < p.count; i++) { const X = p.getX(i), Y = p.getY(i), Z = p.getZ(i); Math.abs(n.getY(i)) > .5 ? u.setXY(i, X * k, Z * k) : Math.abs(n.getX(i)) > .5 ? u.setXY(i, Z * k, Y * k) : u.setXY(i, X * k, Y * k); } return o; }
export const wood = c => std(c, { map: AS.plank, normalMap: AS.plankN, roughness: .8 });
export function sign(l1, l2, bg, fg, w = 5, h = 1.15) {
  const t = canvasTex(1024, Math.round(1024 * h / w), (g, W, H) => { // tábua pintada à mão e gasta pelo sal
    g.drawImage(AS.plank.image, 0, 0, W, H); g.globalAlpha = .9; g.fillStyle = bg; g.fillRect(0, 0, W, H); g.globalAlpha = 1;
    g.strokeStyle = fg; g.lineWidth = 7; g.strokeRect(20, 20, W - 40, H - 40); g.textAlign = 'center'; g.textBaseline = 'middle';
    const put = (tx, size, y) => { g.font = `${size}px "Bowlby One","Arial Black",sans-serif`; g.fillStyle = 'rgba(0,0,0,.35)'; g.fillText(tx, W / 2 + 4, y + 5, W - 90); g.fillStyle = fg; g.fillText(tx, W / 2, y, W - 90); };
    put(l1, H * .4, H * (l2 ? .4 : .54)); if (l2) { g.font = `700 ${H * .17}px Barlow,Arial,sans-serif`; g.fillStyle = fg; g.fillText(l2, W / 2, H * .77, W - 110); }
    g.globalCompositeOperation = 'multiply'; g.globalAlpha = .35; g.drawImage(AS.plank.image, 0, 0, W, H); g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1;
    for (let i = 0; i < 240; i++) { g.fillStyle = `rgba(95,70,45,${rnd() * .3})`; const e = rnd() < .6; g.fillRect(rnd() * W, e ? (rnd() < .5 ? rnd() * 26 : H - rnd() * 26) : rnd() * H, 3 + rnd() * 26, 1 + rnd() * 2.5); }
  });
  const e = std('#5a4028'); return mesh(new THREE.BoxGeometry(w, h, .08), [e, e, e, e, e, std('#fff', { map: t })]);
}

/* ---------- construções (frente virada para o mar, -z) ---------- */
export const colliders = [];
const solid = (x, z, w, d) => colliders.push({ x0: x - w / 2, x1: x + w / 2, z0: z - d / 2, z1: z + d / 2 });
function gable(w, d, h, mat) {
  const a = w / 2 + .45, b = d / 2 + .5, s = Math.hypot(b, h), g = new THREE.BufferGeometry();
  const P = [[-a, 0, -b], [-a, h, 0], [a, h, 0], [a, 0, -b], [-a, 0, b], [a, 0, b], [a, h, 0], [-a, h, 0]];
  g.setAttribute('position', new THREE.Float32BufferAttribute(P.flat(), 3));
  const u = w / 2, v = s / 2; g.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 0, v, u, v, u, 0, 0, 0, u, 0, u, v, 0, v], 2));
  g.setIndex([0, 1, 2, 0, 2, 3, 4, 5, 6, 4, 6, 7]); g.computeVertexNormals();
  return mesh(g, mat);
}
function house(scene, x, z, w, d, h, cor, trim, open, rot = 0) {
  const g = new THREE.Group(), y = heightAt(x, z) - .1, m = wall(cor), t = std(trim, { map: shutterTex, roughness: .7 }), td = std(trim, { map: doorTex, roughness: .7 }), wh = wall('#efe9dc');
  g.add(tbox(w, h, d, m, 0, h / 2, 0), tbox(w + .08, .55, d + .08, wall('#9a8f80'), 0, .15, 0));
  const r = gable(w, d, 1.5, roofMat); r.position.y = h; g.add(r);
  const ga = new THREE.Shape(); ga.moveTo(-d / 2, 0); ga.lineTo(d / 2, 0); ga.lineTo(0, 1.36); ga.closePath();
  for (const s of [-1, 1]) { const e = mesh(new THREE.ShapeGeometry(ga), wall(cor)); if (s < 0) e.scale.x = 1; e.rotation.y = s * Math.PI / 2; e.position.set(s * w / 2, h, 0); g.add(e); const rk = Math.hypot(d / 2 + .5, 1.5), an = Math.atan2(1.5, d / 2 + .5), wd = wood('#6a4b32'); for (const q of [-1, 1]) { const f = tbox(.06, .17, rk, wd, s * (w / 2 + .43), h + .68, q * (d / 4 + .25)); f.rotation.x = q * an; g.add(f); } }
  { const wd = wood('#6a4b32'), rd = cyl(.13, .13, w + .92, roofMat, 0, h + 1.5, 0, 10); rd.rotation.z = Math.PI / 2; g.add(rd); for (const q of [-1, 1]) g.add(tbox(w + .9, .14, .05, wd, 0, h - .05, q * (d / 2 + .48))); }
  if (!open) {
    g.add(tbox(1.3, .16, .2, wh, 0, 2.33, -d / 2), tbox(.15, 2.3, .2, wh, -.575, 1.15, -d / 2), tbox(.15, 2.3, .2, wh, .575, 1.15, -d / 2), box(1, 2.2, .06, td, 0, 1.15, -d / 2 - .02), ball(.035, std('#b08d3a', { metalness: .8, roughness: .35 }), .1, 1.1, -d / 2 - .08), tbox(1.5, .16, .5, wall('#b5aa98'), 0, .12, -d / 2 - .25));
    for (const s of [-1, 1]) if (w > 5) { const q = s * w * .33; g.add(tbox(1.36, .13, .2, wh, q, 2.32, -d / 2), tbox(1.44, .1, .28, wh, q, 1.02, -d / 2 - .02), tbox(.13, 1.25, .2, wh, q - .62, 1.67, -d / 2), tbox(.13, 1.25, .2, wh, q + .62, 1.67, -d / 2)); for (const k of [-1, 1]) { const b = box(.55, 1.2, .045, t, q + k * .28, 1.67, -d / 2 - .035); b.rotation.y = k * .05; g.add(b); } }
  }
  g.position.set(x, y, z); g.rotation.y = rot; scene.add(g); rot ? solid(x, z, d, w) : solid(x, z, w, d); return g;
}
function stall(scene, x, z, name, sub, bg, fg, stripe) {
  const g = new THREE.Group(), y = heightAt(x, z), w = 5.6, wd = wood('#b08a62');
  for (const s of [-1, 1]) g.add(cyl(.07, .08, 2.7, wd, s * w / 2, 1.35, -1.5), cyl(.07, .08, 3, wd, s * w / 2, 1.5, 1.4));
  const st = canvasTex(1024, 512, (c, W, H) => { for (let i = 0; i < 12; i++) { c.fillStyle = i % 2 ? '#efe8d6' : stripe; c.fillRect(i * W / 12, 0, W / 12 + 1, H); } for (let i = 0; i < 1500; i++) { c.fillStyle = `rgba(${rnd() < .5 ? '255,250,235' : '70,55,40'},${rnd() * .07})`; c.fillRect(rnd() * W, rnd() * H, 2 + rnd() * 50, 1 + rnd() * 3); } const l = c.createLinearGradient(0, 0, 0, H); l.addColorStop(0, 'rgba(80,60,40,.22)'); l.addColorStop(.3, 'rgba(80,60,40,0)'); c.fillStyle = l; c.fillRect(0, 0, W, H); });
  const cl = new THREE.MeshStandardMaterial({ map: st, side: THREE.DoubleSide, roughness: .95, emissiveMap: st, emissive: '#ffffff', emissiveIntensity: .1 }), aw = w + .7;
  const top = new THREE.PlaneGeometry(aw, 3.7, 48, 14), tp = top.attributes.position; for (let i = 0; i < tp.count; i++) { const X = tp.getX(i), Z = -tp.getY(i), a = (X / aw + .5) * Math.PI * 2, sag = .07 * Math.abs(Math.sin(a)) * Math.sin((Z / 3.7 + .5) * Math.PI) + .008 * Math.sin(X * 9 + Z * 2); tp.setXYZ(i, X, 2.93 + Z * .11 - sag, Z - .2); } top.computeVertexNormals(); g.add(mesh(top, cl));
  const va = new THREE.PlaneGeometry(aw, .34, 96, 4), vp = va.attributes.position; for (let i = 0; i < vp.count; i++) { const X = vp.getX(i), v = .5 - vp.getY(i) / .34, sc = .62 + .38 * Math.abs(Math.sin((X / aw + .5) * Math.PI * 12)); vp.setXYZ(i, X, 2.72 - v * .34 * sc, -2.06 - .03 * Math.sin(X * 5) * v); } va.computeVertexNormals(); g.add(mesh(va, cl));
  const pk = wood('#b98a5c'); g.add(tbox(w - .36, .09, 1.02, wood('#e0b483'), 0, .99, -.9, .7)); for (let i = 0; i < 6; i++) g.add(tbox(w - .5, .145, .05, i % 2 ? pk : wood('#a87b50'), 0, .1 + i * .155, -1.28 + rr(-.006, .006), .7)); for (const q of [-1, 0, 1]) g.add(tbox(.1, .95, .09, wd, q * (w / 2 - .32), .48, -1.33)); for (const q of [-1, 1]) g.add(tbox(.06, .95, .74, pk, q * (w / 2 - .28), .48, -.9));
  const s = sign(name, sub, bg, fg, 5.4, 1.1); s.position.set(0, 3.42, -2.0); g.add(s);
  g.position.set(x, y, z); scene.add(g); solid(x, z - .9, w - .2, 1.05); return g;
}
export function fishMesh(col = '#b9c6cc', len = .3, kind = 'peixe') {
  const g = new THREE.Group(), m = std(col, { roughness: .32, metalness: .25 });
  if (kind === 'marisco') return makeClam(col, len);
  if (kind === 'siri') return makeCrab(len);
  if (kind === 'chinelo') { const b = box(len * .4, .025, len, std(col), 0, 0, 0); const t = mesh(new THREE.TorusGeometry(len * .16, .012, 6, 12, 3.14), '#f3cf3a', 0, .01, -len * .15); g.add(b, t); return g; }
  g.add(new THREE.Mesh(fishGeo(), fishMat(col))); g.children[0].scale.setScalar(len); g.children[0].castShadow = true; return g;
}
let fgeo; const fmats = {};
function fishGeo() { // corpo por seções + nadadeiras; uv: metade de cima = corpo, metade de baixo = nadadeiras
  if (fgeo) return fgeo; const P = [], T = [], I = [], N = 26, M = 18, prof = t => .175 * Math.pow(Math.sin(Math.PI * Math.pow(t, .62)), .85) * (1 - t * .12) + .022 * Math.min(1, t * 9);
  for (let i = 0; i <= N; i++) { const t = i / N, h = i ? prof(t) : .006, w = h * lerp(.52, .3, t), c = .012 * Math.sin(t * 3); for (let k = 0; k <= M; k++) { const a = k / M * Math.PI * 2; P.push(Math.cos(a) * w, Math.sin(a) * h + c, -.5 + t * .86); T.push(t, .75 + .24 * Math.sin(a)); } }
  for (let i = 0; i < N; i++) for (let k = 0; k < M; k++) { const a = i * (M + 1) + k; I.push(a, a + M + 1, a + 1, a + 1, a + M + 1, a + M + 2); }
  const fin = pts => { const b = P.length / 3; pts.forEach(p => { P.push(p[2] || 0, p[1], p[0]); T.push(p[3], p[4] * .48); }); for (let i = 1; i < pts.length - 1; i++) I.push(b, b + i, b + i + 1); };
  fin([[.33, .0, 0, .5, 0], [.4, .05, 0, .6, .3], [.56, .21, 0, 1, 1], [.5, .06, 0, .7, .75], [.47, 0, 0, .5, .7], [.5, -.06, 0, .3, .75], [.56, -.21, 0, 0, 1], [.4, -.05, 0, .4, .3]]);
  fin([[-.02, .13, 0, .5, 0], [-.18, .165, 0, 0, .1], [-.13, .255, 0, .1, 1], [-.02, .235, 0, .4, .9], [.12, .185, 0, .8, .7], [.24, .08, 0, 1, .1]]); fin([[.1, -.1, 0, .2, 0], [.13, -.2, 0, .2, 1], [.22, -.12, 0, .7, .6], [.26, -.055, 0, 1, 0]]);
  for (const s of [-1, 1]) fin([[-.2, -.03, s * .062, .2, 0], [-.06, .0, s * .105, .4, 1], [-.03, -.05, s * .11, .7, .9], [-.17, -.075, s * .06, .9, 0]]);
  fgeo = new THREE.BufferGeometry(); fgeo.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); fgeo.setAttribute('uv', new THREE.Float32BufferAttribute(T, 2)); fgeo.setIndex(I); fgeo.computeVertexNormals(); return fgeo;
}
function fishMat(col) {
  if (fmats[col]) return fmats[col]; const c = new THREE.Color(col), hsl = c.getHSL({}, THREE.SRGBColorSpace), H = hsl.h * 360, Sa = hsl.s * 100, L = hsl.l * 100, red = Sa > 50;
  const t = canvasTex(1024, 512, (g, W) => { // corpo: y 0–256 (dorso em cima), nadadeiras: 256–512
    const l = g.createLinearGradient(0, 0, 0, 256); l.addColorStop(0, `hsl(${H} ${Sa * .9}% ${L * .36}%)`); l.addColorStop(.3, `hsl(${H} ${Sa}% ${L * .68}%)`); l.addColorStop(.55, `hsl(${H} ${Sa * .8}% ${Math.min(88, L * 1.12)}%)`); l.addColorStop(.85, red ? '#f0cdbb' : '#eceee6'); l.addColorStop(1, '#f4f2ea'); g.fillStyle = l; g.fillRect(0, 0, W, 256);
    for (let y = 8; y < 236; y += 9) for (let x = 250 + (y / 9 % 2) * 7; x < W - 40; x += 14) { g.strokeStyle = `rgba(25,35,40,${.3 - y / 256 * .2})`; g.lineWidth = 1.3; g.beginPath(); g.arc(x, y, 8, -1.2, 1.2); g.stroke(); g.fillStyle = `rgba(255,255,255,${.05 + rnd() * .13})`; g.fillRect(x + 1, y - 2, 4, 4); }
    g.strokeStyle = 'rgba(40,45,45,.45)'; g.lineWidth = 2.5; g.beginPath(); g.moveTo(240, 92); g.quadraticCurveTo(520, 80, 980, 128); g.stroke();
    g.fillStyle = `hsla(${H} ${Sa * .7}% ${L * .6}% / .5)`; g.fillRect(0, 0, 215, 190); g.strokeStyle = 'rgba(40,30,28,.65)'; g.lineWidth = 5; g.beginPath(); g.moveTo(214, 40); g.quadraticCurveTo(262, 130, 206, 226); g.stroke(); g.lineWidth = 3; g.beginPath(); g.moveTo(165, 60); g.quadraticCurveTo(196, 130, 160, 196); g.stroke();
    g.beginPath(); g.moveTo(0, 142); g.quadraticCurveTo(40, 146, 62, 160); g.stroke();
    const e = g.createRadialGradient(100, 96, 8, 100, 96, 27); e.addColorStop(0, '#0b0d0e'); e.addColorStop(.52, '#101314'); e.addColorStop(.58, red ? '#e2a04a' : '#d9d3a6'); e.addColorStop(.9, '#8d8762'); e.addColorStop(1, 'rgba(40,40,35,.7)'); g.fillStyle = e; g.beginPath(); g.ellipse(100, 96, 17, 25, 0, 0, 7); g.fill(); g.fillStyle = '#fff'; g.beginPath(); g.ellipse(94, 87, 3, 4.500, 0, 0, 7); g.fill();
    g.fillStyle = `hsl(${H} ${Sa * .8}% ${L * .55}%)`; g.fillRect(0, 256, W, 256); for (let x = 0; x < W; x += 15) { g.strokeStyle = `hsla(${H} ${Sa}% ${rnd() < .5 ? L * .3 : L * .95}% / .6)`; g.lineWidth = 4; g.beginPath(); g.moveTo(x, 512); g.lineTo(x + 6, 256); g.stroke(); }
  });
  return fmats[col] = new THREE.MeshPhysicalMaterial({ map: t, roughness: .3, metalness: .12, clearcoat: .55, clearcoatRoughness: .25, side: THREE.DoubleSide });
}
export function raft() {
  const g = new THREE.Group(), w = wood('#e6cda4');
  for (let i = 0; i < 6; i++) { const l = cyl(.17, .17, 5, w, (i - 2.5) * .33, 0, 0, 10); l.rotation.x = Math.PI / 2; g.add(l); }
  g.add(box(2, .07, .3, w, 0, .19, -1.4), box(2, .07, .3, w, 0, .19, 1.2), box(1, .4, .32, wood('#b08a62'), 0, .4, 1.95), cyl(.045, .07, 4.6, wood('#b8946a'), -.82, 2.4, -1.7));
  const s = new THREE.Shape(); s.moveTo(0, 0); s.lineTo(0, 3.7); s.quadraticCurveTo(.9, 1.4, 2.7, .1); s.closePath();
  const sail = mesh(new THREE.ShapeGeometry(s, 10), std('#f8f3e6', { side: THREE.DoubleSide }), -.82, .95, -1.65); sail.rotation.y = -1.05; g.add(sail); g.userData.sail = sail; return g;
}

export const lampMat = new THREE.MeshStandardMaterial({ color: '#fff3d2', emissive: '#ffc766', emissiveIntensity: 0 });

/* ---------- monta tudo ---------- */
export const at = (x, d) => new THREE.Vector3(x, heightAt(x, coast(x) + d), coast(x) + d);
export const PLACES = {};
export function buildWorld(scene) {
  initMats(); initPlants(); scene.add(sky(), terrain(), water());
  const z = (x, d) => coast(x) + d;

  /* vila: rua ao longo de x (d 50–55) e pracinha logo atrás */
  const PX = 11.5, pz = z(-PX, 75), vz = z(PX, 75), cz = z(23, 65);
  house(scene, -PX, pz + 5.2, 7, 5, 3.3, '#3f8fc0', '#1d4a72', true);
  house(scene, PX, vz + 5.2, 7, 5, 3.3, '#f0b83f', '#8c3a24', true);
  const peix = stall(scene, -PX, pz, 'PEIXARIA DA LIA', 'compra marisco, siri e peixe fresco', '#f7f3e6', '#164a86', '#2f7fb8');
  const venda = stall(scene, PX, vz, 'VENDA DO BIU', 'material de pesca · isca · fiado só amanhã', '#a92c22', '#ffd84a', '#d8492f');
  const casa = house(scene, 23, cz, 6.2, 5, 3, '#e9836f', '#2c6e63', false, Math.PI / 2);
  const cs = sign('MINHA CASA', '', '#f7f3e6', '#2c6e63', 1.9, .42); cs.position.set(0, 2.68, -2.58); casa.add(cs);
  house(scene, -23, z(-23, 65), 6.4, 5, 3.1, '#8fc3a0', '#8c3a24', false, -Math.PI / 2);
  [[-34, 61, 6.4, '#f1d6c0', '#3c78a8'], [-43, 62, 6, '#a9c9e8', '#b2472f'], [-52, 61, 6, '#f3dd7a', '#3b7a4c'], [34, 61, 6.6, '#a9c9e8', '#4b3b72'], [43.5, 62, 6, '#e6a0a4', '#2f7f9e'], [52, 61, 6, '#e8b45c', '#5a3a22'], [-24, 80, 6, '#f4efe2', '#2f7f9e'], [25, 80, 6.2, '#9fd0c4', '#7b2f22'], [-38, 80, 6.5, '#e6a0a4', '#4b3b72'], [39, 81, 6.5, '#f3dd7a', '#1d4a72']].forEach(h => house(scene, h[0], z(h[0], h[1]), h[2], 5, 2.9 + rnd() * .4, h[3], h[4]));
  { // igrejinha
    const x = 1, g = new THREE.Group(), w = wall('#f3eee2'), b = std('#2f69a8'), zz = z(x, 89);
    g.add(tbox(6, 5, 9, w, 0, 2.5, 0), tbox(2, 8, 2, w, -3.4, 4, -3.6), tbox(1.75, 3.1, .16, wall('#e2d9c6'), 0, 1.5, -4.5), box(1.4, 2.8, .12, std('#3f78b4', { map: doorTex }), 0, 1.45, -4.56), tbox(1.1, 1.4, .16, wall('#e2d9c6'), 0, 3.9, -4.5), box(.8, 1.1, .12, std('#3f78b4', { map: shutterTex }), 0, 3.9, -4.56), box(2.2, .22, 2.2, b, -3.4, 7.1, -3.6));
    const r = gable(9.2, 6.2, 2, roofMat); r.rotation.y = Math.PI / 2; r.position.y = 5; g.add(r);
    const f = new THREE.Shape(); f.moveTo(-3, 0); f.lineTo(3, 0); f.quadraticCurveTo(2, 1, 1, 1.6); f.quadraticCurveTo(.6, 2.7, 0, 2.8); f.quadraticCurveTo(-.6, 2.7, -1, 1.6); f.quadraticCurveTo(-2, 1, -3, 0);
    g.add(mesh(new THREE.ExtrudeGeometry(f, { depth: .3, bevelEnabled: false }), w, 0, 5, -5), box(.1, 1, .1, b, 0, 8.2, -4.8), box(.55, .1, .1, b, 0, 8.4, -4.8));
    const p = mesh(new THREE.ConeGeometry(1.5, 1.5, 4), b, -3.4, 8.75, -3.6); p.rotation.y = Math.PI / 4; g.add(p);
    g.position.set(x, heightAt(x, zz) - .1, zz); scene.add(g); solid(x, zz, 7.5, 9.5);
  }
  // produtos nos balcões
  { const tray = tbox(3.7, .1, .8, std('#aeb7bb', { metalness: .75, roughness: .35 }), .6, 1.07, -.9), ig = new THREE.PlaneGeometry(3.6, .72, 150, 32).toNonIndexed(), p = ig.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), e = Math.min(1, (1.8 - Math.abs(x)) * 9, (.36 - Math.abs(y)) * 9); p.setZ(i, (.02 + .05 * noise(x * 9, y * 9 + 5) + .035 * hash(Math.round(x * 41), Math.round(y * 44))) * Math.max(0, e)); } ig.rotateX(-Math.PI / 2); ig.computeVertexNormals(); peix.add(tray, mesh(ig, std('#dfeff7', { roughness: .16, metalness: .05 }), .6, 1.12, -.9)); }
  [['#c9553a', .5], ['#a9b8bf', .42], ['#8fa3ad', .55], ['#d4695a', .5], ['#b9c6cc', .4], ['#9fb0a0', .46]].forEach((f, i) => { const m = fishMesh(f[0], f[1]); m.position.set(-.8 + i * .55, 1.2, -.9); m.rotation.set(0, rr(-.25, .25) + (i % 2) * 3.14, 1.5); peix.add(m); });
  const scale = new THREE.Group(); scale.add(box(.42, .22, .34, '#d8dde0', 0, .11, 0), cyl(.24, .24, .03, std('#eef2f4', { metalness: .6, roughness: .3 }), 0, .26, 0)); scale.position.set(-2, 1.01, -.9); peix.add(scale);
  for (let i = 0; i < 4; i++) { const r = cyl(.012, .03, 2.7, i % 2 ? '#c49a4a' : '#7d5a2c', -1.9 + i * .3, 1.45, 1.3); r.rotation.x = .1; venda.add(r); }
  const net = mesh(new THREE.ConeGeometry(.55, 1.6, 14, 6, true), netMat('#5b8a80', 34, 16), 1.7, 1.75, 1.1); venda.add(net);
  ['#d8492f', '#2f7fb8', '#f0c23c'].forEach((c, i) => venda.add(cyl(.17, .13, .32, c, -1.9 + i * .42, 1.17, -.9, 16)));
  venda.add(box(.7, .42, .45, '#2f7fb8', 1.7, 1.22, -.9), box(.74, .09, .49, '#f4f4f0', 1.7, 1.47, -.9));
  const lia = realPerson('lia'); lia.position.set(0, 0, -.12); peix.add(lia);
  const biu = realPerson('biu'); biu.position.set(0, 0, -.12); venda.add(biu);
  PLACES.peixaria = new THREE.Vector3(-PX, heightAt(-PX, pz) + 1.3, pz - .9); PLACES.venda = new THREE.Vector3(PX, heightAt(PX, vz) + 1.3, vz - .9); PLACES.casa = new THREE.Vector3(20.4, heightAt(20.4, cz) + 1.2, cz);

  PLACES.trilha = at(pathX(21), 21); PLACES.rua = at(pathX(49), 49);

  /* postes e bandeirinhas */
  const flags = new Builder(), fc = ['#e23d33', '#ffcf33', '#2f7fd0', '#2fa35a', '#f4f1e6', '#e86aa6'].map(C);
  const pole = (x, d, h = 5) => { const y = heightAt(x, z(x, d)); scene.add(cyl(.06, .08, h, wood('#b59677'), x, y + h / 2 - .1, z(x, d))); colliders.push({ x0: x - .1, x1: x + .1, z0: z(x, d) - .1, z1: z(x, d) + .1 }); return new THREE.Vector3(x, y + h - .3, z(x, d)); };
  const string = (a, p, sag = .75) => { const n = Math.round(a.distanceTo(p) / .52); for (let k = 0; k < n; k++) { const q = t => { const v = a.clone().lerp(p, t); v.y -= Math.sin(t * Math.PI) * sag; return v.toArray(); }; const u = q(k / n), v = q((k + .75) / n), c = fc[(k + n) % 6], dn = (r, h) => [r[0], r[1] - h, r[2]], m = [(u[0] + v[0]) / 2, (u[1] + v[1]) / 2 - .22, (u[2] + v[2]) / 2]; flags.tri(u, v, m, c, [0, 0, .4]); flags.tri(u, m, dn(u, .36), c, [0, .4, .5]); flags.tri(v, dn(v, .36), m, c, [0, .5, .4]); } };
  const fl = [-18.6, -6, 6, 18.6].map(x => pole(x, 56.2)), bl = [-18.6, -6, 6, 18.6].map(x => pole(x, 79.4, 5.4));
  for (let i = 0; i < 3; i++) { string(fl[i], fl[i + 1]); string(fl[i], bl[i + 1], 1); string(fl[i + 1], bl[i], 1); } string(fl[0], bl[0], 1); string(fl[3], bl[3], 1);
  const e1 = pole(pathX(21) - 2.3, 21, 3.4), e2 = pole(pathX(21) + 2.3, 21, 3.4); string(e1, e2, .35); // entrada da trilha
  const vs = sign('VILA', 'peixaria · venda · casa', '#164a86', '#ffd84a', 1.9, .62); vs.position.set(e2.x, e2.y - 1.15, e2.z - .12); vs.rotation.y = .1; scene.add(vs);
  const ps = pole(pathX(48) - 2.6, 48.6, 2.8), pr = sign('PRAIA', '', '#f7f3e6', '#164a86', 1.4, .42); pr.rotation.y = Math.PI; pr.position.set(ps.x, ps.y - .15, ps.z + .1); scene.add(pr);
  scene.add(new THREE.Mesh(flags.build(), leafMat));

  /* pracinha: amendoeira com banco redondo, bancos e lampiões */
  const tx = 0, tz = z(0, 67), ty = heightAt(tx, tz), cal = wall('#efe9dc');
  scene.add(cyl(2, 2.1, .5, cal, tx, ty + .22, tz, 28), cyl(1.6, 1.6, .06, '#6b4a2c', tx, ty + .48, tz, 28), cyl(.2, .36, 4, wood('#a08d74'), tx, ty + 2.4, tz, 12)); solid(tx, tz, 3.9, 3.9);
  for (let i = 0; i < 4; i++) { const b = cyl(.07, .14, 2.4, wood('#a08d74'), tx + Math.cos(i * 1.57) * .8, ty + 4.5, tz + Math.sin(i * 1.57) * .8); b.rotation.set(Math.sin(i * 1.57) * .8, 0, -Math.cos(i * 1.57) * .8); scene.add(b); }
  const bench = (x, d, rot) => { const g = new THREE.Group(), w = wood('#c98a5c'); g.add(box(1.8, .07, .45, w, 0, .46, 0), box(1.8, .34, .06, w, 0, .78, .22)); for (const k of [-.75, .75]) g.add(box(.09, .46, .42, '#39424a', k, .23, 0)); g.position.set(x, heightAt(x, z(x, d)), z(x, d)); g.rotation.y = rot; scene.add(g); rot && Math.abs(rot) < 3 ? solid(x, z(x, d), .6, 1.9) : solid(x, z(x, d), 1.9, .6); };
  bench(-16.6, 62, -Math.PI / 2); bench(-16.6, 69, -Math.PI / 2); bench(16.6, 60, Math.PI / 2); bench(-5.5, 58, Math.PI); bench(5.5, 58, Math.PI);
  const lamp = (x, d) => { const y = heightAt(x, z(x, d)), m = '#23323c'; scene.add(cyl(.05, .09, 3.2, m, x, y + 1.6, z(x, d)), cyl(.16, .2, .25, m, x, y + .12, z(x, d)), cyl(.02, .19, .16, m, x, y + 3.62, z(x, d))); const l = ball(.16, lampMat, x, y + 3.38, z(x, d)); l.castShadow = false; scene.add(l); colliders.push({ x0: x - .1, x1: x + .1, z0: z(x, d) - .1, z1: z(x, d) + .1 }); };
  [[-9, 57.5], [9, 57.5], [-5, 74], [5, 74], [-30, 56.4], [30, 56.4], [-47, 56.4], [47, 56.4]].forEach(p => lamp(...p));

  /* beira-mar: palhoça, veleiro, quiosques da coroa, barco */
  const hut = (x, zz, w = 5) => { const g = new THREE.Group(), y = heightAt(x, zz), p = wood('#a58a6a'); for (const a of [-1, 1]) for (const b of [-1, 1]) g.add(cyl(.07, .09, 2.5, p, a * w * .42, 1.25, b * 1.3)); const r = gable(w, 3, 1.1, thatchMat); r.position.y = 2.3; g.add(r, box(w * .7, .08, .5, p, 0, .6, .6)); g.position.set(x, y - .1, zz); scene.add(g); };
  hut(46, z(46, 17)); hut(-40, z(-40, 19), 4);
  for (let i = 0; i < 5; i++) hut(COROA.x - 26 + i * 12, COROA.z + rr(-2, 2), 4);
  ['#e23d33', '#ffcf33', '#2f7fd0', '#f4f1e6'].forEach((c, i) => { const x = COROA.x - 20 + i * 12, y = heightAt(x, COROA.z + 4); scene.add(cyl(.03, .03, 2.2, '#ddd', x, y + 1.1, COROA.z + 4)); const u = mesh(new THREE.ConeGeometry(1.3, .5, 8, 1, true), std(c, { side: THREE.DoubleSide }), x, y + 2.2, COROA.z + 4); scene.add(u); });
  const boat = new THREE.Group(), hs = new THREE.Shape(); hs.moveTo(-3, .45); hs.lineTo(3, .55); hs.lineTo(2.3, -.35); hs.lineTo(-2.8, -.3); const hull = mesh(new THREE.ExtrudeGeometry(hs, { depth: 1.5, bevelSize: .25, bevelThickness: .25, bevelSegments: 3 }), std('#f6f6f2', { roughness: .4 }), 0, .2, -.75);
  boat.add(hull, box(2, .35, 1.1, '#e9ecec', .4, 1, 0), cyl(.035, .045, 7.5, '#c9cdd0', .3, 4.5, 0)); const boom = cyl(.13, .13, 2.6, '#1f3fa0', -1, 1.75, 0); boom.rotation.z = Math.PI / 2; boat.add(boom); boat.position.set(-34, 0, -48); boat.rotation.y = .5; scene.add(boat);

  /* plantas */
  const young = [], tall = [], bs = [], tf = [], far = [], copa = [];
  const inPath = (x, d, m) => d < 50 && Math.abs(x - pathX(d)) < m, inVila = (x, d) => d > 46.5 && d < 103 && Math.abs(x) < 59;
  const put = (l, x, d, o) => l.push({ x, z: z(x, d), r: rr(-.4, .4), ...o });
  // corredor: duas paredes de mato e coqueiros debruçados sobre a trilha
  for (let d = 22.5; d < 47.5; d += .95) for (const k of [-1, 1]) {
    put(bs, pathX(d) + k * rr(2.6, 2.95), d, { r: rnd() * 6, s: rr(1.05, 1.3), sy: rr(1.75, 2.3), sink: .15 });
    put(bs, pathX(d) + k * rr(4.1, 5), d, { r: rnd() * 6, s: rr(1.7, 2.2), sy: rr(1.4, 1.8), sink: .2 });
  }
  for (let d = 24; d < 47; d += 4.4) { put(tall, pathX(d) - rr(3.2, 4.4), d + 1, { s: rr(.8, 1.1) }); put(tall, pathX(d) + rr(3.4, 5), d + 3, { r: Math.PI + rr(-.4, .4), s: rr(.75, 1.05) }); }
  // faixa de mato ao longo de toda a praia
  for (let i = 0; i < 760; i++) { const x = rr(-135, 150), d = rr(24, 46); if (!inPath(x, d, 4.6)) put(bs, x, d, { r: rnd() * 6, s: rr(.9, 1.6), sy: rr(1.4, 2.1), sink: .15 }); }
  for (let i = 0; i < 90; i++) { const x = rr(-150, 165), d = rr(20.5, 30); if (!inPath(x, d, 7.5)) put(young, x, d, { s: rr(.8, 1.4) }); }
  for (let i = 0; i < 105; i++) { const x = rr(-160, 180), d = rr(24, 46); if (!inPath(x, d, 4)) put(tall, x, d, { s: rr(.8, 1.3) }); }
  // fundo e laterais da vila
  for (let i = 0; i < 300; i++) { const x = rr(-130, 140), d = rr(46, 112); if (!inVila(x, d)) put(bs, x, d, { r: rnd() * 6, s: rr(1.3, 2.2), sy: rr(1.4, 2), sink: .2 }); }
  for (let i = 0; i < 45; i++) { const x = rr(-140, 150), d = rr(48, 116); if (!inVila(x, d)) put(tall, x, d, { s: rr(.85, 1.25) }); }
  [[-20.5, 58], [20.5, 73], [-29, 57.5], [38.5, 57.5], [-47.5, 58], [-7, 84], [8, 85], [-31, 75], [32, 74]].forEach(p => { put(tall, ...p, { s: rr(.85, 1.1) }); solid(p[0], z(...p), .4, .4); });
  for (let i = 0; i < 620; i++) { const x = rr(-520, 560), d = rr(108, 225); far.push({ x, z: z(x, d), r: rnd() * 6, s: rr(3, 6), sy: rr(1.1, 1.7), sink: .6 }); }
  for (let i = 0; i < 560; i++) { const x = rr(-120, 130), d = rr(16, 25); if (!inPath(x, d, 1.9)) tf.push({ x, z: z(x, d), r: rnd() * 6, s: rr(.45, 1.05) }); }
  for (let i = 0; i < 90; i++) { const d = rr(23, 48); tf.push({ x: pathX(d) + (i % 2 ? 1 : -1) * rr(1.5, 2.1), z: z(pathX(d), d), r: rnd() * 6, s: rr(.5, 1) }); }
  for (let i = 0; i < 16; i++) { const a = i * 2.4, q = Math.sqrt(i / 16) * 2.3; copa.push({ x: tx + Math.cos(a) * q, z: tz + Math.sin(a) * q, y: ty + 4.7 + rr(-.3, .3) + (2.3 - q) * .5, r: a, s: rr(1.2, 1.6), sy: .8 }); }
  scatter(scene, bush(), copa.map(p => ({ ...p, sy: 1.25, y: p.y - .55 })), bushMat);
  scatter(scene, palmLeaves(.35, 2.7, 12), young, frondMat); scatter(scene, palmLeaves(6.8, 4.1, 25), tall, frondMat); scatter(scene, palmTrunk(6.9), tall, barkMat); scatter(scene, coconuts(6.8), tall, leafMat, false);
  scatter(scene, bush(), bs, bushMat); scatter(scene, bush(), far, bushMat, false); scatter(scene, tuft(), tf, grassMat, false);
  // mudas e samambaias em 3D de verdade na beira da trilha
  const pm = { shrub: new THREE.MeshStandardMaterial({ map: AS.shrub_04, side: THREE.DoubleSide, roughness: .7, color: '#d8ffb0' }), fern: new THREE.MeshStandardMaterial({ map: AS.fern_02, side: THREE.DoubleSide, roughness: .7 }), weed: new THREE.MeshStandardMaterial({ map: AS.weed_plant_02, side: THREE.DoubleSide, roughness: .7 }) }; AS.shrub_04.flipY = AS.fern_02.flipY = AS.weed_plant_02.flipY = false;
  const near = {}; for (let d = 22; d < 48; d += .55) for (const k of [-1, 1]) { const q = rnd(), n = q < .3 ? 'shrub' + (rnd() * 3 | 0) : q < .62 ? 'fern_' + 'abcd'[rnd() * 4 | 0] : 'weed_plant_' + 'abcde'[rnd() * 5 | 0]; (near[n] ??= []).push({ x: pathX(d) + k * rr(1.6, 1.95), z: z(pathX(d), d), r: rnd() * 6.28, s: n[0] === 's' ? rr(3.2, 5) : n[0] === 'f' ? rr(.8, 1.3) : rr(2.2, 3.6), sink: .02 }); }
  AS.plants.traverse(m => { if (m.isMesh && near[m.name]) { scatter(scene, m.geometry, near[m.name], pm[m.name.startsWith('shrub') ? 'shrub' : m.name.startsWith('fern') ? 'fern' : 'weed'], false); } });
  // sargaço em manchas: a linha da maré alta concentra, com falhas, e uma linha rala mais perto da água
  const w2 = []; for (let i = 0; i < 2300; i++) { const x = rr(-110, 125), k = rnd(), den = noise(x * .16 + 40, k < .84 ? 2 : 9); if (rnd() > sstep(.3, .62, den) * (k < .84 ? 1 : .55)) continue; const d = k < .84 ? 10.6 + Math.sin(x * .09) * 1.4 + rr(-.5, .5) * (.6 + rnd() * den) : k < .95 ? 3 + rr(-.3, .3) : rr(3, 17); w2.push({ x, z: z(x, d), r: rr(-.6, .6) + (rnd() < .5 ? Math.PI : 0), s: rr(.45, 1.15), deita: 1 }); } scatter(scene, wrack(), w2, wrackMat, false);
  const lf = new Builder(); { // folha de amendoeira: oval, dobrada na nervura e enrolada na ponta
    const w = t => .034 * Math.pow(Math.sin(Math.PI * Math.pow(t, .8)), .8), y = t => .008 + .013 * Math.pow(Math.abs(t - .45) * 2, 2); for (let i = 0; i < 6; i++) for (const k of [-1, 1]) { const a = i / 6, b = (i + 1) / 6, p = (t, e) => [(t - .5) * .15, y(t) + e * .006, k * e * w(t)]; lf.quad(p(a, 0), p(b, 0), p(b, 1), p(a, 1), C(k > 0 ? '#84512f' : '#965c32').multiplyScalar(.8 + .3 * a)); } } const l2 = []; for (let i = 0; i < 420; i++) { const x = rr(-90, 100); l2.push({ x, z: z(x, rr(1.5, 18)), r: rnd() * 6, s: rr(.7, 1.4) }); } scatter(scene, lf.build(.8), l2, leafMat, false);

  return { boat, lia, biu };
}

/* ---------- luz ao longo do dia ---------- */
const K = [ // hora, zênite, horizonte, sol, força do sol, luz ambiente, claridade
  [4.6, '#101a38', '#2b3352', '#5a6a9a', .25, .35, .06], [5.5, '#4a78b8', '#f3c39c', '#ffc088', 2.2, 1.6, .8], [7, '#3f7cc8', '#c3dbe8', '#ffe2b8', 2.9, 1.9, 1],
  [12, '#2f6fc4', '#b5d5ea', '#fff4e2', 3.3, 2.1, 1], [15.6, '#3a74c0', '#c2d6e2', '#ffe6bd', 3, 1.9, 1], [17.2, '#4a69a6', '#f4b982', '#ffab5c', 2.2, 1.5, .8], [18.1, '#2a3566', '#c9735e', '#ff7a4a', .7, 1, .32], [19, '#0c1430', '#232c4c', '#6a7cb0', .3, .4, .06], [24, '#0a1028', '#1a2240', '#6a7cb0', .3, .35, .05]
].map(k => [k[0], C(k[1]), C(k[2]), C(k[3]), ...k.slice(4)]);
export function setTime(h, sun, hemi, fog) {
  let i = 0; while (i < K.length - 2 && K[i + 1][0] < h) i++;
  const a = K[i], b = K[i + 1], t = clamp((h - a[0]) / (b[0] - a[0]));
  U.zen.value.copy(a[1]).lerp(b[1], t); U.hor.value.copy(a[2]).lerp(b[2], t); U.sunCol.value.copy(a[3]).lerp(b[3], t); U.day.value = lerp(a[6], b[6], t); lampMat.emissiveIntensity = 3.5 * (1 - sstep(.3, .85, U.day.value));
  const g = Math.PI * (h - 5.3) / 12.8; U.sun.value.set(.38, Math.sin(g), -Math.cos(g)).normalize();
  sun.color.copy(U.sunCol.value); sun.intensity = lerp(a[4], b[4], t); hemi.intensity = lerp(a[5], b[5], t); hemi.color.copy(U.zen.value).lerp(C('#fff'), .55); fog.color.copy(U.hor.value);
  return U.sun.value;
}
