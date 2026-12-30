import SwiftUI

struct SoloGameView: View {
    @EnvironmentObject var loc: LocalizationManager
    @EnvironmentObject var leaderboard: LeaderboardService
    @State private var answer: String = NumberBaseballLogic.generateAnswer()
    @State private var guessInput: String = ""
    @State private var attempts: Int = 0
    @State private var history: [GuessRecord] = []
    @State private var showResultModal: Bool = false
    @State private var resultTitle: String = ""
    @State private var resultDetail: String = ""
    @State private var resultEmoji: String = "🎉"
    @State private var resultShareText: String = ""
    @State private var alertMessage: String?
    @State private var answerRevealed = false
    @State private var celebration = 0
    @State private var resultPending = false
    @State private var excludedDigits: Set<Character> = []
    @Environment(\.dismiss) private var dismiss
    @State private var shouldDismissView = false

    // Leaderboard name prompt
    @State private var showNamePrompt = false
    @State private var resultAfterNamePrompt = false
    @State private var nameInput: String = ""
    @State private var pendingLeaderboardAttempts: Int = 0

    private let maxAttempts = 30

    var body: some View {
        VStack(spacing: 0) {
            if history.isEmpty {
                Spacer()
                Text(loc.t("solo.emptyHint"))
                    .foregroundStyle(.tertiary)
                    .font(.subheadline)
                Spacer()
            } else {
                List {
                    ForEach(Array(history.enumerated()), id: \.element.id) { idx, item in
                        HStack(spacing: 12) {
                            Text("#\(history.count - idx)")
                                .font(.system(size: 12, design: .rounded))
                                .foregroundStyle(.tertiary)
                                .frame(width: 28, alignment: .trailing)

                            Text(item.guess)
                                .font(.system(size: 20, weight: .bold, design: .rounded))
                                .monospacedDigit()

                            Spacer()

                            Text(item.resultText)
                                .font(.system(size: 15, weight: .semibold, design: .rounded))
                                .padding(.horizontal, 10)
                                .padding(.vertical, 4)
                                .background(resultBackground(item.resultText))
                                .clipShape(RoundedRectangle(cornerRadius: 8))
                        }
                        .listRowInsets(EdgeInsets(top: 4, leading: 12, bottom: 4, trailing: 12))
                        .listRowBackground(Color.clear)
                    }
                }
                .listStyle(.plain)
            }

            GuessKeypad(
                guess: $guessInput,
                excluded: $excludedDigits,
                status: "\(attempts)/\(maxAttempts)",
                submitTitle: loc.t("solo.guess"),
                isEnabled: attempts < maxAttempts && !resultPending,
                excludeLabel: { loc.t("keypad.exclude", $0) },
                deleteLabel: loc.t("keypad.delete"),
                onSubmit: submitGuess
            )
        }
        .boardBackground()
        .fireworks(trigger: celebration)
        .navigationTitle(loc.t("solo.title"))
        .navigationBarTitleDisplayMode(.inline)
        .toolbar {
            ToolbarItem(placement: .topBarTrailing) {
                Menu {
                    Button(loc.t("solo.newGame")) { newGame() }
                    Button(loc.t("solo.showAnswer")) { answerRevealed = true; alertMessage = loc.t("solo.answer", answer) }
                } label: {
                    Image(systemName: "ellipsis.circle")
                }
            }
        }
        .alert(loc.t("solo.alert"), isPresented: Binding(
            get: { alertMessage != nil },
            set: { if !$0 { alertMessage = nil } }
        )) {
            Button(loc.t("common.ok"), role: .cancel) {}
        } message: {
            Text(alertMessage ?? "")
        }
        .sheet(isPresented: $showResultModal, onDismiss: {
            if shouldDismissView {
                shouldDismissView = false
                dismiss()
            }
        }) {
            ResultSheet(
                loc: loc,
                emoji: resultEmoji,
                title: resultTitle,
                detail: resultDetail,
                shareText: resultShareText,
                onNewGame: { newGame(); showResultModal = false },
                onClose: { shouldDismissView = true; showResultModal = false }
            )
            .presentationDetents([.medium])
        }
        .alert(loc.t("leaderboard.namePrompt"), isPresented: $showNamePrompt) {
            TextField(loc.t("leaderboard.namePlaceholder"), text: $nameInput)
            Button(loc.t("common.ok")) {
                let name = nameInput.trimmingCharacters(in: .whitespaces)
                guard !name.isEmpty else { return }
                UserDefaults.standard.set(name, forKey: "playerName")
                leaderboard.submitSoloScore(attempts: pendingLeaderboardAttempts, displayName: name)
            }
            Button(loc.t("common.close"), role: .cancel) {}
        } message: {
            Text(loc.t("leaderboard.nameMessage"))
        }
        .onChange(of: showNamePrompt) { shown in
            if !shown, resultAfterNamePrompt {
                resultAfterNamePrompt = false
                showResultModal = true
            }
        }
        .onAppear {
            GameAnalytics.screenView("solo_game")
            GameAnalytics.soloGameStarted()
        }
    }

