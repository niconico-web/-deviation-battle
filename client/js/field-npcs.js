// ============================================================
//  field-npcs.js ― フィールドの住人（NPC）・サイドミッション・世界の祭壇
// ------------------------------------------------------------
//  ・NPCは街だけでなく、野営地・集落・祭壇など、世界のあちこちに立っている（NPCS の表を足すだけで増やせる）
//  ・サイドミッション：魔物を倒す／ボスを倒す／ほかのNPCに会う、の組み合わせ。達成すると報酬（コイン・素材）と、「解放の印（flag）」がもらえる
//  ・祭壇：世界の境目にある。いつでも見える。ゲートキーパーは、条件を満たした人の前にだけ姿を現す。倒すと次の世界へ進める
//  ・大討伐戦のボス解放：RAID_GATES に書いたボスは、対応する印をもらうまで、大討伐戦の一覧に出ない
//  ・保存：このキャラだけの進み具合を localStorage に残す（キー 'sbNpcQ:キャラのid'）
//  ・field.js から init() で道具を受け取り、collect()（描く）・interact()（話す）・tap()（タップ）・onKill()（倒した）を呼ばれる
// ============================================================
(function (global) {
    'use strict';
    // ---------- 調整用の数字・表 ----------
    const TALK_R = 150;                          // 話しかけられる距離
    const RAID_GATES = { raid_velzark: 'velz' };  // 大討伐戦のボスid → 解放に必要なミッションid。ここに書いたものだけ、条件つきになる
    const WORLD_GATES = [                         // 世界の祭壇：[次の世界, ゲートキーパーのステージ, 必要な試練ミッション, 名前]
        { to: 2, stage: 'gate_world2', trial: 't2', name: '第二世界の祭壇', icon: '🗿' },
        { to: 3, stage: 'gate_world3', trial: 't3', name: '第三世界の祭壇', icon: '🗿' },
        { to: 4, stage: 'gate_world4', trial: 't4', name: '第四世界の祭壇', icon: '🗿' },
        { to: 5, stage: 'gate_world5', trial: 't5', name: '第五世界の祭壇', icon: '🗿' }
    ];
    const ALTAR_Z = 15, ALTAR_REL = { x: 1100, y: 4300, dx: 560 };      // 祭壇は、深淵の裂け目のマスに4つ並ぶ

    // ---------- ミッションの作り方（短い書き方） ----------
    const R = (coins, mats, flag) => ({ coins: coins || 0, mats: mats || null, flag: flag || null });
    const kill = (id, title, desc, z, n, rw, req) => ({ id: id, title: title, desc: desc, k: 'kill', z: z, n: n, rw: rw, req: req || [] });
    const boss = (id, title, desc, n, rw, req) => ({ id: id, title: title, desc: desc, k: 'boss', n: n, rw: rw, req: req || [] });
    const talk = (id, title, desc, npc, rw, req) => ({ id: id, title: title, desc: desc, k: 'talk', npc: npc, n: 1, rw: rw, req: req || [] });

    // ---------- 住人の表。位置は「マスの中の座標」（z=0 のはじまりの町だけ、世界の座標そのまま） ----------
    //  hide: 条件を満たすまで姿を見せない住人（ミッションidの一覧）
    const NPCS = [
        { id: 'guide', name: 'リーナ', role: '冒険者の案内人', icon: '🧝‍♀️', z: 0, x: 1180, y: 780, lines: ['ようこそ、旅人さん。この世界には、まだ誰も見たことのない場所がたくさんあるのよ。', '町を出たら、魔物の縄張りに気をつけてね。強い魔物ほど、奥に棲んでいるわ。'], missions: [
            kill('g1', 'はじめの一歩', '町のまわりの魔物を5体、倒してみましょう。', -1, 5, R(150, [{ r: 1, n: 3 }])),
            kill('g2', '草原の見回り', '草原の魔物が増えているの。12体ほど、数を減らしてくれる？', 1, 12, R(300, [{ r: 1, n: 4 }]), ['g1'])] },
        { id: 'smith', name: 'ガロン', role: '鍛冶屋', icon: '🔨', z: 0, x: 1700, y: 830, lines: ['いい武器は、いい素材から生まれる。腕のいい冒険者には、俺も腕を振るうぞ。'], missions: [
            kill('s1', '鉄屑集め', '魔物を20体倒して、鍛冶に使える素材を集めてきてくれ。', -1, 20, R(0, [{ r: 2, n: 4 }])),
            boss('s2', '強者の証', '地域の主か、フィールドを徘徊する強敵を1体、倒してみせろ。', 1, R(600, [{ r: 3, n: 3 }]), ['s1'])] },
        { id: 'crone', name: 'ミレイ婆', role: '水晶守りの老婆', icon: '🔮', z: 0, x: 1500, y: 560, lines: ['世界の果てには、祭壇があるのさ。そこで試練を越えた者だけが、次の世界へ続く扉の主と戦える。', '祭壇は誰にでも見える。じゃが、扉の主が姿を現すのは、条件を満たした者の前だけじゃよ。'], missions: [
            talk('c1', '祭壇の噂', '深淵の裂け目にいる祭壇の番人に、話を聞いてきておくれ。', 'warden', R(400, [{ r: 2, n: 3 }]))] },
        { id: 'herb', name: 'ナナ', role: '薬草師', icon: '🌿', z: 2, x: 1600, y: 3900, lines: ['この森の薬草は、傷によく効くの。でも最近、魔物が薬草畑を荒らして困っているの。'], missions: [
            kill('h1', '薬草畑を守って', '古の森の魔物を15体、追い払ってください。', 2, 15, R(350, [{ r: 2, n: 5 }]))] },
        { id: 'miner', name: 'ドルフ', role: '坑夫', icon: '⛏️', z: 4, x: 1600, y: 3900, lines: ['岩山の奥には、いい鉱石が眠っておる。だが、岩の魔物どもが邪魔でな。'], missions: [
            kill('m1', '坑道の安全確保', '岩山の魔物を15体、倒してくれ。', 4, 15, R(500, [{ r: 2, n: 4 }]))] },
        { id: 'nomad', name: 'ハシム', role: '砂の民', icon: '🐪', z: 6, x: 1600, y: 3900, lines: ['砂の海を渡るなら、水と覚悟を忘れるな。ここの魔物は、容赦がないぞ。'], missions: [
            kill('n1', '隊商の護衛', '灼熱の砂漠の魔物を15体、倒して隊商の道を開いてくれ。', 6, 15, R(600, [{ r: 3, n: 3 }]))] },
        { id: 'smelter', name: 'カグラ', role: '溶鉄師', icon: '🔥', z: 9, x: 1600, y: 3900, lines: ['火山の炎は、鉄を鍛えもするし、人を焼きもする。あんたはどっちだい？'], missions: [
            kill('f1', '炉を守れ', '火山地帯の魔物を15体、倒して炉の火を守っておくれ。', 9, 15, R(700, [{ r: 3, n: 4 }]))] },
        { id: 'fisher', name: 'ウミ', role: '漁師', icon: '🎣', z: 10, x: 1600, y: 3900, lines: ['海は、静かなときほど怖いんだ。波の下には、何かが潜んでる。'], missions: [
            kill('w1', '港の厄介者', '深海の海岸の魔物を15体、片づけてほしいんだ。', 10, 15, R(800, [{ r: 3, n: 4 }]))] },
        { id: 'traveler', name: 'カイ', role: '旅の剣士', icon: '🗡️', z: 1, x: 1800, y: 2600, lines: ['やあ、同じ旅人かい。野営の火にあたっていくといい。この世界は、広いぞ。'], missions: [
            boss('k1', '主への挑戦', '強い魔物を1体、仲間と一緒に倒してみないか？', 1, R(500, [{ r: 2, n: 4 }]))] },
        { id: 'veteran', name: 'ゴードン', role: '退役兵', icon: '🪖', z: 3, x: 2000, y: 2200, lines: ['かつてここは戦場だった。今は魔物が棲みつき、亡霊の声が聞こえる夜もある。'], missions: [
            kill('v1', '戦場の掃討', '荒野の戦場の魔物を18体、倒してくれ。', 3, 18, R(650, [{ r: 2, n: 5 }]))] },
        { id: 'hermit', name: '沼の隠者', role: '世捨て人', icon: '🧙', z: 5, x: 1800, y: 1800, lines: ['……ここまで来る者は珍しい。この沼は、近づく者の心を試す。'], missions: [
            kill('e1', '沼の瘴気', '呪われた沼地の魔物を18体、倒して瘴気を鎮めてくれ。', 5, 18, R(750, [{ r: 3, n: 3 }]))] },
        { id: 'frostwalker', name: 'シズカ', role: '氷原の探索者', icon: '🧊', z: 7, x: 3000, y: 3800, lines: ['凍てつく風の中に、古代の遺跡が眠っているの。凍らない炎を探しているのよ。'], missions: [
            kill('i1', '氷の遺跡の調査', '氷の遺跡の魔物を18体、倒して調査を手伝って。', 7, 18, R(800, [{ r: 3, n: 4 }]))] },
        { id: 'gravekeeper', name: '墓守のオルド', role: '墓守', icon: '⚰️', z: 12, x: 2600, y: 3000, lines: ['眠れぬ者たちが、夜霧の中をさまよっておる。静かにしてやってくれんか。'], missions: [
            kill('b1', '眠れぬ死者たち', '夜霧の墓地の魔物を20体、安らかに眠らせてやってくれ。', 12, 20, R(1000, [{ r: 4, n: 3 }]))] },
        { id: 'nun', name: 'シスター・エル', role: '廃教会の修道女', icon: '⛪', z: 14, x: 3000, y: 3600, lines: ['堕ちた天使の祈りが、まだここに残っています。どうか、迷える魂を……。'], missions: [
            kill('u1', '堕天の祈り', '堕天の廃教会の魔物を20体、倒して魂を鎮めてください。', 14, 20, R(1100, [{ r: 4, n: 3 }]))] },
        { id: 'warden', name: '祭壇の番人', role: '世界の境目を守る者', icon: '🛡️', z: 15, x: 1400, y: 3800, lines: ['ここが世界の境目。次の世界へ進みたいなら、祭壇で、扉の主に打ち勝て。', '主は、試練を越え、準備を整えた者の前にだけ姿を現す。祭壇の灯りを、よく見ておけ。'], missions: [
            kill('t2', '第二世界への試練', '深淵の裂け目の魔物を20体、倒して力を示せ。', 15, 20, R(1500, [{ r: 4, n: 3 }])),
            kill('t3', '第三世界への試練', '強敵を2体と、深淵の魔物を30体、倒してみせろ。', 15, 30, R(2500, [{ r: 4, n: 4 }]), ['t2']),
            boss('t4', '第四世界への試練', 'フィールドの強敵を3体、倒してみせろ。', 3, R(4000, [{ r: 4, n: 5 }]), ['t3']),
            kill('t5', '第五世界への試練', '深淵の裂け目の魔物を60体、倒せ。', 15, 60, R(6000, [{ r: 4, n: 6 }]), ['t4'])] },
        { id: 'shade', name: '影の鍛冶師', role: '名を隠した者', icon: '🌑', z: 15, x: 2600, y: 3400, hide: ['t5'], lines: ['……試練を終えた者か。見えているなら、話は早い。', '大討伐戦の最奥に、まだ誰も辿り着けていない者がいる。その扉を、おまえに開けてやろう。'], missions: [
            boss('velz', '最後の扉', '強敵を5体、倒してみせろ。扉は、そのあとで開く。', 5, R(8000, [{ r: 4, n: 8 }], 'raid_velzark'), ['t5'])] }
    ];
    const BY_ID = {}; NPCS.forEach(n => { BY_ID[n.id] = n; });

    // ---------- 状態 ----------
    let E = null, ST = null, stKey = '';
    const hasEnv = () => !!E;
    const pid = () => (E && E.myId && E.myId()) || 'anon';
    function load() {
        const key = 'sbNpcQ:' + pid();
        if (ST && stKey === key) return ST;
        stKey = key;
        try { ST = JSON.parse(localStorage.getItem(key) || 'null'); } catch (e) { ST = null; }
        if (!ST || typeof ST !== 'object') ST = {};
        ST.acc = ST.acc || {}; ST.done = ST.done || {}; ST.flags = ST.flags || {};
        return ST;
    }
    function save() { try { localStorage.setItem(stKey, JSON.stringify(ST)); } catch (e) { /* 保存できなくても、この回は有効 */ } }
    const MISSIONS = {}; NPCS.forEach(n => n.missions.forEach(m => { m.npcId = n.id; MISSIONS[m.id] = m; }));
    const isDone = id => !!load().done[id];
    const reqOk = m => m.req.every(isDone);
    const npcVisible = n => !n.hide || n.hide.every(isDone);
    // その住人が、いま見せるミッション（まだ終えていない、いちばん先のもの）
    function curMission(n) { for (let i = 0; i < n.missions.length; i++) { const m = n.missions[i]; if (!isDone(m.id)) return reqOk(m) ? m : null; } return null; }
    const accepted = m => !!load().acc[m.id];
    const progress = m => (load().acc[m.id] && load().acc[m.id].p) | 0;
    const complete = m => accepted(m) && progress(m) >= m.n;

    // ---------- 倒した／話した ----------
    function onKill(d) {      // サーバーから「倒すのに加わった」と知らせが来た。d.k=魔物の種類（3以上がボス級）、d.z=地域
        if (!hasEnv() || !d) return; load(); let changed = false;
        NPCS.forEach(n => n.missions.forEach(m => {
            const a = ST.acc[m.id]; if (!a || ST.done[m.id] || a.p >= m.n) return;
            if (m.k === 'kill' && (m.z < 0 || m.z === d.z)) { a.p++; changed = true; }
            else if (m.k === 'boss' && (d.k | 0) >= 3) { a.p++; changed = true; }
            else return;
            if (a.p >= m.n) E.toast('📜 「' + m.title + '」の目標を達成！　' + n.name + 'に報告しよう', 3500);
            else if (a.p % 5 === 0) E.toast('📜 ' + m.title + '：' + a.p + ' / ' + m.n, 1400);
        }));
        if (changed) save();
    }
    function onTalkTo(npcId) {      // 「会いに行く」ミッションの進行
        load(); let changed = false;
        NPCS.forEach(n => n.missions.forEach(m => { const a = ST.acc[m.id]; if (a && m.k === 'talk' && m.npc === npcId && a.p < 1) { a.p = 1; changed = true; E.toast('📜 「' + m.title + '」の目標を達成！　' + n.name + 'に報告しよう', 3500); } }));
        if (changed) save();
    }
    function give(m) {      // 報酬
        const rw = m.rw, out = [];
        if (rw.coins) {
            try { const p = E.getPlayer(); if (p) { p.coins = (p.coins || 0) + rw.coins; if (typeof savePlayer === 'function') savePlayer(p); else localStorage.setItem('player', JSON.stringify(p)); out.push('🪙' + rw.coins); } } catch (e) { console.warn('[NPC] コインの付与に失敗:', e); }
        }
        if (rw.mats) { try { E.giveMaterials(rw.mats).forEach(x => out.push(x)); } catch (e) { /* 素材の付与に失敗しても続ける */ } }
        if (rw.flag) { load().flags[rw.flag] = 1; out.push('🔓 解放：' + rw.flag); }
        return out;
    }

    // ---------- 位置 ----------
    function posOf(n) { const o = E.cellOrigin(n.z); return { x: o.x + n.x, y: o.y + n.y }; }
    function altarPos(i) { const o = E.cellOrigin(ALTAR_Z); return { x: o.x + ALTAR_REL.x + i * ALTAR_REL.dx, y: o.y + ALTAR_REL.y }; }
    function nearNpc(local, r) {
        let best = null, bd = r || TALK_R;
        NPCS.forEach(n => { if (!npcVisible(n)) return; const p = posOf(n), d = Math.hypot(p.x - local.x, p.y - local.y); if (d < bd) { bd = d; best = n; } });
        return best;
    }
    function nearAltar(local, r) {
        let best = null, bd = r || 190;
        WORLD_GATES.forEach((g, i) => { const p = altarPos(i), d = Math.hypot(p.x - local.x, p.y - local.y); if (d < bd) { bd = d; best = i; } });
        return best;
    }

    // ---------- 祭壇の状態 ----------
    function hackData() { try { return window.HW ? HW.load() : null; } catch (e) { return null; } }
    function altarState(i) {
        const g = WORLD_GATES[i], h = hackData() || {}, cleared = !!(h.cleared && (h.cleared[g.stage] | 0) > 0);
        const gate = !!h['gateOpen' + g.to], trial = isDone(g.trial);
        const need = [];
        if (!gate) need.push('前の世界の最終ステージを、クリアする');
        if (!trial) need.push('祭壇の番人の「' + (MISSIONS[g.trial] ? MISSIONS[g.trial].title : '試練') + '」を、達成する');
        return { cleared: cleared, open: gate && trial, need: need };
    }
    function challenge(i) {
        const g = WORLD_GATES[i], s = altarState(i);
        if (s.cleared) { E.toast('✨ この扉は、すでに開かれている。第' + g.to + '世界へ進める', 3000); return true; }
        if (!s.open) { E.toast('🔒 扉の主は、まだ姿を現さない…（' + s.need.join(' / ') + '）', 4500); return true; }
        if (!confirm('扉の主「ゲートキーパー」が、祭壇に姿を現した。\\n\\n挑みますか？（倒すと、第' + g.to + '世界へ進めます）')) return true;
        if (window.SBCost && !SBCost.guard()) return true;
        try { if (typeof window.cancelStudyTimer === 'function') window.cancelStudyTimer(); } catch (e) { /* 無ければ無視 */ }
        try { localStorage.setItem('sbStageLaunch', JSON.stringify({ stageId: g.stage, mode: 'solo', roomId: null, healer: (window.SBProg ? SBProg.healerPower() : 0), diff: 0, startFloor: 1, at: Date.now() })); } catch (e) { /* 保存できなければ、出発しない */ return true; }
        location.href = 'lesson.html'; return true;
    }

    // ---------- 会話の窓 ----------
    function say(n) {
        const old = document.getElementById('fieldNpcDlg'); if (old) old.remove();
        onTalkTo(n.id);
        const ov = document.createElement('div'); ov.id = 'fieldNpcDlg';
        ov.style.cssText = 'position:fixed;inset:0;z-index:99998;background:rgba(0,0,0,.65);display:flex;align-items:center;justify-content:center;padding:10px';
        const box = document.createElement('div');
        box.style.cssText = 'background:#1f2540;color:#eef;border:2px solid #d4a017;border-radius:12px;max-width:440px;width:100%;padding:16px 18px;font-size:.95rem;line-height:1.6;max-height:90vh;overflow:auto';
        const m = curMission(n), btn = (a, t, bg) => '<button type="button" data-a="' + a + '" style="background:' + (bg || '#3a4470') + ';color:#fff;border:0;border-radius:8px;padding:8px 14px;font-weight:bold;cursor:pointer">' + t + '</button>';
        const rwTxt = r => [r.coins ? '🪙' + r.coins : '', r.mats ? '素材' : '', r.flag ? '🔓 新しい扉' : ''].filter(Boolean).join(' ');
        let h = '<div style="font-size:1.1rem;font-weight:bold;margin-bottom:2px">' + n.icon + ' ' + n.name + '</div><div style="color:#aab;font-size:.8rem;margin-bottom:8px">' + n.role + '</div>';
        h += '<div>' + n.lines[Math.floor(Math.random() * n.lines.length)] + '</div>';
        let act = '';
        if (m) {
            h += '<div style="margin:10px 0;background:#2a3158;border-radius:8px;padding:8px 10px"><b>📜 ' + m.title + '</b><br>' + m.desc;
            if (!accepted(m)) { h += '<br><span style="color:#ffd86a">報酬：' + rwTxt(m.rw) + '</span></div>'; act = btn('accept', '引き受ける', '#d4a017'); }
            else if (complete(m)) { h += '<br><span style="color:#9fe0a0">目標を達成した！</span></div>'; act = btn('report', '報告する', '#2f8f5b'); }
            else { h += '<br>進み具合：<b>' + progress(m) + ' / ' + m.n + '</b></div>'; act = btn('abandon', 'やめる', '#7a3a3a'); }
        } else if (n.missions.every(x => isDone(x.id))) h += '<div style="margin-top:8px;color:#9fe0a0">（頼みごとは、すべて終わった）</div>';
        else h += '<div style="margin-top:8px;color:#aab">（今は、頼みごとはない）</div>';
        h += '<div style="margin-top:10px;display:flex;flex-wrap:wrap;gap:6px">' + act + btn('close', '閉じる', '#555c7a') + '</div>';
        box.innerHTML = h; ov.appendChild(box); document.body.appendChild(ov);
        const close = () => ov.remove();
        ov.addEventListener('click', e => { if (e.target === ov) close(); });
        box.addEventListener('click', e => {
            const a = e.target && e.target.dataset && e.target.dataset.a; if (!a) return;
            if (a === 'accept' && m) { load().acc[m.id] = { p: 0 }; save(); E.toast('📜 引き受けた：' + m.title, 2600); close(); }
            else if (a === 'abandon' && m) { delete load().acc[m.id]; save(); close(); }
            else if (a === 'report' && m && complete(m)) { const got = give(m); load().done[m.id] = 1; delete load().acc[m.id]; save(); E.toast('🎉 達成！「' + m.title + '」　' + got.join(' '), 5000); close(); }
            else close();
        });
    }

    // ---------- 描く ----------
    function drawNpc(ctx, n, local) {
        const I = global.SBIso, T = performance.now() / 1000, p = posOf(n); I.proj(p.x, p.y, null); const x = I.sx, y = I.sy;
        ctx.fillStyle = 'rgba(0,0,0,0.28)'; ctx.beginPath(); ctx.ellipse(x, y, 20, 7, 0, 0, 6.2832); ctx.fill();
        ctx.textAlign = 'center'; ctx.font = '34px sans-serif'; ctx.fillStyle = '#fff'; ctx.fillText(n.icon, x, y - 8 + Math.sin(T * 2 + p.x) * 1.5);
        const m = curMission(n); let mark = '';
        if (m) mark = !accepted(m) ? '❗' : (complete(m) ? '❓' : '…');
        ctx.font = 'bold 12px sans-serif'; ctx.strokeStyle = 'rgba(0,0,0,0.85)'; ctx.lineWidth = 3;
        const lb = n.name + (mark ? ' ' + mark : ''); ctx.strokeText(lb, x, y - 50); ctx.fillStyle = mark === '❓' ? '#9fe0a0' : '#ffe9a8'; ctx.fillText(lb, x, y - 50);
        if (local && Math.hypot(p.x - local.x, p.y - local.y) < TALK_R) { const tx = E.isTouch() ? 'タップで話す' : 'Enter / E で話す'; ctx.font = 'bold 11px sans-serif'; ctx.strokeText(tx, x, y + 20); ctx.fillStyle = '#fff'; ctx.fillText(tx, x, y + 20); }
    }
    function drawAltar(ctx, i, local) {
        const I = global.SBIso, T = performance.now() / 1000, g = WORLD_GATES[i], p = altarPos(i), s = altarState(i); I.proj(p.x, p.y, null); const x = I.sx, y = I.sy;
        ctx.fillStyle = 'rgba(0,0,0,0.32)'; ctx.beginPath(); ctx.ellipse(x, y, 62, 22, 0, 0, 6.2832); ctx.fill();
        ctx.fillStyle = '#4a4458'; ctx.beginPath(); ctx.ellipse(x, y - 6, 50, 17, 0, 0, 6.2832); ctx.fill(); ctx.fillStyle = '#625a74'; ctx.fillRect(x - 50, y - 24, 100, 18); ctx.fillStyle = '#756c8a'; ctx.beginPath(); ctx.ellipse(x, y - 24, 50, 17, 0, 0, 6.2832); ctx.fill();
        const gl = 0.35 + 0.25 * Math.sin(T * 2.4 + i);
        ctx.fillStyle = s.cleared ? 'rgba(120,255,170,' + gl + ')' : (s.open ? 'rgba(255,120,80,' + (gl + 0.2) + ')' : 'rgba(150,150,190,' + (gl * 0.5) + ')'); ctx.beginPath(); ctx.ellipse(x, y - 24, 30, 10, 0, 0, 6.2832); ctx.fill();      // 灯り：消えている→灰色／主が現れる→赤／解放済み→緑
        ctx.textAlign = 'center';
        if (s.open && !s.cleared) { ctx.font = '46px sans-serif'; ctx.fillStyle = '#fff'; ctx.fillText(g.icon, x, y - 40 + Math.sin(T * 3) * 3); }      // ゲートキーパー
        else if (s.cleared) { ctx.font = '26px sans-serif'; ctx.fillStyle = '#fff'; ctx.fillText('✨', x, y - 38); }
        ctx.font = 'bold 13px sans-serif'; ctx.strokeStyle = 'rgba(0,0,0,0.85)'; ctx.lineWidth = 3; const lb = '⛩ ' + g.name; ctx.strokeText(lb, x, y - 92); ctx.fillStyle = '#ffe9a8'; ctx.fillText(lb, x, y - 92);
        if (local && Math.hypot(p.x - local.x, p.y - local.y) < 260) {
            ctx.font = 'bold 11px sans-serif'; const near = Math.hypot(p.x - local.x, p.y - local.y) < 190;
            const t1 = s.cleared ? '解放済み（第' + g.to + '世界へ進める）' : (s.open ? 'ゲートキーパーが姿を現した！' + (near ? (E.isTouch() ? '（タップで挑む）' : '（Enter / E で挑む）') : '') : '🔒 ' + s.need.join(' / '));
            ctx.strokeText(t1, x, y + 24); ctx.fillStyle = s.open ? '#ffb08a' : '#fff'; ctx.fillText(t1, x, y + 24);
        }
    }

    // ---------- field.js との接点 ----------
    function init(env) { E = env; load(); }
    function collect(list, ctx, I, far, local) {
        if (!hasEnv() || !I) return; const lc = local || E.local && E.local();
        NPCS.forEach(n => { if (!npcVisible(n)) return; const p = posOf(n); if (far(p.x, p.y, 120)) return; list.push({ d: p.x + p.y, f: () => drawNpc(ctx, n, lc) }); });
        WORLD_GATES.forEach((g, i) => { const p = altarPos(i); if (far(p.x, p.y, 260)) return; list.push({ d: p.x + p.y, f: () => drawAltar(ctx, i, lc) }); });
    }
    function interact(local) {      // E / Enter：近くの祭壇か住人に話しかける
        if (!hasEnv() || !local) return false;
        const a = nearAltar(local, 190); if (a != null) return challenge(a);
        const n = nearNpc(local, TALK_R); if (n) { say(n); return true; }
        return false;
    }
    function tap(sx, sy, local) {      // 画面のタップ（斜め視点の画面座標）。近ければ話す、遠ければ「近づこう」
        if (!hasEnv() || !local || !global.SBIso) return false; const I = global.SBIso;
        for (let i = 0; i < NPCS.length; i++) { const n = NPCS[i]; if (!npcVisible(n)) continue; const p = posOf(n); I.proj(p.x, p.y, null); if (Math.hypot(I.sx - sx, I.sy - 20 - sy) < 44) { if (Math.hypot(p.x - local.x, p.y - local.y) < TALK_R) say(n); else E.toast('もう少し近づこう', 1200); return true; } }
        for (let i = 0; i < WORLD_GATES.length; i++) { const p = altarPos(i); I.proj(p.x, p.y, null); if (Math.hypot(I.sx - sx, I.sy - 30 - sy) < 70) { if (Math.hypot(p.x - local.x, p.y - local.y) < 190) return challenge(i); E.toast('祭壇に、もう少し近づこう', 1400); return true; } }
        return false;
    }
    // 大討伐戦：条件つきのボスだけ、印をもらうまで一覧に出さない
    function raidOpen(raidId) { const need = RAID_GATES[raidId]; if (!need) return true; try { return !!load().flags[need === 'velz' ? 'raid_velzark' : need] || isDone(need); } catch (e) { return true; } }
    function pid2() { return pid(); }

    global.FieldNPC = { init: init, collect: collect, interact: interact, tap: tap, onKill: onKill, raidOpen: raidOpen, npcs: NPCS, missions: MISSIONS, _state: () => load(), _pid: pid2 };
    // field.js が読み込まれていなくても、大討伐戦の一覧（stage-lobby.js）が条件を調べられるよう、保存だけは単独で読めるようにしておく
    global.FieldNPCGate = { raidOpen: function (raidId) {
        const need = RAID_GATES[raidId]; if (!need) return true;
        try { const p = JSON.parse(localStorage.getItem('player') || 'null'), key = 'sbNpcQ:' + ((p && p.id) || 'anon'), s = JSON.parse(localStorage.getItem(key) || 'null'); return !!(s && s.flags && s.flags['raid_velzark']) || !!(s && s.done && s.done[need]); } catch (e) { return true; }
    } };
})(typeof window !== 'undefined' ? window : globalThis);
