'use strict';
// 戦略体験版（client/strategy.html）：問題の配信とアンケートの保存・集計
const fs = require('fs');
const path = require('path');
const Questions = require('../managers/QuestionManager');

const FILE = path.join(__dirname, '../data/strategy_survey.json');
const KEYS = ['exp', 'which', 'fun', 'again', 'quiz', 'hard', 'good'];
let rows = {};
try { rows = JSON.parse(fs.readFileSync(FILE, 'utf8')).rows || {}; } catch (e) { /* 初回は無い */ }

function write() {
    fs.mkdirSync(path.dirname(FILE), { recursive: true });
    fs.writeFileSync(FILE + '.tmp', JSON.stringify({ rows }), 'utf8');
    fs.renameSync(FILE + '.tmp', FILE);
}

module.exports = function (io) {
    io.on('connection', (socket) => {
        let last = 0;
        const on = (event, fn) => socket.on(event, (payload, cb) => {
            if (typeof cb !== 'function') return;
            try { cb(fn(payload && typeof payload === 'object' ? payload : {})); }
            catch (e) { console.error('[strategy] ' + event, e); cb({ ok: false }); }
        });
        on('strategy:questions', (m) => {
            const list = ['math', 'jp', 'eng'].flatMap((s) => Questions.getQuestions(String(m.level), String(m.grade), s));
            const picked = list.map((q) => [Math.random(), q]).sort((a, b) => a[0] - b[0]).slice(0, 60);
            return { ok: true, list: picked.map(([, q]) => ({ question: q.question, answer: String(q.answer) })) };
        });
        on('strategy:survey', (m) => {
            const id = String(m.id || '').slice(0, 64);
            if (!id || Date.now() - last < 3000) return { ok: false };
            const key = 'p:' + id;
            if (!rows[key] && Object.keys(rows).length >= 2000) return { ok: false };
            last = Date.now();
            const row = { date: last };
            KEYS.forEach((k) => { row[k] = String((m.answers || {})[k] || '').slice(0, 500); });
            rows[key] = row;          // 同じ人の回答は上書き
            write();
            return { ok: true };
        });
        on('strategy:results', () => socket.data && socket.data.isAdmin ? { ok: true, rows: Object.values(rows) } : { ok: false });
    });
};
