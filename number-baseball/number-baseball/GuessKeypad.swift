import SwiftUI
import UIKit

/// 숫자야구 전용 키패드.
///
/// - 숫자 키 위의 작은 스위치로 "확실히 아닌 숫자"를 표시한다. 켜고 끄는 것은 전적으로 사용자 몫이다.
/// - 제외한 숫자는 흐려지지만 여전히 누를 수 있다 (일부러 던지는 수를 막지 않는다).
/// - 이미 고른 숫자는 강조되고 중복 입력되지 않는다.
struct GuessKeypad: View {
  @Environment(\.colorScheme) private var scheme
  @Binding var guess: String
  @Binding var excluded: Set<Character>

  /// 입력칸 왼쪽에 보이는 짧은 상태 문구 (예: "3/30")
  var status: String = ""
  var submitTitle: String
  /// false면 숫자·제출이 잠긴다. 제외 스위치는 계속 쓸 수 있다.
  var isEnabled: Bool = true
  /// 잠겨 있을 때 입력칸 자리에 보여줄 문구 (예: "상대 턴 대기중...")
  var disabledMessage: String? = nil
  var excludeLabel: (String) -> String = { $0 }
  var deleteLabel: String = "Delete"
  var onSubmit: () -> Void

  /// 왼쪽 세 열. 가로로 읽으면 123 / 456 / 789.
  private static let columns: [[Character]] = [
    ["1", "4", "7"],
    ["2", "5", "8"],
    ["3", "6", "9"],
  ]
  private static let keyHeight: CGFloat = 46
  private static let switchHeight: CGFloat = 22
  private static let rowSpacing: CGFloat = 8

  private var canSubmit: Bool { isEnabled && guess.count == 3 }

  var body: some View {
    VStack(spacing: 10) {
      entryRow

      HStack(alignment: .top, spacing: 6) {
        ForEach(Self.columns, id: \.self) { column in
          VStack(spacing: Self.rowSpacing) {
            ForEach(column, id: \.self) { digit in
              digitColumn(digit)
            }
          }
        }

        // 오른쪽 열: 0 + 두 줄 높이의 제출 버튼
        VStack(spacing: Self.rowSpacing) {
          digitColumn("0")
          submitButton
        }
      }
    }
    .padding(.horizontal, 12)
    .padding(.top, 10)
    .padding(.bottom, 8)
    .background(.bar)
  }

  private var submitButton: some View {
    Button(action: submit) {
      VStack(spacing: 6) {
        Image(systemName: "arrow.up.circle.fill")
          .font(.system(size: 26, weight: .semibold))
        Text(submitTitle)
          .font(.system(size: 15, weight: .bold, design: .rounded))
          .lineLimit(1)
          .minimumScaleFactor(0.6)
          .padding(.horizontal, 4)
      }
      .foregroundStyle(canSubmit ? Color.white : Color.white.opacity(0.7))
      .frame(maxWidth: .infinity)
      .frame(height: 2 * (Self.switchHeight + 4 + Self.keyHeight) + Self.rowSpacing)
      .background(keyImage(canSubmit ? "key_submit" : "key_submit_off"))
    }
    .buttonStyle(.plain)
    .disabled(!canSubmit)
    .animation(.easeOut(duration: 0.15), value: canSubmit)
  }

  // MARK: - Entry row (status · 3 slots · delete)

  private var entryRow: some View {
    let showsMessage = !isEnabled && disabledMessage != nil
    return ZStack {
      HStack(spacing: 8) {
        Text(status)
          .font(.system(size: 13, weight: .semibold, design: .rounded))
          .monospacedDigit()
          .foregroundStyle(.secondary)
          .lineLimit(1)
          .fixedSize()

        if showsMessage {
          Text(disabledMessage ?? "")
            .font(.system(size: 15, weight: .medium))
            .foregroundStyle(.tertiary)
            .lineLimit(1)
            .minimumScaleFactor(0.7)
            .frame(maxWidth: .infinity)
        } else {
          Spacer(minLength: 0)
        }

        Button {
          guard !guess.isEmpty else { return }
          guess.removeLast()
          tap()
        } label: {
          Image(systemName: "delete.left")
            .font(.system(size: 20, weight: .medium))
            .frame(width: 44, height: 48, alignment: .trailing)
        }
        .foregroundStyle(guess.isEmpty || !isEnabled ? .tertiary : .primary)
        .disabled(guess.isEmpty || !isEnabled)
        .accessibilityLabel(deleteLabel)
      }

      if !showsMessage {
        HStack(spacing: 8) {
          ForEach(0..<3, id: \.self) { index in
            slot(index)
          }
        }
      }
    }
    .frame(height: 48)
  }

