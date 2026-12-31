'use strict';
// ============================================================
// MessageManager.js ― プレイヤー同士のメッセージ（アイテム添付つき）と、管理者からの配布
//  ・添付アイテムは、送った時点で送り主の手元から外れてサーバーが預かる。
//  ・受け取りは2段階：claim（中身をもらう）→ claimed（入れ終わった）。途中で通信が切れても、もう一度受け取れる。
//  ・保存先は server/data/messages.json（SupabaseSync が自動で保存する）。
//  ・市場と同じく、スタンダードキャラとシーズンキャラ（ID末尾に S）は別の世界。
// ============================================================
const fs = require('fs');
const path = require('path');
const Market = require('./MarketManager');
let ContentFilter = null;
try { ContentFilter = require('./ContentFilter'); } catch (e) { /* 無ければ検査しない */ }

const DIR = path.join(__dirname, '..', 'data');
const FILE = path.join(DIR, 'messages.json');
if (!fs.existsSync(DIR)) fs.mkdirSync(DIR, { recursive: true });

const MAX_TEXT = 500, MAX_ITEMS = 20, ADMIN_MAX_ITEMS = 300, BOX_LIMIT = 100;
const SPECIALS = ['slot', 'rarity', 'reroll', 'godhood'], CRYSTALS = ['chaos', 'divine', 'imprint'];

let db = { seq: 0, boxes: {}, ops: {} };
try { db = Object.assign(db, JSON.parse(fs.readFileSync(FILE, 'utf-8'))); } catch (e) { /* 初回 */ }
function save() {
    try { fs.writeFileSync(FILE + '.tmp', JSON.stringify(db), 'utf-8'); fs.renameSync(FILE + '.tmp', FILE); }
    catch (e) { console.error('[Message] save failed:', e.message); }
}

const fail = (reason) => ({ ok: false, reason: reason });
const isPid = (id) => /^[A-Za-z0-9]{4,12}$/.test(String(id || ''));
const PID = (id) => String(id).toUpperCase();
const clean = (s, n) => String(s == null ? '' : s).replace(/[<>]/g, '').trim().slice(0, n);
const intIn = (v, max) => { const n = Math.floor(Number(v)); return n >= 1 && n <= max ? n : 0; };

// 添付1件の検査。admin=true のときだけ、コイン・結晶・神話・ロック品・大量の個数を許す
function cleanItem(raw, admin) {
    if (!raw || typeof raw !== 'object' || !raw.data || typeof raw.data !== 'object') return null;
    let json; try { json = JSON.stringify(raw.data); } catch (e) { return null; }
    if (json.length > 8192 || json.indexOf('__proto__') !== -1) return null;
    const d = JSON.parse(json), kind = raw.kind;
    if (typeof d.id !== 'string' || !d.id || d.id.length > 80) return null;
    const max = admin ? 1000000000 : 999;
    if (kind === 'special' || kind === 'crystal') {
        if (kind === 'crystal' && !admin) return null;
        const n = intIn(d.count, max);
        return n && (kind === 'special' ? SPECIALS : CRYSTALS).includes(d.key) ? { kind: kind, data: { id: d.id, key: d.key, count: n } } : null;
    }
    if (kind === 'coins') { const n = intIn(d.count, max); return admin && n ? { kind: kind, data: { id: d.id, count: n } } : null; }
    if (!admin) return Market.validateItem({ kind: kind, data: d });
    if (kind === 'material') { const n = intIn(d.count, max); return n && /^[a-z0-9_]{2,40}$/.test(d.mat) ? { kind: kind, data: { id: d.id, mat: d.mat, count: n, name: clean(d.name || d.mat, 20) } } : null; }
    if (kind === 'mythic') return /^[a-z_]{3,40}$/.test(String(d.mythicId)) ? { kind: kind, data: { id: d.id, mythicId: d.mythicId } } : null;      // 神話武器（運営の配布だけ。受け取ると、その神話武器が1本もらえる）
    return ['weapon', 'armor', 'acc', 'orb'].includes(kind) ? { kind: kind, data: d } : null;
}

