// server/socket/rank.js ― ランク戦（索敵戦）の通信窓口。中身は managers/RankManager.js
//   rank:queue    { playerId, name, mode, role, gadgets }   -> ack {ok|err}   ／ rank:matchFound は rank:start で代用
//   rank:practice { ... 同上 }                               -> CPU戦（ポイントなし）
//   rank:cancel   {}                                         -> 待機をやめる
//   rank:in       { mx, my, a, f }                           -> 移動・向き・攻撃（毎フレームではなく変化したとき＋一定間隔）
//   rank:act      { g }                                      -> ガジェットを使う
//   rank:leave    {}                                         -> 試合から抜ける（試合中なら負け扱い）
//   rank:info     { playerId } -> ack { rank, board }
const Rank = require("../managers/RankManager");

module.exports = function (io) {
    Rank.init(io);
    io.on("connection", (socket) => {
        const ack = (cb, v) => { if (typeof cb === "function") cb(v); };
        socket.on("rank:queue", (d, cb) => ack(cb, Rank.enqueue(socket, d)));
        socket.on("rank:practice", (d, cb) => ack(cb, Rank.practice(socket, d)));
        socket.on("rank:cancel", () => { if (socket.data.rankPid) Rank.cancel(socket.data.rankPid); });
        socket.on("rank:in", (d) => { if (socket.data.rankPid && d) Rank.onInput(socket.data.rankPid, d); });
        socket.on("rank:act", (d) => { if (socket.data.rankPid && d) Rank.onAct(socket.data.rankPid, d); });
        socket.on("rank:leave", () => { if (socket.data.rankPid) Rank.leave(socket.data.rankPid); });
        socket.on("rank:info", (d, cb) => {
            const pid = d && d.playerId;
            ack(cb, { rank: pid ? Rank.myRank(pid) : null, board: Rank.board(pid) });
        });
        socket.on("disconnect", () => { if (socket.data && socket.data.rankPid) Rank.leave(socket.data.rankPid); });
    });
};
