// 帰らずの地：死ぬと袋が死体に残り、次の1回だけ取りに戻れる（4つのエリア）
window.SBNoReturn = (function () {
    'use strict';
    const read = k => { try { return JSON.parse(localStorage.getItem(k) || 'null'); } catch (e) { return null; } };
    const key = kind => 'sbCorpse:' + ((read('player') || {}).id) + ':' + kind;
    const post = (url, body) => fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }).then(r => r.json()).catch(() => null);
    return {
        save(kind, data) { try { localStorage.setItem(key(kind), JSON.stringify(data)); } catch (e) { /* 保存できない環境 */ } },
        take(kind) { const d = read(key(kind)); if (d) localStorage.removeItem(key(kind)); return d; },      // 回収のチャンスは1回だけ
        share(n, floor, coins) { post('/api/corpse', { pid: String((read('player') || {}).id), n: n, floor: floor, coins: coins }); },
        loot() { return post('/api/corpse/loot', { pid: String((read('player') || {}).id) }); }
    };
})();
