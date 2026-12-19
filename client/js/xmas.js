// ============================================================
// xmas.js ― クリスマスイベント「黒須　三太郎」の町側の入口（バナー・ランキング・出発）
//  ・開催期間・ランキング・報酬の配布はサーバー（server/managers/XmasEvent.js）。ここは表示と、ステージへの出発だけ
//  ・ステージ本体は stage-data.js の xmas_santa、技は boss-moves.js、袋の中身は practice.js
// ============================================================
(function () {
    'use strict';
    const BOSS = '黒須　三太郎', WEAPON = '白くて大きいプレゼント袋';
    const BTN = 'background:#4a63ff;color:#fff;border:0;border-radius:8px;padding:8px 14px;margin:4px 4px 0 0;cursor:pointer;font-weight:bold';
    const BTN_G = 'background:#2f9e5b;color:#fff;border:0;border-radius:8px;padding:10px 18px;margin:6px 6px 0 0;cursor:pointer;font-weight:bold;font-size:1rem';
    const pad2 = n => String(n).padStart(2, '0');
    const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
    const fmtT = ms => { const s = ms / 1000, m = Math.floor(s / 60); return m + ':' + (s - m * 60 < 10 ? '0' : '') + (s - m * 60).toFixed(1); };
    const fmtLeft = ms => { ms = Math.max(0, ms); const s = Math.floor(ms / 1000), d = Math.floor(s / 86400); return (d ? d + '日 ' : '') + pad2(Math.floor(s % 86400 / 3600)) + ':' + pad2(Math.floor(s % 3600 / 60)) + ':' + pad2(s % 60); };
    const dayText = ms => { const j = new Date(ms + 9 * 3600e3); return (j.getUTCMonth() + 1) + '/' + j.getUTCDate() + ' ' + j.getUTCHours() + ':' + pad2(j.getUTCMinutes()); };      // 日本時間
    function getP() { try { return typeof getPlayerData === 'function' ? getPlayerData() : null; } catch (e) { return null; } }

    let ST = null, offset = 0, banner = null, fetchedAt = 0;
    const serverNow = () => Date.now() + offset;
    async function loadStatus(force) {
        if (!force && ST && Date.now() - fetchedAt < 55000) return ST;
        try { const r = await fetch('/api/xmas/status', { cache: 'no-store' }); const j = await r.json(); if (j && j.ok) { ST = j; offset = j.now - Date.now(); fetchedAt = Date.now(); } } catch (e) { /* 接続できないときは、前の状態のまま */ }
        return ST;
    }
    const phase = () => !ST ? 'none' : serverNow() < ST.start ? 'before' : ST.open && serverNow() <= ST.end ? 'open' : serverNow() <= ST.resultAt ? 'counting' : 'result';

    function modal(title) {
        const ov = document.createElement('div');
        ov.style.cssText = 'position:fixed;inset:0;background:rgba(0,0,0,.7);z-index:100000;display:flex;align-items:center;justify-content:center;padding:10px';
        const box = document.createElement('div');
        box.style.cssText = 'background:#14243d;color:#eef;border:2px solid #ff8a9a;border-radius:12px;max-width:580px;width:100%;max-height:90vh;overflow:auto;padding:14px 16px;font-size:.92rem;line-height:1.6';
        box.innerHTML = '<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px"><b style="font-size:1.15rem">' + title + '</b><button data-x style="background:#333a5a;color:#fff;border:0;border-radius:6px;padding:3px 10px;cursor:pointer">✕</button></div><div data-body></div>';
        ov.appendChild(box); document.body.appendChild(ov);
        const close = () => ov.remove();
        box.querySelector('[data-x]').addEventListener('click', close);
        ov.addEventListener('click', e => { if (e.target === ov) close(); });
        return { ov: ov, body: box.querySelector('[data-body]'), close: close };
    }

    function rankTable(rows, meRow) {
        if (!rows.length) return '<div style="color:#9ab">まだ記録がありません。最初の挑戦者になろう！</div>';
        const tr = r => '<tr style="' + (r.me ? 'background:#3a2a4a;font-weight:bold' : '') + '"><td style="padding:2px 8px;text-align:right">' + (r.rank <= 5 ? '🏅' : '') + r.rank + '位</td><td style="padding:2px 8px">' + esc(r.name) + '<small style="color:#9ab"> ' + esc(r.id) + '</small></td><td style="padding:2px 8px;text-align:right">' + fmtT(r.ms) + '</td><td style="padding:2px 8px;color:#9ab;font-size:.8rem">' + esc(r.wname || '') + '</td></tr>';
        return '<table style="border-collapse:collapse;width:100%;font-size:.88rem">' + rows.map(tr).join('') + '</table>' +
            (meRow ? '<div style="margin-top:6px;color:#ffe08a">あなたの記録：' + meRow.rank + '位　' + fmtT(meRow.ms) + '</div>' : '');
    }

    async function show() {
        await loadStatus(true);
        const m = modal('🎄 クリスマスイベント　' + BOSS), p = getP(), ph = phase();
        const intro = '<div style="margin-bottom:6px">サンタ（？）の<b>' + BOSS + '</b>が現れた！　<b>袋を投げて</b>戦うぞ。袋が落ちると、中から<b>弾幕・手下・拾えるプレゼント・爆発する箱</b>のどれかが飛び出す。HPがとても高いので、ひたすら攻撃を当て続けよう。</div>' +
            '<div style="background:#1e3354;border-radius:8px;padding:8px 10px;margin:6px 0">⏱ <b>タイムアタック（ソロ専用）</b>：クリアタイムがランキングに載る<br>🎁 イベント終了時、<b>上位5名</b>に限定神話武器 <b style="color:#ffe08a">「' + WEAPON + '」</b> をメッセージで贈呈<br><small style="color:#9ab">通常攻撃で、敵の頭上に袋を降らせる。中からミニオン・弾幕・斬撃・継続ダメージゾーンが飛び出す</small></div>';
        let head = '';
        if (ph === 'before') head = '<div style="color:#ffd9a0">開催まで あと <b data-left>' + fmtLeft(ST.start - serverNow()) + '</b>（' + dayText(ST.start) + ' 〜 ' + dayText(ST.end) + '）</div>';
        else if (ph === 'open') head = '<div style="color:#ffb86a">開催中！　終了まで あと <b data-left>' + fmtLeft(ST.end - serverNow()) + '</b>（〜 ' + dayText(ST.end) + '）</div>';
        else if (ph === 'counting') head = '<div style="color:#ffd9a0">イベントは終了しました。ただいま集計中です（まもなく上位5名に武器が届きます）</div>';
        else head = '<div style="color:#8affb0">イベントは終了しました。結果発表です！</div>';
        m.body.innerHTML = intro + head + '<div data-rank style="margin:8px 0">ランキングを読み込み中…</div><div data-btns></div>' + '<small style="color:#9ab;display:block;margin-top:6px">※ 開催期間は日本時間。クリアタイムは、サーバーが測った戦闘開始〜クリアまでの時間で決まります。</small>';
        const btns = m.body.querySelector('[data-btns]');
        if (ph === 'open') { const b = document.createElement('button'); b.style.cssText = BTN_G; b.textContent = '🎅 ソロで挑戦！'; b.addEventListener('click', () => launch(m)); btns.appendChild(b); }
        const tick = () => { const el = m.body.querySelector('[data-left]'); if (el) el.textContent = fmtLeft((ph === 'before' ? ST.start : ST.end) - serverNow()); };
        const iv = setInterval(() => { if (!document.body.contains(m.ov)) { clearInterval(iv); return; } tick(); }, 1000);
        try {
            const r = await fetch('/api/xmas/ranking?id=' + encodeURIComponent(p ? p.id : ''), { cache: 'no-store' }), j = await r.json();
            let html = '';
            if (ph === 'result' && ST.winners && ST.winners.length) html += '<div style="margin-bottom:4px"><b>🏆 最終結果（上位5名に「' + WEAPON + '」を贈呈）</b></div>' + rankTable(ST.winners.map(w => Object.assign({}, w, { me: false })), null) + '<div style="margin:8px 0 2px"><b>全体のランキング</b></div>';
            html += '<div style="margin-bottom:4px"><b>🏅 ランキング</b>（' + j.total + '人）</div>' + rankTable(j.top || [], j.me);
            m.body.querySelector('[data-rank]').innerHTML = html;
        } catch (e) { m.body.querySelector('[data-rank]').textContent = 'ランキングを読み込めませんでした'; }
    }

    async function launch(m) {
        const p = getP(); if (!p) return;
        if (window.SBProg && SBProg.lvLocked && SBProg.lvLocked()) { alert(SBProg.lockMsg('クリスマスイベント')); return; }
        if (window.SBCost && SBCost.guard && !SBCost.guard()) return;
        let r; try { r = await (await fetch('/api/xmas/start', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id: p.id, name: p.name }) })).json(); } catch (e) { alert('サーバーに接続できません。もう一度お試しください。'); return; }
        if (!r || !r.ok) { alert((r && r.message) || '受け付けできませんでした'); loadStatus(true); return; }
        if (typeof window.cancelStudyTimer === 'function') window.cancelStudyTimer();
        try { localStorage.setItem('sbStageLaunch', JSON.stringify({ stageId: 'xmas_santa', mode: 'solo', roomId: null, diff: 0, at: Date.now(), xmasToken: r.token })); } catch (e) { alert('出発できませんでした'); return; }
        location.href = 'lesson.html';
    }

    function ensureBanner() {
        if (banner) return banner;
        banner = document.createElement('div');
        banner.style.cssText = 'position:fixed;right:8px;top:196px;z-index:9000;background:linear-gradient(135deg,#8a1d2a,#1d6a3a);color:#fff;border:2px solid #ffd0d0;border-radius:10px;padding:6px 10px;font-size:.82rem;cursor:pointer;display:none;box-shadow:0 2px 10px rgba(0,0,0,.4);max-width:70vw';
        banner.addEventListener('click', show);
        document.body.appendChild(banner); return banner;
    }
    const NKEY = 'sbXmasNotified';
    function tickBanner() {
        const b = ensureBanner(), ph = phase(), now = serverNow();
        if (ph === 'open') {
            b.style.display = 'block'; b.textContent = '🎄 クリスマス限定「' + BOSS + '」 残り ' + fmtLeft(ST.end - now);
            try { if (!localStorage.getItem(NKEY)) { localStorage.setItem(NKEY, '1'); b.animate([{ transform: 'scale(1)' }, { transform: 'scale(1.12)' }, { transform: 'scale(1)' }], { duration: 700, iterations: 4 }); } } catch (e) {}
        } else if (ph === 'before' && ST.start - now < 24 * 3600e3) { b.style.display = 'block'; b.textContent = '🎄 ' + dayText(ST.start) + ' クリスマスイベント開始！ あと ' + fmtLeft(ST.start - now); }
        else if (ph === 'counting') { b.style.display = 'block'; b.textContent = '🎄 クリスマスイベント 集計中…'; }
        else if (ph === 'result' && now - ST.resultAt < 3 * 86400e3) { b.style.display = 'block'; b.textContent = '🎄 クリスマスイベント 結果発表'; }
        else b.style.display = 'none';
    }
    async function boot() {
        await loadStatus(true);
        setInterval(() => { loadStatus(false).then(tickBanner); }, 1000);
        tickBanner();
    }
    window.SBXmas = { show: show, status: () => ST, phase: phase };
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
})();