function deliver(to, fromId, fromName, text, items, admin) {
    const box = db.boxes[to] || (db.boxes[to] = []);
    // いっぱいのときは、添付のない（受け取り済みの）古いものから消す。未受け取りの添付は消さない
    while (box.length >= BOX_LIMIT) {
        const i = box.findIndex((m) => !m.items.length || m.claimed);
        if (i < 0) return false;
        box.splice(i, 1);
    }
    box.push({ id: 'msg' + (++db.seq).toString(36) + Date.now().toString(36), from: fromId, fromName: fromName, admin: !!admin, text: text, items: items, at: Date.now(), read: false, claimed: false });
    return true;
}

function send(m) {
    if (!isPid(m.playerId) || !isPid(m.to)) return fail('invalid');
    const from = PID(m.playerId);
    const opKey = from + ':' + clean(m.opId, 40);
    if (db.ops[opKey]) return { ok: true };                      // 再送：二重に届けない
    const to = PID(m.to).slice(0, 6) + (from.length === 7 ? 'S' : '');
    if (to === from) return fail('self');
    const text = clean(m.text, MAX_TEXT);
    const raw = Array.isArray(m.items) ? m.items : [];
    if (raw.length > MAX_ITEMS) return fail('too_many');
    const items = raw.map((x) => cleanItem(x, false));
    if (items.some((x) => !x)) return fail('bad_item');
    if (!text && !items.length) return fail('empty');
    if (text && ContentFilter) { const r = ContentFilter.validateText(text); if (r && r.valid === false) return fail('bad_text'); }
    if (!deliver(to, from, clean(m.fromName, 20) || '名無し', text, items, false)) return fail('box_full');
    const keys = Object.keys(db.ops); if (keys.length > 2000) keys.slice(0, 500).forEach((k) => delete db.ops[k]);
    db.ops[opKey] = 1; save();
    return { ok: true, to: to };
}

function adminGift(m) {
    if (!isPid(m.to)) return fail('invalid');
    const raw = Array.isArray(m.items) ? m.items : [];
    if (raw.length > ADMIN_MAX_ITEMS) return fail('too_many');
    const items = raw.map((x) => cleanItem(x, true));
    if (!items.length || items.some((x) => !x)) return fail('bad_item');
    const to = PID(m.to).slice(0, 6) + (m.season ? 'S' : '');
    if (!deliver(to, 'ADMIN', '運営', clean(m.text, MAX_TEXT) || '運営からのプレゼントです', items, true)) return fail('box_full');
    save(); return { ok: true, to: to };
}

// クエスト発注システムからの配布（報酬・受注料・払い戻し）。添付は、サーバーが預かっていた検査済みのもの
function grant(m) {
    if (!isPid(m.to)) return fail('invalid');
    const items = (Array.isArray(m.items) ? m.items : []).map((x) => cleanItem(x, true));
    if (!items.length || items.some((x) => !x)) return fail('bad_item');
    const to = PID(m.to).slice(0, 6) + (m.season ? 'S' : '');
    if (!deliver(to, 'QUEST', clean(m.fromName, 20) || 'クエスト', clean(m.text, MAX_TEXT), items, true)) return fail('box_full');
    save(); return { ok: true, to: to };
}
const find = (m) => isPid(m.playerId) ? (db.boxes[PID(m.playerId)] || []).find((x) => x.id === String(m.id)) : null;
function inbox(m) { return isPid(m.playerId) ? { ok: true, rows: (db.boxes[PID(m.playerId)] || []).slice().reverse() } : fail('invalid'); }
function read(m) { const x = find(m); if (!x) return fail('not_found'); if (!x.read) { x.read = true; save(); } return { ok: true }; }
function claim(m) { const x = find(m); if (!x) return fail('not_found'); return x.claimed ? fail('claimed') : { ok: true, items: x.items }; }
function claimed(m) { const x = find(m); if (!x) return fail('not_found'); x.claimed = true; x.read = true; save(); return { ok: true }; }
function remove(m) {
    const x = find(m); if (!x) return fail('not_found');
    if (x.items.length && !x.claimed) return fail('unclaimed');
    const key = PID(m.playerId); db.boxes[key] = db.boxes[key].filter((y) => y !== x); save(); return { ok: true };
}

module.exports = { send, adminGift, grant, cleanItem: (x) => cleanItem(x, false), inbox, read, claim, claimed, remove };
