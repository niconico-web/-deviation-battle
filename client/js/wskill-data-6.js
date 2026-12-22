// ============================================
// School Battle
// wskill-data-6.js（三色 6種・万象 1種：もっとも派手な武器スキル）
// ============================================
(function (G) {
    'use strict';
    const WS = G.WSkill; if (!WS || !WS.def) return;
    const D = WS.def, PAL = WS.PAL;
    const M3 = (a, b, c) => [PAL[a][0], PAL[b][0], PAL[c][0]];

    D('t_fire_ice_thunder', '三大元素・天変地異', '炎と氷と雷が一つに重なり、世界が三つの色に染まって崩れる', M3('fire', 'ice', 'thunder'), 30, [
        { k: 'screen', dim: 0.5, dur: 4.5, tint: '#020208' },
        { k: 'comet', n: 3, gap: 0.3, at: 'foe', spread: 150, g: 'shard', size: 50, boom: 190, fall: 0.6, c: 0, tg: 'flame', sh: 8, dmg: 3 },
        { k: 'ring', t: 0.6, r: 440, waves: 3, gap: 0.3, style: 'double', sides: 6, rot: 1.2, c: 1, c2: 2, dmg: 2.2 },
        { k: 'rain', t: 1.2, n: 18, area: 'foes', pil: true, boom: 86, dur: 1.4, c: 2, c2: 1, dmg: 3 },
        { k: 'vortex', t: 1.6, r: 360, arms: 6, g: 'flake', dur: 2.6, pull: 260, end: 3, at: 'foe', c: 0, c2: 1, dmg: 3 },
        { k: 'beam', t: 2.6, n: 6, spread: 6.28, sweep: 2.4, style: 'laser', len: 560, w: 50, dur: 1.2, dmg: 2.4 }
    ]);
    D('t_dark_holy_magic', '創世と終焉・原初の光闇', '光と闇が生まれる前の混沌を呼び覚まし、魔法陣が世界を作り直しては壊す', M3('dark', 'holy', 'magic'), 30, [
        { k: 'screen', dim: 0.7, dur: 4.6, tint: '#000004' },
        { k: 'cage', sides: 10, r: 360, dur: 3.6, at: 'foe', follow: false, g: 'rune', spin: 0.5, tick: 0.3, imp: 3.5, c: 2, c2: 1, dmg: 2.6 },
        { k: 'beam', t: 0.3, n: 2, spread: 3.14, sweep: 3.2, style: 'blade', len: 600, w: 90, dur: 1.6, c: 0, c2: 1, dmg: 3 },
        { k: 'beam', t: 0.3, n: 2, spread: 3.14, sweep: -3.2, a: 1.57, style: 'blade', len: 600, w: 90, dur: 1.6, c: 1, c2: 0, dmg: 3 },
        { k: 'rain', t: 1.4, n: 16, area: 'spiral', r: 340, at: 'foe', g: 'star8', size: 26, boom: 76, dur: 1.6, c: 2, dmg: 2.8 },
        { k: 'vortex', t: 2.2, r: 380, arms: 5, g: 'orb', dark: true, dur: 2.2, pull: 340, end: 4, at: 'foe', c: 0, c2: 1, dmg: 3.4 }
    ]);
    D('t_power_guard_heal', '不滅の軍神・永劫の戦陣', '傷つくほどに強く、倒れるほどに立ち上がる。軍神の陣が戦場を支配する', M3('power', 'guard', 'heal'), 32, [
        { k: 'buff', kind: 'regen', sec: 5, heal: 0.5, style: 'wings', c: 2 },
        { k: 'buff', t: 0.1, kind: 'guard', sec: 4, style: 'dome', c: 1 },
        { k: 'wall', t: 0.2, form: 'circle', n: 4, spacing: 90, g: 'hex', r: 70, h: 130, gap: 0.2, c: 1, c2: 0, dmg: 2.6 },
        { k: 'pulse', t: 0.5, kind: 'push', r: 440, force: 360, sides: 6 },
        { k: 'dash', t: 1.2, dist: 480, w: 100, g: 'hammer', gr: 0, trailFx: true, kb: 380, c: 0, dmg: 3 },
        { k: 'comet', t: 1.5, n: 3, gap: 0.3, at: 'foe', spread: 120, g: 'hammer', size: 60, boom: 200, fall: 0.5, c: 0, c2: 2, sh: 9, dmg: 3.4 },
        { k: 'heal', t: 2.4, frac: 0.3, g: 'heart' }
    ]);
    D('t_speed_luck_magic', '星間跳躍・流星の魔術師', '流れ星の軌道を跳び渡り、通ったあとに星の魔法陣を咲かせる', M3('speed', 'luck', 'magic'), 28, [
        { k: 'comet', t: 0.2, n: 6, gap: 0.16, at: 'foe', spread: 200, g: 'key', size: 32, boom: 120, fall: 0.45, c: 1, tg: 'star', dmg: 3 },
        { k: 'blink', to: 'ahead', d: 300, g: 'star', boom: 90, c: 1, dmg: 1.2 },
        { k: 'blink', t: 0.3, to: 'foe', side: 1, g: 'star', boom: 90, c: 1, dmg: 1.2 },
        { k: 'blink', t: 0.6, to: 'back', d: 320, g: 'star', boom: 90, c: 1, dmg: 1.2 },
        { k: 'shot', t: 0.9, n: 30, lay: 'star', arms: 6, mv: 'spin', w: 2.4, g: 'star', size: 15, c: 2, spd: 420, life: 1.8, trail: 'line', boom: 54, gap: 0.03, dmg: 3.4 },
        { k: 'cage', t: 1.4, sides: 5, star: true, r: 300, dur: 2.2, at: 'foe', follow: false, g: 'star', imp: 3, c: 0, dmg: 2.2 }
    ]);
    D('t_fire_poison_dark', '地獄の三重奏・ヘルズトリニティ', '炎と毒と闇が三重奏を奏で、獄炎の渦と毒の沼と死の印が戦場を地獄に変える', M3('fire', 'poison', 'dark'), 30, [
        { k: 'screen', dim: 0.6, dur: 4.4, tint: '#080004' },
        { k: 'field', style: 'thorn', r: 380, dur: 4, tick: 0.3, c: 1, c2: 0, dmg: 2.6 },
        { k: 'wall', t: 0.3, form: 'circle', n: 5, spacing: 90, g: 'skull', r: 74, h: 150, gap: 0.15, c: 0, c2: 2, dmg: 2.8 },
        { k: 'mines', t: 0.5, n: 10, area: 330, g: 'skull', boom: 112, arm: 0.5, dur: 3, c: 1, dmg: 2.4 },
        { k: 'mark', t: 1.2, n: 5, delay: 1.1, style: 'tri', g: 'eye', r: 140, chain: 160, c: 2, dmg: 3.2 },
        { k: 'vortex', t: 1.8, r: 340, arms: 4, g: 'flame', dur: 2.4, pull: 260, end: 3.4, at: 'foe', dark: true, c: 0, c2: 1, dmg: 3 }
    ]);
    D('t_holy_heal_guard', '聖女の城壁・救世の聖域', '聖なる光が戦場を満たし、祈りの城壁が全てを守り、癒し、浄化する', M3('holy', 'heal', 'guard'), 32, [
        { k: 'screen', flash: 0.3, dur: 0.7, c: 0 },
        { k: 'buff', t: 0.1, kind: 'regen', sec: 5, heal: 0.5, style: 'halo', c: 0 },
        { k: 'buff', t: 0.1, kind: 'guard', sec: 4, style: 'dome', c: 2 },
        { k: 'cage', t: 0.2, sides: 6, r: 300, follow: true, dur: 4, g: 'cross', spin: 0.6, tick: 0.3, imp: 2.4, c: 2, c2: 0, dmg: 2.2 },
        { k: 'rain', t: 0.5, n: 20, area: 'circle', r: 340, pil: true, boom: 84, dur: 2, c: 0, c2: 1, dmg: 3 },
        { k: 'orbit', t: 0.4, n: 6, r: 120, g: 'wing', size: 18, dur: 3.4, spin: 2.2, launch: 'foe', lboom: 76, c: 1, dmg: 2.6 },
        { k: 'ring', t: 1.8, r: 480, waves: 3, gap: 0.3, style: 'glow', fill: true, c: 1, dmg: 2 },
        { k: 'heal', t: 2.4, frac: 0.3, g: 'cross' }
    ]);
    D('prism', '万象の虹・オムニスペクトル', '十二の力のすべてが虹となって降り注ぐ。この世のあらゆる色が、ひとつの奇跡になる', ['#ff5a3c', '#ffe94a', '#6ad0ff'], 34, [
        { k: 'screen', dim: 0.55, dur: 5.5, tint: '#02020a' },
        { k: 'beam', n: 12, spread: 6.28, sweep: 3.14, style: 'prism', len: 560, w: 56, dur: 1.8, dmg: 3.4 },
        { k: 'ring', t: 0.2, r: 480, waves: 6, gap: 0.2, style: 'double', sides: 12, rot: 0.8, c: 0, c2: 2, dmg: 2.2 },
        { k: 'rain', t: 1.0, n: 24, area: 'spiral', r: 360, g: 'star8', size: 26, boom: 80, dur: 2, c: 1, c2: 2, dmg: 3.4 },
        { k: 'comet', t: 1.4, n: 5, gap: 0.2, at: 'foe', spread: 180, g: 'sun', size: 40, boom: 150, fall: 0.5, c: 0, c2: 1, sh: 8, dmg: 3.4 },
        { k: 'vortex', t: 2.0, r: 420, arms: 8, g: 'star', dur: 2.6, pull: 300, end: 4.4, at: 'foe', c: 2, c2: 0, dmg: 3.4 },
        { k: 'screen', t: 4.0, flash: 0.5, dur: 0.8, c: 1 },
        { k: 'ring', t: 4.0, r: 600, waves: 2, gap: 0.15, style: 'glow', fill: true, c: 1, dmg: 3 }
    ], { sfx: { burn: 0.3, slow: 1, stun: 0.8, poison: 0.25, curse: 1, weaken: 1, blind: 1, bleed: 0.2 } });
})(typeof window !== 'undefined' ? window : globalThis);
