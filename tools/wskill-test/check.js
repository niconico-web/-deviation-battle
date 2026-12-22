const { WS, simulate } = require('./harness.js'); const path = '/home/claude/sb/SchoolBattle/client/js/';
['wskill-data-0.js','wskill-data-1.js','wskill-data-2.js','wskill-data-3.js','wskill-data-4.js','wskill-data-5.js','wskill-data-6.js'].forEach(f => require(path + f));
const TAGS = ['fire','ice','thunder','poison','dark','holy','power','guard','magic','speed','heal','luck'];
const FINES = {}; Object.keys(WS.FINE_C).forEach(f => { const t = f.split('_')[0]; (FINES[t] = FINES[t] || []).push(f); });
const expect = new Set();
TAGS.forEach(t => FINES[t].forEach(f => expect.add('m_' + f)));
TAGS.forEach(t => { const a = FINES[t]; for (let i = 0; i < 3; i++) for (let j = i + 1; j < 3; j++) expect.add('p_' + a[i] + '_' + a[j]); });
TAGS.forEach(a => TAGS.forEach(b => { if (a !== b) expect.add('d_' + a + '_' + b); }));
['t_fire_ice_thunder','t_dark_holy_magic','t_power_guard_heal','t_speed_luck_magic','t_fire_poison_dark','t_holy_heal_guard','prism'].forEach(x => expect.add(x));
const have = new Set(WS.list().map(s => s.id));
console.log('defined', have.size, 'expected', expect.size);
console.log('missing', [...expect].filter(x => !have.has(x)));
console.log('extra', [...have].filter(x => !expect.has(x)));
// 名前の重複
const names = {}; WS.list().forEach(s => { (names[s.name] = names[s.name] || []).push(s.id); }); Object.keys(names).forEach(n => { if (names[n].length > 1) console.log('DUP NAME', n, names[n]); });
// 未知のkind/glyph/style
const Gl = require(path + 'wskill-gfx.js').GL; const KNOWN = Object.keys(WS.PR);
WS.list().forEach(s => { s.steps.forEach(p => { if (!KNOWN.includes(p.k)) console.log('UNKNOWN k', s.id, p.k); ['g', 'tg', 'sg'].forEach(key => { if (p[key] && !Gl[p[key]]) console.log('UNKNOWN glyph', s.id, p[key]); }); if (p.style === undefined) return; }); });
const FIELD = ['rune','flame','frost','bubble','thorn','star','volt','void','petal','sand','gold','skull','eye','leaf','gear','feather','crystal','note','clover','moon','heart','wing','shield','card','dice'];
WS.list().forEach(s => s.steps.forEach(p => { if ((p.k === 'field' || p.k === 'trail') && p.style && !FIELD.includes(p.style)) console.log('UNKNOWN field style', s.id, p.style); }));
// 署名の類似度
const bk = (v, s) => v == null ? '' : Math.round(v / s); const sig = p => [p.k, p.style || '', p.lay || '', p.mv || '', p.form || '', p.area || '', p.g || '', p.sides || '', p.kind || '', p.to || '', p.around || '', p.n || '', p.from || '', bk(p.sweep, 1), bk(p.spread, 1), bk(p.r || p.len, 120), bk(p.w, 40), p.at || '', p.pil ? 'pil' : ''].join('|');
const S = WS.list().map(s => ({ id: s.id, set: new Set(s.steps.map(sig)), kinds: s.steps.map(p => p.k).join(',') }));
let flagged = 0; const pairs = [];
for (let i = 0; i < S.length; i++) for (let j = i + 1; j < S.length; j++) { const a = S[i].set, b = S[j].set; let inter = 0; a.forEach(x => { if (b.has(x)) inter++; }); const jac = inter / (a.size + b.size - inter); if (jac >= 0.5 || inter >= 3) pairs.push([jac.toFixed(2), inter, S[i].id, S[j].id]); }
pairs.sort((x, y) => y[0] - x[0]); console.log('similar pairs', pairs.length); pairs.slice(0, 30).forEach(p => console.log(' ', p.join(' ')));
// 同じ最初の部品＋同じ色＋同じ図形
const firstSig = {}; WS.list().forEach(s => { const k = sig(s.steps.find(p => p.k !== 'screen') || s.steps[0]); (firstSig[k] = firstSig[k] || []).push(s.id); }); Object.keys(firstSig).forEach(k => { if (firstSig[k].length > 1) console.log('SAME FIRST', k, firstSig[k].join(' ')); });
