# DEV_NOTES

## 2026-12-24 — iOS 전용 숫자 키패드

### 방향 결정 (UI 개선 논의)
- 동시대결은 깊이 숨긴다 / "오늘의 문제"(모두 같은 정답, 시도 횟수 비교) 도입 / 숫자 입력은 전용 키패드로
- 원래 의도였던 "각자 만든 AI끼리 대결"은 결과 비공개 규칙에서 다시 의미가 생김 — 앱 안에서 슬라이더(읽기 강도·블러핑 비율·승부 기준)로 AI를 만들고 서버에서 비동기로 붙이는 방식 검토. Bot SDK에는 상대가 던진 숫자를 전달하는 인터페이스가 아직 없음

### 완료한 작업
- `GuessKeypad.swift` 신규 — 3칸 입력 표시 + 123/456/789 배열, 오른쪽 열에 0과 두 줄 높이의 제출 버튼, 키마다 작은 제외 스위치
  - 제외한 숫자는 흐려지고 취소선이 생기지만 누를 수는 있음(블러핑용 수를 막지 않음)
  - 이미 고른 숫자는 강조, 중복 입력 차단. 가벼운 햅틱
  - 제외 표시는 전적으로 사용자가 켜고 끔 (OUT 자동 제외는 넣었다가 사용자 요청으로 제거)
- `SoloGameView`: 시스템 숫자 키보드 제거, 키패드를 화면 하단에 고정. 새 게임/정답 보기 메뉴는 내비게이션 바로 이동
- `RoomFlowView`: 입력 바를 키패드로 교체. 상대 턴에는 숫자·제출이 잠기고 제외 스위치만 동작. 방이 바뀌면 제외 표시 초기화
- `LocalizationManager`: `keypad.exclude`, `keypad.delete` 4개 언어 추가

### 검증
- iPhone 17 시뮬레이터(iOS 26.5)에서 솔로 한 수, 리그 L1 한 수 진행: 입력·제외 스위치·제출·상대 턴 잠금·상대 결과 `?` 표시 확인
- 새 배열은 솔로 화면에서 모양만 확인(제출 버튼 활성 상태는 사용자가 시뮬레이터를 직접 쓰는 중이라 확인 못 함). 동시대결 화면은 확인 안 함

### 완료한 작업 2: 오늘의 문제 + 메인 화면 정리
- `DailyChallenge.swift` 신규 — 오늘의 문제
  - 정답은 현지 날짜에서 계산(`SHA256("number-baseball-daily:" + yyyy-MM-dd)` → 720 후보 중 하나). 서버 없이 모든 기기가 같은 값
  - 하루 한 번, 10번 안에 맞히기. 진행 상황·제외 표시·연속 기록은 UserDefaults에 저장
  - 결과 공유 문구는 숫자를 드러내지 않고 🟢(S)·🟡(B)·⚪만 표시
  - 끝나면 `leaderboards/daily/{날짜}/{uid}`에 시도 횟수 기록(실패는 11), 같은 날 기록을 읽어 "N명 도전 · 평균 · 내 등수" 표시
  - `database.rules.json`에 `leaderboards/daily` 규칙 추가, 12-24 배포 완료(`firebase deploy --only database --account rabiteye21@gmail.com`). 기록은 한 번만 쓸 수 있고 수정·삭제 불가
  - 기록 업로드가 실패하면(오프라인 등) 다음에 화면을 열 때 한 번 다시 올림
- `FriendMatchView.swift` 신규 — 친구와 대결을 한 화면으로: 저장된 이름 + "방 만들기"(턴제·비공개로 즉시 생성) + 코드로 참가. 동시대결·공개 방·그룹 코드는 "고급 설정" 안으로 (기존 `CreateRoomView`/`JoinRoomView` 그대로)
- 메인 화면: 리그(크게) → 오늘의 문제 → 친구와 대결 | 혼자하기. 리더보드는 상단 아이콘으로 이동
- 문구 20개 × 4개 언어 추가 (`menu.daily*`, `daily.*`, `friend.*`)
- 검증(시뮬레이터): 메인 화면, 오늘의 문제 2수 만에 풀이 → 완료 카드, 친구와 대결 → 방 만들기 → 대기실 진입 확인. 규칙 배포 후 통계 줄("1 players today · average 2.0 tries", "You are #1 of 1") 표시 확인. 공유 시트·날짜 넘어감·실패 화면·영어 외 언어는 확인 안 함. 12-24 기록에 시뮬레이터 테스트 1건(2회)이 들어가 있음

### 완료한 작업 3: Blender 로 만든 3D 그림 (coin-bounce 와 같은 방식)
- `ArtSource/render_assets.py` — Blender(5.1) 스크립트 하나로 그림을 모두 렌더해 `Assets.xcassets/<이름>.imageset` 에 3x PNG 로 저장. 전체 렌더 약 6초
  - 실행: `/Applications/Blender.app/Contents/MacOS/Blender -b --python ArtSource/render_assets.py` (일부만: 뒤에 `-- icon_baseball key_normal`)
  - 아이콘 5종: `icon_baseball`(실밥 108땀), `icon_trophy`, `icon_calendar`, `icon_friends`, `icon_target`
  - 키 5종: `key_normal`, `key_used`, `key_out`, `key_submit`, `key_submit_off`
- `MultiplayerHomeView.swift` — 메인 화면의 이모지(⚾🏆📅👥🎯)를 렌더한 아이콘으로 교체
- `GuessKeypad.swift` — 숫자 키와 제출 버튼 배경을 렌더한 키 그림으로 교체. 9-slice(`capInsets` 15pt)로 늘려 쓰므로 스크립트의 `KEY_R`(모서리 반지름 12)을 바꾸면 같이 고칠 것
- 검증: 빌드 성공, 시뮬레이터(iPhone 17)에서 메인 화면과 혼자하기 키패드(입력·제외·제출 활성 상태) 확인. 다크 모드와 iPad 는 확인 안 함. 키 글자색을 고정색(검정 계열)으로 바꿨으므로 다크 모드에서 키패드 배경과의 조화는 확인 필요
- 아직 이모지·기본 스타일인 곳: 리그 화면, 게임 기록 행, 결과 화면, 로비, 앱 아이콘

