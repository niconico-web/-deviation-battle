// ヘビ・クモ・サソリ・スライム・飛行系の骨格アニメ。描画だけで当たり判定は変えない。
(function () {
    const cv = document.createElement('canvas'), W0 = 220, H0 = 180; cv.width = W0; cv.height = H0;
    const g = cv.getContext('2d', { willReadFrequently: true }), states = new Map();
    const LINE = '#140a14';
    const dot = (x, y, r, c) => { g.fillStyle = c; g.beginPath(); g.arc(x, y, Math.max(0.6, r), 0, 7); g.fill(); };
    const limb = (p, w0, w1, c) => { for (const [ex, col] of [[2.5, LINE], [0, c]]) for (let k = 0; k < p.length - 1; k++) for (let i = 0; i <= 12; i++) { const t = i / 12, u = (k + t) / (p.length - 1); dot(p[k][0] + (p[k + 1][0] - p[k][0]) * t, p[k][1] + (p[k + 1][1] - p[k][1]) * t, w0 + (w1 - w0) * u + ex, col); } };
    const eye = (x, y, r) => { dot(x, y, r + 1.5, LINE); dot(x, y, r, '#ffd830'); dot(x + 1, y, r * 0.4, LINE); };
    const KIND = {
        serpent(c, T, A, ph) {
            const p = []; for (let i = 0; i <= 18; i++) p.push([34 - i * 5 + Math.max(0, A) * 18 * (1 - i / 18), 22 - (i < 7 ? (7 - i) * 6 : 0) + Math.sin(T * 4 - i * 0.7 + ph * 6.3) * (i < 4 ? 2 : 7)]);
            for (let i = 18; i > 0; i--) { limb([p[i], p[i - 1]], 11 - i * 0.5, 11.5 - i * 0.5, c); if (i % 2) dot(p[i][0], p[i][1] + 4, 3 - i * 0.1, '#e8d0a0'); }
            const [x, y] = p[0], o = 2 + Math.max(0, A) * 12;
            limb([[x, y - 3], [x + 17, y - 1 - o / 2]], 9, 4, c); limb([[x, y + 3], [x + 14, y + 5 + o / 2]], 6, 3, c);
            for (const s of [-1, 1]) limb([[x + 13, y + s * o / 2], [x + 15, y + s * (o / 2 - 5)]], 1.5, 0.5, '#fff');
            eye(x + 4, y - 7, 2.6);
        },
        spider(c, T, A, ph, sc) {
            const bx = Math.max(-0.5, A) * 14;
            const legs = far => { for (let i = 0; i < 4; i++) { const u = ph * 6.3 + i * 1.7 + (far ? 3.1 : 0), x = bx + 14 - i * 9, lift = Math.max(0, Math.sin(u)) * 7, raise = i === 0 ? Math.max(0, A) * 30 : 0;
                limb([[x, 6], [x + (1.5 - i) * 17 + (far ? 5 : -3), -14 - lift - raise], [x + (1.5 - i) * 25 + Math.cos(u) * 5, 30 - lift - raise]], 4, 1.5, far ? '#241420' : c); } };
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
            const wing = (s, col) => { const e = [x + s * 22, y - 16 - f * 18], t = [x + s * 50, y - f * 24]; g.fillStyle = col; g.beginPath(); g.moveTo(x, y - 6); g.lineTo(...e); g.lineTo(...t); g.quadraticCurveTo(x + s * 34, y - 2, x + s * 28, y + 14 - f * 8); g.quadraticCurveTo(x + s * 16, y + 2, x, y + 8); g.fill(); g.strokeStyle = LINE; g.lineWidth = 2.5; g.stroke(); limb([[x, y - 4], e, t], 3, 1, c); };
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
        soldier: ['#8a94a8', '#3a5ab0', '#e8c0a0', '#202838', 'sword', '', 'helm']
    };
    KIND.human = (c, T, A, ph, st) => {
        const [main, sub, skin, ey, wp, wing, top] = ST[st] || ST.soldier, br = Math.sin(T * 2.4), w = Math.sin(ph * 6.3), lean = A * 7;
        const hx = lean, hy = -30 + br, sx = lean * 0.7, sy = -14 + br;
        if (wing === 'jet') for (const d of [-1, 1]) { poly([[sx, sy], [sx + d * 52, sy - 16], [sx + d * 44, sy + 2], [sx, sy + 10]], sub); dot(sx + d * 30, sy + 8 + Math.random() * 3, 4, '#ffa030'); }
        else if (wing) for (const d of [-1, 1]) { const f = Math.sin(T * 3) * 6, col = wing === 'both' ? (d < 0 ? '#ffffff' : '#4a1028') : wing; poly([[sx, sy], [sx + d * 30, sy - 34 - f], [sx + d * 62, sy - 26 - f], [sx + d * 46, sy - 12], [sx + d * 52, sy + 8], [sx + d * 30, sy], [sx + d * 24, sy + 18], [sx, sy + 8]], col);
            g.strokeStyle = 'rgba(20,8,24,0.55)'; g.lineWidth = 1; for (const [tx, ty] of [[62, -26], [46, -12], [52, 8], [30, 0], [24, 18]]) { g.beginPath(); g.moveTo(sx + d * 14, sy - 14); g.quadraticCurveTo(sx + d * (tx * 0.7), sy + ty - 12 - f / 2, sx + d * tx, sy + ty - (ty < -20 ? f : 0)); g.stroke(); }
            limb([[sx + d * 4, sy - 4], [sx + d * 30, sy - 34 - f], [sx + d * 62, sy - 26 - f]], 3, 1, sub); dot(sx + d * 30, sy - 35 - f, 2.5, '#ffe9a0'); }
        poly([[sx - 12, sy - 4], [sx + 8, sy - 2], [-4 - w * 6, 40], [-24 - w * 8 - A * 6 + br * 2, 36]], sub);      // マント
        const leg = (d, k) => { const fx = d * 9 + w * 13 * k, fy = 43 - Math.max(0, Math.cos(ph * 6.3) * k) * 7; limb([[d * 6, 8], [fx * 0.7 + 4, 25], [fx, fy]], 6, 4, main); limb([[fx - 1, fy], [fx + 8, fy + 1]], 3.5, 3, sub); };
        leg(-1, -1); limb([[sx - 8, sy], [sx - 17, sy + 12], [sx - 12 + w * 5, sy + 23]], 5, 3.5, main); leg(1, 1);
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
        const a = A < 0 ? 0.5 + A * 2.6 : A > 0 ? -2.1 + A * 3.0 : 0.5 + br * 0.08, hand = [sx + 8 + Math.cos(a) * 22, sy + Math.sin(a) * 22];
        limb([[sx + 9, sy - 1], [(sx + 9 + hand[0]) / 2 + 3, (sy + hand[1]) / 2 + 5], hand], 6, 4, main);
        const wa = a - 0.9, at = (l, o = 0) => [hand[0] + Math.cos(wa) * l - Math.sin(wa) * o, hand[1] + Math.sin(wa) * l + Math.cos(wa) * o];
        if (wp === 'sword' || wp === 'great') { const k = wp === 'great' ? 1.35 : 1; poly([at(4, -4 * k), at(30 * k, -3 * k), at(38 * k), at(30 * k, 3 * k), at(4, 4 * k)], st === 'knight' ? '#4a2a7a' : '#d8dce8'); limb([at(3, -8), at(3, 8)], 2, 2, sub); line([at(7), at(32 * k)], LINE, 1.2); for (let r = 9; r < 28 * k; r += 6) dot(...at(r, -1.8), 0.9, ey); limb([at(-7), at(0)], 1.8, 1.8, '#5a3420'); dot(...at(-9), 2.4, '#ffe9a0'); }
        for (const q of [hand, [-9, 26], [9, 26]]) { dot(q[0], q[1], 3.6, LINE); dot(q[0], q[1], 2.5, sub); }
        if (wp === 'staff' || wp === 'spear') { limb([at(-18), at(32)], 2, 2, '#8a5a2b'); if (wp === 'staff') dot(...at(36), 6 + br, ey); else poly([at(30, -6), at(46), at(30, 6)], '#e8f4ff'); }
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
    const acts = {}, ST_BOSS = /necro|ningen|knight|gunman|keeper|machine|angel|devil|fusion|kraken/;
    const AURA = { ningen: '#ffcf6a', gunman: '#ff7a40', keeper: '#ffe680', machine: '#7fd8ff', angel: '#ffffff', devil: '#ff3050', kraken: '#60d0e0' };
    const HUMAN = [['devil', /悪魔 ザーク/], ['angel', /天使 ヴェルス|天使兵/], ['fusion', /ヴェルスザーク/], ['goblin', /ゴブリン|ホブ/], ['orc', /オーク|トロール/], ['bone', /骸骨/], ['undead', /ゾンビ|ミイラ|亡者/], ['soldier', /戦士|騎士|石像兵|機械兵|近衛|裂け目の兵|星屑の兵/]];
    const RULES = [['serpent', /蛇|ヨルムン|サンドワーム|歪みの虫/], ['scorpion', /サソリ/], ['spider', /蜘蛛/], ['slime', /スライム/], ['flyer', /コウモリ|嵐の鷲|ガルーダ/]];
    const styleOf = n => (HUMAN.find(r => r[1].test(n || '')) || [])[0];
    const kindOf = n => /インクリーズ|増殖|ワールドワーム/.test(n || '') ? null : (RULES.find(r => r[1].test(n || '')) || [])[0] || (styleOf(n) ? 'human' : null);
    function draw(ctx, e, o) {
        const now = performance.now() / 1000; let S = states.get(e.id);
        if (!S || now - S.seen > 1) states.set(e.id, S = { x: e.x, y: e.y, ph: ((parseInt(e.id) || 0) % 7) / 7, seen: now, t0: now });
        const d = Math.hypot(e.x - S.x, e.y - S.y); if (d < 100) S.ph = (S.ph + d / (e.r * 2.2)) % 1;
        if (S.move !== o.move) { S.move = o.move; S.t0 = now; }
        S.x = e.x; S.y = e.y; S.seen = now;
        let A = o.ma === 1 ? -o.p : o.ma === 2 ? o.p : o.ma === 3 ? 1 - o.p : 0;      // -1:ため 〜 +1:攻撃
        const poked = acts[o.key]; if (poked && now - poked < 1.4) { const t = now - poked; A = t < 0.45 ? -t / 0.45 : Math.max(0, 1 - (t - 0.45) / 0.9); }
        if (o.move) { const t = now - S.t0; A = t < 0.7 ? -t / 0.7 : Math.max(0, 1 - (t - 0.7) / 0.8); }
        const k = o.kind || kindOf(e.def.name), sc = k === 'scorpion';
        const R = 0.5, W = W0 * R, H = H0 * R;
        if (cv.width !== W) { cv.width = W; cv.height = H; }
        g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, W, H); g.setTransform(1.5 * R, 0, 0, 1.5 * R, 110 * R, 100 * R);
        KIND[sc ? 'spider' : k](o.color || '#8a4a9a', now, A, S.ph, k === 'human' ? o.key || styleOf(e.def.name) : sc);
        g.setTransform(1, 0, 0, 1, 0, 0);
        const im = g.getImageData(0, 0, W, H), a = im.data;
        for (let i = 0; i < a.length; i += 4) a[i + 3] = a[i + 3] > 70 ? 255 : 0;
        const src = a.slice(), edge = (x, y) => { if (x < 0 || y < 0 || x >= W || y >= H) return true; const j = (y * W + x) * 4; return !src[j + 3] || src[j] + src[j + 1] + src[j + 2] < 55; };
        for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
            const i = (y * W + x) * 4; if (!a[i + 3]) continue;
            if (o.flash) { a[i] = a[i + 1] = a[i + 2] = 255; continue; }
            if (edge(x, y)) continue;
            let m = 1.15 - 0.4 * Math.max(0, Math.min(1, (y / R - 60) / 90)), add = 0;
            if (edge(x - 1, y - 1)) { m *= 1.3; add = 38; } else if (edge(x + 1, y + 1)) m *= 0.55; else if (edge(x + 2, y + 2) && (x + y) % 2) m *= 0.7; else if ((x * 7 + y * 13) % 29 === 0) m *= 0.75;
            for (let c = 0; c < 3; c++) a[i + c] = src[i + c] * m + add;
        }
        if (window.SBPixelize) window.SBPixelize(a, W, H);
        g.putImageData(im, 0, 0);
        const s = e.r / 30, left = o.ma && o.ang != null ? Math.cos(o.ang) < 0 : o.left;
        ctx.save(); ctx.translate(e.x, e.y); ctx.scale(left ? -s : s, s); ctx.imageSmoothingEnabled = false;
        if (o.key && ST_BOSS.test(o.key)) for (let i = 0; i < 26; i++) { const u = (now * 0.6 + i * 0.618) % 1; ctx.globalAlpha = 1 - u; ctx.fillStyle = AURA[o.key] || '#c06aff'; ctx.fillRect(Math.sin(i * 7.3) * 42 + Math.sin(now * 3 + i) * 3, 30 - u * 85, 2.5, 4 * (1 - u) + 1); }
        ctx.globalAlpha = 1; ctx.drawImage(cv, -110 / 1.5, -100 / 1.5, W0 / 1.5, H0 / 1.5); ctx.restore();
    }
    // 大討伐戦の技が出たら、ボスに振りかぶって攻撃させる
    const poke = key => { const n = performance.now() / 1000; if (!acts[key] || n - acts[key] > 1.4) acts[key] = n; };
    window.CreatureRig = { draw, kindOf, poke };
})();
