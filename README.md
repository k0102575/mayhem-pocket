# Mayhem Pocket

광고·게임 연동 없이 필요한 증강과 빌드만 찾는 개인용 무료 칼바람 아수라장 도구입니다. React + TypeScript + Vite 화면과 C#/.NET Framework 데이터 갱신 실행기를 사용합니다.

## Windows에서 사용

Windows 10 x64, Chrome 및 .NET Framework 4.8을 기준으로 합니다. Releases의 `mayhem-pocket-v…-windows-x64.zip`을 받아 전체 압축을 풀어 주세요.

1. 처음에는 `데이터 갱신.cmd` 또는 `Mayhem Pocket Update.exe`를 실행합니다. 인터넷에서 공개 AramHex 통계, 한국어 게임 리소스를 확인·갱신한 뒤 Chrome을 열고 실행기는 종료됩니다.
2. 게임 중에는 `실행.cmd`나 이미 열린 Chrome 탭에서 챔피언 이름·초성·영문으로 검색합니다. 별도 서버나 인터넷 연결 없이 저장된 증강 및 아이템 정보를 조회합니다.
3. 최신 버전 확인이 필요하면 `데이터 갱신.cmd`를 다시 실행합니다. 갱신이 실패해도 이전 정상 데이터로 조회할 수 있습니다.

캐시와 로컬 페이지는 사용자 문서의 `mayhem-pocket/aramhex/`에 저장됩니다. 새 ZIP을 별도 폴더에 풀어 `실행.cmd`를 실행하면 정적 화면을 갱신하며 같은 저장 데이터를 유지합니다. 즐겨찾기와 테마는 고정 경로의 Chrome 로컬 저장소에 저장됩니다. 기존 ARAMGG 설정이 있으면 최초 한 번 테마와 정상 챔피언 즐겨찾기 ID만 읽어 초기값으로 가져옵니다. 오류 기록은 문서 폴더의 `cache/update.log`에서 확인할 수 있습니다.

## 개발 및 배포 검증

Node 22 이상은 개발에만 필요합니다.

```sh
npm ci
npm test
npm run build
```

Windows에서 개발용 실행 파일 또는 ZIP을 생성합니다.

```sh
npm run build:aramhex:windows
npm run package:windows
npm run check:windows
```

`dist/aramhex-windows/`는 개발용 폴더, `release/`는 ZIP 및 SHA-256 파일 경로입니다. `check:windows`는 ZIP, Framework 실행기, 캐시 및 Chrome 오프라인 조회를 검사합니다. `node scripts/verify-windows-runtime.mjs --windows10 --live`는 실제 Windows 10 PC에서 같은 검증과 공개 HTTPS 갱신도 수행합니다. [3단계 검증 문서](docs/aramhex-stage3.md)를 참고하세요.

기존 v0.1.13 서버 개발 경로 및 회귀 테스트는 이전 버전 자료 확인용으로 유지됩니다. `npm run build:legacy`로 해당 번들을 생성할 수 있고, 이전 서버 개발 명령은 `npm run dev:legacy`, `npm run start:legacy`입니다.

## 데이터 및 라이선스

통계는 [AramHex](https://github.com/czgreat/aramhex-data)의 중국 서버 공개 표본을 사용합니다. 증강 순위는 종료 시 보유 횟수 기준이며 실제 핵심 아이템 구매 조합과 신발, 한국어 이름 및 설명을 제공합니다. 게임 중 집계 및 미확인 수치는 따로 표시합니다. 한국어 리소스는 Data Dragon과 CommunityDragon에서 얻습니다.

AramHex의 CC BY-NC 4.0 조건에 따라 비상업적 용도로 사용합니다. 원본 캐시·이미지·개인 설정은 Git 및 ZIP 배포에서 제외합니다. [제3자 고지](docs/aramhex-notices.md)

## Release

패키지 버전과 일치하는 `v…` 태그를 push하면 Windows CI에서 검증과 ZIP·SHA-256을 생성하고 성공한 경우 릴리스를 게시합니다. 태그에 대응하는 `docs/releases/v….md`가 필요합니다. 일반 브랜치 및 PR의 Actions는 검증용 아티팩트만 생성합니다.

[전환 설계](docs/aramhex-migration.md) · [2단계 검증](docs/aramhex-stage2.md) · [3단계 검증](docs/aramhex-stage3.md)
