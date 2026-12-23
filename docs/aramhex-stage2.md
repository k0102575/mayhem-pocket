# AramHex 전환 2단계

## 개발 실행

Windows에서 의존성을 설치한 후 `npm run build:aramhex:windows`를 실행한다. .NET Framework 기본 C# 컴파일러로 `dist/aramhex-windows/Mayhem Pocket Update.exe`와 정적 화면을 생성한다. 배포용 ZIP, 릴리스 및 기존 패키징 전환은 3단계에서 검증한다.

- `데이터 갱신.cmd` 또는 `Mayhem Pocket Update.exe`는 진행 상태를 표시하며 공개 데이터 확인·갱신 후 Chrome에서 화면을 열고 종료한다.
- `실행.cmd`는 `--open-only`로 저장된 페이지를 열며 통계를 확인하거나 다운로드하지 않는다.
- 최초 실행에서 인터넷 연결이 실패하면 저장 데이터 없음 안내가 표시된다.
- 실패 및 자세한 오류는 사용자 문서 경로의 `cache/update.log`에 기록된다.

Windows 기본 저장 경로는 `Documents/mayhem-pocket/aramhex/`다. 이 독립 경로에서 기존 ARAMGG 데이터와 키를 읽지 않는다. 동일 경로의 `index.html`에 Chrome의 테마와 즐겨찾기가 저장된다. 필요 시 개발용 `--root <path>`, `--web <path>`, `--no-browser` 옵션으로 격리 검증한다.

### 저장 구조

```text
Documents/mayhem-pocket/aramhex/
├── index.html
├── assets/
│   ├── app.<content-hash>.js
│   └── app.<content-hash>.css
├── data/
│   └── mayhem-data.js
├── cache/
│   ├── objects/          AramHex SHA-256 이름의 원본 JSON
│   ├── resources/        버전 경로를 포함한 URL 해시의 한국어 JSON·PNG와 SHA-256 파일
│   ├── published.json    현재 데이터 버전, 변환기 버전, 게시 파일 SHA-256
│   ├── augment-audit.json
│   └── update.log
└── update.lock
```

AramHex `latest.json`에서 seq, patch, path, 파일 SHA-256·크기를 확인한다. 필요한 원본 11개를 해당 seq 태그에서 수집하고 해시·크기가 맞는 기존 객체 캐시는 재사용한다. 이전 통계와 같은 키의 변경된 파일은 새 해시 이름으로 저장한다. 통계 버전에 적합한 Data Dragon 및 CommunityDragon 리소스를 결합하며, 핵심 빌드 패치가 다른 경우 그 패치의 아이템 이름과 아이콘을 별도로 사용한다. 공유 아이콘 URL은 한 번만 받는다.

모든 ID 매핑과 아이콘 수집을 완료한 뒤 스냅샷 버전, 데이터, 이미지 data URI를 포함한 `mayhem-data.js`를 임시 파일에 기록하고 원자적으로 교체한다. 실패 시 이전 정상 파일이 계속 사용된다. 게시 상태 파일이 손상되거나 게시와 상태 기록 사이에 중단되면 다음 갱신에서 검증된 원본 캐시로 다시 생성한다. 동일 버전 및 유효한 게시 파일이면 latest.json만 확인한다. 독점 파일 잠금으로 동시에 갱신하지 않도록 한다. 앱 번들의 이름도 내용 해시로 구분하며 안정된 `index.html` 경로는 유지한다.

정적 HTML의 Content Security Policy가 HTTP(S) 스크립트·이미지·연결을 차단한다. 화면은 일반 스크립트의 IIFE 번들과 로컬 데이터만 읽는다. C# 갱신 프로세스와 상시 서버 없이 전체 조회가 가능하다.

## 증강 설명

KIWI AugmentData ID로 DescriptionTra 및 AugmentTooltipTra를 두 형태 모두 사용한다. 자세한 툴팁은 실제 설명 키와 수치 출처를 기록한다.

- 일정한 DataValues 및 명시된 템플릿 배율
- 대소문자를 정규화한 FNV-1a BIN 해시 계산 키
- 숫자와 일정한 named data value, 명시된 상수 배율, 백분율 표시
- 레벨별 선형 보간의 원본 시작/종료 값
- 능력치 기반의 명시된 계수는 해당 능력치 비율·합산식으로 표시 (실제 게임 상태의 최종 결과는 계산하지 않음)
- 명시적으로 Q/W/E/R이 구분된 강화 증강 네 가지는 스킬명 연결
- 게임 중 통계 변수는 `[게임 중 집계]`, 미지원 계산과 스킬은 미확인 표시

