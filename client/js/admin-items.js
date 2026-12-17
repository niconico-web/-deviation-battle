// ============================================================
// admin-items.js ― 管理者パネルの「アイテムを出す」
//  宛先を空にすると自分の持ち物に直接入る。IDを入れると、そのプレイヤーへメッセージで配る。
// ============================================================
(function () {
    'use strict';
    const INP = 'box-sizing:border-box;width:100%;background:#0f1426;color:#fff;border:1px solid #5a6aa8;border-radius:6px;padding:6px 8px;margin:3px 0';
    const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
    const uid = (k) => k + '_adm_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
    const STACK = ['material', 'special', 'coins', 'crystal'];
    const KINDS = { weapon: '武器', mythic: '神話武器', armor: '防具', acc: 'アクセサリー', orb: 'オーブ', material: '素材', special: '強化アイテム', crystal: '工房の結晶', coins: 'コイン' };

    function choices(kind) {
        const H = window.HW;
        if (kind === 'weapon') return H.BASES.map((b) => [b.id, b.name]);
        if (kind === 'mythic') return Object.keys(H.MYTHICS).map((k) => [k, H.MYTHICS[k].name]);
        if (kind === 'armor') return window.SBArmor.BASES.map((b) => [b.id, b.name + '（Lv' + b.tier + '）']);
        if (kind === 'acc') return window.SBAcc.BASES.map((b) => [b.id, b.name]);
        if (kind === 'orb') { const o = []; ['tier1', 'tier2', 'tier3', 'tier4', 'tier5'].forEach((t) => ORB_STAT_TYPES.forEach((s) => o.push([t + ':' + s, t.replace('tier', 'ティア') + ' ' + (ORB_STAT_LABELS[s] || s)]))); return o; }
        if (kind === 'material') return Object.keys(MATERIAL_DATA).map((k) => [k, MATERIAL_DATA[k].name]);
        if (kind === 'special') return H.SPECIAL_ORDER.map((k) => [k, H.SPECIAL_ITEMS[k].name]);
        if (kind === 'crystal') return [['chaos', '混沌の結晶'], ['divine', '神聖の結晶'], ['imprint', '刻印の結晶']];
        return [['coins', 'コイン']];
    }

    function makeOne(kind, id, rarity, ilvl) {
        const H = window.HW;
        if (kind === 'weapon') { const w = H.roll({ baseIds: [id], forceRarity: rarity, ilvl: ilvl, source: 'admin' }); w.id = uid('weapon'); return { kind: 'weapon', data: w }; }
        if (kind === 'mythic') { const w = H.makeMythic(id); w.id = uid('weapon'); return { kind: 'weapon', data: w }; }
        if (kind === 'armor') {
            const base = window.SBArmor.BASES.find((b) => b.id === id);
            let a = null;
            for (let i = 0; i < 500; i++) { a = window.SBArmor.roll({ slot: base.slot, forceRarity: rarity, ilvl: base.tier, source: 'admin' }); if (a.baseId === id) break; }
            if (a.baseId !== id) throw new Error('この防具は作れませんでした');
            a.id = uid('armor'); return { kind: 'armor', data: a };
        }
        if (kind === 'acc') {
            const base = window.SBAcc.BASE_BY_ID[id];
            if (base.special) return { kind: 'acc', data: { id: uid('acc'), baseId: id, name: base.name, rarity: 'legendary', ilvl: 46, pw: 1, source: 'admin', locked: true, at: Date.now() } };
            let a = null;
            for (let i = 0; i < 20000; i++) { a = window.SBAcc.roll({ ilvl: ilvl, minRarity: rarity, source: 'admin' }); if (a.rarity === rarity) break; }
            const from = window.SBAcc.BASE_BY_ID[a.baseId].name;
            a.name = a.name.replace(from, base.name); a.baseId = id; a.id = uid('acc'); return { kind: 'acc', data: a };
        }
        const [tier, stat] = id.split(':');
        const o = createOrb(tier); o.statType = stat; o.id = uid('orb'); return { kind: 'orb', data: o };
    }

    function build(kind, id, rarity, ilvl, count) {
        if (STACK.includes(kind)) {
            const data = { id: uid(kind), count: count };
            if (kind === 'material') { data.mat = id; data.name = MATERIAL_DATA[id].name; }
            else if (kind !== 'coins') data.key = id;
            return [{ kind: kind, data: data }];
        }
        return Array.from({ length: count }, () => makeOne(kind, id, rarity, ilvl));
    }

    function mount(box, call, setMsg, why) {
        const H = window.HW;
        box.innerHTML = '<b>🎁 アイテムを出す</b>' +
            '<select data-kind style="' + INP + '">' + Object.keys(KINDS).map((k) => '<option value="' + k + '">' + KINDS[k] + '</option>').join('') + '</select>' +
            '<select data-item style="' + INP + '"></select>' +
            '<select data-rar style="' + INP + '">' + H.RARITY_ORDER.filter((k) => k !== 'mythic').map((k) => '<option value="' + k + '">' + H.RARITIES[k].label + '</option>').join('') + '</select>' +
            '<label data-lvw>アイテムレベル<input data-lv type="number" min="1" max="200" value="50" style="' + INP + '"></label>' +
            '<label>個数<input data-count type="number" min="1" value="1" style="' + INP + '"></label>' +
            '<input data-to placeholder="宛先のプレイヤーID（空なら自分）" maxlength="6" style="' + INP + '">' +
            '<label><input data-season type="checkbox"> 相手のシーズンキャラに送る</label><br>' +
            '<button type="button" data-give style="background:#4a63ff;color:#fff;border:0;border-radius:8px;padding:8px 14px;margin-top:6px;font-weight:bold;cursor:pointer">出す</button>';
        const q = (s) => box.querySelector(s);
        const refresh = () => {
            const k = q('[data-kind]').value;
            q('[data-item]').innerHTML = choices(k).map((c) => '<option value="' + esc(c[0]) + '">' + esc(c[1]) + '</option>').join('');
            q('[data-rar]').style.display = ['weapon', 'armor', 'acc'].includes(k) ? '' : 'none';
            q('[data-lvw]').style.display = ['weapon', 'acc'].includes(k) ? '' : 'none';
        };
        q('[data-kind]').addEventListener('change', refresh); refresh();
        q('[data-give]').addEventListener('click', async () => {
            const kind = q('[data-kind]').value, stack = STACK.includes(kind), to = q('[data-to]').value.trim();
            const max = stack ? 1000000000 : 300;
            const count = Math.floor(Number(q('[data-count]').value));
            if (!(count >= 1) || count > max) return setMsg('個数は 1〜' + max + ' で入力してください', true);
            let items;
            try { items = build(kind, q('[data-item]').value, q('[data-rar]').value, Math.max(1, Math.floor(+q('[data-lv]').value) || 1), count); }
            catch (e) { return setMsg('作成に失敗しました：' + e.message, true); }
            if (!to) { window.SBMessages.addItems(items); return setMsg('自分の持ち物に入れました'); }
            const r = await call('admin:gift', { to: to, season: q('[data-season]').checked, items: items });
            setMsg(r && r.ok ? '配りました（相手のメッセージに届きます）' : why(r), !(r && r.ok));
        });
    }
    window.SBAdminItems = { mount: mount, build: build };
})();
