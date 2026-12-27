const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const vm = require('vm');
function load(f) { const ctx = { window: {} }; vm.runInNewContext(fs.readFileSync(__dirname + '/../client/js/' + f, 'utf8'), ctx); return ctx.window; }
const M = load('maze.js').SBMaze;
const S = load('stage-data.js').STAGE_DATA.STAGES;
const targets = S.filter(s => s.raid || !(s.pvp || s.rank || s.corridor || s.rush || s.ambush || s.quest || s.xmas || s.bossOnly));
test('ダンジョンを使う全ステージに専用のダンジョンがある', () => { assert.deepEqual(targets.filter(s => !M.LIST[s.id]).map(s => s.id), []); });
test('名前と、区間の組み合わせが重ならない', () => {
    const all = targets.map(s => M.themeOf(s.id));
    assert.equal(new Set(all.map(t => t.name)).size, all.length);
    assert.equal(new Set(all.map(t => t.parts.map(p => p[0] + (p[3] || '')).join() + t.mod)).size, all.length);
});
test('渡る区間の足場は、いつでもとなりとつながっている', () => {
    for (let seed = 0; seed < 20; seed++) for (const s of targets) for (const sec of M.gen(seed, s.id, !!s.raid).secs.filter(q => q.type === 'cross')) for (let t = 0; t < 12; t += 0.5) {
        const p = M.platforms(sec, t);
        for (let i = 1; i < p.length; i++) { const a = p[i - 1], b = p[i]; assert.ok(b.x <= a.x + a.w); assert.ok(Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y) > 40, s.id); }
    }
});
test('門は、突破した区間だけ開く', () => { const m = M.gen(1, 'meadow', false), x = m.secs[0].x1; assert.ok(M.hit(M.walls(m, 0), x, 500)); assert.ok(!M.hit(M.walls(m, 1), x, 500)); });
