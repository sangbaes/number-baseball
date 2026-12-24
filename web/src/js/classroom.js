// 숫자야구 교실 모드 (웹 전용).
// 선생님 화면(TV)이 수업을 열고 정답을 판정한다. 학생은 QR 로 들어와 같은 정답을 동시에 푼다.
//
// 교실(방)은 선생님마다 하나씩 고정이다. 한 번 만들면 코드와 QR 이 바뀌지 않아 인쇄해 둘 수 있고,
// "새 수업 열기"를 누를 때마다 명단·점수·기록만 비운다. 방의 주인은 만들 때 생기는 선생님용 링크
// (class.html?t=코드.열쇠)로 확인한다.
//
// DB 구조
//   classOwners/{code}/{열쇠}      true   ← 아무도 읽을 수 없음. 열쇠를 아는지 규칙에서만 확인
//   classHosts/{code}/{uid}        열쇠   ← 열쇠가 맞을 때만 쓸 수 있음. 여기 있는 계정이 선생님
//   classes/{code}/meta            {title, createdAt, state: idle|lobby|playing|result, session, openedAt, round, roundKey, startAt}
//   classes/{code}/players/{uid}   {name, joinedAt}          ← 학생이 씀
//   classes/{code}/admitted/{uid}  true                      ← 선생님 화면이 정원(50명)까지 승인
//   classes/{code}/kicked/{uid}    true
//   classes/{code}/scores/{uid}    누적 점수
//   classes/{code}/rounds/{rk}/guesses/{uid}/{id}  {g, t}    ← 학생이 씀
//   classes/{code}/rounds/{rk}/results/{uid}/{id}  {g, s, b, i}  ← 선생님 화면이 판정
//   classes/{code}/rounds/{rk}/finish/{uid}        {n, t, ms, failed?}
//   classes/{code}/rounds/{rk}/answer              판이 끝난 뒤 공개
//   classSecrets/{code}/rounds/{rk}  정답   ← 선생님만 읽을 수 있음

const MAX_PLAYERS = 50;
const MAX_ATTEMPTS = 10;
const COUNTDOWN_MS = 5000;
const POINTS = [5, 3, 2];           // 1~3등. 그 밖의 정답자는 1점
const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const ROOMS_KEY = 'nbClassRooms';     // 이 브라우저가 만든(연) 교실 {코드: 열쇠}
const NAME_KEY = 'nbClassName';

