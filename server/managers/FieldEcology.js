// ============================================================
//  FieldEcology.js ― フィールドの魔物の「生態系」（第2版：群れ・欲求の点数・仲間割れ・戦争・支配）
// ------------------------------------------------------------
//  魔物は、プレイヤーを襲うためではなく、自分たちが生きるために動く。
//
//  【1. 欲求の点数で行動を選ぶ】
//   魔物は 0〜1 の「欲求」（空腹・恐怖・眠気・縄張り・群れ…）を持ち、行動ごとに点数を計算して、いちばん点数の高い行動を選ぶ。
//     点数 ＝ 欲求をどれだけ満たすか − 距離・危険の損 ＋ 少しのゆらぎ
//   行動：逃げる／狩る／貯蔵庫で食べる／死体に集まる／縄張り争い／隠れる／巣を建てる／見張り台を建てる／巣に戻って眠る／眠る／
//         水場に集まる／草を食む／見回る／群れについていく／群れに戻る／引っ越す／戦争に行く
//   記憶：魔物は「危険だった場所」を覚える（90秒で薄れる）。危険な場所は避け、群れ全体の危険が積もると、群れごと引っ越す。
//
//  【2. 群れ（クラン）】
//   魔物は、群れ（クラン）に所属する。群れには、長・縄張り・勢力・ふん囲気（不満＝stress）・恨み（grudge）がある。
//   ※「群れの外」の魔物（はぐれ者）は、群れに入らず、ほかの群れの獲物にもなる。
//
//  【3. 仲間割れ・戦争・支配】
//   ・仲間割れ：不満（長がいない・飢え・戦争の敗北・支配されている…）がたまると、群れが2つに割れる。割れた2つは、強く恨み合い、すぐに内戦になる
//   ・戦争：縄張りが近い群れどうしの恨みが高まると、戦争が起きる。魔物どうしが戦い、相手の建物を壊す。長引いたら、10分で終わる
//       ※プレイヤーが近くにいない戦争は、強さ比べで、少しずつ決着する
//   ・支配：戦争に大勝すると、負けた群れを従える。従えられた群れは、勝った群れの長のそばに付き従い、建物を取られる
//       ※勝った群れの長を倒すと、支配されていた群れが「解放」される。倒した人は、ボーナスの素材をもらえる
//   ・歯止め：同時に起きる戦争は、1つの部屋で3つまで。戦争・仲間割れのあとは、しばらく冷却時間。死んだ魔物は、普通に復活する
//
//  【4. 建築】 巣・貯蔵庫・見張り台（kind 6 の魔物として、プレイヤーが壊せる）
//
//  ・町の安全地帯・ダンジョン区域には入らない。プレイヤーに襲いかかっている最中（m.st===1）は、ふだんの戦闘の処理に任せる
//  ・数字を変えたいときは、このファイルの上の定数だけ触ればよい（TH.TIME_SCALE を大きくすると、群れの変化が速くなる＝試験用）
// ============================================================
'use strict';

