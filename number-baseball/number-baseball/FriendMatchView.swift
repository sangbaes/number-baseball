import SwiftUI

/// 친구와 대결: 이름만 있으면 바로 방을 만들거나 코드로 들어간다.
/// 기본 규칙은 턴제(공유 정답). 동시대결·공개 방 같은 세부 설정은 "고급 설정" 뒤에 둔다.
struct FriendMatchView: View {
  @EnvironmentObject var svc: RoomService
  @EnvironmentObject var loc: LocalizationManager
  @Environment(\.dismiss) private var dismiss
  @State private var name = UserDefaults.standard.string(forKey: "playerName") ?? ""
  @State private var code = ""

  private var trimmedName: String { name.trimmingCharacters(in: .whitespaces) }

  var body: some View {
    Form {
      Section {
        TextField(loc.t("create.name"), text: $name)
          .textInputAutocapitalization(.words)
          .autocorrectionDisabled()
      } footer: {
        Text(loc.t("friend.rule"))
      }

      Section {
        Button {
          rememberName()
          svc.createRoom(name: trimmedName, mode: "turn", isPublic: false)
          GameAnalytics.roomCreated(mode: "turn", isPublic: false)
        } label: {
          Label(loc.t("create.button"), systemImage: "plus.circle.fill")
            .font(.system(size: 17, weight: .semibold))
            .frame(maxWidth: .infinity)
            .padding(.vertical, 6)
        }
        .buttonStyle(.borderedProminent)
        .disabled(trimmedName.isEmpty)
        .listRowInsets(EdgeInsets(top: 8, leading: 12, bottom: 8, trailing: 12))
      } footer: {
        Text(loc.t("friend.createHint"))
      }

      Section(loc.t("friend.joinHint")) {
        HStack(spacing: 10) {
          TextField("ABCDE", text: $code)
            .font(.system(size: 20, weight: .bold, design: .monospaced))
            .textInputAutocapitalization(.characters)
            .autocorrectionDisabled()
            .onChange(of: code) { newValue in
              let filtered = String(newValue.uppercased().filter { $0.isLetter || $0.isNumber }.prefix(5))
              if filtered != code { code = filtered }
            }

          Button(loc.t("join.button")) {
            rememberName()
            svc.joinRoom(code: code, name: trimmedName)
            GameAnalytics.roomJoined(method: "code")
            dismiss()
          }
          .buttonStyle(.bordered)
          .disabled(trimmedName.isEmpty || code.count < 4)
        }
      }

      Section(loc.t("friend.advanced")) {
        NavigationLink(loc.t("friend.advancedCreate")) {
          CreateRoomView().environmentObject(svc).environmentObject(loc)
        }
        NavigationLink(loc.t("friend.advancedBrowse")) {
          JoinRoomView().environmentObject(svc).environmentObject(loc)
        }
      }
    }
    .boardBackground()
    .navigationTitle(loc.t("menu.friends"))
    .navigationBarTitleDisplayMode(.inline)
  }

  private func rememberName() {
    UserDefaults.standard.set(trimmedName, forKey: "playerName")
  }
}
