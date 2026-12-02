(function (root) {
  'use strict';
  const Core = (root.DiffPlateCore = root.DiffPlateCore || {});

  const fallback = '"Apple SD Gothic Neo", "Malgun Gothic", sans-serif';
  const pretendard = '"Pretendard Variable", Pretendard, Freesentation, ' + fallback;
  const freesentation = 'Freesentation, "Freesentation 7 Bold", "Freesentation 6 SemiBold", "Pretendard Variable", Pretendard, ' + fallback;
  const face = (label, titleStack, bodyStack = titleStack) => ({ label, titleStack, bodyStack });
  const FACES = {
    reportPair: face('프리젠테이션 제목 · 프리텐다드 본문', freesentation, pretendard),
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
    navy: { label: '네이비', primary: '#264565', secondary: '#183956', accent: '#246b64', tint: '#e7f1fc', paper: '#ffffff', ink: '#172b3f', muted: '#435871', border: '#738da8', ...checkColors },
    forest: { label: '포리스트', primary: '#173f38', secondary: '#204d43', accent: '#327168', tint: '#e3f4ef', paper: '#ffffff', ink: '#203a32', muted: '#435e54', border: '#6b978a', ...checkColors },
    editorial: { label: '에디토리얼', primary: '#263849', secondary: '#38495b', accent: '#795735', tint: '#f1f3f5', paper: '#ffffff', ink: '#22313f', muted: '#495968', border: '#7d8994', ...checkColors },
    mono: { label: '흑백 대비', primary: '#222222', secondary: '#353535', accent: '#444444', tint: '#eeeeee', paper: '#ffffff', ink: '#191919', muted: '#444444', border: '#666666', checkBg: '#f4f4f4', checkBorder: '#555555', checkInk: '#252525' }
  };
  const BOARD_KINDS = {
    process: '절차도(1줄/2줄)', matrix: '2×2 매트릭스·SWOT', compare: '전후 비교·매핑',
    cycle: '순환·허브 방사', hierarchy: '위계·피라미드', hybrid: '도식+표 결합',
    kpi: '고도화·성과판', bento: '벤토 그리드'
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
  const items = (check, key = 'id') => value => listOf(value, item => fields(item, { [key]: id, ...check })) &&
    byId(value, key).size === value.length;
  const clone = value => value === undefined ? undefined : JSON.parse(JSON.stringify(value));
  const clamp = (value, min, max) => Math.min(max, Math.max(min, value));
  const evenFont = value => clamp(Math.ceil(value / 2) * 2, 12, 34);
  const nextId = () => 'b-' + (root.crypto?.randomUUID?.() || Math.random().toString(36).slice(2)).replace(/\d/g, digit => 'abcdefghij'[digit]);
  const sequence = index => String(index + 1).padStart(2, '0');
  const checkMark = '[확인필요]';
  const textStatus = (...texts) => texts.some(value => value.includes(checkMark)) ? 'check' : 'normal';
  const sceneMeasurement = /^(?:mailBase\.)?scene\.(?:width|height|nodes\.\d+\.(?:x|y|w|h|titleSize|bodySize)|edges\.\d+\.(?:via\.\d+|labelAt)\.[01])$/;
  const sceneStyledMeasurement = /^(?:mailBase\.)?scene\.(?:nodes\.\d+\.graphic\.(?:(strokeWidth|radius|fontWeight|lineHeight|baseline|head)|((?:start|end)\.[01]))|edges\.\d+\.(weight|head|gap))$/;

  function isSceneMeasurement(field, value) {
    if (sceneMeasurement.test(field)) return true;
    const match = sceneStyledMeasurement.exec(field);
    if (!match) return false;
    const [, graphicKey, endpoint, edgeKey] = match;
    if (graphicKey) return graphicNumbers[graphicKey](value);
    if (endpoint) return normalizedCoordinate(value);
    return edgeNumbers[edgeKey](value);
  }

  function hasPrivate(text) {
    if (!string(text)) return false;
    const normalized = text.normalize('NFKC').replace(/[\u200b-\u200d\ufeff]/g, '');
    return /\x40|[A-Z]\s*[\d][A-Z\d][\d\s-]{6,}|(?:\d[\s().\/+·_-]*){7,}|(?:주민등록번호|외국인등록번호|여권번호|계좌번호|보험번호|면허번호|카드번호|전화번호|연락처)\s*[:：]?\s*[A-Z\d]/i.test(normalized);
  }

  function screenProject(project) {
    const hits = [];
    function scan(value, boardId, field, ancestors, plainPath = true) {
      // Coordinate and typography numbers are measurements. Strings still go through screening.
      if (typeof value === 'number' && plainPath && isSceneMeasurement(field, value)) return;
      if (string(value) || typeof value === 'number') {
        if (hasPrivate(String(value))) hits.push({ boardId, field });
        return;
      }
      if (!value || typeof value !== 'object' || ancestors.has(value)) return;
      ancestors.add(value);
      for (const [key, child] of Object.entries(value)) {
        const safeKey = hasPrivate(key) ? '[필드명]' : key;
        const path = field ? field + '.' + safeKey : safeKey;
        if (safeKey !== key) hits.push({ boardId, field: path });
        scan(child, boardId, path, ancestors, plainPath && key !== '' && !key.includes('.'));
      }
      ancestors.delete(value);
    }
    scan(project?.name, '', 'name', new Set());
    scan(project?.version, '', 'version', new Set());
    scan(project?.activeBoardId, '', 'activeBoardId', new Set());
    scan(project?.printStyle, '', 'printStyle', new Set());
    if (Array.isArray(project?.boards)) project.boards.forEach((board, index) => {
      const boardId = string(board?.id) && !hasPrivate(board.id) ? board.id : 'boards.' + index;
      scan(board, boardId, '', new Set());
    });
    return { ok: hits.length === 0, hits };
  }

  function newEngineDefaults() {
    return {
      matrix: { showAxes: true, xAxis: '실행 용이성', yAxis: '전략적 중요도', quadrants: [], summaryTitle: '', summary: '' },
      compare: { layout: 'rows', leftHeader: '기존 방식', rightHeader: '개선 방향', arrowLabel: '개선 전환', pairs: [] },
      cycle: { mode: 'cycle', centerTitle: '', centerSub: '', arrowDir: 'both', nodes: [] }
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
      mm: 160, dpi: 300, face: 'reportPair', palette: 'cobalt', scaleMode: 'normal', showChecks: true,
      ...cardDefaults,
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
  const caption = { title: string, sub: string, status };
  const hierarchyNode = { parent: value => value === null || id(value), label: string, desc: string, w: positive, font: positive, tone: oneOf(tones), offset: offsets };
  const hierarchyEdge = { from: id, to: id, label: string, fromPort: oneOf(ports), toPort: oneOf(ports), dash: oneOf(patterns), arrow: oneOf(['end', 'both', 'none']) };
  const processFields = {
    cols: oneOf([2, 3, 4, 6]), steps: items({ code: string, title: string, items: strings, badge: string, status }),
    feedback: value => fields(value, { enabled: boolean, fromIndex: nonnegative, toIndex: nonnegative, label: string }),
    pillarsTitle: string, pillars: items({ title: string, metric: string, desc: string, status })
  };
  const newEngineFields = {
    matrix: {
      showAxes: boolean, xAxis: string, yAxis: string, summaryTitle: string, summary: string,
      quadrants: items({ code: string, title: string, items: strings, tone: oneOf(tones.slice(1)), status })
    },
    compare: {
      layout: oneOf(['rows', 'columns']), leftHeader: string, rightHeader: string, arrowLabel: string,
      pairs: items({ category: string, leftTitle: string, leftDesc: string, rightTitle: string, rightDesc: string, badge: string, status })
    },
    cycle: {
      mode: oneOf(['cycle', 'hub']), centerTitle: string, centerSub: string, arrowDir: oneOf(['out', 'both', 'in']),
      nodes: items({ code: string, title: string, desc: string, status })
    }
  };
  const bentoFields = {
    skin: oneOf(['cards', 'editorial']), cols: oneOf([2, 3]),
    groups: items({ title: string, mono: string, span: oneOf([1, 2]), tone: oneOf(tones.slice(1)), items: items({ text: string, sub: string, status }) })
  };
  const hybridFields = {
    arrangement: oneOf(['stack', 'side']), diagramTitle: string, diagramNodes: items(caption), tableTitle: string,
    columns: items({ label: string, align: oneOf(['left', 'center', 'right']), widthWeight: positive }, 'key'),
    rows: items({ group: string, cells: strings, status })
  };
  const kpiFields = {
    pillarsTitle: string, pillars: items(caption), leftTitle: string, leftSteps: items(caption),
    leftNotes: items({ text: string, status: oneOf(['check']) }), rightTitle: string,
    rightBlocks: items({ title: string, lines: strings, status }), kpiTitle: string,
    kpis: items({ label: string, value: string, status })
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

  const iconKey = value => string(value) && /^[a-z][a-z0-9-]{0,31}:[a-z0-9-]{1,100}$/.test(value);
  const sceneStyles = ['card', 'plain', 'band', 'outline', 'metric', 'frame'];
  const sceneTones = ['blue', 'teal', 'navy', 'light', 'amber', 'ink'];
  const scenePorts = ['auto', ...ports];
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
    lineHeight: range(10, 100), baseline: range(0, 100), head: range(0, 40)
  };
  const edgeNumbers = { weight: range(.25, 16), head: graphicNumbers.head, gap: range(0, 40) };
  const graphicDefaults = {
    text: { fill: '#162F36', fontWeight: 400, lineHeight: 24, baseline: 20 },
    rect: { fill: '#176255', radius: 0 },
    ellipse: { fill: '#176255' },
    line: { fill: 'none', stroke: '#176255', start: [0, .5], end: [1, .5], head: 0 }
  };
  const graphicFields = {
    ...graphicNumbers, fill: graphicColor, stroke: graphicColor, start: normalizedPair, end: normalizedPair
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
    if (!fields(scene, {
      width: value => value === 600, height: value => within(value, 80, 1800),
      nodes: value => Array.isArray(value) && value.length <= 180,
      edges: value => Array.isArray(value) && value.length <= 350
    }) || !optionalFields(scene, { enabled: boolean, icon: iconKey })) return false;

    const point = value => offsetPair(value) && within(value[0], 0, 600) && within(value[1], 0, scene.height);
    const sizes = {
      x: value => within(value, 0, 599), y: value => within(value, 0, scene.height - 1),
      w: value => within(value, 1, 600), h: value => within(value, 1, scene.height)
    };
    const props = {
      title: text(500), body: text(5000), number: text(12), icon: iconKey,
      style: oneOf(sceneStyles), tone: oneOf(sceneTones), mark: oneOf(['inline', 'watermark', 'both']),
      titleSize: value => within(value, 15.9, 40), bodySize: value => within(value, 15.9, 40),
      align: oneOf(['left', 'center', 'right']), graphic: validateGraphic
    };
    const links = {
      fromPort: oneOf(scenePorts), toPort: oneOf(scenePorts),
      style: oneOf(['solid', 'dashed', 'both', 'line']), tone: oneOf(sceneTones), label: text(160),
      via: value => Array.isArray(value) && value.length <= 12 && listOf(value, point),
      labelAt: value => value === null || point(value), ...edgeNumbers, color: hexColor, halo: boolean
    };
    return items(sizes)(scene.nodes) && items({ from: id, to: id })(scene.edges) &&
      scene.nodes.every(node => node.x + node.w <= 600 && node.y + node.h <= scene.height && optionalFields(node, props)) &&
      scene.edges.every(edge => optionalFields(edge, links)) && validLinks(scene.nodes, scene.edges);
  }

  function normalizeScene(scene) {
    scene.enabled ??= true;
    scene.nodes = scene.nodes.map(node => ({
      ...sceneNodeSettings, ...node,
      ...(node.graphic ? { graphic: { ...createGraphic(node.graphic.kind), ...node.graphic } } : {})
    }));
    scene.edges = scene.edges.map(edge => ({ ...sceneEdgeSettings, via: [], labelAt: null, ...edge }));
  }

  function validBoard(board, snapshot = false) {
    if (!fields(board, {
      id, kicker: string, title: named, revision: value => integer(value, 1, 9999),
      brief: value => (snapshot && value === undefined) || string(value),
      kind: value => string(value) && own(BOARD_KINDS, value), ...printFields, showChecks: boolean,
      process: value => fields(value, processFields), bento: value => fields(value, bentoFields),
      hybrid: value => fields(value, hybridFields), kpi: value => fields(value, kpiFields),
      hierarchy: value => fields(value, {
        direction: oneOf(['right', 'down', 'pyramid']),
        nodes: items(hierarchyNode), edges: items(hierarchyEdge)
      })
    })) return false;
    for (const [kind, checks] of Object.entries(newEngineFields)) {
      if ((board.kind === kind || own(board, kind)) && !fields(board[kind], checks)) return false;
    }
    if (!optionalFields(board, {
      ...cardFields, scaleMode: oneOf(['normal', 'compact']), scene: validateScene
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
    if (normalized.scene) normalizeScene(normalized.scene);
    return normalized;
  }

  function withoutMail(board) {
    const { brief, mailBase, mailDraft, ...snapshot } = board;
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

  function boardFromLegacy(drawing) {
    const { mailBase, mailDraft, ...source } = drawing;
    const board = createEmptyBoard(source.layout === 'bento' ? 'bento' : 'hierarchy', source.title);
    Object.assign(board, {
      brief: source.brief, mm: Math.max(60, source.mm), dpi: source.dpi, revision: source.revision,
      face: own(FACES, source.face) ? source.face : 'reportPair',
      legacyV4: source, mailDraft: mailDraft || null
    });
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
      const prior = boardFromLegacy(mailBase);
      prior.id = board.id;
      board.mailBase = withoutMail(prior);
    }
    return board;
  }

  function importV4Drawing(raw) {
    const drawing = readV4(raw);
    return drawing ? boardFromLegacy(drawing) : null;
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
      const label = joinText(n.label, n.desc, old?.label);
      return legacyNode(n.id, n.parent, label, {
        ...(old || {}), id: n.id, parent: n.parent,
        label: named(label) ? label : checkMark,
        w: clamp(Math.round(n.w), 100, 1200), font: evenFont(n.font),
        tone: initial?.tone === n.tone ? old.tone : exportTone(n.tone),
        offset: { right: exportOffset(n.offset.right), down: exportOffset(n.offset.down) }
      });
    });
    const edges = board.hierarchy.edges.map(edge => {
      const { dash, arrow, ...base } = edge;
      const old = oldEdges.get(edge.id);
      const style = old?.style || lineDefaults(true);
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
      const { leftHeader, rightHeader, arrowLabel, pairs } = board.compare;
      const left = section(leftHeader || '기존', pairs.map(pair => lines(pair.category, pair.leftTitle, pair.leftDesc)));
      const right = section(rightHeader || '개선', pairs.map(pair => lines(pair.category, pair.rightTitle, pair.rightDesc, pair.badge)));
      left.forEach((from, index) => edges.push({
        from, to: right[index], label: arrowLabel, fromPort: 'e', toPort: 'w',
        style: { ...lineDefaults(true), dash: 'solid' }
      }));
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
    } else {
      board.kpi.pillars = top.map(entry => ({ id: label(entry, 'k'), title: entry.text, sub: summary(entry).join('\n'), status: statusesFor(entry) }));
    }
    return board;
  }

  function summarizeItems(before, after, label, changes, key = 'id') {
    const previous = byId(before, key);
    const current = byId(after, key);
    const added = after.filter(item => !previous.has(item[key])).length;
    const removed = before.filter(item => !current.has(item[key])).length;
    const changed = after.filter(item => previous.has(item[key]) && JSON.stringify(previous.get(item[key])) !== JSON.stringify(item)).length;
    const shared = array => array.filter(item => previous.has(item[key]) && current.has(item[key])).map(item => item[key]).join(',');
    if (added) changes.push(label + ' ' + added + '개를 추가했습니다.');
    if (removed) changes.push(label + ' ' + removed + '개를 삭제했습니다.');
    if (changed) changes.push(label + ' ' + changed + '개의 내용 또는 표시를 수정했습니다.');
    if (shared(before) !== shared(after)) changes.push(label + '의 순서를 조정했습니다.');
  }

  function diffBoards(oldBoard, newBoard) {
    if (!oldBoard || !newBoard) return [];
    const changes = [];
    const short = value => hasPrivate(value) ? '[문구 확인 필요]' : value.replace(/\s+/g, ' ').trim().slice(0, 42);
    if (oldBoard.title !== newBoard.title) changes.push('그림 제목을 ‘' + short(oldBoard.title) + '’에서 ‘' + short(newBoard.title) + '’으로 수정했습니다.');
    if (oldBoard.kicker !== newBoard.kicker) changes.push('도식 표기를 수정했습니다.');
    if (oldBoard.kind !== newBoard.kind) changes.push('도식 유형을 ' + BOARD_KINDS[newBoard.kind] + ' 형식으로 변경했습니다.');
    if (oldBoard.face !== newBoard.face) changes.push('기본 글꼴을 변경했습니다.');
    if (oldBoard.palette !== newBoard.palette) changes.push('색상 구성을 변경했습니다.');
    if ((oldBoard.scaleMode ?? 'normal') !== (newBoard.scaleMode ?? 'normal')) {
      changes.push('가독성 모드를 ' + (newBoard.scaleMode === 'compact' ? '축소 고가독성' : '기본') + '으로 변경했습니다.');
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
    const listings = {
      process: { steps: '절차 단계', pillars: '업무 원칙' },
      matrix: { quadrants: '매트릭스 구획' },
      compare: { pairs: '비교 항목' },
      cycle: { nodes: '순환 항목' },
      bento: { groups: '카드 묶음' },
      hybrid: { diagramNodes: '관계도 항목', columns: '표 열', rows: '표 행' },
      hierarchy: { nodes: '위계 항목', edges: '연결선' },
      kpi: { pillars: '추진 영역', leftSteps: '점검 단계', leftNotes: '확인 항목', rightBlocks: '점검 항목', kpis: '성과 지표' }
    };
    const defaults = newEngineDefaults();
    for (const [kind, lists] of Object.entries(listings)) {
      const before = oldBoard[kind] ?? defaults[kind];
      const after = newBoard[kind] ?? defaults[kind];
      for (const [key, description] of Object.entries(lists)) {
        summarizeItems(before[key], after[key], description, changes, key === 'columns' ? 'key' : 'id');
      }
      const settings = Object.keys(after).filter(key => !own(lists, key));
      if (settings.some(key => JSON.stringify(before[key]) !== JSON.stringify(after[key]))) {
        changes.push(BOARD_KINDS[kind] + '의 배치, 구획 제목 또는 연결 설정을 수정했습니다.');
      }
    }
    return changes;
  }

  function buildRevisionMail(board) {
    const changes = diffBoards(board.mailBase, board);
    if (board.mailDraft && (board.mailDraft.subject || board.mailDraft.body) &&
        ![board.mailDraft.subject, board.mailDraft.body].some(hasPrivate)) {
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
    const original = board[board.kind];
    const variants = {
      process: ['cols', 6, 3, '1줄 6칸', '2줄 3칸 인쇄 권장'],
      matrix: ['showAxes', true, false, '축 표시', '구획 강조'],
      compare: ['layout', 'rows', 'columns', '항목별 비교', '열별 비교'],
      cycle: ['mode', 'cycle', 'hub', '단계 순환', '중심 허브'],
      bento: ['skin', 'cards', 'editorial', '카드형', '에디토리얼 라인'],
      hybrid: ['arrangement', 'stack', 'side', '상하 병치', '좌우 병치'],
      hierarchy: ['direction', original.direction === 'pyramid' ? 'pyramid' : 'right', 'down',
        original.direction === 'pyramid' ? '피라미드' : '가로 위계', '세로 위계']
    };
    if (board.kind === 'kpi') {
      boardA.palette = 'navy';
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

  const performance = sampleBoard('b6', 'kpi', '핵심 성과 지표판');
  const captions = (prefix, entries) => entries.map(([title, sub], index) => ({
    id: prefix + (index + 1), title, sub, status: 'normal'
  }));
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

  const structure = sampleBoard('b7', 'hierarchy', '부서·업무 위계 체계');
  structure.palette = 'forest';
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

  const shortPlan = sampleBoard('b8', 'process', '업무 처리 절차');
  shortPlan.process.cols = 4;
  shortPlan.process.steps = [
    ['접수', '요건 확인'], ['검토', '기준 적용'], ['처리', '결과 작성'], ['완료', '결과 공유']
  ].map(([title, detail], index) => ({
    id: 's' + (index + 1), code: sequence(index), title, items: [detail], badge: '', status: 'normal'
  }));

  const quadrants = entries => entries.map(([code, title, items], index) => ({
    id: 'q' + (index + 1), code, title, items, tone: ['navy', 'blue', 'mint', 'white'][index], status: 'normal'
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
  const priority = sampleBoard('b9', 'matrix', '과제 우선순위');
  Object.assign(priority.matrix, {
    quadrants: quadrants([
      ['02', '계획 수립', ['자원 배정']],
      ['01', '즉시 실행', ['담당 지정']],
      ['04', '보류', ['여건 점검']],
      ['03', '단계 추진', ['일정 조정']]
    ]),
    summaryTitle: '실행 순서', summary: '즉시 과제부터 착수'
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
  const mapping = sampleBoard('ba', 'compare', '과제별 담당 부서');
  Object.assign(mapping.compare, {
    leftHeader: '추진 과제', rightHeader: '담당 부서', arrowLabel: '업무 배정',
    pairs: comparisons([
      ['준비', '목표 수립', '범위 검토', '기획팀', '일정 확정', '주관'],
      ['운영', '실적 집계', '자료 취합', '운영팀', '진척 점검'],
      ['지원', '자원 조정', '요청 확인', '지원팀', '배정 관리']
    ])
  });

  const cycleNodes = entries => entries.map(([code, title, desc], index) => ({
    id: 'n' + (index + 1), code, title, desc, status: 'normal'
  }));
  const pdca = sampleBoard('b4', 'cycle', 'PDCA 개선 순환');
  Object.assign(pdca.cycle, {
    centerTitle: '지속 개선', centerSub: '결과를 계획에 반영',
    nodes: cycleNodes([['P', '계획', '목표 설정'], ['D', '실행', '과제 수행'], ['C', '점검', '성과 확인'], ['A', '개선', '후속 반영']])
  });
  const network = sampleBoard('bb', 'cycle', '협력 네트워크');
  Object.assign(network.cycle, {
    mode: 'hub', centerTitle: '사업 조정', centerSub: '계획 공유 · 자원 배분',
    nodes: cycleNodes([
      ['01', '기획', '일정 조율'], ['02', '운영', '현장 관리'], ['03', '지원', '자원 배정'],
      ['04', '점검', '성과 확인'], ['05', '자문', '기준 검토'], ['06', '협력', '의견 공유']
    ])
  });

  const pyramid = sampleBoard('bc', 'hierarchy', '비전과 실행 체계');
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

  const sideResults = clone(results);
  sideResults.hybrid.arrangement = 'side';

  const editorial = sampleBoard('bd', 'bento', '사업 계획 요약');
  editorial.bento.skin = 'editorial';
  editorial.bento.groups = [
    ['목표', '사업 범위', '대상 확정'],
    ['일정', '추진 단계', '분기별 점검'],
    ['자원', '담당 배정', '역할 공유'],
    ['성과', '결과 정리', '개선 반영']
  ].map(([title, text, sub], index) => ({
    id: 'g' + (index + 1), title, mono: sequence(index), span: 1, tone: 'blue',
    items: [{ id: 'i1', text, sub, status: 'normal' }]
  }));

  const DIAGRAM_TEMPLATES = [
    ['tpl-process-6', '6단계 추진 절차', '절차도', '두 줄에 단계와 결과 환류 배치', workPlan],
    ['tpl-process-4', '4단계 업무 처리', '절차도', '업무 흐름을 한 줄로 요약', shortPlan],
    ['tpl-matrix-swot', 'SWOT 전략 분석', '매트릭스', '네 가지 요인에서 전략 방향 도출', strategy],
    ['tpl-matrix-priority', '과제 우선순위', '매트릭스', '중요도와 실행 용이성 기준', priority],
    ['tpl-compare-as-is', '업무 방식 개선', '비교', '기존 방식과 개선안 비교', improvement],
    ['tpl-compare-mapping', '과제별 담당 부서', '비교', '추진 과제와 담당 부서 연결', mapping],
    ['tpl-cycle-pdca', 'PDCA 개선 순환', '순환·허브', '계획부터 개선까지 네 단계', pdca],
    ['tpl-cycle-hub', '협력 네트워크', '순환·허브', '중앙 조정과 협력 역할 연결', network],
    ['tpl-hierarchy-pyramid', '비전과 실행 체계', '위계', '비전부터 점검까지 다섯 층', pyramid],
    ['tpl-hierarchy-tree', '부서·업무 위계', '위계', '업무 분담과 결과 환류 표시', structure],
    ['tpl-hybrid-side', '흐름도와 실적표', '도식·표', '업무 흐름과 실적표 좌우 배치', sideResults],
    ['tpl-kpi-board', '핵심 성과 지표판', '성과판', '추진 영역과 대표 지표 요약', performance],
    ['tpl-bento-editorial', '사업 계획 요약', '벤토', '주제별 핵심 내용을 카드로 구성', editorial]
  ].map(([id, name, category, desc, board]) => ({ id, name, category, desc, board: clone(board) }));

  const INITIAL_PROJECT = { version: 5, name: 'diff.plate 도식 예시', activeBoardId: workPlan.id,
    boards: [workPlan, strategy, improvement, pdca, results] };

  Object.assign(Core, {
    FACES, PALETTES, BOARD_KINDS, INITIAL_PROJECT, DIAGRAM_TEMPLATES, hasPrivate, screenProject, clone, createEmptyBoard, withoutMail,
    createScene, createSceneNode, createGraphic, isSceneFrame, validateScene,
    validateProject, isV4Drawing: raw => readV4(raw) !== null, importV4Drawing, exportBoardToV4,
    parseOutlineToBoard, diffBoards, buildRevisionMail, getVariantComparison, getValueAtPath, setValueAtPath
  });
})(typeof globalThis !== 'undefined' ? globalThis : window);
