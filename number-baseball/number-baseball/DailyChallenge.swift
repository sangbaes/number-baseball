import SwiftUI
import Combine
import FirebaseAuth
import FirebaseDatabase

// MARK: - Rules

/// 오늘의 문제: 같은 날에는 모두가 같은 정답을 푼다 (기기의 현지 날짜 기준).
enum DailyChallenge {
  static let maxAttempts = 10

  static func dateKey(_ date: Date = Date()) -> String {
    let f = DateFormatter()
    f.calendar = Calendar(identifier: .gregorian)
    f.locale = Locale(identifier: "en_US_POSIX")
    f.dateFormat = "yyyy-MM-dd"
    return f.string(from: date)
  }

  /// 날짜에서 정답을 결정한다. 서버 없이도 모든 기기가 같은 값을 얻는다.
  static func secret(for dateKey: String) -> String {
    let hex = CryptoUtil.sha256Hex("number-baseball-daily:" + dateKey)
    let value = UInt64(hex.prefix(12), radix: 16) ?? 0
    return CandidatePool.all[Int(value % UInt64(CandidatePool.all.count))]
  }
}

// MARK: - Models

struct DailyGuess: Codable, Equatable, Identifiable {
  var id: String { guess }
  let guess: String
  let strike: Int
  let ball: Int
}

struct DailyState: Codable, Equatable {
  var dateKey: String
  var guesses: [DailyGuess] = []
  var excluded: String = ""

  var solved: Bool { guesses.last?.strike == 3 }
  var isFinished: Bool { solved || guesses.count >= DailyChallenge.maxAttempts }
}

struct DailyStats: Equatable {
  let players: Int
  let averageAttempts: Double?   // 맞힌 사람들의 평균
  let myRank: Int?               // 나보다 적은 횟수로 맞힌 사람 수 + 1
}

// MARK: - Store

@MainActor
final class DailyStore: ObservableObject {
  @Published private(set) var state: DailyState
  @Published private(set) var streak: Int = 0
  @Published private(set) var stats: DailyStats?

  private static let stateKey = "daily.state"
  private static let streakKey = "daily.streak"
  private static let lastSolvedKey = "daily.lastSolved"
  /// 실패는 시도 횟수 + 1로 기록한다.
  private static let failedMark = DailyChallenge.maxAttempts + 1

  private let defaults = UserDefaults.standard

  init() {
    state = DailyState(dateKey: DailyChallenge.dateKey())
    refreshIfNeeded()
  }

  /// 날짜가 바뀌었으면 새 문제로 넘어간다. 화면이 나타날 때마다 호출.
  func refreshIfNeeded() {
    let today = DailyChallenge.dateKey()
    if let data = defaults.data(forKey: Self.stateKey),
       let saved = try? JSONDecoder().decode(DailyState.self, from: data),
       saved.dateKey == today {
      if saved != state { state = saved }
    } else if state.dateKey != today {
      state = DailyState(dateKey: today)
      stats = nil
    }

    let lastSolved = defaults.string(forKey: Self.lastSolvedKey) ?? ""
    let yesterday = DailyChallenge.dateKey(Date().addingTimeInterval(-24 * 60 * 60))
    streak = (lastSolved == today || lastSolved == yesterday)
      ? defaults.integer(forKey: Self.streakKey)
      : 0
  }

  var excluded: Set<Character> {
    get { Set(state.excluded) }
    set {
      state.excluded = String(newValue.sorted())
      save()
    }
  }

  var secret: String { DailyChallenge.secret(for: state.dateKey) }

  func submit(_ guess: String) {
    guard !state.isFinished, BaseballLogic.validate3UniqueDigits(guess) else { return }
    guard !state.guesses.contains(where: { $0.guess == guess }) else { return }

    let (s, b) = BaseballLogic.strikeBall(secret: secret, guess: guess)
    state.guesses.append(DailyGuess(guess: guess, strike: s, ball: b))
    save()

    guard state.isFinished else { return }
    if state.solved { recordSolve() }
    uploadResult()
  }

