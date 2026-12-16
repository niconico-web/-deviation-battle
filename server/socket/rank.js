// server/socket/rank.js ― ランク戦の「ポイントと順位表」の窓口。
//   試合は、これまでの対人戦（socket/stage.js の部屋・client/js/practice.js の戦闘）で行う。
//   rank:info { playerId } -> ack { rank, board }
const Rank = require("../managers/RankManager");

module.exports = function (io) {
    io.on("connection", (socket) => {
        socket.on("rank:info", (d, cb) => {
            if (typeof cb !== "function") return;
            const pid = d && typeof d.playerId === "string" ? d.playerId : null;
            cb({ rank: pid ? Rank.myRank(pid) : null, board: Rank.board(pid) });
        });
    });
};
