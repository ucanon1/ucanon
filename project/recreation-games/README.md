# 모여라! — 레크리에이션 플레이룸

아이들이 함께 즐기는 세 가지 퀴즈, 오프라인 게임 소개와 스마트폰 정답 버튼을 제공합니다.

## 접속

- 진행자: https://ucanon-playroom.web.app/project/recreation-games/
- 참가자: https://ucanon-playroom.web.app/project/recreation-games/join.html
- 로컬: 저장소 루트에서 `node serve.js` 실행 후 http://127.0.0.1:8765/project/recreation-games/

## 진행 방법

1. 진행자가 2~5팀과 팀 이름을 정합니다. 진행 중에도 설정에서 바꿀 수 있습니다.
2. 문제 보관함에서 게임별로 출제할 항목을 체크합니다. 선택은 다음 문제부터 적용됩니다.
3. 참가자 연결 → 새 참가방 만들기에서 QR코드, 참가 주소 또는 6자리 코드를 공유합니다.
4. 참가자는 이름(별명 가능)을 입력하고 팀을 고릅니다.
5. 문제를 시작하면 참가자 버튼이 활성화됩니다. 먼저 접수된 이름·팀과 후속 순서가 진행자 화면에 표시됩니다.
6. 진행 설정에서 ‘진행자 정답 미리 보기’를 켜면 모든 문제의 답이 진행자 화면에 자동으로 표시됩니다. 설정은 게임 전환·다음 문제·새 게임·새로고침 후에도 유지되며, 끄면 즉시 숨겨집니다. 관객 화면에는 ‘정답 공개’를 누른 뒤에만 큰 글씨로 답이 나타납니다. 진행자가 정답을 듣고 정답 공개 → 단어 선택 → 맞힌 팀의 점수 버튼으로 채점합니다. 클릭만으로 점수가 부여되지는 않습니다.
7. 다음 문제에서 접수가 초기화됩니다. 접수 닫기/열기, 정답 버튼 다시 받기도 지원합니다. 끝나면 참가방을 닫습니다.

접수 순서는 Firestore 서버에 도착한 시각으로 정합니다. 통신 지연이 있어 실제 손가락을 누른 절대 시각과는 차이가 날 수 있습니다. 오프라인 클릭을 나중에 대기열로 전송하지 않습니다.

## 게임과 보관함

| 게임 | 기본 문제 | 설정 |
| --- | --- | --- |
| 이 소리, 뭐지? | 99개: 동물·자연·탈것·생활·도구 소리 | 선택한 소리만 출제, 반복 재생 |
| 겹쳐도 보인다! | 100개: 선명한 입체 일러스트 | 한 문제에 2~10개, 시작 버튼으로 첫 문제 공개 |
| 조각 속 정체는? | 100개: 실제 사진 | 5~20조각, 한 조각씩 추가 공개 |
| 멀리 보내기 | 오프라인 게임 소개 | 준비물·진행 순서·거리 측정 안내, 문제 없음 |

모든 정답은 공백 없는 한 단어입니다. 소리의 가위·지퍼는 제거했습니다. 처음 계획한 100개 중 생성이 차단된 앵무새는 제외했습니다. 두 이미지 보관함의 파일·출제 선택·직접 추가 항목은 각각 관리합니다.

겹침 게임은 입장 시 준비 화면만 표시합니다. 시작을 누르면 첫 문제가 나오며 이후에는 다음 문제를 눌러 바로 진행합니다. 준비 중에는 참가자 정답 버튼도 비활성화됩니다.

전체 선택·모두 해제·검색 결과 선택을 지원합니다. 선택 목록이 부족하면 문제를 시작하지 않고 보관함을 엽니다. 문제는 목록을 한 바퀴 돌기 전까지 중복을 피하며, 겹침 게임에서 남은 수가 설정 개수보다 적으면 선택 목록을 다시 섞습니다.

## 점수와 저장

