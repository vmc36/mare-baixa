// Maré Baixa — efeitos compartilhados: espraiamento, vento, ar, cor, sonda do céu, ondulações e tremor de câmera
// Cada bloco aponta em TECNICAS.md para a página de referência que foi lida.
import * as THREE from 'three';

/* ---------- ondas de praia: o mesmo relógio serve à água, à areia e ao som ---------- */
export const WAVE = 7; // período em segundos; não muda com a profundidade
const wOff = x => .6 * Math.sin(x * .045) + .35 * Math.sin(x * .11 + 2);
export const swashPhase = (x, t) => { const p = t / WAVE + wOff(x); return p - Math.floor(p); }; // 0 = a onda acabou de chegar
export const SWASH = `
float wPh(float x,float t){return t/${WAVE.toFixed(1)}+.6*sin(x*.045)+.35*sin(x*.11+2.);}
float wReach(float n,float x){return .05+.07*h2(vec2(n,3.7))+.035*(n2(vec2(x*.3,n*7.3))-.5);} // subida vertical, em metros
float wUp(float s){float a=1.-min(s/.35,1.);return s<.35?1.-a*a:1.-pow((s-.35)/.65,1.7);}      // sobe freando, desce acelerando
`;

/* ---------- vento: alísio de sudeste com rajadas que viajam pela praia ---------- */
export const WIND = `
vec3 windAt(vec3 o,vec3 p,float w){vec2 dir=vec2(-.8,.6);float ph=o.x*.7+o.z,q=dot(o.xz,dir)-uTime*6.;
float g=.5+.32*sin(q*.13)+.18*sin(q*.31+dot(o.xz,vec2(.6,.8))*.09);g=g*g*1.5+.12;
float gal=sin(uTime*2.1+ph+p.y),fo=sin(uTime*5.3+p.z*3.+ph);
vec2 d=dir*(g*.34+gal*(.05+.09*g))+vec2(.6,.8)*fo*(.02+.05*g);
return vec3(d.x,-.12*g+.045*sin(uTime*3.7+ph+p.x*2.),d.y)*w;}
`;
// o vento é calculado no mundo e trazido para o eixo de cada planta girada
export const WIND_APPLY = `
#ifdef USE_INSTANCING
{mat3 im=mat3(instanceMatrix);transformed+=transpose(im)*windAt(instanceMatrix[3].xyz,position,sw)/vec3(dot(im[0],im[0]),dot(im[1],im[1]),dot(im[2],im[2]));}
#else
transformed+=windAt(position*.5,position,sw);
#endif`;
// folha fina deixa passar o sol: termo do verso + brilho contra a luz
export const TRANSLUZ = `#include <lights_fragment_end>
#if NUM_DIR_LIGHTS > 0
{vec3 Lt=directionalLights[0].direction,Vt=normalize(vViewPosition);float wr=clamp(dot(-normal,Lt)*.6+.4,0.,1.),br=pow(clamp(dot(Vt,-Lt),0.,1.),4.);
reflectedLight.directDiffuse+=directionalLights[0].color*diffuseColor.rgb*vec3(.8,1.,.28)*(.07*wr+.34*br);}
#endif`;

/* ---------- ar e cor: valem para todos os materiais, sem passe extra ---------- */
export const AR = 'exp(-DIST*vec3(.00085,.00115,.0017))'; // o azul se espalha mais, então o longe esfria
export function patchChunks() {
  const c = THREE.ShaderChunk;
  c.fog_vertex = '#ifdef USE_FOG\nvFogDepth=length(mvPosition.xyz);\n#endif';
  c.opaque_fragment += `\n#ifdef USE_FOG\n{vec3 aT=${AR.replace('DIST', 'vFogDepth')};gl_FragColor.rgb=gl_FragColor.rgb*aT+fogColor*(1.-aT);}\n#endif\n`;
  c.fog_fragment = '';
  // curva filmica seguida de um CDL (slope, offset, power, saturação) no sinal já perceptual
  c.tonemapping_pars_fragment = c.tonemapping_pars_fragment.replace(/vec3 CustomToneMapping\(\s*vec3 color\s*\)\s*\{\s*return color;\s*\}/, `vec3 CustomToneMapping(vec3 color){
vec3 c=pow(max(ACESFilmicToneMapping(color),0.),vec3(1./2.2));
c=pow(clamp(c*vec3(1.045,1.03,1.015)+vec3(-.022,-.016,-.004),0.,1.),vec3(1.07,1.06,1.03));
float Y=dot(c,vec3(.2126,.7152,.0722));c=clamp(Y+(c-Y)*1.24,0.,1.);return pow(c,vec3(2.2));}`);
  return c.tonemapping_pars_fragment.includes('ACESFilmicToneMapping(color)');
}

/* ---------- sonda do céu: uma face por quadro, lida pela água e pela areia molhada ---------- */
export function skyProbe(rend, sky, U) {
  const rt = new THREE.WebGLCubeRenderTarget(128, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter }), sc = new THREE.Scene(), cc = new THREE.CubeCamera(.1, 50, rt);
  sc.add(sky); cc.update(rend, sc); U.sky.value = rt.texture; let f = 0;
  return () => { const o = rend.getRenderTarget(), tm = rend.toneMapping; rend.toneMapping = THREE.NoToneMapping; rt.texture.generateMipmaps = f === 5; rend.setRenderTarget(rt, f); rend.render(sc, cc.children[f]); rend.setRenderTarget(o); rend.toneMapping = tm; f = (f + 1) % 6; };
}

/* ---------- ondulações: poucos anéis analíticos em volta de pés, boia e respingos ---------- */
export const RIP = Array.from({ length: 8 }, () => new THREE.Vector4(0, 0, -99, 0)); let ri = 0;
export const ripple = (x, z, t, amp = 1) => { RIP[ri].set(x, z, t, amp); ri = (ri + 1) % RIP.length; };

/* ---------- tremor de câmera por trauma: some à pose só na hora de desenhar ---------- */
const calm = matchMedia('(prefers-reduced-motion: reduce)');
export const shake = { T: 0, hold: 0, add(v) { this.T = Math.min(1, this.T + v); }, apply(cam, t, dt) {
  this.T = Math.max(0, this.T - dt * 1.1); const s = Math.max(this.T * this.T, this.hold); if (s < .0004 || calm.matches) return;
  const n = (a, b, c) => .6 * Math.sin(t * a + c) + .4 * Math.sin(t * b + c * 2.7);
  cam.rotation.x += s * .022 * n(31, 47, 1); cam.rotation.y += s * .02 * n(27, 53, 4); cam.rotation.z += s * .03 * n(23, 41, 9);
} };
