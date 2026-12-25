// 学習：自分のアイテム・プロテクション・アクセサリー・スキルをアイテムにして、リストを組む。
// 保存データは読むだけで、書き換えない。study.html の C（アイテム定義）と DECK を使う。
(function () {
    'use strict';
    const read = (k) => { try { return JSON.parse(localStorage.getItem(k) || 'null') || {}; } catch (e) { return {}; } };
    const esc = (s) => String(s || '？').replace(/[&<>"']/g, (c) => '&#' + c.charCodeAt(0) + ';').slice(0, 120);
    const RANK = { normal: 0, magic: 1, rare: 2, epic: 3, legendary: 4, mythic: 5 };
    const rank = (x) => RANK[x.rarity] || 0;
    const hw = read('sbHack'), pl = read('player');
    const max = { slash: 6, bow: 4, guard: 6, fire: 3, wave: 2, sword: 1, spear: 1, mail: 1, cloak: 1, ring: 2 };
    const equipped = [];      // いま本編で装備しているもの（最初のデッキに入れる）
    const own = [];
    function add(key, def, limit, isOn) { C[key] = def; max[key] = limit; own.push(key); if (isOn) equipped.push(key); }
    // 持ち物が多いときは、装備中とレア度の高いものから12個まで
    const top = (list, on) => (Array.isArray(list) ? list : []).filter((x) => x && x.id)
        .sort((a, b) => (on(b) - on(a)) || (rank(b) - rank(a))).slice(0, 12);

    const wOn = (w) => w.id === hw.equipped;
    top(hw.weapons, wOn).forEach((w) => {
        const v = 3 + rank(w), uq = !!(w.mythicId || (w.orbs || []).some((o) => o && o.uniqueAbility));
        const name = esc((w.prefix ? w.prefix + '＋' : '') + w.baseName + (w.plus > 0 ? '+' + w.plus : ''));
        add('w_' + w.id, [name, uq ? 3 : 2, 'wpn', 0, 0, `アイテム 回答+${v}` + (uq ? '／固有:回答の射程+2' : ''), { v, uq }], 1, wOn(w));
    });
    const aOn = (a) => Object.values(hw.armorEq || {}).includes(a.id);
    top(hw.armors, aOn).forEach((a) => {
        const v = 1 + Math.floor(rank(a) / 2), move = a.slot === 'legs' ? 1 : 0;
        add('a_' + a.id, [esc(a.name), 2, 'arm', 0, 0, `プロテクション(${({ head: '頭', body: '胴', legs: '脚' })[a.slot]}) 防御+${v}` + (move ? ' 移動+1' : ''), { v, move, slot: 'arm_' + a.slot }], 1, aOn(a));
    });
    const cOn = (a) => (hw.accEq || []).includes(a.id);
    top(hw.accs, cOn).forEach((a) => {
        const base = window.SBAcc && SBAcc.BASE_BY_ID[a.baseId], m = (base && base.mod) || {};
        const heal = !!(m.regen || m.leech || m.barrier || m.revive || m.dr || m.lowDr), v = 2 + Math.floor(rank(a) / 2);
        add('c_' + a.id, [esc(a.name), 2, 'acc', 0, 0, heal ? `アクセサリー ターン終了時得点+${v}` : `アクセサリー ターン終了時、3マス以内の相手に${v}ポイント`, heal ? { v } : { dmg: v }], 1, cOn(a));
    });
    const slotted = (pl.skillSlots || []).filter(Boolean);
    const skills = new Map(slotted.concat(pl.customSkills || []).filter((s) => s && s.id).map((s) => [s.id, s]));
    skills.forEach((s) => {
        const heal = /回復|heal/i.test(`${s.name} ${s.description || ''}`);
        add('s_' + s.id, [esc(s.name), 3, 'skl', heal ? 99 : 5, heal ? 0 : 16, heal ? 'スキル 得点を15回復' : 'スキル 射程5 威力16', heal ? { heal: 15 } : {}], 3, slotted.some((x) => x.id === s.id));
    });

    // 最初のリスト：装備中のもの＋基本アイテムで20枚
    function initial() {
        const d = {};
        let n = 0;
        const put = (k, c) => { while (c-- > 0 && n < 20 && (d[k] || 0) < max[k]) { d[k] = (d[k] || 0) + 1; n++; } };
        put('slash', 3); put('guard', 3);
        equipped.forEach((k) => put(k, k[0] === 's' ? 2 : 1));
        ['bow', 'fire', 'wave', 'ring', 'sword', 'mail', 'slash', 'guard'].forEach((k) => {
            const gear = { sword: 'w_', mail: 'a_', ring: 'c_' }[k];      // 自分の装備があるなら、基本の装備カードは入れない
            if (!gear || !equipped.some((e) => e.startsWith(gear))) put(k, max[k]);
        });
        return d;
    }
    let deck = read('sbStudyDeck');
    const total = () => Object.values(deck).reduce((a, b) => a + b, 0);
    const count = (type) => Object.keys(deck).reduce((n, k) => n + (C[k][2] === type ? deck[k] : 0), 0);
    const valid = () => total() === 20 && count('atk') >= 3 && count('def') >= 3;
    Object.keys(deck).forEach((k) => { if (!C[k] || !(deck[k] > 0)) delete deck[k]; else deck[k] = Math.min(deck[k], max[k]); });
    if (!valid()) deck = initial();

    function render() {
        const box = document.getElementById('deck');
        box.innerHTML = `<p>${total()}/20枚（回答${count('atk')}・ブロック${count('def')}。それぞれ3枚以上）</p>`;
        own.concat(Object.keys(max).filter((k) => !own.includes(k))).forEach((k) => {
            const n = deck[k] || 0, row = document.createElement('div');
            row.className = 'deckrow';
            row.innerHTML = `<span>${own.includes(k) ? '★' : ''}${C[k][0]}<small>${C[k][5]}</small></span><button type="button" aria-label="減らす">−</button><b>${n}</b><button type="button" aria-label="増やす">＋</button>`;
            const [minus, plus] = row.querySelectorAll('button');
            minus.disabled = !n; plus.disabled = n >= max[k] || total() >= 20;
            const change = (d) => { deck[k] = n + d; if (!deck[k]) delete deck[k]; render(); };
            minus.onclick = () => change(-1); plus.onclick = () => change(1);
            box.append(row);
        });
        const go = document.createElement('button');
        go.type = 'button'; go.textContent = 'このリストで対戦する'; go.disabled = !valid();
        go.onclick = () => { try { localStorage.setItem('sbStudyDeck', JSON.stringify(deck)); } catch (e) { /* 保存できなくても遊べる */ } document.getElementById('dk').open = false; start(); };
        box.append(go);
    }
    window.myDeck = () => Object.entries(deck).flatMap(([k, n]) => Array(n).fill(k));
    render();
})();
