'use strict';
// ============================================================
// XmasEvent.js ― クリスマスイベント「黒須　三太郎」のタイムアタック（ランキング・開催期間・上位5名への報酬）
//  ・開催期間：2026/12/20 0:00 〜 12/25 23:59（日本時間）。環境変数 XMAS_START_MS / XMAS_END_MS で上書きできる（試験用）
//  ・流れ：町のバナーから /api/xmas/start（受付・トークン発行）→ ステージをクリア → /api/xmas/submit（クリアタイム登録）
//  ・タイムの正式な記録は、サーバーが測った「戦闘開始(begin)〜クリア登録(submit)」の経過時間。クライアントの申告と大きくずれるものは弾く
//  ・終了（＋ステージ中だった人が登録できる猶予）のあと、上位5名に神話武器「白くて大きいプレゼント袋」をメッセージで贈る
//  ・保存先は server/data/xmas_event.json（SupabaseSync が自動で保存する）
// ============================================================
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const DIR = path.join(__dirname, '..', 'data');
const FILE = path.join(DIR, 'xmas_event.json');
if (!fs.existsSync(DIR)) fs.mkdirSync(DIR, { recursive: true });

const START = Number(process.env.XMAS_START_MS) || Date.UTC(2026, 11, 19, 15, 0, 0);        // 12/20 00:00 JST
const END = Number(process.env.XMAS_END_MS) || (Date.UTC(2026, 11, 25, 15, 0, 0) - 1);       // 12/25 23:59:59.999 JST
const GRACE = 16 * 60 * 1000;          // 終了の瞬間にステージ中だった人が、クリアを登録できる猶予（ステージの制限時間15分＋余裕）。集計と配布はこの後
const TOP_N = 5;
const MIN_MS = 15000, MAX_MS = 15 * 60 * 1000;      // 現実的なクリアタイムの範囲
const CLAIM_TOL = (el) => Math.max(8000, el * 0.15);   // 申告タイムと、サーバーが測った時間の許容差（通信の遅れ・フレーム落ちの分）
const TOKEN_TTL = 40 * 60 * 1000, MAX_TOKENS_PER_PLAYER = 4;
const WEAPON = { mythicId: 'xmas_bag', name: '白くて大きいプレゼント袋' };

let db = { players: {}, tokens: {}, winners: [], finalized: false };
try { db = Object.assign(db, JSON.parse(fs.readFileSync(FILE, 'utf-8'))); } catch (e) { /* 初回 */ }
function save() {
    try { fs.writeFileSync(FILE + '.tmp', JSON.stringify(db), 'utf-8'); fs.renameSync(FILE + '.tmp', FILE); }
    catch (e) { console.error('[Xmas] save failed:', e.message); }
}

const fail = (message, code) => ({ ok: false, message: message, code: code || 'error' });
const isPid = (id) => /^[A-Za-z0-9]{4,12}$/.test(String(id || ''));
const PID = (id) => String(id).toUpperCase().slice(0, 6);      // シーズンキャラ（末尾S）でも、ランキングはスタンダードの6文字IDで数える
const clean = (s, n) => String(s == null ? '' : s).replace(/[<>]/g, '').trim().slice(0, n);
const isOpen = (t) => t >= START && t <= END;

function status() {
    const now = Date.now();
    return { ok: true, now: now, start: START, end: END, open: isOpen(now), finalized: !!db.finalized, resultAt: END + GRACE, winners: db.finalized || now > END + GRACE ? db.winners.map(publicRow) : [], weapon: WEAPON.name };
}
const publicRow = (w) => ({ rank: w.rank, id: String(w.id).slice(0, 2) + '****', name: w.name, wname: w.wname, ms: w.ms });

function sorted() {
    return Object.keys(db.players).map((id) => Object.assign({ id: id }, db.players[id])).sort((a, b) => a.ms - b.ms || a.at - b.at);
}

function start(m) {
    const now = Date.now();
    if (!isPid(m.id)) return fail('キャラクターIDが正しくありません', 'bad_id');
    if (!isOpen(now)) return fail(now < START ? 'イベントはまだ始まっていません' : 'イベントは終了しました', 'closed');
    const id = PID(m.id);
    // 期限切れのトークンを掃除し、1人が溜められる数を制限する
    Object.keys(db.tokens).forEach((t) => { if (now - db.tokens[t].at > TOKEN_TTL) delete db.tokens[t]; });
    const mine = Object.keys(db.tokens).filter((t) => db.tokens[t].id === id).sort((a, b) => db.tokens[a].at - db.tokens[b].at);
    while (mine.length >= MAX_TOKENS_PER_PLAYER) delete db.tokens[mine.shift()];
    const token = crypto.randomBytes(12).toString('hex');
    db.tokens[token] = { id: id, at: now };
    save();
    return { ok: true, token: token, now: now, end: END };
}

