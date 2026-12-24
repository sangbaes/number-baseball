// 작은 QR 코드 생성기 (바이트 모드, 오류 정정 M, 버전 1~10 = 최대 213바이트).
// 외부 라이브러리 없이 교실 모드의 접속 QR 을 그리기 위한 것.
// 사용: const m = QR.matrix('https://...'); QR.draw(canvas, 'https://...');
const QR = (() => {
    // 버전별 [블록당 EC 코드워드 수, [블록 수, 블록당 데이터 코드워드 수] ...] (레벨 M)
    const BLOCKS = [null,
        [10, [1, 16]], [16, [1, 28]], [26, [1, 44]], [18, [2, 32]], [24, [2, 43]],
        [16, [4, 27]], [18, [4, 31]], [22, [2, 38], [2, 39]], [22, [3, 36], [2, 37]], [26, [4, 43], [1, 44]],
    ];
    const ALIGN = [null, [], [6, 18], [6, 22], [6, 26], [6, 30], [6, 34], [6, 22, 38], [6, 24, 42], [6, 26, 46], [6, 28, 50]];

    // GF(256) 표
    const EXP = new Uint8Array(512), LOG = new Uint8Array(256);
    for (let i = 0, x = 1; i < 255; i++) { EXP[i] = x; LOG[x] = i; x <<= 1; if (x & 256) x ^= 0x11d; }
    for (let i = 255; i < 512; i++) EXP[i] = EXP[i - 255];
    const mul = (a, b) => (a && b) ? EXP[LOG[a] + LOG[b]] : 0;

    function ecc(data, n) {
        let gen = [1];
        for (let i = 0; i < n; i++) {
            const next = new Array(gen.length + 1).fill(0);
            for (let j = 0; j < gen.length; j++) { next[j] ^= gen[j]; next[j + 1] ^= mul(gen[j], EXP[i]); }
            gen = next;
        }
        const rem = new Array(n).fill(0);
        for (const d of data) {
            const f = d ^ rem.shift(); rem.push(0);
            for (let j = 0; j < n; j++) rem[j] ^= mul(gen[j + 1], f);
        }
        return rem;
    }

    function dataCapacity(v) { return BLOCKS[v].slice(1).reduce((s, [c, d]) => s + c * d, 0); }

    function encode(text) {
        const bytes = Array.from(new TextEncoder().encode(text));
        let v = 1;
        for (; v <= 10; v++) if (bytes.length + (v < 10 ? 2 : 3) <= dataCapacity(v)) break;
        if (v > 10) throw new Error('QR: text too long');
        const cap = dataCapacity(v), bits = [];
        const put = (val, len) => { for (let i = len - 1; i >= 0; i--) bits.push((val >> i) & 1); };
        put(4, 4); put(bytes.length, v < 10 ? 8 : 16);
        bytes.forEach(b => put(b, 8));
        put(0, Math.min(4, cap * 8 - bits.length));
        while (bits.length % 8) bits.push(0);
        const cw = [];
        for (let i = 0; i < bits.length; i += 8) cw.push(parseInt(bits.slice(i, i + 8).join(''), 2));
        for (let i = 0; cw.length < cap; i++) cw.push(i % 2 ? 0x11 : 0xec);

        // 블록으로 나누고 EC 를 붙여 교차 배치
        const [ecLen, ...groups] = BLOCKS[v];
        const dBlocks = [], eBlocks = [];
        let p = 0;
        for (const [count, len] of groups) for (let i = 0; i < count; i++) {
            const d = cw.slice(p, p + len); p += len;
            dBlocks.push(d); eBlocks.push(ecc(d, ecLen));
        }
        const out = [];
        const maxD = Math.max(...dBlocks.map(b => b.length));
        for (let i = 0; i < maxD; i++) for (const b of dBlocks) if (i < b.length) out.push(b[i]);
        for (let i = 0; i < ecLen; i++) for (const b of eBlocks) out.push(b[i]);
        return { v, codewords: out };
    }

    const MASKS = [
        (r, c) => (r + c) % 2 === 0, (r, c) => r % 2 === 0, (r, c) => c % 3 === 0, (r, c) => (r + c) % 3 === 0,
        (r, c) => (Math.floor(r / 2) + Math.floor(c / 3)) % 2 === 0, (r, c) => (r * c) % 2 + (r * c) % 3 === 0,
        (r, c) => ((r * c) % 2 + (r * c) % 3) % 2 === 0, (r, c) => ((r + c) % 2 + (r * c) % 3) % 2 === 0,
    ];

    function build(v, codewords, mask) {
        const n = v * 4 + 17;
        const m = Array.from({ length: n }, () => new Array(n).fill(0));
        const fn = Array.from({ length: n }, () => new Array(n).fill(false));
        const set = (r, c, val) => { m[r][c] = val ? 1 : 0; fn[r][c] = true; };

        const finder = (r0, c0) => {
            for (let r = -1; r <= 7; r++) for (let c = -1; c <= 7; c++) {
                const rr = r0 + r, cc = c0 + c;
                if (rr < 0 || cc < 0 || rr >= n || cc >= n) continue;
                const on = r >= 0 && r <= 6 && c >= 0 && c <= 6 &&
                    (r === 0 || r === 6 || c === 0 || c === 6 || (r >= 2 && r <= 4 && c >= 2 && c <= 4));
                set(rr, cc, on);
            }
        };
        finder(0, 0); finder(0, n - 7); finder(n - 7, 0);
        for (let i = 8; i < n - 8; i++) { set(6, i, i % 2 === 0); set(i, 6, i % 2 === 0); }
        const al = ALIGN[v];
        for (const r of al) for (const c of al) {
            if ((r === 6 && c === 6) || (r === 6 && c === n - 7) || (r === n - 7 && c === 6)) continue;
            for (let dr = -2; dr <= 2; dr++) for (let dc = -2; dc <= 2; dc++)
                set(r + dr, c + dc, Math.max(Math.abs(dr), Math.abs(dc)) !== 1);
        }
        set(n - 8, 8, 1); // 항상 검은 점

        // 형식 정보 자리 예약 (나중에 채움)
        for (let i = 0; i < 9; i++) { if (!fn[8][i]) set(8, i, 0); if (!fn[i][8]) set(i, 8, 0); }
        for (let i = 0; i < 8; i++) { set(8, n - 1 - i, 0); if (i < 7) set(n - 1 - i, 8, 0); }

        // 버전 정보 (버전 7 이상)
        if (v >= 7) {
            let rem = v;
            for (let i = 0; i < 12; i++) rem = (rem << 1) ^ ((rem >> 11) * 0x1f25);
            const info = (v << 12) | rem;
            for (let i = 0; i < 18; i++) {
                const bit = (info >> i) & 1, a = n - 11 + (i % 3), b = Math.floor(i / 3);
                set(a, b, bit); set(b, a, bit);
            }
        }

        // 데이터 배치 (오른쪽 아래에서 지그재그) + 마스크
        let idx = 0, up = true;
        const total = codewords.length * 8;
        for (let col = n - 1; col > 0; col -= 2) {
            if (col === 6) col = 5;
            for (let k = 0; k < n; k++) {
                const r = up ? n - 1 - k : k;
                for (let j = 0; j < 2; j++) {
                    const c = col - j;
                    if (fn[r][c]) continue;
                    let bit = 0;
                    if (idx < total) bit = (codewords[idx >> 3] >> (7 - (idx & 7))) & 1;
                    idx++;
                    m[r][c] = bit ^ (MASKS[mask](r, c) ? 1 : 0);
                }
            }
            up = !up;
        }

        // 형식 정보 (레벨 M = 00)
        const fdata = mask;
        let rem = fdata;
        for (let i = 0; i < 10; i++) rem = (rem << 1) ^ ((rem >> 9) * 0x537);
        const fbits = ((fdata << 10) | rem) ^ 0x5412;
        const fb = i => (fbits >> i) & 1;
        for (let i = 0; i <= 5; i++) m[i][8] = fb(i);
        m[7][8] = fb(6); m[8][8] = fb(7); m[8][7] = fb(8);
        for (let i = 9; i < 15; i++) m[8][14 - i] = fb(i);
        for (let i = 0; i < 8; i++) m[8][n - 1 - i] = fb(i);
        for (let i = 8; i < 15; i++) m[n - 15 + i][8] = fb(i);
        return m;
    }

    function penalty(m) {
        const n = m.length; let score = 0;
        const line = (get) => {
            for (let a = 0; a < n; a++) {
                let run = 1;
                for (let b = 1; b < n; b++) {
                    if (get(a, b) === get(a, b - 1)) { run++; if (run === 5) score += 3; else if (run > 5) score++; }
                    else run = 1;
                }
                for (let b = 0; b + 10 < n; b++) {
                    const s = []; for (let k = 0; k < 11; k++) s.push(get(a, b + k));
                    const t = s.join('');
                    if (t === '10111010000' || t === '00001011101') score += 40;
                }
            }
        };
        line((a, b) => m[a][b]); line((a, b) => m[b][a]);
        for (let r = 0; r < n - 1; r++) for (let c = 0; c < n - 1; c++)
            if (m[r][c] === m[r][c + 1] && m[r][c] === m[r + 1][c] && m[r][c] === m[r + 1][c + 1]) score += 3;
        let dark = 0; for (const row of m) for (const x of row) dark += x;
        score += Math.floor(Math.abs(dark * 20 - n * n * 10) / (n * n)) * 10;
        return score;
    }

    function matrix(text, forceMask) {
        const { v, codewords } = encode(text);
        if (forceMask !== undefined) return build(v, codewords, forceMask);
        let best = null, bestScore = Infinity;
        for (let k = 0; k < 8; k++) {
            const m = build(v, codewords, k), s = penalty(m);
            if (s < bestScore) { bestScore = s; best = m; }
        }
        return best;
    }

    function draw(canvas, text, px) {
        const m = matrix(text), n = m.length, quiet = 4;
        const size = px || canvas.width || 600;
        const cell = Math.floor(size / (n + quiet * 2));
        canvas.width = canvas.height = cell * (n + quiet * 2);
        const ctx = canvas.getContext('2d');
        ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.fillStyle = '#000';
        for (let r = 0; r < n; r++) for (let c = 0; c < n; c++)
            if (m[r][c]) ctx.fillRect((c + quiet) * cell, (r + quiet) * cell, cell, cell);
    }

    return { matrix, draw };
})();

if (typeof module !== 'undefined') module.exports = QR;