- 한 단어당 5/10/20/50/100점. 정답별 한 번 채점, 수동 +/−, 최근 200건 되돌리기.
- 제한 없음 또는 30/60/90/120초. 수동 시작·일시정지. 시간 종료 후에도 채점할 수 있습니다.
- 진행·팀·점수·선택 목록은 진행자 브라우저 localStorage에 저장됩니다.
- 참가자 이름·팀·접수와 공유 점수는 Firestore에 저장됩니다. 참가자는 다른 참가자 목록을 읽거나 점수·방 상태를 바꿀 수 없습니다.
- 방의 진행 권한은 생성한 브라우저의 익명 계정에 귀속됩니다. 사이트 데이터를 삭제하거나 다른 브라우저로 옮기면 이전 방의 권한을 복구할 수 없으므로 새 방을 만들어 주세요.
- 참가자는 같은 브라우저에서 새로고침하면 이름·팀·접수 상태가 복원됩니다.
- 관객 화면은 진행자의 ‘관객 화면 ↗’ 버튼으로 여는 보조 창입니다. 진행 중 열어도 원래 진행자 창과 직접 연결해 현재 문제·조각·점수·타이머·정답 공개 상태를 즉시 받습니다. 변경 사항을 바로 전달하고, 알림 누락이나 새로고침 후에는 상태를 다시 요청합니다. 저장소 사용이 제한되어도 기본 문제의 화면 동기화는 유지됩니다. 같은 컴퓨터·브라우저에서 프로젝터에 옮겨 사용하며, 다른 기기로 문제 화면을 전송하는 기능은 아닙니다. 주소를 직접 연 창은 기존의 같은 사이트 저장소 동기화를 사용합니다.
- 단축키: Space 재생/조각 공개, A 정답 공개, N 다음 문제, T 타이머, F 전체 화면.

## 스마트폰 진행 리모컨

1. PC 진행자 화면 상단의 **진행 리모컨 ↗**에서 **리모컨 연결 만들기**를 누릅니다.
2. 표시된 QR코드를 사회자의 스마트폰 카메라로 스캔한 뒤 **이 휴대폰 연결**을 누릅니다. 주소를 복사해서 보내도 됩니다. 주소 없이 `remote.html`을 열면 연결 안내와 주소 입력란이 나오며, 유효한 연결 주소를 입력하면 QR코드도 표시합니다.
3. PC 진행자 창과 관객 창을 열어 둔 채 휴대폰으로 시작·이어하기·다음 문제·정답 공개·조각 공개·소리 재생·타이머·팀 점수·점수 취소·게임 전환·최종 순위를 조작합니다. 게임 전환 메뉴는 접어서 표시합니다.

로고를 누르면 메인으로 돌아가고 소리·타이머를 멈춥니다. 팀 점수와 현재 문제는 보관하며 **진행 중인 게임 이어하기**로 돌아올 수 있습니다. 휴대폰의 정답 미리 보기도 PC의 전체 설정을 따릅니다. 참가자의 첫 정답 버튼 접수도 휴대폰에 표시됩니다.

리모컨 주소는 참가자 주소와 별개이며 사회자에게만 공유합니다. 한 주소에는 한 휴대폰만 연결되고 최대 8시간 유지됩니다. PC에서 연결 종료 또는 새 주소 만들기로 기존 연결을 끊을 수 있습니다. Firestore `remotes`에는 전용 진행 상태와 명령을 저장하며, 참가방에는 비공개 정답을 추가하지 않습니다. 목록 조회는 차단하고 연결된 휴대폰은 명령만 요청할 수 있으며, 점수와 진행 상태는 PC가 반영합니다.

중복 조작을 막고 현재 문제·상태가 바뀐 요청과 10초 넘게 대기한 명령을 거절합니다. 인터넷이 끊기거나 PC의 연결 확인이 45초 넘게 없으면 휴대폰 조작을 잠급니다. 새로고침 시 다시 연결하며, PC 재시작 전에 대기하던 명령은 취소하고 휴대폰에 알려 줍니다. 소리는 PC에서 재생되며 브라우저가 자동 재생을 막으면 PC의 재생 버튼을 한 번 눌러 주세요. PC 창 종료·절전 중에는 조작할 수 없습니다.

