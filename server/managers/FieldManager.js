'use strict';
// ============================================================
// FieldManager.js ― 「全部つながった1つの世界」（オーバーワールド）
//
//  ・世界は 4×4 のマスに分かれ、既存の15地域＋町が、蛇行する順番（町→草原→森→…→深淵）で隣り合って並ぶ。
//    ゲートも読み込みもなく、歩いてそのまま隣の地域に入れる。ダンジョンも地図の中（壁で囲まれた区域＋入口）にある。
//  ・モンスター／ボスは「サーバーが」動かす（端末ごとに位置がずれない）。
//  ・部屋（チャンネル）は最大 CHANNEL_CAP 人。満員なら次の部屋へ。
//
//  【パフォーマンスの工夫】
//   1. 空間をチャンク(600px)に分け、モンスターは「プレイヤーの近く(±2チャンク)」にいるものだけ動かす。遠くのモンスターはCPUを一切使わない。
//   2. 人のいない部屋は、タイマーも世界も丸ごと破棄する（メモリ・CPUとも0）。
//   3. 配信は「そのプレイヤーの周り(±1チャンク)」にいるモンスターだけ、かつ「前回から変化したぶんだけ」の差分。数値は整数に丸める。
//   4. 配信は volatile（詰まっている相手には送らず捨てる。位置は次の更新で上書きされる）。
//   5. ホットループでは新しいオブジェクトを作らない（Mapの再利用・数値のスタンプで差分判定）。
//
//  【当たり判定・ダメージ】
//   ・プレイヤーの与ダメージは、サーバーが「プレイヤーのレベル」と「その地域の推奨レベル」から決める（端末の申告値は信用しない）。
//     ＊装備の強さを反映するには、アイテムをサーバーで管理する必要がある（次の段階）。
//   ・プレイヤーが受けるダメージは「最大HPの何割か」で送る（ステータスの桁が違っても成り立つ）。
//   ・移動は、速度を超えたワープをサーバーが補正する。
// ============================================================
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const FieldCombat = require('./FieldCombat');
const Ecology = require('./FieldEcology');      // 魔物の生態系（狩る・逃げる・眠る・仲間を呼ぶ…）。中身は FieldEcology.js
const FL = require('../../client/js/field-layers.js');      // 層（世界）の表。クライアントと同じファイルを読む

// ---------- 世界のレイアウト（client/js/field.js と同じ値） ----------
const CELL_W = 8200, CELL_H = 5700, COLS = 4, ROWS = 4;      // 1マス＝以前(2600×1800)の約3.2倍の幅と高さ。世界全体の面積は約10倍
const WORLD_W = CELL_W * COLS, WORLD_H = CELL_H * ROWS;
const TOWN_OFF = { x: 500, y: 400 };
const SPAWN = { x: TOWN_OFF.x + 900, y: TOWN_OFF.y + 500 };
const ZONE_IDS = ['town_main', 'grassland', 'forest', 'wasteland', 'mountain', 'swamp', 'desert', 'ice_lab', 'canyon', 'volcano', 'deep_sea', 'ruins', 'graveyard', 'sky_castle', 'fallen_church', 'abyssal_rift'];
const ZONE_NAMES = ['はじまりの町', '草原', '古の森', '荒野の戦場', '岩山', '呪われた沼地', '灼熱の砂漠', '氷の遺跡', '雷鳴の峡谷', '火山地帯', '深海の海岸', '廃墟の要塞', '夜霧の墓地', '天空城', '堕天の廃教会', '深淵の裂け目'];
const DUN = { x: 3700, y: 2600, w: 620, h: 520 };      // ダンジョン区域（マス内の座標）
const LAIR = { x: 2400, y: 1500 };                       // 地域ボスの巣（マス内の座標）

// 町の安全地帯（町の建物の周り）。町のあるマスの残りは、やさしい敵のいる原っぱ
const SAFE = { x: TOWN_OFF.x - 200, y: TOWN_OFF.y - 200, w: 2000, h: 1500 };
// 各地域の町：危険すぎる地域（11以降）には作らない。町の中は安全地帯で、ホームポイント・道具屋・露店広場がある（client/js/field.js と同じ配置）
const TOWN_ZONES = [2, 4, 6, 9, 10], TOWN_REL = { x: 700, y: 3300, w: 1800, h: 1200 };
const TOWN_RECTS = [], HOME_SPOTS = [{ x: 1400 + 130, y: 900 + 100 }];      // ホームポイントの水晶の位置（町ごと）
function isSafe(x, y) {
    if (x >= SAFE.x && x <= SAFE.x + SAFE.w && y >= SAFE.y && y <= SAFE.y + SAFE.h) return true;
    for (let i = 0; i < TOWN_RECTS.length; i++) { const r = TOWN_RECTS[i]; if (x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h) return true; }
    return false;
}
function initTowns() {
    TOWN_ZONES.forEach(z => { const o = cellOrigin(z); TOWN_RECTS.push({ x: o.x + TOWN_REL.x, y: o.y + TOWN_REL.y, w: TOWN_REL.w, h: TOWN_REL.h }); HOME_SPOTS.push({ x: o.x + TOWN_REL.x + 900, y: o.y + TOWN_REL.y + 560 }); });
}
function cellOfZone(i) { const row = Math.floor(i / COLS), k = i % COLS; return { col: row % 2 === 0 ? k : COLS - 1 - k, row: row }; }
function zoneAt(x, y) {
    const col = Math.max(0, Math.min(COLS - 1, Math.floor(x / CELL_W))), row = Math.max(0, Math.min(ROWS - 1, Math.floor(y / CELL_H)));
    return row * COLS + (row % 2 === 0 ? col : COLS - 1 - col);
}
function cellOrigin(zone) { const c = cellOfZone(zone); return { x: c.col * CELL_W, y: c.row * CELL_H }; }
const recLevel = (zone) => Math.round(3 + zone * 6.5);      // その地域の推奨レベル（1:約10 … 15:約100）
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
// その地域の「推奨ステータス合計」。ステージの推奨合計（stage-data.js の reqTotal：250 … 最終ボス 300000）と同じ指数カーブ
const reqOf = (zq) => zq <= 15 ? 250 * Math.pow(300000 / 250, (clamp(zq, 1, 15) - 1) / 14) : FL.reqOf(zq - 15 * (Math.ceil(zq / 15) - 1), Math.ceil(zq / 15));      // zq：層1は地域の番号そのもの。層2以降は 15×(層-1)＋地域
const fallbackT = (level) => reqOf(clamp((level - 3) / 6.5, 1, 15));      // ビルドが届く前は、レベルから推定
const powerT = (p) => (p.build && p.build.T) || fallbackT(p.level);
// 強さ係数：自分の合計 ÷ その地域の推奨合計。弱すぎ・強すぎは頭打ち（申告をごまかしても最大 ×4）
const powerFactor = (p, zq) => clamp(powerT(p) / reqOf(zq), 0.12, 4);
const zqOf = (layer, zone) => layer > 1 ? 15 * (layer - 1) + Math.max(1, zone) : zone;      // 層と地域から、強さの目盛り（zq）を出す

// ---------- 調整用の定数 ----------
const CHANNEL_CAP = 16;             // 1つの部屋の最大人数
const TICK_MS = 200;                // モンスターの更新間隔（5回/秒）
const CHUNK = 600;                  // 空間分割の大きさ
const AWAKE = 2;                    // プレイヤーの周り何チャンクのモンスターを動かすか
const VIEW = 1;                     // プレイヤーの周り何チャンクのモンスターを配信するか
const HERD_SIZE = 8, HERD_R = 260;      // 魔物は、8体ずつ、半径260pxほどの範囲にかたまって暮らす
const MOBS_PER_ZONE = 64;           // 地域が広くなったぶん、敵も増やす
const PLAYER_SPEED = 210;           // クライアントの歩く速さ（world.js の MOVE_SPEED と同じ）
const ATK_RANGE = 150;              // プレイヤーの攻撃が届く距離
const ATK_GAP_MS = 260;             // 攻撃の最短間隔
const BOSS_GAP_MS = [8 * 60000, 14 * 60000];      // ランダム出現のフィールドボスの間隔
const FIELD_BOSS_LIFE_MS = 12 * 60000;
// 種類：0=通常 1=精鋭(ダンジョン内) 2=ダンジョンの主 3=地域ボス 4=ランダム出現のフィールドボス
const HITS_TO_KILL = [4, 8, 24, 48, 110, 600, 8];      // 5＝緊急ニグス（フィールドに出る強化版ボス）
const RESPAWN_MS = [25000, 90000, 120000, 180000, 0, 0];
const HURT_PCT = [0.05, 0.08, 0.12, 0.15, 0.18, 0.22];      // 1回の攻撃が最大HPの何割か（基準）
const HURT_GAP_S = [1.3, 1.2, 1.5, 1.8, 1.8, 1.5];
const EMG_HOURS = [13, 15, 17, 20, 22];      // 緊急ニグスの出現時刻（JST。client/js/progression.js・PushManager.js と同じ）
const EMG_LIFE_MS = 30 * 60000;              // 出現してからの滞在時間
const EMG_WEAK_LV = 50;                      // このレベル以下は、緊急ニグスにほとんどダメージを与えられない
const EMG_WEAK_MUL = 0.01;

