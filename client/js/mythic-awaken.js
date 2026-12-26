// 神話武器1本ごとの「覚醒フィニッシュ演出」と「専用ユニークスキル(Qキー)」
(function () {
  const P = Math.PI * 2;
  // 描画の部品（g = { c:ctx, x,y:敵, px,py:自分, R:広がり, k:0→1, L:線, O:円 }）
  const rays = (g, n, r0, r1, rot) => { for (let i = 0; i < n; i++) { const a = i * P / n + (rot || 0); g.L(g.x + Math.cos(a) * r0, g.y + Math.sin(a) * r0, g.x + Math.cos(a) * r1, g.y + Math.sin(a) * r1); } };
  const poly = (g, n, r, rot, skip) => { for (let i = 0; i < n; i++) { const a = i * P / n + rot, b = (i + (skip || 1)) * P / n + rot; g.L(g.x + Math.cos(a) * r, g.y + Math.sin(a) * r, g.x + Math.cos(b) * r, g.y + Math.sin(b) * r); } };
  const rain = (g, n, len, slant) => { for (let i = 0; i < n; i++) { const x = g.x - 260 + i * 520 / n, y = g.y - 320 + ((i * 97) % 120) + g.k * 300; g.L(x, y, x + slant, y + len); } };
  // h:ヒット回数 m:1発の威力 r:範囲 at:'me'で自分中心 heal:HP回復(割合) sh:バリア inv:無敵秒 st:状態異常 stun/slow:秒 exec:瀕死特効 en:エネルギー pull:引き寄せ cd
  const W = {
    eternal_serenity: ['永劫の凪', '安寧結界', { h: 4, m: 1.2, r: 220, at: 'me', heal: .25, inv: 2, slow: 4, cd: 24 }, g => { g.O(g.px, g.py, g.R * .5); g.O(g.px, g.py, g.R * .3); poly(g, 8, g.R * .5, g.k); }],
    twin_sirius: ['天狼双牙', '双星交差', { h: 8, m: .8, r: 110, st: { bleed: .5 }, cd: 16 }, g => { for (const s of [-1, 1]) { g.L(g.x - 300 * s, g.y - 220, g.x + 300 * s, g.y + 220); g.O(g.x + s * 120 * (1 - g.k), g.y, 30); } }],
    orbit: ['聖環軌道', '聖なる公転', { h: 6, m: .9, r: 190, at: 'me', sh: 1, cd: 18 }, g => { for (let i = 0; i < 4; i++) { const a = g.k * 8 + i * P / 4; g.O(g.x + Math.cos(a) * g.R * .4, g.y + Math.sin(a) * g.R * .2, 26); } g.O(g.x, g.y, g.R * .4); }],
    grandia: ['覇王断', '王剣降臨', { h: 1, m: 9, r: 170, stun: 1.5, cd: 22 }, g => { const t = g.y - 460 + Math.min(1, g.k * 4) * 460; g.L(g.x, t - 320, g.x, t); g.L(g.x - 70, t - 260, g.x + 70, t - 260); rays(g, 10, 20, g.R * .6); }],
    muMyou_katana: ['無明・朧斬り', '月下無明', { h: 3, m: 2.4, r: 140, exec: 2, inv: 1, cd: 18 }, g => { g.O(g.x, g.y - 90, 80 * (1 - g.k)); g.L(g.x - 500 * g.k, g.y, g.x + 500 * g.k, g.y); }],
    brionac: ['五条雷槍', '天雷穿ち', { h: 5, m: 1.4, r: 130, stun: .8, cd: 18 }, g => { for (let i = -2; i <= 2; i++) { const x = g.x + i * 60; g.L(x + 40, g.y - 420, x - 20, g.y - 190); g.L(x - 20, g.y - 190, x + 20, g.y - 160); g.L(x + 20, g.y - 160, g.x, g.y); } }],
    freikugel: ['魔弾装填', '七発目の魔弾', { h: 7, m: .9, r: 90, exec: 2.5, cd: 17 }, g => { for (let i = 0; i < 7; i++) g.L(g.px, g.py, g.x + Math.cos(i * .9) * 70, g.y + Math.sin(i * .9) * 70); g.O(g.x, g.y, 90 * (1 - g.k)); g.L(g.x - 120, g.y, g.x + 120, g.y); g.L(g.x, g.y - 120, g.x, g.y + 120); }],
    asura_fist: ['阿修羅六臂', '六道崩拳', { h: 12, m: .65, r: 120, en: 30, cd: 16 }, g => { for (let i = 0; i < 6; i++) { const a = i * P / 6; g.O(g.x + Math.cos(a) * g.R * .45, g.y + Math.sin(a) * g.R * .45, 28); } rays(g, 6, 0, g.R * .45); }],
    thanatos: ['死神の宣告', '冥府の門', { h: 2, m: 2.5, r: 200, exec: 3, heal: .12, cd: 22 }, g => { g.O(g.x, g.y, 150); poly(g, 5, 150, -g.k * 3, 2); g.L(g.x - 200, g.y - 200, g.x + 200, g.y + 60); }],
    artemis: ['流星雨', '月神の矢嵐', { h: 10, m: .6, r: 240, cd: 18 }, g => { rain(g, 18, 90, -60); g.O(g.x, g.y, g.R * .4); }],
    legend_unbreakable: ['金剛不壊', '不壊の城塞', { h: 3, m: 1.6, r: 180, at: 'me', sh: 1, inv: 3, cd: 26 }, g => { poly(g, 6, 90 + g.R * .2, 0); poly(g, 6, 160 + g.R * .2, P / 12); rays(g, 6, 90, 180); }],
    legend_duality: ['陰陽反転', '太極崩壊', { h: 2, m: 3, r: 170, heal: .1, st: { burn: .6, poison: .6 }, cd: 20 }, g => { const r = 80 + g.R * .2, a = g.k * 6; g.O(g.x, g.y, r * 2); for (const s of [0, Math.PI]) g.O(g.x + Math.cos(a + s) * r, g.y + Math.sin(a + s) * r, r); }],
    legend_eater: ['暴食の顎', '世界喰らい', { h: 3, m: 2, r: 190, pull: 1, heal: .18, cd: 20 }, g => { const gap = 170 * (1 - Math.min(1, g.k * 2.5)) + 15; for (let i = -4; i < 4; i++) for (const s of [-1, 1]) { g.L(g.x + i * 40, g.y + s * gap, g.x + i * 40 + 20, g.y + s * (gap - 14) + s * 70); g.L(g.x + i * 40 + 20, g.y + s * (gap + 56), g.x + i * 40 + 40, g.y + s * gap); } }],
    legend_increase: ['無限増殖', '万剣増幅', { h: 14, m: .3, grow: .12, r: 150, cd: 20 }, g => { for (let i = 0; i < 24; i++) { const a = i * 2.4, r = 30 + i * 9 * (1 - g.k * .5), x = g.x + Math.cos(a) * r, y = g.y + Math.sin(a) * r; g.L(x, y - 26, x, y + 8); g.L(x - 8, y, x + 8, y); } }],
    legend_necromance: ['亡者の行進', '骸王の葬列', { h: 8, m: .7, r: 260, at: 'me', slow: 3, heal: .08, cd: 20 }, g => { for (let i = 0; i < 9; i++) { const x = g.x - 240 + i * 60, y = g.y + 120 - g.k * 140 - (i % 3) * 20; g.O(x, y, 14); g.L(x, y + 14, x, y + 60); g.L(x - 16, y + 28, x + 16, y + 28); } }],
    legend_relainbar: ['虹色連鎖', '七彩天橋', { h: 7, m: 1, r: 200, en: 40, cd: 19 }, g => { ['#f44', '#f93', '#fd3', '#4d6', '#4cf', '#57f', '#b6f'].forEach((c, i) => g.A(g.x, g.y + 80, 100 + i * 24 + g.R * .15, Math.PI, P, c)); }],
    legend_abyss: ['深淵の渦', '奈落穿孔', { h: 6, m: 1, r: 260, pull: 1, slow: 3, cd: 20 }, g => { for (let i = 0; i < 6; i++) g.A(g.x, g.y, 30 + i * 36 * (1 - g.k * .6), g.k * 9 + i, g.k * 9 + i + 4); g.L(g.x, g.y - 380, g.x, g.y); }],
    legend_ricochet: ['跳弾結界', '万華跳弾', { h: 9, m: .75, r: 300, cd: 16 }, g => { let x = g.px, y = g.py; for (let i = 1; i <= 9; i++) { const nx = g.x + Math.cos(i * 2.6) * 220, ny = g.y + Math.sin(i * 2.6) * 160; g.L(x, y, nx, ny); x = nx; y = ny; } g.L(x, y, g.x, g.y); }],
    legend_darkness: ['常闇の帳', '無光断界', { h: 1, m: 8, r: 220, exec: 2, inv: 2.5, cd: 24 }, g => { g.c.globalCompositeOperation = 'source-over'; g.c.fillStyle = 'rgba(0,0,0,.7)'; g.c.beginPath(); g.c.arc(g.x, g.y, g.R * .5, 0, P); g.c.fill(); g.L(g.x - 320, g.y + 130, g.x + 320, g.y - 130); }],
    legend_gatekeeper: ['開門', '万象の大門', { h: 5, m: 1.5, r: 210, stun: 1.2, cd: 23 }, g => { const o = Math.min(1, g.k * 2) * 120; for (const s of [-1, 1]) { const x = g.x + s * (10 + o); g.L(x, g.y - 220, x, g.y + 80); g.L(x, g.y - 220, x + s * 80, g.y - 180); g.L(x + s * 80, g.y - 180, x + s * 80, g.y + 80); } rays(g, 14, 10, o * 2); }],
    legend_fusion: ['臨界融合', '超新星', { h: 1, m: 11, r: 250, pull: 1, st: { burn: 1 }, cd: 28 }, g => { g.O(g.x, g.y, g.R * .25); rays(g, 24, g.R * .25, g.R, g.k); for (let i = 0; i < 3; i++) g.A(g.x, g.y, 130, i * 2.1 + g.k * 7, i * 2.1 + g.k * 7 + 1.2); }],
    xmas_bag: ['聖夜の大放出', '聖夜の流星', { h: 6, m: 1.1, r: 240, heal: .2, sh: 1, en: 20, cd: 25 }, g => { rain(g, 10, 4, 4); poly(g, 5, 60 + g.R * .2, -Math.PI / 2, 2); }],
    yggdrasil: ['世界樹の恵み', '大樹顕現', { h: 4, m: 1.2, r: 230, at: 'me', heal: .4, en: 30, cd: 28 }, g => { const t = g.y - 260 * Math.min(1, g.k * 2); g.L(g.x, g.y + 60, g.x, t); for (let i = 1; i < 5; i++) for (const s of [-1, 1]) g.L(g.x, t + i * 50, g.x + s * (30 + i * 28), t + i * 50 - 60); g.O(g.x, t, 70); }]
  };
  window.MythicAW = {};
  Object.keys(W).forEach(id => { const [skill, finale, o, draw] = W[id]; window.MythicAW[id] = { skill, finale, o, draw }; });
})();
