import Foundation

// MARK: - Candidate Pool

enum CandidatePool {
  /// All 720 valid 3-digit permutations of digits 0-9 with no repeats.
  static let all: [String] = {
    var results: [String] = []
    results.reserveCapacity(720)
    for a in 0...9 {
      for b in 0...9 where b != a {
        for c in 0...9 where c != a && c != b {
          results.append("\(a)\(b)\(c)")
        }
      }
    }
    return results
  }()

  /// Flat digit table (3 bytes per candidate) for fast strike/ball codes.
  static let digits: [UInt8] = all.flatMap { $0.utf8.map { $0 - 48 } }

  static let index: [String: Int] = Dictionary(
    uniqueKeysWithValues: all.enumerated().map { ($1, $0) }
  )

  /// Strike/ball between two candidates (by index), encoded as strike * 4 + ball.
  static func code(_ a: Int, _ b: Int) -> Int {
    var strike = 0
    var common = 0
    for i in 0..<3 {
      let x = digits[a * 3 + i]
      if x == digits[b * 3 + i] { strike += 1 }
      for j in 0..<3 where x == digits[b * 3 + j] { common += 1 }
    }
    return strike * 4 + (common - strike)
  }

  /// Filter candidates that would produce the given (strike, ball) against `guess`.
  static func filter(_ candidates: [String], guess: String, strike: Int, ball: Int) -> [String] {
    candidates.filter { candidate in
      let (s, b) = BaseballLogic.strikeBall(secret: candidate, guess: guess)
      return s == strike && b == ball
    }
  }
}

// MARK: - Guess History Record

struct CPUGuessResult {
  let guess: String
  let strike: Int
  let ball: Int
}

// MARK: - Strategy Protocol

/// `history` = 자기 추측과 그 결과. `opponentGuesses` = 상대가 던진 숫자(결과는 모름).
/// 사람 플레이어가 화면에서 보는 것과 똑같은 정보만 받는다.
protocol CPUStrategyProtocol {
  var name: String { get }
  mutating func reset()
  mutating func nextGuess(history: [CPUGuessResult], opponentGuesses: [String]) -> String
}

// MARK: - Random Strategy

struct RandomStrategy: CPUStrategyProtocol {
  var name: String { "Random" }
  func reset() {}
  func nextGuess(history: [CPUGuessResult], opponentGuesses: [String]) -> String {
    CandidatePool.all.randomElement()!
  }
}

// MARK: - Elimination Strategy

struct EliminationStrategy: CPUStrategyProtocol {
  var name: String { "Elimination" }
  mutating func reset() {}

  func nextGuess(history: [CPUGuessResult], opponentGuesses: [String]) -> String {
    var candidates = CandidatePool.all
    for gr in history {
      candidates = CandidatePool.filter(candidates, guess: gr.guess, strike: gr.strike, ball: gr.ball)
    }
    if candidates.isEmpty {
      return CandidatePool.all.randomElement()!
    }
    return candidates.randomElement()!
  }
}

// MARK: - Entropy Strategy

struct EntropyStrategy: CPUStrategyProtocol {
  var name: String { "Entropy" }
  mutating func reset() {}

  func nextGuess(history: [CPUGuessResult], opponentGuesses: [String]) -> String {
    var candidates = CandidatePool.all
    for gr in history {
      candidates = CandidatePool.filter(candidates, guess: gr.guess, strike: gr.strike, ball: gr.ball)
    }

    if candidates.isEmpty { return CandidatePool.all.randomElement()! }
    if candidates.count <= 2 { return candidates.randomElement()! }

    let candidateSet = Set(candidates)

    // Evaluate all remaining candidates + sample of others
    var guessesToEval = candidates
    let others = CandidatePool.all.filter { !candidateSet.contains($0) }
    if others.count > 100 {
      guessesToEval.append(contentsOf: others.shuffled().prefix(100))
    } else {
      guessesToEval.append(contentsOf: others)
    }

    var bestGuess: String?
    var bestEntropy: Double = -1.0
    var bestIsCandidate = false

    for guess in guessesToEval {
      let entropy = Self.computeEntropy(guess: guess, candidates: candidates)
      let isCandidate = candidateSet.contains(guess)
      if entropy > bestEntropy || (entropy == bestEntropy && isCandidate && !bestIsCandidate) {
        bestEntropy = entropy
        bestGuess = guess
        bestIsCandidate = isCandidate
      }
    }

    return bestGuess ?? candidates.randomElement()!
  }

