// ============================================================
//  FieldEcology.js ― フィールドの魔物の「生態系」
// ------------------------------------------------------------
//  レインワールドのように、魔物はプレイヤーを襲うためではなく、自分が生きるために動く。
//  魔物は5つのグループ（食性・性格）のどれかに入り、少数の欲求（空腹・恐怖・縄張り・眠気）から、次の行動を選ぶ。
//
//   行動          だれが                     中身
//   ------------  -------------------------  ----------------------------------------------------
//   狩る          捕食者                     空腹だと、近くの弱い魔物（草食・襲撃者）を追って食べる。食べられた魔物は、しばらくして復活する
//   逃げる        草食・襲撃者・術士          捕食者が近づくと、反対へ走って逃げる
//   隠れる        術士                       人が近づくと、巣のほうへ後ずさりして距離を取る（遠くから撃つために）
//   草を食む      草食                       足を止めて、もぐもぐ食べる
//   水場に集まる  草食                       ときどき、地域の水場へまとまって移動する
//   眠る          草食・守護者・満腹の捕食者   夜や満腹のあとに眠る。眠っている魔物は、ごく近くまで寄らないと気づかない
//   見回る        守護者                     縄張りの中を、ゆっくり巡回する。縄張りに入ったときだけ襲う（反応距離がせまい）
//   群れで動く    襲撃者                     仲間のあとをついて歩く
//   仲間を呼ぶ    襲撃者（ほかも半分の確率）   襲われたら、近くの仲間が一斉に駆けつける
//   威嚇する      みんな                     気づいてから、すぐには襲わない（約1秒の間）。逃げる時間をくれる
//   死体に集まる  襲撃者・捕食者              死体のまわりに集まって、しばらくうろつく
//   縄張り争い    捕食者どうし                種類のちがう捕食者が近くで出会うと、争って、負けたほうが逃げる
//   夜に荒くなる  捕食者                     夜は、気づく距離が広がる
//
//  ・町の安全地帯・ダンジョン区域には入らない（FieldManager の step() が止める）。巣（出現位置）から離れすぎない（m.lr）。
//  ・プレイヤーに襲いかかっている最中（m.st===1）は、ふだんの戦闘の処理に任せる。生態系の行動は、のんびりしているとき（m.st===0）だけ。
//  ・数字を変えたいときは、このファイルの上の定数だけ触ればよい
// ============================================================
'use strict';

const TH = {
    PREY_RANGE: 380,        // 捕食者が獲物を見つける距離
    FLEE_RANGE: 250,        // 捕食者に気づいて逃げ出す距離
    CALL_RANGE: 340,        // 仲間を呼べる距離
    CALL_MAX: 5,            // 1回に駆けつける仲間の数
    SCAV_RANGE: 700,        // 死体に気づく距離
    HUNGER_RATE: 1 / 160,   // 1秒あたりの空腹の増え方（0〜1）。約160秒で、おなかが空いた状態に
    HUNT_HUNGER: 0.55,      // これ以上空腹だと、狩りに出る
    EAT_SLEEP: [10, 22],    // 食べたあとに眠る長さ（秒）
    NIGHT: [20, 5],         // 夜の時間帯（日本時間の時。20時から翌5時）
    THINK_MS: [500, 1100],  // 次の行動を考える間隔
    WARN_SEC: 1.0,          // 気づいてから襲うまでの「威嚇」の間
    SLEEP_WAKE: 90,         // 眠っている魔物が気づく距離
    PREY_BITE: 8,           // 狩りで、獲物にとどくまでの余裕（px）
    CORPSE_LIFE_MS: 40000,
    PREY_RESPAWN_MS: 30000
};
const GROUP_OF = {      // 魔物の名前に含まれる言葉 → グループ（上から順に見る）。どれにも当たらなければ「襲撃者」
    grazer: ['スライム'],
    predator: ['ウルフ', 'ドラゴン', 'ヨルムンガンド', 'サンドワーム', 'クラーケン', 'ガルーダ'],
    caster: ['魔術師', '魔女', '伯爵', 'ルシフェル'],
    guardian: ['ゴーレム', 'トロール', 'ナイト', 'ガーディアン', '廻ルモノ'],
    raider: ['ゴブリン', 'オーク']
};
const TRAIT = {
    grazer: { flees: true, graze: true, water: true, sleeps: true, aggro: 0.9 },
    raider: { flees: true, pack: true, call: 1, scav: true, aggro: 1 },
    predator: { hunts: true, scav: true, fight: true, call: 0.5, nightAggro: 1.25, aggro: 1, eatSleep: true },
    caster: { flees: true, hides: true, call: 0.5, aggro: 0.8 },
    guardian: { patrol: true, sleeps: true, call: 0.5, aggro: 0.55 }
};
const rnd = (a, b) => a + Math.random() * (b - a);