### 완료한 작업 4: 다크 모드 = 칠판 배경
- `ArtSource/make_chalkboard.py` — 칠판 바탕(얼룩·지우개 자국)에 흰 분필 낙서(지운 숫자, 스트라이크 존, 다이아몬드, 야구공, 3S!, OUT)를 그려 `chalkboard.imageset/chalkboard.jpg`(1290x2796) 생성. Pillow+numpy, 글꼴은 macOS 의 Chalkduster. 낙서 진하기는 `LEVEL`, 배치는 `SEED`
- `Theme.swift` 신규 — `AppAppearance`(시스템/라이트/다크, UserDefaults `appAppearance`), `ChalkboardBackground`, `.boardBackground()`(다크일 때만 칠판을 깔고 목록·폼 기본 배경을 감춤)
- `YourApp.swift` — 저장된 화면 모드를 `preferredColorScheme` 으로 적용
- 메인 화면 왼쪽 위에 화면 모드 버튼 추가(누를 때마다 시스템 → 라이트 → 다크). 메인의 라벤더 배경은 라이트 전용으로 바뀜(이전에는 다크에서도 밝은 배경 위에 흰 글자가 나왔음)
- `.boardBackground()` 적용: 메인, 혼자하기, 오늘의 문제, 대전(RoomFlow), 리그, 리더보드, 친구와 대결, 방 만들기, 방 참가, 사용법
- 기록 목록 행은 `listRowBackground(.clear)`, 키패드 입력 칸은 다크에서 반투명
- 검증(시뮬레이터, 다크): 메인, 혼자하기(기록 1줄+키패드), 오늘의 문제 완료 화면, 리그 목록, 리그 L1 대전 화면, 친구와 대결. 라이트로 되돌려 혼자하기가 이전과 같은지 확인. 리더보드·방 만들기·방 참가·사용법·결과 오버레이·iPad 는 다크에서 열어 보지 않음

### 완료한 작업 5: 리더보드 주간 리셋 (새 경로 v2)
- 결정: 예전 앱은 기존 경로(`leaderboards/solo`, `leaderboards/league`)를 그대로 쓰고, 새 앱은 빈 상태에서 새 정책으로 시작. 새 앱은 기존 경로를 읽지도 쓰지도 않음
- 새 경로: `leaderboards/v2/solo/{주}/{uid}`, `leaderboards/v2/league/{주}/{uid}`. 주 키는 `w<번호>`(1970-01-05 월요일 00:00 UTC 부터 센 주 번호) → 매주 월요일 00:00 UTC(한국 09:00)에 경로가 바뀌어 서버 작업 없이 새 보드가 됨
- 솔로: 사용자당 한 줄, 그 주 최고 기록만 유지(더 적은 횟수일 때만 덮어씀). 동점은 먼저 기록한 사람이 위
- 리그: 그 주에 깬 최고 레벨과 그 주 승수
- `LeaderboardService.swift` — `weekKey()`, `nextReset()`, 경로 변경, 이름 30자 제한, 읽기 실패 시 로딩 해제
- `LeaderboardView.swift` — 탭 아래에 "이번 주 기록 · (다음 초기화 시각) 초기화" 표시(기기 시간대)
- `database.rules.json` — `leaderboards/v2` 규칙 추가(본인 uid 만, 솔로는 1~7회이고 기존보다 좋을 때만, 삭제 불가). 12-24 배포 완료
- 한계: 주 키와 시도 횟수는 기기가 보낸 값을 믿는다(시계를 바꾸거나 값을 조작하면 속일 수 있음). 지난 주 데이터는 지우지 않고 남음(용량은 작음)
- 검증: 빌드 성공, 시뮬레이터에서 리더보드 화면에 "12월 28일 (월) 오전 9:00 초기화" 표시와 빈 상태 확인. 규칙 배포 후 솔로 2회 기록이 새 보드 1위("Tester", 나)로 표시되는 것 확인. 리그 보드 쓰기와 "더 좋을 때만 갱신"은 확인 안 함. 이번 주 솔로 보드에 시뮬레이터 테스트 기록 1건(Tester, 2회)이 있음 — 12-28 09:00 KST 에 자동으로 사라짐
- 함께 고친 것: 혼자하기에서 "정답 보기"를 쓴 뒤 맞혀도 리더보드에 올라가던 문제 → 그 판은 등록하지 않음

### 완료한 작업 6: 정답 축하 불꽃놀이
- `Fireworks.swift` 신규 — `FireworksView`(Canvas + TimelineView, 7발, 약 3.6초, 터치를 막지 않음)와 `.fireworks(trigger:)`. 성공 진동 포함. "동작 줄이기"를 켠 기기에서는 진동만
- 연결: 혼자하기 정답(정답 보기를 쓴 판 제외), 오늘의 문제 정답, 대전·리그에서 정답을 맞혀 이겼을 때(상대 이탈·부정 승리는 제외)
- 혼자하기는 결과 창이 화면을 어둡게 덮으므로, 불꽃을 1.5초 먼저 보여 준 뒤 결과 창을 띄움(그동안 키패드 잠금)
- 검증: 시뮬레이터 다크 모드에서 혼자하기를 실제로 풀어(012 → 120) 불꽃과 결과 창 순서 확인. 라이트 모드, 오늘의 문제, 대전 승리에서는 화면으로 확인 안 함(라이트는 흰 배경에서 안 보이지 않게 합성 방식을 나눠 둠)

