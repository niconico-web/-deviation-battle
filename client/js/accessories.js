// ============================================================
// アクセサリー (accessories.js)
//  ・Terraria風：装備している間ずっと効く効果（移動・ダッシュ・耐性・回復・攻撃の追加効果など）。自動攻撃はしない
//  ・装備枠は3つ。同じ種類は1つまで。ステージ・ボスラッシュ・無限回廊のドロップで手に入る
//  ・効果の中身は BASES の mod。戦闘への反映は practice.js の「アクセサリー」の部分
//  ・データは武器庫のデータ（HW）に入る：d.accs（持ち物）、d.accEq（装備中のid 3つ）
// ============================================================
(function () {
    const H = () => window.HW;
    const SLOTS = 3;

    // tier: 出てくる目安のレベル帯（武器と同じ 1〜46）。mult: 威力の倍率（武器の攻撃力 × プレイヤーの攻撃倍率に対して）。cd: 秒
    const BASES = [
        // ---- 一定時間ごと ----
        { id: 'ac_thunder_ring', name: '雷光のリング', icon: '⚡', tier: 1, mod: { energyGain: 30 } },
        { id: 'ac_meteor_brooch', name: '流星のブローチ', icon: '☄️', tier: 8, mod: { dmg: .08 } },
        { id: 'ac_flame_pendant', name: '炎帝のペンダント', icon: '🔥', tier: 3, mod: { burn: .25 } },
        { id: 'ac_frost_earring', name: '氷結のイヤリング', icon: '❄️', tier: 4, mod: { slow: 1 } },
        { id: 'ac_whirl_bracelet', name: '旋風のブレスレット', icon: '🌪️', tier: 6, mod: { move: .08, dashCdr: .08 } },
        { id: 'ac_quake_anklet', name: '地鳴りの足輪', icon: '🌋', tier: 10, mod: { dr: .08 } },
        { id: 'ac_stardust_ring', name: '星屑の指輪', icon: '✨', tier: 2, mod: { energyGain: 20 } },
        { id: 'ac_viper_bangle', name: '毒蛇の腕輪', icon: '☠️', tier: 5, mod: { poison: .2, poisonImm: 1 } },
        { id: 'ac_halo_circlet', name: '光輪のサークレット', icon: '😇', tier: 12, mod: { regen: .006 } },
        { id: 'ac_gravity_magatama', name: '重力の勾玉', icon: '🕳️', tier: 16, mod: { dr: .06, dmg: .04 } },
        { id: 'ac_storm_necklace', name: '雷雲のネックレス', icon: '⛈️', tier: 14, mod: { iframe: .25 } },
        { id: 'ac_flash_pierce', name: '閃光のピアス', icon: '💥', tier: 18, mod: { dmg: .1 } },
        // ---- 敵を倒すごと ----
        { id: 'ac_slaughter_ring', name: '殲滅の指輪', icon: '💀', tier: 7, mod: { leech: .015 } },
        { id: 'ac_blaze_necklace', name: '爆炎の首飾り', icon: '🧨', tier: 13, mod: { burn: .3, dmg: .04 } },
        { id: 'ac_reaper_sickle', name: '収穫の鎌飾り', icon: '🌙', tier: 9, mod: { leech: .012, move: .05 } },
        { id: 'ac_chain_orb', name: '連鎖の宝珠', icon: '🔮', tier: 11, mod: { killEnergy: 4 } },
        { id: 'ac_bloodied_charm', name: '血染めの護符', icon: '🩸', tier: 15, mod: { leech: .02, lowDr: .08 } },
        // ---- 攻撃を受けたとき ----
        { id: 'ac_counter_shield', name: '反撃の盾飾り', icon: '🛡️', tier: 4, mod: { dr: .05, stunCut: .5 } },
        { id: 'ac_wrath_ring', name: '憤怒の指輪', icon: '😡', tier: 9, mod: { hurtDmg: .15 } },
        { id: 'ac_guardian_locket', name: '守護のロケット', icon: '🧿', tier: 12, mod: { barrier: .12 } },
        { id: 'ac_vengeance_bolt', name: '報復の雷', icon: '🌩️', tier: 17, mod: { hurtMove: .25 } },
        // ---- ダッシュしたとき ----
        { id: 'ac_gale_boots', name: '疾風の靴飾り', icon: '👟', tier: 2, mod: { move: .15 } },
        { id: 'ac_shadow_earring', name: '影走りの耳飾り', icon: '🥷', tier: 8, mod: { dashDist: .3 } },
        { id: 'ac_bolt_anklet', name: '迅雷の足輪', icon: '⚡', tier: 13, mod: { dashCdr: .2 } },
        // ---- 攻撃が命中したとき（確率）----
        { id: 'ac_crit_ring', name: '会心の指輪', icon: '🎯', tier: 3, mod: { crit: .08 } },
        { id: 'ac_burst_bangle', name: '爆裂の腕輪', icon: '💣', tier: 6, mod: { dmg: .07 } },
        { id: 'ac_thunder_fang', name: '雷霆の牙', icon: '🦷', tier: 15, mod: { crit: .07, move: .04 } },
        // ---- HPが少ないとき（大技）----
        { id: 'ac_phoenix_feather', name: '不死鳥の羽根', icon: '🪶', tier: 14, mod: { revive: .3 } },
        { id: 'ac_last_stand', name: '背水の勾玉', icon: '🌀', tier: 10, mod: { lowDr: .2 } },
        // ---- スキルを使ったとき（確率）----
        { id: 'ac_mage_ring', name: '魔導の指輪', icon: '💍', tier: 5, mod: { energyGain: 20, hurtEnergy: 8 } },
        { id: 'ac_resonance_bangle', name: '共鳴の腕輪', icon: '🔔', tier: 11, mod: { hurtEnergy: 14 } },
        { id: 'ac_astral_crown', name: '星読みの冠', icon: '👑', tier: 20, mod: { energyGain: 30, dmg: .05 } }
    ];
    // 効果の説明（%表示の項目は値を100倍して出す）。fixed の項目はレア度で変わらない
    const LABEL = { move: ['移動速度', '+', '%'], dashCdr: ['ダッシュの待ち時間', '-', '%'], dashDist: ['ダッシュの距離', '+', '%'], iframe: ['被弾後の無敵時間', '+', '秒'], dr: ['受けるダメージ', '-', '%'], lowDr: ['HP30%以下で受けるダメージ', '-', '%'], dmg: ['与えるダメージ', '+', '%'], crit: ['ダメージが2倍になる確率', '+', '%'], burn: ['攻撃に燃焼を付ける（強さ', '', '%）'], poison: ['攻撃に毒を付ける（強さ', '', '%）'], slow: ['攻撃で敵を鈍足にする'], poisonImm: ['毒を受けない'], stunCut: ['スタン時間', '-', '%'], regen: ['毎秒HPを回復', '+', '%'], leech: ['敵を倒すとHPを回復', '+', '%'], energyGain: ['エネルギーの溜まりやすさ', '+', '%'], killEnergy: ['敵を倒すとエネルギー', '+', ''], hurtEnergy: ['攻撃を受けるとエネルギー', '+', ''], hurtDmg: ['被弾後5秒間、与えるダメージ', '+', '%'], hurtMove: ['被弾後3秒間、移動速度', '+', '%'], barrier: ['8秒間被弾しないとバリア（最大HPの', '', '%）'], revive: ['倒れる攻撃を受けても復活する（90秒に1回・HP', '', '%）'] };
    const FIXED = { slow: 1, poisonImm: 1, stunCut: 1 };
    // レア度と個体値による効果の伸び（威力の差の半分だけ効く：最大で約1.6倍）
    function modsOf(a) {
        const b = BASE_BY_ID[a && a.baseId], out = {}; if (!b || !b.mod) return out;
        const k = 1 + ((a.pw || 1) - 1) * 0.5;
        Object.keys(b.mod).forEach(key => { out[key] = FIXED[key] ? b.mod[key] : b.mod[key] * k; });
        return out;
    }
    function modText(key, v) {
        const l = LABEL[key]; if (l.length === 1) return l[0];
        const n = l[2].charAt(0) === '%' ? Math.round(v * 1000) / 10 : Math.round(v * 10) / 10;
        return l[0] + ' ' + l[1] + n + l[2];
    }
    const BASE_BY_ID = {}; BASES.forEach(b => { BASE_BY_ID[b.id] = b; });
    // 実績の報酬でしか手に入らない特別なアクセサリー（ドロップ抽選には混ざらない。BASES には入れない）
    //  special: antidark = 無限回廊の「暗闇の階」の視界の制限を無効化 / compass = 無限回廊で、脱出ゲートの方向を矢印で示す
    const SPECIAL_BASES = [
        { id: 'ac_insomnia_lamp', name: '不眠の灯火', icon: '🏮', tier: 99, special: 'antidark', trig: { t: 'passive' }, fx: { kind: 'none' }, desc: '眠らない者の灯り。無限回廊の「暗闇の階」でも視界が狭くならない' },
        { id: 'ac_half_compass', name: '記念の羅針盤', icon: '🧭', tier: 99, special: 'compass', trig: { t: 'passive' }, fx: { kind: 'none' }, desc: '半周年の記念品。無限回廊で、脱出ゲートのある方向を矢印で教えてくれる' }
    ];
    SPECIAL_BASES.forEach(b => { BASE_BY_ID[b.id] = b; });
    function makeSpecial(baseId) {
        const b = BASE_BY_ID[baseId]; if (!b || !b.special) return null;
        return { id: uid(), baseId: b.id, name: b.name, rarity: 'legendary', ilvl: 46, pw: 1, source: 'achievement', locked: true, at: Date.now() };
    }
    function giveSpecial(d, baseId) {      // 1つだけ（すでに持っていたら何もしない）
        ensure(d); if (d.accs.some(a => a.baseId === baseId)) return null;
        const a = makeSpecial(baseId); if (a) d.accs.push(a); return a;
    }
    // 装備中のアクセサリーに、その特殊効果があるか
    function hasSpecial(d, kind) { try { return equippedList(d).some(a => { const b = a && baseOf(a); return !!(b && b.special === kind); }); } catch (e) { return false; } }

    // レア度ごとの効果の倍率
    const PW = { normal: 1.0, magic: 1.18, rare: 1.4, epic: 1.7, legendary: 2.1 };
    const PREFIX = { normal: ['古びた', 'ふつうの'], magic: ['輝く', '磨かれた'], rare: ['秘められた', '名工の'], epic: ['神秘の', '覇者の'], legendary: ['伝説の', '神話の'] };

    const rnd = (a, b) => a + Math.random() * (b - a);
    const uid = () => 'ac_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 8);

    function ensure(d) { if (!Array.isArray(d.accs)) d.accs = []; if (!Array.isArray(d.accEq)) d.accEq = []; while (d.accEq.length < SLOTS) d.accEq.push(null); d.accEq.length = SLOTS; return d; }
    function rarityPick(luck, minRarity) {
        // 武器のドロップに近い割合（luck が高いほど高レア）
        const order = H().RARITY_ORDER, base = { normal: 56, magic: 30, rare: 11, epic: 2.6, legendary: 0.4 };
        const w = order.map((k, i) => base[k] * (1 + Math.max(0, luck) * i * 0.9));
        const minI = Math.max(0, order.indexOf(minRarity || 'normal'));
        for (let i = 0; i < minI; i++) w[i] = 0;
        let sum = w.reduce((a, b) => a + b, 0), r = Math.random() * sum;
        for (let i = 0; i < order.length; i++) { r -= w[i]; if (r <= 0) return order[i]; }
        return order[order.length - 1];
    }
    // ilvl に合うアクセサリーを1つ作る
    function roll(o) {
        o = o || {}; const il = Math.max(1, o.ilvl || 1);
        let pool = BASES.filter(b => b.tier <= il + 4 && b.tier >= il - 16);
        if (!pool.length) pool = BASES.filter(b => b.tier <= il + 6);
        if (!pool.length) pool = BASES.slice(0, 6);
        const b = pool[Math.floor(Math.random() * pool.length)], rar = rarityPick(o.luck || 0, o.minRarity);
        const pw = Math.round(PW[rar] * rnd(0.94, 1.08) * 100) / 100;
        const pre = PREFIX[rar][Math.floor(Math.random() * PREFIX[rar].length)];
        return { id: uid(), baseId: b.id, name: pre + b.name, rarity: rar, ilvl: il, pw: pw, source: o.source || '', at: Date.now() };
    }
    const baseOf = a => BASE_BY_ID[a && a.baseId] || null;
    function equippedList(d) { ensure(d); return d.accEq.map(id => (id && d.accs.find(a => a.id === id)) || null); }
    function equip(d, id) { ensure(d); const a = d.accs.find(x => x.id === id); if (!a || d.accEq.indexOf(id) >= 0 || equippedList(d).some(x => x && x.baseId === a.baseId)) return false; let i = d.accEq.indexOf(null); if (i < 0) return false; d.accEq[i] = id; return true; }
    function unequip(d, id) { ensure(d); const i = d.accEq.indexOf(id); if (i < 0) return false; d.accEq[i] = null; return true; }
    function sellValue(a) { const idx = H().RARITY_ORDER.indexOf(a.rarity); return Math.max(2, Math.round((5 + a.ilvl * 1.6) * (1 + idx * 1.4))); }
    function sell(d, id) { ensure(d); const i = d.accs.findIndex(x => x.id === id); if (i < 0 || d.accEq.indexOf(id) >= 0 || d.accs[i].locked) return 0; const v = sellValue(d.accs[i]); d.accs.splice(i, 1); return v; }
    function describe(a) {
        const b = baseOf(a); if (!b) return [];
        if (b.special) return [b.desc];
        const m = modsOf(a);
        return Object.keys(m).map(k => modText(k, m[k]));
    }
    window.SBAcc = { SLOTS: SLOTS, BASES: BASES, BASE_BY_ID: BASE_BY_ID, ensure: ensure, roll: roll, baseOf: baseOf, equippedList: equippedList, equip: equip, unequip: unequip, sell: sell, sellValue: sellValue, modsOf: modsOf, describe: describe, PW: PW, makeSpecial: makeSpecial, giveSpecial: giveSpecial, hasSpecial: hasSpecial };
})();