const KO = (navigator.language || 'ko').toLowerCase().startsWith('ko');
const TEXT = {
    title: ['숫자야구 교실', 'Number Baseball Class'],
    landingSub: ['모두 같은 문제를 동시에 풀어요', 'One puzzle, the whole class, at the same time'],
    openClass: ['내 교실 만들기 (선생님)', 'Create my classroom (teacher)'],
    resume: ['내 교실 열기 · {0}', 'Open my classroom · {0}'],
    askTitle: ['교실 이름 (예: 3학년 2반)', 'Classroom name (e.g. Class 3-2)'],
    created: ['교실을 만들었어요. "선생님용 링크 복사"로 링크를 받아 즐겨찾기에 넣어 두세요.', 'Classroom created. Use "Copy teacher link" and bookmark the link.'],
    badLink: ['선생님용 링크가 올바르지 않아요', 'This teacher link is not valid'],
    openSession: ['새 수업 열기', 'Open a new session'],
    copyLink: ['선생님용 링크 복사', 'Copy teacher link'],
    copied: ['복사했어요. 즐겨찾기에 넣어 두세요.', 'Copied. Keep it in your bookmarks.'],
    printQr: ['QR 인쇄', 'Print QR'],
    idleTitle: ['수업 준비', 'Getting ready'],
    idleHint: ['이 QR 과 코드는 바뀌지 않아요. 인쇄해서 교실에 붙여 두고 쓰세요. "새 수업 열기"를 누르면 이전 명단과 점수가 지워지고 학생이 들어올 수 있어요.', 'This QR and code never change, so you can print them. "Open a new session" clears the previous roster and scores and lets students in.'],
    notOpen: ['아직 수업이 열리지 않았어요', 'The class has not started yet'],
    notOpenSub: ['선생님이 수업을 열면 자동으로 들어가요', 'You will get in as soon as your teacher opens it'],
    scanToJoin: ['QR 을 찍거나 코드를 입력하세요', 'Scan the QR or type the code'],
    haveCode: ['코드를 받았나요?', 'Have a code?'],
    join: ['참여하기', 'Join'],
    backToGame: ['← 숫자야구로 돌아가기', '← Back to Number Baseball'],
    codeLabel: ['코드', 'Code'],
    kickHint: ['이름을 누르면 내보낼 수 있어요', 'Tap a name to remove it'],
    roster: ['참가자 {0} / {1}', 'Players {0} / {1}'],
    start: ['시작', 'Start'],
    endRound: ['문제 끝내기', 'End round'],
    nextRound: ['다음 문제', 'Next round'],
    closeClass: ['수업 끝내기', 'End class'],
    round: ['{0}번 문제', 'Round {0}'],
    lobby: ['대기실', 'Lobby'],
    solvedCount: ['정답 {0} / {1}', 'Solved {0} / {1}'],
    players: ['{0}명', '{0} players'],
    answer: ['정답', 'Answer'],
    scoreboard: ['누적 점수', 'Scoreboard'],
    noSolver: ['이번 문제는 아무도 맞히지 못했어요', 'Nobody solved this one'],
    tries: ['{0}번', '{0} tries'],
    sec: ['{0}초', '{0}s'],
    replayOf: ['{0}의 풀이', "{0}'s path"],
    confirmKick: ['"{0}" 을(를) 내보내려면 한 번 더 누르세요', 'Tap again to remove "{0}"'],
    confirmClose: ['수업을 끝내려면 한 번 더 누르세요 (점수는 다음 수업을 열 때까지 남아요)', 'Tap again to end this session (scores stay until the next one)'],
    linkShown: ['자동 복사가 안 돼요. 아래 링크를 직접 복사하세요.', 'Could not copy automatically. Copy the link below.'],
    enterName: ['이름(별명)을 적어 주세요', 'Type your name or nickname'],
    namePh: ['이름', 'Name'],
    enter: ['들어가기', 'Enter'],
    noClass: ['수업을 찾을 수 없어요. 코드를 확인해 주세요.', 'Class not found. Check the code.'],
    closed: ['수업이 끝났어요', 'This class has ended'],
    kicked: ['선생님이 내보냈어요', 'You were removed by the teacher'],
    full: ['정원이 찼어요 (50명)', 'The class is full (50)'],
    joining: ['들어가는 중…', 'Joining…'],
    waitStart: ['선생님이 시작하면 문제가 나와요', 'The puzzle starts when your teacher says go'],
    waitNext: ['다음 문제를 기다려요', 'Waiting for the next round'],
    ready: ['준비 완료!', 'Ready!'],
    myScore: ['내 점수 {0}', 'Score {0}'],
    guess: ['제출', 'Guess'],
    solvedRank: ['정답! {0}등', 'Correct! #{0}'],
    solvedSub: ['{0}번 만에 맞혔어요', 'Solved in {0}'],
    failed: ['아쉬워요! 기회를 다 썼어요', 'Out of tries'],
    roundOver: ['문제가 끝났어요', 'Round over'],
    answerWas: ['정답은 {0}', 'The answer was {0}'],
    dup: ['이미 낸 숫자예요', 'You already tried that'],
    final: ['최종 점수 {0}점', 'Final score {0}'],
    error: ['문제가 생겼어요. 새로고침해 주세요.', 'Something went wrong. Please reload.'],
};
const t = (k, ...a) => (TEXT[k] ? TEXT[k][KO ? 0 : 1] : k).replace(/\{(\d)\}/g, (_, i) => a[i]);
const $ = (id) => document.getElementById(id);
const show = (el, on) => el.classList.toggle('hidden', !on);
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; };

document.querySelectorAll('[data-t]').forEach((e) => { e.textContent = t(e.dataset.t); });
document.querySelectorAll('[data-ph]').forEach((e) => { e.placeholder = t(e.dataset.ph); });
document.title = t('title');

let uid = null;
let offset = 0;
const now = () => Date.now() + offset;
const TS = firebase.database.ServerValue.TIMESTAMP;

function toast(msg, ms) {
    const e = $('toast'); e.textContent = msg; show(e, true);
    clearTimeout(toast.h); toast.h = setTimeout(() => show(e, false), ms || 2200);
}
// 확인 창 대신 "한 번 더 누르기". 브라우저의 confirm/prompt/alert 는 앱 안 브라우저나
// 일부 환경에서 막혀 있어 쓰지 않는다.
const armed = {};
function twoTap(key, msg, fn) {
    if (armed[key] && Date.now() - armed[key] < 4000) { delete armed[key]; return fn(); }
    armed[key] = Date.now(); toast(msg, 4000);
}
function strikeBall(answer, guess) {
    let s = 0, b = 0;
    for (let i = 0; i < 3; i++) { if (guess[i] === answer[i]) s++; else if (answer.includes(guess[i])) b++; }
    return [s, b];
}
function fmt(s, b) { if (s === 3) return '3S'; if (!s && !b) return 'OUT'; return (s ? s + 'S' : '') + (s && b ? ' ' : '') + (b ? b + 'B' : ''); }
function randomSecret() {
    const d = '0123456789'.split('');
    for (let i = 9; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [d[i], d[j]] = [d[j], d[i]]; }
    return d.slice(0, 3).join('');
}

