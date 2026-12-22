const PlayerDataManager = require('../managers/PlayerDataManager');
const Ban = require('../managers/BanManager');
const Extra = require('../managers/ExtraDataManager');

// 戦力スコアの重み付け
// ・勉強時間: 1分あたり 1pt
// ・対人戦勝利: 1勝あたり 30pt
// ・ボス戦周回: 1周あたり 15pt
const STUDY_MINUTE_WEIGHT = 1;
const PVP_WIN_WEIGHT = 30;
const BOSS_RUN_WEIGHT = 15;

/**
 * プレイヤー1人分の戦力スコアと内訳を計算する。
 * @param {object} player
 * @returns {{studyMinutes:number, pvpWins:number, bossRunCount:number, powerScore:number}}
 */
function calculatePowerScore(player) {
    const studyMinutes = Math.floor((player.totalStudySeconds || 0) / 60);
    const pvpWins = player.pvpWins || 0;
    const bossRunCount = player.bossRunCount || 0;

    const powerScore =
        studyMinutes * STUDY_MINUTE_WEIGHT +
        pvpWins * PVP_WIN_WEIGHT +
        bossRunCount * BOSS_RUN_WEIGHT;

    return { studyMinutes, pvpWins, bossRunCount, powerScore };
}

/**
 * 全プレイヤーの戦力ランキングを、戦力スコアの高い順に並べて返す。
 * @returns {Array<object>}
 */
// 全員分の集計＋並べ替えは重いので、15秒以内の要求には同じ結果を使い回す（ランキングは多少遅れても支障がない）
const RANKING_TTL_MS = 15000;
let rankingCache = null, rankingCacheAt = 0, rankingBanVer = -1;

function getPowerRanking() {
    // BANが増減したときは、キャッシュを待たずにすぐ作り直す
    if (rankingCache && rankingBanVer === Ban.version() && Date.now() - rankingCacheAt < RANKING_TTL_MS) return rankingCache;
    rankingBanVer = Ban.version();
    rankingCache = computePowerRanking();
    rankingCacheAt = Date.now();
    return rankingCache;
}

const parse = (t) => { try { return JSON.parse(t) || null; } catch (e) { return null; } };

// 1つのIDにつき、スタンダードキャラとシーズンキャラを集める。
// 引継ぎデータ(sbSeason)には預けている方のキャラも入っているので、本体の保存が無いときはそれを使う
function charactersOf(id) {
    const bundle = Extra.getBundle(id);
    const s = parse(bundle && bundle.items && bundle.items.sbSeason) || {};
    const slot = (mode) => parse(s.slots && s.slots[mode] && s.slots[mode].player);
    const std = PlayerDataManager.getPlayer(id) || slot('standard');
    // シーズンキャラは、今も存在するときだけ載せる（統合後に残った古い保存は出さない）
    const hasSeason = s.active === 'season' || !!slot('season');
    const sea = hasSeason ? (PlayerDataManager.getPlayer(id, 'season') || slot('season')) : null;
    return [{ p: std, season: false }, { p: sea, season: true }];
}

function computePowerRanking() {
    const list = [];
    PlayerDataManager.getAllIds().forEach(id => {
        if (Ban.isBanned(id)) return;      // BANされたプレイヤーはランキングに出さない
        charactersOf(id).forEach(({ p, season }) => {
            if (!p || !p.name) return;
            list.push({ id: id, name: p.name, level: p.level || 1, season: season, ...calculatePowerScore(p) });
        });
    });
    return list.sort((a, b) => b.powerScore - a.powerScore);
}

module.exports = function (io) {
    io.on('connection', (socket) => {
        // クライアントからのランキング取得要求に応える
        socket.on('ranking:get', () => {
            try {
                const ranking = getPowerRanking();
                socket.emit('ranking:list', ranking);
            } catch (e) {
                console.error('Error getting power ranking:', e);
                socket.emit('dataError', 'ランキングの取得に失敗しました。');
            }
        });
    });
};

module.exports.calculatePowerScore = calculatePowerScore;
module.exports.getPowerRanking = getPowerRanking;
