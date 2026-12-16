// client/js/rank.js
// ============================================
// ランク戦の入口（ロビー）。階級とポイント、順位表、1v1／3v3の受付。
//   試合そのものは、これまでの対人戦と同じ画面（lesson.html の practice.js）で行う。
//   装備・スキル・武器の見た目・職業など、今までの対人戦と同じものがそのまま反映される。
//   ランク戦ならではの部分：街マップ（建物が並ぶ）・最初は敵が見えない（レーダーと目視で索敵）・ポイントの近い人と当たる・勝敗でポイントが動く
// ============================================
(function () {
    "use strict";
    const S = window.SBRankShared;
    if (!S) { console.warn("[rank] rank-shared.js が読み込まれていません"); return; }
    const MIN_LV = 50;      // 対人戦と同じ。Lv50から

    const css = document.createElement("style");
    css.textContent = `
#rankOv{position:fixed;inset:0;z-index:20000;background:rgba(6,9,14,.94);color:#e8edf5;display:none;overflow-y:auto}
#rankOv.on{display:block}
#rankBox{max-width:620px;margin:0 auto;padding:14px 14px 40px;box-sizing:border-box}
.rk-top{display:flex;align-items:center;justify-content:space-between;margin-bottom:10px}
.rk-top h2{margin:0;font-size:20px}
.rk-x{background:#1b2230;border:1px solid #2c3648;color:#cfd8e6;border-radius:10px;font-size:18px;width:40px;height:40px}
.rk-card{background:#131a26;border:1px solid #263044;border-radius:14px;padding:12px;margin-bottom:12px}
.rk-card h3{margin:0 0 8px;font-size:14px;color:#9fb0c8;font-weight:600}
.rk-me{display:flex;align-items:center;gap:12px}
.rk-tier{font-size:26px;font-weight:800;min-width:64px;text-align:center}
.rk-pts{font-size:13px;color:#9fb0c8;line-height:1.6}
.rk-modes{display:grid;grid-template-columns:1fr 1fr;gap:8px}
.rk-btn{border:0;border-radius:12px;padding:14px 10px;font-size:16px;font-weight:700;color:#fff;background:linear-gradient(135deg,#3b82f6,#6366f1);cursor:pointer}
.rk-btn.red{background:linear-gradient(135deg,#ef4444,#f97316)}
.rk-btn small{display:block;font-weight:400;font-size:11px;opacity:.9;margin-top:3px}
.rk-board{width:100%;border-collapse:collapse;font-size:13px}
.rk-board td{padding:4px 6px;border-bottom:1px solid #1d2636}
.rk-board tr.me{background:#13243a;font-weight:700}
.rk-msg{color:#ffb4b4;font-size:13px;min-height:18px;margin-top:8px}
`;
    document.head.appendChild(css);

    const ov = document.createElement("div");
    ov.id = "rankOv"; ov.innerHTML = '<div id="rankBox"></div>';
    document.body.appendChild(ov);
    const box = document.getElementById("rankBox");
    let info = null, msg = "";
    const me = () => { try { return typeof getPlayerData === "function" ? getPlayerData() : null; } catch (e) { return null; } };
    const sock = () => (window.socket && window.socket.connected) ? window.socket : null;
    const esc = s => String(s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
    const lvOf = p => { try { return p ? (p.level || (typeof calcLevel === "function" ? calcLevel(p) : 1)) : 1; } catch (e) { return 1; } };

    function render() {
        const r = info && info.rank, t = S.tierOf(r ? r.pts : 1000), b = info && info.board;
        let h = '<div class="rk-top"><h2>🎯 ランク戦</h2><button class="rk-x" id="rkClose">✕</button></div>';
        h += '<div class="rk-card"><div class="rk-me"><div class="rk-tier" style="color:' + t.color + '">' + t.name + '</div><div><div style="font-weight:700;font-size:18px">' + (r ? r.pts : 1000) + ' pt</div><div class="rk-pts">' +
            (r && (r.wins + r.losses + r.draws) ? r.wins + "勝 " + r.losses + "敗 " + r.draws + "分" : "まだ試合がありません") + (b && b.me ? " ／ " + b.me + "位" : "") + '</div></div></div></div>';
        h += '<div class="rk-card"><h3>試合を始める（ポイントの近い人と、自動で組まれます）</h3><div class="rk-modes"><button class="rk-btn" id="rkSolo">1対1<small>ソロ戦</small></button><button class="rk-btn red" id="rkTeam">3対3<small>チーム戦</small></button></div><div class="rk-msg" id="rkMsg">' + esc(msg) + '</div></div>';
        h += '<div class="rk-card"><h3>順位表</h3>' + (b && b.top.length ? '<table class="rk-board">' + b.top.slice(0, 10).map(x => '<tr class="' + (x.me ? "me" : "") + '"><td>' + x.n + '</td><td>' + esc(x.name) + '</td><td>' + x.tier + '</td><td style="text-align:right">' + x.pts + '</td></tr>').join("") + '</table>' : '<div class="rk-pts">まだ順位表がありません。最初の1人になろう！</div>') + '</div>';
        h += '<div class="rk-card"><h3>あそびかた</h3><div class="rk-pts">' +
            '・いつもの対人戦と同じ戦い方です。<b>装備・スキル・武器・職業</b>がそのまま使えます。<br>' +
            '・戦場は<b>建物が並ぶ街</b>。最初は敵が見えません。<b>レーダー</b>（右上の円）の反応と、建物の陰を回り込んで探しましょう。<br>' +
            '・攻撃すると、しばらく自分の位置がばれます。<b>Eキー</b>（スマホは📡ボタン）の索敵パルスで、まわりの敵がはっきり見えます。<br>' +
            '・<b>Space</b>（スマホは⤴ボタン）でジャンプ。空中から攻撃すると、近接は叩きつけ、遠距離はバックしながら撃ちます。跳んでいる間は、近接攻撃に当たりません。<br>' +
            '・クイズに正解するとエネルギーがたまります。攻撃・ジャンプ・パルスでエネルギーを使います。<br>' +
            '・勝つとポイントが増え、負けると減ります。人数がそろわないと、CPU相手の練習戦（ポイントなし）になります。試合の途中で抜けると負けです。<br>' +
            '・Lv' + MIN_LV + 'から参加できます。</div></div>';
        box.innerHTML = h;
        document.getElementById("rkClose").onclick = close;
        document.getElementById("rkSolo").onclick = () => launch("pvp_rank_1v1");
        document.getElementById("rkTeam").onclick = () => launch("pvp_rank_3v3");
    }
    function launch(stageId) {
        const p = me();
        if (!p) { msg = "キャラクターが見つかりません。"; return render(); }
        if (lvOf(p) < MIN_LV) { msg = "ランク戦は Lv" + MIN_LV + " から参加できます（いまは Lv" + lvOf(p) + "）。"; return render(); }
        try { localStorage.setItem("sbStageLaunch", JSON.stringify({ stageId: stageId, mode: "quick", roomId: null, diff: 0, at: Date.now() })); } catch (e) { /* 保存できないとき */ }
        location.href = "lesson.html";
    }
    function refresh() {
        const s = sock(), p = me(); if (!s || !p) return;
        s.emit("rank:info", { playerId: p.id }, d => { info = d; render(); });
    }
    function open() { msg = ""; ov.classList.add("on"); render(); refresh(); }
    function close() { ov.classList.remove("on"); }
    window.SBRank = { open: open, close: close };

    function addMenuButton() {
        const menu = document.getElementById("toolMoreMenu"); if (!menu || document.getElementById("rankBtn")) return;
        const b = document.createElement("button"); b.type = "button"; b.id = "rankBtn"; b.className = "share-menu-btn"; b.setAttribute("aria-label", "ランク戦");
        b.innerHTML = '<span>🎯</span><span class="tool-more-label">ランク戦</span>'; b.onclick = () => { menu.hidden = true; open(); };
        const ref = document.getElementById("pvpBtn"); if (ref && ref.nextSibling) menu.insertBefore(b, ref.nextSibling); else menu.appendChild(b);
    }
    if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", addMenuButton); else addMenuButton();
})();
