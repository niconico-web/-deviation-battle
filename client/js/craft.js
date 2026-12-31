// craft.js ― 熟練ツリー（SBMastery）／ 採取ポイントと道具（SBCraft）／ 武器づくり・強化の失敗率
//
//  ■ 熟練ツリー：このゲームの色々なことをすると、その分野の「熟練度」の経験値がたまり、レベル（最大20）が上がる。
//      熟練度が上がるほど、その分野の「より良い道具・武器」が使える。タブ：戦闘（近接／遠距離・技量／魔法）・採取（伐採／採掘／採集）・勉強・鍛冶
//      ・戦闘：レベル0/3/7/11/15 で、通常・魔法・レア・エピック・レジェンドの武器の力を引き出せる（足りない武器は、フィールドでダメージ半減）。ダメージ+1.5%/Lv
//      ・採取：レベル0/3/7/11/15 で、道具のティア1〜5が使える
//      ・勉強：問題に答えるほど上がる。正解でもらえるエネルギー+2%/Lv
//      ・鍛冶：武器づくり・強化の成功で上がる。失敗率-1%/Lv
//  ■ 採取ポイント：フィールドのあちこちにある（樹木＝斧、鉱石＝つるはし、草＝鎌が必要）。技量が高いほど、レア度の高い素材が手に入る
//  ■ 失敗率：武器づくり・強化は失敗することがある。技量が高いほど下がる
//  記録は、プレイヤーごとに別のキー（sbMastery:<id> / sbTools:<id>）に保存する
(function () {
    'use strict';
    const MAXLV = 20, UNLOCK_LV = [0, 3, 7, 11, 15];
    const TRACKS = {
        melee: { tab: 'combat', name: '近接', icon: '🗡', desc: '剣・大剣・槍・鎌・グローブ・シューズ', weapons: ['sword_shield', 'greatsword', 'spear', 'scythe', 'gloves', 'shoes'] },
        finesse: { tab: 'combat', name: '遠距離・技量', icon: '🏹', desc: '銃・弓・刀・双剣の系統（短剣・クロスボウ・散弾銃なども含む。技量を参照）', weapons: ['pistol', 'bow', 'katana', 'dual_swords'] },
        magic: { tab: 'combat', name: '魔法', icon: '🔮', desc: '魔法の杖・念動力', weapons: ['magic_wand', 'esper'] },
        wood: { tab: 'gather', name: '伐採', icon: '🪓', desc: '斧で樹木から木材を採る' },
        mining: { tab: 'gather', name: '採掘', icon: '⛏', desc: 'つるはしで鉱石・岩を採る' },
        herb: { tab: 'gather', name: '採集', icon: '🌿', desc: '鎌で草・薬草を摘む' },
        study: { tab: 'study', name: '勉強', icon: '📖', desc: '問題に正解するほど上がる。正解で得られるエネルギーが増える' },
        smith: { tab: 'craft', name: '鍛冶', icon: '🔨', desc: '武器づくり・強化に成功すると上がる。失敗しにくくなる' }
    };
    const TABS = [['combat', '⚔ 戦闘'], ['gather', '🌳 採取'], ['study', '📖 勉強'], ['craft', '🔨 鍛冶']];
    const RARITY_NAMES = ['ノーマル', 'マジック', 'レア', 'エピック', 'レジェンド'];
    const TOOLS = { axe: { name: '斧', icon: '🪓', track: 'wood', tiers: ['石の斧', '鉄の斧', '鋼の斧', 'ミスリルの斧', 'オリハルコンの斧'] }, pickaxe: { name: 'つるはし', icon: '⛏', track: 'mining', tiers: ['石のつるはし', '鉄のつるはし', '鋼のつるはし', 'ミスリルのつるはし', 'オリハルコンのつるはし'] }, sickle: { name: '鎌', icon: '🌿', track: 'herb', tiers: ['石の鎌', '鉄の鎌', '鋼の鎌', 'ミスリルの鎌', 'オリハルコンの鎌'] } };
    const TOOL_PRICE = [150, 600, 1800, 5000, 14000];
    const xpAt = (L) => Math.round(30 * Math.pow(L, 1.8));      // レベルLに上がるのに必要な、累計経験値
    const pid = (p) => (p && p.id) || 'anon';
    const cacheM = {}, cacheT = {};
    function ld(k) { try { return JSON.parse(localStorage.getItem(k) || 'null'); } catch (e) { return null; } }
    function sv(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* 保存できなくても、この画面では使える */ } }
    const player = () => (typeof getPlayerData === 'function' ? getPlayerData() : null);
    function persist(p) { try { localStorage.setItem('player', JSON.stringify(p)); } catch (e) { /* 保存できなかった */ } try { if (typeof syncPlayerToServer === 'function') syncPlayerToServer(true); } catch (e) { /* サーバー保存に失敗しても続行 */ } }
    const toast = (t) => { try { if (window.SBField && SBField.toast) SBField.toast(t, 2200); else if (typeof showToast === 'function') showToast(t); } catch (e) { /* 表示できなくても続行 */ } };

    // ================= 熟練 =================
    function mdata(p) { const k = 'sbMastery:' + pid(p); if (!cacheM[k]) cacheM[k] = ld(k) || { xp: {} }; return cacheM[k]; }
    function levelOfXp(xp) { let L = 0; while (L < MAXLV && xp >= xpAt(L + 1)) L++; return L; }
    const SBMastery = {
        TRACKS: TRACKS, level(track, p) { p = p || player(); return levelOfXp((mdata(p).xp[track] || 0)); },
        xp(track, p) { p = p || player(); return mdata(p).xp[track] || 0; },
        add(track, n, p) {
            p = p || player(); if (!p || !TRACKS[track] || !(n > 0)) return;
            const d = mdata(p), before = levelOfXp(d.xp[track] || 0); d.xp[track] = (d.xp[track] || 0) + n; const after = levelOfXp(d.xp[track]);
            if (after > before) toast('✨ 熟練度アップ！ ' + TRACKS[track].icon + TRACKS[track].name + ' Lv.' + after);
            if (after > before || Math.random() < 0.1) sv('sbMastery:' + pid(p), d);      // 毎回は保存しない（レベルが上がったとき＋ときどき）
            d.dirty = true;
        },
        flush(p) { p = p || player(); if (p) { const d = mdata(p); if (d.dirty) { d.dirty = false; sv('sbMastery:' + pid(p), d); } } },
        trackOfWeapon(type) { for (const k in TRACKS) if (TRACKS[k].weapons && TRACKS[k].weapons.indexOf(type) >= 0) return k; return 'melee'; },
        weaponLevel(type, p) { return this.level(this.trackOfWeapon(type), p); },
        // その武器のレア度（0=ノーマル〜4=レジェンド、5=神話）の力を、いまの熟練で引き出せるか
        rarityNeed(idx) { return idx >= 5 ? 19 : (UNLOCK_LV[idx] || 0); },
        canUseRarity(type, idx, p) { return this.weaponLevel(type, p) >= this.rarityNeed(idx); },
        energyBonus(p) { return 1 + 0.02 * this.level('study', p); },
        smithBonus(p) { return 0.01 * this.level('smith', p); },
        openPanel: null
    };

    // ================= 道具 =================
    function tdata(p) { const k = 'sbTools:' + pid(p); if (!cacheT[k]) cacheT[k] = ld(k) || { axe: 0, pickaxe: 0, sickle: 0 }; return cacheT[k]; }
    const toolTier = (kind, p) => (tdata(p || player())[kind] | 0);
    function buyTool(kind) {
        const p = player(); if (!p) return;
        const t = tdata(p), cur = t[kind] | 0, next = cur + 1; if (next > 5) return;
        const need = UNLOCK_LV[next - 1], lv = SBMastery.level(TOOLS[kind].track, p);
        if (lv < need) { toast('熟練度が足りない（' + TRACKS[TOOLS[kind].track].name + ' Lv.' + need + ' が必要）'); return; }
        const price = TOOL_PRICE[next - 1]; if ((p.coins || 0) < price) { toast('コインが足りない'); return; }
        p.coins -= price; t[kind] = next; sv('sbTools:' + pid(p), t); persist(p); toast('🛠 ' + TOOLS[kind].tiers[next - 1] + ' を手に入れた！');
    }

    // ================= 失敗率 =================
    //  基本 28% × e^(-(技量-50)/60) × (1+0.12×ティア) − 鍛冶の熟練。1%〜60%
    function failChance(p, tier) {
        const dex = window.SBPoints && SBPoints.dex ? SBPoints.dex(p) : 50;
        const c = 0.28 * Math.exp(-(dex - 50) / 60) * (1 + 0.12 * (tier || 0)) - SBMastery.smithBonus(p);
        return Math.max(0.01, Math.min(0.6, c));
    }
    // 返り値 { fail: true/false, chance }
    function rollFail(p, tier) {
        p = p || player(); const c = failChance(p, tier), fail = Math.random() < c;
        if (!fail) SBMastery.add('smith', 20 + (tier || 0) * 5, p); else SBMastery.add('smith', 6, p);
        SBMastery.flush(p); return { fail: fail, chance: c };
    }

    // ================= 採取ポイント =================
    let CTX = null;      // { L, zoneAt, isSafe, gatePos(z) }
    const CELL = 520, RESPAWN_MS = 90000, depleted = new Map();
    const KINDS = {
        tree: { tool: 'axe', track: 'wood', name: '樹木', mats: ['wood_branch', 'hardwood', 'spirit_timber', 'worldtree_branch'] },
        ore: { tool: 'pickaxe', track: 'mining', name: '鉱脈', mats: ['rock_fragment', 'iron_ore', 'mithril_ore', 'magma_core'] },
        herb: { tool: 'sickle', track: 'herb', name: '草むら', mats: ['herb_leaf', 'bog_herb', 'moon_herb', 'world_tree_leaf'] }
    };
    // 地域ごとの、採取ポイントの種類の割合 [tree, ore, herb]
    const ZW = [[1, 1, 2], [2, 1, 3], [4, 0, 2], [1, 3, 0], [1, 4, 0], [2, 0, 3], [0, 2, 1], [0, 3, 1], [0, 4, 0], [0, 4, 0], [0, 2, 2], [1, 2, 0], [1, 1, 1], [0, 2, 2], [1, 2, 0], [0, 2, 2]];
    const nodeTierOfZone = (z) => Math.max(1, Math.min(4, 1 + Math.floor(z / 4)));
    function hash2(i, j, s) { let h = (Math.imul(i, 374761393) ^ Math.imul(j, 668265263) ^ (s || 0x51ed)) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; }
    function nodeAt(i, j) {
        if (!CTX) return null;
        if (hash2(i, j, 11) > 0.34) return null;
        const x = i * CELL + 70 + hash2(i, j, 21) * (CELL - 140), y = j * CELL + 70 + hash2(i, j, 31) * (CELL - 140), L = CTX.L;
        if (x < 40 || y < 40 || x > L.W - 40 || y > L.H - 40) return null;
        if (CTX.isSafe(x, y)) return null;
        const z = CTX.zoneAt(x, y), o = CTX.cellOrigin(z), lx = x - o.x, ly = y - o.y, d = L.DUN;
        if (lx > d.x - 460 && lx < d.x + d.w + 160 && ly > d.y - 160 && ly < d.y + d.h + 160) return null;      // 洞窟・入口のまわり
        if (Math.hypot(lx - L.LAIR.x, ly - L.LAIR.y) < 260) return null;
        const w = ZW[z] || [1, 1, 1], tot = w[0] + w[1] + w[2]; if (!tot) return null;
        let r = hash2(i, j, 41) * tot, kind = r < w[0] ? 'tree' : (r < w[0] + w[1] ? 'ore' : 'herb');
        return { i: i, j: j, x: x, y: y, kind: kind, zone: z, tier: nodeTierOfZone(z), key: i * 100000 + j, v: hash2(i, j, 51) };
    }
    const isDepleted = (n) => { const t = depleted.get(n.key); return t && t > Date.now(); };
    function nearNode(local, r) {
        if (!CTX || !local) return null; r = r || 110; let best = null, bd = r;
        const ci = Math.floor(local.x / CELL), cj = Math.floor(local.y / CELL);
        for (let j = cj - 1; j <= cj + 1; j++) for (let i = ci - 1; i <= ci + 1; i++) { const n = nodeAt(i, j); if (n && !isDepleted(n)) { const d = Math.hypot(n.x - local.x, n.y - local.y); if (d < bd) { bd = d; best = n; } } }
        return best;
    }
    // 素材のレア度：技量・道具のティア・熟練で上がる。上限は、その場所のティア+1（最大4）
    function rollRarity(dex, toolT, masteryLv, nodeT) {
        let r = 1;
        for (let k = 1; k <= 3; k++) { const pr = Math.max(0.02, Math.min(0.85, 0.10 + (dex - 50) * 0.0012 + toolT * 0.05 + masteryLv * 0.01 - (k - 1) * 0.07)); if (Math.random() < pr) r++; else break; }
        return Math.min(r, Math.min(4, nodeT + 1));
    }
    let lastGather = 0;
    function gather(n, local) {
        const now = Date.now(); if (!n || now - lastGather < 700) return false;
        const p = player(); if (!p) return false;
        const K = KINDS[n.kind], T = TOOLS[K.tool], tier = toolTier(K.tool, p), need = Math.max(1, n.tier - 1);
        if (tier < 1) { toast(T.icon + ' ' + K.name + 'には「' + T.name + '」が必要！ 町の道具屋で買えます（熟練ツリー → 採取）'); return true; }
        if (tier < need) { toast(T.tiers[tier - 1] + 'では歯が立たない…（' + T.tiers[need - 1] + ' 以上が必要）'); return true; }
        lastGather = now;
        const dex = window.SBPoints && SBPoints.dex ? SBPoints.dex(p) : 50, mlv = SBMastery.level(K.track, p), xt = window.SBExtend ? SBExtend.totals(p) : {}, gp = xt.gatherPct || 0, lk = xt.luck || 0;      // Extend：採集力・運
        const r = rollRarity(dex + (gp + lk) * 150, tier, mlv, n.tier);
        let cnt = 1 + (Math.random() < 0.3 ? 1 : 0) + (tier >= 3 ? 1 : 0) + (Math.random() < gp ? 1 : 0);
        const id = K.mats[r - 1]; p.materials = p.materials || {}; p.materials[id] = (p.materials[id] || 0) + cnt;
        persist(p); depleted.set(n.key, now + RESPAWN_MS);
        SBMastery.add(K.track, 8 + r * 4, p); SBMastery.flush(p);
        if (window.SBPoints && SBPoints.addDexXp) SBPoints.addDexXp(p, 0);
        const MD = typeof MATERIAL_DATA !== 'undefined' ? MATERIAL_DATA : {}, nm = MD[id] ? MD[id].name : id;
        const msg = (r >= 3 ? '✨ ' : '') + T.icon + ' ' + nm + ' ×' + cnt + (r >= 3 ? '（レア！）' : '');
        if (window.SBField && SBField.say) SBField.say(local.x, local.y - 40, msg, r >= 3 ? '#ffe08a' : '#9fe0a0'); else toast(msg);
        try { if (typeof renderMaterialsInventory === 'function') renderMaterialsInventory(); } catch (e) { /* 画面が無ければ無視 */ }
        return true;
    }
    // ---- 描画（斜め視点）----
    function drawNode(ctx, I, n) {
        I.proj(n.x, n.y, null); const x = I.sx, y = I.sy, T = performance.now() / 1000, col = ['#9fd8ff', '#8affc0', '#ffe08a', '#ff9ad8'][n.tier - 1] || '#fff';
        ctx.fillStyle = 'rgba(0,0,0,0.25)'; ctx.beginPath(); ctx.ellipse(x, y, 20, 7, 0, 0, 6.2832); ctx.fill();
        const gl = 0.35 + 0.25 * Math.sin(T * 2.4 + n.v * 6); ctx.strokeStyle = 'rgba(255,240,160,' + gl + ')'; ctx.lineWidth = 2; ctx.beginPath(); ctx.ellipse(x, y, 26, 9, 0, 0, 6.2832); ctx.stroke();
        if (n.kind === 'tree') { ctx.fillStyle = '#6a4326'; ctx.fillRect(x - 5, y - 30, 10, 30); ctx.fillStyle = '#3a8a3a'; ctx.beginPath(); ctx.arc(x, y - 44, 22, 0, 6.2832); ctx.fill(); ctx.fillStyle = '#58b058'; ctx.beginPath(); ctx.arc(x - 7, y - 50, 12, 0, 6.2832); ctx.fill(); ctx.fillStyle = col; ctx.fillRect(x - 3, y - 36, 6, 6); }
        else if (n.kind === 'ore') { ctx.fillStyle = '#6a6a74'; ctx.beginPath(); ctx.moveTo(x - 20, y); ctx.lineTo(x - 14, y - 22); ctx.lineTo(x + 2, y - 28); ctx.lineTo(x + 20, y - 10); ctx.lineTo(x + 16, y); ctx.closePath(); ctx.fill(); ctx.fillStyle = col; for (let k = 0; k < 3; k++) { ctx.beginPath(); ctx.moveTo(x - 10 + k * 9, y - 8 - k * 3); ctx.lineTo(x - 7 + k * 9, y - 20 - k * 2); ctx.lineTo(x - 4 + k * 9, y - 8 - k * 3); ctx.closePath(); ctx.fill(); } }
        else { ctx.fillStyle = '#3f9a4a'; ctx.beginPath(); ctx.ellipse(x, y - 8, 18, 10, 0, 0, 6.2832); ctx.fill(); ctx.fillStyle = '#62c46a'; ctx.beginPath(); ctx.ellipse(x - 5, y - 11, 9, 6, 0, 0, 6.2832); ctx.fill(); ctx.fillStyle = col; for (let k = 0; k < 4; k++) { ctx.beginPath(); ctx.arc(x - 9 + k * 6, y - 14 + (k % 2) * 4, 2.6, 0, 6.2832); ctx.fill(); } }
        ctx.fillStyle = 'rgba(255,255,255,' + (0.6 + 0.4 * Math.sin(T * 4 + n.v * 9)) + ')'; ctx.font = '11px sans-serif'; ctx.textAlign = 'center'; ctx.fillText('✦', x + 16, y - 36 + Math.sin(T * 3 + n.v * 5) * 3);
    }
    function collect(list, ctx, I, camX, camY, vw, vh) {
        if (!CTX) return;
        const w0 = I.unproj(vw * 0.5, vh * 0.5), R = 1700, i0 = Math.floor((camX - R) / CELL), i1 = Math.floor((camX + R) / CELL), j0 = Math.floor((camY - R) / CELL), j1 = Math.floor((camY + R) / CELL);
        void w0;
        for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
            const n = nodeAt(i, j); if (!n || isDepleted(n)) continue;
            I.proj(n.x, n.y, null); if (I.sx < -60 || I.sx > vw + 60 || I.sy < -40 || I.sy > vh + 120) continue;
            list.push({ d: n.x + n.y, f: () => drawNode(ctx, I, n) });
        }
    }
    function promptFor(local) {      // 近くの採取ポイントの案内文（なければ null）
        const n = nearNode(local, 130); if (!n) return null; const K = KINDS[n.kind], T = TOOLS[K.tool], p = player();
        const tier = p ? toolTier(K.tool, p) : 0, need = Math.max(1, n.tier - 1);
        return { n: n, text: (tier >= need ? 'E：' : '🔒 ') + K.name + 'を採る（' + T.icon + T.name + (tier >= need ? '' : '：' + T.tiers[need - 1] + '以上') + '）' };
    }

    // ================= 熟練ツリーの画面 =================
    function openPanel(tab) {
        const p = player(); if (!p) return; tab = tab || 'combat';
        let ov = document.getElementById('sbMastery'); if (ov && ov.parentNode) ov.parentNode.removeChild(ov);
        ov = document.createElement('div'); ov.id = 'sbMastery';
        ov.style.cssText = 'position:fixed;inset:0;background:rgba(0,0,0,.62);z-index:99997;display:flex;align-items:center;justify-content:center;font-family:inherit';
        const box = document.createElement('div'); box.style.cssText = 'background:#141a30;border:2px solid #4a5a90;border-radius:14px;padding:14px;width:min(560px,96vw);max-height:92vh;overflow:auto;color:#fff';
        ov.appendChild(box); document.body.appendChild(ov);
        const draw = () => {
            const q = player() || p; let h = '<div style="display:flex;align-items:center;margin-bottom:8px"><div style="font-size:1.1rem;font-weight:700;flex:1">🌳 熟練ツリー</div><button data-x style="padding:6px 12px;border-radius:8px;border:2px solid #4a5a90;background:#1c2540;color:#fff;cursor:pointer">閉じる</button></div>';
            h += '<div style="display:flex;gap:6px;margin-bottom:10px">' + TABS.map(t => '<button data-tab="' + t[0] + '" style="flex:1;padding:8px 4px;border-radius:8px;border:2px solid ' + (t[0] === tab ? '#ffd84a' : '#3a4870') + ';background:' + (t[0] === tab ? '#2a3260' : '#1c2540') + ';color:#fff;cursor:pointer;font-size:.85rem">' + t[1] + '</button>').join('') + '</div>';
            Object.keys(TRACKS).filter(k => TRACKS[k].tab === tab).forEach(k => {
                const T = TRACKS[k], lv = SBMastery.level(k, q), xp = SBMastery.xp(k, q), lo = lv ? xpAt(lv) : 0, hi = lv >= MAXLV ? xp : xpAt(lv + 1), pc = lv >= MAXLV ? 100 : Math.round((xp - lo) / Math.max(1, hi - lo) * 100);
                h += '<div style="background:#1a2240;border:1px solid #33407a;border-radius:10px;padding:10px;margin-bottom:8px"><div style="display:flex;align-items:center"><div style="font-size:1.4rem;width:34px">' + T.icon + '</div><div style="flex:1"><div style="font-weight:700">' + T.name + '　<span style="color:#ffd84a">Lv.' + lv + '</span></div><div style="font-size:.75rem;opacity:.75">' + T.desc + '</div></div></div>'
                    + '<div style="height:8px;background:#0c1022;border-radius:4px;margin:6px 0;overflow:hidden"><div style="height:100%;width:' + pc + '%;background:linear-gradient(#ffd84a,#e0a020)"></div></div><div style="display:flex;gap:4px;flex-wrap:wrap">';
                for (let t = 0; t < 5; t++) {
                    const need = UNLOCK_LV[t], ok = lv >= need; let label;
                    if (T.tab === 'combat') label = RARITY_NAMES[t] + '武器' + (t ? '（Lv' + need + '）' : ''); else if (T.tab === 'gather') label = 'ティア' + (t + 1) + 'の道具（Lv' + need + '）'; else if (k === 'study') label = '正解エネルギー+' + (t + 1) * 4 + '%（Lv' + need + '）'; else label = '失敗率 -' + (t + 1) * 3 + '%（Lv' + need + '）';
                    h += '<div style="padding:4px 7px;border-radius:14px;font-size:.72rem;border:1px solid ' + (ok ? '#ffd84a' : '#3a4870') + ';background:' + (ok ? 'rgba(255,216,74,.18)' : '#10162c') + ';opacity:' + (ok ? 1 : 0.55) + '">' + (ok ? '✔ ' : '🔒 ') + label + '</div>';
                }
                if (T.tab === 'combat') h += '<div style="padding:4px 7px;font-size:.72rem;opacity:.85">ダメージ +' + (lv * 1.5).toFixed(1) + '%</div>';
                h += '</div></div>';
            });
            if (tab === 'gather') {
                h += '<div style="font-weight:700;margin:10px 0 6px">🛠 道具屋　<span style="font-size:.8rem;opacity:.8">コイン ' + (q.coins || 0).toLocaleString() + '</span></div>';
                Object.keys(TOOLS).forEach(kind => {
                    const T = TOOLS[kind], cur = toolTier(kind, q), next = cur + 1, lv = SBMastery.level(T.track, q), canLv = next <= 5 && lv >= UNLOCK_LV[next - 1];
                    h += '<div style="display:flex;align-items:center;gap:8px;margin:5px 0;background:#1a2240;border-radius:8px;padding:6px 8px"><div style="font-size:1.3rem">' + T.icon + '</div><div style="flex:1;font-size:.85rem"><b>' + (cur ? T.tiers[cur - 1] : T.name + '（持っていない）') + '</b></div>'
                        + (next <= 5 ? '<button data-buy="' + kind + '" style="padding:6px 10px;border-radius:8px;border:2px solid ' + (canLv ? '#4be08a' : '#3a4870') + ';background:#1c2540;color:#fff;cursor:pointer;font-size:.78rem;' + (canLv ? '' : 'opacity:.5') + '">' + T.tiers[next - 1] + '　' + TOOL_PRICE[next - 1].toLocaleString() + 'コイン' + (canLv ? '' : '（Lv' + UNLOCK_LV[next - 1] + '）') + '</button>' : '<span style="font-size:.78rem;opacity:.7">最高ティア</span>') + '</div>';
                });
            }
            if (tab === 'craft') h += '<div style="font-size:.8rem;opacity:.85;margin-top:6px">現在の失敗率の目安：ティア0で <b>' + Math.round(failChance(q, 0) * 100) + '%</b>（技量 ' + (window.SBPoints && SBPoints.dex ? SBPoints.dex(q) : 50) + '）。技量が高いほど、そして鍛冶の熟練が高いほど下がります。</div>';
            if (tab === 'combat') h += '<div style="font-size:.78rem;opacity:.8;margin-top:6px">熟練が足りない武器は、フィールドでダメージが半分になります。武器を使うほど、その系統の熟練が上がります。</div>';
            box.innerHTML = h;
            box.querySelector('[data-x]').addEventListener('click', () => { if (ov.parentNode) ov.parentNode.removeChild(ov); });
            Array.prototype.forEach.call(box.querySelectorAll('[data-tab]'), b => b.addEventListener('click', () => { tab = b.getAttribute('data-tab'); draw(); }));
            Array.prototype.forEach.call(box.querySelectorAll('[data-buy]'), b => b.addEventListener('click', () => { buyTool(b.getAttribute('data-buy')); draw(); }));
        };
        draw();
    }
    SBMastery.openPanel = openPanel;

    window.SBMastery = SBMastery;
    window.SBCraft = {
        init: (ctx) => { CTX = ctx; }, failChance: failChance, rollFail: rollFail, toolTier: toolTier, tools: TOOLS, kinds: KINDS,
        nearNode: nearNode, gather: gather, collect: collect, promptFor: promptFor, nodeAt: nodeAt, openPanel: openPanel
    };
})();
