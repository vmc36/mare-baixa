// Carrega modelos e texturas e monta mãos, pessoas e materiais realistas. Créditos em assets/CREDITOS.txt
import * as THREE from 'three';
import { GLTFLoader } from './vendor/loaders/GLTFLoader.js';
import { clone } from './vendor/utils/SkeletonUtils.js';
const gl = new GLTFLoader(), tl = new THREE.TextureLoader(), A = './assets/';
export const AS = {};
export async function loadAssets(progress) {
  const jobs = [], tex = (n, f, srgb = true, rep = true) => jobs.push(tl.loadAsync(A + f).then(t => { t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace; if (rep) t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; AS[n] = t; }));
  for (const [n, f] of Object.entries({ plank: 'brown_planks_09', tile: 'clay_roof_tiles_02', sand: 'coast_sand_01', cobble: 'cobblestone_floor_04', plaster: 'painted_plaster_wall', bark: 'palm_tree_bark', thatch: 'thatch_roof_angled' })) { tex(n, f + '_d.jpg'); tex(n + 'N', f + '_n.jpg', false); }
  for (const n of ['shrub_04', 'fern_02', 'weed_plant_02']) tex(n, n + '_d.jpg', true);
  for (const n of ['f008_body', 'f008_head', 'm110_body', 'm110_head']) { tex(n, n + '_color.jpg'); tex(n + 'N', n + '_normal.jpg', false); }
  tex('f008_opacity', 'f008_opacity.png'); tex('bush', 'bush.webp', true, false);
  for (const n of ['left', 'right', 'lia', 'biu', 'plants']) jobs.push(gl.loadAsync(`${A}${n}.glb`).then(g => { AS[n] = g.scene; }));
  let k = 0; await Promise.all(jobs.map(j => j.then(() => progress(++k / jobs.length))));
  AS.bush.premultiplyAlpha = true; AS.bush.needsUpdate = true;
}

/* ---------- ossos: gira em torno de um eixo do modelo, a partir da pose original ---------- */
const V = (x, y, z) => new THREE.Vector3(x, y, z), Q = () => new THREE.Quaternion();
function rig(root) { // guarda a pose de descanso
  root.updateMatrixWorld(true); const inv = root.getWorldQuaternion(Q()).invert(), m = {};
  root.traverse(b => { if (b.isBone || b.userData.j) m[b.name] = { b, q: b.quaternion.clone(), p: inv.clone().multiply(b.parent.getWorldQuaternion(Q())).invert() }; }); return m;
}
const turn = (r, axis, ang) => r.b.quaternion.copy(Q().setFromAxisAngle(axis.clone().applyQuaternion(r.p), ang).multiply(r.q));
const turn2 = (r, a1, g1, a2, g2) => r.b.quaternion.copy(Q().setFromAxisAngle(a2.clone().applyQuaternion(r.p), g2).multiply(Q().setFromAxisAngle(a1.clone().applyQuaternion(r.p), g1)).multiply(r.q));

