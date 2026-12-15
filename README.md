# SERNBELD / 세른벨드

스토리에 얽매여있는 NPC들
정해져있는 스킬 트리
정해져 있는 플레이 흐름
내가 주인공인 비현실적인 스토리들

세른벨드는 다릅니다!

자유롭고 광활한 월드를 탐색하고, 건축, 성장 해보세요!!

개발은 [AGENTS.md](AGENTS.md)에서 시작한다. 공용 제작 화면은 저장소의 HTTP 서버에서 [개발 스튜디오](tools/dev/index.html)를 연다.

## 실행
정적 HTTP 서버에서 `index.html`을 연다. 예: `python -m http.server 8000` 또는 GitHub Pages.
`file://` 직접 실행 시 GLB 및 외부 SVG 아이콘 로딩이 브라우저 정책에 의해 차단될 수 있다.

## 오프라인 PWA
HTTPS(GitHub Pages 등) 또는 localhost에서 접속하면 `sw.js`가 오프라인 게임 파일을 저장해.
최초 접속을 온라인에서 완료하면 설치 후 네트워크가 없어도 다시 실행할 수 있어.
온라인에서는 새 버전을 캐시보다 우선하고, 파일 변경이 감지되면 **업데이트** 버튼으로 안전하게 새로고침할 수 있어.
자세한 내용과 테스트 범위는 [docs/PWA.md](docs/PWA.md)를 참고해.

## 구조
- `index.html`: 게임 DOM과 화면 진입점
- `styles/`: HUD·메뉴·지도·반응형·디자인 토큰 CSS
- `styles.css`: 기존 호환용 CSS 진입점
- `assets/ui-icons.svg`: 11종 공용 UI 아이콘, HTML에서 15번 사용
- `assets/kael-cutstone-v7.glb.gz`: 압축 3D 에셋
- `assets/models/characters/female-base-v1.mesh.json`: 독립 여성 스키닝 에셋. 실제 게임의 남녀 기준은 `assets/models/characters/studio-v1.json.gz`
- `src/render/materials/standard-skin.js`: 사람 캐릭터용 표준 2톤 툰 스킨 재질
- `src/entities/character/`: 여성 기본 모델 로더 및 공용 모델·스킨 레지스트리
- `src/core/`: 독립 ES 모듈로 구현한 공통 사건·활성 엔티티 식별·혼합형 아이템 보관 기반
- `src/`: 재조립 가능한 JS 번들 **소스 조각**. 독립 ES 모듈은 아님 (`src/core/`는 예외)
- `game.js`: 기존 게임을 실제로 실행하는 단일 번들 (분리 전후 유지)
- `tools/build-game.mjs`: JS 소스 재조립과 바이트 동일성 검증
- `tests/webgl-smoke.mjs`: main/리팩터링 브랜치 Chromium WebGL 비교 스크립트
- `세른벨드_게임_컨셉_종합.md`: 방향 기획 문서, 예시는 콘텐츠의 상한선이 아님

자세한 설명과 제약은 [docs/STRUCTURE.md](docs/STRUCTURE.md) 참고.

캐릭터 모델, 표준 피부 및 사용법은 [docs/CHARACTERS.md](docs/CHARACTERS.md) 참고. 첫 접속에서 만든 캐릭터가 플레이어 몸체로 연결되고, NPC도 같은 모델과 개별 얼굴 설정을 사용한다. 이동 메뉴의 설정에서 시점을 전환하거나 캐릭터를 다시 편집할 수 있다.

캐릭터 생성기는 [`src/entities/character/studio.html`](src/entities/character/studio.html)과 `studio-ui.css`로 구성되어 있다. 기본 모드에서는 외형 프리셋·눈·입·색상·장식을 고르고, 세부 조정 모드에서는 얼굴 비율·관절·설정 파일을 다룬다. **UI 신규 개발과 개편 전에는 [UI/UX 설계 지침서](docs/UI_UX_DESIGN_GUIDELINES.md)를 먼저 확인한다.**

## 검증
```bash
node tools/build-game.mjs --check
node --check game.js
node tests/foundation.mjs
node tools/optimize-characters.mjs   # studio-v1.json.gz가 바뀌면 캐릭터 LOD 재생성
node tests/studio-model.mjs
```

[검증·통합 기준](docs/validation/VALIDATION_POLICY.md)에 분야별 명령과 main 배포 기준이 있다.

## 주의
이 구조화 단계에서는 기존 대형 번들의 실행 순서와 JS 스코프를 변경하지 않는다. 원본 빌드 소스가 확보되면 본격적인 독립 ESM 모듈화로 이행한다.
