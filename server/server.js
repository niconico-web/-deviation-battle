const express = require("express");
const http = require("http");
const { Server } = require("socket.io");
// 最初に、Supabase から保存データを復�?する?��各機�?�がJSONファイルを読む前に終わらせる。未設定なら何もしな�??�?
require("./managers/SupabaseSync").restoreOnBootSync();
const UniqueWeaponManager = require("./managers/UniqueWeaponManager");

const app = express();
// 配信の圧縮?�?HTML/JS/CSS/JSONをgzip?��。questions.js などの大きなファイルを毎回そ�?�まま送って�?た�?�ん�?�帯域とCPU�?ちを減らす�?
// パッケージが�?�って�?な�?環�?でもサーバ�?�が落ちな�?よう、読み込みに失敗したら圧縮なしで動く�?
try { app.use(require("compression")()); } catch (e) { console.warn("[server] compression が�?�って�?な�?ため圧縮なしで起動します�?npm install で有効化�?"); }
app.use(express.json());
// メモリの使用量を1分ごとに記録する（落ちる直前の様子を Render の Logs で確認するため）
setInterval(() => {
    const m = process.memoryUsage(), mb = v => Math.round(v / 1048576);
    let files = [];
    try { const dir = require("path").join(__dirname, "data"), fs = require("fs"); files = fs.readdirSync(dir).map(n => [n, fs.statSync(require("path").join(dir, n)).size]).sort((a, b) => b[1] - a[1]).slice(0, 3); } catch (e) { /* 記録できなくても動かす */ }
    console.log("[mem] rss=" + mb(m.rss) + "MB heap=" + mb(m.heapUsed) + "MB ext=" + mb(m.external) + "MB " + files.map(f => f[0] + "=" + Math.round(f[1] / 1024) + "KB").join(" "));
}, 60000).unref();
// 帰らずの地の地下墓地：倒れた人の死体（再起動すると消える）。他の人はコインの3割（最大500）を1回だけ漁れる
const corpses = [];
app.post("/api/corpse", (req, res) => { const b = req.body || {}, coins = Math.min(500, Math.floor((Number(b.coins) || 0) * 0.3)); if (coins > 0) { corpses.push({ pid: String(b.pid), n: String(b.n).slice(0, 12), floor: Math.max(1, Math.min(99, b.floor | 0)), coins }); if (corpses.length > 100) corpses.shift(); } res.json({ ok: true }); });
app.post("/api/corpse/loot", (req, res) => { const i = corpses.findIndex(c => c.pid !== String((req.body || {}).pid)); res.json(i < 0 ? {} : corpses.splice(i, 1)[0]); });
// シーズンの週・解放の判定に使�?サーバ�?�時刻?��端末の時計を�?じっても早まらな�?ように?�?
app.get("/api/time", (req, res) => { res.set("Cache-Control", "no-store"); res.json({ now: Date.now() }); });
// お知らせ（投稿は管理者パネルから。socket/admin.js）
app.get("/api/news", (req, res) => { res.set("Cache-Control", "no-store"); res.json({ items: require("./managers/NewsManager").list() }); });
// クリスマスイベント「黒須　三太郎」（開催期間・タイムアタックのランキング・上位5名への報酬）。詳細は managers/XmasEvent.js
try {
    const Xmas = require("./managers/XmasEvent"), xHits = new Map();
    const xLimit = (req, res) => { const k = req.ip + ":" + Math.floor(Date.now() / 60000), n = (xHits.get(k) || 0) + 1; xHits.set(k, n); if (xHits.size > 5000) xHits.clear(); if (n > 40) { res.status(429).json({ ok: false, message: "操作が速すぎます。少し待ってください" }); return true; } return false; };
    app.get("/api/xmas/status", (req, res) => { res.set("Cache-Control", "no-store"); res.json(Xmas.status()); });
    app.get("/api/xmas/ranking", (req, res) => { res.set("Cache-Control", "no-store"); if (xLimit(req, res)) return; res.json(Xmas.ranking({ id: req.query.id })); });
    app.post("/api/xmas/start", (req, res) => { res.set("Cache-Control", "no-store"); if (xLimit(req, res)) return; res.json(Xmas.start(req.body || {})); });
    app.post("/api/xmas/begin", (req, res) => { res.set("Cache-Control", "no-store"); if (xLimit(req, res)) return; res.json(Xmas.begin(req.body || {})); });
    app.post("/api/xmas/submit", (req, res) => { res.set("Cache-Control", "no-store"); if (xLimit(req, res)) return; res.json(Xmas.submit(req.body || {})); });
    Xmas.init();
} catch (e) { console.warn("[server] XmasEvent を読み込めませんでした（クリスマスイベントは無効）:", e.message); }
// クエスト発注システム（プレイヤーが作ったクエストに、報酬つきで挑んでもらう）。詳細は managers/QuestManager.js
try {
    const Quest = require("./managers/QuestManager"), qHits = new Map();
    app.post("/api/quest/:action", (req, res) => {
        res.set("Cache-Control", "no-store");
        const fn = Object.prototype.hasOwnProperty.call(Quest.ACTIONS, req.params.action) ? Quest.ACTIONS[req.params.action] : null;
        if (!fn) return res.status(404).json({ ok: false, message: "不明な操作です" });
        const k = req.ip + ":" + Math.floor(Date.now() / 60000), n = (qHits.get(k) || 0) + 1; qHits.set(k, n); if (qHits.size > 5000) qHits.clear();
        if (n > 90) return res.status(429).json({ ok: false, message: "操作が速すぎます。少し待ってください" });
        try { res.json(fn(req.body && typeof req.body === "object" ? req.body : {})); } catch (e) { console.error("[Quest] " + req.params.action + " failed:", e); res.json({ ok: false, message: "サーバーでエラーが起きました" }); }
    });
    Quest.init();
} catch (e) { console.warn("[server] QuestManager を読み込めませんでした（クエスト発注は無効）:", e.message); }
// レベルデザイン調整（2026-12-30）：週替わり全体ボス／ワールド初クリア／隠し発見。詳細は managers/LevelDesignManager.js
try {
    const LD = require("./managers/LevelDesignManager"), ldHits = new Map();
    const ldLimit = (req, res) => { const k = req.ip + ":" + Math.floor(Date.now() / 60000), n = (ldHits.get(k) || 0) + 1; ldHits.set(k, n); if (ldHits.size > 5000) ldHits.clear(); if (n > 60) { res.status(429).json({ ok: false, message: "操作が速すぎます。少し待ってください" }); return true; } return false; };
    const ldWrap = fn => (req, res) => { res.set("Cache-Control", "no-store"); if (ldLimit(req, res)) return; try { res.json(fn(req)); } catch (e) { console.error("[LevelDesign] failed:", e); res.json({ ok: false, message: "サーバーでエラーが起きました" }); } };
    app.get("/api/leveldesign/weekly/status", ldWrap(req => LD.weeklyStatus(req.query || {})));
    app.post("/api/leveldesign/weekly/contribute", ldWrap(req => LD.weeklyContribute(req.body || {})));
    app.post("/api/leveldesign/weekly/claim", ldWrap(req => LD.weeklyClaim(req.body || {})));
    app.post("/api/leveldesign/first-clear", ldWrap(req => LD.firstClear(req.body || {})));
    app.get("/api/leveldesign/race", ldWrap(() => LD.race()));
    app.post("/api/leveldesign/hidden", ldWrap(req => LD.hiddenFound(req.body || {})));
} catch (e) { console.warn("[server] LevelDesignManager を読み込めませんでした（全体ボス等は無効）:", e.message); }
// Web Push（サイトを閉じていても届く通知）。勉強終了・緊急ステージの通知。詳細は managers/PushManager.js
try { require("./managers/PushManager").init(app); } catch (e) { console.warn("[server] PushManager を読み込めませんでした（通知は無効）:", e.message); }
const server = http.createServer(app);
const io = new Server(server, {
    maxHttpBufferSize: 20 * 1024 * 1024,   // 引き継ぎ�?ータ?��武器庫など?���?�1MBを�?えることがある。既定�?�1MB�?と、保存しようとした瞬間に接続が�?れて�?�?
    pingInterval: 25000,
    pingTimeout: 60000,
    transports: ["websocket", "polling"],
    cors: {
        origin: "*",
        methods: ["GET", "POST"]
    },
    connectionStateRecovery: {
        maxDisconnectionDuration: 2 * 60 * 1000,
        skipMiddlewares: true
    }
});

