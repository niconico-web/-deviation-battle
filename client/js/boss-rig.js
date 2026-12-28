// 大討伐戦の専用ボス（双界の覇竜・終焉の門番・リレインバー）。描画だけで当たり判定は変えない。
(function () {
    const W = 400, H = 300, CX = 200, CY = 172, LINE = '#0c0814';
    const cv = document.createElement('canvas'); const R = 0.5; cv.width = W * R; cv.height = H * R;
    const g = cv.getContext('2d', { willReadFrequently: true }), states = new Map();
    const path = p => { g.beginPath(); p.forEach((q, i) => g[i ? 'lineTo' : 'moveTo'](q[0], q[1])); };
    const poly = (p, c, lw) => { path(p); g.closePath(); g.fillStyle = c; g.fill(); g.strokeStyle = LINE; g.lineWidth = lw || 2; g.stroke(); };
    const line = (p, c, w) => { path(p); g.strokeStyle = c; g.lineWidth = w || 1; g.stroke(); };
    const dot = (x, y, r, c) => { g.fillStyle = c; g.beginPath(); g.arc(x, y, Math.max(0.5, r), 0, 7); g.fill(); };
    const ring = (x, y, rx, ry, c, w) => { g.strokeStyle = c; g.lineWidth = w; g.beginPath(); g.ellipse(x, y, rx, ry, 0, 0, 7); g.stroke(); };
    const bez = (p, t) => [0, 1].map(k => (1 - t) ** 3 * p[0][k] + 3 * (1 - t) ** 2 * t * p[1][k] + 3 * (1 - t) * t * t * p[2][k] + t ** 3 * p[3][k]);
    const gem = (x, y, r, c) => { poly([[x, y - r * 1.5], [x + r, y], [x, y + r * 1.5], [x - r, y]], c); line([[x, y - r], [x - r * 0.5, y]], '#ffffff', 1.5); };
    // 羽を1枚ずつ重ねた翼（付け根→先端）
    function feathers(d, x, y, len, spread, base, n, c, edge, T) {
        for (let i = n - 1; i >= 0; i--) {
            const u = i / (n - 1), a = base + u * spread + Math.sin(T * 2 - u * 2) * 0.07, l = len * (1 - u * 0.45);
            const P = (r, off) => [x + d * (Math.cos(a) * r - Math.sin(a) * off), y + Math.sin(a) * r + Math.cos(a) * off];
            poly([P(0, -4), P(l * 0.7, -8), P(l, 0), P(l * 0.75, 7), P(0, 5)], c, 1.5); line([P(6, 0), P(l * 0.9, 0)], edge, 1.5);
        }
    }
    function dragon(T, A, ph) {
        const two = ph === 2, br = Math.sin(T * 2), f = Math.sin(T * 2.4);
        const ICE = two ? ['#10203c', '#d8f4ff', '#6adcff'] : ['#0e4a70', '#2ea8d8', '#b8f4ff'];
        const FIRE = two ? ['#2a0c10', '#ff5a30', '#ffd060'] : ['#5a0e18', '#c82a20', '#ff9a40'];
        for (const d of [-1, 1]) {
            const [dk, mid, lit] = d < 0 ? ICE : FIRE;
            for (let w = two ? 1 : 0; w >= 0; w--) {      // 第二形態は4枚翼
                const s = w ? 0.72 : 1, oy = w * 62, el = [d * 70 * s, -78 * s - f * 10 + oy], wr = [d * 108 * s, -112 * s - f * 18 + oy];
                const tips = [[165, -92 - f * 20], [158, -40 - f * 14], [128, 0 - f * 8], [82, 18]].map(t => [d * t[0] * s, t[1] * s + oy]);
                const mem = [[d * 14, -10], el, wr, tips[0]];
                for (let i = 1; i < 4; i++) mem.push([(tips[i - 1][0] + tips[i][0]) / 2 - d * 22, (tips[i - 1][1] + tips[i][1]) / 2 + 2], tips[i]);
                mem.push([d * 26, 20]); poly(mem, dk);
                for (const t of tips) { line([wr, t], LINE, 6); line([wr, t], mid, 3); for (let k = 1; k < 4; k++) line([[(wr[0] * (4 - k) + t[0] * k) / 4, (wr[1] * (4 - k) + t[1] * k) / 4], [(wr[0] * (4 - k) + t[0] * k) / 4 - d * 12, (wr[1] * (4 - k) + t[1] * k) / 4 + 9]], mid, 1); }
                line([[d * 12, -12], el, wr], LINE, 13); line([[d * 12, -12], el, wr], mid, 9); gem(el[0], el[1], 5, lit);
                poly([wr, [wr[0] + d * 6, wr[1] - 26], [wr[0] + d * 13, wr[1] - 2]], '#f0e8d0');
            }
            for (let i = 0; i < 16; i++) { const [x, y] = bez([[d * 10, 40], [d * 60, 100], [d * 125, 85], [d * 130, 30 + Math.sin(T * 2.5 + d) * 14]], i / 15), r = 13 - i * 0.7; if (i % 2) poly([[x - 4, y - r + 2], [x + d * 5, y - r - 11], [x + 5, y - r + 2]], lit, 1); dot(x, y, r + 2, LINE); dot(x, y, r, mid); dot(x, y + r * 0.35, r * 0.5, dk); }
            poly([[0, -28], [d * 34, -20], [d * 40, 18], [d * 24, 46], [0, 54]], mid);      // 胴（左右で色が違う）
            for (let r = 0; r < 4; r++) for (let k = 0; k < 3 - (r > 1); k++) { const x = d * (10 + k * 10), y = -12 + r * 13 + (k % 2) * 5; line([[x - 5, y - 3], [x, y + 4], [x + 5, y - 3]], lit, 1.3); }
            poly([[d * 22, 24], [d * 52, 38], [d * 46, 66], [d * 56, 86], [d * 30, 86], [d * 28, 62], [d * 14, 44]], mid);      // 脚
            for (let k = 0; k < 3; k++) poly([[d * (30 + k * 9), 84], [d * (33 + k * 11), 98], [d * (38 + k * 9), 84]], '#f0e8d0', 1);
            const lunge = Math.max(0, A), hx = d * (62 - lunge * 20), hy = -66 + br * 4 * d + lunge * 44 - Math.max(0, -A) * 20;
            const neck = [[d * 18, -16], [d * 72, -18], [d * 24, -66], [hx, hy]];
            for (let i = 0; i <= 14; i++) { const [x, y] = bez(neck, i / 14), r = 15 - i * 0.45; if (i % 2 === 0 && i < 13) poly([[x + d * (r - 3), y - 6], [x + d * (r + 12), y - 12], [x + d * (r - 2), y + 4]], lit, 1); dot(x, y, r + 2, LINE); dot(x, y, r, mid); line([[x - r * 0.6, y + 3], [x, y + 7], [x + r * 0.6, y + 3]], dk, 2); }
            const H = (x, y) => [hx + d * x, hy + y], o = 3 + Math.max(0, A) * 14;
            for (const [a, b] of two ? [[34, -36], [42, -14], [16, -44]] : [[30, -30], [34, -8]]) poly([H(4, -10), H(a, b), H(12, -1)], two ? lit : '#e8dcc0');
            poly([H(-12, -12), H(8, -16), H(20, -4), H(12, 8), H(2, 24), H(-10, 24), H(-18, 6)], mid);
            poly([H(-10, 24), H(-4, 24 + o), H(4, 24)], dk); for (const k of [-9, -3, 3]) poly([H(k, 23), H(k + 2, 29), H(k + 4, 23)], '#fff', 1);
            if (A > 0) { dot(...H(-4, 30 + o / 2), 5 + A * 7, lit); dot(...H(-4, 30 + o / 2), 3 + A * 3, '#ffffff'); }
            for (const k of [-11, 5]) { poly([H(k - 6, -3), H(k + 6, -1), H(k, 4)], LINE); dot(...H(k, 0), 2.4, two ? '#ffffff' : '#ffe040'); }
            line([H(-16, -6), H(-4, -9), H(2, -5), H(14, -9)], dk, 2.5);
        }
        line([[0, -28], [0, 54]], '#f0e8d0', 2); gem(0, 6, two ? 15 + br : 9, two ? '#c060ff' : '#ffe080');
        if (two) { ring(0, -96, 34, 11, '#ffffff', 3); for (let i = 0; i < 8; i++) { const a = T * 1.2 + i * 0.785; gem(Math.cos(a) * 48, -96 + Math.sin(a) * 17, 5, i % 2 ? '#ff6a30' : '#6adcff'); } }
    }
    function keeper(T, A, mode) {
        const br = Math.sin(T * 1.6) * 3, GOLD = '#e8b84a', PALE = '#fff6dc', NAVY = mode ? '#5a1c5a' : '#1c2454';
        ring(0, -40, 98, 98, GOLD, 5); ring(0, -40, 84, 84, PALE, 2);      // 後光の門
        for (let i = 0; i < 24; i++) { const a = T * 0.3 + i * Math.PI / 12, c = Math.cos(a), s = Math.sin(a); line([[c * 84, -40 + s * 84], [c * 98, -40 + s * 98]], GOLD, 2); if (i % 2 === 0) poly([[Math.cos(a - .04) * 100, -40 + Math.sin(a - .04) * 100], [c * (i % 4 ? 112 : 122), -40 + s * (i % 4 ? 112 : 122)], [Math.cos(a + .04) * 100, -40 + Math.sin(a + .04) * 100]], PALE, 1); }
        for (const d of [-1, 1]) {      // 6枚の羽翼
            feathers(d, d * 14, -30 + br, 140 + A * 8, 0.75, -0.95 - A * 0.2, 9, '#ffffff', GOLD, T);
            feathers(d, d * 16, -12 + br, 122, 0.7, -0.15, 8, PALE, GOLD, T + 1);
            feathers(d, d * 12, 6 + br, 92, 0.65, 0.55, 7, '#e8e0f4', GOLD, T + 2);
        }
        g.save(); g.translate(0, br);
        poly([[-18, -26], [18, -26], [30, 30], [46, 100], [20, 90], [0, 108], [-20, 90], [-46, 100], [-30, 30]], PALE);
        poly([[-9, 4], [9, 4], [15, 88], [0, 102], [-15, 88]], NAVY);
        for (const d of [-1, 1]) { line([[d * 10, 6], [d * 17, 88], [d * 2, 103]], GOLD, 2.5); line([[d * 20, 24], [d * 34, 90]], '#c8b890', 1.5); line([[d * 27, 40], [d * 42, 94]], '#c8b890', 1);
            poly([[d * 8, -30], [d * 40, -36], [d * 48, -18], [d * 34, -10], [d * 14, -14]], GOLD); poly([[d * 30, -34], [d * 52, -56], [d * 43, -28]], PALE); gem(d * 33, -23, 4, '#6ad4ff');
            line([[d * 34, -14], [d * 44, 8 - A * 20], [d * 22, 18 - A * 30]], LINE, 11); line([[d * 34, -14], [d * 44, 8 - A * 20], [d * 22, 18 - A * 30]], GOLD, 7); }
        for (let k = 0; k < 7; k++) line([[0, 16 + k * 11], [4, 21 + k * 11], [0, 26 + k * 11], [-4, 21 + k * 11], [0, 16 + k * 11]], GOLD, 1.2);
        poly([[-16, -28], [16, -28], [11, 2], [0, 10], [-11, 2]], GOLD); line([[-12, -22], [0, -8], [12, -22]], PALE, 2); gem(0, -16, 6, '#6ad4ff');
        poly([[-12, -58], [12, -58], [13, -42], [0, -30], [-13, -42]], PALE);      // 仮面
        for (const d of [-1, 1]) { line([[d * 3, -48], [d * 10, -50]], '#30c8ff', 3); line([[d * 6, -46], [d * 5, -36]], GOLD, 1.2); poly([[d * 8, -58], [d * 28, -84], [d * 17, -54], [d * 13, -46]], GOLD); }
        poly([[-14, -55], [-12, -74], [-6, -65], [0, -84], [6, -65], [12, -74], [14, -55]], GOLD); gem(0, -63, 3.5, '#ff5a7a');
        g.save(); g.translate(56, 0);
        const ky = 14 - A * 30;      // 鍵の大槍
        line([[0, -92 + ky], [0, 96 + ky]], LINE, 8); line([[0, -92 + ky], [0, 96 + ky]], '#fff0b0', 4);
        ring(0, -104 + ky, 12, 12, LINE, 9); ring(0, -104 + ky, 12, 12, GOLD, 5); gem(0, -104 + ky, 5, '#6ad4ff');
        for (const y of [72, 86]) poly([[2, y + ky], [20, y + ky], [20, y + 7 + ky], [2, y + 7 + ky]], GOLD);
        g.restore();
        g.restore(); ring(0, -92 + br, 24, 7, '#fff2a0', 4);
    }
    function mechbird(T, A, crash) {
        const flap = crash ? -1 : Math.sin(T * 4), STEEL = '#8a98b0', DARK = '#3a4256', LIGHT = '#d0dcf0', RED = '#ff4a3a';
        for (const d of [-1, 1]) {
            const sh = [d * 22, -16], el = [d * 74, -44 - flap * 22], wr = [d * 118, -40 - flap * 40];
            for (let i = 11; i >= 0; i--) {      // 刃の羽根
                const u = i / 11, x = sh[0] + (wr[0] - sh[0]) * u, y = sh[1] + (wr[1] - sh[1]) * u - Math.sin(u * 3.14) * 16;
                const len = 34 + u * 48, a = 1.5 - u * u * 1.25 - flap * u * 0.25, tx = x + d * Math.cos(a) * len, ty = y + Math.sin(a) * len;
                poly([[x - d * 7, y], [x + d * 8, y - 3], [tx + d * 2, ty - 9], [tx, ty]], i % 2 ? STEEL : LIGHT, 1.5); line([[x, y + 4], [tx - d * 2, ty - 6]], DARK, 1.5); dot(tx - d * 3, ty - 7, 1.6, crash ? '#555' : RED);
            }
            line([sh, el, wr], LINE, 17); line([sh, el, wr], DARK, 12); line([sh, el, wr], LIGHT, 2);
            for (const p of [sh, el, wr]) { dot(p[0], p[1], 9, LINE); dot(p[0], p[1], 7, STEEL); dot(p[0], p[1], 3, crash ? '#555' : '#60e0ff'); }
            if (!crash) { const jx = d * 52, jy = -6 - flap * 10; poly([[jx - 9, jy - 10], [jx + 9, jy - 10], [jx + 7, jy + 12], [jx - 7, jy + 12]], DARK); const l = 22 + Math.sin(T * 40 + d) * 7; poly([[jx - 6, jy + 13], [jx + 6, jy + 13], [jx, jy + 13 + l]], '#ff9a30', 1); poly([[jx - 3, jy + 13], [jx + 3, jy + 13], [jx, jy + 9 + l * 0.6]], '#fff0a0', 1); }
            line([[d * 14, 34], [d * 24, 58], [d * 20, 76]], LINE, 10); line([[d * 14, 34], [d * 24, 58], [d * 20, 76]], STEEL, 6);
            for (const k of [-12, 0, 12]) poly([[d * 20 - 4, 74], [d * 20 + k * 1.4, 94 + A * 6], [d * 20 + 4, 76]], LIGHT, 1);
        }
        for (let k = -3; k <= 3; k++) poly([[k * 6 - 4, 40], [k * 17 + Math.sin(T * 3 + k) * 3, 98 - Math.abs(k) * 6], [k * 6 + 6, 40]], k % 2 ? STEEL : DARK);
        poly([[0, -30], [28, -16], [24, 26], [0, 50], [-24, 26], [-28, -16]], STEEL);
        for (const d of [-1, 1]) { poly([[d * 4, -24], [d * 24, -13], [d * 18, 10], [d * 6, 2]], LIGHT); for (let k = 0; k < 4; k++) line([[d * 7, 20 + k * 6], [d * (19 - k * 3), 16 + k * 6]], DARK, 2); dot(d * 21, -8, 1.5, LINE); dot(d * 16, 6, 1.5, LINE); }
        dot(0, 4, 13, LINE); dot(0, 4, 10, crash ? '#553030' : RED); dot(0, 4, 4 + Math.max(0, A) * 6, '#ffe0c0'); ring(0, 4, 13, 13, LIGHT, 2);
        const hy = -48 + (crash ? 18 : Math.sin(T * 4 + 1) * 3) + Math.max(0, A) * 10;
        for (let k = -2; k <= 2; k++) poly([[k * 5 - 3, hy - 10], [k * 15, hy - 36 + Math.abs(k) * 7], [k * 5 + 4, hy - 9]], k ? DARK : RED);
        poly([[-17, hy - 8], [0, hy - 17], [17, hy - 8], [13, hy + 10], [-13, hy + 10]], LIGHT);
        poly([[-16, hy - 6], [-3, hy + 1], [-14, hy + 4]], LINE); poly([[16, hy - 6], [3, hy + 1], [14, hy + 4]], LINE);
        for (const d of [-1, 1]) dot(d * 9, hy, 3, crash ? '#666' : RED);
        poly([[-8, hy + 3], [8, hy + 3], [4, hy + 18], [0, hy + 28 + Math.max(0, A) * 6], [-4, hy + 18]], '#e8b040'); line([[0, hy + 5], [0, hy + 24]], LINE, 1.5);
    }
    const acts = {};
    window.SBPixelize = (a, w, h) => {
        const op = new Uint8Array(w * h);
        for (let p = 0, i = 0; p < w * h; p++, i += 4) { op[p] = a[i + 3] > 100 ? 1 : 0; a[i + 3] = op[p] ? 255 : 0; if (op[p]) { const top = Math.max(a[i], a[i + 1], a[i + 2]) || 1, k = Math.min(255, Math.round(top / 32) * 32 + 8) / top; for (let c = 0; c < 3; c++) a[i + c] = Math.round(a[i + c] * k / 8) * 8; } }
        for (let y = 0, p = 0; y < h; y++) for (let x = 0; x < w; x++, p++) {
            if (op[p] || !((x && op[p - 1]) || (x < w - 1 && op[p + 1]) || (y && op[p - w]) || (y < h - 1 && op[p + w]))) continue;
            a.set([14, 8, 24, 255], p * 4);
        }
    };
    function draw(ctx, key, e, x, y, s, o) {
        const now = performance.now() / 1000; let S = states.get(key);
        if (!S || now - S.seen > 1) states.set(key, S = { ph: o.ph, flashAt: -9, t0: now });
        if (S.move !== o.move) { S.move = o.move; S.t0 = now; }
        if (S.ph !== o.ph) { if (o.ph === 2) S.flashAt = now; S.ph = o.ph; }
        S.seen = now;
        const curve = t => t < 0.6 ? -t / 0.6 : Math.max(0, 1 - (t - 0.6));
        let A = SBMotion.curve(o.ma, o.p);
        if (acts[key] && now - acts[key] < 1.6) A = curve(now - acts[key]);
        if (o.move) A = curve(now - S.t0);
        g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, W, H); g.setTransform(R, 0, 0, R, CX * R, CY * R); g.lineJoin = g.lineCap = 'round';
        if (key === 'duality') dragon(now, A, o.ph); else if (key === 'keeper') keeper(now, A, o.mode); else mechbird(now, A, o.crash);
        g.setTransform(1, 0, 0, 1, 0, 0);
        const w = W * R, h = H * R, im = g.getImageData(0, 0, w, h), a = im.data;
        for (let i = 0; i < a.length; i += 4) {      // 3段の陰影。境目は市松模様
            if (a[i + 3] <= 100) continue;
            if (o.flash) { a[i] = a[i + 1] = a[i + 2] = 255; continue; }
            const px = (i / 4) % w, py = (i / 4 / w) | 0, v = py / h + ((px + py) % 2 ? 0.07 : -0.07), m = v < 0.45 ? 1.06 : v < 0.72 ? 0.96 : 0.84;
            a[i] *= m; a[i + 1] *= m; a[i + 2] *= m;
        }
        window.SBPixelize(a, w, h);
        g.putImageData(im, 0, 0);
        const change = Math.max(0, 1 - (now - S.flashAt) / 1.5), k = s * (1 + change * 0.25);
        ctx.save(); ctx.translate(x, y); ctx.imageSmoothingEnabled = false;
        for (let i = 0; i < 36; i++) { const u = (now * 0.35 + i * 0.618) % 1; ctx.globalAlpha = 1 - u; ctx.fillStyle = key === 'keeper' ? '#fff2a0' : key === 'duality' ? (i % 2 ? '#ff7a30' : '#80e0ff') : '#60e0ff'; ctx.fillRect(Math.sin(i * 7.3) * 150 * s, (90 - u * 200) * s, 3 * s, 3 * s); }
        ctx.globalAlpha = 1; SBMotion.pose(ctx, A * 0.6, now, 0, 100 * s, 1.8 * s); SBMotion.trail(ctx, o.ma, cv, -CX * k, -CY * k, W * k, H * k, 1.8 * s); ctx.drawImage(cv, -CX * k, -CY * k, W * k, H * k);
        if (change) { ctx.globalAlpha = change; ctx.strokeStyle = '#fff'; ctx.lineWidth = 8 * change; for (let i = 1; i < 4; i++) { ctx.beginPath(); ctx.arc(0, 0, (1 - change) * 130 * i * s, 0, 7); ctx.stroke(); } }
        ctx.restore();
    }
    window.BossRig = { draw, poke: key => { const n = performance.now() / 1000; if (!acts[key] || n - acts[key] > 1.6) acts[key] = n; } };
})();
