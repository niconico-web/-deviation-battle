// ============================================================
//  field-layers.js ― フィールドの「層（世界）」の定義。サーバー（FieldManager.js）とクライアント（field.js・field-npcs.js）が同じ表を読む
// ------------------------------------------------------------
//  ・層1が、いまの世界（はじまりの大陸）。層2〜5は、ゲートキーパーを倒した人だけが、祭壇の扉から行ける別の層
//  ・どの層も、地形（4×4のマス・町・ダンジョン・ボスの巣）は同じ。地域の名前・魔物の名前・強さ・色合い・NPCが変わる
//  ・このファイルは、ブラウザでもサーバー（node の vm）でも読めるように、道具（window の機能など）には頼らない
//  ・数字を変えたいときは、ここだけ触ればよい
//    prefix：魔物の名前の頭につける言葉　lvAdd：推奨レベルの上乗せ　reqBase：地域1の「必要な力」　reqSpan：地域15で何倍になるか　tint：地面の色合い
//    hpMul：魔物の体力の倍率（倒すのに必要な攻撃回数が増える）　loot：素材の量の倍率
// ============================================================
(function (global) {
    'use strict';
    const LAYERS = [
        null,
        { id: 1, name: 'はじまりの大陸', short: '第一世界', prefix: '', lvAdd: 0, reqBase: 250, reqSpan: 1200, tint: null, hpMul: 1, loot: 1,
          zones: ['はじまりの町', '草原', '古の森', '荒野の戦場', '岩山', '呪われた沼地', '灼熱の砂漠', '氷の遺跡', '雷鳴の峡谷', '火山地帯', '深海の海岸', '廃墟の要塞', '夜霧の墓地', '天空城', '堕天の廃教会', '深淵の裂け目'] },
        { id: 2, name: '霧幻の大陸', short: '第二世界', prefix: '霧の', lvAdd: 40, reqBase: 300000, reqSpan: 6, tint: '#7a8fb0', hpMul: 1.6, loot: 1.5,
          zones: ['霧の船着場', '白霧の草海', '幻惑の樹海', '錆びた古戦場', '蒼嶺の山麓', '毒霧の湿原', '蜃気楼の砂海', '氷晶の回廊', '雷哭の断崖', '紅蓮の火口', '潮鳴りの入江', '朽ちた城塞', '幽霊船の墓場', '浮遊する神殿', '黒き聖堂', '星淵の裂け目'] },
        { id: 3, name: '機巧の大陸', short: '第三世界', prefix: '機巧の', lvAdd: 80, reqBase: 420000, reqSpan: 6, tint: '#8a8f99', hpMul: 2.2, loot: 2,
          zones: ['歯車の港町', '鉄錆の平原', '油煙の森', '砲声の荒野', '鋼鉄の連峰', '廃液の沼', '熱砂の工廠', '凍結炉心', '電光の渓谷', '溶鉱炉の街', '冷却水の海', '無人の要塞', 'スクラップの墓場', '空中艦橋', '沈黙の聖堂', '機神の裂け目'] },
        { id: 4, name: '神々の大陸', short: '第四世界', prefix: '神域の', lvAdd: 120, reqBase: 590000, reqSpan: 6, tint: '#c9b27a', hpMul: 2.9, loot: 2.5,
          zones: ['神殿の門前町', '黄金の草原', '神樹の森', '戦神の闘技野', '霊峰の頂', '穢れた泉', '太陽の砂海', '氷神の庭', '雷神の峡谷', '炎神の火床', '海神の湾', '神々の廃墟', '英霊の墓所', '天界の城', '堕神の聖堂', '混沌の裂け目'] },
        { id: 5, name: '星海の大陸', short: '第五世界', prefix: '星界の', lvAdd: 160, reqBase: 830000, reqSpan: 6, tint: '#6a5aa8', hpMul: 3.6, loot: 3,
          zones: ['星見の港', '星屑の平原', '銀河の樹海', '流星の古戦場', '隕鉄の山脈', '暗黒物質の沼', '恒星の砂漠', '絶対零度の氷原', '超新星の渓谷', '恒星炉', '重力の海', '軌道の廃墟', '星屑の墓場', '天球の城', '虚無の聖堂', '時空の裂け目'] }
    ];
    // 層 layer の地域 zone（0〜15）の「必要な力」。層1は従来の式。層2以降は、前の層の終わりから、なだらかにつながる
    function reqOf(zone, layer) {
        const L = LAYERS[layer] || LAYERS[1], z = Math.max(1, Math.min(15, zone));
        return L.reqBase * Math.pow(L.reqSpan, (z - 1) / 14);
    }
    const api = { LAYERS: LAYERS, MAX: LAYERS.length - 1, reqOf: reqOf, get: (n) => LAYERS[Math.max(1, Math.min(LAYERS.length - 1, n | 0 || 1))] };
    global.FIELD_LAYERS = api;
    if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