// ---------- モンスター／ボスの元データ（client/js/monsters.js をそのまま読む。1か所の定義を共有） ----------
let TPL = [], BOSSES = {};
(function loadData() {
    try {
        const src = fs.readFileSync(path.join(__dirname, '../../client/js/monsters.js'), 'utf8');
        const sb = { window: {}, console: { log() { }, warn() { }, error() { } } };
        vm.createContext(sb);
        vm.runInContext(src + '\n;this.__M = (typeof MONSTERS !== "undefined") ? MONSTERS : null; this.__B = (typeof REGION_BOSS !== "undefined") ? REGION_BOSS : null;', sb, { timeout: 2000 });
        if (Array.isArray(sb.__M)) TPL = sb.__M.map(m => ({ id: m.id, name: m.name, icon: m.icon || '👾', color: m.color || '#4CAF50', size: m.size || 24, speed: m.moveSpeed || 50, level: m.level || 1 })).sort((a, b) => a.level - b.level);
        if (sb.__B && typeof sb.__B === 'object') BOSSES = sb.__B;
    } catch (e) { console.warn('[Field] monsters.js を読めませんでした（既定の表を使います）:', e.message); }
    if (!TPL.length) TPL = [{ id: 'slime', name: 'スライム', icon: '🟢', color: '#4CAF50', size: 20, speed: 30, level: 1 }, { id: 'wolf', name: 'ウルフ', icon: '🐺', color: '#795548', size: 28, speed: 80, level: 5 }, { id: 'golem', name: 'ゴーレム', icon: '🗿', color: '#888', size: 34, speed: 40, level: 10 }];
})();
// 地域ごとに使うモンスター（難易度順に並べた表から、地域の進み具合に合わせて3種類）
function zoneTemplates(zone) {
    const n = TPL.length, c = Math.round((zone - 1) / 14 * (n - 1)), out = [];
    for (let k = -1; k <= 1; k++) out.push(Math.max(0, Math.min(n - 1, c + k)));
    return Array.from(new Set(out));
}
function bossInfo(zone) {
    const b = BOSSES[ZONE_IDS[zone]] || {};
    return { name: b.name || (ZONE_NAMES[zone] + 'の主'), icon: b.icon || '👹' };
}

// ---------- チャンネル（部屋） ----------
let io = null, nextChannelNo = 1;
const channels = new Map();      // id -> channel
const chunkKey = (cx, cy) => cy * 64 + cx;
Ecology.init({ CHUNK: CHUNK, chunkKey: chunkKey, cellOrigin: cellOrigin, step: (m, x, y, sp, dt) => step(m, x, y, sp, dt), nearestPlayer: (ch, x, y, r, box) => nearestPlayer(ch, x, y, r, box),
    isSafe: (x, y) => isSafe(x, y), inRect: (x, y, a, b, w, h) => inRect(x, y, a, b, w, h), get DUN() { return DUN; }, get LAIR() { return LAIR; },
    makeStruct: (ch, type, x, y, builder) => makeStruct(ch, type, x, y, builder), removeMob: (ch, m) => removeMob(ch, m), toPlayer: (p, ev, d) => toPlayer(p, ev, d),
    toChannel: (ch, ev, d) => toChannel(ch, ev, d), rechunk: (ch, m) => rechunk(ch, m), get layers() { return FL; } });

function newMob(ch, o) {
    const m = {
        id: ch.nextMobId++, kind: o.kind, tpl: o.tpl | 0, zone: o.zone, zq: o.zq != null ? o.zq : o.zone, nm: o.nm || '', ic: o.ic || '', sz: o.sz || 24, col: o.col || '#888', lv: o.lv || 1,
        x: o.x, y: o.y, hx: o.x, hy: o.y, wr: o.wr || 160, lr: o.lr || 520, spd: o.spd || 50, sealed: !!o.sealed,
        hp: 100, hk: o.hk || HITS_TO_KILL[o.kind], st: 0, tx: o.x, ty: o.y, wt: Math.random() * 3, cd: 1 + Math.random(), tgt: null,
        dead: false, rt: 0, contrib: new Map(), cx: Math.floor(o.x / CHUNK), cy: Math.floor(o.y / CHUNK), expire: o.expire || 0, box: o.box || null
    };
    const key = chunkKey(m.cx, m.cy);
    let arr = ch.chunks.get(key); if (!arr) { arr = []; ch.chunks.set(key, arr); }
    arr.push(m); ch.mobs.set(m.id, m);
    return m;
}
// 魔物が建てる建物（kind 6 の魔物として扱う。プレイヤーが攻撃して壊せる。動かない・襲わない）
function makeStruct(ch, type, x, y, builder) {
    const T = Ecology.STRUCTS[type]; if (!T) return null;
    const m = newMob(ch, { kind: 6, zone: builder.zone, zq: builder.zq, nm: T.nm, ic: T.ic, col: T.col, sz: T.sz, lv: builder.lv, x: x, y: y, spd: 0, wr: 0, lr: 0, hk: T.hk });
    m.sk = type; m.grp = builder.eco; m.clan = builder.clan || null; m.stock = 0; m.alarmAt = 0; m.builtAt = Date.now();
    (ch.structs || (ch.structs = [])).push(m);
    return m;
}
function rechunk(ch, m) {
    const cx = Math.floor(m.x / CHUNK), cy = Math.floor(m.y / CHUNK);
    if (cx === m.cx && cy === m.cy) return;
    const old = ch.chunks.get(chunkKey(m.cx, m.cy)); if (old) { const i = old.indexOf(m); if (i >= 0) old.splice(i, 1); }
    m.cx = cx; m.cy = cy; const key = chunkKey(cx, cy); let arr = ch.chunks.get(key); if (!arr) { arr = []; ch.chunks.set(key, arr); } arr.push(m);
}
function removeMob(ch, m) {
    ch.mobs.delete(m.id);
    const arr = ch.chunks.get(chunkKey(m.cx, m.cy));
    if (arr) { const i = arr.indexOf(m); if (i >= 0) arr.splice(i, 1); }
}

