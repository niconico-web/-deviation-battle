// 敵の距離別の技（系統の判定・技の中身・飛び道具の見た目・技の効果音）
//  近距離＝従来の近接モーション／中距離(〜330)＝系統ごとの技／遠距離＝系統ごとの飛び道具
window.SBTactics = (function () {
    'use strict';
    const TAU = Math.PI * 2;
    const FAM = [
        ['fire', /炎|火|フレイム|インフェルノ|マグマ|ファイア|焔|灼|フェニックス|不死鳥/],
        ['ice', /氷|アイス|フロスト|雪|凍/],
        ['thunder', /雷|サンダー|ゼウス|ガルーダ|電|機械|ロボ|ドローン/],
        ['poison', /毒|ヨルムンガンド|蛇|サーペント|キノコ|樹|蜘蛛|クモ/],
        ['slime', /スライム|ゼリー/],
        ['rock', /ゴーレム|岩|石|巨人|巨神|タイタン|トロール|砂|サンド|ワーム|オーク/],
        ['fire', /竜|ドラゴン|ドレイク|ワイバーン|バハムート|ティアマト/],
        ['beast', /狼|ウルフ|フェンリル|獣|コウモリ|蝙蝠|鳥|鷲|鷹|ネズミ|虎|熊/],
        ['slash', /剣|兵|戦士|騎士|将|王|キング|侍|忍|ゴブリン|骸骨|スケルトン|伯爵|グラディエーター/]
    ];
    const cache = new Map();
    function family(name) {
        let f = cache.get(name);
        if (!f) { const hit = FAM.find(a => a[1].test(name || '')); f = hit ? hit[0] : 'dark'; cache.set(name, f); }
        return f;
    }
    const COL = { fire: '#ff7a2a', ice: '#8fe6ff', thunder: '#ffe84a', poison: '#8fd45a', slime: '#5be3a0', rock: '#c9a27a', beast: '#ffd2b0', slash: '#dfe8ff', dark: '#b88aff' };
    const MID = { fire: 'breath', ice: 'breath', poison: 'breath', dark: 'breath', rock: 'wave', thunder: 'wave', slash: 'dash', beast: 'dash', slime: 'jump' };

    // 中距離の技：予告(telegraph)を出す。戻り値の dash は、攻撃の瞬間に踏み込む距離
    function mid(f, e, d, ang, A) {
        const b = e.boss, c = COL[f], w = A.wind + 0.05, k = MID[f], extra = A.extra | 0;   // extra: 難易度・ステージによる追加弾数
        if (k === 'breath') A.tg(e.x, e.y, Math.min(b ? 460 : 300, d + 90), w, A.dmg * (b ? 0.6 : 0.5), c, { sh: 'cone', a: ang, arc: b ? 1.25 : 0.9, rep: (b ? 3 : 1) + extra, gap: 0.22, ldKeepTime: true });
        else if (k === 'wave') { const n = (b ? 3 : 1) + extra; for (let i = 0; i < n; i++) A.tg(e.x, e.y, b ? 520 : 340, w + i * 0.12, A.dmg * 1.1, c, { sh: 'line', a: ang + (i - (n - 1) / 2) * 0.42, w: b ? 90 : 60, ldKeepTime: true }); }
        else if (k === 'dash') { const L = Math.min(d + 60, b ? 420 : 300); A.tg(e.x, e.y, L + e.r, w + 0.1, A.dmg * 1.15, c, { sh: 'line', a: ang, w: e.r * 2 + 16, ldKeepTime: true }); return { dash: L - 30 }; }
        else { const L = Math.min(d, 300); A.tg(e.x + Math.cos(ang) * L, e.y + Math.sin(ang) * L, e.r + (b ? 90 : 46), w + 0.15, A.dmg * 1.1, c, { ldKeepTime: true }); return { dash: L }; }
        return {};
    }

    // 遠距離の通常攻撃。弾は直撃でダメージ、爆発する弾は着弾点に範囲ダメージも出る
    function cast(f, e, tx, ty, A) {
        const b = e.boss, c = COL[f], extra = A.extra | 0, dx = tx - e.x, dy = ty - e.y, a = Math.atan2(dy, dx), d = Math.max(60, Math.hypot(dx, dy));
        const shot = (ang, spd, r, life, m) => A.shot(e.x + Math.cos(ang) * e.r * 0.8, e.y + Math.sin(ang) * e.r * 0.8, ang, spd, A.dmg * m, r, life, c, f);
        const lob = (ang, spd, r, splash, m) => {      // 狙った場所で爆発する弾
            const t = Math.max(0.3, (d - e.r * 0.8) / spd);
            shot(ang, spd, r, t, m);
            A.tg(e.x + Math.cos(ang) * d, e.y + Math.sin(ang) * d, splash, t, A.dmg * m * 0.8, c, { ldBulletTime: true });
        };
        if (f === 'fire') { const n = (b ? 3 : 1) + extra; for (let i = 0; i < n; i++) lob(a + (i - (n - 1) / 2) * 0.28, 430, b ? 18 : 12, b ? 100 : 70, 0.85); }
        else if (f === 'rock') { const n = 1 + extra; for (let i = 0; i < n; i++) lob(a + (i - (n - 1) / 2) * 0.3, 340, b ? 26 : 16, b ? 130 : 80, 1.0); }
        else if (f === 'poison' || f === 'slime') { const n = (b ? 3 : 1) + extra; for (let i = 0; i < n; i++) lob(a + (i - (n - 1) / 2) * 0.35, 310, b ? 16 : 11, b ? 95 : 68, 0.75); }
        else if (f === 'thunder') { const n = (b ? 3 : 1) + extra; for (let i = 0; i < n; i++) A.tg(tx + (i ? Math.cos(a + i * 2.4) * 120 : 0), ty + (i ? Math.sin(a + i * 2.4) * 120 : 0), b ? 85 : 66, 0.6 + i * 0.18, A.dmg * 0.9, c); }
        else if (f === 'ice') { const n = (b ? 5 : 3) + extra; for (let i = 0; i < n; i++) shot(a + (i - (n - 1) / 2) * 0.15, 420, b ? 11 : 8, 2.2, 0.55); }
        else if (f === 'slash') { const n = (b ? 3 : 1) + extra; for (let i = 0; i < n; i++) shot(a + (i - (n - 1) / 2) * 0.3, 520, b ? 26 : 17, 1.6, 0.8); }
        else if (f === 'beast') { const n = (b ? 5 : 3) + extra; for (let i = 0; i < n; i++) shot(a + (i - (n - 1) / 2) * 0.12, 500, b ? 10 : 7, 1.5, 0.5); }
        else { const n = (b ? 5 : 3) + extra; for (let i = 0; i < n; i++) shot(a + (i - (n - 1) / 2) * 0.22, 320, b ? 13 : 9, 2.6, 0.55); }      // 奇数発：真ん中の1発は必ず狙った場所へ
    }

    // 飛び道具の見た目（加算合成で光らせる。影は重いので使わない）
    function drawShot(g, bl, now) {
        const f = bl.fx, r = bl.r, c = COL[f] || '#fff', a = Math.atan2(bl.vy || 0, bl.vx || 1);
        g.save(); g.translate(bl.x, bl.y); g.rotate(a);
        const orb = (x, y, rr, col, al) => { g.globalAlpha = al; g.fillStyle = col; g.beginPath(); g.arc(x, y, Math.max(1, rr), 0, TAU); g.fill(); };
        if (f !== 'rock') g.globalCompositeOperation = 'lighter';
        for (let i = 5; i >= 1; i--) { const w = Math.sin(now * 22 + i * 1.7 + bl.id) * r * 0.25; orb(-i * r * 0.65, w, r * (1 - i * 0.14), c, 0.34 - i * 0.045); }
        if (f === 'slash') { g.globalAlpha = 0.9; g.fillStyle = c; g.beginPath(); g.arc(-r * 0.6, 0, r * 1.5, -1.25, 1.25); g.arc(-r * 1.3, 0, r * 1.5, 0.95, -0.95, true); g.fill(); g.strokeStyle = '#fff'; g.lineWidth = 2.5; g.beginPath(); g.arc(-r * 0.6, 0, r * 1.5, -1.1, 1.1); g.stroke(); }
        else if (f === 'ice') { g.globalAlpha = 1; g.fillStyle = c; g.beginPath(); g.moveTo(r * 2.2, 0); g.lineTo(0, r * 0.8); g.lineTo(-r * 1.2, 0); g.lineTo(0, -r * 0.8); g.fill(); g.fillStyle = '#fff'; g.fillRect(-r * 0.5, -1, r * 2, 2); }
        else if (f === 'rock') { g.rotate(now * 7 + bl.id); g.globalAlpha = 1; g.fillStyle = '#8a7256'; g.strokeStyle = '#2a1a12'; g.lineWidth = 3; g.beginPath(); for (let i = 0; i < 7; i++) { const t = i / 7 * TAU, d = r * (i % 2 ? 0.8 : 1.15); g.lineTo(Math.cos(t) * d, Math.sin(t) * d); } g.closePath(); g.fill(); g.stroke(); }
        else { orb(0, 0, r * 1.7, c, 0.35); orb(0, 0, r * (1 + Math.sin(now * 30 + bl.id) * 0.12), c, 1); orb(r * 0.2, 0, r * 0.55, '#fff6c8', 1); }
        g.restore();
    }

    // 敵の状態の変わり目で音を鳴らす（全員の画面で同じように鳴る）
    function sound(e, me) {
        const key = e.ma ? e.ma + ':' + (e.mn | 0) + ':' + (e.mk | 0) : '';
        if (e._snd === key) return; e._snd = key;
        if (!key || !window.SBSound || Math.hypot(me.x - e.x, me.y - e.y) > 800) return;
        const mk = e.mk | 0;
        if (e.ma === 1) { if (mk >= 6) SBSound.sfx(e.boss ? 'bosscharge' : 'charge', { mob: !e.boss }); }
        else if (e.ma === 2) { if (mk >= 6) SBSound.sfx('cast_' + family((e.bd && e.bd.name) || (e.def && e.def.name)), { mob: !e.boss }); else if (e.boss) SBSound.sfx('heavy'); else if (Math.hypot(me.x - e.x, me.y - e.y) < 220) SBSound.sfx('swipe', { mob: true }); }      // ザコの音は近くだけ（鳴りすぎ防止）
    }
    return { family, mid, cast, drawShot, sound, COL };
})();
