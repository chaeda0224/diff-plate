# diff.plate Layer SVG Spec v1

기준 표·그림을 AI가 구조적으로 판독해 `diff.plate`에서 100% 직접 편집 가능한 규약형 레이어 SVG로 생성하기 위한 표준 명세입니다.

## 1. 워크플로우 개요

1. 사용자가 기준 표·그림(텍스트 요약, 마크다운 표, 캡처 설명 등)을 AI에 제공합니다.
2. AI는 정보 구조를 판단하고 본 명세(`diff.plate Layer SVG Spec v1`)를 준수하는 순수 `<svg>` 코드를 생성합니다.
3. 사용자는 `diff.plate`에서 `⌘V`(또는 `Ctrl+V`)로 클립보드 SVG를 바로 붙여넣거나 파일·붙여넣기 패널로 불러옵니다.
4. `diff.plate`는 `layer-*` 레이어, `data-dp-group` 그룹, `data-from`/`data-to` 동적 연결선을 자동 분해해 레이어 트리·그룹 이동·화살표 자동 추종·프리플라이트 검수·SVG/PNG 출력을 제공합니다.

## 2. 캔버스 및 인쇄 가독성 규약

| 항목 | 규약 기준 | 비고 |
| --- | --- | --- |
| 좌표계 (`viewBox`) | `viewBox="0 0 600 H"` (쉼표 표기 `0,0,600,H` 호환) | 표준 폭 600px 고정, 높이 `H`는 80~2400px |
| 지면 배경 | 최하단 흰 지면 `#ffffff` | A4 보고서 인쇄 지면 절대 잠금 |
| 본문 글자 크기 | `>= 15px` (권장 `16px`, 제목 `18~26px`) | 90mm 축소 시 `>= 7.5pt`, 160mm 전폭 시 `>= 9pt` 확보 |
| 카드 테두리 선 굵기 | `>= 1.5px` | 75~160mm 인쇄 시 `>= 0.5pt` 유지 |
| 주 화살표 선 굵기 | `2.6~3.2px` | 흐름 가독성 및 흑백 인쇄 대비 확보 |
| 노치 화살촉 크기 | `10.5~12px` | `diff.plate` 동적 연결선 렌더러가 자동 생성 |
| 텍스트 요소 형식 | `<text>` 및 `<tspan>` 유지 필수 | 텍스트를 `<path>` 아웃라인으로 변환 금지 |
| 흑백 인쇄 3중 구분 | 명도 대비 + 번호/코드 + 선종(실선/파선/점선) | WCAG 본문 `>= 4.5:1`, 큰 제목 `>= 3.0:1` |
| 보안·공개 위생 | 외부 URL, `<script>`, `on*`, `<foreignObject>`, PII 금지 | 이메일, 전화번호, 개인식별번호, 7자리 이상 연속 숫자 금지 |

## 3. 최상위 의미 레이어 (`<g id="layer-*">`)

최상위 `<svg>` 직속 자식은 의미 단위 `<g id="layer-...">`로 구성합니다. 렌더링 순서는 아래에서 위로 쌓입니다.

- `<g id="layer-bg" data-dp-label="배경·프레임">`: 흰 지면, 구획 배경 면, 외곽 프레임, 구분선
- `<g id="layer-connectors" data-dp-label="연결선·화살표">`: 그룹 간 동적 연결선 (`data-from`, `data-to` 보유)
- `<g id="layer-cards" data-dp-label="카드·항목">`: 단계 카드, 비교 블록, 성과지표 카드 묶음
- `<g id="layer-labels" data-dp-label="제목·라벨">`: 도식 제목, 부제, 섹션 머리말, 범례
- `<g id="layer-annotations" data-dp-label="주석·콜아웃">`: 강조 콜아웃, 조건 분기 안내, 각주

필요 시 사용자 정의 레이어(`<g id="layer-matrix" data-dp-label="성과 매트릭스">`)를 추가할 수 있으며, `data-dp-label`로 좌측 레이어 트리에 표시할 이름을 지정합니다.

## 4. 그룹 및 역할 속성

카드와 그 안의 제목·본문·배지를 하나의 논리 단위로 묶기 위해 그룹 속성을 부여합니다.

- `data-dp-group="<group-id>"`: 논리 그룹 식별자 (예: `card-01`, `card-02`, `kpi-01`). `<g data-dp-group="card-01" data-dp-label="1단계: 기반 설계">`에 지정하면 하위 요소 전체에 상속됩니다.
- `data-dp-label="<표시명>"`: 레이어 트리 및 인스펙터에 표시할 한글 이름.
- `data-dp-role="<role>"`: 요소의 의미 역할. 허용 값:
  - `card`: 그룹의 대표 외곽 카드 사각형 (연결선 바인딩 및 카드 경계 넘침 검수 기준)
  - `header`: 카드 또는 섹션 제목 텍스트
  - `body`: 본문 설명 텍스트
  - `badge`: 단계 번호, 코드, 상태 배지
  - `metric`: 핵심 수치 지표 텍스트
  - `arrow` / `connector`: 화살표 및 동적 연결선
  - `callout`: 강조 안내 박스·텍스트
  - `bg`: 배경 구획 면 및 구분선

