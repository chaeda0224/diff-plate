(function (root) {
  'use strict';
  const Core = (root.DiffPlateCore = root.DiffPlateCore || {});

  const fallback = '"Apple SD Gothic Neo", "Malgun Gothic", sans-serif';
  const pretendard = '"Pretendard Variable", Pretendard, Freesentation, ' + fallback;
  const freesentation = 'Freesentation, "Freesentation 7 Bold", "Freesentation 6 SemiBold", "Pretendard Variable", Pretendard, ' + fallback;
  const paperlogyTitle = "'Paperlogy', '페이퍼로지', 'Freesentation', '프리젠테이션', sans-serif";
  const freesentationBody = "'Freesentation', '프리젠테이션', sans-serif";
  const face = (label, titleStack, bodyStack = titleStack) => ({ label, titleStack, bodyStack });
  const FACES = {
    reportPair: face('프리젠테이션 제목 · 프리텐다드 본문', freesentation, pretendard),
    'paperlogy-freesentation': face('제목 페이퍼로지 · 본문 프리젠테이션 (Paperlogy + Freesentation)', paperlogyTitle, freesentationBody),
    paperlogy: face('페이퍼로지 (Paperlogy)', paperlogyTitle, paperlogyTitle),
    pretendard: face('프리텐다드', pretendard),
    freesentation: face('프리젠테이션', freesentation),
    noto: face('Noto Sans CJK KR', '"Noto Sans CJK KR", "Noto Sans KR", ' + fallback),
    serif: face('바탕·명조', 'AppleMyungjo, Batang, "Noto Serif CJK KR", serif')
  };
  const checkColors = { checkBg: '#fff6e6', checkBorder: '#a66a21', checkInk: '#7a4514' };
  const PALETTES = {
    cobalt: {
      label: 'diff. 코발트', primary: '#002F8D', secondary: '#2452b3', accent: '#0f766e',
      tint: '#edf2fc', paper: '#ffffff', ink: '#121c2d', muted: '#52627a', border: '#9fb5d6',
      checkBg: '#fff8ea', checkBorder: '#b76a25', checkInk: '#7f4412'
    },
    'pattern-c': {
      label: 'Pattern C · 공공 네이비',
      primary: '#1E56A8', secondary: '#142F45', accent: '#2B6CB0',
      tint: '#EDF3F7', headerTint: '#DCE8F0', paper: '#ffffff',
      ink: '#142F45', muted: '#4A607A', border: '#9CB6CF',
      checkBg: '#fff8ea', checkBorder: '#b76a25', checkInk: '#7f4412',
      defaultCornerStyle: 'sharp'
    },
    navy: { label: '네이비', primary: '#264565', secondary: '#183956', accent: '#246b64', tint: '#e7f1fc', paper: '#ffffff', ink: '#172b3f', muted: '#435871', border: '#738da8', ...checkColors },
    forest: { label: '포리스트', primary: '#173f38', secondary: '#204d43', accent: '#327168', tint: '#e3f4ef', paper: '#ffffff', ink: '#203a32', muted: '#435e54', border: '#6b978a', ...checkColors },
    editorial: { label: '에디토리얼', primary: '#263849', secondary: '#38495b', accent: '#795735', tint: '#f1f3f5', paper: '#ffffff', ink: '#22313f', muted: '#495968', border: '#7d8994', ...checkColors },
    mono: { label: '흑백 대비', primary: '#222222', secondary: '#353535', accent: '#444444', tint: '#eeeeee', paper: '#ffffff', ink: '#191919', muted: '#444444', border: '#666666', checkBg: '#f4f4f4', checkBorder: '#555555', checkInk: '#252525' }
  };
  const BOARD_KINDS = {
    process: '절차도(1줄/2줄)',
    matrix: '2×2 매트릭스·SWOT',
    compare: '전후 비교·매핑',
    cycle: '순환·허브 방사',
    hierarchy: '위계·피라미드',
    hybrid: '도식+표 결합',
    kpi: '고도화·성과판',
    bento: '벤토 그리드',
    timeline: '타임라인·로드맵',
    swimlane: '스윔레인·RACI',
    layers: '레이어·하우스 체계',
    waterfall: '에디토리얼 폭포·분할바',
    slope: '슬로프그래프·와플 유닛',
    skyline: '스카이라인·지층 단면',
    sankey: '비례 생키·발산 스펙트럼',
    lollipop: '빅넘버·롤리팝 표본유닛',
    strata: '지층 아키텍처', stairway: '계단 단면 로드맵', mirror: '미러 스플릿 대조',
    blueprint: '시스템 블루프린트', crossmatrix: '교차검증 매트릭스', radial: '방사형 거버넌스'
  };
  const STRUCTURE_KINDS = ['strata', 'stairway', 'mirror', 'blueprint', 'crossmatrix', 'radial'];
  const EDITORIAL_ENGINE_KINDS = ['waterfall', 'slope', 'skyline', 'sankey', 'lollipop', ...STRUCTURE_KINDS];
  const STRUCTURE_LIMITS = {
    'stairway.strategies': [4, 5], 'stairway.levels': [3, 4],
    'crossmatrix.columns': [4, 5], 'crossmatrix.rows': [4, 5],
    'radial.leftNodes': [1, Infinity], 'radial.rightNodes': [1, Infinity]
  };

  const statuses = ['normal', 'highlight', 'check'];
  const tones = ['auto', 'navy', 'blue', 'mint', 'white', 'check'];
  const ports = ['n', 'e', 's', 'w'];
  const patterns = ['solid', 'dash', 'dot'];
  const routes = ['elbow', 'straight', 'curve'];
  const arrows = ['none', 'start', 'end', 'both'];
  const legacyFaces = [...Object.keys(FACES), 'system', 'apple', 'malgun', 'nanum'];
  const reservedKeys = new Set(['__proto__', 'constructor', 'prototype']);
  const own = (obj, key) => obj != null && Object.hasOwn(obj, key);
  const object = value => value != null && typeof value === 'object' && !Array.isArray(value);
  const string = value => typeof value === 'string';
  const named = value => string(value) && value.trim().length > 0;
  const oneOf = values => value => values.includes(value);
  const within = (value, min, max) => Number.isFinite(value) && value >= min && value <= max;
  const range = (min, max) => value => within(value, min, max);
  const integer = (value, min, max) => Number.isInteger(value) && value >= min && value <= max;
  const listOf = (value, check) => Array.isArray(value) && Array.from(value).every(check);
  const fields = (obj, checks) => object(obj) &&
    Object.entries(checks).every(([key, check]) => own(obj, key) && check(obj[key]));
  const optionalFields = (obj, checks) =>
    Object.entries(checks).every(([key, check]) => !own(obj, key) || check(obj[key]));
  const strings = value => listOf(value, string);
  const status = oneOf(statuses);
  const id = value => named(value) && !reservedKeys.has(value);
  const byId = (items, key = 'id') => new Map(items.map(item => [item[key], item]));
  const items = (check, key = 'id', optional = null) => value =>
    listOf(value, item => fields(item, { [key]: id, ...check }) && (!optional || optionalFields(item, optional))) &&
    byId(value, key).size === value.length;
  const clone = value => value === undefined ? undefined : JSON.parse(JSON.stringify(value));
  const clamp = (value, min, max) => Math.min(max, Math.max(min, value));
  const evenFont = value => clamp(Math.ceil(value / 2) * 2, 12, 34);
  const nextId = () => 'b-' + (root.crypto?.randomUUID?.() || Math.random().toString(36).slice(2)).replace(/\d/g, digit => 'abcdefghij'[digit]);
  const sequence = index => String(index + 1).padStart(2, '0');
  const checkMark = '[확인필요]';
  const textStatus = (...texts) => texts.some(value => value.includes(checkMark)) ? 'check' : 'normal';
  const isoTimestamp = /^\d{4}-\d{2}-\d{2}(?:T\d{2}:\d{2}(?::\d{2}(?:\.\d{1,3})?)?Z?)?$/;
  const sceneMeasurement = /^(?:(?:mailBase|revisions\.\d+\.snapshot)\.)?scene\.(?:width|height|nodes\.\d+\.(?:x|y|w|h|titleSize|bodySize)|edges\.\d+\.(?:via\.\d+|labelAt)\.[01])$/;
  const sceneStyledMeasurement = /^(?:(?:mailBase|revisions\.\d+\.snapshot)\.)?scene\.(?:nodes\.\d+\.graphic\.(?:(strokeWidth|radius|fontWeight|lineHeight|baseline|head|origW|origH|opacity)|((?:start|end)\.[01]))|edges\.\d+\.(weight|head|gap))$/;
  const metaTimestampField = /^(?:(?:mailBase|revisions\.\d+\.snapshot)\.)?(?:sourceMeta\.importedAt|revisions\.\d+\.createdAt|meta\.revisionHistory\.\d+\.createdAt|meta\.roundtrip\.exportedAt)$/;

  function isSceneMeasurement(field, value) {
    if (sceneMeasurement.test(field)) return true;
    const match = sceneStyledMeasurement.exec(field);
    if (!match) return false;
    const [, graphicKey, endpoint, edgeKey] = match;
    if (graphicKey) return graphicNumbers[graphicKey](value);
    if (endpoint) return normalizedCoordinate(value);
    return edgeNumbers[edgeKey](value);
  }

  const emailPattern = /\x40/g;
  const keywordIdPattern = /(?:주민등록번호|외국인등록번호|여권번호|계좌번호|보험번호|면허번호|카드번호|전화번호|연락처)\s*[:：]?\s*[A-Z\d][\w\s-]{2,}/gi;
  const alphaNumIdPattern = /[A-Z]\s*[\d][A-Z\d][\d\s-]{6,}/gi;
  const phonePattern = /(?:01[016789]|02|0[3-6][1-5]|070)[\s.-]*\d{3,4}[\s.-]*\d{4}/g;
  const longNumberPattern = /(?:\d[\s().\/+·_-]*){7,}/g;
  const reportUnitSuffix = /^\s*(?:원|만원|천원|억원|조원|달러|%p|%|건|명|개|회|시간|일|개월|년|mm|cm|m|km|px|pt|dpi|ppi|톤|kg)(?![A-Za-z가-힣])/i;
  const dateLikeToken = /^\d{4}[./-]\d{1,2}(?:[./-]\d{1,2})?(?:\s*[~～〜–\u2014-]\s*\d{2,4}(?:[./-]\d{1,2}){0,2})?$/;
  const yearRangeToken = /^\d{4}\s*[~～〜–\u2014-]\s*\d{4}$/;
  const yearPairToken = /^(?:19|20)\d{2}\s*[·,/~～〜–\u2014-]\s*(?:19|20)\d{2}$/;
  const isYearPair = raw => yearPairToken.test(String(raw || '').replace(/^[\s()]+|[\s().\/+·_-]+$/g, ''));

  function classifyPrivate(text, mode = 'strict') {
    if (!string(text) || !text) return [];
    const normalized = text.normalize('NFKC').replace(/[\u200b-\u200d\ufeff]/g, '');
    const results = [];
    const addMatch = (kind, raw, index, severity) => {
      const start = Math.max(0, index - 8);
      const end = Math.min(normalized.length, index + raw.length + 8);
      results.push({ kind, match: raw, index, severity, snippet: normalized.slice(start, end) });
    };
    for (const m of normalized.matchAll(emailPattern)) addMatch('email', m[0], m.index, 'error');
    for (const m of normalized.matchAll(keywordIdPattern)) addMatch('keyword-id', m[0], m.index, 'error');
    for (const m of normalized.matchAll(alphaNumIdPattern)) addMatch('alphanum-id', m[0], m.index, 'error');
    for (const m of normalized.matchAll(longNumberPattern)) {
      const raw = m[0].trim();
      if (isYearPair(raw)) continue;
      const tail = normalized.slice(m.index + m[0].length, m.index + m[0].length + 12);
      const isPhone = new RegExp('^' + phonePattern.source + '$').test(raw);
      if (isPhone) {
        addMatch('phone', raw, m.index, 'error');
      } else if (mode === 'working' && (dateLikeToken.test(raw) || yearRangeToken.test(raw) || reportUnitSuffix.test(tail))) {
        addMatch('report-number', raw, m.index, 'warning');
      } else {
        addMatch('long-number', raw, m.index, 'error');
      }
    }
    return results;
  }

  function hasPrivate(text, options = {}) {
    if (!string(text)) return false;
    const mode = options.mode === 'working' ? 'working' : 'strict';
    if (mode === 'strict') {
      const normalized = text.normalize('NFKC').replace(/[\u200b-\u200d\ufeff]/g, '');
      if (/\x40|[A-Z]\s*[\d][A-Z\d][\d\s-]{6,}|(?:주민등록번호|외국인등록번호|여권번호|계좌번호|보험번호|면허번호|카드번호|전화번호|연락처)\s*[:：]?\s*[A-Z\d]/i.test(normalized)) {
        return true;
      }
      for (const m of normalized.matchAll(longNumberPattern)) {
        if (isYearPair(m[0].trim())) continue;
        return true;
      }
      return false;
    }
    return classifyPrivate(text, mode).some(entry => entry.severity === 'error');
  }

  function screenProject(project, options = {}) {
    const mode = options.mode === 'working' ? 'working' : 'strict';
    const hits = [];
    const findings = [];
    function record(boardId, boardTitle, field, rawText) {
      const matches = classifyPrivate(rawText, mode);
      if (!matches.length) return;
      const hasError = matches.some(m => m.severity === 'error');
      if (hasError) hits.push({ boardId, field });
      for (const m of matches) {
        findings.push({
          boardId, boardTitle, field, kind: m.kind,
          snippet: m.snippet, severity: m.severity
        });
      }
    }
    function scan(value, boardId, boardTitle, field, ancestors, plainPath = true) {
      if (typeof value === 'number' && plainPath && isSceneMeasurement(field, value)) return;
      if (string(value) && plainPath && metaTimestampField.test(field) && (value === '' || isoTimestamp.test(value))) return;
      if (string(value) || typeof value === 'number') {
        record(boardId, boardTitle, field, String(value));
        return;
      }
      if (!value || typeof value !== 'object' || ancestors.has(value)) return;
      ancestors.add(value);
      for (const [key, child] of Object.entries(value)) {
        const keyPrivate = hasPrivate(key);
        const safeKey = keyPrivate ? '[필드명]' : key;
        const path = field ? field + '.' + safeKey : safeKey;
        if (keyPrivate) record(boardId, boardTitle, path, key);
        scan(child, boardId, boardTitle, path, ancestors, plainPath && key !== '' && !key.includes('.'));
      }
      ancestors.delete(value);
    }
    scan(project?.name, '', '', 'name', new Set());
    scan(project?.version, '', '', 'version', new Set());
    scan(project?.activeBoardId, '', '', 'activeBoardId', new Set());
    scan(project?.printStyle, '', '', 'printStyle', new Set());
    scan(project?.masterTokens, '', '', 'masterTokens', new Set());
    if (Array.isArray(project?.boards)) project.boards.forEach((board, index) => {
      const boardId = string(board?.id) && !hasPrivate(board.id) ? board.id : 'boards.' + index;
      const boardTitle = string(board?.title) && !hasPrivate(board.title) ? board.title : '보드 ' + (index + 1);
      scan(board, boardId, boardTitle, '', new Set());
    });
    const errors = findings.filter(f => f.severity === 'error');
    const warnings = findings.filter(f => f.severity === 'warning');
    return { ok: hits.length === 0, hits, findings, errors, warnings, mode };
  }

  function screenPII(target, options = {}) {
    if (typeof target === 'string') {
      const mode = options.mode === 'working' ? 'working' : 'strict';
      const findings = classifyPrivate(target, mode).map(m => ({
        boardId: '', boardTitle: '', field: 'text', kind: m.kind, snippet: m.snippet, severity: m.severity
      }));
      const errors = findings.filter(f => f.severity === 'error');
      const warnings = findings.filter(f => f.severity === 'warning');
      return { ok: errors.length === 0, hits: errors.map(() => ({ boardId: '', field: 'text' })), findings, errors, warnings, mode };
    }
    if (target && typeof target === 'object' && Array.isArray(target.boards)) {
      return screenProject(target, options);
    }
    if (target && typeof target === 'object') {
      return screenProject({ boards: [target] }, options);
    }
    return { ok: true, hits: [], findings: [], errors: [], warnings: [], mode: options.mode === 'working' ? 'working' : 'strict' };
  }

  function maskStringPrivate(text, options = {}) {
    if (!string(text)) return { value: text, count: 0 };
    const mode = options.mode === 'working' ? 'working' : 'strict';
    const maskText = options.maskText || '[비공개]';
    const includeWarnings = Boolean(options.includeWarnings);
    let count = 0;
    let out = text.normalize('NFKC').replace(/[\u200b-\u200d\ufeff]/g, '');
    out = out.replace(/[^\s,;'"]*\x40[^\s,;'"]*/g, () => { count++; return maskText; });
    out = out.replace(keywordIdPattern, () => { count++; return maskText; });
    out = out.replace(alphaNumIdPattern, () => { count++; return maskText; });
    out = out.replace(longNumberPattern, (match, offset, full) => {
      const raw = match.trim();
      if (isYearPair(raw)) return match;
      const tail = full.slice(offset + match.length, offset + match.length + 12);
      const isPhone = new RegExp('^' + phonePattern.source + '$').test(raw);
      if (!isPhone && mode === 'working' && !includeWarnings &&
          (dateLikeToken.test(raw) || yearRangeToken.test(raw) || reportUnitSuffix.test(tail))) {
        return match;
      }
      count++;
      return maskText;
    });
    return { value: out, count };
  }

  function maskFinding(project, finding, options = {}) {
    const next = clone(project);
    if (!finding || !finding.field) return { project: next, masked: false };
    const target = finding.boardId
      ? next.boards?.find(b => b.id === finding.boardId)
      : next;
    if (!target) return { project: next, masked: false };
    const current = getValueAtPath(target, finding.field);
    if (!string(current)) return { project: next, masked: false };
    const { value, count } = maskStringPrivate(current, {
      mode: options.mode || 'strict',
      maskText: options.maskText || '[비공개]',
      includeWarnings: options.includeWarnings ?? (finding.severity === 'warning')
    });
    if (!count) return { project: next, masked: false };
    setValueAtPath(target, finding.field, value);
    return { project: next, masked: true };
  }

  function maskProjectFindings(project, options = {}) {
    const mode = options.mode === 'working' ? 'working' : 'strict';
    const includeWarnings = Boolean(options.includeWarnings);
    const report = screenProject(project, { mode });
    const targets = includeWarnings ? report.findings : report.errors;
    const seen = new Set();
    let current = clone(project);
    let maskedCount = 0;
    for (const finding of targets) {
      const key = (finding.boardId || '') + '::' + finding.field;
      if (seen.has(key)) continue;
      seen.add(key);
      const result = maskFinding(current, finding, { mode, maskText: options.maskText, includeWarnings });
      current = result.project;
      if (result.masked) maskedCount++;
    }
    return { project: current, maskedCount };
  }

  function buildExportFilename(board, ext = 'png', options = {}) {
    const seq = Number.isInteger(options.index) && options.index >= 0
      ? String(options.index + 1).padStart(2, '0') + '_'
      : '';
    const rawTitle = string(board?.title) ? board.title.replaceAll(checkMark, '') : '도식';
    const cleaned = rawTitle
      .replace(/[<>:"/\\|?*\x00-\x1f]/g, ' ')
      .replace(/\s+/g, '_')
      .replace(/_+/g, '_')
      .replace(/^_|_$/g, '')
      .slice(0, 40) || '도식';
    const safeTitle = hasPrivate(cleaned) ? '도식' : cleaned;
    const rev = 'v' + (Number.isInteger(board?.revision) && board.revision > 0 ? board.revision : 1);
    const mm = (Number.isInteger(board?.mm) && board.mm > 0 ? board.mm : 160) + 'mm';
    const bw = options.grayscale ? '_bw' : '';
    const suffix = string(options.suffix) && options.suffix.trim()
      ? '_' + options.suffix.trim().replace(/[^A-Za-z0-9가-힣_-]/g, '')
      : '';
    const cleanExt = String(ext || 'png').replace(/^\.+/, '').toLowerCase() || 'png';
    return seq + safeTitle + '_' + rev + '_' + mm + bw + suffix + '.' + cleanExt;
  }

  const slots = (count, fn) => Array.from({ length: count }, (_, i) => fn(i));
  const labels = (count, prefix) => slots(count, i => ({ label: prefix + (i + 1) }));
  const committee = () => labels(3, '협의체 ').map(({ label }) => ({ title: label, sub: '', badge: '' }));
  function newEngineDefaults() {
    return {
      strata: {
        summary: '', railTitle: '경영목표', groups: labels(2, '전략군 '), pillars: labels(4, '목표 '),
        rows: ['배경·수요', '핵심 목적', '기대 효과'].map(label => ({ label, cells: ['', '', '', ''] })), note: ''
      },
      stairway: {
        strategies: labels(4, '전략 '), levels: labels(3, '층위 '),
        steps: slots(4, i => ({ code: String(i), title: '단계 ' + i, detail: '', condition: '' })),
        feedback: { enabled: false, fromIndex: 3, toIndex: 1, label: '' }
      },
      mirror: {
        left: { title: '전략 가', sub: '', tone: 'blue' }, right: { title: '전략 나', sub: '', tone: 'navy' },
        axes: slots(5, i => ({ code: '0' + (i + 1), label: '기준 ' + (i + 1), leftKey: '', leftText: '', rightKey: '', rightText: '' })),
        riskTitle: '결합 위험', riskBody: ''
      },
      blueprint: {
        periods: labels(3, '시기 '),
        pipeline: slots(4, i => ({ title: '단계 ' + (i + 1), role: '', metric: '' })),
        users: labels(3, '이용자 ').map(({ label }) => ({ label, before: '', beforeValue: '', after: '', afterValue: '', delta: '', highlight: false }))
      },
      crossmatrix: {
        railTitle: '분야', columns: labels(4, '근거 '), rows: labels(5, '영역 ').map(({ label }) => ({ label, cells: [0, 0, 0, 0], example: '' })),
        legend: ['미적용', '보조', '핵심'], caseTitle: '검증 사례'
      },
      radial: {
        core: { title: '공동 의결', sub: '' }, leftTitle: '상시 협의', rightTitle: '사안별 심의',
        leftNodes: committee(), rightNodes: committee(), legend: '', note: ''
      },
      matrix: { showAxes: true, xAxis: '실행 용이성', yAxis: '전략적 중요도', quadrants: [], summaryTitle: '', summary: '' },
      compare: { layout: 'rows', leftHeader: '기존 방식', rightHeader: '개선 방향', arrowLabel: '개선 전환', pairs: [] },
      cycle: { mode: 'cycle', centerTitle: '', centerSub: '', arrowDir: 'both', nodes: [] },
      timeline: { mode: 'milestone', periodLabel: '', axisLabels: [], tracks: [], events: [] },
      swimlane: { orientation: 'horizontal', stages: [], lanes: [], steps: [], handoffs: [] },
      layers: { mode: 'house', roof: { label: '', sub: '' }, pillars: [], tiers: [], sideLabel: '' },
      waterfall: {
        kpis: [], bars: [], baselineLabel: '', stackedTitle: '', stackedSub: '',
        refPinValue: 0, refPinLabel: '', segments: [],
        bridgeTitle: '', bridgeTop: '', bridgeLeft: '', bridgeRight: '', columns: []
      },
      slope: {
        years: ['2024년', '2025년', '2026년'],
        threshold: { value: 50, label: '50% 기준선' },
        series: [],
        waffle: { title: '', bigValue: '', badge: '', total: 12, filled: 0, cols: 4, summary: '', note: '' },
        footnote: ''
      },
      skyline: {
        anchorValue: '', anchorSub: '', unitLabel: '', baselineValue: 0, baselineLabel: '',
        peakBracketLabel: '', peakIndices: [], points: [],
        strataTitle: '', strataItems: [], leadLagLinks: [],
        footerLabel: '', footerText: ''
      },
      sankey: {
        mode: 'full', principles: [], totalLabel: '', sources: [],
        extraSource: { label: '', sub: '', detail: '' },
        targetLabel: '', targetSub: '',
        spectrumTitle: '', spectrumSub: '', spectrumItems: [],
        linkages: [], footnote: ''
      },
      lollipop: {
        kpis: [], benchmarks: [50, 75], items: [], note: '',
        takeaways: [], footerLeft: '', footerRight: ''
      }
    };
  }

  const cardDefaults = { cardPadding: 'balanced', cardLeading: 'tight' };
  const cardFields = {
    cardPadding: oneOf([cardDefaults.cardPadding, 'generous']),
    cardLeading: oneOf([cardDefaults.cardLeading, 'regular'])
  };
  const printFields = {
    mm: value => integer(value, 60, 350), dpi: oneOf([150, 300, 600]),
    face: value => string(value) && own(FACES, value),
    palette: value => string(value) && own(PALETTES, value)
  };

  function createEmptyBoard(kind = 'bento', title = '새 도식') {
    return {
      id: nextId(), kicker: '도식', title: named(title) ? title : '새 도식',
      revision: 1, brief: '', kind: own(BOARD_KINDS, kind) ? kind : 'bento',
      mm: 160, dpi: 300, face: 'reportPair', palette: 'cobalt', scaleMode: 'normal', ragMode: 'off', showChecks: true,
      ...cardDefaults,
      ...(EDITORIAL_ENGINE_KINDS.includes(kind) ? {
        palette: 'pattern-c', face: 'paperlogy-freesentation', cornerStyle: 'sharp', ragMode: 'natural'
      } : {}),
      process: { cols: 3, steps: [], feedback: { enabled: false, fromIndex: 3, toIndex: 0, label: '' }, pillarsTitle: '', pillars: [] },
      ...newEngineDefaults(),
      bento: { skin: 'cards', cols: 2, groups: [] },
      hybrid: { arrangement: 'stack', diagramTitle: '', diagramNodes: [], tableTitle: '', columns: [], rows: [] },
      hierarchy: { direction: 'right', nodes: [], edges: [] },
      kpi: { pillarsTitle: '', pillars: [], leftTitle: '', leftSteps: [], leftNotes: [], rightTitle: '', rightBlocks: [], kpiTitle: '', kpis: [] },
      mailBase: null, mailDraft: null
    };
  }

  const offsetPair = value => Array.isArray(value) && value.length === 2 && listOf(value, Number.isFinite);
  const offsets = value => fields(value, { right: offsetPair, down: offsetPair });
  const nonnegative = value => Number.isSafeInteger(value) && value >= 0;
  const positive = value => Number.isFinite(value) && value > 0;
  const boolean = value => typeof value === 'boolean';
  const iconKey = value => string(value) && /^[a-z][a-z0-9-]{0,31}:[a-z0-9-]{1,100}$/.test(value);
  const optionalIcon = { icon: value => value === '' || iconKey(value) };
  const caption = { title: string, sub: string, status };
  const hierarchyNode = { parent: value => value === null || id(value), label: string, desc: string, w: positive, font: positive, tone: oneOf(tones), offset: offsets };
  const hierarchyNodeOpt = { metric: string, ...optionalIcon };
  const hierarchyEdge = { from: id, to: id, label: string, fromPort: oneOf(ports), toPort: oneOf(ports), dash: oneOf(patterns), arrow: oneOf(['end', 'both', 'none']) };
  const processFields = {
    cols: oneOf([2, 3, 4, 6]),
    steps: items({ code: string, title: string, items: strings, badge: string, status }, 'id', { duration: string, owner: string, ...optionalIcon }),
    feedback: value => fields(value, { enabled: boolean, fromIndex: nonnegative, toIndex: nonnegative, label: string }),
    pillarsTitle: string,
    pillars: items({ title: string, metric: string, desc: string, status }, 'id', optionalIcon)
  };
  const processOptFields = {
    branch: value => fields(value, { enabled: boolean, afterIndex: nonnegative, condition: string, label: string, detail: string })
  };
  const fixedList = (count, check) => value => listOf(value, check) && value.length === count;
  const variableList = (path, check) => value => listOf(value, check) && integer(value.length, ...STRUCTURE_LIMITS[path]);
  const labeled = item => fields(item, { label: string });
  const side = item => fields(item, { title: string, sub: string, tone: oneOf(['blue', 'navy', 'mint']) });
  const groupNode = item => fields(item, { title: string, sub: string, badge: string });
  const newEngineFields = {
    strata: { required: {
      summary: string, railTitle: string, groups: fixedList(2, labeled), pillars: fixedList(4, labeled),
      rows: fixedList(3, row => fields(row, { label: string, cells: fixedList(4, string) })), note: string
    }, optional: {} },
    stairway: { required: {
      strategies: variableList('stairway.strategies', labeled), levels: variableList('stairway.levels', labeled),
      steps: fixedList(4, step => fields(step, { code: string, title: string, detail: string, condition: string })),
      feedback: item => fields(item, {
        enabled: boolean, label: string, fromIndex: v => integer(v, 1, 3), toIndex: v => integer(v, 0, 2)
      }) && item.fromIndex > item.toIndex
    }, optional: {} },
    mirror: { required: {
      left: side, right: side, riskTitle: string, riskBody: string,
      axes: fixedList(5, axis => fields(axis, {
        code: string, label: string, leftKey: string, leftText: string, rightKey: string, rightText: string
      }))
    }, optional: {} },
    blueprint: { required: {
      periods: fixedList(3, labeled),
      pipeline: fixedList(4, step => fields(step, { title: string, role: string, metric: string })),
      users: fixedList(3, row => fields(row, {
        label: string, before: string, beforeValue: string, after: string, afterValue: string, delta: string, highlight: boolean
      }))
    }, optional: {} },
    crossmatrix: { required: {
      railTitle: string, columns: variableList('crossmatrix.columns', labeled), caseTitle: string, legend: fixedList(3, string),
      rows: variableList('crossmatrix.rows', row => fields(row, {
        label: string, cells: cells => listOf(cells, n => integer(n, 0, 2)), example: string
      }))
    }, optional: {} },
    radial: { required: {
      core: item => fields(item, { title: string, sub: string }), leftTitle: string, rightTitle: string,
      leftNodes: variableList('radial.leftNodes', groupNode), rightNodes: variableList('radial.rightNodes', groupNode),
      legend: string, note: string
    }, optional: {} },
    matrix: {
      required: {
        showAxes: boolean, xAxis: string, yAxis: string, summaryTitle: string, summary: string,
        quadrants: items({ code: string, title: string, items: strings, tone: oneOf(tones.slice(1)), status })
      },
      optional: {
        gridCols: oneOf([2, 3]),
        mode: oneOf(['grid', 'scatter']),
        points: items({ label: string, x: range(0, 100), y: range(0, 100), r: range(6, 28), tone: oneOf(tones.slice(1)), status })
      }
    },
    compare: {
      required: {
        layout: oneOf(['rows', 'columns', 'multi']), leftHeader: string, rightHeader: string, arrowLabel: string,
        pairs: items({ category: string, leftTitle: string, leftDesc: string, rightTitle: string, rightDesc: string, badge: string, status }, 'id', { diffBadge: string })
      },
      optional: {
        multiCols: items({
          header: string, highlight: boolean,
          items: items({ category: string, title: string, desc: string, badge: string, status })
        })
      }
    },
    cycle: {
      required: {
        mode: oneOf(['cycle', 'hub', 'concentric', 'venn']), centerTitle: string, centerSub: string, arrowDir: oneOf(['out', 'both', 'in']),
        nodes: items({ code: string, title: string, desc: string, status }, 'id', optionalIcon)
      },
      optional: {}
    },
    timeline: {
      required: {
        mode: oneOf(['milestone', 'gantt', 'staircase', 'tracks']),
        periodLabel: string,
        axisLabels: strings,
        tracks: items({ name: string, tone: oneOf(tones.slice(1)) }),
        events: items({
          code: string, period: string, title: string, desc: string, trackId: string,
          start: range(0, 100), span: range(1, 100), milestone: boolean, status
        }, 'id', { badge: string, ...optionalIcon })
      },
      optional: {}
    },
    swimlane: {
      required: {
        orientation: oneOf(['horizontal', 'vertical', 'raci']),
        stages: strings,
        lanes: items({ title: string, role: string, tone: oneOf(tones.slice(1)) }),
        steps: items({
          laneId: id, stage: nonnegative, code: string, title: string, desc: string,
          badge: string, raci: string, status
        }, 'id', optionalIcon),
        handoffs: items({ from: id, to: id, label: string, dash: oneOf(patterns) })
      },
      optional: {}
    },
    layers: {
      required: {
        mode: oneOf(['house', 'stack', 'governance']),
        roof: value => fields(value, { label: string, sub: string }),
        pillars: items({ code: string, title: string, items: strings, tone: oneOf(tones.slice(1)), status }, 'id', optionalIcon),
        tiers: items({ code: string, title: string, sub: string, items: strings, tone: oneOf(tones.slice(1)), status }, 'id', optionalIcon),
        sideLabel: string
      },
      optional: {}
    },
    waterfall: {
      required: {
        kpis: value => listOf(value, item => fields(item, { value: string, label: string, sub: string })),
        bars: value => listOf(value, item => fields(item, { label: string, sub: string, value: Number.isFinite, delta: string })),
        baselineLabel: string,
        stackedTitle: string,
        stackedSub: string,
        refPinValue: Number.isFinite,
        refPinLabel: string,
        segments: value => listOf(value, item => fields(item, { label: string, value: Number.isFinite, tone: oneOf(tones.slice(1)) })),
        bridgeTitle: string,
        bridgeTop: string,
        bridgeLeft: string,
        bridgeRight: string,
        columns: value => listOf(value, item => fields(item, { code: string, title: string, body: string }))
      },
      optional: {}
    },
    slope: {
      required: {
        years: strings,
        threshold: value => value === null || fields(value, { value: Number.isFinite, label: string }),
        series: value => listOf(value, item => fields(item, {
          name: string, delta: string, tone: oneOf(tones.slice(1)),
          values: v => listOf(v, Number.isFinite), fractions: strings
        })),
        waffle: value => fields(value, {
          title: string, bigValue: string, badge: string,
          total: v => integer(v, 0, 100), filled: v => integer(v, 0, 100), cols: v => integer(v, 1, 12),
          summary: string, note: string
        }) && optionalFields(value, { numbered: boolean }),
        footnote: string
      },
      optional: {}
    },
    skyline: {
      required: {
        anchorValue: string,
        anchorSub: string,
        unitLabel: string,
        baselineValue: Number.isFinite,
        baselineLabel: string,
        peakBracketLabel: string,
        peakIndices: value => listOf(value, nonnegative),
        points: value => listOf(value, item => fields(item, { label: string, value: Number.isFinite })),
        strataTitle: string,
        strataItems: value => listOf(value, item => fields(item, { label: string, cohort: string, value: string, highlight: boolean })),
        leadLagLinks: value => listOf(value, item => fields(item, { fromIdx: nonnegative, toIdx: nonnegative })),
        footerLabel: string,
        footerText: string
      },
      optional: {}
    },
    sankey: {
      required: {
        principles: value => listOf(value, item => fields(item, { title: string, sub: string })),
        totalLabel: string,
        sources: value => listOf(value, item => fields(item, {
          label: string, value: Number.isFinite, tone: oneOf(tones.slice(1)),
          detailTitle: string, detailMeta: string, detailLines: strings
        })),
        extraSource: value => value === null || fields(value, { label: string, sub: string, detail: string }),
        targetLabel: string,
        targetSub: string,
        spectrumTitle: string,
        spectrumSub: string,
        spectrumItems: value => listOf(value, item => fields(item, { grade: string, value: Number.isFinite, label: string })),
        linkages: value => listOf(value, item => fields(item, { code: string, title: string, highlight: string, lines: strings })),
        footnote: string
      },
      optional: {
        mode: oneOf(['full', 'standalone']),
        standalone: value => value === null || fields(value, {
          promoTitle: string, promoValue: string, promoSub: string, promoGaugePct: range(0, 100),
          selectTitle: string, selectFilled: v => integer(v, 0, 100), selectTotal: v => integer(v, 1, 100),
          selectCols: v => integer(v, 1, 10), selectSub: string,
          timelineTitle: string,
          timelineItems: v => listOf(v, item => fields(item, { period: string, title: string, desc: string }))
        })
      }
    },
    lollipop: {
      required: {
        kpis: value => listOf(value, item => fields(item, { value: string, label: string, sub: string })),
        benchmarks: value => listOf(value, Number.isFinite),
        items: value => listOf(value, item => fields(item, {
          label: string, value: range(0, 100), filled: nonnegative, total: v => integer(v, 0, 1000),
          fractionLabel: string, tone: oneOf(tones.slice(1))
        })),
        note: string,
        takeaways: value => listOf(value, item => fields(item, { code: string, title: string, body: string })),
        footerLeft: string,
        footerRight: string
      },
      optional: {}
    }
  };
  const bentoFields = {
    skin: oneOf(['cards', 'editorial']), cols: oneOf([2, 3]),
    groups: items({
      title: string, mono: string, span: oneOf([1, 2]), tone: oneOf(tones.slice(1)),
      items: items({ text: string, sub: string, status }, 'id', { checked: boolean, delta: string, ...optionalIcon })
    }, 'id', { ratio: range(0, 100), ...optionalIcon })
  };
  const hybridFields = {
    arrangement: oneOf(['stack', 'side']), diagramTitle: string,
    diagramNodes: items(caption, 'id', optionalIcon), tableTitle: string,
    columns: items({ label: string, align: oneOf(['left', 'center', 'right']), widthWeight: positive }, 'key'),
    rows: items({ group: string, cells: strings, status }, 'id', { badge: string, checked: boolean })
  };
  const hybridOptFields = {
    columnGroups: items({ label: string, span: value => integer(value, 1, 12) })
  };
  const kpiFields = {
    pillarsTitle: string, pillars: items(caption, 'id', optionalIcon), leftTitle: string, leftSteps: items(caption, 'id', optionalIcon),
    leftNotes: items({ text: string, status: oneOf(['check']) }), rightTitle: string,
    rightBlocks: items({ title: string, lines: strings, status }), kpiTitle: string,
    kpis: items({ label: string, value: string, status }, 'id', { delta: string, progress: range(0, 100), ...optionalIcon })
  };

  function validParents(nodes) {
    const indexed = byId(nodes);
    const resolved = new Set();
    for (const node of nodes) {
      let current = node.id;
      const pending = new Set();
      while (current !== null && !resolved.has(current)) {
        if (pending.has(current) || !indexed.has(current)) return false;
        pending.add(current);
        current = indexed.get(current).parent;
      }
      for (const key of pending) resolved.add(key);
    }
    return true;
  }

  function validLinks(nodes, edges) {
    const indexed = byId(nodes);
    return edges.every(edge => indexed.has(edge.from) && indexed.has(edge.to) && edge.from !== edge.to);
  }

  function validSceneLinks(nodes, edges) {
    const targets = new Set();
    for (const node of nodes) {
      targets.add(node.id);
      if (named(node.groupId)) targets.add(node.groupId);
    }
    return edges.every(edge => targets.has(edge.from) && targets.has(edge.to) && edge.from !== edge.to);
  }

  const sceneStyles = ['card', 'plain', 'band', 'outline', 'metric', 'frame'];
  const sceneTones = ['blue', 'teal', 'navy', 'light', 'amber', 'ink'];
  const scenePorts = ['auto', ...ports];
  const sceneRoles = ['card', 'header', 'body', 'badge', 'metric', 'arrow', 'connector', 'callout', 'bg'];
  const sceneEdgeKinds = ['flow', 'hierarchy', 'feedback'];
  const sceneNodeSettings = {
    title: '', body: '', number: '', style: 'card', tone: 'blue', mark: 'inline',
    titleSize: 18, bodySize: 16, align: 'left'
  };
  const sceneEdgeSettings = { fromPort: 'auto', toPort: 'auto', style: 'solid', tone: 'blue', label: '' };
  const hexColor = value => string(value) && /^#[0-9a-f]{6}$/i.test(value);
  const graphicColor = value => value === 'none' || hexColor(value);
  const normalizedCoordinate = range(0, 1);
  const normalizedPair = value => offsetPair(value) && value.every(normalizedCoordinate);
  const graphicNumbers = {
    strokeWidth: range(0, 20), radius: range(0, 80), fontWeight: oneOf([400, 500, 600, 700, 800]),
    lineHeight: range(8, 120), baseline: range(0, 120), head: range(0, 40),
    origW: positive, origH: positive, opacity: range(0, 1)
  };
  const edgeNumbers = { weight: range(.25, 16), head: graphicNumbers.head, gap: range(0, 40) };
  const graphicDefaults = {
    text: { fill: '#162F36', fontWeight: 400, lineHeight: 24, baseline: 20 },
    rect: { fill: '#176255', radius: 0 },
    ellipse: { fill: '#176255' },
    line: { fill: 'none', stroke: '#176255', start: [0, .5], end: [1, .5], head: 0 },
    rawSvg: { fill: 'none', stroke: 'none', markup: '', origW: 100, origH: 100 }
  };
  const graphicFields = {
    ...graphicNumbers, fill: graphicColor, stroke: graphicColor, start: normalizedPair, end: normalizedPair,
    strokeDash: value => string(value) && value.length <= 32,
    markup: value => string(value) && value.length <= 200000,
    viewBox: string
  };
  const isSceneFrame = node => !node.graphic && node.style === 'frame';

  function createGraphic(kind) {
    if (!string(kind) || !own(graphicDefaults, kind)) return undefined;
    return { kind, stroke: 'none', strokeWidth: 2, ...clone(graphicDefaults[kind]) };
  }

  function validateGraphic(value) {
    return fields(value, { kind: kind => string(kind) && own(graphicDefaults, kind) }) &&
      optionalFields(value, graphicFields);
  }

  function createSceneNode(values = {}) {
    return { id: nextId(), x: 32, y: 100, w: 232, h: 120, ...sceneNodeSettings, ...values };
  }

  function createScene(board) {
    const nodes = board ? [createSceneNode({
      id: 'heading', x: 18, y: 18, w: 564, h: 86,
      title: board.title, body: board.kicker, style: 'band', tone: 'navy', titleSize: 24,
      ...(iconKey(board.icon) ? { icon: board.icon } : {})
    })] : [];
    return { width: 600, height: 540, enabled: true, nodes, edges: [] };
  }

  function validateScene(scene) {
    const text = limit => value => string(value) && value.length <= limit;
    const validLayers = value => Array.isArray(value) && value.length <= 40 &&
      items({ name: text(120), visible: boolean, locked: boolean })(value);
    if (!fields(scene, {
      width: value => value === 600, height: value => within(value, 80, 2400),
      nodes: value => Array.isArray(value) && value.length <= 400,
      edges: value => Array.isArray(value) && value.length <= 500
    }) || !optionalFields(scene, { enabled: boolean, icon: iconKey, layers: validLayers })) return false;

    const point = value => offsetPair(value) && within(value[0], 0, 600) && within(value[1], 0, scene.height);
    const sizes = {
      x: value => within(value, 0, 599.5), y: value => within(value, 0, scene.height - .5),
      w: value => within(value, .5, 600), h: value => within(value, .5, scene.height)
    };
    const props = {
      title: text(500), body: text(5000), number: text(16), icon: iconKey,
      style: oneOf(sceneStyles), tone: oneOf(sceneTones), mark: oneOf(['inline', 'watermark', 'both']),
      titleSize: value => within(value, 8, 96), bodySize: value => within(value, 8, 96),
      align: oneOf(['left', 'center', 'right']), graphic: validateGraphic,
      layerId: text(80), groupId: text(80), groupLabel: text(160),
      role: oneOf(sceneRoles), locked: boolean, hidden: boolean
    };
    const links = {
      fromPort: oneOf(scenePorts), toPort: oneOf(scenePorts),
      style: oneOf(['solid', 'dashed', 'both', 'line']), tone: oneOf(sceneTones), label: text(160),
      via: value => Array.isArray(value) && value.length <= 12 && listOf(value, point),
      labelAt: value => value === null || point(value), ...edgeNumbers, color: hexColor, halo: boolean,
      layerId: text(80), kind: oneOf(sceneEdgeKinds)
    };
    return items(sizes)(scene.nodes) && items({ from: id, to: id })(scene.edges) &&
      scene.nodes.every(node => node.x + node.w <= 600.5 && node.y + node.h <= scene.height + .5 && optionalFields(node, props)) &&
      scene.edges.every(edge => optionalFields(edge, links)) && validSceneLinks(scene.nodes, scene.edges);
  }

  function normalizeScene(scene) {
    scene.enabled ??= true;
    if (Array.isArray(scene.layers)) {
      scene.layers = scene.layers.map(layer => ({
        id: layer.id,
        name: named(layer.name) ? layer.name : layer.id,
        visible: layer.visible !== false,
        locked: Boolean(layer.locked)
      }));
    }
    scene.nodes = scene.nodes.map(node => ({
      ...sceneNodeSettings, ...node,
      ...(node.graphic ? { graphic: { ...createGraphic(node.graphic.kind), ...node.graphic } } : {})
    }));
    scene.edges = scene.edges.map(edge => ({ ...sceneEdgeSettings, via: [], labelAt: null, ...edge }));
  }

  function validateSourceMeta(value) {
    return fields(value, {
      format: oneOf(['v4', 'v5', 'svg', 'png']),
      originalName: string,
      importedAt: string,
      protectOriginal: boolean
    });
  }

  const paletteTokenKeys = ['primary', 'secondary', 'accent', 'tint', 'headerTint', 'paper', 'ink', 'muted', 'border', 'checkBg', 'checkBorder', 'checkInk'];
  function validateCustomPalette(value) {
    if (value === null) return true;
    if (!object(value)) return false;
    return Object.entries(value).every(([k, v]) => paletteTokenKeys.includes(k) && (v === null || v === '' || hexColor(v)));
  }

  function validateMasterTokens(value) {
    if (!object(value)) return false;
    return optionalFields(value, {
      palette: v => string(v) && own(PALETTES, v),
      customPalette: validateCustomPalette,
      face: v => string(v) && own(FACES, v),
      cornerStyle: oneOf(['sharp', 'balanced', 'soft']),
      strokeScale: oneOf(['thin', 'normal', 'bold']),
      mm: v => integer(v, 60, 350),
      dpi: oneOf([150, 300, 600]),
      svgProfile: oneOf(['used-weights', 'hwpx-lite', 'full-embed']),
      ...cardFields
    });
  }

  function validateBoardMeta(value) {
    if (!object(value)) return false;
    return optionalFields(value, {
      morphSource: v => v === null || object(v),
      roundtrip: v => v === null || object(v),
      revisionHistory: v => Array.isArray(v) && v.length <= 20
    });
  }

  function validateStyleOverrides(value) {
    if (!object(value)) return false;
    return optionalFields(value, {
      nodes: map => object(map) && Object.values(map).every(entry => object(entry) && optionalFields(entry, {
        fill: value => value === null || hexColor(value),
        border: value => value === null || hexColor(value),
        borderWidth: range(0, 10),
        borderDash: oneOf(patterns),
        minH: value => integer(value, 0, 3000),
        face: value => string(value) && ['inherit', ...legacyFaces].includes(value)
      })),
      edges: map => object(map) && Object.values(map).every(entry => object(entry) && optionalFields(entry, {
        width: range(.5, 10),
        dash: oneOf(patterns),
        route: oneOf(routes),
        arrow: oneOf(arrows)
      }))
    });
  }

  function validateRevisions(list) {
    return Array.isArray(list) && list.length <= 20 && list.every(rev => fields(rev, {
      id, rev: value => integer(value, 0, 9999), label: string, createdAt: string, locked: boolean,
      snapshot: snap => validBoard({ brief: '', ...snap }, true)
    }));
  }

  function validBoard(board, snapshot = false) {
    if (!fields(board, {
      id, kicker: string, title: named, revision: value => integer(value, 1, 9999),
      brief: value => (snapshot && value === undefined) || string(value),
      kind: value => string(value) && own(BOARD_KINDS, value), ...printFields, showChecks: boolean,
      process: value => fields(value, processFields) && optionalFields(value, processOptFields),
      bento: value => fields(value, bentoFields),
      hybrid: value => fields(value, hybridFields) && optionalFields(value, hybridOptFields),
      kpi: value => fields(value, kpiFields),
      hierarchy: value => fields(value, {
        direction: oneOf(['right', 'down', 'pyramid', 'funnel']),
        nodes: items(hierarchyNode, 'id', hierarchyNodeOpt), edges: items(hierarchyEdge)
      })
    })) return false;
    for (const [kind, spec] of Object.entries(newEngineFields)) {
      if ((board.kind === kind || own(board, kind)) &&
          (!fields(board[kind], spec.required) || !optionalFields(board[kind], spec.optional))) return false;
    }
    if (board.crossmatrix && board.crossmatrix.rows.some(row => row.cells.length !== board.crossmatrix.columns.length)) return false;
    if (!optionalFields(board, {
      ...cardFields, scaleMode: oneOf(['normal', 'compact']), ragMode: oneOf(['off', 'natural', 'near-perfect']), responsiveReflow: boolean,
      customPalette: validateCustomPalette, cornerStyle: oneOf(['sharp', 'balanced', 'soft']), strokeScale: oneOf(['thin', 'normal', 'bold']),
      scene: validateScene,
      sourceMeta: validateSourceMeta, styleOverrides: validateStyleOverrides, meta: validateBoardMeta,
      revisions: snapshot ? value => value === undefined : validateRevisions
    })) return false;
    if (!validParents(board.hierarchy.nodes) || !validLinks(board.hierarchy.nodes, board.hierarchy.edges)) return false;
    if (board.legacyV4 !== undefined && !readLegacy(board.legacyV4)) return false;
    if (snapshot) return true;
    if (!own(board, 'mailBase') || !own(board, 'mailDraft')) return false;
    if (board.mailBase != null && (!validBoard({ brief: '', ...board.mailBase }, true) || board.mailBase.revision > board.revision)) return false;
    return board.mailDraft === null || fields(board.mailDraft, { subject: string, body: string });
  }

  function normalizeBoard(board) {
    const normalized = { ...newEngineDefaults(), ...cardDefaults, ...clone(board) };
    normalized.scaleMode ??= 'normal';
    normalized.ragMode ??= 'off';
    if (normalized.scene) normalizeScene(normalized.scene);
    if (Array.isArray(normalized.revisions)) {
      normalized.revisions = normalized.revisions.map(rev => ({ ...rev, snapshot: withoutMail(rev.snapshot) }));
    }
    return normalized;
  }

  function withoutMail(board) {
    const { brief, mailBase, mailDraft, revisions, ...snapshot } = board;
    if (snapshot.legacyV4) snapshot.legacyV4 = { ...snapshot.legacyV4, brief: '' };
    return normalizeBoard(snapshot);
  }

  function validateProject(raw) {
    if (!fields(raw, { version: value => value === 5, name: named, activeBoardId: id, boards: value => listOf(value, board => validBoard(board)) }) ||
        !raw.boards.length || byId(raw.boards).size !== raw.boards.length || !raw.boards.some(board => board.id === raw.activeBoardId)) return null;
    try {
      const boards = raw.boards.map(board => ({
        ...normalizeBoard(board),
        mailBase: board.mailBase == null ? null : withoutMail(board.mailBase)
      }));
      const project = { version: 5, name: raw.name.trim(), activeBoardId: raw.activeBoardId, boards };
      if (own(raw, 'printStyle')) {
        const { printStyle } = raw;
        if (!fields(printStyle, { ...printFields, maxHeightMm: value => integer(value, 60, 500) }) ||
            !optionalFields(printStyle, cardFields)) return null;
        const { palette, face, mm, dpi, maxHeightMm,
          cardPadding = cardDefaults.cardPadding, cardLeading = cardDefaults.cardLeading } = printStyle;
        project.printStyle = { palette, face, mm, dpi, maxHeightMm, cardPadding, cardLeading };
      }
      if (own(raw, 'masterTokens') && raw.masterTokens != null) {
        if (!validateMasterTokens(raw.masterTokens)) return null;
        project.masterTokens = clone(raw.masterTokens);
      }
      return project;
    } catch {
      return null;
    }
  }

  const lineDefaults = extra => ({ width: extra ? 2 : 2.25, dash: extra ? 'dash' : 'solid', route: 'elbow', arrow: extra ? 'end' : 'none' });
  const nodeDefaults = () => ({
    monoMode: 'auto', monoText: '', tileSpan: 1, face: 'inherit', minH: 0, fill: null,
    border: null, borderWidth: 1.5, borderDash: 'solid', wire: lineDefaults(false)
  });
  const legacyId = value => string(value) && /^n[1-9]\d{0,3}$/.test(value);
  const validMono = value => string(value) && /^[가-힣A-Za-z0-9]{0,3}$/.test(value);
  const hex = value => value === null || hexColor(value);
  const legacyString = (value, limit, optional = false) => string(value) && value.length <= limit &&
    (optional || named(value)) && !hasPrivate(value);
  const legacyPair = value => offsetPair(value) && value.every(number => integer(number, -6000, 6000));

  function readLine(raw) {
    if (!fields(raw, {
      width: value => Number.isFinite(value) && value >= .5 && value <= 10,
      dash: oneOf(patterns), route: oneOf(routes), arrow: oneOf(arrows)
    })) return null;
    return { width: raw.width, dash: raw.dash, route: raw.route, arrow: raw.arrow };
  }

  function readLegacy(raw) {
    if (!object(raw) || ![1, 2, 3, 4].includes(raw.version)) return null;
    const { version, title, brief, revision, layout, mm, dpi } = raw;
    if (!fields(raw, {
      title: value => legacyString(value, 100), brief: value => legacyString(value, 3000, true),
      revision: value => integer(value, 1, 9999), mm: value => integer(value, 40, 350), dpi: oneOf([150, 300, 600]),
      layout: oneOf(version >= 3 ? ['right', 'down', 'bento'] : ['right', 'down']),
      nodes: value => Array.isArray(value) && value.length > 0 && value.length <= 160,
      edges: value => Array.isArray(value) && value.length <= 200
    })) return null;
    if ((version >= 2 && !legacyFaces.includes(raw.face)) ||
        (version >= 3 && !['cards', 'editorial'].includes(raw.bentoSkin))) return null;

    const nodes = [];
    for (const node of raw.nodes) {
      if (!fields(node, {
        id: legacyId, parent: value => value === null || legacyId(value),
        label: value => legacyString(value, 320), w: value => integer(value, 100, 1200),
        font: value => integer(value, 11, 34), tone: oneOf(tones.slice(0, -1)),
        offset: value => fields(value, { right: legacyPair, down: legacyPair })
      })) return null;
      const style = nodeDefaults();
      if (version >= 3) {
        const { monoMode, monoText, tileSpan } = node;
        if (!['auto', 'off', 'custom'].includes(monoMode) || !validMono(monoText) || !integer(tileSpan, 1, 2)) return null;
        Object.assign(style, { monoMode, monoText, tileSpan });
      }
      if (version >= 2) {
        const { face, minH, fill, border, borderWidth, borderDash } = node;
        const wire = readLine(node.wire);
        if (!wire || !['inherit', ...legacyFaces.slice(1)].includes(face) || !integer(minH, 0, 3000) ||
            !hex(fill) || !hex(border) || !Number.isFinite(borderWidth) || borderWidth < 0 ||
            borderWidth > 10 || !patterns.includes(borderDash)) return null;
        Object.assign(style, { face, minH, fill, border, borderWidth, borderDash, wire });
      } else {
        style.borderWidth = 1.4;
        style.wire.width = 1.8;
      }
      const { id, parent, label, w, font, tone, offset } = node;
      nodes.push({ id, parent, label, w, font: evenFont(font), tone, ...style, offset: { right: [...offset.right], down: [...offset.down] } });
    }
    if (byId(nodes).size !== nodes.length || nodes.filter(node => node.parent === null).length !== 1 || !validParents(nodes)) return null;

    const edges = [];
    for (const edge of raw.edges) {
      if (!object(edge) || !legacyString(edge.label, 25, true)) return null;
      const legacy = version === 1;
      const id = legacy ? 'e' + (edges.length + 1) : edge.id;
      const fromPort = legacy ? 's' : edge.fromPort;
      const toPort = legacy ? 's' : edge.toPort;
      const style = legacy ? { ...lineDefaults(true), width: 1.5 } : readLine(edge.style);
      if (!style || !string(id) || !/^e[1-9]\d{0,3}$/.test(id) || !ports.includes(fromPort) || !ports.includes(toPort)) return null;
      edges.push({ id, from: edge.from, to: edge.to, label: edge.label, fromPort, toPort, style });
    }
    if (byId(edges).size !== edges.length || !validLinks(nodes, edges)) return null;
    return { version: 4, bentoSkin: version >= 3 ? raw.bentoSkin : 'cards', face: version === 1 ? 'system' : raw.face, title, revision, brief, layout, mm, dpi, nodes, edges };
  }

  function readV4(raw) {
    const drawing = readLegacy(raw);
    if (!drawing || !screenProject({ boards: [raw] }).ok) return null;
    let mailBase = null;
    let mailDraft = null;
    if (raw.version === 4 && raw.mailBase != null) {
      mailBase = readLegacy(raw.mailBase);
      if (!mailBase || mailBase.revision > drawing.revision) return null;
      mailBase.brief = '';
    }
    if (raw.version === 4 && raw.mailDraft != null) {
      const { subject, body } = raw.mailDraft;
      if (!legacyString(subject, 240, true) || /[\r\n]/.test(subject) || !legacyString(body, 12000, true)) return null;
      mailDraft = { subject, body };
    }
    return { ...drawing, mailBase, mailDraft };
  }

  function toHierarchyNode(node) {
    const [label, ...description] = node.label.split('\n');
    return { id: node.id, parent: node.parent, label, desc: description.join('\n'),
      w: node.w, font: node.font, tone: textStatus(node.label) === 'check' ? 'check' : node.tone, offset: clone(node.offset) };
  }

  function toHierarchyEdge(edge) {
    const { style, ...base } = edge;
    return { ...base, dash: style.dash, arrow: style.arrow === 'start' ? 'end' : style.arrow };
  }

  function extractV4StyleOverrides(source) {
    const nodes = {};
    for (const node of source.nodes) {
      const entry = {};
      if (node.fill) entry.fill = node.fill;
      if (node.border) entry.border = node.border;
      if (Number.isFinite(node.borderWidth) && node.borderWidth !== 1.5) entry.borderWidth = node.borderWidth;
      if (node.borderDash && node.borderDash !== 'solid') entry.borderDash = node.borderDash;
      if (node.minH > 0) entry.minH = node.minH;
      if (node.face && node.face !== 'inherit') entry.face = node.face;
      if (Object.keys(entry).length) nodes[node.id] = entry;
    }
    const edges = {};
    for (const edge of source.edges) {
      if (edge.style) {
        const entry = {};
        if (edge.style.width !== 2) entry.width = edge.style.width;
        if (edge.style.route !== 'elbow') entry.route = edge.style.route;
        if (edge.style.dash !== 'dash') entry.dash = edge.style.dash;
        if (edge.style.arrow !== 'end') entry.arrow = edge.style.arrow;
        if (Object.keys(entry).length) edges[edge.id] = entry;
      }
    }
    return Object.keys(nodes).length || Object.keys(edges).length ? { nodes, edges } : undefined;
  }

  function groupNodes(nodes) {
    const groups = new Map();
    for (const node of nodes) {
      if (!groups.has(node.parent)) groups.set(node.parent, []);
      groups.get(node.parent).push(node);
    }
    return groups;
  }

  function legacyGroups(nodes) {
    const children = groupNodes(nodes);
    const descendants = parent => (children.get(parent) || []).flatMap(node => [node, ...descendants(node.id)]);
    const root = children.get(null)[0];
    return (children.get(root.id) || []).map((group, index) => ({
      id: group.id, title: group.label, mono: group.monoMode === 'custom' ? group.monoText : group.monoMode === 'off' ? '' : sequence(index),
      span: group.tileSpan, tone: textStatus(group.label) === 'check' ? 'check' : group.tone === 'auto' ? 'blue' : group.tone,
      items: descendants(group.id).map(node => {
        const { label, desc } = toHierarchyNode(node);
        return { id: node.id, text: label, sub: desc, status: textStatus(node.label) };
      })
    }));
  }

  function boardFromLegacy(drawing, meta = {}) {
    const { mailBase, mailDraft, ...source } = drawing;
    const board = createEmptyBoard(source.layout === 'bento' ? 'bento' : 'hierarchy', source.title);
    const overrides = extractV4StyleOverrides(source);
    Object.assign(board, {
      brief: source.brief, mm: Math.max(60, source.mm), dpi: source.dpi, revision: source.revision,
      face: own(FACES, source.face) ? source.face : 'reportPair',
      legacyV4: source, mailDraft: mailDraft || null,
      sourceMeta: {
        format: 'v4',
        originalName: string(meta.originalName) ? meta.originalName : source.title + '.json',
        importedAt: string(meta.importedAt) ? meta.importedAt : new Date().toISOString().slice(0, 19) + 'Z',
        protectOriginal: true
      }
    });
    if (overrides) board.styleOverrides = overrides;
    board.hierarchy.direction = source.layout === 'down' ? 'down' : 'right';
    board.hierarchy.nodes = source.nodes.map(toHierarchyNode);
    board.hierarchy.edges = source.edges.map(toHierarchyEdge);
    board.bento.skin = source.bentoSkin;
    board.bento.groups = legacyGroups(source.nodes);
    if (source.layout !== 'bento') {
      const children = groupNodes(source.nodes);
      board.process.steps = (children.get(children.get(null)[0].id) || []).map((node, index) => {
        const [heading, ...lines] = node.label.split('\n');
        const { code, text } = unnumber(heading);
        return { id: node.id, code: code || sequence(index), title: text, items: lines, badge: '', status: textStatus(node.label) };
      });
    }
    if (mailBase) {
      const prior = boardFromLegacy(mailBase, meta);
      prior.id = board.id;
      board.mailBase = withoutMail(prior);
    }
    return board;
  }

  function importV4Drawing(raw, meta = {}) {
    const drawing = readV4(raw);
    return drawing ? boardFromLegacy(drawing, meta) : null;
  }

  function legacyNode(id, parent, label, style = {}) {
    return { id, parent, label: named(label) ? label : checkMark, w: 184, font: 18, tone: 'auto',
      ...nodeDefaults(), offset: { right: [0, 0], down: [0, 0] }, ...style };
  }

  function joinText(first, second, original) {
    if (original !== undefined) {
      const [heading, ...description] = original.split('\n');
      if (heading === first && description.join('\n') === second) return original;
    }
    return second ? first + '\n' + second : first;
  }

  const exportTone = tone => tone === 'check' ? 'white' : tone;
  const exportOffset = offset => offset.map(value => clamp(Math.round(value), -6000, 6000));

  function hierarchyLegacy(board) {
    const previous = byId(board.legacyV4?.nodes || []);
    const oldEdges = byId(board.legacyV4?.edges || []);
    const nodes = board.hierarchy.nodes.map(n => {
      const old = previous.get(n.id);
      const initial = old && toHierarchyNode(old);
      const override = board.styleOverrides?.nodes?.[n.id];
      const label = joinText(n.label, n.desc, old?.label);
      return legacyNode(n.id, n.parent, label, {
        ...(old || {}), ...(override || {}), id: n.id, parent: n.parent,
        label: named(label) ? label : checkMark,
        w: clamp(Math.round(n.w), 100, 1200), font: evenFont(n.font),
        tone: initial?.tone === n.tone ? old.tone : exportTone(n.tone),
        offset: { right: exportOffset(n.offset.right), down: exportOffset(n.offset.down) }
      });
    });
    const edges = board.hierarchy.edges.map(edge => {
      const { dash, arrow, ...base } = edge;
      const old = oldEdges.get(edge.id);
      const override = board.styleOverrides?.edges?.[edge.id];
      const style = { ...(old?.style || lineDefaults(true)), ...(override || {}) };
      return { ...base, style: { ...style, dash, arrow: old && toHierarchyEdge(old).arrow === arrow ? style.arrow : arrow } };
    });
    return { nodes, edges };
  }

  function bentoLegacy(board, rootId) {
    const source = board.legacyV4?.layout === 'bento' ? board.legacyV4 : null;
    const previous = byId(source?.nodes || []);
    const initial = byId(source ? legacyGroups(source.nodes) : []);
    const olderRoot = source?.nodes.find(node => node.parent === null);
    const nodes = [olderRoot || legacyNode(rootId, null, board.title)];
    const used = new Set([nodes[0].id]);
    rootId = nodes[0].id;
    for (const group of board.bento.groups) {
      const prior = initial.get(group.id);
      const olderGroup = previous.get(group.id);
      const groupId = used.has(group.id) ? Symbol(group.id) : group.id;
      used.add(groupId);
      const mono = validMono(group.mono) ? group.mono : '';
      nodes.push({
        ...legacyNode(groupId, rootId, group.title), ...(olderGroup || {}),
        id: groupId, parent: rootId, label: named(group.title) ? group.title : checkMark, tileSpan: group.span,
        tone: prior?.tone === group.tone ? olderGroup.tone : exportTone(group.tone),
        monoMode: prior?.mono === group.mono ? olderGroup.monoMode : mono ? 'custom' : 'off',
        monoText: prior?.mono === group.mono ? olderGroup.monoText : mono
      });
      const groupItems = byId(group.items);
      const oldItems = byId(prior?.items || []);
      const itemIds = new Map(group.items.map(item => {
        const id = used.has(item.id) ? Symbol(item.id) : item.id;
        used.add(id);
        return [item.id, id];
      }));
      for (const item of group.items) {
        const olderItem = previous.get(item.id);
        const parent = oldItems.has(item.id) && groupItems.has(olderItem?.parent) ? itemIds.get(olderItem.parent) : groupId;
        const id = itemIds.get(item.id);
        const label = joinText(item.text, item.sub, olderItem?.label);
        nodes.push({ ...legacyNode(id, parent, label), ...(olderItem || {}), id, parent, label: named(label) ? label : checkMark });
      }
    }
    const ids = new Set(nodes.map(node => node.id));
    const edges = (source?.edges || []).filter(edge => ids.has(edge.from) && ids.has(edge.to));
    if (source && JSON.stringify(board.bento.groups.map(group => [group.id, group.items.map(item => item.id)])) ===
        JSON.stringify([...initial.values()].map(group => [group.id, group.items.map(item => item.id)]))) {
      const order = new Map(source.nodes.map((node, index) => [node.id, index]));
      nodes.sort((a, b) => order.get(a.id) - order.get(b.id));
    }
    return { nodes, edges };
  }

  function structureGroups(board) {
    const d = board[board.kind];
    const group = (title, sub, items, code = '') => ({ title, sub, items: items.filter(Boolean), code });
    switch (board.kind) {
      case 'strata':
        return d.pillars.map((col, i) => group(col.label, d.groups[Math.floor(i / 2)].label,
          d.rows.map(r => [r.label, r.cells[i]].filter(Boolean).join(' · '))));
      case 'stairway':
        return d.steps.map(s => group(s.title, s.detail, [s.detail, s.condition], s.code));
      case 'mirror':
        return d.axes.map(a => group(a.label, a.leftKey + ' / ' + a.rightKey,
          [a.leftKey, a.leftText, a.rightKey, a.rightText], a.code));
      case 'blueprint':
        return [...d.pipeline.map(s => group(s.title, s.role, [s.role, s.metric])),
          ...d.users.map(u => group(u.label, u.delta, [u.before, u.beforeValue, u.after, u.afterValue, u.delta]))];
      case 'crossmatrix':
        return d.rows.map(r => group(r.label, r.example, [r.example, ...d.columns.map((c, i) => c.label + ' · ' + d.legend[r.cells[i]])]));
      case 'radial':
        return [...d.leftNodes, ...d.rightNodes].map((n, i) => group(n.title, i < d.leftNodes.length ? d.leftTitle : d.rightTitle, [n.sub, n.badge]));
    }
  }

  function fillStructure(board, groups) {
    const d = board[board.kind];
    const targets = {
      strata: d.pillars, stairway: d.steps, mirror: d.axes, blueprint: d.pipeline,
      crossmatrix: d.rows, radial: board.kind === 'radial' ? [...d.leftNodes, ...d.rightNodes] : []
    }[board.kind];
    groups.slice(0, targets.length).forEach(({ title, sub, items }, i) => {
      const row = targets[i];
      row[own(row, 'title') ? 'title' : 'label'] = title;
      const description = sub || items[0] || '';
      if (board.kind === 'strata') d.rows.forEach((r, j) => { r.cells[i] = items[j] || (j === 0 ? description : ''); });
      if (board.kind === 'stairway') Object.assign(row, { detail: description, condition: items[1] || '' });
      if (board.kind === 'mirror') Object.assign(row, { leftKey: description, rightKey: items[1] || '' });
      if (board.kind === 'blueprint') Object.assign(row, { role: description, metric: items[1] || '' });
      if (board.kind === 'crossmatrix') row.example = description;
      if (board.kind === 'radial') row.sub = description;
    });
    return Math.min(groups.length, targets.length);
  }

  function categoryLegacy(board, rootId) {
    const nodes = [legacyNode(rootId, null, board.title)];
    const edges = [];
    let serial = 0;
    const add = (parent, label, style) => {
      const id = 'section-' + ++serial;
      nodes.push(legacyNode(id, parent, label, style));
      return id;
    };
    const section = (title, labels) => {
      if (!title && !labels.length) return [];
      const parent = add(rootId, title || '항목');
      return labels.map(label => add(parent, label));
    };
    const connectSteps = steps => steps.slice(1).forEach((step, index) => edges.push({
      from: steps[index], to: step, label: '', fromPort: 'e', toPort: 'w',
      style: { ...lineDefaults(true), dash: 'solid' }
    }));
    const lines = (...values) => values.flat().filter(Boolean).join('\n');
    if (board.kind === 'process') {
      const process = board.process;
      const steps = process.steps.map(step => add(rootId, lines([step.code, step.title].filter(Boolean).join(' '), step.items, step.badge)));
      connectSteps(steps);
      const feedback = process.feedback;
      if (feedback.enabled && steps[feedback.fromIndex] && steps[feedback.toIndex] && feedback.fromIndex !== feedback.toIndex) {
        edges.push({ from: steps[feedback.fromIndex], to: steps[feedback.toIndex], label: feedback.label, fromPort: 's', toPort: 's', style: lineDefaults(true) });
      }
      section(process.pillarsTitle, process.pillars.map(item => lines(item.title, item.metric, item.desc)));
    } else if (board.kind === 'matrix') {
      const { showAxes, xAxis, yAxis, quadrants, summaryTitle, summary } = board.matrix;
      if (showAxes) section('매트릭스 기준', [yAxis, xAxis].filter(Boolean));
      for (const item of quadrants) {
        add(rootId, lines([item.code, item.title].filter(Boolean).join(' '), item.items), { tone: exportTone(item.tone) });
      }
      if (summaryTitle || summary) add(rootId, lines(summaryTitle, summary));
    } else if (board.kind === 'compare') {
      const { leftHeader, rightHeader, arrowLabel, pairs, multiCols } = board.compare;
      if (board.compare.layout === 'multi' && Array.isArray(multiCols) && multiCols.length) {
        for (const col of multiCols) {
          section(col.header, col.items.map(item => lines(item.category, item.title, item.desc, item.badge)));
        }
      } else {
        const left = section(leftHeader || '기존', pairs.map(pair => lines(pair.category, pair.leftTitle, pair.leftDesc)));
        const right = section(rightHeader || '개선', pairs.map(pair => lines(pair.category, pair.rightTitle, pair.rightDesc, pair.badge)));
        left.forEach((from, index) => edges.push({
          from, to: right[index], label: arrowLabel, fromPort: 'e', toPort: 'w',
          style: { ...lineDefaults(true), dash: 'solid' }
        }));
      }
    } else if (board.kind === 'cycle') {
      const { mode, centerTitle, centerSub, arrowDir, nodes: entries } = board.cycle;
      const center = centerTitle || centerSub || mode === 'hub' ? add(rootId, lines(centerTitle || '중심', centerSub)) : rootId;
      const links = entries.map(item => add(center, lines([item.code, item.title].filter(Boolean).join(' '), item.desc)));
      if (mode === 'hub') {
        links.forEach(to => edges.push({
          from: center, to, label: '', fromPort: 's', toPort: 'n',
          style: { ...lineDefaults(true), dash: 'solid', arrow: { out: 'end', both: 'both', in: 'start' }[arrowDir] }
        }));
      } else if (links.length > 1) {
        connectSteps(links);
        edges.push({
          from: links.at(-1), to: links[0], label: '', fromPort: 's', toPort: 's',
          style: { ...lineDefaults(true), dash: 'solid' }
        });
      }
    } else if (board.kind === 'hybrid') {
      const hybrid = board.hybrid;
      connectSteps(section(hybrid.diagramTitle, hybrid.diagramNodes.map(item => lines(item.title, item.sub))));
      section(hybrid.tableTitle, hybrid.rows.map(row => lines(row.group, row.cells.map((cell, index) =>
        [hybrid.columns[index]?.label, cell].filter(Boolean).join(' · ')))));
      if (!hybrid.rows.length && hybrid.columns.length) section('표 머리글', hybrid.columns.map(column => column.label));
    } else if (board.kind === 'timeline') {
      const tl = board.timeline;
      const stepIds = tl.events.map(ev => add(rootId, lines([ev.code, ev.period].filter(Boolean).join(' '), ev.title, ev.desc)));
      connectSteps(stepIds);
    } else if (board.kind === 'swimlane') {
      const sl = board.swimlane;
      const stepMap = new Map();
      for (const lane of sl.lanes) {
        const laneNode = add(rootId, lines(lane.title, lane.role), { tone: exportTone(lane.tone) });
        sl.steps.filter(s => s.laneId === lane.id).forEach(s => {
          stepMap.set(s.id, add(laneNode, lines([s.code, s.title].filter(Boolean).join(' '), s.desc, s.raci || s.badge)));
        });
      }
      for (const h of sl.handoffs) {
        if (stepMap.has(h.from) && stepMap.has(h.to)) {
          edges.push({ from: stepMap.get(h.from), to: stepMap.get(h.to), label: h.label, fromPort: 'e', toPort: 'w', style: { ...lineDefaults(true), dash: h.dash } });
        }
      }
    } else if (board.kind === 'layers') {
      const ly = board.layers;
      if (ly.roof.label || ly.roof.sub) add(rootId, lines(ly.roof.label, ly.roof.sub), { tone: 'navy' });
      for (const p of ly.pillars) {
        section([p.code, p.title].filter(Boolean).join(' '), p.items);
      }
      for (const t of ly.tiers) {
        section([t.code, t.title].filter(Boolean).join(' '), [t.sub, ...t.items].filter(Boolean));
      }
    } else if (board.kind === 'waterfall') {
      const wf = board.waterfall;
      section('핵심 지표', wf.kpis.map(k => lines(k.value, k.label, k.sub)));
      section(wf.baselineLabel || '조건별 변화', wf.bars.map(b => lines(b.label, b.value + '%', b.delta)));
      section(wf.stackedTitle || '구성 비중', wf.segments.map(s => lines(s.label, s.value + '%')));
      section('판단 근거', wf.columns.map(c => lines([c.code, c.title].filter(Boolean).join(' '), c.body)));
    } else if (board.kind === 'slope') {
      const sl = board.slope;
      section('추이 지표', sl.series.map(s => lines(s.name, s.delta, s.fractions.join(' · '))));
      if (sl.waffle?.title || sl.waffle?.bigValue) {
        add(rootId, lines(sl.waffle.title, sl.waffle.bigValue, sl.waffle.summary));
      }
    } else if (board.kind === 'skyline') {
      const sk = board.skyline;
      if (sk.anchorValue || sk.anchorSub) add(rootId, lines(sk.anchorValue, sk.anchorSub), { tone: 'navy' });
      section(sk.unitLabel || '구간 추이', sk.points.map(p => lines(p.label, String(p.value))));
      section(sk.strataTitle || '코호트 단면', sk.strataItems.map(s => lines(s.label, s.cohort, s.value)));
    } else if (board.kind === 'sankey') {
      const sn = board.sankey;
      section(sn.totalLabel || '원천 항목', sn.sources.map(s => lines(s.label, String(s.value), s.detailTitle)));
      section(sn.spectrumTitle || '차등 스펙트럼', sn.spectrumItems.map(s => lines(s.grade, s.label)));
      section('연계 활용', sn.linkages.map(l => lines(l.title, l.highlight, l.lines)));
    } else if (STRUCTURE_KINDS.includes(board.kind)) {
      for (const group of structureGroups(board)) section(group.title, group.items);
    } else if (board.kind === 'lollipop') {
      const lo = board.lollipop;
      section('핵심 지표', lo.kpis.map(k => lines(k.value, k.label, k.sub)));
      section('항목별 분포', lo.items.map(it => lines(it.label, it.value + '%', it.fractionLabel)));
      section('시사점', lo.takeaways.map(t => lines([t.code, t.title].filter(Boolean).join(' '), t.body)));
    } else {
      const kpi = board.kpi;
      section(kpi.pillarsTitle, kpi.pillars.map(item => lines(item.title, item.sub)));
      section(kpi.leftTitle, [...kpi.leftSteps.map(item => lines(item.title, item.sub)), ...kpi.leftNotes.map(note => note.text)]);
      section(kpi.rightTitle, kpi.rightBlocks.map(item => lines(item.title, item.lines)));
      section(kpi.kpiTitle, kpi.kpis.map(item => lines(item.label, item.value)));
    }
    return { nodes, edges };
  }

  function exportBoardToV4(board) {
    if (!validBoard(board) || !screenProject({ boards: [board] }).ok) {
      throw new Error('도식 구조 또는 개인정보 형식 후보를 확인하세요.');
    }
    const original = board.legacyV4;
    const rootId = Symbol('root');
    const layout = board.kind === 'hierarchy' ? board.hierarchy.direction === 'right' ? 'right' : 'down' : 'bento';
    const { nodes, edges } = board.kind === 'hierarchy' ? hierarchyLegacy(board) :
      board.kind === 'bento' ? bentoLegacy(board, rootId) : categoryLegacy(board, rootId);
    const roots = nodes.filter(node => node.parent === null);
    if (roots.length !== 1) {
      roots.forEach(node => { node.parent = rootId; });
      nodes.unshift(legacyNode(rootId, null, board.title));
    }
    const mapped = new Map(nodes.map((node, index) => [node.id, 'n' + (index + 1)]));
    if (mapped.size !== nodes.length) throw new Error('항목 식별자가 겹칩니다.');
    const output = {
      version: 4, bentoSkin: board.kind === 'process' ? 'editorial' : board.bento.skin, face: board.face,
      title: board.title, revision: board.revision, brief: board.brief, layout,
      mm: original && board.mm === Math.max(60, original.mm) ? original.mm : board.mm, dpi: board.dpi,
      nodes: nodes.map(node => ({ ...node, id: mapped.get(node.id), parent: node.parent === null ? null : mapped.get(node.parent) })),
      edges: edges.map((edge, index) => ({
        ...edge, id: 'e' + (index + 1), from: mapped.get(edge.from), to: mapped.get(edge.to), label: edge.label.slice(0, 25)
      })),
      mailBase: null, mailDraft: null
    };
    if (!readV4(output)) throw new Error('도식공방 원본의 항목 수 또는 글자 수 제한을 확인하세요.');
    return output;
  }

  function unnumber(text) {
    const match = text.match(/^(?:[-*+]\s+)?(?:(\d{1,3})[.)]|(\d{2}))\s+(.+)$/);
    if (match) return { code: (match[1] || match[2]).padStart(2, '0'), text: match[3] };
    return { code: '', text: text.replace(/^(?:[-*+]\s+|#{1,6}\s+)/, '') };
  }

  function outlineTable(line) {
    const text = line.trim();
    if (!text.includes('|')) return null;
    const cells = [''];
    let code = '';
    for (const token of text.matchAll(/\\.|`+|./gu)) {
      const value = token[0];
      if (value === code) code = '';
      else if (!code && value.startsWith('\x60')) code = value;
      else if (!code && value === '|') cells.push('');
      else cells[cells.length - 1] += value === '\\|' ? '|' : value;
    }
    if (!cells[0] && text.startsWith('|')) cells.shift();
    if (!cells.at(-1) && text.endsWith('|')) cells.pop();
    return cells.length > 1 || (cells.length === 1 && text.startsWith('|') && text.endsWith('|')) ?
      cells.map(cell => cell.trim()) : null;
  }

  function compareTableKeys(columns) {
    const firstIsCategory = /^(구분|분류|항목|범주|유형|category)$/i.test(columns[0] || '');
    const lastIsBadge = /^(비고|상태|배지|badge)$/i.test(columns.at(-1) || '');
    if (columns.length === 2) return ['leftTitle', 'rightTitle'];
    if (columns.length === 3) return lastIsBadge ? ['leftTitle', 'rightTitle', 'badge'] : ['category', 'leftTitle', 'rightTitle'];
    if (columns.length === 4 && firstIsCategory) return ['category', 'leftTitle', 'rightTitle', lastIsBadge ? 'badge' : 'rightDesc'];
    const keys = ['leftTitle', 'leftDesc', 'rightTitle', 'rightDesc'];
    if (columns.length >= 6 || (columns.length === 5 && !lastIsBadge)) keys.unshift('category');
    if (columns.length >= 6 || (columns.length === 5 && lastIsBadge)) keys.push('badge');
    return keys;
  }

  function parseOutlineToBoard(text, options = {}) {
    const base = options.baseBoard;
    const kind = own(BOARD_KINDS, options.kind) ? options.kind : base?.kind || 'bento';
    const board = base ? clone({ ...newEngineDefaults(), ...cardDefaults, ...base }) : createEmptyBoard(kind, options.title);
    board.kind = kind;
    if (EDITORIAL_ENGINE_KINDS.includes(kind)) {
      board[kind] = newEngineDefaults()[kind];
      board.kicker = STRUCTURE_KINDS.includes(kind) ? '구조 초안 · 세부 항목 확인' : '수치 예시 · 구조 편집에서 실제 값 입력';
    }
    if (named(options.title)) board.title = options.title.trim();
    if (own(PALETTES, options.palette)) board.palette = options.palette;
    const entries = [];
    const table = [];
    const stack = [];
    let columns = [];
    let alignments = [];
    for (const rawLine of String(text ?? '').split(/\r\n?|\n/)) {
      if (!rawLine.trim()) continue;
      const row = outlineTable(rawLine);
      if (row) {
        if (!columns.length) columns = row;
        else if (row.every(cell => /^:?-{3,}:?$/.test(cell))) {
          alignments = row.map(cell => cell.endsWith(':') ? cell.startsWith(':') ? 'center' : 'right' : 'left');
        } else table.push(row);
        continue;
      }
      const indent = rawLine.match(/^\s*/)[0].replace(/\t/g, '    ').length;
      while (stack.length && stack.at(-1).indent >= indent) stack.pop();
      const pieces = rawLine.trim().split(/\s*(?:->|→)\s*/).filter(Boolean);
      const parent = stack.at(-1) || null;
      let preceding = null;
      for (const piece of pieces) {
        const entry = { ...unnumber(piece), indent, parent, preceding, children: [], index: entries.length };
        if (parent) parent.children.push(entry);
        entries.push(entry);
        preceding = entry;
      }
      if (preceding) stack.push(preceding);
    }
    const primary = kind === 'hybrid' ? entries : [...entries, ...table.map((cells, index) => ({
      text: cells[0] || checkMark, children: cells.slice(1).map((cell, j) => ({
        text: [columns[j + 1], cell].filter(Boolean).join(' · '), children: [], index: j
      })), parent: null, index: entries.length + index
    }))];
    const top = primary.filter(entry => !entry.parent);
    const descendants = entry => entry.children.flatMap(child => [child, ...descendants(child)]);
    const summary = entry => descendants(entry).map(child => child.text);
    const statusesFor = entry => textStatus(entry.text, ...summary(entry));
    const label = (entry, prefix) => prefix + (entry.index + 1);

    if (kind === 'process') {
      board.process.steps = top.map((entry, index) => ({
        id: label(entry, 's'), code: entry.code || sequence(index), title: entry.text,
        items: summary(entry), badge: '', status: statusesFor(entry)
      }));
    } else if (kind === 'matrix' || kind === 'cycle') {
      const prefix = kind === 'matrix' ? 'q' : 'n';
      const parsed = top.map((entry, index) => {
        const tagged = entry.text.match(/^(?:\[([A-Za-z0-9]{1,4})\]|([A-Za-z]{1,4}))[:.\s]+(.+)$/);
        const title = tagged ? tagged[3] : entry.text;
        const code = entry.code || tagged?.[1] || tagged?.[2] || sequence(index);
        const detail = summary(entry);
        return { id: label(entry, prefix), code, title, detail, status: statusesFor(entry) };
      });
      if (kind === 'matrix') {
        board.matrix.quadrants = parsed.map(({ detail, ...entry }, index) => ({
          ...entry, items: detail, tone: entry.status === 'check' ? 'check' : ['navy', 'blue', 'mint', 'white'][index % 4]
        }));
      } else {
        board.cycle.nodes = parsed.map(({ detail, ...entry }) => ({ ...entry, desc: detail.join('\n') }));
      }
    } else if (kind === 'compare') {
      const pairs = [];
      for (const entry of entries.filter(entry => !entry.parent && !entry.preceding)) {
        const right = entries[entry.index + 1];
        const linked = right?.preceding === entry;
        const leftDesc = summary(entry);
        const rightDesc = [];
        if (linked) {
          let paired = right;
          while (entries[paired.index + 1]?.preceding === paired) paired = entries[paired.index + 1];
          for (const child of descendants(paired)) {
            if (child.preceding || child.text === '') continue;
            const next = entries[child.index + 1];
            const side = child.text.match(/^(좌측|왼쪽|기존|우측|오른쪽|개선|left|right)\s*[:：]\s*(.+)$/i);
            if (next?.preceding === child) {
              leftDesc.push(child.text);
              rightDesc.push(next.text);
            } else if (side && /^(좌측|왼쪽|기존|left)$/i.test(side[1])) {
              leftDesc.push(side[2]);
            } else rightDesc.push(side ? side[2] : child.text);
          }
          pairs.push({ leftTitle: entry.text, leftDesc: leftDesc.join('\n'), rightTitle: right.text, rightDesc: [
            ...entries.slice(right.index + 1, paired.index + 1).map(part => part.text), ...rightDesc
          ].join('\n') });
        } else pairs.push({ leftTitle: entry.text, leftDesc: leftDesc.join('\n'), rightTitle: '', rightDesc: '' });
      }
      if (columns.length >= 2) {
        const keys = compareTableKeys(columns);
        board.compare.leftHeader = columns[keys.indexOf('leftTitle')];
        board.compare.rightHeader = columns[keys.indexOf('rightTitle')];
        for (const row of table) pairs.push(Object.fromEntries(keys.map((key, index) => [key, row[index] || ''])));
      }
      board.compare.pairs = pairs.map((entry, index) => ({
        id: 'p' + (index + 1), category: '', leftTitle: '', leftDesc: '', rightTitle: '', rightDesc: '', badge: '',
        ...entry, status: textStatus(...Object.values(entry))
      }));
    } else if (kind === 'bento') {
      board.bento.groups = top.map((entry, index) => ({
        id: label(entry, 'g'), title: entry.text, mono: entry.code || sequence(index), span: 1,
        tone: textStatus(entry.text) === 'check' ? 'check' : 'blue',
        items: entry.children.map((child, i) => ({
          id: 'i' + (i + 1), text: child.text, sub: summary(child).join('\n'), status: statusesFor(child)
        }))
      }));
    } else if (kind === 'hybrid') {
      const width = Math.max(columns.length, ...table.map(row => row.length));
      board.hybrid.diagramNodes = top.map(entry => ({ id: label(entry, 'd'), title: entry.text, sub: summary(entry).join('\n'), status: statusesFor(entry) }));
      board.hybrid.columns = Array.from({ length: width }, (_, index) => ({
        key: 'c' + (index + 1), label: columns[index] ?? '', align: alignments[index] || 'left', widthWeight: 1
      }));
      board.hybrid.rows = table.map((cells, index) => ({
        id: 'r' + (index + 1), group: '', cells: Array.from({ length: width }, (_, j) => cells[j] ?? ''), status: textStatus(...cells)
      }));
    } else if (kind === 'hierarchy') {
      const tableItems = primary.slice(entries.length);
      const all = [...entries, ...tableItems.flatMap((row, index) => [
        row,
        ...row.children.map((cell, col) => ({ ...cell, index: primary.length + index * columns.length + col, parent: row }))
      ])];
      board.hierarchy.nodes = all.map(entry => ({
        id: label(entry, 'n'), parent: entry.parent ? label(entry.parent, 'n') : null, label: entry.text, desc: '',
        w: 184, font: 16, tone: textStatus(entry.text) === 'check' ? 'check' : 'auto', offset: { right: [0, 0], down: [0, 0] }
      }));
      board.hierarchy.edges = entries.filter(entry => entry.preceding).map((entry, index) => ({
        id: 'e' + (index + 1), from: label(entry.preceding, 'n'), to: label(entry, 'n'),
        label: '', fromPort: board.hierarchy.direction === 'right' ? 's' : 'e',
        toPort: board.hierarchy.direction === 'right' ? 'n' : 'w', dash: 'solid', arrow: 'end'
      }));
    } else if (kind === 'timeline') {
      const count = Math.max(1, top.length);
      board.timeline.axisLabels = top.map((entry, index) => entry.code || (index + 1) + '단계');
      board.timeline.events = top.map((entry, index) => ({
        id: label(entry, 't'), code: entry.code || sequence(index), period: (index + 1) + '단계',
        title: entry.text, desc: summary(entry).join('\n'), trackId: '',
        start: Math.round(index * (100 / count)), span: Math.max(10, Math.round(100 / count)),
        milestone: true, status: statusesFor(entry)
      }));
    } else if (kind === 'swimlane') {
      board.swimlane.lanes = top.map((entry, index) => ({
        id: 'l' + (index + 1), title: entry.text, role: '', tone: ['navy', 'blue', 'mint', 'white'][index % 4]
      }));
      const steps = [];
      let maxStage = 1;
      top.forEach((entry, laneIdx) => {
        const laneId = 'l' + (laneIdx + 1);
        entry.children.forEach((child, stageIdx) => {
          maxStage = Math.max(maxStage, stageIdx + 1);
          steps.push({
            id: 'sl' + (steps.length + 1), laneId, stage: stageIdx, code: child.code || sequence(stageIdx),
            title: child.text, desc: summary(child).join('\n'), badge: '', raci: '', status: statusesFor(child)
          });
        });
      });
      board.swimlane.stages = Array.from({ length: maxStage }, (_, i) => (i + 1) + '단계');
      board.swimlane.steps = steps;
    } else if (kind === 'layers') {
      board.layers.roof = { label: board.title, sub: '' };
      board.layers.tiers = top.map((entry, index) => ({
        id: 'ly' + (index + 1), code: entry.code || sequence(index), title: entry.text, sub: '',
        items: summary(entry), tone: ['navy', 'blue', 'mint', 'white'][index % 4], status: statusesFor(entry)
      }));
    } else if (kind === 'waterfall') {
      board.waterfall.bars = top.slice(0, 4).map((entry, index) => ({
        label: entry.text, sub: summary(entry)[0] || '', value: Math.max(10, 80 - index * 15), delta: index ? '-15%p' : ''
      }));
      board.waterfall.columns = top.slice(0, 4).map((entry, index) => ({
        code: sequence(index), title: entry.text, body: summary(entry).join(' ')
      }));
    } else if (kind === 'slope') {
      board.slope.series = top.slice(0, 3).map((entry, index) => ({
        name: entry.text, delta: '+30%p ↑', tone: ['navy', 'blue', 'mint'][index % 3],
        values: [25 + index * 5, 40 + index * 5, 55 + index * 5], fractions: [10, 16, 22].map(v => (v + index * 2) + '/40')
      }));
    } else if (kind === 'skyline') {
      board.skyline.points = top.map((entry, index) => ({ label: entry.text.slice(0, 8), value: index + 2 }));
    } else if (kind === 'sankey') {
      board.sankey.sources = top.slice(0, 4).map((entry, index) => ({
        label: entry.text, value: Math.floor(100 / Math.min(4, top.length)) + (index < 100 % Math.min(4, top.length) ? 1 : 0),
        tone: ['navy', 'blue', 'mint', 'white'][index % 4],
        detailTitle: entry.text, detailMeta: '', detailLines: summary(entry)
      }));
    } else if (STRUCTURE_KINDS.includes(kind)) {
      fillStructure(board, top.map(entry => ({ title: entry.text, items: summary(entry) })));
    } else if (kind === 'lollipop') {
      board.lollipop.items = top.map((entry, index) => ({
        label: entry.text, value: Math.max(5, 20 - index * 4) * 4, filled: Math.max(5, 20 - index * 4), total: 25,
        fractionLabel: Math.max(5, 20 - index * 4) + '/25명', tone: ['navy', 'blue', 'mint', 'white'][index % 4]
      }));
    } else {
      board.kpi.pillars = top.map(entry => ({ id: label(entry, 'k'), title: entry.text, sub: summary(entry).join('\n'), status: statusesFor(entry) }));
    }
    return board;
  }

  function summarizeItems(before, after, label, changes, key = 'id') {
    const keyOf = (item, idx) => (item && item[key] !== undefined ? item[key] : 'idx-' + idx);
    const previous = new Map(before.map((item, idx) => [keyOf(item, idx), item]));
    const current = new Map(after.map((item, idx) => [keyOf(item, idx), item]));
    const added = after.filter((item, idx) => !previous.has(keyOf(item, idx))).length;
    const removed = before.filter((item, idx) => !current.has(keyOf(item, idx))).length;
    const changed = after.filter((item, idx) => {
      const k = keyOf(item, idx);
      return previous.has(k) && JSON.stringify(previous.get(k)) !== JSON.stringify(item);
    }).length;
    const shared = array => array.map((item, idx) => keyOf(item, idx)).filter(k => previous.has(k) && current.has(k)).join(',');
    if (added) changes.push(label + ' ' + added + '개를 추가했습니다.');
    if (removed) changes.push(label + ' ' + removed + '개를 삭제했습니다.');
    if (changed) changes.push(label + ' ' + changed + '개의 내용 또는 표시를 수정했습니다.');
    if (shared(before) !== shared(after)) changes.push(label + '의 순서를 조정했습니다.');
  }

  const engineListings = {
    // Indexed records use the recursive field diff so cell patches remain individually selectable.
    ...Object.fromEntries(STRUCTURE_KINDS.map(kind => [kind, {}])),
    process: { steps: '절차 단계', pillars: '업무 원칙' },
    matrix: { quadrants: '매트릭스 구획' },
    compare: { pairs: '비교 항목' },
    cycle: { nodes: '순환 항목' },
    bento: { groups: '카드 묶음' },
    hybrid: { diagramNodes: '관계도 항목', columns: '표 열', rows: '표 행' },
    hierarchy: { nodes: '위계 항목', edges: '연결선' },
    kpi: { pillars: '추진 영역', leftSteps: '점검 단계', leftNotes: '확인 항목', rightBlocks: '점검 항목', kpis: '성과 지표' },
    timeline: { tracks: '트랙', events: '일정 항목' },
    swimlane: { lanes: '역할 레인', steps: '레인 단계', handoffs: '인계선' },
    layers: { pillars: '전략 기둥', tiers: '계층 레이어' },
    waterfall: { kpis: '핵심 빅넘버', bars: '폭포 막대', segments: '누적 분할 항목', columns: '하단 칼럼' },
    slope: { series: '슬로프 계열' },
    skyline: { points: '스카이라인 구간', strataItems: '지층 코호트' },
    sankey: { principles: '운영 원칙', sources: '생키 원천 항목', spectrumItems: '스펙트럼 등급', linkages: '연계 활용' },
    lollipop: { kpis: '핵심 빅넘버', items: '롤리팝 항목', takeaways: '시사점 칼럼' }
  };

  function diffBoards(oldBoard, newBoard) {
    if (!oldBoard || !newBoard) return [];
    const changes = [];
    const short = value => hasPrivate(value) ? '[문구 확인 필요]' : value.replace(/\s+/g, ' ').trim().slice(0, 42);
    if (oldBoard.title !== newBoard.title) changes.push('그림 제목을 ‘' + short(oldBoard.title) + '’에서 ‘' + short(newBoard.title) + '’으로 수정했습니다.');
    if (oldBoard.kicker !== newBoard.kicker) changes.push('도식 표기를 수정했습니다.');
    if (oldBoard.kind !== newBoard.kind) changes.push('도식 유형을 ' + BOARD_KINDS[newBoard.kind] + ' 형식으로 변경했습니다.');
    if (oldBoard.face !== newBoard.face) changes.push('기본 글꼴을 변경했습니다.');
    if (oldBoard.palette !== newBoard.palette) changes.push('색상 구성을 변경했습니다.');
    if (JSON.stringify(oldBoard.customPalette || null) !== JSON.stringify(newBoard.customPalette || null)) {
      changes.push('커스텀 팔레트 HEX 색상을 수정했습니다.');
    }
    const defaultCornerOf = b => PALETTES[b?.palette]?.defaultCornerStyle || 'balanced';
    if ((oldBoard.cornerStyle ?? defaultCornerOf(oldBoard)) !== (newBoard.cornerStyle ?? defaultCornerOf(newBoard))) {
      changes.push('모서리 스타일을 변경했습니다.');
    }
    if ((oldBoard.strokeScale ?? 'normal') !== (newBoard.strokeScale ?? 'normal')) {
      changes.push('선 굵기 토큰을 변경했습니다.');
    }
    if ((oldBoard.scaleMode ?? 'normal') !== (newBoard.scaleMode ?? 'normal')) {
      changes.push('가독성 모드를 ' + (newBoard.scaleMode === 'compact' ? '축소 고가독성' : '기본') + '으로 변경했습니다.');
    }
    if ((oldBoard.responsiveReflow !== false) !== (newBoard.responsiveReflow !== false)) {
      changes.push('표 안 자동 재배치를 ' + (newBoard.responsiveReflow !== false ? '켬' : '끔') + '으로 변경했습니다.');
    }
    if ((oldBoard.ragMode ?? 'off') !== (newBoard.ragMode ?? 'off')) {
      const ragLabel = { off: '꺼짐', natural: '자연스럽게', 'near-perfect': '정돈' };
      changes.push('문단 래그 보정(Good Rag)을 ' + (ragLabel[newBoard.ragMode] || '꺼짐') + '으로 변경했습니다.');
    }
    if ((oldBoard.cardPadding ?? cardDefaults.cardPadding) !== (newBoard.cardPadding ?? cardDefaults.cardPadding)) {
      changes.push('카드 여백을 변경했습니다.');
    }
    if ((oldBoard.cardLeading ?? cardDefaults.cardLeading) !== (newBoard.cardLeading ?? cardDefaults.cardLeading)) {
      changes.push('카드 줄 간격을 변경했습니다.');
    }
    if (oldBoard.showChecks !== newBoard.showChecks) changes.push('확인필요 표시 설정을 변경했습니다.');
    if (oldBoard.mm !== newBoard.mm) changes.push('삽입 폭을 ' + newBoard.mm + ' mm로 변경했습니다.');
    if (oldBoard.dpi !== newBoard.dpi) changes.push('PNG 해상도를 ' + newBoard.dpi + ' ppi로 변경했습니다.');
    const defaults = newEngineDefaults();
    for (const [kind, lists] of Object.entries(engineListings)) {
      const before = oldBoard[kind] ?? defaults[kind];
      const after = newBoard[kind] ?? defaults[kind];
      for (const [key, description] of Object.entries(lists)) {
        summarizeItems(before[key] || [], after[key] || [], description, changes, key === 'columns' ? 'key' : 'id');
      }
      const settings = Object.keys(after).filter(key => !own(lists, key));
      if (settings.some(key => JSON.stringify(before[key]) !== JSON.stringify(after[key]))) {
        changes.push(BOARD_KINDS[kind] + '의 배치, 구획 제목 또는 연결 설정을 수정했습니다.');
      }
    }
    if (oldBoard.scene || newBoard.scene) {
      summarizeItems(oldBoard.scene?.nodes || [], newBoard.scene?.nodes || [], '자유 배치 요소', changes);
      summarizeItems(oldBoard.scene?.edges || [], newBoard.scene?.edges || [], '자유 배치 연결선', changes);
    }
    return changes;
  }

  function createRevisionSnapshot(board, options = {}) {
    if (!board) return null;
    if (!Array.isArray(board.revisions)) board.revisions = [];
    const rev = Number.isInteger(options.rev) ? options.rev : (board.revision || 1);
    const entry = {
      id: nextId(),
      rev,
      label: named(options.label) ? options.label.trim() : 'v' + rev,
      createdAt: string(options.createdAt) ? options.createdAt : new Date().toISOString().slice(0, 19) + 'Z',
      locked: Boolean(options.locked),
      snapshot: withoutMail(board)
    };
    board.revisions.push(entry);
    while (board.revisions.length > 20) {
      const removable = board.revisions.findIndex(item => !item.locked);
      if (removable < 0) break;
      board.revisions.splice(removable, 1);
    }
    return entry;
  }

  function restoreRevision(board, revisionId) {
    if (!board || !Array.isArray(board.revisions)) return null;
    const found = board.revisions.find(item => item.id === revisionId);
    if (!found) return null;
    const restored = normalizeBoard(found.snapshot);
    restored.id = board.id;
    restored.brief = board.brief;
    restored.mailBase = board.mailBase;
    restored.mailDraft = board.mailDraft;
    restored.revisions = clone(board.revisions);
    if (board.sourceMeta) restored.sourceMeta = clone(board.sourceMeta);
    return restored;
  }

  function computeBoardDiff(baseBoard, currentBoard) {
    const summary = diffBoards(baseBoard, currentBoard);
    const metaChanges = [];
    const itemChanges = [];
    const sceneChanges = [];
    if (!baseBoard || !currentBoard) {
      return { summary, metaChanges, itemChanges, sceneChanges, stats: { added: 0, removed: 0, modified: 0, total: 0 } };
    }
    const defaultCornerOf = b => PALETTES[b?.palette]?.defaultCornerStyle || 'balanced';
    for (const key of ['title', 'kicker', 'kind', 'palette', 'face', 'mm', 'dpi', 'scaleMode', 'ragMode', 'cornerStyle', 'strokeScale', 'cardPadding', 'cardLeading', 'showChecks']) {
      const prevVal = key === 'ragMode' ? (baseBoard[key] ?? 'off')
        : key === 'scaleMode' ? (baseBoard[key] ?? 'normal')
        : key === 'cornerStyle' ? (baseBoard[key] ?? defaultCornerOf(baseBoard))
        : key === 'strokeScale' ? (baseBoard[key] ?? 'normal')
        : baseBoard[key];
      const nextVal = key === 'ragMode' ? (currentBoard[key] ?? 'off')
        : key === 'scaleMode' ? (currentBoard[key] ?? 'normal')
        : key === 'cornerStyle' ? (currentBoard[key] ?? defaultCornerOf(currentBoard))
        : key === 'strokeScale' ? (currentBoard[key] ?? 'normal')
        : currentBoard[key];
      if (prevVal !== nextVal) metaChanges.push({ field: key, before: prevVal, after: nextVal });
    }
    if (JSON.stringify(baseBoard.customPalette || null) !== JSON.stringify(currentBoard.customPalette || null)) {
      metaChanges.push({ field: 'customPalette', before: baseBoard.customPalette || null, after: currentBoard.customPalette || null });
    }
    const defaults = newEngineDefaults();
    for (const [engine, lists] of Object.entries(engineListings)) {
      const beforeObj = baseBoard[engine] ?? defaults[engine];
      const afterObj = currentBoard[engine] ?? defaults[engine];
      if (EDITORIAL_ENGINE_KINDS.includes(engine)) {
        // Non-list settings (e.g. threshold, waffle and standalone fields) also
        // need a field-level diff when accepting a partial AI patch.
        const visit = (field, before, after) => {
          if (JSON.stringify(before) === JSON.stringify(after)) return;
          if (before && after && typeof before === 'object' && typeof after === 'object') {
            for (const key of new Set([...Object.keys(before), ...Object.keys(after)])) {
              visit(field + '.' + key, before[key], after[key]);
            }
          } else metaChanges.push({ field, before, after });
        };
        for (const key of new Set([...Object.keys(beforeObj), ...Object.keys(afterObj)])) {
          if (!own(lists, key)) visit(engine + '.' + key, beforeObj[key], afterObj[key]);
        }
      }
      for (const collection of Object.keys(lists)) {
        const keyField = collection === 'columns' ? 'key' : 'id';
        const keyOf = (item, idx) => (item && item[keyField] !== undefined ? item[keyField] : 'idx-' + idx);
        const beforeList = beforeObj[collection] || [];
        const afterList = afterObj[collection] || [];
        const beforeMap = new Map(beforeList.map((item, idx) => [keyOf(item, idx), item]));
        const afterMap = new Map(afterList.map((item, idx) => [keyOf(item, idx), item]));
        afterList.forEach((item, idx) => {
          const itemId = keyOf(item, idx);
          if (!beforeMap.has(itemId)) {
            itemChanges.push({ engine, collection, id: itemId, type: 'added', before: null, after: clone(item), changedFields: [] });
          } else {
            const prev = beforeMap.get(itemId);
            if (JSON.stringify(prev) !== JSON.stringify(item)) {
              const keys = new Set([...Object.keys(prev), ...Object.keys(item)]);
              const changedFields = [...keys].filter(k => JSON.stringify(prev[k]) !== JSON.stringify(item[k]));
              itemChanges.push({ engine, collection, id: itemId, type: 'modified', before: clone(prev), after: clone(item), changedFields });
            }
          }
        });
        beforeList.forEach((item, idx) => {
          const itemId = keyOf(item, idx);
          if (!afterMap.has(itemId)) {
            itemChanges.push({ engine, collection, id: itemId, type: 'removed', before: clone(item), after: null, changedFields: [] });
          }
        });
      }
    }
    for (const collection of ['nodes', 'edges']) {
      const beforeList = baseBoard.scene?.[collection] || [];
      const afterList = currentBoard.scene?.[collection] || [];
      const beforeMap = byId(beforeList);
      const afterMap = byId(afterList);
      for (const item of afterList) {
        if (!beforeMap.has(item.id)) {
          sceneChanges.push({ collection, id: item.id, type: 'added', moved: false, resized: false, recolored: false, textChanged: false, before: null, after: clone(item) });
        } else {
          const prev = beforeMap.get(item.id);
          if (JSON.stringify(prev) !== JSON.stringify(item)) {
            const moved = collection === 'nodes' && (prev.x !== item.x || prev.y !== item.y);
            const resized = collection === 'nodes' && (prev.w !== item.w || prev.h !== item.h);
            const recolored = collection === 'nodes'
              ? (prev.tone !== item.tone || prev.graphic?.fill !== item.graphic?.fill || prev.graphic?.stroke !== item.graphic?.stroke)
              : (prev.tone !== item.tone || prev.color !== item.color);
            const textChanged = collection === 'nodes'
              ? (prev.title !== item.title || prev.body !== item.body || prev.number !== item.number)
              : (prev.label !== item.label);
            sceneChanges.push({ collection, id: item.id, type: 'modified', moved, resized, recolored, textChanged, before: clone(prev), after: clone(item) });
          }
        }
      }
      for (const item of beforeList) {
        if (!afterMap.has(item.id)) {
          sceneChanges.push({ collection, id: item.id, type: 'removed', moved: false, resized: false, recolored: false, textChanged: false, before: clone(item), after: null });
        }
      }
    }
    const all = [...itemChanges, ...sceneChanges];
    const added = all.filter(c => c.type === 'added').length;
    const removed = all.filter(c => c.type === 'removed').length;
    const modified = all.filter(c => c.type === 'modified').length + metaChanges.length;
    return { summary, metaChanges, itemChanges, sceneChanges, stats: { added, removed, modified, total: added + removed + modified } };
  }

  function buildRevisionMail(board) {
    const changes = diffBoards(board.mailBase, board);
    if (board.mailDraft && (board.mailDraft.subject || board.mailDraft.body) &&
        ![board.mailDraft.subject, board.mailDraft.body].some(v => hasPrivate(v))) {
      return { subject: board.mailDraft.subject, body: board.mailDraft.body, changes };
    }
    const title = hasPrivate(board.title) ? '[그림 제목 확인 필요]' : board.title.replace(/\s+/g, ' ').trim();
    const edition = board.revision + '차 ' + (changes.length ? '수정 시안' : '시안');
    const paragraphs = ['안녕하세요.', '「' + title + '」 ' + edition + '을 보내드립니다.'];
    if (changes.length) paragraphs.push('이전 시안에서 다음 내용을 반영했습니다.\n' + changes.map(change => '• ' + change).join('\n'));
    paragraphs.push('확인 후 추가로 조정할 부분이 있으면 말씀해 주세요.', '감사합니다.');
    return { subject: '[' + edition + '] ' + title, body: paragraphs.join('\n\n'), changes };
  }

  function getVariantComparison(board) {
    const boardA = clone({ ...newEngineDefaults(), ...cardDefaults, ...board });
    const boardB = clone(boardA);
    const original = boardA[board.kind];
    const variants = {
      process: ['cols', 6, 3, '1줄 6칸', '2줄 3칸 인쇄 권장'],
      matrix: ['showAxes', true, false, '축 표시', '구획 강조'],
      compare: ['layout', 'rows', 'columns', '항목별 비교', '열별 비교'],
      cycle: ['mode', original.mode === 'concentric' || original.mode === 'venn' ? original.mode : 'cycle', 'hub',
        original.mode === 'concentric' ? '동심원 계층' : original.mode === 'venn' ? '벤 교집합' : '단계 순환', '중심 허브'],
      bento: ['skin', 'cards', 'editorial', '카드형', '에디토리얼 라인'],
      hybrid: ['arrangement', 'stack', 'side', '상하 병치', '좌우 병치'],
      hierarchy: ['direction', original.direction === 'pyramid' || original.direction === 'funnel' ? original.direction : 'right', 'down',
        original.direction === 'pyramid' ? '피라미드' : original.direction === 'funnel' ? '깔때기' : '가로 위계', '세로 위계'],
      timeline: ['mode', original.mode === 'gantt' ? 'gantt' : 'milestone', original.mode === 'staircase' ? 'tracks' : 'staircase',
        original.mode === 'gantt' ? '간트 로드맵' : '마일스톤', original.mode === 'staircase' ? '병행 트랙' : '성숙도 계단'],
      swimlane: ['orientation', original.orientation === 'raci' ? 'raci' : 'horizontal', 'vertical',
        original.orientation === 'raci' ? 'RACI 역할표' : '가로 레인', '세로 레인'],
      layers: ['mode', original.mode === 'governance' ? 'governance' : 'house', 'stack',
        original.mode === 'governance' ? '다층 거버넌스' : '하우스 모델', '아키텍처 스택']
    };
    if (board.kind === 'kpi' || EDITORIAL_ENGINE_KINDS.includes(board.kind)) {
      if (board.kind === 'sankey' && original.standalone && original.sources.length) {
        boardA.sankey.mode = 'full';
        boardB.sankey.mode = 'standalone';
        return { labelA: '통합 생키+스펙트럼', labelB: '단독 스펙트럼+인사연계', boardA, boardB };
      }
      boardA.palette = EDITORIAL_ENGINE_KINDS.includes(board.kind) ? 'pattern-c' : 'navy';
      boardB.palette = 'mono';
      return { labelA: '컬러 시안', labelB: '흑백 대비 시안', boardA, boardB };
    }
    const [property, a, b, labelA, labelB] = variants[board.kind];
    boardA[board.kind][property] = a;
    boardB[board.kind][property] = b;
    return { labelA, labelB, boardA, boardB };
  }

  function pathParts(dotPath) {
    if (!named(dotPath)) return null;
    const parts = dotPath.split('.');
    return parts.every(part => part && !reservedKeys.has(part)) ? parts : null;
  }

  function getValueAtPath(obj, dotPath) {
    const parts = pathParts(dotPath);
    return parts?.reduce((value, key) => value != null && typeof value === 'object' && own(value, key) ? value[key] : undefined, obj);
  }

  function setValueAtPath(obj, dotPath, value) {
    const parts = pathParts(dotPath);
    if (!parts) return false;
    const key = parts.pop();
    const target = parts.length ? getValueAtPath(obj, parts.join('.')) : obj;
    if (!target || typeof target !== 'object' || !own(target, key) || (Array.isArray(target) && !/^(?:0|[1-9]\d*)$/.test(key))) return false;
    target[key] = value;
    return true;
  }

  function sampleBoard(id, kind, title) {
    return { ...createEmptyBoard(kind, title), id, kicker: /^b\d$/.test(id) ? '도식 ' + id.slice(1) : '도식' };
  }

  const workPlan = sampleBoard('b1', 'process', '연간 사업 추진 절차');
  workPlan.process.feedback = { enabled: true, fromIndex: 5, toIndex: 0, label: '결과 환류 · 차기 계획 반영' };
  workPlan.process.steps = [
    ['목표 설정', '범위 확정'],
    ['계획 수립', '일정 배정'],
    ['사업 실행', '진척 기록'],
    ['중간 점검', '일정 조정'],
    ['결과 정리', '실적 집계'],
    ['후속 반영', '개선 과제']
  ].map(([title, detail], index) => ({
    id: 's' + (index + 1), code: sequence(index), title, items: [detail], badge: '',
    status: index === 3 ? 'highlight' : 'normal'
  }));
  workPlan.process.pillarsTitle = '핵심 원칙';
  workPlan.process.pillars = [
    ['일정 관리', '마감 공유'], ['역할 분담', '담당 지정'], ['품질 점검', '기준 확인'], ['기록 유지', '변경 기록']
  ].map(([title, metric], index) => ({
    id: 'p' + (index + 1), title, metric, desc: '', status: 'normal'
  }));

  const quadrants = entries => entries.map(([code, title, items], index) => ({
    id: 'q' + (index + 1), code, title, items, tone: ['navy', 'blue', 'mint', 'white'][index % 4], status: 'normal'
  }));
  const strategy = sampleBoard('b2', 'matrix', 'SWOT 전략 분석');
  Object.assign(strategy.matrix, {
    showAxes: false,
    quadrants: quadrants([
      ['S', '강점', ['운영 경험', '협력 기반']],
      ['W', '약점', ['인력 부족', '절차 분산']],
      ['O', '기회', ['수요 증가', '연계 확대']],
      ['T', '위협', ['일정 변동', '비용 증가']]
    ]),
    summaryTitle: '전략 방향', summary: '협력 확대 · 절차 표준화'
  });

  const comparisons = entries => entries.map(([category, leftTitle, leftDesc, rightTitle, rightDesc, badge = ''], index) => ({
    id: 'p' + (index + 1), category, leftTitle, leftDesc, rightTitle, rightDesc, badge,
    status: index === 0 ? 'highlight' : 'normal'
  }));
  const improvement = sampleBoard('b3', 'compare', '업무 방식 개선');
  improvement.compare.pairs = comparisons([
    ['접수', '개별 접수', '채널 분산', '통합 접수', '단일 창구'],
    ['관리', '수기 기록', '건별 정리', '공동 기록', '진척 공유'],
    ['보고', '수시 보고', '형식 혼재', '정기 보고', '양식 통일']
  ]);

  const cycleNodes = entries => entries.map(([code, title, desc], index) => ({
    id: 'n' + (index + 1), code, title, desc, status: 'normal'
  }));
  const pdca = sampleBoard('b4', 'cycle', 'PDCA 개선 순환');
  Object.assign(pdca.cycle, {
    centerTitle: '지속 개선', centerSub: '결과를 계획에 반영',
    nodes: cycleNodes([['P', '계획', '목표 설정'], ['D', '실행', '과제 수행'], ['C', '점검', '성과 확인'], ['A', '개선', '후속 반영']])
  });

  const captions = (prefix, entries) => entries.map(([title, sub], index) => ({
    id: prefix + (index + 1), title, sub, status: 'normal'
  }));
  const results = sampleBoard('b5', 'hybrid', '도식·실적표 결합 예시');
  results.palette = 'navy';
  Object.assign(results.hybrid, {
    diagramTitle: '업무 흐름',
    diagramNodes: captions('d', [['접수', '요청 등록'], ['처리', '담당 배정'], ['완료', '결과 공유']]),
    tableTitle: '부서별 실적',
    columns: [
      { key: 'category', label: '구분', align: 'left', widthWeight: 1 },
      { key: 'team', label: '부서', align: 'left', widthWeight: 1 },
      { key: 'result', label: '실적', align: 'right', widthWeight: 1 }
    ],
    rows: [
      { id: 'r1', group: '', cells: ['업무 접수', '운영팀', '24건'], status: 'normal' },
      { id: 'r2', group: '', cells: ['요청 처리', '지원팀', '21건'], status: 'normal' },
      { id: 'r3', group: '', cells: ['개선 완료', '기획팀', '6건'], status: 'highlight' }
    ]
  });

  const INITIAL_PROJECT = {
    version: 5, name: 'diff.plate 도식 예시', activeBoardId: workPlan.id,
    boards: [workPlan, strategy, improvement, pdca, results]
  };

  const LAYER_SVG_SPEC_PROMPT = [
    '아래 기준 표·그림의 구조를 판독해 diff.plate Layer SVG Spec v1 규약을 100% 준수하는 순수 <svg> 코드를 생성하세요.',
    '',
    '[필수 규약]',
    '1. 캔버스: <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 600 H"> (폭 600 고정, 흰 지면 #ffffff 최하단 배치).',
    '2. 가독성·인쇄: 본문 글자 >= 15px (권장 16px, 제목 18~26px), 카드 테두리 >= 1.5px, 주 화살표 2.6~3.2px, 노치 화살촉 10.5~12px.',
    '3. 텍스트 보존: 모든 문구는 <text>/<tspan>으로 작성하고 텍스트를 <path> 아웃라인으로 변환하지 마세요.',
    '4. 흑백 인쇄 3중 구분: 명도 대비(WCAG 본문 4.5:1, 큰 제목 3.0:1 이상) + 번호/코드 표식 + 선종(실선/파선)을 함께 사용하세요.',
    '5. 의미 레이어: 최상위 <g>를 id="layer-bg", id="layer-connectors", id="layer-cards", id="layer-labels", id="layer-annotations" (또는 사용자 정의 layer-*)로 분리하고 data-dp-label로 한글 이름을 지정하세요.',
    '6. 그룹·역할: 논리 카드 묶음은 <g data-dp-group="card-01" data-dp-label="표시명">으로 감싸고, 내부 요소에 data-dp-role="card|header|body|badge|metric|arrow|connector|callout|bg"를 부여하세요.',
    '7. 동적 연결선: layer-connectors 안의 <line>/<polyline>/<path>에 data-from="<group-id>" data-to="<group-id>" data-from-port="auto|n|e|s|w" data-to-port="auto|n|e|s|w" data-kind="flow|hierarchy|feedback" data-label="<라벨>"을 지정하세요.',
    '8. 보안·위생: 외부 URL, <script>, on* 이벤트, <foreignObject>, 이메일·전화번호·개인식별번호·7자리 이상 연속 숫자를 금지합니다.',
    '9. 출력 형식: 설명 없이 바로 붙여넣을 수 있는 순수 <svg>...</svg> 코드만 반환하세요.'
  ].join('\n');

  function getLayerSvgPromptTemplate() {
    return LAYER_SVG_SPEC_PROMPT;
  }

  const PRE_BAKE_LABEL = 'Bake 전 구조 원본';

  function findPreBakeRevision(board) {
    if (!board || !Array.isArray(board.revisions)) return null;
    for (let i = board.revisions.length - 1; i >= 0; i--) {
      const rev = board.revisions[i];
      if (!rev || !rev.snapshot) continue;
      const isStructural = !rev.snapshot.scene || rev.snapshot.scene.enabled === false;
      if (isStructural && typeof rev.label === 'string' && rev.label.startsWith(PRE_BAKE_LABEL)) {
        return rev;
      }
    }
    return null;
  }

  function restorePreBakeStructure(board) {
    const rev = findPreBakeRevision(board);
    if (!rev) return null;
    const restored = restoreRevision(board, rev.id);
    if (!restored) return null;
    if (restored.scene) delete restored.scene;
    return { board: restored, revision: rev };
  }

  function formatCatalogSummary({ generalCount = 0, reportCount = 0, pilotCount = 0 } = {}) {
    const g = Math.max(0, Number(generalCount) || 0);
    const r = Math.max(0, Number(reportCount) || 0);
    const p = Math.max(0, Number(pilotCount) || 0);
    const extra = r + p;
    const total = g + extra;
    const short = p > 0 ? `${g}+${r}+${p}` : `${g}+${r}`;
    const detail = p > 0
      ? `총 ${total}종 (범용 ${g} + 보고서 예시 ${r} + 레이어 예시 ${p})`
      : `총 ${total}종 (범용 ${g} + 보고서 예시 ${r})`;
    const heading = `카탈로그 · 총 ${total}종 (${short})`;
    return { generalCount: g, reportCount: r, pilotCount: p, extraCount: extra, total, short, detail, heading };
  }

  function formatFieldPathKorean(path, board) {
    const raw = String(path || '').trim();
    const [structure, ...keys] = raw.split('.');
    if (STRUCTURE_KINDS.includes(structure)) {
      const labels = {
        summary: '상단 요약', railTitle: '왼쪽 열 제목', groups: '전략군', pillars: '목표', rows: '영역', cells: structure === 'strata' ? '기둥' : '검증 강도',
        note: '하단 주석', strategies: '추진 전략', levels: '거버넌스 층위', steps: '단계', detail: '세부 내용',
        condition: '핵심 조건', feedback: '조건부 환류', enabled: '표시', fromIndex: '출발 단계', toIndex: '복귀 단계',
        left: '왼쪽 전략', right: '오른쪽 전략', tone: '색상', axes: '판단 기준', leftKey: '왼쪽 핵심구',
        leftText: '왼쪽 상세', rightKey: '오른쪽 핵심구', rightText: '오른쪽 상세', riskTitle: '위험 제목', riskBody: '위험 본문',
        periods: '시기', pipeline: '처리 단계', role: '역할', metric: '연계 지표', users: '수요자군', before: '기존 문구',
        beforeValue: '기존 상태', after: '전환 문구', afterValue: '목표 상태', delta: '변화량', highlight: '강조',
        columns: '자료원', example: '핵심 사례', caseTitle: '사례 제목', legend: '범례', core: '의사결정 기구',
        leftTitle: '왼쪽 그룹명', rightTitle: '오른쪽 그룹명', leftNodes: '왼쪽 기구', rightNodes: '오른쪽 기구',
        badge: '상태 배지', code: '코드', label: '명칭', title: '제목', sub: '부제'
      };
      return keys.reduce((name, key) => /^\d+$/.test(key)
        ? name + ' ' + (Number(key) + (name === '범례' ? 0 : 1))
        : (name ? name + ' · ' : '') + (own(labels, key) ? labels[key] : '내용'), '') || BOARD_KINDS[structure];
    }
    if (!raw) return '도식 항목';
    const exactMap = {
      title: '그림 제목',
      kicker: '상단 머리말',
      eyebrow: '상단 머리말',
      subtitle: '부제',
      brief: '개요 메모',
      name: '프로젝트 이름',
      'process.feedback.label': '환류 화살표 · 문구',
      'feedback.label': '환류 화살표 · 문구',
      'process.pillarsTitle': '원칙 영역 · 제목',
      'process.branch.condition': '예외 분기 · 조건',
      'process.branch.label': '예외 분기 · 제목',
      'process.branch.detail': '예외 분기 · 설명',
      'matrix.xAxis': '가로축 제목',
      'matrix.yAxis': '세로축 제목',
      'matrix.summaryTitle': '요약 · 제목',
      'matrix.summary': '요약 · 내용',
      'compare.leftHeader': '왼쪽 열머리',
      'compare.rightHeader': '오른쪽 열머리',
      'compare.arrowLabel': '전환 화살표 · 문구',
      'cycle.centerTitle': '중앙 핵심 · 제목',
      'cycle.centerSub': '중앙 핵심 · 설명',
      'hybrid.diagramTitle': '도식 영역 · 제목',
      'hybrid.tableTitle': '표 영역 · 제목',
      'kpi.pillarsTitle': '추진 영역 · 제목',
      'kpi.leftTitle': '왼쪽 영역 · 제목',
      'kpi.rightTitle': '오른쪽 영역 · 제목',
      'kpi.kpiTitle': '성과 지표 · 제목',
      'timeline.periodLabel': '기간 머리말',
      'layers.roof.label': '상단 지붕 · 제목',
      'layers.roof.sub': '상단 지붕 · 부제',
      'layers.sideLabel': '측면 공통 축',
      'waterfall.baselineLabel': '폭포 차트 · 기준 제목',
      'waterfall.stackedTitle': '누적 분할바 · 제목',
      'waterfall.stackedSub': '누적 분할바 · 부제',
      'waterfall.refPinLabel': '참조 핀 · 라벨',
      'waterfall.bridgeTitle': '개념 연계 · 제목',
      'waterfall.bridgeTop': '개념 연계 · 상위 요인',
      'waterfall.bridgeLeft': '개념 연계 · 좌측 요인',
      'waterfall.bridgeRight': '개념 연계 · 우측 요인',
      'slope.threshold.label': '임계 기준선 · 라벨',
      'slope.waffle.title': '유닛 매트릭스 · 제목',
      'slope.waffle.bigValue': '유닛 매트릭스 · 대표 수치',
      'slope.waffle.badge': '유닛 매트릭스 · 상태 배지',
      'slope.waffle.summary': '유닛 매트릭스 · 핵심 요약',
      'slope.waffle.note': '유닛 매트릭스 · 기준 주석',
      'slope.footnote': '하단 주석',
      'skyline.anchorValue': '우측 배수 앵커 · 수치',
      'skyline.anchorSub': '우측 배수 앵커 · 부제',
      'skyline.unitLabel': '스카이라인 · 단위 표기',
      'skyline.baselineLabel': '평시 기준선 · 라벨',
      'skyline.peakBracketLabel': '집중 피크 브래킷 · 라벨',
      'skyline.strataTitle': '지층 코호트 단면 · 제목',
      'skyline.footerLabel': '하단 대응 바 · 라벨',
      'skyline.footerText': '하단 대응 바 · 내용',
      'sankey.totalLabel': '생키 원천 기둥 · 합계 제목',
      'sankey.extraSource.label': '별도 가감 항목 · 라벨',
      'sankey.extraSource.sub': '별도 가감 항목 · 범위',
      'sankey.extraSource.detail': '별도 가감 항목 · 설명',
      'sankey.targetLabel': '우측 수렴 기둥 · 제목',
      'sankey.targetSub': '우측 수렴 기둥 · 부제',
      'sankey.spectrumTitle': '발산형 스펙트럼 · 제목',
      'sankey.spectrumSub': '발산형 스펙트럼 · 부제',
      'sankey.footnote': '하단 주석',
      'sankey.standalone.promoTitle': '승진 반영 게이지 · 제목',
      'sankey.standalone.promoValue': '승진 반영 게이지 · 비중',
      'sankey.standalone.promoSub': '승진 반영 게이지 · 설명',
      'sankey.standalone.selectTitle': '선발 유닛 매트릭스 · 제목',
      'sankey.standalone.selectSub': '선발 유닛 매트릭스 · 설명',
      'sankey.standalone.timelineTitle': '연간 포상 타임라인 · 제목',
      'lollipop.note': '차트 하단 주석',
      'lollipop.footerLeft': '푸터 띠 · 좌측 문구',
      'lollipop.footerRight': '푸터 띠 · 우측 문구'
    };
    if (own(exactMap, raw)) return exactMap[raw];

    // Table cell / column / diagramNode shortcuts (with or without hybrid prefix)
    let m = /^(?:hybrid\.)?rows\.(\d+)\.cells\.(\d+)$/.exec(raw);
    if (m) return `표 ${Number(m[1]) + 1}행 ${Number(m[2]) + 1}열`;
    m = /^(?:hybrid\.)?rows\.(\d+)\.(group|badge)$/.exec(raw);
    if (m) return `표 ${Number(m[1]) + 1}행 · ${m[2] === 'group' ? '그룹' : '배지'}`;
    m = /^(?:hybrid\.)?columns\.(\d+)(?:\.label)?$/.exec(raw);
    if (m) return `표 열머리 ${Number(m[1]) + 1}`;
    m = /^(?:hybrid\.)?columnGroups\.(\d+)(?:\.label)?$/.exec(raw);
    if (m) return `표 상위 열머리 ${Number(m[1]) + 1}`;

    // Scene paths
    m = /^scene\.nodes\.(\d+)\.([A-Za-z]+)$/.exec(raw);
    if (m) {
      const idx = Number(m[1]);
      const field = m[2];
      const node = board?.scene?.nodes?.[idx];
      const base = node?.graphic?.kind === 'text' ? `글상자 ${idx + 1}` : `요소 ${idx + 1}`;
      const fieldMap = { title: node?.graphic?.kind === 'text' ? '문구' : '제목', body: '본문', text: '문구', number: '번호', label: '라벨' };
      return `${base} · ${fieldMap[field] || '내용'}`;
    }
    m = /^scene\.edges\.(\d+)(?:\.([A-Za-z]+))?$/.exec(raw);
    if (m) {
      const idx = Number(m[1]);
      return `연결선 ${idx + 1} · 문구`;
    }

    const parts = raw.split('.');
    const engineRoots = new Set(Object.keys(BOARD_KINDS));
    let engine = '';
    let start = 0;
    if (parts.length >= 2 && engineRoots.has(parts[0]) && !/^\d+$/.test(parts[1])) {
      engine = parts[0];
      start = 1;
    }

    const collectionLabels = {
      steps: engine === 'swimlane' ? '레인 단계' : '단계',
      pillars: engine === 'process' ? '원칙' : engine === 'layers' ? '전략 기둥' : '추진 영역',
      quadrants: '구획',
      points: engine === 'skyline' ? '구간' : '좌표점',
      pairs: '비교 항목',
      multiCols: '대안',
      nodes: engine === 'hierarchy' ? '위계 노드' : '노드',
      diagramNodes: '도식 노드',
      edges: '연결선',
      columns: engine === 'waterfall' ? '하단 칼럼' : '표 열머리',
      columnGroups: '표 상위 열머리',
      rows: '표 행',
      cells: '열',
      leftSteps: '왼쪽 단계',
      leftNotes: '확인 메모',
      rightBlocks: '오른쪽 블록',
      kpis: engine === 'waterfall' || engine === 'lollipop' ? '핵심 빅넘버' : '성과 지표',
      groups: '카드 묶음',
      items: engine === 'lollipop' ? '롤리팝 항목' : '항목',
      tracks: '트랙',
      events: '일정',
      axisLabels: '시간축 구간',
      stages: '단계 열',
      lanes: '레인',
      cards: '카드',
      handoffs: '인계선',
      tiers: '계층',
      layers: '계층',
      lines: '줄',
      bars: '폭포 막대',
      segments: '누적 분할 항목',
      years: '시점',
      series: '슬로프 계열',
      fractions: '시점 분수',
      values: '수치',
      strataItems: '지층 코호트',
      leadLagLinks: '시차 연계',
      principles: '운영 원칙',
      sources: '생키 원천',
      detailLines: '세부 내용',
      spectrumItems: '스펙트럼 등급',
      linkages: '연계 활용',
      timelineItems: '타임라인 단계',
      peakIndices: '집중 구간',
      benchmarks: '기준선',
      takeaways: '시사점 칼럼'
    };

    const fieldLabels = {
      code: '코드',
      title: '제목',
      label: '라벨',
      name: '이름',
      text: '문구',
      desc: '설명',
      sub: '설명',
      body: '본문',
      items: '세부 항목',
      lines: '내용',
      metric: '수치',
      value: '수치',
      delta: '증감',
      duration: '기간',
      owner: '담당',
      badge: '배지',
      diffBadge: '변화 배지',
      category: '분류',
      leftTitle: '왼쪽 제목',
      leftDesc: '왼쪽 설명',
      rightTitle: '오른쪽 제목',
      rightDesc: '오른쪽 설명',
      header: '열머리',
      mono: '표식',
      period: '시기',
      role: '역할',
      raci: '역할표기',
      group: '그룹',
      number: '번호',
      condition: '조건',
      detail: '설명',
      summary: '요약',
      summaryTitle: '요약 제목',
      xAxis: '가로축 제목',
      yAxis: '세로축 제목',
      leftHeader: '왼쪽 열머리',
      rightHeader: '오른쪽 열머리',
      arrowLabel: '전환 화살표 문구',
      centerTitle: '중앙 핵심 제목',
      centerSub: '중앙 핵심 설명',
      periodLabel: '기간 머리말',
      sideLabel: '측면 공통 축',
      roof: '상단 지붕',
      feedback: '환류 화살표',
      branch: '예외 분기',
      eyebrow: '상단 머리말',
      kicker: '상단 머리말',
      subtitle: '부제',
      subject: '제목',
      total: '전체 수', filled: '채움 수', numbered: '칸 번호 표시', cols: '열 수',
      peakIndices: '집중 구간', fromIdx: '시작 구간', toIdx: '연결 지층',
      refPinValue: '참조 핀 수치', baselineValue: '기준선 수치', tone: '색상',
      promoGaugePct: '게이지 비율', selectTotal: '선발 대상 수', selectFilled: '선발 인원', selectCols: '선발 열 수',
      baselineLabel: '기준선 라벨',
      stackedTitle: '누적바 제목',
      stackedSub: '누적바 부제',
      refPinLabel: '참조 핀 라벨',
      bridgeTitle: '개념 연계 제목',
      bridgeTop: '상위 요인',
      bridgeLeft: '좌측 요인',
      bridgeRight: '우측 요인',
      threshold: '임계 기준선',
      waffle: '유닛 매트릭스',
      bigValue: '대표 수치',
      note: '주석',
      footnote: '하단 주석',
      anchorValue: '배수 앵커 수치',
      anchorSub: '배수 앵커 부제',
      unitLabel: '단위 표기',
      peakBracketLabel: '집중 피크 브래킷',
      strataTitle: '지층 단면 제목',
      cohort: '코호트',
      footerLabel: '하단 바 라벨',
      footerText: '하단 바 문구',
      totalLabel: '원천 합계 제목',
      detailTitle: '세부 카드 제목',
      detailMeta: '세부 메타',
      detailLines: '세부 내용',
      extraSource: '별도 가감 항목',
      targetLabel: '수렴 기둥 제목',
      targetSub: '수렴 기둥 부제',
      spectrumTitle: '스펙트럼 제목',
      spectrumSub: '스펙트럼 부제',
      grade: '등급',
      highlight: '강조 지표',
      standalone: '단독판 설정',
      promoTitle: '승진 반영 제목',
      promoValue: '승진 반영 비중',
      promoSub: '승진 반영 설명',
      selectTitle: '선발 유닛 제목',
      selectSub: '선발 유닛 설명',
      timelineTitle: '포상 타임라인 제목',
      fractionLabel: '표본 분수',
      footerLeft: '푸터 좌측 문구',
      footerRight: '푸터 우측 문구'
    };

    const segments = [];
    let prevCollection = '';
    for (let i = start; i < parts.length; i++) {
      const token = parts[i];
      const next = parts[i + 1];
      if (/^\d+$/.test(token)) {
        const num = Number(token) + 1;
        if (segments.length) segments[segments.length - 1] += ' ' + num;
        else segments.push('항목 ' + num);
        continue;
      }
      if (next !== undefined && /^\d+$/.test(next)) {
        const num = Number(next) + 1;
        const colName = own(collectionLabels, token) ? collectionLabels[token] : '항목';
        segments.push(`${colName} ${num}`);
        prevCollection = token;
        i++;
        continue;
      }
      if (token === 'sub' && prevCollection === 'diagramNodes') {
        segments.push('보조문구');
      } else if (token === 'sub' && (prevCollection === 'tiers' || prevCollection === 'layers')) {
        segments.push('부제');
      } else if (token === 'label' && prevCollection === 'kpis') {
        segments.push('지표명');
      } else if (token === 'text' && (prevCollection === 'cards' || prevCollection === 'items' || prevCollection === 'leftNotes')) {
        // Keep clean concise label like "레인 1 · 카드 1" or "카드 묶음 1 · 항목 1"
        if (!segments.length) segments.push('문구');
      } else if (own(fieldLabels, token)) {
        segments.push(fieldLabels[token]);
      } else if (own(collectionLabels, token)) {
        segments.push(collectionLabels[token]);
      } else if (!/[A-Za-z]/.test(token)) {
        segments.push(token);
      } else {
        segments.push('세부 내용');
      }
    }
    return segments.length ? segments.join(' · ') : '도식 항목';
  }

  Object.assign(Core, {
    FACES, PALETTES, BOARD_KINDS, STRUCTURE_KINDS, STRUCTURE_LIMITS, EDITORIAL_ENGINE_KINDS, INITIAL_PROJECT, DIAGRAM_TEMPLATES: [],
    PRE_BAKE_LABEL, LAYER_SVG_SPEC_PROMPT, getLayerSvgPromptTemplate,
    hasPrivate, classifyPrivate, screenProject, screenPII, maskFinding, maskProjectFindings,
    buildExportFilename, clone, createEmptyBoard, withoutMail, validBoard, normalizeBoard,
    createScene, createSceneNode, createGraphic, isSceneFrame, validateScene,
    validateProject, isV4Drawing: raw => readV4(raw) !== null, importV4Drawing, exportBoardToV4,
    structureGroups, fillStructure, parseOutlineToBoard, diffBoards, buildRevisionMail, getVariantComparison, getValueAtPath, setValueAtPath,
    createRevisionSnapshot, restoreRevision, computeBoardDiff,
    findPreBakeRevision, restorePreBakeStructure, formatCatalogSummary, formatFieldPathKorean
  });
})(typeof globalThis !== 'undefined' ? globalThis : window);
