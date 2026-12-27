// ============================================================
// コイン持ち込み（リスクとリターン）。通常ステージだけ。
//  ・持ち込むほどドロップ率アップ（5000コインで最大1.5倍）
//  ・クリア：持ち込んだコインは全額戻り、同じステージでボスに奪われていたコインも取り返す
//  ・敗北・途中退出：持ち込みの半分をボスに奪われる。取り返す前にまた負けると消える
//  ・状態は専用のキー sbRisk に保存（戦闘中の武器データの保存で上書きされないように）
// ============================================================
(function () {
    'use strict';
    const KEY = 'sbRisk', CAP = 5000, OPTIONS = [0, 500, 1000, 3000, 5000];
    const read = k => { try { return JSON.parse(localStorage.getItem(k) || 'null'); } catch (e) { return null; } };
    const write = (k, v) => localStorage.setItem(k, JSON.stringify(v));
    function load() {
        const p = read('player'), owner = p && p.id != null ? String(p.id) : '';
        let d = read(KEY);
        if (!d || d.owner !== owner) d = { owner: owner, pending: null, stolen: {} };
        if (!d.stolen) d.stolen = {};
        return d;
    }
    function addCoins(v) { const p = read('player'); if (!p || !v) return; p.coins = (p.coins || 0) + v; write('player', p); }
    const eligible = s => !!s && !(s.pvp || s.rank || s.corridor || s.rush || s.raid || s.ambush || s.quest || s.xmas);
    const mul = carry => 1 + 0.5 * Math.min(1, Math.max(0, carry | 0) / CAP);

    // 勝敗の精算。結果（表示用）を返す。持ち込みがなければ null
    function settle(win, diff) {
        const d = load(), run = d.pending;
        if (!run) return null;
        d.pending = null;
        const st = d.stolen[run.stageId], out = { carry: run.carry, win: !!win, recovered: 0, lost: 0, gone: 0 };
        let back = run.carry;
        if (win) {
            // 奪われたときより低い難易度で勝っても、取り返せない
            if (st && (diff == null ? run.diff : diff) >= st.diff) { out.recovered = st.coins; back += st.coins; delete d.stolen[run.stageId]; }
        } else {
            out.lost = Math.ceil(run.carry / 2); back -= out.lost;
            if (st) { out.gone = st.coins; delete d.stolen[run.stageId]; }
            if (out.lost > 0) d.stolen[run.stageId] = { coins: out.lost, diff: run.diff };
        }
        write(KEY, d); addCoins(back);
        return out;
    }
    // 出撃：持ち込むコインを財布から預かる。前の戦闘が精算されていなければ、先に敗北として精算する
    function begin(stageId, carry, diff) {
        settle(false);
        const d = load(), p = read('player');
        const c = Math.max(0, Math.min(CAP, carry | 0, p ? (p.coins | 0) : 0));
        if (!c && !d.stolen[stageId]) return 0;
        d.pending = { stageId: stageId, carry: c, diff: diff | 0 };
        write(KEY, d); addCoins(-c);
        return c;
    }
    // 迷宮の商人で使ったぶんは、持ち込みから減る（敗北で奪われる額も、ドロップ率も下がる）
    function spend(n) { const d = load(); if (!d.pending || d.pending.carry < n) return false; d.pending.carry -= n; write(KEY, d); return true; }
    const stolen = stageId => load().stolen[stageId] || null;
    window.SBRisk = { CAP: CAP, OPTIONS: OPTIONS, eligible: eligible, mul: mul, begin: begin, settle: settle, spend: spend, stolen: stolen };
})();
