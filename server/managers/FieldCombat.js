'use strict';
// ============================================================
// FieldCombat.js ― オーバーワールドの戦闘（武器・スキル）をサーバーで解決する
//
//  ・武器の通常攻撃は client/js/action-battle.js の WEAPON_ATTACKS（扇形・突き・弾・全周）を、スキルは client/js/action-skills.js の
//    ActionSkills.compute()（形＋効果＋強化 → 威力・消費・クールタイム）を、そのまま読み込んで使う。定義は1か所（アクション戦闘と共通）。
//  ・当たり判定とダメージはサーバーが決める。端末から受け取るのは「向き」と「ビルド（武器の種類・ステータス合計・装備スキル）」だけ。
//  ・強さ：与ダメージ＝（1発の基準）×武器/スキルの倍率×強さ係数。強さ係数は「プレイヤーのステータス合計 ÷ その地域の推奨合計」
//    （ステージの推奨ステータス合計と同じ物差し）。上限があるので、申告をごまかしても得られるのは最大 ×4 まで。
//  ・弾は「その場で当たる判定（ヒットスキャン）」に簡略化している（飛ぶ時間は無視）。流星・旋回・召喚・領域は、時間差のヒットとして予約する。
// ============================================================
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const CLIENT = path.join(__dirname, '../../client/js/');
let WEAPONS = {}, AS = null;
const DEFAULT_ATTACK = { label: '攻撃', kind: 'cone', range: 56, arc: 1.4, mult: 0.75, cd: 0.36, knock: 30 };

(function load() {
    try {      // 武器の表：action-battle.js の中の `const WEAPON_ATTACKS = { ... };` だけを取り出す
        const src = fs.readFileSync(CLIENT + 'action-battle.js', 'utf8');
        const a = src.indexOf('const WEAPON_ATTACKS = {'), b = src.indexOf('};', a);
        if (a >= 0 && b > a) WEAPONS = vm.runInNewContext('(' + src.slice(a + 'const WEAPON_ATTACKS = '.length, b + 1) + ')', {}, { timeout: 1000 });
    } catch (e) { console.warn('[FieldCombat] 武器の表を読めませんでした:', e.message); }
    if (!Object.keys(WEAPONS).length) WEAPONS = { sword_shield: { label: '斬り', kind: 'cone', range: 78, arc: 1.6, mult: 1.0, cd: 0.45, knock: 70 } };
    try {      // スキルの計算：action-skills.js を、ブラウザの代わりの入れ物の中で読み込む
        const src = fs.readFileSync(CLIENT + 'action-skills.js', 'utf8');
        const win = {}; const sb = { window: win, localStorage: { getItem: () => null, setItem() { } }, console: { log() { }, warn() { }, error() { } }, Math, JSON, Date, Number, String, Array, Object, isFinite };
        vm.createContext(sb); vm.runInContext(src, sb, { timeout: 2000 });
        AS = win.ActionSkills || null;
    } catch (e) { console.warn('[FieldCombat] スキルの定義を読めませんでした（スキルは無効）:', e.message); }
})();

const DEX_WEAPONS = ['katana', 'dual_swords', 'pistol', 'bow'];      // 「技量」を参照する武器
const DEPLOY_KIND = { skeleton: 'chaser', beast: 'chaser', minefield: 'mine', turret: 'turret', totem: 'totem', drone: 'drone' };      // 召喚・設置系（client/js/action-skills.js の DEPLOY と同じ）
const DEPLOY_ICON = { skeleton: '💀', beast: '🐺', minefield: '🧨', turret: '🔫', totem: '🗿', drone: '🛸' };
const SKILL_DMG_RATIO = 0.45;       // action-skills.js と同じ（スキルは火力ではなく効果が持ち味）
const ENERGY_REGEN = 0;             // 1秒あたりの自然回復。lesson.html と同じで、エネルギーは「問題に正解する」ことでたまる（FieldManager.quizAnswer）
const ATK_ENERGY_PER_SEC = 4, START_ENERGY = 40;      // 通常攻撃は、クールタイム×4 のエネルギーを使う（lesson.html と同じ）
const FX_RANGE = 1300;              // 演出を送る範囲