// server/socket/*.js は�?ファイルが独自に io.on("connection", ...) を登録するため�?
// 機�?�追�?のた�?�にリスナ�?�数が増えて�?く。デフォルト上限(10)を�?えると
// MaxListenersExceededWarningが�?�るだけで実害はな�?が、上限を引き上げて黙らせておく�?
io.setMaxListeners(20);

const path = require("path");
const fs = require("fs");

// ---- トップ�?��?�ジ?��OGP?���?�有時のプレビュー?��用に絶対URLを差し込んで返す ----
// client/index.html �?の %%SITE_URL%% を、実際にアクセスされたドメインに置き換える�?
// X・LINE・Discordなどは og:image に絶対URLを要求するため�?
// 独自ドメインに変えてもコード修正は不�??��環�?変数 SITE_URL を設定すれ�?�そちらを優先）�?
const INDEX_HTML_PATH = path.join(__dirname, "../client/index.html");

function getSiteBaseUrl(req) {
    if (process.env.SITE_URL) return process.env.SITE_URL.replace(/\/+$/, "");
    const proto = String(req.headers["x-forwarded-proto"] || req.protocol).split(",")[0].trim();
    const host = String(req.headers["x-forwarded-host"] || req.headers.host || "").split(",")[0].trim();
    // Hostヘッダーは外部から自由に書き換えられるため、HTMLに埋め込む前に形式を検証する
    if (!/^https?$/.test(proto) || !/^[a-z0-9.-]+(:\d{1,5})?$/i.test(host)) return "";
    return `${proto}://${host}`;
}

