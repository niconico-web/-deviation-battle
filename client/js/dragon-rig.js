// フレイムドラゴンの骨格アニメーション（点のつながり＋ドット化）。描画だけで当たり判定は変えない。
// 全モンスター共通の動き：ため（ぐっと引いて震える）→ 一気に踏み込む（行き過ぎる）→ 揺れながら戻る
window.SBMotion = {
    curve(ma, p) {
        p = Math.max(0, Math.min(1, p || 0));
        if (ma === 1) return -(1 - Math.pow(1 - p, 3));
        if (ma === 2) { const q = p - 1; return 1 + 2.7 * q * q * q + 1.7 * q * q; }
        if (ma === 3) return (1 - p) * (1 - p) * Math.cos(p * 9);
        return 0;
    },
    // 体全体の傾き・伸び縮み・踏み込み・呼吸（foot＝足元の高さ、u＝大きさの単位）
    pose(ctx, A, now, ph, foot, u) {
        const s = Math.max(0, A), w = Math.max(0, -A), br = Math.sin(now * 2.6 + ph * 6.3) * 0.018;
        ctx.translate((s * 9 - w * 6 + (w > 0.75 ? Math.sin(now * 70) * 1.3 : 0)) * u, foot);
        ctx.rotate(s * 0.11 - w * 0.1);
        ctx.scale(1 + s * 0.11 + w * 0.07 - br, 1 - s * 0.08 - w * 0.09 + br);
        ctx.translate(0, -foot);
    },
    // 踏み込み中の残像
    trail(ctx, ma, img, x, y, w, h, u) {
        if (ma !== 2) return;
        const a0 = ctx.globalAlpha;
        for (const k of [2, 1]) { ctx.globalAlpha = a0 * (k === 2 ? 0.14 : 0.28); ctx.drawImage(img, x - k * 11 * u, y, w, h); }
        ctx.globalAlpha = a0;
    }
};
(function () {
    const BASE = {};
    const PX = 2.6, W = 210, H = 150, CX = 100, CY = 90;            // ドットの粗さと、下描きキャンバスの大きさ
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
    const limb = (pts, w, col) => {      // 関節をつなぐ、なめらかに細くなる筋肉
        for (const [extra, c] of [[2.5, C.line], [0, col]])
            for (let k = 0; k < pts.length - 1; k++) for (let i = 0; i <= 16; i++) { const t = i / 16; dot(mix(pts[k][0], pts[k + 1][0], t), mix(pts[k][1], pts[k + 1][1], t), mix(w[k], w[k + 1], t) + extra, c); }
    };
    function leg(root, foot, hind, col) {
        const a = hind ? 40 : 34, b = hind ? 34 : 34, hock = [foot[0] - (hind ? 17 : 5), foot[1] - (hind ? 22 : 13)];
        const dx = hock[0] - root[0], dy = hock[1] - root[1], d = Math.min(Math.hypot(dx, dy) || 1, a + b - 1), base = Math.atan2(dy, dx);
        const t = base + (hind ? -1 : 1) * Math.acos(Math.max(-1, Math.min(1, (a * a + d * d - b * b) / (2 * a * d))));
        const knee = [root[0] + Math.cos(t) * a, root[1] + Math.sin(t) * a], h = [root[0] + Math.cos(base) * d, root[1] + Math.sin(base) * d];
        const f = [foot[0] + h[0] - hock[0], foot[1] + h[1] - hock[1]];
        limb([root, knee], [hind ? 19 : 15, 8], col); limb([knee, h, f], [hind ? 10 : 9, 6, 5], col);
        if (col !== C.dark) { g.strokeStyle = C.lit; g.lineWidth = 3; g.beginPath(); g.moveTo(root[0] + 4, root[1] - 6); g.quadraticCurveTo(knee[0] + 5, knee[1] - 10, knee[0] + 2, knee[1] + 1); g.stroke(); }
        for (let i = 0; i < 3; i++) { const x = f[0] + i * 7 - 3; limb([f, [x + 8, f[1] + 3]], [4, 3], col); poly([[x + 7, f[1]], [x + 17, f[1] + 7], [x + 8, f[1] + 6]], C.claw); }
    }
    function wing(x, y, flap, col, memb) {
        const el = [x - 18, y - 46 - flap * 20], wr = [x + 14, y - 72 - flap * 32];
        const tips = [[x - 92, y - 90 - flap * 30], [x - 128, y - 46 - flap * 28], [x - 112, y - 4 - flap * 18]];
        g.beginPath(); g.moveTo(x, y); g.lineTo(...el); g.lineTo(...wr); g.lineTo(...tips[0]);
        for (let i = 1; i < 3; i++) g.quadraticCurveTo((tips[i - 1][0] + tips[i][0]) / 2 + 22, (tips[i - 1][1] + tips[i][1]) / 2 + 4, ...tips[i]);
        g.quadraticCurveTo(x - 58, y - 30 - flap * 8, x - 34, y + 8); g.closePath();
        g.fillStyle = memb; g.fill(); g.strokeStyle = C.line; g.lineWidth = 3; g.stroke();
        limb([[x, y], el, wr], [9, 6, 5], col); tips.forEach(t => limb([wr, [(wr[0] + t[0]) / 2, (wr[1] + t[1]) / 2 - 7], t], [4, 2.5, 1], col));
        poly([[wr[0] - 3, wr[1] - 4], [wr[0] + 16, wr[1] - 12], [wr[0] + 6, wr[1] + 3]], C.claw);
    }
    function head(x, y, a, open) {
        g.save(); g.translate(x, y); g.rotate(a); g.scale(1.3, 1.3);
        poly([[-4, -10], [-34, -28], [-16, -4]], C.horn);
        g.save(); g.rotate(open * 0.65); poly([[-6, 4], [34, 9], [30, 17], [2, 16]], C.body); for (let i = 10; i < 32; i += 7) poly([[i, 9], [i + 2, 3], [i + 5, 9]], C.claw); g.restore();
        if (open > 0.2) { dot(10, 7, 4 + open * 6, C.hot); dot(8, 7, open * 5, '#ffd860'); }
        poly([[-12, -10], [6, -16], [20, -8], [40, -5], [42, 4], [12, 6], [-10, 9]], C.lit);
        for (let i = 14; i < 40; i += 7) poly([[i, 5], [i + 2, 11], [i + 5, 4]], C.claw);
        poly([[0, -13], [-28, -20], [-8, -4]], C.horn);
        dot(10, -7, 4, C.line); dot(11, -7, 2.6, '#ffd21f'); dot(37, -2, 2, C.line);
        g.restore();
    }
    const states = new Map();
    /* o: { move:技ID, ang:向き, ma:近接の段階, p:その進み具合, left, flash } */
    // 色違いの竜と、翼なしの獣（狼・犬・獅子）
    const PALS = [[/双界/, ['#3a1048', '#7a2a8a', '#b048b0', '#ff90e0']], [/フロスト|氷/, ['#12304a', '#2f6f9f', '#5fa8d8', '#bfe8ff']], [/屍|虚無|終焉|アビス/, ['#1c1230', '#44306a', '#6a50a0', '#a080e0']], [/次元|バハムート|星/, ['#101848', '#2a3a9a', '#4a68d0', '#80c0ff']]];
    const isDragon = n => /ドラゴン|ドレイク|ティアマト|竜|バハムート/.test(n || '') && !/騎士|近衛/.test(n || '');
    const isBeast = n => /ウルフ|狼|猟犬|番犬|溶岩犬|スフィンクス|の獅子|索引の獣|蜃気楼の獣|深淵の獣|形無き獣/.test(n || '');
    function draw(ctx, e, o) {
        const name = e.def.name, beast = isBeast(name), pal = (PALS.find(x => x[0].test(name || '')) || [])[1] || (beast ? ['#2c2630', '#66606e', '#8e8896', '#c8c4d0'] : null);
        if (!BASE.body) Object.assign(BASE, C);
        Object.assign(C, BASE); if (pal) [C.dark, C.body, C.lit, C.hot] = pal;
        const now = performance.now() / 1000, s = e.r / (isBeast(e.def.name) ? 46 : 36);      // 36 を小さくすると見た目が大きくなる
        let S = states.get(e.id); if (!S || now - S.seen > 1) states.set(e.id, S = { x: e.x, y: e.y, seen: now, ph: 0, w: 0 });
        const moved = Math.hypot(e.x - S.x, e.y - S.y), dt = Math.min(0.1, now - S.seen); S.x = e.x; S.y = e.y; S.seen = now;
        if (dt > 0) S.w += (clamp(moved / dt / 40) - S.w) * Math.min(1, dt * 8);
        if (moved < 100) S.ph = (S.ph + moved / (95 * s)) % 1;
        const walk = o.ma || (o.move && o.move !== 'fd_dive') ? 0 : S.w;
        if (S.move !== o.move) { S.move = o.move; S.t0 = now; }
        const step = (x, off) => {      // 接地（65%）→持ち上げて前へ
            const u = (S.ph + off) % 1, st = u < 0.65, k = st ? u / 0.65 : (u - 0.65) / 0.35;
            return [x + (st ? 30 - 60 * k : -30 + 60 * ease(k)) * walk, 66 - (st ? 0 : Math.sin(k * Math.PI) * 20) * walk];
        };
        const t = now - S.t0, m = o.move, br = Math.sin(now * 2.2);
        const left = (m || o.ma) && o.ang != null ? Math.cos(o.ang) < 0 : o.left, dir = left ? -1 : 1;
        let aim = o.ang == null ? 0 : Math.atan2(Math.sin(o.ang), Math.abs(Math.cos(o.ang)));
        // 姿勢を決める
        let neck = [66, -26 + br * 3], ha = 0.25, open = 0.08 + Math.max(0, br) * 0.08, flap = Math.sin(now * 2.2) * 0.25, lean = 0, tail = Math.sin(now * 1.7) * 14, fire = 0;
        let paw = step(56, 0);
        if (m === 'fd_breath') {
            const inh = ease(t / 0.9), out = ease((t - 0.95) / 0.12);
            neck = [mix(66 - inh * 30, 94, out), mix(-26 - inh * 40, -8, out)]; ha = mix(-0.5 * inh, aim, out); open = mix(0.35 * inh, 1, out); lean = mix(-10 * inh, 8, out); flap = inh * 0.8;
            if (t > 1 && t < 2.3) fire = 1;
        } else if (m === 'fd_roar' || m === 'fd_meteor') {
            const k = ease(t / 0.6); neck = [66 - k * 22, -26 - k * 46]; ha = -1.0 * k + Math.sin(now * 40) * 0.05 * k; open = k; flap = k * (0.8 + Math.sin(now * 9) * 0.3); lean = -6 * k;
        } else if (m === 'fd_tail') {
            tail = t < 0.8 ? -55 * ease(t / 0.8) : mix(-55, 75, (t - 0.8) / 0.2); lean = t < 0.8 ? -8 : 8; neck = [54, -24];
        } else if (m === 'fd_dive') {
            flap = Math.sin(now * 14); neck = [84, -12]; ha = 0.35; open = 0.7; paw = [84, 44];
        }
        if (o.cast && o.ma) {      // 火球・ブレス：大きく息を吸って、口を突き出して吐く
            const k = ease(o.p);
            if (o.ma === 1) { neck = [mix(66, 34, k), mix(-26, -66, k)]; ha = -0.5 * k; open = 0.35 * k; lean = -10 * k; flap = k * 0.8; }
            else if (o.ma === 2) { neck = [94, -8]; ha = aim; open = 1; lean = 10; }
            else { neck = [mix(94, 66, k), mix(-8, -26, k)]; open = 1 - k; lean = mix(10, 0, k); }
        }
        else if (o.ma === 1) { const k = ease(o.p); paw = [mix(56, 84, k), mix(66, -58, k)]; lean = -10 * k; open = 0.5 * k; neck = [58, -38]; }
        else if (o.ma === 2) { const k = ease(o.p * 1.4), a = mix(-1.9, 0.9, k); paw = [52 + Math.cos(a) * 72, -6 + Math.sin(a) * 66]; lean = 14 * k; neck = [86, -10]; ha = 0.4; open = 0.8; }
        else if (o.ma === 3) { const k = ease(o.p); paw = [mix(97, 56, k), mix(46, 66, k)]; lean = mix(14, 0, k); }
        // 下描き（右向き）。原点は胴の中心
        g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, W, H); g.setTransform(1 / PX, 0, 0, 1 / PX, CX, CY); g.lineJoin = g.lineCap = 'round';
        const bob = Math.sin(S.ph * Math.PI * 4) * 3 * walk + br * 1.5;
        const sh = [30 + lean, -8 + bob], hip = [-46 + lean * 0.4, -2 - bob * 0.6], hd = [neck[0] + lean + 30, neck[1] - 6 + bob];
        tail += Math.sin(S.ph * Math.PI * 2) * 10 * walk;
        if (!beast) wing(sh[0] - 8, sh[1] - 18, flap, C.dark, C.dark);
        leg([sh[0] + 14, sh[1] + 8], step(70, 0.5), false, C.dark); leg([hip[0] + 8, hip[1]], step(-32, 0), true, C.dark);
        chain([hip, [-105, 20], [-138, 46 - tail], [-134 - tail * 0.3, -6 - tail]], 19, 2, C.body, true);
        chain([hip, [-24, -26 + bob], [2, -36 + bob], sh], 25, 31, C.body, !beast);
        for (let i = 0; i < (beast ? 0 : 10); i++) { const x = -40 + i * 8, y = -1 + bob * 0.5 + Math.sin(i / 9 * Math.PI) * 3; poly([[x, y], [x + 10, y - 1], [x + 8, y + 9], [x + 2, y + 9]], C.belly); }
        chain([sh, [sh[0] + 36, sh[1] - 26], [hd[0] - 44, hd[1] - 2], hd], 23, beast ? 14 : 10, C.body, !beast);
        leg([hip[0] - 4, hip[1] + 4], step(-52, 0.5), true, C.body);
        head(hd[0], hd[1], ha, open);
        if (beast) for (const x of [-8, 6]) poly([[hd[0] + x - 7, hd[1] - 14], [hd[0] + x - 5, hd[1] - 36], [hd[0] + x + 7, hd[1] - 16]], C.body);
        if (!beast) wing(sh[0] + 2, sh[1] - 20, flap, C.body, C.dark);
        leg([sh[0] + 2, sh[1] + 8], paw, false, C.body);
        // ドット化：半透明の縁をなくす（被弾中は白く）
        g.setTransform(1, 0, 0, 1, 0, 0);
        const im = g.getImageData(0, 0, W, H), d = im.data;
        for (let i = 0; i < d.length; i += 4) d[i + 3] = d[i + 3] > 110 ? 255 : 0;
        const solid = (x, y) => y >= 0 && y < H && d[(y * W + x) * 4 + 3] === 255;
        for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {      // 上の縁は炎の照り返し、下は影、赤い面はうろこ
            const i = (y * W + x) * 4; if (d[i + 3] !== 255) continue;
            if (o.flash) { d[i] = d[i + 1] = d[i + 2] = 255; continue; }
            let k = 1.12 - 0.34 * clamp((y - 45) / 60);
            if (d[i] > 100 && d[i + 1] < 90 && (x + (y >> 1 & 1) * 2) % 4 === 0 && y % 2 === 0) k *= 0.68;
            d[i] *= k; d[i + 1] *= k; d[i + 2] *= k;
            if (d[i] > 45) { if (!solid(x, y - 2)) { d[i] = 255; d[i + 1] = 122; d[i + 2] = 48; } else if (!solid(x, y + 2)) { d[i] *= 0.5; d[i + 1] *= 0.5; d[i + 2] *= 0.6; } }
        }
        if (window.SBPixelize) window.SBPixelize(d, W, H);
        g.putImageData(im, 0, 0);
        ctx.save(); ctx.translate(e.x, e.y); ctx.scale(dir * s, s); ctx.imageSmoothingEnabled = false;
        const mA = SBMotion.curve(o.ma, o.p), ix = -CX * PX, iy = -CY * PX + e.r / s - 72;
        SBMotion.pose(ctx, mA * 0.7, now, 0, e.r / s, 1.4); SBMotion.trail(ctx, o.ma, cv, ix, iy, W * PX, H * PX, 1.4);
        ctx.drawImage(cv, ix, iy, W * PX, H * PX);
        ctx.restore();
        if (fire) {      // ブレス：口から粒を扇状に流す（予告の範囲に合わせて長さ580・幅105度）
            const oy = e.r - 72 * s, mx = e.x + dir * (hd[0] + Math.cos(ha) * 47) * s, my = e.y + oy + (hd[1] + Math.sin(ha) * 47) * s;
            const a0 = o.ang == null ? (left ? Math.PI : 0) : o.ang, fade = clamp((2.3 - t) / 0.3);
            for (let i = 0; i < 420; i++) {
                const u = (now * 1.7 + i * 0.618034) % 1, k = ((i * 0.754877) % 1) - 0.5 + Math.sin(now * 9 + i * 2.3) * 0.05, a = a0 + k * 1.75, r = u * 580 * clamp((t - 1) / 0.25), z = (8 + u * 30) * fade;
                ctx.globalAlpha = 1 - u * 0.7; ctx.fillStyle = u < 0.18 ? '#fff3b0' : u < 0.45 ? '#ffb02a' : u < 0.75 ? '#f05018' : '#7a1c14';
                ctx.fillRect(Math.round((mx + Math.cos(a) * r - z / 2) / 4) * 4, Math.round((my + Math.sin(a) * r - z / 2) / 4) * 4, z, z);
            }
            ctx.globalAlpha = 1;
        }
    }
    window.DragonRig = { draw: draw, is: n => isDragon(n) || isBeast(n) };
})();