function populate(ch) {
    const LY = FL.get(ch.layer || 1), LP = LY.prefix, LA = LY.lvAdd, lay = LY.id, hkMul = LY.hpMul;      // 層：魔物の名前の頭・推奨レベルの上乗せ・体力の倍率
    for (let z = 0; z < ZONE_IDS.length; z++) {
        const org = cellOrigin(z), tpls = zoneTemplates(z), zq = zqOf(lay, z);
        // 通常モンスター：ダンジョン区域・ボスの巣・町の安全地帯を避けて、マス全体にまんべんなく
        // 魔物は、8体ずつの「群れの居場所」にかたまって暮らす（草食・襲撃者・捕食者が同じ場所にいるので、狩り・逃走・仲間呼びが起きる）
        const bad = (x, y) => isSafe(x, y) || inRect(x - org.x, y - org.y, DUN.x - 100, DUN.y - 100, DUN.w + 200, DUN.h + 200) || Math.hypot(x - org.x - LAIR.x, y - org.y - LAIR.y) < 220 || x < org.x + 200 || x > org.x + CELL_W - 200 || y < org.y + 200 || y > org.y + CELL_H - 200;
        // 魔物は、8体ずつの「群れ」。群れは2つずつ隣り合って暮らす（隣どうしの群れは、縄張り争い・戦争になる）。
        // 群れの6体は同じ種類（群れの主役）＋ 2体は、ほかの種類の「はぐれ者」（狩りの獲物・捕食者になる）。長が1体（精鋭）つく
        let ccx = 0, ccy = 0, prevC = null, clan = null;
        for (let i = 0; i < MOBS_PER_ZONE; i++) {
            const h = Math.floor(i / HERD_SIZE), j = i % HERD_SIZE;
            let x, y, tries = 0;
            if (j === 0) {
                do {
                    if (h % 2 === 1 && prevC) { const a0 = Math.random() * 6.2832, rr = 540 + Math.random() * 160; ccx = prevC.x + Math.cos(a0) * rr; ccy = prevC.y + Math.sin(a0) * rr; }
                    else { ccx = org.x + 400 + Math.random() * (CELL_W - 800); ccy = org.y + 400 + Math.random() * (CELL_H - 800); }
                    tries++;
                } while (tries < 40 && bad(ccx, ccy));
                prevC = { x: ccx, y: ccy }; tries = 0;
                clan = Ecology.clanFor(ch, z + ':' + h, z, null, ccx, ccy);
            }
            do {
                const a = Math.random() * 6.2832, rr = Math.sqrt(Math.random()) * HERD_R; x = ccx + Math.cos(a) * rr; y = ccy + Math.sin(a) * rr; tries++;
            } while (tries < 20 && bad(x, y));
            if (tries >= 20) { x = ccx; y = ccy; }
            const core = j < HERD_SIZE - 2, dom = tpls[h % tpls.length], ti = core ? dom : tpls[(h + 1 + (j - (HERD_SIZE - 2))) % tpls.length];
            const t = TPL[ti];
            const mob = newMob(ch, { kind: 0, tpl: TPL.indexOf(t), zone: z, zq: zq, nm: LP + t.name, ic: t.icon, col: t.color, sz: t.size, lv: recLevel(z) + LA + ((i % 3) - 1) * 2, x: x, y: y, spd: Math.max(40, Math.min(110, t.speed * 1.4)), wr: 170, lr: 480, hk: Math.round(HITS_TO_KILL[0] * hkMul) });
            Ecology.adopt(mob, t.name);      // 食性・性格のグループに入れる
            if (core) { if (!clan.eco) clan.eco = mob.eco; Ecology.joinClan(ch, mob, clan); }
            if (j === HERD_SIZE - 1) {      // 群れの長（精鋭）：群れの中心にいる。倒すと、その群れに支配されていた群れが解放される
                const lt = TPL[dom];
                const ld = newMob(ch, { kind: 1, tpl: TPL.indexOf(lt), zone: z, zq: zq, hk: Math.round(HITS_TO_KILL[1] * hkMul * 1.6), nm: '\u3008\u7fa4\u308c\u306e\u9577\u3009' + LP + lt.name, ic: lt.icon, col: '#c76b2a', sz: lt.size + 10, lv: recLevel(z) + LA + 3, x: ccx, y: ccy, spd: Math.max(45, Math.min(100, lt.speed * 1.3)), wr: 170, lr: 480 });
                Ecology.makeLeader(ch, clan, ld);
            }
        }
        if (z === 0) continue;      // はじまりの町のマスには、ダンジョンも地域ボスもない
        // ダンジョン区域：精鋭 ×5 ＋ 主 ×1
        const dx = org.x + DUN.x, dy = org.y + DUN.y;
        for (let i = 0; i < 5; i++) {
            const t = TPL[tpls[tpls.length - 1]];
            newMob(ch, { kind: 1, tpl: TPL.indexOf(t), zone: z, zq: zq, hk: Math.round(HITS_TO_KILL[1] * hkMul), nm: '精鋭の' + LP + t.name, ic: t.icon, col: '#d4a017', sz: t.size + 6, lv: recLevel(z) + LA + 4, x: dx + 110 + Math.random() * (DUN.w - 340), y: dy + 70 + Math.random() * (DUN.h - 140), spd: Math.max(50, t.speed * 1.5), wr: 90, lr: 170, box: { x: dx + 30, y: dy + 30, w: DUN.w - 60, h: DUN.h - 60 } });
        }
        const bi = bossInfo(z);
        newMob(ch, { kind: 2, zone: z, zq: zq, hk: Math.round(HITS_TO_KILL[2] * hkMul), nm: LP + '洞窟の主', ic: '🦇', col: '#7b3fa0', sz: 54, lv: recLevel(z) + LA + 6, x: dx + DUN.w - 140, y: dy + DUN.h / 2, spd: 70, wr: 50, lr: 190, box: { x: dx + 30, y: dy + 30, w: DUN.w - 60, h: DUN.h - 60 } });
        // 地域ボス：封印されていて、ダンジョンの主を倒して手に入る「封印の欠片」がないと傷つけられない
        newMob(ch, { kind: 3, zone: z, zq: zq, hk: Math.round(HITS_TO_KILL[3] * hkMul), nm: lay > 1 ? LP + (LY.zones[z] || '') + 'の主' : bi.name, ic: bi.icon, col: '#c0392b', sz: 78, lv: recLevel(z) + LA + 10, x: org.x + LAIR.x, y: org.y + LAIR.y, spd: 80, wr: 60, lr: 360, sealed: lay === 1 });      // 層2以降は、封印なし（封印の欠片の仕組みは、第一世界だけ）
    }
}
function inRect(x, y, rx, ry, rw, rh) { return x >= rx && x <= rx + rw && y >= ry && y <= ry + rh; }

function createChannel(layer) {
    if (!TOWN_RECTS.length) initTowns();
    const ch = { id: 'overworld#' + (nextChannelNo++), layer: FL.get(layer).id, corpses: [], structs: [], players: new Map(), mobs: new Map(), chunks: new Map(), nextMobId: 1, timer: null, nextBossAt: Date.now() + 90000 + Math.random() * 120000, fieldBoss: null, emgBoss: null, emgKey: '', stalls: new Map(), shots: [], shotNo: 1, stamp: 0, pend: [] };
    populate(ch);
    channels.set(ch.id, ch);
    return ch;
}
function destroyChannel(ch) { if (ch.timer) clearInterval(ch.timer); channels.delete(ch.id); }

// 入る部屋を決める：定員に空きがある部屋のうち、いちばん人が多い部屋へ（人を集める）。なければ新しい部屋
function assign(layer) {
    const L = FL.get(layer).id;      // 層ごとに、別の部屋（層1の人と層2の人は、同じ部屋にならない）
    let best = null;
    channels.forEach(ch => { if ((ch.layer || 1) === L && ch.players.size < CHANNEL_CAP && (!best || ch.players.size > best.players.size)) best = ch; });
    return (best || createChannel(L)).id;
}

function addPlayer(chId, p, sid) {
    const ch = channels.get(chId); if (!ch) return null;
    const x = Number.isFinite(p.x) ? p.x : SPAWN.x, y = Number.isFinite(p.y) ? p.y : SPAWN.y;
    ch.players.set(p.id, { id: p.id, sid: sid, name: p.name || '', level: Math.max(1, p.level | 0 || 1), x: Math.max(0, Math.min(WORLD_W, x)), y: Math.max(0, Math.min(WORLD_H, y)), lastMoveAt: Date.now(), lastAtk: 0, known: new Map(), stamp: 0, ch: ch, build: FieldCombat.sanitizeBuild(null, fallbackT(Math.max(1, p.level | 0 || 1))), buf: {}, energy: null, eAt: 0, skillCd: [0, 0, 0, 0], barrier: 0, barrierUntil: 0, dashAllow: null, nope: false, buildAt: 0 });
    if (!ch.timer) ch.timer = setInterval(() => { try { tick(ch); } catch (e) { console.error('[Field] tick エラー:', e); } }, TICK_MS);
    if (ch.stalls.size) sendStalls(ch);
    return ch.players.get(p.id);
}
function removePlayer(chId, playerId) {
    const ch = channels.get(chId); if (!ch) return;
    ch.players.delete(playerId);
    if (ch.stalls && ch.stalls.delete(playerId)) sendStalls(ch);
    ch.mobs.forEach(m => { if (m.tgt === playerId) { m.tgt = null; m.st = 2; } m.contrib.delete(playerId); });
    if (ch.players.size === 0) destroyChannel(ch);      // 誰もいなければ、世界ごと破棄
}