app.get(["/", "/index.html"], (req, res, next) => {
    fs.readFile(INDEX_HTML_PATH, "utf8", (err, html) => {
        if (err) return next();
        res.set({
            "Content-Type": "text/html; charset=utf-8",
            "Cache-Control": "no-store, no-cache, must-revalidate"
        });
        res.send(html.replace(/%%SITE_URL%%/g, getSiteBaseUrl(req)));
    });
});

app.use(express.static(path.join(__dirname, "../client"), {
    setHeaders(res, filePath) {
        // Add Service-Worker-Allowed header for sw.js to allow root scope
        if (filePath.endsWith('sw.js')) {
            res.setHeader('Service-Worker-Allowed', '/');
        }

        // Ensure manifest.json is served with correct content type
        if (filePath.endsWith('manifest.json')) {
            res.setHeader('Content-Type', 'application/manifest+json; charset=utf-8');
        }

        if (filePath.endsWith(".html") || filePath.endsWith(".js") || filePath.endsWith(".css")) {
            res.setHeader("Content-Type", `${getContentType(filePath)}; charset=utf-8`);
            // Avoid stale CDN/browser assets after redeploys.
            // no-store �?と毎回ファイル全体を再ダウンロードさせてしま�?。no-cache は「毎回サーバ�?�に確認するが�?
            // 変わって�?なければ(ETagが同じな�?) 304 で中身は送らな�?」�?�で、更新の即時反�?を保ったまま転�?量だけ減らせる�?
            res.setHeader("Cache-Control", "no-cache, must-revalidate");
        }
    }
}));

// Serve root manifest.json and sw.js explicitly
app.get('/manifest.json', (req, res) => {
    res.sendFile(path.join(__dirname, '../client/manifest.json'), {
        headers: {
            'Content-Type': 'application/manifest+json; charset=utf-8',
            'Cache-Control': 'no-store, no-cache, must-revalidate'
        }
    });
});

app.get('/sw.js', (req, res) => {
    res.sendFile(path.join(__dirname, '../client/sw.js'), {
        headers: {
            'Content-Type': 'application/javascript; charset=utf-8',
            'Cache-Control': 'no-store, no-cache, must-revalidate',
            'Service-Worker-Allowed': '/'
        }
    });
});

function getContentType(filePath) {
    if (filePath.endsWith(".html")) return "text/html";
    if (filePath.endsWith(".js")) return "application/javascript";
    if (filePath.endsWith(".css")) return "text/css";
    return "text/plain";
}

