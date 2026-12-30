// field.js ― 「全部つながった1つの世界」（オーバーワールド）のクライアント側
//  ・世界は 4×4 のマス（町＋15地域）。ゲートも読み込みもなく、歩いてそのまま隣の地域へ入れる。ダンジョンも地図の中（壁で囲まれた区域）。
//  ・モンスター／ボスはサーバーが動かす。ここでは「受け取った差分を補間して描く」だけ（端末ごとに位置がずれない）。
//  ・戦闘：近くの敵を攻撃（Space／J／画面の⚔／敵をタップ）。ダメージはサーバーがレベルから決める。
//  ・村長のクエスト：ダンジョンの主を倒して「封印の欠片」を入手 → 封印された地域ボスを討伐。ランダム出現のフィールドボスも。
//
//  【パフォーマンスの工夫】
//   ・地面は「見えているマスだけ」描く。モンスターの絵（絵文字）は最初に1回だけ小さなキャンバスに描いて使い回す（毎フレーム文字描画しない）。
//   ・画面外のものは描かない（カリング）。ダメージ表示・エフェクトは上限つきの小さな配列で、使い終わったら詰める。
//   ・通信は差分だけ受け取り、補間（なめらかに動かす）で見た目を保つ。通信を受けたときの処理は最小限。
//   ・ミニマップは4回/秒だけ描き直す。DOM（HP・クエスト表示）は値が変わったときだけ書き換える。
(function () {
    'use strict';

    // ---------- 世界のレイアウト（server/managers/FieldManager.js と同じ値） ----------
    const L = {
        CELL_W: 8200, CELL_H: 5700, COLS: 4, ROWS: 4, W: 32800, H: 22800,      // 1マス＝以前の約3.2倍の幅と高さ（世界全体で約10倍の面積）
       
        TOWN_OFF: { x: 500, y: 400 }, SPAWN: { x: 1400, y: 900 },
        DUN: { x: 3700, y: 2600, w: 620, h: 520 }, LAIR: { x: 2400, y: 1500 }, WALL: 28, GAP: 120
    };
    // 町の安全地帯（町の建物の周り）。町のあるマスの残りは、やさしい敵のいる原っぱ
    const SAFE = { x: L.TOWN_OFF.x - 200, y: L.TOWN_OFF.y - 200, w: 2000, h: 1500 };
    L.SAFE = SAFE;
    const TOWN_RECTS = [];      // 各地域の町（下で作る）。町の中は安全地帯
    const isSafe = (x, y) => {
        if (x >= SAFE.x && x <= SAFE.x + SAFE.w && y >= SAFE.y && y <= SAFE.y + SAFE.h) return true;
        for (let i = 0; i < TOWN_RECTS.length; i++) { const r = TOWN_RECTS[i]; if (x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h) return true; }
        return false;
    };
    const ZONES = [
        ['town_main', 'はじまりの町', '#2f5233'], ['grassland', '草原', '#6b9b3a'], ['forest', '古の森', '#1f4d3a'], ['wasteland', '荒野の戦場', '#8a7355'],
        ['mountain', '岩山', '#6e6e6e'], ['swamp', '呪われた沼地', '#3d4a3a'], ['desert', '灼熱の砂漠', '#c9a15a'], ['ice_lab', '氷の遺跡', '#a7d8e8'],
        ['canyon', '雷鳴の峡谷', '#5a4a6e'], ['volcano', '火山地帯', '#7a2e1d'], ['deep_sea', '深海の海岸', '#1a4a6e'], ['ruins', '廃墟の要塞', '#4a4a3a'],
        ['graveyard', '夜霧の墓地', '#2e2e3a'], ['sky_castle', '天空城', '#4a3b6b'], ['fallen_church', '堕天の廃教会', '#3a1a2e'], ['abyssal_rift', '深淵の裂け目', '#1a0a2e']
    ].map(z => ({ id: z[0], name: z[1], bg: z[2] }));
    const BOSS_NAMES = ['', 'ゴブリンキング', '森の魔女', 'オークの戦将', '岩石トロール', 'ヨルムンガンド', 'サンドワーム', 'アイスゴーレム', '雷神ガルーダ', 'フレイムドラゴン', '深海クラーケン', 'アビサルナイト', '血の伯爵', 'セレスティアルガーディアン', '堕天使ルシフェル', '深淵ヲ廻ルモノ'];
    let LAYER = 1;      // いまいる層（世界）。1＝はじまりの大陸。field-layers.js の表を参照
    const FLY = window.FIELD_LAYERS || null;
    const recLevel = (z) => Math.round(3 + z * 6.5) + (FLY ? FLY.get(LAYER).lvAdd : 0);
    const ATK_RANGE = 150, ATK_GAP = 260;

    function cellOfZone(i) { const row = Math.floor(i / L.COLS), k = i % L.COLS; return { col: row % 2 === 0 ? k : L.COLS - 1 - k, row: row }; }
    function zoneAt(x, y) {
        const col = Math.max(0, Math.min(L.COLS - 1, Math.floor(x / L.CELL_W))), row = Math.max(0, Math.min(L.ROWS - 1, Math.floor(y / L.CELL_H)));
        return row * L.COLS + (row % 2 === 0 ? col : L.COLS - 1 - col);
    }
    function cellOrigin(z) { const c = cellOfZone(z); return { x: c.col * L.CELL_W, y: c.row * L.CELL_H }; }
    // ダンジョンの壁（マス内の座標 → 世界座標）。左の壁の真ん中が入口（GAP）
    const WALLS = ZONES.map((_, z) => {
        if (z === 0) return [];
        const o = cellOrigin(z), d = L.DUN, w = L.WALL, gy = d.y + d.h / 2 - L.GAP / 2;
        return [
            { x: o.x + d.x, y: o.y + d.y, w: d.w, h: w },                                  // 上
            { x: o.x + d.x, y: o.y + d.y + d.h - w, w: d.w, h: w },                        // 下
            { x: o.x + d.x + d.w - w, y: o.y + d.y, w: w, h: d.h },                        // 右
            { x: o.x + d.x, y: o.y + d.y, w: w, h: gy - d.y },                             // 左（入口より上）
            { x: o.x + d.x, y: o.y + gy + L.GAP, w: w, h: d.y + d.h - gy - L.GAP }         // 左（入口より下）
        ];
    });
    function collides(x, y) {
        const ws = WALLS[zoneAt(x, y)]; if (!ws || !ws.length) return false;
        const r = 16;
        for (let i = 0; i < ws.length; i++) { const b = ws[i]; if (x + r > b.x && x - r < b.x + b.w && y + r > b.y && y - r < b.y + b.h) return true; }
        return false;
    }
    const dunBossPos = (z) => { const o = cellOrigin(z); return { x: o.x + L.DUN.x + L.DUN.w - 140, y: o.y + L.DUN.y + L.DUN.h / 2 }; };
    const lairPos = (z) => { const o = cellOrigin(z); return { x: o.x + L.LAIR.x, y: o.y + L.LAIR.y }; };
    // ---------- 町（はじまりの町＋各地域の町）。町の中は安全地帯。ホームポイントの水晶・道具屋・露店広場がある（server/managers/FieldManager.js と同じ配置）----------
    const TOWN_ZONES = [2, 4, 6, 9, 10], TOWN_REL = { x: 700, y: 3300, w: 1800, h: 1200 };
    const TOWNS = [{ z: 0, name: 'はじまりの町', rect: SAFE, objs: [{ k: 'home', x: L.SPAWN.x + 130, y: L.SPAWN.y + 100 }, { k: 'tools', x: L.SPAWN.x - 110, y: L.SPAWN.y + 100 }, { k: 'stall', x: L.SPAWN.x + 10, y: L.SPAWN.y + 190 }] }];
    TOWN_ZONES.forEach((z) => { const o = cellOrigin(z), r = { x: o.x + TOWN_REL.x, y: o.y + TOWN_REL.y, w: TOWN_REL.w, h: TOWN_REL.h }; TOWN_RECTS.push(r); TOWNS.push({ z: z, name: ZONES[z].name + 'の町', rect: r, objs: [{ k: 'home', x: r.x + 900, y: r.y + 560 }, { k: 'tools', x: r.x + 330, y: r.y + 660 }, { k: 'stall', x: r.x + 1480, y: r.y + 660 }] }); });

    // ---- 層（世界）：地域の名前・色合いを、いまの層に合わせる ----
    const ZONES_BASE = ZONES.map((z) => ({ name: z.name, bg: z.bg }));
    const mixHex = (a, b, t) => { try { const p = (h) => [1, 3, 5].map((k) => parseInt(h.slice(k, k + 2), 16)); const x = p(a), y = p(b); return '#' + x.map((v, i) => Math.round(v + (y[i] - v) * t).toString(16).padStart(2, '0')).join(''); } catch (e) { return a; } };
    function applyLayer(n) {
        LAYER = FLY ? FLY.get(n).id : 1; const LY = FLY ? FLY.get(LAYER) : null;
        for (let z = 0; z < ZONES.length; z++) { ZONES[z].name = (LY && LAYER > 1 && LY.zones[z]) ? LY.zones[z] : ZONES_BASE[z].name; ZONES[z].bg = (LY && LY.tint) ? mixHex(ZONES_BASE[z].bg, LY.tint, 0.45) : ZONES_BASE[z].bg; }
        TOWNS.forEach((t) => { t.name = t.z === 0 ? ZONES[0].name : ZONES[t.z].name + 'の町'; });
    }
    const layerKey = () => 'sbFieldLayer:' + myId();
    function loadLayer() { try { const v = parseInt(localStorage.getItem(layerKey()) || '1', 10); return FLY ? FLY.get(v).id : 1; } catch (e) { return 1; } }
    function setLayer(n) { applyLayer(n); try { localStorage.setItem(layerKey(), String(LAYER)); } catch (e) { /* 保存できなくても、この回は有効 */ } }
    if (window.SBIso) SBIso.init(L, null, [SAFE].concat(TOWN_RECTS));
    if (window.SBCraft) SBCraft.init({ L: L, zoneAt: zoneAt, isSafe: isSafe, cellOrigin: cellOrigin });
    const OBJ_LABEL = { home: '🔷 ホームポイント', tools: '🛠 道具屋（熟練・採取の道具）', stall: '🏪 露店広場' };
    function townObjNear(local, r) {
        if (!local) return null; let best = null, bd = r || 150;
        for (let t = 0; t < TOWNS.length; t++) { const tw = TOWNS[t]; if (Math.abs(local.x - tw.rect.x - tw.rect.w / 2) > tw.rect.w || Math.abs(local.y - tw.rect.y - tw.rect.h / 2) > tw.rect.h) continue; for (let i = 0; i < tw.objs.length; i++) { const o = tw.objs[i], d = Math.hypot(o.x - local.x, o.y - local.y); if (d < bd) { bd = d; best = { k: o.k, x: o.x, y: o.y, town: tw }; } } }
        return best;
    }
    const homeKey = () => { const p = S.getPlayer && S.getPlayer(); return 'sbHome:' + ((p && p.id) || 'anon'); };
    function homeSpawn() { try { const h = JSON.parse(localStorage.getItem(homeKey()) || 'null'); return h && Number.isFinite(h.x) ? h : null; } catch (e) { return null; } }
    function setHome(o) {
        if (!confirm('ここ（' + o.town.name + '）を、ホームポイントにします。\n・倒れたとき、ここで復活します\n・ログインしたときも、ここから始まります\n\nよろしいですか？')) return true;
        const h = { x: o.x, y: o.y + 70, town: o.town.name }; try { localStorage.setItem(homeKey(), JSON.stringify(h)); } catch (e) { /* 保存できなくても、この回は有効 */ }
        if (S.socket && S.socket.connected) S.socket.emit('field:home', { pid: myId(), x: o.x, y: o.y });
        toast('🔷 ホームポイントを「' + o.town.name + '」にしました', 2600); return true;
    }
    // 露店：町の中で開ける（動くと閉まる）。品物は「市場」に出品したものが並ぶ
    const stalls = new Map();
    function stallNear(local, r) { let best = null, bd = r || 110; stalls.forEach((s) => { if (s.id === myId()) return; const d = Math.hypot(s.x - local.x, s.y - local.y); if (d < bd) { bd = d; best = s; } }); return best; }
    function townInteract(local) {
        const st = stallNear(local, 120);
        if (st) { toast('🏪 「' + st.t + '」（' + st.n + '）の品物は、市場に並んでいます', 2600); if (typeof window.activateSection === 'function') window.activateSection('market', true); return true; }
        const o = townObjNear(local, 150); if (!o) return false;
        if (o.k === 'home') return setHome(o);
        if (o.k === 'tools') { if (window.SBMastery) SBMastery.openPanel('gather'); return true; }
        if (o.k === 'stall') {
            if (stalls.has(myId())) { if (S.socket) S.socket.emit('field:stall', { pid: myId(), open: false }); toast('露店を閉じました', 1600); return true; }
            const p = S.getPlayer && S.getPlayer(); let t = prompt('露店の看板の名前（先に「市場」で品物を出品しておこう。ここで立ち止まっている間だけ開きます）', ((p && p.name) || '') + 'の露店');
            if (t == null) return true; if (S.socket && S.socket.connected) S.socket.emit('field:stall', { pid: myId(), open: true, title: t }); toast('🏪 露店を開きました（動くと閉まります）', 2600); return true;
        }
        return false;
    }
    function drawTownObj(ctx, o) {
        const I = SBIso, T = performance.now() / 1000; I.proj(o.x, o.y, null); const x = I.sx, y = I.sy;
        ctx.fillStyle = 'rgba(0,0,0,0.28)'; ctx.beginPath(); ctx.ellipse(x, y, 26, 9, 0, 0, 6.2832); ctx.fill(); ctx.textAlign = 'center';
        if (o.k === 'home') { const gl = 0.55 + 0.25 * Math.sin(T * 2.2); ctx.fillStyle = 'rgba(80,170,255,' + gl + ')'; ctx.beginPath(); ctx.moveTo(x, y - 74); ctx.lineTo(x + 18, y - 38); ctx.lineTo(x, y - 6); ctx.lineTo(x - 18, y - 38); ctx.closePath(); ctx.fill(); ctx.fillStyle = 'rgba(210,240,255,0.8)'; ctx.beginPath(); ctx.moveTo(x, y - 74); ctx.lineTo(x + 18, y - 38); ctx.lineTo(x + 3, y - 40); ctx.closePath(); ctx.fill(); }
        else if (o.k === 'tools') { ctx.fillStyle = '#5a4630'; ctx.fillRect(x - 24, y - 30, 48, 30); ctx.fillStyle = '#c9812f'; ctx.fillRect(x - 28, y - 40, 56, 12); ctx.font = '22px sans-serif'; ctx.fillStyle = '#fff'; ctx.fillText('🛠', x, y - 12); }
        else { ctx.fillStyle = '#7a3a2a'; ctx.fillRect(x - 3, y - 54, 6, 54); ctx.fillStyle = '#e8c56a'; ctx.fillRect(x - 28, y - 70, 56, 20); ctx.font = '14px sans-serif'; ctx.fillStyle = '#4a2a10'; ctx.fillText('露店広場', x, y - 55); }
        ctx.font = 'bold 12px sans-serif'; ctx.strokeStyle = 'rgba(0,0,0,0.85)'; ctx.lineWidth = 3; const lb = OBJ_LABEL[o.k]; ctx.strokeText(lb, x, y - (o.k === 'home' ? 82 : 80)); ctx.fillStyle = '#ffe9a8'; ctx.fillText(lb, x, y - (o.k === 'home' ? 82 : 80));
    }
    function drawStall(ctx, s) {
        const I = SBIso; I.proj(s.x, s.y, null); const x = I.sx, y = I.sy - 20; ctx.textAlign = 'center';
        ctx.fillStyle = '#c0392b'; ctx.beginPath(); ctx.moveTo(x - 34, y - 26); ctx.lineTo(x, y - 52); ctx.lineTo(x + 34, y - 26); ctx.closePath(); ctx.fill(); ctx.fillStyle = '#f1d7a0'; ctx.fillRect(x - 28, y - 26, 56, 8); ctx.fillStyle = '#7a4a2a'; ctx.fillRect(x - 28, y - 18, 56, 18);
        ctx.font = 'bold 12px sans-serif'; ctx.strokeStyle = 'rgba(0,0,0,0.85)'; ctx.lineWidth = 3; ctx.strokeText('🏪 ' + s.t, x, y - 58); ctx.fillStyle = '#fff'; ctx.fillText('🏪 ' + s.t, x, y - 58); ctx.font = '11px sans-serif'; ctx.fillStyle = '#ffe9a8'; ctx.fillText(s.n, x, y + 14);
    }

    // ---------- 状態 ----------
    const S = {
        socket: null, getPlayer: null, active: false, hudReady: false,
        mobs: new Map(), tpl: [], chId: '', fb: null,
        hp: 1, maxHp: 100, dead: false, deadAt: 0, lastHurt: 0, lastAtk: 0, attackHeld: false,
        texts: [], fx: [], feed: [], zone: -1, toast: null, shake: 0, hint: null,
        quest: null, mmAt: 0, hudKey: '',
        W: {}, req: [], skOK: false, build: null, buildHash: '', buildAt: 0, sk: [null, null, null, null], skComp: [null, null, null, null], cd: [0, 0, 0, 0], cdTotal: [1, 1, 1, 1],
        energy: 40, emax: 100, ult: 0, guard: false, dashT: 0, dashA: 0, dashAt: 0, buf: {}, skKey: '', fxs: [], tel: [], shots: new Map(), weakAt: 0
    };
    const $ = (id) => document.getElementById(id);
    const myId = () => { const p = S.getPlayer && S.getPlayer(); return p && p.id; };

    // ---------- 通信 ----------
    function bind(socket, getPlayer) {
        S.getPlayer = getPlayer;
        if (!socket || socket.__fieldBound) return;
        socket.__fieldBound = true; S.socket = socket;
        socket.on('field:init', (d) => { S.tpl = d.tpl || []; S.chId = d.ch || ''; { const hh = homeSpawn(); if (hh) setTimeout(() => { if (S.socket && S.socket.connected) S.socket.emit('field:home', { pid: myId(), x: hh.x, y: hh.y - 70 }); }, 600); } S.mobs.clear(); S.fb = null; S.W = d.w || {}; S.req = d.req || []; if (d.layer && d.layer !== LAYER) applyLayer(d.layer); S.skOK = !!d.sk; S.buildHash = ''; S.buildAt = 0; });
        socket.on('field:fx', onFx);
        socket.on('field:cast', onCast);
        socket.on('field:heal', (d) => { if (S.dead) return; S.hp = Math.min(1, S.hp + d.pct); addText(S.px || 0, (S.py || 0) - 36, '+' + Math.round(d.pct * 100) + '%', '#6dffa8', 0.9); });
        socket.on('field:buff', (d) => { S.buf[d.k] = Date.now() + d.ms; const nm = { fort: '🛡 鉄壁', haste: '🌬 疾風', emp: '💪 剛力', barrier: '🔵 障壁' }[d.k]; if (nm) addText(S.px || 0, (S.py || 0) - 60, nm, '#9fd0ff', 0.9); });
        socket.on('field:mobs', onMobs);
        socket.on('field:mfx', onMfx);
        socket.on('field:energy', onEnergy);
        socket.on('field:stalls', (d) => { stalls.clear(); (d.s || []).forEach(s => stalls.set(s.id, s)); });
        socket.on('field:ult', (d) => { S.ult = d.g | 0; });
        socket.on('field:guard', (d) => { if (!d.on) S.guard = false; });
        socket.on('field:parry', () => { toast('✨ ジャスト防御！', 1200); addText(S.px || 0, (S.py || 0) - 50, 'JUST!', '#9fe8ff', 1.4); });
        socket.on('field:hit', onHit);
        socket.on('field:hurt', onHurt);
        socket.on('field:loot', onLoot);
        socket.on('field:kill', (d) => { if (window.FieldNPC) FieldNPC.onKill(d); });      // NPCのサイドミッションの数え上げ
        socket.on('field:announce', (d) => { pushFeed(d.text, d.k); if (d.k === 'boss' && d.x != null) S.hint = { x: d.x, y: d.y, until: Date.now() + 60000 }; });
        socket.on('field:pos', (d) => { S.posFix = d; });
        socket.on('field:nope', () => toast('🔒 封印されている…（村長のクエストで、ダンジョンの主を倒して「封印の欠片」を手に入れよう）', 3500));
        socket.on('disconnect', () => { S.mobs.clear(); S.fb = null; S.tel.length = 0; S.shots.clear(); });
    }
    function onMobs(d) {
        if (d.full) S.mobs.clear();      // 全体の送り直し：いったん消してから受け取る
        if (d.n) for (let i = 0; i < d.n.length; i++) {
            const e = d.n[i], t = S.tpl[e[2]] || {};
            S.mobs.set(e[0], { id: e[0], kind: e[1], x: e[3], y: e[4], tx: e[3], ty: e[4], hp: e[5], dhp: e[5], fl: e[6], lv: e[7], nm: e[8] || t.n || '？', tp: e[2], ic: t.ic || '👾', col: e[9] || t.c || '#888', sz: e[10] || t.s || 24, hit: 0 });
        }
        if (d.nb) for (let i = 0; i < d.nb.length; i++) {
            const e = d.nb[i];
            S.mobs.set(e.id, { id: e.id, kind: e.kind, x: e.x, y: e.y, tx: e.x, ty: e.y, hp: e.hp, dhp: e.hp, fl: e.fl, lv: e.lv, nm: e.nm, ic: e.ic, col: e.col, sz: e.sz, hit: 0 });
        }
        if (d.u) for (let i = 0; i < d.u.length; i++) { const e = d.u[i], m = S.mobs.get(e[0]); if (m) { m.tx = e[1]; m.ty = e[2]; m.hp = e[3]; m.fl = e[4]; } }
        if (d.r) for (let i = 0; i < d.r.length; i++) S.mobs.delete(d.r[i]);
        S.fb = d.fb ? { x: d.fb[0], y: d.fb[1], hp: d.fb[2], nm: d.fb[3] } : null;
    }
    // 敵の攻撃の予告（赤い範囲が満ちていく）と、敵の弾。当たり判定とダメージはサーバーが決める（field:hurt）。範囲の外へ出れば当たらない
    function onMfx(d) {
        if (d.f === 'proj') { if (S.shots.size > 80) return; S.shots.set(d.sid, { x: d.x, y: d.y, a: d.a, spd: d.spd, r: d.r, t: 0, life: d.life }); return; }
        if (d.f === 'projend') { S.shots.delete(d.sid); return; }
        if (S.tel.length > 40) S.tel.shift();
        S.tel.push({ f: d.f, x: d.x, y: d.y, a: d.a || 0, r: d.r || 60, w: d.w || 0, arc: d.arc || 0, t: 0, life: Math.max(0.2, d.t || 0.6) });
    }
    function onHit(d) {
        const m = S.mobs.get(d.id); if (!m) return;
        m.hit = 0.14;
        const mine = d.by === myId();
        if (mine) { try { if (window.SBMastery) { SBMastery.add(SBMastery.trackOfWeapon(weaponType()), 1); if (Math.random() < 0.05) SBMastery.flush(); } } catch (e) { /* 熟練の記録に失敗しても戦闘は続ける */ } }
        if (mine && m.kind === 5) { const pl = S.getPlayer && S.getPlayer(), now = Date.now(); if (pl && (pl.level | 0) <= 50 && now - S.weakAt > 6000) { S.weakAt = now; toast('🚨 緊急ニグスには、Lv50以下だとほとんどダメージが通らない…！', 3500); } }
        addText(m.x + (Math.random() * 16 - 8), m.y - m.sz, (d.c ? '💥' : '') + Math.round(d.d) + '%', d.c ? '#ffd84a' : (mine ? '#ffffff' : '#9fb0c8'), mine ? (d.c ? 1.5 : 1.15) : 0.8);
    }
    // 他のプレイヤー（と自分のスキル）の攻撃の演出。形は、サーバーが決めた当たり判定そのもの
    const FX_COL = { projectile: '#7fd1ff', laser: '#ff7ad9', slash: '#ffffff', nova: '#ffd84a', meteor: '#ff8a3d', orbit: '#9fe0a0', domain: '#b28cff', thrust: '#ffffff', flash: '#fff27a', barrage: '#ff9ad0', summon: '#9fe0a0', skeleton: '#e8e4d0', beast: '#ffb070', minefield: '#ffb04a', turret: '#9fd0ff', totem: '#c8a0ff', drone: '#a0ffe0' };
    function onFx(d) {
        if (d.by === myId() && !d.f) return;      // 自分の通常攻撃は、押した瞬間に自分で描いている
        if (S.fxs.length > 48) S.fxs.shift();
        S.fxs.push({ ic: d.ic || '', k: d.k, x: d.x, y: d.y, a: d.a || 0, r: d.r || 60, w: d.w || 0, arc: d.arc || 0, t: 0, life: d.d || (d.k === 'm' ? 0.4 : 0.2), col: FX_COL[d.f] || '#ffffff', mine: d.by === myId() });
    }
    function onCast(d) {
        if (d.e != null) { S.energy = d.e; S.emax = d.max || S.emax; }
        if (d.ok) { S.cd[d.slot] = Date.now() + (d.cd || 1000); S.cdTotal[d.slot] = d.cd || 1000; }
        else if (d.why === 'energy') toast('⚡ エネルギーが足りない', 1200);
    }
    function onEnergy(d) {      // サーバーが決めたエネルギー（攻撃で減る／問題の正解で増える）
        S.energy = d.e; if (d.max) S.emax = d.max;
        if (d.why === 'energy') { flashEn(); const now = Date.now(); if (now - (S.enMsgAt || 0) > 3000) { S.enMsgAt = now; toast('⚡ エネルギー切れ！ 問題に正解して回復しよう（1〜4キー）', 2200); } }
        if (d.gain) addText(S.px || 0, (S.py || 0) - 40, '+' + d.gain + ' ENERGY', '#7fe3ff', 1.15);
    }
    function onHurt(d) {
        if (S.dead) return;
        S.hp = Math.max(0, S.hp - d.pct); S.lastHurt = Date.now(); S.shake = 0.12;
        addText(S.px || 0, (S.py || 0) - 30, '-' + Math.round(d.pct * 100) + '%', '#ff6b6b', 1.1);
        if (S.hp <= 0) die();
    }
    function die() {
        S.dead = true; S.deadAt = Date.now(); S.attackHeld = false;
        const ov = hud('fieldDead'); if (ov) ov.style.display = 'flex';
        setTimeout(() => { if (S.socket && S.socket.connected && S.dead) S.socket.emit('field:respawn', { pid: myId() }); S.respawning = true; }, 2800);
    }
    function revive() {
        S.dead = false; S.hp = 1; S.respawning = false;
        const ov = hud('fieldDead'); if (ov) ov.style.display = 'none';
    }

    // ---------- 報酬・クエスト ----------
    function qLoad() { try { const q = JSON.parse(localStorage.getItem('sbFieldQuest') || '{}'); return { done: Array.isArray(q.done) ? q.done.filter(n => n >= 1 && n <= 15) : [], cur: +q.cur || 0, frag: !!q.frag }; } catch (e) { return { done: [], cur: 0, frag: false }; } }
    function qSave() { try { localStorage.setItem('sbFieldQuest', JSON.stringify(S.quest)); } catch (e) { /* 保存できなくても続行 */ } }
    function nextZone() { const q = S.quest; for (let z = 1; z <= 15; z++) if (q.done.indexOf(z) < 0) return z; return 0; }
    function giveMaterials(list) {
        const out = [];
        try {
            const p = S.getPlayer && S.getPlayer(); if (!p) return out;
            const MD = (typeof MATERIAL_DATA !== 'undefined') ? MATERIAL_DATA : null; if (!MD) return out;
            p.materials = p.materials || {};
            list.forEach(it => {
                const pool = Object.keys(MD).filter(k => MD[k].rarity === it.r); if (!pool.length) return;
                const id = pool[Math.floor(Math.random() * pool.length)];
                p.materials[id] = (p.materials[id] || 0) + it.n; out.push(MD[id].name + '×' + it.n);
            });
            if (typeof savePlayer === 'function') savePlayer(p); else localStorage.setItem('player', JSON.stringify(p));
            if (typeof renderMaterialsInventory === 'function') { try { renderMaterialsInventory(); } catch (e) { /* 画面が無ければ無視 */ } }
        } catch (e) { console.warn('[Field] 素材の付与に失敗:', e); }
        return out;
    }
    function onLoot(d) {
        const got = d.mats && d.mats.length ? giveMaterials(d.mats) : [];
        if (d.emg) toast('🚨 緊急ニグスを討伐！ 報酬の素材を手に入れた', 4500);
        if (got.length) addText(S.px || 0, (S.py || 0) - 52, '🎁 ' + got.join(' '), '#9fe0a0', 1);
        const q = S.quest;
        if (d.frag != null && q.cur === d.frag && !q.frag) { q.frag = true; qSave(); toast('🔮 封印の欠片を手に入れた！ 地域ボスの封印が解けた', 4000); }
        if (d.qboss != null && q.cur === d.qboss && q.frag) {
            q.done.push(d.qboss); q.cur = 0; q.frag = false; qSave();
            const bonus = giveMaterials([{ r: Math.min(4, Math.ceil(d.qboss / 4) + 1), n: 5 }]);
            toast('📜 クエスト達成！「' + BOSS_NAMES[d.qboss] + '」を討伐　' + bonus.join(' '), 5000); S.hudKey = '';
        }
    }

    // ---------- 描画の部品 ----------
    const iconCache = new Map();
    function iconOf(ic, size) {
        const s = Math.max(12, Math.round(size / 4) * 4), key = ic + '|' + s; let c = iconCache.get(key);
        if (!c) {
            const w = Math.ceil(s * 1.6); c = document.createElement('canvas'); c.width = c.height = w;
            const g = c.getContext('2d'); g.font = s + 'px "Segoe UI Emoji","Apple Color Emoji","Noto Color Emoji",sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(ic, w / 2, w / 2 + s * 0.05);
            if (iconCache.size > 200) iconCache.clear(); iconCache.set(key, c);
        }
        return c;
    }
    function addText(x, y, txt, col, sc) { if (S.texts.length > 40) S.texts.shift(); S.texts.push({ x: x, y: y, txt: txt, col: col, sc: sc || 1, t: 0 }); }
    function pushFeed(text, k) { S.feed.push({ text: text, t: 0, k: k }); if (S.feed.length > 4) S.feed.shift(); }
    function toast(text, ms) { S.toast = { text: text, until: Date.now() + (ms || 2500) }; }
    const zoneLabel = (x, y) => { const z = zoneAt(x, y); return (LAYER > 1 && FLY ? FLY.get(LAYER).short + '・' : '') + ZONES[z].name; };

    // ---------- 描画（斜め視点。座標の変換・地形は field-iso.js）----------
    //  敵のドット絵は lesson.html と同じ SBPix.drawEnemy / drawBoss。サーバーで「弾を撃つ敵」(tpl%3==1) は ranged の絵にそろえる
    const ARCHS = ['chaser', 'ranged', 'tank'];
    const far = (x, y, r) => Math.abs(x - SBIso.camX) > 2300 + r || Math.abs(y - SBIso.camY) > 2300 + r;
    function drawMob(ctx, m) {
        const I = SBIso; I.proj(m.x, m.y, null);
        const x = I.sx, y = I.sy, big = m.kind >= 2, r = big ? Math.max(28, m.sz * 0.5) : Math.max(13, m.sz * 0.58), fl = m.hit > 0, cy = y - r * 0.9;
        ctx_shadow(ctx, x, y, r);
        if (m.kind === 1 || big) { ctx.strokeStyle = m.kind === 5 ? 'rgba(255,40,90,0.95)' : m.kind === 4 ? 'rgba(224,60,60,0.8)' : (m.kind === 3 ? 'rgba(192,57,43,0.8)' : 'rgba(212,160,23,0.85)'); ctx.lineWidth = big ? 4 : 3; ctx.beginPath(); ctx.ellipse(x, y, r * 1.05, r * 0.44, 0, 0, 6.2832); ctx.stroke(); }
        const left = (S.px - S.py) < (m.x - m.y), px = window.SBPix && SBPix.on && SBPix.on(), arch = ARCHS[(((m.tp | 0) % 3) + 3) % 3];
        if (px && big && SBPix.drawBoss) SBPix.drawBoss(ctx, x, cy, r, m.nm, m.ic, m.col, { flash: fl, left: left });
        else if (px && SBPix.hasEnemy && SBPix.hasEnemy(arch)) SBPix.drawEnemy(ctx, x, cy, r, arch, m.col, { flash: fl, left: left, seed: m.id * 1.7, now: performance.now() });
        else { if (fl) ctx.globalAlpha = 0.55; const ic = iconOf(m.ic, m.sz); ctx.drawImage(ic, x - ic.width / 2, cy - ic.height / 2); ctx.globalAlpha = 1; }
        ctx.textAlign = 'center';
        const top = cy - r - 4;
        if (m.fl & 1) { ctx.fillStyle = '#ff5a5a'; ctx.font = 'bold 14px sans-serif'; ctx.fillText('!', x, top - 14); }
        if (m.fl & 2) { ctx.font = '16px sans-serif'; ctx.fillText('🔒', x + r * 0.6, cy); }
        if (m.fl & 4) { ctx.font = '15px sans-serif'; ctx.fillText('💤', x + r * 0.5, top - 8); }      // 眠っている
        if (m.fl & 8) { ctx.font = '15px sans-serif'; ctx.fillText('⚔️', x + r * 0.5, top - 8); }      // 戦争中（群れどうしの戦い）
        if (m.dhp < 99.5 || big) {
            const bw = big ? Math.max(70, r * 1.6) : Math.max(34, r * 1.5), by = top - (big ? 4 : 0);
            ctx.fillStyle = 'rgba(0,0,0,0.6)'; ctx.fillRect(x - bw / 2, by, bw, 5);
            ctx.fillStyle = m.kind === 5 ? '#ff2d5f' : m.kind === 4 ? '#e03c3c' : (m.kind >= 2 ? '#c0392b' : '#e74c3c'); ctx.fillRect(x - bw / 2, by, bw * Math.max(0, m.dhp) / 100, 5);
        }
        if (big || m.kind === 1) { ctx.font = 'bold 12px sans-serif'; ctx.fillStyle = '#fff'; ctx.strokeStyle = 'rgba(0,0,0,0.8)'; ctx.lineWidth = 3; const lb = m.nm + '  Lv.' + m.lv; ctx.strokeText(lb, x, top - 8); ctx.fillText(lb, x, top - 8); }
    }
    let CTX = null; const ctx_ = () => CTX;
    function ctx_shadow(ctx, x, y, r) { ctx.fillStyle = 'rgba(0,0,0,0.28)'; ctx.beginPath(); ctx.ellipse(x, y, r * 0.95, r * 0.4, 0, 0, 6.2832); ctx.fill(); }
    function drawShot(ctx, s) {
        const I = SBIso, z = I.zAt(s.x, s.y); I.proj(s.x, s.y, z); const gx = I.sx, gy = I.sy; I.proj(s.x, s.y, z + 26);
        const x = I.sx, y = I.sy; ctx.fillStyle = 'rgba(0,0,0,0.25)'; ctx.beginPath(); ctx.ellipse(gx, gy, s.r, s.r * 0.4, 0, 0, 6.2832); ctx.fill();
        ctx.fillStyle = 'rgba(255,90,60,0.35)'; ctx.beginPath(); ctx.arc(x, y, s.r * 1.7, 0, 6.2832); ctx.fill();
        ctx.fillStyle = '#ff7a50'; ctx.beginPath(); ctx.arc(x, y, s.r, 0, 6.2832); ctx.fill();
        ctx.fillStyle = '#fff1c8'; ctx.beginPath(); ctx.arc(x, y, s.r * 0.45, 0, 6.2832); ctx.fill();
    }
    // 奥から手前の順に描くための「描くもの」の一覧に、敵・弾・ダンジョンの壁を加える
    function collect(list, ctx, local) {
        CTX = ctx; const I = SBIso;
        for (let t = 0; t < TOWNS.length; t++) { const tw = TOWNS[t]; if (far(tw.rect.x + tw.rect.w / 2, tw.rect.y + tw.rect.h / 2, tw.rect.w)) continue; for (let i = 0; i < tw.objs.length; i++) { const o = tw.objs[i]; if (far(o.x, o.y, 200)) continue; list.push({ d: o.x + o.y, f: () => drawTownObj(ctx, o) }); } }
        stalls.forEach((s) => { if (!far(s.x, s.y, 200) && s.id !== myId()) list.push({ d: s.x + s.y, f: () => drawStall(ctx, s) }); });
        if (window.FieldNPC) {      // 住人（NPC）と世界の祭壇
            if (!S.npcInit) { S.npcInit = true; FieldNPC.init({ layer: () => LAYER, switchLayer: (n) => { if (window.SBWorldLayer) SBWorldLayer.switchTo(n); }, cellOrigin: cellOrigin, myId: myId, toast: toast, giveMaterials: giveMaterials, getPlayer: () => S.getPlayer && S.getPlayer(), isTouch: isTouch, local: () => S.local }); }
            try { FieldNPC.collect(list, ctx, I, far, S.local); } catch (e) { console.warn('[Field] NPCの描画に失敗:', e); }
        }
        try { if (window.SBCraft) SBCraft.collect(list, ctx, I, I.camX, I.camY, I.vw, I.vh); } catch (e) { /* 採取ポイントの描画に失敗してもフィールドは動かす */ }
        S.mobs.forEach((m) => { I.proj(m.x, m.y, null); if (I.sx < -170 || I.sx > I.vw + 170 || I.sy < -130 || I.sy > I.vh + 280) return; list.push({ d: m.x + m.y, f: () => drawMob(ctx, m) }); });
        S.shots.forEach((s) => { I.proj(s.x, s.y, null); if (I.sx < -60 || I.sx > I.vw + 60 || I.sy < -100 || I.sy > I.vh + 100) return; list.push({ d: s.x + s.y + 30, f: () => drawShot(ctx, s) }); });
        for (let z = 1; z < 16; z++) {
            const gg = dgGate(z); if (gg && !far(gg.x, gg.y, 200)) list.push({ d: gg.x + gg.y, f: () => drawGate(ctx, gg) });
            const o = cellOrigin(z), d = L.DUN; if (far(o.x + d.x + d.w / 2, o.y + d.y + d.h / 2, 500)) continue;
            const ws = WALLS[z]; for (let i = 0; i < ws.length; i++) { const w = ws[i]; list.push({ d: w.x + w.w / 2 + w.y + w.h / 2, f: () => I.box(ctx, w.x, w.y, w.w, w.h, 96, '#8a8494', '#5e5868', '#49444f') }); }
        }
    }
    // 地面に貼りつく表示：ダンジョンの床・ボスの巣・クエストの輪・敵の攻撃の予告・攻撃の当たり判定
    function groundFx(ctx, local) {
        CTX = ctx; const I = SBIso, T = Date.now();
        for (let z = 1; z < 16; z++) {
            const o = cellOrigin(z), d = L.DUN, cx = o.x + d.x + d.w / 2, cy = o.y + d.y + d.h / 2;
            if (!far(cx, cy, 500)) {
                I.groundBegin(ctx, cx, cy); ctx.fillStyle = 'rgba(8,6,14,0.55)'; ctx.fillRect(-d.w / 2, -d.h / 2, d.w, d.h); I.groundEnd(ctx);
                I.proj(cx, o.y + d.y, null); ctx.fillStyle = '#e8dfc8'; ctx.font = 'bold 13px sans-serif'; ctx.textAlign = 'center'; ctx.fillText('🕳 洞窟（' + ZONES[z].name + '）', I.sx, I.sy - 112);
            }
            const lp = lairPos(z); if (!far(lp.x, lp.y, 200)) { I.groundBegin(ctx, lp.x, lp.y); ctx.strokeStyle = 'rgba(192,57,43,0.55)'; ctx.lineWidth = 4; ctx.setLineDash([10, 8]); ctx.beginPath(); ctx.arc(0, 0, 120, 0, 6.2832); ctx.stroke(); ctx.setLineDash([]); I.groundEnd(ctx); }
        }
        for (let t = 1; t < TOWNS.length; t++) {      // 各地域の町の範囲（安全地帯）
            const r = TOWNS[t].rect; if (far(r.x + r.w / 2, r.y + r.h / 2, r.w)) continue;
            I.groundBegin(ctx, r.x + r.w / 2, r.y + r.h / 2); ctx.fillStyle = 'rgba(255,240,190,0.08)'; ctx.fillRect(-r.w / 2, -r.h / 2, r.w, r.h); ctx.strokeStyle = 'rgba(255,216,74,0.55)'; ctx.lineWidth = 5; ctx.setLineDash([22, 14]); ctx.strokeRect(-r.w / 2, -r.h / 2, r.w, r.h); ctx.setLineDash([]); I.groundEnd(ctx);
            I.proj(r.x + r.w / 2, r.y, null); ctx.fillStyle = '#ffe9a8'; ctx.font = 'bold 14px sans-serif'; ctx.textAlign = 'center'; ctx.strokeStyle = 'rgba(0,0,0,0.85)'; ctx.lineWidth = 3; ctx.strokeText('🏘 ' + TOWNS[t].name + '（安全地帯）', I.sx, I.sy - 30); ctx.fillText('🏘 ' + TOWNS[t].name + '（安全地帯）', I.sx, I.sy - 30);
        }
        const tg = questTarget();
        if (tg && !far(tg.x, tg.y, 100)) { I.groundBegin(ctx, tg.x, tg.y); ctx.strokeStyle = 'rgba(255,216,74,' + (0.5 + 0.4 * Math.sin(T / 250)) + ')'; ctx.lineWidth = 5; ctx.beginPath(); ctx.arc(0, 0, 46 + 4 * Math.sin(T / 250), 0, 6.2832); ctx.stroke(); I.groundEnd(ctx); }
        // 敵の攻撃の予告：赤い範囲が満ちていき、満ちた瞬間に当たる
        for (let i = 0; i < S.tel.length; i++) {
            const e = S.tel[i]; if (far(e.x, e.y, e.r)) continue;
            const k = Math.min(1, e.t / e.life), done = e.t >= e.life, fl = done ? Math.max(0, 1 - (e.t - e.life) / 0.18) : 0;
            const edge = done ? 'rgba(255,255,255,' + fl + ')' : 'rgba(255,70,70,0.9)', fill = done ? 'rgba(255,200,200,' + (0.55 * fl) + ')' : 'rgba(255,40,40,0.18)', fill2 = 'rgba(255,60,60,0.38)';
            I.groundBegin(ctx, e.x, e.y); ctx.lineWidth = 4; ctx.strokeStyle = edge;
            if (e.f === 'cone') {
                ctx.rotate(e.a);
                ctx.beginPath(); ctx.moveTo(0, 0); ctx.arc(0, 0, e.r, -e.arc / 2, e.arc / 2); ctx.closePath(); ctx.fillStyle = fill; ctx.fill(); ctx.stroke();
                if (!done) { ctx.beginPath(); ctx.moveTo(0, 0); ctx.arc(0, 0, e.r * k, -e.arc / 2, e.arc / 2); ctx.closePath(); ctx.fillStyle = fill2; ctx.fill(); }
            } else if (e.f === 'line') {
                ctx.rotate(e.a); ctx.fillStyle = fill; ctx.fillRect(0, -e.w / 2, e.r, e.w); ctx.strokeRect(0, -e.w / 2, e.r, e.w);
                if (!done) { ctx.fillStyle = fill2; ctx.fillRect(0, -e.w / 2 * k, e.r, e.w * k); }
            } else {
                ctx.beginPath(); ctx.arc(0, 0, e.r, 0, 6.2832); ctx.fillStyle = fill; ctx.fill(); ctx.stroke();
                if (!done) { ctx.beginPath(); ctx.arc(0, 0, e.r * k, 0, 6.2832); ctx.fillStyle = fill2; ctx.fill(); }
            }
            I.groundEnd(ctx);
        }
        // 攻撃の演出：サーバーが決めた当たり判定の形（扇形・直線・円）をそのまま、地面に描く
        for (let i = 0; i < S.fxs.length; i++) {
            const f = S.fxs[i]; if (far(f.x, f.y, f.r)) continue;
            const k = f.t / f.life, al = f.k === 'o' ? 0.35 * (1 - k * 0.6) : (1 - k) * 0.85;
            I.groundBegin(ctx, f.x, f.y); ctx.globalAlpha = Math.max(0, al); ctx.strokeStyle = f.col; ctx.fillStyle = f.col; ctx.lineWidth = 4;
            if (f.k === 'c') { ctx.beginPath(); ctx.moveTo(0, 0); ctx.arc(0, 0, f.r * (0.5 + 0.5 * Math.min(1, k * 3)), f.a - f.arc / 2, f.a + f.arc / 2); ctx.closePath(); ctx.globalAlpha *= 0.35; ctx.fill(); ctx.globalAlpha = Math.max(0, al); ctx.stroke(); }
            else if (f.k === 'l') { ctx.rotate(f.a); const len = f.r * Math.min(1, 0.4 + k * 3), w = Math.max(6, f.w); ctx.globalAlpha *= 0.4; ctx.fillRect(0, -w / 2, len, w); ctx.globalAlpha = Math.max(0, al); ctx.strokeRect(0, -w / 2, len, w); }
            else { ctx.beginPath(); ctx.arc(0, 0, f.r * (f.k === 'o' ? 1 : 0.4 + 0.6 * Math.min(1, k * 3)), 0, 6.2832); if (f.k !== 'o') { ctx.globalAlpha *= 0.25; ctx.fill(); ctx.globalAlpha = Math.max(0, al); } ctx.stroke(); }
            ctx.globalAlpha = 1; I.groundEnd(ctx);
            if (f.ic) { I.proj(f.x, f.y, null); ctx.font = '22px sans-serif'; ctx.textAlign = 'center'; ctx.globalAlpha = Math.max(0, 1 - k * 0.5); ctx.fillText(f.ic, I.sx, I.sy - 8 + (f.k === 'o' ? Math.sin(performance.now() / 160 + f.x) * 2 : 0)); ctx.globalAlpha = 1; }      // 召喚・設置系の絵文字（砲台・地雷・トーテム…）
        }
        ctx.globalAlpha = 1;
    }

    // 最前面：ダメージ表示・自分のHP・目的地の矢印
    function drawTop(ctx, local) {
        const I = SBIso; ctx.textAlign = 'center';
        for (let i = S.texts.length - 1; i >= 0; i--) {
            const t = S.texts[i], k = t.t / 0.9; if (k >= 1) { S.texts.splice(i, 1); continue; }
            I.proj(t.x, t.y, null); ctx.globalAlpha = 1 - k * k; ctx.font = 'bold ' + Math.round(15 * t.sc) + 'px sans-serif';
            ctx.strokeStyle = 'rgba(0,0,0,0.85)'; ctx.lineWidth = 3; const x = I.sx, y = I.sy - 30 - 34 * k;
            ctx.strokeText(t.txt, x, y); ctx.fillStyle = t.col; ctx.fillText(t.txt, x, y);
        }
        ctx.globalAlpha = 1;
        if (S.guard && !S.dead) { I.proj(local.x, local.y, null); ctx.strokeStyle = 'rgba(120,200,255,0.9)'; ctx.fillStyle = 'rgba(120,200,255,0.18)'; ctx.lineWidth = 3; ctx.beginPath(); ctx.ellipse(I.sx, I.sy - 16, 28, 34, 0, 0, 6.2832); ctx.fill(); ctx.stroke(); }
        if (S.hp < 1 && !S.dead) { I.proj(local.x, local.y, null); const x = I.sx, y = I.sy - 56; ctx.fillStyle = 'rgba(0,0,0,0.6)'; ctx.fillRect(x - 24, y, 48, 5); ctx.fillStyle = S.hp > 0.3 ? '#3ddc84' : '#ff5a5a'; ctx.fillRect(x - 24, y, 48 * S.hp, 5); }
        const tg = questTarget() || (S.fb ? S.fb : null) || (S.hint && S.hint.until > Date.now() ? S.hint : null);
        if (tg) arrow(ctx, tg, local, questTarget() ? '#ffd84a' : '#ff6b6b');
    }
    function arrow(ctx, tg, local, col) {
        const I = SBIso, vw = I.vw, vh = I.vh; I.proj(tg.x, tg.y, null); const sx = I.sx, sy = I.sy;
        if (sx > 30 && sx < vw - 30 && sy > 30 && sy < vh - 30) return;
        const cx = vw / 2, cy = vh / 2, ang = Math.atan2(sy - cy, sx - cx);
        const px = Math.max(34, Math.min(vw - 34, cx + Math.cos(ang) * Math.min(vw, vh) * 0.42)), py = Math.max(34, Math.min(vh - 34, cy + Math.sin(ang) * Math.min(vw, vh) * 0.42));
        ctx.save(); ctx.translate(px, py); ctx.rotate(ang); ctx.fillStyle = col; ctx.strokeStyle = 'rgba(0,0,0,0.7)'; ctx.lineWidth = 3;
        ctx.beginPath(); ctx.moveTo(16, 0); ctx.lineTo(-10, -11); ctx.lineTo(-4, 0); ctx.lineTo(-10, 11); ctx.closePath(); ctx.stroke(); ctx.fill(); ctx.restore();
        ctx.font = 'bold 11px sans-serif'; ctx.textAlign = 'center'; ctx.fillStyle = '#fff'; ctx.strokeStyle = 'rgba(0,0,0,0.8)'; ctx.lineWidth = 3;
        const lb = Math.round(Math.hypot(tg.x - local.x, tg.y - local.y) / 10) * 10 + 'm'; ctx.strokeText(lb, px, py + 24); ctx.fillText(lb, px, py + 24);
    }
    function questTarget() {
        const q = S.quest; if (!q || !q.cur) return null;
        return q.frag ? lairPos(q.cur) : dunBossPos(q.cur);
    }


    // ---------- 名物ダンジョンの入口（地域ごと。ダンジョンの定義は stage-data.js の SBDungeons）----------
    const GATES = [];      // 入口は世界が決まっているので、最初に1回だけ作る（毎フレーム探さない）
    function dgGate(z) {
        if (GATES[z] === undefined) { const d = window.SBDungeons && SBDungeons.byZone(z); if (!d) GATES[z] = null; else { const o = cellOrigin(z); GATES[z] = { d: d, z: z, x: o.x + L.DUN.x - 300, y: o.y + L.DUN.y + L.DUN.h / 2 }; } }
        return GATES[z];
    }
    function gateNear(local, r) {
        if (!local) return null; const z = zoneAt(local.x, local.y), g = dgGate(z);
        return g && Math.hypot(g.x - local.x, g.y - local.y) < (r || 120) ? g : null;
    }
    function enterDungeon(g) {
        if (!g || S.dead) return false;
        const d = g.d;
        if (!confirm('「' + d.name + '」に入ります。\n\n' + d.desc + '\n\n・地下' + d.floors + '階まで。最深部にボスがいます\n・持ち帰るには、各階の脱出ゲートへ。倒れると、手に入れたものは失います\n・敵の強さは、あなたのステータスに合わせて変わります\n\nよろしいですか？')) return true;
        if (window.SBCost && SBCost.guard && !SBCost.guard()) return true;      // コストが上限を超えていたら出撃できない
        try { localStorage.setItem('sbStageLaunch', JSON.stringify({ stageId: d.id, mode: 'solo', roomId: null, healer: (window.SBProg && SBProg.healerPower ? SBProg.healerPower() : 0), diff: 0, startFloor: 1, at: Date.now() })); }
        catch (e) { toast('出発できませんでした', 2000); return true; }
        if (typeof window.cancelStudyTimer === 'function') window.cancelStudyTimer();
        location.href = 'lesson.html'; return true;
    }
    function drawGate(ctx, g) {
        const I = SBIso, T = performance.now() / 1000; I.proj(g.x, g.y, null); const x = I.sx, y = I.sy;
        ctx.fillStyle = 'rgba(0,0,0,0.3)'; ctx.beginPath(); ctx.ellipse(x, y, 54, 18, 0, 0, 6.2832); ctx.fill();
        ctx.fillStyle = '#3b3548'; ctx.fillRect(x - 46, y - 86, 18, 86); ctx.fillRect(x + 28, y - 86, 18, 86); ctx.fillStyle = '#524a66'; ctx.fillRect(x - 52, y - 100, 104, 18);      // 石の門
        const gl = 0.45 + 0.25 * Math.sin(T * 3); ctx.fillStyle = 'rgba(' + (g.d.zone === 9 ? '255,120,60' : g.d.zone === 4 ? '150,220,255' : '180,120,255') + ',' + gl + ')'; ctx.fillRect(x - 28, y - 82, 56, 82);
        ctx.textAlign = 'center'; ctx.font = '30px sans-serif'; ctx.fillStyle = '#fff'; ctx.fillText(g.d.icon, x, y - 40);
        ctx.font = 'bold 13px sans-serif'; ctx.strokeStyle = 'rgba(0,0,0,0.85)'; ctx.lineWidth = 3; const lb = '🚪 ' + g.d.name + '（地下' + g.d.floors + '階）'; ctx.strokeText(lb, x, y - 108); ctx.fillStyle = '#ffe9a8'; ctx.fillText(lb, x, y - 108);
        if (S.local && Math.hypot(g.x - S.local.x, g.y - S.local.y) < 160) { ctx.font = 'bold 12px sans-serif'; const tx = isTouch() ? 'タップで入る' : 'Enter / E で入る'; ctx.strokeText(tx, x, y + 22); ctx.fillStyle = '#fff'; ctx.fillText(tx, x, y + 22); }
    }

    // ---------- 戦闘 ----------
    //  端末が送るのは「向き」だけ。当たり判定とダメージは、武器の種類ごとの形（扇形・突き・弾・全周）でサーバーが決める。
    const weaponType = () => { const p = S.getPlayer && S.getPlayer(); return (p && p.equippedWeapon && p.equippedWeapon.type) || ''; };
    const weaponDef = () => S.W[weaponType()] || { kind: 'cone', range: 78, arc: 1.6, cd: 0.45 };
    function nearestMob(x, y, range) {
        let best = null, bd = Infinity;
        S.mobs.forEach((m) => { const d = Math.hypot(m.x - x, m.y - y) - m.sz * 0.5; if (d < range && d < bd) { best = m; bd = d; } });
        return best;
    }
    const facingAngle = (local) => local.fa != null ? local.fa : ({ up: -1.5708, down: 1.5708, left: 3.1416, right: 0 }[local.dir] || 0);
    // エイム：lesson.html と同じ。G で「オートエイム（いちばん近い敵）／マウスで狙う」を切り替える。タッチ操作は常にオート
    const isTouch = () => { try { return window.matchMedia('(pointer: coarse)').matches; } catch (e) { return false; } };
    const autoAim = () => isTouch() || (S.autoAim == null ? (S.autoAim = localStorage.getItem('sbAutoAim') !== '0') : S.autoAim);
    const aimPoint = () => (!autoAim() && S.aim) ? S.aim : null;
    function flashEn() { const b = hudEls.fbEn; if (b) { b.classList.remove('flash'); void b.offsetWidth; b.classList.add('flash'); } }
    const fragClaim = (local) => { const q = S.quest; return (q && q.cur && q.frag && q.cur === zoneAt(local.x, local.y)) ? 1 : 0; };
    function pushFx(o) { if (S.fxs.length > 24) S.fxs.shift(); S.fxs.push(Object.assign({ t: 0, life: 0.18, col: '#ffffff', mine: true }, o)); }
    // 武器で攻撃。aim が無ければ「いちばん近い敵の方向」、敵がいなければ向いている方向
    function attack(local, aimTo) {
        if (S.guard) return false;      // ガード中は攻撃できない
        if (S.dead || isSafe(local.x, local.y)) return false;      // 町は安全地帯
        const now = Date.now(), W = weaponDef();
        if (now - S.lastAtk < W.cd * 1000 * 0.9) return false;
        // エネルギー：通常攻撃も、クールタイム×4 を使う（lesson.html と同じ）。切れたら、問題に正解して回復する
        const cost = Math.max(1, Math.round(W.cd * 4 * 10) / 10);
        if (S.energy < cost) { S.lastAtk = now - W.cd * 600; flashEn(); if (now - (S.enMsgAt || 0) > 3000) { S.enMsgAt = now; toast('⚡ エネルギー切れ！ 問題に正解して回復しよう（1〜4キー）', 2200); } return false; }
        S.energy -= cost; S.lastAtk = now;
        const reach = (W.kind === 'proj' ? Math.min(W.range, 420) : (W.range || 80)) + 60;
        const tg = aimTo || aimPoint() || nearestMob(local.x, local.y, reach);
        const a = tg ? Math.atan2(tg.y - local.y, tg.x - local.x) : facingAngle(local);
        pushFx({ k: W.kind === 'cone' ? 'c' : W.kind === 'ring' ? 'r' : 'l', x: local.x, y: local.y, a: a, r: W.range || 60, w: W.width || 14, arc: W.arc || 0, life: 0.16 });
        if (S.socket && S.socket.connected) S.socket.emit('field:atk', { pid: myId(), a: a, q: fragClaim(local) });
        return true;
    }
    // スキルを撃つ（スロット 0〜3）
    function cast(slot, local) {
        if (S.dead || !S.sk[slot] || isSafe(local.x, local.y)) return false;
        const now = Date.now(), c = S.skComp[slot];
        if (now < S.cd[slot]) return false;
        if (c && S.energy < c.cost) { toast('⚡ エネルギーが足りない', 1000); return false; }
        const tg = aimPoint() || nearestMob(local.x, local.y, 700), a = tg ? Math.atan2(tg.y - local.y, tg.x - local.x) : facingAngle(local);
        S.cd[slot] = now + 250;      // 返事が来るまでの連打よけ（本当のクールタイムはサーバーの返事で入る）
        if (S.socket && S.socket.connected) S.socket.emit('field:skill', { pid: myId(), slot: slot, a: a, tx: tg ? tg.x : local.x + Math.cos(a) * 260, ty: tg ? tg.y : local.y + Math.sin(a) * 260, q: fragClaim(local) });
        return true;
    }
    // 敵をタップ：その敵に向かって攻撃（届かなければ、近づくよう知らせる）
    function tap(sx, sy, local) {      // sx, sy は画面の座標（斜め視点なので、敵の絵の中心との距離で当たりを見る）
        if (window.FieldNPC && FieldNPC.tap(sx, sy, local)) return true;      // 住人・祭壇
        { const o = townObjNear(local, 700); if (o) { SBIso.proj(o.x, o.y, null); if (Math.hypot(SBIso.sx - sx, SBIso.sy - 40 - sy) < 56) { if (townObjNear(local, 160)) return townInteract(local); toast('もう少し近づこう', 1200); return true; } } }
        if (window.SBCraft) { const n = SBCraft.nearNode(local, 900); if (n) { SBIso.proj(n.x, n.y, null); if (Math.hypot(SBIso.sx - sx, SBIso.sy - 26 - sy) < 46) { if (SBCraft.nearNode(local, 140)) SBCraft.gather(n, local); else toast('もう少し近づこう', 1200); return true; } } }
        { const g = gateNear(local, 900); if (g) { SBIso.proj(g.x, g.y, null); if (Math.hypot(SBIso.sx - sx, SBIso.sy - 50 - sy) < 70) { if (gateNear(local, 170)) return enterDungeon(g); toast('入口にもう少し近づこう', 1400); return true; } } }
        let hit = null, bd = 1e9; S.mobs.forEach((m) => { SBIso.proj(m.x, m.y, null); const r = m.kind >= 2 ? Math.max(28, m.sz * 0.5) : Math.max(13, m.sz * 0.58), d = Math.hypot(SBIso.sx - sx, SBIso.sy - r * 0.9 - sy); if (d < Math.max(30, r * 1.2) && d < bd) { hit = m; bd = d; } });
        if (!hit) return false;
        if (isSafe(local.x, local.y)) { toast('町の中は安全地帯です', 1500); return true; }
        const W = weaponDef(), reach = (W.kind === 'proj' ? Math.min(W.range, 420) : (W.range || 80)) + 60;
        if (Math.hypot(hit.x - local.x, hit.y - local.y) - hit.sz * 0.5 > reach) { toast('もっと近づいてね', 1200); return true; }
        attack(local, hit); return true;
    }

    // ---------- ビルド（武器・ステータス合計・装備スキル）をサーバーへ ----------
    //  申告なので、サーバー側で検査・頭打ちにする。装備やスキルを変えたら自動で送り直す（2秒おきに差分だけ確認）
    function collectBuild() {
        const p = S.getPlayer && S.getPlayer(); if (!p) return null;
        let T = 250, sp = 0;
        try { if (window.SBCost && SBCost.totalOf) T = Math.round(SBCost.totalOf(p)) || T; } catch (e) { /* 取れなければ既定 */ }
        try { if (typeof getBattleStats === 'function') { const st = getBattleStats(p); if (st) sp = Math.round(st.special || 0); } } catch (e) { /* 無視 */ }
        let sk = [null, null, null, null];
        try {
            if (window.ActionSkills && ActionSkills.loadLoadout) sk = ActionSkills.loadLoadout().slice(0, 4).map(x => x ? { id: x.id, name: x.name, form: x.form, effects: x.effects, augments: x.augments, layout: x.layout, element: x.element } : null);
            while (sk.length < 4) sk.push(null);
        } catch (e) { /* スキルが使えなくても武器は使える */ }
        const wt = weaponType(); let dx = 50, rar = 0, ml = 0, sl = 0;
        try { if (window.SBPoints && SBPoints.dex) dx = SBPoints.dex(p); } catch (e) { /* 既定 */ }
        try { if (p.equippedWeapon && window.HW && HW.rIdx) rar = Math.max(0, HW.rIdx(p.equippedWeapon.rarity)); } catch (e) { /* 既定 */ }
        try { if (window.SBMastery) { ml = SBMastery.weaponLevel(wt, p); sl = SBMastery.level('study', p); } } catch (e) { /* 既定 */ }
        let ex = {}; try { if (window.SBExtend) ex = SBExtend.forField(p); } catch (e) { /* 既定 */ } S.ex = ex;      // Extend（フィールドで効くもの）
        return { w: wt, dw: p.equippedWeapon && p.equippedWeapon.dex != null ? (p.equippedWeapon.dex ? 1 : 0) : null, T: T, sp: sp, sk: sk, dx: dx, rar: rar, ml: ml, sl: sl, ex: ex };
    }
    function syncBuild(force) {
        const now = Date.now(); if (!force && now - S.buildAt < 2000) return; S.buildAt = now;
        const b = collectBuild(); if (!b) return;
        const h = JSON.stringify(b); if (h === S.buildHash) return; S.buildHash = h;
        S.sk = b.sk; S.skKey = '';
        S.skComp = b.sk.map(x => { try { return x && window.ActionSkills ? ActionSkills.compute(x) : null; } catch (e) { return null; } });
        S.emax = Math.round(100 + 30 * Math.log2(Math.max(1, b.sp / 50))); S.energy = Math.min(S.energy, S.emax);
        if (S.socket && S.socket.connected) S.socket.emit('field:build', Object.assign({ pid: myId() }, b));
    }

    // ---------- 更新 ----------
    function update(dt, local, remotes, vw, vh) {
        dashStep(dt, local);
        S.px = local.x; S.py = local.y;
        if (S.posFix) {      // サーバーの補正（ワープ補正・復活）
            const f = S.posFix; S.posFix = null;
            if (S.respawning || Math.hypot(f.x - local.x, f.y - local.y) > 120) { local.x = f.x; local.y = f.y; }
            if (S.respawning) revive();
        }
        const k = Math.min(1, dt * 9);
        S.mobs.forEach((m) => { m.x += (m.tx - m.x) * k; m.y += (m.ty - m.y) * k; m.dhp += (m.hp - m.dhp) * Math.min(1, dt * 10); if (m.hit > 0) m.hit -= dt; });
        for (let i = 0; i < S.texts.length; i++) S.texts[i].t += dt;
        for (let i = S.feed.length - 1; i >= 0; i--) { S.feed[i].t += dt; if (S.feed[i].t > 8) S.feed.splice(i, 1); }
        if (S.shake > 0) S.shake -= dt;
        // HPの回復：しばらく攻撃されなければゆっくり。町ではすぐ全回復
        if (!S.dead && S.hp < 1) { const inTown = isSafe(local.x, local.y); if (inTown) S.hp = Math.min(1, S.hp + dt * 0.5); else if (Date.now() - S.lastHurt > 5000) S.hp = Math.min(1, S.hp + dt * 0.02); }
        syncBuild(false);
        if (S.attackHeld) attack(local);
        for (let i = S.fxs.length - 1; i >= 0; i--) { S.fxs[i].t += dt; if (S.fxs[i].t >= S.fxs[i].life) S.fxs.splice(i, 1); }
        for (let i = S.tel.length - 1; i >= 0; i--) { S.tel[i].t += dt; if (S.tel[i].t >= S.tel[i].life + 0.18) S.tel.splice(i, 1); }
        S.shots.forEach((s, id) => { s.t += dt; s.x += Math.cos(s.a) * s.spd * dt; s.y += Math.sin(s.a) * s.spd * dt; if (s.t > s.life + 0.3) S.shots.delete(id); });
        // 地域に入ったときのお知らせ
        const z = isSafe(local.x, local.y) ? -2 : zoneAt(local.x, local.y);      // -2＝町の安全地帯
        if (z !== S.zone) { S.zone = z; toast(z === -2 ? '🏠 ' + ZONES[0].name + '（安全地帯）' : '📍 ' + ZONES[z].name + '　推奨ステータス合計 ' + (S.req[z] ? S.req[z].toLocaleString() : '約' + recLevel(z)), 3200); }
        refreshHud(local, remotes);
    }

    // ---------- 問題（正解でエネルギー）：lesson.html と同じ出題・同じ回復量。回復はサーバーが決める（field:quiz → field:energy） ----------
    const Q = { on: true, pool: null, poolKey: '', cur: null, lock: false, streak: 0 };
    const qShuf = (a) => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); const t = a[i]; a[i] = a[j]; a[j] = t; } return a; };
    function qGrade() { const p = S.getPlayer && S.getPlayer(), g = Math.max(1, Math.min(12, parseInt(p && p.grade, 10) || 1)); return g <= 6 ? ['elementary', g] : (g <= 9 ? ['junior_high', g - 6] : ['high_school', g - 9]); }
    function qBuild() {
        const p = S.getPlayer && S.getPlayer(); if (!p) return [];
        try {      // 自作の問題リスト（lesson.html と同じ設定キー）
            const id = localStorage.getItem('sbQuizList'), l = id && (p.questionLists || []).find(x => x && x.id === id), qs = l && Array.isArray(l.questions) ? l.questions.filter(x => x && String(x.question || '').trim() && String(x.answer || '').trim()) : [];
            if (qs.length >= 4) return qs.map(x => ({ q: String(x.question), a: String(x.answer), subj: 'custom', wrong: Array.isArray(x.wrong) ? x.wrong : [] }));
        } catch (e) { /* 使えなければ通常の問題 */ }
        const out = [];
        try {
            if (typeof QUESTIONS_DATA === 'undefined') return out;
            const [lv, g] = qGrade(), data = QUESTIONS_DATA[lv] || {}, subs = (p.studySubjects && p.studySubjects.length) ? p.studySubjects : Object.keys(data);
            subs.forEach(sub => { const gd = data[sub] && (data[sub][g] || data[sub][String(g)]); if (Array.isArray(gd)) gd.forEach(x => { if (x && (x.question || x.q) && (x.answer != null || x.a != null)) out.push({ q: String(x.question || x.q), a: String(x.answer != null ? x.answer : x.a), subj: sub, wrong: Array.isArray(x.wrong) ? x.wrong : [] }); }); });
        } catch (e) { /* 取れなければ予備の問題 */ }
        return out;
    }
    function qNext() {
        const key = (localStorage.getItem('sbQuizList') || '') + '|' + ((S.getPlayer && S.getPlayer() || {}).grade || '');
        if (!Q.pool || Q.poolKey !== key) { Q.pool = qBuild(); Q.poolKey = key; }
        let it;
        if (Q.pool.length >= 4) it = Q.pool[Math.floor(Math.random() * Q.pool.length)];
        else { const a = 2 + Math.floor(Math.random() * 8), b = 2 + Math.floor(Math.random() * 8); it = { q: a + ' × ' + b + ' = ?', a: String(a * b), subj: 'math', wrong: [] }; }
        const wrong = qShuf((it.wrong || []).concat(Q.pool.length >= 4 ? qShuf(Q.pool).filter(x => x.a !== it.a).slice(0, 6).map(x => x.a) : [String(+it.a + 1), String(+it.a - 1), String(+it.a + 10), String(+it.a + 2)])).filter((v, i, ar) => v !== it.a && ar.indexOf(v) === i).slice(0, 3);
        while (wrong.length < 3) wrong.push(String(+it.a + wrong.length + 3) || '？');
        Q.cur = { q: it.q, a: it.a, opts: qShuf([it.a].concat(wrong)), subj: it.subj }; Q.lock = false;
        const qe = hudEls.fbQ, ce = hudEls.fbC; if (!qe || !ce) return;
        qe.textContent = Q.cur.q; ce.innerHTML = '';
        Q.cur.opts.forEach((o, i) => { const b = document.createElement('button'); b.type = 'button'; b.textContent = (i + 1) + '. ' + o; b.addEventListener('pointerdown', (e) => { e.preventDefault(); qAnswer(o, b); }); ce.appendChild(b); });
    }
    function qAnswer(o, b) {
        if (!Q.cur || Q.lock) return; Q.lock = true; const ok = o === Q.cur.a, ce = hudEls.fbC;
        if (b) b.classList.add(ok ? 'ok' : 'ng');
        if (!ok && ce) Array.prototype.forEach.call(ce.children, (x) => { if (x.textContent.slice(3) === Q.cur.a) x.classList.add('ok'); });
        try { if (window.SBMemory && SBMemory.record) SBMemory.record({ q: Q.cur.q, a: Q.cur.a, subj: Q.cur.subj, src: 'field', ok: ok }); } catch (e) { /* 記録できなくても続行 */ }
        try { if (window.SBSound && SBSound.sfx) SBSound.sfx(ok ? 'correct' : 'wrong'); } catch (e) { /* 音が出なくても続行 */ }
        if (ok) { try { if (window.SBMastery) SBMastery.add('study', 3); } catch (e) { /* 記録に失敗しても続行 */ } Q.streak++; S.energy = Math.min(S.emax, S.energy + 25 + (Q.streak >= 3 ? 10 : 0)); addText(S.px || 0, (S.py || 0) - 40, '+ENERGY', '#7fe3ff', 1.1); } else { Q.streak = 0; toast('❌ 正解は「' + Q.cur.a + '」', 1600); }
        if (S.socket && S.socket.connected) S.socket.emit('field:quiz', { pid: myId(), ok: ok });
        setTimeout(qNext, ok ? 350 : 1100);
    }
    function qPick(i) { if (!Q.on || !Q.cur) return; const o = Q.cur.opts[i]; if (o == null) return; const ce = hudEls.fbC; qAnswer(o, ce && ce.children[i]); }
    function qToggle() { Q.on = !Q.on; const e = hudEls.fbQuiz; if (e) e.style.display = Q.on ? 'block' : 'none'; if (hudEls.fbQOpen) hudEls.fbQOpen.style.display = Q.on ? 'none' : 'block'; if (Q.on && !Q.cur) qNext(); }

    // ---------- ダッシュ（Shift／右クリック）・ガード（B）・必殺技（R）：lesson.html と同じ操作 ----------
    //  ダッシュ＝0.18秒で約115px進み、0.22秒は無敵（サーバーが決める）。ガード＝押した直後は「ジャスト防御」、そのあとは受けるダメージ1/4。必殺技＝ゲージ100で自分のまわりに大爆発
    function dash(local) {
        const now = Date.now(); if (S.dead || !local || now < S.dashAt) return false;
        const ap = aimPoint(); S.dashAt = now + 1100;
        S.dashA = local.moving && local.fa != null ? local.fa : (ap ? Math.atan2(ap.y - local.y, ap.x - local.x) : facingAngle(local)); S.dashT = 0.18;
        if (S.socket && S.socket.connected) S.socket.emit('field:dash', { pid: myId() }); return true;
    }
    function guard(on) {
        if (on && (S.dead || S.guard || (S.local && isSafe(S.local.x, S.local.y)))) return false;
        if (on && S.energy < 5) { flashEn(); toast('⚡ エネルギーが足りないとガードできない', 1400); return false; }
        if (!on && !S.guard) return false;
        S.guard = !!on; if (S.socket && S.socket.connected) S.socket.emit('field:guard', { pid: myId(), on: !!on }); return true;
    }
    function ultimate(local) {
        if (S.dead || !local) return false;
        if (S.ult < 100) { toast('必殺技ゲージがたまっていない（' + Math.floor(S.ult) + '%）　攻撃・正解・ジャスト防御でたまる', 1800); return false; }
        if (isSafe(local.x, local.y)) { toast('町の中では使えません', 1200); return false; }
        if (S.socket && S.socket.connected) S.socket.emit('field:ult', { pid: myId() }); toast('💥 必殺技！', 1200); return true;
    }
    // ダッシュ中の移動（毎フレーム）。壁にはぶつかる
    function dashStep(dt, local) {
        if (S.dashT <= 0) return; S.dashT -= dt; const st = 640 * dt, nx = Math.max(0, Math.min(L.W, local.x + Math.cos(S.dashA) * st)), ny = Math.max(0, Math.min(L.H, local.y + Math.sin(S.dashA) * st));
        if (!collides(nx, local.y)) local.x = nx; if (!collides(local.x, ny)) local.y = ny;
        S.fxs.push({ k: 'o', x: local.x, y: local.y, r: 22, a: 0, arc: 0, w: 0, col: '#9fe8ff', t: 0, life: 0.28 });
    }
    // ---------- キー（lesson.html と同じ）：Z X C V=スキル、1〜4=回答、Tab=問題の表示切替、G=オートエイム切替 ----------
    function key(code, repeat) {
        if (code === 'ShiftLeft' || code === 'ShiftRight') { if (!repeat && S.local) dash(S.local); return true; }
        if (code === 'KeyB') { if (!repeat) guard(true); return true; }
        if (code === 'KeyR') { if (!repeat && S.local) ultimate(S.local); return true; }
        const sk = { KeyZ: 0, KeyX: 1, KeyC: 2, KeyV: 3 }[code];
        if (sk !== undefined) { if (S.local) cast(sk, S.local); return true; }
        if (/^Digit[1-4]$/.test(code)) { qPick(+code.slice(5) - 1); return true; }
        if (code === 'Tab') { qToggle(); return true; }
        if (code === 'KeyK') { if (window.SBMastery) SBMastery.openPanel(); return true; }
        if (code === 'KeyE' || code === 'Enter') {
            if (repeat) return false;
            const g = gateNear(S.local, 170); if (g) { enterDungeon(g); return true; }
            if (window.SBCraft) { const n = SBCraft.nearNode(S.local, 130); if (n) { SBCraft.gather(n, S.local); return true; } }
            if (window.FieldNPC && S.local && FieldNPC.interact(S.local)) return true;      // 住人・祭壇
            if (townInteract(S.local)) return true;
            return false;
        }
        if (code === 'KeyG') { S.autoAim = !autoAim(); try { localStorage.setItem('sbAutoAim', S.autoAim ? '1' : '0'); } catch (e) { /* 保存できなくても続行 */ } toast(S.autoAim ? '🎯 オートエイム ON' : '🖱 マウスで狙う（エイムOFF）', 1400); return true; }
        return false;
    }
    // マウス（斜め視点の地面の座標 wx, wy）：左ボタンを押している間、そちらへ攻撃（lesson.html と同じ）
    function mouse(type, wx, wy) {
        if (type === 'dash') { if (S.local) dash(S.local); return; }
        if (wx != null) S.aim = { x: wx, y: wy };
        if (type === 'down' && !S.dead) { S.attackHeld = true; if (S.local) attack(S.local); } else if (type === 'up') S.attackHeld = false;
    }

    // ---------- HUD（DOM）。値が変わったときだけ書き換える。見た目・配置は lesson.html にそろえる ----------
    const hudEls = {};
    function hud(id) { return hudEls[id] || null; }
    const HUD_CSS = '.fbTop{position:absolute;top:8px;left:10px;width:min(300px,52%);pointer-events:none;z-index:30;font-family:inherit;color:#fff}.fbInfo{font-size:12px;opacity:.9;text-shadow:0 0 3px #000;margin-bottom:3px}'
        + '.fbBar{height:14px;background:rgba(0,0,0,.6);border:1px solid #444;border-radius:7px;overflow:hidden;position:relative;margin-bottom:4px}.fbBar>i{display:block;height:100%;width:100%;transition:width .12s}.fbBar>b{position:absolute;left:0;right:0;top:0;font-size:10px;font-weight:600;text-align:center;line-height:14px;text-shadow:0 0 3px #000}'
        + '.fbHp>i{background:linear-gradient(#5fe08e,#2fae62)}.fbEn>i{background:linear-gradient(#6fd2ff,#2f8ee0)}.fbSt>i{background:linear-gradient(#ffd84a,#e0a020)}.fbUl>i{background:linear-gradient(#ff9ad8,#c040a0)}.fbBar.ready{box-shadow:0 0 8px 2px #ff9ad8}.fbBar.flash{animation:fbFl .35s}@keyframes fbFl{50%{box-shadow:0 0 10px 3px #ff5a5a}}'
        + '.fbQuiz{position:absolute;left:50%;transform:translateX(-50%);bottom:8px;width:min(560px,calc(100% - 300px));min-width:280px;max-width:96%;background:rgba(20,24,36,.88);border:2px solid #2b3550;border-radius:12px;padding:8px 10px;z-index:31;pointer-events:auto;color:#fff;box-sizing:border-box}'
        + '.fbQ{font-size:1rem;font-weight:700;text-align:center;margin-bottom:6px;min-height:1.3em}.fbC{display:grid;grid-template-columns:1fr 1fr;gap:6px}.fbC button{padding:7px 4px;font-size:.88rem;border-radius:8px;border:2px solid #3a4870;background:#1c2540;color:#fff;cursor:pointer;touch-action:manipulation}.fbC button.ok{background:#1e7a45;border-color:#4be08a}.fbC button.ng{background:#8a2b2b;border-color:#ff7a7a}'
        + '.fbKeys{font-size:10px;opacity:.55;text-align:center;margin-top:4px}'
        + '.fbSk{position:absolute;right:8px;bottom:8px;display:flex;gap:6px;z-index:31;pointer-events:auto}.fbSk button{position:relative;width:58px;height:66px;border-radius:10px;border:2px solid #4a5a90;background:rgba(20,26,50,.85);color:#fff;padding:0;overflow:hidden;touch-action:none;user-select:none;-webkit-user-select:none;display:none}'
        + '.fbSk button.short{opacity:.5}.fbSk .k{position:absolute;left:4px;top:2px;font-size:10px;opacity:.8}.fbSk .ic{display:block;font-size:22px;margin-top:10px}.fbSk .nm{display:block;font-size:9px;line-height:1.1;margin-top:1px;overflow:hidden;white-space:nowrap}.fbSk .co{display:block;font-size:9px;color:#7fd1ff}.fbSk .cd{position:absolute;left:0;right:0;bottom:0;height:0;background:rgba(0,0,0,.62)}'
        + '.fbAtk{position:absolute;right:16px;bottom:84px;width:68px;height:68px;border-radius:50%;border:3px solid #fff;background:rgba(200,50,50,.8);color:#fff;font-size:30px;z-index:31;touch-action:none;user-select:none;-webkit-user-select:none}'
        + '.fbT{position:absolute;width:54px;height:54px;border-radius:50%;border:3px solid #fff;background:rgba(40,70,140,.85);color:#fff;font-size:22px;z-index:31;touch-action:none;user-select:none;-webkit-user-select:none}.fbT1{right:92px;bottom:96px}.fbT2{right:16px;bottom:160px}.fbT3{right:92px;bottom:160px;background:rgba(160,50,120,.88)}'
        + '.fbQX{position:absolute;right:6px;top:2px;background:none;border:none;color:#9aa;font-size:14px;cursor:pointer;padding:2px 6px}.fbQOpen{position:absolute;left:50%;transform:translateX(-50%);bottom:8px;z-index:31;pointer-events:auto;padding:7px 14px;border-radius:18px;border:2px solid #ffd84a;background:rgba(20,24,36,.9);color:#fff;font-size:13px;cursor:pointer;display:none}'
        /* スマホ（タッチ・画面が小さい）：全体を小さく、問題パネルは小さく折りたため、ボタンは右下にまとめる */
        + '.fbS .fbTop{width:min(176px,32%);top:4px;left:6px}.fbS .fbInfo{font-size:9px;margin-bottom:1px}.fbS .fbBar{height:9px;margin-bottom:2px;border-radius:5px}.fbS .fbBar>b{font-size:7px;line-height:9px}.fbS .fbSt{display:none}'
        + '.fbS #fieldMini{width:84px!important;height:58px!important;top:62px!important;left:6px!important}.fbS #fieldQuest{top:126px!important;left:6px!important;max-width:140px!important;font-size:9px!important;padding:4px 6px!important}'
        + '.fbS .fbMast{right:6px!important;top:4px!important;font-size:10px!important;padding:3px 7px!important}.fbS #fieldToast{font-size:11px!important;max-width:46%!important;top:4px!important;padding:3px 8px!important}.fbS #fieldFeed{font-size:10px!important;top:30px!important}'
        + '.fbS .fbQuiz{width:min(400px,calc(100% - 300px));min-width:200px;bottom:4px;padding:4px 6px;border-width:1px}.fbS .fbQ{font-size:.78rem;margin-bottom:3px;min-height:1.1em}.fbS .fbC{gap:3px}.fbS .fbC button{padding:4px 2px;font-size:.74rem;border-width:1px}.fbS .fbKeys{display:none}'
        + '.fbS .fbSk{right:4px;bottom:4px;gap:3px}.fbS .fbSk button{width:44px;height:50px;border-width:1px}.fbS .fbSk .ic{font-size:17px;margin-top:8px}.fbS .fbSk .nm{font-size:7px}.fbS .fbSk .co{font-size:7px}.fbS .fbSk .k{font-size:8px}'
        + '.fbS .fbAtk{right:8px;bottom:62px;width:52px;height:52px;font-size:22px;border-width:2px}.fbS .fbT{width:42px;height:42px;font-size:17px;border-width:2px}.fbS .fbT1{right:66px;bottom:64px}.fbS .fbT2{right:8px;bottom:120px}.fbS .fbT3{right:60px;bottom:116px}'
        + '.fbS #fbPrompt{bottom:84px!important;font-size:11px!important;padding:3px 8px!important}'
        /* ---- スマホの重なり対策：ノッチ・ホームバー・メニューボタン（--hud-l）・設定ボタン（--hud-r）をよける ---- */
        + '.fbTop{left:max(var(--hud-l,10px),calc(env(safe-area-inset-left,0px) + 10px))!important;top:max(8px,env(safe-area-inset-top,0px))!important}'
        + '.fbS .fbTop{left:max(var(--hud-l,6px),calc(env(safe-area-inset-left,0px) + 6px))!important;top:max(4px,env(safe-area-inset-top,0px))!important}'
        + '#fieldMini,#fieldQuest{margin-left:env(safe-area-inset-left,0px)}.fbMast{margin-right:env(safe-area-inset-right,0px);margin-top:env(safe-area-inset-top,0px)}'
        + '.fbSk,.fbAtk,.fbT{margin-right:env(safe-area-inset-right,0px);margin-bottom:env(safe-area-inset-bottom,0px)}.fbQuiz,.fbQOpen{margin-bottom:env(safe-area-inset-bottom,0px)}'
        + '.fbS #fieldToast,.fbS #fieldFeed{width:auto!important;max-width:calc(100% - 2 * (var(--hud-l,10px) + 186px))!important;font-size:11px!important}'
        + '#fieldToast,#fieldFeed{margin-top:env(safe-area-inset-top,0px)}';
    function ensureHud(parent) {
        if (S.hudReady || !parent) return;
        S.hudReady = true;
        if (getComputedStyle(parent).position === 'static') parent.style.position = 'relative';
        // メニューボタン（左上）・設定ボタン（右上）の位置を測って、HUD をその外側に置く（スマホで、重なって見えなくなるのを防ぐ）
        const layoutHud = () => {
            let l = 10, r = 8;
            const vw = window.innerWidth || 1000;
            const tg = document.querySelector('.mobile-menu-toggle');
            if (tg && tg.offsetParent !== null) { const rc = tg.getBoundingClientRect(); if (rc.width && rc.top < 90 && rc.left < 90) l = Math.round(rc.right + 6); }
            const gear = document.querySelector('.uis-gear');
            if (gear && gear.offsetParent !== null) { const rc = gear.getBoundingClientRect(); if (rc.width && rc.top < 90 && vw - rc.right < 90) r = Math.round(vw - rc.left + 6); }
            parent.style.setProperty('--hud-l', l + 'px'); parent.style.setProperty('--hud-r', r + 'px');
        };
        window.addEventListener('resize', layoutHud); window.addEventListener('orientationchange', () => setTimeout(layoutHud, 250)); setTimeout(layoutHud, 300); setInterval(layoutHud, 2500);
        const applySmall = () => { const small = isTouch() || Math.min(window.innerWidth || 1000, window.innerHeight || 1000) < 520; parent.classList.toggle('fbS', small); };      // スマホ・小さい画面では、画面UIをコンパクトにする
        applySmall(); window.addEventListener('resize', applySmall); window.addEventListener('orientationchange', applySmall);
        const st = document.createElement('style'); st.textContent = HUD_CSS; document.head.appendChild(st);
        const mk = (id, css, html, cls) => { const d = document.createElement('div'); d.id = id; if (cls) d.className = cls; if (css) d.style.cssText = css; if (html) d.innerHTML = html; parent.appendChild(d); hudEls[id] = d; return d; };
        const base = 'position:absolute;pointer-events:none;z-index:30;font-family:inherit;';
        const top = mk('fbTop', '', '<div class="fbInfo" data-info></div><div class="fbBar fbHp"><i></i><b data-hp></b></div><div class="fbBar fbEn" data-en><i></i><b data-entxt></b></div><div class="fbBar fbSt"><i style="width:0%"></i><b data-st></b></div><div class="fbBar fbUl"><i style="width:0%"></i><b data-ul></b></div>', 'fbTop');
        hudEls.fbEn = top.querySelector('[data-en]');
        const bars = top.querySelectorAll('.fbBar');
        S.hx = { info: top.querySelector('[data-info]'), hp: top.querySelector('[data-hp]'), hpb: bars[0].firstChild, en: top.querySelector('[data-entxt]'), enb: bars[1].firstChild, st: top.querySelector('[data-st]'), stb: bars[2].firstChild, ul: top.querySelector('[data-ul]'), ulb: bars[3].firstChild, ulr: bars[3] };
        mk('fbPrompt', base + 'left:50%;transform:translateX(-50%);bottom:152px;max-width:70%;text-align:center;color:#fff;background:rgba(10,14,30,.8);border:1px solid #ffd84a;border-radius:8px;padding:5px 12px;font-size:13px;display:none;');
        { const mb = document.createElement('button'); mb.type = 'button'; mb.className = 'fbMast'; mb.textContent = isTouch() ? '🌳熟練' : '🌳 熟練（K）'; mb.style.cssText = 'position:absolute;right:var(--hud-r,8px);top:8px;z-index:31;pointer-events:auto;padding:6px 10px;border-radius:16px;border:2px solid #fff;background:rgba(40,70,140,.85);color:#fff;font-size:12px;cursor:pointer'; mb.addEventListener('click', () => { if (window.SBMastery) SBMastery.openPanel(); }); parent.appendChild(mb); hudEls.fbMast = mb; }
        mk('fieldToast', base + 'top:8px;left:50%;transform:translateX(-50%);max-width:60%;text-align:center;color:#fff;background:rgba(10,14,30,.78);border:1px solid #7a8cff;border-radius:8px;padding:6px 12px;font-size:13px;display:none;');
        mk('fieldFeed', base + 'white-space:pre-line;top:44px;left:50%;transform:translateX(-50%);width:60%;max-width:420px;text-align:center;font-size:12px;color:#ffd84a;text-shadow:0 0 3px #000;');
        mk('fieldQuest', base + 'left:8px;top:218px;max-width:190px;color:#fff;font-size:12px;line-height:1.45;background:rgba(10,14,30,.72);border:1px solid #556;border-radius:8px;padding:6px 9px;display:none;');
        mk('fieldDead', base + 'inset:0;background:rgba(80,0,0,.55);color:#fff;align-items:center;justify-content:center;font-size:22px;font-weight:bold;text-align:center;display:none;', '<div>💀 倒れた…<br><span style="font-size:13px;font-weight:normal">町で復活します</span></div>');
        const mm = document.createElement('canvas'); mm.id = 'fieldMini'; mm.width = 132; mm.height = 92; mm.style.cssText = base + 'left:8px;top:116px;border:1px solid #556;border-radius:6px;background:#05070a;opacity:.92;'; parent.appendChild(mm); hudEls.fieldMini = mm;
        // 問題パネル（画面の下の真ん中）
        const qz = mk('fbQuiz', '', '<div class="fbQ" id="fbQ"></div><div class="fbC" id="fbC"></div><div class="fbKeys">WASD 移動 ／ Space・左クリック 攻撃 ／ Shift・右クリック ダッシュ ／ B ガード ／ R 必殺技 ／ Z X C V スキル ／ 1〜4 回答 ／ Tab 問題 ／ G エイム</div>', 'fbQuiz');
        hudEls.fbQuiz = qz; hudEls.fbQ = qz.querySelector('#fbQ'); hudEls.fbC = qz.querySelector('#fbC');
        { const x = document.createElement('button'); x.type = 'button'; x.className = 'fbQX'; x.textContent = '▼'; x.title = '問題をしまう（Tab）'; x.addEventListener('click', () => qToggle()); qz.appendChild(x);
          const o = document.createElement('button'); o.type = 'button'; o.className = 'fbQOpen'; o.textContent = '📖 問題を出す（Tab）'; o.addEventListener('click', () => qToggle()); parent.appendChild(o); hudEls.fbQOpen = o; }
        if (isTouch()) { const k = qz.querySelector('.fbKeys'); if (k) k.style.display = 'none'; }
        // 攻撃ボタン（タッチ操作のときだけ）
        const btn = document.createElement('button'); btn.id = 'fieldAtkBtn'; btn.type = 'button'; btn.textContent = '⚔'; btn.className = 'fbAtk'; if (!isTouch()) btn.style.display = 'none';
        const down = (e) => { e.preventDefault(); S.attackHeld = true; if (S.local) attack(S.local); }, up = () => { S.attackHeld = false; };
        btn.addEventListener('pointerdown', down); btn.addEventListener('pointerup', up); btn.addEventListener('pointerleave', up); btn.addEventListener('pointercancel', up);
        parent.appendChild(btn); hudEls.fieldAtk = btn;
        if (isTouch()) {      // タッチ操作：ダッシュ・ガード（押している間）・必殺技のボタン
            const mkb = (txt, css, dn, upf) => { const b = document.createElement('button'); b.type = 'button'; b.textContent = txt; b.className = 'fbT ' + css; b.addEventListener('pointerdown', (e) => { e.preventDefault(); dn(); }); if (upf) { b.addEventListener('pointerup', upf); b.addEventListener('pointerleave', upf); b.addEventListener('pointercancel', upf); } parent.appendChild(b); hudEls['fbT' + txt] = b; };
            mkb('💨', 'fbT1', () => { if (S.local) dash(S.local); });
            mkb('🛡', 'fbT2', () => guard(true), () => guard(false));
            mkb('💥', 'fbT3', () => { if (S.local) ultimate(S.local); });
        }
        // スキルボタン（装備スキル最大4つ。キーは Z X C V）
        const grid = document.createElement('div'); grid.id = 'fieldSkills'; grid.className = 'fbSk'; parent.appendChild(grid); hudEls.fieldSkills = grid;
        ['Z', 'X', 'C', 'V'].forEach((kk, i) => {
            const b = document.createElement('button'); b.type = 'button'; b.dataset.slot = i;
            b.innerHTML = '<span class="k">' + kk + '</span><span class="ic" data-ic></span><span class="nm" data-nm></span><span class="co" data-co></span><i class="cd" data-cd></i>';
            b.addEventListener('pointerdown', (e) => { e.preventDefault(); if (S.local) cast(i, S.local); });
            grid.appendChild(b);
        });
        qNext();
    }
    function setText(el, v, key) { if (el && el[key] !== v) el[key] = v; }
    function refreshHud(local, remotes) {
        S.local = local;
        const nowH = Date.now(); let p = S.hudPlayer;
        if (!p || nowH - (S.hudAt || 0) > 500) {      // プレイヤー情報と最大HPの計算は、毎フレームではなく0.5秒ごと
            S.hudAt = nowH; p = S.hudPlayer = S.getPlayer && S.getPlayer();
            if (p && typeof getBattleStats === 'function') { try { const st = getBattleStats(p); if (st && st.maxHp) S.maxHp = st.maxHp; } catch (e) { /* 取れなければ前回の値 */ } }
        }
        const X = S.hx;
        if (X) {
            setText(X.info, (isSafe(local.x, local.y) ? '🏠 ' + ZONES[0].name : '📍 ' + zoneLabel(local.x, local.y)) + (p ? '　' + (typeof levelLabel === 'function' ? levelLabel(p) : 'Lv.' + (p.level || 1)) : '') + (autoAim() ? '' : '　🖱エイム'), 'textContent');
            const hp = Math.round(S.hp * 100), hw = hp + '%';
            if (X.hpb.style.width !== hw) { X.hpb.style.width = hw; X.hpb.style.background = hp > 30 ? '' : 'linear-gradient(#ff8a8a,#d63a3a)'; }
            setText(X.hp, 'HP ' + Math.ceil(S.hp * S.maxHp) + ' / ' + Math.round(S.maxHp), 'textContent');
            const ew = Math.round(S.energy / S.emax * 100) + '%'; if (X.enb.style.width !== ew) X.enb.style.width = ew;
            setText(X.en, 'ENERGY ' + Math.floor(S.energy) + ' / ' + S.emax, 'textContent');
            const sw = Math.min(100, Q.streak * 10) + '%'; if (X.stb.style.width !== sw) X.stb.style.width = sw;
            setText(X.st, '連続正解 ' + Q.streak, 'textContent');
            const uw = Math.min(100, Math.floor(S.ult)) + '%'; if (X.ulb.style.width !== uw) X.ulb.style.width = uw;
            setText(X.ul, S.ult >= 100 ? 'R：必殺技 OK！' : '必殺技 ' + Math.floor(S.ult) + '%', 'textContent'); const rd = S.ult >= 100; if (S.ulReady !== rd) { S.ulReady = rd; X.ulr.classList.toggle('ready', rd); }
        }
        const sg = hudEls.fieldSkills;
        if (sg) {
            const key = S.sk.map(x => x ? x.id + x.form : '-').join('|');
            if (key !== S.skKey) { S.skKey = key; for (let i = 0; i < 4; i++) { const b = sg.children[i], x = S.sk[i]; b.style.display = x ? 'block' : 'none'; if (x) { b.querySelector('[data-ic]').textContent = (window.ActionSkills && ActionSkills.FORMS[x.form] && ActionSkills.FORMS[x.form].icon) || '✨'; b.querySelector('[data-nm]').textContent = x.name || ''; const c = S.skComp[i]; b.querySelector('[data-co]').textContent = c ? '⚡' + c.cost : ''; b.title = x.name || ''; } } }
            const nowT = Date.now();
            for (let i = 0; i < 4; i++) { if (!S.sk[i]) continue; const b = sg.children[i], rem = Math.max(0, S.cd[i] - nowT), pc = Math.round(Math.min(1, rem / (S.cdTotal[i] || 1000)) * 20) * 5, el = b._cd || (b._cd = b.querySelector('[data-cd]')), hh = pc + '%'; if (el.style.height !== hh) el.style.height = hh; const c = S.skComp[i], sh = !!(c && S.energy < c.cost); if (b.classList.contains('short') !== sh) b.classList.toggle('short', sh); }
        }
        if (nowH - (S.promptAt || 0) > 180) {      // 近くの入口・採取ポイント・町の施設の案内
            S.promptAt = nowH; let txt = '';
            const gt = gateNear(local, 170), nd = window.SBCraft ? SBCraft.promptFor(local) : null, ob = townObjNear(local, 150), sn = stallNear(local, 120);
            if (gt) txt = '🚪 ' + (isTouch() ? 'タップ' : 'E') + '：「' + gt.d.name + '」に入る'; else if (sn) txt = '🏪 ' + (isTouch() ? 'タップ' : 'E') + '：「' + sn.t + '」を見る（市場）'; else if (ob) txt = (isTouch() ? 'タップ' : 'E') + '：' + OBJ_LABEL[ob.k] + (ob.k === 'stall' ? (stalls.has(myId()) ? '（露店を閉じる）' : '（露店を開く）') : (ob.k === 'home' ? '（ここを復活・ログインの場所にする）' : '')); else if (nd) txt = nd.text;
            const pe = hudEls.fbPrompt; if (pe) { if (txt) { if (pe.textContent !== txt) pe.textContent = txt; if (pe.style.display !== 'block') pe.style.display = 'block'; } else if (pe.style.display !== 'none') pe.style.display = 'none'; }
        }
        const t = hudEls.fieldToast; if (t) { const on = S.toast && S.toast.until > Date.now(); if (on) { setText(t, S.toast.text, 'textContent'); if (t.style.display !== 'block') t.style.display = 'block'; } else if (t.style.display !== 'none') t.style.display = 'none'; }
        const fd = hudEls.fieldFeed; if (fd) setText(fd, S.feed.map(f => f.text).join('\n'), 'innerText');
        const q = S.quest, qe = hudEls.fieldQuest;
        if (qe) {
            let html = '';
            if (q && q.cur) html = '<b>📜 ' + BOSS_NAMES[q.cur] + '討伐</b><br>' + (q.frag ? '✅ 封印の欠片を入手<br>▶ 地域ボスを倒そう（' + ZONES[q.cur].name + '）' : '▶ ' + ZONES[q.cur].name + 'の洞窟で「洞窟の主」を倒し、封印の欠片を手に入れよう');
            if (html !== S.hudKey) { S.hudKey = html; qe.innerHTML = html; qe.style.display = html ? 'block' : 'none'; }
        }
        const now = Date.now(); if (now - S.mmAt > 250) { S.mmAt = now; drawMini(local, remotes); }
    }
    function drawMini(local, remotes) {
        const c = hudEls.fieldMini; if (!c) return; const g = c.getContext('2d'), sx = c.width / L.W, sy = c.height / L.H;
        for (let z = 0; z < 16; z++) { const o = cellOrigin(z); g.fillStyle = ZONES[z].bg; g.fillRect(o.x * sx, o.y * sy, L.CELL_W * sx + 1, L.CELL_H * sy + 1); }
        g.strokeStyle = 'rgba(0,0,0,.35)'; g.lineWidth = 1; for (let i = 1; i < 4; i++) { g.beginPath(); g.moveTo(i * L.CELL_W * sx, 0); g.lineTo(i * L.CELL_W * sx, c.height); g.stroke(); g.beginPath(); g.moveTo(0, i * L.CELL_H * sy); g.lineTo(c.width, i * L.CELL_H * sy); g.stroke(); }
        g.fillStyle = '#ffffff'; g.fillRect(SAFE.x * sx, SAFE.y * sy, Math.max(3, SAFE.w * sx), Math.max(3, SAFE.h * sy));
        g.fillStyle = '#7fe0ff'; for (const id in remotes) { const r = remotes[id]; g.fillRect(r.x * sx - 1, r.y * sy - 1, 3, 3); }
        const tg = questTarget(); if (tg) { g.fillStyle = '#ffd84a'; g.fillRect(tg.x * sx - 2, tg.y * sy - 2, 5, 5); }
        if (S.fb) { g.fillStyle = '#ff3b3b'; g.beginPath(); g.arc(S.fb.x * sx, S.fb.y * sy, 4, 0, 6.2832); g.fill(); }
        g.fillStyle = '#3ddc84'; g.strokeStyle = '#000'; g.lineWidth = 1; g.beginPath(); g.arc(local.x * sx, local.y * sy, 3.2, 0, 6.2832); g.fill(); g.stroke();
    }


    // ---------- 村長のクエスト画面 ----------
    function talkVillageHead(fallback) {
        const old = $('fieldQuestDlg'); if (old) old.remove();
        const q = S.quest, z = q.cur || nextZone(), all = q.done.length >= 15;
        const ov = document.createElement('div'); ov.id = 'fieldQuestDlg';
        ov.style.cssText = 'position:fixed;inset:0;z-index:99998;background:rgba(0,0,0,.65);display:flex;align-items:center;justify-content:center;padding:10px';
        const box = document.createElement('div');
        box.style.cssText = 'background:#1f2540;color:#eef;border:2px solid #d4a017;border-radius:12px;max-width:440px;width:100%;padding:16px 18px;font-size:.95rem;line-height:1.6';
        let h = '<div style="font-size:1.1rem;font-weight:bold;margin-bottom:6px">👴 村長</div>';
        if (all) h += '<div>おお…この世界の主たちを、すべて討ち果たしたのか。そなたこそ真の冒険者じゃ！</div>';
        else if (q.cur) {
            h += '<div>「<b>' + BOSS_NAMES[z] + '</b>」の件は進んでおるか。</div><div style="margin:8px 0;background:#2a3158;border-radius:8px;padding:8px 10px"><b>' + ZONES[z].name + '</b>（推奨Lv ' + recLevel(z) + '）<br>' + (q.frag ? '✅' : '⬜') + ' 洞窟の主を倒し、封印の欠片を手に入れる<br>⬜ 封印された「' + BOSS_NAMES[z] + '」を討伐する</div>';
        } else {
            h += '<div>世界には、人々を脅かす主たちがおる。まずは<b>' + ZONES[z].name + '</b>の主「<b>' + BOSS_NAMES[z] + '</b>」を討ってくれぬか。</div><div style="margin:8px 0;background:#2a3158;border-radius:8px;padding:8px 10px">推奨Lv ' + recLevel(z) + '<br>① 洞窟の主を倒し、封印の欠片を手に入れる<br>② 封印された「' + BOSS_NAMES[z] + '」を討伐する<br><small style="color:#aab">地図は町の外へ続いておる。歩いて向かうのじゃ。</small></div>';
        }
        h += '<div style="color:#aab;font-size:.8rem">達成 ' + q.done.length + ' / 15 地域</div><div style="margin-top:10px;display:flex;flex-wrap:wrap;gap:6px">';
        if (!all && !q.cur) h += '<button type="button" data-a="accept" style="background:#d4a017;color:#222;border:0;border-radius:8px;padding:8px 14px;font-weight:bold;cursor:pointer">引き受ける</button>';
        if (q.cur) h += '<button type="button" data-a="abandon" style="background:#7a3a3a;color:#fff;border:0;border-radius:8px;padding:8px 12px;cursor:pointer">この依頼をやめる</button>';
        if (typeof fallback === 'function') h += '<button type="button" data-a="old" style="background:#3a4470;color:#fff;border:0;border-radius:8px;padding:8px 12px;cursor:pointer">ステージのメインミッション</button>';
        h += '<button type="button" data-a="close" style="background:#555c7a;color:#fff;border:0;border-radius:8px;padding:8px 12px;cursor:pointer">閉じる</button></div>';
        box.innerHTML = h; ov.appendChild(box); document.body.appendChild(ov);
        const close = () => ov.remove();
        ov.addEventListener('click', (e) => { if (e.target === ov) close(); });
        box.addEventListener('click', (e) => {
            const a = e.target && e.target.dataset && e.target.dataset.a; if (!a) return;
            if (a === 'accept') { q.cur = z; q.frag = false; qSave(); S.hudKey = ''; toast('📜 依頼を引き受けた：' + BOSS_NAMES[z], 3000); close(); }
            else if (a === 'abandon') { q.cur = 0; q.frag = false; qSave(); S.hudKey = ''; close(); }
            else if (a === 'old') { close(); fallback(); }
            else close();
        });
    }

    function setActive(on) {
        S.active = !!on;
        Object.keys(hudEls).forEach(id => { const e = hudEls[id]; if (e && id !== 'fbEn' && id !== 'fbQ' && id !== 'fbC') e.style.visibility = on ? 'visible' : 'hidden'; });
        if (!on) S.attackHeld = false;
    }
    function onJoin() { applyLayer(loadLayer()); S.energy = Math.min(S.energy, 40); S.mobs.clear(); S.tel.length = 0; S.shots.clear(); S.fb = null; S.zone = -1; S.fxs.length = 0; if (!S.quest) S.quest = qLoad(); revive(); setTimeout(() => syncBuild(true), 400); }
    S.quest = qLoad();

    window.SBField = {
        layout: L, layer: () => LAYER, setLayer: setLayer, zones: ZONES, zoneAt: zoneAt, zoneLabel: zoneLabel, collides: collides, recLevel: recLevel,
        bind: bind, onJoin: onJoin, setActive: setActive, ensureHud: ensureHud,
        update: update, collect: collect, homeSpawn: homeSpawn, townInteract: townInteract, toast: toast, say: (x, y, t, c) => addText(x, y, t, c, 1.1), guard: guard, dash: dash, ultimate: ultimate, enterGate: () => { const g = gateNear(S.local, 170); return g ? enterDungeon(g) : false; }, groundFx: groundFx, drawTop: drawTop, key: key, mouse: mouse, isSafe: isSafe, isTouch: isTouch,
        attack: attack, cast: cast, tap: tap, speedMul: () => (S.buf.haste > Date.now() ? 1.3 : 1) * (1 + ((S.ex && S.ex.moveSpd) || 0)) * (weaponDef().kind === 'proj' ? 0.85 : 1), setHeld: (v) => { S.attackHeld = !!v; }, talkVillageHead: talkVillageHead,      // speedMul：遠距離武器を持つと移動速度-15%
        shakeAmount: () => S.shake > 0 ? 3 : 0,
        _state: S
    };
})();
