// server/socket/world.js
// ============================================
// 町フィールド（自由移動MMOフィールド）の
// リアルタイム位置同期を扱うソケットハンドラ。
//
// イベント：
//   world:join   { worldId, player }         -> world:state, (他者へ) world:playerJoined
//   world:move   { worldId, x, y, dir }      -> (同じ部屋へ・100msごとにまとめて) world:playersMoved [{id,x,y,dir}...]
//   world:leave  { worldId }                 -> (他者へ) world:playerLeft
//   disconnect                               -> 入っていた全ワールドから退出扱いにする
// ============================================

const WorldManager = require("../managers/WorldManager");
const FieldManager = require("../managers/FieldManager");      // 全部つながった1つの世界（オーバーワールド）。worldId が "overworld" のときだけ使う

function roomName(worldId) {
    return `world:${worldId}`;
}

// 位置の配信：以前は誰かが動くたびに「部屋の全員へ1通ずつ」送っていたため、N人いると送信数がN²に比例して増え、
// 人が増えるほどサーバーが重くなっていた。今は 100ms ごとに「その間に動いた全員ぶん」を1通にまとめて送る。
// volatile＝詰まっている相手には送らず捨てる（位置は次の更新で上書きされるので問題ない）。
// 再接続復元用のパケット保存（connectionStateRecovery）にも載らないので、メモリも増えない。
const MOVE_BATCH_MS = 100;
const MIN_MOVE_GAP_MS = 40;          // 1人が極端な頻度で送ってきても無視する
const pendingMoves = {};             // worldId -> { playerId: {id,x,y,dir} }
let flushTimer = null;