/* ---------- mãos ---------- */
let skinMat, sleeveMat;
function noiseTex(size, draw) { const c = document.createElement('canvas'); c.width = c.height = size; draw(c.getContext('2d'), size); const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; return t; }
function mats() {
  const pore = noiseTex(256, (g, s) => { g.fillStyle = '#808080'; g.fillRect(0, 0, s, s); for (let i = 0; i < 5200; i++) { const v = 95 + Math.random() * 70 | 0; g.strokeStyle = `rgba(${v},${v},${v},.5)`; const x = Math.random() * s, y = Math.random() * s, a = Math.random() < .5 ? .8 : -.8; g.beginPath(); g.moveTo(x, y); g.lineTo(x + 5 * Math.cos(a), y + 5 * Math.sin(a)); g.stroke(); } }); pore.repeat.set(3, 3);
  const tone = noiseTex(256, (g, s) => { g.fillStyle = '#fff'; g.fillRect(0, 0, s, s); for (let i = 0; i < 90; i++) { const x = Math.random() * s, y = Math.random() * s, r = 14 + Math.random() * 40, l = g.createRadialGradient(x, y, 0, x, y, r); l.addColorStop(0, Math.random() < .5 ? 'rgba(190,120,95,.16)' : 'rgba(110,80,70,.13)'); l.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = l; g.fillRect(0, 0, s, s); } }); tone.colorSpace = THREE.SRGBColorSpace;
  skinMat = new THREE.MeshPhysicalMaterial({ color: '#8a5638', map: tone, bumpMap: pore, bumpScale: 1.1, roughness: .6, sheen: .25, sheenColor: new THREE.Color('#c96b4a'), sheenRoughness: .5 });
  const weave = noiseTex(256, (g, s) => { g.fillStyle = '#777'; g.fillRect(0, 0, s, s); for (let y = 0; y < s; y += 4) for (let x = 0; x < s; x += 4) { g.fillStyle = (x + y) % 8 ? '#8a8a8a' : '#606060'; g.fillRect(x, y, 3, 3); } }); weave.repeat.set(7, 12);
  sleeveMat = new THREE.MeshStandardMaterial({ color: '#5f7f97', bumpMap: weave, bumpScale: 1.2, roughness: .95, side: THREE.DoubleSide });
}
const smooth = (a, b, v) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
function sleeve() { // manga com dobras de tecido, do punho ao cotovelo (eixo +z)
  const g = new THREE.CylinderGeometry(1, 1, 1, 40, 60, true), p = g.attributes.position; g.rotateX(Math.PI / 2);
  for (let i = 0; i < p.count; i++) {
    const t = p.getZ(i) + .5, a = Math.atan2(p.getY(i), p.getX(i)), f = .0034 * Math.sin(t * 46 + Math.sin(a * 2) * 1.7) * smooth(.06, .25, t) * (1 - t * .5) + .0025 * Math.sin(a * 3 + t * 14), cuff = t < .055 ? .0025 : 0;
    const r = .0285 + .019 * smooth(0, .7, t) + f + cuff; p.setXYZ(i, Math.cos(a) * r * 1.08, Math.sin(a) * r * .92 - t * .012, t * .6);
  }
  g.computeVertexNormals(); return g;
}
let sleeveG; const X = V(1, 0, 0);
// side: -1 esquerda, 1 direita. Quadro final: dedos em -z, dorso em +y, polegar para -x*side.
// Sem R: mão aberta com dobra leve. Com R: a mão fecha por contato em volta de um cabo de raio R que passa pela origem.
export function realHand(side, curl = .16, R = 0, { phi = .45, dev = .4 } = {}) {
  if (!skinMat) { mats(); sleeveG = sleeve(); }
  const src = clone(side < 0 ? AS.left : AS.right), g = new THREE.Group(), fix = new THREE.Group(); src.position.set(0, 0, 0); src.updateMatrixWorld(true);
  const J = {}; let sk; src.traverse(o => { if (/wrist|finger|thumb/.test(o.name)) { o.userData.j = 1; J[o.name] = o; } if (o.isSkinnedMesh) sk = o; });
  const F = ['index-finger', 'middle-finger', 'ring-finger', 'pinky-finger'], par = (c, p) => J[c] && J[p] && J[p].attach(J[c]);
  for (const f of F) { par(f + '-tip', f + '-phalanx-distal'); par(f + '-phalanx-distal', f + '-phalanx-intermediate'); par(f + '-phalanx-intermediate', f + '-phalanx-proximal'); par(f + '-phalanx-proximal', f + '-metacarpal'); par(f + '-metacarpal', 'wrist'); }
  par('thumb-tip', 'thumb-phalanx-distal'); par('thumb-phalanx-distal', 'thumb-phalanx-proximal'); par('thumb-phalanx-proximal', 'thumb-metacarpal'); par('thumb-metacarpal', 'wrist');
  const m = rig(src), ax = V(0, 0, 1), s = side; // eixo de dobra no modelo: dedos em -y, palma em -x (direita)
  src.traverse(o => { if (o.isMesh) { o.material = skinMat; o.frustumCulled = false; } });
  fix.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(V(0, s, 0), V(0, 0, 1), V(s, 0, 0))); fix.add(src); g.add(fix); g.updateMatrixWorld(true);
  const at = n => J[n].getWorldPosition(V(0, 0, 0)), c = V(0, 0, 0);
  if (!R) {
    F.forEach((f, i) => { const k = curl * (1 + i * .03); turn(m[f + '-phalanx-proximal'], ax, -s * (.12 + k * 1.02)); turn(m[f + '-phalanx-intermediate'], ax, -s * (.16 + k * 1.32)); turn(m[f + '-phalanx-distal'], ax, -s * (.1 + k * .82)); });
    turn2(m['thumb-metacarpal'], V(0, 1, 0), s * curl * .45, ax, -s * curl * .12); c.copy(at('wrist')).lerp(at('middle-finger-phalanx-proximal'), .86);
  } else {
    // vértices agrupados pelo osso que mais os move
    const G = {}, si = sk.geometry.attributes.skinIndex, sw = sk.geometry.attributes.skinWeight, N = si.count, v = V(0, 0, 0);
    for (let i = 0; i < N; i++) { let b = 0; for (let k = 1; k < 4; k++) if (sw.getComponent(i, k) > sw.getComponent(i, b)) b = k; (G[sk.skeleton.bones[si.getComponent(i, b)].name] ??= []).push(i); }
    const vert = i => { v.fromBufferAttribute(sk.geometry.attributes.position, i); sk.applyBoneTransform(i, v); return v.applyMatrix4(sk.matrixWorld); };
    // o cabo cruza a palma na diagonal, saindo pelo lado do polegar
    const t = V(-s * Math.cos(phi), 0, -Math.sin(phi)), n = V(Math.sin(phi) * -s, 0, Math.cos(phi)), o = at('middle-finger-phalanx-proximal'); o.z += .008 + R * .5;
    let y = 1; for (const k in G) if (/metacarpal|wrist/.test(k) && !/thumb/.test(k)) for (const i of G[k]) { const q = vert(i), u = (q.x - o.x) * n.x + (q.z - o.z) * n.z; if (Math.abs(u) < R && q.y < o.y + .004) y = Math.min(y, q.y - Math.sqrt(R * R - u * u)); }
    o.y = y + .001; c.copy(o);
    const gap = i => { const q = vert(i).sub(o), k = q.dot(t); return Math.sqrt(Math.max(0, q.lengthSq() - k * k)) - R; }; // distância da pele ao cabo
    const near = names => { g.updateMatrixWorld(true); let d = 1; for (const k of names) for (const i of G[k] || []) d = Math.min(d, gap(i)); return d; };
    for (const f of F) { // fecha junta por junta até encostar
      const P = ['proximal', 'intermediate', 'distal'].map(k => `${f}-phalanx-${k}`), lim = [1.5, 1.75, 1.15];
      P.forEach((b, j) => { const rest = P.slice(j).concat(f + '-tip'); let a = j ? 0 : -.25, best = a; for (; a <= lim[j]; a += .035) { turn(m[b], ax, -s * a); if (near(j < 2 ? [b] : rest) < -.0006) break; best = a; } turn(m[b], ax, -s * best); });
    }
    // polegar: procura a pose que passa por fora do cabo e pousa sobre os dedos, sem entrar em nenhum dos dois
    const TB = ['thumb-metacarpal', 'thumb-phalanx-proximal', 'thumb-phalanx-distal'], rest = TB.map(b => J[b].quaternion.clone()), inv = TB.map(b => m[b].p), e = new THREE.Euler(), tv = [...(G[TB[1]] || []), ...(G[TB[2]] || []), ...(G['thumb-tip'] || [])];
    g.updateMatrixWorld(true); const seg = ['index-finger', 'middle-finger'].flatMap(f => { const a = at(f + '-phalanx-proximal'), b = at(f + '-phalanx-intermediate'), d = at(f + '-phalanx-distal'), k = at(f + '-tip'); return [[a, b, .0095], [b, d, .0085], [d, k, .0075]]; }).map(([a, b, r]) => ({ l: new THREE.Line3(a, b), r }));
    const tgt = o.clone().addScaledVector(t, .036).add(V(0, -R - .009, 0)).addScaledVector(n, -R * .3), near3 = V(0, 0, 0), x = [0, 0, 0, 0, 0, 0, 0];
    const cost = () => { TB.forEach((b, i) => { e.set(...(i ? [x[i * 2 + 1], x[i * 2 + 2] * .35, 0] : [x[0], x[1], x[2]])); const q = Q().setFromEuler(e); J[b].quaternion.copy(inv[i].clone().multiply(Q().setFromAxisAngle(V(0, 0, 1), 0)).multiply(q).multiply(inv[i].clone().invert()).multiply(rest[i])); }); g.updateMatrixWorld(true);
      let k = at('thumb-tip').distanceToSquared(tgt) * 9e3, w = 0; for (const i of tv) { const d = gap(i) - .001; if (d < 0) w += d * d * 6; vert(i); for (const h of seg) { h.l.closestPointToPoint(v, true, near3); const q = near3.distanceTo(v) - h.r; if (q < 0) w += q * q; } } k += w * 4e7 / tv.length; for (let i = 0; i < 7; i++) { k += x[i] * x[i] * .25; const z = Math.abs(x[i]) - 1.2; if (z > 0) k += z * z * 60; } return k; };
    let bst = cost(); for (let st = .4; st > .02; st *= .6) for (let r = 0; r < 3; r++) for (let i = 0; i < 7; i++) for (const d of [st, -st]) { x[i] += d; const k = cost(); if (k < bst) bst = k; else x[i] -= d; } cost();
    let pen = 0; const by = {}; for (const k in G) for (const i of G[k]) { const d = -gap(i) * 1000; if (d > .5) by[k] = Math.max(by[k] || 0, +d.toFixed(1)); pen = Math.max(pen, d); } g.userData.pen = { mm: +pen.toFixed(2), by, thumb: +(at('thumb-tip').distanceTo(tgt) * 1000).toFixed(1) };
  }
  const w = at('wrist'); fix.position.sub(c); const sl = new THREE.Mesh(sleeveG, sleeveMat); sl.position.copy(w).sub(c); sl.rotation.y = R ? s * dev : 0; sl.position.add(V(0, 0, -.004)); sl.frustumCulled = false; g.add(sl);
  g.traverse(o => { o.castShadow = false; }); return g;
}
// mão em volta de um cabo de raio R que passa em -z pela origem; roll gira a pegada em torno do cabo
export function gripHand(side, R, roll = 2.7, o = {}) { const phi = o.phi ?? .45, h = realHand(side, 1, R, { phi, ...o }), r = new THREE.Group(); h.rotation.y = -side * (Math.PI / 2 - phi); r.rotation.z = -side * roll; r.add(h); r.userData.pen = h.userData.pen; return r; }

