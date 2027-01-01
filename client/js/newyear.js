// newyear.js ― 正月イベント（2027/1/1〜1/7）。このファイルだけで動く。
//  ・勉強時間を1分以上記録するたびに「お年玉」
//  ・限定ボス「年神」。倒すたびに追加の福袋
(function () {
    'use strict';
    const START = new Date(2027, 0, 1).getTime(), END = new Date(2027, 0, 8).getTime();
    const open = () => Date.now() >= START && Date.now() < END;
    const ID = 'newyear_toshigami', KEY = 'sbNewYear2027';
    const read = k => { try { return JSON.parse(localStorage.getItem(k) || 'null'); } catch (e) { return null; } };
    const me = () => read('player');

    const D = window.STAGE_DATA;
    if (D && open() && !D.STAGES.some(s => s.id === ID)) {
        const E = (name, icon, arch, color) => ({ name: name, icon: icon, arch: arch, color: color });
        D.STAGES.push({ id: ID, world: 9, soloOnly: true, bossOnly: true, anyChar: true, reqOverride: 1, power: { hp: 1.6, dmg: 1, spd: 1.05 },
            name: '正月限定　年神', icon: '🎍', ilvl: 20, bg: '#4a1420', bg2: '#2a0a12', desc: '1/7まで。初夢の社に降りた年神に挑む。倒すたびに福袋がもらえる。',
            enemies: [E('獅子舞', '🦁', 'chaser', '#d8362a'), E('門松兵', '🎍', 'tank', '#3f8a45'), E('羽根つき童', '🏸', 'ranged', '#f0b8c8')],
            boss: { name: '年神', icon: '🐐', color: '#ffcf4a', patterns: ['radial', 'volley', 'summon'] },
            drops: [], bossDrops: [], mats: { mob: [], elite: [], boss: [] } });
    }

    // コインと特殊アイテムを渡して、知らせる
    function give(title, coins, items) {
        const p = me(); if (!p) return;
        p.coins = (p.coins || 0) + coins; localStorage.setItem('player', JSON.stringify(p));
        const got = ['コイン +' + coins];
        if (window.HW) {
            const h = HW.load();
            Object.keys(items).forEach(k => { if (items[k] > 0 && HW.SPECIAL_ITEMS[k]) { HW.addItem(h, k, items[k]); got.push(HW.SPECIAL_ITEMS[k].name + ' ×' + items[k]); } });
            HW.save(h);
        }
        if (typeof syncPlayerToServer === 'function') syncPlayerToServer(true);
        if (typeof updateStatus === 'function') updateStatus(me());
        alert(title + '\n' + got.join('\n'));
    }

    // お年玉：勉強の記録が成功した（累計勉強時間が増えた）ときだけ渡す
    function hookStudy() {
        const original = window.applyStudyRewards;
        if (typeof original !== 'function') return;
        window.applyStudyRewards = function (seconds) {
            const before = (me() || {}).totalStudySeconds || 0;
            const result = original.apply(this, arguments);
            if (open() && ((me() || {}).totalStudySeconds || 0) > before) {
                const min = Math.floor(seconds / 60);
                give('🧧 お年玉！', Math.min(3000, min * 30), { reroll: Math.floor(min / 30), rarity: Math.floor(min / 60) });
            }
            return result;
        };
    }

    // ボスを倒した回数ぶんの福袋（町に戻ったときに受け取る）
    function claim() {
        if (!window.HW || !me()) return;
        const wins = ((HW.load().cleared || {})[ID]) | 0, key = KEY + ':' + me().id, done = (read(key) | 0);
        if (wins <= done) return;
        localStorage.setItem(key, String(wins));
        const n = wins - done, first = done === 0 ? 1 : 0;
        give('🎍 年神の福袋！', 500 * n + 2000 * first, { reroll: n, slot: first, rarity: first });
    }

    function banner() {
        const b = document.createElement('button');
        b.textContent = '🎍 正月限定ボス「年神」（1/7まで）';
        b.style.cssText = 'position:fixed;right:12px;bottom:76px;z-index:900;padding:10px 16px;border:2px solid #ffcf4a;border-radius:999px;background:#a81e2a;color:#fff;font-weight:bold;cursor:pointer';
        b.onclick = () => {
            if (!confirm('年神に挑みます。勉強するとお年玉ももらえます。出発しますか？')) return;
            localStorage.setItem('sbStageLaunch', JSON.stringify({ stageId: ID, mode: 'solo', roomId: null, diff: 0, at: Date.now() }));
            location.href = 'lesson.html';
        };
        document.body.appendChild(b);
    }

    if (!/lesson\.html/.test(location.pathname)) {
        const init = () => { if (open()) { hookStudy(); banner(); } setTimeout(claim, 800); };
        if (document.readyState === 'complete') init(); else window.addEventListener('load', init);
    }
})();