// 移動：速度を超えたワープを補正して、確定した座標を返す
function onMove(chId, playerId, x, y) {
    const ch = channels.get(chId), p = ch && ch.players.get(playerId);
    if (!p || !Number.isFinite(x) || !Number.isFinite(y)) return null;
    const now = Date.now(), dt = Math.min(1500, now - p.lastMoveAt) / 1000; p.lastMoveAt = now;
    x = Math.max(0, Math.min(WORLD_W, x)); y = Math.max(0, Math.min(WORLD_H, y));
    let allow = PLAYER_SPEED * (p.buf.haste > now ? 2.2 : 1.6) * (1 + FieldCombat.ex(p, 'moveSpd')) * dt + 70;
    if (p.dashAllow) { if (now < p.dashAllow.until) allow += p.dashAllow.amt; else p.dashAllow = null; }      // スキルの瞬間移動
    const dx = x - p.x, dy = y - p.y, d = Math.hypot(dx, dy);
    let corrected = false;
    if (d > allow) { x = p.x + dx / d * allow; y = p.y + dy / d * allow; corrected = true; }
    p.x = x; p.y = y;
    const st = ch.stalls && ch.stalls.get(playerId); if (st && Math.hypot(st.x - x, st.y - y) > 90) { ch.stalls.delete(playerId); sendStalls(ch); }      // 露店は、動くと閉まる
    return { x: x, y: y, corrected: corrected };
}
// ホームポイント：町の水晶の近くでだけ設定できる。復活とログインの場所になる
function onHome(chId, playerId, x, y) {
    const ch = channels.get(chId), p = ch && ch.players.get(playerId); if (!p || !Number.isFinite(x) || !Number.isFinite(y)) return false;
    let best = null, bd = 1e9; HOME_SPOTS.forEach(h => { const d = Math.hypot(h.x - x, h.y - y); if (d < bd) { bd = d; best = h; } });
    if (!best || bd > 120 || !isSafe(best.x, best.y)) return false;
    p.home = { x: best.x, y: best.y + 70 }; return true;
}
// 露店：町の中で開ける。品物は「市場」に出品したもの（市場のしくみで売買する）。動くと閉まる
function sendStalls(ch) {
    const list = []; ch.stalls.forEach(s => list.push({ id: s.id, n: s.name, t: s.title, x: Math.round(s.x), y: Math.round(s.y) }));
    ch.players.forEach(q => toPlayer(q, 'field:stalls', { s: list }));
}
function onStall(chId, playerId, open, title) {
    const ch = channels.get(chId), p = ch && ch.players.get(playerId); if (!p) return;
    if (!open) { if (ch.stalls.delete(playerId)) sendStalls(ch); return; }
    if (!isSafe(p.x, p.y)) { toPlayer(p, 'field:announce', { text: '露店は町の中でだけ開けます', k: 'info' }); return; }
    if (ch.stalls.size >= 60 && !ch.stalls.has(playerId)) return;
    ch.stalls.set(playerId, { id: playerId, name: String(p.name || '').slice(0, 12), title: String(title || '').replace(/[<>]/g, '').slice(0, 24) || (p.name + 'の露店'), x: p.x, y: p.y, title2: '' });
    ch.stalls.get(playerId).title = ch.stalls.get(playerId).title; sendStalls(ch);
}
function respawn(chId, playerId) {
    const ch = channels.get(chId), p = ch && ch.players.get(playerId); if (!p) return null;
    const hp = p.home || SPAWN; p.x = hp.x; p.y = hp.y; p.lastMoveAt = Date.now();      // ホームポイントで復活
    ch.mobs.forEach(m => { if (m.tgt === playerId) { m.tgt = null; m.st = 2; } });
    return { x: p.x, y: p.y };
}

// ---------- 戦闘（武器・スキル）：解決は FieldCombat.js。ここは「ダメージを敵に入れる」「演出・回復・バフを配る」部分 ----------
function nearMobs(ch, x, y, r) {
    const out = [], reach = r + 700, cx0 = Math.floor((x - reach) / CHUNK), cx1 = Math.floor((x + reach) / CHUNK), cy0 = Math.floor((y - reach) / CHUNK), cy1 = Math.floor((y + reach) / CHUNK);
    for (let cx = cx0; cx <= cx1; cx++) for (let cy = cy0; cy <= cy1; cy++) {
        const arr = ch.chunks.get(chunkKey(cx, cy)); if (!arr) continue;
        for (let i = 0; i < arr.length; i++) { const m = arr[i]; if (!m.dead && Math.abs(m.x - x) < r + m.sz && Math.abs(m.y - y) < r + m.sz) out.push(m); }
    }
    return out;
}
const combat = FieldCombat.create({
    now: () => Date.now(), nearMobs: nearMobs, pf: powerFactor,
    // 敵にダメージ（％）を入れる。封印された敵は、封印の欠片を持っていないと傷つけられない
    hit: (ch, m, p, pct, crit, q) => {
        if (m.dead) return 0;
        if (m.sealed && !q) { p.nope = true; return 0; }
        if (m.kind === 5 && p.level <= EMG_WEAK_LV) pct *= EMG_WEAK_MUL;      // 緊急ニグス：Lv50以下はほとんどダメージを与えられない
        pct = Math.min(pct, m.hp);
        p.ult = Math.min(100, (p.ult || 0) + Math.min(2.5, pct * 0.5));      // 与えたダメージで必殺技ゲージがたまる
        m.hp -= pct;
        m.contrib.set(p.id, (m.contrib.get(p.id) || 0) + pct);
        if (m.st !== 1 || !m.tgt) { m.st = 1; m.tgt = p.id; Ecology.onAggro(ch, m, p, Date.now(), true); }      // 攻撃してきた相手を狙う
        const msg = { id: m.id, d: Math.round(pct * 10) / 10, c: crit ? 1 : 0, by: p.id };
        ch.players.forEach(q2 => { if (Math.abs(q2.x - m.x) < CHUNK * 2 && Math.abs(q2.y - m.y) < CHUNK * 2) toPlayer(q2, 'field:hit', msg); });      // 確実に届ける（volatile は同時に2通目を送ると捨てられる）
        if (m.hp <= 0.0001) kill(ch, m, p);
        return pct;
    },
    fx: (ch, p, fx) => { const msg = Object.assign({ by: p.id, x: p.x | 0, y: p.y | 0 }, fx); ch.players.forEach(q2 => { if (Math.abs(q2.x - p.x) < 1300 && Math.abs(q2.y - p.y) < 1300) toPlayer(q2, 'field:fx', msg, true); }); },
    energy: (p, e, max, why) => toPlayer(p, 'field:energy', { e: Math.round(e * 10) / 10, max: max, why: why || '' }),
    heal: (p, pct) => toPlayer(p, 'field:heal', { pct: Math.round(pct * 1000) / 1000 }),
    buff: (p, k, ms) => { p.buf[k] = Date.now() + ms; toPlayer(p, 'field:buff', { k: k, ms: ms }); },
    schedule: (ch, ms, fn) => { if (ch.pend.length < 600) ch.pend.push({ t: Date.now() + ms, fn: fn }); }
});

// 通常攻撃：向き（ラジアン）だけを受け取り、武器の種類ごとの形（扇形・突き・弾・全周）で、サーバーが当たりを決める
function attackAim(chId, playerId, aim, claimFrag) {
    const ch = channels.get(chId), p = ch && ch.players.get(playerId);
    if (!p || !Number.isFinite(aim)) return;
    if (isSafe(p.x, p.y)) return;                     // 町の中は安全地帯（攻撃できない）
    p.nope = false;
    combat.weaponAttack(ch, p, aim, !!claimFrag);
    if (p.nope) { p.nope = false; toPlayer(p, 'field:nope', { why: 'sealed' }); }
}
function castSkillAt(chId, playerId, slot, aim, tx, ty, claimFrag) {
    const ch = channels.get(chId), p = ch && ch.players.get(playerId);
    if (!p || !Number.isFinite(aim) || !(slot >= 0 && slot < 4)) return;
    if (isSafe(p.x, p.y)) return;
    p.nope = false;
    const r = combat.castSkill(ch, p, slot | 0, aim, tx, ty, !!claimFrag);
    toPlayer(p, 'field:cast', Object.assign({ slot: slot | 0 }, r));
    if (p.nope) { p.nope = false; toPlayer(p, 'field:nope', { why: 'sealed' }); }
}
// ビルド（武器の種類・ステータス合計・装備スキル）の受け取り。端末の申告なので、値は検査・頭打ちにする
function setBuild(chId, playerId, b) {
    const ch = channels.get(chId), p = ch && ch.players.get(playerId); if (!p) return;
    const now = Date.now(); if (now - p.buildAt < 1500) return; p.buildAt = now;
    const old = p.build; p.build = FieldCombat.sanitizeBuild(b, fallbackT(p.level));
    if (old && old.T > 0 && p.build.T > old.T * 3 && p.build.T > 2000) console.warn('[Field] ステータス合計が急に増えました（要確認）: ' + playerId + ' ' + old.T + ' → ' + p.build.T);
}