function begin(m) {      // ステージで戦闘が始まった：サーバー側の計測を開始（1回だけ）
    const now = Date.now(), t = db.tokens[String(m.token || '')];
    if (!isPid(m.id) || !t || t.id !== PID(m.id)) return fail('受付が見つかりません', 'no_token');
    if (!isOpen(now)) return fail('イベント期間外です', 'closed');
    if (!t.begun) { t.begun = now; save(); }
    return { ok: true };
}

function submit(m) {
    const now = Date.now(), t = db.tokens[String(m.token || '')];
    if (!isPid(m.id)) return fail('キャラクターIDが正しくありません', 'bad_id');
    if (!t || t.id !== PID(m.id)) return fail('受付が見つかりません（期限切れか、すでに登録済みです）', 'no_token');
    if (now - t.at > TOKEN_TTL) { delete db.tokens[m.token]; save(); return fail('受付から時間が経ちすぎています', 'expired'); }
    if (!isOpen(t.at)) { delete db.tokens[m.token]; save(); return fail('イベント期間外の挑戦です', 'closed'); }
    if (now > END + GRACE) return fail('集計が終わりました', 'closed');
    if (!t.begun) return fail('戦闘の開始が記録されていません', 'not_begun');
    const claimed = Math.round(Number(m.ms)), ms = now - t.begun;      // 正式な記録は、サーバーが測った時間
    if (!(claimed >= 0) || Math.abs(claimed - ms) > CLAIM_TOL(ms)) return fail('クリアタイムが、サーバーの計測と合いません', 'mismatch');
    if (!(ms >= MIN_MS && ms <= MAX_MS)) return fail('クリアタイムが範囲外です', 'bad_time');
    delete db.tokens[m.token];
    const id = PID(m.id), old = db.players[id], improved = !old || ms < old.ms;
    if (improved) db.players[id] = { ms: ms, at: now, name: clean(m.name, 20) || 'No Name', wname: clean(m.wname, 30) };
    else if (m.name) old.name = clean(m.name, 20) || old.name;
    save();
    const rows = sorted(), rank = rows.findIndex((r) => r.id === id) + 1;
    return { ok: true, ms: ms, best: db.players[id].ms, improved: improved, rank: rank, total: rows.length };
}

function ranking(m) {
    const rows = sorted(), id = isPid(m && m.id) ? PID(m.id) : null;
    const me = id ? rows.findIndex((r) => r.id === id) : -1;
    return { ok: true, top: rows.slice(0, 20).map((r, i) => ({ rank: i + 1, id: r.id.slice(0, 2) + '****', name: r.name, wname: r.wname, ms: r.ms, me: r.id === id })), total: rows.length,
        me: me >= 0 ? { rank: me + 1, ms: rows[me].ms } : null, now: Date.now() };
}

// 集計・配布：終了＋猶予のあとで1回だけ上位5名を確定し、メッセージで神話武器を贈る。受信箱がいっぱいの人には、あとで再試行する
function finalize() {
    const now = Date.now();
    if (db.finalized || now <= END + GRACE) return;
    if (!db.winners.length) {
        db.winners = sorted().slice(0, TOP_N).map((r, i) => ({ rank: i + 1, id: r.id, name: r.name, wname: r.wname, ms: r.ms, delivered: false }));
        save();
    }
    let Messages = null; try { Messages = require('./MessageManager'); } catch (e) { console.error('[Xmas] MessageManager が読めません:', e.message); return; }
    db.winners.forEach((w) => {
        if (w.delivered) return;
        const r = Messages.adminGift({ to: w.id, season: false, text: '🎄 クリスマスイベント「黒須　三太郎」タイムアタック ' + w.rank + '位（' + (w.ms / 1000).toFixed(1) + '秒）、おめでとうございます！\n限定の神話武器「' + WEAPON.name + '」をお贈りします。メッセージ画面の「アイテムを受け取る」から受け取ってください。',
            items: [{ kind: 'mythic', data: { id: 'xmas_bag_' + w.id, mythicId: WEAPON.mythicId } }] });
        if (r && r.ok) w.delivered = true; else console.warn('[Xmas] 配布に失敗（あとで再試行）:', w.id, r && r.reason);
    });
    if (db.winners.every((w) => w.delivered)) { db.finalized = true; console.log('[Xmas] 上位' + db.winners.length + '名への配布が完了しました'); }
    save();
}

function init() { finalize(); setInterval(() => { try { finalize(); } catch (e) { console.error('[Xmas] finalize:', e.message); } }, 60 * 1000).unref(); }

module.exports = { init, status, start, begin, submit, ranking, finalize, _const: { START, END, GRACE } };
