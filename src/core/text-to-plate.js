(function (root) {
  'use strict';
  const Core = (root.DiffPlateCore = root.DiffPlateCore || {});

  const TONE_CYCLE = ['navy', 'blue', 'mint', 'white'];
  const seq = idx => String(idx + 1).padStart(2, '0');
  const circledIndex = ch => {
    const cp = ch ? ch.codePointAt(0) : -1;
    return cp >= 0x2460 && cp <= 0x2473 ? cp - 0x2460 : -1;
  };

  const PATTERN_LABELS = {
    flow: '단계별 흐름',
    hierarchy: '전략 계층 구조',
    compare: '전후 비교·대비',
    swot: '4분면 전략 분석',
    table: '구조화 표·일정',
    timeline: '시기별 로드맵',
    cycle: '순환·환류 체계',
    grid: '핵심 항목 분류'
  };

  const MORPH_TARGETS = {
    process: { id: 'process', kind: 'process', label: '절차 흐름', options: {} },
    pyramid: { id: 'pyramid', kind: 'hierarchy', label: '피라미드', options: { direction: 'pyramid' } },
    compare: { id: 'compare', kind: 'compare', label: '전후 대비', options: { layout: 'rows' } },
    grid: { id: 'grid', kind: 'bento', label: '벤토 그리드', options: {} },
    bento: { id: 'bento', kind: 'bento', label: '벤토 그리드', options: {} },
    timeline: { id: 'timeline', kind: 'timeline', label: '타임라인', options: { mode: 'milestone' } },
    cycle: { id: 'cycle', kind: 'cycle', label: '순환 구조', options: { mode: 'cycle' } },
    hub: { id: 'hub', kind: 'cycle', label: '허브 방사', options: { mode: 'hub' } },
    matrix: { id: 'matrix', kind: 'matrix', label: '매트릭스', options: {} },
    layers: { id: 'layers', kind: 'layers', label: '계층 체계', options: { mode: 'house' } },
    'diagram-table': { id: 'diagram-table', kind: 'hybrid', label: '도식+표', options: { arrangement: 'stack' } },
    hybrid: { id: 'hybrid', kind: 'hybrid', label: '도식+표', options: { arrangement: 'stack' } },
    swimlane: { id: 'swimlane', kind: 'swimlane', label: '스윔레인', options: { orientation: 'horizontal' } },
    hierarchy: { id: 'hierarchy', kind: 'hierarchy', label: '위계 트리', options: { direction: 'down' } },
    kpi: { id: 'kpi', kind: 'kpi', label: '성과판', options: {} }
  };

  const QUICK_MORPH_IDS = ['process', 'pyramid', 'compare', 'grid', 'timeline', 'cycle', 'layers', 'diagram-table'];

  const TEXT_TO_PLATE_EXAMPLES = [
    {
      id: 'flow',
      label: '① 4단계 업무 흐름',
      pattern: 'flow',
      text: [
        '# 스마트 업무 자동화 추진 절차',
        '1. 현황 진단 -> 업무 병목 및 반복 작업 식별',
        '  - 부서별 수기 처리 구간 조사',
        '  - 핵심 개선 과제 도출',
        '2. 표준 설계 -> 데이터 연계 및 승인 흐름 정립',
        '  - 입력 양식 표준화',
        '  - 검증 규칙 정의',
        '3. 시범 적용 -> 핵심 부서 대상 파일럿 운영',
        '  - 처리 시간 단축 효과 측정',
        '  - 현장 의견 수렴',
        '4. 전면 확산 -> 전사 배포 및 정기 환류',
        '  - 운영 가이드 배포',
        '  - 분기별 성과 점검'
      ].join('\n')
    },
    {
      id: 'hierarchy',
      label: '② 전략 계층 구조',
      pattern: 'hierarchy',
      text: [
        '# 디지털 전환 중장기 전략 체계',
        '비전: 데이터 기반의 민첩한 의사결정 체계 확립',
        '목표: 업무 처리 속도 40% 향상 및 품질 편차 최소화',
        '전략 1: 업무 프로세스 표준화',
        '  - 공통 서식 및 분류 기준 정립',
        '  - 단계별 승인 절차 간소화',
        '전략 2: 데이터 통합 및 활용 고도화',
        '  - 부서 간 지표 대시보드 연계',
        '  - 실시간 이상 징후 점검',
        '기반: 보안 준수 · 역량 교육 · 지속 환류 거버넌스'
      ].join('\n')
    },
    {
      id: 'compare',
      label: '③ 현황 vs 개선 대비',
      pattern: 'compare',
      text: [
        '# 보고서 도식 제작 방식 개선 (현황 vs 목표)',
        'AS-IS / TO-BE',
        '자료 수집: 개별 메일·메신저 분산 접수 -> 단일 워크스페이스 통합 인입',
        '도식 편집: 이미지 박제로 재수정 불가 -> 원본 구조 내장 파일로 즉시 재편집',
        '인쇄 검수: 육안 확인 및 수동 축소 조정 -> 최소 글자·흑백 대비 자동 프리플라이트',
        '버전 관리: 파일명 수기 구분 및 이력 유실 -> 스냅샷 타임라인과 전후 시각 비교'
      ].join('\n')
    },
    {
      id: 'table',
      label: '④ 분기별 추진 표',
      pattern: 'table',
      text: [
        '# 연간 품질 고도화 분기별 추진 계획',
        '| 분기 | 핵심 과제 | 주관 팀 | 목표 산출물 |',
        '| --- | --- | --- | --- |',
        '| 1분기 | 기준 정립 및 현황 진단 | 기획팀 | 표준 가이드 초안 |',
        '| 2분기 | 핵심 템플릿 및 도구 구축 | 개발팀 | 시범 버전 배포 |',
        '| 3분기 | 파일럿 적용 및 현장 검증 | 운영팀 | 품질 점검 보고서 |',
        '| 4분기 | 전면 확산 및 성과 환류 | 지원팀 | 연간 성과 백서 |'
      ].join('\n')
    }
  ];

  const cleanStr = v => String(v ?? '').trim();
  const cleanLines = v => String(v ?? '').split(/\r?\n/).map(s => s.trim()).filter(Boolean);

  function stripMarker(raw) {
    const text = cleanStr(raw);
    if (!text) return { code: '', text: '', bullet: false, numbered: false };
    // Circled numbers (U+2460..U+2473)
    const cIdx = circledIndex(text[0]);
    if (cIdx >= 0) {
      return { code: seq(cIdx), text: text.slice(1).replace(/^[\s.:)-]+/, '').trim(), bullet: false, numbered: true };
    }
    // Step / Phase / Stage prefix
    let m = text.match(/^(?:[-*•·▸▪]\s+)?(?:Step\s*(\d{1,2})|(\d{1,2})\s*단계|Phase\s*(\d{1,2}))\s*[:.)-]?\s+(.+)$/i);
    if (m) {
      const n = Number(m[1] || m[2] || m[3]);
      return { code: seq(Math.max(0, n - 1)), text: m[4].trim(), bullet: false, numbered: true };
    }
    // Standard numbered list "1. ", "01) "
    m = text.match(/^(?:[-*•·▸▪]\s+)?(\d{1,2})[.)]\s+(.+)$/);
    if (m) {
      return { code: m[1].padStart(2, '0'), text: m[2].trim(), bullet: false, numbered: true };
    }
    // Bullet prefix
    m = text.match(/^[-*•·▸▪+]\s+(.+)$/);
    if (m) {
      return { code: '', text: m[1].trim(), bullet: true, numbered: false };
    }
    return { code: '', text, bullet: false, numbered: false };
  }

  function parseTableRow(line) {
    const trimmed = cleanStr(line);
    if (!trimmed) return null;
    if (trimmed.includes('|')) {
      const rawCells = trimmed.replace(/^\|/, '').replace(/\|$/, '').split('|').map(c => c.trim());
      if (rawCells.length >= 2) return rawCells;
    }
    if (trimmed.includes('\t')) {
      const rawCells = trimmed.split('\t').map(c => c.trim());
      if (rawCells.length >= 2) return rawCells;
    }
    return null;
  }

  function isMarkdownSeparator(cells) {
    return Array.isArray(cells) && cells.length >= 2 && cells.every(c => /^:?-{2,}:?$/.test(c));
  }

  function detectSwotCode(title) {
    const t = cleanStr(title);
    if (/^(?:S\b|\[S\]|강점|Strength)/i.test(t)) return 'S';
    if (/^(?:W\b|\[W\]|약점|Weakness)/i.test(t)) return 'W';
    if (/^(?:O\b|\[O\]|기회|Opportunity)/i.test(t)) return 'O';
    if (/^(?:T\b|\[T\]|위협|Threat)/i.test(t)) return 'T';
    return '';
  }

  function detectHierarchyRole(text) {
    const t = cleanStr(text);
    const m = t.match(/^(비전|미션|목표|핵심목표|핵심\s*목표|전략(?:\s*\d+)?|추진전략(?:\s*\d+)?|과제(?:\s*\d+)?|세부과제(?:\s*\d+)?|기반|인프라|원칙|거버넌스|Vision|Mission|Goal|Strategy|Foundation)\s*[:：]\s*(.+)$/i);
    if (m) return { role: m[1].trim(), content: m[2].trim() };
    return null;
  }

  function detectPeriodCue(text) {
    const t = cleanStr(text);
    const m = t.match(/\b(Q[1-4]|[1-4]분기|상반기|하반기|\d{1,2}월|\d차년도|단기|중기|장기|Phase\s*\d)\b/i);
    return m ? m[1] : '';
  }

  function parseOutlineText(rawText) {
    const source = String(rawText ?? '');
    const rawLines = source.split(/\r\n?|\n/);
    const nonEmpty = rawLines.filter(l => l.trim().length > 0);

    const outline = {
      title: '새 도식',
      subtitle: '',
      pattern: 'grid',
      patternLabel: PATTERN_LABELS.grid,
      signals: {
        hasArrows: false,
        hasCompare: false,
        hasHierarchyKeywords: false,
        hasTable: false,
        hasSwot: false,
        hasTimeline: false,
        hasCycle: false,
        hasNumbers: false,
        maxDepth: 0
      },
      items: [],
      columns: [],
      rows: [],
      pairs: [],
      levels: [],
      leftHeader: '기존 현황',
      rightHeader: '개선 방향',
      rawLineCount: nonEmpty.length
    };

    if (!nonEmpty.length) {
      outline.items = [
        { code: '01', title: '핵심 단계 1', sub: '주요 내용 입력', details: ['세부 실행 항목'], depth: 0, badge: '', period: '1단계', owner: '' },
        { code: '02', title: '핵심 단계 2', sub: '검토 및 조정', details: ['기준 점검 및 보완'], depth: 0, badge: '', period: '2단계', owner: '' },
        { code: '03', title: '핵심 단계 3', sub: '완료 및 공유', details: ['성과 정리 및 환류'], depth: 0, badge: '', period: '3단계', owner: '' }
      ];
      outline.pattern = 'flow';
      outline.patternLabel = PATTERN_LABELS.flow;
      return outline;
    }

    let startIndex = 0;
    let titleFound = false;
    const contentLines = [];

    // 1) Extract title/subtitle & compare header lines
    for (let i = 0; i < rawLines.length; i++) {
      const line = rawLines[i];
      const trimmed = line.trim();
      if (!trimmed) continue;

      if (!titleFound && /^#\s+(.+)$/.test(trimmed)) {
        outline.title = trimmed.replace(/^#\s+/, '').trim();
        titleFound = true;
        continue;
      }
      if (titleFound && !outline.subtitle && /^##\s+(.+)$/.test(trimmed)) {
        outline.subtitle = trimmed.replace(/^##\s+/, '').trim();
        continue;
      }
      if (!titleFound && /^(?:제목|Title)\s*[:：]\s*(.+)$/i.test(trimmed)) {
        outline.title = trimmed.replace(/^(?:제목|Title)\s*[:：]\s*/i, '').trim();
        titleFound = true;
        continue;
      }
      // Compare header cue line e.g. "AS-IS / TO-BE" or "기존 vs 개선"
      const cmpHeader = trimmed.match(/^(AS-IS|기존(?:\s*방식)?|현황|현재|전|Before|장점)\s*(?:\/|vs\.?|VS\.?|→|->|대비)\s*(TO-BE|개선(?:\s*방향)?|목표|미래|후|After|단점)$/i);
      if (cmpHeader) {
        outline.signals.hasCompare = true;
        outline.leftHeader = cmpHeader[1].trim();
        outline.rightHeader = cmpHeader[2].trim();
        continue;
      }
      contentLines.push({ raw: line, trimmed, indent: line.match(/^\s*/)[0].replace(/\t/g, '  ').length });
    }

    // Check if first content line is a plain standalone title (no bullet, no arrow, no table, no colon hierarchy keyword)
    if (!titleFound && contentLines.length >= 2) {
      const first = contentLines[0].trimmed;
      const isTable = Boolean(parseTableRow(first));
      const isList = /^[-*•·▸▪+]\s|^\d+[.)]\s|^[\u2460-\u2473]/.test(first);
      const isArrow = /->|→|=>/.test(first);
      const isHier = Boolean(detectHierarchyRole(first));
      const isCompareLine = /:\s*.+(?:->|→|\/|vs\.?)/i.test(first);
      if (!isTable && !isList && !isArrow && !isHier && !isCompareLine && first.length <= 42) {
        outline.title = first;
        titleFound = true;
        startIndex = 1;
      }
    }

    const activeLines = contentLines.slice(startIndex);
    const fullLower = source.toLowerCase();
    if (/as-is|to-be|현황\s*vs|기존\s*vs|기존\s*\/\s*개선|전후\s*비교|before\s*\/\s*after/i.test(source)) {
      outline.signals.hasCompare = true;
    }
    if (/순환|pdca|사이클|cycle/i.test(outline.title + ' ' + outline.subtitle) ||
        (/순환|pdca|피드백|사이클/i.test(fullLower) && !outline.signals.hasArrows)) {
      outline.signals.hasCycle = true;
    }

    // 2) Separate table lines vs outline lines
    const tableLines = [];
    const outlineLines = [];
    for (const entry of activeLines) {
      const cells = parseTableRow(entry.trimmed);
      if (cells) {
        tableLines.push(cells);
      } else {
        outlineLines.push(entry);
      }
    }

    if (tableLines.length >= 2) {
      outline.signals.hasTable = true;
      const headerCells = tableLines[0];
      const dataStart = isMarkdownSeparator(tableLines[1]) ? 2 : 1;
      const alignments = isMarkdownSeparator(tableLines[1])
        ? tableLines[1].map(c => c.endsWith(':') ? (c.startsWith(':') ? 'center' : 'right') : 'left')
        : headerCells.map(() => 'left');
      const colCount = Math.max(headerCells.length, ...tableLines.slice(dataStart).map(r => r.length));
      outline.columns = Array.from({ length: colCount }, (_, idx) => ({
        key: 'c' + (idx + 1),
        label: headerCells[idx] || ('열 ' + (idx + 1)),
        align: alignments[idx] || 'left',
        widthWeight: idx === 0 ? 1 : 1.4
      }));
      outline.rows = tableLines.slice(dataStart)
        .filter(r => !isMarkdownSeparator(r))
        .map((r, rIdx) => ({
          id: 'r' + (rIdx + 1),
          group: '',
          cells: Array.from({ length: colCount }, (_, cIdx) => r[cIdx] || ''),
          status: rIdx === tableLines.slice(dataStart).length - 1 ? 'highlight' : 'normal'
        }));
      if (!titleFound && outline.columns.length) {
        outline.title = outline.columns.slice(0, 2).join(' · ') + ' 정리';
      }
    }

    // 3) Parse outline lines (arrows, compare pairs, hierarchy keywords, indented tree)
    let currentTop = null;
    let compareSide = null; // 'left' | 'right' for sectioned AS-IS / TO-BE blocks
    const leftBucket = [];
    const rightBucket = [];

    for (const entry of outlineLines) {
      const { trimmed, indent } = entry;
      const depth = indent >= 4 ? 2 : indent >= 2 ? 1 : 0;
      if (depth > outline.signals.maxDepth) outline.signals.maxDepth = depth;

      // Section switchers for AS-IS / TO-BE blocks
      if (depth === 0 && /^(?:\[?(?:AS-IS|기존(?:\s*현황|\s*방식)?|현황|현재|Before)\]?)\s*[:：]?$/i.test(trimmed)) {
        outline.signals.hasCompare = true;
        outline.leftHeader = trimmed.replace(/[\[\]:：]/g, '').trim();
        compareSide = 'left';
        continue;
      }
      if (depth === 0 && /^(?:\[?(?:TO-BE|개선(?:\s*방향|\s*목표)?|목표|After)\]?)\s*[:：]?$/i.test(trimmed)) {
        outline.signals.hasCompare = true;
        outline.rightHeader = trimmed.replace(/[\[\]:：]/g, '').trim();
        compareSide = 'right';
        continue;
      }

      if (compareSide && (depth > 0 || /^[-*•·▸▪+]|\d+[.)]/.test(trimmed))) {
        const stripped = stripMarker(trimmed);
        if (compareSide === 'left') leftBucket.push(stripped.text);
        else rightBucket.push(stripped.text);
        continue;
      }
      compareSide = null;

      // Inline contrast with category: "자료 수집: 기존 내용 -> 개선 내용"
      const catArrow = depth === 0 && trimmed.match(/^([^:：>→\-]{1,22})\s*[:：]\s*(.+?)\s*(?:->|→|=>)\s*(.+)$/);
      if (catArrow) {
        const [, category, leftPart, rightPart] = catArrow;
        const strippedCat = stripMarker(category);
        const isNumberedStep = strippedCat.numbered || /^\d/.test(category.trim());
        if (!isNumberedStep && (outline.signals.hasCompare || outlineLines.length >= 2)) {
          outline.signals.hasCompare = true;
          outline.pairs.push({
            id: 'p' + (outline.pairs.length + 1),
            category: strippedCat.text,
            leftTitle: leftPart.trim(),
            leftDesc: '',
            rightTitle: rightPart.trim(),
            rightDesc: '',
            badge: '',
            status: outline.pairs.length === 0 ? 'highlight' : 'normal'
          });
          currentTop = {
            code: strippedCat.code || seq(outline.items.length),
            title: strippedCat.text,
            sub: leftPart.trim() + ' → ' + rightPart.trim(),
            details: [leftPart.trim(), rightPart.trim()],
            depth: 0,
            badge: '',
            period: detectPeriodCue(strippedCat.text),
            owner: ''
          };
          outline.items.push(currentTop);
          continue;
        }
      }

      // Inline contrast with "vs" or " / "
      const vsMatch = depth === 0 && trimmed.match(/^([^:：]{1,20})\s*[:：]\s*(.+?)\s+(?:vs\.?|VS\.?)\s+(.+)$/);
      if (vsMatch) {
        outline.signals.hasCompare = true;
        const [, cat, lVal, rVal] = vsMatch;
        outline.pairs.push({
          id: 'p' + (outline.pairs.length + 1),
          category: stripMarker(cat).text,
          leftTitle: lVal.trim(),
          leftDesc: '',
          rightTitle: rVal.trim(),
          rightDesc: '',
          badge: '',
          status: outline.pairs.length === 0 ? 'highlight' : 'normal'
        });
        currentTop = {
          code: seq(outline.items.length),
          title: stripMarker(cat).text,
          sub: lVal.trim() + ' → ' + rVal.trim(),
          details: [lVal.trim(), rVal.trim()],
          depth: 0,
          badge: '',
          period: '',
          owner: ''
        };
        outline.items.push(currentTop);
        continue;
      }

      // Hierarchy keywords: "비전: ...", "목표: ...", "전략 1: ..."
      const hier = depth === 0 ? detectHierarchyRole(trimmed) : null;
      if (hier) {
        outline.signals.hasHierarchyKeywords = true;
        const levelEntry = {
          code: hier.role,
          title: hier.content,
          sub: hier.role,
          items: []
        };
        outline.levels.push(levelEntry);
        currentTop = {
          code: hier.role,
          title: hier.content,
          sub: hier.role,
          details: [],
          depth: 0,
          badge: hier.role,
          period: '',
          owner: '',
          _levelRef: levelEntry
        };
        outline.items.push(currentTop);
        continue;
      }

      // Arrow flow line: "A -> B -> C" or "1. 현황 진단 -> 병목 식별"
      const arrowParts = trimmed.split(/\s*(?:->|→|=>|▶)\s*/).filter(Boolean);
      if (arrowParts.length >= 2) {
        outline.signals.hasArrows = true;
        const firstPart = stripMarker(arrowParts[0]);
        if (firstPart.numbered) outline.signals.hasNumbers = true;

        if (arrowParts.length === 2 && (firstPart.numbered || outlineLines.some(l => l.indent >= 2))) {
          // "1. 현황 진단 -> 업무 병목 식별" (title -> subtitle/detail)
          currentTop = {
            code: firstPart.code || seq(outline.items.length),
            title: firstPart.text,
            sub: arrowParts[1].trim(),
            details: [arrowParts[1].trim()],
            depth: 0,
            badge: '',
            period: detectPeriodCue(firstPart.text + ' ' + arrowParts[1]),
            owner: ''
          };
          outline.items.push(currentTop);
        } else if (arrowParts.length >= 3 || (arrowParts.length === 2 && !outline.signals.hasCompare)) {
          // Chain of steps on one line: "접수 -> 검토 -> 승인 -> 완료"
          if (arrowParts.length === 2 && outline.signals.hasCompare) {
            outline.pairs.push({
              id: 'p' + (outline.pairs.length + 1),
              category: seq(outline.pairs.length),
              leftTitle: firstPart.text,
              leftDesc: '',
              rightTitle: arrowParts[1].trim(),
              rightDesc: '',
              badge: '',
              status: 'normal'
            });
          }
          arrowParts.forEach((part, pIdx) => {
            const sp = stripMarker(part);
            const item = {
              code: sp.code || seq(outline.items.length),
              title: sp.text,
              sub: '',
              details: [],
              depth: 0,
              badge: '',
              period: detectPeriodCue(sp.text),
              owner: ''
            };
            outline.items.push(item);
            if (pIdx === arrowParts.length - 1) currentTop = item;
          });
        }
        continue;
      }

      // Sub-item (indented under currentTop)
      const stripped = stripMarker(trimmed);
      if (stripped.numbered) outline.signals.hasNumbers = true;

      if (depth > 0 && currentTop) {
        currentTop.details.push(stripped.text);
        if (currentTop._levelRef) currentTop._levelRef.items.push(stripped.text);
        continue;
      }

      // Top-level item (possibly "제목: 설명" or plain line)
      let itemTitle = stripped.text;
      let itemSub = '';
      const colonSplit = stripped.text.match(/^([^:：]{1,24})\s*[:：]\s*(.+)$/);
      if (colonSplit && !detectSwotCode(stripped.text)) {
        itemTitle = colonSplit[1].trim();
        itemSub = colonSplit[2].trim();
      }
      const swot = detectSwotCode(stripped.text);
      currentTop = {
        code: swot || stripped.code || seq(outline.items.length),
        title: swot ? stripped.text.replace(/^(?:S|W|O|T|\[[SWOT]\])\s*[:.)-]?\s*/i, '').trim() || stripped.text : itemTitle,
        sub: itemSub,
        details: itemSub ? [itemSub] : [],
        depth: 0,
        badge: '',
        period: detectPeriodCue(stripped.text),
        owner: ''
      };
      outline.items.push(currentTop);
    }

    // Merge bucketed AS-IS / TO-BE pairs
    if (leftBucket.length || rightBucket.length) {
      const count = Math.max(leftBucket.length, rightBucket.length);
      for (let i = 0; i < count; i++) {
        const lText = leftBucket[i] || '';
        const rText = rightBucket[i] || '';
        outline.pairs.push({
          id: 'p' + (outline.pairs.length + 1),
          category: seq(i),
          leftTitle: lText || '기존 항목',
          leftDesc: '',
          rightTitle: rText || '개선 항목',
          rightDesc: '',
          badge: '',
          status: i === 0 ? 'highlight' : 'normal'
        });
        outline.items.push({
          code: seq(outline.items.length),
          title: rText || lText || ('항목 ' + (i + 1)),
          sub: lText && rText ? (lText + ' → ' + rText) : (lText || rText),
          details: [lText, rText].filter(Boolean),
          depth: 0,
          badge: '',
          period: '',
          owner: ''
        });
      }
    }

    // If table exists and no separate outline items were given, derive items from table rows
    if (outline.rows.length && !outline.items.length) {
      outline.rows.forEach((row, idx) => {
        const c0 = row.cells[0] || seq(idx);
        const c1 = row.cells[1] || c0;
        const rest = row.cells.slice(2).filter(Boolean);
        const periodCue = detectPeriodCue(c0) || c0;
        outline.items.push({
          code: seq(idx),
          title: c1,
          sub: c0 !== c1 ? c0 : '',
          details: rest.length ? rest : (c0 !== c1 ? [c0] : []),
          depth: 0,
          badge: rest.length >= 2 ? rest[rest.length - 1] : '',
          period: periodCue,
          owner: rest[0] || ''
        });
      });
    }

    // Clean internal _levelRef pointers
    outline.items.forEach(it => { delete it._levelRef; });

    // Check SWOT & Timeline signals
    const swotCodes = new Set(outline.items.map(it => detectSwotCode(it.code + ' ' + it.title)).filter(Boolean));
    if (swotCodes.size >= 3 || /\bswot\b/i.test(source)) {
      outline.signals.hasSwot = true;
    }
    const periodHits = outline.items.filter(it => Boolean(it.period)).length;
    if (periodHits >= 2 || (outline.rows.length >= 2 && outline.rows.filter(r => Boolean(detectPeriodCue(r.cells[0]))).length >= 2)) {
      outline.signals.hasTimeline = true;
    }

    // Determine primary pattern
    if (outline.signals.hasSwot) {
      outline.pattern = 'swot';
    } else if (outline.signals.hasTable && outline.rows.length >= 1) {
      outline.pattern = 'table';
    } else if (outline.signals.hasCompare && outline.pairs.length >= 1) {
      outline.pattern = 'compare';
    } else if (outline.signals.hasHierarchyKeywords && outline.levels.length >= 2) {
      outline.pattern = 'hierarchy';
    } else if (outline.signals.hasCycle && !outline.signals.hasNumbers) {
      outline.pattern = 'cycle';
    } else if (outline.signals.hasArrows || outline.signals.hasNumbers) {
      outline.pattern = 'flow';
    } else if (outline.signals.hasTimeline) {
      outline.pattern = 'timeline';
    } else if (outline.signals.hasCycle) {
      outline.pattern = 'cycle';
    } else {
      outline.pattern = 'grid';
    }
    outline.patternLabel = PATTERN_LABELS[outline.pattern] || PATTERN_LABELS.grid;

    // Fallback when single line without items
    if (!outline.items.length) {
      outline.items.push({
        code: '01',
        title: outline.title || '핵심 내용',
        sub: outline.subtitle || '',
        details: [],
        depth: 0,
        badge: '',
        period: '',
        owner: ''
      });
    }

    if (!titleFound && outline.items.length) {
      outline.title = outline.items[0].title.slice(0, 28) || '새 도식';
    }

    return outline;
  }

  function resolveMorphTarget(targetEngine) {
    const key = cleanStr(targetEngine).toLowerCase();
    if (Object.hasOwn(MORPH_TARGETS, key)) return MORPH_TARGETS[key];
    if (Object.hasOwn(Core.BOARD_KINDS, key)) {
      return { id: key, kind: key, label: Core.BOARD_KINDS[key], options: {} };
    }
    return MORPH_TARGETS.process;
  }

  function buildBoardFromOutline(outline, targetEngine, options = {}) {
    const target = resolveMorphTarget(targetEngine);
    const kind = target.kind;
    const base = options.baseBoard;
    const board = Core.createEmptyBoard(kind, outline.title || '새 도식');

    if (base) {
      for (const prop of ['id', 'kicker', 'revision', 'brief', 'mm', 'dpi', 'face', 'palette', 'scaleMode', 'ragMode', 'showChecks', 'cardPadding', 'cardLeading']) {
        if (base[prop] !== undefined) board[prop] = Core.clone(base[prop]);
      }
      if (base.sourceMeta) board.sourceMeta = Core.clone(base.sourceMeta);
      if (Array.isArray(base.revisions)) board.revisions = Core.clone(base.revisions);
    }
    if (options.palette && Object.hasOwn(Core.PALETTES, options.palette)) board.palette = options.palette;
    if (options.face && Object.hasOwn(Core.FACES, options.face)) board.face = options.face;
    if (Number.isInteger(options.mm) && options.mm >= 60 && options.mm <= 350) board.mm = options.mm;
    if (options.ragMode && ['off', 'natural', 'near-perfect'].includes(options.ragMode)) board.ragMode = options.ragMode;
    board.title = cleanStr(outline.title) || board.title || '새 도식';
    if (outline.subtitle && !base?.kicker) board.kicker = outline.subtitle.slice(0, 32);
    board.kind = kind;

    const items = (outline.items && outline.items.length)
      ? outline.items
      : [{ code: '01', title: board.title, sub: '', details: [], badge: '', period: '1단계', owner: '' }];

    if (kind === 'process') {
      board.process.cols = items.length <= 2 ? 2 : items.length === 4 ? 4 : items.length >= 6 ? 3 : Math.min(3, items.length);
      board.process.steps = items.map((it, idx) => ({
        id: 's' + (idx + 1),
        code: it.code || seq(idx),
        title: it.title || ('단계 ' + (idx + 1)),
        items: it.details && it.details.length ? it.details.slice() : (it.sub ? [it.sub] : []),
        badge: it.badge || '',
        status: idx === items.length - 1 && items.length >= 3 ? 'highlight' : 'normal',
        ...(it.period ? { duration: it.period } : {}),
        ...(it.owner ? { owner: it.owner } : {})
      }));
      if (outline.signals?.hasCycle && items.length >= 2) {
        board.process.feedback = { enabled: true, fromIndex: items.length - 1, toIndex: 0, label: '결과 환류 · 차기 반영' };
      }
    } else if (kind === 'hierarchy') {
      const direction = options.direction || target.options.direction || 'pyramid';
      board.hierarchy.direction = direction;
      if (direction === 'pyramid' || direction === 'funnel') {
        const nodes = items.map((it, idx) => ({
          id: 'n' + (idx + 1),
          parent: idx === 0 ? null : 'n' + idx,
          label: [it.code && !/^\d{2}$/.test(it.code) ? it.code : '', it.title].filter(Boolean).join(' · ') || ('계층 ' + (idx + 1)),
          desc: (it.details && it.details.length ? it.details : (it.sub ? [it.sub] : [])).join('\n'),
          w: 220,
          font: idx === 0 ? 18 : 16,
          tone: TONE_CYCLE[idx % 4],
          offset: { right: [0, 0], down: [0, 0] }
        }));
        board.hierarchy.nodes = nodes;
      } else {
        const rootId = 'n1';
        const nodes = [{
          id: rootId,
          parent: null,
          label: board.title,
          desc: outline.subtitle || '',
          w: 200,
          font: 18,
          tone: 'navy',
          offset: { right: [0, 0], down: [0, 0] }
        }];
        items.forEach((it, idx) => {
          nodes.push({
            id: 'n' + (idx + 2),
            parent: rootId,
            label: it.title || ('항목 ' + (idx + 1)),
            desc: (it.details && it.details.length ? it.details : (it.sub ? [it.sub] : [])).join('\n'),
            w: 184,
            font: 16,
            tone: TONE_CYCLE[(idx + 1) % 4],
            offset: { right: [0, 0], down: [0, 0] }
          });
        });
        board.hierarchy.nodes = nodes;
      }
    } else if (kind === 'compare') {
      board.compare.layout = options.layout || target.options.layout || 'rows';
      board.compare.leftHeader = outline.leftHeader || '기존 현황';
      board.compare.rightHeader = outline.rightHeader || '개선 방향';
      board.compare.arrowLabel = '개선 전환';
      if (Array.isArray(outline.pairs) && outline.pairs.length) {
        board.compare.pairs = outline.pairs.map((p, idx) => ({
          id: 'p' + (idx + 1),
          category: p.category || seq(idx),
          leftTitle: p.leftTitle || '',
          leftDesc: p.leftDesc || '',
          rightTitle: p.rightTitle || '',
          rightDesc: p.rightDesc || '',
          badge: p.badge || '',
          status: p.status || (idx === 0 ? 'highlight' : 'normal')
        }));
      } else {
        board.compare.pairs = items.map((it, idx) => {
          const det = it.details && it.details.length ? it.details : [];
          return {
            id: 'p' + (idx + 1),
            category: it.code || seq(idx),
            leftTitle: it.title || ('항목 ' + (idx + 1)),
            leftDesc: det.length >= 2 ? det[0] : (it.sub || ''),
            rightTitle: det.length >= 1 ? det[det.length - 1] : it.title,
            rightDesc: det.length > 2 ? det.slice(1, -1).join('\n') : '',
            badge: it.badge || '',
            status: idx === 0 ? 'highlight' : 'normal'
          };
        });
      }
    } else if (kind === 'bento') {
      board.bento.skin = options.skin || 'cards';
      board.bento.cols = items.length === 3 || items.length === 6 ? 3 : 2;
      board.bento.groups = items.map((it, idx) => {
        const lines = it.details && it.details.length ? it.details : (it.sub ? [it.sub] : [it.title]);
        return {
          id: 'g' + (idx + 1),
          title: it.title || ('영역 ' + (idx + 1)),
          mono: it.code || seq(idx),
          span: 1,
          tone: TONE_CYCLE[idx % 4],
          items: lines.map((line, lIdx) => ({
            id: 'i' + (lIdx + 1),
            text: line,
            sub: '',
            status: 'normal'
          }))
        };
      });
    } else if (kind === 'timeline') {
      const count = items.length;
      board.timeline.mode = options.mode || target.options.mode || 'milestone';
      board.timeline.periodLabel = outline.subtitle || '단계별 추진 일정';
      board.timeline.axisLabels = items.map((it, idx) => it.period || it.code || (idx + 1) + '단계');
      board.timeline.events = items.map((it, idx) => ({
        id: 'ev' + (idx + 1),
        code: it.code || seq(idx),
        period: it.period || (idx + 1) + '단계',
        title: it.title || ('단계 ' + (idx + 1)),
        desc: (it.details && it.details.length ? it.details : (it.sub ? [it.sub] : [])).join('\n'),
        trackId: '',
        start: Math.round(idx * (100 / Math.max(1, count))),
        span: Math.max(12, Math.round(100 / Math.max(1, count))),
        milestone: true,
        status: idx === count - 1 ? 'highlight' : 'normal'
      }));
    } else if (kind === 'cycle') {
      board.cycle.mode = options.mode || target.options.mode || (items.length > 4 ? 'hub' : 'cycle');
      board.cycle.centerTitle = board.title;
      board.cycle.centerSub = outline.subtitle || '핵심 순환 체계';
      board.cycle.arrowDir = 'both';
      board.cycle.nodes = items.map((it, idx) => ({
        id: 'n' + (idx + 1),
        code: it.code || seq(idx),
        title: it.title || ('요소 ' + (idx + 1)),
        desc: (it.details && it.details.length ? it.details : (it.sub ? [it.sub] : [])).join('\n'),
        status: idx === 0 ? 'highlight' : 'normal'
      }));
    } else if (kind === 'matrix') {
      board.matrix.showAxes = !outline.signals?.hasSwot;
      board.matrix.xAxis = outline.leftHeader && outline.signals?.hasCompare ? outline.leftHeader : '실행 용이성';
      board.matrix.yAxis = outline.rightHeader && outline.signals?.hasCompare ? outline.rightHeader : '전략적 중요도';
      board.matrix.quadrants = items.slice(0, 9).map((it, idx) => ({
        id: 'q' + (idx + 1),
        code: it.code || seq(idx),
        title: it.title || ('구획 ' + (idx + 1)),
        items: it.details && it.details.length ? it.details.slice() : (it.sub ? [it.sub] : []),
        tone: TONE_CYCLE[idx % 4],
        status: idx === 0 ? 'highlight' : 'normal'
      }));
      if (board.matrix.quadrants.length > 4) board.matrix.gridCols = 3;
      board.matrix.summaryTitle = outline.subtitle ? '핵심 방향' : '';
      board.matrix.summary = outline.subtitle || '';
    } else if (kind === 'layers') {
      const levels = outline.levels && outline.levels.length >= 2 ? outline.levels : null;
      const hasVision = levels && /^(비전|미션|Vision|Mission)/i.test(levels[0].code);
      if (hasVision && levels.length >= 3) {
        board.layers.mode = 'house';
        board.layers.roof = { label: levels[0].title, sub: levels[0].code };
        const middle = levels.slice(1, levels.length > 3 ? -1 : levels.length);
        const baseTier = levels.length > 3 ? levels.slice(-1) : [];
        board.layers.pillars = middle.slice(0, 4).map((lv, idx) => ({
          id: 'p' + (idx + 1),
          code: lv.code || seq(idx),
          title: lv.title,
          items: lv.items.length ? lv.items.slice() : [lv.title],
          tone: TONE_CYCLE[idx % 4],
          status: idx === 0 ? 'highlight' : 'normal'
        }));
        board.layers.tiers = baseTier.map((lv, idx) => ({
          id: 't' + (idx + 1),
          code: lv.code || '기반',
          title: lv.title,
          sub: '',
          items: lv.items.slice(),
          tone: 'mint',
          status: 'normal'
        }));
      } else {
        board.layers.mode = options.mode || 'stack';
        board.layers.roof = { label: board.title, sub: outline.subtitle || '' };
        board.layers.tiers = items.map((it, idx) => ({
          id: 't' + (idx + 1),
          code: it.code || seq(idx),
          title: it.title || ('계층 ' + (idx + 1)),
          sub: it.sub || '',
          items: it.details && it.details.length ? it.details.slice() : [],
          tone: TONE_CYCLE[idx % 4],
          status: idx === 0 ? 'highlight' : 'normal'
        }));
      }
    } else if (kind === 'hybrid') {
      board.hybrid.arrangement = options.arrangement || target.options.arrangement || 'stack';
      board.hybrid.diagramTitle = '핵심 흐름 요약';
      board.hybrid.diagramNodes = items.slice(0, 5).map((it, idx) => ({
        id: 'd' + (idx + 1),
        title: it.title || ('단계 ' + (idx + 1)),
        sub: it.period || it.sub || it.details?.[0] || '',
        status: idx === 0 ? 'highlight' : 'normal'
      }));
      if (Array.isArray(outline.columns) && outline.columns.length && Array.isArray(outline.rows) && outline.rows.length) {
        board.hybrid.tableTitle = '세부 추진 표';
        board.hybrid.columns = Core.clone(outline.columns);
        board.hybrid.rows = Core.clone(outline.rows);
      } else if (Array.isArray(outline.pairs) && outline.pairs.length) {
        board.hybrid.tableTitle = '전후 비교 정리';
        board.hybrid.columns = [
          { key: 'cat', label: '구분', align: 'center', widthWeight: 1 },
          { key: 'before', label: outline.leftHeader || '기존', align: 'left', widthWeight: 1.8 },
          { key: 'after', label: outline.rightHeader || '개선', align: 'left', widthWeight: 1.8 }
        ];
        board.hybrid.rows = outline.pairs.map((p, idx) => ({
          id: 'r' + (idx + 1),
          group: '',
          cells: [p.category || seq(idx), p.leftTitle, p.rightTitle],
          status: p.status || 'normal'
        }));
      } else {
        board.hybrid.tableTitle = '항목별 세부 내용';
        board.hybrid.columns = [
          { key: 'code', label: '구분', align: 'center', widthWeight: 0.9 },
          { key: 'title', label: '핵심 항목', align: 'left', widthWeight: 1.5 },
          { key: 'detail', label: '세부 내용', align: 'left', widthWeight: 2.6 }
        ];
        board.hybrid.rows = items.map((it, idx) => ({
          id: 'r' + (idx + 1),
          group: '',
          cells: [it.code || seq(idx), it.title, (it.details && it.details.length ? it.details.join(' · ') : it.sub || '-')],
          status: idx === 0 ? 'highlight' : 'normal'
        }));
      }
    } else if (kind === 'swimlane') {
      board.swimlane.orientation = options.orientation || target.options.orientation || 'horizontal';
      const ownerNames = [...new Set(items.map(it => it.owner || it.sub || '추진팀').filter(Boolean))].slice(0, 4);
      const lanes = (ownerNames.length ? ownerNames : ['주관팀']).map((name, idx) => ({
        id: 'l' + (idx + 1),
        title: name,
        role: '',
        tone: TONE_CYCLE[idx % 4]
      }));
      const laneByName = new Map(lanes.map(l => [l.title, l.id]));
      board.swimlane.lanes = lanes;
      board.swimlane.stages = items.map((it, idx) => it.period || it.code || (idx + 1) + '단계');
      board.swimlane.steps = items.map((it, idx) => ({
        id: 'st' + (idx + 1),
        laneId: laneByName.get(it.owner || it.sub || '추진팀') || lanes[0].id,
        stage: idx,
        code: it.code || seq(idx),
        title: it.title || ('단계 ' + (idx + 1)),
        desc: (it.details || []).join('\n'),
        badge: it.badge || '',
        raci: '',
        status: idx === 0 ? 'highlight' : 'normal'
      }));
      board.swimlane.handoffs = board.swimlane.steps.slice(1).map((st, idx) => ({
        id: 'h' + (idx + 1),
        from: board.swimlane.steps[idx].id,
        to: st.id,
        label: '',
        dash: 'solid'
      }));
    } else if (Core.STRUCTURE_KINDS.includes(kind)) {
      const source = outline.structureSource;
      if (source?.kind === kind && Core.validBoard({ ...board, [kind]: source.data })) {
        board[kind] = Core.clone(source.data);
      } else {
        Core.fillStructure(board, items.map(item => ({
          title: item.title, sub: item.sub, items: item.details || []
        })));
      }
    } else if (kind === 'kpi') {
      board.kpi.pillarsTitle = '핵심 영역';
      board.kpi.pillars = items.slice(0, 3).map((it, idx) => ({
        id: 'p' + (idx + 1), title: it.title, sub: it.sub || it.details?.[0] || '', status: 'normal'
      }));
      board.kpi.leftTitle = '추진 단계';
      board.kpi.leftSteps = items.slice(0, 4).map((it, idx) => ({
        id: 'l' + (idx + 1), title: it.title, sub: it.details?.[0] || it.sub || '', status: 'normal'
      }));
      board.kpi.rightTitle = '주요 내용';
      board.kpi.rightBlocks = items.slice(0, 2).map((it, idx) => ({
        id: 'rb' + (idx + 1), title: it.title, lines: it.details?.length ? it.details.slice() : [it.sub || it.title], status: 'normal'
      }));
      board.kpi.kpiTitle = '핵심 지표';
      board.kpi.kpis = items.slice(0, 4).map((it, idx) => ({
        id: 'm' + (idx + 1), label: it.title, value: it.period || it.code || seq(idx), status: idx === 0 ? 'highlight' : 'normal'
      }));
    }

    const normalized = Core.normalizeBoard(board);
    const sig = computeProjectionSignature(normalized);
    const storedOutline = Core.clone(outline);
    storedOutline.projectionSignature = sig;
    normalized.meta = {
      ...(base?.meta && typeof base.meta === 'object' ? Core.clone(base.meta) : {}),
      morphSource: storedOutline
    };
    return normalized;
  }

  function extractLiveOutline(board) {
    const b = Core.normalizeBoard(board);
    const outline = {
      title: b.title || '새 도식',
      subtitle: b.kicker && b.kicker !== '도식' ? b.kicker : '',
      pattern: 'grid',
      patternLabel: PATTERN_LABELS.grid,
      signals: {
        hasArrows: false, hasCompare: false, hasHierarchyKeywords: false,
        hasTable: false, hasSwot: false, hasTimeline: false, hasCycle: false,
        hasNumbers: false, maxDepth: 0
      },
      items: [],
      columns: [],
      rows: [],
      pairs: [],
      levels: [],
      leftHeader: '기존 현황',
      rightHeader: '개선 방향',
      rawLineCount: 0
    };

    if (b.kind === 'process') {
      outline.pattern = 'flow';
      outline.items = (b.process.steps || []).map((st, idx) => ({
        code: st.code || seq(idx),
        title: st.title || '',
        sub: [st.duration, st.owner].filter(Boolean).join(' · '),
        details: Array.isArray(st.items) ? st.items.slice() : [],
        depth: 0,
        badge: st.badge || '',
        period: st.duration || '',
        owner: st.owner || ''
      }));
    } else if (b.kind === 'hierarchy') {
      outline.pattern = 'hierarchy';
      const nodes = b.hierarchy.nodes || [];
      const isChain = b.hierarchy.direction === 'pyramid' || b.hierarchy.direction === 'funnel';
      const srcNodes = isChain ? nodes : (nodes.length > 1 ? nodes.slice(1) : nodes);
      outline.items = srcNodes.map((n, idx) => ({
        code: seq(idx),
        title: n.label || '',
        sub: n.metric || '',
        details: cleanLines(n.desc),
        depth: 0,
        badge: n.metric || '',
        period: '',
        owner: ''
      }));
      outline.levels = outline.items.map(it => ({ code: it.code, title: it.title, sub: it.sub, items: it.details.slice() }));
    } else if (b.kind === 'compare') {
      outline.pattern = 'compare';
      outline.signals.hasCompare = true;
      outline.leftHeader = b.compare.leftHeader || '기존 현황';
      outline.rightHeader = b.compare.rightHeader || '개선 방향';
      outline.pairs = Core.clone(b.compare.pairs || []);
      outline.items = (b.compare.pairs || []).map((p, idx) => ({
        code: p.category || seq(idx),
        title: p.leftTitle || p.rightTitle || ('항목 ' + (idx + 1)),
        sub: p.leftTitle && p.rightTitle ? (p.leftTitle + ' → ' + p.rightTitle) : '',
        details: [p.leftDesc, p.rightTitle, p.rightDesc].filter(Boolean),
        depth: 0,
        badge: p.badge || '',
        period: '',
        owner: ''
      }));
    } else if (b.kind === 'bento') {
      outline.pattern = 'grid';
      outline.items = (b.bento.groups || []).map((g, idx) => ({
        code: g.mono || seq(idx),
        title: g.title || '',
        sub: '',
        details: (g.items || []).map(it => it.sub ? (it.text + ' · ' + it.sub) : it.text).filter(Boolean),
        depth: 0,
        badge: '',
        period: '',
        owner: ''
      }));
    } else if (b.kind === 'timeline') {
      outline.pattern = 'timeline';
      outline.signals.hasTimeline = true;
      outline.subtitle = b.timeline.periodLabel || outline.subtitle;
      outline.items = (b.timeline.events || []).map((ev, idx) => ({
        code: ev.code || seq(idx),
        title: ev.title || '',
        sub: ev.period || '',
        details: cleanLines(ev.desc),
        depth: 0,
        badge: ev.badge || '',
        period: ev.period || '',
        owner: ''
      }));
    } else if (b.kind === 'cycle') {
      outline.pattern = 'cycle';
      outline.signals.hasCycle = true;
      outline.subtitle = b.cycle.centerSub || outline.subtitle;
      outline.items = (b.cycle.nodes || []).map((n, idx) => ({
        code: n.code || seq(idx),
        title: n.title || '',
        sub: '',
        details: cleanLines(n.desc),
        depth: 0,
        badge: '',
        period: '',
        owner: ''
      }));
    } else if (b.kind === 'matrix') {
      outline.pattern = 'swot';
      outline.leftHeader = b.matrix.xAxis || outline.leftHeader;
      outline.rightHeader = b.matrix.yAxis || outline.rightHeader;
      outline.items = (b.matrix.quadrants || []).map((q, idx) => ({
        code: q.code || seq(idx),
        title: q.title || '',
        sub: '',
        details: Array.isArray(q.items) ? q.items.slice() : [],
        depth: 0,
        badge: '',
        period: '',
        owner: ''
      }));
    } else if (b.kind === 'layers') {
      outline.pattern = 'hierarchy';
      outline.signals.hasHierarchyKeywords = true;
      const entries = [];
      if (b.layers.roof?.label && b.layers.mode === 'house') {
        entries.push({ code: b.layers.roof.sub || '비전', title: b.layers.roof.label, sub: '', items: [] });
      }
      (b.layers.pillars || []).forEach((p, idx) => entries.push({ code: p.code || seq(idx), title: p.title, sub: '', items: p.items || [] }));
      (b.layers.tiers || []).forEach((t, idx) => entries.push({ code: t.code || seq(idx), title: t.title, sub: t.sub || '', items: t.items || [] }));
      outline.levels = entries.map(e => ({ code: e.code, title: e.title, sub: e.sub, items: e.items.slice() }));
      outline.items = entries.map((e, idx) => ({
        code: e.code || seq(idx),
        title: e.title || '',
        sub: e.sub || '',
        details: e.items.slice(),
        depth: 0,
        badge: '',
        period: '',
        owner: ''
      }));
    } else if (b.kind === 'hybrid') {
      outline.pattern = 'table';
      outline.signals.hasTable = true;
      outline.columns = Core.clone(b.hybrid.columns || []);
      outline.rows = Core.clone(b.hybrid.rows || []);
      const fromDiagram = (b.hybrid.diagramNodes || []).map((d, idx) => ({
        code: seq(idx),
        title: d.title || '',
        sub: d.sub || '',
        details: cleanLines(d.sub),
        depth: 0,
        badge: '',
        period: '',
        owner: ''
      }));
      const fromRows = (b.hybrid.rows || []).map((r, idx) => ({
        code: r.cells?.[0] || seq(idx),
        title: r.cells?.[1] || r.cells?.[0] || ('항목 ' + (idx + 1)),
        sub: r.cells?.[0] || '',
        details: (r.cells || []).slice(2).filter(Boolean),
        depth: 0,
        badge: r.badge || '',
        period: detectPeriodCue(r.cells?.[0] || ''),
        owner: ''
      }));
      outline.items = fromRows.length >= fromDiagram.length ? fromRows : fromDiagram;
    } else if (b.kind === 'swimlane') {
      outline.pattern = 'flow';
      const laneMap = new Map((b.swimlane.lanes || []).map(l => [l.id, l.title]));
      outline.items = (b.swimlane.steps || []).map((st, idx) => ({
        code: st.code || seq(idx),
        title: st.title || '',
        sub: laneMap.get(st.laneId) || '',
        details: cleanLines(st.desc),
        depth: 0,
        badge: st.badge || st.raci || '',
        period: (b.swimlane.stages || [])[st.stage] || '',
        owner: laneMap.get(st.laneId) || ''
      }));
    } else if (b.kind === 'kpi') {
      outline.pattern = 'grid';
      const combined = [
        ...(b.kpi.pillars || []).map(p => ({ title: p.title, sub: p.sub })),
        ...(b.kpi.leftSteps || []).map(s => ({ title: s.title, sub: s.sub }))
      ];
      outline.items = combined.map((c, idx) => ({
        code: seq(idx),
        title: c.title || '',
        sub: c.sub || '',
        details: cleanLines(c.sub),
        depth: 0,
        badge: '',
        period: '',
        owner: ''
      }));
    }

    if (Core.EDITORIAL_ENGINE_KINDS.includes(b.kind)) {
      const ir = Core.extractSemanticIR(b);
      if (Core.STRUCTURE_KINDS.includes(b.kind)) {
        // Fixed grids and connectors have no equivalent in a flat outline.
        outline.structureSource = { kind: b.kind, data: Core.clone(b[b.kind]) };
      } else outline.signals.hasNumbers = true;
      outline.items = [...ir.groups, ...ir.metrics].map((item, idx) => ({
        code: item.code || seq(idx), title: item.title || item.label || '', sub: item.sub || item.value || '',
        details: item.items?.length ? item.items.slice() : cleanLines(item.sub || item.value),
        depth: 0, badge: '', period: '', owner: ''
      }));
    }
    outline.patternLabel = PATTERN_LABELS[outline.pattern] || PATTERN_LABELS.grid;
    return outline;
  }

  function computeProjectionSignature(board) {
    const live = extractLiveOutline(board);
    return JSON.stringify({
      k: board.kind,
      t: live.title,
      i: live.items.map(it => [it.title, it.details.join('|')]),
      structure: live.structureSource
    });
  }

  function extractCanonicalOutline(board) {
    const live = extractLiveOutline(board);
    const saved = board?.meta?.morphSource;
    if (!saved || typeof saved !== 'object' || !Array.isArray(saved.items) || !saved.items.length) {
      return live;
    }
    const currentSig = computeProjectionSignature(board);
    if (saved.projectionSignature && saved.projectionSignature === currentSig) {
      return Core.clone(saved);
    }
    // User edited text after morphing: preserve untouched morphSource items while reflecting live edits
    const merged = Core.clone(saved);
    // An edited projection supersedes the previous structure on return.
    if (live.structureSource) merged.structureSource = live.structureSource;
    else delete merged.structureSource;
    merged.title = live.title || merged.title;
    if (live.items.length) {
      live.items.forEach((liveItem, idx) => {
        if (idx < merged.items.length) {
          if (liveItem.title) merged.items[idx].title = liveItem.title;
          if (liveItem.details && liveItem.details.length) merged.items[idx].details = liveItem.details.slice();
        } else {
          merged.items.push(Core.clone(liveItem));
        }
      });
    }
    return merged;
  }

  function morphBoardEngine(board, targetEngine, options = {}) {
    if (!board || typeof board !== 'object') {
      throw new Error('변환할 보드가 없습니다.');
    }
    const target = resolveMorphTarget(targetEngine);
    const outline = extractCanonicalOutline(board);
    const next = buildBoardFromOutline(outline, target.id, {
      ...target.options,
      ...options,
      baseBoard: board
    });
    if (next.scene) delete next.scene;
    return {
      board: next,
      targetEngine: target.id,
      targetKind: next.kind,
      targetLabel: target.label,
      outline,
      preservedItemCount: outline.items.length
    };
  }

  function pickThreeProposals(outline) {
    const p = outline.pattern;
    if (p === 'flow') {
      return [
        { engine: 'process', reason: '화살표·순번 흐름에 맞춰 단계별 실행 카드와 연결 화살표를 배치합니다.' },
        { engine: 'timeline', reason: '동일 단계를 추진 일정과 마일스톤 중심의 시간축 구조로 전환합니다.' },
        { engine: 'cycle', reason: '지속적 점검·환류 관점으로 강조하는 순환 도식으로 시각화합니다.' }
      ];
    }
    if (p === 'hierarchy') {
      return [
        { engine: 'layers', reason: '비전·목표·전략·기반 키워드를 정책 하우스 계층 체계로 구조화합니다.' },
        { engine: 'pyramid', reason: '상위 비전에서 하위 실행 과제까지 단계적 피라미드 위계로 전개합니다.' },
        { engine: 'grid', reason: '전략 영역별 핵심 실행 항목을 균형 잡힌 벤토 카드로 정리합니다.' }
      ];
    }
    if (p === 'compare') {
      return [
        { engine: 'compare', reason: '기존 현황과 개선 목표를 좌우 화살표 대조 카드로 선명하게 비교합니다.' },
        { engine: 'diagram-table', reason: '핵심 전환 요약 도식과 전후 비교표를 상하로 결합해 가독성을 높입니다.' },
        { engine: 'matrix', reason: '비교 항목을 4분면 전략 매트릭스로 재구성해 우선순위를 부각합니다.' }
      ];
    }
    if (p === 'swot') {
      return [
        { engine: 'matrix', reason: '강점·약점·기회·위협 4개 영역을 표준 전략 매트릭스로 배치합니다.' },
        { engine: 'grid', reason: '핵심 분석 항목을 카드형 벤토 그리드로 정돈해 한눈에 비교합니다.' },
        { engine: 'layers', reason: '내·외부 요인을 전략 계층 스택 구조로 재해석해 제시합니다.' }
      ];
    }
    if (p === 'table') {
      return [
        { engine: 'diagram-table', reason: '입력 표 구조를 그대로 살리면서 상단 핵심 흐름 도식을 자동 결합합니다.' },
        { engine: outline.signals.hasTimeline ? 'timeline' : 'grid', reason: outline.signals.hasTimeline ? '분기·시기 열을 감지해 마일스톤 로드맵으로 시각화합니다.' : '표의 각 행을 핵심 요약 카드 그리드로 전환해 시각 집중도를 높입니다.' },
        { engine: 'process', reason: '표 항목을 순차 추진 단계 카드로 풀어내어 실행 흐름을 강조합니다.' }
      ];
    }
    if (p === 'timeline') {
      return [
        { engine: 'timeline', reason: '시기·분기 신호를 감지해 시간축 마일스톤 로드맵으로 전개합니다.' },
        { engine: 'process', reason: '일정 단계를 업무 절차 흐름 카드로 재배치해 실행 관점을 강조합니다.' },
        { engine: 'diagram-table', reason: '단계 요약 도식과 추진 일정표를 함께 배치해 보고서 밀도를 높입니다.' }
      ];
    }
    if (p === 'cycle') {
      return [
        { engine: 'cycle', reason: '반복·환류 맥락을 살려 중심 목표와 순환 고리 도식으로 구성합니다.' },
        { engine: 'process', reason: '순환 단계를 선형 업무 절차와 환류 화살표로 명확히 전개합니다.' },
        { engine: 'grid', reason: '각 순환 요소의 핵심 내용을 벤토 카드 묶음으로 간결히 정리합니다.' }
      ];
    }
    return [
      { engine: 'grid', reason: '개조식 항목과 세부 내용을 균형 잡힌 벤토 그리드 카드로 정돈합니다.' },
      { engine: 'process', reason: '항목 간 추진 순서를 단계별 절차 흐름 도식으로 연결합니다.' },
      { engine: 'layers', reason: '핵심 구성 요소를 다층 아키텍처 스택으로 체계화합니다.' }
    ];
  }

  function proposeDiagramsFromText(rawText, opts = {}) {
    const outline = parseOutlineText(rawText);
    const specs = pickThreeProposals(outline);
    const rankLabels = ['1안 최적 추천', '2안 구조 대안', '3안 시각 대안'];
    const scores = [94, 84, 76];

    const proposals = specs.map((spec, idx) => {
      const target = resolveMorphTarget(spec.engine);
      const board = buildBoardFromOutline(outline, target.id, {
        ...target.options,
        palette: opts.palette || 'cobalt',
        face: opts.face || 'reportPair',
        mm: opts.mm || 160,
        ragMode: opts.ragMode || 'off'
      });
      Core.createRevisionSnapshot(board, { rev: 0, label: 'v0-원본', locked: true });
      return {
        rank: idx + 1,
        label: rankLabels[idx],
        engine: target.id,
        kind: board.kind,
        engineLabel: target.label,
        reason: spec.reason,
        score: scores[idx],
        board
      };
    });

    return { outline, proposals };
  }

  Object.assign(Core, {
    MORPH_TARGETS,
    QUICK_MORPH_IDS,
    TEXT_TO_PLATE_EXAMPLES,
    parseOutlineText,
    proposeDiagramsFromText,
    extractCanonicalOutline,
    morphBoardEngine
  });
})(typeof globalThis !== 'undefined' ? globalThis : window);
