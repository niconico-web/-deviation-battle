// ============================================
// School Battle
// wskill-data-3.js（二色：主役が 炎・氷・雷・毒 のとき 44種）
// ============================================
//  d_<主役>_<脇役>：主役の系統が「出し方」、脇役の系統が「色と添え物」。
(function (G) {
    'use strict';
    const WS = G.WSkill; if (!WS || !WS.def) return;
    const D = WS.def, P = WS.pal;

    // ================= 炎が主役 =================
    D('d_fire_ice', '紅氷双牙・相剋の刃', '紅と蒼の二本の刃が背中合わせに回り、凍てつく雪片が蛇行して追う', P('fire', 'ice'), 21, [
        { k: 'beam', n: 2, spread: 3.14, sweep: 3.2, style: 'blade', len: 470, w: 74, dur: 1.3, c: 0, c2: 1, dmg: 3 },
        { k: 'shot', t: 0.3, n: 12, lay: 'ring', mv: 'sine', amp: 240, g: 'flake', size: 14, c: 1, trail: 'dots', spd: 480, life: 1.4, gap: 0.03, dmg: 2 },
        { k: 'ring', t: 1.0, r: 380, style: 'double', sides: 6, waves: 2, gap: 0.2, c: 0, c2: 1, dmg: 1.4 }
    ]);
    D('d_fire_thunder', '紅雷轟天・プラズマの業火', '炎の柱が稲妻の道をなぞって一直線に降り、雷が敵から敵へ燃え移る', P('fire', 'thunder'), 22, [
        { k: 'rain', n: 16, area: 'zig', len: 600, pil: true, boom: 80, dur: 1.2, warn: 0.3, dmg: 2.6 },
        { k: 'chain', t: 0.4, hops: 8, c: 1, style: 'whip', w: 8, g: 'flame', range: 400, dmg: 2.2 },
        { k: 'comet', t: 1.0, n: 1, at: 'foe', g: 'bolt', size: 50, boom: 200, fall: 0.5, c: 1, sh: 6, dmg: 2 }
    ]);
    D('d_fire_poison', '毒焔の饗宴・爛れる大地', '毒の髑髏が地に仕掛けられ、炎の足跡が毒に引火して爆ぜる', P('fire', 'poison'), 23, [
        { k: 'mines', n: 10, area: 300, g: 'skull', boom: 100, arm: 0.5, dur: 3.2, c: 1, c2: 0, dmg: 2.4 },
        { k: 'trail', t: 0.1, dur: 2.4, interval: 0.09, style: 'flame', fr: 64, dmg: 1.6 },
        { k: 'ring', t: 0.8, r: 360, style: 'spike', g: 'thorn', waves: 3, gap: 0.3, c: 1, dmg: 1.6 }
    ]);
    D('d_fire_dark', '黒炎の審判・冥府の業火', '黒き炎が扇状の壁となって迫り、印をつけた者を審判の炎で焼き尽くす', P('fire', 'dark'), 24, [
        { k: 'screen', dim: 0.55, dur: 2.4, tint: '#080008', c: 0 },
        { k: 'wall', form: 'fan', n: 8, spacing: 76, g: 'flame', c: 1, c2: 0, r: 68, h: 140, gap: 0.07, dmg: 2.4 },
        { k: 'mark', t: 0.5, n: 4, delay: 1.1, style: 'sq', g: 'skull', r: 130, chain: 150, c: 0, dmg: 2.8 }
    ]);
    D('d_fire_holy', '聖火降臨・浄化の太陽', '聖なる炎の小太陽が舞い降り、天から光の柱が敵を貫く。炎は傷も癒す', P('fire', 'holy'), 24, [
        { k: 'summon', n: 4, g: 'sun', dur: 4.5, rate: 2.4, gs: 18, c2: 1, dmg: 2.4 },
        { k: 'beam', t: 0.2, n: 4, from: 'sky', at: 'foe', dur: 0.9, w: 80, style: 'laser', c: 1, c2: 0, dmg: 2.6 },
        { k: 'ring', t: 0.8, r: 440, waves: 2, gap: 0.25, style: 'glow', fill: true, dmg: 1.4 },
        { k: 'heal', t: 1.0, frac: 0.12, g: 'sun' }
    ]);
    D('d_fire_power', '灼熱の破城・紅蓮の鉄拳', '炎をまとって敵陣へ突っ込み、紅蓮の鉄槌が地を砕く', P('fire', 'power'), 22, [
        { k: 'dash', dist: 400, w: 70, g: 'flame', trailFx: true, tg: 'flame', gr: 1, dmg: 1.6 },
        { k: 'comet', t: 0.4, n: 2, gap: 0.3, at: 'foe', g: 'flame', size: 56, boom: 200, fall: 0.5, c: 1, c2: 0, sh: 8, dmg: 3 },
        { k: 'ring', t: 0.9, r: 380, fill: true, style: 'glow', waves: 3, gap: 0.22, kb: 260, dmg: 1.8 }
    ]);
    D('d_fire_guard', '炎の城壁・焦熱結界', '炎の四角い檻と燃える双壁。触れる者は焼かれ、炎のオーラが身を守る', P('fire', 'guard'), 26, [
        { k: 'cage', sides: 4, r: 240, g: 'flame', dur: 3.4, spin: 1, follow: true, tick: 0.25, imp: 2.4, dmg: 2.4 },
        { k: 'wall', t: 0.2, form: 'twin', n: 6, spacing: 70, sep: 120, g: 'flame', r: 62, h: 130, gap: 0.08, dmg: 2 },
        { k: 'buff', t: 0.1, kind: 'guard', sec: 3, style: 'ring', g: 'flame', gn: 7, r: 120, tick: 0.3, dmg: 1.6 }
    ]);
    D('d_fire_magic', '魔炎の大魔法陣・爆裂詠唱', '赤き魔法陣が咲き、炎の星が回転しながら飛んで、五芒の結界が爆ぜる', P('fire', 'magic'), 23, [
        { k: 'field', style: 'rune', r: 330, dur: 3.2, tick: 0.3, sides: 5, dmg: 1.8 },
        { k: 'shot', t: 0.2, n: 15, lay: 'star', arms: 5, mv: 'spin', w: 2.2, g: 'star', size: 17, spd: 400, life: 1.7, trail: 'flame', boom: 56, gap: 0.04, dmg: 2.8 },
        { k: 'cage', t: 0.9, sides: 5, star: true, r: 280, dur: 1.8, g: 'flame', imp: 2.6, at: 'foe', follow: false, dmg: 1.6 }
    ]);
    D('d_fire_speed', '火走り・火輪疾走', '炎の尾を引いて三度走り抜け、火輪の刃が螺旋を描く', P('fire', 'speed'), 18, [
        { k: 'dash', dist: 300, a: 0.4, trailFx: true, tg: 'flame', g: 'ghost', w: 56, dmg: 1 },
        { k: 'dash', t: 0.35, dist: 300, a: -2.6, trailFx: true, tg: 'flame', g: 'flame', w: 56, dmg: 1 },
        { k: 'dash', t: 0.7, dist: 300, a: 1.2, trailFx: true, tg: 'flame', g: 'flame', w: 56, dmg: 1 },
        { k: 'slash', t: 0.4, n: 5, style: 'spiral', r: 210, arc: 6.4, gap: 0.12, rot: 1.2, c: 0, dmg: 2.2 }
    ]);
    D('d_fire_heal', '不死鳥の祝祭・再生の炎', '炎の翼を広げて飛び立ち、羽根の炎が敵を追う。灰の中から力が蘇る', P('fire', 'heal'), 25, [
        { k: 'buff', kind: 'regen', sec: 4, heal: 0.3, style: 'ring', g: 'feather', gn: 6, rr: 40, c: 0 },
        { k: 'shot', t: 0.2, n: 12, lay: 'fan', arc: 2.4, mv: 'hom', hom: 4, g: 'feather', size: 20, spd: 520, life: 1.6, trail: 'flame', c: 0, boom: 50, gap: 0.04, dmg: 3 },
        { k: 'ring', t: 0.6, r: 360, style: 'petal', g: 'flame', gn: 14, waves: 2, gap: 0.25, c: 0, c2: 1, dmg: 1.4 }
    ]);
    D('d_fire_luck', '紅玉の大博打・燃える黄金', '燃える賽と金貨が降り、運のいい敵だけが焼かれずに済む', P('fire', 'luck'), 23, [
        { k: 'rain', n: 18, area: 'rand', r: 340, g: 'dice', size: 26, boom: 78, dur: 1.6, c: 0, c2: 1, dmg: 2.8 },
        { k: 'orbit', t: 0.2, n: 5, r: 120, g: 'clover', size: 15, dur: 2.2, spin: 3.6, launch: 'foe', lboom: 66, c: 1, dmg: 2.2 },
        { k: 'mark', t: 0.6, n: 3, delay: 1, style: 'tri', g: 'coin', r: 130, dmg: 1.8 }
    ]);

    // ================= 氷が主役 =================
    D('d_ice_fire', '氷炎の臨界・極限の温度差', '凍てつく衝撃波が炎の弾を呼び寄せ、温度差で敵が砕け散る', P('ice', 'fire'), 22, [
        { k: 'pulse', kind: 'push', r: 420, force: 300, sides: 6 },
        { k: 'shot', t: 0.15, n: 14, lay: 'ring', mv: 'boom', g: 'flame', size: 17, c: 1, spd: 500, life: 1.5, pierce: true, trail: 'flame', dmg: 3 },
        { k: 'ring', t: 0.9, r: 400, style: 'x', sides: 3, rot: 2.4, waves: 2, gap: 0.2, c: 0, c2: 1, dmg: 1.6 }
    ]);
    D('d_ice_thunder', '氷雷の大嵐・凍てつく稲妻', '氷の稲妻が弧を描いて跳ね、霰のような氷柱が降り注ぐ', P('ice', 'thunder'), 22, [
        { k: 'chain', hops: 9, style: 'arc', range: 400, delay: 0.09, w: 9, g: 'flake', dmg: 2.4 },
        { k: 'rain', t: 0.3, n: 16, area: 'cone', len: 560, g: 'shard', size: 24, boom: 64, dur: 1.2, c: 0, c2: 1, dmg: 2.6 },
        { k: 'beam', t: 1.0, n: 3, spread: 1.4, style: 'bolt', len: 600, w: 40, dur: 0.6, c: 1, dmg: 1.6 }
    ]);
    D('d_ice_poison', '冷毒の霧・凍結する疫病', '凍った毒の霧が這い、氷の渦が毒の雫を巻き込んで敵を蝕む', P('ice', 'poison'), 24, [
        { k: 'vortex', r: 320, arms: 3, g: 'drop', dur: 3, pull: 200, c: 1, c2: 0, end: 1.4, at: 'foe', dmg: 2.2 },
        { k: 'trail', t: 0.2, dur: 2.2, interval: 0.1, style: 'frost', fr: 62, dmg: 1.4 },
        { k: 'stop', t: 0.3, sec: 1.6, style: 'web', r: 400 }
    ]);
    D('d_ice_dark', '凍える深淵・氷獄の暗黒', '暗闇の中、氷の分身が囲んで斬り、見つめる瞳が敵を凍らせる', P('ice', 'dark'), 24, [
        { k: 'screen', dim: 0.55, dur: 2.4, tint: '#02040f' },
        { k: 'clone', n: 6, around: 'foe', r: 120, slashes: 2, gap: 0.08, style: 'arc', g: 'ghost', dmg: 2.8 },
        { k: 'stop', t: 0.4, sec: 2, style: 'gaze', r: 440 }
    ]);
    D('d_ice_holy', '聖氷の聖域・白銀の祈り', '白銀の光柱が降り、三角の聖域が敵を囲み、祈りが傷を癒す', P('ice', 'holy'), 24, [
        { k: 'beam', n: 3, style: 'prism', spread: 1.1, len: 640, w: 46, dur: 0.9, dmg: 2.2 },
        { k: 'cage', t: 0.2, sides: 3, r: 270, dur: 2.2, g: 'flake', at: 'foe', follow: false, spin: 2, imp: 2.4, dmg: 2.2 },
        { k: 'heal', t: 0.8, frac: 0.16, g: 'flake' }
    ]);
    D('d_ice_power', '氷河崩落・砕氷の鉄槌', '氷河が崩れ落ちる巨大な氷塊と、砕氷の一撃が地を揺らす', P('ice', 'power'), 24, [
        { k: 'comet', n: 3, gap: 0.3, at: 'foe', spread: 140, g: 'crystal', size: 52, boom: 170, fall: 0.55, sh: 8, dmg: 3 },
        { k: 'slash', t: 0.2, n: 1, style: 'ring', r: 280, kb: 280, dmg: 1.8, sh: 6 },
        { k: 'wall', t: 0.9, form: 'cross', n: 4, spacing: 90, g: 'diamond', r: 72, h: 140, gap: 0.1, dmg: 2 }
    ]);
            D('d_ice_guard', '氷壁の要塞・永久凍土の盾', '二重の氷壁が立ち上がり、頭上から氷柱が環状に降り、凍気の輪が身を守る', P('ice', 'guard'), 26, [
        { k: 'wall', form: 'twin', n: 7, spacing: 66, sep: 100, g: 'shard', r: 60, h: 140, gap: 0.07, dmg: 2.2 },
        { k: 'rain', t: 0.2, n: 14, area: 'ring', r: 230, g: 'shard', size: 24, boom: 66, dur: 1.2, c: 0, c2: 1, dmg: 2.4 },
        { k: 'buff', t: 0.1, kind: 'guard', sec: 3.2, style: 'ring', g: 'flake', gn: 8, rr: 44, r: 110, tick: 0.3, dmg: 1.8 }
    ]);
    D('d_ice_magic', '氷結魔法陣・絶対零度の詠唱', '氷の魔法陣が静かに回り、ルーンの結晶が螺旋に降る', P('ice', 'magic'), 24, [
        { k: 'field', style: 'rune', r: 330, dur: 3.4, tick: 0.3, slow: 1, sides: 6, dmg: 1.8 },
        { k: 'orbit', t: 0.1, n: 6, r: 140, g: 'rune', size: 15, dur: 2.4, spin: 3, launch: 'foe', dmg: 2.4 },
        { k: 'shot', t: 0.6, n: 18, lay: 'spiral', turn: 0.42, gap: 0.05, g: 'diamond', size: 14, mv: 'drift', spd: 440, life: 1.6, trail: 'dots', dmg: 2.4 }
    ]);
    D('d_ice_speed', '氷上疾走・霜刃の連舞', '氷の上を滑るように駆け、霜の刃が空を切って散らばる', P('ice', 'speed'), 19, [
        { k: 'dash', dist: 420, w: 54, g: 'flake', trailFx: true, tg: 'flake', gap: 20, dmg: 1.4 },
        { k: 'blink', t: 0.4, to: 'foe', behind: true, boom: 100, g: 'flake', dmg: 1.2 },
        { k: 'shot', t: 0.6, n: 14, lay: 'fan', arc: 2.8, g: 'blade', size: 16, spd: 640, life: 0.9, pierce: true, trail: 'line', gap: 0.025, dmg: 2.8 }
    ]);
    D('d_ice_heal', '雪解けの癒し・春を呼ぶ氷', '氷が溶けて花となり、雪の領域が癒しの泉に変わる', P('ice', 'heal'), 25, [
        { k: 'field', style: 'frost', r: 310, dur: 3.2, tick: 0.35, slow: 1, follow: true, dmg: 1.6 },
        { k: 'buff', t: 0.2, kind: 'regen', sec: 4, heal: 0.3, style: 'orbit', g: 'flake', gn: 6, rr: 40 },
        { k: 'ring', t: 0.4, r: 380, waves: 3, gap: 0.3, style: 'petal', g: 'flake', gn: 12, dmg: 1.6 },
        { k: 'rain', t: 0.7, n: 10, area: 'grid', r: 260, g: 'flake', up: true, size: 15, boom: 62, dur: 1.2, dmg: 1.6 }
    ]);
    D('d_ice_luck', '氷晶の幸運・ダイヤモンドダスト', '氷の粒がきらめきながら舞い、運のいい敵ほど深く凍る', P('ice', 'luck'), 23, [
        { k: 'rain', n: 28, area: 'rand', r: 350, g: 'diamond', size: 16, boom: 56, dur: 1.8, warn: 0.2, c: 0, c2: 1, dmg: 2.8 },
        { k: 'shot', t: 0.3, n: 16, lay: 'rand', arc: 6.28, mv: 'hom', hom: 3, g: 'clover', size: 14, c: 1, spd: 380, life: 1.7, trail: 'spark', dmg: 2.2 },
        { k: 'stop', t: 0.4, sec: 1.6, style: 'frost', r: 420 }
    ]);

    // ================= 雷が主役 =================
    D('d_thunder_fire', '雷炎轟天・プラズマの業火', '稲妻が炎の波を連れて地を這い、炎の渦の中心に雷が落ち続ける', P('thunder', 'fire'), 22, [
        { k: 'wall', form: 'line', n: 11, spacing: 66, g: 'bolt', r: 62, h: 140, gap: 0.05, c: 0, c2: 1, dmg: 2 },
        { k: 'vortex', t: 0.2, r: 300, arms: 4, g: 'flame', dur: 2.4, pull: 200, at: 'foe', c: 1, end: 1.8, dmg: 2 },
        { k: 'rain', t: 0.7, n: 10, area: 'conv', len: 540, pil: true, boom: 78, dur: 1.1, c: 0, dmg: 2.4 }
    ]);
    D('d_thunder_ice', '雷氷の大嵐・凍てつく稲妻', '稲妻の槍が真横に走り、氷の渦が雷を溜めて砕ける', P('thunder', 'ice'), 23, [
        { k: 'shot', n: 5, lay: 'line', span: 360, mv: 'accel', acc: 1.6, g: 'spear', size: 26, spd: 360, trail: 'line', pierce: true, life: 1.1, gap: 0.08, dmg: 2.8 },
        { k: 'field', t: 0.3, style: 'volt', r: 300, dur: 3, slow: 1, at: 'foe', tick: 0.25, c: 1, dmg: 1.8 },
        { k: 'ring', t: 1.0, r: 380, style: 'x', sides: 3, rot: 3.2, waves: 3, gap: 0.14, c: 1, c2: 0, dmg: 1.6 }
    ]);
    D('d_thunder_poison', '毒雷の蛇・紫電の疫', '紫電をまとった蛇が戦場を這い、感電した敵の毒が全身へ回る', P('thunder', 'poison'), 22, [
        { k: 'chain', hops: 7, style: 'whip', jag: 14, c: 1, g: 'drop', range: 380, dmg: 2 },
        { k: 'beam', t: 0.4, n: 6, spread: 6.28, sweep: 1.4, style: 'bolt', len: 440, w: 38, dur: 1.4, c: 0, c2: 1, dmg: 2.8 },
        { k: 'mark', t: 0.6, n: 3, delay: 1, style: 'ring', g: 'skull', r: 125, dmg: 1.8 }
    ]);
    D('d_thunder_dark', '黒雷の裁き・闇を裂く稲光', '闇が降り、黒き雷だけが光る。落雷は印の頭上を正確に裁く', P('thunder', 'dark'), 24, [
        { k: 'screen', dim: 0.68, dur: 2.4, tint: '#02000a' },
        { k: 'mark', t: 0.1, n: 5, delay: 0.9, style: 'tri', g: 'eye', r: 120, chain: 140, c: 1, dmg: 2.6 },
        { k: 'rain', t: 0.5, n: 12, area: 'foes', pil: true, boom: 80, dur: 1.2, c: 1, c2: 0, dmg: 2.8 }
    ]);
    D('d_thunder_holy', '天雷の審判・神鳴り', '天から二本の巨大な雷光が降り、光の翼の使い魔が裁きを加える', P('thunder', 'holy'), 25, [
        { k: 'beam', n: 2, from: 'sky', at: 'foe', dur: 1.1, w: 130, style: 'bolt', c: 0, c2: 1, dmg: 3.4 },
        { k: 'summon', t: 0.2, n: 3, g: 'wing', dur: 4, rate: 2.6, gs: 20, upright: true, dmg: 2.2 },
        { k: 'ring', t: 1.0, r: 440, style: 'glow', fill: true, waves: 2, gap: 0.2, dmg: 1.4 }
    ]);
    D('d_thunder_power', '雷神の鉄槌・轟雷一閃', '雷を纏った鉄槌が叩き込まれ、轟音が全方位に衝撃波を広げる', P('thunder', 'power'), 22, [
        { k: 'comet', n: 2, gap: 0.2, at: 'foe', g: 'trident', size: 58, boom: 210, fall: 0.4, from: -1.57, c: 0, c2: 1, sh: 9, dmg: 3.4 },
        { k: 'ring', t: 0.3, r: 400, waves: 3, gap: 0.14, style: 'star', sides: 5, rot: 1.8, g: 'bolt', gn: 12, dmg: 2.2 },
        { k: 'slash', t: 0.7, n: 2, style: 'x', r: 300, gap: 0.18, c: 1, dmg: 2 }
    ]);
            D('d_thunder_guard', '雷鳴の鎧・帯電する地雷原', '雷光の鎧をまとい、足もとに帯電した地雷を敷き詰め、触れた敵を稲妻が絡め取る', P('thunder', 'guard'), 25, [
        { k: 'buff', kind: 'guard', sec: 3.2, style: 'ring', g: 'bolt', gn: 6, rr: 40, r: 120, tick: 0.25, c: 1, dmg: 2.2 },
        { k: 'mines', t: 0.2, n: 9, area: 210, g: 'bolt', boom: 96, arm: 0.3, dur: 3, trig: 90, c: 1, dmg: 2.6 },
        { k: 'chain', t: 0.7, hops: 7, style: 'whip', range: 360, c: 0, dmg: 1.8 }
    ]);
    D('d_thunder_magic', '電磁の大魔法・雷霆の詠唱', '雷の魔法陣が回り、八角の結界が敵を封じ、電磁の星が降り注ぐ', P('thunder', 'magic'), 23, [
        { k: 'cage', sides: 8, r: 320, dur: 2.8, spin: 1.8, at: 'foe', follow: false, g: 'star', tick: 0.25, imp: 2.4, dmg: 2.2 },
        { k: 'rain', t: 0.3, n: 14, area: 'spiral', r: 300, at: 'foe', g: 'star8', size: 22, boom: 64, dur: 1.4, c: 1, dmg: 2.4 },
        { k: 'beam', t: 1.0, n: 4, spread: 6.28, style: 'laser', len: 480, w: 28, dur: 0.8, sweep: 1.2, c: 1, dmg: 1.4 }
    ]);
    D('d_thunder_speed', '雷速の舞・超電導の連撃', '雷の速さで何度も敵の背後へ。稲妻の軌跡が連撃となって突き刺さる', P('thunder', 'speed'), 18, [
        { k: 'blink', to: 'foe', behind: true, boom: 90, g: 'bolt', dmg: 1.2 },
        { k: 'blink', t: 0.35, to: 'back', d: 300, boom: 90, g: 'bolt', dmg: 1.2 },
        { k: 'clone', t: 0.5, n: 6, around: 'foe', r: 110, slashes: 2, gap: 0.05, style: 'thrust', g: 'bolt', c: 1, dmg: 3 },
        { k: 'chain', t: 0.2, hops: 5, w: 7, dmg: 1.4 }
    ]);
    D('d_thunder_heal', '雷の恵み・蘇る稲妻', '蘇生の稲妻が身体を駆け巡り、周囲に雷の花が咲く', P('thunder', 'heal'), 25, [
        { k: 'buff', kind: 'regen', sec: 4, heal: 0.28, style: 'ring', g: 'bolt', gn: 6, rr: 38, r: 110, tick: 0.3, dmg: 2 },
        { k: 'field', t: 0.1, style: 'petal', r: 290, dur: 3, tick: 0.35, c: 0, c2: 1, follow: true, dmg: 1.6 },
        { k: 'chain', t: 0.5, hops: 8, style: 'arc', c: 1, g: 'heart', range: 360, dmg: 2 }
    ]);
    D('d_thunder_luck', '落雷の大当たり・雷光の賽', '雷が賽の目のように落ちる。たまに、とんでもない大当たりが出る', P('thunder', 'luck'), 22, [
        { k: 'rain', n: 20, area: 'rand', r: 350, pil: true, boom: 80, dur: 1.6, c: 0, c2: 1, dmg: 3 },
        { k: 'orbit', t: 0.1, n: 6, r: 100, g: 'star8', size: 15, dur: 1.8, spin: 5, launch: 'foe', lboom: 70, c: 1, dmg: 2 },
        { k: 'shot', t: 0.9, n: 8, lay: 'ring', mv: 'bounce', g: 'coin', size: 14, spd: 600, life: 1.6, boom: 48, c: 1, dmg: 1.8 }
    ]);

    // ================= 毒が主役 =================
    D('d_poison_fire', '毒焔の吐息・爛れる業火', '毒の霧が炎に引火して爆ぜる。毒の雫が燃えながら降る', P('poison', 'fire'), 22, [
        { k: 'rain', n: 18, area: 'circle', r: 320, at: 'foe', g: 'drop', size: 20, boom: 74, dur: 1.5, c: 1, c2: 0, dmg: 2.8 },
        { k: 'field', t: 0.4, style: 'bubble', r: 300, dur: 3, tick: 0.3, gn: 22, dmg: 1.6 },
        { k: 'ring', t: 1.0, r: 360, waves: 2, gap: 0.2, style: 'dash', sides: 0, c: 1, c2: 0, dmg: 1.6 }
    ]);
    D('d_poison_ice', '毒氷の棘・凍てつく猛毒', '毒を宿した氷柱が地から突き出し、氷の毒針が降り注ぐ', P('poison', 'ice'), 22, [
        { k: 'wall', form: 'fan', n: 8, spacing: 74, g: 'crystal', r: 62, h: 140, gap: 0.06, c: 1, c2: 0, dmg: 2.4 },
        { k: 'shot', t: 0.4, n: 14, lay: 'ring', g: 'thorn', size: 16, mv: 'accel', acc: 1.4, spd: 220, life: 1.4, trail: 'dots', boom: 48, dmg: 2.4 },
        { k: 'stop', t: 0.2, sec: 1.8, style: 'frost', r: 380 }
    ]);
    D('d_poison_thunder', '毒雷の疫・紫電の蛇', '毒の雷が細い光となって敵を縫い、痺れた敵に毒が回る', P('poison', 'thunder'), 21, [
        { k: 'chain', hops: 10, style: 'zig', range: 420, delay: 0.08, w: 7, c: 1, g: 'drop', dmg: 2.6 },
        { k: 'beam', t: 0.3, n: 3, spread: 2, style: 'bolt', len: 520, w: 34, dur: 0.8, c: 1, dmg: 2 },
        { k: 'mark', t: 0.6, n: 3, delay: 0.9, style: 'sq', g: 'bolt', r: 120, dmg: 1.8 }
    ]);
    D('d_poison_dark', '死毒の呪界・黒き疫病', '漆黒の毒霧が地を覆い、怨念の使い魔が毒を撒き散らす', P('poison', 'dark'), 24, [
        { k: 'screen', dim: 0.5, dur: 2.6, tint: '#030008' },
        { k: 'field', style: 'leaf', r: 350, dur: 3.6, tick: 0.3, c: 1, c2: 0, dmg: 2 },
        { k: 'summon', t: 0.2, n: 3, g: 'bat', dur: 4.2, rate: 2.2, gs: 20, sg: 'drop', dmg: 2.4 },
        { k: 'mark', t: 0.8, n: 3, delay: 1.1, style: 'tri', g: 'skull', r: 125, dmg: 1.6 }
    ]);
    D('d_poison_holy', '浄毒の聖杯・毒をも薬に', '毒が光に洗われて薬となる。清き毒の輪が敵を蝕み、味方を癒す', P('poison', 'holy'), 25, [
        { k: 'ring', r: 400, waves: 4, gap: 0.3, style: 'petal', g: 'drop', gn: 12, c: 0, c2: 1, dmg: 2 },
        { k: 'shot', t: 0.2, n: 12, lay: 'ring', mv: 'hom', hom: 4, g: 'drop', size: 17, c: 1, spd: 420, life: 1.6, trail: 'dots', dmg: 2.8 },
        { k: 'buff', t: 0.1, kind: 'regen', sec: 4, heal: 0.25, style: 'halo' },
        { k: 'heal', t: 0.9, frac: 0.12 }
    ]);
    D('d_poison_power', '猛毒の牙・蝕む剛腕', '毒の牙をむいて突進し、蝕む剛腕が×の爪痕を刻む', P('poison', 'power'), 21, [
        { k: 'dash', dist: 360, w: 60, g: 'dagger', trailFx: true, tg: 'drop', gr: 1, dmg: 1.6 },
        { k: 'slash', t: 0.3, n: 3, style: 'x', r: 270, gap: 0.2, rot: 0.8, c: 1, dmg: 3 },
        { k: 'comet', t: 0.7, n: 1, at: 'foe', g: 'drop', size: 56, boom: 190, fall: 0.5, sh: 7, dmg: 2 }
    ]);
    D('d_poison_guard', '毒の茨・棘の毒壁', '毒の茨が円を描いて地を覆い、棘の盾が近づく者を刺す', P('poison', 'guard'), 26, [
        { k: 'wall', form: 'circle', n: 4, spacing: 80, g: 'fang', r: 62, h: 120, gap: 0.18, dmg: 2.4 },
        { k: 'buff', t: 0.1, kind: 'guard', sec: 3, style: 'ring', g: 'thorn', gn: 8, r: 120, tick: 0.3, dmg: 2 },
        { k: 'orbit', t: 0.3, n: 6, r: 100, g: 'thorn', size: 14, dur: 3, spin: 3.4, c: 1, dmg: 2 }
    ]);
    D('d_poison_magic', '錬毒の秘術・禁断の調合', '毒の魔法陣で秘薬を調合し、爆発する毒の星が降り注ぐ', P('poison', 'magic'), 24, [
        { k: 'cage', sides: 5, star: true, r: 290, dur: 2.6, at: 'foe', follow: false, g: 'drop', spin: 1.4, tick: 0.3, imp: 2.4, dmg: 2.2 },
        { k: 'rain', t: 0.3, n: 14, area: 'grid', r: 260, at: 'foe', g: 'star', size: 20, boom: 66, dur: 1.4, c: 1, dmg: 2.4 },
        { k: 'field', t: 0.6, style: 'bubble', r: 280, dur: 2.6, at: 'foe', c: 1, c2: 0, dmg: 1.4 }
    ]);
    D('d_poison_speed', '毒蛇の疾走・蜂の群れ', '蜂の群れのような針が高速で飛び、毒蛇のように敵の間を駆ける', P('poison', 'speed'), 19, [
        { k: 'shot', n: 24, lay: 'rand', arc: 2.4, mv: 'hom', hom: 8, hd: 0.15, g: 'kunai', size: 12, spd: 760, life: 1.4, trail: 'dots', gap: 0.025, dmg: 3 },
        { k: 'dash', t: 0.3, dist: 360, w: 52, g: 'fang', gap: 20, trailFx: true, tg: 'drop', dmg: 1.4 },
        { k: 'slash', t: 0.6, n: 3, style: 'spiral', r: 200, arc: 6.4, gap: 0.1, rot: 1, dmg: 1.8 }
    ]);
    D('d_poison_heal', '毒と薬の円環・生と死の毒', '毒と薬が円を描き、毒で傷つけた分だけ癒しが返ってくる', P('poison', 'heal'), 25, [
        { k: 'buff', kind: 'life', sec: 5, lk: 0.005, style: 'orbit', g: 'drop', gn: 6, rr: 40, c: 1 },
        { k: 'vortex', t: 0.1, r: 300, arms: 2, g: 'leaf', dur: 3, pull: 150, twist: 5, c: 0, c2: 1, dmg: 2.6 },
        { k: 'field', t: 0.3, style: 'leaf', r: 280, dur: 3, tick: 0.35, follow: true, dmg: 1.6 }
    ]);
    D('d_poison_luck', '毒蛙の賭け・猛毒のルーレット', '毒の賽が転がり、毒の目が出ると爆発。クローバーの目なら大当たり', P('poison', 'luck'), 22, [
        { k: 'mines', t: 0.2, n: 8, area: 300, g: 'clover', boom: 100, arm: 0.5, dur: 3, c: 1, dmg: 2.2 },
        { k: 'shot', n: 12, lay: 'rand', arc: 6.28, mv: 'bounce', g: 'dice', size: 17, spd: 480, life: 2, boom: 70, trail: 'dots', c: 0, gap: 0.05, dmg: 2.8 },
        { k: 'rain', t: 0.8, n: 6, area: 'foes', g: 'drop', size: 30, boom: 120, dur: 0.8, c: 0, sh: 5, dmg: 2.4 }
    ]);
})(typeof window !== 'undefined' ? window : globalThis);
