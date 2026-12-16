// server/managers/RankManager.js
// ============================================
// ランク戦（索敵から始まる対人戦）。サーバーが「正」で、位置・当たり判定・視界をすべてここで決める。
//   ・街マップの上で、最初は敵の位置が分からない。レーダー（おおまかな反応）と目視と索敵センサーで探る
//   ・1人1回だけ。倒されたらその試合は観戦（復活なし）
//   ・ソロ（1対1）とチーム（3対3）。人が足りないときは、しばらく待ってから CPU が入る（CPU が入った試合はポイントなしの練習戦）
//   ・勝つとランクポイントが増え、負けると減る（相手との差を見て増減）
// ============================================
"use strict";
const fs = require("fs");
const path = require("path");
const S = require("../../client/js/rank-shared.js");

const FILE = path.join(__dirname, "..", "data", "rank.json");
const TICK_MS = 50, DT = TICK_MS / 1000;
const MODES = {
    solo: { size: 1, n: 5, time: 150, fillAfter: 25 },
    team: { size: 3, n: 7, time: 180, fillAfter: 45 }
};
const START_PTS = 1000, K = 28;

// ---------- 保存 ----------
let db = { players: {} };
try { const j = JSON.parse(fs.readFileSync(FILE, "utf-8")); if (j && j.players) db = j; } catch (e) { /* 初回 */ }
let saveTimer = null;
function save() {
    if (saveTimer) return;
    saveTimer = setTimeout(() => {
        saveTimer = null;
        try { fs.writeFileSync(FILE + ".tmp", JSON.stringify(db), "utf-8"); fs.renameSync(FILE + ".tmp", FILE); }
        catch (e) { console.error("[rank] 保存に失敗:", e.message); }
    }, 800);
}
function rec(pid, name) {
    let r = db.players[pid];
    if (!r) r = db.players[pid] = { pts: START_PTS, wins: 0, losses: 0, draws: 0, name: name || "" };
    if (name) r.name = String(name).slice(0, 16);
    return r;
}
function myRank(pid) {
    const r = db.players[pid] || { pts: START_PTS, wins: 0, losses: 0, draws: 0 };
    const t = S.tierOf(r.pts);
    return { pts: r.pts, wins: r.wins, losses: r.losses, draws: r.draws, tier: t.name, color: t.color };
}
function board(pid) {
    const list = Object.keys(db.players).map(id => ({ id: id, name: db.players[id].name || "名無し", pts: db.players[id].pts, g: db.players[id].wins + db.players[id].losses + db.players[id].draws }))
        .filter(x => x.g > 0).sort((a, b) => b.pts - a.pts);
    const idx = list.findIndex(x => x.id === pid);
    return { top: list.slice(0, 20).map((x, i) => ({ n: i + 1, name: x.name, pts: x.pts, tier: S.tierOf(x.pts).name, me: x.id === pid })), me: idx >= 0 ? idx + 1 : null, total: list.length };
}

// ---------- 状態 ----------
let io = null;
const queues = { solo: [], team: [] };
const matches = new Map();
const inMatch = new Map();      // playerId -> match
const queued = new Map();       // playerId -> 待機エントリ
let nextMatchNo = 1, tickTimer = null;

function init(_io) { io = _io; setInterval(matchmake, 1000); }
const emitTo = (sid, ev, data) => { if (io && sid) io.to(sid).emit(ev, data); };

