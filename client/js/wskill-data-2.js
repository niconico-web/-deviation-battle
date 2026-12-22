// ============================================
// School Battle
// wskill-data-2.js（同系統の2つの細属性を混ぜたときの武器スキル 36種）
// ============================================
(function (G) {
    'use strict';
    const WS = G.WSkill; if (!WS || !WS.def) return;
    const D = WS.def, P = WS.pal;
    // 2つの細属性の色を混ぜたパレット
    const PP = (tag, f1, f2) => { const a = WS.FINE_C[f1], b = WS.FINE_C[f2], base = WS.PAL[tag]; return [a, b, base[2]]; };

    // ===== 炎 =====
    D('p_fire_blaze_fire_magma', '焦熱地獄・業炎溶界', '業火が渦を巻く螺旋の火柱となり、足もとに溶岩の爆弾が敷き詰められる', PP('fire', 'fire_blaze', 'fire_magma'), 24, [
        { k: 'rain', n: 20, area: 'spiral', r: 340, g: 'flame', boom: 74, dur: 1.5, warn: 0.2, dmg: 2.2 },
        { k: 'mines', t: 0.3, n: 9, area: 280, g: 'orb', boom: 122, arm: 0.5, dur: 3, dmg: 2 },
        { k: 'ring', t: 0.9, r: 420, waves: 3, gap: 0.25, style: 'dash', sides: 5, rot: 1, dmg: 1.4 }
    ]);
    D('p_fire_blaze_fire_solar', '紅蓮の天蓋・業炎日輪', '小さな日輪が周回し、燃え尽きるときに敵へ向けて飛ぶ。空から炎の柱が降る', PP('fire', 'fire_blaze', 'fire_solar'), 25, [
        { k: 'buff', kind: 'power', sec: 4, style: 'ring', g: 'sun', gn: 6, rr: 40, r: 130, tick: 0.3, dmg: 1.4 },
        { k: 'orbit', t: 0.1, n: 5, r: 160, g: 'sun', size: 20, dur: 2.2, spin: 2.6, launch: 'foe', lboom: 80, expand: 0.5, dmg: 2.6 },
        { k: 'beam', t: 1.0, n: 5, from: 'sky', at: 'foe', dur: 0.8, w: 66, style: 'laser', dmg: 2 }
    ]);
    D('p_fire_magma_fire_solar', '溶岩の太陽・噴炎天', '地から溶岩の柱、天から灼熱の彗星。上下から挟まれた戦場が真っ赤に染まる', PP('fire', 'fire_magma', 'fire_solar'), 25, [
        { k: 'wall', form: 'line', n: 10, spacing: 72, g: 'pillar', r: 64, h: 160, gap: 0.05, dmg: 2 },
        { k: 'comet', t: 0.4, n: 2, gap: 0.3, at: 'far', g: 'orb', size: 48, boom: 220, fall: 0.6, tg: 'flame', sh: 6, dmg: 2.8 },
        { k: 'vortex', t: 0.9, r: 300, arms: 3, g: 'flame', dur: 2.2, pull: 180, end: 1.6, at: 'foe', dmg: 1.6 }
    ]);

    // ===== 氷 =====
    D('p_ice_frost_ice_blizzard', '凍嵐・氷結の白夜', '十字の氷刃が荒れ、雪片が十字に走る。白夜のあいだ敵は動けない', PP('ice', 'ice_frost', 'ice_blizzard'), 24, [
        { k: 'slash', n: 3, style: 'cross', r: 300, gap: 0.2, rot: 0.4, dmg: 2.2 },
        { k: 'shot', t: 0.2, n: 16, lay: 'cross', mv: 'sine', amp: 200, g: 'flake', size: 14, spd: 500, life: 1.4, trail: 'dots', gap: 0.04, dmg: 2.2 },
        { k: 'stop', t: 0.4, sec: 2, style: 'frost', r: 480 }
    ]);
    D('p_ice_frost_ice_abyss', '氷底の静寂・凍海', '海が凍って氷の底へ引きずり込まれる。氷柱が真上から突き刺さる', PP('ice', 'ice_frost', 'ice_abyss'), 25, [
        { k: 'pulse', kind: 'pull', r: 480, force: 300, at: 'foe', sides: 6 },
        { k: 'field', t: 0.2, style: 'frost', r: 290, dur: 3, slow: 1, at: 'foe', tick: 0.3, dmg: 1.6 },
        { k: 'rain', t: 0.5, n: 14, area: 'circle', r: 300, at: 'foe', g: 'crystal', size: 26, boom: 70, dur: 1.2, dmg: 2.4 },
        { k: 'ring', t: 1.3, r: 360, waves: 2, style: 'dash', dmg: 1.2 }
    ]);
    D('p_ice_blizzard_ice_abyss', '氷海嵐・極地の渦潮', '極地の吹雪が海を巻き上げ、氷塊が四方から回り込むように飛ぶ', PP('ice', 'ice_blizzard', 'ice_abyss'), 24, [
        { k: 'shot', n: 12, lay: 'ring', mv: 'boom', g: 'drop', size: 18, spd: 520, life: 1.6, trail: 'dots', pierce: true, dmg: 3 },
        { k: 'vortex', t: 0.2, r: 330, arms: 3, g: 'bubble', dur: 2.6, pull: 220, spin: 3.4, dmg: 1.8 },
        { k: 'comet', t: 0.9, n: 3, gap: 0.2, at: 'foe', spread: 120, g: 'flake', size: 34, boom: 120, fall: 0.5, dmg: 2.4 }
    ]);

    // ===== 雷 =====
    D('p_thunder_clap_thunder_tempest', '雷嵐轟天・神鳴りの暴風', '雲の上から稲妻の矢が降り、暴風が稲光を巻き込んで走り抜ける', PP('thunder', 'thunder_clap', 'thunder_tempest'), 22, [
        { k: 'shot', n: 22, from: 'sky', g: 'bolt', size: 20, spd: 900, life: 0.7, gap: 0.05, boom: 60, trail: 'line', dmg: 3 },
        { k: 'dash', t: 0.3, dist: 400, g: 'bolt', gap: 22, trailFx: true, w: 60, dmg: 1.4 },
        { k: 'ring', t: 0.8, r: 380, style: 'x', sides: 3, rot: 3, waves: 3, gap: 0.14, dmg: 1.6 }
    ]);
    D('p_thunder_clap_thunder_field', '雷磁の檻・稲妻回路', '四角い雷の檻が敵を閉じ込め、回路のように稲妻が走る', PP('thunder', 'thunder_clap', 'thunder_field'), 23, [
        { k: 'cage', sides: 4, r: 310, at: 'foe', follow: false, dur: 2.6, spin: 0.8, g: 'bolt', tick: 0.2, imp: 3, dmg: 2.4 },
        { k: 'chain', t: 0.3, hops: 10, style: 'arc', range: 420, delay: 0.1, w: 8, g: 'gear', dmg: 2.2 },
        { k: 'beam', t: 0.8, n: 4, spread: 6.28, style: 'laser', len: 480, w: 24, dur: 0.9, sweep: 1.5, dmg: 1.4 }
    ]);
    D('p_thunder_tempest_thunder_field', '磁嵐・大気震撼', '帯電した使い魔が周りを飛び回り、磁気の嵐が敵を弾き飛ばす', PP('thunder', 'thunder_tempest', 'thunder_field'), 24, [
        { k: 'summon', n: 4, g: 'bolt', dur: 4.5, rate: 2.8, gs: 18, upright: false, dmg: 3 },
        { k: 'pulse', t: 0.2, kind: 'push', r: 420, force: 340, sides: 8 },
        { k: 'ring', t: 0.3, r: 400, waves: 3, gap: 0.3, style: 'gear', sides: 8, g: 'gear', gn: 12, dmg: 1.8 }
    ]);

    // ===== 毒 =====
    D('p_poison_venom_poison_miasma', '毒霧の饗宴・腐蝕の園', '毒の雫が扇状に降り、霧の中に毒の花園が咲き誇る', PP('poison', 'poison_venom', 'poison_miasma'), 22, [
        { k: 'rain', n: 16, area: 'cone', len: 520, g: 'drop', size: 20, boom: 82, dur: 1.2, dmg: 2.4 },
        { k: 'field', t: 0.3, style: 'petal', r: 310, dur: 3.4, tick: 0.3, gn: 24, dmg: 2 },
        { k: 'mark', t: 0.5, n: 3, delay: 1.2, style: 'ring', g: 'drop', r: 130, dmg: 1.6 }
    ]);
    D('p_poison_venom_poison_serpent', '毒蛇の牙・蛇毒奔流', '蛇が二度地を這って突進し、毒の奔流が帯となって敵をなぎ倒す', PP('poison', 'poison_venom', 'poison_serpent'), 21, [
        { k: 'dash', dist: 330, w: 64, g: 'fang', gap: 22, trailFx: true, tg: 'drop', dmg: 1.4 },
        { k: 'dash', t: 0.4, dist: 330, a: 3.14, w: 64, g: 'fang', gap: 22, dmg: 1.4 },
        { k: 'beam', t: 0.85, n: 3, spread: 1.4, style: 'ribbon', len: 560, w: 56, dur: 1.2, dmg: 3 }
    ]);
    D('p_poison_miasma_poison_serpent', '瘴蛇の沼・這い寄る腐界', '蛇の牙が渦巻状に地から突き出し、腐った沼が足もとを蝕む', PP('poison', 'poison_miasma', 'poison_serpent'), 23, [
        { k: 'wall', form: 'spiral', n: 14, spacing: 34, g: 'fang', r: 62, h: 120, gap: 0.06, dmg: 2.4 },
        { k: 'field', t: 0.2, style: 'leaf', r: 330, dur: 3.6, tick: 0.3, slow: 1, dmg: 2 },
        { k: 'trail', t: 0.4, dur: 2, interval: 0.1, style: 'thorn', fr: 66, dmg: 1.2 }
    ]);

    // ===== 闇 =====
    D('p_dark_shadow_dark_death', '影葬・無明の刈り手', '影の分身が回転斬りを放ち、巨大な死神の鎌が闇の中で一閃する', PP('dark', 'dark_shadow', 'dark_death'), 22, [
        { k: 'screen', dim: 0.6, dur: 2.4, tint: '#040008' },
        { k: 'clone', n: 5, around: 'foe', r: 130, slashes: 2, gap: 0.1, style: 'spin', g: 'ghost', dmg: 2.6 },
        { k: 'slash', t: 1.0, n: 1, style: 'crescent', r: 400, arc: 3.2, g: 'scythe', dmg: 3, sh: 7 }
    ]);
    D('p_dark_shadow_dark_curse', '影呪・這う怨影', '怨影の使い魔が這い寄り、地に浮かぶ瞳が敵を睨みつける', PP('dark', 'dark_shadow', 'dark_curse'), 24, [
        { k: 'summon', n: 4, g: 'ghost', dur: 5, rate: 2.2, gs: 17, sg: 'skull', dmg: 2.6 },
        { k: 'stop', t: 0.2, sec: 2, style: 'gaze', r: 420 },
        { k: 'orbit', t: 0.6, n: 5, r: 100, g: 'eye', size: 15, dur: 2.6, spin: -3.4, launch: 'out', dmg: 2.4 }
    ]);
    D('p_dark_death_dark_curse', '死呪の宴・葬送曲', '葬送の旋律に乗って、音符が降り注ぎ、墓標が地に咲く', PP('dark', 'dark_death', 'dark_curse'), 25, [
        { k: 'rain', n: 20, area: 'rand', r: 360, g: 'note', size: 20, boom: 66, dur: 1.8, warn: 0.3, dmg: 2.6 },
        { k: 'field', t: 0.2, style: 'note', r: 320, dur: 3.2, tick: 0.35, gn: 16, dmg: 1.6 },
        { k: 'mark', t: 0.7, n: 4, delay: 1, style: 'sq', g: 'ankh', r: 120, chain: 160, dmg: 2 }
    ]);

    // ===== 聖 =====
    D('p_holy_light_holy_celestial', '天光の階・熾天の裁き', '光の階段が一直線に敵陣へ伸び、天から翼の羽が降りしきる', PP('holy', 'holy_light', 'holy_celestial'), 23, [
        { k: 'wall', form: 'zig', n: 12, spacing: 60, g: 'pillar', r: 56, h: 150, gap: 0.05, dmg: 2.2 },
        { k: 'rain', t: 0.2, n: 14, area: 'cone', len: 600, g: 'wing', size: 26, boom: 72, dur: 1.2, dmg: 2.2 },
        { k: 'beam', t: 0.8, n: 1, style: 'laser', len: 720, w: 110, dur: 0.8, tick: 0.1, dmg: 2.4 }
    ]);
    D('p_holy_light_holy_moon', '月光浄化・聖夜の祈り', '月と日の光が重なる輪となり、光の弾が祈りのように敵へ導かれる', PP('holy', 'holy_light', 'holy_moon'), 24, [
        { k: 'ring', r: 420, waves: 4, gap: 0.2, style: 'glow', fill: true, dmg: 1.6 },
        { k: 'shot', t: 0.2, n: 12, lay: 'ring', mv: 'hom', hom: 4, g: 'moon', size: 18, spd: 440, life: 1.6, trail: 'dots', dmg: 3 },
        { k: 'heal', t: 0.8, frac: 0.18, g: 'cross' }
    ]);
    D('p_holy_celestial_holy_moon', '月界の門・天月', '月の門が八角の結界を張り、天から月の塊が降り、光の使いが舞う', PP('holy', 'holy_celestial', 'holy_moon'), 25, [
        { k: 'cage', sides: 8, r: 300, g: 'moon', dur: 3, spin: 0.8, imp: 2.6, at: 'foe', follow: false, dmg: 2 },
        { k: 'comet', t: 0.3, n: 3, gap: 0.25, at: 'foe', spread: 130, g: 'moon', size: 44, boom: 150, fall: 0.6, dmg: 3 },
        { k: 'summon', t: 0.2, n: 3, g: 'wing', dur: 4, rate: 2.2, gs: 20, upright: true, dmg: 1.6 }
    ]);

    // ===== 力 =====
    D('p_power_steel_power_beast', '獣鋼の咆哮・鉄牙', '鉄の牙で二度突進し、巨大な×の爪痕を刻み、棘の衝撃波が広がる', PP('power', 'power_steel', 'power_beast'), 21, [
        { k: 'dash', dist: 320, w: 60, g: 'kunai', gr: 1, dmg: 1.4 },
        { k: 'slash', t: 0.35, n: 2, style: 'x', r: 280, gap: 0.2, rot: 0.6, dmg: 3 },
        { k: 'ring', t: 0.7, r: 380, waves: 2, gap: 0.2, style: 'spike', sides: 4, g: 'thorn', gn: 16, dmg: 1.6 }
    ]);
    D('p_power_steel_power_dragon', '鋼竜の一撃・竜鉄', '鋼の竜刃が三方に走り、竜の鉄槌が地を割る', PP('power', 'power_steel', 'power_dragon'), 24, [
        { k: 'comet', t: 0.5, n: 2, gap: 0.35, at: 'foe', g: 'gear', size: 52, boom: 190, fall: 0.5, sh: 8, dmg: 3 },
        { k: 'beam', n: 3, spread: 1.6, style: 'blade', len: 520, w: 70, dur: 0.9, tick: 0.1, dmg: 3 },
        { k: 'wall', t: 1.0, form: 'cross', n: 4, spacing: 90, g: 'kunai', r: 70, h: 130, gap: 0.1, dmg: 1.6 }
    ]);
    D('p_power_beast_power_dragon', '獣竜の暴走・牙竜覇', '獣の牙が重力に引かれて降り注ぎ、竜の爪の使い魔が暴れる', PP('power', 'power_beast', 'power_dragon'), 22, [
        { k: 'shot', n: 16, lay: 'fan', arc: 1.8, mv: 'grav', grav: 700, g: 'fang', size: 20, spd: 620, life: 1.2, boom: 50, gap: 0.03, dmg: 2.6 },
        { k: 'summon', t: 0.2, n: 3, g: 'claw', dur: 3.5, rate: 3, gs: 18, dmg: 2.2 },
        { k: 'beam', t: 0.6, n: 1, style: 'laser', len: 640, w: 90, dur: 1, sweep: -1.4, a: 0.7, dmg: 2.4 }
    ]);

    // ===== 守 =====
    D('p_guard_shell_guard_stone', '殻岩の要塞・不落', '四角い結界と岩の双壁。籠もるほど、近づく敵が傷つく', PP('guard', 'guard_shell', 'guard_stone'), 27, [
        { k: 'cage', sides: 4, r: 200, follow: true, dur: 3.6, spin: 0.5, g: 'shield', tick: 0.25, imp: 2, dmg: 2.4 },
        { k: 'wall', t: 0.1, form: 'twin', n: 5, spacing: 80, sep: 130, g: 'crystal', r: 68, h: 130, gap: 0.1, dmg: 2 },
        { k: 'buff', kind: 'guard', sec: 3.5, style: 'dome' }
    ]);
    D('p_guard_shell_guard_hide', '甲皮の鎧・堅牢', '盾が弧を描いて広がっていき、皮の鎧が傷を癒しながら衝撃を返す', PP('guard', 'guard_shell', 'guard_hide'), 27, [
        { k: 'orbit', n: 8, r: 80, g: 'shield', size: 16, dur: 3.6, spin: 2.4, expand: 1.6, upright: true, dmg: 3 },
        { k: 'buff', t: 0.1, kind: 'regen', sec: 4, heal: 0.3, style: 'halo' },
        { k: 'pulse', t: 0.2, kind: 'push', r: 360, force: 300 }
    ]);
    D('p_guard_stone_guard_hide', '岩皮の守り・不動大地', '大地を叩き、岩の鉱石がひしめく円と、地を揺らす衝撃が敵を押し潰す', PP('guard', 'guard_stone', 'guard_hide'), 26, [
        { k: 'ring', r: 360, waves: 4, gap: 0.3, fill: true, style: 'glow', kb: 240, dmg: 2.4 },
        { k: 'mines', t: 0.2, n: 8, area: 250, g: 'diamond', boom: 100, arm: 0.4, dur: 3, dmg: 2 },
        { k: 'wall', t: 0.6, form: 'circle', n: 3, spacing: 110, g: 'crystal', r: 70, h: 120, gap: 0.2, dmg: 1.6 }
    ]);

    // ===== 魔 =====
    D('p_magic_arcane_magic_void', '虚秘の魔陣・無底', '魔法陣が床に咲き、その中心が虚空に抜けて、魔力の星が吸い込まれる', PP('magic', 'magic_arcane', 'magic_void'), 24, [
        { k: 'field', style: 'rune', r: 340, dur: 3.4, pull: 1.8, sides: 8, at: 'foe', tick: 0.3, dmg: 2 },
        { k: 'vortex', t: 0.2, r: 300, arms: 6, g: 'star', dark: true, dur: 2.8, at: 'foe', end: 2.4, spin: 4, dmg: 2.4 },
        { k: 'shot', t: 0.6, n: 10, lay: 'ring', mv: 'accel', acc: 1.8, g: 'star8', size: 15, spd: 160, life: 1.3, trail: 'line', dmg: 2 }
    ]);
    D('p_magic_arcane_magic_time', '時秘術・永遠の魔法陣', '十二角の魔法陣が時を止め、音符のような魔法が螺旋に舞う', PP('magic', 'magic_arcane', 'magic_time'), 25, [
        { k: 'cage', sides: 12, r: 330, dur: 3.2, spin: 0.6, g: 'rune', tick: 0.3, imp: 2.4, dmg: 1.6 },
        { k: 'stop', t: 0.2, sec: 2.2, style: 'clock', r: 480 },
        { k: 'shot', t: 0.5, n: 20, lay: 'spiral', turn: 0.38, gap: 0.05, mv: 'drift', g: 'note', size: 16, spd: 420, life: 1.7, trail: 'dots', dmg: 3 }
    ]);
    D('p_magic_void_magic_time', '虚時の門・刻の奈落', '時の砂が虚空に落ち、止まった時間のなか、敵は黒い門へ引き込まれていく', PP('magic', 'magic_void', 'magic_time'), 26, [
        { k: 'pulse', kind: 'pull', r: 520, force: 320, at: 'foe', sides: 12 },
        { k: 'rain', t: 0.2, n: 14, area: 'circle', r: 280, at: 'foe', g: 'hourglass', size: 22, boom: 74, dur: 1.3, dmg: 2.6 },
        { k: 'blink', t: 0.7, to: 'foe', behind: true, boom: 120, dmg: 1.6 },
        { k: 'vortex', t: 0.9, r: 240, arms: 2, g: 'diamond', dark: true, dur: 1.8, pull: 360, end: 2.6, at: 'foe', dmg: 2 }
    ]);

    // ===== 速 =====
    D('p_speed_gale_speed_fleet', '疾風縮地・風走', '縮地で二度ワープし、風の足跡が連なって敵を巻き込む', PP('speed', 'speed_gale', 'speed_fleet'), 18, [
        { k: 'blink', to: 'ahead', d: 300, boom: 80, dmg: 1.2 },
        { k: 'slash', t: 0.25, n: 4, style: 'spiral', r: 200, arc: 6.4, gap: 0.08, rot: 1.3, dmg: 2.2 },
        { k: 'blink', t: 0.7, to: 'foe', boom: 100, dmg: 1.2 },
        { k: 'trail', t: 0.1, dur: 1.2, interval: 0.07, style: 'feather', fr: 56, fdur: 1, dmg: 0.8 }
    ]);
    D('p_speed_gale_speed_wing', '翼風・天駆ける刃', '空から風の刃が一斉に降り、翼の斬撃が弧を描いて旋回する', PP('speed', 'speed_gale', 'speed_wing'), 19, [
        { k: 'shot', n: 20, from: 'sky', g: 'blade', size: 18, spd: 1000, life: 0.6, gap: 0.04, trail: 'line', pierce: true, dmg: 3 },
        { k: 'beam', t: 0.3, n: 5, spread: 6.28, sweep: 2.2, style: 'blade', len: 380, w: 60, dur: 0.9, dmg: 2.6 },
        { k: 'ring', t: 0.5, r: 340, style: 'petal', g: 'wing', gn: 10, waves: 2, gap: 0.15, dmg: 1 }
    ]);
    D('p_speed_fleet_speed_wing', '俊翼・飛燕', '分身が囲んで突き、羽根の弾が戻り舞う。飛燕のように鋭く、美しい', PP('speed', 'speed_fleet', 'speed_wing'), 18, [
        { k: 'clone', n: 5, around: 'me', r: 90, slashes: 1, gap: 0.08, style: 'thrust', g: 'bat', dmg: 2.2 },
        { k: 'shot', t: 0.3, n: 8, lay: 'sides', mv: 'boom', g: 'feather', size: 18, spd: 600, life: 1.5, pierce: true, trail: 'line', gap: 0.05, dmg: 3 },
        { k: 'buff', t: 0.1, kind: 'haste', sec: 3, style: 'wings' }
    ]);

    // ===== 癒 =====
    D('p_heal_life_heal_regrow', '生再の泉・蘇生の螺旋', '命の泉の周りをハートの使い魔が巡り、雫が上へと昇って傷を癒す', PP('heal', 'heal_life', 'heal_regrow'), 25, [
        { k: 'orbit', n: 6, r: 110, g: 'heart', size: 15, dur: 3.2, spin: 2.2, launch: 'foe', dmg: 2.4 },
        { k: 'buff', t: 0.1, kind: 'regen', sec: 4, heal: 0.35, style: 'halo' },
        { k: 'rain', t: 0.4, n: 14, area: 'spiral', r: 240, g: 'heart', up: true, size: 14, boom: 62, dur: 1.4, warn: 0.1, dmg: 2 }
    ]);
    D('p_heal_life_heal_worldtree', '命樹の祝福・翠の泉', '翠の輪が環状に広がり、世界樹の葉がゆっくりと降る', PP('heal', 'heal_life', 'heal_worldtree'), 26, [
        { k: 'wall', form: 'circle', n: 4, spacing: 80, g: 'leaf', r: 62, h: 110, gap: 0.2, dmg: 2.2 },
        { k: 'ring', t: 0.2, r: 380, waves: 3, gap: 0.3, style: 'petal', g: 'leaf', gn: 14, dmg: 1.6 },
        { k: 'buff', t: 0.1, kind: 'regen', sec: 4, heal: 0.3, style: 'wings', g: 'leaf' },
        { k: 'heal', t: 0.6, frac: 0.2, g: 'leaf' }
    ]);
    D('p_heal_regrow_heal_worldtree', '再生の大樹・萌芽', '使い魔の葉が芽吹き、緑の渦が戦場を巻き、千鳥に枝が噴き出る', PP('heal', 'heal_regrow', 'heal_worldtree'), 25, [
        { k: 'summon', n: 4, g: 'leaf', dur: 5, rate: 2.2, gs: 16, dmg: 2.4 },
        { k: 'vortex', t: 0.2, r: 300, arms: 3, g: 'leaf', dur: 2.8, pull: 140, twist: 6, dmg: 2 },
        { k: 'wall', t: 0.6, form: 'zig', n: 9, spacing: 70, g: 'spear', r: 60, h: 120, gap: 0.06, dmg: 1.6 }
    ]);

    // ===== 運 =====
    D('p_luck_gold_luck_star', '金星の雨・煌めく幸運', '金貨と流れ星が同時に降り、巡るコインが敵へ飛ぶ', PP('luck', 'luck_gold', 'luck_star'), 23, [
        { k: 'comet', t: 0.3, n: 3, gap: 0.2, at: 'foe', spread: 150, g: 'diamond', size: 34, boom: 130, fall: 0.5, dmg: 2.6 },
        { k: 'rain', n: 20, area: 'circle', r: 350, g: 'coin', size: 20, boom: 70, dur: 1.6, dmg: 2.4 },
        { k: 'orbit', t: 0.2, n: 6, r: 100, g: 'coin', size: 14, dur: 2, spin: 4, launch: 'foe', dmg: 1.8 }
    ]);
    D('p_luck_gold_luck_chaos', '黄金の賽・強欲カオス', '金貨が壁に跳ね回り、賽の目の爆弾が敷かれ、運命の印が爆ぜる', PP('luck', 'luck_gold', 'luck_chaos'), 23, [
        { k: 'shot', n: 16, lay: 'rand', arc: 6.28, mv: 'bounce', g: 'coin', size: 16, spd: 560, life: 2, boom: 46, gap: 0.04, dmg: 2.6 },
        { k: 'mines', t: 0.3, n: 7, area: 300, g: 'dice', boom: 110, arm: 0.5, dur: 3, dmg: 2 },
        { k: 'mark', t: 0.6, n: 3, delay: 1, g: 'clover', style: 'tri', r: 140, dmg: 2 }
    ]);
    D('p_luck_star_luck_chaos', '星賽・運命の渦', '星が弧を描いて降り、運命の渦が賽を巻き込む。出る目は星の導きのまま', PP('luck', 'luck_star', 'luck_chaos'), 24, [
        { k: 'vortex', r: 310, arms: 3, g: 'dice', gs: 12, dur: 2.6, pull: 200, at: 'foe', end: 2, dmg: 2.2 },
        { k: 'shot', t: 0.2, n: 12, lay: 'rand', arc: 6.28, mv: 'lob', d: 360, h: 250, g: 'star', size: 18, boom: 80, life: 1.1, gap: 0.05, dmg: 2.6 },
        { k: 'rain', t: 0.8, n: 10, area: 'foes', g: 'card', size: 24, boom: 80, dur: 1, dmg: 2 }
    ]);
})(typeof window !== 'undefined' ? window : globalThis);