// 問題に答えた：正解するとエネルギーがたまる（lesson.html と同じ：基本+25、3連続以上でさらに+10）。連打・ごまかしは間隔で制限
function quizAnswer(chId, playerId, ok) {
    const ch = channels.get(chId), p = ch && ch.players.get(playerId); if (!p) return;
    const now = Date.now(); if (now - (p.quizAt || 0) < 600) return; p.quizAt = now;
    if (!ok) { p.streak = 0; return; }
    p.streak = (p.streak | 0) + 1;
    const emax = FieldCombat.emaxOf(p), mul = Math.max(0.2, Math.sqrt(emax / 100)) * (1 + FieldCombat.ex(p, 'energyUp'));      // エネルギーのたまりやすさ
    const sl = Math.max(0, Math.min(20, (p.build && p.build.sl) | 0)), gain = (25 + (p.streak >= 3 ? 10 : 0)) * mul * (1 + 0.02 * sl);      // 勉強の熟練で、正解のエネルギー+2%/Lv
    if (p.energy == null) p.energy = Math.min(emax, 40);
    p.energy = Math.min(emax, p.energy + gain); p.eAt = now;
    p.ult = Math.min(100, (p.ult || 0) + 6);
    toPlayer(p, 'field:energy', { e: Math.round(p.energy * 10) / 10, max: emax, gain: Math.round(gain), streak: p.streak });
}
// ダッシュ（Shift/右クリック）：0.22秒の無敵。移動の補正をゆるめる。クールタイム1.1秒
function onDash(chId, playerId) {
    const ch = channels.get(chId), p = ch && ch.players.get(playerId), now = Date.now(); if (!p || now < (p.dashCd || 0) || isSafe(p.x, p.y) && false) return false;
    p.dashCd = now + 1100; p.inv = Math.max(p.inv || 0, now + 220); p.dashAllow = { amt: 190, until: now + 450 }; return true;
}
// ガード（B）：押した直後の0.25秒はジャスト防御。そのあとは、受けるダメージが1/4（エネルギーを毎秒6使う。最長3秒）
function onGuard(chId, playerId, on) {
    const ch = channels.get(chId), p = ch && ch.players.get(playerId), now = Date.now(); if (!p) return;
    if (on) { if (now < (p.guardCd || 0) || (p.energy != null && p.energy < 5)) { toPlayer(p, 'field:guard', { on: false }); return; } p.guardOn = true; p.guardAt = now; p.parryUntil = now + 250; }
    else if (p.guardOn) { p.guardOn = false; p.guardCd = now + 800; }
}
function onUlt(chId, playerId, q) {
    const ch = channels.get(chId), p = ch && ch.players.get(playerId); if (!p || !p.build || isSafe(p.x, p.y)) return;
    combat.ultimate(ch, p, !!q); toPlayer(p, 'field:ult', { g: Math.floor(p.ult || 0) });
}
function toPlayer(p, ev, data, volatile) { if (!io) return; (volatile ? io.to(p.sid).volatile : io.to(p.sid)).emit(ev, data); }
function toChannel(ch, ev, data) { ch.players.forEach(p => toPlayer(p, ev, data)); }

function kill(ch, m, killer) {
    Ecology.onDeath(ch, m, Date.now());      // 死体に、ほかの魔物が集まる
    m.dead = true; m.st = 0; m.tgt = null; m.dots = null; m.stun = m.slow = m.weak = m.blind = m.shatter = 0;
    const lib = Ecology.onLeaderDeath(ch, m, killer);      // 長を倒すと、支配されていた群れが解放される
    let total = 0; m.contrib.forEach(v => { total += v; });
    const LYK = FL.get(ch.layer || 1), rar = LYK.id > 1 ? 4 : Math.max(1, Math.min(4, Math.ceil(m.zone / 4)));      // 層2以降は、最高レアの素材。量は層ごとに増える      // 地域が進むほど、レアな素材が出る
    m.contrib.forEach((dmg, pid) => {
        const q = ch.players.get(pid); if (!q) return;
        const share = total > 0 ? dmg / total : 1;
        const loot = { mid: m.id, kind: m.kind, z: m.zone, mats: [] };
        if (m.kind === 0) { if (Math.random() < 0.6) loot.mats.push({ r: Math.random() < 0.15 ? Math.min(4, rar + 1) : rar, n: 1 }); }
        else if (m.kind === 1) loot.mats.push({ r: rar, n: 1 + (Math.random() < 0.4 ? 1 : 0) });
        else if (m.kind === 2) { loot.mats.push({ r: rar, n: 2 }); loot.frag = m.zone; }
        else if (m.kind === 3) { if (share >= 0.03) { loot.mats.push({ r: Math.min(4, rar + 1), n: 3 }); loot.qboss = m.zone; } }
        else if (m.kind === 5) { if (share >= 0.02) { loot.mats.push({ r: 4, n: 6 + (share >= 0.3 ? 4 : 0) }); loot.emg = 1; } }
        else if (m.kind === 4) { if (share >= 0.03) loot.mats.push({ r: Math.min(4, rar + 1), n: 3 + (killer && killer.id === pid ? 1 : 0) + (share >= 0.3 ? 2 : 0) }); }
        else if (m.kind === 6) { loot.mats.push({ r: m.sk === 'watch' ? Math.min(4, rar + 1) : rar, n: 2 + Math.min(5, m.stock | 0) + (share >= 0.5 ? 1 : 0) }); }      // 建物：貯蔵庫は、ためたぶん多い
        if (lib && share >= 0.2) loot.mats.push({ r: Math.min(4, rar + 1), n: 2 + lib });      // 解放のボーナス
        if (LYK.loot !== 1) loot.mats.forEach(mm => { mm.n = Math.max(1, Math.round(mm.n * LYK.loot)); });      // 層が進むほど、素材が増える
        if (loot.mats.length || loot.frag != null || loot.qboss != null || loot.emg) toPlayer(q, 'field:loot', loot);
        toPlayer(q, 'field:kill', { k: m.kind, z: m.zone });      // 倒すのに加わった人へ、「倒した」と知らせる（NPCのサイドミッションの数え上げに使う）
    });
    if (m.kind >= 3 && m.kind !== 6) toChannel(ch, 'field:announce', { text: '🏆 ' + m.nm + ' が倒された！（' + (killer ? killer.name : '？') + 'ほか ' + m.contrib.size + '人）', k: 'kill' });
    m.contrib.clear();
    if (m.kind === 5) { ch.emgBoss = null; removeMob(ch, m); }
    else if (m.kind === 4) { ch.fieldBoss = null; removeMob(ch, m); }
    else if (m.kind === 6) { Ecology.onStructDeath(ch, m); removeMob(ch, m); }      // 建物は、壊れたら消える（魔物がまた建てる）
    else m.rt = Date.now() + RESPAWN_MS[m.kind];
}

// ---------- モンスターの動き ----------
function nearestPlayer(ch, x, y, r, box) {
    let best = null, bd = r * r;
    ch.players.forEach(p => {
        const dx = p.x - x, dy = p.y - y, d = dx * dx + dy * dy;
        if (d < bd && !isSafe(p.x, p.y) && (!box || inRect(p.x, p.y, box.x - 40, box.y - 40, box.w + 80, box.h + 80))) { best = p; bd = d; }      // ダンジョン内のモンスターは、壁の外の人を狙わない
    });
    return best;
}
function step(m, tx, ty, speed, dt) {
    const dx = tx - m.x, dy = ty - m.y, d = Math.hypot(dx, dy);
    if (d < 1) return d;
    const s = Math.min(d, speed * dt);
    let nx = m.x + dx / d * s, ny = m.y + dy / d * s;
    if (m.box) { nx = Math.max(m.box.x, Math.min(m.box.x + m.box.w, nx)); ny = Math.max(m.box.y, Math.min(m.box.y + m.box.h, ny)); }
    else { if (isSafe(nx, ny)) return d; const o = cellOrigin(m.zone); if (inRect(nx - o.x, ny - o.y, DUN.x - 10, DUN.y - 10, DUN.w + 20, DUN.h + 20)) return d; }      // 通常モンスターは、ダンジョンの壁の中に入らない
    m.x = nx; m.y = ny;
    return d - s;
}

