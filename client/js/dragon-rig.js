// フレイムドラゴンの骨格アニメーション（点のつながり＋ドット化）。描画だけで当たり判定は変えない。
(function () {
    const PX = 2.6, W = 190, H = 140;            // ドットの粗さと、下描きキャンバスの大きさ
    const cv = document.createElement('canvas'); cv.width = W; cv.height = H;
    const g = cv.getContext('2d', { willReadFrequently: true });
    const C = { line: '#1c0612', dark: '#4a0f24', body: '#8e1b1f', lit: '#c8321f', hot: '#f0662a', belly: '#c08a5a', horn: '#3a2a20', claw: '#e8d8b8' };
    const clamp = v => Math.max(0, Math.min(1, v)), mix = (a, b, t) => a + (b - a) * clamp(t), ease = t => { t = clamp(t); return t * t * (3 - 2 * t); };
    const poly = (pts, fill) => { g.beginPath(); pts.forEach((p, i) => g[i ? 'lineTo' : 'moveTo'](p[0], p[1])); g.closePath(); g.fillStyle = fill; g.fill(); g.strokeStyle = C.line; g.lineWidth = 3; g.stroke(); };
    const dot = (x, y, r, c) => { g.fillStyle = c; g.beginPath(); g.arc(x, y, Math.max(0.5, r), 0, 7); g.fill(); };
    const bez = (p, t) => [0, 1].map(k => (1 - t) ** 3 * p[0][k] + 3 * (1 - t) ** 2 * t * p[1][k] + 3 * (1 - t) * t * t * p[2][k] + t ** 3 * p[3][k]);
    // 曲線に沿って玉を並べる（ワールドワームと同じ考え方）。w0→w1 で太さが変わる
    function chain(p, w0, w1, col, spikes) {
        const N = 34, q = [];
        for (let i = 0; i <= N; i++) { const t = i / N; q.push([...bez(p, t), mix(w0, w1, t)]); }
        q.forEach(s => dot(s[0], s[1], s[2] + 2.5, C.line));
        if (spikes) for (let i = 3; i < N; i += 4) { const s = q[i]; poly([[s[0] - 5, s[1] - s[2] + 2], [s[0] - 4, s[1] - s[2] - 4 - s[2] * 0.45], [s[0] + 6, s[1] - s[2] + 2]], C.dark); }
        q.forEach(s => dot(s[0], s[1], s[2], col));
        q.forEach((s, i) => { dot(s[0], s[1] + s[2] * 0.45, s[2] * 0.4, C.dark); if (i % 2) { dot(s[0] - 2, s[1] - s[2] * 0.45, s[2] * 0.2, C.lit); dot(s[0] + 3, s[1] - s[2] * 0.05, s[2] * 0.14, C.hot); } });
    }
    // 2本の骨の脚（足先を指定すると膝が自動で曲がる）
    function leg(root, foot, a, b, bend, col) {
        const dx = foot[0] - root[0], dy = foot[1] - root[1], d = Math.min(Math.hypot(dx, dy) || 1, a + b - 1), base = Math.atan2(dy, dx);
        const t = base + bend * Math.acos(Math.max(-1, Math.min(1, (a * a + d * d - b * b) / (2 * a * d))));
        const k = [root[0] + Math.cos(t) * a, root[1] + Math.sin(t) * a], f = [root[0] + Math.cos(base) * d, root[1] + Math.sin(base) * d];
        const mid = (m, n) => [(m[0] + n[0]) / 2, (m[1] + n[1]) / 2];
        chain([root, mid(root, k), mid(root, k), k], 15, 9, col); chain([k, mid(k, f), mid(k, f), f], 9, 6, col);
        for (let i = 0; i < 3; i++) poly([[f[0] + i * 6 - 4, f[1] - 3], [f[0] + i * 8 + 8, f[1] + 7], [f[0] + i * 6 - 1, f[1] + 5]], C.claw);
    }
    function wing(x, y, flap, col) {
        const elbow = [x - 34, y - 46 - flap * 22], wrist = [x - 8, y - 74 - flap * 34];
        const tips = [[x - 112, y - 66 - flap * 40], [x - 116, y - 24 - flap * 26], [x - 82, y + 4 - flap * 12]];
        poly([[x, y], elbow, wrist, tips[0], [x - 80, y - 46 - flap * 24], tips[1], [x - 68, y - 16 - flap * 12], tips[2], [x - 24, y]], col);
        g.strokeStyle = C.lit; g.lineWidth = 4; g.beginPath(); g.moveTo(x, y); g.lineTo(...elbow); g.lineTo(...wrist);
        tips.forEach(t => { g.moveTo(...wrist); g.lineTo(...t); }); g.stroke();
        poly([wrist, [wrist[0] + 12, wrist[1] - 10], [wrist[0] + 3, wrist[1] + 4]], C.claw);
    }
    function head(x, y, a, open) {
        g.save(); g.translate(x, y); g.rotate(a);
        poly([[-4, -10], [-34, -28], [-16, -4]], C.horn);
        g.save(); g.rotate(open * 0.65); poly([[-6, 4], [34, 9], [30, 17], [2, 16]], C.body); for (let i = 10; i < 32; i += 7) poly([[i, 9], [i + 2, 3], [i + 5, 9]], C.claw); g.restore();
        if (open > 0.2) { dot(10, 7, 4 + open * 6, C.hot); dot(8, 7, open * 5, '#ffd860'); }
        poly([[-12, -10], [6, -16], [20, -8], [40, -5], [42, 4], [12, 6], [-10, 9]], C.lit);
        for (let i = 14; i < 40; i += 7) poly([[i, 5], [i + 2, 11], [i + 5, 4]], C.claw);
        poly([[0, -13], [-28, -20], [-8, -4]], C.horn);
        dot(10, -7, 4, C.line); dot(11, -7, 2.6, '#ffd21f'); dot(37, -2, 2, C.line);
        g.restore();
    }
    const states = new WeakMap();
    /* o: { move:技ID, ang:向き, ma:近接の段階, p:その進み具合, left, flash } */
    function draw(ctx, e, o) {
        const now = performance.now() / 1000;
        let S = states.get(e.def); if (!S) states.set(e.def, S = {});
        if (S.move !== o.move) { S.move = o.move; S.t0 = now; }
        const t = now - S.t0, m = o.move, br = Math.sin(now * 2.2);
        const left = (m || o.ma) && o.ang != null ? Math.cos(o.ang) < 0 : o.left, dir = left ? -1 : 1;
        let aim = o.ang == null ? 0 : Math.atan2(Math.sin(o.ang), Math.abs(Math.cos(o.ang)));
        // 姿勢を決める
        let neck = [52, -34 + br * 3], ha = 0.25, open = 0.08 + Math.max(0, br) * 0.08, flap = Math.sin(now * 2.2) * 0.25, lean = 0, tail = Math.sin(now * 1.7) * 14, fire = 0;
        let paw = [62, 52];
        if (m === 'fd_breath') {
            const inh = ease(t / 0.9), out = ease((t - 0.95) / 0.12);
            neck = [mix(52 - inh * 30, 76, out), mix(-34 - inh * 34, -14, out)]; ha = mix(-0.5 * inh, aim, out); open = mix(0.35 * inh, 1, out); lean = mix(-10 * inh, 8, out); flap = inh * 0.8;
            if (t > 1 && t < 2.3) fire = 1;
        } else if (m === 'fd_roar' || m === 'fd_meteor') {
            const k = ease(t / 0.6); neck = [52 - k * 20, -34 - k * 40]; ha = -1.0 * k + Math.sin(now * 40) * 0.05 * k; open = k; flap = k * (0.8 + Math.sin(now * 9) * 0.3); lean = -6 * k;
        } else if (m === 'fd_tail') {
            tail = t < 0.8 ? -55 * ease(t / 0.8) : mix(-55, 75, (t - 0.8) / 0.2); lean = t < 0.8 ? -8 : 8; neck = [40, -30];
        } else if (m === 'fd_dive') {
            flap = Math.sin(now * 14); neck = [70, -20]; ha = 0.35; open = 0.7; paw = [78, 34];
        }
        if (o.ma === 1) { const k = ease(o.p); paw = [mix(62, 82, k), mix(52, -66, k)]; lean = -10 * k; open = 0.5 * k; neck = [46, -42]; }
        else if (o.ma === 2) { const k = ease(o.p * 1.4), a = mix(-1.9, 0.9, k); paw = [52 + Math.cos(a) * 70, -6 + Math.sin(a) * 62]; lean = 14 * k; neck = [68, -20]; ha = 0.4; open = 0.8; }
        else if (o.ma === 3) { const k = ease(o.p); paw = [mix(95, 62, k), mix(43, 52, k)]; lean = mix(14, 0, k); }
        // 下描き（右向き）。原点は胴の中心
        g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, W, H); g.setTransform(1 / PX * 1.0, 0, 0, 1 / PX, 92, 82); g.lineJoin = 'round';
        const sh = [30 + lean, -6 + br * 2], hip = [-42 + lean * 0.4, 6], hd = [neck[0] + lean + 22, neck[1] - 14];
        wing(sh[0] - 14, sh[1] - 16, flap, C.dark);
        leg([sh[0] + 12, sh[1] + 8], [82, 54], 36, 34, 1, C.dark); leg(hip, [-20, 56], 38, 36, -1, C.dark);
        chain([hip, [-100, 36], [-132, 40 - tail], [-112 - tail * 0.3, -12 - tail]], 21, 3, C.body, true);
        chain([hip, [-20, -28 + br * 2], [8, -34 + br * 2], sh], 29, 31, C.body, true);
        for (let i = 0; i < 9; i++) { const x = -36 + i * 8; poly([[x, 17], [x + 9, 17], [x + 7, 26 - Math.abs(i - 4)], [x + 1, 25 - Math.abs(i - 4)]], C.belly); }
        chain([sh, [sh[0] + 24, sh[1] - 4], [hd[0] - 34, hd[1] + 4], hd], 23, 11, C.body, true);
        leg([hip[0] - 4, hip[1] + 6], [-54, 58], 40, 38, -1, C.body);
        head(hd[0], hd[1], ha, open);
        wing(sh[0], sh[1] - 18, flap, C.body);
        leg([sh[0], sh[1] + 10], paw, 40, 38, 1, C.body);
        // ドット化：半透明の縁をなくす（被弾中は白く）
        g.setTransform(1, 0, 0, 1, 0, 0);
        const im = g.getImageData(0, 0, W, H), d = im.data;
        for (let i = 0; i < d.length; i += 4) { d[i + 3] = d[i + 3] > 110 ? 255 : 0; if (o.flash) d[i] = d[i + 1] = d[i + 2] = 255; }
        g.putImageData(im, 0, 0);
        const s = e.r / 38;                          // 見た目の大きさ（大きくしたいときは 38 を小さく）
        ctx.save(); ctx.translate(e.x, e.y); ctx.scale(dir * s, s); ctx.imageSmoothingEnabled = false;
        ctx.drawImage(cv, -92 * PX, -82 * PX + e.r / s - 62, W * PX, H * PX);
        ctx.restore();
        if (fire) {      // ブレス：口から粒を扇状に流す（予告の範囲に合わせて長さ580・幅105度）
            const oy = e.r - 62 * s, mx = e.x + dir * (hd[0] + Math.cos(ha) * 36) * s, my = e.y + oy + (hd[1] + Math.sin(ha) * 36) * s;
            const a0 = o.ang == null ? (left ? Math.PI : 0) : o.ang, fade = clamp((2.3 - t) / 0.3);
            for (let i = 0; i < 420; i++) {
                const u = (now * 1.7 + i * 0.618034) % 1, k = ((i * 0.754877) % 1) - 0.5, a = a0 + k * 1.75, r = u * 580 * clamp((t - 1) / 0.25), z = (8 + u * 30) * fade;
                ctx.globalAlpha = 1 - u * 0.7; ctx.fillStyle = u < 0.18 ? '#fff3b0' : u < 0.45 ? '#ffb02a' : u < 0.75 ? '#f05018' : '#7a1c14';
                ctx.fillRect(Math.round((mx + Math.cos(a) * r - z / 2) / 4) * 4, Math.round((my + Math.sin(a) * r - z / 2) / 4) * 4, z, z);
            }
            ctx.globalAlpha = 1;
        }
    }
    window.DragonRig = { draw: draw, is: n => /フレイムドラゴン|ファイ[アヤ]ドラゴン/.test(n || '') };
})();
