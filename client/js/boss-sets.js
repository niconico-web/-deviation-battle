// boss-sets.js ― ボスごとのレアドロップ（専用の防具セット＋専用の武器）と、防具フルセットの追加効果
//
//  ・ボスごとに、その名前から決まる「専用の防具セット（頭・胴・脚の3点）」と「専用の武器」がある。ボスを倒すと、ときどき落とす
//  ・防具は、そのボスのセットを3点そろえて装備すると「セット効果」がつく（効果の内容は、ボスごとに決まっている）
//  ・防具の追加効果も、ボスごとに決まっている（レジェンド固定）
//  ・名前のつけ方：「（ボス名）の兜」「（ボス名）の鎧」「（ボス名）の脚甲」／ 武器は「（ボス名）の（武器名）」
//  ・どのボスが落とすか：ステージのボス（stage.id）、無限回廊・名物ダンジョンのボス部屋（階級1〜10）
(function () {
    'use strict';
    const SLOT_NAME = { head: '兜', body: '鎧', legs: '脚甲' };
    // セット効果：3点そろえたときに、効果がすべて足される（キーは武器・防具の効果と同じ名前）
    const BONUSES = [
        { name: '猛攻の加護', stats: { atkPct: 0.15, critRate: 0.08 } },
        { name: '鉄壁の加護', stats: { defPct: 0.15, dr: 0.05, hpPct: 0.08 } },
        { name: '疾風の加護', stats: { moveSpd: 0.12, aspd: 0.10, dodge: 0.06 } },
        { name: '賢者の加護', stats: { skillPct: 0.20, energyUp: 0.15 } },
        { name: '生命の加護', stats: { hpPct: 0.20, regen: 0.004, lifesteal: 0.04 } },
        { name: '幸運の加護', stats: { dropPct: 0.12, goldPct: 0.20, rarePct: 0.15 } },
        { name: '破壊の加護', stats: { elAtkAll: 0.18, aoePct: 0.12 } },
        { name: '血の加護', stats: { lifesteal: 0.06, critDmg: 0.20, atkPct: 0.06 } }
    ];
    const LABEL = { atkPct: '攻撃力', critRate: 'クリティカル率', defPct: '防御', dr: '被ダメージ軽減', hpPct: '最大HP', moveSpd: '移動速度', aspd: '攻撃速度', dodge: '回避率', skillPct: 'スキル威力', energyUp: 'エネルギーのたまりやすさ', regen: '自然回復（毎秒）', lifesteal: 'ライフスティール', dropPct: 'ドロップ率', goldPct: '獲得コイン', rarePct: 'レア運', elAtkAll: 'すべての属性ダメージ', aoePct: '範囲', critDmg: 'クリティカルダメージ' };
    const pct = (v) => Math.round(v * 1000) / 10 + '%';

    function hash(str) { let h = 2166136261; for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
    const H = () => window.HW, AR = () => window.SBArmor;

    // ボスごとのセットの定義（決まった結果になる）
    function setOf(key, boss) {
        const h = hash(String(key));
        return { key: key, boss: boss, bonusIdx: h % BONUSES.length, fxSeed: h, bonus: BONUSES[h % BONUSES.length] };
    }
    function bonusLine(b) { return Object.keys(b.stats).map(k => (LABEL[k] || k) + ' +' + pct(b.stats[k])).join(' ／ '); }

    // セットの防具1点（部位 slot）を作る
    function makePiece(def, slot, ilvl, source) {
        const A = AR(), Hh = H(); if (!A || !Hh) return null;
        const a = A.roll({ ilvl: ilvl, slot: slot, forceRarity: 'legendary', source: source || null });
        const idx = Hh.RARITY_ORDER.indexOf('legendary');
        // 追加効果：ボスごとに決まった2つ（部位ごとに別の組み合わせ）。移動速度は脚だけ
        const pool = A.EFFECTS.filter(e => !e.risk && !(slot !== 'legs' && e.key === 'moveSpd'));
        const fx = [], seedBase = def.fxSeed + ['head', 'body', 'legs'].indexOf(slot) * 7919;
        for (let i = 0; i < 2 && pool.length; i++) {
            const e = pool.splice((seedBase >>> (i * 5)) % pool.length, 1)[0];
            const v = e.range[1] * (1 + idx * 0.22) * (1 + Math.min(ilvl, 20) * 0.02), cap = e.key === 'dr' ? 0.08 : (e.key === 'critRate' || e.key === 'dodge' ? 0.15 : 9);
            fx.push({ id: e.id, v: Math.round(Math.min(v, cap) * 1000) / 1000 });
        }
        a.effects = fx; a.prefix = ''; a.baseName = def.boss + 'の' + SLOT_NAME[slot]; a.name = a.baseName;
        a.setId = def.key; a.setBoss = def.boss; a.setBonus = def.bonusIdx;
        return a;
    }
    // 専用の武器：レジェンドの武器を、ボスの名前に
    function makeWeapon(def, ilvl, source) {
        const Hh = H(); if (!Hh) return null;
        const w = Hh.roll({ ilvl: ilvl, forceRarity: 'legendary', source: source || null });
        w.bossWeapon = def.key; w.name = def.boss + 'の' + w.baseName;
        return w;
    }
    // ボスを倒したときの報酬：[{ type: 'armor'|'weapon', item }]。rb＝レア運
    function rollDrops(key, boss, ilvl, rb) {
        const def = setOf(key, boss), out = [], src = 'bossset:' + key;
        const pa = Math.max(0.18, Math.min(0.5, 0.18 + 0.05 * (rb || 0))), pw = Math.max(0.06, Math.min(0.2, 0.06 + 0.02 * (rb || 0)));
        if (Math.random() < pa) { const slot = ['head', 'body', 'legs'][Math.floor(Math.random() * 3)], a = makePiece(def, slot, ilvl, src); if (a) out.push({ type: 'armor', item: a }); }
        if (Math.random() < pw) { const w = makeWeapon(def, ilvl, src); if (w) out.push({ type: 'weapon', item: w }); }
        return out;
    }
    // 装備中の防具から、フルセットの追加効果を返す（armor.js の totals から呼ばれる）
    function bonusFor(eq, slots) {
        const cnt = {}, out = {};
        slots.forEach(s => { const a = eq[s]; if (a && a.setId) { const c = cnt[a.setId] || (cnt[a.setId] = { n: 0, idx: a.setBonus | 0 }); c.n++; } });
        Object.keys(cnt).forEach(id => { if (cnt[id].n >= slots.length) { const b = BONUSES[cnt[id].idx % BONUSES.length]; Object.keys(b.stats).forEach(k => { out[k] = (out[k] || 0) + b.stats[k]; }); } });
        return out;
    }
    function activeSets(eq, slots) {
        const cnt = {}, res = [];
        slots.forEach(s => { const a = eq[s]; if (a && a.setId) { const c = cnt[a.setId] || (cnt[a.setId] = { n: 0, boss: a.setBoss, idx: a.setBonus | 0 }); c.n++; } });
        Object.keys(cnt).forEach(id => { const b = BONUSES[cnt[id].idx % BONUSES.length]; res.push({ boss: cnt[id].boss, n: cnt[id].n, full: cnt[id].n >= slots.length, name: b.name, line: bonusLine(b) }); });
        return res;
    }
    // 防具1点の説明に足す1行
    function pieceLine(a) { if (!a || !a.setId) return ''; const b = BONUSES[(a.setBonus | 0) % BONUSES.length]; return '【' + a.setBoss + 'のセット】3点で「' + b.name + '」：' + bonusLine(b); }

    window.SBBossSets = { setOf: setOf, rollDrops: rollDrops, makePiece: makePiece, makeWeapon: makeWeapon, bonusFor: bonusFor, activeSets: activeSets, pieceLine: pieceLine, BONUSES: BONUSES };
})();