require("./socket/admin")(io);      // 最初に登録：BANされたプレイヤーの通信を止める／管理者の操作
require("./socket/connection")(io);
require("./socket/matchmaking")(io);
require("./socket/battle")(io);
require("./socket/party")(io);
require("./socket/boss")(io);
require("./socket/ranking")(io);
require("./socket/social")(io);
require("./socket/stage")(io);
require("./socket/abyss")(io);
require("./socket/dungeon")(io);
require("./socket/disconnect")(io);
require("./socket/world")(io);
require("./socket/chat")(io);
require("./socket/worldboss")(io);
require("./socket/market")(io);
require("./socket/messages")(io);
require("./socket/skillai")(io);
require("./socket/innate")(io);      // 固有能力（AIが原理と戦闘中に動くコードを作る）
require("./managers/SurvivalRetire").run();      // サバイバルエリアは廃止。預かっていた装備・国庫・店の持ち物を、持ち主の受け取り箱へ一度だけ返す
require("./socket/guild")(io);
require("./socket/board")(io);
require("./socket/pvp")(io);
require("./socket/rank")(io);      // ランク戦（索敵から始まる対人戦）
require("./socket/ghost")(io);
require("./socket/tactics")(io);    // 学習体験版とアンケート
require("./managers/SupabaseSync").start();      // 以降、ファイルが変わるたびに Supabase へ保存する（�?�機�?�を読み込んだあとに呼ぶ?�?

// Supabase への保存の状態（ファイルごとの成功・失敗・大きさ）。ADMIN_KEY（8文字以上）を、ヘッダー x-admin-key で渡した人だけが見られる
app.get("/api/sync-status", (req, res) => {
    const key = String(process.env.ADMIN_KEY || "");
    if (key.length < 8 || String(req.headers["x-admin-key"] || "") !== key) return res.status(403).json({ ok: false });
    res.set("Cache-Control", "no-store"); res.json(require("./managers/SupabaseSync").status());
});

app.get("/api/unique/claims", (req, res) => {
    res.json(UniqueWeaponManager.getAllClaims());
});

app.post("/api/unique/claim", (req, res) => {
    const { type, playerId, playerName, wins } = req.body || {};
    if (!type || !playerId || !playerName) {
        return res.status(400).json({ success: false, message: "Missing required fields" });
    }
    if (wins < 500) {
        return res.status(400).json({ success: false, message: "Quest not completed (need 500 wins)" });
    }
    const result = UniqueWeaponManager.tryClaim(type, playerId, playerName);
    if (!result.success) {
        return res.json({ success: false, claimedBy: result.claimedBy });
    }
    res.json({ success: true, claim: result.claim });
});

app.post("/api/unique/claimDebug", (req, res) => {
    const { type, playerId, playerName, wins } = req.body || {};
    if (!type || !playerId || !playerName) {
        return res.status(400).json({ success: false, message: "Missing required fields" });
    }
    if (wins < 1) {
        return res.status(400).json({ success: false, message: "Quest not completed (need 1 win)" });
    }
    const result = UniqueWeaponManager.tryClaimDebug(type, playerId, playerName);
    if (!result.success) {
        return res.json({ success: false, claimedBy: result.claimedBy });
    }
    res.json({ success: true, claim: result.claim });
});

const PORT = process.env.PORT || 3000;

// Diagnostic logging
io.on('connection', (socket) => {
    console.log(`[${new Date().toISOString()}] Socket connected - ID: ${socket.id}`);

    // Avoid logging every gameplay packet: high-frequency Socket.IO logs add I/O latency.

    socket.on('disconnect', (reason) => {
        console.log(`[${new Date().toISOString()}] Socket disconnected - ID: ${socket.id} reason: ${reason}`);
    });
});

io.on('error', (err) => {
    console.error(`[${new Date().toISOString()}] Socket.io error:`, err);
});

// Error handling
process.on('uncaughtException', (err) => {
    console.error('Uncaught Exception:', err);
    process.exit(1);
});

process.on('unhandledRejection', (reason, promise) => {
    console.error('Unhandled Rejection at:', promise, 'reason:', reason);
});

server.on('error', (err) => {
    console.error('Server error:', err);
    if (err.code === 'EADDRINUSE') {
        console.error(`Port ${PORT} is already in use`);
    }
    process.exit(1);
});

server.listen(PORT, "0.0.0.0", () => {
    console.log(`[${new Date().toISOString()}] Server Start on port ${PORT}`);
    console.log(`Environment: ${process.env.NODE_ENV || 'production'}`);
});