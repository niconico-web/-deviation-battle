'use strict';
// レベルデザイン調整（2026-12-30）のサーバー側：週替わり全体ボス／ワールド初クリア／隠し発見
// 保存先は server/data/level_design.json（Supabase 連携が有効なら再起動しても残る想定）
const fs = require('fs');
const path = require('path');

const FILE = path.join(__dirname, '../data/level_design.json');

// 週替わり全体ボスの定義（週番号で回る。数字を変えたいときはここだけ触ればよい）
const WEEKLY_BOSSES = [
    { id: 'weekly_golem', icon: '🗿', name: '週替わり全体ボス「大地の守護者ゴーレム」', desc: 'みんなの与ダメージで全体HPを削ろう。ソロの貢献も集計されます。', maxHp: 5000000 },
    { id: 'weekly_dragon', icon: '🐉', name: '週替わり全体ボス「星喰らいの竜」', desc: 'みんなの与ダメージで全体HPを削ろう。ソロの貢献も集計されます。', maxHp: 8000000 },
    { id: 'weekly_keeper', icon: '🌀', name: '週替わり全体ボス「次元の番人」', desc: 'みんなの与ダメージで全体HPを削ろう。ソロの貢献も集計されます。', maxHp: 12000000 },
    { id: 'weekly_whale', icon: '🐋', name: '週替わり全体ボス「虚空鯨ヴォイドリヴァイアサン」', desc: 'みんなの与ダメージで全体HPを削ろう。ソロの貢献も集計されます。', maxHp: 16000000 }
];
const WEEKLY_REWARD_COINS = 50000;      // 撃破時に貢献者全員へ
const WEEKLY_TITLE = '全体ボス討伐者';   // 限定称号

let data = null;
function load() {
    if (data) return data;
    try { data = JSON.parse(fs.readFileSync(FILE, 'utf8')); } catch (e) { data = null; }
    if (!data || typeof data !== 'object') data = {};
    if (!data.weekly || typeof data.weekly !== 'object') data.weekly = {};       // weekKey -> { hp, contributions:{id:{name,damage}}, defeated, claimed:{} }
    if (!data.firstClears || typeof data.firstClears !== 'object') data.firstClears = {};  // stageId -> {id,name,stageName,at,seasonId}
    if (!Array.isArray(data.race)) data.race = [];                               // 直近の初クリア記録
    if (!data.hidden || typeof data.hidden !== 'object') data.hidden = {};       // seasonId -> {id,name,at}
    return data;
}
function write() {
    try {
        fs.mkdirSync(path.dirname(FILE), { recursive: true });
        fs.writeFileSync(FILE + '.tmp', JSON.stringify(data), 'utf8');
        fs.renameSync(FILE + '.tmp', FILE);
    } catch (e) { console.error('[LevelDesign] save failed:', e.message); }
}

// ISO週キー（例: 2026-W53）。月曜始まり。
function weekKey(now) {
    const d = new Date(now || Date.now());
    const day = (d.getDay() + 6) % 7;
    d.setDate(d.getDate() - day + 3);   // 木曜に寄せる
    const firstThu = new Date(d.getFullYear(), 0, 4);
    const fday = (firstThu.getDay() + 6) % 7;
    firstThu.setDate(firstThu.getDate() - fday + 3);
    const week = 1 + Math.round((d - firstThu) / (7 * 24 * 3600 * 1000));
    return d.getFullYear() + '-W' + String(week).padStart(2, '0');
}
function bossForWeek(key) {
    let h = 0; for (let i = 0; i < key.length; i++) h = (h * 31 + key.charCodeAt(i)) >>> 0;
    return WEEKLY_BOSSES[h % WEEKLY_BOSSES.length];
}
function weeklyState(key) {
    const d = load();
    const boss = bossForWeek(key);
    if (!d.weekly[key]) d.weekly[key] = { bossId: boss.id, hp: boss.maxHp, contributions: {}, defeated: false, claimed: {} };
    return { boss, state: d.weekly[key] };
}
function cleanName(n) { return String(n || '無名').slice(0, 24); }
function cleanId(id) { return String(id || '').slice(0, 64); }

function postNews(title, body) {
    try { require('./NewsManager').save({ type: 'event', title, body }); } catch (e) { /* お知らせ投稿の失敗で本処理は止めない */ }
}

