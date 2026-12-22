// ============================================
// School Battle
// wskill-data-0.js（武器スキルの定義の道具：色・状態異常・登録の関数）
// ============================================
//  WSkill.def(id, 名前, 説明, パレット, クールタイム(秒), [steps]) でスキルを登録する。
//  id の決まり：m_<細属性> / p_<細属性>_<細属性> / d_<系統>_<系統>（先が主役）/ t_<系統>_<系統>_<系統> / prism
(function (G) {
    'use strict';
    const WS = G.WSkill; if (!WS) return;
    // 系統ごとの色 [主, 明るい, 暗い]
    const PAL = {
        fire: ['#ff6a2a', '#ffd25a', '#7a1a00'], ice: ['#7fd8ff', '#e6faff', '#1a5a9a'], thunder: ['#ffe94a', '#b8f0ff', '#6a4aff'], poison: ['#8fd45a', '#e0ff9a', '#3a6a1a'],
        dark: ['#a070ff', '#e0c8ff', '#1a0030'], holy: ['#ffe9a0', '#ffffff', '#c8962a'], power: ['#ffb347', '#fff0c0', '#8a3a00'], guard: ['#8fb0ff', '#e0ecff', '#2a3a7a'],
        magic: ['#d78aff', '#ffd0ff', '#4a1a7a'], speed: ['#4fe8ff', '#e0ffff', '#006a8a'], heal: ['#8affb0', '#e8ffe0', '#1a7a3a'], luck: ['#ffd84a', '#fff6c0', '#aa6a00']
    };
    // 細属性の色
    const FINE_C = {
        fire_blaze: '#ff5a1f', fire_magma: '#ff7a2a', fire_solar: '#ffd25a', ice_frost: '#9fe8ff', ice_blizzard: '#d6f3ff', ice_abyss: '#4aa8ff', thunder_clap: '#fff04f', thunder_tempest: '#b8ffd8', thunder_field: '#7fe8ff',
        poison_venom: '#8fd45a', poison_miasma: '#b06fe0', poison_serpent: '#4fd48a', dark_shadow: '#8a6aff', dark_death: '#c0c0e0', dark_curse: '#d04aa0', holy_light: '#fff2b0', holy_celestial: '#ffe08a', holy_moon: '#cfd8ff',
        power_steel: '#c8d0e0', power_beast: '#ffa34a', power_dragon: '#ff8a3d', guard_shell: '#8fe0c0', guard_stone: '#b0a090', guard_hide: '#d0a070', magic_arcane: '#d78aff', magic_void: '#7a5aff', magic_time: '#ffd8a0',
        speed_gale: '#8affea', speed_fleet: '#6aeaff', speed_wing: '#bfe8ff', heal_life: '#8affb0', heal_regrow: '#7aff8a', heal_worldtree: '#a0ff6a', luck_gold: '#ffd84a', luck_star: '#ffe9a0', luck_chaos: '#ff6ad8'
    };
    // 系統ごとの、敵に与える状態異常（practice.js の applyWsSt が読む）
    const TAG_SFX = { fire: { burn: 0.35 }, ice: { slow: 1, stun: 0.8 }, thunder: { stun: 1.0 }, poison: { poison: 0.3 }, dark: { curse: 1, weaken: 1 }, holy: { blind: 1 }, power: { bleed: 0.2 }, guard: { slow: 1 }, magic: { weaken: 1 }, speed: { bleed: 0.2 }, heal: {}, luck: {} };
    const TAGS = Object.keys(PAL);
    function tagsOf(id) {      // id から、使われる系統を取り出す（細属性のidは、先頭が系統名）
        const parts = id.split('_'), out = [];
        if (parts[0] === 'm') out.push(parts[1]);
        else if (parts[0] === 'p') out.push(parts[1]);
        else if (parts[0] === 'd' || parts[0] === 't') parts.slice(1).forEach(x => { if (PAL[x] && out.indexOf(x) < 0) out.push(x); });
        else if (id === 'prism') TAGS.forEach(x => out.push(x));
        return out;
    }
    // パレット：pal('fire') / pal('fire','fire_magma') / pal('fire','ice')（2つ目が系統名なら、2色の混合）
    function pal(a, b) {
        const A = PAL[a] || PAL.magic;
        if (!b) return A.slice();
        if (PAL[b]) return [A[0], PAL[b][0], A[2]];
        return [FINE_C[b] || A[0], A[1], A[2]];
    }
    function def(id, name, desc, palette, cd, steps, extra) {
        const sk = Object.assign({ id: id, name: name, desc: desc, pal: palette, cd: cd || 20, steps: steps }, extra || {});
        if (!sk.sfx) { const sfx = {}; tagsOf(id).slice(0, 3).forEach(t => { const s = TAG_SFX[t] || {}; Object.keys(s).forEach(k => { sfx[k] = Math.max(sfx[k] || 0, s[k]); }); }); sk.sfx = sfx; }
        sk.tags = tagsOf(id); WS.add(sk); return sk;
    }
    WS.PAL = PAL; WS.FINE_C = FINE_C; WS.TAG_SFX = TAG_SFX; WS.pal = pal; WS.def = def; WS.tagsOf = tagsOf;
})(typeof window !== 'undefined' ? window : globalThis);