module.exports = function (io) {
    FieldManager.init(io);
    function flushMoves() {
        flushTimer = null;
        for (const worldId of Object.keys(pendingMoves)) {
            const list = Object.values(pendingMoves[worldId]);
            delete pendingMoves[worldId];
            if (list.length) io.to(roomName(worldId)).volatile.emit("world:playersMoved", list);
        }
    }
    function queueMove(worldId, entry) {
        (pendingMoves[worldId] || (pendingMoves[worldId] = {}))[entry.id] = entry;
        if (!flushTimer) flushTimer = setTimeout(flushMoves, MOVE_BATCH_MS);
    }

    // オーバーワールドの部屋から抜ける
    function leaveField(socket, playerId) {
        const key = socket.data.worldKey; if (!key) return;
        WorldManager.leaveWorld(key, playerId);
        FieldManager.removePlayer(key, playerId);
        if (pendingMoves[key]) delete pendingMoves[key][playerId];
        socket.leave(roomName(key));
        socket.to(roomName(key)).emit("world:playerLeft", { id: playerId });
        socket.data.worldKey = null;
    }

    io.on("connection", (socket) => {
        let lastMoveAt = 0;
        socket.data = socket.data || {};

        socket.on("world:join", (data) => {
            const worldId = data && data.worldId;
            const player = data && data.player;
            const spawn = data && data.spawn;

            if (!worldId || !player || !player.id) {
                socket.emit("world:error", { message: "invalid_join" });
                return;
            }

            // オーバーワールドは「部屋（チャンネル）」に振り分ける（満員なら次の部屋）。中身の管理は FieldManager
            let key = worldId;
            if (worldId === "overworld") {
                if (socket.data.worldKey) leaveField(socket, player.id);      // 入り直し：前の部屋から抜ける
                key = FieldManager.assign(data && data.layer);      // 入る層（世界）。層ごとに別の部屋
                socket.data.worldKey = key;
            }
            const room = roomName(key);
            socket.join(room);

            const entry = WorldManager.joinWorld(key, socket.id, player, spawn);
            if (!entry) {
                socket.emit("world:error", { message: "join_failed" });
                return;
            }
            if (worldId === "overworld") {
                const fp = FieldManager.addPlayer(key, entry, socket.id);
                if (fp) { entry.x = fp.x; entry.y = fp.y; }
                socket.emit("field:init", FieldManager.initInfo(key));
            }

            // 参加者本人へ：今そのフィールドにいる全員の状態を送る
            const others = WorldManager.getPlayers(key).filter(p => p.id !== player.id);
            socket.emit("world:state", { worldId, players: others, me: entry });

            // 他の参加者へ：新しいプレイヤーが入ってきたことを通知
            socket.to(room).emit("world:playerJoined", entry);
        });

        socket.on("world:move", (data) => {
            const worldId = data && data.worldId;
            const playerId = data && data.playerId;
            if (!worldId || !playerId) return;

            const now = Date.now();
            if (now - lastMoveAt < MIN_MOVE_GAP_MS) return;
            lastMoveAt = now;

            const key = worldId === "overworld" ? socket.data.worldKey : worldId;
            if (!key) return;
            let x = data.x, y = data.y;
            if (worldId === "overworld") {
                // ワープ（速度を超えた移動）はサーバーが補正して、本人へ正しい位置を知らせる
                const r = FieldManager.onMove(key, playerId, x, y);
                if (!r) return;
                x = r.x; y = r.y;
                if (r.corrected) socket.emit("field:pos", { x: Math.round(x), y: Math.round(y) });
            }
            const updated = WorldManager.updatePosition(key, playerId, x, y, data.dir);
            if (!updated) return;

            queueMove(key, { id: playerId, x: updated.x, y: updated.y, dir: updated.dir });
        });

        // ---- オーバーワールドの戦闘 ----
        socket.on("field:atk", (data) => {
            const key = socket.data.worldKey, pid = data && data.pid;
            if (!key || !pid) return;
            FieldManager.attackAim(key, pid, Number(data.a), !!data.q);      // 向き(ラジアン)だけを受け取る。当たり判定はサーバー
        });
        socket.on("field:skill", (data) => {
            const key = socket.data.worldKey, pid = data && data.pid;
            if (!key || !pid) return;
            FieldManager.castSkillAt(key, pid, Number(data.slot), Number(data.a), Number(data.tx), Number(data.ty), !!data.q);
        });
        socket.on("field:dash", (data) => { const key = socket.data.worldKey, pid = data && data.pid; if (key && pid) FieldManager.onDash(key, pid); });
        socket.on("field:guard", (data) => { const key = socket.data.worldKey, pid = data && data.pid; if (key && pid) FieldManager.onGuard(key, pid, !!data.on); });
        socket.on("field:ult", (data) => { const key = socket.data.worldKey, pid = data && data.pid; if (key && pid) FieldManager.onUlt(key, pid, !!data.q); });
        socket.on("field:home", (data) => { const key = socket.data.worldKey, pid = data && data.pid; if (key && pid) FieldManager.onHome(key, pid, Number(data.x), Number(data.y)); });
        socket.on("field:stall", (data) => { const key = socket.data.worldKey, pid = data && data.pid; if (key && pid) FieldManager.onStall(key, pid, !!data.open, data.title); });
        socket.on("field:quiz", (data) => {      // 問題に答えた（正解でエネルギー）
            const key = socket.data.worldKey, pid = data && data.pid;
            if (!key || !pid) return;
            FieldManager.quizAnswer(key, pid, !!(data && data.ok));
        });
        socket.on("field:build", (data) => {
            const key = socket.data.worldKey, pid = data && data.pid;
            if (!key || !pid) return;
            FieldManager.setBuild(key, pid, data);
        });
        socket.on("field:respawn", (data) => {
            const key = socket.data.worldKey, pid = data && data.pid;
            if (!key || !pid) return;
            const r = FieldManager.respawn(key, pid);
            if (r) { WorldManager.updatePosition(key, pid, r.x, r.y, "down"); socket.emit("field:pos", { x: r.x, y: r.y }); }
        });

        socket.on("world:leave", (data) => {
            const worldId = data && data.worldId;
            const playerId = data && data.playerId;
            if (!worldId || !playerId) return;

            if (worldId === "overworld") { leaveField(socket, playerId); return; }
            WorldManager.leaveWorld(worldId, playerId);
            if (pendingMoves[worldId]) delete pendingMoves[worldId][playerId];
            socket.leave(roomName(worldId));
            socket.to(roomName(worldId)).emit("world:playerLeft", { id: playerId });
        });

        socket.on("disconnect", () => {
            const left = WorldManager.leaveBySocket(socket.id);
            if (left) {
                if (FieldManager.isField(left.worldId)) FieldManager.removePlayer(left.worldId, left.playerId);
                if (pendingMoves[left.worldId]) delete pendingMoves[left.worldId][left.playerId];
                io.to(roomName(left.worldId)).emit("world:playerLeft", { id: left.playerId });
            }
        });
    });
};
