import SwiftUI
import UIKit

// MARK: - 정답 축하 불꽃놀이

/// 화면 위쪽에서 몇 발 터지고 사라지는 불꽃. 터치를 가로채지 않는다.
/// 사용: `.fireworks(trigger: celebration)` — `celebration` 값을 바꿀 때마다 한 번 재생.
struct FireworksView: View {
  static let duration: Double = 3.6

  private struct Spark {
    let angle: Double
    let speed: Double
    let size: Double
  }

  private struct Burst {
    let start: Double      // 발사 시각(초)
    let x: Double          // 0~1
    let y: Double          // 0~1 (터지는 높이)
    let color: Color
    let sparks: [Spark]
  }

  private static let palette: [Color] = [
    Color(red: 1.0, green: 0.82, blue: 0.25),
    Color(red: 1.0, green: 0.36, blue: 0.36),
    Color(red: 0.35, green: 0.8, blue: 1.0),
    Color(red: 0.55, green: 0.95, blue: 0.5),
    Color(red: 0.95, green: 0.5, blue: 1.0),
    Color(red: 1.0, green: 0.6, blue: 0.2),
  ]

  private static let rise: Double = 0.45   // 올라가는 시간
  private static let life: Double = 1.5    // 터진 뒤 사라지기까지

  @Environment(\.colorScheme) private var scheme
  private let startDate = Date()
  private let bursts: [Burst]

  init() {
    var rng = SystemRandomNumberGenerator()
    let colors = Self.palette.shuffled(using: &rng)
    bursts = (0..<7).map { i in
      Burst(
        start: Double(i) * 0.28 + Double.random(in: 0...0.12, using: &rng),
        x: Double.random(in: 0.14...0.86, using: &rng),
        y: Double.random(in: 0.12...0.46, using: &rng),
        color: colors[i % colors.count],
        sparks: (0..<72).map { _ in
          Spark(
            angle: Double.random(in: 0..<(2 * .pi), using: &rng),
            speed: Double.random(in: 0.45...1.0, using: &rng),
            size: Double.random(in: 3.6...6.4, using: &rng)
          )
        }
      )
    }
  }

  var body: some View {
    TimelineView(.animation) { timeline in
      Canvas { ctx, size in
        let now = timeline.date.timeIntervalSince(startDate)
        // 밝게 겹치는 효과는 어두운 배경에서만 쓴다 (흰 배경에서는 불꽃이 사라진다)
        if scheme == .dark { ctx.blendMode = .plusLighter }
        for burst in bursts {
          draw(burst, at: now - burst.start, in: &ctx, size: size)
        }
      }
    }
    .ignoresSafeArea()
    .allowsHitTesting(false)
    .accessibilityHidden(true)
  }

  private func draw(_ burst: Burst, at t: Double, in ctx: inout GraphicsContext, size: CGSize) {
    guard t >= 0, t <= Self.rise + Self.life else { return }
    let center = CGPoint(x: burst.x * size.width, y: burst.y * size.height)

    // 올라가는 불씨
    if t < Self.rise {
      let p = t / Self.rise
      let eased = 1 - (1 - p) * (1 - p)
      let y = size.height * 0.95 + (center.y - size.height * 0.95) * eased
      for k in 0..<6 {
        let rect = CGRect(x: center.x - 2, y: y + Double(k) * 7, width: 4, height: 4)
        ctx.fill(Path(ellipseIn: rect), with: .color(burst.color.opacity(0.9 - Double(k) * 0.14)))
      }
      return
    }

    // 터진 뒤: 감속하며 퍼지고, 조금 떨어지며, 흐려진다
    let e = t - Self.rise
    let radius = min(size.width, size.height) * 0.34
    let fade = max(0, 1 - e / Self.life)
    for spark in burst.sparks {
      for trail in 0..<4 {
        let te = e - Double(trail) * 0.045
        guard te > 0 else { continue }
        let travel = (1 - exp(-3.2 * te)) * radius * spark.speed
        let x = center.x + cos(spark.angle) * travel
        let y = center.y + sin(spark.angle) * travel + 70 * te * te
        let s = spark.size * (1 - Double(trail) * 0.2)
        let alpha = fade * (1 - Double(trail) * 0.24)
        if trail == 0 {
          // 불티 머리의 은은한 빛 번짐
          let g = s * 3.2
          ctx.fill(
            Path(ellipseIn: CGRect(x: x - g / 2, y: y - g / 2, width: g, height: g)),
            with: .color(burst.color.opacity(alpha * 0.22))
          )
        }
        ctx.fill(
          Path(ellipseIn: CGRect(x: x - s / 2, y: y - s / 2, width: s, height: s)),
          with: .color(burst.color.opacity(alpha))
        )
      }
    }

    // 터지는 순간의 섬광
    if e < 0.18 {
      let r = 26 * (1 + e * 6)
      ctx.fill(
        Path(ellipseIn: CGRect(x: center.x - r, y: center.y - r, width: r * 2, height: r * 2)),
        with: .color((scheme == .dark ? Color.white : burst.color).opacity(0.55 * (1 - e / 0.18)))
      )
    }
  }
}

private struct FireworksModifier<Trigger: Equatable>: ViewModifier {
  let trigger: Trigger
  @Environment(\.accessibilityReduceMotion) private var reduceMotion
  @State private var showID: UUID?

  func body(content: Content) -> some View {
    content
      .overlay {
        if let showID {
          FireworksView().id(showID)
        }
      }
      .onChange(of: trigger) { _ in
        UINotificationFeedbackGenerator().notificationOccurred(.success)
        guard !reduceMotion else { return }   // 동작 줄이기를 켠 사람에게는 진동만
        let id = UUID()
        showID = id
        Task { @MainActor in
          try? await Task.sleep(for: .seconds(FireworksView.duration))
          if showID == id { showID = nil }
        }
      }
  }
}

extension View {
  /// `trigger` 값이 바뀔 때마다 축하 불꽃놀이를 한 번 보여 준다.
  func fireworks<Trigger: Equatable>(trigger: Trigger) -> some View {
    modifier(FireworksModifier(trigger: trigger))
  }
}
