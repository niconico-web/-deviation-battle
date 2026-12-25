// ============================================================
// messages.js ― メッセージ（受信箱・作成・アイテム添付）
//  アイテムの正本は端末なので、送るときは先に手元から外し、届くまで outbox に残して再送する。
// ============================================================
(function () {
    'use strict';
    const OUTBOX = 'sbMsgOutbox', CLAIMED = 'sbMsgClaimed';
    const $ = (s, r) => (r || document).querySelector(s);
    const esc = (s) => String(s == null ? '' : s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
    const jget = (k) => { try { return JSON.parse(localStorage.getItem(k) || '[]') || []; } catch (e) { return []; } };
    const jset = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* 容量不足 */ } };
    const player = () => { try { return typeof getPlayerData === 'function' ? getPlayerData() : null; } catch (e) { return null; } };
    const pid = () => { const p = player(); if (!p) return ''; try { const n = window.SeasonSys && window.SeasonSys.netId(); if (n) return String(n); } catch (e) { /* 通常のID */ } return String(p.id); };
    const call = (event, payload) => new Promise((res) => {
        const s = window.socket; if (!s || !s.connected) return res({ ok: false, reason: 'offline' });
        s.timeout(15000).emit(event, payload, (err, r) => res(err ? { ok: false, reason: 'timeout' } : r));
    });
    const WHY = { offline: 'サーバーに接続できません', timeout: '応答がありません', self: '自分には送れません', empty: '本文かアイテムを入れてください', too_many: 'アイテムは20件までです', bad_item: '送れないアイテムが含まれています', bad_text: '本文に使えない言葉が含まれています', box_full: '相手の受信箱がいっぱいです', rate_limit: '操作が速すぎます', claimed: 'すでに受け取っています', unclaimed: '先にアイテムを受け取ってください', not_found: '見つかりません', server_error: 'サーバーでエラーが起きました' };
    const why = (r) => WHY[r && r.reason] || 'エラーが起きました';

    const CRYSTAL = { chaos: '混沌の結晶', divine: '神聖の結晶', imprint: '刻印の結晶' };
    function label(it) {
        const d = it.data || {};
        try {
            if (it.kind === 'coins') return '💰 コイン ×' + d.count.toLocaleString('ja-JP');
            if (it.kind === 'crystal') return '💎 ' + CRYSTAL[d.key] + ' ×' + d.count;
            if (it.kind === 'special') { const s = window.HW.SPECIAL_ITEMS[d.key]; return s.icon + ' ' + s.name + ' ×' + d.count; }
            if (it.kind === 'mythic') { const mm = window.HW.MYTHICS[d.mythicId]; return '🎁 神話武器 ' + (mm ? mm.name : d.mythicId); }
            if (it.kind === 'material') return '🧪 ' + (d.name || d.mat) + ' ×' + d.count;
            if (it.kind === 'orb') return '🔮 ' + d.tier.replace('tier', 'ティア') + 'オーブ（' + d.statType + ' +' + Math.round(d.bonus * 100) + '%）';
            const r = window.HW.RARITIES[d.rarity];
            return ({ weapon: '🗡️', armor: '🛡️', acc: '💍' }[it.kind] || '') + ' ' + (d.name || d.baseName || d.baseId) + (r ? '（' + r.label + '）' : '');
        } catch (e) { return 'アイテム'; }
    }

    // ---------- 手元への出し入れ ----------
    function addItems(items) {
        const M = window.SBMarketItems, H = window.HW;
        M.addLocal(items.filter((i) => ['weapon', 'armor', 'acc', 'orb', 'material'].includes(i.kind)), 0);
        const d = H.load(), p = player();
        items.forEach((i) => {
            const x = i.data;
            if (i.kind === 'mythic') H.giveMythic(d, x.mythicId);      // 神話武器（運営の配布。すでに持っていたら何も起きない）
            else if (i.kind === 'special') { d.items = d.items || {}; d.items[x.key] = H.itemCount(d, x.key) + x.count; }
            else if (i.kind === 'coins' && p) p.coins = (p.coins || 0) + x.count;
            else if (i.kind === 'crystal' && p) { p.craftCurrency = p.craftCurrency || {}; p.craftCurrency[x.key] = (p.craftCurrency[x.key] || 0) + x.count; }
        });
        H.save(d);
        if (p) M.savePlayer(p);
    }
    function removeItems(items) {
        const M = window.SBMarketItems, H = window.HW;
        M.removeLocal(items.filter((i) => i.kind !== 'special'));
        const d = H.load();
        items.filter((i) => i.kind === 'special').forEach((i) => { d.items[i.data.key] = Math.max(0, H.itemCount(d, i.data.key) - i.data.count); });
        H.save(d);
    }
    function inventory() {
        const inv = window.SBMarketItems.inventory(), d = window.HW.load();
        const special = window.HW.SPECIAL_ORDER.filter((k) => window.HW.itemCount(d, k) > 0).map((k) => ({ kind: 'special', data: { id: 'sp_' + k, key: k, count: window.HW.itemCount(d, k) } }));
        return [].concat(inv.weapon, inv.armor, inv.acc, inv.orb, inv.material, special);
    }

    // ---------- 送信（届くまで outbox に残す） ----------
    async function flush() {
        for (const op of jget(OUTBOX)) {
            const r = await call('msg:send', op);
            if (['offline', 'timeout', 'rate_limit'].includes(r.reason)) return r;
            jset(OUTBOX, jget(OUTBOX).filter((x) => x.opId !== op.opId));
            if (!r.ok && op.items.length) addItems(op.items.map((i) => Object.assign({}, i, { data: Object.assign({}, i.data) })));
            if (!r.ok) return r;
        }
        return { ok: true };
    }

    // ---------- 画面 ----------
    const BTN = 'background:#4a63ff;color:#fff;border:0;border-radius:8px;padding:7px 12px;margin:2px 4px 2px 0;cursor:pointer;font-weight:bold';
    const INP = 'box-sizing:border-box;width:100%;background:#0f1426;color:#fff;border:1px solid #5a6aa8;border-radius:6px;padding:8px;margin:4px 0';
    const ROW = 'border-bottom:1px solid #2c3458;padding:8px 0';
    let root = null;

    function open() {
        if (root) return;
        root = document.createElement('div');
        root.style.cssText = 'position:fixed;inset:0;z-index:99990;background:rgba(0,0,0,.7);display:flex;align-items:center;justify-content:center;padding:10px';
        root.innerHTML = '<div style="background:#1b2036;color:#eef;border:2px solid #7a8cff;border-radius:12px;max-width:560px;width:100%;max-height:90vh;overflow:auto;padding:14px">' +
            '<div style="display:flex;justify-content:space-between;align-items:center"><b>✉️ メッセージ</b><button type="button" data-x style="' + BTN + '">✕</button></div>' +
            '<button type="button" data-in style="' + BTN + '">受信箱</button><button type="button" data-new style="' + BTN + '">新規作成</button>' +
            '<div data-msg style="min-height:1.3em;color:#ffd84a"></div><div data-body></div></div>';
        document.body.appendChild(root);
        $('[data-x]', root).onclick = () => { root.remove(); root = null; };
        $('[data-in]', root).onclick = () => showInbox();
        $('[data-new]', root).onclick = () => showCompose();
        showInbox();
    }
    const say = (t) => { if (root) $('[data-msg]', root).textContent = t || ''; };

    async function showInbox() {
        const body = $('[data-body]', root); body.textContent = '読み込み中…'; say('');
        await flush();
        const r = await call('msg:inbox', { playerId: pid() });
        if (!root) return;
        if (!r.ok) { body.textContent = ''; say(why(r)); return; }
        setBadge(r.rows);
        if (!r.rows.length) { body.textContent = 'メッセージはまだありません'; return; }
        body.innerHTML = '';
        r.rows.forEach((m) => {
            const el = document.createElement('div'); el.style.cssText = ROW;
            const pending = m.items.length && !m.claimed;
            el.innerHTML = '<div style="cursor:pointer" data-head>' + (m.read ? '' : '🔵 ') + '<b>' + esc(m.fromName) + '</b> <small style="color:#aab">' + new Date(m.at).toLocaleString('ja-JP') + '</small>' + (pending ? ' 🎁' : '') + '</div><div data-open hidden>' +
                '<div style="white-space:pre-wrap;margin:6px 0">' + esc(m.text) + '</div>' +
                m.items.map((i) => '<div>' + esc(label(i)) + '</div>').join('') +
                (pending ? '<button type="button" data-claim style="' + BTN + '">アイテムを受け取る</button>' : m.items.length ? '<small style="color:#aab">受け取り済み</small><br>' : '') +
                (m.admin ? '' : '<button type="button" data-reply style="' + BTN + '">返信</button>') +
                '<button type="button" data-del style="' + BTN + ';background:#555c7a">削除</button></div>';
            $('[data-head]', el).onclick = () => { $('[data-open]', el).hidden = !$('[data-open]', el).hidden; if (!m.read) { m.read = true; call('msg:read', { playerId: pid(), id: m.id }); setBadge(r.rows); } };
            const c = $('[data-claim]', el);
            if (c) c.onclick = async () => {
                c.disabled = true;
                const me = pid();
                if (jget(CLAIMED).indexOf(m.id) === -1) {
                    const got = await call('msg:claim', { playerId: me, id: m.id });
                    if (!got.ok) { c.disabled = false; say(why(got)); return; }
                    addItems(got.items);
                    jset(CLAIMED, jget(CLAIMED).concat(m.id).slice(-500));
                }
                const done = await call('msg:claimed', { playerId: me, id: m.id });
                await showInbox();
                say(done.ok ? '受け取りました' : '受け取りました（サーバーへの報告は次回行います）');
            };
            const rep = $('[data-reply]', el);
            if (rep) rep.onclick = () => showCompose({ id: m.from, name: m.fromName });
            $('[data-del]', el).onclick = async () => { const d = await call('msg:delete', { playerId: pid(), id: m.id }); if (d.ok) showInbox(); else say(why(d)); };
            body.appendChild(el);
        });
    }

    function showCompose(to) {
        const body = $('[data-body]', root); say('');
        let target = to || null;
        const inv = inventory();
        body.innerHTML = '<input data-q placeholder="宛先（名前で検索）" style="' + INP + '"><div data-found></div><div data-to></div>' +
            '<textarea data-text maxlength="500" rows="4" placeholder="本文（500文字まで）" style="' + INP + '"></textarea>' +
            '<details><summary>アイテムを添付（20件まで。装備中・ロック中は出ません）</summary><div data-inv style="max-height:220px;overflow:auto">' +
            (inv.length ? inv.map((it, i) => '<label style="display:flex;gap:6px;align-items:center;' + ROW + '"><input type="checkbox" data-i="' + i + '"><span style="flex:1">' + esc(label(it)) + '</span>' +
                (it.data.count > 1 ? '<input type="number" data-n="' + i + '" min="1" max="' + Math.min(999, it.data.count) + '" value="1" style="width:70px">' : '') + '</label>').join('') : '送れるアイテムがありません') +
            '</div></details><button type="button" data-send style="' + BTN + '">送る</button>';
        const showTo = () => { $('[data-to]', body).textContent = target ? '宛先：' + target.name : ''; };
        showTo();
        let timer = null;
        $('[data-q]', body).oninput = (e) => {
            clearTimeout(timer);
            timer = setTimeout(async () => {
                const r = await call('msg:find', { q: e.target.value });
                const box = $('[data-found]', body); box.innerHTML = '';
                const seen = new Set();
                (r.rows || []).filter((p) => { const k = String(p.id).slice(0, 6).toUpperCase(); if (seen.has(k)) return false; seen.add(k); return true; }).forEach((p) => {
                    const b = document.createElement('button'); b.type = 'button'; b.style.cssText = BTN;
                    b.textContent = p.name + ' Lv.' + p.level;
                    b.onclick = () => { target = p; box.innerHTML = ''; showTo(); };
                    box.appendChild(b);
                });
            }, 400);
        };
        const send = $('[data-send]', body);
        send.onclick = async () => {
            if (!target) return say('宛先を選んでください');
            const p = player(); if (!p) return say('キャラクターがありません');
            const items = Array.from(body.querySelectorAll('[data-i]:checked')).map((c) => {
                const it = inv[+c.dataset.i], n = $('[data-n="' + c.dataset.i + '"]', body);
                const data = Object.assign({}, it.data);
                if (data.count) {
                    data.count = Math.max(1, Math.min(data.count, 999, Math.floor(+(n ? n.value : 1)) || 1));
                    data.id = it.kind + '_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
                }
                return { kind: it.kind, data: data };
            });
            const text = $('[data-text]', body).value.trim();
            if (items.length > 20) return say(WHY.too_many);
            if (!text && !items.length) return say(WHY.empty);
            if (String(target.id).slice(0, 6).toUpperCase() === pid().slice(0, 6).toUpperCase()) return say(WHY.self);
            if (!window.socket || !window.socket.connected) return say(WHY.offline);
            send.disabled = true;
            const op = { playerId: pid(), fromName: p.name, to: target.id, text: text, items: items, opId: 'M' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7) };
            jset(OUTBOX, jget(OUTBOX).concat(op));
            if (items.length) removeItems(items);
            const r = await flush();
            if (!root) return;
            if (r.ok) { await showInbox(); say('送りました'); }
            else if (['offline', 'timeout', 'rate_limit'].includes(r.reason)) say('通信が不安定です。次にメッセージを開いたときに自動で送ります');
            else { showCompose(target); say(why(r)); }
        };
    }

    // ---------- 未読の数 ----------
    function setBadge(rows) {
        const n = rows.filter((m) => !m.read || (m.items.length && !m.claimed)).length;
        const el = document.getElementById('msgBadge'); if (el) el.textContent = n ? '（' + n + '）' : '';
    }
    async function poll() { if (!pid() || document.hidden) return; const r = await call('msg:inbox', { playerId: pid() }); if (r.ok) setBadge(r.rows); }
    setTimeout(poll, 4000); setInterval(poll, 60000);
    document.addEventListener('click', (e) => { if (e.target.closest && e.target.closest('#msgBtn')) open(); });
    window.SBMessages = { open: open, addItems: addItems, label: label };
})();
