# Mayhem Pocket — AramHex 전환 설계

## 1. 배경과 목표

Mayhem Pocket은 Windows 10, 단일 모니터에서 칼바람 아수라장을 플레이하는 동안 Alt+Tab으로 필요한 정보를 빠르게 확인하려고 만든 개인용 무료 프로젝트다. GitHub에 소스와 Windows 배포본을 공개한다. 광고, 추적, 게임 클라이언트 연동, OCR, 오버레이 없이 동작하는 로컬 참고 도구를 유지한다.

기존 기준 버전은 v0.1.13이다. React + TypeScript + Vite와 C#/.NET Framework 로컬 HTTP 서버로 구성되어 있다. ARAMGG는 예전에는 실제 3아이템 조합을 제공했으나 최근 버전에서는 개별 아이템 통계만 내려준다. 이미 픽률순 아이템 5개/10개 표시로 대응했지만, 게임 중 구매 경로를 파악하기 불편하다.

AramHex로 통계 출처를 전체 교체하고, C#은 데이터 갱신 실행기로 전환한다. React 화면은 서버 없이 Chrome에서 직접 여는 정적 페이지로 배포한다. 데이터 갱신 후에는 브라우저만 실행하면 모든 챔피언의 정보를 오프라인으로 조회할 수 있어야 한다.

ARAMKit의 데이터 및 한국어 리소스는 확보 가능했으나 외부 앱 재사용 조건에 대한 문의에 답변을 받지 못한 상태다. 이번 설계는 비상업적 데이터 이용 조건을 명시적으로 제공하는 AramHex 기준이다.

## 2. 확정된 UI 요구사항

| 기능 | 전환 방향 |
|---|---|
| 챔피언 검색, 목록, 즐겨찾기, 자체 티어 | 유지 |
| 챔피언 요약 탭 | 유지 |
| 실버·골드·프리즘별 추천 증강 5개 및 펼치기 10개 | 유지 |
| 챔피언별 증강 순위 탭, 검색·등급 필터 | **유지** |
| 별도 증강 도감 및 도감용 어울리는 챔피언 목록 | **제거** |
| 증강 호버 한국어 능력 설명 | 유지 |
| 소환사 주문 | 유지 |
| 스킬 순서 | 제거 |
| 핵심 아이템 빌드 | 실제 3아이템 조합으로 복원 |
| 공통 신발 | 별도 표시 |
| 아이템 상세 통계 탭, 이름·초성 검색 | 유지 |
| 챔피언별 상세 받기, 목록 받기, 도감 받기 | 하나의 데이터 갱신 실행 흐름으로 통합 |
| 별도 패치 확인 버튼, 전체 증강 미리 받기 | 제거된 상태 유지 |
| API 키, 크레딧, 서버 트레이, 서버 종료 | 제거 |
| 다크/라이트 모드, 빠른 탭 전환 | 유지 |

아이템 빌드는 요약 화면에서 한눈에 볼 수 있어야 한다. 실제 구매 순서를 제공하는 핵심 조합 최대 3줄을 신발 없이 표시한다. 개별 아이템을 임의로 이어 붙여 조합을 만드는 기존 문제를 재발시키지 않는다. AP/AD 필터는 이전 논의에서 채택하지 않았다. 빌드별 후속 구매 정보는 AramHex에서 확인되지 않았으므로 특정 구매 경로를 추정하여 표시하지 않는다. 증강 조합 참고 기능은 원본 데이터의 제공 여부와 기존 사용성을 검토한 후 유지 여부를 결정한다.

증강 순위에는 제공사 순위 대신 아래 제안한 자체 순위 기준을 적용한다. 증강 승률 표시와 정렬은 Riot 정책을 고려하여 검토한다. Riot 정책에는 증강 승률 표시 제한이 명시되어 있다. 공개 배포 전 적용 범위를 확인하고, 픽 빈도 기반 순위와 경기 수 중심으로 설계한다.

