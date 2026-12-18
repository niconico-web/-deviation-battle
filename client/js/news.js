// news.js ― サイトに入ったときの「お知らせ」画面と、管理者パネルの投稿欄
(function () {
    'use strict';
    const SEEN = 'sb_news_seen', HIDE = 'sb_news_hide_day';
    const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
    const read = (k) => { try { return localStorage.getItem(k); } catch (e) { return null; } };
    const write = (k, v) => { try { localStorage.setItem(k, v); } catch (e) { /* 保存できなくても表示はする */ } };
    const today = () => { const d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
    const md = (s) => { const p = s.split('-'); return +p[1] + '/' + +p[2]; };
    const LABEL = { update: 'アップデート', event: 'イベント', info: 'お知らせ' };
    const COLOR = { update: '#4a63ff', event: '#d9731a', info: '#5b6380' };
    const BTN = 'border:0;border-radius:8px;padding:8px 14px;cursor:pointer;font-weight:bold;color:#fff;';
    const INP = 'background:#0f1426;color:#fff;border:1px solid #5a6aa8;border-radius:6px;padding:6px 8px;width:100%;box-sizing:border-box;margin-top:6px;';

    async function load() {
        try { const r = await fetch('/api/news', { cache: 'no-store' }); const j = await r.json(); return Array.isArray(j.items) ? j.items : null; }
        catch (e) { return null; }
    }
    const seenMap = () => { try { return JSON.parse(read(SEEN)) || {}; } catch (e) { return {}; } };
    const isNew = (n, seen) => seen[n.id] !== n.updated;

    function period(n) {
        if (n.type !== 'event' || (!n.start && !n.end)) return '';
        const t = today();
        const state = n.start && t < n.start ? 'もうすぐ開催' : (n.end && t > n.end ? '終了しました' : '開催中');
        return '<div style="margin-top:4px;color:#ffd84a;font-weight:bold">' + state + '　' + (n.start ? md(n.start) : '') + '〜' + (n.end ? md(n.end) : '') + '</div>';
    }

    function show(items) {
        if (document.getElementById('sbNews')) return;
        const seen = seenMap();
        const ov = document.createElement('div'); ov.id = 'sbNews';
        ov.style.cssText = 'position:fixed;inset:0;z-index:90000;background:rgba(0,0,0,.7);display:flex;align-items:center;justify-content:center;padding:12px';
        ov.innerHTML = '<div role="dialog" aria-modal="true" aria-label="お知らせ" style="background:#1b2036;color:#eef;border:2px solid #7a8cff;border-radius:14px;width:100%;max-width:520px;max-height:88vh;display:flex;flex-direction:column;padding:14px 16px">' +
            '<b style="font-size:1.2rem">📢 お知らせ</b>' +
            '<div data-tabs style="display:flex;gap:6px;margin:10px 0;flex-wrap:wrap"></div>' +
            '<div data-list style="overflow:auto;flex:1;min-height:0;line-height:1.65"></div>' +
            '<label style="display:flex;gap:6px;align-items:center;margin:10px 0;font-size:.85rem;color:#aab"><input type="checkbox" data-hide' + (read(HIDE) === today() ? ' checked' : '') + '>今日は自動で表示しない（新しいお知らせは表示）</label>' +
            '<button type="button" data-close style="' + BTN + 'background:#4a63ff">閉じる</button></div>';
        document.body.appendChild(ov);
        const box = ov.querySelector('[data-list]'), tabs = ov.querySelector('[data-tabs]');
        function render(type) {
            const rows = items.filter((n) => type === 'all' || n.type === type);
            box.innerHTML = rows.length ? rows.map((n) =>
                '<article style="padding:10px 0;border-top:1px solid #3a4470">' +
                '<span style="background:' + (COLOR[n.type] || COLOR.info) + ';border-radius:5px;padding:1px 8px;font-size:.75rem">' + (LABEL[n.type] || LABEL.info) + '</span> ' +
                '<small style="color:#aab">' + new Date(n.date).toLocaleDateString('ja-JP') + '</small>' + (isNew(n, seen) ? ' <small style="color:#ff8a8a;font-weight:bold">NEW</small>' : '') +
                '<div style="font-weight:bold;margin-top:4px">' + esc(n.title) + '</div>' + period(n) +
                '<div style="white-space:pre-wrap;overflow-wrap:anywhere;font-size:.92rem">' + esc(n.body) + '</div></article>').join('')
                : '<p style="color:#aab">いまはお知らせがありません。</p>';
            box.scrollTop = 0;
            tabs.querySelectorAll('button').forEach((b) => { const on = b.dataset.t === type; b.style.background = on ? '#4a63ff' : '#333a5a'; b.setAttribute('aria-pressed', on); });
        }
        [['all', 'すべて'], ['update', 'アップデート'], ['event', 'イベント']].forEach((t) => {
            const b = document.createElement('button'); b.type = 'button'; b.dataset.t = t[0]; b.textContent = t[1];
            b.style.cssText = BTN + 'padding:4px 10px;font-size:.85rem'; b.addEventListener('click', () => render(t[0])); tabs.appendChild(b);
        });
        render('all');
        const onKey = (e) => { if (e.key === 'Escape') close(); };
        function close() {
            const m = {}; items.forEach((n) => { m[n.id] = n.updated; }); write(SEEN, JSON.stringify(m));
            write(HIDE, ov.querySelector('[data-hide]').checked ? today() : '');
            document.removeEventListener('keydown', onKey); ov.remove();
        }
        ov.querySelector('[data-close]').addEventListener('click', close);
        ov.addEventListener('click', (e) => { if (e.target === ov) close(); });
        document.addEventListener('keydown', onKey);
    }

    // ---------- 起動時：ログインボーナスやチュートリアルが閉じてから出す ----------
    const busy = () => !!document.querySelector('.modal.show') ||
        ['tutorial-overlay', 'sbAdminPanel'].some((id) => { const el = document.getElementById(id); return el && getComputedStyle(el).display !== 'none'; });
    async function auto() {
        if (!read('player')) return;      // はじめての人には、キャラ作成を優先して出さない
        const items = await load(); if (!items || !items.length) return;
        const seen = seenMap();
        if (read(HIDE) === today() && !items.some((n) => isNew(n, seen))) return;
        let n = 0; const wait = setInterval(() => {
            if (!busy()) { clearInterval(wait); show(items); } else if (++n > 240) clearInterval(wait);
        }, 500);
    }
    window.addEventListener('load', () => setTimeout(auto, 800));
    document.addEventListener('click', async (e) => {
        if (e.target.closest && e.target.closest('#newsBtn')) show((await load()) || []);
    });

    // ---------- 管理者パネルの投稿欄 ----------
    function mount(root, call, setMsg, why) {
        root.innerHTML = '<b>📢 お知らせの投稿</b>' +
            '<select data-type style="' + INP + '"><option value="update">アップデート</option><option value="event">イベント</option><option value="info">お知らせ</option></select>' +
            '<input data-title maxlength="60" placeholder="タイトル" style="' + INP + '">' +
            '<textarea data-text maxlength="2000" rows="4" placeholder="本文" style="' + INP + '"></textarea>' +
            '<div data-period style="display:none;font-size:.85rem">開始日<input type="date" data-start style="' + INP + '">終了日<input type="date" data-end style="' + INP + '"></div>' +
            '<div style="margin-top:8px"><button type="button" data-post style="' + BTN + 'background:#4a63ff">投稿する</button> <button type="button" data-reset style="' + BTN + 'background:#555c7a;display:none">編集をやめる</button></div>' +
            '<div data-posts style="margin-top:8px"></div>';
        const q = (s) => root.querySelector(s);
        let editing = '';
        const fill = (n) => {
            editing = n ? n.id : '';
            q('[data-type]').value = n ? n.type : 'update'; q('[data-title]').value = n ? n.title : ''; q('[data-text]').value = n ? n.body : '';
            q('[data-start]').value = n ? n.start : ''; q('[data-end]').value = n ? n.end : '';
            q('[data-period]').style.display = q('[data-type]').value === 'event' ? '' : 'none';
            q('[data-post]').textContent = n ? '変更を保存' : '投稿する'; q('[data-reset]').style.display = n ? '' : 'none';
        };
        async function refresh() {
            const items = await load(), box = q('[data-posts]');
            if (!items) { box.textContent = 'お知らせを読み込めませんでした'; return; }
            box.innerHTML = items.map((n) => '<div style="display:flex;gap:6px;align-items:center;padding:6px 0;border-bottom:1px solid #2c3458"><div style="flex:1;overflow-wrap:anywhere">' + esc(n.title) + '</div>' +
                '<button type="button" data-edit="' + esc(n.id) + '" style="' + BTN + 'background:#4a63ff">編集</button><button type="button" data-del="' + esc(n.id) + '" style="' + BTN + 'background:#c0392b">削除</button></div>').join('');
            box.querySelectorAll('[data-edit]').forEach((b) => b.addEventListener('click', () => { fill(items.find((n) => n.id === b.dataset.edit)); q('[data-title]').focus(); }));
            box.querySelectorAll('[data-del]').forEach((b) => b.addEventListener('click', async () => {
                if (!window.confirm('このお知らせを削除しますか？')) return;
                const r = await call('admin:newsDelete', { id: b.dataset.del });
                if (r && r.ok) { setMsg('削除しました'); if (editing === b.dataset.del) fill(null); refresh(); } else setMsg(why(r), true);
            }));
        }
        q('[data-type]').addEventListener('change', () => { q('[data-period]').style.display = q('[data-type]').value === 'event' ? '' : 'none'; });
        q('[data-reset]').addEventListener('click', () => fill(null));
        q('[data-post]').addEventListener('click', async () => {
            const r = await call('admin:newsSave', { id: editing, type: q('[data-type]').value, title: q('[data-title]').value, body: q('[data-text]').value, start: q('[data-start]').value, end: q('[data-end]').value });
            if (r && r.ok) { setMsg('保存しました'); fill(null); refresh(); } else setMsg(why(r), true);
        });
        refresh();
    }
    window.SBNews = { mountAdmin: mount };
})();
