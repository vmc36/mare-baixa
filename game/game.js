// Maré Baixa — regras do jogo. Ajuste preços e dificuldade nas tabelas logo abaixo.
import * as THREE from 'three';
import { patchChunks, skyProbe, ripple, shake, swashPhase } from './efeitos.js';
import { sky, buildWorld, heightAt, coast, U, setTime, PLACES, colliders, walkable, pathX, fishMesh, raft, wood, std, box, cyl, ball, mesh, clamp, lerp, sstep, COROA, canvasTex } from './world.js';
import { makeDog, makeHawk, tickAnimals } from './animals.js';
import { loadAssets, realHand, gripHand, netMat } from './assets.js';
import { ic, kbd } from './icons.js';
import { initAudio, muted, sfx, ambient, audioState } from './audio.js';
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), $ = id => document.getElementById(id), R = (a, b) => a + Math.random() * (b - a), pick = a => a[Math.random() * a.length | 0];

/* ================= BALANCEAMENTO ================= */
const FISH = { // preço base, cor, tamanho visual, força na briga
  marisco: { n: 'Marisco', p: 4, c: '#cdbf9e', l: .09, k: 'marisco' }, unha: { n: 'Unha-de-velho', p: 9, c: '#8d9a7a', l: .13, k: 'marisco' }, siri: { n: 'Siri', p: 13, c: '#4f7f95', l: .2, k: 'siri' },
  sauna: { n: 'Saúna', p: 10, c: '#aebcc2', l: .2, f: .3 }, carapeba: { n: 'Carapeba', p: 21, c: '#c4ccbd', l: .28, f: .45 }, tainha: { n: 'Tainha', p: 24, c: '#93a4ad', l: .38, f: .5 },
  xareu: { n: 'Xaréu', p: 62, c: '#8fa6a8', l: .55, f: .75 }, camurim: { n: 'Camurim', p: 98, c: '#b3aa7c', l: .65, f: .85 }, cioba: { n: 'Cioba', p: 155, c: '#e0705c', l: .6, f: 1 }, chinelo: { n: 'Chinelo perdido', p: 1, c: '#2f7fd0', l: .28, k: 'chinelo', f: .1 }
};
const TOOLS = [['mao', 'Mãos', 0], ['ciscador', 'Ciscador', 45, 'Puxa os mariscos de uma área inteira, mais rápido.'], ['puca', 'Puçá', 70, 'Pega siri no raso. Chegue devagar, segurando C.'], ['vara', 'Vara de bambu', 130, 'Pesca saúna e carapeba perto da praia.'], ['tarrafa', 'Tarrafa', 380, 'Lance sobre a sombra do cardume e pegue várias tainhas.'], ['molinete', 'Molinete', 750, 'Arremesso longo e linha forte: xaréu e camurim.']];
const EXTRAS = [['caixa', 'Caixa térmica', 220, 'Leva 26 itens em vez de 12 e mantém o peixe fresco.'], ['caramelo', 'Adotar o Caramelo', 160, 'Late quando vê gavião e ajuda a espantar.'], ['jangada', 'Jangada', 1900, 'Alcance a coroa de areia e o mar fundo, onde vive a cioba.']];
const DAY = { start: 6, end: 20, minPerHour: .72 }; // minutos reais por hora do jogo
const HAWK = { first: 35, gap: [55, 100], circle: 6.5, dive: 2.3, flee: 5, cone: .86 };

const CATCH = { mao: ['marisco'], ciscador: ['marisco', 'marisco', 'marisco'], puca: ['siri'], vara: ['sauna', 'carapeba'], tarrafa: ['tainha', 'tainha', 'tainha'], molinete: ['xareu', 'camurim'] }; // o que aparece no cartão da loja
const ICOL = { marisco: '#a67c3d', unha: '#5f7a4a', siri: '#2f7f9e', sauna: '#7d95a3', carapeba: '#8c9a5e', tainha: '#4f7186', xareu: '#2f8f8a', camurim: '#a98a24', cioba: '#d2493a', chinelo: '#2f7fd0' };
const fi = (k, x) => ic(FISH[k].k === 'marisco' ? 'marisco' : FISH[k].k || 'peixe', ICOL[k], x), money = v => `${ic('moeda')} ${v}`;

/* ================= ESTADO ================= */
const SAVE = 'mare-baixa-v1';
const fresh = () => ({ day: 1, hour: DAY.start, money: 0, own: { mao: 1 }, bucket: [], dex: {}, sold: 0, dug: 0, tool: 'mao', order: null, demand: {}, won: 0 });
let S = fresh(); try { const d = JSON.parse(localStorage.getItem(SAVE)); if (d?.own) S = { ...fresh(), ...d }; } catch { }
const save = () => { try { localStorage.setItem(SAVE, JSON.stringify(S)); } catch { } };
const cap = () => S.own.caixa ? 26 : 12;
const tideAt = (h, d = S.day) => -.24 - .56 * Math.cos((h - 7.6 - (d - 1) * .8) / 12.4 * Math.PI * 2);
const freshness = i => clamp(1 - Math.max(0, i.age - 2) * (S.own.caixa ? .025 : .07), .35, 1);
const price = i => Math.max(1, Math.round(FISH[i.k].p * i.s * freshness(i) * (S.demand[i.k] || 1)));
function newDay() {
  S.demand = {}; for (const k in FISH) S.demand[k] = +R(.85, 1.2).toFixed(2);
  const can = ['marisco', S.own.puca && 'siri', S.own.vara && 'carapeba', S.own.tarrafa && 'tainha', S.own.molinete && 'xareu', S.own.jangada && 'cioba'].filter(Boolean), k = can.at(-1 - (Math.random() * Math.min(2, can.length) | 0));
  const n = { marisco: 6, siri: 4, carapeba: 3, tainha: 5, xareu: 2, cioba: 2 }[k]; S.order = { k, n, r: Math.round(FISH[k].p * n * .7) + 8, done: false };
}
if (!S.order) newDay();

{ const b = $('play'); b.disabled = true; await loadAssets(p => { b.style.background = `linear-gradient(90deg,#ffcf33 ${p * 100}%,#8fa3b8 ${p * 100}%)`; }); b.style.background = ''; b.disabled = false; }
/* ================= CENA ================= */
// contexto sem canal alfa: a cobertura parcial das folhas não pode deixar o fundo da página vazar
const glx = { alpha: false, depth: true, stencil: false, antialias: true, powerPreference: 'high-performance' }, rend = new THREE.WebGLRenderer({ canvas: $('c'), context: $('c').getContext('webgl2', glx) || undefined, ...glx });
let ratio = Math.min(devicePixelRatio, 1.5); rend.setPixelRatio(ratio); rend.shadowMap.enabled = true; rend.shadowMap.type = THREE.PCFShadowMap; rend.toneMapping = patchChunks() ? THREE.CustomToneMapping : THREE.ACESFilmicToneMapping; rend.toneMappingExposure = 1.02;
const scene = new THREE.Scene(); scene.fog = new THREE.Fog('#bcd6e8', 130, 900);
const cam = new THREE.PerspectiveCamera(68, 1, .04, 4000); cam.rotation.order = 'YXZ'; scene.add(cam);
const sun = new THREE.DirectionalLight('#fff', 3), hemi = new THREE.HemisphereLight('#cfe4ff', '#c9b48c', 1.3); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); Object.assign(sun.shadow.camera, { left: -38, right: 38, top: 38, bottom: -38, near: 1, far: 220 }); sun.shadow.bias = -.0006; sun.shadow.normalBias = .05; scene.add(sun, sun.target, hemi);
const W = buildWorld(scene), probe = skyProbe(rend, sky(true), U);
const resize = () => { rend.setSize(innerWidth, innerHeight, false); cam.aspect = innerWidth / innerHeight; cam.updateProjectionMatrix(); }; addEventListener('resize', resize); resize();

/* ================= JOGADOR E ENTRADA ================= */
const P = { pos: V(0, 0, coast(0) + 13), yaw: 0.35, pitch: -.06, y: 0, bob: 0, raft: false, speed: 0 };
const key = {}; let mouse = false, mode = 'menu', noLock = false, drag = false, hush = false;
const down = {}, press = k => { const v = down[k]; down[k] = 0; return v; };
addEventListener('keydown', e => {
  if (e.code === 'Tab') { e.preventDefault(); if (mode === 'play') openDex(); else if (mode === 'modal') closeModal(); return; }
  if (e.code === 'Escape' && mode === 'modal') return closeModal(); if (e.code === 'Escape' && mode === 'play' && noLock) return pause();
  if (mode !== 'play') return; if (!e.repeat) down[e.code] = 1; key[e.code] = 1; if (['Space', 'ArrowUp', 'ArrowDown'].includes(e.code)) e.preventDefault();
  const n = +e.key; if (n >= 1 && n <= 6) setTool(TOOLS[n - 1][0]); if (e.code === 'KeyM' && !e.repeat) { hush = !hush; muted(hush); toast(ic('som') + ic(hush ? 'nao' : 'ok')); }
});
addEventListener('keyup', e => key[e.code] = 0); addEventListener('blur', () => { for (const k in key) key[k] = 0; mouse = false; });
$('c').addEventListener('mousedown', e => { if (mode !== 'play') return; if (!noLock && !document.pointerLockElement) return lock(); if (e.button === 0) { mouse = true; down.mouse = 1; } drag = true; });
addEventListener('mouseup', () => { if (mouse) down.up = 1; mouse = false; drag = false; });
addEventListener('mousemove', e => { if (mode !== 'play' || !(document.pointerLockElement || (noLock && drag))) return; const k = noLock ? .005 : .0022; P.yaw -= clamp(e.movementX, -200, 200) * k; P.pitch = clamp(P.pitch - clamp(e.movementY, -200, 200) * k, -1.45, 1.4); });
addEventListener('wheel', e => { if (mode !== 'play') return; const o = TOOLS.filter(t => S.own[t[0]]), i = o.findIndex(t => t[0] === S.tool); setTool(o[(i + (e.deltaY > 0 ? 1 : o.length - 1)) % o.length][0]); }, { passive: true });
const failLock = () => { if (!noLock) { noLock = true; toast(ic('mouse') + ic('anda') + ic('olho')); } };
function lock() { if (noLock) return; try { const p = $('c').requestPointerLock(); p?.catch?.(failLock); } catch { failLock(); } }
document.addEventListener('pointerlockerror', failLock); document.addEventListener('pointerlockchange', () => { if (!document.pointerLockElement && mode === 'play') pause(); });
function play() { initAudio(); mode = 'play'; $('menu').classList.remove('on'); $('hud').classList.add('on'); lock(); }
function pause() { mode = 'menu'; $('play').textContent = 'Continuar pescando'; $('menu').classList.add('on'); $('hud').classList.remove('on'); save(); }
$('play').onclick = play; let sure = 0;
$('reset').onclick = () => { if (!sure) { sure = 1; $('reset').textContent = 'Apagar o progresso?'; setTimeout(() => { sure = 0; $('reset').textContent = 'Começar do zero'; }, 3500); return; } S = fresh(); newDay(); save(); location.reload(); };

