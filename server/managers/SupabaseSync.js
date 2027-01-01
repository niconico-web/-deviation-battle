// ============================================================
// SupabaseSync.js ― サーバーの保存データ（server/data/*.json）を Supabase に保存・復元する
//
//  【なぜ】Renderの無料プランは、再起動のたびに server/data/ が消える。市場の出品・サバイバルの預かり装備・
//          プレイヤーデータなどが一緒に消えるのを防ぐ。
//  【どう動く】各機能は今までどおりJSONファイルに読み書きする（コードはそのまま）。この部品が、
//    ① 起動時に、Supabase の kv_store から server/data/ へファイルを復元する（最初の1回だけ、ここで同期的に待つ）
//    ② 起動後、ファイルが変わったら Supabase へ送る（市場・サバイバルは3秒ごと、ほかは15秒ごと）
//    ③ サーバーが止まるとき（再起動・停止）に、最後の保存を送る
//  【第2版で直したこと】
//   ・ファイルごとに、別々に保存する（以前は、変わったファイルを1回のリクエストにまとめて送っていたので、players.json が大きくて
//     失敗・タイムアウトすると、いっしょに送った market.json まで保存されず、再起動のたびに「ランキングから自分が消える」
//     「市場の出品が消える」状態になっていた）
//   ・大きなファイルは圧縮して送る（'gz:' で始まる行。昔の行は、そのまま読める）。送信量が数分の1になり、タイムアウトしにくい
//   ・送るときに「ほかの人が先に書き換えていないか」を確かめる（updated_at が同じときだけ上書き）。書き換えられていたら、
//     自分の変更と相手の変更を、キーごとに混ぜて保存する（再デプロイで、古いサーバーと新しいサーバーが同時に動いても、変更が消えない）
//   ・ファイルごとの成功・失敗・大きさ・衝突の回数を記録する（status()。server.js の /api/sync-status で、管理者が見られる）
//  【設定】環境変数 SUPABASE_URL と SUPABASE_SERVICE_KEY（service_role キー。ブラウザには絶対に出さない）。
//          未設定のときは何もしない（今までどおりファイルだけで動く）。
// ============================================================
const fs = require("fs");
const path = require("path");
const { execFileSync } = require("child_process");
const zlib = require("zlib");

// SB_DATA_DIR is intentionally only a test hook. Production always uses
// server/data, while tests can verify restore behavior without real save files.
const DATA_DIR = process.env.SB_DATA_DIR || path.join(__dirname, "..", "data");
const URL_BASE = String(process.env.SUPABASE_URL || "").replace(/\/+$/, "");
const KEY = process.env.SUPABASE_SERVICE_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY || "";
const TABLE = process.env.SUPABASE_KV_TABLE || "kv_store";
const ENABLED = !!(URL_BASE && KEY);
// null=未実行 / true=起動時の復元に成功 / false=失敗。
// false のときは Supabase への送信をすべて止める。復元できていないのに送ると、
// Supabase 上の本番データ（市場・ランキング等）を空っぽのローカルファイルで上書きしてしまうため。
let restoreOk = null;
// 問題・ボスなどの「素材ファイル」はコードと一緒に配られるので、保存対象にしない。
// quests.json は名前に反して GuildManager が更新するギルドクエストの実データ。
const STATIC = new Set(["bosses.json", "questions.json", "boss_rewards.json", "boss_questions.json"]);
// 市場の預かり品、プレイヤー（ランキングの元データ）、ギルド／クエストは早く同期する。
const FAST = new Set(["bans.json", "market.json", "messages.json", "players.json", "guilds.json", "quests.json", "player_quests.json", "xmas_event.json", "survival.json", "nations.json", "artifacts.json", "news.json"]);
const NAME_OK = /^[A-Za-z0-9_.-]+\.json$/;
const FAST_MS = 3000, SLOW_MS = 15000;
const GZ = "gz:", GZ_MIN = 100000;      // 10万文字を超えるものは、圧縮して送る
const encode = (t) => t.length > GZ_MIN ? GZ + zlib.gzipSync(Buffer.from(t, "utf8")).toString("base64") : t;
const decode = (c) => (typeof c === "string" && c.startsWith(GZ)) ? zlib.gunzipSync(Buffer.from(c.slice(GZ.length), "base64")).toString("utf8") : c;
const timeoutFor = (len) => Math.min(120000, 20000 + Math.ceil(len / 1000000) * 15000);      // 大きいほど、待つ時間を長く

