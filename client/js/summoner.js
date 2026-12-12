// ============================================================
//  サモナー（職業）：ソウル・精霊・憑依
// ------------------------------------------------------------
//  ・ソウル：サモナーの状態（憑依していない間）に、自分で敵を倒すと得ることがある（通常18%・精鋭45%・ボス確実）。
//    倒した敵の「種類（名前）」ごとに1つ。player.souls に、ずっと残る（ステージをまたいでも、日をまたいでも消えない）。
//    同じソウルをもう一度得ると「★」が増え（最大★5）、ステータスの個体値は良いほうが残る。
//  ・編成：player.soulParty（ソウルのid、最大4体）。精霊のステータスから「コスト」が決まり、装備・スキルと同じ上限（cost.js）を圧迫する。
//    何も編成していないときは、無料の「ウィスプ」が1体ついてくる。
//  ・精霊：ステージが始まると編成した精霊が出てきて、自分で敵を追って戦う（近接・遠距離・突進・自爆など、元のモンスターの動きで）。
//    敵の弾に当たるとHPが減り、尽きると倒れる（25秒後に戻る／「精霊召喚」で即復活）。精霊が倒した敵からは、ソウルは得られない。
//  ・憑依：精霊のどれか1体に憑依する。攻撃力と速さが精霊のものになり、受けるダメージは精霊のHPが肩代わりする。憑依中は、ソウルを得られない。
//  ・数字を変えたいときは、このファイルの上の定数だけ触ればよい
// ============================================================
(function (global) {
    'use strict';
    // ---- 調整用の数字 ----
    const MAX_PARTY = 4, MAX_STAR = 5;
    const DROP = [0.18, 0.45, 1];                      // ソウルの入手率：通常・精鋭・ボス（サブ職業なら半分）
    const STAR_MUL = 0.08;                             // ★1つにつき、ステータス+8%
    const TIER = [{ n: '通常', hp: 1, atk: 1 }, { n: '精鋭', hp: 1.8, atk: 1.5 }, { n: 'ボス', hp: 3.5, atk: 2.2 }];
    // 元のモンスターの動き（arch）ごとの特徴。rng：遠距離の射程（0なら近接）、cd：攻撃の間隔（秒）
    const ARCH = {
        chaser: { n: '近接', hp: 1, atk: 1, spd: 1.15, rng: 0, cd: 0.9 },
        swarm: { n: '群れ', hp: 0.6, atk: 0.6, spd: 1.3, rng: 0, cd: 0.5 },
        tank: { n: '重装', hp: 1.6, atk: 0.8, spd: 0.8, rng: 0, cd: 1.3 },
        charger: { n: '突進', hp: 0.9, atk: 1.5, spd: 1.0, rng: 0, cd: 2.0, dash: true },
        ranged: { n: '遠距離', hp: 0.7, atk: 1.1, spd: 0.9, rng: 260, cd: 1.2 },
        bomber: { n: '爆撃', hp: 0.8, atk: 1.4, spd: 1.0, rng: 0, cd: 2.2, aoe: true }
    };
    const SPIRIT_HP = 0.45, SPIRIT_ATK = 0.30;         // 精霊のHPは自分の最大HPの45%×、1回の攻撃は自分の攻撃の30%×（モンスターの強さ・★で増える）
    const REVIVE_SEC = 25, POSSESS_SEC = 12, CALL_HEAL = 0.3;
    const COST_BASE = 1, COST_PER_POWER = 2.2;         // コスト = 1 + 2.2 × 強さ（強さ：通常の近接モンスター＝約1）
    const WISP = { id: 'wisp', name: '精霊のウィスプ', icon: '✨', color: '#bfe8ff', arch: 'ranged', tier: 0, star: 1, hpR: 1, atkR: 1, spdR: 1, free: true };

    let B = null;      // 戦闘エンジンとの橋渡し（戦闘中だけ）
    const CS = () => global.ClassSys;
    const num = (v, d) => (typeof v === 'number' && isFinite(v)) ? v : (d || 0);
    const rnd = (a, b) => a + Math.random() * (b - a);
    const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

    // ---------- 保存 ----------
    function readPlayer() { try { if (typeof getPlayerData === 'function') return getPlayerData(); return JSON.parse(localStorage.getItem('player') || 'null'); } catch (e) { return null; } }
    function writePlayer(p) {
        try { localStorage.setItem('player', JSON.stringify(p)); } catch (e) { return false; }
        try { if (typeof syncPlayerToServer === 'function') syncPlayerToServer(true); } catch (e) { /* 同期できなくても、端末には保存済み */ }
        return true;
    }
    function cleanSoul(s) {
        if (!s || typeof s !== 'object' || !s.id) return null;
        return { id: String(s.id).slice(0, 60), name: String(s.name || '？').slice(0, 30), icon: String(s.icon || '👻').slice(0, 8), color: String(s.color || '#bfe8ff').slice(0, 20),
            arch: ARCH[s.arch] ? s.arch : 'chaser', tier: Math.max(0, Math.min(2, s.tier | 0)), star: Math.max(1, Math.min(MAX_STAR, s.star | 0 || 1)),
            hpR: Math.max(0.5, Math.min(2, num(s.hpR, 1))), atkR: Math.max(0.5, Math.min(2, num(s.atkR, 1))), spdR: Math.max(0.5, Math.min(2, num(s.spdR, 1))) };
    }
    function souls(p) { p = p || readPlayer() || {}; return (Array.isArray(p.souls) ? p.souls : []).map(cleanSoul).filter(Boolean); }
    function partyIds(p) { p = p || readPlayer() || {}; return (Array.isArray(p.soulParty) ? p.soulParty : []).map(String); }

    // ---------- サモナーかどうか／パーク ----------
    // 戦闘中は毎フレーム何度も呼ばれるので、読み取った結果を1秒だけ覚えておく（画面のときは、いつも最新を読む）
    let CU = null, CP = null, CT = 0;
    function refresh() {
        try { CU = CS().activeUniques().find(u => u.id === 'summoner') || null; } catch (e) { CU = null; }
        try { const st = CS().state(); CP = st.main === 'summoner' ? (st.perk && st.perk.summoner) || null : null; } catch (e) { CP = null; }
        CT = Date.now();
    }
    function unique() { if (!(B && Date.now() - CT < 1000)) refresh(); return CU; }
    function active() { return !!unique(); }
    function perkId() { unique(); return CP; }

    // ---------- ステータスとコスト ----------
    function statsOf(s) {
        const T = TIER[s.tier] || TIER[0], A = ARCH[s.arch] || ARCH.chaser, st = 1 + STAR_MUL * (s.star - 1), pk = perkId();
        let hpM = T.hp * A.hp * s.hpR * st, atkM = T.atk * A.atk * s.atkR * st, spdM = A.spd * s.spdR;
        const u = unique(), sub = u && u.scale < 1 ? 0.75 : 1;
        hpM *= sub; atkM *= sub;
        if (pk === 'sum_pact') hpM *= 0.6;
        if (pk === 'sum_overload') { atkM *= 1.6; spdM *= 1.6; }
        return { hpM: hpM, atkM: atkM, spdM: spdM };
    }
    function costOf(s) {
        const T = TIER[s.tier] || TIER[0], A = ARCH[s.arch] || ARCH.chaser, st = 1 + STAR_MUL * (s.star - 1);
        const hpM = T.hp * A.hp * s.hpR * st, atkM = T.atk * A.atk * s.atkR * st, spdM = A.spd * s.spdR;      // コストは、パークや職業の補正を受ける前の強さで決まる
        const power = (hpM + atkM * 1.3 + spdM * 0.5) / 2.8;
        let c = COST_BASE + COST_PER_POWER * power;
        if (perkId() === 'sum_pact') c *= 0.5;
        return Math.round(c * 10) / 10;
    }
    let OV = null;      // 編成の変更を試すときの、仮の編成
    function party(ids) {
        const all = souls(), by = {}; all.forEach(s => { by[s.id] = s; });
        const list = (ids || OV || partyIds()).map(id => by[id]).filter(Boolean).slice(0, MAX_PARTY);
        return list;
    }
    function costItems() {      // cost.js に渡す、精霊のコスト（サモナーが、メインかサブのときだけ）
        if (!active()) return [];
        return party().map(s => ({ label: '精霊 ' + s.name + (s.star > 1 ? '★' + s.star : ''), cost: costOf(s), id: s.id, ally: true }));
    }
    function removeFromParty(id) {
        const p = readPlayer(); if (!p) return false;
        p.soulParty = partyIds(p).filter(x => x !== id); return writePlayer(p);
    }
    // 編成を変えられるか：上限を超える変更は、コストが増えないときだけ許す（cost.js と同じ考え方）
    function checkParty(ids) {
        const C = global.SBCost, HW = global.HW; if (!C || !HW) return { ok: true };
        let before, after; const total = C.totalOf(C.player());
        try { before = C.breakdown(HW.load(), total); OV = ids; after = C.breakdown(HW.load(), total); } finally { OV = null; }
        const ok = !after.over || after.cost <= before.cost + 1e-9;
        return { ok: ok, before: before, after: after, msg: ok ? '' : 'コストが上限を超えるため、編成できません（変更後 ' + after.cost + ' / 上限 ' + after.cap + '）。装備・スキルを軽くするか、勉強で上限を上げてください。' };
    }
    function setParty(ids) {
        ids = ids.slice(0, MAX_PARTY);
        const chk = checkParty(ids); if (!chk.ok) return chk;
        const p = readPlayer(); if (!p) return { ok: false, msg: 'データが読み込めません' };
        p.soulParty = ids; writePlayer(p); return { ok: true, after: chk.after };
    }

    // ---------- ソウルを得る ----------
    function gainSoul(ev) {
        const p = readPlayer(); if (!p) return null;
        const tier = ev.bs ? 2 : (ev.elite ? 1 : 0), arch = ARCH[ev.ar] ? ev.ar : 'chaser', id = String(ev.nm).slice(0, 60);
        const roll = () => ({ hpR: rnd(0.85, 1.25), atkR: rnd(0.85, 1.25), spdR: rnd(0.9, 1.15) });
        const list = Array.isArray(p.souls) ? p.souls : (p.souls = []);
        let s = list.find(x => x && x.id === id), isNew = false;
        if (s) {
            const r = roll(); s.star = Math.min(MAX_STAR, (s.star | 0 || 1) + 1);
            s.hpR = Math.max(num(s.hpR, 1), r.hpR); s.atkR = Math.max(num(s.atkR, 1), r.atkR); s.spdR = Math.max(num(s.spdR, 1), r.spdR);
            s.tier = Math.max(s.tier | 0, tier);
        } else {
            isNew = true; if (list.length >= 400) return null;      // 保存が膨らみすぎないように
            s = Object.assign({ id: id, name: id, icon: ev.ico || '👻', color: ev.col || '#bfe8ff', arch: arch, tier: tier, star: 1 }, roll()); list.push(s);
        }
        writePlayer(p); return { soul: cleanSoul(s), isNew: isNew };
    }

    // ============================================================
    //  戦闘中
    // ============================================================
    let SP = [], bolts = [], fxs = [], POS = null, spawned = false, t = 0, posIdx = 0, SPIRIT = false;
    let REM = {}, netT = 0, netSig = '';      // REM：ほかのプレイヤーの精霊（見た目だけ）。netT／netSig：送る間隔と、前回送った内容
    const alive = e => e && e.hp > 0 && !e.pvp;
    function setup(bridge) { B = bridge; CT = 0; REM = {}; netT = 0; netSig = ''; SP = []; bolts = []; fxs = []; POS = null; spawned = false; t = 0; SPIRIT = false; }
    const inRun = () => B && B.isRun() && !(B.isPvp && B.isPvp());
    function mkSpirit(soul, i) {
        const me = B.me(), A = ARCH[soul.arch] || ARCH.chaser, S = statsOf(soul), maxHp = Math.max(10, Math.round(me.maxHp * SPIRIT_HP * S.hpM));
        const a = i * Math.PI / 2;
        return { soul: soul, A: A, S: S, x: me.x + Math.cos(a) * 60, y: me.y + Math.sin(a) * 60, r: 14 + soul.tier * 5, hp: maxHp, maxHp: maxHp, spd: 150 * S.spdM, cd: rnd(0.2, 0.8), down: 0, rush: 0, dash: 0, dvx: 0, dvy: 0, slot: i, hit: false, flash: 0 };
    }
    function spawnAll() {
        spawned = true; SP = [];
        let list = party(); if (!list.length) list = [cleanSoul(WISP)];
        list.forEach((s, i) => SP.push(mkSpirit(s, i)));
    }
    const aliveSp = () => SP.filter(s => s.down <= 0 && !s.possessed);
    const countAlive = () => aliveSp().length;
    function dmgOf(s) { return B.unitDmg() * SPIRIT_ATK * s.S.atkM * (s.rush > 0 ? 1 : 1); }
    function spHit(e, dmg, kx, ky) {
        SPIRIT = true;
        try { B.dealHit(e, Math.max(1, Math.round(dmg)), { sp: true, kx: kx || 0, ky: ky || 0 }); } finally { SPIRIT = false; }
    }
    function hurtSpirit(s, dmg) {
        if (s.down > 0 || s.possessed) return;
        s.hp -= dmg; s.flash = 0.15; B.popup('-' + Math.round(dmg), s.x, s.y - s.r - 8, '#ff9a9a');
        if (s.hp <= 0) spiritDown(s);
    }
    function spiritDown(s) {
        s.hp = 0; s.down = REVIVE_SEC; B.popup('💨 ' + s.soul.name + ' が倒れた', s.x, s.y - 30, '#d8d8e8');
        if (perkId() === 'sum_bond') B.selfDamage(B.me().maxHp * 0.08);
    }

    function updateSpirit(s, dt) {
        const me = B.me(), W = B.world(), A = s.A;
        s.flash = Math.max(0, s.flash - dt); s.rush = Math.max(0, s.rush - dt);
        if (perkId() === 'sum_overload' && !s.possessed) { s.hp -= s.maxHp * 0.02 * dt; if (s.hp <= 0) { spiritDown(s); return; } }
        s.cd -= dt * (s.rush > 0 ? 1.4 : 1);
        const home = { x: me.x + Math.cos(s.slot * Math.PI / 2 + t * 0.4) * 78, y: me.y + Math.sin(s.slot * Math.PI / 2 + t * 0.4) * 78 };
        const goto = (gx, gy, sp) => { const d = Math.hypot(gx - s.x, gy - s.y); if (d > 4) { const v = Math.min(sp * dt, d); s.x += (gx - s.x) / d * v; s.y += (gy - s.y) / d * v; } return d; };
        const far = Math.hypot(me.x - s.x, me.y - s.y);
        if (far > 900) { s.x = me.x + rnd(-40, 40); s.y = me.y + rnd(-40, 40); }      // はぐれたら、そばへ戻る
        let tg = B.nearestEnemy(s.x, s.y, 420); if (tg && (tg.pvp || far > 650)) tg = null;
        if (s.dash > 0) {      // 突進中
            s.dash -= dt; s.x += s.dvx * dt; s.y += s.dvy * dt;
            B.enemies().forEach(e => { if (alive(e) && !s.hit && Math.hypot(e.x - s.x, e.y - s.y) < e.r + s.r + 6) { s.hit = true; const a = Math.atan2(s.dvy, s.dvx); spHit(e, dmgOf(s) * 2.2, Math.cos(a) * 160, Math.sin(a) * 160); } });
        } else if (!tg) { goto(home.x, home.y, s.spd * (far > 120 ? 1.7 : 1)); }
        else {
            const d = Math.hypot(tg.x - s.x, tg.y - s.y), a = Math.atan2(tg.y - s.y, tg.x - s.x);
            if (A.rng) {      // 遠距離：離れて撃つ
                if (d > A.rng) goto(tg.x, tg.y, s.spd); else if (d < A.rng * 0.5) goto(s.x - Math.cos(a) * 60, s.y - Math.sin(a) * 60, s.spd);
                if (s.cd <= 0 && d <= A.rng + tg.r) { s.cd = A.cd; bolts.push({ x: s.x, y: s.y, tg: tg, vx: Math.cos(a) * 430, vy: Math.sin(a) * 430, t: 2, dmg: dmgOf(s), c: s.soul.color }); }
            } else if (A.dash) {      // 突進：間合いから一気に
                if (s.cd <= 0 && d < 330) { s.cd = A.cd; s.dash = 0.38; s.hit = false; s.dvx = Math.cos(a) * 560; s.dvy = Math.sin(a) * 560; }
                else if (d > 120) goto(tg.x, tg.y, s.spd);
            } else if (A.aoe) {      // 爆撃：近づいて、周囲をまとめて吹き飛ばす
                if (d > s.r + tg.r + 28) goto(tg.x, tg.y, s.spd);
                else if (s.cd <= 0) { s.cd = A.cd; const R = 105; fxs.push({ k: 'ring', x: s.x, y: s.y, r: R, t: 0.35, c: '#ffb04a' }); B.enemies().forEach(e => { if (alive(e) && Math.hypot(e.x - s.x, e.y - s.y) <= R + e.r) spHit(e, dmgOf(s) * 1.4, 0, 0); }); }
            } else {      // 近接
                if (d > s.r + tg.r + 12) goto(tg.x, tg.y, s.spd);
                else if (s.cd <= 0) { s.cd = A.cd; fxs.push({ k: 'slash', x: tg.x, y: tg.y, t: 0.2, c: s.soul.color }); spHit(tg, dmgOf(s), Math.cos(a) * 60, Math.sin(a) * 60); }
            }
        }
        s.x = Math.max(16, Math.min(W.w - 16, s.x)); s.y = Math.max(16, Math.min(W.h - 16, s.y));
        // 敵の弾に当たる
        const ref = B.refHp ? B.refHp() : 100;
        B.eBullets().forEach(b => { if (b.life > 0 && Math.hypot(b.x - s.x, b.y - s.y) < (b.r || 7) + s.r * 0.8) { b.life = 0; hurtSpirit(s, num(b.dmg, 0.05) * ref * 0.85); } });
    }
    function updateBolts(dt) {
        for (let i = bolts.length - 1; i >= 0; i--) {
            const b = bolts[i]; b.t -= dt;
            if (alive(b.tg)) { const a = Math.atan2(b.tg.y - b.y, b.tg.x - b.x), v = Math.hypot(b.vx, b.vy); b.vx += (Math.cos(a) * v - b.vx) * Math.min(1, dt * 8); b.vy += (Math.sin(a) * v - b.vy) * Math.min(1, dt * 8); }
            b.x += b.vx * dt; b.y += b.vy * dt;
            let done = b.t <= 0;
            if (!done) { const hit = B.enemies().find(e => alive(e) && Math.hypot(e.x - b.x, e.y - b.y) < e.r + 8); if (hit) { spHit(hit, b.dmg, b.vx * 0.1, b.vy * 0.1); done = true; } }
            if (done) bolts.splice(i, 1);
        }
    }

    // ---------- 憑依 ----------
    function possessSec() { return POSSESS_SEC * (perkId() === 'sum_vessel' ? 2 : 1); }
    function togglePossess() {
        if (!B || !B.isRun() || B.me().dead) return;
        if (POS) { endPossess(false); return; }
        if (!spawned) spawnAll();
        const cand = SP.filter(s => s.down <= 0 && !s.possessed);
        if (!cand.length) { B.popup('憑依できる精霊がいない', B.me().x, B.me().y - 40, '#ffb0b0'); return; }
        const s = cand[posIdx++ % cand.length];
        s.possessed = true; const sec = possessSec();
        POS = { s: s, t: sec, max: sec, pool: s.hp, pmax: s.maxHp, shock: 1.2, atk: s.S.atkM, spd: Math.max(0.8, Math.min(1.7, s.S.spdM)) };
        B.popup('👻 ' + s.soul.name + ' に憑依！', B.me().x, B.me().y - 50, '#d8b4ff'); B.ring(B.me().x, B.me().y, 90, '#b46bff');
    }
    function endPossess(down) {
        if (!POS) return; const s = POS.s, me = B.me();
        s.possessed = false; s.x = me.x + 30; s.y = me.y; s.hp = Math.max(1, POS.pool);
        if (down) { spiritDown(s); } else B.popup('憑依が解けた', me.x, me.y - 40, '#d8b4ff');
        POS = null;
        if (perkId() === 'sum_vessel' && !me.dead) B.stunSelf(2);      // パーク「器の覚醒」の代償
    }
    // 受けるダメージを、憑依した精霊が肩代わりする（残ったダメージは0＝1回の被弾で、解けるだけ）
    function absorb(dmg) {
        if (!POS) return dmg;
        const me = B.me(); POS.pool -= dmg; B.popup('👻-' + Math.round(dmg), me.x, me.y - 30, '#d8b4ff');
        if (POS.pool <= 0) endPossess(true);
        return 0;
    }

    // ---------- 戦闘エンジンから呼ばれる ----------
    // ---------- 通信：自分の精霊の位置を送る／ほかの人の精霊を受け取る ----------
    const col = c => (typeof c === 'string' && /^#[0-9a-fA-F]{3,8}$/.test(c)) ? c : '#bfe8ff';
    function netSend() {
        if (!B || !B.net) return;
        const list = SP.filter(s => !s.possessed).map(s => [s.soul.icon, s.soul.color, Math.round(s.x), Math.round(s.y), Math.round(100 * Math.max(0, s.hp) / s.maxHp), Math.round(s.r), s.down > 0 ? 1 : 0, s.soul.star]);
        const p = POS ? [POS.s.soul.icon, Math.round(100 * Math.max(0, POS.pool) / POS.pmax)] : 0;
        const sig = list.length + '|' + (p ? 1 : 0);
        if (!list.length && !p && netSig === '0|0') return;      // 何もないまま、送り続けない
        netSig = sig; B.net('sp', { l: list, p: p });
    }
    function netRecv(from, d) {
        if (!B || !d || !B.allies || !B.allies()[from]) return;
        const l = (Array.isArray(d.l) ? d.l : []).slice(0, 6).map(a => {
            if (!Array.isArray(a)) return null;
            return { ic: String(a[0] || '👻').slice(0, 8), c: col(a[1]), x: num(+a[2]), y: num(+a[3]), hp: Math.max(0, Math.min(100, num(+a[4]))), r: Math.max(8, Math.min(40, num(+a[5], 14))), dn: a[6] ? 1 : 0, st: Math.max(1, Math.min(MAX_STAR, a[7] | 0 || 1)) };
        }).filter(Boolean);
        const old = REM[from] ? REM[from].l : [];
        l.forEach((q, i) => { const o = old[i]; q.dx = o ? o.dx : q.x; q.dy = o ? o.dy : q.y; });      // dx,dy：いま描いている位置（目標へなめらかに近づく）
        const p = Array.isArray(d.p) ? { ic: String(d.p[0] || '👻').slice(0, 8), hp: Math.max(0, Math.min(100, num(+d.p[1]))) } : null;
        REM[from] = { l: l, p: p, at: Date.now() };
    }
    function updateRemote(dt) {
        const al = B.allies ? B.allies() : {}, now = Date.now();
        Object.keys(REM).forEach(id => {
            const r = REM[id]; if (!al[id] || now - r.at > 2000) { delete REM[id]; return; }
            const k = Math.min(1, dt * 12);
            r.l.forEach(q => { if (Math.hypot(q.x - q.dx, q.y - q.dy) > 400) { q.dx = q.x; q.dy = q.y; } else { q.dx += (q.x - q.dx) * k; q.dy += (q.y - q.dy) * k; } });
        });
    }

    function update(dt) {
        if (!B) return;
        updateRemote(dt);      // ほかのプレイヤーの精霊は、自分がサモナーでなくても見える
        if (!active()) { if (SP.length) { SP = []; bolts = []; POS = null; netSend(); } return; }
        if (!inRun()) return;
        t += dt; netT -= dt; if (netT <= 0) { netT = 0.125; netSend(); }
        if (!spawned) spawnAll();
        const me = B.me();
        if (POS) {
            POS.t -= dt; POS.shock -= dt;
            if (me.dead || POS.t <= 0) endPossess(false);
            else if (POS.shock <= 0) {      // 憑依中は、周囲に衝撃波
                POS.shock = 2.5; const R = 120; B.ring(me.x, me.y, R, '#b46bff');
                B.enemies().forEach(e => { if (alive(e) && Math.hypot(e.x - me.x, e.y - me.y) <= R + e.r) spHit(e, B.unitDmg() * 0.6 * (0.8 + POS.atk * 0.4), 0, 0); });
            }
        }
        SP.forEach(s => {
            if (s.possessed) return;
            if (s.down > 0) { s.down -= dt; if (s.down <= 0) { s.hp = s.maxHp * 0.6; s.x = me.x; s.y = me.y; B.popup('✨ ' + s.soul.name + ' が戻った', me.x, me.y - 40, '#bfe8ff'); } return; }
            if (me.dead) return;
            updateSpirit(s, dt);
        });
        updateBolts(dt);
        for (let i = fxs.length - 1; i >= 0; i--) { fxs[i].t -= dt; if (fxs[i].t <= 0) fxs.splice(i, 1); }
    }
    function onKill(ev) {
        if (!B || !ev || !ev.nm || ev.echo || ev.sp || POS) return;
        const u = unique(); if (!u) return;
        const tier = ev.bs ? 2 : (ev.elite ? 1 : 0);
        let p = DROP[tier] * (u.scale < 1 ? 0.5 : 1);
        if (perkId() === 'sum_hunter' && tier < 2) p *= 2;
        if (Math.random() >= p) return;
        const r = gainSoul(ev); if (!r) return; const me = B.me();
        B.popup('🔮 ソウル獲得：' + r.soul.name + (r.isNew ? '（NEW）' : ' ★' + r.soul.star), me.x, me.y - 62, '#d8b4ff');
    }
    function dealMul(e, dmg, o) {
        if (!B || (o && o.sp) || SPIRIT) return dmg;
        if (POS) dmg *= 1 + 0.35 * POS.atk + (perkId() === 'sum_vessel' ? 0.5 : 0);
        if (perkId() === 'sum_bond') dmg *= 1 + Math.min(0.4, 0.1 * countAlive());
        return dmg;
    }
    const moveMul = () => POS ? POS.spd : 1;
    const skillBonus = () => active() ? countAlive() * 0.03 * (unique().scale || 1) : 0;

    // ---------- 職業の「形」 ----------
    function callAll(ctx, H) {
        if (!inRun()) return; if (!spawned) spawnAll(); const me = B.me(), m = H.mk(ctx);
        SP.forEach((s, i) => {
            if (s.possessed) return;
            if (s.down > 0) { s.down = 0; s.hp = s.maxHp * 0.5; }
            const a = i * Math.PI / 2; s.x = me.x + Math.cos(a) * 70; s.y = me.y + Math.sin(a) * 70;
            s.hp = Math.min(s.maxHp, s.hp + s.maxHp * CALL_HEAL); s.rush = 6; s.dash = 0;
            B.ring(s.x, s.y, 80, s.soul.color); if (ctx.hasDmg) m.circle(s.x, s.y, 90, 0.6);
        });
        B.popup('🌀 精霊召喚', me.x, me.y - 50, '#bfe8ff');
    }
    function burst(ctx, H) {
        if (!inRun()) return; if (!spawned) spawnAll(); const m = H.mk(ctx), used = [];
        const list = aliveSp(); if (!list.length) { B.popup('精霊がいない', B.me().x, B.me().y - 40, '#ffb0b0'); return; }
        list.forEach(s => {
            let tg = B.enemies().filter(e => alive(e) && used.indexOf(e) < 0 && Math.hypot(e.x - s.x, e.y - s.y) <= 560).sort((a, b) => Math.hypot(a.x - s.x, a.y - s.y) - Math.hypot(b.x - s.x, b.y - s.y))[0];
            if (!tg) tg = B.nearestEnemy(s.x, s.y, 560); if (!tg) return;
            used.push(tg); fxs.push({ k: 'beam', x: s.x, y: s.y, x2: tg.x, y2: tg.y, t: 0.3, c: s.soul.color });
            m.hit(tg, 0.7 + 0.3 * s.S.atkM);
        });
    }
    function regForms() {
        const H = global.ClassForms && global.ClassForms.H; if (!H || !H.IMPL) return;
        H.IMPL.sum_call = function (ctx) { callAll(ctx, H); };
        H.IMPL.sum_possess = function () { togglePossess(); };
        H.IMPL.sum_burst = function (ctx) { burst(ctx, H); };
    }
    regForms();

    // ---------- 描画（世界座標） ----------
    function drawRemote(c) {
        const al = B.allies ? B.allies() : {};
        c.save(); c.textAlign = 'center'; c.textBaseline = 'middle';
        Object.keys(REM).forEach(id => {
            const r = REM[id], who = al[id]; if (!who) return;
            r.l.forEach(q => {
                if (q.dn) { c.globalAlpha = 0.4; c.font = '16px sans-serif'; c.fillText('💤', q.dx, q.dy); c.globalAlpha = 1; return; }
                c.fillStyle = q.c; c.globalAlpha = 0.22; c.beginPath(); c.arc(q.dx, q.dy, q.r + 4, 0, 6.283); c.fill(); c.globalAlpha = 1;
                c.font = (q.r * 1.7) + 'px sans-serif'; c.fillStyle = '#fff'; c.fillText(q.ic, q.dx, q.dy);
                const w = q.r * 2; c.fillStyle = 'rgba(0,0,0,.6)'; c.fillRect(q.dx - w / 2, q.dy - q.r - 9, w, 4); c.fillStyle = '#7fe0ff'; c.fillRect(q.dx - w / 2, q.dy - q.r - 9, w * q.hp / 100, 4);
                if (q.st > 1) { c.font = 'bold 9px sans-serif'; c.fillStyle = '#ffe08a'; c.fillText('★' + q.st, q.dx, q.dy + q.r + 8); }
            });
            if (r.p && !who.dead) {      // 憑依中：仲間の体に精霊をかぶせる
                const rr = (who.r || 16);
                c.strokeStyle = '#b46bff'; c.lineWidth = 3; c.globalAlpha = 0.7; c.beginPath(); c.arc(who.x, who.y, rr + 8, 0, 6.283); c.stroke(); c.globalAlpha = 1;
                c.font = '22px sans-serif'; c.fillText(r.p.ic, who.x, who.y - rr - 26);
                const w = 54, y = who.y - rr - 14; c.fillStyle = 'rgba(0,0,0,.65)'; c.fillRect(who.x - w / 2, y, w, 5); c.fillStyle = '#b46bff'; c.fillRect(who.x - w / 2, y, w * r.p.hp / 100, 5);
            }
        });
        c.restore();
    }
    function draw(c) {
        if (!B || !B.isRun()) return;
        drawRemote(c);
        if (!active()) return;
        const me = B.me();
        c.save(); c.textAlign = 'center'; c.textBaseline = 'middle';
        fxs.forEach(f => {
            const k = Math.max(0, f.t / 0.35); c.globalAlpha = Math.min(1, k + 0.2);
            if (f.k === 'beam') { c.strokeStyle = f.c || '#d8b4ff'; c.lineWidth = 5; c.beginPath(); c.moveTo(f.x, f.y); c.lineTo(f.x2, f.y2); c.stroke(); }
            else if (f.k === 'ring') { c.strokeStyle = f.c; c.lineWidth = 4; c.beginPath(); c.arc(f.x, f.y, f.r * (1 - k * 0.5), 0, 6.283); c.stroke(); }
            else if (f.k === 'slash') { c.strokeStyle = f.c || '#fff'; c.lineWidth = 4; c.beginPath(); c.arc(f.x, f.y, 18, -0.8, 0.8); c.stroke(); }
        });
        c.globalAlpha = 1;
        bolts.forEach(b => { c.fillStyle = b.c || '#bfe8ff'; c.globalAlpha = 0.9; c.beginPath(); c.arc(b.x, b.y, 6, 0, 6.283); c.fill(); });
        c.globalAlpha = 1;
        SP.forEach(s => {
            if (s.possessed) return;
            if (s.down > 0) { c.globalAlpha = 0.45; c.font = '16px sans-serif'; c.fillText('💤', s.x, s.y); c.font = 'bold 10px sans-serif'; c.fillStyle = '#d8d8e8'; c.fillText(Math.ceil(s.down) + 's', s.x, s.y + 14); c.globalAlpha = 1; return; }
            c.fillStyle = s.soul.color; c.globalAlpha = 0.22 + (s.rush > 0 ? 0.2 : 0); c.beginPath(); c.arc(s.x, s.y, s.r + 4, 0, 6.283); c.fill(); c.globalAlpha = 1;
            c.font = (s.r * 1.7) + 'px sans-serif'; c.fillStyle = '#fff'; if (s.flash > 0) c.globalAlpha = 0.6; c.fillText(s.soul.icon, s.x, s.y); c.globalAlpha = 1;
            const w = s.r * 2; c.fillStyle = 'rgba(0,0,0,.6)'; c.fillRect(s.x - w / 2, s.y - s.r - 9, w, 4); c.fillStyle = '#7fe0ff'; c.fillRect(s.x - w / 2, s.y - s.r - 9, w * Math.max(0, s.hp / s.maxHp), 4);
            if (s.soul.star > 1) { c.font = 'bold 9px sans-serif'; c.fillStyle = '#ffe08a'; c.fillText('★' + s.soul.star, s.x, s.y + s.r + 8); }
        });
        if (POS && !me.dead) {      // 憑依中：自分に精霊をかぶせる
            c.strokeStyle = '#b46bff'; c.lineWidth = 3; c.globalAlpha = 0.7; c.beginPath(); c.arc(me.x, me.y, me.r + 8 + Math.sin(t * 8) * 2, 0, 6.283); c.stroke(); c.globalAlpha = 1;
            c.font = '22px sans-serif'; c.fillText(POS.s.soul.icon, me.x, me.y - me.r - 26);
            const w = 54, y = me.y - me.r - 14; c.fillStyle = 'rgba(0,0,0,.65)'; c.fillRect(me.x - w / 2, y, w, 5); c.fillStyle = '#b46bff'; c.fillRect(me.x - w / 2, y, w * Math.max(0, POS.pool / POS.pmax), 5);
            c.fillStyle = '#ffe08a'; c.fillRect(me.x - w / 2, y + 6, w * Math.max(0, POS.t / POS.max), 3);
        }
        c.restore();
    }

    // ============================================================
    //  編成の画面（職業の画面に出る）
    // ============================================================
    function panelHtml() {
        const all = souls(), ids = partyIds(), by = {}; all.forEach(s => { by[s.id] = s; });
        const sel = ids.filter(id => by[id]).slice(0, MAX_PARTY);
        let used = 0; sel.forEach(id => { used += costOf(by[id]); });
        let capTxt = '';
        try { const C = global.SBCost, b = C.breakdown(global.HW.load(), C.totalOf(C.player())); capTxt = '　装備とスキルを含めた合計 <b>' + b.cost + ' / 上限 ' + b.cap + '</b>' + (b.over ? ' <span style="color:#ff9a9a">⚠ 超過</span>' : ''); } catch (e) { /* 上限が読めなくても表示する */ }
        let h = '<div class="cl-perks" id="sumPanel"><b>🔮 ソウルと精霊の編成</b> <span class="cl-tag">最大' + MAX_PARTY + '体</span>' +
            '<div style="font-size:.76rem;color:#c9b8f0;margin:4px 0">編成 ' + sel.length + '/' + MAX_PARTY + '　精霊のコスト <b>' + (Math.round(used * 10) / 10) + '</b>' + capTxt + '</div>' +
            '<div style="font-size:.72rem;color:#9aa6c4;margin-bottom:6px">サモナーの状態で敵を倒すと、ソウルを得ることがあります。何も編成しないときは、無料の「ウィスプ」がついてきます。</div>';
        if (!all.length) h += '<div style="font-size:.78rem;color:#9aa6c4">まだソウルがありません。ステージで敵を倒して集めましょう。</div>';
        h += '<div class="cl-perk-grid">';
        all.slice().sort((a, b) => (b.tier - a.tier) || (b.star - a.star) || a.name.localeCompare(b.name)).forEach(s => {
            const on = sel.indexOf(s.id) >= 0, S = statsOf(s), A = ARCH[s.arch] || ARCH.chaser;
            h += '<button class="cl-perk ' + (on ? 'done' : '') + '" data-soul="' + esc(s.id) + '"><b>' + esc(s.icon) + ' ' + esc(s.name) + ' <span style="color:#ffe08a">' + '★'.repeat(s.star) + '</span></b>' +
                TIER[s.tier].n + '・' + A.n + '　HP×' + S.hpM.toFixed(2) + ' 攻×' + S.atkM.toFixed(2) + ' 速×' + S.spdM.toFixed(2) + '<br>コスト <b>' + costOf(s) + '</b>　' + (on ? '編成中（クリックで外す）' : 'クリックで編成') + '</button>';
        });
        h += '</div><div id="sumMsg" style="font-size:.78rem;color:#ff9a9a;min-height:1em"></div></div>';
        return h;
    }
    function bindPanel(root, rerender) {
        const msg = root.querySelector('#sumMsg');
        root.querySelectorAll('[data-soul]').forEach(b => b.addEventListener('click', () => {
            const id = b.dataset.soul, ids = partyIds().filter(x => souls().some(s => s.id === x));
            let next;
            if (ids.indexOf(id) >= 0) next = ids.filter(x => x !== id);
            else { if (ids.length >= MAX_PARTY) { if (msg) msg.textContent = '編成できるのは最大' + MAX_PARTY + '体です。先にどれかを外してください。'; return; } next = ids.concat([id]); }
            const r = setParty(next);
            if (!r.ok) { if (msg) msg.textContent = r.msg; return; }
            rerender();
        }));
    }

    const API = { MAX_PARTY: MAX_PARTY, souls: souls, party: party, costOf: costOf, costItems: costItems, removeFromParty: removeFromParty, setParty: setParty, checkParty: checkParty,
        panelHtml: panelHtml, bindPanel: bindPanel, active: active, setup: setup, update: update, draw: draw, onKill: onKill, dealMul: dealMul, moveMul: moveMul, absorb: absorb,
        possessed: () => !!POS, netRecv: netRecv, aliveCount: countAlive, skillBonus: skillBonus, regForms: regForms, _state: () => ({ SP: SP, POS: POS }) };
    global.Summoner = API; global.SBSummoner = API;
})(typeof window !== 'undefined' ? window : globalThis);