### 웹 v4.9 — 칠판 디자인, 전용 키패드, 교실 모드 링크 (12-25, 배포함)
- 12-24 사용자가 `./web/deploy.sh --deploy` 로 v4.8 + 교실 모드를 배포함(sinbiroum.com/baseball, class.html 은 /baseball/class 로 넘겨지고 ?c= 코드는 유지됨). 아래 v4.9 는 그 뒤의 변경으로 **아직 배포 안 함**
- 메인 화면: 이모지 대신 앱의 Blender 아이콘(`assets/icon_*.png`, 192px), 순서를 혼자하기 → 리그 → 방 만들기/입장 → 교실 모드(`class.html` 링크)로
- 칠판 테마: `css/main.css` 의 색 변수를 칠판 색으로 바꾸고 맨 아래 "v4.9 칠판 테마" 구역에서 배경·제목(Gaegu)·결과 창을 덮어씀
- 전용 키패드: `js/keypad.js` — 혼자하기·리그·멀티 공통. 원래 입력칸과 제출 버튼은 숨기고, 키패드가 입력칸 value 를 채운 뒤 원래 제출 함수를 부름(게임 코드는 그대로). 입력칸이 disabled 면 키패드도 잠김. 제외 스위치는 새 게임에서 초기화. 컴퓨터 키보드(숫자·백스페이스·엔터)도 됨
- 정답 불꽃놀이: 혼자하기·멀티·리그 승리 시 (`fireworks()`, keypad.js 안)
- 교실 모드: 브라우저의 prompt/alert/confirm 을 없앰(미리보기 창에서 "prompt() is not supported" 오류가 났고, 앱 안 브라우저에서도 막힐 수 있음). 교실 이름은 첫 화면 입력칸, 끝내기·내보내기는 "한 번 더 누르기", 링크 복사 실패 시 화면에 링크 칸 표시
- 검증(로컬, 휴대폰 크기): 메인 메뉴, 혼자하기(키패드 입력·제외·사용 표시·정답·불꽃·새 게임 시 제외 초기화), 리그 1단계(CPU 차례에 잠김, 내 추측 반영), 키보드 입력, 교실 만들기(입력칸)와 끝내기 두 번 누르기 — 통과
- **확인 못 한 것**: 멀티플레이 화면(방 만들기·대기실·대전)의 새 모습과 키패드, 사용 설명 화면, 영어, 데스크톱 너비, 실제 휴대폰, 교실 모드의 내보내기 두 번 누르기와 링크 복사 실패 경로

### 웹 v4.10 — 혼자하기 결과 창에 "새 게임" (12-25, 배포함)
- 문제: 혼자하기를 끝내면 결과 창의 "확인"이 메인 메뉴로 나가 버려 새 게임을 누를 수 없었음
- 결과 창에 "새 게임"(`soloPlayAgain()`, 바로 다음 판) 추가, 기존 버튼은 "메뉴로"로 이름 변경
- 검증(로컬): 정답 후 두 버튼 동작 확인. 30번 소진 패배 경로는 미확인

### App Store 출시 준비 — iOS 1.4 (빌드 6) (12-30)
- 스토어 현재 버전은 1.3. App Store Connect 에 버전 1.4 생성, "What's New"(영어) 입력, 출시 방식은 심사 통과 후 자동 출시
- 스크린샷 촬영 중 발견: 다크 모드에서 대전 화면(CPU·친구) 추측 기록 행이 검은 띠로 나옴. `RoomFlowView.historyList` 의 `pairedGuessRow` 에 `.listRowBackground(Color.clear)` 가 빠져 있었음 → 추가, 다크·라이트 모두 시뮬레이터에서 확인
- 이 수정을 담아 빌드 6 업로드(빌드 5 는 결함 포함이라 쓰지 않음). 버전 1.4 에 빌드 6 연결
- 스크린샷: iPhone 17 시뮬레이터, 영어·다크 모드, 1206×2622, 6장(메뉴, 혼자하기, CPU 대전, 불꽃놀이, 결과 창, CPU 리그). 중형 칸에 올리고 대형 칸의 예전 6장은 삭제(중형 것을 이어받음). 앱은 iPhone 전용이라 iPad 스크린샷 불필요
- 저장한 신고 답변: 암호화 "모두 해당하지 않음"(빌드 6), 연령 등급 새 질문(소셜 미디어·13세 미만 비활성화·위치 공유·데이팅) 모두 "아니요", 등급 4+ 유지
- 연령 등급 기존 답 "광고: 예" 는 앱에 광고 코드가 없어 실제와 다름 — 손대지 않음
- 12-30 사용자가 직접 심사 제출함. 심사 결과와 출시 여부는 미확인
- 제출 후 실기기(TestFlight)에서 발견: 혼자하기에서 이름이 없는 사용자가 7번 안에 맞히면 이름 입력 창이 1초쯤 뜨다 사라져 리더보드에 못 올라감. 원인은 정답 순간 띄운 이름 창을 1.5초 뒤(불꽃놀이 후) 뜨는 결과 창이 닫아 버리는 것 → 불꽃놀이 뒤 이름 창을 먼저 띄우고, 닫힌 뒤 결과 창을 띄우도록 수정(`SoloGameView`, `resultAfterNamePrompt`)
- 검증(시뮬레이터, 새로 설치): 이름 창이 유지되고 닫기 후 결과 창이 뜸. 이름 입력 후 확인 경로는 미확인
- 사용자가 심사 제출을 취소함 → 수정을 담은 빌드 7 업로드. 재제출은 사용자가 직접 함
- 리더보드의 "Tester" 는 시뮬레이터 시험 기록이었음. 이번 주(w2973) 혼자하기 한 줄은 삭제, 지난주(w2972) 것은 남아 있음(앱에는 안 보임)
- 빌드 7 처리 완료, 암호화 답변 저장, 버전 1.4 의 빌드를 6 → 7 로 교체
- "What's New" 칸에 1.3 문구가 남은 채 1.4 문구가 끼어 들어가 있던 것을 발견(처음 입력할 때 칸을 비우지 않았음) → 1.4 문구만 남기고 저장, 새로 불러와 확인
- 다음 버전 후보: 리더보드 화면에 이름 바꾸기(지금은 "친구와 대전" 화면에서만 바꿀 수 있음)