const isMirrored = (name) => NAME_OK.test(name) && !STATIC.has(name);
function headers(extra) { return Object.assign({ apikey: KEY, Authorization: "Bearer " + KEY, "Content-Type": "application/json" }, extra || {}); }
async function rest(method, query, body, extraHeaders, timeoutMs) {
    const payload = body ? JSON.stringify(body) : undefined;
    const ctrl = new AbortController(), timer = setTimeout(() => ctrl.abort(), timeoutMs || (payload ? timeoutFor(payload.length) : 20000));
    try {
        const res = await fetch(URL_BASE + "/rest/v1/" + TABLE + query, { method: method, headers: headers(extraHeaders), body: payload, signal: ctrl.signal });
        if (!res.ok) throw new Error(method + " " + res.status + " " + (await res.text()).slice(0, 200));
        const text = await res.text();
        return text ? JSON.parse(text) : null;
    } finally { clearTimeout(timer); }
}
const listRemote = () => rest("GET", "?select=key,content");
// 起動時の復元は「キー一覧（軽い）」→「1ファイルずつ取得」にする。全ファイルの中身を1回で取ると、重いときやSupabaseが遅いときに
// 20秒で打ち切られて復元に失敗し、そのあいだ保存まで止まってしまっていた。
const listKeys = () => rest("GET", "?select=key,updated_at", null, null, 20000);
async function getRow(key) {      // { content, ts }（ts は、そのときの updated_at）
    const rows = await rest("GET", "?select=content,updated_at&key=eq." + encodeURIComponent(key), null, null, 60000);
    return rows && rows[0] ? { content: rows[0].content, ts: rows[0].updated_at } : null;
}
async function withRetry(fn, times) {
    let last;
    for (let i = 0; i < times; i++) { try { return await fn(); } catch (e) { last = e; } }
    throw last;
}
function localFiles() { try { return fs.readdirSync(DATA_DIR).filter(isMirrored); } catch (e) { return []; } }
function readLocal(name) { try { const t = fs.readFileSync(path.join(DATA_DIR, name), "utf-8"); JSON.parse(t); return t; } catch (e) { return null; } }   // 壊れている／書き込み途中のものは送らない

// ---------- 2つの内容を混ぜる（キーごとの3者比較） ----------
//  base：前回、自分が送ったときの自分の内容　loc：いまの自分の内容　rem：いまの Supabase の内容
//  ・自分だけが変えた → 自分のを使う　・相手だけが変えた → 相手のを使う　・両方変えた → 自分（いま動いているサーバー）を優先
//  ・自分が消した → 消す（相手が変えていなければ）　・相手だけが足した → 残す（自分が知らないだけ）
//  ・id つきの配列（市場のメールなど）は、idごとに同じ考え方で混ぜる
// 中身が同じかを、文字列を作らずに比べる（以前は比べるたびに全体を並べ替えて文字列にしていて、大きいファイルでメモリを使い切っていた）
const same = (a, b) => {
    if (a === b) return true;
    if (!a || !b || typeof a !== "object" || typeof b !== "object" || Array.isArray(a) !== Array.isArray(b)) return false;
    if (Array.isArray(a)) return a.length === b.length && a.every((v, i) => same(v, b[i]));
    const keys = Object.keys(a);
    return keys.length === Object.keys(b).length && keys.every(k => Object.prototype.hasOwnProperty.call(b, k) && same(a[k], b[k]));
};
const isObj = (v) => v && typeof v === "object" && !Array.isArray(v);
const idArr = (v) => Array.isArray(v) && v.length > 0 && v.every(e => isObj(e) && e.id != null);
function merge3(b, l, r, depth) {
    if (same(l, r)) return l;
    if (same(b, l)) return r;
    if (same(b, r)) return l;
    if (isObj(l) && isObj(r) && depth < 5) {
        const base = isObj(b) ? b : {}, out = {};
        new Set([...Object.keys(l), ...Object.keys(r)]).forEach(k => {
            const inL = k in l, inR = k in r, inB = k in base;
            if (inL && inR) out[k] = merge3(base[k], l[k], r[k], depth + 1);
            else if (inL) { if (!inB || !same(base[k], l[k])) out[k] = l[k]; }      // 相手が消した：自分が変えていなければ、消す
            else if (!inB || !same(base[k], r[k])) out[k] = r[k];                     // 自分が消した：相手が変えていなければ、消す／相手だけが足した：残す
        });
        return out;
    }
    if (idArr(l) && idArr(r)) {
        const bm = new Map((idArr(b) ? b : []).map(e => [String(e.id), e])), lm = new Map(l.map(e => [String(e.id), e])), rm = new Map(r.map(e => [String(e.id), e])), out = [];
        new Set([...lm.keys(), ...rm.keys()]).forEach(id => {
            const le = lm.get(id), re = rm.get(id), be = bm.get(id);
            if (le && re) out.push(merge3(be, le, re, depth + 1));
            else if (le) { if (!be || !same(be, le)) out.push(le); }
            else if (!be || !same(be, re)) out.push(re);
        });
        return out;
    }
    return l;
}
function mergeText(baseText, locText, remText) {
    try { return JSON.stringify(merge3(baseText ? JSON.parse(baseText) : undefined, JSON.parse(locText), JSON.parse(remText), 0)); }
    catch (e) { return locText; }      // 混ぜられないときは、自分の内容
}
// 数値の連番（seq など）は、混ぜたあとも後戻りしない
const bumpSeq = (merged, a, b) => { try { const m = JSON.parse(merged), A = JSON.parse(a), B = JSON.parse(b); if (isObj(m) && typeof m.seq === "number") { m.seq = Math.max(m.seq, A && A.seq || 0, B && B.seq || 0); return JSON.stringify(m); } } catch (e) { /* そのまま */ } return merged; };