// ---------- 待機・マッチング ----------
function sanitizeEntry(socket, d) {
    const pid = d && d.playerId;
    if (!pid || typeof pid !== "string") return { err: "no_player" };
    const role = d.role, gadgets = Array.isArray(d.gadgets) ? d.gadgets.slice(0, 2) : [];
    if (!S.validLoadout(role, gadgets)) return { err: "bad_loadout" };
    const r = rec(pid, d.name);
    return { e: { pid: pid, sid: socket.id, name: String(d.name || "名無し").slice(0, 16), avatar: d.avatar || null, role: role, gadgets: gadgets, pts: r.pts, since: Date.now() } };
}
function enqueue(socket, d) {
    const mode = d && d.mode; if (!MODES[mode]) return { err: "bad_mode" };
    const x = sanitizeEntry(socket, d); if (x.err) return x;
    if (inMatch.has(x.e.pid)) return { err: "in_match" };
    cancel(x.e.pid);
    x.e.mode = mode; queues[mode].push(x.e); queued.set(x.e.pid, x.e);
    socket.data.rankPid = x.e.pid;
    return { ok: true, waiting: queues[mode].length, need: MODES[mode].size * 2 };
}
function cancel(pid) {
    const e = queued.get(pid); if (!e) return false;
    queues[e.mode] = queues[e.mode].filter(q => q.pid !== pid); queued.delete(pid); return true;
}
function matchmake() {
    const now = Date.now();
    for (const mode of Object.keys(MODES)) {
        const M = MODES[mode], need = M.size * 2;
        let q = queues[mode]; if (!q.length) continue;
        q.sort((a, b) => a.pts - b.pts);
        // ポイントの近い人どうしを探す。待つほど許す差が広がる
        for (let i = 0; i + need <= q.length;) {
            const grp = q.slice(i, i + need), spread = grp[need - 1].pts - grp[0].pts;
            const wait = (now - Math.min.apply(null, grp.map(g => g.since))) / 1000;
            if (spread <= 120 + wait * 25) { q.splice(i, need); grp.forEach(g => queued.delete(g.pid)); startMatch(mode, grp, true); }
            else i++;
        }
        // 長く待っている人は、CPU を入れて練習戦にする（ポイントは動かない）
        q.slice().forEach(e => {
            if ((now - e.since) / 1000 >= M.fillAfter && queued.has(e.pid)) {
                const mates = [e]; queues[mode] = queues[mode].filter(x => x.pid !== e.pid); queued.delete(e.pid);
                startMatch(mode, mates, false);
            }
        });
    }
}
function practice(socket, d) {
    const mode = d && d.mode; if (!MODES[mode]) return { err: "bad_mode" };
    const x = sanitizeEntry(socket, d); if (x.err) return x;
    if (inMatch.has(x.e.pid)) return { err: "in_match" };
    cancel(x.e.pid); x.e.mode = mode; socket.data.rankPid = x.e.pid;
    startMatch(mode, [x.e], false);
    return { ok: true };
}

// ---------- 試合の作成 ----------
const BOT_NAMES = ["ミカゲ", "ハヤテ", "シオン", "レン", "ツバキ", "アキラ", "ナギ", "ソラ"];
function mkPlayer(e, team, bot) {
    const R = S.ROLES[e.role];
    return { id: e.pid, bot: !!bot, sid: e.sid || null, name: e.name, avatar: e.avatar || null, team: team, role: e.role, gadgets: e.gadgets.slice(), pts: e.pts || START_PTS,
        x: 0, y: 0, aim: 0, hp: R.hp, maxHp: R.hp, energy: S.ENERGY_MAX, alive: true, left: false,
        in: { mx: 0, my: 0, f: false }, cdAtk: 0, g: {}, stealth: false, stealthLock: 0, shieldUntil: 0, sensorUntil: 0, revealUntil: 0,
        kills: 0, deaths: 0, dmg: 0, ai: bot ? { path: null, pathAt: 0, goal: null, seen: {}, wander: null } : null };
}
function startMatch(mode, humans, ranked) {
    const M = MODES[mode], need = M.size * 2, id = "rm" + (nextMatchNo++), seed = (Math.random() * 1e9) | 0;
    const map = S.genMap(seed, M.n), players = [];
    const sorted = humans.slice().sort((a, b) => b.pts - a.pts), teams = [[], []];
    // 強い順に A,B,B,A,A,B…と振り分けて、チームの強さをそろえる
    sorted.forEach((h, i) => teams[[0, 1, 1, 0, 0, 1][i % 6]].push(h));
    if (!ranked && humans.length) { // 練習戦：人間は全員同じチームへ、CPU は相手側
        teams[0] = humans.slice(); teams[1] = [];
    }
    for (let t = 0; t < 2; t++) {
        let bi = 0;
        while (teams[t].length < M.size) {
            const roles = Object.keys(S.ROLES), role = roles[(Math.random() * roles.length) | 0];
            const gl = [["bagworm", "dash"], ["sensor", "shield"], ["bagworm", "sensor"], ["dash", "shield"], ["sensor"], []];
            teams[t].push({ pid: "bot_" + id + "_" + t + "_" + bi, name: BOT_NAMES[(Math.random() * BOT_NAMES.length) | 0] + "(CPU)", role: role, gadgets: gl[(Math.random() * gl.length) | 0], pts: START_PTS, bot: true });
            bi++;
        }
    }
    for (let t = 0; t < 2; t++) {
        const sp = S.spawns(map, t, teams[t].length);
        teams[t].forEach((e, i) => { const p = mkPlayer(e, t, e.bot); p.x = sp[i].x; p.y = sp[i].y; p.aim = t === 0 ? Math.PI / 4 : -3 * Math.PI / 4; players.push(p); });
    }
    const m = { id: id, mode: mode, ranked: ranked, map: map, seed: seed, players: players, projs: [], t: 0, k: 0, over: false, ev: [], time: M.time, scores: [0, 0], nav: null, endAt: 0 };
    matches.set(id, m);
    players.forEach(p => { if (!p.bot) inMatch.set(p.id, m); });
    players.forEach(p => {
        if (p.bot) return;
        emitTo(p.sid, "rank:start", {
            id: id, mode: mode, ranked: ranked, time: m.time, seed: seed, n: M.n, you: p.id, team: p.team,
            players: players.map(q => ({ id: q.id, name: q.name, team: q.team, role: q.role, avatar: q.avatar, bot: q.bot, pts: q.bot ? null : q.pts })), gadgets: p.gadgets
        });
    });
    if (!tickTimer) tickTimer = setInterval(tick, TICK_MS);
    return m;
}