// ---------- 敵の攻撃（lesson.html の戦闘のように、予告→回避→命中の形。予告の形は端末に配って描いてもらう） ----------
//  種類：bite(噛みつき) / slash(大振り) / nova(全周衝撃波) / beam(直線ビーム) / shot・volley(弾) / meteor(落下する範囲攻撃)
//  ダメージの解決はここ（サーバー）。予告時間のあいだに範囲の外へ出れば当たらない。
function hurtPct(m, t, mult, now) {
    // 自分のステータス合計が、その地域の推奨より高いほど、受けるダメージは軽い。鉄壁・弱体・障壁も効く
    const g = Math.pow(clamp(reqOf(m.zq != null ? m.zq : m.zone) / powerT(t), 0.35, 2.5), 0.8);
    let pct = HURT_PCT[m.kind] * (mult || 1) * g * (0.85 + Math.random() * 0.3) * (m.weak > now ? 0.7 : 1) * (t.buf.fort > now ? 0.6 : 1);
    if (t.barrier > 0 && now < t.barrierUntil) { const ab = Math.min(pct, t.barrier); t.barrier -= ab; pct -= ab; }
    return pct;
}
// 地域ごとの属性（その地域の敵の攻撃は、この属性）。属性防御力が効く
const ZONE_EL = { 1: 'wind', 2: 'earth', 3: 'earth', 4: 'earth', 5: 'water', 6: 'fire', 7: 'water', 8: 'earth', 9: 'fire', 10: 'water', 11: 'earth', 12: 'thunder', 13: 'wind', 14: 'thunder', 15: 'thunder' };
// cat: 'melee'（近距離）／'ranged'（弾）／'big'（衝撃波・ビーム・隕石などの大技）
function dealHurt(ch, m, t, mult, cat) {
    const now = Date.now();
    if (m.dead || !ch.players.get(t.id) || isSafe(t.x, t.y)) return;
    if (t.inv > now) return;      // ダッシュ・必殺技・パリィ直後の無敵
    if (t.parryUntil > now) {      // ジャスト防御（Bを押した直後の一瞬）：ダメージ無し、ゲージとエネルギーがたまる
        t.parryUntil = 0; t.inv = now + 400; t.ult = Math.min(100, (t.ult || 0) + 15);
        const emax = FieldCombat.emaxOf(t); t.energy = Math.min(emax, (t.energy == null ? 0 : t.energy) + 10);
        toPlayer(t, 'field:parry', {}); toPlayer(t, 'field:energy', { e: Math.round(t.energy * 10) / 10, max: emax, why: '' }); return;
    }
    const X = FieldCombat.ex;
    if (Math.random() < X(t, 'dodge')) { toPlayer(t, 'field:announce', { text: '💨 回避！', k: 'info' }); return; }      // 回避率：攻撃を完全に避ける
    let red = (cat === 'ranged' ? X(t, 'rangedDef') : X(t, 'meleeDef')) + (cat === 'big' ? X(t, 'skillDef') : 0) + X(t, 'elDef:' + (ZONE_EL[m.zone] || 'earth')) + (t.ultDefUntil > now ? X(t, 'ultDef') : 0);
    const pct = hurtPct(m, t, mult, now) * (t.guardOn ? 0.25 : 1) * (FieldCombat.isMelee(t) ? FieldCombat.MELEE_DEF_RATE : 1) * (1 - Math.min(0.85, red));      // ガード中は受けるダメージが1/4。各種防御力で、さらに軽減
    if (pct > 0.0005) toPlayer(t, 'field:hurt', { pct: Math.round(pct * 1000) / 1000, by: m.id });
}
function inShape(f, x, y, a, r, w, arc, px, py) {
    const dx = px - x, dy = py - y, d = Math.hypot(dx, dy);
    if (f === 'cone') { if (d > r + 16) return false; let da = Math.atan2(dy, dx) - a; while (da > Math.PI) da -= 6.2832; while (da < -Math.PI) da += 6.2832; return Math.abs(da) <= arc / 2 + 0.12 || d < 30; }
    if (f === 'line') { const c = Math.cos(a), s2 = Math.sin(a), u = dx * c + dy * s2, v = -dx * s2 + dy * c; return u >= -10 && u <= r && Math.abs(v) <= w / 2 + 14; }
    return d <= r + 14;      // ring / circle
}
function sendMfx(ch, m, fx) {
    const msg = Object.assign({ id: m.id }, fx);
    ch.players.forEach(q => { if (Math.abs(q.x - fx.x) < 1500 && Math.abs(q.y - fx.y) < 1500) toPlayer(q, 'field:mfx', msg); });
}
// 予告（t秒）のあとに、その形の中にいるプレイヤー全員へダメージ
function telegraph(ch, m, f, x, y, a, r, w, arc, t, mult) {
    sendMfx(ch, m, { f: f, x: x | 0, y: y | 0, a: Math.round(a * 100) / 100, r: r | 0, w: w | 0, arc: arc || 0, t: t });
    if (ch.pend.length < 600) ch.pend.push({ t: Date.now() + t * 1000, fn: () => { ch.players.forEach(q => { if (inShape(f, x, y, a, r, w, arc, q.x, q.y)) dealHurt(ch, m, q, mult, f === 'cone' ? 'melee' : 'big'); }); } });
}
function launchShot(ch, m, a, spd, r, life, mult) {
    if (ch.shots.length > 120) return;
    const id = ch.shotNo++;
    ch.shots.push({ id: id, mob: m, x: m.x, y: m.y, a: a, spd: spd, r: r, life: life, mult: mult });
    sendMfx(ch, m, { f: 'proj', sid: id, x: m.x | 0, y: m.y | 0, a: Math.round(a * 100) / 100, spd: spd, r: r, life: life });
}
function updateShots(ch, dt) {
    for (let i = ch.shots.length - 1; i >= 0; i--) {
        const s = ch.shots[i], m = s.mob; s.life -= dt;
        const nx = s.x + Math.cos(s.a) * s.spd * dt, ny = s.y + Math.sin(s.a) * s.spd * dt;
        let hit = null;
        ch.players.forEach(q => {
            if (hit || isSafe(q.x, q.y)) return;
            const vx = nx - s.x, vy = ny - s.y, wx = q.x - s.x, wy = q.y - s.y, L2 = vx * vx + vy * vy || 1, u = clamp((wx * vx + wy * vy) / L2, 0, 1);
            if (Math.hypot(q.x - (s.x + vx * u), q.y - (s.y + vy * u)) <= s.r + 16) hit = q;
        });
        s.x = nx; s.y = ny;
        if (hit || s.life <= 0 || m.dead) {
            if (hit) dealHurt(ch, m, hit, s.mult, 'ranged');
            ch.players.forEach(q => { if (Math.abs(q.x - s.x) < 1500 && Math.abs(q.y - s.y) < 1500) toPlayer(q, 'field:mfx', { f: 'projend', sid: s.id, hit: hit ? 1 : 0 }); });
            ch.shots.splice(i, 1);
        }
    }
}
function pickAttack(m, d) {
    const k = m.kind, r = Math.random();
    if (k === 0) return (m.tpl % 3 === 1) ? 'shot' : 'bite';
    if (k === 1) return r < 0.35 ? 'nova' : (d > 150 && r < 0.7 ? 'shot' : 'slash');
    const bag = d < 160 ? ['slash', 'slash', 'nova', 'meteor', 'bite'] : ['volley', 'beam', 'meteor', 'nova', 'shot', 'beam'];
    if (k === 5) bag.push('meteor', 'volley', 'nova');      // 緊急ニグスは技の手数が多い
    return bag[Math.floor(Math.random() * bag.length)];
}
// 攻撃を1回行う。返り値＝次の攻撃までの秒数（予告の時間を含む）
function doAttack(ch, m, t) {
    const now = Date.now(), d = Math.hypot(t.x - m.x, t.y - m.y), a = Math.atan2(t.y - m.y, t.x - m.x), big = m.kind >= 2, em = m.kind === 5;
    const at = pickAttack(m, d), sp = em ? 0.75 : 1;      // 緊急ニグスは予告が短い
    let wind = 0.55;
    if (at === 'bite') { wind = 0.5 * sp; telegraph(ch, m, 'cone', m.x, m.y, a, m.sz * 0.5 + 76, 0, 1.6, wind, 1); }
    else if (at === 'slash') { wind = 0.75 * sp; telegraph(ch, m, 'cone', m.x, m.y, a, m.sz * 0.5 + 125, 0, 2.2, wind, 1.15); }
    else if (at === 'nova') { wind = 1.0 * sp; telegraph(ch, m, 'ring', m.x, m.y, 0, (big ? 230 : 150) + m.sz * 0.5 + (em ? 70 : 0), 0, 0, wind, 1.05); }
    else if (at === 'beam') { wind = 1.1 * sp; telegraph(ch, m, 'line', m.x, m.y, a, 640, em ? 70 : 52, 0, wind, 1.35); }
    else if (at === 'meteor') {
        wind = 1.35 * sp; const n = em ? 6 : (big ? 4 : 3);
        for (let i = 0; i < n; i++) {
            const tp = i === 0 ? t : (Array.from(ch.players.values())[Math.floor(Math.random() * ch.players.size)] || t), ox = i === 0 ? 0 : (Math.random() - 0.5) * 260, oy = i === 0 ? 0 : (Math.random() - 0.5) * 260;
            telegraph(ch, m, 'circle', tp.x + ox, tp.y + oy, 0, em ? 105 : 90, 0, 0, wind + i * 0.12, 1.15);
        }
    }
    else if (at === 'volley') { wind = 0.7 * sp; const n = em ? 7 : 5; for (let i = 0; i < n; i++) launchShot(ch, m, a + (i - (n - 1) / 2) * 0.22, 340, 14, 2.0, 0.7); }
    else { wind = 0.6 * sp; launchShot(ch, m, a, 380, 15, 1.9, 0.9); }      // shot
    m.wind = now + wind * 1000;
    const gap = HURT_GAP_S[m.kind] * (at === 'shot' ? 1.5 : 1) * ((big && m.hp < 30) ? 0.7 : 1) * (em ? 0.85 : 1);
    return gap + wind;
}