  private func save() {
    if let data = try? JSONEncoder().encode(state) {
      defaults.set(data, forKey: Self.stateKey)
    }
  }

  private func recordSolve() {
    let today = state.dateKey
    let lastSolved = defaults.string(forKey: Self.lastSolvedKey) ?? ""
    guard lastSolved != today else { return }
    let yesterday = DailyChallenge.dateKey(Date().addingTimeInterval(-24 * 60 * 60))
    streak = (lastSolved == yesterday ? defaults.integer(forKey: Self.streakKey) : 0) + 1
    defaults.set(streak, forKey: Self.streakKey)
    defaults.set(today, forKey: Self.lastSolvedKey)
  }

  // MARK: Shared results (leaderboards/daily/{date}/{uid})

  private var myScore: Int {
    state.solved ? state.guesses.count : Self.failedMark
  }

  private func dayRef() -> DatabaseReference {
    Database.database().reference().child("leaderboards/daily").child(state.dateKey)
  }

  private func uploadResult() {
    guard let uid = Auth.auth().currentUser?.uid else { return }
    dayRef().child(uid).setValue([
      "attempts": myScore,
      "timestamp": ServerValue.timestamp(),
    ]) { [weak self] _, _ in
      Task { @MainActor in self?.fetchStats() }
    }
  }

  private var didRetryUpload = false

  private func retryUploadOnce() {
    guard !didRetryUpload else { return }
    didRetryUpload = true
    uploadResult()
  }

  /// 오늘 끝낸 사람들의 기록을 읽어 요약한다. 읽기에 실패하면 통계를 숨긴다.
  func fetchStats() {
    guard state.isFinished else { return }
    let key = state.dateKey
    let mine = myScore
    dayRef().observeSingleEvent(of: .value, with: { [weak self] snap in
      // 내 기록이 서버에 없으면(오프라인 등으로 올리지 못한 경우) 한 번 다시 올린다.
      if let uid = Auth.auth().currentUser?.uid, !snap.hasChild(uid) {
        Task { @MainActor in self?.retryUploadOnce() }
        return
      }
      var scores: [Int] = []
      for child in snap.children {
        guard let c = child as? DataSnapshot,
              let dict = c.value as? [String: Any],
              let attempts = dict["attempts"] as? Int else { continue }
        scores.append(attempts)
      }
      Task { @MainActor in
        guard let self, self.state.dateKey == key, !scores.isEmpty else { return }
        let solved = scores.filter { $0 <= DailyChallenge.maxAttempts }
        self.stats = DailyStats(
          players: scores.count,
          averageAttempts: solved.isEmpty
            ? nil
            : Double(solved.reduce(0, +)) / Double(solved.count),
          myRank: mine <= DailyChallenge.maxAttempts
            ? scores.filter { $0 < mine }.count + 1
            : nil
        )
      }
    }, withCancel: { _ in })
  }

  // MARK: Share

  /// 숫자를 드러내지 않고 결과만 보여주는 공유용 문구.
  func shareText(title: String) -> String {
    let score = state.solved ? "\(state.guesses.count)" : "X"
    let rows = state.guesses.map { g in
      String(repeating: "🟢", count: g.strike)
        + String(repeating: "🟡", count: g.ball)
        + String(repeating: "⚪", count: 3 - g.strike - g.ball)
    }
    return ([title, "\(score)/\(DailyChallenge.maxAttempts)"] + rows + [AppConfig.appStoreURL])
      .joined(separator: "\n")
  }
}

// MARK: - View

struct DailyChallengeView: View {
  @EnvironmentObject var loc: LocalizationManager
  @ObservedObject var store: DailyStore
  @State private var guess = ""

  private var state: DailyState { store.state }

  @State private var celebration = 0

