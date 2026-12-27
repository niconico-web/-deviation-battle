// ============================================================
// ボスまでのダンジョン（通常ステージと大討伐戦）。横一本道に区間が並び、区間ごとに遊び方が違う。
// ここは地形と配置の計算だけ（シードから全員が同じものを作る）。進行・同期は practice.js
//  cross＝足場を渡る / totems＝湧き元を壊す / chase＝倒せない敵から逃げる / order＝順番どおりに台座を踏む
//  lanterns＝灯りを全部ともす / flee＝迫る溶岩から逃げる / hands＝回る針をくぐる / valves＝離れた2つの弁を両方入れる
// ============================================================
(function () {
    'use strict';
    const SW = 1100, H = 1000, TH = 40, GATE = 240;
    // ---------- ステージごとのダンジョン ----------
    // [名前, 色, 全体の特徴, 追手の絵, コアの絵, 区間（記号:名前 を4つ）]
    const PAL = {      // 床, 壁, 危険地帯, 足場, 弾の色
        grass: ['#2c4a24', '#7a6a3a', '#1f6aa0', '#a0824a', '#ffe27a'], wood: ['#16261a', '#2f5a32', '#3a3a18', '#4f8a45', '#9dff8a'],
        sand: ['#4a3c22', '#a88a50', '#6a4a12', '#c8aa6a', '#ffd27a'], ice: ['#22364a', '#8ac0e0', '#0c2448', '#b8e0f4', '#c8f4ff'],
        blood: ['#2a1418', '#6a2a34', '#5a0812', '#7a5a60', '#ff6a7a'], swamp: ['#1c2618', '#4a5a2a', '#4a1a5a', '#6a7a3a', '#d0ff6a'],
        rock: ['#2a2622', '#6a5a4a', '#08060a', '#8a7a66', '#e0c8a0'], storm: ['#1e2238', '#5a6090', '#05060f', '#8a90c0', '#fff26a'],
        fire: ['#2a1a16', '#5a3a30', '#d8481a', '#6a5a50', '#ff9a3a'], sea: ['#0e2a3a', '#2a7a80', '#041a3a', '#4aa090', '#8affe0'],
        night: ['#141428', '#4a4a70', '#05050c', '#6a6a8a', '#c0a0ff'], sky: ['#5a86b0', '#e8e8f4', '#2a4a80', '#f0e8c8', '#ffffff'],
        holy: ['#3a3440', '#d8c070', '#1a1030', '#e8d8a0', '#fff0a0'], paper: ['#1d2a3f', '#6b4f2e', '#12508a', '#8a6a3c', '#e8dcb0'],
        iron: ['#24262a', '#70767e', '#c86a10', '#8a9098', '#ffb04a'], brass: ['#23212e', '#8a7a46', '#07060c', '#b09a58', '#ffe27a'],
        cyber: ['#08141c', '#1ac8c0', '#3a0a4a', '#2a6a8a', '#4affff'], star: ['#0a0a1e', '#3a3a6a', '#000004', '#5a5a9a', '#ffb0ff'],
        void: ['#0c0814', '#5a2a7a', '#000000', '#4a3a6a', '#d060ff']
    };
    const LIST = {
        meadow: ['風鳴りの丘道', 'grass', '', '🐗', '🚩', 'R:大岩の坂,T:ゴブリンの旗場,X:小川の飛び石,L:風車の灯台'],
        whisper_forest: ['魔女の迷い森', 'wood', 'D', '🧙‍♀️', '🪺', 'L:鬼火の広場,S:底なし沼,C:魔女の追跡,T:茨の巣'],
        sand_ruins: ['流砂の王墓', 'sand', 'W', '🪱', '🏺', 'S:流砂の床,O:王の紋章,R:転がる石球,T:呪いの壺'],
        frost_lab: ['凍てつく研究所', 'ice', 'I', '⛄', '🧊', 'X:氷の水路,Z:冷凍光線,V:解凍装置,T:氷結炉'],
        wasteland: ['戦火の塹壕', 'sand', 'M', '👹', '🥁', 'F:砲撃の平原,T:戦太鼓の陣,R:投石の谷,C:戦将の猛追'],
        toxic_swamp: ['毒霧の湿原', 'swamp', '', '🐍', '🍄', 'S:沈む泥舟,A:毒霧の中の清浄な泡,C:大蛇の這い跡,T:毒キノコ群'],
        rocky_mountain: ['崩落の坑道', 'rock', 'D', '🧌', '🪨', 'R:落石の坂道,P:崩れる天井,L:坑夫のランプ,T:トロールの寝床'],
        thunder_canyon: ['雷雲の回廊', 'storm', 'W', '🦅', '⚡', 'M:風に揺れる吊り橋,Z:放電の柵,V:避雷針の起動,H:風車の羽根'],
        magma_core: ['噴火口の底', 'fire', 'M', '🦎', '🔥', 'F:追いすがる溶岩,S:沈む岩の湖,P:溶鉱の鉄槌,V:冷却弁室'],
        deep_sea: ['沈没神殿', 'sea', '', '🦈', '🐚', 'A:泡の参道,M:漂う残骸,O:海神の紋章,T:触手の祭壇'],
        haunted_graveyard: ['血月の墓苑', 'blood', 'D', '🧛', '⚰️', 'L:墓守の燭台,C:伯爵の影,T:蠢く棺,O:墓碑の順番'],
        sky_castle: ['雲海の浮き城', 'sky', 'W', '🗿', '🔮', 'M:浮島渡り,H:守護の風車,L:天の灯火,T:結界の宝珠'],
        fallen_church: ['背徳の礼拝堂', 'holy', 'D', '😈', '🕯️', 'O:逆さの聖句,Z:裁きの光,C:堕天の翼,T:黒い燭台'],
        abyssal_rift: ['深淵の螺旋', 'void', 'H', '👁️', '🌀', 'S:消える足場,H:輪廻の刃,A:息継ぎの裂け目,C:廻る眼'],
        slime_burrow: ['ぷるぷる地下道', 'swamp', 'I', '🟢', '🫧', 'T:分裂の苗床,R:転がるスライム,A:粘液の底の泡,S:溶ける床'],
        goblin_camp: ['罠だらけの砦', 'wood', 'H', '👺', '⛺', 'P:丸太の罠,V:跳ね橋の滑車,T:見張りの天幕,F:火攻めの通路'],
        haunted_library: ['沈んだ図書館', 'paper', 'Q', '👤', '📕', 'X:浸水した玄関,T:閲覧室,C:禁書の回廊,O:目録の間'],
        clockwork_factory: ['歯車の製造区画', 'iron', 'B', '🤖', '⚙️', 'P:圧縮機の列,Z:検査光線,M:昇降台,T:組立機'],
        rift_plains: ['ひび割れの原', 'rock', 'M', '🐺', '💠', 'S:割れゆく大地,C:次元狼の狩り,V:裂け目の楔,T:次元の結晶'],
        rift_forest: ['根の天蓋', 'wood', 'W', '🌳', '🌱', 'M:揺れる枝道,L:逆さの灯,A:樹液の泡,T:嘆きの苗'],
        rift_desert: ['鏡の蜃気楼', 'sand', 'I', '🦁', '🪞', 'Z:反射光の列,O:謎かけの石板,S:蜃気楼の足場,T:割れぬ鏡'],
        rift_clock: ['歪む秒針の塔', 'brass', 'H', '⏳', '⌛', 'H:長針と短針,M:振り子の吹き抜け,P:時の鉄槌,O:歪んだ文字盤'],
        rift_battlefield: ['星降る古戦場', 'star', 'M', '🗿', '🚀', 'F:迫る星炎,R:砕けた星の雨,T:墜ちた砲座,V:星門の起動'],
        rift_throne: ['竜王の階', 'void', 'W', '🐲', '🥚', 'F:竜の息吹,H:翼の薙ぎ払い,V:王の封印,C:竜王の追撃'],
        god_garden: ['熾天の庭園', 'sky', '', '👼', '🌷', 'L:祝福の花灯,M:雲の飛び石,Z:天光の垣根,O:花言葉の順'],
        god_forge: ['神炉の工房', 'fire', 'B', '🔨', '⚒️', 'P:神の金槌,F:溶けた神鉄,V:ふいごの操作,T:暴走する炉'],
        god_ocean: ['星の海淵', 'sea', 'D', '🐋', '⭐', 'A:星の泡,R:潮に流れる岩,C:鯨の回遊,T:喰われた星'],
        god_archive: ['無限の書架', 'paper', 'Q', '📜', '📘', 'Z:検閲の光,O:目録の暗号,P:倒れる書架,T:白紙の書'],
        god_chaos: ['混沌の胎内', 'void', 'H', '🐉', '🧿', 'S:脈打つ床,T:混沌の卵,R:生まれ落ちる塊,A:原初の呼吸'],
        god_throne: ['創世の七日間', 'holy', 'M', '🌟', '🌍', 'X:水を分かつ道,H:昼と夜の針,O:創造の順序,Z:最初の光'],
        steam_bridge: ['蒸気大橋の攻防', 'iron', 'W', '🚂', '♨️', 'M:跳ね上がる橋桁,P:蒸気ピストン,F:暴走する蒸気,V:圧力弁'],
        gear_cathedral: ['歯車の聖域', 'brass', '', '⛪', '🔔', 'O:鐘の音の順,H:大歯車の間,L:祈りの機械灯,T:聖歌機関'],
        cyber_corridor: ['電脳の防壁', 'cyber', 'B', '👾', '💾', 'Z:ファイアウォール,S:欠損データの床,V:認証キー,T:感染サーバー'],
        steel_arena: ['剣闘の試練場', 'iron', 'H', '⚔️', '🛡️', 'T:第一試合の旗,R:鉄球地獄,H:回転刃,C:処刑人の入場'],
        zero_foundry: ['零式の生産線', 'cyber', 'B', '🦾', '📦', 'P:打ち抜き機,T:量産装置,Z:溶断レーザー,F:廃液の逆流'],
        boiler_heart: ['大圧力炉の心室', 'fire', 'W', '🌋', '🛢️', 'V:緊急排気,F:炉心融解,P:鼓動する弁,T:加圧タンク'],
        grave_of_gears: ['歯車の墓標', 'night', 'D', '💀', '🔩', 'L:弔いの灯,R:崩れる歯車,C:死神の行進,T:動く残骸'],
        mech_throne: ['機神の中枢', 'cyber', 'M', '🤖', '🧠', 'H:防衛アーム,Z:中枢レーザー,O:起動コード,V:電源遮断'],
        stardust_graveyard: ['屍竜の星墓', 'star', 'D', '🦴', '☄️', 'M:漂う墓石,A:真空の空気袋,L:星の残り火,C:屍竜の影'],
        galaxy_vortex: ['渦巻く銀河路', 'star', 'W', '🌀', '🔯', 'H:銀河の腕,S:瞬く星の足場,A:星間の泡,O:星座の順'],
        event_horizon: ['帰れずの地平', 'void', 'W', '🕳️', '🛰️', 'F:迫る地平線,Z:光の格子,M:引き伸ばされる床,V:重力錨'],
        dying_star: ['赤色巨星の残照', 'fire', 'M', '☀️', '🌞', 'F:膨張する炎,R:降る核片,H:紅炎の帯,T:黒点'],
        void_sea: ['虚無の渡し', 'void', 'D', '🐳', '⚓', 'X:朽ちた桟橋,C:虚空鯨の口,A:残された空気,L:漂流灯'],
        gravity_well: ['重力の底', 'night', 'I', '⚫', '🪐', 'P:超重力の圧,R:落ちゆく岩塊,S:浮沈する床,V:反重力装置'],
        olympus: ['神々の列柱', 'holy', 'W', '🏛️', '🏺', 'Z:雷霆の列,T:巨人の封印,X:天の石段,H:神の車輪'],
        void_throne: ['零の王宮', 'void', 'D', '👑', '🔲', 'S:無に還る床,O:失われた名前,C:零の追跡者,Z:消滅の線'],
        std_gate: ['永劫の番所', 'rock', '', '🛡️', '🗝️', 'P:番人の槌,V:双子の錠,T:石の番兵,H:門の大鎌'],
        std_time: ['終端の時計廊', 'brass', 'H', '🕰️', '⏰', 'M:秒読みの床,C:追いつく時間,H:最後の針,O:時の刻み順'],
        std_cause: ['裁きの断崖', 'rock', 'W', '⚖️', '📿', 'X:因の細道,R:果の落石,O:因果の順,T:罪の天秤'],
        std_loop: ['終わらぬ輪', 'night', 'B', '♾️', '🔁', 'H:巡る刃,Z:繰り返す光,F:輪の収束,L:同じ灯り'],
        eternal_throne: ['永遠の法廷', 'holy', 'D', '🗡️', '📯', 'S:審判の床,P:裁きの槌,L:真実の灯,C:永劫の執行'],
        raid_increase: ['増殖する巣', 'swamp', '', '🟩', '🧫', 'T:分裂槽,A:粘液の泡,R:巨大スライム玉,S:溶解床'],
        raid_worm: ['喰い荒らされた地層', 'sand', 'M', '🪱', '🥚', 'R:崩れる土塊,F:迫る大顎,P:地盤沈下,T:卵の群れ'],
        raid_necro: ['死霊の儀式場', 'night', 'D', '☠️', '💀', 'L:鎮魂の火,C:怨霊の行列,O:儀式の手順,T:骨の祭壇'],
        raid_machine: ['真王の機関部', 'iron', 'B', '🦿', '🔋', 'P:大型プレス,Z:迎撃網,H:駆動軸,T:動力核'],
        raid_velzark: ['魔装の封印庫', 'blood', 'H', '🦹', '🧰', 'Z:封印の残光,S:砕ける床,R:外れた装甲,T:合体の楔'],
        raid_kraken: ['大海魔の潮路', 'sea', 'W', '🦑', '🦪', 'A:深海の泡,M:揺れる船板,F:迫る渦潮,H:巨大な触腕'],
        raid_gunman: ['跳弾の射撃場', 'rock', '', '🤠', '🎯', 'Z:射線の列,X:狙われる橋,R:跳ね回る樽,T:的の山'],
        raid_knight: ['常闇の城壁', 'night', 'D', '♞', '🏴', 'L:城の松明,C:黒騎士の巡回,P:落とし格子,H:振り子の刃'],
        raid_keeper: ['終焉の門前', 'void', 'M', '🚪', '🔑', 'O:門の紋章,H:時空の刃,M:崩れる回廊,Z:最後の結界'],
        raid_duality: ['炎氷の双塔', 'ice', 'I', '🐉', '♨️', 'F:追う炎,S:薄氷の橋,Z:相反の光,T:双子の宝珠']
    };
    const MODS = { '': '', D: '暗くて、自分の周りしか見えない', I: '床が凍っていて滑る', W: '風に流される', M: '空から何かが降ってくる', H: '敵の動きが速い', B: '床がベルトのように流れる', Q: 'クイズの正解が仕掛けを助ける' };
    const KINDS = { X: ['cross', '足場を渡れ。落ちると入口に戻る', 'still'], S: ['cross', '足場は沈む。浮くのを待って渡れ', 'sink'], M: ['cross', '動く足場を乗り継げ', 'move'], T: ['totems', '敵を呼ぶ装置を全部壊せ'], C: ['chase', '追手は倒せない！　光る板で足止めして走れ'], O: ['order', '中央が順番に光る。同じ順で台座を踏め'], L: ['lanterns', '4つの灯りを、消える前に全部ともせ'], V: ['valves', '離れた2つの仕掛けを、両方とも入れろ'], F: ['flee', '後ろから迫ってくる！　よけながら走れ'], H: ['hands', '回る刃をくぐって奥へ'], R: ['boulders', '転がってくる塊をよけて進め'], Z: ['lasers', '光の線が消えた瞬間に抜けろ'], A: ['bubbles', '息が続かない！　泡から泡へ移動しろ'], P: ['press', '影が濃くなったら離れろ。押しつぶされる'] };
    const SPLIT = ['valves', '二手の仕掛け', '上と下の弁を両方入れろ。手分けすると速い'];      // 大討伐戦だけ、2番目に足す
    function rng(seed) { let a = seed >>> 0; return function () { a = (a + 0x6D2B79F5) >>> 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t ^= t + Math.imul(t ^ (t >>> 7), 61 | t); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

    function build(sec, R) {
        const x = sec.x0, mid = H / 2;
        if (sec.type === 'cross') {      // となりの列と必ず上下で重なるように、足場を並べる
            let y = mid - 110;
            const kind = sec.kind;
            sec.plats.push({ x: x + 40, y: mid - 180, w: 130, h: 360, k: 'still' });
            for (let i = 0; i < 6; i++) {
                y = Math.max(120, Math.min(H - 340, y + (R() * 160 - 80)));
                sec.plats.push({ x: x + 168 + i * 128, y: y, w: 132, h: 220, k: kind === 'sink' ? (i % 2 ? 'sink' : 'still') : kind, ph: i * 1.6 });
            }
            sec.plats.push({ x: x + 930, y: 60, w: 170, h: H - 120, k: 'still' });
        }
        if (sec.type === 'boulders') for (let i = 0; i < 5; i++) sec.spots.push({ y: 110 + i * 195, v: 150 + R() * 110, ph: R() * 900 });
        if (sec.type === 'lasers') for (let i = 0; i < 6; i++) sec.spots.push({ x: x + 220 + i * 135, ph: i * 0.55 + R() * 0.3 });
        if (sec.type === 'bubbles') for (let i = 0; i < 5; i++) sec.spots.push({ x: x + 150 + i * 200, y: i % 2 ? 300 : 700, ph: R() * 6.28 });
        if (sec.type === 'press') for (let i = 0; i < 4; i++) for (let j = 0; j < 3; j++) sec.spots.push({ x: x + 170 + i * 210, y: 60 + j * 310, w: 190, h: 260, ph: R() * 3.6 });
        if (sec.type === 'totems') for (let i = 0; i < 3; i++) sec.spots.push({ x: x + 420 + i * 220 + R() * 60, y: i % 2 ? 230 + R() * 80 : 690 + R() * 80 });
        if (sec.type === 'chase') {
            for (let i = 0; i < 4; i++) sec.walls.push([x + 250 + i * 210, i % 2 ? 330 : 0, 50, H - 330]);
            for (let i = 0; i < 3; i++) sec.spots.push({ x: x + 355 + i * 210, y: i % 2 ? 160 : H - 160 });      // 足止めの板
        }
        if (sec.type === 'flee') for (let i = 0; i < 7; i++) sec.walls.push([x + 180 + i * 115, 60 + R() * (H - 280), 60, 160]);
        if (sec.type === 'order') {
            [[300, 250], [800, 250], [300, 750], [800, 750]].forEach(p => sec.spots.push({ x: x + p[0], y: p[1] }));
            const a = [0, 1, 2, 3]; for (let i = 3; i > 0; i--) { const j = (R() * (i + 1)) | 0; const t = a[i]; a[i] = a[j]; a[j] = t; } sec.seq = a;
        }
        if (sec.type === 'lanterns') [[260, 200], [840, 240], [820, 800], [280, 760]].forEach(p => sec.spots.push({ x: x + p[0] + R() * 40, y: p[1] + R() * 40 }));
        if (sec.type === 'valves') sec.spots.push({ x: x + 550 + R() * 200 - 100, y: 130 }, { x: x + 550 + R() * 200 - 100, y: H - 130 });
        if (sec.type === 'hands') for (let i = 0; i < 2; i++) sec.spots.push({ x: x + 330 + i * 460, y: mid, len: 440, sp: (i ? -1 : 1) * (0.55 + R() * 0.2), a0: R() * 6.28 });
    }
    function themeOf(id) {
        const d = LIST[id] || LIST.meadow, c = PAL[d[1]];
        return { name: d[0], floor: c[0], wall: c[1], hazard: c[2], plat: c[3], volley: c[4], mod: d[2], dark: d[2] === 'D', quiz: d[2] === 'Q', foe: d[3], core: d[4], boss: '板を踏むと結界が弾を防ぐ',
            parts: d[5].split(',').map(p => { const a = p.split(':'), k = KINDS[a[0]]; return [k[0], a[1], k[1], k[2]]; }) };
    }
    function gen(seed, id, raid) {
        const R = rng(seed), T = themeOf(id), list = T.parts.slice();
        if (raid) list.splice(1, 0, SPLIT);
        const secs = list.map((p, i) => {
            const sec = { i: i, type: p[0], name: p[1], rule: p[2], kind: p[3], x0: i * SW, x1: (i + 1) * SW, plats: [], walls: [], spots: [] };
            build(sec, R); return sec;
        });
        return { seed: seed, theme: id, T: T, W: SW * secs.length, H: H, secs: secs, merchant: { x: (secs.length - 1) * SW + 90, y: 90 } };
    }
    // いまの壁（区間の仕切りと、その門。cur より手前の門は開いている）
    function walls(m, cur) {
        const out = [];
        m.secs.forEach((s, i) => {
            s.walls.forEach(w => out.push(w));
            if (i === m.secs.length - 1) return;
            const side = (H - GATE) / 2;
            out.push([s.x1 - TH / 2, 0, TH, side], [s.x1 - TH / 2, side + GATE, TH, side]);
            if (i >= cur) out.push([s.x1 - TH / 2, side, TH, GATE]);
        });
        return out;
    }
    function push(ws, o, rad) {
        for (let n = 0; n < ws.length; n++) {
            const w = ws[n], cx = Math.max(w[0], Math.min(o.x, w[0] + w[2])), cy = Math.max(w[1], Math.min(o.y, w[1] + w[3]));
            const dx = o.x - cx, dy = o.y - cy, d = Math.hypot(dx, dy);
            if (d >= rad) continue;
            if (d > 0.01) { o.x = cx + dx / d * rad; o.y = cy + dy / d * rad; continue; }
            const l = o.x - w[0], r = w[0] + w[2] - o.x, t = o.y - w[1], b = w[1] + w[3] - o.y, min = Math.min(l, r, t, b);
            if (min === l) o.x = w[0] - rad; else if (min === r) o.x = w[0] + w[2] + rad; else if (min === t) o.y = w[1] - rad; else o.y = w[1] + w[3] + rad;
        }
    }
    const hit = (ws, x, y) => ws.some(w => x >= w[0] && x <= w[0] + w[2] && y >= w[1] && y <= w[1] + w[3]);
    // 時刻 t の足場（沈んでいるものは up=false、もうすぐ沈むものは warn=true）
    function platforms(sec, t) {
        return sec.plats.map(p => {
            if (p.k === 'move') return { x: p.x, y: p.y + Math.sin(t * 1.1 + p.ph) * 55, w: p.w, h: p.h, up: true };
            if (p.k === 'sink') { const c = (t + p.ph) % 5; return { x: p.x, y: p.y, w: p.w, h: p.h, up: c < 3.4, warn: c > 2.6 && c < 3.4 }; }
            return { x: p.x, y: p.y, w: p.w, h: p.h, up: true };
        });
    }
    const onPlatform = (sec, t, x, y) => platforms(sec, t).some(p => p.up && x >= p.x && x <= p.x + p.w && y >= p.y && y <= p.y + p.h);
    // 回る針に当たっているか
    function handHit(s, t, x, y, r) {
        const a = s.a0 + t * s.sp, ux = Math.cos(a), uy = Math.sin(a), k = Math.max(-s.len, Math.min(s.len, (x - s.x) * ux + (y - s.y) * uy));
        return Math.hypot(x - s.x - ux * k, y - s.y - uy * k) < r + 12;
    }
    // 時刻で決まる危険物。全員の画面で同じ位置になる
    const boulderAt = (sec, s, t) => ({ x: sec.x1 - 60 - ((t * s.v + s.ph) % (SW - 180)), y: s.y });
    const laserState = (s, t) => { const c = (t + s.ph) % 3; return c < 1.4 ? 2 : (c > 2.4 ? 1 : 0); };      // 2＝照射中 1＝予兆
    const pressState = (s, t) => { const c = (t + s.ph) % 3.6; return c > 3.2 ? 2 : (c > 2.2 ? 1 : 0); };
    const bubbleAt = (s, t) => ({ x: s.x + Math.sin(t * 0.7 + s.ph) * 40, y: s.y + Math.cos(t * 0.9 + s.ph) * 60 });
    function hazardHit(sec, t, x, y, r) {
        if (sec.type === 'boulders') return sec.spots.some(s => { const b = boulderAt(sec, s, t); return Math.hypot(x - b.x, y - b.y) < r + 38; });
        if (sec.type === 'lasers') return sec.spots.some(s => laserState(s, t) === 2 && Math.abs(x - s.x) < r + 6);
        if (sec.type === 'press') return sec.spots.some(s => pressState(s, t) === 2 && x > s.x && x < s.x + s.w && y > s.y && y < s.y + s.h);
        return false;
    }
    const secAt = (m, x) => Math.max(0, Math.min(m.secs.length - 1, Math.floor(x / SW)));
    window.SBMaze = { SW: SW, H: H, LIST: LIST, MODS: MODS, themeOf: themeOf, boulderAt: boulderAt, laserState: laserState, pressState: pressState, bubbleAt: bubbleAt, hazardHit: hazardHit, gen: gen, walls: walls, push: push, hit: hit, platforms: platforms, onPlatform: onPlatform, handHit: handHit, secAt: secAt };
})();