let C = null;      // FieldManager から受け取る道具
function init(ctx) { C = ctx; }

function groupOf(name) {
    const n = String(name || '');
    for (const g in GROUP_OF) { if (GROUP_OF[g].some(w => n.indexOf(w) >= 0)) return g; }
    return 'raider';
}
function isNight() { const h = new Date(Date.now() + 9 * 3600000).getUTCHours(); return h >= TH.NIGHT[0] || h < TH.NIGHT[1]; }

// 魔物を、生態系に加える（通常の魔物＝kind 0 だけ）
function adopt(m, tplName) {
    if (m.kind !== 0) return;
    m.eco = groupOf(tplName); m.hun = Math.random() * 0.4; m.eb = null; m.ecoT = 0; m.calledAt = 0;
}

// m の近くの魔物を集める（awake と同じ、チャンク単位の探索）
function around(ch, m, r, fn) {
    const k = C.CHUNK, cx0 = Math.floor((m.x - r) / k), cx1 = Math.floor((m.x + r) / k), cy0 = Math.floor((m.y - r) / k), cy1 = Math.floor((m.y + r) / k);
    for (let cx = cx0; cx <= cx1; cx++) for (let cy = cy0; cy <= cy1; cy++) {
        const arr = ch.chunks.get(C.chunkKey(cx, cy)); if (!arr) continue;
        for (let i = 0; i < arr.length; i++) { const o = arr[i]; if (o !== m && !o.dead && o.kind === 0 && Math.hypot(o.x - m.x, o.y - m.y) <= r) { if (fn(o) === false) return; } }
    }
}
const leashOk = (m, x, y) => Math.hypot(x - m.hx, y - m.hy) < m.lr * 0.9;      // 巣から離れすぎない
function setEb(m, k, sec, o) { m.eb = Object.assign({ k: k, until: Date.now() + sec * 1000 }, o || {}); }
function waterSpot(m) { const o = C.cellOrigin(m.zone); return { x: o.x + 5600, y: o.y + 3900 }; }      // 各マスの水場（ダンジョンと巣から離れた場所）