### TestFlight 업로드 — iOS 1.4 (빌드 5)
- 12-24: 버전 1.3(4) → 1.4(5). 릴리스 아카이브 후 `xcodebuild -exportArchive`(method app-store-connect, destination upload, 자동 서명, 팀 5XDS9QCF35)로 App Store Connect 업로드 성공
- 포함 내용: 턴제 결과 비공개 규칙, 전용 키패드, 오늘의 문제, Blender 아이콘·키, 칠판 다크 모드, 주간 리더보드(v2), 정답 불꽃놀이
- Firebase 프레임워크 dSYM 누락 경고 4건(업로드에는 영향 없음, 해당 프레임워크 충돌 로그만 기호화 안 됨)
- 업로드 후 Apple 처리와 TestFlight 앱에서의 설치는 확인 못 함
- 실기기에서 볼 것: 다크 모드 전 화면, 라이트 모드 불꽃놀이, 오늘의 문제·대전 승리 불꽃놀이, 리그 주간 기록, "정답 보기" 후 풀이가 리더보드에 안 올라가는지

### 진행 중: 교실 모드 (웹 전용) — 로컬에서 한 판 시험 통과, 웹 배포 전
- 결정(12-24): 웹 전용(iOS 앱에는 넣지 않음 — 심사에 걸림돌이 될 수 있음). 학교 와이파이는 Firebase 를 막지 않음. 한 수업 정원 50명. 선생님 화면은 가로(TV)로 QR 공유·진행·결과를 모두 보여 줌
- 결정(12-24): **선생님별 고정 방**. 한 번 만들면 코드와 QR 이 바뀌지 않아 인쇄해 둘 수 있고, "새 수업 열기"로 명단·점수·기록만 비움. (공용 빈방을 돌려 쓰는 안은 주인을 구분할 수 없고 다른 반이 섞여서 채택하지 않음)
- 주소: `web/src/class.html` (배포 후 `sinbiroum.com/baseball/class.html`)
  - 그냥 열면 첫 화면(내 교실 만들기 / 이 브라우저에서 열었던 교실 목록 / 코드 입력)
  - `?c=코드` 학생, `?t=코드.열쇠` 선생님용 링크
- 방의 주인 확인: 만들 때 28자 열쇠가 생기고 `classOwners/{code}/{열쇠}`(아무도 읽을 수 없음)에 저장. 열쇠를 아는 계정만 `classHosts/{code}/{uid}` 에 자신을 등록할 수 있고, 거기 등록된 계정이 선생님. 선생님용 링크를 잃어버리면 그 방은 되찾을 수 없음(새로 만들어야 함)
- 수업 흐름: (idle) 새 수업 열기 → (lobby) 학생이 별명만 넣고 입장 → 시작(서버 시각 기준 5초 카운트다운, 모든 기기 동시 시작) → (playing) 모두 같은 정답을 각자 10번 안에 풂 → (result) 먼저 맞힌 순서로 1등 5점·2등 3점·3등 2점·그 외 정답 1점, 정답·시상대·풀이 다시 보기·누적 점수 → 다음 문제 / 수업 끝내기(idle)
- 수업이 열리기 전에 QR 을 찍은 학생은 "아직 수업이 열리지 않았어요" 화면에서 기다리다가 열리면 자동으로 들어감. 새 수업이 열리면 이전 수업 화면에 있던 학생도 자동으로 새로고침됨
- 정답 판정은 선생님 화면이 함: 정답은 `classSecrets/{code}/rounds`(선생님만 읽기 가능), 학생이 올린 추측에 선생님 화면이 결과를 써 줌
- 파일: `web/src/class.html`, `css/classroom.css`(인쇄용 스타일 포함), `js/classroom.js`, `js/qr.js`(직접 만든 QR 생성기 — 파이썬 qrcode 와 56가지 경우 일치 확인), `assets/chalkboard.jpg`
- `js/firebase-config.js` — 로컬(127.0.0.1/localhost)에서 주소에 `?tab=이름` 을 붙이면 그 탭은 이름별로 따로 된 Firebase 앱을 써서 다른 익명 계정이 됨(한 브라우저로 선생님+학생 여러 명 시험용). 운영 주소에서는 동작하지 않음. (처음에는 로그인 저장 방식을 바꾸는 식으로 했다가 원래 탭의 로그인을 빼앗는 문제가 있어 바꿈)
- `database.rules.json` — `classes`, `classSecrets`, `classOwners`, `classHosts` 규칙 추가. **배포함(12-24)**
- `functions/index.js` — `cleanupStaleClasses` 추가(수업을 연 지 24시간이 지나면 명단·점수·기록·정답 삭제, 교실 자체는 유지). **아직 배포 안 함**
- 로컬 미리보기: `.claude/launch.json` 의 `web` (포트 18931)
- 검증(12-24, 로컬 서버 + 실제 DB, 선생님 탭 1 + 학생 탭 3): 교실 만들기, 저장된 열쇠로 다른 계정에서 교실 복귀, 수업 전 대기 → 수업 열리면 자동 입장, 3명 입장, 5초 카운트다운 뒤 동시 시작, 판정(S/B/OUT), 맞힌 순서 1·2등, 10번 소진 시 탈락 표시와 문제 자동 종료, 점수 5/3, 다음 문제, 선생님이 문제 끝내기, 누적 점수, 수업 끝내기, 새 수업 열기 리셋(명단·점수·기록·정답 삭제, 학생 화면 자동 새로고침), 내보내기와 재입장 차단, 선생님용 링크(열쇠가 주소창에서 지워짐), 틀린 열쇠 거부 — 통과
- 규칙 검증(학생 계정으로 직접 시도): 정답 읽기, 시작 시각 전 추측, 자기 점수 쓰기, 수업 상태 바꾸기, 틀린 열쇠로 선생님 등록, 열쇠 목록 읽기 — 모두 거부됨
- 시험 중 고친 것: 새 수업을 열 때 이전 학생이 다시 승인되던 문제(승인 처리를 잠깐 모았다가 하도록 변경)
- **확인 못 한 것**: 휴대폰 카메라로 QR 찍기, 실제 휴대폰·패드 화면, QR 인쇄 화면, 50명 정원 초과, 수십 명 동시 접속, 여러 기기 사이의 시작 시각 오차, 영어 화면, 정리 함수
- 시험용 교실(Z8AF4)의 데이터는 지움. `classOwners/Z8AF4`, `classHosts/Z8AF4` 의 작은 항목만 남음(클라이언트로는 지울 수 없음)
- 알려진 한계: 다른 학생의 추측 기록을 DB 에서 직접 읽을 수는 있음(화면에는 안 나옴). 메인 웹 화면에서 교실 모드로 가는 링크는 아직 없음. 오래 안 쓰는 교실을 지우는 장치 없음

