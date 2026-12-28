// 治療師のポーション：買う・持ち込むものを1つ選ぶ。戦闘中の使用は practice.js
(function () {
    const KEY = 'sbPotions';
    // uses=1本で使える回数（グレードが高いほど多い・最大5回） / heal=1回で回復する最大HPの割合 / buff=かかる効果
    const LIST = [
        { id: 'heal1', name: '下級回復ポーション', uses: 2, price: 100, heal: 0.35 },
        { id: 'heal2', name: '中級回復ポーション', uses: 3, price: 250, heal: 0.35 },
        { id: 'heal3', name: '上級回復ポーション', uses: 4, price: 500, heal: 0.35 },
        { id: 'heal4', name: '特級回復ポーション', uses: 5, price: 900, heal: 0.35 },
        { id: 'power', name: '力のポーション（20秒 攻撃UP）', uses: 3, price: 300, buff: 'empowerT' },
        { id: 'guard', name: '守りのポーション（20秒 防御UP）', uses: 3, price: 300, buff: 'fortifyT' },
        { id: 'speed', name: '俊足のポーション（20秒 加速）', uses: 3, price: 300, buff: 'haste' }
    ];
    const load = () => { try { const d = JSON.parse(localStorage.getItem(KEY)) || {}; return { stock: d.stock || {}, equip: d.equip || null }; } catch (e) { return { stock: {}, equip: null }; } };
    const save = d => { try { localStorage.setItem(KEY, JSON.stringify(d)); return true; } catch (e) { return false; } };
    const player = () => { try { return typeof getPlayerData === 'function' ? getPlayerData() : JSON.parse(localStorage.getItem('player')); } catch (e) { return null; } };
    const get = id => LIST.find(x => x.id === id) || null;
    function buy(id) {
        const it = get(id), p = player();
        if (!it || !p || (p.coins || 0) < it.price) return false;
        const d = load(); d.stock[id] = (d.stock[id] | 0) + 1; d.equip = id;
        if (!save(d)) return false;
        p.coins -= it.price; localStorage.setItem('player', JSON.stringify(p));
        if (typeof syncPlayerToServer === 'function') syncPlayerToServer(p);
        return true;
    }
    function equip(id) { const d = load(); d.equip = id; save(d); }
    function takeOne(id) { const d = load(); if (!(d.stock[id] > 0)) return false; d.stock[id]--; return save(d); }
    function openShop() {
        let box = document.getElementById('potionShop');
        if (!box) { box = document.createElement('div'); box.id = 'potionShop'; box.style.cssText = 'position:fixed;inset:0;z-index:9999;background:rgba(0,0,0,.75);overflow:auto;padding:16px'; document.body.appendChild(box); }
        const d = load(), p = player() || {};
        box.innerHTML = '<div style="max-width:460px;margin:0 auto;background:#1c1830;color:#fff;border-radius:12px;padding:14px">' +
            '<h3 style="margin:0 0 4px">💊 治療師の薬屋</h3><div>コイン ' + (p.coins || 0) + '　持ち込めるのは1種類だけです</div>' +
            LIST.map(it => '<div style="border-top:1px solid #443c66;padding:8px 0"><b>' + it.name + '</b><br>1本で' + it.uses + '回　所持 ' + (d.stock[it.id] | 0) + '本<br>' +
                '<button type="button" data-buy="' + it.id + '"' + ((p.coins || 0) < it.price ? ' disabled' : '') + '>' + it.price + 'コインで買う</button> ' +
                '<button type="button" data-eq="' + it.id + '"' + (d.stock[it.id] > 0 && d.equip !== it.id ? '' : ' disabled') + '>' + (d.equip === it.id ? '持ち込み中' : '持ち込む') + '</button></div>').join('') +
            '<button type="button" data-close="1">閉じる</button></div>';
        box.onclick = e => { const t = e.target.dataset; if (t.buy) { buy(t.buy); openShop(); } else if (t.eq) { equip(t.eq); openShop(); } else if (t.close) box.remove(); };
    }
    window.SBPotion = { LIST, load, get, buy, equip, takeOne, openShop };
})();
