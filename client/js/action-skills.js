// ============================================================
// アクションバトル用 モジュール式スキル（アルスヌーボー風）
//
//   スキル = 「形(form)」 + 「効果(effects)」 + 「強化(augments)」
//
//   形    : 投射 / レーザー / 斬撃 / 衝撃波 / 流星 / 旋回 / 突き / 一閃 のどれか1つ
//   配置  : （任意）出る場所・向き・大きさ・数を自由に置ける（layout）。大きく・多くするほどエネルギー消費が増える
//   効果  : ヒット時に起きること（ダメージ・燃焼・凍結…）。最大3つ
//   強化  : 形の性能を伸ばす。同じ強化は重ねがけ可（例：レーザーを+2本）。最大4つ
//
// プレイヤーのスキルも敵（ボス含む）のスキルも、同じこの定義で作られ、
// 同じ実行エンジン（action-battle.js）で発動する。
// ============================================================
(function (global) {
    const FORMS = {
        projectile: { name: "投射", icon: "🔮", cost: 20, desc: "弾を撃ち出す。遠距離向き", cd: 1.2 },
        laser:      { name: "レーザー", icon: "🔆", cost: 35, desc: "直線状の光線が敵を貫く", cd: 1.8 },
        slash:      { name: "斬撃", icon: "🌙", cost: 25, desc: "前方に超広い斬撃を放つ", cd: 1.4 },
        nova:       { name: "衝撃波", icon: "💥", cost: 30, desc: "自分を中心に周囲を吹き飛ばす", cd: 1.6 },
        meteor:     { name: "流星", icon: "☄️", cost: 38, desc: "狙った場所に隕石を降らせる。着弾まで少し遅れる範囲攻撃（増殖で落下数が増える）", cd: 2.2 },
        orbit:      { name: "旋回", icon: "🌀", cost: 32, desc: "光球が自分の周りを約3秒回り、触れた敵を連続で斬る（増殖で光球が増える）", cd: 2.0 },
        thrust:     { name: "突き", icon: "🗡️", cost: 28, desc: "前方へ鋭く突き出す。細長く、威力が高い（少し前に踏み込む）", cd: 1.3 },
        // unlock：その形を使うために討伐が必要なステージ（HW の cleared に記録される。討伐済みなら自動で使える）
        barrage:    { name: "包囲弾幕", icon: "🌌", cost: 48, desc: "狙った敵の周りに弾を出して、一斉に襲いかからせる（追尾はしない）", cd: 5.0, unlock: { stageId: "gate_world4", stageName: "機神の門（ゲートキーパー・機構）" } },
        summon:     { name: "ミニオン召喚", icon: "👾", cost: 42, desc: "ミニオンを召喚。自動で敵を追いかけて攻撃し続ける（ダメージ・デバフは敵に、バフ・回復は召喚者に）", cd: 8.0 },
        domain:     { name: "領域", icon: "🔮", cost: 45, desc: "広い領域を展開する。中の敵全員にデバフ・ダメージ、味方には回復・バフを与え続ける", cd: 7.0 },
        flash:      { name: "一閃", icon: "⚡", cost: 40, desc: "一気に瞬間移動して、通り道の敵をまとめて斬り裂く（移動中は無敵）", cd: 1.8 }
    };

    // グリフ（効果）。damage以外は基本的にグリフ工房（action-skills.html）で
    // 対応する素材を組み合わせて作成するまで選べない。self:trueのものは
    // ヒットした相手ではなく発動者自身にかかる（自己強化系グリフ）。
    const EFFECTS = {
        damage:      { name: "ダメージ", icon: "⚔️", cost: 0,  desc: "敵にダメージを与える" },
        burn:        { name: "燃焼", icon: "🔥", cost: 10, desc: "3秒間継続ダメージ" },
        freeze:      { name: "凍結", icon: "❄️", cost: 10, desc: "2秒間移動速度を半減" },
        knockback:   { name: "衝撃", icon: "💨", cost: 5,  desc: "敵を大きく吹き飛ばす" },
        drain:       { name: "吸収", icon: "🩸", cost: 15, desc: "与ダメージの一部でHP回復" },
        stun:        { name: "麻痺", icon: "⚡", cost: 20, desc: "敵を1秒間行動不能にする" },
        poison:      { name: "毒", icon: "🧪", cost: 12, desc: "4秒間、燃焼とは別枠の継続ダメージ" },
        weaken:      { name: "弱体", icon: "🔻", cost: 12, desc: "3秒間、敵の攻撃力を下げる" },
        shatter:     { name: "防御破砕", icon: "🛡️‍💥", cost: 14, desc: "そのヒットだけ敵の防御力を無視しやすくする（威力+15%）" },
        blind:       { name: "目眩まし", icon: "💫", cost: 10, desc: "2.5秒間、敵の攻撃を外れやすくする" },
        petrify:     { name: "石化", icon: "🗿", cost: 26, desc: "敵を1.6秒間、完全に行動不能にする" },
        explosion:   { name: "爆発", icon: "💥", cost: 16, desc: "命中時に追加の爆発ダメージ（+20%）" },
        frostbite:   { name: "凍傷", icon: "🥶", cost: 18, desc: "継続ダメージ＋移動速度低下を同時に与える" },
        soulburn:    { name: "魂焦がし", icon: "👻🔥", cost: 22, desc: "燃焼よりずっと強い継続ダメージ" },
        voidrend:    { name: "虚空裂傷", icon: "🌌", cost: 24, desc: "吸収よりずっと多くHPを吸い取る" },
        chronowarp:  { name: "時間凍結", icon: "⏳", cost: 28, desc: "麻痺よりずっと長く敵の動きを止める" },
        gravity:     { name: "重力", icon: "🌀", cost: 14, desc: "敵を自分の方へ強く引き寄せる" },
        fortify:     { name: "鉄壁の加護", icon: "🛡️", self: true, cost: 10, desc: "3秒間、自分の防御力が上がる" },
        haste:       { name: "疾風の加護", icon: "🌬️", self: true, cost: 10, desc: "3秒間、自分の移動速度が上がる" },
        regenerate:  { name: "再生の加護", icon: "💚", self: true, cost: 14, desc: "4秒間、自分のHPが少しずつ回復する" },
        empower:     { name: "剛力の加護", icon: "💪", self: true, cost: 14, desc: "3秒間、自分の攻撃力が少し上がる（+15%）" },
        barrier:     { name: "障壁の加護", icon: "🔵", self: true, cost: 18, desc: "一定量のダメージを肩代わりするバリアを張る" }
    };

    // forms: この強化が使える形（空なら全部）。stack: 重ねがけできる最大数
    const AUGMENTS = {
        multi:   { name: "増殖", icon: "✚", cost: 15, stack: 3, forms: [], desc: "本数・発数・回数を+1（レーザーが1本増える等）" },
        extend:  { name: "拡大", icon: "⤢", cost: 10, stack: 3, forms: [], desc: "射程・幅・半径が大きくなる" },
        amplify: { name: "増幅", icon: "⬆", cost: 10, stack: 3, forms: [], desc: "威力が+10%" },
        pierce:  { name: "貫通", icon: "➤", cost: 10, stack: 2, forms: ["projectile"], desc: "弾が敵を貫通する" },
        swift:   { name: "迅速", icon: "≫", cost: 5,  stack: 2, forms: [], desc: "弾速上昇＆クールタイム短縮" }
    };

    // ---------- 自由配置（layout） ----------
    // 1つの「配置」= { fw: 前後(px), sd: 左右(px。＋が右), a: 向き(度。0=狙った方向), s: 大きさ(0.5〜2.5) }
    // 位置・向きは、スキルを撃った瞬間の自分の位置と狙った向きが基準。大きく・多くするほど消費エネルギーが増える。
    const MAX_PIECES = 8;
    // 形の解放：討伐が必要な形は、そのステージをクリアしていれば使える（HW の cleared を参照）
    function isFormUnlocked(key) {
        const f = FORMS[key]; if (!f) return false;
        if (f.cls) return !!(global.ClassSys && global.ClassSys.isFormUnlocked(key));      // 職業専用の形：その職業のツリーで解放したものだけ
        if (!f.unlock) return true;
        try { const h = JSON.parse(localStorage.getItem("sbHack") || "{}"); return !!(h.cleared && h.cleared[f.unlock.stageId]); } catch (e) { return false; }
    }
    const LAYOUT_RANGE = { fw: [-150, 450], sd: [-300, 300], a: [-180, 180], s: [0.5, 2.5] };
    function defaultPiece(form) { return { fw: form === "meteor" ? 260 : 0, sd: 0, a: 0, s: 1 }; }
    function normLayout(layout, form) {
        if (!Array.isArray(layout) || !layout.length) return null;
        const def = defaultPiece(form), R = LAYOUT_RANGE;
        const num = (v, d) => (isFinite(Number(v)) && v !== null && v !== "") ? Number(v) : d;
        const cl = (v, r) => Math.max(r[0], Math.min(r[1], v));
        return layout.slice(0, MAX_PIECES).map(pc => pc = pc || {}).map(pc => ({
            fw: Math.round(cl(num(pc.fw, def.fw), R.fw)), sd: Math.round(cl(num(pc.sd, def.sd), R.sd)),
            a: Math.round(cl(num(pc.a, def.a), R.a)), s: Math.round(cl(num(pc.s, def.s), R.s) * 10) / 10
        }));
    }
    // 配置1つぶんの消費の重み：大きいほど急に重くなる（大きさ1.0で1、2.0で約2.6、0.5で約0.38）。数が増えるほど、さらに上乗せ
    function pieceWeight(pc) { return Math.pow(pc.s, 1.4); }
    function layoutCostFactor(layout) {
        let sum = 0; layout.forEach(pc => sum += pieceWeight(pc));
        return sum * (1 + 0.08 * (layout.length - 1));
    }

    const MAX_EFFECTS = 3;      // 特殊ステータスが低いとき（初期）のグリフ枠
    const MAX_AUGMENTS = 4;

    // 特殊ステータスが高いほど、1つのスキルに入れられるグリフ（効果）の数が増える：3 → 最大6
    //   特殊 150 以上で4つ / 1,000 以上で5つ / 5,000 以上で6つ
    const GLYPH_SLOT_STEPS = [[5000, 6], [1000, 5], [150, 4]];
    function playerSpecial() {
        try {
            const p = (typeof getPlayerData === "function") ? getPlayerData() : null;
            if (!p) return 0;
            const s = (typeof getStatsFromPlayer === "function") ? getStatsFromPlayer(p, true) : null;
            return Number((s && s.special) != null ? s.special : p.special) || 0;
        } catch (e) { return 0; }
    }
    function maxEffectsFor(special) {
        for (const st of GLYPH_SLOT_STEPS) if (special >= st[0]) return st[1];
        return MAX_EFFECTS;
    }
    function maxEffects() { return maxEffectsFor(playerSpecial()); }
    // ★スキルは「火力増強」ではなく「特殊な攻撃手段」（範囲・状態異常・移動・設置など、通常攻撃にできないことをするもの）。
    //   ダメージは、通常攻撃を基準にした控えめな値にそろえる。特殊ステータス（以前の1/3）・「スキル威力+%」で火力が伸びすぎないようにしてある。
    //   SKILL_DMG_RATIO：スキルの与ダメージ全体にかかる倍率（下げるほど、スキルは火力ではなく効果が持ち味になる）
    //   SKILL_PCT_RATE：装備・職業の「スキル威力+x%」が実際に効く割合（x%の25%だけ）。上乗せの上限は +50%
    const SKILL_DMG_RATIO = 0.45;
    const SKILL_PCT_RATE = 0.25, SKILL_PCT_CAP = 0.5;
    function skillDamageMul(skillPct) { return SKILL_DMG_RATIO * (1 + Math.min(SKILL_PCT_CAP, Math.max(0, Number(skillPct) || 0) * SKILL_PCT_RATE)); }
    // 特殊ステータスによるスキル火力の倍率：以前（1 + 特殊/300）の3分の1の効き方（特殊900で2倍）。エネルギー上限・グリフ枠にも効く
    function skillPowerFor(special) { return 1 + special / 900; }
    // エネルギーの上限（stage.js と同じ式）：特殊50で100、倍になるごとに+30
    function energyMaxFor(special) { return Math.round(100 + 30 * Math.log2(Math.max(1, special / 50))); }

    // グリフ工房のレシピ：このグリフ（効果）を作成・解放するのに必要な素材。
    // 素材IDはclient/js/materials.jsのMATERIAL_DATAに実在するものを使用。
    // damage/burn/freeze/knockback/drain/stunは最初から使える基本グリフなので
    // レシピ不要（GLYPH_RECIPESに無いキーは「最初から解放済み」扱い）。
    const GLYPH_RECIPES = {
        poison:     [{ id: "poison_fang", count: 2 }, { id: "hydra_venom", count: 1 }],
        weaken:     [{ id: "cursed_thread", count: 2 }, { id: "dark_essence", count: 1 }],
        shatter:    [{ id: "rock_fragment", count: 2 }, { id: "titan_stone", count: 1 }],
        blind:      [{ id: "bat_wing", count: 2 }, { id: "ghost_essence", count: 1 }],
        petrify:    [{ id: "basilisk_eye", count: 1 }, { id: "chimera_eye", count: 1 }],
        explosion:  [{ id: "fire_crystal", count: 2 }, { id: "elemental_core", count: 1 }],
        frostbite:  [{ id: "ice_shard", count: 2 }, { id: "frost_core", count: 1 }],
        soulburn:   [{ id: "eternal_flame", count: 1 }, { id: "dragon_heart", count: 1 }],
        voidrend:   [{ id: "void_essence", count: 1 }, { id: "abyss_gem", count: 1 }],
        chronowarp: [{ id: "time_sand", count: 1 }, { id: "star_fragment", count: 1 }],
        gravity:    [{ id: "gravity_orb", count: 1 }, { id: "moon_stone", count: 1 }],
        fortify:    [{ id: "turtle_shell", count: 2 }, { id: "titan_stone", count: 1 }],
        haste:      [{ id: "crow_feather", count: 2 }, { id: "storm_feather", count: 1 }],
        regenerate: [{ id: "phoenix_feather", count: 1 }, { id: "herb_leaf", count: 3 }],
        empower:    [{ id: "lightning_gem", count: 2 }, { id: "storm_feather", count: 1 }],
        barrier:    [{ id: "crystal_shard", count: 2 }, { id: "elemental_core", count: 1 }]
    };
    const DEFAULT_UNLOCKED_GLYPHS = ["damage", "burn", "freeze", "knockback", "drain", "stun"];
    const KEY_GLYPHS = "sb_unlocked_glyphs";

    function classGlyphKeys() { try { return global.ClassSys ? global.ClassSys.unlockedGlyphKeys() : []; } catch (e) { return []; } }
    function loadUnlockedGlyphs() {
        let base = DEFAULT_UNLOCKED_GLYPHS.slice();
        try {
            const raw = JSON.parse(localStorage.getItem(KEY_GLYPHS) || "null");
            if (Array.isArray(raw) && raw.length) base = Array.from(new Set(raw.concat(DEFAULT_UNLOCKED_GLYPHS)));
        } catch (e) { /* 壊れていたら初期化 */ }
        return base.concat(classGlyphKeys().filter(k => base.indexOf(k) < 0));       // 職業専用のグリフ（ツリーで解放したもの）
    }
    function saveUnlockedGlyphs(list) { localStorage.setItem(KEY_GLYPHS, JSON.stringify(list)); }
    function isGlyphUnlocked(key) { return loadUnlockedGlyphs().indexOf(key) !== -1; }

    // 素材を消費してグリフを作成する。playerMaterials: { materialId: count, ... }
    // 戻り値: { success, reason } / 成功時は呼び出し側がplayer.materialsを更新する必要がある
    function craftGlyph(key, playerMaterials) {
        const recipe = GLYPH_RECIPES[key];
        if (!recipe) return { success: false, reason: "no_recipe" };
        if (isGlyphUnlocked(key)) return { success: false, reason: "already_unlocked" };
        for (const r of recipe) {
            if ((playerMaterials[r.id] || 0) < r.count) return { success: false, reason: "missing_material", need: r };
        }
        const consumed = {};
        recipe.forEach(r => { consumed[r.id] = r.count; });
        const unlocked = loadUnlockedGlyphs();
        unlocked.push(key);
        saveUnlockedGlyphs(unlocked);
        return { success: true, consumed: consumed };
    }

    // スキルの定義を検証・正規化する
    function normalize(skill, restrictToUnlocked) {
        if (skill && skill.kind === "code") return normCode(skill);      // 固有能力（AIが書いたコード）
        const s = Object.assign({ id: "", name: "スキル", form: "projectile", effects: ["damage"], augments: [] }, skill || {});
        if (!FORMS[s.form]) s.form = "projectile";
        if (FORMS[s.form].cls && !isFormUnlocked(s.form)) s.form = "projectile";      // 職業を変えて、使えなくなった専用の形は、投射に戻す
        const isClassForm = !!FORMS[s.form].cls;
        const unlocked = restrictToUnlocked ? loadUnlockedGlyphs() : null;
        const classOk = (e) => !EFFECTS[e].cls || classGlyphKeys().indexOf(e) !== -1;   // 職業専用のグリフは、ツリーで解放して、その職業を選んでいる間だけ
        s.effects = (s.effects || []).filter((e, i, a) => EFFECTS[e] && a.indexOf(e) === i && classOk(e) && (!unlocked || unlocked.indexOf(e) !== -1)).slice(0, maxEffects());
        if (!s.effects.length) s.effects = ["damage"];
        const aug = [];
        (s.augments || []).forEach(a => {
            const def = AUGMENTS[a];
            if (!def) return;
            if (def.forms.length && def.forms.indexOf(s.form) === -1) return;
            if (isClassForm && a !== "amplify" && a !== "swift") return;                  // 職業専用の形に効くのは、増幅と迅速だけ
            if (aug.filter(x => x === a).length >= def.stack) return;
            if (aug.length >= MAX_AUGMENTS) return;
            aug.push(a);
        });
        s.augments = aug;
        const lay = isClassForm ? null : normLayout(s.layout, s.form);
        // 属性（elements.js の ID。無い・不正なら無属性）
        if (s.element && !(window.SBElem && SBElem.ELEMS[s.element])) delete s.element;
        if (!s.element) delete s.element;
        if (lay) { s.layout = lay; s.augments = s.augments.filter(a => a !== "multi"); }   // 自由配置のときは、数は配置で決める（増殖は使わない）
        else delete s.layout;
        return s;
    }

    function countAug(s, key) { return s.augments.filter(a => a === key).length; }

    // 実際の性能を計算する（プレイヤーも敵も共通）
    function compute(skillInput) {
        const s = normalize(skillInput);
        if (s.kind === "code") return computeCode(s);
        const multi = countAug(s, "multi"), extend = countAug(s, "extend"),
              amplify = countAug(s, "amplify"), pierce = countAug(s, "pierce"), swift = countAug(s, "swift");

        let cost = FORMS[s.form].cost * (s.layout ? layoutCostFactor(s.layout) : 1) * (s.element ? 1.12 : 1);   // 属性を付けると少し重い
        s.effects.forEach(e => cost += EFFECTS[e].cost);
        s.augments.forEach(a => cost += AUGMENTS[a].cost);

        const dmgMult = (1 + 0.10 * amplify);
        const cooldown = Math.max(0.6, (FORMS[s.form].cd + cost * 0.02) * (1 - 0.15 * swift));
        const count = s.layout ? s.layout.length : 1 + multi;

        // 職業専用の形（完全に新しい動き。class-forms.js が実装）：既存の形の数値ではなく、形ごとの定義で決まる
        if (FORMS[s.form] && FORMS[s.form].cls) {
            const F = FORMS[s.form];
            const dmgMultC = (1 + 0.10 * amplify);
            const cooldownC = Math.max(0.6, (F.cd + cost * 0.02) * (1 - 0.15 * swift));
            const pc = { form: s.form, classForm: s.form, count: 1, dmgMult: dmgMultC, effects: s.effects.slice(), baseMult: F.dmg || 1, range: 480, element: s.element || null, pieces: null, custom: false };
            return { skill: s, cost: Math.round(cost), cooldown: cooldownC, params: pc };
        }

        const p = { form: s.form, count: count, dmgMult: dmgMult, effects: s.effects.slice() };
        if (s.form === "projectile") {
            Object.assign(p, {
                speed: 420 * (1 + 0.3 * swift), radius: 11 * (1 + 0.25 * extend),
                pierce: pierce > 0 ? 1 + pierce * 2 : 0, spread: 0.2, baseMult: 1.7, range: 640
            });
        } else if (s.form === "laser") {
            Object.assign(p, {
                length: Math.min(760, 440 * (1 + 0.3 * extend)), width: 24 * (1 + 0.2 * extend),
                spread: 0.26, baseMult: 1.9, duration: 0.35, range: 440 * (1 + 0.3 * extend)
            });
        } else if (s.form === "slash") {
            Object.assign(p, {
                radius: 135 * (1 + 0.3 * extend), arc: Math.min(Math.PI * 1.7, Math.PI * (1.05 + 0.15 * extend)),
                baseMult: 2.2, delay: 0.2, range: 135 * (1 + 0.3 * extend)
            });
        } else if (s.form === "nova") {
            Object.assign(p, {
                radius: 150 * (1 + 0.3 * extend), baseMult: 2.0, delay: 0.28, range: 150 * (1 + 0.3 * extend)
            });
        } else if (s.form === "meteor") {
            // count = 隕石の数。1発目は狙った場所、2発目以降はその周りにばらけて落ちる
            Object.assign(p, {
                radius: 85 * (1 + 0.25 * extend), baseMult: 2.4, delay: 0.55, stagger: 0.25, range: 560
            });
        } else if (s.form === "orbit") {
            // 光球が orbs 個、半径 orbitR で duration 秒まわる。同じ敵には tick 秒に1回ヒット
            Object.assign(p, {
                orbs: 2 + multi, orbitR: 95 * (1 + 0.25 * extend), duration: 3.0, tick: 0.4, spin: 4.2,
                baseMult: 0.85, range: 95 * (1 + 0.25 * extend) + 20
            });
        } else if (s.form === "thrust") {
            // 突き：細長い当たり判定が前に伸びる（敵を貫く）。撃つと少し前に踏み込む
            Object.assign(p, {
                length: 300 * (1 + 0.3 * extend), width: 34 * (1 + 0.2 * extend), baseMult: 2.6,
                delay: 0.18, lunge: 60, range: 300 * (1 + 0.3 * extend)
            });
        } else if (s.form === "flash") {
            // 一閃：dist ぶん一気に瞬間移動して、通り道の幅 width の範囲を斬る。数が複数なら連続で移動する
            Object.assign(p, {
                dist: 340 * (1 + 0.3 * extend), width: 56, baseMult: 3.0, delay: 0.2, range: 340 * (1 + 0.3 * extend)
            });
        }
        if (s.form === "barrage") {
            // 包囲弾幕：狙った敵の周り（半径 ringR）の円周に弾を bullets 個、waves 回に分けて出し、敵へ向かって飛ばす。1発ごとに baseMult
            Object.assign(p, { bullets: 20, ringR: 170 * (1 + 0.2 * extend), speed: 540, bulletR: 9, waves: 3, waveGap: 0.13, baseMult: 0.075, range: 760 });   // 弱体化：弾20発×3波×0.075倍（以前は24発×4波×0.13倍）
        }
        if (s.form === "summon") {
            // ミニオン召喚：duration 秒間、数ぶんのミニオンが敵を追いかけて殴る（1発ごとに baseMult。同じ敵への麻痺系は2.5秒に1回）
            Object.assign(p, { duration: 10 * (1 + 0.3 * extend), speed: 240, atkCd: 1.1, baseMult: 0.14, range: 70 });   // 弱体化：10秒間・1.1秒ごとに0.14倍（以前は16秒・0.9秒ごと・0.2倍）
        }
        if (s.form === "domain") {
            // 領域：広い範囲を duration 秒間展開。tick ごとに、中の敵へダメージとデバフ、中の味方へ回復・バフ（baseMult は1回あたり）
            Object.assign(p, { radius: 280 * (1 + 0.3 * extend), duration: 9, tick: 0.8, baseMult: 0.16, range: 280 * (1 + 0.3 * extend) });   // 弱体化：半径280・9秒間・0.8秒ごとに0.16倍（以前は半径330・12秒・0.6秒ごと・0.3倍）
        }
        // 実際に出る「配置」の一覧（自由配置が無いときは、突き・一閃だけ数ぶんの標準配置を作る）
        p.element = s.element || null;
        if (s.layout) { p.pieces = s.layout.map(pc => Object.assign({}, pc)); p.custom = true; }
        else if (s.form === "barrage") {
            p.pieces = [];     // 輪の数ぶん（位置は、狙った敵からのずれ）
            for (let i = 0; i < count; i++) p.pieces.push({ fw: 0, sd: 0, a: 0, s: 1 });
            p.custom = false;
        } else if (s.form === "summon") {
            p.pieces = [];     // 数ぶん、自分の周りに円形に出る
            for (let i = 0; i < count; i++) { const an = i * Math.PI * 2 / count; p.pieces.push({ fw: Math.round(Math.cos(an) * 80), sd: Math.round(Math.sin(an) * 80), a: 0, s: 1 }); }
            p.custom = false;
        } else if (s.form === "domain") {
            p.pieces = [];     // 増殖すると、領域が中心＋左右にもう1つずつ増える
            for (let i = 0; i < count; i++) p.pieces.push({ fw: i === 0 ? 0 : 220, sd: i === 0 ? 0 : (i % 2 ? 1 : -1) * Math.ceil(i / 2) * 260, a: 0, s: 1 });
            p.custom = false;
        } else if (s.form === "thrust" || s.form === "flash") {
            p.pieces = [];
            const zig = [0, 40, -40, 80, -80];
            for (let i = 0; i < count; i++) p.pieces.push({ fw: 0, sd: 0, a: s.form === "flash" ? (zig[i % zig.length]) : 0, s: 1 });
            p.custom = false;
        } else { p.pieces = null; p.custom = false; }
        return { skill: s, cost: Math.round(cost), cooldown: cooldown, params: p };
    }

    function describe(skillInput) {
        const c = compute(skillInput);
        const s = c.skill;
        const parts = [FORMS[s.form].name];
        if (c.params.count > 1) parts.push("×" + c.params.count);
        if (s.layout) parts.push("自由配置");
        if (s.element && window.SBElem && SBElem.ELEMS[s.element]) parts.push(SBElem.ELEMS[s.element].icon + SBElem.ELEMS[s.element].name + "属性");
        s.effects.forEach(e => parts.push(EFFECTS[e].name));
        const augCount = {};
        s.augments.forEach(a => augCount[a] = (augCount[a] || 0) + 1);
        Object.keys(augCount).forEach(a => parts.push(AUGMENTS[a].name + (augCount[a] > 1 ? "×" + augCount[a] : "")));
        return parts.join(" / ");
    }

    // ---------- 保存（プレイヤーデータ本体とは別のlocalStorageキーに保存する） ----------
    const KEY_SKILLS = "sb_action_skills";
    const KEY_LOADOUT = "sb_action_loadout";

    const STARTER_SKILLS = [
        { id: "starter_wide_slash", name: "ワイドスラッシュ", form: "slash", effects: ["damage"], augments: ["extend"] },
        { id: "starter_laser", name: "レーザービーム", form: "laser", effects: ["damage"], augments: [] },
        { id: "starter_fire_bolt", name: "ファイアボルト", form: "projectile", effects: ["damage", "burn"], augments: [] },
        { id: "starter_shockwave", name: "ショックウェーブ", form: "nova", effects: ["damage", "knockback"], augments: [] }
    ];

    function loadSkills() {
        let base = null;
        try {
            const raw = JSON.parse(localStorage.getItem(KEY_SKILLS) || "null");
            if (Array.isArray(raw) && raw.length) base = raw.filter(x => x && x.kind !== "code").map(normalize);
        } catch (e) { /* 壊れていたら初期スキルに戻す */ }
        if (!base) base = STARTER_SKILLS.map(normalize);
        return base.concat(innateSkills());      // 固有能力は、一覧の末尾に並ぶ（保存はしない）
    }
    function saveSkills(list) { localStorage.setItem(KEY_SKILLS, JSON.stringify(list.filter(x => !(x && (x.innate || x.kind === "code"))).map(normalize))); }

    function loadLoadout() {
        const skills = loadSkills();
        let ids = [];
        try { ids = JSON.parse(localStorage.getItem(KEY_LOADOUT) || "[]"); } catch (e) { ids = []; }
        if (!Array.isArray(ids) || !ids.length) ids = skills.slice(0, 4).map(s => s.id);
        return ids.slice(0, 4).map(id => skills.find(s => s.id === id) || null);
    }
    function saveLoadout(ids) { localStorage.setItem(KEY_LOADOUT, JSON.stringify((ids || []).slice(0, 4))); }
    function newId() { return "sk_" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6); }

    // ---------- 敵（ボス含む）のスキル ----------
    // プレイヤーと同じ形式。強い敵ほど強化がたくさん付く。
    const ENEMY_POOL = [
        { name: "衝撃波", form: "nova", effects: ["damage", "knockback"], augments: [] },
        { name: "ダークレーザー", form: "laser", effects: ["damage"], augments: [] },
        { name: "魔弾", form: "projectile", effects: ["damage"], augments: [] },
        { name: "大薙ぎ", form: "slash", effects: ["damage"], augments: ["extend"] },
        { name: "火炎弾", form: "projectile", effects: ["damage", "burn"], augments: ["multi"] },
        { name: "氷結の波動", form: "nova", effects: ["damage", "freeze"], augments: ["extend"] },
        { name: "雷光の連撃", form: "laser", effects: ["damage", "stun"], augments: ["multi"] },
        { name: "連続斬り", form: "slash", effects: ["damage"], augments: ["multi"] },
        { name: "拡散魔弾", form: "projectile", effects: ["damage"], augments: ["multi", "multi"] },
        { name: "終焉の光条", form: "laser", effects: ["damage", "burn"], augments: ["multi", "multi", "extend"] },
        { name: "破滅の大津波", form: "nova", effects: ["damage", "knockback", "stun"], augments: ["extend", "extend", "multi"] },
        { name: "冥府の大鎌", form: "slash", effects: ["damage", "drain"], augments: ["extend", "extend", "multi"] }
    ];

    // bosses.json（サーバー側データ）に元から定義されていた各ボスの固有スキルを、
    // アクションバトルの形（投射/レーザー/斬撃/衝撃波）+効果+強化に翻案したもの。
    // 名前・演出は本来のスキルをそのまま使い、「このボスだけの専用スキル」を再現する。
    const BOSS_UNIQUE_SKILLS = {
        goblin_king: [
            { name: "ゴブリンラッシュ", form: "slash", effects: ["damage"], augments: ["multi"] },
            { name: "王の号令", form: "nova", effects: ["damage", "knockback"], augments: [] }
        ],
        forest_witch: [
            { name: "呪いの霧", form: "nova", effects: ["damage", "freeze"], augments: ["extend"] },
            { name: "ヘクスボルト", form: "projectile", effects: ["damage"], augments: ["amplify"] }
        ],
        orc_warlord: [
            { name: "ウォーハンマー", form: "slash", effects: ["damage"], augments: ["amplify"] },
            { name: "ウォークライ", form: "nova", effects: ["damage", "knockback"], augments: ["extend"] }
        ],
        rock_troll: [
            { name: "ロックスマッシュ", form: "slash", effects: ["damage", "knockback"], augments: ["amplify"] },
            { name: "石化の咆哮", form: "nova", effects: ["damage", "freeze"], augments: ["extend"] }
        ],
        shadow_serpent: [
            { name: "ポイズンバイト", form: "projectile", effects: ["damage", "burn"], augments: [] },
            { name: "シャドウダイブ", form: "slash", effects: ["damage"], augments: ["swift"] }
        ],
        sand_worm: [
            { name: "サンドストーム", form: "nova", effects: ["damage", "freeze"], augments: ["extend"] },
            { name: "バーストダイブ", form: "projectile", effects: ["damage"], augments: ["amplify", "swift"] }
        ],
        ice_golem: [
            { name: "アイスプリズン", form: "nova", effects: ["damage", "freeze"], augments: ["extend", "extend"] },
            { name: "ブリザードブレス", form: "laser", effects: ["damage", "freeze"], augments: ["amplify"] }
        ],
        thunder_garuda: [
            { name: "サンダーストライク", form: "laser", effects: ["damage", "stun"], augments: ["amplify"] },
            { name: "疾風の舞", form: "projectile", effects: ["damage"], augments: ["swift", "swift"] }
        ],
        flame_dragon: [
            { name: "インフェルノ", form: "nova", effects: ["damage", "burn"], augments: ["amplify", "extend"] },
            { name: "ドラゴニックロア", form: "laser", effects: ["damage", "burn"], augments: ["extend"] }
        ],
        kraken: [
            { name: "テンタクルバインド", form: "nova", effects: ["damage", "stun"], augments: ["extend"] },
            { name: "深海の渦潮", form: "nova", effects: ["damage", "knockback"], augments: ["amplify", "extend"] }
        ],
        abyssal_knight: [
            { name: "ソウルドレイン", form: "slash", effects: ["damage", "drain"], augments: [] },
            { name: "ヴォイドスラッシュ", form: "slash", effects: ["damage"], augments: ["amplify", "amplify"] }
        ],
        blood_count: [
            { name: "ブラッドサック", form: "projectile", effects: ["damage", "drain"], augments: [] },
            { name: "ミッドナイトウェイブ", form: "nova", effects: ["damage"], augments: ["amplify", "amplify", "extend"] }
        ],
        celestial_guardian: [
            { name: "ジャッジメント", form: "laser", effects: ["damage", "stun"], augments: ["amplify", "amplify"] },
            { name: "スターアルケミー", form: "nova", effects: ["damage", "knockback"], augments: ["extend", "multi"] }
        ],
        fallen_lucifer: [
            { name: "ダークジャッジメント", form: "laser", effects: ["damage", "burn"], augments: ["amplify", "amplify", "multi"] },
            { name: "フォールンプロテクション", form: "nova", effects: ["damage", "stun"], augments: ["extend", "extend"] }
        ],
        abyss_warden: [
            { name: "ジ・インファーナル", form: "laser", effects: ["damage", "burn"], augments: ["amplify", "amplify", "multi", "extend"] },
            { name: "アフェスト・ベルゼバブ", form: "nova", effects: ["damage", "knockback", "stun"], augments: ["extend", "extend", "multi"] }
        ]
    };

    function hashStr(str) {
        let h = 0;
        for (let i = 0; i < str.length; i++) h = (h * 31 + str.charCodeAt(i)) | 0;
        return Math.abs(h);
    }

    // tier: "normal" | "elite" | "boss"
    function enemySkillsFor(enemyId, tier) {
        // 地域ボスは、本来のbosses.jsonに定義されている自分専用のスキルを使う
        if (tier === "boss" && BOSS_UNIQUE_SKILLS[enemyId]) {
            return BOSS_UNIQUE_SKILLS[enemyId].map((s, i) => normalize(Object.assign({ id: "boss_" + enemyId + "_" + i }, s)));
        }

        const h = hashStr(String(enemyId || "x"));
        const pick = (offset, from, to) => {
            const span = to - from + 1;
            return ENEMY_POOL[from + ((h >> offset) + offset * 7) % span];
        };
        const out = [];
        if (tier === "boss") {
            out.push(pick(0, 4, 8), pick(3, 6, 10), pick(5, 8, 11));
        } else if (tier === "elite") {
            out.push(pick(0, 0, 5), pick(4, 3, 8));
        } else {
            if (h % 5 !== 0) out.push(pick(0, 0, 3));
        }
        return out.map((s, i) => normalize(Object.assign({ id: "enemy_" + i }, s)));
    }

    // 職業システム（classes.js）が、専用の形とグリフを登録する。action-skills.js と classes.js のどちらが先に読まれても動く
    function registerClass(classes) {
        (classes || []).forEach(c => {
            c.forms.forEach(f => { if (!FORMS[f.key]) FORMS[f.key] = { name: f.name, icon: f.icon, cost: f.cost, desc: f.desc + "（" + c.name + "専用）", cd: f.cd, dmg: f.dmg, cls: c.id }; });
            c.glyphs.forEach(g => { if (!EFFECTS[g.key]) EFFECTS[g.key] = { name: g.name, icon: g.icon, cost: g.tpl === "self" ? 10 : 12, desc: g.desc + "（" + c.name + "専用）", self: g.tpl === "self" ? true : undefined, cls: c.id }; });
        });
    }
    if (global.ClassSys) registerClass(global.ClassSys.CLASSES);

    // ============================================================
    //  固有能力（1キャラ1つ。AIが「原理」と、基本能力1＋応用能力3を、戦闘中に動くコードごと作る）
    //   ・強さの数字（消費・クールタイム・威力の上限）は、AIではなく、ここの表（階級 TIERS と 制約 CONSTRAINTS）が決める
    //   ・制約が重いほど威力が上がる。習熟度（勉強30分ごとに+1）が上がると、制約の重さが軽くなり、威力が少し伸びる
    //   ・保存先 localStorage "sbInnate"：{ v:2, standard: 固有能力|null, season: 固有能力|null }（キャラごと）
    //   ・安全：AIのコードは、client/js/innate-runtime.js の隔離環境（iframe）の中だけで動く
    // ============================================================
    const INNATE_KEY = "sbInnate";
    const INNATE_MASTERY_MAX = 10;
    const INNATE_SEC_PER_MASTERY = 1800;      // 勉強30分ごとに習熟度+1
    const INNATE_EXTRA_AT = [3, 6];           // 習熟度3と6で、応用能力を1枠ずつ追加できる
    // 階級：消費・クールタイム（秒）・威力の予算（基準ダメージの何倍ぶんまで攻撃できるか）
    const INNATE_TIERS = {      // 威力の予算は、AIへの指示文(InnateCodeManager の API_DOC)の目安と同じ値
        1: { name: "階級1", cost: 20, cd: 1.8, budget: 1.4 },
        2: { name: "階級2", cost: 30, cd: 3.0, budget: 2.2 },
        3: { name: "階級3", cost: 44, cd: 4.6, budget: 3.2 },
        4: { name: "階級4", cost: 64, cd: 7.5, budget: 4.6 }
    };
    // 制約：w=重さ（強いほど威力が上がる）。同じ group は1つだけ。AIは「少し厳しめ」の制約をつけて作る
    const INNATE_CONSTRAINTS = {
        slow:      { name: "詠唱が遅い",       icon: "🐌", w: 1, group: "cast",  desc: "発動までに溜め時間がかかる（約0.6秒）", castDelay: 0.6 },
        veryslow:  { name: "詠唱がとても遅い", icon: "🐢", w: 2, group: "cast",  desc: "発動までの溜め時間が長い（約1.3秒）", castDelay: 1.3 },
        heavy:     { name: "消費が重い",       icon: "⚖️", w: 1, group: "cost",  desc: "エネルギー消費が1.5倍", costMul: 1.5 },
        veryheavy: { name: "消費がとても重い", icon: "🪨", w: 2, group: "cost",  desc: "エネルギー消費が2.2倍", costMul: 2.2 },
        narrow:    { name: "範囲が狭い",       icon: "🎯", w: 1, group: "range", desc: "効果の範囲・距離が7割", rangeMul: 0.7 },
        pointblank:{ name: "超近距離のみ",     icon: "🤏", w: 2, group: "range", desc: "効果の範囲・距離が半分", rangeMul: 0.5 },
        longcd:    { name: "再使用が遅い",     icon: "⏳", w: 1, group: "cd",    desc: "クールタイムが1.6倍", cdMul: 1.6 },
        verylongcd:{ name: "再使用がとても遅い", icon: "⌛", w: 2, group: "cd",  desc: "クールタイムが2.4倍", cdMul: 2.4 },
        blood:     { name: "血の代償",         icon: "🩸", w: 1, group: "price", desc: "発動のたびに最大HPの6%を失う（HP1は残る）", hpCost: 0.06 },
        bloodpact: { name: "血の誓約",         icon: "🩸", w: 2, group: "price", desc: "発動のたびに最大HPの12%を失う（HP1は残る）", hpCost: 0.12 }
    };
    const _clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
    const innateKey = () => { try { const d = JSON.parse(localStorage.getItem("sbSeason") || "null"); return d && d.active === "season" ? "season" : "standard"; } catch (e) { return "standard"; } };
    function currentMode() { return innateKey(); }
    function readInnateStore() { try { const d = JSON.parse(localStorage.getItem(INNATE_KEY) || "null"); if (d && typeof d === "object" && d.v === 2) return d; } catch (e) { /* 壊れていたら空 */ } return { v: 2, standard: null, season: null }; }
    function getInnate() { const d = readInnateStore(); const a = d[innateKey()]; return a && a.base ? a : null; }
    function saveInnate(a) { const d = readInnateStore(); d[innateKey()] = a || null; try { localStorage.setItem(INNATE_KEY, JSON.stringify(d)); } catch (e) { console.warn("[Innate] 保存できませんでした", e); } }
    function playerStudySeconds() { try { const p = JSON.parse(localStorage.getItem("player") || "null"); return p ? Number(p.totalStudySeconds) || 0 : 0; } catch (e) { return 0; } }
    function innateMastery(a) {
        if (!a) return 0;
        const gain = Math.max(0, playerStudySeconds() - (Number(a.studyBase) || 0));
        return _clamp(Math.floor(gain / INNATE_SEC_PER_MASTERY), 0, INNATE_MASTERY_MAX);
    }
    function innateExtraSlots(a) { const m = innateMastery(a); return INNATE_EXTRA_AT.filter(x => m >= x).length; }
    // いまの固有能力を、スキル一覧に並べる形にする（id・種別・役割をつける）
    function innateSkills() {
        const a = getInnate(); if (!a) return [];
        const mk = (sk, id, role) => normCode(Object.assign({}, sk, { id: id, role: role, innate: true, kind: "code", element: sk.element || a.element }));
        const out = [mk(a.base, a.id + "_base", "base")];
        (a.apps || []).forEach((sk, i) => out.push(mk(sk, a.id + "_app" + (i + 1), "app")));
        (a.extra || []).slice(0, innateExtraSlots(a)).forEach((sk, i) => out.push(mk(sk, a.id + "_ex" + (i + 1), "app")));
        return out;
    }
    function normCode(sk) {
        const tier = _clamp(Math.round(Number(sk.tier) || 1), 1, 4);
        const cons = [], used = {};
        (Array.isArray(sk.constraints) ? sk.constraints : []).forEach(k => { const d = INNATE_CONSTRAINTS[k]; if (d && !used[d.group]) { used[d.group] = true; cons.push(k); } });
        const o = { id: String(sk.id || ""), name: String(sk.name || "固有能力").slice(0, 14), desc: String(sk.desc || "").slice(0, 80), lore: String(sk.lore || "").slice(0, 80), kind: "code", innate: !!sk.innate, role: sk.role === "base" ? "base" : "app",
            passive: sk.passive === true, tier: tier, constraints: cons, code: String(sk.code || ""), form: "projectile", effects: ["damage"], augments: [] };
        if (sk.element && window.SBElem && SBElem.ELEMS[sk.element]) o.element = sk.element;
        return o;
    }
    // コード型スキルの性能：階級が土台、制約が重いほど威力が上がる（代わりに不便になる）。習熟度で制約が軽くなる
    function computeCode(s) {
        const T = INNATE_TIERS[s.tier] || INNATE_TIERS[1], m = s.innate ? innateMastery(getInnate()) : 0, ease = 1 - 0.04 * m;
        let W = 0, castDelay = 0, costMul = 1, cdMul = 1, rangeMul = 1, hpCost = 0;
        s.constraints.forEach(k => {
            const c = INNATE_CONSTRAINTS[k]; if (!c) return; W += c.w;
            if (c.castDelay) castDelay = Math.max(castDelay, c.castDelay * ease);
            if (c.costMul) costMul *= 1 + (c.costMul - 1) * ease;
            if (c.cdMul) cdMul *= 1 + (c.cdMul - 1) * ease;
            if (c.rangeMul) rangeMul *= 1 - (1 - c.rangeMul) * ease;
            if (c.hpCost) hpCost += c.hpCost * ease;
        });
        const budget = T.budget * (1 + 0.1 * W) * (1 + 0.03 * m);
        return {
            skill: s, cost: Math.min(95, Math.round(T.cost * costMul)), cooldown: T.cd * cdMul,      // 消費の上限95：エネルギー上限(100〜)を超えて「撃てない能力」にならないように
            params: { form: "projectile", count: 1, dmgMult: 1, baseMult: 1, effects: ["damage"], element: s.element || null, pieces: null, custom: false, kind: "code",
                innate: { tier: s.tier, budget: budget, rangeMul: rangeMul, castDelay: castDelay, hpCost: hpCost, passive: s.passive, mastery: m, weight: W } }
        };
    }

    global.ActionSkills = {
        INNATE_CONSTRAINTS, INNATE_TIERS, INNATE_EXTRA_AT, INNATE_MASTERY_MAX, INNATE_SEC_PER_MASTERY, currentMode, getInnate, saveInnate, innateMastery, innateExtraSlots, innateSkills,
        registerClass, FORMS, EFFECTS, AUGMENTS, isFormUnlocked, MAX_PIECES, LAYOUT_RANGE, defaultPiece, normLayout, MAX_EFFECTS, MAX_AUGMENTS, maxEffects, maxEffectsFor, skillPowerFor, skillDamageMul, SKILL_DMG_RATIO, energyMaxFor, playerSpecial,
        normalize, compute, describe,
        loadSkills, saveSkills, loadLoadout, saveLoadout, newId,
        enemySkillsFor,
        GLYPH_RECIPES, DEFAULT_UNLOCKED_GLYPHS,
        loadUnlockedGlyphs, isGlyphUnlocked, craftGlyph
    };
})(window);