### 알려진 문제 (이번 변경 이전부터)
- 대전 화면 추측 목록의 행이 오른쪽으로 치우쳐 보임(iOS 26 시뮬레이터). 수정 전 빌드에서도 동일
- 영어 "1 attempts" 단복수

### 다음에 할 일
- 친구 초대 링크(누르면 앱이 그 방으로 열림) — 지금은 코드를 직접 입력
- iOS 화면을 웹과 같은 다크 톤으로 통일
- 오늘의 문제를 웹에도 추가(같은 정답 계산식을 쓰면 iOS와 같은 문제가 됨)
- 대전 화면 목록 정렬 수정
- 동시대결의 비밀 숫자 입력은 아직 시스템 키보드
- 아래 12-18 항목의 남은 일(웹 배포, 게임 방법 문구 등)

---

## 2026-12-18 — 턴제 규칙 변경: 상대 추측은 공개, 결과는 비공개 + 수 읽기 봇

### 배경 (분석 결과)
- 기존 턴제(공유 정답)는 서로의 추측과 S/B 결과가 전부 공개 → 상대 기록을 그대로 합치기만 하면 되어 "수 읽기"가 아니었음
- 시뮬레이션: L4~L6은 플레이어 결과까지 읽어서 강했을 뿐, 알고리즘(엔트로피/미니맥스) 차이는 거의 없었음. L5≈L6

### 완료한 작업
- **규칙**: 턴제에서 상대가 던진 숫자는 보이고 결과는 `?`로 숨김. 게임이 끝나면 공개
  - iOS `RoomFlowView.swift` (`hidesOppResult`, 리그·온라인 턴제 공통), 웹 `league.js`, 웹 `multiplayer.js`(상대 마지막 추측에서 결과 제거)
  - 주의: 화면에서만 가림. RTDB `rooms/.../resultFor`에는 여전히 기록됨
- **봇도 같은 정보만 사용**: `CPUStrategyProtocol.nextGuess(history:opponentGuesses:)` — 자기 결과 + 상대 숫자만 전달. `CPUPlayer`가 p2의 결과를 읽던 코드 제거. `bot-sdk/sdk/engine.py`도 상대 결과 합치기 제거
- **`ReadingStrategy` 신규** (iOS `CPUStrategy.swift`, 웹 `strategy.js`의 `makeReadingStrategy`)
  - "상대는 대체로 자기 결과와 모순 없는 수를 던진다"는 가정으로, 정답 가설별 상대 추측의 그럴듯함을 계산해 후보에 가중치 부여 → 가중 엔트로피 최대화, 한 후보 확률 50% 넘으면 바로 승부
  - 파라미터: `readStrength`(0~1), 상대 실수율 가정 20%
- **난이도 재조정**: L1~L3 그대로 / L4 엔트로피(노이즈 0.15→0, 읽기 없음) / L5 읽기 약하게(readStrength 0.15 + 노이즈 15%) / L6 읽기 전부(iOS만, 미니맥스 대체)
- 웹 캐시 버스터 v4.7 → v4.8 (**아직 배포 안 함**)

### 시뮬레이션 (CPU 선공, CPU 승률)
| 레벨 | 상대를 안 읽는 소거 플레이어 | 같은 방식으로 읽는 플레이어 |
|---|---|---|
| L3 | 63% | 14% |
| L4 | 69% | 26% |
| L5 | 78% | 42% |
| L6 | 91% | 64% |

### 검증
- iOS: 전략 단독 컴파일 대국 테스트(승률 일치, 디버그 빌드 턴당 최대 ~160ms), 시뮬레이터용 `xcodebuild` 성공. **실기기/시뮬레이터 화면 확인은 안 함**
- 웹: Node 대국 테스트 + 로컬 브라우저에서 리그 L5 진행 중 `?` 표시, 종료 시 공개 확인

### 다음에 할 일
- iOS 시뮬레이터에서 리그 한 판 직접 확인 후 웹 배포(`./web/deploy.sh --deploy`)
- 게임 방법(HowToPlay) 안내에 "상대 결과는 안 보인다" 문구 추가 (iOS 4개 언어, 웹 한/영)
- 웹에 L6 추가 여부 결정 (현재 웹은 5단계)
- CPU가 항상 선공: 결과 비공개에서는 선공이 유리(같은 전략끼리 약 54~60%) → 선공 번갈아/랜덤 검토
- `worker/`의 서버 봇에는 읽기 전략 없음 (리그는 로컬 CPU라 영향 없음)
- 기존: 기기 RNG 확인(TI-84), Phase 3 잔여(키 TTL), Phase 4(리더보드)

---

## 2026-11-28 — TI-84 Plus CE Python 버전

