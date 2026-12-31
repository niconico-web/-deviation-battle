// ============================================================
// School Battle
// level-design.js（レベルデザイン調整 2026-12-30）
//  ・リスクリターン／ワクワク感のための共通ロジックをここに集約する
//  ・保存先は武器庫データ HW.load().levelDesign（旧データには無いのでデフォルト補完）
//  ・数字を変えたいときは、このファイルの上の定数だけ触ればよい
// ============================================================
(function (global) {
    'use strict';

    // ---- 調整用の数字 ----
    const DIFF_REWARD = [1, 2, 4, 8, 16];        // 難易度ごとの報酬倍率（ノーマル〜インフェルノ）
    const DIFF_DROP_MIN = [null, 'magic', 'rare', 'epic', 'legendary'];   // 難易度限定ドロップ枠の最低レア度
    const STREAK_STEPS = [1, 1.5, 2, 3];         // 連勝チャレンジ：連続クリア数→報酬倍率
    const EARLY_BONUS = [3, 2, 1, 1];            // シーズン週ごとの初クリア先行ボーナス
    const UNDERDOG_CAP = 3;                      // 格上挑戦ボーナスの上限
    const FIRST_CLEAR_COIN_MUL = 2;              // 初回クリアのコイン倍率（格上ボーナスと併用）
    const RARE_SPAWN_CHANCE = 0.02;              // 黄金スライム等のレア出現率（出現グループごと）
    const INSPIRATION_CHANCE = 0.15;             // 勉強完走時の「ひらめき」抽選率
    const INSPIRATION_DAILY_CAP = 3;             // ひらめきの1日上限
    const CHALLENGE_STUDY_MUL = 1.5;             // 集中チャレンジ完走時の報酬倍率
    const FEVER_STREAK = 5;                      // 連続正解フィーバーの発動条件
    const FEVER_SEC = 15;                        // フィーバー持続秒
    const FEVER_DMG_MUL = 1.5;                   // フィーバー中の与ダメージ倍率
    const REVERSE_CHANCE = 0.25;                 // ボス戦で「逆転の一問」になる確率（出題ごと）
    const REVERSE_DMG_RATE = 0.08;               // 逆転の一問：ボス最大HPのこの割合の大ダメージ
    const WEAK_OPEN_SEC = 10;                    // クイズ正解でボスの弱点が開く秒数（終盤）
    const FOLLOW_SCALE_RATE = 0.5;               // 追随スケーリング：パーティ平均が推奨を超えた分を敵に反映する割合

    // ---- 敵の技の難易度スケーリング ----
    // HP・ダメージ倍率（stage-data.js の DIFFS）とは別に、「よけづらさ」を難易度で変える。
    // bulletSpeed: 弾速／range: 弾・範囲攻撃・近接リーチの大きさ／telegraph: 予告・溜め時間
    // cooldown: 攻撃間隔／extraProjectiles: 扇状・全方位などの追加弾数／homing: 狙撃系の追尾角速度(rad/s)
    const ENEMY_TECHNIQUE = {
        'イージー':       { bulletSpeed: 0.92, range: 0.95, telegraph: 1.08, cooldown: 1.05, extraProjectiles: 0, homing: 0 },
        'ノーマル':       { bulletSpeed: 1.00, range: 1.00, telegraph: 1.00, cooldown: 1.00, extraProjectiles: 0, homing: 0 },
        'ハード':         { bulletSpeed: 1.15, range: 1.15, telegraph: 0.85, cooldown: 0.90, extraProjectiles: 0, homing: 0 },
        'ナイトメア':     { bulletSpeed: 1.30, range: 1.30, telegraph: 0.70, cooldown: 0.80, extraProjectiles: 1, homing: 0 },
        'エクストリーム': { bulletSpeed: 1.45, range: 1.40, telegraph: 0.60, cooldown: 0.70, extraProjectiles: 2, homing: 0.35 },
        'インフェルノ':   { bulletSpeed: 1.60, range: 1.50, telegraph: 0.50, cooldown: 0.60, extraProjectiles: 3, homing: 0.70 }
    };
    // ステージ側の伸び。序盤 ilvl1〜5 は基準のまま（前の難易度を維持）で、ilvl46 で最大になる。
    const TECH_STAGE = { bulletSpeed: 0.18, range: 0.15, telegraph: -0.18, cooldown: -0.15, homing: 0.25 };
    function enemyTechnique(diffName, ilvl, world) {
        const base = ENEMY_TECHNIQUE[diffName] || ENEMY_TECHNIQUE['ノーマル'];
        const byWorld = world ? 1 + (Math.max(1, world) - 1) * 10 : 1;
        const lv = Math.max(num(ilvl) || 1, byWorld);
        const t = Math.max(0, Math.min(1, (lv - 5) / 41));
        return {
            bulletSpeed: base.bulletSpeed * (1 + TECH_STAGE.bulletSpeed * t),
            range: base.range * (1 + TECH_STAGE.range * t),
            telegraph: base.telegraph * (1 + TECH_STAGE.telegraph * t),
            cooldown: base.cooldown * (1 + TECH_STAGE.cooldown * t),
            extraProjectiles: base.extraProjectiles + (lv >= 36 ? 2 : (lv >= 21 ? 1 : 0)),
            homing: base.homing * (1 + TECH_STAGE.homing * t),
            stageT: t
        };
    }

    // ---- シーズンの加護（開始時にランダム3択から1つ選ぶ。シーズン中有効）----
    const BLESSINGS = [
        { id: 'coin',    icon: '🪙', name: '黄金の加護',   desc: 'ステージのコイン報酬 +50%', coinMul: 1.5 },
        { id: 'grit',    icon: '💪', name: '不屈の加護',   desc: '敗北時のコイン報酬 2倍', defeatCoinMul: 2 },
        { id: 'drop',    icon: '🎁', name: '幸運の加護',   desc: 'ドロップのレア度補正 +1.0', luck: 1.0 },
        { id: 'study',   icon: '📚', name: '学びの加護',   desc: '勉強XP・成長 +20%', studyMul: 1.2 },
        { id: 'power',   icon: '⚔️', name: '猛攻の加護',   desc: '与ダメージ +15%', dmgMul: 1.15 },
        { id: 'guard',   icon: '🛡️', name: '守護の加護',   desc: '回復効果 +30%', healMul: 1.3 },
        { id: 'quiz',    icon: '💡', name: '閃きの加護',   desc: 'クイズ正解のエネルギー +50%', quizEnergyMul: 1.5 },
        { id: 'streak',  icon: '🔥', name: '連勝の加護',   desc: '連勝チャレンジの倍率が1段階早く上がる', streakBoost: 1 }
    ];

    // ---- シーズン特殊ルール（シーズンごとに1つ。定義表で切替可能）----
    const SEASON_RULES = [
        { id: 'quiz_season', icon: '💡', name: '閃きの季節', desc: 'クイズ正解のエネルギーが2倍。勉強の腕前が火力になるシーズン。', quizEnergyMul: 2 },
        { id: 'gold_season', icon: '🪙', name: '黄金の季節', desc: 'ステージのコイン報酬が1.5倍。', coinMul: 1.5 },
        { id: 'swift_season', icon: '💨', name: '疾風の季節', desc: '敵が速い（移動速度+20%）が、クリアコインが2倍。', enemySpdMul: 1.2, coinMul: 2 },
        { id: 'luck_season', icon: '🍀', name: '幸運の季節', desc: 'ドロップのレア度補正 +1.5。レア出現率も2倍。', luck: 1.5, rareMul: 2 }
    ];

    // ---- 隠しステージ・隠しボス（シーズンごとに最初の発見者を公表。条件は未公表、噂で匂わせる）----
    // 解放条件は内部のみ：ボスラッシュを難易度ナイトメアでクリアすること。
    const HIDDEN_RUMOR = '悪夢の中で連戦を制した者だけが、扉の在り処を知るらしい…';
    const HIDDEN_RUSH_DIFF_NAME = 'ナイトメア';

    const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"' : '&quot;' }[c]));
    const num = v => (typeof v === 'number' && isFinite(v)) ? v : 0;

    // ---------- 保存（武器庫データに相乗り。無ければ localStorage 単体）----------
    let stateCache = null, stateCacheAt = 0;
    function loadState() {
        // 与ダメージ計算など高頻度で呼ばれるため、2秒キャッシュする
        if (stateCache && Date.now() - stateCacheAt < 2000) return stateCache;
        let st;
        try {
            if (global.HW && HW.load) { const h = HW.load(); st = norm(h.levelDesign); }
        } catch (e) { /* HWが無いページでは下へ */ }
        if (!st) { try { st = norm(JSON.parse(localStorage.getItem('sbLevelDesign') || 'null')); } catch (e) { st = norm(null); } }
        stateCache = st; stateCacheAt = Date.now();
        return st;
    }
    function saveState(st) {
        stateCache = st; stateCacheAt = Date.now();
        try {
            if (global.HW && HW.load && HW.save) { const h = HW.load(); h.levelDesign = st; HW.save(h); return; }
        } catch (e) { /* 下へ */ }
        try { localStorage.setItem('sbLevelDesign', JSON.stringify(st)); } catch (e) { /* 保存できない環境 */ }
    }
    function norm(d) {
        d = (d && typeof d === 'object') ? d : {};
        if (typeof d.streak !== 'number') d.streak = 0;                 // 連勝チャレンジの連続クリア数
        if (!d.blessing || typeof d.blessing !== 'object') d.blessing = {};   // seasonId -> blessingId
        if (!d.firstClears || typeof d.firstClears !== 'object') d.firstClears = {};  // stageId -> 時刻
        if (!d.seenItems || typeof d.seenItems !== 'object') d.seenItems = {};        // 初入手チェック用（武器baseId等）
        if (!d.seenEnemies || typeof d.seenEnemies !== 'object') d.seenEnemies = {};  // 図鑑：発見した敵
        if (!d.inspiration || typeof d.inspiration !== 'object') d.inspiration = { date: '', count: 0 };
        if (!d.titles || !Array.isArray(d.titles)) d.titles = [];       // 限定称号
        if (!d.weeklyClaimed || typeof d.weeklyClaimed !== 'object') d.weeklyClaimed = {};
        if (!d.hiddenFound || typeof d.hiddenFound !== 'object') d.hiddenFound = {};
        return d;
    }

    // ---------- 基本ヘルパー ----------
    function player() { try { return (typeof getPlayerData === 'function') ? getPlayerData() : null; } catch (e) { return null; } }
    function totalOf(p) {
        try { if (global.SBCost && SBCost.totalOf) return SBCost.totalOf(p || player()); } catch (e) { /* 下へ */ }
        p = p || player(); if (!p) return 300;
        return Math.max(250, num(p.maxHp) + num(p.atk) + num(p.def) + num(p.speed) + num(p.special));
    }
    // 推奨ステータス合計 → 対応レベル（合計 = 300 + 10L(L-1) の逆算）
    function reqLevel(req) {
        req = Math.max(300, num(req));
        const L = (10 + Math.sqrt(100 + 40 * (req - 300))) / 20;
        return Math.max(1, Math.min(100, Math.round(L)));
    }
    function seasonState() { try { return (global.SeasonSys && SeasonSys.state) ? SeasonSys.state() : null; } catch (e) { return null; } }
    function seasonId() { const st = seasonState(); return st && st.def ? st.def.id : null; }
    function seasonWeek() { const st = seasonState(); return st ? st.week : 0; }

    // ---------- 加護 ----------
    function blessingOf() {
        const sid = seasonId(); if (sid == null) return null;
        const id = loadState().blessing[sid];
        return BLESSINGS.find(b => b.id === id) || null;
    }
    function blessingChoices(sid) {
        // シーズンIDを種にして決定的に3択を作る（開き直しても同じ3択）
        let seed = (sid * 2654435761) >>> 0;
        const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
        const pool = BLESSINGS.slice(), out = [];
        while (out.length < 3 && pool.length) out.push(pool.splice(Math.floor(rnd() * pool.length), 1)[0]);
        return out;
    }
    function chooseBlessing(id) {
        const sid = seasonId(); if (sid == null) return false;
        const st = loadState(); st.blessing[sid] = id; saveState(st); return true;
    }
    // 加護選択モーダル（シーズンキャラで未選択のときだけ出す）
    function maybeShowBlessing() {
        const sid = seasonId(); if (sid == null || blessingOf()) return;
        if (document.getElementById('sbBlessingOv')) return;
        const ov = document.createElement('div');
        ov.id = 'sbBlessingOv';
        ov.style.cssText = 'position:fixed;inset:0;background:rgba(0,0,0,.7);z-index:100050;display:flex;align-items:center;justify-content:center;padding:12px';
        const box = document.createElement('div');
        box.style.cssText = 'background:#1b2036;color:#eef;border:2px solid #ffd84a;border-radius:14px;max-width:620px;width:100%;padding:18px;text-align:center';
        box.innerHTML = '<div style="font-size:1.25rem;font-weight:bold">✨ シーズンの加護を選ぼう</div>' +
            '<div style="opacity:.85;margin:6px 0 14px">このシーズンの間ずっと効く加護を、3つの中から1つ選んでください。あとから変えられません。</div>' +
            '<div style="display:flex;gap:10px;flex-wrap:wrap;justify-content:center">' +
            blessingChoices(sid).map(b =>
                '<button data-bless="' + b.id + '" style="flex:1;min-width:150px;background:#26305a;color:#fff;border:2px solid #7a8cff;border-radius:12px;padding:14px 10px;cursor:pointer">' +
                '<div style="font-size:1.8rem">' + b.icon + '</div><b>' + esc(b.name) + '</b><div style="font-size:.85rem;opacity:.9;margin-top:4px">' + esc(b.desc) + '</div></button>'
            ).join('') + '</div>';
        ov.appendChild(box); document.body.appendChild(ov);
        box.querySelectorAll('[data-bless]').forEach(btn => btn.addEventListener('click', () => {
            chooseBlessing(btn.dataset.bless); ov.remove();
            const b = BLESSINGS.find(x => x.id === btn.dataset.bless);
            alert('✨ ' + (b ? b.icon + ' ' + b.name : '加護') + ' を受けました！\nこのシーズンの間、ずっと効きます。');
        }));
    }

    // ---------- シーズン特殊ルール ----------
    function seasonRule() {
        const sid = seasonId(); if (sid == null) return null;
        return SEASON_RULES[(sid - 1) % SEASON_RULES.length];
    }
    function hiddenDef() {
        const sid = seasonId(); if (sid == null) return null;
        return { rumor: HIDDEN_RUMOR };
    }

    // ---------- 報酬倍率 ----------
    function streakMult(streak) {
        const boost = (blessingOf() || {}).streakBoost || 0;
        const idx = Math.min(STREAK_STEPS.length - 1, Math.max(0, (streak | 0) + boost));
        return STREAK_STEPS[idx];
    }
    function underdogMult(req, total) {
        if (!req || !total || req <= total) return 1;
        return Math.min(UNDERDOG_CAP, 1 + (req / total - 1));
    }
    function earlyMult(firstClear) {
        if (!firstClear) return 1;
        const w = seasonWeek();
        return w >= 1 ? (EARLY_BONUS[Math.min(EARLY_BONUS.length - 1, w - 1)] || 1) : 1;
    }
    // ステージ報酬の倍率内訳。ctx: { stage, diffIdx, firstClear, total }
    function rewardBreakdown(ctx) {
        const b = blessingOf() || {}, rule = seasonRule() || {};
        const under = underdogMult(ctx.stage && ctx.stage.req, ctx.total || totalOf());
        const diff = DIFF_REWARD[Math.max(0, Math.min(DIFF_REWARD.length - 1, ctx.diffIdx | 0))] || 1;
        const streak = streakMult(loadState().streak);
        const early = earlyMult(ctx.firstClear);
        const coin = under * diff * streak * early * (b.coinMul || 1) * (rule.coinMul || 1);
        return { underdog: under, diff: diff, streak: streak, early: early, coinMul: coin };
    }
    function isFirstClear(stageId) { return !loadState().firstClears[stageId]; }

    // ---------- サーバー連携（全体ボス・初クリア・開幕レース・隠し発見）----------
    function api(path, body) {
        return fetch(path, body ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) } : { cache: 'no-store' })
            .then(r => r.json()).catch(() => null);
    }
    function reportFirstClear(stage) {
        const p = player(); if (!p || !stage) return;
        api('/api/leveldesign/first-clear', { id: p.id, name: p.name, stageId: stage.id, stageName: stage.name, ilvl: stage.ilvl || 0, seasonId: seasonId() });
    }
    function reportWeeklyDamage(dmg) {
        const p = player(); if (!p || !(dmg > 0)) return Promise.resolve(null);
        return api('/api/leveldesign/weekly/contribute', { id: p.id, name: p.name, damage: Math.round(dmg) });
    }

    // 隠し要素の発見判定（未公表）：ボスラッシュを難易度ナイトメアでクリアしたら発見。
    // シーズンごとに最初の発見者だけがサーバー側で公表される。発見したら true。
    function checkHiddenDiscovery(ctx, st, summary) {
        const sid = seasonId();
        if (sid == null || st.hiddenFound[sid] || !ctx.win) return false;
        const isRush = !!(ctx.isRush || (ctx.stage && ctx.stage.rush));
        // RUSH_DIFFS は イージー/ハード/ナイトメア/エクストリーム の順（diffIdx 2 = ナイトメア）
        const isNightmare = ctx.diffName ? ctx.diffName === HIDDEN_RUSH_DIFF_NAME : ctx.diffIdx === 2;
        if (!isRush || !isNightmare) return false;
        st.hiddenFound[sid] = Date.now();
        summary.lines.push('🌌 隠された扉を発見した…！（お知らせを確認しよう）');
        const p = player();
        if (p) api('/api/leveldesign/hidden', { id: p.id, name: p.name, seasonId: sid });
        return true;
    }

    // ---------- ステージ終了時の報酬精算（practice.js の finish から呼ぶ）----------
    // ctx: { stage, diffIdx, diffName, isRush, win, kills, coinsEarned, isNormal }
    // 戻り値 summary はリザルト表示用。追加コインはここで player に反映する。
    // ※ステージクリアXPは付けない（ユーザー指示 2026-12-30）。XPは勉強とクイズバトルのみ。
    function settleStage(ctx) {
        const st = loadState();
        const p = player();
        const summary = { bonusCoins: 0, lines: [] };
        // ボスラッシュは通常精算の対象外だが、隠し発見の判定だけは行う
        const discovered = checkHiddenDiscovery(ctx, st, summary);
        if (!ctx.isNormal) { if (discovered) saveState(st); return summary; }
        const first = ctx.win && isFirstClear(ctx.stage.id);
        const bd = rewardBreakdown({ stage: ctx.stage, diffIdx: ctx.diffIdx, firstClear: first, total: totalOf(p) });
        const ilvl = Math.max(1, ctx.stage.ilvl || 1);

        if (ctx.win) {
            // コイン：ラン中蓄積分への上乗せ（倍率−1ぶん）。初回はさらに×2
            const coinMul = bd.coinMul * (first ? FIRST_CLEAR_COIN_MUL : 1);
            summary.bonusCoins = Math.max(0, Math.round((ctx.coinsEarned || 0) * (coinMul - 1)));
            if (first) summary.lines.push('🎁 初クリア！');
            if (bd.underdog > 1) summary.lines.push('⚔ 格上挑戦ボーナス ×' + bd.underdog.toFixed(2));
            if (bd.diff > 1) summary.lines.push('🔥 難易度報酬 ×' + bd.diff);
            if (bd.streak > 1) summary.lines.push('🔥 連勝チャレンジ ×' + bd.streak + '（' + st.streak + '連勝中）');
            if (bd.early > 1) summary.lines.push('🌅 シーズン先行ボーナス ×' + bd.early);
            if (summary.bonusCoins > 0) summary.lines.push('🪙 ボーナスコイン +' + summary.bonusCoins.toLocaleString());
            if (first) {
                st.firstClears[ctx.stage.id] = Date.now();
                reportFirstClear(ctx.stage);
            }
            st.streak = (st.streak | 0) + 1;
        } else {
            // 敗北時の一部報酬：撃破数ぶんのコイン（不屈の加護で2倍）
            const defeatMul = (blessingOf() || {}).defeatCoinMul || 1;
            summary.bonusCoins = Math.round((ctx.kills || 0) * (1 + ilvl * 0.5) * defeatMul);
            if (summary.bonusCoins > 0) summary.lines.push('🪙 撃破ぶんのコイン +' + summary.bonusCoins.toLocaleString() + '（撃破 ' + (ctx.kills || 0) + '体）');
            if (st.streak > 0) summary.lines.push('🔥 連勝チャレンジはリセット（' + st.streak + '連勝で終了）');
            st.streak = 0;
        }
        saveState(st);

        if (p && summary.bonusCoins > 0) {
            p.coins = (p.coins || 0) + summary.bonusCoins;
            try { localStorage.setItem('player', JSON.stringify(p)); } catch (e) { /* 保存できない環境 */ }
        }
        summary.breakdown = bd;
        return summary;
    }

    // ---------- クイズ連動（フィーバー・逆転の一問・弱点）----------
    const quiz = { count: 0, correct: 0, streak: 0, feverUntil: 0, weakUntil: 0, reverse: false };
    function battleStart() { quiz.count = 0; quiz.correct = 0; quiz.streak = 0; quiz.feverUntil = 0; quiz.weakUntil = 0; quiz.reverse = false; }
    function quizAccuracy() { return quiz.count > 0 ? quiz.correct / quiz.count : 0; }
    function feverOn() { return Date.now() < quiz.feverUntil; }
    // 出題のたびに呼ぶ。ボス戦中なら低確率で「逆転の一問」になる。
    function quizQuestion(bossAlive) {
        quiz.reverse = !!(bossAlive && Math.random() < REVERSE_CHANCE);
        return quiz.reverse;
    }
    // 回答のたびに呼ぶ。戻り値で practice 側が演出・ダメージを付ける。
    function quizAnswer(ok) {
        quiz.count++;
        const out = { count: quiz.count, correct: quiz.correct, fever: false, reverseHit: false, weakOpened: false };
        if (ok) {
            quiz.correct++; out.correct = quiz.correct; quiz.streak++;
            quiz.weakUntil = Date.now() + WEAK_OPEN_SEC * 1000; out.weakOpened = true;
            if (quiz.streak >= FEVER_STREAK && !feverOn()) { quiz.feverUntil = Date.now() + FEVER_SEC * 1000; out.fever = true; }
            if (quiz.reverse) out.reverseHit = true;
        } else {
            quiz.streak = 0;
        }
        quiz.reverse = false;
        out.streak = quiz.streak;
        out.accuracy = quizAccuracy();
        return out;
    }
    // 与ダメージ倍率（フィーバー・クイズ精度・加護・シーズンルール）
    function damageMult() {
        let m = 1;
        if (feverOn()) m *= FEVER_DMG_MUL;
        if (quiz.count >= 5) m *= 0.8 + quizAccuracy() * 0.4;   // 正解率50%で×1.0、100%で×1.2、0%で×0.8
        const b = blessingOf(); if (b && b.dmgMul) m *= b.dmgMul;
        return m;
    }
    // 終盤ボスの弱点：クイズ正解後 WEAK_OPEN_SEC 秒だけ開く（閉じている間はダメージ大幅減）
    function bossWeakOpen() { return Date.now() < quiz.weakUntil; }
    function quizEnergyMult() {
        const b = blessingOf() || {}, rule = seasonRule() || {};
        return (b.quizEnergyMul || 1) * (rule.quizEnergyMul || 1);
    }
    function dropLuckBonus() {
        const b = blessingOf() || {}, rule = seasonRule() || {};
        return (b.luck || 0) + (rule.luck || 0);
    }
    function rareSpawnChance() {
        const rule = seasonRule() || {};
        return RARE_SPAWN_CHANCE * (rule.rareMul || 1);
    }
    function studyMult() { const b = blessingOf() || {}; return b.studyMul || 1; }
    function healMult() { const b = blessingOf() || {}; return b.healMul || 1; }
    function enemySpdMult() { const rule = seasonRule() || {}; return rule.enemySpdMul || 1; }

    // ---------- 追随スケーリング（終盤ステージ）----------
    // パーティ平均合計が推奨を超えた分の一部を敵の強さに反映する。戻り値は敵ステータス倍率。
    function followScale(stage, partyTotals) {
        if (!stage || (stage.world || 1) < 4 || !stage.req) return 1;
        const totals = (partyTotals && partyTotals.length) ? partyTotals : [totalOf()];
        const avg = totals.reduce((a, b) => a + b, 0) / totals.length;
        if (avg <= stage.req) return 1;
        return 1 + (avg / stage.req - 1) * FOLLOW_SCALE_RATE;
    }

    // ---------- 勉強タイマー（挑戦型・ひらめき）----------
    // 集中チャレンジ宣言の状態は localStorage に持つ（タイマー状態と一緒に消える想定）
    function setStudyChallenge(on) { try { localStorage.setItem('sbStudyChallenge', on ? '1' : '0'); } catch (e) { /* 無視 */ } }
    function studyChallengeOn() { try { return localStorage.getItem('sbStudyChallenge') === '1'; } catch (e) { return false; } }
    // 勉強完走時のひらめき抽選。当たれば結晶・素材の追加報酬を返す（1日上限つき）。
    function rollInspiration(seconds) {
        if (seconds < 10 * 60) return null;      // 10分以上の完走が対象
        const today = new Date().toISOString().slice(0, 10);
        const st = loadState();
        if (st.inspiration.date !== today) st.inspiration = { date: today, count: 0 };
        if (st.inspiration.count >= INSPIRATION_DAILY_CAP) { saveState(st); return null; }
        if (Math.random() >= INSPIRATION_CHANCE) { saveState(st); return null; }
        st.inspiration.count++; saveState(st);
        const kinds = [
            { icon: '💎', text: '混沌の結晶 +1', apply: p => { p.craftCurrency = p.craftCurrency || { chaos: 0, divine: 0, imprint: 0 }; p.craftCurrency.chaos = (p.craftCurrency.chaos || 0) + 1; } },
            { icon: '✨', text: '神聖の結晶 +1', apply: p => { p.craftCurrency = p.craftCurrency || { chaos: 0, divine: 0, imprint: 0 }; p.craftCurrency.divine = (p.craftCurrency.divine || 0) + 1; } },
            { icon: '🪙', text: 'コイン +500', apply: p => { p.coins = (p.coins || 0) + 500; } }
        ];
        return kinds[Math.floor(Math.random() * kinds.length)];
    }

    // ---------- ドロップ演出・初入手 ----------
    // レア以上の入手時に呼ぶ。初入手なら true（お知らせ表示用）。
    function noteItemSeen(key) {
        if (!key) return false;
        const st = loadState();
        if (st.seenItems[key]) return false;
        st.seenItems[key] = Date.now(); saveState(st);
        return true;
    }
    function noteEnemySeen(name) {
        if (!name) return;
        const st = loadState();
        if (!st.seenEnemies[name]) { st.seenEnemies[name] = Date.now(); saveState(st); }
    }
    function seenEnemies() { return loadState().seenEnemies; }

    // ---------- 週替わり全体ボス／開幕レースのパネル ----------
    function openWeeklyPanel() {
        const p = player();
        const ov = document.createElement('div');
        ov.style.cssText = 'position:fixed;inset:0;background:rgba(0,0,0,.65);z-index:100040;display:flex;align-items:center;justify-content:center;padding:12px';
        const box = document.createElement('div');
        box.style.cssText = 'background:#1b2036;color:#eef;border:2px solid #ff8a5a;border-radius:14px;max-width:560px;width:100%;max-height:88vh;overflow:auto;padding:16px';
        box.innerHTML = '<div style="display:flex;justify-content:space-between;align-items:center"><b style="font-size:1.15rem">🌍 週替わり全体ボス</b><button data-x style="background:#333a5a;color:#fff;border:0;border-radius:6px;padding:3px 10px;cursor:pointer">✕</button></div><div data-body style="margin-top:10px">読み込み中…</div>';
        ov.appendChild(box); document.body.appendChild(ov);
        box.querySelector('[data-x]').addEventListener('click', () => ov.remove());
        ov.addEventListener('click', e => { if (e.target === ov) ov.remove(); });
        const body = box.querySelector('[data-body]');
        Promise.all([
            api('/api/leveldesign/weekly/status' + (p ? '?id=' + encodeURIComponent(p.id) : '')),
            api('/api/leveldesign/race')
        ]).then(([w, race]) => {
            if (!w || !w.ok) { body.innerHTML = 'サーバーに接続できませんでした。'; return; }
            const pct = Math.max(0, Math.min(100, w.hp / w.maxHp * 100));
            let html = '<div style="font-size:1.3rem">' + esc(w.icon) + ' <b>' + esc(w.name) + '</b></div>' +
                '<div style="opacity:.85">' + esc(w.desc) + '</div>' +
                '<div style="background:#333a5a;border-radius:8px;height:22px;margin:10px 0;overflow:hidden"><div style="background:linear-gradient(90deg,#ff5a5a,#ffb35a);height:100%;width:' + pct + '%"></div></div>' +
                '<div>全体HP ' + Math.ceil(w.hp).toLocaleString() + ' / ' + w.maxHp.toLocaleString() + '（' + pct.toFixed(1) + '%）</div>' +
                '<div>あなたの貢献ダメージ：' + (w.myDamage || 0).toLocaleString() + '</div>' +
                '<div style="margin-top:6px;opacity:.9">ステージでボスに与えたダメージが、自動で全体HPを削ります。撃破できたら貢献者全員に報酬（コイン・限定称号）が届きます。</div>';
            if (w.defeated) html += '<div style="margin-top:8px;color:#ffe08a;font-weight:bold">🏆 今週の全体ボスは討伐済みです！</div>';
            if (w.defeated && w.myDamage > 0 && !w.claimed) html += '<button data-claim style="margin-top:8px;background:#2f9e5b;color:#fff;border:0;border-radius:8px;padding:10px 16px;font-weight:bold;cursor:pointer">🎁 報酬を受け取る（コイン ' + (w.rewardCoins || 0).toLocaleString() + ' 枚＋限定称号「' + esc(w.title || '') + '」）</button>';
            if (w.claimed) html += '<div style="margin-top:8px;opacity:.85">報酬は受け取り済みです。</div>';
            if (w.ranking && w.ranking.length) {
                html += '<h4 style="margin:12px 0 4px">貢献度ランキング</h4>' + w.ranking.map((r, i) =>
                    '<div>' + (i + 1) + '位 ' + esc(r.name) + '：' + r.damage.toLocaleString() + '</div>').join('');
            }
            if (race && race.ok && race.firstClears && race.firstClears.length) {
                html += '<h4 style="margin:14px 0 4px">🏁 ワールド初クリア</h4>' + race.firstClears.slice(0, 10).map(r =>
                    '<div>' + esc(r.stageName) + '：<b>' + esc(r.name) + '</b></div>').join('');
            }
            const hd = hiddenDef();
            if (hd) html += '<div style="margin-top:12px;opacity:.75;font-size:.9rem">🗣 噂：' + esc(hd.rumor) + '</div>';
            const rule = seasonRule();
            if (rule) html += '<div style="margin-top:8px;color:#c8f7a0">' + rule.icon + ' 今シーズンの特殊ルール「' + esc(rule.name) + '」：' + esc(rule.desc) + '</div>';
            const bl = blessingOf();
            if (bl) html += '<div style="margin-top:4px;color:#ffe9a8">' + bl.icon + ' あなたの加護「' + esc(bl.name) + '」：' + esc(bl.desc) + '</div>';
            body.innerHTML = html;
            const claimBtn = body.querySelector('[data-claim]');
            if (claimBtn) claimBtn.addEventListener('click', () => {
                claimBtn.disabled = true;
                api('/api/leveldesign/weekly/claim', { id: p && p.id }).then(r => {
                    if (r && r.ok) {
                        const pp = player();
                        if (pp) { pp.coins = (pp.coins || 0) + (r.coins || 0); try { localStorage.setItem('player', JSON.stringify(pp)); } catch (e) { /* 無視 */ } }
                        const st = loadState(); if (r.title && st.titles.indexOf(r.title) < 0) st.titles.push(r.title); saveState(st);
                        claimBtn.textContent = '🎉 受け取りました！コイン +' + (r.coins || 0).toLocaleString() + '／称号「' + (r.title || '') + '」';
                    } else {
                        claimBtn.disabled = false;
                        claimBtn.textContent = '受け取れませんでした（もう一度試す）';
                    }
                });
            });
        });
    }
    // 町のどこかに置く入口ボタン（既存UIを壊さないよう固定ボタンで出す）
    function installWeeklyButton() {
        if (document.getElementById('sbWeeklyBtn')) return;
        const b = document.createElement('button');
        b.id = 'sbWeeklyBtn'; b.type = 'button'; b.textContent = '🌍 全体ボス';
        b.style.cssText = 'position:fixed;right:10px;bottom:64px;z-index:9000;background:#7a2a1a;color:#fff;border:2px solid #ffb35a;border-radius:999px;padding:8px 14px;font-weight:bold;cursor:pointer;box-shadow:0 4px 14px rgba(0,0,0,.45)';
        b.addEventListener('click', openWeeklyPanel);
        document.body.appendChild(b);
    }

    global.SBLevel = {
        DIFF_REWARD, DIFF_DROP_MIN, STREAK_STEPS, BLESSINGS, SEASON_RULES,
        loadState, saveState, totalOf, reqLevel,
        blessingOf, blessingChoices, chooseBlessing, maybeShowBlessing,
        seasonRule, hiddenDef, seasonId, seasonWeek,
        streakMult, underdogMult, earlyMult, rewardBreakdown, isFirstClear,
        settleStage, reportWeeklyDamage, reportFirstClear,
        battleStart, quizQuestion, quizAnswer, quizAccuracy, feverOn, damageMult,
        bossWeakOpen, quizEnergyMult, dropLuckBonus, rareSpawnChance,
        studyMult, healMult, enemySpdMult, followScale, ENEMY_TECHNIQUE, enemyTechnique,
        setStudyChallenge, studyChallengeOn, rollInspiration, CHALLENGE_STUDY_MUL,
        noteItemSeen, noteEnemySeen, seenEnemies,
        openWeeklyPanel, installWeeklyButton,
        quizState: quiz
    };

    // 勉強タイマーの集中チャレンジ宣言チェックボックスを、開始ボタンの近くに置く
    function installStudyChallengeUI() {
        const startBtn = document.getElementById('studyStart');
        if (!startBtn || document.getElementById('sbStudyChallenge')) return;
        const label = document.createElement('label');
        label.style.cssText = 'display:block;margin:8px 0;font-size:.9rem;color:#ffd9a0;cursor:pointer';
        label.innerHTML = '<input type="checkbox" id="sbStudyChallenge"> 🔥 集中チャレンジ（完走で報酬×' + CHALLENGE_STUDY_MUL + '、途中終了は通常報酬のみ）';
        startBtn.parentNode.insertBefore(label, startBtn);
        const cb = label.querySelector('#sbStudyChallenge');
        cb.checked = studyChallengeOn();
        cb.addEventListener('change', () => setStudyChallenge(cb.checked));
    }

    // 町（index.html）では加護選択と全体ボスボタンを出す。戦闘ページでは出さない。
    if (typeof document !== 'undefined' && /index\.html$|\/$/.test(location.pathname)) {
        const boot = () => { try { installWeeklyButton(); installStudyChallengeUI(); setTimeout(maybeShowBlessing, 2500); } catch (e) { /* UI追加の失敗でゲームは止めない */ } };
        if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
    }
})(typeof window !== 'undefined' ? window : globalThis);