  private func slot(_ index: Int) -> some View {
    let chars = Array(guess)
    let filled = index < chars.count
    return Text(filled ? String(chars[index]) : "")
      .font(.system(size: 26, weight: .bold, design: .rounded))
      .monospacedDigit()
      .frame(width: 44, height: 48)
      .background(
        RoundedRectangle(cornerRadius: 10, style: .continuous)
          .fill(scheme == .dark ? Color.white.opacity(0.12) : Color(.systemBackground))
      )
      .overlay(
        RoundedRectangle(cornerRadius: 10, style: .continuous)
          .stroke(
            index == chars.count && isEnabled ? Color.accentColor : Color(.separator),
            lineWidth: index == chars.count && isEnabled ? 2 : 1
          )
      )
  }

  // MARK: - Digit column (exclude switch + key)

  private func digitColumn(_ digit: Character) -> some View {
    let isExcluded = excluded.contains(digit)
    let isUsed = guess.contains(digit)

    return VStack(spacing: 4) {
      Button {
        if isExcluded { excluded.remove(digit) } else { excluded.insert(digit) }
        tap()
      } label: {
        ExcludeSwitch(isOn: isExcluded)
          .frame(maxWidth: .infinity)
          .frame(height: Self.switchHeight)
          .contentShape(Rectangle())
      }
      .buttonStyle(.plain)
      .accessibilityLabel(excludeLabel(String(digit)))
      .accessibilityAddTraits(isExcluded ? .isSelected : [])

      Button {
        guard guess.count < 3, !isUsed else { return }
        guess.append(digit)
        tap()
      } label: {
        Text(String(digit))
          .font(.system(size: 22, weight: .semibold, design: .rounded))
          .strikethrough(isExcluded && !isUsed, color: .secondary)
          .foregroundStyle(keyForeground(isUsed: isUsed, isExcluded: isExcluded))
          .frame(maxWidth: .infinity)
          .frame(height: Self.keyHeight)
          .background(keyImage(keyImageName(isUsed: isUsed, isExcluded: isExcluded)))
      }
      .buttonStyle(.plain)
      .disabled(!isEnabled)
      .opacity(isEnabled ? 1 : 0.5)
    }
  }

  private func keyForeground(isUsed: Bool, isExcluded: Bool) -> Color {
    if isUsed { return Color(red: 0.05, green: 0.3, blue: 0.7) }
    return isExcluded ? Color.black.opacity(0.35) : Color.black.opacity(0.85)
  }

  private func keyImageName(isUsed: Bool, isExcluded: Bool) -> String {
    if isUsed { return "key_used" }
    return isExcluded ? "key_out" : "key_normal"
  }

  /// Blender 로 렌더한 키 그림을 9-slice 로 늘린다 (ArtSource/render_assets.py 의 KEY_R = 12).
  private func keyImage(_ name: String) -> some View {
    Image(name)
      .resizable(capInsets: EdgeInsets(top: 15, leading: 15, bottom: 15, trailing: 15))
      .shadow(color: .black.opacity(0.12), radius: 1.5, y: 1.5)
  }

  private func submit() {
    guard canSubmit else { return }
    onSubmit()
  }

  private func tap() {
    UIImpactFeedbackGenerator(style: .light).impactOccurred()
  }
}

/// 키 위에 놓이는 작은 켜짐/꺼짐 스위치. 켜짐 = 제외한 숫자.
private struct ExcludeSwitch: View {
  let isOn: Bool

  var body: some View {
    Capsule()
      .fill(isOn ? Color.red.opacity(0.8) : Color(.systemGray4))
      .frame(width: 30, height: 16)
      .overlay(alignment: isOn ? .trailing : .leading) {
        Circle()
          .fill(.white)
          .frame(width: 12, height: 12)
          .padding(.horizontal, 2)
      }
      .animation(.easeOut(duration: 0.15), value: isOn)
  }
}
