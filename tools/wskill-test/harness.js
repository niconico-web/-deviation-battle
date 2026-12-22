// 武器スキルのテスト環境：敵を並べて、スキルを動かし、数フレームを画像にする
const { createCanvas } = require('@napi-rs/canvas');
const path = '/home/claude/sb/SchoolBattle/client/js/';
globalThis.window = globalThis;
globalThis.document = { createElement: () => createCanvas(64, 64) };
const Gfx = require(path + 'wskill-gfx.js'); Gfx.setCanvasFactory((w, h) => createCanvas(w, h));
const WS = require(path + 'wskill.js');
function mulberry(a) { return function () { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
function makeWorld(seed, nFoes) {
  const rng = mulberry(seed || 1);
  const me = { x: 600, y: 400, r: 15, ang: 0, hp: 100, maxHp: 100 };
  const foes = []; const W = { w: 1400, h: 900 };
  const dmg = { total: 0, byFoe: new Map(), hits: 0, heal: 0 };
  const n = nFoes == null ? 8 : nFoes;
  for (let i = 0; i < n; i++) { const a = (rng() < 0.6 ? (rng() - 0.5) * 2.2 : rng() * Math.PI * 2), d = 100 + rng() * 240; foes.push({ id: i, x: me.x + Math.cos(a) * d, y: me.y + Math.sin(a) * d, r: 20 + rng() * 8, hp: 1e9, st: {}, act: true }); }
  const host = {
    me: () => me, foes: () => foes.filter(e => e.hp > 0),
    hit: (e, m, kb, fin) => { dmg.total += m; dmg.hits++; dmg.byFoe.set(e.id, (dmg.byFoe.get(e.id) || 0) + m); return { dmg: m }; },
    status: () => {}, shake: () => {}, stop: () => {}, heal: (f) => { dmg.heal += f; }, guard: () => {}, haste: () => {}, power: () => {},
    move: (x, y) => { me.x = Math.max(20, Math.min(W.w - 20, x)); me.y = Math.max(20, Math.min(W.h - 20, y)); },
    push: (e, dx, dy) => { e.x += dx; e.y += dy; }, world: () => W, view: () => ({ x: me.x - 400, y: me.y - 260, w: 800, h: 520 }),
  };
  return { me, foes, host, dmg };
}
function simulate(sk, o) {
  o = o || {}; const w = makeWorld(o.seed, o.n); WS.clear(); WS.bind(w.host); WS.E.t = 0; WS.E.tim.length = 0;
  w.me.ang = o.ang || 0; WS.cast(sk, { mul: 1 }); const frames = {}; const dt = 1 / 60; let maxEnts = 0, maxParts = 0; let t = 0;
  const caps = (o.caps || []).slice();
  for (let i = 0; i < (o.dur || 9) * 60; i++) { WS.update(dt); t += dt; maxEnts = Math.max(maxEnts, WS.E.ents.length); maxParts = Math.max(maxParts, WS.E.parts.length);
    if (caps.length && t >= caps[0]) { frames[caps[0]] = snapshot(w); caps.shift(); } }
  return { w, dmg: w.dmg, maxEnts, maxParts, frames, lastBusy: WS.busy() };
}
function snapshot(w, W, H) {
  W = W || 400; H = H || 260; const cv = createCanvas(W, H), c = cv.getContext('2d'); c.fillStyle = '#0c1018'; c.fillRect(0, 0, W, H);
  c.save(); c.scale(W / 800, H / 520); c.translate(-(w.me.x - 400), -(w.me.y - 260));
  c.strokeStyle = 'rgba(255,255,255,0.05)'; c.lineWidth = 1; for (let x = Math.floor((w.me.x - 400) / 80) * 80; x < w.me.x + 400; x += 80) { c.beginPath(); c.moveTo(x, w.me.y - 260); c.lineTo(x, w.me.y + 260); c.stroke(); } for (let y = Math.floor((w.me.y - 260) / 80) * 80; y < w.me.y + 260; y += 80) { c.beginPath(); c.moveTo(w.me.x - 400, y); c.lineTo(w.me.x + 400, y); c.stroke(); }
  w.foes.forEach(e => { c.fillStyle = '#6a2a3a'; c.beginPath(); c.arc(e.x, e.y, e.r, 0, 7); c.fill(); c.strokeStyle = '#ff8aa0'; c.lineWidth = 2; c.stroke(); });
  c.fillStyle = '#2a6aff'; c.beginPath(); c.arc(w.me.x, w.me.y, 15, 0, 7); c.fill(); c.strokeStyle = '#9fd0ff'; c.lineWidth = 2; c.stroke();
  WS.draw(c); c.restore(); return cv;
}
module.exports = { WS, Gfx, simulate, makeWorld, snapshot, createCanvas, mulberry };