// ── 불꽃 효과 ──
function fireworks() {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const c = $('fx'), ctx = c.getContext('2d');
    const W = c.width = innerWidth, H = c.height = innerHeight;
    const colors = ['#ffd24a', '#ff6b6b', '#5cc8ff', '#8cf07f', '#f08cff', '#ff9a3c'];
    const bursts = [...Array(7)].map((_, i) => ({
        at: i * 280, x: W * (.15 + Math.random() * .7), y: H * (.12 + Math.random() * .35), col: colors[i % 6],
        sp: [...Array(64)].map(() => ({ a: Math.random() * 6.283, v: .45 + Math.random() * .55, r: 2 + Math.random() * 2.5 })),
    }));
    const t0 = performance.now(), R = Math.min(W, H) * .32;
    (function frame(tn) {
        const tt = tn - t0; ctx.clearRect(0, 0, W, H); ctx.globalCompositeOperation = 'lighter';
        for (const b of bursts) {
            const e = (tt - b.at) / 1000; if (e < 0 || e > 1.6) continue;
            ctx.fillStyle = b.col; ctx.globalAlpha = Math.max(0, 1 - e / 1.6);
            for (const s of b.sp) {
                const d = (1 - Math.exp(-3.2 * e)) * R * s.v;
                ctx.beginPath(); ctx.arc(b.x + Math.cos(s.a) * d, b.y + Math.sin(s.a) * d + 70 * e * e, s.r, 0, 6.283); ctx.fill();
            }
        }
        ctx.globalAlpha = 1;
        if (tt < 3800) requestAnimationFrame(frame); else ctx.clearRect(0, 0, W, H);
    })(t0);
}

// ── 카운트다운 (선생님·학생 공통) ──
let countdownTimer = null;
function runCountdown(startAt, onGo) {
    clearInterval(countdownTimer);
    const box = $('countdown'), num = box.querySelector('span');
    let fired = false;
    const tick = () => {
        const left = startAt - now();
        if (left > 0) { show(box, true); const n = String(Math.ceil(left / 1000)); if (num.textContent !== n) num.textContent = n; }
        else { show(box, false); clearInterval(countdownTimer); if (!fired) { fired = true; onGo && onGo(); } }
    };
    tick(); countdownTimer = setInterval(tick, 100);
}

