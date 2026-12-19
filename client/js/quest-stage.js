// ============================================================
// quest-stage.js ― クエスト発注システム：プレイヤーが作ったクエストの設計図（def）から、ゲームが動かす「ステージ」を組み立てる
//  ・ボスの技は boss-moves.js に登録（SETS[ステージID]）。雑魚・ボスの見た目や強さの倍率は、enemies / boss の qHp・qAtk・qSize・qpix に入れる（practice.js が読む）
//  ・敵の強さは、設計図の「推奨ステータス合計(req)」を基準に、HP倍率・攻撃倍率・速さ倍率で決まる（既存のステージと同じ計算）
//  ・practice.js の冒頭で、launch.questDef があれば build() の結果をステージとして使う
// ============================================================
(function () {
    'use strict';
    window.SBQuestStage = {
        build: function (rawDef, meta) {
            const S = window.QuestSchema, BM = window.BOSS_MOVES, SD = window.STAGE_DATA;
            const chk = S.sanitize(rawDef);      // 念のため、ここでも検査する（localStorage を書き換えられても、範囲を超えた値は通らない）
            if (!chk.ok) return null;
            const def = chk.def, sid = 'q_' + ((meta && meta.id) || 'test'), th = S.THEMES[def.theme];
            // ---- ボスの技 ----
            const ids = def.boss.moves.map((m, i) => { const id = sid + '_m' + i; BM.define(id, m.name, S.toSteps(m), { rec: m.rec }); return id; });
            let stunId = sid + '_stun';
            if (def.boss.stun) { const st = S.toSteps(def.boss.stun); st.forEach((s) => { s.stun = true; }); BM.define(stunId, def.boss.stun.name, st, {}); }
            else BM.define(stunId, '拘束', [{ t: 0, k: 'at', r: 100, tele: 1.2, dm: 0.9, who: 'all', stun: true }], {});
            let ultId = null;
            if (def.boss.ult) { ultId = sid + '_ult'; BM.define(ultId, def.boss.ult.name, S.toSteps(def.boss.ult), { ult: true, rec: def.boss.ult.rec }); }
            BM.defineSet(sid, ids, stunId, { ult: ultId, ultAt: [0.65, 0.3] });
            // ---- 雑魚 ----
            const mobs = def.mobs.length ? def.mobs : [{ name: '手下', icon: '👾', arch: 'chaser', color: '#cc6644', hp: 1, atk: 1 }];
            const enemies = mobs.map((m) => ({ name: m.name, icon: m.icon, arch: m.arch, color: m.color, qHp: m.hp, qAtk: m.atk }));
            const stage = {
                id: sid, world: 9, quest: true, soloOnly: true, bossOnly: true, name: def.name, icon: def.boss.icon, desc: def.desc, ilvl: SD.ilvlForReq(def.req),
                bg: th.bg, bg2: th.bg2, enemies: enemies, spawns: def.spawns, timeLimit: def.timeLimit,
                boss: { name: def.boss.name, icon: def.boss.icon, color: def.boss.color, patterns: ['radial'], stand: !!def.boss.stand, qpix: def.boss.pix, qSize: def.boss.size },
                drops: [], bossDrops: [], hpMul: def.hpMul, power: { hp: 1, dmg: def.dmgMul, spd: def.spdMul }, req: def.req, questMeta: meta || {}
            };
            Object.assign(stage, SD.scaleOf(def.req));
            return stage;
        }
    };
})();
