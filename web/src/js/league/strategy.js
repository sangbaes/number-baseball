// CPU strategies — ports of CPUStrategy.swift.
// Pure logic, no DOM, no Firebase. Exposes globals:
//   LEAGUE_LEVEL_CONFIGS, makeCPUStrategy(level)
//
// A strategy is a function `(history, opponentGuesses) -> guess` where
//   history = [{ guess: "123", strike: 1, ball: 2 }, ...]   (CPU's own guesses + results)
//   opponentGuesses = ["456", ...]   (numbers the user threw; results are hidden,
//                                     exactly what the user sees of the CPU)
// Each call returns the next 3-digit guess as a string.

// 720 = 10 * 9 * 8 permutations of distinct digits.
const ALL_CANDIDATES = (() => {
    const out = [];
    for (let a = 0; a < 10; a++) {
        for (let b = 0; b < 10; b++) {
            if (b === a) continue;
            for (let c = 0; c < 10; c++) {
                if (c === a || c === b) continue;
                out.push(`${a}${b}${c}`);
            }
        }
    }
    return out;
})();

function _strikeBall(secret, guess) {
    let s = 0, b = 0;
    for (let i = 0; i < 3; i++) {
        if (guess[i] === secret[i]) s++;
        else if (secret.includes(guess[i])) b++;
    }
    return { s, b };
}

function _filterConsistent(candidates, guess, strike, ball) {
    return candidates.filter(c => {
        const { s, b } = _strikeBall(c, guess);
        return s === strike && b === ball;
    });
}

function _shuffle(arr) {
    const out = arr.slice();
    for (let i = out.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [out[i], out[j]] = [out[j], out[i]];
    }
    return out;
}

function _consistentWith(history) {
    let pool = ALL_CANDIDATES;
    for (const h of history) {
        pool = _filterConsistent(pool, h.guess, h.strike, h.ball);
    }
    return pool;
}

// ---------- Strategies ----------

function randomStrategy(_history) {
    return ALL_CANDIDATES[Math.floor(Math.random() * ALL_CANDIDATES.length)];
}

function eliminationStrategy(history) {
    const pool = _consistentWith(history);
    if (pool.length === 0) return randomStrategy(history);
    return pool[Math.floor(Math.random() * pool.length)];
}

function entropyStrategy(history) {
    const pool = _consistentWith(history);
    if (pool.length === 0) return randomStrategy(history);
    if (pool.length <= 2) return pool[Math.floor(Math.random() * pool.length)];

    const poolSet = new Set(pool);

    // Evaluate all remaining candidates + up to 100 sampled outsiders.
    let guessesToEval = pool.slice();
    const others = ALL_CANDIDATES.filter(c => !poolSet.has(c));
    if (others.length > 100) {
        guessesToEval = guessesToEval.concat(_shuffle(others).slice(0, 100));
    } else {
        guessesToEval = guessesToEval.concat(others);
    }

    let bestGuess = null;
    let bestEntropy = -1;
    let bestIsCandidate = false;

    for (const g of guessesToEval) {
        const counter = new Map();
        for (const c of pool) {
            const { s, b } = _strikeBall(c, g);
            const key = s * 10 + b;
            counter.set(key, (counter.get(key) || 0) + 1);
        }
        const total = pool.length;
        let entropy = 0;
        for (const count of counter.values()) {
            if (count > 0) {
                const p = count / total;
                entropy -= p * Math.log2(p);
            }
        }
        const isCandidate = poolSet.has(g);
        if (entropy > bestEntropy || (entropy === bestEntropy && isCandidate && !bestIsCandidate)) {
            bestEntropy = entropy;
            bestGuess = g;
            bestIsCandidate = isCandidate;
        }
    }

    return bestGuess || pool[0];
}

function minimaxStrategy(history) {
    const pool = _consistentWith(history);
    if (pool.length === 0) return randomStrategy(history);
    if (pool.length <= 2) return pool[0];

    const poolSet = new Set(pool);
    let bestGuess = null;
    let bestWorst = Infinity;
    let bestIsCandidate = false;

    for (const g of ALL_CANDIDATES) {
        const counter = new Map();
        for (const c of pool) {
            const { s, b } = _strikeBall(c, g);
            const key = s * 10 + b;
            counter.set(key, (counter.get(key) || 0) + 1);
        }
        let worst = 0;
        for (const count of counter.values()) {
            if (count > worst) worst = count;
        }
        const isCandidate = poolSet.has(g);
        if (worst < bestWorst || (worst === bestWorst && isCandidate && !bestIsCandidate)) {
            bestWorst = worst;
            bestGuess = g;
            bestIsCandidate = isCandidate;
        }
    }

    return bestGuess || pool[0];
}

// ---------- Reading strategy (port of ReadingStrategy in CPUStrategy.swift) ----------
// Infers the secret from the opponent's guesses alone (their results are hidden).
// Assumption: the opponent mostly throws numbers consistent with what they know.
// If the secret were c, their results are determined, so hypotheses c under which
// their later guesses "make sense" get more weight.

const _INDEX = new Map(ALL_CANDIDATES.map((c, i) => [c, i]));
const _N = ALL_CANDIDATES.length;
// _CODE[a * _N + b] = strike * 4 + ball
const _CODE = (() => {
    const t = new Uint8Array(_N * _N);
    for (let a = 0; a < _N; a++) {
        for (let b = 0; b < _N; b++) {
            const { s, b: ball } = _strikeBall(ALL_CANDIDATES[a], ALL_CANDIDATES[b]);
            t[a * _N + b] = s * 4 + ball;
        }
    }
    return t;
})();

