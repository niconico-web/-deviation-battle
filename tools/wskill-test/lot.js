const { WS } = require('./harness.js'); const path = '/home/claude/sb/SchoolBattle/client/js/';
['wskill-data-0.js','wskill-data-1.js','wskill-data-2.js','wskill-data-3.js','wskill-data-4.js','wskill-data-5.js','wskill-data-6.js','wskill-cal.js'].forEach(f => require(path + f));
globalThis.HW = { expOfMaterial: m => 1 }; const ATT = require(path + 'attune.js');
const FB = ATT.FINE_BY_TAG; const TO = ATT.TAG_ORDER; let bad = 0, tot = 0, minP = 1, sumP = 0;
function prof(f) { return { custom: true, rarity: 'mythic', inf: { f: f, n: 1 } }; }
WS.list().forEach(s => {
  const id = s.id, p = id.split('_'); let f = {};
  if (p[0] === 'm') f[id.slice(2)] = 3000;
  else if (p[0] === 'p') { const rest = id.slice(2); Object.keys(ATT.FINE).forEach(f1 => { if (rest.indexOf(f1 + '_') === 0) { const f2 = rest.slice(f1.length + 1); if (ATT.FINE[f2]) { f[f1] = 1500; f[f2] = 1500; } } }); }
  else if (p[0] === 'd') { f[FB[p[1]][0]] = 3000 * 0.65; f[FB[p[2]][0]] = 3000 * 0.35; }
  else if (p[0] === 't') p.slice(1).forEach(t => { f[FB[t][0]] = 1000; });
  else TO.forEach(t => { f[FB[t][0]] = 250; });
  const ws = ATT.weightsOf(prof(f)); tot++; const top = ws[0]; const mine = ws.find(o => o.id === id);
  if (top.id !== id) { bad++; if (bad <= 12) console.log('not top:', id, '→', top.id, top.p.toFixed(2), 'mine', mine.p.toFixed(2)); }
  minP = Math.min(minP, mine.p); sumP += mine.p;
});
console.log('checked', tot, 'not-top', bad, 'avg own prob', (sumP / tot).toFixed(2), 'min', minP.toFixed(2));
// 純粋な偏りの確率
const w = prof({ fire_blaze: 3000 }); console.log('pure blaze top3', ATT.weightsOf(w).slice(0, 3).map(o => o.id + ':' + o.p.toFixed(2)).join(' '));
const w2 = prof({ fire_blaze: 2000, ice_frost: 1000 }); console.log('fire2:ice1 top3', ATT.weightsOf(w2).slice(0, 3).map(o => o.id + ':' + o.p.toFixed(2)).join(' '));
// 抽選して保存
const w3 = prof({ thunder_clap: 3000 }); w3.rarity = 'mythic'; console.log('ensure', ATT.ensureSkill(w3), JSON.stringify(w3.wsk));
console.log(ATT.panelHtml(w3, String).length > 3000);
