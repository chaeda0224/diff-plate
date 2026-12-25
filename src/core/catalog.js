(function (root) {
  'use strict';
  const Core = (root.DiffPlateCore = root.DiffPlateCore || {});

  const CATALOG_CATEGORIES = [
    { id: 'strategy', label: '추진전략·비전·체계', desc: '비전, 전략 기둥, 하우스·아키텍처, 정책 생태계' },
    { id: 'process', label: '절차·흐름·업무프로세스', desc: '단계 절차, 분기 예외, 순환, 스윔레인, 단계 점검표' },
    { id: 'analysis', label: '비교·분석·진단', desc: '전후 비교, 다중 대안, SWOT, 우선순위, 포지셔닝, 교집합' },
    { id: 'roadmap', label: '일정·로드맵·변화추이', desc: '마일스톤, 간트, 병행 트랙, 성숙도 계단, 연혁, 깔때기' },
    { id: 'governance', label: '조직·거버넌스·협력체계', desc: '위계 조직도, 협력 허브, 과제 배정, RACI, 다층 거버넌스' },
    { id: 'dashboard', label: '성과·지표·요약카드', desc: '성과판, 전후 증감 KPI, 벤토 요약, 실적표, 권고·배분' },
    { id: 'editorial', label: '에디토리얼·차트', desc: '조건별 낙폭, 추세, 교체 수요, 평가 흐름, 설문 분석' },
    { id: 'structure', label: '에디토리얼·구조', desc: '경영목표, 단계별 전략, 대조, 시스템 전환, 검증, 협의체' }
  ];

  const DIAGRAM_ARCHETYPES = [
    { id: 'process', label: '선형·단계 흐름' },
    { id: 'compare', label: '비교·대조·전환' },
    { id: 'matrix', label: '매트릭스·포지셔닝' },
    { id: 'cycle', label: '순환·허브·생태계' },
    { id: 'hierarchy', label: '위계·체계·피라미드' },
    { id: 'timeline', label: '시간축·로드맵' },
    { id: 'swimlane', label: '교차기능·역할분담' },
    { id: 'layers', label: '레이어·아키텍처' },
    { id: 'hybrid', label: '도식+표·점검 결합' },
    { id: 'dashboard', label: '대시보드·요약 그리드' },
    { id: 'editorial', label: '에디토리얼·차트' }
  ];

  const seq = index => String(index + 1).padStart(2, '0');
  const makeBoard = (id, kind, title, palette = 'cobalt', kicker = '도식') => ({
    ...Core.createEmptyBoard(kind, title), id, kicker, palette
  });
  const captions = (prefix, entries) => entries.map(([title, sub, icon], index) => ({
    id: prefix + (index + 1), title, sub, status: 'normal', ...(icon ? { icon } : {})
  }));
  const quadrants = entries => entries.map(([code, title, items], index) => ({
    id: 'q' + (index + 1), code, title, items, tone: ['navy', 'blue', 'mint', 'white'][index % 4], status: 'normal'
  }));
  const comparisons = entries => entries.map(([category, leftTitle, leftDesc, rightTitle, rightDesc, badge = ''], index) => ({
    id: 'p' + (index + 1), category, leftTitle, leftDesc, rightTitle, rightDesc, badge,
    status: index === 0 ? 'highlight' : 'normal'
  }));
  const cycleNodes = entries => entries.map(([code, title, desc], index) => ({
    id: 'n' + (index + 1), code, title, desc, status: 'normal'
  }));

  // --- Category 1: 추진전략·비전·체계 (6) ---
  const pyramid = makeBoard('bc', 'hierarchy', '비전과 실행 체계');
  pyramid.hierarchy.direction = 'pyramid';
  pyramid.hierarchy.nodes = [
    ['비전', '공동의 방향', 'navy'],
    ['목표', '성과 기준', 'blue'],
    ['전략', '우선 과제', 'mint'],
    ['실행', '세부 일정', 'white'],
    ['점검', '결과 환류', 'white']
  ].map(([label, desc, tone], index) => ({
    id: 'n' + (index + 1), parent: index ? 'n' + index : null, label, desc, tone,
    w: 184, font: 18, offset: { right: [0, 0], down: [0, 0] }
  }));

  const policyHouse = makeBoard('ly-house', 'layers', '정책 추진 하우스 체계', 'cobalt');
  Object.assign(policyHouse.layers, {
    mode: 'house',
    roof: { label: '지속 가능한 공공 서비스 고도화', sub: '핵심 비전 · 국민 체감 성과 창출' },
    pillars: [
      { id: 'p1', code: '01', title: '제도 정비', items: ['표준 기준 마련', '절차 간소화'], tone: 'navy', status: 'normal' },
      { id: 'p2', code: '02', title: '역량 강화', items: ['실무 교육 확대', '전문 인력 지원'], tone: 'blue', status: 'highlight' },
      { id: 'p3', code: '03', title: '성과 확산', items: ['우수 사례 공유', '환류 체계 운영'], tone: 'mint', status: 'normal' }
    ],
    tiers: [
      { id: 't1', code: '기반', title: '운영 인프라 · 데이터 거버넌스 · 품질 관리 체계', sub: '', items: ['표준 데이터', '보안 준수', '협력 네트워크'], tone: 'blue', status: 'normal' }
    ],
    sideLabel: '품질·안전 관리'
  });

  const archStack = makeBoard('ly-stack', 'layers', '다층 플랫폼 아키텍처', 'navy');
  Object.assign(archStack.layers, {
    mode: 'stack',
    roof: { label: '통합 서비스 포털', sub: '대민·업무 단일 창구' },
    pillars: [],
    tiers: [
      { id: 't1', code: 'L4', title: '응용 서비스 계층', sub: '업무 활용', items: ['과제 관리', '실적 대시보드', '보고서 출력'], tone: 'navy', status: 'highlight' },
      { id: 't2', code: 'L3', title: '공통 플랫폼 계층', sub: '연계·분석', items: ['권한 인증', '알림 연계', '통계 분석'], tone: 'blue', status: 'normal' },
      { id: 't3', code: 'L2', title: '데이터 관리 계층', sub: '수집·저장', items: ['표준 메타', '이력 저장', '품질 검증'], tone: 'mint', status: 'normal' },
      { id: 't4', code: 'L1', title: '기반 인프라 계층', sub: '운영 환경', items: ['클라우드 자원', '백업 복구', '접근 통제'], tone: 'white', status: 'normal' }
    ],
    sideLabel: '보안·감사 체계'
  });

  const strategyPillars = makeBoard('be-pillars', 'bento', '4대 전략 기둥과 실행과제', 'forest');
  strategyPillars.bento.cols = 2;
  strategyPillars.bento.groups = [
    ['전략 1', '01', 'navy', [['기반 구축', '표준 절차 정립'], ['환경 정비', '지원 도구 보급']]],
    ['전략 2', '02', 'blue', [['현장 확산', '시범 사업 운영'], ['협업 연계', '부서 간 공유']]],
    ['전략 3', '03', 'mint', [['품질 제고', '정기 점검 실시'], ['역량 교육', '실무 가이드 배포']]],
    ['전략 4', '04', 'white', [['성과 환류', '지표 체계 고도화'], ['지속 개선', '차기 계획 반영']]]
  ].map(([title, mono, tone, list], idx) => ({
    id: 'g' + (idx + 1), title, mono, span: 1, tone,
    items: list.map(([text, sub], i) => ({ id: 'i' + (i + 1), text, sub, status: 'normal' }))
  }));

  const kpiTree = makeBoard('hi-kpitree', 'hierarchy', '목표·성과지표 연계 트리', 'navy');
  kpiTree.hierarchy.direction = 'right';
  kpiTree.hierarchy.nodes = [
    [null, '핵심 목표', '서비스 품질 향상', 'navy'],
    ['n1', '처리 신속성', '절차 단축', 'blue'],
    ['n1', '응대 정확성', '기준 통일', 'mint'],
    ['n2', '평균 기간', '3일 이내', 'white'],
    ['n3', '오류율 감소', '2% 미만', 'white']
  ].map(([parent, label, desc, tone], index) => ({
    id: 'n' + (index + 1), parent, label, desc, tone,
    w: 168, font: 16, offset: { right: [0, 0], down: [0, 0] }
  }));

  const concentricEco = makeBoard('cy-concentric', 'cycle', '정책 생태계 동심원 구조', 'forest');
  Object.assign(concentricEco.cycle, {
    mode: 'concentric',
    centerTitle: '핵심 가치',
    centerSub: '신뢰 기반 운영',
    nodes: cycleNodes([
      ['1층', '핵심 주체', '기획·운영 전담팀'],
      ['2층', '직접 협력', '유관 부서·실무 협의체'],
      ['3층', '외부 환경', '정책 대상자·지역 사회']
    ])
  });

  // --- Category 2: 절차·흐름·업무프로세스 (6) ---
  const workPlan = Core.clone(Core.INITIAL_PROJECT.boards[0]);

  const shortPlan = makeBoard('b8', 'process', '업무 처리 절차');
  shortPlan.process.cols = 4;
  shortPlan.process.steps = [
    ['접수', '요건 확인'], ['검토', '기준 적용'], ['처리', '결과 작성'], ['완료', '결과 공유']
  ].map(([title, detail], index) => ({
    id: 's' + (index + 1), code: seq(index), title, items: [detail], badge: '', status: 'normal'
  }));

  const branchProcess = makeBoard('pr-branch', 'process', '조건 분기·예외 처리 절차', 'forest');
  branchProcess.process.cols = 4;
  branchProcess.process.steps = [
    ['요청 접수', '서류 확인', '1일', '접수팀'],
    ['적정성 심사', '기준 대조', '3일', '심사팀'],
    ['승인 의결', '최종 확정', '2일', '결재자'],
    ['결과 통보', '이력 등록', '1일', '운영팀']
  ].map(([title, detail, duration, owner], index) => ({
    id: 's' + (index + 1), code: seq(index), title, items: [detail], badge: '',
    duration, owner, status: index === 1 ? 'highlight' : 'normal'
  }));
  branchProcess.process.branch = {
    enabled: true, afterIndex: 1, condition: '보완 필요 시',
    label: '보완 요청 및 재심사', detail: '미비 항목을 안내하고 보완 자료 접수 후 2단계 재검토'
  };

  const pdca = Core.clone(Core.INITIAL_PROJECT.boards[3]);

  const swimlaneHoriz = makeBoard('sl-horiz', 'swimlane', '부서별 스윔레인 업무 흐름', 'cobalt');
  Object.assign(swimlaneHoriz.swimlane, {
    orientation: 'horizontal',
    stages: ['기획', '검토', '실행', '점검'],
    lanes: [
      { id: 'l1', title: '기획팀', role: '총괄', tone: 'navy' },
      { id: 'l2', title: '운영팀', role: '현장', tone: 'blue' },
      { id: 'l3', title: '검수팀', role: '품질', tone: 'mint' }
    ],
    steps: [
      { id: 'st1', laneId: 'l1', stage: 0, code: '01', title: '과제 정의', desc: '목표·범위 확정', badge: '', raci: 'A', status: 'highlight' },
      { id: 'st2', laneId: 'l3', stage: 1, code: '02', title: '기준 검토', desc: '적정성 확인', badge: '', raci: 'C', status: 'normal' },
      { id: 'st3', laneId: 'l2', stage: 2, code: '03', title: '현장 집행', desc: '산출물 작성', badge: '', raci: 'R', status: 'normal' },
      { id: 'st4', laneId: 'l3', stage: 3, code: '04', title: '최종 검수', desc: '결과 승인', badge: '완료', raci: 'A', status: 'normal' }
    ],
    handoffs: [
      { id: 'h1', from: 'st1', to: 'st2', label: '안건 송부', dash: 'solid' },
      { id: 'h2', from: 'st2', to: 'st3', label: '실행 인계', dash: 'solid' },
      { id: 'h3', from: 'st3', to: 'st4', label: '검수 요청', dash: 'dash' }
    ]
  });

  const hybridChecklist = makeBoard('hy-check', 'hybrid', '단계별 점검표와 제출자료', 'forest');
  Object.assign(hybridChecklist.hybrid, {
    arrangement: 'stack',
    diagramTitle: '점검 단계 흐름',
    diagramNodes: captions('d', [['1차 정리', '자료 취합'], ['2차 검증', '수치 대조'], ['3차 확정', '최종 승인']]),
    tableTitle: '단계별 확인 사항 및 산출물',
    columnGroups: [
      { id: 'cg1', label: '구분', span: 1 },
      { id: 'cg2', label: '점검 상세', span: 2 }
    ],
    columns: [
      { key: 'stage', label: '단계', align: 'center', widthWeight: 1 },
      { key: 'item', label: '주요 확인 사항', align: 'left', widthWeight: 2 },
      { key: 'doc', label: '제출 산출물', align: 'left', widthWeight: 1.5 }
    ],
    rows: [
      { id: 'r1', group: '', cells: ['1차', '기초 자료 누락 여부 확인', '자료 목록'], status: 'normal', checked: true, badge: '완료' },
      { id: 'r2', group: '', cells: ['2차', '근거 수치와 본문 대조', '검토 의견서'], status: 'highlight', checked: true, badge: '중요' },
      { id: 'r3', group: '', cells: ['3차', '최종 양식·버전 표기 확인', '확정본 묶음'], status: 'normal', checked: false, badge: '예정' }
    ]
  });

  // --- Category 3: 비교·분석·진단 (6) ---
  const improvement = Core.clone(Core.INITIAL_PROJECT.boards[2]);

  const multiCompare = makeBoard('cp-multi', 'compare', '3대 추진 대안 비교 분석', 'editorial');
  Object.assign(multiCompare.compare, {
    layout: 'multi',
    leftHeader: '기준',
    rightHeader: '대안',
    arrowLabel: '비교',
    pairs: [],
    multiCols: [
      {
        id: 'mc1', header: 'A안 · 현행 유지', highlight: false,
        items: [
          { id: 'a1', category: '비용', title: '초기 비용 최소', desc: '기존 인력 활용', badge: '보통', status: 'normal' },
          { id: 'a2', category: '효과', title: '개선 폭 제한', desc: '수기 오류 잔존', badge: '낮음', status: 'normal' }
        ]
      },
      {
        id: 'mc2', header: 'B안 · 단계 고도화', highlight: true,
        items: [
          { id: 'b1', category: '비용', title: '중간 예산 투입', desc: '핵심 기능 우선', badge: '적정', status: 'highlight' },
          { id: 'b2', category: '효과', title: '효율·안정 균형', desc: '표준화 정착', badge: '권장', status: 'highlight' }
        ]
      },
      {
        id: 'mc3', header: 'C안 · 전면 개편', highlight: false,
        items: [
          { id: 'c1', category: '비용', title: '초기 투자 높음', desc: '전담 조직 필요', badge: '높음', status: 'normal' },
          { id: 'c2', category: '효과', title: '장기 혁신 극대화', desc: '전환 기간 소요', badge: '장기', status: 'normal' }
        ]
      }
    ]
  });

  const strategy = Core.clone(Core.INITIAL_PROJECT.boards[1]);

  const priority = makeBoard('b9', 'matrix', '과제 우선순위');
  Object.assign(priority.matrix, {
    quadrants: quadrants([
      ['02', '계획 수립', ['자원 배정']],
      ['01', '즉시 실행', ['담당 지정']],
      ['04', '보류', ['여건 점검']],
      ['03', '단계 추진', ['일정 조정']]
    ]),
    summaryTitle: '실행 순서', summary: '즉시 과제부터 착수'
  });

  const scatterMatrix = makeBoard('mx-scatter', 'matrix', '정책 과제 포지셔닝 분석', 'navy');
  Object.assign(scatterMatrix.matrix, {
    showAxes: true,
    mode: 'scatter',
    xAxis: '실행 용이성 →',
    yAxis: '↑ 정책 파급효과',
    quadrants: quadrants([
      ['Q2', '전략 육성', ['중기 투자']],
      ['Q1', '핵심 우선', ['즉시 착수']],
      ['Q4', '재검토', ['범위 축소']],
      ['Q3', '단기 개선', ['빠른 성과']]
    ]),
    points: [
      { id: 'pt1', label: '표준화', x: 78, y: 82, r: 16, tone: 'navy', status: 'highlight' },
      { id: 'pt2', label: '교육확대', x: 68, y: 42, r: 13, tone: 'mint', status: 'normal' },
      { id: 'pt3', label: '시스템연계', x: 30, y: 76, r: 15, tone: 'blue', status: 'normal' },
      { id: 'pt4', label: '일괄정비', x: 24, y: 26, r: 11, tone: 'white', status: 'normal' }
    ],
    summaryTitle: '배치 시사점', summary: '우상단 표준화 과제를 선도 추진하고 연계 과제를 병행'
  });

  const vennCycle = makeBoard('cy-venn', 'cycle', '핵심 요인 교집합 분석', 'editorial');
  Object.assign(vennCycle.cycle, {
    mode: 'venn',
    centerTitle: '통합 성과',
    centerSub: '세 요인의 균형',
    nodes: cycleNodes([
      ['A', '제도 기반', '명확한 기준과 절차'],
      ['B', '현장 역량', '실무 전문성과 참여'],
      ['C', '기술 지원', '데이터 기반 자동화']
    ])
  });

  // --- Category 4: 일정·로드맵·변화추이 (6) ---
  const tlMilestone = makeBoard('tl-mile', 'timeline', '단계별 마일스톤 타임라인', 'cobalt');
  Object.assign(tlMilestone.timeline, {
    mode: 'milestone',
    periodLabel: '연간 추진 일정',
    axisLabels: ['1분기', '2분기', '3분기', '4분기'],
    tracks: [],
    events: [
      { id: 'e1', code: 'M1', period: '1분기', title: '계획 확정', desc: '범위·예산 합의', trackId: '', start: 0, span: 25, milestone: true, status: 'normal' },
      { id: 'e2', code: 'M2', period: '2분기', title: '시범 구축', desc: '핵심 기능 검증', trackId: '', start: 25, span: 25, milestone: true, status: 'highlight' },
      { id: 'e3', code: 'M3', period: '3분기', title: '현장 확산', desc: '부서 적용·교육', trackId: '', start: 50, span: 25, milestone: true, status: 'normal' },
      { id: 'e4', code: 'M4', period: '4분기', title: '성과 평가', desc: '결과 보고·환류', trackId: '', start: 75, span: 25, milestone: true, status: 'normal' }
    ]
  });

  const tlGantt = makeBoard('tl-gantt', 'timeline', '분기별 사업 추진 간트 로드맵', 'navy');
  Object.assign(tlGantt.timeline, {
    mode: 'gantt',
    periodLabel: '분기별 세부 공정',
    axisLabels: ['1분기', '2분기', '3분기', '4분기'],
    tracks: [
      { id: 'tr1', name: '기획·설계', tone: 'navy' },
      { id: 'tr2', name: '구축·시범', tone: 'blue' },
      { id: 'tr3', name: '확산·점검', tone: 'mint' }
    ],
    events: [
      { id: 'e1', code: '01', period: '1~2분기', title: '현황 진단 및 설계', desc: '요구사항 정리', trackId: 'tr1', start: 0, span: 42, milestone: false, status: 'normal' },
      { id: 'e2', code: '02', period: '2~3분기', title: '핵심 체계 시범 운영', desc: '오류 보완', trackId: 'tr2', start: 28, span: 46, milestone: true, status: 'highlight' },
      { id: 'e3', code: '03', period: '3~4분기', title: '전면 확산 및 평가', desc: '지표 집계', trackId: 'tr3', start: 58, span: 42, milestone: true, status: 'normal' }
    ]
  });

  const tlTracks = makeBoard('tl-tracks', 'timeline', '3단계 병행 트랙 중장기 로드맵', 'forest');
  Object.assign(tlTracks.timeline, {
    mode: 'tracks',
    periodLabel: '도입기 · 확산기 · 고도화기',
    axisLabels: ['1단계 · 도입', '2단계 · 확산', '3단계 · 고도화'],
    tracks: [
      { id: 'tr1', name: '제도 분야', tone: 'navy' },
      { id: 'tr2', name: '운영 분야', tone: 'blue' }
    ],
    events: [
      { id: 'e1', code: '1A', period: '1단계', title: '규정 정비', desc: '표준 지침 수립', trackId: 'tr1', start: 0, span: 33, milestone: false, status: 'normal' },
      { id: 'e2', code: '2A', period: '2단계', title: '제도 안착', desc: '평가 기준 연계', trackId: 'tr1', start: 33, span: 33, milestone: false, status: 'highlight' },
      { id: 'e3', code: '3A', period: '3단계', title: '자율 운영', desc: '지속 개선 체계', trackId: 'tr1', start: 66, span: 34, milestone: true, status: 'normal' },
      { id: 'e4', code: '1B', period: '1단계', title: '시범 적용', desc: '선도 부서 운영', trackId: 'tr2', start: 0, span: 33, milestone: false, status: 'normal' },
      { id: 'e5', code: '2B', period: '2단계', title: '전사 확산', desc: '교육·지원 확대', trackId: 'tr2', start: 33, span: 33, milestone: false, status: 'normal' },
      { id: 'e6', code: '3B', period: '3단계', title: '성과 환류', desc: '자동화 고도화', trackId: 'tr2', start: 66, span: 34, milestone: true, status: 'highlight' }
    ]
  });

  const tlStaircase = makeBoard('tl-stair', 'timeline', '4단계 성숙도·고도화 계단', 'cobalt');
  Object.assign(tlStaircase.timeline, {
    mode: 'staircase',
    periodLabel: '역량 성숙도 모델',
    axisLabels: ['1단계', '2단계', '3단계', '4단계'],
    tracks: [],
    events: [
      { id: 'e1', code: 'Lv.1', period: '기초', title: '개별 대응', desc: '수기 기록·사후 처리', trackId: '', start: 0, span: 25, milestone: false, status: 'normal' },
      { id: 'e2', code: 'Lv.2', period: '정립', title: '표준화', desc: '공통 양식·절차 준수', trackId: '', start: 25, span: 25, milestone: false, status: 'normal' },
      { id: 'e3', code: 'Lv.3', period: '통합', title: '연계 관리', desc: '부서 간 데이터 공유', trackId: '', start: 50, span: 25, milestone: false, status: 'highlight' },
      { id: 'e4', code: 'Lv.4', period: '최적화', title: '선제 예측', desc: '상시 모니터링·환류', trackId: '', start: 75, span: 25, milestone: true, status: 'highlight' }
    ]
  });

  const tlHistory = makeBoard('tl-history', 'timeline', '제도 변화 연혁·추이 연표', 'editorial');
  Object.assign(tlHistory.timeline, {
    mode: 'milestone',
    periodLabel: '주요 제도 개편 이력',
    axisLabels: ['도입기', '정비기', '확대기', '고도화'],
    tracks: [],
    events: [
      { id: 'e1', code: '1기', period: '도입기', title: '기초 제도 신설', desc: '운영 원칙 제정', trackId: '', start: 0, span: 25, milestone: true, status: 'normal' },
      { id: 'e2', code: '2기', period: '정비기', title: '지침 체계 개편', desc: '서식·절차 통합', trackId: '', start: 25, span: 25, milestone: true, status: 'normal' },
      { id: 'e3', code: '3기', period: '확대기', title: '참여 대상 확대', desc: '협력 기관 연계', trackId: '', start: 50, span: 25, milestone: true, status: 'highlight' },
      { id: 'e4', code: '4기', period: '고도화', title: '디지털 전환', desc: '실시간 점검 구현', trackId: '', start: 75, span: 25, milestone: true, status: 'highlight' }
    ]
  });

  const funnel = makeBoard('hi-funnel', 'hierarchy', '단계별 전환 깔때기(Funnel)', 'cobalt');
  funnel.hierarchy.direction = 'funnel';
  funnel.hierarchy.nodes = [
    ['대상 발굴', '전체 후보 과제 수집', 'navy', '120건'],
    ['요건 검토', '기본 기준 충족 선별', 'blue', '64건'],
    ['심층 심사', '타당성·효과성 평가', 'mint', '28건'],
    ['최종 선정', '예산 배정 및 착수', 'white', '12건']
  ].map(([label, desc, tone, metric], index) => ({
    id: 'n' + (index + 1), parent: index ? 'n' + index : null, label, desc, tone, metric,
    w: 184, font: 18, offset: { right: [0, 0], down: [0, 0] }
  }));

  // --- Category 5: 조직·거버넌스·협력체계 (6) ---
  const structure = makeBoard('b7', 'hierarchy', '부서·업무 위계 체계', 'forest');
  structure.hierarchy.direction = 'down';
  structure.hierarchy.nodes = [
    [null, '사업 총괄', '방향·조정', 'navy'],
    ['n1', '기획팀', '계획 수립', 'blue'],
    ['n1', '운영팀', '현장 운영', 'blue'],
    ['n1', '지원팀', '자원 배정', 'mint'],
    ['n3', '실적 정리', '월별 집계', 'white']
  ].map(([parent, label, desc, tone], index) => ({
    id: 'n' + (index + 1), parent, label, desc, tone,
    w: 184, font: 18, offset: { right: [0, 0], down: [0, 0] }
  }));
  structure.hierarchy.edges = [
    { id: 'e1', from: 'n5', to: 'n2', label: '결과 환류', fromPort: 'w', toPort: 's', dash: 'dash', arrow: 'end' }
  ];

  const network = makeBoard('bb', 'cycle', '협력 네트워크');
  Object.assign(network.cycle, {
    mode: 'hub', centerTitle: '사업 조정', centerSub: '계획 공유 · 자원 배분',
    nodes: cycleNodes([
      ['01', '기획', '일정 조율'], ['02', '운영', '현장 관리'], ['03', '지원', '자원 배정'],
      ['04', '점검', '성과 확인'], ['05', '자문', '기준 검토'], ['06', '협력', '의견 공유']
    ])
  });

  const mapping = makeBoard('ba', 'compare', '과제별 담당 부서');
  Object.assign(mapping.compare, {
    leftHeader: '추진 과제', rightHeader: '담당 부서', arrowLabel: '업무 배정',
    pairs: comparisons([
      ['준비', '목표 수립', '범위 검토', '기획팀', '일정 확정', '주관'],
      ['운영', '실적 집계', '자료 취합', '운영팀', '진척 점검'],
      ['지원', '자원 조정', '요청 확인', '지원팀', '배정 관리']
    ])
  });

  const swimlaneRaci = makeBoard('sl-raci', 'swimlane', 'RACI 역할분담 매트릭스', 'navy');
  Object.assign(swimlaneRaci.swimlane, {
    orientation: 'raci',
    stages: ['기획팀', '운영팀', '지원팀', '검수팀'],
    lanes: [
      { id: 'l1', title: '계획 수립', role: '단계 1', tone: 'navy' },
      { id: 'l2', title: '현장 집행', role: '단계 2', tone: 'blue' },
      { id: 'l3', title: '품질 검증', role: '단계 3', tone: 'mint' },
      { id: 'l4', title: '결과 공개', role: '단계 4', tone: 'white' }
    ],
    steps: [
      { id: 'r1', laneId: 'l1', stage: 0, code: '', title: '주관', desc: '', badge: '', raci: 'R', status: 'highlight' },
      { id: 'r2', laneId: 'l1', stage: 1, code: '', title: '협의', desc: '', badge: '', raci: 'C', status: 'normal' },
      { id: 'r3', laneId: 'l1', stage: 2, code: '', title: '공유', desc: '', badge: '', raci: 'I', status: 'normal' },
      { id: 'r4', laneId: 'l1', stage: 3, code: '', title: '승인', desc: '', badge: '', raci: 'A', status: 'normal' },
      { id: 'r5', laneId: 'l2', stage: 0, code: '', title: '승인', desc: '', badge: '', raci: 'A', status: 'normal' },
      { id: 'r6', laneId: 'l2', stage: 1, code: '', title: '수행', desc: '', badge: '', raci: 'R', status: 'highlight' },
      { id: 'r7', laneId: 'l2', stage: 2, code: '', title: '지원', desc: '', badge: '', raci: 'C', status: 'normal' },
      { id: 'r8', laneId: 'l2', stage: 3, code: '', title: '공유', desc: '', badge: '', raci: 'I', status: 'normal' },
      { id: 'r9', laneId: 'l3', stage: 0, code: '', title: '공유', desc: '', badge: '', raci: 'I', status: 'normal' },
      { id: 'r10', laneId: 'l3', stage: 1, code: '', title: '협의', desc: '', badge: '', raci: 'C', status: 'normal' },
      { id: 'r11', laneId: 'l3', stage: 2, code: '', title: '공유', desc: '', badge: '', raci: 'I', status: 'normal' },
      { id: 'r12', laneId: 'l3', stage: 3, code: '', title: '수행', desc: '', badge: '', raci: 'R', status: 'highlight' },
      { id: 'r13', laneId: 'l4', stage: 0, code: '', title: '승인', desc: '', badge: '', raci: 'A', status: 'normal' },
      { id: 'r14', laneId: 'l4', stage: 1, code: '', title: '수행', desc: '', badge: '', raci: 'R', status: 'highlight' },
      { id: 'r15', laneId: 'l4', stage: 2, code: '', title: '공유', desc: '', badge: '', raci: 'I', status: 'normal' },
      { id: 'r16', laneId: 'l4', stage: 3, code: '', title: '협의', desc: '', badge: '', raci: 'C', status: 'normal' }
    ],
    handoffs: []
  });

  const governanceLayers = makeBoard('ly-gov', 'layers', '다층 거버넌스 협력 체계', 'cobalt');
  Object.assign(governanceLayers.layers, {
    mode: 'governance',
    roof: { label: '정책 조정 위원회', sub: '방향 결정 · 자원 배분 총괄' },
    pillars: [],
    tiers: [
      { id: 'g1', code: '중앙', title: '총괄 기획 단위', sub: '기준·지침 수립', items: ['연간 계획', '성과 평가', '예산 조정'], tone: 'navy', status: 'highlight' },
      { id: 'g2', code: '광역', title: '중간 지원 단위', sub: '현장 연계·컨설팅', items: ['교육 운영', '실적 취합', '사례 확산'], tone: 'blue', status: 'normal' },
      { id: 'g3', code: '기초', title: '현장 실행 단위', sub: '직접 서비스 제공', items: ['접수 처리', '이용자 응대', '의견 수렴'], tone: 'mint', status: 'normal' }
    ],
    sideLabel: '상시 환류·보고'
  });

  const swimlaneVertical = makeBoard('sl-vert', 'swimlane', '서비스 블루프린트 전·후방 연계', 'forest');
  Object.assign(swimlaneVertical.swimlane, {
    orientation: 'vertical',
    stages: ['접점', '처리', '지원'],
    lanes: [
      { id: 'l1', title: '이용자 접점', role: '전면 채널', tone: 'navy' },
      { id: 'l2', title: '현장 처리', role: '실무 담당', tone: 'blue' },
      { id: 'l3', title: '후방 지원', role: '시스템·검수', tone: 'mint' }
    ],
    steps: [
      { id: 'v1', laneId: 'l1', stage: 0, code: '01', title: '신청 접수', desc: '온라인 등록', badge: '', raci: '', status: 'normal' },
      { id: 'v2', laneId: 'l2', stage: 1, code: '02', title: '요건 확인', desc: '담당 배정', badge: '', raci: '', status: 'highlight' },
      { id: 'v3', laneId: 'l3', stage: 2, code: '03', title: '기록 검증', desc: '이력 보관', badge: '', raci: '', status: 'normal' }
    ],
    handoffs: [
      { id: 'vh1', from: 'v1', to: 'v2', label: '접수 전달', dash: 'solid' },
      { id: 'vh2', from: 'v2', to: 'v3', label: '검증 요청', dash: 'dash' }
    ]
  });

  // --- Category 6: 성과·지표·요약카드 (6) ---
  const performance = makeBoard('b6', 'kpi', '핵심 성과 지표판');
  Object.assign(performance.kpi, {
    pillarsTitle: '추진 영역',
    pillars: captions('p', [['운영', '일정 관리'], ['지원', '요청 처리'], ['개선', '의견 반영']]),
    leftTitle: '전주기 점검',
    leftSteps: captions('l', [['계획', '목표 설정'], ['실행', '진척 확인'], ['검토', '실적 집계'], ['반영', '과제 정리']]),
    rightTitle: '점검 기준',
    rightBlocks: [
      { id: 'r1', title: '집계 주기', lines: ['월별 기록', '분기별 확인'], status: 'normal' },
      { id: 'r2', title: '개선 관리', lines: ['의견 접수', '후속 공유'], status: 'normal' }
    ],
    kpiTitle: '대표 지표',
    kpis: [
      { id: 'm1', label: '완료율', value: '92%', status: 'highlight' },
      { id: 'm2', label: '처리 건수', value: '48건', status: 'normal' },
      { id: 'm3', label: '평균 기간', value: '3일', status: 'normal' },
      { id: 'm4', label: '만족도', value: '4.5점', status: 'normal' }
    ]
  });

  const editorial = makeBoard('bd', 'bento', '사업 계획 요약');
  editorial.bento.skin = 'editorial';
  editorial.bento.groups = [
    ['목표', '사업 범위', '대상 확정'],
    ['일정', '추진 단계', '분기별 점검'],
    ['자원', '담당 배정', '역할 공유'],
    ['성과', '결과 정리', '개선 반영']
  ].map(([title, text, sub], index) => ({
    id: 'g' + (index + 1), title, mono: seq(index), span: 1, tone: 'blue',
    items: [{ id: 'i1', text, sub, status: 'normal' }]
  }));

  const sideResults = Core.clone(Core.INITIAL_PROJECT.boards[4]);
  sideResults.hybrid.arrangement = 'side';

  const kpiDelta = makeBoard('kp-delta', 'kpi', '전후 성과 변화·진척 대시보드', 'forest');
  Object.assign(kpiDelta.kpi, {
    pillarsTitle: '중점 개선 영역',
    pillars: captions('p', [['속도', '절차 간소화'], ['정확', '자동 점검'], ['투명', '이력 공개']]),
    leftTitle: '개선 주기',
    leftSteps: captions('l', [['진단', '현황 분석'], ['적용', '개선 집행']]),
    leftNotes: [],
    rightTitle: '주요 성과 요약',
    rightBlocks: [
      { id: 'r1', title: '운영 효율', lines: ['처리 기간 단축', '재작업 비율 감소'], status: 'highlight' }
    ],
    kpiTitle: '핵심 증감 지표',
    kpis: [
      { id: 'm1', label: '기한 준수율', value: '96%', delta: '+14%p', progress: 96, status: 'highlight' },
      { id: 'm2', label: '평균 처리일', value: '2.1일', delta: '-1.4일', progress: 82, status: 'normal' },
      { id: 'm3', label: '검수 통과율', value: '91%', delta: '+9%p', progress: 91, status: 'normal' },
      { id: 'm4', label: '참여 만족도', value: '4.7점', delta: '+0.6점', progress: 94, status: 'normal' }
    ]
  });

  const bentoCheck = makeBoard('be-check', 'bento', '핵심 권고·점검 콜아웃 보드', 'editorial');
  bentoCheck.bento.skin = 'editorial';
  bentoCheck.bento.cols = 2;
  bentoCheck.bento.groups = [
    {
      id: 'g1', title: '필수 점검 항목', mono: '01', span: 1, tone: 'navy',
      items: [
        { id: 'i1', text: '원본 근거 대조 완료', sub: '수치·기준 일치 확인', status: 'highlight', checked: true },
        { id: 'i2', text: '흑백 인쇄 대비 확인', sub: '축소 가독성 검증', status: 'normal', checked: true }
      ]
    },
    {
      id: 'g2', title: '후속 보완 과제', mono: '02', span: 1, tone: 'blue',
      items: [
        { id: 'i1', text: '담당자 검토 의견 반영', sub: '수정 이력 기록', status: 'normal', checked: false },
        { id: 'i2', text: '최종 배포본 파일명 정리', sub: '버전·폭 표기 통일', status: 'normal', checked: false }
      ]
    }
  ];

  const bentoAllocation = makeBoard('be-alloc', 'bento', '자원·예산 배분 비율 카드', 'navy');
  bentoAllocation.bento.skin = 'cards';
  bentoAllocation.bento.cols = 2;
  bentoAllocation.bento.groups = [
    {
      id: 'g1', title: '핵심 사업 집행', mono: '45%', span: 1, tone: 'navy', ratio: 45,
      items: [{ id: 'i1', text: '현장 운영·지원', sub: '주력 과제 집중 배분', status: 'normal', delta: '+5%p' }]
    },
    {
      id: 'g2', title: '기반 인프라 고도화', mono: '28%', span: 1, tone: 'blue', ratio: 28,
      items: [{ id: 'i1', text: '시스템·도구 정비', sub: '표준화 기반 마련', status: 'normal', delta: '+2%p' }]
    },
    {
      id: 'g3', title: '교육·역량 강화', mono: '17%', span: 1, tone: 'mint', ratio: 17,
      items: [{ id: 'i1', text: '실무 연수·가이드', sub: '참여 인력 지원', status: 'normal', delta: '유지' }]
    },
    {
      id: 'g4', title: '평가·환류 관리', mono: '10%', span: 1, tone: 'white', ratio: 10,
      items: [{ id: 'i1', text: '품질 점검·성과 분석', sub: '상시 모니터링', status: 'normal', delta: '+1%p' }]
    }
  ];

  // Synthetic editorial examples. Keep catalog names separate from print headlines.
  function poster(id, kind, title, kicker, data) {
    const board = makeBoard(id, kind, title, 'pattern-c', kicker);
    Object.assign(board, { face: 'paperlogy-freesentation', cornerStyle: 'sharp', ragMode: 'natural' });
    Object.assign(board[kind], data);
    return board;
  }
  const hero = entries => entries.map(([value, label, sub]) => ({ value, label, sub }));
  const insights = entries => entries.map(([title, body], i) => ({ code: seq(i), title, body }));
  const acceptance = poster('ed-waterfall', 'waterfall', '비용과 거리, 서비스 동의를 가르는 두 조건', '공공서비스  /  수용성 모의 조사', {
    kpis: hero([
      ['68.5%', '기본 동의율', '추가 조건이 없을 때'],
      ['49.2%', '비용 부담 시', '이용료를 일부 부담할 때'],
      ['44.8%', '접근성 저하 시', '이동 시간까지 늘어날 때']
    ]),
    baselineLabel: '조건을 더할 때마다 동의율은 얼마나 낮아질까',
    bars: [
      { label: '기본 동의', sub: '현행 유지', value: 68.5, delta: '' },
      { label: '비용 부담', sub: '이용료 추가', value: 49.2, delta: '-19.3%p' },
      { label: '접근성 저하', sub: '거리 증가', value: 44.8, delta: '-4.4%p' }
    ],
    stackedTitle: '기본안에 대한 응답 분포', stackedSub: '전체 응답자 기준 · 단위 %',
    refPinValue: 50, refPinLabel: '과반 기준 50%',
    segments: [
      { label: '동의', value: 68.5, tone: 'navy' },
      { label: '유보', value: 17.5, tone: 'blue' },
      { label: '반대', value: 14, tone: 'white' }
    ],
    bridgeTitle: '부담을 낮추는 두 가지 방법', bridgeTop: '이용 여건 개선', bridgeLeft: '요금 감면', bridgeRight: '거점 확대',
    columns: insights([
      ['기본 수요', '추가 부담이 없다면 세 명 중 두 명이 동의한다.'],
      ['요금 민감도', '이용료를 내면 동의율이 과반 아래로 내려간다.'],
      ['이동 부담', '거리가 멀어지면 동의율이 4.4%p 더 낮아진다.'],
      ['후속 조사', '요금 감면과 거점 확대의 효과를 각각 묻는다.']
    ])
  });
  const digital = poster('ed-slope', 'slope', '온라인 처리율, 3년 만에 절반을 넘다', '디지털 행정  /  전환 실적 예시', {
    series: [
      { name: '온라인 처리율', delta: '+33.8%p ↑', tone: 'navy', values: [22.4, 44.8, 56.2], fractions: ['112/500건', '224/500건', '281/500건'] },
      { name: '업무 자동화율', delta: '+21.6%p ↑', tone: 'blue', values: [19.6, 37.5, 41.2], fractions: ['49/250건', '150/400건', '103/250건'] }
    ],
    waffle: { title: '전담팀 실적', bigValue: '12/12', badge: '전원 달성', total: 12, filled: 12, cols: 4, numbered: true,
      summary: '모든 전담팀이 온라인 접수 창구를 개설했다.', note: '한 칸은 전담팀 한 곳을 뜻한다.' },
    footnote: '처리율은 전체 신청 중 온라인 처리 건수, 자동화율은 전체 업무 중 자동 처리 건수로 계산했다.'
  });
  const infrastructure = poster('ed-skyline', 'skyline', '설비 교체 수요가 몰리는 3년', '인프라  /  10개년 모의 전망', {
    anchorValue: '3.5×', anchorSub: '평시 대비 최대 수요', unitLabel: '연도별 교체 수요 · 단위 대',
    baselineValue: 2, baselineLabel: '평시 2대', peakBracketLabel: '집중 교체기 · 18대', peakIndices: [4, 5, 6],
    points: [2, 2, 2, 3, 5, 6, 7, 2, 2, 2].map((value, i) => ({ label: String(2025 + i), value })),
    strataTitle: '도입 시기별 사전 점검', strataItems: [5, 6, 7].map((value, i) => ({
      cohort: (2019 + i) + '년 도입', label: (2028 + i) + '년 점검', value: value + '대', highlight: i === 2
    })),
    leadLagLinks: [4, 5, 6].map((fromIdx, toIdx) => ({ fromIdx, toIdx })),
    footerLabel: '조달 계획', footerText: '교체 1년 전에 설비를 점검하고, 수요가 몰리는 3년간 발주를 나눈다.'
  });
  const spectrum = {
    spectrumTitle: '등급별 성과급 조정률', spectrumSub: '기준 성과급 대비 증감률',
    spectrumItems: [15, 7, 0, -7, -15].map((value, i) => ({ grade: 'SABCD'[i], value, label: (value > 0 ? '+' : '') + value + '%' }))
  };
  const performanceFlow = poster('ed-sankey', 'sankey', '평가 점수가 보상으로 이어지는 과정', '성과관리  /  평가 체계 예시', {
    ...spectrum,
    principles: [['목표 합의', '연초에 기준 설정'], ['근거 기록', '분기별 실적 확인'], ['상호 검토', '부서 간 편차 조정'], ['결과 공유', '개인별 면담 진행']].map(([title, sub]) => ({ title, sub })),
    totalLabel: '세 가지 평가 항목 · 기본 배점 100점',
    sources: [
      { label: '직무성과', value: 50, tone: 'navy', detailTitle: '목표 달성도', detailMeta: '50점', detailLines: ['정량 실적 30점 · 산출물 품질 20점'] },
      { label: '공통역량', value: 10, tone: 'blue', detailTitle: '업무 기본기', detailMeta: '10점', detailLines: ['일정 관리 5점 · 절차 준수 5점'] },
      { label: '협업평가', value: 40, tone: 'mint', detailTitle: '공동 과제 기여도', detailMeta: '40점', detailLines: ['동료 평가 20점 · 공동 실적 20점'] }
    ],
    extraSource: { label: '별도 가감', sub: '±5점 이내', detail: '특별 기여와 지연 사유를 심의해 반영' },
    targetLabel: '종합 평가', targetSub: '기본 100점', linkages: [
      { code: '01', title: '승진 심사', highlight: '60% 반영', lines: ['최근 3년간의 평가 평균을 적용한다.'] },
      { code: '02', title: '직무 교육', highlight: '4명 선발', lines: ['희망자 중 역량 개발 대상을 선정한다.'] },
      { code: '03', title: '우수 포상', highlight: '연 2회', lines: ['반기마다 공동 성과를 심사한다.'] }
    ], footnote: '가감 점수는 기본 배점과 별도로 합산한다. 등급 확정 후 성과급 조정률을 적용한다.'
  });
  const rewards = poster('ed-rewards', 'sankey', '연간 성과보상과 인사 연계', '인사 운영  /  연간 보상 예시', {
    ...spectrum, mode: 'standalone', standalone: {
      promoTitle: '승진 심사 반영 비중', promoValue: '60%', promoGaugePct: 60, promoSub: '평가 실적 60%와 직무 경험 40%를 합산한다.',
      selectTitle: '직무 교육 대상 선발', selectFilled: 4, selectTotal: 9, selectCols: 3, selectSub: '희망자 9명 중 4명을 선발한다.',
      timelineTitle: '연간 포상 일정', timelineItems: [
        { period: '3월', title: '계획 공지', desc: '선정 기준 공유' },
        { period: '6월', title: '상반기 포상', desc: '우수 사례 선정' },
        { period: '9월', title: '후보 추천', desc: '공동 실적 검토' },
        { period: '12월', title: '하반기 포상', desc: '연간 결과 공유' }
      ]
    }, footnote: '성과급은 연간 등급으로 조정하며, 우수 사례는 반기별로 선정한다.'
  });
  const satisfaction = poster('ed-lollipop', 'lollipop', '이용자가 먼저 바꾸고 싶은 것', '이용자 만족도  /  모의 설문', {
    kpis: hero([['62.4%', '설문 응답률', '조사 대상자 기준'], ['31.2%', '전환 의향', '전체 응답자 기준'], ['83.3%', '최우선 개선 요인', '대기 시간 단축']]),
    items: [['대기 시간 단축', 40, 48, 'navy'], ['안내 문구 개선', 10, 14, 'blue'], ['신청 단계 축소', 30, 48, 'navy'], ['상담 채널 확대', 8, 14, 'mint'], ['알림 주기 조정', 15, 48, 'blue']]
      .map(([label, filled, total, tone]) => ({ label, value: Number((filled / total * 100).toFixed(1)), filled, total, fractionLabel: filled + '/' + total + '명', tone })),
    note: '복수 응답 · 이용 경험에 따라 문항별 응답자 수가 다르다. 한 칸은 한 명을 뜻한다.',
    takeaways: insights([
      ['대기 시간', '48명 중 40명이 대기 시간을 줄여 달라고 답했다.'],
      ['이용 안내', '안내 문구를 쉽게 바꾼 뒤 이해도를 다시 측정한다.'],
      ['신청 절차', '반복 입력을 줄인 화면으로 신청 시간을 비교한다.']
    ]),
    footerLeft: '기준선  50% · 75%', footerRight: '다음 분기에 같은 문항으로 재조사'
  });

  const editorialTemplates = [
    ['waterfall', '공공서비스 수용성 · 조건별 낙폭 포스터', '조건별 동의율과 응답 분포 비교', ['폭포', '수용성'], acceptance],
    ['slope', '디지털 행정 전환율 3개년 슬로프 · 전원 달성', '기준선 돌파와 팀별 실적 확인', ['슬로프', '와플'], digital],
    ['skyline', '10개년 인프라 수요 스카이라인 · 교체 주기 단면', '연도별 수요와 설비 도입 시기 연계', ['스카이라인', '코호트'], infrastructure],
    ['sankey', '성과평가 100점 비례 생키 · 차등보상 스펙트럼', '배점 비중과 등급별 보상률 비교', ['생키', '평가'], performanceFlow],
    ['sankey-standalone', '연간 성과보상 차등 스펙트럼 · 인사 연계 (단독판)', '등급별 보상률과 승진·교육·포상 일정', ['보상', '스펙트럼'], rewards],
    ['lollipop', '이용자 만족도 · 개선요인 롤리팝 설문 포스터', '개선 요구 비율과 실제 응답 인원 비교', ['롤리팝', '설문'], satisfaction]
  ].map(([id, name, desc, tags, board]) => ['tpl-' + id, name, '에디토리얼·차트', 'editorial', desc, tags, board]);

  const labeled = values => values.map(label => ({ label }));
  const structureTemplates = [
    ['strata', '중장기 기관 4대 경영목표 · 3단 지층 아키텍처', '네 가지 목표의 배경과 효과', ['목표', '지층'],
      '중장기 경영목표와 기대 효과', '경영 계획  /  전략 체계', {
        summary: '서비스 이용의 문턱을 낮추고, 현장에서 수집한 자료로 운영 방식을 개선한다.',
        groups: labeled(['전략군 가   /   이용 편의', '전략군 나   /   운영 혁신']),
        pillars: labeled(['접근성 확대', '절차 간소화', '자료 표준화', '시설 안정화']),
        rows: [
          { label: '배경·수요', cells: ['방문이 어려운 이용자 증가', '신청 때마다 같은 서류 제출', '부서마다 다른 분류 기준', '노후 설비의 잦은 가동 중단'] },
          { label: '핵심 목적', cells: ['원격 상담 창구 확대', '공통 서류 한 번만 접수', '공통 항목과 코드 통일', '설비별 교체 주기 설정'] },
          { label: '기대 효과', cells: ['상담 대기 시간 단축', '반복 입력 부담 완화', '자료 대조 시간 단축', '긴급 복구 비용 절감'] }
        ],
        note: '점검 기준   /   분기별 이용 기록과 시설 점검표를 직전 분기와 비교한다.'
      }],
    ['stairway', '단계별 디지털 전환 · 거버넌스 계단 단면 로드맵', '전환 조건과 환류 경로', ['계단', '환류'],
      '디지털 전환 단계와 승인 조건', '디지털 전환  /  실행 계획', {
        strategies: labeled(['업무 단순화', '자료 표준화', '서비스 연계', '운영 자동화']),
        levels: labeled(['전략 심의', '사업 조정', '현장 실행']),
        steps: [
          ['진단', '업무 조사', '목록 확정'], ['설계', '표준 수립', '기준 승인'],
          ['실증', '시범 운영', '오류 해소'], ['확산', '전면 적용', '운영 승인']
        ].map(([title, detail, condition], i) => ({ code: String(i), title, detail, condition })),
        feedback: { enabled: true, fromIndex: 2, toIndex: 1, label: '오류가 반복되면 설계 단계로 복귀' }
      }],
    ['mirror', '클라우드 도입 2대 전략 · 5축 미러 스플릿 대조', '두 운영안과 결합 위험', ['클라우드', '비교'],
      '클라우드 도입, 어떤 운영 방식이 맞을까', '운영 전략  /  대안 비교', {
        left: { title: '공용 자원 활용', sub: '수요 변화가 큰 서비스', tone: 'blue' },
        right: { title: '전용 환경 구축', sub: '부하가 일정한 서비스', tone: 'navy' },
        axes: [
          ['초기 비용', '사용량 기준', '필요한 만큼 월별 정산', '설비 선투자', '구축 예산을 먼저 확보'],
          ['확장 속도', '즉시 증설', '접속량에 따라 용량 조절', '계획 증설', '장비 조달 기간을 반영'],
          ['관리 범위', '공동 운영', '공급자가 기반 설비 관리', '직접 운영', '내부 전담팀이 설비 관리'],
          ['자료 통제', '권한 분리', '서비스별 접근 권한 설정', '영역 분리', '업무별 전용 구역 구성'],
          ['복구 방식', '대체 자원', '예비 환경으로 자동 전환', '예비 장비', '정기 훈련으로 복구 검증']
        ].map(([label, leftKey, leftText, rightKey, rightText], i) => ({ code: seq(i), label, leftKey, leftText, rightKey, rightText })),
        riskTitle: '결합 위험', riskBody: '두 환경을 함께 쓰면 장애 대응이 늦어질 수 있다. 복구 책임자를 먼저 정한다.'
      }],
    ['blueprint', '공공데이터 통합 플랫폼 · 3단 블루프린트 & 이용자 전환', '처리 공정과 이용자별 개선 폭', ['플랫폼', '전환'],
      '데이터 통합으로 달라지는 이용 절차', '공공데이터  /  플랫폼 설계', {
        periods: labeled(['도입기', '표준화', '고도화']),
        pipeline: [
          ['수집', '자료원 등록', '연결 24곳'], ['정제', '오류 검출', '정합률 98%'],
          ['통합', '공통 코드 적용', '연계 16종'], ['개방', '검색 창구 운영', '월 800건']
        ].map(([title, role, metric]) => ({ title, role, metric })),
        users: [
          ['일반 이용자', '개별 검색', '15분', '통합 검색', '5분', '10분 단축'],
          ['업무 담당자', '수기 취합', '6시간', '자동 집계', '1시간', '5시간 단축'],
          ['개발 담당자', '개별 신청', '4회', '일괄 신청', '1회', '3회 감소']
        ].map(([label, before, beforeValue, after, afterValue, delta], i) => ({ label, before, beforeValue, after, afterValue, delta, highlight: i === 1 }))
      }],
    ['crossmatrix', '공공사업 5대 분야 × 4대 다원자료 교차검증 매트릭스', '분야별 자료 강도와 검증 사례', ['교차검증', '근거'],
      '사업 분야별 검증 근거와 활용 사례', '사업 점검  /  자료 대조', {
        columns: labeled(['운영 기록', '현장 점검', '설문 조사', '비용 자료']),
        rows: [
          ['접근성', [2, 1, 2, 0], '이용 기록과 설문에서 방문 불편을 대조'],
          ['안전성', [1, 2, 0, 1], '현장 결함을 보수 기록과 비교'],
          ['만족도', [1, 0, 2, 0], '만족도 하락 시점의 대기 시간 확인'],
          ['효율성', [2, 1, 0, 2], '처리 건수와 운영비로 단가 산출'],
          ['지속성', [0, 2, 1, 2], '시설 상태와 예상 교체 비용 검토']
        ].map(([label, cells, example]) => ({ label, cells, example })),
        legend: ['미적용', '보조', '핵심'], caseTitle: '핵심 검증 사례'
      }],
    ['radial', '노사·외부 공동참여 2군 방사형 위원회 거버넌스', '상시 협의와 사안별 심의', ['위원회', '공동참여'],
      '노사와 외부 위원이 함께하는 의사결정', '공동 거버넌스  /  자문과 의결', {
        core: { title: '공동위원회', sub: '조정과 의결' }, leftTitle: '상시 협의체', rightTitle: '사안별 심의체',
        leftNodes: [
          { title: '노사 협의회', sub: '근무 여건 점검', badge: '' },
          { title: '현장 소통단', sub: '현장 의견 수렴', badge: '[검토중]' },
          { title: '운영 협의회', sub: '운영 실적 검토', badge: '' }
        ],
        rightNodes: [
          { title: '외부 자문단', sub: '사업 타당성 검토', badge: '[예정]' },
          { title: '안전 심의회', sub: '설비 개선안 심의', badge: '' },
          { title: '예산 검토단', sub: '재원 배분 검토', badge: '[자료대기]' }
        ],
        legend: '점선 표시는 구성이 확정되지 않은 기구', note: '공동위원회는 의결 결과와 후속 조치를 양쪽 참여 기구에 공유한다.'
      }]
  ].map(([kind, name, desc, tags, title, kicker, data]) =>
    ['tpl-' + kind, name, '에디토리얼·구조', 'editorial', desc, tags, poster('ed-' + kind, kind, title, kicker, data)]);

  const rawTemplates = [
    // Category 1: 추진전략·비전·체계 (6)
    ['tpl-hierarchy-pyramid', '비전과 실행 체계', '추진전략·비전·체계', 'hierarchy', '비전부터 점검까지 다섯 층으로 구성', ['비전', '피라미드', '전략'], pyramid],
    ['tpl-layers-house', '정책 추진 하우스 체계', '추진전략·비전·체계', 'layers', '비전 지붕, 핵심 기둥, 운영 기반을 한 장에 구성', ['하우스', '신전', '전략체계'], policyHouse],
    ['tpl-layers-stack', '다층 플랫폼 아키텍처', '추진전략·비전·체계', 'layers', '인프라부터 응용 서비스까지 계층 구조 시각화', ['아키텍처', '스택', '레이어'], archStack],
    ['tpl-bento-pillars', '4대 전략 기둥과 실행과제', '추진전략·비전·체계', 'dashboard', '네 개 전략 영역과 세부 실행과제를 균형 배치', ['전략기둥', '실행과제', '벤토'], strategyPillars],
    ['tpl-hierarchy-kpi-tree', '목표·성과지표 연계 트리', '추진전략·비전·체계', 'hierarchy', '상위 목표와 하위 성과지표를 가로 위계로 연결', ['목표트리', '지표연계', '위계'], kpiTree],
    ['tpl-cycle-concentric', '정책 생태계 동심원 구조', '추진전략·비전·체계', 'cycle', '핵심 가치에서 외부 환경까지 동심원 계층 배치', ['동심원', '생태계', '계층'], concentricEco],

    // Category 2: 절차·흐름·업무프로세스 (6)
    ['tpl-process-6', '6단계 추진 절차', '절차·흐름·업무프로세스', 'process', '두 줄에 단계와 결과 환류 배치', ['절차', '환류', '6단계'], workPlan],
    ['tpl-process-4', '4단계 업무 처리', '절차·흐름·업무프로세스', 'process', '업무 흐름을 한 줄로 요약', ['절차', '4단계', '요약'], shortPlan],
    ['tpl-process-branch', '조건 분기·예외 처리 절차', '절차·흐름·업무프로세스', 'process', '단계별 기간·담당과 보완 예외 분기 흐름을 함께 표시', ['분기', '예외처리', '담당'], branchProcess],
    ['tpl-cycle-pdca', 'PDCA 개선 순환', '절차·흐름·업무프로세스', 'cycle', '계획부터 개선까지 네 단계 순환 구조', ['PDCA', '순환', '개선'], pdca],
    ['tpl-swimlane-horizontal', '부서별 스윔레인 업무 흐름', '절차·흐름·업무프로세스', 'swimlane', '주체별 레인과 부서 간 인계 화살표를 명확히 표시', ['스윔레인', '인계', '협업'], swimlaneHoriz],
    ['tpl-hybrid-checklist', '단계별 점검표와 제출자료', '절차·흐름·업무프로세스', 'hybrid', '상단 절차 흐름과 하단 다단 헤더 점검표 결합', ['점검표', '체크리스트', '산출물'], hybridChecklist],

    // Category 3: 비교·분석·진단 (6)
    ['tpl-compare-as-is', '업무 방식 개선', '비교·분석·진단', 'compare', '기존 방식과 개선안 비교', ['전후비교', '개선', '전환'], improvement],
    ['tpl-compare-multi', '3대 추진 대안 비교 분석', '비교·분석·진단', 'compare', '세 가지 대안을 비용·효과 기준으로 나란히 대조', ['다중비교', '대안분석', '권장안'], multiCompare],
    ['tpl-matrix-swot', 'SWOT 전략 분석', '비교·분석·진단', 'matrix', '네 가지 요인에서 전략 방향 도출', ['SWOT', '매트릭스', '전략'], strategy],
    ['tpl-matrix-priority', '과제 우선순위', '비교·분석·진단', 'matrix', '중요도와 실행 용이성 기준 4분면 배치', ['우선순위', '4분면', '진단'], priority],
    ['tpl-matrix-scatter', '정책 과제 포지셔닝 분석', '비교·분석·진단', 'matrix', '2축 평면 위 과제의 상대 위치와 중요도를 시각화', ['포지셔닝', '산점도', '리스크'], scatterMatrix],
    ['tpl-cycle-venn', '핵심 요인 교집합 분석', '비교·분석·진단', 'cycle', '세 핵심 요인의 결합과 통합 성과를 벤 다이어그램으로 표현', ['벤다이어그램', '교집합', '요인'], vennCycle],

    // Category 4: 일정·로드맵·변화추이 (6)
    ['tpl-timeline-milestone', '단계별 마일스톤 타임라인', '일정·로드맵·변화추이', 'timeline', '분기별 주요 마일스톤과 핵심 산출물을 시간순 배치', ['타임라인', '마일스톤', '일정'], tlMilestone],
    ['tpl-timeline-gantt', '분기별 사업 추진 간트 로드맵', '일정·로드맵·변화추이', 'timeline', '트랙별 추진 기간과 중복 공정을 간트 막대로 표시', ['간트', '로드맵', '공정'], tlGantt],
    ['tpl-timeline-tracks', '3단계 병행 트랙 중장기 로드맵', '일정·로드맵·변화추이', 'timeline', '도입·확산·고도화 단계별 병행 과제를 트랙으로 정리', ['중장기', '병행트랙', '로드맵'], tlTracks],
    ['tpl-timeline-staircase', '4단계 성숙도·고도화 계단', '일정·로드맵·변화추이', 'timeline', '기초에서 최적화까지 단계적 역량 상승을 계단형으로 표현', ['성숙도', '고도화', '계단'], tlStaircase],
    ['tpl-timeline-history', '제도 변화 연혁·추이 연표', '일정·로드맵·변화추이', 'timeline', '시기별 제도 개편 흐름과 주요 전환점을 연표로 정리', ['연혁', '연표', '추이'], tlHistory],
    ['tpl-hierarchy-funnel', '단계별 전환 깔때기(Funnel)', '일정·로드맵·변화추이', 'hierarchy', '발굴부터 최종 선정까지 단계별 선별 규모를 시각화', ['깔때기', '선별', '전환'], funnel],

    // Category 5: 조직·거버넌스·협력체계 (6)
    ['tpl-hierarchy-tree', '부서·업무 위계', '조직·거버넌스·협력체계', 'hierarchy', '업무 분담과 결과 환류 표시', ['조직도', '위계', '환류'], structure],
    ['tpl-cycle-hub', '협력 네트워크', '조직·거버넌스·협력체계', 'cycle', '중앙 조정과 협력 역할 연결', ['허브', '네트워크', '협력'], network],
    ['tpl-compare-mapping', '과제별 담당 부서', '조직·거버넌스·협력체계', 'compare', '추진 과제와 담당 부서 연결', ['매핑', '업무배정', '담당'], mapping],
    ['tpl-swimlane-raci', 'RACI 역할분담 매트릭스', '조직·거버넌스·협력체계', 'swimlane', '단계별 수행·승인·협의·공유 주체를 한눈에 정리', ['RACI', '역할분담', '거버넌스'], swimlaneRaci],
    ['tpl-layers-governance', '다층 거버넌스 협력 체계', '조직·거버넌스·협력체계', 'layers', '중앙·광역·기초 다층 주체와 조정 체계를 계층화', ['거버넌스', '다층체계', '협력'], governanceLayers],
    ['tpl-swimlane-blueprint', '서비스 블루프린트 전·후방 연계', '조직·거버넌스·협력체계', 'swimlane', '이용자 접점부터 현장 처리·후방 지원까지 세로 레인 연결', ['블루프린트', '접점', '연계'], swimlaneVertical],

    // Category 6: 성과·지표·요약카드 (6)
    ['tpl-kpi-board', '핵심 성과 지표판', '성과·지표·요약카드', 'dashboard', '추진 영역과 대표 지표 요약', ['성과판', 'KPI', '요약'], performance],
    ['tpl-bento-editorial', '사업 계획 요약', '성과·지표·요약카드', 'dashboard', '주제별 핵심 내용을 카드로 구성', ['벤토', '에디토리얼', '요약'], editorial],
    ['tpl-hybrid-side', '흐름도와 실적표', '성과·지표·요약카드', 'hybrid', '업무 흐름과 실적표 좌우 배치', ['실적표', '좌우배치', '결합'], sideResults],
    ['tpl-kpi-delta', '전후 성과 변화·진척 대시보드', '성과·지표·요약카드', 'dashboard', '전후 증감 배지와 달성 진척 막대를 함께 시각화', ['증감지표', '진척바', '대시보드'], kpiDelta],
    ['tpl-bento-checklist', '핵심 권고·점검 콜아웃 보드', '성과·지표·요약카드', 'dashboard', '완료·예정 점검 항목과 핵심 권고를 에디토리얼 카드로 정리', ['권고', '체크리스트', '콜아웃'], bentoCheck],
    ['tpl-bento-allocation', '자원·예산 배분 비율 카드', '성과·지표·요약카드', 'dashboard', '영역별 배분 비율 막대와 증감 현황을 카드로 요약', ['예산배분', '비율', '자원'], bentoAllocation],
    ...editorialTemplates,
    ...structureTemplates
  ];

  const DIAGRAM_TEMPLATES = rawTemplates.map(([id, name, category, archetype, desc, tags, board]) => ({
    id,
    name,
    title: name,
    category,
    archetype,
    desc,
    summary: desc,
    kind: board.kind,
    tags,
    board: Core.clone(board)
  }));

  Object.assign(Core, { CATALOG_CATEGORIES, DIAGRAM_ARCHETYPES, DIAGRAM_TEMPLATES });
})(typeof globalThis !== 'undefined' ? globalThis : window);