// ---------- ファイルごとの状態・記録 ----------
const known = new Map();      // name → { ts（Supabase 上の updated_at）, baseLocal（前回送った自分の内容）, remote（Supabase にある内容）}
const stats = new Map();      // name → { size, okAt, errAt, err, fails, conflicts, merges, pushes }
const stat = (name) => { let x = stats.get(name); if (!x) { x = { size: 0, okAt: 0, errAt: 0, err: "", fails: 0, conflicts: 0, merges: 0, pushes: 0 }; stats.set(name, x); } return x; };
function status() {
    const out = { enabled: ENABLED, restoreOk: restoreOk, failedKeys: Array.from(failedKeys), files: {} };
    stats.forEach((v, k) => { out.files[k] = Object.assign({}, v, { okAgoSec: v.okAt ? Math.round((Date.now() - v.okAt) / 1000) : null, errAgoSec: v.errAt ? Math.round((Date.now() - v.errAt) / 1000) : null }); });
    return out;
}

// ---------- ① 起動時の復元 ----------
// 復元の結果（失敗したファイル名・各ファイルの updated_at）を、親プロセスへ渡すための一時ファイル
const FAILED_FILE = path.join(DATA_DIR, ".restore-failed.tmp");
async function restore() {
    const metas = ((await listKeys()) || []).filter(r => r && r.key && isMirrored(r.key));      // ここが失敗したら、全体を失敗として扱う
    if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
    let n = 0; const failed = [], ts = {};
    for (const meta of metas) {
        const key = meta.key;
        try {
            const row = await withRetry(() => getRow(key), 2);
            if (!row || row.content == null) continue;
            let text; try { text = decode(row.content); JSON.parse(text); } catch (e) { console.warn("[Supabase] skip broken row: " + key); failed.push(key); continue; }      // 壊れた行は、上書きして消さないよう保存対象から外す
            const file = path.join(DATA_DIR, key);
            fs.writeFileSync(file + ".tmp", text, "utf-8"); fs.renameSync(file + ".tmp", file); ts[key] = row.ts; n++;
        } catch (e) { console.warn("[Supabase] restore failed for " + key + ": " + (e.message || e)); failed.push(key); }
    }
    try { fs.writeFileSync(FAILED_FILE, JSON.stringify({ failed: failed, ts: ts }), "utf-8"); } catch (e) { /* 渡せなくても、親は全体を失敗扱いにしない */ }
    console.log("[Supabase] restored " + n + "/" + metas.length + " file(s) from " + TABLE + (failed.length ? " (失敗: " + failed.join(", ") + ")" : ""));
}
async function pushAll() {
    // --push は別プロセスで動くため、親から環境変数で復元結果を受け取る。停止直前の最後の保存なので、衝突の確認はせず、混ぜて送る
    const restoreFailed = restoreOk === false || process.env.SB_SUPABASE_RESTORE_OK === "false";
    if (ENABLED && restoreFailed) { console.warn("[Supabase] 復元失敗のため最終保存をスキップ（本番データ保護）"); return; }
    const skip = new Set(String(process.env.SB_SUPABASE_FAILED_KEYS || "").split(",").filter(Boolean));      // 復元できなかったファイルは、本番データを空で上書きしないよう送らない
    let n = 0;
    for (const name of localFiles().filter(x => !skip.has(x))) {
        const text = readLocal(name); if (text == null) continue;
        try { if (await pushOne(name, text, true)) n++; } catch (e) { console.warn("[Supabase] final push failed for " + name + ": " + String(e.message || e).slice(0, 160)); }
    }
    console.log("[Supabase] pushed " + n + " file(s)");
}