/* ================= INTERFACE ================= */
function toast(t, bad) { const e = document.createElement('div'); e.className = 't' + (bad ? ' bad' : ''); e.innerHTML = t; $('toasts').append(e); while ($('toasts').children.length > 5) $('toasts').firstChild.remove(); setTimeout(() => e.remove(), 3600); }
const last_ = {}, txt = (id, v) => { if (last_[id] !== v) { last_[id] = v; $(id).innerHTML = v; } };
function hotbar() { $('hot').innerHTML = TOOLS.map((t, i) => `<div class="s ${S.tool === t[0] ? 'a' : ''} ${S.own[t[0]] ? '' : 'l'}" title="${t[1]}">${ic(t[0])}${S.own[t[0]] ? `<b>${i + 1}</b>` : `<small>${ic('moeda')}${t[2]}</small>`}</div>`).join(''); }
$('keys').innerHTML = [['WASD', 'anda', 'Andar'], ['Shift', 'corre', 'Correr'], ['C', 'siri', 'Andar de mansinho'], ['1-6', 'vara', 'Trocar ferramenta'], ['', 'mouse', 'Usar'], ['E', 'loja', 'Interagir'], ['F', 'grito', 'Espantar gavião'], ['Tab', 'livro', 'Caderneta']].map(k => `<div title="${k[2]}" aria-label="${k[2]}: ${k[0] || 'mouse'}">${k[0] ? kbd(k[0]) : ''}${ic(k[1])}${k[0] ? '' : ic('mao')}</div>`).join('');
$('f1').innerHTML = ic('anzol'); $('f2').innerHTML = ic('peixe');
function modal(title, side, html) { mode = 'modal'; mouse = false; for (const k in key) key[k] = 0; $('modal').innerHTML = `<div class="card"><header><h2>${title}</h2><span>${side}</span></header><main>${html}</main></div>`; $('modal').classList.add('on'); if (document.pointerLockElement) document.exitPointerLock(); }
function closeModal() { $('modal').classList.remove('on'); mode = 'play'; for (const k in down) down[k] = 0; lock(); }
$('modal').addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; const [a, v] = b.dataset.a.split(':'); if (a === 'x') closeModal(); if (a === 'sell') sell(); if (a === 'ped') deliver(); if (a === 'buy') buy(v); if (a === 'sleep') { closeModal(); sleep(); } });
const X = `<button data-a="x" aria-label="Voltar" title="Voltar">${ic('trilha')} ${ic('nao')}</button>`, purse = () => `<b style="font-size:24px;display:flex;gap:8px;align-items:center">${money(S.money)}</b>`;
function openSell() {
  const g = {}; S.bucket.forEach(i => (g[i.k] ??= []).push(i)); const o = S.order, have = (g[o.k] || []).length, tot = S.bucket.reduce((a, i) => a + price(i), 0);
  modal('Peixaria da Lia', purse(), `<div class="ped"><span title="Pedido do dia">${ic('estrela')} ${fi(o.k)} ${o.done ? ic('ok') : `${Math.min(have, o.n)}/${o.n}`}</span><button data-a="ped" aria-label="Entregar pedido" ${o.done || have < o.n ? 'disabled' : ''}>${o.done ? ic('ok') : `+ ${money(o.r)}`}</button></div><div class="gr">` +
    Object.entries(g).map(([k, l]) => `<div class="cd" title="${FISH[k].n}"><em>${S.demand[k] > 1.08 ? ic('sobe', '#1f8a55') : S.demand[k] < .93 ? ic('desce', '#d63a2b') : ''}</em>${fi(k)}<b>${FISH[k].n} × ${l.length}</b><div class="fr" title="Frescor"><i style="width:${l.reduce((a, i) => a + freshness(i), 0) / l.length * 100}%"></i></div><p>${money(l.reduce((a, i) => a + price(i), 0))}</p></div>`).join('') + `</div>${tot ? '' : `<div class="cd" style="width:158px">${ic('balde')}<p>0/${cap()}</p></div>`}<div class="foot"><button data-a="sell" aria-label="Vender tudo" ${tot ? '' : 'disabled'}>${ic('balde')} ${ic('corre')} ${money(tot)}</button>${X}</div>`);
}
function sell() { const t = S.bucket.reduce((a, i) => a + price(i), 0); S.money += t; S.sold += t; S.bucket = []; sfx.cash(); toast(`+ ${money(t)}`); save(); fillBucket(); openSell(); }
function deliver() { const o = S.order, l = S.bucket.filter(i => i.k === o.k).slice(0, o.n); if (l.length < o.n) return; const t = l.reduce((a, i) => a + price(i), 0) + o.r; S.bucket = S.bucket.filter(i => !l.includes(i)); S.money += t; S.sold += t; o.done = true; sfx.cash(); toast(`${ic('estrela')} + ${money(t)}`); save(); fillBucket(); openSell(); }
function openShop() {
  const row = t => { const own = S.own[t[0]], g = { caixa: `${ic('balde')} 26 ${ic('gelo')}`, caramelo: `${ic('gaviao')}${ic('nao', '#d63a2b')}`, jangada: `${ic('fundo')}${fi('cioba')}` }[t[0]] || CATCH[t[0]].map(k => fi(k)).join(''); return `<div class="cd ${own ? 'has' : ''}" title="${t[3]}">${ic(t[0])}<b>${t[1]}</b><p>${g}</p>${own ? `<p>${ic('ok', '#1f8a55')}</p>` : `<button data-a="buy:${t[0]}" aria-label="Comprar ${t[1]}" ${S.money < t[2] ? 'disabled' : ''}>${money(t[2])}</button>`}</div>`; };
  modal('Venda do Biu', purse(), `<div class="gr">${[...TOOLS.slice(1), ...EXTRAS].map(row).join('')}</div><div class="foot">${X}</div>`);
}
function buy(k) { const t = [...TOOLS, ...EXTRAS].find(t => t[0] === k); if (!t || S.own[k] || S.money < t[2]) return; S.money -= t[2]; S.own[k] = 1; sfx.cash(); toast(ic(k) + ic('ok', '#1f8a55')); if (TOOLS.includes(t)) setTool(k); if (k === 'caixa') makeBucket(); hotbar(); save(); openShop(); }
function openDex() { modal('Caderneta', `<span style="display:flex;gap:14px">${ic('sol')} ${S.day} &nbsp; ${money(S.sold)}</span>`, `<div class="gr">${Object.entries(FISH).map(([k, f]) => { const d = S.dex[k]; return `<div class="cd ${d ? '' : 'no'}">${fi(k)}<b>${d ? f.n : '?'}</b><p>${d ? `× ${d.n}` : ic('cadeado')}</p></div>`; }).join('')}</div><div class="foot">${X}</div>`); }
let asleep = false;
function sleep(forced) {
  if (asleep) return; asleep = true; resetTool(); const passed = 24 - S.hour + DAY.start; $('fd').innerHTML = `${ic('sol')} ${S.day + 1}`; $('fade').style.opacity = 1;
  setTimeout(() => { S.day++; S.hour = DAY.start; S.bucket.forEach(i => i.age += passed); newDay(); P.raft = false; P.pos.set(PLACES.casa.x - 1.6, 0, PLACES.casa.z); P.yaw = Math.PI / 2; P.pitch = 0; bk.ground = false; if (hawk.fish) hawk.g.remove(hawk.fish); hawk.fish = hawk.item = null; hawk.g.visible = false; hawk.st = 'idle'; hawk.dogTry = 0; hawk.t = HAWK.first; spawnHoles(); save(); }, 800);
  setTimeout(() => { $('fade').style.opacity = 0; asleep = false; if (forced) toast(ic('lua') + ic('casa')); toast(`${ic('estrela')} ${S.order.n} × ${fi(S.order.k)}`); }, 2000);
}

