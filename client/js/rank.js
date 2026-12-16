// client/js/rank.js
// ============================================
// ランク戦（索敵から始まる対人戦）の画面。
//   ・ロビー：階級／役割・ガジェットの編成／ソロ・チーム・練習の受付／順位表
//   ・試合：真上から見た街マップ。敵は最初は見えない。レーダー（おおまかな反応）・目視・索敵センサーで探す
// 位置・当たり判定・視界の「正」はサーバー。ここでは自分の動きだけ予測して、すぐ反応するようにしている。
// 共通のルール（マップ生成・当たり判定）は rank-shared.js。
// ============================================
(function () {
    "use strict";
    const S = window.SBRankShared;
    if (!S) { console.warn("[rank] rank-shared.js が読み込まれていません"); return; }

    // ---------- 見た目（スタイル） ----------
    const css = document.createElement("style");
    css.textContent = `
body.sb-rank-on > *:not(#rankOv){visibility:hidden!important}
#rankOv{position:fixed;inset:0;z-index:2147483000;background:#0b0f16;color:#e8edf5;font-family:inherit;display:none;touch-action:none;-webkit-user-select:none;user-select:none}
#rankOv.on{display:block}
#rankLobby{position:absolute;inset:0;overflow-y:auto;padding:14px 14px 40px;box-sizing:border-box;max-width:760px;margin:0 auto}
#rankLobby h2{margin:0;font-size:20px}
.rk-top{display:flex;align-items:center;justify-content:space-between;margin-bottom:10px}
.rk-x{background:#1b2230;border:1px solid #2c3648;color:#cfd8e6;border-radius:10px;font-size:18px;width:40px;height:40px}
.rk-card{background:#131a26;border:1px solid #263044;border-radius:14px;padding:12px;margin-bottom:12px}
.rk-card h3{margin:0 0 8px;font-size:14px;color:#9fb0c8;font-weight:600}
.rk-me{display:flex;align-items:center;gap:12px}
.rk-tier{font-size:26px;font-weight:800;min-width:64px;text-align:center}
.rk-pts{font-size:13px;color:#9fb0c8}
.rk-roles{display:grid;grid-template-columns:1fr 1fr;gap:8px}
.rk-role,.rk-gad{background:#0f1520;border:2px solid #263044;border-radius:12px;padding:8px;text-align:left;color:#dfe7f3;cursor:pointer}
.rk-role.sel,.rk-gad.sel{border-color:#4aa3ff;background:#13243a}
.rk-role b,.rk-gad b{display:block;font-size:14px}
.rk-role span,.rk-gad span{font-size:11px;color:#9fb0c8;line-height:1.35;display:block;margin-top:2px}
.rk-gads{display:grid;grid-template-columns:1fr 1fr;gap:8px}
.rk-cost{font-size:12px;color:#9fb0c8;margin-bottom:6px}
.rk-cost.bad{color:#ff7a7a}
.rk-modes{display:grid;grid-template-columns:1fr 1fr;gap:8px}
.rk-btn{border:0;border-radius:12px;padding:13px 10px;font-size:15px;font-weight:700;color:#fff;background:linear-gradient(135deg,#3b82f6,#6366f1);cursor:pointer}
.rk-btn.sub{background:#233049}
.rk-btn.red{background:linear-gradient(135deg,#ef4444,#f97316)}
.rk-btn small{display:block;font-weight:400;font-size:11px;opacity:.85;margin-top:2px}
.rk-btn:disabled{opacity:.45}
.rk-wait{text-align:center;padding:16px 8px}
.rk-wait .big{font-size:18px;font-weight:700;margin-bottom:6px}
.rk-board{width:100%;border-collapse:collapse;font-size:13px}
.rk-board td{padding:4px 6px;border-bottom:1px solid #1d2636}
.rk-board tr.me{background:#13243a;font-weight:700}
.rk-msg{color:#ffb4b4;font-size:13px;min-height:18px;margin-top:6px}
#rankArena{position:absolute;inset:0;display:none}
#rankArena.on{display:block}
#rankCv{position:absolute;inset:0;width:100%;height:100%;display:block;background:#2b3038}
.rk-gb{position:absolute;width:62px;height:62px;border-radius:50%;border:2px solid #7fb4ff;background:rgba(20,34,56,.82);color:#fff;font-size:26px;line-height:1;display:flex;flex-direction:column;align-items:center;justify-content:center;overflow:hidden;touch-action:none}
.rk-gb small{font-size:10px;margin-top:1px;opacity:.9}
.rk-gb.on{background:rgba(60,140,255,.85);box-shadow:0 0 14px #5aa8ff}
.rk-gb i{position:absolute;left:0;right:0;bottom:0;background:rgba(0,0,0,.6);transition:none}
.rk-leave{position:absolute;left:10px;bottom:10px;background:rgba(20,26,38,.8);border:1px solid #3a475e;color:#dbe4f2;border-radius:10px;padding:7px 10px;font-size:12px}
#rankResult{position:absolute;inset:0;background:rgba(5,8,14,.82);display:none;align-items:center;justify-content:center}
#rankResult.on{display:flex}
#rankResult .box{background:#131a26;border:1px solid #2c3850;border-radius:18px;padding:22px 26px;text-align:center;min-width:260px}
#rankResult .res{font-size:34px;font-weight:900;margin-bottom:6px}
#rankResult .d{font-size:18px;margin:6px 0}
`;
    document.head.appendChild(css);

    // ---------- 画面の骨組み ----------
    const ov = document.createElement("div");
    ov.id = "rankOv";
    ov.innerHTML = `<div id="rankLobby"></div>
<div id="rankArena"><canvas id="rankCv"></canvas><button class="rk-leave" id="rkLeave">降参して出る</button><div id="rkBtns"></div>
<div id="rankResult"><div class="box"><div class="res" id="rrRes"></div><div class="d" id="rrD"></div><div id="rrS" style="font-size:13px;color:#9fb0c8;margin-bottom:12px"></div><button class="rk-btn" id="rrOk">ロビーへ戻る</button></div></div></div>`;
    document.body.appendChild(ov);
    const $ = id => document.getElementById(id);
    const lobbyEl = $("rankLobby"), arenaEl = $("rankArena"), cv = $("rankCv"), cx = cv.getContext("2d", { alpha: false });
    const mask = document.createElement("canvas"), mg = mask.getContext("2d");

    // ---------- 共通の状態 ----------
    let open = false, view = "lobby", waiting = null, msg = "", info = null, handlersSet = false;
    const SAVE = "sbRankLoadout";
    let sel = { role: "shooter", gadgets: ["dash", "sensor"] };
    try { const o = JSON.parse(localStorage.getItem(SAVE)); if (o && S.validLoadout(o.role, o.gadgets)) sel = o; } catch (e) { /* 初回 */ }
    const me = () => { try { return typeof getPlayerData === "function" ? getPlayerData() : null; } catch (e) { return null; } };
    const sock = () => (window.socket && window.socket.connected) ? window.socket : null;
    const esc = s => String(s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

    // ---------- ロビー ----------
    function gadgetCost() { return sel.gadgets.reduce((a, g) => a + S.GADGETS[g].cost, 0); }
    function renderLobby() {
        const r = info && info.rank, t = r ? S.tierOf(r.pts) : S.tierOf(1000), cost = gadgetCost(), ok = S.validLoadout(sel.role, sel.gadgets);
        let h = `<div class="rk-top"><h2>🎯 ランク戦</h2><button class="rk-x" id="rkClose">✕</button></div>`;
        h += `<div class="rk-card"><div class="rk-me"><div class="rk-tier" style="color:${t.color}">${t.name}</div><div><div style="font-weight:700;font-size:18px">${r ? r.pts : 1000} pt</div><div class="rk-pts">${r ? r.wins + "勝 " + r.losses + "敗 " + r.draws + "分" : "まだ試合がありません"}${info && info.board && info.board.me ? " ／ " + info.board.me + "位" : ""}</div></div></div></div>`;
        if (waiting) {
            h += `<div class="rk-card rk-wait"><div class="big">🔎 対戦相手を探しています…</div><div id="rkWaitT" style="font-size:22px;margin:6px 0">0:00</div><div class="rk-pts">${waiting.mode === "team" ? "チーム戦（3対3）" : "ソロ戦（1対1）"}。待つほど、ポイントの離れた相手とも当たります。<br>${waiting.mode === "team" ? 45 : 25}秒待っても集まらないときは、CPUが入った練習戦になります（ポイントは動きません）。</div><div style="margin-top:12px"><button class="rk-btn sub" id="rkCancel">やめる</button></div></div>`;
        } else {
            h += `<div class="rk-card"><h3>① 役割を選ぶ（全員おなじ体力・強さ。得意な戦い方で選ぶ）</h3><div class="rk-roles">`;
            Object.keys(S.ROLES).forEach(k => { const R = S.ROLES[k]; h += `<button class="rk-role${sel.role === k ? " sel" : ""}" data-role="${k}"><b>${R.icon} ${R.name}</b><span>${R.desc}</span></button>`; });
            h += `</div></div><div class="rk-card"><h3>② ガジェットを2つまで（コスト${S.GADGET_CAP}まで）</h3><div class="rk-cost${ok ? "" : " bad"}">コスト ${cost} / ${S.GADGET_CAP}</div><div class="rk-gads">`;
            Object.keys(S.GADGETS).forEach(k => { const G = S.GADGETS[k]; h += `<button class="rk-gad${sel.gadgets.indexOf(k) >= 0 ? " sel" : ""}" data-g="${k}"><b>${G.icon} ${G.name}　<small>コスト${G.cost}</small></b><span>${G.desc}</span></button>`; });
            h += `</div></div><div class="rk-card"><h3>③ 試合を始める</h3><div class="rk-modes"><button class="rk-btn" id="rkSolo" ${ok ? "" : "disabled"}>ソロ戦<small>1対1・ポイントが動く</small></button><button class="rk-btn red" id="rkTeam" ${ok ? "" : "disabled"}>チーム戦<small>3対3・ポイントが動く</small></button></div>
<div class="rk-modes" style="margin-top:8px"><button class="rk-btn sub" id="rkPrac" ${ok ? "" : "disabled"}>練習（1対1）<small>CPU相手・ポイントなし</small></button><button class="rk-btn sub" id="rkPracT" ${ok ? "" : "disabled"}>練習（3対3）<small>CPUの仲間と戦う</small></button></div><div class="rk-msg" id="rkMsg">${esc(msg)}</div></div>`;
        }
        h += `<div class="rk-card"><h3>順位表</h3>${boardHtml()}</div>
<div class="rk-card"><h3>あそびかた</h3><div class="rk-pts" style="line-height:1.6">・最初は敵の位置が分かりません。<b>レーダー</b>（右上の円）におおまかな反応が出るので、建物の裏を回り込んで探しましょう。<br>・攻撃すると、しばらく自分の位置がばれます。<b>バッグワーム</b>で隠れれば、レーダーにも映りません。<br>・倒されたら復活なし。時間がたつと安全地帯が狭まります。<br>・操作：<b>WASD</b>で移動／マウスで向き／<b>クリック</b>で攻撃／<b>1・2</b>でガジェット。スマホは左側で移動、右側を押したまま動かすと向きを変えて攻撃します。</div></div>`;
        lobbyEl.innerHTML = h;
        const on = (id, f) => { const e = $(id); if (e) e.onclick = f; };
        on("rkClose", close); on("rkCancel", cancelQueue);
        on("rkSolo", () => queue("queue", "solo")); on("rkTeam", () => queue("queue", "team")); on("rkPrac", () => queue("practice", "solo")); on("rkPracT", () => queue("practice", "team"));
        lobbyEl.querySelectorAll("[data-role]").forEach(b => b.onclick = () => { sel.role = b.dataset.role; saveSel(); renderLobby(); });
        lobbyEl.querySelectorAll("[data-g]").forEach(b => b.onclick = () => {
            const g = b.dataset.g, i = sel.gadgets.indexOf(g);
            if (i >= 0) sel.gadgets.splice(i, 1); else { sel.gadgets.push(g); if (sel.gadgets.length > 2) sel.gadgets.shift(); }
            saveSel(); renderLobby();
        });
    }
    function boardHtml() {
        const b = info && info.board; if (!b || !b.top.length) return `<div class="rk-pts">まだ順位表がありません。最初の1人になろう！</div>`;
        return `<table class="rk-board">${b.top.slice(0, 10).map(x => `<tr class="${x.me ? "me" : ""}"><td>${x.n}</td><td>${esc(x.name)}</td><td>${x.tier}</td><td style="text-align:right">${x.pts}</td></tr>`).join("")}</table>`;
    }
    function saveSel() { try { localStorage.setItem(SAVE, JSON.stringify(sel)); } catch (e) { /* 保存できなくても続けられる */ } }
    function refreshInfo() {
        const s = sock(), p = me(); if (!s || !p) return;
        s.emit("rank:info", { playerId: p.id }, d => { info = d; if (open && view === "lobby" && !waiting) renderLobby(); });
    }
    let waitTimer = null;
    function queue(ev, mode) {
        const s = sock(), p = me(); msg = "";
        if (!s || !p) { msg = "サーバーにつながっていません。少し待ってからもう一度どうぞ。"; return renderLobby(); }
        s.emit("rank:" + ev, { playerId: p.id, name: p.name, mode: mode, role: sel.role, gadgets: sel.gadgets }, ack => {
            if (!ack || ack.err) { msg = ({ in_match: "すでに試合中です。", bad_loadout: "編成が正しくありません。", no_player: "キャラクターが見つかりません。" })[ack && ack.err] || "開始できませんでした。"; return renderLobby(); }
            if (ev === "queue") {
                waiting = { mode: mode, since: Date.now() }; renderLobby();
                clearInterval(waitTimer); waitTimer = setInterval(() => { const e = $("rkWaitT"); if (!e || !waiting) return clearInterval(waitTimer); const sec = Math.floor((Date.now() - waiting.since) / 1000); e.textContent = Math.floor(sec / 60) + ":" + String(sec % 60).padStart(2, "0"); }, 500);
            }
        });
    }
    function cancelQueue() { const s = sock(); if (s) s.emit("rank:cancel"); waiting = null; clearInterval(waitTimer); renderLobby(); }

    function openRank() {
        open = true; window.SBRankActive = true; document.body.classList.add("sb-rank-on"); ov.classList.add("on"); showLobby(); refreshInfo(); setHandlers();
        if (window.SBSound && SBSound.stopBgm) { /* 音は変えない */ }
    }
    function close() {
        if (view === "arena") return;
        if (waiting) cancelQueue();
        open = false; window.SBRankActive = false; document.body.classList.remove("sb-rank-on"); ov.classList.remove("on");
    }
    function showLobby() { view = "lobby"; arenaEl.classList.remove("on"); lobbyEl.style.display = "block"; stopLoop(); renderLobby(); }

    // ---------- 試合 ----------
    let A = null, raf = 0, lastT = 0, keys = {}, mouse = { x: 0, y: 0, down: false }, touch = { mv: null, aim: null }, inSent = { s: "", at: 0 }, cw = 0, ch = 0, dpr = 1, zoom = 1;
    function setHandlers() {
        if (handlersSet || !window.socket) return; handlersSet = true;
        const s = window.socket;
        s.on("rank:start", d => { waiting = null; clearInterval(waitTimer); if (!open) openRank(); startArena(d); });
        s.on("rank:state", d => { if (A && d && A.id) onState(d); });
        s.on("rank:end", d => { if (A) onEnd(d); });
        s.on("disconnect", () => { if (A && !A.over) { A.over = true; showResult({ res: "lose", ranked: A.ranked, delta: 0, rank: null, sc: A.sc || [0, 0], stats: {}, forfeit: true }, "接続が切れました"); } });
    }
    function startArena(d) {
        const map = S.genMap(d.seed, d.n), players = {};
        d.players.forEach(p => players[p.id] = p);
        A = { id: d.id, mode: d.mode, ranked: d.ranked, map: map, you: d.you, team: d.team, players: players, time: d.time, gadgets: d.gadgets, role: players[d.you].role,
            pm: null, snap: null, snapAt: 0, ents: {}, ghosts: {}, projs: [], projAt: 0, blips: [], fx: [], feed: [], t: 0, sc: [0, 0], av: [0, 0], zone: null, over: false, seen: false, flash: {}, startedAt: performance.now(), me: null, cdAtk: 0, vis: null };
        view = "arena"; lobbyEl.style.display = "none"; arenaEl.classList.add("on"); $("rankResult").classList.remove("on");
        buildButtons(); resize(); lastT = performance.now(); stopLoop(); raf = requestAnimationFrame(frame);
    }
    function buildButtons() {
        const box = $("rkBtns"); box.innerHTML = "";
        A.gadgets.forEach((g, i) => {
            const b = document.createElement("div"); b.className = "rk-gb"; b.dataset.i = i; b.dataset.g = g;
            b.innerHTML = `${S.GADGETS[g].icon}<small>${i + 1}</small><i></i>`;
            const fire = e => { e.preventDefault(); e.stopPropagation(); useGadget(i); };
            b.addEventListener("pointerdown", fire); box.appendChild(b);
        });
        positionButtons();
    }
    function positionButtons() {
        const bs = $("rkBtns").children, narrow = cw < 700;
        for (let i = 0; i < bs.length; i++) { const b = bs[i]; b.style.right = (14 + i * 72) + "px"; b.style.bottom = (narrow ? 150 : 24) + "px"; }
    }
    function useGadget(i) { const s = sock(); if (s && A && !A.over) s.emit("rank:act", { g: A.gadgets[i] }); }
    function resize() {
        cw = window.innerWidth; ch = window.innerHeight;
        dpr = Math.max(1, Math.min(2, window.devicePixelRatio || 1, Math.sqrt(2000000 / (cw * ch))));
        cv.width = Math.round(cw * dpr); cv.height = Math.round(ch * dpr); mask.width = Math.ceil(cv.width / 4); mask.height = Math.ceil(cv.height / 4);      // 暗くする幕は粗くて十分（軽くなる。縁がやわらかくなる）
        zoom = Math.max(0.5, Math.min(1.4, Math.min(cw, ch) / 760));
        if (A) positionButtons();
    }
    window.addEventListener("resize", () => { if (open) resize(); });
    function stopLoop() { cancelAnimationFrame(raf); raf = 0; }

    function onState(d) {
        const m = A; m.snap = d; m.snapAt = performance.now(); m.t = d.t; m.sc = d.sc; m.av = d.av; m.zone = d.z; m.me = d.me;
        if (!m.pm) m.pm = { x: d.me.x, y: d.me.y };
        else { const e = Math.hypot(d.me.x - m.pm.x, d.me.y - m.pm.y); if (e > 90) { m.pm.x = d.me.x; m.pm.y = d.me.y; } else if (e > 45) { m.pm.x += (d.me.x - m.pm.x) * 0.06; m.pm.y += (d.me.y - m.pm.y) * 0.06; } }
        const seen = {};
        d.al.concat(d.en).forEach(e => {
            seen[e.i] = 1; const o = m.ents[e.i] || (m.ents[e.i] = { x: e.x, y: e.y, hp: e.h });
            if (e.h < o.hp) m.flash[e.i] = performance.now() + 140;
            o.tx = e.x; o.ty = e.y; o.a = e.a; o.hp = e.h; o.max = e.m; o.st = e.s; o.dead = e.d; o.enemy = !m.players[e.i] || m.players[e.i].team !== m.team; o.t = performance.now();
            if (o.enemy) m.ghosts[e.i] = { x: e.x, y: e.y, until: performance.now() + 2600 };
        });
        Object.keys(m.ents).forEach(k => { if (!seen[k]) delete m.ents[k]; });
        m.projs = d.pr.map(p => ({ x: p[0], y: p[1], vx: p[2], vy: p[3], team: p[4], big: p[5] })); m.projAt = performance.now();
        m.blips = d.bl;
        d.ev.forEach(e => {
            if (e.k === "kill") { m.feed.push({ t: performance.now() + 7000, txt: e.a + " ▶ " + e.b, mine: e.at === m.team }); if (m.feed.length > 5) m.feed.shift(); }
            else if (e.k === "left") m.feed.push({ t: performance.now() + 6000, txt: e.n + " が退出した", mine: false });
            else if (e.k === "slash") m.fx.push({ x: e.x, y: e.y, a: e.a, until: performance.now() + 160, t: e.t });
        });
        if (!d.me.al && !m.over) m.dead = true;
    }
    function onEnd(d) {
        A.over = true;
        setTimeout(() => { if (A && A.over) showResult(d); }, d.forfeit ? 0 : 1300);
    }
    function showResult(d, note) {
        const R = $("rankResult"), t = d.rank ? S.tierOf(d.rank.pts) : null;
        $("rrRes").textContent = d.res === "win" ? "🏆 勝利" : d.res === "draw" ? "🤝 引き分け" : "💀 敗北";
        $("rrRes").style.color = d.res === "win" ? "#ffd166" : d.res === "draw" ? "#cfd8e6" : "#ff8a8a";
        $("rrD").innerHTML = d.ranked && d.rank ? `${d.delta >= 0 ? "+" : ""}${d.delta} pt　→　<b>${d.rank.pts}</b> pt（<span style="color:${t.color}">${t.name}</span>）` : "練習戦（ポイントは動きません）";
        $("rrS").innerHTML = (note ? esc(note) + "<br>" : "") + (d.stats ? `撃破 ${d.stats.kills || 0} ／ 与ダメージ ${d.stats.dmg || 0}` : "");
        R.classList.add("on");
    }
    $("rrOk").onclick = () => { A = null; showLobby(); refreshInfo(); };
    $("rkLeave").onclick = () => {
        if (!A || A.over) return; if (!confirm("試合から抜けると、負けになります。よろしいですか？")) return;
        const s = sock(); if (s) s.emit("rank:leave");      // 結果（ポイント）は、すぐ rank:end で届く
    };

    // ---------- 入力 ----------
    const K = { w: "u", arrowup: "u", s: "d", arrowdown: "d", a: "l", arrowleft: "l", d: "r", arrowright: "r" };
    window.addEventListener("keydown", e => {
        if (!open || view !== "arena") return;
        const k = e.key.toLowerCase();
        if (K[k] || k === " " || k === "1" || k === "2" || k === "q" || k === "e") { e.preventDefault(); e.stopImmediatePropagation(); }
        if (K[k]) keys[K[k]] = true; if (k === " ") keys.f = true;
        if (!e.repeat) { if (k === "1" || k === "q") useGadget(0); if (k === "2" || k === "e") useGadget(1); }
    }, true);
    window.addEventListener("keyup", e => {
        if (!open) return; const k = e.key.toLowerCase();
        if (K[k]) keys[K[k]] = false; if (k === " ") keys.f = false;
    }, true);
    cv.addEventListener("pointerdown", e => {
        e.preventDefault(); try { cv.setPointerCapture(e.pointerId); } catch (x) { /* なくても動く */ }
        if (e.pointerType === "mouse") { mouse.down = true; mouse.x = e.clientX; mouse.y = e.clientY; return; }
        const side = e.clientX < cw / 2 ? "mv" : "aim";
        if (!touch[side]) touch[side] = { id: e.pointerId, ox: e.clientX, oy: e.clientY, x: e.clientX, y: e.clientY };
    });
    cv.addEventListener("pointermove", e => {
        if (e.pointerType === "mouse") { mouse.x = e.clientX; mouse.y = e.clientY; return; }
        ["mv", "aim"].forEach(s => { const t = touch[s]; if (t && t.id === e.pointerId) { t.x = e.clientX; t.y = e.clientY; } });
    });
    const up = e => { if (e.pointerType === "mouse") { mouse.down = false; return; } ["mv", "aim"].forEach(s => { if (touch[s] && touch[s].id === e.pointerId) touch[s] = null; }); };
    cv.addEventListener("pointerup", up); cv.addEventListener("pointercancel", up);
    cv.addEventListener("contextmenu", e => e.preventDefault());
    cv.addEventListener("mousemove", e => { mouse.x = e.clientX; mouse.y = e.clientY; });

    let aim = 0;
    function readInput() {
        let mx = (keys.r ? 1 : 0) - (keys.l ? 1 : 0), my = (keys.d ? 1 : 0) - (keys.u ? 1 : 0), f = !!(mouse.down || keys.f);
        if (touch.mv) { const dx = touch.mv.x - touch.mv.ox, dy = touch.mv.y - touch.mv.oy, l = Math.hypot(dx, dy), R = 56; if (l > 8) { mx = dx / Math.max(l, R) * Math.min(1, l / R); my = dy / Math.max(l, R) * Math.min(1, l / R); } }
        if (touch.aim) { const dx = touch.aim.x - touch.aim.ox, dy = touch.aim.y - touch.aim.oy; if (Math.hypot(dx, dy) > 14) { aim = Math.atan2(dy, dx); f = true; } }
        else if (touch.mv) { if (Math.hypot(mx, my) > 0.2) aim = Math.atan2(my, mx); }      // 右手が空いているときは、進む向きを向く
        else if (mouse.x || mouse.y) aim = Math.atan2(mouse.y - ch / 2, mouse.x - cw / 2);
        const l = Math.hypot(mx, my); if (l > 1) { mx /= l; my /= l; }
        return { mx: mx, my: my, f: f, a: aim };
    }
    function sendInput(inp, now) {
        const s = sock(); if (!s) return;
        const key = [inp.mx.toFixed(2), inp.my.toFixed(2), inp.f ? 1 : 0, inp.a.toFixed(2)].join();
        if (key !== inSent.s && now - inSent.at > 45 || now - inSent.at > 300) { inSent.s = key; inSent.at = now; s.emit("rank:in", { mx: +inp.mx.toFixed(3), my: +inp.my.toFixed(3), a: +inp.a.toFixed(3), f: inp.f }); }
    }

    // ---------- 描画 ----------
    const COL = { road: "#4b535f", road2: "#2b3037", bld1: "#7d8896", bld2: "#5d6979", roof1: "#a3aebc", roof2: "#8391a3", me: "#4aa3ff", mate: "#4ad1a0", foe: "#ff5a5a" };
    function frame(now) {
        raf = requestAnimationFrame(frame);
        const dt = Math.min(0.05, (now - lastT) / 1000); lastT = now;
        if (!A) return;
        const inp = A.over || A.dead ? { mx: 0, my: 0, f: false, a: aim } : readInput();
        if (!A.over) sendInput(inp, now);
        // 自分の動きの予測（サーバーと同じ式）
        if (A.pm && !A.dead && !A.over) {
            const R = S.ROLES[A.role], m = A.me || {}, sp = R.speed * (m.st ? 0.88 : 1) * (m.sh ? 0.6 : 1);
            const r = S.resolve(A.map, A.pm.x + inp.mx * sp * dt, A.pm.y + inp.my * sp * dt, S.PR); A.pm.x = r.x; A.pm.y = r.y;
        }
        // ほかの人は、届いた位置へなめらかに寄せる
        Object.keys(A.ents).forEach(k => { const o = A.ents[k]; const f = Math.min(1, dt * 14); o.x += (o.tx - o.x) * f; o.y += (o.ty - o.y) * f; });
        draw(now, inp);
    }
    function camPos() {
        if (!A.pm) return null;
        if (A.dead) { const al = Object.keys(A.ents).map(k => A.ents[k]).find(o => !o.enemy && !o.dead); if (al) return { x: al.x, y: al.y }; }
        return A.pm;
    }
    function draw(now, inp) {
        const c = cx, cam = camPos();
        c.setTransform(dpr, 0, 0, dpr, 0, 0);
        c.fillStyle = "#1a1e24"; c.fillRect(0, 0, cw, ch);
        if (!cam) { c.fillStyle = "#cfd8e6"; c.font = "16px sans-serif"; c.textAlign = "center"; c.fillText("試合を準備しています…", cw / 2, ch / 2); return; }
        const W = x => (x - cam.x) * zoom + cw / 2, H = y => (y - cam.y) * zoom + ch / 2, map = A.map;
        // 地面（道）
        c.fillStyle = COL.road; c.fillRect(W(0), H(0), map.w * zoom, map.h * zoom);
        // 安全地帯の外
        if (A.zone) {
            const z = A.zone; c.save(); c.beginPath(); c.rect(W(0), H(0), map.w * zoom, map.h * zoom); c.rect(W(z[0]), H(z[1]), z[2] * zoom, z[3] * zoom);
            c.fillStyle = "rgba(255,40,40,.22)"; c.fill("evenodd"); c.restore();
            c.strokeStyle = "rgba(255,90,90,.8)"; c.lineWidth = 2; c.strokeRect(W(z[0]), H(z[1]), z[2] * zoom, z[3] * zoom);
        }
        // 建物
        const vx0 = cam.x - cw / 2 / zoom - 20, vx1 = cam.x + cw / 2 / zoom + 20, vy0 = cam.y - ch / 2 / zoom - 20, vy1 = cam.y + ch / 2 / zoom + 20;
        const wl = map.walls.filter(w => w[0] < vx1 && w[0] + w[2] > vx0 && w[1] < vy1 && w[1] + w[3] > vy0);
        wl.forEach(w => { c.fillStyle = "rgba(0,0,0,.35)"; c.fillRect(W(w[0] + 9), H(w[1] + 9), w[2] * zoom, w[3] * zoom); });
        wl.forEach(w => {
            const x = W(w[0]), y = H(w[1]), ww = w[2] * zoom, hh = w[3] * zoom, hi = w[4] === 2;
            c.fillStyle = hi ? COL.bld2 : COL.bld1; c.fillRect(x, y, ww, hh);
            c.fillStyle = hi ? COL.roof2 : COL.roof1; c.fillRect(x + 5 * zoom, y + 5 * zoom, ww - 10 * zoom, hh - 10 * zoom);
            c.strokeStyle = "rgba(0,0,0,.25)"; c.lineWidth = 1; c.strokeRect(x + 12 * zoom, y + 12 * zoom, ww - 24 * zoom, hh - 24 * zoom);
            if (hi) { c.fillStyle = "rgba(255,255,255,.08)"; c.fillRect(x + ww * 0.3, y + hh * 0.3, ww * 0.4, hh * 0.4); }
        });
        // 弾・斬撃
        const dtp = (now - A.projAt) / 1000;
        A.projs.forEach(p => {
            const x = p.x + p.vx * dtp, y = p.y + p.vy * dtp, l = Math.hypot(p.vx, p.vy) || 1;
            c.strokeStyle = p.team === A.team ? "#9fd0ff" : "#ff9c9c"; c.lineWidth = (p.big ? 4 : 3) * zoom; c.lineCap = "round";
            c.beginPath(); c.moveTo(W(x - p.vx / l * (p.big ? 70 : 26)), H(y - p.vy / l * (p.big ? 70 : 26))); c.lineTo(W(x), H(y)); c.stroke();
        });
        A.fx = A.fx.filter(f => f.until > now);
        A.fx.forEach(f => { c.strokeStyle = f.t === A.team ? "rgba(160,215,255,.9)" : "rgba(255,150,150,.9)"; c.lineWidth = 5 * zoom; c.beginPath(); c.arc(W(f.x), H(f.y), 62 * zoom, f.a - 0.6, f.a + 0.6); c.stroke(); });
        // 最後に見えた位置（敵）
        Object.keys(A.ghosts).forEach(k => { const g = A.ghosts[k]; if (g.until < now) return delete A.ghosts[k]; if (A.ents[k]) return; c.globalAlpha = Math.min(0.5, (g.until - now) / 2600); c.strokeStyle = COL.foe; c.lineWidth = 2; c.setLineDash([4, 4]); c.beginPath(); c.arc(W(g.x), H(g.y), S.PR * zoom, 0, 6.3); c.stroke(); c.setLineDash([]); c.globalAlpha = 1; });
        // レーダーの反応
        const pulse = (now % 1200) / 1200;
        A.blips.forEach(b => { c.strokeStyle = "rgba(255,170,60," + (0.85 - pulse * 0.7) + ")"; c.lineWidth = 2.5; c.beginPath(); c.arc(W(b[0]), H(b[1]), (26 + pulse * 26) * zoom, 0, 6.3); c.stroke(); c.fillStyle = "rgba(255,170,60,.35)"; c.beginPath(); c.arc(W(b[0]), H(b[1]), 12 * zoom, 0, 6.3); c.fill(); });
        // 人
        Object.keys(A.ents).forEach(k => { const o = A.ents[k]; drawUnit(c, W(o.x), H(o.y), o, A.players[k], o.enemy ? COL.foe : COL.mate, now); });
        if (A.pm && !A.dead) drawUnit(c, W(A.pm.x), H(A.pm.y), { a: A.over ? aim : inp.a, hp: A.me ? A.me.hp : 100, max: S.ROLES[A.role].hp, st: A.me && A.me.st, sh: A.me && A.me.sh }, A.players[A.you], COL.me, now, true);
        // 視界（見えない場所を暗くする）
        drawVision(c, cam, W, H);
        drawHud(c, now, inp);
    }
    function drawUnit(c, x, y, o, pl, color, now, self) {
        const r = S.PR * zoom; c.save(); c.globalAlpha = o.st ? 0.38 : 1;
        if (o.dead) c.globalAlpha = 0.25;
        c.fillStyle = (A.flash[pl && pl.id] || 0) > now ? "#fff" : color; c.beginPath(); c.arc(x, y, r, 0, 6.3); c.fill();
        c.strokeStyle = "rgba(0,0,0,.55)"; c.lineWidth = 2; c.stroke();
        c.strokeStyle = "#fff"; c.lineWidth = 3 * zoom; c.beginPath(); c.moveTo(x, y); c.lineTo(x + Math.cos(o.a) * r * 1.9, y + Math.sin(o.a) * r * 1.9); c.stroke();
        if (o.sh) { c.strokeStyle = "rgba(120,200,255,.9)"; c.lineWidth = 3; c.beginPath(); c.arc(x, y, r + 6 * zoom, 0, 6.3); c.stroke(); }
        c.globalAlpha = 1;
        if (pl) { c.font = Math.max(10, 11 * zoom) + "px sans-serif"; c.textAlign = "center"; c.fillStyle = "#fff"; c.strokeStyle = "rgba(0,0,0,.7)"; c.lineWidth = 3; const t = S.ROLES[pl.role].icon + (self ? "" : " " + pl.name); c.strokeText(t, x, y - r - 12 * zoom); c.fillText(t, x, y - r - 12 * zoom); }
        if (!self && o.max) { const bw = 34 * zoom; c.fillStyle = "rgba(0,0,0,.6)"; c.fillRect(x - bw / 2, y - r - 8 * zoom, bw, 4 * zoom); c.fillStyle = color; c.fillRect(x - bw / 2, y - r - 8 * zoom, bw * Math.max(0, o.hp / o.max), 4 * zoom); }
        c.restore();
    }
    // 視界：自分と味方から見える範囲だけ明るくし、それ以外を暗くする（建物が視線をさえぎる）
    function visPoly(x, y, R) {
        const pts = [], n = 150;
        for (let i = 0; i < n; i++) { const a = i / n * 6.2832, x2 = x + Math.cos(a) * R, y2 = y + Math.sin(a) * R, t = S.firstHit(A.map, x, y, x2, y2); pts.push([x + (x2 - x) * t, y + (y2 - y) * t]); }
        return pts;
    }
    function drawVision(c, cam, W, H) {
        mg.setTransform(dpr / 4, 0, 0, dpr / 4, 0, 0); mg.globalCompositeOperation = "source-over"; mg.clearRect(0, 0, cw, ch);
        mg.fillStyle = "rgba(4,8,14,.58)"; mg.fillRect(0, 0, cw, ch); mg.globalCompositeOperation = "destination-out"; mg.fillStyle = "#000";
        const src = [];
        if (A.pm && !A.dead) src.push({ x: A.pm.x, y: A.pm.y, R: S.ROLES[A.role].sight });
        Object.keys(A.ents).forEach(k => { const o = A.ents[k]; if (!o.enemy && !o.dead) src.push({ x: o.x, y: o.y, R: S.ROLES[(A.players[k] || {}).role || "shooter"].sight }); });
        src.forEach(s => {
            const poly = visPoly(s.x, s.y, s.R); mg.beginPath(); poly.forEach((p, i) => i ? mg.lineTo(W(p[0]), H(p[1])) : mg.moveTo(W(p[0]), H(p[1]))); mg.closePath(); mg.fill();
        });
        c.setTransform(1, 0, 0, 1, 0, 0); c.imageSmoothingEnabled = true; c.drawImage(mask, 0, 0, mask.width, mask.height, 0, 0, cv.width, cv.height); c.setTransform(dpr, 0, 0, dpr, 0, 0);
    }
    function drawHud(c, now, inp) {
        const m = A.me || { hp: 0, en: 0, cd: [0, []] }, R = S.ROLES[A.role], pad = 12;
        // 上：時間とスコア
        const left = Math.max(0, A.time - A.t), mm = Math.floor(left / 60), ss = Math.floor(left % 60);
        c.textAlign = "center"; c.font = "bold 20px sans-serif"; c.fillStyle = "#fff"; c.strokeStyle = "rgba(0,0,0,.7)"; c.lineWidth = 4;
        const head = mm + ":" + String(ss).padStart(2, "0"); c.strokeText(head, cw / 2, 28); c.fillText(head, cw / 2, 28);
        const narrow = cw < 560; c.font = "bold " + (narrow ? 13 : 14) + "px sans-serif";
        const sc = narrow ? "味方 " + A.sc[A.team] + " － " + A.sc[1 - A.team] + " 敵（撃破）" : "味方 " + A.sc[A.team] + "撃破（生存" + A.av[A.team] + "）  －  敵 " + A.sc[1 - A.team] + "撃破（生存" + A.av[1 - A.team] + "）";
        c.strokeText(sc, cw / 2, 48); c.fillText(sc, cw / 2, 48);
        if (narrow) { const s2 = "生存 " + A.av[A.team] + " － " + A.av[1 - A.team]; c.strokeText(s2, cw / 2, 66); c.fillText(s2, cw / 2, 66); }
        // 左上：体力とトリオン
        const bw = Math.min(190, cw * 0.4), bx = pad, by = narrow ? 80 : 62;
        c.textAlign = "left"; c.font = "bold 12px sans-serif";
        c.fillStyle = "rgba(0,0,0,.55)"; c.fillRect(bx, by, bw, 12); c.fillStyle = "#4ade80"; c.fillRect(bx, by, bw * Math.max(0, m.hp / R.hp), 12);
        c.fillStyle = "#fff"; c.fillText("HP " + m.hp, bx + 4, by + 10);
        c.fillStyle = "rgba(0,0,0,.55)"; c.fillRect(bx, by + 16, bw, 10); c.fillStyle = m.en < R.cost ? "#f87171" : "#60a5fa"; c.fillRect(bx, by + 16, bw * Math.max(0, m.en / S.ENERGY_MAX), 10);
        c.fillStyle = "#fff"; c.fillText("トリオン " + m.en, bx + 4, by + 25);
        c.fillStyle = "rgba(255,255,255,.85)"; c.fillText(R.icon + " " + R.name + (m.rv ? "　⚠位置がばれている" : "") + (m.st ? "　👻隠密中" : "") + (m.sn ? "　📡探知中" : ""), bx, by + 42);
        // 撃破ログ
        A.feed = A.feed.filter(f => f.t > now); c.font = "12px sans-serif";
        A.feed.forEach((f, i) => { c.fillStyle = f.mine ? "#9fe0ff" : "#ffb0b0"; c.strokeText(f.txt, bx, by + 62 + i * 16); c.fillText(f.txt, bx, by + 62 + i * 16); });
        // ガジェットのクールタイム
        const bs = $("rkBtns").children;
        for (let i = 0; i < bs.length; i++) {
            const cd = (m.cd && m.cd[1] && m.cd[1][i]) || 0, g = A.gadgets[i], total = g === "sensor" ? 12 : g === "dash" ? 4.5 : g === "shield" ? 6 : 1;
            bs[i].lastChild.style.height = Math.min(100, cd / total * 100) + "%";
            bs[i].classList.toggle("on", (g === "bagworm" && !!m.st) || (g === "shield" && !!m.sh) || (g === "sensor" && !!m.sn));
        }
        // 右上：レーダー
        const rr = Math.min(70, Math.min(cw, ch) * 0.13), rx = cw - rr - 12, ry = rr + 44;
        c.fillStyle = "rgba(8,16,26,.7)"; c.beginPath(); c.arc(rx, ry, rr, 0, 6.3); c.fill(); c.strokeStyle = "rgba(120,200,255,.5)"; c.lineWidth = 1.5; c.stroke();
        c.beginPath(); c.arc(rx, ry, rr / 2, 0, 6.3); c.stroke();
        c.save(); c.beginPath(); c.arc(rx, ry, rr, 0, 6.3); c.clip();
        const cm = camPos(), k = rr / S.RADAR_R;
        c.fillStyle = "rgba(255,170,60,.95)"; A.blips.forEach(b => { c.beginPath(); c.arc(rx + (b[0] - cm.x) * k, ry + (b[1] - cm.y) * k, 4, 0, 6.3); c.fill(); });
        Object.keys(A.ents).forEach(id => { const o = A.ents[id]; c.fillStyle = o.enemy ? COL.foe : COL.mate; c.beginPath(); c.arc(rx + (o.x - cm.x) * k, ry + (o.y - cm.y) * k, 3.5, 0, 6.3); c.fill(); });
        c.fillStyle = COL.me; c.beginPath(); c.arc(rx, ry, 4, 0, 6.3); c.fill();
        if (A.zone) { c.strokeStyle = "rgba(255,90,90,.9)"; c.lineWidth = 1.5; c.strokeRect(rx + (A.zone[0] - cm.x) * k, ry + (A.zone[1] - cm.y) * k, A.zone[2] * k, A.zone[3] * k); }
        c.restore();
        c.textAlign = "center"; c.font = "10px sans-serif"; c.fillStyle = "rgba(255,255,255,.8)"; c.fillText("レーダー", rx, ry + rr + 12);
        // スタート直後の案内
        if (A.t < 4 && !A.over) { c.font = "bold 22px sans-serif"; c.fillStyle = "#fff"; c.strokeText("索敵開始！ 敵の位置は分からない", cw / 2, ch * 0.28); c.fillText("索敵開始！ 敵の位置は分からない", cw / 2, ch * 0.28); }
        if (A.dead && !A.over) { c.font = "bold 18px sans-serif"; c.fillStyle = "#ffb0b0"; c.strokeText("撃破された… 味方の視界を観戦中", cw / 2, ch * 0.2); c.fillText("撃破された… 味方の視界を観戦中", cw / 2, ch * 0.2); }
        // スマホの操作の目印
        ["mv", "aim"].forEach(sd => { const t = touch[sd]; if (!t) return; c.strokeStyle = "rgba(255,255,255,.45)"; c.lineWidth = 2; c.beginPath(); c.arc(t.ox, t.oy, 50, 0, 6.3); c.stroke(); c.fillStyle = sd === "aim" ? "rgba(255,120,120,.5)" : "rgba(255,255,255,.4)"; const dx = t.x - t.ox, dy = t.y - t.oy, l = Math.min(50, Math.hypot(dx, dy)), a = Math.atan2(dy, dx); c.beginPath(); c.arc(t.ox + Math.cos(a) * l, t.oy + Math.sin(a) * l, 22, 0, 6.3); c.fill(); });
    }

    // ---------- 入口 ----------
    window.SBRank = { open: openRank, close: close, _dbg: () => A };
    function addMenuButton() {
        const menu = document.getElementById("toolMoreMenu"); if (!menu || document.getElementById("rankBtn")) return;
        const b = document.createElement("button"); b.type = "button"; b.id = "rankBtn"; b.className = "share-menu-btn"; b.setAttribute("aria-label", "ランク戦");
        b.innerHTML = '<span>🎯</span><span class="tool-more-label">ランク戦</span>'; b.onclick = () => { menu.hidden = true; openRank(); };
        const ref = document.getElementById("pvpBtn"); if (ref && ref.nextSibling) menu.insertBefore(b, ref.nextSibling); else menu.appendChild(b);
    }
    if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", addMenuButton); else addMenuButton();
    setTimeout(setHandlers, 1500); setTimeout(setHandlers, 5000);
})();
