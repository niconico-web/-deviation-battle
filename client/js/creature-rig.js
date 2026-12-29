// ヘビ・クモ・サソリ・スライム・飛行系の骨格アニメ。描画だけで当たり判定は変えない。
(function () {
    const cv = document.createElement('canvas'), W0 = 220, H0 = 180; cv.width = W0; cv.height = H0;
    const g = cv.getContext('2d', { willReadFrequently: true }), states = new Map();
    const LINE = '#140a14';
    const dot = (x, y, r, c) => { g.fillStyle = c; g.beginPath(); g.arc(x, y, Math.max(0.6, r), 0, 7); g.fill(); };
    const limb = (p, w0, w1, c) => { for (const [ex, col] of [[2.5, LINE], [0, c]]) for (let k = 0; k < p.length - 1; k++) for (let i = 0; i <= 12; i++) { const t = i / 12, u = (k + t) / (p.length - 1); dot(p[k][0] + (p[k + 1][0] - p[k][0]) * t, p[k][1] + (p[k + 1][1] - p[k][1]) * t, w0 + (w1 - w0) * u + ex, col); } };
    const eye = (x, y, r) => { dot(x, y, r + 1.5, LINE); dot(x, y, r, '#ffd830'); dot(x + 1, y, r * 0.4, LINE); };
    let mot = 0;      // いま描いている敵の攻撃段階（1=ため 2=攻撃 3=戻り）
    // 2本の骨で、付け根 a から先端 b へ届くように関節の位置を出す（膝・肘）
    const joint = (a, b, l, bend) => { const dx = b[0] - a[0], dy = b[1] - a[1], d = Math.max(0.1, Math.hypot(dx, dy)), h = Math.sqrt(Math.max(0, l * l - d * d / 4)) * bend; return [a[0] + dx / 2 - dy / d * h, a[1] + dy / 2 + dx / d * h]; };
    const KIND = {
        serpent(c, T, A, ph) {
            const p = []; for (let i = 0; i <= 18; i++) p.push([34 - i * 5 * (1 - Math.max(0, -A) * 0.25) + Math.max(0, A) * 26 * Math.pow(1 - i / 18, 1.5) - Math.max(0, -A) * 12 * (1 - i / 18), 22 - (i < 7 ? (7 - i) * (6 + Math.max(0, -A) * 1.6) : 0) + Math.sin(T * 4 - i * 0.7 + ph * 6.3) * (i < 4 ? 2 : 7) + Math.sin(i * 1.1) * Math.max(0, -A) * 8]);
            for (let i = 18; i > 0; i--) { limb([p[i], p[i - 1]], 11 - i * 0.5, 11.5 - i * 0.5, c); if (i % 2) dot(p[i][0], p[i][1] + 4, 3 - i * 0.1, '#e8d0a0'); }
            const [x, y] = p[0], o = 2 + Math.max(0, A) * 12;
            limb([[x, y - 3], [x + 17, y - 1 - o / 2]], 9, 4, c); limb([[x, y + 3], [x + 14, y + 5 + o / 2]], 6, 3, c);
            for (const s of [-1, 1]) limb([[x + 13, y + s * o / 2], [x + 15, y + s * (o / 2 - 5)]], 1.5, 0.5, '#fff');
            eye(x + 4, y - 7, 2.6);
        },
        spider(c, T, A, ph, sc) {
            const bx = Math.max(-0.5, A) * 14;
            const legs = far => { for (let i = 0; i < 4; i++) { const u = ph * 6.3 + i * Math.PI + (far ? Math.PI : 0) + Math.sin(T * 2 + i) * 0.12, x = bx + 14 - i * 9, lift = Math.max(0, Math.sin(u)) * 7, raise = i === 0 ? Math.max(0, A) * 30 : 0;
                const col = far ? '#241420' : c, hip = [x, 6], knee = [x + (1.5 - i) * 15 + (far ? 5 : -3), -14 - lift - raise], toe = [x + (1.5 - i) * 25 + Math.cos(u) * 7, 30 - lift - raise], ank = [(knee[0] + toe[0]) / 2 + (1.5 - i) * 6, (knee[1] + toe[1]) / 2 - 5];
                limb([hip, knee], 5, 3.5, col); limb([knee, ank], 3.5, 2.5, col); limb([ank, toe], 2.5, 0.8, col); dot(knee[0], knee[1], 2.6, col); dot(ank[0], ank[1], 1.8, col); } };
            legs(true);
            limb([[bx - 26, 0], [bx - 14, 4]], 18, 14, c); limb([[bx - 8, 6], [bx + 12, 6]], 11, 12, c);
            if (sc) { const s = Math.max(0, A), p = [[bx - 30, 0], [bx - 48, -20], [bx - 30, -40 - s * 4], [bx - 4 + s * 34, -36 + s * 24]]; limb(p, 8, 4, c); limb([p[3], [p[3][0] + 9, p[3][1] + 8]], 4, 0.5, '#f8e0b0');
                for (const dy of [-6, 10]) { limb([[bx + 16, 8], [bx + 30, dy], [bx + 40 + s * 10, dy + 2]], 4, 6, c); limb([[bx + 42 + s * 10, dy], [bx + 52 + s * 8, dy - 6 + s * 6]], 3, 0.5, c); } }
            legs(false);
            eye(bx + 17, 2, 3); eye(bx + 10, -2, 2);
            if (!sc) for (const d of [0, 7]) limb([[bx + 17 + d, 13], [bx + 19 + d, 21 + Math.max(0, A) * 6]], 2.5, 0.5, '#f0e0d0');
        },
        slime(c, T, A, ph) {          // 攻撃時は大きく口を開けて飲み込む
            const b = Math.sin(T * 3 + ph * 6.3) * 0.08, o = Math.max(0, A), w = 30 * (1 - b + o * 0.5), h = 26 * (1 + b + o * 0.7 + Math.min(0, A) * 0.3), x = o * 16;
            const body = (k, col) => { g.fillStyle = col; g.beginPath(); g.moveTo(x - w * k - 5, 30); g.bezierCurveTo(x - w * k, 30 - h * 2.2 * k, x + w * k, 30 - h * 2.2 * k, x + w * k + 5, 30); g.quadraticCurveTo(x, 36, x - w * k - 5, 30); g.fill(); };
            body(1.08, LINE); body(1, c); g.globalAlpha = 0.3; body(0.65, '#000'); g.globalAlpha = 1;
            dot(x - w * 0.45, 30 - h * 1.15, 5, '#ffffff');
            if (o > 0.15) { g.fillStyle = LINE; g.beginPath(); g.ellipse(x + w * 0.25, 30 - h * 0.6, w * 0.65 * o, h * 0.8 * o, 0, 0, 7); g.fill(); eye(x - 6, 26 - h * 1.35, 3); }
            else { eye(x + 2, 30 - h * 0.8, 3); eye(x + 17, 30 - h * 0.8, 3); }
        },
        flyer(c, T, A, ph) {
            const f = Math.sin(T * 11 + ph * 6), y = -6 - f * 5 + Math.max(0, A) * 16, x = Math.max(-0.4, A) * 20;
            const f2 = Math.sin(T * 11 + ph * 6 - 1.0);      // 翼の先は少し遅れてしなる
            const wing = (s, col) => { const e = [x + s * 20, y - 14 - f * 15], m = [x + s * 37, y - 17 - f * 9 - f2 * 16], t = [x + s * 52, y - 2 - f2 * 30]; g.fillStyle = col; g.beginPath(); g.moveTo(x, y - 6); g.lineTo(...e); g.lineTo(...m); g.lineTo(...t); g.quadraticCurveTo(x + s * 38, y - 4 - f2 * 8, x + s * 32, y + 12 - f2 * 12); g.quadraticCurveTo(x + s * 24, y - 1, x + s * 17, y + 13 - f * 7); g.quadraticCurveTo(x + s * 9, y + 1, x, y + 8); g.fill(); g.strokeStyle = LINE; g.lineWidth = 2.5; g.stroke(); limb([[x, y - 4], e, m, t], 3, 1, c); limb([e, [x + s * 32, y + 12 - f2 * 12]], 1.5, 0.6, c); dot(e[0], e[1], 2.6, c); dot(m[0], m[1], 2, c); };
            wing(-1, '#2a1830'); wing(1, '#3c2440');
            limb([[x - 2, y + 8], [x + 3, y - 4]], 8, 11, c);
            for (const s of [-1, 1]) { limb([[x + 4 + s * 6, y - 12], [x + 4 + s * 10, y - 23]], 3, 0.5, c); eye(x + 5 + s * 4.5, y - 7, 2.2); limb([[x + s * 4, y + 15], [x + s * 6 + Math.max(0, A) * 10, y + 24]], 2, 1, '#e8d8b8'); }
        }
    };
    const poly = (p, c) => { g.beginPath(); p.forEach((q, i) => g[i ? 'lineTo' : 'moveTo'](q[0], q[1])); g.closePath(); g.fillStyle = c; g.fill(); g.strokeStyle = LINE; g.lineWidth = 2.5; g.stroke(); };
    // 人型：[鎧, 差し色, 肌, 目, 武器, 翼, 飾り]
    const ST = {
        necro: ['#2a1a47', '#8a5ad8', '#e9e4d2', '#c06aff', 'staff', '', 'hood'], ningen: ['#3a3550', '#8a1d2a', '#f0c9a0', '#2a2030', 'sword', '', 'crown'],
        knight: ['#231a3c', '#6a40c8', '#06040c', '#ff4aff', 'great', '', 'horn'], gunman: ['#5a3424', '#b0302a', '#e8b890', '#ffe060', 'guns', '', 'hat'],
        keeper: ['#8a6a20', '#2a1c3c', '#2a1c3c', '#6ad4ff', 'spear', '#e8d890', 'crown'], machine: ['#6a7488', '#c0c8da', '#2b3040', '#ff4a3a', 'cannon', 'jet', 'horn'],
        angel: ['#e8e4f0', '#d8b040', '#ffe0c0', '#3a8aff', 'spear', '#ffffff', 'halo'], devil: ['#3a1020', '#c02038', '#b06a80', '#ffd030', 'great', '#4a1028', 'horn'],
        fusion: ['#4a3a68', '#e0b850', '#e8d0e0', '#ff4aff', 'great', 'both', 'horn'],
        goblin: ['#6a4a2a', '#3a2a1a', '#6aa83a', '#ffd030', 'club', '', 'ears'], orc: ['#5a4038', '#8a8a90', '#5a8a48', '#ff5030', 'axe', '', ''],
        bone: ['#4a4450', '#8a2a2a', '#e8e4d0', '#ff5030', 'sword', '', ''], undead: ['#4a5a4a', '#8a8068', '#a8c090', '#e0ff60', '', '', ''],
        witch: ['#3a1a5a', '#48a048', '#d8e8c0', '#a0ff60', 'staff', '', 'hat'], vamp: ['#2a0a14', '#c01830', '#e8d8e0', '#ff2040', 'sword', '#4a0a18', 'ears'],
        fallen: ['#241830', '#e0b850', '#e8d0d8', '#ff3050', 'great', '#2a1838', 'halo'], reaper: ['#141018', '#6a6a78', '#e0e0d8', '#60ffb0', 'scythe', '', 'hood'],
        forge: ['#6a2a18', '#ffa030', '#d8905a', '#ffe060', 'hammer', '', 'horn'], zeus: ['#e8e0c8', '#e8b020', '#f0c8a0', '#40c8ff', 'bolt', '', 'crown'],
        santa: ['#c01828', '#ffffff', '#f0c8a0', '#202838', 'sack', '', 'hood'], bot: ['#58687a', '#e8a030', '#c0c8d8', '#40f0ff', 'great', 'gear', 'helm'],
        priest: ['#d8d0b8', '#8a2a4a', '#b8c0c8', '#ffb030', 'staff', 'gear', 'crown'], clock: ['#2a3458', '#d8b050', '#e0d8c8', '#60e0ff', 'spear', 'gear', 'crown'],
        voidk: ['#120820', '#8030c0', '#08040c', '#e060ff', 'great', '#1c0830', 'crown'],
        soldier: ['#8a94a8', '#3a5ab0', '#e8c0a0', '#202838', 'sword', '', 'helm']
    };
    KIND.human = (c, T, A, ph, st) => {
        const [main, sub, skin, ey, wp, wing, top] = ST[st] || ST.soldier, br = Math.sin(T * 2.4), w = Math.sin(ph * 6.3), lean = A * 7;
        const hx = lean, hy = -30 + br, sx = lean * 0.7, sy = -14 + br;
        if (wing === 'gear') { for (let i = 0; i < 16; i++) { const q = T * 0.8 + i * Math.PI / 8; limb([[sx + Math.cos(q) * 30, sy + Math.sin(q) * 30], [sx + Math.cos(q) * 40, sy + Math.sin(q) * 40]], 3, 2, sub); } g.strokeStyle = sub; g.lineWidth = 6; g.beginPath(); g.arc(sx, sy, 29, 0, 7); g.stroke(); }
        else if (wing === 'jet') for (const d of [-1, 1]) { poly([[sx, sy], [sx + d * 52, sy - 16], [sx + d * 44, sy + 2], [sx, sy + 10]], sub); dot(sx + d * 30, sy + 8 + Math.random() * 3, 4, '#ffa030'); }
        else if (wing) for (const d of [-1, 1]) { const f = Math.sin(T * 3) * 6, col = wing === 'both' ? (d < 0 ? '#ffffff' : '#4a1028') : wing; poly([[sx, sy], [sx + d * 30, sy - 34 - f], [sx + d * 62, sy - 26 - f], [sx + d * 46, sy - 12], [sx + d * 52, sy + 8], [sx + d * 30, sy], [sx + d * 24, sy + 18], [sx, sy + 8]], col);
            g.strokeStyle = 'rgba(20,8,24,0.55)'; g.lineWidth = 1; for (const [tx, ty] of [[62, -26], [46, -12], [52, 8], [30, 0], [24, 18]]) { g.beginPath(); g.moveTo(sx + d * 14, sy - 14); g.quadraticCurveTo(sx + d * (tx * 0.7), sy + ty - 12 - f / 2, sx + d * tx, sy + ty - (ty < -20 ? f : 0)); g.stroke(); }
            limb([[sx + d * 4, sy - 4], [sx + d * 30, sy - 34 - f], [sx + d * 62, sy - 26 - f]], 3, 1, sub); dot(sx + d * 30, sy - 35 - f, 2.5, '#ffe9a0'); }
        poly([[sx - 12, sy - 4], [sx + 8, sy - 2], [-4 - w * 6, 40], [-24 - w * 8 - A * 6 + br * 2, 36]], sub);      // マント
        const leg = (d, k) => { const fx = d * (9 + Math.abs(A) * 5) + w * 13 * k, fy = 43 - Math.max(0, Math.cos(ph * 6.3) * k) * 9, hip = [d * 6, 8], knee = joint(hip, [fx, fy], 19, -1); limb([hip, knee], 7, 5.5, main); limb([knee, [fx, fy]], 5.5, 3.5, main); dot(knee[0], knee[1], 4, LINE); dot(knee[0], knee[1], 2.8, sub); limb([[fx - 1, fy], [fx + 8, fy + 1]], 3.5, 3, sub); };
        leg(-1, -1); { const sh = [sx - 8, sy], hd = [sx - 13 + w * 8 - Math.max(0, A) * 14 + Math.max(0, -A) * 16, sy + 22 - Math.abs(A) * 10], el = joint(sh, hd, 13, 1); limb([sh, el], 5.5, 4, main); limb([el, hd], 4, 3, main); dot(el[0], el[1], 2.8, sub); dot(hd[0], hd[1], 3, skin); } leg(1, 1);
        poly([[sx - 14, sy - 7], [sx + 14, sy - 7], [10, 2], [8, 12], [-8, 12], [-10, 2]], main); limb([[-8, 8], [8, 8]], 2.5, 2.5, sub); poly([[sx - 5, sy - 3], [sx + 5, sy - 3], [sx, sy + 7]], sub);
        // 胸当て・腹の板金・鋲・腰の垂れ
        const line = (p, col, w) => { g.strokeStyle = col; g.lineWidth = w || 1.2; g.beginPath(); p.forEach((q, i) => g[i ? 'lineTo' : 'moveTo'](q[0], q[1])); g.stroke(); };
        for (const d of [-1, 1]) { poly([[sx, sy - 4], [sx + d * 12, sy - 5], [sx + d * 9, sy + 4], [sx + d * 1, sy + 7]], main); line([[sx + d * 2, sy - 2], [sx + d * 10, sy - 3], [sx + d * 8, sy + 3]], sub); dot(sx + d * 9, sy - 2, 1, '#ffe9a0'); }
        for (let k = 0; k < 3; k++) line([[-8 + k, -3 + k * 4], [0, -1 + k * 4], [8 - k, -3 + k * 4]], LINE);
        for (let k = -2; k <= 2; k++) poly([[k * 4.4 - 2.4, 11], [k * 4.4 + 2.4, 11], [k * 4.4 + w * 2, 21 - Math.abs(k) * 2]], k % 2 ? sub : main);
        dot(0, 9, 3.2, LINE); dot(0, 9, 2.2, ey);
        for (let k = 0; k < 3; k++) line([[sx - 12 - k * 3, sy + 4], [-12 - k * 5 - w * 5, 20 + k * 6]], LINE, 1);
        // 肩当て（トゲ付き）
        for (const d of [-1, 1]) { const px = sx + d * 14, py = sy - 4; poly([[px - 7, py + 5], [px - 8, py - 3], [px, py - 8], [px + 8, py - 3], [px + 7, py + 5]], main); line([[px - 7, py + 3], [px, py + 1], [px + 7, py + 3]], sub, 1.8); poly([[px + d * 2, py - 7], [px + d * 11, py - 15], [px + d * 7, py - 4]], sub); dot(px, py - 3, 1.3, '#ffe9a0'); }
        dot(hx, hy, 11, LINE); dot(hx, hy, 9.5, skin);
        if (top === 'hood' || top === 'helm') poly([[hx - 14, hy + 6], [hx - 12, hy - 11], [hx + 2, hy - 17], [hx + 13, hy - 8], [hx + 3, hy - 6], [hx - 3, hy + 9]], top === 'hood' ? main : sub);
        if (top === 'horn') for (const d of [-1, 1]) limb([[hx + d * 8, hy - 8], [hx + d * 18, hy - 14], [hx + d * 16, hy - 26]], 4, 0.5, sub);
        if (top === 'ears') for (const d of [-1, 1]) poly([[hx + d * 9, hy - 5], [hx + d * 24, hy - 11], [hx + d * 10, hy + 4]], skin);
        if (top === 'hat') { poly([[hx - 20, hy - 6], [hx + 21, hy - 8], [hx + 20, hy - 4], [hx - 19, hy - 2]], sub); poly([[hx - 10, hy - 6], [hx - 8, hy - 19], [hx + 9, hy - 20], [hx + 11, hy - 8]], main); }
        if (top === 'crown') poly([[hx - 11, hy - 8], [hx - 12, hy - 22], [hx - 5, hy - 15], [hx, hy - 25], [hx + 5, hy - 15], [hx + 12, hy - 22], [hx + 11, hy - 8]], '#ffcf4a');
        if (top === 'halo') { g.strokeStyle = '#ffe680'; g.lineWidth = 3; g.beginPath(); g.ellipse(hx, hy - 20, 11, 3.5, 0, 0, 7); g.stroke(); }
        line([[hx - 1, hy - 4], [hx + 6, hy - 3], [hx + 12, hy - 5]], LINE, 2); line([[hx + 2, hy + 5], [hx + 9, hy + 4]], LINE);
        dot(hx + 3, hy - 1, 2.2, ey); dot(hx + 10, hy - 1, 2, ey);
        // 武器の腕：ため→振り下ろし
        const a = mot === 3 ? 0.5 + A * 0.4 : A < 0 ? 0.5 + A * 2.6 : A > 0 ? -2.1 + A * 3.0 : 0.5 + br * 0.08, hand = [sx + 8 + Math.cos(a) * 22, sy + Math.sin(a) * 22];
        if (mot === 2 && !/guns|cannon|staff/.test(wp)) for (const [r, col, lw] of [[48, '#ffffff', 4], [40, sub, 2.5]]) { g.strokeStyle = col; g.lineWidth = lw; g.beginPath(); g.arc(sx + 8, sy, r, -3.0, a - 0.5); g.stroke(); }
        { const sh = [sx + 9, sy - 1], el = joint(sh, hand, 13, 1); limb([sh, el], 6.5, 5, main); limb([el, hand], 5, 4, main); dot(el[0], el[1], 3, sub); }
        const wa = a - 0.9, at = (l, o = 0) => [hand[0] + Math.cos(wa) * l - Math.sin(wa) * o, hand[1] + Math.sin(wa) * l + Math.cos(wa) * o];
        if (wp === 'sword' || wp === 'great') { const k = wp === 'great' ? 1.35 : 1; poly([at(4, -4 * k), at(30 * k, -3 * k), at(38 * k), at(30 * k, 3 * k), at(4, 4 * k)], st === 'knight' ? '#4a2a7a' : '#d8dce8'); limb([at(3, -8), at(3, 8)], 2, 2, sub); line([at(7), at(32 * k)], LINE, 1.2); for (let r = 9; r < 28 * k; r += 6) dot(...at(r, -1.8), 0.9, ey); limb([at(-7), at(0)], 1.8, 1.8, '#5a3420'); dot(...at(-9), 2.4, '#ffe9a0'); }
        for (const q of [hand, [-9, 26], [9, 26]]) { dot(q[0], q[1], 3.6, LINE); dot(q[0], q[1], 2.5, sub); }
        if (wp === 'staff' || wp === 'spear') { limb([at(-18), at(32)], 2, 2, '#8a5a2b'); if (wp === 'staff') dot(...at(36), 6 + br, ey); else poly([at(30, -6), at(46), at(30, 6)], '#e8f4ff'); }
        if (wp === 'scythe') { limb([at(-20), at(34)], 2, 2, '#5a3a2a'); poly([at(34, -3), at(30, -28), at(12, -36), at(26, -22), at(27, -2)], '#d8e8f0'); }
        if (wp === 'hammer') { limb([at(-6), at(28)], 3, 3, '#5a3a2a'); poly([at(22, -14), at(38, -14), at(38, 14), at(22, 14)], '#8a94a8'); }
        if (wp === 'bolt') poly([at(-10, -3), at(14, -8), at(10, 1), at(34, -5), at(46, 0), at(16, 8), at(20, 0)], '#fff070');
        if (wp === 'sack') { dot(...at(14), 14, LINE); dot(...at(14), 12, '#f0ece0'); limb([at(0), at(6)], 3, 5, sub); }
        if (wp === 'club') limb([at(0), at(28)], 3, 8, '#8a5a2b');
        if (wp === 'axe') { limb([at(-6), at(30)], 2.5, 2.5, '#8a5a2b'); poly([at(18, -2), at(14, -16), at(32, -18), at(28, -2)], '#b8c0cc'); }
        if (wp === 'guns' || wp === 'cannon') { const b = A > 0 ? A : 0; limb([hand, [hand[0] + 22 - b * 5, hand[1] - 2]], wp === 'cannon' ? 6 : 3.5, wp === 'cannon' ? 5 : 2.5, '#4a4f60'); if (b > 0.4) dot(hand[0] + 30, hand[1] - 2, 4 + b * 4, '#ffd050'); }
    };
    KIND.kraken = (c, T, A) => {
        for (let k = 0; k < 8; k++) { const d = k < 4 ? -1 : 1, i = k % 4, p = [[d * (6 + i * 5), 2]];
            for (let j = 1; j <= 6; j++) { const whip = i === 3 ? Math.max(0, A) * j * 6 : 0; p.push([d * (6 + i * 5 + j * (3 + i * 1.6)) + Math.sin(T * 3 - j * 0.9 + k) * j * 1.3 + (d > 0 ? whip * 0.4 : 0), 2 + j * (7 - i) - whip + Math.min(0, A) * j * 2]); }
            limb(p, 7, 1.5, i % 2 ? '#7a2a68' : '#963a78'); p.slice(1, 6).forEach(q => dot(q[0], q[1] + 2, 1.6, '#f0b0d0')); }
        const y = Math.sin(T * 2) * 2 - Math.max(0, -A) * 6;
        limb([[0, y - 40], [0, y - 8]], 13, 24, '#963a78'); dot(-9, y - 34, 4, '#c060a0');
        for (let k = -2; k <= 2; k++) poly([[k * 6 - 3, y - 47 + Math.abs(k) * 4], [k * 9, y - 60 + Math.abs(k) * 7], [k * 6 + 3, y - 47 + Math.abs(k) * 4]], '#e0b8d8');
        g.strokeStyle = '#4a1040'; g.lineWidth = 1.4; for (let k = 0; k < 5; k++) { g.beginPath(); g.arc(0, y - 8 - k * 7, 17 - k * 2, 3.7, 5.7); g.stroke(); }
        g.beginPath(); g.moveTo(5, y - 30); g.lineTo(16, y - 14); g.stroke();
        for (let k = 0; k < 14; k++) dot(Math.sin(k * 5.1) * 15, y - 36 + (k * 7) % 30, 1.6, k % 2 ? '#c060a0' : '#5a1850');
        for (const d of [-1, 1]) { eye(d * 10, y - 6, 5.5); limb([[d * 19, y - 17], [d * 3, y - 10]], 3, 2, '#5a1850'); limb([[d * 4, y + 8], [d * 2, y + 17]], 2.5, 0.5, '#f0e0d0'); }
        if (A > 0.3) dot(0, y + 9, 7 * A, LINE);
    };
    // ---- 追加の骨格（歩き：ph＝進んだ距離、攻撃：A＝-1ため〜+1攻撃）----
    const up = A => Math.max(0, -A), go = A => Math.max(0, A);
    // 2関節の脚：u は歩きの位相。足は後ろへ蹴り、前へ運ぶときに浮く
    const step = (hx, hy, u, len, c, bend, reach) => { const f = [hx + Math.cos(u) * len * 0.45 + (reach || 0), 32 - Math.max(0, -Math.sin(u)) * 10], k = joint([hx, hy], f, (32 - hy) * 0.62, bend); limb([[hx, hy], k], 6, 4, c); limb([k, f], 4, 2.5, c); dot(k[0], k[1], 3, c); limb([f, [f[0] + 6, f[1] + 1]], 2.8, 1.5, c); return f; };
    KIND.beast = (c, T, A, ph) => {          // 四足獣：対角の脚で駆ける → 身を沈める → 飛びかかって噛む
        const u = ph * 6.283, a = go(A), w = up(A), x = a * 20 - w * 10, y = 4 + Math.sin(u * 2) * 2 + w * 9 - a * 8, bend = Math.sin(u) * 3;
        step(x - 20, y + 4, u + 3.14, 30, '#2e2630', 1); step(x + 18, y + 4, u, 30, '#2e2630', -1, a * 14);
        limb([[x - 26, y - 2], [x - 40, y - 8 + Math.sin(T * 5) * 4 - w * 10], [x - 52, y - 18 + Math.sin(T * 5 - 1) * 7 - w * 14]], 6, 1, c);
        limb([[x - 22, y], [x - 4, y + 2 + bend], [x + 16, y - 3]], 13, 16, c);
        for (let i = 0; i < 9; i++) poly([[x - 22 + i * 5, y - 10 + bend * 0.4], [x - 23 + i * 5 - a * 6, y - 20 - (i > 5 ? 5 : 0) - w * 4], [x - 16 + i * 5, y - 11]], c);
        step(x - 16, y + 6, u, 30, c, 1); step(x + 20, y + 5, u + 3.14, 30, c, -1, a * 18);
        const hx = x + 30 + a * 8, hy = y - 14 + w * 10, o = 1 + a * 11 + w * 3;
        limb([[x + 14, y - 5], [hx, hy]], 11, 10, c);
        limb([[hx, hy - 3], [hx + 17, hy - o / 2]], 9, 3.5, c); limb([[hx, hy + 5], [hx + 13, hy + 6 + o / 2]], 5, 2.5, c);
        for (const k of [8, 13]) { poly([[hx + k - 2, hy + 1 - o / 2], [hx + k, hy + 6 - o / 2], [hx + k + 2, hy + 1 - o / 2]], '#fff'); poly([[hx + k - 2, hy + 4 + o / 2], [hx + k, hy - 1 + o / 2], [hx + k + 2, hy + 4 + o / 2]], '#fff'); }
        for (const d of [-6, 3]) poly([[hx + d - 5, hy - 6], [hx + d - 4 - a * 8, hy - 21], [hx + d + 4, hy - 8]], c);
        eye(hx + 5, hy - 5, 2.6); dot(hx + 17, hy - o / 2 - 1, 2.2, LINE);
    };
    KIND.lizard = (c, T, A, ph) => {         // 竜・トカゲ：体をくねらせて這う → 首を引く → 噛みつき
        const u = ph * 6.283, a = go(A), w = up(A), x = a * 14 - w * 8, s = k => Math.sin(u + k) * 4;
        const leg = (px, k, col) => step(px, 14, u + k, 26, col, k > 2 ? 1 : -1);
        leg(x - 16, 3.14, '#2e2630'); leg(x + 14, 0, '#2e2630');
        limb([[x - 14, 12], [x - 34, 16 + s(1)], [x - 50, 14 + s(2)], [x - 62, 6 + s(3) - w * 12]], 11, 1, c);
        limb([[x - 16, 10 + s(0) * 0.4], [x + 14, 8 - s(0) * 0.4]], 13, 12, c); limb([[x - 14, 18], [x + 14, 17]], 4, 4, '#e8d0a0');
        for (let i = 0; i < 8; i++) poly([[x - 30 + i * 7, 2], [x - 28 + i * 7, -10 - (i % 2) * 4 - a * 5], [x - 23 + i * 7, 2]], '#5a1830');
        leg(x - 10, 0, c); leg(x + 18, 3.14, c);
        const hx = x + 34 + a * 14 - w * 14, hy = -10 - w * 14 + a * 8, o = 2 + a * 14 + w * 5;
        limb([[x + 14, 6], [x + 22 - w * 8, -8 - w * 8], [hx, hy]], 9, 8, c);
        limb([[hx, hy - 3], [hx + 20, hy - o / 2]], 8, 3.5, c); limb([[hx, hy + 4], [hx + 17, hy + 4 + o / 2]], 5, 2.5, c);
        for (const k of [9, 15]) dot(hx + k, hy + 1 - o / 2, 1.5, '#fff');
        for (const d of [0, 8]) limb([[hx - 2 + d, hy - 8], [hx - 14 + d, hy - 18]], 3, 0.5, '#f0e0c0');
        eye(hx + 4, hy - 5, 2.8);
    };
    KIND.insect = (c, T, A, ph) => {         // 虫：高速の羽ばたき → 尻を引いて → 針で突く
        const a = go(A), w = up(A), y = -6 + Math.sin(T * 6 + ph * 6) * 4, x = a * 20 - w * 10, f = Math.sin(T * 45);
        for (const d of [0.55, 1]) { g.globalAlpha = 1; poly([[x, y - 8], [x - 24 * d, y - 30 - f * 12], [x - 40 * d, y - 22 - f * 16], [x - 14, y - 5]], d < 1 ? '#8aa8c8' : '#d8ecff'); }
        const tx = x - 18 + a * 26, ty = y + 14 + a * 6;
        limb([[x - 4, y], [x - 20 + a * 8, y + 4], [tx, ty]], 9, 7, c);
        for (const k of [0, 1, 2]) limb([[x - 8 - k * 4, y - 4 + k * 3], [x - 14 - k * 3 + a * 8, y + 10 + k * 3]], 2.4, 2.4, LINE);
        poly([[tx, ty + 2], [tx + 8 + a * 20, ty + 10 + a * 2], [tx + 7, ty - 2]], '#f8f0d8');
        for (let k = -1; k < 2; k++) limb([[x + k * 6, y + 6], [x + k * 9 + 4, y + 16], [x + k * 11 + 2 + a * 6, y + 24 + Math.sin(T * 9 + k) * 3]], 2.2, 0.8, '#2a1c20');
        dot(x + 6, y - 4, 11, LINE); dot(x + 6, y - 4, 9, c); dot(x + 18, y - 8, 9, LINE); dot(x + 18, y - 8, 7.5, c);
        for (const d of [0, 6]) limb([[x + 18 + d, y - 14], [x + 24 + d, y - 26 + Math.sin(T * 5 + d) * 3]], 1.6, 0.6, LINE);
        eye(x + 21, y - 9, 3);
    };
    KIND.shroom = (c, T, A, ph) => {         // キノコ：ぴょこぴょこ歩く → ふくらんで → 胞子を噴く
        const u = ph * 6.283, a = go(A), w = up(A), hop = Math.abs(Math.sin(u)) * 7, b = 1 + w * 0.3 - a * 0.15 + Math.sin(T * 3) * 0.03, y = -hop;
        for (const d of [-1, 1]) limb([[d * 7, 20 + y], [d * 10 + Math.sin(u + d) * 5, 32 - Math.max(0, d * Math.cos(u)) * 7]], 5, 5, '#c8b090');
        limb([[0, -2 + y], [0, 22 + y]], 10, 14, '#f0e0c8');
        g.save(); g.translate(0, -6 + y); g.scale(b, 1 / b + a * 0.2); poly([[-34, 4], [-30, -14], [-16, -28], [2, -32], [20, -27], [32, -13], [35, 4], [16, 9], [-16, 9]], c);
        for (const [px, py, r] of [[-18, -12, 6], [4, -22, 5], [19, -8, 6], [-2, -6, 3]]) dot(px, py, r, '#fff0d8'); g.restore();
        eye(-5, 10 + y, 3); eye(8, 10 + y, 3); dot(2, 18 + y, 2 + a * 5, LINE);
        for (let i = 0; i < 14; i++) { const k = a > 0 ? 1 - a : (T * 0.4 + i * 0.07) % 1; dot(Math.cos(i * 0.45 * 6.28) * (20 + k * 40) * (a > 0 || i < 4 ? 1 : 0), -16 + y + Math.sin(i * 2.8) * (10 + k * 24), a > 0 ? 3.5 : 1.8, i % 2 ? '#c8ff70' : c); }
    };
    KIND.wisp = (c, T, A, ph) => {           // 精霊：炎のように揺れる体と衛星 → 集束 → 撃ち出す
        const a = go(A), w = up(A), y = -6 + Math.sin(T * 3 + ph * 6) * 5, x = a * 14 - w * 6;
        for (let i = 9; i > 0; i--) dot(x - i * 4 - a * i * 3, y + Math.sin(T * 8 - i) * i * 0.8 + i * 1.6, 17 - i * 1.6, c);
        dot(x, y, 20 + w * 3, LINE); dot(x, y, 18 + w * 3, c); dot(x + 3, y - 2, 11 + a * 4, '#ffffff'); dot(x + 4, y - 2, 6 + a * 3, c);
        for (let i = 0; i < 6; i++) { const q = T * 3 + i * 1.047, r = 32 - w * 20 + a * 16, px = x + Math.cos(q) * r + a * 14, py = y + Math.sin(q) * r * 0.55; poly([[px, py - 7], [px + 4, py], [px, py + 7], [px - 4, py]], i % 2 ? '#ffffff' : c); }
        eye(x + 2, y - 3, 2.6); eye(x + 13, y - 3, 2.4);
    };
    KIND.ghost = (c, T, A, ph) => {          // 亡霊：裾をなびかせて漂う → 腕を引く → 爪を伸ばす
        const a = go(A), w = up(A), y = -8 + Math.sin(T * 2.4 + ph * 6) * 5, x = a * 16 - w * 8, p = [[x - 22, y - 4], [x - 16, y - 24], [x + 2, y - 32], [x + 18, y - 24], [x + 23, y - 2], [x + 20, y + 18]];
        for (let i = 0; i < 6; i++) p.push([x + 16 - i * 10 - (i % 2) * 2, y + 22 + (i % 2 ? -7 : 8) + Math.sin(T * 5 + i) * 4 - i * 1.5]);
        const arm = (dy, col) => { const h = [x + 24 + a * 22 - w * 18, y + 6 + dy - w * 18]; limb([[x + 6, y + dy], [x + 16, y + 14 + dy - w * 8], h], 5, 3, col); for (let k = -1; k < 2; k++) limb([h, [h[0] + 9 + a * 5, h[1] + k * 6]], 1.6, 0.5, '#f0f0ff'); };
        arm(-3, '#4a3a6a'); poly(p, c); arm(4, c);
        dot(x + 2, y - 14, 4.5, LINE); dot(x + 15, y - 14, 4, LINE); dot(x + 3, y - 14, 2, '#8ffcff'); dot(x + 16, y - 14, 2, '#8ffcff');
        g.fillStyle = LINE; g.beginPath(); g.ellipse(x + 10, y - 1, 4 + a * 4, 3 + a * 8, 0, 0, 7); g.fill();
    };
    KIND.fish = (c, T, A, ph) => {
        const a = go(A), w = up(A), x = a * 20 - w * 10, f = Math.sin(T * 7 + ph * 12), y = Math.sin(T * 2) * 3, o = a * 13 + w * 4;
        limb([[x - 14, y], [x - 30, y + f * 5], [x - 42, y + f * 11]], 14, 3, c); poly([[x - 40, y + f * 11], [x - 58, y - 16 + f * 15], [x - 50, y + f * 12], [x - 56, y + 16 + f * 15]], c);
        poly([[x - 16, y - 14], [x - 8, y - 34 - w * 6], [x + 10, y - 16]], '#2a5a8a'); limb([[x - 14, y], [x + 12, y]], 16, 18, c);
        limb([[x + 14, y - 5], [x + 34, y - 4 - o / 2]], 10, 4, c); limb([[x + 14, y + 8], [x + 30, y + 9 + o / 2]], 7, 3, c);
        for (let k = 0; k < 3; k++) poly([[x + 22 + k * 5, y - o / 2], [x + 24 + k * 5, y + 6 - o / 2], [x + 26 + k * 5, y - o / 2]], '#fff');
        poly([[x - 4, y + 6], [x - 16, y + 22 + f * 4], [x + 8, y + 12]], '#2a5a8a'); eye(x + 18, y - 9, 4);
    };
    KIND.jelly = (c, T, A, ph) => {
        const a = go(A), w = up(A), p = Math.sin(T * 4 + ph * 6), y = -14 - p * 5, rx = 25 + p * 4 + w * 8, x = a * 8;
        for (let i = 0; i < 6; i++) { const q = [[x - 18 + i * 7, y + 6]]; for (let j = 1; j < 6; j++) q.push([x - 18 + i * 7 + Math.sin(T * 4 - j + i) * (3 + j) + a * j * j * 1.8, y + 6 + j * (8 - a * 4)]); limb(q, 3, 0.8, i % 2 ? c : '#f0b8e0'); }
        g.fillStyle = c; g.beginPath(); g.moveTo(x - rx, y + 6); g.bezierCurveTo(x - rx, y - 30 + p * 4, x + rx, y - 30 + p * 4, x + rx, y + 6); g.quadraticCurveTo(x, y + 14, x - rx, y + 6); g.fill(); g.strokeStyle = LINE; g.lineWidth = 2.5; g.stroke();
        dot(x - 9, y - 11, 6, '#ffffff'); eye(x, y - 2, 3); eye(x + 13, y - 2, 3);
    };
    KIND.frog = (c, T, A, ph) => {
        const a = go(A), w = up(A), hop = Math.abs(Math.sin(ph * 6.283)), y = 10 - hop * 16 + w * 5, x = a * 6;
        for (const d of [-1, 1]) { const f = [x + d * 24 - hop * 8, 32 - hop * 6]; limb([[x + d * 10, y + 6], [x + d * 30, y - 2 + hop * 16], f], 7, 3.5, c); limb([f, [f[0] + 10, f[1] + 1]], 2.5, 1, c); }
        dot(x, y, 22 + w * 3, LINE); dot(x, y, 20 + w * 3, c); dot(x + 7, y + 9 + w * 2, 9 + w * 8, '#e8f0b0');
        if (a > 0.05) { const t = [x + 22 + a * 46, y + 1]; limb([[x + 16, y + 2], t], 3, 3, '#e8506a'); dot(t[0], t[1], 6, '#ff7a90'); }
        for (const d of [-2, 15]) { dot(x + d, y - 19, 8, c); eye(x + d + 1, y - 20, 4); }
    };
    KIND.crab = (c, T, A, ph) => {
        const u = ph * 6.283, a = go(A), w = up(A);
        for (let i = 0; i < 3; i++) for (const d of [-1, 1]) { const l = Math.max(0, Math.sin(u * 2 + i * 2 + d)) * 6; limb([[d * (8 + i * 4), 16], [d * (24 + i * 8), 8 - l], [d * (28 + i * 9), 32 - l]], 3.5, 1, c); }
        dot(-8, -4, 24, LINE); dot(-8, -4, 22, '#c89058'); for (let i = 0; i < 4; i++) { g.strokeStyle = '#6a4020'; g.lineWidth = 2.5; g.beginPath(); g.arc(-12 - i, -8 - i, 18 - i * 4.5, 2.4, 7.2); g.stroke(); }
        limb([[-8, 16], [14, 15]], 10, 11, c);
        for (const d of [0, 1]) { const h = [28 + d * 6 + a * 22 - w * 12, 10 - d * 20 - w * 22 + a * 8], o = 4 + w * 10 - a * 4; limb([[14, 14], [24, 4 - d * 10], h], 4, 5, c); poly([[h[0] - 4, h[1] - 4], [h[0] + 16, h[1] - o - 4], [h[0] + 12, h[1]]], c); poly([[h[0] - 4, h[1] + 4], [h[0] + 16, h[1] + o], [h[0] + 12, h[1] - 1]], c); }
        for (const d of [8, 18]) { limb([[d, 8], [d + 2, -4]], 2, 2, c); eye(d + 2, -6, 3); }
    };
    KIND.book = (c, T, A, ph) => {
        const a = go(A), w = up(A), y = -8 + Math.sin(T * 3 + ph * 6) * 5, f = Math.sin(T * 7) * 6 + w * 14 - a * 10, x = a * 10;
        for (const d of [-1, 1]) { poly([[x, y - 14], [x + d * 34, y - 22 - f], [x + d * 34, y + 12 - f], [x, y + 20]], c); poly([[x, y - 11], [x + d * 29, y - 18 - f], [x + d * 29, y + 8 - f], [x, y + 16]], '#f8f0d8'); g.strokeStyle = '#8a7a58'; g.lineWidth = 1; for (let k = 0; k < 4; k++) { g.beginPath(); g.moveTo(x + d * 6, y - 6 + k * 5 - f * 0.2); g.lineTo(x + d * 23, y - 11 + k * 5 - f * 0.75); g.stroke(); } }
        eye(x, y - 1, 6 + a * 2);
        for (let i = 0; i < 6; i++) { const k = (T * 0.8 + i / 6) % 1, px = x + Math.sin(i * 9) * 30 + a * k * 40, py = y - k * 34; poly([[px, py - 5], [px + 5, py - 3], [px + 2, py + 5], [px - 3, py + 3]], '#f8f0d8'); }
    };
    KIND.drone = (c, T, A, ph) => {
        const a = go(A), w = up(A), y = -8 + Math.sin(T * 4 + ph * 6) * 3, x = -a * 8, s = Math.abs(Math.sin(T * 40));
        for (const d of [-1, 1]) { limb([[x + d * 12, y - 4], [x + d * 30, y - 16]], 3, 3, '#667088'); limb([[x + d * 30 - 16 * s - 3, y - 20], [x + d * 30 + 16 * s + 3, y - 20]], 1.5, 1.5, '#d8e8ff'); }
        limb([[x - 10, y], [x + 10, y]], 14, 14, c); limb([[x + 6, y + 10], [x + 30 - a * 7, y + 12]], 5, 4, '#3a4050');
        dot(x + 10, y - 2, 7, LINE); dot(x + 10, y - 2, 5, w > 0.3 ? '#ffffff' : '#ff4a3a'); if (a > 0.4) dot(x + 38, y + 12, 4 + a * 6, '#ffd050');
    };
    KIND.turret = (c, T, A) => {
        const a = go(A), w = up(A), r = a * 9;
        for (const d of [-1, 0, 1]) limb([[0, 12], [d * 24, 32]], 5, 3, '#4a5060'); limb([[-6, 16], [6, 16]], 9, 9, '#667088');
        limb([[-r, -6], [38 - r - w * 5, -8 - w * 3]], 9, 7, '#3a4050'); for (let k = 0; k < 3; k++) limb([[14 + k * 8 - r, -17], [14 + k * 8 - r, 3]], 1.5, 1.5, c);
        dot(-6 - r * 0.5, -6, 17, LINE); dot(-6 - r * 0.5, -6, 15, c); eye(-2 - r, -10, 4);
        for (let i = 0; i < 8; i++) if (w > 0.1) dot(42 + Math.cos(i * 0.8 + T * 9) * 18 * (1 - w), -8 + Math.sin(i * 0.8 + T * 9) * 18 * (1 - w), 2.5, '#ffe080');
        if (a > 0.35) poly([[36 - r, -16], [58, -8], [36 - r, 1], [46, -8]], '#ffd050');
    };
    KIND.flower = (c, T, A) => {
        const a = go(A), w = up(A), sw = Math.sin(T * 2) * 5, x = sw + a * 18 - w * 12, y = -18 + a * 8 - w * 6;
        for (const d of [-1, 1]) { limb([[0, 30], [d * 22, 28 + Math.sin(T * 3 + d) * 3], [d * 36, 34]], 4, 1, '#3a7a30'); poly([[0, 18], [d * 28, 2 + w * 10], [d * 14, 20]], '#58a840'); }
        limb([[0, 32], [-6, 6], [x, y]], 6, 5, '#3a7a30');
        for (let i = 0; i < 8; i++) { const q = i * 0.785 + Math.sin(T) * 0.15, r = 28 - w * 14 + a * 6; poly([[x + Math.cos(q - 0.4) * 9, y + Math.sin(q - 0.4) * 9], [x + Math.cos(q) * r, y + Math.sin(q) * r], [x + Math.cos(q + 0.4) * 9, y + Math.sin(q + 0.4) * 9]], c); }
        dot(x, y, 12, LINE); dot(x, y, 10, '#ffe080'); eye(x - 3, y - 2, 2.5); eye(x + 6, y - 2, 2.5); dot(x + 2, y + 5, 1.5 + a * 6, LINE);
    };
    KIND.eye = (c, T, A, ph) => {
        const a = go(A), w = up(A), y = -8 + Math.sin(T * 2.5 + ph * 6) * 5, x = a * 12 - w * 6;
        for (let i = 0; i < 5; i++) { const q = 1.9 + i * 0.6, p = [[x + Math.cos(q) * 14, y + Math.sin(q) * 14]]; for (let j = 1; j < 5; j++) p.push([x + Math.cos(q) * (14 + j * 8) + Math.sin(T * 5 - j + i) * 4, y + Math.sin(q) * (14 + j * 7) + Math.cos(T * 4 - j + i) * 3]); limb(p, 4, 0.7, c); }
        dot(x, y, 22, LINE); dot(x, y, 20, '#f0e8f0'); dot(x + 7, y, 11, c); dot(x + 9, y, 5 + w * 4 - a * 2, LINE); dot(x + 5, y - 5, 3, '#fff');
        for (let i = 0; i < 6; i++) { g.strokeStyle = '#c03050'; g.lineWidth = 1; g.beginPath(); g.moveTo(x - 18, y - 10 + i * 4); g.lineTo(x - 8, y - 6 + i * 2.5); g.stroke(); }
        if (a > 0.3) limb([[x + 20, y], [x + 20 + a * 34, y]], 5 * a, 2, '#ffffff');
    };
    KIND.penguin = (c, T, A, ph) => {
        const u = ph * 6.283, a = go(A), w = up(A), r = Math.sin(u) * 4, x = a * 14 - w * 6;
        for (const d of [-1, 1]) limb([[x + d * 8, 24], [x + d * 8 + 8 + Math.cos(u) * d * 6, 32 - Math.max(0, d * Math.sin(u)) * 6]], 4, 3, '#ffa030');
        limb([[x + r + a * 14, -16 + a * 8], [x, 14]], 14, 19, '#2a3a5a'); limb([[x + r + 6 + a * 10, -8], [x + 7, 14]], 7, 12, '#f0f4ff');
        limb([[x - 8 + r, -4], [x - 24 - w * 6 + a * 40, 12 - w * 26 - a * 8]], 6, 2, '#2a3a5a');
        poly([[x + r + 14 + a * 14, -20 + a * 8], [x + r + 30 + a * 14, -15 + a * 8], [x + r + 13 + a * 14, -11 + a * 8]], '#ffa030'); eye(x + r + 7 + a * 14, -23 + a * 8, 3);
    };
    const acts = {}, ST_BOSS = /necro|ningen|knight|gunman|keeper|machine|angel|devil|fusion|kraken/;
    const AURA = { ningen: '#ffcf6a', gunman: '#ff7a40', keeper: '#ffe680', machine: '#7fd8ff', angel: '#ffffff', devil: '#ff3050', kraken: '#60d0e0' };
    const HUMAN = [['devil', /悪魔 ザーク/], ['angel', /天使 ヴェルス|天使兵/], ['fusion', /ヴェルスザーク/], ['goblin', /ゴブリン|ホブ/], ['orc', /オーク|トロール/], ['bone', /骸骨/], ['undead', /ゾンビ|ミイラ|亡者/], ['vamp', /混沌の子/], ['soldier', /星の砲手|戦士|騎士|石像兵|機械兵|近衛|裂け目の兵|星屑の兵|ドワーフ/], ['witch', /魔術師/], ['vamp', /悪魔/], ['priest', /聖職者|使徒/], ['bot', /警備ロボ|重装ロボ/]];
    // ゴーレム・巨像：[影, 本体, 明るい面, 核の光, 飾り]
    const GOLEM = [[/フロスト|アイス|氷/, ['#1e4a70', '#5a9cc8', '#c8ecff', '#80f0ff', 'ice']], [/黄金|守護/, ['#6a4410', '#c8902a', '#ffe080', '#60e0ff', '']],
        [/泥/, ['#2e2014', '#6a4a2a', '#a07848', '#c8ff50', 'moss']], [/鋼|鉄|メカ/, ['#2a3040', '#667088', '#b8c4d8', '#ff5030', 'bolt']], [/炉心|溶岩|ノヴァ/, ['#1c1014', '#4a2a28', '#7a4a3a', '#ffa020', 'lava']], [/./, ['#38323a', '#706660', '#b0a498', '#ffb040', 'moss']]];
    KIND.golem = (c, T, A, ph, name) => {
        const [dk, mid, lit, core, deco] = GOLEM.find(x => x[0].test(name || ''))[1];
        const br = Math.sin(T * 2), w = Math.sin(ph * 6.3), lean = A * 8;
        const rock = (p, col) => {      // 角ばった岩：上の面を明るく、ひびを入れる
            poly(p, col || mid); const cx = p.reduce((a, q) => a + q[0], 0) / p.length, cy = p.reduce((a, q) => a + q[1], 0) / p.length;
            poly([p[0], p[1], [cx, cy]], lit); g.strokeStyle = deco === 'lava' ? core : dk; g.lineWidth = 1.6; g.beginPath(); g.moveTo(cx, cy); g.lineTo(cx + 4, cy + 6); g.lineTo(cx + 1, cy + 11); g.stroke();
        };
        const arm = (d, col) => {      // ため：両腕を振り上げる → 地面にたたきつける
            const up = Math.max(0, -A), hit = Math.max(0, A), x = lean + d * (34 - up * 8 + hit * (d > 0 ? 8 : -2)), y = 16 - up * 62 + hit * 16 + (d * w) * 4;
            rock([[lean + d * 20, -30], [lean + d * 36, -26], [x + d * 8, y - 8], [x - d * 6, y - 8]], col);
            rock([[x - 13, y - 9], [x + 9, y - 13], [x + 16, y + 6], [x + 6, y + 17], [x - 12, y + 12]], col);
            for (let i = -1; i < 2; i++) rock([[x + i * 8 - 4, y + 12], [x + i * 8 + 4, y + 12], [x + i * 8, y + 19]], col);
        };
        arm(-1, dk);
        for (const d of [-1, 1]) { const x = d * 13 + d * w * 5, y = -Math.max(0, d * Math.cos(ph * 6.3)) * 5; rock([[x - 9, 8], [x + 9, 8], [x + 8, 24 + y], [x - 8, 24 + y]], d < 0 ? dk : mid); rock([[x - 11, 24 + y], [x + 9, 23 + y], [x + 15, 36 + y], [x - 13, 36 + y]], d < 0 ? dk : mid); }
        rock([[-14, 0], [14, 0], [11, 13], [-11, 13]], dk);
        rock([[lean - 24, -38 + br], [lean + 22, -40 + br], [lean + 31, -20], [lean + 16, 4], [lean - 16, 4], [lean - 31, -19]]);
        for (const d of [-1, 1]) rock([[lean + d * 13, -44 + br], [lean + d * 30, -52 + br], [lean + d * 41, -34], [lean + d * 22, -24]]);
        dot(lean, -18, 10, LINE); dot(lean, -18, 7.5 + br * 0.8, core); dot(lean - 2, -20, 2.5, '#ffffff');
        rock([[lean - 11, -52 + br], [lean + 9, -55 + br], [lean + 15, -41], [lean + 8, -33], [lean - 10, -35]]);
        for (const x of [0, 8]) dot(lean + x, -43 + br, 2.6, core);
        if (deco === 'ice') for (const [x, y, h] of [[-30, -48, 18], [-20, -46, 11], [30, -48, 16], [0, -54, 13]]) poly([[lean + x - 5, y], [lean + x + 1, y - h], [lean + x + 6, y]], '#e0f8ff');
        if (deco === 'moss') for (let i = 0; i < 16; i++) dot(lean + (i % 2 ? 1 : -1) * (14 + (i * 7) % 22), -42 + (i * 5) % 9, 2.6, i % 3 ? '#4a8a30' : '#78b840');
        if (deco === 'bolt') for (const x of [-25, -15, 15, 25]) { dot(lean + x, -30, 2.4, LINE); dot(lean + x, -30, 1.4, lit); }
        arm(1);
    };
    KIND.whale = (c, T, A) => {
        const y = Math.sin(T * 1.6) * 4, f = Math.sin(T * 3) * 9, o = Math.max(0, A) * 14, x = A * 8;
        limb([[x - 20, y], [x - 48, y + 4], [x - 60, y - 6 + f]], 17, 4, c); poly([[x - 58, y - 6 + f], [x - 74, y - 24 + f], [x - 66, y - 4 + f], [x - 74, y + 14 + f]], c);
        limb([[x - 22, y], [x + 22, y - 4]], 24, 28, c); limb([[x - 8, y + 16], [x + 26, y + 16 + o]], 9, 12, '#c8d8e8');
        for (let k = 0; k < 6; k++) limb([[x - 6 + k * 7, y + 17], [x - 2 + k * 7, y + 24]], 0.8, 0.8, '#58708a');
        poly([[x - 4, y + 10], [x - 30, y + 40 + f / 2], [x + 12, y + 18]], c); poly([[x - 16, y - 22], [x - 24, y - 46], [x + 2, y - 27]], c);
        limb([[x + 14, y + 8], [x + 48, y + 6 + o / 2]], 1.5, 1.5, LINE); eye(x + 28, y - 8, 5);
        for (let k = 0; k < 14; k++) dot(x - 24 + (k * 17) % 46, y - 20 + (k * 7) % 22, 1.8, k % 3 ? '#e0f0ff' : '#ffe080');
    };
    KIND.tree = (c, T, A) => {
        const sway = Math.sin(T * 1.4) * 3, hit = Math.max(0, A), wood = '#5a3a24';
        for (const d of [-1, 1]) { limb([[d * 8, 16], [d * 30, 32], [d * 52, 40]], 9, 2, wood); limb([[d * 14, -10], [d * (42 + hit * 10), -28 + hit * 46], [d * (48 + hit * 22), -6 + hit * 40 - Math.max(0, -A) * 30]], 8, 3, wood); }
        limb([[0, 36], [sway, -30]], 20, 14, wood);
        for (let k = 0; k < 16; k++) { const a = k * 2.4, r = 8 + (k * 7) % 28; dot(sway + Math.cos(a) * r, -40 + Math.sin(a) * r * 0.6, 13, k % 3 ? c : '#3a6a30'); }
        for (let k = -1; k < 2; k++) limb([[k * 7, 14], [k * 10, 34]], 1, 1, '#2e1c10');
        eye(-8 + sway, -12, 4); eye(8 + sway, -12, 4); dot(sway, 2 + hit * 3, 4 + hit * 7, LINE);
    };
    KIND.orb = (c, T, A) => {
        const y = -6 + Math.sin(T * 2) * 4, r = 24 + Math.max(0, A) * 6;
        const rg = far => { for (let i = 0; i < 18; i++) { const a = T + i * Math.PI / 9, s = Math.sin(a); if (s < 0 === far) { const p = [Math.cos(a) * 52, y + s * 17 + Math.cos(a) * 9]; poly([[p[0], p[1] - 6], [p[0] + 4, p[1]], [p[0], p[1] + 6], [p[0] - 4, p[1]]], c); } } };
        rg(true);
        for (let k = 0; k < 6; k++) { const a = k * 1.047 + 0.5; limb([[Math.cos(a) * r, y + Math.sin(a) * r], [Math.cos(a) * (r + 16), y + Math.sin(a) * (r + 16) + Math.sin(T * 3 + k) * 6], [Math.cos(a) * (r + 24 + A * 12), y + Math.sin(a) * (r + 30)]], 6, 1, '#2a1440'); }
        dot(0, y, r + 2, LINE); dot(0, y, r, '#2a1440'); dot(0, y, r * 0.62, '#e8e0f0'); dot(4, y, r * 0.4, c); dot(5, y, r * 0.2, LINE); dot(0, y - 7, 3, '#fff');
        rg(false);
    };
    // 名前ごとの割り当て（上から順に調べる）
    const BOSS = [['human', /魔女/, 'witch'], ['human', /伯爵/, 'vamp'], ['human', /ルシフェル/, 'fallen'], ['human', /ケルビム|メタトロン|セレスティアル/, 'angel'],
        ['human', /ヘパイストス/, 'forge'], ['human', /ゼウス/, 'zeus'], ['human', /グリム/, 'reaper'], ['human', /三太郎/, 'santa'], ['human', /クロノ|時計守/, 'clock'],
        ['human', /番人|巫女|裁定者|アルカディア|ビショップ|ゲートキーパー|回廊主|キーパー/, 'priest'], ['human', /ウォーデン|グラディエーター|オートマ|ゴッドマキナ/, 'bot'], ['human', /アビス・オブ/, 'voidk'],
        ['kraken', /クラーケン/], ['whale', /鯨|リヴァイアサン/], ['tree', /樹母|腐った古木/], ['orb', /廻ルモノ|グラビトン/]];
    const bossOf = n => BOSS.find(r => r[1].test(n || ''));
    const RULES = [['golem', /ゴーレム|巨神|タイタン|巨像|石像|泥の巨人|守り手|鋼の巨兵|鉄の巨兵|守護像|炉心の巨人/],['serpent', /蛇|ヨルムン|サンドワーム|歪みの虫/], ['scorpion', /サソリ/], ['spider', /蜘蛛/], ['slime', /スライム/], ['flyer', /コウモリ|嵐の鷲|ガルーダ|ガーゴイル/],
        ['shroom', /キノコ|胞子/], ['insect', /ミツバチ|虫|蜂/], ['beast', /ウルフ|獣|溶岩犬|獅子|フェンリル|狼|ケルベロス|ベヒ/], ['fish', /深海魚|深星魚|鮫/], ['jelly', /クラゲ|くらげ/], ['frog', /フロッグ|カエル/], ['crab', /ヤドカリ|カニ|亀|ミミック/],
        ['book', /魔導書|栞|頁/], ['drone', /ドローン/], ['turret', /砲台/], ['flower', /の花/], ['eye', /眼|使い魔|眷属/], ['penguin', /ペンギン/], ['ghost', /ゴースト|亡霊|門の影|写本の霊/],
        ['wisp', /精霊|雷霊|の精|^星屑$|流星|光の欠片|砂粒|炎の小人|爆炎|岩片|欠片|創世の火|の爆弾$/], ['lizard', /トカゲ|幼体|ワイバーン|ドラゴン|ドレイク|バハムート|ティアマト|竜(?!騎|王の近衛)/]];
    const styleOf = n => { const b = bossOf(n); return b ? b[2] : (HUMAN.find(r => r[1].test(n || '')) || [])[0]; };
    const kindOf = n => /インクリーズ|増殖|ワールドワーム/.test(n || '') ? null : (bossOf(n) || RULES.find(r => r[1].test(n || '')) || [])[0] || (styleOf(n) ? 'human' : null);
    const frames = new Map(); let budget = 3, budgetAt = -1;
    function render(k, color, style, flash, T, A, ph) {
        const sc = k === 'scorpion', m = mot;
        const R = 0.5, W = W0 * R, H = H0 * R;
        mot = m;
        if (cv.width !== W) { cv.width = W; cv.height = H; }
        g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, W, H); g.setTransform(1.5 * R, 0, 0, 1.5 * R, 110 * R, 100 * R);
        KIND[sc ? 'spider' : k](color || '#8a4a9a', T, A, ph, style);
        g.setTransform(1, 0, 0, 1, 0, 0);
        const im = g.getImageData(0, 0, W, H), a = im.data;
        for (let i = 0; i < a.length; i += 4) a[i + 3] = a[i + 3] > 70 ? 255 : 0;
        const src = a.slice(), edge = (x, y) => { if (x < 0 || y < 0 || x >= W || y >= H) return true; const j = (y * W + x) * 4; return !src[j + 3] || src[j] + src[j + 1] + src[j + 2] < 55; };
        for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
            const i = (y * W + x) * 4; if (!a[i + 3]) continue;
            if (flash) { a[i] = a[i + 1] = a[i + 2] = 255; continue; }
            if (edge(x, y)) continue;
            let m = 1.15 - 0.4 * Math.max(0, Math.min(1, (y / R - 60) / 90)), add = 0;
            if (edge(x - 1, y - 1)) { m *= 1.3; add = 38; } else if (edge(x + 1, y + 1)) m *= 0.55; else if (edge(x + 2, y + 2) && (x + y) % 2) m *= 0.7; else if ((x * 7 + y * 13) % 29 === 0) m *= 0.75;
            for (let c = 0; c < 3; c++) a[i + c] = src[i + c] * m + add;
        }
        if (window.SBPixelize) window.SBPixelize(a, W, H);
        g.putImageData(im, 0, 0);
        const out = document.createElement('canvas'); out.width = W; out.height = H; out.getContext('2d').drawImage(cv, 0, 0);
        return out;
    }
    function draw(ctx, e, o) {
        const now = performance.now() / 1000; let S = states.get(e.id);
        if (!S || now - S.seen > 1) states.set(e.id, S = { x: e.x, y: e.y, ph: ((parseInt(e.id) || 0) % 7) / 7, seen: now, t0: now });
        const d = Math.hypot(e.x - S.x, e.y - S.y); if (d < 100) S.ph = (S.ph + d / (e.r * 2.2)) % 1;
        if (S.move !== o.move) { S.move = o.move; S.t0 = now; }
        S.x = e.x; S.y = e.y; S.seen = now;
        let ma = o.ma | 0, p = o.p;
        if (!ma && e.arch === 'charger' && (e.state === 1 || e.state === 2)) { if (S.cs !== e.state) { S.cs = e.state; S.ct = now; } ma = e.state; p = Math.min(1, (now - S.ct) / (ma === 1 ? 0.7 : 0.3)); } else S.cs = 0;
        mot = ma; let A = SBMotion.curve(ma, p);      // -1:ため 〜 +1:攻撃
        const poked = acts[o.key]; if (poked && now - poked < 1.4) { const t = now - poked; A = t < 0.45 ? -t / 0.45 : Math.max(0, 1 - (t - 0.45) / 0.9); }
        if (o.move) { const t = now - S.t0; A = t < 0.7 ? -t / 0.7 : Math.max(0, 1 - (t - 0.7) / 0.8); }
        const k = o.kind || kindOf(e.def.name), sc = k === 'scorpion';
        // 描いた絵は使い回す（同じ種類・同じコマなら作り直さない）。敵が多くても軽くするため
        const style = k === 'human' ? o.key || styleOf(e.def.name) : k === 'golem' ? e.def.name : sc;
        // コマ数をしぼる：歩き＝8コマ（進んだ距離で切り替え）、止まっているとき＝同じ8コマをゆっくり、攻撃中＝構えの深さだけ変える
        if (d > 0.3) S.walk = now;
        const fr = mot || A ? 0 : now - (S.walk || 0) < 0.15 ? Math.floor(S.ph * 8) % 8 : Math.floor((now + S.ph * 6) * 6) % 8;
        const aq = Math.round(A * 5) / 5;
        const id = k + '|' + o.color + '|' + style + '|' + (o.flash ? 1 : 0) + '|' + mot + '|' + fr + '|' + aq;
        let img = frames.get(id);
        if (!img) {
            const tick = Math.floor(now * 60); if (tick !== budgetAt) { budgetAt = tick; budget = 3; }
            if (budget <= 0 && S.img) img = S.img;      // 新しい絵を作るのは1フレームに3枚まで。残りは直前の絵のまま
            else {
                budget--; img = render(k, o.color, style, o.flash, fr * Math.PI / 4, aq, fr / 8);
                frames.set(id, img); if (frames.size > 900) frames.delete(frames.keys().next().value);
            }
        }
        S.img = img;
        const s = e.r / 30, left = o.ma && o.ang != null ? Math.cos(o.ang) < 0 : o.left;
        ctx.save(); ctx.translate(e.x, e.y); ctx.scale(left ? -s : s, s); ctx.imageSmoothingEnabled = false;
        if (o.key && ST_BOSS.test(o.key)) for (let i = 0; i < 26; i++) { const u = (now * 0.6 + i * 0.618) % 1; ctx.globalAlpha = 1 - u; ctx.fillStyle = AURA[o.key] || '#c06aff'; ctx.fillRect(Math.sin(i * 7.3) * 42 + Math.sin(now * 3 + i) * 3, 30 - u * 85, 2.5, 4 * (1 - u) + 1); }
        ctx.globalAlpha = 1; SBMotion.pose(ctx, A, now, S.ph, 28, 1); SBMotion.trail(ctx, mot, img, -110 / 1.5, -100 / 1.5, W0 / 1.5, H0 / 1.5, 1); ctx.drawImage(img, -110 / 1.5, -100 / 1.5, W0 / 1.5, H0 / 1.5); ctx.restore();
    }
    // 大討伐戦の技が出たら、ボスに振りかぶって攻撃させる
    const poke = key => { const n = performance.now() / 1000; if (!acts[key] || n - acts[key] > 1.4) acts[key] = n; };
    window.CreatureRig = { draw, kindOf, poke };
})();
