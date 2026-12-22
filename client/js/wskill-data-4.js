// ============================================
// School Battle
// wskill-data-4.js（二色：主役が 闇・聖・力・守 のとき 44種）
// ============================================
(function (G) {
    'use strict';
    const WS = G.WSkill; if (!WS || !WS.def) return;
    const D = WS.def, P = WS.pal;

    // ================= 闇が主役 =================
    D('d_dark_fire', '闇焔の葬列・獄炎の舞', '怨念の使い魔が炎をまとって列をなし、闇の渦が獄炎を巻き上げる', P('dark', 'fire'), 24, [
        { k: 'screen', dim: 0.5, dur: 2.6, tint: '#080004' },
        { k: 'summon', n: 5, g: 'flame', dur: 4.5, rate: 2.4, gs: 18, sg: 'flame', c2: 1, dmg: 2.6 },
        { k: 'vortex', t: 0.3, r: 320, arms: 3, g: 'flame', dur: 2.6, pull: 220, end: 2.2, at: 'foe', dark: true, c: 1, dmg: 2.4 },
        { k: 'trail', t: 0.4, dur: 2, interval: 0.1, style: 'flame', fr: 60, c: 1, dmg: 1.2 }
    ]);
            D('d_dark_ice', '闇氷の棺・凍れる死', '氷の分身が敵を取り囲んで斬り、氷の双壁が棺のように閉じ、短剣の氷が降る', P('dark', 'ice'), 25, [
        { k: 'clone', n: 6, around: 'foes', maxT: 3, r: 120, slashes: 2, gap: 0.07, style: 'x', g: 'ghost', c: 1, dmg: 2.8 },
        { k: 'wall', t: 0.4, form: 'twin', n: 6, spacing: 68, sep: 120, g: 'dagger', r: 62, h: 140, gap: 0.07, c: 1, c2: 0, dmg: 2.2 },
        { k: 'rain', t: 0.8, n: 12, area: 'foes', g: 'dagger', size: 24, boom: 72, dur: 1.2, c: 0, dmg: 2.6 }
    ]);
    D('d_dark_thunder', '暗黒の落雷・闇を縫う閃光', '闇の中を瞬間移動しながら、黒い稲妻の帯を撒き散らす', P('dark', 'thunder'), 22, [
        { k: 'dash', dist: 380, w: 60, g: 'bolt', gap: 22, trailFx: true, tg: 'bolt', c: 0, dmg: 1.4 },
        { k: 'beam', t: 0.2, n: 5, spread: 6.28, style: 'bolt', len: 440, w: 34, dur: 0.7, c: 1, dmg: 2.6 },
        { k: 'blink', t: 0.6, to: 'back', d: 340, boom: 100, c: 0, dmg: 1.2 },
        { k: 'chain', t: 0.8, hops: 7, c: 1, style: 'zig', range: 380, dmg: 2 }
    ]);
    D('d_dark_poison', '暗毒の沼・這い寄る死', '深い闇が沼となり、大蛇の帯が這い、毒の髑髏が地に潜む', P('dark', 'poison'), 24, [
        { k: 'field', style: 'void', r: 340, dur: 3.6, tick: 0.3, slow: 1, c: 0, c2: 1, dmg: 2 },
        { k: 'beam', t: 0.2, n: 4, spread: 6.28, sweep: -1.8, style: 'ribbon', len: 400, w: 44, dur: 1.5, c: 1, dmg: 2.6 },
        { k: 'mines', t: 0.5, n: 7, area: 300, g: 'skull', boom: 110, arm: 0.5, dur: 3, c: 1, dmg: 2 }
    ]);
    D('d_dark_holy', '光と闇の黄昏・天秤の審判', '光と闇の刃が交差し、二つの輪が重なり、天秤の裁きが下る', P('dark', 'holy'), 25, [
        { k: 'beam', n: 2, spread: 0.9, sweep: 1.6, a: -0.4, style: 'blade', len: 560, w: 76, dur: 1.2, c: 0, c2: 1, dmg: 2.8 },
        { k: 'beam', t: 0.05, n: 2, spread: 0.9, sweep: -1.6, a: 0.4, style: 'blade', len: 560, w: 76, dur: 1.2, c: 1, c2: 0, dmg: 2.8 },
        { k: 'ring', t: 0.7, r: 420, waves: 3, gap: 0.2, style: 'double', sides: 8, rot: 1, c: 0, c2: 1, dmg: 1.8 },
        { k: 'mark', t: 0.4, n: 2, delay: 1.2, style: 'sq', g: 'hourglass', r: 150, dmg: 2.4 }
    ]);
    D('d_dark_power', '魔王の鉄拳・暗黒の剛撃', '魔王の拳が闇をまとって降り、十字の爪痕が地を割る', P('dark', 'power'), 23, [
        { k: 'dash', dist: 360, w: 70, g: 'skull', gr: 1, dmg: 1.4 },
        { k: 'comet', t: 0.3, n: 2, gap: 0.25, at: 'foe', g: 'scythe', size: 56, boom: 200, fall: 0.5, c: 0, c2: 1, sh: 9, dmg: 3 },
        { k: 'slash', t: 0.8, n: 2, style: 'cross', r: 310, gap: 0.25, rot: 0.78, dmg: 2.4 }
    ]);
    D('d_dark_guard', '影の城塞・闇の抱擁', '闇の城壁が身を包み、近づく敵を黒い手が引き寄せては押し返す', P('dark', 'guard'), 26, [
        { k: 'cage', sides: 6, r: 210, follow: true, dur: 3.6, spin: 0.9, g: 'skull', tick: 0.25, imp: 2.2, dmg: 2.2 },
        { k: 'buff', t: 0.1, kind: 'guard', sec: 3.4, style: 'dome' },
        { k: 'pulse', t: 0.3, kind: 'pull', r: 380, force: 240 },
        { k: 'pulse', t: 1.2, kind: 'push', r: 420, force: 380, sides: 6 }
    ]);
    D('d_dark_magic', '暗黒魔術・虚無の詠唱', '黒き魔法陣が円環に咲き、虚無の星が降り注ぐ', P('dark', 'magic'), 24, [
        { k: 'field', style: 'rune', r: 340, dur: 3.2, tick: 0.3, sides: 7, c: 0, c2: 1, dmg: 1.8 },
        { k: 'rain', t: 0.3, n: 18, area: 'spiral', r: 330, g: 'star8', size: 22, boom: 66, dur: 1.6, c: 1, dmg: 2.8 },
        { k: 'vortex', t: 1.0, r: 250, arms: 2, g: 'orb', dark: true, dur: 1.8, pull: 300, end: 2, at: 'foe', dmg: 2 }
    ]);
    D('d_dark_speed', '影の千刃・無明の疾走', '影が千の刃となって走り、見えない速さで斬り刻む', P('dark', 'speed'), 19, [
        { k: 'screen', dim: 0.5, dur: 1.8, tint: '#02000a' },
        { k: 'clone', n: 10, around: 'foes', maxT: 3, r: 100, slashes: 1, gap: 0.04, style: 'thrust', g: 'bat', dmg: 2.6 },
        { k: 'shot', t: 0.4, n: 18, lay: 'ring', g: 'kunai', size: 15, spd: 640, life: 0.9, pierce: true, trail: 'line', gap: 0.02, dmg: 2.6 }
    ]);
    D('d_dark_heal', '吸命の宴・血の再生', '敵の命が赤い心臓となって吸い上げられ、自分の傷を塞ぐ', P('dark', 'heal'), 25, [
        { k: 'buff', kind: 'life', sec: 5, lk: 0.006, style: 'orbit', g: 'heart', gn: 5, rr: 40, c: 1 },
        { k: 'vortex', t: 0.1, r: 320, arms: 3, g: 'heart', dur: 3, pull: 260, dark: true, spin: -3.4, c: 0, c2: 1, dmg: 3 },
        { k: 'mark', t: 0.4, n: 3, delay: 1, style: 'tri', g: 'heart', r: 130, dmg: 2 }
    ]);
    D('d_dark_luck', '悪魔の賭け・破滅のルーレット', '悪魔のカードが舞い、賽の目が破滅を告げる', P('dark', 'luck'), 22, [
        { k: 'orbit', n: 7, r: 130, g: 'card', size: 16, dur: 2.2, spin: 4, launch: 'foe', lboom: 66, dmg: 2.6 },
        { k: 'rain', t: 0.5, n: 14, area: 'rand', r: 340, g: 'dice', size: 24, boom: 76, dur: 1.5, c: 1, dmg: 2.6 },
        { k: 'mark', t: 0.7, n: 3, delay: 0.9, style: 'tri', g: 'skull', r: 130, dmg: 2 }
    ]);

    // ================= 聖が主役 =================
    D('d_holy_fire', '天炎の翼・聖なる業火', '炎の翼を広げ、翼の斬撃が天を掃き、羽根の炎が敵へ降る', P('holy', 'fire'), 24, [
        { k: 'buff', kind: 'haste', sec: 3.6, style: 'halo', c: 1 },
        { k: 'beam', t: 0.1, n: 2, spread: 3.14, sweep: 2.4, style: 'blade', len: 480, w: 80, dur: 1.2, c: 0, c2: 1, dmg: 2.8 },
        { k: 'shot', t: 0.5, n: 14, lay: 'fan', arc: 2.4, mv: 'hom', hom: 5, g: 'wing', size: 20, c: 1, spd: 500, life: 1.6, trail: 'flame', gap: 0.04, dmg: 2.8 }
    ]);
    D('d_holy_ice', '白光の氷輪・聖なる凍結', '白い光の輪が氷を呼び、光柱が敵を凍らせて貫く', P('holy', 'ice'), 24, [
        { k: 'ring', r: 420, waves: 3, gap: 0.2, style: 'double', c: 0, c2: 1, dmg: 1.8 },
        { k: 'rain', t: 0.3, n: 12, area: 'foes', pil: true, boom: 84, dur: 1.1, c: 1, dmg: 2.8 },
        { k: 'stop', t: 0.4, sec: 1.8, style: 'frost', r: 440, c: 1 }
    ]);
    D('d_holy_thunder', '神雷の槍・天の裁き槍', '雷光の槍が横一線に走り、天から降る稲妻が槍の軌跡をなぞる', P('holy', 'thunder'), 23, [
        { k: 'shot', n: 7, lay: 'line', span: 420, g: 'spear', size: 28, spd: 780, life: 0.9, pierce: true, trail: 'line', gap: 0.05, c: 0, dmg: 3 },
        { k: 'beam', t: 0.3, n: 4, from: 'sky', at: 'foe', dur: 0.7, w: 60, style: 'bolt', c: 1, dmg: 2.4 },
        { k: 'chain', t: 0.8, hops: 6, c: 1, style: 'arc', g: 'cross', dmg: 1.8 }
    ]);
    D('d_holy_poison', '清毒の滴・聖なる蝕み', '聖なる滴が降り、清らかな毒が円を広げて敵だけを蝕む', P('holy', 'poison'), 24, [
        { k: 'rain', n: 20, area: 'circle', r: 340, g: 'petal', size: 20, boom: 76, dur: 1.6, c: 1, c2: 0, dmg: 2.8 },
        { k: 'field', t: 0.3, style: 'petal', r: 300, dur: 3, tick: 0.35, c: 1, dmg: 2 },
        { k: 'heal', t: 0.9, frac: 0.12, g: 'drop' }
    ]);
    D('d_holy_dark', '黄昏の剣・光闇の交錯', '光の剣と闇の剣が螺旋に舞い、二色の柱が交互に落ちる', P('holy', 'dark'), 24, [
        { k: 'slash', n: 6, style: 'x', r: 280, gap: 0.14, rot: 0.55, c: 0, c2: 1, dmg: 2.8 },
        { k: 'rain', t: 0.4, n: 14, area: 'cross', r: 320, pil: true, boom: 70, dur: 1.2, c: 1, c2: 0, dmg: 2.6 },
        { k: 'screen', t: 0.3, dim: 0.4, dur: 1.8, tint: '#06030f' }
    ]);
    D('d_holy_power', '聖剣の鉄槌・天罰の剛撃', '天から巨大な聖剣が三度落ち、衝撃波が地を叩く', P('holy', 'power'), 23, [
        { k: 'comet', n: 3, gap: 0.28, at: 'foe', spread: 120, g: 'dagger', size: 60, boom: 190, fall: 0.5, from: -1.57, c: 0, c2: 1, sh: 9, dmg: 3.4 },
        { k: 'slash', t: 0.2, n: 1, style: 'wave', r: 380, arc: 3, g: 'blade', dmg: 2, sh: 6 },
        { k: 'ring', t: 1.0, r: 420, fill: true, style: 'glow', waves: 2, gap: 0.2, kb: 260, dmg: 1.6 }
    ]);
    D('d_holy_guard', '聖域の城壁・天使の盾', '天使の盾が翼をひろげて周回し、聖域が敵を寄せつけない', P('holy', 'guard'), 27, [
        { k: 'orbit', n: 5, r: 110, g: 'cross', size: 18, dur: 3.6, spin: 2.2, upright: true, launch: 'out', dmg: 3 },
        { k: 'cage', t: 0.1, sides: 6, r: 230, follow: true, dur: 3.4, g: 'cross', spin: 0.6, tick: 0.3, imp: 2, dmg: 1.8 },
        { k: 'buff', t: 0.1, kind: 'guard', sec: 3.5, style: 'halo' }
    ]);
    D('d_holy_magic', '聖魔法・神託の光陣', '黄金の魔法陣から神託の羽根が放たれ、光の環が広がる', P('holy', 'magic'), 24, [
        { k: 'field', style: 'rune', r: 340, dur: 3.2, tick: 0.3, sides: 8, c: 0, c2: 1, dmg: 1.8 },
        { k: 'summon', t: 0.1, n: 4, g: 'feather', dur: 4.2, rate: 2.6, gs: 18, c2: 1, dmg: 2.6 },
        { k: 'ring', t: 0.8, r: 430, style: 'rune', g: 'rune', gn: 12, waves: 2, gap: 0.2, dmg: 1.6 }
    ]);
    D('d_holy_speed', '光の疾走・天翔ける聖刃', '光の速さで貫き、虹色の光線が敵の背後から追い打ちをかける', P('holy', 'speed'), 19, [
        { k: 'dash', dist: 440, w: 56, g: 'diamond', trailFx: true, tg: 'cross', gap: 20, dmg: 1.4 },
        { k: 'blink', t: 0.45, to: 'foe', behind: true, boom: 90, dmg: 1.2 },
        { k: 'beam', t: 0.6, n: 3, style: 'prism', spread: 1.6, len: 620, w: 44, dur: 0.7, dmg: 2.8 }
    ]);
    D('d_holy_heal', '女神の祝福・全癒の光', '女神の翼が全身を包み、花びらの輪が傷を完全に癒す', P('holy', 'heal'), 28, [
        { k: 'buff', kind: 'regen', sec: 4.5, heal: 0.4, style: 'orbit', g: 'petal', gn: 6, rr: 40, c: 0 },
        { k: 'wall', t: 0.1, form: 'circle', n: 4, spacing: 80, g: 'petal', r: 62, h: 110, gap: 0.2, dmg: 2.2 },
        { k: 'ring', t: 0.3, r: 420, waves: 3, gap: 0.3, style: 'petal', g: 'cross', gn: 14, dmg: 1.8 },
        { k: 'heal', t: 0.7, frac: 0.25, g: 'cross' }
    ]);
            D('d_holy_luck', '星々の加護・奇跡の祈り', '祈りが星を呼び、星の使いが周回して敵へ飛び、星の螺旋が地から咲く', P('holy', 'luck'), 23, [
        { k: 'orbit', n: 7, r: 100, g: 'star', size: 17, dur: 2.4, spin: 3, expand: 1.4, launch: 'foe', lboom: 84, c: 1, dmg: 3 },
        { k: 'wall', t: 0.3, form: 'spiral', n: 12, spacing: 38, g: 'star8', r: 58, h: 110, gap: 0.06, c: 1, dmg: 2.4 },
        { k: 'heal', t: 1.2, frac: 0.1, g: 'star' }
    ]);

    // ================= 力が主役 =================
    D('d_power_fire', '鉄拳の業火・爆砕の拳', '炎をまとった拳が三度地を打ち、炎の輪が爆ぜて広がる', P('power', 'fire'), 22, [
        { k: 'slash', n: 3, style: 'ring', r: 260, gap: 0.3, grow: 0.25, c: 0, c2: 1, sh: 6, dmg: 2.4 },
        { k: 'ring', t: 0.2, r: 360, fill: true, style: 'glow', waves: 3, gap: 0.3, c: 1, kb: 260, dmg: 2 },
        { k: 'rain', t: 0.8, n: 10, area: 'foes', g: 'flame', size: 26, boom: 90, dur: 1, c: 1, dmg: 2 }
    ]);
    D('d_power_ice', '砕氷の剛撃・氷塊投げ', '氷塊を叩き割って投げつける。砕けた破片が四方へ跳ねる', P('power', 'ice'), 22, [
        { k: 'shot', n: 5, lay: 'fan', arc: 0.9, mv: 'lob', d: 380, h: 250, g: 'crystal', size: 34, boom: 120, life: 0.9, c: 1, c2: 0, split: { n: 6, spd: 380, size: 12, life: 0.6 }, gap: 0.1, dmg: 3.2 },
        { k: 'slash', t: 0.1, n: 2, style: 'wave', r: 320, arc: 2.6, c: 1, dmg: 2 },
        { k: 'pulse', t: 0.5, kind: 'push', r: 360, force: 260 }
    ]);
    D('d_power_thunder', '轟雷の拳・雷霆一撃', '雷を握りしめた拳が空を割り、衝撃波が稲妻になって走る', P('power', 'thunder'), 22, [
        { k: 'beam', n: 1, w: 120, len: 700, style: 'chain', g: 'bolt', dur: 0.8, tick: 0.1, c: 1, c2: 0, dmg: 3 },
        { k: 'ring', t: 0.2, r: 400, waves: 3, gap: 0.16, style: 'x', sides: 3, rot: 2.4, c: 1, c2: 0, dmg: 2.2 },
        { k: 'chain', t: 0.7, hops: 8, style: 'zig', w: 11, range: 380, c: 1, dmg: 2 }
    ]);
    D('d_power_poison', '毒牙の剛腕・蝕鉄', '毒を塗った牙が弾幕となって降り、毒の拳が地を這う', P('power', 'poison'), 22, [
        { k: 'shot', n: 18, lay: 'fan', arc: 2.2, mv: 'grav', grav: 800, g: 'fang', size: 19, c: 1, spd: 600, life: 1.3, boom: 50, gap: 0.03, dmg: 2.8 },
        { k: 'field', t: 0.4, style: 'bubble', r: 280, dur: 2.8, tick: 0.3, c: 1, c2: 0, at: 'foe', dmg: 1.8 },
        { k: 'slash', t: 0.9, n: 2, style: 'fang', r: 250, gap: 0.25, c: 1, dmg: 2 }
    ]);
    D('d_power_dark', '暗黒鉄槌・魔剛', '闇の力を宿した鉄槌が打ち下ろされ、闇の腕が敵を地へ叩き付ける', P('power', 'dark'), 24, [
        { k: 'screen', dim: 0.5, dur: 2.2, tint: '#05000a' },
        { k: 'comet', t: 0.1, n: 3, gap: 0.22, at: 'foe', spread: 100, g: 'skull', size: 54, boom: 180, fall: 0.45, c: 1, c2: 0, sh: 9, dmg: 3 },
        { k: 'pulse', t: 0.3, kind: 'pull', r: 440, force: 280, sides: 5 },
        { k: 'wall', t: 0.9, form: 'cross', n: 4, spacing: 90, g: 'spear', r: 70, h: 140, gap: 0.1, c: 1, dmg: 2 }
    ]);
    D('d_power_holy', '天誅の拳・神罰の鉄拳', '光の拳が天を割り、翼のある衝撃が一列に迫る', P('power', 'holy'), 23, [
        { k: 'dash', dist: 380, w: 74, g: 'wing', gr: 0, trailFx: true, tg: 'cross', c: 1, dmg: 1.6 },
        { k: 'wall', t: 0.3, form: 'line', n: 10, spacing: 68, g: 'trident', r: 64, h: 150, gap: 0.05, c: 1, c2: 0, dmg: 2.4 },
        { k: 'slash', t: 0.8, n: 1, style: 'ring', r: 320, sh: 8, c: 1, dmg: 2 }
    ]);
    D('d_power_guard', '不動の剛力・要塞崩し', '壁のように構えて押し返し、突進で要塞を粉砕する', P('power', 'guard'), 25, [
        { k: 'buff', kind: 'guard', sec: 2.6, style: 'ring', g: 'shield', gn: 5, rr: 40, r: 120, tick: 0.3, dmg: 1.6 },
        { k: 'pulse', t: 0.1, kind: 'push', r: 380, force: 400 },
        { k: 'dash', t: 0.9, dist: 460, w: 90, g: 'shield', gr: 0, trailFx: true, kb: 400, dmg: 2.6 },
        { k: 'ring', t: 1.1, r: 400, fill: true, style: 'glow', waves: 2, gap: 0.2, kb: 300, dmg: 2 }
    ]);
    D('d_power_magic', '魔力の拳・念動剛撃', '念動の力が敵を持ち上げ、魔力の拳が空中で叩き潰す', P('power', 'magic'), 23, [
        { k: 'pulse', kind: 'pull', r: 460, force: 340, sides: 4 },
        { k: 'shot', t: 0.2, n: 7, lay: 'fan', arc: 1.2, mv: 'accel', acc: 2, g: 'hammer', size: 24, c: 1, spd: 220, life: 1, pierce: true, trail: 'line', gap: 0.07, dmg: 3 },
        { k: 'cage', t: 0.5, sides: 4, r: 260, dur: 1.8, at: 'foe', follow: false, g: 'gear', imp: 3.2, dmg: 1.8 }
    ]);
    D('d_power_speed', '疾風怒濤・剛速の連撃', '剛力のまま疾風の速さで駆け、連続の打撃が嵐のように続く', P('power', 'speed'), 19, [
        { k: 'dash', dist: 360, w: 60, g: 'arrow', trailFx: true, dmg: 1.2 },
        { k: 'slash', t: 0.2, n: 8, style: 'crescent', r: 230, gap: 0.07, rot: 0.8, c: 1, dmg: 3.2 },
        { k: 'dash', t: 0.8, dist: 360, a: 3.14, w: 60, g: 'kunai', trailFx: true, dmg: 1.2 }
    ]);
    D('d_power_heal', '不屈の闘気・戦士の復活', '闘気が傷を塞ぎ、立ち上がる戦士の一撃が大地に刻まれる', P('power', 'heal'), 26, [
        { k: 'buff', kind: 'regen', sec: 4, heal: 0.35, style: 'ring', g: 'cross', gn: 6, rr: 42, r: 130, tick: 0.3, dmg: 2.2 },
        { k: 'slash', t: 0.2, n: 2, style: 'cross', r: 300, gap: 0.3, c: 0, dmg: 2.6 },
        { k: 'ring', t: 0.4, r: 380, waves: 3, gap: 0.3, style: 'spike', g: 'thorn', gn: 14, c: 1, dmg: 1.8 }
    ]);
    D('d_power_luck', '豪運の一撃・ジャイアントキリング', 'たまに桁違いの一撃が出る。賽が巨大な拳となって降ってくる', P('power', 'luck'), 22, [
        { k: 'rain', n: 8, area: 'foes', g: 'dice', size: 40, boom: 130, dur: 1.1, sh: 6, c: 0, c2: 1, dmg: 3.4 },
        { k: 'slash', t: 0.3, n: 3, style: 'crescent', r: 260, gap: 0.18, c: 1, dmg: 2 },
        { k: 'shot', t: 0.6, n: 10, lay: 'rand', arc: 6.28, mv: 'bounce', g: 'coin', size: 16, spd: 520, life: 1.8, boom: 44, c: 1, dmg: 1.8 }
    ]);

    // ================= 守が主役 =================
    D('d_guard_fire', '炎の鎧・焦熱の防壁', '燃え盛る鎧をまとい、炎の盾が周回し、触れるものを焼き払う', P('guard', 'fire'), 26, [
        { k: 'buff', kind: 'guard', sec: 3.6, style: 'ring', g: 'flame', gn: 8, rr: 46, r: 140, tick: 0.25, c: 1, dmg: 2.4 },
        { k: 'orbit', t: 0.1, n: 5, r: 120, g: 'flame', size: 18, dur: 3.4, spin: 3, c: 1, upright: true, launch: 'foe', lboom: 70, dmg: 3 },
        { k: 'ring', t: 0.4, r: 340, waves: 3, gap: 0.4, style: 'spike', g: 'flame', c: 1, dmg: 1.8 }
    ]);
    D('d_guard_ice', '氷盾の城・氷結の守り', '氷の盾が螺旋にひろがり、触れた敵は凍りつく', P('guard', 'ice'), 26, [
        { k: 'orbit', n: 8, r: 70, g: 'crystal', size: 17, dur: 3.6, spin: 2.6, expand: 2, c: 1, upright: true, dmg: 3 },
        { k: 'buff', t: 0.1, kind: 'guard', sec: 3.4, style: 'ring', g: 'flake', gn: 8, rr: 44, c: 1 },
        { k: 'field', t: 0.2, style: 'frost', r: 290, dur: 3.4, slow: 1, follow: true, tick: 0.35, dmg: 1.6 }
    ]);
    D('d_guard_thunder', '帯電の城壁・雷鳴の盾', '電気を帯びた壁が四方に立ち、触れた敵に雷が走る', P('guard', 'thunder'), 25, [
        { k: 'wall', form: 'cross', n: 4, spacing: 80, g: 'bolt', r: 66, h: 150, gap: 0.1, c: 1, c2: 0, dmg: 2.6 },
        { k: 'buff', t: 0.1, kind: 'guard', sec: 3.2, style: 'ring', g: 'bolt', gn: 6, r: 120, tick: 0.25, c: 1, dmg: 2.4 },
        { k: 'chain', t: 0.6, hops: 7, style: 'zig', range: 360, c: 1, dmg: 1.8 }
    ]);
    D('d_guard_poison', '毒鎧の守・腐食の盾', '毒を帯びた盾が周回し、地面に毒の沼を作る', P('guard', 'poison'), 26, [
        { k: 'orbit', n: 6, r: 100, g: 'bubble', size: 16, dur: 3.4, spin: 2.8, c: 1, upright: true, dmg: 2.6 },
        { k: 'trail', t: 0.1, dur: 3, interval: 0.12, style: 'bubble', fr: 66, c: 1, dmg: 1.8 },
        { k: 'buff', t: 0.1, kind: 'guard', sec: 3, style: 'dome', c: 1 },
        { k: 'pulse', t: 0.3, kind: 'push', r: 340, force: 260 }
    ]);
    D('d_guard_dark', '影の鎧・闇の守護', '影の鎧に包まれ、闇の瞳が周囲を睨み、近づく者を呪う', P('guard', 'dark'), 26, [
        { k: 'summon', t: 0.1, n: 3, g: 'eye', dur: 4, rate: 2.2, gs: 18, c: 1, dmg: 2.6 },
        { k: 'buff', kind: 'guard', sec: 3.6, style: 'dome', c: 1 },
        { k: 'stop', t: 0.3, sec: 1.6, style: 'gaze', r: 380 },
        { k: 'ring', t: 0.5, r: 360, waves: 2, gap: 0.3, style: 'dash', c: 1, dmg: 1.8 }
    ]);
    D('d_guard_holy', '聖盾の祈り・守護の光陣', '光の盾が輪をつくり、祈りが傷を癒し、聖なる陣が敵を寄せつけない', P('guard', 'holy'), 27, [
        { k: 'cage', sides: 5, r: 220, follow: true, dur: 3.6, g: 'shield', spin: 0.8, tick: 0.3, imp: 2, c: 1, dmg: 2 },
        { k: 'buff', t: 0.1, kind: 'regen', sec: 4, heal: 0.3, style: 'halo', c: 1 },
        { k: 'ring', t: 0.4, r: 400, waves: 3, gap: 0.3, style: 'glow', fill: true, c: 1, dmg: 1.8 }
    ]);
    D('d_guard_power', '鉄壁の突撃・城門破り', '盾を構えて加速し、盾ごと叩きつける。衝撃が城門を砕く', P('guard', 'power'), 24, [
        { k: 'buff', kind: 'guard', sec: 2.4, style: 'orbit', g: 'hammer', gn: 4, rr: 38 },
        { k: 'dash', dist: 460, w: 100, g: 'shield', gr: 0, trailFx: true, kb: 380, dmg: 2.8 },
        { k: 'wall', t: 0.5, form: 'twin', n: 5, spacing: 80, sep: 100, g: 'hammer', r: 66, h: 130, gap: 0.08, c: 1, dmg: 2 },
        { k: 'slash', t: 0.8, n: 1, style: 'ring', r: 300, sh: 7, kb: 280, dmg: 1.6 }
    ]);
    D('d_guard_magic', '魔法障壁・結界の大魔術', '多重の結界が回り、魔法陣が敵の動きを止め、結界が爆ぜる', P('guard', 'magic'), 27, [
        { k: 'cage', sides: 8, r: 240, follow: true, dur: 3.4, g: 'rune', spin: 1, tick: 0.25, imp: 2.4, dmg: 2 },
        { k: 'cage', t: 0.2, sides: 5, star: true, r: 170, follow: true, dur: 3.2, g: 'star', spin: -1.6, tick: 0.25, dmg: 1.4 },
        { k: 'buff', t: 0.1, kind: 'guard', sec: 3.4, style: 'dome', c: 1 },
        { k: 'stop', t: 0.6, sec: 1.4, style: 'clock', r: 380 }
    ]);
    D('d_guard_speed', '鉄壁の疾走・反撃の風', '盾を構えたまま風のように駆け、すれ違いざまに反撃を叩き込む', P('guard', 'speed'), 22, [
        { k: 'buff', kind: 'haste', sec: 3.5, style: 'orbit', g: 'shield', gn: 4, rr: 36 },
        { k: 'dash', dist: 380, w: 70, g: 'shield', trailFx: true, dmg: 1.6 },
        { k: 'clone', t: 0.4, n: 5, around: 'foes', maxT: 3, r: 100, slashes: 1, gap: 0.06, style: 'arc', g: 'shield', dmg: 2.6 },
        { k: 'dash', t: 0.8, dist: 380, a: 3.14, w: 70, g: 'shield', dmg: 1.6 }
    ]);
    D('d_guard_heal', '聖なる守護・癒しの城', '癒しの光の城壁が戦場に築かれ、傷が閉じていく', P('guard', 'heal'), 28, [
        { k: 'wall', form: 'circle', n: 3, spacing: 100, g: 'shield', r: 66, h: 120, gap: 0.22, dmg: 2.2 },
        { k: 'buff', t: 0.1, kind: 'regen', sec: 5, heal: 0.4, style: 'dome', c: 1 },
        { k: 'field', t: 0.2, style: 'heart', r: 280, dur: 4, tick: 0.4, follow: true, c: 1, dmg: 1.4 },
        { k: 'heal', t: 0.8, frac: 0.2, g: 'heart' }
    ]);
    D('d_guard_luck', '幸運の盾・福音の障壁', '幸運の盾が弾を跳ね返し、クローバーの障壁が敵を押し返す', P('guard', 'luck'), 26, [
        { k: 'orbit', n: 5, r: 110, g: 'ankh', size: 17, dur: 3.2, spin: 3.4, launch: 'foe', lboom: 66, c: 1, dmg: 2.6 },
        { k: 'buff', t: 0.1, kind: 'guard', sec: 3.2, style: 'halo' },
        { k: 'rain', t: 0.5, n: 14, area: 'ring', r: 300, g: 'coin', size: 20, boom: 74, dur: 1.4, c: 1, dmg: 2.4 },
        { k: 'pulse', t: 0.3, kind: 'push', r: 340, force: 260 }
    ]);
})(typeof window !== 'undefined' ? window : globalThis);