  private static func computeEntropy(guess: String, candidates: [String]) -> Double {
    var counter: [Int: Int] = [:]  // encoded (s*10+b) -> count
    for candidate in candidates {
      let (s, b) = BaseballLogic.strikeBall(secret: candidate, guess: guess)
      let key = s * 10 + b
      counter[key, default: 0] += 1
    }
    let total = Double(candidates.count)
    var entropy = 0.0
    for count in counter.values where count > 0 {
      let p = Double(count) / total
      entropy -= p * log2(p)
    }
    return entropy
  }
}

// MARK: - Minimax Strategy

struct MinimaxStrategy: CPUStrategyProtocol {
  var name: String { "Minimax" }
  mutating func reset() {}

  func nextGuess(history: [CPUGuessResult], opponentGuesses: [String]) -> String {
    var candidates = CandidatePool.all
    for gr in history {
      candidates = CandidatePool.filter(candidates, guess: gr.guess, strike: gr.strike, ball: gr.ball)
    }

    if candidates.isEmpty { return CandidatePool.all.randomElement()! }
    if candidates.count <= 2 { return candidates.first! }

    let candidateSet = Set(candidates)

    // Evaluate ALL 720 possible guesses — not just remaining candidates
    var bestGuess: String?
    var bestWorstCase = Int.max
    var bestIsCandidate = false

    for guess in CandidatePool.all {
      let worstCase = Self.computeWorstCase(guess: guess, candidates: candidates)
      let isCandidate = candidateSet.contains(guess)

      if worstCase < bestWorstCase ||
         (worstCase == bestWorstCase && isCandidate && !bestIsCandidate) {
        bestWorstCase = worstCase
        bestGuess = guess
        bestIsCandidate = isCandidate
      }
    }

    return bestGuess ?? candidates.first!
  }

  private static func computeWorstCase(guess: String, candidates: [String]) -> Int {
    var counter: [Int: Int] = [:]
    for candidate in candidates {
      let (s, b) = BaseballLogic.strikeBall(secret: candidate, guess: guess)
      let key = s * 10 + b
      counter[key, default: 0] += 1
    }
    return counter.values.max() ?? 0
  }
}

// MARK: - Reading Strategy

/// 상대의 추측 숫자만 보고(결과는 모름) 정답을 역추론하는 전략.
///
/// 가정: 상대는 대체로 "자기가 아는 결과와 모순되지 않는 수"를 던진다.
/// 정답이 c라면 상대가 받았을 결과가 정해지므로, 상대의 다음 추측이 그 결과와
/// 맞아떨어지는 c일수록 가능성이 높다. 이렇게 얻은 가중치로 엔트로피를 최대화한다.
struct ReadingStrategy: CPUStrategyProtocol {
  /// 0 = 상대 추측 무시, 1 = 추론을 전부 반영
  let readStrength: Double
  /// 상대가 모순되는 수(실수·블러핑)를 던질 확률 가정
  private static let slipRate = 0.2
  /// 한 후보의 확률이 이 값을 넘으면 정보 수집 대신 바로 승부
  private static let shootThreshold = 0.5

  var name: String { "Reading(\(readStrength))" }
  mutating func reset() {}

