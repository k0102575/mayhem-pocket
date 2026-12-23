# AramHex 전환 3단계

## 배포 폴더와 ZIP

`npm run package:windows`는 정적 IIFE 번들을 생성하고 Windows 기본 .NET Framework C# 컴파일러로 x64 GUI 실행 파일을 빌드한 뒤 `release/mayhem-pocket-v<version>-windows-x64.zip`과 SHA-256 파일을 생성한다. ZIP 내부에는 다음 파일만 포함한다.

```text
mayhem-pocket-v<version>-windows-x64/
├── Mayhem Pocket Update.exe
├── 데이터 갱신.cmd
├── 실행.cmd
├── index.html
├── assets/
│   ├── app.<hash>.css
│   └── app.<hash>.js
├── README.md
├── THIRD_PARTY_NOTICES.md
└── THIRD_PARTY_LICENSES.txt
```

정적 페이지·라이선스·실행 파일만 사용하며 원본 통계, 아이콘, 캐시, 개인 설정, 기존 API 키는 ZIP에 넣지 않는다. 실행용 CMD의 파일 내용은 ASCII로 작성해 한국어 Windows 코드 페이지에서도 ASCII 실행 파일 이름을 사용한다. `실행.cmd`는 오프라인으로 정적 파일을 설치/갱신하고 같은 문서 경로를 연다. 진행 중인 데이터 갱신이 잠금을 보유한 경우에도 기존 페이지가 이미 설치되어 있다면 열 수 있다. 새 버전의 ZIP을 다른 폴더에 풀어 실행해도 기존 데이터 파일과 Chrome 로컬 저장소 경로가 유지된다. 기존 `settings.json`이 있는 경우 최초 설치 시 테마와 양의 정수 즐겨찾기 ID만 검증하여 초기값으로 가져오며 원본은 수정하지 않는다.

## 검증 명령

Windows에서 저장소를 열고 다음을 실행한다.

```sh
npm ci
npm run check:windows
```

실제 Windows 10 PC에서 전체 공개 데이터까지 검증하려면 다음 명령을 사용한다.

```sh
npm run build
node scripts/check-windows.mjs --windows10 --live
```

`--windows10`은 Windows 클라이언트 제품 유형, 10 계열 빌드 번호, x64 및 .NET Framework 4.8 이상의 설치 상태를 실제 OS에서 검사한다. GitHub 호스팅 Windows Server 러너의 테스트는 Windows 10 실기기 테스트와 구분한다. `--live`는 배포된 실제 실행 파일로 AramHex 공개 HTTPS 데이터 갱신 및 최신 버전 재실행, Chrome의 오프라인 화면을 추가 검사한다.

자동화는 한글·공백 경로에서 ZIP 압축 해제, SHA-256 및 파일 목록, Framework 실행 파일의 종료, 파일 해시 변경·실패 복구, 업데이트 잠금, 강제 종료, 기존 캐시의 새 버전 설치, Chrome `file://`에서 HTTP(S) 차단, 증강 5/10개 전환·검색·툴팁·아이템 탭 및 브라우저 종료 후 즐겨찾기·테마 복구를 검사한다. 테스트 중 합성 데이터와 별도 프로필을 사용하며, 제품 실행 파일의 테스트용 제공자 기능은 배포 실행 파일에 컴파일하지 않는다.

## GitHub Actions

- 일반 브랜치 및 PR: `check.yml`에서 `windows-2022`를 사용해 빌드·ZIP·Framework·Chrome 자동 검증 후 ZIP 및 SHA-256, 검증 JSON을 아티팩트로 제공한다. 수동 실행의 `live` 입력을 선택하면 실제 공개 통계 갱신도 확인한다.
- 버전 태그: `release.yml`에서 버전·릴리스 노트 일치 확인, 동일 검증과 실제 HTTPS 검증 성공 후 아티팩트의 SHA-256을 다시 검증하고 릴리스를 게시한다. 코드 변경만으로 릴리스가 게시되지 않는다.
- 실제 Windows 10: `windows10.yml`은 수동 실행 전용이며 신뢰할 수 있는 전용 self-hosted Windows 10 x64 러너가 `windows-10` 사용자 지정 라벨로 등록된 경우에만 실행된다. `main` 외의 참조는 실행하지 않는다. 게시 권한 없이 검증 JSON만 생성한다.
- 이전 상시 서버/트레이 시제품을 자동으로 빌드하고 게시하던 워크플로를 제거했다. 기존 역사적 릴리스는 수정하지 않는다.