    private func resultBackground(_ text: String) -> Color {
        if text.contains("3S") { return .green.opacity(0.2) }
        if text.contains("S")  { return .orange.opacity(0.15) }
        if text.contains("B")  { return .blue.opacity(0.1) }
        return .gray.opacity(0.1)
    }

    private func submitGuess() {
        guard attempts < maxAttempts else { return }

        do {
            let guess = try NumberBaseballLogic.validateGuess(guessInput, loc: loc)
            attempts += 1

            let (s, b) = NumberBaseballLogic.strikeBall(answer: answer, guess: guess)
            let text = NumberBaseballLogic.formatResult(strike: s, ball: b)

            history.insert(GuessRecord(guess: guess, resultText: text), at: 0)
            guessInput = ""

            GameAnalytics.guessSubmitted(attempt: attempts)

            if s == 3 {
                resultEmoji = "🎉"
                resultTitle = loc.t("solo.winTitle")
                resultDetail = loc.t("solo.winDetail", attempts, answer)
                resultShareText = "\(loc.t("share.soloWin", attempts))\n\(AppConfig.appStoreURL)"
                GameAnalytics.soloGameWon(attempts: attempts)
                // Submit to leaderboard if excellent score
                // 정답 보기를 쓴 판은 리더보드에 올리지 않는다
                var needsName = false
                if !answerRevealed, attempts <= LeaderboardService.soloExcellentThreshold {
                    let savedName = UserDefaults.standard.string(forKey: "playerName") ?? ""
                    if savedName.isEmpty {
                        pendingLeaderboardAttempts = attempts
                        nameInput = ""
                        needsName = true
                    } else {
                        leaderboard.submitSoloScore(attempts: attempts, displayName: savedName)
                    }
                }

                if answerRevealed {
                    showResultModal = true
                } else {
                    // 불꽃놀이를 먼저 보여 주고 결과 창을 띄운다.
                    // 이름을 물어야 하면 이름 창을 먼저 띄우고, 그 창이 닫힌 뒤 결과 창을 띄운다
                    // (둘을 겹쳐 띄우면 결과 창이 이름 창을 닫아 버린다).
                    celebration += 1
                    resultPending = true
                    DispatchQueue.main.asyncAfter(deadline: .now() + 1.5) {
                        resultPending = false
                        if needsName {
                            resultAfterNamePrompt = true
                            showNamePrompt = true
                        } else {
                            showResultModal = true
                        }
                    }
                }
            } else if attempts >= maxAttempts {
                resultEmoji = "😢"
                resultTitle = loc.t("solo.loseTitle")
                resultDetail = loc.t("solo.loseDetail", maxAttempts, answer)
                resultShareText = "\(loc.t("share.soloLose", maxAttempts))\n\(AppConfig.appStoreURL)"
                showResultModal = true
                GameAnalytics.soloGameLost()
            }
        } catch {
            alertMessage = error.localizedDescription
            guessInput = ""
        }
    }

    private func newGame() {
        answer = NumberBaseballLogic.generateAnswer()
        guessInput = ""
        attempts = 0
        history.removeAll()
        excludedDigits = []
        answerRevealed = false
    }
}

private struct ResultSheet: View {
    let loc: LocalizationManager
    let emoji: String
    let title: String
    let detail: String
    let shareText: String
    let onNewGame: () -> Void
    let onClose: () -> Void

    var body: some View {
        VStack(spacing: 14) {
            Text(emoji).font(.system(size: 64))
            Text(title).font(.title.bold())
            Text(detail)
                .multilineTextAlignment(.center)
                .foregroundStyle(.secondary)
                .padding(.horizontal)

            // 결과 공유 버튼
            if !shareText.isEmpty {
                ShareLink(item: shareText) {
                    Label(loc.t("share.resultButton"), systemImage: "square.and.arrow.up")
                        .font(.system(size: 14, weight: .semibold))
                        .frame(maxWidth: .infinity)
                        .padding(.vertical, 10)
                        .background(Color.accentColor.opacity(0.1))
                        .clipShape(RoundedRectangle(cornerRadius: 10))
                        .overlay(
                            RoundedRectangle(cornerRadius: 10)
                                .stroke(Color.accentColor.opacity(0.25), lineWidth: 1)
                        )
                        .foregroundStyle(Color.accentColor)
                }
                .padding(.horizontal)
            }

            HStack {
                Button(loc.t("solo.newGame")) { onNewGame() }
                    .buttonStyle(.borderedProminent)
                Button(loc.t("common.close")) { onClose() }
                    .buttonStyle(.bordered)
            }
            .padding(.top, 2)
        }
        .padding()
    }
}