// ══════════════════════════ 선생님 ══════════════════════════
const Teacher = {
    code: '', ref: null, meta: null, players: {}, admitted: {}, kicked: {}, scores: {},
    guesses: {}, results: {}, finish: {}, secret: '', roundRef: null, timer: null, ending: false, replayUid: null,

    rooms() { try { return JSON.parse(localStorage.getItem(ROOMS_KEY)) || {}; } catch (e) { return {}; } },
    remember(code, key) { const r = this.rooms(); r[code] = key; localStorage.setItem(ROOMS_KEY, JSON.stringify(r)); },
    randomString(n, chars) { const a = new Uint32Array(n); crypto.getRandomValues(a); return [...a].map((x) => chars[x % chars.length]).join(''); },
    teacherLink() { return location.origin + location.pathname + '?t=' + this.code + '.' + this.key; },

    // 새 교실 만들기: 코드와 열쇠를 정하고, 이 계정을 선생님으로 등록한다
    async create() {
        const title = $('titleInput').value.trim().slice(0, 20);
        for (let i = 0; i < 6; i++) {
            const code = this.randomString(5, CODE_CHARS);
            const key = this.randomString(28, 'abcdefghijkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789');
            try { await database.ref(`classOwners/${code}`).set({ [key]: true }); } catch (e) { continue; }   // 이미 있는 코드
            await database.ref(`classHosts/${code}/${uid}`).set(key);
            await database.ref(`classes/${code}/meta`).set({ title, createdAt: TS, state: 'idle', round: 0, session: 0 });
            this.remember(code, key);
            await this.attach(code, key);
            toast(t('created'), 7000);
            return;
        }
        toast(t('error'));
    },

    // 선생님용 링크나 저장된 열쇠로 교실 열기
    async attach(code, key) {
        try { await database.ref(`classHosts/${code}/${uid}`).set(key); }
        catch (e) { toast(t('badLink')); return; }
        this.remember(code, key);
        this.code = code; this.key = key; this.ref = database.ref(`classes/${code}`);
        history.replaceState(null, '', location.pathname);   // 주소창에 열쇠가 남지 않게
        show($('landing'), false); show($('teacher'), true);
        const url = location.origin + location.pathname + '?c=' + code;
        QR.draw($('qrBig'), url, 720); QR.draw($('qrSmall'), url, 220);
        $('codeBig').textContent = code; $('codeSmall').textContent = code;
        $('urlLine').textContent = url.replace(/^https?:\/\//, '');

        this.ref.child('players').on('value', (s) => { this.players = s.val() || {}; this.admit(); this.render(); });
        this.ref.child('admitted').on('value', (s) => { this.admitted = s.val() || {}; this.admit(); this.render(); });
        this.ref.child('kicked').on('value', (s) => { this.kicked = s.val() || {}; });
        this.ref.child('scores').on('value', (s) => { this.scores = s.val() || {}; this.render(); });
        this.ref.child('meta').on('value', (s) => this.onMeta(s.val()));

        $('btnOpenSession').onclick = () => this.openSession();
        $('btnStart').onclick = () => this.startRound();
        $('btnNext').onclick = () => this.startRound();
        $('btnEndRound').onclick = () => this.endRound();
        $('btnClose').onclick = () => twoTap('close', t('confirmClose'), () => this.ref.child('meta/state').set('idle'));
        $('btnCopyLink').onclick = async () => {
            try { await navigator.clipboard.writeText(this.teacherLink()); toast(t('copied')); }
            catch (e) { const b = $('linkBox'); b.value = this.teacherLink(); show(b, true); b.select(); toast(t('linkShown'), 4000); }
        };
        $('btnPrint').onclick = () => window.print();
        this.timer = setInterval(() => this.renderTimer(), 250);
    },

    // 새 수업: 이전 명단·점수·기록을 비우고 대기실을 연다 (코드와 QR 은 그대로)
    async openSession() {
        await database.ref(`classSecrets/${this.code}`).remove();
        await this.ref.update({
            players: null, admitted: null, kicked: null, scores: null, rounds: null,
            'meta/state': 'lobby', 'meta/round': 0, 'meta/roundKey': null, 'meta/startAt': null,
            'meta/session': (this.meta.session || 0) + 1, 'meta/openedAt': TS,
        });
    },

    // 정원까지 들어온 순서대로 승인
    // 한 번의 DB 변경이 명단·승인 목록에 따로따로 도착하므로, 잠깐 모았다가 한 번에 처리한다
    // (바로 처리하면 새 수업을 열 때 이전 학생이 다시 승인되는 일이 생긴다)
    admit() { clearTimeout(this.admitTimer); this.admitTimer = setTimeout(() => this.admitNow(), 60); },
    admitNow() {
        const ids = Object.keys(this.players).sort((a, b) => (this.players[a].joinedAt || 0) - (this.players[b].joinedAt || 0));
        let count = ids.filter((id) => this.admitted[id]).length;
        const up = {};
        for (const id of ids) {
            if (this.admitted[id] || this.kicked[id]) continue;
            if (count >= MAX_PLAYERS) break;
            up[`admitted/${id}`] = true; count++;
        }
        if (Object.keys(up).length) this.ref.update(up);
    },
    activeIds() { return Object.keys(this.admitted).filter((id) => this.players[id]); },

    async onMeta(meta) {
        if (!meta) return;
        const prevKey = this.meta && this.meta.roundKey;
        this.meta = meta;
        if (!meta.roundKey) { if (this.roundRef) this.roundRef.off(); this.roundRef = null; this.guesses = {}; this.results = {}; this.finish = {}; }
        if (meta.roundKey && meta.roundKey !== prevKey) {
            if (this.roundRef) this.roundRef.off();
            this.guesses = {}; this.results = {}; this.finish = {}; this.ending = false; this.replayUid = null;
            this.roundRef = this.ref.child(`rounds/${meta.roundKey}`);
            const sec = await database.ref(`classSecrets/${this.code}/rounds/${meta.roundKey}`).get();
            this.secret = sec.val() || '';
            this.roundRef.on('value', (s) => {
                const v = s.val() || {};
                this.guesses = v.guesses || {}; this.results = v.results || {}; this.finish = v.finish || {};
                this.judge(); this.render();
            });
            if (meta.state === 'playing') runCountdown(meta.startAt);
        }
        this.render();
    },

    async startRound() {
        if (!this.activeIds().length) return;
        const n = (this.meta.round || 0) + 1, rk = 'r' + n, secret = randomSecret();
        await database.ref(`classSecrets/${this.code}/rounds/${rk}`).set(secret);
        await this.ref.child('meta').update({ state: 'playing', round: n, roundKey: rk, startAt: now() + COUNTDOWN_MS });
    },

    // 학생이 낸 추측을 판정해 결과를 쓴다
    judge() {
        if (!this.meta || this.meta.state !== 'playing' || !this.secret) return;
        const up = {};
        for (const id of Object.keys(this.guesses)) {
            if (!this.admitted[id] || this.finish[id]) continue;
            const list = Object.entries(this.guesses[id]).map(([k, v]) => ({ k, ...v })).sort((a, b) => (a.t - b.t) || (a.k < b.k ? -1 : 1));
            const done = this.results[id] || {};
            for (let i = 0; i < list.length && i < MAX_ATTEMPTS; i++) {
                const e = list[i];
                const [s, b] = strikeBall(this.secret, String(e.g));
                if (!done[e.k]) up[`results/${id}/${e.k}`] = { g: e.g, s, b, i: i + 1 };
                if (s === 3) { up[`finish/${id}`] = { n: i + 1, t: e.t, ms: Math.max(0, e.t - this.meta.startAt) }; break; }
                if (i === MAX_ATTEMPTS - 1) up[`finish/${id}`] = { n: MAX_ATTEMPTS, t: e.t, failed: true };
            }
        }
        if (Object.keys(up).length) { this.roundRef.update(up); return; }
        // 모두 끝났으면 자동으로 판을 닫는다
        const ids = this.activeIds();
        if (ids.length && ids.every((id) => this.finish[id]) && !this.ending) {
            this.ending = true; setTimeout(() => this.endRound(), 1200);
        }
    },

    ranking() {
        return Object.entries(this.finish).filter(([, f]) => !f.failed).sort((a, b) => a[1].t - b[1].t).map(([id, f]) => ({ id, ...f }));
    },

    endRound() {
        if (!this.meta || this.meta.state !== 'playing') return;
        const up = { 'meta/state': 'result', [`rounds/${this.meta.roundKey}/answer`]: this.secret };
        this.ranking().forEach((r, i) => { up[`scores/${r.id}`] = (this.scores[r.id] || 0) + (POINTS[i] || 1); });
        this.ref.update(up);
    },

    name(id) { return (this.players[id] && this.players[id].name) || '?'; },

    renderTimer() {
        const m = this.meta; if (!m || m.state !== 'playing') return;
        const e = Math.max(0, now() - m.startAt) / 1000;
        $('tTimer').textContent = Math.floor(e / 60) + ':' + String(Math.floor(e % 60)).padStart(2, '0');
    },

    render() {
        const m = this.meta; if (!m) return;
        const ids = this.activeIds(), st = m.state;
        const waiting = st === 'idle' || st === 'lobby';
        show($('tLobby'), waiting); show($('tPlay'), st === 'playing'); show($('tResult'), st === 'result');
        show($('btnOpenSession'), st === 'idle'); show($('btnClose'), st !== 'idle');
        show($('btnCopyLink'), waiting); show($('btnPrint'), waiting);
        $('tName').textContent = m.title || ''; $('printName').textContent = m.title || '';
        show($('btnStart'), st === 'lobby'); show($('btnEndRound'), st === 'playing'); show($('btnNext'), st === 'result');
        show($('tTimer'), st === 'playing');
        $('btnStart').disabled = $('btnNext').disabled = !ids.length;
        $('tRound').textContent = st === 'idle' ? t('idleTitle') : st === 'lobby' ? t('lobby') : t('round', m.round);
        const rank = this.ranking();
        $('tCount').textContent = st === 'playing' ? t('solvedCount', rank.length, ids.length) : t('players', ids.length);
        show($('tCount'), st !== 'idle');

        if (st === 'idle') {
            $('rosterTitle').textContent = t('idleTitle'); $('rosterHint').textContent = t('idleHint'); $('roster').textContent = '';
        } else if (st === 'lobby') {
            $('rosterTitle').textContent = t('roster', ids.length, MAX_PLAYERS); $('rosterHint').textContent = t('kickHint');
            const box = $('roster'); box.textContent = '';
            ids.sort((a, b) => this.players[a].joinedAt - this.players[b].joinedAt).forEach((id) => {
                const c = el('span', 'chip', this.name(id));
                c.onclick = () => twoTap('kick' + id, t('confirmKick', this.name(id)), () => this.ref.update({ [`players/${id}`]: null, [`admitted/${id}`]: null, [`kicked/${id}`]: true }));
                box.appendChild(c);
            });
        } else if (st === 'playing') {
            const box = $('tiles'); box.textContent = '';
            const order = new Map(rank.map((r, i) => [r.id, i + 1]));
            ids.sort((a, b) => (order.get(a) || 99) - (order.get(b) || 99) || this.name(a).localeCompare(this.name(b))).forEach((id) => {
                const res = Object.values(this.results[id] || {}).sort((a, b) => a.i - b.i);
                const f = this.finish[id];
                const tile = el('div', 'tile' + (f ? (f.failed ? ' failed' : ' solved') : ''));
                tile.appendChild(el('div', 'nm', this.name(id)));
                const last = res[res.length - 1];
                const medal = ['🥇', '🥈', '🥉'][order.get(id) - 1];
                tile.appendChild(el('div', 'last', f && !f.failed ? (medal || '#' + order.get(id)) : last ? fmt(last.s, last.b) : ''));
                const dots = el('div', 'dots');
                for (let i = 0; i < MAX_ATTEMPTS; i++) dots.appendChild(el('i', i < res.length ? 'on' : ''));
                tile.appendChild(dots); box.appendChild(tile);
            });
        } else if (st === 'result') {
            $('resAnswer').textContent = this.secret;
            const pod = $('podium'); pod.textContent = '';
            if (!rank.length) pod.appendChild(el('p', 'sub', t('noSolver')));
            if (!this.replayUid && rank.length) this.replayUid = rank[0].id;
            rank.slice(0, 3).forEach((r, i) => {
                const p = el('div', 'pod' + (i === 0 ? ' first' : '') + (r.id === this.replayUid ? ' sel' : ''));
                p.appendChild(el('div', 'medal', ['🥇', '🥈', '🥉'][i]));
                p.appendChild(el('div', 'nm', this.name(r.id)));
                p.appendChild(el('div', 'dt', t('tries', r.n) + ' · ' + t('sec', (r.ms / 1000).toFixed(1))));
                p.onclick = () => { this.replayUid = r.id; this.render(); };
                pod.appendChild(p);
            });
            const rp = $('replay'); rp.textContent = '';
            if (this.replayUid) {
                rp.appendChild(el('h3', '', t('replayOf', this.name(this.replayUid))));
                const steps = el('div', 'steps');
                Object.values(this.results[this.replayUid] || {}).sort((a, b) => a.i - b.i).forEach((r) => {
                    const s = el('span', 'step mono', r.g); s.appendChild(el('b', '', fmt(r.s, r.b))); steps.appendChild(s);
                });
                rp.appendChild(steps);
            }
            const list = $('scoreList'); list.textContent = '';
            Object.entries(this.scores).filter(([id]) => this.players[id]).sort((a, b) => b[1] - a[1]).slice(0, 12).forEach(([id, pt], i) => {
                const li = el('li'); li.appendChild(el('span', 'rk', (i + 1) + '.')); li.appendChild(el('span', 'nm', this.name(id))); li.appendChild(el('span', 'pt', pt));
                list.appendChild(li);
            });
            if (this.shownResult !== m.roundKey) { this.shownResult = m.roundKey; if (rank.length) fireworks(); }
        }
    },
};

// ══════════════════════════ 학생 ══════════════════════════
const Student = {
    code: '', ref: null, meta: null, name: '', admitted: false, score: 0,
    input: '', excluded: new Set(), pending: [], results: [], finish: null, finishAll: {}, answer: '', roundRef: null, celebrated: '',

    async init(code) {
        this.code = code; this.ref = database.ref(`classes/${code}`);
        show($('landing'), false); show($('student'), true);
        const meta = (await this.ref.child('meta').get()).val();
        if (!meta) return this.stop(t('noClass'));
        this.session = meta.session || 0;
        if (meta.state === 'idle') {
            // 수업이 열리면(새 세션) 자동으로 다시 들어간다
            this.stop(t('notOpen'), t('notOpenSub'));
            this.ref.child('meta/session').on('value', (s) => { if ((s.val() || 0) !== this.session) location.reload(); });
            return;
        }
        const me = (await this.ref.child(`players/${uid}`).get()).val();
        if (me) { this.name = me.name; return this.listen(); }
        $('nameInput').value = localStorage.getItem(NAME_KEY) || '';
        $('btnJoin').onclick = () => this.join();
        $('nameInput').onkeydown = (e) => { if (e.key === 'Enter') this.join(); };
    },

    async join() {
        const name = $('nameInput').value.trim().slice(0, 10);
        if (!name) return;
        $('joinError').textContent = t('joining');
        try {
            await this.ref.child(`players/${uid}`).set({ name, joinedAt: TS });
            localStorage.setItem(NAME_KEY, name); this.name = name; this.listen();
        } catch (e) { $('joinError').textContent = t('kicked'); }
    },

    stop(msg, sub) {
        show($('sName'), false); show($('sPlay'), false); show($('sWait'), true);
        $('waitTitle').textContent = msg; $('waitSub').textContent = sub || (this.score ? t('final', this.score) : ''); $('waitMe').textContent = this.name || '';
        show($('countdown'), false); clearInterval(countdownTimer);
    },

    listen() {
        show($('sName'), false);
        this.buildPad();
        this.ref.child(`admitted/${uid}`).on('value', (s) => { this.admitted = s.val() === true; this.render(); });
        this.ref.child(`kicked/${uid}`).on('value', (s) => { if (s.val()) { this.dead = true; this.stop(t('kicked')); } });
        this.ref.child(`scores/${uid}`).on('value', (s) => { this.score = s.val() || 0; this.render(); });
        this.ref.child('meta').on('value', (s) => this.onMeta(s.val()));
        setTimeout(() => { if (!this.admitted && !this.dead) this.render(true); }, 4000);
    },

    onMeta(meta) {
        if (!meta) return;
        if ((meta.session || 0) !== this.session) return location.reload();   // 선생님이 새 수업을 열었다
        if (this.dead) return;
        if (meta.state === 'idle') { this.meta = meta; return this.stop(t('closed')); }
        const prevKey = this.meta && this.meta.roundKey;
        this.meta = meta;
        if (meta.roundKey && meta.roundKey !== prevKey) {
            if (this.roundRef) { this.roundRef.child(`results/${uid}`).off(); this.roundRef.child('finish').off(); this.roundRef.child('answer').off(); }
            this.input = ''; this.excluded = new Set(); this.pending = []; this.results = []; this.finish = null; this.finishAll = {}; this.answer = '';
            this.roundRef = this.ref.child(`rounds/${meta.roundKey}`);
            this.roundRef.child(`results/${uid}`).on('value', (s) => {
                this.results = Object.values(s.val() || {}).sort((a, b) => a.i - b.i);
                this.pending = this.pending.filter((g) => !this.results.some((r) => r.g === g));
                this.render();
            });
            this.roundRef.child('finish').on('value', (s) => { this.finishAll = s.val() || {}; this.finish = this.finishAll[uid] || null; this.render(); });
            this.roundRef.child('answer').on('value', (s) => { this.answer = s.val() || ''; this.render(); });
            if (meta.state === 'playing') runCountdown(meta.startAt, () => this.render());
        }
        this.render();
    },

    buildPad() {
        const keys = $('keys'); keys.textContent = '';
        const col = (d, cls) => {
            const c = el('div', 'kcol' + (cls || ''));
            const sw = el('div', 'sw'); sw.appendChild(el('i')); sw.dataset.d = d;
            sw.onclick = () => { this.excluded.has(d) ? this.excluded.delete(d) : this.excluded.add(d); this.render(); };
            const k = el('button', 'key', d); k.dataset.d = d;
            k.onclick = () => { if (this.canType() && this.input.length < 3 && !this.input.includes(d)) { this.input += d; this.render(); } };
            c.appendChild(sw); c.appendChild(k); return c;
        };
        // 1 2 3 0 / 4 5 6 [제출] / 7 8 9 [제출]
        ['1', '2', '3', '0', '4', '5', '6', '7', '8', '9'].forEach((d) => keys.appendChild(col(d)));
        const sub = el('button', 'key submit', t('guess')); sub.id = 'submit'; sub.onclick = () => this.submit();
        keys.appendChild(sub);
        $('del').onclick = () => { this.input = this.input.slice(0, -1); this.render(); };
    },

    used() { return this.results.length + this.pending.length; },
    canType() {
        const m = this.meta;
        return !!m && m.state === 'playing' && this.admitted && !this.finish && now() >= m.startAt && this.used() < MAX_ATTEMPTS;
    },

    submit() {
        if (!this.canType() || this.input.length !== 3) return;
        const g = this.input;
        if (this.pending.includes(g) || this.results.some((r) => r.g === g)) { toast(t('dup')); this.input = ''; return this.render(); }
        this.pending.push(g); this.input = ''; this.render();
        this.roundRef.child(`guesses/${uid}`).push({ g, t: TS }).catch(() => { this.pending = this.pending.filter((x) => x !== g); this.render(); });
    },

    render(lateCheck) {
        if (this.dead || !this.meta || this.meta.state === 'idle') return;
        const m = this.meta;
        if (!this.admitted) {
            show($('sPlay'), false); show($('sWait'), true);
            $('waitTitle').textContent = lateCheck ? t('full') : t('joining'); $('waitSub').textContent = ''; $('waitMe').textContent = this.name;
            return;
        }
        if (m.state === 'lobby') {
            show($('sPlay'), false); show($('sWait'), true);
            $('waitTitle').textContent = t('ready'); $('waitSub').textContent = t('waitStart'); $('waitMe').textContent = this.name;
            return;
        }
        show($('sWait'), false); show($('sPlay'), true);
        $('sRound').textContent = t('round', m.round);
        $('sStatus').textContent = this.name;
        $('sScore').textContent = t('myScore', this.score);
        $('tries').textContent = this.used() + '/' + MAX_ATTEMPTS;

        // 결과 배너
        const banner = $('sBanner'); let html = null, fail = false;
        if (this.finish && !this.finish.failed) {
            const rank = Object.values(this.finishAll).filter((f) => !f.failed && f.t < this.finish.t).length + 1;
            html = [t('solvedRank', rank), t('solvedSub', this.finish.n) + (m.state === 'result' ? ' · ' + t('waitNext') : '')];
            if (this.celebrated !== m.roundKey) { this.celebrated = m.roundKey; fireworks(); if (navigator.vibrate) navigator.vibrate([60, 40, 120]); }
        } else if (this.finish && this.finish.failed) {
            fail = true; html = [t('failed'), this.answer ? t('answerWas', this.answer) : ''];
        } else if (m.state === 'result') {
            fail = true; html = [t('roundOver'), (this.answer ? t('answerWas', this.answer) + ' · ' : '') + t('waitNext')];
        }
        show(banner, !!html); banner.classList.toggle('fail', fail);
        if (html) { banner.textContent = html[0]; banner.appendChild(el('small', '', html[1])); }

        // 기록
        const h = $('history'); h.textContent = '';
        const rows = this.results.map((r) => ({ g: r.g, text: fmt(r.s, r.b), s3: r.s === 3 })).concat(this.pending.map((g) => ({ g, text: '…' })));
        rows.forEach((r, i) => {
            const row = el('div', 'hrow'); row.appendChild(el('span', 'no', '#' + (i + 1))); row.appendChild(el('span', 'g mono', r.g));
            row.appendChild(el('span', 'r' + (r.s3 ? ' s3' : ''), r.text)); h.prepend(row);
        });

        // 키패드
        const can = this.canType();
        $('keys').classList.toggle('locked', !can);
        document.querySelectorAll('#keys .key[data-d]').forEach((k) => {
            const d = k.dataset.d; k.classList.toggle('used', this.input.includes(d)); k.classList.toggle('out', this.excluded.has(d) && !this.input.includes(d));
        });
        document.querySelectorAll('#keys .sw').forEach((s) => s.classList.toggle('on', this.excluded.has(s.dataset.d)));
        document.querySelectorAll('.slots i').forEach((s, i) => { s.textContent = this.input[i] || ''; s.classList.toggle('cur', can && i === this.input.length); });
        $('submit').disabled = !(can && this.input.length === 3);
    },
};

// ══════════════════════════ 시작 ══════════════════════════
(async function boot() {
    try {
        const user = await authReady; uid = user.uid;
        database.ref('.info/serverTimeOffset').on('value', (s) => { offset = s.val() || 0; });
        const code = (new URLSearchParams(location.search).get('c') || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
        if (code) return Student.init(code);

        // 선생님용 링크 (?t=코드.열쇠)
        const tk = new URLSearchParams(location.search).get('t') || '';
        if (tk.includes('.')) { const [c, k] = tk.split('.'); return Teacher.attach(c.toUpperCase(), k); }

        $('titleInput').placeholder = t('askTitle');
        $('btnOpen').onclick = () => Teacher.create();
        const go = () => { const c = $('codeInput').value.trim().toUpperCase(); if (c.length === 5) location.href = location.pathname + '?c=' + c; };
        $('btnGoJoin').onclick = go;
        $('codeInput').onkeydown = (e) => { if (e.key === 'Enter') go(); };

        // 이 브라우저에서 만들었거나 열었던 교실
        const box = $('myRooms');
        for (const [c, k] of Object.entries(Teacher.rooms())) {
            const meta = (await database.ref(`classes/${c}/meta`).get()).val();
            if (!meta) continue;
            const b = el('button', 'btn big', t('resume', (meta.title ? meta.title + ' ' : '') + c));
            b.onclick = () => Teacher.attach(c, k); box.appendChild(b);
        }
    } catch (e) { console.error(e); toast(t('error')); }
})();