- [Riot 개발자 정책](https://developer.riotgames.com/docs/lol)

## 3. 데이터 출처와 확인 결과

### 3.1 AramHex 통계

- 저장소: https://github.com/czgreat/aramhex-data
- 형식 문서: https://github.com/czgreat/aramhex-data/blob/main/AGENTS.md
- 라이선스: https://github.com/czgreat/aramhex-data/blob/main/LICENSE (CC BY-NC 4.0, 출처 표기 및 비상업적 이용 조건)
- 최신 버전: https://raw.githubusercontent.com/czgreat/aramhex-data/main/latest.json
- 특정 스냅샷: https://raw.githubusercontent.com/czgreat/aramhex-data/data-v28/patches/16.24/normal/

공개 JSON을 직접 읽고 버전과 파일 SHA-256을 검증한다. 최신 정보는 코드에 하드코딩하지 않고 latest.json의 seq, patch, path, files 및 집계 시각을 사용한다. 가능한 경우 data-v{seq} 태그로 고정된 파일을 읽어서 여러 버전이 섞이는 문제를 방지한다.

조사 당시 16.24 / seq 28 / 2026-12-18(중국 현지 시각) 스냅샷에서 173개 챔피언, 511개 핵심 아이템 조합, 238개 증강 메타데이터가 확인되었다. 전체 통계는 평균 약 3일, 실제 빌드 파일은 약 일주일 간격으로 변경되었다. 집계 일정은 보장되지 않으며, 같은 패치 안의 통계 갱신과 빌드만 이전 패치인 경우가 존재한다.

| 파일 | 필요한 정보 |
|---|---|
| latest.json, meta.json | 버전, 집계 시점, 파일 해시, 통계 범위 |
| heroes.json | 챔피언별 games, wins, win_rate, pick_rate, rank |
| augments.json | 증강 ID, 중국어 이름, 등급 |
| hero_augments.json | 챔피언 ID → 증강 ID → games, wins, win_rate, low_sample |
| hero_spells.json | 챔피언별 소환사 주문 ID 조합과 경기 수 |
| core_builds.json | 챔피언별 최대 3개 핵심 조합, items, ordered, games, wins, pick, win |
| hero_items.json | 장비 보유 방해 증강을 제외한 완성 아이템 통계 |
| equipment_recommendation_heroes.json | 위 통계의 분모 |
| hero_item_holdings.json | 신발을 포함한 종료 시점 보유 아이템 통계 |
| equipment_heroes.json | 보유 아이템 통계의 분모 |
| item_metadata.json | 장비 분류, 신발 태그, 아이콘 및 ID 보조 정보 |

전체 통계 파일의 예상 크기는 조사 당시 약 8.3MB(압축 전)였다. 필요한 파일만 선택해 내려받는다. AramHex의 중국 서버 표본, 전체/상위 표본 및 패치 차이 등 출처의 조건은 데이터 정보에서 확인할 수 있게 한다. 핵심 조합은 상위 5% 표본을 우선하며 부족하면 전체 표본을 사용한다. 파일의 pick 또는 win을 전체 챔피언 통계의 비율로 재해석하지 않는다.

### 3.2 한국어 Data Dragon

공식 문서: https://developer.riotgames.com/docs/lol#data-dragon

- https://ddragon.leagueoflegends.com/api/versions.json
- https://ddragon.leagueoflegends.com/cdn/16.24.1/data/ko_KR/champion.json
- https://ddragon.leagueoflegends.com/cdn/16.24.1/data/ko_KR/item.json
- https://ddragon.leagueoflegends.com/cdn/16.24.1/data/ko_KR/summoner.json

위 URL의 버전은 조사 예시다. 실제 통계와 맞는 게임 리소스 버전을 선택한다. 챔피언·아이템·주문의 숫자 ID로 한국어 명칭과 아이콘을 연결한다. 전체 핵심 빌드에 등장한 아이템 ID 76개가 한국어 item.json과 연결되는 것을 확인했다. 전체 개별 아이템 및 주문 ID의 매핑도 개발 초기에 검증한다. Data Dragon의 일반 주문과 모드 전용 주문은 필요한 경우 CommunityDragon의 게임 데이터로 보완한다.

### 3.3 한국어 CommunityDragon 증강 데이터

문서: https://github.com/CommunityDragon/Docs/blob/master/assets.md

16.24 기준 공개 파일:
- https://raw.communitydragon.org/16.24/plugins/rcp-be-lol-game-data/global/ko_kr/v1/cherry-augments.json
- https://raw.communitydragon.org/16.24/game/maps/modespecificdata/kiwi.bin.json
- https://raw.communitydragon.org/16.24/game/ko_kr/data/menu/en_us/lol.stringtable.json

cherry-augments.json으로 증강 ID, 한국어 이름, 등급, 아이콘 경로를 얻는다. summaryDescription 필드는 조사 대상 238개 전부 비어 있었다. 대신 kiwi.bin.json의 AugmentData/AugmentPlatformId에 정확한 DescriptionTra와 AugmentTooltipTra 키가 존재한다. 이를 한국어 stringtable의 entries(소문자 키)와 연결한다.

실제 확인 결과:
- AramHex 증강 238개 전체의 한국어 이름 연결 성공.
- KIWI 모드의 AugmentData 정의 및 한국어 설명 키 연결 238/238 성공.
- 설명 중 127개에 @변수@ 형식의 수치 치환이 필요함.
- RootSpell이 가리키는 SpellObject의 mSpell.DataValues 및 mSpellCalculations 등에 수치가 존재함.
- 예를 들어 ID 3048 튕기는 꿀벌은 DescriptionTra가 BouncingBees_Description이고 RootSpell에 ADPerMilestone 값 30이 있다. 계산 필드로 표현된 수치도 있으므로 단순 숫자 치환만으로 모든 설명이 완성되지는 않는다.
- 일반 Arena용 cdragon/arena/ko_kr.json은 조사 대상 238개 ID와 겹치지 않아 사용할 수 없다.

수치 처리 설계:
1. 원본 증강 ID에 대응하는 한국어 설명 키로 연결한다. 이름 유사도에 의존하지 않는다.
2. @변수@, {{ 번역 키 }}, 게임 텍스트 태그를 안전하게 처리한다. 데이터에 근거가 있는 수치만 치환한다.
3. 레벨 범위 값, 백분율 변환, 계산식, 동적 게임 상태 수치는 구분한다. 모든 계산식을 한꺼번에 구현하지 말고 실제 쓰이는 유형부터 검증한다.
4. 미해결 값은 적절한 한국어 안내와 함께 표시하거나 수치 부분을 생략한다. 추측한 수치, 잘못된 모드의 설명, 미처리 변수 문자열을 일반 사용자에게 노출하지 않는다.
5. 한국어 설명이 원본에 없거나 검증되지 않은 경우 설명 미제공 상태를 표시한다. 이전 API 캐시의 설명을 사용할 경우 기준 버전을 구분한다.
6. 아이콘은 문서의 경로 변환 규칙을 적용하여 로컬에 저장한다. 소스·버전·라이선스를 확인하고 배포 ZIP에 외부 이미지나 원본 통계 캐시를 넣지 않는다.

이 작업은 실제 마이그레이션의 첫 번째 검증 대상이다. 238개 텍스트 연결은 확인되었으나 정확한 수치까지 완성했다는 의미는 아니다. 대용량 원본 문자열/맵 JSON은 게임 리소스 버전이 바뀔 때만 받고, 화면에는 필요한 추출 데이터만 저장한다.

## 4. 추천 순위 및 통계

### 증강

기본 설계는 픽 빈도 기반이다. 동일 챔피언의 동일 등급 증강을 games 내림차순으로 정렬하고, low_sample 표본은 추천 목록에서 제외한다. 게임 수가 같은 경우 ID 기준으로 안정적인 순서를 유지한다. 등급별 5개/10개를 표시한다. 별도 증강 순위 탭에서도 같은 순위 기준을 사용하며 이름/초성 검색, 등급 필터를 유지한다.

AramHex의 games는 게임 종료 시 보유한 횟수다. 제공된 횟수를 정확한 선택 확률 또는 제시 횟수 대비 픽률로 해석해서는 안 된다. 비율이 필요하면 해당 챔피언 전체 출전 수를 분모로 계산한 '보유율'이라고 명시한다. 작은 표본 및 특정 증강의 변환/소멸에 따른 통계 편향을 원본 메타데이터 기준으로 처리한다. 라이선스와 Riot 정책의 조건을 반영한다.

### 챔피언 / 소환사 주문 / 아이템

- 자체 티어는 기존 v0.1.13 계산 방식을 유지하고 승률 출처를 AramHex heroes.json으로 변경한다. 목록과 상세 헤더를 동일한 데이터로 갱신한다.
- 주문은 챔피언별 주문 조합을 충분한 표본의 사용 빈도순으로 보여준다.
- 핵심 빌드는 provider가 제공한 최대 3개 조합을 사용한다. 후속 UI 개선에서는 제공된 조합을 픽률 내림차순, 동률일 때 게임 수 내림차순으로 표시한다. ordered가 true인 경로만 실제 구매 순서로 표시한다. 조합으로만 집계된 데이터에 구매 순서를 부여하지 않는다. 표본 수, 출처 버전 및 통계 범위를 구분한다.
- 아이템 상세는 hero_items.json의 games를 equipment_recommendation_heroes.json의 해당 챔피언 games로 나누어 보유율을 산출한다. 신발은 별도로 hero_item_holdings.json과 equipment_heroes.json을 사용한다. 원본 통계가 없거나 분모가 0이면 값을 미제공으로 처리한다.
- 동일 패치의 개별 아이템과 빌드가 서로 다른 집계 범위를 사용할 수 있으므로 합산하거나 조건부 후속 구매 비율을 추정하지 않는다.

## 5. 데이터 갱신과 실행 구조

```text
AramHex / Data Dragon / CommunityDragon
                 ↓
        C# 데이터 갱신 실행기
                 ↓
       버전 확인·다운로드·검증
                 ↓
       ID 매핑·한국어 데이터 결합
                 ↓
      로컬 데이터 및 아이콘 저장
                 ↓
          React 정적 페이지
                 ↓
         Chrome 오프라인 조회
```

- C# 실행기는 HTTP 서버를 구동할 필요 없이 HTTPS 요청을 직접 수행한다. Windows 기본 .NET Framework/WinForms 실행 구조를 재사용할 수 있다.
- 최신 버전 확인 → 변경된 파일 수집 → ID 연결 및 검증 → 새 데이터 게시 → 화면 열기 → 프로세스 종료.
- 갱신 실행기 1개만 실행할 수 있도록 하고, 실패하면 이전에 완성한 정상 스냅샷을 유지한다. 일부 파일만 새 버전으로 반영되지 않도록 완성된 스냅샷 단위로 교체한다.
- 전송된 파일들의 SHA-256과 데이터 버전을 검사한다. 응답 오류, 중단, 잘못된 JSON, 버전 변동을 처리한다.
- 이미 갱신된 데이터 파일은 중복 다운로드하지 않는다. 처음 실행에서 오프라인이면 데이터 없음 안내를 표시한다.
- 기존 ARAMGG 데이터/키/설정은 사용자 데이터이므로 임의 삭제하거나 새 캐시와 섞지 않는다. 새 구조로 전환하는 데 필요한 설정만 검증해서 가져올 수 있게 한다.

### 파일 배치와 정적 웹 빌드

배포 ZIP 예시:

```text
Mayhem Pocket/
├── 데이터 갱신.exe
├── 실행.cmd
├── index.html
├── assets/
│   ├── app.js
│   └── app.css
└── THIRD_PARTY_NOTICES.txt
```

실사용 웹과 데이터는 사용자 문서 아래 고정 경로(예: Documents/mayhem-pocket/aramhex/)에 설치하거나 복사한다. 릴리스 폴더를 삭제·교체해도 캐시가 유지되어야 한다.

```text
Documents/mayhem-pocket/aramhex/
├── index.html
├── assets/
├── data/
│   ├── version.json
│   ├── mayhem-data.js
│   └── images/
└── cache/
    └── 원본 JSON, 파일 해시, 버전별 데이터
```

일반 Vite 번들의 ESM 모듈과 fetch('data.json') 방식은 Chrome의 file:// 환경에서 CORS 제한을 받을 수 있다. 개발 중에는 Vite 개발 서버를 쓸 수 있지만 릴리스 실행에는 필요 없어야 한다.

- 정적 React 번들을 일반 script로 실행 가능한 단일 파일(IIFE 등)로 구성한다. CSS·이미지 경로는 상대 경로를 사용하고 런타임 모듈 import와 HTTP API 호출을 제거한다.
- C#은 결합한 데이터를 JSON 직렬화하여 별도의 고정 JS 파일에 안전하게 기록한다. 예: window.MAYHEM_DATA = {...}; 데이터 파일을 먼저 로드하고 React 번들을 실행한다. 데이터와 앱의 스키마 버전을 검증한다.
- Chrome 기본 보안 설정에서 index.html 직접 열기가 동작해야 한다. 별도 옵션으로 브라우저 보안을 끄는 방식은 사용하지 않는다.
- 즐겨찾기와 테마 저장은 고정 file 경로에서 실제 Chrome 동작을 검증한다. file:// localStorage는 브라우저별 동작이 보장되지 않으므로 실패 시 저장 방식에 대한 별도 설계가 필요하다. 챔피언/탭은 앱 재실행 때 기본 상태로 초기화한다.
- 게임 중에는 외부 통계·이미지 요청 및 서버가 없어도 전체 검색과 화면 조회가 가능해야 한다.

참고:
- https://main.vite.dev/guide/troubleshooting.html
- https://developer.mozilla.org/en-US/docs/Web/HTTP/Guides/CORS/Errors/CORSRequestNotHttp
- https://developer.mozilla.org/en-US/docs/Web/API/Window/localStorage

## 6. 단계별 개발 및 검증

### 1단계 — 최소 시제품

전체 기능을 한 번에 갈아엎기 전에 핵심 전제를 실제 데이터로 확인한다.

- 기존 릴리스 상태에서 작업을 시작한다. 새 작업 브랜치/시제품으로 진행하고 기존 릴리스 사용에 영향을 주지 않는다.
- AramHex 버전 확인, 고정 스냅샷 다운로드, 해시 검증, 한국어 ID 연결.
- 이즈리얼, 애쉬, 카이사, 블라디미르, 올라프를 포함한 실제 통계 입력 검증.
- 한국어 증강 설명 전체 매핑과 수치 치환 유형의 검증 결과 기록.
- 실제 Chrome에서 file://로 React와 데이터 파일을 로드하고, 네트워크 없이 챔피언 전환·검색·아이콘·툴팁이 되는지 확인.
- 고정 경로에서 테마/즐겨찾기를 저장하고 재실행했을 때 유지되는지 확인.

### 2단계 — 시제품 검증 후 전체 UI 이식

- C# 갱신 UI와 로컬 캐시/버전 관리 완성.
- 요약·증강 순위·아이템 상세 탭 이식. 별도 증강 도감과 스킬 순서는 제거.
- 실제 구매 조합과 신발 별도 표시, 한국어 증강 설명, 빈 데이터 처리 검증.
- 검색/테마/즐겨찾기/10개 보기/탭 전환 UX 회귀 확인. v0.1.13에서 수정했던 5개·10개 전환 후 증강 탭 깨짐도 반드시 확인.

### 3단계 — 배포 준비

- Windows 10 기본 .NET Framework 환경에서 갱신 성공/오류/중단/중복 실행/프로세스 종료 검증.
- 이미 최신 데이터면 중복 다운로드하지 않는지 확인. 업데이트 실패 시 기존 웹 조회가 계속되는지 확인.
- 브라우저만 실행 중이고 상시 서버가 남지 않는지 확인.
- Windows ZIP 빌드/압축 해제/실행/오프라인 조회/새 버전 설치 시 캐시 유지 검증. 기존 CI 테스트를 변경된 정상 동작에 맞춰 갱신한다.
- GitHub 무료 비상업 배포의 출처 표기 및 데이터 라이선스 고지. 원본 캐시·API 키·개인 설정·이미지는 커밋/배포에서 제외한다.
- 검증된 시제품 화면과 결과를 사용자에게 보여주고 기존 버전과 비교한다. 커밋·푸시·릴리스는 사용자 요청에 따라 한다.

## 7. 변경 범위와 결정 기록

이 문서는 전환 개발을 위한 설계와 조사 결과다. 작성 시점에는 기능 코드와 배포본을 변경하지 않았다. 기존 서버와 데이터의 분리, 증강 도감 제거 및 챔피언별 증강 순위 탭 유지, 한국어 설명 유지, 스킬 순서 제거, AramHex 전체 통계 전환, C# 갱신 실행기, 정적 Chrome 조회가 핵심 결정이다.

추천 순위의 표본 세부 기준, 수치 처리 지원 범위, file://의 설정 저장 방식은 실제 시제품에서 검증 후 확정한다. 기능 삭제·추가나 사용자 흐름 변경이 필요한 경우 사용 목적을 기준으로 영향과 대안을 설명하고 사용자의 의견을 확인한다.

## 8. 2단계 구현 결과

C# 갱신 실행기와 정적 React 화면, 캐시 구조 및 증강 수치 처리의 실제 검증 결과는 [aramhex-stage2.md](aramhex-stage2.md)에 기록했다. 1단계에서 사용한 Python 시제품은 비교·검증 데이터 재현용이며 Windows 실행에는 필요하지 않다.

## 9. 3단계 배포 및 검증

[aramhex-stage3.md](aramhex-stage3.md)에 Windows ZIP 배치, 릴리스 CI, 실제 Windows 10 검증 명령과 환경별 결과를 기록한다.