### 완료한 작업
- `ti84/BASEBALL.py` 신규 — 계산기용 솔로 숫자야구 (약 80줄, 표준 `random`만 사용)
  - 규칙은 웹 `baseball-logic.js`와 동일: 0-9 중복 없는 3자리(맨 앞 0 허용), S/B 판정, 아무것도 안 맞으면 `-`
  - 입력: 숫자 3자리, `q`/`Q` = 포기(정답 공개), 끝나면 `again? 1/0`
  - 계산기 호환을 위해 ASCII만, f-string·`set`·`isdigit`·try/except 미사용, 한 줄 16자 이내
  - 파일명 `BASEBALL` = 계산기 이름 제한(대문자 8자 이내)에 맞춤
- CPython으로 로직 단위 테스트 + 입력 시나리오 테스트 통과
- 실기기(TI-84 Plus CE Python)에서 정상 동작 확인 (사용자 직접 확인)

### 계산기에 넣는 방법
1. TI Connect CE(TI 공식, 무료) 설치 → USB로 계산기 연결
2. Calculator Explorer에 `BASEBALL.py`를 드래그 → PY AppVar로 변환되어 전송됨
3. 계산기: `[prgm]` → Python App → `BASEBALL` 선택 → Run

### 다음에 할 일
- 기기 RNG 확인: 프로그램을 새로 켤 때마다 첫 게임 정답이 같은지 (같으면 시드 보정 필요)
- 원하면: CPU 대전 모드(elimination 전략은 720 후보라 계산기에서도 가능), `ti_draw`로 그래픽 화면

---

## 2026-06-11 — 다크 리스타일 + 사용설명서 + 웹 멀티플레이 활성화

iOS 앱과 같은 GA4 속성으로 통합된 이후, 같은 날 세 가지 큰 작업을 묶어 진행.

### 완료한 작업 1: 사용설명서 페이지 + sinbiroum 다크 톤 전면 리스타일
- `web/src/js/analytics.js`에 `howToPlayOpened()` 헬퍼 추가 (iOS 동일)
- 사용설명서 페이지 신규 — iOS `HowToPlayView` 1:1 미러
  - 4섹션: 🎯 목표 / 💡 피드백 (S·B·OUT 배지) / 📋 규칙 (번호 원형) / 🧩 예시 (색 dot으로 단서 수준 표현)
  - `help.*` 17개 키 한/영 추가 ([i18n.js](web/src/js/i18n.js))
  - 진입점: 모드 선택 하단 "ℹ️ 게임 방법" subtle 텍스트 링크
  - 분석: `GameAnalytics.howToPlayOpened()`
- `main.css` 전면 재작성 (sinbiroum.com 메인과 디자인 토큰 일치)
  - 컬러: `--bg-deep #04091A` / `--bg-card #0C1530` / `--cyan #3DFFD0` / `--gold #E8B84B`
  - 폰트: Cormorant Garamond (제목·점수) + Syne (버튼·라벨) + JetBrains Mono (숫자·태그)
  - 시그니처: 48px 시안 그리드 BG, 블러 글로우 오브, 12px 라운드, fadeInUp 진입 애니메이션, hover translateY(-2~3px)
  - 플레이어 카드: 내 카드 시안 그라데이션, 상대/CPU 골드 그라데이션
- 캐시 버스터 v4.4 → v4.5

### 완료한 작업 2: 웹 멀티플레이 활성화 (Phase 3 부분 — `/webRooms` 격리 방식)
**진단**: RTDB 규칙이 `auth != null` 요구하는데 웹은 익명 로그인이 없어서 v3.1 이후 멀티플레이 무동작이었음. 또한 iOS는 commit-reveal로 각자 비밀, 웹은 공유 비밀이라 스키마 자체가 호환 안 됨 (자세한 비교는 conversation history).

**선택한 방향**: 풀 인터옵(B 풀버전)은 6-10시간 작업이라 후속으로 미루고, B' (웹 전용 네임스페이스로 격리) 채택. 1-2시간.

- `database.rules.json`에 `/webRooms` 블록 추가 (`auth != null`만 요구, iOS의 `/rooms`와 완전 분리)
- `index.html`: `firebase-auth-compat.js` SDK 로드
- `firebase-config.js`: `firebase.auth()` 초기화, `signInAnonymously()` 호출 + `authReady` 글로벌 Promise 노출
  - 패턴: 첫 `onAuthStateChanged` 콜백이 user면 캐시 세션 복원 → resolve, null이면 signInAnonymously 트리거. `signInTriggered` 가드로 중복 호출 방지
- `multiplayer.js`: `rooms/` → `webRooms/` (7곳), `createRoom`/`joinRoom`을 async로 만들고 `await authReady`로 인증 대기
- `i18n.js`: `errorAuth` 키 한/영 추가
- 캐시 버스터 v4.5 → v4.7 (배포 중 한 번 더 콘텐츠 변경으로 4.6 건너뜀)

### sinbiroum-web 별도 레포 변경 (수동 커밋·배포 필요)
- `sinbiroum-web/firebase.json`의 `/baseball/**` CSP `connect-src`에 두 호스트 추가:
  - `https://identitytoolkit.googleapis.com` (익명 가입)
  - `https://securetoken.googleapis.com` (토큰 갱신)
- 적용 후 `firebase deploy --only hosting:sinbiroum-v1` 실행함

### 배포 시 만난 문제 (참고)
- **`.firebaserc` gitignored라 신규 클론 후 누락** → `{"projects":{"default":"number-baseball-28392"}}` 다시 생성
- **Firebase CLI 멀티 계정**: `sangbaekim@sinbiroum.com`(sinbiroum-v1 호스팅)과 `rabiteye21@gmail.com`(number-baseball-28392 RTDB)이 다른 계정. `firebase login:add`로 보조 계정 추가, 명령마다 `--account rabiteye21@gmail.com` 플래그 명시