function updateMob(ch, m, now, dt) {
    if (m.dead) {
        if (m.rt && now >= m.rt) { m.dead = false; m.hp = 100; m.x = m.hx; m.y = m.hy; m.st = 0; m.contrib.clear(); m.eb = null; if (m.eco) m.hun = Math.random() * 0.4; }
        return;
    }
    if (m.expire && now >= m.expire) { toChannel(ch, 'field:announce', { text: '💨 ' + m.nm + ' は去っていった…', k: 'info' }); if (ch.fieldBoss === m) ch.fieldBoss = null; if (ch.emgBoss === m) ch.emgBoss = null; removeMob(ch, m); return; }
    if (m.dots && m.dots.length) {      // 継続ダメージ（燃焼・毒など）
        let dps = 0, by = null;
        for (let i = m.dots.length - 1; i >= 0; i--) { const d = m.dots[i]; if (d.until <= now) m.dots.splice(i, 1); else { dps += d.dps; by = d.by; } }
        if (dps > 0) { m.hp -= dps * dt; if (by) m.contrib.set(by, (m.contrib.get(by) || 0) + dps * dt); if (m.hp <= 0.0001) { m.hp = 0; kill(ch, m, ch.players.get(by) || null); return; } }
    }
    if (m.kind === 6) { Ecology.updateStruct(ch, m, now, dt); return; }      // 建物
    if (m.stun > now) return;      // 麻痺・石化・時間凍結：動けない
    const slow = m.slow > now ? 0.5 : 1, aggro = m.kind === 5 ? 650 : (m.kind >= 2 ? 330 : 250);
    if (m.st === 1) {
        const t = m.tgt && ch.players.get(m.tgt);
        if (!t || isSafe(t.x, t.y) || Math.hypot(m.x - m.hx, m.y - m.hy) > m.lr || Math.hypot(t.x - m.x, t.y - m.y) > m.lr + 300 || (m.box && !inRect(t.x, t.y, m.box.x - 70, m.box.y - 70, m.box.w + 140, m.box.h + 140))) { m.st = 2; m.tgt = null; return; }      // 町に逃げ込んだ／遠くへ逃げた → 諦めて戻る
        if (m.wind > now) return;      // 技の予告中は、その場で構える（動かない）
        const shooter = m.kind === 0 && m.tpl % 3 === 1, d = Math.hypot(t.x - m.x, t.y - m.y);
        const range = m.kind >= 2 ? (m.kind === 5 ? 430 : 360) : (shooter ? 330 : m.sz * 0.5 + 34 + 30);
        if (d > range) step(m, t.x, t.y, m.spd * 1.4 * slow, dt);      // 追いかけるときは少し速い
        else {
            m.cd -= dt;
            if (m.cd <= 0) {
                if (m.blind > now && Math.random() < 0.5) { m.cd = 0.8; return; }      // 目眩まし：攻撃を外す
                m.cd = doAttack(ch, m, t);
            }
        }
    } else if (m.st === 2) {      // 巣へ戻る（戻るあいだに回復）
        const r = step(m, m.hx, m.hy, m.spd * 1.6 * slow, dt);
        m.hp = Math.min(100, m.hp + 25 * dt);
        if (r < 4) { m.st = 0; m.hp = 100; m.contrib.clear(); }
    } else {
        if (!Ecology.update(ch, m, now, dt)) {      // 生態系の行動（狩る・逃げる・眠る…）をしていないときは、ふだんのうろうろ
            m.wt -= dt;
            if (m.wt <= 0) { const a = Math.random() * 6.2832, r = Math.random() * m.wr; m.tx = m.hx + Math.cos(a) * r; m.ty = m.hy + Math.sin(a) * r; m.wt = 2 + Math.random() * 3; }
            step(m, m.tx, m.ty, m.spd * 0.45 * slow, dt);
        }
        const p = nearestPlayer(ch, m.x, m.y, aggro * Ecology.aggroMul(m), m.box);      // 気づく距離は、眠い・夜・縄張りで変わる
        if (p) { m.st = 1; m.tgt = p.id; m.cd = 0.6; Ecology.onAggro(ch, m, p, now, false); }
    }
}

// ---------- ランダム出現のフィールドボス ----------
function maybeSpawnFieldBoss(ch, now) {
    if (ch.fieldBoss || now < ch.nextBossAt || ch.players.size === 0) return;
    const z = 1 + Math.floor(Math.random() * 15), o = cellOrigin(z);
    let x, y, tries = 0;
    do { x = o.x + 300 + Math.random() * (CELL_W - 600); y = o.y + 300 + Math.random() * (CELL_H - 600); tries++; } while (tries < 20 && inRect(x - o.x, y - o.y, DUN.x - 150, DUN.y - 150, DUN.w + 300, DUN.h + 300));
    const bi = bossInfo(z), n = ch.players.size;
    const m = newMob(ch, { kind: 4, zone: z, zq: zqOf(ch.layer || 1, z), nm: '暴走した' + FL.get(ch.layer).prefix + bi.name, ic: bi.icon, col: '#e03c3c', sz: 90, lv: recLevel(z) + FL.get(ch.layer).lvAdd + 8, x: x, y: y, spd: 90, wr: 140, lr: 700, hk: HITS_TO_KILL[4] + 40 * (n - 1), expire: now + FIELD_BOSS_LIFE_MS });
    ch.fieldBoss = m;
    ch.nextBossAt = now + BOSS_GAP_MS[0] + Math.random() * (BOSS_GAP_MS[1] - BOSS_GAP_MS[0]);
    toChannel(ch, 'field:announce', { text: '⚠️ ' + ZONE_NAMES[z] + ' に「' + m.nm + '」が出現した！（約' + Math.round(FIELD_BOSS_LIFE_MS / 60000) + '分間）', k: 'boss', x: Math.round(x), y: Math.round(y) });
}

// ---------- 緊急ニグス（13/15/17/20/22時から30分、フィールドに出る強化版ボス）----------
//  レベル50以下のプレイヤーは、ほとんどダメージを与えられない（hit() で倍率をかける）
function maybeSpawnEmergency(ch, now) {
    if (ch.emgBoss || ch.players.size === 0) return;
    const j = new Date(now + 9 * 3600000), h = j.getUTCHours(), mi = j.getUTCMinutes();
    if (EMG_HOURS.indexOf(h) < 0 || mi >= 30) return;
    const key = j.getUTCFullYear() + '-' + (j.getUTCMonth() + 1) + '-' + j.getUTCDate() + '-' + h;
    if (ch.emgKey === key) return;
    ch.emgKey = key;
    const z = 9 + Math.floor(Math.random() * 7), o = cellOrigin(z);      // 火山地帯より先の、危険な地域
    let x, y, tries = 0;
    do { x = o.x + 400 + Math.random() * (CELL_W - 800); y = o.y + 400 + Math.random() * (CELL_H - 800); tries++; } while (tries < 20 && inRect(x - o.x, y - o.y, DUN.x - 200, DUN.y - 200, DUN.w + 400, DUN.h + 400));
    const bi = bossInfo(z), n = ch.players.size;
    const m = newMob(ch, { kind: 5, zone: z, zq: zqOf(ch.layer || 1, z), nm: FL.get(ch.layer).prefix + bi.name + 'ニグス', ic: bi.icon, col: '#b00020', sz: 130, lv: 120, x: x, y: y, spd: 100, wr: 160, lr: 1100, hk: HITS_TO_KILL[5] + 250 * (n - 1), expire: now + EMG_LIFE_MS });
    ch.emgBoss = m;
    toChannel(ch, 'field:announce', { text: '🚨 緊急！ ' + ZONE_NAMES[z] + ' に「' + m.nm + '」が出現！（Lv' + EMG_WEAK_LV + '以下はほとんどダメージを与えられない）', k: 'boss', x: Math.round(x), y: Math.round(y) });
}

