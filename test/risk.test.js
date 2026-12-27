const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const vm = require('vm');
function setup(coins) {
    const store = { player: JSON.stringify({ id: 1, coins }) };
    const ctx = { window: {}, localStorage: { getItem: k => store[k] || null, setItem: (k, v) => { store[k] = String(v); } } };
    vm.runInNewContext(fs.readFileSync(__dirname + '/../client/js/risk.js', 'utf8'), ctx);
    return { R: ctx.window.SBRisk, coins: () => JSON.parse(store.player).coins };
}
test('勝てば全額戻る', () => { const { R, coins } = setup(6000); R.begin('a', 5000, 1); assert.equal(coins(), 1000); R.settle(true, 1); assert.equal(coins(), 6000); });
test('負けると半分奪われ、リベンジで取り返す', () => {
    const { R, coins } = setup(3000); R.begin('a', 3000, 1); R.settle(false); assert.equal(coins(), 1500); assert.equal(R.stolen('a').coins, 1500);
    R.begin('a', 0, 1); assert.equal(R.settle(true, 1).recovered, 1500); assert.equal(coins(), 3000);
});
test('取り返す前にまた負けると消える', () => { const { R, coins } = setup(1000); R.begin('a', 1000, 1); R.settle(false); R.begin('a', 0, 1); R.settle(false); assert.equal(R.stolen('a'), null); assert.equal(coins(), 500); });
test('低い難易度では取り返せない', () => { const { R } = setup(1000); R.begin('a', 1000, 2); R.settle(false); R.begin('a', 0, 0); assert.equal(R.settle(true, 0).recovered, 0); assert.equal(R.stolen('a').coins, 500); });
test('途中退出は次の出撃で敗北になる', () => { const { R, coins } = setup(1000); R.begin('a', 1000, 1); R.begin('b', 0, 1); assert.equal(coins(), 500); assert.equal(R.stolen('a').coins, 500); });
test('二重に精算されない', () => { const { R, coins } = setup(1000); R.begin('a', 1000, 1); R.settle(true, 1); assert.equal(R.settle(false), null); assert.equal(coins(), 1000); });
