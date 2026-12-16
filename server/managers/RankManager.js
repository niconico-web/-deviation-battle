// server/managers/RankManager.js
// ============================================
// ランク戦のポイント（レーティング）の保存と計算。
//   試合そのものは、これまでの対人戦（ステージの部屋 stage:*、戦闘は client/js/practice.js）がそのまま行う。
//   ここは「ポイントの保存」「勝敗でのポイント増減」「順位表」だけを担当する（部屋の管理は socket/stage.js）。
//   ・勝つと増え、負けると減る。相手とのポイント差が大きいほど、番狂わせの増減が大きい（Elo方式）
//   ・ポイントの近い人と当たるようにするのは stage.js の「rank クイックマッチ」
// ============================================
"use strict";
const fs = require("fs");
const path = require("path");
const S = require("../../client/js/rank-shared.js");

const FILE = path.join(__dirname, "..", "data", "rank.json");
const START_PTS = 1000, K = 28;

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
const pts = pid => (db.players[pid] ? db.players[pid].pts : START_PTS);
function myRank(pid) {
    const r = db.players[pid] || { pts: START_PTS, wins: 0, losses: 0, draws: 0 }, t = S.tierOf(r.pts);
    return { pts: r.pts, wins: r.wins, losses: r.losses, draws: r.draws, tier: t.name, color: t.color };
}
function board(pid) {
    const list = Object.keys(db.players).map(id => ({ id: id, name: db.players[id].name || "名無し", pts: db.players[id].pts, g: db.players[id].wins + db.players[id].losses + db.players[id].draws }))
        .filter(x => x.g > 0).sort((a, b) => b.pts - a.pts);
    const idx = list.findIndex(x => x.id === pid);
    return { top: list.slice(0, 20).map((x, i) => ({ n: i + 1, name: x.name, pts: x.pts, tier: S.tierOf(x.pts).name, me: x.id === pid })), me: idx >= 0 ? idx + 1 : null, total: list.length };
}
const expected = (a, b) => 1 / (1 + Math.pow(10, (b - a) / 400));

// 1試合ぶんの結果を反映する。
//   players: [{ id, name, team(0/1), forfeit(bool) }]、winnerTeam: 0/1（引き分けは -1）
//   戻り値: { id: { res, delta, rank } }
function settle(players, winnerTeam) {
    const avg = t => { const l = players.filter(p => p.team === t); return l.length ? l.reduce((a, p) => a + pts(p.id), 0) / l.length : START_PTS; };
    const a0 = avg(0), a1 = avg(1), out = {};
    players.forEach(p => {
        const r = rec(p.id, p.name);
        let res = winnerTeam === -1 ? "draw" : (winnerTeam === p.team ? "win" : "lose");
        if (p.forfeit) res = "lose";                          // 試合の途中で抜けた人は負け
        const mine = p.team === 0 ? a0 : a1, foe = p.team === 0 ? a1 : a0;
        let delta = Math.round(K * ((res === "win" ? 1 : res === "draw" ? 0.5 : 0) - expected(mine, foe)));
        if (res === "win" && delta < 5) delta = 5;           // 勝ったのに増えない、を防ぐ
        if (res === "lose" && delta > -5) delta = -5;
        r.pts = Math.max(0, r.pts + delta);
        if (res === "win") r.wins++; else if (res === "draw") r.draws++; else r.losses++;
        out[p.id] = { res: res, delta: delta };
    });
    save();
    Object.keys(out).forEach(id => { out[id].rank = myRank(id); });
    return out;
}
module.exports = { rec, pts, myRank, board, settle, START_PTS };
