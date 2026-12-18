'use strict';
// お知らせ（アップデート・イベント情報）。保存先は server/data/news.json（Supabase 連携が有効なら再起動しても残る）
const fs = require('fs');
const path = require('path');

const FILE = path.join(__dirname, '../data/news.json');
const MAX = 50;
const DAY_RE = /^\d{4}-\d{2}-\d{2}$/;
const TYPES = ['update', 'event', 'info'];

// まだ1件も投稿していないときに出す初期のお知らせ
const DEFAULT = [{ id: 'welcome', type: 'update', title: 'お知らせ画面ができました', body: 'アップデート内容やイベント情報を、ここでお知らせします。\nあとから見たいときは、右上の ☰ →「お知らせ」から開けます。', start: '', end: '', date: Date.UTC(2026, 11, 17), updated: 1 }];

let items = null;      // null = 未投稿（初期のお知らせを表示）
try { const j = JSON.parse(fs.readFileSync(FILE, 'utf8')); if (j && Array.isArray(j.items)) items = j.items; } catch (e) { /* 初回は無い */ }

const list = () => (items || DEFAULT).slice().sort((a, b) => b.date - a.date);

function write(next) {
    fs.mkdirSync(path.dirname(FILE), { recursive: true });
    fs.writeFileSync(FILE + '.tmp', JSON.stringify({ items: next }), 'utf8');
    fs.renameSync(FILE + '.tmp', FILE);
    items = next;
}

// id があれば編集、無ければ新規投稿
function save(m) {
    const title = String(m.title || '').trim().slice(0, 60);
    const body = String(m.body || '').trim().slice(0, 2000);
    if (!title || !body) return { ok: false, reason: 'empty' };
    const type = TYPES.indexOf(m.type) !== -1 ? m.type : 'info';
    const day = (s) => (type === 'event' && DAY_RE.test(String(s))) ? String(s) : '';
    const start = day(m.start), end = day(m.end);
    if (start && end && start > end) return { ok: false, reason: 'bad_period' };
    const cur = list(), old = m.id ? cur.find(n => n.id === m.id) : null;
    if (m.id && !old) return { ok: false, reason: 'not_found' };
    const now = Date.now();
    const item = { id: old ? old.id : 'n' + now.toString(36), type, title, body, start, end, date: old ? old.date : now, updated: now };
    write([item].concat(cur.filter(n => n.id !== item.id)).slice(0, MAX));
    return { ok: true };
}

function remove(id) {
    const cur = list(), next = cur.filter(n => n.id !== id);
    if (next.length === cur.length) return { ok: false, reason: 'not_found' };
    write(next);
    return { ok: true };
}

module.exports = { list, save, remove };