// ---------- 入力 ----------
function onInput(pid, d) {
    const m = inMatch.get(pid); if (!m || m.over) return;
    const p = m.players.find(x => x.id === pid); if (!p || !p.alive) return;
    let mx = +d.mx || 0, my = +d.my || 0; const l = Math.hypot(mx, my);
    if (l > 1) { mx /= l; my /= l; }
    p.in.mx = mx; p.in.my = my; p.in.f = !!d.f;
    if (isFinite(+d.a)) p.aim = +d.a;
}
function onAct(pid, d) {
    const m = inMatch.get(pid); if (!m || m.over) return;
    const p = m.players.find(x => x.id === pid); if (!p || !p.alive) return;
    useGadget(m, p, d && d.g);
}
function useGadget(m, p, g) {
    if (p.gadgets.indexOf(g) < 0) return;
    if ((p.g[g] || 0) > m.t) return;           // クールタイム中
    if (g === "bagworm") {
        if (p.stealth) { p.stealth = false; p.g[g] = m.t + 1; return; }
        if (p.stealthLock > m.t || p.energy < 12) return;
        p.stealth = true; p.g[g] = m.t + 1;
    } else if (g === "sensor") {
        if (p.energy < 15) return;
        p.energy -= 15; p.sensorUntil = m.t + 3; p.g[g] = m.t + 12;
    } else if (g === "dash") {
        if (p.energy < 10) return;
        p.energy -= 10; p.g[g] = m.t + 4.5;
        let dx = Math.cos(p.aim), dy = Math.sin(p.aim);
        if (p.in.mx || p.in.my) { const l = Math.hypot(p.in.mx, p.in.my); dx = p.in.mx / l; dy = p.in.my / l; }
        for (let i = 0; i < 10; i++) { const r = S.resolve(m.map, p.x + dx * 24, p.y + dy * 24, S.PR); p.x = r.x; p.y = r.y; }
    } else if (g === "shield") {
        if (p.energy < 12) return;
        p.energy -= 12; p.shieldUntil = m.t + 1.4; p.g[g] = m.t + 6;
    }
}
function leave(pid, why) {
    cancel(pid);
    const m = inMatch.get(pid); if (!m) return;
    const p = m.players.find(x => x.id === pid);
    inMatch.delete(pid);
    if (!p || m.over) return;
    p.left = true;
    if (p.alive) { p.alive = false; p.deaths++; m.ev.push({ k: "left", n: p.name }); }
    settle(m, p, "lose");      // 抜けた人は、その時点で負けが確定する（残った人の試合は続く）
    p.sid = null;
}

