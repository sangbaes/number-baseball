import SwiftUI
import Combine
import FirebaseAuth
import FirebaseDatabase

@MainActor
final class LeaderboardService: ObservableObject {

    @Published var soloEntries: [SoloLeaderboardEntry] = []
    @Published var leagueEntries: [LeagueLeaderboardEntry] = []
    @Published var isLoading = false

    /// Solo mode: only record scores with attempts <= this threshold
    static let soloExcellentThreshold = 7

    private let db = Database.database().reference()

    // MARK: - 주간 리셋
    // 새 앱은 leaderboards/v2/{solo|league}/{주}/{uid} 에 기록한다. 주가 바뀌면 경로가 바뀌어 저절로 새 보드가 된다.
    // 예전 앱은 leaderboards/solo, leaderboards/league 를 계속 쓰며, 새 앱은 그 경로를 읽지도 쓰지도 않는다.

    private static let weekSeconds: TimeInterval = 7 * 24 * 3600
    /// 1970-01-05(월) 00:00 UTC. 모든 기기가 같은 순간(월요일 00:00 UTC = 한국 09:00)에 넘어간다.
    private static let firstMonday: TimeInterval = 4 * 24 * 3600

    private static func weekIndex(_ date: Date) -> Int {
        Int(floor((date.timeIntervalSince1970 - firstMonday) / weekSeconds))
    }

    static func weekKey(_ date: Date = Date()) -> String { "w\(weekIndex(date))" }

    /// 이번 주 보드가 초기화되는 시각
    static func nextReset(_ date: Date = Date()) -> Date {
        Date(timeIntervalSince1970: firstMonday + Double(weekIndex(date) + 1) * weekSeconds)
    }

    private var soloRef: DatabaseReference { db.child("leaderboards/v2/solo/\(Self.weekKey())") }
    private var leagueRef: DatabaseReference { db.child("leaderboards/v2/league/\(Self.weekKey())") }

    // MARK: - Solo Leaderboard

    /// Submit a solo score to Firebase (only if attempts <= threshold).
    func submitSoloScore(attempts: Int, displayName: String) {
        guard attempts >= 1, attempts <= Self.soloExcellentThreshold else { return }
        guard let uid = Auth.auth().currentUser?.uid else { return }

        let name = displayName.isEmpty ? "Anonymous" : String(displayName.prefix(30))
        let entry: [String: Any] = [
            "uid": uid,
            "displayName": name,
            "attempts": attempts,
            "timestamp": ServerValue.timestamp(),
        ]

        // 사용자당 한 줄: 이번 주 최고 기록보다 좋을 때만 바꾼다 (DB 규칙도 같은 조건을 검사한다).
        let ref = soloRef.child(uid)
        ref.observeSingleEvent(of: .value) { snap in
            if let best = (snap.value as? [String: Any])?["attempts"] as? Int, best <= attempts { return }
            ref.setValue(entry) { error, _ in
                if let error {
                    print("[LeaderboardService] submitSoloScore failed: \(error)")
                }
            }
        }
    }

    /// Fetch top solo scores (fewest attempts first).
    func fetchSoloLeaderboard(limit: Int = 50) {
        isLoading = true
        soloRef
            .queryOrdered(byChild: "attempts")
            .queryLimited(toFirst: UInt(limit))
            .observeSingleEvent(of: .value) { [weak self] snap in
                Task { @MainActor in
                    guard let self else { return }
                    var entries: [SoloLeaderboardEntry] = []

                    for child in snap.children {
                        guard let childSnap = child as? DataSnapshot,
                              let dict = childSnap.value as? [String: Any],
                              let uid = dict["uid"] as? String,
                              let name = dict["displayName"] as? String,
                              let attempts = dict["attempts"] as? Int,
                              let ts = dict["timestamp"] as? Int64
                        else { continue }

                        entries.append(SoloLeaderboardEntry(
                            id: childSnap.key,
                            uid: uid,
                            displayName: name,
                            attempts: attempts,
                            timestamp: ts
                        ))
                    }

                    // 같은 횟수면 먼저 기록한 사람이 위
                    entries.sort { ($0.attempts, $0.timestamp) < ($1.attempts, $1.timestamp) }
                    self.soloEntries = entries
                    self.isLoading = false
                }
            } withCancel: { [weak self] error in
                print("[LeaderboardService] fetch failed: \(error)")
                Task { @MainActor in self?.isLoading = false }
            }
    }

