// ============================================
// School Battle
// wskill-data-5.js（二色：主役が 魔・速・癒・運 のとき 44種）
// ============================================
(function (G) {
    'use strict';
    const WS = G.WSkill; if (!WS || !WS.def) return;
    const D = WS.def, P = WS.pal;

    // ================= 魔が主役 =================
    D('d_magic_fire', '紅蓮の魔導・イグニスの連弾', '炎のルーンの星が周りを回り、敵へ向かって連続で爆ぜ、炎柱が格子状に立つ', P('magic', 'fire'), 23, [
        { k: 'orbit', n: 8, r: 130, g: 'gear', size: 15, dur: 2.2, spin: 3.4, launch: 'foe', lboom: 74, c: 1, dmg: 3 },
        { k: 'rain', t: 0.4, n: 16, area: 'grid', r: 270, at: 'foe', g: 'flame', size: 22, boom: 64, dur: 1.4, c: 1, dmg: 2.4 },
        { k: 'ring', t: 1.2, r: 380, style: 'rune', g: 'flame', gn: 10, sides: 6, waves: 2, gap: 0.2, c: 1, dmg: 1.4 }
    ]);
    D('d_magic_ice', '氷晶の魔導・アイスバレット', '十字に氷の弾を撃ち出し、蛇行する氷晶が結界の中で砕ける', P('magic', 'ice'), 22, [
        { k: 'shot', n: 20, lay: 'cross', mv: 'sine', amp: 180, g: 'crystal', size: 15, c: 1, spd: 520, life: 1.4, trail: 'dots', gap: 0.04, dmg: 3 },
        { k: 'cage', t: 0.4, sides: 7, r: 280, dur: 2.2, at: 'foe', follow: false, g: 'flake', imp: 2.6, spin: 1.2, c: 1, dmg: 2 },
        { k: 'stop', t: 0.5, sec: 1.4, style: 'frost', r: 400, c: 1 }
    ]);
    D('d_magic_thunder', '雷の魔導・サンダーアーク', '電光の使い魔が稲妻を放ち、魔法陣から迸る雷が弧を描く', P('magic', 'thunder'), 22, [
        { k: 'summon', n: 4, g: 'star', dur: 4.2, rate: 3, gs: 16, c2: 1, dmg: 2.6 },
        { k: 'chain', t: 0.2, hops: 9, style: 'arc', g: 'rune', w: 8, c: 1, range: 400, delay: 0.08, dmg: 2.4 },
        { k: 'beam', t: 0.8, n: 6, spread: 6.28, sweep: -1.8, style: 'prism', len: 470, w: 34, dur: 0.9, dmg: 2.2 }
    ]);
    D('d_magic_poison', '毒の魔導・ヴェノムワルツ', '毒の雫が三拍子で螺旋を描き、舞うように敵を巻き込む', P('magic', 'poison'), 23, [
        { k: 'shot', n: 24, lay: 'spiral', turn: 0.52, gap: 0.045, mv: 'drift', g: 'drop', size: 15, c: 1, spd: 400, life: 1.7, trail: 'dots', dmg: 3 },
        { k: 'vortex', t: 0.3, r: 290, arms: 3, g: 'drop', dur: 2.6, pull: 180, spin: 2.8, c: 1, at: 'foe', dmg: 2.2 },
        { k: 'mark', t: 0.8, n: 3, delay: 0.9, style: 'ring', g: 'drop', r: 125, c: 1, dmg: 1.8 }
    ]);
    D('d_magic_dark', '召喚の儀・闇の門', '黒い魔法陣が地に開き、闇の使いが次々に現れて敵を襲う', P('magic', 'dark'), 25, [
        { k: 'screen', dim: 0.55, dur: 2.6, tint: '#050010' },
        { k: 'cage', sides: 9, r: 300, dur: 3, at: 'foe', follow: false, g: 'skull', spin: 0.6, tick: 0.3, imp: 2.2, c: 1, dmg: 1.8 },
        { k: 'summon', t: 0.3, n: 5, g: 'bat', dur: 4, rate: 2.6, gs: 20, sg: 'orb', c: 1, dmg: 2.8 },
        { k: 'clone', t: 0.9, n: 4, around: 'foes', maxT: 3, r: 110, slashes: 1, gap: 0.08, style: 'spin', g: 'ghost', c: 1, dmg: 2 }
    ]);
    D('d_magic_holy', '祈祷の光陣・ホーリーアーク', '光のルーンの輪が広がり、虹色の光線が祈りのように降り注ぐ', P('magic', 'holy'), 24, [
        { k: 'ring', r: 440, waves: 3, gap: 0.22, style: 'rune', g: 'cross', gn: 12, sides: 5, rot: 1, c: 0, c2: 1, dmg: 1.8 },
        { k: 'beam', t: 0.3, n: 4, spread: 6.28, sweep: 1.4, style: 'prism', len: 520, w: 46, dur: 1.2, dmg: 3 },
        { k: 'heal', t: 1.0, frac: 0.14, g: 'cross' }
    ]);
    D('d_magic_power', '魔剛の撃・マナブレイク', '魔力を圧縮した拳大の弾を叩き込み、衝撃がマナを撒き散らす', P('magic', 'power'), 22, [
        { k: 'shot', n: 4, lay: 'fan', arc: 0.7, mv: 'accel', acc: 2.2, g: 'orb', size: 36, c: 1, spd: 200, life: 1.1, boom: 130, trail: 'line', gap: 0.12, dmg: 3.4 },
        { k: 'ring', t: 0.3, r: 380, fill: true, style: 'glow', waves: 2, gap: 0.25, kb: 240, dmg: 1.8 },
        { k: 'slash', t: 0.9, n: 2, style: 'x', r: 280, gap: 0.2, c: 1, dmg: 2 }
    ]);
    D('d_magic_guard', '鏡面の結界・ミラーフォース', '鏡の結界が身を包み、鏡の欠片が周りを巡って魔力を返す', P('magic', 'guard'), 27, [
        { k: 'cage', t: 0.4, sides: 6, r: 230, follow: true, dur: 2.8, g: 'rune', spin: -1, tick: 0.3, imp: 1.8, dmg: 1.6 },
        { k: 'buff', kind: 'guard', sec: 3.6, style: 'dome', r: 130, tick: 0.3, c: 1, dmg: 2 },
        { k: 'orbit', t: 0.1, n: 7, r: 100, g: 'diamond', size: 16, dur: 3.4, spin: 3, flat: 0.55, launch: 'foe', lboom: 64, c: 1, dmg: 2.8 }
    ]);
    D('d_magic_speed', '高速詠唱・魔弾の疾走', '詠唱を省略して魔弾を連射し、瞬間移動で撃ちながら位置を変える', P('magic', 'speed'), 20, [
        { k: 'shot', n: 16, lay: 'fan', arc: 1.6, g: 'orb', size: 13, spd: 820, life: 0.9, trail: 'line', gap: 0.025, dmg: 2.6 },
        { k: 'blink', t: 0.5, to: 'ahead', d: 320, boom: 80, c: 1, dmg: 1 },
        { k: 'shot', t: 0.7, n: 16, lay: 'fan', arc: 2.6, mv: 'hom', hom: 6, g: 'shuriken', size: 13, c: 1, spd: 760, life: 1.2, trail: 'line', gap: 0.025, dmg: 2.8 }
    ]);
    D('d_magic_heal', '生命魔術・癒しの魔法陣', '緑の魔法陣が足もとに咲き、生命の星が周回して傷を癒す', P('magic', 'heal'), 25, [
        { k: 'field', style: 'rune', r: 330, dur: 4, tick: 0.35, follow: true, sides: 9, c: 1, c2: 0, dmg: 1.8 },
        { k: 'orbit', t: 0.1, n: 5, r: 90, g: 'note', size: 14, dur: 3.2, spin: 2.8, launch: 'foe', c: 1, dmg: 2.2 },
        { k: 'buff', t: 0.2, kind: 'regen', sec: 4, heal: 0.3, style: 'halo', c: 1 },
        { k: 'shot', t: 0.5, n: 12, lay: 'star', arms: 6, mv: 'spin', w: 1.6, g: 'leaf', size: 15, c: 1, spd: 360, life: 1.5, gap: 0.04, dmg: 2.4 }
    ]);
    D('d_magic_luck', '魔法の大博打・奇跡の魔術', '運命のカードが空を舞い、大当たりを引くと魔法陣が一斉に開く', P('magic', 'luck'), 23, [
        { k: 'shot', n: 14, lay: 'rand', arc: 6.28, mv: 'spin', w: 2.2, g: 'card', size: 17, c: 1, spd: 360, life: 1.6, trail: 'spark', boom: 50, gap: 0.05, dmg: 2.4 },
        { k: 'rain', t: 0.5, n: 6, area: 'foes', g: 'star8', size: 34, boom: 130, dur: 0.9, c: 1, sh: 5, dmg: 3 },
        { k: 'cage', t: 0.8, sides: 5, star: true, r: 270, dur: 1.8, at: 'foe', follow: false, g: 'dice', imp: 2.2, dmg: 1.6 }
    ]);

    // ================= 速が主役 =================
    D('d_speed_fire', '疾風の火矢・フレイムラッシュ', '火矢が風を切って一直線に走り、炎の尾を引いて連なって突き抜ける', P('speed', 'fire'), 19, [
        { k: 'shot', n: 12, lay: 'line', span: 300, g: 'arrow', size: 20, c: 1, spd: 900, life: 0.8, trail: 'flame', pierce: true, gap: 0.04, dmg: 3 },
        { k: 'dash', t: 0.3, dist: 400, g: 'flame', gap: 18, trailFx: true, tg: 'flame', w: 56, dmg: 1.4 },
        { k: 'comet', t: 0.7, n: 2, gap: 0.2, at: 'foe', spread: 100, g: 'arrow', size: 34, boom: 130, fall: 0.35, c: 1, dmg: 2.2 }
    ]);
    D('d_speed_ice', '氷速の斬・ブリザードステップ', '氷の上を滑って敵を横切るたび、霜の軌跡が斬撃に変わる', P('speed', 'ice'), 19, [
        { k: 'dash', dist: 360, w: 56, g: 'shard', gap: 18, trailFx: true, tg: 'flake', dmg: 1.2 },
        { k: 'dash', t: 0.3, dist: 360, a: 2.3, w: 56, g: 'flake', gap: 18, trailFx: true, tg: 'flake', dmg: 1.2 },
        { k: 'slash', t: 0.5, n: 4, style: 'crescent', r: 240, gap: 0.1, rot: 1.57, c: 1, dmg: 2.8 },
        { k: 'stop', t: 0.4, sec: 1.2, style: 'frost', r: 360, c: 1 }
    ]);
    D('d_speed_thunder', '迅雷の閃・ライトニングラッシュ', '稲妻の速さで一瞬のうちに敵を縫い、遅れて雷鳴が轟く', P('speed', 'thunder'), 18, [
        { k: 'chain', hops: 12, style: 'zig', range: 460, delay: 0.05, w: 8, c: 1, dmg: 3 },
        { k: 'blink', t: 0.2, to: 'foe', boom: 90, c: 1, dmg: 1.2 },
        { k: 'rain', t: 0.7, n: 10, area: 'foes', pil: true, boom: 70, dur: 0.8, c: 1, dmg: 2.6 }
    ]);
    D('d_speed_poison', '疾毒の針・毒蜂の群舞', '毒蜂が群れを成して四方から刺し、羽音とともに戦場を舞う', P('speed', 'poison'), 19, [
        { k: 'shot', n: 28, lay: 'rand', arc: 6.28, mv: 'hom', hom: 7, hd: 0.2, g: 'dagger', size: 12, c: 1, spd: 700, life: 1.5, trail: 'dots', gap: 0.02, dmg: 3.2 },
        { k: 'summon', t: 0.2, n: 5, g: 'wing', dur: 3.6, rate: 3, gs: 14, c: 1, dmg: 1.6 },
        { k: 'trail', t: 0.3, dur: 1.6, interval: 0.08, style: 'bubble', fr: 50, c: 1, dmg: 1 }
    ]);
            D('d_speed_dark', '疾影の双牙・シャドウラッシュ', '影に紛れて×字に斬りつけ、背後を取って消える。コウモリの群れが追い討ちをかける', P('speed', 'dark'), 19, [
        { k: 'slash', n: 5, style: 'x', r: 230, gap: 0.08, rot: 0.9, c: 1, dmg: 2.8 },
        { k: 'blink', t: 0.5, to: 'foe', behind: true, boom: 80, c: 1, dmg: 1.2 },
        { k: 'shot', t: 0.7, n: 14, lay: 'ring', g: 'bat', size: 17, c: 1, spd: 560, life: 1, pierce: true, trail: 'dots', gap: 0.03, dmg: 2.6 }
    ]);
    D('d_speed_holy', '光速の閃・ホーリーラッシュ', '光の速さで貫き、貫いた軌跡が遅れて十字の光柱になる', P('speed', 'holy'), 19, [
        { k: 'dash', dist: 500, w: 60, g: 'cross', gap: 24, trailFx: true, tg: 'cross', c: 1, dmg: 1.6 },
        { k: 'rain', t: 0.3, n: 12, area: 'line', len: 520, pil: true, boom: 62, dur: 0.9, c: 1, dmg: 2.8 },
        { k: 'beam', t: 0.7, n: 1, style: 'laser', len: 700, w: 90, dur: 0.6, c: 1, dmg: 2 }
    ]);
    D('d_speed_power', '剛速の突進・ブレイクダッシュ', '全力で突っ込み、ぶつかった瞬間に衝撃波を起こす。止まらない猛進', P('speed', 'power'), 20, [
        { k: 'dash', dist: 520, w: 80, g: 'spear', trailFx: true, kb: 300, spd: 1900, dmg: 2.4 },
        { k: 'ring', t: 0.35, r: 380, waves: 2, gap: 0.12, style: 'spike', g: 'thorn', gn: 14, c: 1, kb: 280, dmg: 2 },
        { k: 'slash', t: 0.45, n: 3, style: 'crescent', r: 250, gap: 0.1, c: 1, dmg: 2.4 }
    ]);
    D('d_speed_guard', '疾風の盾・シールドラッシュ', '盾を前に構えて風の速さで突き進み、すれ違いざまに弾き飛ばす', P('speed', 'guard'), 21, [
        { k: 'buff', kind: 'haste', sec: 3, style: 'dome', c: 1 },
        { k: 'dash', dist: 420, w: 80, g: 'shield', trailFx: true, kb: 320, dmg: 2.4 },
        { k: 'pulse', t: 0.5, kind: 'push', r: 360, force: 340 },
        { k: 'shot', t: 0.6, n: 8, lay: 'ring', g: 'shield', size: 16, c: 1, spd: 560, life: 0.8, pierce: true, dmg: 2 }
    ]);
    D('d_speed_magic', '魔速の連弾・マギアラッシュ', '魔法陣を足場に高速で跳び回り、軌跡が魔法の星になる', P('speed', 'magic'), 20, [
        { k: 'blink', to: 'ahead', d: 260, boom: 70, g: 'star', c: 1, dmg: 1 },
        { k: 'blink', t: 0.3, to: 'foe', side: 1.2, boom: 70, g: 'star', c: 1, dmg: 1 },
        { k: 'shot', t: 0.5, n: 20, lay: 'ring', mv: 'spin', w: 4, g: 'hex', size: 13, c: 1, spd: 520, life: 1.2, trail: 'line', gap: 0.025, dmg: 3 },
        { k: 'ring', t: 0.6, r: 340, style: 'rune', g: 'star', gn: 10, sides: 5, waves: 2, gap: 0.2, c: 1, dmg: 1.2 }
    ]);
    D('d_speed_heal', '風の癒し・疾風の祝福', '癒しの風が通り抜け、羽根が舞い、足が軽くなる', P('speed', 'heal'), 23, [
        { k: 'dash', t: 0.1, dist: 380, g: 'feather', gap: 20, trailFx: true, tg: 'leaf', c: 1, dmg: 1.6 },
        { k: 'buff', kind: 'haste', sec: 4, style: 'wings', c: 1 },
        { k: 'ring', t: 0.2, r: 400, waves: 3, gap: 0.25, style: 'petal', g: 'feather', gn: 12, c: 1, dmg: 2 },
        { k: 'heal', t: 0.7, frac: 0.2, g: 'leaf' }
    ]);
    D('d_speed_luck', '幸運の疾走・流星の駆け', '流れ星のように走り、通った場所に星が降る。当たりは敵の背中に出る', P('speed', 'luck'), 19, [
        { k: 'dash', dist: 480, w: 60, g: 'star', gap: 22, trailFx: true, tg: 'star', c: 1, dmg: 1.4 },
        { k: 'comet', t: 0.2, n: 4, gap: 0.14, at: 'foe', spread: 160, g: 'star8', size: 28, boom: 110, fall: 0.4, c: 1, dmg: 2.8 },
        { k: 'shot', t: 0.5, n: 12, lay: 'rand', arc: 6.28, mv: 'bounce', g: 'clover', size: 14, c: 1, spd: 600, life: 1.6, boom: 46, dmg: 2 }
    ]);

    // ================= 癒が主役 =================
    D('d_heal_fire', '不死鳥の産声・灰からの復活', '灰の中から炎の鳥が蘇り、再生の炎が敵と味方を包む', P('heal', 'fire'), 27, [
        { k: 'screen', flash: 0.35, dur: 0.6, c: 1 },
        { k: 'buff', kind: 'regen', sec: 4.5, heal: 0.4, style: 'ring', g: 'flame', gn: 6, rr: 40, c: 1 },
        { k: 'field', t: 0.1, style: 'flame', r: 300, dur: 3.4, follow: true, tick: 0.3, c: 1, dmg: 2 },
        { k: 'orbit', t: 0.5, n: 6, r: 120, g: 'sun', size: 17, dur: 2.4, spin: 3, launch: 'foe', lboom: 76, c: 1, dmg: 2.6 }
    ]);
    D('d_heal_ice', '雪解けの泉・春を呼ぶ氷花', '氷の花が咲いては溶け、雫が命を呼び戻す', P('heal', 'ice'), 26, [
        { k: 'wall', form: 'spiral', n: 12, spacing: 36, g: 'flake', r: 56, h: 100, gap: 0.07, c: 1, dmg: 2 },
        { k: 'buff', t: 0.1, kind: 'regen', sec: 4, heal: 0.32, style: 'orbit', g: 'drop', gn: 6, rr: 40 },
        { k: 'rain', t: 0.5, n: 14, area: 'circle', r: 280, up: true, g: 'bubble', size: 15, boom: 64, dur: 1.4, c: 1, dmg: 2 }
    ]);
    D('d_heal_thunder', '雷の癒し・蘇生の稲妻', '電気ショックのような光が走り、倒れかけの体に力が戻る', P('heal', 'thunder'), 26, [
        { k: 'buff', kind: 'regen', sec: 4, heal: 0.32, style: 'orbit', g: 'heart', gn: 7, rr: 38, r: 120, tick: 0.25, c: 1, dmg: 2.4 },
        { k: 'chain', t: 0.2, hops: 8, style: 'whip', g: 'cross', c: 1, range: 380, dmg: 2.4 },
        { k: 'pulse', t: 0.6, kind: 'push', r: 360, force: 260, sides: 5 },
        { k: 'heal', t: 0.5, frac: 0.15, g: 'bolt' }
    ]);
    D('d_heal_poison', '毒と薬の円環・生と死の螺旋', '毒を癒しに変える循環。毒を受けた敵の数だけ体力が戻る', P('heal', 'poison'), 26, [
        { k: 'buff', kind: 'life', sec: 5, lk: 0.006, style: 'orbit', g: 'leaf', gn: 6, rr: 40 },
        { k: 'field', t: 0.1, style: 'bubble', r: 300, dur: 3.6, tick: 0.3, c: 1, c2: 0, dmg: 2.2 },
        { k: 'shot', t: 0.3, n: 16, lay: 'spiral', turn: 0.4, gap: 0.05, mv: 'hom', hom: 3, g: 'clover', size: 15, c: 1, spd: 380, life: 1.7, dmg: 2.4 }
    ]);
    D('d_heal_dark', '血の祝福・暗き再生', '影が傷を呑み込んで塞ぎ、闇の花が敵の足もとで咲く', P('heal', 'dark'), 26, [
        { k: 'screen', dim: 0.4, dur: 2.2, tint: '#060010' },
        { k: 'buff', kind: 'regen', sec: 4, heal: 0.35, style: 'orbit', g: 'skull', gn: 5, rr: 40, c: 1 },
        { k: 'wall', t: 0.1, form: 'circle', n: 3, spacing: 100, g: 'lotus', r: 62, h: 110, gap: 0.2, c: 1, dmg: 2.4 },
        { k: 'mark', t: 0.5, n: 3, delay: 1, style: 'sq', g: 'heart', r: 130, dmg: 2 }
    ]);
            D('d_heal_holy', '聖女の祈り・天の恵み', '祈りが天に届き、光の柱が一列に降り、祝福のハートが周回して傷を癒す', P('heal', 'holy'), 28, [
        { k: 'buff', kind: 'regen', sec: 5, heal: 0.45, style: 'orbit', g: 'cross', gn: 6, rr: 42, c: 1 },
        { k: 'rain', t: 0.2, n: 14, area: 'line', len: 580, pil: true, boom: 78, dur: 1.4, c: 1, dmg: 2.6 },
        { k: 'orbit', t: 0.3, n: 6, r: 110, g: 'ankh', size: 15, dur: 3, spin: 2.4, launch: 'foe', c: 1, dmg: 2.2 },
        { k: 'heal', t: 0.8, frac: 0.3, g: 'cross' }
    ]);
    D('d_heal_power', '再生の闘士・不屈の癒拳', '傷つくほど強く殴る。癒えながら叩く、止まらない拳', P('heal', 'power'), 25, [
        { k: 'buff', kind: 'regen', sec: 4, heal: 0.32, style: 'ring', g: 'heart', gn: 6, rr: 40, r: 120, tick: 0.3, c: 1, dmg: 2.4 },
        { k: 'slash', t: 0.1, n: 4, style: 'crescent', r: 250, gap: 0.14, rot: 1.57, c: 1, dmg: 3 },
        { k: 'ring', t: 0.7, r: 360, fill: true, style: 'glow', waves: 2, gap: 0.2, kb: 260, c: 1, dmg: 1.6 }
    ]);
    D('d_heal_guard', '癒しの結界・守護の泉', '泉を囲む結界が戦場に立ち、入った者は癒され、外の敵は弾かれる', P('heal', 'guard'), 27, [
        { k: 'cage', sides: 6, r: 250, follow: true, dur: 4, g: 'heart', spin: 0.7, tick: 0.35, imp: 1.8, c: 1, dmg: 1.8 },
        { k: 'field', t: 0.1, style: 'heart', r: 230, dur: 4, tick: 0.4, follow: true, dmg: 1.6 },
        { k: 'buff', t: 0.1, kind: 'regen', sec: 4.5, heal: 0.4, style: 'dome', c: 1 },
        { k: 'pulse', t: 0.2, kind: 'push', r: 380, force: 300 }
    ]);
    D('d_heal_magic', '癒しの大魔法・リジェネレーション', '星のルーンが降り、癒しの魔法陣が広がり、傷が星に変わって消える', P('heal', 'magic'), 27, [
        { k: 'rain', n: 14, area: 'circle', r: 290, g: 'star', size: 22, boom: 70, dur: 1.6, up: true, c: 1, dmg: 2.4 },
        { k: 'ring', t: 0.2, r: 400, waves: 3, gap: 0.3, style: 'rune', g: 'rune', gn: 10, sides: 6, c: 1, dmg: 1.6 },
        { k: 'buff', t: 0.1, kind: 'regen', sec: 4, heal: 0.35, style: 'orbit', g: 'star', gn: 6, rr: 42 },
        { k: 'heal', t: 0.9, frac: 0.2, g: 'star' }
    ]);
    D('d_heal_speed', '癒しの疾風・命を運ぶ風', '風が命を運んで駆け抜け、通った道に花が咲く', P('heal', 'speed'), 23, [
        { k: 'dash', dist: 460, w: 56, g: 'leaf', gap: 22, trailFx: true, tg: 'petal', c: 1, dmg: 1.4 },
        { k: 'trail', t: 0.1, dur: 1.8, interval: 0.1, style: 'petal', fr: 62, c: 1, dmg: 1.4 },
        { k: 'buff', t: 0.1, kind: 'haste', sec: 3.5, style: 'wings', c: 1 },
        { k: 'heal', t: 0.5, frac: 0.2, g: 'leaf' }
    ]);
    D('d_heal_luck', '福音の花園・幸福の再生', '黄金の花園が戦場に咲き、花びらに混じって金貨が降る。当たれば大きく癒される', P('heal', 'luck'), 26, [
        { k: 'field', style: 'clover', r: 300, dur: 3.6, tick: 0.35, follow: true, c: 1, dmg: 1.6 },
        { k: 'rain', t: 0.2, n: 18, area: 'rand', r: 330, g: 'coin', size: 18, boom: 66, dur: 1.6, c: 1, dmg: 2.6 },
        { k: 'buff', t: 0.1, kind: 'regen', sec: 4, heal: 0.3, style: 'ring', g: 'clover', gn: 6, rr: 40 },
        { k: 'heal', t: 1.0, frac: 0.15, g: 'clover' }
    ]);

    // ================= 運が主役 =================
    D('d_luck_fire', '赤き賽の業火・燃える大当たり', '燃える賽が転がり、出た目の数だけ炎が噴き出す', P('luck', 'fire'), 22, [
        { k: 'shot', n: 10, lay: 'rand', arc: 6.28, mv: 'bounce', g: 'dice', size: 18, c: 1, spd: 520, life: 2, boom: 78, trail: 'flame', gap: 0.05, dmg: 3 },
        { k: 'wall', t: 0.5, form: 'zig', n: 9, spacing: 70, g: 'flame', r: 62, h: 130, gap: 0.06, c: 1, dmg: 2 },
        { k: 'rain', t: 1.0, n: 6, area: 'foes', g: 'dice', size: 36, boom: 140, dur: 0.8, c: 1, sh: 5, dmg: 2.6 }
    ]);
    D('d_luck_ice', '氷の幸運・結晶の運命', '氷の結晶が降り、運の良い結晶ほど大きく砕ける', P('luck', 'ice'), 23, [
        { k: 'rain', n: 22, area: 'rand', r: 350, g: 'crystal', size: 22, boom: 68, dur: 1.8, c: 1, dmg: 3 },
        { k: 'orbit', t: 0.2, n: 6, r: 110, g: 'clover', size: 14, dur: 2, spin: 3.6, launch: 'foe', c: 1, dmg: 2 },
        { k: 'stop', t: 0.6, sec: 1.4, style: 'frost', r: 400, c: 1 }
    ]);
            D('d_luck_thunder', '雷運の賭け・稲妻ジャックポット', '雷の当たりくじ。落ちた雷が連鎖し、大当たりなら十重に落ちる', P('luck', 'thunder'), 22, [
        { k: 'mines', n: 6, area: 280, g: 'bolt', boom: 100, arm: 0.5, dur: 2.6, c: 1, dmg: 1.8 },
        { k: 'rain', t: 0.3, n: 20, area: 'rand', r: 340, pil: true, boom: 80, dur: 1.6, c: 1, c2: 0, dmg: 3 },
        { k: 'chain', t: 0.8, hops: 10, ramp: 0.15, style: 'arc', g: 'coin', c: 1, range: 400, delay: 0.08, dmg: 2.8 }
    ]);
    D('d_luck_poison', '毒運の賽・猛毒のルーレット', '毒の賽が転がって毒霧を撒き、大当たりの目は爆発する', P('luck', 'poison'), 22, [
        { k: 'mines', n: 9, area: 310, g: 'dice', boom: 104, arm: 0.5, dur: 3, c: 1, dmg: 2.6 },
        { k: 'field', t: 0.3, style: 'clover', r: 290, dur: 3, tick: 0.3, c: 1, c2: 0, at: 'foe', dmg: 1.8 },
        { k: 'shot', t: 0.6, n: 10, lay: 'rand', arc: 6.28, mv: 'lob', d: 340, h: 240, g: 'drop', size: 20, boom: 84, c: 1, dmg: 2.4 }
    ]);
    D('d_luck_dark', '悪魔の金貨・破滅の福音', '呪われた金貨が降り注ぎ、拾った者に破滅を、笑う者に大当たりを', P('luck', 'dark'), 23, [
        { k: 'screen', dim: 0.45, dur: 2.2, tint: '#060008' },
        { k: 'rain', n: 20, area: 'cross', r: 340, g: 'coin', size: 20, boom: 70, dur: 1.6, c: 1, c2: 0, dmg: 2.8 },
        { k: 'orbit', t: 0.5, n: 5, r: 110, g: 'bat', size: 16, dur: 2.2, spin: 3.4, launch: 'foe', lboom: 70, c: 1, dmg: 2.4 }
    ]);
    D('d_luck_holy', '女神の賽・祝福のジャックポット', '女神が賽を振ると、天から星と光柱が降る。出た目は必ず福音', P('luck', 'holy'), 23, [
        { k: 'rain', n: 12, area: 'circle', r: 300, pil: true, boom: 80, dur: 1.4, c: 1, dmg: 2.6 },
        { k: 'comet', t: 0.3, n: 4, gap: 0.2, at: 'foe', spread: 170, g: 'clover', size: 32, boom: 124, fall: 0.5, c: 1, dmg: 2.8 },
        { k: 'heal', t: 1.0, frac: 0.12, g: 'clover' }
    ]);
    D('d_luck_power', '豪運の拳・ラッキーパンチ', '拳が当たるかは運次第。当たった時の威力は桁違い', P('luck', 'power'), 22, [
        { k: 'dash', dist: 380, w: 70, g: 'dice', gr: 1, trailFx: true, tg: 'coin', dmg: 1.4 },
        { k: 'comet', t: 0.3, n: 2, gap: 0.3, at: 'foe', spread: 100, g: 'dice', size: 52, boom: 190, fall: 0.5, sh: 9, c: 1, dmg: 3.4 },
        { k: 'slash', t: 0.8, n: 3, style: 'x', r: 260, gap: 0.16, c: 1, dmg: 2 }
    ]);
    D('d_luck_guard', '福の盾・運命の障壁', '運命の盾が弾丸を跳ね返し、福の輪が敵を押し出す', P('luck', 'guard'), 25, [
        { k: 'buff', kind: 'guard', sec: 3.4, style: 'orbit', g: 'clover', gn: 5, rr: 40 },
        { k: 'ring', t: 0.2, r: 380, waves: 4, gap: 0.3, style: 'petal', g: 'clover', gn: 12, kb: 240, c: 1, dmg: 2.2 },
        { k: 'orbit', t: 0.3, n: 5, r: 115, g: 'key', size: 16, dur: 3, spin: 3, upright: true, launch: 'out', c: 1, dmg: 2.4 }
    ]);
    D('d_luck_magic', '運命の魔法陣・カードの奇跡', '魔法陣から切り札のカードが次々に飛び出し、役が揃うと大爆発する', P('luck', 'magic'), 23, [
        { k: 'cage', sides: 5, star: true, r: 280, dur: 2.4, at: 'foe', follow: false, g: 'card', imp: 3, c: 1, dmg: 2 },
        { k: 'shot', t: 0.2, n: 20, lay: 'star', arms: 5, mv: 'spin', w: 2, g: 'dice', size: 17, c: 1, spd: 360, life: 1.6, trail: 'line', boom: 54, gap: 0.04, dmg: 2.8 },
        { k: 'rain', t: 0.9, n: 5, area: 'foes', g: 'star8', size: 38, boom: 150, dur: 0.7, c: 1, sh: 6, dmg: 2.6 }
    ]);
    D('d_luck_speed', '運の疾走・閃光の賽', '賽の目のたびに瞬間移動し、止まるたびに爆発が起きる', P('luck', 'speed'), 19, [
        { k: 'blink', to: 'ahead', d: 260, boom: 90, g: 'dice', c: 1, dmg: 1.2 },
        { k: 'blink', t: 0.3, to: 'foe', side: -1, boom: 90, g: 'dice', c: 1, dmg: 1.2 },
        { k: 'blink', t: 0.6, to: 'back', d: 280, boom: 90, g: 'dice', c: 1, dmg: 1.2 },
        { k: 'shot', t: 0.1, n: 14, lay: 'ring', mv: 'accel', acc: 1.6, g: 'coin', size: 14, c: 1, spd: 260, life: 1.4, trail: 'spark', gap: 0.04, dmg: 2.4 }
    ]);
    D('d_luck_heal', '福音の泉・黄金の祝福', '黄金の泉が湧いて傷を癒し、コインが舞い上がって敵に降り注ぐ', P('luck', 'heal'), 25, [
        { k: 'field', style: 'gold', r: 300, dur: 3.6, tick: 0.35, follow: true, c: 1, dmg: 1.6 },
        { k: 'buff', t: 0.1, kind: 'regen', sec: 4, heal: 0.32, style: 'wings', c: 1 },
        { k: 'rain', t: 0.5, n: 14, area: 'rand', r: 300, g: 'coin', size: 18, up: true, boom: 64, dur: 1.4, c: 1, dmg: 2.4 },
        { k: 'heal', t: 0.8, frac: 0.15, g: 'coin' }
    ]);
})(typeof window !== 'undefined' ? window : globalThis);
