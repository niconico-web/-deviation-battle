'use strict';
// ============================================================
// QuestManager.js ― クエスト発注システム（プレイヤーがクエスト＝ステージを作って、報酬を出して、ほかの人に挑んでもらう）
//  ・依頼者：クエストを作り、テストプレイで自分でクリアしてから、報酬（コイン／アイテム）を預けて公開する（預けた報酬は、サーバーが預かる）
//  ・受注者：受注料を依頼者に払って挑む。3回までは受注料なしで試せる（試しでは報酬なし）。合言葉があれば、正しく入れないと受けられない
//  ・クリアすると、報酬が受注者のメッセージ箱に届く。受注料は依頼者のメッセージ箱へ。回数が尽きる／依頼者が終了すると、余った報酬は依頼者に戻る
//  ・クリアの検査は、ステージ側の「戦闘開始（begin）」から「クリア（clear）」までを、サーバーが測る（xmas と同じ仕組み）
//  ・保存先は server/data/player_quests.json（SupabaseSync が自動で保存する）。形の検査は client/js/quest-schema.js（ブラウザと共通）
// ============================================================
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const Schema = require('../../client/js/quest-schema.js');
const Messages = require('./MessageManager');
let ContentFilter = null; try { ContentFilter = require('./ContentFilter'); } catch (e) { /* 無ければ検査しない */ }

const DIR = path.join(__dirname, '..', 'data');
const FILE = path.join(DIR, 'player_quests.json');      // ※ data/quests.json は、昔のギルドクエスト用（GuildManager）なので使わない
if (!fs.existsSync(DIR)) fs.mkdirSync(DIR, { recursive: true });

// ★ 依頼者が自分でクリアしたクエストしか公開できない（マリオメーカーと同じ。クリア不可能なクエストで受注料だけ集めるのを防ぐ）。外すときは false
const REQUIRE_CREATOR_CLEAR = true;
const MAX_OPEN_PER_OWNER = 5, TEST_VALID = 24 * 3600 * 1000, TOKEN_TTL = 40 * 60 * 1000, MIN_RUN_MS = 8000, MAX_RUN_MS = 16 * 60 * 1000;
const CLAIM_TOL = (el) => Math.max(8000, el * 0.15);
const LIM = Schema.LIM;

let db = { seq: 0, quests: {}, tokens: {}, tested: {}, ops: {}, outbox: [] };
try { db = Object.assign(db, JSON.parse(fs.readFileSync(FILE, 'utf-8'))); } catch (e) { /* 初回 */ }
function save() {
    try { fs.writeFileSync(FILE + '.tmp', JSON.stringify(db), 'utf-8'); fs.renameSync(FILE + '.tmp', FILE); }
    catch (e) { console.error('[Quest] save failed:', e.message); }
}

const fail = (message, code) => ({ ok: false, message: message, code: code || 'error' });
const isPid = (id) => /^[A-Za-z0-9]{4,12}$/.test(String(id || ''));
const PID = (id) => String(id).toUpperCase();
const base = (pid) => PID(pid).slice(0, 6), world = (pid) => (PID(pid).length === 7 ? 'S' : 'N');
const clean = (s, n) => String(s == null ? '' : s).replace(/[<>]/g, '').trim().slice(0, n);
const hashOf = (def) => crypto.createHash('sha256').update(JSON.stringify(def)).digest('hex').slice(0, 24);
const passHash = (qid, p) => crypto.createHash('sha256').update('quest:' + qid + ':' + p).digest('hex');
const dayKey = () => new Date(Date.now() + 9 * 3600 * 1000).toISOString().slice(0, 10);      // 日本時間の日付
const intIn = (v, lo, hi) => { const n = Math.floor(Number(v)); return n >= lo && n <= hi ? n : null; };

