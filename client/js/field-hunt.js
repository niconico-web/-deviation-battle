// フィールド探索：各世界4フィールド。ボスを探して倒す＋採取ポイント＋大討伐戦ボスの乱入
(function () {
    'use strict';
    const NAMES = { 1: ['🌳 始まりの森', '🐸 霧の沼地', '🏺 古代の遺跡', '🌋 灼けた火山'], 2: ['🪨 砕けた高原', '🌲 逆さの樹海', '🪞 鏡の砂漠', '🕰️ 歪んだ廃都'],
        3: ['☁️ 雲上の庭', '⚒️ 神の鉱山', '🌊 星の海淵', '📚 禁書の谷'], 4: ['🌉 蒸気の峡谷', '⚙️ 歯車の丘', '💾 電脳の野', '🏭 廃工廠'], 5: ['💫 星屑の原', '🌀 銀河の裂け目', '⚫ 地平の果て', '🪐 重力の谷'] };
    const stages = () => window.STAGE_DATA.STAGES;
    // その世界の通常ステージを4つに分ける（どのボスがいるかは、出撃するまで分からない）
    function fieldOf(s) {
        const list = stages().filter(x => x.world === s.world && NAMES[x.world] && x.boss && !x.bossOnly && !x.raid && !x.corridor && !x.rush && !x.pvp && !x.ambush);
        const i = list.findIndex(x => x.id === s.id); if (i < 0) return null;
        const k = i % 4; return { name: NAMES[s.world][k], ids: list.filter((x, j) => j % 4 === k).map(x => x.id) };
    }
    function button(el, s, go) {
        const f = fieldOf(s); if (!f || el.querySelector('#sbFieldGo')) return;
        const b = document.createElement('button'); b.id = 'sbFieldGo'; b.type = 'button';
        b.textContent = f.name + ' を探索（ソロ）'; b.style.cssText = 'display:block;width:100%;margin:8px 0;padding:10px;font-weight:700';
        b.onclick = () => go(f); el.insertBefore(b, el.children[2] || null);
    }

    const R = Math.random, far = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
    // ---------- 始まりの森：毎回同じ地形（覚えるほど有利になる） ----------
    const FW = 4200, FH = 3000, LAIR = { x: 3650, y: 520 }, DEN = { x: 3550, y: 2450 };
    const BRIDGES = [800, 2250], riverX = y => 1550 + Math.sin(y / 420) * 160;
    const inWater = o => Math.abs(o.x - riverX(o.y)) < 110 && !BRIDGES.some(b => Math.abs(o.y - b) < 110);
    const cliffAt = x => x > 2650 && !(x > 3050 && x < 3280) && !(x > 3900);      // 巣の下の崖（2か所の坂から上る）
    let seed = 7; const sr = () => (seed = seed * 16807 % 2147483647) / 2147483647;
    const TREES = [];
    for (let n = 0; n < 600 && TREES.length < 130; n++) {
        const t = { x: 120 + sr() * (FW - 240), y: 120 + sr() * (FH - 240), r: 26 + sr() * 22 };
        const dense = t.x > 1900 && t.x < 3000;      // 中央は密林
        if ((!dense && sr() < 0.6) || Math.abs(t.x - riverX(t.y)) < 200 || Math.abs(t.y - 1150) < 150 && t.x > 2500 || BRIDGES.some(b => Math.abs(t.y - b) < 130) || far(t, LAIR) < 520 || far(t, DEN) < 420 || (t.x < 700 && Math.abs(t.y - 1500) < 400) || TREES.some(o => far(o, t) < o.r + t.r + 70)) continue;
        TREES.push(t);
    }
    const PRINTS = [[650, 1100], [1100, 830], [1450, 800], [1900, 820], [2400, 1000], [2850, 1300], [3160, 1150], [3300, 850]];
    function collide(o, r) {
        TREES.forEach(t => { const d = far(o, t), m = t.r * 0.6 + r; if (d < m && d > 0) { o.x = t.x + (o.x - t.x) / d * m; o.y = t.y + (o.y - t.y) / d * m; } });
        if (cliffAt(o.x) && Math.abs(o.y - 1150) < 45 + r) o.y = o.y < 1150 ? 1105 - r : 1195 + r;
    }
    function areaOf(p) { return p.x > 2650 && p.y < 1150 ? '崖の上' : p.x < riverX(p.y) - 110 ? '入口の広場' : p.x < riverX(p.y) + 250 ? '川辺' : p.x < 3000 ? '密林' : '奥の泉'; }
    function ground(ctx) {
        ctx.fillStyle = '#2f5a2c'; ctx.fillRect(0, 0, FW, FH);
        ctx.fillStyle = '#3f7436'; ctx.fillRect(0, 1100, 900, 800);
        ctx.fillStyle = '#21431f'; ctx.fillRect(1850, 1200, 1150, 1800);
        ctx.fillStyle = '#5b6b45'; ctx.fillRect(2650, 0, FW - 2650, 1150);
        const line = (w, c) => { ctx.strokeStyle = c; ctx.lineWidth = w; ctx.beginPath(); for (let y = 0; y <= FH; y += 60) ctx.lineTo(riverX(y), y); ctx.stroke(); };
        line(260, '#8a7a4a'); line(220, '#2a78b8'); line(70, '#4aa0d8');
        ctx.fillStyle = '#8a5a2a'; BRIDGES.forEach(b => { ctx.fillRect(riverX(b) - 180, b - 100, 360, 200); });
        ctx.fillStyle = '#4a3a2c';
        for (let x = 2660; x < FW; x += 40) if (cliffAt(x)) ctx.fillRect(x, 1105, 42, 90);
        ctx.fillStyle = '#4a9ad0'; ctx.beginPath(); ctx.arc(DEN.x, DEN.y, 170, 0, 6.29); ctx.fill();
        ctx.font = '34px sans-serif'; PRINTS.forEach(p => ctx.fillText('🐾', p[0], p[1]));
        TREES.forEach(t => {
            ctx.fillStyle = 'rgba(0,0,0,.3)'; ctx.beginPath(); ctx.arc(t.x + 14, t.y + 18, t.r * 1.3, 0, 6.29); ctx.fill();
            ['#1c4a20', '#2c6a2c', '#42883a'].forEach((c, i) => { ctx.fillStyle = c; ctx.beginPath(); ctx.arc(t.x - i * 7, t.y - i * 9, t.r * (1.3 - i * 0.38), 0, 6.29); ctx.fill(); });
        });
    }
    let F = null;
    function init(A) {
        const w = A.W(), h = A.H();
        const mats = typeof MATERIAL_DATA !== 'undefined' ? Object.keys(MATERIAL_DATA).filter(k => MATERIAL_DATA[k].rarity === Math.min(4, A.world)) : [];
        const forest = A.name.indexOf('始まりの森') >= 0; if (forest) A.clearRocks();
        const spot = () => { const p = { x: 200 + R() * (w - 400), y: 200 + R() * (h - 400) }; if (forest) collide(p, 40); return p; };
        const pts = mats.length ? Array.from({ length: 14 }, () => Object.assign(spot(), { id: mats[R() * mats.length | 0], icon: ['🌿', '⛏️', '🪵'][R() * 3 | 0], t: 0 })) : [];
        let lair = { x: R() < 0.5 ? 350 : w - 350, y: 300 + R() * (h - 600) };
        if (forest) lair = LAIR; else if (far(lair, A.me()) < 1400) lair.x = w - lair.x;
        let force = false; try { force = localStorage.getItem('sbFieldRaid') === '1'; } catch (e) {}
        F = { forest: forest, area: '', last: null, fled: 0, pts: pts, lair: lair, found: false, bag: {}, hint: 8, at: force ? 5 : (R() < 0.3 ? 45 + R() * 105 : Infinity), raid: null, atk: 3, away: 0 };
        A.say('🏞 ' + A.name + '：どこかにボスがいる。足跡を追え！');
    }
    const add = (id, n) => { F.bag[id] = (F.bag[id] || 0) + n; };
    function update(dt, A) {
        if (!F) init(A);
        const me = A.me(), run = A.run, W = A.W(), H = A.H();
        if (F.forest) {
            if (F.last && inWater(me)) { me.x += (F.last.x - me.x) * 0.45; me.y += (F.last.y - me.y) * 0.45; }      // 川は足が遅くなる
            collide(me, me.r); F.last = { x: me.x, y: me.y };
            A.enemies().forEach(e => { if (!e.boss && !e.intruder) collide(e, e.r); });
            const a = areaOf(me); if (a !== F.area) { F.area = a; A.say('📍 ' + a); }
            const b = A.enemies().find(e => e.boss && !e.echo && e.hp > 0);
            if (b && !F.fled && b.hp < b.maxHp * 0.5) { F.fled = 1; A.say('🩸 ' + b.def.name + ' が逃げ出した！ 奥の泉へ追え！'); }
            if (b && F.fled === 1) {
                const d = far(b, DEN);
                if (d < 40) F.fled = 2; else { b.x += (DEN.x - b.x) / d * Math.min(d, 520 * dt); b.y += (DEN.y - b.y) / d * Math.min(d, 520 * dt); b.st.stunT = 0.2; }
            }
        }
        run.shopMats = F.bag;      // 勝って生還したときだけ受け取れる
        run.need = 1; run.kills = F.found ? 1 : 0;
        if (!me.dead) F.pts.forEach(p => {
            if (p.done) return;
            p.t = far(p, me) < 60 ? p.t + dt : 0;
            if (p.t >= 1.2) { p.done = true; add(p.id, 2); A.say(p.icon + ' ' + A.matName(p.id) + ' ×2 を採取（クリアで持ち帰り）'); }
        });
        if (!F.found) {
            if ((F.hint -= dt) <= 0) {
                F.hint = 12; const dx = F.lair.x - me.x, dy = F.lair.y - me.y, d = Math.hypot(dx, dy);
                A.say('🐾 足跡は' + (dy < -200 ? '北' : dy > 200 ? '南' : '') + (dx < -200 ? '西' : dx > 200 ? '東' : '') + 'へ続いている' + (d < 1100 ? '（近い！）' : ''));
            }
            if (far(F.lair, me) < 650) { F.found = true; A.boss(F.lair); }
        }
        if (run.time >= F.at && !F.raid) {      // 乱入：選択なしで、自分のすぐ近くに現れる
            F.at = Infinity; const a = R() * 6.28;
            F.raid = A.raid(Math.max(150, Math.min(W - 150, me.x + Math.cos(a) * 420)), Math.max(150, Math.min(H - 150, me.y + Math.sin(a) * 420)));
        }
        let e = F.raid; if (!e) return;
        if (e.kind === 'increase') { const g = A.enemies().filter(o => (o.arch === 'slime' || o.arch === 'heart') && !o.dead && o.hp > 0); if (g.length) e = F.raid = Object.assign(g[0], { kind: 'increase' }); }
        const sweep = () => A.enemies().filter(o => o.necroM || o.zombie || (e.kind === 'increase' && (o.arch === 'slime' || o.arch === 'heart'))).forEach(o => { o.hp = 0; o.dead = true; A.remove(o); });
        if (e.dead || e.hp <= 0) {
            sweep();
            F.pts.slice(0, 3).forEach(p => add(p.id, 5)); run.stats.coins += 3000; F.raid = null;
            A.say('🏆 乱入した大型を討伐！ 素材と3000コイン（クリアで持ち帰り）'); return;
        }
        F.away = far(e, me) > 1300 ? F.away + dt : 0;
        if (F.away > 8) { e.hp = 0; e.dead = true; A.remove(e); sweep(); F.raid = null; A.say('💨 ' + e.def.name + ' から逃げ切った'); return; }
        if ((F.atk -= dt) <= 0) {
            F.atk = 2.2; A.raidMove(e); return;
        }
    }
    function draw(ctx) {
        if (!F) return;
        ctx.save(); ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        if (F.forest) ground(ctx);
        F.pts.forEach(p => { if (p.done) return; ctx.font = '34px sans-serif'; ctx.fillText(p.icon, p.x, p.y); if (p.t > 0) { ctx.strokeStyle = '#fff'; ctx.lineWidth = 4; ctx.beginPath(); ctx.arc(p.x, p.y, 30, -1.57, -1.57 + 6.28 * p.t / 1.2); ctx.stroke(); } });
        ctx.restore();
    }
    window.SBField = { fieldOf: fieldOf, button: button, update: update, draw: draw };
})();
