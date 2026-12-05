// extend.js ― 「Extend」：Lv100になってから、経験値が PLUS_STEP_XP（5,000）たまるごとに5ポイント手に入り、39種類のボーナス値に自由に振れる（stat-points.js のステータスポイントとは別の枠）
//
//  ・ポイントは stat-points.js の記録に持つ（ept＝残り、ext＝{種類: 振ったポイント}）。Lv100になるまでは、ポイントも効果もなし
//  ・1ポイントあたりの効果と上限は、下の DEFS で決める（上限に達したら、それ以上振っても効果は増えない）
//  ・効く場所：  field＝つながった世界（サーバーが判定）／ stage＝ステージ・無限回廊・ダンジョン（lesson.html）
//        召喚物系は、召喚物のあるステージ戦闘で効く（フィールドには召喚物が無い）
(function () {
    'use strict';
    const EL = [['fire', '火'], ['water', '水'], ['wind', '風'], ['thunder', '雷'], ['earth', '土']];
    const DEFS = [];
    const add = (id, name, group, per, cap, where, note) => DEFS.push({ id: id, name: name, group: group, per: per, cap: cap, where: where, note: note || '' });
    EL.forEach(e => add('elAtk:' + e[0], e[1] + '属性攻撃力', '属性攻撃', 0.006, 0.8, 'stage+field', e[1] + '属性のスキル・武器のダメージ'));
    EL.forEach(e => add('elDef:' + e[0], e[1] + '属性防御力', '属性防御', 0.004, 0.5, 'stage+field', e[1] + '属性の敵から受けるダメージ軽減（ステージでは、5属性の平均の半分が全ダメージ軽減として効く）'));
    add('meleeAtk', '近距離攻撃力', '近距離・遠距離', 0.005, 0.8, 'stage+field', '近距離武器のダメージ');
    add('meleeDef', '近距離防御力', '近距離・遠距離', 0.004, 0.5, 'stage+field', '近距離の攻撃から受けるダメージ軽減');
    add('rangedAtk', '遠距離攻撃力', '近距離・遠距離', 0.005, 0.8, 'stage+field', '遠距離武器のダメージ');
    add('rangedDef', '遠距離防御力', '近距離・遠距離', 0.004, 0.5, 'stage+field', '弾など遠距離の攻撃から受けるダメージ軽減');
    add('areaPct', '範囲影響力', '範囲', 0.004, 0.6, 'stage+field', '攻撃・スキルの範囲');
    add('gatherPct', '採集力', '生活', 0.005, 0.8, 'stage+field', 'フィールドの採取でもらえる数・レア素材の確率／ステージでは素材のドロップ率');
    add('critRate', 'クリティカル率', '戦闘', 0.002, 0.4, 'stage+field');
    add('moveSpd', '移動速度', '戦闘', 0.003, 0.5, 'stage+field');
    add('dodge', '回避率', '戦闘', 0.002, 0.35, 'stage+field', '攻撃を完全に避ける確率');
    add('luck', '運', '生活', 0.004, 0.6, 'stage+field', 'ドロップ率・採取のレア度');
    add('energyUp', 'エネルギーのたまりやすさ', 'エネルギー', 0.005, 0.8, 'stage+field');
    add('energyMax', 'エネルギー上限', 'エネルギー', 0.01, 1.5, 'stage+field', 'エネルギーの最大値');
    add('lifesteal', 'ライフスティール', '回復', 0.0008, 0.15, 'stage+field');
    add('regen', '自然治癒', '回復', 0.0004, 0.06, 'stage+field', '毎秒、最大HPのこの割合を回復');
    add('sumAtk', '召喚物攻撃力', '召喚物', 0.006, 1.0, 'stage+field');
    add('sumDef', '召喚物防御力', '召喚物', 0.006, 0.8, 'stage+field');
    add('sumHp', '召喚物HP', '召喚物', 0.008, 1.5, 'stage+field');
    add('sumSpd', '召喚物スピード', '召喚物', 0.004, 0.6, 'stage+field');
    add('sumArea', '召喚物範囲影響力', '召喚物', 0.004, 0.6, 'stage+field');
    add('skillPct', 'スキル攻撃力', 'スキル', 0.006, 1.0, 'stage+field');
    add('skillDef', 'スキル防御力', 'スキル', 0.004, 0.5, 'stage+field', '敵の大技（衝撃波・ビーム・隕石・弾幕）から受けるダメージ軽減');
    add('skillArea', 'スキル範囲影響力', 'スキル', 0.004, 0.6, 'stage+field');
    add('skillCd', 'スキル再使用時間短縮', 'スキル', 0.003, 0.5, 'stage+field');
    add('buffPow', 'バフ効果上昇', 'バフ・デバフ', 0.005, 0.8, 'stage+field');
    add('buffDur', 'バフ効果時間', 'バフ・デバフ', 0.006, 1.0, 'stage+field');
    add('debuffPow', 'デバフ効果上昇', 'バフ・デバフ', 0.005, 0.8, 'stage+field');
    add('debuffDur', 'デバフ効果時間', 'バフ・デバフ', 0.006, 1.0, 'stage+field');
    add('ultAtk', '必殺技攻撃力', '必殺技', 0.006, 1.0, 'stage+field');
    add('ultDef', '必殺技防御力', '必殺技', 0.004, 0.5, 'stage+field', '必殺技を使ったあとの6秒間、受けるダメージ軽減');
    const BY = {}; DEFS.forEach(d => { BY[d.id] = d; });
    const WHERE = { 'stage+field': 'ステージ・フィールド', field: 'フィールド', stage: 'ステージ' };
    const pc = (v) => (Math.round(v * 1000) / 10) + '%';

    const rec = (p) => (window.SBPoints && SBPoints.record ? SBPoints.record(p) : null);
    const spentOf = (p) => { const r = rec(p); return (r && r.ext) || {}; };
    // 実際の効果の合計 { id: 値 }（上限つき）
    const unlocked = (p) => !!(window.SBPoints && SBPoints.extUnlocked && SBPoints.extUnlocked(p));      // Lv100になるまでは、Extendの効果は無効
    function totals(p) {
        const sp = spentOf(p), out = {}; if (!unlocked(p)) return out;
        DEFS.forEach(d => { const n = sp[d.id] | 0; if (n > 0) out[d.id] = Math.min(d.cap, n * d.per); });
        return out;
    }
    // ステージ戦闘（practice.js）の agg.stats に、効果を足す。キーは武器・防具の効果と同じ名前にそろえる
    function merge(agg, weapon, player) {
        try {
            const pl = player || (typeof getPlayerData === 'function' ? getPlayerData() : null); if (!pl) return agg;
            const t = totals(pl), st = agg.stats, add = (k, v) => { st[k] = (st[k] || 0) + v; };
            const ranged = !!(weapon && window.HW && HW.TYPES && HW.TYPES[weapon.type] && HW.TYPES[weapon.type].kind === 'proj');
            Object.keys(t).forEach(k => {
                const v = t[k];
                if (k.indexOf('elAtk:') === 0 || k === 'critRate' || k === 'moveSpd' || k === 'dodge' || k === 'regen' || k === 'lifesteal' || k === 'energyUp' || k === 'skillPct') add(k, v);
                else if (k === 'luck') add('dropPct', v); else if (k === 'gatherPct') add('dropPct', v * 0.5);
                else if (k === 'areaPct') add('aoePct', v); else if (k === 'skillArea') add('aoePct', v * 0.5);
                else if (k === 'meleeAtk') { if (!ranged) add('atkPct', v); } else if (k === 'rangedAtk') { if (ranged) add('atkPct', v); }
                // 防御系：ステージの敵は攻撃の種類・属性を区別しないので、まとめて「全ダメージ軽減（xDef）」として効かせる（近距離・遠距離は半分ずつ、スキル防御は半分、属性防御は5つの平均の半分）
                else if (k === 'meleeDef' || k === 'rangedDef') add('xDef', v * 0.25); else if (k === 'skillDef') add('xDef', v * 0.5); else if (k.indexOf('elDef:') === 0) add('xDef', v * 0.1);
                else if (k === 'energyMax' || k === 'skillCd' || k === 'buffPow' || k === 'buffDur' || k === 'debuffPow' || k === 'debuffDur' || k === 'ultAtk' || k === 'ultDef' || k.indexOf('sum') === 0) add(k, v);
            });
        } catch (e) { /* Extendが読めなくても戦える */ }
        return agg;
    }
    // フィールド（サーバー）へ送る分：フィールドで効くものだけ
    function forField(p) { const t = totals(p), o = {}; DEFS.forEach(d => { if (t[d.id] && d.where !== 'stage') o[d.id] = Math.round(t[d.id] * 10000) / 10000; }); return o; }

    // ---------- 画面 ----------
    function openPanel() {
        const p0 = typeof getPlayerData === 'function' ? getPlayerData() : null; if (!p0) return;
        if (window.SBPoints) SBPoints.sync(p0);
        let ov = document.getElementById('sbExtend'); if (ov && ov.parentNode) ov.parentNode.removeChild(ov);
        ov = document.createElement('div'); ov.id = 'sbExtend'; ov.style.cssText = 'position:fixed;inset:0;background:rgba(0,0,0,.62);z-index:99998;display:flex;align-items:center;justify-content:center;font-family:inherit';
        const box = document.createElement('div'); box.style.cssText = 'background:#141a30;border:2px solid #4a5a90;border-radius:14px;padding:14px;width:min(620px,96vw);max-height:92vh;overflow:auto;color:#fff';
        ov.appendChild(box); document.body.appendChild(ov);
        const draw = () => {
            const p = getPlayerData(), r = rec(p) || { ept: 0, ext: {} }, sp = r.ext || {};
            const lock = !unlocked(p), lvNow = typeof calcLevel === 'function' ? calcLevel(p.xp || 0) : (p.level || 1), need = (window.SBPoints && SBPoints.EXT_UNLOCK_LV) || 100;
            let h = '<div style="display:flex;align-items:center;margin-bottom:6px"><div style="font-size:1.1rem;font-weight:700;flex:1">🧩 Extend</div><button data-x style="padding:6px 12px;border-radius:8px;border:2px solid #4a5a90;background:#1c2540;color:#fff;cursor:pointer">閉じる</button></div>'
                + (lock ? '<div style="background:#3a2a4a;border:1px solid #ff9ad8;border-radius:8px;padding:8px;margin-bottom:8px;font-size:.85rem">🔒 <b>Lv' + need + ' になると使えます</b>（いまは Lv' + lvNow + '）。Lv100になってから、経験値がたまるごとにポイントがもらえます。</div>' : '')
                + '<div style="font-size:.82rem;opacity:.85;margin-bottom:8px">Lv100になってから、経験値が5,000たまるごとに5ポイント（Extendレベルが1上がる）。好きなボーナスに振れます（元に戻せません）。残り：<b style="color:#ffd84a;font-size:1.1rem">' + (r.ept | 0).toLocaleString() + '</b>　<span style="opacity:.8">振った合計：' + Object.keys(sp).reduce((a, k) => a + (sp[k] | 0), 0).toLocaleString() + '</span></div>';
            let grp = '';
            DEFS.forEach(d => {
                if (d.group !== grp) { grp = d.group; h += '<div style="font-weight:700;margin:10px 0 4px;color:#9fd0ff;font-size:.9rem">' + grp + '</div>'; }
                const n = sp[d.id] | 0, cur = Math.min(d.cap, n * d.per), full = cur >= d.cap - 1e-9;
                h += '<div style="display:flex;align-items:center;gap:6px;margin:3px 0;background:#1a2240;border-radius:8px;padding:5px 8px"><div style="flex:1;min-width:0"><div style="font-size:.85rem;font-weight:700">' + d.name + '　<span style="color:#ffd84a">+' + pc(cur) + '</span><span style="opacity:.6;font-size:.72rem">（' + n + 'pt／上限 +' + pc(d.cap) + '）</span></div><div style="font-size:.7rem;opacity:.65">' + (d.note ? d.note + '　' : '') + '効く場所：' + WHERE[d.where] + '　1pt＝+' + pc(d.per) + '</div></div>';
                [1, 5, 25].forEach(q => { h += '<button data-ext="' + d.id + '" data-n="' + q + '" style="padding:5px 7px;border-radius:6px;border:2px solid #3a4870;background:#1c2540;color:#fff;cursor:pointer;font-size:.74rem;' + ((lock || (r.ept | 0) < q || full) ? 'opacity:.4' : '') + '"' + ((lock || (r.ept | 0) < q || full) ? ' disabled' : '') + '>+' + q + '</button>'; });
                h += '</div>';
            });
            box.innerHTML = h;
            box.querySelector('[data-x]').addEventListener('click', () => { if (ov.parentNode) ov.parentNode.removeChild(ov); if (window.SBPoints) SBPoints.refreshBtn(); });
            Array.prototype.forEach.call(box.querySelectorAll('[data-ext]'), b => b.addEventListener('click', () => { const pl = getPlayerData(); spend(pl, b.getAttribute('data-ext'), +b.getAttribute('data-n')); const st = box.scrollTop; draw(); box.scrollTop = st; }));
        };
        draw();
    }
    function spend(p, id, n) {
        const d = BY[id]; if (!d || !window.SBPoints || !SBPoints.spendExt) return 0;
        const r = rec(p); if (!r) return 0; const cur = (r.ext && r.ext[id]) | 0, room = Math.max(0, Math.ceil(d.cap / d.per - 1e-9) - cur);      // 上限に必要なポイントまで
        return SBPoints.spendExt(p, id, Math.min(n, room));
    }
    window.SBExtend = { DEFS: DEFS, BY: BY, totals: totals, merge: merge, forField: forField, openPanel: openPanel, spend: spend };
})();