## 5. 연결선 자동 바인딩 속성

`<g id="layer-connectors">` 내부의 `<line>`, `<polyline>`, `<path>` (또는 연결선 `<g>`)에 아래 속성을 부여하면 `diff.plate`가 정적 선이 아닌 **동적 `scene.edges` 연결선**으로 변환합니다.

- `data-from="<group-id>"`: 출발 그룹 ID (또는 개별 노드 ID)
- `data-to="<group-id>"`: 도착 그룹 ID (또는 개별 노드 ID)
- `data-from-port="auto|n|e|s|w"`: 출발 포트 (기본 `auto`)
- `data-to-port="auto|n|e|s|w"`: 도착 포트 (기본 `auto`)
- `data-kind="flow|hierarchy|feedback"`:
  - `flow`: 순차 흐름 실선 화살표
  - `hierarchy`: 위계·구조 연결선
  - `feedback`: 파선 환류 화살표
- `data-label="<라벨>"`: 연결선 중앙에 표시할 설명 문구 (선택)

그룹(`data-dp-group`)을 캔버스에서 드래그 이동하거나 크기를 조정하면 해당 그룹에 바인딩된 모든 `data-from`/`data-to` 연결선의 끝점과 화살표 경로가 실시간으로 자동 재계산됩니다.

## 6. 라운드트립 보존 규약

`diff.plate`의 SVG 내보내기(`serializeSVGForExport`)는 `<g id="layer-...">`, `data-dp-group`, `data-dp-role`, `data-dp-label`, `data-from`, `data-to`, `data-from-port`, `data-to-port`, `data-kind`, `data-label` 속성을 그대로 유지합니다. 내보낸 SVG를 다시 불러와도 레이어·그룹·동적 연결선 구조가 무손실로 복원됩니다.

## 7. 최소 예제

```xml
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0,0,600,260">
  <title>2단계 추진 흐름</title>
  <g id="layer-bg" data-dp-label="배경·프레임">
    <rect x="0" y="0" width="600" height="260" fill="#ffffff" data-dp-role="bg"/>
  </g>
  <g id="layer-connectors" data-dp-label="연결선·화살표">
    <line data-from="step-01" data-to="step-02" data-from-port="e" data-to-port="w"
          data-kind="flow" data-label="연계" data-dp-role="connector"
          x1="260" y1="130" x2="340" y2="130" stroke="#002F8D" stroke-width="2.8"/>
  </g>
  <g id="layer-cards" data-dp-label="카드·항목">
    <g data-dp-group="step-01" data-dp-label="01 계획 수립">
      <rect x="24" y="64" width="236" height="132" rx="8" fill="#EDF2FC" stroke="#002F8D" stroke-width="1.8" data-dp-role="card"/>
      <text x="40" y="98" font-size="18" font-weight="700" fill="#002F8D" data-dp-role="header">01 계획 수립</text>
      <text x="40" y="132" font-size="16" font-weight="500" fill="#121C2D" data-dp-role="body">목표와 범위를 확정합니다</text>
    </g>
    <g data-dp-group="step-02" data-dp-label="02 실행 검증">
      <rect x="340" y="64" width="236" height="132" rx="8" fill="#E3F4EF" stroke="#0F766E" stroke-width="1.8" data-dp-role="card"/>
      <text x="356" y="98" font-size="18" font-weight="700" fill="#0F766E" data-dp-role="header">02 실행 검증</text>
      <text x="356" y="132" font-size="16" font-weight="500" fill="#121C2D" data-dp-role="body">성과 지표를 점검합니다</text>
    </g>
  </g>
</svg>
```

## 8. AI 생성 SVG 프리플라이트 검수 기준

`diff.plate`는 임포트된 레이어 SVG에 대해 아래 4종 검수를 자동 수행하고 원클릭 보정을 제공합니다.

1. `text-overlap`: 서로 다른 텍스트 요소 간 바운딩 박스 겹침 탐지
2. `card-overflow`: 같은 `data-dp-group` 내 텍스트가 `role="card"` 경계를 벗어나는 넘침 탐지
3. `small-text` / `thin-stroke`: 선택된 A4 삽입 폭(75~170mm) 기준 최소 글자(90mm 기준 `7.5pt`, 160mm 기준 `9pt`) 및 최소 선 굵기(`0.5pt`) 미달 탐지
4. `low-bw-contrast`: 흑백 휘도 환산 시 인접 배경 대비 부족(본문 `4.5:1`, 큰 제목 `3.0:1` 미만) 탐지
