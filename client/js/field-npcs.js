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
    // 世界の祭壇は、各層の深淵の裂け目に1つ（層5には、その先がないので、祭壇はない）。いる層Lの祭壇は、層L+1へ続く
    //  条件：①前の世界の最終ステージを、クリアしている（hack の gateOpen）②番人の試練ミッション（層1は 't2'、層2以降は 'w層'）を達成している
    const gateOf = (L) => L >= (FL ? FL.MAX : 5) ? null : { from: L, to: L + 1, stage: 'gate_world' + (L + 1), trial: L === 1 ? 't2' : 'w' + L, name: '第' + ['', '一', '二', '三', '四', '五'][L + 1] + '世界への祭壇', icon: '🗿' };
    const ALTAR_Z = 15, ALTAR_REL = { x: 1400, y: 4300 };      // 祭壇の場所（深淵の裂け目のマスの中）
    const PORTAL = { x: 1250, y: 1120 };                       // ワールドゲート（層を行き来する石）。はじまりの町（各層の入口）にある

    // ---------- ミッションの作り方（短い書き方） ----------
    const R = (coins, mats, flag) => ({ coins: coins || 0, mats: mats || null, flag: flag || null });
    const kill = (id, title, desc, z, n, rw, req) => ({ id: id, title: title, desc: desc, k: 'kill', z: z, n: n, rw: rw, req: req || [] });
    const boss = (id, title, desc, n, rw, req) => ({ id: id, title: title, desc: desc, k: 'boss', n: n, rw: rw, req: req || [] });
    const talk = (id, title, desc, npc, rw, req) => ({ id: id, title: title, desc: desc, k: 'talk', npc: npc, n: 1, rw: rw, req: req || [] });

    // ---------- 住人の表。位置は「マスの中の座標」（z=0 のはじまりの町だけ、世界の座標そのまま） ----------
    //  hide: 条件を満たすまで姿を見せない住人（ミッションidの一覧）
    const FL = global.FIELD_LAYERS || null;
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
            kill('t2', '第二世界への試練', '深淵の裂け目の魔物を20体、倒して力を示せ。', 15, 20, R(1500, [{ r: 4, n: 3 }]))] },
        { id: 'shade', name: '影の鍛冶師', role: '名を隠した者', icon: '🌑', z: 15, x: 2600, y: 3400, hide: ['t2'], lines: ['……試練を終えた者か。見えているなら、話は早い。', '腕を貸せ。報酬は、弾もう。'], missions: [
            boss('bn1', '影の頼みごと', '強敵を2体、倒してみせろ。', 2, R(2000, [{ r: 4, n: 4 }]), ['t2'])] }
    ];
    NPCS.forEach(n => { n.layer = 1; });

    // ---------- 層2〜5の住人：層1と同じ人数（16人）を、同じ場所に。名前・台詞・ミッションは層ごとに変わる ----------
    //  SLOTS：[住人の枠, マス, x, y]（層1の NPCS と同じ順番・同じ位置）。LORE：層ごとの [名前, 役目, 絵, 台詞]
    const SLOTS = [['guide', 0, 1180, 780], ['smith', 0, 1700, 830], ['crone', 0, 1500, 560], ['herb', 2, 1600, 3900], ['miner', 4, 1600, 3900], ['nomad', 6, 1600, 3900], ['smelter', 9, 1600, 3900], ['fisher', 10, 1600, 3900],
        ['traveler', 1, 1800, 2600], ['veteran', 3, 2000, 2200], ['hermit', 5, 1800, 1800], ['frost', 7, 3000, 3800], ['grave', 12, 2600, 3000], ['nun', 14, 3000, 3600], ['warden', 15, 1400, 3800], ['shade', 15, 2600, 3400]];
    const LORE = {
        2: [['ミスト', '霧渡しの案内人', '🧚', '霧の向こうにも、まだ道は続いているわ。足もとに気をつけて。'], ['ヴォルグ', '霧鉄の鍛冶屋', '⚒️', '霧の鉄は、打つたびに声を上げる。いい剣は、いい声で鳴くんだ。'], ['朧婆', '霧の水晶守り', '🔮', '祭壇の主は、霧の中でしか姿を見せぬ。迷わぬよう、目を凝らしなされ。'],
            ['リュカ', '幻樹の薬草師', '🌿', 'この樹海の薬草は、霧に隠れて育つ。見つけるには、少しコツがいるの。'], ['ガンツ', '蒼嶺の坑夫', '⛏️', '山の霧が濃い日は、坑道に入るな。戻れなくなるぞ。'], ['ラミア', '蜃気楼の隊商', '🐫', '砂の海に見えるものが、本物とは限らないよ。'], ['ヒスイ', '紅蓮の火守', '🔥', '火口の火は、人の心を映すんだ。揺れていたら、引き返しな。'], ['アサリ', '入江の漁師', '🎣', '潮鳴りが止んだら、網を上げるんだ。何かが来るからね。'],
            ['ノア', '霧の旅人', '🗡️', 'この大陸には、地図がない。道は、歩いた人の数だけある。'], ['ハンス', '古戦場の元兵士', '🪖', '錆びた剣が、夜になると鳴るんだ。亡き戦友たちの声だと思っている。'], ['毒霧の賢者', '湿原の隠者', '🧙', '毒もまた薬。使う者の心次第じゃよ。'], ['セツナ', '氷晶の探索者', '🧊', '氷晶の中には、古い時間が閉じ込められているの。'], ['船守ジョルド', '幽霊船の番人', '⚓', '夜の船は、行き先を忘れた魂を乗せて、まだ港を探しておる。'], ['シスター・ミナ', '黒き聖堂の祈り人', '⛪', '暗い聖堂でも、祈りの灯は消えません。'],
            ['境界の番人', '霧幻の祭壇を守る者', '🛡️', 'ここを越えれば、機巧の大陸だ。扉の主は、試練を越えた者の前にだけ現れる。'], ['霧の鍛冶師', '名を隠した者', '🌑', '……見えているなら、少し手を貸せ。報酬は、弾もう。']],
        3: [['コグ', '歯車港の案内人', '⚙️', 'ようこそ、歯車の港へ。ここでは、すべてが動いている。止まっているものは、壊れたものだ。'], ['ドリル', '鋼鉄の鍛冶屋', '🔨', '鉄は、叩くほど強くなる。人も、同じさ。'], ['ネジ婆', '機巧の水晶守り', '🔮', '祭壇の灯は、機械の目。よう見張られておるよ。'],
            ['オイラ', '油煙の森の技師', '🛠️', '森が機械になったのか、機械が森になったのか。もうわからないんだ。'], ['アンヴィル', '鋼鉄連峰の坑夫', '⛏️', 'この山は、骨まで鉄でできている。掘れば掘るほど、山が鳴く。'], ['ヘドロ', '廃液沼の浄化師', '🧪', '沼の水には触るなよ。足が残るかどうか、保証しないぞ。'], ['ボイラ', '熱砂の工廠長', '🔥', '工廠の火は、百年消えていない。止める方法を、誰も知らないんだ。'], ['クール', '冷却水の漁師', '🎣', '冷たい海は、機械の血だ。流れが止まる日が、怖い。'],
            ['ジャック', '機巧の旅人', '🗡️', '歯車の音を聞けば、天気がわかる。今日は、荒れるぜ。'], ['ライフル', '砲声の古参兵', '🪖', '戦場はもう終わった。だが、大砲だけは、まだ撃ち続けている。'], ['ジャンク', 'スクラップの隠者', '🤖', '捨てられた物にも、役目が残っている。拾えば、わかる。'], ['ゼロ', '凍結炉心の研究者', '🧊', '炉心は凍ったまま、まだ目を覚ましていない。起こすなよ。'], ['スクラッパー', '墓場の番人', '⚰️', '壊れた機械の墓場だ。ここの静けさは、少し、さみしい。'], ['メカ・シスター', '沈黙の聖堂の祈り手', '⛪', '機械にも、祈りはあります。たぶん。'],
            ['境界の管制官', '機巧の祭壇を守る者', '🛡️', 'ここが次の世界への扉だ。扉の主は、準備を整えた者の前にだけ姿を現す。'], ['影の技師', '名を隠した者', '🌑', '……図面は頭の中にある。必要なら、手伝え。']],
        4: [['アリア', '神殿の案内巫女', '👼', '神々の地へようこそ。ここでは、祈りが力になります。'], ['ヘパイ', '神域の鍛冶神の弟子', '🔨', '神の炎で鍛えた刃は、時を斬ると言われている。'], ['ミュラ', '神託の水晶守り', '🔮', '祭壇に立つ主は、神々が遣わした最後の試し。覚悟を決めなされ。'],
            ['ドリュア', '神樹の守り人', '🌿', '神樹の葉は、一枚ごとに、誰かの祈りを覚えているのです。'], ['タイタン', '霊峰の坑夫', '⛏️', '山の頂は、神々の寝床だ。静かに歩けよ。'], ['レーテ', '穢れた泉の巫女', '💧', '泉の穢れは、神々の涙の跡。祓えるのは、勇気ある者だけ。'], ['ラー', '太陽の砂海の民', '☀️', '太陽は、ここでは神そのもの。目をそらさず、歩け。'], ['スカディ', '氷神の庭の猟師', '🏹', '氷神の庭では、嘘をつくと凍る。冗談だがな。たぶん。'],
            ['ブロン', '雷神の峡谷の使い', '⚡', '雷は、神の怒りではない。神の溜め息だ。'], ['ヴァルカ', '炎神の火床の番', '🔥', '火床の炎は、神の鼓動。止まれば、世界が冷える。'], ['ネレウス', '海神の湾の船乗り', '⚓', '海神は気まぐれだ。供え物を忘れるなよ。'], ['ヘルメ', '神々の廃墟の語り部', '📜', '神々も、滅びるのだ。この廃墟が、その証拠。'], ['エイル', '英霊の墓守', '⚰️', '英霊たちは、眠らぬ。ただ、次の戦いを待っている。'], ['ガブリエラ', '天界の城の門番', '👼', '天界の城に、迷える者を通すのは、慈悲のうち。'],
            ['境界の神官', '神々の祭壇を守る者', '🛡️', 'この先は、星の海。扉の主を倒し、神々の許しを得よ。'], ['隠された神', '名を伏せた者', '🌑', '……我が名は、まだ語れぬ。手を貸せ。']],
        5: [['ステラ', '星見の港の案内人', '⭐', 'ようこそ、星の海へ。足もとに、空があるのよ。'], ['メテオ', '隕鉄の鍛冶屋', '🔨', '星が落ちた鉄は、重い。落ちた理由ごと、鍛えるのさ。'], ['コスモ婆', '星読みの水晶守り', '🔮', '祭壇の灯は、遠い星の光。千年前の光じゃよ。'],
            ['ネビュラ', '銀河の樹海の薬師', '🌿', '銀河の樹は、星屑を吸って育つ。苦いが、よく効く。'], ['アステロ', '隕鉄山脈の坑夫', '⛏️', '空から落ちてきた鉱石だ。触ると、少し温かい。'], ['ダーク', '暗黒物質の観測者', '🔭', '見えない物質が、世界の大半を占めている。怖いだろう？'], ['ソル', '恒星の砂漠の旅人', '☀️', '砂に見えるのは、燃え尽きた星のかけらだ。'], ['ゼロ・ケルビン', '絶対零度の探検家', '🧊', 'ここでは、時間さえ凍る。急ぐ旅には、向かないな。'],
            ['ノヴァ', '超新星の渓谷の記録者', '💥', '爆ぜた星は、美しい。見るだけにしておけ。'], ['ステラ・フォージ', '恒星炉の技師', '🔥', '恒星炉は、小さな太陽だ。人が作れる、最後の火。'], ['グラビ', '重力の海の漕ぎ手', '🌊', '重力の海は、上も下もない。迷ったら、星を見ろ。'], ['オービタ', '軌道廃墟の管理人', '🛰️', '落ちない衛星は、もう、役目を忘れている。'], ['星屑守りの老人', '星屑の墓場の番人', '⚰️', '星屑は、星の遺灰。ここで眠るのは、星そのものだ。'], ['ヴォイド・シスター', '虚無の聖堂の祈り手', '⛪', '虚無に祈りは届くのか。それでも、祈るのです。'],
            ['時空の番人', '星海の祭壇を守る者', '🛡️', 'この先に、もう世界はない。あるのは、終わりと、始まりだけだ。'], ['名もなき鍛冶師', '名を隠した者', '🌑', '……最後の扉を、おまえに開けよう。']]
    };
    // 枠ごとのミッションを作る（層Nのぶん。報酬は層が進むほど増える）
    function slotMissions(N, slot, zn, wid) {
        const mk = (k) => 'L' + N + '_' + slot + k, c = (v) => Math.round(v * N * (1 + N * 0.3)), mats = (n) => [{ r: 4, n: n + N }];
        const zname = (z) => (FL ? FL.get(N).zones[z] : '');
        switch (slot) {
            case 'guide': return [kill(mk('a'), '旅立ちの手伝い', '近くの魔物を8体、倒してみてほしいの。', -1, 8, R(c(300), mats(1))), kill(mk('b'), zname(1) + 'の見回り', zname(1) + 'の魔物を18体、倒してくれる？', 1, 18, R(c(500), mats(2)), [mk('a')])];
            case 'smith': return [kill(mk('a'), '素材集め', '魔物を30体倒して、素材を集めてきてくれ。', -1, 30, R(0, mats(3))), boss(mk('b'), '強者の証', '地域の主か、強敵を1体、倒してみせろ。', 1, R(c(900), mats(3)), [mk('a')])];
            case 'crone': return [talk(mk('a'), '祭壇の噂', 'この層の祭壇の番人に、話を聞いてきておくれ。', wid, R(c(600), mats(2)))];
            case 'warden': return [kill('w' + N, '祭壇への試練', zname(15) + 'の魔物を40体、倒して力を示せ。', 15, 40, R(c(2000), mats(5)))];
            case 'shade': return N === 5 ? [boss('velz', '最後の扉', '強敵を5体、倒してみせろ。扉は、そのあとで開く。', 5, R(8000, [{ r: 4, n: 8 }], 'raid_velzark'), ['w5'])] : [boss(mk('a'), '影の頼みごと', '強敵を3体、倒してみせろ。', 3, R(c(1500), mats(4)), ['w' + N])];
            default: return [kill(mk('a'), zname(zn) + 'の魔物退治', zname(zn) + 'の魔物を20体、倒してくれ。', zn, 20, R(c(700), mats(2)))];
        }
    }
    for (let N = 2; N <= (FL ? FL.MAX : 5); N++) {
        SLOTS.forEach((sl, i) => {
            const lore = LORE[N][i], id = sl[0] + '@' + N, wid = 'warden@' + N;
            const npc = { id: id, name: lore[0], role: lore[1], icon: lore[2], z: sl[1], x: sl[2], y: sl[3], lines: [lore[3]], layer: N, missions: slotMissions(N, sl[0], sl[1], wid) };
            if (sl[0] === 'shade') npc.hide = ['w' + N];
            NPCS.push(npc);
        });
    }
    const BY_ID = {}; NPCS.forEach(n => { BY_ID[n.id] = n; });
    const curLayer = () => (E && E.layer && E.layer()) || 1;
    const lyr = (m) => (BY_ID[m.npcId] && BY_ID[m.npcId].layer) || 1;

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
    const npcVisible = n => n.layer === curLayer() && (!n.hide || n.hide.every(isDone));
    // その住人が、いま見せるミッション（まだ終えていない、いちばん先のもの）
    function curMission(n) { for (let i = 0; i < n.missions.length; i++) { const m = n.missions[i]; if (!isDone(m.id)) return reqOk(m) ? m : null; } return null; }
    const accepted = m => !!load().acc[m.id];
    const progress = m => (load().acc[m.id] && load().acc[m.id].p) | 0;
    const complete = m => accepted(m) && progress(m) >= m.n;

    // ---------- 倒した／話した ----------
    function onKill(d) {      // サーバーから「倒すのに加わった」と知らせが来た。d.k=魔物の種類（3以上がボス級）、d.z=地域
        if (!hasEnv() || !d) return; load(); let changed = false;
        NPCS.forEach(n => n.missions.forEach(m => {
            const a = ST.acc[m.id]; if (!a || ST.done[m.id] || a.p >= m.n || n.layer !== curLayer()) return;      // 倒した層のミッションだけ進む
            if (m.k === 'kill' && (m.z < 0 || m.z === d.z)) { a.p++; changed = true; }
            else if (m.k === 'boss' && (d.k | 0) >= 3 && (d.k | 0) <= 5) { a.p++; changed = true; }      // 強敵（kind 3〜5）。建物（kind 6）は数えない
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
    function altarPos() { const o = E.cellOrigin(ALTAR_Z); return { x: o.x + ALTAR_REL.x, y: o.y + ALTAR_REL.y }; }
    const portalPos = () => ({ x: PORTAL.x, y: PORTAL.y });      // はじまりの町のマスは、座標がそのまま世界の座標
    function nearNpc(local, r) {
        let best = null, bd = r || TALK_R;
        NPCS.forEach(n => { if (!npcVisible(n)) return; const p = posOf(n), d = Math.hypot(p.x - local.x, p.y - local.y); if (d < bd) { bd = d; best = n; } });
        return best;
    }
    const nearAltar = (local, r) => { const g = gateOf(curLayer()); if (!g) return false; const p = altarPos(); return Math.hypot(p.x - local.x, p.y - local.y) < (r || 190); };
    const nearPortal = (local, r) => { const p = portalPos(); return Math.hypot(p.x - local.x, p.y - local.y) < (r || 150); };

    // ---------- 祭壇の状態 ----------
    function hackData() { try { return window.HW ? HW.load() : null; } catch (e) { return null; } }
    const stageCleared = (id) => { const h = hackData() || {}; return !!(h.cleared && (h.cleared[id] | 0) > 0); };
    function altarState() {
        const g = gateOf(curLayer()), h = hackData() || {}, cleared = stageCleared(g.stage);
        const gate = !!h['gateOpen' + g.to], trial = isDone(g.trial);
        const need = [];
        if (!gate) need.push('前の世界の最終ステージを、クリアする');
        if (!trial) need.push('祭壇の番人の「' + (MISSIONS[g.trial] ? MISSIONS[g.trial].title : '試練') + '」を、達成する');
        return { cleared: cleared, open: gate && trial, need: need, g: g };
    }
    // 行ける層の最大：ゲートキーパーを倒した順に、1つずつ開く
    function maxLayer() { let m = 1; for (let L = 1; L < (FL ? FL.MAX : 5); L++) { if (stageCleared('gate_world' + (L + 1))) m = L + 1; else break; } return m; }
    function goLayer(n) {
        if (n === curLayer()) { E.toast('もう、この世界にいる', 1500); return; }
        if (n > maxLayer()) { E.toast('🔒 その世界へは、まだ進めない（ゲートキーパーを倒そう）', 2800); return; }
        E.toast('🌀 ' + (FL ? FL.get(n).short + '・' + FL.get(n).name : '第' + n + '世界') + ' へ…', 2500);
        E.switchLayer(n);
    }
    function challenge() {
        const s = altarState(), g = s.g;
        if (s.cleared) {      // 扉は、もう開いている：次の世界の層へ
            if (confirm('扉は、開かれている。\n\n' + (FL ? FL.get(g.to).short + '・' + FL.get(g.to).name : '次の世界') + ' へ進みますか？\n（ワールドゲートから、いつでも戻れます）')) goLayer(g.to);
            return true;
        }
        if (!s.open) { E.toast('🔒 扉の主は、まだ姿を現さない…（' + s.need.join(' / ') + '）', 4500); return true; }
        if (!confirm('扉の主「ゲートキーパー」が、祭壇に姿を現した。\n\n挑みますか？（倒すと、扉が開き、次の世界へ進めます）')) return true;
        if (window.SBCost && !SBCost.guard()) return true;
        try { if (typeof window.cancelStudyTimer === 'function') window.cancelStudyTimer(); } catch (e) { /* 無ければ無視 */ }
        try { localStorage.setItem('sbStageLaunch', JSON.stringify({ stageId: g.stage, mode: 'solo', roomId: null, healer: (window.SBProg ? SBProg.healerPower() : 0), diff: 0, startFloor: 1, at: Date.now() })); } catch (e) { /* 保存できなければ、出発しない */ return true; }
        location.href = 'lesson.html'; return true;
    }
    // ワールドゲート：行ける世界の一覧から選ぶ
    function openPortal() {
        const old = document.getElementById('fieldNpcDlg'); if (old) old.remove();
        const ov = document.createElement('div'); ov.id = 'fieldNpcDlg';
        ov.style.cssText = 'position:fixed;inset:0;z-index:99998;background:rgba(0,0,0,.65);display:flex;align-items:center;justify-content:center;padding:10px';
        const box = document.createElement('div');
        box.style.cssText = 'background:#1f2540;color:#eef;border:2px solid #7a8fe0;border-radius:12px;max-width:420px;width:100%;padding:16px 18px;font-size:.95rem;line-height:1.6';
        const mx = maxLayer(), cur = curLayer(); let h = '<div style="font-size:1.1rem;font-weight:bold;margin-bottom:6px">🌀 ワールドゲート</div><div style="color:#aab;font-size:.82rem;margin-bottom:8px">倒したゲートキーパーの先の世界へ、行き来できます。</div>';
        for (let L = 1; L <= (FL ? FL.MAX : 5); L++) {
            const ok = L <= mx, here = L === cur, nm = FL ? FL.get(L).short + '・' + FL.get(L).name : '第' + L + '世界';
            h += '<button type="button" data-l="' + L + '" ' + (ok && !here ? '' : 'disabled') + ' style="display:block;width:100%;margin:4px 0;padding:9px 12px;border:0;border-radius:8px;font-weight:bold;text-align:left;background:' + (here ? '#2f8f5b' : (ok ? '#3a4470' : '#2a2f46')) + ';color:' + (ok ? '#fff' : '#778') + ';cursor:' + (ok && !here ? 'pointer' : 'default') + '">' + (here ? '📍 ' : (ok ? '' : '🔒 ')) + nm + (here ? '（いま、ここ）' : '') + '</button>';
        }
        h += '<div style="margin-top:8px"><button type="button" data-l="0" style="background:#555c7a;color:#fff;border:0;border-radius:8px;padding:8px 14px;font-weight:bold;cursor:pointer">閉じる</button></div>';
        box.innerHTML = h; ov.appendChild(box); document.body.appendChild(ov);
        const close = () => ov.remove();
        ov.addEventListener('click', e => { if (e.target === ov) close(); });
        box.addEventListener('click', e => { const l = e.target && e.target.dataset && e.target.dataset.l; if (l == null) return; close(); if (+l > 0) goLayer(+l); });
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
    function drawAltar(ctx, local) {
        const I = global.SBIso, T = performance.now() / 1000, s = altarState(), g = s.g, p = altarPos(); I.proj(p.x, p.y, null); const x = I.sx, y = I.sy;
        ctx.fillStyle = 'rgba(0,0,0,0.32)'; ctx.beginPath(); ctx.ellipse(x, y, 62, 22, 0, 0, 6.2832); ctx.fill();
        ctx.fillStyle = '#4a4458'; ctx.beginPath(); ctx.ellipse(x, y - 6, 50, 17, 0, 0, 6.2832); ctx.fill(); ctx.fillStyle = '#625a74'; ctx.fillRect(x - 50, y - 24, 100, 18); ctx.fillStyle = '#756c8a'; ctx.beginPath(); ctx.ellipse(x, y - 24, 50, 17, 0, 0, 6.2832); ctx.fill();
        const gl = 0.35 + 0.25 * Math.sin(T * 2.4);
        ctx.fillStyle = s.cleared ? 'rgba(120,255,170,' + gl + ')' : (s.open ? 'rgba(255,120,80,' + (gl + 0.2) + ')' : 'rgba(150,150,190,' + (gl * 0.5) + ')'); ctx.beginPath(); ctx.ellipse(x, y - 24, 30, 10, 0, 0, 6.2832); ctx.fill();      // 灯り：消えている→灰色／主が現れる→赤／扉が開いた→緑
        ctx.textAlign = 'center';
        if (s.open && !s.cleared) { ctx.font = '46px sans-serif'; ctx.fillStyle = '#fff'; ctx.fillText(g.icon, x, y - 40 + Math.sin(T * 3) * 3); }      // ゲートキーパー
        else if (s.cleared) { ctx.font = '30px sans-serif'; ctx.fillStyle = '#fff'; ctx.fillText('🚪', x, y - 38); }
        ctx.font = 'bold 13px sans-serif'; ctx.strokeStyle = 'rgba(0,0,0,0.85)'; ctx.lineWidth = 3; const lb = '⛩ ' + g.name; ctx.strokeText(lb, x, y - 92); ctx.fillStyle = '#ffe9a8'; ctx.fillText(lb, x, y - 92);
        if (local && Math.hypot(p.x - local.x, p.y - local.y) < 260) {
            ctx.font = 'bold 11px sans-serif'; const near = Math.hypot(p.x - local.x, p.y - local.y) < 190, key = E.isTouch() ? 'タップ' : 'Enter / E';
            const t1 = s.cleared ? '扉は開いている' + (near ? '（' + key + 'で進む）' : '') : (s.open ? 'ゲートキーパーが姿を現した！' + (near ? '（' + key + 'で挑む）' : '') : '🔒 ' + s.need.join(' / '));
            ctx.strokeText(t1, x, y + 24); ctx.fillStyle = s.open && !s.cleared ? '#ffb08a' : '#fff'; ctx.fillText(t1, x, y + 24);
        }
    }
    function drawPortal(ctx, local) {
        const I = global.SBIso, T = performance.now() / 1000, p = portalPos(); I.proj(p.x, p.y, null); const x = I.sx, y = I.sy;
        ctx.fillStyle = 'rgba(0,0,0,0.3)'; ctx.beginPath(); ctx.ellipse(x, y, 38, 13, 0, 0, 6.2832); ctx.fill();
        ctx.strokeStyle = 'rgba(122,143,224,' + (0.6 + 0.3 * Math.sin(T * 3)) + ')'; ctx.lineWidth = 4; ctx.beginPath(); ctx.ellipse(x, y - 10, 30, 11, 0, 0, 6.2832); ctx.stroke();
        ctx.textAlign = 'center'; ctx.font = '34px sans-serif'; ctx.fillStyle = '#fff'; ctx.fillText('🌀', x, y - 18 + Math.sin(T * 2) * 2);
        ctx.font = 'bold 12px sans-serif'; ctx.strokeStyle = 'rgba(0,0,0,0.85)'; ctx.lineWidth = 3; ctx.strokeText('ワールドゲート', x, y - 56); ctx.fillStyle = '#cfd8ff'; ctx.fillText('ワールドゲート', x, y - 56);
        if (local && Math.hypot(p.x - local.x, p.y - local.y) < 150) { const tx = E.isTouch() ? 'タップで使う' : 'Enter / E で使う'; ctx.font = 'bold 11px sans-serif'; ctx.strokeText(tx, x, y + 20); ctx.fillStyle = '#fff'; ctx.fillText(tx, x, y + 20); }
    }

    // ---------- field.js との接点 ----------
    function init(env) { E = env; load(); }
    function collect(list, ctx, I, far, local) {
        if (!hasEnv() || !I) return; const lc = local || E.local && E.local();
        NPCS.forEach(n => { if (!npcVisible(n)) return; const p = posOf(n); if (far(p.x, p.y, 120)) return; list.push({ d: p.x + p.y, f: () => drawNpc(ctx, n, lc) }); });
        if (gateOf(curLayer())) { const p = altarPos(); if (!far(p.x, p.y, 260)) list.push({ d: p.x + p.y, f: () => drawAltar(ctx, lc) }); }
        { const p = portalPos(); if (!far(p.x, p.y, 120)) list.push({ d: p.x + p.y, f: () => drawPortal(ctx, lc) }); }
    }
    function interact(local) {      // E / Enter：近くの祭壇・ワールドゲート・住人に話しかける
        if (!hasEnv() || !local) return false;
        if (nearAltar(local, 190)) return challenge();
        if (nearPortal(local, 150)) { openPortal(); return true; }
        const n = nearNpc(local, TALK_R); if (n) { say(n); return true; }
        return false;
    }
    function tap(sx, sy, local) {      // 画面のタップ（斜め視点の画面座標）。近ければ使う、遠ければ「近づこう」
        if (!hasEnv() || !local || !global.SBIso) return false; const I = global.SBIso;
        for (let i = 0; i < NPCS.length; i++) { const n = NPCS[i]; if (!npcVisible(n)) continue; const p = posOf(n); I.proj(p.x, p.y, null); if (Math.hypot(I.sx - sx, I.sy - 20 - sy) < 44) { if (Math.hypot(p.x - local.x, p.y - local.y) < TALK_R) say(n); else E.toast('もう少し近づこう', 1200); return true; } }
        if (gateOf(curLayer())) { const p = altarPos(); I.proj(p.x, p.y, null); if (Math.hypot(I.sx - sx, I.sy - 30 - sy) < 70) { if (Math.hypot(p.x - local.x, p.y - local.y) < 190) return challenge(); E.toast('祭壇に、もう少し近づこう', 1400); return true; } }
        { const p = portalPos(); I.proj(p.x, p.y, null); if (Math.hypot(I.sx - sx, I.sy - 20 - sy) < 50) { if (Math.hypot(p.x - local.x, p.y - local.y) < 150) { openPortal(); return true; } E.toast('ワールドゲートに、もう少し近づこう', 1400); return true; } }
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