계산 유형과 능력치 인덱스 매핑은 [LoL Meta Wiki GameCalculation](https://meta-wiki.leaguetoolkit.dev/classes/gamecalculation/) 및 [IGameCalculationPartWithStats](https://meta-wiki.leaguetoolkit.dev/classes/igamecalculationpartwithstats/)의 정의와 실제 KIWI JSON을 대조했다. 확인된 상수와 계수만 표시한다. 원거리/근거리 분기와 특수 계산, 일부 동적 주문 및 퀘스트 변수는 추가 검증 대상이다.

## 검증 결과 (2026-12-23)

- .NET 8 SDK로 C# 실행기를 빌드하여 macOS에서 공개 HTTPS 다운로드 및 실제 ID 결합을 실행했다. 통계 11개, 챔피언 173명, 증강 238개, 실제 구매 조합 511개, 표시 아이콘 532개(고유 이미지 URL 491개)를 확인했다.
- 원본 설명 127개에 `@변수@`가 있었고 104개(1단계 82개)의 모든 변수를 처리했다. 번역 키까지 포함한 요약 238개 중 194개는 미해결 변수가 없다. 상세 툴팁의 게임 중 집계값을 제외하고도 82개에 미해결 값이 존재한다.
- 보석 건틀릿(치명타 확률 25% + 주문력 1당 0.045%), 거석상의 용기(레벨별 150~450 + 최대 체력의 4%), 사악한 정신(레벨별 주문력 20~80), 승리를 위한 회전(궁극기 피해 50%)을 확인했다.
- 실제 최신 버전 연속 실행에서 추가 데이터 및 이미지를 받지 않고 latest.json 요청 1건으로 종료했다. 변환기 갱신은 원본 캐시를 이용해 latest/버전 목록 2건만 요청했다.
- 캡처한 공개 데이터로 변경 파일 1개, SHA 오류, 네트워크 오류, 손상된 게시 상태 복구를 재현했다. 새로운 통계 원본 1개 변경 시 latest, 변경 통계, Data Dragon 버전 목록 3건만 요청하고 갱신했다. 해시 오류나 네트워크 오류 시 게시된 파일의 SHA-256이 바이트 단위로 동일했다. 갱신 프로세스가 잠금을 보유한 상태에서 중복 실행을 거부했고, 갱신 중 프로세스를 종료해도 데이터 해시가 유지되며 다음 실행에서 잠금이 정상 복구됨을 확인했다. 변경된 테스트 매니페스트는 합성 검증에만 사용했다.
- 실제 Chrome에서 `dist/aramhex-live/index.html`을 열고 173명 목록과 이즈리얼의 주문 2쌍, 등급별 증강 5개, 핵심 구매 경로 3줄, 신발 3개를 스크롤 없이 동시에 확인했다. 10개 보기 후 증강 탭 전환, 보석 건틀릿 툴팁, 아이템 통계 및 초성 검색도 확인했다.
- .NET Framework 4.8 참조 어셈블리와 C# 5 문법으로 Windows x64 실행 파일을 컴파일했다. macOS에서 데이터 갱신 실행기 프로세스 종료 및 잠금을 검증했으며, 실제 Windows 10에서 WinForms 진행 창, 잠금, 프로세스 종료, 설치 경로, Chrome 완전 종료 후 재실행, ZIP 검증은 3단계에서 수행한다. TypeScript 검사, IIFE 정적 빌드, 기존 회귀 테스트 36/36을 통과했다.

검증용 .NET 8 빌드는 `dotnet build launcher/AramHex/AramHex.csproj`로 컴파일할 수 있다. `node scripts/verify-aramhex-updater.mjs <dotnet> <MayhemPocket.AramHex.dll>`로 1단계 공개 스냅샷 캐시를 이용한 재현 검증을 실행한다. 실제 Windows 파일은 `dist/aramhex-windows/` 개발 폴더에서 확인할 수 있다.

공개 데이터의 출처와 라이선스는 [AramHex 고지](aramhex-notices.md)를 참고한다. 통계와 이미지 캐시는 저장소 또는 배포에 포함하지 않는다.