  func nextGuess(history: [CPUGuessResult], opponentGuesses: [String]) -> String {
    let all = CandidatePool.all
    let n = all.count

    var alive = [Bool](repeating: true, count: n)
    for gr in history {
      guard let g = CandidatePool.index[gr.guess] else { continue }
      let code = gr.strike * 4 + gr.ball
      for c in 0..<n where alive[c] && CandidatePool.code(c, g) != code {
        alive[c] = false
      }
    }
    // 게임이 계속되고 있으니 상대가 던진 수는 정답이 아니다.
    let opp = opponentGuesses.compactMap { CandidatePool.index[$0] }
    for g in opp { alive[g] = false }

    let cands = (0..<n).filter { alive[$0] }
    if cands.isEmpty { return all.randomElement()! }

    let weights = posterior(candidates: cands, opponent: opp)
    let maxW = weights.max() ?? 0
    let best = cands[weights.firstIndex(of: maxW) ?? 0]

    if cands.count <= 2 || maxW >= Self.shootThreshold { return all[best] }
    // 단서가 거의 없는 첫 수는 무엇을 던져도 같다.
    if history.isEmpty && opp.count <= 1 { return all[cands.randomElement()!] }

    var others = (0..<n).filter { !alive[$0] }
    if others.count > 100 { others = Array(others.shuffled().prefix(100)) }

    var bestGuess = best
    var bestScore = -1.0
    var buckets = [Double](repeating: 0, count: 16)
    for (i, g) in (cands + others).enumerated() {
      for k in 0..<16 { buckets[k] = 0 }
      for (j, c) in cands.enumerated() {
        buckets[CandidatePool.code(c, g)] += weights[j]
      }
      var score = 0.0
      for p in buckets where p > 0 { score -= p * log2(p) }
      // 정보량이 같으면 정답일 가능성이 높은 수를 우선
      if i < cands.count { score += weights[i] * 1e-3 }
      if score > bestScore {
        bestScore = score
        bestGuess = g
      }
    }
    return all[bestGuess]
  }

  /// 각 후보가 정답일 확률 (합 = 1).
  private func posterior(candidates: [Int], opponent: [Int]) -> [Double] {
    let n = CandidatePool.all.count
    var weights = [Double](repeating: 1.0, count: candidates.count)
    guard readStrength > 0, opponent.count >= 2 else {
      return weights.map { $0 / Double(candidates.count) }
    }

    // 정답 가설마다 "상대가 지금 정답 후보로 보고 있을 집합"을 추적한다.
    // 같은 결과열을 만드는 가설끼리는 집합이 같으므로 그룹으로 묶는다.
    var groupOf = [Int](repeating: 0, count: candidates.count)
    var groups: [[Int]] = [Array(0..<n)]

    for (k, g) in opponent.enumerated() {
      if k > 0 {
        let likelihood = groups.map { members -> Double in
          let consistent = members.contains(g)
          return (1 - Self.slipRate) * (consistent ? 1.0 / Double(members.count) : 0)
            + Self.slipRate / Double(n)
        }
        for i in candidates.indices { weights[i] *= likelihood[groupOf[i]] }
      }

      var nextGroups: [[Int]] = []
      var nextId: [Int: Int] = [:]
      for (i, c) in candidates.enumerated() {
        let code = CandidatePool.code(c, g)
        let key = groupOf[i] * 16 + code
        if let id = nextId[key] {
          groupOf[i] = id
        } else {
          nextId[key] = nextGroups.count
          nextGroups.append(groups[groupOf[i]].filter { CandidatePool.code($0, g) == code })
          groupOf[i] = nextGroups.count - 1
        }
      }
      groups = nextGroups
    }

    if readStrength < 1 { weights = weights.map { pow($0, readStrength) } }
    let total = weights.reduce(0, +)
    return weights.map { $0 / total }
  }
}

// MARK: - Noisy Strategy Wrapper

struct NoisyStrategy: CPUStrategyProtocol {
  private var inner: CPUStrategyProtocol
  private let errorRate: Double

  var name: String { "\(inner.name) (noise=\(Int(errorRate * 100))%)" }

  init(inner: CPUStrategyProtocol, errorRate: Double) {
    self.inner = inner
    self.errorRate = max(0.0, min(1.0, errorRate))
  }

  mutating func reset() { inner.reset() }

  mutating func nextGuess(history: [CPUGuessResult], opponentGuesses: [String]) -> String {
    if Double.random(in: 0..<1) < errorRate {
      return CandidatePool.all.randomElement()!
    }
    return inner.nextGuess(history: history, opponentGuesses: opponentGuesses)
  }
}
