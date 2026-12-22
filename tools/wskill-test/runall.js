const { WS, simulate, createCanvas } = require('./harness.js');
const fs = require('fs'); const path = '/home/claude/sb/SchoolBattle/client/js/';
const files = process.argv[2] ? process.argv[2].split(',') : ['wskill-data-0.js', 'wskill-data-1.js'];
files.forEach(f => require(path + f));
const only = process.argv[3] ? new RegExp(process.argv[3]) : null;
const warns = []; const ow = console.warn; console.warn = (...a) => warns.push(a.map(String).join(' ').slice(0, 200));
const list = WS.list().filter(s => !only || only.test(s.id));
const COLS = 4, CW = 400, CH = 260, per = 12; let sheets = 0; let sheet = null, sc = null;
const rows = [];
list.forEach((sk, i) => {
  const r = simulate(sk, { dur: 8, caps: [0.8, 1.7], seed: 5, n: 8 });
  rows.push([sk.id, sk.name, r.dmg.total.toFixed(0), r.dmg.hits, r.maxEnts, r.maxParts, r.lastBusy ? 'BUSY' : '']);
  const k = i % per; if (k === 0) { sheet = createCanvas(COLS * CW, 3 * CH); sc = sheet.getContext('2d'); sc.fillStyle = '#000'; sc.fillRect(0, 0, COLS * CW, 3 * CH); }
  const c = k % COLS, rw = Math.floor(k / COLS); sc.drawImage(r.frames[1.7], c * CW, rw * CH); sc.fillStyle = '#fff'; sc.font = '13px sans-serif'; sc.fillText(sk.id, c * CW + 6, rw * CH + 14);
  if (k === per - 1 || i === list.length - 1) { fs.writeFileSync('sheet_' + (sheets++) + '.png', sheet.toBuffer('image/png')); }
});
console.warn = ow;
console.log('skills', list.length, 'warnings', warns.length); warns.slice(0, 10).forEach(w => console.log(' W', w));
rows.forEach(r => console.log(r.join(' | ')));