const TH = {
    PREY_RANGE: 380, FLEE_RANGE: 250, CALL_RANGE: 340, CALL_MAX: 5, SCAV_RANGE: 700,
    HUNGER_RATE: 1 / 160, HUNT_HUNGER: 0.35, EAT_SLEEP: [10, 22], NIGHT: [20, 5], THINK_MS: [500, 1100], WARN_SEC: 1.0, SLEEP_WAKE: 90, PREY_BITE: 8,
    CORPSE_LIFE_MS: 40000, PREY_RESPAWN_MS: 30000, NOISE: 0.12, MIN_SCORE: 0.2,
    // 記憶
    MEM_LIFE_MS: 90000, MEM_MAX: 4, MEM_R: 340,
    // 建築
    BUILD_MAX_CH: 28, BUILD_MAX_ZONE: 5, BUILD_GAP: 320, BUILD_SEC: 4, STRUCT_LIFE_MS: 15 * 60000, LARDER_MAX: 5, WATCH_ALARM_MS: 20000, WATCH_RANGE: 380, DEFEND_RANGE: 520,
    // 群れ・戦争
    TIME_SCALE: 1,                // 群れの変化の速さ（試験用に大きくできる）
    NEIGHBOR_R: 1100,             // この距離より近い群れは「隣どうし」
    STRESS_BASE: 0.0012, STRESS_LEADERLESS: 0.0035, STRESS_HUNGRY: 0.0025, STRESS_RULED: 0.0022, STRESS_WAR_LOSS: 0.06,
    GRUDGE_NEIGHBOR: 0.0028,      // 隣どうしの恨みは、1秒にこれだけ増える（約6分で戦争に）
    WAR_MAX_CH: 3, WAR_MS: 10 * 60000, WAR_COOL_MS: 5 * 60000, WAR_MIN_ALIVE: 3, WAR_VIEW_R: 1900,
    SCHISM_MIN: 4, SCHISM_COOL_MS: 8 * 60000, SCHISM_MAX_CH: 2,
    DOMINATE_RATIO: 0.4, DOMINATE_MIN_ALIVE: 3, RULE_MS: 20 * 60000,      // 支配は、最長20分で終わる（独立する）
    WAR_ABSTRACT_RATE: 0.035,     // 誰も見ていない戦争で、1秒ごとに誰かが倒れる確率（約30秒に1体）
    RELOCATE_DANGER: 3.0
};
const STRUCTS = {
    nest: { nm: '魔物の巣', ic: '🪹', col: '#8a6a3a', sz: 46, hk: 6 },
    larder: { nm: '魔物の貯蔵庫', ic: '🍖', col: '#a0522d', sz: 44, hk: 7 },
    watch: { nm: '魔物の見張り台', ic: '🗼', col: '#6b5b8a', sz: 50, hk: 9 }
};
const GROUP_OF = {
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
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

let C = null;
function init(ctx) { C = ctx; }
function groupOf(name) { const n = String(name || ''); for (const g in GROUP_OF) { if (GROUP_OF[g].some(w => n.indexOf(w) >= 0)) return g; } return 'raider'; }
function isNight() { const h = new Date(Date.now() + 9 * 3600000).getUTCHours(); return h >= TH.NIGHT[0] || h < TH.NIGHT[1]; }

// ---------- 群れ（クラン） ----------
const clansOf = (ch) => ch.clans || (ch.clans = new Map());
const warsOf = (ch) => ch.wars || (ch.wars = []);
function clanFor(ch, key, zone, group, x, y) {
    const M = clansOf(ch); let c = M.get(key);
    if (!c) { c = { id: key, zone: zone, eco: group, home: { x: x, y: y }, members: new Set(), leader: null, stress: rnd(0, 0.3), grudge: new Map(), ruler: null, warId: null, cool: 0, danger: 0, moveTo: null, alive: 0, size0: 0, center: { x: x, y: y }, born: Date.now(), schismAt: 0 }; M.set(key, c); }
    return c;
}
function joinClan(ch, m, c) { m.clan = c.id; c.members.add(m.id); c.size0++; }
function makeLeader(ch, c, m) { m.role = 'leader'; m.clan = c.id; c.leader = m.id; c.members.add(m.id); }
function aliveMembers(ch, c) { const a = []; c.members.forEach(id => { const o = ch.mobs.get(id); if (o && !o.dead) a.push(o); }); return a; }
const clanOfMob = (ch, m) => m.clan ? clansOf(ch).get(m.clan) : null;
function related(ch, a, b) { if (!a || !b) return false; if (a === b) return true; const M = clansOf(ch), A = M.get(a), B = M.get(b); return !!((A && A.ruler === b) || (B && B.ruler === a)); }

// 魔物を、生態系に加える（通常の魔物＝kind 0 だけ）
function adopt(m, tplName) { if (m.kind !== 0) return; m.eco = groupOf(tplName); m.hun = Math.random() * 0.4; m.eb = null; m.ecoT = 0; m.calledAt = 0; m.mem = []; m.lastWater = 0; }

// ---------- 記憶（危険だった場所） ----------
function remember(m, x, y, w) { const a = m.mem || (m.mem = []), now = Date.now(); a.push({ x: x, y: y, w: w, t: now }); while (a.length > TH.MEM_MAX) a.shift(); }
function dangerAt(m, x, y, now) {
    let d = 0; const a = m.mem; if (!a) return 0;
    for (let i = a.length - 1; i >= 0; i--) { const e = a[i], age = now - e.t; if (age > TH.MEM_LIFE_MS) { a.splice(i, 1); continue; } const k = 1 - age / TH.MEM_LIFE_MS, r = Math.hypot(e.x - x, e.y - y); if (r < TH.MEM_R) d += e.w * k * (1 - r / TH.MEM_R); }
    return clamp(d, 0, 1.5);
}

// ---------- まわりの探索 ----------
function around(ch, m, r, fn) {
    const k = C.CHUNK, cx0 = Math.floor((m.x - r) / k), cx1 = Math.floor((m.x + r) / k), cy0 = Math.floor((m.y - r) / k), cy1 = Math.floor((m.y + r) / k);
    for (let cx = cx0; cx <= cx1; cx++) for (let cy = cy0; cy <= cy1; cy++) {
        const arr = ch.chunks.get(C.chunkKey(cx, cy)); if (!arr) continue;
        for (let i = 0; i < arr.length; i++) { const o = arr[i]; if (o !== m && !o.dead && (o.kind === 0 || o.kind === 1) && Math.hypot(o.x - m.x, o.y - m.y) <= r) { if (fn(o) === false) return; } }
    }
}
const leashOk = (m, x, y) => Math.hypot(x - m.hx, y - m.hy) < m.lr * 0.9;
function setEb(m, k, sec, o) { m.eb = Object.assign({ k: k, until: Date.now() + sec * 1000 }, o || {}); }
function waterSpot(m) { const o = C.cellOrigin(m.zone); return { x: o.x + 5600, y: o.y + 3900 }; }

// ---------- 建築 ----------
const structsOf = (ch) => ch.structs || (ch.structs = []);
function nearStruct(ch, type, x, y, r, m) { const a = structsOf(ch); for (let i = 0; i < a.length; i++) { const t = a[i]; if (t.dead || t.sk !== type || Math.hypot(t.x - x, t.y - y) >= r) continue; if (!m || (m.clan ? t.clan === m.clan : t.grp === m.eco)) return t; } return null; }
function siteOk(ch, m, x, y, free) {
    if ((!free && !leashOk(m, x, y)) || C.isSafe(x, y)) return false;
    const o = C.cellOrigin(m.zone), rx = x - o.x, ry = y - o.y;
    if (C.inRect(rx, ry, C.DUN.x - 120, C.DUN.y - 120, C.DUN.w + 240, C.DUN.h + 240) || Math.hypot(rx - C.LAIR.x, ry - C.LAIR.y) < 260) return false;
    const a = structsOf(ch); let nz = 0;
    for (let i = 0; i < a.length; i++) { const t = a[i]; if (t.dead) continue; if (Math.hypot(t.x - x, t.y - y) < TH.BUILD_GAP) return false; if (t.zone === m.zone) nz++; }
    return a.length < TH.BUILD_MAX_CH && nz < TH.BUILD_MAX_ZONE;
}
function planSite(ch, m) { for (let i = 0; i < 5; i++) { const a = Math.random() * 6.2832, r = rnd(60, Math.max(120, m.wr * 1.3)), x = m.hx + Math.cos(a) * r, y = m.hy + Math.sin(a) * r; if (siteOk(ch, m, x, y)) return { x: x, y: y }; } return null; }
function startBuild(ch, m, type) { const site = planSite(ch, m); if (!site) return false; setEb(m, 'build', 14, { type: type, tx: site.x, ty: site.y, work: 0 }); return true; }

// ---------- 行動の点数 ----------
function think(ch, m, now) {
    const T = TRAIT[m.eco]; if (!T) return;
    m.hun = Math.min(1, m.hun + TH.HUNGER_RATE * ((TH.THINK_MS[0] + TH.THINK_MS[1]) / 2000));
    const cl = clanOfMob(ch, m), night = isNight(), cand = [];
    const add = (k, s, p) => { if (s > 0.01) cand.push({ k: k, s: s + rnd(0, TH.NOISE), p: p || {} }); };
    const sleepy = clamp((night ? 0.55 : 0) + (1 - m.hun) * 0.35 - (m.hun > 0.7 ? 0.3 : 0), 0, 1);
    const here = dangerAt(m, m.x, m.y, now);
    // 恐怖：捕食者が近い
    if (T.flees) {
        let pred = null, pd = 1e9; around(ch, m, TH.FLEE_RANGE, o => { if (o.eco === 'predator' && o.lv >= m.lv - 4 && o.st === 0 && !related(ch, o.clan, m.clan)) { const d = Math.hypot(o.x - m.x, o.y - m.y); if (d < pd) { pd = d; pred = o; } } });
        if (pred) { const th = (1 - pd / TH.FLEE_RANGE) * clamp(pred.lv / Math.max(1, m.lv), 0.6, 1.6), a = Math.atan2(m.y - pred.y, m.x - pred.x); add('flee', 1.7 * th + 0.3 * here, { tx: m.x + Math.cos(a) * 220, ty: m.y + Math.sin(a) * 220, sec: rnd(1.4, 2.4) }); }
    }
    // 戦争：群れが戦争中
    if (cl && cl.warId != null) add('war', 1.25, { sec: 30 });
    // 引っ越し：群れが、危険な場所を離れると決めた
    if (cl && cl.moveTo) add('relocate', 1.15, { tx: cl.moveTo.x, ty: cl.moveTo.y, sec: 25 });
    // 空腹：貯蔵庫・狩り・死体
    if (T.hunts && m.hun > TH.HUNT_HUNGER) {
        const L = nearStruct(ch, 'larder', m.hx, m.hy, 700, m);
        if (L && L.stock > 0) add('larderEat', 1.35 * m.hun - 0.2 * (Math.hypot(L.x - m.x, L.y - m.y) / 700), { tx: L.x, ty: L.y, larder: L, sec: 10 });
        let prey = null, bd = 1e9;
        around(ch, m, TH.PREY_RANGE, o => { if ((o.eco === 'grazer' || o.eco === 'raider') && o.kind === 0 && o.st === 0 && !o.contrib.size && o.lv <= m.lv + 2 && leashOk(m, o.x, o.y) && !related(ch, o.clan, m.clan)) { const d = Math.hypot(o.x - m.x, o.y - m.y); if (d < bd) { bd = d; prey = o; } } });
        if (prey) add('hunt', 1.3 * m.hun - 0.45 * (bd / TH.PREY_RANGE) - 0.35 * dangerAt(m, prey.x, prey.y, now), { prey: prey, sec: 9 });
    }
    if (T.scav && ch.corpses && ch.corpses.length) {
        const c = ch.corpses.find(c => Math.hypot(c.x - m.x, c.y - m.y) < TH.SCAV_RANGE && leashOk(m, c.x, c.y));
        if (c) add('scav', 0.25 + 0.55 * m.hun - 0.3 * (Math.hypot(c.x - m.x, c.y - m.y) / TH.SCAV_RANGE) - 0.4 * dangerAt(m, c.x, c.y, now), { tx: c.x + rnd(-50, 50), ty: c.y + rnd(-50, 50), sec: rnd(5, 9) });
    }
    // 縄張り争い：種類のちがう捕食者どうし
    if (T.fight) { let rival = null; around(ch, m, 240, o => { if (o.eco === 'predator' && o.tpl !== m.tpl && o.st === 0 && !(o.eb && o.eb.k === 'fight') && o.id > m.id && !related(ch, o.clan, m.clan)) { rival = o; return false; } }); if (rival) add('fight', 0.5, { rival: rival, sec: 3.2 }); }
    // 隠れる（術士）
    if (T.hides) { const p = C.nearestPlayer(ch, m.x, m.y, 270, m.box); if (p) { const a = Math.atan2(m.y - p.y, m.x - p.x), tx = m.x + Math.cos(a) * 160, ty = m.y + Math.sin(a) * 160; if (leashOk(m, tx, ty)) add('hide', 0.9 * (1 - Math.hypot(p.x - m.x, p.y - m.y) / 270) - 0.2 * here, { tx: tx, ty: ty, sec: rnd(1.2, 2) }); } }
    // 眠り・巣・建築
    const nest = nearStruct(ch, 'nest', m.x, m.y, 700, m);
    if ((T.sleeps || T.hunts) && sleepy > 0.3) {
        if (nest && Math.hypot(nest.x - m.x, nest.y - m.y) > 70) add('gohome', 1.2 * sleepy - 0.1 * (Math.hypot(nest.x - m.x, nest.y - m.y) / 700), { tx: nest.x + rnd(-25, 25), ty: nest.y + rnd(-25, 25), sec: 10 });
        else add('sleep', 1.1 * sleepy - (nest ? 0 : 0.1) - 0.5 * here, { sec: rnd(12, 26) });
    }
    if (!nest && sleepy > 0.25) { const s0 = 0.9 * sleepy + 0.25 - 0.4 * dangerAt(m, m.hx, m.hy, now); if (s0 > TH.MIN_SCORE && Math.random() < 0.25) add('build', s0, { type: 'nest' }); }
    if (T.hides && !nearStruct(ch, 'watch', m.hx, m.hy, 700)) add('build', 0.45, { type: 'watch' });
    // 水・草・見回り・群れ
    if (T.water) { const th = clamp((now - (m.lastWater || 0)) / 160000, 0, 1), w = waterSpot(m); if (leashOk(m, w.x, w.y) || Math.hypot(w.x - m.x, w.y - m.y) < 900) add('water', 0.15 + 0.5 * th * (night ? 0.5 : 1) - 0.4 * dangerAt(m, w.x, w.y, now), { tx: w.x + rnd(-120, 120), ty: w.y + rnd(-120, 120), sec: rnd(8, 14) }); }
    if (T.graze) add('graze', 0.2 + 0.35 * (m.hun < 0.9 ? m.hun : 0), { sec: rnd(2.5, 5) });
    if (T.patrol) { const a = Math.random() * 6.2832, r = m.wr * (0.8 + Math.random()); add('patrol', 0.42, { tx: m.hx + Math.cos(a) * r, ty: m.hy + Math.sin(a) * r, sec: rnd(3, 6) }); }
    if (cl) {
        const lead = cl.leader != null && cl.leader !== m.id ? ch.mobs.get(cl.leader) : null;
        if (lead && !lead.dead) { const d = Math.hypot(lead.x - m.x, lead.y - m.y); if (d > 80 && leashOk(m, lead.x, lead.y)) add('follow', 0.15 + 0.5 * clamp((d - 90) / 300, 0, 1), { lead: lead, sec: rnd(2, 4) }); }
        if (cl.ruler) { const R = clansOf(ch).get(cl.ruler), rl = R && R.leader != null ? ch.mobs.get(R.leader) : null; if (rl && !rl.dead) add('attend', 0.55, { lead: rl, sec: rnd(3, 6) }); }      // 従属：支配者の長のそばに付き従う
        if (Math.hypot(m.hx - m.x, m.hy - m.y) > m.wr * 2.2) add('rally', 0.8, { tx: m.hx, ty: m.hy, sec: 6 });
    } else if (T.pack) { let lead = null; around(ch, m, 320, o => { if (o.tpl === m.tpl && o.id < m.id && Math.hypot(o.x - m.x, o.y - m.y) > 80) { lead = o; return false; } }); if (lead && leashOk(m, lead.x, lead.y)) add('follow', 0.4, { lead: lead, sec: rnd(2, 4) }); }
    // いちばん高い点数の行動を選ぶ（点数が低すぎるときは、ふだんのうろうろ）
    cand.sort((a, b) => b.s - a.s);
    m.dbg = cand.slice(0, 3).map(c => c.k + ':' + c.s.toFixed(2));
    for (let i = 0; i < cand.length; i++) {
        const c = cand[i]; if (c.s < TH.MIN_SCORE) break;
        if (c.k === 'build') { if (!startBuild(ch, m, c.p.type)) continue; return; }
        if (c.k === 'war') { const w = warOf(ch, cl); if (!w) continue; setEb(m, 'war', 40, { w: w }); return; }
        if (c.k === 'fight') { const r = c.p.rival; setEb(m, 'fight', c.p.sec, { rival: r }); setEb(r, 'fight', c.p.sec, { rival: m }); return; }
        if (c.k === 'water') m.lastWater = now;
        setEb(m, c.k, c.p.sec || 3, c.p); return;
    }
}

// ---------- 行動の実行：ふだんの動きの代わりにしたら true ----------
function run(ch, m, now, dt) {
    const b = m.eb; if (!b) return false;
    if (now >= b.until) { m.eb = null; return false; }
    const sp = m.spd;
    switch (b.k) {
        case 'build': {
            if (Math.hypot(b.tx - m.x, b.ty - m.y) > 26) { C.step(m, b.tx, b.ty, sp * 0.8, dt); return true; }
            b.work += dt;
            if (b.work >= TH.BUILD_SEC) { if (siteOk(ch, m, b.tx, b.ty)) C.makeStruct(ch, b.type, b.tx, b.ty, m); m.eb = null; if (b.type === 'nest') setEb(m, 'sleep', rnd(10, 18)); }
            return true;
        }
        case 'gohome': { if (Math.hypot(b.tx - m.x, b.ty - m.y) > 40) { C.step(m, b.tx, b.ty, sp * 0.7, dt); return true; } setEb(m, 'sleep', rnd(14, 28)); return true; }
        case 'larderEat': {
            const L = b.larder; if (!L || L.dead || L.stock <= 0) { m.eb = null; return false; }
            if (Math.hypot(L.x - m.x, L.y - m.y) > 50) { C.step(m, L.x, L.y, sp * 0.9, dt); return true; }
            L.stock--; m.hun = 0; setEb(m, 'sleep', rnd(TH.EAT_SLEEP[0], TH.EAT_SLEEP[1])); return true;
        }
        case 'sleep': case 'graze': return true;
        case 'flee': C.step(m, b.tx, b.ty, sp * 1.8, dt); return true;
        case 'hide': C.step(m, b.tx, b.ty, sp * 1.3, dt); return true;
        case 'water': case 'scav': case 'patrol': C.step(m, b.tx, b.ty, sp * (b.k === 'patrol' ? 0.35 : 0.6), dt); return true;
        case 'rally': { if (Math.hypot(b.tx - m.x, b.ty - m.y) < 60) { m.eb = null; return false; } C.step(m, b.tx, b.ty, sp * 0.9, dt); return true; }
        case 'follow': case 'attend': if (!b.lead || b.lead.dead) { m.eb = null; return false; } if (Math.hypot(b.lead.x - m.x, b.lead.y - m.y) > (b.k === 'attend' ? 110 : 70)) C.step(m, b.lead.x, b.lead.y, sp * 0.6, dt); return true;
        case 'relocate': {      // 群れの引っ越し：新しい縄張りへ。着いたら、そこを新しい巣（縄張り）にする
            if (Math.hypot(b.tx - m.x, b.ty - m.y) > 90) { C.step(m, b.tx, b.ty, sp * 0.8, dt); if (m.rch) C.rechunk(ch, m); return true; }
            m.hx = b.tx + rnd(-60, 60); m.hy = b.ty + rnd(-60, 60); m.eb = null; m.rch = false; C.rechunk(ch, m); return false;
        }
        case 'hunt': {
            const p = b.prey; if (!p || p.dead || p.st !== 0 || p.contrib.size || !leashOk(m, p.x, p.y)) { m.eb = null; return false; }
            C.step(m, p.x, p.y, sp * 1.5, dt);
            if (Math.hypot(p.x - m.x, p.y - m.y) < m.sz * 0.5 + p.sz * 0.5 + TH.PREY_BITE) {
                p.dead = true; p.hp = 0; p.st = 0; p.eb = null; p.rt = now + TH.PREY_RESPAWN_MS; p.tgt = null;
                m.hun = 0; m.eb = null;
                const L = nearStruct(ch, 'larder', m.hx, m.hy, 500, m);
                if (L) L.stock = Math.min(TH.LARDER_MAX, L.stock + 1);
                else if (Math.random() < 0.6 && startBuild(ch, m, 'larder')) { /* 貯蔵庫を建てに行く */ }
                if (!m.eb && TRAIT[m.eco].eatSleep && Math.random() < 0.7) setEb(m, 'sleep', rnd(TH.EAT_SLEEP[0], TH.EAT_SLEEP[1]));
                if (ch.corpses) { ch.corpses.push({ x: p.x, y: p.y, t: now }); if (ch.corpses.length > 12) ch.corpses.shift(); }
            }
            return true;
        }
        case 'fight': {
            const r = b.rival; if (!r || r.dead || !r.eb || r.eb.k !== 'fight') { m.eb = null; return false; }
            C.step(m, r.x, r.y, sp * 0.9, dt);
            if (Math.hypot(r.x - m.x, r.y - m.y) < (m.sz + r.sz) * 0.6) { m.hp -= 6 * dt * (r.lv / Math.max(1, m.lv)); if (m.hp < 38) { const a = Math.atan2(m.y - r.y, m.x - r.x); setEb(m, 'flee', 2.6, { tx: m.x + Math.cos(a) * 260, ty: m.y + Math.sin(a) * 260 }); r.eb = null; } }
            return true;
        }
        case 'war': return runWar(ch, m, now, dt, b);
    }
    m.eb = null; return false;
}

// ---------- 戦争 ----------
function warOf(ch, cl) { if (!cl || cl.warId == null) return null; return warsOf(ch).find(w => w.id === cl.warId) || null; }
let WAR_NO = 1;
function startWar(ch, A, B, cause, now) {
    const w = { id: WAR_NO++, a: A.id, b: B.id, t0: now, until: now + TH.WAR_MS / Math.max(1, TH.TIME_SCALE ** 0.5), a0: Math.max(1, aliveMembers(ch, A).length), b0: Math.max(1, aliveMembers(ch, B).length), cause: cause, kills: [0, 0] };
    warsOf(ch).push(w); A.warId = B.warId = w.id;
    [A, B].forEach(c => c.members.forEach(id => { const o = ch.mobs.get(id); if (o && !o.dead && o.eb) { o.eb = null; o.ecoT = 0; } }));      // すぐに、戦争のために動き出す
    return w;
}
function enemyOf(ch, w, cid) { return clansOf(ch).get(w.a === cid ? w.b : w.a); }
function warKill(ch, t, by, now) {
    t.dead = true; t.hp = 0; t.st = 0; t.eb = null; t.tgt = null; t.rt = now + TH.PREY_RESPAWN_MS; t.contrib.clear();
    if (ch.corpses) { ch.corpses.push({ x: t.x, y: t.y, t: now }); if (ch.corpses.length > 12) ch.corpses.shift(); }
}
function runWar(ch, m, now, dt, b) {
    const w = b.w, cl = clanOfMob(ch, m); if (!w || !cl || cl.warId !== w.id) { m.eb = null; m.rch = false; return false; }
    const en = enemyOf(ch, w, cl.id); if (!en) { m.eb = null; return false; }
    m.rch = true;
    if (!b.tg || b.tg.dead || (b.tg.hp != null && b.tg.hp <= 0) || now > (b.rt || 0)) {      // 目標を選ぶ：近い敵 → 敵の建物 → 敵の縄張り
        b.rt = now + 1500; let best = null, bd = 1400;
        en.members.forEach(id => { const o = ch.mobs.get(id); if (o && !o.dead) { const d = Math.hypot(o.x - m.x, o.y - m.y); if (d < bd) { bd = d; best = o; } } });
        if (!best) structsOf(ch).forEach(t => { if (!t.dead && t.clan === en.id) { const d = Math.hypot(t.x - m.x, t.y - m.y); if (d < bd) { bd = d; best = t; } } });
        b.tg = best || { x: en.home.x, y: en.home.y, home: true };
    }
    const t = b.tg, reach = ((m.sz || 24) + (t.sz || 24)) * 0.55 + 8, d = Math.hypot(t.x - m.x, t.y - m.y);
    if (d > reach) { C.step(m, t.x, t.y, m.spd * 1.25, dt); C.rechunk(ch, m); return true; }
    if (t.home) { b.tg = null; return true; }
    if (t.kind === 6) {      // 建物を壊す
        t.hp -= 6 * dt; if (t.hp <= 0) { onStructDeath(ch, t); C.removeMob(ch, t); b.tg = null; }
    } else {                 // 魔物どうしの戦い：強いほうが、速く削る（体力は%）
        t.hp -= 4.5 * dt * Math.pow(m.lv / Math.max(1, t.lv), 0.8);      // 1対1で、約20秒かかる。何体かで囲むと、速い
        if (t.hp <= 0) { warKill(ch, t, m, now); w.kills[w.a === cl.id ? 0 : 1]++; b.tg = null; }
    }
    return true;
}
function endWar(ch, w, now) {
    const M = clansOf(ch), A = M.get(w.a), B = M.get(w.b);
    warsOf(ch).splice(warsOf(ch).indexOf(w), 1);
    if (!A || !B) { [A, B].forEach(c => { if (c) c.warId = null; }); return; }
    const ra = aliveMembers(ch, A).length / w.a0, rb = aliveMembers(ch, B).length / w.b0;
    [A, B].forEach(c => { c.warId = null; c.cool = now + TH.WAR_COOL_MS; c.grudge.set(c === A ? B.id : A.id, 0.25); c.members.forEach(id => { const o = ch.mobs.get(id); if (o) { o.eb = null; o.rch = false; o.ecoT = 0; } }); });
    const win = ra >= rb ? A : B, lose = win === A ? B : A, rw = Math.max(ra, rb), rl = Math.min(ra, rb);
    lose.stress = clamp(lose.stress + TH.STRESS_WAR_LOSS * 2, 0, 1.2); win.stress = clamp(win.stress - 0.25, 0, 1.2);
    if (rl < TH.DOMINATE_RATIO && rw >= 0.5 && aliveMembers(ch, win).length >= TH.DOMINATE_MIN_ALIVE && !win.ruler) {      // 大勝：負けた群れを従える。建物も取る
        lose.ruler = win.id; lose.ruledAt = now; lose.stress = clamp(lose.stress, 0.3, 1.2);
        structsOf(ch).forEach(t => { if (t.clan === lose.id) { t.clan = win.id; t.grp = win.eco; } });
        C.toChannel(ch, 'field:announce', { text: '⛓️ ' + zoneName(ch, win.zone) + 'で、魔物の群れが別の群れを従えた！（群れの長を倒せば、解放できる）', k: 'info' });
    }
}
const zoneName = (ch, z) => { try { return C.layers.get(ch.layer || 1).zones[z] || '地域'; } catch (e) { return '地域'; } };

// ---------- 仲間割れ ----------
let CLAN_NO = 1;
function schism(ch, A, now) {
    const mem = aliveMembers(ch, A).filter(o => o.id !== A.leader).sort((a, b) => a.id - b.id);
    const half = mem.filter((_, i) => i % 2 === 1); if (half.length < 2) return false;
    const n = ch.clans.size + CLAN_NO++, B = clanFor(ch, A.id + '#' + n, A.zone, A.eco, A.home.x, A.home.y);
    const a = Math.random() * 6.2832; let hx = A.home.x + Math.cos(a) * 560, hy = A.home.y + Math.sin(a) * 560;
    const probe = { zone: A.zone, hx: A.home.x, hy: A.home.y, lr: 9999 };
    for (let i = 0; i < 8 && !siteOk(ch, probe, hx, hy, true); i++) { const aa = Math.random() * 6.2832; hx = A.home.x + Math.cos(aa) * 560; hy = A.home.y + Math.sin(aa) * 560; }
    B.home = { x: hx, y: hy }; B.moveTo = { x: hx, y: hy }; B.size0 = 0; B.stress = 0.2;
    half.forEach(o => { A.members.delete(o.id); joinClan(ch, o, B); o.rch = true; o.eb = null; o.ecoT = 0; });
    A.size0 = A.members.size; A.stress = 0.2; A.schismAt = B.schismAt = now;
    A.grudge.set(B.id, 1.2); B.grudge.set(A.id, 1.2);
    startWar(ch, A, B, 'schism', now);
    C.toChannel(ch, 'field:announce', { text: '🔥 ' + zoneName(ch, A.zone) + 'で、魔物の群れが仲間割れを起こした！ 内戦が始まる…', k: 'info' });
    ch.schisms = (ch.schisms || 0) + 1;
    return true;
}

// ---------- 群れの時間の流れ（1秒ごと） ----------
function playersNear(ch, x, y, r) { let n = false; ch.players.forEach(p => { if (Math.hypot(p.x - x, p.y - y) < r) n = true; }); return n; }
function tickClans(ch, now) {
    if (now < (ch.clanT || 0)) return; const dt = ((ch.clanT ? now - (ch.clanT - 1000) : 1000) / 1000) * TH.TIME_SCALE; ch.clanT = now + 1000;
    const M = clansOf(ch); if (!M.size) return;
    const byZone = new Map();
    M.forEach(c => {
        const al = aliveMembers(ch, c); c.alive = al.length;
        if (al.length) { let sx = 0, sy = 0, hun = 0; al.forEach(o => { sx += o.x; sy += o.y; hun += (o.hun || 0); }); c.center = { x: sx / al.length, y: sy / al.length }; c.hunAvg = hun / al.length; }
        const leaderAlive = c.leader != null && ch.mobs.get(c.leader) && !ch.mobs.get(c.leader).dead;
        c.stress = clamp(c.stress + dt * (TH.STRESS_BASE + (leaderAlive ? 0 : TH.STRESS_LEADERLESS) + ((c.hunAvg || 0) > 0.8 ? TH.STRESS_HUNGRY : 0) + (c.ruler ? TH.STRESS_RULED : 0)) - (c.warId != null ? 0 : 0), 0, 1.3);
        c.danger = Math.max(0, c.danger - dt * 0.02);
        if (c.moveTo && al.length && al.every(o => Math.hypot(o.hx - c.moveTo.x, o.hy - c.moveTo.y) < 200)) { c.home = { x: c.moveTo.x, y: c.moveTo.y }; c.moveTo = null; }
        if (c.ruler && (!M.get(c.ruler) || now - (c.ruledAt || now) > TH.RULE_MS / Math.max(1, TH.TIME_SCALE))) { c.ruler = null; c.stress = Math.min(c.stress, 0.4); }      // 支配が終わる（独立）
        if (c.zone != null) { (byZone.get(c.zone) || byZone.set(c.zone, []).get(c.zone)).push(c); }
    });
    const wars = warsOf(ch);
    // 引っ越し：危険がたまった群れは、縄張りを移す
    M.forEach(c => {
        if (c.warId != null || c.moveTo || c.danger < TH.RELOCATE_DANGER || c.alive < 2) return;
        const a0 = Math.atan2(c.home.y - c.center.y, c.home.x - c.center.x) + rnd(-1, 1), probe = { zone: c.zone, hx: c.home.x, hy: c.home.y, lr: 9999 };
        for (let i = 0; i < 6; i++) { const r = rnd(600, 900), x = c.home.x + Math.cos(a0 + i) * r, y = c.home.y + Math.sin(a0 + i) * r; if (siteOk(ch, probe, x, y, true)) { c.moveTo = { x: x, y: y }; c.danger = 0; aliveMembers(ch, c).forEach(o => { o.rch = true; o.eb = null; o.ecoT = 0; }); break; } }
    });
    // 隣どうしの恨み・戦争の開始・仲間割れ
    byZone.forEach(list => {
        for (let i = 0; i < list.length; i++) for (let j = i + 1; j < list.length; j++) {
            const A = list[i], B = list[j]; if (Math.hypot(A.home.x - B.home.x, A.home.y - B.home.y) > TH.NEIGHBOR_R) continue;
            if (A.warId != null || B.warId != null || now < A.cool || now < B.cool || related(ch, A.id, B.id)) continue;
            const g = (A.grudge.get(B.id) || 0) + dt * TH.GRUDGE_NEIGHBOR * (1 + 0.3 * (A.stress + B.stress)); A.grudge.set(B.id, g); B.grudge.set(A.id, g);
            if (g >= 1 && wars.length < TH.WAR_MAX_CH && A.alive >= TH.WAR_MIN_ALIVE && B.alive >= TH.WAR_MIN_ALIVE) startWar(ch, A, B, 'territory', now);
        }
    });
    M.forEach(c => { if (c.stress >= 1 && c.alive >= TH.SCHISM_MIN && c.warId == null && now - c.schismAt > TH.SCHISM_COOL_MS && (ch.schisms || 0) < TH.SCHISM_MAX_CH + Math.floor(M.size / 40)) { c.stress = 0.3; schism(ch, c, now); } });
    // 戦争の経過・終わり
    for (let i = wars.length - 1; i >= 0; i--) {
        const w = wars[i], A = M.get(w.a), B = M.get(w.b); if (!A || !B) { endWar(ch, w, now); continue; }
        const aa = aliveMembers(ch, A).length, bb = aliveMembers(ch, B).length;
        const seen = playersNear(ch, A.center.x, A.center.y, TH.WAR_VIEW_R) || playersNear(ch, B.center.x, B.center.y, TH.WAR_VIEW_R);
        if (!seen && (aa > 0 && bb > 0)) {      // 誰も見ていない戦争は、強さ比べで、少しずつ決着する
            const pa = aa * (A.size0 ? 1 : 1), pb = bb; if (Math.random() < TH.WAR_ABSTRACT_RATE * TH.TIME_SCALE ** 0.5) { const loser = (Math.random() * (pa + pb) < pa) ? B : A, victims = aliveMembers(ch, loser).filter(o => o.id !== loser.leader); if (victims.length) warKill(ch, victims[(Math.random() * victims.length) | 0], null, now); }
        }
        if (now >= w.until || aa <= w.a0 / 3 || bb <= w.b0 / 3 || aa === 0 || bb === 0) endWar(ch, w, now);
    }
}

// ---------- ふだんの更新（魔物ごと） ----------
function update(ch, m, now, dt) {
    if (m.kind !== 0 || !m.eco) return false;
    if (m.st !== 0) { if (m.eb) m.eb = null; return false; }
    if (m.hp < 100 && !(m.eb && (m.eb.k === 'fight' || m.eb.k === 'war'))) m.hp = Math.min(100, m.hp + 6 * dt);
    if (m.eb && run(ch, m, now, dt)) return true;
    if (now >= (m.ecoT || 0)) { m.ecoT = now + rnd(TH.THINK_MS[0], TH.THINK_MS[1]); think(ch, m, now); if (m.eb && run(ch, m, now, dt)) return true; }
    return false;
}

// ---------- 建物（kind 6 の魔物） ----------
function updateStruct(ch, m, now, dt) {
    m.st = 0; m.tgt = null;
    if (now - m.builtAt > TH.STRUCT_LIFE_MS) { onStructDeath(ch, m); C.removeMob(ch, m); return; }
    if (m.sk === 'watch' && now >= (m.thinkAt || 0)) {
        m.thinkAt = now + 500;
        if (now >= (m.alarmAt || 0)) {
            const p = C.nearestPlayer(ch, m.x, m.y, TH.WATCH_RANGE, null);
            if (p) {
                m.alarmAt = now + TH.WATCH_ALARM_MS; let n = 0;
                around(ch, m, 560, o => { if (n >= 7) return false; if (o.kind === 0 && o.st === 0 && o.eco && !o.sealed && (!m.clan || o.clan === m.clan || related(ch, o.clan, m.clan))) { o.st = 1; o.tgt = p.id; o.cd = rnd(0.6, 1.4); o.eb = null; o.calledAt = now; n++; } });
                if (n) C.toPlayer(p, 'field:announce', { text: '📣 見張りに見つかった！ 魔物が集まってくる…', k: 'info' });
            }
        }
    }
}
function defend(ch, m, p, now) {
    if (now - (m.defAt || 0) < 4000) return; m.defAt = now; let n = 0;
    around(ch, m, TH.DEFEND_RANGE, o => { if (n >= 6) return false; if (o.kind === 0 && o.st === 0 && o.eco && !o.sealed && (m.clan ? related(ch, o.clan, m.clan) : (!m.grp || o.eco === m.grp))) { o.st = 1; o.tgt = p.id; o.cd = rnd(0.5, 1.1); o.eb = null; o.calledAt = now; n++; } });
    const cl = m.clan ? clansOf(ch).get(m.clan) : null; if (cl) cl.danger += 0.6;
}
function onStructDeath(ch, m) { const a = structsOf(ch), i = a.indexOf(m); if (i >= 0) a.splice(i, 1); }

// ---------- 外から呼ばれる ----------
function aggroMul(m) {
    if (m.kind !== 0 || !m.eco) return 1;
    const T = TRAIT[m.eco] || {};
    if (m.eb && m.eb.k === 'sleep') return TH.SLEEP_WAKE / 250;
    return (T.aggro || 1) * ((T.nightAggro && isNight()) ? T.nightAggro : 1);
}
function onAggro(ch, m, p, now, hurt) {
    if (m.kind === 6) { defend(ch, m, p, now); return; }
    if (m.kind !== 0 || !m.eco) return;
    if (m.eb) m.eb = null;
    if (hurt) { remember(m, p.x, p.y, 1); const cl = clanOfMob(ch, m); if (cl) cl.danger += 0.25; }      // 痛い目にあった場所を覚える
    if (!hurt) m.cd = Math.max(m.cd || 0, TH.WARN_SEC);
    const T = TRAIT[m.eco] || {};
    if (now - (m.calledAt || 0) < 3000) return;
    if (Math.random() >= (T.call || 0)) return;
    let n = 0;
    around(ch, m, TH.CALL_RANGE, o => {
        if (n >= TH.CALL_MAX) return false;
        const kin = (o.clan && m.clan) ? related(ch, o.clan, m.clan) : o.eco === m.eco;
        if (o.kind === 0 && kin && o.st === 0 && !o.sealed) { o.st = 1; o.tgt = p.id; o.cd = rnd(0.5, 1.2); o.eb = null; o.calledAt = now; n++; }
    });
}
function onDeath(ch, m, now) {
    if (m.kind !== 0 && m.kind !== 1) return;
    if (m.kind === 0 || m.role === 'leader') { if (!ch.corpses) ch.corpses = []; ch.corpses.push({ x: m.x, y: m.y, t: now }); if (ch.corpses.length > 12) ch.corpses.shift(); }
    const cl = clanOfMob(ch, m); if (cl) { cl.danger += 0.5; cl.stress = clamp(cl.stress + 0.02, 0, 1.3); }      // 仲間が倒されると、群れの危険と不満がたまる
}
// 長が倒された：支配されていた群れが解放される。倒した人へのボーナスの数を返す
function onLeaderDeath(ch, m, killer) {
    if (m.role !== 'leader') return 0;
    const cl = clanOfMob(ch, m); if (!cl) return 0; let n = 0;
    clansOf(ch).forEach(c => { if (c.ruler === cl.id) { c.ruler = null; c.stress = 0.2; n++; } });
    if (n && killer) C.toPlayer(killer, 'field:announce', { text: '🔓 支配されていた群れが、解放された！', k: 'info' });
    return n;
}
function prune(ch, now) { if (ch.corpses && ch.corpses.length) ch.corpses = ch.corpses.filter(c => now - c.t < TH.CORPSE_LIFE_MS); }
const flagOf = (m) => (m.eb && m.eb.k === 'sleep') ? 4 : ((m.eb && m.eb.k === 'war') ? 8 : 0);      // クライアントに送る目印（4＝眠っている／8＝戦争中）
function explain(m) { return { eco: m.eco, clan: m.clan, hun: +(m.hun || 0).toFixed(2), eb: m.eb ? m.eb.k : null, top: m.dbg || [] }; }

module.exports = { init, adopt, update, updateStruct, onStructDeath, aggroMul, onAggro, onDeath, onLeaderDeath, prune, flagOf, groupOf, clanFor, joinClan, makeLeader, tickClans, explain, TH, TRAIT, STRUCTS, _clans: clansOf, _wars: warsOf };
