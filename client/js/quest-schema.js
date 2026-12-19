// ============================================================
// quest-schema.js ― クエスト発注システム：クエスト（ステージ）の設計図の「形」と「検査」。ブラウザとサーバーの両方で読む
//  ・プレイヤーが作ったクエストは、この形のデータ（def）だけで表す。サーバーは受け取るたびに sanitize() で、形・範囲・文字数を厳しく直す
//  ・ボスの技は boss-moves.js と同じ「ステップ」の組み合わせ。toSteps() が、def の技をゲームが動かすステップに変える
//  ・数字の上限・下限はここだけで決める（エディタの入力欄もここを見る）
// ============================================================
(function (root) {
    'use strict';
    const D = Math.PI / 180;
    const ARCH = ['chaser', 'ranged', 'charger', 'tank', 'bomber', 'swarm'];
    const ARCH_LABEL = { chaser: '追いかける', ranged: '遠くから撃つ', charger: '突進する', tank: '硬くて遅い', bomber: '爆発する', swarm: '群れる' };
    const THEMES = [{ bg: '#1e2a3a', bg2: '#101822', n: '夜の平原' }, { bg: '#3a1e1e', bg2: '#1c0e0e', n: '灼熱の大地' }, { bg: '#1e3a2c', bg2: '#0e1c14', n: '深い森' }, { bg: '#2c1e3a', bg2: '#160e1c', n: '闇の神殿' }, { bg: '#2a3a46', bg2: '#141e26', n: '氷の洞窟' }, { bg: '#3a331e', bg2: '#1c180e', n: '砂漠の遺跡' }];
    const REQS = [3000, 10000, 30000, 100000, 300000, 1000000];       // 推奨ステータス合計（敵の強さの基準）
    const LIM = { name: 24, desc: 120, bossName: 16, mobName: 12, moveName: 14, icon: 4, moves: 6, steps: 8, mobs: 3, spawns: 12, moveDur: 12, pixSize: 24,
        hpMul: [0.3, 6], dmgMul: [0.3, 3], spdMul: [0.7, 1.5], size: [0.7, 1.8], timeLimit: [3, 15], mobHp: [0.3, 5], mobAtk: [0.3, 3],
        rewardCoins: 10000000, rewardItems: 5, total: [1, 100], daily: [0, 50], tests: 3, feeRate: 0.6, passLen: 12 };
    // 技のステップ：[キー, 最小, 最大, 初期値]（t は技が始まってからの秒、tele は予告の秒、dm は威力の倍率）
    const T = ['t', 0, 8, 0], TELE = ['tele', 0.4, 3, 1.0], DM = ['dm', 0.3, 3, 1.0];
    const STEPS = {
        cone:   { label: '扇（近距離の薙ぎ払い）', p: [T, ['r', 80, 700, 260], ['arc', 20, 360, 90], TELE, DM] },
        ring:   { label: '円（自分の周り）', p: [T, ['r', 80, 500, 180], TELE, DM] },
        donut:  { label: 'ドーナツ（内側は安全）', p: [T, ['r', 150, 800, 400], ['ri', 40, 500, 150], TELE, DM] },
        at:     { label: '足元を狙う円', p: [T, ['r', 60, 250, 100], ['tele', 0.5, 3, 1.0], DM] },
        line:   { label: '直線ビーム', p: [T, ['r', 200, 900, 500], ['w', 30, 200, 70], TELE, DM] },
        rain:   { label: '降り注ぐ円', p: [T, ['n', 3, 20, 6], ['r', 50, 150, 90], TELE, DM, ['gap', 0.08, 0.5, 0.15]] },
        fan:    { label: '扇状の弾', p: [T, ['n', 3, 15, 5], ['sp', 10, 180, 40], ['spd', 150, 500, 320], DM] },
        rad:    { label: '全方向の弾', p: [T, ['n', 6, 36, 12], ['spd', 150, 400, 230], DM] },
        spiral: { label: '渦巻きの弾', p: [T, ['dur', 1, 5, 2.5], ['spd', 150, 350, 230], DM, ['arms', 1, 5, 2]] },
        summon: { label: '手下を呼ぶ', p: [T, ['n', 1, 6, 3]] },
        charge: { label: '突進（予告つき）', p: [T, ['len', 300, 900, 600], ['tele', 0.5, 2, 0.8], ['dur', 0.3, 1, 0.6], ['spd', 400, 1000, 760]] }
    };
    const STEP_ORDER = ['cone', 'ring', 'donut', 'at', 'line', 'rain', 'fan', 'rad', 'spiral', 'summon', 'charge'];
    const PARAM_LABEL = { t: '開始(秒)', r: '半径/長さ', arc: '角度', tele: '予告(秒)', dm: '威力', ri: '内側の半径', w: '幅', n: '数', gap: '間隔(秒)', sp: '広がり(度)', spd: '弾の速さ', dur: '長さ(秒)', arms: '腕の数', len: '突進の長さ' };

    const num = (v, lo, hi, def) => { v = Number(v); if (!isFinite(v)) v = def; return Math.min(hi, Math.max(lo, v)); };
    const int = (v, lo, hi, def) => Math.round(num(v, lo, hi, def));
    const r2 = (v) => Math.round(v * 100) / 100;
    const text = (s, n) => String(s == null ? '' : s).replace(/[<>&"'`\\]/g, '').replace(/[\u0000-\u001f\u007f]/g, '').trim().slice(0, n);
    const col = (c, def) => (typeof c === 'string' && /^#[0-9a-fA-F]{6}$/.test(c)) ? c.toLowerCase() : def;

    function cleanStep(raw) {
        if (!raw || typeof raw !== 'object' || !STEPS[raw.k]) return null;
        const o = { k: raw.k };
        STEPS[raw.k].p.forEach((p) => { o[p[0]] = r2(num(raw[p[0]], p[1], p[2], p[3])); });
        if (raw.k === 'donut' && o.ri > o.r - 40) o.ri = Math.max(40, o.r - 40);
        ['n', 'arms'].forEach((k) => { if (k in o) o[k] = Math.round(o[k]); });
        if (STEPS[raw.k].p.some((p) => p[0] === 'dm') || raw.k === 'fan' || raw.k === 'rad' || raw.k === 'spiral') o.c = col(raw.c, '');
        if (!o.c) delete o.c;
        return o;
    }
    function stepEnd(s) {
        switch (s.k) {
            case 'cone': case 'line': case 'ring': case 'donut': case 'at': return s.t + s.tele;
            case 'rain': return s.t + s.tele + s.n * s.gap;
            case 'spiral': return s.t + s.dur;
            case 'charge': return s.t + s.tele + s.dur;
            default: return s.t;
        }
    }
    function cleanMove(raw, stunMove) {
        if (!raw || typeof raw !== 'object' || !Array.isArray(raw.steps)) return null;
        const steps = raw.steps.slice(0, LIM.steps).map(cleanStep).filter(Boolean);
        if (!steps.length) return null;
        const m = { name: text(raw.name, LIM.moveName) || '無名の技', rec: r2(num(raw.rec, 0.3, 3, 0.7)), steps: steps };
        if (Math.max.apply(null, steps.map(stepEnd)) > LIM.moveDur) return null;
        if (stunMove) { m.steps = [{ k: 'at', t: 0, r: steps[0].r || 100, tele: Math.max(1.0, steps[0].tele || 1.2), dm: Math.min(1.2, steps[0].dm || 0.9) }]; m.steps[0].r = num(m.steps[0].r, 60, 250, 100); }
        return m;
    }
    function cleanPix(px) {
        if (!px || typeof px !== 'object' || !Array.isArray(px.rows) || !px.pal || typeof px.pal !== 'object') return null;
        const h = px.rows.length; if (h < 4 || h > LIM.pixSize) return null;
        const chars = 'ABCDEFGHIJKLMNOP', pal = {}; let w = 0;
        for (let i = 0; i < h; i++) { if (typeof px.rows[i] !== 'string' || px.rows[i].length > LIM.pixSize) return null; w = Math.max(w, px.rows[i].length); }
        if (w < 4) return null;
        for (let i = 0; i < chars.length; i++) { const c = col(px.pal[chars[i]], ''); if (c) pal[chars[i]] = c; }
        let used = 0;
        const rows = px.rows.map((r) => { let o = ''; for (let i = 0; i < w; i++) { const ch = r[i] || '.'; if (ch !== '.' && pal[ch]) { o += ch; used++; } else o += '.'; } return o; });
        if (used < 6) return null;
        return { w: w, h: h, rows: rows, pal: pal, gripY: 0, gripX: 0, s: 1 };
    }
    function cleanMob(raw) {
        if (!raw || typeof raw !== 'object') return null;
        return { name: text(raw.name, LIM.mobName) || '手下', icon: text(raw.icon, LIM.icon) || '👾', arch: ARCH.indexOf(raw.arch) >= 0 ? raw.arch : 'chaser', color: col(raw.color, '#cc6644'), hp: r2(num(raw.hp, LIM.mobHp[0], LIM.mobHp[1], 1)), atk: r2(num(raw.atk, LIM.mobAtk[0], LIM.mobAtk[1], 1)) };
    }
    // 設計図をまるごと検査する。戻り値：{ ok: true, def } か { ok: false, message }
    function sanitize(raw) {
        if (!raw || typeof raw !== 'object') return { ok: false, message: 'クエストのデータがありません' };
        const b = raw.boss;
        if (!b || typeof b !== 'object') return { ok: false, message: 'ボスが設定されていません' };
        const moves = (Array.isArray(b.moves) ? b.moves : []).slice(0, LIM.moves).map((m) => cleanMove(m, false)).filter(Boolean);
        if (!moves.length) return { ok: false, message: 'ボスの技が1つもありません（技には、ステップを1つ以上入れてください）' };
        const mobs = (Array.isArray(raw.mobs) ? raw.mobs : []).slice(0, LIM.mobs).map(cleanMob).filter(Boolean);
        const spawns = (Array.isArray(raw.spawns) ? raw.spawns : []).slice(0, LIM.spawns).map((s) => s && typeof s === 'object' ? { t: int(s.t, 0, 900, 10), mob: int(s.mob, 0, 2, 0), n: int(s.n, 1, 8, 3), every: int(s.every, 0, 120, 0), count: int(s.count, 1, 20, 1) } : null).filter(Boolean).filter((s) => s.mob < mobs.length);
        const stun = b.stun ? cleanMove(b.stun, true) : null, ult = b.ult ? cleanMove(b.ult, false) : null;
        const def = {
            v: 1, name: text(raw.name, LIM.name) || '名もなきクエスト', desc: text(raw.desc, LIM.desc),
            theme: int(raw.theme, 0, THEMES.length - 1, 0), req: REQS.indexOf(Number(raw.req)) >= 0 ? Number(raw.req) : 30000,
            hpMul: r2(num(raw.hpMul, LIM.hpMul[0], LIM.hpMul[1], 1)), dmgMul: r2(num(raw.dmgMul, LIM.dmgMul[0], LIM.dmgMul[1], 1)), spdMul: r2(num(raw.spdMul, LIM.spdMul[0], LIM.spdMul[1], 1)),
            timeLimit: int(raw.timeLimit, LIM.timeLimit[0], LIM.timeLimit[1], 8),
            boss: { name: text(b.name, LIM.bossName) || 'ボス', icon: text(b.icon, LIM.icon) || '👹', color: col(b.color, '#c04040'), size: r2(num(b.size, LIM.size[0], LIM.size[1], 1)), stand: !!b.stand,
                pix: cleanPix(b.pix), moves: moves, ult: ult, stun: stun },
            mobs: mobs, spawns: spawns
        };
        return { ok: true, def: def };
    }
    // 技を、ゲームが動かすステップ（boss-moves.js と同じ形）にする
    function toSteps(move) {
        const out = [];
        move.steps.forEach((s) => {
            const c = s.c ? { c: s.c } : {};
            switch (s.k) {
                case 'cone': out.push(Object.assign({ t: s.t, k: 'cone', r: s.r, arc: s.arc * D, tele: s.tele, dm: s.dm }, c)); break;
                case 'ring': out.push(Object.assign({ t: s.t, k: 'ring', r: s.r, tele: s.tele, dm: s.dm }, c)); break;
                case 'donut': out.push(Object.assign({ t: s.t, k: 'donut', r: s.r, ri: s.ri, tele: s.tele, dm: s.dm }, c)); break;
                case 'at': out.push(Object.assign({ t: s.t, k: 'at', r: s.r, tele: s.tele, dm: s.dm, who: 'all' }, c)); break;
                case 'line': out.push(Object.assign({ t: s.t, k: 'line', r: s.r, w: s.w, tele: s.tele, dm: s.dm }, c)); break;
                case 'rain': out.push(Object.assign({ t: s.t, k: 'rain', n: s.n, r: s.r, tele: s.tele, dm: s.dm, gap: s.gap }, c)); break;
                case 'fan': out.push(Object.assign({ t: s.t, k: 'fan', n: s.n, sp: s.sp * D, spd: s.spd, dm: s.dm }, c)); break;
                case 'rad': out.push(Object.assign({ t: s.t, k: 'rad', n: s.n, spd: s.spd, dm: s.dm }, c)); break;
                case 'spiral': out.push(Object.assign({ t: s.t, k: 'spiral', dur: s.dur, spd: s.spd, dm: s.dm, arms: s.arms }, c)); break;
                case 'summon': out.push({ t: s.t, k: 'summon', n: s.n }); break;
                case 'charge': out.push({ t: s.t, k: 'warn', r: s.len, w: 90, tele: s.tele, aim: 'l' }); out.push({ t: s.t + s.tele, k: 'dash', dur: s.dur, spd: s.spd, aim: 'l' }); break;
            }
        });
        return out;
    }
    // 報酬1回ぶんのだいたいの価値（受注料の上限の計算用）。アイテムは、種類とレア度から見積もる
    const RARITY_VALUE = { normal: 50, magic: 200, rare: 800, epic: 4000, legendary: 20000, mythic: 100000 };
    const TIER_VALUE = { tier1: 150, tier2: 800, tier3: 4000, tier4: 25000, tier5: 150000 };
    function itemValue(it) {
        const d = (it && it.data) || {};
        if (it.kind === 'orb') return TIER_VALUE[d.tier] || 500;
        if (it.kind === 'material') return 40 * Math.max(1, d.count | 0);
        return RARITY_VALUE[d.rarity] || 500;
    }
    function rewardValue(perCoins, items) { const n = (items || []).length; return Math.max(0, perCoins | 0) + (n ? Math.round(items.reduce((a, it) => a + itemValue(it), 0) / n) : 0); }
    const maxFee = (perCoins, items) => Math.floor(rewardValue(perCoins, items) * LIM.feeRate);

    const API = { ARCH, ARCH_LABEL, THEMES, REQS, LIM, STEPS, STEP_ORDER, PARAM_LABEL, sanitize, toSteps, cleanPix, itemValue, rewardValue, maxFee };
    if (typeof module !== 'undefined' && module.exports) module.exports = API; else root.QuestSchema = API;
})(typeof window !== 'undefined' ? window : globalThis);