const angDiff = (a, b) => { let d = a - b; while (d > Math.PI) d -= 6.2832; while (d < -Math.PI) d += 6.2832; return d; };
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const energyMaxFor = (sp) => Math.round(100 + 30 * Math.log2(Math.max(1, sp / 50)));
// ---- Extend（レベルアップで振るボーナス値）：クライアントが送る合計。上限をここでも決める（client/js/extend.js と同じ）----
const EX_CAPS = { 'elAtk:fire': 0.8, 'elAtk:water': 0.8, 'elAtk:wind': 0.8, 'elAtk:thunder': 0.8, 'elAtk:earth': 0.8, 'elDef:fire': 0.5, 'elDef:water': 0.5, 'elDef:wind': 0.5, 'elDef:thunder': 0.5, 'elDef:earth': 0.5, meleeAtk: 0.8, meleeDef: 0.5, rangedAtk: 0.8, rangedDef: 0.5, areaPct: 0.6, gatherPct: 0.8, critRate: 0.4, moveSpd: 0.5, dodge: 0.35, luck: 0.6, energyUp: 0.8, energyMax: 1.5, lifesteal: 0.15, regen: 0.06, skillPct: 1.0, skillDef: 0.5, skillArea: 0.6, skillCd: 0.5, buffPow: 0.8, buffDur: 1.0, debuffPow: 0.8, debuffDur: 1.0, ultAtk: 1.0, ultDef: 0.5 };
const MELEE_DMG_BONUS = 1.35, MELEE_ENERGY_RATE = 0.6, MELEE_HIT_HEAL = 0.004, MELEE_DEF_RATE = 0.85;      // 近距離の補正：火力+35%、エネルギー消費-40%、命中で少し回復、被ダメージ-15%
const isMelee = (p) => { const W = WEAPONS[p && p.build && p.build.w]; return !!(W && W.kind !== 'proj'); };
const ex = (p, k) => (p && p.build && p.build.ex && p.build.ex[k]) || 0;
const emaxOf = (p) => Math.round(energyMaxFor((p.build && p.build.sp) || 0) * (1 + ex(p, 'energyMax')));
const skillPower = (sp) => Math.min(3, 1 + sp / 900);

// 形のあたり判定
const inCone = (m, p, a, range, arc) => {
    const dx = m.x - p.x, dy = m.y - p.y, d = Math.hypot(dx, dy);
    if (d > range + m.sz * 0.5 + 14) return false;
    if (d < m.sz * 0.6) return true;
    return Math.abs(angDiff(Math.atan2(dy, dx), a)) <= arc / 2 + Math.atan2(m.sz * 0.5, Math.max(d, 1));
};
const inLine = (m, p, a, len, width) => {
    const dx = m.x - p.x, dy = m.y - p.y, ca = Math.cos(a), sa = Math.sin(a), along = dx * ca + dy * sa, perp = Math.abs(-dx * sa + dy * ca);
    return along >= -m.sz * 0.3 && along <= len + m.sz * 0.5 && perp <= width / 2 + m.sz * 0.5;
};
const inCircle = (m, x, y, r) => Math.hypot(m.x - x, m.y - y) <= r + m.sz * 0.5;

// ---------- ビルド（端末の申告）の検査 ----------
function sanitizeBuild(b, defaultT) {
    const out = { w: 'sword_shield', T: defaultT, sp: 0, skills: [null, null, null, null], at: Date.now() };
    if (!b || typeof b !== 'object') return out;
    if (typeof b.w === 'string' && WEAPONS[b.w]) out.w = b.w;
    const T = Number(b.T); if (isFinite(T) && T > 0) out.T = Math.min(5e6, Math.round(T));
    const sp = Number(b.sp); if (isFinite(sp) && sp > 0) out.sp = Math.min(out.T, Math.round(sp));
    const cl = (v, lo, hi, d) => { v = Number(v); return isFinite(v) ? Math.max(lo, Math.min(hi, Math.round(v))) : d; };
    out.ex = {}; if (b.ex && typeof b.ex === 'object') Object.keys(EX_CAPS).forEach(k => { const v = Number(b.ex[k]); if (isFinite(v) && v > 0) out.ex[k] = Math.min(EX_CAPS[k], v); });
    out.dw = b.dw == null ? null : (b.dw ? 1 : 0); out.dx = cl(b.dx, 0, 1e6, 50); out.rar = cl(b.rar, 0, 5, 0); out.ml = cl(b.ml, 0, 20, 0); out.sl = cl(b.sl, 0, 20, 0);      // 技量・武器のレア度・武器系統の熟練・勉強の熟練
    if (AS && Array.isArray(b.sk)) {
        for (let i = 0; i < 4; i++) {
            const s = b.sk[i]; if (!s || typeof s !== 'object') continue;
            try {
                const spec = { form: String(s.form || ''), effects: Array.isArray(s.effects) ? s.effects.slice(0, 6).map(String) : ['damage'], augments: Array.isArray(s.augments) ? s.augments.slice(0, 4).map(String) : [] };
                if (Array.isArray(s.layout)) spec.layout = s.layout.slice(0, 8).map(o => ({ fw: +(o && o.fw) || 0, sd: +(o && o.sd) || 0, a: +(o && o.a) || 0, s: +(o && o.s) || 1 }));
                if (!AS.FORMS[spec.form]) continue;
                const comp = AS.compute(spec);
                if (comp && comp.params) out.skills[i] = { comp: comp, form: comp.params.form };
            } catch (e) { /* 壊れたスキルは無視 */ }
        }
    }
    return out;
}
// 端末に配る：武器の表（見た目とクールタイムの予測用）
function publicWeapons() {
    const o = {}; Object.keys(WEAPONS).forEach(k => { const w = WEAPONS[k]; o[k] = { kind: w.kind, range: w.range || w.radius || 0, arc: w.arc || 0, width: w.width || 0, cd: w.cd, label: w.label }; });
    return o;
}

