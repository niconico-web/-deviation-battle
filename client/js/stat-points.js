// stat-points.js ― レベルアップで手に入る「ステータスポイント」を、自由にステータスへ振るしくみ
//
//  ・勉強では、ステータスは直接上がらない（経験値だけ増える）。レベルが上がるたびにポイントを手に入れて、好きなステータスに振る
//  ・Lv L → L+1 のポイント ＝ そのレベルに上がるのにかかった経験値（xpToNextLevel(L)）× STAT_POINT_RATE（0.4）
//        例：Lv1→2 は 20pt、Lv50→51 は 1,000pt、Lv99→100 は 1,980pt（Lv100までの合計 99,000pt）
//  ・Lv100が上限。それ以降は経験値が PLUS_STEP_XP（5000）たまるごとに「+1」（Lv100 +N）。+1ごとに 1,000pt
//  ・すでに育っているキャラには、あとから遡ってポイントはあげない（今までの勉強で、ステータスはもう上がっているため）。
//    これから上がるレベルぶんから、ポイントがもらえる
//  ・ポイントの記録は、プレイヤーごとに別のキー（sbStatPts:<id>）に保存する（buildPlayerが知らない項目を捨ててしまうため）
(function () {
    'use strict';
    const RATE = 0.4, PLUS_POINTS = 0, EXT_PER_STEP = 5;      // Lv100以降の1ステップ（経験値 PLUS_STEP_XP）につき、ステータスポイントは増えず、Extendポイントが5
    const EXT_UNLOCK_LV = 100;      // Extendは、Lv100になってから使える。ポイントも、Lv100になってから「改めて」もらい始める
    const KEYS = ['maxHp', 'atk', 'def', 'speed', 'special'];
    const LABEL = { maxHp: 'HP', atk: '攻撃', def: '防御', speed: '素早さ', special: '特殊', dex: '技量' };
    const cache = {};

    const cap = () => (typeof LEVEL_CAP === 'number' ? LEVEL_CAP : 100);
    const lvCost = (L) => (typeof xpToNextLevel === 'function' ? xpToNextLevel(L) : Math.max(40, L * 50));
    const pointsForLevel = (L) => Math.max(1, Math.round(lvCost(L) * RATE));
    // スタンダードキャラとシーズンキャラは同じIDなので、記録は必ず分ける。
    // MIRROR は端末の連携（同期）で運ぶための固定キー。中の id が合うときだけ使う
    const MIRROR = { standard: 'sbStatPts', season: 'sbStatPtsSeason' };
    function season() { try { return JSON.parse(localStorage.getItem('sbSeason') || 'null') || {}; } catch (e) { return {}; } }
    const modeOf = () => (season().active === 'season' ? 'season' : 'standard');
    const idOf = (p) => (p && p.id ? String(p.id) : 'anon');
    const keyOf = (p, mode) => 'sbStatPts:' + idOf(p) + (mode === 'season' ? '~s' : '');
    const read = (k) => { try { return JSON.parse(localStorage.getItem(k) || 'null'); } catch (e) { return null; } };
    function load(p, mode) {
        mode = mode || modeOf();
        const k = keyOf(p, mode); if (cache[k]) return cache[k];
        const m = read(MIRROR[mode]);
        let r = m && m.id === idOf(p) ? m : read(k);
        if (r && mode === 'season' && r.sid && r.sid !== season().seasonId) r = null;      // 前のシーズンのキャラの記録は使わない
        return r ? (cache[k] = r) : null;
    }
    function save(p, r, mode) {
        mode = mode || modeOf();
        r.id = idOf(p); if (mode === 'season') r.sid = season().seasonId;
        cache[keyOf(p, mode)] = r;
        try { const v = JSON.stringify(r); localStorage.setItem(keyOf(p, mode), v); localStorage.setItem(MIRROR[mode], v); } catch (e) { /* 保存できなくても、今回の画面では使える */ }
    }
    // 以前は2体が同じ記録を使っていたため、シーズンキャラがポイントをもらえなかった。もらえなかった分をまとめて渡す
    function firstSeasonRecord(p, lv, plus) {
        const s = season(), old = load(p, 'standard');
        let std = null; try { std = JSON.parse(s.slots.standard.player); } catch (e) { std = null; }
        if (!std) return old ? Object.assign({}, old) : null;      // スタンダードがいない：今までの記録はシーズンキャラのもの
        const stdLv = typeof calcLevel === 'function' ? calcLevel(std.xp || 0) : (std.level || 1);
        const seen = old ? (old.hi || old.lv) : 0;                 // seen > stdLv なら、その差の分はもう受け取っている
        let pt = 0; for (let L = 1; L < lv; L++) if (L < stdLv || L >= seen) pt += pointsForLevel(L);
        return { lv: lv, plus: plus, pt: pt, spent: 0, ept: EXT_PER_STEP * plus, ext: {}, extInit: 1, extV2: 1 };
    }
    function levelOf(p) { return typeof calcLevel === 'function' ? calcLevel(p.xp || 0) : (p.level || 1); }
    function plusOf(p) { return typeof calcPlus === 'function' ? calcPlus(p.xp || 0) : 0; }

    // 今のレベル・「+」に対して、まだもらっていないポイントを足す。返り値＝今回もらったポイント
    function sync(p) {
        if (!p) return 0;
        const lv = levelOf(p), plus = plusOf(p); let r = load(p);
        if (!r && modeOf() === 'season') { r = firstSeasonRecord(p, lv, plus); if (r) { save(p, r); if (r.pt > 0) { notify(r.pt, r.pt, 0); refreshBtn(p); } } }
        if (r && modeOf() === 'standard' && r.lv > lv) { r.hi = Math.max(r.hi || 0, r.lv); r.lv = lv; save(p, r); }      // シーズンキャラのレベルが混ざった記録を直す
        if (!r) { save(p, { lv: lv, plus: plus, pt: 0, spent: 0, ept: EXT_PER_STEP * plus, ext: {}, extInit: 1, extV2: 1 }); return 0; }      // 初めて見たキャラ：ステータスポイントは今のレベルを起点にする（遡ってはあげない）。Extendは新しい機能なので、これまでのレベル分もあげる
        if (!r.extV2) { const spent = Object.keys(r.ext || {}).reduce((a, k) => a + (r.ext[k] | 0), 0); r.ept = Math.max(0, EXT_PER_STEP * plus - spent); r.ext = r.ext || {}; r.extInit = 1; r.extV2 = 1; r.plus = plus; save(p, r); }      // 以前の方式（レベルごと）から切り替え：Lv100からの分だけにそろえる
        let gain = 0, eg = 0;
        for (let L = r.lv; L < lv; L++) gain += pointsForLevel(L);
        if (plus > r.plus) eg = (plus - r.plus) * EXT_PER_STEP;      // Lv100になってからの経験値の分だけ、Extendポイント
        if (plus > r.plus) gain += (plus - r.plus) * PLUS_POINTS;
        if (lv > r.lv || plus > r.plus || gain) { r.lv = Math.max(r.lv, lv); r.plus = Math.max(r.plus, plus); r.pt += gain; r.ept = (r.ept || 0) + eg; save(p, r); }
        if (gain > 0) { notify(gain, r.pt, extUnlocked(p) ? eg : 0); refreshBtn(p); }
        if (extUnlocked(p) && !r.extOpen) { r.extOpen = 1; save(p, r); try { notifyText('🧩 Extend が解放された！ これから、経験値がたまるごとにExtendポイントがもらえます'); } catch (e) { /* 通知できなくても続行 */ } refreshBtn(p); }
        return gain;
    }
    const points = (p) => { const r = p && load(p); return r ? r.pt : 0; };
    const extUnlocked = (p) => !!p && levelOf(p) >= EXT_UNLOCK_LV;
    const epoints = (p) => { const r = p && load(p); return r ? (r.ept | 0) : 0; };      // たまっているポイント（Lv100になるまでは振れない）
    // Extendにポイントを振る
    function spendExt(p, id, n) {
        if (!extUnlocked(p)) return 0;
        const r = load(p); n = Math.max(0, Math.min(n | 0, r ? (r.ept | 0) : 0)); if (!r || !n) return 0;
        r.ext = r.ext || {}; r.ext[id] = (r.ext[id] | 0) + n; r.ept -= n; save(p, r); persist(p); return n;
    }
    // 技量：武器作成・強化の失敗率、採取で手に入る素材のレア度、「技量」を参照する武器（刀・双剣・銃・弓）の威力に効く。基礎値50。ポイントを振って上げる
    const dex = (p) => 50 + dexBonus(p);
    // 技量に振ったポイントの合計（基礎値50は含めない）。「ステータス合計」には、この分だけを足す（他のステータスに振った分と同じ扱い）
    const dexBonus = (p) => { const r = p && load(p); return ((p && p.dexInit) | 0) + (r && r.dex ? r.dex : 0); };      // 作成時の振り分け＋後から振ったポイント

    // シーズン終了の統合：残りポイントをスタンダードに足し、統合で上がったレベルは二重に配らない
    function onMerge(p, hadStandard) {
        const sea = load(p, 'season'); if (!sea) return;
        let r = hadStandard ? load(p, 'standard') : null;
        if (r) { ['pt', 'spent', 'ept', 'dex'].forEach(k => { r[k] = (r[k] || 0) + (sea[k] || 0); }); r.ext = r.ext || {}; Object.keys(sea.ext || {}).forEach(k => { r.ext[k] = (r.ext[k] || 0) + sea.ext[k]; }); }
        else r = Object.assign({}, sea);
        delete r.sid; delete r.hi; r.lv = levelOf(p); r.plus = plusOf(p); save(p, r, 'standard');
    }

    // ---------- 振り分け ----------
    function persist(p) {
        try { localStorage.setItem('player', JSON.stringify(p)); } catch (e) { /* 保存できなかった */ }
        try { if (typeof syncPlayerToServer === 'function') syncPlayerToServer(true); } catch (e) { /* サーバー保存に失敗しても続行 */ }
    }
    function allocate(p, key, n) {
        const r = load(p); if (!r || (KEYS.indexOf(key) < 0 && key !== 'dex')) return 0;
        n = Math.max(0, Math.min(n | 0, r.pt)); if (!n) return 0;
        if (key === 'dex') { r.dex = (r.dex || 0) + n; r.pt -= n; r.spent = (r.spent || 0) + n; save(p, r); return n; }
        const cur = typeof getStatsFromPlayer === 'function' ? getStatsFromPlayer(p) : { maxHp: p.maxHp, atk: p.atk, def: p.def, speed: p.speed, special: p.special };
        KEYS.forEach(k => { if (p[k] == null) p[k] = cur[k] != null ? cur[k] : 0; });
        p[key] = (Number(p[key]) || 0) + n; if (key === 'maxHp') p.hp = (p.hp != null ? p.hp : p.maxHp - n) + n;
        r.pt -= n; r.spent = (r.spent || 0) + n; save(p, r); persist(p);
        return n;
    }

    // ---------- 画面 ----------
    function notifyText(t) {
        const d = document.createElement('div'); d.textContent = t;
        d.style.cssText = 'position:fixed;left:50%;top:56px;transform:translateX(-50%);background:rgba(20,26,50,.95);border:2px solid #ff9ad8;color:#fff;border-radius:10px;padding:8px 14px;font-size:14px;z-index:99999;pointer-events:none';
        document.body.appendChild(d); setTimeout(() => { if (d.parentNode) d.parentNode.removeChild(d); }, 4500);
    }
    function notify(gain, total, eg) {
        try {
            const d = document.createElement('div');
            d.textContent = '🎯 ステータスポイント +' + gain.toLocaleString() + '（残り ' + total.toLocaleString() + '）' + (eg ? '　🧩 Extend +' + eg : '');
            d.style.cssText = 'position:fixed;left:50%;top:14px;transform:translateX(-50%);background:rgba(20,26,50,.95);border:2px solid #ffd84a;color:#fff;border-radius:10px;padding:8px 14px;font-size:14px;z-index:99999;pointer-events:none';
            document.body.appendChild(d); setTimeout(() => { if (d.parentNode) d.parentNode.removeChild(d); }, 3800);
        } catch (e) { /* 画面が無い（lesson など）ときは何もしない */ }
    }
    function refreshBtn(p) {
        try {
            if (!document || !document.body) return;
            const pp = p || (typeof getPlayerData === 'function' ? getPlayerData() : null); let b = document.getElementById('sbPtBtn'); const n = points(pp), en = extUnlocked(pp) ? epoints(pp) : 0;
            if (!n && !en) { if (b) b.style.display = 'none'; return; }
            if (!b) {
                b = document.createElement('button'); b.id = 'sbPtBtn'; b.type = 'button';
                b.style.cssText = 'position:fixed;left:10px;bottom:74px;z-index:9000;background:#ffd84a;color:#222;border:2px solid #fff;border-radius:22px;padding:8px 14px;font-weight:700;font-size:13px;box-shadow:0 2px 8px rgba(0,0,0,.4);cursor:pointer';
                document.body.appendChild(b);
            }
            b.textContent = (n ? '🎯 ステータス ' + n.toLocaleString() : '') + (n && en ? '　' : '') + (en ? '🧩 Extend ' + en : ''); b.style.display = 'block'; b.onclick = () => { if (n && en) { if (confirm('「OK」でステータス振り分け、「キャンセル」でExtendを開きます')) openPanel(); else if (window.SBExtend) SBExtend.openPanel(); } else if (n) openPanel(); else if (window.SBExtend) SBExtend.openPanel(); };
        } catch (e) { /* 画面が無いときは何もしない */ }
    }
    function openPanel() {
        const p = typeof getPlayerData === 'function' ? getPlayerData() : null; if (!p) return;
        sync(p);
        let ov = document.getElementById('sbPtPanel'); if (ov) ov.parentNode.removeChild(ov);
        ov = document.createElement('div'); ov.id = 'sbPtPanel';
        ov.style.cssText = 'position:fixed;inset:0;background:rgba(0,0,0,.6);z-index:99998;display:flex;align-items:center;justify-content:center;font-family:inherit';
        const box = document.createElement('div');
        box.style.cssText = 'background:#141a30;border:2px solid #4a5a90;border-radius:14px;padding:16px;width:min(440px,94vw);max-height:90vh;overflow:auto;color:#fff';
        ov.appendChild(box); document.body.appendChild(ov);
        const draw = () => {
            const q = typeof getPlayerData === 'function' ? getPlayerData() : p, r = load(q) || { pt: 0 }, st = typeof getStatsFromPlayer === 'function' ? getStatsFromPlayer(q) : q;
            box.innerHTML = '<div style="font-size:1.1rem;font-weight:700;margin-bottom:4px">🎯 ステータス振り分け</div>'
                + '<div style="font-size:.85rem;opacity:.85;margin-bottom:10px">' + (typeof levelLabel === 'function' ? levelLabel(q) : 'Lv.' + levelOf(q)) + '　残りポイント：<b style="color:#ffd84a;font-size:1.1rem">' + r.pt.toLocaleString() + '</b><br>レベルが上がるたびにポイントが手に入ります。振ったあとは元に戻せません。</div><div data-rows></div>'
                + '<div style="text-align:right;margin-top:10px"><button data-close style="padding:8px 16px;border-radius:8px;border:2px solid #4a5a90;background:#1c2540;color:#fff;cursor:pointer">閉じる</button></div>';
            const rows = box.querySelector('[data-rows]');
            KEYS.concat(['dex']).forEach(k => {
                const row = document.createElement('div'); row.style.cssText = 'display:flex;align-items:center;gap:6px;margin:6px 0';
                row.innerHTML = '<div style="width:64px;font-weight:700">' + LABEL[k] + '</div><div style="width:70px;text-align:right">' + Math.floor(k === 'dex' ? dex(q) : (st[k] || 0)).toLocaleString() + '</div>';
                [1, 10, 100, 1000, 'all'].forEach(n => {
                    const b = document.createElement('button'); b.type = 'button'; b.textContent = n === 'all' ? '全部' : '+' + n;
                    b.disabled = r.pt <= 0 || (n !== 'all' && r.pt < n);
                    b.style.cssText = 'padding:6px 8px;border-radius:6px;border:2px solid #3a4870;background:#1c2540;color:#fff;cursor:pointer;font-size:.8rem;' + (b.disabled ? 'opacity:.4' : '');
                    b.addEventListener('click', () => { const pl = getPlayerData(); allocate(pl, k, n === 'all' ? points(pl) : n); draw(); refreshBtn(); try { if (typeof renderStatus === 'function') renderStatus(); else if (typeof updatePlayerInfo === 'function') updatePlayerInfo(); } catch (e) { /* 表示の更新に失敗しても、振り分けは済んでいる */ } });
                    row.appendChild(b);
                });
                rows.appendChild(row);
            });
            box.querySelector('[data-close]').addEventListener('click', () => { if (ov.parentNode) ov.parentNode.removeChild(ov); try { if (typeof location !== 'undefined' && /index|\/$/.test(location.pathname)) location.reload(); } catch (e) { /* 再読み込みできなくても続行 */ } });
        };
        draw();
    }

    // getPlayerData を読むたびに、ポイントを確認する（変化があるときだけ保存する）
    function hook() {
        if (typeof window.getPlayerData !== 'function' || window.getPlayerData._sbpt) return;
        const orig = window.getPlayerData;
        const w = function () { const p = orig.apply(this, arguments); try { if (p) sync(p); } catch (e) { /* ポイントの確認に失敗しても、プレイヤー情報は返す */ } return p; };
        w._sbpt = true; window.getPlayerData = w;
    }
    hook();
    if (typeof document !== 'undefined') document.addEventListener('DOMContentLoaded', () => { hook(); try { const p = typeof getPlayerData === 'function' ? getPlayerData() : null; if (p) { sync(p); refreshBtn(p); } } catch (e) { /* 初期表示に失敗しても続行 */ } });

    window.SBPoints = { onMerge: onMerge, sync: sync, points: points, epoints: epoints, extUnlocked: extUnlocked, EXT_UNLOCK_LV: EXT_UNLOCK_LV, spendExt: spendExt, record: (p) => load(p), dex: dex, dexBonus: dexBonus, allocate: allocate, openPanel: openPanel, pointsForLevel: pointsForLevel, refreshBtn: refreshBtn, RATE: RATE, PLUS_POINTS: PLUS_POINTS };
})();