/* ================= BALDE ================= */
const bk = { g: new THREE.Group(), ground: false, fish: new THREE.Group() }; scene.add(bk.g);
function makeBucket() {
  bk.g.clear(); const b = S.own.caixa;
  if (b) [[.62, .04, 0, .18], [.62, .04, 0, -.18], [.04, .4, .29, 0], [.04, .4, -.29, 0]].forEach(([w, d, x, z]) => bk.g.add(box(w, .36, d, '#2f7fb8', x, .18, z), box(w + .03, .035, d + .03, '#f4f4f0', x, .37, z), box(w - .012, .33, d - .012, '#f4f4f0', x * .97, .19, z * .95))), bk.g.add(box(.56, .02, .34, '#2f7fb8', 0, .02, 0), mesh((() => { const g = new THREE.PlaneGeometry(.55, .33, 34, 20).toNonIndexed(), p = g.attributes.position; for (let i = 0; i < p.count; i++) p.setZ(i, .03 * Math.abs(Math.sin(Math.round(p.getX(i) * 61) * 12.9 + Math.round(p.getY(i) * 61) * 78.2))); g.rotateX(-Math.PI / 2); g.computeVertexNormals(); return g; })(), std('#dfeff7', { roughness: .18 }), 0, .24, 0)), bk.al = new THREE.Group(), bk.al.position.y = .3, [-1, 1].forEach(q => bk.al.add(cyl(.009, .009, .26, '#f4f4f0', q * .325, .13, 0))), (() => { const p = cyl(.0118, .0118, .65, '#f4f4f0', 0, .26, 0); p.rotation.z = Math.PI / 2; bk.al.add(p); bk.g.add(bk.al); bk.hy = .56; })();
  else { const m = std('#e2a92e', { side: THREE.DoubleSide, roughness: .5 }); bk.g.add(mesh(new THREE.CylinderGeometry(.2, .15, .34, 20, 1, true), m, 0, .17, 0), cyl(.15, .15, .02, m, 0, .02, 0), cyl(.18, .178, .01, std('#3d6f78', { roughness: .15 }), 0, .25, 0)); const r = mesh(new THREE.TorusGeometry(.2, .012, 8, 24), m, 0, .34, 0); r.rotation.x = Math.PI / 2; const h = mesh(new THREE.TorusGeometry(.2, .006, 8, 28, Math.PI), std('#b9bec0', { metalness: .7, roughness: .35 }), 0, 0, 0), p = cyl(.0118, .0118, .12, '#f1efe6', 0, .2, 0); p.rotation.z = Math.PI / 2; bk.al = new THREE.Group(); bk.al.position.y = .33; bk.al.add(h, p); bk.g.add(r, bk.al); bk.hy = .53; }
  bk.g.add(bk.fish); fillBucket();
}
function fillBucket() { bk.fish.clear(); S.bucket.slice(-9).forEach((i, n) => { const f = FISH[i.k], m = fishMesh(f.c, Math.min(f.l, .42), f.k), a = n * 2.4; if (S.own.caixa) { m.position.set((n % 3 - 1) * .065, .285 + (n / 3 | 0) * .035, ((n * 2) % 3 - 1) * .05); m.rotation.set(0, f.k ? a : Math.PI / 2 + Math.sin(a) * .3, f.k ? 0 : 1.5); } else { m.position.set(Math.cos(a) * .08, f.k ? .29 : .36, Math.sin(a) * .07); m.rotation.set(f.k ? 0 : 1.15, a, .1); if (f.k === 'siri') { m.scale.setScalar(.18 / Math.min(f.l, .42)); m.scale.y *= .55; m.position.set(Math.cos(a) * .015, .305 + (n % 4) * .014, Math.sin(a) * .022); } } bk.fish.add(m); }); }
makeBucket();
function putBucket() { if (bk.ground) return; const a = P.yaw - .62, x = P.pos.x - Math.sin(a) * 1.55, z = P.pos.z - Math.cos(a) * 1.55; bk.ground = true; bk.g.position.set(x, 0, z); if (P.raft) bk.off = V(.35, .25, -.75); else bk.off = null; }
function add(k, n = 1, at) {
  let got = 0; for (let i = 0; i < n; i++) { if (S.bucket.length >= cap()) { toast(ic('balde') + cap() + '/' + cap(), 1); break; } const s = +R(.75, 1.4).toFixed(2); S.bucket.push({ k, s, age: 0 }); const d = S.dex[k] ??= { n: 0, b: 0 }; d.n++; d.b = Math.max(d.b, s); got++; if (d.n === 1) toast(`${ic('livro')} ${fi(k)} ${FISH[k].n}`); }
  if (got) { sfx.got(); toast(`+${got} ${fi(k)}`); fillBucket(); fly(k, at); if (k === 'cioba' && !S.won) { S.won = 1; save(); setTimeout(() => modal('Mestre da Maré', ic('sol') + ' ' + S.day, `<div class="gr"><div class="cd">${fi('marisco')}</div><div class="cd">${ic('corre')}</div><div class="cd">${fi('cioba')}</div><div class="cd">${ic('estrela', '#d9a514')}</div></div><div class="foot">${X}</div>`), 1800); } } return got;
}
const flying = []; function fly(k, at) { const f = FISH[k], m = fishMesh(f.c, f.l, f.k); scene.add(m); flying.push({ m, a: (at || P.pos.clone()).clone(), t: 0 }); }