구현 참고: [Firestore 트랜잭션](https://firebase.google.com/docs/firestore/manage-data/transactions), [보안 규칙의 조건과 필드 검증](https://firebase.google.com/docs/firestore/security/rules-conditions).

참가자·리모컨 연결 주소와 리모컨 주소 입력 페이지에 공통 QR 표시를 사용합니다. 주소 변경 시 QR도 갱신하고, PC에서 연결을 종료하면 해당 QR을 숨깁니다. 외부 QR 서비스에 주소를 보내지 않고 브라우저 안에서 SVG로 생성합니다. `qrcode-generator` 2.0.4를 원본 ES 모듈과 MIT 라이선스와 함께 보관하며, 원본 출처는 [qrcode-generator](https://github.com/kazuhikoarase/qrcode-generator)입니다. 네 모듈의 흰 여백과 검정 모듈을 유지합니다.

## 문제 직접 추가

문제 보관함의 '우리 문제 직접 추가하기'에서 한 단어와 파일을 등록합니다. 이미지 PNG/JPG/WEBP/GIF 10MB, 소리 MP3/WAV/OGG/M4A/WEBM/FLAC 20MB 이하입니다. 조각 게임에는 실제 사진을 넣어 주세요. 파일은 진행자 브라우저 IndexedDB에 저장하며 클라우드 업로드나 다른 진행자 기기 공유는 하지 않습니다. 동일 게임 내 같은 정답은 중복 등록할 수 없습니다.

## DB 생성 방식

`jmp/hogwarts/docs/setup.md`의 생성 계정과 방식을 확인해 별도 프로젝트를 구성했습니다.

- 소유 계정: pskword@gmail.com
- Firebase 프로젝트: ucanon-playroom / Moyeora Playroom
- Cloud Firestore: (default), 서울 asia-northeast3, Standard, 무료 할당량
- Firebase Anonymous Authentication: 진행자·참가자 별도 세션
- Firebase Hosting, 방 소유자 기반 Firestore 보안 규칙

기존 Hogwarts 프로젝트와 DB는 변경하지 않았습니다. 결제 계정 연결과 유료 플랜 전환도 하지 않았습니다. `js/firebase-config.js`는 공개 웹 설정이며 데이터 접근은 인증과 보안 규칙으로 제어합니다. 로그인 토큰은 저장소와 배포물에 포함하지 않습니다.

## 자료

- 소리: Sound 생성 효과음 99개, 각각 5초 MP3. WAV·연속 생성 데이터는 프로젝트 외부 개인 폴더에 보관합니다. 매미를 교체하고 99개 전체의 음량을 보정했습니다. 디코딩·길이·음량·무음 및 자동 분류 점검 결과는 [소리 점검 기록](docs/audio-review.md)에 있습니다. 실제 청취 검증은 하지 못했으며, 자동 분류에서 혼동된 12개는 진행 전에 미리 듣기로 확인해 주세요.
- 겹침 그림: imagegen으로 제작한 투명 배경 입체 일러스트 100개. PNG 원본을 WebP로 인코딩했으며 최종 경로는 `assets/illustrations/*.webp`, 제작 프롬프트는 `assets/illustrations/prompts.json`입니다. 기존 사물 ID와 관리자 선택은 유지됩니다.
- 사진: Wikimedia Commons 사진 100개. 검수 후 그림·사진 모음을 교체했습니다. 저작자·원본·라이선스는 `credits.html`, `js/photo-catalog.js`, `assets/photos/*.source.json`에 표시합니다.
- 글꼴: Pretendard Variable, SIL Open Font License.

## 검증·배포

```powershell
node --test tests/core.test.mjs
$env:PLAYWRIGHT_MODULE='file:///C:/Github_Personal/ai-knowledge-system/web/node_modules/playwright/index.mjs'
node tests/browser.test.mjs
node tests/answers.test.mjs
node tests/audience-sync.test.mjs
node tests/audience-layout.test.mjs
node tests/overlap-loading.test.mjs
node tests/cached-entry.test.mjs
node tests/library.test.mjs
node tests/live.test.mjs
node tests/remote.test.mjs
npm ci --ignore-scripts
node tests/qr.test.mjs
```

실시간 테스트는 Java 21 이상과 Firebase 에뮬레이터(Auth 9197, Firestore 8187)가 필요합니다. localhost의 `?emulator=1`에서만 demo-moyeora에 연결합니다. 실제 배포 검증은 PLAYROOM_URL에 배포 주소, PLAYROOM_PRODUCTION=1을 지정합니다. 테스트는 독립된 브라우저 컨텍스트를 사용합니다.

```powershell
node scripts/stage-hosting.mjs
node ../../jmp/hogwarts/test/node_modules/firebase-tools/lib/bin/firebase.js deploy --only hosting,firestore:rules,auth --project ucanon-playroom --account pskword@gmail.com --non-interactive
```

스테이징은 앱 HTML/CSS/JS/그림/사진/MP3와 필요한 글꼴만 .hosting-public에 복사합니다. 저장소 전체나 .env, 자격 증명, 테스트·스크립트는 배포하지 않습니다.

디렉터리 형태의 게임 진입 주소에도 HTML 캐시 금지 헤더를 적용합니다. 관객 창은 명시적인 `index.html?display=1` 주소로 열며, 이전 HTML에 진행자 미리 보기 요소가 없더라도 초기화·문제 표시·동기화가 중단되지 않도록 처리합니다.

관객 화면은 화면 높이에 맞춰 정답·사진·팀 점수를 배치합니다. 정답 공개 시 사진이 남은 높이에 맞춰 줄어들며, 좁은 화면에서는 팀 점수를 아래쪽에 가로로 표시합니다. 관객 배치 테스트는 7개 화면 크기에서 세 게임의 공개 전후 및 채점 후 표시를 검사합니다.

겹침 문제는 모든 이미지의 로딩·디코딩이 끝나면 한 번에 표시합니다. 준비 중에는 사물 일부가 먼저 보이지 않으며, 실패한 이미지가 있으면 안내를 표시합니다. 이미지 불투명도는 35%입니다.
