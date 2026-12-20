// ============================================================
// quest-schema.js ― クエスト発注システム：クエスト（ステージ）の設計図の「形」と「検査」。ブラウザとサーバーの両方で読む
//  ・プレイヤーが作ったクエストは、この形のデータ（def）だけで表す。サーバーは受け取るたびに sanitize() で、形・範囲・文字数を厳しく直す
//  ・ボスの技は「ステップ」の組み合わせ。ステップには、かんたん型（扇・円など）と、細かく作れる部品（範囲／弾／手下／移動／自分への効果）がある
//  ・ボスの特殊能力は「いつ（トリガー）× 何をする（ステップのリスト）」。ステップは技と同じ部品をそのまま使える
//  ・数字の上限・下限はここだけで決める（エディタの入力欄もここを見る）。実行は quest-stage.js（組み立て）と quest-boss.js（動かす）
//  ・入力項目（param）の書き方： [キー,最小,最大,初期値]（数値） / {k,type:'enum',opts:[[値,表示]],d} / {k,type:'bool',d} / {k,type:'color',d} / {k,type:'text',max,d}
// ============================================================
(function (root) {
    'use strict';
    const D = Math.PI / 180;
    const ARCH = ['chaser', 'ranged', 'charger', 'tank', 'bomber', 'swarm'];
    const ARCH_LABEL = { chaser: '追いかける', ranged: '遠くから撃つ', charger: '突進する', tank: '硬くて遅い', bomber: '爆発する', swarm: '群れる' };
    const THEMES = [{ bg: '#1e2a3a', bg2: '#101822', n: '夜の平原' }, { bg: '#3a1e1e', bg2: '#1c0e0e', n: '灼熱の大地' }, { bg: '#1e3a2c', bg2: '#0e1c14', n: '深い森' }, { bg: '#2c1e3a', bg2: '#160e1c', n: '闇の神殿' }, { bg: '#2a3a46', bg2: '#141e26', n: '氷の洞窟' }, { bg: '#3a331e', bg2: '#1c180e', n: '砂漠の遺跡' }];
    const REQS = [3000, 10000, 30000, 100000, 300000, 1000000];       // 推奨ステータス合計（敵の強さの基準）
    // ランキングの指標：クエストごとに、何で競うかを依頼者が決める
    const RANKS = { time: { label: 'クリアタイム（短いほど上位）', unit: '秒', lowBest: true, lo: 0, hi: 1e6 }, hits: { label: '被弾回数（少ないほど上位）', unit: '回', lowBest: true, lo: 0, hi: 9999 }, hpLeft: { label: '残りHP（多いほど上位）', unit: '%', lowBest: false, lo: 0, hi: 100 }, kills: { label: '手下の撃破数（多いほど上位）', unit: '体', lowBest: false, lo: 0, hi: 9999 } };
    const LIM = { name: 24, desc: 120, bossName: 16, mobName: 12, moveName: 14, abName: 14, icon: 4, moves: 6, steps: 8, mobs: 3, spawns: 12, abilities: 8, actions: 6, moveDur: 14, expand: 120, pixSize: 24,
        hpMul: [0.3, 6], dmgMul: [0.3, 3], spdMul: [0.7, 1.5], size: [0.7, 1.8], timeLimit: [3, 15], mobHp: [0.3, 5], mobAtk: [0.3, 3],
        defense: [0.2, 1.5], cdMul: [0.3, 3], enrageAt: [0, 95], stunEvery: [2, 10], ultAt: [0, 95],
        rewardCoins: 10000000, rewardItems: 5, total: [1, 100], daily: [0, 50], tests: 3, feeRate: 0.6, passLen: 12, areasPerStep: 60 };

    // ---- 入力項目の部品 ----
    const N = (k, lo, hi, d) => [k, lo, hi, d];
    const E = (k, opts, d) => ({ k: k, type: 'enum', opts: opts, d: d });
    const B = (k, d) => ({ k: k, type: 'bool', d: d });
    const C = (k) => ({ k: k, type: 'color', d: '' });
    const X = (k, max, d) => ({ k: k, type: 'text', max: max, d: d });
    const pk = (p) => (Array.isArray(p) ? p[0] : p.k);
    const T = N('t', 0, 8, 0), TELE = N('tele', 0.4, 3, 1.0), DM = N('dm', 0.3, 3, 1.0);
    const ST_OPTS = [['none', 'なし'], ['stun', 'スタン'], ['slow', '鈍足'], ['poison', '毒'], ['silence', '沈黙（スキル禁止）'], ['pull', '引き寄せ'], ['push', '吹き飛ばし'], ['tp', 'ランダム転送'], ['swap', 'ボスと位置入れ替え']];
    const STATUS = [E('st', ST_OPTS, 'none'), N('sv', 0, 400, 1.5), N('sd', 0.5, 8, 3)];
    const STEPS = {
        // ---- かんたん型 ----
        cone:   { g: 0, label: '扇（近距離の薙ぎ払い）', p: [T, N('r', 80, 700, 260), N('arc', 20, 360, 90), TELE, DM] },
        ring:   { g: 0, label: '円（自分の周り）', p: [T, N('r', 80, 500, 180), TELE, DM] },
        donut:  { g: 0, label: 'ドーナツ（内側は安全）', p: [T, N('r', 150, 800, 400), N('ri', 40, 500, 150), TELE, DM] },
        at:     { g: 0, label: '足元を狙う円', p: [T, N('r', 60, 250, 100), N('tele', 0.5, 3, 1.0), DM] },
        line:   { g: 0, label: '直線ビーム', p: [T, N('r', 200, 900, 500), N('w', 30, 200, 70), TELE, DM] },
        rain:   { g: 0, label: '降り注ぐ円', p: [T, N('n', 3, 20, 6), N('r', 50, 150, 90), TELE, DM, N('gap', 0.08, 0.5, 0.15)] },
        fan:    { g: 0, label: '扇状の弾', p: [T, N('n', 3, 15, 5), N('sp', 10, 180, 40), N('spd', 150, 500, 320), DM] },
        rad:    { g: 0, label: '全方向の弾', p: [T, N('n', 6, 36, 12), N('spd', 150, 400, 230), DM] },
        spiral: { g: 0, label: '渦巻きの弾', p: [T, N('dur', 1, 5, 2.5), N('spd', 150, 350, 230), DM, N('arms', 1, 5, 2)] },
        summon: { g: 0, label: '手下を呼ぶ（かんたん）', p: [T, N('n', 1, 6, 3)] },
        charge: { g: 0, label: '突進（予告つき）', p: [T, N('len', 300, 900, 600), N('tele', 0.5, 2, 0.8), N('dur', 0.3, 1, 0.6), N('spd', 400, 1000, 760)] },
        // ---- 細かく作る部品 ----
        area:   { g: 1, label: '🎯 範囲攻撃（予告線の形・大きさ・数・落とす場所）', p: [T,
            E('shape', [['circle', '円'], ['donut', 'ドーナツ'], ['cone', '扇'], ['line', '直線']], 'circle'),
            N('r', 40, 900, 150), N('ri', 0, 600, 80), N('arc', 10, 360, 90), N('w', 20, 300, 70), N('n', 1, 20, 1),
            E('where', [['player', 'プレイヤーの足元'], ['predict', 'プレイヤーの先読み位置'], ['boss', 'ボスの位置（扇・直線はプレイヤーへ向く）'], ['random', 'アリーナのランダム'], ['around', 'プレイヤーの周りにばらまく'], ['ringp', 'プレイヤーを囲む円状'], ['row', 'ボスからプレイヤーへの直線上に並べる'], ['fixed', '座標を指定（割合）'], ['edges', 'アリーナの四隅・縁'], ['mirror', 'プレイヤーの点対称の位置']], 'player'),
            N('spread', 0, 700, 250), N('fx', 0, 1, 0.5), N('fy', 0, 1, 0.5), N('ang', -180, 180, 0), N('fan', 0, 360, 0), N('lead', 0, 1.5, 0.6),
            N('tele', 0.3, 4, 1.0), N('gap', 0, 1.5, 0.15), N('dm', 0, 4, 1.0)].concat(STATUS, [N('stay', 0, 15, 0), N('shake', 0, 8, 3), N('rep', 1, 6, 1), N('every', 0.3, 3, 0.8), C('c')]) },
        bullets: { g: 1, label: '🔫 弾（パターン・数・速さ・大きさ・誘導）', p: [T,
            E('pattern', [['radial', '全方向'], ['fan', '扇状'], ['aimed', 'プレイヤーを狙う'], ['ringin', 'プレイヤーを囲んで内向き'], ['rainedge', '上から降らせる'], ['randdir', 'ランダムな向き'], ['spiral', '渦巻き']], 'radial'),
            N('n', 1, 60, 12), E('from', [['boss', 'ボスから'], ['random', 'アリーナのランダムな点から'], ['fixed', '座標を指定（割合）']], 'boss'), N('fx', 0, 1, 0.5), N('fy', 0, 1, 0.5),
            N('spread', 0, 360, 60), N('rad', 200, 800, 450), N('ang', -180, 180, 0), N('spd', 80, 700, 240), N('size', 4, 24, 8), N('life', 1, 8, 4), N('dm', 0, 3, 0.6),
            N('acc', -200, 400, 0), N('hom', 0, 3, 0), N('arms', 1, 6, 2), N('dur', 0.5, 6, 2)].concat(STATUS, [N('rep', 1, 6, 1), N('every', 0.3, 3, 0.8), C('c')]) },
        minion: { g: 1, label: '👾 手下を呼ぶ（数・種類・出す場所）', p: [T, N('mob', -1, 2, 0), N('n', 1, 10, 3),
            E('where', [['boss', 'ボスの周り'], ['player', 'プレイヤーの周り'], ['random', 'アリーナのランダム'], ['edges', 'アリーナの縁'], ['ringb', 'ボスを囲む円状']], 'boss'),
            N('spread', 0, 600, 140), N('hp', 0.2, 3, 0.7), N('tele', 0, 2, 0.6)] },
        move:   { g: 1, label: '🌀 ボスの移動（瞬間移動・突進・ジャンプ・入れ替わり）', p: [T,
            E('mode', [['tp_near', '瞬間移動：プレイヤーのすぐそば'], ['tp_behind', '瞬間移動：プレイヤーの背後'], ['tp_center', '瞬間移動：アリーナの中央'], ['tp_random', '瞬間移動：ランダム'], ['tp_fixed', '瞬間移動：座標を指定'], ['tp_mirror', '瞬間移動：プレイヤーの点対称'], ['dash_to', '突進移動：プレイヤーへ'], ['dash_away', '突進移動：プレイヤーから離れる'], ['leap', 'ジャンプ：プレイヤーの位置へ着地'], ['swap', 'プレイヤーと位置を入れ替える']], 'tp_near'),
            N('dist', 50, 700, 160), N('fx', 0, 1, 0.5), N('fy', 0, 1, 0.5), N('dur', 0.1, 1.5, 0.5), N('land', 0, 400, 0), N('tele', 0.3, 3, 0.8), N('dm', 0, 4, 1.0), C('c')] },
        effect: { g: 1, label: '✨ 自分への効果（回復・バリア・無敵・強化・反射・技の発動）', p: [T,
            E('ek', [['heal', '回復（最大HPの◯%）'], ['shield', 'バリア（最大HPの◯%を肩代わり）'], ['invuln', '無敵'], ['armor', '防御（受けるダメージ◯%カット）'], ['regen', '自然回復（毎秒 最大HPの◯%）'], ['dmgUp', '攻撃力アップ（+◯%）'], ['speedUp', '速さアップ（+◯%）'], ['reflect', '反射（攻撃を受けるたび、プレイヤー最大HPの◯%）'], ['cast', '別の技を発動（技の番号）'], ['announce', '叫ぶ（画面にメッセージ）']], 'heal'),
            N('v', 0.2, 200, 20), N('dur', 0, 30, 6), N('mv', 1, 6, 1), B('now', false), X('text', 24, '')] }
    };
    const STEP_ORDER = Object.keys(STEPS);
    const PARAM_LABEL = { t: '開始(秒)', r: '半径/長さ', arc: '角度', tele: '予告(秒)', dm: '威力', ri: '内側の半径', w: '幅', n: '数', gap: '1個ごとの遅れ(秒)', sp: '広がり(度)', spd: '弾の速さ', dur: '長さ(秒)', arms: '腕の数', len: '突進の長さ',
        shape: '予告線の形', where: '落とす場所', spread: 'ばらけ幅/囲む半径', fx: '横の位置(0〜1)', fy: '縦の位置(0〜1)', ang: '向きのずらし(度)', fan: '複数のときの広がり(度)', lead: '先読み(秒)', st: '当たった時の効果', sv: '効果の強さ', sd: '効果の時間(秒)', stay: '残り続ける秒数(0で爆発のみ)', shake: '画面の揺れ', rep: 'くり返す回数', every: 'くり返す間隔(秒)', c: '色',
        pattern: '弾のパターン', from: '撃つ場所', rad: '囲む半径', size: '弾の大きさ', life: '弾の寿命(秒)', acc: '加速(速さ/秒)', hom: '誘導の強さ', mob: '雑魚の番号(-1でランダム)', hp: '手下のHP倍率', mode: '移動の種類', dist: '距離', land: '着地・到着の衝撃の半径(0でなし)',
        ek: '効果', v: '効果の大きさ', mv: '技の番号', now: '今の技を中断して発動', text: 'メッセージ' };
    // 一部の項目は、特定の選択のときだけ意味がある（画面で隠すための目印。検査には使わない）
    const WHEN = { ri: { shape: ['donut'] }, arc: { shape: ['cone'] }, w: { shape: ['line'] }, fan: { shape: ['cone', 'line'] }, lead: { where: ['predict'] }, fx: { where: ['fixed'], from: ['fixed'], mode: ['tp_fixed'] }, fy: { where: ['fixed'], from: ['fixed'], mode: ['tp_fixed'] },
        spread: { where: ['around', 'ringp', 'row', 'random', 'player'], pattern: ['fan', 'aimed', 'randdir'] }, rad: { pattern: ['ringin'] }, arms: { pattern: ['spiral'] }, dur: { pattern: ['spiral'], mode: ['dash_to', 'dash_away', 'leap'] }, sv: { st: ['stun', 'slow', 'poison', 'pull', 'push', 'tp'] }, sd: { st: ['slow', 'poison', 'silence'] },
        dist: { mode: ['tp_near', 'tp_behind', 'dash_to', 'dash_away'] }, land: { mode: ['tp_near', 'tp_behind', 'tp_center', 'tp_random', 'tp_fixed', 'tp_mirror', 'dash_to', 'dash_away', 'leap'] }, tele: { mode: ['leap', 'tp_near', 'tp_behind', 'tp_center', 'tp_random', 'tp_fixed', 'tp_mirror', 'dash_to', 'dash_away'] }, dm: { mode: ['tp_near', 'tp_behind', 'tp_center', 'tp_random', 'tp_fixed', 'tp_mirror', 'dash_to', 'dash_away', 'leap'] },
        v: { ek: ['heal', 'shield', 'armor', 'regen', 'dmgUp', 'speedUp', 'reflect'] }, mv: { ek: ['cast'] }, now: { ek: ['cast'] }, text: { ek: ['announce', 'cast', 'heal', 'shield', 'invuln', 'armor', 'regen', 'dmgUp', 'speedUp', 'reflect'] } };
    const EFFECT_V = { heal: [1, 60], shield: [5, 100], armor: [10, 80], regen: [0.2, 5], dmgUp: [10, 200], speedUp: [10, 150], reflect: [1, 15] };

    // ---- 特殊能力：いつ（トリガー）----
    const TRIGGERS = {
        start:      { label: '戦闘が始まったとき', p: [] },
        hp:         { label: 'ボスのHPが◯%以下になったとき（1回だけ）', p: [N('hp', 1, 99, 50)] },
        time:       { label: '戦闘が始まって◯秒後（1回だけ）', p: [N('at', 1, 900, 60)] },
        every:      { label: '◯秒ごと', p: [N('first', 1, 300, 15), N('every', 4, 120, 20)] },
        hit:        { label: '攻撃を受けたとき（確率・クールタイムつき）', p: [N('chance', 1, 100, 15), N('cd', 2, 60, 10)] },
        playerlow:  { label: 'プレイヤーのHPが◯%以下のとき（クールタイムつき）', p: [N('hp', 5, 95, 30), N('cd', 5, 120, 30)] }
    };
    const TRIGGER_ORDER = Object.keys(TRIGGERS);
    const TRIG_LABEL = { hp: 'HP(%)', at: '開始から(秒)', first: '最初の発動(秒)', every: '間隔(秒)', chance: '確率(%)', cd: 'クールタイム(秒)' };

    const num = (v, lo, hi, def) => { v = Number(v); if (!isFinite(v)) v = def; return Math.min(hi, Math.max(lo, v)); };
    const int = (v, lo, hi, def) => Math.round(num(v, lo, hi, def));
    const r2 = (v) => Math.round(v * 100) / 100;
    const text = (s, n) => String(s == null ? '' : s).replace(/[<>&"'`\\]/g, '').replace(/[\u0000-\u001f\u007f]/g, '').trim().slice(0, n);
    const col = (c, def) => (typeof c === 'string' && /^#[0-9a-fA-F]{6}$/.test(c)) ? c.toLowerCase() : def;

    function cleanParams(specs, raw, o) {
        specs.forEach((p) => {
            const key = pk(p), v = raw[key];
            if (Array.isArray(p)) { o[key] = r2(num(v, p[1], p[2], p[3])); if (Number.isInteger(p[1]) && Number.isInteger(p[2]) && p[2] > 1 && key !== 't') o[key] = Math.round(o[key]); return; }
            if (p.type === 'enum') o[key] = p.opts.some((x) => x[0] === v) ? v : p.d;
            else if (p.type === 'bool') o[key] = !!v;
            else if (p.type === 'color') { const c = col(v, ''); if (c) o[key] = c; }
            else if (p.type === 'text') o[key] = text(v, p.max);
        });
    }
    function cleanStep(raw) {
        if (!raw || typeof raw !== 'object' || !STEPS[raw.k]) return null;
        const o = { k: raw.k }, spec = STEPS[raw.k].p;
        cleanParams(spec, raw, o);
        if (raw.k === 'donut' && o.ri > o.r - 40) o.ri = Math.max(40, o.r - 40);
        if (raw.k === 'area' && o.shape === 'donut' && o.ri > o.r - 30) o.ri = Math.max(0, o.r - 30);
        if (raw.k === 'area' && o.n * o.rep > LIM.areasPerStep) o.rep = Math.max(1, Math.floor(LIM.areasPerStep / o.n));
        if (raw.k === 'bullets' && o.pattern !== 'spiral' && o.n * o.rep > 240) o.rep = Math.max(1, Math.floor(240 / o.n));
        if (raw.k === 'effect') { const r = EFFECT_V[o.ek]; if (r) o.v = r2(num(o.v, r[0], r[1], r[0])); if (o.ek === 'invuln') o.dur = r2(num(o.dur, 1, 6, 3)); if (o.ek === 'shield') o.dur = r2(num(o.dur, 3, 20, 8)); }
        if (!('c' in o) && STEPS[raw.k].p.some((p) => pk(p) === 'c' && p.type === 'color')) { /* 色なし＝ボスの色 */ }
        else if (!('c' in o) && ['cone', 'ring', 'donut', 'at', 'line', 'rain', 'fan', 'rad', 'spiral'].indexOf(raw.k) >= 0) { const c = col(raw.c, ''); if (c) o.c = c; }
        return o;
    }
    function stepEnd(s) {
        switch (s.k) {
            case 'cone': case 'line': case 'ring': case 'donut': case 'at': return s.t + s.tele;
            case 'rain': return s.t + s.tele + s.n * s.gap;
            case 'spiral': return s.t + s.dur;
            case 'charge': return s.t + s.tele + s.dur;
            case 'area': return s.t + s.tele + (s.n - 1) * s.gap + (s.rep - 1) * s.every;
            case 'bullets': return s.t + (s.pattern === 'spiral' ? s.dur : 0) + (s.rep - 1) * s.every;
            case 'minion': return s.t + s.tele;
            case 'move': return s.t + (/^(dash|leap)/.test(s.mode) ? s.dur : 0) + (s.land > 0 ? s.tele : 0);
            default: return s.t;
        }
    }
    function cleanActions(list, max) { return (Array.isArray(list) ? list : []).slice(0, max).map(cleanStep).filter(Boolean); }
    const NO_ABILITY = { charge: 1, spiral: 1 };      // 技の中でしか動かないステップ（突進・渦巻き）は、特殊能力には入れられない
    function cleanMove(raw, stunMove) {
        if (!raw || typeof raw !== 'object' || !Array.isArray(raw.steps)) return null;
        const steps = cleanActions(raw.steps, LIM.steps);
        if (!steps.length) return null;
        const m = { name: text(raw.name, LIM.moveName) || '無名の技', rec: r2(num(raw.rec, 0.3, 3, 0.7)), steps: steps, only: !!raw.only };
        if (Math.max.apply(null, steps.map(stepEnd)) > LIM.moveDur) return null;
        if (stunMove) { const f = steps[0]; m.steps = [{ k: 'at', t: 0, r: num(f.r, 60, 250, 100), tele: Math.max(1.0, f.tele || 1.2), dm: Math.min(1.2, f.dm || 0.9) }]; m.only = false; }
        return m;
    }
    function cleanAbility(raw) {
        if (!raw || typeof raw !== 'object' || !TRIGGERS[raw.trig]) return null;
        const a = { name: text(raw.name, LIM.abName) || '特殊能力', trig: raw.trig, say: raw.say !== false };
        cleanParams(TRIGGERS[raw.trig].p, raw, a);
        a.actions = cleanActions(raw.actions, LIM.actions).filter((s) => !NO_ABILITY[s.k]);
        if (!a.actions.length) return null;
        if (Math.max.apply(null, a.actions.map(stepEnd)) > LIM.moveDur) return null;
        return a;
    }
    function cleanPix(px) {
        if (!px || typeof px !== 'object' || !Array.isArray(px.rows) || !px.pal || typeof px.pal !== 'object') return null;
        const h = px.rows.length; if (h < 4 || h > LIM.pixSize) return null;
        const chars = 'ABCDEFGHIJKLMNOP', pal = {}; let w = 0;
        for (let i = 0; i < h; i++) { if (typeof px.rows[i] !== 'string' || px.rows[i].length > LIM.pixSize) return null; w = Math.max(w, px.rows[i].length); }
        if (w < 4) return null;
        for (let i = 0; i < chars.length; i++) { const c = col(px.pal[chars[i]], ''); if (c) pal[chars[i]] = c; }
        let used = 0;
        const rows = px.rows.map((r) => { let o = ''; for (let i = 0; i < w; i++) { const ch = r[i] || '.'; if (ch !== '.' && pal[ch]) { o += ch; used++; } else o += '.'; } return o; });
        if (used < 6) return null;
        return { w: w, h: h, rows: rows, pal: pal, gripY: 0, gripX: 0, s: 1 };
    }
    function cleanMob(raw) {
        if (!raw || typeof raw !== 'object') return null;
        return { name: text(raw.name, LIM.mobName) || '手下', icon: text(raw.icon, LIM.icon) || '👾', arch: ARCH.indexOf(raw.arch) >= 0 ? raw.arch : 'chaser', color: col(raw.color, '#cc6644'), hp: r2(num(raw.hp, LIM.mobHp[0], LIM.mobHp[1], 1)), atk: r2(num(raw.atk, LIM.mobAtk[0], LIM.mobAtk[1], 1)) };
    }
    // 設計図をまるごと検査する。戻り値：{ ok: true, def } か { ok: false, message }
    function sanitize(raw) {
        if (!raw || typeof raw !== 'object') return { ok: false, message: 'クエストのデータがありません' };
        const b = raw.boss;
        if (!b || typeof b !== 'object') return { ok: false, message: 'ボスが設定されていません' };
        const moves = (Array.isArray(b.moves) ? b.moves : []).slice(0, LIM.moves).map((m) => cleanMove(m, false)).filter(Boolean);
        if (!moves.length) return { ok: false, message: 'ボスの技が1つもありません（技には、ステップを1つ以上入れてください）' };
        if (!moves.some((m) => !m.only)) return { ok: false, message: '「特殊能力からだけ使う技」ではない技が、最低1つ必要です' };
        const mobs = (Array.isArray(raw.mobs) ? raw.mobs : []).slice(0, LIM.mobs).map(cleanMob).filter(Boolean);
        const spawns = (Array.isArray(raw.spawns) ? raw.spawns : []).slice(0, LIM.spawns).map((s) => s && typeof s === 'object' ? { t: int(s.t, 0, 900, 10), mob: int(s.mob, 0, 2, 0), n: int(s.n, 1, 8, 3), every: int(s.every, 0, 120, 0), count: int(s.count, 1, 20, 1) } : null).filter(Boolean).filter((s) => s.mob < mobs.length);
        const stun = b.stun ? cleanMove(b.stun, true) : null, ult = b.ult ? cleanMove(b.ult, false) : null;
        const abilities = (Array.isArray(b.abilities) ? b.abilities : []).slice(0, LIM.abilities).map(cleanAbility).filter(Boolean);
        const def = {
            v: 2, name: text(raw.name, LIM.name) || '名もなきクエスト', desc: text(raw.desc, LIM.desc),
            theme: int(raw.theme, 0, THEMES.length - 1, 0), req: REQS.indexOf(Number(raw.req)) >= 0 ? Number(raw.req) : 30000,
            hpMul: r2(num(raw.hpMul, LIM.hpMul[0], LIM.hpMul[1], 1)), dmgMul: r2(num(raw.dmgMul, LIM.dmgMul[0], LIM.dmgMul[1], 1)), spdMul: r2(num(raw.spdMul, LIM.spdMul[0], LIM.spdMul[1], 1)),
            timeLimit: int(raw.timeLimit, LIM.timeLimit[0], LIM.timeLimit[1], 8), rankBy: RANKS[raw.rankBy] ? raw.rankBy : 'time',
            boss: { name: text(b.name, LIM.bossName) || 'ボス', icon: text(b.icon, LIM.icon) || '👹', color: col(b.color, '#c04040'), size: r2(num(b.size, LIM.size[0], LIM.size[1], 1)), stand: !!b.stand,
                defense: r2(num(b.defense, LIM.defense[0], LIM.defense[1], 1)), cdMul: r2(num(b.cdMul, LIM.cdMul[0], LIM.cdMul[1], 1)), enrageAt: int(b.enrageAt, LIM.enrageAt[0], LIM.enrageAt[1], 50), stunEvery: int(b.stunEvery, LIM.stunEvery[0], LIM.stunEvery[1], 4),
                ult1: int(b.ult1, 0, 95, 65), ult2: int(b.ult2, 0, 95, 30), ult3: int(b.ult3, 0, 95, 0),
                pix: cleanPix(b.pix), moves: moves, ult: ult, stun: stun, abilities: abilities },
            mobs: mobs, spawns: spawns
        };
        return { ok: true, def: def };
    }

    // ---- 技を、ゲームが動かすステップ（boss-moves.js と同じ形）にする ----
    const SUMMON_WHERE = { boss: 1, player: 1, random: 1, edges: 1, ringb: 1 };
    function expand(s, out) {      // くり返し（rep）と渦巻きを、時刻をずらした複数のステップに展開する
        const base = Object.assign({}, s);
        delete base.rep; delete base.every;
        if (s.k === 'area') { const p = Object.assign(base, { k: 'qarea' }); for (let i = 0; i < (s.rep || 1); i++) out.push(Object.assign({}, p, { t: s.t + i * (s.every || 0) })); return; }
        if (s.k === 'bullets') {
            const p = Object.assign(base, { k: 'qbul' });
            if (s.pattern === 'spiral') { const steps = Math.min(60, Math.max(1, Math.round(s.dur / 0.1))); for (let j = 0; j < steps; j++) out.push(Object.assign({}, p, { pattern: 'radial', n: s.arms, off: j * 0.45, t: s.t + j * 0.1, from: p.from })); return; }
            for (let i = 0; i < (s.rep || 1); i++) out.push(Object.assign({}, p, { t: s.t + i * (s.every || 0) })); return;
        }
        if (s.k === 'minion') { out.push(Object.assign(base, { k: 'qsum' })); return; }
        if (s.k === 'move') { out.push(Object.assign(base, { k: 'qmove' })); return; }
        if (s.k === 'effect') { out.push(Object.assign(base, { k: 'qfx' })); return; }
    }
    function toSteps(move) {
        const out = [];
        (move.steps || move.actions).forEach((s) => {
            const c = s.c ? { c: s.c } : {};
            switch (s.k) {
                case 'cone': out.push(Object.assign({ t: s.t, k: 'cone', r: s.r, arc: s.arc * D, tele: s.tele, dm: s.dm }, c)); break;
                case 'ring': out.push(Object.assign({ t: s.t, k: 'ring', r: s.r, tele: s.tele, dm: s.dm }, c)); break;
                case 'donut': out.push(Object.assign({ t: s.t, k: 'donut', r: s.r, ri: s.ri, tele: s.tele, dm: s.dm }, c)); break;
                case 'at': out.push(Object.assign({ t: s.t, k: 'at', r: s.r, tele: s.tele, dm: s.dm, who: 'all' }, c)); break;
                case 'line': out.push(Object.assign({ t: s.t, k: 'line', r: s.r, w: s.w, tele: s.tele, dm: s.dm }, c)); break;
                case 'rain': out.push(Object.assign({ t: s.t, k: 'rain', n: s.n, r: s.r, tele: s.tele, dm: s.dm, gap: s.gap }, c)); break;
                case 'fan': out.push(Object.assign({ t: s.t, k: 'fan', n: s.n, sp: s.sp * D, spd: s.spd, dm: s.dm }, c)); break;
                case 'rad': out.push(Object.assign({ t: s.t, k: 'rad', n: s.n, spd: s.spd, dm: s.dm }, c)); break;
                case 'spiral': out.push(Object.assign({ t: s.t, k: 'spiral', dur: s.dur, spd: s.spd, dm: s.dm, arms: s.arms }, c)); break;
                case 'summon': out.push({ t: s.t, k: 'summon', n: s.n }); break;
                case 'charge': out.push({ t: s.t, k: 'warn', r: s.len, w: 90, tele: s.tele, aim: 'l' }); out.push({ t: s.t + s.tele, k: 'dash', dur: s.dur, spd: s.spd, aim: 'l' }); break;
                default: expand(s, out);
            }
        });
        out.sort((a, b) => a.t - b.t);
        return out.slice(0, LIM.expand);
    }
    // ---- 報酬の価値（受注料の上限の計算用）----
    const RARITY_VALUE = { normal: 50, magic: 200, rare: 800, epic: 4000, legendary: 20000, mythic: 100000 };
    const TIER_VALUE = { tier1: 150, tier2: 800, tier3: 4000, tier4: 25000, tier5: 150000 };
    function itemValue(it) {
        const d = (it && it.data) || {};
        if (it.kind === 'orb') return TIER_VALUE[d.tier] || 500;
        if (it.kind === 'material') return 40 * Math.max(1, d.count | 0);
        return RARITY_VALUE[d.rarity] || 500;
    }
    function rewardValue(perCoins, items) { const n = (items || []).length; return Math.max(0, perCoins | 0) + (n ? Math.round(items.reduce((a, it) => a + itemValue(it), 0) / n) : 0); }
    const maxFee = (perCoins, items) => Math.floor(rewardValue(perCoins, items) * LIM.feeRate);
    // ランキングの値の検査（hits・hpLeft・kills はクライアントの申告なので、範囲だけ見る）
    function cleanRankValue(metric, v, timeMs) {
        const R = RANKS[metric]; if (!R) return null;
        if (metric === 'time') return Math.round(timeMs) / 1000;
        v = Number(v); if (!isFinite(v)) return null;
        return Math.round(Math.min(R.hi, Math.max(R.lo, v)) * 10) / 10;
    }

    const API = { ARCH, ARCH_LABEL, THEMES, REQS, RANKS, LIM, STEPS, STEP_ORDER, PARAM_LABEL, WHEN, EFFECT_V, TRIGGERS, TRIGGER_ORDER, TRIG_LABEL, pk, sanitize, toSteps, stepEnd, cleanStep, cleanPix, itemValue, rewardValue, maxFee, cleanRankValue };
    if (typeof module !== 'undefined' && module.exports) module.exports = API; else root.QuestSchema = API;
})(typeof window !== 'undefined' ? window : globalThis);
