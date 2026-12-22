const { WS, simulate, createCanvas } = require('./harness.js'); const fs = require('fs'); const path = '/home/claude/sb/SchoolBattle/client/js/';
['wskill-data-0.js','wskill-data-1.js','wskill-data-2.js','wskill-data-3.js','wskill-data-4.js','wskill-data-5.js','wskill-data-6.js','wskill-cal.js'].forEach(f => require(path + f));
const list = WS.list(); const COLS = 5, ROWS = 4, CW = 320, CH = 208, per = COLS * ROWS; let sheet, sc, n = 0;
const energy = cv => { const d = cv.getContext('2d').getImageData(0, 0, cv.width, cv.height).data; let s = 0; for (let i = 0; i < d.length; i += 16) s += d[i] + d[i + 1] + d[i + 2]; return s; };
list.forEach((sk, i) => {
  const caps = [0.5, 0.9, 1.4, 2.0, 2.8]; const r = simulate(sk, { dur: 3, caps: caps, seed: 7, n: 8 }); let best = null, be = -1;
  caps.forEach(c => { const f = r.frames[c]; if (!f) return; const e = energy(f); if (e > be) { be = e; best = f; } });
  const k = i % per; if (k === 0) { sheet = createCanvas(COLS * CW, ROWS * CH); sc = sheet.getContext('2d'); sc.fillStyle = '#000'; sc.fillRect(0, 0, COLS * CW, ROWS * CH); }
  const c = k % COLS, rw = Math.floor(k / COLS); sc.drawImage(best, 0, 0, 400, 260, c * CW, rw * CH, CW, CH); sc.fillStyle = '#fff'; sc.font = '12px sans-serif'; sc.fillText(sk.id, c * CW + 5, rw * CH + 13);
  if (k === per - 1 || i === list.length - 1) fs.writeFileSync('peak_' + (n++) + '.png', sheet.toBuffer('image/png'));
});
console.log('sheets', n);