GitHub 공개 호스팅 Windows 러너 목록에는 Windows 10 x64 클라이언트가 없으므로 실제 PC 검증은 별도로 수행한다. [GitHub 호스팅 러너](https://docs.github.com/en/actions/reference/runners/github-hosted-runners) · [Self-hosted 러너 요구사항](https://docs.github.com/en/actions/reference/runners/self-hosted-runners)

## 결과

사용자 요청에 따라 이번 작업에서는 Windows 10 실기기 검증을 별도로 진행하기로 결정했으며, macOS 환경에서 Framework 참조 어셈블리를 사용한 컴파일 및 로컬 검증을 수행했다. GitHub Actions는 커밋·푸시 없이 구성하고 정적 검사한다. 실제 Windows 호스팅 러너 실행 증거는 향후 Actions 실행 결과에서 확인한다.

### 2026-12-23 로컬 검증 실적

- macOS Apple Silicon에서 .NET 8 SDK Roslyn의 C# 5 문법 검사와 .NET Framework 4.8 참조 어셈블리를 사용하여 Windows x64 GUI 실행 파일 및 별도 콘솔 테스트 실행 파일을 컴파일했다. ZIP에는 GUI 실행 파일만 포함했다.
- 현재 패키지 버전 `0.1.13`으로 로컬 검증용 ZIP과 SHA-256 파일을 생성했다. 버전 번호나 과거 릴리스 문서는 변경하지 않았다. ZIP을 한글·공백 경로에 압축 해제하여 허용된 파일 목록, PE x64 GUI 헤더, 해시 기반 정적 파일과 SHA-256, 라이선스 파일, 두 CMD의 ASCII 내용, 한글 ZIP 엔트리의 UTF-8 플래그를 확인했다. 초기 macOS `zip`은 UTF-8 플래그 없이 이름을 기록하는 사례가 있어 명시적 UTF-8 ZIP 작성·검증 방식을 적용했다.
- 동일한 C# 코드의 .NET 8 실행 경로에서 초기 오프라인 설치, 테마·즐겨찾기 초기값 이관, 합성 입력의 최초 갱신, 동일 버전 요청 1건, 통계 파일 1개 변경 시 요청 3건, 네트워크·SHA 오류 후 데이터 해시 유지, 중복 갱신 차단 및 강제 종료 후 잠금 복구, 새 패키지의 오프라인 화면 갱신과 기존 데이터 유지에 성공했다. 합성 통계는 자동 테스트에서만 사용했다.
- 실제 AramHex 공개 HTTPS로 새로 갱신하고 동일 버전 재확인 시 `latest.json` 요청만 발생함을 확인했다. 실제 로컬 데이터는 16.24 / seq 28, 챔피언 173명, 증강 238개, 핵심 조합 511개였다.
- 설치된 일반 Chrome의 격리 자동화에서는 초기 실행 지연 및 툴팁 focus 검사 타임아웃이 발생했다. 공식 Chrome for Testing Headless Shell 159.0.8154.112를 별도 임시 프로필로 사용하여 실제 공개 데이터와 합성 입력의 `file://` 오프라인 조회, 데이터 없는 첫 실행 안내, 챔피언·증강·아이템 이름 검색, 아이콘·툴팁·5/10개 표시·탭 전환, Chrome 프로세스 종료 후 테마 및 즐겨찾기 복구를 검증했다. `navigator.onLine=false`와 원격 HTTP(S) 페이지 요청 0건을 확인했다.
- 기존 회귀 테스트 36/36 통과, TypeScript 검사 및 정적 빌드 성공, actionlint 1.7.12로 GitHub Actions 워크플로 검사 통과. GitHub Actions 실행은 커밋·푸시 이후 확인할 항목이다.

### 실제 Windows 10 PC에서 별도로 확인할 항목

개발 도구가 없는 Windows 10 x64 PC에서는 ZIP을 풀고 다음을 확인한다.

1. Chrome이 설치된 상태에서 `데이터 갱신.cmd`를 실행하고 진행 창의 상태 메시지와 브라우저 열기를 확인한다. Windows 기본 프레임워크 버전 및 서명 없는 파일에 대한 시스템 안내가 있다면 그 상태를 기록한다.
2. 갱신을 완료한 뒤 작업 관리자에서 `Mayhem Pocket Update.exe`가 종료되었는지 확인한다. 브라우저 주소가 사용자 문서 아래의 `file:///.../mayhem-pocket/aramhex/index.html`인지 확인한다.
3. 인터넷이 연결되지 않은 상태에서 `실행.cmd`를 누르고 챔피언 목록·증강·아이템 검색 및 아이콘을 확인한다. 오프라인에서 `데이터 갱신.cmd`를 실행하면 기존 데이터 사용 안내가 표시되는지 확인한다.
4. 즐겨찾기 및 테마를 바꾸고 Chrome을 완전히 종료한 뒤 같은 파일을 다시 열어 저장 여부를 확인한다.
5. 기존 데이터를 보유한 채 새 ZIP을 다른 폴더에 풀어 `실행.cmd`를 실행한다. 새 정적 화면 파일이 설치되며 기존 데이터와 Chrome 설정이 유지되는지 확인한다.

Windows 10 실제 GUI 진행 창, CMD 더블클릭, Windows Explorer 압축 해제, 기본 사용자 문서 위치, 실제 Windows에서의 Chrome 실행 및 프로세스 종료 결과는 위 검증으로 확정할 예정이다.
