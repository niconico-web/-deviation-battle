// 近接攻撃の臨場感レイヤー（描画と画面揺れのみ。当たり判定は変えない）
// k: 0飲み込み 1爪 2斬り 3叩きつけ 4飛びかかり 5薙ぎ
window.MeleeFX = (function () {
    const TAU = 6.2832, seen = new Map();
    const rnd = n => { const x = Math.sin(n * 127.1) * 43758.5453; return x - Math.floor(x); };
    const px = (g, x, y, s, c) => { g.fillStyle = c; g.fillRect(Math.round(x - s / 2), Math.round(y - s / 2), Math.ceil(s), Math.ceil(s)); };
    // 先の尖った弧（爪・刃の軌跡）
    function blade(g, r, a0, a1, w, c) {
        const out = [], inn = [];
        for (let i = 0; i <= 14; i++) { const u = i / 14, a = a0 + (a1 - a0) * u, t = w * Math.sin(u * 3.1416) * (0.3 + u);
            out.push([Math.cos(a) * (r + t / 2), Math.sin(a) * (r + t / 2)]); inn.unshift([Math.cos(a) * (r - t / 2), Math.sin(a) * (r - t / 2)]); }
        g.fillStyle = c; g.beginPath(); out.concat(inn).forEach((p, i) => i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1])); g.fill();
    }
    function draw(g, e, o) {
        const { k, p, R, col } = o, S = e.boss ? 1.6 : 1, a = e.maim || 0, id = (e.id | 0) + (e.mn | 0) * 31;
        const front = k === 3 || k === 0 ? 0 : R * 0.65, ix = e.x + Math.cos(a) * front, iy = e.y + Math.sin(a) * front;
        g.save();
        if (e.ma === 1) {          // ため：力が吸い込まれ、終わり際に光る
            for (let i = 0; i < 18 * S; i++) { const u = (p * 2.5 + rnd(id + i)) % 1, t = rnd(i + 7) * TAU, d = (e.r + 34 * S) * (1 - u);
                g.globalAlpha = u * p; px(g, e.x + Math.cos(t) * d, e.y + Math.sin(t) * d, 3 * S, i % 3 ? col : '#fff'); }
            if (p > 0.7) { const f = (p - 0.7) / 0.3, L = 16 * S * Math.sin(f * 3.1416), gx = e.x + Math.cos(a) * e.r * 0.7, gy = e.y + Math.sin(a) * e.r * 0.7 - 6;
                g.globalAlpha = 1; g.fillStyle = '#fff'; g.fillRect(gx - L, gy - 1.5, L * 2, 3); g.fillRect(gx - 1.5, gy - L, 3, L * 2); }
        } else {
            const hit = e.ma === 2, q = hit ? p : 1, fade = hit ? 1 : Math.max(0, 1 - p * 1.3);
            if (hit) { const key = e.id + ':' + e.mn; if (seen.get(e.id) !== key) { seen.set(e.id, key); if (seen.size > 300) seen.clear(); if (o.near) o.shake(e.boss ? 7 : 2.5, e.boss ? 0.28 : 0.12); } }
            g.globalAlpha = fade;
            // 地面の衝撃：ひび割れ（叩きつけ・飛びかかり）
            if (k === 3 || k === 4) { g.strokeStyle = '#2a1a12'; g.lineWidth = 3 * S;
                for (let i = 0; i < 9; i++) { let t = i / 9 * TAU + rnd(id + i), x = ix, y = iy; g.beginPath(); g.moveTo(x, y);
                    for (let j = 1; j < 5; j++) { t += (rnd(id + i * 9 + j) - 0.5) * 1.1; const d = R * 0.22 * Math.min(1, q * 2); x += Math.cos(t) * d; y += Math.sin(t) * d * 0.65; g.lineTo(x, y); } g.stroke(); } }
            g.translate(ix, iy);
            if (hit && (k === 3 || k === 4)) for (let i = 0; i < 2; i++) { g.globalAlpha = 1 - q; g.strokeStyle = i ? col : '#fff'; g.lineWidth = (10 - i * 4) * S * (1 - q) + 1;
                g.beginPath(); g.ellipse(0, 0, R * q * (1 - i * 0.25) + 4, (R * q * (1 - i * 0.25) + 4) * 0.65, 0, 0, TAU); g.stroke(); }
            if (k === 1 || k === 2 || k === 5) {      // 爪は3本、斬りと薙ぎは太い1本
                g.save(); g.translate(e.x - ix, e.y - iy); g.rotate(a);
                const n = k === 1 ? 3 : 1, arc = k === 5 ? 2.2 : 1.7, head = -arc / 2 + arc * Math.min(1, q * 1.6), tail = -arc / 2 + arc * Math.max(0, q * 1.6 - 0.7);
                for (let i = 0; i < n; i++) { const r = R * (0.85 - i * 0.17), w = (n > 1 ? 9 : 22) * S;
                    g.globalAlpha = fade * 0.5; blade(g, r, tail - 0.25, head, w * 1.8, col);
                    g.globalAlpha = fade; blade(g, r, tail, head, w, '#fff'); }
                g.restore();
            }
            if (k === 0) {             // 飲み込み：上下の牙が閉じて、しぶきが飛ぶ
                const gap = R * 0.8 * (1 - Math.min(1, q * q * 1.8));
                for (const s of [-1, 1]) for (let i = -3; i <= 3; i++) { const x = i * R * 0.2, y = s * (gap + R * 0.12 + i * i * 1.4);
                    g.fillStyle = '#fff'; g.strokeStyle = '#2a1020'; g.lineWidth = 2; g.beginPath(); g.moveTo(x - 8 * S, y); g.lineTo(x, y - s * (26 - Math.abs(i) * 3) * S); g.lineTo(x + 8 * S, y); g.closePath(); g.fill(); g.stroke(); }
            }
            // 破片・しぶき：放物線で飛んで落ちる
            const t = hit ? p * 0.5 : 0.5 + p * 0.5, dir = k === 3 || k === 0 || k === 4;
            g.globalAlpha = fade;
            for (let i = 0; i < 22 * S; i++) { const th = dir ? rnd(id + i) * TAU : a + (rnd(id + i) - 0.5) * 1.8, v = R * (0.6 + rnd(i + 3) * 1.3);
                const x = Math.cos(th) * v * t, y = Math.sin(th) * v * t * 0.65 - Math.sin(Math.min(1, t * 1.2) * 3.1416) * 30 * rnd(i + 11) * S;
                px(g, x, y, (2 + rnd(i + 5) * 4) * S * (1 - t * 0.5), k === 3 ? (i % 2 ? '#8a6a4a' : '#c9ad85') : (i % 4 ? col : '#fff')); }
            if (hit && p < 0.25) { g.globalAlpha = 1 - p * 4; g.fillStyle = '#fff'; g.beginPath();
                for (let i = 0; i < 16; i++) { const t2 = i / 16 * TAU, d = (i % 2 ? 10 : 46) * S; g.lineTo(Math.cos(t2) * d, Math.sin(t2) * d); } g.fill(); }
        }
        g.restore();
    }
    return { draw };
})();