// ---------- 1チック ----------
function tick(ch) {
    const now = Date.now(), dt = TICK_MS / 1000;
    Ecology.prune(ch, now);
    Ecology.tickClans(ch, now);      // 群れの恨み・仲間割れ・戦争・支配（1秒ごとに進む）
    if (ch.pend.length) {      // 時間差のヒット（流星・旋回・領域・召喚・再生など）
        const due = []; ch.pend = ch.pend.filter(e => { if (e.t <= now) { due.push(e); return false; } return true; });
        due.forEach(e => { try { e.fn(); } catch (err) { console.error('[Field] 予約ヒットのエラー:', err); } });
    }
    // 1) プレイヤーの近く(±AWAKE チャンク)のモンスターだけを動かす
    const awake = new Set();
    ch.players.forEach(p => {
        const cx = Math.floor(p.x / CHUNK), cy = Math.floor(p.y / CHUNK);
        for (let ax = -AWAKE; ax <= AWAKE; ax++) for (let ay = -AWAKE; ay <= AWAKE; ay++) awake.add(chunkKey(cx + ax, cy + ay));
    });
    awake.forEach(key => { const arr = ch.chunks.get(key); if (arr) for (let i = arr.length - 1; i >= 0; i--) updateMob(ch, arr[i], now, dt); });
    if (ch.fieldBoss && !awake.has(chunkKey(ch.fieldBoss.cx, ch.fieldBoss.cy))) updateMob(ch, ch.fieldBoss, now, dt);      // 期限切れの判定だけは遠くでも行う
    if (ch.emgBoss && !awake.has(chunkKey(ch.emgBoss.cx, ch.emgBoss.cy))) updateMob(ch, ch.emgBoss, now, dt);
    maybeSpawnFieldBoss(ch, now);
    maybeSpawnEmergency(ch, now);
    updateShots(ch, dt);
    ch.players.forEach(p => {      // ガードのエネルギー消費／必殺技ゲージの送信
        if (p.guardOn) {
            p.energy = Math.max(0, (p.energy == null ? 0 : p.energy) - 6 * dt);
            if (p.energy <= 0 || now - p.guardAt > 3000) { p.guardOn = false; p.guardCd = now + 800; toPlayer(p, 'field:guard', { on: false }); toPlayer(p, 'field:energy', { e: Math.round(p.energy * 10) / 10, max: FieldCombat.emaxOf(p), why: '' }); }
        }
        { const rg = FieldCombat.ex(p, 'regen'); if (rg > 0 && !p.dead) { p.regAcc = (p.regAcc || 0) + rg * dt; if (p.regAcc >= 0.01) { api.heal(p, p.regAcc); p.regAcc = 0; } } }      // 自然治癒
        const g = Math.floor(p.ult || 0); if (g !== p.ultSent) { p.ultSent = g; toPlayer(p, 'field:ult', { g: g }); }
    });
    // 2) 配信：プレイヤーの周り(±VIEW チャンク)のモンスターを、変化したぶんだけ
    ch.stamp++;
    ch.players.forEach(p => {
        const cx = Math.floor(p.x / CHUNK), cy = Math.floor(p.y / CHUNK), stamp = ++p.stamp;
        // 通信が詰まっている端末には送らない（溜め込まない）。回復したら、全体を送り直す（差分の取りこぼしで、敵が出たままになるのを防ぐ）
        const sk = io && io.sockets && io.sockets.sockets && io.sockets.sockets.get(p.sid);
        if (sk && sk.conn && sk.conn.writeBuffer && sk.conn.writeBuffer.length > 40) { p.known.clear(); p.needFull = true; return; }
        let n = null, nb = null, u = null, r = null;
        for (let ax = -VIEW; ax <= VIEW; ax++) for (let ay = -VIEW; ay <= VIEW; ay++) {
            const arr = ch.chunks.get(chunkKey(cx + ax, cy + ay)); if (!arr) continue;
            for (let i = 0; i < arr.length; i++) {
                const m = arr[i]; if (m.dead) continue;
                const x = m.x | 0, y = m.y | 0, hp = Math.ceil(m.hp), fl = (m.st === 1 ? 1 : 0) | (m.sealed ? 2 : 0) | Ecology.flagOf(m);      // 4＝眠っている
                const k = p.known.get(m.id);
                if (!k) {
                    p.known.set(m.id, { x: x, y: y, hp: hp, fl: fl, s: stamp });
                    if (m.kind >= 2) (nb || (nb = [])).push({ id: m.id, kind: m.kind, x: x, y: y, hp: hp, fl: fl, nm: m.nm, ic: m.ic, sz: m.sz, col: m.col, lv: m.lv });
                    else (n || (n = [])).push([m.id, m.kind, m.tpl, x, y, hp, fl, m.lv, m.kind === 1 ? m.nm : 0, m.kind === 1 ? m.col : 0, m.kind === 1 ? m.sz : 0]);
                } else {
                    k.s = stamp;
                    if (Math.abs(k.x - x) >= 2 || Math.abs(k.y - y) >= 2 || k.hp !== hp || k.fl !== fl) { k.x = x; k.y = y; k.hp = hp; k.fl = fl; (u || (u = [])).push([m.id, x, y, hp, fl]); }
                }
            }
        }
        p.known.forEach((k, id) => { if (k.s !== stamp) { p.known.delete(id); (r || (r = [])).push(id); } });      // 範囲外・倒された → 消す
        const bb = (ch.emgBoss && !ch.emgBoss.dead) ? ch.emgBoss : ((ch.fieldBoss && !ch.fieldBoss.dead) ? ch.fieldBoss : null);
        const fb = bb ? [bb.x | 0, bb.y | 0, Math.ceil(bb.hp), bb.nm] : 0;
        const fbKey = fb ? fb[0] + ',' + fb[1] + ',' + fb[2] : '';
        if (n || nb || u || r || p.needFull || fbKey !== p.lastFb) { p.lastFb = fbKey; const full = p.needFull ? 1 : 0; p.needFull = false; toPlayer(p, 'field:mobs', { n: n, nb: nb, u: u, r: r, fb: fb, full: full }); }      // 差分は取りこぼすとずれるので、確実に届ける
    });
}

// 参加時にクライアントへ送る初期情報（モンスターの種類の表）
function initInfo(chId) {
    const ch0 = channels.get(chId), lay = FL.get(ch0 && ch0.layer).id;
    return { ch: chId, layer: lay, tpl: TPL.map(t => ({ i: t.id, n: t.name, ic: t.icon, c: t.color, s: t.size })), spawn: SPAWN, w: FieldCombat.publicWeapons(), sk: FieldCombat.hasSkills(), req: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15].map(z => z ? Math.round(reqOf(zqOf(lay, z))) : 0) };
}

module.exports = {
    init: (ioServer) => { io = ioServer; },
    assign, addPlayer, removePlayer, onMove, respawn, onHome, onStall, sendStalls, quizAnswer, onDash, onGuard, onUlt, attackAim, castSkillAt, setBuild, initInfo,
    isField: (key) => typeof key === 'string' && key.indexOf('overworld#') === 0,
    _spawnEmergency: (id) => { const ch = channels.get(id); if (ch) { ch.emgKey = ''; maybeSpawnEmergency(ch, Date.now()); } },
    _tick: (id) => { const ch = channels.get(id); if (ch) tick(ch); },
    _kill: (ch, m, killer) => kill(ch, m, killer),      // 試験用
    _channels: channels, _constants: { CELL_W, CELL_H, COLS, ROWS, DUN, LAIR, TOWN_OFF, SPAWN, ZONE_IDS, SAFE }
};
