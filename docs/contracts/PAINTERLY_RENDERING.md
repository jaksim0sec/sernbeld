# Painterly Anime v1 — 세른벨드 표준 셰이더

사용자가 선택한 `sernbeld-shader-lab.html`의 실험 모드(SERN_PAINT)를 자연 환경의 시각 기준으로 삼는다. 플레이어의 기존 얼굴·헤어 등 표현과 해골의 회화적 명암을 모두 보존하면서 공통 조명과 색채 언어를 공유한다. 표준의 원본은 [painterly-standard.js](../../src/render/materials/painterly-standard.js)이며, 게임 및 모션랩에 T2–T3 연결했다. 시각·기기·성능 승인은 미완료다. 사용자 피드백에 따라 인간 피부·얼굴·눈·머리카락은 기존 애니메이션 셰이더를 그대로 유지하며 월드의 회화적 finish 적용 대상에서 제외한다.

## 공용 계약

- 공용 조명: `paintLight(wp,bp,alb,N,sh,ao,eN,p)`. 월드 위치 wp, 표면에 고정된 좌표 bp, display-space RGB 기본색 alb, 월드 단위 법선 N, 그림자 sh, AO ao, 경계 보정 eN, 재질 가중치 p(붓질, 청보라 암부, 따뜻한 경계띠, 상하 반사광). 정적 월드는 bp=wp, 움직이는 모델은 bind/rest-local 좌표를 사용한다.
- 공용 대기/색보정: `paintAtmos(col,wp,p)`, p=(회화적 안개, 색보정). 공통 태양 방향·시간대·하늘색·안개·최대 4개 근접 조명과 기존 수중 흡수를 공유한다. 하늘/지면 반사와 거리감을 포함한다.
- 물 표면 전용 `PAINTERLY_WATER_GLSL`은 계단형 반사·반짝임·수심 색띠를 제공한다. 물의 지형 마스크, 거품, 투명도 및 수중 처리 등은 기존 표면 구현에 남긴다.
- 기존 게임의 shared uniform 객체를 `createPainterlyEnvironment(T,shared,options)`에 연결하여 동일한 값과 갱신 경로를 공유한다. 별도 시간/조명 엔진을 만들지 않는다. uNoise는 기존 노이즈 텍스처를 연결해야 한다. 실험실 거리 배율 5는 스케일 검증 전 운영 월드 강제값이 아니다. 램프 위치/강도 선택은 기존 장면의 책임이다.
- 모든 조명 계산은 연구실과 동일한 display-space RGB 계약을 따른다. linear glTF/Three 기본색과 텍스처는 최종 조명 입력 직전에 한 번만 display RGB로 변환한다. 이미 display-space인 월드 표면색은 다시 변환하지 않는다. 별도의 톤매핑이나 색변환을 이중 적용하지 않는다.
- `createPainterlyMaterial`은 일반 불투명 diffuse 재질의 출발점이다. 피부의 얼굴 마스크·볼터치·눈, 헤어의 이방성 반사·결은 기존 전용 셰이더와 기존 색공간 출력을 유지한다. 금속의 고유 반사, 의상 마스크, 투명·발광 및 기존 rig/shadow/LOD 기능은 전용 표면 계층에 유지하고 적합한 표면만 공용 함수를 호출하도록 통합한다. generic factory가 모든 기존 재질의 대체품이라는 의미는 아니다. sRGB UV0 기본색 텍스처와 vertex color의 linear 입력만 지원 대상으로 한다. 각 캐릭터/장비에 재질을 매 프레임 생성하지 않는다.

## 재질 프로파일

world는 실험 모드 100% 강도를 보존한다. bone, cloth, leather, metal, creature의 강도는 초기 시안이며 사용자 승인 전 확정하지 않는다. skin/hair 공용 프로파일은 실험용으로만 남기고 인간 런타임에는 적용하지 않는다. `applyPainterlyCharacterFinish`는 skin/hair를 변경하지 않는다. 피부·헤어의 환경 적응이 필요하면 기존 셀 경계와 색을 보존하는 별도 제한적 조명 모델을 시각 비교 후 승인받는다. 뼈 및 일반 월드 재질은 기존 회화적 강도, 자연은 full-strength를 유지한다. Studio 셔츠·카라·바지는 원본 linear RGB에 중성 2톤 밝기(.72~1)와 공용 시간대 밝기(.60~1)를 곱하고 기존 colorspace_fragment를 한 번만 적용한다. 월드 색보정, 컬러 안개, 수중 착색 및 재조명은 의상 전용 finish에서 제외한다. 직물·주름·봉제·가림과 generic cloth 프로파일은 유지한다. 수치는 실제 시각 승인 전 임시값이다. 원본 모델의 색상·형상·UV를 임의 변경하지 않는다. 환경 공통값과 표면별 특성의 경계를 유지한다.

## 통합과 승인

[RENDER-001](../tasks/active/RENDER-001.md)을 따라 실제 지형/풀/수면 및 원본 캐릭터/해골을 한 장면에서 비교한다. world profile의 기준 화풍 보존, 원본 얼굴/머리/뼈 색채, 시간·공간에 맞는 조명, 색공간 중복/붓질 미끄러짐 여부, 장착·스키닝·수중·bake·LOD·그림자 회귀와 모바일 실측을 검증한다. 전체 런타임 교체 전에 시각 평가를 받는다.

## 건축 표면 규격

[Broken-color Oil v1](ARCHITECTURE_BROKEN_COLOR.md)은 승인된 건축 텍스처와 조형의 별도 공용 표면 계약이다. 기존 자연/캐릭터 조명 및 색공간은 유지하고, 건축 GLB의 표준 PBR과 공용 근접 광원 풀을 사용한다. 원본 연구 조명식의 실제 게임 동등성은 검증 전 확정하지 않는다.
