// ============================================
// School Battle
// wskill-data-1.js（単色：1つの細属性を極めたときの武器スキル 36種）
// ============================================
(function (G) {
    'use strict';
    const WS = G.WSkill; if (!WS || !WS.def) return;
    const D = WS.def, P = WS.pal;

    // ===== 炎 =====
    D('m_fire_blaze', '業火の大伽藍・百鬼焼尽', '消えぬ炎の伽藍が立ち上がり、百鬼の髑髏が灼熱の輪を描いて駆け巡る', P('fire', 'fire_blaze'), 24, [
        { k: 'screen', dim: 0.45, dur: 2.4 },
        { k: 'wall', form: 'circle', n: 5, spacing: 92, g: 'flame', r: 78, h: 150, gap: 0.16, dmg: 1.4 },
        { k: 'shot', t: 0.5, n: 14, lay: 'ring', g: 'skull', size: 17, mv: 'spin', w: 2.4, spd: 420, life: 1.5, trail: 'flame', tg: 'flame', boom: 60, gap: 0.04, dmg: 1.6 },
        { k: 'field', t: 0.4, style: 'flame', r: 340, dur: 3.2, tick: 0.3, gn: 30, dmg: 1.2 }
    ]);
    D('m_fire_magma', '大噴火・ラヴァフォール', '地の底から噴き上がった溶岩弾が、放物線を描いて戦場に降り注ぐ', P('fire', 'fire_magma'), 22, [
        { k: 'wall', form: 'fan', n: 7, spacing: 82, g: 'pillar', r: 72, h: 170, gap: 0.07, dmg: 1.3 },
        { k: 'shot', t: 0.45, n: 16, lay: 'rand', arc: 3.6, mv: 'lob', d: 400, h: 280, g: 'orb', size: 22, boom: 108, trail: 'flame', life: 1.1, gap: 0.05, dmg: 2 },
        { k: 'field', t: 1.2, style: 'flame', r: 250, dur: 2.8, at: 'foe', tick: 0.25, dmg: 1 }
    ]);
    D('m_fire_solar', '日輪降臨・サンクレスト', '空に小さな太陽が生まれ、天蓋を焦がしながら敵陣へ墜ちてくる', P('fire', 'fire_solar'), 26, [
        { k: 'screen', flash: 0.4, dur: 0.7, c: 1 },
        { k: 'comet', n: 1, at: 'foe', size: 74, boom: 310, fall: 0.8, g: 'sun', from: -1.57, sh: 8, dmg: 3 },
        { k: 'ring', t: 0.85, r: 440, waves: 3, gap: 0.16, style: 'glow', g: 'sun', gn: 16, gs: 14, fill: true, dmg: 2 },
        { k: 'rain', t: 1.0, n: 12, area: 'ring', r: 280, g: 'flame', boom: 80, dur: 0.9, warn: 0.2, dmg: 1 }
    ]);

    // ===== 氷 =====
    D('m_ice_frost', '絶対零度・白銀の終焉', '時間さえ凍りつく静寂。氷の檻が閉じ、結晶の槍が降る', P('ice', 'ice_frost'), 25, [
        { k: 'stop', sec: 2.4, style: 'frost', r: 540 },
        { k: 'cage', t: 0.3, sides: 6, star: true, r: 270, g: 'flake', dur: 2.4, tick: 0.25, imp: 3, dmg: 2 },
        { k: 'rain', t: 0.7, n: 12, area: 'foes', g: 'crystal', size: 24, boom: 78, dur: 1.1, dmg: 1.6 }
    ]);
    D('m_ice_blizzard', '白き嵐・ブリザードレクイエム', '吹雪の大渦が敵を呑み込み、雪片の弾が蛇行して追いかける', P('ice', 'ice_blizzard'), 23, [
        { k: 'vortex', r: 350, arms: 5, g: 'flake', gs: 11, dur: 2.8, pull: 200, spin: 2.6, end: 1.4, dmg: 1.6 },
        { k: 'shot', t: 0.3, n: 22, lay: 'spiral', turn: 0.5, gap: 0.05, mv: 'sine', amp: 320, freq: 8, g: 'flake', size: 13, trail: 'dots', life: 1.5, spd: 520, dmg: 1.8 },
        { k: 'ring', t: 1.6, r: 360, waves: 2, gap: 0.2, style: 'petal', g: 'flake', sides: 6, dmg: 1 }
    ]);
    D('m_ice_abyss', '深海の咆哮・潮氷の大渦', '深海の水圧が氷の帯となって周囲を薙ぎ、泡の領域が敵を絡め取る', P('ice', 'ice_abyss'), 24, [
        { k: 'field', style: 'bubble', r: 310, dur: 3.2, pull: 1.4, slow: 1, tick: 0.3, gn: 24, dmg: 1.4 },
        { k: 'beam', t: 0.2, n: 4, spread: 6.28, sweep: -2.6, style: 'ribbon', len: 430, w: 52, dur: 1.7, tick: 0.12, dmg: 2.2 },
        { k: 'ring', t: 1.5, r: 400, style: 'double', sides: 8, rot: 0.8, waves: 2, gap: 0.18, dmg: 1.2 }
    ]);

    // ===== 雷 =====
    D('m_thunder_clap', '雷霆万鈞・天鼓', '天鼓が鳴り、無数の落雷が戦場を貫く。稲妻は敵から敵へ跳ね回る', P('thunder', 'thunder_clap'), 22, [
        { k: 'rain', n: 18, area: 'foes', pil: true, boom: 88, dur: 1.4, sh: 3, dmg: 2.4 },
        { k: 'chain', t: 0.35, hops: 9, w: 10, range: 380, delay: 0.09, ramp: 0.08, dmg: 1.6 },
        { k: 'ring', t: 1.3, r: 380, style: 'x', sides: 3, rot: 2, waves: 2, gap: 0.2, dmg: 1 }
    ]);
    D('m_thunder_tempest', '天変の大嵐・風神雷神', '風神の突風と雷神の稲光が一体となって、扇状に荒れ狂う', P('thunder', 'thunder_tempest'), 23, [
        { k: 'beam', n: 5, spread: 2.4, style: 'bolt', len: 580, w: 38, dur: 0.6, tick: 0.1, dmg: 2 },
        { k: 'shot', t: 0.25, n: 5, lay: 'line', span: 340, mv: 'accel', acc: 1.4, g: 'feather', size: 22, spd: 380, trail: 'line', life: 1.1, pierce: true, gap: 0.08, dmg: 2 },
        { k: 'vortex', t: 0.6, r: 300, arms: 3, g: 'feather', dur: 2, pull: 240, spin: 4.5, dmg: 1.2, at: 'foe' }
    ]);
    D('m_thunder_field', '超電磁・レールの雨', '見えない力場が格子状に走り、電磁の柱が整然と降り注ぐ', P('thunder', 'thunder_field'), 24, [
        { k: 'rain', n: 25, area: 'grid', r: 280, at: 'foe', pil: true, boom: 56, dur: 1.5, warn: 0.3, dmg: 2 },
        { k: 'beam', t: 0.2, n: 2, spread: 3.14, style: 'laser', len: 760, w: 26, dur: 1.2, tick: 0.1, dmg: 1.6 },
        { k: 'cage', t: 0.5, sides: 4, r: 300, dur: 1.6, g: 'gear', spin: 2.5, imp: 2, at: 'foe', follow: false, dmg: 1.4 }
    ]);

    // ===== 毒 =====
    D('m_poison_venom', '猛毒蛇王・千牙', '千の牙が輪を描いて放たれ、噛みついた敵をどこまでも追う', P('poison', 'poison_venom'), 21, [
        { k: 'shot', n: 24, lay: 'ring', mv: 'hom', hom: 6, hd: 0.3, g: 'fang', size: 15, spd: 460, life: 1.8, trail: 'dots', gap: 0.025, dmg: 3 },
        { k: 'field', t: 0.4, style: 'bubble', r: 280, dur: 3, tick: 0.3, gn: 20, dmg: 1.2 },
        { k: 'mark', t: 0.6, n: 4, delay: 1, r: 120, style: 'tri', g: 'skull', dmg: 1.6 }
    ]);
    D('m_poison_miasma', '瘴気の沼・腐界', '紫の霧が地を這って広がり、足跡のように毒の沼を残す', P('poison', 'poison_miasma'), 22, [
        { k: 'field', style: 'skull', r: 360, dur: 4, tick: 0.3, slow: 1, gn: 18, dmg: 2 },
        { k: 'trail', t: 0.2, dur: 2.2, interval: 0.1, style: 'bubble', fr: 70, dmg: 1.4 },
        { k: 'mines', t: 0.5, n: 8, area: 300, g: 'skull', boom: 110, arm: 0.6, dur: 3, dmg: 1.6 }
    ]);
    D('m_poison_serpent', '大蛇の顎・八岐', '八つの首をもつ大蛇が、ゆらめく帯となって四方へ噛みつく', P('poison', 'poison_serpent'), 24, [
        { k: 'beam', n: 8, spread: 6.28, sweep: 1.2, style: 'ribbon', len: 470, w: 46, dur: 1.5, tick: 0.14, dmg: 3 },
        { k: 'slash', t: 0.4, n: 4, style: 'fang', r: 210, gap: 0.3, rot: 1.57, dmg: 2 },
        { k: 'stop', t: 0.2, sec: 1.8, style: 'web', r: 380 }
    ]);

    // ===== 闇 =====
    D('m_dark_shadow', '影の宴・千影夜行', '足もとの影が分身となって群がり、四方から斬り刻んで闇に溶ける', P('dark', 'dark_shadow'), 23, [
        { k: 'screen', dim: 0.6, dur: 2.6, tint: '#050010' },
        { k: 'clone', n: 8, around: 'foes', maxT: 3, r: 110, slashes: 2, gap: 0.07, style: 'x', g: 'ghost', dmg: 3 },
        { k: 'dash', t: 1.4, dist: 300, g: 'ghost', trailFx: true, dmg: 1.2 }
    ]);
    D('m_dark_death', '死神の大鎌・冥府の門', '巨大な鎌が空を裂き、印をつけられた者の頭上に冥府の門が開く', P('dark', 'dark_death'), 25, [
        { k: 'slash', n: 3, style: 'wave', r: 320, arc: 2.8, gap: 0.22, rot: 0.8, g: 'scythe', dmg: 2 },
        { k: 'mark', t: 0.3, n: 4, delay: 1.1, style: 'sq', g: 'skull', r: 135, chain: 150, dmg: 2.4 },
        { k: 'rain', t: 0.8, n: 8, area: 'foes', g: 'scythe', size: 26, boom: 70, dur: 0.8, dmg: 1.6 }
    ]);
    D('m_dark_curse', '呪詛の大合唱・怨嗟の海', '無数の瞳が床に浮かび、怨念の髑髏が周回しながら呪いを謡う', P('dark', 'dark_curse'), 24, [
        { k: 'field', style: 'eye', r: 330, dur: 3.6, tick: 0.35, gn: 14, gs: 16, dmg: 1.8 },
        { k: 'orbit', t: 0.2, n: 7, r: 130, g: 'skull', size: 16, dur: 2.6, spin: 3, launch: 'foe', dmg: 2.4 },
        { k: 'stop', t: 0.5, sec: 1.6, style: 'gaze', r: 400 }
    ]);

    // ===== 聖 =====
    D('m_holy_light', '聖光の裁き・ホーリーレイ', '天から降る裁きの光柱と、三角の結界が、悪を中心へ追い詰める', P('holy', 'holy_light'), 22, [
        { k: 'beam', n: 6, from: 'sky', at: 'foe', spread: 0, dur: 0.9, w: 70, tick: 0.1, style: 'laser', dmg: 2.2 },
        { k: 'cage', t: 0.3, sides: 3, r: 250, dur: 2, g: 'cross', spin: 1.8, imp: 3, at: 'foe', follow: false, dmg: 2 },
        { k: 'beam', t: 0.9, n: 3, style: 'prism', spread: 1.2, len: 640, w: 40, dur: 0.7, dmg: 1.4 }
    ]);
    D('m_holy_celestial', '天界の門・熾天の行進', '天界の門が開き、光の翼を持つ列が一直線に行進する', P('holy', 'holy_celestial'), 25, [
        { k: 'wall', form: 'twin', n: 9, spacing: 76, sep: 90, g: 'wing', r: 64, h: 120, gap: 0.08, dmg: 2.4 },
        { k: 'summon', t: 0.3, n: 3, g: 'feather', dur: 4.5, rate: 2.4, c2: 1, dmg: 2 },
        { k: 'rain', t: 0.9, n: 10, area: 'line', len: 560, pil: true, boom: 70, dur: 0.9, dmg: 1.4 }
    ]);
    D('m_holy_moon', '月光の祈り・ルナティックドーン', '夜が降り、月の領域が満ちる。月の雫が敵を貫き、自分を癒す', P('holy', 'holy_moon'), 24, [
        { k: 'screen', dim: 0.5, dur: 3, tint: '#050818', c: 1 },
        { k: 'field', style: 'moon', r: 320, dur: 3.4, tick: 0.35, gn: 12, gs: 18, dmg: 1.6 },
        { k: 'rain', t: 0.4, n: 16, area: 'circle', r: 330, g: 'moon', size: 20, boom: 66, dur: 1.4, dmg: 2 },
        { k: 'heal', t: 1.5, frac: 0.2, g: 'moon' }
    ]);

    // ===== 力 =====
    D('m_power_steel', '鋼鉄の巨人・アイアンカタストロフ', '巨大な鉄槌が次々と落ち、鋼の歯車が回転しながら地を砕く', P('power', 'power_steel'), 24, [
        { k: 'comet', n: 3, gap: 0.3, at: 'foe', spread: 110, g: 'hammer', size: 46, boom: 150, fall: 0.5, from: -1.57, sh: 7, dmg: 3 },
        { k: 'ring', t: 0.2, r: 340, style: 'gear', sides: 4, rot: 0.6, waves: 3, gap: 0.3, g: 'gear', gn: 12, dmg: 2 },
        { k: 'slash', t: 1.2, n: 1, style: 'ring', r: 260, dmg: 1.4, sh: 6 }
    ]);
    D('m_power_beast', '百獣の王・獣王の咆哮', '獣の牙が群れとなって駆け抜け、王の爪が地を引き裂く', P('power', 'power_beast'), 21, [
        { k: 'dash', dist: 340, w: 60, g: 'claw', gr: 1, trailFx: true, tg: 'fang', dmg: 2 },
        { k: 'shot', t: 0.3, n: 12, lay: 'fan', arc: 1.9, g: 'claw', size: 20, mv: 'accel', acc: 1.2, spd: 360, pierce: true, trail: 'spark', life: 1, gap: 0.03, dmg: 2.6 },
        { k: 'slash', t: 0.6, n: 3, style: 'fang', r: 230, gap: 0.2, dmg: 2, sh: 4 }
    ]);
    D('m_power_dragon', '竜王の咆哮・ドラゴンブレイカー', '竜王の息が扇状に薙ぎ払い、天からの竜爪が大地を割る', P('power', 'power_dragon'), 25, [
        { k: 'beam', n: 1, sweep: 1.6, a: -0.8, style: 'laser', len: 620, w: 120, dur: 1.4, tick: 0.1, c: 0, dmg: 3 },
        { k: 'wall', t: 0.2, form: 'fan', n: 8, spacing: 86, g: 'claw', r: 70, h: 130, gap: 0.09, dmg: 1.8 },
        { k: 'comet', t: 1.0, n: 2, gap: 0.3, at: 'foe', g: 'fang', size: 50, boom: 190, fall: 0.55, sh: 7, dmg: 2.4 }
    ]);

    // ===== 守 =====
    D('m_guard_shell', '甲殻の城・ポリスの盾', '甲殻のドームに身を包み、堅い盾が周回して近づく者を弾き飛ばす', P('guard', 'guard_shell'), 26, [
        { k: 'buff', kind: 'guard', sec: 3.5, style: 'dome', r: 130, tick: 0.3, dmg: 1.4 },
        { k: 'orbit', n: 6, r: 105, g: 'shield', size: 17, dur: 3.5, spin: 2.2, upright: true, launch: 'out', dmg: 3 },
        { k: 'pulse', t: 0.2, kind: 'push', r: 360, force: 320, sides: 6 }
    ]);
    D('m_guard_stone', '巨岩の守護・タイタンウォール', '巨人の岩壁が十字に立ちはだかり、地鳴りが敵を押し返す', P('guard', 'guard_stone'), 25, [
        { k: 'wall', form: 'cross', n: 5, spacing: 85, g: 'crystal', r: 78, h: 150, gap: 0.12, dmg: 3 },
        { k: 'pulse', t: 0.1, kind: 'push', r: 400, force: 360 },
        { k: 'field', t: 0.4, style: 'gear', r: 300, dur: 3.2, slow: 1, tick: 0.4, gn: 10, dmg: 1.4 },
        { k: 'buff', t: 0.1, kind: 'guard', sec: 2.5, style: 'halo' }
    ]);
    D('m_guard_hide', '不朽の鎧皮・不屈の意地', '分厚い皮が傷を塞ぎ、棘の輪が衝撃となって広がり続ける', P('guard', 'guard_hide'), 27, [
        { k: 'buff', kind: 'regen', sec: 4, heal: 0.3, style: 'ring', g: 'thorn', r: 150, tick: 0.3, gn: 8, dmg: 2.4 },
        { k: 'ring', t: 0.2, r: 330, waves: 4, gap: 0.5, style: 'spike', g: 'thorn', gn: 16, gs: 14, dmg: 2 },
        { k: 'wall', t: 0.5, form: 'circle', n: 3, spacing: 100, g: 'thorn', r: 70, h: 110, gap: 0.2, dmg: 1.4 }
    ]);

    // ===== 魔 =====
    D('m_magic_arcane', 'アルカナの奔流・秘術大全', '六芒の魔法陣が咲き、ルーンの星が放射状に踊りながら飛ぶ', P('magic', 'magic_arcane'), 23, [
        { k: 'ring', r: 330, sides: 6, style: 'rune', rot: 1.4, waves: 3, gap: 0.22, g: 'rune', gn: 12, dmg: 1.6 },
        { k: 'shot', t: 0.2, n: 18, lay: 'star', arms: 6, mv: 'spin', w: 1.8, g: 'rune', size: 15, spd: 380, life: 1.7, trail: 'line', boom: 54, gap: 0.04, dmg: 2.6 },
        { k: 'cage', t: 0.6, sides: 5, star: true, r: 270, g: 'star', dur: 2, spin: 1.6, imp: 2.4, dmg: 1.4 }
    ]);
    D('m_magic_void', '虚空の門・ヴォイドゲート', '虚空の門が開いて光さえ呑み込み、閉じる瞬間にすべてを爆ぜさせる', P('magic', 'magic_void'), 26, [
        { k: 'screen', dim: 0.65, dur: 2.8, tint: '#02000a' },
        { k: 'vortex', r: 400, arms: 4, g: 'orb', dur: 2.6, pull: 340, dark: true, end: 3.5, at: 'foe', dmg: 3.4 },
        { k: 'pulse', t: 0.1, kind: 'pull', r: 520, force: 300, at: 'foe', sides: 8 }
    ]);
    D('m_magic_time', '時の砂・クロノブレイク', '砂時計の砂が落ち、止まった敵の頭上に時間の欠片が降る', P('magic', 'magic_time'), 26, [
        { k: 'stop', sec: 2.6, style: 'clock', r: 560 },
        { k: 'field', t: 0.2, style: 'sand', r: 320, dur: 3, tick: 0.3, gn: 26, at: 'foe', dmg: 1.4 },
        { k: 'rain', t: 0.5, n: 12, area: 'foes', g: 'hourglass', size: 24, boom: 76, dur: 1.4, dmg: 2.4 },
        { k: 'mark', t: 0.4, n: 3, delay: 1.8, style: 'ring', g: 'hourglass', r: 150, dmg: 2 }
    ]);

    // ===== 速 =====
    D('m_speed_gale', '神速の風刃・ゲイルダンス', '風の刃が螺旋に舞い、三連の突進が敵の間を駆け抜ける', P('speed', 'speed_gale'), 19, [
        { k: 'slash', n: 6, style: 'spiral', r: 220, arc: 6.4, gap: 0.09, rot: 0.9, dmg: 2.4 },
        { k: 'dash', t: 0.1, dist: 300, a: 0.5, w: 50, dmg: 1 },
        { k: 'dash', t: 0.5, dist: 300, a: -2.4, w: 50, dmg: 1 },
        { k: 'shot', t: 0.9, n: 12, lay: 'ring', g: 'blade', size: 15, spd: 520, life: 0.9, pierce: true, trail: 'line', dmg: 2 }
    ]);
    D('m_speed_fleet', '千里の駆け・縮地乱舞', '瞬きの間に敵の背後へ。縮地の残像が突きの雨を降らせる', P('speed', 'speed_fleet'), 18, [
        { k: 'blink', to: 'foe', behind: true, boom: 90, dmg: 1.4 },
        { k: 'clone', t: 0.2, n: 7, around: 'foe', r: 100, slashes: 2, gap: 0.05, style: 'thrust', g: 'ghost', dmg: 3 },
        { k: 'trail', t: 0.2, dur: 1.4, interval: 0.08, style: 'star', fr: 50, fdur: 1, dmg: 0.8 }
    ]);
    D('m_speed_wing', '天翔ける翼・ウィングバースト', '光の翼を広げて加速し、羽根の矢が弧を描いて敵を追う', P('speed', 'speed_wing'), 20, [
        { k: 'buff', kind: 'haste', sec: 4, style: 'wings', c: 0 },
        { k: 'shot', t: 0.2, n: 14, lay: 'fan', arc: 2.6, mv: 'hom', hom: 5, g: 'feather', size: 18, spd: 600, life: 1.6, trail: 'line', gap: 0.04, dmg: 3 },
        { k: 'ring', t: 0.15, r: 320, style: 'petal', g: 'feather', gn: 14, waves: 2, gap: 0.15, dmg: 1.2 }
    ]);

    // ===== 癒 =====
    D('m_heal_life', '命の泉・ライフフォンテン', '足もとから命の泉が湧き出し、水の輪が広がって傷を癒す', P('heal', 'heal_life'), 26, [
        { k: 'field', style: 'heart', r: 300, dur: 3.6, tick: 0.35, gn: 14, follow: true, dmg: 1.4 },
        { k: 'ring', r: 380, waves: 3, gap: 0.35, style: 'double', dmg: 1.6 },
        { k: 'rain', t: 0.3, n: 12, area: 'circle', r: 260, up: true, g: 'drop', size: 16, boom: 64, dur: 1.2, warn: 0.1, dmg: 1.2 },
        { k: 'heal', t: 0.5, frac: 0.25, g: 'cross' }
    ]);
    D('m_heal_regrow', '再生の螺旋・リジェネシス', '緑の螺旋が戦場を巡り、傷が閉じる。再生の力が敵へも芽吹く', P('heal', 'heal_regrow'), 25, [
        { k: 'buff', kind: 'regen', sec: 4, heal: 0.35, style: 'orbit', g: 'leaf', gn: 8, rr: 44 },
        { k: 'vortex', r: 290, arms: 2, g: 'leaf', gs: 12, dur: 3, pull: 120, spin: 2.2, twist: 5.5, tick: 0.35, dmg: 2.4 },
        { k: 'shot', t: 0.3, n: 10, lay: 'spiral', turn: 0.62, gap: 0.06, mv: 'drift', g: 'leaf', size: 16, spd: 340, life: 1.6, dmg: 2 }
    ]);
    D('m_heal_worldtree', '世界樹の祝福・ユグドの息吹', '世界樹が根を張り、翠の螺旋が咲く。息吹が味方を癒し敵を押し返す', P('heal', 'heal_worldtree'), 27, [
        { k: 'wall', form: 'spiral', n: 12, spacing: 36, g: 'leaf', r: 58, h: 110, gap: 0.07, dmg: 2.2 },
        { k: 'buff', t: 0.1, kind: 'regen', sec: 4, heal: 0.3, style: 'wings', g: 'leaf' },
        { k: 'field', t: 0.4, style: 'leaf', r: 340, dur: 3.2, tick: 0.4, gn: 22, dmg: 1.6 },
        { k: 'pulse', t: 1.0, kind: 'push', r: 380, force: 260 }
    ]);

    // ===== 運 =====
    D('m_luck_gold', '黄金の雨・ミダスタッチ', '黄金の硬貨が空から降り注ぎ、触れたものをすべて黄金の爆発に変える', P('luck', 'luck_gold'), 22, [
        { k: 'rain', n: 26, area: 'rand', r: 360, g: 'coin', size: 20, boom: 72, dur: 1.8, warn: 0.25, dmg: 3 },
        { k: 'field', t: 0.2, style: 'gold', r: 300, dur: 3, tick: 0.35, gn: 22, dmg: 1.2 },
        { k: 'mark', t: 0.5, n: 3, delay: 1.2, g: 'coin', style: 'sq', r: 140, dmg: 1.8 }
    ]);
    D('m_luck_star', '星降る夜の奇跡・ラッキースター', '夜空から星が流れ、願いのように敵へ吸い寄せられていく', P('luck', 'luck_star'), 24, [
        { k: 'screen', dim: 0.45, dur: 2.6, tint: '#050818', c: 1 },
        { k: 'comet', n: 5, gap: 0.2, at: 'foe', spread: 180, g: 'star', size: 30, boom: 120, fall: 0.5, tg: 'star', dmg: 3 },
        { k: 'shot', t: 0.4, n: 16, lay: 'rand', arc: 6.28, mv: 'hom', hom: 4, g: 'star8', size: 14, spd: 440, life: 1.6, trail: 'spark', gap: 0.04, dmg: 2.2 }
    ]);
    D('m_luck_chaos', '混沌の賽・カオスジャックポット', '賽が宙を舞い、どんな目が出るかは誰にもわからない。大当たりなら城が崩れる', P('luck', 'luck_chaos'), 23, [
        { k: 'orbit', n: 6, r: 120, g: 'dice', size: 17, dur: 2, spin: 5, launch: 'foe', lboom: 70, dmg: 2.6 },
        { k: 'shot', t: 0.3, n: 14, lay: 'rand', arc: 6.28, mv: 'bounce', g: 'card', size: 15, spd: 520, life: 2, boom: 50, gap: 0.05, dmg: 2 },
        { k: 'rain', t: 0.8, n: 5, area: 'foes', g: 'dice', size: 34, boom: 150, dur: 0.8, sh: 5, dmg: 3 }
    ]);
})(typeof window !== 'undefined' ? window : globalThis);