  var body: some View {
    VStack(spacing: 0) {
      if state.isFinished {
        resultCard
      }

      if state.guesses.isEmpty {
        Spacer()
        Text(loc.t("daily.emptyHint", DailyChallenge.maxAttempts))
          .font(.subheadline)
          .foregroundStyle(.tertiary)
          .multilineTextAlignment(.center)
          .padding(.horizontal, 32)
        Spacer()
      } else {
        List {
          ForEach(Array(state.guesses.enumerated().reversed()), id: \.element.id) { idx, item in
            HStack(spacing: 12) {
              Text("#\(idx + 1)")
                .font(.system(size: 12, design: .rounded))
                .foregroundStyle(.tertiary)
                .frame(width: 28, alignment: .trailing)
              Text(item.guess)
                .font(.system(size: 20, weight: .bold, design: .rounded))
                .monospacedDigit()
              Spacer()
              Text(NumberBaseballLogic.formatResult(strike: item.strike, ball: item.ball))
                .font(.system(size: 15, weight: .semibold, design: .rounded))
                .padding(.horizontal, 10)
                .padding(.vertical, 4)
                .background(badgeColor(item))
                .clipShape(RoundedRectangle(cornerRadius: 8))
            }
            .listRowInsets(EdgeInsets(top: 4, leading: 12, bottom: 4, trailing: 12))
            .listRowBackground(Color.clear)
          }
        }
        .listStyle(.plain)
      }

      if !state.isFinished {
        GuessKeypad(
          guess: $guess,
          excluded: Binding(get: { store.excluded }, set: { store.excluded = $0 }),
          status: "\(state.guesses.count)/\(DailyChallenge.maxAttempts)",
          submitTitle: loc.t("solo.guess"),
          excludeLabel: { loc.t("keypad.exclude", $0) },
          deleteLabel: loc.t("keypad.delete"),
          onSubmit: {
            store.submit(guess)
            if store.state.solved { celebration += 1 }
            GameAnalytics.guessSubmitted(attempt: state.guesses.count)
            guess = ""
          }
        )
      }
    }
    .boardBackground()
    .fireworks(trigger: celebration)
    .navigationTitle(loc.t("menu.daily"))
    .navigationBarTitleDisplayMode(.inline)
    .onAppear {
      store.refreshIfNeeded()
      store.fetchStats()
      GameAnalytics.screenView("daily_challenge")
    }
  }

  private var resultCard: some View {
    VStack(spacing: 10) {
      Text(state.solved ? loc.t("daily.solvedTitle") : loc.t("daily.failedTitle"))
        .font(.system(size: 24, weight: .bold, design: .rounded))

      HStack(spacing: 8) {
        Text(state.solved
             ? loc.t("menu.daily.solved", state.guesses.count)
             : loc.t("daily.answer", store.secret))
        if store.streak > 0 {
          Text("·")
          Text(loc.t("daily.streak", store.streak))
        }
      }
      .font(.system(size: 15, weight: .medium))
      .foregroundStyle(.secondary)

      if let stats = store.stats {
        VStack(spacing: 2) {
          if let avg = stats.averageAttempts {
            Text(loc.t("daily.stats", stats.players, String(format: "%.1f", avg)))
          }
          if let rank = stats.myRank {
            Text(loc.t("daily.rank", rank, stats.players))
          }
        }
        .font(.system(size: 13))
        .foregroundStyle(.secondary)
      }

      ShareLink(item: store.shareText(title: loc.t("daily.share", state.dateKey))) {
        Label(loc.t("share.resultButton"), systemImage: "square.and.arrow.up")
          .font(.system(size: 15, weight: .semibold))
          .frame(maxWidth: .infinity)
          .padding(.vertical, 10)
      }
      .buttonStyle(.borderedProminent)

      Text(loc.t("daily.comeBack"))
        .font(.system(size: 12))
        .foregroundStyle(.tertiary)
    }
    .padding(16)
    .frame(maxWidth: .infinity)
    .background(
      RoundedRectangle(cornerRadius: 16, style: .continuous)
        .fill(Color(.secondarySystemBackground))
    )
    .padding(.horizontal, 16)
    .padding(.vertical, 12)
  }

  private func badgeColor(_ g: DailyGuess) -> Color {
    if g.strike == 3 { return .green.opacity(0.2) }
    if g.strike > 0 { return .orange.opacity(0.15) }
    if g.ball > 0 { return .blue.opacity(0.1) }
    return .gray.opacity(0.1)
  }
}