// ---------- 戦闘 ----------
function enemiesOf(m, p) { return m.players.filter(q => q.alive && q.team !== p.team); }
function hurt(m, tgt, dmg, src) {
    if (!tgt.alive) return;
    if (m.t < tgt.shieldUntil) dmg *= 0.3;
    dmg = Math.round(dmg * 10) / 10;
    tgt.hp -= dmg; if (src) src.dmg += dmg;
    if (tgt.hp <= 0) {
        tgt.hp = 0; tgt.alive = false; tgt.deaths++; tgt.stealth = false;
        if (src) { src.kills++; m.scores[src.team]++; }
        m.ev.push({ k: "kill", a: src ? src.name : "安全地帯", b: tgt.name, at: src ? src.team : -1, bt: tgt.team });
    }
}
function attack(m, p) {
    const R = S.ROLES[p.role];
    if (p.cdAtk > 0 || p.energy < R.cost) return;
    p.cdAtk = R.cd; p.energy -= R.cost;
    if (p.stealth) { p.stealth = false; p.stealthLock = m.t + 2; }
    p.revealUntil = m.t + (p.role === "sniper" ? 2.6 : 1.1);      // 攻撃すると、しばらく位置がばれる
    if (R.kind === "melee") {
        enemiesOf(m, p).forEach(e => {
            const dx = e.x - p.x, dy = e.y - p.y, d = Math.hypot(dx, dy);
            if (d > R.range + S.PR) return;
            let da = Math.atan2(dy, dx) - p.aim; while (da > Math.PI) da -= 2 * Math.PI; while (da < -Math.PI) da += 2 * Math.PI;
            if (d > S.PR + 6 && Math.abs(da) > R.arc / 2) return;
            if (S.blocked(m.map, p.x, p.y, e.x, e.y)) return;
            hurt(m, e, R.dmg, p);
        });
        m.ev.push({ k: "slash", x: Math.round(p.x), y: Math.round(p.y), a: +p.aim.toFixed(2), t: p.team });
    } else {
        m.projs.push({ x: p.x + Math.cos(p.aim) * 20, y: p.y + Math.sin(p.aim) * 20, vx: Math.cos(p.aim) * R.spd, vy: Math.sin(p.aim) * R.spd, left: R.range, dmg: R.dmg, owner: p, team: p.team, big: p.role === "sniper" });
    }
}
function stepProjs(m) {
    const keep = [];
    for (const pr of m.projs) {
        const sp = Math.hypot(pr.vx, pr.vy), dist = Math.min(pr.left, sp * DT), ux = pr.vx / sp, uy = pr.vy / sp;
        const x2 = pr.x + ux * dist, y2 = pr.y + uy * dist;
        const wallT = S.firstHit(m.map, pr.x, pr.y, x2, y2);
        // 線分と敵の円の最初の交点
        let hitE = null, hitT = wallT;
        for (const e of m.players) {
            if (!e.alive || e.team === pr.team) continue;
            const fx = pr.x - e.x, fy = pr.y - e.y, b = fx * ux + fy * uy, c = fx * fx + fy * fy - (S.PR + 4) * (S.PR + 4);
            const disc = b * b - c; if (disc < 0) continue;
            const t = c < 0 ? 0 : (-b - Math.sqrt(disc)) / (dist || 1);      // もう中にいるなら 0
            if (t >= 0 && t <= 1 && t < hitT) { hitT = t; hitE = e; }
        }
        if (hitE) { hurt(m, hitE, pr.dmg, pr.owner); continue; }
        if (wallT < 1) continue;
        pr.x = x2; pr.y = y2; pr.left -= dist;
        if (pr.left > 1) keep.push(pr);
    }
    m.projs = keep;
}

// ---------- 視界 ----------
// そのチームが、各敵について「はっきり見える／レーダー反応だけ／分からない」のどれか
function teamView(m, team) {
    const mates = m.players.filter(p => p.team === team && p.alive), seen = [], blips = [];
    for (const e of m.players) {
        if (e.team === team || !e.alive) continue;
        let vis = e.revealUntil > m.t;
        if (!vis) for (const a of mates) {
            const d = Math.hypot(e.x - a.x, e.y - a.y), R = S.ROLES[a.role];
            if (e.stealth) { if (d <= S.STEALTH_SIGHT && !S.blocked(m.map, a.x, a.y, e.x, e.y)) { vis = true; break; } continue; }
            if (d <= R.sight && !S.blocked(m.map, a.x, a.y, e.x, e.y)) { vis = true; break; }
            if (a.sensorUntil > m.t && d <= 950) { vis = true; break; }
        }
        if (vis) seen.push(e);
        else if (!e.stealth && mates.some(a => Math.hypot(e.x - a.x, e.y - a.y) <= S.RADAR_R)) blips.push([Math.round(e.x / 70) * 70, Math.round(e.y / 70) * 70]);
    }
    return { seen: seen, blips: blips, mates: mates };
}

