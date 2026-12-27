// 没入感レイヤー：空気の粒・光と影・環境音・足音・心音・ボス登場演出・カメラの先読み
// 左の「演出」ボタンで切れる（重い端末用）
(function () {
    'use strict';
    const KEY = 'sb_immersion';
    let on = true; try { on = localStorage.getItem(KEY) !== '0'; } catch (e) { /* 保存できない環境 */ }
    const calm = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
    // tint:空気の色 n:粒の数 vx,vy:流れ wind:風の高さ(Hz) ev:ときどき鳴る音
    const T = {
        grass: { c: '#d9f58a', tint: '30,70,40', n: 34, vx: 14, vy: 8, s: 3, wind: 500, ev: 'bird' },
        sand: { c: '#f0d9a0', tint: '110,70,20', n: 46, vx: 120, vy: 12, s: 2, wind: 750, ev: null },
        snow: { c: '#ffffff', tint: '40,70,120', n: 50, vx: 18, vy: 55, s: 3, wind: 900, ev: null },
        lava: { c: '#ff8a3c', tint: '120,25,0', n: 42, vx: 6, vy: -45, s: 3, wind: 180, ev: 'crackle', glow: true },
        stone: { c: '#9fb0c8', tint: '8,10,24', n: 24, vx: 4, vy: 10, s: 2, wind: 220, ev: 'drip' },
        void: { c: '#b58cff', tint: '35,0,70', n: 42, vx: -8, vy: -18, s: 3, wind: 130, ev: 'hum', glow: true }
    };
    let th = T.stone, parts = [], last = 0, vig = null, vigKey = '', hpPrev = null, hurt = 0, heart = 0, step = 0, evT = 4;
    let px = 0, py = 0, lx = 0, ly = 0, title = 0, drum = 0, lastT = 0, finalSeen = false, bossT = 0, bossName = '', seenBoss = false, boss = 0;
    let warn = 0, mark = 1, call = 0, callText = '', ac = null, out = null, windF = null, noise = null;

    function audio() {
        if (!window.SBSound) return false;
        if (!ac) {
            ac = SBSound.ac(); if (!ac) return false;
            noise = ac.createBuffer(1, ac.sampleRate * 2, ac.sampleRate);
            const d = noise.getChannelData(0); let v = 0;
            for (let i = 0; i < d.length; i++) { v = (v + 0.04 * (Math.random() * 2 - 1)) / 1.04; d[i] = v * 3; }
            out = ac.createGain(); out.gain.value = 0; out.connect(ac.destination);
            const src = ac.createBufferSource(); src.buffer = noise; src.loop = true;
            windF = ac.createBiquadFilter(); windF.type = 'lowpass';
            const g = ac.createGain(); g.gain.value = 0.22;
            src.connect(windF); windF.connect(g); g.connect(out); src.start();
        }
        return true;
    }
    function blip(f0, f1, dur, vol, delay, type) {
        if (!out) return;
        const t = ac.currentTime + (delay || 0), o = ac.createOscillator(), g = ac.createGain();
        o.type = type || 'sine'; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + dur);
        g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol, t + 0.012); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
        o.connect(g); g.connect(out); o.start(t); o.stop(t + dur + 0.02);
    }
    const EV = {
        bird: () => { const f = 2200 + Math.random() * 900; blip(f, f * 1.3, 0.09, 0.05); blip(f * 1.2, f * 0.9, 0.12, 0.04, 0.13); },
        drip: () => { blip(900, 1700, 0.08, 0.09); blip(900, 1700, 0.08, 0.025, 0.28); },
        crackle: () => { for (let i = 0; i < 4; i++) blip(180 + Math.random() * 500, 60, 0.04, 0.07, i * 0.07 * Math.random(), 'square'); },
        hum: () => blip(70, 52, 2.2, 0.14)
    };
    document.addEventListener('visibilitychange', () => { if (out && document.hidden) out.gain.value = 0; });

    function vignette(w, h) {      // 周りを暗くする絵は、大きさが変わったときだけ作る
        const key = w + 'x' + h + th.tint; if (key === vigKey) return vig;
        vigKey = key; vig = document.createElement('canvas'); vig.width = Math.ceil(w / 4); vig.height = Math.ceil(h / 4);
        const g = vig.getContext('2d'), W = vig.width, H = vig.height;
        const r = g.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.3, W / 2, H / 2, Math.hypot(W, H) * 0.56);
        r.addColorStop(0, 'rgba(' + th.tint + ',0)'); r.addColorStop(1, 'rgba(' + th.tint + ',0.62)');
        g.fillStyle = r; g.fillRect(0, 0, W, H); return vig;
    }
    function edge(ctx, w, h, a) {
        const g = ctx.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.35, w / 2, h / 2, Math.hypot(w, h) * 0.55);
        g.addColorStop(0, 'rgba(190,0,20,0)'); g.addColorStop(1, 'rgba(190,0,20,' + a + ')');
        ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
    }
    function banner(ctx, w, h, text, sub, t, max, color) {
        const a = Math.max(0, Math.min(1, (max - t) * 3, t * 2)), y = h * 0.26;
        ctx.save(); ctx.globalAlpha = a; ctx.textAlign = 'center';
        ctx.fillStyle = 'rgba(0,0,0,0.55)'; ctx.fillRect(0, y - 34, w, 66);
        ctx.fillStyle = color; ctx.fillRect(w / 2 - 110 * a, y + 10, 220 * a, 2);
        ctx.font = 'bold ' + Math.min(30, w / 14) + 'px serif'; ctx.fillText(text, w / 2, y + 2);
        ctx.font = '12px serif'; ctx.fillStyle = '#ddd'; ctx.fillText(sub, w / 2, y + 26); ctx.restore();
    }

    window.SBImm = {
        // カメラを進む向きへ少し先に出す
        lead(me) {
            if (!on || calm) return { x: 0, y: 0 };
            return { x: lx, y: ly };
        },
        frame(ctx, s) {
            const now = performance.now(), dt = Math.min(0.05, (now - (last || now)) / 1000); last = now;
            const me = s.me, w = s.w, h = s.h;
            if (!s.running || !on) { if (out) out.gain.value = 0; return; }
            if (hpPrev === null) {      // 開始
                th = T[s.kind] || T.stone; title = 3.2; px = me.x; py = me.y; hpPrev = me.hp;
                for (let i = 0; i < th.n; i++) parts.push({ x: Math.random() * w, y: Math.random() * h, z: 0.4 + Math.random(), p: Math.random() * 7 });
            }
            const mx = me.x - px, my = me.y - py, d = Math.hypot(mx, my), tp = d > 200, sp = !tp && dt ? d / dt : 0; px = me.x; py = me.y;
            const k = 1 - Math.exp(-dt * 2.5), cl = v => Math.max(-60, Math.min(60, v));
            lx += ((tp || !dt ? 0 : cl(mx / dt * 0.22)) - lx) * k; ly += ((tp || !dt ? 0 : cl(my / dt * 0.22)) - ly) * k;
            // 空気の粒（カメラが動くと手前ほど速く流れる）
            ctx.save(); ctx.fillStyle = th.c; if (th.glow) ctx.globalCompositeOperation = 'lighter';
            const boost = boss ? 1.8 : 1;
            for (const p of parts) {
                p.p += dt * 1.5;
                p.x = (p.x + (th.vx * boost + Math.sin(p.p) * 10) * p.z * dt - (tp ? 0 : mx) * p.z * 0.5 + w) % w;
                p.y = (p.y + th.vy * boost * p.z * dt - (tp ? 0 : my) * p.z * 0.5 + h) % h;
                ctx.globalAlpha = 0.2 + 0.4 * p.z * (0.6 + 0.4 * Math.sin(p.p * 2));
                const sz = Math.max(1, th.s * p.z); ctx.fillRect(p.x | 0, p.y | 0, sz, sz);
            }
            ctx.restore();
            ctx.drawImage(vignette(w, h), 0, 0, w, h);
            // ダメージと瀕死
            if (me.hp < hpPrev) hurt = Math.min(0.75, hurt + 0.2 + (hpPrev - me.hp) / (me.maxHp || 1));
            hpPrev = me.hp; hurt = Math.max(0, hurt - dt * 1.6);
            const low = !me.dead && me.hp < me.maxHp * (s.boss ? 0.45 : 0.3);
            heart -= dt;
            if (low && heart <= 0) { heart = 0.9; blip(70, 42, 0.14, 0.5); blip(62, 38, 0.14, 0.35, 0.2); }
            const beat = low ? 0.28 + 0.22 * Math.max(0, (heart - 0.6) / 0.3) : 0;
            if (hurt + beat > 0.01) edge(ctx, w, h, Math.min(0.8, hurt + beat));
            // ボス戦の緊張：残りHPが減るほど太鼓が速くなり、25%未満で画面が赤く脈打つ
            const final = !!s.boss && s.bossHp < 0.25;
            if (!s.boss) finalSeen = false;
            if (final && !finalSeen) { finalSeen = true; lastT = 2.2; blip(90, 30, 1.2, 0.6, 0, 'sawtooth'); }
            const gap = final ? 0.34 : s.bossHp < 0.5 ? 0.48 : 0.66;
            drum -= dt;
            if (s.boss && drum <= 0 && !me.dead && bossT <= 0) {
                drum = gap;
                if (audio() && !SBSound.isMuted()) { blip(95, 40, 0.16, 0.45); if (final) blip(80, 38, 0.12, 0.3, gap / 2); }
            }
            if (final) edge(ctx, w, h, 0.22 + 0.25 * Math.max(0, drum / gap));
            if (lastT > 0) { lastT -= dt; banner(ctx, w, h, '死闘', 'あと少し。だが、敵も本気だ', Math.max(0, lastT), 2.2, '#ff2a2a'); }
            // 予告の中にいるとき：着弾が近いほど速く鳴る
            warn -= dt;
            if (s.danger) {
                ctx.save(); ctx.textAlign = 'center'; ctx.font = 'bold 26px sans-serif'; ctx.lineWidth = 4; ctx.strokeStyle = '#000'; ctx.fillStyle = '#ffdf3a';
                ctx.strokeText('！', w / 2, h / 2 - 48); ctx.fillText('！', w / 2, h / 2 - 48); ctx.restore();
                edge(ctx, w, h, 0.25);
                if (warn <= 0 && !SBSound.isMuted()) { warn = Math.max(0.09, Math.min(0.4, s.danger * 0.3)); blip(1250, 1100, 0.06, 0.16, 0, 'square'); }
            }
            // ボスの残りHPの節目
            if (!s.boss) mark = 1;
            else {
                const m = s.bossHp <= 0.1 ? 0.1 : s.bossHp <= 0.25 ? 0.25 : s.bossHp <= 0.5 ? 0.5 : 1;
                if (m < mark && s.bossHp > 0) { mark = m; call = 1.8; callText = m === 0.1 ? 'あと一撃まで追い詰めた！' : m === 0.25 ? '決死の抵抗' : '本性を現した'; blip(90, 40, 1.0, 0.5, 0, 'sawtooth'); }
            }
            if (call > 0 && bossT <= 0) { call -= dt; banner(ctx, w, h, callText, s.boss || '', Math.max(0, call), 1.8, '#ff4d4d'); }
            // 音
            if (audio()) {
                const mute = SBSound.isMuted() || document.hidden;
                out.gain.value = mute ? 0 : 0.5;
                windF.frequency.value = th.wind * (boss ? 0.6 : 1) * (1 + 0.3 * Math.sin(now / 1700));
                if (!mute) {
                    evT -= dt; if (evT <= 0) { evT = 2.5 + Math.random() * 6; if (th.ev && !boss) EV[th.ev](); }
                    step -= dt; if (sp > 60 && step <= 0 && !me.dead) { step = 0.3; blip(120 + Math.random() * 50, 50, 0.07, 0.13, 0, 'triangle'); }
                }
            }
            // ボス登場：上下の黒帯と名前
            boss = s.boss ? 1 : 0;
            if (s.boss && !seenBoss) { seenBoss = true; bossT = 2.8; title = 0; bossName = s.boss; blip(55, 30, 1.6, 0.6, 0, 'sawtooth'); }
            if (!s.boss) seenBoss = false;
            if (bossT > 0) {
                bossT -= dt; const bar = h * 0.08 * Math.max(0, Math.min(1, bossT * 2, (2.8 - bossT) * 3));
                ctx.fillStyle = '#000'; ctx.fillRect(0, 0, w, bar); ctx.fillRect(0, h - bar, w, bar);
                banner(ctx, w, h, bossName, '強大な気配が近づく…', Math.max(0, bossT), 2.8, '#ff4d4d');
            } else if (title > 0) { title -= dt; banner(ctx, w, h, s.stage, s.diff, Math.max(0, title), 3.2, '#ffd86b'); }
        }
    };

    const btn = document.createElement('button');
    const label = () => { btn.textContent = '演出 ' + (on ? 'ON' : 'OFF'); };
    btn.style.cssText = 'position:fixed;left:4px;top:42%;z-index:6;font-size:10px;padding:3px 6px;border:0;border-radius:6px;background:rgba(0,0,0,.45);color:#fff;opacity:.7';
    btn.addEventListener('click', () => { on = !on; try { localStorage.setItem(KEY, on ? '1' : '0'); } catch (e) { /* 保存できない環境 */ } label(); btn.blur(); });
    label(); document.body.appendChild(btn);
})();
