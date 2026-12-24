import SwiftUI

// MARK: - 화면 모드 (시스템 / 라이트 / 다크)

enum AppAppearance: String, CaseIterable {
  case system, light, dark

  static let storageKey = "appAppearance"

  var colorScheme: ColorScheme? {
    switch self {
    case .system: return nil
    case .light: return .light
    case .dark: return .dark
    }
  }

  var icon: String {
    switch self {
    case .system: return "circle.lefthalf.filled"
    case .light: return "sun.max"
    case .dark: return "moon.stars"
    }
  }

  var next: AppAppearance {
    switch self {
    case .system: return .light
    case .light: return .dark
    case .dark: return .system
    }
  }
}

// MARK: - 칠판 배경 (다크 모드)

/// 다크 모드에서 화면 전체에 까는 칠판 그림. 그림은 ArtSource/make_chalkboard.py 로 만든다.
struct ChalkboardBackground: View {
  var body: some View {
    Color(red: 0.10, green: 0.17, blue: 0.15)
      .overlay(
        Image("chalkboard")
          .resizable()
          .scaledToFill()
          .accessibilityHidden(true)
      )
      .clipped()
      .ignoresSafeArea()
  }
}

private struct BoardBackgroundModifier<Light: View>: ViewModifier {
  @Environment(\.colorScheme) private var scheme
  let light: Light?

  func body(content: Content) -> some View {
    if scheme == .dark {
      content
        .scrollContentBackground(.hidden)
        .background(ChalkboardBackground())
    } else if let light {
      content.background(light.ignoresSafeArea())
    } else {
      content
    }
  }
}

extension View {
  /// 다크 모드에서는 칠판 배경을 깔고 목록·폼의 기본 배경을 감춘다. 라이트 모드는 그대로 둔다.
  func boardBackground() -> some View {
    modifier(BoardBackgroundModifier<EmptyView>(light: nil))
  }

  /// 다크 모드에서는 칠판, 라이트 모드에서는 넘겨준 배경을 쓴다.
  func boardBackground<Light: View>(light: Light) -> some View {
    modifier(BoardBackgroundModifier(light: light))
  }
}
