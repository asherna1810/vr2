// מרכז חשיבה מחשובית ורובוטיקה · מחוז דרום · WebXR (Meta Quest + מחשב/טלפון)
// יוצר: אשר נחמני · תקשוב מחוז דרום · כל המודלים נבנו בקוד, הצלילים נוצרים בדפדפן
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const Q = new URLSearchParams(location.search);
const TEST = Q.has('test');
const $ = (s) => document.querySelector(s);
const FONT = 'Rubik, "Arial Hebrew", Arial, sans-serif';
const D2R = Math.PI / 180, TAU = Math.PI * 2;
const clamp = THREE.MathUtils.clamp;
const rnd = (a, b) => a + Math.random() * (b - a);
const shuffle = (a) => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const EYE = 1.5;
const state = { mode: 'loading', cur: -1, badges: 0, finale: false, time: 0, events: [], sound: true };
const log = (e) => { state.events.push(e); if (state.events.length > 300) state.events.shift(); };
const INK = '#1b1f3b', CREAM = '#fbf7ef', NAVY = '#16204a', GOLD = '#f2b53a', CYAN = '#22d3ee';

// ---------------------------------------------------------------- layout: a boulevard ("מסלול") running north from the entry plaza
// stations alternate right / left of the boulevard; the player stands at the edge and faces the station
const ST = [];
const NST = 8; // number of stations (the 8th is the coding-games arcade)
for (let k = 1; k <= NST; k++) { const side = k % 2 ? 1 : -1; ST[k] = { x: side * 4.6, z: -8 - (k - 1) * 7, yaw: side > 0 ? -Math.PI / 2 : Math.PI / 2, side }; }
ST[0] = { x: 0, z: -65, yaw: 0, side: 0 };       // finale (certificate)
const START = { x: 0, z: 4.2, yaw: 0, pitch: 0.06 };
const BOUNDS = { x0: -14, x1: 14, z0: -72, z1: 9 };

// ---------------------------------------------------------------- renderer / scene
const stage = $('#stage');
const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance', preserveDrawingBuffer: TEST });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
renderer.setSize(innerWidth, innerHeight);
renderer.xr.enabled = true;
renderer.xr.setReferenceSpaceType('local-floor');
renderer.xr.setFoveation(1);
stage.appendChild(renderer.domElement);
const scene = new THREE.Scene();
scene.fog = new THREE.Fog(0xf0a487, 60, 260);
const camera = new THREE.PerspectiveCamera(innerWidth < innerHeight ? 92 : 72, innerWidth / innerHeight, 0.05, 900);
camera.rotation.order = 'YXZ';
camera.position.set(0, EYE, 0);
const rig = new THREE.Group(); rig.add(camera); scene.add(rig);
scene.add(new THREE.HemisphereLight(0xffe4ec, 0x7a5466, 1.45));
const SUN_DIR = new THREE.Vector3(-0.42, 0.16, -0.89).normalize(); // a low Negev sunset at the far end of the boulevard
const sunLight = new THREE.DirectionalLight(0xffc78a, 1.3); sunLight.position.copy(SUN_DIR).multiplyScalar(60); scene.add(sunLight);
const fill = new THREE.DirectionalLight(0xdfe8ff, 0.9); fill.position.set(10, 30, 40); scene.add(fill);