/* ================= CRIATURAS ================= */
const holes = [], holeG = new THREE.CylinderGeometry(.028, .02, .012, 10), holeM = std('#3a2a1b'), ringG = (() => { const g = new THREE.TorusGeometry(.05, .03, 8, 22), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), q = Math.atan2(y, x), k = 1 + .07 * Math.sin(q * 3 + 1) + .04 * Math.sin(q * 7); p.setXYZ(i, x * k, y * k, p.getZ(i) * .5); } g.computeVertexNormals(); return g; })(), ringM = std('#b7a27c', { roughness: 1 });
function placeHole(h) { const far = Math.random() < .2; if (far) { h.x = COROA.x + R(-34, 34); h.z = COROA.z + pick([-1, 1]) * R(9, 13); } else { h.x = R(-42, 46); h.z = coast(h.x) - R(1.5, 17); } h.big = far; h.y = heightAt(h.x, h.z); h.alive = true; h.g.position.set(h.x, h.y + .008, h.z); h.g.visible = true; }
for (let i = 0; i < 85; i++) { const g = new THREE.Group(), r = mesh(ringG, ringM); r.rotation.x = Math.PI / 2; g.add(r, mesh(holeG, holeM, 0, .012, 0), mesh(holeG, holeM, .055, .016, .02)); scene.add(g); holes.push({ g, t: 0 }); }
function spawnHoles() { holes.forEach(placeHole); } spawnHoles();
const crabs = []; for (let i = 0; i < 12; i++) { const g = fishMesh('#4f7f95', .24, 'siri'); scene.add(g); crabs.push({ g, x: R(-38, 42), dep: R(.1, .42), dir: pick([-1, 1]), t: 0, flee: 0, gone: 0 }); }
const schools = [], fishM = new THREE.MeshBasicMaterial({ transparent: true, opacity: .8, depthWrite: false }); {
  // tainha vista de cima: dorso oliva, borda mole por causa da água, rabo que bate no shader
  const c = document.createElement('canvas'); c.width = 256; c.height = 96; const q = c.getContext('2d'); q.filter = 'blur(3px)';
  const sh = (col, k) => { q.fillStyle = col; q.beginPath(); q.moveTo(14, 48); q.bezierCurveTo(46, 48 - 27 * k, 120, 48 - 25 * k, 204, 48 - 5 * k); q.lineTo(244, 48 - 24 * k); q.quadraticCurveTo(226, 48, 244, 48 + 24 * k); q.lineTo(204, 48 + 5 * k); q.bezierCurveTo(120, 48 + 25 * k, 46, 48 + 27 * k, 14, 48); q.fill(); };
  sh('rgba(20,44,42,.75)', 1); q.fillStyle = 'rgba(24,50,46,.55)'; [-1, 1].forEach(s => { q.beginPath(); q.moveTo(74, 48 + s * 16); q.lineTo(112, 48 + s * 40); q.lineTo(100, 48 + s * 16); q.fill(); }); sh('rgba(48,66,50,.9)', .72); q.filter = 'blur(5px)'; sh('rgba(92,108,84,.5)', .3);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; fishM.map = t;
  fishM.onBeforeCompile = s => { s.uniforms.uTime = U.time; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float uTime;').replace('#include <begin_vertex>', '#include <begin_vertex>\n{float k=clamp(position.x/.6+.5,0.,1.);transformed.z+=.05*k*k*sin(uTime*7.-k*3.+modelMatrix[3].x*9.);}'); };
  const g = new THREE.PlaneGeometry(.6, .225, 10, 1); g.rotateX(-Math.PI / 2); const m = fishM; for (let i = 0; i < 5; i++) { const G = new THREE.Group(); for (let k = 0; k < 14; k++) { const f = new THREE.Mesh(g, m); f.renderOrder = 3; f.userData = { x: R(-1.3, 1.3), z: R(-.9, .9), p: R(0, 6) }; G.add(f); } scene.add(G); schools.push({ G, x: -35 + i * 17, dir: i % 2 ? 1 : -1, dep: R(.75, 1.1), off: R(0, 6), n: 6 }); } }
const depthAt = (x, z) => U.tide.value - heightAt(x, z);
function zAtDepth(x, dep) { let z = coast(x) + 6; for (let i = 0; i < 90 && depthAt(x, z) < dep; i++) z -= .5; return z; }

const jan = { g: raft(), x: -22, z: 0, vx: 0, vz: 0, yaw: 0 }; scene.add(jan.g); jan.z = zAtDepth(jan.x, .45);

const hawk = { g: makeHawk(), st: 'idle', t: HAWK.first, a: 0, from: V(), item: null, fish: null, scared: false }; hawk.g.visible = false; scene.add(hawk.g);
const blob = new THREE.Mesh(new THREE.CircleGeometry(1, 20).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#000', transparent: true, opacity: .4, depthWrite: false, alphaMap: (() => { const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d'), g = x.createRadialGradient(64, 64, 0, 64, 64, 64); g.addColorStop(0, '#fff'); g.addColorStop(.45, '#777'); g.addColorStop(1, '#000'); x.fillStyle = g; x.fillRect(0, 0, 128, 128); return new THREE.CanvasTexture(c); })() })); blob.visible = false; scene.add(blob);
const dog = { g: makeDog(), x: 2, z: 14, bark: 0, yaw: 0 }; scene.add(dog.g);

/* ================= FERRAMENTAS NA MÃO ================= */
const vm = new THREE.Group(); cam.add(vm);
const pens = {}, grip = (nm, side, R, z, roll, o) => { const h = gripHand(side, R, roll, o); h.position.z = z; pens[nm] = h.userData.pen; return h; }, open = (side, x, y, z) => { const h = realHand(side, .16); h.position.set(x, y, z); h.rotation.set(.12, side * .16, -side * .22, 'YXZ'); return h; };
const T = {}, tip = new THREE.Object3D(), bam = std('#c9a04c', { roughness: .5 });
{
  T.mao = new THREE.Group(); T.mao.add(open(1, .22, -.25, -.47), T.mao.userData.lh = open(-1, -.22, -.27, -.45));
  T.ciscador = new THREE.Group(); const c = cyl(.016, .016, 1.25, wood('#a9743f'), 0, 0, -.42); c.rotation.x = Math.PI / 2; const cb = box(.34, .025, .03, '#7c8588', 0, 0, -1.04); const ck = new THREE.Group(); ck.add(c, cb); for (let i = 0; i < 7; i++) ck.add(box(.012, .13, .014, '#7c8588', -.15 + i * .05, -.06, -1.04)); ck.position.set(.2, -.24, -.42); ck.rotation.set(-.22, .12, 0); ck.add(grip('ciscador d', 1, .0165, .02, 3.45, { phi: .55, dev: .5 })); ck.add(T.ciscador.userData.lh = grip('ciscador e', -1, .0165, -.3, 3.75, { phi: .6, dev: .5 })); T.ciscador.add(ck);
  T.puca = new THREE.Group(); const pu = new THREE.Group(), ph = cyl(.016, .016, 1.1, wood('#a9743f'), 0, 0, -.3); ph.rotation.x = Math.PI / 2; const pr = mesh(new THREE.TorusGeometry(.2, .01, 8, 28), '#9aa3a6', 0, 0, -1.04); pr.rotation.x = Math.PI / 2; const pn = mesh(new THREE.SphereGeometry(.2, 14, 8, 0, 6.283, Math.PI / 2, Math.PI / 2), netMat('#e9efe6', 26, 8), 0, 0, -1.04); pu.add(ph, pr, pn); pu.position.set(.2, -.22, -.42); pu.rotation.set(-.02, .14, 0); pu.add(grip('puca d', 1, .0165, .02, 3.45, { phi: .55, dev: .5 })); pu.add(T.puca.userData.lh = grip('puca e', -1, .0165, -.28, 3.75, { phi: .6, dev: .5 })); T.puca.add(pu);
  const rod = (L, m, reel) => { const g = new THREE.Group(), k = new THREE.Group(); for (let i = 0; i < 9; i++) { const s = cyl(lerp(.012, .003, (i + 1) / 9), lerp(.012, .003, i / 9), L / 9, i % 2 && !reel ? std('#a87e34') : m, 0, 0, -(i + .5) * L / 9 + .22, 10); s.rotation.x = -Math.PI / 2; k.add(s); } const h = cyl(.018, .018, .34, std(reel ? '#2a2422' : '#7a5a2a'), 0, 0, .12); h.rotation.x = Math.PI / 2; k.add(h); if (reel) { const al = std('#b4241c', { metalness: .55, roughness: .28, side: THREE.DoubleSide }), st = std('#c9cdd0', { metalness: .9, roughness: .22 }), bl = std('#1b1c1f', { roughness: .5 }), R = new THREE.Group(); R.position.set(0, -.062, -.085); // carretilha: carretel com linha, placas, pé e manivela dupla
    const X = (o, x) => { o.rotation.z = Math.PI / 2; o.position.x = x; R.add(o); return o; }, turnd = (p, m) => mesh(new THREE.LatheGeometry(p.map(q => new THREE.Vector2(...q)), 32), m);
    for (const q of [-1, 1]) { const pl = X(turnd([[0, .010], [.018, .010], [.022, .007], [.031, .005], [.034, .001], [.034, -.005], [.030, -.007], [0, -.007]], al), q * .031); if (q > 0) pl.rotation.z = -Math.PI / 2; X(cyl(.0345, .0345, .0022, st, 0, 0, 0, 32), q * .0245); }
    X(turnd([[.027, -.024], [.027, -.021], [.0235, -.019], ...Array.from({ length: 37 }, (_, i) => [.0238 + (i % 2) * .0009 - Math.abs(i - 18) * .00005, -.018 + i * .001]), [.0235, .019], [.027, .021], [.027, .024]], std('#d8e6c8', { roughness: .35 })), 0); for (const a of [2.4, 3.6, 5.2]) X(cyl(.0028, .0028, .056, st, 0, 0, 0, 8), 0).position.set(0, Math.cos(a) * .031, Math.sin(a) * .031);
    R.add(box(.014, .024, .03, bl, 0, .04, 0), box(.017, .006, .085, bl, 0, .05, 0)); const hd = new THREE.Group(); hd.position.x = .047; const ax = cyl(.0055, .0055, .02, st, 0, 0, 0, 14); ax.rotation.z = Math.PI / 2; hd.add(ax, box(.0035, .0095, .088, st, .009, 0, 0)); for (const q of [-1, 1]) { const kn = turnd([[0, -.011], [.006, -.011], [.0085, -.007], [.0062, 0], [.0085, .007], [.006, .011], [0, .011]], bl); kn.rotation.z = Math.PI / 2; kn.position.set(.022, 0, q * .039); hd.add(kn); } R.add(hd); g.userData.crank = hd; k.add(R); } const e = new THREE.Object3D(); e.position.z = .22 - L; k.add(e); k.position.set(.22, -.24, -.45); k.rotation.set(.52, .1, 0); k.add(grip('vara d', 1, .0185, .03, 2.8)); k.add(g.userData.lh = grip('vara e', -1, reel ? .0135 : .0135, -.2, 2.9, { dev: .2 })); const fg = cyl(.0132, .0132, .16, std(reel ? '#2a2422' : '#7a5a2a'), 0, 0, -.2); fg.rotation.x = Math.PI / 2; k.add(fg); g.add(k); g.userData.k = k; g.userData.tip = e; return g; };
  T.vara = rod(2.7, bam); T.molinete = rod(2.5, std('#24323f', { roughness: .3 }), true);
  T.tarrafa = new THREE.Group(); const tn = netMat('#dfe8dc', 22, 14, { opacity: .85 }); const t1 = mesh(new THREE.ConeGeometry(.17, .6, 16, 8, true), tn, -.007, -.4, -.56), t2 = mesh(new THREE.ConeGeometry(.12, .56, 12, 7, true), tn, -.007, -.4, -.56); t1.rotation.z = -.55; t2.rotation.z = -.5; for (let i = 0; i < 12; i++) { const a = i / 12 * 6.28; t1.add(ball(.012, '#6d757a', Math.cos(a) * .17, -.3, Math.sin(a) * .17)); } { // direita segura o punho da rede (corda), esquerda segura a barra recolhida
    const rope = (p, d, L, R) => { const o = new THREE.Group(), cg = new THREE.CylinderGeometry(R, R, L, 42, 90), cp = cg.attributes.position; for (let i = 0; i < cp.count; i++) { const x = cp.getX(i), z = cp.getZ(i), a = Math.atan2(z, x), y = cp.getY(i), e = Math.pow(Math.max(0, 1 - Math.abs(y) / L * 2) * 8, .5), q = Math.hypot(x, z) / R * R * Math.min(1, e) * (.66 + .34 * Math.pow(Math.abs(Math.cos(a * 1.5 + y * 130)), .55)); cp.setXYZ(i, Math.cos(a) * q, y, Math.sin(a) * q); } cg.computeVertexNormals(); const c = mesh(cg, std('#a58c60', { roughness: 1 })); c.rotation.x = Math.PI / 2; o.add(c); o.position.set(...p); o.quaternion.setFromUnitVectors(V(0, 0, -1), V(...d).normalize()); return o; };
    const a = rope([.15, -.15, -.56], [.52, .85, 0], .15, .011), b = rope([-.15, -.42, -.56], [.3, .9, -.3], .16, .013); a.add(grip('tarrafa d', 1, .011, 0, 2.2)); b.add(T.tarrafa.userData.lh = grip('tarrafa e', -1, .013, 0, 2.2)); T.tarrafa.userData.lr = b; T.tarrafa.add(t1, t2, a, b); }
  for (const k in T) { vm.add(T[k]); T[k].traverse(o => { o.castShadow = false; o.frustumCulled = false; }); }
}
const bkHand = new THREE.Group(); { const h = grip('balde', -1, .0085, 0, 0, { phi: .25, dev: .1 }); h.rotation.y = -Math.PI / 2; h.rotation.order = 'YXZ'; bkHand.add(h); vm.add(bkHand); }
const bobber = new THREE.Group(); bobber.add(ball(.055, '#e03a2c', 0, .03, 0), ball(.05, '#fbfaf4', 0, -.01, 0), cyl(.008, .008, .14, '#fbfaf4', 0, .1, 0)); bobber.visible = false; scene.add(bobber);
const lineG = new THREE.BufferGeometry(); lineG.setAttribute('position', new THREE.BufferAttribute(new Float32Array(48), 3)); const line = new THREE.Line(lineG, new THREE.LineBasicMaterial({ color: '#f4f6f2', transparent: true, opacity: .8 })); line.frustumCulled = false; line.visible = false; line.renderOrder = 4; scene.add(line);
const netTex = canvasTex(256, 256, (g, w) => { g.strokeStyle = '#f2f6ee'; g.lineWidth = 2; for (let i = 0; i <= 32; i++) { g.beginPath(); g.moveTo(i * 8, 0); g.lineTo(i * 8, w); g.moveTo(0, i * 8); g.lineTo(w, i * 8); g.stroke(); } });
const net = new THREE.Mesh(new THREE.CircleGeometry(2.6, 36).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: netTex, transparent: true, side: THREE.DoubleSide, depthWrite: false })); net.renderOrder = 5; net.visible = false; scene.add(net);
const aim = new THREE.Mesh(new THREE.RingGeometry(2.45, 2.6, 48).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#ffcf33', transparent: true, opacity: .85, depthTest: false })); aim.renderOrder = 6; aim.visible = false; scene.add(aim);
const drops = []; { const g = new THREE.SphereGeometry(.03, 6, 5), m = new THREE.MeshBasicMaterial({ color: '#eaf6f6' }), m2 = new THREE.MeshBasicMaterial({ color: '#a58f6c' }); for (let i = 0; i < 60; i++) { const o = new THREE.Mesh(g, m); o.visible = false; scene.add(o); drops.push({ o, v: V(), t: 0, m, m2 }); } }
function burst(p, n = 16, sand, f = 2.4) { if (!sand && depthAt(p.x, p.z) > .02) ripple(p.x, p.z, U.time.value, clamp(n / 16, .35, 1.6)); for (const d of drops) { if (n <= 0) break; if (d.t > 0) continue; n--; d.t = R(.4, .8); d.o.visible = true; d.o.material = sand ? d.m2 : d.m; d.o.position.copy(p); d.v.set(R(-1, 1) * f * .45, R(.5, 1) * f, R(-1, 1) * f * .45); } }

const A = { act: 0, dur: 1, charge: 0, st: 'idle', t: 0, prog: 0, ten: 0, k: null, to: V(), from: V(), hold: 0 };
function resetTool() { Object.assign(A, { act: 0, charge: 0, st: 'idle', hold: 0 }); bobber.visible = line.visible = net.visible = aim.visible = false; $('fight').style.display = 'none'; }
function setTool(k) { if (!S.own[k]) { toast(`${ic(k)} ${ic('cadeado')} ${money(TOOLS.find(t => t[0] === k)[2])}`, 1); return; } if (S.tool !== k) resetTool(); S.tool = k; for (const t in T) T[t].visible = t === k; hotbar(); } setTool(S.tool);
const fwd = () => V(-Math.sin(P.yaw), 0, -Math.cos(P.yaw)), look = () => V(0, 0, -1).applyEuler(cam.rotation);
const tidePos = h => h.y > U.tide.value - .1;
function nearHole(r) { const c = P.pos.clone().addScaledVector(fwd(), 1); let b = null, bd = r; for (const h of holes) if (h.alive && tidePos(h)) { const d = Math.hypot(h.x - c.x, h.z - c.z); if (d < bd) { bd = d; b = h; } } return b; }
const digAt = (h, n) => { h.alive = false; h.g.visible = false; h.t = R(60, 130); const at = V(h.x, h.y + .1, h.z); burst(at, 12, 1); S.dug += add(h.big && Math.random() < .7 ? 'unha' : 'marisco', n, at); };
function castPoint(r) { const d = fwd(); for (let q = r; q > 2.5; q -= .5) { const x = P.pos.x + d.x * q, z = P.pos.z + d.z * q; if (depthAt(x, z) > .22) return V(x, U.tide.value, z); } return null; }
function choose(p) {
  const dep = depthAt(p.x, p.z), m = S.tool === 'molinete', hi = sstep(-.5, .2, U.tide.value), w = { chinelo: 5, sauna: m ? 8 : 48, carapeba: 26 + dep * 16 };
  if (m) { w.xareu = 16 + dep * 13; w.camurim = 6 + hi * 26 + (S.hour < 7.5 || S.hour > 16.5 ? 14 : 0); if (dep > 3.2) w.cioba = (dep - 3) * 38; }
  let r = Math.random() * Object.values(w).reduce((a, b) => a + b); for (const k in w) if ((r -= w[k]) < 0) return k; return 'sauna';
}
let ring = 0;
function tools(dt) {
  ring = 0;
  shake.hold = 0;
  const t = S.tool, clicked = press('mouse'), released = press('up'); A.act = Math.max(0, A.act - dt / A.dur); let hint = '';
  if (t === 'mao') { const h = nearHole(.95); if (h) { hint = ic('mouse') + ic('mao'); if (mouse) { putBucket(); A.hold += dt; if (A.act <= 0) { A.act = 1; A.dur = .42; sfx.dig(); shake.add(.13); burst(V(h.x, h.y + .05, h.z), 5, 1, 1.5); } ring = A.hold / 1.4; if (A.hold > 1.4) { A.hold = 0; digAt(h, 1); } } else A.hold = 0; } else A.hold = 0; }
  if (t === 'ciscador') { if (nearHole(1.4)) hint = ic('mouse') + ic('ciscador'); if (clicked && A.act <= 0) { putBucket(); A.act = 1; A.dur = .8; A.st = 'swing'; } if (A.st === 'swing' && A.act < .4) { A.st = 'idle'; sfx.dig(); shake.add(.3); let h, n = 0; while (n++ < 4 && S.bucket.length < cap() && (h = nearHole(1.4))) digAt(h, Math.random() < .4 ? 2 : 1); if (n === 1 || !h && n < 2) burst(P.pos.clone().addScaledVector(fwd(), 1.3), 8, 1); } }
  if (t === 'puca') { if (clicked && A.act <= 0) { putBucket(); A.act = 1; A.dur = .7; A.st = 'swing'; } if (A.st === 'swing' && A.act < .5) { A.st = 'idle'; const c = P.pos.clone().addScaledVector(fwd(), 1.45); burst(V(c.x, Math.max(U.tide.value, heightAt(c.x, c.z)), c.z), 14); sfx.splash(c); shake.add(.22); const g = crabs.find(k => !k.gone && Math.hypot(k.g.position.x - c.x, k.g.position.z - c.z) < .85); if (g) { g.gone = R(25, 60); g.g.visible = false; add('siri', 1, g.g.position); } } }
  if (t === 'tarrafa') {
    if (A.st === 'idle') { hint = ic('mouse') + ic('tarrafa'); if (mouse) { A.charge = Math.min(1, A.charge + dt * .7); const p = castPoint(4 + A.charge * 9); aim.visible = !!p; if (p) aim.position.copy(p).y += .08; A.to.copy(p || V()); hint = p ? ic('solta') + ic('peixe') : ic('onda') + ic('sobe'); ring = A.charge; } else if (released && A.charge) { if (aim.visible) { putBucket(); A.st = 'net'; A.t = 0; A.from.copy(cam.position); sfx.cast(); } aim.visible = false; A.charge = 0; } }
    else { A.t += dt; net.visible = true; const u = clamp(A.t / .75); net.position.lerpVectors(A.from, A.to, u); net.position.y += Math.sin(u * Math.PI) * 1.6; net.scale.setScalar(lerp(.12, 1, sstep(.1, .8, u))); net.rotation.y = u * 2; if (u >= 1) { if (A.st === 'net') { A.st = 'sink'; burst(A.to, 40, 0, 3); sfx.splash(A.to); shake.add(.32); } net.scale.setScalar(clamp(1.7 - A.t * .55, .15, 1)); net.position.y = U.tide.value - .02; const b = clamp((A.t - 1.2) / 1.3); net.position.lerp(P.pos, b * .8); if (A.t > 2.5) { let n = 0; for (const s of schools) { const d = Math.hypot(s.G.position.x - A.to.x, s.G.position.z - A.to.z); if (d < 3.4) { n += Math.min(s.n, Math.round(lerp(6, 1, d / 3.4) + R(-.5, .8))); s.n -= n; s.dir *= -1; s.fast = 6; if (s.n <= 1) { s.n = 6; s.x += pick([-1, 1]) * 30; } } } if (n > 0) add('tainha', n, P.pos.clone().addScaledVector(fwd(), 2)); else { toast(ic('tarrafa') + ic('nao'), 1); sfx.fail(); } resetTool(); } } }
  }
  if (t === 'vara' || t === 'molinete') {
    const max = t === 'vara' ? 18 : 34;
    if (A.st === 'idle') { hint = ic('mouse') + ic(t); if (mouse) { A.charge = Math.min(1, A.charge + dt * .85); hint = ic('solta') + ic('onda'); ring = A.charge; } else if (released && A.charge > .08) { const p = castPoint(5 + A.charge * (max - 5)); if (!p) toast(ic('nao') + ic('onda'), 1); else { putBucket(); A.to.copy(p); A.from.copy(tip.position); A.st = 'fly'; A.t = 0; A.act = 1; A.dur = .5; sfx.cast(); } A.charge = 0; } else A.charge = 0; }
    else if (A.st === 'fly') { A.t += dt / .8; bobber.visible = line.visible = true; bobber.position.lerpVectors(A.from, A.to, clamp(A.t)); bobber.position.y += Math.sin(clamp(A.t) * Math.PI) * 2.5; if (A.t >= 1) { A.st = 'wait'; A.t = R(3, 8.5); burst(A.to, 12); sfx.splash(A.to); } }
    else {
      const y = U.tide.value + .03 * Math.sin(U.time.value * 2.2); bobber.position.set(A.to.x, y, A.to.z);
      if (A.st === 'wait') { hint = ''; A.t -= dt; if (A.t < .9 && Math.sin(A.t * 14) > .6) bobber.position.y -= .045; if (A.t <= 0) { A.st = 'bite'; A.t = t === 'vara' ? 1.25 : 1.1; sfx.bite(A.to); burst(A.to, 10); } else if (clicked) resetTool(); }
      else if (A.st === 'bite') { hint = ic('mouse', '', 'hot') + ic('anzol', '', 'hot'); bobber.position.y -= .16; A.t -= dt; if (clicked) { A.k = choose(A.to); A.st = 'fight'; A.prog = .3; A.ten = .3; A.t = 0; shake.add(.42); A.home = A.to.clone(); } else if (A.t <= 0) { toast(ic('anzol') + ic('nao'), 1); sfx.fail(); A.st = 'wait'; A.t = R(3, 8); } }
      else if (A.st === 'fight') {
        A.t += dt; const f = FISH[A.k].f, str = t === 'molinete' ? .72 : 1, surge = Math.sin(A.t * 1.7) + Math.sin(A.t * 2.9 + 1) > .75 ? 1 : 0; A.surge = surge; shake.hold = (mouse ? .05 + A.ten * .12 : .02) * (surge ? 1.6 : 1) * (.5 + f * .5);
        if (mouse) { A.prog += dt * (.27 - f * .1) * (surge ? .35 : 1); A.ten += dt * (.24 + f * .3 + surge * (.35 + f * .75)) * str; if ((A.rt = (A.rt || 0) + dt) > .09) { A.rt = 0; sfx.reel(); } } else { A.ten -= dt * .75; A.prog -= dt * (.035 + f * .07 + surge * .05); }
        A.ten = Math.max(0, A.ten); hint = surge ? ic('solta', '#ff8a7a') + ic('peixe', '#ff8a7a') : ic('mouse', '', 'hot'); const pr = clamp(A.prog); A.to.lerpVectors(A.home, P.pos, pr * .8); A.to.x += Math.sin(A.t * 2.1) * 1.3 * f; A.to.y = U.tide.value; bobber.position.set(A.to.x, y - .08, A.to.z); if (Math.random() < dt * (surge ? 14 : 3)) burst(bobber.position, surge ? 6 : 2);
        $('fight').style.display = 'block'; $('ft').style.width = clamp(A.ten) * 100 + '%'; $('ft').style.background = A.ten > .75 ? 'var(--vm)' : A.ten > .5 ? '#f0912c' : 'var(--vd)'; $('fp').style.width = pr * 100 + '%';
        if (A.ten >= 1) { toast(ic('vara') + ic('nao'), 1); sfx.snap(); shake.add(.6); resetTool(); } else if (A.prog <= 0) { toast(ic('peixe') + ic('corre'), 1); sfx.fail(); resetTool(); } else if (A.prog >= 1) { const k = A.k, at = bobber.position.clone(); resetTool(); burst(at, 20); sfx.splash(at); shake.add(.3); add(k, 1, at); }
      }
      if (A.st !== 'idle' && P.pos.distanceTo(A.to) > max + 8) { toast(ic('vara') + ic('nao'), 1); resetTool(); }
    }
  }
  return hint;
}

/* ================= GAVIÃO ================= */
let shout = 0;
function hawkUp(dt) {
  const h = hawk, g = h.g; shout = Math.max(0, shout - dt);
  if (press('KeyF') && shout <= 0) {
    shout = 1.3; sfx.xo(); const d = g.position.clone().sub(cam.position), dist = d.length();
    if (h.st !== 'idle' && !h.scared && dist < 34 && d.normalize().dot(look()) > HAWK.cone) scare(ic('gaviao') + ic('ok', '#1f8a55')); else if (h.st !== 'idle') toast(ic('olho') + ic('gaviao'), 1);
  }
  const tgt = bk.g.position;
  if (h.st === 'idle') { g.visible = blob.visible = false; if (bk.ground && S.bucket.length > 1) h.t -= dt * (S.own.caixa ? .65 : 1); if (h.t <= 0) { h.st = 'circle'; h.t = HAWK.circle; h.a = R(0, 6); h.scared = false; g.position.set(tgt.x + Math.cos(h.a) * 7.5, tgt.y + 8, tgt.z + Math.sin(h.a) * 7.5); sfx.hawk(g.position); if (S.own.caramelo) { sfx.bark(dog.g.position); dog.bark = 3; } } return; }
  g.visible = true; h.t -= dt; const old = g.position.clone(); let flap = .35;
  if (h.st === 'circle') { h.a += dt * 1.15; const r = 7.5; g.position.set(tgt.x + Math.cos(h.a) * r, tgt.y + 8 + Math.sin(h.a * .7), tgt.z + Math.sin(h.a) * r); if (!S.bucket.length || !bk.ground) { leave(); } else if (h.t <= 0) { h.st = 'dive'; h.t = HAWK.dive; h.from.copy(g.position); sfx.hawk(g.position); } }
  else if (h.st === 'dive') { const u = 1 - h.t / HAWK.dive; const e = u * u * (3 - 2 * u), aw = V(tgt.x - P.pos.x, 0, tgt.z - P.pos.z).normalize(), mid = tgt.clone().addScaledVector(aw, 5); mid.y += 4.5; const end = V(tgt.x, tgt.y + .5, tgt.z); g.position.copy(h.from).lerp(mid, e).lerp(mid.lerp(end, e), e); flap = .12; if (S.own.caramelo && !h.dogTry && u > .6) { h.dogTry = 1; if (Math.random() < .45) return scare(ic('caramelo') + ic('ok', '#1f8a55')); } if (!bk.ground) leave(); else if (h.t <= 0) { const i = S.bucket.reduce((b, x, n) => price(x) > price(S.bucket[b]) ? n : b, 0); h.item = S.bucket.splice(i, 1)[0]; if (h.item) { const f = FISH[h.item.k]; h.fish = fishMesh(f.c, f.l, f.k); h.fish.position.set(0, -.3, .03); g.add(h.fish); toast(ic('gaviao') + ic(f.k || 'peixe'), 1); } fillBucket(); shake.add(.5); h.st = 'flee'; h.t = HAWK.flee; h.dir = V(R(-.6, .6), .42, .8).normalize(); sfx.hawk(g.position); } }
  else { g.position.addScaledVector(h.dir, dt * (h.scared ? 11 : 5.2)); flap = .8; if (h.t <= 0) { if (h.item && !h.scared) toast(ic(FISH[h.item.k].k || 'peixe') + ic('nao'), 1); if (h.fish) g.remove(h.fish); h.item = h.fish = null; h.st = 'idle'; h.dogTry = 0; h.t = R(...HAWK.gap); return; } }
  const v = g.position.clone().sub(old); if (v.lengthSq() > 1e-7) { g.rotation.order = 'YXZ'; g.rotation.y = Math.atan2(-v.x, -v.z); g.rotation.x = clamp(Math.atan2(v.y, Math.hypot(v.x, v.z)), -.9, .6); g.rotation.z = h.st === 'circle' ? -.35 : 0; }
  g.userData.fly(U.time.value, h.st === 'circle' ? 5 : h.st === 'dive' ? 8 : 13, flap, h.st === 'circle' ? -1.25 : h.st === 'dive' ? .75 : 0);
  const gy = Math.max(heightAt(g.position.x, g.position.z), U.tide.value) + .05; blob.visible = g.position.y - gy < 20; blob.position.set(g.position.x, gy, g.position.z); blob.scale.setScalar(clamp(1.3 - (g.position.y - gy) * .05, .3, 1.3));
}
function leave() { hawk.st = 'flee'; hawk.t = 4; hawk.scared = true; hawk.dir = V(R(-.7, .7), .5, .8).normalize(); }
function scare(m) { const i = hawk.item, f = hawk.fish; if (f) { hawk.g.remove(f); hawk.item = hawk.fish = null; if (S.bucket.length < cap()) { S.bucket.push(i); fly(i.k, hawk.g.position); fillBucket(); } m = fi(i.k) + ic('ok', '#1f8a55'); } sfx.got(); toast(m); leave(); }

/* ================= INTERAÇÕES E OBJETIVOS ================= */
function interact() {
  const d2 = v => Math.hypot(v.x - P.pos.x, v.z - P.pos.z), l = fwd(), facing = v => { const d = V(v.x - P.pos.x, 0, v.z - P.pos.z).normalize(); return d.dot(l) > .35; }, E = press('KeyE');
  if (P.raft) { const z = P.pos.clone(); let best = null; for (let a = 0; a < 16; a++) for (const r of [2.5, 4]) { const x = z.x + Math.cos(a * .393) * r, q = z.z + Math.sin(a * .393) * r; if (depthAt(x, q) < .75 && (!best || heightAt(x, q) > heightAt(best.x, best.z))) best = V(x, 0, q); } if (best) { if (E) { P.raft = false; P.pos.copy(best); bk.ground = false; resetTool(); } return kbd('E') + ic('jangada') + ic('desce'); } return ''; }
  if (d2(PLACES.peixaria) < 3.2 && facing(PLACES.peixaria)) { if (E) openSell(); return kbd('E') + ic('peixe') + ic('moeda'); }
  if (d2(PLACES.venda) < 3.2 && facing(PLACES.venda)) { if (E) openShop(); return kbd('E') + ic('loja') + ic('vara'); }
  if (d2(PLACES.casa) < 2 && facing(PLACES.casa)) { if (E) modal('Minha casa', '', `<div class="gr"><div class="cd">${ic('lua')}<p>${ic('corre')}</p></div><div class="cd">${ic('sol')}<b>${S.day + 1}</b></div>${S.bucket.length ? `<div class="cd">${ic('gelo')}<p>${ic('desce', '#d63a2b')}</p></div>` : ''}</div><div class="foot"><button data-a="sleep" aria-label="Dormir até amanhã" title="Dormir até amanhã">${ic('casa')} ${ic('lua')}</button>${X}</div>`); return kbd('E') + ic('casa') + ic('lua'); }
  if (d2(jan) < 3.4) { if (!S.own.jangada) return ic('jangada') + ic('cadeado') + money(1900); if (E) { P.raft = true; bk.ground = false; resetTool(); jan.vx = jan.vz = 0; } return kbd('E') + ic('jangada'); }
  return '';
}
// guia o jogador pela trilha quando o destino está do outro lado do mato
function route(g) {
  if (!g[1]) return g; const D = p => p.z - coast(p.x), a = D(P.pos), b = D(g[1]);
  if (a < 47 && b > 47) return [g[0], a < 21.5 ? PLACES.trilha : PLACES.rua, a < 21.5 ? 'trilha' : 'loja'];
  if (a > 21.5 && b < 21.5) return [g[0], a > 49 ? PLACES.rua : PLACES.trilha, a > 49 ? 'trilha' : 'onda']; return g;
}
function goal() {
  const full = S.bucket.length >= cap(), n = S.bucket.length, pe = PLACES.peixaria, ve = PLACES.venda, sellIt = ic('balde') + ic('corre') + ic('moeda'), bar = v => `<span class="pb"><i style="width:${clamp(v) * 100}%"></i></span>`;
  if (S.hour > 18.2) return [ic('casa') + ic('lua'), PLACES.casa, 'casa'];
  if (full) return [sellIt, pe, 'peixe'];
  const nx = TOOLS.find(t => !S.own[t[0]]) || (!S.own.jangada && EXTRAS[2]);
  if (nx && S.money >= nx[2]) return [ic('loja') + ic('corre') + ic(nx[0]), ve, 'loja'];
  if (S.dug < 5) return [ic('mao') + fi('marisco') + `${S.dug}/5`, V(0, .5, coast(0) - 6), 'marisco'];
  if (!S.sold && n) return [sellIt, pe, 'peixe'];
  if (nx) return [ic(nx[0]) + bar(S.money / nx[2]) + money(`${S.money}/${nx[2]}`)];
  return S.won ? [ic('livro') + `${Object.keys(S.dex).length}/${Object.keys(FISH).length}`] : [ic('jangada') + ic('molinete') + fi('cioba')];
}

/* ================= CICLO ================= */
let stepT = 0, uiT = 0, sndT = 0; const sea = V(); sea.x = 1e9;
function move(dt) {
  const f = (key.KeyW || key.ArrowUp ? 1 : 0) - (key.KeyS || key.ArrowDown ? 1 : 0), r = (key.KeyD || key.ArrowRight ? 1 : 0) - (key.KeyA || key.ArrowLeft ? 1 : 0), F = fwd(), D = V(F.x * f - F.z * r, 0, F.z * f + F.x * r); if (D.lengthSq()) D.normalize();
  P.quiet = !!(key.KeyC || key.ControlLeft);
  if (P.raft) {
    jan.vx += (D.x * 6 - jan.vx) * dt * .9; jan.vz += (D.z * 6 - jan.vz) * dt * .9; const nx = clamp(jan.x + jan.vx * dt, -125, 135), nz = Math.max(-215, jan.z + jan.vz * dt); if (depthAt(nx, nz) > .3) { jan.x = nx; jan.z = nz; } else jan.vx = jan.vz = 0;
    const sp = Math.hypot(jan.vx, jan.vz); if (sp > .4) { const a = Math.atan2(-jan.vx, -jan.vz); jan.yaw += Math.atan2(Math.sin(a - jan.yaw), Math.cos(a - jan.yaw)) * dt * 1.4; } P.pos.set(jan.x + Math.sin(jan.yaw) * 1, 0, jan.z + Math.cos(jan.yaw) * 1); P.y = U.tide.value + .3 + Math.sin(U.time.value * 1.3) * .04; P.speed = 0;
  } else {
    const dep = Math.max(0, depthAt(P.pos.x, P.pos.z)), sp = (P.quiet ? 1.35 : key.ShiftLeft || key.ShiftRight ? 6.2 : 3.6) * lerp(1, .45, clamp(dep / 1.1)) * (A.st === 'fight' ? .3 : 1); P.speed = D.lengthSq() ? sp : 0;
    let x = clamp(P.pos.x + D.x * sp * dt, -120, 130), z = P.pos.z + D.z * sp * dt; if (depthAt(x, z) > 1.15 && depthAt(x, z) > dep) { x = P.pos.x; z = P.pos.z; if (D.lengthSq() && !P.warn) { toast(ic('fundo') + ic('jangada'), 1); P.warn = 1; setTimeout(() => P.warn = 0, 5000); } }
    const hit = (x, z) => !walkable(x, z) && walkable(P.pos.x, P.pos.z) || colliders.some(c => x > c.x0 - .35 && x < c.x1 + .35 && z > c.z0 - .35 && z < c.z1 + .35); if (hit(x, P.pos.z)) x = P.pos.x; if (hit(x, z)) z = P.pos.z; P.pos.x = x; P.pos.z = z;
    P.y += (heightAt(x, z) - P.y) * Math.min(1, dt * 14); if (P.speed) { P.bob += dt * sp * 1.75; if ((stepT += dt * sp) > (dep > .02 ? 1.1 : 1.9)) { stepT = 0; sfx.step(dep); if (dep > .02) ripple(P.pos.x + F.x * (.5 + sp * .3), P.pos.z + F.z * (.5 + sp * .3), U.time.value, clamp(sp / 3, .7, 1.5)); if (dep > .06 && sp > 3) burst(V(P.pos.x + F.x * .5, U.tide.value, P.pos.z + F.z * .5), 4, 0, 1.3); } }
  }
  P.pos.y = P.y; cam.position.set(P.pos.x, P.y + (P.quiet ? 1.25 : 1.64) + Math.sin(P.bob * 2) * .025, P.pos.z); cam.rotation.set(P.pitch, P.yaw, Math.sin(P.bob) * .003); shake.apply(cam, U.time.value, dt);
}
function life(dt) {
  const T0 = U.time.value; for (const h of holes) { if (!h.alive && (h.t -= dt) < 0) placeHole(h); }
  tickAnimals(T0); for (const c of crabs) { if (c.gone > 0) { if ((c.gone -= dt) <= 0) { c.gone = 0; c.x = R(-38, 42); c.g.visible = true; } continue; } const g = c.g.position, d = Math.hypot(g.x - P.pos.x, g.z - P.pos.z); if (d < 3.6 && P.speed > 1.6 && !c.flee) { c.flee = 1.6; c.dir = Math.sign(g.x - P.pos.x) || 1; } c.flee = Math.max(0, c.flee - dt); if ((c.t -= dt) < 0) { c.t = R(1, 4); c.go = Math.random() < .6; if (!c.flee) c.dir = pick([-1, 1]); } if (c.flee || c.go) c.x = clamp(c.x + c.dir * dt * (c.flee ? 4.2 : .35), -50, 54); if (Math.abs(c.x - (c.px ?? 999)) > .2) { c.zt = zAtDepth(c.x, c.dep + (c.flee ? .5 : 0)); c.px = c.x; } g.x = c.x; g.z += ((c.zt ?? g.z) - g.z) * Math.min(1, dt * 3); g.y = heightAt(g.x, g.z) + .07; c.g.rotation.y = Math.sin(T0 * 3 + c.dep * 40) * .15; }
  fishM.color.setScalar(.12 + .88 * U.day.value);
  for (const s of schools) { s.fast = Math.max(0, (s.fast || 0) - dt); s.x += s.dir * dt * (s.fast ? 2.6 : .55); if (Math.abs(s.x) > 48) s.dir = -Math.sign(s.x); const z = zAtDepth(s.x, s.dep) + Math.sin(T0 * .15 + s.off) * 1.2; s.G.position.x = s.x; s.G.position.z += (z - s.G.position.z) * Math.min(1, dt * .8); s.G.position.y = U.tide.value + .05; s.G.children.forEach((f, i) => { const u = f.userData; f.visible = i < 2 + s.n * 2; f.position.set(u.x + Math.sin(T0 * .8 + u.p) * .25, 0, u.z + Math.cos(T0 * .6 + u.p) * .2); f.rotation.y = (s.dir > 0 ? Math.PI : 0) + Math.sin(T0 * 5 + u.p) * .16; }); if (mode === 'play' && Math.random() < dt * .1) burst(s.G.position.clone().add(V(R(-1, 1), 0, R(-1, 1))), 6, 0, 1.8); }
  if (!P.raft && depthAt(jan.x, jan.z) < .3) jan.z = zAtDepth(jan.x, .45); const jg = jan.g; jg.position.set(jan.x, U.tide.value + .02 + Math.sin(T0 * 1.3) * .04, jan.z); jg.rotation.set(Math.sin(T0 * 1.1) * .02, jan.yaw, Math.sin(T0 * .9) * .025); jg.userData.sail.visible = !P.raft;
  W.boat.position.y = U.tide.value + Math.sin(T0) * .08; W.boat.rotation.z = Math.sin(T0 * .8) * .03;
  for (const n of [W.lia, W.biu]) { const w = n.getWorldPosition(V()), a = Math.atan2(-(P.pos.x - w.x), -(P.pos.z - w.z)), d = w.distanceTo(P.pos); n.userData.update(T0, d < 16 ? clamp(a, -1, 1) : 0, d > 4.5 && d < 14, dt); }
  dog.g.visible = !!S.own.caramelo && !P.raft; if (dog.g.visible) { if (!dog.at || Math.hypot(P.pos.x - dog.at.x, P.pos.z - dog.at.z) > .8) { dog.at = P.pos.clone(); dog.ay = P.yaw; } const al = hawk.st !== 'idle' && bk.ground, tx = al ? bk.g.position.x + .8 : P.pos.x + 1.6 * Math.cos(dog.ay) + .5, tz = al ? bk.g.position.z + .5 : P.pos.z - 1.6 * Math.sin(dog.ay) + .8, dx = tx - dog.x, dz = tz - dog.z, d = Math.hypot(dx, dz), sp = d > .6 ? Math.min(d * 1.8, 6.5) : 0; if (d > 40) { dog.x = tx; dog.z = tz; } if (sp) { dog.x += dx / d * sp * dt; dog.z += dz / d * sp * dt; } { const o = al ? hawk.g.position : P.pos, q = (sp ? Math.atan2(-dx, -dz) : Math.atan2(dog.x - o.x, dog.z - o.z)) - dog.yaw; dog.yaw += Math.atan2(Math.sin(q), Math.cos(q)) * Math.min(1, dt * (sp ? 9 : 3)); dog.g.rotation.y = dog.yaw; } dog.g.position.set(dog.x, Math.max(heightAt(dog.x, dog.z), U.tide.value - .3), dog.z); dog.g.userData.update(T0, sp, dt, al); if (al && (dog.bark -= dt) < 0) { dog.bark = 1.6; dog.g.userData.bark(); sfx.bark(dog.g.position); } }
  for (const d of drops) if (d.t > 0) { d.t -= dt; d.v.y -= 9 * dt; d.o.position.addScaledVector(d.v, dt); if (d.t <= 0) d.o.visible = false; }
  for (let i = flying.length; i--;) { const f = flying[i]; f.t += dt * 1.5; const u = clamp(f.t); f.m.position.lerpVectors(f.a, bk.g.position, u); f.m.position.y += Math.sin(u * Math.PI) * 1.5 + .3 * u; f.m.rotation.set(u * 5, u * 7, 0); if (u >= 1) { scene.remove(f.m); flying.splice(i, 1); } }
}
function view(dt) {
  // balde: na mão esquerda enquanto anda, no chão enquanto pesca
  if (bk.ground) { const b = bk.g; if (b.parent !== scene) { scene.add(b); b.scale.setScalar(1); b.rotation.set(0, P.yaw, 0); } if (bk.off && P.raft) b.position.copy(bk.off).applyAxisAngle(V(0, 1, 0), jan.yaw).add(jan.g.position); else b.position.y = Math.max(heightAt(b.position.x, b.position.z), U.tide.value - .1); if (!P.raft && Math.hypot(b.position.x - P.pos.x, b.position.z - P.pos.z) > 4.2 && A.st === 'idle' && (hawk.st === 'idle' || hawk.st === 'flee')) bk.ground = false; }
  if (!bk.ground) { const b = bk.g; if (b.parent !== vm) vm.add(b); b.scale.setScalar(.72); b.position.set(-.47, -.66 + Math.sin(P.bob * 2) * .012, -.78); b.rotation.set(.12, .3, Math.sin(P.bob) * .06); }
  const s = Math.sin(P.bob) * .01, a = A.act, g = T[S.tool], sw = Math.sin(a * Math.PI); vm.position.set(s, Math.abs(s) * .8 - .005 + Math.sin(U.time.value * 1.6) * .002, 0); g.position.set(0, 0, 0); g.rotation.set(0, 0, 0);
  if (S.tool === 'mao') { g.position.set(0, -sw * .16, -sw * .16); g.rotation.x = -sw * .25; } else if (S.tool === 'ciscador') { if (a > 0) { const u = 1 - a, k = (p, q) => { const t = clamp((u - p) / (q - p)); return t * t * (3 - 2 * t); }, up = k(0, .3) - k(.3, .58), hit = k(.3, .58) - k(.68, 1); g.position.set(0, up * .1 - hit * .02, up * .08 - hit * .34 + k(.58, .8) * (1 - k(.8, 1)) * .16); g.rotation.x = up * .16 - hit * .07; } } else if (S.tool === 'puca') { g.rotation.x = -sw * .55; g.position.z = -sw * .25; } else if (S.tool === 'tarrafa') { g.visible = A.st === 'idle'; g.rotation.y = -A.charge * .5; g.position.z = A.charge * .1; } else { const k = g.userData.k; k.rotation.x = .52 + A.charge * .75 - (A.st === 'fly' ? sw * .55 : 0) - (A.st === 'wait' || A.st === 'bite' ? .2 : 0) + (A.st === 'fight' ? .2 - A.ten * .25 + Math.sin(U.time.value * 24) * .008 * (A.surge ? 3 : 1) : 0); if (g.userData.crank && A.st === 'fight' && mouse) g.userData.crank.rotation.x += dt * 14; cam.updateMatrixWorld(); g.userData.tip.getWorldPosition(tip.position); }
  // andando, a esquerda leva o balde; com o balde no chão, as duas mãos vão para a ferramenta
  bk.al.rotation.x = bk.ground ? 1.15 : 0; if (g.userData.lh) (g.userData.lr || g.userData.lh).visible = bk.ground; bkHand.visible = !bk.ground; if (!bk.ground) { bk.g.updateMatrix(); bkHand.position.set(0, bk.hy, 0).applyMatrix4(bk.g.matrix); bkHand.rotation.set(0, bk.g.rotation.y, 0); }
  if (line.visible) { const p = lineG.attributes.position, sag = A.st === 'fight' ? .05 : .9; for (let i = 0; i < 16; i++) { const u = i / 15, q = tip.position.clone().lerp(bobber.position, u); q.y -= Math.sin(u * Math.PI) * sag * (1 - u * .4); if (q.y < U.tide.value && u > .3) q.y = U.tide.value + .02; p.setXYZ(i, q.x, q.y, q.z); } p.needsUpdate = true; }
}
const tg = $('tide').getContext('2d');
function ui(hint) {
  const h = S.hour | 0, m = (S.hour % 1 * 6 | 0) * 10; txt('hr', `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`); const up = tideAt(S.hour + .1) > tideAt(S.hour), lv = (U.tide.value + .8) / 1.12; txt('tt', ic('onda') + ic(up ? 'sobe' : 'desce')); txt('sky', ic(S.hour < 17.8 ? 'sol' : 'lua')); txt('money', ic('moeda') + `<span>${S.money}</span>`); $('ring').style.display = ring > 0 ? 'block' : 'none'; $('rg').setAttribute('stroke-dasharray', `${clamp(ring) * 169.6} 200`);
  tg.clearRect(0, 0, 224, 80); tg.fillStyle = '#4fb3d9'; tg.beginPath(); tg.moveTo(0, 80); for (let i = 0; i <= 224; i += 8) tg.lineTo(i, 66 - (tideAt(5 + i / 224 * 15) + .8) / 1.12 * 52); tg.lineTo(224, 80); tg.fill(); const x = (S.hour - 5) / 15 * 224; tg.fillStyle = '#ffcf33'; tg.beginPath(); tg.arc(x, 66 - lv * 52, 9, 0, 7); tg.fill();
  const n = S.bucket.length, v = S.bucket.reduce((a, i) => a + price(i), 0), fr = n ? S.bucket.reduce((a, i) => a + freshness(i), 0) / n * 100 | 0 : 0; txt('bucket', `${ic(S.own.caixa ? 'caixa' : 'balde')}<div style="display:flex;gap:10px;align-items:center"><div id="bar"><i style="width:${n / cap() * 100}%"></i></div>${n}/${cap()}</div><div id="bv">${n ? `<span>${money(v)}</span><span title="Frescor">${ic('gelo')} ${fr}%</span>` : ''}</div>`); txt('prompt', hint);
  const [t, p, l] = route(goal()); txt('goal', t); const mk = $('mark'); mk.style.display = 'none'; if (p) { const q = p.clone(); q.y += 1.9; const d = Math.hypot(p.x - P.pos.x, p.z - P.pos.z); q.project(cam); if (q.z < 1 && d > 4 && Math.abs(q.x) < .95 && Math.abs(q.y) < .9) { mk.style.display = 'block'; mk.style.left = (q.x + 1) * 50 + '%'; mk.style.top = (1 - q.y) * 50 + '%'; txt('mark', `${ic(l)} ${d | 0} m`); } }
  const al = hawk.st !== 'idle' && !hawk.scared; txt('warn', al ? ic('gaviao') + (hawk.st === 'flee' ? ic('peixe') : '') + kbd('F') + ic('grito') : ''); const ar = $('arrow'); ar.style.display = 'none'; if (al) { const q = hawk.g.position.clone().applyMatrix4(cam.matrixWorldInverse); if (q.clone().normalize().z > -HAWK.cone) { ar.style.display = 'block'; ar.style.transform = `rotate(${Math.atan2(q.x, q.z < 0 ? q.y : -Math.abs(q.y) - .1)}rad)`; } }
}
function step(dt) {
  U.time.value += dt; const on = mode === 'play' && !asleep; let hint = '';
  if (on) { S.hour += dt / 60 / DAY.minPerHour; S.bucket.forEach(i => i.age += dt / 60 / DAY.minPerHour); if (S.hour >= DAY.end) sleep(true); }
  U.tide.value = tideAt(S.hour);
  if (on) { move(dt); hint = interact(); const th = mode === 'play' ? tools(dt) : ''; if (A.st === 'fight' || A.st === 'bite' || !hint) hint = th; }
  else if (mode === 'menu') { P.y = heightAt(P.pos.x, P.pos.z); cam.position.set(P.pos.x, P.y + 1.64, P.pos.z); cam.rotation.set(P.pitch, P.yaw + Math.sin(U.time.value * .08) * .06, 0); }
  cam.updateMatrixWorld(); if (mode !== 'modal') { life(dt); if (on) hawkUp(dt); } view(dt); vm.visible = mode !== 'menu';
  const sd = setTime(S.hour, sun, hemi, scene.fog); const c = V(Math.round(P.pos.x), P.pos.y, Math.round(P.pos.z)).addScaledVector(fwd(), 14); const d = sd.clone(); if (d.y < .12) d.set(.3, .6, -.6).normalize(); sun.target.position.copy(c); sun.position.copy(c).addScaledVector(d, 90);
  if ((sndT -= dt) < 0) { // o mar soa da beira mais próxima; mato e casas abafam (d > 22), a rajada mexe nas folhas
    sndT = .1; const x = P.pos.x, d = P.pos.z - coast(x), q = (x * -.8 + P.pos.z * .6) - U.time.value * 6; if (Math.abs(x - (sea.x ?? 1e9)) > 1 || Math.abs(U.tide.value - sea.h) > .03) { sea.x = x; sea.h = U.tide.value; sea.z = zAtDepth(x, .03); }
    ambient({ cam: cam.position, fwd: look(), sea, phase: swashPhase(x, U.time.value), oclusao: sstep(21, 34, d), mato: sstep(8, 26, d) * (1 - .6 * sstep(50, 60, d)), rajada: .5 + .32 * Math.sin(q * .13) });
  }
  if ((uiT -= dt) < 0 && mode !== 'menu') { uiT = .08; ui(hint); }
}
let last = performance.now(), slow = 0, fps = 60;
function frame(n) { const raw = (n - last) / 1000, dt = Math.min(.05, raw); last = n; step(dt); probe(); rend.render(scene, cam); if (raw < .5) { fps += (1 / Math.max(raw, .001) - fps) * .03; slow = fps < 38 ? slow + 1 : 0; if (slow > 150 && ratio > .8) { slow = 0; ratio = Math.max(.8, ratio - .25); rend.setPixelRatio(ratio); resize(); } } requestAnimationFrame(frame); }
hotbar(); requestAnimationFrame(frame);
addEventListener('beforeunload', save);
if (['localhost', '127.0.0.1'].includes(location.hostname)) window.__mb = { dog, pens, T, bkHand, get S() { return S; }, set S(v) { S = v; }, P, A, U, hawk, bk, jan, schools, crabs, holes, key, down, step, probe, shake, ripple, audioState, setTool, makeBucket, heightAt, coast, zAtDepth, play, rend, scene, cam, get fps() { return fps; }, get mode() { return mode; }, set mouse(v) { if (v) down.mouse = 1; else if (mouse) down.up = 1; mouse = v; }, noLock() { noLock = true; } };
