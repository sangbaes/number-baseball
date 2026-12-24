// 전용 키패드 (혼자하기·리그·멀티 공통) + 정답 불꽃놀이.
// iOS 앱과 같은 배열: 1 2 3 0 / 4 5 6 [제출] / 7 8 9 [제출], 숫자마다 "제외" 스위치.
//
// 기존 게임 코드는 그대로 둔다: 숨겨 둔 원래 입력칸(input)의 value 를 키패드가 채우고,
// 원래 제출 함수를 불러 준다. 입력칸이 disabled 면(상대 차례) 키패드도 잠긴다.
//
// 사용: <div class="kpad" data-input="입력칸 id" data-submit="제출 함수 이름"
//            data-btn="원래 제출 버튼 id" data-history="기록 목록 id"></div>

const keypads = [];

function buildKeypad(host) {
    const input = document.getElementById(host.dataset.input);
    const oldBtn = document.getElementById(host.dataset.btn);
    const history = document.getElementById(host.dataset.history);
    input.closest('.input-group').style.display = 'none';
    oldBtn.style.display = 'none';

    const mk = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
    const pad = { host, input, oldBtn, history, excluded: new Set(), hadHistory: false, keys: {}, sws: {} };

    const entry = mk('div', 'kentry');
    pad.slots = mk('div', 'kslots');
    for (let i = 0; i < 3; i++) pad.slots.appendChild(mk('i'));
    const del = mk('button', 'kdel', '⌫'); del.type = 'button'; del.setAttribute('aria-label', 'delete');
    del.onclick = () => { if (!input.disabled) { input.value = input.value.slice(0, -1); refreshKeypad(pad); } };
    entry.appendChild(mk('span', 'kside')); entry.appendChild(pad.slots); entry.appendChild(del);

    const keys = mk('div', 'kkeys');
    for (const d of ['1', '2', '3', '0', '4', '5', '6', '7', '8', '9']) {
        const col = mk('div', 'kcol');
        const sw = mk('div', 'ksw'); sw.appendChild(mk('i')); sw.setAttribute('role', 'switch');
        sw.onclick = () => { pad.excluded.has(d) ? pad.excluded.delete(d) : pad.excluded.add(d); refreshKeypad(pad); };
        const k = mk('button', 'kkey', d); k.type = 'button';
        k.onclick = () => typeDigit(pad, d);
        col.appendChild(sw); col.appendChild(k); keys.appendChild(col);
        pad.keys[d] = k; pad.sws[d] = sw;
    }
    pad.submit = mk('button', 'kkey ksubmit'); pad.submit.type = 'button';
    pad.submit.onclick = () => submitKeypad(pad);
    keys.appendChild(pad.submit);
    pad.keysBox = keys;

    host.appendChild(entry); host.appendChild(keys);
    keypads.push(pad);
    refreshKeypad(pad);
}

function typeDigit(pad, d) {
    const v = pad.input.value;
    if (pad.input.disabled || v.length >= 3 || v.includes(d)) return;
    pad.input.value = v + d;
    refreshKeypad(pad);
}

function submitKeypad(pad) {
    if (pad.input.disabled || pad.input.value.length !== 3) return;
    window[pad.host.dataset.submit]();
    refreshKeypad(pad);
}

function refreshKeypad(pad) {
    // 새 게임(기록이 비워짐)이면 제외 표시를 지운다
    const has = pad.history.children.length > 0;
    if (pad.hadHistory && !has) pad.excluded.clear();
    pad.hadHistory = has;

    const v = pad.input.value, locked = pad.input.disabled;
    [...pad.slots.children].forEach((s, i) => { s.textContent = v[i] || ''; s.className = (!locked && i === v.length) ? 'cur' : ''; });
    for (const d in pad.keys) {
        const out = pad.excluded.has(d);
        pad.keys[d].className = 'kkey' + (v.includes(d) ? ' used' : out ? ' out' : '');
        pad.sws[d].className = 'ksw' + (out ? ' on' : '');
        pad.sws[d].setAttribute('aria-checked', out);
    }
    pad.submit.textContent = pad.oldBtn.textContent;
    pad.submit.disabled = locked || v.length !== 3;
    pad.keysBox.classList.toggle('locked', locked);
}

function visibleKeypad() { return keypads.find((p) => p.host.offsetParent !== null); }

window.addEventListener('DOMContentLoaded', () => {
    document.querySelectorAll('.kpad').forEach(buildKeypad);
    // 게임 코드가 입력칸을 비우거나 잠그는 것을 따라간다
    setInterval(() => { const p = visibleKeypad(); if (p) refreshKeypad(p); }, 150);
    // 컴퓨터 키보드로도 입력
    document.addEventListener('keydown', (e) => {
        if (e.target.tagName === 'INPUT' || e.metaKey || e.ctrlKey || e.altKey) return;
        if (document.getElementById('resultModal').classList.contains('show')) return;
        const p = visibleKeypad(); if (!p) return;
        if (/^[0-9]$/.test(e.key)) typeDigit(p, e.key);
        else if (e.key === 'Backspace') { if (!p.input.disabled) { p.input.value = p.input.value.slice(0, -1); refreshKeypad(p); } }
        else if (e.key === 'Enter') submitKeypad(p);
        else return;
        e.preventDefault();
    });
});

// ── 정답 불꽃놀이 ──
function fireworks() {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const c = document.getElementById('fx'), ctx = c.getContext('2d');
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
