// Sons gerados na hora (sem arquivos)
let ac, master, nb, surf, lp, gBase, gWave, gLeaf; const last = {};
export function initAudio() {
  if (ac) { ac.resume(); return; }
  try {
    ac = new (window.AudioContext || window.webkitAudioContext)(); master = ac.createGain(); master.gain.value = .5;
    const lim = ac.createDynamicsCompressor(); lim.threshold.value = -9; lim.knee.value = 6; lim.ratio.value = 16; lim.attack.value = .003; lim.release.value = .2; master.connect(lim).connect(ac.destination); // segura os picos na beira d'água
   
    nb = ac.createBuffer(1, ac.sampleRate * 4, ac.sampleRate); const d = nb.getChannelData(0); let l = 0; for (let i = 0; i < d.length; i++) { l = l * .96 + (Math.random() * 2 - 1) * .2; d[i] = l; }
    // mar: fonte posicionada na beira d'água; grave contínuo + chiado que sobe e desce com cada onda
    surf = pan(null, 7, .75); lp = ac.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 9000; surf.connect(lp).connect(master);
    const loop = (type, f, q, out) => { const s = ac.createBufferSource(), b = ac.createBiquadFilter(), v = ac.createGain(); s.buffer = nb; s.loop = true; s.loopStart = Math.random(); b.type = type; b.frequency.value = f; b.Q.value = q; v.gain.value = 0; s.connect(b).connect(v).connect(out); s.start(0, Math.random() * 3); return v; };
    gBase = loop('lowpass', 420, .5, surf); gWave = loop('bandpass', 1500, .45, surf); gLeaf = loop('bandpass', 3400, .6, master);
  } catch { ac = null; }
}
// posição no mundo -> ouvido: HRTF e queda com a distância
function pan(p, ref = 4, roll = 1) { const n = ac.createPanner(); n.panningModel = 'HRTF'; n.distanceModel = 'inverse'; n.refDistance = ref; n.rolloffFactor = roll; if (p) put(n, p); return n; }
const put = (n, p) => { if (n.positionX) { const t = ac.currentTime; n.positionX.setTargetAtTime(p.x, t, .05); n.positionY.setTargetAtTime(p.y, t, .05); n.positionZ.setTargetAtTime(p.z, t, .05); } else n.setPosition(p.x, p.y, p.z); };
const at = (p, ref) => { if (!p || !ac) return master; const n = pan(null, ref); if (n.positionX) { n.positionX.value = p.x; n.positionY.value = p.y; n.positionZ.value = p.z; } else n.setPosition(p.x, p.y, p.z); n.connect(master); setTimeout(() => n.disconnect(), 3000); return n; };
export function ambient(o) {
  if (!ac) return; const t = ac.currentTime, L = ac.listener, f = o.fwd, ux = 0, k = (p, v, c = .12) => p.setTargetAtTime(v, t, c); // sempre suavizado, para não estalar
  if (L.positionX) { k(L.positionX, o.cam.x, .03); k(L.positionY, o.cam.y, .03); k(L.positionZ, o.cam.z, .03); k(L.forwardX, f.x, .03); k(L.forwardY, f.y, .03); k(L.forwardZ, f.z, .03); k(L.upX, ux, .03); k(L.upY, 1, .03); k(L.upZ, 0, .03); } else { L.setPosition(o.cam.x, o.cam.y, o.cam.z); L.setOrientation(f.x, f.y, f.z, 0, 1, 0); }
  put(surf, { x: o.cam.x, y: 0, z: Math.min(o.sea.z, o.cam.z - .5) });
  const s = o.phase, onda = s < .35 ? 1 - (1 - s / .35) ** 2 * .75 : Math.exp(-(s - .35) * 3.2); // quebra, corre, recua
  last.onda = onda; last.corte = 9000 * Math.pow(.09, o.oclusao); last.folhas = .1 * o.mato * (.25 + o.rajada);
  k(gBase.gain, .5 + .22 * onda); k(gWave.gain, .07 + .72 * onda); k(lp.frequency, last.corte, .25); k(gLeaf.gain, last.folhas, .3);
}
export const audioState = () => ({ ctx: ac?.state, ...last });
export function muted(m) { if (master) master.gain.value = m ? 0 : .5; }
function tone(type, f0, f1, t, v, dl = 0, out = master) { if (!ac) return; const o = ac.createOscillator(), g = ac.createGain(), n = ac.currentTime + dl; o.type = type; o.frequency.setValueAtTime(f0, n); o.frequency.exponentialRampToValueAtTime(f1, n + t); g.gain.setValueAtTime(.0001, n); g.gain.exponentialRampToValueAtTime(v, n + .015); g.gain.exponentialRampToValueAtTime(.0001, n + t); o.connect(g).connect(out); o.start(n); o.stop(n + t + .02); }
function hiss(f, t, v, q = 1, out = master) { if (!ac) return; const s = ac.createBufferSource(), b = ac.createBiquadFilter(), g = ac.createGain(), n = ac.currentTime; s.buffer = nb; b.type = 'bandpass'; b.frequency.value = f; b.Q.value = q; g.gain.setValueAtTime(v, n); g.gain.exponentialRampToValueAtTime(.0001, n + t); s.connect(b).connect(g).connect(out); s.start(n, Math.random() * 2); s.stop(n + t); }
export const sfx = {
  dig: () => hiss(900, .22, 2), step: (dep = 0) => dep > .02 ? (hiss(1100, .22, 1.1 + dep), hiss(420, .16, .7)) : hiss(600, .09, .4), splash: p => { const o = at(p, 5); hiss(1500, .5, 3.4, 1, o); hiss(500, .4, 2.3, 1, o); }, cast: () => hiss(2600, .3, 1.4, 2),
  reel: () => tone('square', 1500, 1200, .02, .025), bite: p => { const o = at(p, 9); tone('sine', 700, 1100, .12, .3, 0, o); tone('sine', 900, 1400, .12, .3, .12, o); },
  got: () => [523, 659, 784].forEach((f, i) => tone('triangle', f, f, .16, .25, i * .08)), fail: () => tone('triangle', 320, 130, .35, .25),
  cash: () => [988, 1319, 1760].forEach((f, i) => tone('triangle', f, f, .22, .18, i * .07)), snap: () => { hiss(3000, .12, 3); tone('square', 500, 90, .15, .15); },
  hawk: p => { const o = at(p, 9); tone('sawtooth', 2300, 1500, .55, .1, 0, o); tone('sawtooth', 2350, 1350, .7, .1, .6, o); }, bark: p => { const o = at(p, 5); tone('sawtooth', 420, 180, .12, .26, 0, o); tone('sawtooth', 440, 170, .13, .26, .22, o); },
  xo: () => { hiss(2800, .16, 2.4); tone('sawtooth', 240, 170, .32, .22, .12); }
};
