// ============================================================
// ハクスラ武器システム (hw-weapons.js)
//  ・「○○＋鉄の剣」形式の名前（○○はレア度で決まる）
//  ・ステージの敵／ボスごとにドロップする武器ベースが決まっている
//  ・特殊効果（stat型＝常時ステータス／proc型＝命中・撃破・被弾時に発動）
//  ・PoE風：武器に穴(ソケット)があり、既存のオーブをはめ込んで強化する
//  ・データは localStorage "sbHack" に保存（プレイヤーデータ本体とは独立）
// ============================================================
(function () {
    'use strict';

    // ---------- レア度 ----------
    const RARITIES = {
        normal:    { label: 'ノーマル',   color: '#c9c9c9', mult: 1.00, pctMul: 1.00, orig: 0.08, forge: 100,    sockets: [0, 1], fx: [0, 1], weight: 52,
                     prefixes: ['弱小な', 'ボロい', 'ふつうの', '錆びた', '古びた', '粗末な'] },
        magic:     { label: 'マジック',   color: '#6fa8ff', mult: 1.18, pctMul: 1.12, orig: 0.13, forge: 1000,   sockets: [1, 2], fx: [1, 2], weight: 28,
                     prefixes: ['するどい', '頑丈な', '素早い', '軽やかな', '澄んだ', '堅牢な'] },
        rare:      { label: 'レア',       color: '#ffd84a', mult: 1.42, pctMul: 1.30, orig: 0.20, forge: 5000,   sockets: [2, 3], fx: [2, 3], weight: 13,
                     prefixes: ['猛き', '疾き', '烈火の', '氷雪の', '雷鳴の', '血濡れの', '凶悪な'] },
        epic:      { label: 'エピック',   color: '#c077ff', mult: 1.75, pctMul: 1.55, orig: 0.30, forge: 25000,  sockets: [3, 4], fx: [3, 4], weight: 1.6,
                     prefixes: ['英雄の', '竜殺しの', '破砕の', '深淵の', '星屑の', '覇者の'] },
        legendary: { label: 'レジェンド', color: '#ff8a2a', mult: 2.20, pctMul: 2.00, orig: 0.42, forge: 100000, sockets: [4, 6], fx: [4, 5], weight: 0.012,
                     prefixes: ['神々の', '終焉の', '星砕きの', '世界喰らいの', '永劫の', '天啓の'] }
    };
    const RARITY_ORDER = ['normal', 'magic', 'rare', 'epic', 'legendary'];
    // 神話：実績の報酬でしか手に入らない特別なレア度（RARITY_ORDER には入れない＝ドロップ抽選・昇華・一括売却の対象外）
    RARITIES.mythic = { label: '神話', color: '#ff4fd8', mult: 2.8, pctMul: 2.5, orig: 0.5, forge: 1e9, sockets: [6, 6], fx: [6, 6], weight: 0, prefixes: ['永久の'] };
    function rIdx(k) { return k === 'mythic' ? 5 : RARITY_ORDER.indexOf(k); }      // 神話は「レジェンドより上」として扱う

    // ---------- 武器の攻撃力は「％」で伸びる ----------
    //  ・武器そのものの攻撃力は固定値ではなく「プレイヤーの攻撃力に対する＋○％」。
    //  ・弱い武器で＋3％前後、最終ボスのレジェンドでも＋50％（PCT_CAP。以前は30％だったが、武器が弱く敵が強すぎたため引き上げ）。強さの主役はステータス合計。
    //  ・w.dmg は戦闘計算用（HIT_BASE × (1＋pct)）。stage.js は今までどおり w.dmg を使うので手を入れなくてよい。
    const HIT_BASE = 11;
    const PCT_CAP = 0.50;
    const LEGENDARY_MIN_ILVL = 24;     // レジェンドは、第三世界以降（ステージLv24以上）からしか出ない
    function dmgFromPct(pct) { return Math.round(HIT_BASE * (1 + pct) * 100) / 100; }

    // ---------- 武器種（攻撃パターン）----------
    // kind: cone(近接扇) / line(突き) / proj(弾) / ring(全周) / smash(叩きつけ範囲) / chain(鞭)
    const TYPES = {
        sword:      { label: '剣',         kind: 'cone',  range: 78,  arc: 1.7, cd: 0.42, mult: 1.0,  knock: 70 },
        greatsword: { label: '大剣',       kind: 'cone',  range: 116, arc: 2.5, cd: 0.95, mult: 2.4,  knock: 200 },
        dagger:     { label: '短剣',       kind: 'cone',  range: 52,  arc: 1.4, cd: 0.17, mult: 0.45, knock: 10, crit: 0.12 },
        katana:     { label: '刀',         kind: 'cone',  range: 92,  arc: 1.2, cd: 0.38, mult: 1.2,  knock: 40, lunge: 46, crit: 0.2 },
        spear:      { label: '槍',         kind: 'line',  range: 160, width: 28, cd: 0.55, mult: 1.35, knock: 70 },
        halberd:    { label: '薙刀',       kind: 'cone',  range: 124, arc: 2.2, cd: 0.7,  mult: 1.55, knock: 90 },
        scythe:     { label: '大鎌',       kind: 'cone',  range: 100, arc: 3.4, cd: 0.62, mult: 1.1,  knock: 50, lifesteal: 0.05 },
        axe:        { label: '斧',         kind: 'cone',  range: 84,  arc: 2.0, cd: 0.7,  mult: 1.7,  knock: 130 },
        hammer:     { label: '槌',         kind: 'smash', radius: 92, cd: 1.0,  mult: 2.3,  knock: 240, reach: 66 },
        whip:       { label: '鞭',         kind: 'line',  range: 210, width: 20, cd: 0.5,  mult: 0.95, knock: 20 },
        fist:       { label: '拳',         kind: 'cone',  range: 54,  arc: 1.3, cd: 0.16, mult: 0.55, knock: 15 },
        boots:      { label: '脚',         kind: 'cone',  range: 70,  arc: 2.6, cd: 0.3,  mult: 0.85, knock: 90, lunge: 30 },
        pistol:     { label: '拳銃',       kind: 'proj',  speed: 780, radius: 6,  cd: 0.21, mult: 0.55, range: 720 },
        bow:        { label: '弓',         kind: 'proj',  speed: 680, radius: 8,  cd: 0.48, mult: 1.0,  range: 800, pierce: 1 },
        crossbow:   { label: 'クロスボウ', kind: 'proj',  speed: 900, radius: 8,  cd: 0.8,  mult: 1.9,  range: 880, pierce: 2 },
        wand:       { label: '魔法の杖',   kind: 'proj',  speed: 320, radius: 12, cd: 0.58, mult: 1.1,  range: 640, homing: true },
        shotgun:    { label: '散弾銃',     kind: 'proj',  speed: 700, radius: 6,  cd: 0.85, mult: 0.5,  range: 420, spread: 5 },
        esper:      { label: '念動',       kind: 'ring',  radius: 100, cd: 0.65, mult: 0.95, knock: 110 },
        // ---- 専用武器種：神話「Legend of Unbreakable」だけが持つ（通常のドロップや工房には出ない：world 99）----
        //  lasers：自分の周りから count 本のレーザーを出して、近くの敵へオートエイムで当てる（range 内の敵に1本ずつ。敵が少ないときは同じ敵に重ねて当たる）
        unbreakable: { label: '不壊',      kind: 'lasers', range: 520, count: 7, cd: 0.62, mult: 0.3, knock: 20, world: 99, exclusive: true },
        // ---- 専用武器種：神話「Legend of Duality」だけが持つ（大討伐戦の報酬。通常のドロップや工房には出ない：world 99）----
        //  duality：炎(赤)と氷(青)の2つの三日月の斬撃を、X字に交差させて同時に放つ。2つの斬撃が重なる正面は「共鳴」して、もう一度ダメージが入る
        duality:     { label: '双界',      kind: 'duality', range: 128, arc: 1.15, cd: 0.46, mult: 0.62, knock: 60, world: 99, exclusive: true },
        // ---- 専用武器種：神話「Legend of Increase」だけが持つ（大討伐戦 第一幕の報酬。world 99）----
        //  increase：斬るたびに剣が分身して、敵を切り刻む。1回目は1本、次は2本、X字、最後は剣の雨と、増えていく
        eater:       { label: '喰らう',    kind: 'smash', radius: 112, cd: 0.62, mult: 1.3, knock: 160, reach: 78, world: 99, exclusive: true },
        // ---- 専用武器種：神話「Legend of Necromance」「Legend of Relainbar」だけが持つ（大討伐戦 第三幕・第五幕の報酬。world 99）----
        necromance:  { label: '死霊',      kind: 'cone', range: 132, arc: 1.3, cd: 0.5, mult: 0.62, knock: 50, world: 99, exclusive: true },
        magicgun:    { label: '魔銃',       kind: 'cone', range: 150, arc: 0.9, cd: 0.42, mult: 0.55, knock: 20, world: 99, exclusive: true },
        abysstrident: { label: '深淵槍', kind: 'line', range: 220, width: 80, cd: 0.56, mult: 1.1, knock: 80, world: 99, exclusive: true },
        nightblade: { label: '常闇剣', kind: 'cone', range: 165, arc: 3.4, cd: 0.66, mult: 1.45, knock: 110, world: 99, exclusive: true },
        gatekey: { label: '門鍵剣', kind: 'cone', range: 175, arc: 2.8, cd: 0.6, mult: 1.35, knock: 100, world: 99, exclusive: true },
        relainbar:   { label: '機神',      kind: 'cone', range: 120, arc: 1.2, cd: 0.46, mult: 0.6, knock: 30, world: 99, exclusive: true },
        fusion:      { label: '融合',      kind: 'cone', range: 128, arc: 1.25, cd: 0.46, mult: 0.62, knock: 50, world: 99, exclusive: true },      // 神話「Legend of Fusion」だけが持つ（大討伐戦 第六幕の報酬）
        increase:    { label: '増殖',      kind: 'cone', range: 124, arc: 1.25, cd: 0.48, mult: 0.6, knock: 40, world: 99, exclusive: true },
        // 神話「白くて大きいプレゼント袋」だけが持つ（クリスマスイベント 黒須　三太郎タイムアタックの上位5名への報酬。world 99）
        //  通常攻撃は practice.js の xmasBagAttack：敵の頭上から袋を降らせ、中身（ミニオン・弾幕・斬撃・継続ダメージゾーン）が飛び出す
        xmasbag:     { label: '聖夜の袋',  kind: 'cone', range: 120, arc: 1.2, cd: 0.52, mult: 0.62, knock: 30, world: 99, exclusive: true },
        // ---- 第二世界「次元の裏側」で手に入る武器種（world:2）----
        //  multi: 1振りで連続ヒットする回数 / aoe: 弾が当たった場所で起きる爆発の半径 / pierce: 弾の貫通数
        twinblade:  { label: '双刃',       kind: 'cone',  range: 64,  arc: 1.8, cd: 0.30, mult: 0.62, knock: 20, multi: 2, crit: 0.08, world: 2 },
        chakram:    { label: '円月輪',     kind: 'proj',  speed: 560, radius: 14, cd: 0.55, mult: 0.95, range: 560, pierce: 4, world: 2 },
        cannon:     { label: '魔導砲',     kind: 'proj',  speed: 430, radius: 20, cd: 1.5,  mult: 3.0,  range: 760, aoe: 95, world: 2 },
        tome:       { label: '魔導書',     kind: 'proj',  speed: 340, radius: 10, cd: 0.75, mult: 0.6,  range: 600, homing: true, spread: 3, world: 2 },
        kusarigama: { label: '鎖鎌',       kind: 'line',  range: 250, width: 40, cd: 0.62, mult: 1.3,  knock: 40, world: 2 },
        // ---- 第三世界「神域」で手に入る武器種（world:3）----
        rapier:     { label: '細剣',       kind: 'line',  range: 150, width: 22, cd: 0.26, mult: 0.85, knock: 15, crit: 0.15, world: 3 },
        scepter:    { label: '神杖',       kind: 'ring',  radius: 135, cd: 0.85, mult: 1.7,  knock: 170, world: 3 },
        gunblade:   { label: '銃剣',       kind: 'cone',  range: 82,  arc: 1.5, cd: 0.45, mult: 1.0, knock: 50, multi: 2, lunge: 30, world: 3 },
        // 浮遊砲：誘導3発×0.34（以前は4発×0.5＋貫通）。1回の斉射の合計は以前の約半分、貫通は無し
        bit:        { label: '浮遊砲',     kind: 'proj',  speed: 380, radius: 8,  cd: 0.62, mult: 0.34, range: 600, homing: true, spread: 3, world: 3 },
        // ---- 第四世界「機神の都」で手に入る武器種（world:4）----
        railgun:    { label: '電磁砲',     kind: 'proj',  speed: 1100, radius: 7,  cd: 1.05, mult: 2.6, range: 1000, pierce: 5, world: 4 },
        gearblade:  { label: '歯車刃',     kind: 'cone',  range: 88,  arc: 2.2, cd: 0.28, mult: 0.62, knock: 30, multi: 3, world: 4 },
        // ---- 第五世界「虚空の彼方」で手に入る武器種（world:5）----
        orbital:    { label: '衛星砲',     kind: 'proj',  speed: 300, radius: 16, cd: 1.0,  mult: 0.8,  range: 680, homing: true, spread: 3, aoe: 60, world: 5 },
        singularity:{ label: '特異点',     kind: 'ring',  radius: 170, cd: 0.8,  mult: 1.9,  knock: 140, world: 5 },
        // ---- 追加の武器種（各世界で3種ずつ）----
        //  第一世界
        rod:        { label: '棍',         kind: 'line',  range: 132, width: 36, cd: 0.40, mult: 0.9,  knock: 95 },
        sling:      { label: '投石器',     kind: 'proj',  speed: 520, radius: 9,  cd: 0.65, mult: 1.05, range: 600, aoe: 42 },
        claws:      { label: '爪',         kind: 'cone',  range: 58,  arc: 1.6, cd: 0.22, mult: 0.5,  knock: 12, multi: 2, crit: 0.1 },
        //  第二世界
        flail:      { label: 'フレイル',   kind: 'smash', radius: 82,  cd: 0.75, mult: 1.6,  knock: 150, reach: 80, world: 2 },
        fan:        { label: '鉄扇',       kind: 'cone',  range: 74,  arc: 3.0, cd: 0.35, mult: 0.7,  knock: 110, world: 2 },
        boomerang:  { label: 'ブーメラン', kind: 'proj',  speed: 520, radius: 16, cd: 0.7,  mult: 0.9,  range: 520, pierce: 3, world: 2 },
        //  第三世界
        trident:    { label: '三叉槍',     kind: 'line',  range: 178, width: 48, cd: 0.6,  mult: 1.5,  knock: 80, world: 3 },
        chime:      { label: '鈴杖',       kind: 'ring',  radius: 118, cd: 0.45, mult: 0.8,  knock: 60, world: 3 },
        lance:      { label: 'ランス',     kind: 'line',  range: 205, width: 30, cd: 0.9,  mult: 2.2,  knock: 160, world: 3 },
        //  第四世界
        chainsaw:   { label: 'チェーンソー', kind: 'cone', range: 60, arc: 1.4, cd: 0.12, mult: 0.32, knock: 5, world: 4 },
        flamethrower:{ label: '火炎放射器', kind: 'proj', speed: 520, radius: 20, cd: 0.14, mult: 0.22, range: 260, pierce: 3, world: 4 },
        mortar:     { label: '迫撃砲',     kind: 'proj',  speed: 360, radius: 14, cd: 1.3,  mult: 2.4,  range: 780, aoe: 110, world: 4 },
        //  第五世界
        prism:      { label: '稜鏡',       kind: 'line',  range: 262, width: 52, cd: 0.5,  mult: 1.1,  knock: 30, world: 5 },
        comet:      { label: '彗星弓',     kind: 'proj',  speed: 760, radius: 10, cd: 0.5,  mult: 1.3,  range: 900, pierce: 4, world: 5 },
        voidblade:  { label: '虚空刃',     kind: 'cone',  range: 130, arc: 3.6, cd: 0.9,  mult: 2.6,  knock: 180, world: 5 },
        //  支援武器（1種類にまとめた）：攻撃すると、自分と近くの味方を回復＆鼓舞し、当てた敵を弱体化・減速させる（攻撃力は低め）
        supportstaff: { label: '加護の杖', kind: 'ring', radius: 170, cd: 0.8, mult: 0.5, knock: 0, sup: 'all', support: true },
        // 第三世界を作るときは、ここに world: 3 の武器種を足して、第三世界のステージの drops に対応する武器ベースを入れるだけでよい
    };
    // 世界ごとの武器種の一覧（武器庫・図鑑などで「どの世界で解禁される武器種か」を出すのに使う）
    function typesOfWorld(w) { return Object.keys(TYPES).filter(k => (TYPES[k].world || 1) === w); }

    // ---------- 武器ベース（ステージごとのドロップ元になる）----------
    // tier: 出現の目安レベル帯。dmg: 基礎攻撃力
    const BASES = [
        // 剣
        { id: 'iron_sword',    name: '鉄の剣',         type: 'sword',  dmg: 10, tier: 1 },
        { id: 'steel_sword',   name: '鋼の剣',         type: 'sword',  dmg: 16, tier: 3 },
        { id: 'rune_sword',    name: 'ルーンブレード', type: 'sword',  dmg: 24, tier: 6 },
        { id: 'holy_sword',    name: '聖剣',           type: 'sword',  dmg: 34, tier: 9 },
        { id: 'void_sword',    name: '虚空の剣',       type: 'sword',  dmg: 46, tier: 12 },
        // 大剣
        { id: 'big_blade',     name: '鉄塊の大剣',     type: 'greatsword', dmg: 14, tier: 1 },
        { id: 'zweihander',    name: 'ツヴァイハンダー', type: 'greatsword', dmg: 24, tier: 4 },
        { id: 'dragon_slayer', name: 'ドラゴンスレイヤー', type: 'greatsword', dmg: 38, tier: 8 },
        { id: 'world_edge',    name: '世界断ちの大剣', type: 'greatsword', dmg: 54, tier: 12 },
        // 短剣
        { id: 'knife',         name: '小刀',           type: 'dagger', dmg: 6,  tier: 1 },
        { id: 'stiletto',      name: 'スティレット',   type: 'dagger', dmg: 12, tier: 4 },
        { id: 'assassin_fang', name: '暗殺者の牙',     type: 'dagger', dmg: 20, tier: 8 },
        { id: 'moon_dagger',   name: '月影の短剣',     type: 'dagger', dmg: 28, tier: 12 },
        // 刀
        { id: 'bamboo_katana', name: '竹光の刀',       type: 'katana', dmg: 9,  tier: 1 },
        { id: 'wakizashi',     name: '業物の脇差',     type: 'katana', dmg: 18, tier: 5 },
        { id: 'muramasa',      name: '妖刀',           type: 'katana', dmg: 30, tier: 9 },
        { id: 'kusanagi',      name: '天叢雲剣',       type: 'katana', dmg: 44, tier: 13 },
        // 槍・薙刀
        { id: 'wood_spear',    name: '木の槍',         type: 'spear',  dmg: 9,  tier: 1 },
        { id: 'iron_lance',    name: '鉄の長槍',       type: 'spear',  dmg: 17, tier: 4 },
        { id: 'trident',       name: '三叉槍',         type: 'spear',  dmg: 27, tier: 8 },
        { id: 'gungnir',       name: '神槍グングニル', type: 'spear',  dmg: 42, tier: 13 },
        { id: 'naginata',      name: '薙刀',           type: 'halberd', dmg: 15, tier: 3 },
        { id: 'glaive',        name: 'グレイヴ',       type: 'halberd', dmg: 28, tier: 7 },
        { id: 'bardiche',      name: '戦場の大薙刀',   type: 'halberd', dmg: 40, tier: 11 },
        // 鎌・斧・槌
        { id: 'sickle',        name: '草刈り鎌',       type: 'scythe', dmg: 10, tier: 2 },
        { id: 'reaper',        name: '死神の大鎌',     type: 'scythe', dmg: 26, tier: 7 },
        { id: 'soul_scythe',   name: '魂喰らいの鎌',   type: 'scythe', dmg: 40, tier: 12 },
        { id: 'hand_axe',      name: '手斧',           type: 'axe',    dmg: 12, tier: 1 },
        { id: 'battle_axe',    name: '戦斧',           type: 'axe',    dmg: 22, tier: 5 },
        { id: 'berserk_axe',   name: '狂戦士の斧',     type: 'axe',    dmg: 36, tier: 10 },
        { id: 'wood_mallet',   name: '木槌',           type: 'hammer', dmg: 14, tier: 2 },
        { id: 'war_hammer',    name: 'ウォーハンマー', type: 'hammer', dmg: 26, tier: 6 },
        { id: 'mjolnir',       name: '雷神の槌',       type: 'hammer', dmg: 44, tier: 12 },
        // 鞭・拳・脚
        { id: 'leather_whip',  name: '革の鞭',         type: 'whip',   dmg: 8,  tier: 1 },
        { id: 'chain_whip',    name: '鎖鞭',           type: 'whip',   dmg: 18, tier: 5 },
        { id: 'dragon_whip',   name: '竜髭の鞭',       type: 'whip',   dmg: 32, tier: 10 },
        { id: 'cloth_glove',   name: '布のグローブ',   type: 'fist',   dmg: 6,  tier: 1 },
        { id: 'knuckle',       name: '鉄のナックル',   type: 'fist',   dmg: 15, tier: 4 },
        { id: 'asura_fist',    name: '修羅の拳',       type: 'fist',   dmg: 30, tier: 9 },
        { id: 'sneaker',       name: '安全靴',         type: 'boots',  dmg: 8,  tier: 1 },
        { id: 'spike_boots',   name: 'スパイクブーツ', type: 'boots',  dmg: 17, tier: 5 },
        { id: 'wind_greaves',  name: '疾風の具足',     type: 'boots',  dmg: 29, tier: 10 },
        // 遠距離
        { id: 'old_pistol',    name: '古い拳銃',       type: 'pistol', dmg: 7,  tier: 1 },
        { id: 'revolver',      name: 'リボルバー',     type: 'pistol', dmg: 14, tier: 4 },
        { id: 'magnum',        name: 'マグナム',       type: 'pistol', dmg: 24, tier: 8 },
        { id: 'rail_pistol',   name: 'レールピストル', type: 'pistol', dmg: 36, tier: 12 },
        { id: 'short_bow',     name: '短弓',           type: 'bow',    dmg: 10, tier: 1 },
        { id: 'long_bow',      name: '長弓',           type: 'bow',    dmg: 19, tier: 4 },
        { id: 'elven_bow',     name: 'エルフの弓',     type: 'bow',    dmg: 30, tier: 8 },
        { id: 'sky_bow',       name: '天穹の大弓',     type: 'bow',    dmg: 44, tier: 13 },
        { id: 'hand_xbow',     name: '手持ち弩',       type: 'crossbow', dmg: 18, tier: 3 },
        { id: 'heavy_xbow',    name: '重弩',           type: 'crossbow', dmg: 32, tier: 8 },
        { id: 'siege_xbow',    name: '攻城弩',         type: 'crossbow', dmg: 48, tier: 13 },
        { id: 'twig_wand',     name: '木の杖',         type: 'wand',   dmg: 9,  tier: 1 },
        { id: 'crystal_wand',  name: '水晶の杖',       type: 'wand',   dmg: 18, tier: 4 },
        { id: 'arch_staff',    name: '大魔導の杖',     type: 'wand',   dmg: 30, tier: 9 },
        { id: 'star_staff',    name: '星界の杖',       type: 'wand',   dmg: 42, tier: 13 },
        { id: 'hunting_gun',   name: '猟銃',           type: 'shotgun', dmg: 8, tier: 3 },
        { id: 'sawed_off',     name: '二連散弾銃',     type: 'shotgun', dmg: 14, tier: 7 },
        { id: 'dragon_breath', name: 'ドラゴンブレス砲', type: 'shotgun', dmg: 22, tier: 12 },
        { id: 'psy_ring',      name: '念動のリング',   type: 'esper',  dmg: 12, tier: 3 },
        { id: 'psy_crown',     name: '超能の冠',       type: 'esper',  dmg: 28, tier: 9 },
        // ---- 第二世界（次元の裏側）専用 ----
        { id: 'fenrir_fang',   name: '次元狼の双牙',   type: 'dagger', dmg: 38, tier: 15 },
        { id: 'world_tree_bow', name: '世界樹の大弓',  type: 'bow',    dmg: 56, tier: 16 },
        { id: 'mirage_blade',  name: '蜃気楼の太刀',   type: 'katana', dmg: 56, tier: 16 },
        { id: 'chrono_scythe', name: '刻喰らいの大鎌', type: 'scythe', dmg: 54, tier: 17 },
        { id: 'star_crusher',  name: '星砕きの大鎚',   type: 'hammer', dmg: 60, tier: 18 },
        { id: 'nova_roar',     name: '次元竜の咆哮砲', type: 'shotgun', dmg: 34, tier: 19 },
        { id: 'rift_twins',    name: '次元の双刃',     type: 'twinblade', dmg: 30, tier: 15 },
        { id: 'chrono_twins',  name: '時空の双刃',     type: 'twinblade', dmg: 44, tier: 19 },
        { id: 'moon_chakram',  name: '月輪',           type: 'chakram', dmg: 32, tier: 15 },
        { id: 'star_chakram',  name: '星環の円月輪',   type: 'chakram', dmg: 48, tier: 20 },
        { id: 'rift_cannon',   name: '次元砲',         type: 'cannon',  dmg: 40, tier: 16 },
        { id: 'nova_cannon',   name: '超新星砲',       type: 'cannon',  dmg: 62, tier: 21 },
        { id: 'rift_tome',     name: '次元の魔導書',   type: 'tome',    dmg: 34, tier: 16 },
        { id: 'akashic_tome',  name: 'アカシックレコード', type: 'tome', dmg: 52, tier: 20 },
        { id: 'rift_chain',    name: '次元鎖鎌',       type: 'kusarigama', dmg: 36, tier: 16 },
        { id: 'chrono_chain',  name: '刻の鎖鎌',       type: 'kusarigama', dmg: 50, tier: 20 },
        // ---- ゲートキーパーの専用ドロップ ----
        { id: 'gate_greatsword', name: '開門の大剣',   type: 'greatsword', dmg: 58, tier: 15 },
        { id: 'gate_scepter',    name: '天門の神杖',   type: 'scepter',    dmg: 68, tier: 23 },
        // ---- 第三世界 ----
        { id: 'sky_rapier',      name: '天空の細剣',   type: 'rapier',   dmg: 56, tier: 24 },
        { id: 'divine_rapier',   name: '神断ちの細剣', type: 'rapier',   dmg: 84, tier: 29 },
        { id: 'creation_scepter', name: '創世の神杖',  type: 'scepter',  dmg: 92, tier: 30 },
        { id: 'ether_gunblade',  name: 'エーテル銃剣', type: 'gunblade', dmg: 62, tier: 25 },
        { id: 'genesis_gunblade', name: '創世の銃剣',  type: 'gunblade', dmg: 98, tier: 30 },
        { id: 'angel_bit',       name: '天使の浮遊砲', type: 'bit',      dmg: 52, tier: 26 },
        { id: 'aeon_bit',        name: '永劫の浮遊砲', type: 'bit',      dmg: 78, tier: 29 },
        { id: 'god_edge',        name: '神剣',         type: 'sword',    dmg: 82, tier: 27 },
        { id: 'titan_bow',       name: '巨神の大弓',   type: 'bow',      dmg: 76, tier: 26 },
        { id: 'chaos_axe',       name: '混沌の戦斧',   type: 'axe',      dmg: 80, tier: 27 },
        { id: 'seraph_wand',     name: '熾天使の杖',   type: 'wand',     dmg: 72, tier: 28 },
        // ---- 第四世界「機神の都」 ----
        { id: 'gate_gearblade', name: '機構の歯車刃',   type: 'gearblade', dmg: 100, tier: 31 },
        { id: 'rail_mk1',       name: '試作電磁砲',     type: 'railgun',   dmg: 100, tier: 32 },
        { id: 'gear_saw',       name: '歯車の鋸刃',     type: 'gearblade', dmg: 100, tier: 32 },
        { id: 'clock_blade',    name: '時計仕掛けの剣', type: 'sword',     dmg: 100, tier: 33 },
        { id: 'steam_pistol',   name: '蒸気拳銃',       type: 'pistol',    dmg: 100, tier: 33 },
        { id: 'mech_halberd',   name: '機甲薙刀',       type: 'halberd',   dmg: 100, tier: 34 },
        { id: 'rail_mk2',       name: '重電磁砲',       type: 'railgun',   dmg: 100, tier: 35 },
        { id: 'gear_twin',      name: '連結歯車刃',     type: 'gearblade', dmg: 100, tier: 35 },
        { id: 'tesla_whip',     name: 'テスラの鞭',     type: 'whip',      dmg: 100, tier: 36 },
        { id: 'rail_zero',      name: '零式電磁砲',     type: 'railgun',   dmg: 100, tier: 38 },
        { id: 'gear_omega',     name: '機神の歯車刃',   type: 'gearblade', dmg: 100, tier: 38 },
        { id: 'mech_blade_god', name: '機神の大剣',     type: 'greatsword', dmg: 100, tier: 38 },
        // ---- 第五世界「虚空の彼方」 ----
        { id: 'gate_voidblade', name: '虚空門の特異点', type: 'singularity', dmg: 100, tier: 39 },
        { id: 'orb_sat',        name: '小型衛星砲',     type: 'orbital',   dmg: 100, tier: 40 },
        { id: 'sing_core',      name: '特異点コア',     type: 'singularity', dmg: 100, tier: 40 },
        { id: 'void_katana',    name: '虚空の刀',       type: 'katana',    dmg: 100, tier: 41 },
        { id: 'nova_greatsword', name: '新星の大剣',    type: 'greatsword', dmg: 100, tier: 42 },
        { id: 'orb_array',      name: '衛星砲陣',       type: 'orbital',   dmg: 100, tier: 43 },
        { id: 'sing_maw',       name: '重力の顎',       type: 'singularity', dmg: 100, tier: 43 },
        { id: 'eclipse_dagger', name: '蝕の短剣',       type: 'dagger',    dmg: 100, tier: 44 },
        { id: 'star_bow',       name: '星弓',           type: 'bow',       dmg: 100, tier: 45 },
        { id: 'orb_omega',      name: '終焉の衛星砲',   type: 'orbital',   dmg: 100, tier: 46 },
        { id: 'sing_omega',     name: '虚空の特異点',   type: 'singularity', dmg: 100, tier: 46 },
        { id: 'void_king_blade', name: '虚空王の剣',    type: 'sword',     dmg: 100, tier: 46 },
        // ---- 支援武器（回復・バフ・デバフをまとめた杖）----
        { id: 'supportstaff_1', name: '加護の小杖',   type: 'supportstaff', dmg: 100, tier: 5 },
        { id: 'supportstaff_2', name: '聖女の加護杖', type: 'supportstaff', dmg: 100, tier: 15 },
        { id: 'supportstaff_3', name: '英雄の加護杖', type: 'supportstaff', dmg: 100, tier: 26 },
        { id: 'supportstaff_4', name: '機神の加護杖', type: 'supportstaff', dmg: 100, tier: 36 },
        { id: 'supportstaff_5', name: '星の加護杖',   type: 'supportstaff', dmg: 100, tier: 44 },
        // ---- ギミックボスの固有ドロップ ----
        { id: 'steam_howitzer', name: '蒸気榴弾砲',     type: 'mortar',    dmg: 100, tier: 35 },   // 大圧力炉のボス
        { id: 'reaper_scythe',  name: '死神の大鎌',     type: 'scythe',    dmg: 100, tier: 36 },   // 死神グリム・リーパー
        { id: 'napoleon',       name: 'ナポレオン',     type: 'greatsword', dmg: 100, tier: 45 },  // ゼウス＆プロメテウス（固有ドロップ）
        { id: 'dimension_edge', name: '次元断ちの刃',   type: 'katana',    dmg: 100, tier: 46 },   // ディメンション・キーパー
        // ---- 追加の武器種のベース ----
        { id: 'rod_1', name: '樫の棍', type: 'rod', dmg: 100, tier: 3 },
        { id: 'rod_2', name: '鋼鉄の棍', type: 'rod', dmg: 100, tier: 7 },
        { id: 'rod_3', name: '竜骨の棍', type: 'rod', dmg: 100, tier: 11 },
        { id: 'sling_1', name: '革の投石器', type: 'sling', dmg: 100, tier: 3 },
        { id: 'sling_2', name: '鉛玉の投石器', type: 'sling', dmg: 100, tier: 7 },
        { id: 'sling_3', name: '魔石の投石器', type: 'sling', dmg: 100, tier: 11 },
        { id: 'claws_1', name: '獣の爪', type: 'claws', dmg: 100, tier: 4 },
        { id: 'claws_2', name: '鋼の鉤爪', type: 'claws', dmg: 100, tier: 8 },
        { id: 'claws_3', name: '竜爪', type: 'claws', dmg: 100, tier: 12 },
        { id: 'flail_1', name: '鉄球フレイル', type: 'flail', dmg: 100, tier: 17 },
        { id: 'flail_2', name: '星球フレイル', type: 'flail', dmg: 100, tier: 20 },
        { id: 'flail_3', name: '破城フレイル', type: 'flail', dmg: 100, tier: 23 },
        { id: 'fan_1', name: '紙の扇', type: 'fan', dmg: 100, tier: 17 },
        { id: 'fan_2', name: '鉄扇', type: 'fan', dmg: 100, tier: 20 },
        { id: 'fan_3', name: '風神の扇', type: 'fan', dmg: 100, tier: 23 },
        { id: 'boomerang_1', name: '木のブーメラン', type: 'boomerang', dmg: 100, tier: 17 },
        { id: 'boomerang_2', name: '刃のブーメラン', type: 'boomerang', dmg: 100, tier: 20 },
        { id: 'boomerang_3', name: '次元ブーメラン', type: 'boomerang', dmg: 100, tier: 23 },
        { id: 'trident_1', name: '漁師の三叉槍', type: 'trident', dmg: 100, tier: 24 },
        { id: 'trident_2', name: '海神の三叉槍', type: 'trident', dmg: 100, tier: 27 },
        { id: 'trident_3', name: '雷神の三叉槍', type: 'trident', dmg: 100, tier: 30 },
        { id: 'chime_1', name: '銅の鈴杖', type: 'chime', dmg: 100, tier: 24 },
        { id: 'chime_2', name: '銀の鈴杖', type: 'chime', dmg: 100, tier: 27 },
        { id: 'chime_3', name: '天界の鈴杖', type: 'chime', dmg: 100, tier: 30 },
        { id: 'lance_1', name: '騎士のランス', type: 'lance', dmg: 100, tier: 25 },
        { id: 'lance_2', name: '聖騎士のランス', type: 'lance', dmg: 100, tier: 28 },
        { id: 'lance_3', name: '神槍ランス', type: 'lance', dmg: 100, tier: 30 },
        { id: 'chainsaw_1', name: '工事用チェーンソー', type: 'chainsaw', dmg: 100, tier: 32 },
        { id: 'chainsaw_2', name: '高出力チェーンソー', type: 'chainsaw', dmg: 100, tier: 35 },
        { id: 'chainsaw_3', name: '機神の電鋸', type: 'chainsaw', dmg: 100, tier: 38 },
        { id: 'flamethrower_1', name: '火炎放射器', type: 'flamethrower', dmg: 100, tier: 32 },
        { id: 'flamethrower_2', name: '高圧火炎放射器', type: 'flamethrower', dmg: 100, tier: 35 },
        { id: 'flamethrower_3', name: '業火炉', type: 'flamethrower', dmg: 100, tier: 38 },
        { id: 'mortar_1', name: '迫撃砲', type: 'mortar', dmg: 100, tier: 33 },
        { id: 'mortar_2', name: '重迫撃砲', type: 'mortar', dmg: 100, tier: 36 },
        { id: 'mortar_3', name: '終末の臼砲', type: 'mortar', dmg: 100, tier: 38 },
        { id: 'prism_1', name: '光の稜鏡', type: 'prism', dmg: 100, tier: 40 },
        { id: 'prism_2', name: '七色の稜鏡', type: 'prism', dmg: 100, tier: 43 },
        { id: 'prism_3', name: '虚空の稜鏡', type: 'prism', dmg: 100, tier: 46 },
        { id: 'comet_1', name: '流星弓', type: 'comet', dmg: 100, tier: 40 },
        { id: 'comet_2', name: '彗星弓', type: 'comet', dmg: 100, tier: 43 },
        { id: 'comet_3', name: '超新星弓', type: 'comet', dmg: 100, tier: 46 },
        { id: 'voidblade_1', name: '虚の刃', type: 'voidblade', dmg: 100, tier: 41 },
        { id: 'voidblade_2', name: '虚空の大刃', type: 'voidblade', dmg: 100, tier: 44 },
        { id: 'voidblade_3', name: '無の刃', type: 'voidblade', dmg: 100, tier: 46 },
    ];
    const BASE_BY_ID = {};
    BASES.forEach(b => { BASE_BY_ID[b.id] = b; });

    // ---------- 特殊効果 ----------
    // kind:'stat' → 集計(agg)へ加算 / kind:'proc' → 発動条件つき効果（stage.js が処理）
    // range は ilvl=1・レア度ノーマル時の値の目安。実際は ilvl とレア度で伸びる。
    const pct = v => Math.round(v * 100) + '%';
    const EFFECTS = [
        // --- 攻撃系 stat ---
        { id: 'atk_up',     kind: 'stat', key: 'atkPct',    name: '剛力',        range: [0.06, 0.12], desc: v => `攻撃力 +${pct(v)}` },
        { id: 'crit_rate',  kind: 'stat', key: 'critRate',  name: '会心',        range: [0.04, 0.09], desc: v => `クリティカル率 +${pct(v)}` },
        { id: 'crit_dmg',   kind: 'stat', key: 'critDmg',   name: '致命',        range: [0.15, 0.30], desc: v => `クリティカルダメージ +${pct(v)}` },
        { id: 'aspd',       kind: 'stat', key: 'aspd',      name: '迅速',        range: [0.05, 0.11], desc: v => `攻撃速度 +${pct(v)}` },
        { id: 'range_up',   kind: 'stat', key: 'rangePct',  name: '長柄',        range: [0.06, 0.14], desc: v => `攻撃範囲 +${pct(v)}` },
        { id: 'pierce',     kind: 'stat', key: 'pierce',    name: '貫通',        range: [1, 1],       desc: v => `弾が敵を貫通 +${Math.round(v)}`, int: true },
        { id: 'proj_extra', kind: 'stat', key: 'projExtra', name: '分裂弾',      range: [1, 1],       desc: v => `弾が +${Math.round(v)} 本増える`, int: true },
        { id: 'knock_up',   kind: 'stat', key: 'knock',     name: '剛撃',        range: [0.15, 0.35], desc: v => `ノックバック +${pct(v)}` },
        { id: 'dmg_boss',   kind: 'stat', key: 'dmgBoss',   name: '巨人殺し',    range: [0.10, 0.22], desc: v => `ボスへのダメージ +${pct(v)}` },
        { id: 'dmg_low',    kind: 'stat', key: 'dmgLow',    name: '処刑人',      range: [0.15, 0.35], desc: v => `HP30%以下の敵へのダメージ +${pct(v)}` },
        { id: 'dmg_full',   kind: 'stat', key: 'dmgFull',   name: '先制',        range: [0.15, 0.35], desc: v => `HP満タンの敵へのダメージ +${pct(v)}` },
        { id: 'dmg_swarm',  kind: 'stat', key: 'dmgMob',    name: '雑魚狩り',    range: [0.10, 0.22], desc: v => `ボス以外の敵へのダメージ +${pct(v)}` },
        { id: 'aoe_up',     kind: 'stat', key: 'aoePct',    name: '爆風',        range: [0.10, 0.25], desc: v => `爆発・範囲効果 +${pct(v)}` },
        { id: 'lowhp_atk',  kind: 'stat', key: 'rageAtk',   name: '背水',        range: [0.15, 0.35], desc: v => `HP50%以下で攻撃力 +${pct(v)}` },
        // --- 防御・生存系 stat ---
        { id: 'hp_up',      kind: 'stat', key: 'hpPct',     name: '生命',        range: [0.06, 0.14], desc: v => `最大HP +${pct(v)}` },
        { id: 'def_up',     kind: 'stat', key: 'defPct',    name: '堅守',        range: [0.06, 0.14], desc: v => `防御力 +${pct(v)}` },
        { id: 'dr',         kind: 'stat', key: 'dr',        name: '鉄壁',        range: [0.04, 0.09], desc: v => `被ダメージ -${pct(v)}` },
        { id: 'regen',      kind: 'stat', key: 'regen',     name: '再生',        range: [0.004, 0.009], desc: v => `毎秒 最大HPの${(v * 100).toFixed(1)}%回復` },
        { id: 'lifesteal',  kind: 'stat', key: 'lifesteal', name: '吸血',        range: [0.02, 0.05], desc: v => `与ダメージの${pct(v)}をHP回復` },
        { id: 'thorns',     kind: 'stat', key: 'thorns',    name: '棘',          range: [0.15, 0.35], desc: v => `被弾時に攻撃力の${pct(v)}を反射` },
        { id: 'dodge',      kind: 'stat', key: 'dodge',     name: '見切り',      range: [0.03, 0.07], desc: v => `回避率 +${pct(v)}` },
        { id: 'iframe',     kind: 'stat', key: 'iframe',    name: '残心',        range: [0.10, 0.25], desc: v => `被弾後の無敵時間 +${v.toFixed(2)}秒` },
        // --- 移動・ユーティリティ stat ---
        { id: 'move_up',    kind: 'stat', key: 'moveSpd',   name: '韋駄天',      range: [0.05, 0.12], desc: v => `移動速度 +${pct(v)}` },
        { id: 'dash_cdr',   kind: 'stat', key: 'dashCdr',   name: '縮地',        range: [0.08, 0.18], desc: v => `ダッシュ待機時間 -${pct(v)}` },
        { id: 'energy_up',  kind: 'stat', key: 'energyUp',  name: '博識',        range: [0.10, 0.25], desc: v => `クイズ正解で得るエネルギー +${pct(v)}` },
        { id: 'gold_up',    kind: 'stat', key: 'goldPct',   name: '黄金',        range: [0.10, 0.25], desc: v => `コイン獲得 +${pct(v)}` },
        { id: 'exp_up',     kind: 'stat', key: 'expPct',    name: '叡智',        range: [0.08, 0.20], desc: v => `経験値 +${pct(v)}` },
        { id: 'drop_up',    kind: 'stat', key: 'dropPct',   name: '強運',        range: [0.08, 0.20], desc: v => `装備ドロップ率 +${pct(v)}` },
        { id: 'rare_up',    kind: 'stat', key: 'rarePct',   name: '審美眼',      range: [0.06, 0.15], desc: v => `高レア度が出やすくなる +${pct(v)}` },
        { id: 'orb_up',     kind: 'stat', key: 'orbPct',    name: '宝珠の導き',  range: [0.05, 0.14], desc: v => `オーブのドロップ率 +${pct(v)}` },
        // --- 発動(proc)系 ---
        { id: 'burn',       kind: 'proc', on: 'hit',   key: 'burn',    name: '業火',     range: [0.12, 0.24], desc: v => `命中時${pct(v)}で敵を燃やす（継続ダメージ）` },
        { id: 'poison',     kind: 'proc', on: 'hit',   key: 'poison',  name: '猛毒',     range: [0.12, 0.24], desc: v => `命中時${pct(v)}で敵を毒にする` },
        { id: 'freeze',     kind: 'proc', on: 'hit',   key: 'freeze',  name: '氷結',     range: [0.10, 0.20], desc: v => `命中時${pct(v)}で敵を凍結（移動・攻撃が鈍る）` },
        { id: 'shock',      kind: 'proc', on: 'hit',   key: 'shock',   name: '連鎖雷',   range: [0.10, 0.20], desc: v => `命中時${pct(v)}で近くの敵へ雷が連鎖` },
        { id: 'bleed',      kind: 'proc', on: 'hit',   key: 'bleed',   name: '裂傷',     range: [0.12, 0.24], desc: v => `命中時${pct(v)}で出血（動くほどダメージ）` },
        { id: 'stun',       kind: 'proc', on: 'hit',   key: 'stun',    name: '昏倒',     range: [0.05, 0.12], desc: v => `命中時${pct(v)}で敵を気絶させる` },
        { id: 'doublehit',  kind: 'proc', on: 'hit',   key: 'double',  name: '二重撃',   range: [0.06, 0.14], desc: v => `攻撃が${pct(v)}で2回命中する` },
        { id: 'curse',      kind: 'proc', on: 'hit',   key: 'curse',   name: '呪縛',     range: [0.08, 0.18], desc: v => `命中時${pct(v)}で敵が受けるダメージ+20%（6秒）` },
        { id: 'meteor',     kind: 'proc', on: 'hit',   key: 'meteor',  name: '流星',     range: [0.04, 0.09], desc: v => `命中時${pct(v)}で頭上から隕石が降る` },
        { id: 'critnova',   kind: 'proc', on: 'crit',  key: 'critnova', name: '会心爆発', range: [0.20, 0.45], desc: v => `クリティカル時${pct(v)}で周囲に爆発` },
        { id: 'kill_heal',  kind: 'proc', on: 'kill',  key: 'killHeal', name: '凱歌',     range: [0.02, 0.05], desc: v => `敵撃破時 最大HPの${pct(v)}回復` },
        { id: 'kill_boom',  kind: 'proc', on: 'kill',  key: 'killBoom', name: '連鎖爆散', range: [0.20, 0.40], desc: v => `敵撃破時${pct(v)}で爆発する` },
        { id: 'kill_haste', kind: 'proc', on: 'kill',  key: 'killHaste', name: '血の昂り', range: [0.15, 0.30], desc: v => `敵撃破時${pct(v)}で移動・攻撃が3秒加速` },
        { id: 'kill_energy',kind: 'proc', on: 'kill',  key: 'killEnergy', name: '知の収穫', range: [0.15, 0.30], desc: v => `敵撃破時${pct(v)}でエネルギー+8` },
        { id: 'hurt_shield',kind: 'proc', on: 'hurt',  key: 'hurtShield', name: '護りの光', range: [0.15, 0.30], desc: v => `被弾時${pct(v)}でバリア（次の被ダメージ無効）` },
        { id: 'hurt_nova',  kind: 'proc', on: 'hurt',  key: 'hurtNova', name: '報復波',   range: [0.20, 0.40], desc: v => `被弾時${pct(v)}で周囲を吹き飛ばす` },
        { id: 'dash_blast', kind: 'proc', on: 'dash',  key: 'dashBlast', name: '衝撃脚',  range: [0.50, 1.00], desc: v => `ダッシュ終点で衝撃波（攻撃力の${pct(v)}）` },
        // --- リスキー・尖った効果（強い代わりに、はっきりした代償がある）。mods が「実際にかかる効果」の一覧 ---
        { id: 'rk_glass',   kind: 'risk', risk: true, key: 'rk_glass',   name: '脆き砲台',   range: [0.40, 0.80], mods: v => ({ atkPct: v, hpHalf: 1 }),          desc: v => `⚠ 最大HPの上限が50%で固定／攻撃力 +${pct(v)}` },
        { id: 'rk_blood',   kind: 'risk', risk: true, key: 'rk_blood',   name: '血の契約',   range: [0.30, 0.60], mods: v => ({ atkPct: v, selfBleed: 0.015 }),   desc: v => `⚠ 毎秒 最大HPの1.5%を失う（HP1で止まる）／攻撃力 +${pct(v)}` },
        { id: 'rk_reckless',kind: 'risk', risk: true, key: 'rk_reckless',name: '無防備',     range: [0.30, 0.55], mods: v => ({ atkPct: v, dmgTaken: 0.4 }),      desc: v => `⚠ 被ダメージ +40%／攻撃力 +${pct(v)}` },
        { id: 'rk_berserk', kind: 'risk', risk: true, key: 'rk_berserk', name: '狂戦士',     range: [0.50, 1.00], mods: v => ({ berserk: v }),                    desc: v => `⚠ HPが50%を超えていると攻撃力 -25%／HP50%以下で攻撃力 +${pct(v)}` },
        { id: 'rk_noheal',  kind: 'risk', risk: true, key: 'rk_noheal',  name: '渇望',       range: [0.40, 0.80], mods: v => ({ atkPct: v, noHeal: 1 }),          desc: v => `⚠ HPがいっさい回復しない／攻撃力 +${pct(v)}` },
        { id: 'rk_lone',    kind: 'risk', risk: true, key: 'rk_lone',    name: '孤高',       range: [0.35, 0.70], mods: v => ({ loneWolf: v }),                   desc: v => `⚠ 仲間がいると攻撃力 -30%／ソロだと攻撃力 +${pct(v)}` },
        { id: 'rk_frail',   kind: 'risk', risk: true, key: 'rk_frail',   name: '紙の速さ',   range: [0.25, 0.50], mods: v => ({ aspd: v, hpPct: -0.3 }),          desc: v => `⚠ 最大HP -30%／攻撃速度 +${pct(v)}` },
        { id: 'rk_skill',   kind: 'risk', risk: true, key: 'rk_skill',   name: '魔力暴走',   range: [0.40, 0.90], mods: v => ({ skillPct: v, skillCdUp: 0.6 }),   desc: v => `⚠ スキルのクールダウン +60%／スキルの威力 +${pct(v)}` },
        { id: 'rk_lamp',    kind: 'risk', risk: true, key: 'rk_lamp',    name: '命の灯火',   range: [0.30, 0.60], mods: v => ({ hpPct: v, atkPct: -0.3 }),        desc: v => `⚠ 攻撃力 -30%／最大HP +${pct(v)}` },
        { id: 'rk_still',   kind: 'risk', risk: true, key: 'rk_still',   name: '不動',       range: [0.30, 0.60], mods: v => ({ atkPct: v, noDash: 1 }),          desc: v => `⚠ ダッシュが使えない／攻撃力 +${pct(v)}` },
        { id: 'rk_titan',   kind: 'risk', risk: true, key: 'rk_titan',   name: '鈍重の巨人', range: [0.35, 0.70], mods: v => ({ atkPct: v, moveSpd: -0.35 }),     desc: v => `⚠ 移動速度 -35%／攻撃力 +${pct(v)}` },
        { id: 'rk_onehit',  kind: 'risk', risk: true, key: 'rk_onehit',  name: '一撃必殺',   range: [0.80, 1.60], mods: v => ({ atkPct: v, aspd: -0.4 }),         desc: v => `⚠ 攻撃速度 -40%／攻撃力 +${pct(v)}` },
        { id: 'rk_edge',    kind: 'risk', risk: true, key: 'rk_edge',    name: '諸刃',       range: [0.20, 0.40], mods: v => ({ critRate: v, nonCritDown: 0.3 }), desc: v => `⚠ クリティカルでない攻撃のダメージ -30%／クリティカル率 +${pct(v)}` },
        { id: 'rk_drain',   kind: 'risk', risk: true, key: 'rk_drain',   name: '消耗',       range: [0.30, 0.60], mods: v => ({ atkPct: v, energyUp: -0.5 }),     desc: v => `⚠ クイズで得るエネルギー -50%／攻撃力 +${pct(v)}` },
        { id: 'rk_vamp',    kind: 'risk', risk: true, key: 'rk_vamp',    name: '呪われた吸血', range: [0.06, 0.12], mods: v => ({ lifesteal: v, dmgTaken: 0.25 }), desc: v => `⚠ 被ダメージ +25%／与ダメージの${pct(v)}をHP回復` },
        // ===== 追加の効果（オリジナル武器の素材で付きやすさが変わる。組み合わせ型は、複数のステータスがまとめて上がる）=====
        { id: 'hy_rush',    kind: 'stat', key: 'hy_rush',    name: '猛進',       range: [0.06, 0.12], mods: v => ({ atkPct: v * 0.7, moveSpd: v * 0.6 }),                 desc: v => `攻撃力 +${pct(v * 0.7)}／移動速度 +${pct(v * 0.6)}` },
        { id: 'hy_sniper',  kind: 'stat', key: 'hy_sniper',  name: '狙撃手',     range: [0.06, 0.12], mods: v => ({ critRate: v * 0.5, critDmg: v * 2.2, rangePct: v * 0.8 }), desc: v => `クリティカル率 +${pct(v * 0.5)}／クリティカルダメージ +${pct(v * 2.2)}／攻撃範囲 +${pct(v * 0.8)}` },
        { id: 'hy_bulwark', kind: 'stat', key: 'hy_bulwark', name: '城壁',       range: [0.06, 0.12], mods: v => ({ defPct: v * 1.1, dr: v * 0.5 }),                       desc: v => `防御力 +${pct(v * 1.1)}／被ダメージ -${pct(v * 0.5)}` },
        { id: 'hy_vital',   kind: 'stat', key: 'hy_vital',   name: '不屈の肉体', range: [0.06, 0.12], mods: v => ({ hpPct: v * 1.2, regen: v * 0.05 }),                    desc: v => `最大HP +${pct(v * 1.2)}／毎秒 最大HPの${(v * 5).toFixed(1)}%回復` },
        { id: 'hy_scholar', kind: 'stat', key: 'hy_scholar', name: '学者の瞳',   range: [0.08, 0.16], mods: v => ({ energyUp: v * 1.6, expPct: v * 1.0 }),                 desc: v => `エネルギー獲得 +${pct(v * 1.6)}／経験値 +${pct(v)}` },
        { id: 'hy_hunter',  kind: 'stat', key: 'hy_hunter',  name: '大物狩り',   range: [0.08, 0.16], mods: v => ({ dmgBoss: v * 1.3, dropPct: v * 0.7 }),                 desc: v => `ボスへのダメージ +${pct(v * 1.3)}／装備ドロップ率 +${pct(v * 0.7)}` },
        { id: 'hy_swarm',   kind: 'stat', key: 'hy_swarm',   name: '掃討',       range: [0.08, 0.16], mods: v => ({ dmgMob: v * 1.2, aoePct: v * 1.2 }),                   desc: v => `ボス以外へのダメージ +${pct(v * 1.2)}／爆発・範囲 +${pct(v * 1.2)}` },
        { id: 'hy_phantom', kind: 'stat', key: 'hy_phantom', name: '幻影',       range: [0.04, 0.08], mods: v => ({ dodge: v * 0.9, iframe: v * 2.5, moveSpd: v * 0.8 }),  desc: v => `回避率 +${pct(v * 0.9)}／被弾後の無敵 +${(v * 2.5).toFixed(2)}秒／移動速度 +${pct(v * 0.8)}` },
        { id: 'hy_duelist', kind: 'stat', key: 'hy_duelist', name: '決闘者',     range: [0.10, 0.20], mods: v => ({ dmgFull: v * 1.3, critRate: v * 0.3 }),                desc: v => `HP満タンの敵へのダメージ +${pct(v * 1.3)}／クリティカル率 +${pct(v * 0.3)}` },
        { id: 'hy_reaper',  kind: 'stat', key: 'hy_reaper',  name: '死神の鎌',   range: [0.10, 0.20], mods: v => ({ dmgLow: v * 1.3, lifesteal: v * 0.2 }),                desc: v => `HP30%以下の敵へのダメージ +${pct(v * 1.3)}／与ダメージの${pct(v * 0.2)}を回復` },
        { id: 'hy_gale',    kind: 'stat', key: 'hy_gale',    name: '疾風',       range: [0.05, 0.10], mods: v => ({ aspd: v * 0.9, moveSpd: v * 0.9 }),                    desc: v => `攻撃速度 +${pct(v * 0.9)}／移動速度 +${pct(v * 0.9)}` },
        { id: 'hy_titan',   kind: 'stat', key: 'hy_titan',   name: '巨躯',       range: [0.06, 0.12], mods: v => ({ hpPct: v * 1.0, defPct: v * 0.8, knock: v * 1.5 }),    desc: v => `最大HP +${pct(v)}／防御力 +${pct(v * 0.8)}／ノックバック +${pct(v * 1.5)}` },
        { id: 'hy_blaze',   kind: 'stat', key: 'hy_blaze',   name: '烈火の心',   range: [0.06, 0.12], mods: v => ({ atkPct: v * 0.8, aspd: v * 0.5, aoePct: v * 0.8 }),    desc: v => `攻撃力 +${pct(v * 0.8)}／攻撃速度 +${pct(v * 0.5)}／爆発・範囲 +${pct(v * 0.8)}` },
        { id: 'hy_glacier', kind: 'stat', key: 'hy_glacier', name: '氷河の守り', range: [0.06, 0.12], mods: v => ({ defPct: v * 0.9, dr: v * 0.45, regen: v * 0.04 }),    desc: v => `防御力 +${pct(v * 0.9)}／被ダメージ -${pct(v * 0.45)}／毎秒 最大HPの${(v * 4).toFixed(1)}%回復` },
        { id: 'hy_storm',   kind: 'stat', key: 'hy_storm',   name: '嵐の申し子', range: [0.05, 0.10], mods: v => ({ aspd: v * 0.7, critRate: v * 0.4, dashCdr: v * 1.2 }), desc: v => `攻撃速度 +${pct(v * 0.7)}／クリティカル率 +${pct(v * 0.4)}／ダッシュ待機 -${pct(v * 1.2)}` },
        { id: 'hy_venom',   kind: 'stat', key: 'hy_venom',   name: '蝕む刃',     range: [0.06, 0.12], mods: v => ({ atkPct: v * 0.6, critDmg: v * 1.4, lifesteal: v * 0.15 }), desc: v => `攻撃力 +${pct(v * 0.6)}／クリティカルダメージ +${pct(v * 1.4)}／与ダメージの${pct(v * 0.15)}を回復` },
        { id: 'hy_holy',    kind: 'stat', key: 'hy_holy',    name: '聖なる加護', range: [0.06, 0.12], mods: v => ({ hpPct: v * 0.8, regen: v * 0.06, dr: v * 0.35 }),      desc: v => `最大HP +${pct(v * 0.8)}／毎秒 最大HPの${(v * 6).toFixed(1)}%回復／被ダメージ -${pct(v * 0.35)}` },
        { id: 'hy_shadow',  kind: 'stat', key: 'hy_shadow',  name: '影の刃',     range: [0.06, 0.12], mods: v => ({ critRate: v * 0.5, dmgFull: v * 0.9, moveSpd: v * 0.4 }), desc: v => `クリティカル率 +${pct(v * 0.5)}／HP満タンの敵へのダメージ +${pct(v * 0.9)}／移動速度 +${pct(v * 0.4)}` },
        { id: 'hy_fortune', kind: 'stat', key: 'hy_fortune', name: '福の神',     range: [0.08, 0.16], mods: v => ({ goldPct: v * 1.2, dropPct: v * 0.8, rarePct: v * 0.5 }), desc: v => `コイン +${pct(v * 1.2)}／装備ドロップ +${pct(v * 0.8)}／高レア度 +${pct(v * 0.5)}` },
        { id: 'hy_mage',    kind: 'stat', key: 'hy_mage',    name: '賢者の杖',   range: [0.08, 0.16], mods: v => ({ skillPct: v * 0.9, energyUp: v * 0.9 }),              desc: v => `スキルの威力 +${pct(v * 0.9)}／エネルギー獲得 +${pct(v * 0.9)}` },
        { id: 'hy_pierce',  kind: 'stat', key: 'hy_pierce',  name: '穿つもの',   range: [0.06, 0.12], mods: v => ({ rangePct: v * 1.0, dmgBoss: v * 0.8, critDmg: v * 1.0 }), desc: v => `攻撃範囲 +${pct(v)}／ボスへのダメージ +${pct(v * 0.8)}／クリティカルダメージ +${pct(v)}` },
        { id: 'hy_thorn',   kind: 'stat', key: 'hy_thorn',   name: '茨の鎧',     range: [0.10, 0.20], mods: v => ({ thorns: v * 1.6, defPct: v * 0.5 }),                   desc: v => `被弾時に攻撃力の${pct(v * 1.6)}を反射／防御力 +${pct(v * 0.5)}` },
        { id: 'hy_wind',    kind: 'stat', key: 'hy_wind',    name: '追い風',     range: [0.06, 0.12], mods: v => ({ moveSpd: v * 1.0, dashCdr: v * 1.4, dodge: v * 0.3 }), desc: v => `移動速度 +${pct(v)}／ダッシュ待機 -${pct(v * 1.4)}／回避率 +${pct(v * 0.3)}` },
        { id: 'hy_giant',   kind: 'stat', key: 'hy_giant',   name: '巨人の剛腕', range: [0.06, 0.12], mods: v => ({ atkPct: v * 0.9, knock: v * 2.0, dmgBoss: v * 0.5 }),  desc: v => `攻撃力 +${pct(v * 0.9)}／ノックバック +${pct(v * 2)}／ボスへのダメージ +${pct(v * 0.5)}` },
        // --- 新しい発動(proc)系（practice.js で処理）---
        { id: 'splash',     kind: 'proc', on: 'hit',  key: 'splash',    name: '飛沫',       range: [0.10, 0.22], desc: v => `命中時${pct(v)}で、当てた敵の周囲に小さな爆発` },
        { id: 'echo',       kind: 'proc', on: 'hit',  key: 'echo',      name: '残響',       range: [0.10, 0.22], desc: v => `命中時${pct(v)}で、少し遅れてもう一度命中する` },
        { id: 'toxcloud',   kind: 'proc', on: 'hit',  key: 'toxcloud',  name: '毒霧',       range: [0.08, 0.18], desc: v => `命中時${pct(v)}で、周囲の敵もまとめて毒にする` },
        { id: 'ignite2',    kind: 'proc', on: 'hit',  key: 'ignite2',   name: '焦熱の傷',   range: [0.08, 0.18], desc: v => `命中時${pct(v)}で、燃やしながら出血させる` },
        { id: 'vacuum',     kind: 'proc', on: 'hit',  key: 'vacuum',    name: '引力',       range: [0.08, 0.16], desc: v => `命中時${pct(v)}で、近くの敵を引き寄せる` },
        { id: 'leech',      kind: 'proc', on: 'hit',  key: 'leech',     name: '生命吸収',   range: [0.08, 0.18], desc: v => `命中時${pct(v)}で、最大HPの1%回復` },
        { id: 'crit_heal',  kind: 'proc', on: 'crit', key: 'critHeal',  name: '会心の癒し', range: [0.10, 0.25], desc: v => `クリティカル時${pct(v)}で、最大HPの2%回復` },
        { id: 'kill_nova',  kind: 'proc', on: 'kill', key: 'killNova',  name: '終焉の波',   range: [0.10, 0.22], desc: v => `敵撃破時${pct(v)}で、広範囲の大爆発` },
        { id: 'kill_guard', kind: 'proc', on: 'kill', key: 'killGuard', name: '勝者の守り', range: [0.08, 0.18], desc: v => `敵撃破時${pct(v)}でバリア（次の被ダメージ無効）` },
        { id: 'hurt_heal',  kind: 'proc', on: 'hurt', key: 'hurtHeal',  name: '逆境の癒し', range: [0.15, 0.30], desc: v => `被弾時${pct(v)}で、最大HPの3%回復` },
        { id: 'hurt_haste', kind: 'proc', on: 'hurt', key: 'hurtHaste', name: '怒りの加速', range: [0.15, 0.30], desc: v => `被弾時${pct(v)}で、移動・攻撃が2秒加速` },
        { id: 'hurt_frost', kind: 'proc', on: 'hurt', key: 'hurtFrost', name: '霜の返し',   range: [0.15, 0.30], desc: v => `被弾時${pct(v)}で、周囲の敵を凍らせる` },
        // --- 新しいリスキー・尖った効果 ---
        { id: 'rk_pact',    kind: 'risk', risk: true, key: 'rk_pact',    name: '悪魔の契約', range: [0.40, 0.80], mods: v => ({ atkPct: v, dmgTaken: 0.3, noHeal: 1 }),              desc: v => `⚠ 被ダメージ +30%／HPがいっさい回復しない／攻撃力 +${pct(v)}` },
        { id: 'rk_hasty',   kind: 'risk', risk: true, key: 'rk_hasty',   name: '短気',       range: [0.20, 0.45], mods: v => ({ aspd: v, atkPct: -0.2 }),                           desc: v => `⚠ 攻撃力 -20%／攻撃速度 +${pct(v)}` },
        { id: 'rk_fast',    kind: 'risk', risk: true, key: 'rk_fast',    name: '加速の代償', range: [0.25, 0.50], mods: v => ({ moveSpd: v, hpPct: -0.25 }),                        desc: v => `⚠ 最大HP -25%／移動速度 +${pct(v)}` },
        { id: 'rk_sage',    kind: 'risk', risk: true, key: 'rk_sage',    name: '賢者の孤独', range: [0.30, 0.60], mods: v => ({ skillPct: v, atkPct: -0.35 }),                      desc: v => `⚠ 攻撃力 -35%／スキルの威力 +${pct(v)}` },
        { id: 'rk_stone',   kind: 'risk', risk: true, key: 'rk_stone',   name: '石の肌',     range: [0.20, 0.40], mods: v => ({ defPct: v * 1.5, dr: v * 0.4, moveSpd: -0.25 }),   desc: v => `⚠ 移動速度 -25%／防御力 +${pct(v * 1.5)}／被ダメージ -${pct(v * 0.4)}` },
        { id: 'rk_wager',   kind: 'risk', risk: true, key: 'rk_wager',   name: '大博打',     range: [0.40, 0.90], mods: v => ({ critRate: v * 0.5, critDmg: v * 1.5, nonCritDown: 0.45 }), desc: v => `⚠ クリティカルでない攻撃のダメージ -45%／クリティカル率 +${pct(v * 0.5)}／クリティカルダメージ +${pct(v * 1.5)}` }
    ];

    // ---------- 追加能力（変換・条件つきダメージ・命中時効果・リロード）----------
    const hsAdd = (id, key, name, a, b, desc, extra) => EFFECTS.push(Object.assign({ id: id, kind: 'stat', key: key, name: name, range: [a, b], desc: desc }, extra || {}));
    [['fire', '炎'], ['water', '水'], ['wind', '風'], ['earth', '土'], ['thunder', '雷']].forEach(([el, n]) => {
        hsAdd('cv_' + el, 'conv:' + el, n + '化', 0.20, 0.45, v => `物理ダメージの${pct(Math.min(1, v))}を${n}に変換（変換分は1.2倍）`);
        hsAdd('gn_' + el, 'gain:' + el, n + 'の追撃', 0.06, 0.14, v => `物理ダメージの${pct(v)}を${n}ダメージとして追加`);
    });
    hsAdd('to_phys', 'toPhys', '属性の物質化', 0.20, 0.40, v => `武器の属性を失うかわりに、物理ダメージ +${pct(v)}（属性のある武器で発動）`);
    [['near', '接近戦', '近くの敵'], ['far', '狙撃手', '離れた敵'], ['lowme', '背水', '自分のHPが35%以下のとき'], ['fullme', '万全', '自分のHPが満タンのとき'],
     ['still', '不動', '立ち止まっているとき'], ['moving', '疾走', '移動しているとき'], ['burn', '火刑', '燃えている敵'], ['poison', '腐食', '毒の敵'],
     ['bleed', '傷口狙い', '出血中の敵'], ['slow', '追い打ち', '減速中の敵'], ['stun', '無慈悲', 'スタン中の敵']].forEach(([k, n, t]) =>
        hsAdd('if_' + k, 'if:' + k, n, 0.12, 0.28, v => `${t}へのダメージ +${pct(v)}`));
    [['bleed', '裂傷', '出血'], ['burn', '着火', '燃焼'], ['poison', '毒塗り', '毒'], ['slow', '足止め', '減速'], ['weaken', '威圧', '弱体化'], ['curse', '呪詛', '呪い']].forEach(([k, n, t]) =>
        hsAdd('on_' + k, 'on:' + k, n, 0.08, 0.20, v => `命中時${pct(v)}で${t}を与える`));
    hsAdd('lucky', 'lucky', '幸運の一撃', 0.05, 0.12, v => `${pct(v)}でダメージが2倍`);
    hsAdd('fifth', 'fifth', '五連の極み', 0.40, 0.90, v => `5回目の命中ごとにダメージ +${pct(v)}`);
    hsAdd('gamble', 'gamble', '乱高下', 0.30, 0.60, v => `ダメージが -${pct(v / 2)}〜+${pct(v)} の間でばらつく`);
    hsAdd('e_gain', 'eOnHit', '気力吸収', 0.6, 1.4, v => `命中時エネルギー +${v.toFixed(1)}`);
    hsAdd('mag_up', 'magUp', '大容量', 2, 4, v => `弾数 +${Math.round(v)}`, { int: true, ranged: true });
    hsAdd('rl_fast', 'reloadFast', '早業装填', 0.10, 0.25, v => `リロード時間 -${pct(Math.min(0.6, v))}`, { ranged: true });
    hsAdd('last_shot', 'lastShot', '最後の一発', 0.30, 0.70, v => `弾の残りが2発以下のときダメージ +${pct(v)}`, { ranged: true });

    // ---------- 組み合わせ能力（条件×効果・周期・連鎖・爆発）。wide の印は抽選で別枠にする ----------
    const wide = { wide: true };
    const CONDS = [['near', '接近', '近くの敵への命中時'], ['far', '遠当て', '離れた敵への命中時'], ['lowme', '背水', '自分のHP35%以下で'], ['fullme', '万全', '自分のHP満タンで'],
        ['still', '不動', '立ち止まって'], ['moving', '疾走', '移動しながら'], ['burn', '火刑', '燃えている敵に'], ['poison', '腐食', '毒の敵に'], ['bleed', '血追い', '出血中の敵に'],
        ['slow', '追い打ち', '減速中の敵に'], ['stun', '無慈悲', 'スタン中の敵に'], ['curse', '呪縛', '呪われた敵に'], ['boss', '王殺し', 'ボスに'], ['mob', '掃討', 'ボス以外に'],
        ['lowfoe', '介錯', 'HP30%以下の敵に'], ['fullfoe', '初撃', 'HP満タンの敵に'], ['crowd', '乱戦', '周りに敵が3体以上いるとき'], ['duel', '決闘', '周りの敵が1体だけのとき'],
        ['lowen', '枯渇', 'エネルギー30%以下で'], ['highen', '充溢', 'エネルギー80%以上で'], ['dashed', '韋駄天', 'ステップ後2秒以内に'], ['hurt', '逆襲', '被弾後3秒以内に'],
        ['calm', '明鏡', '5秒間被弾していないとき'], ['opening', '電撃戦', '戦闘開始から30秒間']];
    const REWARDS = [['dmg', 'の猛撃', 0.10, 0.24, v => `ダメージ +${pct(v)}`], ['crit', 'の眼', 0.06, 0.15, v => `${pct(v)}で会心（1.6倍）`],
        ['cdmg', 'の牙', 0.20, 0.45, v => `会心ダメージ +${pct(v)}`], ['en', 'の泉', 0.5, 1.2, v => `命中でエネルギー +${v.toFixed(1)}`],
        ['stun', 'の鉄槌', 0.03, 0.08, v => `${pct(v)}でスタン（ボス以外）`], ['guard', 'の盾', 0.05, 0.12, v => `命中の${pct(v)}で1.5秒守りが固くなる`], ['push', 'の波動', 0.4, 1.0, v => `ノックバック +${pct(v)}`]];
    CONDS.forEach(([c, cn, ct]) => REWARDS.forEach(([r, rn, a, b, d]) => hsAdd('c_' + c + '_' + r, 'c:' + c + ':' + r, cn + rn, a, b, v => `${ct}、${d(v)}`, wide)));
    [[3, '三拍子'], [7, '七星'], [10, '十全']].forEach(([n, nm]) => [['dmg', '撃', n * 0.08, n * 0.14, v => `ダメージ +${pct(v)}`], ['boom', '爆', n * 0.10, n * 0.18, v => `周囲に${pct(v)}の爆発`],
        ['stun', '縛', 0.3, 0.7, v => `${pct(v)}でスタン`], ['en', '気', n * 0.8, n * 1.4, v => `エネルギー +${v.toFixed(1)}`]].forEach(([r, rn, a, b, d]) =>
        hsAdd('n_' + n + '_' + r, 'n:' + n + ':' + r, nm + 'の' + rn, a, b, v => `${n}回目の命中ごとに、${d(v)}`, wide)));
    [['fire', '炎'], ['water', '水'], ['wind', '風'], ['earth', '土'], ['thunder', '雷']].forEach(([el, n]) => {
        hsAdd('nova_' + el, 'nova:' + el, n + '爆', 0.05, 0.12, v => `命中時${pct(v)}で${n}の爆発（周囲に50%）`, wide);
        hsAdd('chain_' + el, 'chain:' + el, n + '連鎖', 0.08, 0.20, v => `命中時${pct(v)}で${n}が近くの敵2体へ連鎖（40%）`, wide);
    });
    const SICK = [['burn', '燃焼'], ['poison', '毒'], ['bleed', '出血'], ['slow', '減速'], ['stun', 'スタン'], ['curse', '呪い']];
    SICK.forEach(([x, xn]) => SICK.slice(0, 4).filter(p => p[0] !== x).forEach(([y, yn]) =>
        hsAdd('x_' + x + '_' + y, 'x:' + x + ':' + y, xn + 'から' + yn, 0.15, 0.35, v => `${xn}の敵に命中時${pct(v)}で${yn}も与える`, wide)));
    const EFFECT_BY_ID = {};
    EFFECTS.forEach(e => { EFFECT_BY_ID[e.id] = e; });

    function takeFx(pool) { const e = pickFx(pool); pool.splice(pool.indexOf(e), 1); return e; }
    // 効果の候補から1つ選ぶ。リスキーな効果は出にくい（約12%）
    function pickFx(pool) {
        const risky = pool.filter(e => e.risk), safe = pool.filter(e => !e.risk);
        const useRisk = risky.length && (!safe.length || Math.random() < 0.12), src = useRisk ? risky : safe;
        // 新しい組み合わせ能力は数が多いので、抽選を半々に分ける（元からある能力が出なくならないように）
        const a = src.filter(e => !e.wide), b = src.filter(e => e.wide), list = b.length && (!a.length || Math.random() < 0.5) ? b : a;
        return list[Math.floor(Math.random() * list.length)];
    }
    // ---------- 乱数ユーティリティ ----------
    const rnd = (a, b) => a + Math.random() * (b - a);
    const rint = (a, b) => Math.floor(rnd(a, b + 1));
    const pick = arr => arr[Math.floor(Math.random() * arr.length)];
    const uid = () => 'hw_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 8);

    function pickRarity(luckBonus, minRarity, ilvl) {
        const minIdx = Math.max(0, RARITY_ORDER.indexOf(minRarity || 'normal'));
        const lb = 1 + (luckBonus || 0);
        let total = 0;
        const ws = RARITY_ORDER.map((k, i) => {
            if (i < minIdx) return 0;
            if (k === 'legendary' && (ilvl || 1) < LEGENDARY_MIN_ILVL) return 0;   // 序盤のステージではレジェンドは出ない
            // luckBonus はレア側の重みだけを伸ばす
            const w = RARITIES[k].weight * (i >= 2 ? (k === 'legendary' ? Math.sqrt(lb) : lb) : 1);   // レジェンドは運の補正も半分だけ
            total += w; return w;
        });
        let r = Math.random() * total;
        for (let i = 0; i < ws.length; i++) { r -= ws[i]; if (r <= 0) return RARITY_ORDER[i]; }
        return RARITY_ORDER[minIdx];
    }

    // 武器ベースの階級(tier)から、％の基礎値（3〜25％）を決める。レア度の倍率をかけると最大50％になる
    const MAX_TIER = BASES.reduce((m, b) => Math.max(m, b.tier || 1), 1);
    function basePct(base) {
        const t = Math.max(0, Math.min(1, ((base.tier || 1) - 1) / Math.max(1, MAX_TIER - 1)));
        return 0.03 + 0.22 * t;
    }
    function pctFor(base, rarityKey) {
        return Math.min(PCT_CAP, basePct(base) * RARITIES[rarityKey].pctMul);
    }

    // ---------- 武器生成 ----------
    // opts: { ilvl, baseIds:[...], luck, minRarity, forceRarity }
    function roll(opts) {
        opts = opts || {};
        const ilvl = Math.max(1, opts.ilvl || 1);
        const pool = (opts.baseIds && opts.baseIds.length ? opts.baseIds.map(id => BASE_BY_ID[id]).filter(Boolean) : BASES);
        const base = pick(pool);
        const rarityKey = opts.forceRarity || pickRarity(opts.luck, opts.minRarity, ilvl);
        const rar = RARITIES[rarityKey];
        const pct = Math.round(Math.min(PCT_CAP, pctFor(base, rarityKey) * rnd(0.95, 1.05)) * 10000) / 10000;
        const dmg = dmgFromPct(pct);
        const sockets = rint(rar.sockets[0], rar.sockets[1]);
        const nFx = rint(rar.fx[0], rar.fx[1]);

        const kind = TYPES[base.type] && TYPES[base.type].kind;
        const fxPool = EFFECTS.filter(e => !e.ranged || kind === 'proj' || kind === 'lasers');      // 弾の能力は遠距離武器だけ
        const effects = [];
        for (let i = 0; i < nFx && fxPool.length; i++) {
            const e = takeFx(fxPool);
            effects.push(rollEffect(e, ilvl, rarityKey));
        }
        const w = {
            id: uid(),
            baseId: base.id,
            type: base.type,
            rarity: rarityKey,
            prefix: pick(rar.prefixes),
            baseName: base.name,
            ilvl: ilvl,
            pct: pct,
            dmg: dmg,
            effects: effects,
            sockets: sockets,
            orbs: new Array(sockets).fill(null),
            source: opts.source || null,
            createdAt: Date.now()
        };
        if (window.SBElem) { const el = SBElem.rollElems(); if (el.length) w.elems = el; }   // 属性（半分は無属性。まれに2属性）
        w.name = displayName(w);
        return w;
    }

    function rollEffect(e, ilvl, rarityKey) {
        const idx = rIdx(rarityKey);
        const scale = (1 + idx * 0.22) * (1 + Math.min(ilvl, 20) * 0.025);
        let v = rnd(e.range[0], e.range[1]) * scale;
        if (e.int) v = Math.max(1, Math.round(rnd(e.range[0], e.range[1]) * (idx >= 3 ? 2 : 1)));
        else v = Math.round(v * 1000) / 1000;
        if (e.kind === 'proc' || e.key === 'critRate' || e.key === 'dodge') v = Math.min(v, e.kind === 'proc' ? 0.85 : 0.5);
        if (e.risk) v = Math.min(v, Math.round(e.range[1] * 2.2 * 1000) / 1000);
        return { id: e.id, v: v };
    }

    function displayName(w) {
        return (w.prefix ? w.prefix + '＋' : '') + w.baseName + ((w.plus | 0) > 0 ? '+' + (w.plus | 0) : '');
    }

    function describeEffect(fx) {
        const e = EFFECT_BY_ID[fx.id];
        return e ? e.desc(fx.v) : fx.id;
    }

    // ---------- オーブ → 武器効果への変換 ----------
    // オーブは既存システム（weapons.js）の {tier, statType, bonus, affixes, uniqueAbility}
    const ORB_STAT_MAP = {
        atk:    { key: 'atkPct',  label: '攻撃力' },
        def:    { key: 'defPct',  label: '防御力' },
        speed:  { key: 'moveSpd', label: '移動速度' },
        maxHp:  { key: 'hpPct',   label: '最大HP' },
        special:{ key: 'aoePct',  label: '範囲効果' }
    };
    // ユニーク能力（Tier4）→ アクション戦闘での効果。説明文どおりの挙動になるよう、1つずつ実装してある
    //  stat : 数値ステータスとして加算 / proc : 命中時の発動効果 / flag : stage.js が直接見て特別な処理をする能力
    //  （flag の中身は stage.js の AB('...') を探すと見つかる）
    const ORB_ABILITY_MAP = {
        life_drain:      { stat: 'lifesteal', v: 0.20 },                 // 与えたダメージの20%を回復（1回の命中で最大HPの6%まで）
        overwhelming_growth: { flag: true },                              // 勉強タイマーのステータス上昇が2倍（stats.js）
        re_miserable:    { flag: true },                                  // 敵の全ステータス0.8倍（与ダメ×1.25・被ダメ×0.8）
        penetration:     { stat: 'pierce', v: 1, flag: true },            // 防御を半分無視（ボス・精鋭に+15%）＋弾が貫通
        iron_wall:       { stat: 'dr', v: 0.50 },                         // 受けるダメージ50%カット
        sure_hit:        { stat: 'rangePct', v: 0.15 },                   // 必中：攻撃の範囲・当たり判定が広がる
        critical_hit:    { stat: 'critRate', v: 0.25 },                   // クリティカル率が30%に（通常5%）
        guts:            { flag: true },                                  // 根性：致死ダメージをHP1で耐える(45秒に1回)・HP1で攻撃力3倍
        dual_weapon:     { flag: true },                                  // 3回に1回、もう一つの武器で追撃（攻撃力70%）
        berserker_state: { stat: 'rageAtk', v: 0.30 },                    // 大器晩成：HP50%以下で攻撃力1.3倍
        focus_strike:    { stat: 'critDmg', v: 0.70 },                    // クリティカル倍率 2.2倍（通常1.5倍）
        swift_wind:      { stat: 'moveSpd', v: 0.25 },                    // 疾風：素早さ1.25倍
        thorn_armor:     { flag: true },                                  // 受けたダメージの15%を近くの敵へ反射
        venomous_strike: { proc: 'poison', v: 1.0 },                      // 命中時、必ず毒
        blazing_strike:  { proc: 'burn',   v: 1.0 },                      // 命中時、必ず火傷
        afterimage:      { stat: 'dodge', v: 0.15 },                      // 回避率+15%
        awakening:       { stat: 'skillPct', v: 0.33 },                   // 覚醒：スキル（必殺技）のダメージ1.5→2.0倍
        first_strike:    { flag: true },                                  // 会心の初撃：戦闘の最初の攻撃は必ずクリティカル
        natural_healing: { stat: 'regen', v: 0.01 },                      // 自然治癒：毎秒、最大HPの1%（3秒で約3%）
        iron_will:       { flag: true },                                  // 不動の心：スタンなどの状態異常を50%無効化
        // ティア5
        god_slayer:      { stat: 'dmgBoss',   v: 0.40 },
        absolute_barrier:{ proc: 'hurtShield', v: 0.45 },
        overlord_presence:{ stat: 'dmgMob',   v: 0.35 },
        phoenix_blessing:{ proc: 'killHeal',  v: 0.08 },
        apex_wisdom:     { stat: 'energyUp',  v: 0.50 }
    };

    function orbToEffects(orb) {
        const out = { stats: {}, procs: [], lines: [], flags: {} };
        if (!orb) return out;
        const add = (key, v) => { out.stats[key] = (out.stats[key] || 0) + v; };
        const m = ORB_STAT_MAP[orb.statType];
        if (m) { add(m.key, orb.bonus); out.lines.push(`${m.label} +${Math.round(orb.bonus * 100)}%`); }
        (orb.affixes || []).forEach(a => {
            const am = a && ORB_STAT_MAP[a.statType];
            if (am) { add(am.key, a.bonus); out.lines.push(`${am.label} +${Math.round(a.bonus * 100)}%`); }
        });
        const ua = orb.uniqueAbility;
        if (ua) {
            const am = ORB_ABILITY_MAP[ua.key];
            if (am) {
                if (am.stat) add(am.stat, am.v);
                if (am.proc) out.procs.push({ key: am.proc, v: am.v });
                if (am.flag) out.flags[ua.key] = true;
            } else add('atkPct', orb.tier === 'tier5' ? 0.2 : 0.1);   // 想定外の能力（将来の追加分）は汎用ボーナス
            out.lines.push('★ ' + (ua.name || ua.key));
        }
        return out;
    }

    // ---------- 集計（戦闘用ステータス）----------
    // 武器本体のdmg・武器種・特殊効果・ソケットのオーブを全部まとめる
    function aggregate(w) {
        const agg = { stats: {}, procs: [], flags: {} };
        if (!w) return agg;
        const addStat = (k, v) => { agg.stats[k] = (agg.stats[k] || 0) + v; };
        if (w.elems && w.elems.length && window.SBElem) { const ss = SBElem.styleStats(w.elems); Object.keys(ss).forEach(k => addStat(k, ss[k])); agg.elems = w.elems.slice(); }   // 属性ごとのバトルスタイル
        (w.effects || []).forEach(fx => {
            const e = EFFECT_BY_ID[fx.id];
            if (!e) return;
            if (e.mods) { const m = e.mods(fx.v); Object.keys(m).forEach(k => addStat(k, m[k])); }
            else if (e.kind === 'stat') addStat(e.key, fx.v);
            else agg.procs.push({ key: e.key, on: e.on, v: fx.v });
        });
        (w.orbs || []).forEach(orb => {
            if (!orb) return;
            const oe = orbToEffects(orb);
            Object.keys(oe.flags).forEach(k => { agg.flags[k] = true; });
            Object.keys(oe.stats).forEach(k => addStat(k, oe.stats[k]));
            oe.procs.forEach(p => {
                const e = EFFECTS.find(x => x.key === p.key);
                agg.procs.push({ key: p.key, on: e ? e.on : 'hit', v: p.v });
            });
        });
        return agg;
    }

    const RCOL = {};
    function rarityOf(w) {
        const r = RARITIES[(w && w.rarity) || 'normal'] || RARITIES.normal;
        if (w && w.mcolor) { return RCOL[w.mcolor] || (RCOL[w.mcolor] = Object.assign({}, r, { color: w.mcolor })); }      // 神話は、武器ごとの色
        return r;
    }

    // ---------- 保存 / 読み込み（localStorage "sbHack"）----------
    const KEY = 'sbHack';
    function load() {
        let d = null;
        try { d = JSON.parse(localStorage.getItem(KEY) || 'null'); } catch (e) { d = null; }
        if (!d || typeof d !== 'object') d = {};
        // 別のキャラクター（キャラ削除→再作成など）に前のキャラの武器が残らないよう、持ち主IDを確認する
        const pid = currentPlayerId();
        if (d.owner && pid && String(d.owner) !== pid) d = {};
        if (pid && !d.owner) { d.owner = pid; }
        if (!Array.isArray(d.weapons)) d.weapons = [];
        if (!('equipped' in d)) d.equipped = null;
        if (!d.cleared) d.cleared = {};
        if (!d.clearedDiff || typeof d.clearedDiff !== 'object') d.clearedDiff = {};   // ステージごとに「どの難易度でクリアしたか」
        if (!d.items || typeof d.items !== 'object') d.items = {};                      // 特殊アイテム（無限回廊）
        migratePct(d);
        // 旧：癒しの杖・鼓舞の旗・呪詛の杖 → 加護の杖にまとめた（所持品を移行）
        d.weapons.forEach(w => { if (w.type === 'healstaff' || w.type === 'banner' || w.type === 'hexstaff') {
            const n = parseInt(String(w.baseId || '').split('_').pop(), 10) || 1;
            w.type = 'supportstaff'; w.baseId = 'supportstaff_' + Math.min(5, Math.max(1, n)); const b2 = BASE_BY_ID[w.baseId]; if (b2) w.baseName = b2.name; if (w.prefix !== undefined) w.name = displayName(w);
        } });
        // 門の条件が「ナイトメア攻略」から「クリア（どの難易度でも）」に変わった。すでに最終ステージをクリア済みの人は、門を自動で出す
        try {
            const WS = (window.STAGE_DATA && window.STAGE_DATA.WORLDS) || [];
            WS.forEach(w => { const u = w.unlock; if (u && u.stageId && u.gateFlag && d.cleared && d.cleared[u.stageId] && !d[u.gateFlag] && !d[u.flag]) d[u.gateFlag] = true; });
        } catch (e) { /* stage-data が無いページでは何もしない */ }
        if (!d.starter) {
            let w;
            if (isSeasonChar()) {
                // シーズンキャラはレベル1・素手スタート（武器はステージで集める）
                w = { id: uid(), baseId: 'bare_hands', type: 'fist', rarity: 'normal', prefix: '', baseName: '素手', name: '素手', ilvl: 1,
                    pct: 0, dmg: dmgFromPct(0), effects: [], sockets: 0, orbs: [], source: 'starter', createdAt: Date.now() };
            } else {
                // 初回だけ町の人から「ふつうの＋鉄の剣」を貰う
                w = roll({ ilvl: 1, baseIds: ['iron_sword'], forceRarity: 'normal', source: 'starter' });
                w.prefix = 'ふつうの'; w.name = displayName(w); w.effects = []; w.sockets = 1; w.orbs = [null];
            }
            d.weapons.push(w); d.equipped = w.id; d.starter = true;
            save(d);
        }
        return d;
    }
    // 旧データ（攻撃力が固定値だった頃の武器）を「％」方式へ変換する。1度だけ実行される
    function migratePct(d) {
        let changed = false;
        d.weapons.forEach(w => {
            if (typeof w.pct === 'number') return;
            const base = BASE_BY_ID[w.baseId];
            const rk = RARITIES[w.rarity] ? w.rarity : 'normal';
            let pct = base ? pctFor(base, rk) : Math.min(PCT_CAP, 0.03 * RARITIES[rk].pctMul);
            w.pct = Math.round(pct * 10000) / 10000;
            w.dmg = dmgFromPct(w.pct);
            changed = true;
        });
        // 上限30％→50％の引き上げに合わせて、すでに持っている武器の％も5/3倍に底上げする（1回だけ）
        if (!d.pctScaleV2) {
            d.weapons.forEach(w => {
                if (typeof w.pct !== 'number') return;
                w.pct = Math.round(Math.min(PCT_CAP, w.pct * (5 / 3)) * 10000) / 10000;
                w.dmg = dmgFromPct(w.pct);
            });
            d.pctScaleV2 = true; changed = true;
        }
        if (changed) { try { localStorage.setItem(KEY, JSON.stringify(d)); } catch (e) {} }
    }
    // いま操作しているのがシーズンキャラか（season.js の保存データを直接見る。読み込み順に依存しない）
    function isSeasonChar() { try { const s = JSON.parse(localStorage.getItem('sbSeason') || 'null'); return !!(s && s.active === 'season'); } catch (e) { return false; } }
    // 装備中の武器に「圧倒的成長性」のオーブがはまっていると、勉強タイマーのステータス上昇が2倍になる（stats.js から呼ばれる）
    function studyGrowthMult() {
        try {
            const d = load(), w = d.weapons.find(x => x.id === d.equipped);
            return (w && (w.orbs || []).some(o => o && o.uniqueAbility && o.uniqueAbility.key === 'overwhelming_growth')) ? 2 : 1;
        } catch (e) { return 1; }
    }
    function pctLabel(w) { return '＋' + Math.round((w && w.pct || 0) * 1000) / 10 + '%'; }
    function save(d) {
        try { localStorage.setItem(KEY, JSON.stringify(d)); } catch (e) { console.warn('[HW] save failed', e); }
        try { syncLegacy(d); } catch (e) { console.warn('[HW] legacy sync failed', e); }
    }
    function currentPlayerId() { const p = playerRead(); return p && p.id != null ? String(p.id) : null; }

    // ---------- 旧バトル（オンライン対戦・ボス戦など）との橋渡し ----------
    // 武器庫で装備した武器を、旧システムの「装備中の武器」にも反映する。
    // これで旧インベントリと武器庫の装備が食い違わず、旧バトルでも同じ武器・同じオーブが使われる。
    const LEGACY_TYPE = { sword: 'sword_shield', greatsword: 'greatsword', dagger: 'dual_swords', katana: 'katana', spear: 'spear', halberd: 'spear',
        scythe: 'scythe', axe: 'greatsword', hammer: 'greatsword', whip: 'spear', fist: 'gloves', boots: 'shoes', pistol: 'pistol', bow: 'bow',
        crossbow: 'bow', wand: 'magic_wand', shotgun: 'pistol', esper: 'esper',
        twinblade: 'dual_swords', chakram: 'bow', cannon: 'pistol', tome: 'magic_wand', kusarigama: 'scythe',
        rapier: 'spear', scepter: 'esper', gunblade: 'sword_shield', bit: 'magic_wand',
        railgun: 'bow', gearblade: 'dual_swords', orbital: 'magic_wand', singularity: 'esper',
        rod: 'spear', sling: 'bow', claws: 'dual_swords', flail: 'hammer', fan: 'dual_swords', boomerang: 'bow', trident: 'spear', chime: 'esper', lance: 'spear',
        chainsaw: 'dual_swords', flamethrower: 'magic_wand', mortar: 'magic_wand', prism: 'esper', comet: 'bow', voidblade: 'sword_shield' };
    // 「技量」を参照する武器種（短く速い刃物・飛び道具・しなる武器）。ステージ・町のアクションバトル・フィールドの全部がこの一覧を使う
    const DEX_TYPES = ['katana', 'dagger', 'dual_swords', 'twinblade', 'rapier', 'claws', 'fan', 'whip', 'kusarigama', 'gearblade', 'gunblade',
        'pistol', 'bow', 'crossbow', 'shotgun', 'chakram', 'boomerang', 'sling', 'railgun', 'comet'];
    function toLegacy(w) {
        let lw = { id: 'hw_' + w.id, name: w.name, type: LEGACY_TYPE[w.type] || 'sword_shield', isOriginal: true, isHW: true, dex: DEX_TYPES.indexOf(w.type) >= 0,      // 旧形式の種類にまとめると分からなくなるので、技量の武器かを持たせる
            multiplier: (typeof ORIGINAL_WEAPON_BASE_MULTIPLIER === 'number') ? ORIGINAL_WEAPON_BASE_MULTIPLIER : 1,
            statBonuses: {}, materialBonuses: {}, bonusMaterials: [], upgradeCount: 0, ultimateName: null };
        const orbs = (w.orbs || []).filter(Boolean);
        if (orbs.length && typeof applyOrbToWeapon === 'function') lw = applyOrbToWeapon(lw, orbs);
        // レア度とレベルによる底上げ
        lw.multiplier = lw.multiplier * (1 + rIdx(w.rarity) * 0.04 + Math.min(w.ilvl || 1, 15) * 0.01);
        return lw;
    }
    function syncLegacy(d, force) {
        if (typeof WEAPON_TYPES === 'undefined') return false;     // 旧システム(weapons.js)が読み込まれていないページ
        const w = getEquipped(d); const p = playerRead();
        if (!w || !p) return false;
        const sig = w.id + ':' + (w.orbs || []).map(o => o ? o.id : '-').join(',') + ':dex';      // ':dex' は、装備中の武器に技量の印を付け直すため
        if (!force && d.legacySig === sig && p.equippedWeapon && p.equippedWeapon.id === 'hw_' + w.id) return false;
        p.equippedWeapon = toLegacy(w);
        playerWrite(p);
        d.legacySig = sig;
        try { localStorage.setItem(KEY, JSON.stringify(d)); } catch (e) {}
        return true;
    }
    function getEquipped(d) {
        d = d || load();
        const w = d.weapons.find(x => x.id === d.equipped) || d.weapons[0] || null;
        // 職業で使えない種類の武器は、使える武器のうちレベルが一番高いものに自動で切り替える（使える武器が1つも無いときは、そのまま使える）
        try {
            if (w && window.ClassSys && !window.ClassSys.canUseWeaponType(w.type)) {
                const alt = d.weapons.filter(x => window.ClassSys.canUseWeaponType(x.type)).sort((a, b) => (b.ilvl || 0) - (a.ilvl || 0))[0];
                if (alt) return alt;
            }
        } catch (e) { /* 職業の判定に失敗しても、そのまま使う */ }
        return w;
    }

    // 倉庫の上限（超えたら自動で一番弱いものを売却するのではなく、警告のみ）
    const STORAGE_LIMIT = 120;

    function sellValue(w) {
        if (w.forgeCost) return Math.max(1, Math.round(w.forgeCost * 0.2));    // オリジナル武器は作成コストの2割
        const idx = rIdx(w.rarity);
        return Math.max(1, Math.round((3 + w.ilvl * 1.5) * (1 + idx * 1.4)));
    }

    // 一括売却：レア度で対象を選ぶ。装備中・ロック中は売らない。オリジナル武器・オーブをはめた武器は、明示的に許可したときだけ対象にする
    //  opts: { rarities:['normal','magic',...], includeSocketed:false, includeCustom:false }
    function bulkTargets(d, opts) {
        opts = opts || {};
        const set = {}; (opts.rarities || []).forEach(r => { set[r] = true; });
        return d.weapons.filter(w => w.id !== d.equipped && !w.locked && set[w.rarity] &&
            (opts.includeCustom || !w.custom) && (opts.includeSocketed || !(w.orbs || []).some(Boolean)));
    }
    function bulkSell(d, opts) {
        const targets = bulkTargets(d, opts);
        let coins = 0;
        targets.forEach(w => { coins += sellWeapon(d, w.id); });
        return { count: targets.length, coins: coins };
    }

    // ---------- オリジナル武器（コイン鍛冶）----------
    //  ・コインを多く使うほどレア度が上がる。レジェンドはコイン100000が必要。名前は自分で決められる。
    //  ・％は作るレア度で決まる（レジェンドで42％。ボスのレジェンド最大50％の少し下）。特殊効果とソケットはランダム。
    const FORGE_NAME_MAX = 14;
    // オリジナル武器の武器種の変更：作成にかかった費用の1/4。作成費用が記録されていない古い武器は、レア度の標準費用で計算する
    function typeChangeCost(w) { const base = (w && w.forgeCost) || (RARITIES[w && w.rarity] || RARITIES.normal).forge; return Math.max(1, Math.round(base / 4)); }
    function changeType(d, w, type) {
        if (!w || !w.custom || type === w.type || !TYPES[type] || availableTypes(d).indexOf(type) < 0) return false;
        const old = TYPES[w.type];
        if (old && w.name === 'オリジナル' + old.label) { w.name = 'オリジナル' + TYPES[type].label; w.baseName = w.name; }   // 名前を付けていなかった武器は、名前も新しい武器種に合わせる
        w.type = type; w.baseId = 'orig_' + type;
        return true;
    }
    // 属性を付けると割増：1つ＋25%、2つ＋70%
    const FORGE_ELEM_SURCHARGE = [0, 0.25, 0.7];
    function forgeCost(rarityKey, nElems) { return Math.round((RARITIES[rarityKey] || RARITIES.normal).forge * (1 + (FORGE_ELEM_SURCHARGE[Math.min(2, nElems || 0)] || 0))); }
    function forgeRarityForCoins(coins) {
        let best = null;
        RARITY_ORDER.forEach(k => { if (coins >= RARITIES[k].forge) best = k; });
        return best;    // 100コイン未満なら null（作れない）
    }
    function cleanName(raw) { return String(raw == null ? '' : raw).replace(/[\u0000-\u001f\u007f<>&"'`]/g, '').replace(/\s+/g, ' ').trim().slice(0, FORGE_NAME_MAX); }
    // 解放済みの世界の武器種だけを選べる（第二世界・第三世界の武器種は、その世界を解放してから）
    function availableTypes(d) {
        d = d || load();
        const maxWorld = d.world5 ? 5 : (d.world4 ? 4 : (d.world3 ? 3 : (d.world2 ? 2 : 1)));
        return Object.keys(TYPES).filter(k => (TYPES[k].world || 1) <= maxWorld);
    }
    function forgeIlvl(d) {
        let best = 1;
        const L = (window.STAGE_DATA && window.STAGE_DATA.STAGES) || [];
        L.forEach(st => { if (d.cleared && d.cleared[st.id] && !st.standardOnly) best = Math.max(best, st.ilvl); });
        return best;
    }
    // 作成。コインの引き落としは呼び出し側（UI）でやる。戻り値：武器 / null
    function forgeOriginal(d, o) {
        const rk = o && RARITIES[o.rarity] ? o.rarity : null;
        if (!rk || availableTypes(d).indexOf(o.type) < 0) return null;
        const type = o.type, ilvl = forgeIlvl(d), rar = RARITIES[rk];
        const name = cleanName(o.name) || ('オリジナル' + TYPES[type].label);
        const pct = Math.round(Math.min(PCT_CAP, rar.orig * rnd(0.94, 1.06)) * 10000) / 10000;
        const sockets = rint(rar.sockets[0], rar.sockets[1]);
        const nFx = rint(rar.fx[0], rar.fx[1]);
        const fxPool = EFFECTS.slice(), effects = [];
        for (let i = 0; i < nFx && fxPool.length; i++) effects.push(rollEffect(takeFx(fxPool), ilvl, rk));
        // 選んだ属性（最大2つ。elements.js にある属性だけ）
        const elems = [];
        ((o && o.elems) || []).forEach(id => { if (window.SBElem && SBElem.ELEMS[id] && elems.indexOf(id) < 0 && elems.length < 2) elems.push(id); });
        const w = { id: uid(), baseId: 'orig_' + type, type: type, rarity: rk, prefix: '', baseName: name, name: name, ilvl: ilvl,
            pct: pct, dmg: dmgFromPct(pct), effects: effects, sockets: sockets, orbs: new Array(sockets).fill(null),
            source: 'forge', custom: true, forgeCost: forgeCost(rk, elems.length), createdAt: Date.now() };
        if (elems.length) w.elems = elems;
        return w;
    }

    // 売却 / ソケット操作
    function sellWeapon(d, id) {
        const i = d.weapons.findIndex(w => w.id === id);
        if (i < 0 || d.weapons[i].id === d.equipped || d.weapons[i].mythicId || d.weapons[i].rarity === 'mythic') return 0;      // 神話の武器は売れない
        const w = d.weapons[i];
        const v = sellValue(w);
        // はめ込んであったオーブはプレイヤーのオーブ倉庫へ戻す
        returnOrbs(w);
        d.weapons.splice(i, 1);
        return v;
    }
    function playerRead() { try { return typeof getPlayerData === 'function' ? getPlayerData() : JSON.parse(localStorage.getItem('player') || 'null'); } catch (e) { return null; } }
    function playerWrite(p) { try { localStorage.setItem('player', JSON.stringify(p)); } catch (e) {} }
    function returnOrbs(w) {
        const p = playerRead();
        if (!p) return;
        if (!Array.isArray(p.orbs)) p.orbs = [];
        (w.orbs || []).forEach((o, i) => { if (o) { p.orbs.push(o); w.orbs[i] = null; } });
        playerWrite(p);
    }
    // 所持オーブをソケットへはめる（PoE風：はめ込み済みは取り外すと戻る）
    function socketOrb(w, slot, orbId) {
        const p = playerRead();
        if (!p || !Array.isArray(p.orbs)) return false;
        if (slot < 0 || slot >= w.sockets) return false;
        const oi = p.orbs.findIndex(o => o && o.id === orbId);
        if (oi < 0) return false;
        const orb = p.orbs.splice(oi, 1)[0];
        if (w.orbs[slot]) p.orbs.push(w.orbs[slot]);
        w.orbs[slot] = orb;
        playerWrite(p);
        return true;
    }
    function unsocketOrb(w, slot) {
        const p = playerRead();
        if (!p || !w.orbs[slot]) return false;
        if (!Array.isArray(p.orbs)) p.orbs = [];
        p.orbs.push(w.orbs[slot]);
        w.orbs[slot] = null;
        playerWrite(p);
        return true;
    }


    // ---------- 特殊アイテム（無限回廊の宝箱・ボス部屋で手に入る）----------
    //  slot   : 武器のオーブスロットを1つ増やす（最大 MAX_SOCKETS）
    //  rarity : 武器のレア度を1段階上げる（レジェンドまで）。攻撃力・効果の強さ・スロット/効果の最低数も新しいレア度に合わせて上がる
    //  reroll : 武器・防具の追加効果をすべて振り直す（個数はそのまま）
    //  個数は d.items = { slot: n, rarity: n, reroll: n } に持つ（プレイヤーのデータとは別に、武器庫のデータ側に保存）
    const MAX_SOCKETS = 6;
    const SPECIAL_ITEMS = {
        slot:   { name: '宝珠の拡張石', icon: '💠', color: '#7fd8ff', desc: '武器のオーブスロットを1つ増やす（最大' + MAX_SOCKETS + '）' },
        rarity: { name: '昇華の結晶',   icon: '🔶', color: '#ffb347', desc: '武器のレア度を1段階上げる。レジェンド武器には「＋N」のアップグレード（攻撃の%が少し上がる。最大+100）' },
        reroll: { name: '混沌の宝珠',   icon: '🌀', color: '#c077ff', desc: '武器・防具の追加効果のうち、選んだもの（いくつでも）を引き直す' },
        godhood: { name: '神格の宝珠', icon: '🔱', color: '#ffd700', desc: '奈落の回廊限定。選んだ効果1つの数値をランダムに書き換える（下がることもある）' }
    };
    const SPECIAL_ORDER = ['slot', 'rarity', 'reroll', 'godhood'];
    function itemCount(d, k) { return Math.max(0, (d && d.items && d.items[k]) | 0); }
    function addItem(d, k, n) { if (!SPECIAL_ITEMS[k]) return; d.items = d.items || {}; d.items[k] = itemCount(d, k) + Math.max(1, n | 0 || 1); }
    function takeItem(d, k) { if (itemCount(d, k) < 1) return false; d.items[k]--; return true; }
    function canAddSocket(w) { return !!w && (w.sockets | 0) < MAX_SOCKETS; }
    function addSocket(w) {
        if (!canAddSocket(w)) return false;
        w.sockets = (w.sockets | 0) + 1;
        w.orbs = Array.isArray(w.orbs) ? w.orbs.slice() : [];
        while (w.orbs.length < w.sockets) w.orbs.push(null);
        return true;
    }
    // レア度を上げる。すでにレジェンドなら「＋N」アップグレード（攻撃の%がすこしずつ上がる。最大 +100）
    const PLUS_MAX = 100, PLUS_STEP = 0.006;       // 1回ごとに、元の攻撃の%の 0.6% ぶん（＋100で元の1.6倍）
    function canUpgradeRarity(w) { const i = RARITY_ORDER.indexOf(w && w.rarity); return i >= 0 && i < RARITY_ORDER.length - 1; }
    function canUpgradePlus(w) { return !!w && w.rarity === 'legendary' && (w.plus | 0) < PLUS_MAX; }
    function canUseCrystal(w) { return canUpgradeRarity(w) || canUpgradePlus(w); }
    function upgradePlus(w) {
        if (!canUpgradePlus(w)) return false;
        if (w.pct0 == null) w.pct0 = w.pct || 0;
        w.plus = (w.plus | 0) + 1;
        w.pct = Math.round(w.pct0 * (1 + PLUS_STEP * w.plus) * 10000) / 10000;       // ＋の強化は、レア度の上限(PCT_CAP)を超えてよい
        w.dmg = dmgFromPct(w.pct);
        if (!w.custom) w.name = displayName(w);
        return true;
    }
    function upgradeRarity(w) {
        if (canUpgradePlus(w)) return upgradePlus(w);
        if (!canUpgradeRarity(w)) return false;
        const old = w.rarity, nk = RARITY_ORDER[RARITY_ORDER.indexOf(old) + 1], ro = RARITIES[old], rn = RARITIES[nk];
        const ratio = w.custom ? rn.orig / ro.orig : rn.pctMul / ro.pctMul;
        w.rarity = nk;
        w.pct = Math.round(Math.min(PCT_CAP, (w.pct || 0) * ratio) * 10000) / 10000;
        w.dmg = dmgFromPct(w.pct);
        const io = RARITY_ORDER.indexOf(old), ratioFx = (1 + (io + 1) * 0.22) / (1 + io * 0.22);
        (w.effects || []).forEach(f => {
            const e = EFFECT_BY_ID[f.id]; if (!e || e.int) return;
            let v = f.v * ratioFx; if (e.kind === 'proc' || e.key === 'critRate' || e.key === 'dodge') v = Math.min(v, e.kind === 'proc' ? 0.85 : 0.5);
            if (e.risk) v = Math.min(v, e.range[1] * 2.2);
            f.v = Math.round(v * 1000) / 1000;
        });
        w.effects = w.effects || [];
        const used = w.effects.map(f => f.id), fxPool = EFFECTS.filter(e => used.indexOf(e.id) < 0);
        while (w.effects.length < rn.fx[0] && fxPool.length) w.effects.push(rollEffect(takeFx(fxPool), w.ilvl || 1, nk));
        const minS = rn.sockets[0]; if ((w.sockets | 0) < minS) { w.sockets = minS; w.orbs = Array.isArray(w.orbs) ? w.orbs.slice() : []; while (w.orbs.length < w.sockets) w.orbs.push(null); }
        if (!w.custom) { w.prefix = pick(rn.prefixes); w.name = displayName(w); }
        else { w.exp = w.v2 ? 0 : growCap(w); delete w.anvil; applyGrowth(w); }      // オリジナル武器：新しいレア度の成長に合わせる
        return true;
    }
    // 神格の宝珠：効果の種類はそのままで、数値だけを引き直す。神話の武器は、いまの値の0.6〜1.5倍
    function rewriteEffectValue(w, i) {
    const fx = w && w.effects && w.effects[i], e = fx && EFFECT_BY_ID[fx.id];
    if (!e) return false;
    let v;
    if (w.mythicId) { v = fx.v * rnd(0.6, 1.5); if (e.int) v = Math.max(1, Math.round(v)); else { if (e.kind === 'proc') v = Math.min(v, Math.max(fx.v, 0.85)); v = Math.round(v * 1000) / 1000; } }
    else v = rollEffect(e, w.ilvl || 1, w.rarity || 'normal').v;
    w.effects[i] = Object.assign({}, fx, { v: v });
    return true;
    }
    // 追加効果の振り直し：idxs（効果の番号の配列。いくつでも選べる）の効果だけを、別の効果に引き直す。省略すると全部
    function rerollWeaponEffects(w, idxs) {
        if (!w || !Array.isArray(w.effects) || w.mythicId) return false;      // 神話の武器の効果は、作り直せない
        const sel = Array.isArray(idxs) ? idxs.filter(i => i >= 0 && i < w.effects.length) : w.effects.map((_, i) => i);
        if (!sel.length) return false;
        const keepIds = w.effects.filter((_, i) => sel.indexOf(i) < 0).map(f => f.id);
        const pool = EFFECTS.filter(e => keepIds.indexOf(e.id) < 0);
        sel.forEach(i => { if (!pool.length) return; w.effects[i] = rollEffect(takeFx(pool), w.ilvl || 1, w.rarity || 'normal'); });
        return true;
    }



    // ============================================================
    // オリジナル武器（キット方式）
    //  1. 素材を使って「オリジナル武器キット」を作る（使った素材の種類で、あとで付く効果の偏りが決まる）
    //  2. キットから、武器種・見た目（ドット絵）・攻撃エフェクトの色・名前を決めて武器にする。最初はノーマル
    //  3. 素材を与えると経験値がたまって成長する（攻撃の％が上がる）。素材の種類で、付きやすい効果が変わる
    //  4. そのレア度の上限まで成長したら、お金で次のレア度へ。そのとき「効果をすべて変える」か「効果をつけ足す」かを選び、
    //     金床でハンマーを叩くたびに、変える分（またはつけ足す分）の効果が1つずつロールされる
    // ============================================================
    const TAGS = { fire: '炎', ice: '氷', thunder: '雷', poison: '毒', dark: '闇', holy: '聖', power: '力', guard: '守', magic: '魔', speed: '速', heal: '癒', luck: '運' };
    const TAG_ORDER = ['fire', 'ice', 'thunder', 'poison', 'dark', 'holy', 'power', 'guard', 'magic', 'speed', 'heal', 'luck'];
    const FX_TAGS = {
        atk_up: 'power', crit_rate: 'power speed', crit_dmg: 'power dark', aspd: 'speed', range_up: 'power', pierce: 'power magic', proj_extra: 'magic', knock_up: 'power', dmg_boss: 'power', dmg_low: 'dark', dmg_full: 'power', dmg_swarm: 'power',
        aoe_up: 'fire magic', lowhp_atk: 'fire dark', hp_up: 'guard heal', def_up: 'guard', dr: 'guard', regen: 'heal holy', lifesteal: 'dark heal', thorns: 'guard poison', dodge: 'speed', iframe: 'speed', move_up: 'speed', dash_cdr: 'speed',
        energy_up: 'magic', gold_up: 'luck', exp_up: 'magic luck', drop_up: 'luck', rare_up: 'luck', orb_up: 'luck magic', burn: 'fire', poison: 'poison', freeze: 'ice', shock: 'thunder', bleed: 'dark power', stun: 'thunder guard', doublehit: 'speed',
        curse: 'dark', meteor: 'fire magic', critnova: 'fire', kill_heal: 'heal holy', kill_boom: 'fire', kill_haste: 'speed', kill_energy: 'magic', hurt_shield: 'guard holy', hurt_nova: 'thunder', dash_blast: 'speed thunder',
        hy_rush: 'power speed', hy_sniper: 'power magic', hy_bulwark: 'guard', hy_vital: 'heal guard', hy_scholar: 'magic luck', hy_hunter: 'power luck', hy_swarm: 'fire power', hy_phantom: 'speed dark', hy_duelist: 'power', hy_reaper: 'dark',
        hy_gale: 'speed thunder', hy_titan: 'guard power', hy_blaze: 'fire', hy_glacier: 'ice guard', hy_storm: 'thunder speed', hy_venom: 'poison dark', hy_holy: 'holy heal', hy_shadow: 'dark speed', hy_fortune: 'luck', hy_mage: 'magic',
        hy_pierce: 'power', hy_thorn: 'guard poison', hy_wind: 'speed', hy_giant: 'power', splash: 'fire thunder', echo: 'magic speed', toxcloud: 'poison', ignite2: 'fire dark', vacuum: 'magic dark', leech: 'dark heal', crit_heal: 'holy heal',
        kill_nova: 'fire thunder', kill_guard: 'guard holy', hurt_heal: 'heal holy', hurt_haste: 'speed', hurt_frost: 'ice', rk_pact: 'dark', rk_hasty: 'speed', rk_fast: 'speed', rk_sage: 'magic', rk_stone: 'guard', rk_wager: 'luck dark'
    };
    EFFECTS.forEach(e => { e.tags = (FX_TAGS[e.id] || (e.risk ? 'dark' : '')).split(' ').filter(Boolean); });
    // 素材の説明文から、どの系統の素材かを決める（素材ごとに表を作らなくても、新しい素材が増えても動く）
    const MAT_TAG_RULES = [['fire', /火|炎|ファイア|溶岩|フェニックス|ドラゴン|マグマ|太陽/], ['ice', /氷|冷気|アイス|雪|フロスト|霜/], ['thunder', /雷|ライトニング|電|稲妻/], ['poison', /毒|ヒドラ|蛇|キノコ|蜘蛛|猛毒/],
        ['dark', /闇|ダーク|影|魂|ゴースト|虚無|悪魔|呪|死|骨|混沌/], ['holy', /聖|銀|光|天使|ユニコーン|神|女神/], ['guard', /防具|鱗|鎧|皮|硬|甲|殻|盾|岩|毛皮/], ['power', /武器|牙|角|爪|拳|刃|鉄|剣|突き|打撃|強力|鍛造/],
        ['magic', /魔|巻物|粉|オーブ|結晶|エッセンス|知識|予知|触媒/], ['speed', /羽|翼|風|軽|尾|俊/], ['heal', /回復|薬草|ゼリー|癒|再生|蘇/], ['luck', /幸運|金貨|宝|コイン|星|運/]];
    function matTags(m) {
        if (!m) return ['power'];
        const text = String(m.name || '') + ' ' + String(m.description || ''), t = [];
        MAT_TAG_RULES.forEach(r => { if (r[1].test(text) && t.length < 3) t.push(r[0]); });
        return t.length ? t : ['power'];
    }
    function pickFxBiased(pool, bias) {      // 効果の候補から、素材で決まった偏り（bias）を考えて1つ選ぶ。リスキーな効果は出にくい（約12%）
        bias = bias || {};
        const risky = pool.filter(e => e.risk), safe = pool.filter(e => !e.risk);
        const src = (risky.length && (!safe.length || Math.random() < 0.12)) ? risky : safe;
        const wt = e => 1 + Math.min(8, (e.tags || []).reduce((a, t) => a + Math.min(40, bias[t] || 0) * 0.18, 0));
        let sum = 0; const ws = src.map(e => { const w = wt(e); sum += w; return w; });
        let r = Math.random() * sum;
        for (let i = 0; i < src.length; i++) { r -= ws[i]; if (r <= 0) return src[i]; }
        return src[src.length - 1];
    }
    function takeFxBiased(pool, bias) { const e = pickFxBiased(pool, bias); pool.splice(pool.indexOf(e), 1); return e; }
    function biasTop(bias) { return TAG_ORDER.filter(t => (bias && bias[t] || 0) > 0).sort((a, b) => bias[b] - bias[a]).slice(0, 3); }

    // ---- キット ----
    const KIT_NEED_COUNT = 5, KIT_NEED_VALUE = 14;      // 素材5個以上、レア度の合計が14以上（レア度1の素材なら14個、レア度2なら7個）
    function kitValue(used, info) { let n = 0, v = 0; Object.keys(used || {}).forEach(id => { const c = Math.max(0, used[id] | 0); n += c; v += c * ((info(id) && info(id).rarity) || 1); }); return { n: n, v: v }; }
    function makeKit(d, used, info) {      // used: { 素材id: 個数 }。素材を減らすのは呼び出し側。戻り値：キット / null
        const kv = kitValue(used, info);
        if (kv.n < KIT_NEED_COUNT || kv.v < KIT_NEED_VALUE) return null;
        const bias = {};
        Object.keys(used).forEach(id => { const c = Math.max(0, used[id] | 0); if (!c) return; const m = info(id); matTags(m).forEach(t => { bias[t] = Math.min(40, (bias[t] || 0) + c * ((m && m.rarity) || 1)); }); });
        d.kits = Array.isArray(d.kits) ? d.kits : [];
        const kit = { id: uid(), bias: bias, n: kv.n, value: kv.v, at: Date.now() };
        if (window.ATT) kit.inf = ATT.fromUsed(used, info);      // 細属性の注ぎ込み（attune.js）
        d.kits.push(kit); return kit;
    }
    // ---- 見た目のドット絵・色の検査（自分で描いた絵は、味方にも送るので、形式と大きさを厳しく確認する）----
    const PIX_MAX_W = 96, PIX_MAX_H = 128, PIX_CHARS = 'ABCDEFGHIJKLMNOP';
    const HEX = /^#[0-9a-fA-F]{6}$/;
    function cleanColor(c) { return typeof c === 'string' && HEX.test(c) ? c.toLowerCase() : null; }
    function cleanPix(px) {
        if (!px || typeof px !== 'object' || !Array.isArray(px.rows) || !px.pal || typeof px.pal !== 'object') return null;
        const h = px.rows.length; if (h < 4 || h > PIX_MAX_H) return null;
        let w = 0; const rows = [];
        for (let i = 0; i < h; i++) { const r = px.rows[i]; if (typeof r !== 'string' || r.length > PIX_MAX_W) return null; w = Math.max(w, r.length); rows.push(r); }
        if (w < 3) return null;
        const pal = {}; let used = 0;
        for (let i = 0; i < PIX_CHARS.length; i++) { const ch = PIX_CHARS[i], c = cleanColor(px.pal[ch]); if (c) pal[ch] = c; }
        const out = rows.map(r => { let o = ''; for (let i = 0; i < w; i++) { const ch = r[i] || '.'; if (ch !== '.' && pal[ch]) { o += ch; used++; } else o += '.'; } return o; });
        if (!used) return null;
        const gripY = Math.max(0, Math.min(h - 1, (px.gripY || px.grip) | 0));
        const gripX = Math.max(0, Math.min(w - 1, (px.gripX !== undefined ? px.gripX : Math.floor(w / 2)) | 0));
        return { w: w, h: h, rows: out, pal: pal, gripY: gripY, gripX: gripX, s: (px.s | 0) === 4 ? 4 : 1 };      // s=4：従来の1/4の大きさのマスで描いた絵（縦横4倍の細かさ）
    }
    // ---- 成長 ----
    const GROW_CAP = { normal: 20, magic: 60, rare: 150, epic: 400, legendary: 1000, mythic: 3000 };      // そのレア度で、成長が頭打ちになる経験値
    const MAT_EXP = [0, 1, 3, 8, 20, 50, 120, 250];                                         // 素材のレア度（1〜）ごとの経験値
    const GROW_START = 0.55;                                                                // 成長0のときの攻撃％は、そのレア度の上限の55%
    function growCap(w) { return GROW_CAP[w && w.rarity] || GROW_CAP.legendary; }
    function ensureGrowth(w) { if (w && w.custom && w.exp == null) { w.exp = growCap(w); w.bias = w.bias || {}; } return w; }      // 昔の作り方で作ったオリジナル武器は、成長しきった状態として扱う
    function growFrac(w) { ensureGrowth(w); return Math.max(0, Math.min(1, ((w && w.exp) || 0) / growCap(w))); }
    function growStart(w) {      // 成長0のときの割合。前のレア度で成長しきった攻撃より、下がらないようにする（レア度アップで弱くならない）
        const i = rIdx(w.rarity), R = RARITIES[w.rarity] || RARITIES.normal;
        return i > 0 ? Math.min(0.9, Math.max(GROW_START, RARITIES[RARITY_ORDER[i - 1]].orig / R.orig + 0.02)) : GROW_START;
    }
    function origPctNow(w) { const R = RARITIES[w.rarity] || RARITIES.normal, g0 = growStart(w); return Math.min(PCT_CAP, R.orig * (g0 + (1 - g0) * growFrac(w))); }
    function applyGrowth(w) {
        let pc = origPctNow(w); if (w.rarity === 'legendary' && (w.plus | 0) > 0) pc = pc * (1 + PLUS_STEP * (w.plus | 0));
        w.pct = Math.round(pc * 10000) / 10000; w.dmg = dmgFromPct(w.pct); if (w.pct0 != null) w.pct0 = Math.round(origPctNow(w) * 10000) / 10000;
    }
    function expOfMaterial(m) { return MAT_EXP[Math.max(1, Math.min(MAT_EXP.length - 1, (m && m.rarity) | 0 || 1))]; }
    // 素材を与える。戻り値：{ gained, full }（full: 上限まで成長した）
    function feedMaterial(w, m, n) {
        ensureGrowth(w); n = Math.max(1, n | 0);
        if (!w || !w.custom || w.anvil) return null;
        const cap = growCap(w), before = w.exp || 0; if (before >= cap) return { gained: 0, full: true };
        const need = Math.ceil((cap - before) / expOfMaterial(m)), use = Math.min(n, Math.max(1, need)), gain = Math.min(cap - before, use * expOfMaterial(m));
        w.exp = before + gain; w.bias = w.bias || {};
        if (window.ATT) ATT.add(w, m, use);      // 細属性の注ぎ込み（神話のユニークスキルの抽選に効く）
        matTags(m).forEach(t => { w.bias[t] = Math.min(40, (w.bias[t] || 0) + use * ((m && m.rarity) || 1)); });
        applyGrowth(w);
        return { gained: gain, used: use, full: w.exp >= cap };
    }
    // ---- キットから武器を作る ----
    const SIZE_MIN = 0.5, SIZE_MAX = 2;      // オリジナル武器の見た目の大きさ（倍率）
    function cleanSize(v) { const n = Number(v); return isFinite(n) ? Math.max(SIZE_MIN, Math.min(SIZE_MAX, Math.round(n * 20) / 20)) : 1; }
    function forgeFromKit(d, kitId, o) {
        const ki = (d.kits || []).findIndex(k => k.id === kitId); if (ki < 0) return null;
        const type = o && o.type; if (!type || availableTypes(d).indexOf(type) < 0) return null;
        const kit = d.kits[ki], ilvl = forgeIlvl(d), rar = RARITIES.normal;
        const name = cleanName(o.name) || ('オリジナル' + TYPES[type].label);
        const elems = []; ((o && o.elems) || []).forEach(id => { if (window.SBElem && SBElem.ELEMS[id] && elems.indexOf(id) < 0 && elems.length < 2) elems.push(id); });
        const w = { id: uid(), baseId: 'orig_' + type, type: type, rarity: 'normal', prefix: '', baseName: name, name: name, ilvl: ilvl, effects: [], sockets: rint(rar.sockets[0], rar.sockets[1]), source: 'kit', custom: true, v2: true,
            exp: 0, bias: Object.assign({}, kit.bias), createdAt: Date.now() };
        w.orbs = new Array(w.sockets).fill(null); applyGrowth(w);
        if (kit.inf) w.inf = JSON.parse(JSON.stringify(kit.inf));      // キットに使った素材の細属性を、そのまま引き継ぐ
        const nFx = rint(rar.fx[0], rar.fx[1]), pool = EFFECTS.slice();
        for (let i = 0; i < nFx && pool.length; i++) w.effects.push(rollEffect(takeFxBiased(pool, w.bias), ilvl, 'normal'));
        if (elems.length) w.elems = elems;
        const px = cleanPix(o && o.pix); if (px) w.pix = px;
        const fc = cleanColor(o && o.fxColor); if (fc) w.fxColor = fc;
        const sz = cleanSize(o && o.size); if (sz !== 1) w.size = sz;      // 武器の大きさ（1なら標準）
        d.kits.splice(ki, 1);
        return w;
    }
    function setLook(w, o) {      // 見た目（ドット絵・エフェクトの色）は、いつでも無料で描き直せる
        if (!w || !w.custom) return false;
        if (o && 'pix' in o) { const px = cleanPix(o.pix); if (o.pix === null) delete w.pix; else if (px) w.pix = px; else return false; }
        if (o && 'fxColor' in o) { const fc = cleanColor(o.fxColor); if (o.fxColor === null) delete w.fxColor; else if (fc) w.fxColor = fc; else return false; }
        if (o && 'size' in o) { const sz = cleanSize(o.size); if (sz === 1) delete w.size; else w.size = sz; }
        return true;
    }
    // ---- レア度アップ（金床）----
    const MYTHIC_FORGE = 1000000;      // オリジナル武器をレジェンドから神話にする代金（コイン）
    function canRankToMythic(w) { return !!w && w.custom && w.rarity === 'legendary'; }
    function rankUpInfo(w) {
        ensureGrowth(w);
        if (!w || !w.custom || !(canUpgradeRarity(w) || canRankToMythic(w))) return { ok: false, why: w && w.rarity === 'mythic' ? 'これ以上のレア度はありません。' : 'オリジナル武器ではありません。' };
        const next = canRankToMythic(w) ? 'mythic' : RARITY_ORDER[RARITY_ORDER.indexOf(w.rarity) + 1], rn = RARITIES[next], cap = growCap(w);
        return { ok: true, next: next, cost: next === 'mythic' ? MYTHIC_FORGE : rn.forge, ready: (w.exp || 0) >= cap, exp: w.exp || 0, cap: cap, canAdd: (w.effects || []).length < rn.fx[1], addMax: Math.max(0, rn.fx[1] - (w.effects || []).length) };
    }
    // 開始：お金の引き落としは呼び出し側。mode: 'all'（効果をすべて変える）／'add'（効果をつけ足す）
    function startRankUp(w, mode) {
        const inf = rankUpInfo(w); if (!inf.ok || !inf.ready || w.anvil) return null;
        const rn = RARITIES[inf.next], cur = (w.effects || []).length;
        let total;
        if (mode === 'add') { if (!inf.canAdd) return null; total = Math.max(1, Math.min(inf.addMax, rint(rn.fx[0], rn.fx[1]) - cur)); }
        else { mode = 'all'; total = Math.max(cur, rn.fx[0]); }
        w.anvil = { mode: mode, next: inf.next, total: total, rolled: [] };
        return w.anvil;
    }
    // ハンマー1回：効果を1つロールする。戻り値：{ fx, done, total, finished }
    function hammer(w) {
        const a = w && w.anvil; if (!a) return null;
        const keep = a.mode === 'add' ? (w.effects || []).map(f => f.id) : [], got = a.rolled.map(f => f.id);
        const pool = EFFECTS.filter(e => keep.indexOf(e.id) < 0 && got.indexOf(e.id) < 0);
        if (!pool.length) return null;
        const fx = rollEffect(takeFxBiased(pool, w.bias), w.ilvl || 1, a.next);
        a.rolled.push(fx);
        const finished = a.rolled.length >= a.total;
        if (finished) finishRankUp(w);
        return { fx: fx, done: finished ? a.total : a.rolled.length, total: a.total, finished: finished };
    }
    function finishRankUp(w) {
        const a = w.anvil; if (!a) return false;
        const old = w.rarity, nk = a.next, rn = RARITIES[nk], io = RARITY_ORDER.indexOf(old), ratioFx = (1 + (io + 1) * 0.22) / (1 + io * 0.22);
        if (a.mode === 'add') {
            (w.effects || []).forEach(f => { const e = EFFECT_BY_ID[f.id]; if (!e || e.int) return; let v = f.v * ratioFx; if (e.kind === 'proc' || e.key === 'critRate' || e.key === 'dodge') v = Math.min(v, e.kind === 'proc' ? 0.85 : 0.5); if (e.risk) v = Math.min(v, e.range[1] * 2.2); f.v = Math.round(v * 1000) / 1000; });
            w.effects = (w.effects || []).concat(a.rolled);
        } else w.effects = a.rolled.slice();
        w.rarity = nk; w.exp = 0;
        if (nk === 'mythic' && !w.motion) w.motion = defaultMotion();      // 神話になったら、自分で作れる動き（通常攻撃・必殺技）の初期値が付く
        const minS = rn.sockets[0]; if ((w.sockets | 0) < minS) { w.sockets = minS; w.orbs = Array.isArray(w.orbs) ? w.orbs.slice() : []; while (w.orbs.length < w.sockets) w.orbs.push(null); }
        if (nk === 'mythic' && window.ATT && ATT.ensureSkill) { try { ATT.ensureSkill(w); } catch (e) { /* 抽選できなくても続ける */ } }      // 神話になった瞬間に、細属性の偏りでユニークスキルを抽選する
        applyGrowth(w); delete w.anvil; return true;
    }

    // ---------- 実績の報酬：神話の武器（他のどこからも手に入らない）----------
    //  神話は、レジェンドとは別次元の強さ：基礎ダメージが約2倍（レジェンドの上限は pct 0.5。神話は 2.0〜）、
    //  効果は通常の武器の数倍の値を8〜9個、スロットは6つ。さらに、武器ごとに固有の通常攻撃コンボと必殺技がある（stage.js の MYTHIC_COMBO / MYTHIC_ULT）。
    //  ドロップ・ショップ・作成・昇華・売却のどれからも手に入らない。実績の報酬でだけ手に入る（achievements.js）。
    const MYTHIC_PCT = 2.0;
    const MYTHICS = {
        eternal_serenity: { name: '安寧の剣', prefix: '永久の', type: 'sword', color: '#ff4fd8', ilvl: 50, tag: '永久の安寧を保つもの', boss: 'ゲートキーパー', tech: 'ゲートキーパーの剣／万象開門・千剣',
            desc: '5連の斬撃が剣気を飛ばし、最後は大地を割る。必殺技「永久の安寧」は、画面全体を白で満たして敵を一掃し、体力を回復して3秒間の結界を張る',
            fx: [['atk_up', 0.85], ['crit_rate', 0.25], ['crit_dmg', 1.1], ['aspd', 0.30], ['dr', 0.20], ['lifesteal', 0.08], ['regen', 0.012], ['hp_up', 0.5]] },
        twin_sirius: { name: '双牙', prefix: '天狼の', type: 'twinblade', color: '#4fe8ff', ilvl: 50, tag: '天狼', boss: '次元狼フェンリル・ゼロ', tech: '牙の三連撃／瞬影突進／次元の咆哮',
            desc: '次元狼フェンリルの牙を宿す双刃。「牙の三連撃」のような高速コンボ。必殺技「次元の咆哮・瞬影連牙」は、影のように30回切り抜けたあと、咆哮の衝撃波で薙ぎ払う',
            fx: [['atk_up', 0.65], ['aspd', 0.55], ['crit_rate', 0.30], ['crit_dmg', 0.9], ['move_up', 0.2], ['dodge', 0.12], ['bleed', 0.6]] },
        orbit: { name: 'オルビット', prefix: '聖なる', type: 'halberd', color: '#ffe9a0', ilvl: 50, tag: '星降らす聖者', boss: '星砕きの巨神／熾天使ケルビム', tech: '流星群／光輪の舞',
            desc: '神聖な薙刀。刃のまわりを光の玉が回り、振るたびに光輪が広がる。必殺技「聖星墜天・流星群」は、天から無数の隕石を敵に降らせる',
            fx: [['atk_up', 0.75], ['range_up', 0.45], ['aoe_up', 0.6], ['crit_dmg', 0.8], ['dmg_swarm', 0.6], ['knock_up', 0.5], ['lifesteal', 0.06], ['regen', 0.01]] },
        grandia: { name: '大剣グランディア', prefix: '覇王の', type: 'greatsword', color: '#ffb347', ilvl: 50, tag: '覇王', boss: 'オークの戦将', tech: '戦斧の連撃／突撃の号令',
            desc: 'オークの戦将の戦斧を宿す大剣。一撃ごとに地面が割れる。必殺技「突撃の号令・覇王の進軍」は、6連の衝撃波と最後の大地割りで全てをなぎ倒す',
            fx: [['atk_up', 1.1], ['dmg_boss', 0.8], ['knock_up', 0.8], ['crit_dmg', 1.0], ['hp_up', 0.6], ['def_up', 0.5], ['iframe', 0.3]] },
        muMyou_katana: { name: '太刀・朧', prefix: '無明の', type: 'katana', color: '#ff5a5a', ilvl: 50, tag: '無明', boss: '血の伯爵', tech: '鮮血の十字斬／血の渦',
            desc: '血の伯爵の刃を宿す太刀。必殺技「鮮血の十字斬・血の渦」は、敵ひとりひとりに十字の斬撃を刻み、最後に血の渦で弱った敵を刈り取る',
            fx: [['atk_up', 0.6], ['crit_rate', 0.35], ['crit_dmg', 1.4], ['aspd', 0.35], ['dmg_low', 0.8], ['dash_cdr', 0.4], ['dodge', 0.15]] },
        brionac: { name: '天槍ブリューナク', prefix: '雷霆の', type: 'spear', color: '#fff04f', ilvl: 50, tag: '雷霆', boss: '雷神ガルーダ', tech: '雷光の急降下／落雷の連鎖',
            desc: '雷神ガルーダの雷を宿す槍。必殺技「雷光の急降下・落雷の連鎖」は、3本の雷槍で貫き、最後は落雷を連鎖させる',
            fx: [['atk_up', 0.8], ['range_up', 0.35], ['dmg_boss', 0.6], ['crit_rate', 0.25], ['crit_dmg', 0.9], ['dmg_full', 0.6], ['shock', 0.6]] },
        freikugel: { name: '魔弾フライクーゲル', prefix: '射手の', type: 'pistol', color: '#7dffb0', ilvl: 50, tag: '魔弾の射手', boss: 'メカ・タイタン', tech: 'ガトリング',
            desc: 'メカ・タイタンのガトリングを宿す魔弾の銃。撃つたびに魔弾が増えて追尾する。必殺技「ガトリング・魔弾掃射」は、48発を撃ち尽くす',
            fx: [['atk_up', 0.6], ['aspd', 0.4], ['crit_rate', 0.30], ['crit_dmg', 1.0], ['dmg_swarm', 0.5], ['proj_extra', 2], ['pierce', 2]] },
        asura_fist: { name: '神拳', prefix: '阿修羅の', type: 'fist', color: '#ff8a3d', ilvl: 50, tag: '阿修羅', boss: '鍛冶神ヘパイストス', tech: '火花の連打／神鉄の大槌',
            desc: '鍛冶神ヘパイストスの火花を宿す拳。必殺技「火花の連打・千手観音」は、44連打のあと体力を大きく回復する',
            fx: [['atk_up', 0.9], ['aspd', 0.6], ['lifesteal', 0.10], ['dr', 0.25], ['knock_up', 0.6], ['crit_rate', 0.25], ['stun', 0.25]] },
        thanatos: { name: '冥府の大鎌', prefix: 'タナトスの', type: 'scythe', color: '#9a5aff', ilvl: 50, tag: '終焉の収穫者', boss: '深淵ヲ廻ルモノ', tech: '死神の三連鎌／廻転断ち',
            desc: '深淵ヲ廻ルモノの鎌を宿す大鎌。必殺技「廻転断ち・死神の三連鎌」は、全周を5度刈り取り、弱った敵を即座に刈る',
            fx: [['atk_up', 0.8], ['lifesteal', 0.15], ['dmg_low', 1.0], ['crit_dmg', 1.0], ['regen', 0.015], ['poison', 0.6], ['dmg_swarm', 0.4]] },
        artemis: { name: '流星弓', prefix: 'アルテミスの', type: 'bow', color: '#7dffea', ilvl: 50, tag: '星の射手', boss: '渦の巫女ギャラクシア', tech: '星珠の舞',
            desc: '渦の巫女ギャラクシアの星を宿す弓。必殺技「星珠の舞・星々の裁き」は、40本の矢を星の雨として降らせ、最後に流星を落とす',
            fx: [['atk_up', 0.7], ['range_up', 0.5], ['crit_rate', 0.30], ['crit_dmg', 1.1], ['aspd', 0.30], ['dmg_boss', 0.5], ['proj_extra', 2], ['pierce', 3]] },
        // 不壊の悪魔（無限回廊の最強ボス／サバイバルエリアの巣のボス）を倒すと手に入る、専用の神話武器。武器種は「不壊」だけ
        legend_unbreakable: { name: 'Legend of Unbreakable', prefix: '', type: 'unbreakable', color: '#ff2a4a', ilvl: 50, tag: '不壊', boss: '不壊の悪魔', tech: '不壊の連射／不壊の怒り・全方位照射', source: 'unbreakable',
            desc: '不壊の悪魔の力を宿す、剣でも銃でもない専用の武器。通常攻撃は、自分の周りから7本のレーザーを放ち、近くの敵へ自動で狙いを定めて当てる。必殺技「不壊の怒り・全方位照射」は、自分のまわりのかなり広い範囲に、不壊の悪魔の大技（ぐるりと並んだ砲門から降りそそぐ大量のビーム。撃ち切ったあと、逆回転でもう一度）を放つ',
            fx: [['atk_up', 0.9], ['crit_rate', 0.2], ['crit_dmg', 1.0], ['aspd', 0.3], ['range_up', 0.4], ['dmg_swarm', 0.7], ['dr', 0.15], ['energy_up', 0.5]] },
        // 双界の覇竜ツイン・エレメンタル（大討伐戦のボス）を倒すと手に入る、専用の神話武器。武器種は「双界」だけ
        legend_duality: { name: 'Legend of Duality', prefix: '', type: 'duality', color: '#c06aff', ilvl: 50, tag: '双界', boss: '双界の覇竜ツイン・エレメンタル', tech: '双極斬／双界終焉・紅蓮と氷獄', source: 'raid_duality',
            desc: '双界の覇竜の力を宿す、赤と青に割れた専用の剣。通常攻撃は、炎の斬撃と氷の斬撃をX字に交差させて同時に放ち、2つが重なる正面では「共鳴」して追加ダメージが入る。必殺技「双界終焉・紅蓮と氷獄」は、赤と青の巨大な光刃が逆向きにぐるりと全周を薙ぎ払い、最後に2色が混ざった紫の大爆発を起こす',
            fx: [['atk_up', 0.9], ['crit_rate', 0.2], ['crit_dmg', 1.0], ['aspd', 0.3], ['burn', 0.5], ['freeze', 0.4], ['dmg_boss', 0.5], ['energy_up', 0.5]] },
        // 増殖スライム インクリーズ（大討伐戦 第一幕のボス）を倒すと手に入る、専用の神話武器。武器種は「増殖」だけ
        // ワールドワーム（大討伐戦 第二幕のボス）を倒すと手に入る、専用の神話武器。武器種は「喰らう」だけ
        legend_eater: { name: 'Legend of Eater', prefix: '', type: 'eater', color: '#d8a85a', ilvl: 50, tag: '喰らう', boss: 'ワールドワーム', tech: '大顎の噛みつき／世界喰らい・大顎', source: 'raid_worm',
            desc: '世界を喰らう蟲の牙を宿す、大顎の剣。通常攻撃は、敵を手前へ引き寄せて大顎で噛み砕き、噛むたびに体力を奪う。4段目は周囲の敵を大きく引き寄せて、丸ごと噛み砕く。必殺技「世界喰らい・大顎」は、まず周囲の敵を全部引きずり込んで6回連続で噛み砕き、地割れ、剣舞、大崩壊と続けて世界を喰らい、最後に大爆発を起こして体力を大きく回復する',
            fx: [['atk_up', 0.9], ['crit_dmg', 1.0], ['lifesteal', 0.5], ['aoe_up', 0.8], ['hp_up', 0.6], ['regen', 0.02], ['dmg_boss', 0.7], ['energy_up', 0.5]] },
        legend_increase: { name: 'Legend of Increase', prefix: '', type: 'increase', color: '#5be37a', ilvl: 50, tag: '増殖', boss: '増殖スライム インクリーズ', tech: '増殖斬／増殖の宴・無限分裂', source: 'raid_increase',
            desc: '増殖スライムの力を宿す、緑の雫がしたたる剣。通常攻撃は、斬るたびに「ミニオンのスライム」が生まれる（1体、2体、3体と増え、4段目は王スライムも出る）。スライムは敵に攻撃するたびに分裂してさらに増え、敵を埋め尽くす。必殺技「増殖の宴・無限分裂」は、スライムの大群と巨大な王スライムを呼び出し、剣舞と大崩壊を重ね、最後に大爆発を起こして体力も回復する',
            fx: [['atk_up', 0.9], ['crit_rate', 0.2], ['crit_dmg', 1.0], ['aspd', 0.3], ['poison', 0.5], ['dmg_swarm', 0.7], ['regen', 0.02], ['energy_up', 0.5]] },
        // ネクロマンスド・シャーマン（大討伐戦 第三幕のボス）を倒すと手に入る、専用の神話武器。武器種は「死霊」だけ
        legend_necromance: { name: 'Legend of Necromance', prefix: '', type: 'necromance', color: '#a070ff', ilvl: 50, tag: '死霊', boss: 'ネクロマンスド・シャーマン', tech: '魂刈りの大鎌／魂の理・断絶', source: 'raid_necro',
            desc: '死霊を操る呪術師の力を宿す、紫の炎をまとう大鎌。通常攻撃は、振るたびに「死霊のミニオン」が現れて敵を襲い、当たるたびに体力を吸い取る（1体、1体、2体、4段目は3体）。必殺技「魂の理・断絶」は、死霊の軍勢を6体呼び出し、地割れと無数の魂の刃で戦場を刈り尽くし、最後に大爆発を起こして体力も回復する',
            fx: [['atk_up', 0.9], ['crit_dmg', 1.0], ['lifesteal', 0.5], ['poison', 0.5], ['dmg_swarm', 0.7], ['regen', 0.02], ['dmg_boss', 0.5], ['energy_up', 0.5]] },
        // 機械真王・リレインバー（大討伐戦 第五幕のボス）を倒すと手に入る、専用の神話武器。武器種は「機神」だけ
        legend_relainbar: { name: 'Legend of Relainbar', prefix: '', type: 'relainbar', color: '#7fd8ff', ilvl: 50, tag: '機神', boss: '機械真王・リレインバー', tech: '機兵の追撃／機神の裁き・全弾発射', source: 'raid_machine',
            desc: '機械の王の力を宿す、青い光を走らせる機械剣。通常攻撃は、斬ると同時に「予測ミサイル」を発射する。ミサイルは敵の動きを先読みして着弾点へ飛び、当たるか着弾点に着くと大きな爆発を起こす（1発、2発、2発、4段目は5発の全弾発射）。必殺技「機神の裁き・全弾発射」は、機兵を4体呼び出し、予測ミサイルを20発撃ち込み、大崩壊と大爆発で締めて結界をまとう',
            fx: [['atk_up', 0.9], ['crit_rate', 0.2], ['crit_dmg', 1.0], ['aspd', 0.3], ['range_up', 0.4], ['dmg_boss', 0.7], ['dr', 0.15], ['energy_up', 0.5]] },
        // 魔装合体ヴェルスザーク（大討伐戦 第六幕のボス）を倒すと手に入る、専用の神話武器。武器種は「融合」だけ
        legend_abyss: { name: 'Legend of Abyss', prefix: '', type: 'abysstrident', color: '#b05ad0', ilvl: 50, tag: '深淵', boss: '深淵の大海魔クラーケン', tech: '深淵突き／深淵大海嘯', source: 'raid_kraken',
            desc: '深淵の大海魔の力を宿す三叉槍。突きから墨の追尾弾が放たれ、必殺技は大海嘯と渦で敵を飲み込む',
            fx: [['atk_up', 0.9], ['crit_rate', 0.2], ['crit_dmg', 1.0], ['aspd', 0.3], ['dmg_boss', 0.7], ['dr', 0.15], ['energy_up', 0.5]] },
        legend_ricochet: { name: 'Legend of Ricochet', prefix: '', type: 'magicgun', color: '#ffb04a', ilvl: 50, tag: '跳弾', boss: '跳弾の魔銃士', tech: '早撃ち／跳弾乱舞・ハイヌーン', source: 'raid_gunman',
            desc: '魔銃士の銃。撃つたびに追尾する魔弾が飛び、必殺技は無数の弾丸を浴びせる',
            fx: [['atk_up', 0.9], ['crit_rate', 0.2], ['crit_dmg', 1.0], ['aspd', 0.3], ['dmg_boss', 0.7], ['dr', 0.15], ['energy_up', 0.5]] },
        legend_darkness: { name: 'Legend of Darkness', prefix: '', type: 'nightblade', color: '#8a5aff', ilvl: 50, tag: '常闇', boss: '常闇の黒騎士', tech: '闇斬り／常闇の剣舞', source: 'raid_knight',
            desc: '黒騎士の闇の大剣。斬るたびに体力を吸い、必殺技は踊る刃と闇の爆発',
            fx: [['atk_up', 0.9], ['crit_rate', 0.2], ['crit_dmg', 1.0], ['aspd', 0.3], ['dmg_boss', 0.7], ['dr', 0.15], ['energy_up', 0.5]] },
        legend_gatekeeper: { name: 'Legend of Gatekeeper', prefix: '', type: 'gatekey', color: '#ffd86a', ilvl: 50, tag: '終焉', boss: '終焉の門番ゲートキーパー', tech: '門番の剣／開門・万象終焉', source: 'raid_keeper',
            desc: '門番の剣。斬撃とともに門から弾が飛び、必殺技は弾の雨、剣舞、地割れ、大崩壊を一度に解き放つ',
            fx: [['atk_up', 0.9], ['crit_rate', 0.2], ['crit_dmg', 1.0], ['aspd', 0.3], ['dmg_boss', 0.7], ['dr', 0.15], ['energy_up', 0.5]] },
        legend_fusion: { name: 'Legend of Fusion', prefix: '', type: 'fusion', color: '#ffd86a', ilvl: 50, tag: '融合', boss: '魔装合体ヴェルスザーク', tech: '天魔斬／天魔融合・断罪の双翼', source: 'raid_velzark',
            desc: '天使と悪魔が融合した力を宿す、白金と深紅に割れた剣。通常攻撃は、光の斬撃（体力回復）と魔の斬撃を交互に放ち、魔の斬撃からは「断罪の予測弾」が飛ぶ。3段目は一瞬で踏み込み、4段目は光と魔の予測弾を4発撃つ。必殺技「天魔融合・断罪の双翼」は、光と魔の予測弾を12発撃ち込んだあと、刃の舞、地割れ、大崩壊と続けて戦場を切り裂き、最後に大爆発を起こす',
            fx: [['atk_up', 0.9], ['crit_rate', 0.2], ['crit_dmg', 1.0], ['aspd', 0.3], ['burn', 0.5], ['dmg_boss', 0.7], ['dr', 0.15], ['energy_up', 0.5]] },
        // クリスマスイベント「黒須　三太郎」のタイムアタック上位5名に、イベント終了時に贈られる限定の神話武器。武器種は「聖夜の袋」だけ
        xmas_bag: { name: '白くて大きいプレゼント袋', prefix: '', type: 'xmasbag', color: '#ffffff', ilvl: 50, tag: '聖夜', boss: '黒須　三太郎', tech: '袋落とし／聖夜の大袋・ぶちまけ', source: 'xmas_event',
            desc: '黒須　三太郎の袋を宿す、白くて大きなプレゼント袋。通常攻撃は、敵の頭上から袋を降らせる（1個、2個、3個、4段目は5個）。袋が落ちると、中からミニオン・弾幕・斬撃・継続ダメージゾーンのどれかが飛び出す。必殺技「聖夜の大袋・ぶちまけ」は、小人を呼び出したあと、大量の袋を敵の頭上に降らせてあたり一面に中身をぶちまけ、最後に大爆発を起こして体力も回復する',
            fx: [['atk_up', 0.9], ['crit_rate', 0.2], ['crit_dmg', 1.0], ['aspd', 0.3], ['dmg_swarm', 0.7], ['lifesteal', 0.05], ['regen', 0.02], ['energy_up', 0.5]] },
        yggdrasil: { name: '世界樹の杖', prefix: 'ユグドラシルの', type: 'wand', color: '#6dff8a', ilvl: 50, tag: '世界樹', boss: '嘆きの樹母', tech: '這う根／若木の呼び声',
            desc: '嘆きの樹母の根を宿す杖。必殺技「若木の呼び声・世界樹の根」は、足もとから根を突き上げ、体力も癒やす',
            fx: [['atk_up', 0.9], ['aoe_up', 0.8], ['energy_up', 0.8], ['regen', 0.02], ['hp_up', 0.5], ['crit_dmg', 0.8], ['burn', 0.5], ['freeze', 0.4], ['proj_extra', 1]] }
    };
    Object.keys(MYTHICS).forEach(id => { const m = MYTHICS[id]; BASE_BY_ID['mythic_' + id] = { id: 'mythic_' + id, name: m.name, type: m.type, dmg: 80, tier: 99 }; });      // BASES には入れない（ドロップ抽選に混ざらないように）
    BASE_BY_ID.mythic_serenity = BASE_BY_ID.mythic_eternal_serenity;
    function makeMythic(id) {
        const m = MYTHICS[id || 'eternal_serenity']; if (!m) return null;
        const w = { id: uid(), baseId: 'mythic_' + (id || 'eternal_serenity'), type: m.type, rarity: 'mythic', prefix: m.prefix, baseName: m.name, ilvl: m.ilvl,
            pct: MYTHIC_PCT, dmg: dmgFromPct(MYTHIC_PCT), sockets: 6, orbs: new Array(6).fill(null), source: 'achievement', mythicId: id || 'eternal_serenity', mcolor: m.color, locked: true, createdAt: Date.now(),
            effects: m.fx.map(e => ({ id: e[0], v: e[1] })) };
        w.name = m.prefix ? m.prefix + '＋' + m.name : m.name;
        if (m.source) w.source = m.source;
        return w;
    }
    const makeMythicSerenity = () => makeMythic('eternal_serenity');      // 以前の呼び名（残してある）
    function giveMythic(d, id) {      // 1種類につき1本だけ（すでに持っていたら何もしない）
        id = id || 'eternal_serenity';
        if (!d || !Array.isArray(d.weapons) || !MYTHICS[id]) return null;
        const have = d.weapons.find(x => x.mythicId === id); if (have) return have;
        const w = makeMythic(id); d.weapons.push(w); return w;
    }


    // =========================================================================
    //  神話のオリジナル武器：自分で作る「通常攻撃の動き」と「必殺技」
    //  ・通常攻撃：1〜6段のコンボ。各段の向き・範囲・踏み込み・追加効果・「分身の剣」を選ぶ
    //  ・必殺技：型（連斬・地割れ・貫穿・一斉掃射・大崩壊・流星・十字斬・剣舞）と回数を選ぶ
    //  ・強さは自動で釣り合わせる（威力は「配分」だけを決め、1回の通常攻撃あたり・必殺技1回あたりの合計は常に一定）。派手にしても、強くなりすぎない
    // =========================================================================
    const MOTION_MAX_STEPS = 6, ULT_MAX_PHASES = 4;
    const BLADE_MODES = { strike: '突撃（敵へ飛んで切り刻む）', orbit: '周回（自分のまわりを回る）', sweep: '交差斬り（左右からX字に斬る）', rain: '剣の雨（敵の頭上から降り注ぐ）', spiral: 'らせん（前方へ渦を巻いて進む）', boomerang: 'ブーメラン（弧を描いて飛び、戻る）' };
    const SHAPES = { cone: '斬り（扇）', line: '突き（直線）', smash: '叩きつけ（前方の範囲）', ring: '全周（自分のまわり）', proj: '弾（撃ち出す）' };
    const ULT_KINDS = {
        slash:      { label: '連斬',     desc: '敵に踏み込んで、何度も斬りつける',               min: 8,  max: 40, def: 24, unit: '回' },
        quake:      { label: '地割れ',   desc: '足もとから衝撃波が何度も広がる',                 min: 3,  max: 8,  def: 5,  unit: '波' },
        lance:      { label: '貫穿',     desc: '前方に、扇状の貫く攻撃を何度も撃つ',             min: 3,  max: 8,  def: 5,  unit: '連' },
        volley:     { label: '一斉掃射', desc: '弾（矢）を大量に撃ち出す',                       min: 16, max: 50, def: 30, unit: '発' },
        nova:       { label: '大崩壊',   desc: '自分のまわりを、大きな爆発が包む',               min: 2,  max: 6,  def: 3,  unit: '波' },
        meteor:     { label: '流星',     desc: '天から、敵に隕石を降らせる',                     min: 16, max: 40, def: 26, unit: '発' },
        cross:      { label: '十字斬',   desc: '敵ひとりひとりに、十字の斬撃を刻む',             min: 8,  max: 20, def: 12, unit: '回' },
        bladedance: { label: '剣舞',     desc: '剣が分身して、あたり一面を舞い、敵を切り刻む',   min: 4,  max: 12, def: 8,  unit: '本' }
    };
    const numIn = (v, lo, hi, d) => { v = Number(v); return isFinite(v) ? Math.max(lo, Math.min(hi, v)) : d; };
    const r1 = v => Math.round(v * 10) / 10, r2 = v => Math.round(v * 100) / 100;
    function cleanBlade(b) {
        if (!b || typeof b !== 'object' || !BLADE_MODES[b.mode]) return null;
        return { mode: b.mode, n: Math.round(numIn(b.n, 1, 4, 2)), hits: Math.round(numIn(b.hits, 1, 4, 2)), sz: r1(numIn(b.sz, 0.8, 2, 1)), sp: r1(numIn(b.sp, 0.6, 1.6, 1)) };
    }
    function cleanStep(s) {
        s = s && typeof s === 'object' ? s : {};
        return { w: Math.round(numIn(s.w, 1, 5, 1)), dir: s.dir === -1 ? -1 : 1, r: r2(numIn(s.r, 0.8, 1.6, 1)), a: r2(numIn(s.a, 0.6, 2, 1)), wd: r2(numIn(s.wd, 0.6, 2.2, 1)), cd: r2(numIn(s.cd, 1, 2, 1)),
            shape: SHAPES[s.shape] ? s.shape : '', col: cleanColor(s.col) || '', kb: Math.round(numIn(s.kb, 0, 420, 0)),
            lunge: Math.round(numIn(s.lunge, 0, 60, 0)), wave: s.wave ? r1(numIn(s.wave, 1.3, 2.5, 1.7)) : 0, quake: s.quake ? Math.round(numIn(s.quake, 80, 240, 140)) : 0,
            heal: s.heal ? Math.round(numIn(s.heal, 0.005, 0.03, 0.01) * 1000) / 1000 : 0, xs: Math.round(numIn(s.xs, 0, 5, 0)), homing: !!s.homing, fin: !!s.fin, blades: cleanBlade(s.blades), blades2: cleanBlade(s.blades2) };
    }
    function cleanPhase(p) {
        p = p && typeof p === 'object' ? p : {}; const kind = ULT_KINDS[p.kind] ? p.kind : 'slash', K = ULT_KINDS[kind];
        return { kind: kind, n: Math.round(numIn(p.n, K.min, K.max, K.def)), w: Math.round(numIn(p.w, 1, 5, 1)), sz: r1(numIn(p.sz, 0.7, 1.6, 1)), sp: r1(numIn(p.sp, 0.6, 1.6, 1)) };
    }
    function cleanMotion(m) {
        if (!m || typeof m !== 'object' || !Array.isArray(m.combo) || !m.combo.length) return null;
        const u = m.ult && typeof m.ult === 'object' ? m.ult : {};
        const seq = (Array.isArray(u.seq) && u.seq.length ? u.seq : [{ kind: u.kind, n: u.n }]).slice(0, ULT_MAX_PHASES).map(cleanPhase);      // 昔の形（kind と n だけ）も、1つの段として読む
        const out = { v: 2, combo: m.combo.slice(0, MOTION_MAX_STEPS).map(cleanStep),
            ult: { seq: seq, finale: u.finale !== false, fsz: r1(numIn(u.fsz, 0.7, 1.6, 1)), heal: !!u.heal, guard: !!u.guard, name: cleanName(u.name) || '' } };
        const ak = cleanAtk(m.atk); if (ak) out.atk = ak;      // 「配置で作る通常攻撃」があれば、それも残す
        return out;
    }
    // ---- 配置で作る通常攻撃：近接と遠距離の攻撃を、最大 ATK_MAX_UNITS 個まで自由に置ける。置くほど、1個あたりの威力は下がる ----
    const ATK_MAX_UNITS = 10, TEX_SIZE = 16;
    function cleanTex(p) { const c = cleanPix(p); return c && c.w <= TEX_SIZE && c.h <= TEX_SIZE ? c : null; }      // 弾の絵は 16×16 まで（大きさも形式も厳しく確認する）
    function cleanUnit(u, tex) {
        u = u && typeof u === 'object' ? u : {};
        const kind = u.kind === 'ranged' ? 'ranged' : 'melee';
        const o = { kind: kind, da: Math.round(numIn(u.da, -180, 180, 0)), w: Math.round(numIn(u.w, 1, 5, 1)), dl: r2(numIn(u.dl, 0, 0.5, 0)), col: cleanColor(u.col) || '' };
        if (kind === 'melee') { o.r = r2(numIn(u.r, 0.6, 1.6, 1)); o.arc = r2(numIn(u.arc, 0.4, 2.4, 1.2)); }
        else { o.sp = Math.round(numIn(u.sp, 300, 1000, 640)); o.rg = Math.round(numIn(u.rg, 250, 900, 520)); o.sz = r1(numIn(u.sz, 0.5, 2, 1)); o.d0 = Math.round(numIn(u.d0, 0, 60, 0)); const t = Math.round(numIn(u.tx, -1, ATK_MAX_UNITS - 1, -1)); o.tx = tex[t] ? t : -1; }
        return o;
    }
    function cleanAtk(a) {
        if (!a || typeof a !== 'object' || !Array.isArray(a.units) || !a.units.length) return null;
        const tex = (Array.isArray(a.tex) ? a.tex : []).slice(0, ATK_MAX_UNITS).map(cleanTex);      // 絵が不正な所は null のまま残し、番号がずれないようにする
        return { v: 1, cd: r2(numIn(a.cd, 0.8, 2, 1)), units: a.units.slice(0, ATK_MAX_UNITS).map(u => cleanUnit(u, tex)), tex: tex };
    }
    // 1回の通常攻撃の威力の合計（予算）を、置いた攻撃で分け合う。個数が増えるほど合計は少しだけ増える（+3%ずつ）が、1個あたりは確実に下がる
    function atkPlan(a) {
        const n = a.units.length, B = 1.3 * a.cd * (1 + 0.03 * (n - 1)), sumW = a.units.reduce((t, u) => t + u.w, 0) || 1;
        return { n: n, total: r2(B), per: a.units.map(u => r2(Math.min(6, B * u.w / sumW))), single: r2(1.3 * a.cd) };
    }
    function atkStep(a) {
        const P = atkPlan(a);
        return { m: P.total, cd: a.cd, dir: 1, r: 1, a: 1, units: a.units.map((u, i) => Object.assign({}, u, { m: P.per[i] })) };
    }
    function setAtk(w, atk) {      // 配置の通常攻撃は、いつでも無料で作り直せる。atk が空（null）なら、段ごとのコンボに戻す
        if (!w || !w.custom || w.rarity !== 'mythic') return false;
        const m = cleanMotion(w.motion) || defaultMotion(), a = atk ? cleanAtk(atk) : null;
        if (atk && !a) return false;
        const c = cleanMotion({ combo: m.combo, ult: m.ult, atk: a }); if (!c) return false; w.motion = c; return true;
    }
    function defaultMotion() {
        return cleanMotion({ combo: [{ w: 1, dir: 1 }, { w: 1, dir: -1 }, { w: 2.2, dir: 1, r: 1.3, cd: 1.5, fin: true, quake: 150, blades: { mode: 'sweep', n: 2, hits: 2 } }], ult: { seq: [{ kind: 'slash', n: 24 }], finale: true } });
    }
    function setMotion(w, m) {      // 動きは、いつでも無料で作り直せる（神話のオリジナル武器だけ）
        if (!w || !w.custom || w.rarity !== 'mythic') return false;
        const c = cleanMotion(m); if (!c) return false;
        if (m && m.atk === undefined && w.motion && w.motion.atk) { const ak = cleanAtk(w.motion.atk); if (ak) c.atk = ak; }      // コンボを作り直しても、配置の通常攻撃は残す
        w.motion = c; return true;
    }
    // 1回の攻撃あたりの威力の合計が一定になるように、配分（w）から実際の倍率（m）を決める。分身の剣は、1本につき 0.5 ぶんの威力を持つ（1体の敵に当てられる回数にも上限 cap がある）
    function bladeTicks(b) { return b.mode === 'orbit' ? Math.max(1, Math.floor((1.0 + 0.35 * b.hits) / 0.15 * 0.5)) : b.hits; }
    function motionCombo(w) {
        const m = w && w.rarity === 'mythic' && w.custom ? cleanMotion(w.motion) : null; if (!m) return null;
        if (m.atk && m.atk.units.length) return [atkStep(m.atk)];      // 配置で作った通常攻撃（1回の攻撃に、置いた攻撃が全部入る）
        const K = 1.3, ex = s => (s.wave ? 0.6 : 0) + (s.quake ? 0.5 : 0) + (s.blades ? 0.5 * s.blades.n : 0) + (s.blades2 ? 0.5 * s.blades2.n : 0) + (s.xs || 0) * 0.15;
        const sumCd = m.combo.reduce((a, s) => a + s.cd, 0), sumW = m.combo.reduce((a, s) => a + s.w * (1 + ex(s)), 0);
        return m.combo.map(s => {
            const mm = Math.min(6, K * sumCd * s.w / sumW), o = { m: r2(mm), dir: s.dir, r: r2(s.r * (s.fin ? 1.25 : 1)), a: r2(s.a * (s.fin ? 1.3 : 1)), cd: s.cd };
            if (s.wd !== 1) o.w = s.wd;
            if (s.fin) { o.fin = true; o.kn = 3; }
            if (s.kb) o.knb = s.kb;
            if (s.shape) o.shape = s.shape; if (s.col) o.col = s.col;
            if (s.lunge) o.lunge = s.lunge; if (s.wave) o.wave = s.wave; if (s.quake) o.quake = s.quake; if (s.heal) o.heal = s.heal; if (s.xs) o.xs = s.xs; if (s.homing) o.homing = true;
            [['blades', 'bm'], ['blades2', 'bm2']].forEach(p => { const b = s[p[0]]; if (!b) return; o[p[0]] = { mode: b.mode, n: b.n, hits: b.hits, sz: b.sz, sp: b.sp, cap: bladeTicks(b) }; o[p[1]] = Math.max(0.005, Math.round(0.5 * mm / bladeTicks(b) * 10000) / 10000); });
            return o;
        });
    }
    function motionUlt(w) {      // 必殺技の合計威力も一定（段ごとの配分で分け合う。終幕の爆発・回復・結界を付けると、そのぶん本体が少し弱くなる）
        const m = w && w.rarity === 'mythic' && w.custom ? cleanMotion(w.motion) : null; if (!m) return null;
        const u = m.ult, main = 31 - (u.finale ? 5 : 0) - (u.heal ? 4 : 0) - (u.guard ? 2 : 0), sumW = u.seq.reduce((a, p) => a + p.w, 0), R = x => Math.max(0.03, Math.round(x * 1000) / 1000);
        const phase = (p, share) => {
            const n = p.n, sz = p.sz, sp = p.sp, G = x => Math.round(x * sp);
            switch (p.kind) {
                case 'quake':  return { st: 'quake', waves: n, gap: G(170), radius: Math.round(240 * sz), kn: 360, mult: R(share / n) };
                case 'lance':  return { st: 'lance', len: Math.round(560 * sz), width: 60, fan: 3, rep: n, gap: G(120), mult: R(share / (3 * n)) };
                case 'volley': return { st: 'volley', n: n, gap: G(34), sky: false, mult: R(share / n) };
                case 'nova':   return { st: 'nova', radius: Math.round(300 * sz), waves: n, wind: G(450), mult: R(share / n) };
                case 'meteor': return { st: 'meteor', n: n, gap: G(70), radius: Math.round(95 * sz), wind: G(800), mult: R(share / n) };
                case 'cross':  return { st: 'cross', n: n, gap: G(95), len: Math.round(560 * sz), width: 46, mult: R(share / n) };
                case 'bladedance': return { st: 'bladedance', n: n, dur: 3.2, sz: sz, mult: R(share / (n * 7)) };
                default:       return { st: 'slash', n: n, gap: G(50), mult: R(share / n), range: r2(1.3 * sz), arc: 2.2, blink: 120 };
            }
        };
        const subs = u.seq.map(p => phase(p, main * p.w / sumW));
        const U = subs.length === 1 ? subs[0] : { st: 'seq', phases: subs };
        U.name = u.name || (subs.length === 1 ? '神話の' + ULT_KINDS[u.seq[0].kind].label : '神話の連技');
        if (u.finale) U.finale = { radius: Math.round(400 * u.fsz), mult: 5 }; if (u.heal) U.heal = 0.2; if (u.guard) U.guard = 2;
        return U;
    }

    window.HW = {
        RARITIES, RARITY_ORDER, TYPES, BASES, BASE_BY_ID, EFFECTS, EFFECT_BY_ID,
        roll, pickRarity, rIdx, MYTHICS, MYTHIC_PCT, makeMythic, makeMythicSerenity, giveMythic, displayName, describeEffect, orbToEffects, aggregate, rarityOf,
        DEX_TYPES, load, save, syncLegacy, getEquipped, sellValue, sellWeapon, socketOrb, unsocketOrb, returnOrbs,
        STORAGE_LIMIT, typesOfWorld,
        HIT_BASE, PCT_CAP, pctLabel, studyGrowthMult, bulkTargets, bulkSell,
        FORGE_NAME_MAX, forgeCost, forgeRarityForCoins, cleanName, availableTypes, forgeOriginal, typeChangeCost, changeType,
        MAX_SOCKETS, SPECIAL_ITEMS, SPECIAL_ORDER, itemCount, addItem, takeItem, canAddSocket, addSocket, canUpgradeRarity, canUpgradePlus, canUseCrystal, upgradePlus, upgradeRarity, rerollWeaponEffects, rewriteEffectValue, PLUS_MAX, PLUS_STEP,
        TAGS, TAG_ORDER, matTags, biasTop, KIT_NEED_COUNT, KIT_NEED_VALUE, kitValue, makeKit, cleanPix, cleanColor, cleanSize, SIZE_MIN, SIZE_MAX, PIX_MAX_W, PIX_MAX_H, PIX_CHARS, GROW_CAP, growCap, ensureGrowth, growFrac, applyGrowth, expOfMaterial, feedMaterial, forgeFromKit, setLook, MYTHIC_FORGE, MOTION_MAX_STEPS, ULT_MAX_PHASES, BLADE_MODES, SHAPES, ULT_KINDS, cleanMotion, defaultMotion, setMotion, cleanAtk, atkPlan, setAtk, ATK_MAX_UNITS, TEX_SIZE, motionCombo, motionUlt, rankUpInfo, startRankUp, hammer, finishRankUp
    };
})();
