'use strict';
// メッセージ（MessageManager）のソケット窓口
const Messages = require('../managers/MessageManager');
const PlayerDataManager = require('../managers/PlayerDataManager');

module.exports = function (io) {
    io.on('connection', (socket) => {
        socket.data = socket.data || {};
        let n = 0, since = Date.now();                       // 10秒に40回まで
        const route = (event, fn) => socket.on(event, (payload, cb) => {
            if (typeof cb !== 'function') cb = () => {};
            if (Date.now() - since > 10000) { since = Date.now(); n = 0; }
            if (++n > 40) return cb({ ok: false, reason: 'rate_limit' });
            try { cb(fn(payload && typeof payload === 'object' ? payload : {})); }
            catch (e) { console.error('[Message] ' + event + ' failed:', e); cb({ ok: false, reason: 'server_error' }); }
        });
        route('msg:inbox', Messages.inbox);
        route('msg:send', Messages.send);
        route('msg:read', Messages.read);
        route('msg:claim', Messages.claim);
        route('msg:claimed', Messages.claimed);
        route('msg:delete', Messages.remove);
        route('msg:find', (m) => {                            // 宛先さがし（名前の一部か、ID）
            const q = String(m.q || '').trim().toLowerCase().slice(0, 30);
            if (!q) return { ok: true, rows: [] };
            const rows = PlayerDataManager.getAllPlayers().filter((p) => p && p.id && (String(p.id).toLowerCase() === q || String(p.name || '').toLowerCase().indexOf(q) !== -1));
            return { ok: true, rows: rows.slice(0, 10).map((p) => ({ id: p.id, name: String(p.name || ''), level: p.level || 1 })) };
        });
        route('admin:gift', (m) => {
            if (!socket.data.isAdmin) return { ok: false, reason: 'forbidden' };
            const r = Messages.adminGift(m);
            if (r.ok) console.log('[admin] 配布 ' + r.to + ' / ' + m.items.length + '件');
            return r;
        });
    });
};