// ---------- CPU ----------
function buildNav(m) {
    const g = 40, N = Math.floor(m.map.w / g), free = new Uint8Array(N * N);
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
        const x = i * g + g / 2, y = j * g + g / 2, r = S.resolve(m.map, x, y, S.PR + 2);
        free[j * N + i] = (Math.abs(r.x - x) + Math.abs(r.y - y) < 0.01) ? 1 : 0;
    }
    m.nav = { g: g, N: N, free: free };
}
function bfs(m, x1, y1, x2, y2) {
    const nv = m.nav, g = nv.g, N = nv.N;
    const cl = v => Math.max(0, Math.min(N - 1, Math.floor(v / g)));
    const nearest = (c) => {      // 壁の中のマスなら、いちばん近い空きマスへ
        if (nv.free[c]) return c;
        let best = -1, bd = 1e9; for (let k = 0; k < N * N; k++) if (nv.free[k]) { const d = Math.hypot((k % N) - (c % N), Math.floor(k / N) - Math.floor(c / N)); if (d < bd) { bd = d; best = k; } }
        return best;
    };
    const s = nearest(cl(y1) * N + cl(x1)), goal = nearest(cl(y2) * N + cl(x2));
    if (s < 0 || goal < 0) return null;
    const prev = new Int32Array(N * N).fill(-1); prev[s] = s; const q = [s]; let h = 0;
    while (h < q.length) {
        const c = q[h++]; if (c === goal) break;
        const cx = c % N, cy = (c / N) | 0;
        for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
            const nx = cx + dx, ny = cy + dy; if (nx < 0 || ny < 0 || nx >= N || ny >= N) continue;
            const k = ny * N + nx; if (prev[k] >= 0 || !nv.free[k]) continue; prev[k] = c; q.push(k);
        }
    }
    if (prev[goal] < 0) return null;
    const path = []; for (let c = goal; c !== s; c = prev[c]) path.push({ x: (c % N) * g + g / 2, y: ((c / N) | 0) * g + g / 2 });
    return path.reverse();
}
function botThink(m, p) {
    const ai = p.ai, R = S.ROLES[p.role], view = teamView(m, p.team);
    if (!m.nav) buildNav(m);
    p.in.f = false; p.in.mx = 0; p.in.my = 0;
    // いちばん近い「見えている敵」
    let tgt = null, td = 1e9;
    view.seen.forEach(e => { const d = Math.hypot(e.x - p.x, e.y - p.y); if (d < td) { td = d; tgt = e; } });
    if (tgt) { ai.seenAt = ai.seenAt || m.t; ai.last = { x: tgt.x, y: tgt.y, t: m.t }; } else ai.seenAt = 0;
    const react = tgt && m.t - ai.seenAt > 0.45;       // 見つけてから少し遅れて反応する
    let goal = null;
    if (tgt) goal = { x: tgt.x, y: tgt.y };
    else if (ai.last && m.t - ai.last.t < 8) goal = ai.last;
    else if (view.blips.length) { const b = view.blips[0]; goal = { x: b[0], y: b[1] }; }
    if (!goal) { // 見回りの目的地
        if (!ai.wander || Math.hypot(ai.wander.x - p.x, ai.wander.y - p.y) < 60 || m.t > ai.wander.until) {
            const z = S.zoneRect(m.map, m.t + 10);
            ai.wander = { x: z.x + Math.random() * z.w, y: z.y + Math.random() * z.h, until: m.t + 14 };
        }
        goal = ai.wander;
    }
    // 目的地までの道筋（0.6秒ごとに引き直す）
    const direct = tgt && td < 700 && !S.blocked(m.map, p.x, p.y, tgt.x, tgt.y);
    const keep = R.kind === "melee" ? 30 : R.range * 0.55;
    let mx = 0, my = 0;
    if (direct) {
        const d = td; const a = Math.atan2(tgt.y - p.y, tgt.x - p.x);
        if (d > keep) { mx = Math.cos(a); my = Math.sin(a); } else if (R.kind !== "melee" && d < keep * 0.6) { mx = -Math.cos(a); my = -Math.sin(a); }
        // 横に動いて的を絞らせない
        const side = Math.sin(m.t * 1.7 + p.x) * 0.6; mx += -Math.sin(a) * side; my += Math.cos(a) * side;
    } else {
        if (!ai.path || m.t - ai.pathAt > 0.6) { ai.path = bfs(m, p.x, p.y, goal.x, goal.y); ai.pathAt = m.t; }
        while (ai.path && ai.path.length && Math.hypot(ai.path[0].x - p.x, ai.path[0].y - p.y) < 26) ai.path.shift();
        if (ai.path && ai.path.length) { const n = ai.path[0], a = Math.atan2(n.y - p.y, n.x - p.x); mx = Math.cos(a); my = Math.sin(a); p.aim = a; }
    }
    p.in.mx = mx; p.in.my = my;
    if (tgt) {
        const err = (Math.random() - 0.5) * (p.role === "sniper" ? 0.05 : 0.16);
        p.aim = Math.atan2(tgt.y - p.y, tgt.x - p.x) + err;
        const inRange = td <= (R.kind === "melee" ? R.range : R.range * 0.95);
        if (react && inRange && direct) p.in.f = true;
        // ガジェット：被弾しそうなら盾、離れたいときはダッシュ、見失ったらセンサー
        if (react && p.gadgets.indexOf("shield") >= 0 && td < 260 && Math.random() < 0.02) useGadget(m, p, "shield");
        if (p.gadgets.indexOf("dash") >= 0 && R.kind === "melee" && td > 150 && td < 360 && Math.random() < 0.03) useGadget(m, p, "dash");
    } else {
        if (p.gadgets.indexOf("sensor") >= 0 && Math.random() < 0.004) useGadget(m, p, "sensor");
        if (p.gadgets.indexOf("bagworm") >= 0 && !p.stealth && Math.random() < 0.01) useGadget(m, p, "bagworm");
    }
}

