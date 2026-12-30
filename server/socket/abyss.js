// 奈落の回廊：攻略中のプレイヤーをときどき出会わせ、2人の間の通信を中継する。
// 倒された（または途中で切断した）人が失ったものは、相手に渡す
const MEET_AFTER = 45000;      // 潜り始めてから出会えるようになるまで
const COOLDOWN = 90000;        // 1回出会ったあと、次に出会えるまで
const CHANCE = 0.12;           // 5秒ごとに出会いが起きる確率（条件がそろってから平均40秒ほど）
const READY_LIMIT = 8000;      // この時間内に両方が応じなければ、出会いは取り消し
const DUEL_LIMIT = 180000;     // 決着がつかないときは引き分け
const FLOOR_GAP = 5;
const RELAY = { pos: 1, atk: 1, shot: 1, pvph: 1, pvpd: 1, sp: 1 };

module.exports = function (io) {
    const runs = new Map();      // socket.id -> 冒険中の情報
    const text = (v, n) => String(v == null ? "" : v).replace(/[<>]/g, "").slice(0, n);
    const send = (sid, ev, d) => io.to(sid).emit(ev, d);
    const cleanStake = (s) => {
        try { if (!s || JSON.stringify(s).length > 200000) return null; } catch (e) { return null; }
        return s;
    };
    function endMeet(a, b) { const now = Date.now(); [a, b].forEach(x => { if (x) { x.foe = null; x.readyAt = now + COOLDOWN; } }); }
    // loser が負けた：相手に戦利品を渡して、遭遇を終える
    function lose(sid) {
        const me = runs.get(sid); if (!me) return;
        runs.delete(sid);
        const foe = me.foe && runs.get(me.foe);
        if (foe && !(me.ready && foe.ready)) { send(me.foe, "abyss:draw"); endMeet(foe); }      // 決闘が始まる前の脱落は、相手に何も渡さない
        else if (foe) { send(me.foe, "abyss:win", { name: me.name, stake: me.stake }); endMeet(foe); }
    }
    function tick() {
        const now = Date.now();
        runs.forEach((r, sid) => {      // 時間切れの引き分け
            const fr = r.foe && runs.get(r.foe);
            if (r.foe && (now - r.metAt > DUEL_LIMIT || (now - r.metAt > READY_LIMIT && !(r.ready && fr && fr.ready)))) { const f = runs.get(r.foe); send(sid, "abyss:draw"); if (f) send(r.foe, "abyss:draw"); endMeet(r, f); }
        });
        const free = [...runs.entries()].filter(([, r]) => !r.foe && !r.busy && now >= r.readyAt).sort(() => Math.random() - 0.5);
        while (free.length > 1) {
            const [sa, a] = free.shift();
            const i = free.findIndex(([, b]) => b.id !== a.id && b.pool === a.pool && Math.abs(b.floor - a.floor) <= FLOOR_GAP);
            if (i < 0 || Math.random() >= CHANCE) continue;
            const [sb, b] = free.splice(i, 1)[0];
            const seed = (Math.random() * 4294967295) >>> 0, floor = Math.min(a.floor, b.floor);
            a.foe = sb; b.foe = sa; a.metAt = b.metAt = now; a.ready = b.ready = false;
            send(sa, "abyss:meet", { side: 0, seed, floor, foe: { id: b.id, name: b.name } });
            send(sb, "abyss:meet", { side: 1, seed, floor, foe: { id: a.id, name: a.name } });
        }
    }
    const timer = setInterval(tick, 5000);
    if (timer.unref) timer.unref();

    io.on("connection", (socket) => {
        socket.on("abyss:enter", (d) => {
            const id = d && text(d.id, 60); if (!id) return;
            runs.forEach((r, sid) => { if (r.id === id && sid !== socket.id) lose(sid); });      // 同じキャラの二重参加はできない
            runs.set(socket.id, { id, name: text(d.name, 16) || "名無し", floor: 1, pool: text(d.pool, 10) || "", stake: cleanStake(d.stake), foe: null, busy: false, readyAt: Date.now() + MEET_AFTER, metAt: 0 });
        });
        socket.on("abyss:state", (d) => {
            const r = runs.get(socket.id); if (!r || !d) return;
            r.floor = Math.max(1, Math.min(9999, d.floor | 0));
            r.busy = !!d.busy;
            const s = cleanStake(d.stake); if (s) r.stake = s;
        });
        socket.on("abyss:relay", (m) => {
            const r = runs.get(socket.id); if (!r || !r.foe || !m || !RELAY[m.t]) return;
            try { if (JSON.stringify(m.d || {}).length > 32000) return; } catch (e) { return; }
            send(r.foe, "abyss:msg", { from: r.id, t: m.t, d: m.d });
        });
        socket.on("abyss:ready", () => { const r = runs.get(socket.id); if (r && r.foe) r.ready = true; });
        socket.on("abyss:decline", () => { const r = runs.get(socket.id); if (!r || !r.foe) return; const f = runs.get(r.foe); if (f) send(r.foe, "abyss:draw"); endMeet(r, f); r.busy = true; });
        socket.on("abyss:dead", () => lose(socket.id));
        socket.on("abyss:leave", () => { const r = runs.get(socket.id); if (r && !r.foe) runs.delete(socket.id); else lose(socket.id); });
        socket.on("disconnect", () => lose(socket.id));
    });
    return { tick, runs };
};
