// ============================================================
// quest.js ― クエスト発注システムの画面（町の「クエスト」ボタン）
//  ・受注する：一覧から選び、受注料を払って挑む（3回までは試しで受注料なし・報酬なし）。合言葉つきのクエストもある
//  ・発注する：ボス・技・雑魚・出現のタイミングをとても細かく決めて、テストプレイでクリアし、報酬（コイン／アイテム）を預けて公開する
//  ・預けた報酬・受注料・払い戻しは、サーバー（server/managers/QuestManager.js）が管理し、メッセージ箱に届く
//  ・クエストの形と数字の範囲は quest-schema.js、ステージとしての実行は quest-stage.js と practice.js
// ============================================================
(function () {
    'use strict';
    const S = window.QuestSchema; if (!S) return;
    const OUTBOX = 'sbQuestOutbox', DRAFT = 'sbQuestDraft';
    const jget = (k, d) => { try { const v = JSON.parse(localStorage.getItem(k) || 'null'); return v == null ? d : v; } catch (e) { return d; } };
    const jset = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* 容量不足 */ } };
    const player = () => { try { return typeof getPlayerData === 'function' ? getPlayerData() : null; } catch (e) { return null; } };
    const pid = () => { const p = player(); if (!p) return ''; try { const n = window.SeasonSys && window.SeasonSys.netId(); if (n) return String(n); } catch (e) { /* 通常のID */ } return String(p.id); };
    const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
    const fmt = (n) => Number(n || 0).toLocaleString('ja-JP');
    const api = (action, body) => fetch('/api/quest/' + action, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }).then((r) => r.json()).catch(() => ({ ok: false, offline: true, message: 'サーバーに接続できません。通信できる状態でもう一度お試しください' }));
    const BTN = 'background:#4a63ff;color:#fff;border:0;border-radius:8px;padding:8px 12px;margin:3px 4px 3px 0;cursor:pointer;font-weight:bold';
    const BTN2 = 'background:#2f9e5b;color:#fff;border:0;border-radius:8px;padding:8px 12px;margin:3px 4px 3px 0;cursor:pointer;font-weight:bold';
    const BTN3 = 'background:#444c70;color:#fff;border:0;border-radius:8px;padding:6px 10px;margin:3px 4px 3px 0;cursor:pointer';
    const BTN4 = 'background:#b03a3a;color:#fff;border:0;border-radius:8px;padding:6px 10px;margin:3px 4px 3px 0;cursor:pointer';
    const INP = 'box-sizing:border-box;background:#0f1426;color:#fff;border:1px solid #5a6aa8;border-radius:6px;padding:6px;margin:2px 0';
    const CARD = 'border:1px solid #3a4470;border-radius:10px;padding:10px;margin:8px 0;background:#161c33';

    function el(tag, props, kids) {
        const e = document.createElement(tag);
        Object.keys(props || {}).forEach((k) => { if (props[k] === undefined || props[k] === null || props[k] === false) return;      // checked/selected に undefined を入れて「ついている」扱いにならないように
            if (k === 'style') e.style.cssText = props[k]; else if (k === 'text') e.textContent = props[k]; else if (k === 'html') e.innerHTML = props[k]; else if (k.slice(0, 2) === 'on') e[k] = props[k]; else e.setAttribute(k, props[k]); });
        (kids || []).forEach((c) => { if (c) e.appendChild(typeof c === 'string' ? document.createTextNode(c) : c); });
        return e;
    }
    const btn = (label, style, fn) => el('button', { type: 'button', style: style, text: label, onclick: fn });

    let root = null, body = null, msgEl = null;
    const say = (t, ok) => { if (msgEl) { msgEl.textContent = t || ''; msgEl.style.color = ok ? '#8affb0' : '#ffd84a'; } };
    function open() {
        if (root) return;
        root = el('div', { style: 'position:fixed;inset:0;z-index:99990;background:rgba(0,0,0,.72);display:flex;align-items:center;justify-content:center;padding:8px' });
        const box = el('div', { style: 'background:#1b2036;color:#eef;border:2px solid #7a8cff;border-radius:12px;max-width:640px;width:100%;max-height:94vh;overflow:auto;padding:12px;font-size:.92rem;line-height:1.55' });
        msgEl = el('div', { style: 'min-height:1.3em;color:#ffd84a;font-weight:bold' });
        body = el('div');
        box.appendChild(el('div', { style: 'display:flex;justify-content:space-between;align-items:center' }, [el('b', { text: '📜 クエスト', style: 'font-size:1.15rem' }), btn('✕', BTN3, close)]));
        box.appendChild(el('div', {}, [btn('受注する', BTN, showBrowse), btn('発注する', BTN, showMine)]));
        box.appendChild(msgEl); box.appendChild(body); root.appendChild(box); document.body.appendChild(root);
        flush().then(() => { const last = jget('sbQuestLast', null); if (last && Date.now() - last.at < 600000) { say('📜 ' + last.message, last.ok); jset('sbQuestLast', null); } });
        showBrowse();
    }
    function close() { if (root) { root.remove(); root = null; body = null; msgEl = null; } }
    const coins = () => { const p = player(); return p ? (p.coins | 0) : 0; };
    function spendCoins(n) { const p = player(); if (!p || !window.SBMarketItems) return false; p.coins = Math.max(0, (p.coins | 0) - n); window.SBMarketItems.savePlayer(p); return true; }

    // ---------- 出発 ----------
    function preflight() {
        if (window.SBProg && SBProg.lvLocked && SBProg.lvLocked()) { say(SBProg.lockMsg('クエスト')); return false; }
        if (window.SBCost && SBCost.guard && !SBCost.guard()) return false;
        return true;
    }
    function launchStage(def, meta, token) {
        if (typeof window.cancelStudyTimer === 'function') window.cancelStudyTimer();
        try { localStorage.setItem('sbStageLaunch', JSON.stringify({ stageId: 'q_' + meta.id, mode: 'solo', roomId: null, diff: 0, at: Date.now(), questDef: def, questMeta: meta, questToken: token, questPid: pid() })); } catch (e) { say('出発できませんでした'); return; }
        location.href = 'lesson.html';
    }

    // ---------- 受注する ----------
    let browseQ = '', browseSort = 'new';
    async function showBrowse() {
        body.innerHTML = ''; say('');
        const q = el('input', { placeholder: 'クエスト名・ボス名・依頼者で検索', value: browseQ, style: INP + ';width:60%' }), sort = el('select', { style: INP }, [['new', '新しい順'], ['reward', '報酬が多い順'], ['cheap', '受注料が安い順']].map((o) => el('option', { value: o[0], text: o[1], selected: o[0] === browseSort ? 'selected' : undefined })));
        const list = el('div', { text: '読み込み中…' });
        const go = async () => { browseQ = q.value; browseSort = sort.value; const r = await api('list', { playerId: pid(), q: browseQ, sort: browseSort }); list.innerHTML = ''; if (!r.ok) { list.textContent = r.message || '読み込めませんでした'; return; } if (!r.rows.length) list.textContent = '受注できるクエストはありません。「発注する」から、最初のクエストを作ってみよう！'; r.rows.forEach((x) => list.appendChild(card(x))); };
        q.onchange = go; sort.onchange = go;
        body.appendChild(el('div', {}, [q, sort, btn('検索', BTN3, go)])); body.appendChild(list); go();
    }
    function bossIcon(b) {
        if (b.pix) { const c = el('canvas', { width: b.pix.w, height: b.pix.h, style: 'width:48px;height:48px;image-rendering:pixelated;vertical-align:middle;background:#0b0f1d;border-radius:6px' }), g = c.getContext('2d'); b.pix.rows.forEach((r, y) => { for (let x = 0; x < r.length; x++) { const col = b.pix.pal[r[x]]; if (col) { g.fillStyle = col; g.fillRect(x, y, 1, 1); } } }); return c; }
        return el('span', { text: b.icon || '👹', style: 'font-size:2rem;vertical-align:middle' });
    }
    function rewardText(x) { const a = []; if (x.perCoins) a.push('💰 ' + fmt(x.perCoins) + 'コイン／クリア'); x.items.forEach((it) => a.push('🎁 ' + esc(it.data.name || it.kind) + (it.data.count > 1 ? '×' + it.data.count : ''))); return a.join('　') || '（報酬なし）'; }
    function card(x) {
        const c = el('div', { style: CARD });
        c.appendChild(el('div', { style: 'display:flex;gap:10px;align-items:center' }, [bossIcon(x.boss), el('div', { style: 'flex:1' }, [el('b', { text: x.name + (x.hasPass ? ' 🔒' : '') }), el('div', { html: '<small style="color:#9ab">依頼者：' + esc(x.owner) + '　ボス：' + esc(x.boss.name) + '</small>' })])]));
        if (x.desc) c.appendChild(el('div', { text: x.desc, style: 'color:#cde;margin:4px 0' }));
        c.appendChild(el('div', { html: '<div>' + rewardText(x) + '</div><div>💴 受注料 <b>' + fmt(x.fee) + '</b>コイン　⚔ 推奨ステータス合計 <b>' + fmt(x.req) + '</b>　⏱ ' + x.timeLimit + '分　HP×' + x.hpMul + ' 攻撃×' + x.dmgMul + '</div><div><small style="color:#9ab">残り ' + x.left + '回 / 全' + x.total + '回' + (x.dayLeft != null ? '　今日はあと ' + x.dayLeft + '回' : '') + '　クリア ' + x.clears + '回</small></div>' }));
        const pass = x.hasPass ? el('input', { placeholder: '合言葉', maxlength: S.LIM.passLen, style: INP + ';width:9em' }) : null;
        if (pass) c.appendChild(pass);
        const run = (trial) => async () => {
            if (!preflight()) return;
            if (!trial && x.fee > coins()) return say('コインが足りません（受注料 ' + fmt(x.fee) + '）');
            if (!trial && !confirm('「' + x.name + '」を受注します。受注料 ' + fmt(x.fee) + ' コインを依頼者に払います（クリアできなくても返りません）。よろしいですか？')) return;
            say('受注しています…');
            const r = await api('accept', { playerId: pid(), name: (player() || {}).name || '', id: x.id, pass: pass ? pass.value : '', trial: trial });
            if (!r.ok) return say(r.message || '受注できませんでした');
            if (r.fee > 0) spendCoins(r.fee);
            launchStage(r.def, r.meta, r.token);
        };
        c.appendChild(el('div', {}, [btn(x.mine ? '🧪 自分で試す' : '🎮 試しで挑む（受注料なし・報酬なし／3回まで）', BTN3, run(true)), x.mine ? null : btn('⚔ 受注する（' + fmt(x.fee) + 'コイン）', BTN2, run(false))]));
        return c;
    }

    // ---------- 発注する（自分のクエスト）----------
    async function showMine() {
        body.innerHTML = ''; say('');
        body.appendChild(el('div', {}, [btn('➕ 新しいクエストを作る', BTN2, () => { D = jget(DRAFT, null) || newDef(); showEditor(); }), btn('🗑 下書きを捨てて最初から', BTN3, () => { if (confirm('保存してある下書きを捨てて、新しく作りますか？')) { jset(DRAFT, null); D = newDef(); showEditor(); } })]));
        const list = el('div', { text: '読み込み中…' }); body.appendChild(list);
        await flush();
        const r = await api('mine', { playerId: pid() }); list.innerHTML = '';
        if (!r.ok) { list.textContent = r.message || '読み込めませんでした'; return; }
        if (!r.rows.length) list.textContent = 'まだクエストを出していません。';
        r.rows.forEach((x) => {
            const c = el('div', { style: CARD }), st = { open: '🟢 募集中', closing: '🟡 終了処理中', ended: '⚪ 終了' }[x.state] || x.state;
            c.appendChild(el('div', { html: '<b>' + esc(x.name) + '</b>　' + st + '<div>' + rewardText(x) + '</div><div><small style="color:#9ab">受注 ' + x.taken + '/' + x.total + '回　クリア ' + x.clears + '回　受注料 ' + fmt(x.fee) + '　ID ' + x.id + '</small></div>' }));
            if (x.state === 'open') c.appendChild(btn('🛑 終了して、余った報酬を戻す', BTN4, async () => { if (!confirm('このクエストを終了します。余った報酬は、挑戦中の人がいなくなりしだい、メッセージ箱に戻ります。よろしいですか？')) return; const r2 = await api('close', { playerId: pid(), id: x.id }); say(r2.message || (r2.ok ? '終了しました' : 'できませんでした'), r2.ok); showMine(); }));
            list.appendChild(c);
        });
    }

    // ---------- エディタ ----------
    let D = null;
    const defStep = (k) => { const o = { k: k }; S.STEPS[k].p.forEach((p) => { o[p[0]] = p[3]; }); return o; };
    const defMove = () => ({ name: '新しい技', rec: 0.8, steps: [defStep('cone')] });
    const newDef = () => ({ name: '', desc: '', theme: 0, req: 30000, hpMul: 1, dmgMul: 1, spdMul: 1, timeLimit: 8, boss: { name: '', icon: '👹', color: '#c04040', size: 1, stand: false, pix: null, moves: [defMove()], ult: null, stun: null }, mobs: [], spawns: [] });
    let rewardState = { coins: 0, total: 5, daily: 0, fee: 0, pass: '', items: [] };
    const saveDraft = () => jset(DRAFT, D);

    function numField(label, obj, key, lo, hi, step, after) {
        const i = el('input', { type: 'number', min: lo, max: hi, step: step || 'any', value: obj[key], style: INP + ';width:6.2em' });
        i.onchange = () => { let v = Number(i.value); if (!isFinite(v)) v = lo; v = Math.min(hi, Math.max(lo, v)); obj[key] = v; i.value = v; saveDraft(); if (after) after(); };
        return el('label', { style: 'display:inline-block;margin:2px 8px 2px 0;font-size:.82rem' }, [label + ' ', i]);
    }
    function textField(label, obj, key, max, w) {
        const i = el('input', { type: 'text', maxlength: max, value: obj[key] || '', style: INP + ';width:' + (w || '100%') });
        i.oninput = () => { obj[key] = i.value; saveDraft(); };
        return el('label', { style: 'display:block;margin:4px 0;font-size:.82rem' }, [label, el('br'), i]);
    }
    function colorField(label, obj, key) { const i = el('input', { type: 'color', value: obj[key], style: 'margin:2px 6px;vertical-align:middle' }); i.oninput = () => { obj[key] = i.value; saveDraft(); }; return el('label', { style: 'font-size:.82rem;margin-right:8px' }, [label, i]); }
    const section = (title, kids) => el('div', { style: CARD }, [el('b', { text: title, style: 'color:#ffe08a' })].concat(kids));

    function stepEditor(move, i, rerender) {
        const s = move.steps[i], row = el('div', { style: 'border-top:1px dashed #3a4470;padding:6px 0' });
        const sel = el('select', { style: INP }, S.STEP_ORDER.map((k) => el('option', { value: k, text: S.STEPS[k].label, selected: k === s.k ? 'selected' : undefined })));
        sel.onchange = () => { move.steps[i] = defStep(sel.value); saveDraft(); rerender(); };
        row.appendChild(el('div', {}, [sel, btn('✕', BTN4, () => { move.steps.splice(i, 1); saveDraft(); rerender(); })]));
        S.STEPS[s.k].p.forEach((p) => row.appendChild(numField(S.PARAM_LABEL[p[0]] || p[0], s, p[0], p[1], p[2], p[2] - p[1] <= 10 ? 0.05 : 1)));
        return row;
    }
    function moveEditor(move, title, onDelete, rerender, opts) {
        const c = el('div', { style: 'border:1px solid #4a5590;border-radius:8px;padding:8px;margin:6px 0;background:#10162b' });
        c.appendChild(el('div', {}, [el('b', { text: title }), onDelete ? btn('この技を消す', BTN4, onDelete) : null]));
        c.appendChild(textField('技の名前', move, 'name', S.LIM.moveName, '14em'));
        if (!(opts && opts.noRec)) c.appendChild(numField('次の技までの間(秒)', move, 'rec', 0.3, 3, 0.1));
        move.steps.forEach((_, i) => c.appendChild(stepEditor(move, i, rerender)));
        if (!(opts && opts.single) && move.steps.length < S.LIM.steps) c.appendChild(btn('➕ ステップを足す', BTN3, () => { move.steps.push(defStep('cone')); saveDraft(); rerender(); }));
        return c;
    }

    // ---- ドット絵エディタ（24×24・16色）----
    const PAL_CHARS = 'ABCDEFGHIJKLMNOP', DEF_PAL = ['#14121c', '#ffffff', '#c04040', '#e8a040', '#e8e040', '#50b050', '#3080d0', '#7040c0', '#d070b0', '#704020', '#a0a0a0', '#505050', '#40d0d0', '#f0c8a0', '#208040', '#ff6040'];
    function pixEditor(boss) {
        const N = S.LIM.pixSize, CELL = 12;
        const pal = {}, grid = [];
        PAL_CHARS.split('').forEach((ch, i) => { pal[ch] = (boss.pix && boss.pix.pal[ch]) || DEF_PAL[i]; });
        for (let y = 0; y < N; y++) { grid.push([]); for (let x = 0; x < N; x++) grid[y].push((boss.pix && boss.pix.rows[y] && boss.pix.rows[y][x] && boss.pix.rows[y][x] !== '.') ? boss.pix.rows[y][x] : '.'); }
        let cur = 'C', tool = 'draw', mirror = true, down = false;
        const cv = el('canvas', { width: N * CELL, height: N * CELL, style: 'width:' + N * CELL + 'px;max-width:100%;touch-action:none;background:#0b0f1d;border:2px solid #5a6aa8;image-rendering:pixelated;cursor:crosshair' }), g = cv.getContext('2d');
        const commit = () => { const rows = grid.map((r) => r.join('')); const used = rows.join('').replace(/\./g, '').length; boss.pix = used >= 6 ? { w: N, h: N, rows: rows, pal: Object.assign({}, pal), gripY: 0, gripX: 0, s: 1 } : null; saveDraft(); };
        const draw = () => {
            g.clearRect(0, 0, cv.width, cv.height);
            for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { g.fillStyle = (x + y) % 2 ? '#141a30' : '#10162b'; g.fillRect(x * CELL, y * CELL, CELL, CELL); const ch = grid[y][x]; if (ch !== '.') { g.fillStyle = pal[ch]; g.fillRect(x * CELL, y * CELL, CELL, CELL); } }
            if (mirror) { g.strokeStyle = 'rgba(255,255,255,.35)'; g.beginPath(); g.moveTo(N * CELL / 2, 0); g.lineTo(N * CELL / 2, N * CELL); g.stroke(); }
        };
        const put = (x, y, ch) => { if (x < 0 || y < 0 || x >= N || y >= N) return; grid[y][x] = ch; if (mirror) grid[y][N - 1 - x] = ch; };
        const fill = (x, y, to) => { const from = grid[y][x]; if (from === to) return; const st = [[x, y]]; while (st.length) { const p = st.pop(); if (p[0] < 0 || p[1] < 0 || p[0] >= N || p[1] >= N || grid[p[1]][p[0]] !== from) continue; grid[p[1]][p[0]] = to; st.push([p[0] + 1, p[1]], [p[0] - 1, p[1]], [p[0], p[1] + 1], [p[0], p[1] - 1]); } };
        const at = (e) => { const r = cv.getBoundingClientRect(); return [Math.floor((e.clientX - r.left) / r.width * N), Math.floor((e.clientY - r.top) / r.height * N)]; };
        const act = (e) => { const p = at(e); if (p[0] < 0 || p[1] < 0 || p[0] >= N || p[1] >= N) return; if (tool === 'fill') { if (e.type === 'pointerdown') { fill(p[0], p[1], cur); if (mirror) { /* 反対側は別に塗らない */ } } } else put(p[0], p[1], tool === 'erase' ? '.' : cur); draw(); };
        cv.onpointerdown = (e) => { down = true; try { cv.setPointerCapture(e.pointerId); } catch (x) { /* なくてもよい */ } act(e); };
        cv.onpointermove = (e) => { if (down && tool !== 'fill') act(e); };
        cv.onpointerup = cv.onpointercancel = () => { if (down) { down = false; commit(); } };
        const palBox = el('div', { style: 'display:flex;flex-wrap:wrap;gap:4px;margin:6px 0' });
        const drawPal = () => { palBox.innerHTML = ''; PAL_CHARS.split('').forEach((ch) => { const w = el('div', { style: 'border:3px solid ' + (ch === cur ? '#ffe08a' : 'transparent') + ';border-radius:6px;padding:1px' }); const c = el('input', { type: 'color', value: pal[ch], style: 'width:34px;height:30px;padding:0;border:0;background:none' }); c.onfocus = c.onclick = () => { cur = ch; if (tool === 'erase') tool = 'draw'; drawPal(); }; c.oninput = () => { pal[ch] = c.value; draw(); commit(); }; w.appendChild(c); palBox.appendChild(w); }); };
        drawPal(); draw();
        const tools = el('div', {}, [btn('✏ ペン', BTN3, () => { tool = 'draw'; }), btn('🧽 消しゴム', BTN3, () => { tool = 'erase'; }), btn('🪣 塗りつぶし', BTN3, () => { tool = 'fill'; }),
            btn('↔ 左右対称 ON/OFF', BTN3, () => { mirror = !mirror; draw(); }), btn('🗑 全部消す', BTN4, () => { if (confirm('ドット絵を全部消しますか？')) { for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) grid[y][x] = '.'; draw(); commit(); } })]);
        return el('div', {}, [el('div', { text: 'ボスのドット絵（24×24・16色。色をタップして選び、キャンバスに描く。何も描かないと、絵文字のアイコンで戦う）', style: 'font-size:.8rem;color:#9ab' }), tools, palBox, cv]);
    }

    function showEditor() {
        body.innerHTML = ''; say('');
        const keep = body.parentNode.scrollTop;
        const re = () => { const top = body.parentNode.scrollTop; showEditor(); body.parentNode.scrollTop = top; };
        body.appendChild(btn('← もどる', BTN3, () => { saveDraft(); showMine(); }));
        body.appendChild(section('① 基本', [
            textField('クエスト名', D, 'name', S.LIM.name), textField('説明（任意）', D, 'desc', S.LIM.desc),
            el('label', { style: 'font-size:.82rem' }, ['舞台 ', el('select', { style: INP, onchange: function () { D.theme = +this.value; saveDraft(); } }, S.THEMES.map((t, i) => el('option', { value: i, text: t.n, selected: i === D.theme ? 'selected' : undefined })))]),
            el('label', { style: 'font-size:.82rem;margin-left:8px' }, ['推奨ステータス合計 ', el('select', { style: INP, onchange: function () { D.req = +this.value; saveDraft(); } }, S.REQS.map((r) => el('option', { value: r, text: fmt(r), selected: r === D.req ? 'selected' : undefined })))]),
            el('div', {}, [numField('ボスのHP倍率', D, 'hpMul', S.LIM.hpMul[0], S.LIM.hpMul[1], 0.1), numField('敵の攻撃倍率', D, 'dmgMul', S.LIM.dmgMul[0], S.LIM.dmgMul[1], 0.1), numField('敵の速さ倍率', D, 'spdMul', S.LIM.spdMul[0], S.LIM.spdMul[1], 0.05), numField('制限時間(分)', D, 'timeLimit', S.LIM.timeLimit[0], S.LIM.timeLimit[1], 1)]),
            el('div', { text: '※ 推奨ステータス合計は、敵の強さの基準です（大きいほど、HPと攻撃が高い）。倍率で、さらに細かく調整できます。', style: 'font-size:.78rem;color:#9ab' })]));
        const B = D.boss;
        body.appendChild(section('② ボス', [
            textField('ボスの名前', B, 'name', S.LIM.bossName), textField('絵文字アイコン（ドット絵を描かないとき・HPバー用）', B, 'icon', S.LIM.icon, '6em'),
            el('div', {}, [colorField('体の色', B, 'color'), numField('大きさ', B, 'size', S.LIM.size[0], S.LIM.size[1], 0.1), el('label', { style: 'font-size:.82rem' }, [el('input', { type: 'checkbox', checked: B.stand ? 'checked' : undefined, onchange: function () { B.stand = this.checked; saveDraft(); } }), ' その場から動かない'])]),
            pixEditor(B)]));
        const mv = [];
        B.moves.forEach((m, i) => mv.push(moveEditor(m, '技 ' + (i + 1), B.moves.length > 1 ? () => { B.moves.splice(i, 1); saveDraft(); re(); } : null, re)));
        const ultBox = el('div'), stunBox = el('div');
        if (B.ult) ultBox.appendChild(moveEditor(B.ult, '必殺技（HPが65%・30%まで減ると使う）', () => { B.ult = null; saveDraft(); re(); }, re));
        else ultBox.appendChild(btn('➕ 必殺技を作る', BTN3, () => { B.ult = { name: '必殺技', rec: 1.2, steps: [defStep('ring'), Object.assign(defStep('rad'), { t: 1.5 })] }; saveDraft(); re(); }));
        if (B.stun) stunBox.appendChild(moveEditor(B.stun, '拘束技（当たると気絶。数回に1度だけ使う）', () => { B.stun = null; saveDraft(); re(); }, re, { single: true, noRec: true }));
        else stunBox.appendChild(btn('➕ 拘束技を作る（なければ標準の拘束）', BTN3, () => { B.stun = { name: '拘束', rec: 1.2, steps: [Object.assign(defStep('at'), { tele: 1.2, dm: 0.9 })] }; saveDraft(); re(); }));
        body.appendChild(section('③ ボスの技（' + B.moves.length + '/' + S.LIM.moves + '）— 順番に使います', mv.concat([B.moves.length < S.LIM.moves ? btn('➕ 技を足す', BTN3, () => { B.moves.push(defMove()); saveDraft(); re(); }) : null, ultBox, stunBox])));
        const mobBox = [];
        D.mobs.forEach((m, i) => mobBox.push(el('div', { style: 'border-top:1px dashed #3a4470;padding:6px 0' }, [
            textField('名前', m, 'name', S.LIM.mobName, '10em'), textField('アイコン', m, 'icon', S.LIM.icon, '5em'),
            el('label', { style: 'font-size:.82rem' }, ['動き方 ', el('select', { style: INP, onchange: function () { m.arch = this.value; saveDraft(); } }, S.ARCH.map((a) => el('option', { value: a, text: S.ARCH_LABEL[a], selected: a === m.arch ? 'selected' : undefined })))]),
            colorField('色', m, 'color'), numField('HP倍率', m, 'hp', S.LIM.mobHp[0], S.LIM.mobHp[1], 0.1), numField('攻撃倍率', m, 'atk', S.LIM.mobAtk[0], S.LIM.mobAtk[1], 0.1),
            btn('この雑魚を消す', BTN4, () => { D.mobs.splice(i, 1); D.spawns = D.spawns.filter((s) => s.mob !== i).map((s) => Object.assign(s, { mob: s.mob > i ? s.mob - 1 : s.mob })); saveDraft(); re(); })])));
        if (D.mobs.length < S.LIM.mobs) mobBox.push(btn('➕ 雑魚を足す', BTN3, () => { D.mobs.push({ name: '手下' + (D.mobs.length + 1), icon: '👾', arch: 'chaser', color: '#cc6644', hp: 1, atk: 1 }); saveDraft(); re(); }));
        body.appendChild(section('④ 雑魚（' + D.mobs.length + '/' + S.LIM.mobs + '）— 「手下を呼ぶ」技では1番目の雑魚が出ます', mobBox));
        const spBox = [];
        if (!D.mobs.length) spBox.push(el('div', { text: '先に雑魚を作ると、出現のタイミングを決められます。', style: 'color:#9ab' }));
        else {
            D.spawns.forEach((s, i) => spBox.push(el('div', { style: 'border-top:1px dashed #3a4470;padding:6px 0' }, [
                el('label', { style: 'font-size:.82rem' }, ['雑魚 ', el('select', { style: INP, onchange: function () { s.mob = +this.value; saveDraft(); } }, D.mobs.map((m, k) => el('option', { value: k, text: m.name, selected: k === s.mob ? 'selected' : undefined })))]),
                numField('最初に出る(秒)', s, 't', 0, 900, 1), numField('1回の数', s, 'n', 1, 8, 1), numField('くり返す間隔(秒・0で1回)', s, 'every', 0, 120, 1), numField('くり返す回数', s, 'count', 1, 20, 1), btn('✕', BTN4, () => { D.spawns.splice(i, 1); saveDraft(); re(); })])));
            if (D.spawns.length < S.LIM.spawns) spBox.push(btn('➕ 出現を足す', BTN3, () => { D.spawns.push({ t: 20, mob: 0, n: 3, every: 0, count: 1 }); saveDraft(); re(); }));
        }
        body.appendChild(section('⑤ 雑魚の出現（' + D.spawns.length + '/' + S.LIM.spawns + '）', spBox));
        body.appendChild(publishPanel(re));
        body.parentNode.scrollTop = keep;
    }

    // ---------- テストプレイ・公開 ----------
    function publishPanel(re) {
        const R = rewardState, c = section('⑥ テストプレイと公開', []);
        c.appendChild(el('div', { text: '公開するには、いまの内容のまま、自分でテストクリアする必要があります（クリアできないクエストで受注料だけ集めるのを防ぐため）。テストは何度でも無料。', style: 'font-size:.82rem;color:#9ab' }));
        c.appendChild(btn('🧪 テストプレイ（無料）', BTN2, async () => {
            const chk = S.sanitize(D); if (!chk.ok) return say(chk.message);
            if (!preflight()) return;
            say('準備しています…'); const r = await api('test', { playerId: pid(), def: D });
            if (!r.ok) return say(r.message || '開始できませんでした');
            launchStage(r.def, { id: 'test', name: r.def.name, test: true }, r.token);
        }));
        c.appendChild(el('hr', { style: 'border-color:#3a4470' }));
        c.appendChild(el('b', { text: '報酬（クリアした人に、あなたの持ち物から支払います）' }));
        const sumBox = el('div', { style: 'margin:6px 0;color:#ffe08a;font-weight:bold' });
        const upd = () => { const cap = S.maxFee(R.coins | 0, R.items); sumBox.textContent = '預けるコイン：' + fmt((R.coins | 0) * (R.total | 0)) + '（' + fmt(R.coins | 0) + '×' + R.total + '回）　受注料の上限：' + fmt(cap) + 'コイン（報酬の6割）'; };
        c.appendChild(numField('1回のクリアで払うコイン', R, 'coins', 0, S.LIM.rewardCoins, 1, upd));
        c.appendChild(numField('総合の受注回数（超えたら終了）', R, 'total', S.LIM.total[0], S.LIM.total[1], 1, upd));
        c.appendChild(numField('1日の受注回数（0で無制限）', R, 'daily', S.LIM.daily[0], S.LIM.daily[1], 1));
        c.appendChild(numField('受注料（コイン）', R, 'fee', 0, 1000000000, 1));
        const pass = el('input', { type: 'text', maxlength: S.LIM.passLen, value: R.pass, placeholder: '合言葉（任意）', style: INP + ';width:11em' }); pass.oninput = () => { R.pass = pass.value; };
        c.appendChild(el('label', { style: 'font-size:.82rem' }, ['合言葉 ', pass]));
        c.appendChild(el('div', { text: 'アイテムの報酬（最大' + S.LIM.rewardItems + '個。クリアした順に1つずつ渡ります。装備中・ロック中のものは出ません）', style: 'font-size:.82rem;margin-top:6px' }));
        const invBox = el('div', { style: 'max-height:220px;overflow:auto;border:1px solid #3a4470;border-radius:6px;padding:4px' });
        let inv = []; try { const o = window.SBMarketItems.inventory(); ['weapon', 'armor', 'acc', 'orb', 'material'].forEach((k) => (o[k] || []).forEach((it) => inv.push(it))); } catch (e) { inv = []; }
        const lab = (it) => (window.SBMessages && SBMessages.label ? SBMessages.label(it) : (it.data.name || it.kind));
        if (!inv.length) invBox.textContent = '出せるアイテムがありません';
        inv.forEach((it, i) => {
            const picked = R.items.find((x) => x.src === it.data.id), cb = el('input', { type: 'checkbox', checked: picked ? 'checked' : undefined });
            const cnt = it.kind === 'material' ? el('input', { type: 'number', min: 1, max: Math.min(999, it.data.count), value: picked ? picked.count : 1, style: INP + ';width:5em' }) : null;
            const sync = () => { R.items = R.items.filter((x) => x.src !== it.data.id); if (cb.checked) { if (R.items.length >= S.LIM.rewardItems) { cb.checked = false; say('アイテムは' + S.LIM.rewardItems + '個までです'); return; } R.items.push({ src: it.data.id, kind: it.kind, count: cnt ? Math.max(1, Math.min(Math.min(999, it.data.count), Math.floor(+cnt.value) || 1)) : 0 }); } upd(); };
            cb.onchange = sync; if (cnt) cnt.onchange = sync;
            invBox.appendChild(el('label', { style: 'display:flex;gap:6px;align-items:center;border-bottom:1px solid #2c3458;padding:4px 0' }, [cb, el('span', { text: lab(it), style: 'flex:1' }), cnt]));
        });
        c.appendChild(invBox); c.appendChild(sumBox); upd();
        c.appendChild(btn('📤 公開する（報酬を預ける）', BTN, () => publish(re)));
        c.appendChild(btn('💾 下書きを保存', BTN3, () => { saveDraft(); say('下書きを保存しました', true); }));
        return c;
    }

    async function publish(re) {
        const R = rewardState, chk = S.sanitize(D); if (!chk.ok) return say(chk.message);
        const perCoins = Math.floor(R.coins) || 0, total = Math.floor(R.total) || 1, deposit = perCoins * total;
        let inv = {}; try { inv = window.SBMarketItems.inventory(); } catch (e) { return say('持ち物を読み込めません'); }
        const flat = []; ['weapon', 'armor', 'acc', 'orb', 'material'].forEach((k) => (inv[k] || []).forEach((it) => flat.push(it)));
        const items = [];
        for (const x of R.items) {
            const it = flat.find((f) => f.data.id === x.src); if (!it) return say('選んだアイテムが見つかりません（装備中・売却済みなど）。選び直してください');
            const data = Object.assign({}, it.data);
            if (it.kind === 'material') { data.count = x.count; data.id = 'material_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8); }
            items.push({ kind: it.kind, data: data });
        }
        if (!perCoins && !items.length) return say('報酬のコインかアイテムを設定してください');
        if (deposit > coins()) return say('コインが足りません（預けるコイン ' + fmt(deposit) + '）');
        const cap = S.maxFee(perCoins, items); if ((R.fee | 0) > cap) return say('受注料は、報酬の6割以下（上限 ' + fmt(cap) + 'コイン）にしてください');
        if (!confirm('クエスト「' + chk.def.name + '」を公開します。\n\n預けるもの：' + fmt(deposit) + 'コイン' + (items.length ? ' ＋ アイテム' + items.length + '個' : '') + '\n（余った報酬は、終了したときに戻ります）\n\nよろしいですか？')) return;
        const op = { opId: 'Q' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7), playerId: pid(), ownerName: (player() || {}).name || '', def: D, reward: { coins: perCoins, items: items }, total: total, daily: Math.floor(R.daily) || 0, fee: Math.floor(R.fee) || 0, pass: R.pass || '', deposit: deposit };
        // 先に手元から外し、届くまで outbox に残して再送する（メッセージのアイテム添付と同じ方式）
        jset(OUTBOX, jget(OUTBOX, []).concat(op));
        if (items.length) window.SBMarketItems.removeLocal(items);
        if (deposit) spendCoins(deposit);
        say('公開しています…');
        const r = await flush();
        if (!root) return;
        if (r.ok) { jset(DRAFT, null); D = newDef(); rewardState = { coins: 0, total: 5, daily: 0, fee: 0, pass: '', items: [] }; showMine(); say('🎉 クエストを公開しました！　ID ' + r.id, true); }
        else if (r.offline) say('通信が不安定です。クエストを開くたびに、自動で再送します');
        else say(r.message || '公開できませんでした（預けたものは戻しました）');
    }
    async function flush() {
        let last = { ok: true };
        for (const op of jget(OUTBOX, [])) {
            const r = await api('create', op);
            if (r.offline) return r;
            jset(OUTBOX, jget(OUTBOX, []).filter((x) => x.opId !== op.opId));
            if (!r.ok) { try { window.SBMarketItems.addLocal(op.reward.items.map((i) => ({ kind: i.kind, data: i.data })), op.deposit || 0); } catch (e) { /* 戻せなかった */ } return r; }
            last = r;
        }
        return last;
    }

    document.addEventListener('click', (e) => { if (e.target.closest && e.target.closest('#questBtn')) open(); });
    window.SBQuest = { open: open };
})();