// ---- 行動を選ぶ ----
function think(ch, m, now) {
    const T = TRAIT[m.eco]; if (!T) return;
    m.hun = Math.min(1, m.hun + TH.HUNGER_RATE * ((TH.THINK_MS[0] + TH.THINK_MS[1]) / 2000));
    // 1) 逃げる：捕食者が近づいてきた
    if (T.flees) {
        let pred = null; around(ch, m, TH.FLEE_RANGE, o => { if (o.eco === 'predator' && o.lv >= m.lv - 4 && o.st === 0) { pred = o; return false; } });
        if (pred) { const a = Math.atan2(m.y - pred.y, m.x - pred.x); setEb(m, 'flee', rnd(1.4, 2.4), { tx: m.x + Math.cos(a) * 220, ty: m.y + Math.sin(a) * 220 }); return; }
    }
    // 2) 狩る：おなかが空いた捕食者が、弱い魔物を見つける
    if (T.hunts && m.hun > TH.HUNT_HUNGER) {
        let prey = null, bd = 1e9;
        around(ch, m, TH.PREY_RANGE, o => {
            if ((o.eco === 'grazer' || o.eco === 'raider') && o.st === 0 && !o.contrib.size && o.lv <= m.lv + 2 && leashOk(m, o.x, o.y)) { const d = Math.hypot(o.x - m.x, o.y - m.y); if (d < bd) { bd = d; prey = o; } }
        });
        if (prey) { setEb(m, 'hunt', 9, { prey: prey }); return; }
    }
    // 3) 縄張り争い：種類のちがう捕食者が、近くで出会った
    if (T.fight && Math.random() < 0.25) {
        let rival = null; around(ch, m, 240, o => { if (o.eco === 'predator' && o.tpl !== m.tpl && o.st === 0 && !(o.eb && o.eb.k === 'fight') && o.id > m.id) { rival = o; return false; } });
        if (rival) { setEb(m, 'fight', 3.2, { rival: rival }); setEb(rival, 'fight', 3.2, { rival: m }); return; }
    }
    // 4) 死体に集まる
    if (T.scav && ch.corpses && ch.corpses.length && Math.random() < 0.4) {
        const c = ch.corpses.find(c => Math.hypot(c.x - m.x, c.y - m.y) < TH.SCAV_RANGE && leashOk(m, c.x, c.y));
        if (c) { setEb(m, 'scav', rnd(5, 9), { tx: c.x + rnd(-50, 50), ty: c.y + rnd(-50, 50) }); return; }
    }
    // 5) 隠れる：術士は、人が近づくと距離を取る
    if (T.hides && Math.random() < 0.45) {
        const p = C.nearestPlayer(ch, m.x, m.y, 270, m.box);
        if (p) { const a = Math.atan2(m.y - p.y, m.x - p.x); const tx = m.x + Math.cos(a) * 160, ty = m.y + Math.sin(a) * 160; if (leashOk(m, tx, ty)) { setEb(m, 'hide', rnd(1.2, 2), { tx: tx, ty: ty }); return; } }
    }
    // 6) 眠る：夜の草食・守護者、食べたあとの捕食者
    if (T.sleeps && isNight() && m.hun < 0.6 && Math.random() < 0.35) { setEb(m, 'sleep', rnd(12, 26)); return; }
    // 7) 水場に集まる（草食）／草を食む（草食）
    if (T.water && Math.random() < 0.06) { const w = waterSpot(m); if (leashOk(m, w.x, w.y) || Math.hypot(w.x - m.x, w.y - m.y) < 900) { setEb(m, 'water', rnd(8, 14), { tx: w.x + rnd(-120, 120), ty: w.y + rnd(-120, 120) }); return; } }
    if (T.graze && Math.random() < 0.3) { setEb(m, 'graze', rnd(2.5, 5)); m.hun = Math.max(0, m.hun - 0.1); return; }
    // 8) 見回る（守護者）
    if (T.patrol && Math.random() < 0.6) { const a = Math.random() * 6.2832, r = m.wr * (0.8 + Math.random()); setEb(m, 'patrol', rnd(3, 6), { tx: m.hx + Math.cos(a) * r, ty: m.hy + Math.sin(a) * r }); return; }
    // 9) 群れで動く（襲撃者）：同じ種類の仲間のあとをついていく
    if (T.pack && Math.random() < 0.5) {
        let lead = null; around(ch, m, 320, o => { if (o.tpl === m.tpl && o.id < m.id && Math.hypot(o.x - m.x, o.y - m.y) > 80) { lead = o; return false; } });
        if (lead && leashOk(m, lead.x, lead.y)) { setEb(m, 'follow', rnd(2, 4), { lead: lead }); return; }
    }
}

// ---- 行動を実行する。ふだんの動きを置きかえたら true ----
function run(ch, m, now, dt) {
    const b = m.eb; if (!b) return false;
    if (now >= b.until) { m.eb = null; return false; }
    const sp = m.spd;
    switch (b.k) {
        case 'sleep': return true;
        case 'graze': return true;
        case 'flee': C.step(m, b.tx, b.ty, sp * 1.8, dt); return true;
        case 'hide': C.step(m, b.tx, b.ty, sp * 1.3, dt); return true;
        case 'water': case 'scav': case 'patrol': C.step(m, b.tx, b.ty, sp * (b.k === 'patrol' ? 0.35 : 0.6), dt); return true;
        case 'follow': if (!b.lead || b.lead.dead) { m.eb = null; return false; } if (Math.hypot(b.lead.x - m.x, b.lead.y - m.y) > 70) C.step(m, b.lead.x, b.lead.y, sp * 0.6, dt); return true;
        case 'hunt': {
            const p = b.prey; if (!p || p.dead || p.st !== 0 || p.contrib.size || !leashOk(m, p.x, p.y)) { m.eb = null; return false; }
            const d = C.step(m, p.x, p.y, sp * 1.5, dt);
            if (Math.hypot(p.x - m.x, p.y - m.y) < m.sz * 0.5 + p.sz * 0.5 + TH.PREY_BITE) {      // 食べた
                p.dead = true; p.hp = 0; p.st = 0; p.eb = null; p.rt = now + TH.PREY_RESPAWN_MS; p.tgt = null;
                m.hun = 0; m.eb = null; if (TRAIT[m.eco].eatSleep && Math.random() < 0.7) setEb(m, 'sleep', rnd(TH.EAT_SLEEP[0], TH.EAT_SLEEP[1]));
                if (ch.corpses) { ch.corpses.push({ x: p.x, y: p.y, t: now }); if (ch.corpses.length > 12) ch.corpses.shift(); }
            }
            return true;
        }
        case 'fight': {
            const r = b.rival; if (!r || r.dead || !r.eb || r.eb.k !== 'fight') { m.eb = null; return false; }
            C.step(m, r.x, r.y, sp * 0.9, dt);
            // 争い：どちらも少しずつ傷つく。傷が深いほうが、逃げる（負け）。プレイヤーの経験・戦利品には関係しない
            if (Math.hypot(r.x - m.x, r.y - m.y) < (m.sz + r.sz) * 0.6) { m.hp -= 6 * dt * (r.lv / Math.max(1, m.lv)); if (m.hp < 38) { const a = Math.atan2(m.y - r.y, m.x - r.x); setEb(m, 'flee', 2.6, { tx: m.x + Math.cos(a) * 260, ty: m.y + Math.sin(a) * 260 }); r.eb = null; } }
            return true;
        }
    }
    m.eb = null; return false;
}

