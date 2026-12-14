// ============================================================
//  fullscreen.js ― 全画面表示（Safari 対応）
// ------------------------------------------------------------
//  ・Android / PC：Fullscreen API で、ほんとうの全画面にする
//  ・iPad Safari：webkit 版の Fullscreen API を使う
//  ・iPhone Safari：Fullscreen API が、ページには使えない（Apple の仕様）。かわりに、
//      ①「ホーム画面に追加」して、そのアイコンから開くと、アドレスバーのない全画面（スタンドアロン）になる
//      ②そのやり方を、画面で案内する（SBFullscreen.enter() が、使えないときに自動で出す）
//    ※ホーム画面から開いたとき（isStandalone）は、すでに全画面なので、何もしない
//  ・使い方：SBFullscreen.enter() / exit() / toggle()、SBFullscreen.addMenuButton(親の要素)、SBFullscreen.maybeHintIOS()
// ============================================================
(function (global) {
    'use strict';
    const ua = navigator.userAgent || '';
    const isIOS = /iPad|iPhone|iPod/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);      // iPadOS は、Macのふりをする
    const isSafari = /Safari/.test(ua) && !/CriOS|FxiOS|EdgiOS|OPiOS|Chrome|Android/.test(ua);
    const root = document.documentElement;
    const reqFn = root.requestFullscreen || root.webkitRequestFullscreen || root.webkitRequestFullScreen || root.mozRequestFullScreen || root.msRequestFullscreen;
    const exitFn = document.exitFullscreen || document.webkitExitFullscreen || document.webkitCancelFullScreen || document.mozCancelFullScreen || document.msExitFullscreen;
    const fsEl = () => document.fullscreenElement || document.webkitFullscreenElement || document.mozFullScreenElement || document.msFullscreenElement || null;
    const isStandalone = () => { try { return !!navigator.standalone || matchMedia('(display-mode: standalone)').matches || matchMedia('(display-mode: fullscreen)').matches; } catch (e) { return false; } };
    const canApi = () => !!reqFn;      // iPhone の Safari では、undefined になる
    const isFull = () => !!fsEl() || isStandalone();

    function enter() {
        if (isStandalone()) return Promise.resolve(true);
        if (canApi()) {
            try {
                const p = reqFn.call(root, { navigationUI: 'hide' });
                return (p && p.then ? p : Promise.resolve()).then(() => true, () => { showGuide(); return false; });
            } catch (e) { /* 下の案内へ */ }
        }
        showGuide(); return Promise.resolve(false);
    }
    function exit() { try { if (fsEl() && exitFn) exitFn.call(document); } catch (e) { /* 無視 */ } }
    function toggle() { return fsEl() ? (exit(), Promise.resolve(false)) : enter(); }

    // ---------- 案内の窓 ----------
    function showGuide() {
        if (document.getElementById('sbFsGuide')) return;
        const ov = document.createElement('div'); ov.id = 'sbFsGuide';
        ov.style.cssText = 'position:fixed;inset:0;z-index:100003;background:rgba(0,0,0,.72);display:flex;align-items:center;justify-content:center;padding:max(12px,env(safe-area-inset-top)) max(12px,env(safe-area-inset-right)) max(12px,env(safe-area-inset-bottom)) max(12px,env(safe-area-inset-left))';
        const box = document.createElement('div');
        box.style.cssText = 'background:#1d2233;color:#eef;border:2px solid #6c8cff;border-radius:14px;max-width:420px;width:100%;max-height:100%;overflow:auto;padding:16px 18px;font-size:.92rem;line-height:1.65;box-sizing:border-box';
        const steps = isIOS
            ? '<ol style="margin:8px 0 10px 1.2em;padding:0"><li>画面の下（iPadは上）の <b>共有ボタン</b>（□に↑のマーク）をタップ</li><li><b>「ホーム画面に追加」</b>を選ぶ</li><li>ホーム画面にできた <b>School Battle のアイコン</b>から開く</li></ol><div style="color:#aeb9d9;font-size:.82rem">アドレスバーがなくなって、全画面で遊べます。' + (isSafari ? '' : '（iPhoneでは、Safariで開いてから追加してください）') + '</div>'
            : '<div style="margin:8px 0 10px">お使いのブラウザでは、このボタンからの全画面表示が使えません。ブラウザのメニューから「ホーム画面に追加」または「アプリをインストール」を選ぶと、全画面で遊べます。</div>';
        box.innerHTML = '<div style="font-size:1.1rem;font-weight:bold">⛶ 全画面で遊ぶには</div>' + steps +
            '<div style="display:flex;gap:8px;justify-content:flex-end;margin-top:10px"><button type="button" data-a="never" style="background:none;color:#9fb3d9;border:1px solid #44495a;border-radius:8px;padding:7px 12px">今後は出さない</button><button type="button" data-a="close" style="background:#3a6ee8;color:#fff;border:0;border-radius:8px;padding:8px 18px;font-weight:bold">とじる</button></div>';
        ov.appendChild(box); document.body.appendChild(ov);
        const close = () => ov.remove();
        ov.addEventListener('click', (e) => { if (e.target === ov) close(); });
        box.addEventListener('click', (e) => { const a = e.target && e.target.dataset && e.target.dataset.a; if (a === 'never') { try { localStorage.setItem('sbFsHintNever', '1'); } catch (er) { /* 無視 */ } close(); } else if (a === 'close') close(); });
    }

    // ---------- iPhone / iPad の Safari で、最初に1回だけ、そっと案内する ----------
    function maybeHintIOS() {
        try {
            if (!isIOS || isStandalone() || localStorage.getItem('sbFsHintNever') === '1') return;
            const last = +localStorage.getItem('sbFsHintAt') || 0; if (Date.now() - last < 7 * 86400000) return;      // 7日に1回まで
            localStorage.setItem('sbFsHintAt', String(Date.now()));
        } catch (e) { return; }
        const b = document.createElement('div');
        b.style.cssText = 'position:fixed;left:50%;transform:translateX(-50%);bottom:max(12px,env(safe-area-inset-bottom));z-index:100001;background:rgba(29,34,51,.96);color:#fff;border:1px solid #6c8cff;border-radius:12px;padding:9px 12px;font-size:.82rem;display:flex;gap:10px;align-items:center;max-width:calc(100% - 24px);box-sizing:border-box';
        b.innerHTML = '<span>⛶ 「ホーム画面に追加」すると、全画面で遊べます</span><button type="button" data-a="how" style="background:#3a6ee8;color:#fff;border:0;border-radius:8px;padding:6px 10px;white-space:nowrap">やり方</button><button type="button" data-a="x" aria-label="閉じる" style="background:none;color:#9fb3d9;border:0;font-size:1rem;padding:2px 6px">✕</button>';
        document.body.appendChild(b);
        b.addEventListener('click', (e) => { const a = e.target && e.target.dataset && e.target.dataset.a; if (a === 'how') { b.remove(); showGuide(); } else if (a === 'x') b.remove(); });
        setTimeout(() => { if (b.parentNode) b.remove(); }, 15000);
    }

    // メニューに「全画面」ボタンを足す（親は、ボタンが並んでいる要素）。全画面のとき・ホーム画面から開いたときは出さない
    function addMenuButton(parent, className) {
        if (!parent || parent.querySelector('[data-sb-fs]') || isStandalone()) return null;
        const b = document.createElement('button'); b.type = 'button'; b.className = className || 'share-menu-btn'; b.setAttribute('data-sb-fs', '1'); b.setAttribute('aria-label', '全画面');
        b.innerHTML = '<span>⛶</span><span class="tool-more-label">全画面</span>';
        b.addEventListener('click', (e) => { e.preventDefault(); e.stopPropagation(); toggle(); });
        parent.appendChild(b); return b;
    }
    const sync = () => { document.documentElement.classList.toggle('sb-fullscreen', isFull()); };
    ['fullscreenchange', 'webkitfullscreenchange'].forEach(ev => document.addEventListener(ev, sync));
    sync();

    global.SBFullscreen = { enter: enter, exit: exit, toggle: toggle, isFull: isFull, isStandalone: isStandalone, canApi: canApi, isIOS: isIOS, showGuide: showGuide, maybeHintIOS: maybeHintIOS, addMenuButton: addMenuButton };
})(window);