const _SLIP_RATE = 0.2;        // chance the opponent throws an inconsistent number
const _SHOOT_THRESHOLD = 0.5;  // go for the win once one candidate is this likely

function _posterior(cands, opp, readStrength) {
    let weights = new Array(cands.length).fill(1);
    if (readStrength > 0 && opp.length >= 2) {
        // Track, per hypothesis, the set the opponent would still consider possible.
        // Hypotheses producing the same result sequence share one group.
        let groupOf = new Array(cands.length).fill(0);
        let groups = [Array.from({ length: _N }, (_, i) => i)];
        opp.forEach((g, k) => {
            if (k > 0) {
                const like = groups.map(m =>
                    (1 - _SLIP_RATE) * (m.includes(g) ? 1 / m.length : 0) + _SLIP_RATE / _N);
                for (let i = 0; i < cands.length; i++) weights[i] *= like[groupOf[i]];
            }
            const nextGroups = [];
            const nextId = new Map();
            for (let i = 0; i < cands.length; i++) {
                const code = _CODE[cands[i] * _N + g];
                const key = groupOf[i] * 16 + code;
                let id = nextId.get(key);
                if (id === undefined) {
                    id = nextGroups.length;
                    nextId.set(key, id);
                    nextGroups.push(groups[groupOf[i]].filter(x => _CODE[x * _N + g] === code));
                }
                groupOf[i] = id;
            }
            groups = nextGroups;
        });
        if (readStrength < 1) weights = weights.map(w => Math.pow(w, readStrength));
    }
    const total = weights.reduce((a, b) => a + b, 0);
    return weights.map(w => w / total);
}

function makeReadingStrategy(readStrength) {
    return (history, opponentGuesses = []) => {
        const alive = new Array(_N).fill(true);
        for (const h of history) {
            const g = _INDEX.get(h.guess);
            const code = h.strike * 4 + h.ball;
            for (let c = 0; c < _N; c++) {
                if (alive[c] && _CODE[c * _N + g] !== code) alive[c] = false;
            }
        }
        // The game is still going, so nothing the opponent threw is the answer.
        const opp = opponentGuesses.map(g => _INDEX.get(g)).filter(i => i !== undefined);
        for (const g of opp) alive[g] = false;

        const cands = [];
        let others = [];
        for (let c = 0; c < _N; c++) (alive[c] ? cands : others).push(c);
        if (cands.length === 0) return randomStrategy();

        const weights = _posterior(cands, opp, readStrength);
        let maxW = -1, best = cands[0];
        weights.forEach((w, i) => { if (w > maxW) { maxW = w; best = cands[i]; } });

        if (cands.length <= 2 || maxW >= _SHOOT_THRESHOLD) return ALL_CANDIDATES[best];
        // With almost no clues, every opening guess is equivalent.
        if (history.length === 0 && opp.length <= 1) {
            return ALL_CANDIDATES[cands[Math.floor(Math.random() * cands.length)]];
        }

        if (others.length > 100) others = _shuffle(others).slice(0, 100);
        const toEval = cands.concat(others);
        const buckets = new Float64Array(16);
        let bestGuess = best, bestScore = -1;
        for (let i = 0; i < toEval.length; i++) {
            const g = toEval[i];
            buckets.fill(0);
            for (let j = 0; j < cands.length; j++) buckets[_CODE[cands[j] * _N + g]] += weights[j];
            let score = 0;
            for (const p of buckets) if (p > 0) score -= p * Math.log2(p);
            // Equal information → prefer the likelier answer.
            if (i < cands.length) score += weights[i] * 1e-3;
            if (score > bestScore) { bestScore = score; bestGuess = g; }
        }
        return ALL_CANDIDATES[bestGuess];
    };
}

function _withNoise(strategy, errorRate) {
    return (history, opponentGuesses) => {
        if (Math.random() < errorRate) {
            return randomStrategy(history);
        }
        return strategy(history, opponentGuesses);
    };
}

// ---------- Level configs ----------
// Mirrors CPUPlayer.levelConfigs but with shorter web-tuned delays.

const LEAGUE_LEVEL_CONFIGS = {
    1: { strategy: 'random',      errorRate: 0.0,  delayMs: 800, name: 'Beginner',     emoji: '🥉', cpuName: 'CPU-Beginner' },
    2: { strategy: 'elimination', errorRate: 0.4,  delayMs: 700, name: 'Intermediate', emoji: '🥈', cpuName: 'CPU-Intermediate' },
    3: { strategy: 'elimination', errorRate: 0.0,  delayMs: 600, name: 'Advanced',     emoji: '🥇', cpuName: 'CPU-Advanced' },
    4: { strategy: 'entropy',     errorRate: 0.0,  delayMs: 500, name: 'Expert',       emoji: '💎', cpuName: 'CPU-Expert' },
    // Level 5 reads the user's guesses (numbers only — results stay hidden for both sides).
    5: { strategy: 'reading',     errorRate: 0.15, delayMs: 450, name: 'Master',       emoji: '👑', cpuName: 'CPU-Master', readStrength: 0.15 },
};

function makeCPUStrategy(level) {
    const cfg = LEAGUE_LEVEL_CONFIGS[level] || LEAGUE_LEVEL_CONFIGS[1];
    let base;
    switch (cfg.strategy) {
        case 'elimination': base = eliminationStrategy; break;
        case 'entropy':     base = entropyStrategy; break;
        case 'minimax':     base = minimaxStrategy; break;
        case 'reading':     base = makeReadingStrategy(cfg.readStrength ?? 1); break;
        default:            base = randomStrategy;
    }
    return cfg.errorRate > 0 ? _withNoise(base, cfg.errorRate) : base;
}