### 부수 산출물
- `qr-baseball.png` — https://sinbiroum.com/baseball/ QR (600×600, ECC-H)
- `Number-Baseball-Intro.docx` — A4 세로 1페이지 게임 소개서 (QR + 사용설명서 내용). LinkedIn/오프라인 공유용

### 알려진 제약
- 웹 유저끼리만 매칭 가능 (`/webRooms`). iOS 유저는 자신의 `/rooms`에서만 보임.
- iOS ↔ 웹 풀 인터옵은 commit-reveal 프로토콜 웹 포팅 필요 — 후속 작업

### 다음에 할 일 (변경 없음 + 추가)
- 기존: Phase 3 잔여 (키 TTL), Phase 4 (리더보드 — 솔로 먼저)
- 신규: iOS ↔ 웹 풀 인터옵 (수요 확인 후, commit-reveal 웹 포팅)

---

## 2026-06-11 — 웹 버전 Firebase Analytics 통합

### 문제
- iOS 앱은 GA4 대시보드(`p518960667`, measurementId `G-K7Y19FJ5N7`)에 사용자/이벤트가 정상 집계됐는데, 웹은 같은 대시보드에 안 잡혔다.
- 원인: 웹은 독립 gtag.js로 **별개 GA4 속성(`G-4YCRZYFNX4`)** 으로 데이터를 보내고 있었음. `firebase-config.js`에 `measurementId: "G-K7Y19FJ5N7"`가 있었지만 `firebase-analytics-compat.js`를 로드하지 않아 죽은 값이었음.

### 완료한 작업 — iOS와 동일한 GA4 속성으로 통합 (commit `5103e1d`)
- `web/src/js/analytics.js` 신규 — iOS `AnalyticsService.swift`의 1:1 미러
  - 12개 헬퍼: `screenView`, `languageChanged`, `gameModeSelected`, `roomCreated`, `roomJoined`, `roomLeft`, `guessSubmitted`, `gameWon`, `gameLost`, `gameDraw`, `soloGameStarted`, `soloGameWon`, `soloGameLost`
  - 이벤트명·파라미터 키 모두 iOS와 동일 → GA4에서 플랫폼 통합 리포트 가능
- `index.html`: 독립 gtag 스니펫 제거 → `firebase-analytics-compat.js` 추가, 캐시 버스터 v4.3 → v4.4
- `firebase-config.js`: `firebase.analytics()` 호출 → `measurementId`(`G-K7Y19FJ5N7`) 실제 활성화
- 후킹 지점 (iOS와 동일):
  - `i18n.js`: `setLanguage` → `language_changed` + `screen_view(main_menu)`
  - `app.js`: `backToMode` → `screen_view(main_menu)`
  - `solo.js`: `startSoloMode` → `screen_view(solo_game)` + `solo_game_started`, `makeGuessSolo` → `guess_submitted` + `solo_game_won/lost`
  - `multiplayer.js`: `createRoom` → `game_mode_selected` + `room_created`, `joinRoom` → `room_joined(code)`, `showMultiplayerGame` → `screen_view(multiplayer_game)`, `makeGuessMulti` → `guess_submitted`, `showMultiResult` → `game_won/lost`, `leaveRoom` → `room_left`
  - `league.js`: `showLeagueHome` → `screen_view(league_home)`, `startLeagueMatch` → `screen_view(league_game)` + `room_joined("league_level_N")` (iOS ProgressionManager와 동일 패턴), `makeLeagueGuess` → `guess_submitted`, `endLeagueMatch` → `game_won/lost(mode=league)`
- `main.css` (이번 커밋에 동봉된 폴리시): 입력/`.last-guess` 모노스페이스 폰트 + letter-spacing 조정으로 자릿수 정렬, 리그 히스토리 행에 grid 레이아웃 적용

### 배포·검증
- `./web/deploy.sh --deploy` (Firebase CLI 토큰 만료로 `firebase login --reauth` 선행)
- 라이브 사이트 v4.4 + `firebase-analytics-compat.js` 로드 확인
- GA4 실시간 리포트에서 웹 사용자 잡힘 (사용자 직접 확인)

### 다음에 할 일 (변경 없음)
- Phase 3 (진행 관리 키 TTL + Firebase 익명 로그인)
- Phase 4 (리더보드 — 솔로 먼저, RTDB 데이터 그대로 활용)

---

## 2026-06-09 — Phase 2: 5단계 리그 CPU 대전 (이어서)

### 완료한 작업 — CPU 리그 컨버트
- iOS 앱의 `CPUStrategy.swift` 알고리즘 4종을 JS로 1:1 포팅
  - `web/src/js/league/strategy.js` (200줄): `randomStrategy`, `eliminationStrategy`, `entropyStrategy`, `minimaxStrategy` + `_withNoise` 래퍼
  - 720개 후보 풀 (`ALL_CANDIDATES`), `_consistentWith(history)` 헬퍼
  - `LEAGUE_LEVEL_CONFIGS`: 5단계 (Beginner/Intermediate/Advanced/Expert/Master) — iOS의 1~5와 동일하지만 웹 딜레이는 0.45~0.8초로 단축
- `web/src/js/league/league.js` (210줄): 게임 루프 + UI/상태
  - **Firebase RTDB 미사용** — 메모리 안에서만 처리, 네트워크 왕복 0
  - 사용자/CPU가 각자 비밀 숫자 보유. 사용자 추측 → CPU 차례 → setTimeout으로 자연스러운 딜레이 → CPU 추측 → 반복
  - 진행 관리: `localStorage["baseballLeagueUnlocked"]` 단순 카운터 (이긴 레벨+1까지 잠금 해제, 1~5)
  - Phase 3의 키 TTL 시스템은 의도적으로 미룸