function weeklyStatus(query) {
    const key = weekKey();
    const { boss, state } = weeklyState(key);
    const id = cleanId(query && query.id);
    const ranking = Object.values(state.contributions)
        .sort((a, b) => b.damage - a.damage).slice(0, 10)
        .map(r => ({ name: r.name, damage: Math.round(r.damage) }));
    return {
        ok: true, week: key, bossId: boss.id, icon: boss.icon, name: boss.name, desc: boss.desc,
        hp: Math.max(0, state.hp), maxHp: boss.maxHp, defeated: !!state.defeated,
        myDamage: id && state.contributions[id] ? Math.round(state.contributions[id].damage) : 0,
        claimed: !!(id && state.claimed[id]),
        rewardCoins: WEEKLY_REWARD_COINS, title: WEEKLY_TITLE,
        ranking
    };
}

function weeklyContribute(body) {
    const id = cleanId(body && body.id);
    const damage = Math.max(0, Math.min(10000000, Math.floor(Number(body && body.damage) || 0)));   // 1回の報告上限（不正対策の簡易キャップ）
    if (!id || damage <= 0) return { ok: false, reason: 'bad_request' };
    const key = weekKey();
    const { boss, state } = weeklyState(key);
    if (state.defeated) return { ok: true, defeated: true, hp: 0 };
    const cur = state.contributions[id] || { name: cleanName(body.name), damage: 0 };
    cur.name = cleanName(body.name) || cur.name;
    cur.damage += damage;
    state.contributions[id] = cur;
    state.hp = Math.max(0, state.hp - damage);
    let justDefeated = false;
    if (state.hp <= 0 && !state.defeated) {
        state.defeated = true; justDefeated = true;
        postNews('🌍 週替わり全体ボス討伐！',
            boss.name + ' がみんなの力で討伐されました！貢献した全員にコイン ' + WEEKLY_REWARD_COINS.toLocaleString() + ' 枚と限定称号「' + WEEKLY_TITLE + '」が届きます。全体ボスパネルから受け取ってください。');
    }
    write();
    return { ok: true, defeated: !!state.defeated, justDefeated, hp: state.hp, myDamage: Math.round(cur.damage) };
}

function weeklyClaim(body) {
    const id = cleanId(body && body.id);
    if (!id) return { ok: false, reason: 'bad_request' };
    const key = weekKey();
    const { state } = weeklyState(key);
    if (!state.defeated) return { ok: false, reason: 'not_defeated' };
    if (!state.contributions[id]) return { ok: false, reason: 'no_contribution' };
    if (state.claimed[id]) return { ok: false, reason: 'already_claimed' };
    state.claimed[id] = Date.now();
    write();
    return { ok: true, coins: WEEKLY_REWARD_COINS, title: WEEKLY_TITLE };
}

// ワールド初クリア（開幕レース）：ステージごとに最初の1人だけ刻む
function firstClear(body) {
    const id = cleanId(body && body.id);
    const stageId = String((body && body.stageId) || '').slice(0, 64);
    if (!id || !stageId) return { ok: false, reason: 'bad_request' };
    const d = load();
    if (d.firstClears[stageId]) return { ok: true, first: false, holder: d.firstClears[stageId].name };
    const rec = {
        id, name: cleanName(body.name), stageId,
        stageName: String(body.stageName || stageId).slice(0, 64),
        ilvl: Math.max(0, Math.min(99, body.ilvl | 0)),
        seasonId: body.seasonId == null ? null : (body.seasonId | 0),
        at: Date.now()
    };
    d.firstClears[stageId] = rec;
    d.race.unshift(rec);
    d.race = d.race.slice(0, 50);
    write();
    postNews('🏁 ワールド初クリア！', rec.name + ' さんが「' + rec.stageName + '」をワールドで初めてクリアしました！');
    return { ok: true, first: true };
}

function race() {
    const d = load();
    return { ok: true, firstClears: d.race.slice(0, 20).map(r => ({ name: r.name, stageName: r.stageName, at: r.at })) };
}

// 隠しステージ・隠しボスの発見者公表（シーズンごとに最初の1人）
function hiddenFound(body) {
    const id = cleanId(body && body.id);
    const seasonId = body && body.seasonId == null ? 'none' : String(body.seasonId | 0);
    if (!id) return { ok: false, reason: 'bad_request' };
    const d = load();
    if (d.hidden[seasonId]) return { ok: true, first: false, holder: d.hidden[seasonId].name };
    d.hidden[seasonId] = { id, name: cleanName(body.name), at: Date.now() };
    write();
    postNews('🌌 隠された扉が発見されました！',
        cleanName(body.name) + ' さんが、今シーズンの隠しステージへの扉を発見しました。噂の真相は、自分の目で確かめてください。');
    return { ok: true, first: true };
}

module.exports = { weeklyStatus, weeklyContribute, weeklyClaim, firstClear, race, hiddenFound, weekKey };
