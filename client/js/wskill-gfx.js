// ============================================
// School Battle
// wskill-gfx.js（武器スキルの描画の部品：図形48種・光・多角形）
// ============================================
//  図形（glyph）は、中心が(0,0)、大きさ1の線で描く。先端は上（-y）に向く。
//  描くときは drawGlyph(ctx, 名前, x, y, 大きさ, 回転, 色, 濃さ) を使う。
(function (G) {
    'use strict';
    const TAU = Math.PI * 2;
    const poly = (c, pts, s) => { c.moveTo(pts[0] * s, pts[1] * s); for (let i = 2; i < pts.length; i += 2) c.lineTo(pts[i] * s, pts[i + 1] * s); c.closePath(); };
    const sym = (half) => { const out = half.slice(); for (let i = half.length - 2; i >= 0; i -= 2) out.push(-half[i], half[i + 1]); return out; };      // 右半分（上→下）から左右対称の多角形を作る
    const star = (c, n, inner, s) => { for (let i = 0; i < n * 2; i++) { const a = -Math.PI / 2 + i * Math.PI / n, r = (i % 2 ? inner : 1) * s; i ? c.lineTo(Math.cos(a) * r, Math.sin(a) * r) : c.moveTo(Math.cos(a) * r, Math.sin(a) * r); } c.closePath(); };
    const hole = (c, x, y, r, s) => { c.moveTo(x * s + r * s, y * s); c.arc(x * s, y * s, r * s, 0, TAU, true); };      // 逆向きの円＝穴
    const ell = (c, x, y, rx, ry, rot, s) => { c.moveTo(x * s + Math.cos(rot) * rx * s, y * s + Math.sin(rot) * rx * s); c.ellipse(x * s, y * s, rx * s, ry * s, rot, 0, TAU); };
    const circ = (c, x, y, r, s) => { c.moveTo(x * s + r * s, y * s); c.arc(x * s, y * s, r * s, 0, TAU); };

    const GL = {
        orb: (c, s) => circ(c, 0, 0, 0.55, s),
        shard: (c, s) => poly(c, [0, -1, 0.4, 0, 0, 1, -0.4, 0], s),
        blade: (c, s) => poly(c, [0, -1, 0.28, -0.3, 0.2, 0.8, 0, 0.55, -0.2, 0.8, -0.28, -0.3], s),
        kunai: (c, s) => poly(c, [0, -1, 0.3, -0.2, 0.12, -0.1, 0.12, 0.5, 0.28, 0.6, 0, 0.9, -0.28, 0.6, -0.12, 0.5, -0.12, -0.1, -0.3, -0.2], s),
        arrow: (c, s) => poly(c, [0, -1, 0.35, -0.4, 0.12, -0.4, 0.12, 0.8, -0.12, 0.8, -0.12, -0.4, -0.35, -0.4], s),
        feather: (c, s) => { c.moveTo(0, -s); c.bezierCurveTo(0.6 * s, -0.4 * s, 0.6 * s, 0.4 * s, 0, s); c.bezierCurveTo(-0.6 * s, 0.4 * s, -0.6 * s, -0.4 * s, 0, -s); },
        petal: (c, s) => { c.moveTo(0, -s); c.bezierCurveTo(0.7 * s, -0.5 * s, 0.5 * s, 0.6 * s, 0, 0.8 * s); c.bezierCurveTo(-0.5 * s, 0.6 * s, -0.7 * s, -0.5 * s, 0, -s); },
        leaf: (c, s) => { c.moveTo(0, -s); c.bezierCurveTo(0.8 * s, -0.3 * s, 0.6 * s, 0.7 * s, 0, s); c.bezierCurveTo(-0.6 * s, 0.7 * s, -0.8 * s, -0.3 * s, 0, -s); },
        flame: (c, s) => { c.moveTo(0, -s); c.bezierCurveTo(0.3 * s, -0.5 * s, 0.7 * s, -0.1 * s, 0.55 * s, 0.4 * s); c.bezierCurveTo(0.45 * s, 0.85 * s, 0.1 * s, s, 0, s); c.bezierCurveTo(-0.1 * s, s, -0.45 * s, 0.85 * s, -0.55 * s, 0.4 * s); c.bezierCurveTo(-0.7 * s, -0.1 * s, -0.2 * s, -0.3 * s, 0, -s); },
        drop: (c, s) => { c.moveTo(0, -s); c.bezierCurveTo(0.5 * s, -0.2 * s, 0.6 * s, 0.3 * s, 0.45 * s, 0.6 * s); c.bezierCurveTo(0.3 * s, 0.95 * s, -0.3 * s, 0.95 * s, -0.45 * s, 0.6 * s); c.bezierCurveTo(-0.6 * s, 0.3 * s, -0.5 * s, -0.2 * s, 0, -s); },
        flake: (c, s) => star(c, 6, 0.3, s),
        crystal: (c, s) => poly(c, [0, -1, 0.5, -0.4, 0.5, 0.5, 0, 1, -0.5, 0.5, -0.5, -0.4], s),
        bolt: (c, s) => poly(c, [0.2, -1, -0.45, 0.1, -0.05, 0.1, -0.25, 1, 0.5, -0.2, 0.1, -0.2], s),
        star: (c, s) => star(c, 5, 0.42, s),
        star8: (c, s) => star(c, 8, 0.5, s),
        skull: (c, s) => { circ(c, 0, -0.15, 0.7, s); poly(c, [-0.4, 0.3, 0.4, 0.3, 0.35, 0.95, -0.35, 0.95], s); hole(c, -0.27, -0.15, 0.17, s); hole(c, 0.27, -0.15, 0.17, s); },
        eye: (c, s) => { c.moveTo(-s, 0); c.quadraticCurveTo(0, -0.9 * s, s, 0); c.quadraticCurveTo(0, 0.9 * s, -s, 0); hole(c, 0, 0, 0.27, s); },
        coin: (c, s) => { circ(c, 0, 0, 0.85, s); hole(c, 0, 0, 0.55, s); circ(c, 0, 0, 0.3, s); },
        clover: (c, s) => { circ(c, 0.38, 0, 0.42, s); circ(c, -0.38, 0, 0.42, s); circ(c, 0, 0.38, 0.42, s); circ(c, 0, -0.38, 0.42, s); },
        cross: (c, s) => poly(c, [-0.18, -1, 0.18, -1, 0.18, -0.18, 1, -0.18, 1, 0.18, 0.18, 0.18, 0.18, 1, -0.18, 1, -0.18, 0.18, -1, 0.18, -1, -0.18, -0.18, -0.18], s),
        heart: (c, s) => { c.moveTo(0, 0.9 * s); c.bezierCurveTo(-1.1 * s, 0.1 * s, -0.7 * s, -0.9 * s, 0, -0.35 * s); c.bezierCurveTo(0.7 * s, -0.9 * s, 1.1 * s, 0.1 * s, 0, 0.9 * s); },
        moon: (c, s) => { circ(c, 0, 0, 0.9, s); hole(c, 0.4, -0.1, 0.78, s); },
        sun: (c, s) => star(c, 10, 0.6, s),
        rune: (c, s) => { star(c, 6, 0.78, s); hole(c, 0, 0, 0.52, s); poly(c, [-0.07, -0.42, 0.07, -0.42, 0.07, 0.42, -0.07, 0.42], s); },
        gear: (c, s) => { star(c, 8, 0.78, s); hole(c, 0, 0, 0.32, s); },
        fang: (c, s) => { c.moveTo(-0.4 * s, -s); c.quadraticCurveTo(0.6 * s, -0.5 * s, 0.1 * s, s); c.quadraticCurveTo(-0.2 * s, 0.2 * s, -0.4 * s, -s); },
        claw: (c, s) => { for (let i = -1; i <= 1; i++) { c.moveTo((i * 0.5 - 0.15) * s, -s); c.quadraticCurveTo((i * 0.5 + 0.5) * s, -0.4 * s, (i * 0.5 + 0.05) * s, s); c.quadraticCurveTo((i * 0.5 - 0.1) * s, 0.2 * s, (i * 0.5 - 0.15) * s, -s); } },
        wing: (c, s) => poly(c, [0, 0.8, -0.6, 0.5, -1, -0.1, -0.95, -0.8, -0.6, -0.35, -0.5, -0.95, -0.25, -0.4, -0.1, -0.7, 0, -0.2, 0.1, -0.7, 0.25, -0.4, 0.5, -0.95, 0.6, -0.35, 0.95, -0.8, 1, -0.1, 0.6, 0.5], s),
        diamond: (c, s) => poly(c, [0, -1, 0.6, 0, 0, 1, -0.6, 0], s),
        lotus: (c, s) => { for (let i = 0; i < 6; i++) { const a = i * TAU / 6; ell(c, Math.cos(a) * 0.5, Math.sin(a) * 0.5, 0.5, 0.2, a, s); } },
        dagger: (c, s) => poly(c, [0, -1, 0.2, -0.1, 0.2, 0.1, 0.5, 0.15, 0.5, 0.3, 0.1, 0.3, 0.1, 0.9, -0.1, 0.9, -0.1, 0.3, -0.5, 0.3, -0.5, 0.15, -0.2, 0.1, -0.2, -0.1], s),
        scythe: (c, s) => { poly(c, [-0.08, 1, 0.08, 1, 0.08, -0.4, -0.08, -0.4], s); c.moveTo(0.08 * s, -0.4 * s); c.quadraticCurveTo(0.95 * s, -0.5 * s, 0.85 * s, -s); c.quadraticCurveTo(0.35 * s, -0.7 * s, -0.08 * s, -0.7 * s); c.closePath(); },
        hammer: (c, s) => { poly(c, [-0.65, -0.9, 0.65, -0.9, 0.65, -0.25, -0.65, -0.25], s); poly(c, [-0.1, -0.25, 0.1, -0.25, 0.1, 1, -0.1, 1], s); },
        shield: (c, s) => { c.moveTo(0, -s); c.lineTo(0.8 * s, -0.6 * s); c.quadraticCurveTo(0.8 * s, 0.5 * s, 0, s); c.quadraticCurveTo(-0.8 * s, 0.5 * s, -0.8 * s, -0.6 * s); c.closePath(); },
        spear: (c, s) => poly(c, [0, -1, 0.25, -0.5, 0.07, -0.5, 0.07, 1, -0.07, 1, -0.07, -0.5, -0.25, -0.5], s),
        key: (c, s) => { circ(c, 0, -0.6, 0.38, s); hole(c, 0, -0.6, 0.18, s); poly(c, [-0.07, -0.25, 0.07, -0.25, 0.07, 0.95, -0.07, 0.95], s); poly(c, [0.07, 0.6, 0.35, 0.6, 0.35, 0.78, 0.07, 0.78], s); poly(c, [0.07, 0.3, 0.28, 0.3, 0.28, 0.44, 0.07, 0.44], s); },
        bubble: (c, s) => { circ(c, 0, 0, 0.85, s); hole(c, 0, 0, 0.7, s); circ(c, -0.3, -0.3, 0.12, s); },
        shuriken: (c, s) => { star(c, 4, 0.28, s); hole(c, 0, 0, 0.12, s); },
        bat: (c, s) => poly(c, sym([0, -0.45, 0.2, -0.8, 0.35, -0.45, 0.95, -0.75, 0.8, -0.05, 0.62, 0.25, 0.42, 0.1, 0.22, 0.5, 0, 0.3].slice(0, 16)), s),
        dice: (c, s) => { poly(c, [-0.75, -0.75, 0.75, -0.75, 0.75, 0.75, -0.75, 0.75], s); hole(c, -0.35, -0.35, 0.14, s); hole(c, 0.35, -0.35, 0.14, s); hole(c, 0, 0, 0.14, s); hole(c, -0.35, 0.35, 0.14, s); hole(c, 0.35, 0.35, 0.14, s); },
        card: (c, s) => { poly(c, [-0.55, -0.9, 0.55, -0.9, 0.55, 0.9, -0.55, 0.9], s); c.moveTo(0, 0.4 * s); c.lineTo(-0.28 * s, 0); c.lineTo(0, -0.4 * s); c.lineTo(0.28 * s, 0); c.closePath(); },
        hourglass: (c, s) => { poly(c, [-0.6, -0.95, 0.6, -0.95, 0.08, 0, 0.6, 0.95, -0.6, 0.95, -0.08, 0], s); },
        trident: (c, s) => { poly(c, [-0.07, -0.3, 0.07, -0.3, 0.07, 1, -0.07, 1], s); poly(c, [-0.5, -0.8, -0.38, -1, -0.26, -0.8, -0.26, -0.3, -0.5, -0.3], s); poly(c, [0, -1, 0.12, -0.7, 0.12, -0.3, -0.12, -0.3, -0.12, -0.7], s); poly(c, [0.5, -0.8, 0.38, -1, 0.26, -0.8, 0.26, -0.3, 0.5, -0.3], s); },
        thorn: (c, s) => poly(c, [0, -1, 0.35, 0.8, -0.35, 0.8], s),
        note: (c, s) => { ell(c, -0.25, 0.65, 0.4, 0.28, -0.4, s); poly(c, [0.05, 0.55, 0.22, 0.55, 0.22, -0.95, 0.05, -0.95], s); poly(c, [0.22, -0.95, 0.7, -0.6, 0.7, -0.35, 0.22, -0.65], s); },
        ankh: (c, s) => { ell(c, 0, -0.55, 0.38, 0.45, 0, s); hole(c, 0, -0.55, 0.2, s); poly(c, [-0.09, -0.1, 0.09, -0.1, 0.09, 1, -0.09, 1], s); poly(c, [-0.5, 0.15, 0.5, 0.15, 0.5, 0.3, -0.5, 0.3], s); },
        tri: (c, s) => poly(c, [0, -1, 0.87, 0.5, -0.87, 0.5], s),
        hex: (c, s) => { for (let i = 0; i < 6; i++) { const a = -Math.PI / 2 + i * TAU / 6; i ? c.lineTo(Math.cos(a) * s, Math.sin(a) * s) : c.moveTo(Math.cos(a) * s, Math.sin(a) * s); } c.closePath(); },
        ring: (c, s) => { circ(c, 0, 0, 0.9, s); hole(c, 0, 0, 0.62, s); },
        ghost: (c, s) => { c.moveTo(-0.7 * s, 0.9 * s); c.lineTo(-0.7 * s, -0.1 * s); c.arc(0, -0.1 * s, 0.7 * s, Math.PI, 0); c.lineTo(0.7 * s, 0.9 * s); c.lineTo(0.35 * s, 0.65 * s); c.lineTo(0, 0.9 * s); c.lineTo(-0.35 * s, 0.65 * s); c.closePath(); },
        crescent: (c, s) => { c.moveTo(-0.2 * s, -s); c.quadraticCurveTo(1.1 * s, -0.2 * s, -0.2 * s, s); c.quadraticCurveTo(0.45 * s, 0, -0.2 * s, -s); }
    };
    const GLYPHS = Object.keys(GL);

    // ---------- 光のスプライト（色ごとに1回だけ作る）----------
    let mk = (w, h) => { const c = (G.document || {}).createElement ? G.document.createElement('canvas') : null; if (c) { c.width = w; c.height = h; } return c; };
    const glowCache = {};
    function glowSprite(col) {
        if (glowCache[col]) return glowCache[col];
        const cv = mk(64, 64); if (!cv) return null;
        const g = cv.getContext('2d'), gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
        gr.addColorStop(0, '#ffffff'); gr.addColorStop(0.22, col); gr.addColorStop(0.55, col + '66'); gr.addColorStop(1, col + '00');
        g.fillStyle = gr; g.fillRect(0, 0, 64, 64); glowCache[col] = cv; return cv;
    }
    function glow(ctx, x, y, r, col, a) { const sp = glowSprite(hex6(col)); if (!sp) return; ctx.globalAlpha = a == null ? 1 : a; ctx.drawImage(sp, x - r, y - r, r * 2, r * 2); }
    function hex6(c) { if (typeof c !== 'string') return '#ffffff'; if (/^#[0-9a-f]{6}$/i.test(c)) return c.toLowerCase(); if (/^#[0-9a-f]{3}$/i.test(c)) return '#' + c[1] + c[1] + c[2] + c[2] + c[3] + c[3]; return '#ffffff'; }
    function mix(a, b, k) { const x = parseInt(hex6(a).slice(1), 16), y = parseInt(hex6(b).slice(1), 16), f = (s) => Math.round(((x >> s) & 255) * (1 - k) + ((y >> s) & 255) * k); return '#' + ((1 << 24) | (f(16) << 16) | (f(8) << 8) | f(0)).toString(16).slice(1); }

    // 図形を描く（中は色、ふちは明るく）
    function drawGlyph(ctx, g, x, y, size, rot, col, alpha, haloK) {
        const fn = GL[g] || GL.orb; ctx.save(); ctx.translate(x, y); ctx.rotate(rot || 0);
        if (haloK !== 0) { ctx.globalCompositeOperation = 'lighter'; glow(ctx, 0, 0, size * (haloK || 1.7), col, 0.55 * (alpha == null ? 1 : alpha)); }
        ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = alpha == null ? 1 : alpha;
        ctx.beginPath(); fn(ctx, size); ctx.fillStyle = col; ctx.fill(); ctx.lineWidth = Math.max(1, size * 0.1); ctx.strokeStyle = mix(col, '#ffffff', 0.75); ctx.stroke();
        ctx.restore();
    }
    // 多角形（sides<3 は円）の輪郭を作る
    function polyPath(ctx, x, y, r, sides, rot) {
        ctx.beginPath();
        if (!sides || sides < 3) { ctx.arc(x, y, Math.max(0.1, r), 0, TAU); return; }
        for (let i = 0; i < sides; i++) { const a = (rot || 0) - Math.PI / 2 + i * TAU / sides; i ? ctx.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r) : ctx.moveTo(x + Math.cos(a) * r, y + Math.sin(a) * r); }
        ctx.closePath();
    }
    // 光る線（芯は白、まわりは色）
    function neon(ctx, col, w, a, drawPath) {
        ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
        ctx.globalAlpha = 0.28 * a; ctx.strokeStyle = col; ctx.lineWidth = w * 2.6; drawPath(); ctx.stroke();
        ctx.globalAlpha = 0.85 * a; ctx.lineWidth = w; drawPath(); ctx.stroke();
        ctx.globalAlpha = a; ctx.strokeStyle = '#ffffff'; ctx.lineWidth = Math.max(1, w * 0.38); drawPath(); ctx.stroke();
        ctx.restore();
    }
    G.WSkillGfx = { GL, GLYPHS, drawGlyph, polyPath, neon, glow, mix, hex6, TAU, setCanvasFactory(f) { mk = f; for (const k in glowCache) delete glowCache[k]; } };
    if (typeof module !== 'undefined' && module.exports) module.exports = G.WSkillGfx;
})(typeof window !== 'undefined' ? window : globalThis);