// server.js の最初に呼ぶ。別プロセスで復元して結果を待つ（以降の require がファイルを読むより前に終わらせるため）
let failedKeys = new Set();      // 起動時に復元できなかったファイル（このあいだは、そのファイルだけ Supabase へ送らない）
function restoreOnBootSync() {
    if (!ENABLED) { console.log("[Supabase] SUPABASE_URL / SUPABASE_SERVICE_KEY 未設定：ファイル保存のみで動きます"); return false; }
    for (let attempt = 1; attempt <= 3; attempt++) {
        try {
            try { fs.unlinkSync(FAILED_FILE); } catch (e) { /* 無ければ無視 */ }
            execFileSync(process.execPath, [__filename, "--restore"], { stdio: "inherit", timeout: 120000, env: process.env });
            let ts = {};
            try { const j = JSON.parse(fs.readFileSync(FAILED_FILE, "utf-8")); failedKeys = new Set(Array.isArray(j) ? j : (j.failed || [])); ts = Array.isArray(j) ? {} : (j.ts || {}); fs.unlinkSync(FAILED_FILE); } catch (e) { failedKeys = new Set(); }
            // 復元した内容を「前回の状態」として覚える（このあと管理部品が読み込む前の、Supabase と同じ内容）
            Object.keys(ts).forEach(name => { const t = readLocal(name); if (t != null) known.set(name, { ts: ts[name], baseLocal: t, remote: t }); });
            if (failedKeys.size) console.warn("[Supabase] 一部のファイルを復元できませんでした（そのファイルだけ保存を止めます）: " + Array.from(failedKeys).join(", "));
            restoreOk = true; return true;
        }
        catch (e) { console.warn("[Supabase] 起動時の復元に失敗（" + attempt + "回目）: " + (e.message || e).toString().slice(0, 160)); }
    }
    restoreOk = false;
    console.warn("[Supabase] 復元に失敗したため、Supabaseへの保存を停止しました。次回起動時に再試行します。（Supabaseのプロジェクトが一時停止していないか、URL/キーが正しいかを確認してください）");
    return false;
}