/* ---------- pessoas ---------- */
export function realPerson(n) {
  const src = AS[n], g = new THREE.Group(), k = n === 'lia' ? 'f008' : 'm110'; src.scale.setScalar(.01); src.rotation.y = Math.PI; g.add(src); g.updateMatrixWorld(true);
  const mat = nm => { const part = /head/.test(nm) ? 'head' : /opac/.test(nm) ? 'opacity' : 'body', t = `${k}_${part}`; return new THREE.MeshStandardMaterial({ map: AS[t], normalMap: AS[t + 'N'] || null, roughness: part === 'head' ? .62 : .85, ...(part === 'opacity' ? { alphaTest: .35, side: THREE.DoubleSide, alphaToCoverage: true } : {}) }); };
  src.traverse(o => { if (o.isMesh) { o.material = Array.isArray(o.material) ? o.material.map(m => mat(m.name)) : mat(o.material.name); o.castShadow = o.receiveShadow = true; o.frustumCulled = false; } });
  const m = rig(g), b = x => m['Bip01_' + x], Z = V(0, 0, 1), Y = V(0, 1, 0);
  // modelo já virado para -z: braço direito dele em +x
  for (const [s, sg] of [['L', -1], ['R', 1]]) { turn2(b(s + '_UpperArm'), Z, -sg * .62, X, .28); turn2(b(s + '_Forearm'), Z, -sg * .1, X, .95); for (const f of [1, 2, 3, 4]) { const r = m[`Bip01_${s}_Finger${f}`]; if (r) turn(r, Z, -sg * .25); } }
  let look = 0, wave = 0;
  g.userData.update = (t, yaw, wv, dt) => { look += (yaw - look) * Math.min(1, dt * 4); wave += ((wv ? 1 : 0) - wave) * Math.min(1, dt * 4); const br = Math.sin(t * 1.6 + (n === 'lia' ? 1 : 0)); turn(b('Spine1'), X, br * .012); turn2(b('Neck'), Y, look * .35, X, br * .01); turn(b('Head'), Y, look * .5);
    turn2(b('R_UpperArm'), Z, -.62 + wave * 1.0, X, .28 + wave * .75); turn2(b('R_Forearm'), Z, -.1 + wave * (.95 + Math.sin(t * 7) * .22), X, .95 + wave * .75); const bl = t % 4.3 < .13 ? 1 : 0; for (const e of ['LEyeBlinkTop', 'REyeBlinkTop']) if (b(e)) turn(b(e), X, bl * .5); };
  return g;
}

// malha de rede: losangos de linha com nós, recortados por transparência
let netT; export function netMat(color, rx, ry, o = {}) {
  netT ??= (() => { const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d'); g.lineCap = 'round'; g.strokeStyle = '#fff'; g.lineWidth = 9; for (const [a, b, d, e] of [[0, 64, 64, 0], [64, 0, 128, 64], [128, 64, 64, 128], [64, 128, 0, 64]]) { g.beginPath(); g.moveTo(a, b); g.lineTo(d, e); g.stroke(); } g.fillStyle = '#fff'; for (const [x, y] of [[0, 64], [64, 0], [128, 64], [64, 128]]) { g.beginPath(); g.arc(x, y, 9, 0, 7); g.fill(); } return c; })();
  const t = new THREE.CanvasTexture(netT); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rx, ry); t.anisotropy = 8; return new THREE.MeshBasicMaterial({ color, alphaMap: null, map: t, transparent: true, side: THREE.DoubleSide, depthWrite: false, ...o });
}
