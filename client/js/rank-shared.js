// client/js/rank-shared.js
// ============================================
// ランク戦（索敵から始まる対人戦）の、サーバーとブラウザで共通のルール。
//   ・街マップの生成（同じ seed なら必ず同じ街。半分を作って点対称にコピーするので、どちらの陣営にも有利不利がない）
//   ・壁との当たり判定、視線が通るかの判定
//   ・役割（攻撃手・射手・銃手・狙撃手）と装備（ガジェット）の数値
// サーバーが「正」、ブラウザは予測と描画のために同じ式を使う。
// ============================================
(function (root, factory) {
    if (typeof module === "object" && module.exports) module.exports = factory();
    else root.SBRankShared = factory();
})(typeof self !== "undefined" ? self : this, function () {
    "use strict";

    const PR = 15;                    // プレイヤーの半径
    const CELL = 420, ROAD = 110;     // 街の1区画の大きさ、道の幅

    // ---- 役割（ポジション）。数値は全員共通（ランク戦は装備の強さで差が付かない）----
    //  「攻撃を多く、1発は軽く」：どの役割も、攻撃の間隔を短く・1発の威力を低くしてある（1秒あたりの威力は前とほぼ同じ）
    //  combo: 攻撃ボタンを続けて押すと、段が進む（d＝威力、cd＝次の攻撃までの時間、rg＝届く距離、ar＝斬る範囲、lg＝前に踏み込む距離、fin＝締めの一撃）
    const ROLES = {
        attacker: { name: "攻撃手", icon: "⚔️", desc: "4連の斬りコンボ。空中からは叩きつけ", hp: 120, speed: 300, kind: "melee", cost: 3, sight: 560,
            combo: [{ d: 12, cd: 0.22, rg: 80, ar: 1.3, lg: 16 }, { d: 12, cd: 0.22, rg: 80, ar: 1.3, lg: 16 }, { d: 15, cd: 0.3, rg: 110, ar: 0.5, lg: 30 }, { d: 28, cd: 0.55, rg: 100, ar: 2.2, lg: 10, fin: 1 }] },
        shooter:  { name: "射手", icon: "🔷", desc: "連射して、3発目で扇に撃つ。空中ではバックしながら撃つ", hp: 100, speed: 285, kind: "shot", spd: 700, range: 540, cost: 2.4, sight: 600,
            combo: [{ d: 9, cd: 0.2, n: 1 }, { d: 9, cd: 0.2, n: 1 }, { d: 7, cd: 0.42, n: 3, fin: 1 }] },
        gunner:   { name: "銃手", icon: "🔫", desc: "弾をばらまく連射。1発はとても軽い", hp: 100, speed: 290, kind: "shot", spd: 800, range: 420, cost: 1.2, sight: 580,
            combo: [{ d: 4.5, cd: 0.09, n: 1 }] },
        sniper:   { name: "狙撃手", icon: "🎯", desc: "遠くから一撃。撃つと位置がばれる。空中で一瞬止まって撃てる", hp: 85, speed: 260, kind: "shot", spd: 1500, range: 1500, cost: 14, sight: 700,
            combo: [{ d: 50, cd: 1.4, n: 1 }] }
    };
    // ---- ジャンプ ----
    const JUMP = { v0: 540, g: 1600, cost: 6, landLag: 0.16, airMin: 18, airCost: 1.6 };      // airMin：これより高いと「空中」（地上の近接攻撃が当たらない）
    const QUIZ_ENERGY = 25, QUIZ_STREAK_BONUS = 10, ENERGY_REGEN_HUMAN = 2, ENERGY_REGEN_BOT = 8;

    // ---- ガジェット（2つまで。コストの合計が GADGET_CAP 以下）----
    const GADGETS = {
        bagworm: { name: "バッグワーム", icon: "👻", cost: 3, desc: "姿を隠す。レーダーに映らず、近づかれるまで見つからない。攻撃すると解ける" },
        sensor:  { name: "索敵センサー", icon: "📡", cost: 2, desc: "広い範囲の敵の位置をはっきり映す（3秒）。隠れている敵は映らない" },
        dash:    { name: "ダッシュ",     icon: "💨", cost: 2, desc: "向いている方向へ一気に移動する" },
        shield:  { name: "シールド",     icon: "🛡️", cost: 3, desc: "短い間、受けるダメージを大きく減らす" }
    };
    const GADGET_CAP = 5;
    const ENERGY_MAX = 100;           // エネルギー（攻撃・ジャンプ・ガジェットで減る。問題に正解するとたまる）
    const RADAR_R = 820;              // レーダーが反応する距離（位置はおおまかにしか分からない）
    const STEALTH_SIGHT = 170;        // 隠れている敵が見えてしまう距離

    function validLoadout(role, gadgets) {
        if (!ROLES[role]) return false;
        if (!Array.isArray(gadgets) || gadgets.length > 2) return false;
        let c = 0; const seen = {};
        for (const g of gadgets) { if (!GADGETS[g] || seen[g]) return false; seen[g] = 1; c += GADGETS[g].cost; }
        return c <= GADGET_CAP;
    }

    // ---- 乱数（seed が同じなら同じ並び）----
    function rng(seed) {
        let s = (seed >>> 0) || 1;
        return function () { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; };
    }

    // ---- 街の生成 ----
    // nx×ny 区画。前半の区画だけ作り、後半は 180°回転してコピー（点対称）。
    function genMap(seed, nx, ny) {
        ny = ny || nx;
        const r = rng(seed), W = nx * CELL + ROAD, H = ny * CELL + ROAD, walls = [];      // 外周にも、中と同じ幅の道がある
        const cellWalls = new Array(nx * ny);
        const inner = CELL - ROAD;                       // 区画の中の、建物を置ける幅
        const total = nx * ny, mid = (total - 1) / 2;
        for (let k = 0; k < total; k++) {
            if (k > mid) { // 点対称のコピー
                const src = cellWalls[total - 1 - k] || [];
                cellWalls[k] = src.map(w => [W - w[0] - w[2], H - w[1] - w[3], w[2], w[3], w[4]]);
                continue;
            }
            const cx = (k % nx) * CELL + ROAD, cy = Math.floor(k / nx) * CELL + ROAD;
            const t = (k === mid) ? 0 : r();
            const list = [], M = 18;                      // M：建物と建物のすき間（路地）
            if (t < 0.10) { /* 広場：何も置かない */ }
            else if (t < 0.34) list.push([cx, cy, inner, inner, 2]);
            else if (t < 0.52) { const a = inner * (0.4 + r() * 0.2) | 0; list.push([cx, cy, a - M / 2, inner, 1], [cx + a + M / 2, cy, inner - a - M / 2, inner, 1]); }
            else if (t < 0.70) { const a = inner * (0.4 + r() * 0.2) | 0; list.push([cx, cy, inner, a - M / 2, 1], [cx, cy + a + M / 2, inner, inner - a - M / 2, 1]); }
            else if (t < 0.90) { const h = (inner - M) / 2; list.push([cx, cy, h, h, 1], [cx + h + M, cy, h, h, 2], [cx, cy + h + M, h, h, 2], [cx + h + M, cy + h + M, h, h, 1]); }
            else { const a = inner * 0.62 | 0; list.push([cx + (inner - a) / 2 | 0, cy + (inner - a) / 2 | 0, a, a, 2]); }
            cellWalls[k] = list.map(w => [Math.round(w[0]), Math.round(w[1]), Math.round(w[2]), Math.round(w[3]), w[4]]);
        }
        cellWalls.forEach(l => l.forEach(w => walls.push(w)));
        return { w: W, h: H, walls: walls, nx: nx, ny: ny };
    }

    // スポーン位置：左上と右下の角。外周の道にそって、チームの人数ぶんならぶ
    function spawns(map, teamIdx, count) {
        const out = [], x0 = ROAD / 2, gap = 44;
        for (let i = 0; i < count; i++) {
            const y0 = x0 + i * gap;
            out.push(teamIdx === 0 ? { x: x0, y: y0 } : { x: map.w - x0, y: map.h - y0 });
        }
        return out;
    }

    // ---- 当たり判定 ----
    // 円（x,y,r）を壁の外へ押し出す。動かせたあとの位置を返す
    function resolve(map, x, y, r) {
        if (x < r) x = r; if (y < r) y = r;
        if (x > map.w - r) x = map.w - r; if (y > map.h - r) y = map.h - r;
        const ws = map.walls;
        for (let it = 0; it < 2; it++) {
            for (let i = 0; i < ws.length; i++) {
                const w = ws[i], l = w[0], t = w[1], rt = l + w[2], b = t + w[3];
                if (x < l - r || x > rt + r || y < t - r || y > b + r) continue;
                const cx = x < l ? l : x > rt ? rt : x, cy = y < t ? t : y > b ? b : y;
                const dx = x - cx, dy = y - cy, d2 = dx * dx + dy * dy;
                if (d2 >= r * r) continue;
                if (d2 > 1e-6) { const d = Math.sqrt(d2), k = (r - d) / d; x += dx * k; y += dy * k; }
                else { // 中にめり込んだ：いちばん近い辺から出す
                    const toL = x - l, toR = rt - x, toT = y - t, toB = b - y, m = Math.min(toL, toR, toT, toB);
                    if (m === toL) x = l - r; else if (m === toR) x = rt + r; else if (m === toT) y = t - r; else y = b + r;
                }
            }
        }
        return { x: x, y: y };
    }

    // 線分 (x1,y1)-(x2,y2) が長方形に当たるなら、当たる位置（0〜1）を返す。当たらなければ -1
    function segRect(x1, y1, x2, y2, w) {
        const l = w[0], t = w[1], rt = l + w[2], b = t + w[3];
        let t0 = 0, t1 = 1; const dx = x2 - x1, dy = y2 - y1;
        const p = [-dx, dx, -dy, dy], q = [x1 - l, rt - x1, y1 - t, b - y1];
        for (let i = 0; i < 4; i++) {
            if (p[i] === 0) { if (q[i] < 0) return -1; }
            else { const u = q[i] / p[i]; if (p[i] < 0) { if (u > t1) return -1; if (u > t0) t0 = u; } else { if (u < t0) return -1; if (u < t1) t1 = u; } }
        }
        return t0;
    }
    // 2点の間に壁があるか（視線・弾・斬撃が通るか）
    function blocked(map, x1, y1, x2, y2) {
        const ws = map.walls, minx = Math.min(x1, x2), maxx = Math.max(x1, x2), miny = Math.min(y1, y2), maxy = Math.max(y1, y2);
        for (let i = 0; i < ws.length; i++) {
            const w = ws[i];
            if (w[0] > maxx || w[0] + w[2] < minx || w[1] > maxy || w[1] + w[3] < miny) continue;
            if (segRect(x1, y1, x2, y2, w) >= 0) return true;
        }
        return false;
    }
    // 線分が最初に壁に当たる位置（0〜1）。当たらなければ 1
    function firstHit(map, x1, y1, x2, y2) {
        const ws = map.walls; let best = 1;
        const minx = Math.min(x1, x2), maxx = Math.max(x1, x2), miny = Math.min(y1, y2), maxy = Math.max(y1, y2);
        for (let i = 0; i < ws.length; i++) {
            const w = ws[i];
            if (w[0] > maxx || w[0] + w[2] < minx || w[1] > maxy || w[1] + w[3] < miny) continue;
            const u = segRect(x1, y1, x2, y2, w); if (u >= 0 && u < best) best = u;
        }
        return best;
    }

    // 安全地帯：時間がたつと外側から狭くなる（中心へ向かう正方形）。この外にいるとダメージ
    const ZONE_START = 50, ZONE_END = 150, ZONE_MIN = 0.34;      // 秒／最終的な大きさの割合
    function zoneRect(map, t) {
        const k = t <= ZONE_START ? 1 : t >= ZONE_END ? ZONE_MIN : 1 - (1 - ZONE_MIN) * (t - ZONE_START) / (ZONE_END - ZONE_START);
        const w = map.w * k, h = map.h * k;
        return { x: (map.w - w) / 2, y: (map.h - h) / 2, w: w, h: h };
    }

    // ---- 階級（ランクポイントから）----
    const TIERS = [{ min: 0, name: "C級", color: "#9aa7b4" }, { min: 1100, name: "B級", color: "#5fb3ff" }, { min: 1300, name: "A級", color: "#ffd166" }, { min: 1500, name: "S級", color: "#ff6b9a" }];
    function tierOf(pts) { let t = TIERS[0]; for (const x of TIERS) if (pts >= x.min) t = x; return t; }

    return { JUMP, QUIZ_ENERGY, QUIZ_STREAK_BONUS, ENERGY_REGEN_HUMAN, ENERGY_REGEN_BOT, TIERS, tierOf, PR, CELL, ROAD, ROLES, GADGETS, GADGET_CAP, ENERGY_MAX, RADAR_R, STEALTH_SIGHT, validLoadout, rng, genMap, spawns, resolve, blocked, firstHit, zoneRect, ZONE_START, ZONE_END };
});