// ---------------------------------------------------------------- helpers
const _c = new THREE.Color(), _v1 = new THREE.Vector3(), _v2 = new THREE.Vector3(), _v3 = new THREE.Vector3(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _m4 = new THREE.Matrix4(), _s = new THREE.Vector3();
const matCache = new Map();
function lam(color, o = {}) { const k = color + '|' + JSON.stringify(o); if (!matCache.has(k)) matCache.set(k, new THREE.MeshLambertMaterial({ color, ...o })); return matCache.get(k); }
function basic(color, o = {}) { const k = 'b' + color + '|' + JSON.stringify(o); if (!matCache.has(k)) matCache.set(k, new THREE.MeshBasicMaterial({ color, ...o })); return matCache.get(k); }
function add(parent, geo, mat, x = 0, y = 0, z = 0, ry = 0) { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.rotation.y = ry; parent.add(m); return m; }
const GEO = {
  box: new THREE.BoxGeometry(1, 1, 1), cyl: new THREE.CylinderGeometry(0.5, 0.5, 1, 20), cyl8: new THREE.CylinderGeometry(0.5, 0.5, 1, 8), hex: new THREE.CylinderGeometry(0.5, 0.5, 1, 6),
  cone: new THREE.ConeGeometry(0.5, 1, 20), sph: new THREE.SphereGeometry(0.5, 20, 14), sphLo: new THREE.SphereGeometry(0.5, 10, 7),
  oct: new THREE.OctahedronGeometry(0.5), plane: new THREE.PlaneGeometry(1, 1), tor: new THREE.TorusGeometry(0.5, 0.12, 8, 28),
};
class Batch { // merges static decor into one draw call (vertex colours)
  constructor() { this.list = []; }
  add(geo, color, x = 0, y = 0, z = 0, sx = 1, sy = 1, sz = 1, ry = 0, rx = 0, rz = 0) {
    let g = geo.index ? geo.toNonIndexed() : geo.clone();
    for (const a of Object.keys(g.attributes)) if (a !== 'position' && a !== 'normal') g.deleteAttribute(a);
    g.clearGroups();
    _m4.compose(_v1.set(x, y, z), _q.setFromEuler(_e.set(rx, ry, rz)), _s.set(sx, sy, sz)); g.applyMatrix4(_m4);
    const n = g.attributes.position.count, col = new Float32Array(n * 3); _c.set(color);
    for (let i = 0; i < n; i++) { col[i * 3] = _c.r; col[i * 3 + 1] = _c.g; col[i * 3 + 2] = _c.b; }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3)); this.list.push(g); return this;
  }
  build(parent, unlit = false) {
    if (!this.list.length) return null;
    const m = new THREE.Mesh(mergeGeometries(this.list, false), unlit ? new THREE.MeshBasicMaterial({ vertexColors: true, fog: false }) : new THREE.MeshLambertMaterial({ vertexColors: true }));
    m.matrixAutoUpdate = false; parent.add(m); m.updateMatrix(); this.list = []; return m;
  }
}
function rr(ctx, x, y, w, h, r) { ctx.beginPath(); if (ctx.roundRect) ctx.roundRect(x, y, w, h, r); else ctx.rect(x, y, w, h); }
function wrap(ctx, text, maxW) {
  const out = [];
  for (const para of String(text).split('\n')) {
    const words = para.split(' '); let cur = '';
    for (const w of words) { const t = cur ? cur + ' ' + w : w; if (ctx.measureText(t).width > maxW && cur) { out.push(cur); cur = w; } else cur = t; }
    out.push(cur);
  }
  return out;
}
function txt(ctx, s, x, y, size, color = INK, weight = 700, align = 'right') {
  ctx.font = `${weight} ${size}px ${FONT}`; ctx.fillStyle = color; ctx.textAlign = align; ctx.textBaseline = 'middle'; ctx.direction = 'rtl'; ctx.fillText(s, x, y);
}
function txtL(ctx, s, x, y, size, color = INK, weight = 700, align = 'left') { // left-to-right (numbers, codes)
  ctx.font = `${weight} ${size}px ${FONT}`; ctx.fillStyle = color; ctx.textAlign = align; ctx.textBaseline = 'middle'; ctx.direction = 'ltr'; ctx.fillText(s, x, y); ctx.direction = 'rtl';
}
function para(ctx, s, xRight, y, maxW, size, lh, color = INK, weight = 500, align = 'right') {
  ctx.font = `${weight} ${size}px ${FONT}`; const lines = wrap(ctx, s, maxW);
  lines.forEach((l, i) => txt(ctx, l, xRight, y + i * size * lh, size, color, weight, align)); return lines.length;
}
const panels = [];
function makePanel(wM, hM, px = 600, o = {}) {
  const canvas = document.createElement('canvas'); canvas.width = Math.round(wM * px); canvas.height = Math.round(hM * px);
  const ctx = canvas.getContext('2d');
  const tex = new THREE.CanvasTexture(canvas); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
  const mat = new THREE.MeshBasicMaterial({ map: tex, transparent: true, side: o.double ? THREE.DoubleSide : THREE.FrontSide, fog: false });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(wM, hM), mat);
  const p = { mesh, canvas, ctx, tex, W: canvas.width, H: canvas.height, fn: null,
    draw(fn) { if (fn) this.fn = fn; if (!this.fn) return; ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, this.W, this.H); ctx.direction = 'rtl'; this.fn(ctx, this.W, this.H); tex.needsUpdate = true; } };
  mesh.userData.panel = p; panels.push(p); return p;
}
function canvasTex(w, h, fn) { const c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d'); x.direction = 'rtl'; fn(x, w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t; }
function faceO(obj) { obj.rotation.y = Math.atan2(-obj.position.x, -obj.position.z); return obj; } // face the station's stand point (local origin)
function hex(n) { return '#' + n.toString(16).padStart(6, '0'); }
function arrowPath(ctx, cx, cy, s, ang, color) { // arrow pointing in direction ang (0 = up, clockwise)
  ctx.save(); ctx.translate(cx, cy); ctx.rotate(ang); ctx.fillStyle = color; ctx.beginPath();
  ctx.moveTo(0, -s); ctx.lineTo(s * 0.62, -s * 0.12); ctx.lineTo(s * 0.24, -s * 0.12); ctx.lineTo(s * 0.24, s * 0.8); ctx.lineTo(-s * 0.24, s * 0.8); ctx.lineTo(-s * 0.24, -s * 0.12); ctx.lineTo(-s * 0.62, -s * 0.12); ctx.closePath(); ctx.fill(); ctx.restore();
}
function turnArrow(ctx, cx, cy, s, dir, color) { // dir +1 = turn right, −1 = turn left
  ctx.save(); ctx.translate(cx, cy); ctx.scale(dir, 1); ctx.strokeStyle = color; ctx.fillStyle = color; ctx.lineWidth = s * 0.34; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  ctx.beginPath(); ctx.moveTo(-s * 0.45, s * 0.85); ctx.lineTo(-s * 0.45, -s * 0.05); ctx.quadraticCurveTo(-s * 0.45, -s * 0.4, -s * 0.1, -s * 0.4); ctx.lineTo(s * 0.25, -s * 0.4); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(s * 0.95, -s * 0.4); ctx.lineTo(s * 0.2, -s * 0.95); ctx.lineTo(s * 0.2, s * 0.15); ctx.closePath(); ctx.fill(); ctx.restore();
}
function loopIcon(ctx, cx, cy, s, color) {
  ctx.save(); ctx.translate(cx, cy); ctx.strokeStyle = color; ctx.fillStyle = color; ctx.lineWidth = s * 0.2; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.arc(0, 0, s * 0.62, -2.6, 1.2); ctx.stroke();
  const a = 1.2, hx = Math.cos(a) * s * 0.62, hy = Math.sin(a) * s * 0.62;
  ctx.beginPath(); ctx.moveTo(hx + s * 0.32, hy - s * 0.05); ctx.lineTo(hx - s * 0.14, hy + s * 0.32); ctx.lineTo(hx - s * 0.2, hy - s * 0.28); ctx.closePath(); ctx.fill(); ctx.restore();
}
function checkMark(ctx, cx, cy, s, color = '#fff') { ctx.save(); ctx.strokeStyle = color; ctx.lineWidth = s * 0.22; ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.beginPath(); ctx.moveTo(cx - s * 0.5, cy); ctx.lineTo(cx - s * 0.12, cy + s * 0.4); ctx.lineTo(cx + s * 0.55, cy - s * 0.4); ctx.stroke(); ctx.restore(); }
function xMark(ctx, cx, cy, s, color = '#fff') { ctx.save(); ctx.strokeStyle = color; ctx.lineWidth = s * 0.22; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(cx - s * 0.4, cy - s * 0.4); ctx.lineTo(cx + s * 0.4, cy + s * 0.4); ctx.moveTo(cx + s * 0.4, cy - s * 0.4); ctx.lineTo(cx - s * 0.4, cy + s * 0.4); ctx.stroke(); ctx.restore(); }
// a drawn icon per station (identical on every device)
function drawIcon(ctx, id, cx, cy, s, col = '#ffffff') {
  ctx.save(); ctx.translate(cx, cy); ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.fillStyle = col; ctx.strokeStyle = col;
  if (id === 'decomp') { const g = s * 0.08; rr(ctx, -s * 0.42, -s * 0.42, s * 0.84, s * 0.84, s * 0.1); ctx.lineWidth = s * 0.07; ctx.stroke(); for (const [x, y] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) { rr(ctx, x * s * 0.2 - s * 0.14, y * s * 0.2 - s * 0.14, s * 0.28, s * 0.28, g); ctx.fill(); } }
  else if (id === 'pattern') { ctx.beginPath(); ctx.moveTo(-s * 0.36, s * 0.18); ctx.lineTo(-s * 0.2, -s * 0.14); ctx.lineTo(-s * 0.04, s * 0.18); ctx.closePath(); ctx.fill(); ctx.beginPath(); ctx.arc(s * 0.14, s * 0.04, s * 0.13, 0, TAU); ctx.fill(); ctx.beginPath(); ctx.arc(s * 0.4, s * 0.04, s * 0.09, 0, TAU); ctx.globalAlpha = 0.6; ctx.fill(); ctx.globalAlpha = 1; }
  else if (id === 'algo') { ctx.lineWidth = s * 0.1; ctx.beginPath(); ctx.moveTo(-s * 0.36, s * 0.36); ctx.lineTo(-s * 0.36, -s * 0.1); ctx.lineTo(s * 0.2, -s * 0.1); ctx.lineTo(s * 0.2, -s * 0.3); ctx.stroke(); ctx.beginPath(); ctx.arc(s * 0.2, -s * 0.38, s * 0.1, 0, TAU); ctx.fill(); ctx.beginPath(); ctx.arc(-s * 0.36, s * 0.36, s * 0.09, 0, TAU); ctx.fill(); }
  else if (id === 'cond') { ctx.lineWidth = s * 0.08; ctx.beginPath(); ctx.moveTo(0, -s * 0.42); ctx.lineTo(s * 0.42, 0); ctx.lineTo(0, s * 0.42); ctx.lineTo(-s * 0.42, 0); ctx.closePath(); ctx.stroke(); ctx.font = `700 ${s * 0.5}px ${FONT}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('?', 0, s * 0.03); }
  else if (id === 'debug') { ctx.beginPath(); ctx.ellipse(0, s * 0.08, s * 0.2, s * 0.28, 0, 0, TAU); ctx.fill(); ctx.beginPath(); ctx.arc(0, -s * 0.24, s * 0.12, 0, TAU); ctx.fill(); ctx.lineWidth = s * 0.06; for (const y of [-0.04, 0.12, 0.28]) { ctx.beginPath(); ctx.moveTo(-s * 0.2, y * s); ctx.lineTo(-s * 0.4, y * s - s * 0.08); ctx.moveTo(s * 0.2, y * s); ctx.lineTo(s * 0.4, y * s - s * 0.08); ctx.stroke(); } }
  else if (id === 'robot') { ctx.lineWidth = s * 0.06; ctx.beginPath(); ctx.moveTo(0, -s * 0.24); ctx.lineTo(0, -s * 0.4); ctx.stroke(); ctx.beginPath(); ctx.arc(0, -s * 0.42, s * 0.06, 0, TAU); ctx.fill(); rr(ctx, -s * 0.36, -s * 0.24, s * 0.72, s * 0.56, s * 0.14); ctx.fill(); ctx.fillStyle = 'rgba(0,0,0,.45)'; ctx.beginPath(); ctx.arc(-s * 0.13, 0, s * 0.08, 0, TAU); ctx.arc(s * 0.13, 0, s * 0.08, 0, TAU); ctx.fill(); }
  else if (id === 'ai') { const P = [[-0.34, -0.28], [-0.34, 0.0], [-0.34, 0.28], [0, -0.16], [0, 0.16], [0.34, 0]]; ctx.lineWidth = s * 0.04; for (const a of [0, 1, 2]) for (const b of [3, 4]) { ctx.beginPath(); ctx.moveTo(P[a][0] * s, P[a][1] * s); ctx.lineTo(P[b][0] * s, P[b][1] * s); ctx.stroke(); } for (const b of [3, 4]) { ctx.beginPath(); ctx.moveTo(P[b][0] * s, P[b][1] * s); ctx.lineTo(P[5][0] * s, P[5][1] * s); ctx.stroke(); } for (const p of P) { ctx.beginPath(); ctx.arc(p[0] * s, p[1] * s, s * 0.08, 0, TAU); ctx.fill(); } }
  else if (id === 'games') { // a game controller
    rr(ctx, -s * 0.44, -s * 0.2, s * 0.88, s * 0.4, s * 0.2); ctx.fill();
    ctx.beginPath(); ctx.arc(-s * 0.3, s * 0.14, s * 0.15, 0, TAU); ctx.arc(s * 0.3, s * 0.14, s * 0.15, 0, TAU); ctx.fill();
    ctx.fillStyle = 'rgba(0,0,0,.5)'; ctx.fillRect(-s * 0.33, -s * 0.035, s * 0.18, s * 0.07); ctx.fillRect(-s * 0.275, -s * 0.09, s * 0.07, s * 0.18);
    for (const [x, y] of [[0.22, -0.05], [0.32, 0.05]]) { ctx.beginPath(); ctx.arc(x * s, y * s, s * 0.05, 0, TAU); ctx.fill(); } }
  else if (id === 'cert') { ctx.beginPath(); ctx.arc(0, -s * 0.08, s * 0.26, 0, TAU); ctx.fill(); ctx.beginPath(); ctx.moveTo(-s * 0.18, s * 0.08); ctx.lineTo(-s * 0.26, s * 0.44); ctx.lineTo(-s * 0.06, s * 0.32); ctx.lineTo(0, s * 0.12); ctx.moveTo(s * 0.18, s * 0.08); ctx.lineTo(s * 0.26, s * 0.44); ctx.lineTo(s * 0.06, s * 0.32); ctx.lineTo(0, s * 0.12); ctx.fill(); }
  ctx.restore();
}

// ---------------------------------------------------------------- audio (synthesized, no voice)
const audio = { ctx: null, master: null };
function initAudio() {
  if (audio.ctx) { if (audio.ctx.state === 'suspended') audio.ctx.resume(); return; }
  try { audio.ctx = new (window.AudioContext || window.webkitAudioContext)(); audio.master = audio.ctx.createGain(); audio.master.gain.value = state.sound ? 0.5 : 0; audio.master.connect(audio.ctx.destination); } catch (e) { audio.ctx = null; }
}
function tone(f, d = 0.15, type = 'sine', v = 0.3, at = 0, f2 = null) {
  const a = audio.ctx; if (!a) return; const t = a.currentTime + at;
  const o = a.createOscillator(), g = a.createGain(); o.type = type; o.frequency.setValueAtTime(f, t); if (f2) o.frequency.exponentialRampToValueAtTime(f2, t + d);
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(v, t + 0.012); g.gain.exponentialRampToValueAtTime(0.0001, t + d);
  o.connect(g); g.connect(audio.master); o.start(t); o.stop(t + d + 0.05);
}
function noise(d = 0.3, v = 0.2, fq = 800, at = 0) {
  const a = audio.ctx; if (!a) return; const t = a.currentTime + at; const n = Math.floor(a.sampleRate * d), buf = a.createBuffer(1, n, a.sampleRate), ch = buf.getChannelData(0);
  for (let i = 0; i < n; i++) ch[i] = (Math.random() * 2 - 1) * (1 - i / n);
  const s = a.createBufferSource(); s.buffer = buf; const f = a.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = fq; const g = a.createGain(); g.gain.value = v;
  s.connect(f); f.connect(g); g.connect(audio.master); s.start(t);
}
const sfx = {
  click: () => tone(1046, 0.05, 'triangle', 0.16),
  place: () => { tone(520, 0.06, 'square', 0.07); tone(780, 0.08, 'triangle', 0.14, 0.05); },
  good: () => { tone(700, 0.1, 'triangle', 0.22); tone(1050, 0.16, 'triangle', 0.22, 0.08); },
  bad: () => { tone(200, 0.26, 'sawtooth', 0.12, 0, 130); },
  step: () => tone(330, 0.05, 'square', 0.05),
  turn: () => tone(480, 0.06, 'square', 0.05, 0, 620),
  beep: () => tone(1400, 0.07, 'sine', 0.14),
  crash: () => { noise(0.25, 0.3, 500); tone(150, 0.2, 'sawtooth', 0.1, 0, 90); },
  print: () => { for (let i = 0; i < 14; i++) tone(260 + (i % 4) * 50, 0.08, 'square', 0.035, i * 0.11); },
  badge: () => { [587, 740, 880, 1175].forEach((f, i) => tone(f, 0.28, 'triangle', 0.22, i * 0.08)); tone(1760, 0.5, 'sine', 0.1, 0.34); },
  motor: () => { tone(90, 0.9, 'sawtooth', 0.06, 0, 160); },
  think: () => { for (let i = 0; i < 8; i++) tone(600 + Math.random() * 900, 0.06, 'sine', 0.08, i * 0.09); },
  fanfare: () => { [392, 523, 659, 784, 659, 784, 1047].forEach((f, i) => tone(f, i === 6 ? 0.9 : 0.22, 'triangle', 0.25, i * 0.16)); for (let i = 0; i < 6; i++) noise(0.4, 0.25, 600 + i * 200, 1.2 + i * 0.35); },
  whoosh: () => noise(0.3, 0.14, 1400),
};

// ---------------------------------------------------------------- interaction registry
const clickables = [];
function clickable(obj, fn, o = {}) { obj.userData.onClick = fn; obj.userData.hoverScale = o.hoverScale ?? 1.06; clickables.push(obj); return obj; }
function visibleChain(o) { for (let n = o; n; n = n.parent) { if (!n.visible) return false; if (n === scene) return true; } return false; }
let groundPick = null;

// ---------------------------------------------------------------- 3D buttons (canvas-drawn, RTL)
function makeButton(w, h, label, o = {}) {
  const p = makePanel(w, h, o.px || 560);
  const b = { p, mesh: p.mesh, label, hover: false, disabled: false, color: o.color || NAVY, fg: o.fg || '#ffffff', size: o.size || 0.48, icon: o.icon || null, sub: o.sub || null, selected: false, state: null };
  b.redraw = () => p.draw((c, W, H) => {
    const r = Math.min(W, H) * 0.26;
    c.fillStyle = 'rgba(10,12,40,.35)'; rr(c, 6, 10, W - 12, H - 12, r); c.fill();
    let bg = b.disabled ? '#9aa0b4' : b.state === 'ok' ? '#22a565' : b.state === 'bad' ? '#e5484d' : b.color;
    c.fillStyle = bg; rr(c, 4, 2, W - 8, H - 14, r); c.fill();
    if (b.selected) { c.strokeStyle = GOLD; c.lineWidth = Math.max(8, H * 0.1); rr(c, 9, 7, W - 18, H - 24, r * 0.9); c.stroke(); }
    if (b.hover && !b.disabled) { c.strokeStyle = '#ffffff'; c.lineWidth = Math.max(5, H * 0.06); rr(c, 7, 5, W - 14, H - 20, r); c.stroke(); }
    const cy = (H - 12) / 2 + 2; const fg = b.disabled ? '#eef0f6' : (b.state ? '#ffffff' : b.fg);
    if (b.icon) b.icon(c, W, H, cy, fg);
    else if (b.sub) { txt(c, b.label, W / 2, cy - H * 0.13, H * b.size * 0.85, fg, 700, 'center'); txt(c, b.sub, W / 2, cy + H * 0.22, H * 0.2, fg, 500, 'center'); }
    else txt(c, b.label, W / 2, cy, H * b.size, fg, 700, 'center');
  });
  b.setLabel = (l) => { b.label = l; b.redraw(); };
  b.set = (k, v) => { if (b[k] !== v) { b[k] = v; b.redraw(); } };
  b.mesh.userData.btn = b;
  clickable(b.mesh, () => { if (!b.disabled && o.onClick) o.onClick(b); }, { hoverScale: 1.04 });
  b.redraw(); return b;
}
function setHover(obj, on) {
  if (!obj) return;
  const b = obj.userData.btn;
  if (b) { if (b.hover !== on) { b.hover = on; b.redraw(); } return; }
  if (obj.userData.noHover) return;
  if (on) { if (!obj.userData.baseScale) obj.userData.baseScale = obj.scale.clone(); obj.scale.copy(obj.userData.baseScale).multiplyScalar(obj.userData.hoverScale || 1.06); }
  else if (obj.userData.baseScale) { obj.scale.copy(obj.userData.baseScale); obj.userData.baseScale = null; }
  if (obj.userData.onHover) obj.userData.onHover(on);
}
const tweens = [];
function tween(dur, fn, done) { tweens.push({ t: 0, dur, fn, done }); }
const blockers = [];
function blocker(m) { m.userData.block = true; blockers.push(m); return m; }

// ---------------------------------------------------------------- sky, desert, boulevard
const world = new THREE.Group(); scene.add(world);
const COLORS = [GOLD, '#ff6b6b', '#ffb020', '#22d3ee', '#a78bfa', '#f472b6', '#34d399', '#60a5fa', '#fb923c'];
const COLN = COLORS.map((c) => parseInt(c.slice(1), 16));
const lamps = [], drones = [], spinners = [];
{
  const sky = new THREE.Mesh(new THREE.SphereGeometry(600, 32, 16), new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: { top: { value: new THREE.Color(0x2b2370) }, mid: { value: new THREE.Color(0xd9739c) }, hor: { value: new THREE.Color(0xffb27a) }, sd: { value: SUN_DIR } },
    vertexShader: 'varying vec3 vP; void main(){ vP = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
    fragmentShader: 'uniform vec3 top; uniform vec3 mid; uniform vec3 hor; uniform vec3 sd; varying vec3 vP; void main(){ float h = vP.y; vec3 c = h > 0.12 ? mix(mid, top, clamp((h-0.12)/0.55,0.,1.)) : mix(hor, mid, clamp(h/0.12,0.,1.)); if (h < 0.0) c = hor; float s = max(dot(normalize(vP), normalize(sd)), 0.0); c += vec3(1.0,0.6,0.3) * pow(s, 18.0) * 0.55; gl_FragColor = vec4(c,1.0); }',
  }));
  sky.renderOrder = -10; scene.add(sky);
  const sun = new THREE.Mesh(new THREE.CircleGeometry(16, 40), new THREE.MeshBasicMaterial({ color: 0xffd28a, fog: false }));
  sun.position.copy(SUN_DIR).multiplyScalar(330); sun.lookAt(0, 0, 0); scene.add(sun);
  // stars in the upper sky
  const sp = []; for (let i = 0; i < 400; i++) { const a = rnd(0, TAU), e = rnd(0.35, 1.45); sp.push(Math.cos(e) * Math.sin(a) * 500, Math.sin(e) * 500, Math.cos(e) * Math.cos(a) * 500); }
  const sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.Float32BufferAttribute(sp, 3));
  scene.add(new THREE.Points(sg, new THREE.PointsMaterial({ color: 0xffffff, size: 1.6, sizeAttenuation: false, transparent: true, opacity: 0.7, fog: false })));

  const gg = new THREE.PlaneGeometry(640, 640, 80, 80); gg.rotateX(-Math.PI / 2);
  const pos = gg.attributes.position, col = new Float32Array(pos.count * 3), cA = new THREE.Color(0xe0a27c), cB = new THREE.Color(0xc4805f);
  for (let i = 0; i < pos.count; i++) { const x = pos.getX(i), z = pos.getZ(i); const n = (Math.sin(x * 0.11) * Math.cos(z * 0.09) + Math.sin((x - z) * 0.04)) * 0.25 + 0.5; _c.copy(cA).lerp(cB, clamp(n, 0, 1)); col.set([_c.r, _c.g, _c.b], i * 3); }
  gg.setAttribute('color', new THREE.BufferAttribute(col, 3));
  const ground = new THREE.Mesh(gg, new THREE.MeshLambertMaterial({ vertexColors: true })); ground.position.y = -0.01; world.add(ground);
  groundPick = new THREE.Mesh(new THREE.PlaneGeometry(BOUNDS.x1 - BOUNDS.x0, BOUNDS.z1 - BOUNDS.z0).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ visible: false }));
  groundPick.position.set((BOUNDS.x0 + BOUNDS.x1) / 2, 0, (BOUNDS.z0 + BOUNDS.z1) / 2); groundPick.userData.ground = true; world.add(groundPick);

  // the circuit-board boulevard
  const LEN = 74, Z0 = 6;
  const trace = canvasTex(256, 2048, (c, w, h) => {
    c.fillStyle = '#232a52'; c.fillRect(0, 0, w, h);
    c.fillStyle = '#2b3361'; for (let y = 0; y < h; y += 64) for (let x = 0; x < w; x += 64) if ((x + y) / 64 % 2) c.fillRect(x + 2, y + 2, 60, 60);
    c.lineCap = 'round'; c.lineJoin = 'round';
    const lane = (x, color, wd) => { c.strokeStyle = color; c.lineWidth = wd; c.beginPath(); c.moveTo(x, 0); for (let y = 120; y < h; y += 240) { c.lineTo(x, y); c.lineTo(x + (x < w / 2 ? 18 : -18), y + 40); c.lineTo(x + (x < w / 2 ? 18 : -18), y + 120); c.lineTo(x, y + 160); } c.lineTo(x, h); c.stroke(); };
    lane(30, '#22d3ee', 6); lane(w - 30, '#22d3ee', 6); lane(84, 'rgba(244,114,182,.8)', 4); lane(w - 84, 'rgba(244,114,182,.8)', 4);
    c.fillStyle = '#f2b53a'; for (let y = 60; y < h; y += 128) { c.beginPath(); c.arc(w / 2, y, 7, 0, TAU); c.fill(); }
    c.strokeStyle = 'rgba(242,181,58,.55)'; c.lineWidth = 3; c.setLineDash([18, 22]); c.beginPath(); c.moveTo(w / 2, 0); c.lineTo(w / 2, h); c.stroke(); c.setLineDash([]);
  });
  trace.wrapS = trace.wrapT = THREE.RepeatWrapping; trace.repeat.set(1, 4.5);
  const blvd = new THREE.Mesh(new THREE.PlaneGeometry(4.8, LEN).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: trace, fog: false }));
  blvd.position.set(0, 0.02, Z0 - LEN / 2); world.add(blvd);
  const B = new Batch(), U = new Batch();
  B.add(GEO.box, 0x8fa0c8, -2.5, 0.06, Z0 - LEN / 2, 0.2, 0.12, LEN); B.add(GEO.box, 0x8fa0c8, 2.5, 0.06, Z0 - LEN / 2, 0.2, 0.12, LEN);
  U.add(GEO.box, 0x22d3ee, -2.62, 0.13, Z0 - LEN / 2, 0.04, 0.02, LEN); U.add(GEO.box, 0x22d3ee, 2.62, 0.13, Z0 - LEN / 2, 0.04, 0.02, LEN);
  // entry plaza: hexagon of tiles
  B.add(new THREE.CylinderGeometry(6.4, 6.6, 0.1, 6), 0x2b3361, 0, 0.03, 1.2, 1, 1, 1, Math.PI / 6);
  U.add(new THREE.TorusGeometry(6.35, 0.05, 4, 6).rotateX(Math.PI / 2), 0x22d3ee, 0, 0.1, 1.2, 1, 1, 1, Math.PI / 6);
  for (let i = 0; i < 6; i++) { const a = i * TAU / 6; B.add(GEO.hex, i % 2 ? 0x353e72 : 0x3b4580, Math.sin(a) * 3.4, 0.09, 1.2 + Math.cos(a) * 3.4, 1.6, 0.04, 1.6); }
  // station bays: hex platforms off the boulevard, with a coloured rim and a feeder trace
  for (let k = 1; k <= NST; k++) {
    const s = ST[k], cx = s.x + s.side * 2.4, cz = s.z;
    B.add(new THREE.CylinderGeometry(3.1, 3.2, 0.12, 6), 0x2b3361, cx, 0.04, cz, 1, 1, 1, Math.PI / 6);
    U.add(new THREE.TorusGeometry(3.05, 0.05, 4, 6).rotateX(Math.PI / 2), COLN[k], cx, 0.12, cz, 1, 1, 1, Math.PI / 6);
    U.add(GEO.box, COLN[k], s.x - s.side * 1.6, 0.04, cz, 3.2, 0.02, 0.08);
  }
  // finale: a round amphitheatre
  B.add(new THREE.CylinderGeometry(7.5, 7.8, 0.14, 40), 0x2b3361, 0, 0.04, -69);
  U.add(new THREE.TorusGeometry(7.4, 0.06, 4, 40).rotateX(Math.PI / 2), 0xf2b53a, 0, 0.13, -69);
  for (let i = 0; i < 3; i++) B.add(new THREE.CylinderGeometry(6.6 - i * 1.6, 6.8 - i * 1.6, 0.06, 40), i % 2 ? 0x3b4580 : 0x323a6c, 0, 0.12 + i * 0.03, -69);
  // light posts along the boulevard
  for (let z = 2; z > -63; z -= 7) for (const x of [-3.1, 3.1]) {
    if (x < 0 && z === -61) continue; // keep the view into the coding arcade (station 8) clear
    if (Math.abs(z + 8 - Math.round((z + 8) / 7) * 7) < 0.1 && false) continue;
    B.add(GEO.cyl8, 0xb8c2e0, x, 1.6, z + 3.5, 0.09, 3.2, 0.09); B.add(GEO.box, 0x8fa0c8, x * 0.94, 3.2, z + 3.5, 0.5, 0.08, 0.16);
    const L = add(world, GEO.sphLo, basic(0x9ff3ff), x * 0.88, 3.12, z + 3.5); L.scale.setScalar(0.22); lamps.push(L);
  }
  // acacia trees (שיטה) — flat canopy, very Negev
  const acacia = (x, z, s) => {
    B.add(GEO.cyl8, 0x6b4a32, x, 1.1 * s, z, 0.22 * s, 2.2 * s, 0.22 * s, 0, 0.12, 0);
    B.add(GEO.cyl8, 0x6b4a32, x + 0.45 * s, 2.2 * s, z, 0.14 * s, 1.2 * s, 0.14 * s, 0, 0, -0.7);
    B.add(GEO.sphLo, 0x6f8f3e, x, 2.9 * s, z, 3.6 * s, 0.7 * s, 3.0 * s); B.add(GEO.sphLo, 0x7fa34a, x + 0.6 * s, 3.05 * s, z + 0.3 * s, 2.4 * s, 0.5 * s, 2.2 * s);
  };
  const trees = [[-9, 6, 1], [9.5, 4, 1.1], [-12, -12, 1.2], [13, -22, 1], [-13, -33, 1.1], [12.5, -45, 1.2], [-11, -50, 1], [-17, -2, 1.3], [17, -9, 1.2], [9, -72, 1.1], [-9, -75, 1.2], [-13, -60, 1.1], [18, -36, 1.4], [-19, -24, 1.3]];
  for (const [x, z, s] of trees) acacia(x, z, s);
  // rocks + desert shrubs
  for (let i = 0; i < 140; i++) {
    const x = rnd(-40, 40), z = rnd(-75, 20); if (Math.abs(x) < 10.5 && z > -74 && z < 10) continue;
    if (i % 2) B.add(GEO.oct, 0x9b6a4f, x, 0.05, z, rnd(0.2, 0.7), rnd(0.15, 0.4), rnd(0.2, 0.6), rnd(0, 3)); else B.add(GEO.sphLo, 0x8a9a55, x, 0.12, z, rnd(0.4, 0.9), rnd(0.3, 0.5), rnd(0.4, 0.9));
  }
  // solar fields on both sides (rows of tilted panels)
  for (const sx of [-1, 1]) for (let r = 0; r < 6; r++) for (let j = 0; j < 9; j++) {
    const x = sx * (24 + r * 4.2), z = 8 - j * 8.5;
    B.add(GEO.cyl8, 0x9aa3b8, x, 0.55, z, 0.1, 1.1, 0.1);
    B.add(GEO.box, 0x1d3f8f, x, 1.15, z, 3.4, 0.08, 1.9, sx > 0 ? -0.5 : 0.5, 0, 0);
    U.add(GEO.box, 0x5fa8ff, x, 1.2, z, 3.42, 0.01, 0.06, sx > 0 ? -0.5 : 0.5, 0, 0);
  }
  // wind turbines
  for (const [x, z] of [[-60, -40], [-75, -10], [70, -55], [85, -20], [-50, -95], [55, -100]]) {
    B.add(GEO.cyl, 0xf2f2f2, x, 15, z, 1.0, 30, 1.0); B.add(GEO.box, 0xe0e0e0, x, 30, z + 0.8, 1.4, 1.4, 2.6);
    const rot = new THREE.Group(); rot.position.set(x, 30, z + 2.2); world.add(rot); spinners.push(rot);
    for (let b = 0; b < 3; b++) { const bl = add(rot, GEO.box, lam(0xf7f7f7), 0, 0, 0); bl.scale.set(0.7, 13, 0.25); bl.geometry = GEO.box; bl.position.set(Math.sin(b * TAU / 3) * 6.5, Math.cos(b * TAU / 3) * 6.5, 0); bl.rotation.z = -b * TAU / 3; }
  }
  // Beersheba-style hi-tech skyline far ahead + Ofakim homes around
  for (let i = 0; i < 34; i++) {
    const x = rnd(-120, 120), z = rnd(-190, -150), w = rnd(7, 15), h = rnd(14, 60);
    B.add(GEO.box, [0x3a4a7d, 0x46598f, 0x2f3d6b][i % 3], x, h / 2, z, w, h, w * 0.8);
    for (let f = 3; f < h; f += 4) U.add(GEO.box, [0xffd28a, 0x9ff3ff, 0xf9a8d4][(i + f) % 3], x, f, z + w * 0.41, w * 0.8, 0.5, 0.02);
  }
  for (let i = 0; i < 70; i++) {
    const a = rnd(0, TAU), r = rnd(55, 110), x = Math.sin(a) * r, z = Math.cos(a) * r - 20; if (z < -140) continue; if (Math.abs(x) < 50 && z > -30 && z < 25) continue;
    const w = rnd(5, 9), h = rnd(3.5, 8);
    B.add(GEO.box, [0xf1e3cf, 0xe8d3bb, 0xf6ead8][i % 3], x, h / 2, z, w, h, w * 0.8, a);
    B.add(GEO.box, 0x203e7a, x, h + 0.2, z, w * 0.9, 0.3, w * 0.7, a); // solar roof
  }
  // Ashalim solar tower (the real landmark near Ofakim) — on the left horizon, glowing receiver
  const tx = -140, tz = -70;
  B.add(GEO.cyl, 0xd9d9d9, tx, 120, tz, 8, 240, 8);
  U.add(GEO.box, 0xfff1b8, tx, 238, tz, 13, 16, 13);
  for (let i = 0; i < 260; i++) { const a = rnd(0, TAU), r = rnd(16, 55); B.add(GEO.box, 0xc7d8f0, tx + Math.sin(a) * r, 1.4, tz + Math.cos(a) * r, 2.6, 0.12, 2.0, a); }
  // mesas / layered cliffs (Negev hills)
  for (let i = 0; i < 26; i++) {
    const a = rnd(0, TAU), r = rnd(180, 290), x = Math.sin(a) * r, z = Math.cos(a) * r, w = rnd(30, 80), h = rnd(8, 26);
    B.add(GEO.cyl8, 0xb96a52, x, h * 0.35, z, w, h * 0.7, w * 0.6, a); B.add(GEO.cyl8, 0xc98163, x, h * 0.8, z, w * 0.8, h * 0.3, w * 0.48, a);
  }
  B.build(world); U.build(world, true);
  // delivery drones
  for (let i = 0; i < 5; i++) {
    const d = new THREE.Group(); add(d, GEO.box, lam(0xeef2ff), 0, 0, 0).scale.set(0.8, 0.22, 0.8);
    for (const [x, z] of [[0.6, 0.6], [-0.6, 0.6], [0.6, -0.6], [-0.6, -0.6]]) add(d, GEO.cyl, basic(0x22d3ee), x, 0.14, z).scale.set(0.5, 0.03, 0.5);
    add(d, GEO.box, lam(0xf2b53a), 0, -0.3, 0).scale.set(0.4, 0.35, 0.4);
    d.userData = { a: rnd(0, TAU), r: rnd(18, 34), h: rnd(9, 15), s: rnd(0.06, 0.12) * (i % 2 ? 1 : -1) }; world.add(d); drones.push(d);
  }
}

// ---------------------------------------------------------------- logos (loaded as images, drawn into canvases)
const IMG = { cs: new Image(), tk: new Image() };
IMG.cs.src = 'logo-cs.png'; IMG.tk.src = 'logo-tikshuv.png';
const imgReady = (im) => im.complete && im.naturalWidth > 0;
function drawLogo(c, im, x, y, w, h) { if (!imgReady(im)) return; const s = Math.min(w / im.naturalWidth, h / im.naturalHeight); const dw = im.naturalWidth * s, dh = im.naturalHeight * s; c.drawImage(im, x + (w - dw) / 2, y + (h - dh) / 2, dw, dh); }

// ---------------------------------------------------------------- station framework
const missions = [null];
const signs = [], pads = [];
function stationGroup(k) { const s = ST[k]; const G = new THREE.Group(); G.position.set(s.x, 0, s.z); G.rotation.y = s.yaw; world.add(G); return G; }
function makeSign(k, title) {
  const s = ST[k];
  const S = new THREE.Group(); S.position.set(s.side ? s.side * 2.95 : 0, 0, s.side ? s.z + 2.6 : s.z + 6.5); world.add(S);
  add(S, GEO.cyl8, lam(0xd7def0), 0, 1.2, 0).scale.set(0.1, 2.4, 0.1);
  const p = makePanel(1.6, 0.74, 380, { double: true }); p.mesh.position.y = 2.75; S.add(p.mesh);
  S.rotation.y = s.side ? s.side * 0.35 : 0;
  const sg = { S, p, k, title, done: false };
  sg.draw = () => p.draw((c, W, H) => {
    c.fillStyle = CREAM; rr(c, 4, 4, W - 8, H - 8, 34); c.fill();
    c.fillStyle = COLORS[k]; rr(c, 4, 4, W - 8, 92, [34, 34, 0, 0]); c.fill();
    txt(c, k === 0 ? 'סיום המסלול' : 'תחנה ' + k, W - 28, 50, 46, INK, 700);
    drawIcon(c, k === 0 ? 'cert' : missions[k] ? missions[k].icon : 'robot', 62, 50, 70, INK);
    if (sg.done) { c.fillStyle = '#22a565'; c.beginPath(); c.arc(140, 50, 30, 0, TAU); c.fill(); checkMark(c, 140, 52, 34); }
    txt(c, title, W / 2, 180, title.length > 11 ? 54 : 64, NAVY, 700, 'center');
  });
  sg.draw(); clickable(p.mesh, () => goStation(k)); p.mesh.userData.noHover = true; signs[k] = sg; return sg;
}
function makePad(k) {
  const s = ST[k];
  const m = new THREE.Mesh(new THREE.CircleGeometry(0.62, 6).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: COLN[k], transparent: true, opacity: 0.8, fog: false }));
  m.position.set(s.x, 0.06, s.z); world.add(m); pads[k] = m;
  clickable(m, () => goStation(k), { hoverScale: 1.15 });
}
class Mission {
  constructor(n, def) {
    Object.assign(this, def); this.n = n; this.done = false; this.started = false; this.active = false; this.status = ''; this.statusColor = '#0e7490';
    this.color = COLORS[n]; this.G = stationGroup(n); missions[n] = this;
    const bp = def.board || [1.5, 1.72, -1.8];
    this.board = makePanel(1.45, 1.25, 560); this.board.mesh.position.set(bp[0], bp[1], bp[2]); faceO(this.board.mesh); this.G.add(this.board.mesh);
    this.nextBtn = makeButton(1.0, 0.24, n === NST ? 'לסיום המסלול ◀' : 'לתחנה הבאה ◀', { color: '#22a565', onClick: () => goStation(n === NST ? 0 : n + 1) });
    this.nextBtn.mesh.position.set(0, -0.78, 0.01); this.board.mesh.add(this.nextBtn.mesh); this.nextBtn.mesh.visible = false;
    makeSign(n, def.title); makePad(n);
    def.build.call(this, this.G);
    this.drawBoard();
  }
  setStatus(s, color = '#0e7490') { this.status = s; this.statusColor = color; this.drawBoard(); }
  drawBoard() {
    const m = this;
    this.board.draw((c, W, H) => {
      c.fillStyle = 'rgba(10,12,40,.3)'; rr(c, 8, 12, W - 12, H - 14, 34); c.fill();
      c.fillStyle = CREAM; rr(c, 4, 4, W - 12, H - 14, 34); c.fill();
      c.fillStyle = m.color; rr(c, 4, 4, W - 12, 118, [34, 34, 0, 0]); c.fill();
      txt(c, 'תחנה ' + m.n + ' · ' + m.topic, W - 40, 40, 30, INK, 700);
      txt(c, m.title, W - 40, 86, 46, INK, 700);
      drawIcon(c, m.icon, 70, 62, 80, INK);
      if (m.done) {
        c.fillStyle = '#22a565'; c.beginPath(); c.arc(W / 2, 205, 52, 0, TAU); c.fill(); checkMark(c, W / 2, 210, 58);
        txt(c, m.skipped ? 'התחנה דולגה (מורה)' : 'כל הכבוד! קיבלתם את תג ' + m.n, W / 2, 292, 40, '#15803d', 700, 'center');
        para(c, m.winText, W - 50, 352, W - 100, 29, 1.4, INK, 500);
        c.fillStyle = 'rgba(34,211,238,.14)'; rr(c, 44, H - 170, W - 96, 124, 22); c.fill();
        txt(c, 'מה למדנו?', W - 70, H - 140, 28, '#0e7490', 700);
        para(c, m.lesson, W - 70, H - 100, W - 150, 26, 1.3, INK, 500);
      } else {
        para(c, m.text, W - 46, 162, W - 92, 30, 1.42, INK, 500);
        if (m.status) { c.fillStyle = 'rgba(27,31,59,.07)'; rr(c, 36, H - 140, W - 84, 104, 22); c.fill(); para(c, m.status, W / 2 - 4, H - 90 - (m.status.length > 34 ? 17 : 0), W - 130, 31, 1.15, m.statusColor, 700, 'center'); }
      }
    });
    if (state.cur === this.n) syncCard();
  }
  enter() { this.active = true; if (!this.started) { this.started = true; this.start && this.start(); } }
  leave() { this.active = false; this.onLeave && this.onLeave(); }
  complete(skipped = false) {
    if (this.done) return; this.done = true; this.skipped = skipped; state.badges++;
    log({ t: 'complete', n: this.n, skipped });
    sfx.badge(); this.onDone && this.onDone(skipped); if (!skipped) burst(this.G, new THREE.Vector3(-0.3, 1.7, -1.9), COLN[this.n], 110);
    this.nextBtn.mesh.visible = true; this.drawBoard(); signs[this.n].done = true; signs[this.n].draw();
    pads[this.n].material.color.set(0x22a565);
    badgeFlight(this); finaleRefresh(); mapBoard.draw(); updateHud(); toast(skipped ? 'דילוג מורה: תחנה ' + this.n : 'קיבלתם את תג ' + this.n + ': ' + this.topic + '!');
  }
  skip() { if (this.done) return; this.solveVisual && this.solveVisual(); this.complete(true); }
}
const badgeMat = (k) => new THREE.MeshLambertMaterial({ color: COLN[k], emissive: COLN[k], emissiveIntensity: 0.5 });
function badgeFlight(m) {
  const b = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.06, 6).rotateX(Math.PI / 2), badgeMat(m.n));
  const from = new THREE.Vector3(0, 1.3, -1.8), to = m.board.mesh.position.clone().add(new THREE.Vector3(0, 0.95, 0));
  b.position.copy(from); m.G.add(b);
  tween(1.6, (p) => { b.position.lerpVectors(from, to, p); b.position.y += Math.sin(p * Math.PI) * 0.7; b.rotation.y = p * 14; }, () => tween(0.4, (p) => b.scale.setScalar(1 - p + 0.001), () => m.G.remove(b)));
}

// ---------------------------------------------------------------- shared props
function seq(steps, done) { let i = 0; const nx = () => { if (i >= steps.length) { done && done(); return; } const [d, fn] = steps[i++]; tween(d, fn, nx); }; nx(); }
function bench(G, x, z, w, d, top = 0.82, color = 0xe9e4f5) {
  add(G, GEO.box, lam(color), x, top - 0.03, z).scale.set(w, 0.06, d);
  add(G, GEO.box, lam(0x3b4580), x, top - 0.08, z).scale.set(w - 0.04, 0.04, d - 0.04);
  for (const [sx, sz] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) add(G, GEO.box, lam(0x8fa0c8), x + sx * (w / 2 - 0.06), (top - 0.1) / 2, z + sz * (d / 2 - 0.06)).scale.set(0.05, top - 0.1, 0.05);
}
function makeBot(color = 0xf2f4ff, accent = 0x22d3ee, s = 1) {
  const g = new THREE.Group(); const body = new THREE.Group(); g.add(body);
  add(body, GEO.box, lam(color), 0, 0.18 * s, 0).scale.set(0.3 * s, 0.22 * s, 0.26 * s);
  add(body, GEO.box, lam(0x2b3361), 0, 0.36 * s, 0).scale.set(0.24 * s, 0.16 * s, 0.2 * s);
  for (const x of [-0.055, 0.055]) add(body, GEO.sphLo, basic(accent), x * s, 0.37 * s, -0.1 * s).scale.setScalar(0.05 * s);
  add(body, GEO.cyl8, lam(0x8fa0c8), 0, 0.5 * s, 0).scale.set(0.015 * s, 0.12 * s, 0.015 * s);
  const tip = add(body, GEO.sphLo, basic(0xf2b53a), 0, 0.57 * s, 0); tip.scale.setScalar(0.04 * s);
  for (const x of [-0.17, 0.17]) for (const z of [-0.08, 0.08]) { const w = add(g, GEO.cyl, lam(0x262a40), x * s, 0.06 * s, z * s); w.rotation.z = Math.PI / 2; w.scale.set(0.12 * s, 0.04 * s, 0.12 * s); }
  g.userData.body = body; return g;
}
function caption(G, text, x, y, z, w = 1.0, h = 0.12, color = INK, bg = 'rgba(251,247,239,.92)') {
  const p = makePanel(w, h, 520); p.mesh.position.set(x, y, z); faceO(p.mesh); G.add(p.mesh);
  p.draw((c, W, H) => { if (bg) { c.fillStyle = bg; rr(c, 2, 2, W - 4, H - 4, H * 0.4); c.fill(); } txt(c, text, W / 2, H / 2 + 2, H * 0.58, color, 700, 'center'); });
  return p;
}
function placeBtn(G, b, x, y, z) { b.mesh.position.set(x, y, z); faceO(b.mesh); G.add(b.mesh); return b; }

// ================================================================ station 1 · פירוק בעיות — "הרובוט הגנן"
new Mission(1, {
  topic: 'פירוק בעיות', title: 'הרובוט הגנן', icon: 'decomp',
  text: 'משימה גדולה: לשתול עץ שיטה בחצר בית הספר. הרובוט מבין רק צעדים קטנים! לחצו על הכרטיסים (משמאל) לפי הסדר, כדי למלא את 5 הצעדים, ואז לחצו "בדיקה". לחיצה על צעד מחזירה את הכרטיס.',
  winText: 'הרובוט שתל את העץ צעד אחרי צעד. כשמפרקים משימה גדולה לצעדים קטנים ומסדרים אותם, גם מחשב יכול לבצע אותה.',
  lesson: 'פירוק בעיה = לחלק משימה גדולה לצעדים קטנים ולסדר אותם.',
  build(G) {
    const m = this;
    m.STEPS = ['לבחור מקום שמשי בחצר', 'לחפור גומה באדמה', 'להכניס את השתיל לגומה', 'לכסות את השורשים באדמה', 'להשקות את השתיל'];
    m.slots = [null, null, null, null, null]; m.locked = [false, false, false, false, false]; m.busy = false;
    caption(G, 'הצעדים לפי הסדר', 0.3, 2.38, -1.95, 1.0, 0.13, '#ffffff', 'rgba(255,107,107,.95)');
    caption(G, 'כרטיסים', -1.02, 2.38, -1.95, 0.8, 0.13, '#ffffff', 'rgba(43,51,97,.95)');
    m.slotBtns = m.STEPS.map((s, i) => placeBtn(G, makeButton(1.05, 0.17, '', { color: '#e9e4f5', fg: INK, size: 0.36, px: 600, onClick: () => m.unslot(i) }), 0.3, 2.18 - i * 0.2, -1.95));
    m.order = shuffle([0, 1, 2, 3, 4]); if (m.order.every((v, i) => v === i)) m.order.reverse();
    m.cards = m.order.map((ci, j) => { const b = placeBtn(G, makeButton(0.95, 0.17, m.STEPS[ci], { color: NAVY, size: 0.34, px: 600, onClick: () => m.pick(ci) }), -1.02, 2.18 - j * 0.2, -1.95); b.ci = ci; return b; });
    m.check = placeBtn(G, makeButton(0.6, 0.17, 'בדיקה ✓', { color: '#ff6b6b', onClick: () => m.verify() }), 0.3, 1.12, -1.95);
    m.check.set('disabled', true);
    // the school-yard garden + robot
    const yard = new THREE.Group(); yard.position.set(-0.25, 0, -3.3); G.add(yard); m.yard = yard;
    add(yard, new THREE.CylinderGeometry(0.9, 0.95, 0.06, 24), lam(0x8a5a3c), 0, 0.03, 0);
    m.hole = add(yard, new THREE.CylinderGeometry(0.2, 0.16, 0.02, 16), lam(0x3d2817), 0.15, 0.07, 0); m.hole.visible = false;
    m.mound = add(yard, GEO.sphLo, lam(0x6b4630), 0.15, 0.06, 0); m.mound.scale.set(0.4, 0.12, 0.4); m.mound.visible = false;
    m.tree = new THREE.Group(); m.tree.position.set(0.15, 0.06, 0); yard.add(m.tree);
    add(m.tree, GEO.cyl8, lam(0x6b4a32), 0, 0.4, 0).scale.set(0.06, 0.8, 0.06);
    add(m.tree, GEO.sphLo, lam(0x6f8f3e), 0, 0.85, 0).scale.set(0.9, 0.18, 0.75); add(m.tree, GEO.sphLo, lam(0x86ad4f), 0.12, 0.92, 0.05).scale.set(0.6, 0.12, 0.5);
    m.tree.scale.setScalar(0.18); m.tree.visible = false;
    m.drops = add(yard, GEO.cone, basic(0x60a5fa, { transparent: true, opacity: 0.85 }), 0.15, 0.6, 0); m.drops.scale.set(0.12, 0.3, 0.12); m.drops.rotation.x = Math.PI; m.drops.visible = false;
    m.bot = makeBot(0xfff1f1, 0xff6b6b, 1.3); m.bot.position.set(-0.55, 0.06, 0.25); yard.add(m.bot);
    m.flag = add(yard, GEO.cone, basic(0xf2b53a), 0.15, 0.2, 0); m.flag.scale.set(0.08, 0.28, 0.08); m.flag.visible = false;
    m.refresh();
  },
  refresh() {
    const m = this;
    m.slotBtns.forEach((b, i) => { const ci = m.slots[i]; b.label = (i + 1) + '. ' + (ci === null ? '. . .' : m.STEPS[ci]); b.color = ci === null ? '#e9e4f5' : '#ffd9d9'; b.redraw(); });
    m.cards.forEach((b) => { b.mesh.visible = !m.slots.includes(b.ci); });
    m.check.set('disabled', m.slots.includes(null) || m.done);
  },
  pick(ci) { const m = this; if (m.busy || m.done) return; const i = m.slots.indexOf(null); if (i < 0) return; m.slots[i] = ci; sfx.place(); m.refresh(); if (!m.slots.includes(null)) m.setStatus('כל הצעדים במקום. לחצו "בדיקה"'); },
  unslot(i) { const m = this; if (m.busy || m.done || m.locked[i] || m.slots[i] === null) return; m.slots[i] = null; m.slotBtns[i].state = null; sfx.click(); m.refresh(); },
  verify() {
    const m = this; if (m.busy || m.slots.includes(null)) return;
    let ok = 0; m.slots.forEach((ci, i) => { const good = ci === i; m.slotBtns[i].state = good ? 'ok' : 'bad'; m.slotBtns[i].redraw(); if (good) { ok++; m.locked[i] = true; } });
    log({ t: 'm1check', ok });
    if (ok === 5) { sfx.good(); m.setStatus('מעולה! הרובוט מבצע...', '#15803d'); m.busy = true; m.play(() => m.complete()); return; }
    sfx.bad(); m.setStatus(ok + ' מתוך 5 במקום הנכון. האדומים חוזרים — מה צריך לקרות קודם?', '#c2410c'); m.busy = true;
    setTimeout(() => { m.slots = m.slots.map((ci, i) => (m.locked[i] ? ci : null)); m.slotBtns.forEach((b, i) => { if (!m.locked[i]) b.state = null; }); m.busy = false; m.refresh(); }, TEST ? 50 : 1300);
  },
  play(done) {
    const m = this, b = m.bot, p0 = b.position.clone();
    seq([
      [0.6, (p) => { m.flag.visible = true; m.flag.position.y = 0.2 + (1 - p) * 0.5; sfx.step(); }],
      [0.7, (p) => { b.position.lerpVectors(p0, new THREE.Vector3(-0.2, 0.06, 0.1), p); }],
      [0.8, (p) => { m.flag.visible = false; m.hole.visible = true; m.hole.scale.setScalar(0.2 + p); b.userData.body.rotation.x = Math.sin(p * 18) * 0.15; }],
      [0.6, (p) => { m.tree.visible = true; m.tree.scale.setScalar(0.12); m.tree.position.y = 0.06 + (1 - p) * 0.4; }],
      [0.6, (p) => { m.mound.visible = true; m.mound.scale.set(0.4, 0.12 * p + 0.01, 0.4); }],
      [1.0, (p) => { m.drops.visible = p < 0.95; m.drops.position.y = 0.7 - (p * 4 % 1) * 0.4; if (p > 0.05 && p < 0.1) sfx.place(); }],
      [1.4, (p) => { m.tree.scale.setScalar(0.12 + p * 0.88); b.userData.body.rotation.x = 0; }],
    ], done);
  },
  solveVisual() { const m = this; m.slots = [0, 1, 2, 3, 4]; m.locked = [true, true, true, true, true]; m.slotBtns.forEach((b) => (b.state = 'ok')); m.refresh(); m.hole.visible = m.mound.visible = m.tree.visible = true; m.tree.scale.setScalar(1); },
  onDone() { this.check.set('disabled', true); },
});

// ================================================================ station 2 · זיהוי דפוסים — "מסך הדפוסים"
function drawItem(c, it, cx, cy, s) {
  c.save();
  if (it.k === 'q') { c.fillStyle = 'rgba(242,181,58,.25)'; rr(c, cx - s * 0.45, cy - s * 0.45, s * 0.9, s * 0.9, s * 0.18); c.fill(); c.setLineDash([s * 0.08, s * 0.06]); c.strokeStyle = GOLD; c.lineWidth = s * 0.05; c.stroke(); c.setLineDash([]); txtL(c, '?', cx, cy + s * 0.03, s * 0.6, GOLD, 700, 'center'); }
  else if (it.k === 'tri') { c.fillStyle = it.c; c.beginPath(); c.moveTo(cx, cy - s * 0.36); c.lineTo(cx + s * 0.38, cy + s * 0.3); c.lineTo(cx - s * 0.38, cy + s * 0.3); c.closePath(); c.fill(); }
  else if (it.k === 'circ') { c.fillStyle = it.c; c.beginPath(); c.arc(cx, cy, s * 0.33, 0, TAU); c.fill(); }
  else if (it.k === 'sq') { c.fillStyle = it.c; rr(c, cx - s * 0.32, cy - s * 0.32, s * 0.64, s * 0.64, s * 0.06); c.fill(); }
  else if (it.k === 'num') { txtL(c, String(it.v), cx, cy + s * 0.04, s * 0.62, it.c || '#ffffff', 700, 'center'); }
  else if (it.k === 'tower') { const u = s * 0.085; for (let i = 0; i < it.h; i++) { c.fillStyle = i % 2 ? '#22d3ee' : '#a78bfa'; rr(c, cx - u * 1.6, cy + s * 0.42 - (i + 1) * u, u * 3.2, u * 0.9, u * 0.2); c.fill(); } }
  else if (it.k === 'arrow') { if (it.d === 0) arrowPath(c, cx, cy, s * 0.36, 0, it.c || '#ffffff'); else turnArrow(c, cx, cy, s * 0.34, it.d, it.c || '#ffffff'); }
  c.restore();
}
new Mission(2, {
  topic: 'זיהוי דפוסים', title: 'מסך הדפוסים', icon: 'pattern',
  text: 'מחשבים ורובוטים מחפשים חוקיות. על המסך יש סדרה שנקראת מימין לשמאל. מצאו את החוק ובחרו מה מגיע במקום סימן השאלה. 3 סדרות כדי לקבל תג.',
  winText: 'מצאתם חוק בכל סדרה: חזרה, הוספה קבועה וגדילה. כשמזהים דפוס, אפשר לחזות מה יקרה ולכתוב תוכנית קצרה יותר.',
  lesson: 'זיהוי דפוסים = למצוא מה חוזר על עצמו, ולהשתמש בזה כדי לחזות.',
  build(G) {
    const m = this; const T = '#f87171', C = '#22d3ee';
    m.rounds = [
      { seq: [{ k: 'tri', c: T }, { k: 'circ', c: C }, { k: 'circ', c: C }, { k: 'tri', c: T }, { k: 'circ', c: C }, { k: 'circ', c: C }, { k: 'tri', c: T }], opts: [{ k: 'tri', c: T }, { k: 'circ', c: C }, { k: 'sq', c: '#34d399' }], ans: 1, rule: 'החוק: משולש, עיגול, עיגול — וחוזר חלילה', hint: 'רמז: אחרי כל משולש באים שני עיגולים' },
      { seq: [{ k: 'num', v: 3 }, { k: 'num', v: 6 }, { k: 'num', v: 9 }, { k: 'num', v: 12 }], opts: [{ k: 'num', v: 13 }, { k: 'num', v: 15 }, { k: 'num', v: 16 }], ans: 1, rule: 'החוק: מוסיפים 3 בכל צעד (12 + 3 = 15)', hint: 'רמז: בכמה גדל כל מספר מהקודם?' },
      { seq: [{ k: 'tower', h: 1 }, { k: 'tower', h: 3 }, { k: 'tower', h: 5 }, { k: 'tower', h: 7 }], opts: [{ k: 'tower', h: 8 }, { k: 'tower', h: 10 }, { k: 'tower', h: 9 }], ans: 2, rule: 'החוק: כל מגדל גבוה ב-2 קוביות מהקודם (7 + 2 = 9)', hint: 'רמז: ספרו כמה קוביות נוספות בכל פעם' },
    ];
    m.round = 0; m.solvedRound = -1;
    // a big screen on a frame
    m.scr = makePanel(2.1, 0.88, 520); m.scr.mesh.position.set(-0.3, 1.95, -2.32); faceO(m.scr.mesh); G.add(m.scr.mesh);
    add(m.scr.mesh, GEO.box, lam(0x2b3361), 0, 0, -0.04).scale.set(2.2, 0.98, 0.06);
    for (const x of [-1.3, 0.7]) add(G, GEO.box, lam(0x8fa0c8), x, 0.75, -2.38).scale.set(0.08, 1.5, 0.08);
    m.opts = [0, 1, 2].map((i) => { const b = makeButton(0.42, 0.42, '', { color: '#fff7e0', px: 400, onClick: () => m.choose(i) }); b.icon = (c, W, H, cy) => drawItem(c, m.rounds[Math.min(m.round, 2)].opts[i], W / 2, cy, H * 0.9); b.redraw(); return placeBtn(G, b, 0.25 - i * 0.55, 1.15, -1.95); });
    caption(G, 'בחרו את מה שמגיע במקום ה-?', -0.3, 1.48, -1.97, 1.3, 0.12);
    m.bot = makeBot(0xfff4dc, 0xffb020, 1.2); m.bot.position.set(-1.25, 0, -1.6); faceO(m.bot); G.add(m.bot);
    m.drawScr();
  },
  drawScr() {
    const m = this, R = m.rounds[Math.min(m.round, 2)];
    m.scr.draw((c, W, H) => {
      c.fillStyle = '#141a3d'; rr(c, 0, 0, W, H, 26); c.fill();
      c.strokeStyle = 'rgba(34,211,238,.25)'; c.lineWidth = 2; for (let x = 30; x < W; x += 60) { c.beginPath(); c.moveTo(x, 0); c.lineTo(x, H); c.stroke(); }
      txt(c, 'סדרה ' + (Math.min(m.round, 2) + 1) + ' מתוך 3', W - 30, 40, 30, '#ffb020', 700);
      for (let i = 0; i < 3; i++) { c.fillStyle = i < m.round || m.done ? '#22a565' : 'rgba(255,255,255,.2)'; c.beginPath(); c.arc(40 + i * 40, 40, 13, 0, TAU); c.fill(); }
      const items = [...R.seq, m.reveal ? R.opts[R.ans] : { k: 'q' }]; const n = items.length, gap = Math.min(150, (W - 80) / n), s = gap * 0.95;
      items.forEach((it, i) => { const cx = W - 40 - gap / 2 - i * gap; drawItem(c, it, cx, H * 0.52, s); });
      c.fillStyle = 'rgba(255,255,255,.5)'; arrowPath(c, 70, H * 0.52 + 8, 18, -Math.PI / 2, 'rgba(255,255,255,.35)');
      if (m.reveal) txt(c, R.rule, W / 2, H - 40, 32, '#7ff7ff', 700, 'center'); else txt(c, 'קוראים מימין לשמאל ←', W / 2, H - 40, 28, 'rgba(255,255,255,.6)', 500, 'center');
    });
  },
  choose(i) {
    const m = this; if (m.done || m.reveal) return; const R = m.rounds[m.round];
    log({ t: 'm2', round: m.round, i });
    if (i !== R.ans) { sfx.bad(); m.opts[i].set('state', 'bad'); setTimeout(() => m.opts[i].set('state', null), TEST ? 30 : 700); m.setStatus('לא בדיוק. ' + R.hint, '#c2410c'); return; }
    sfx.good(); m.opts[i].set('state', 'ok'); m.reveal = true; m.drawScr(); m.setStatus('נכון! ' + R.rule, '#15803d');
    tween(0.6, (p) => { m.bot.userData.body.position.y = Math.sin(p * Math.PI) * 0.15; });
    setTimeout(() => {
      m.reveal = false; m.opts[i].state = null; m.round++;
      if (m.round >= 3) { m.round = 2; m.reveal = true; m.drawScr(); m.complete(); return; }
      m.opts.forEach((b) => b.redraw()); m.drawScr();
    }, TEST ? 60 : 1500);
  },
  solveVisual() { this.round = 2; this.reveal = true; this.drawScr(); },
});

// ================================================================ station 3 · אלגוריתם + לולאות — "בריחה מסופת החול"
const MAPS3 = [
  { max: 6, map: ['.#.#.', 'T....', '.#.#.', '..#..', '.#..S'] },
  { max: 8, map: ['##.#T', '#.#..', '.....', '.#.#.', 'S..#.'] },
];
new Mission(3, {
  topic: 'אלגוריתם ולולאות', title: 'בריחה מסופת החול', icon: 'algo',
  text: 'סופת חול מתקרבת! תכנתו את הרובר להגיע ליעד בלי להיתקע בסלעים. בונים תוכנית מהבלוקים ולוחצים "הפעלה". המקום בתוכנית מוגבל — בלוק "חזור" חוזר על הבלוק שבא אחריו. 2 שלבים, השני קשה יותר!',
  winText: 'הרובר ברח מהסופה ונכנס למקלט! כתבתם אלגוריתם: רצף מדויק של הוראות. הלולאות קיצרו את התוכנית — במקום 10 בלוקים הספיקו 8.',
  lesson: 'אלגוריתם = רצף הוראות מדויק. לולאה = חזרה על הוראה כמה פעמים, בלי לכתוב אותה שוב.',
  build(G) {
    const m = this; m.prog = []; m.running = false; m.crashes = 0; m.level = 0;
    m.TS = 0.27; m.ox = -0.35 - 2 * m.TS; m.oz = -1.95 - 2 * m.TS; m.top = 0.84;
    bench(G, -0.35, -1.95, 1.62, 1.62, 0.8, 0xd8c0a8);
    m.grid = new THREE.Group(); G.add(m.grid);
    m.rover = makeBot(0xe8f8ff, 0x22d3ee, 0.55); G.add(m.rover);
    // the sandstorm: a wall of dust that rolls in during level 2
    m.storm = new THREE.Group(); m.storm.position.set(-0.35, 0, -4.6); G.add(m.storm); m.storm.visible = false;
    const dustTex = canvasTex(128, 128, (c) => { const g = c.createRadialGradient(64, 64, 4, 64, 64, 62); g.addColorStop(0, 'rgba(214,150,90,.95)'); g.addColorStop(1, 'rgba(214,150,90,0)'); c.fillStyle = g; c.fillRect(0, 0, 128, 128); });
    m.puffs = [];
    for (let i = 0; i < 40; i++) { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: dustTex, transparent: true, depthWrite: false, opacity: 0.6 })); s.position.set(rnd(-3.5, 3.5), rnd(0.3, 3.6), rnd(-0.8, 0.8)); s.scale.setScalar(rnd(1.2, 2.4)); s.userData.p = rnd(0, TAU); m.storm.add(s); m.puffs.push(s); }
    m.strip = makePanel(1.9, 0.3, 560); m.strip.mesh.position.set(-0.35, 2.28, -2.3); faceO(m.strip.mesh); G.add(m.strip.mesh);
    const blk = (label, kind, n, x, y, color) => placeBtn(G, makeButton(0.36, 0.2, label, { color, size: 0.4, px: 520, onClick: () => m.addBlk(kind, n) }), x, y, -2.25);
    const ic = (kind, n) => (c, W, H, cy, fg) => { if (kind === 'F') arrowPath(c, W * 0.5, cy, H * 0.3, 0, fg); else if (kind === 'R') turnArrow(c, W * 0.5, cy, H * 0.26, 1, fg); else if (kind === 'L') turnArrow(c, W * 0.5, cy, H * 0.26, -1, fg); else { loopIcon(c, W * 0.68, cy, H * 0.25, fg); txtL(c, '×' + n, W * 0.38, cy + 2, H * 0.4, fg, 700, 'center'); } };
    const defs = [['F', 0, '#2563eb'], ['R', 0, '#7c3aed'], ['L', 0, '#7c3aed'], ['P', 2, '#f59e0b'], ['P', 3, '#f59e0b'], ['P', 4, '#f59e0b']];
    m.pal = defs.map(([k, n, col], i) => { const b = blk('', k, n, 0.55 - i * 0.39, 1.98, col); b.icon = ic(k, n); b.redraw(); return b; });
    m.icons = ic;
    caption(G, 'קדימה · ימינה · שמאלה · חזור', -0.42, 1.82, -2.27, 1.6, 0.09, INK, null);
    m.bRun = placeBtn(G, makeButton(0.5, 0.2, 'הפעלה ▶', { color: '#16a34a', size: 0.42, onClick: () => m.run() }), 0.38, 1.6, -2.25);
    m.bDel = placeBtn(G, makeButton(0.46, 0.2, 'מחיקה ⌫', { color: '#64748b', size: 0.4, onClick: () => { if (m.running) return; m.prog.pop(); m.drawStrip(); } }), -0.18, 1.6, -2.25);
    m.bClr = placeBtn(G, makeButton(0.46, 0.2, 'ניקוי', { color: '#64748b', size: 0.4, onClick: () => { if (m.running) return; m.prog = []; m.drawStrip(); } }), -0.7, 1.6, -2.25);
    m.buildMap();
  },
  buildMap() {
    const m = this, L = MAPS3[m.level]; m.map = L.map; m.MAX = L.max; m.prog = [];
    while (m.grid.children.length) m.grid.remove(m.grid.children[0]);
    for (let r = 0; r < 5; r++) for (let c = 0; c < 5; c++) {
      const x = m.ox + c * m.TS, z = m.oz + r * m.TS, ch = m.map[r][c];
      add(m.grid, GEO.box, lam((r + c) % 2 ? 0xe4b48a : 0xd9a57a), x, m.top - 0.005, z).scale.set(m.TS - 0.012, 0.02, m.TS - 0.012);
      if (ch === '#') { const k = add(m.grid, GEO.oct, lam(0x8a5a44), x, m.top + 0.07, z, rnd(0, 3)); k.scale.set(0.2, 0.16, 0.2); }
      if (ch === 'T') {
        m.dest = [r, c]; const t = add(m.grid, GEO.hex, basic(0xf2b53a), x, m.top + 0.02, z); t.scale.set(0.2, 0.02, 0.2);
        if (m.level === 0) { const pole = add(m.grid, GEO.cyl8, lam(0xf2b53a), x, m.top + 0.15, z); pole.scale.set(0.03, 0.26, 0.03); m.bolt = add(m.grid, GEO.oct, basic(0xfff1a8), x, m.top + 0.32, z); m.bolt.scale.set(0.07, 0.1, 0.07); }
        else { m.bolt = null; m.dome = add(m.grid, new THREE.SphereGeometry(0.15, 20, 10, 0, TAU, 0, Math.PI / 2), new THREE.MeshLambertMaterial({ color: 0xe0f2fe, transparent: true, opacity: 0.55 }), x, m.top + 0.01, z); m.dome.scale.setScalar(0.25); m.domeBase = add(m.grid, GEO.cyl, lam(0x94a3b8), x, m.top + 0.012, z); m.domeBase.scale.set(0.3, 0.02, 0.3); }
      }
      if (ch === 'S') m.startCell = [r, c];
    }
    m.storm.visible = m.level === 1; m.placeRover(); m.drawStrip();
  },
  cellPos(r, c) { return [this.ox + c * this.TS, this.oz + r * this.TS]; },
  placeRover() { const m = this; m.cell = [...m.startCell]; m.dir = 0; const [x, z] = m.cellPos(m.cell[0], m.cell[1]); m.rover.position.set(x, m.top, z); m.rover.rotation.set(0, 0, 0); },
  addBlk(kind, n) {
    const m = this; if (m.running || m.done) return;
    if (m.prog.length >= m.MAX) { sfx.bad(); m.setStatus('אין מקום! ' + m.MAX + ' בלוקים לכל היותר. נסו בלוק "חזור" 🔁', '#c2410c'); return; }
    m.prog.push({ kind, n }); sfx.place(); m.drawStrip();
  },
  drawStrip(hi = -1) {
    const m = this;
    m.strip.draw((c, W, H) => {
      c.fillStyle = '#141a3d'; rr(c, 0, 0, W, H, 30); c.fill();
      txt(c, 'שלב ' + (m.level + 1) + '/2', W - 24, H / 2, 32, m.level ? '#fdba74' : '#7ff7ff', 700);
      const gap = 10, x0 = W - 165, bw = Math.min(124, (x0 - 16) / m.MAX - gap);
      for (let i = 0; i < m.MAX; i++) {
        const x = x0 - i * (bw + gap) - bw, b = m.prog[i];
        c.fillStyle = b ? (b.kind === 'F' ? '#2563eb' : b.kind === 'P' ? '#f59e0b' : '#7c3aed') : 'rgba(255,255,255,.1)'; rr(c, x, 18, bw, H - 36, 16); c.fill();
        if (i === hi) { c.strokeStyle = '#fff'; c.lineWidth = 7; rr(c, x, 18, bw, H - 36, 16); c.stroke(); }
        if (b) { c.save(); c.translate(x, 0); m.icons(b.kind, b.n)(c, bw, H, H / 2, '#ffffff'); c.restore(); }
        else txtL(c, String(i + 1), x + bw / 2, H / 2, 30, 'rgba(255,255,255,.35)', 700, 'center');
      }
    });
  },
  expand() { // a loop block repeats the block right after it
    const m = this, out = [];
    for (let i = 0; i < m.prog.length; i++) {
      const b = m.prog[i];
      if (b.kind === 'P') { const nx = m.prog[i + 1]; if (!nx || nx.kind === 'P') return { err: 'אחרי בלוק "חזור" צריך לבוא בלוק תנועה' }; for (let k = 0; k < b.n; k++) out.push([nx.kind, i + 1]); i++; }
      else out.push([b.kind, i]);
    }
    return { out };
  },
  run() {
    const m = this; if (m.running || m.done) return;
    if (!m.prog.length) { sfx.bad(); m.setStatus('התוכנית ריקה. הוסיפו בלוקים', '#c2410c'); return; }
    const ex = m.expand(); if (ex.err) { sfx.bad(); m.setStatus(ex.err, '#c2410c'); return; }
    m.running = true; m.placeRover(); m.setStatus(m.level ? 'מהר! הרובר בורח מהסופה...' : 'הרובר נוסע...'); log({ t: 'm3run', level: m.level, n: ex.out.length });
    const D = [[-1, 0], [0, 1], [1, 0], [0, -1]];
    let i = 0;
    const next = () => {
      if (i >= ex.out.length) {
        m.running = false; m.drawStrip();
        if (m.cell[0] === m.dest[0] && m.cell[1] === m.dest[1]) {
          sfx.good(); burst(m.G, new THREE.Vector3(m.rover.position.x, 1.1, m.rover.position.z), 0x22d3ee);
          if (m.level === 0) { m.setStatus('הרובר נטען! ⚡ אבל רגע... סופת חול באופק! שלב 2', '#15803d'); setTimeout(() => { m.level = 1; m.buildMap(); sfx.whoosh(); m.setStatus('שלב 2: הסופה מתקרבת! הביאו את הרובר למקלט. עד 8 בלוקים', '#c2410c'); }, TEST ? 60 : 1700); }
          else { m.dome && tween(0.8, (p) => m.dome.scale.setScalar(0.25 + p * 0.85)); tween(2.5, (p) => { m.storm.position.z = -4.6 - p * 2; m.puffs.forEach((s) => (s.material.opacity = 0.6 * (1 - p))); }, () => (m.storm.visible = false)); m.setStatus('המקלט נסגר — הרובר ניצל מהסופה! 🎉', '#15803d'); m.complete(); }
        } else { sfx.bad(); m.setStatus('התוכנית נגמרה והרובר לא הגיע. שנו ונסו שוב', '#c2410c'); setTimeout(() => !m.running && m.placeRover(), TEST ? 30 : 900); }
        return;
      }
      const [k, src] = ex.out[i++]; m.drawStrip(src);
      if (k === 'R' || k === 'L') { const r0 = m.rover.rotation.y, r1 = r0 + (k === 'R' ? -Math.PI / 2 : Math.PI / 2); m.dir = (m.dir + (k === 'R' ? 1 : 3)) % 4; sfx.turn(); tween(0.28, (p) => (m.rover.rotation.y = r0 + (r1 - r0) * p), next); return; }
      const nr = m.cell[0] + D[m.dir][0], nc = m.cell[1] + D[m.dir][1];
      const out = nr < 0 || nr > 4 || nc < 0 || nc > 4, rock = !out && m.map[nr][nc] === '#';
      if (out || rock) {
        sfx.crash(); m.crashes++; const p0 = m.rover.position.clone();
        tween(0.4, (p) => { m.rover.position.x = p0.x + Math.sin(p * 30) * 0.02; }, () => { m.running = false; m.drawStrip(); m.setStatus(out ? 'אופס! הרובר כמעט נפל מהלוח בצעד ' + i + '. תקנו את התוכנית' : 'בום! הרובר נתקע בסלע בצעד ' + i + '. תקנו את התוכנית', '#c2410c'); setTimeout(() => !m.running && m.placeRover(), TEST ? 30 : 900); });
        return;
      }
      const [x0, z0] = m.cellPos(m.cell[0], m.cell[1]), [x1, z1] = m.cellPos(nr, nc); m.cell = [nr, nc]; sfx.step();
      tween(0.3, (p) => { m.rover.position.x = x0 + (x1 - x0) * p; m.rover.position.z = z0 + (z1 - z0) * p; }, next);
    };
    next();
  },
  update(dt) {
    if (this.bolt) this.bolt.rotation.y += dt * 2;
    if (this.storm.visible) for (const s of this.puffs) { s.userData.p += dt * 0.7; s.position.x += Math.sin(s.userData.p) * dt * 0.25; s.material.rotation += dt * 0.2; }
  },
  solveVisual() { const m = this; if (m.level === 0) { m.level = 1; m.buildMap(); } const [x, z] = m.cellPos(m.dest[0], m.dest[1]); m.rover.position.set(x, m.top, z); m.storm.visible = false; },
});

// a sparkle burst — the wow-moment when something is solved
function burst(G, at, color = 0xf2b53a, n = 70) {
  const pos = new Float32Array(n * 3), vel = []; for (let i = 0; i < n; i++) { pos.set([at.x, at.y, at.z], i * 3); vel.push(new THREE.Vector3(rnd(-1, 1), rnd(0.2, 1.4), rnd(-1, 1)).normalize().multiplyScalar(rnd(1.2, 2.6))); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const mat = new THREE.PointsMaterial({ color, size: 0.06, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false });
  const pts = new THREE.Points(g, mat); pts.frustumCulled = false; G.add(pts);
  tween(1.3, (p) => { for (let i = 0; i < n; i++) { vel[i].y -= 0.05; pos[i * 3] += vel[i].x * 0.016; pos[i * 3 + 1] += vel[i].y * 0.016; pos[i * 3 + 2] += vel[i].z * 0.016; } g.attributes.position.needsUpdate = true; mat.opacity = 1 - p; }, () => { G.remove(pts); g.dispose(); mat.dispose(); });
}

// ================================================================ station 4 · תנאים — "רובוט עם חיישן"
const ARENAS = [
  ['.....', '.###.', '.###.', '.###G', 'S####'],
  ['.....', '.###.', '.###.', 'G###.', '####S'],
];
const ACT = { F: 'סע קדימה', R: 'פנה ימינה', L: 'פנה שמאלה', S: 'עצור' };
new Mission(4, {
  topic: 'תנאים', title: 'מבוך הלייזרים', icon: 'cond',
  text: 'רובוט החילוץ נכנס למבוך של קרני לייזר! יש לו חיישן שרואה לייזר לפניו, אבל הוא לא יודע את הדרך — הוא רק בודק תנאי בכל צעד. בחרו מה לעשות "אם יש מכשול" ומה לעשות "אחרת", ולחצו "הפעלה". 2 מבוכים — האם אותו חוק יעבוד בשניהם?',
  winText: 'חוק אחד של "אם... אחרת..." הוביל את הרובוט בשני מבוכים שונים. כך עובדים שואבי אבק רובוטיים ורכבים אוטונומיים: חיישן + תנאי.',
  lesson: 'תנאי = "אם קורה משהו, עשה כך; אחרת, עשה אחרת". החיישן נותן לרובוט את המידע.',
  build(G) {
    const m = this; m.round = 0; m.then = null; m.els = null; m.running = false;
    m.TS = 0.27; m.ox = -0.35 - 2 * m.TS; m.oz = -1.95 - 2 * m.TS; m.top = 0.84;
    bench(G, -0.35, -1.95, 1.62, 1.62, 0.8, 0xd9d4f0);
    m.arena = new THREE.Group(); G.add(m.arena);
    m.bot = makeBot(0xf3edff, 0xa78bfa, 0.55); G.add(m.bot);
    const beam = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.24, 12, 1, true).rotateX(Math.PI / 2).translate(0, 0, -0.12), new THREE.MeshBasicMaterial({ color: 0x34d399, transparent: true, opacity: 0.55, depthWrite: false, fog: false }));
    beam.position.set(0, 0.11, -0.08); m.bot.add(beam); m.beam = beam;
    m.rule = makePanel(1.9, 0.34, 560); m.rule.mesh.position.set(-0.35, 2.3, -2.3); faceO(m.rule.mesh); G.add(m.rule.mesh);
    caption(G, 'אם יש מכשול:', 0.62, 2.0, -2.24, 0.48, 0.1, '#ffffff', 'rgba(167,139,250,.95)');
    caption(G, 'אחרת:', 0.62, 1.72, -2.24, 0.48, 0.1, '#ffffff', 'rgba(43,51,97,.95)');
    m.tBtns = ['R', 'L', 'F', 'S'].map((a, i) => { const b = placeBtn(G, makeButton(0.34, 0.18, ACT[a], { color: '#ede9fe', fg: INK, size: 0.33, px: 520, onClick: () => { if (m.running || m.done) return; m.then = a; m.sync(); } }), 0.17 - i * 0.37, 2.0, -2.24); b.a = a; return b; });
    m.eBtns = ['F', 'R', 'S'].map((a, i) => { const b = placeBtn(G, makeButton(0.34, 0.18, ACT[a], { color: '#e2e8f0', fg: INK, size: 0.33, px: 520, onClick: () => { if (m.running || m.done) return; m.els = a; m.sync(); } }), 0.17 - i * 0.37, 1.72, -2.24); b.a = a; return b; });
    m.bRun = placeBtn(G, makeButton(0.38, 0.18, 'הפעלה ▶', { color: '#16a34a', size: 0.4, onClick: () => m.run() }), -0.95, 1.72, -2.24);
    m.buildArena(); m.sync();
  },
  buildArena() {
    const m = this; while (m.arena.children.length) m.arena.remove(m.arena.children[0]);
    const A = ARENAS[m.round];
    for (let r = 0; r < 5; r++) for (let c = 0; c < 5; c++) {
      const x = m.ox + c * m.TS, z = m.oz + r * m.TS, ch = A[r][c];
      add(m.arena, GEO.box, lam((r + c) % 2 ? 0xc8d0ea : 0xb9c2e2), x, m.top - 0.005, z).scale.set(m.TS - 0.012, 0.02, m.TS - 0.012);
      if (ch === '#') { // a laser fence: two posts and glowing red beams
        add(m.arena, GEO.box, lam(0x312e81), x, m.top + 0.006, z).scale.set(m.TS - 0.03, 0.012, m.TS - 0.03);
        for (const y of [0.05, 0.1, 0.15]) { add(m.arena, GEO.box, basic(0xff3355, { transparent: true, opacity: 0.9 }), x, m.top + y, z).scale.set(m.TS - 0.04, 0.012, 0.012); add(m.arena, GEO.box, basic(0xff3355, { transparent: true, opacity: 0.9 }), x, m.top + y, z).scale.set(0.012, 0.012, m.TS - 0.04); }
        add(m.arena, GEO.cyl8, lam(0x94a3b8), x, m.top + 0.09, z).scale.set(0.03, 0.18, 0.03);
      }
      if (ch === 'G') { m.goal = [r, c]; const g = add(m.arena, GEO.hex, basic(0x34d399), x, m.top + 0.02, z); g.scale.set(0.2, 0.02, 0.2); m.goalMesh = g; }
      if (ch === 'S') m.s0 = [r, c];
    }
    m.place();
  },
  place() { const m = this; m.cell = [...m.s0]; m.dir = 0; m.bot.position.set(m.ox + m.cell[1] * m.TS, m.top, m.oz + m.cell[0] * m.TS); m.bot.rotation.set(0, 0, 0); m.sense(); },
  blockedAhead() { const D = [[-1, 0], [0, 1], [1, 0], [0, -1]], A = ARENAS[this.round]; const r = this.cell[0] + D[this.dir][0], c = this.cell[1] + D[this.dir][1]; return r < 0 || r > 4 || c < 0 || c > 4 || A[r][c] === '#'; },
  sense() { const b = this.blockedAhead(); this.beam.material.color.set(b ? 0xff4b4b : 0x34d399); return b; },
  sync() {
    const m = this;
    m.tBtns.forEach((b) => b.set('selected', b.a === m.then)); m.eBtns.forEach((b) => b.set('selected', b.a === m.els));
    m.bRun.set('disabled', !m.then || !m.els);
    m.rule.draw((c, W, H) => {
      c.fillStyle = '#141a3d'; rr(c, 0, 0, W, H, 30); c.fill();
      txt(c, 'מבוך ' + (m.round + 1) + ' מתוך 2', W - 26, 42, 28, '#c4b5fd', 700);
      const T = m.then ? ACT[m.then] : '___', E = m.els ? ACT[m.els] : '___';
      txt(c, 'אם יש מכשול לפני ← ' + T + '   ·   אחרת ← ' + E, W / 2, H * 0.64, 42, '#ffffff', 700, 'center');
    });
  },
  run() {
    const m = this; if (m.running || m.done || !m.then || !m.els) return;
    m.running = true; m.place(); m.setStatus('הרובוט בודק את החיישן בכל צעד...'); log({ t: 'm4run', round: m.round, then: m.then, els: m.els });
    const D = [[-1, 0], [0, 1], [1, 0], [0, -1]]; let steps = 0, spins = 0;
    const fail = (s) => { m.running = false; sfx.bad(); m.setStatus(s, '#c2410c'); setTimeout(() => !m.running && m.place(), TEST ? 30 : 1100); };
    const tick = () => {
      if (m.cell[0] === m.goal[0] && m.cell[1] === m.goal[1]) {
        m.running = false; sfx.good();
        if (m.round === 0) { m.setStatus('הצלחתם במבוך 1! עכשיו מבוך חדש — האם אותו חוק יעבוד?', '#15803d'); setTimeout(() => { m.round = 1; m.then = null; m.els = null; m.buildArena(); m.sync(); m.setStatus('מבוך 2: בחרו חוק חדש ולחצו "הפעלה"'); }, TEST ? 60 : 1600); }
        else { m.setStatus('הרובוט חצה את שני מבוכי הלייזר!', '#15803d'); burst(m.G, new THREE.Vector3(m.bot.position.x, 1.1, m.bot.position.z), 0xa78bfa); m.complete(); }
        return;
      }
      if (++steps > 34) return fail('הרובוט מסתובב בלי להגיע. אולי לפנות לצד השני?');
      const blocked = m.sense(); const a = blocked ? m.then : m.els; sfx.beep();
      if (a === 'S') return fail(blocked ? 'הרובוט עצר מול הלייזר ולא הגיע לעמדה הירוקה' : 'הרובוט עצר בדרך פנויה. מה צריך לעשות כשאין מכשול?');
      if (a === 'F') {
        if (blocked) { sfx.crash(); const p0 = m.bot.position.clone(); tween(0.4, (p) => (m.bot.position.x = p0.x + Math.sin(p * 30) * 0.02), () => fail('זזזט! הרובוט נכנס ללייזר. כשיש מכשול צריך לפנות')); return; }
        spins = 0; const x0 = m.bot.position.x, z0 = m.bot.position.z; m.cell = [m.cell[0] + D[m.dir][0], m.cell[1] + D[m.dir][1]]; const x1 = m.ox + m.cell[1] * m.TS, z1 = m.oz + m.cell[0] * m.TS;
        tween(0.28, (p) => { m.bot.position.x = x0 + (x1 - x0) * p; m.bot.position.z = z0 + (z1 - z0) * p; }, tick); return;
      }
      if (!blocked && ++spins > 3) return fail('הדרך פנויה, אבל הרובוט רק מסתובב במקום. מה עושים כשאין מכשול?');
      const r0 = m.bot.rotation.y, r1 = r0 + (a === 'R' ? -Math.PI / 2 : Math.PI / 2); m.dir = (m.dir + (a === 'R' ? 1 : 3)) % 4; sfx.turn();
      tween(0.24, (p) => (m.bot.rotation.y = r0 + (r1 - r0) * p), tick);
    };
    tick();
  },
  solveVisual() { const m = this; m.round = 1; m.then = 'L'; m.els = 'F'; m.buildArena(); m.sync(); m.bot.position.set(m.ox + m.goal[1] * m.TS, m.top, m.oz + m.goal[0] * m.TS); },
});

// ================================================================ station 5 · דיבאג — "רובוט הציור"
const DBG = [
  { name: 'סיבוב משלוחים סביב הקניון', start: [2, 1], prog: { n: 3, body: ['F', 'F', 'R'] }, fix: { n: 4, body: ['F', 'F', 'R'] }, hint: 'רמז: לריבוע סביב הקניון יש 4 צלעות. כמה פעמים הלולאה חוזרת?' },
  { name: 'טיפוס בין מגדלי ההייטק', start: [1, 1], prog: { n: 3, body: ['F', 'R', 'F', 'R'] }, fix: { n: 3, body: ['F', 'R', 'F', 'L'] }, hint: 'רמז: אחרי כל מדרגה הרחפן צריך לחזור ולפנות למעלה' },
];
function traceProg(start, p) { // returns segments + error (grid 0..6, y up, start facing up)
  let x = start[0], y = start[1], d = 0; const D = [[0, 1], [1, 0], [0, -1], [-1, 0]]; const segs = []; let out = false;
  for (let k = 0; k < p.n; k++) for (const b of p.body) {
    if (b === 'R') d = (d + 1) % 4; else if (b === 'L') d = (d + 3) % 4; else { const nx = x + D[d][0], ny = y + D[d][1]; if (nx < 0 || nx > 6 || ny < 0 || ny > 6) { out = true; continue; } segs.push([x, y, nx, ny]); x = nx; y = ny; }
  }
  return { segs, out, end: [x, y, d] };
}
const segKey = (s) => { const a = s[0] * 10 + s[1], b = s[2] * 10 + s[3]; return a < b ? a + '-' + b : b + '-' + a; };
new Mission(5, {
  topic: 'דיבאג', title: 'הרחפן של באר שבע', icon: 'debug',
  text: 'רחפן המשלוחים טס מעל באר שבע לפי תוכנית — אבל מישהו הכניס בה באג! המסלול הירוק המקווקו הוא המשלוח הנכון. לחצו "הרצה" וראו לאן הרחפן טס. לחיצה על בלוק משנה אותו. מצאו את הבאג ותקנו. 2 משלוחים.',
  winText: 'שני המשלוחים הגיעו! מצאתם 2 באגים: מספר חזרות שגוי בלולאה ופנייה לכיוון הלא נכון. מתכנתים אמיתיים מריצים, משווים למטרה ומתקנים בלוק אחד בכל פעם.',
  lesson: 'דיבאג = למצוא את הטעות בתוכנית ולתקן אותה. מריצים, משווים למטרה ומתקנים.',
  build(G) {
    const m = this; m.round = 0; m.running = false;
    m.pad = makePanel(1.16, 1.16, 500); m.pad.mesh.position.set(-0.62, 1.72, -2.2); faceO(m.pad.mesh); G.add(m.pad.mesh);
    add(m.pad.mesh, GEO.box, lam(0x2b3361), 0, 0, -0.035).scale.set(1.24, 1.24, 0.05);
    for (const x of [-1.2, -0.04]) add(G, GEO.box, lam(0x8fa0c8), x, 0.55, -2.26).scale.set(0.06, 1.1, 0.06);
    m.blocks = [];
    m.head = placeBtn(G, makeButton(0.62, 0.17, '', { color: '#f59e0b', size: 0.42, onClick: () => m.cycle(-1) }), 0.42, 2.2, -2.15);
    for (let i = 0; i < 4; i++) m.blocks.push(placeBtn(G, makeButton(0.5, 0.15, '', { color: '#2563eb', size: 0.42, onClick: () => m.cycle(i) }), 0.36, 2.02 - i * 0.17, -2.15));
    m.endB = caption(G, 'סוף הלולאה', 0.42, 1.33, -2.15, 0.62, 0.1, '#ffffff', 'rgba(245,158,11,.95)');
    m.bRun = placeBtn(G, makeButton(0.4, 0.18, 'הרצה ▶', { color: '#16a34a', size: 0.4, onClick: () => m.run() }), 0.6, 1.1, -2.1);
    m.bReset = placeBtn(G, makeButton(0.4, 0.18, 'מההתחלה ↺', { color: '#64748b', size: 0.34, onClick: () => { if (m.running || m.done) return; m.load(); m.setStatus('התוכנית חזרה למצב המקורי'); } }), 0.16, 1.1, -2.1);
    const dr = new THREE.Group(); dr.position.set(-1.45, 1.3, -1.7); G.add(dr); m.drone = dr;
    add(dr, GEO.box, lam(0xffeaf6), 0, 0, 0).scale.set(0.3, 0.08, 0.3);
    for (const [x, z] of [[0.22, 0.22], [-0.22, 0.22], [0.22, -0.22], [-0.22, -0.22]]) { { const arm = add(dr, GEO.box, lam(0x8fa0c8), x / 2, 0, z / 2); arm.scale.set(Math.abs(x) * 1.6, 0.02, 0.03); arm.rotation.y = -Math.atan2(z, x); } add(dr, GEO.cyl, basic(0xf472b6, { transparent: true, opacity: 0.7 }), x, 0.05, z).scale.set(0.2, 0.01, 0.2); }
    add(dr, GEO.box, lam(0xf2b53a), 0, -0.12, 0).scale.set(0.14, 0.14, 0.14);
    m.load();
  },
  load() { const m = this, R = DBG[m.round]; m.prog = { n: R.prog.n, body: [...R.prog.body] }; m.trail = null; m.anim = null; m.drawProg(); m.drawPad(); },
  drawProg() {
    const m = this;
    m.head.icon = (c, W, H, cy, fg) => { loopIcon(c, W - 40, cy, H * 0.26, fg); txt(c, 'חזור ' + m.prog.n + ' פעמים', W - 76, cy + 2, H * 0.4, fg, 700); }; m.head.redraw();
    m.blocks.forEach((b, i) => { const k = m.prog.body[i]; b.mesh.visible = k !== undefined; if (k === undefined) return; b.color = k === 'F' ? '#2563eb' : '#7c3aed'; b.icon = (c, W, H, cy, fg) => { if (k === 'F') { arrowPath(c, W - 40, cy, H * 0.28, 0, fg); txt(c, 'קדימה', W - 80, cy + 2, H * 0.4, fg, 700); } else { turnArrow(c, W - 40, cy, H * 0.24, k === 'R' ? 1 : -1, fg); txt(c, k === 'R' ? 'פנה ימינה' : 'פנה שמאלה', W - 80, cy + 2, H * 0.38, fg, 700); } }; b.redraw(); });
    m.endB.mesh.position.y = 2.02 - m.prog.body.length * 0.17 + 0.02;
  },
  cycle(i) {
    const m = this; if (m.running || m.done) return; sfx.click();
    if (i < 0) m.prog.n = m.prog.n >= 5 ? 2 : m.prog.n + 1;
    else m.prog.body[i] = { F: 'R', R: 'L', L: 'F' }[m.prog.body[i]];
    m.trail = null; m.drawProg(); m.drawPad(); log({ t: 'm5edit', i, prog: JSON.stringify(m.prog) });
  },
  drawPad(prog = -1) {
    const m = this, R = DBG[m.round], fix = traceProg(R.start, R.fix);
    m.pad.draw((c, W, H) => {
      c.fillStyle = '#fbf7ef'; rr(c, 0, 0, W, H, 22); c.fill();
      const P = 70, S = (W - 2 * P) / 6, X = (x) => P + x * S, Y = (y) => H - P - y * S + 14;
      c.fillStyle = '#e8edf7'; rr(c, X(0) - 10, Y(6) - 10, X(6) - X(0) + 20, Y(0) - Y(6) + 20, 14); c.fill();
      for (let x = 0; x < 6; x++) for (let y = 0; y < 6; y++) { const h = (x * 7 + y * 3) % 5; c.fillStyle = h === 0 ? '#bbf7d0' : ['#c7d2fe', '#ddd6fe', '#bfdbfe', '#fbcfe8'][h % 4]; rr(c, X(x) + 9, Y(y + 1) + 9, S - 18, S - 18, 8); c.fill(); if (h > 1) { c.fillStyle = 'rgba(30,41,90,.18)'; for (let w = 0; w < 3; w++) c.fillRect(X(x) + 20 + w * (S - 40) / 3, Y(y + 1) + 22, (S - 40) / 5, S - 44); } }
      c.fillStyle = '#94a3b8'; for (let x = 0; x <= 6; x++) for (let y = 0; y <= 6; y++) { c.beginPath(); c.arc(X(x), Y(y), 4, 0, TAU); c.fill(); }
      txt(c, 'משלוח ' + (m.round + 1) + '/2 · ' + R.name, W - 26, 34, 27, '#be185d', 700);
      c.setLineDash([16, 14]); c.strokeStyle = '#22a565'; c.lineWidth = 12; c.lineCap = 'round';
      for (const s of fix.segs) { c.beginPath(); c.moveTo(X(s[0]), Y(s[1])); c.lineTo(X(s[2]), Y(s[3])); c.stroke(); }
      c.setLineDash([]);
      if (m.trail) { const n = prog < 0 ? m.trail.segs.length : prog; c.strokeStyle = m.trailOk ? '#16a34a' : '#ec4899'; c.lineWidth = 9; for (let i = 0; i < Math.min(n, m.trail.segs.length); i++) { const s = m.trail.segs[i]; c.beginPath(); c.moveTo(X(s[0]), Y(s[1])); c.lineTo(X(s[2]), Y(s[3])); c.stroke(); } }
      // the robot marker
      let px = R.start[0], py = R.start[1];
      if (m.trail) { const n = prog < 0 ? m.trail.segs.length : Math.min(prog, m.trail.segs.length); if (n > 0) { px = m.trail.segs[n - 1][2]; py = m.trail.segs[n - 1][3]; } }
      c.save(); c.translate(X(px), Y(py)); c.strokeStyle = '#1b1f3b'; c.lineWidth = 5; c.beginPath(); c.moveTo(-18, -18); c.lineTo(18, 18); c.moveTo(18, -18); c.lineTo(-18, 18); c.stroke();
      for (const [dx, dy] of [[-18, -18], [18, -18], [-18, 18], [18, 18]]) { c.fillStyle = 'rgba(244,114,182,.8)'; c.beginPath(); c.arc(dx, dy, 11, 0, TAU); c.fill(); }
      c.fillStyle = '#f472b6'; rr(c, -11, -11, 22, 22, 6); c.fill(); c.fillStyle = '#f2b53a'; rr(c, -6, -6, 12, 12, 3); c.fill(); c.restore();
      c.fillStyle = '#22a565'; rr(c, 30, H - 46, 26, 10, 4); c.fill(); txt(c, 'מסלול המשלוח', 170, H - 40, 24, '#15803d', 700);
    });
  },
  run() {
    const m = this; if (m.running || m.done) return;
    const R = DBG[m.round], fix = traceProg(R.start, R.fix), got = traceProg(R.start, m.prog);
    const A = new Set(fix.segs.map(segKey)), B = new Set(got.segs.map(segKey));
    const ok = !got.out && A.size === B.size && [...A].every((k) => B.has(k));
    m.trail = got; m.trailOk = ok; m.running = true; log({ t: 'm5run', round: m.round, ok });
    let i = 0; const N = got.segs.length;
    const stepDraw = () => { m.drawPad(i); sfx.step(); if (i++ < N) tween(0.18, () => {}, stepDraw); else finish(); };
    const finish = () => {
      m.running = false; m.drawPad();
      if (ok) {
        sfx.good();
        if (m.round === 0) { m.setStatus('המשלוח הראשון הגיע! עכשיו משלוח 2', '#15803d'); setTimeout(() => { m.round = 1; m.load(); m.setStatus('משלוח 2: גם כאן מסתתר באג. הריצו ובדקו'); }, TEST ? 60 : 1500); }
        else { m.setStatus('שני המשלוחים הגיעו — שני הבאגים תוקנו! 📦', '#15803d'); m.complete(); }
      } else { sfx.bad(); m.setStatus((got.out ? 'הרחפן ניסה לטוס מחוץ למפה! ' : 'הרחפן טס במסלול לא נכון. ') + R.hint, '#c2410c'); }
    };
    stepDraw();
  },
  update(dt) { if (this.drone) { this.drone.position.y = 1.3 + Math.sin(state.time * 2) * 0.05; this.drone.rotation.y += dt * 0.4; } },
  solveVisual() { const m = this; m.round = 1; m.prog = { n: 3, body: ['F', 'R', 'F', 'L'] }; m.trail = traceProg(DBG[1].start, m.prog); m.trailOk = true; m.drawProg(); m.drawPad(); },
});

// ================================================================ station 6 · רובוטיקה — "מעבדת הרכבה"
function partModel(id) {
  const g = new THREE.Group();
  if (id === 'ctrl') { add(g, GEO.box, lam(0x15803d), 0, 0.012, 0).scale.set(0.16, 0.02, 0.12); add(g, GEO.box, lam(0x1f2937), 0, 0.03, 0).scale.set(0.05, 0.02, 0.05); for (let i = 0; i < 5; i++) add(g, GEO.box, lam(0xf2b53a), -0.06 + i * 0.03, 0.03, 0.05).scale.set(0.012, 0.015, 0.012); add(g, GEO.sphLo, basic(0x22d3ee), 0.06, 0.03, -0.04).scale.setScalar(0.018); }
  else if (id === 'bat') { for (const x of [-0.035, 0.035]) { const c = add(g, GEO.cyl, lam(0x2563eb), x, 0.03, 0); c.rotation.x = Math.PI / 2; c.scale.set(0.06, 0.14, 0.06); } add(g, GEO.box, lam(0x1f2937), 0, 0.03, -0.075).scale.set(0.13, 0.05, 0.01); }
  else if (id === 'motor') { for (const x of [-0.09, 0.09]) { const c = add(g, GEO.cyl, lam(0x9ca3af), x, 0.035, 0); c.rotation.z = Math.PI / 2; c.scale.set(0.07, 0.09, 0.07); const s = add(g, GEO.cyl8, lam(0xf2b53a), x * 1.65, 0.035, 0); s.rotation.z = Math.PI / 2; s.scale.set(0.015, 0.05, 0.015); } }
  else if (id === 'wheel') { for (const x of [-0.17, 0.17]) { const w = add(g, GEO.cyl, lam(0x262a40), x, 0.07, 0); w.rotation.z = Math.PI / 2; w.scale.set(0.14, 0.05, 0.14); const h = add(g, GEO.cyl, lam(0xf2b53a), x * 1.02, 0.07, 0); h.rotation.z = Math.PI / 2; h.scale.set(0.05, 0.052, 0.05); } }
  else if (id === 'sensor') { add(g, GEO.box, lam(0x1d4ed8), 0, 0.03, 0).scale.set(0.15, 0.05, 0.015); for (const x of [-0.035, 0.035]) { const e = add(g, GEO.cyl, lam(0xe5e7eb), x, 0.03, -0.015); e.rotation.x = Math.PI / 2; e.scale.set(0.04, 0.025, 0.04); } }
  else if (id === 'fan') { const r = add(g, GEO.cyl, lam(0xf9a8d4), 0, 0.012, 0); r.scale.set(0.15, 0.015, 0.15); for (let i = 0; i < 4; i++) { const b = add(g, GEO.box, lam(0xec4899), Math.cos(i * TAU / 4) * 0.04, 0.03, Math.sin(i * TAU / 4) * 0.04); b.scale.set(0.07, 0.01, 0.03); b.rotation.y = -i * TAU / 4; } }
  else if (id === 'spool') { const s = add(g, GEO.cyl, lam(0xf97316), 0, 0.05, 0); s.rotation.z = Math.PI / 2; s.scale.set(0.12, 0.08, 0.12); const s2 = add(g, GEO.cyl, lam(0x1f2937), 0, 0.05, 0); s2.rotation.z = Math.PI / 2; s2.scale.set(0.05, 0.1, 0.05); }
  return g;
}
const PARTS = {
  ctrl: { name: 'בקר', does: 'הבקר הוא המוח: הוא מריץ את התוכנית ונותן פקודות לכל החלקים.' },
  bat: { name: 'סוללה', does: 'הסוללה נותנת אנרגיה לבקר ולמנועים.' },
  motor: { name: 'מנועים', does: 'המנועים מסובבים את הגלגלים כשהבקר נותן פקודה.' },
  wheel: { name: 'גלגלים', does: 'הגלגלים נוגעים ברצפה ומזיזים את הרובוט.' },
  sensor: { name: 'חיישן מרחק', does: 'החיישן "רואה" מכשולים ומספר לבקר כמה הם רחוקים.' },
  fan: { name: 'מאוורר', does: 'מאוורר מקרר מחשב, אבל הרובוט הנוסע שלנו לא צריך אותו.' },
  spool: { name: 'גליל פילמנט', does: 'פילמנט הוא חומר למדפסת תלת-ממד, לא חלק של הרובוט.' },
};
new Mission(6, {
  topic: 'רובוטיקה', title: 'מעבדת ההרכבה', icon: 'robot',
  text: 'בונים רובוט נוסע שעוצר לפני קיר! על המדף יש חלקים, וחלק מהם לא שייכים. ענו על כל שאלה בלחיצה על החלק המתאים — הוא יתחבר לשלדה. אחרי 5 חלקים, מפעילים את הרובוט.',
  winText: 'הרכבתם רובוט אמיתי: בקר (מוח), סוללה (אנרגיה), מנועים וגלגלים (תנועה) וחיישן (חוש). הבקר קרא את החיישן ועצר לפני הקיר — בדיוק כמו בערכות הרובוטיקה בכיתה.',
  lesson: 'כל רובוט = חיישנים (קלט) + בקר (עיבוד) + מנועים (פלט) + אנרגיה.',
  build(G) {
    const m = this; m.stepI = 0; m.busy = false; m.built = false;
    m.ASK = [
      ['ctrl', 'איזה חלק הוא המוח של הרובוט ומריץ את התוכנית?'],
      ['bat', 'איזה חלק נותן לרובוט אנרגיה?'],
      ['motor', 'איזה חלק מסובב את הגלגלים?'],
      ['wheel', 'איזה חלק נוגע ברצפה ומזיז את הרובוט?'],
      ['sensor', 'איזה חלק "רואה" את הקיר שלפני הרובוט?'],
    ];
    bench(G, -0.3, -1.75, 2.1, 0.8, 0.8, 0xdff5ec);
    m.wall = add(G, GEO.box, lam(0x5b4a9e), -1.25, 0.95, -1.75); m.wall.scale.set(0.06, 0.3, 0.7);
    m.chassis = new THREE.Group(); m.chassis.position.set(0.4, 0.8, -1.75); m.chassis.rotation.y = Math.PI / 2; m.chassis.scale.setScalar(1.7); G.add(m.chassis);
    add(m.chassis, GEO.box, lam(0xcbd5e1), 0, 0.07, 0).scale.set(0.3, 0.03, 0.42);
    m.ghost = {}; const GP = { ctrl: [0, 0.085, 0.02], bat: [0, 0.085, 0.15], motor: [0, 0.02, 0.1], wheel: [0, 0.0, 0.1], sensor: [0, 0.1, -0.2] };
    m.GP = GP;
    for (const id of Object.keys(GP)) { const g = new THREE.Mesh(GEO.box, new THREE.MeshBasicMaterial({ color: 0x34d399, transparent: true, opacity: 0.0, depthWrite: false })); g.position.set(...GP[id]); g.scale.set(0.12, 0.04, 0.1); m.chassis.add(g); m.ghost[id] = g; }
    add(m.chassis, GEO.sphLo, lam(0x9ca3af), 0, 0.03, -0.17).scale.setScalar(0.06); // caster
    // shelf with parts
    add(G, GEO.box, lam(0x3b4580), -0.3, 1.1, -2.45).scale.set(2.4, 0.04, 0.42);
    for (const x of [-1.47, 0.87]) add(G, GEO.box, lam(0x8fa0c8), x, 0.55, -2.45).scale.set(0.05, 1.1, 0.05);
    const ids = shuffle(['ctrl', 'bat', 'motor', 'wheel', 'sensor', 'fan', 'spool']);
    m.items = {};
    ids.forEach((id, i) => {
      const g = partModel(id); const x = 0.66 - i * 0.33; g.position.set(x, 1.16, -2.45); g.scale.setScalar(2.0); g.rotation.x = 0.55; G.add(g);
      const hit = new THREE.Mesh(GEO.box, new THREE.MeshBasicMaterial({ visible: false })); hit.scale.set(0.3, 0.32, 0.3); hit.position.set(x, 1.26, -2.45); G.add(hit);
      hit.userData.onHover = (on) => g.scale.setScalar(on ? 2.3 : 2.0);
      clickable(hit, () => m.pick(id));
      const lb = makePanel(0.31, 0.1, 520); lb.mesh.position.set(x, 1.02, -2.22); faceO(lb.mesh); G.add(lb.mesh);
      lb.draw((c, W, H) => { c.fillStyle = 'rgba(251,247,239,.95)'; rr(c, 2, 2, W - 4, H - 4, 14); c.fill(); txt(c, PARTS[id].name, W / 2, H / 2 + 2, H * 0.5, INK, 700, 'center'); });
      m.items[id] = { g, hit, lb, x };
    });
    m.ask = makePanel(2.0, 0.26, 560); m.ask.mesh.position.set(-0.3, 1.78, -2.55); faceO(m.ask.mesh); G.add(m.ask.mesh);
    m.bGo = placeBtn(G, makeButton(0.7, 0.2, 'הפעלת הרובוט ▶', { color: '#16a34a', size: 0.36, onClick: () => m.drive() }), -0.3, 1.5, -2.5); m.bGo.mesh.visible = false;
    m.drawAsk();
  },
  drawAsk() {
    const m = this;
    m.ask.draw((c, W, H) => {
      c.fillStyle = '#123b2e'; rr(c, 0, 0, W, H, 28); c.fill();
      if (m.stepI < 5) { txt(c, 'שאלה ' + (m.stepI + 1) + '/5:', W - 24, H / 2, 34, '#6ee7b7', 700); txt(c, m.ASK[m.stepI][1], W - 190, H / 2, 38, '#ffffff', 700); }
      else txt(c, m.done ? 'הרובוט עובד! 🤖' : 'הרובוט מוכן! לחצו "הפעלת הרובוט"', W / 2, H / 2, 40, '#ffffff', 700, 'center');
    });
  },
  pick(id) {
    const m = this; if (m.busy || m.done || m.stepI >= 5) return;
    const want = m.ASK[m.stepI][0]; log({ t: 'm6pick', id, want });
    if (id !== want) { sfx.bad(); m.setStatus('לא זה. ' + PARTS[id].does, '#c2410c'); const g = m.items[id].g; const y0 = g.position.y; tween(0.4, (p) => (g.position.y = y0 + Math.sin(p * Math.PI * 3) * 0.03)); return; }
    sfx.good(); m.busy = true; m.setStatus('נכון! ' + PARTS[id].does, '#15803d');
    m.attach(id, () => { m.busy = false; m.stepI++; m.drawAsk(); if (m.stepI >= 5) { m.bGo.mesh.visible = true; m.setStatus('כל 5 החלקים מחוברים. הפעילו את הרובוט!', '#15803d'); } });
  },
  attach(id, done) {
    const m = this, it = m.items[id]; it.hit.visible = false; it.lb.mesh.visible = false;
    const to = m.chassis.localToWorld(new THREE.Vector3(...m.GP[id])); m.G.worldToLocal(to);
    const from = it.g.position.clone(); const s0 = it.g.scale.x;
    tween(TEST ? 0.1 : 0.8, (p) => { it.g.position.lerpVectors(from, to, p); it.g.position.y += Math.sin(p * Math.PI) * 0.25; it.g.scale.setScalar(s0 + (1 - s0) * p); it.g.rotation.y = p * Math.PI / 2; }, () => { m.chassis.attach(it.g); it.g.position.set(...m.GP[id]); it.g.rotation.set(0, 0, 0); it.g.scale.setScalar(1); sfx.place(); done && done(); });
  },
  drive() {
    const m = this; if (m.done || m.busy || m.stepI < 5) return; m.busy = true; m.bGo.mesh.visible = false; sfx.motor();
    const x0 = m.chassis.position.x, stopX = -0.72; m.setStatus('הבקר מפעיל את המנועים... החיישן מודד מרחק');
    seq([
      [1.6, (p) => { m.chassis.position.x = x0 + (stopX - x0) * p; }],
      [0.5, (p) => { if (p < 0.2) sfx.beep(); m.chassis.position.y = 0.8 + Math.sin(p * Math.PI) * 0.015; }],
      [0.6, (p) => { m.chassis.rotation.y = Math.PI / 2 + p * Math.PI; }],
      [1.2, (p) => { m.chassis.position.x = stopX + (x0 - stopX) * p; }],
    ], () => { m.setStatus('החיישן ראה את הקיר, והבקר עצר והסתובב!', '#15803d'); m.complete(); });
  },
  solveVisual() { const m = this; for (let i = m.stepI; i < 5; i++) { const id = m.ASK[i][0], it = m.items[id]; it.hit.visible = false; it.lb.mesh.visible = false; m.chassis.attach(it.g); it.g.position.set(...m.GP[id]); it.g.rotation.set(0, 0, 0); it.g.scale.setScalar(1); } m.stepI = 5; m.bGo.mesh.visible = false; m.drawAsk(); },
  onDone() { this.drawAsk(); },
});

// ================================================================ station 7 · בינה מלאכותית — "ה-AI של החממה"
const tomatoColor = (h) => _c.setHSL(0.30 - 0.30 * h, 0.75, 0.45 + 0.05 * Math.sin(h * 3)).getHex();
new Mission(7, {
  topic: 'בינה מלאכותית', title: 'ה-AI של החממה', icon: 'ai',
  text: 'רובוט הקטיף בחממה בנגב צריך ללמוד מתי עגבנייה בשלה. אמנו אותו: לכל עגבנייה לחצו על הארגז הנכון — "בשלה" (אדומה) או "לא בשלה" (ירוקה). אחרי 8 דוגמאות, בדקו אותו על עגבניות חדשות.',
  winText: 'אימנתם מסווג! ה-AI לא קיבל חוקים — הוא למד מהדוגמאות שלכם איפה עובר הגבול בין ירוק לאדום. דוגמאות טובות = AI טוב. דוגמאות שגויות = AI שטועה.',
  lesson: 'AI לומד מדוגמאות (נתונים). איכות הדוגמאות קובעת כמה הוא יצליח.',
  build(G) {
    const m = this; m.TRAIN = [0.0, 0.1, 0.22, 0.32, 0.68, 0.78, 0.9, 1.0]; m.TEST = [0.05, 0.27, 0.4, 0.6, 0.73, 0.95];
    bench(G, -0.3, -1.85, 2.0, 0.8, 0.8, 0xe0ecff);
    // conveyor + current tomato
    add(G, GEO.box, lam(0x262a40), -0.3, 0.86, -1.85).scale.set(0.5, 0.06, 0.5);
    m.tom = add(G, GEO.sph, new THREE.MeshLambertMaterial({ color: 0xff0000 }), -0.3, 1.02, -1.85); m.tom.scale.set(0.2, 0.17, 0.2);
    m.stem = add(G, GEO.cone, lam(0x166534), -0.3, 1.12, -1.85); m.stem.scale.set(0.05, 0.05, 0.05);
    // crates
    const crate = (x, color, label, ripe) => {
      const g = new THREE.Group(); g.position.set(x, 0.8, -1.85); G.add(g);
      add(g, GEO.box, lam(color), 0, 0.1, 0).scale.set(0.46, 0.2, 0.4); add(g, GEO.box, lam(0x3b2a1a), 0, 0.19, 0).scale.set(0.42, 0.02, 0.36);
      const hit = new THREE.Mesh(GEO.box, new THREE.MeshBasicMaterial({ visible: false })); hit.scale.set(0.5, 0.5, 0.45); hit.position.y = 0.2; g.add(hit);
      hit.userData.onHover = (on) => g.scale.setScalar(on ? 1.08 : 1); clickable(hit, () => m.label(ripe));
      const b = placeBtn(G, makeButton(0.5, 0.17, label, { color: ripe ? '#dc2626' : '#16a34a', size: 0.4, onClick: () => m.label(ripe) }), x, 1.26, -1.85);
      return { g, hit, b, fill: [] };
    };
    m.cRipe = crate(0.42, 0xb45309, 'בשלה 🍅', true); m.cRaw = crate(-1.02, 0xb45309, 'לא בשלה', false);
    // the robot with its camera eye
    m.bot = makeBot(0xeaf2ff, 0x60a5fa, 1.4); m.bot.position.set(-0.3, 0, -2.75); faceO(m.bot); G.add(m.bot);
    m.brain = makePanel(2.0, 0.62, 520); m.brain.mesh.position.set(-0.3, 2.05, -2.45); faceO(m.brain.mesh); G.add(m.brain.mesh);
    m.bTest = placeBtn(G, makeButton(0.6, 0.18, 'בדיקת ה-AI ▶', { color: '#2563eb', size: 0.38, onClick: () => m.test() }), 0.05, 1.6, -2.35); m.bTest.mesh.visible = false;
    m.bRetrain = placeBtn(G, makeButton(0.6, 0.18, 'אימון מחדש ↺', { color: '#64748b', size: 0.38, onClick: () => m.reset() }), -0.65, 1.6, -2.35); m.bRetrain.mesh.visible = false;
    m.reset(true);
  },
  reset(first) {
    const m = this; if (m.busy) return; m.order = shuffle([...m.TRAIN]); m.i = 0; m.data = []; m.preds = null; m.phase = 'train';
    for (const c of [m.cRipe, m.cRaw]) { for (const f of c.fill) c.g.remove(f); c.fill = []; }
    m.bTest.mesh.visible = false; m.bRetrain.mesh.visible = false; m.show(); m.drawBrain(); if (!first) m.setStatus('מתחילים אימון חדש. מיינו בזהירות!');
  },
  show() { const m = this; const h = m.phase === 'train' ? m.order[m.i] : null; m.tom.visible = m.stem.visible = h !== null && h !== undefined; if (m.tom.visible) m.tom.material.color.setHex(tomatoColor(h)); },
  model() { const m = this; const R = m.data.filter((d) => d.ripe), N = m.data.filter((d) => !d.ripe); if (!R.length || !N.length) return null; const mr = R.reduce((a, d) => a + d.h, 0) / R.length, mn = N.reduce((a, d) => a + d.h, 0) / N.length; return { mr, mn, pred: (h) => Math.abs(h - mr) < Math.abs(h - mn) } },
  label(ripe) {
    const m = this; if (m.phase !== 'train' || m.busy || m.done) return;
    const h = m.order[m.i]; m.data.push({ h, ripe }); log({ t: 'm7label', h, ripe }); sfx.place();
    const c = ripe ? m.cRipe : m.cRaw; const t = add(c.g, GEO.sphLo, new THREE.MeshLambertMaterial({ color: tomatoColor(h) }), (c.fill.length % 3 - 1) * 0.12, 0.24, (Math.floor(c.fill.length / 3) - 0.5) * 0.12); t.scale.setScalar(0.1); c.fill.push(t);
    m.i++; if (m.i >= m.order.length) { m.phase = 'ready'; m.bTest.mesh.visible = true; sfx.think(); m.setStatus('האימון הסתיים! ה-AI למד מ-8 דוגמאות. לחצו "בדיקת ה-AI"'); }
    else m.setStatus('דוגמה ' + (m.i + 1) + ' מתוך 8: לאיזה ארגז?');
    m.show(); m.drawBrain();
  },
  drawBrain() {
    const m = this, md = m.model();
    m.brain.draw((c, W, H) => {
      c.fillStyle = '#0f1a3d'; rr(c, 0, 0, W, H, 28); c.fill();
      txt(c, 'המוח של ה-AI', W - 26, 36, 32, '#93c5fd', 700);
      txt(c, m.phase === 'train' ? 'לומד מהדוגמאות שלכם: ' + m.data.length + '/8' : m.phase === 'ready' ? 'מוכן לבדיקה' : 'בדיקה על עגבניות חדשות', W - 300, 36, 28, '#ffffff', 500);
      // colour scale (green → red), right = ripe
      const x0 = 70, x1 = W - 70, y = 128; const gr = c.createLinearGradient(x0, 0, x1, 0); for (let i = 0; i <= 10; i++) gr.addColorStop(i / 10, hex(tomatoColor(i / 10)));
      c.fillStyle = gr; rr(c, x0, y - 14, x1 - x0, 28, 14); c.fill();
      const X = (h) => x0 + h * (x1 - x0);
      txt(c, 'ירוקה', x0 + 40, y + 42, 24, '#86efac', 700, 'center'); txt(c, 'אדומה', x1 - 40, y + 42, 24, '#fca5a5', 700, 'center');
      for (const d of m.data) { c.fillStyle = d.ripe ? '#ef4444' : '#22c55e'; c.strokeStyle = '#fff'; c.lineWidth = 3; c.beginPath(); c.arc(X(d.h), y - 40, 12, 0, TAU); c.fill(); c.stroke(); }
      if (md) { const b = (md.mr + md.mn) / 2; c.strokeStyle = '#facc15'; c.lineWidth = 6; c.setLineDash([10, 8]); c.beginPath(); c.moveTo(X(b), y - 62); c.lineTo(X(b), y + 22); c.stroke(); c.setLineDash([]); txt(c, 'הגבול שה-AI למד', X(b), y + 70, 22, '#facc15', 700, 'center'); }
      if (m.preds) {
        const n = m.preds.length; m.preds.forEach((p, i) => { const cx = W / 2 + (n / 2 - i - 0.5) * 120, cy = H - 60; c.fillStyle = hex(tomatoColor(p.h)); c.beginPath(); c.arc(cx, cy, 26, 0, TAU); c.fill(); if (i < m.shown) { txt(c, p.pred ? 'בשלה' : 'לא בשלה', cx, cy + 46, 21, '#ffffff', 700, 'center'); c.fillStyle = p.ok ? '#16a34a' : '#dc2626'; c.beginPath(); c.arc(cx + 24, cy - 22, 14, 0, TAU); c.fill(); if (p.ok) checkMark(c, cx + 24, cy - 21, 16); else xMark(c, cx + 24, cy - 22, 14); } });
      }
    });
  },
  test() {
    const m = this; if (m.phase !== 'ready' || m.busy) return; const md = m.model(); m.busy = true; m.bTest.mesh.visible = false;
    if (!md) { m.busy = false; m.phase = 'done'; m.bRetrain.mesh.visible = true; sfx.bad(); m.setStatus('כל הדוגמאות היו בארגז אחד, אז ה-AI לא למד את ההבדל. אמנו מחדש', '#c2410c'); return; }
    m.phase = 'test'; m.preds = m.TEST.map((h) => { const pred = md.pred(h); return { h, pred, ok: pred === h > 0.5 }; }); m.shown = 0; sfx.think();
    let k = 0; const nx = () => { m.shown = ++k; m.drawBrain(); sfx.beep(); if (k < m.preds.length) tween(0.35, () => {}, nx); else fin(); };
    const fin = () => {
      m.busy = false; const ok = m.preds.filter((p) => p.ok).length; log({ t: 'm7test', ok });
      if (ok >= 5) { m.setStatus('ה-AI צדק ב-' + ok + ' מתוך 6 עגבניות חדשות!', '#15803d'); m.complete(); }
      else { m.phase = 'done'; m.bRetrain.mesh.visible = true; sfx.bad(); m.setStatus('ה-AI צדק רק ב-' + ok + ' מתוך 6. הוא למד מדוגמאות שמוינו לא נכון! לחצו "אימון מחדש"', '#c2410c'); }
    };
    tween(0.5, () => {}, nx);
  },
  solveVisual() { const m = this; m.data = m.TRAIN.map((h) => ({ h, ripe: h > 0.5 })); m.phase = 'test'; const md = m.model(); m.preds = m.TEST.map((h) => ({ h, pred: md.pred(h), ok: true })); m.shown = 6; m.tom.visible = m.stem.visible = false; m.bTest.mesh.visible = false; m.drawBrain(); },
});

// ================================================================ station 8 · משחקי קידוד — "ארקייד הקוד" (real coding games on the web)
const GAMES = [
  { id: 'codejr', name: 'CodeJr', he: 'קוד ג׳וניור', sub: 'codejr.org', url: 'https://codejr.org/', col: '#fb923c', embed: true },
  { id: 'blockly', name: 'Blockly Games', he: 'משחקי בלוקלי', sub: 'blockly.games', url: 'https://blockly.games/?lang=he', col: '#22d3ee', embed: true },
  { id: 'codemonkey', name: 'CodeMonkey', he: 'קוד מונקי', sub: 'codemonkey.com', url: 'https://www.codemonkey.com/hour-of-code/', col: '#f472b6', embed: false },
];
new Mission(8, {
  topic: 'משחקי קידוד', title: 'ארקייד הקוד', icon: 'games', board: [1.55, 1.72, -1.75],
  text: 'בארקייד מחכים 3 משחקי קידוד אמיתיים ברשת: CodeJr, בלוקלי בעברית וקוד מונקי. לחצו על משחק בלוח — ייפתח כרטיס עם הקישור. פתחו משחק אחד לפחות (או לחצו "סימנתי ששיחקתי ✓") כדי לקבל את התג.',
  winText: 'יצאתם לשחק בקוד אמיתי! כל משחק כאן מתרגל את מה שלמדתם בשדרה: רצף פקודות, לולאות, תנאים ודיבאג. אפשר לחזור לארקייד ולנסות עוד משחקים מתי שרוצים.',
  lesson: 'מתכנתים לומדים הכי טוב כשמשחקים: מנסים, טועים, מתקנים ומנסים שוב.',
  build(G) {
    const m = this; m.played = new Set();
    // neon floor tiles under the arcade
    GAMES.forEach((g, i) => { const stepX = 0.62, x0 = -0.4 - ((GAMES.length - 1) * stepX) / 2; const t = add(G, GEO.hex, basic(parseInt(g.col.slice(1), 16), { transparent: true, opacity: 0.85, fog: false }), x0 + i * stepX, 0.075, -1.05); t.scale.set(0.46, 0.01, 0.46); });
    // the portal ring: six coloured arcs, one per game
    m.ring = new THREE.Group(); m.ring.position.set(-0.4, 1.62, -2.95); G.add(m.ring);
    GAMES.forEach((g, i) => { const seg = TAU / GAMES.length; const a = add(m.ring, new THREE.TorusGeometry(1.32, 0.075, 8, 28, seg - 0.06), basic(parseInt(g.col.slice(1), 16), { fog: false }), 0, 0, 0); a.rotation.z = i * seg + 0.03; });
    add(m.ring, new THREE.TorusGeometry(1.45, 0.03, 6, 60), basic(0xffffff, { fog: false }), 0, 0, -0.02);
    const disc = add(m.ring, new THREE.CircleGeometry(1.26, 48), new THREE.MeshBasicMaterial({ map: canvasTex(256, 256, (c, w, h) => { const gr = c.createRadialGradient(w / 2, h / 2, 10, w / 2, h / 2, w / 2); gr.addColorStop(0, '#5b3fd6'); gr.addColorStop(0.6, '#2b2370'); gr.addColorStop(1, '#130f3a'); c.fillStyle = gr; c.fillRect(0, 0, w, h); c.fillStyle = 'rgba(255,255,255,.7)'; for (let i = 0; i < 60; i++) { c.beginPath(); c.arc(Math.random() * w, Math.random() * h, Math.random() * 1.8 + 0.4, 0, TAU); c.fill(); } }), fog: false }), 0, 0, -0.04);
    add(G, GEO.box, lam(0x3b4580), -0.4, 0.09, -2.95).scale.set(1.3, 0.18, 0.42); add(G, GEO.box, basic(0xfb923c, { fog: false }), -0.4, 0.185, -2.73).scale.set(1.2, 0.02, 0.01);
    // the game wall: six launch buttons
    m.wall = makePanel(2.1, 1.12, 520); m.wall.mesh.position.set(-0.4, 1.62, -2.42); faceO(m.wall.mesh); G.add(m.wall.mesh);
    m.gBtns = GAMES.map((g, i) => {
      const b = makeButton(0.62, 0.24, g.name, { color: g.col, fg: INK, size: 0.36, sub: g.he, px: 600, onClick: () => m.pick(i) });
      b.mesh.position.set(0.68 - (i % 3) * 0.68, GAMES.length <= 3 ? 0.02 : (0.14 - Math.floor(i / 3) * 0.29), 0.01); m.wall.mesh.add(b.mesh); return b;
    });
    m.bDone = makeButton(0.9, 0.2, 'סימנתי ששיחקתי! ✓', { color: '#22a565', size: 0.42, onClick: () => m.played_('manual') });
    m.bDone.mesh.position.set(0.42, -0.43, 0.01); m.wall.mesh.add(m.bDone.mesh);
    m.bLinks = makeButton(0.86, 0.2, 'כרטיס הקישורים 🔗', { color: NAVY, size: 0.42, onClick: () => m.pick(-1) });
    m.bLinks.mesh.position.set(-0.5, -0.43, 0.01); m.wall.mesh.add(m.bLinks.mesh);
    m.drawWall();
    // arcade control deck with a joystick and six round buttons
    const deck = new THREE.Group(); deck.position.set(-0.4, 0, -1.7); faceO(deck); G.add(deck);
    add(deck, GEO.box, lam(0x2b2370), 0, 0.42, 0).scale.set(1.7, 0.84, 0.46);
    const top = add(deck, GEO.box, lam(0x3b2f8f), 0, 0.88, 0.02); top.scale.set(1.72, 0.06, 0.52); top.rotation.x = 0.22;
    add(deck, GEO.box, basic(0xfb923c, { fog: false }), 0, 0.6, 0.235).scale.set(1.6, 0.03, 0.01);
    add(deck, GEO.box, basic(0x22d3ee, { fog: false }), 0, 0.5, 0.235).scale.set(1.6, 0.03, 0.01);
    add(deck, GEO.cyl8, lam(0x262a40), 0.62, 0.99, 0.0).scale.set(0.03, 0.18, 0.03);
    m.knob = add(deck, GEO.sph, lam(0xe5484d), 0.62, 1.09, 0.0); m.knob.scale.setScalar(0.11);
    m.pads3 = GAMES.map((g, i) => {
      const k = add(deck, GEO.cyl, lam(parseInt(g.col.slice(1), 16), { emissive: parseInt(g.col.slice(1), 16), emissiveIntensity: 0.35 }), 0.18 - i * 0.36, 0.94, 0.03 - (i % 2) * 0.05);
      k.scale.set(0.11, 0.05, 0.11); k.rotation.x = 0.22; clickable(k, () => m.pick(i), { hoverScale: 1.25 }); return k;
    });
    // a side arcade cabinet with a pixel-game screen
    const cab = new THREE.Group(); cab.position.set(-2.4, 0, -2.0); faceO(cab); G.add(cab);
    add(cab, GEO.box, lam(0xfb923c), 0, 0.9, 0).scale.set(0.72, 1.8, 0.62);
    add(cab, GEO.box, lam(0x1b1f3b), 0, 1.92, 0.02).scale.set(0.74, 0.22, 0.64);
    m.cabScr = makePanel(0.56, 0.46, 520); m.cabScr.mesh.position.set(0, 1.38, 0.315); cab.add(m.cabScr.mesh);
    m.cabScr.draw((c, W, H) => {
      c.fillStyle = '#0f1a3d'; c.fillRect(0, 0, W, H); const n = 7, s = Math.floor((W - 30) / n), oy = 46;
      const maze = ['0000000', '0111110', '0100010', '0101110', '0101000', '0111110', '0000000'];
      for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { c.fillStyle = maze[y][x] === '1' ? '#22d3ee' : '#1e2a5e'; c.fillRect(15 + x * s + 2, oy + y * (s * 0.62) + 2, s - 4, s * 0.62 - 4); }
      c.fillStyle = '#f2b53a'; c.beginPath(); c.arc(15 + 1.5 * s, oy + 1.5 * s * 0.62, s * 0.28, 0, TAU); c.fill();
      c.fillStyle = '#34d399'; c.fillRect(15 + 5 * s + 8, oy + 5 * s * 0.62 + 4, s - 16, s * 0.62 - 8);
      txtL(c, 'CODE ARCADE', W / 2, 24, 26, '#f9a8d4', 700, 'center');
    });
    m.cabTop = makePanel(0.66, 0.18, 520); m.cabTop.mesh.position.set(0, 1.92, 0.325); cab.add(m.cabTop.mesh);
    m.cabTop.draw((c, W, H) => { c.fillStyle = '#1b1f3b'; c.fillRect(0, 0, W, H); txt(c, 'משחקי קידוד', W / 2, H / 2 + 3, H * 0.6, '#fde68a', 700, 'center'); });
    // a floating game controller
    const pad = new THREE.Group(); pad.position.set(-0.4, 2.72, -2.75); G.add(pad); m.gp = pad;
    add(pad, GEO.box, lam(0xf2f4ff), 0, 0, 0).scale.set(0.62, 0.22, 0.14);
    for (const x of [-0.3, 0.3]) add(pad, GEO.sph, lam(0xf2f4ff), x, -0.08, 0).scale.set(0.24, 0.26, 0.15);
    add(pad, GEO.box, lam(0x2b3361), -0.2, 0, 0.075).scale.set(0.15, 0.045, 0.02); add(pad, GEO.box, lam(0x2b3361), -0.2, 0, 0.075).scale.set(0.045, 0.15, 0.02);
    [[0.18, 0.04, 0xe5484d], [0.25, -0.03, 0x22a565], [0.11, -0.03, 0x2563eb], [0.18, -0.1, 0xf2b53a]].forEach(([x, y, cl]) => add(pad, GEO.sphLo, basic(cl, { fog: false }), x, y, 0.07).scale.setScalar(0.06));
  },
  drawWall() {
    const m = this, xr = renderer.xr.isPresenting;
    m.wall.draw((c, W, H) => {
      c.fillStyle = 'rgba(10,12,40,.35)'; rr(c, 8, 12, W - 12, H - 14, 34); c.fill();
      c.fillStyle = '#16204a'; rr(c, 4, 4, W - 12, H - 14, 34); c.fill();
      c.strokeStyle = '#fb923c'; c.lineWidth = 6; rr(c, 14, 14, W - 32, H - 34, 26); c.stroke();
      txt(c, 'ארקייד הקוד · ' + GAMES.length + ' משחקי קידוד אמיתיים', W - 44, 54, 38, '#ffffff', 700);
      txt(c, xr ? 'לוחצים על משחק: יוצאים מה-VR ונפתח מסך המשחק' : 'לוחצים על משחק ← נפתח ממש בתוך העולם!', W - 44, 100, 24, '#a5f3fc', 500);
      drawIcon(c, 'games', 78, 64, 84, '#fb923c');
      if (m.played && m.played.size) txt(c, 'נפתחו: ' + m.played.size + ' מתוך ' + GAMES.length, 60, H - 48, 22, '#86efac', 700, 'left');
    });
  },
  pick(i) {
    const m = this; log({ t: 'm8pick', i }); sfx.place();
    m.gBtns.forEach((b, j) => b.set('selected', j === i));
    if (i >= 0) { m.pads3[i].position.y = 0.91; setTimeout(() => (m.pads3[i].position.y = 0.94), 180); }
    const g = i >= 0 ? GAMES[i] : null;
    const launch = () => { if (g && g.embed) { openGameFrame(g); m.played_(g.id); } else showGames(i); };
    const s = renderer.xr.isPresenting && renderer.xr.getSession && renderer.xr.getSession();
    if (s) { s.end().catch(() => {}); setTimeout(launch, 400); } else launch();
    if (!m.done) m.setStatus(g ? (g.embed ? 'נפתח בתוך העולם: ' + g.name : 'נבחר: ' + g.name + ' · לחצו על הקישור בכרטיס כדי לשחק!') : 'בחרו משחק מהכרטיס ולחצו עליו כדי לשחק');
  },
  played_(id) {
    const m = this; if (id !== 'manual') m.played.add(id); log({ t: 'm8played', id });
    if (!m.done) { m.setStatus(id === 'manual' ? 'כל הכבוד ששיחקתם!' : 'נפתח: ' + (GAMES.find((g) => g.id === id) || {}).name + ' — שחקו בכיף!', '#15803d'); m.complete(); }
    else if (id !== 'manual') toast('נפתח: ' + (GAMES.find((g) => g.id === id) || {}).name + ' 🎮');
    gamesMarks(); m.drawWall();
  },
  update(dt) {
    const T = state.time, m = this; if (!m.gp) return;
    m.gp.position.y = 2.72 + Math.sin(T * 2) * 0.06; m.gp.rotation.y = Math.sin(T * 0.9) * 0.5; m.gp.rotation.z = Math.sin(T * 1.3) * 0.08;
    m.ring.rotation.z = T * 0.25;
  },
  solveVisual() { gamesMarks(); },
});
function showGames(hi = -1) {
  const el = $('#games'); if (!el || state.mode !== 'play') return;
  el.hidden = false; document.body.classList.add('gopen');
  el.querySelectorAll('a[data-game]').forEach((a, j) => a.classList.toggle('hi', j === hi));
  if (hi >= 0) { const a = el.querySelectorAll('a[data-game]')[hi]; if (a) { a.scrollIntoView({ block: 'nearest' }); try { a.focus({ preventScroll: true }); } catch (_) {} } }
  gamesMarks();
}
function hideGames() { const el = $('#games'); if (!el) return; el.hidden = true; document.body.classList.remove('gopen'); }
function openGameFrame(g) {
  const wrap = $('#gframe'), ifr = $('#gfIframe'), tit = $('#gfTitle'), ext = $('#gfExt');
  if (!wrap || !ifr || !g) return;
  hideGames();
  tit.textContent = '🎮 ' + g.name + ' · ' + g.he;
  ext.href = g.url;
  ifr.src = g.url;
  wrap.hidden = false;
  document.body.classList.add('gfopen');
  try { $('#gfClose').focus(); } catch (_) {}
}
function closeGameFrame() {
  const wrap = $('#gframe'), ifr = $('#gfIframe');
  if (!wrap || wrap.hidden) return;
  wrap.hidden = true;
  document.body.classList.remove('gfopen');
  if (ifr) ifr.src = 'about:blank';
  if (state.cur === 8) showGames();
}
function gamesMarks() {
  const m = missions[8]; if (!m) return;
  document.querySelectorAll('#games a[data-game]').forEach((a) => a.classList.toggle('played', m.played.has(a.dataset.game)));
  const st = $('#gStatus'); if (st) st.textContent = m.done ? (m.skipped ? 'התחנה דולגה ע״י המורה · אפשר עדיין לשחק!' : 'קיבלתם את תג 8: משחקי קידוד! 🏅') : 'פתחו משחק אחד לפחות כדי לקבל את התג';
  const d = $('#gDone'); if (d) d.textContent = m.done ? 'התג אצלכם ✓' : 'סימנתי ששיחקתי! ✓';
}

// ================================================================ finale · certificate amphitheatre (station 0)
const fin = { G: stationGroup(0), badges: [], bots: [], parts: null, t: 0 };
{
  const G = fin.G;
  // arch with 8 badge sockets
  const arch = new THREE.Group(); arch.position.set(0, 0, -4.2); G.add(arch); fin.arch = arch;
  for (const x of [-2.3, 2.3]) { add(arch, GEO.box, lam(0x3b4580), x, 2.2, 0).scale.set(0.5, 4.4, 0.5); add(arch, GEO.box, basic(0x22d3ee), x, 2.2, 0.26).scale.set(0.06, 4.2, 0.02); }
  add(arch, new THREE.TorusGeometry(2.3, 0.26, 8, 40, Math.PI), lam(0x3b4580), 0, 4.4, 0);
  for (let i = 0; i < NST; i++) {
    const a = Math.PI - (i + 0.5) * Math.PI / NST;
    const b = add(arch, new THREE.CylinderGeometry(0.26, 0.26, 0.08, 6).rotateX(Math.PI / 2), new THREE.MeshLambertMaterial({ color: 0x4b5180 }), Math.cos(a) * 2.3, 4.4 + Math.sin(a) * 2.3, 0.3); fin.badges.push(b);
  }
  fin.cert = makePanel(3.9, 2.18, 380); fin.cert.mesh.position.set(0, 2.25, -3.85); G.add(fin.cert.mesh);
  fin.btn = makeButton(1.1, 0.24, 'מסלול חדש ↺', { color: GOLD, fg: INK, onClick: () => resetGame() }); fin.btn.mesh.position.set(0, -1.24, 0.01); fin.cert.mesh.add(fin.btn.mesh); fin.btn.mesh.visible = false;
  fin.miss = makeButton(1.3, 0.24, 'לתחנה שחסרה ◀', { color: '#22a565', onClick: () => goStation(firstUnsolved()) }); fin.miss.mesh.position.set(0, -1.24, 0.01); fin.cert.mesh.add(fin.miss.mesh);
  for (let i = 0; i < 4; i++) { const b = makeBot([0xfff1f1, 0xfff4dc, 0xe8f8ff, 0xf3edff][i], COLN[i + 1], 1.5); b.position.set([-3.3, -2.5, 2.5, 3.3][i], 0.12, [-2.2, -3.3, -3.3, -2.2][i]); faceO(b); G.add(b); fin.bots.push(b); }
}
function finaleRefresh() {
  fin.badges.forEach((b, i) => { const on = missions[i + 1] && missions[i + 1].done; b.material.color.set(on ? COLN[i + 1] : 0x4b5180); b.material.emissive.set(on ? COLN[i + 1] : 0).multiplyScalar(on ? 0.55 : 0); });
  const all = state.badges >= NST;
  fin.btn.mesh.visible = all; fin.miss.mesh.visible = !all;
  fin.cert.draw((c, W, H) => {
    c.fillStyle = 'rgba(10,12,40,.35)'; rr(c, 10, 14, W - 14, H - 16, 46); c.fill();
    c.fillStyle = CREAM; rr(c, 4, 4, W - 14, H - 16, 44); c.fill();
    c.strokeStyle = all ? GOLD : '#c9c3e0'; c.lineWidth = 14; rr(c, 22, 22, W - 50, H - 52, 34); c.stroke();
    c.strokeStyle = all ? 'rgba(242,181,58,.5)' : 'rgba(201,195,224,.5)'; c.lineWidth = 3; rr(c, 42, 42, W - 90, H - 92, 26); c.stroke();
    drawLogo(c, IMG.cs, W - 330, 56, 260, 150); drawLogo(c, IMG.tk, 70, 70, 170, 110);
    txt(c, 'תעודת מסלול', W / 2, 110, 48, '#7c3aed', 700, 'center'); txt(c, 'חשיבה מחשובית ורובוטיקה', W / 2, 165, 30, '#64748b', 700, 'center');
    if (all) {
      txt(c, 'סיימתם את מסלול החשיבה המחשובית!', W / 2, 262, 66, NAVY, 700, 'center');
      txt(c, 'מרכז חשיבה מחשובית ורובוטיקה · מחוז דרום', W / 2, 336, 38, '#be185d', 700, 'center');
    } else {
      txt(c, 'אספו את כל 8 התגים כדי לקבל תעודה', W / 2, 262, 58, NAVY, 700, 'center');
      txt(c, 'יש לכם ' + state.badges + ' מתוך 8 תגים', W / 2, 336, 40, '#be185d', 700, 'center');
    }
    // the 8 skills as badges, right to left, with generous side margins
    const mx = 170, gap = (W - 2 * mx) / (NST - 1);
    for (let k = 1; k <= NST; k++) {
      const cx = W - mx - (k - 1) * gap, cy = 462, on = missions[k] && missions[k].done;
      c.fillStyle = on ? COLORS[k] : '#d9d6e6'; c.beginPath(); for (let j = 0; j < 6; j++) { const a = j * TAU / 6 + Math.PI / 6; c.lineTo(cx + Math.cos(a) * 54, cy + Math.sin(a) * 54); } c.closePath(); c.fill();
      drawIcon(c, missions[k] ? missions[k].icon : 'robot', cx, cy, 58, on ? INK : '#a7a3bd');
      const lab = missions[k] ? missions[k].topic : ''; let fs = 24; c.font = `700 ${fs}px ${FONT}`; while (fs > 15 && c.measureText(lab).width > gap - 16) { fs--; c.font = `700 ${fs}px ${FONT}`; }
      txt(c, lab, cx, cy + 84, fs, on ? INK : '#a7a3bd', 700, 'center');
    }
    txt(c, 'יוצר: אשר נחמני · תקשוב מחוז דרום', W / 2, H - 92, 30, '#475569', 700, 'center');
  });
  if (state.cur === 0) syncCard();
}
function startFinale() {
  if (state.finale || state.badges < NST) return;
  state.finale = true; log({ t: 'finale' }); sfx.fanfare(); updateHud();
  const N = 900, pos = new Float32Array(N * 3), col = new Float32Array(N * 3), vel = []; for (let i = 0; i < N; i++) { vel.push(new THREE.Vector3()); pos[i * 3 + 1] = -100; }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  const pts = new THREE.Points(g, new THREE.PointsMaterial({ size: 0.3, map: canvasTex(64, 64, (c) => { const gr = c.createRadialGradient(32, 32, 2, 32, 32, 31); gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); c.fillStyle = gr; c.fillRect(0, 0, 64, 64); }), vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }));
  pts.frustumCulled = false; fin.G.add(pts); fin.parts = { pts, pos, col, vel, life: new Float32Array(N), N, next: 0, burstT: 0 };
  const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 1.2, 60, 24, 1, true), new THREE.MeshBasicMaterial({ color: 0xffd28a, transparent: true, opacity: 0.3, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false }));
  beam.position.set(0, 30, -4.2); fin.G.add(beam); fin.beam = beam;
  toast('סיימתם את מסלול החשיבה המחשובית! 🎓');
}
function updateFinale(dt) {
  const T = state.time;
  fin.badges.forEach((b, i) => { if (missions[i + 1].done) b.rotation.y += dt * 1.5; });
  fin.bots.forEach((b, i) => { const on = state.finale; b.userData.body.position.y = on ? Math.abs(Math.sin(T * 4 + i)) * 0.25 : 0; b.userData.body.rotation.y = on ? Math.sin(T * 3 + i) * 0.6 : 0; });
  const F = fin.parts; if (!F) return; fin.t += dt; F.burstT -= dt;
  if (F.burstT <= 0 && fin.t < 45) {
    F.burstT = rnd(0.35, 0.8); const cx = rnd(-7, 7), cy = rnd(7, 14), cz = rnd(-12, -5); _c.setHSL(Math.random(), 0.9, 0.62); sfx.whoosh();
    for (let k = 0; k < 110; k++) { const i = F.next; F.next = (F.next + 1) % F.N; F.pos.set([cx, cy, cz], i * 3); F.vel[i].set(rnd(-1, 1), rnd(-1, 1), rnd(-1, 1)).normalize().multiplyScalar(rnd(3, 6)); F.life[i] = rnd(1.2, 2.0); F.col.set([_c.r, _c.g, _c.b], i * 3); }
  }
  for (let i = 0; i < F.N; i++) { if (F.life[i] <= 0) continue; F.life[i] -= dt; F.vel[i].y -= 3.5 * dt; F.vel[i].multiplyScalar(1 - dt * 0.8); F.pos[i * 3] += F.vel[i].x * dt; F.pos[i * 3 + 1] += F.vel[i].y * dt; F.pos[i * 3 + 2] += F.vel[i].z * dt; F.col[i * 3] *= 0.99; F.col[i * 3 + 1] *= 0.99; F.col[i * 3 + 2] *= 0.99; if (F.life[i] <= 0) F.pos[i * 3 + 1] = -100; }
  F.pts.geometry.attributes.position.needsUpdate = true; F.pts.geometry.attributes.color.needsUpdate = true;
  fin.beam.material.opacity = 0.22 + Math.sin(fin.t * 2) * 0.08;
}
makeSign(0, 'תעודת המסלול'); makePad(0);

// ---------------------------------------------------------------- entry plaza: title board, station map, how-to
const titleB = makePanel(3.6, 2.0, 400); titleB.mesh.position.set(0, 2.55, 0.3); world.add(titleB.mesh);
add(world, GEO.box, lam(0x3b4580), 0, 2.55, 0.25).scale.set(3.72, 2.1, 0.06);
for (const x of [-1.7, 1.7]) add(world, GEO.box, lam(0x8fa0c8), x, 0.75, 0.25).scale.set(0.1, 1.5, 0.1);
titleB.draw((c, W, H) => {
  const g = c.createLinearGradient(0, 0, 0, H); g.addColorStop(0, '#fbf7ef'); g.addColorStop(1, '#f3e9ff');
  c.fillStyle = g; rr(c, 0, 0, W, H, 40); c.fill();
  c.fillStyle = '#2b3361'; rr(c, 0, H - 150, W, 150, [0, 0, 40, 40]); c.fill();
  drawLogo(c, IMG.cs, W - 470, 24, 440, 270);
  c.fillStyle = '#ffffff'; rr(c, W - 340, 312, 200, 128, 16); c.fill(); drawLogo(c, IMG.tk, W - 336, 316, 192, 120);
  txt(c, 'מרכז חשיבה מחשובית', W - 520, 100, 78, NAVY, 700);
  txt(c, 'ורובוטיקה · מחוז דרום', W - 520, 188, 78, '#be185d', 700);
  txt(c, 'מסלול VR של 8 תחנות בנגב העתידני', W - 520, 262, 38, '#475569', 700);
  para(c, 'הולכים בשדרה, עוצרים בכל תחנה ופותרים אתגר אמיתי: פירוק בעיות, דפוסים, אלגוריתם, תנאים, דיבאג, רובוטיקה, בינה מלאכותית ומשחקי קידוד. כל תחנה = תג. 8 תגים = תעודה!', W - 520, 350, W - 580, 38, 1.5, INK, 500);
  txt(c, 'יוצר: אשר נחמני · תקשוב מחוז דרום', W - 60, H - 75, 36, '#ffffff', 700);
});
const introBtn = makeButton(1.0, 0.26, 'מתחילים! ◀', { color: GOLD, fg: INK, onClick: () => goStation(1) });
introBtn.mesh.position.set(-1.05, -0.82, 0.01); titleB.mesh.add(introBtn.mesh);

const mapBoard = makePanel(1.6, 1.9, 420); mapBoard.mesh.position.set(-3.25, 1.95, 0.0); mapBoard.mesh.rotation.y = 0.62; world.add(mapBoard.mesh);
add(world, GEO.box, lam(0x8fa0c8), -3.25, 0.5, 0.0).scale.set(0.08, 1.0, 0.08);
mapBoard.draw((c, W, H) => {
  c.fillStyle = CREAM; rr(c, 0, 0, W, H, 34); c.fill();
  c.fillStyle = '#2b3361'; rr(c, 0, 0, W, 96, [34, 34, 0, 0]); c.fill();
  txt(c, 'מפת התחנות', W / 2, 50, 50, '#ffffff', 700, 'center');
  const rows = NST + 1, top = 116, rh = (H - top - 26) / rows;
  for (let i = 0; i < rows; i++) {
    const k = i < NST ? i + 1 : 0, y = top + i * rh + rh / 2, done = k ? missions[k] && missions[k].done : state.finale;
    c.fillStyle = i % 2 ? 'rgba(43,51,97,.05)' : 'rgba(43,51,97,.1)'; rr(c, 20, y - rh / 2 + 3, W - 40, rh - 6, 16); c.fill();
    c.fillStyle = COLORS[k]; c.beginPath(); for (let j = 0; j < 6; j++) { const a = j * TAU / 6 + Math.PI / 6; c.lineTo(W - 62 + Math.cos(a) * 27, y + Math.sin(a) * 27); } c.closePath(); c.fill();
    txtL(c, k ? String(k) : '★', W - 62, y + 2, 28, INK, 700, 'center');
    txt(c, k ? missions[k].topic : 'תעודת המסלול', W - 104, y - 11, 29, INK, 700);
    txt(c, k ? missions[k].title : 'סוף השדרה', W - 104, y + 19, 20, '#64748b', 500);
    if (done) { c.fillStyle = '#22a565'; c.beginPath(); c.arc(56, y, 20, 0, TAU); c.fill(); checkMark(c, 56, y + 1, 22); } else { arrowPath(c, 56, y, 16, -Math.PI / 2, '#94a3b8'); }
  }
});
clickable(mapBoard.mesh, (hit) => { if (!hit || !hit.uv) return; const yPx = (1 - hit.uv.y) * mapBoard.H; const i = Math.floor((yPx - 116) / ((mapBoard.H - 142) / (NST + 1))); if (i >= 0 && i <= NST) goStation(i < NST ? i + 1 : 0); });
mapBoard.mesh.userData.noHover = true;

const howB = makePanel(1.6, 1.9, 420); howB.mesh.position.set(3.25, 1.95, 0.0); howB.mesh.rotation.y = -0.62; world.add(howB.mesh);
add(world, GEO.box, lam(0x8fa0c8), 3.25, 0.5, 0.0).scale.set(0.08, 1.0, 0.08);
howB.draw((c, W, H) => {
  c.fillStyle = CREAM; rr(c, 0, 0, W, H, 34); c.fill();
  c.fillStyle = '#be185d'; rr(c, 0, 0, W, 96, [34, 34, 0, 0]); c.fill();
  txt(c, 'איך משחקים?', W / 2, 50, 50, '#ffffff', 700, 'center');
  const L = [['במשקפי VR', 'מכוונים קרן ולוחצים על ההדק · מכוונים לרצפה ולוחצים כדי לקפוץ · ג׳ויסטיק ימני מסובב'], ['במחשב ובטלפון', 'גוררים כדי להסתכל · לוחצים על כפתורים · לוחצים על הקרקע כדי ללכת · W A S D'], ['למורה', 'רווח = תחנה הבאה · 1–8 = תחנה · 0 או G = תעודה · K = דילוג · Shift+R = איפוס']];
  let y = 140; for (const [h, t] of L) { txt(c, h, W - 40, y, 34, '#7c3aed', 700); y += 46; y += para(c, t, W - 40, y, W - 80, 27, 1.4, INK, 500) * 27 * 1.4 + 22; }
});

// ---------------------------------------------------------------- navigation
const look = { yaw: 0, pitch: 0.06 };
let glide = null;
function headWorld(v) { camera.getWorldPosition(v); return v; }
const fade = { v: 0, m: null };
fade.m = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0, depthTest: false, depthWrite: false })); fade.m.position.z = -0.1; fade.m.renderOrder = 999; camera.add(fade.m);
function teleportTo(x, z, yaw = null, pitch = null) {
  glide = null;
  if (renderer.xr.isPresenting) {
    if (yaw !== null) { _e.setFromQuaternion(camera.quaternion, 'YXZ'); rig.rotation.y = yaw - _e.y; }
    rig.updateMatrixWorld(true); headWorld(_v1); rig.position.x += x - _v1.x; rig.position.z += z - _v1.z; fade.v = 1;
  } else { rig.position.set(x, 0, z); rig.rotation.set(0, 0, 0); if (yaw !== null) look.yaw = yaw; if (pitch !== null) look.pitch = pitch; }
  updateCurrent(true);
}
function goStation(k) {
  initAudio(); sfx.whoosh();
  if (k < 0) { teleportTo(START.x, START.z, START.yaw, START.pitch); return; }
  // in VR the player stands at arm's length; on a screen the camera steps back so the whole station fits
  const s = ST[k], xr = renderer.xr.isPresenting, portrait = innerWidth < innerHeight;
  const back = xr ? 0 : portrait ? 2.7 : (k === 0 ? 0.2 : 0.75);
  const fx = -Math.sin(s.yaw), fz = -Math.cos(s.yaw);
  teleportTo(s.x - fx * back, s.z - fz * back, s.yaw, xr ? 0 : k === 0 ? 0.2 : portrait ? -0.04 : -0.1);
  log({ t: 'go', k });
}
function firstUnsolved() { for (let i = 1; i <= NST; i++) if (!missions[i].done) return i; return 0; }
function nextStation() { const c = state.cur; if (c < 0) return goStation(firstUnsolved() || 1); if (c === 0) return goStation(-1); goStation(c === NST ? 0 : c + 1); }
function prevStation() { const c = state.cur; if (c < 0) return goStation(0); if (c === 1) return goStation(-1); goStation(c === 0 ? NST : c - 1); }
function updateCurrent(force = false) {
  headWorld(_v1); let best = -1, bd = 3.3;
  for (let k = 0; k <= NST; k++) { const d = Math.hypot(ST[k].x - _v1.x, ST[k].z - _v1.z); if (d < bd) { bd = d; best = k; } }
  if (best !== state.cur || force) {
    const old = state.cur; if (old !== best && missions[old]) missions[old].leave();
    state.cur = best; if (missions[best]) missions[best].enter();
    if (best === NST && !renderer.xr.isPresenting) showGames(); else if (old === NST) hideGames();
    if (best === 0 && state.badges >= NST) startFinale();
    syncCard(); updateHud();
  }
}

// ---------------------------------------------------------------- DOM HUD
let toastT = null;
function toast(s) { const t = $('#toast'); t.textContent = s; t.style.opacity = 1; clearTimeout(toastT); toastT = setTimeout(() => (t.style.opacity = 0), 2600); log({ t: 'toast', s }); }
function updateHud() {
  $('#badges').innerHTML = 'תגים: ' + state.badges + '/' + NST + ' ' + [1, 2, 3, 4, 5, 6, 7, 8].map((i) => `<i style="background:${missions[i] && missions[i].done ? COLORS[i] : ''}"></i>`).join('');
  const c = state.cur; $('#where').textContent = c > 0 ? 'תחנה ' + c + ' · ' + missions[c].topic : c === 0 ? 'תעודת המסלול' : 'שדרת החשיבה';
}
function syncCard() {
  const c = state.cur, card = $('#mcard'); if (state.mode !== 'play') return;
  if (c > 0) { const m = missions[c]; $('#mTitle').textContent = 'תחנה ' + c + ': ' + m.topic + ' · ' + m.title; $('#mText').textContent = m.done ? m.winText : m.text; $('#mStatus').textContent = m.done ? (m.skipped ? 'דולגה ע״י המורה' : 'קיבלתם את תג ' + c + '!') : m.status; card.style.borderTopColor = m.color; }
  else if (c === 0) { $('#mTitle').textContent = 'תעודת המסלול'; $('#mText').textContent = state.badges >= NST ? 'סיימתם את מסלול החשיבה המחשובית! כל 8 התגים אצלכם.' : 'התעודה מחכה ל-8 תגים. חזרו לתחנות שעוד לא פתרתם.'; $('#mStatus').textContent = 'תגים: ' + state.badges + ' מתוך 8'; card.style.borderTopColor = GOLD; }
  else { $('#mTitle').textContent = 'שדרת החשיבה'; $('#mText').textContent = 'התחנות מחכות לאורך השדרה. לחצו "מתחילים!" על הלוח, על שלט של תחנה, או על "הבא".'; $('#mStatus').textContent = ''; card.style.borderTopColor = CYAN; }
  $('#mGames').hidden = c !== NST;
  card.hidden = false;
}

// ---------------------------------------------------------------- picking (mouse, touch, controllers)
const ray = new THREE.Raycaster();
function pickTargets() { const a = clickables.filter(visibleChain); for (const b of blockers) if (visibleChain(b)) a.push(b); a.push(groundPick); return a; }
function inBounds(x, z) { return x > BOUNDS.x0 && x < BOUNDS.x1 && z > BOUNDS.z0 && z < BOUNDS.z1; }
function castFirst() {
  const hits = ray.intersectObjects(pickTargets(), false);
  for (const h of hits) { if (h.object.userData.block) return null; if (h.object === groundPick) { if (inBounds(h.point.x, h.point.z)) return { ground: true, point: h.point, distance: h.distance }; return null; } return { obj: h.object, point: h.point, distance: h.distance, uv: h.uv }; }
  return null;
}
function activate(hit) {
  if (!hit) return;
  if (hit.ground) { if (renderer.xr.isPresenting) teleportTo(hit.point.x, hit.point.z); else glide = { x: hit.point.x, z: hit.point.z }; log({ t: 'walk', x: +hit.point.x.toFixed(1), z: +hit.point.z.toFixed(1) }); return; }
  const f = hit.obj.userData.onClick; if (f) { sfx.click(); haptic(0.5, 40); f(hit); log({ t: 'click' }); }
}
const ptr = { down: false, x: 0, y: 0, moved: 0, id: null, hover: null };
const mouse = new THREE.Vector2();
function rayFromScreen(x, y) { mouse.set((x / innerWidth) * 2 - 1, -(y / innerHeight) * 2 + 1); ray.setFromCamera(mouse, camera); }
renderer.domElement.addEventListener('pointerdown', (e) => { initAudio(); ptr.down = true; ptr.x = e.clientX; ptr.y = e.clientY; ptr.moved = 0; ptr.id = e.pointerId; try { renderer.domElement.setPointerCapture(e.pointerId); } catch (_) {} });
renderer.domElement.addEventListener('pointermove', (e) => {
  if (ptr.down && e.pointerId === ptr.id) { const dx = e.clientX - ptr.x, dy = e.clientY - ptr.y; ptr.moved += Math.abs(dx) + Math.abs(dy); ptr.x = e.clientX; ptr.y = e.clientY; if (ptr.moved > 6) { look.yaw += dx * 0.005; look.pitch = clamp(look.pitch + dy * 0.004, -1.2, 1.0); } return; }
  if (renderer.xr.isPresenting || e.pointerType === 'touch') return;
  rayFromScreen(e.clientX, e.clientY); const h = castFirst(); const o = h && h.obj ? h.obj : null;
  if (o !== ptr.hover) { setHover(ptr.hover, false); setHover(o, true); ptr.hover = o; }
  renderer.domElement.style.cursor = o ? 'pointer' : h && h.ground ? 'crosshair' : 'grab';
});
renderer.domElement.addEventListener('pointerup', (e) => { if (!ptr.down) return; ptr.down = false; if (ptr.moved <= 6) { rayFromScreen(e.clientX, e.clientY); activate(castFirst()); } });
const keys = {};
addEventListener('keydown', (e) => {
  if (document.body.classList.contains('gfopen')) { if (e.code === 'Escape') { e.preventDefault(); closeGameFrame(); } return; }
  if (state.mode !== 'play') return; keys[e.code] = true;
  if (e.code === 'Space') { e.preventDefault(); nextStation(); }
  else if (e.code === 'KeyP') prevStation();
  else if (e.code === 'KeyG' || e.code === 'Digit0' || e.code === 'Numpad0') goStation(0);
  else if (e.code === 'KeyH') goStation(-1);
  else if (e.code === 'KeyK') teacherSkip();
  else if (e.code === 'KeyR' && e.shiftKey) resetGame();
  else if (/^Digit[1-8]$/.test(e.code)) goStation(+e.code.slice(5));
  else if (/^Numpad[1-8]$/.test(e.code)) goStation(+e.code.slice(6));
  else if (e.code === 'Escape') hideGames();
});
addEventListener('keyup', (e) => { keys[e.code] = false; });
function teacherSkip() { const t = state.cur > 0 && !missions[state.cur].done ? state.cur : firstUnsolved(); if (t > 0) missions[t].skip(); else toast('כל התחנות כבר נפתרו'); }
function resetGame() { log({ t: 'reset' }); const s = renderer.xr.getSession && renderer.xr.getSession(); if (s) s.end().catch(() => {}); setTimeout(() => location.reload(), s ? 300 : 0); }
function desktopInput(dt) {
  camera.rotation.set(look.pitch, look.yaw, 0);
  let fx = 0, fz = 0;
  if (keys.KeyW || keys.ArrowUp) fz += 1; if (keys.KeyS || keys.ArrowDown) fz -= 1; if (keys.KeyA || keys.ArrowLeft) fx -= 1; if (keys.KeyD || keys.ArrowRight) fx += 1;
  if (fx || fz) { glide = null; const sp = 3.2 * dt; const sy = Math.sin(look.yaw), cy = Math.cos(look.yaw); rig.position.x += (-sy * fz + cy * fx) * sp; rig.position.z += (-cy * fz - sy * fx) * sp; }
  if (glide) { const dx = glide.x - rig.position.x, dz = glide.z - rig.position.z, d = Math.hypot(dx, dz); if (d < 0.05) glide = null; else { const s = Math.min(d, 5 * dt); rig.position.x += dx / d * s; rig.position.z += dz / d * s; } }
  rig.position.x = clamp(rig.position.x, BOUNDS.x0, BOUNDS.x1); rig.position.z = clamp(rig.position.z, BOUNDS.z0, BOUNDS.z1);
}
// XR controllers
const ctrls = [];
const rayGeo = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, 0, -1)]);
const marker = new THREE.Mesh(new THREE.RingGeometry(0.22, 0.32, 6).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0x22d3ee, transparent: true, opacity: 0.9, depthTest: false })); marker.visible = false; marker.renderOrder = 5; scene.add(marker);
for (let i = 0; i < 2; i++) {
  const c = renderer.xr.getController(i);
  const line = new THREE.Line(rayGeo, new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.75 })); line.scale.z = 5; c.add(line); c.userData.line = line;
  const tip = new THREE.Mesh(new THREE.SphereGeometry(0.02, 10, 8), new THREE.MeshBasicMaterial({ color: 0xf472b6 })); c.add(tip);
  c.addEventListener('connected', (e) => { c.userData.src = e.data; line.visible = e.data.targetRayMode !== 'gaze'; });
  c.addEventListener('disconnected', () => { c.userData.src = null; });
  c.addEventListener('selectstart', () => { initAudio(); activate(xrCast(c)); });
  rig.add(c); ctrls.push(c);
  const grip = renderer.xr.getControllerGrip(i);
  add(grip, GEO.box, lam(0x2b3361), 0, 0, 0.03).scale.set(0.05, 0.035, 0.12); rig.add(grip);
}
function xrCast(c) { _m4.identity().extractRotation(c.matrixWorld); ray.ray.origin.setFromMatrixPosition(c.matrixWorld); ray.ray.direction.set(0, 0, -1).applyMatrix4(_m4); return castFirst(); }
function haptic(v, ms) { for (const c of ctrls) { const g = c.userData.src && c.userData.src.gamepad; const h = g && g.hapticActuators && g.hapticActuators[0]; if (h && h.pulse) h.pulse(v, ms); } }
const loco = { snap: true };
function xrInput(dt) {
  let mk = false;
  for (const c of ctrls) {
    const s = c.userData.src; if (!s) continue;
    const h = xrCast(c); const o = h && h.obj ? h.obj : null;
    if (o !== c.userData.hover) { setHover(c.userData.hover, false); setHover(o, true); c.userData.hover = o; }
    c.userData.line.scale.z = h ? h.distance : 5; c.userData.line.material.color.set(o ? 0xf2b53a : 0xffffff);
    if (h && h.ground) { marker.position.set(h.point.x, 0.04, h.point.z); mk = true; }
    if (!s.gamepad) continue; const ax = s.gamepad.axes, b = s.gamepad.buttons;
    const x = ax.length >= 4 ? ax[2] : ax[0] || 0, y = ax.length >= 4 ? ax[3] : ax[1] || 0;
    if (s.handedness === 'right') { if (Math.abs(x) > 0.7 && loco.snap) { snapTurn(x > 0 ? -Math.PI / 6 : Math.PI / 6); loco.snap = false; } if (Math.abs(x) < 0.3) loco.snap = true; }
    else if (Math.abs(y) > 0.25 || Math.abs(x) > 0.25) { camera.getWorldDirection(_v2); _v2.y = 0; _v2.normalize(); const rx = -_v2.z, rz = _v2.x; rig.position.x += (_v2.x * -y + rx * x) * 1.6 * dt; rig.position.z += (_v2.z * -y + rz * x) * 1.6 * dt; }
    const A = b[4] && b[4].pressed, B = b[5] && b[5].pressed;
    if (A && !c.userData.A) nextStation(); if (B && !c.userData.B) prevStation(); c.userData.A = A; c.userData.B = B;
  }
  marker.visible = mk;
}
function snapTurn(rad) { headWorld(_v1); rig.rotation.y += rad; rig.updateMatrixWorld(true); headWorld(_v3); rig.position.x += _v1.x - _v3.x; rig.position.z += _v1.z - _v3.z; }

// ---------------------------------------------------------------- main loop
function step(dt) {
  state.time += dt;
  if (renderer.xr.isPresenting) xrInput(dt); else desktopInput(dt);
  updateCurrent();
  for (let i = 1; i <= NST; i++) missions[i].update && missions[i].update(dt);
  for (let i = tweens.length - 1; i >= 0; i--) { const t = tweens[i]; t.t += dt; const p = Math.min(1, t.t / t.dur); t.fn(p); if (p >= 1) { tweens.splice(i, 1); t.done && t.done(); } }
  const T = state.time;
  for (const d of drones) { const u = d.userData; u.a += u.s * dt; d.position.set(Math.sin(u.a) * u.r, u.h + Math.sin(T * 2 + u.a) * 0.3, -25 + Math.cos(u.a) * u.r); d.rotation.y = u.a + Math.PI / 2; }
  for (const s of spinners) s.rotation.z += dt * 0.8;
  lamps.forEach((l, i) => l.material.color.setHSL(0.52 + Math.sin(T * 0.6 + i * 0.4) * 0.04, 0.9, 0.75));
  for (let k = 0; k <= NST; k++) if (pads[k]) pads[k].material.opacity = 0.55 + Math.sin(T * 3 + k) * 0.25;
  updateFinale(dt);
  if (fade.v > 0) { fade.v = Math.max(0, fade.v - dt * 3); fade.m.material.opacity = fade.v * 0.9; } fade.m.visible = fade.v > 0;
}
const clock = new THREE.Clock(); let fpsN = 0, fpsT = 0; state.fps = 0;
renderer.setAnimationLoop(() => {
  const dt = Math.min(clock.getDelta(), 0.05);
  step(dt);
  fpsN++; fpsT += dt; if (fpsT > 1) { state.fps = Math.round(fpsN / fpsT); fpsN = 0; fpsT = 0; }
  renderer.render(scene, camera);
});
addEventListener('resize', () => { camera.fov = innerWidth < innerHeight ? 92 : 72; camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); renderer.setSize(innerWidth, innerHeight); });

// ---------------------------------------------------------------- boot
function startPlay() { initAudio(); state.mode = 'play'; $('#start').hidden = true; $('#hud').hidden = false; syncCard(); updateHud(); log({ t: 'start' }); }
async function enterVR() {
  initAudio();
  try { const s = await navigator.xr.requestSession('immersive-vr', { optionalFeatures: ['local-floor', 'bounded-floor', 'hand-tracking'] }); await renderer.xr.setSession(s); }
  catch (e) { $('#status').textContent = 'לא הצלחנו להיכנס ל-VR: ' + e.message; }
}
renderer.xr.addEventListener('sessionstart', () => { startPlay(); camera.rotation.set(0, 0, 0); setTimeout(() => { const c = state.cur; if (c >= 0) goStation(c); else teleportTo(START.x, START.z, START.yaw); }, 300); });
renderer.xr.addEventListener('sessionend', () => { camera.rotation.set(look.pitch, look.yaw, 0); rig.rotation.set(0, 0, 0); });
// screen position of a 3D object (used by the automated click tests: real mouse clicks land there)
function screenOf(obj) { obj.updateWorldMatrix(true, false); const v = new THREE.Vector3(); obj.getWorldPosition(v); v.project(camera); return { x: (v.x + 1) / 2 * innerWidth, y: (1 - v.y) / 2 * innerHeight, z: v.z }; }
async function boot() {
  try { await Promise.all([document.fonts.load('700 40px Rubik', 'אבג'), document.fonts.load('500 40px Rubik', 'אבג'), IMG.cs.decode().catch(() => {}), IMG.tk.decode().catch(() => {})]); } catch (e) {}
  for (const p of panels) p.draw(); // redraw every canvas now that the Hebrew font and logos are surely loaded
  for (let i = 1; i <= NST; i++) blocker(missions[i].board.mesh);
  blocker(titleB.mesh); blocker(howB.mesh); blocker(fin.cert.mesh); blocker(missions[2].scr.mesh); blocker(missions[5].pad.mesh); blocker(missions[7].brain.mesh); blocker(missions[3].strip.mesh); blocker(missions[4].rule.mesh); blocker(missions[6].ask.mesh); blocker(missions[8].wall.mesh);
  finaleRefresh(); teleportTo(START.x, START.z, START.yaw, START.pitch); updateHud();
  $('#btnScreen').onclick = startPlay;
  if (innerWidth >= 900) $('#mcard').classList.add('small');
  $('#mToggle').onclick = () => $('#mcard').classList.toggle('small');
  $('#mGames').onclick = () => showGames();
  $('#gClose').onclick = () => hideGames();
  $('#gfClose').onclick = () => closeGameFrame();
  $('#gframe').addEventListener('click', (e) => { if (e.target.id === 'gframe') closeGameFrame(); });
  $('#gDone').onclick = () => { initAudio(); missions[8].played_('manual'); };
  document.querySelectorAll('#games a[data-game]').forEach((a) => a.addEventListener('click', (e) => {
    initAudio();
    const g = GAMES.find((x) => x.id === a.dataset.game);
    if (g && g.embed && !e.ctrlKey && !e.metaKey && !e.shiftKey) { e.preventDefault(); openGameFrame(g); }
    missions[8].played_(a.dataset.game);
  }));
  $('#bNext').onclick = () => nextStation();
  $('#bHelp').onclick = () => { $('#helpCard').hidden = !$('#helpCard').hidden; };
  $('#bSnd').onclick = () => { state.sound = !state.sound; initAudio(); if (audio.master) audio.master.gain.value = state.sound ? 0.5 : 0; $('#bSnd').textContent = state.sound ? '🔊' : '🔇'; };
  if (navigator.xr && await navigator.xr.isSessionSupported('immersive-vr').catch(() => false)) { const b = $('#btnVR'); b.hidden = false; b.onclick = enterVR; }
  $('#loading').hidden = true; $('#start').hidden = false; state.mode = 'start';
  if (Q.has('autostart')) startPlay();
  window.__game = { state, missions, fin, showGames, hideGames, openGameFrame, closeGameFrame, GAMES, step, goStation, teleportTo, teacherSkip, nextStation, look, camera, renderer, scene, rig, screenOf, MAPS3, ARENAS, DBG, startFinale, render: () => renderer.render(scene, camera), titleB, mapBoard };
}
boot();
