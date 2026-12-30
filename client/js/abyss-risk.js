// 奈落の回廊：「負けたら装備中の装備とコインを全部失う」の処理。途中で閉じたり再読み込みしても、失うものは変わらない
window.SBAbyssRisk = (function () {
    'use strict';
    const KEY = 'sbAbyssRisk', TAB = 'sbAbyssTab', STALE = 3 * 60000;
    const read = () => { try { return JSON.parse(localStorage.getItem(KEY) || 'null'); } catch (e) { return null; } };
    const player = () => { try { return JSON.parse(localStorage.getItem('player') || 'null'); } catch (e) { return null; } };
    const clone = o => JSON.parse(JSON.stringify(o));
    // 今、危険にさらしているもの（装備中の武器・防具・アクセサリーと、所持コイン）
    function equippedNow() {
        const d = HW.load(), p = player() || {}, w = HW.getEquipped(d);
        const armors = window.SBArmor ? Object.values(SBArmor.equipped(d)).filter(Boolean) : [];
        const accs = window.SBAcc ? SBAcc.equippedList(d).filter(Boolean) : [];
        return { weapons: w ? [clone(w)] : [], armors: clone(armors), accs: clone(accs), coins: p.coins || 0 };
    }
    function mark() {      // 出発のとき
        const e = equippedNow(), p = player() || {};
        try { localStorage.setItem(KEY, JSON.stringify({ pid: String(p.id), beat: Date.now(), w: e.weapons.map(x => x.id), a: e.armors.map(x => x.id), c: e.accs.map(x => x.id) })); sessionStorage.setItem(TAB, '1'); } catch (x) { /* 保存できない環境 */ }
        return e;
    }
    function beat() { const m = read(); if (m) { m.beat = Date.now(); try { localStorage.setItem(KEY, JSON.stringify(m)); } catch (e) {} } }
    function clear() { try { localStorage.removeItem(KEY); sessionStorage.removeItem(TAB); } catch (e) {} }
    // 失う：記録した装備を持ち物から消し、コインを0にする
    function forfeit() {
        const m = read(); if (!m) return false;
        const p = player(); clear();
        if (!p || String(p.id) !== m.pid) return false;
        const d = HW.load();
        d.weapons = d.weapons.filter(x => m.w.indexOf(x.id) < 0);
        if (m.w.indexOf(d.equipped) >= 0) d.equipped = d.weapons.length ? d.weapons[0].id : null;
        if (!d.weapons.length) d.starter = false;      // 1本も無くなったら、次の読み込みで初期武器が配られる
        if (d.armors) d.armors = d.armors.filter(x => m.a.indexOf(x.id) < 0);
        if (d.armorEq) Object.keys(d.armorEq).forEach(s => { if (m.a.indexOf(d.armorEq[s]) >= 0) delete d.armorEq[s]; });
        if (d.accs) d.accs = d.accs.filter(x => m.c.indexOf(x.id) < 0);
        if (d.accEq) d.accEq = d.accEq.map(id => m.c.indexOf(id) >= 0 ? null : id);
        HW.save(d);
        HW.save(HW.load());      // 初期武器を配って、装備中の武器を更新する
        const q = player(); q.coins = 0;
        if (q.equippedWeapon && m.w.some(id => q.equippedWeapon.id === 'hw_' + id)) delete q.equippedWeapon;
        try { localStorage.setItem('player', JSON.stringify(q)); } catch (e) {}
        return true;
    }
    // ページを開いたとき：冒険の途中で抜けた記録が残っていたら、負けとして扱う（別のタブで冒険中なら何もしない）
    function check() {
        const m = read(); if (!m) return;
        let sameTab = false; try { sameTab = !!sessionStorage.getItem(TAB); } catch (e) {}
        if ((sameTab || Date.now() - m.beat > STALE) && forfeit()) setTimeout(() => alert('ロストありの冒険の途中で抜けたため、装備していた装備と所持コインを失いました。'), 300);
    }
    try { if (window.HW) check(); } catch (e) { console.warn('[abyss]', e); }      // 読み込んだその場で判定する（これから始める冒険の記録より前に）
    return { mark, beat, clear, forfeit, equippedNow };
})();
