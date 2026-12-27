// ============================================
// School Battle
// attune.js（オリジナル武器：素材の細属性の注ぎ込み → 神話の武器スキルの抽選）
// ============================================
//  素材を与えるたびに、その素材の「細属性」（12系統 × 3 ＝ 36種）にポイントが溜まる（武器の w.inf.f）。
//  神話になった瞬間、溜まった偏り方に近いスキルほど当たりやすい抽選で、武器スキル（211種のうち1つ）が決まる（w.wsk）。
//  武器スキルは、その神話の武器を装備している間だけ、Fキー／画面のボタンで使える（実行は wskill.js、中身は wskill-data-*.js）。
//  どれだけ注ぎ込んだか（合計ポイント）で覚醒Lvが上がり、威力が増してクールタイムが短くなる。
(function (global) {
    'use strict';

    const TAG_ORDER = ['fire', 'ice', 'thunder', 'poison', 'dark', 'holy', 'power', 'guard', 'magic', 'speed', 'heal', 'luck'];

    // ---------- 12の系統：色・口上・必殺技が敵に与える状態異常 ----------
    // sfx は practice.js の敵の状態（burn/poison/bleed/slow/stun/weaken/blind/curse）。burn・poison・bleed は「1発のダメージの割合」
    const TAG = {
        fire:    { n: '炎', c: '#ff6a2a', ph: '灼熱の業火',   sfx: { burn: 0.35 } },
        ice:     { n: '氷', c: '#8fe4ff', ph: '凍てつく氷嵐', sfx: { slow: 1, stun: 0.8 } },
        thunder: { n: '雷', c: '#fff04f', ph: '天を裂く雷霆', sfx: { stun: 1.0 } },
        poison:  { n: '毒', c: '#8fd45a', ph: '蝕む猛毒',     sfx: { poison: 0.3 } },
        dark:    { n: '闇', c: '#a070ff', ph: '深き闇',       sfx: { curse: 1, weaken: 1 } },
        holy:    { n: '聖', c: '#ffe9a0', ph: '浄化の聖光',   sfx: { blind: 1 } },
        power:   { n: '力', c: '#ffb347', ph: '砕く剛力',     sfx: { bleed: 0.2 } },
        guard:   { n: '守', c: '#8fb0ff', ph: '揺るがぬ守り', sfx: { slow: 1 } },
        magic:   { n: '魔', c: '#d78aff', ph: '溢れる魔力',   sfx: { weaken: 1 } },
        speed:   { n: '速', c: '#4fe8ff', ph: '神速の刃',     sfx: { bleed: 0.2 } },
        heal:    { n: '癒', c: '#8affb0', ph: '命の輝き',     sfx: {} },
        luck:    { n: '運', c: '#ffd84a', ph: '気まぐれな幸運', sfx: {} }
    };

    // ---------- 36の細属性（12系統 × 3）----------
    //  id: [系統, 名前, 色, 口上]
    const FINE_RAW = {
        fire_blaze: ['fire', '業火', '#ff5a1f', '消えない炎が、すべてを焼き尽くす'],
        fire_magma: ['fire', '溶岩', '#ff7a2a', '大地の底から、灼熱の奔流が噴き上がる'],
        fire_solar: ['fire', '陽炎', '#ffd25a', '小さな太陽が、天から降りてくる'],
        ice_frost: ['ice', '凍結', '#9fe8ff', '時さえ凍る、絶対の静寂'],
        ice_blizzard: ['ice', '吹雪', '#d6f3ff', '白い嵐が、視界のすべてを奪う'],
        ice_abyss: ['ice', '深海', '#4aa8ff', '深い海の水圧が、すべてを押し潰す'],
        thunder_clap: ['thunder', '雷鳴', '#fff04f', '天を裂く雷が、大地に降り注ぐ'],
        thunder_tempest: ['thunder', '暴風', '#b8ffd8', '荒れ狂う嵐が、雷を連れてくる'],
        thunder_field: ['thunder', '電磁', '#7fe8ff', '見えない力場が、すべてを引き裂く'],
        poison_venom: ['poison', '猛毒', '#8fd45a', 'ひと噛みで、命を溶かす猛毒'],
        poison_miasma: ['poison', '瘴気', '#b06fe0', '紫の霧が、静かに広がり腐らせる'],
        poison_serpent: ['poison', '大蛇', '#4fd48a', '巨大な蛇の顎が、獲物を呑み込む'],
        dark_shadow: ['dark', '影', '#8a6aff', '足もとの影が、牙をむく'],
        dark_death: ['dark', '死', '#c0c0e0', '死神の刃が、命の糸を断つ'],
        dark_curse: ['dark', '呪', '#d04aa0', '怨嗟の声が、重なり響く'],
        holy_light: ['holy', '聖光', '#fff2b0', '浄化の光が、闇を裁く'],
        holy_celestial: ['holy', '天界', '#ffe08a', '天の門が開き、熾天使が行進する'],
        holy_moon: ['holy', '月', '#cfd8ff', '静かな月光が、祈りのように降る'],
        power_steel: ['power', '鋼', '#c8d0e0', '鋼の質量が、容赦なく叩き潰す'],
        power_beast: ['power', '獣', '#ffa34a', '百獣の咆哮と牙が、獲物を引き裂く'],
        power_dragon: ['power', '竜', '#ff8a3d', '竜の力が、地を割り空を裂く'],
        guard_shell: ['guard', '甲殻', '#8fe0c0', '堅い殻が、すべてを跳ね返す'],
        guard_stone: ['guard', '岩', '#b0a090', '巨大な岩壁が、立ちはだかる'],
        guard_hide: ['guard', '頑皮', '#d0a070', '分厚い皮が、痛みを受け流す'],
        magic_arcane: ['magic', '秘術', '#d78aff', '秘術の奔流が、魔法陣を描く'],
        magic_void: ['magic', '虚空', '#7a5aff', '虚空の門が、すべてを吸い込む'],
        magic_time: ['magic', '時', '#ffd8a0', '砂時計の砂が、時を止める'],
        speed_gale: ['speed', '疾風', '#8affea', '風より速く、刃が駆け抜ける'],
        speed_fleet: ['speed', '俊足', '#6aeaff', '縮地の足が、残像を刻む'],
        speed_wing: ['speed', '翼', '#bfe8ff', '羽ばたきが、鋭い風刃を放つ'],
        heal_life: ['heal', '生命', '#8affb0', '命の泉が、あふれ出す'],
        heal_regrow: ['heal', '再生', '#7aff8a', '傷が閉じ、力が螺旋に満ちる'],
        heal_worldtree: ['heal', '世界樹', '#a0ff6a', '世界樹の息吹が、戦場を包む'],
        luck_gold: ['luck', '黄金', '#ffd84a', '黄金の雨が、降り注ぐ'],
        luck_star: ['luck', '星', '#ffe9a0', '流れ星が、奇跡を運ぶ'],
        luck_chaos: ['luck', '混沌', '#ff6ad8', '運命の賽が、混沌の目を出す']
    };
    const FINE = {}, FINE_BY_TAG = {};
    TAG_ORDER.forEach(t => { FINE_BY_TAG[t] = []; });
    Object.keys(FINE_RAW).forEach(id => { const r = FINE_RAW[id]; FINE[id] = { id: id, tag: r[0], name: r[1], c: r[2], lore: r[3] }; FINE_BY_TAG[r[0]].push(id); });

    // ---------- 素材 → 細属性（109種すべて。新しい素材は、名前から推測して先頭の細属性に入る）----------
    const MAT_FINE = {
        goblin_fang: 'power_beast', goblin_hide: 'guard_hide', slime_jelly: 'heal_regrow', wolf_fang: 'power_beast', wolf_pelt: 'ice_blizzard',
        bat_wing: 'speed_wing', rat_tail: 'speed_fleet', snake_scale: 'poison_serpent', spider_silk: 'poison_venom', boar_tusk: 'power_beast',
        skeleton_bone: 'dark_death', ghost_essence: 'dark_curse', mushroom_cap: 'poison_miasma', herb_leaf: 'heal_life', rock_fragment: 'guard_stone',
        wood_branch: 'heal_worldtree', hardwood: 'heal_worldtree', spirit_timber: 'heal_worldtree', worldtree_branch: 'heal_worldtree', moon_herb: 'holy_moon',
        slime_core: 'heal_regrow', orc_horn: 'power_beast', orc_armor: 'guard_shell', harpy_feather: 'speed_gale', minotaur_horn: 'power_beast',
        ogre_fist: 'power_steel', dark_essence: 'dark_shadow', fire_crystal: 'fire_blaze', ice_shard: 'ice_frost', lightning_gem: 'thunder_clap',
        poison_fang: 'poison_venom', iron_ore: 'power_steel', silver_ore: 'holy_light', magic_powder: 'magic_arcane', ancient_scroll: 'magic_arcane',
        dragon_scale: 'power_dragon', dragon_bone: 'power_dragon', phoenix_feather: 'fire_solar', unicorn_horn: 'holy_light', griffin_claw: 'speed_wing',
        chimera_eye: 'magic_time', hydra_venom: 'poison_serpent', titan_stone: 'guard_stone', elemental_core: 'thunder_clap', gold_ore: 'luck_gold',
        mithril_ore: 'power_steel', star_fragment: 'luck_star', moon_stone: 'holy_moon', sun_crystal: 'fire_solar', dragon_heart: 'power_dragon',
        dragon_soul: 'power_dragon', divine_crystal: 'holy_celestial', abyss_gem: 'dark_shadow', world_tree_leaf: 'heal_worldtree', time_sand: 'magic_time',
        void_essence: 'magic_void', chaos_orb: 'luck_chaos', eternal_flame: 'fire_blaze', void_stone: 'magic_void', frog_leg: 'speed_fleet',
        crow_feather: 'dark_curse', hornet_stinger: 'poison_venom', centipede_shell: 'guard_shell', crab_shell: 'guard_shell', turtle_shell: 'guard_shell',
        weasel_fur: 'speed_fleet', firefly_light: 'luck_star', mole_claw: 'power_beast', scorpion_tail: 'poison_venom', jackal_fang: 'speed_fleet',
        vulture_feather: 'speed_gale', shaman_totem: 'luck_chaos', lizard_scale: 'guard_shell', troll_hide: 'heal_regrow', hag_eye: 'dark_curse',
        bandit_dagger_shard: 'power_steel', mercenary_badge: 'luck_gold', cursed_thread: 'dark_curse', gargoyle_wing: 'guard_stone', kappa_plate: 'ice_abyss',
        tengu_fan: 'thunder_tempest', oni_horn_fragment: 'power_beast', ice_wolf_fang: 'ice_blizzard', bog_herb: 'heal_life', wraith_shroud: 'dark_death',
        basilisk_eye: 'poison_serpent', manticore_stinger: 'poison_venom', banshee_wail: 'dark_curse', lich_phylactery: 'dark_death', werebear_claw: 'power_beast',
        sphinx_riddle_stone: 'magic_time', cerberus_fang: 'fire_magma', storm_feather: 'thunder_tempest', coral_scale: 'ice_abyss', sandworm_hide: 'guard_hide',
        shadow_pelt: 'dark_shadow', crystal_shard: 'thunder_field', serpent_scale: 'ice_abyss', frost_core: 'ice_frost', magma_core: 'fire_magma',
        star_dragon_scale: 'luck_star', reaper_scythe_shard: 'dark_death', nether_crown_shard: 'dark_curse', celestial_ash: 'holy_celestial', world_serpent_fang: 'poison_serpent',
        dream_dust: 'magic_time', gravity_orb: 'thunder_field', blight_scale: 'poison_miasma', primeval_core: 'luck_chaos'
    };
    // 素材の名前から推測する（表にない新しい素材用）
    const GUESS = [['fire', /火|炎|溶岩|マグマ|太陽/], ['ice', /氷|雪|霜|冷気/], ['thunder', /雷|電|嵐/], ['poison', /毒|蛇|瘴/], ['dark', /闇|影|呪|死|魂/], ['holy', /聖|光|月|天界/],
        ['guard', /鱗|鎧|皮|甲|盾|岩/], ['magic', /魔|巻物|粉|結晶|虚空|時/], ['speed', /羽|翼|風|尾/], ['heal', /回復|薬草|再生|癒|樹/], ['luck', /運|金|星|宝/], ['power', /牙|角|爪|拳|鉄|剣/]];
    function fineOf(id, m) {
        if (MAT_FINE[id]) return FINE[MAT_FINE[id]];
        const text = String((m && m.name) || '') + ' ' + String((m && m.description) || '');
        for (let i = 0; i < GUESS.length; i++) if (GUESS[i][1].test(text)) return FINE[FINE_BY_TAG[GUESS[i][0]][0]];
        return FINE.power_beast;
    }

    // ---------- 注ぎ込み（w.inf = { f: { 細属性id: ポイント }, n: 合計 }）----------
    //  1個あたりのポイントは、素材のレア度ごとの経験値（HW.expOfMaterial）と同じ。成長の上限に関係なく、神話の途中までの合計が溜まる
    function matPoints(m) { return global.HW && HW.expOfMaterial ? HW.expOfMaterial(m) : Math.max(1, (m && m.rarity) | 0 || 1) * 2; }
    function ensure(w) {
        if (!w) return { f: {}, n: 0 };
        if (w.inf && typeof w.inf === 'object' && w.inf.f && typeof w.inf.f === 'object') return w.inf;
        const inf = { f: {}, n: 0, lg: 1 };      // 昔の作り方で作った武器：素材の偏り（bias）から、おおよそを作る
        const b = (w.bias && typeof w.bias === 'object') ? w.bias : {};
        TAG_ORDER.forEach(t => { const v = Math.max(0, +b[t] || 0) * 25; if (v > 0) { inf.f[FINE_BY_TAG[t][0]] = v; inf.n += v; } });
        if (w.custom) w.inf = inf;
        return inf;
    }
    function addTo(inf, fineId, pts) { if (!FINE[fineId] || !(pts > 0)) return; inf.f[fineId] = Math.round(((inf.f[fineId] || 0) + pts) * 100) / 100; inf.n = Math.round(((inf.n || 0) + pts) * 100) / 100; }
    function add(w, m, count) { if (!w || !m) return; const inf = ensure(w); if (!w.inf) w.inf = inf; addTo(w.inf, fineOf(m.id, m).id, Math.max(1, count | 0) * matPoints(m)); }
    function fromUsed(used, info) {      // キットの材料から
        const inf = { f: {}, n: 0 };
        Object.keys(used || {}).forEach(id => { const c = Math.max(0, used[id] | 0); if (!c) return; const m = info(id); addTo(inf, fineOf(id, m).id, c * matPoints(m)); });
        return inf;
    }

    // ---------- 武器スキルの抽選 ----------
    //  神話になった瞬間に、素材の細属性の偏り方に近いスキルほど当たりやすい抽選で、武器スキルが1つ決まる（w.wsk）。
    //  スキルの中身は wskill-data-*.js（211種）。偏りの近さ＝系統の割合のコサイン類似度（単色・同系統ペアは、細属性の近さも加味）。
    const LV2 = 2300, LV3 = 4300, LV_MUL = [0, 1, 1.25, 1.5];      // 覚醒Lv：注ぎ込んだ合計ポイント。威力の倍率
    const SHARP = 36;      // 大きいほど「偏りに近いスキルが当たりやすい」抽選になる
    const REROLL_COST = 200000;      // 抽選し直しの代金（コイン）
    function profile(w) {
        const inf = ensure(w), T = {}, f = inf.f || {}; let S = 0;
        TAG_ORDER.forEach(t => { T[t] = 0; });
        Object.keys(f).forEach(id => { const fi = FINE[id]; if (fi) { T[fi.tag] += f[id]; S += f[id]; } });
        const share = {}; TAG_ORDER.forEach(t => { share[t] = S > 0 ? T[t] / S : 0; });
        const ranked = TAG_ORDER.slice().sort((a, b) => T[b] - T[a]);
        return { S: S, T: T, share: share, ranked: ranked, f: f };
    }
    function levelOf(w) { const S = profile(w).S; return S >= LV3 ? 3 : (S >= LV2 ? 2 : 1); }
    function norm(v) { let s = 0; Object.keys(v).forEach(k => { s += v[k] * v[k]; }); s = Math.sqrt(s) || 1; const o = {}; Object.keys(v).forEach(k => { o[k] = v[k] / s; }); return o; }
    function cosv(a, b) { let d = 0; Object.keys(b).forEach(k => { if (a[k]) d += a[k] * b[k]; }); return d; }      // b は正規化済み、a は後で割る
    let SIG = null;
    function sigs() {      // 各スキルの「偏りの型」を、idから作る（初回だけ）
        if (SIG) return SIG; if (!global.WSkill) return [];
        const fineIds = Object.keys(FINE);
        SIG = WSkill.list().map(s => {
            const id = s.id, p = id.split('_'); let tag = {}, fine = null;
            if (p[0] === 'm') { const f = id.slice(2); if (FINE[f]) { tag[FINE[f].tag] = 1; fine = {}; fine[f] = 1; } }
            else if (p[0] === 'p') { const rest = id.slice(2); for (let i = 0; i < fineIds.length; i++) { const f1 = fineIds[i]; if (rest.indexOf(f1 + '_') === 0) { const f2 = rest.slice(f1.length + 1); if (FINE[f2]) { tag[FINE[f1].tag] = 1; fine = {}; fine[f1] = 0.5; fine[f2] = 0.5; break; } } } }
            else if (p[0] === 'd') { tag[p[1]] = 0.65; tag[p[2]] = 0.35; }
            else if (p[0] === 't') { p.slice(1).forEach(x => { tag[x] = 1 / 3; }); }
            else TAG_ORDER.forEach(t => { tag[t] = 1 / 12; });
            return { id: id, tag: norm(tag), fine: fine ? norm(fine) : null };
        });
        return SIG;
    }
    // 万象（全系統のスキル）は、12系統のうち10系統以上を5%ずつ以上注ぎ込んだ武器だけの特別枠
    const PRISM_TAGS = 10, PRISM_SHARE = 0.05, PRISM_P = 0.2;
    const prismOk = (pf) => TAG_ORDER.filter(t => pf.share[t] >= PRISM_SHARE).length >= PRISM_TAGS;
    function weightsOf(w) {      // 全スキルの当たりやすさ（確率の降順）
        const pf = profile(w); if (pf.S <= 0) return [];
        // どのスキルも系統は3つまでなので、多く注いだ上位3系統で近さを比べる（少しずつ混ざった分で、結果が偏らないように）
        const top = {}; pf.ranked.slice(0, 3).forEach(t => { if (pf.share[t] > 0) top[t] = pf.share[t]; });
        const tv = norm(top), fv = {}; Object.keys(pf.f).forEach(id => { if (FINE[id] && top[FINE[id].tag]) fv[id] = pf.f[id] / pf.S; }); const fn = norm(fv);
        const out = sigs().filter(sg => sg.id !== 'prism').map(sg => { let a = cosv(tv, sg.tag); if (sg.fine) a *= (0.55 + 0.45 * cosv(fn, sg.fine)); return { id: id0(sg), a: a, w: Math.pow(Math.max(0, a), SHARP) }; });
        const sum = out.reduce((x, o) => x + o.w, 0) || 1; out.forEach(o => { o.p = o.w / sum; });
        if (prismOk(pf)) { out.forEach(o => { o.p *= 1 - PRISM_P; }); out.push({ id: 'prism', a: 1, w: 0, p: PRISM_P }); }
        return out.sort((x, y) => y.p - x.p);
    }
    function id0(sg) { return sg.id; }
    function pickSkill(w) {
        const ws = weightsOf(w); if (!ws.length) return null; let r = Math.random(), acc = 0;
        for (let i = 0; i < ws.length; i++) { acc += ws[i].p; if (r < acc) return ws[i].id; }
        return ws[0].id;
    }
    function ensureSkill(w) {      // 神話の武器にスキルが無ければ抽選する
        if (!w || !(w.mythicId || (w.custom && w.rarity === 'mythic')) || !global.WSkill) return null;
        // 内蔵の神話武器：素材を注がないので、武器ごとに決まった専用の武器スキルを持つ
        const FIX = { eternal_serenity: 'm_holy_moon', twin_sirius: 'p_speed_gale_speed_wing', orbit: 'd_holy_magic', grandia: 'm_power_dragon', muMyou_katana: 'p_dark_shadow_dark_death', brionac: 'd_holy_thunder', freikugel: 'd_dark_luck', asura_fist: 'd_power_speed', thanatos: 'm_dark_death', artemis: 'm_luck_star', legend_unbreakable: 'p_guard_shell_guard_stone', legend_duality: 'd_dark_holy', legend_eater: 'm_poison_venom', legend_increase: 'd_dark_speed', legend_necromance: 'm_dark_shadow', legend_relainbar: 'm_magic_arcane', legend_abyss: 'm_ice_abyss', legend_ricochet: 'm_thunder_field', legend_darkness: 'd_dark_magic', legend_gatekeeper: 'm_holy_celestial', legend_fusion: 'm_fire_solar', xmas_bag: 'm_luck_gold', yggdrasil: 'm_heal_worldtree' };
        if (!w.custom && FIX[w.mythicId] && WSkill.get(FIX[w.mythicId])) { if (!w.wsk || w.wsk.id !== FIX[w.mythicId]) w.wsk = { id: FIX[w.mythicId], at: 0, n: 1 }; return w.wsk.id; }
        // 以前の抽選式で万象になった武器は、条件を満たさなければ1回だけ無料で引き直す
        const unfair = w.wsk && w.wsk.id === 'prism' && !prismOk(profile(w));
        if (w.wsk && WSkill.get(w.wsk.id) && !unfair) return w.wsk.id;
        const id = pickSkill(w); if (!id) return null;
        w.wsk = { id: id, at: Date.now(), n: ((w.wsk && w.wsk.n) | 0) + 1 }; return id;
    }
    function reroll(w) { if (!w || !global.WSkill) return null; const id = pickSkill(w); if (!id) return null; w.wsk = { id: id, at: Date.now(), n: ((w.wsk && w.wsk.n) | 0) + 1 }; return id; }
    function skillFor(w) { const id = ensureSkill(w); return id ? WSkill.get(id) : null; }

    // ---------- 画面 ----------
    const KIND_JA = { shot: '弾', ring: '衝撃波', beam: '光線', rain: '降雨', field: '領域', orbit: '周回', chain: '連鎖', dash: '突進', blink: '瞬間移動', clone: '分身', wall: '噴出', vortex: '渦', mark: '印', buff: '強化', stop: '時止め', summon: '召喚', cage: '結界', slash: '斬撃', trail: '足跡', comet: '彗星', mines: '地雷', pulse: '衝撃', screen: '暗転', heal: '回復', shake: '震動' };
    function stepNames(sk) { const out = []; sk.steps.forEach(p => { const n = KIND_JA[p.k]; if (n && p.k !== 'screen' && p.k !== 'shake' && out.indexOf(n) < 0) out.push(n); }); return out; }
    const barRow = (t, v) => '<div style="display:flex;align-items:center;gap:6px;font-size:.76rem;margin:1px 0"><span style="width:1.4em;color:' + TAG[t].c + ';font-weight:bold">' + TAG[t].n + '</span><div style="flex:1;background:#10131c;border-radius:6px;height:8px;overflow:hidden;border:1px solid #2b3550"><div style="height:100%;width:' + Math.round(v * 100) + '%;background:' + TAG[t].c + '"></div></div><span style="width:2.6em;text-align:right;color:#9fb3d9">' + Math.round(v * 100) + '%</span></div>';
    const pct = p => p >= 0.1 ? Math.round(p * 100) + '%' : (p >= 0.01 ? (Math.round(p * 1000) / 10) + '%' : (p > 0.0005 ? '<1%' : '0%'));
    function tagLabel(sk) { return (sk.tags || []).map(t => TAG[t] ? TAG[t].n : t).join('×'); }
    function panelHtml(w, esc) {
        esc = esc || (s => String(s));
        if (!w || !w.custom) return '';
        let h = '<div class="sbl-sec">✨ 細属性と武器スキル</div>';
        const pf = profile(w);
        if (pf.S <= 0) return h + '<div style="font-size:.82rem;color:#9fb3d9">素材を与えると、注ぎ込んだ細属性が溜まります。神話になると、その偏りで武器スキルが抽選されます。</div>';
        h += '<div style="margin:4px 0">' + pf.ranked.filter(t => pf.share[t] > 0).slice(0, 6).map(t => barRow(t, pf.share[t])).join('') + '</div>';
        const fines = Object.keys(pf.f).filter(id => FINE[id]).sort((x, y) => pf.f[y] - pf.f[x]).slice(0, 4);
        const lv = levelOf(w);
        h += '<div style="font-size:.78rem;color:#9fb3d9;margin-bottom:4px">細属性：' + fines.map(id => '<span style="color:' + FINE[id].c + '">' + esc(FINE[id].name) + '</span> ' + Math.round(pf.f[id])).join('　') + '　（合計 ' + Math.round(pf.S) + '）</div>';
        const lvTxt = '覚醒Lv' + lv + (lv < 3 ? '（あと ' + Math.max(0, Math.ceil((lv === 1 ? LV2 : LV3) - pf.S)) + ' でLv' + (lv + 1) + '）' : '（最大）') + '　威力 ×' + LV_MUL[lv];
        const ws = global.WSkill ? weightsOf(w) : [], mythic = w.rarity === 'mythic';
        if (!global.WSkill) return h + '<div style="font-size:.8rem;color:#ff9a6a">武器スキルのデータを読み込めませんでした。</div>';
        if (mythic) {
            const id = ensureSkill(w), sk = id ? WSkill.get(id) : null;
            if (sk) {
                const fresh = w.wsk && Date.now() - (w.wsk.at || 0) < 120000, pr = (ws.find(o => o.id === id) || { p: 0 }).p, c0 = (sk.pal && sk.pal[0]) || '#d9c2ff';
                h += '<div class="sbl-card" style="border-left:4px solid ' + c0 + ';padding:6px 8px">' + (fresh ? '<div style="font-size:.74rem;color:#ffd84a">🎲 抽選で決まりました！</div>' : '') +
                    '<div style="font-weight:bold;color:' + c0 + '">' + esc(sk.name) + '</div><div style="font-size:.78rem;color:#cfe0ff">' + esc(sk.desc || '') + '</div>' +
                    '<div style="font-size:.76rem;color:#9fb3d9;margin-top:2px">' + esc(stepNames(sk).join(' → ')) + '</div>' +
                    '<div style="font-size:.76rem;color:#ffd84a">クールタイム ' + Math.round(sk.cd * (1 - 0.06 * (lv - 1))) + '秒　' + lvTxt + '</div>' +
                    '<div style="font-size:.74rem;color:#8fa0c8">この武器を装備している間だけ、Fキー／✨ボタンで使えます（系統：' + esc(tagLabel(sk)) + '、いまの偏りでの当選率 ' + pct(pr) + '）</div>' +
                    '<div style="margin-top:4px"><button type="button" class="sbl-btn gray" id="wkReroll">🎲 抽選し直す（' + REROLL_COST.toLocaleString() + ' コイン）</button></div></div>';
            }
        } else {
            h += '<div style="font-size:.76rem;color:#ffd84a;margin:2px 0">' + lvTxt + '</div><div style="font-size:.78rem;color:#cfe0ff;margin:2px 0">神話になると、いまの偏りで武器スキルが抽選されます。当たりやすい上位：</div>' +
                ws.slice(0, 6).map(o => { const s = WSkill.get(o.id); return s ? '<div style="font-size:.76rem;color:#9fb3d9">・' + esc(s.name) + ' <span style="color:#ffd84a">' + pct(o.p) + '</span></div>' : ''; }).join('');
        }
        // 図鑑
        const cur = mythic && w.wsk ? w.wsk.id : null, prob = {}; ws.forEach(o => { prob[o.id] = o.p; });
        const line = s => '<div style="font-size:.74rem;padding:1px 0;' + (s.id === cur ? 'color:#ffd84a;font-weight:bold' : 'color:#9fb3d9') + '">' + (s.id === cur ? '▶ ' : '') + esc(s.name) + '<span style="color:#667"> ／ ' + esc(tagLabel(s)) + (prob[s.id] > 0.0005 ? ' ／ ' + pct(prob[s.id]) : '') + '</span></div>';
        const all = WSkill.list(), grp = (title, f) => { const a = all.filter(f); return '<div style="font-size:.78rem;color:#9fb3d9;margin:6px 0 2px">' + title + '（' + a.length + '）</div>' + a.map(line).join(''); };
        h += '<details style="margin-top:6px"><summary style="cursor:pointer;font-size:.82rem;color:#7fb0ff">武器スキル図鑑（全' + all.length + '種）</summary>';
        h += '<div style="font-size:.74rem;color:#8fa0c8;margin:4px 0">偏りが近いスキルほど当たりやすい抽選です。細属性の素材：</div>' + TAG_ORDER.map(t => '<div style="font-size:.72rem;margin:1px 0"><b style="color:' + TAG[t].c + '">' + TAG[t].n + '</b> ' + FINE_BY_TAG[t].map(id => esc(FINE[id].name) + '（' + esc(matNamesOf(id).slice(0, 4).join('・')) + '…）').join('　') + '</div>').join('');
        h += grp('単色：1つの細属性を極める', s => s.id.indexOf('m_') === 0) + grp('同系統：2つの細属性を混ぜる', s => s.id.indexOf('p_') === 0) + grp('二色：主役＋脇役（順序あり）', s => s.id.indexOf('d_') === 0) + grp('三色・万象', s => s.id.indexOf('t_') === 0 || s.id === 'prism');
        return h + '</details>';
    }
    function matNamesOf(fid) {
        const out = []; try { Object.keys(MAT_FINE).forEach(id => { if (MAT_FINE[id] === fid && typeof MATERIAL_DATA !== 'undefined' && MATERIAL_DATA[id]) out.push(MATERIAL_DATA[id].name); }); } catch (e) { /* 素材の表がなくても続ける */ }
        return out;
    }

    const ATT = { TAG_ORDER, TAG, FINE, FINE_BY_TAG, MAT_FINE, LV2, LV3, LV_MUL, REROLL_COST, fineOf, ensure, add, fromUsed, profile, levelOf, weightsOf, pickSkill, ensureSkill, reroll, skillFor, panelHtml };
    global.ATT = ATT;
    if (typeof module !== 'undefined' && module.exports) module.exports = ATT;
})(typeof window !== 'undefined' ? window : globalThis);