- UI 통합: `index.html`의 모드 선택에 "🏆 리그 도전" 카드 추가, `leagueHome`(레벨 카드 5장) + `leagueGame`(턴제 화면) 섹션 추가
- `i18n.js` 확장: 한/영 모두에 리그 텍스트 ~25개 추가 (`league.level`, `league.levelName.N`, `league.cpuThinking` 등)
- `css/main.css` 확장: `.level-card`, `.level-card.locked`, `.history-actor`, `.history-item-cpu`, `#leagueTurnInfo` 등
- `solo.js`/`multiplayer.js`/`app.js`: 결과 모달 버튼 토글 + `hideAllSections` + `backToMode`에서 리그 잔여 상태 정리

### Phase 2 설계 결정 (기록)
- **백엔드 인프라 추가 0**. iOS와 동일하게 클라이언트 사이드 CPU.
- **RTDB 미사용**: iOS는 rooms 컬렉션 안에서 시뮬레이션했지만, 웹은 메모리 안에서 처리해 쿼터 절약 + 빠름.
- **알고리즘 호환성**: `BaseballLogic.strikeBall`을 JS의 `_strikeBall`/`calculateResult`로 동일 시그니처 유지. iOS와 결과 비트 단위 일치.
- 엔트로피/미니맥스 성능: 720×720 ≈ 50만 회 비교, V8에서 10~30ms — 사용자 체감 없음.

### 진행 상황 — iOS → 웹 컨버트 단계
- Phase 0: 인프라 진단 ✅
- Phase 1: 멀티 + 솔로 분리/배포 ✅
- Phase 2: 5단계 리그 CPU ✅
- Phase 3: 진행 관리(키 TTL) + Firebase 익명 로그인 ⬜
- Phase 4: 리더보드 (솔로 + 리그) ⬜
- Phase 5: 다국어 전면 확장 + 마무리 ⬜

### 다음에 할 일
- **Phase 4(솔로 리더보드 먼저)**: 익명 로그인 + 리더보드 읽기. RTDB 규칙(`leaderboards/solo`)이 이미 배포되어 있고 iOS 사용자가 쌓아둔 데이터가 그대로 보임. ~1시간 작업으로 가장 가성비 높음. (분석 메모: 리더보드 자체는 어렵지 않음 — 어려운 건 키 TTL 시스템이고 그건 Phase 3로 분리됨)
- **Phase 2 후속 확인**: Level 6 (Grandmaster, minimax)은 현재 의도적으로 빠짐. iOS와 일치시키려면 `LEAGUE_LEVEL_CONFIGS[6]` 추가 + UI에서 5→6으로 확장. 사용자 결정 사항.

---

## 2026-06-09 — Phase 1: 웹 버전 sinbiroum.com/baseball 배포

### 완료한 작업 — iOS 앱 → 웹 컨버트 1단계
- 기존 `number_baseball_multiplayer-v3.1.html`(1607줄 단일 파일)을 `web/src/` 모듈 구조로 분리
  - `web/src/index.html` (마크업), `css/main.css`, `manifest.json`, `assets/icon-192.png|512.png`
  - JS는 6개로 분리: `i18n.js`, `baseball-logic.js`(순수 로직), `firebase-config.js`, `solo.js`, `multiplayer.js`, `app.js`
  - 전역 함수 패턴 유지 → 기존 onclick 핸들러 무수정
- `web/deploy.sh` 작성 — rsync로 `sinbiroum-web/public/baseball/`에 복사 후 `--deploy` 옵션으로 `firebase deploy --only hosting:sinbiroum-v1`까지 일체 처리
- sinbiroum-web 레포의 `firebase.json`에 `/baseball/**` 전용 CSP 헤더 추가
  - Firebase RTDB (`*.firebaseio.com`, `wss://*.firebaseio.com`), Auth, Installations API 허용
  - 후행 매치 우선 규칙으로 다른 경로(`/`, `/privacy` 등)에는 영향 없음
- 라이브 검증: <https://sinbiroum.com/baseball/> 200, 모든 자산(JS 6 + CSS + manifest + 아이콘 2) 200, 기존 메인 페이지 영향 없음

### 진행 상황 — iOS → 웹 컨버트 단계
- **Phase 0**: sinbiroum.com 인프라 진단 ✅ (Firebase Hosting + Fastly CDN, sinbiroum-web 레포에서 관리)
- **Phase 1**: 기존 멀티플레이어 HTML 정리 + 배포 ✅
- **Phase 2**: 5단계 리그 CPU 대전 컨버트 (가장 무거운 단계) ⬜ 다음 세션
- **Phase 3**: 진행 관리(키/TTL) + Firebase 익명 로그인 ⬜
- **Phase 4**: 리더보드 ⬜
- **Phase 5**: 다국어 전면 확장 + 마무리 ⬜

### 다음에 할 일
- **Phase 2 (다음 세션 시작 시 우선)**: 5단계 리그 CPU 대전
  - 포팅 대상 Swift 파일: `CPUStrategy.swift`(elimination/entropy 전략, 202줄), `CPUPlayer.swift`(155줄), `LeagueHomeView.swift`(215줄), `ProgressionManager.swift`(키 TTL은 Phase 3로)
  - 권장 위치: `web/src/js/league/` 디렉토리에 `strategy.js`, `cpu-player.js`, 그리고 `league.js`(UI)
  - 솔로 모드 흐름 옆에 "리그 도전" 진입점 추가 (5단계 카드 그리드)
- sinbiroum.com 메인 페이지에서 Number Baseball 진입 동선 추가 (이번 세션 직후 진행)

---

## 2026-03-26

### 완료한 작업
- GitHub 레포 로컬 데이터로 재세팅
  - .gitignore 생성 (service-account.json, GoogleService-Info.plist 등 민감 파일 제외)
  - Git 초기화 및 로컬 전체 파일 커밋
  - CLAUDE.md 작성
  - 기존 GitHub Public 레포에 force push

### 기술 스택 요약
- iOS: Swift, SwiftUI, Firebase SDK
- Cloud Functions: Node.js 20, Firebase Functions
- Worker/Bot: Python, firebase-admin, PyYAML
- 인프라: Firebase (Realtime DB, Hosting, Analytics)