// ---------- 解決のための道具（FieldManager から渡される） ----------
//  api: { nearMobs(ch,x,y,r), hit(ch,m,p,pct,crit,q), fx(ch,p,fx), heal(p,pct), buff(p,k,ms), schedule(ch,ms,fn), pf(p,zone), now() }
function create(api) {
    const weaponOf = (p) => WEAPONS[p.build && p.build.w] || DEFAULT_ATTACK;

    // 基準の1発ぶん（％）。敵の HITS_TO_KILL から決まる。強さ係数 × 向き・バフなど
    // 武器の補正：「技量」を参照する武器（刀・双剣・銃・弓）は技量が威力に効く（1ポイントで他の2.5倍）。熟練は+1.5%/Lv。熟練が足りない武器（レア度が高すぎる）は半分
    function weaponMul(p) {
        const b = p.build || {}, dexW = b.dw != null ? !!b.dw : DEX_WEAPONS.indexOf(b.w) >= 0, Wk = WEAPONS[b.w]; let k = 1 + 0.015 * (b.ml | 0);
        k *= 1 + ((Wk && Wk.kind === 'proj') ? ex(p, 'rangedAtk') : ex(p, 'meleeAtk'));      // 近距離／遠距離の攻撃力
        if (Wk && Wk.kind !== 'proj') k *= MELEE_DMG_BONUS;      // 近距離は敵に近づくぶんリスクが高いので、威力を上乗せ
        if (dexW && b.T > 0) k *= Math.max(0.6, Math.min(8, (b.T + ((b.dx == null ? 50 : b.dx) - 50) * 2.5) / b.T));
        const need = b.rar >= 5 ? 19 : [0, 3, 7, 11, 15][b.rar | 0] || 0; if ((b.ml | 0) < need) k *= 0.5;
        return k;
    }
    function dmgOf(m, p, mult, crit, isSkill) {
        const unit = 100 / m.hk, pf = api.pf(p, m.zq != null ? m.zq : m.zone) * (isSkill ? 1 : weaponMul(p)), emp = (p.buf && p.buf.emp > api.now()) ? 1.15 : 1;
        return Math.max(0.15, Math.min(100, unit * mult * pf * emp * (0.9 + Math.random() * 0.2) * (crit ? 1.8 : 1) * (m.shatter > api.now() ? 1.15 : 1)));
    }
    function pushBack(m, p, px) {      // 押し返す／引き寄せる（巣から離れすぎない範囲で）
        const dx = m.x - p.x, dy = m.y - p.y, d = Math.hypot(dx, dy) || 1, nx = m.x + dx / d * px, ny = m.y + dy / d * px;
        if (Math.hypot(nx - m.hx, ny - m.hy) < m.lr * 0.9) { if (m.box) { m.x = clamp(nx, m.box.x, m.box.x + m.box.w); m.y = clamp(ny, m.box.y, m.box.y + m.box.h); } else { m.x = nx; m.y = ny; } }
    }

    // ----- 通常攻撃（武器） -----
    function weaponAttack(ch, p, aim, q) {
        const now = api.now(); let W = weaponOf(p);
        { const am = 1 + ex(p, 'areaPct'); if (am > 1) W = Object.assign({}, W, { range: W.range && W.range * am, radius: W.radius && W.radius * am, width: W.width && W.width * am }); }      // 範囲影響力
        if (now - p.lastAtk < W.cd * 1000 * 0.85) return;
        // エネルギー：通常攻撃でも消費する。足りなければ撃てない（問題に正解して回復する）
        const emax = emaxOf(p);
        p.energy = Math.min(emax, (p.energy == null ? Math.min(emax, START_ENERGY) : p.energy) + (now - (p.eAt || now)) / 1000 * ENERGY_REGEN); p.eAt = now;
        const cost = Math.max(1, Math.round(W.cd * ATK_ENERGY_PER_SEC * (W.kind === 'proj' ? 1 : MELEE_ENERGY_RATE) * 10) / 10);
        if (p.energy < cost) { p.lastAtk = now - W.cd * 600; api.energy(p, p.energy, emax, 'energy'); return; }
        p.energy -= cost; api.energy(p, p.energy, emax, '');
        p.lastAtk = now;
        let range = W.range || W.radius || 60, targets = [];
        const near = api.nearMobs(ch, p.x, p.y, (W.kind === 'proj' ? W.range : range) + 120);
        if (W.kind === 'cone') near.forEach(m => { if (inCone(m, p, aim, W.range, W.arc)) targets.push(m); });
        else if (W.kind === 'line') near.forEach(m => { if (inLine(m, p, aim, W.range, W.width)) targets.push(m); });
        else if (W.kind === 'ring') near.forEach(m => { if (inCircle(m, p.x, p.y, W.radius)) targets.push(m); });
        else if (W.kind === 'proj') {
            if (W.homing) { let best = null, bd = Infinity; near.forEach(m => { const d = Math.hypot(m.x - p.x, m.y - p.y); if (d < W.range && d < bd) { best = m; bd = d; } }); if (best) targets.push(best); }
            else near.forEach(m => { if (inLine(m, p, aim, W.range, (W.radius || 8) * 2)) targets.push(m); });
            targets.sort((a, b) => Math.hypot(a.x - p.x, a.y - p.y) - Math.hypot(b.x - p.x, b.y - p.y));
            targets = targets.slice(0, 1 + (W.pierce | 0));      // 貫通しない弾は、最初に当たる1体だけ
        }
        api.fx(ch, p, { k: W.kind === 'cone' ? 'c' : W.kind === 'ring' ? 'r' : 'l', a: aim, r: range, w: W.width || (W.radius ? W.radius * 2 : 0), arc: W.arc || 0, t: 0 });
        const times = W.double ? 2 : 1; let drained = 0;
        let healed = 0;
        targets.slice(0, 8).forEach(m => {
            const crit = Math.random() < ((W.crit || 0) + 0.1 + ex(p, 'critRate'));
            const d = api.hit(ch, m, p, dmgOf(m, p, (W.mult || 1) * times, crit), crit, q);
            { const ls = ex(p, 'lifesteal'); if (ls > 0) api.heal(p, ls * 0.02); }      // ライフスティール
            if (W.kind !== 'proj' && d > 0 && healed < 4) { healed++; api.heal(p, MELEE_HIT_HEAL); }      // 近距離：当てるほど少し回復
            if (d > 0) { if (W.knock && m.kind < 2) pushBack(m, p, Math.min(60, W.knock * 0.35)); drained += d; }
        });
        if (W.lifesteal && drained > 0) api.heal(p, Math.min(0.05, drained * 0.0006 * W.lifesteal * 10));
    }

    // ----- スキル -----
    function applyEffects(ch, m, p, effects, hitPct) {
        const now = api.now(), boss = m.kind >= 2, dd = 1 + ex(p, 'debuffDur'), dp = 1 + ex(p, 'debuffPow');      // デバフ効果時間・効果上昇
        hitPct *= dp;
        effects.forEach(e => {
            switch (e) {
                case 'burn': addDot(m, p, hitPct * 0.35, 3000 * dd, now); break;
                case 'poison': addDot(m, p, hitPct * 0.28, 4000 * dd, now); break;
                case 'soulburn': addDot(m, p, hitPct * 0.7, 3000 * dd, now); break;
                case 'frostbite': addDot(m, p, hitPct * 0.3, 3000 * dd, now); m.slow = now + 2500 * dd; break;
                case 'freeze': m.slow = now + (boss ? 1200 : 2000) * dd; break;
                case 'stun': m.stun = now + (boss ? 300 : 1000) * dd; break;
                case 'petrify': m.stun = now + (boss ? 400 : 1600) * dd; break;
                case 'chronowarp': m.stun = now + (boss ? 500 : 2500) * dd; break;
                case 'weaken': m.weak = now + 3000 * dd; break;
                case 'blind': m.blind = now + 2500 * dd; break;
                case 'shatter': m.shatter = now + 3000 * dd; break;
                case 'knockback': if (!boss) pushBack(m, p, 80); break;
                case 'gravity': if (!boss) pushBack(m, p, -90); break;
                default: break;
            }
        });
    }
    function addDot(m, p, dps, ms, now) { if (!m.dots) m.dots = []; if (m.dots.length < 6) m.dots.push({ dps: dps, until: now + ms, by: p.id }); }
    function applySelf(p, effects) {
        const now = api.now();
        effects.forEach(e => {
            const bd = 1 + ex(p, 'buffDur'), bp = 1 + ex(p, 'buffPow');      // バフ効果時間・効果上昇
            if (e === 'fortify') api.buff(p, 'fort', 3000 * bd);
            else if (e === 'haste') api.buff(p, 'haste', 3000 * bd);
            else if (e === 'empower') api.buff(p, 'emp', 3000 * bd);
            else if (e === 'barrier') { p.barrier = 0.25 * bp; p.barrierUntil = now + 8000 * bd; api.buff(p, 'barrier', 8000 * bd); }
            else if (e === 'regenerate') for (let i = 1; i <= 4 * Math.round(bd); i++) api.schedule(p.ch, i * 1000, () => api.heal(p, 0.03 * bp));
        });
    }

    // 1ヒット：ダメージ＋状態異常＋吸収
    function skillHit(ch, m, p, params, mult, q, healBox) {
        const crit = Math.random() < 0.1 + ex(p, 'critRate');
        const fx = params.effects || ['damage'];
        let mm = mult * (fx.indexOf('explosion') >= 0 ? 1.2 : 1);
        const d = api.hit(ch, m, p, dmgOf(m, p, mm * SKILL_DMG_RATIO * skillPower(p.build.sp) * (1 + ex(p, 'skillPct')) * (1 + (params.element ? ex(p, 'elAtk:' + params.element) : 0)), crit, true), crit, q);
        if (d > 0) {
            applyEffects(ch, m, p, fx, d);
            const dr = fx.indexOf('voidrend') >= 0 ? 2.5 : (fx.indexOf('drain') >= 0 ? 1 : 0);
            if (dr && healBox.v < 0.12) { const h = Math.min(0.12 - healBox.v, d * 0.0008 * dr * 10); healBox.v += h; api.heal(p, h); }
        }
        return d;
    }

    function castSkill(ch, p, slot, aim, tx, ty, q) {
        const sk = p.build && p.build.skills[slot]; if (!sk || !AS) return { ok: false, why: 'none' };
        const now = api.now(), c = sk.comp; let pr = c.params;
        { const am = 1 + ex(p, 'areaPct') + ex(p, 'skillArea'); if (am > 1) pr = Object.assign({}, pr, { radius: pr.radius && pr.radius * am, range: pr.range && pr.range * am }); }      // 範囲影響力・スキル範囲影響力
        if (!p.skillCd) p.skillCd = [0, 0, 0, 0];
        if (now < p.skillCd[slot]) return { ok: false, why: 'cd' };
        // エネルギー：自然に回復し、スキルで消費する
        const emax = emaxOf(p);
        p.energy = Math.min(emax, (p.energy == null ? Math.min(emax, START_ENERGY) : p.energy) + (now - (p.eAt || now)) / 1000 * ENERGY_REGEN); p.eAt = now;
        if (p.energy < c.cost) return { ok: false, why: 'energy', e: Math.round(p.energy), max: emax };
        p.energy -= c.cost; p.skillCd[slot] = now + c.cooldown * 1000 * 0.9 * (1 - ex(p, 'skillCd'));
        const healBox = { v: 0 }, form = pr.form, base = (pr.baseMult || 1) * (pr.dmgMult || 1), count = pr.count || 1;
        const fxs = pr.effects || ['damage'], selfOnly = fxs.every(e => ['fortify', 'haste', 'regenerate', 'empower', 'barrier'].indexOf(e) >= 0);
        const near = api.nearMobs(ch, p.x, p.y, 900);
        const hitSet = (list, mult) => list.forEach(m => skillHit(ch, m, p, pr, mult, q, healBox));
        const show = (o) => api.fx(ch, p, Object.assign({ f: form, el: pr.element || '' }, o));
        applySelf(p, fxs);
        if (selfOnly) { show({ k: 'o', a: aim, r: 60, t: 0 }); }
        else if (form === 'projectile') {
            for (let i = 0; i < count; i++) {
                const a = aim + (count > 1 ? (i - (count - 1) / 2) * (pr.spread || 0.2) : 0), pierce = pr.pierce || 0;
                let list = near.filter(m => inLine(m, p, a, pr.range || 640, (pr.radius || 11) * 2)).sort((x, y) => Math.hypot(x.x - p.x, x.y - p.y) - Math.hypot(y.x - p.x, y.y - p.y)).slice(0, 1 + pierce);
                hitSet(list, base); show({ k: 'l', a: a, r: pr.range || 640, w: (pr.radius || 11) * 2 });
            }
        } else if (form === 'laser') {
            for (let i = 0; i < count; i++) {
                const a = aim + (count > 1 ? (i - (count - 1) / 2) * (pr.spread || 0.26) : 0);
                hitSet(near.filter(m => inLine(m, p, a, pr.length || 440, pr.width || 24)), base); show({ k: 'l', a: a, r: pr.length || 440, w: pr.width || 24 });
            }
        } else if (form === 'slash') {
            hitSet(near.filter(m => inCone(m, p, aim, pr.radius || 135, pr.arc || 3.3)), base * count); show({ k: 'c', a: aim, r: pr.radius || 135, arc: pr.arc || 3.3 });
        } else if (form === 'nova') {
            hitSet(near.filter(m => inCircle(m, p.x, p.y, pr.radius || 150)), base * count); show({ k: 'r', a: aim, r: pr.radius || 150 });
        } else if (form === 'thrust') {
            hitSet(near.filter(m => inLine(m, p, aim, pr.length || 300, pr.width || 34)), base * count); show({ k: 'l', a: aim, r: pr.length || 300, w: pr.width || 34 });
        } else if (form === 'flash') {
            const dist = pr.dist || 340; hitSet(near.filter(m => inLine(m, p, aim, dist, pr.width || 56)), base * count); show({ k: 'l', a: aim, r: dist, w: pr.width || 56 });
            p.dashAllow = { amt: dist + 60, until: now + 1200 };      // 一気に移動する（その間の大きな移動は、ワープ補正の対象外にする）
        } else if (form === 'meteor') {
            const R = pr.range || 560; let dx = (isFinite(tx) ? tx : p.x + Math.cos(aim) * 260) - p.x, dy = (isFinite(ty) ? ty : p.y + Math.sin(aim) * 260) - p.y; const dd = Math.hypot(dx, dy) || 1; if (dd > R) { dx = dx / dd * R; dy = dy / dd * R; }
            for (let i = 0; i < count; i++) {
                const cx = p.x + dx + (i ? (Math.random() * 2 - 1) * 120 : 0), cy = p.y + dy + (i ? (Math.random() * 2 - 1) * 120 : 0);
                api.schedule(ch, (pr.delay || 0.55) * 1000 + i * (pr.stagger || 0.25) * 1000, () => {
                    hitSet(api.nearMobs(ch, cx, cy, (pr.radius || 85) + 80).filter(m => inCircle(m, cx, cy, pr.radius || 85)), base);
                    api.fx(ch, p, { f: form, k: 'm', x: cx, y: cy, r: pr.radius || 85, t: 0, el: pr.element || '' });
                });
            }
        } else if (form === 'orbit') {
            const ticks = Math.floor((pr.duration || 3) / (pr.tick || 0.4)); show({ k: 'o', a: aim, r: pr.orbitR || 95, d: pr.duration || 3 });
            for (let i = 1; i <= ticks; i++) api.schedule(ch, i * (pr.tick || 0.4) * 1000, () => hitSet(api.nearMobs(ch, p.x, p.y, (pr.orbitR || 95) + 80).filter(m => inCircle(m, p.x, p.y, (pr.orbitR || 95) + 12)), base * Math.min(3, (pr.orbs || 2) / 2)));
        } else if (form === 'domain') {
            const ticks = Math.floor((pr.duration || 9) / (pr.tick || 0.8)), cx = p.x, cy = p.y; show({ k: 'o', a: aim, r: pr.radius || 280, d: pr.duration || 9 });
            for (let i = 1; i <= ticks; i++) api.schedule(ch, i * (pr.tick || 0.8) * 1000, () => hitSet(api.nearMobs(ch, cx, cy, (pr.radius || 280) + 80).filter(m => inCircle(m, cx, cy, pr.radius || 280)), base * count));
        } else if (form === 'barrage') {
            let best = null, bd = Infinity; near.forEach(m => { const d = Math.hypot(m.x - p.x, m.y - p.y); if (d < (pr.range || 760) && d < bd) { best = m; bd = d; } });
            if (best) { show({ k: 'o', a: aim, r: pr.ringR || 170 }); for (let w = 0; w < (pr.waves || 3); w++) api.schedule(ch, w * (pr.waveGap || 0.13) * 1000 + 300, () => { if (!best.dead) skillHit(ch, best, p, pr, base * (pr.bullets || 20) * count, q, healBox); }); }
        } else if (DEPLOY_KIND[form]) {
            // 召喚・設置系：骸骨・召喚獣（敵を追う）／地雷原（敵が近づくと爆発）／固定砲台（動かず撃つ）／トーテム（まわりに一定間隔でダメージ）／ドローン（自分のまわりから撃つ）
            // 召喚物のExtend：HP・防御＝長持ち／スピード＝攻撃間隔が短い／範囲＝射程・爆発・範囲／攻撃力＝威力
            const kd = DEPLOY_KIND[form], ic = DEPLOY_ICON[form], pcs = (pr.pieces && pr.pieces.length) ? pr.pieces : [{ fw: 0, sd: 0 }], c0 = Math.cos(aim), s0 = Math.sin(aim);
            const life = (pr.duration || 10) * (1 + 0.5 * (ex(p, 'sumHp') + 0.5 * ex(p, 'sumDef'))), spdK = 1 + ex(p, 'sumSpd'), sr = 1 + ex(p, 'sumArea'), sa = 1 + ex(p, 'sumAtk'), cd = (pr.atkCd || pr.tick || 1) / spdK;
            const pos = pcs.map(q => ({ x: p.x + q.fw * c0 - q.sd * s0, y: p.y + q.fw * s0 + q.sd * c0 }));
            const nearest = (x, y, R) => { let best = null, bd = R; api.nearMobs(ch, x, y, R + 60).forEach(m => { const d = Math.hypot(m.x - x, m.y - y) - m.sz * 0.5; if (d < bd) { bd = d; best = m; } }); return best; };
            if (kd === 'mine') {
                const alive = pos.map(() => true), arm = pr.arm || 0.7, trig = (pr.trig || 38) * sr, blast = (pr.blast || 100) * sr, step = 0.3, n = Math.floor(life / step);
                show({ k: 'o', x: p.x, y: p.y, r: 40, d: 0.4, ic: '' });
                for (let i = 1; i <= n; i++) api.schedule(ch, i * step * 1000, () => pos.forEach((q, j) => {
                    if (!alive[j]) return; if ((i - 1) % 3 === 0) show({ k: 'o', x: q.x, y: q.y, r: 16 * sr, d: 1.0, ic: ic });      // 見た目は約1秒ごと（通信を減らす）
                    if (i * step < arm) return;
                    if (api.nearMobs(ch, q.x, q.y, trig + 90).some(m => Math.hypot(m.x - q.x, m.y - q.y) <= trig + m.sz * 0.5)) {
                        alive[j] = false; hitSet(api.nearMobs(ch, q.x, q.y, blast + 90).filter(m => Math.hypot(m.x - q.x, m.y - q.y) <= blast + m.sz * 0.5), base * sa);
                        api.fx(ch, p, { f: form, k: 'm', x: q.x, y: q.y, r: blast, t: 0, el: pr.element || '' });
                    }
                }));
            } else {
                const ticks = Math.floor(life / cd);
                for (let i = 1; i <= ticks; i++) api.schedule(ch, i * cd * 1000, () => {
                    pos.forEach((q, j) => {
                        if (kd === 'turret') {
                            const tx = q.x, ty = q.y, t = nearest(tx, ty, (pr.range || 520) * sr); show({ k: 'o', x: tx, y: ty, r: 20 * sr, d: cd * 1.3, ic: ic });
                            if (t) { const a = Math.atan2(t.y - ty, t.x - tx); skillHit(ch, t, p, pr, base * sa, q, healBox); show({ k: 'l', x: tx, y: ty, a: a, r: Math.hypot(t.x - tx, t.y - ty), w: 8 }); }
                        } else if (kd === 'totem') {
                            const R = (pr.radius || 170) * sr; show({ k: 'o', x: q.x, y: q.y, r: R, d: cd * 1.1, ic: ic });
                            hitSet(api.nearMobs(ch, q.x, q.y, R + 90).filter(m => Math.hypot(m.x - q.x, m.y - q.y) <= R + m.sz * 0.5), base * sa);
                        } else if (kd === 'drone') {
                            const an = (i * 0.9) + j * Math.PI * 2 / pcs.length, ox = p.x + Math.cos(an) * 70, oy = p.y + Math.sin(an) * 70 - 20, t = nearest(ox, oy, (pr.range || 600) * sr);
                            show({ k: 'o', x: ox, y: oy, r: 14, d: cd * 1.3, ic: ic });
                            if (t) { const a = Math.atan2(t.y - oy, t.x - ox); skillHit(ch, t, p, pr, base * sa, q, healBox); show({ k: 'l', x: ox, y: oy, a: a, r: Math.hypot(t.x - ox, t.y - oy), w: 5 }); }
                        } else {      // 骸骨・召喚獣：自分のまわりの敵を追いかけて殴る（見た目は、殴っている敵のところに出る）
                            const t = nearest(p.x, p.y, 420 * sr); if (!t) return;
                            skillHit(ch, t, p, pr, base * sa, q, healBox); show({ k: 'o', x: t.x, y: t.y, r: 24 * (pr.big || 1), d: cd * 1.1, ic: ic });
                        }
                    });
                });
            }
        } else if (form === 'summon') {
            // 召喚物のExtend：HP・防御＝長持ち（時間+）／スピード＝攻撃間隔が短い／範囲＝敵を見つける範囲／攻撃力＝威力
            const sd = (pr.duration || 10) * (1 + 0.5 * (ex(p, 'sumHp') + 0.5 * ex(p, 'sumDef'))), sc = (pr.atkCd || 1.1) / (1 + ex(p, 'sumSpd')), sr = 420 * (1 + ex(p, 'sumArea')), sa = 1 + ex(p, 'sumAtk');
            const ticks = Math.floor(sd / sc); show({ k: 'o', a: aim, r: 80 * (1 + ex(p, 'sumArea')), d: sd });
            for (let i = 1; i <= ticks; i++) api.schedule(ch, i * sc * 1000, () => { let best = null, bd = Infinity; api.nearMobs(ch, p.x, p.y, sr).forEach(m => { const d = Math.hypot(m.x - p.x, m.y - p.y); if (d < bd) { best = m; bd = d; } }); if (best) skillHit(ch, best, p, pr, base * count * sa, q, healBox); });
        } else {      // 職業専用の形など：衝撃波として扱う
            hitSet(near.filter(m => inCircle(m, p.x, p.y, 150)), base); show({ k: 'r', a: aim, r: 150 });
        }
        return { ok: true, e: Math.round(p.energy), max: emax, cd: Math.round(c.cooldown * 1000 * 0.9 * (1 - ex(p, 'skillCd'))) };
    }

    // 必殺技（R）：ゲージ100で、自分のまわりに大爆発（武器の威力×8）＋HP30%回復＋1.2秒の無敵
    function ultimate(ch, p, q) {
        const now = api.now(); if ((p.ult || 0) < 100 || !p.build) return { ok: false };
        p.ult = 0; p.inv = Math.max(p.inv || 0, now + 1200);
        const W = WEAPONS[p.build.w] || {}, R = 400;
        api.fx(ch, p, { k: 'r', a: 0, r: R, w: R * 2, arc: 0, t: 0, ult: 1 });
        api.nearMobs(ch, p.x, p.y, R).forEach(m => { if (Math.hypot(m.x - p.x, m.y - p.y) <= R + m.sz * 0.5) api.hit(ch, m, p, dmgOf(m, p, (W.mult || 1) * 8 * (1 + ex(p, 'ultAtk')), true), true, q); });
        api.heal(p, 0.3); p.ultDefUntil = now + 6000;      // 必殺技のあと6秒は、必殺技防御力が効く
        return { ok: true };
    }
    return { weaponAttack, castSkill, ultimate };
}

module.exports = { create, isMelee, MELEE_DEF_RATE, sanitizeBuild, publicWeapons, energyMaxFor, emaxOf, ex, WEAPONS: () => WEAPONS, hasSkills: () => !!AS };
