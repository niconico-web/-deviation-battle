// ============================================================
// サウンド (sound.js)
//  ・音声ファイルを使わず、Web Audio API で効果音とBGMをその場で合成する
//  ・AudioContext はブラウザの仕様上「ユーザー操作のあと」でしか作れないため、
//    最初のタップ／キー入力で初期化する
//  ・BGMは画面ごとに自動で切り替わる（下の PAGE_BGM）。Mキーでミュート切替
// ============================================================
(function () {
    'use strict';

    const STORE_KEY = 'sb_sound_v1';
    let muted = false;
    try { muted = localStorage.getItem(STORE_KEY) === '0'; } catch (e) { /* noop */ }

    let ctx = null, master = null, musicBus = null, sfxBus = null, noiseBuf = null, sfxRev = null, PV = 1, combo = 0, comboAt = 0;      // PV＝今鳴らす効果音の高さ（毎回少し変える）
    let bgmName = null, bgmStep = 0, bgmNextTime = 0, bgmTimer = null;
    const lastPlay = new Map();   // 連打でSEが重なりすぎないよう、名前ごとの最小間隔

    // ---------- 初期化（ユーザー操作が必要） ----------
    function ac() {
        if (!ctx) {
            const AC = window.AudioContext || window.webkitAudioContext;
            if (!AC) return null;
            try { ctx = new AC(); } catch (e) { return null; }
            master = ctx.createGain(); master.gain.value = muted ? 0 : 0.55; const clip = ctx.createWaveShaper(), curve = new Float32Array(1025);
            for (let i = 0; i < 1025; i++) { const x = i / 512 - 1, a = Math.abs(x); curve[i] = Math.sign(x) * (a < 0.7 ? a : 0.7 + 0.28 * Math.tanh((a - 0.7) / 0.28)); }
            clip.curve = curve; master.connect(clip); clip.connect(ctx.destination);
            musicBus = ctx.createGain(); musicBus.gain.value = 0.42; musicBus.connect(master);
            sfxBus = ctx.createGain(); sfxBus.gain.value = 1.1; sfxBus.connect(master);
            const len = Math.floor(ctx.sampleRate * 1);
            noiseBuf = ctx.createBuffer(1, len, ctx.sampleRate);
            const d = noiseBuf.getChannelData(0);
            for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
        }
        if (ctx.state === 'suspended') ctx.resume();
        return ctx;
    }

    // ---------- 音を鳴らす部品 ----------
    function tone(o) {
        const c = ac(); if (!c || muted) return;
        const t0 = c.currentTime + (o.delay || 0);
        const dur = o.dur || 0.15;
        const osc = c.createOscillator(), g = c.createGain();
        osc.type = o.type || 'square';
        const pv = o.bus ? 1 : PV;
        osc.frequency.setValueAtTime(Math.max(20, o.f * pv), t0);
        if (o.f2) osc.frequency.exponentialRampToValueAtTime(Math.max(20, o.f2 * pv), t0 + dur);
        const v = o.vol == null ? 0.25 : o.vol;
        g.gain.setValueAtTime(0.0001, t0);
        g.gain.exponentialRampToValueAtTime(v, t0 + Math.min(o.att || 0.01, dur * 0.6));
        g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
        osc.connect(g); g.connect(o.bus || sfxBus);
        if (o.rev && sfxRev) g.connect(sfxRev);
        osc.start(t0); osc.stop(t0 + dur + 0.05);
    }
    function noise(o) {
        const c = ac(); if (!c || muted || !noiseBuf) return;
        const t0 = c.currentTime + (o.delay || 0);
        const dur = o.dur || 0.1;
        const src = c.createBufferSource(); src.buffer = noiseBuf; src.loop = true;
        const f = c.createBiquadFilter(); f.type = o.filter || 'bandpass';
        f.frequency.setValueAtTime(o.f || 1200, t0);
        if (o.f2) f.frequency.exponentialRampToValueAtTime(Math.max(40, o.f2), t0 + dur);
        f.Q.value = o.q || 1;
        const g = c.createGain();
        const v = o.vol == null ? 0.2 : o.vol;
        g.gain.setValueAtTime(0.0001, t0);
        g.gain.exponentialRampToValueAtTime(v, t0 + 0.008);
        g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
        src.connect(f); f.connect(g); g.connect(o.bus || sfxBus);
        if (o.rev && sfxRev) g.connect(sfxRev);
        src.start(t0); src.stop(t0 + dur + 0.05);
    }
    const N2F = m => 440 * Math.pow(2, (m - 69) / 12);   // MIDIノート番号 → 周波数

    // ---------- ソウルライク風の効果音：波形を先に作っておき、鳴らすときは再生するだけ（軽くて割れない） ----------
    const SR = 32000, TAU = Math.PI * 2;
    function make(len, parts) {      // parts を足し合わせ → 軽く歪ませる → 残響 → 音量をそろえる
        const d = new Float32Array(Math.floor(SR * len));
        parts.layers.forEach(fn => fn(d));
        if (parts.low) {      // 重心を下げる：低い成分を持ち上げる
            let a = 0, b = 0; const c = 1 - Math.exp(-TAU * 230 / SR);
            for (let i = 0; i < d.length; i++) { a += (d[i] - a) * c; b += (a - b) * c; d[i] += b * parts.low; }
        }
        const drive = parts.drive || 1.4;
        for (let i = 0; i < d.length; i++) d[i] = Math.tanh(d[i] * drive);
        if (parts.rev) [[0.0437, 0.72], [0.0611, 0.7], [0.0831, 0.66]].forEach(([t, fb]) => {      // くし形の残響（石造りの広間）
            const n = Math.floor(t * SR), buf = new Float32Array(n); let lp = 0;
            for (let i = 0; i < d.length; i++) { const out = buf[i % n]; lp += (out - lp) * 0.3; buf[i % n] = d[i] + lp * fb; d[i] += out * parts.rev / 3; }
        });
        let pk = 0; for (let i = 0; i < d.length; i++) pk = Math.max(pk, Math.abs(d[i]));
        const k = (parts.peak || 0.8) / (pk || 1), fade = Math.floor(SR * 0.02);
        for (let i = 0; i < d.length; i++) d[i] *= k * Math.min(1, i / 24, (d.length - i) / fade);      // 頭と尻の「プツッ」を防ぐ
        return d;
    }
    // ノイズ（帯域を f0→f1 に動かす）。mode 'l'こもり 'b'帯域 'h'鋭い。grain：ザラザラ（肉や岩が裂ける感じ）
    const nz = (at, dur, f0, f1, vol, mode, q, grain, att) => d => {
        let lo = 0, bd = 0, g = 1; const s0 = Math.floor(at * SR), n = Math.floor(dur * SR), a = (att || 0.002) * SR;
        for (let i = 0; i < n && s0 + i < d.length; i++) {
            const u = i / n, fc = Math.min(SR / 6.5, f0 * Math.pow(f1 / f0, u)), F = 2 * Math.sin(Math.PI * fc / SR), x = Math.random() * 2 - 1;
            lo += F * bd; const hi = x - lo - bd / (q || 1); bd += F * hi;
            if (grain && i % 110 === 0) g = Math.pow(Math.random(), grain) * 2.2;
            d[s0 + i] += (mode === 'l' ? lo : mode === 'h' ? hi : bd) * vol * g * Math.min(1, i / a) * Math.pow(1 - u, 2.2);
        }
    };
    // 音程が下がる低音（ドン）
    const boomLo = (at, dur, f0, f1, vol) => d => { let ph = 0; const s0 = Math.floor(at * SR), n = Math.floor(dur * SR); for (let i = 0; i < n && s0 + i < d.length; i++) { const u = i / n; ph += TAU * f0 * Math.pow(f1 / f0, u) / SR; d[s0 + i] += Math.sin(ph) * vol * Math.min(1, i / 40) * Math.pow(1 - u, 2); } };
    // 金属：整数倍でない倍音を、少しずらした2本ずつ重ねて「ギィン」とうならせる
    const metal = (at, dur, base, vol) => d => [1, 1.41, 2.13, 2.76, 3.57, 4.69, 6.11].forEach((r, k) => [1, 1.0067].forEach(det => {
        const f = base * r * det; if (f > SR * 0.45) return;
        const s0 = Math.floor(at * SR), n = Math.floor(dur * SR), decay = 4 + k * 1.3, w = TAU * f / SR;
        for (let i = 0; i < n && s0 + i < d.length; i++) d[s0 + i] += Math.sin(w * i + k) * vol / (1 + k * 0.35) * Math.exp(-decay * i / n);
    }));
    // うなる声・魔力（のこぎり波）
    const growl = (at, dur, f0, f1, vol, att) => d => { let ph = 0, lp = 0; const s0 = Math.floor(at * SR), n = Math.floor(dur * SR); for (let i = 0; i < n && s0 + i < d.length; i++) { const u = i / n; ph = (ph + f0 * Math.pow(f1 / f0, u) * (1 + 0.04 * Math.sin(i / SR * 190)) / SR) % 1; lp += ((ph * 2 - 1) - lp) * 0.22; d[s0 + i] += lp * vol * Math.min(1, u / (att || 0.02)) * Math.pow(1 - u, 1.4); } };

    const click = at => nz(at, 0.012, 5000, 3000, 1.6, 'h', 0.8);
    const SOULS = {      // 名前: [長さ(秒), 作り方, 音量, 種類の数]
        hit:     [0.65, () => ({ low: 1.4, drive: 2.2, rev: 0.32, layers: [click(0), nz(0, 0.26, 2400, 260, 1.1, 'b', 1.3, 2), nz(0.015, 0.45, 900, 110, 1, 'l', 1, 1), boomLo(0, 0.38, 130, 38, 1.5), metal(0, 0.3, 520, 0.1)] }), 0.65, 4],      // ズシャッ
        crit:    [1.8, () => ({ low: 1.5, drive: 2.4, rev: 0.55, layers: [click(0), metal(0, 1.5, 330, 0.34), nz(0.02, 0.55, 3400, 220, 1.3, 'b', 1.1, 2), nz(0.04, 0.8, 1100, 80, 1.1, 'l', 1, 1), boomLo(0, 0.85, 105, 28, 1.7), boomLo(0.09, 0.6, 72, 30, 0.9)] }), 0.8, 3],          // ガキィン＋ズシャァ
        guard:   [1.7, () => ({ low: 0.9, drive: 1.9, rev: 0.6, layers: [click(0), click(0.008), metal(0, 1.6, 440, 0.45), metal(0.004, 0.8, 1180, 0.18), boomLo(0, 0.45, 140, 42, 1.3), nz(0, 0.3, 1200, 150, 0.8, 'l', 1, 1)] }), 0.8, 2],      // ガキィン！
        swing:   [0.36, () => ({ low: 1.2, rev: 0.12, layers: [nz(0, 0.34, 160, 1500, 1, 'b', 2, 0, 0.14)] }), 0.36, 3],
        hurt:    [1.0, () => ({ low: 1.6, drive: 2.6, rev: 0.35, layers: [click(0), boomLo(0, 0.6, 100, 28, 1.8), nz(0, 0.35, 700, 90, 1.3, 'l', 1.2, 2), nz(0.03, 0.22, 1800, 500, 0.6, 'b', 1.5, 3), growl(0.02, 0.35, 100, 52, 0.6)] }), 0.8, 2],
        die:     [1.2, () => ({ low: 1.3, drive: 2, rev: 0.45, layers: [nz(0, 0.75, 2800, 140, 1.2, 'b', 1, 2), boomLo(0.04, 0.65, 90, 28, 1.3), nz(0.12, 0.8, 600, 70, 0.9, 'l', 1, 1)] }), 0.65, 3],
        bossdie: [3.6, () => ({ low: 1.5, drive: 2.2, rev: 0.75, layers: [click(0), metal(0, 3.4, 110, 0.4), boomLo(0, 2.2, 90, 22, 1.7), nz(0, 2.4, 2000, 60, 1.2, 'l', 1, 1), boomLo(0.5, 1.6, 68, 24, 1.4), metal(0.5, 2.6, 165, 0.25)] }), 0.9, 1],
        boom:    [1.5, () => ({ low: 1.7, drive: 2.6, rev: 0.5, layers: [click(0), boomLo(0, 1.1, 85, 23, 1.8), nz(0, 1.3, 1500, 55, 1.4, 'l', 1, 1)] }), 0.65, 3],
        slash:   [0.45, () => ({ low: 0.5, drive: 2.4, rev: 0.2, layers: [nz(0, 0.11, 7500, 900, 1.6, 'b', 1.1, 0, 0.012), click(0.03), nz(0.035, 0.22, 3200, 350, 1.1, 'b', 1, 3), boomLo(0.03, 0.2, 160, 45, 0.9)] }), 0.6, 4],      // ズバッ
        shing:   [1.5, () => ({ rev: 0.55, layers: [nz(0, 0.16, 1800, 5000, 0.9, 'h', 1.2, 0, 0.11), click(0.12), metal(0.12, 1.3, 2350, 0.34), metal(0.125, 0.9, 3520, 0.16), metal(0.12, 0.35, 1180, 0.14)] }), 0.5, 2],      // シャキーン
        // ---- 武器ごとの攻撃音 ----
        atk_heavy:   [0.55, () => ({ low: 1.3, rev: 0.2, layers: [nz(0, 0.45, 90, 750, 1.3, 'b', 1.8, 0, 0.22)] }), 0.45, 3],                    // ブォン
        atk_thrust:  [0.22, () => ({ layers: [nz(0, 0.18, 1400, 5200, 1, 'b', 3, 0, 0.05)] }), 0.34, 3],                                          // シュッ
        atk_whip:    [0.5, () => ({ drive: 2, rev: 0.3, layers: [nz(0, 0.18, 300, 3000, 0.7, 'b', 3, 0, 0.14), click(0.19), nz(0.19, 0.06, 5000, 2000, 1.8, 'h', 1)] }), 0.45, 3],      // ヒュパァン
        atk_fist:    [0.16, () => ({ layers: [nz(0, 0.13, 300, 1500, 1.1, 'b', 2, 0, 0.04)] }), 0.36, 3],
        atk_pistol:  [0.55, () => ({ drive: 3, rev: 0.3, layers: [click(0), nz(0, 0.07, 3500, 1200, 1.8, 'b', 0.7), boomLo(0, 0.18, 220, 55, 1.2), nz(0.02, 0.3, 1500, 200, 0.6, 'l', 1)] }), 0.45, 3],      // パァン
        atk_shotgun: [1.0, () => ({ low: 1.4, drive: 3.2, rev: 0.45, layers: [click(0), nz(0, 0.18, 3000, 500, 1.8, 'b', 0.6, 2), boomLo(0, 0.5, 130, 30, 1.7), nz(0.03, 0.6, 1200, 90, 0.9, 'l', 1, 1), click(0.42), click(0.52)] }), 0.6, 2],      // ドガンッ・ガシャ
        atk_cannon:  [1.3, () => ({ low: 1.6, drive: 2.8, rev: 0.55, layers: [click(0), boomLo(0, 0.9, 90, 24, 1.8), nz(0, 1.0, 1800, 60, 1.3, 'l', 1, 1), metal(0.03, 0.4, 210, 0.15)] }), 0.6, 2],
        atk_bow:     [0.5, () => ({ rev: 0.15, layers: [growl(0, 0.2, 190, 140, 1.1, 0.005), click(0), nz(0.03, 0.32, 3800, 1300, 0.8, 'b', 4, 0, 0.04)] }), 0.45, 3],      // ビィン・ヒュッ
        atk_throw:   [0.45, () => ({ layers: [nz(0, 0.13, 600, 1800, 1, 'b', 4, 0, 0.06), nz(0.12, 0.13, 700, 2100, 0.8, 'b', 4, 0, 0.06), nz(0.24, 0.15, 800, 2400, 0.6, 'b', 4, 0, 0.07)] }), 0.36, 3],      // ヒュンヒュン
        atk_magic:   [0.6, () => ({ rev: 0.5, layers: [metal(0, 0.45, 1250, 0.16), nz(0, 0.3, 700, 4500, 0.7, 'b', 6, 0, 0.12), boomLo(0.02, 0.2, 500, 900, 0.3)] }), 0.36, 3],      // キュイン
        atk_saw:     [0.4, () => ({ drive: 3, layers: [growl(0, 0.36, 95, 120, 1.2, 0.08), nz(0, 0.36, 900, 1500, 0.7, 'b', 2, 4)] }), 0.34, 3],
        // ---- 武器ごとの命中音 ----
        hit_shot:    [0.3, () => ({ drive: 2.4, rev: 0.15, layers: [click(0), nz(0, 0.1, 2600, 700, 1.3, 'b', 2, 2), boomLo(0, 0.1, 200, 70, 1)] }), 0.5, 4],      // ビシッ
        hit_arrow:   [0.4, () => ({ low: 0.8, drive: 2, rev: 0.15, layers: [click(0), boomLo(0, 0.16, 180, 60, 1.4), nz(0, 0.1, 900, 250, 1, 'l', 1.5, 2), growl(0.02, 0.22, 130, 125, 0.25)] }), 0.55, 4],      // ドスッ
        hit_blunt:   [0.75, () => ({ low: 1.7, drive: 2.6, rev: 0.35, layers: [click(0), boomLo(0, 0.5, 110, 30, 1.8), nz(0, 0.3, 700, 90, 1.3, 'l', 1.2, 3), metal(0, 0.18, 180, 0.12)] }), 0.7, 3],      // ドゴォ
        hit_punch:   [0.3, () => ({ low: 1.3, drive: 2.2, layers: [boomLo(0, 0.2, 190, 55, 1.4), nz(0, 0.08, 1500, 300, 1, 'b', 1, 1)] }), 0.6, 4],      // バシッ
        hit_pierce:  [0.35, () => ({ low: 0.7, drive: 2.2, rev: 0.15, layers: [click(0), nz(0, 0.16, 5200, 1100, 1.2, 'b', 2.5, 3), boomLo(0.02, 0.15, 150, 50, 1)] }), 0.55, 4],      // ザクッ
        hit_whip:    [0.3, () => ({ drive: 2.6, rev: 0.25, layers: [click(0), nz(0, 0.09, 6500, 2500, 1.8, 'h', 1), boomLo(0, 0.08, 250, 90, 0.7)] }), 0.5, 3],      // パシィン
        hit_magic:   [0.6, () => ({ rev: 0.5, layers: [click(0), metal(0, 0.4, 880, 0.2), nz(0, 0.25, 3000, 400, 0.8, 'b', 2, 2), boomLo(0, 0.25, 140, 45, 0.9)] }), 0.5, 3],
        swipe:   [0.22, () => ({ layers: [nz(0, 0.2, 600, 2400, 0.9, 'b', 2, 0, 0.05)] }), 0.18, 2],
        heavy:   [1.2, () => ({ low: 1.6, drive: 2.2, rev: 0.45, layers: [nz(0, 0.34, 100, 1100, 1, 'b', 2, 0, 0.2), boomLo(0.22, 0.75, 85, 25, 1.8), nz(0.22, 0.6, 1000, 90, 1.1, 'l', 1, 2), metal(0.22, 0.5, 240, 0.12)] }), 0.75, 2],
        charge:  [0.45, () => ({ layers: [nz(0, 0.45, 300, 2200, 0.8, 'b', 5, 0, 0.35)] }), 0.16, 1],
        bosscharge: [0.8, () => ({ low: 1.4, rev: 0.35, layers: [growl(0, 0.75, 48, 130, 1, 0.5), nz(0, 0.75, 200, 1800, 0.6, 'b', 3, 1, 0.5)] }), 0.5, 1],
        cast_fire:    [0.8, () => ({ low: 1.3, drive: 2, rev: 0.3, layers: [nz(0, 0.7, 500, 1500, 1.2, 'b', 0.8, 1, 0.08), boomLo(0, 0.35, 140, 40, 0.9)] }), 0.55, 2],
        cast_ice:     [0.8, () => ({ rev: 0.45, layers: [click(0), metal(0, 0.6, 2100, 0.22), metal(0.05, 0.5, 2750, 0.16), nz(0, 0.25, 4800, 3000, 0.7, 'h', 1, 3)] }), 0.45, 2],
        cast_thunder: [1.0, () => ({ low: 1.3, drive: 3, rev: 0.4, layers: [click(0), nz(0, 0.12, 4800, 2500, 1.6, 'h', 1, 2), nz(0.02, 0.9, 1800, 70, 1.2, 'l', 1, 2), boomLo(0.02, 0.5, 90, 30, 1)] }), 0.6, 2],
        cast_rock:    [0.7, () => ({ low: 1.5, drive: 2, rev: 0.25, layers: [boomLo(0, 0.4, 90, 30, 1.3), nz(0, 0.55, 800, 140, 1.3, 'l', 1.3, 3)] }), 0.55, 2],
        cast_poison:  [0.6, () => ({ rev: 0.2, layers: [nz(0, 0.5, 1100, 380, 1.2, 'b', 5, 3, 0.03)] }), 0.4, 2],
        cast_slime:   [0.45, () => ({ layers: [boomLo(0, 0.22, 380, 70, 1), nz(0.03, 0.3, 700, 250, 0.9, 'l', 2, 2)] }), 0.45, 2],
        cast_slash:   [0.8, () => ({ low: 0.8, drive: 1.7, rev: 0.35, layers: [nz(0, 0.24, 900, 5000, 1.2, 'b', 3, 0, 0.1), metal(0.09, 0.6, 760, 0.34), click(0.09)] }), 0.55, 2],
        cast_beast:   [0.6, () => ({ drive: 2.5, rev: 0.25, layers: [growl(0, 0.5, 170, 75, 1), nz(0, 0.4, 800, 2000, 0.6, 'b', 2, 2, 0.05)] }), 0.5, 2],
        cast_dark:    [0.9, () => ({ low: 1.3, drive: 1.6, rev: 0.55, layers: [growl(0, 0.7, 320, 55, 0.8), growl(0, 0.7, 329, 58, 0.6), boomLo(0, 0.45, 80, 32, 0.8)] }), 0.5, 2]
    };
    // 武器の種類 → { atk: 振る・撃つ音, hit: 当たった音 }。一覧に無い種類は、飛び道具なら魔法、それ以外は斬る・打つの標準の音
    const WSND = {};
    [['sword dagger katana dual_swords twinblade claws fan scythe rapier nightblade voidblade gatekey', 'swing', 'slash'],
     ['greatsword axe halberd gunblade gearblade', 'atk_heavy', 'slash'], ['chainsaw', 'atk_saw', 'slash'],
     ['hammer flail eater rod xmasbag', 'atk_heavy', 'hit_blunt'], ['fist boots', 'atk_fist', 'hit_punch'],
     ['spear lance trident abysstrident', 'atk_thrust', 'hit_pierce'], ['whip kusarigama', 'atk_whip', 'hit_whip'],
     ['pistol magicgun', 'atk_pistol', 'hit_shot'], ['shotgun', 'atk_shotgun', 'hit_shot'], ['cannon mortar railgun orbital', 'atk_cannon', 'boom'],
     ['bow crossbow comet', 'atk_bow', 'hit_arrow'], ['chakram boomerang', 'atk_throw', 'slash'], ['sling', 'atk_throw', 'hit_blunt'],
     ['wand tome scepter esper prism bit chime supportstaff necromance unbreakable', 'atk_magic', 'hit_magic']
    ].forEach(([types, atk, hit]) => types.split(' ').forEach(t => { WSND[t] = { atk: atk, hit: hit }; }));
    const weaponSound = (type, kind) => WSND[type] || (kind === 'proj' ? { atk: 'atk_magic', hit: 'hit_magic' } : { atk: 'swing', hit: 'hit' });
    const bufs = new Map(), voices = [];
    function bufOf(name, i) {
        const key = name + i; let b = bufs.get(key);
        if (!b) { const S = SOULS[name], data = make(S[0], S[1]()); b = ctx.createBuffer(1, data.length, SR); b.getChannelData(0).set(data); bufs.set(key, b); }
        return b;
    }
    function warm() {      // 戦闘中に作って引っかからないよう、すき間の時間に1つずつ作っておく
        const list = []; Object.keys(SOULS).forEach(n => { for (let i = 0; i < SOULS[n][3]; i++) list.push([n, i]); });
        const next = () => { const x = list.shift(); if (!x || !ctx) return; try { bufOf(x[0], x[1]); } catch (e) { return; } setTimeout(next, 60); };
        setTimeout(next, 300);
    }
    // 雑魚の音は「まとめ枠」で1つにする。鳴っている間に重なった分は鳴らさず、今の音を少しだけ大きくする（数の多さは伝わる）
    const MERGE = { atk: 0.5, charge: 0.9, boom: 0.35 }, merged = {};      // 枠ごとの、まとめる時間（秒）
    function souls(name, slot) {
        const c = ac(); if (!c || muted) return;
        const S = SOULS[name], m = slot && merged[slot];
        if (m && c.currentTime - m.at < MERGE[slot]) { m.n = Math.min(3, m.n + 1); m.g.gain.setTargetAtTime(m.vol * (1 + m.n * 0.1), c.currentTime, 0.02); return; }
        const src = c.createBufferSource(), g = c.createGain();
        src.buffer = bufOf(name, Math.floor(Math.random() * S[3])); src.playbackRate.value = 0.94 + Math.random() * 0.12; g.gain.value = S[2];
        src.connect(g); g.connect(sfxBus); src.start();
        if (slot) merged[slot] = { at: c.currentTime, g: g, vol: S[2], n: 0 };
        // 重なりすぎると音が濁るので、同じ音は2つ・全体で7つまで（古いものから素早く消す）
        voices.push({ name: name, g: g, src: src, end: c.currentTime + S[0] * 1.1 });
        for (let i = voices.length - 1; i >= 0; i--) if (voices[i].end < c.currentTime) voices.splice(i, 1);
        const same = voices.filter(v => v.name === name);
        const old = same.length > 2 ? same[0] : voices.length > 7 ? voices[0] : null;
        if (old) { voices.splice(voices.indexOf(old), 1); old.g.gain.setTargetAtTime(0, c.currentTime, 0.015); try { old.src.stop(c.currentTime + 0.08); } catch (e) { /* 停止済み */ } }
    }

    // ---------- 効果音 ----------
    const MIN_GAP = { hit_shot: 0.07, hit_arrow: 0.07, hit_blunt: 0.1, hit_punch: 0.07, hit_pierce: 0.07, hit_whip: 0.07, hit_magic: 0.09, slash: 0.07, shing: 0.3, hit: 0.07, crit: 0.12, swing: 0.1, coin: 0.05, hurt: 0.15, die: 0.1, boom: 0.14, swipe: 0.15, heavy: 0.2, charge: 0.4, bosscharge: 0.4 };
    const SFX = {
        click:   () => tone({ f: 880, f2: 660, dur: 0.05, vol: 0.12, type: 'square' }),
        swing:   () => { noise({ dur: 0.13, vol: 0.28, f: 900, f2: 4200, q: 2.5 }); noise({ dur: 0.1, vol: 0.14, f: 5000, f2: 1200, q: 4, delay: 0.04 }); },
        hit:     () => { snap(0.3); thump(210, 0.11, 0.55); noise({ dur: 0.08, vol: 0.38, f: 1300, f2: 220, q: 0.9 }); tone({ f: 320, f2: 80, dur: 0.06, vol: 0.14, type: 'square' }); },
        crit:    () => { snap(0.45, { dur: 0.045 }); thump(260, 0.24, 0.75, { rev: 1 }); noise({ dur: 0.16, vol: 0.45, f: 2400, f2: 180, q: 0.8, rev: 1 }); ring(1760, 0.3, 0.13, { delay: 0.015, rev: 1 }); },
        hurt:    () => { thump(150, 0.2, 0.6); tone({ f: 260, f2: 70, dur: 0.2, vol: 0.28, type: 'sawtooth' }); noise({ dur: 0.14, vol: 0.3, f: 700, f2: 120, q: 1 }); },
        die:     () => { thump(180, 0.14, 0.45); noise({ dur: 0.18, vol: 0.3, f: 3000, f2: 300, q: 0.7, rev: 1 }); tone({ f: 520, f2: 1300, dur: 0.09, vol: 0.16, type: 'triangle', delay: 0.03 }); tone({ f: 1560, dur: 0.1, vol: 0.1, type: 'sine', delay: 0.09 }); },
        bossdie: () => { thump(140, 0.9, 0.85, { rev: 1 }); noise({ dur: 0.9, vol: 0.5, f: 2600, f2: 60, q: 0.6, filter: 'lowpass', rev: 1 }); [0, 0.16, 0.3].forEach(d => { snap(0.35, { delay: d }); thump(220, 0.18, 0.45, { delay: d, rev: 1 }); }); ring(880, 1.1, 0.12, { delay: 0.35, rev: 1 }); },
        boom:    () => { snap(0.3); thump(120, 0.42, 0.7, { rev: 1 }); noise({ dur: 0.4, vol: 0.38, f: 1800, f2: 80, q: 0.7, filter: 'lowpass', rev: 1 }); },
        swipe:   () => noise({ dur: 0.14, vol: 0.24, f: 700, f2: 3200, q: 2 }),
        heavy:   () => { noise({ dur: 0.2, vol: 0.34, f: 400, f2: 2600, q: 2, rev: 1 }); thump(130, 0.3, 0.55, { delay: 0.1, rev: 1 }); },
        charge:  () => tone({ f: 240, f2: 760, dur: 0.45, vol: 0.07, type: 'triangle', att: 0.3 }),
        bosscharge: () => { tone({ f: 55, f2: 220, dur: 0.55, vol: 0.26, type: 'sawtooth', att: 0.4 }); noise({ dur: 0.55, vol: 0.14, f: 300, f2: 3600, q: 3 }); },
        cast_fire:    () => { noise({ dur: 0.45, vol: 0.45, f: 300, f2: 1500, q: 0.8, rev: 1 }); thump(170, 0.25, 0.45); [0.08, 0.15, 0.24, 0.3].forEach(d => snap(0.12, { delay: d })); },
        cast_ice:     () => { [2093, 2637, 3136].forEach((f, i) => ring(f, 0.22, 0.09, { delay: i * 0.035, rev: 1 })); noise({ dur: 0.2, vol: 0.2, f: 6000, filter: 'highpass' }); },
        cast_thunder: () => { snap(0.55, { dur: 0.05, f: 2500 }); noise({ dur: 0.35, vol: 0.45, f: 3500, f2: 90, q: 0.6, filter: 'lowpass', rev: 1 }); tone({ f: 1600, f2: 60, dur: 0.16, vol: 0.2, type: 'sawtooth' }); },
        cast_rock:    () => { thump(100, 0.3, 0.65); noise({ dur: 0.3, vol: 0.35, f: 500, f2: 150, q: 1.5, rev: 1 }); },
        cast_poison:  () => { [0, 0.06, 0.13].forEach(d => tone({ f: 180, f2: 620, dur: 0.08, vol: 0.2, type: 'sine', delay: d })); noise({ dur: 0.25, vol: 0.18, f: 1200, f2: 500, q: 4 }); },
        cast_slime:   () => { tone({ f: 420, f2: 90, dur: 0.18, vol: 0.34, type: 'sine' }); tone({ f: 150, f2: 480, dur: 0.14, vol: 0.2, type: 'sine', delay: 0.07 }); },
        cast_slash:   () => { noise({ dur: 0.18, vol: 0.34, f: 1500, f2: 6500, q: 3 }); ring(2350, 0.28, 0.1, { delay: 0.03, rev: 1 }); },
        cast_beast:   () => { tone({ f: 190, f2: 85, dur: 0.3, vol: 0.3, type: 'sawtooth', rev: 1 }); noise({ dur: 0.25, vol: 0.3, f: 900, f2: 2600, q: 2 }); },
        cast_dark:    () => { tone({ f: 620, f2: 90, dur: 0.35, vol: 0.22, type: 'sawtooth', rev: 1 }); tone({ f: 630, f2: 96, dur: 0.35, vol: 0.18, type: 'square', rev: 1 }); thump(90, 0.3, 0.4); },
        correct: () => { tone({ f: N2F(76), dur: 0.09, vol: 0.22, type: 'sine' }); tone({ f: N2F(81), dur: 0.14, vol: 0.22, type: 'sine', delay: 0.08 }); },
        wrong:   () => tone({ f: 200, f2: 110, dur: 0.22, vol: 0.22, type: 'square' }),
        coin:    () => { tone({ f: 990, dur: 0.06, vol: 0.16, type: 'square' }); tone({ f: 1320, dur: 0.12, vol: 0.16, type: 'square', delay: 0.06 }); },
        levelup: () => [72, 76, 79, 84].forEach((m, i) => tone({ f: N2F(m), dur: 0.12, vol: 0.2, type: 'square', delay: i * 0.07 })),
        heal:    () => { tone({ f: N2F(67), dur: 0.15, vol: 0.15, type: 'sine' }); tone({ f: N2F(74), dur: 0.2, vol: 0.15, type: 'sine', delay: 0.1 }); },
        skill:   () => { tone({ f: 440, f2: 880, dur: 0.18, vol: 0.2, type: 'sawtooth' }); noise({ dur: 0.15, vol: 0.12, f: 2000, f2: 4000, q: 3 }); },
        ult:     () => { tone({ f: 110, f2: 440, dur: 0.4, vol: 0.3, type: 'sawtooth' }); noise({ dur: 0.35, vol: 0.28, f: 800, f2: 300, q: 1 }); tone({ f: N2F(81), dur: 0.3, vol: 0.18, type: 'square', delay: 0.25 }); },
        dash:    () => noise({ dur: 0.15, vol: 0.18, f: 600, f2: 2400, q: 2 }),
        guard:   () => tone({ f: 330, f2: 220, dur: 0.12, vol: 0.18, type: 'triangle' }),
        boss:    () => { tone({ f: 98, dur: 0.7, vol: 0.35, type: 'sawtooth' }); tone({ f: 147, dur: 0.7, vol: 0.25, type: 'sawtooth', delay: 0.05 }); noise({ dur: 0.5, vol: 0.15, f: 300, q: 1 }); },
        victory: () => [72, 76, 79, 84, 88].forEach((m, i) => tone({ f: N2F(m), dur: 0.22, vol: 0.22, type: 'square', delay: i * 0.12 })),
        defeat:  () => [67, 64, 60, 55].forEach((m, i) => tone({ f: N2F(m), dur: 0.3, vol: 0.2, type: 'triangle', delay: i * 0.18 })),
        energy:  () => tone({ f: 1320, dur: 0.05, vol: 0.1, type: 'sine' }),
        chest:   () => { tone({ f: N2F(72), dur: 0.1, vol: 0.18, type: 'triangle' }); tone({ f: N2F(79), dur: 0.16, vol: 0.18, type: 'triangle', delay: 0.09 }); }
    };

    function sfx(name, opt) {
        const slot = name === 'boom' ? 'boom' : opt && opt.mob ? (name === 'charge' ? 'charge' : 'atk') : null;
        const fn = SOULS[name] ? () => souls(name, slot) : name.indexOf('cast_') === 0 ? () => souls('cast_dark', slot) : SFX[name]; if (!fn) return;
        const now = ac() ? ctx.currentTime : 0;
        const gap = MIN_GAP[name] || 0;
        if (gap) {
            const last = lastPlay.get(name) || -9;
            if (now - last < gap) return;
            lastPlay.set(name, now);
        }
        PV = 0.94 + Math.random() * 0.12;      // 同じ音の連打が単調にならないように
        if (name === 'hit' || name === 'crit') { combo = now - comboAt < 0.7 ? Math.min(12, combo + 1) : 0; comboAt = now; PV *= 1 + combo * 0.028; }      // 当て続けると音が上がっていく
        try { fn(); } catch (e) { /* 音が出なくてもゲームは続く */ }
        PV = 1;
    }

    // ---------- BGM：その場で作曲する ----------
    //  以前は「2小節を延々と繰り返す」だけで、すぐに飽きた。いまは、コード進行・旋律・ベース・ドラムを、
    //  8小節ずつの「段落」（静か→盛り上がり→サビ→ブレイク）に分けて作り、旋律は周回のたびに一部が変わる。
    //  曲はステージごとに違う（同じステージでは同じ曲。stage.id から決める）。ボス・大討伐戦・ボスラッシュ・無限回廊・対戦・勝利も別の曲。
    const SCALES = { major: [0, 2, 4, 5, 7, 9, 11], minor: [0, 2, 3, 5, 7, 8, 10], dorian: [0, 2, 3, 5, 7, 9, 10], phrygian: [0, 1, 3, 5, 7, 8, 10], harm: [0, 2, 3, 5, 7, 8, 11], lydian: [0, 2, 4, 6, 7, 9, 11], mixo: [0, 2, 4, 5, 7, 9, 10] };
    function rng(seed) { let s = (seed | 0) || 1; return () => { s ^= s << 13; s ^= s >>> 17; s ^= s << 5; return ((s >>> 0) % 100000) / 100000; }; }      // 同じ種からは、同じ乱数列（曲を作り直せる）
    function hashStr(str) { let h = 2166136261; for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
    function degNote(T, d, oct) { const sc = SCALES[T.scale], n = sc.length, i = d - 1, o = Math.floor(i / n); return T.root + sc[((i % n) + n) % n] + 12 * (o + (oct || 0)); }      // 音階の第d音（1始まり。7を超える・0以下もOK）

    // 曲の設計：bpm／root（主音のMIDI番号）／scale／progs（コード進行：各小節の度数。8小節）／form（8小節ずつの段落の並び）
    //  form の項目：p=どの進行か　bass=ベースの型　pad=和音の持続音　arp=アルペジオ('8'/'16')　lead=旋律(1普通/2まばら)　harm=ハモリ　drums=ドラムの型　crash=段落の頭にシンバル　fill=最後の小節でフィル　build=最後の2小節で盛り上げ
    const TRACKS = {
        town: [
            { bpm: 90, root: 60, scale: 'major', swing: 0.1, lw: 'triangle', lv: 0.12, dense: 0, progs: { a: [1, 5, 6, 3, 4, 1, 4, 5], b: [6, 4, 1, 5, 6, 4, 2, 5] },
              form: [{ p: 'a', bass: 'half', pad: 1, arp: '8', lead: 2 }, { p: 'a', bass: 'half', pad: 1, arp: '8', lead: 1, drums: 'soft' }, { p: 'b', bass: 'eighth', pad: 1, arp: '8', lead: 1, harm: 1, drums: 'soft' }, { p: 'a', bass: 'half', pad: 1, lead: 2 }] },
            { bpm: 84, root: 62, scale: 'lydian', swing: 0.14, lw: 'triangle', lv: 0.12, dense: 0, progs: { a: [1, 3, 4, 1, 6, 4, 2, 5], b: [4, 1, 6, 3, 4, 2, 5, 1] },
              form: [{ p: 'a', bass: 'half', pad: 1, arp: '8', lead: 2 }, { p: 'b', bass: 'walk', pad: 1, arp: '8', lead: 1, drums: 'soft' }, { p: 'a', bass: 'half', pad: 1, arp: '8', lead: 1, harm: 1, drums: 'soft' }, { p: 'b', bass: 'half', pad: 1, lead: 2 }] }
        ],
        stage: [
            { bpm: 126, root: 57, scale: 'dorian', swing: 0, lw: 'square', lv: 0.1, dense: 1, progs: { a: [1, 7, 6, 7, 1, 7, 6, 5], b: [4, 4, 1, 1, 6, 6, 5, 5] },
              form: [{ p: 'a', bass: 'eighth', pad: 1, drums: 'soft', lead: 2 }, { p: 'a', bass: 'drive', arp: '8', lead: 1, drums: 'rock', crash: 1 }, { p: 'b', bass: 'drive', arp: '16', lead: 1, harm: 1, drums: 'drive', fill: 1 }, { p: 'a', bass: 'half', pad: 1, arp: '8', lead: 2, build: 1 }] },
            { bpm: 116, root: 62, scale: 'major', swing: 0.06, lw: 'square', lv: 0.095, dense: 1, progs: { a: [1, 5, 6, 4, 1, 5, 4, 5], b: [2, 5, 1, 6, 4, 5, 3, 5] },
              form: [{ p: 'a', bass: 'eighth', pad: 1, arp: '8', lead: 1, drums: 'soft' }, { p: 'a', bass: 'walk', arp: '8', lead: 1, harm: 1, drums: 'rock', crash: 1 }, { p: 'b', bass: 'eighth', pad: 1, arp: '16', lead: 1, drums: 'rock', fill: 1 }, { p: 'a', bass: 'half', pad: 1, lead: 2, build: 1 }] },
            { bpm: 132, root: 52, scale: 'phrygian', swing: 0, lw: 'sawtooth', lv: 0.07, dense: 1, progs: { a: [1, 2, 1, 7, 1, 2, 3, 2], b: [6, 7, 1, 1, 6, 7, 5, 5] },
              form: [{ p: 'a', bass: 'drive', pad: 1, drums: 'half', lead: 2 }, { p: 'a', bass: 'drive', arp: '16', lead: 1, drums: 'rock', crash: 1 }, { p: 'b', bass: 'drive', arp: '8', lead: 1, harm: 1, drums: 'drive', fill: 1 }, { p: 'a', bass: 'off', pad: 1, lead: 2, drums: 'half', build: 1 }] },
            { bpm: 110, root: 55, scale: 'mixo', swing: 0.12, lw: 'square', lv: 0.095, dense: 1, progs: { a: [1, 4, 1, 5, 1, 4, 7, 5], b: [6, 2, 5, 1, 6, 2, 5, 5] },
              form: [{ p: 'a', bass: 'walk', pad: 1, drums: 'soft', lead: 2 }, { p: 'a', bass: 'walk', arp: '8', lead: 1, drums: 'rock', crash: 1 }, { p: 'b', bass: 'off', arp: '8', lead: 1, harm: 1, drums: 'rock', fill: 1 }, { p: 'a', bass: 'half', pad: 1, arp: '8', lead: 2, build: 1 }] },
            { bpm: 138, root: 54, scale: 'harm', swing: 0, lw: 'sawtooth', lv: 0.07, dense: 1, progs: { a: [1, 6, 7, 1, 4, 5, 1, 5], b: [4, 5, 6, 3, 4, 5, 1, 1] },
              form: [{ p: 'a', bass: 'eighth', pad: 1, drums: 'soft', lead: 2 }, { p: 'a', bass: 'drive', arp: '16', lead: 1, drums: 'drive', crash: 1 }, { p: 'b', bass: 'drive', arp: '16', lead: 1, harm: 1, drums: 'drive', fill: 1 }, { p: 'b', bass: 'half', pad: 1, lead: 2, build: 1 }] }
        ],
        battle: [
            { bpm: 148, root: 57, scale: 'minor', swing: 0, lw: 'square', lv: 0.1, dense: 1, progs: { a: [1, 1, 6, 7, 1, 1, 4, 5], b: [6, 7, 1, 1, 4, 5, 1, 5] },
              form: [{ p: 'a', bass: 'drive', arp: '16', lead: 1, drums: 'drive', crash: 1 }, { p: 'b', bass: 'drive', arp: '8', lead: 1, harm: 1, drums: 'drive', fill: 1 }, { p: 'a', bass: 'drive', arp: '16', lead: 1, harm: 1, drums: 'drive', crash: 1 }, { p: 'b', bass: 'off', pad: 1, lead: 2, drums: 'half', build: 1 }] },
            { bpm: 140, root: 55, scale: 'dorian', swing: 0, lw: 'sawtooth', lv: 0.075, dense: 1, progs: { a: [1, 4, 1, 7, 1, 4, 6, 5], b: [3, 4, 5, 5, 6, 7, 1, 1] },
              form: [{ p: 'a', bass: 'drive', arp: '8', lead: 1, drums: 'rock', crash: 1 }, { p: 'b', bass: 'drive', arp: '16', lead: 1, harm: 1, drums: 'drive', fill: 1 }, { p: 'a', bass: 'eighth', arp: '8', lead: 1, drums: 'rock' }, { p: 'b', bass: 'half', pad: 1, lead: 2, drums: 'half', build: 1 }] }
        ],
        boss: [
            { bpm: 160, root: 52, scale: 'minor', swing: 0, lw: 'sawtooth', lv: 0.075, dense: 1, progs: { a: [1, 1, 7, 6, 1, 1, 2, 5], b: [6, 6, 7, 7, 4, 5, 1, 1] },
              form: [{ p: 'a', bass: 'drive', pad: 1, arp: '16', lead: 2, drums: 'epic', crash: 1 }, { p: 'a', bass: 'drive', arp: '16', lead: 1, harm: 1, drums: 'epic', fill: 1 }, { p: 'b', bass: 'drive', arp: '8', lead: 1, harm: 1, drums: 'epic', crash: 1, fill: 1 }, { p: 'a', bass: 'off', pad: 1, lead: 2, drums: 'half', build: 1 }] },
            { bpm: 152, root: 49, scale: 'harm', swing: 0, lw: 'square', lv: 0.09, dense: 1, progs: { a: [1, 7, 6, 5, 1, 4, 5, 1], b: [4, 5, 6, 6, 7, 7, 1, 5] },
              form: [{ p: 'a', bass: 'eighth', pad: 1, arp: '8', lead: 2, drums: 'half', crash: 1 }, { p: 'a', bass: 'drive', arp: '16', lead: 1, drums: 'epic', crash: 1 }, { p: 'b', bass: 'drive', arp: '16', lead: 1, harm: 1, drums: 'epic', fill: 1 }, { p: 'b', bass: 'half', pad: 1, lead: 2, build: 1 }] },
            { bpm: 168, root: 57, scale: 'phrygian', swing: 0, lw: 'sawtooth', lv: 0.075, dense: 1, progs: { a: [1, 2, 1, 2, 7, 6, 2, 1], b: [3, 2, 1, 1, 6, 7, 2, 2] },
              form: [{ p: 'a', bass: 'drive', arp: '16', lead: 1, drums: 'epic', crash: 1 }, { p: 'b', bass: 'drive', arp: '8', lead: 1, harm: 1, drums: 'epic', fill: 1 }, { p: 'a', bass: 'drive', arp: '16', lead: 1, harm: 1, drums: 'epic', crash: 1, fill: 1 }, { p: 'b', bass: 'off', pad: 1, lead: 2, drums: 'half', build: 1 }] }
        ],
        raid: [
            { bpm: 144, root: 50, scale: 'harm', swing: 0, lw: 'sawtooth', lv: 0.08, dense: 1, progs: { a: [1, 6, 4, 5, 1, 6, 7, 5], b: [4, 5, 6, 7, 4, 5, 1, 5] },
              form: [{ p: 'a', bass: 'half', pad: 1, arp: '8', lead: 2, drums: 'epic', crash: 1 }, { p: 'a', bass: 'drive', pad: 1, arp: '16', lead: 1, harm: 1, drums: 'epic', crash: 1 }, { p: 'b', bass: 'drive', pad: 1, arp: '16', lead: 1, harm: 1, drums: 'epic', crash: 1, fill: 1 }, { p: 'b', bass: 'half', pad: 1, lead: 2, drums: 'half', build: 1 }] },
            { bpm: 138, root: 53, scale: 'minor', swing: 0, lw: 'square', lv: 0.095, dense: 1, progs: { a: [1, 3, 7, 6, 1, 3, 4, 5], b: [6, 7, 1, 3, 6, 7, 5, 5] },
              form: [{ p: 'a', bass: 'eighth', pad: 1, lead: 2, drums: 'epic', crash: 1 }, { p: 'a', bass: 'drive', pad: 1, arp: '8', lead: 1, harm: 1, drums: 'epic' }, { p: 'b', bass: 'drive', pad: 1, arp: '16', lead: 1, harm: 1, drums: 'epic', crash: 1, fill: 1 }, { p: 'b', bass: 'off', pad: 1, arp: '8', lead: 2, drums: 'half', build: 1 }] }
        ],
        rush: [
            { bpm: 152, root: 55, scale: 'phrygian', swing: 0, lw: 'sawtooth', lv: 0.075, dense: 1, progs: { a: [1, 1, 2, 1, 7, 7, 6, 2], b: [1, 2, 3, 2, 6, 7, 2, 2] },
              form: [{ p: 'a', bass: 'drive', arp: '16', lead: 1, drums: 'drive', crash: 1 }, { p: 'b', bass: 'drive', arp: '16', lead: 1, harm: 1, drums: 'epic', fill: 1 }, { p: 'a', bass: 'drive', arp: '8', lead: 1, harm: 1, drums: 'drive', crash: 1 }, { p: 'b', bass: 'off', arp: '16', lead: 2, drums: 'half', build: 1 }] }
        ],
        dungeon: [
            { bpm: 98, root: 55, scale: 'phrygian', swing: 0.08, lw: 'triangle', lv: 0.11, dense: 0, progs: { a: [1, 1, 2, 1, 7, 7, 6, 2], b: [1, 3, 2, 1, 6, 7, 2, 1] },
              form: [{ p: 'a', bass: 'half', pad: 1, lead: 2 }, { p: 'a', bass: 'half', pad: 1, arp: '8', lead: 2, drums: 'soft' }, { p: 'b', bass: 'eighth', pad: 1, arp: '8', lead: 1, drums: 'soft' }, { p: 'a', bass: 'half', pad: 1, lead: 2 }] },
            { bpm: 92, root: 52, scale: 'minor', swing: 0.08, lw: 'triangle', lv: 0.11, dense: 0, progs: { a: [1, 6, 7, 1, 4, 3, 7, 1], b: [3, 6, 4, 7, 1, 6, 2, 5] },
              form: [{ p: 'a', bass: 'half', pad: 1, lead: 2 }, { p: 'b', bass: 'half', pad: 1, arp: '8', lead: 2, drums: 'soft' }, { p: 'a', bass: 'eighth', pad: 1, arp: '8', lead: 1, drums: 'soft' }, { p: 'b', bass: 'half', pad: 1, lead: 2 }] }
        ],
        result: [
            { bpm: 100, root: 60, scale: 'major', swing: 0.08, lw: 'triangle', lv: 0.12, dense: 0, progs: { a: [1, 5, 6, 4, 1, 5, 4, 1], b: [4, 1, 5, 6, 4, 2, 5, 1] },
              form: [{ p: 'a', bass: 'half', pad: 1, arp: '8', lead: 1 }, { p: 'b', bass: 'half', pad: 1, arp: '8', lead: 1, harm: 1, drums: 'soft' }, { p: 'a', bass: 'eighth', pad: 1, lead: 2 }, { p: 'b', bass: 'half', pad: 1, lead: 2 }] }
        ],
        victory: [
            { bpm: 120, root: 62, scale: 'major', swing: 0, lw: 'square', lv: 0.1, dense: 1, progs: { a: [1, 5, 6, 3, 4, 1, 4, 5], b: [1, 4, 5, 1, 6, 4, 5, 1] },
              form: [{ p: 'a', bass: 'eighth', pad: 1, arp: '8', lead: 1, harm: 1, drums: 'epic', crash: 1 }, { p: 'b', bass: 'half', pad: 1, arp: '8', lead: 1, drums: 'rock', fill: 1 }] }
        ]
    };
    TRACKS.battle2 = TRACKS.battle; TRACKS.action = TRACKS.battle;

    // 旋律の「リズムの型」（16分音符16個ぶん。1=音が鳴る）
    const RHY_DENSE = [[1,0,0,1,0,0,1,0, 1,0,0,1,0,0,1,0], [1,0,1,0,1,0,0,1, 1,0,1,0,0,1,0,0], [1,0,0,0,1,0,1,0, 0,1,0,0,1,0,1,0], [1,0,1,1,0,0,1,0, 1,0,0,0,1,1,0,0], [1,1,0,1,0,1,0,0, 1,0,1,0,0,1,0,0], [1,0,0,1,0,1,0,0, 1,0,0,1,0,0,1,0]];
    const RHY_CALM  = [[1,0,0,0,0,0,1,0, 0,0,1,0,0,0,0,0], [1,0,0,0,1,0,0,0, 1,0,0,0,0,0,1,0], [0,0,1,0,0,0,1,0, 0,0,0,0,1,0,0,0], [1,0,0,0,0,0,0,0, 1,0,0,0,1,0,1,0]];
    function makeMelody(T, F, d, bi, sec, loop) {      // 1小節ぶんの旋律（16マス。音階の度数。0=休み）と、鳴らす長さ
        const ph = bi >> 1, pp = bi & 1, base = T.seed + sec * 7919 + ph * 104729;
        const mutated = loop > 0 && rng(T.seed + sec * 31 + ph * 17 + loop * 977)() < 0.35;      // 同じ段落は基本同じ旋律（覚えやすい）で、周回するたびに一部だけ変わる
        const pseed = mutated ? base + loop * 4099 : base;
        const set = (T.dense && F.lead !== 2) ? RHY_DENSE : RHY_CALM, rhy = set[Math.floor(rng(pseed)() * set.length)];
        const R = rng(pseed + pp * 7 + 1), mel = new Array(16).fill(0), idx = [];
        let cur = d + [0, 2, 4][Math.floor(R() * 3)] + 7;      // 主音の1オクターブ上あたりから始める
        for (let s = 0; s < 16; s++) {
            if (!rhy[s]) continue;
            if (R() < (F.lead === 2 ? 0.25 : 0.1)) continue;      // ときどき休む
            const r = R();
            if (s % 4 === 0) { const ct = [d, d + 2, d + 4, d + 7, d + 9, d + 11]; let best = ct[0] + 7; ct.forEach(c => { const cc = c + 7; if (Math.abs(cc - cur) < Math.abs(best - cur)) best = cc; }); cur = best; }      // 強拍は和音の音に落ち着く
            else cur += r < 0.38 ? 1 : r < 0.76 ? -1 : r < 0.88 ? 2 : r < 0.96 ? -2 : (R() < 0.5 ? 4 : -4);
            cur = Math.max(d + 3, Math.min(d + 13, cur));
            mel[s] = cur; idx.push(s);
        }
        const len = new Array(16).fill(0);
        idx.forEach((s, k) => { len[s] = ((idx[k + 1] != null ? idx[k + 1] : 16) - s); });
        return { mel: mel, len: len };
    }

    // ドラム
    const DRUM = {
        kick:  (at, v) => at({ f: 150, f2: 42, dur: 0.14, vol: 0.5 * v, type: 'sine' }),
        snare: (at, v) => { at({ noise: 1, dur: 0.13, vol: 0.17 * v, f: 1900, q: 1 }); at({ f: 200, f2: 130, dur: 0.07, vol: 0.1 * v, type: 'triangle' }); },
        hat:   (at, v) => at({ noise: 1, dur: 0.035, vol: 0.05 * v, f: 7000, filter: 'highpass' }),
        ohat:  (at, v) => at({ noise: 1, dur: 0.12, vol: 0.07 * v, f: 6500, filter: 'highpass' }),
        tom:   (at, v) => at({ f: 190, f2: 90, dur: 0.16, vol: 0.28 * v, type: 'sine' }),
        crash: (at, v) => at({ noise: 1, dur: 0.8, vol: 0.13 * v, f: 5000, filter: 'highpass' })
    };
    function drums(T, F, bi, sp, last, at) {
        const st = F.drums; if (!st) return;
        const k = (v) => DRUM.kick(at, v), s = (v) => DRUM.snare(at, v), h = (v) => DRUM.hat(at, v);
        if (st === 'soft') { if (sp === 0 || sp === 8) k(0.5); if (sp === 4 || sp === 12) h(0.9); }
        else if (st === 'rock') { if (sp === 0 || sp === 8 || (sp === 10 && bi % 2 === 1)) k(1); if (sp === 4 || sp === 12) s(1); if (sp % 2 === 0) h(sp % 4 === 0 ? 1 : 0.7); }
        else if (st === 'drive') { if (sp % 4 === 0) k(1); if (sp === 4 || sp === 12) s(1); if (sp % 4 === 2) DRUM.ohat(at, 0.8); else if (sp % 2 === 1 && T.bpm < 150) h(0.4); }
        else if (st === 'epic') { if (sp === 0 || sp === 3 || sp === 8 || sp === 11) k(1); if (sp === 4 || sp === 12) s(1.2); if (sp % 2 === 0) h(0.8); if (sp === 14 && bi % 2 === 1) DRUM.tom(at, 1); }
        else if (st === 'half') { if (sp === 0 || (sp === 10 && bi % 2 === 0)) k(1); if (sp === 8) s(1.2); if (sp % 4 === 0) h(0.7); }
        if (F.crash && bi === 0 && sp === 0) DRUM.crash(at, 1);
        if (last && sp >= 12 && (F.fill || F.build)) { if (sp === 12 || sp === 13) DRUM.tom(at, 1.1); else s(0.9 + (sp - 12) * 0.12); }      // 段落の最後：フィル
        if (F.build && bi === 6 && sp % 2 === 0) s(0.5 + sp / 20);      // 最後の2小節：スネアのロールで盛り上げる
    }

    // ---------- BGM用の楽器：残響・こだま・左右の広がり ----------
    let fxIn = null, echoIn = null, echoNode = null, padBus = null;
    function musicFx(c) {
        if (fxIn) return;
        const len = Math.floor(c.sampleRate * 1.8), ir = c.createBuffer(2, len, c.sampleRate);
        for (let ch = 0; ch < 2; ch++) { const d = ir.getChannelData(ch); for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 2.6); }
        const rv = c.createConvolver(); rv.buffer = ir; fxIn = c.createGain(); fxIn.gain.value = 0.5; fxIn.connect(rv); rv.connect(musicBus);
        echoIn = c.createGain(); echoNode = c.createDelay(1.5); const fb = c.createGain(), lp = c.createBiquadFilter();
        fb.gain.value = 0.32; lp.type = 'lowpass'; lp.frequency.value = 2600;
        echoIn.connect(echoNode); echoNode.connect(lp); lp.connect(fb); fb.connect(echoNode); lp.connect(musicBus);
        padBus = c.createGain(); padBus.connect(musicBus);
    }
    // o: f, dur, vol, type, att, delay, det(ずらした音を重ねる), cut(こもり具合), vib(ゆれ), pan(左右), rev, echo, pad
    function voice(o) {
        const c = ac(); if (!c || muted) return; musicFx(c);
        const t0 = c.currentTime + (o.delay || 0), dur = o.dur, g = c.createGain(), f = c.createBiquadFilter(), v = o.vol;
        g.gain.setValueAtTime(0.0001, t0);
        g.gain.exponentialRampToValueAtTime(v, t0 + Math.min(o.att || 0.01, dur * 0.6));
        g.gain.exponentialRampToValueAtTime(Math.max(0.0001, v * 0.55), t0 + dur * 0.7);
        g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur + 0.06);
        f.type = 'lowpass'; f.Q.value = 0.8; f.frequency.setValueAtTime(o.cut || 5000, t0);
        f.frequency.exponentialRampToValueAtTime(Math.max(200, (o.cut || 5000) * 0.45), t0 + dur);
        (o.det ? [-o.det, o.det] : [0]).forEach(dt => {
            const osc = c.createOscillator(); osc.type = o.type || 'triangle'; osc.frequency.value = o.f; osc.detune.value = dt;
            if (o.vib && dur > 0.25) { const l = c.createOscillator(), a = c.createGain(); l.frequency.value = 5.5; a.gain.setValueAtTime(0, t0); a.gain.linearRampToValueAtTime(o.vib, t0 + dur * 0.6); l.connect(a); a.connect(osc.detune); l.start(t0); l.stop(t0 + dur + 0.1); }
            osc.connect(f); osc.start(t0); osc.stop(t0 + dur + 0.1);
        });
        f.connect(g);
        let out = g;
        if (o.pan && c.createStereoPanner) { out = c.createStereoPanner(); out.pan.value = o.pan; g.connect(out); }
        out.connect(o.pad ? padBus : musicBus);
        if (o.rev) { const s = c.createGain(); s.gain.value = o.rev; out.connect(s); s.connect(fxIn); }
        if (o.echo) { const s = c.createGain(); s.gain.value = o.echo; out.connect(s); s.connect(echoIn); }
    }
    function scheduleStep(T, step, t) {
        const sd = 60 / T.bpm / 4, delay = Math.max(0, t - ctx.currentTime), nF = T.form.length;
        const bar = Math.floor(step / 16), sp = step % 16, sec = Math.floor(bar / 8) % nF, bi = bar % 8, loop = Math.floor(bar / (8 * nF));
        const F = T.form[sec], d = T.progs[F.p][bi], last = bi === 7;
        const at = o => { o.bus = musicBus; o.delay = delay; if (o.noise) noise(o); else tone(o); };
        if (sp === 0) T._m = makeMelody(T, F, d, bi, sec, loop);
        // ベース
        const bo = T.root >= 55 ? -2 : -1, rt = degNote(T, d, bo), fifth = degNote(T, d + 4, bo), oct = rt + 12, bt = 'triangle';
        const bs = F.bass;
        if (bs === 'half') { if (sp === 0) at({ f: N2F(rt), dur: sd * 7.5, vol: 0.32, type: bt }); if (sp === 8) at({ f: N2F(bi % 2 ? fifth : rt), dur: sd * 7.5, vol: 0.3, type: bt }); }
        else if (bs === 'eighth') { if (sp % 2 === 0) at({ f: N2F(sp === 6 || sp === 14 ? fifth : rt), dur: sd * 1.8, vol: sp % 8 === 0 ? 0.32 : 0.24, type: bt }); }
        else if (bs === 'drive') { if (sp % 2 === 0 || sp % 4 === 3) at({ f: N2F(sp === 14 ? oct : rt), dur: sd * 1.6, vol: sp % 4 === 0 ? 0.32 : 0.2, type: 'sawtooth' }); }
        else if (bs === 'walk') { const w = { 0: rt, 4: fifth, 8: oct, 12: fifth }[sp]; if (w) at({ f: N2F(w), dur: sd * 3.6, vol: 0.3, type: bt }); }
        else if (bs === 'off') { if (sp === 0) at({ f: N2F(rt), dur: sd * 2, vol: 0.32, type: bt }); if (sp === 2 || sp === 6 || sp === 10 || sp === 14) at({ f: N2F(rt), dur: sd * 1.6, vol: 0.24, type: bt }); }
        const c = ac(); musicFx(c);
        const V = o => { o.delay = delay; voice(o); };
        const busy = F.drums === 'drive' || F.drums === 'epic' || F.drums === 'rock';
        if (sp === 0) echoNode.delayTime.setValueAtTime(Math.min(1.4, sd * 3), c.currentTime);      // 付点8分のこだま
        // 盛り上がる段落では、キックに合わせて和音を一瞬ひっこめる（うねり）
        if (busy && sp % 4 === 0) { const g = padBus.gain; g.setValueAtTime(0.35, t); g.linearRampToValueAtTime(1, t + sd * 3); }
        // 持続する和音（パッド）：7度を足して左右に広げる
        if (F.pad && sp === 0) [0, 2, 4, 6].forEach((o, i) => V({ f: N2F(degNote(T, d + o, 0)), dur: sd * 15.5, vol: i === 3 ? 0.014 : 0.024, type: 'sawtooth', det: 9, cut: 1500, att: sd * 4, pan: (i - 1.5) * 0.4, rev: 0.5, pad: 1 }));
        // アルペジオ：段落と周回で形が変わり、左右に揺れる
        if (F.arp) {
            const every = F.arp === '16' ? 1 : 2;
            const pats = [[0, 2, 4, 7, 4, 2, 4, 2], [0, 4, 7, 9, 7, 4, 2, 4], [7, 4, 2, 0, 2, 4, 7, 11]], seq = pats[(sec + loop) % 3];
            if (sp % every === 0) { const k = (sp / every) | 0; V({ f: N2F(degNote(T, d + seq[k % 8], 1)), dur: sd * every * 0.9, vol: k % 4 === 0 ? 0.045 : 0.03, type: 'square', cut: 3200, pan: k % 2 ? 0.45 : -0.45, echo: 0.3 }); }
        }
        // 旋律：2つの波を重ね、長い音はゆらす
        if (F.lead && T._m && T._m.mel[sp]) {
            const dg = T._m.mel[sp], ln = T._m.len[sp] || 2, dur = sd * Math.min(6, Math.max(1.6, ln * 0.95)), vol = (T.lv || 0.1) * 0.8;
            V({ f: N2F(degNote(T, dg, 0)), dur: dur, vol: vol, type: T.lw || 'square', det: 6, cut: 4200, att: 0.015, vib: 18, rev: 0.35, echo: 0.22 });
            if (F.harm) V({ f: N2F(degNote(T, dg - 2, 0)), dur: dur * 0.95, vol: vol * 0.5, type: 'sawtooth', det: 8, cut: 2600, att: 0.02, pan: -0.3, rev: 0.3 });
            if (loop > 0 && F.harm && sp % 8 === 0) V({ f: N2F(degNote(T, dg, 1)), dur: dur, vol: vol * 0.25, type: 'sine', pan: 0.35, rev: 0.6 });      // 2周目から：上の音を重ねる
        }
        // 対旋律：旋律の後半4小節で、ゆったりした線が応える
        if (F.lead && F.pad && bi >= 4 && sp % 8 === 4) V({ f: N2F(degNote(T, d + (sp === 4 ? 4 : 2) + (bi % 2 ? 2 : 0), 0)), dur: sd * 7, vol: 0.035, type: 'triangle', det: 5, att: sd, vib: 14, pan: 0.5, rev: 0.6 });
        // 鈴の音：段落の区切りに
        if (bi % 4 === 0 && sp === 0) V({ f: N2F(degNote(T, d + 4, 2)), dur: sd * 10, vol: 0.03, type: 'sine', pan: -0.5, rev: 0.8, echo: 0.4 });
        // ドラムの細かい刻み（小さな音）と、次の段落へ向かう上昇音
        if (busy && (sp === 7 || sp === 15) && bi % 2 === 1) at({ noise: 1, dur: 0.05, vol: 0.035, f: 1900, q: 1 });
        if (F.build && bi === 6 && sp === 0) at({ noise: 1, dur: sd * 31, vol: 0.05, f: 500, f2: 7000, q: 2 });
        drums(T, F, bi, sp, last, at);
    }
    let cur = null, lastVar = {};
    function bgmTick() {
        const c = ac(); if (!c) return;
        const tr = bgmName && cur;
        if (!tr) { bgmNextTime = 0; return; }
        const stepDur = 60 / tr.bpm / 4;
        if (!bgmNextTime || bgmNextTime < c.currentTime) bgmNextTime = c.currentTime + 0.05;
        while (bgmNextTime < c.currentTime + 0.3) {
            scheduleStep(tr, bgmStep, bgmNextTime + ((bgmStep & 1) ? (tr.swing || 0) * stepDur : 0));      // 裏拍を少し遅らせる（ノリ）
            bgmNextTime += stepDur;
            bgmStep++;
        }
    }

    // 画面ごとのBGM（URLのファイル名で自動判定）
    const PAGE_BGM = {
        'index.html': 'town', 'online.html': 'town', 'action-skills.html': 'town', 'help.html': 'town',
        'lesson.html': 'stage', 'stage-loader.html': 'stage', 'stage-backup.html': 'stage',
        'battle.html': 'battle', 'action-battle.html': 'battle',
        'dungeon-ui.html': 'dungeon', 'survival.html': 'dungeon',
        'result.html': 'result'
    };
    function defaultBgm() {
        const f = (location.pathname.split('/').pop() || 'index.html').toLowerCase();
        return PAGE_BGM[f] || null;
    }

    // bgm(曲の種類, 種)：種（ステージidなど）が同じなら、同じ曲（同じ旋律）になる。種を渡さないときは、毎回ちがう曲
    function bgm(name, seedStr) {
        const d = name && TRACKS[name];
        if (!d) { bgmName = null; cur = null; return; }
        const h = seedStr != null ? hashStr(String(seedStr)) : ((Math.random() * 4294967296) >>> 0);
        let def = d;
        if (Array.isArray(d)) { let i = h % d.length; if (seedStr == null && d.length > 1 && i === lastVar[name]) i = (i + 1) % d.length; lastVar[name] = i; def = d[i]; }
        cur = Object.assign({}, def, { seed: ((h ^ 0x9e3779b9) >>> 0) || 1 });
        bgmName = name; bgmStep = 0; bgmNextTime = 0;
    }

    // ---------- ミュート ----------
    function setMuted(v) {
        muted = !!v;
        try { localStorage.setItem(STORE_KEY, muted ? '0' : '1'); } catch (e) { /* noop */ }
        if (master) master.gain.value = muted ? 0 : 0.55;
    }
    function isMuted() { return muted; }
    function toggleMute() {
        setMuted(!muted);
        if (window.SBSoundToast) SBSoundToast(muted ? '🔇 サウンドOFF（Mキーで戻す）' : '🔊 サウンドON');
    }
    // ミュート切替の小さな通知（画面になければ何もしない）
    function SBSoundToast(text) {
        try {
            let t = document.getElementById('sbSoundToast');
            if (!t) { t = document.createElement('div'); t.id = 'sbSoundToast'; t.style.cssText = 'position:fixed;top:12px;left:50%;transform:translateX(-50%);background:rgba(0,0,0,.75);color:#fff;padding:6px 14px;border-radius:20px;font-size:13px;z-index:99999;pointer-events:none;transition:opacity .3s'; document.body.appendChild(t); }
            t.textContent = text; t.style.opacity = '1';
            clearTimeout(t._tm); t._tm = setTimeout(() => { t.style.opacity = '0'; }, 1400);
        } catch (e) { /* noop */ }
    }

    // ---------- 起動 ----------
    let started = false;
    function boot() {
        if (started) return; started = true;
        ac(); warm();
        if (!bgmName) bgm(defaultBgm());
        if (!bgmTimer) bgmTimer = setInterval(bgmTick, 40);
        sfx('click');   // 起動の合図（音が出るかの確認も兼ねる）
    }
    const kick = () => { boot(); };
    window.addEventListener('pointerdown', kick, { capture: true, passive: true });
    window.addEventListener('keydown', kick, { capture: true });
    window.addEventListener('touchstart', kick, { capture: true, passive: true });

    // Mキーでミュート（入力中は無効）
    window.addEventListener('keydown', (e) => {
        if (e.key !== 'm' && e.key !== 'M') return;
        const tag = document.activeElement && document.activeElement.tagName;
        if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
        toggleMute();
    });

    // UI設定パネルに「サウンド」項目を足す（ui-settings.js がある画面だけ）
    document.addEventListener('DOMContentLoaded', () => {
        setTimeout(() => {
            if (!window.UISettings) return;
            UISettings.registerGlobal({ key: 'sound', label: 'サウンド（BGM・効果音）', type: 'select', def: muted ? 'off' : 'on',
                options: [['on', 'オン'], ['off', 'オフ']], note: 'Mキーでも切り替えられます' });
            UISettings.onChange(id => { if (id === '_g:sound') setMuted(UISettings.getGlobal('sound') === 'off'); });
        }, 0);
    });

    window.SBSound = { weapon: weaponSound, sounds: SOULS, render: n => make(SOULS[n][0], SOULS[n][1]()), rate: SR, sfx, bgm, setMuted, isMuted, toggleMute, ac };
})();
