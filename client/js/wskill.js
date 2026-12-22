// ============================================
// School Battle
// wskill.js（武器スキルのエンジン）
// ============================================
//  細属性のユニークスキル（神話のオリジナル武器を装備しているときだけ使える専用スキル）を動かす。
//  1つのスキルは「steps（動きの部品を、いつ・どう出すか）」の並び。部品は PR.xxx（shot / ring / beam / rain …）。
//  スキルの定義は wskill-data-*.js が WSkill.add({ id, name, desc, pal, cd, sfx, steps:[{k:'ring', t:0.3, ...}] }) で登録する。
//  ダメージの総量は BUDGET（すべてのスキルで共通）を、各部品の dmg（重み）で分け合う。実測の補正は wskill-cal.js（cal）。
//  ホスト（practice.js）が bind() で渡す手: me / foes / hit / status / shake / stop / heal / guard / haste / power / move / push / world / view
(function (G) {
    'use strict';
    const Gfx = G.WSkillGfx || (typeof require !== 'undefined' ? require('./wskill-gfx.js') : null);
    const { drawGlyph, polyPath, neon, glow, mix } = Gfx;
    const TAU = Math.PI * 2;
    const rnd = (a, b) => a + Math.random() * (b - a), ri = (a, b) => Math.floor(rnd(a, b + 1)), clamp = (v, a, b) => Math.max(a, Math.min(b, v));
    const dist = (ax, ay, bx, by) => Math.hypot(ax - bx, ay - by);
    const lerp = (a, b, k) => a + (b - a) * k, ease = k => k * k * (3 - 2 * k), easeOut = k => 1 - (1 - k) * (1 - k);
    const BUDGET = 22;      // 1回の発動で、1体の敵に与えるダメージの目安（武器の攻撃力の倍率の合計）
    const E = { host: null, ents: [], parts: [], tim: [], t: 0, bann: [], life: null, cdLeft: 0, cdMax: 0, SK: {}, CAL: {}, count: 0 };
    const H = () => E.host;

    // ---------- 共通の道具 ----------
    const col = (cx, c) => typeof c === 'string' ? c : cx.pal[(c | 0) % cx.pal.length];
    const getMe = cx => cx.remote ? cx.ghost : H().me();
    const foes = () => H().foes();
    function nearestFoe(x, y, maxD, skip) { let b = null, bd = maxD || 1e9; foes().forEach(e => { if (skip && skip.has(e)) return; const d = dist(x, y, e.x, e.y) - (e.r || 0); if (d < bd) { bd = d; b = e; } }); return b; }
    function later(sec, fn) { E.tim.push({ t: E.t + sec, fn: fn }); }
    function ent(o) { o.t = o.t || 0; o.z = o.z == null ? 1 : o.z; E.ents.push(o); return o; }
    function emit(x, y, c, n, o) {
        o = o || {}; if (E.parts.length > 900) return;
        for (let i = 0; i < n; i++) { const a = o.a != null ? o.a + rnd(-(o.arc || TAU) / 2, (o.arc || TAU) / 2) : rnd(0, TAU), sp = rnd(o.spd0 || 40, o.spd || 260); E.parts.push({ x: x + rnd(-(o.sp || 0), o.sp || 0), y: y + rnd(-(o.sp || 0), o.sp || 0), vx: Math.cos(a) * sp, vy: Math.sin(a) * sp + (o.up || 0), life: rnd((o.life || 0.6) * 0.6, o.life || 0.6), max: o.life || 0.6, col: c, size: rnd((o.size || 4) * 0.6, o.size || 4), g: o.g || null, rot: rnd(0, TAU), vr: rnd(-6, 6), grav: o.grav || 0, drag: o.drag == null ? 2.2 : o.drag }); }
    }
    function hitFoe(cx, e, m, kb, ang, fin) {
        if (cx.remote || !e || e.hp <= 0) return null; const h = H().hit(e, m, kb || 0, !!fin, ang);
        if (h && cx.sfx) H().status(e, cx.sfx, h);
        if (h && E.life && E.life.t > 0) H().heal(E.life.k);
        return h;
    }
    function org(cx, p) {
        const me = getMe(cx); let x = me.x, y = me.y; const at = p.at || 'me';
        if (at === 'cast') { x = cx.x; y = cx.y; }
        else if (at === 'foe') { const f = nearestFoe(me.x, me.y, 1400); if (f) { x = f.x; y = f.y; } else { x = me.x + Math.cos(cx.ang) * (p.d || 280); y = me.y + Math.sin(cx.ang) * (p.d || 280); } }
        else if (at === 'far') { let f = null, bd = -1; foes().forEach(e => { const d = dist(me.x, me.y, e.x, e.y); if (d > bd) { bd = d; f = e; } }); if (f) { x = f.x; y = f.y; } else { x = me.x + Math.cos(cx.ang) * 320; y = me.y + Math.sin(cx.ang) * 320; } }
        else if (at === 'cur') { x = me.x + Math.cos(cx.ang) * (p.d || 300); y = me.y + Math.sin(cx.ang) * (p.d || 300); }
        if (p.ahead) { x += Math.cos(cx.ang + (p.a || 0)) * p.ahead; y += Math.sin(cx.ang + (p.a || 0)) * p.ahead; }
        return { x: x, y: y };
    }
    function blast(cx, x, y, r, m, o) {      // 爆発（ダメージ＋見た目）
        o = o || {}; const c = col(cx, o.c || 0);
        foes().forEach(e => { if (dist(x, y, e.x, e.y) < r + (e.r || 0)) { hitFoe(cx, e, m, o.kb == null ? 140 : o.kb, Math.atan2(e.y - y, e.x - x), o.fin); if (o.pull) H().push(e, (x - e.x) * o.pull, (y - e.y) * o.pull); } });
        ent({ z: 2, life: 0.4, x: x, y: y, r: r, c: c, g: o.g, upd(dt) { this.t += dt; return this.t > this.life; }, draw(ctx) { const k = this.t / this.life; ctx.save(); ctx.globalCompositeOperation = 'lighter'; glow(ctx, this.x, this.y, this.r * (0.6 + k * 0.7), this.c, (1 - k) * 0.9); ctx.restore(); neon(ctx, this.c, 5 * (1 - k) + 1, 1 - k, () => { ctx.beginPath(); ctx.arc(this.x, this.y, this.r * easeOut(k), 0, TAU); }); } });
        emit(x, y, c, Math.min(26, 6 + Math.round(r / 12)), { spd: 120 + r * 1.6, life: 0.5, size: 5, g: o.g });
    }

    // ---------- 弾 ----------
    function spawnShot(cx, p, o, a, wait, i, tgt) {
        const spd = (p.spd || 640) * (1 + (p.sj ? rnd(-p.sj, p.sj) : 0)), s = { k: 'shot', x: o.x, y: o.y, a: a, spd: spd, wait: wait, life: p.life || 1.1, size: p.size || 14, g: p.g || 'orb', mv: p.mv || 'str', cx: cx, p: p, hit: new Set(), rot: rnd(0, TAU), ph: rnd(0, TAU), sx: o.x, sy: o.y, hist: [], i: i, tk: 0 };
        s.vx = Math.cos(a) * spd; s.vy = Math.sin(a) * spd;
        if (s.mv === 'lob') { const base = tgt ? { x: tgt.x + rnd(-50, 50), y: tgt.y + rnd(-50, 50) } : { x: o.x + Math.cos(a) * (p.d || 320), y: o.y + Math.sin(a) * (p.d || 320) }; s.tx = base.x; s.ty = base.y; s.h = p.h || 170; }
        s.upd = shotUpd; s.draw = shotDraw; ent(s); return s;
    }
    function shotEnd(s, hitSomething) {
        const p = s.p, cx = s.cx;
        if (p.boom) blast(cx, s.x, s.y, p.boom, p._m * 0.9, { c: p.bc != null ? p.bc : 1, g: p.g, kb: p.kb });
        if (p.split && !(s.gen >= 1)) { const sp = p.split, q = Object.assign({}, p, sp, { split: null, boom: sp.boom || 0, _m: p._m * (sp.m || 0.5), life: sp.life || 0.7, spd: sp.spd || 360, size: (sp.size || p.size * 0.7) }); for (let j = 0; j < (sp.n || 5); j++) { const c = spawnShot(cx, q, { x: s.x, y: s.y }, (sp.base != null ? sp.base : s.a) + (sp.arc != null ? (j / Math.max(1, (sp.n || 5) - 1) - 0.5) * sp.arc : j * TAU / (sp.n || 5)), 0, j, null); c.gen = 1; } }
        emit(s.x, s.y, col(cx, p.c), 5, { spd: 160, life: 0.35, size: 4, g: p.tg });
    }
    function shotUpd(dt) {
        if (this.wait > 0) { this.wait -= dt; return false; }
        const p = this.p, cx = this.cx; this.t += dt; const mv = this.mv, me = getMe(cx);
        if (mv === 'hom') { if (this.t > (p.hd || 0.12)) { const f = nearestFoe(this.x, this.y, 900, this.hit); if (f) { const want = Math.atan2(f.y - this.y, f.x - this.x); let d = want - this.a; d = Math.atan2(Math.sin(d), Math.cos(d)); this.a += clamp(d, -(p.hom || 5) * dt, (p.hom || 5) * dt); } } this.vx = Math.cos(this.a) * this.spd; this.vy = Math.sin(this.a) * this.spd; }
        else if (mv === 'sine') { const k = Math.cos(this.ph + this.t * (p.freq || 9)) * (p.amp || 260), nx = -Math.sin(this.a), ny = Math.cos(this.a); this.vx = Math.cos(this.a) * this.spd + nx * k; this.vy = Math.sin(this.a) * this.spd + ny * k; }
        else if (mv === 'boom') { if (this.t > this.life * 0.5) { const want = Math.atan2(me.y - this.y, me.x - this.x); let d = want - this.a; d = Math.atan2(Math.sin(d), Math.cos(d)); this.a += clamp(d, -9 * dt, 9 * dt); this.vx = Math.cos(this.a) * this.spd * 1.15; this.vy = Math.sin(this.a) * this.spd * 1.15; if (dist(this.x, this.y, me.x, me.y) < 34 && this.t > this.life * 0.55) { this.dead = true; } } else { this.vx = Math.cos(this.a) * this.spd * (1 - this.t / this.life * 0.9); this.vy = Math.sin(this.a) * this.spd * (1 - this.t / this.life * 0.9); } }
        else if (mv === 'accel') { this.spd *= 1 + (p.acc || 1.6) * dt; this.vx = Math.cos(this.a) * this.spd; this.vy = Math.sin(this.a) * this.spd; }
        else if (mv === 'spin') { this.a += (p.w || 3.2) * dt; this.vx = Math.cos(this.a) * this.spd; this.vy = Math.sin(this.a) * this.spd; }
        else if (mv === 'drift') { this.a += Math.sin(this.t * 3 + this.ph) * 2.4 * dt; this.vx = Math.cos(this.a) * this.spd; this.vy = Math.sin(this.a) * this.spd; }
        else if (mv === 'grav') { this.vy += (p.grav || 900) * dt; }
        if (mv === 'lob') { const k = clamp(this.t / this.life, 0, 1); this.x = lerp(this.sx, this.tx, k); this.y = lerp(this.sy, this.ty, k) - Math.sin(Math.PI * k) * this.h; }
        else { this.x += this.vx * dt; this.y += this.vy * dt; }
        if (mv === 'bounce') { const w = H().world(); if (this.x < 10 || this.x > w.w - 10) { this.vx *= -1; this.a = Math.atan2(this.vy, this.vx); this.x = clamp(this.x, 10, w.w - 10); } if (this.y < 10 || this.y > w.h - 10) { this.vy *= -1; this.a = Math.atan2(this.vy, this.vx); this.y = clamp(this.y, 10, w.h - 10); } }
        this.rot += (p.spin || 0) * dt; this.tk -= dt;
        if (p.trail) { if (p.trail === 'line') { this.hist.push(this.x, this.y); if (this.hist.length > 20) this.hist.splice(0, 2); } else if (this.tk <= 0) { this.tk = 0.035; const c = col(cx, p.tc != null ? p.tc : 1); if (p.trail === 'dots') emit(this.x, this.y, c, 1, { spd: 20, life: 0.4, size: this.size * 0.45, g: p.tg || null, drag: 3 }); else if (p.trail === 'flame') emit(this.x, this.y, c, 2, { spd: 40, life: 0.45, size: this.size * 0.7, g: p.tg || 'flame', up: -50, drag: 2 }); else if (p.trail === 'spark') emit(this.x, this.y, c, 2, { spd: 90, life: 0.3, size: 3 }); } }
        if (!this.dead && !cx.remote) {
            const m = p.boom ? p._m * 0.35 : p._m;
            for (const e of foes()) { if (this.hit.has(e)) continue; if (dist(this.x, this.y, e.x, e.y) < this.size * 0.7 + (e.r || 0)) { this.hit.add(e); hitFoe(cx, e, m, p.kb == null ? 80 : p.kb, this.a); emit(this.x, this.y, col(cx, 1), 4, { spd: 150, life: 0.3, size: 3 }); if (!p.pierce) { this.dead = true; break; } } }
        }
        if (this.t >= this.life) this.dead = true;
        if (this.dead) { shotEnd(this); return true; }
        return false;
    }
    function shotDraw(ctx) {
        if (this.wait > 0) return; const p = this.p, c = col(this.cx, p.c), rot = (p.spin ? this.rot : Math.atan2(this.vy, this.vx) + Math.PI / 2 + (p.rot0 || 0));
        if (p.trail === 'line' && this.hist.length > 4) { const h = this.hist; neon(ctx, col(this.cx, p.tc != null ? p.tc : 1), this.size * 0.45, 0.8, () => { ctx.beginPath(); ctx.moveTo(h[0], h[1]); for (let i = 2; i < h.length; i += 2) ctx.lineTo(h[i], h[i + 1]); ctx.lineTo(this.x, this.y); }); }
        drawGlyph(ctx, this.g, this.x, this.y, this.size, rot, c, Math.min(1, (this.life - this.t) * 6 + 0.2), p.halo);
    }
    const PR = {};
    PR.shot = function (cx, p) {
        const me = getMe(cx), o = org(cx, p), n = p.n || 1, lay = p.lay || 'fan', arc = p.arc == null ? 1 : p.arc, base = cx.ang + (p.a || 0), arms = p.arms || 5;
        const tgt = p.mv === 'lob' ? nearestFoe(me.x, me.y, 1400) : null;
        for (let i = 0; i < n; i++) {
            const f = n > 1 ? i / (n - 1) : 0.5; let a = base, ox = 0, oy = 0;
            if (lay === 'fan') a = base + (f - 0.5) * arc; else if (lay === 'ring') a = base + i * TAU / n;
            else if (lay === 'line') { const off = (f - 0.5) * (p.span || 240); ox = -Math.sin(base) * off; oy = Math.cos(base) * off; }
            else if (lay === 'spiral') a = base + i * (p.turn || 0.55); else if (lay === 'cross') a = base + (i % 4) * TAU / 4 + Math.floor(i / 4) * 0.14;
            else if (lay === 'rand') a = base + rnd(-arc / 2, arc / 2); else if (lay === 'star') a = base + (i % arms) * TAU / arms + Math.floor(i / arms) * 0.12;
            else if (lay === 'back') a = base + Math.PI + (f - 0.5) * arc;
            else if (lay === 'sides') a = base + (i % 2 ? 1 : -1) * (Math.PI / 2) + (f - 0.5) * 0.4;
            let sx = o.x + ox, sy = o.y + oy; if (p.from === 'sky') { const f2 = nearestFoe(me.x, me.y, 1400) || me; sx = f2.x + rnd(-260, 260); sy = f2.y - 520; a = Math.PI / 2 + rnd(-0.12, 0.12); }
            spawnShot(cx, p, { x: sx, y: sy }, a, (p.gap || 0) * i, i, tgt);
        }
    };

    // ---------- 衝撃波（輪・多角形） ----------
    PR.ring = function (cx, p) {
        const waves = p.waves || 1;
        for (let w = 0; w < waves; w++) later(w * (p.gap || 0.25), () => {
            const o = org(cx, p), me = getMe(cx), follow = (p.at || 'me') === 'me' && p.follow !== false;
            ent({ k: 'ring', x: o.x, y: o.y, life: p.dur || 0.55, R: (p.r || 300) * (1 + (p.grow || 0) * w), w: p.w || 14, hit: new Set(), cx: cx, p: p, wi: w, z: p.z == null ? 1 : p.z, me: follow ? me : null,
                upd(dt) { this.t += dt; if (this.me) { this.x = this.me.x; this.y = this.me.y; } const k = this.t / this.life, r = this.R * easeOut(clamp(k, 0, 1)), pp = this.p;
                    if (!this.cx.remote) foes().forEach(e => { if (this.hit.has(e)) return; const d = dist(this.x, this.y, e.x, e.y), inn = pp.fill ? d < r + (e.r || 0) : Math.abs(d - r) < this.w + (e.r || 0); if (inn) { this.hit.add(e); hitFoe(this.cx, e, pp._m, pp.kb == null ? 150 : pp.kb, Math.atan2(e.y - this.y, e.x - this.x), this.wi === (pp.waves || 1) - 1); } });
                    return this.t > this.life; },
                draw(ctx) { ringDraw(ctx, this); } });
            emit(o.x, o.y, col(cx, p.c), 8, { spd: 220, life: 0.4, size: 4 });
        });
    };
    function ringDraw(ctx, s) {
        const p = s.p, c = col(s.cx, p.c), c2 = col(s.cx, p.c2 != null ? p.c2 : 1), k = clamp(s.t / s.life, 0, 1), r = s.R * easeOut(k), a = 1 - k * k, sd = p.sides || 0, rot = (p.rot || 0) * s.t + (p.rot0 || 0), st = p.style || 'line';
        if (p.fill) { ctx.save(); ctx.globalCompositeOperation = 'lighter'; glow(ctx, s.x, s.y, r * 1.05, c, 0.35 * a); ctx.restore(); }
        const path = (rr) => () => polyPath(ctx, s.x, s.y, rr, sd, rot);
        if (st === 'dash') { ctx.save(); ctx.setLineDash([14, 12]); ctx.lineDashOffset = -s.t * 160; neon(ctx, c, s.w * 0.5 * (1 - k * 0.5) + 2, a, path(r)); ctx.restore(); }
        else if (st === 'double') { neon(ctx, c, s.w * 0.5 * (1 - k * 0.5) + 2, a, path(r)); neon(ctx, c2, s.w * 0.3 + 1, a, path(r * 0.8)); }
        else if (st === 'glow') { ctx.save(); ctx.globalCompositeOperation = 'lighter'; glow(ctx, s.x, s.y, r + s.w * 2, c, 0.5 * a); ctx.restore(); neon(ctx, c2, 3, a * 0.8, path(r)); }
        else if (st === 'x') { neon(ctx, c, s.w * 0.4 + 2, a, () => { polyPath(ctx, s.x, s.y, r, 3, rot); }); neon(ctx, c2, s.w * 0.4 + 2, a, () => { polyPath(ctx, s.x, s.y, r, 3, rot + Math.PI); }); }
        else neon(ctx, c, s.w * 0.5 * (1 - k * 0.5) + 2, a, path(r));
        const gl = st === 'spike' ? 'thorn' : st === 'rune' ? 'rune' : st === 'petal' ? 'petal' : st === 'gear' ? 'gear' : st === 'star' ? 'star' : st === 'eye' ? 'eye' : p.g || null;
        if (gl) { const n = p.gn || Math.max(8, Math.round(r / 26)); for (let i = 0; i < Math.min(n, 40); i++) { const an = rot + i * TAU / Math.min(n, 40); drawGlyph(ctx, gl, s.x + Math.cos(an) * r, s.y + Math.sin(an) * r, (p.gs || 11) * (1 - k * 0.4), an + Math.PI / 2 + (p.grot || 0), i % 2 ? c2 : c, a, 1.2); } }
    }

    // ---------- 光線 ----------
    PR.beam = function (cx, p) {
        const o0 = org(cx, p), n = p.n || 1, spread = p.spread || 0, sw = p.sweep || 0, dur = p.dur || 0.6, follow = (p.at || 'me') === 'me' && p.follow !== false, me = getMe(cx);
        for (let i = 0; i < n; i++) {
            const f = n > 1 ? i / (n - 1) : 0.5, a0 = cx.ang + (p.a || 0) + (spread >= TAU - 0.01 ? i * TAU / n : (f - 0.5) * spread);
            ent({ k: 'beam', x: o0.x, y: o0.y, a0: a0, L: p.len || 520, W: p.w || 36, life: dur, cx: cx, p: p, tk: 0, hit: new Set(), me: follow ? me : null, sky: p.from === 'sky', jag: [], jt: 0, z: 2, i: i,
                upd(dt) { this.t += dt; if (this.me) { this.x = this.me.x; this.y = this.me.y; } this.tk -= dt; const k = this.t / this.life, pp = this.p, ang = this.sky ? Math.PI / 2 : this.a0 + sw * ease(clamp(k, 0, 1)); this.a = ang; const grow = clamp(this.t / 0.12, 0, 1), L = this.L * (pp.grow === false ? 1 : easeOut(grow));
                    this.x2 = this.x + Math.cos(ang) * L; this.y2 = this.y + Math.sin(ang) * L; if (this.sky) { this.x2 = this.x; this.y2 = this.y; this.x0 = this.x; this.y0 = this.y - 700; }
                    if (this.tk <= 0 && !this.cx.remote) { this.tk = pp.tick || 0.12; const sx = this.sky ? this.x0 : this.x, sy = this.sky ? this.y0 : this.y; foes().forEach(e => { const d = segDist(e.x, e.y, sx, sy, this.x2, this.y2); if (d < this.W * 0.5 + (e.r || 0)) hitFoe(this.cx, e, pp._m, pp.kb == null ? 40 : pp.kb, ang); }); }
                    if (this.t - this.jt > 0.045) { this.jt = this.t; this.jag = []; } return this.t > this.life; },
                draw(ctx) { beamDraw(ctx, this); } });
        }
        emit(o0.x, o0.y, col(cx, p.c), 10, { spd: 240, life: 0.4, size: 4 });
    };
    function segDist(px, py, x1, y1, x2, y2) { const dx = x2 - x1, dy = y2 - y1, l2 = dx * dx + dy * dy; if (l2 < 1) return dist(px, py, x1, y1); const k = clamp(((px - x1) * dx + (py - y1) * dy) / l2, 0, 1); return dist(px, py, x1 + dx * k, y1 + dy * k); }
    function beamDraw(ctx, s) {
        const p = s.p, c = col(s.cx, p.c), c2 = col(s.cx, p.c2 != null ? p.c2 : 1), k = s.t / s.life, a = k < 0.8 ? 1 : (1 - k) / 0.2, st = p.style || 'laser', W = s.W * (0.7 + 0.3 * Math.sin(s.t * 40)) * (k < 0.1 ? k / 0.1 : 1);
        const x1 = s.sky ? s.x0 : s.x, y1 = s.sky ? s.y0 : s.y, x2 = s.x2, y2 = s.y2, L = dist(x1, y1, x2, y2), an = Math.atan2(y2 - y1, x2 - x1), nx = -Math.sin(an), ny = Math.cos(an);
        ctx.save();
        if (st === 'bolt') { if (!s.jag.length) { const m = Math.max(4, Math.round(L / 34)); for (let i = 0; i <= m; i++) { const f = i / m, j = (i === 0 || i === m) ? 0 : rnd(-1, 1) * W * 0.8; s.jag.push(x1 + (x2 - x1) * f + nx * j, y1 + (y2 - y1) * f + ny * j); } } const jg = s.jag; neon(ctx, c, W * 0.34, a, () => { ctx.beginPath(); ctx.moveTo(jg[0], jg[1]); for (let i = 2; i < jg.length; i += 2) ctx.lineTo(jg[i], jg[i + 1]); }); }
        else if (st === 'ribbon') { neon(ctx, c, W * 0.3, a, () => { ctx.beginPath(); for (let i = 0; i <= 28; i++) { const f = i / 28, w = Math.sin(f * 9 - s.t * 14) * W * 0.55 * Math.sin(f * Math.PI); i ? ctx.lineTo(x1 + (x2 - x1) * f + nx * w, y1 + (y2 - y1) * f + ny * w) : ctx.moveTo(x1, y1); } }); neon(ctx, c2, W * 0.16, a * 0.9, () => { ctx.beginPath(); for (let i = 0; i <= 28; i++) { const f = i / 28, w = -Math.sin(f * 9 - s.t * 14) * W * 0.55 * Math.sin(f * Math.PI); i ? ctx.lineTo(x1 + (x2 - x1) * f + nx * w, y1 + (y2 - y1) * f + ny * w) : ctx.moveTo(x1, y1); } }); }
        else if (st === 'blade') { ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = 0.85 * a; ctx.fillStyle = c; ctx.beginPath(); ctx.moveTo(x1, y1); ctx.quadraticCurveTo(x1 + (x2 - x1) * 0.5 + nx * W * 0.9, y1 + (y2 - y1) * 0.5 + ny * W * 0.9, x2, y2); ctx.quadraticCurveTo(x1 + (x2 - x1) * 0.5 - nx * W * 0.25, y1 + (y2 - y1) * 0.5 - ny * W * 0.25, x1, y1); ctx.fill(); ctx.globalAlpha = a; ctx.strokeStyle = '#fff'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(x1, y1); ctx.quadraticCurveTo(x1 + (x2 - x1) * 0.5 + nx * W * 0.9, y1 + (y2 - y1) * 0.5 + ny * W * 0.9, x2, y2); ctx.stroke(); }
        else if (st === 'chain') { const m = Math.max(2, Math.round(L / (W * 0.55))); for (let i = 0; i < m; i++) { const f = (i + 0.5) / m; drawGlyph(ctx, p.g || 'ring', x1 + (x2 - x1) * f, y1 + (y2 - y1) * f, W * 0.3, an + (i % 2 ? Math.PI / 2 : 0), i % 2 ? c : c2, a, 1.4); } }
        else if (st === 'prism') { [-1, 0, 1].forEach((d, i) => { neon(ctx, ['#ff5a5a', '#fff06a', '#6ad0ff'][i], W * 0.22, a, () => { ctx.beginPath(); ctx.moveTo(x1 + nx * d * W * 0.34, y1 + ny * d * W * 0.34); ctx.lineTo(x2 + nx * d * W * 0.9, y2 + ny * d * W * 0.9); }); }); }
        else { neon(ctx, c, W * 0.5, a, () => { ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); }); }
        ctx.globalCompositeOperation = 'lighter'; glow(ctx, x2, y2, W * 1.3, c, 0.6 * a); glow(ctx, x1, y1, W * 1.1, c2, 0.5 * a);
        ctx.restore();
    }

    // ---------- 雨（空から降る・床から噴き出す） ----------
    function rainPoints(cx, p, o) {
        const me = getMe(cx), n = p.n || 8, area = p.area || 'foes', r = p.r || 300, out = [], base = cx.ang + (p.a || 0);
        const fs = foes().filter(e => dist(me.x, me.y, e.x, e.y) < 1300);
        for (let i = 0; i < n; i++) {
            const f = n > 1 ? i / (n - 1) : 0.5; let x, y;
            if (area === 'foes') { const e = fs.length ? fs[i % fs.length] : null; if (e) { x = e.x + rnd(-40, 40); y = e.y + rnd(-40, 40); } else { x = me.x + Math.cos(base) * rnd(100, 400) + rnd(-100, 100); y = me.y + Math.sin(base) * rnd(100, 400) + rnd(-100, 100); } }
            else if (area === 'circle') { const a = rnd(0, TAU), d = Math.sqrt(Math.random()) * r; x = o.x + Math.cos(a) * d; y = o.y + Math.sin(a) * d; }
            else if (area === 'ring') { const a = i * TAU / n; x = o.x + Math.cos(a) * r; y = o.y + Math.sin(a) * r; }
            else if (area === 'line') { const d = 80 + f * (p.len || 520); x = me.x + Math.cos(base) * d + rnd(-30, 30); y = me.y + Math.sin(base) * d + rnd(-30, 30); }
            else if (area === 'cone') { const d = rnd(120, p.len || 520), a = base + rnd(-0.5, 0.5); x = me.x + Math.cos(a) * d; y = me.y + Math.sin(a) * d; }
            else if (area === 'grid') { const cols = Math.ceil(Math.sqrt(n)), gx = i % cols, gy = Math.floor(i / cols), sp = r * 2 / Math.max(1, cols - 1); x = o.x - r + gx * sp; y = o.y - r + gy * sp; }
            else if (area === 'zig') { const d = 80 + f * (p.len || 560), s = (i % 2 ? 1 : -1) * 90; x = me.x + Math.cos(base) * d + -Math.sin(base) * s; y = me.y + Math.sin(base) * d + Math.cos(base) * s; }
            else if (area === 'spiral') { const a = i * 0.62, d = 40 + f * r; x = o.x + Math.cos(a + base) * d; y = o.y + Math.sin(a + base) * d; }
            else if (area === 'cross') { const arm = i % 4, d = 70 + Math.floor(i / 4) * ((r) / Math.max(1, Math.ceil(n / 4))), a = base + arm * Math.PI / 2; x = o.x + Math.cos(a) * d; y = o.y + Math.sin(a) * d; }
            else if (area === 'conv') { const a = base + (i % 2 ? 1 : -1) * (0.9 - f * 0.9), d = (p.len || 520) * (1 - f * 0.85); x = me.x + Math.cos(a) * d; y = me.y + Math.sin(a) * d; }
            else { x = o.x + rnd(-r, r); y = o.y + rnd(-r, r); }
            out.push({ x: x, y: y });
        }
        return out;
    }
    PR.rain = function (cx, p) {
        const o = org(cx, p), pts = rainPoints(cx, p, o), dur = p.dur || 1.2, n = pts.length, warn = p.warn == null ? 0.45 : p.warn, fall = p.fall == null ? 0.22 : p.fall, c = col(cx, p.c), boom = p.boom || 90;
        pts.forEach((pt, i) => {
            const t0 = n > 1 ? i * dur / (n - 1) : 0;
            ent({ k: 'drop', x: pt.x, y: pt.y, wait: t0, life: warn + fall + 0.45, cx: cx, p: p, did: false, z: 1,
                upd(dt) { if (this.wait > 0) { this.wait -= dt; return false; } this.t += dt;
                    if (!this.did && this.t >= warn + fall) { this.did = true; blast(this.cx, this.x, this.y, boom, p._m, { c: p.c, g: p.g, kb: p.kb }); if (p.sh) H().shake(p.sh, 0.1); }
                    return this.t > this.life; },
                draw(ctx) { if (this.wait > 0) return; const t = this.t, p = this.p, size = p.size || 22, c2 = col(this.cx, p.c2 != null ? p.c2 : 1);
                    if (t < warn + fall) { if (warn > 0 && p.warnOn !== false) { ctx.save(); ctx.globalAlpha = 0.35 + 0.35 * Math.sin(t * 30); ctx.strokeStyle = c; ctx.lineWidth = 2; ctx.setLineDash([6, 6]); ctx.beginPath(); ctx.arc(this.x, this.y, boom * clamp(t / warn, 0.2, 1), 0, TAU); ctx.stroke(); ctx.restore(); }
                        if (t > warn * 0.6) { const f = clamp((t - warn * 0.6) / (warn * 0.4 + fall), 0, 1), h = (1 - easeOut(f)) * 520; if (p.pil) { ctx.save(); ctx.globalCompositeOperation = 'lighter'; const gw = boom * 0.5 * f; const gr = ctx.createLinearGradient(0, this.y - 700, 0, this.y); gr.addColorStop(0, c + '00'); gr.addColorStop(1, c); ctx.globalAlpha = 0.8 * f; ctx.fillStyle = gr; ctx.fillRect(this.x - gw / 2, this.y - 700, gw, 700); ctx.fillStyle = '#fff'; ctx.globalAlpha = 0.7 * f; ctx.fillRect(this.x - gw * 0.14, this.y - 700, gw * 0.28, 700); ctx.restore(); } else drawGlyph(ctx, p.g || 'shard', this.x, this.y - h, size, p.up ? 0 : Math.PI, c, 1); } }
                    else { const f = (t - warn - fall) / 0.45; if (p.pil) { ctx.save(); ctx.globalCompositeOperation = 'lighter'; const gw = boom * 0.55 * (1 - f); ctx.globalAlpha = 0.9 * (1 - f); ctx.fillStyle = c; ctx.fillRect(this.x - gw / 2, this.y - 700, gw, 700); ctx.restore(); } } } });
        });
    };

    // ---------- 床の領域 ----------
    const FIELD_FX = { rune: { g: 'rune', mo: 'spin' }, flame: { g: 'flame', mo: 'rise' }, frost: { g: 'flake', mo: 'fall' }, bubble: { g: 'bubble', mo: 'rise' }, thorn: { g: 'thorn', mo: 'pulse' }, star: { g: 'star', mo: 'twinkle' }, volt: { g: 'bolt', mo: 'zap' }, void: { g: 'orb', mo: 'swirl' }, petal: { g: 'petal', mo: 'fall' }, sand: { g: 'diamond', mo: 'swirl' }, gold: { g: 'coin', mo: 'rise' }, skull: { g: 'skull', mo: 'rise' }, eye: { g: 'eye', mo: 'twinkle' }, leaf: { g: 'leaf', mo: 'swirl' }, gear: { g: 'gear', mo: 'spin' }, feather: { g: 'feather', mo: 'fall' }, crystal: { g: 'crystal', mo: 'pulse' }, note: { g: 'note', mo: 'rise' }, clover: { g: 'clover', mo: 'rise' }, moon: { g: 'moon', mo: 'swirl' }, heart: { g: 'heart', mo: 'rise' }, wing: { g: 'wing', mo: 'swirl' }, shield: { g: 'shield', mo: 'spin' }, card: { g: 'card', mo: 'swirl' }, dice: { g: 'dice', mo: 'twinkle' } };
    PR.field = function (cx, p) {
        const o = org(cx, p), fx = FIELD_FX[p.style || 'rune'] || FIELD_FX.rune, me = getMe(cx), follow = p.follow === true;
        const items = []; for (let i = 0; i < (p.gn || 16); i++) items.push({ a: rnd(0, TAU), d: Math.sqrt(Math.random()), ph: rnd(0, 1), sp: rnd(0.6, 1.4) });
        ent({ k: 'field', x: o.x, y: o.y, R: p.r || 220, life: p.dur || 3, cx: cx, p: p, fx: fx, items: items, tk: 0, z: 0, me: follow ? me : null,
            upd(dt) { this.t += dt; if (this.me) { this.x = this.me.x; this.y = this.me.y; } this.tk -= dt; const pp = this.p, k = this.t / this.life;
                if (!this.cx.remote) { const R = this.R * Math.min(1, this.t / 0.2); foes().forEach(e => { const d = dist(this.x, this.y, e.x, e.y); if (d < R + (e.r || 0)) { if (pp.pull) H().push(e, (this.x - e.x) * pp.pull * dt, (this.y - e.y) * pp.pull * dt); if (pp.slow && e.st) e.st.slowT = Math.max(e.st.slowT || 0, 0.6); } });
                    if (this.tk <= 0) { this.tk = pp.tick || 0.35; foes().forEach(e => { if (dist(this.x, this.y, e.x, e.y) < R + (e.r || 0)) hitFoe(this.cx, e, pp._m, pp.kb == null ? 20 : pp.kb, Math.atan2(e.y - this.y, e.x - this.x)); }); } }
                if (this.t > this.life - 0.01 && pp.end) { blast(this.cx, this.x, this.y, this.R * 1.05, pp._m * pp.end, { c: pp.c, g: this.fx.g }); } return this.t > this.life; },
            draw(ctx) { fieldDraw(ctx, this); } });
    };
    function fieldDraw(ctx, s) {
        const p = s.p, c = col(s.cx, p.c), c2 = col(s.cx, p.c2 != null ? p.c2 : 1), k = s.t / s.life, fin = Math.min(1, s.t / 0.25), fout = k > 0.85 ? (1 - k) / 0.15 : 1, a = fin * fout, R = s.R * easeOut(fin), fx = s.fx, mo = fx.mo;
        ctx.save();
        if (p.style === 'void') { ctx.globalAlpha = 0.8 * a; ctx.fillStyle = '#05000d'; ctx.beginPath(); ctx.arc(s.x, s.y, R * 0.9, 0, TAU); ctx.fill(); } else { ctx.globalCompositeOperation = 'lighter'; glow(ctx, s.x, s.y, R * 1.1, c, 0.32 * a); }
        ctx.globalCompositeOperation = 'source-over';
        if (mo === 'spin' || p.style === 'rune') { const rt = s.t * 0.9; neon(ctx, c, 3, a, () => { polyPath(ctx, s.x, s.y, R, 0); }); neon(ctx, c2, 2, a * 0.9, () => { polyPath(ctx, s.x, s.y, R * 0.78, 3, rt); }); neon(ctx, c2, 2, a * 0.9, () => { polyPath(ctx, s.x, s.y, R * 0.78, 3, rt + Math.PI); }); neon(ctx, c, 2, a * 0.7, () => { polyPath(ctx, s.x, s.y, R * 0.42, p.sides || 6, -rt * 1.4); }); }
        else neon(ctx, c, 3, a * 0.9, () => { ctx.beginPath(); ctx.arc(s.x, s.y, R, 0, TAU); });
        s.items.forEach((it, i) => { let x, y, rot = 0, sz = (p.gs || 12) * (0.7 + it.ph * 0.6), al = a; const tt = s.t * it.sp + it.ph * 6;
            if (mo === 'rise') { const f = (tt * 0.5) % 1; x = s.x + Math.cos(it.a) * it.d * R; y = s.y + Math.sin(it.a) * it.d * R * 0.8 - f * R * 0.8 + R * 0.2; al = a * Math.sin(f * Math.PI); }
            else if (mo === 'fall') { const f = (tt * 0.45) % 1; x = s.x + Math.cos(it.a) * it.d * R + Math.sin(tt * 3) * 14; y = s.y + Math.sin(it.a) * it.d * R * 0.8 - R * 0.8 + f * R * 1.4; rot = tt * 2; al = a * Math.sin(f * Math.PI); }
            else if (mo === 'swirl') { const an = it.a + tt * 1.2 * (1.3 - it.d), d = it.d * R; x = s.x + Math.cos(an) * d; y = s.y + Math.sin(an) * d; rot = an + Math.PI / 2; }
            else if (mo === 'twinkle') { x = s.x + Math.cos(it.a) * it.d * R; y = s.y + Math.sin(it.a) * it.d * R; al = a * (0.3 + 0.7 * Math.abs(Math.sin(tt * 2.4))); sz *= 0.6 + 0.6 * Math.abs(Math.sin(tt * 2.4)); rot = tt; }
            else if (mo === 'pulse') { const an = i * TAU / s.items.length, d = R * (0.82 + 0.18 * Math.sin(tt * 3)); x = s.x + Math.cos(an) * d; y = s.y + Math.sin(an) * d; rot = an + Math.PI / 2; sz *= 1.3; }
            else if (mo === 'zap') { x = s.x + Math.cos(it.a) * it.d * R; y = s.y + Math.sin(it.a) * it.d * R; al = a * (Math.sin(tt * 9) > 0.6 ? 1 : 0.12); rot = it.a; sz *= 1.3; }
            else { const an = i * TAU / s.items.length + s.t * 0.7, d = R * 0.9; x = s.x + Math.cos(an) * d; y = s.y + Math.sin(an) * d; rot = s.t * 2; }
            drawGlyph(ctx, fx.g, x, y, sz, rot, i % 3 ? c : c2, al, 1.3); });
        ctx.restore();
    }

    // ---------- まわる弾（周回） ----------
    PR.orbit = function (cx, p) {
        const me = getMe(cx), n = p.n || 6, dur = p.dur || 2.4, r0 = p.r || 110, spin = p.spin || 4;
        ent({ k: 'orbit', life: dur, cx: cx, p: p, z: 1, hit: {}, launched: false, ph: rnd(0, TAU), shots: [],
            pos(i) { const k = clamp(this.t / this.life, 0, 1), rr = r0 + (p.expand || 0) * k * r0, an = this.ph + this.t * spin * (p.dir || 1) + i * TAU / n; return { x: me.x + Math.cos(an) * rr, y: me.y + Math.sin(an) * rr * (p.flat || 1), an: an }; },
            upd(dt) { this.t += dt; if (!this.cx.remote) for (let i = 0; i < n; i++) { const q = this.pos(i); foes().forEach(e => { const key = i + ':' + (e.id != null ? e.id : foes().indexOf(e)); if ((this.hit[key] || 0) > this.t) return; if (dist(q.x, q.y, e.x, e.y) < (p.size || 16) + (e.r || 0)) { this.hit[key] = this.t + 0.4; hitFoe(this.cx, e, this.p._m, 120, q.an); } }); }
                if (this.t >= this.life) { if (p.launch) { for (let i = 0; i < n; i++) { const q = this.pos(i), f = nearestFoe(q.x, q.y, 1200); const a = p.launch === 'out' || !f ? q.an : Math.atan2(f.y - q.y, f.x - q.x); const q2 = Object.assign({}, p, { spd: p.lspd || 760, life: 0.9, boom: p.lboom || 0, mv: p.lmv || 'str', pierce: true, _m: p._m * 1.3, trail: p.trail || 'dots' }); spawnShot(this.cx, q2, q, a, i * 0.03, i, null); } } return true; } return false; },
            draw(ctx) { const c = col(this.cx, p.c), c2 = col(this.cx, p.c2 != null ? p.c2 : 1), a = this.t < 0.2 ? this.t / 0.2 : (this.t > this.life - 0.2 ? (this.life - this.t) / 0.2 : 1); for (let i = 0; i < n; i++) { const q = this.pos(i); drawGlyph(ctx, p.g || 'orb', q.x, q.y, p.size || 16, p.upright ? 0 : q.an + Math.PI, i % 2 ? c2 : c, a, 1.8); if (p.ring !== false && i === 0) neon(ctx, c, 1.5, a * 0.3, () => { ctx.beginPath(); ctx.ellipse(me.x, me.y, r0 * (1 + (p.expand || 0) * this.t / this.life), r0 * (p.flat || 1) * (1 + (p.expand || 0) * this.t / this.life), 0, 0, TAU); }); } } });
    };

    // ---------- 連鎖（雷が敵から敵へ跳ぶ）----------
    PR.chain = function (cx, p) {
        const me = getMe(cx); let px = me.x, py = me.y; const got = new Set(), hops = p.hops || 6, range = p.range || 340, c = col(cx, p.c);
        for (let i = 0; i < hops; i++) {
            const f = nearestFoe(px, py, range + (i ? 0 : 400), got), tx = f ? f.x : px + Math.cos(cx.ang + rnd(-0.7, 0.7)) * 160, ty = f ? f.y : py + Math.sin(cx.ang + rnd(-0.7, 0.7)) * 160; if (f) got.add(f);
            const sx = px, sy = py, d = i * (p.delay || 0.1);
            later(d, () => { if (f && f.hp > 0) hitFoe(cx, f, p._m * (1 + (p.ramp || 0) * i), 90, Math.atan2(ty - sy, tx - sx)); ent({ z: 2, life: p.life || 0.32, cx: cx, upd(dt) { this.t += dt; return this.t > this.life; }, draw(ctx) { const k = this.t / this.life, m = Math.max(3, Math.round(dist(sx, sy, tx, ty) / 30)), an = Math.atan2(ty - sy, tx - sx), nx = -Math.sin(an), ny = Math.cos(an), st = p.style || 'zig'; if (!this.pts) { this.pts = []; for (let j = 0; j <= m; j++) { const ff = j / m, jj = (j === 0 || j === m || st === 'arc') ? 0 : rnd(-1, 1) * (p.jag || 22); const arcb = st === 'arc' ? Math.sin(ff * Math.PI) * 60 : st === 'whip' ? Math.sin(ff * 7) * 24 * Math.sin(ff * Math.PI) : 0; this.pts.push(sx + (tx - sx) * ff + nx * (jj + arcb), sy + (ty - sy) * ff + ny * (jj + arcb)); } } const pt = this.pts; neon(ctx, c, (p.w || 7) * (1 - k * 0.6), 1 - k, () => { ctx.beginPath(); ctx.moveTo(pt[0], pt[1]); for (let j = 2; j < pt.length; j += 2) ctx.lineTo(pt[j], pt[j + 1]); }); drawGlyph(ctx, p.g || 'star', tx, ty, (p.gs || 14) * (1 - k * 0.4), k * 6, col(cx, 1), 1 - k, 1.6); } }); emit(tx, ty, c, 6, { spd: 200, life: 0.35, size: 4 }); });
            px = tx; py = ty;
        }
    };

    // ---------- 突進・瞬間移動 ----------
    PR.dash = function (cx, p) {
        const me = getMe(cx), a = cx.ang + (p.a || 0), dd = p.dist || 380, spd = p.spd || 1500, c = col(cx, p.c); let moved = 0, acc = 0;
        if (cx.remote) { cx.ghost = cx.ghost; }
        const sx = me.x, sy = me.y, hit = new Set();
        ent({ z: 2, life: dd / spd + 0.15, ghosts: [], upd(dt) { this.t += dt; if (moved < dd) { const st = Math.min(spd * dt, dd - moved); if (!cx.remote) H().move(me.x + Math.cos(a) * st, me.y + Math.sin(a) * st); else { me.x += Math.cos(a) * st; me.y += Math.sin(a) * st; } moved += st; acc += st;
                    if (acc > (p.gap || 26)) { acc = 0; this.ghosts.push({ x: me.x, y: me.y, t: 0 }); if (p.trailFx) emit(me.x, me.y, c, 2, { spd: 70, life: 0.45, size: 5, g: p.tg }); }
                    if (!cx.remote) foes().forEach(e => { if (hit.has(e)) return; if (segDist(e.x, e.y, sx, sy, me.x, me.y) < (p.w || 46) + (e.r || 0)) { hit.add(e); hitFoe(cx, e, p._m, p.kb == null ? 200 : p.kb, a); } }); }
                this.ghosts.forEach(g => { g.t += dt; }); this.ghosts = this.ghosts.filter(g => g.t < 0.5); return this.t > this.life && !this.ghosts.length; },
            draw(ctx) { this.ghosts.forEach(g => { drawGlyph(ctx, p.g || 'ghost', g.x, g.y, 18, a + Math.PI / 2 * (p.gr || 0), c, (1 - g.t / 0.5) * 0.7, 1.2); }); } });
    };
    PR.blink = function (cx, p) {
        const me = getMe(cx), c = col(cx, p.c), ox = me.x, oy = me.y; let tx, ty; const to = p.to || 'ahead', f = nearestFoe(me.x, me.y, 1400);
        if (to === 'foe' && f) { const a = Math.atan2(f.y - me.y, f.x - me.x) + (p.side || 0); tx = f.x - Math.cos(a) * ((f.r || 20) + 50); ty = f.y - Math.sin(a) * ((f.r || 20) + 50); if (p.behind) { tx = f.x + Math.cos(a) * ((f.r || 20) + 60); ty = f.y + Math.sin(a) * ((f.r || 20) + 60); } }
        else if (to === 'back') { tx = me.x - Math.cos(cx.ang) * (p.d || 340); ty = me.y - Math.sin(cx.ang) * (p.d || 340); }
        else { tx = me.x + Math.cos(cx.ang) * (p.d || 340); ty = me.y + Math.sin(cx.ang) * (p.d || 340); }
        if (!cx.remote) H().move(tx, ty); else { me.x = tx; me.y = ty; }
        const nx = cx.remote ? me.x : H().me().x, ny = cx.remote ? me.y : H().me().y;
        emit(ox, oy, c, 14, { spd: 280, life: 0.5, size: 5, g: p.g }); emit(nx, ny, c, 18, { spd: 320, life: 0.55, size: 5, g: p.g });
        ent({ z: 2, life: 0.5, upd(dt) { this.t += dt; return this.t > this.life; }, draw(ctx) { const k = this.t / this.life; neon(ctx, c, 3, 1 - k, () => { ctx.beginPath(); ctx.moveTo(ox, oy); ctx.lineTo(nx, ny); }); drawGlyph(ctx, p.g || 'ghost', ox, oy, 20, 0, c, (1 - k) * 0.8, 1.4); [0, 1, 2].forEach(i => { neon(ctx, col(cx, 1), 2, (1 - k) * 0.8, () => { polyPath(ctx, nx, ny, 20 + k * 90 + i * 14, p.sides || 0, k * 3); }); }); } });
        if (p.boom) blast(cx, nx, ny, p.boom, p._m, { c: p.c, g: p.g, kb: p.kb });
    };

    // ---------- 分身 ----------
    PR.clone = function (cx, p) {
        const me = getMe(cx), around = p.around || 'foe', n = p.n || 6, sl = p.slashes || 1, gap = p.gap || 0.09; let centers = [];
        if (around === 'foes') foes().slice(0, p.maxT || 4).forEach(e => centers.push(e)); else if (around === 'me') centers.push({ x: me.x, y: me.y, r: 0, self: true }); else { const f = nearestFoe(me.x, me.y, 1400); centers.push(f || { x: me.x + Math.cos(cx.ang) * 260, y: me.y + Math.sin(cx.ang) * 260, r: 20, none: true }); }
        centers.forEach((tg, ci) => { for (let i = 0; i < n; i++) { const a = i * TAU / n + rnd(-0.2, 0.2) + (p.rot || 0), rr = (p.r || 120) + (tg.r || 0), x = tg.x + Math.cos(a) * rr, y = tg.y + Math.sin(a) * rr;
            for (let s = 0; s < sl; s++) { const t0 = (i * sl + s) * gap + ci * 0.05, aa = a + Math.PI + (s % 2 ? 0.5 : -0.5) * (p.sw || 0);
                later(t0, () => { const c = col(cx, p.c), c2 = col(cx, 1), st = p.style || 'arc', vt = tg.self ? nearestFoe(x, y, 420) : tg, tx = vt ? vt.x : tg.x + Math.cos(aa + Math.PI) * 90, ty = vt ? vt.y : tg.y + Math.sin(aa + Math.PI) * 90; if (!cx.remote && vt && vt.hp > 0) hitFoe(cx, vt, p._m, 60, aa); ent({ z: 2, life: 0.38, upd(dt) { this.t += dt; return this.t > this.life; }, draw(ctx) { const k = this.t / this.life;
                    drawGlyph(ctx, p.g || 'ghost', x, y, 20, a + Math.PI / 2, c, (1 - k) * 0.85, 1.3);
                    if (st === 'thrust') neon(ctx, c2, 6 * (1 - k) + 1, 1 - k, () => { ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + (tx - x) * 1.3, y + (ty - y) * 1.3); });
                    else if (st === 'x') { [0.5, -0.5].forEach(d => { neon(ctx, c2, 5 * (1 - k) + 1, 1 - k, () => { ctx.beginPath(); ctx.moveTo(tx + Math.cos(aa + d) * 70, ty + Math.sin(aa + d) * 70); ctx.lineTo(tx - Math.cos(aa + d) * 70, ty - Math.sin(aa + d) * 70); }); }); }
                    else if (st === 'spin') neon(ctx, c2, 5 * (1 - k) + 1, 1 - k, () => { ctx.beginPath(); ctx.arc(tx, ty, 50 + k * 30, aa + k * 6, aa + k * 6 + 3.4); });
                    else neon(ctx, c2, 6 * (1 - k) + 1, 1 - k, () => { ctx.beginPath(); ctx.arc(tx, ty, 56 + k * 20, aa - 0.9, aa + 0.9); }); } }); emit(tx, ty, c, 4, { spd: 160, life: 0.3, size: 3 }); }); } } });
    };

    // ---------- 地面から噴き出す列 ----------
    PR.wall = function (cx, p) {
        const o = org(cx, p), me = getMe(cx), n = p.n || 8, form = p.form || 'line', sp = p.spacing || 70, base = cx.ang + (p.a || 0), R = p.r || 60, gap = p.gap || 0.06, pts = [];
        for (let i = 0; i < n; i++) {
            if (form === 'line') pts.push({ d: i, a: base, off: 0 });
            else if (form === 'fan') { [-0.4, 0, 0.4].forEach(d => pts.push({ d: i, a: base + d, off: 0 })); }
            else if (form === 'cross') { for (let q = 0; q < 4; q++) pts.push({ d: i, a: base + q * Math.PI / 2, off: 0 }); }
            else if (form === 'twin') { [-1, 1].forEach(sg => pts.push({ d: i, a: base, off: sg * (p.sep || 80) })); }
            else if (form === 'spiral') pts.push({ d: i, a: base + i * 0.7, off: 0, sp: true });
            else if (form === 'circle') { const m = 8 + i * 2; for (let q = 0; q < m; q++) pts.push({ d: i, a: base + q * TAU / m, off: 0, ring: true }); }
            else if (form === 'zig') pts.push({ d: i, a: base, off: (i % 2 ? 1 : -1) * 70 });
        }
        pts.forEach((q, idx) => { const d = (q.d + 1) * sp, x = o.x + Math.cos(q.a) * d - Math.sin(q.a) * q.off, y = o.y + Math.sin(q.a) * d + Math.cos(q.a) * q.off; later(q.d * gap + (q.ring ? 0 : 0), () => { erupt(cx, p, x, y, R, q.d === n - 1); }); });
    };
    function erupt(cx, p, x, y, R, last) {
        const c = col(cx, p.c), c2 = col(cx, p.c2 != null ? p.c2 : 1), g = p.g || 'thorn', life = 0.55;
        ent({ z: 1, life: life, did: false, upd(dt) { this.t += dt; if (!this.did && this.t > 0.08) { this.did = true; foes().forEach(e => { if (!cx.remote && dist(x, y, e.x, e.y) < R + (e.r || 0)) hitFoe(cx, e, p._m, p.kb == null ? 120 : p.kb, Math.atan2(e.y - y, e.x - x), last); }); } return this.t > this.life; },
            draw(ctx) { const k = this.t / life, h = Math.sin(clamp(k * 1.25, 0, 1) * Math.PI) * (p.h || 90), al = 1 - k * k; ctx.save(); ctx.globalAlpha = al * 0.5; ctx.strokeStyle = c; ctx.lineWidth = 3; ctx.beginPath(); ctx.ellipse(x, y, R * easeOut(k) * 0.8, R * easeOut(k) * 0.5, 0, 0, TAU); ctx.stroke(); ctx.restore();
                if (g === 'pillar') { ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = al; const gr = ctx.createLinearGradient(0, y - h * 1.6, 0, y); gr.addColorStop(0, c + '00'); gr.addColorStop(1, c); ctx.fillStyle = gr; ctx.fillRect(x - R * 0.35, y - h * 1.6, R * 0.7, h * 1.6); ctx.fillStyle = c2; ctx.globalAlpha = al * 0.7; ctx.fillRect(x - R * 0.1, y - h * 1.6, R * 0.2, h * 1.6); ctx.restore(); }
                else drawGlyph(ctx, g, x, y - h * 0.5, R * 0.5 + h * 0.28, p.rot0 || 0, c, al, 1.4); } });
        if (last) H().shake(3, 0.12); emit(x, y, c, 5, { spd: 160, life: 0.4, size: 4, g: p.g, up: -80 });
    }

    // ---------- 渦（引き寄せ） ----------
    PR.vortex = function (cx, p) {
        const o = org(cx, p), arms = p.arms || 3, R = p.r || 260, dur = p.dur || 2.2, c = col(cx, p.c), c2 = col(cx, p.c2 != null ? p.c2 : 1);
        ent({ k: 'vortex', x: o.x, y: o.y, life: dur, tk: 0, z: 1, upd(dt) { this.t += dt; this.tk -= dt; const rr = R * Math.min(1, this.t / 0.3); if (!cx.remote) { foes().forEach(e => { const d = dist(this.x, this.y, e.x, e.y); if (d < rr + (e.r || 0) && d > 8) H().push(e, (this.x - e.x) / d * (p.pull || 260) * dt, (this.y - e.y) / d * (p.pull || 260) * dt); }); if (this.tk <= 0) { this.tk = p.tick || 0.3; foes().forEach(e => { if (dist(this.x, this.y, e.x, e.y) < rr + (e.r || 0)) hitFoe(cx, e, p._m, 20, 0); }); } }
                if (this.t > dur - 0.01 && p.end) blast(cx, this.x, this.y, R * 0.8, p._m * p.end, { c: p.c, g: p.g }); return this.t > dur; },
            draw(ctx) { const k = this.t / dur, a = Math.min(1, this.t / 0.3) * (k > 0.88 ? (1 - k) / 0.12 : 1), rr = R * easeOut(Math.min(1, this.t / 0.3)); ctx.save(); if (p.dark) { ctx.globalAlpha = 0.7 * a; ctx.fillStyle = '#05000d'; ctx.beginPath(); ctx.arc(this.x, this.y, rr * 0.35, 0, TAU); ctx.fill(); }
                for (let a1 = 0; a1 < arms; a1++) for (let j = 0; j < 22; j++) { const f = j / 22, an = a1 * TAU / arms + this.t * (p.spin || 3.2) + f * (p.twist || 4.2), d = rr * (1 - f * 0.92); drawGlyph(ctx, p.g || 'orb', this.x + Math.cos(an) * d, this.y + Math.sin(an) * d, (p.gs || 9) * (0.4 + f), an + Math.PI / 2, j % 3 ? c : c2, a * (0.3 + f * 0.7), 1.2); }
                ctx.globalCompositeOperation = 'lighter'; glow(ctx, this.x, this.y, rr * 0.5, c, 0.5 * a); ctx.restore(); } });
    };

    // ---------- 印をつけて、あとで爆発 ----------
    PR.mark = function (cx, p) {
        const me = getMe(cx), n = p.n || 4, c = col(cx, p.c), c2 = col(cx, p.c2 != null ? p.c2 : 1), list = foes().slice().sort((a, b) => dist(me.x, me.y, a.x, a.y) - dist(me.x, me.y, b.x, b.y)).slice(0, n), delay = p.delay || 1.0, st = p.style || 'ring';
        list.forEach((e, i) => { ent({ z: 2, life: delay + 0.05, upd(dt) { this.t += dt; if (this.t >= delay) { blast(cx, e.x, e.y, p.r || 130, p._m, { c: p.c, g: p.g, kb: p.kb, fin: i === list.length - 1 }); if (p.chain) foes().forEach(q => { if (q !== e && dist(q.x, q.y, e.x, e.y) < (p.chain) && !cx.remote) later(0.12, () => hitFoe(cx, q, p._m * 0.6, 60, 0)); }); H().shake(2, 0.1); return true; } return false; },
            draw(ctx) { const k = this.t / delay, r = (e.r || 20) + 24 + (1 - k) * 40; ctx.save(); const al = 0.5 + 0.5 * Math.sin(this.t * 14 * (0.5 + k)); neon(ctx, c, 2.5, al, () => { polyPath(ctx, e.x, e.y, r, st === 'tri' ? 3 : st === 'sq' ? 4 : 0, this.t * 2); }); if (st === 'ring') neon(ctx, c2, 2, al * 0.8, () => { ctx.beginPath(); ctx.moveTo(e.x - r - 10, e.y); ctx.lineTo(e.x - r + 10, e.y); ctx.moveTo(e.x + r - 10, e.y); ctx.lineTo(e.x + r + 10, e.y); ctx.moveTo(e.x, e.y - r - 10); ctx.lineTo(e.x, e.y - r + 10); ctx.moveTo(e.x, e.y + r - 10); ctx.lineTo(e.x, e.y + r + 10); });
                if (p.g) drawGlyph(ctx, p.g, e.x, e.y - r - 16, 13, 0, c, 1, 1.4); ctx.restore(); } }); });
        if (!list.length) emit(me.x, me.y, c, 4, { spd: 80, life: 0.4, size: 3 });
    };

    // ---------- 自分への効果 ----------
    PR.buff = function (cx, p) {
        const me = getMe(cx), sec = p.sec || 3, kind = p.kind || 'aura', c = col(cx, p.c), c2 = col(cx, p.c2 != null ? p.c2 : 1);
        if (!cx.remote) { if (kind === 'guard') H().guard(sec); else if (kind === 'haste') H().haste(sec); else if (kind === 'power') H().power(sec); else if (kind === 'regen') { const n = Math.round(sec * 2); for (let i = 1; i <= n; i++) later(i * 0.5, () => H().heal((p.heal || 0.2) / n)); } else if (kind === 'life') E.life = { t: sec, k: p.lk || 0.004 }; }
        if (kind === 'guard' || kind === 'haste' || kind === 'power' || kind === 'regen' || kind === 'life' || kind === 'aura') ent({ k: 'aura', z: 2, life: sec, tk: 0, ph: rnd(0, TAU), upd(dt) { this.t += dt; this.tk -= dt; if (!cx.remote && p.r && this.tk <= 0) { this.tk = p.tick || 0.3; foes().forEach(e => { if (dist(me.x, me.y, e.x, e.y) < p.r + (e.r || 0)) hitFoe(cx, e, p._m, 100, Math.atan2(e.y - me.y, e.x - me.x)); }); } if (Math.random() < 0.5) emit(me.x + rnd(-16, 16), me.y + rnd(-6, 16), c, 1, { spd: 30, life: 0.7, size: 5, g: p.g, up: -90, drag: 1 }); return this.t > this.life; },
            draw(ctx) { const k = this.t / this.life, a = Math.min(1, this.t / 0.2) * (k > 0.9 ? (1 - k) / 0.1 : 1), st = p.style || 'ring'; ctx.save(); ctx.globalCompositeOperation = 'lighter'; glow(ctx, me.x, me.y, 54, c, 0.5 * a); ctx.restore();
                if (st === 'ring' || st === 'orbit') { const n = p.gn || 6; for (let i = 0; i < n; i++) { const an = this.t * 3.4 + i * TAU / n + this.ph; drawGlyph(ctx, p.g || 'orb', me.x + Math.cos(an) * (p.rr || 34), me.y + Math.sin(an) * (p.rr || 34) * (st === 'orbit' ? 0.5 : 1), p.gs || 8, an, i % 2 ? c : c2, a, 1.6); } }
                else if (st === 'wings') { drawGlyph(ctx, 'wing', me.x - 26, me.y - 6, 30, -0.3 + Math.sin(this.t * 8) * 0.1, c, a * 0.8, 1.2); drawGlyph(ctx, 'wing', me.x + 26, me.y - 6, 30, 0.3 - Math.sin(this.t * 8) * 0.1, c, a * 0.8, 1.2); }
                else if (st === 'halo') { neon(ctx, c, 3, a, () => { ctx.beginPath(); ctx.ellipse(me.x, me.y - 30, 18, 6, 0, 0, TAU); }); }
                else if (st === 'dome') { neon(ctx, c, 3, a * 0.8, () => { ctx.beginPath(); ctx.arc(me.x, me.y, 40 + Math.sin(this.t * 6) * 2, 0, TAU); }); neon(ctx, c2, 2, a * 0.6, () => { polyPath(ctx, me.x, me.y, 40, 6, this.t); }); }
                if (p.r) neon(ctx, c, 2, a * 0.35, () => { ctx.beginPath(); ctx.arc(me.x, me.y, p.r, 0, TAU); }); } });
    };
    PR.stop = function (cx, p) {
        const me = getMe(cx), r = p.r || 420, sec = p.sec || 2, c = col(cx, p.c), c2 = col(cx, p.c2 != null ? p.c2 : 1), st = p.style || 'clock', list = foes().filter(e => dist(me.x, me.y, e.x, e.y) < r + (e.r || 0));
        if (!cx.remote) list.forEach(e => { if (!e.st) return; if (e.boss) e.st.slowT = Math.max(e.st.slowT || 0, sec); else e.st.stunT = Math.max(e.st.stunT || 0, sec); });
        ent({ z: 2, life: sec, upd(dt) { this.t += dt; return this.t > this.life; }, draw(ctx) { const k = this.t / this.life, a = Math.min(1, this.t / 0.2) * (k > 0.85 ? (1 - k) / 0.15 : 1); list.forEach(e => { if (e.hp <= 0) return; const rr = (e.r || 18) + 12; if (st === 'clock') { neon(ctx, c, 2, a, () => { ctx.beginPath(); ctx.arc(e.x, e.y - (e.r || 18) - 20, 13, 0, TAU); }); neon(ctx, c2, 2, a, () => { ctx.beginPath(); ctx.moveTo(e.x, e.y - (e.r || 18) - 20); ctx.lineTo(e.x + Math.cos(this.t * 4) * 9, e.y - (e.r || 18) - 20 + Math.sin(this.t * 4) * 9); }); }
                else if (st === 'frost') { drawGlyph(ctx, 'flake', e.x, e.y, rr * 1.2, this.t, c, a * 0.7, 1.2); neon(ctx, c2, 2, a * 0.6, () => { polyPath(ctx, e.x, e.y, rr, 6, 0); }); }
                else if (st === 'gaze') drawGlyph(ctx, 'eye', e.x, e.y - rr - 12, 15, 0, c, a, 1.4);
                else if (st === 'web') { neon(ctx, c, 1.5, a * 0.8, () => { for (let i = 0; i < 8; i++) { const an = i * TAU / 8; ctx.moveTo(e.x, e.y); ctx.lineTo(e.x + Math.cos(an) * rr * 1.3, e.y + Math.sin(an) * rr * 1.3); } ctx.arc(e.x, e.y, rr * 0.7, 0, TAU); }); }
                else neon(ctx, c, 3, a * 0.8, () => { polyPath(ctx, e.x, e.y, rr + Math.sin(this.t * 8) * 3, 0); }); });
                ctx.save(); ctx.globalCompositeOperation = 'lighter'; const wv = (this.t * 700) % r; ctx.globalAlpha = 0.5 * a * (1 - wv / r); ctx.strokeStyle = c; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(me.x, me.y, wv, 0, TAU); ctx.stroke(); ctx.restore(); } });
        emit(me.x, me.y, c, 14, { spd: 320, life: 0.5, size: 4, g: p.g });
    };
    PR.summon = function (cx, p) {
        const me = getMe(cx), n = p.n || 3, dur = p.dur || 5, rate = p.rate || 2, c = col(cx, p.c), c2 = col(cx, p.c2 != null ? p.c2 : 1);
        ent({ z: 1, life: dur, tk: 0, ph: rnd(0, TAU), upd(dt) { this.t += dt; this.tk -= dt; if (this.tk <= 0) { this.tk = 1 / rate; for (let i = 0; i < n; i++) { const q = this.pos(i), f = nearestFoe(q.x, q.y, 900); if (!f) continue; const sp = Object.assign({}, p, { n: 1, spd: p.sspd || 700, life: 1, mv: 'hom', hom: 6, g: p.sg || 'orb', size: p.ss || 9, _m: p._m * 1.0, boom: 0, trail: 'dots', c: p.c2 != null ? p.c2 : 1 }); spawnShot(cx, sp, q, Math.atan2(f.y - q.y, f.x - q.x), i * 0.05, i, null); } } return this.t > this.life; },
            pos(i) { const an = this.ph + this.t * 1.6 + i * TAU / n, rr = p.rr || 70; return { x: me.x + Math.cos(an) * rr, y: me.y - 24 + Math.sin(an * 2) * 14 + Math.sin(an) * rr * 0.4, an: an }; },
            draw(ctx) { const a = Math.min(1, this.t / 0.25) * (this.t > this.life - 0.3 ? (this.life - this.t) / 0.3 : 1); for (let i = 0; i < n; i++) { const q = this.pos(i); drawGlyph(ctx, p.g || 'orb', q.x, q.y + Math.sin(this.t * 5 + i) * 4, p.gs || 15, p.upright ? 0 : q.an, i % 2 ? c2 : c, a, 1.8); } } });
        emit(me.x, me.y, c, 10, { spd: 200, life: 0.5, size: 4, g: p.g });
    };

    // ---------- 檻（多角形の結界）----------
    PR.cage = function (cx, p) {
        const o = org(cx, p), sd = p.sides || 6, R = p.r || 230, dur = p.dur || 2.6, c = col(cx, p.c), c2 = col(cx, p.c2 != null ? p.c2 : 1), me = getMe(cx), follow = (p.at || 'me') === 'me' && p.follow !== false;
        ent({ z: 1, life: dur, x: o.x, y: o.y, tk: 0, upd(dt) { this.t += dt; this.tk -= dt; if (follow) { this.x = me.x; this.y = me.y; } const rr = this.rad(); if (this.tk <= 0 && !cx.remote) { this.tk = p.tick || 0.3; foes().forEach(e => { const d = dist(this.x, this.y, e.x, e.y); if (Math.abs(d - rr) < 36 + (e.r || 0)) hitFoe(cx, e, p._m, 60, Math.atan2(e.y - this.y, e.x - this.x)); }); }
                if (this.t >= dur - 0.01 && !this.did) { this.did = true; if (p.imp) blast(cx, this.x, this.y, R * 0.9, p._m * p.imp, { c: p.c, g: p.g, fin: true }); } return this.t >= dur; },
            rad() { const k = this.t / dur; return k < 0.15 ? R * easeOut(k / 0.15) : (k > 0.8 ? R * (1 - easeOut((k - 0.8) / 0.2) * 0.9) : R); },
            draw(ctx) { const rr = this.rad(), rt = this.t * (p.spin || 1.2), a = Math.min(1, this.t / 0.15); neon(ctx, c, 4, a, () => { polyPath(ctx, this.x, this.y, rr, sd, rt); }); neon(ctx, c2, 2, a * 0.8, () => { polyPath(ctx, this.x, this.y, rr * 0.72, sd, -rt * 1.3); }); if (p.star) neon(ctx, c2, 2, a * 0.7, () => { polyPath(ctx, this.x, this.y, rr, sd, rt + Math.PI / sd); });
                for (let i = 0; i < sd; i++) { const an = rt - Math.PI / 2 + i * TAU / sd; drawGlyph(ctx, p.g || 'rune', this.x + Math.cos(an) * rr, this.y + Math.sin(an) * rr, 14, an + Math.PI / 2, c, a, 1.6); }
                ctx.save(); ctx.globalCompositeOperation = 'lighter'; glow(ctx, this.x, this.y, rr, c, 0.16 * a); ctx.restore(); } });
    };

    // ---------- 近接の斬撃 ----------
    PR.slash = function (cx, p) {
        const n = p.n || 1, st = p.style || 'crescent';
        for (let i = 0; i < n; i++) later(i * (p.gap || 0.12), () => {
            const me = getMe(cx), a = cx.ang + (p.a || 0) + (p.rot || 0) * i + (st === 'spiral' ? i * 1.1 : 0), R = (p.r || 190) * (1 + (p.grow || 0) * i), arc = p.arc || 2.2, c = col(cx, p.c), c2 = col(cx, p.c2 != null ? p.c2 : 1), life = p.life || 0.32, last = i === n - 1;
            if (!cx.remote) foes().forEach(e => { const d = dist(me.x, me.y, e.x, e.y), an = Math.atan2(e.y - me.y, e.x - me.x); let da = an - a; da = Math.atan2(Math.sin(da), Math.cos(da)); const full = st === 'ring' || st === 'spiral' && arc > 6; if (d < R + (e.r || 0) && (full || Math.abs(da) < arc / 2 + 0.1 || (st === 'x' && (Math.abs(Math.abs(da) - 0.7) < 0.5)) || (st === 'cross' && ((Math.abs(da) < 0.35) || Math.abs(Math.abs(da) - Math.PI) < 0.35 || Math.abs(Math.abs(da) - Math.PI / 2) < 0.35)))) hitFoe(cx, e, p._m, p.kb == null ? 160 : p.kb, an, last); });
            ent({ z: 2, life: life, x: me.x, y: me.y, upd(dt) { this.t += dt; return this.t > this.life; }, draw(ctx) { const k = this.t / this.life, al = 1 - k * k, rr = R * (0.55 + 0.45 * easeOut(k)); ctx.save();
                if (st === 'crescent' || st === 'fang') { const dirs = st === 'fang' ? [-1, 1] : [0]; dirs.forEach(dv => { const aa = a + dv * 0.9; ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = 0.85 * al; ctx.fillStyle = c; ctx.beginPath(); ctx.arc(me.x, me.y, rr, aa - arc / 2 * (st === 'fang' ? 0.5 : 1), aa + arc / 2 * (st === 'fang' ? 0.5 : 1)); ctx.arc(me.x - Math.cos(aa) * rr * 0.28, me.y - Math.sin(aa) * rr * 0.28, rr * 0.9, aa + arc / 2 * (st === 'fang' ? 0.5 : 1), aa - arc / 2 * (st === 'fang' ? 0.5 : 1), true); ctx.fill(); }); neon(ctx, c2, 3, al, () => { ctx.beginPath(); ctx.arc(me.x, me.y, rr, a - arc / 2, a + arc / 2); }); }
                else if (st === 'x') { [0.7, -0.7].forEach(d => { neon(ctx, i % 2 ? c2 : c, 6 * (1 - k) + 1, al, () => { ctx.beginPath(); ctx.moveTo(me.x + Math.cos(a + d) * rr, me.y + Math.sin(a + d) * rr); ctx.lineTo(me.x, me.y); ctx.lineTo(me.x + Math.cos(a + d + Math.PI) * rr * 0.5, me.y + Math.sin(a + d + Math.PI) * rr * 0.5); }); }); }
                else if (st === 'cross') { [0, 1, 2, 3].forEach(q => { neon(ctx, c, 5 * (1 - k) + 1, al, () => { ctx.beginPath(); ctx.moveTo(me.x, me.y); ctx.lineTo(me.x + Math.cos(a + q * Math.PI / 2) * rr, me.y + Math.sin(a + q * Math.PI / 2) * rr); }); }); }
                else if (st === 'ring' || st === 'spiral') { neon(ctx, c, 6 * (1 - k) + 1, al, () => { ctx.beginPath(); ctx.arc(me.x, me.y, rr, a + k * 4, a + k * 4 + 4.4); }); neon(ctx, c2, 3, al * 0.8, () => { ctx.beginPath(); ctx.arc(me.x, me.y, rr * 0.8, a + k * 5, a + k * 5 + 3); }); }
                else if (st === 'wave') { neon(ctx, c, 6 * (1 - k) + 1, al, () => { ctx.beginPath(); ctx.arc(me.x - Math.cos(a) * rr * 0.3, me.y - Math.sin(a) * rr * 0.3, rr * 1.1, a - arc / 2, a + arc / 2); }); }
                ctx.restore(); } });
            H().shake(p.sh || 1.5, 0.08); emit(me.x + Math.cos(a) * R * 0.6, me.y + Math.sin(a) * R * 0.6, col(cx, p.c), 6, { spd: 200, life: 0.35, size: 4, a: a, arc: 1.6, g: p.g });
        });
    };

    // ---------- 通ったあとの足跡 ----------
    PR.trail = function (cx, p) {
        const me = getMe(cx), dur = p.dur || 2.2, iv = p.interval || 0.12; let tk = 0;
        ent({ z: 0, life: dur, upd(dt) { this.t += dt; tk -= dt; if (tk <= 0) { tk = iv; const x = me.x, y = me.y; PR.field(cx, Object.assign({}, p, { r: p.fr || 60, dur: p.fdur || 1.4, at: 'cast', style: p.style || 'flame', gn: 5, _m: p._m, tick: 0.3, follow: false, _x: x, _y: y }), { x: x, y: y }); } return this.t > this.life; }, draw() { } });
    };
    // trail 用：field の位置を直接渡せるようにする
    const _field = PR.field; PR.field = function (cx, p, pos) { if (pos) { const q = Object.assign({}, p, { at: 'cast' }), sv = { x: cx.x, y: cx.y }; cx.x = pos.x; cx.y = pos.y; _field(cx, q); cx.x = sv.x; cx.y = sv.y; } else _field(cx, p); };

    // ---------- 彗星 ----------
    PR.comet = function (cx, p) {
        const me = getMe(cx), n = p.n || 1, c = col(cx, p.c), c2 = col(cx, p.c2 != null ? p.c2 : 1);
        for (let i = 0; i < n; i++) later(i * (p.gap || 0.18), () => {
            const o = org(cx, p), tg = p.spread ? { x: o.x + rnd(-p.spread, p.spread), y: o.y + rnd(-p.spread, p.spread) } : o, from = (p.from == null ? -2.2 : p.from) + rnd(-0.12, 0.12), dist0 = 760, sx = tg.x + Math.cos(from) * dist0, sy = tg.y + Math.sin(from) * dist0, T = p.fall || 0.5, sz = p.size || 30;
            ent({ z: 2, life: T + 0.05, upd(dt) { this.t += dt; if (this.t >= T && !this.did) { this.did = true; blast(cx, tg.x, tg.y, p.boom || 160, p._m, { c: p.c, g: p.g, kb: p.kb, fin: i === n - 1 }); H().shake(p.sh || 4, 0.18); H().stop(0.04); return true; } if (Math.random() < 0.6) { const k = clamp(this.t / T, 0, 1); emit(lerp(sx, tg.x, k), lerp(sy, tg.y, k), c2, 1, { spd: 40, life: 0.5, size: sz * 0.35, g: p.tg || 'flame', drag: 2 }); } return false; },
                draw(ctx) { const k = clamp(this.t / T, 0, 1), x = lerp(sx, tg.x, k * k), y = lerp(sy, tg.y, k * k); ctx.save(); neon(ctx, c, sz * 0.5, 0.8, () => { ctx.beginPath(); ctx.moveTo(lerp(sx, tg.x, Math.max(0, k * k - 0.22)), lerp(sy, tg.y, Math.max(0, k * k - 0.22))); ctx.lineTo(x, y); }); ctx.restore(); drawGlyph(ctx, p.g || 'orb', x, y, sz, 0, c2, 1, 2.2);
                    ctx.save(); ctx.globalAlpha = 0.35 * k; ctx.strokeStyle = c; ctx.lineWidth = 2; ctx.setLineDash([6, 6]); ctx.beginPath(); ctx.arc(tg.x, tg.y, (p.boom || 160) * k, 0, TAU); ctx.stroke(); ctx.restore(); } });
        });
    };

    // ---------- 置き型の爆弾 ----------
    PR.mines = function (cx, p) {
        const o = org(cx, p), n = p.n || 6, c = col(cx, p.c), c2 = col(cx, p.c2 != null ? p.c2 : 1);
        for (let i = 0; i < n; i++) { const a = rnd(0, TAU), d = Math.sqrt(Math.random()) * (p.area || 260), x = o.x + Math.cos(a) * d, y = o.y + Math.sin(a) * d, arm = p.arm || 0.5, life = p.dur || 3;
            ent({ z: 0, life: life, upd(dt) { this.t += dt; if (this.t > arm && !cx.remote) { for (const e of foes()) { if (dist(x, y, e.x, e.y) < (p.trig || 80) + (e.r || 0)) { blast(cx, x, y, p.boom || 110, p._m, { c: p.c, g: p.g, kb: p.kb }); return true; } } } if (this.t >= this.life) { blast(cx, x, y, p.boom || 110, p._m * 0.6, { c: p.c, g: p.g }); return true; } return false; },
                draw(ctx) { const arm2 = this.t > arm, bl = arm2 ? 0.6 + 0.4 * Math.sin(this.t * 10) : 0.3; ctx.save(); ctx.globalAlpha = Math.min(1, this.t / 0.2); ctx.strokeStyle = c; ctx.lineWidth = 1.5; ctx.setLineDash([4, 5]); ctx.beginPath(); ctx.arc(x, y, p.trig || 80, 0, TAU); ctx.globalAlpha *= 0.3; ctx.stroke(); ctx.restore(); drawGlyph(ctx, p.g || 'orb', x, y, 11, this.t * (arm2 ? 2 : 0.4), arm2 ? c2 : c, bl, 1.6); } }); }
        emit(o.x, o.y, c, 8, { spd: 240, life: 0.4, size: 4, g: p.g });
    };

    // ---------- 引き寄せ・吹き飛ばし ----------
    PR.pulse = function (cx, p) {
        const o = org(cx, p), r = p.r || 380, f = p.force || 220, c = col(cx, p.c), pull = (p.kind || 'pull') === 'pull';
        ent({ z: 1, life: 0.45, upd(dt) { this.t += dt; if (!cx.remote) foes().forEach(e => { const d = dist(o.x, o.y, e.x, e.y); if (d < r + (e.r || 0) && d > 4) { const s = (pull ? -1 : 1) * f * dt * (1 - d / (r + 1)) * 4; H().push(e, (e.x - o.x) / d * s, (e.y - o.y) / d * s); } }); if (this.t > this.life * 0.3 && !this.did) { this.did = true; foes().forEach(e => { if (!cx.remote && dist(o.x, o.y, e.x, e.y) < r * 0.7 + (e.r || 0)) hitFoe(cx, e, p._m, 20, 0); }); } return this.t > this.life; },
            draw(ctx) { const k = this.t / this.life; for (let i = 0; i < 3; i++) { const kk = clamp(k - i * 0.12, 0, 1), rr = pull ? r * (1 - kk) : r * kk; neon(ctx, i % 2 ? col(cx, 1) : c, 4 * (1 - kk) + 1, (1 - kk) * 0.9, () => { polyPath(ctx, o.x, o.y, Math.max(2, rr), p.sides || 0, kk * 2); }); } } });
    };
    PR.screen = function (cx, p) {
        const c = col(cx, p.c), dur = p.dur || 1.2, dim = p.dim == null ? 0.5 : p.dim;
        ent({ z: -1, life: dur, upd(dt) { this.t += dt; return this.t > this.life; }, draw(ctx) { const v = H().view(), k = this.t / dur, a = k < 0.12 ? k / 0.12 : (k > 0.7 ? (1 - k) / 0.3 : 1); ctx.save(); if (p.flash) { ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = (1 - k) * p.flash; ctx.fillStyle = c; ctx.fillRect(v.x - 40, v.y - 40, v.w + 80, v.h + 80); } else { ctx.globalAlpha = a * dim; ctx.fillStyle = p.tint || '#02000a'; ctx.fillRect(v.x - 40, v.y - 40, v.w + 80, v.h + 80); const me = getMe(cx); ctx.globalCompositeOperation = 'lighter'; glow(ctx, me.x, me.y, 340, c, a * 0.35); } ctx.restore(); } });
    };
    PR.heal = function (cx, p) { if (!cx.remote) H().heal(p.frac || 0.2); const me = getMe(cx); emit(me.x, me.y, col(cx, p.c), 14, { spd: 120, life: 0.8, size: 6, g: p.g || 'cross', up: -90, drag: 1 }); };
    PR.shake = function (cx, p) { H().shake(p.a || 5, p.s || 0.3); if (p.stop) H().stop(p.stop); };

    // ---------- 発動・更新・描画 ----------
    const DMG_K = { shot: 1, ring: 1, beam: 1, rain: 1, field: 1, orbit: 1, chain: 1, dash: 1, blink: 1, clone: 1, wall: 1, vortex: 1, mark: 1, buff: 1, summon: 1, cage: 1, slash: 1, trail: 1, comet: 1, mines: 1, pulse: 1 };
    function hitsOf(p) {
        switch (p.k) {
            case 'shot': return Math.max(1, (p.n || 1) * (p.boom ? 1.3 : 1) * (p.pierce ? 1.1 : 0.85));
            case 'ring': return p.waves || 1;
            case 'beam': { const t = Math.max(1, (p.dur || 0.6) / (p.tick || 0.12)); return Math.max(1, (p.n || 1) * t * ((p.sweep || 0) > 0.6 ? 0.3 : 0.9) * ((p.spread || 0) > 1.2 ? 0.55 : 1)); }
            case 'rain': return Math.max(1, (p.n || 8) * 0.55);
            case 'field': return Math.max(1, (p.dur || 3) / (p.tick || 0.35) * 0.9);
            case 'orbit': return Math.max(2, (p.dur || 2.4) / 0.4 * 0.5 * Math.min(3, (p.n || 6) / 3));
            case 'chain': return p.hops || 6;
            case 'clone': return Math.max(1, (p.n || 6) * (p.slashes || 1) * (p.around === 'foes' ? Math.min(3, (p.maxT || 4)) * 0.5 : 1));
            case 'wall': { const f = p.form || 'line'; const m = f === 'fan' ? 3 : f === 'cross' ? 4 : f === 'twin' ? 2 : f === 'circle' ? 14 : 1; return Math.max(1, (p.n || 8) * m * 0.22); }
            case 'vortex': return Math.max(1, (p.dur || 2.2) / (p.tick || 0.3) * 0.8 + (p.end ? p.end : 0));
            case 'mark': return Math.max(1, Math.min(p.n || 4, 3));
            case 'buff': return p.r ? Math.max(1, (p.sec || 3) / (p.tick || 0.3) * 0.7) : 1;
            case 'summon': return Math.max(1, (p.dur || 5) * (p.rate || 2) * (p.n || 3) * 0.7);
            case 'cage': return Math.max(1, (p.dur || 2.6) / (p.tick || 0.3) * 0.5 + (p.imp || 0));
            case 'slash': return Math.max(1, (p.n || 1) * 0.9);
            case 'trail': return Math.max(1, (p.dur || 2.2) / (p.interval || 0.12) * 0.25);
            case 'comet': return Math.max(1, (p.n || 1) * 0.9);
            case 'mines': return Math.max(1, (p.n || 6) * 0.6);
            default: return 1;
        }
    }
    function cast(sk, o) {
        o = o || {}; if (!sk || !E.host) return false;
        const me = H().me(), cx = { sk: sk, x: o.x != null ? o.x : me.x, y: o.y != null ? o.y : me.y, ang: o.ang != null ? o.ang : (me.ang || 0), pal: sk.pal || ['#ffffff', '#ffeeaa', '#aa8844'], sfx: sk.sfx || null, remote: !!o.remote };
        if (cx.remote) cx.ghost = { x: cx.x, y: cx.y, r: 15, ang: cx.ang };
        let sw = 0; sk.steps.forEach(p => { if (DMG_K[p.k]) sw += (p.dmg == null ? 1 : p.dmg); });
        const unit = BUDGET * (o.mul || 1) * (sk.cal || E.CAL[sk.id] || 1) / Math.max(0.1, sw);
        sk.steps.forEach(p => { const pp = Object.assign({}, p); pp._m = DMG_K[p.k] ? unit * (p.dmg == null ? 1 : p.dmg) / Math.max(1, hitsOf(pp)) : 0; later(p.t || 0, () => { try { if (PR[pp.k]) PR[pp.k](cx, pp); } catch (e) { if (G.console) console.warn('wskill', sk.id, pp.k, e); } }); });
        E.bann.push({ t: 0, life: 1.7, text: sk.name, col: cx.pal[0], col2: cx.pal[1] || '#fff', cx: cx });
        E.count++; return true;
    }
    function update(dt) {
        E.t += dt;
        for (let i = E.tim.length - 1; i >= 0; i--) if (E.tim[i].t <= E.t) { const f = E.tim[i].fn; E.tim.splice(i, 1); try { f(); } catch (e) { if (G.console) console.warn('wskill timer', e); } }
        for (let i = E.ents.length - 1; i >= 0; i--) { let done = true; try { done = E.ents[i].upd(dt); } catch (e) { if (G.console) console.warn('wskill ent', e); } if (done) E.ents.splice(i, 1); }
        for (let i = E.parts.length - 1; i >= 0; i--) { const q = E.parts[i]; q.life -= dt; if (q.life <= 0) { E.parts.splice(i, 1); continue; } const dm = Math.exp(-q.drag * dt); q.vx *= dm; q.vy = q.vy * dm + q.grav * dt; q.x += q.vx * dt; q.y += q.vy * dt; q.rot += q.vr * dt; }
        E.bann.forEach(b => { b.t += dt; }); E.bann = E.bann.filter(b => b.t < b.life);
        if (E.life) { E.life.t -= dt; if (E.life.t <= 0) E.life = null; }
        if (E.cdLeft > 0) E.cdLeft = Math.max(0, E.cdLeft - dt);
    }
    function draw(ctx) {
        if (!E.ents.length && !E.parts.length && !E.bann.length) return;
        ctx.save();
        const layers = [-1, 0, 1, 2]; layers.forEach(z => { E.ents.forEach(e => { if ((e.z == null ? 1 : e.z) === z) { try { e.draw(ctx); } catch (er) { /* 描画の失敗でゲームは止めない */ } } }); if (z === 1) drawParts(ctx); });
        const v = H() && H().view ? H().view() : null;
        E.bann.forEach(b => { if (!v) return; const k = b.t / b.life, a = k < 0.12 ? k / 0.12 : (k > 0.75 ? (1 - k) / 0.25 : 1), x = v.x + v.w / 2, y = v.y + v.h * 0.2 - (1 - easeOut(Math.min(1, k * 6))) * -18; ctx.save(); ctx.globalAlpha = a; ctx.font = 'bold 30px "Hiragino Mincho ProN","Yu Mincho",serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.lineJoin = 'round'; ctx.lineWidth = 7; ctx.strokeStyle = 'rgba(0,0,0,0.85)'; ctx.strokeText(b.text, x, y); const w = ctx.measureText(b.text).width; ctx.globalCompositeOperation = 'lighter'; const gr = ctx.createLinearGradient(x - w / 2, 0, x + w / 2, 0); gr.addColorStop(0, b.col); gr.addColorStop(0.5, '#ffffff'); gr.addColorStop(1, b.col2); ctx.fillStyle = gr; ctx.globalCompositeOperation = 'source-over'; ctx.fillText(b.text, x, y); ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = a * 0.6; neon(ctx, b.col, 2, 0.8, () => { ctx.beginPath(); ctx.moveTo(x - w / 2 - 30, y + 24); ctx.lineTo(x + w / 2 + 30, y + 24); }); ctx.restore(); });
        ctx.restore();
    }
    function drawParts(ctx) { ctx.save(); ctx.globalCompositeOperation = 'lighter'; E.parts.forEach(q => { const k = q.life / q.max; if (q.g) drawGlyph(ctx, q.g, q.x, q.y, q.size * (0.5 + k * 0.7), q.rot, q.col, k, 0); else { ctx.globalAlpha = k; ctx.fillStyle = q.col; ctx.beginPath(); ctx.arc(q.x, q.y, q.size * (0.4 + k * 0.6), 0, TAU); ctx.fill(); } }); ctx.restore(); }

    const WSkill = {
        BUDGET: BUDGET, PR: PR, E: E, hitsOf: hitsOf, DMG_K: DMG_K,
        bind(host) { E.host = host; },
        add(def) { if (!def || !def.id) return; def.steps = def.steps || []; E.SK[def.id] = def; },
        get(id) { return E.SK[id] || null; },
        list() { return Object.keys(E.SK).map(k => E.SK[k]); },
        setCal(map) { E.CAL = map || {}; },
        cast: cast,
        castRemote(id, x, y, ang) { const sk = E.SK[id]; if (!sk) return false; return cast(sk, { x: x, y: y, ang: ang, remote: true, mul: 1 }); },
        update: update, draw: draw,
        busy() { return E.tim.length > 0 || E.ents.length > 0; },
        clear() { E.ents.length = 0; E.parts.length = 0; E.tim.length = 0; E.bann.length = 0; E.life = null; },
        cdLeft() { return E.cdLeft; }, startCd(sec) { E.cdLeft = sec; E.cdMax = sec; }, cdMax() { return E.cdMax; },
        entCount() { return E.ents.length; }, now() { return E.t; }
    };
    G.WSkill = WSkill;
    if (typeof module !== 'undefined' && module.exports) module.exports = WSkill;
})(typeof window !== 'undefined' ? window : globalThis);