// ---------- 毎フレーム ----------
function tick() {
    if (!matches.size) { clearInterval(tickTimer); tickTimer = null; return; }
    matches.forEach(m => { try { stepMatch(m); } catch (e) { console.error("[rank] tick error", e); finish(m, -2); } });
}
function stepMatch(m) {
    if (m.over) { if (Date.now() >= m.endAt) { matches.delete(m.id); } return; }
    m.t += DT; m.k++;
    const zone = S.zoneRect(m.map, m.t);
    for (const p of m.players) {
        if (!p.alive) continue;
        if (p.bot && m.k % 2 === 0) botThink(m, p);
        const R = S.ROLES[p.role];
        let sp = R.speed * (p.stealth ? 0.88 : 1) * (m.t < p.shieldUntil ? 0.6 : 1);
        const r = S.resolve(m.map, p.x + p.in.mx * sp * DT, p.y + p.in.my * sp * DT, S.PR); p.x = r.x; p.y = r.y;
        if (p.cdAtk > 0) p.cdAtk -= DT;
        p.energy = Math.min(S.ENERGY_MAX, p.energy + (p.stealth ? -4 : 8) * DT);
        if (p.stealth && p.energy <= 0) { p.energy = 0; p.stealth = false; p.stealthLock = m.t + 2; }
        if (p.in.f) attack(m, p);
        if (p.x < zone.x || p.y < zone.y || p.x > zone.x + zone.w || p.y > zone.y + zone.h) hurt(m, p, 10 * DT, null);
    }
    stepProjs(m);
    // 勝敗
    const alive = [0, 0]; m.players.forEach(p => { if (p.alive) alive[p.team]++; });
    if (!alive[0] || !alive[1]) return finish(m, alive[0] ? 0 : alive[1] ? 1 : -1);
    if (m.t >= m.time) {
        const sc = [0, 1].map(t => m.scores[t] + alive[t]);
        if (sc[0] !== sc[1]) return finish(m, sc[0] > sc[1] ? 0 : 1);
        const hp = [0, 1].map(t => m.players.filter(p => p.team === t).reduce((a, p) => a + (p.alive ? p.hp : 0), 0));
        return finish(m, Math.abs(hp[0] - hp[1]) < 1 ? -1 : hp[0] > hp[1] ? 0 : 1);
    }
    broadcast(m, alive);
}
function broadcast(m, alive) {
    const views = [teamView(m, 0), teamView(m, 1)];
    const evs = m.ev; m.ev = [];
    const zone = S.zoneRect(m.map, m.t), r1 = v => Math.round(v), r2 = v => Math.round(v * 100) / 100;
    for (const p of m.players) {
        if (p.bot || !p.sid) continue;
        const v = views[p.team], R = S.ROLES[p.role];
        const mates = m.players.filter(q => q.team === p.team && q.id !== p.id);
        // 観戦（倒されたあと）は、味方チームの視界をそのまま見る
        emitTo(p.sid, "rank:state", {
            t: r2(m.t), k: m.k,
            me: { x: r1(p.x), y: r1(p.y), hp: Math.ceil(p.hp), en: Math.round(p.energy), al: p.alive ? 1 : 0, st: p.stealth ? 1 : 0, sh: m.t < p.shieldUntil ? 1 : 0, rv: p.revealUntil > m.t ? 1 : 0,
                cd: [Math.max(0, r2(p.cdAtk)), p.gadgets.map(g => Math.max(0, r2((p.g[g] || 0) - m.t)))] , sn: p.sensorUntil > m.t ? 1 : 0 },
            al: mates.map(q => ({ i: q.id, x: r1(q.x), y: r1(q.y), a: r2(q.aim), h: Math.ceil(q.hp), m: q.maxHp, s: q.stealth ? 1 : 0, d: q.alive ? 0 : 1 })),
            en: v.seen.map(e => ({ i: e.id, x: r1(e.x), y: r1(e.y), a: r2(e.aim), h: Math.ceil(e.hp), m: e.maxHp })),
            bl: v.blips,
            pr: m.projs.filter(q => v.mates.some(a => Math.hypot(q.x - a.x, q.y - a.y) < 760)).map(q => [r1(q.x), r1(q.y), r1(q.vx), r1(q.vy), q.team, q.big ? 1 : 0]),
            sc: m.scores, av: alive, z: [r1(zone.x), r1(zone.y), r1(zone.w), r1(zone.h)],
            ev: evs.filter(e => e.k !== "slash" || v.mates.some(a => Math.hypot(e.x - a.x, e.y - a.y) < 700))
        });
    }
}