    // MARK: - League Leaderboard

    /// Update league leaderboard entry after winning a CPU league match.
    func updateLeagueEntry(level: Int, displayName: String) {
        guard let uid = Auth.auth().currentUser?.uid else { return }
        let name = displayName.isEmpty ? "Anonymous" : String(displayName.prefix(30))
        let ref = leagueRef.child(uid)

        ref.observeSingleEvent(of: .value) { snap in
            var currentHighest = 0
            var currentWins = 0
            var existingFirstWinAt: Any?

            if let dict = snap.value as? [String: Any] {
                currentHighest = dict["highestLevel"] as? Int ?? 0
                currentWins = dict["totalWins"] as? Int ?? 0
                existingFirstWinAt = dict["firstWinAt"]
            }

            let newHighest = max(currentHighest, level)
            let newWins = currentWins + 1

            var updates: [String: Any] = [
                "displayName": name,
                "highestLevel": newHighest,
                "totalWins": newWins,
                "updatedAt": ServerValue.timestamp(),
            ]

            // firstWinAt: set only once on the very first league win
            if existingFirstWinAt == nil {
                updates["firstWinAt"] = ServerValue.timestamp()
            }

            // lastWinAt: update whenever a new highest level is reached
            if level >= currentHighest {
                updates["lastWinAt"] = ServerValue.timestamp()
            }

            ref.updateChildValues(updates) { error, _ in
                if let error {
                    print("[LeaderboardService] updateLeagueEntry failed: \(error)")
                }
            }
        }
    }

    /// Fetch league leaderboard (highest level first, then most wins).
    func fetchLeagueLeaderboard(limit: Int = 50) {
        isLoading = true
        leagueRef
            .queryOrdered(byChild: "highestLevel")
            .queryLimited(toLast: UInt(limit))
            .observeSingleEvent(of: .value) { [weak self] snap in
                Task { @MainActor in
                    guard let self else { return }
                    var entries: [LeagueLeaderboardEntry] = []

                    for child in snap.children {
                        guard let childSnap = child as? DataSnapshot,
                              let dict = childSnap.value as? [String: Any],
                              let name = dict["displayName"] as? String,
                              let highest = dict["highestLevel"] as? Int,
                              let wins = dict["totalWins"] as? Int
                        else { continue }

                        let ts = dict["updatedAt"] as? Int64 ?? 0
                        let firstWin = dict["firstWinAt"] as? Int64
                        let lastWin = dict["lastWinAt"] as? Int64

                        entries.append(LeagueLeaderboardEntry(
                            uid: childSnap.key,
                            displayName: name,
                            highestLevel: highest,
                            totalWins: wins,
                            firstWinAt: firstWin,
                            lastWinAt: lastWin,
                            updatedAt: ts
                        ))
                    }

                    // Reverse: Firebase limitToLast gives ascending, we want descending
                    // Sort by highestLevel desc, then totalWins desc
                    entries.sort { a, b in
                        if a.highestLevel != b.highestLevel {
                            return a.highestLevel > b.highestLevel
                        }
                        return a.totalWins > b.totalWins
                    }

                    self.leagueEntries = entries
                    self.isLoading = false
                }
            } withCancel: { [weak self] error in
                print("[LeaderboardService] fetch failed: \(error)")
                Task { @MainActor in self?.isLoading = false }
            }
    }
}