// ---- メッセージ箱への配布（箱がいっぱいなら、あとで再試行する）----
function mail(pid, items, text, from) {
    const m = { to: base(pid), season: world(pid) === 'S', items: items, text: text, fromName: from || 'クエスト' };
    const r = Messages.grant(m);
    if (!r.ok && r.reason === 'box_full') { db.outbox.push(m); if (db.outbox.length > 500) db.outbox.shift(); }
    else if (!r.ok) console.warn('[Quest] 配布できませんでした:', r.reason, text);
    return r.ok;
}
const coinsItem = (n) => ({ kind: 'coins', data: { id: 'qc_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), count: n } });
function flushOutbox() {
    if (!db.outbox.length) return;
    const keep = [];
    db.outbox.forEach((m) => { const r = Messages.grant(m); if (!r.ok && r.reason === 'box_full') keep.push(m); });
    if (keep.length !== db.outbox.length) { db.outbox = keep; save(); }
}

// ---- 公開用の見た目 ----
function view(q, me) {
    const left = q.items.length, perCoins = q.perCoins;
    return { id: q.id, name: q.def.name, desc: q.def.desc, owner: q.ownerName, ownerId: q.owner.slice(0, 2) + '****', mine: me ? q.owner === base(me) : false,
        boss: { name: q.def.boss.name, icon: q.def.boss.icon, hasPix: !!q.def.boss.pix, pix: q.def.boss.pix }, req: q.def.req, hpMul: q.def.hpMul, dmgMul: q.def.dmgMul, timeLimit: q.def.timeLimit, theme: q.def.theme,
        perCoins: perCoins, items: q.items.map((it) => ({ kind: it.kind, data: { name: it.data.name || it.data.baseName || it.data.mat || it.data.tier || it.data.id, rarity: it.data.rarity, tier: it.data.tier, count: it.data.count } })),
        fee: q.fee, hasPass: !!q.pass, total: q.total, taken: q.taken, clears: q.clears, daily: q.daily, dayLeft: q.daily ? Math.max(0, q.daily - (q.day === dayKey() ? q.dayN : 0)) : null,
        state: q.state, left: Math.max(0, q.total - q.taken), at: q.createdAt, itemsLeft: left,
        rankBy: q.def.rankBy || 'time', top: rankRows(q).slice(0, 3) };
}
const sameWorld = (q, pid) => q.world === world(pid);
// ---- クエストごとのランキング（依頼者が決めた指標。依頼者本人は載らない）----
const rankMeta = (q) => Schema.RANKS[q.def.rankBy] || Schema.RANKS.time;
function rankRows(q) {
    const R = rankMeta(q), rows = Object.keys(q.rank || {}).map((id) => Object.assign({ id: id }, q.rank[id]));
    rows.sort((a, b) => (R.lowBest ? a.v - b.v : b.v - a.v) || a.at - b.at);
    return rows.map((r, i) => ({ rank: i + 1, id: r.id.slice(0, 2) + '****', name: r.name, v: r.v, _id: r.id }));
}
function ranking(m) {
    const q = db.quests[String(m.id)]; if (!q) return fail('クエストが見つかりません', 'not_found');
    const R = rankMeta(q), id = isPid(m.playerId) ? base(m.playerId) : null, rows = rankRows(q);
    return { ok: true, metric: q.def.rankBy || 'time', label: R.label, unit: R.unit, total: rows.length, top: rows.slice(0, 20).map((r) => ({ rank: r.rank, id: r.id, name: r.name, v: r.v, me: r._id === id })), me: id ? (rows.find((r) => r._id === id) || null) : null };
}

// ---- テストプレイ（依頼者が、作ったクエストを自分でクリアして、公開の資格を得る）----
function test(m) {
    if (!isPid(m.playerId)) return fail('キャラクターIDが正しくありません');
    const s = Schema.sanitize(m.def); if (!s.ok) return fail(s.message, 'bad_def');
    const token = crypto.randomBytes(12).toString('hex');
    db.tokens[token] = { type: 'test', pid: PID(m.playerId), hash: hashOf(s.def), at: Date.now() };
    save(); return { ok: true, token: token, def: s.def, hash: hashOf(s.def) };
}

// ---- 公開（報酬を預ける）----
function create(m) {
    if (!isPid(m.playerId)) return fail('キャラクターIDが正しくありません');
    const pid = PID(m.playerId), opKey = 'create:' + pid + ':' + clean(m.opId, 40);
    if (m.opId && db.ops[opKey]) return { ok: true, id: db.ops[opKey], again: true };
    const s = Schema.sanitize(m.def); if (!s.ok) return fail(s.message, 'bad_def');
    const def = s.def, hash = hashOf(def);
    const txt = [def.name, def.desc, def.boss.name].concat(def.mobs.map((x) => x.name), def.boss.moves.map((x) => x.name)).join(' ');
    if (ContentFilter) { const r = ContentFilter.validateText(txt); if (r && r.valid === false) return fail('使えない言葉が含まれています', 'bad_text'); }
    if (REQUIRE_CREATOR_CLEAR) { const t = db.tested[pid]; if (!t || t.hash !== hash || Date.now() - t.at > TEST_VALID) return fail('公開するには、いまの内容のままテストプレイで自分でクリアしてください', 'not_tested'); }
    const open = Object.values(db.quests).filter((q) => q.owner === base(pid) && q.world === world(pid) && q.state === 'open').length;
    if (open >= MAX_OPEN_PER_OWNER) return fail('同時に出せるクエストは' + MAX_OPEN_PER_OWNER + '件までです', 'too_many');
    const r = m.reward || {};
    const perCoins = intIn(r.coins || 0, 0, LIM.rewardCoins); if (perCoins == null) return fail('報酬のコインが正しくありません');
    const rawItems = Array.isArray(r.items) ? r.items.slice(0, LIM.rewardItems + 1) : [];
    if (rawItems.length > LIM.rewardItems) return fail('報酬のアイテムは' + LIM.rewardItems + '個までです');
    const items = rawItems.map((x) => Messages.cleanItem(x)); if (items.some((x) => !x)) return fail('報酬に出せないアイテムが含まれています', 'bad_item');
    if (new Set(items.map((x) => x.data.id)).size !== items.length) return fail('同じアイテムが重複しています');
    if (!perCoins && !items.length) return fail('報酬を1つ以上設定してください');
    const total = intIn(m.total, LIM.total[0], LIM.total[1]); if (total == null) return fail('総合の受注回数は' + LIM.total[0] + '〜' + LIM.total[1] + '回です');
    const daily = intIn(m.daily || 0, LIM.daily[0], LIM.daily[1]); if (daily == null) return fail('1日の受注回数が正しくありません');
    const fee = intIn(m.fee || 0, 0, 1e9); if (fee == null) return fail('受注料が正しくありません');
    if (fee > Schema.maxFee(perCoins, items)) return fail('受注料は、報酬の6割以下にしてください（上限 ' + Schema.maxFee(perCoins, items).toLocaleString('ja-JP') + 'コイン）', 'fee_cap');
    const pass = clean(m.pass, LIM.passLen);
    const id = 'Q' + (++db.seq).toString(36).toUpperCase();
    db.quests[id] = { id: id, owner: base(pid), world: world(pid), ownerName: clean(m.ownerName, 20) || '名無し', def: def, hash: hash, pass: pass ? passHash(id, pass) : '', perCoins: perCoins, items: items, fee: fee,
        total: total, daily: daily, taken: 0, clears: 0, day: dayKey(), dayN: 0, trials: {}, state: 'open', createdAt: Date.now() };
    delete db.tested[pid];
    if (m.opId) { db.ops[opKey] = id; const ks = Object.keys(db.ops); if (ks.length > 2000) ks.slice(0, 500).forEach((k) => delete db.ops[k]); }
    save();
    return { ok: true, id: id, deposit: perCoins * total };
}

// ---- 一覧・自分のクエスト ----
function list(m) {
    const pid = isPid(m.playerId) ? PID(m.playerId) : '', q = clean(m.q, 30).toLowerCase(), sort = m.sort || 'new';
    let rows = Object.values(db.quests).filter((x) => x.state === 'open' && (!pid || sameWorld(x, pid)) && x.taken < x.total);
    if (q) rows = rows.filter((x) => (x.def.name + ' ' + x.def.boss.name + ' ' + x.ownerName + ' ' + x.id).toLowerCase().indexOf(q) !== -1);
    rows.sort(sort === 'reward' ? (a, b) => Schema.rewardValue(b.perCoins, b.items) - Schema.rewardValue(a.perCoins, a.items) : sort === 'cheap' ? (a, b) => a.fee - b.fee : (a, b) => b.createdAt - a.createdAt);
    return { ok: true, rows: rows.slice(0, 40).map((x) => view(x, pid)), total: rows.length };
}
function mine(m) {
    if (!isPid(m.playerId)) return fail('invalid');
    const pid = PID(m.playerId);
    return { ok: true, rows: Object.values(db.quests).filter((x) => x.owner === base(pid) && x.world === world(pid)).sort((a, b) => b.createdAt - a.createdAt).slice(0, 30).map((x) => view(x, pid)) };
}

// ---- 受注 ----
function accept(m) {
    if (!isPid(m.playerId)) return fail('キャラクターIDが正しくありません');
    const pid = PID(m.playerId), q = db.quests[String(m.id)];
    if (!q || !sameWorld(q, pid)) return fail('クエストが見つかりません', 'not_found');
    if (q.state !== 'open') return fail('このクエストは終了しました', 'ended');
    const isOwner = q.owner === base(pid), trial = !!m.trial;
    if (q.pass && !(isOwner && trial) && q.pass !== passHash(q.id, clean(m.pass, LIM.passLen))) return fail('合言葉が違います', 'bad_pass');
    if (isOwner && !trial) return fail('自分のクエストは、試しでしか挑めません', 'owner');
    const now = Date.now();
    Object.keys(db.tokens).forEach((t) => { if (now - db.tokens[t].at > TOKEN_TTL) delete db.tokens[t]; });
    if (trial) {
        const n = q.trials[base(pid)] || 0;
        if (n >= LIM.tests && !isOwner) return fail('試しの挑戦は' + LIM.tests + '回までです（これからは受注料が必要です）', 'no_trial');
        if (!isOwner) q.trials[base(pid)] = n + 1;
    } else {
        if (q.taken >= q.total) return fail('受注回数が上限に達しました', 'full');
        if (q.day !== dayKey()) { q.day = dayKey(); q.dayN = 0; }
        if (q.daily && q.dayN >= q.daily) return fail('今日の受注回数が上限に達しました。明日また挑戦してください', 'daily_full');
        q.taken++; q.dayN++;
        if (q.fee > 0) mail(q.owner + (q.world === 'S' ? 'S' : ''), [coinsItem(q.fee)], '「' + q.def.name + '」の受注料が届きました（受注者：' + clean(m.name, 20) + '）', 'クエスト');
    }
    const token = crypto.randomBytes(12).toString('hex');
    db.tokens[token] = { type: trial ? 'trial' : 'real', pid: pid, qid: q.id, at: now, name: clean(m.name, 20) };
    save();
    return { ok: true, token: token, def: q.def, meta: { id: q.id, name: q.def.name, ownerName: q.ownerName, trial: trial, fee: trial ? 0 : q.fee }, fee: trial ? 0 : q.fee, left: q.total - q.taken };
}

// ---- 戦闘の開始とクリア（サーバーが時間を測る）----
function begin(m) {
    const t = db.tokens[String(m.token || '')];
    if (!isPid(m.playerId) || !t || t.pid !== PID(m.playerId)) return fail('受付が見つかりません', 'no_token');
    if (!t.begun) { t.begun = Date.now(); save(); }
    return { ok: true };
}
function clear(m) {
    const now = Date.now(), tk = String(m.token || ''), t = db.tokens[tk];
    if (!isPid(m.playerId) || !t || t.pid !== PID(m.playerId)) return fail('受付が見つかりません（期限切れか、すでに処理済みです）', 'no_token');
    if (!t.begun) return fail('戦闘の開始が記録されていません', 'not_begun');
    if (now - t.at > TOKEN_TTL) { delete db.tokens[tk]; save(); return fail('時間が経ちすぎています', 'expired'); }
    const ms = now - t.begun, claimed = Math.round(Number(m.ms));
    if (!(claimed >= 0) || Math.abs(claimed - ms) > CLAIM_TOL(ms)) return fail('クリアタイムが、サーバーの計測と合いません', 'mismatch');
    if (ms < MIN_RUN_MS || ms > MAX_RUN_MS) return fail('クリアタイムが範囲外です', 'bad_time');
    delete db.tokens[tk];
    if (t.type === 'test') { db.tested[t.pid] = { hash: t.hash, at: now }; save(); return { ok: true, type: 'test', message: 'テストクリア！　このクエストを公開できます' }; }
    const q = db.quests[t.qid];
    let rk = null;
    if (q && base(t.pid) !== q.owner) {      // ランキング（依頼者が決めた指標）。本番でも試しでも、依頼者以外のクリアは記録される
        const metric = q.def.rankBy || 'time', v = Schema.cleanRankValue(metric, m.stats && m.stats[metric], ms);
        if (v != null) {
            q.rank = q.rank || {}; const R = rankMeta(q), old = q.rank[base(t.pid)], better = !old || (R.lowBest ? v < old.v : v > old.v);
            if (better) q.rank[base(t.pid)] = { v: v, name: t.name || '名無し', at: now };
            const rows = rankRows(q), place = rows.findIndex((r) => r._id === base(t.pid)) + 1;
            rk = { metric: metric, label: R.label, unit: R.unit, value: v, best: better ? v : old.v, improved: better, place: place, total: rows.length };
        }
    }
    const rkText = rk ? '　🏆 ランキング ' + rk.place + '位／' + rk.total + '人（' + rk.value + rk.unit + (rk.improved ? '' : '・自己ベスト ' + rk.best + rk.unit) + '）' : '';
    if (t.type === 'trial' || !q) { save(); return { ok: true, type: 'trial', message: '試しのクリアです（報酬はありません）' + rkText, rank: rk }; }
    // 本番：報酬を払う
    q.clears++;
    const items = [], note = [];
    const coins = Math.min(q.perCoins, Math.max(0, q.perCoins));
    if (coins > 0) { items.push(coinsItem(coins)); note.push(coins.toLocaleString('ja-JP') + 'コイン'); }
    if (q.items.length) { const it = q.items.shift(); items.push(it); note.push(it.data.name || it.data.baseName || 'アイテム'); }
    if (items.length) mail(t.pid, items, '「' + q.def.name + '」のクリア報酬です（依頼者：' + q.ownerName + '）', 'クエスト');
    save(); sweep();
    return { ok: true, type: 'real', message: '報酬（' + (note.join('・') || 'なし') + '）をメッセージ箱に送りました' + rkText, rank: rk };
}

// ---- 終了・払い戻し ----
function close(m) {
    if (!isPid(m.playerId)) return fail('invalid');
    const q = db.quests[String(m.id)];
    if (!q || q.owner !== base(m.playerId) || q.world !== world(m.playerId)) return fail('クエストが見つかりません', 'not_found');
    if (q.state === 'open') q.state = 'closing';
    save(); sweep();
    return { ok: true, message: '終了しました。余った報酬は、挑戦中の人がいなくなりしだい、メッセージ箱に戻ります' };
}
// 受注回数を使い切った・終了した依頼は、挑戦中の人がいなくなってから、余った報酬を依頼者に返して終える
function sweep() {
    const now = Date.now();
    Object.keys(db.tokens).forEach((t) => { if (now - db.tokens[t].at > TOKEN_TTL) delete db.tokens[t]; });
    Object.values(db.quests).forEach((q) => {
        if (q.state === 'ended') return;
        if (q.state === 'open' && q.taken < q.total) return;
        const busy = Object.values(db.tokens).some((t) => t.qid === q.id && t.type === 'real');
        if (busy) return;
        const unspent = q.perCoins * Math.max(0, q.total - q.clears), items = [];
        if (unspent > 0) items.push(coinsItem(unspent));
        q.items.forEach((it) => items.push(it));
        const owner = q.owner + (q.world === 'S' ? 'S' : '');
        if (items.length) { const chunks = []; for (let i = 0; i < items.length; i += 10) chunks.push(items.slice(i, i + 10)); chunks.forEach((c) => mail(owner, c, '「' + q.def.name + '」が終了しました。余った報酬をお返しします（クリアされた回数：' + q.clears + '回）', 'クエスト')); }
        q.items = []; q.state = 'ended'; q.endedAt = now;
    });
    // 古い終了済みクエストは、30日後に消す
    Object.keys(db.quests).forEach((id) => { const q = db.quests[id]; if (q.state === 'ended' && now - q.endedAt > 30 * 86400000) delete db.quests[id]; });
    save();
}

function init() { flushOutbox(); sweep(); setInterval(() => { try { flushOutbox(); sweep(); } catch (e) { console.error('[Quest] sweep:', e.message); } }, 60 * 1000).unref(); }

const ACTIONS = { test, create, list, mine, accept, begin, clear, close, ranking };
module.exports = { init, sweep, ACTIONS, _db: () => db };