// ---------- 決着 ----------
function expected(a, b) { return 1 / (1 + Math.pow(10, (b - a) / 400)); }
// 1人ぶんの結果を確定する（ポイントを動かして、本人に知らせる）
function settle(m, p, res) {
    if (p.settled || p.bot) return; p.settled = true;
    const avg = t => { const l = m.players.filter(q => q.team === t && !q.bot); return l.length ? l.reduce((a, q) => a + q.pts, 0) / l.length : START_PTS; };
    let delta = 0;
    if (m.ranked) {
        const r = rec(p.id, p.name), S_ = res === "win" ? 1 : res === "draw" ? 0.5 : 0, E = expected(avg(p.team), avg(1 - p.team));
        delta = Math.round(K * (S_ - E));
        if (res === "win" && delta < 5) delta = 5;           // 勝ったのに増えない、を防ぐ
        if (res === "lose" && delta > -5) delta = -5;
        r.pts = Math.max(0, r.pts + delta);
        if (res === "win") r.wins++; else if (res === "draw") r.draws++; else r.losses++;
        save();
    }
    if (p.sid) emitTo(p.sid, "rank:end", { res: res, ranked: m.ranked, delta: delta, rank: myRank(p.id), sc: m.scores, stats: { kills: p.kills, dmg: Math.round(p.dmg), deaths: p.deaths }, forfeit: !!p.left });
}
function finish(m, winner) {
    if (m.over) return; m.over = true; m.endAt = Date.now() + 2000;
    m.players.forEach(p => {
        if (p.bot || p.settled) return;
        settle(m, p, winner === -1 ? "draw" : (winner === p.team ? "win" : "lose"));
        inMatch.delete(p.id);
    });
    // 最後の1フレームを送って、画面を確定させる
    broadcast(m, [0, 1].map(t => m.players.filter(p => p.team === t && p.alive).length));
}

module.exports = { init, enqueue, cancel, practice, onInput, onAct, leave, board, myRank, rec, MODES, _internals: { matches, startMatch, queues } };