// ボス固有技：予告中は火花が集まり、着弾で形に沿って噴き上がる（描画のみ）
window.BossFX = (function () {
    const TAU = 6.2832, list = [];
    const rnd = n => { const x = Math.sin(n * 91.7) * 43758.5453; return x - Math.floor(x); };
    // 攻撃範囲の中の点を返す
    function spot(o, u, v) {
        if (o.sh === 'line') { const d = u * o.r, s = (v - 0.5) * (o.w || 40), c = Math.cos(o.a), n = Math.sin(o.a); return [o.x + c * d - n * s, o.y + n * d + c * s]; }
        const t = o.sh === 'cone' ? o.a + (v - 0.5) * o.arc : v * TAU;
        const d = o.ri ? o.ri + u * (o.r - o.ri) : Math.sqrt(u) * o.r;
        return [o.x + Math.cos(t) * d, o.y + Math.sin(t) * d];
    }
    function boom(o) { if (o.sh === 'portal') return; if (list.length > 24) list.shift(); list.push(Object.assign({ at: performance.now(), seed: list.length + o.x + o.y }, o)); }
    function draw(g, tele) {
        const now = performance.now();
        g.save();
        for (const t of tele) {
            if (t.sh === 'portal' || t.live) continue;
            const f = Math.max(0, Math.min(1, 1 - t.t / t.max));
            for (let i = 0; i < 14; i++) { const u = (now / 500 + rnd(i)) % 1, p = spot(t, rnd(i + t.id), rnd(i * 3 + t.id));
                g.globalAlpha = f * (1 - u); g.fillStyle = i % 3 ? t.c : '#fff'; g.fillRect(p[0] - 2, p[1] - u * 40, 4, 4 + f * 8); }
        }
        for (let j = list.length - 1; j >= 0; j--) {
            const o = list[j], q = (now - o.at) / 650; if (q >= 1) { list.splice(j, 1); continue; }
            const n = Math.min(34, 10 + (o.r / 12 | 0));
            for (let i = 0; i < n; i++) {
                const p = spot(o, rnd(o.seed + i), rnd(o.seed + i * 7)), k = Math.min(1, q * 1.6 + rnd(i) * 0.2), h = Math.sin(k * 3.1416) * (35 + rnd(i + 2) * 55), w = 5 + rnd(i + 4) * 9;
                g.globalAlpha = (1 - q) * 0.85; g.fillStyle = o.c; g.beginPath(); g.moveTo(p[0] - w, p[1]); g.lineTo(p[0], p[1] - h); g.lineTo(p[0] + w, p[1]); g.fill();      // 噴き上がる柱
                g.fillStyle = '#fff'; g.beginPath(); g.moveTo(p[0] - w * 0.4, p[1]); g.lineTo(p[0], p[1] - h * 0.65); g.lineTo(p[0] + w * 0.4, p[1]); g.fill();
                g.globalAlpha = 1 - q; g.fillStyle = '#4a352a'; const vx = (rnd(i + 8) - 0.5) * 90, up = Math.sin(q * 3.1416) * (30 + rnd(i + 9) * 50);
                g.fillRect(p[0] + vx * q, p[1] - up, 5, 5);      // 飛び散る瓦礫
            }
        }
        g.restore();
    }
    return { boom, draw };
})();
