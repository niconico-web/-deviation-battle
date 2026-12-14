// field-iso.js ― フィールド（つながった世界）の「斜め視点（ウルティマオンライン風）」と「丘・坂・高地・谷のある地形」
//
//  ・世界の座標(x, y)は今までどおり（サーバーの当たり判定・移動も変えない）。画面に出すときだけ、斜め45°から見下ろす形に変換する。
//      画面x = (dx - dy) × C      画面y = (dx + dy) × C ÷ 2 − (高さ − カメラの高さ) × ZS      （C = cos45°）
//  ・地形の高さは、座標だけで決まる関数（端末ごとに同じ）。地域ごとの高さ・色を、マスの境目でなだらかにつなぐ。
//  ・地面は、格子（TILE）の頂点の高さと色をチャンクごとに作ってキャッシュし、見えている範囲だけを奥から手前へ塗る。
//  ・木・岩・サボテンなどの飾りは、格子ごとの乱数で決まる（描くのは見えている範囲だけ）。
//
//  field.js が SBIso.init() で、世界のレイアウト（server/managers/FieldManager.js と同じ値）を渡す。
(function () {
    'use strict';
    const C = Math.SQRT1_2, ZS = 0.55, TILE = 48, CH = 16;      // 斜めの係数／高さの見た目の倍率／格子の大きさ／チャンク（格子16×16）
    const ISO = { C: C, ZS: ZS, TILE: TILE, sx: 0, sy: 0, camX: 0, camY: 0, camZ: 0, vw: 800, vh: 500, ready: false };
    let L = null, Z = [], SAFE = null, SAFES = [];

    // 地域ごとの地形：amp=起伏の大きさ(px)、base=低いところの色、hi=高いところの色、dune=砂丘、vall=谷の深さ、props=飾りの種類と多さ
    const ZP = [
        { amp: 90,  base: [72, 122, 62],  hi: [112, 162, 84],  vall: 0,   props: [['tree', 0.02], ['bush', 0.03]] },                       // 0 町
        { amp: 260, base: [107, 155, 58], hi: [155, 195, 92],  vall: 200, props: [['tree', 0.025], ['bush', 0.05], ['flower', 0.05]] },    // 1 草原
        { amp: 300, base: [38, 92, 62],   hi: [72, 132, 84],   vall: 220, props: [['tree', 0.22], ['bush', 0.06]] },                      // 2 森
        { amp: 340, base: [138, 115, 85], hi: [186, 165, 124], vall: 240, props: [['rock', 0.05], ['deadtree', 0.03]] },                  // 3 荒野
        { amp: 560, base: [110, 110, 116], hi: [236, 236, 242], vall: 260, props: [['rock', 0.1], ['pine', 0.06]] },                       // 4 岩山
        { amp: 90,  base: [60, 82, 58],   hi: [92, 112, 70],   vall: 0,   props: [['deadtree', 0.07], ['bush', 0.05]] },                  // 5 沼
        { amp: 420, base: [201, 161, 90], hi: [238, 208, 134], vall: 150, dune: 1, props: [['cactus', 0.04], ['rock', 0.025]] },           // 6 砂漠
        { amp: 380, base: [167, 216, 232], hi: [246, 252, 255], vall: 200, props: [['crystal', 0.05], ['pine', 0.04]] },                   // 7 氷
        { amp: 520, base: [105, 85, 110], hi: [176, 134, 122], vall: 420, props: [['rock', 0.09]] },                                       // 8 峡谷
        { amp: 600, base: [100, 45, 35],  hi: [196, 84, 42],   vall: 240, props: [['lava', 0.045], ['rock', 0.07]] },                     // 9 火山
        { amp: 200, base: [30, 90, 130],  hi: [124, 176, 196], vall: 120, props: [['rock', 0.04], ['crystal', 0.02]] },                    // 10 海岸
        { amp: 350, base: [80, 80, 65],   hi: [134, 128, 102], vall: 200, props: [['pillar', 0.05], ['rock', 0.04]] },                     // 11 廃墟
        { amp: 260, base: [50, 50, 66],   hi: [92, 92, 112],   vall: 160, props: [['tomb', 0.07], ['deadtree', 0.04]] },                   // 12 墓地
        { amp: 450, base: [90, 75, 130],  hi: [192, 172, 232], vall: 200, props: [['crystal', 0.06]] },                                    // 13 天空城
        { amp: 350, base: [70, 35, 60],   hi: [122, 72, 102],  vall: 160, props: [['spike', 0.06], ['tomb', 0.03]] },                      // 14 廃教会
        { amp: 500, base: [35, 18, 60],   hi: [104, 52, 144],  vall: 260, props: [['crystal', 0.06], ['spike', 0.04]] }                    // 15 深淵
    ];

    // ---------- 乱数・ノイズ ----------
    function hash2(i, j) { let h = (Math.imul(i, 374761393) ^ Math.imul(j, 668265263) ^ 0x2f1b3) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; }
    function vnoise(x, y) {
        const i = Math.floor(x), j = Math.floor(y), fx = x - i, fy = y - j, u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy);
        const a = hash2(i, j), b = hash2(i + 1, j), c = hash2(i, j + 1), d = hash2(i + 1, j + 1);
        return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
    }
    const sstep = (t) => t <= 0 ? 0 : (t >= 1 ? 1 : t * t * (3 - 2 * t));

    // ---------- マスの並び（蛇行する順番）と、地域どうしのなだらかな混ぜ合わせ ----------
    function zoneOfCell(col, row) { col = Math.max(0, Math.min(L.COLS - 1, col)); row = Math.max(0, Math.min(L.ROWS - 1, row)); return row * L.COLS + (row % 2 === 0 ? col : L.COLS - 1 - col); }
    const BW = 0.2;      // マスの境目の混ぜ合わせの幅（マスの大きさに対する割合の半分）。広いほどなだらか
    const W4 = { z: [0, 0, 0, 0], w: [0, 0, 0, 0] };
    function blendWeights(x, y) {
        const cx = x / L.CELL_W - 0.5, cy = y / L.CELL_H - 0.5, i0 = Math.floor(cx), j0 = Math.floor(cy), fx = cx - i0, fy = cy - j0;
        const tx = sstep((fx - 0.5 + BW) / (2 * BW)), ty = sstep((fy - 0.5 + BW) / (2 * BW));
        W4.z[0] = zoneOfCell(i0, j0); W4.z[1] = zoneOfCell(i0 + 1, j0); W4.z[2] = zoneOfCell(i0, j0 + 1); W4.z[3] = zoneOfCell(i0 + 1, j0 + 1);
        W4.w[0] = (1 - tx) * (1 - ty); W4.w[1] = tx * (1 - ty); W4.w[2] = (1 - tx) * ty; W4.w[3] = tx * ty;
        return W4;
    }

    // ---------- 地形：ある地点の高さと色 ----------
    const out = { h: 0, r: 0, g: 0, b: 0, zone: 0 };
    function sample(x, y) {
        const B = blendWeights(x, y);
        let amp = 0, vall = 0, dune = 0, r0 = 0, g0 = 0, b0 = 0, r1 = 0, g1 = 0, b1 = 0, best = -1, bz = 0;
        for (let k = 0; k < 4; k++) {
            const w = B.w[k], p = ZP[B.z[k]]; if (w <= 0) continue;
            amp += p.amp * w; vall += p.vall * w; dune += (p.dune ? 1 : 0) * w;
            r0 += p.base[0] * w; g0 += p.base[1] * w; b0 += p.base[2] * w; r1 += p.hi[0] * w; g1 += p.hi[1] * w; b1 += p.hi[2] * w;
            if (w > best) { best = w; bz = B.z[k]; }
        }
        const n = vnoise(x / 1900, y / 1900) * 0.58 + vnoise(x / 760 + 31, y / 760 + 17) * 0.28 + vnoise(x / 280 + 7, y / 280 + 91) * 0.14;      // 0〜1：大きな丘＋小さな起伏
        let h = amp * (n - 0.5) * 2;
        if (dune > 0.01) h += dune * 70 * Math.sin((x * 0.0042 + y * 0.0021) + n * 5);      // 砂丘のうねり
        // 谷：細長くつながった谷（ノイズの等高線）。深さは地域ごと
        const vn = Math.abs(vnoise(x / 3300 + 50, y / 3300 + 80) - 0.5);
        if (vall > 0) h -= vall * 0.75 * (1 - sstep(vn / 0.12)) * (0.6 + 0.4 * sstep(n * 1.6));
        // 平らにする：町の安全地帯・ダンジョン・ボスの巣のまわり（建物や壁が斜めにならないように）
        let flat = 0;
        for (let k = 0; k < SAFES.length; k++) { const S2 = SAFES[k], dx = Math.max(S2.x - x, 0, x - (S2.x + S2.w)), dy = Math.max(S2.y - y, 0, y - (S2.y + S2.h)); flat = Math.max(flat, 1 - sstep(Math.hypot(dx, dy) / 700)); }      // 町のまわりは平ら
        { const cx0 = Math.floor(x / L.CELL_W) * L.CELL_W, cy0 = Math.floor(y / L.CELL_H) * L.CELL_H, d = L.DUN, lx = x - cx0, ly = y - cy0;
          const ddx = Math.max(d.x - lx, 0, lx - (d.x + d.w)), ddy = Math.max(d.y - ly, 0, ly - (d.y + d.h)); flat = Math.max(flat, 1 - sstep(Math.hypot(ddx, ddy) / 520));
          flat = Math.max(flat, 1 - sstep(Math.hypot(lx - L.LAIR.x, ly - L.LAIR.y) / 560)); flat = Math.max(flat, 1 - sstep(Math.hypot(lx - (d.x - 300), ly - (d.y + d.h / 2)) / 260)); }      // ダンジョン入口のまわりも平ら
        h *= (1 - flat * 0.97);
        // 色：低いところは base、高いところは hi（高さの割合で混ぜる）。細かい色むらも少し
        const t = Math.max(0, Math.min(1, (h / (amp || 1)) * 0.5 + 0.5)), v = 0.92 + vnoise(x / 90, y / 90) * 0.16;
        out.h = h; out.zone = bz;
        out.r = (r0 + (r1 - r0) * t) * v; out.g = (g0 + (g1 - g0) * t) * v; out.b = (b0 + (b1 - b0) * t) * v;
        return out;
    }

    // ---------- 頂点のキャッシュ（チャンクごと） ----------
    const cache = new Map();
    function chunk(ci, cj) {
        const key = cj * 8192 + ci; let c = cache.get(key);
        if (c) return c;
        if (cache.size > 360) { let n = 0; for (const k of cache.keys()) { cache.delete(k); if (++n > 180) break; } }
        const N = CH + 1; c = { h: new Float32Array(N * N), col: new Uint8Array(N * N * 3) };
        for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
            const o = sample((ci * CH + i) * TILE, (cj * CH + j) * TILE), idx = j * N + i;
            c.h[idx] = o.h; c.col[idx * 3] = o.r > 255 ? 255 : o.r; c.col[idx * 3 + 1] = o.g > 255 ? 255 : o.g; c.col[idx * 3 + 2] = o.b > 255 ? 255 : o.b;
        }
        cache.set(key, c); return c;
    }
    function vh(i, j) { const ci = Math.floor(i / CH), cj = Math.floor(j / CH), c = chunk(ci, cj); return c.h[(j - cj * CH) * (CH + 1) + (i - ci * CH)]; }
    function vcol(i, j, k) { const ci = Math.floor(i / CH), cj = Math.floor(j / CH), c = chunk(ci, cj); return c.col[((j - cj * CH) * (CH + 1) + (i - ci * CH)) * 3 + k]; }
    // 任意の地点の高さ（格子の頂点から補間。地面の見た目と同じなので、キャラが浮いたり埋まったりしない）
    function zAt(x, y) {
        if (!L) return 0;
        x = Math.max(0, Math.min(L.W - 1, x)); y = Math.max(0, Math.min(L.H - 1, y));
        const gx = x / TILE, gy = y / TILE, i = Math.floor(gx), j = Math.floor(gy), fx = gx - i, fy = gy - j;
        const a = vh(i, j), b = vh(i + 1, j), c = vh(i, j + 1), d = vh(i + 1, j + 1);
        return a + (b - a) * fx + (c - a) * fy + (a - b - c + d) * fx * fy;
    }

    // ---------- カメラ・座標変換 ----------
    function begin(cx, cy, vw, vh_, dt) {
        ISO.camX = cx; ISO.camY = cy; ISO.vw = vw; ISO.vh = vh_;
        const tz = zAt(cx, cy);
        ISO.camZ = (dt == null || Math.abs(tz - ISO.camZ) > 900) ? tz : ISO.camZ + (tz - ISO.camZ) * Math.min(1, dt * 5);      // 坂を上り下りしても、画面がガクッと動かない
    }
    // 世界(x,y,z) → 画面。結果は ISO.sx / ISO.sy に入る（新しい配列を作らない）
    function proj(x, y, z) {
        const dx = x - ISO.camX, dy = y - ISO.camY;
        ISO.sx = ISO.vw / 2 + (dx - dy) * C;
        ISO.sy = ISO.vh / 2 + (dx + dy) * C * 0.5 - ((z == null ? zAt(x, y) : z) - ISO.camZ) * ZS;
    }
    // 画面 → 世界（地面の上の点。高さが変わるので数回やり直す）
    function unproj(sx, sy) {
        let z = ISO.camZ, x = ISO.camX, y = ISO.camY;
        for (let k = 0; k < 4; k++) {
            const a = (sx - ISO.vw / 2) / C, b = (sy - ISO.vh / 2 + (z - ISO.camZ) * ZS) / (C * 0.5);
            x = ISO.camX + (a + b) / 2; y = ISO.camY + (b - a) / 2; z = zAt(x, y);
        }
        return { x: x, y: y };
    }
    // 画面の方向（右・下が正）→ 世界の方向（正規化）。WASD・スティックの向きを、見えている向きに合わせる
    function screenDirToWorld(sdx, sdy) {
        const a = sdx / C, b = sdy / (C * 0.5), dx = (a + b) / 2, dy = (b - a) / 2, l = Math.hypot(dx, dy) || 1;
        return { x: dx / l, y: dy / l };
    }
    // 世界の向き(ラジアン)の矢印が、画面でどう見えるか（敵の向き・弾の向きの描画用）
    function worldAngleToScreen(a) { const dx = Math.cos(a), dy = Math.sin(a); return Math.atan2((dx + dy) * C * 0.5, (dx - dy) * C); }
    // 地面の形（扇形・円・直線）を描くための変換：このあと、世界の座標の長さのまま描ける
    function groundBegin(ctx, x, y) { proj(x, y, null); ctx.save(); ctx.translate(ISO.sx, ISO.sy); ctx.transform(C, C * 0.5, -C, C * 0.5, 0, 0); }
    function groundEnd(ctx) { ctx.restore(); }
    // 坂：登りは遅く、下りは少し速い（moveDir は世界の向き）
    function slopeSpeed(x, y, dx, dy) {
        const e = 24, up = zAt(x + dx * e, y + dy * e) - zAt(x, y), s = up / e;      // 上り(+) 下り(−) の傾き
        return Math.max(0.55, Math.min(1.12, 1 - s * 0.45));
    }

    // ---------- 地面を描く ----------
    //  地形は動かないので、8×8格子ごとに「画面に斜めに出したときの絵」を一度だけ作って（オフスクリーンのcanvas）、毎フレームはそれを貼るだけにする。
    //  斜め投影は平行移動しても形が変わらないので、カメラが動いても作り直しは要らない。見えなくなった塊は古い順に捨てる。
    const RC = 8, RPX = RC * TILE;
    const rchunks = new Map(); let rtick = 0, rlimit = 80;
    function buildRChunk(rx, ry) {
        const n = RC + 1, gx0 = rx * RC, gy0 = ry * RC, xs = new Float32Array(n * n), ys = new Float32Array(n * n);
        let minx = 1e9, maxx = -1e9, miny = 1e9, maxy = -1e9;
        for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
            const wx = i * TILE, wy = j * TILE, z = vh(gx0 + i, gy0 + j), k = j * n + i;
            xs[k] = (wx - wy) * C; ys[k] = (wx + wy) * C * 0.5 - z * ZS;
            if (xs[k] < minx) minx = xs[k]; if (xs[k] > maxx) maxx = xs[k]; if (ys[k] < miny) miny = ys[k]; if (ys[k] > maxy) maxy = ys[k];
        }
        const ox = Math.floor(minx) - 2, oy = Math.floor(miny) - 2, w = Math.ceil(maxx) - ox + 3, h = Math.ceil(maxy) - oy + 3;
        const cv = document.createElement('canvas'); cv.width = w; cv.height = h; const g = cv.getContext('2d'); g.lineWidth = 1.5; g.lineJoin = 'round';
        for (let d = 0; d <= (RC - 1) * 2; d++) {
            for (let i = Math.max(0, d - (RC - 1)); i <= Math.min(RC - 1, d); i++) {
                const j = d - i, a = j * n + i, b = a + 1, c = a + n, e = c + 1, gi = gx0 + i, gj = gy0 + j;
                const hA = vh(gi, gj), hB = vh(gi + 1, gj), hC = vh(gi, gj + 1), hE = vh(gi + 1, gj + 1);
                const dzdx = ((hB + hE) - (hA + hC)) / (2 * TILE), dzdy = ((hC + hE) - (hA + hB)) / (2 * TILE);
                let sh = 1 + 0.62 * dzdx - 0.16 * Math.abs(dzdy); sh = sh < 0.55 ? 0.55 : (sh > 1.38 ? 1.38 : sh);      // 左上から光が当たる：-x向きの面が明るい
                const r = (vcol(gi, gj, 0) + vcol(gi + 1, gj, 0) + vcol(gi, gj + 1, 0) + vcol(gi + 1, gj + 1, 0)) * 0.25 * sh,
                      gg = (vcol(gi, gj, 1) + vcol(gi + 1, gj, 1) + vcol(gi, gj + 1, 1) + vcol(gi + 1, gj + 1, 1)) * 0.25 * sh,
                      bl = (vcol(gi, gj, 2) + vcol(gi + 1, gj, 2) + vcol(gi, gj + 1, 2) + vcol(gi + 1, gj + 1, 2)) * 0.25 * sh;
                const col = 'rgb(' + (r > 255 ? 255 : r | 0) + ',' + (gg > 255 ? 255 : gg | 0) + ',' + (bl > 255 ? 255 : bl | 0) + ')';
                g.fillStyle = col; g.strokeStyle = col;      // 隣の塊との継ぎ目が出ないよう、縁を少し太らせる
                g.beginPath(); g.moveTo(xs[a] - ox, ys[a] - oy); g.lineTo(xs[b] - ox, ys[b] - oy); g.lineTo(xs[e] - ox, ys[e] - oy); g.lineTo(xs[c] - ox, ys[c] - oy); g.closePath(); g.fill(); g.stroke();
            }
        }
        // 飾り：この塊の中だけ（一度だけ決める）
        const props = []; for (let j = 0; j < RC; j++) for (let i = 0; i < RC; i++) addProps(props, gx0 + i, gy0 + j);
        return { cv: cv, ox: ox, oy: oy, w: w, h: h, props: props, used: 0 };
    }
    function getRChunk(rx, ry) {
        const key = ry * 8192 + rx; let c = rchunks.get(key);
        if (!c) {
            while (rchunks.size >= rlimit) { let oldK = null, oldU = 1e18; rchunks.forEach((v, k) => { if (v.used < oldU) { oldU = v.used; oldK = k; } }); if (oldK == null) break; rchunks.delete(oldK); }
            c = buildRChunk(rx, ry); rchunks.set(key, c);
        }
        c.used = ++rtick; return c;
    }
    //  地面は画面より少し大きい1枚の絵（layer）にまとめておく。毎フレームはそれを1回貼るだけで、
    //  端まで歩いたら絵をずらして、新しく見える帯だけを描き足す（塊を毎フレーム何十枚も重ねると重いため）。
    //  座標は「カメラの位置を引く前の投影座標」。地面はカメラが動いても平行移動するだけなので、これで使い回せる。
    const GM = 160;      // 画面の外に持っておく余白
    let layer = null;
    const mkLayer = (w, h) => { const cv = document.createElement('canvas'); cv.width = w; cv.height = h; return { cv: cv, g: cv.getContext('2d', { alpha: false }) }; };
    // 投影座標の四角にかかりそうな塊を、奥から手前の順に呼び出す（高さぶんの余裕は 460）
    function eachChunk(x0, y0, x1, y1, fn) {
        const maxR = Math.ceil(L.W / RPX) - 1, maxRy = Math.ceil(L.H / RPX) - 1, half = RPX * C;
        const u0 = x0 / C, u1 = x1 / C, v0 = (y0 - half - 460) / (C * 0.5), v1 = (y1 + 460) / (C * 0.5);
        const r0x = Math.max(0, Math.floor((u0 + v0) / 2 / RPX) - 1), r1x = Math.min(maxR, Math.floor((u1 + v1) / 2 / RPX) + 1);
        const r0y = Math.max(0, Math.floor((v0 - u1) / 2 / RPX) - 1), r1y = Math.min(maxRy, Math.floor((v1 - u0) / 2 / RPX) + 1);
        for (let d = r0x + r0y; d <= r1x + r1y; d++) {
            for (let rx = Math.max(r0x, d - r1y); rx <= Math.min(r1x, d - r0y); rx++) {
                const ry = d - rx, ox = (rx - ry) * half, oy = (rx + ry) * half * 0.5;
                if (ox + half < x0 || ox - half > x1 || oy + half + 460 < y0 || oy - 460 > y1) continue;
                fn(rx, ry, ox, oy);
            }
        }
    }
    function paint(x, y, w, h) {
        const g = layer.g;
        g.save(); g.beginPath(); g.rect(x - layer.x, y - layer.y, w, h); g.clip();
        g.fillStyle = '#05070a'; g.fillRect(x - layer.x, y - layer.y, w, h);
        eachChunk(x, y, x + w, y + h, (rx, ry, ox, oy) => {
            const ch = getRChunk(rx, ry), sx = Math.round(ox + ch.ox), sy = Math.round(oy + ch.oy);
            if (sx > x + w || sx + ch.w < x || sy > y + h || sy + ch.h < y) return;
            g.drawImage(ch.cv, sx - layer.x, sy - layer.y);
        });
        g.restore();
    }
    function drawGround(ctx, props) {
        if (!L) return;
        const vw = Math.ceil(ISO.vw), vh_ = Math.ceil(ISO.vh), w = vw + GM * 2, h = vh_ + GM * 2;
        // 画面の左上が、投影座標のどこにあたるか
        const vx = -Math.round(ISO.vw / 2 - (ISO.camX - ISO.camY) * C), vy = -Math.round(ISO.vh / 2 - (ISO.camX + ISO.camY) * C * 0.5 + ISO.camZ * ZS);
        rlimit = Math.min(220, Math.max(80, Math.ceil((w + 600) * (h + 1200) / (RPX * RPX * 0.5)) + 30));

        const full = !layer || layer.w !== w || layer.h !== h || Math.abs(vx - GM - layer.x) >= w / 2 || Math.abs(vy - GM - layer.y) >= h / 2;
        if (full) {
            if (!layer || layer.w !== w || layer.h !== h) layer = Object.assign(mkLayer(w, h), { w: w, h: h, spare: mkLayer(w, h) });
            layer.x = vx - GM; layer.y = vy - GM;
            paint(layer.x, layer.y, w, h);
        } else if (vx < layer.x || vy < layer.y || vx + vw > layer.x + w || vy + vh_ > layer.y + h) {
            const nx = vx - GM, ny = vy - GM, dx = nx - layer.x, dy = ny - layer.y, ox = layer.x, oy = layer.y, t = layer.spare;
            t.g.drawImage(layer.cv, -dx, -dy);
            layer.spare = { cv: layer.cv, g: layer.g }; layer.cv = t.cv; layer.g = t.g; layer.x = nx; layer.y = ny;
            if (dx > 0) paint(ox + w, ny, dx, h); else if (dx < 0) paint(nx, ny, -dx, h);
            if (dy > 0) paint(nx, oy + h, w, dy); else if (dy < 0) paint(nx, ny, w, -dy);
        }
        ctx.drawImage(layer.cv, vx - layer.x, vy - layer.y, vw, vh_, 0, 0, vw, vh_);

        // 飾りは画面にかかる塊のぶんを渡す。少し先の塊は、1フレームに1個ずつ前もって作っておく
        let built = 0;
        eachChunk(vx - GM - 250, vy - GM - 250, vx + vw + GM + 250, vy + vh_ + GM + 250, (rx, ry, ox, oy) => {
            if (!rchunks.has(ry * 8192 + rx)) { if (built) return; built++; }
            const ch = getRChunk(rx, ry), sx = ox + ch.ox - vx, sy = oy + ch.oy - vy;
            if (!props || sx > vw || sx + ch.w < 0 || sy > vh_ || sy + ch.h < 0) return;
            for (let i = 0; i < ch.props.length; i++) props.push(ch.props[i]);
        });
    }
    function unprojFlat(sx, sy) { const a = (sx - ISO.vw / 2) / C, b = (sy - ISO.vh / 2) / (C * 0.5); return { x: ISO.camX + (a + b) / 2, y: ISO.camY + (b - a) / 2 }; }

    // ---------- 飾り（木・岩・サボテン…）：格子ごとの乱数で決まる。キャラと同じく、奥から手前の順に描く ----------
    const BLOCK = 130;
    function addProps(list, gi, gj) {
        const hsh = hash2(gi * 7 + 3, gj * 13 + 5); if (hsh > 0.3) return;
        const x = (gi + hash2(gi, gj + 77)) * TILE, y = (gj + hash2(gi + 91, gj)) * TILE;
        for (let k = 0; k < SAFES.length; k++) { const S2 = SAFES[k]; if (x > S2.x - 60 && x < S2.x + S2.w + 60 && y > S2.y - 60 && y < S2.y + S2.h + 60) return; }
        const cx0 = Math.floor(x / L.CELL_W) * L.CELL_W, cy0 = Math.floor(y / L.CELL_H) * L.CELL_H, lx = x - cx0, ly = y - cy0, d = L.DUN;
        if (lx > d.x - 140 && lx < d.x + d.w + 140 && ly > d.y - 140 && ly < d.y + d.h + 140) return;
        if (Math.hypot(lx - L.LAIR.x, ly - L.LAIR.y) < 240) return;
        if (Math.hypot(lx - (d.x - 300), ly - (d.y + d.h / 2)) < 200) return;
        const zone = zoneOfCell(Math.floor(x / L.CELL_W), Math.floor(y / L.CELL_H)), P = ZP[zone].props, r = hsh / 0.3;
        let acc = 0; for (let k = 0; k < P.length; k++) { acc += P[k][1] * 3.4; if (r < acc) { list.push({ kind: P[k][0], x: x, y: y, depth: x + y, s: 0.8 + hash2(gi + 5, gj + 9) * 0.6, zone: zone }); return; } }
    }
    //  毎フレーム図形を描くと数百個で重くなるので、種類・大きさごとに一度だけ絵にして使い回す
    const PW = 96, PH = 112, PX = 48, PY = 92, PK = 2, sprites = new Map();      // 絵の大きさ／足もとの位置／きめ細かさ
    function propSprite(p) {
        const s = Math.round(p.s * 5) / 5, key = p.kind + '|' + p.zone + '|' + s;
        let cv = sprites.get(key);
        if (!cv) {
            cv = document.createElement('canvas'); cv.width = PW * PK; cv.height = PH * PK;
            const g = cv.getContext('2d'); g.scale(PK, PK); g.translate(PX, PY); paintProp(g, p.kind, p.zone, s);
            sprites.set(key, cv);
        }
        return cv;
    }
    function drawProp(ctx, p) {
        if (p.z === undefined) p.z = zAt(p.x, p.y);      // 地形は動かないので高さは一度だけ
        proj(p.x, p.y, p.z); const x = ISO.sx, y = ISO.sy;
        if (x < -PX || x > ISO.vw + PX || y < -(PH - PY) || y > ISO.vh + PY) return;
        ctx.drawImage(propSprite(p), Math.round(x) - PX, Math.round(y) - PY, PW, PH);
    }
    function paintProp(ctx, k, zone, s) {
        const p = { zone: zone };
        const sh = () => { ctx.fillStyle = 'rgba(0,0,0,0.25)'; ctx.beginPath(); ctx.ellipse(0, 0, 14 * s, 5 * s, 0, 0, 6.2832); ctx.fill(); };
        if (k === 'tree') { sh(); ctx.fillStyle = '#5b3a22'; ctx.fillRect(-3 * s, -22 * s, 6 * s, 22 * s); ctx.fillStyle = '#2e7d32'; ctx.beginPath(); ctx.arc(0, -34 * s, 17 * s, 0, 6.2832); ctx.fill(); ctx.fillStyle = '#43a047'; ctx.beginPath(); ctx.arc(-5 * s, -38 * s, 10 * s, 0, 6.2832); ctx.fill(); }
        else if (k === 'pine') { sh(); ctx.fillStyle = '#4e342e'; ctx.fillRect(-2.5 * s, -14 * s, 5 * s, 14 * s); const col = p.zone === 7 ? ['#cfe8f2', '#e8f6fb'] : ['#1b5e20', '#2e7d32']; for (let i = 0; i < 3; i++) { ctx.fillStyle = col[i % 2]; ctx.beginPath(); ctx.moveTo(0, (-46 + i * 11) * s); ctx.lineTo(-(13 - i * 1) * s, (-20 + i * 9) * s); ctx.lineTo((13 - i * 1) * s, (-20 + i * 9) * s); ctx.closePath(); ctx.fill(); } }
        else if (k === 'bush') { sh(); ctx.fillStyle = '#388e3c'; ctx.beginPath(); ctx.ellipse(0, -8 * s, 12 * s, 9 * s, 0, 0, 6.2832); ctx.fill(); ctx.fillStyle = '#66bb6a'; ctx.beginPath(); ctx.ellipse(-3 * s, -11 * s, 6 * s, 5 * s, 0, 0, 6.2832); ctx.fill(); }
        else if (k === 'flower') { ctx.fillStyle = '#f8bbd0'; ctx.beginPath(); ctx.arc(0, -4 * s, 3 * s, 0, 6.2832); ctx.fill(); ctx.fillStyle = '#ffee58'; ctx.beginPath(); ctx.arc(7 * s, -2 * s, 2.5 * s, 0, 6.2832); ctx.fill(); }
        else if (k === 'deadtree') { sh(); ctx.strokeStyle = '#4a3b30'; ctx.lineWidth = 4 * s; ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0, -30 * s); ctx.moveTo(0, -20 * s); ctx.lineTo(-12 * s, -34 * s); ctx.moveTo(0, -26 * s); ctx.lineTo(10 * s, -40 * s); ctx.stroke(); }
        else if (k === 'cactus') { sh(); ctx.fillStyle = '#2e8b57'; ctx.fillRect(-4 * s, -34 * s, 8 * s, 34 * s); ctx.fillRect(-14 * s, -24 * s, 6 * s, 4 * s); ctx.fillRect(-14 * s, -30 * s, 4 * s, 10 * s); ctx.fillRect(8 * s, -20 * s, 8 * s, 4 * s); ctx.fillRect(12 * s, -28 * s, 4 * s, 12 * s); }
        else if (k === 'rock') { sh(); const c1 = p.zone === 9 ? ['#3b2a2a', '#5a3a36'] : (p.zone === 4 ? ['#8a8a92', '#b4b4be'] : ['#7d7468', '#a39a8c']); ctx.fillStyle = c1[0]; ctx.beginPath(); ctx.moveTo(-14 * s, 0); ctx.lineTo(-9 * s, -16 * s); ctx.lineTo(4 * s, -20 * s); ctx.lineTo(15 * s, -6 * s); ctx.lineTo(12 * s, 0); ctx.closePath(); ctx.fill(); ctx.fillStyle = c1[1]; ctx.beginPath(); ctx.moveTo(-9 * s, -16 * s); ctx.lineTo(4 * s, -20 * s); ctx.lineTo(0, -8 * s); ctx.closePath(); ctx.fill(); }
        else if (k === 'lava') { ctx.fillStyle = 'rgba(255,90,20,0.9)'; ctx.beginPath(); ctx.ellipse(0, -2, 20 * s, 8 * s, 0, 0, 6.2832); ctx.fill(); ctx.fillStyle = 'rgba(255,200,60,0.9)'; ctx.beginPath(); ctx.ellipse(0, -2, 10 * s, 4 * s, 0, 0, 6.2832); ctx.fill(); }
        else if (k === 'crystal') { sh(); const c2 = p.zone === 7 ? '#b6ecff' : (p.zone === 15 ? '#b266ff' : '#c8a8ff'); ctx.fillStyle = c2; ctx.beginPath(); ctx.moveTo(0, -36 * s); ctx.lineTo(-8 * s, -10 * s); ctx.lineTo(0, 0); ctx.lineTo(8 * s, -10 * s); ctx.closePath(); ctx.fill(); ctx.fillStyle = 'rgba(255,255,255,0.5)'; ctx.beginPath(); ctx.moveTo(0, -36 * s); ctx.lineTo(-8 * s, -10 * s); ctx.lineTo(-1 * s, -12 * s); ctx.closePath(); ctx.fill(); }
        else if (k === 'pillar') { sh(); ctx.fillStyle = '#9b9684'; ctx.fillRect(-7 * s, -38 * s, 14 * s, 38 * s); ctx.fillStyle = '#b5b09c'; ctx.fillRect(-9 * s, -42 * s, 18 * s, 6 * s); ctx.fillStyle = 'rgba(0,0,0,0.18)'; ctx.fillRect(2 * s, -38 * s, 5 * s, 38 * s); }
        else if (k === 'tomb') { sh(); ctx.fillStyle = '#8d8d99'; ctx.beginPath(); ctx.moveTo(-9 * s, 0); ctx.lineTo(-9 * s, -20 * s); ctx.arc(0, -20 * s, 9 * s, Math.PI, 0); ctx.lineTo(9 * s, 0); ctx.closePath(); ctx.fill(); ctx.fillStyle = '#6e6e7c'; ctx.fillRect(-1.5 * s, -24 * s, 3 * s, 12 * s); ctx.fillRect(-5 * s, -20 * s, 10 * s, 3 * s); }
        else if (k === 'spike') { sh(); ctx.fillStyle = '#2a1020'; ctx.beginPath(); ctx.moveTo(-6 * s, 0); ctx.lineTo(0, -40 * s); ctx.lineTo(6 * s, 0); ctx.closePath(); ctx.fill(); ctx.fillStyle = '#8e2b5e'; ctx.beginPath(); ctx.moveTo(0, -40 * s); ctx.lineTo(6 * s, 0); ctx.lineTo(1 * s, -6 * s); ctx.closePath(); ctx.fill(); }
    }

    // 平らな四角（ダンジョンの床・壁の足元）を、高さの違う頂点で塗るのではなく、中心の高さに合わせた平面として描く
    function box(ctx, x, y, w, h, hgt, top, left, right) {
        const z = zAt(x + w / 2, y + h / 2);
        const P = (px, py, pz) => { proj(px, py, z + pz); return [ISO.sx, ISO.sy]; };
        const a = P(x, y, hgt), b = P(x + w, y, hgt), c = P(x + w, y + h, hgt), d = P(x, y + h, hgt), a0 = P(x, y, 0), d0 = P(x, y + h, 0), c0 = P(x + w, y + h, 0);
        ctx.fillStyle = left; ctx.beginPath(); ctx.moveTo(d[0], d[1]); ctx.lineTo(c[0], c[1]); ctx.lineTo(c0[0], c0[1]); ctx.lineTo(d0[0], d0[1]); ctx.closePath(); ctx.fill();      // 手前左の面
        ctx.fillStyle = right; ctx.beginPath(); ctx.moveTo(b[0], b[1]); ctx.lineTo(c[0], c[1]); ctx.lineTo(c0[0], c0[1]); ctx.lineTo(P(x + w, y, 0)[0], P(x + w, y, 0)[1]); ctx.closePath(); ctx.fill();      // 手前右の面
        ctx.fillStyle = top; ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); ctx.lineTo(c[0], c[1]); ctx.lineTo(d[0], d[1]); ctx.closePath(); ctx.fill();
        void a0;
    }

    function init(layout, zones, safe) { L = layout; Z = zones; SAFES = Array.isArray(safe) ? safe : (safe ? [safe] : []); SAFE = SAFES[0] || null; ISO.ready = true; cache.clear(); rchunks.clear(); layer = null; }

    window.SBIso = Object.assign(ISO, { init: init, begin: begin, proj: proj, unproj: unproj, zAt: zAt, screenDirToWorld: screenDirToWorld, worldAngleToScreen: worldAngleToScreen, groundBegin: groundBegin, groundEnd: groundEnd, slopeSpeed: slopeSpeed, drawGround: drawGround, drawProp: drawProp, box: box, sample: sample });
})();
