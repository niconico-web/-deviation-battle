// ============================================================
// quest-boss.js ― クエスト発注システム：ボスの「細かい攻撃」と「特殊能力」を動かす部分
//  ・practice.js から create(エンジンの部品) で組み立てて使う。ゲーム本体には触らず、渡された部品（予告線・弾・敵の生成・ダメージなど）だけで動く
//  ・ステップ（qarea 範囲 / qbul 弾 / qsum 手下 / qmove 移動 / qfx 自分への効果）は、技の中でも、特殊能力の中でも、同じものが動く
//  ・特殊能力＝トリガー（いつ）× ステップのリスト（何をする）。ボスごとに e.qs に状態を持つ
//  ・形と数字の範囲は quest-schema.js（受け取った設計図は、ここに来る前に必ず検査されている）
// ============================================================
(function () {
    'use strict';
    const D = Math.PI / 180, TAU = Math.PI * 2;
    function create(E) {
        const clamp = E.clamp, rnd = E.rnd, dist = E.dist;
        const W = () => E.W(), H = () => E.H();
        const cl = (x, y) => ({ x: clamp(x, 50, W() - 50), y: clamp(y, 50, H() - 50) });
        let zones = [], zid = 0;

        // ---------- 状態 ----------
        function init(e, bd) {
            const S = window.QuestSchema;
            e.qs = { ab: (bd.qab || []).map((a) => ({ def: a, done: false, next: a.trig === 'every' ? a.first : 0, cdAt: 0, steps: S.toSteps({ actions: a.actions }) })), run: [], buf: [], mv: null, cast: null, shield: 0, shMax: 0, arm: 0, reg: 0, refl: 0, reflCd: 0, inv: 0 };
            e.qd = 1;
        }
        function popup(e, text, c, big) { E.popup({ x: e.x, y: e.y - e.r - 20, t: 1.0, text: text, c: c || '#fff', big: !!big }); }
        const target = () => { const al = E.alivePlayersPos(); return al.length ? al[0] : null; };

        // ---------- 自分への効果 ----------
        function addBuff(e, kind, v, dur) {
            const qs = e.qs; if (!qs) return;
            const b = { k: kind, v: v, t: dur > 0 ? dur : Infinity };
            if (kind === 'armor') qs.arm = Math.min(0.9, qs.arm + v / 100);
            else if (kind === 'regen') qs.reg += v / 100;
            else if (kind === 'dmgUp') e.qd = (e.qd || 1) * (1 + v / 100);
            else if (kind === 'speedUp') e.spd *= (1 + v / 100);
            else if (kind === 'reflect') qs.refl += v;
            else if (kind === 'shield') { qs.shield = e.maxHp * v / 100; qs.shMax = qs.shield; }
            else if (kind === 'invuln') { qs.inv = Math.max(qs.inv, dur || 3); e.inv = true; return; }
            qs.buf.push(b);
        }
        function endBuff(e, b) {
            const qs = e.qs;
            if (b.k === 'armor') qs.arm = Math.max(0, qs.arm - b.v / 100);
            else if (b.k === 'regen') qs.reg = Math.max(0, qs.reg - b.v / 100);
            else if (b.k === 'dmgUp') e.qd = (e.qd || 1) / (1 + b.v / 100);
            else if (b.k === 'speedUp') e.spd /= (1 + b.v / 100);
            else if (b.k === 'reflect') qs.refl = Math.max(0, qs.refl - b.v);
            else if (b.k === 'shield') qs.shield = 0;
        }
        const EFF_NAME = { heal: '💚 回復', shield: '🛡 バリア', invuln: '✨ 無敵', armor: '🪨 防御アップ', regen: '💚 自然回復', dmgUp: '🔥 攻撃力アップ', speedUp: '💨 加速', reflect: '🪞 反射' };
        function fx(e, s) {
            const qs = e.qs; if (!qs) return;
            const ek = s.ek;
            if (ek === 'heal') { e.hp = Math.min(e.maxHp, e.hp + e.maxHp * s.v / 100); }
            else if (ek === 'cast') { qs.cast = { idx: Math.max(0, (s.mv | 0) - 1), now: !!s.now }; return; }
            else if (ek === 'announce') { E.announce(s.text || '…', 1600); return; }
            else addBuff(e, ek, s.v, s.dur);
            E.fxPush({ k: 'ring', x: e.x, y: e.y, r: 0, max: e.r * 2.2, t: 0.5, life: 0.5, c: ek === 'heal' ? '#7aff9a' : '#7fd8ff', fill: true });
            popup(e, (EFF_NAME[ek] || ek) + (s.text ? ' ' + s.text : ''), '#fff', true);
        }

        // ---------- 場所の決め方 ----------
        function place(s, i, n, e, P0, pv) {
            const w = W(), h = H(), sp = s.spread || 0;
            switch (s.where) {
                case 'boss': return { x: e.x, y: e.y };
                case 'predict': { const L = s.lead || 0.6; return cl(P0.x + pv.vx * L, P0.y + pv.vy * L); }
                case 'random': return cl(rnd(60, w - 60), rnd(60, h - 60));
                case 'around': return i === 0 ? { x: P0.x, y: P0.y } : cl(P0.x + rnd(-sp, sp), P0.y + rnd(-sp * 0.8, sp * 0.8));
                case 'ringp': { const a = i * TAU / n + (s.off || 0); return cl(P0.x + Math.cos(a) * sp, P0.y + Math.sin(a) * sp); }
                case 'row': { const a = Math.atan2(P0.y - e.y, P0.x - e.x), k = n > 1 ? i / (n - 1) : 0.5; return cl(e.x + Math.cos(a) * (70 + sp * k * 2), e.y + Math.sin(a) * (70 + sp * k * 2)); }
                case 'fixed': return cl(s.fx * w, s.fy * h);
                case 'edges': { const c = [[60, 60], [w - 60, 60], [60, h - 60], [w - 60, h - 60]]; const p = c[(i + (s._rot || 0)) % 4]; return { x: p[0], y: p[1] }; }
                case 'mirror': return cl(w - P0.x, h - P0.y);
                default: return sp > 0 && i > 0 ? cl(P0.x + rnd(-sp, sp), P0.y + rnd(-sp, sp)) : { x: P0.x, y: P0.y };
            }
        }
        const stOf = (s, e) => (s.st && s.st !== 'none') ? { k: s.st, v: s.sv, d: s.sd, x: e.x, y: e.y } : null;

        // ---------- 範囲攻撃 ----------
        function area(e, s, h) {
            const P0 = target(); if (!P0) return;
            const me = E.me(), pv = { vx: me.qvx || 0, vy: me.qvy || 0 }, n = Math.max(1, s.n | 0), st = stOf(s, e);
            s._rot = Math.floor(Math.random() * 4);
            for (let i = 0; i < n; i++) {
                const pos = place(s, i, n, e, P0, pv), base = Math.atan2(P0.y - pos.y, P0.x - pos.x);
                const a = base + (s.ang || 0) * D + (n > 1 && s.fan ? (i - (n - 1) / 2) * (s.fan * D) / (n - 1) : 0);
                const o = { sh: s.shape === 'circle' ? null : s.shape, a: a, arc: s.arc * D, ri: s.ri, w: s.w, qst: st, shk: s.shake || null };
                if (s.stay > 0 && s.shape !== 'cone' && s.shape !== 'line') o.qzone = { t: s.stay, dm: h.dmg, ri: s.shape === 'donut' ? s.ri : 0 };
                E.telegraph(pos.x, pos.y, s.r, s.tele * h.tm + i * (s.gap || 0), h.dmg, s.c || h.c, o);
            }
        }
        // ---------- 弾 ----------
        function bul(e, s, h) {
            const P0 = target(); if (!P0) return;
            const n = Math.max(1, s.n | 0), spd = s.spd, r = s.size, ex = {}, w = W(), hh = H();
            if (s.acc) ex.acc = s.acc; if (s.hom) ex.hom = s.hom; const st = stOf(s, e); if (st) ex.qst = st;
            const org = s.from === 'random' ? { x: rnd(80, w - 80), y: rnd(80, hh - 80) } : s.from === 'fixed' ? { x: s.fx * w, y: s.fy * hh } : { x: e.x, y: e.y };
            const aim = Math.atan2(P0.y - org.y, P0.x - org.x) + (s.ang || 0) * D, col = s.c || h.c;
            const shoot = (x, y, a, sp, life) => E.bullet(x, y, a, sp, h.dmg, r, life, col, 0, ex);
            switch (s.pattern) {
                case 'fan': for (let i = 0; i < n; i++) shoot(org.x, org.y, aim + (n > 1 ? (i - (n - 1) / 2) * (s.spread * D) / (n - 1) : 0), spd, s.life); break;
                case 'aimed': for (let i = 0; i < n; i++) shoot(org.x, org.y, aim + (n > 1 ? rnd(-s.spread * D / 2, s.spread * D / 2) : 0), spd * (1 - 0.03 * (i % 6)), s.life); break;
                case 'ringin': { const R = s.rad || 450, off = rnd(0, TAU), life = Math.max(s.life, R / spd + 0.6); for (let i = 0; i < n; i++) { const a = off + i * TAU / n; shoot(P0.x + Math.cos(a) * R, P0.y + Math.sin(a) * R, a + Math.PI, spd, life); } break; }
                case 'rainedge': { const life = Math.max(s.life, hh / spd + 0.6); for (let i = 0; i < n; i++) shoot((i + 0.5) / n * w + rnd(-30, 30), -10, Math.PI / 2 + rnd(-0.12, 0.12) + (s.ang || 0) * D, spd, life); break; }
                case 'randdir': for (let i = 0; i < n; i++) shoot(org.x, org.y, rnd(0, TAU), spd * rnd(0.7, 1.1), s.life); break;
                default: { const off = (s.off != null ? s.off : rnd(0, TAU)) + (s.ang || 0) * D; for (let i = 0; i < n; i++) shoot(org.x, org.y, off + i * TAU / n, spd, s.life); }
            }
        }
        // ---------- 手下 ----------
        function spawnMob(x, y, idx, hpMul) {
            const defs = E.stage().enemies; if (!defs || !defs.length || E.enemies().length >= 40) return;
            const mm = E.spawnEnemy(defs[Math.min(Math.max(0, idx), defs.length - 1)], x, y, false);
            mm.hp = mm.maxHp = Math.max(1, Math.round(mm.maxHp * (hpMul || 1)));
            E.pushOutOfRocks(mm, mm.r);
        }
        function sum(e, s, h) {
            const defs = E.stage().enemies, P0 = target() || { x: W() / 2, y: H() / 2 }; if (!defs || !defs.length) return;
            const idx = s.mob < 0 ? Math.floor(Math.random() * defs.length) : Math.min(s.mob, defs.length - 1), n = Math.round(s.n * (h.en ? 1.3 : 1)), sp = s.spread;
            for (let i = 0; i < n; i++) {
                let p;
                if (s.where === 'player') { const a = rnd(0, TAU); p = cl(P0.x + Math.cos(a) * sp, P0.y + Math.sin(a) * sp); }
                else if (s.where === 'random') p = cl(rnd(60, W() - 60), rnd(60, H() - 60));
                else if (s.where === 'edges') { const side = Math.floor(Math.random() * 4); p = side === 0 ? { x: rnd(60, W() - 60), y: 60 } : side === 1 ? { x: rnd(60, W() - 60), y: H() - 60 } : side === 2 ? { x: 60, y: rnd(60, H() - 60) } : { x: W() - 60, y: rnd(60, H() - 60) }; }
                else if (s.where === 'ringb') { const a = i * TAU / n; p = cl(e.x + Math.cos(a) * sp, e.y + Math.sin(a) * sp); }
                else { const a = rnd(0, TAU), d = rnd(0, sp); p = cl(e.x + Math.cos(a) * d, e.y + Math.sin(a) * d); }
                if (s.tele > 0) E.telegraph(p.x, p.y, 40, s.tele * h.tm, 0, '#ffd36a', { sh: 'portal', qsum: { mob: idx, hp: s.hp } });
                else spawnMob(p.x, p.y, idx, s.hp);
            }
        }
        // ---------- ボスの移動 ----------
        function move(e, s, h) {
            const qs = e.qs; if (!qs) return;
            const P0 = target(), me = E.me(), w = W(), hh = H();
            if (!P0 && /^(tp_near|tp_behind|tp_mirror|dash|leap|swap)/.test(s.mode)) return;
            const m = s.mode, ux = P0 ? (P0.x - e.x) : 0, uy = P0 ? (P0.y - e.y) : 0, ul = Math.hypot(ux, uy) || 1;
            let t;
            if (m === 'tp_near') { const a = rnd(0, TAU); t = cl(P0.x + Math.cos(a) * s.dist, P0.y + Math.sin(a) * s.dist); }
            else if (m === 'tp_behind') t = cl(P0.x + ux / ul * s.dist, P0.y + uy / ul * s.dist);
            else if (m === 'tp_center') t = { x: w / 2, y: hh / 2 };
            else if (m === 'tp_random') t = cl(rnd(80, w - 80), rnd(80, hh - 80));
            else if (m === 'tp_fixed') t = cl(s.fx * w, s.fy * hh);
            else if (m === 'tp_mirror') t = cl(w - P0.x, hh - P0.y);
            else if (m === 'dash_to') t = cl(e.x + ux / ul * Math.min(s.dist, ul), e.y + uy / ul * Math.min(s.dist, ul));
            else if (m === 'dash_away') t = cl(e.x - ux / ul * s.dist, e.y - uy / ul * s.dist);
            else if (m === 'leap') t = cl(P0.x, P0.y);
            else if (m === 'swap') {
                const ox = e.x, oy = e.y; E.fxPush({ k: 'ring', x: ox, y: oy, r: 0, max: 140, t: 0.4, life: 0.4, c: '#d9a0ff', fill: true });
                const p = cl(me.x, me.y); e.x = p.x; e.y = p.y; me.x = clamp(ox, 30, w - 30); me.y = clamp(oy, 30, hh - 30); me.inv = Math.max(me.inv || 0, 0.35);
                E.fxPush({ k: 'ring', x: e.x, y: e.y, r: 0, max: 160, t: 0.45, life: 0.45, c: '#d9a0ff', fill: true }); E.shake(5, 0.2);
                if (s.land > 0) E.telegraph(e.x, e.y, s.land, s.tele * h.tm, h.dmg, s.c || h.c);
                return;
            }
            if (m.indexOf('tp') === 0) {
                E.fxPush({ k: 'ring', x: e.x, y: e.y, r: 0, max: 150, t: 0.4, life: 0.4, c: '#ffe9a0', fill: true });
                e.x = t.x; e.y = t.y; E.fxPush({ k: 'ring', x: e.x, y: e.y, r: 0, max: 200, t: 0.45, life: 0.45, c: '#ff5a6a', fill: true }); E.shake(5, 0.18);
                if (s.land > 0) E.telegraph(e.x, e.y, s.land, s.tele * h.tm, h.dmg, s.c || h.c);
            } else {
                qs.mv = { sx: e.x, sy: e.y, tx: t.x, ty: t.y, el: 0, dur: Math.max(0.1, s.dur), leap: m === 'leap' };
                const lr = s.land > 0 ? s.land : (m === 'leap' ? 150 : 0);
                if (lr > 0) E.telegraph(t.x, t.y, lr, qs.mv.dur + 0.02, h.dmg, s.c || h.c);
            }
        }

        // ---------- ステップの入口 ----------
        function step(e, m, s) {
            const en = e.enraged, k = E.ed(e) * (en ? 1.15 : 1), h = { en: en, dmg: k * (s.dm || 0), tm: en ? 0.85 : 1, c: E.bcol(e) };
            if (s.k === 'qarea') area(e, s, h); else if (s.k === 'qbul') bul(e, s, h); else if (s.k === 'qsum') sum(e, s, h); else if (s.k === 'qmove') move(e, s, h); else if (s.k === 'qfx') fx(e, s);
        }

        // ---------- プレイヤーへの状態異常 ----------
        function status(st) {
            const me = E.me(); if (!st || me.dead) return;
            const w = W(), hh = H(), v = st.v || 0;
            switch (st.k) {
                case 'stun': E.stunMe(Math.max(0.3, v || 1.5)); break;
                case 'slow': me.qslowT = Math.max(me.qslowT || 0, st.d || 3); me.qslowMul = 1 - clamp((v || 40) / 100, 0.05, 0.8); E.popup({ x: me.x, y: me.y - 30, t: 0.9, text: '🐌 鈍足', c: '#9fc8ff' }); break;
                case 'poison': me.poisonT = Math.max(me.poisonT || 0, st.d || 4); me.poisonDps = Math.max(me.poisonDps || 0, me.maxHp * clamp((v || 2) / 100, 0.005, 0.1)); E.popup({ x: me.x, y: me.y - 30, t: 0.9, text: '☠ 毒', c: '#b0ff7a' }); break;
                case 'silence': me.silT = Math.max(me.silT || 0, st.d || 3); E.popup({ x: me.x, y: me.y - 30, t: 0.9, text: '🤐 沈黙', c: '#e0b0ff' }); break;
                case 'pull': case 'push': { const dx = st.x - me.x, dy = st.y - me.y, d = Math.hypot(dx, dy) || 1, k = st.k === 'pull' ? Math.min(v, Math.max(0, d - 40)) / d : -v / d; me.x = clamp(me.x + dx * k, 30, w - 30); me.y = clamp(me.y + dy * k, 30, hh - 30); E.pushOutOfRocks(me, me.r); break; }
                case 'tp': { for (let i = 0; i < 8; i++) { const x = rnd(80, w - 80), y = rnd(80, hh - 80); if (dist(x, y, me.x, me.y) > 350) { me.x = x; me.y = y; break; } } E.pushOutOfRocks(me, me.r); me.inv = Math.max(me.inv || 0, 0.3); break; }
                case 'swap': { const b = E.enemies().find((o) => o.boss && o.hp > 0); if (b) { const ox = me.x, oy = me.y; me.x = clamp(b.x, 30, w - 30); me.y = clamp(b.y, 30, hh - 30); b.x = clamp(ox, 50, w - 50); b.y = clamp(oy, 50, hh - 50); me.inv = Math.max(me.inv || 0, 0.35); } break; }
            }
        }

        // ---------- 残り続ける範囲 ----------
        function zoneAdd(t) { if (zones.length >= 10) zones.shift(); zones.push({ id: zid++, x: t.x, y: t.y, r: t.r, t: t.qzone.t, max: t.qzone.t, dm: t.qzone.dm, ri: t.qzone.ri || 0, c: t.c, cd: 0.4 }); }
        function zonesTick(dt) {
            const me = E.me();
            zones = zones.filter((z) => { z.t -= dt; z.cd -= dt; if (z.t <= 0) return false; if (z.cd <= 0 && !me.dead) { const d = dist(me.x, me.y, z.x, z.y); if (d < z.r + me.r && d > z.ri - me.r) { z.cd = 0.7; if (z.dm > 0) E.hurtMe(z.dm * 0.45); } } return true; });
        }
        function drawZones(ctx) {
            const tn = performance.now() / 1000;
            zones.forEach((z) => { ctx.save(); ctx.globalAlpha = 0.18 + 0.1 * Math.sin(tn * 5 + z.id) + (z.t < 1 ? -0.1 : 0); ctx.fillStyle = z.c || '#ff5a5a'; ctx.beginPath(); ctx.arc(z.x, z.y, z.r, 0, 7); if (z.ri > 0) ctx.arc(z.x, z.y, z.ri, 0, 7, true); ctx.fill(); ctx.globalAlpha = 0.6; ctx.strokeStyle = z.c || '#ff5a5a'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(z.x, z.y, z.r, 0, 7); ctx.stroke(); ctx.restore(); });
            E.enemies().forEach((b) => { if (b.qs && b.hp > 0 && b.qs.shield > 0) { ctx.save(); ctx.globalAlpha = 0.35 + 0.3 * (b.qs.shield / Math.max(1, b.qs.shMax)); ctx.strokeStyle = '#7fd8ff'; ctx.lineWidth = 5; ctx.beginPath(); ctx.arc(b.x, b.y, b.r + 10, 0, 7); ctx.stroke(); ctx.restore(); } });
        }

        // ---------- 毎フレーム ----------
        function fire(e, a) {
            const qs = e.qs;
            if (a.def.say) E.announce('✨ ' + a.def.name, 1500);
            const me = E.me(), P0 = target();
            qs.run.push({ t0: E.time(), i: 0, steps: a.steps, m: { ang: P0 ? Math.atan2(P0.y - e.y, P0.x - e.x) : 0, act: null, wAng: null } });
        }
        function tick(e, dt) {
            const qs = e.qs, now = E.time(), me = E.me();
            // 能力のきっかけ
            const hpP = e.hp / e.maxHp * 100, myP = me.maxHp ? me.hp / me.maxHp * 100 : 100;
            qs.ab.forEach((a) => {
                const d = a.def;
                if (d.trig === 'start') { if (!a.done && now >= 0.4) { a.done = true; fire(e, a); } }
                else if (d.trig === 'hp') { if (!a.done && hpP <= d.hp) { a.done = true; fire(e, a); } }
                else if (d.trig === 'time') { if (!a.done && now >= d.at) { a.done = true; fire(e, a); } }
                else if (d.trig === 'every') { if (now >= a.next) { a.next = now + d.every; fire(e, a); } }
                else if (d.trig === 'playerlow') { if (!me.dead && myP <= d.hp && now >= a.cdAt) { a.cdAt = now + d.cd; fire(e, a); } }
            });
            // 実行中の能力のステップ
            qs.run = qs.run.filter((r) => {
                while (r.i < r.steps.length && r.steps[r.i].t <= now - r.t0) { E.execStep(e, r.m, r.steps[r.i]); r.i++; }
                return r.i < r.steps.length;
            });
            // 強化・バリアなどの時間切れ
            qs.buf = qs.buf.filter((b) => { b.t -= dt; if (b.t <= 0) { endBuff(e, b); if (b.k === 'shield') popup(e, 'バリア消滅', '#9fc8ff'); return false; } return true; });
            if (qs.inv > 0) { qs.inv -= dt; e.inv = true; if (qs.inv <= 0) e.inv = false; }
            if (qs.reg > 0 && e.hp < e.maxHp) e.hp = Math.min(e.maxHp, e.hp + e.maxHp * qs.reg * dt);
            if (qs.reflCd > 0) qs.reflCd -= dt;
            // 移動（突進・ジャンプ）
            if (qs.mv) {
                const v = qs.mv; v.el += dt; const k = Math.min(1, v.el / v.dur), ease = k * k * (3 - 2 * k);
                e.x = v.sx + (v.tx - v.sx) * ease; e.y = v.sy + (v.ty - v.sy) * ease - (v.leap ? Math.sin(k * Math.PI) * 90 : 0);
                if (k >= 1) { e.y = v.ty; qs.mv = null; E.shake(v.leap ? 7 : 3, 0.2); }
            }
            // 別の技の発動
            if (qs.cast) {
                const mv = E.moveId(qs.cast.idx), def = mv && E.moves()[mv];
                if (def && (qs.cast.now || (e.state === 0 && !e.mv))) {
                    const P0 = target(); if (qs.cast.now) { e.mv = null; e.state = 0; }
                    E.startMove(e, def, P0 ? Math.atan2(P0.y - e.y, P0.x - e.x) : 0); qs.cast = null;
                } else if (!def) qs.cast = null;
            }
        }
        function frame(dt) {
            const me = E.me();
            if (dt > 0) { if (me.qlx != null) { me.qvx = clamp((me.x - me.qlx) / dt, -700, 700) * 0.3 + (me.qvx || 0) * 0.7; me.qvy = clamp((me.y - me.qly) / dt, -700, 700) * 0.3 + (me.qvy || 0) * 0.7; } me.qlx = me.x; me.qly = me.y; }
            zonesTick(dt);
            E.enemies().forEach((e) => { if (e.boss && e.qs && e.hp > 0) tick(e, dt); });
        }
        // 攻撃を受けたとき：バリア・防御・無敵・反射・「攻撃を受けたとき」の能力。ダメージを直した d を返す（通らないなら null）
        function onHit(e, d) {
            const qs = e.qs; if (!qs) return d;
            const now = E.time();
            if (qs.inv > 0) return null;
            let dmg = d.dmg * (1 - Math.min(0.9, qs.arm));
            if (qs.shield > 0 && dmg > 0) {
                const eff = dmg * (e.takeMul || 1), ab = Math.min(qs.shield, eff); qs.shield -= ab; dmg *= (1 - ab / Math.max(1e-9, eff));
                E.fxPush({ k: 'ring', x: e.x, y: e.y, r: 0, max: e.r + 24, t: 0.15, life: 0.15, c: '#7fd8ff' });
                if (qs.shield <= 0) { qs.shield = 0; qs.buf = qs.buf.filter((b) => b.k !== 'shield'); popup(e, 'バリア破壊！', '#ffe08a', true); }
            }
            if (qs.refl > 0 && qs.reflCd <= 0) { const me = E.me(); if (!me.dead) { qs.reflCd = 0.6; E.hurtMe(qs.refl / 100 * (me.maxHp / E.refHp())); E.popup({ x: me.x, y: me.y - 34, t: 0.7, text: '🪞 反射', c: '#d9a0ff' }); } }
            qs.ab.forEach((a) => { if (a.def.trig === 'hit' && now >= a.cdAt && Math.random() * 100 < a.def.chance) { a.cdAt = now + a.def.cd; fire(e, a); } });
            return Object.assign({}, d, { dmg: dmg });
        }
        return { init: init, step: step, frame: frame, onHit: onHit, status: status, zoneAdd: zoneAdd, spawnMob: spawnMob, drawZones: drawZones, _zones: () => zones };
    }
    window.SBQuestBoss = { create: create };
})();