// updateMob から、ふだんの動きの代わりに呼ばれる。true なら、この回の動きは生態系が済ませた
function update(ch, m, now, dt) {
    if (m.kind !== 0 || !m.eco) return false;
    if (m.st !== 0) { if (m.eb) m.eb = null; return false; }      // 襲っている最中・帰っている最中は、ふだんの処理
    if (m.hp < 100 && !(m.eb && m.eb.k === 'fight')) m.hp = Math.min(100, m.hp + 6 * dt);      // 争いの傷は、ゆっくり治る
    if (m.eb && run(ch, m, now, dt)) return true;
    if (now >= (m.ecoT || 0)) { m.ecoT = now + rnd(TH.THINK_MS[0], TH.THINK_MS[1]); think(ch, m, now); if (m.eb && run(ch, m, now, dt)) return true; }
    return false;
}

// 気づく距離の倍率（眠い・夜・縄張り）
function aggroMul(m) {
    if (m.kind !== 0 || !m.eco) return 1;
    const T = TRAIT[m.eco] || {};
    if (m.eb && m.eb.k === 'sleep') return TH.SLEEP_WAKE / 250;
    return (T.aggro || 1) * ((T.nightAggro && isNight()) ? T.nightAggro : 1);
}

// 気づいた／攻撃された：眠りから覚める。仲間を呼ぶ。気づいたあとの「威嚇」の間を作る
function onAggro(ch, m, p, now, hurt) {
    if (m.kind !== 0 || !m.eco) return;
    if (m.eb) m.eb = null;
    if (!hurt) m.cd = Math.max(m.cd || 0, TH.WARN_SEC);      // 威嚇：すぐには襲わない（攻撃を受けたときは、すぐ反撃する）
    const T = TRAIT[m.eco] || {};
    if (now - (m.calledAt || 0) < 3000) return;      // 呼ばれて来た魔物は、さらに仲間を呼ばない
    if (Math.random() >= (T.call || 0)) return;
    let n = 0;
    around(ch, m, TH.CALL_RANGE, o => {
        if (n >= TH.CALL_MAX) return false;
        if (o.eco === m.eco && o.st === 0 && !o.sealed) { o.st = 1; o.tgt = p.id; o.cd = rnd(0.5, 1.2); o.eb = null; o.calledAt = now; n++; }
    });
}
function onDeath(ch, m, now) {
    if (m.kind !== 0) return;
    if (!ch.corpses) ch.corpses = [];
    ch.corpses.push({ x: m.x, y: m.y, t: now }); if (ch.corpses.length > 12) ch.corpses.shift();
}
function prune(ch, now) { if (ch.corpses && ch.corpses.length) ch.corpses = ch.corpses.filter(c => now - c.t < TH.CORPSE_LIFE_MS); }
const flagOf = (m) => (m.eb && m.eb.k === 'sleep') ? 4 : 0;      // クライアントに送る目印（4＝眠っている）

module.exports = { init, adopt, update, aggroMul, onAggro, onDeath, prune, flagOf, groupOf, TH, TRAIT };
