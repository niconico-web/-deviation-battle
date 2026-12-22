// 各スキルを、ランダムな敵配置で何度も動かし、「敵1体あたりの平均ダメージ」が BUDGET になるように補正値(cal)を出す
const { WS, simulate } = require('./harness.js'); const path = '/home/claude/sb/SchoolBattle/client/js/'; const fs = require('fs');
['wskill-data-0.js','wskill-data-1.js','wskill-data-2.js','wskill-data-3.js','wskill-data-4.js','wskill-data-5.js','wskill-data-6.js'].forEach(f => require(path + f));
const warns = []; const ow = console.warn; console.warn = (...a) => warns.push(a.join(' ').slice(0, 160));
const cal = {}, rep = []; const RUNS = 14;
WS.list().forEach(sk => {
  let sum = 0, maxEnts = 0, maxParts = 0, busyLeft = 0;
  for (let r = 0; r < RUNS; r++) { const res = simulate(sk, { dur: 9, seed: 100 + r, n: 6, ang: 0 }); sum += res.dmg.total / 6; maxEnts = Math.max(maxEnts, res.maxEnts); maxParts = Math.max(maxParts, res.maxParts); if (res.lastBusy) busyLeft++; }
  const mean = sum / RUNS; let f = WS.BUDGET / Math.max(0.5, mean); f = Math.max(0.35, Math.min(10, f)); cal[sk.id] = Math.round(f * 1000) / 1000; rep.push([sk.id, mean.toFixed(1), cal[sk.id], maxEnts, maxParts, busyLeft]);
});
console.warn = ow; console.log('warnings', warns.length, warns.slice(0, 5));
rep.sort((a, b) => a[2] - b[2]); console.log('lowest cal (strong raw):', rep.slice(0, 6).map(x => x.join(':')).join('  ')); console.log('highest cal (weak raw):', rep.slice(-8).map(x => x.join(':')).join('  '));
console.log('max ents', Math.max(...rep.map(r => r[3])), 'max parts', Math.max(...rep.map(r => r[4])), 'still busy at 9s:', rep.filter(r => r[5] > 0).map(r => r[0]));
fs.writeFileSync(path + 'wskill-cal.js', "// 自動生成：各スキルの威力の補正値（vt/calib.js）。敵1体あたりの平均ダメージが WSkill.BUDGET になるように調整している\n(function (G) { if (G.WSkill) G.WSkill.setCal(" + JSON.stringify(cal) + "); })(typeof window !== 'undefined' ? window : globalThis);\n");