// ---------- ② 実行中の同期 ／ ③ 停止時の最終保存 ----------
// 1ファイルを送る。Supabase 側が、自分の知らないうちに書き換えられていたら、混ぜてから送る（最大3回やり直す）
async function pushOne(name, text, quiet) {
    const st = stat(name); st.size = text.length;
    let k = known.get(name) || { ts: null, baseLocal: null, remote: null };
    for (let attempt = 0; attempt < 4; attempt++) {
        // 送る内容：Supabase にあるものと、自分のものを混ぜる（相手が変えていなければ、自分の内容そのまま）
        let out = text;
        if (k.remote != null && k.remote !== k.baseLocal && k.remote !== text) { out = bumpSeq(mergeText(k.baseLocal, text, k.remote), text, k.remote); st.merges++; }
        let rows;
        if (k.ts) rows = await rest("PATCH", "?key=eq." + encodeURIComponent(name) + "&updated_at=eq." + encodeURIComponent(k.ts) + "&select=updated_at", { content: encode(out) }, { Prefer: "return=representation" });      // updated_at が同じときだけ、上書き
        else rows = await rest("POST", "?on_conflict=key&select=updated_at", [{ key: name, content: encode(out) }], { Prefer: "resolution=ignore-duplicates,return=representation" });      // まだ無いときだけ、作る
        if (rows && rows[0] && rows[0].updated_at) {
            known.set(name, { ts: rows[0].updated_at, baseLocal: text, remote: out });
            st.okAt = Date.now(); st.err = ""; st.fails = 0; st.pushes++; return true;
        }
        // 書き込めなかった＝ほかの人が先に書き換えた（または、行が既にあった）。いまの内容を取りなおして、やり直す
        st.conflicts++;
        const row = await getRow(name);
        if (!row) { k = { ts: null, baseLocal: k.baseLocal, remote: null }; continue; }
        let rem; try { rem = decode(row.content); JSON.parse(rem); } catch (e) { throw new Error("remote row is broken: " + name); }
        k = { ts: row.ts, baseLocal: k.baseLocal != null ? k.baseLocal : null, remote: rem };
        if (!quiet) console.warn("[Supabase] " + name + " は、ほかで更新されていたので、混ぜて保存します");
    }
    throw new Error("conflict did not settle: " + name);
}
const sig = new Map(), lastSent = new Map();
let busy = false, started = false;
const lastWarn = new Map();
const sigOf = (name) => { try { const s = fs.statSync(path.join(DATA_DIR, name)); return s.mtimeMs + ":" + s.size; } catch (e) { return null; } };
async function syncOnce(force) {
    if (busy || (ENABLED && restoreOk === false)) return; busy = true;
    try {
        const now = Date.now(), todo = [];
        for (const name of localFiles()) {
            if (failedKeys.has(name)) continue;      // 復元できなかったファイルは送らない
            const s = sigOf(name); if (s == null || (!force && sig.get(name) === s)) continue;
            const st = stat(name); if (st.fails > 0 && now - st.errAt < Math.min(60000, 2000 * st.fails * st.fails)) continue;      // 失敗中は、間をあけて再試行
            const gap = Math.max(FAST.has(name) ? FAST_MS : SLOW_MS, Math.min(60000, (st.size || 0) / 20));      // 大きいファイルは間隔をあける（1MBで50秒）
            if (!force && now - (lastSent.get(name) || 0) < gap) continue;
            todo.push({ name: name, s: s, size: s.split(":")[1] | 0 });
        }
        todo.sort((a, b) => a.size - b.size);      // 小さいファイル（市場など）を先に。大きいファイルの失敗に、巻き込まれない
        for (const f of todo) {
            const text = readLocal(f.name); if (text == null) continue;
            try { await pushOne(f.name, text, false); sig.set(f.name, f.s); lastSent.set(f.name, now); }
            catch (e) {      // このファイルだけ失敗。ほかのファイルは、そのまま送る
                const st = stat(f.name); st.fails++; st.errAt = Date.now(); st.err = String(e.message || e).slice(0, 200);
                if (Date.now() - (lastWarn.get(f.name) || 0) > 60000) { lastWarn.set(f.name, Date.now()); console.warn("[Supabase] " + f.name + " の同期に失敗（" + Math.round(f.size / 1024) + "KB・あとで再試行）: " + st.err); }
            }
        }
    } finally { busy = false; }
}
async function start() {
    if (!ENABLED || started) return; started = true;
    // 停止時：同期的に最後の保存を送る（process.exit の直前でも、確実に終わらせるため別プロセスで）。
    // 各機能が 'exit' で自分のファイルを書き終えたあとに走るよう、start() は全機能を読み込んだあとに呼ぶ
    process.on("exit", () => { try { execFileSync(process.execPath, [__filename, "--push"], { stdio: "inherit", timeout: 60000, env: Object.assign({}, process.env, { SB_SUPABASE_RESTORE_OK: String(restoreOk !== false), SB_SUPABASE_FAILED_KEYS: Array.from(failedKeys).join(",") }) }); } catch (e) { /* 送れなくても、終了は止めない */ } });
    // いまのファイルを基準にする。復元した内容と同じ（まだ変わっていない）ファイルは、送らない。Supabase に無いファイル（初回）は、最初に送る
    try {
        for (const name of localFiles()) { const k = known.get(name), s = sigOf(name); if (k && s != null && readLocal(name) === k.baseLocal) sig.set(name, s); }
        await syncOnce(false);
    } catch (e) { console.warn("[Supabase] 初期同期に失敗（あとで再試行）: " + String(e.message || e).slice(0, 160)); }
    setInterval(() => { syncOnce(false); }, 1500).unref();
}

if (require.main === module) {
    const mode = process.argv[2];
    if (!ENABLED) process.exit(0);
    (mode === "--push" ? pushAll() : restore()).then(() => process.exit(0), (e) => { console.warn("[Supabase] " + mode + " failed: " + e.message); process.exit(1); });
}
module.exports = {
    enabled: ENABLED, restoreOnBootSync, start, syncOnce, pushAll, restore, status,
    // Regression-test metadata. Runtime callers should use the methods above.
    _test: { isMirrored, isFast: (name) => FAST.has(name), dataDir: DATA_DIR, table: TABLE, mergeText, merge3, encode, decode, pushOne, known }
};
