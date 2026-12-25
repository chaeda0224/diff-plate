(function (root) {
  'use strict';
  const C = root.DiffPlateCore;
  const Storage = root.DiffPlateStorage;
  const mount = document.getElementById('diff-plate');
  if (!C || !mount) return;

  const WORDMARK_LIGHT = `<!-- __DIFF_PLATE_WORDMARK_LIGHT__ -->`;
  const WORDMARK_DARK = `<!-- __DIFF_PLATE_WORDMARK_DARK__ -->`;
  const AUTH_SESSION_KEY = 'diff-plate-auth-session';
  const AUTH_SALT = 'diff.plate:gate:v1:';
  const AUTH_TOKEN = 'hpmakgokmlecmgekbenmemmcgibgamjjdeicbaihgmhohoogcfocjnnfpbjkhack';

  function sha256Letters(text) {
    const primes = [];
    for (let n = 2; primes.length < 64; n++) {
      let ok = true;
      for (let d = 2; d * d <= n; d++) { if (n % d === 0) { ok = false; break; } }
      if (ok) primes.push(n);
    }
    const frac32 = v => Math.floor((v - Math.floor(v)) * Math.pow(2, 32)) >>> 0;
    const h = primes.slice(0, 8).map(p => frac32(Math.sqrt(p)));
    const k = primes.map(p => frac32(Math.cbrt(p)));
    const bytes = Array.from(new TextEncoder().encode(text));
    const bitLen = bytes.length * 8;
    bytes.push(128);
    while (bytes.length % 64 !== 56) bytes.push(0);
    const hi = Math.floor(bitLen / Math.pow(2, 32)) >>> 0;
    const lo = bitLen >>> 0;
    for (let i = 24; i >= 0; i -= 8) bytes.push((hi >>> i) & 255);
    for (let i = 24; i >= 0; i -= 8) bytes.push((lo >>> i) & 255);
    const rotr = (v, n) => (v >>> n) | (v << (32 - n));
    const w = new Uint32Array(64);
    for (let offset = 0; offset < bytes.length; offset += 64) {
      for (let i = 0; i < 16; i++) {
        const j = offset + i * 4;
        w[i] = ((bytes[j] << 24) | (bytes[j + 1] << 16) | (bytes[j + 2] << 8) | bytes[j + 3]) >>> 0;
      }
      for (let i = 16; i < 64; i++) {
        const s0 = rotr(w[i - 15], 7) ^ rotr(w[i - 15], 18) ^ (w[i - 15] >>> 3);
        const s1 = rotr(w[i - 2], 17) ^ rotr(w[i - 2], 19) ^ (w[i - 2] >>> 10);
        w[i] = (w[i - 16] + s0 + w[i - 7] + s1) >>> 0;
      }
      let [a, b, c, d, e, f, g, x] = h;
      for (let i = 0; i < 64; i++) {
        const s1 = rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25);
        const ch = (e & f) ^ (~e & g);
        const t1 = (x + s1 + ch + k[i] + w[i]) >>> 0;
        const s0 = rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22);
        const maj = (a & b) ^ (a & c) ^ (b & c);
        const t2 = (s0 + maj) >>> 0;
        x = g; g = f; f = e; e = (d + t1) >>> 0;
        d = c; c = b; b = a; a = (t1 + t2) >>> 0;
      }
      h[0] = (h[0] + a) >>> 0; h[1] = (h[1] + b) >>> 0; h[2] = (h[2] + c) >>> 0; h[3] = (h[3] + d) >>> 0;
      h[4] = (h[4] + e) >>> 0; h[5] = (h[5] + f) >>> 0; h[6] = (h[6] + g) >>> 0; h[7] = (h[7] + x) >>> 0;
    }
    const abc = 'abcdefghijklmnop';
    let out = '';
    for (const word of h) {
      for (let i = 28; i >= 0; i -= 4) out += abc[(word >>> i) & 15];
    }
    return out;
  }

  const themeKey = 'diff-plate-theme';
  let theme = 'dark';
  try { theme = localStorage.getItem(themeKey) === 'light' ? 'light' : 'dark'; } catch (_) {}

  const esc = v => String(v == null ? '' : v).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const uid = prefix => prefix + Math.random().toString(36).slice(2, 10).replace(/\d/g, d => 'abcdefghij'[d]);
  const copy = value => C.clone(value);
  const clamp = (v, min, max) => Math.max(min, Math.min(max, v));
  const round2 = v => Math.round(v * 100) / 100;
  const $ = id => document.getElementById(id);
  const get = (obj, path) => C.getValueAtPath(obj, path);
  const set = (obj, path, value) => C.setValueAtPath(obj, path, value);

  const kinds = C.BOARD_KINDS;
  const statuses = { normal: '일반', highlight: '강조', check: '확인 필요' };
  const toneLabels = { navy: '남색', blue: '파랑', mint: '청록', white: '흰색', check: '확인 필요' };
  const cardTypography = {
    cardPadding: { balanced: '균형', generous: '넉넉하게' },
    cardLeading: { tight: '촘촘하게', regular: '보통' },
    ragMode: { off: '꺼짐', natural: '자연스럽게', 'near-perfect': '정돈' }
  };
  const sceneStyles = { card: '카드', plain: '텍스트', band: '강조 띠', outline: '윤곽선', metric: '지표', frame: '그룹 프레임' };
  const sceneTones = { blue: '파랑', teal: '청록', navy: '남색', light: '밝은색', amber: '황색', ink: '잉크색' };
  const scenePorts = { auto: '자동', n: '위', e: '오른쪽', s: '아래', w: '왼쪽' };
  const sceneEdgeStyles = { solid: '굵은 화살표', dashed: '파선 화살표', both: '양방향 화살표', line: '화살표 없는 선' };
  const sceneGraphicKinds = { text: '글상자', rect: '사각형', ellipse: '타원', line: '독립 선' };
  const sceneRoleLabels = {
    card: '카드', header: '제목', body: '본문', badge: '배지', metric: '지표',
    arrow: '화살표', connector: '연결', callout: '주석', bg: '배경',
    text: '글', rect: '사각', ellipse: '원', line: '선', rawSvg: '도형',
    plain: '글', band: '띠', outline: '윤곽', frame: '틀',
    flow: '흐름', hierarchy: '위계', feedback: '환류'
  };
  const sceneAlignments = { left: '왼쪽', center: '가운데', right: '오른쪽' };
  const graphicFontWeights = [400, 500, 600, 700, 800];
  const sceneTextLimits = { title: 500, body: 5000, number: 16, label: 160 };

  const reportExamples = C.REPORT_TEMPLATES || [];
  const pilotExamples = [];
  if (C.DID_EDITORIAL_SVG) {
    const didBoard = C.importSvgToBoard(C.DID_EDITORIAL_SVG, 'sample-did-editorial.svg', {
      id: 'sample-did-editorial',
      kicker: '보고서 예시',
      palette: 'pattern-c',
      face: 'paperlogy-freesentation',
      cornerStyle: 'sharp',
      ragMode: 'natural',
      mm: 160,
      dpi: 300,
      protectOriginal: false
    });
    if (didBoard) {
      pilotExamples.push({
        id: 'sample-did-editorial',
        name: '데이터 저널리즘 · 정책효과 분석 모형 (DiD)',
        category: '보고서 예시',
        desc: '이중차분법(DiD) 정책효과 분석 모형 · Pattern C 공공 네이비 · 직각(0px) · Layer SVG Spec v1',
        kind: didBoard.kind,
        tags: ['보고서', '데이터저널리즘', 'DiD', '정책효과', '직각', '레이어'],
        board: didBoard
      });
    }
  }
  if (C.PILOT_LAYER_SVG) {
    const b = C.importSvgToBoard(C.PILOT_LAYER_SVG, 'pilot-layer-diagram.svg');
    if (b) {
      pilotExamples.push({
        id: 'pilot-layer-diagram',
        name: '연구과제 3단계 추진체계 (레이어 SVG)',
        category: '보고서 예시',
        desc: 'Layer SVG Spec v1 합성 파일럿(5레이어·9그룹·동적 화살표)',
        kind: b.kind,
        tags: ['보고서', '레이어', '파일럿', '화살표'],
        board: b
      });
    }
  }
  const allTemplates = [
    ...pilotExamples,
    ...reportExamples.map(t => ({ ...t, category: '보고서 예시', kind: t.board.kind, tags: ['보고서', '조판'] })),
    ...(C.DIAGRAM_TEMPLATES || [])
  ];
  const catalogSummary = C.formatCatalogSummary({
    generalCount: (C.DIAGRAM_TEMPLATES || []).length,
    reportCount: reportExamples.length,
    pilotCount: pilotExamples.length
  });

  function starterProject() {
    const starter = copy(C.INITIAL_PROJECT);
    const examples = reportExamples.map(({ board }) => copy(board));
    if (examples.length) {
      starter.boards.unshift(...examples);
      starter.activeBoardId = examples[0].id;
    }
    starter.boards.forEach(b => {
      if (!Array.isArray(b.revisions) || !b.revisions.length) {
        C.createRevisionSnapshot(b, { rev: 0, label: 'v0-원본', locked: true });
      }
    });
    return starter;
  }

  let project = starterProject();
  let mode = 'structure'; // structure | copy | layout | review
  let activeDrawer = 'structure'; // workspace | structure | copy | catalog | versions | preflight
  let drawerOpen = true;
  let inspectorOpen = true;
  let selected = null;
  let selectedNodes = new Set(); // multi-select node paths in layout mode
  let selectedGroupId = null;
  let editingGroupId = null;
  let collapsedLayerIds = new Set();
  let collapsedGroupIds = new Set();
  let auditFocusIds = new Set();
  let hiddenLayerIds = new Set();
  let lockedLayerIds = new Set();
  let zoom = 1;
  let userCustomZoom = false;
  let activeModal = null; // null | 'bake-confirm' | 'restore-confirm' | 'export-preview' | 'text-to-plate' | 'master-tokens' | 'ai-bridge'
  let masterDraft = null;
  let zipIncludePng = false;
  let zipIncludeManifest = true;
  let aiBridgeTab = 'brief'; // 'brief' | 'patch'
  let aiBriefRequest = '';
  let aiPatchInputText = '';
  let aiPatchPreview = null;
  const catalogThumbCache = new Map();
  const catalogTemplateMap = new Map(allTemplates.map(t => [t.id, t]));
  let catalogObserver = null;
  let catalogScrollCleanup = null;
  let catalogLazyQueue = [];
  let catalogLazyRaf = 0;
  let embedIROnExport = true;
  let svgProfile = 'used-weights'; // 'used-weights' | 'hwpx-lite' | 'full-embed'
  let stageViewMode = 'diagram'; // 'diagram' | 'a4' | 'table-cell'
  let tonerSim = false;
  let ttpInputText = (C.TEXT_TO_PLATE_EXAMPLES && C.TEXT_TO_PLATE_EXAMPLES[0]?.text) || '';
  let ttpDebounceTimer = 0;
  let ttpCachedResult = null;
  let toastMessage = '';
  let toastVariant = 'ok';
  let toastTimer = 0;
  let grayscale = false;
  let a4Preview = false;
  let gridSnap = false;
  let diffView = 'side'; // side | slider | variant
  let diffBaseRevId = '';
  let diffSplit = 50;
  let screeningMode = 'working';
  let catalogFilter = '전체';
  let catalogQuery = '';
  let copyQuery = '';
  let copyReplaceFind = '';
  let copyReplaceWith = '';
  let copyLiveSession = null;
  let copyLiveRaf = 0;
  let fitZoomRaf = 0;
  let layerQuery = '';
  let iconSearch = '';
  let iconTag = '전체';
  let workspaceFiles = [];
  let recentFiles = [];
  let workspaceDirName = '';
  let fileHandle = null;
  let exportMenuOpen = false;
  let protectBanner = false;
  let statusMessage = '';
  let statusWarning = false;
  let undo = [];
  let redo = [];
  let editor = null;
  let drag = null;
  let marquee = null;
  let snapGuides = [];
  let pinch = null;
  let gestureStartZoom = 1;
  let gestureActive = false;
  let editorialFontsState = '';
  let unlocked = false;
  let appBooted = false;

  const board = () => project.boards.find(b => b.id === project.activeBoardId) || project.boards[0];
  const boardIndex = () => Math.max(0, project.boards.findIndex(b => b.id === board().id));
  const sceneMode = b => b.scene?.enabled !== false && Array.isArray(b.scene?.nodes) && Array.isArray(b.scene?.edges);
  const activeScene = () => sceneMode(board()) ? board().scene : null;
  const scenePath = path => /^scene\.(nodes|edges)\.(\d+)(?:\.([a-zA-Z]+|graphic\.[a-zA-Z]+(?:\.[01])?))?$/.exec(path || '');
  const snapshot = () => copy(project);
  const isHex = v => typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v);

  function applyTheme() {
    mount.dataset.theme = theme;
    document.body.dataset.theme = theme;
    try { localStorage.setItem(themeKey, theme); } catch (_) {}
    const btn = $('theme-toggle');
    if (btn) {
      btn.setAttribute('aria-pressed', String(theme === 'dark'));
      btn.textContent = theme === 'dark' ? '라이트' : '다크';
    }
  }

  function status(msg, warn = false) {
    statusMessage = msg || '';
    statusWarning = Boolean(warn);
    const el = $('status');
    if (el) {
      el.textContent = statusMessage;
      el.classList.toggle('error', statusWarning);
    }
  }

  function renderToast() {
    const el = $('wb-toast');
    if (!el) return;
    if (!toastMessage) {
      el.hidden = true;
      el.innerHTML = '';
      return;
    }
    el.hidden = false;
    el.className = 'wb-toast ' + (toastVariant === 'warn' ? 'warn' : 'ok');
    el.innerHTML = `<span class="wb-toast-dot" aria-hidden="true"></span>
      <span class="wb-toast-text">${esc(toastMessage)}</span>
      <button type="button" class="wb-toast-close" data-action="dismiss-toast" aria-label="알림 닫기">×</button>`;
  }

  function showToast(msg, variant = 'ok', duration = 6000) {
    toastMessage = msg || '';
    toastVariant = variant === 'warn' ? 'warn' : 'ok';
    status(toastMessage, toastVariant === 'warn');
    renderToast();
    if (toastTimer) clearTimeout(toastTimer);
    if (toastMessage && duration > 0) {
      toastTimer = setTimeout(() => {
        toastTimer = 0;
        toastMessage = '';
        renderToast();
      }, duration);
    }
  }

  function restoreRoundtripBoard(restoredBoard, sourceFormat, filename) {
    const before = snapshot();
    const cloned = copy(restoredBoard);
    cloned.id = uid('b');
    cloned.sourceMeta = {
      format: sourceFormat === 'png' ? 'png' : 'svg',
      originalName: String(filename || ('roundtrip.' + sourceFormat)),
      importedAt: new Date().toISOString().slice(0, 19) + 'Z',
      protectOriginal: false
    };
    project.boards.push(cloned);
    project.activeBoardId = cloned.id;
    clearSceneSelection();
    protectBanner = false;
    const isScene = sceneMode(cloned);
    mode = isScene ? 'layout' : 'copy';
    activeDrawer = isScene ? 'structure' : 'copy';
    drawerOpen = true;
    remember(before);
    render();
    scheduleFitZoom(true);
    showToast('스마트 라운드트립 복원 완료 · PNG/SVG 파일에서 원본 도식 구조를 100% 복구했습니다.', 'ok', 8000);
    return cloned;
  }

  function persist() {
    if (C.screenProject(project, { mode: 'working' }).ok) {
      Storage?.saveDraft(project);
    }
  }

  function remember(before) {
    if (JSON.stringify(before) !== JSON.stringify(project)) {
      undo.push(before);
      if (undo.length > 80) undo.shift();
      redo = [];
      persist();
    }
  }

  function change(fn) {
    const before = snapshot();
    fn();
    remember(before);
    render();
  }

  function restoreHistory(from, to) {
    if (!from.length) return;
    to.push(snapshot());
    project = from.pop();
    clearSceneSelection();
    persist();
    render();
  }

  function loadEditorialFonts() {
    if (editorialFontsState || typeof C.loadEditorialFonts !== 'function') return;
    editorialFontsState = 'loading';
    Promise.resolve().then(() => C.loadEditorialFonts(graphicFontWeights))
      .then(() => { editorialFontsState = 'ready'; C.clearTextMeasureCache?.(); if (unlocked) renderCanvas(); },
        () => { editorialFontsState = 'failed'; });
  }

  function download(blob, name) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
  }

  function sceneItem(path = selected) {
    const match = scenePath(path);
    if (!match) return null;
    const [, collection, index, key] = match;
    const item = activeScene()?.[collection]?.[Number(index)];
    return item ? { collection, index: Number(index), item, key, path: 'scene.' + collection + '.' + index } : null;
  }

  function sceneName(item, collection) {
    if (collection === 'nodes') {
      const firstLine = item.title?.trim().split(/\r?\n/, 1)[0].trim();
      if (firstLine) return firstLine;
      if (item.graphic) {
        const gLabel = sceneGraphicKinds[item.graphic.kind] || (item.graphic.kind === 'rawSvg' ? '벡터 도형' : '도형');
        if (Number.isFinite(item.w) && Number.isFinite(item.h)) {
          return `${gLabel} (${Math.round(item.w)}×${Math.round(item.h)})`;
        }
        return gLabel;
      }
      return sceneStyles[item.style] || item.id;
    }
    const sc = activeScene();
    const label = id => {
      const grp = sc?.nodes.find(n => n.groupId === id && n.groupLabel);
      if (grp) return grp.groupLabel;
      const node = sc?.nodes.find(n => n.id === id);
      return node ? sceneName(node, 'nodes') : id;
    };
    return (item.label ? item.label + ' · ' : '') + label(item.from) + ' → ' + label(item.to);
  }

  function sceneRoleShort(raw) {
    return sceneRoleLabels[raw] || (raw && !/[A-Za-z]/.test(raw) ? raw : '요소');
  }

  function sceneNodeTooltip(item, fullName) {
    const role = sceneRoleShort(item.role || item.graphic?.kind || item.style);
    const bodyPreview = (item.body || '').trim().replace(/\s+/g, ' ').slice(0, 60);
    const fullText = (item.title || '').trim().replace(/\s+/g, ' ').slice(0, 80);
    const parts = [fullName + ' [' + role + ']'];
    if (fullText && fullText !== fullName) parts.push(fullText);
    if (bodyPreview) parts.push(bodyPreview);
    return parts.join(' · ');
  }

  function groupNodeEntries(sc, groupId) {
    if (!sc || !groupId) return [];
    const list = [];
    sc.nodes.forEach((node, idx) => {
      if (node.groupId === groupId) list.push({ node, idx, path: 'scene.nodes.' + idx });
    });
    return list;
  }

  function groupLabelOf(sc, groupId) {
    const entries = groupNodeEntries(sc, groupId);
    const labeled = entries.find(e => e.node.groupLabel);
    if (labeled) return labeled.node.groupLabel;
    const header = entries.find(e => e.node.role === 'header' && e.node.title?.trim());
    return header ? header.node.title.trim().split(/\r?\n/, 1)[0] : groupId;
  }

  function groupBounds(sc, groupId) {
    const entries = groupNodeEntries(sc, groupId);
    if (!entries.length) return null;
    const minX = Math.min(...entries.map(e => e.node.x));
    const minY = Math.min(...entries.map(e => e.node.y));
    const maxX = Math.max(...entries.map(e => e.node.x + e.node.w));
    const maxY = Math.max(...entries.map(e => e.node.y + e.node.h));
    return { x: minX, y: minY, w: Math.max(1, maxX - minX), h: Math.max(1, maxY - minY), label: groupLabelOf(sc, groupId), count: entries.length };
  }

  function isNodeLocked(sc, node) {
    if (!node) return false;
    if (node.locked || lockedLayerIds.has(node.id)) return true;
    if (node.layerId && Array.isArray(sc?.layers)) {
      const layer = sc.layers.find(l => l.id === node.layerId);
      if (layer?.locked) return true;
    }
    return false;
  }

  function isNodeHidden(sc, node) {
    if (!node) return false;
    if (node.hidden || hiddenLayerIds.has(node.id)) return true;
    if (node.layerId && Array.isArray(sc?.layers)) {
      const layer = sc.layers.find(l => l.id === node.layerId);
      if (layer?.visible === false) return true;
    }
    return false;
  }

  function clearSceneSelection() {
    selected = null;
    selectedNodes.clear();
    selectedGroupId = null;
    editingGroupId = null;
    auditFocusIds.clear();
  }

  function selectGroup(groupId) {
    const sc = activeScene();
    const entries = groupNodeEntries(sc, groupId);
    if (!entries.length) return;
    selectedGroupId = groupId;
    editingGroupId = null;
    selectedNodes = new Set(entries.map(e => e.path));
    const cardEntry = entries.find(e => e.node.role === 'card') || entries[0];
    selected = cardEntry.path;
  }

  function enterGroupEdit(groupId, focusPath) {
    const sc = activeScene();
    const entries = groupNodeEntries(sc, groupId);
    if (!entries.length) return;
    editingGroupId = groupId;
    selectedGroupId = groupId;
    const picked = entries.find(e => e.path === focusPath) ||
      entries.find(e => e.node.graphic?.kind === 'text') ||
      entries[0];
    selected = picked.path;
    selectedNodes = new Set([picked.path]);
  }

  function exitGroupEdit() {
    if (!editingGroupId) return;
    const prevGroup = editingGroupId;
    editingGroupId = null;
    if (prevGroup && groupNodeEntries(activeScene(), prevGroup).length) {
      selectGroup(prevGroup);
    }
  }

  function importSvgCodeAsNewBoard(svgText, filename = 'clipboard-layer.svg') {
    finishEdit(true);
    if (typeof C.extractIRFromSVG === 'function') {
      const ir = C.extractIRFromSVG(svgText);
      if (ir.ok && ir.found && ir.board) {
        const restored = restoreRoundtripBoard(ir.board, 'svg', filename);
        return { ok: true, format: 'svg-ir', board: restored };
      }
    }
    const res = C.ingestDiagramPayload(svgText, { filename, screeningMode });
    if (!res.ok || !res.project) {
      status('SVG 불러오기 실패: ' + (res.error || '유효한 SVG 코드가 아닙니다.'), true);
      return res;
    }
    const imported = copy(res.project.boards[0]);
    imported.id = uid('b');
    const before = snapshot();
    project.boards.push(imported);
    project.activeBoardId = imported.id;
    clearSceneSelection();
    protectBanner = false;
    const hasLayerSpec = Boolean(imported.scene?.layers?.length || imported.scene?.nodes?.some(n => n.groupId));
    mode = hasLayerSpec ? 'layout' : 'copy';
    activeDrawer = hasLayerSpec ? 'structure' : 'copy';
    drawerOpen = true;
    remember(before);
    render();
    scheduleFitZoom(true);
    const st = res.stats || {};
    status(hasLayerSpec
      ? '레이어 SVG를 새 보드로 열었습니다 (레이어 ' + (st.layers || 0) + ' · 그룹 ' + (st.groups || 0) + ' · 연결선 ' + (st.edges || 0) + ').'
      : 'SVG를 새 보드로 열었습니다.');
    return res;
  }

  function optionsHtml(entries, current) {
    return Object.entries(entries).map(([k, v]) =>
      `<option value="${esc(k)}"${String(k) === String(current) ? ' selected' : ''}>${esc(v)}</option>`
    ).join('');
  }

  function selectField(path, label, entries, fallback) {
    return `<label>${esc(label)}<select data-path="${esc(path)}">${optionsHtml(entries, get(board(), path) ?? fallback)}</select></label>`;
  }

  function inputField(path, label, type) {
    const v = get(board(), path);
    if (type === 'lines') {
      return `<label>${esc(label)}<textarea rows="3" data-path="${esc(path)}" data-type="lines">${esc(Array.isArray(v) ? v.join('\n') : '')}</textarea></label>`;
    }
    return `<label>${esc(label)}<input data-path="${esc(path)}" value="${esc(v ?? '')}"${type === 'number' ? ' type="number" step="any"' : ''}></label>`;
  }

  function listRow(path, title, body, showStatus, removable = true) {
    const item = get(board(), path);
    const isSel = selected && (selected === path || selected.startsWith(path + '.'));
    return `<div class="list-row${isSel ? ' selected' : ''}" data-card="${esc(path)}">
      <div class="list-row-head">
        <span class="ellipsis">${esc(title)}</span>
        <span class="row-nowrap">
          <button type="button" data-action="up" data-path="${esc(path)}" title="위로">↑</button>
          <button type="button" data-action="down" data-path="${esc(path)}" title="아래로">↓</button>
          ${removable ? `<button type="button" data-action="remove" data-path="${esc(path)}" title="삭제">×</button>` : ''}
        </span>
      </div>
      ${body}
      ${showStatus && item && 'status' in item ? selectField(path + '.status', '표시 상태', statuses) : ''}
    </div>`;
  }

  function listSection(path, title, fieldDefs, templateKey, showStatus = true) {
    const arr = get(board(), path) || [];
    const rows = arr.map((_, i) => {
      const p = path + '.' + i;
      return listRow(p, title + ' ' + (i + 1), fieldDefs.map(f => inputField(p + '.' + f[0], f[1], f[2])).join(''), showStatus);
    }).join('');
    return `<h3>${esc(title)}</h3>${rows}<button type="button" data-action="add" data-array="${esc(path)}" data-template="${esc(templateKey)}">＋ ${esc(title)} 추가</button>`;
  }

  function extractBoardCopyItems(b) {
    const list = [];
    if (sceneMode(b)) {
      b.scene.nodes.forEach((n, idx) => {
        if (n.graphic && n.graphic.kind !== 'text') return;
        if (n.title !== undefined) {
          const p = 'scene.nodes.' + idx + '.title';
          list.push({ path: p, label: C.formatFieldPathKorean(p, b), text: n.title || '', isLines: false });
        }
        if (!n.graphic && n.body !== undefined) {
          const p = 'scene.nodes.' + idx + '.body';
          list.push({ path: p, label: C.formatFieldPathKorean(p, b), text: n.body || '', isLines: false });
        }
      });
      b.scene.edges.forEach((e, idx) => {
        if (e.label) {
          const p = 'scene.edges.' + idx + '.label';
          list.push({ path: p, label: C.formatFieldPathKorean(p, b), text: e.label, isLines: false });
        }
      });
      return list;
    }
    list.push({ path: 'title', label: C.formatFieldPathKorean('title', b), text: b.title || '', isLines: false });
    if (b.kicker) list.push({ path: 'kicker', label: C.formatFieldPathKorean('kicker', b), text: b.kicker, isLines: false });
    const svg = C.renderBoardSVG(b, { asString: true, editing: true, showChecks: b.showChecks });
    const seen = new Set(['title', 'kicker']);
    for (const m of svg.matchAll(/data-path="([^"]+)"/g)) {
      const path = m[1];
      if (seen.has(path)) continue;
      seen.add(path);
      const val = get(b, path);
      if (typeof val === 'string' || Array.isArray(val)) {
        list.push({
          path,
          label: C.formatFieldPathKorean(path, b),
          text: Array.isArray(val) ? val.join('\n') : val,
          isLines: Array.isArray(val)
        });
      }
    }
    return list;
  }

  function collectIconTags() {
    const counts = new Map();
    for (const icon of Object.values(C.ICONS || {})) {
      for (const tag of icon.tags || []) counts.set(tag, (counts.get(tag) || 0) + 1);
    }
    return ['전체', ...[...counts.entries()].sort((a, b) => b[1] - a[1]).slice(0, 7).map(e => e[0])];
  }

  function renderIconPicker(targetPath, current) {
    const entries = Object.entries(C.ICONS || {});
    if (!entries.length) return '';
    const q = iconSearch.trim().toLowerCase();
    const tags = collectIconTags();
    const filtered = entries.filter(([id, icon]) => {
      if (iconTag !== '전체' && !(icon.tags || []).includes(iconTag)) return false;
      if (!q) return true;
      return id.toLowerCase().includes(q) || (icon.label || '').toLowerCase().includes(q) ||
        (icon.tags || []).some(t => t.toLowerCase().includes(q));
    }).slice(0, 60);
    const grid = filtered.map(([id, icon]) => {
      const svg = C.iconMarkup ? C.iconMarkup(id, 0, 0, 20, '#121c2d') : '';
      return `<button type="button" data-action="pick-icon" data-target-path="${esc(targetPath)}" data-icon-id="${esc(id)}" aria-pressed="${current === id}" title="${esc(icon.label || id)}">${svg}</button>`;
    }).join('');
    return `<div class="icon-picker-box">
      <div class="row-nowrap"><input id="icon-search-input" type="search" placeholder="아이콘 검색 (329종)" value="${esc(iconSearch)}">
        <button type="button" data-action="pick-icon" data-target-path="${esc(targetPath)}" data-icon-id="">없음</button></div>
      <div class="icon-picker-tags">${tags.map(t => `<button type="button" data-action="icon-tag" data-tag="${esc(t)}" aria-pressed="${iconTag === t}">${esc(t)}</button>`).join('')}</div>
      <div class="icon-picker-grid">${grid || '<span class="muted">일치 없음</span>'}</div>
    </div>`;
  }

  function scenePaints(sc) {
    const graphics = sc.nodes.flatMap(({ graphic }) => {
      if (!graphic) return [];
      const defs = C.createGraphic(graphic.kind) || {};
      const keys = graphic.kind === 'line' ? ['stroke'] : ['fill', 'stroke'];
      return keys.map(key => ({ owner: graphic, key, value: graphic[key] ?? defs[key] }));
    });
    const connectors = sc.edges.map(edge => ({ owner: edge, key: 'color', value: edge.color }));
    return [...graphics, ...connectors].filter(({ value }) => isHex(value));
  }

  function renderBoardColorSwatches(sc) {
    const colors = [...new Set(scenePaints(sc).map(({ value }) => value.toLowerCase()))];
    if (!colors.length) return '';
    return `<div class="section"><h3>도식 색상 일괄 치환</h3>
      <div class="scene-board-colors">${colors.map(c =>
        `<input type="color" data-scene-board-color="${c}" value="${c}" title="${c.toUpperCase()} 일괄 변경">`
      ).join('')}</div></div>`;
  }

  function renderWorkspaceDrawer() {
    const b = board();
    const canDir = typeof window.showDirectoryPicker === 'function';
    const wsCards = workspaceFiles.map((item, idx) => `<div class="ws-item">
      <div class="ws-thumb">${item.previewSvg || '<span class="muted">미리보기 없음</span>'}</div>
      <div class="ws-meta">
        <strong class="ellipsis">${esc(item.title)}</strong>
        <p class="ellipsis">${esc(item.path)} · ${esc(item.format)} (${item.boardCount}장)</p>
        <div class="row"><button type="button" data-action="ws-open" data-ws-idx="${idx}">열기</button>
          <button type="button" data-action="ws-append" data-ws-idx="${idx}">보드 추가</button></div>
      </div>
    </div>`).join('');
    const boardRows = project.boards.map((item, idx) => `<li>
      <button type="button" data-action="switch" data-id="${esc(item.id)}" aria-pressed="${item.id === b.id}">
        <span class="ellipsis">${String(idx + 1).padStart(2, '0')}. ${esc(item.title || '제목 없음')}</span>
        <span class="muted num">${item.mm}mm</span>
      </button></li>`).join('');
    const recentRows = recentFiles.length ? `<h3>최근 파일</h3><ul class="board-list">${recentFiles.slice(0, 5).map(r =>
      `<li class="muted" style="padding:3px 2px;font-size:12px;">${esc(r.name)} (${esc(r.format)})</li>`
    ).join('')}</ul>` : '';
    return `<div class="wb-panel-head"><h2>워크스페이스</h2><button type="button" data-action="close-drawer">닫기</button></div>
      <div class="section">
        <div class="row grow">
          <button type="button" class="primary" data-action="open">파일 열기</button>
          <button type="button" data-action="open-folder"${canDir ? '' : ' title="브라우저 폴더 API 미지원 시 다중 파일 선택"'}>폴더 열기</button>
        </div>
        <button type="button" class="ttp-drawer-btn" data-action="open-text-to-plate" style="width:100%;margin-top:6px;">원고 → 도식 3안 자동 생성</button>
        <div class="row grow" style="margin-top:6px;">
          <button type="button" data-action="open-master-tokens">마스터 스타일 · ZIP 납품</button>
          <button type="button" data-action="open-ai-bridge">AI 핑퐁 패치</button>
        </div>
        <p class="muted">JSON(v4, v5), SVG 또는 diff.plate 스마트 PNG 파일을 끌어다 놓거나 ⌘V로 바로 붙여넣으세요.</p>
        ${workspaceDirName ? `<p class="muted">폴더: <strong>${esc(workspaceDirName)}</strong> (${workspaceFiles.length}개)</p>` : ''}
        ${wsCards ? `<div class="ws-grid">${wsCards}</div>` : ''}
      </div>
      <div class="section">
        <h3 style="margin-top:0;">SVG 코드 붙여넣기 · AI 규격</h3>
        <textarea id="svg-paste-input" class="svg-paste-box" rows="3" placeholder="<svg viewBox=&quot;0,0,600,500&quot;>...</svg>"></textarea>
        <div class="row grow" style="margin-top:6px;">
          <button type="button" class="primary" data-action="svg-paste-import">레이어 SVG 열기</button>
          <button type="button" data-action="copy-layer-spec">AI 규격 복사</button>
        </div>
        ${C.PILOT_LAYER_SVG ? `<button type="button" data-action="load-pilot-svg" style="width:100%;margin-top:6px;">합성 파일럿 레이어 예시 열기</button>` : ''}
      </div>
      <div class="section">
        <div class="row-nowrap" style="justify-content:space-between;">
          <h3 style="margin:0;">프로젝트 보드 (${project.boards.length})</h3>
          <button type="button" data-action="create-empty-quick">＋ 새 보드</button>
        </div>
        <ul class="board-list">${boardRows}</ul>
        <div class="row grow">
          <button type="button" data-action="duplicate">복제</button>
          <button type="button" data-action="delete">삭제</button>
          <button type="button" data-action="reset">초기화</button>
        </div>
      </div>
      <div class="section">
        <details>
          <summary style="cursor:pointer;font-weight:600;font-size:13px;">빠른 텍스트 초안 생성</summary>
          <label>내용 (들여쓰기, 화살표, 마크다운 표)<textarea id="quick-draft-text" rows="4" placeholder="준비 → 검토 → 실행"></textarea></label>
          <label>제목<input id="quick-draft-title" placeholder="새 도식"></label>
          <label>유형<select id="quick-draft-kind">${optionsHtml(kinds, b.kind)}</select></label>
          <div class="row grow" style="margin-top:6px;">
            <button type="button" data-action="quick-draft-replace">덮어쓰기</button>
            <button type="button" class="primary" data-action="quick-draft-new">새 보드</button>
          </div>
        </details>
      </div>
      ${recentRows}`;
  }

  // Use the catalog as a field allowlist and as the shape for new rows.
  // Only the active variant is shown. Empty lists retain an add button.
  function editorialModel(b) {
    return C.DIAGRAM_TEMPLATES.find(t => t.kind === b.kind &&
      (b.kind !== 'sankey' || t.board.sankey.mode === (b.sankey.mode || 'full'))).board;
  }

  function renderEditorialForm(b) {
    const model = editorialModel(b);
    const standalone = b.kind === 'sankey' && b.sankey.mode === 'standalone';
    const fieldName = path => C.formatFieldPathKorean(path, b);
    function controls(path, sample) {
      const value = get(b, path);
      const label = fieldName(path);
      if (Array.isArray(sample)) {
        if (path.endsWith('.lines') || path.endsWith('.detailLines')) return inputField(path, label, 'lines');
        if (!sample.length || !Array.isArray(value)) return '';
        if (typeof sample[0] !== 'object') {
          return value.map((_, i) => controls(path + '.' + i, sample[0])).join('');
        }
        const bounds = C.STRUCTURE_LIMITS[path] || (C.STRUCTURE_KINDS.includes(b.kind) ? [sample.length, sample.length] : [0, Infinity]);
        const rows = value.map((_, i) => {
          const row = path + '.' + i;
          return listRow(row, fieldName(row), controls(row, sample[0]), false, value.length > bounds[0]);
        }).join('');
        return '<h3>' + esc(label) + '</h3>' + rows +
          (value.length < bounds[1] ? '<button type="button" data-action="add" data-array="' + esc(path) + '" data-template="editorial">＋ ' + esc(label) + ' 추가</button>' : '');
      }
      if (sample && typeof sample === 'object') {
        if (!value) return '';
        return Object.entries(sample).map(([key, child]) => {
          if (key === 'mode' || (standalone && path === 'sankey' && !['spectrumTitle', 'spectrumSub', 'spectrumItems', 'standalone', 'footnote'].includes(key))) return '';
          return controls(path + '.' + key, child);
        }).join('');
      }
      if (path.endsWith('.tone')) return selectField(path, label, b.kind === 'mirror' ? { blue: '파랑', navy: '남색', mint: '청록' } : toneLabels);
      if (path.startsWith('crossmatrix.rows.') && path.includes('.cells.')) {
        return selectField(path, label, b.crossmatrix.legend.map((caption, level) => level + ' · ' + caption));
      }
      if (typeof sample === 'boolean') {
        return '<label class="check-line"><input type="checkbox" data-path="' + esc(path) + '" ' +
          (value ?? sample ? 'checked' : '') + '> ' + esc(label) + '</label>';
      }
      return inputField(path, label, typeof sample === 'number' ? 'number' : 'text');
    }
    return controls(b.kind, model[b.kind]);
  }

  function renderEngineForm(b) {
    if (C.EDITORIAL_ENGINE_KINDS.includes(b.kind)) return renderEditorialForm(b);
    let s = '';
    if (b.kind === 'process') {
      s += selectField('process.cols', '열 수', { 2: '2열', 3: '3열', 4: '4열', 6: '6열' });
      s += `<label class="check-line"><input type="checkbox" data-path="process.feedback.enabled" ${b.process.feedback.enabled ? 'checked' : ''}> 환류 화살표 표시</label>`;
      s += inputField('process.feedback.label', '환류 문구');
      s += `<div class="field-grid">${inputField('process.feedback.fromIndex', '시작 순번', 'number')}${inputField('process.feedback.toIndex', '끝 순번', 'number')}</div>`;
      s += listSection('process.steps', '단계', [['code', '번호'], ['title', '제목'], ['items', '세부 항목', 'lines'], ['duration', '기간'], ['owner', '담당'], ['badge', '배지']], 'step');
      s += inputField('process.pillarsTitle', '원칙 제목') + listSection('process.pillars', '원칙', [['title', '제목'], ['metric', '수치'], ['desc', '설명']], 'pillar');
    } else if (b.kind === 'matrix') {
      s += selectField('matrix.mode', '표시 방식', { grid: '격자 카드', scatter: '포지셔닝 산점도' }, 'grid');
      s += selectField('matrix.gridCols', '열 수', { 2: '2열', 3: '3열' }, 2);
      s += `<label class="check-line"><input type="checkbox" data-path="matrix.showAxes" ${b.matrix.showAxes ? 'checked' : ''}> 축 화살표 표시</label>`;
      s += `<div class="field-grid">${inputField('matrix.xAxis', '가로축')}${inputField('matrix.yAxis', '세로축')}</div>`;
      (b.matrix.quadrants || []).forEach((_, i) => {
        const p = 'matrix.quadrants.' + i;
        s += listRow(p, '구획 ' + (i + 1), inputField(p + '.code', '표식') + inputField(p + '.title', '제목') + inputField(p + '.items', '항목', 'lines') + selectField(p + '.tone', '색상', toneLabels), true);
      });
      s += `<button type="button" data-action="add" data-array="matrix.quadrants" data-template="quadrant">＋ 구획 추가</button>`;
      s += inputField('matrix.summaryTitle', '요약 제목') + inputField('matrix.summary', '요약');
    } else if (b.kind === 'compare') {
      s += selectField('compare.layout', '배치', { rows: '행별 화살표 대조', columns: '2단 블록', multi: '다중 대안(3열)' });
      s += `<div class="field-grid">${inputField('compare.leftHeader', '왼쪽 머리말')}${inputField('compare.rightHeader', '오른쪽 머리말')}</div>`;
      s += inputField('compare.arrowLabel', '화살표 문구');
      s += listSection('compare.pairs', '비교 항목', [['category', '분류'], ['leftTitle', '왼쪽 제목'], ['leftDesc', '왼쪽 설명'], ['rightTitle', '오른쪽 제목'], ['rightDesc', '오른쪽 설명'], ['badge', '배지']], 'pair');
    } else if (b.kind === 'cycle') {
      s += selectField('cycle.mode', '방식', { cycle: '순환형', hub: '허브 방사형', concentric: '동심원 계층', venn: '벤 교집합' });
      s += inputField('cycle.centerTitle', '중앙 제목') + inputField('cycle.centerSub', '중앙 설명');
      s += selectField('cycle.arrowDir', '화살표 방향', { both: '양방향', out: '허브→주변', in: '주변→허브' });
      s += listSection('cycle.nodes', '노드', [['code', '표식'], ['title', '제목'], ['desc', '설명']], 'cycleNode');
    } else if (b.kind === 'hierarchy') {
      s += selectField('hierarchy.direction', '방향', { right: '가로 위계', down: '세로 트리', pyramid: '피라미드', funnel: '깔때기' });
      (b.hierarchy.nodes || []).forEach((n, i) => {
        const p = 'hierarchy.nodes.' + i;
        const parents = { '': '최상위' };
        b.hierarchy.nodes.filter(x => x.id !== n.id).forEach(x => { parents[x.id] = x.label; });
        s += listRow(p, '노드 ' + (i + 1), inputField(p + '.label', '제목') + inputField(p + '.desc', '설명') + inputField(p + '.metric', '수치(깔때기)') + selectField(p + '.parent', '상위 노드', parents) + selectField(p + '.tone', '색상', { auto: '자동', ...toneLabels }), false);
      });
      s += `<button type="button" data-action="add" data-array="hierarchy.nodes" data-template="node">＋ 노드 추가</button>`;
      s += '<h3>추가 연결선</h3>';
      const nodeMap = Object.fromEntries((b.hierarchy.nodes || []).map(n => [n.id, n.label]));
      (b.hierarchy.edges || []).forEach((_, i) => {
        const p = 'hierarchy.edges.' + i;
        s += listRow(p, '연결선 ' + (i + 1), selectField(p + '.from', '시작', nodeMap) + selectField(p + '.to', '끝', nodeMap) + inputField(p + '.label', '문구') + selectField(p + '.dash', '선 모양', { solid: '실선', dash: '파선', dot: '점선' }), false);
      });
      s += `<button type="button" data-action="add" data-array="hierarchy.edges" data-template="edge">＋ 연결선 추가</button>`;
    } else if (b.kind === 'hybrid') {
      s += selectField('hybrid.arrangement', '배치', { stack: '상하', side: '좌우' });
      s += inputField('hybrid.diagramTitle', '도식 제목') + listSection('hybrid.diagramNodes', '도식 노드', [['title', '제목'], ['sub', '설명']], 'diagramNode');
      s += inputField('hybrid.tableTitle', '표 제목') + listSection('hybrid.columns', '표 열', [['label', '열 이름']], 'column', false);
      s += '<h3>표 행</h3>';
      (b.hybrid.rows || []).forEach((_, i) => {
        const p = 'hybrid.rows.' + i;
        s += listRow(p, '행 ' + (i + 1), inputField(p + '.group', '행 그룹') + (b.hybrid.columns || []).map((c, j) => inputField(p + '.cells.' + j, c.label || ('열 ' + (j + 1)))).join('') + inputField(p + '.badge', '상태 배지'), true);
      });
      s += `<button type="button" data-action="add" data-array="hybrid.rows" data-template="row">＋ 표 행 추가</button>`;
    } else if (b.kind === 'kpi') {
      s += inputField('kpi.pillarsTitle', '영역 제목') + listSection('kpi.pillars', '영역', [['title', '제목'], ['sub', '설명']], 'kpiPillar');
      s += inputField('kpi.leftTitle', '왼쪽 제목') + listSection('kpi.leftSteps', '단계', [['title', '제목'], ['sub', '설명']], 'leftStep');
      s += inputField('kpi.rightTitle', '오른쪽 제목') + listSection('kpi.rightBlocks', '블록', [['title', '제목'], ['lines', '내용', 'lines']], 'block');
      s += inputField('kpi.kpiTitle', '지표 제목') + listSection('kpi.kpis', '지표', [['label', '지표명'], ['value', '지표값'], ['delta', '증감'], ['progress', '진척률(0~100)', 'number']], 'kpi');
    } else if (b.kind === 'bento') {
      s += selectField('bento.skin', '스타일', { cards: '카드', editorial: '에디토리얼' }) + selectField('bento.cols', '열 수', { 2: '2열', 3: '3열' });
      (b.bento.groups || []).forEach((g, i) => {
        const p = 'bento.groups.' + i;
        s += listRow(p, '그룹 ' + (i + 1), inputField(p + '.title', '제목') + inputField(p + '.mono', '표식') + inputField(p + '.ratio', '비율 막대(0~100)', 'number') + selectField(p + '.span', '너비', { 1: '1칸', 2: '2칸' }) + selectField(p + '.tone', '색상', toneLabels) + listSection(p + '.items', '항목', [['text', '문구'], ['sub', '설명'], ['delta', '증감']], 'bentoItem'), false);
      });
      s += `<button type="button" data-action="add" data-array="bento.groups" data-template="group">＋ 그룹 추가</button>`;
    } else if (b.kind === 'timeline') {
      s += selectField('timeline.mode', '모드', { milestone: '마일스톤', gantt: '간트 로드맵', staircase: '성숙도 계단', tracks: '병행 트랙' });
      s += inputField('timeline.periodLabel', '기간 머리말');
      s += inputField('timeline.axisLabels', '축 구간 (줄바꿈)', 'lines');
      s += listSection('timeline.tracks', '트랙', [['name', '트랙명']], 'tlTrack', false);
      s += listSection('timeline.events', '일정 항목', [['code', '코드'], ['period', '기간'], ['title', '제목'], ['desc', '설명'], ['start', '시작(%)', 'number'], ['span', '길이(%)', 'number']], 'tlEvent');
    } else if (b.kind === 'swimlane') {
      s += selectField('swimlane.orientation', '배치', { horizontal: '가로 레인', vertical: '세로 레인', raci: 'RACI 매트릭스' });
      s += inputField('swimlane.stages', '단계·주체 열 (줄바꿈)', 'lines');
      (b.swimlane.lanes || []).forEach((_, i) => {
        const p = 'swimlane.lanes.' + i;
        s += listRow(p, '레인 ' + (i + 1), inputField(p + '.title', '이름') + inputField(p + '.role', '역할') + selectField(p + '.tone', '색상', toneLabels), false);
      });
      s += `<button type="button" data-action="add" data-array="swimlane.lanes" data-template="slLane">＋ 레인 추가</button>`;
      const laneOpts = Object.fromEntries((b.swimlane.lanes || []).map(l => [l.id, l.title]));
      s += '<h3>레인 단계</h3>';
      (b.swimlane.steps || []).forEach((_, i) => {
        const p = 'swimlane.steps.' + i;
        s += listRow(p, '단계 ' + (i + 1), selectField(p + '.laneId', '소속 레인', laneOpts) + inputField(p + '.stage', '열 순번(0부터)', 'number') + inputField(p + '.title', '제목') + inputField(p + '.desc', '설명') + inputField(p + '.raci', 'RACI(R/A/C/I)'), true);
      });
      s += `<button type="button" data-action="add" data-array="swimlane.steps" data-template="slStep">＋ 레인 단계 추가</button>`;
    } else if (b.kind === 'layers') {
      s += selectField('layers.mode', '모드', { house: '정책 하우스', stack: '아키텍처 스택', governance: '다층 거버넌스' });
      s += inputField('layers.roof.label', '상단 비전·지붕') + inputField('layers.roof.sub', '지붕 부제');
      s += inputField('layers.sideLabel', '측면 공통 축');
      (b.layers.pillars || []).forEach((_, i) => {
        const p = 'layers.pillars.' + i;
        s += listRow(p, '기둥 ' + (i + 1), inputField(p + '.code', '코드') + inputField(p + '.title', '제목') + inputField(p + '.items', '항목', 'lines') + selectField(p + '.tone', '색상', toneLabels), true);
      });
      s += `<button type="button" data-action="add" data-array="layers.pillars" data-template="lyPillar">＋ 기둥 추가</button>`;
      s += '<h3>계층 레이어</h3>';
      (b.layers.tiers || []).forEach((_, i) => {
        const p = 'layers.tiers.' + i;
        s += listRow(p, '레이어 ' + (i + 1), inputField(p + '.code', '코드') + inputField(p + '.title', '제목') + inputField(p + '.sub', '부제') + inputField(p + '.items', '구성 요소', 'lines') + selectField(p + '.tone', '색상', toneLabels), true);
      });
      s += `<button type="button" data-action="add" data-array="layers.tiers" data-template="lyTier">＋ 레이어 추가</button>`;
    }
    return s;
  }

  const treeIcons = {
    eyeOn: '<svg viewBox="0,0,24,24" fill="none" stroke="currentColor"><path d="M2,12s4-7,10-7s10,7,10,7s-4,7-10,7S2,12,2,12z"/><circle cx="12" cy="12" r="3"/></svg>',
    eyeOff: '<svg viewBox="0,0,24,24" fill="none" stroke="currentColor"><path d="M2,12s4-7,10-7s10,7,10,7s-4,7-10,7S2,12,2,12z"/><line x1="3" y1="21" x2="21" y2="3"/></svg>',
    lockOn: '<svg viewBox="0,0,24,24" fill="none" stroke="currentColor"><rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8,11V7a4,4,0,0,1,8,0v4"/></svg>',
    lockOff: '<svg viewBox="0,0,24,24" fill="none" stroke="currentColor"><rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8,11V7a4,4,0,0,1,7.5-2"/></svg>'
  };

  function renderLayerTree(sc, q) {
    const hasLayerTree = Boolean((sc.layers && sc.layers.length) || sc.nodes.some(n => n.layerId || n.groupId));
    if (!hasLayerTree) {
      const filteredNodes = sc.nodes.map((n, idx) => ({ n, idx, path: 'scene.nodes.' + idx }))
        .filter(({ n }) => !q || sceneName(n, 'nodes').toLowerCase().includes(q) || n.id.toLowerCase().includes(q));
      const nodeRows = filteredNodes.map(({ n, path }) => {
        const isSel = selected === path || selectedNodes.has(path);
        const isLocked = isNodeLocked(sc, n);
        const isHid = isNodeHidden(sc, n);
        const name = sceneName(n, 'nodes');
        const role = sceneRoleShort(n.role || n.graphic?.kind || n.style);
        const tip = sceneNodeTooltip(n, name);
        return `<li><div class="lt-row lt-flat-row${isHid ? ' is-hidden' : ''}">
          <button type="button" class="lt-main" data-action="scene-select" data-path="${path}" aria-pressed="${isSel}" title="${esc(tip)}">
            <span class="lt-name">${esc(name)}</span>
            <span class="lt-role">${esc(role)}</span>
          </button>
          <button type="button" class="lt-icon-btn" data-action="node-vis" data-node-id="${esc(n.id)}" aria-pressed="${isHid}" title="${isHid ? '보이기' : '숨김'}">${isHid ? treeIcons.eyeOff : treeIcons.eyeOn}</button>
          <button type="button" class="lt-icon-btn" data-action="layer-lock" data-node-id="${esc(n.id)}" aria-pressed="${isLocked}" title="${isLocked ? '잠금 해제' : '잠금'}">${isLocked ? treeIcons.lockOn : treeIcons.lockOff}</button>
        </div></li>`;
      }).join('');
      const edgeRows = sc.edges.map((e, idx) => {
        const path = 'scene.edges.' + idx;
        const name = sceneName(e, 'edges');
        return `<li><div class="lt-row lt-flat-row">
          <button type="button" class="lt-main" data-action="scene-select" data-path="${path}" aria-pressed="${selected === path}" title="${esc(name)}">
            <span class="lt-name">${esc(name)}</span>
            <span class="lt-role">${esc(sceneRoleShort(e.kind || 'flow'))}</span>
          </button>
        </div></li>`;
      }).join('');
      return `<h3>요소 (${sc.nodes.length})</h3>
        <ul class="layer-list">${nodeRows || '<li class="muted">요소 없음</li>'}</ul>
        <h3>연결선 (${sc.edges.length})</h3>
        <ul class="layer-list">${edgeRows || '<li class="muted">연결선 없음</li>'}</ul>`;
    }

    const layerList = [];
    const seenLayers = new Set();
    const addLayer = (id, name, visible = true, locked = false) => {
      if (seenLayers.has(id)) return;
      seenLayers.add(id);
      layerList.push({ id, name, visible, locked });
    };
    (sc.layers || []).forEach(l => addLayer(l.id, l.name, l.visible !== false, Boolean(l.locked)));
    sc.nodes.forEach(n => addLayer(n.layerId || 'layer-cards', n.layerId || '카드·항목', true, false));
    sc.edges.forEach(e => addLayer(e.layerId || 'layer-connectors', e.layerId || '연결선·화살표', true, false));

    const matchQuery = text => !q || String(text || '').toLowerCase().includes(q);
    const folders = layerList.map((layer, lIdx) => {
      const lNodes = sc.nodes.map((n, idx) => ({ n, idx, path: 'scene.nodes.' + idx }))
        .filter(({ n }) => (n.layerId || 'layer-cards') === layer.id);
      const lEdges = sc.edges.map((e, idx) => ({ e, idx, path: 'scene.edges.' + idx }))
        .filter(({ e }) => (e.layerId || 'layer-connectors') === layer.id);
      const totalCount = lNodes.length + lEdges.length;
      const collapsed = collapsedLayerIds.has(layer.id) && !q;

      // Group nodes within this layer by data-dp-group
      const groupOrder = [];
      const groupBuckets = new Map();
      const ungrouped = [];
      for (const entry of lNodes) {
        const gid = entry.n.groupId;
        if (gid) {
          if (!groupBuckets.has(gid)) { groupBuckets.set(gid, []); groupOrder.push(gid); }
          groupBuckets.get(gid).push(entry);
        } else {
          ungrouped.push(entry);
        }
      }

      let childrenHtml = '';
      if (!collapsed) {
        for (const gid of groupOrder) {
          const members = groupBuckets.get(gid);
          const gLabel = groupLabelOf(sc, gid);
          const matchedMembers = members.filter(({ n }) => matchQuery(gLabel) || matchQuery(gid) || matchQuery(sceneName(n, 'nodes')) || matchQuery(n.id));
          if (!matchedMembers.length) continue;
          const gHidden = members.every(({ n }) => Boolean(n.hidden));
          const gLocked = members.every(({ n }) => Boolean(n.locked || lockedLayerIds.has(n.id)));
          const gFolded = collapsedGroupIds.has(gid) && !q && editingGroupId !== gid;
          const gSelected = selectedGroupId === gid;
          const gItems = gFolded ? '' : matchedMembers.map(({ n, path }) => {
            const isSel = selected === path || (editingGroupId === gid && selectedNodes.has(path));
            const nHid = Boolean(n.hidden || hiddenLayerIds.has(n.id));
            const nLock = Boolean(n.locked || lockedLayerIds.has(n.id));
            const name = sceneName(n, 'nodes');
            const role = sceneRoleShort(n.role || n.graphic?.kind || n.style);
            const tip = sceneNodeTooltip(n, name);
            return `<div class="lt-row lt-item-row${nHid ? ' is-hidden' : ''}">
              <button type="button" class="lt-main" data-action="scene-select" data-path="${path}" aria-pressed="${isSel}" title="${esc(tip)}">
                <span class="lt-name">${esc(name)}</span>
                <span class="lt-role">${esc(role)}</span>
              </button>
              <button type="button" class="lt-icon-btn" data-action="node-vis" data-node-id="${esc(n.id)}" aria-pressed="${nHid}" title="${nHid ? '보이기' : '숨김'}">${nHid ? treeIcons.eyeOff : treeIcons.eyeOn}</button>
              <button type="button" class="lt-icon-btn" data-action="layer-lock" data-node-id="${esc(n.id)}" aria-pressed="${nLock}" title="${nLock ? '잠금 해제' : '잠금'}">${nLock ? treeIcons.lockOn : treeIcons.lockOff}</button>
            </div>`;
          }).join('');
          childrenHtml += `<div class="lt-group">
            <div class="lt-row lt-group-head${gHidden ? ' is-hidden' : ''}">
              <button type="button" class="lt-caret" data-action="toggle-group-fold" data-group-id="${esc(gid)}" title="펼치기/접기">${gFolded ? '▸' : '▾'}</button>
              <button type="button" class="lt-main" data-action="group-select" data-group-id="${esc(gid)}" aria-pressed="${gSelected}" title="${esc(gLabel + ' (그룹 · ' + members.length + '개 요소)')}">
                <span class="lt-name">${esc(gLabel)}</span>
                <span class="lt-role">${members.length}</span>
              </button>
              <button type="button" class="lt-icon-btn" data-action="group-vis" data-group-id="${esc(gid)}" aria-pressed="${gHidden}" title="${gHidden ? '그룹 보이기' : '그룹 숨김'}">${gHidden ? treeIcons.eyeOff : treeIcons.eyeOn}</button>
              <button type="button" class="lt-icon-btn" data-action="group-lock" data-group-id="${esc(gid)}" aria-pressed="${gLocked}" title="${gLocked ? '그룹 잠금 해제' : '그룹 잠금'}">${gLocked ? treeIcons.lockOn : treeIcons.lockOff}</button>
            </div>
            ${gItems}
          </div>`;
        }
        for (const { n, path } of ungrouped) {
          if (!matchQuery(sceneName(n, 'nodes')) && !matchQuery(n.id) && !matchQuery(layer.name)) continue;
          const isSel = selected === path || selectedNodes.has(path);
          const nHid = Boolean(n.hidden || hiddenLayerIds.has(n.id));
          const nLock = Boolean(n.locked || lockedLayerIds.has(n.id));
          const name = sceneName(n, 'nodes');
          const role = sceneRoleShort(n.role || n.graphic?.kind || n.style);
          const tip = sceneNodeTooltip(n, name);
          childrenHtml += `<div class="lt-row lt-item-row ungrouped${nHid ? ' is-hidden' : ''}">
            <button type="button" class="lt-main" data-action="scene-select" data-path="${path}" aria-pressed="${isSel}" title="${esc(tip)}">
              <span class="lt-name">${esc(name)}</span>
              <span class="lt-role">${esc(role)}</span>
            </button>
            <button type="button" class="lt-icon-btn" data-action="node-vis" data-node-id="${esc(n.id)}" aria-pressed="${nHid}" title="${nHid ? '보이기' : '숨김'}">${nHid ? treeIcons.eyeOff : treeIcons.eyeOn}</button>
            <button type="button" class="lt-icon-btn" data-action="layer-lock" data-node-id="${esc(n.id)}" aria-pressed="${nLock}" title="${nLock ? '잠금 해제' : '잠금'}">${nLock ? treeIcons.lockOn : treeIcons.lockOff}</button>
          </div>`;
        }
        for (const { e, path } of lEdges) {
          if (!matchQuery(sceneName(e, 'edges')) && !matchQuery(e.id) && !matchQuery(layer.name)) continue;
          const name = sceneName(e, 'edges');
          childrenHtml += `<div class="lt-row lt-item-row ungrouped">
            <button type="button" class="lt-main" data-action="scene-select" data-path="${path}" aria-pressed="${selected === path}" title="${esc(name)}">
              <span class="lt-name">${esc(name)}</span>
              <span class="lt-role">${esc(sceneRoleShort(e.kind || 'flow'))}</span>
            </button>
          </div>`;
        }
      }

      if (q && !matchQuery(layer.name) && !matchQuery(layer.id) && !childrenHtml) return '';
      const isHidden = layer.visible === false;
      const isLocked = Boolean(layer.locked);
      return `<div class="lt-folder" data-layer-folder="${esc(layer.id)}">
        <div class="lt-row lt-layer-head${isHidden ? ' is-hidden' : ''}">
          <button type="button" class="lt-caret" data-action="toggle-layer-fold" data-layer-id="${esc(layer.id)}" title="펼치기/접기">${collapsed ? '▸' : '▾'}</button>
          <button type="button" class="lt-main" data-action="toggle-layer-fold" data-layer-id="${esc(layer.id)}" title="${esc(layer.name + ' (' + totalCount + '개 항목)')}">
            <span class="lt-name">${esc(layer.name)}</span>
            <span class="lt-role">${totalCount}</span>
          </button>
          <button type="button" class="lt-icon-btn" data-action="layer-move-up" data-layer-id="${esc(layer.id)}"${lIdx === 0 ? ' disabled' : ''} title="레이어 위로">↑</button>
          <button type="button" class="lt-icon-btn" data-action="layer-move-down" data-layer-id="${esc(layer.id)}"${lIdx === layerList.length - 1 ? ' disabled' : ''} title="레이어 아래로">↓</button>
          <button type="button" class="lt-icon-btn" data-action="layer-vis" data-layer-id="${esc(layer.id)}" aria-pressed="${isHidden}" title="${isHidden ? '레이어 보이기' : '레이어 숨김'}">${isHidden ? treeIcons.eyeOff : treeIcons.eyeOn}</button>
          <button type="button" class="lt-icon-btn" data-action="layer-lock-folder" data-layer-id="${esc(layer.id)}" aria-pressed="${isLocked}" title="${isLocked ? '레이어 잠금 해제' : '레이어 잠금'}">${isLocked ? treeIcons.lockOn : treeIcons.lockOff}</button>
        </div>
        ${childrenHtml}
      </div>`;
    }).join('');

    return `<h3>레이어 트리 (${layerList.length} 레이어 · ${sc.nodes.length} 요소 · ${sc.edges.length} 연결선)</h3>
      <div class="layer-tree">${folders || '<p class="muted">일치하는 레이어가 없습니다.</p>'}</div>`;
  }

  function renderStructureDrawer() {
    const b = board();
    const free = sceneMode(b);
    if (free) {
      const sc = b.scene;
      const q = layerQuery.trim().toLowerCase();
      const preBakeRev = C.findPreBakeRevision(b);
      const noPreBakeTip = 'SVG 임포트 또는 기본 조판 보드에는 Bake 전 구조 원본이 없습니다. 구조 보기로 전환해 구조 편집을 열 수 있습니다.';
      return `<div class="wb-panel-head"><h2>레이어·정밀 조판</h2><button type="button" data-action="close-drawer">닫기</button></div>
        <div class="section">
          ${inputField('title', '보드 제목')}
          <div class="row grow" style="margin-top:8px;">
            ${preBakeRev
              ? `<button type="button" class="primary" data-action="restore-pre-bake" title="Bake 직전 구조 편집 상태로 복원합니다.">구조 원본 복원</button>`
              : `<button type="button" disabled title="${esc(noPreBakeTip)}">구조 원본 복원</button>`}
            <button type="button" data-action="scene-to-template">구조 보기</button>
          </div>
          ${preBakeRev ? '' : `<p class="muted" style="margin-top:5px;font-size:11px;word-break:keep-all;">SVG 임포트·조판 예시 보드는 Bake 전 구조 원본이 없어 구조 보기로 전환해 편집할 수 있습니다.</p>`}
        </div>
        <div class="section">
          <div class="row grow">
            <button type="button" class="primary" data-action="scene-add-node">＋ 카드</button>
            <button type="button" data-action="scene-add-edge">＋ 연결선</button>
          </div>
          <div class="row-nowrap" style="margin-top:6px;">
            <select id="scene-graphic-kind" style="flex:1;min-width:0;">${optionsHtml(sceneGraphicKinds, 'text')}</select>
            <button type="button" style="flex:none;" data-action="scene-add-graphic">＋ 그래픽</button>
          </div>
          <label>캔버스 높이 (SVG px)<input type="number" step="10" min="80" max="2400" data-scene-number data-path="scene.height" value="${esc(sc.height)}"></label>
        </div>
        <div class="section">
          <label>레이어 검색<input id="layer-search-input" type="search" value="${esc(layerQuery)}" placeholder="레이어, 그룹 또는 요소 검색"></label>
          ${renderLayerTree(sc, q)}
        </div>`;
    }

    return `<div class="wb-panel-head"><h2>구조 편집</h2><button type="button" data-action="close-drawer">닫기</button></div>
      <div class="section">
        <div class="morph-strip-head">
          <h3>형태 즉시 전환 (문구 유지)</h3>
          <span class="morph-count-badge">${esc(getMorphItemCount(b))}개 항목 보존</span>
        </div>
        ${renderMorphChipsHtml(b, false)}
        <p class="muted" style="font-size:11px;margin-top:4px;word-break:keep-all;">클릭 한 번으로 문구 유실 없이 레이아웃을 전환합니다. ⌘Z로 즉시 실행 취소할 수 있습니다.</p>
      </div>
      <div class="section">
        ${inputField('title', '그림 제목')}
        ${inputField('kicker', '머리말')}
        <label>도식 유형 전환 (전체 ${Object.keys(kinds).length}종)
          <div class="row-nowrap">
            <select id="convert-kind-select">${optionsHtml(kinds, b.kind)}</select>
            <button type="button" data-action="convert-kind">전환</button>
          </div>
        </label>
        <div class="row grow" style="margin-top:8px;">
          <button type="button" class="primary" data-action="bake-scene">자유 배치로 변환(Bake)</button>
        </div>
      </div>
      <div class="section">${renderEngineForm(b)}</div>`;
  }

  function currentMorphKey(b) {
    if (!b) return 'process';
    if (b.kind === 'hierarchy' && b.hierarchy?.direction === 'pyramid') return 'pyramid';
    if (b.kind === 'bento') return 'grid';
    if (b.kind === 'hybrid') return 'diagram-table';
    if (b.kind === 'cycle' && b.cycle?.mode === 'hub') return 'hub';
    return b.kind;
  }

  function getMorphItemCount(b) {
    if (b?.meta?.morphSource?.items?.length) return b.meta.morphSource.items.length;
    if (typeof C.extractCanonicalOutline === 'function') {
      try { return C.extractCanonicalOutline(b).items.length; } catch (_) {}
    }
    return 0;
  }

  function renderMorphChipsHtml(b, compactBar = false) {
    const active = currentMorphKey(b);
    const ids = compactBar
      ? ['process', 'pyramid', 'compare', 'grid', 'timeline', 'cycle']
      : (C.QUICK_MORPH_IDS || ['process', 'pyramid', 'compare', 'grid', 'timeline', 'cycle', 'layers', 'diagram-table']);
    const targets = C.MORPH_TARGETS || {};
    return `<div class="${compactBar ? 'morph-quick-chips' : 'morph-drawer-chips'}" role="group" aria-label="형태 즉시 전환">${ids.map(id => {
      const label = targets[id]?.label || kinds[id] || id;
      return `<button type="button" class="morph-chip" data-action="morph-engine" data-target-engine="${esc(id)}" aria-pressed="${active === id}">${esc(label)}</button>`;
    }).join('')}</div>`;
  }

  function renderCopyDrawer() {
    const b = board();
    const items = extractBoardCopyItems(b);
    const q = copyQuery.trim().toLowerCase();
    const filtered = items.filter(it => !q || it.text.toLowerCase().includes(q) || it.label.toLowerCase().includes(q));
    const rows = filtered.map(it => {
      const isSel = selected === it.path;
      const multiline = it.isLines || it.text.includes('\n') || it.text.length > 36;
      const lineCount = Math.min(5, Math.max(2, (it.text.match(/\n/g) || []).length + 1));
      const control = multiline
        ? `<textarea rows="${lineCount}" data-copy-live-path="${esc(it.path)}" data-copy-lines="${it.isLines ? '1' : '0'}" aria-label="${esc(it.label)}">${esc(it.text)}</textarea>`
        : `<input type="text" value="${esc(it.text)}" data-copy-live-path="${esc(it.path)}" data-copy-lines="0" aria-label="${esc(it.label)}">`;
      return `<li class="copy-card${isSel ? ' selected' : ''}" data-copy-card="${esc(it.path)}">
        <div class="copy-card-head">
          <span class="copy-card-label" title="${esc(it.label)}">${esc(it.label)}</span>
        </div>
        ${control}
      </li>`;
    }).join('');
    return `<div class="wb-panel-head"><h2>문구 찾기·수정</h2><button type="button" data-action="close-drawer">닫기</button></div>
      <div class="section">
        <p class="copy-live-hint">문구를 입력하면 캔버스에 즉시 반영됩니다.</p>
        <label style="margin-top:0;">문구 검색<input id="copy-search-input" type="search" value="${esc(copyQuery)}" placeholder="수정할 단어 또는 위치 검색"></label>
        <details class="copy-replace-box"${copyReplaceFind || copyReplaceWith ? ' open' : ''}>
          <summary>단어 일괄 치환</summary>
          <label>찾을 단어<input id="copy-replace-find" value="${esc(copyReplaceFind)}" placeholder="예: 운영팀"></label>
          <label>바꿀 단어<input id="copy-replace-with" value="${esc(copyReplaceWith)}" placeholder="예: 추진단"></label>
          <div class="row grow" style="margin-top:6px;">
            <button type="button" class="primary" data-action="copy-replace-all">일괄 치환</button>
          </div>
        </details>
      </div>
      <div class="section">
        <h3>문구 목록 (${filtered.length})</h3>
        <ul class="copy-list">${rows || '<li class="muted">일치하는 문구가 없습니다.</li>'}</ul>
      </div>`;
  }

  function disconnectCatalogLazy() {
    if (catalogObserver) {
      catalogObserver.disconnect();
      catalogObserver = null;
    }
    if (catalogScrollCleanup) {
      catalogScrollCleanup();
      catalogScrollCleanup = null;
    }
    if (catalogLazyRaf) {
      cancelAnimationFrame(catalogLazyRaf);
      catalogLazyRaf = 0;
    }
    catalogLazyQueue = [];
  }

  function renderSingleCatalogThumb(thumbEl) {
    if (!thumbEl || thumbEl.dataset.lazyState === 'rendered') return;
    const tplId = thumbEl.dataset.tplThumb;
    const tpl = catalogTemplateMap.get(tplId);
    if (!tpl) return;
    let preview = catalogThumbCache.get(tplId);
    if (!preview) {
      try {
        const res = C.renderBoardSVG(tpl.board, { asString: true, editing: false, showChecks: false });
        preview = typeof res === 'string' ? res : res.outerHTML;
      } catch (_) {
        preview = '<span class="muted">미리보기 오류</span>';
      }
      catalogThumbCache.set(tplId, preview);
    }
    thumbEl.innerHTML = preview;
    thumbEl.dataset.lazyState = 'rendered';
    thumbEl.classList.remove('is-lazy');
    thumbEl.classList.add('is-rendered');
  }

  function flushCatalogLazyQueue() {
    catalogLazyRaf = 0;
    const batchSize = 4;
    let count = 0;
    while (catalogLazyQueue.length && count < batchSize) {
      const el = catalogLazyQueue.shift();
      if (el && el.isConnected && el.dataset.lazyState !== 'rendered') {
        renderSingleCatalogThumb(el);
        count++;
      }
    }
    if (catalogLazyQueue.length) {
      catalogLazyRaf = requestAnimationFrame(flushCatalogLazyQueue);
    }
    const counterEl = $('catalog-lazy-counter');
    if (counterEl) counterEl.textContent = catalogThumbCache.size + '/' + allTemplates.length + '종';
  }

  function enqueueCatalogThumb(el) {
    if (!el || el.dataset.lazyState === 'rendered' || el.dataset.lazyQueued === '1') return;
    el.dataset.lazyQueued = '1';
    catalogLazyQueue.push(el);
    if (!catalogLazyRaf) {
      catalogLazyRaf = requestAnimationFrame(flushCatalogLazyQueue);
    }
  }

  function hydrateCatalogThumbs() {
    disconnectCatalogLazy();
    if (!drawerOpen || activeDrawer !== 'catalog') return;
    const drawerEl = $('wb-drawer');
    if (!drawerEl) return;
    const pending = Array.from(drawerEl.querySelectorAll('.catalog-thumb[data-lazy-state="pending"]'));
    if (!pending.length) return;

    if (typeof IntersectionObserver === 'function') {
      catalogObserver = new IntersectionObserver(entries => {
        for (const entry of entries) {
          if (entry.isIntersecting || entry.intersectionRatio > 0) {
            catalogObserver?.unobserve(entry.target);
            enqueueCatalogThumb(entry.target);
          }
        }
      }, { root: drawerEl, rootMargin: '60px 0px', threshold: 0.01 });
      pending.forEach(el => catalogObserver.observe(el));
    } else {
      const checkVisible = () => {
        const dRect = drawerEl.getBoundingClientRect();
        drawerEl.querySelectorAll('.catalog-thumb[data-lazy-state="pending"]').forEach(el => {
          const r = el.getBoundingClientRect();
          if (r.top <= dRect.bottom + 80 && r.bottom >= dRect.top - 80) {
            enqueueCatalogThumb(el);
          }
        });
      };
      drawerEl.addEventListener('scroll', checkVisible, { passive: true });
      catalogScrollCleanup = () => drawerEl.removeEventListener('scroll', checkVisible);
      checkVisible();
    }
  }

  function renderCatalogDrawer() {
    const categories = ['전체', '보고서 예시', ...(C.CATALOG_CATEGORIES || []).map(c => c.label)];
    const catCount = cat => cat === '전체' ? allTemplates.length : allTemplates.filter(t => t.category === cat).length;
    const q = catalogQuery.trim().toLowerCase();
    const list = allTemplates.filter(t => {
      if (catalogFilter !== '전체' && t.category !== catalogFilter) return false;
      if (!q) return true;
      return (t.name || '').toLowerCase().includes(q) || (t.desc || '').toLowerCase().includes(q) ||
        (t.tags || []).some(tag => tag.toLowerCase().includes(q)) || (t.kind || '').includes(q);
    });
    const cards = list.map(t => {
      const cached = catalogThumbCache.get(t.id);
      const thumbHtml = cached
        ? `<div class="catalog-thumb is-rendered" data-tpl-thumb="${esc(t.id)}" data-lazy-state="rendered">${cached}</div>`
        : `<div class="catalog-thumb is-lazy" data-tpl-thumb="${esc(t.id)}" data-lazy-state="pending"><div class="catalog-thumb-skeleton" aria-hidden="true"><span>${esc(t.category)}</span></div></div>`;
      return `<article class="catalog-item" data-tpl-id="${esc(t.id)}">
        ${thumbHtml}
        <div class="catalog-meta">
          <strong>${esc(t.name)}</strong>
          <p>${esc(t.category)} · ${esc(t.desc)}</p>
          <div class="row">
            <button type="button" data-action="tpl-new" data-tpl-id="${esc(t.id)}" class="primary" title="현재 보드는 그대로 두고 선택한 도식으로 새 보드를 추가한 뒤 문구 편집으로 이동합니다.">새 보드</button>
            <button type="button" data-action="tpl-replace" data-tpl-id="${esc(t.id)}" title="현재 선택된 보드의 구조만 선택한 도식으로 교체합니다.">현재 적용</button>
          </div>
        </div>
      </article>`;
    }).join('');
    return `<div class="wb-panel-head"><h2>${esc(catalogSummary.heading)}</h2><button type="button" data-action="close-drawer">닫기</button></div>
      <div class="section">
        <input id="catalog-search-input" type="search" value="${esc(catalogQuery)}" placeholder="유형, 키워드 검색 (예: 간트, 스윔레인)">
        <div class="cat-tabs">${categories.map(cat => `<button type="button" data-action="cat-filter" data-cat="${esc(cat)}" aria-pressed="${catalogFilter === cat}">${esc(cat)} (${catCount(cat)})</button>`).join('')}</div>
        <p class="muted">표시 중: ${list.length}종 · ${esc(catalogSummary.detail)} · 지연 렌더링 캐시 <span id="catalog-lazy-counter" class="num">${catalogThumbCache.size}/${allTemplates.length}종</span></p>
        <div class="catalog-guide">
          <div><strong>새 보드</strong>: 현재 보드는 그대로 두고 선택한 도식으로 새 보드를 추가한 뒤 문구 편집으로 이동</div>
          <div><strong>현재 적용</strong>: 현재 선택된 보드의 구조만 선택한 도식으로 교체</div>
        </div>
        <div class="catalog-grid">${cards || '<p class="muted">일치하는 템플릿이 없습니다.</p>'}</div>
      </div>`;
  }

  function renderVersionsDrawer() {
    const b = board();
    const revs = Array.isArray(b.revisions) ? b.revisions : [];
    const activeBase = diffBaseRevId || revs[0]?.id || '';
    const rows = revs.slice().reverse().map(r => `<div class="list-row">
      <div class="list-row-head">
        <span class="ellipsis">${esc(r.label)}${r.locked ? ' (잠금)' : ''}</span>
        <span class="muted num">r${r.rev}</span>
      </div>
      <div class="row grow">
        <button type="button" data-action="rev-compare" data-rev-id="${esc(r.id)}" aria-pressed="${activeBase === r.id}">비교 기준</button>
        <button type="button" data-action="rev-restore" data-rev-id="${esc(r.id)}">복원</button>
      </div>
    </div>`).join('');
    return `<div class="wb-panel-head"><h2>버전 타임라인</h2><button type="button" data-action="close-drawer">닫기</button></div>
      <div class="section">
        <label>스냅샷 이름<input id="rev-label-input" placeholder="예: 2차 검토 반영"></label>
        <div class="row grow" style="margin-top:6px;">
          <button type="button" class="primary" data-action="rev-save">스냅샷 저장</button>
          <button type="button" data-action="open-review">Visual Diff 열기</button>
        </div>
      </div>
      <div class="section">
        <h3>저장된 스냅샷 (${revs.length}/20)</h3>
        ${rows || '<p class="muted">스냅샷이 없습니다.</p>'}
      </div>`;
  }

  function hexLuminance(hex) {
    if (!isHex(hex)) return 0.5;
    const [r, g, b] = [1, 3, 5].map(o => {
      const c = parseInt(hex.slice(o, o + 2), 16) / 255;
      const a = 0.055;
      return c <= 0.04 ? c / 12.92 : Math.pow((c + a) / (1 + a), 2.4);
    });
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  }

  function contrastRatio(hexA, hexB) {
    const l1 = hexLuminance(hexA), l2 = hexLuminance(hexB);
    return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
  }

  const auditKindLabels = {
    'text-overlap': '텍스트 겹침',
    'card-overflow': '카드 경계 넘침',
    'small-text': '최소 글자 미달',
    'thin-stroke': '최소 선 굵기 미달',
    'low-bw-contrast': '흑백 명도 대비 부족'
  };

  function formatRagSummary(audit) {
    if (!audit) return '';
    if (audit.mode === 'off') {
      return audit.candidateCount > 0
        ? '꺼짐 · 보정 가능 ' + audit.candidateCount + '문단 · 평균 편차 ' + Math.round(audit.avgBeforeSpreadPct) + '%'
        : '꺼짐 · 점검 문단 ' + audit.totalCount + '건';
    }
    const parts = ['적용 ' + audit.appliedCount + '문단'];
    if (audit.appliedCount > 0) {
      parts.push('편차 ' + Math.round(audit.avgBeforeSpreadPct) + '%→' + Math.round(audit.avgAfterSpreadPct) + '%');
      if (audit.widowsResolved > 0) parts.push('외톨이 ' + audit.widowsResolved + '건 해소');
      if (audit.dentsResolved > 0) parts.push('패임 ' + audit.dentsResolved + '건 해소');
    }
    if (audit.skippedCount > 0) parts.push('제외 ' + audit.skippedCount + '건');
    return parts.join(' · ');
  }

  function renderRagModeControl(currentMode, controlId = '') {
    const cur = currentMode || 'off';
    const idAttr = controlId ? ` id="${esc(controlId)}"` : '';
    return `<div${idAttr} class="rag-seg" role="group" aria-label="문단 래그 보정 (Good Rag)">
      <button type="button" data-action="set-rag-mode" data-rag-mode="off" aria-pressed="${cur === 'off'}">꺼짐</button>
      <button type="button" data-action="set-rag-mode" data-rag-mode="natural" aria-pressed="${cur === 'natural'}">자연스럽게</button>
      <button type="button" data-action="set-rag-mode" data-rag-mode="near-perfect" aria-pressed="${cur === 'near-perfect'}">정돈</button>
    </div>`;
  }

  function renderPreflightDrawer() {
    const b = board();
    const metrics = C.analyzePrintMetrics(b);
    const p = C.PALETTES[b.palette] || C.PALETTES.cobalt;
    const bwRatio = contrastRatio(p.primary, p.paper);
    const bwTintRatio = contrastRatio(p.ink, p.tint);
    const screening = C.screenProject(project, { mode: screeningMode });
    const layoutIssues = sceneMode(b) && typeof C.auditSceneLayout === 'function' ? C.auditSceneLayout(b) : [];
    const ragAudit = typeof C.auditBoardRag === 'function' ? C.auditBoardRag(b) : null;
    const ragMode = b.ragMode || 'off';
    const ragItemsSorted = ragAudit ? [
      ...ragAudit.items.filter(it => it.applied),
      ...ragAudit.items.filter(it => !it.applied && it.wouldApply),
      ...ragAudit.items.filter(it => !it.applied && !it.wouldApply)
    ] : [];
    const ragRowsHtml = ragItemsSorted.slice(0, 20).map(it => {
      if (it.applied) {
        const fixes = [];
        if (it.before.hasWidow && !it.after.hasWidow) fixes.push('외톨이 해소');
        if (it.before.dents > it.after.dents) fixes.push('패임 해소');
        if (it.before.stairs > it.after.stairs) fixes.push('계단 해소');
        return `<div class="rag-audit-item applied">
          <div class="rag-audit-head">
            <strong class="ellipsis">${esc(it.label)}</strong>
            <span class="rag-badge applied">적용</span>
          </div>
          <div class="rag-audit-meta num">편차 ${Math.round(it.before.spreadPct)}% → ${Math.round(it.after.spreadPct)}% · 자간 ${it.maxTrackingUnits}/${it.limitTrackingUnits}${fixes.length ? ' · ' + esc(fixes.join(', ')) : ''}</div>
        </div>`;
      }
      const detail = ragMode === 'off' && it.wouldApply
        ? `개선 가능 · 편차 ${Math.round(it.before.spreadPct)}% → ${Math.round(it.after.spreadPct)}%`
        : it.skippedReason === 'narrow-box'
          ? `제외: ${esc(it.skippedLabel)} (${Math.round(it.width)}px < 130px)`
          : it.skippedReason === 'already-balanced'
            ? `제외: ${esc(it.skippedLabel)} (편차 ${Math.round(it.before.spreadPct)}%)`
            : `제외: ${esc(it.skippedLabel || '해당 없음')}`;
      return `<div class="rag-audit-item skipped">
        <div class="rag-audit-head">
          <span class="ellipsis">${esc(it.label)}</span>
          <span class="rag-badge skipped">${esc(ragMode === 'off' && it.wouldApply ? '보정 가능' : (it.skippedLabel || '제외'))}</span>
        </div>
        <div class="rag-audit-meta num">${detail}</div>
      </div>`;
    }).join('');
    const skipSummaryParts = ragAudit && ragAudit.skippedCount > 0
      ? Object.entries(ragAudit.skipCounts || {})
          .sort((a, b) => b[1] - a[1])
          .map(([k, count]) => (C.RAG_SKIP_LABELS?.[k] || k) + ' ' + count)
      : [];
    const ragAuditHtml = ragAudit ? `<div class="section" id="preflight-rag-audit">
        <h3>문단 래그 진단 (Good Rag)</h3>
        ${renderRagModeControl(ragMode, 'preflight-rag-control')}
        <p class="${ragAudit.appliedCount > 0 ? 'preflight-pass' : 'muted'} num" style="margin-top:6px;word-break:keep-all;">${esc(formatRagSummary(ragAudit))}</p>
        ${skipSummaryParts.length ? `<p class="muted num" style="margin-top:2px;font-size:11px;word-break:keep-all;">제외 내역: ${esc(skipSummaryParts.join(' · '))}</p>` : ''}
        ${ragRowsHtml ? `<div class="rag-audit-list">${ragRowsHtml}</div>` : '<p class="muted">진단할 문단이 없습니다.</p>'}
        ${ragItemsSorted.length > 20 ? `<p class="muted num">외 ${ragItemsSorted.length - 20}건 생략</p>` : ''}
      </div>` : '';
    const auditHtml = sceneMode(b) ? `<div class="section" id="preflight-layout-audit">
        <h3>레이아웃·겹침 검수 (AI SVG)</h3>
        ${layoutIssues.length ? `
          <p class="preflight-issue">검출 ${layoutIssues.length}건 (겹침·넘침·가독성·흑백 대비)</p>
          ${layoutIssues.filter(it => it.fixable).length >= 2 ? `<button type="button" class="primary" data-action="audit-fix-all" style="width:100%;margin-bottom:6px;">전체 항목 일괄 자동 보정</button>` : ''}
          <div class="audit-list">${layoutIssues.map((it, idx) => `<div class="audit-card" data-audit-kind="${esc(it.kind)}">
            <div class="audit-card-head">
              <strong>${esc(auditKindLabels[it.kind] || it.kind)}</strong>
              <span class="muted">${it.severity === 'error' ? '오류' : '경고'}</span>
            </div>
            <div class="audit-card-msg">${esc(it.message)}</div>
            <div class="row grow">
              <button type="button" data-action="audit-focus" data-issue-idx="${idx}">캔버스 위치</button>
              ${it.fixable ? `<button type="button" class="primary" data-action="audit-fix-one" data-issue-idx="${idx}">자동 보정</button>` : ''}
            </div>
          </div>`).join('')}</div>
        ` : '<p class="preflight-pass">겹침·카드 넘침·가독성·흑백 대비 통과 (0건)</p>'}
      </div>` : '';
    const rows = project.boards.map(item => {
      const m = C.analyzePrintMetrics(item);
      const maxH = project.printStyle?.maxHeightMm || 250;
      const issues = m.warnings.slice();
      if (m.heightMm > maxH + 0.05) issues.push('높이 초과');
      return `<tr>
        <td><button type="button" style="border:0;padding:2px;background:transparent;text-align:left;white-space:normal;" data-action="switch" data-id="${esc(item.id)}">${esc(item.title)}</button></td>
        <td class="num">${m.widthMm}×${m.heightMm.toFixed(0)}</td>
        <td class="${issues.length ? 'preflight-issue' : 'preflight-pass'}">${issues.length ? esc(issues[0]) : '통과'}</td>
      </tr>`;
    }).join('');
    const findingsHtml = screening.findings.map((f, idx) => {
      const targetBoard = f.boardId ? project.boards.find(item => item.id === f.boardId) : null;
      const fieldLabel = C.formatFieldPathKorean(f.field, targetBoard);
      return `<div class="finding-card${f.severity === 'error' ? ' err' : ''}">
      <div class="row-nowrap" style="justify-content:space-between;">
        <strong>${esc(f.kind)} · ${f.severity === 'error' ? '차단' : '경고'}</strong>
        <button type="button" data-action="mask-one" data-finding-idx="${idx}">마스킹</button>
      </div>
      <div class="muted">${esc(f.boardTitle || '프로젝트')} · ${esc(fieldLabel)}</div>
      <div class="snippet">${esc(f.snippet)}</div>
      ${f.boardId ? `<button type="button" data-action="jump-finding" data-board-id="${esc(f.boardId)}" data-field="${esc(f.field)}" style="margin-top:3px;">위치 이동</button>` : ''}
    </div>`;
    }).join('');
    const bwAudit = metrics.bwContrast || { ok: true, issueCount: 0, warnings: [], minRatio: 21 };
    const tbAudit = metrics.textBalance || { ok: true, issueCount: 0, imbalanceCount: 0, safeMarginCount: 0, statusLabel: '균형 양호', issues: [] };
    const balanceRowsHtml = tbAudit.issues.map(it => `<div class="audit-card balance-issue-card" data-balance-kind="${esc(it.kind)}">
      <div class="audit-card-head">
        <strong>${esc(it.locationLabel)}</strong>
        <span class="balance-char-pill num">현재 ${it.currentChars}자 / 권장 ${it.recommendedChars}자</span>
      </div>
      <div class="audit-card-msg">${esc(it.tip)}</div>
      <div class="row grow">
        <button type="button" class="primary" data-action="focus-balance-path" data-path="${esc(it.path)}">해당 위치로 이동</button>
      </div>
    </div>`).join('');
    return `<div class="wb-panel-head"><h2>프리플라이트 검수</h2><button type="button" data-action="close-drawer">닫기</button></div>
      <div class="section">
        <h3>현재 보드 인쇄 진단</h3>
        <p class="num">폭 ${metrics.widthMm}mm · 높이 ${metrics.heightMm.toFixed(1)}mm · 최소 글자 ${metrics.minFontPt.toFixed(1)}pt · 최소 선 ${metrics.minStrokePt.toFixed(2)}pt</p>
        ${metrics.reflowActive ? `<p class="preflight-pass num">표 안 반응형(${metrics.widthMm}mm) 활성 · ${esc(metrics.reflowNote)}</p>` : ''}
        <p class="num">흑백 명도 대비: 본문 ${bwRatio.toFixed(1)}:1 · 강조배경 ${bwTintRatio.toFixed(1)}:1</p>
        ${metrics.warnings.length || tbAudit.issueCount ? `<p class="preflight-issue">${[...metrics.warnings, ...(tbAudit.issueCount ? [tbAudit.statusLabel] : [])].map(esc).join(' · ')}</p>` : '<p class="preflight-pass">A4 축소 및 안전여백 기준 통과</p>'}
        <div class="row grow" style="margin-top:6px;">
          <button type="button" class="primary" data-action="auto-fit">원클릭 자동 맞춤</button>
          <button type="button" data-action="open-master-tokens">마스터 · ZIP 납품</button>
        </div>
      </div>
      <div class="section" id="preflight-text-balance">
        <h3>칸별 글자 수 균형 · 안전여백 가이드</h3>
        ${tbAudit.issueCount > 0
          ? `<p class="preflight-issue num">${esc(tbAudit.statusLabel)} · 문구를 권장 글자 수 안으로 줄이면 즉시 해소됩니다.</p>
             <div class="audit-list">${balanceRowsHtml}</div>`
          : '<p class="preflight-pass">모든 칸의 글자 수 균형과 안전여백이 양호합니다 (0건).</p>'}
      </div>
      <div class="section" id="preflight-bw-contrast">
        <h3>흑백 토너 명도차 검수 (300dpi)</h3>
        ${bwAudit.issueCount > 0
          ? `<p class="preflight-issue num">흑백 명도차 경고 ${bwAudit.issueCount}건 (최소 ${bwAudit.minRatio.toFixed(1)}:1 &lt; 3.0:1)</p>
             <div class="audit-list">${bwAudit.warnings.slice(0, 6).map(w => `<div class="audit-card"><div class="audit-card-msg">${esc(w.message)}</div></div>`).join('')}</div>`
          : `<p class="preflight-pass num">흑백 명도 대비 통과 (최소 ${bwAudit.minRatio.toFixed(1)}:1 · 경고 0건)</p>`}
      </div>
      ${auditHtml}
      ${ragAuditHtml}
      <div class="section">
        <h3>개인정보·위생 검수</h3>
        <div class="row grow" style="margin-bottom:6px;">
          <button type="button" data-action="pii-mode" data-mode="working" aria-pressed="${screeningMode === 'working'}">로컬 작업</button>
          <button type="button" data-action="pii-mode" data-mode="strict" aria-pressed="${screeningMode === 'strict'}">공개 엄격</button>
        </div>
        <p class="${screening.errors.length ? 'preflight-issue' : 'preflight-pass'}">차단 ${screening.errors.length}건 · 경고 ${screening.warnings.length}건</p>
        ${screening.findings.length ? `<button type="button" data-action="mask-all" style="margin-bottom:6px;width:100%;">전체 항목 일괄 마스킹</button><div class="finding-list">${findingsHtml}</div>` : '<p class="muted">검출된 항목이 없습니다.</p>'}
      </div>
      <div class="section">
        <h3>장표별 점검표</h3>
        <table class="preflight-table"><thead><tr><th>보드</th><th>mm</th><th>판정</th></tr></thead><tbody>${rows}</tbody></table>
      </div>`;
  }

  function renderDrawer() {
    if (!drawerOpen) return '';
    if (activeDrawer === 'workspace') return renderWorkspaceDrawer();
    if (activeDrawer === 'copy') return renderCopyDrawer();
    if (activeDrawer === 'catalog') return renderCatalogDrawer();
    if (activeDrawer === 'versions') return renderVersionsDrawer();
    if (activeDrawer === 'preflight') return renderPreflightDrawer();
    return renderStructureDrawer();
  }

  function renderInspector() {
    if (!inspectorOpen) return '';
    const b = board();
    const free = sceneMode(b);
    let body = '';

    if (free && editingGroupId) {
      const gLabel = groupLabelOf(b.scene, editingGroupId);
      body += `<div class="inspector-group-banner">
        <span class="ellipsis">그룹 편집 중: ${esc(gLabel)} · Esc로 나가기</span>
        <button type="button" data-action="exit-group-edit">나가기</button>
      </div>`;
    }

    if (free && selectedGroupId && !editingGroupId) {
      const sc = b.scene;
      const gb = groupBounds(sc, selectedGroupId);
      const entries = groupNodeEntries(sc, selectedGroupId);
      const pxToMm = v => (v * b.mm / 600).toFixed(1);
      if (gb) {
        const textEntries = entries.filter(e => e.node.graphic?.kind === 'text');
        const gHidden = entries.every(e => Boolean(e.node.hidden));
        const gLocked = entries.every(e => Boolean(e.node.locked || lockedLayerIds.has(e.node.id)));
        body += `<div class="section">
          <h3>그룹 선택: ${esc(gb.label)}</h3>
          <p class="muted num">ID: ${esc(selectedGroupId)} · 요소 ${gb.count}개 · ${pxToMm(gb.w)}×${pxToMm(gb.h)}mm</p>
          <p class="muted">캔버스에서 드래그·방향키로 그룹 전체를 이동하면 연결 화살표가 자동 추종합니다. 더블클릭하면 내부 요소를 편집합니다.</p>
          <div class="row grow" style="margin-top:6px;">
            <button type="button" class="primary" data-action="enter-group-edit" data-group-id="${esc(selectedGroupId)}">그룹 내부 편집</button>
          </div>
          <div class="row grow" style="margin-top:6px;">
            <button type="button" data-action="group-vis" data-group-id="${esc(selectedGroupId)}">${gHidden ? '그룹 보이기' : '그룹 숨김'}</button>
            <button type="button" data-action="group-lock" data-group-id="${esc(selectedGroupId)}">${gLocked ? '잠금 해제' : '그룹 잠금'}</button>
            <button type="button" data-action="group-delete" data-group-id="${esc(selectedGroupId)}">삭제</button>
          </div>
          ${textEntries.length ? `<h3 style="margin-top:10px;">그룹 내 문구</h3>` + textEntries.map(e =>
            `<label>${esc(e.node.role || '텍스트')}<textarea rows="2" data-path="${esc(e.path)}.title">${esc(e.node.title)}</textarea></label>`
          ).join('') : ''}
        </div>`;
      }
      body += renderBoardColorSwatches(b.scene);
    } else if (free && selectedNodes.size >= 2) {
      body += `<div class="section"><h3>다중 선택 (${selectedNodes.size}개)</h3>
        <div class="align-bar">
          <button type="button" data-action="align-nodes" data-align="left">좌정렬</button>
          <button type="button" data-action="align-nodes" data-align="center">가로중</button>
          <button type="button" data-action="align-nodes" data-align="right">우정렬</button>
          <button type="button" data-action="align-nodes" data-align="dist-h">가로균등</button>
          <button type="button" data-action="align-nodes" data-align="top">상정렬</button>
          <button type="button" data-action="align-nodes" data-align="middle">세로중</button>
          <button type="button" data-action="align-nodes" data-align="bottom">하정렬</button>
          <button type="button" data-action="align-nodes" data-align="dist-v">세로균등</button>
        </div>
        <div class="row grow">
          <button type="button" data-action="scene-delete-multi">선택 삭제</button>
        </div>
      </div>`;
    } else if (free && sceneItem()) {
      const { collection, item, path } = sceneItem();
      const pxToMm = v => (v * b.mm / 600).toFixed(1);
      if (collection === 'nodes') {
        const g = item.graphic;
        body += `<div class="section">
          <h3>위치·크기 (SVG px · ${pxToMm(item.w)}×${pxToMm(item.h)}mm)</h3>
          <div class="field-grid">
            <label>X<input type="number" step="any" data-scene-number data-path="${path}.x" value="${esc(item.x)}"></label>
            <label>Y<input type="number" step="any" data-scene-number data-path="${path}.y" value="${esc(item.y)}"></label>
            <label>W<input type="number" step="any" data-scene-number data-path="${path}.w" value="${esc(item.w)}"></label>
            <label>H<input type="number" step="any" data-scene-number data-path="${path}.h" value="${esc(item.h)}"></label>
          </div>
          ${g ? `
            ${g.kind !== 'rawSvg' ? `<label>${g.kind === 'text' ? '글상자 문구' : '이름'}<textarea rows="${g.kind === 'text' ? 3 : 1}" data-path="${path}.title">${esc(item.title)}</textarea></label>` : `<p class="muted">보존 벡터 레이어 (${esc(item.title)})</p>`}
            ${g.kind === 'text' ? `<div class="field-grid">
              <label>글자 크기<input type="number" step="any" data-scene-number data-path="${path}.titleSize" value="${esc(item.titleSize)}"></label>
              ${selectField(path + '.graphic.fontWeight', '굵기', Object.fromEntries(graphicFontWeights.map(w => [w, w])), 400)}
              <label>줄 간격<input type="number" step="any" data-scene-number data-path="${path}.graphic.lineHeight" value="${esc(g.lineHeight)}"></label>
              ${selectField(path + '.align', '정렬', sceneAlignments, 'left')}
            </div>` : ''}
            ${g.kind !== 'line' ? `<div class="scene-color-control">
              <label>채우기<input type="text" data-scene-color data-path="${path}.graphic.fill" value="${esc(g.fill)}"></label>
              <input type="color" data-scene-color-picker="${path}.graphic.fill" value="${isHex(g.fill) ? g.fill.toLowerCase() : '#176255'}">
            </div>` : ''}
            <div class="scene-color-control">
              <label>선 색상<input type="text" data-scene-color data-path="${path}.graphic.stroke" value="${esc(g.stroke)}"></label>
              <input type="color" data-scene-color-picker="${path}.graphic.stroke" value="${isHex(g.stroke) ? g.stroke.toLowerCase() : '#002f8d'}">
            </div>
            <label>선 굵기<input type="number" step="any" data-scene-number data-path="${path}.graphic.strokeWidth" value="${esc(g.strokeWidth)}"></label>
          ` : `
            <label>제목<textarea rows="2" data-path="${path}.title">${esc(item.title)}</textarea></label>
            <label>본문<textarea rows="3" data-path="${path}.body">${esc(item.body)}</textarea></label>
            <div class="field-grid">
              ${selectField(path + '.style', '모양', sceneStyles, 'card')}
              ${selectField(path + '.tone', '색상', sceneTones, 'blue')}
              <label>제목 크기<input type="number" step="any" data-scene-number data-path="${path}.titleSize" value="${esc(item.titleSize)}"></label>
              <label>본문 크기<input type="number" step="any" data-scene-number data-path="${path}.bodySize" value="${esc(item.bodySize)}"></label>
            </div>
            <label>아이콘 (329종 비주얼 피커)</label>
            ${renderIconPicker(path + '.icon', item.icon || '')}
          `}
          <div class="row grow" style="margin-top:8px;">
            <button type="button" data-action="scene-backward">뒤로</button>
            <button type="button" data-action="scene-forward">앞으로</button>
            <button type="button" data-action="scene-dup">복제</button>
            <button type="button" data-action="scene-del" data-path="${path}">삭제</button>
          </div>
        </div>`;
      } else {
        body += `<div class="section">
          <h3>연결선 속성</h3>
          <div class="field-grid">
            ${selectField(path + '.fromPort', '시작 포트', scenePorts, 'auto')}
            ${selectField(path + '.toPort', '끝 포트', scenePorts, 'auto')}
            ${selectField(path + '.style', '선 모양', sceneEdgeStyles, 'solid')}
            ${selectField(path + '.tone', '색상', sceneTones, 'blue')}
          </div>
          <label>문구<input data-path="${path}.label" value="${esc(item.label || '')}"></label>
          <div class="row grow" style="margin-top:8px;">
            <button type="button" data-action="edge-add-via" data-path="${path}">＋ 경유점 추가</button>
            <button type="button" data-action="edge-clear-via" data-path="${path}">경유점 초기화</button>
          </div>
          <p class="muted">캔버스에서 초록 점을 끌어 경유점과 문구 위치를 조정하세요.</p>
          <button type="button" data-action="scene-del" data-path="${path}" style="width:100%;margin-top:6px;">연결선 삭제</button>
        </div>`;
      }
      body += renderBoardColorSwatches(b.scene);
    } else if (!free && selected && get(b, selected) !== undefined) {
      const val = get(b, selected);
      body += `<div class="section"><h3>선택 항목</h3>
        <p class="muted">${esc(C.formatFieldPathKorean(selected, b))}</p>
        ${typeof val === 'string' ? inputField(selected, '문구') : Array.isArray(val) ? inputField(selected, '항목', 'lines') : ''}
      </div>`;
    }

    const pal = typeof C.resolveBoardPalette === 'function' ? C.resolveBoardPalette(b) : (C.PALETTES[b.palette] || C.PALETTES.cobalt);
    const palFields = C.PALETTE_EDIT_FIELDS || [
      { key: 'primary', label: '주색 (primary)' },
      { key: 'secondary', label: '보조 (secondary)' },
      { key: 'accent', label: '강조 (accent)' },
      { key: 'tint', label: '연한 배경 (tint)' },
      { key: 'ink', label: '본문 글자 (ink)' },
      { key: 'border', label: '테두리 (border)' }
    ];
    const hasCustomHex = Boolean(b.customPalette && Object.keys(b.customPalette).length);
    const hexRowsHtml = palFields.map(f => {
      const hexVal = String(pal[f.key] || '#000000').toUpperCase();
      return `<div class="hex-token-row">
        <span class="hex-token-label">${esc(f.label)}</span>
        <div class="hex-token-inputs">
          <input type="color" data-board-hex-picker="${esc(f.key)}" value="${isHex(hexVal) ? hexVal.toLowerCase() : '#002f8d'}" aria-label="${esc(f.label)} 색상 선택">
          <input type="text" class="hex-code-input num" data-board-hex-input="${esc(f.key)}" value="${esc(hexVal)}" maxlength="7" spellcheck="false" aria-label="${esc(f.label)} HEX 코드">
        </div>
      </div>`;
    }).join('');
    const loadedFonts = typeof C.getCustomFonts === 'function' ? C.getCustomFonts() : [];
    const cornerOpts = Object.fromEntries(Object.entries(C.CORNER_STYLES || {
      sharp: { label: '직각 (0px · r값 없음)' },
      balanced: { label: '기본 (8px · 균형)' },
      soft: { label: '둥글게 (14px · 부드러움)' }
    }).map(([k, v]) => [k, v.label]));
    const defaultCorner = typeof C.defaultCornerStyleForPalette === 'function'
      ? C.defaultCornerStyleForPalette(b.palette)
      : (C.PALETTES?.[b.palette]?.defaultCornerStyle || 'balanced');
    const strokeOpts = Object.fromEntries(Object.entries(C.STROKE_SCALES || {
      thin: { label: '얇게 (0.85x)' },
      normal: { label: '보통 (1.0x)' },
      bold: { label: '굵게 (1.3x)' }
    }).map(([k, v]) => [k, v.label]));
    const swatches = [pal.primary, pal.secondary, pal.accent, pal.tint, pal.border].map(c => `<span style="background:${c};" title="${esc(c)}"></span>`).join('');
    const curRagMode = b.ragMode || 'off';
    const inspectorRagAudit = curRagMode !== 'off' && typeof C.auditBoardRag === 'function' ? C.auditBoardRag(b) : null;
    body += `<div class="section">
      <h3>보드 스타일 · 디자인 토큰</h3>
      ${selectField('palette', '팔레트', Object.fromEntries(Object.entries(C.PALETTES).map(([k, v]) => [k, v.label])))}
      <div class="palette-swatches">${swatches}</div>
      <div class="hex-token-grid" id="inspector-hex-grid">
        ${hexRowsHtml}
      </div>
      ${hasCustomHex ? `<button type="button" data-action="reset-board-custom-palette" style="width:100%;margin-top:4px;font-size:11.5px;">프리셋 기본 HEX 복원</button>` : ''}
      ${selectField('face', '서체 조합', Object.fromEntries(Object.entries(C.FACES).map(([k, v]) => [k, v.label])))}
      <div class="custom-font-row">
        <button type="button" data-action="load-local-font" style="width:100%;font-size:11.5px;" title="로컬에 설치된 Paperlogy 등 .woff2/.ttf 서체 파일을 브라우저 세션에 즉시 로드합니다.">로컬 서체 로드 (.woff2 / .ttf)</button>
        ${loadedFonts.length ? `<div class="custom-font-chips">${loadedFonts.map(f => `<span class="custom-font-chip">${esc(f.family)} (${esc(f.filename)})</span>`).join('')}</div>` : ''}
      </div>
      <div class="field-grid">
        ${selectField('cornerStyle', '모서리 스타일', cornerOpts, defaultCorner)}
        ${selectField('strokeScale', '선 굵기 토큰', strokeOpts, 'normal')}
      </div>
      <div class="field-grid">
        ${selectField('cardPadding', '카드 여백', cardTypography.cardPadding, 'balanced')}
        ${selectField('cardLeading', '줄 간격', cardTypography.cardLeading, 'tight')}
      </div>
      <label>문단 래그 보정 (Good Rag)</label>
      ${renderRagModeControl(curRagMode, 'rag-mode-control')}
      ${inspectorRagAudit ? `<p id="rag-live-summary" class="rag-summary num">${esc(formatRagSummary(inspectorRagAudit))}</p>` : ''}
      <div class="field-grid">
        ${inputField('mm', '삽입 폭 (mm)', 'number')}
        ${selectField('dpi', 'PNG 해상도', { 150: '150 ppi', 300: '300 ppi', 600: '600 ppi' })}
      </div>
      <label class="check-line" title="94mm 이하 표 안 삽입 폭에서 가로 다열 도식을 2열·세로 적층으로 자동 재배치하고 최소 글자 7.5pt 이상을 보호합니다.">
        <input type="checkbox" id="inspector-reflow-chk" ${b.responsiveReflow !== false ? 'checked' : ''}> 표 안 자동 재배치 (75mm 반응형)
      </label>
      <label class="check-line"><input type="checkbox" data-path="showChecks" ${b.showChecks ? 'checked' : ''}> [확인필요] 강조 표시</label>
      <div class="row grow" style="margin-top:8px;">
        <button type="button" class="primary" data-action="open-master-tokens">마스터 일괄 동기화</button>
      </div>
      <div class="row grow" style="margin-top:5px;">
        <button type="button" data-action="open-ai-bridge" data-tab="brief">AI 수정 브리프</button>
        <button type="button" data-action="open-ai-bridge" data-tab="patch">AI 패치 적용</button>
      </div>
    </div>
    <div class="section">
      <details>
        <summary style="cursor:pointer;font-weight:600;font-size:13px;">JSON 소스 보기·편집</summary>
        <textarea id="json-source-box" class="json-box">${esc(JSON.stringify(b, null, 2))}</textarea>
        <div class="row grow" style="margin-top:6px;">
          <button type="button" data-action="json-copy">복사</button>
          <button type="button" class="primary" data-action="json-apply">JSON 적용</button>
        </div>
      </details>
    </div>`;

    return `<div class="wb-panel-head"><h2>인스펙터</h2><button type="button" data-action="toggle-inspector">접기</button></div>${body}`;
  }

  function renderRulers(mmWidth, mmHeight) {
    const hEl = $('ruler-h');
    const vEl = $('ruler-v');
    if (!hEl || !vEl) return;
    const hW = Math.max(200, Math.round(hEl.getBoundingClientRect().width || hEl.clientWidth || 800));
    const vH = Math.max(200, Math.round(vEl.getBoundingClientRect().height || vEl.clientHeight || 600));
    const pxPerMm = Math.max(1.5, (hW * 0.65 * zoom) / Math.max(60, mmWidth));
    const stepMm = pxPerMm < 3 ? 20 : 10;
    let hTicks = '';
    for (let mm = 0; mm * pxPerMm < hW; mm += stepMm) {
      const x = Math.round(24 + mm * pxPerMm);
      hTicks += `<line x1="${x}" y1="12" x2="${x}" y2="22" stroke="currentColor" stroke-width="1" opacity="0.45"/>`;
      if (mm % (stepMm * 2) === 0) hTicks += `<text x="${x + 2}" y="10" font-size="9" fill="currentColor" opacity="0.7">${mm}</text>`;
    }
    hEl.innerHTML = `<svg width="${hW}" height="22" viewBox="0,0,${hW},22">${hTicks}</svg>`;
    let vTicks = '';
    for (let mm = 0; mm * pxPerMm < vH; mm += stepMm) {
      const y = Math.round(24 + mm * pxPerMm);
      vTicks += `<line x1="12" y1="${y}" x2="22" y2="${y}" stroke="currentColor" stroke-width="1" opacity="0.45"/>`;
      if (mm % (stepMm * 2) === 0) vTicks += `<text x="2" y="${y + 8}" font-size="8.5" fill="currentColor" opacity="0.7">${mm}</text>`;
    }
    vEl.innerHTML = `<svg width="22" height="${vH}" viewBox="0,0,22,${vH}">${vTicks}</svg>`;
  }

  function getBaseRevisionBoard(b) {
    const revs = Array.isArray(b.revisions) ? b.revisions : [];
    const chosen = revs.find(r => r.id === diffBaseRevId) || revs[0];
    if (chosen?.snapshot) return { label: chosen.label, board: C.normalizeBoard(chosen.snapshot) };
    if (b.mailBase) return { label: '수정 전 기준', board: C.normalizeBoard(b.mailBase) };
    return { label: '현재 보드', board: copy(b) };
  }

  function renderReviewStage(grid, b) {
    const baseInfo = getBaseRevisionBoard(b);
    const diff = C.computeBoardDiff(baseInfo.board, b);
    const mail = C.buildRevisionMail({ ...b, mailBase: baseInfo.board });
    const revs = Array.isArray(b.revisions) ? b.revisions : [];
    const revSelect = revs.length
      ? `<select id="diff-base-select">${revs.map(r => `<option value="${esc(r.id)}"${(diffBaseRevId || revs[0].id) === r.id ? ' selected' : ''}>${esc(r.label)}</option>`).join('')}</select>`
      : '';
    const toolbar = `<div class="diff-toolbar">
      <div class="row">
        <strong>비교 기준:</strong> ${revSelect || `<span>${esc(baseInfo.label)}</span>`}
        <span class="muted">변경 ${diff.stats.total}건 (추가 ${diff.stats.added} · 수정 ${diff.stats.modified} · 삭제 ${diff.stats.removed})</span>
      </div>
      <div class="row">
        <button type="button" data-action="diff-view" data-view="side" aria-pressed="${diffView === 'side'}">나란히 보기</button>
        <button type="button" data-action="diff-view" data-view="slider" aria-pressed="${diffView === 'slider'}">분할 슬라이더</button>
        <button type="button" data-action="diff-view" data-view="variant" aria-pressed="${diffView === 'variant'}">레이아웃 2안</button>
      </div>
    </div>
    <div class="diff-notice" role="note">
      <span class="diff-notice-text">주황 점선 강조 표시는 화면 검수 전용이며 내보내기 SVG/PNG 파일에는 포함되지 않습니다.</span>
      <span class="row-nowrap">
        <button type="button" data-action="open-ai-bridge" data-tab="brief">AI 수정 브리프</button>
        <button type="button" data-action="open-ai-bridge" data-tab="patch">AI 패치 적용</button>
        <button type="button" data-action="open-export-preview">최종 출력 미리보기</button>
      </span>
    </div>`;

    const svgOpts = { asString: true, editing: false, showChecks: b.showChecks, grayscale: false };
    let visual = '';
    if (diffView === 'slider') {
      const baseSvg = C.renderBoardSVG(baseInfo.board, svgOpts);
      const currSvg = C.renderBoardSVG(b, svgOpts);
      const wStyle = (a4Preview ? b.mm / 210 * 100 : zoom * 78) + '%';
      visual = `<div class="canvas-col">
        <div class="canvas-label">왼쪽: ${esc(baseInfo.label)} · 오른쪽: 현재 시안 (${diffSplit}%)</div>
        <div class="diff-slider-stage diff-paper${grayscale ? ' grayscale' : ''}" id="diff-slider-stage" style="width:${wStyle};--diff-split:${diffSplit}%;">
          <div class="diff-slider-layer">${currSvg}</div>
          <div class="diff-slider-layer diff-slider-top">${baseSvg}</div>
          <div class="diff-slider-divider"></div>
        </div>
        <input type="range" id="diff-split-range" class="diff-slider-range" min="0" max="100" value="${diffSplit}" aria-label="전후 분할 비율">
      </div>`;
    } else {
      const pair = diffView === 'variant'
        ? (() => {
            const v = sceneMode(b)
              ? { labelA: '자유 배치', boardA: b, labelB: '구조 템플릿', boardB: { ...b, scene: { ...b.scene, enabled: false } } }
              : C.getVariantComparison(b);
            return [[v.labelA, v.boardA], [v.labelB, v.boardB]];
          })()
        : [[baseInfo.label, baseInfo.board], ['현재 시안 (v' + b.revision + ')', b]];
      const changedIds = new Set(diff.sceneChanges.filter(c => c.collection === 'nodes' && c.type !== 'removed').map(c => c.id));
      visual = `<div class="canvas-grid compare">${pair.map(([lbl, viewBoard], colIdx) => {
        let svgMarkup = C.renderBoardSVG(viewBoard, svgOpts);
        if (colIdx === 1 && changedIds.size && sceneMode(viewBoard)) {
          const badges = viewBoard.scene.nodes.filter(n => changedIds.has(n.id))
            .map(n => `<rect class="diff-node-badge" x="${n.x - 2}" y="${n.y - 2}" width="${n.w + 4}" height="${n.h + 4}" rx="6"/>`).join('');
          svgMarkup = svgMarkup.replace('</svg>', badges + '</svg>');
        }
        return `<div class="canvas-col">
          <div class="canvas-label">${esc(lbl)}</div>
          <div class="paper-wrap diff-paper${grayscale ? ' grayscale' : ''}" style="width:${Math.min(100, zoom * 100)}%;">${svgMarkup}</div>
        </div>`;
      }).join('')}</div>`;
    }

    const reviewRagAudit = (b.ragMode && b.ragMode !== 'off' && typeof C.auditBoardRag === 'function') ? C.auditBoardRag(b) : null;
    const reviewRagLine = reviewRagAudit
      ? `<p class="num" style="margin:6px 0;font-size:12.5px;color:#136350;font-weight:600;">Good Rag (${esc(cardTypography.ragMode[b.ragMode] || b.ragMode)}): ${esc(formatRagSummary(reviewRagAudit))} · 최대 자간 ${reviewRagAudit.maxTrackingUnits}/${reviewRagAudit.limitTrackingUnits}</p>`
      : '';
    const summaryHtml = `<div class="diff-summary-box">
      <h3>변경 요약 (${diff.summary.length}건)</h3>
      ${reviewRagLine}
      ${diff.summary.length ? `<ul>${diff.summary.map(s => `<li>${esc(s)}</li>`).join('')}</ul>` : '<p class="muted">기준 버전과 차이가 없습니다.</p>'}
      <details style="margin-top:8px;">
        <summary style="cursor:pointer;font-weight:600;font-size:12.5px;">수정 설명 메일 초안</summary>
        <label style="color:#43556a;">제목<input id="review-mail-subject" value="${esc(mail.subject)}" style="background:#f8fafc;color:#121c2d;"></label>
        <label style="color:#43556a;">본문<textarea id="review-mail-body" rows="5" style="background:#f8fafc;color:#121c2d;">${esc(mail.body)}</textarea></label>
        <div class="row" style="margin-top:6px;">
          <button type="button" data-action="copy-mail-subject">제목 복사</button>
          <button type="button" data-action="copy-mail-body" class="primary">본문 복사</button>
        </div>
      </details>
    </div>`;

    grid.className = '';
    grid.innerHTML = toolbar + visual + summaryHtml;
  }

  function renderSceneOverlays(svg) {
    svg.querySelector('[data-scene-overlay]')?.remove();
    const sc = activeScene();
    if (!sc || (mode !== 'layout' && !auditFocusIds.size)) return;
    const scale = Math.abs(svg.getScreenCTM()?.a || 1);
    const hs = 8 / scale;
    const ns = svg.namespaceURI;
    const el = (tag, attrs, textContent) => {
      const node = document.createElementNS(ns, tag);
      for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, String(v));
      if (textContent !== undefined) node.textContent = textContent;
      return node;
    };
    const group = el('g', { 'data-scene-overlay': '1' });

    // Audit highlight boxes
    if (auditFocusIds.size) {
      for (const nid of auditFocusIds) {
        const node = sc.nodes.find(n => n.id === nid);
        if (!node) continue;
        group.appendChild(el('rect', {
          class: 'scene-audit-highlight',
          x: Math.max(0, node.x - 3), y: Math.max(0, node.y - 3),
          width: node.w + 6, height: node.h + 6, rx: 4,
          'vector-effect': 'non-scaling-stroke'
        }));
      }
    }

    if (mode !== 'layout') {
      svg.appendChild(group);
      return;
    }

    // Group selection or group internal edit bounding frame
    if (editingGroupId) {
      const gb = groupBounds(sc, editingGroupId);
      if (gb) {
        group.appendChild(el('rect', {
          class: 'scene-group-editing-frame',
          x: Math.max(0, gb.x - 4), y: Math.max(0, gb.y - 4),
          width: gb.w + 8, height: gb.h + 8, rx: 6,
          'vector-effect': 'non-scaling-stroke'
        }));
      }
    } else if (selectedGroupId) {
      const gb = groupBounds(sc, selectedGroupId);
      if (gb) {
        group.appendChild(el('rect', {
          class: 'scene-group-frame',
          x: Math.max(0, gb.x - 2), y: Math.max(0, gb.y - 2),
          width: gb.w + 4, height: gb.h + 4, rx: 6,
          'vector-effect': 'non-scaling-stroke'
        }));
        const tagText = gb.label.slice(0, 20);
        const tagW = Math.min(180, Math.max(56, tagText.length * 8 + 14));
        const tagY = gb.y >= 20 ? gb.y - 18 : gb.y + 2;
        group.appendChild(el('rect', { class: 'scene-group-tag', x: Math.max(0, gb.x - 2), y: tagY, width: tagW, height: 15, rx: 3 }));
        group.appendChild(el('text', { class: 'scene-group-tag-text', x: Math.max(4, gb.x + 4), y: tagY + 11 }, tagText));
      }
    }

    // Multi-selection frames (skip individual boxes when a single group is selected)
    if (!selectedGroupId && selectedNodes.size >= 2) {
      for (const p of selectedNodes) {
        const picked = sceneItem(p);
        if (!picked || picked.collection !== 'nodes') continue;
        const { x, y, w, h } = picked.item;
        group.appendChild(el('rect', { class: 'scene-multi-frame', x, y, width: w, height: h, 'vector-effect': 'non-scaling-stroke' }));
      }
    }

    // Single node 8-direction handles (or active child inside group edit mode)
    const picked = sceneItem();
    if ((!selectedGroupId || editingGroupId) && selectedNodes.size <= 1 && picked?.collection === 'nodes') {
      const { item, path } = picked;
      const { x, y, w, h } = item;
      group.appendChild(el('rect', { class: 'scene-transform-frame', x, y, width: w, height: h, 'vector-effect': 'non-scaling-stroke' }));
      const handles = [
        ['nw', x, y, 'nwse-resize'], ['n', x + w / 2, y, 'ns-resize'], ['ne', x + w, y, 'nesw-resize'],
        ['e', x + w, y + h / 2, 'ew-resize'], ['se', x + w, y + h, 'nwse-resize'],
        ['s', x + w / 2, y + h, 'ns-resize'], ['sw', x, y + h, 'nesw-resize'], ['w', x, y + h / 2, 'ew-resize']
      ];
      for (const [dir, hx, hy, cur] of handles) {
        group.appendChild(el('rect', {
          'data-scene-handle': dir, 'data-path': path,
          x: hx - hs / 2, y: hy - hs / 2, width: hs, height: hs, rx: hs * 0.18,
          style: 'cursor:' + cur, 'vector-effect': 'non-scaling-stroke'
        }));
      }
    }

    // Edge via waypoint & labelAt direct drag handles
    if (picked?.collection === 'edges') {
      const { item, path } = picked;
      (item.via || []).forEach((pt, idx) => {
        group.appendChild(el('circle', {
          'data-scene-via': String(idx), 'data-path': path,
          cx: pt[0], cy: pt[1], r: hs * 0.7, 'vector-effect': 'non-scaling-stroke'
        }));
      });
      if (item.label?.trim()) {
        const indexed = new Map(sc.nodes.map(n => [n.id, n]));
        const fromBox = C.resolveSceneTarget ? C.resolveSceneTarget(sc, indexed, item.from) : indexed.get(item.from);
        const toBox = C.resolveSceneTarget ? C.resolveSceneTarget(sc, indexed, item.to) : indexed.get(item.to);
        const defPt = fromBox && toBox
          ? [(fromBox.x + fromBox.w / 2 + toBox.x + toBox.w / 2) / 2, (fromBox.y + fromBox.h / 2 + toBox.y + toBox.h / 2) / 2]
          : [300, 200];
        const lpt = item.labelAt || defPt;
        group.appendChild(el('rect', {
          'data-scene-label-handle': '1', 'data-path': path,
          x: lpt[0] - hs * 0.65, y: lpt[1] - hs * 0.65, width: hs * 1.3, height: hs * 1.3,
          rx: 2, 'vector-effect': 'non-scaling-stroke'
        }));
      }
    }

    // Smart alignment snap guides
    for (const guide of snapGuides) {
      group.appendChild(el('line', {
        class: 'scene-snap-guide',
        x1: guide.x1, y1: guide.y1, x2: guide.x2, y2: guide.y2,
        'vector-effect': 'non-scaling-stroke'
      }));
    }

    // Marquee selection box
    if (marquee) {
      const mx = Math.min(marquee.x0, marquee.x1);
      const my = Math.min(marquee.y0, marquee.y1);
      const mw = Math.abs(marquee.x1 - marquee.x0);
      const mh = Math.abs(marquee.y1 - marquee.y0);
      group.appendChild(el('rect', {
        class: 'scene-marquee', x: mx, y: my, width: mw, height: mh,
        'vector-effect': 'non-scaling-stroke'
      }));
    }

    svg.appendChild(group);
  }

  function renderCanvas() {
    const b = board();
    const grid = $('canvas-grid');
    if (!grid) return;
    const free = sceneMode(b);

    if (mode === 'review') {
      renderReviewStage(grid, b);
    } else {
      grid.className = 'canvas-grid' + (mode === 'copy' ? ' scene-copy-active' : '');
      const editing = mode !== 'review';
      const wrap = document.createElement('div');
      wrap.className = 'paper-wrap' + (grayscale && !tonerSim ? ' grayscale' : '') + (tonerSim ? ' toner-sim' : '') + (free ? ' scene-editable' : '');
      wrap.dataset.direction = b.hierarchy.direction;
      const svgEl = C.renderBoardSVG(b, { editing, selectedPath: free ? null : selected, showChecks: b.showChecks, grayscale: false });
      if (typeof svgEl === 'string') wrap.innerHTML = svgEl;
      else wrap.appendChild(svgEl);

      const svgDom = wrap.querySelector('svg');
      if (free && svgDom) {
        svgDom.querySelectorAll('[data-scene-node]').forEach(nodeEl => {
          const nid = nodeEl.dataset.sceneNode;
          if (hiddenLayerIds.has(nid)) nodeEl.style.display = 'none';
        });
        renderSceneOverlays(svgDom);
      }

      const col = document.createElement('div');
      col.className = 'canvas-col';
      if (stageViewMode === 'a4') {
        const sheet = document.createElement('div');
        sheet.className = 'a4-sheet a4-context-sheet' + (tonerSim ? ' toner-sheet' : '');
        sheet.style.width = (zoom * 100) + '%';
        sheet.style.maxWidth = Math.round(794 * zoom) + 'px';
        const bodyInner = document.createElement('div');
        bodyInner.className = 'a4-body-column';
        const figRatio = clamp((b.mm / 170) * 100, 28, 100);
        wrap.style.width = figRatio.toFixed(1) + '%';
        bodyInner.innerHTML = `<div class="a4-doc-header">
            <span>보고서 본문 맥락 프리뷰 (A4 210mm · 좌우 여백 20mm · 본문 170mm)</span>
            <span class="num">${esc(b.mm)}mm 삽입</span>
          </div>
          <h4 class="a4-sim-h1">2. 추진 체계 및 단계별 실행 방안</h4>
          <p class="a4-sim-p">본 절에서는 핵심 업무의 단계별 절차를 표준화하고, 보고서 본문 폭(170mm) 기준 10pt 문단 사이에 도식을 삽입했을 때의 실제 시각 균형과 글자 가독성을 점검합니다. 아래 도식은 현재 설정된 삽입 폭(${esc(b.mm)}mm)의 실물 비율로 배치됩니다.</p>`;
        const figWrap = document.createElement('div');
        figWrap.className = 'a4-fig-slot';
        figWrap.appendChild(wrap);
        const cap = document.createElement('div');
        cap.className = 'a4-fig-caption';
        cap.textContent = '<그림 1> ' + (b.title || '도식') + ' (' + b.mm + 'mm · ' + (b.mm <= 94 ? '소폭/표 안' : b.mm <= 134 ? '중폭' : 'A4 전폭') + ')';
        figWrap.appendChild(cap);
        bodyInner.appendChild(figWrap);
        const tailP = document.createElement('p');
        tailP.className = 'a4-sim-p';
        tailP.textContent = '도식 하단 본문 문단과의 여백 및 굵기 대비를 함께 확인한 뒤, 필요 시 흑백 토너 시뮬레이션을 켜서 레이저 인쇄 시 옅은 배경과 테두리가 선명하게 구분되는지 점검할 수 있습니다.';
        bodyInner.appendChild(tailP);
        sheet.appendChild(bodyInner);
        col.appendChild(sheet);
      } else if (stageViewMode === 'table-cell') {
        const sheet = document.createElement('div');
        sheet.className = 'table-cell-sheet' + (tonerSim ? ' toner-sheet' : '');
        sheet.style.width = (zoom * 100) + '%';
        sheet.style.maxWidth = Math.round(794 * zoom) + 'px';
        const cellMm = clamp(b.mm, 60, 170);
        const labelColPct = cellMm <= 95 ? 24 : 18;
        const figColPct = Math.min(100 - labelColPct - (cellMm <= 95 ? 24 : 0), Math.max(40, (cellMm / 170) * 100));
        const rightColPct = Math.max(0, 100 - labelColPct - figColPct);
        wrap.style.width = '100%';
        sheet.innerHTML = `<div class="a4-doc-header">
            <span>HWPX 표 셀 삽입 맥락 프리뷰 (본문 표 170mm · 셀 폭 ${esc(cellMm)}mm · 안여백 2mm 가이드)</span>
            <span class="num">${b.mm <= 94 && b.responsiveReflow !== false ? '표 안 반응형 활성' : '원본 폭 축소'}</span>
          </div>
          <p class="a4-sim-p" style="margin-bottom:10px;">보고서 표 안에 도식을 삽입할 때 셀 테두리, 2mm 안여백, 인접 텍스트 열과의 실제 크기 균형을 확인합니다.</p>
          <table class="sim-hwpx-table">
            <colgroup>
              <col style="width:${labelColPct.toFixed(1)}%;">
              <col style="width:${figColPct.toFixed(1)}%;">
              ${rightColPct >= 10 ? `<col style="width:${rightColPct.toFixed(1)}%;">` : ''}
            </colgroup>
            <thead>
              <tr>
                <th>구분</th>
                <th>핵심 추진 도식 (셀 폭 ${esc(cellMm)}mm)</th>
                ${rightColPct >= 10 ? '<th>주요 검토 사항</th>' : ''}
              </tr>
            </thead>
            <tbody>
              <tr>
                <td class="sim-hwpx-label"><strong>도식 요약</strong><div class="sim-hwpx-sub">표 안 삽입<br>${esc(cellMm)}mm 기준</div></td>
                <td class="sim-hwpx-fig-cell"><div class="sim-cell-guide"><div class="sim-cell-pad-tag">안여백 2mm · 셀 폭 ${esc(cellMm)}mm</div><div class="sim-cell-slot"></div></div></td>
                ${rightColPct >= 10 ? '<td class="sim-hwpx-note"><strong>인쇄 가독성 기준</strong><ul><li>최소 글자 7.5pt 이상 확보</li><li>선 굵기 0.5pt 이상 유지</li><li>흑백 인쇄 시 명도 구분</li></ul></td>' : ''}
              </tr>
              <tr>
                <td class="sim-hwpx-label"><strong>후속 조치</strong></td>
                <td colspan="${rightColPct >= 10 ? 2 : 1}" class="sim-hwpx-note">표 셀 내부 여백(2mm)을 침범하지 않도록 자동 재배치된 결과를 확인한 뒤 PNG(300dpi) 또는 초경량 HWPX SVG로 출력합니다.</td>
              </tr>
            </tbody>
          </table>`;
        sheet.querySelector('.sim-cell-slot')?.appendChild(wrap);
        col.appendChild(sheet);
      } else {
        wrap.style.width = (zoom * 100) + '%';
        col.appendChild(wrap);
      }
      grid.innerHTML = '';
      grid.appendChild(col);
    }

    try {
      const m = C.analyzePrintMetrics(b);
      renderRulers(m.widthMm, m.heightMm);
      const tierLbl = m.reflowActive
        ? `표 안 반응형(${m.widthMm.toFixed(0)}mm)`
        : ({ mini: '미니', medium: '중폭', full: '전폭' }[m.tier] || '');
      const bwWarnCount = m.bwContrast?.issueCount || 0;
      const bwTag = (tonerSim || grayscale || bwWarnCount > 0)
        ? (bwWarnCount > 0
          ? ` <span class="warning">· 흑백 명도차 경고 ${bwWarnCount}건</span>`
          : ' <span class="ok">· 흑백 대비 통과</span>')
        : '';
      const reflowTag = m.reflowActive && m.reflowNote ? ` · ${esc(m.reflowNote)}` : '';
      const tb = m.textBalance || { ok: true, issueCount: 0, imbalanceCount: 0, safeMarginCount: 0, statusLabel: '균형 양호', issues: [] };
      const statusPillHtml = m.warnings.length
        ? ` <button type="button" class="metrics-warn-btn" data-action="open-balance-preflight">· ${m.warnings.map(esc).join(' · ')}</button>`
        : tb.issueCount > 0
          ? ` <button type="button" class="metrics-warn-btn" data-action="open-balance-preflight">· ${esc(tb.statusLabel)}</button>`
          : ' <span class="ok">· 인쇄 적합</span>';
      $('metrics').innerHTML = `<span class="num">${esc(tierLbl)}${reflowTag} · ${m.widthMm.toFixed(0)}×${m.heightMm.toFixed(1)}mm · ${m.pxW}×${m.pxH}px · 최소 글자 ${m.minFontPt.toFixed(1)}pt · 최소 선 ${m.minStrokePt.toFixed(2)}pt</span>${statusPillHtml}${bwTag}`;
      const balBar = $('balance-tip-bar');
      if (balBar) {
        if (tb.issueCount > 0 && mode !== 'review') {
          const topIssue = tb.issues[0];
          balBar.hidden = false;
          balBar.innerHTML = `<div class="balance-tip-main">
            <span class="balance-tip-badge">${esc(tb.statusLabel)}</span>
            <strong>${esc(topIssue.locationLabel)}</strong>
            <span class="num muted">(현재 ${topIssue.currentChars}자 / 권장 ${topIssue.recommendedChars}자)</span>
            <span class="balance-tip-text">${esc(topIssue.tip)}</span>
          </div>
          <div class="row-nowrap">
            <button type="button" class="primary" data-action="focus-balance-path" data-path="${esc(topIssue.path)}">위치 이동</button>
            <button type="button" data-action="open-balance-preflight">전체 가이드 (${tb.issueCount})</button>
          </div>`;
        } else {
          balBar.hidden = true;
          balBar.innerHTML = '';
        }
      }
      const pBar = $('print-sim-bar');
      if (pBar) {
        if ((m.reflowActive || tonerSim) && mode !== 'review') {
          pBar.hidden = false;
          const parts = [];
          if (m.reflowActive) {
            parts.push(`<span class="psim-pill ok">표 안 반응형(${m.widthMm.toFixed(0)}mm) · ${esc(m.reflowNote)} · 최소 글자 ${m.minFontPt.toFixed(1)}pt · ${m.warnings.length ? '점검 필요' : '인쇄 적합'}</span>`);
          }
          if (tonerSim) {
            parts.push(`<span class="psim-pill ${bwWarnCount > 0 ? 'warn' : 'ok'}">300dpi 흑백 토너 시뮬레이션 · ${bwWarnCount > 0 ? `명도차 경고 ${bwWarnCount}건 (<3.0:1)` : `명도 대비 통과 (최소 ${m.bwContrast.minRatio.toFixed(1)}:1)`}</span>`);
          }
          pBar.innerHTML = `<div class="row">${parts.join('')}</div><span class="muted" style="font-size:11px;">시뮬레이션 오버레이는 내보내기 파일에 포함되지 않습니다.</span>`;
        } else {
          pBar.hidden = true;
        }
      }
    } catch (_) {}

    $('zoom-label').textContent = Math.round(zoom * 100) + '%';
    $('undo-btn').disabled = !undo.length;
    $('redo-btn').disabled = !redo.length;
    mount.querySelectorAll('[data-action="set-stage-view"]').forEach(btn => {
      btn.setAttribute('aria-pressed', String(btn.dataset.view === stageViewMode));
    });
    const reflowChk = $('reflow-chk');
    if (reflowChk) {
      reflowChk.checked = b.responsiveReflow !== false;
      reflowChk.disabled = free;
    }
    $('compact-chk').checked = b.scaleMode === 'compact';
    $('gray-chk').checked = grayscale;
    const tonerChk = $('toner-chk');
    if (tonerChk) tonerChk.checked = tonerSim;
    $('snap-chk').checked = gridSnap;
    $('snap-wrap').hidden = !free || mode !== 'layout';
    const gBar = $('group-edit-bar');
    if (gBar) {
      if (free && mode === 'layout' && editingGroupId) {
        gBar.hidden = false;
        gBar.innerHTML = `<span>그룹 편집 중: <strong>${esc(groupLabelOf(b.scene, editingGroupId))}</strong> · Esc로 나가기</span>
          <button type="button" data-action="exit-group-edit">그룹 나가기 (Esc)</button>`;
      } else {
        gBar.hidden = true;
      }
    }
    const mBar = $('morph-quickbar');
    if (mBar) {
      if (!free && mode !== 'review') {
        mBar.hidden = false;
        mBar.innerHTML = `<span class="morph-quick-label">형태 즉시 전환 <span class="muted">(문구 유지 · ${esc(getMorphItemCount(b))}항목)</span></span>
          ${renderMorphChipsHtml(b, true)}`;
      } else {
        mBar.hidden = true;
      }
    }
    const rBar = $('scene-restore-bar');
    if (rBar) {
      if (free && mode !== 'review') {
        const preBakeRev = C.findPreBakeRevision(b);
        const noPreBakeTip = 'SVG 임포트 또는 기본 조판 보드에는 Bake 전 구조 원본이 없습니다. 구조 보기로 전환해 구조 편집을 열 수 있습니다.';
        rBar.hidden = false;
        rBar.innerHTML = preBakeRev
          ? `<span class="scene-restore-msg">자유 배치(Bake) 편집 중 · 변환 직전 구조 원본이 버전 이력에 백업되어 있습니다.</span>
             <button type="button" class="primary" data-action="restore-pre-bake">구조 원본 복원</button>`
          : `<span class="scene-restore-msg">자유 배치 모드 (${b.sourceMeta?.format === 'svg' ? 'SVG 임포트 보드' : '조판 예시 보드'}) · Bake 전 구조 원본 없음</span>
             <span class="row-nowrap">
               <button type="button" disabled title="${esc(noPreBakeTip)}">구조 원본 복원</button>
               <button type="button" data-action="scene-to-template">구조 보기로 전환</button>
             </span>`;
      } else {
        rBar.hidden = true;
      }
    }
    const mmSel = $('mm-select');
    if (mmSel) mmSel.value = [75, 90, 120, 160, 170].includes(b.mm) ? String(b.mm) : 'custom';
  }

  function renderModal() {
    const rootEl = $('wb-modal-root');
    if (!rootEl) return;
    if (!activeModal) {
      rootEl.innerHTML = '';
      rootEl.hidden = true;
      return;
    }
    rootEl.hidden = false;
    const b = board();
    if (activeModal === 'bake-confirm') {
      rootEl.innerHTML = `<div class="wb-modal-backdrop" data-modal-backdrop="1">
        <div class="wb-modal" role="dialog" aria-modal="true" aria-labelledby="modal-title-bake">
          <div class="wb-modal-head">
            <h2 id="modal-title-bake">정밀 조판(자유 배치)으로 변환</h2>
            <button type="button" data-action="close-modal" aria-label="닫기">닫기</button>
          </div>
          <div class="wb-modal-body">
            <p>정밀 조판(자유 배치)으로 변환하면 현재 도식 요소를 개별 이동·크기 조절할 수 있습니다. 변환 직전의 구조 편집 상태는 버전 이력에 자동 백업되어 언제든 복원할 수 있습니다.</p>
            <p class="muted">복원은 정밀 조판 상단 배너 또는 좌측 레이어 드로어의 「구조 원본 복원」 버튼으로 언제든 실행할 수 있습니다.</p>
          </div>
          <div class="wb-modal-foot">
            <button type="button" data-action="close-modal">취소</button>
            <button type="button" class="primary" data-action="confirm-bake">자유 배치로 변환(Bake)</button>
          </div>
        </div>
      </div>`;
      return;
    }
    if (activeModal === 'restore-confirm') {
      const rev = C.findPreBakeRevision(b);
      rootEl.innerHTML = `<div class="wb-modal-backdrop" data-modal-backdrop="1">
        <div class="wb-modal" role="dialog" aria-modal="true" aria-labelledby="modal-title-restore">
          <div class="wb-modal-head">
            <h2 id="modal-title-restore">구조 원본으로 복원</h2>
            <button type="button" data-action="close-modal" aria-label="닫기">닫기</button>
          </div>
          <div class="wb-modal-body">
            <p>Bake 직전에 자동 백업된 구조 편집 원본(${esc(rev?.label || 'Bake 전 구조 원본')})으로 되돌리고 구조 편집 모드로 복귀합니다.</p>
            <p class="muted">복원 후에도 실행 취소(⌘Z)로 직전 자유 배치 상태를 되돌릴 수 있습니다.</p>
          </div>
          <div class="wb-modal-foot">
            <button type="button" data-action="close-modal">취소</button>
            <button type="button" class="primary" data-action="confirm-restore-pre-bake">구조 원본 복원</button>
          </div>
        </div>
      </div>`;
      return;
    }
    if (activeModal === 'export-preview') {
      let exportedSvg = '';
      let errorMsg = '';
      let metrics = null;
      let irEmbedded = false;
      let profileAnalysis = null;
      try {
        const scr = C.screenProject({ boards: [b] }, { mode: screeningMode });
        if (!scr.ok) throw new Error('개인정보 차단 항목이 있어 출력할 수 없습니다. 프리플라이트 검수에서 확인해 주세요.');
        const svgEl = C.renderBoardSVG(b, { editing: false, showChecks: b.showChecks, grayscale });
        metrics = C.analyzePrintMetrics(b, svgEl);
        if (typeof C.analyzeSvgProfiles === 'function') {
          profileAnalysis = C.analyzeSvgProfiles(b, svgEl, { grayscale, embedIR: embedIROnExport, screeningMode });
          exportedSvg = profileAnalysis.profiles[svgProfile]?.svg || profileAnalysis.profiles['used-weights'].svg;
        } else {
          exportedSvg = C.serializeSVGForExport(b, svgEl, { grayscale, embedIR: embedIROnExport, svgProfile, screeningMode });
        }
        irEmbedded = exportedSvg.includes('data-diff-plate-ir="v1"');
      } catch (err) {
        errorMsg = err?.message || '최종 출력 미리보기를 생성할 수 없습니다.';
      }
      const activeProf = profileAnalysis?.profiles?.[svgProfile];
      const fullProf = profileAnalysis?.profiles?.['full-embed'];
      const sizeKb = activeProf ? activeProf.kbLabel : (exportedSvg ? (new Blob([exportedSvg]).size / 1024).toFixed(1) + ' KB' : '0.0 KB');
      const hasFontEmbed = exportedSvg.includes('font-face');
      const inlineSvg = exportedSvg ? exportedSvg.replace(/^<\?xml[^>]*>\s*/, '') : '';
      const savingsSummary = activeProf && fullProf && svgProfile !== 'full-embed'
        ? `전체 폰트 ${fullProf.kbLabel} → ${activeProf.kbLabel} (-${activeProf.savingsVsFullPct.toFixed(1)}%)`
        : activeProf ? `현재 ${activeProf.kbLabel} (전체 폰트 기준)` : '';
      const profileCardsHtml = profileAnalysis ? ['used-weights', 'hwpx-lite', 'full-embed'].map(pid => {
        const p = profileAnalysis.profiles[pid];
        const saveLabel = pid === 'full-embed' ? '기준 원본' : `-${p.savingsVsFullPct.toFixed(1)}%`;
        return `<button type="button" class="svg-prof-card" data-action="set-svg-profile" data-profile="${esc(pid)}" aria-pressed="${svgProfile === pid}">
          <div class="svg-prof-head">
            <strong>${esc(p.label)}</strong>
            <span class="svg-prof-save num">${esc(saveLabel)}</span>
          </div>
          <div class="svg-prof-size num">${esc(p.kbLabel)} · ${p.hasIR ? 'IR 포함' : '순수 벡터'}</div>
        </button>`;
      }).join('') : '';
      rootEl.innerHTML = `<div class="wb-modal-backdrop" data-modal-backdrop="1">
        <div class="wb-modal wb-modal-wide" role="dialog" aria-modal="true" aria-labelledby="modal-title-export-preview">
          <div class="wb-modal-head">
            <h2 id="modal-title-export-preview">최종 출력 미리보기</h2>
            <button type="button" data-action="close-modal" aria-label="닫기">닫기</button>
          </div>
          <div class="wb-modal-body">
            ${errorMsg
              ? `<p class="preflight-issue">${esc(errorMsg)}</p>`
              : `<div class="export-preview-meta">
                  <span class="export-meta-pill"><strong>삽입 크기</strong>${metrics.widthMm.toFixed(0)} × ${metrics.heightMm.toFixed(1)} mm</span>
                  <span class="export-meta-pill"><strong>PNG 해상도</strong>${metrics.pxW} × ${metrics.pxH} px (${b.dpi} ppi)</span>
                  <span class="export-meta-pill"><strong>SVG 예상 용량</strong>${esc(sizeKb)}</span>
                  <span class="export-meta-pill"><strong>폰트 임베딩</strong>${hasFontEmbed ? '포함 (Freesentation)' : '초경량 폴백 서체'}</span>
                  <span class="export-meta-pill"><strong>출력 색상</strong>${grayscale ? '흑백 (dp-grayscale)' : '컬러'}</span>
                  <span class="export-meta-pill ${irEmbedded ? 'ir-on' : 'ir-off'}"><strong>스마트 라운드트립</strong>${irEmbedded ? 'IR 내장 활성' : '순수 이미지 출력'}</span>
                </div>
                ${profileCardsHtml ? `<div class="svg-diet-box">
                  <div class="svg-diet-head">
                    <strong>SVG 최적화 프로파일 (스마트 SVG 다이어트)</strong>
                    <span class="svg-diet-metric num">${esc(savingsSummary)}</span>
                  </div>
                  <div class="svg-prof-grid" role="group" aria-label="SVG 최적화 프로파일">${profileCardsHtml}</div>
                  <p class="svg-diet-note">${esc(activeProf?.desc || '')}</p>
                </div>` : ''}
                <div class="export-ir-bar">
                  <label class="check-line" style="margin:0;">
                    <input type="checkbox" id="preview-export-ir-chk" ${embedIROnExport ? 'checked' : ''}>
                    <span><strong>재편집 원본(IR) 자동 내장</strong> · 내보낸 PNG/SVG를 다시 끌어다 놓으면 원본 구조가 100% 복원됩니다.</span>
                  </label>
                  <span class="ir-badge ${embedIROnExport ? 'on' : 'off'}">${embedIROnExport ? 'ON' : 'OFF'}</span>
                </div>
                <p class="muted" style="margin-bottom:8px;">실제 내보내기 SVG 그대로 표시됩니다. 검수용 주황 점선·선택 핸들·토너 시뮬레이션 오버레이는 포함되지 않습니다.</p>
                <div class="export-preview-stage">
                  <div class="export-preview-paper" id="export-preview-paper">${inlineSvg}</div>
                </div>`}
          </div>
          <div class="wb-modal-foot">
            ${errorMsg ? '' : `
              <button type="button" class="primary" data-action="export-svg">SVG 다운로드 (${esc(activeProf?.shortLabel || '최적화')})</button>
              <button type="button" class="primary" data-action="export-png">PNG 다운로드</button>
              <button type="button" data-action="copy-png">클립보드 PNG 복사</button>
            `}
            <button type="button" data-action="close-modal">닫기</button>
          </div>
        </div>
      </div>`;
      return;
    }
    if (activeModal === 'text-to-plate') {
      ttpCachedResult = buildTtpResult(ttpInputText);
      const examples = C.TEXT_TO_PLATE_EXAMPLES || [];
      rootEl.innerHTML = `<div class="wb-modal-backdrop" data-modal-backdrop="1">
        <div class="wb-modal wb-modal-ttp" role="dialog" aria-modal="true" aria-labelledby="modal-title-ttp">
          <div class="wb-modal-head">
            <div class="row">
              <h2 id="modal-title-ttp">원고 → 도식 자동 제안</h2>
              <span class="ir-badge on">로컬 즉시 분석 · 3안 제안</span>
            </div>
            <button type="button" data-action="close-modal" aria-label="닫기">닫기</button>
          </div>
          <div class="wb-modal-body ttp-modal-body">
            <div class="ttp-layout">
              <div class="ttp-left">
                <div class="ttp-sec-title">합성 예시 원고 원클릭 불러오기</div>
                <div class="ttp-example-chips">
                  ${examples.map(ex => `<button type="button" data-action="ttp-example" data-example-id="${esc(ex.id)}">${esc(ex.label)}</button>`).join('')}
                </div>
                <label class="ttp-input-label" for="ttp-input">원고 붙여넣기 (번호 목록 · 개조식 · 화살표 · AS-IS/TO-BE · 표)</label>
                <textarea id="ttp-input" class="ttp-textarea" rows="12" placeholder="예: 1. 현황 진단 -> 병목 식별&#10;2. 표준 설계 -> 절차 정립&#10;3. 시범 적용 -> 효과 검증">${esc(ttpInputText)}</textarea>
                <div id="ttp-analysis-bar" class="ttp-analysis-bar">${renderTtpAnalysisHtml(ttpCachedResult, ttpInputText)}</div>
              </div>
              <div class="ttp-right">
                <div class="ttp-sec-title">실시간 도식 3안 미리보기</div>
                <div id="ttp-proposals-wrap" class="ttp-proposals-grid">${renderTtpProposalsHtml(ttpCachedResult)}</div>
              </div>
            </div>
          </div>
        </div>
      </div>`;
      return;
    }
    if (activeModal === 'master-tokens') {
      if (!masterDraft) {
        const fallbackCorner = typeof C.resolveBoardCornerStyle === 'function'
          ? C.resolveBoardCornerStyle(b)
          : (b.cornerStyle || C.PALETTES?.[b.palette]?.defaultCornerStyle || 'balanced');
        masterDraft = typeof C.extractMasterTokens === 'function'
          ? C.extractMasterTokens(project, b)
          : { palette: b.palette, customPalette: b.customPalette || null, face: b.face, cornerStyle: fallbackCorner, strokeScale: b.strokeScale || 'normal', mm: b.mm, dpi: b.dpi, svgProfile, cardPadding: b.cardPadding || 'balanced', cardLeading: b.cardLeading || 'tight' };
      }
      const mPal = typeof C.resolveBoardPalette === 'function'
        ? C.resolveBoardPalette({ palette: masterDraft.palette, customPalette: masterDraft.customPalette })
        : (C.PALETTES[masterDraft.palette] || C.PALETTES.cobalt);
      const palFields = C.PALETTE_EDIT_FIELDS || [];
      const hexEditorHtml = palFields.map(f => {
        const hv = String(mPal[f.key] || '#000000').toUpperCase();
        return `<div class="hex-token-row">
          <span class="hex-token-label">${esc(f.label)}</span>
          <div class="hex-token-inputs">
            <input type="color" data-master-hex-picker="${esc(f.key)}" value="${isHex(hv) ? hv.toLowerCase() : '#1e56a8'}">
            <input type="text" class="hex-code-input num" data-master-hex-input="${esc(f.key)}" value="${esc(hv)}" maxlength="7" spellcheck="false">
          </div>
        </div>`;
      }).join('');
      const dash = typeof C.evaluateWorkspacePreflight === 'function'
        ? C.evaluateWorkspacePreflight(project, { svgProfile: masterDraft.svgProfile || svgProfile, embedIR: embedIROnExport, screeningMode })
        : { total: project.boards.length, green: project.boards.length, amber: 0, red: 0, rows: [] };
      const dashRowsHtml = dash.rows.map(r => `<tr>
        <td class="num">${esc(r.seq)}</td>
        <td><button type="button" class="dash-board-jump" data-action="master-jump-board" data-id="${esc(r.boardId)}">${esc(r.title)}</button></td>
        <td><span class="tl-pill tl-${esc(r.status)}"><span class="tl-dot" aria-hidden="true"></span>${esc(r.statusLabel)}</span></td>
        <td class="num">${r.widthMm}mm</td>
        <td class="num">${r.minFontPt.toFixed(1)}pt</td>
        <td class="num">${esc(r.svgKbLabel)}</td>
      </tr>`).join('');
      const cornerOpts = Object.entries(C.CORNER_STYLES || {}).map(([k, v]) => `<option value="${esc(k)}"${masterDraft.cornerStyle === k ? ' selected' : ''}>${esc(v.label)}</option>`).join('');
      const strokeOpts = Object.entries(C.STROKE_SCALES || {}).map(([k, v]) => `<option value="${esc(k)}"${masterDraft.strokeScale === k ? ' selected' : ''}>${esc(v.label)}</option>`).join('');
      const palOpts = Object.entries(C.PALETTES).map(([k, v]) => `<option value="${esc(k)}"${masterDraft.palette === k ? ' selected' : ''}>${esc(v.label)}</option>`).join('');
      const faceOpts = Object.entries(C.FACES).map(([k, v]) => `<option value="${esc(k)}"${masterDraft.face === k ? ' selected' : ''}>${esc(v.label)}</option>`).join('');
      const profOpts = Object.entries(C.SVG_PROFILES || {}).map(([k, v]) => `<option value="${esc(k)}"${(masterDraft.svgProfile || svgProfile) === k ? ' selected' : ''}>${esc(v.label)}</option>`).join('');
      rootEl.innerHTML = `<div class="wb-modal-backdrop" data-modal-backdrop="1">
        <div class="wb-modal wb-modal-wide wb-modal-master" role="dialog" aria-modal="true" aria-labelledby="modal-title-master">
          <div class="wb-modal-head">
            <div class="row">
              <h2 id="modal-title-master">마스터 디자인 토큰 · 일괄 납품</h2>
              <span class="ir-badge on">워크스페이스 ${project.boards.length}개 보드</span>
            </div>
            <button type="button" data-action="close-modal" aria-label="닫기">닫기</button>
          </div>
          <div class="wb-modal-body master-modal-body">
            <div class="master-grid">
              <div class="master-col">
                <div class="ttp-sec-title">1. 마스터 디자인 토큰 (전체 보드 동기화)</div>
                <label>공식 팔레트 프리셋<select id="master-palette-sel">${palOpts}</select></label>
                <div class="palette-swatches" style="margin-bottom:6px;">
                  ${[mPal.primary, mPal.secondary, mPal.accent, mPal.tint, mPal.headerTint || mPal.tint, mPal.border].map(c => `<span style="background:${c};" title="${esc(c)}"></span>`).join('')}
                </div>
                <div class="hex-token-grid">${hexEditorHtml}</div>
                <label style="margin-top:8px;">서체 조합<select id="master-face-sel">${faceOpts}</select></label>
                <div class="field-grid">
                  <label>모서리 스타일<select id="master-corner-sel">${cornerOpts}</select></label>
                  <label>선 굵기 토큰<select id="master-stroke-sel">${strokeOpts}</select></label>
                </div>
                <div class="field-grid">
                  <label>기본 삽입 폭 (mm)<input type="number" id="master-mm-input" min="60" max="350" value="${esc(masterDraft.mm)}"></label>
                  <label>SVG 최적화 프로파일<select id="master-svg-prof-sel">${profOpts}</select></label>
                </div>
                <div class="row grow" style="margin-top:10px;">
                  <button type="button" class="primary" id="master-apply-all-btn" data-action="master-apply-all">전체 보드 일괄 적용 (${project.boards.length}개)</button>
                  <button type="button" data-action="master-reset-custom-hex">HEX 초기화</button>
                </div>
              </div>
              <div class="master-col">
                <div class="ttp-sec-title">2. 전체 보드 프리플라이트 신호등 &amp; ZIP 일괄 납품</div>
                <div class="tl-summary-bar">
                  <span class="tl-pill tl-green"><span class="tl-dot"></span>인쇄 적합 ${dash.green}</span>
                  <span class="tl-pill tl-amber"><span class="tl-dot"></span>주의 ${dash.amber}</span>
                  <span class="tl-pill tl-red"><span class="tl-dot"></span>차단·PII ${dash.red}</span>
                </div>
                <div class="dash-table-wrap">
                  <table class="preflight-table master-dash-table">
                    <thead><tr><th>#</th><th>보드 제목</th><th>상태</th><th>폭</th><th>최소 글자</th><th>SVG</th></tr></thead>
                    <tbody>${dashRowsHtml}</tbody>
                  </table>
                </div>
                <div class="zip-delivery-box">
                  <div class="row" style="justify-content:space-between;">
                    <strong>원클릭 납품 번들 (.zip)</strong>
                    <span class="muted num">${esc(C.SVG_PROFILES?.[masterDraft.svgProfile || svgProfile]?.shortLabel || '최적화')} · IR ${embedIROnExport ? 'ON' : 'OFF'}</span>
                  </div>
                  <p class="muted" style="margin:4px 0 6px;">그림01_&lt;제목&gt;.svg 형식으로 자동 넘버링·파일명 위생 정리 후 단일 ZIP으로 다운로드합니다.</p>
                  <div class="row" style="gap:12px;margin-bottom:8px;">
                    <label class="check-line" style="margin:0;"><input type="checkbox" id="zip-manifest-chk" ${zipIncludeManifest ? 'checked' : ''}> manifest.json 포함</label>
                    <label class="check-line" style="margin:0;"><input type="checkbox" id="zip-png-chk" ${zipIncludePng ? 'checked' : ''}> PNG(300dpi) 함께 포함</label>
                  </div>
                  <button type="button" class="primary" id="master-zip-download-btn" data-action="download-delivery-zip" style="width:100%;" ${dash.red > 0 ? 'disabled title="차단(PII/오류) 항목을 먼저 해소해 주세요."' : ''}>ZIP 일괄 납품 다운로드 (${project.boards.length}종)</button>
                </div>
              </div>
            </div>
          </div>
          <div class="wb-modal-foot">
            <button type="button" data-action="close-modal">닫기</button>
          </div>
        </div>
      </div>`;
      return;
    }
    if (activeModal === 'ai-bridge') {
      const briefRes = typeof C.buildAiEditBrief === 'function'
        ? C.buildAiEditBrief(b, { request: aiBriefRequest })
        : { ok: false, prompt: '', approxTokens: 0, maskedCount: 0 };
      let diffHtml = '';
      if (aiPatchPreview) {
        if (!aiPatchPreview.ok) {
          diffHtml = `<p class="preflight-issue" style="margin-top:8px;">${esc(aiPatchPreview.error || '패치를 분석할 수 없습니다.')}</p>`;
        } else {
          const beforeSvg = C.renderBoardSVG(b, { asString: true, editing: false, showChecks: b.showChecks });
          const afterSvg = C.renderBoardSVG(aiPatchPreview.candidateBoard, { asString: true, editing: false, showChecks: aiPatchPreview.candidateBoard.showChecks });
          const changeRows = aiPatchPreview.fieldChanges.length
            ? aiPatchPreview.fieldChanges.map(ch => `<tr>
                <td><strong>${esc(ch.label)}</strong></td>
                <td class="diff-before-cell">${esc(ch.before || '(없음)')}</td>
                <td class="diff-after-cell">${esc(ch.after || '(삭제)')}</td>
              </tr>`).join('')
            : '<tr><td colspan="3" class="muted">변경된 항목이 없습니다.</td></tr>';
          diffHtml = `<div class="ai-diff-preview" id="ai-patch-diff-preview">
            <div class="ai-diff-head">
              <strong>Visual Diff 미리보기 (${aiPatchPreview.fieldChanges.length}건 변경 · ${aiPatchPreview.inputType === 'svg' ? 'Layer SVG' : 'JSON 패치'})</strong>
              <span class="ir-badge on">수락 전까지 원본 유지</span>
            </div>
            <div class="ai-diff-visual-grid">
              <div class="ai-diff-pane">
                <div class="ai-diff-pane-label">변경 전 (현재 보드)</div>
                <div class="ai-diff-paper">${beforeSvg}</div>
              </div>
              <div class="ai-diff-pane">
                <div class="ai-diff-pane-label">변경 후 (AI 패치 제안)</div>
                <div class="ai-diff-paper">${afterSvg}</div>
              </div>
            </div>
            <div class="ai-diff-table-wrap">
              <table class="preflight-table">
                <thead><tr><th>변경 위치</th><th>변경 전</th><th>변경 후</th></tr></thead>
                <tbody>${changeRows}</tbody>
              </table>
            </div>
            <div class="row grow" style="margin-top:10px;">
              <button type="button" data-action="ai-patch-reject">거절 (원본 유지)</button>
              <button type="button" class="primary" id="ai-patch-accept-btn" data-action="ai-patch-accept">변경 수락 (Undo 저장)</button>
            </div>
          </div>`;
        }
      }
      rootEl.innerHTML = `<div class="wb-modal-backdrop" data-modal-backdrop="1">
        <div class="wb-modal wb-modal-wide wb-modal-ai" role="dialog" aria-modal="true" aria-labelledby="modal-title-ai">
          <div class="wb-modal-head">
            <div class="row">
              <h2 id="modal-title-ai">AI 핑퐁 · 수정 브리프 &amp; 패치 Diff 수락</h2>
              <div class="stage-view-seg" role="tablist">
                <button type="button" data-action="ai-bridge-tab" data-tab="brief" aria-pressed="${aiBridgeTab === 'brief'}">1. 수정 브리프 복사</button>
                <button type="button" data-action="ai-bridge-tab" data-tab="patch" aria-pressed="${aiBridgeTab === 'patch'}">2. 패치 적용 (Diff)</button>
              </div>
            </div>
            <button type="button" data-action="close-modal" aria-label="닫기">닫기</button>
          </div>
          <div class="wb-modal-body ai-modal-body">
            ${aiBridgeTab === 'brief' ? `
              <label>수정 요청 메모 (선택)
                <input id="ai-brief-request" value="${esc(aiBriefRequest)}" placeholder="예: 단계별 문구를 20자 이내로 다듬고 Pattern C 톤으로 통일해 주세요">
              </label>
              <div class="row" style="justify-content:space-between;margin:8px 0 4px;">
                <span class="ttp-sec-title" style="margin:0;">생성된 경량 AI 수정 브리프</span>
                <span class="muted num">약 ${briefRes.approxTokens}토큰 · PII 자동 마스킹${briefRes.maskedCount ? ' (' + briefRes.maskedCount + '건)' : ''}</span>
              </div>
              <textarea id="ai-brief-output" class="json-box ai-brief-box" rows="12" readonly>${esc(briefRes.prompt)}</textarea>
              <div class="row grow" style="margin-top:8px;">
                <button type="button" class="primary" data-action="ai-copy-brief">AI 수정 브리프 복사</button>
                <button type="button" data-action="ai-bridge-tab" data-tab="patch">응답 패치 붙여넣기 →</button>
              </div>
            ` : `
              <div class="row" style="justify-content:space-between;margin-bottom:4px;">
                <label for="ai-patch-input" style="margin:0;font-weight:600;">AI 응답 JSON 패치 ({ "patch": { ... } }) 또는 Layer SVG 붙여넣기</label>
                <button type="button" data-action="ai-fill-sample-patch" style="font-size:11.5px;">예시 패치 채우기</button>
              </div>
              <textarea id="ai-patch-input" class="json-box ai-patch-box" rows="6" placeholder='{ "patch": { "title": "개선된 추진 절차", "palette": "pattern-c" } }'>${esc(aiPatchInputText)}</textarea>
              <div class="row grow" style="margin-top:6px;">
                <button type="button" class="primary" id="ai-patch-analyze-btn" data-action="ai-patch-analyze">변경 전/후 Diff 미리보기</button>
                <button type="button" data-action="ai-patch-clear">입력 지우기</button>
              </div>
              ${diffHtml}
            `}
          </div>
          <div class="wb-modal-foot">
            <button type="button" data-action="close-modal">닫기</button>
          </div>
        </div>
      </div>`;
    }
  }

  function buildTtpResult(rawText) {
    const b = board();
    if (typeof C.proposeDiagramsFromText !== 'function') return { outline: { patternLabel: '분석 준비 중', items: [], rows: [], pairs: [] }, proposals: [] };
    return C.proposeDiagramsFromText(rawText, { palette: b?.palette || 'cobalt', face: b?.face || 'reportPair', mm: b?.mm || 160, ragMode: b?.ragMode || 'off' });
  }

  function renderTtpAnalysisHtml(result, rawText) {
    const out = result?.outline;
    if (!out) return '';
    const piiOk = typeof C.screenPII === 'function' ? C.screenPII(String(rawText || ''), { mode: screeningMode }).ok : true;
    const pills = [
      `<span class="ttp-pill accent">패턴: ${esc(out.patternLabel || '자동 분류')}</span>`,
      `<span class="ttp-pill">항목 ${out.items?.length || 0}개</span>`
    ];
    if (out.pairs?.length) pills.push(`<span class="ttp-pill">대비 ${out.pairs.length}쌍</span>`);
    if (out.rows?.length) pills.push(`<span class="ttp-pill">표 ${out.columns?.length || 0}열 × ${out.rows.length}행</span>`);
    pills.push(`<span class="ttp-pill ${piiOk ? 'ok' : 'warn'}">${piiOk ? '위생 통과' : '개인정보 확인 필요'}</span>`);
    return pills.join('');
  }

  function renderTtpProposalsHtml(result) {
    const proposals = result?.proposals || [];
    if (!proposals.length) return '<p class="muted">원고를 입력하면 3가지 도식 시안이 자동으로 생성됩니다.</p>';
    return proposals.map(p => {
      let svgPreview = '';
      try {
        svgPreview = C.renderBoardSVG(p.board, { asString: true, editing: false, showChecks: false });
      } catch (_) {
        svgPreview = '<span class="muted">미리보기 생성 오류</span>';
      }
      return `<article class="ttp-card${p.rank === 1 ? ' featured' : ''}" data-ttp-rank="${p.rank}" data-ttp-engine="${esc(p.engine)}">
        <div class="ttp-card-head">
          <span class="ttp-rank-badge${p.rank === 1 ? ' top' : ''}">${esc(p.label)}</span>
          <span class="ttp-engine-badge">${esc(p.engineLabel)}</span>
        </div>
        <div class="ttp-preview-box">${svgPreview}</div>
        <p class="ttp-card-reason">${esc(p.reason)}</p>
        <div class="row grow ttp-card-actions">
          <button type="button" class="primary" data-action="ttp-create-new" data-rank="${p.rank}">새 보드로 생성</button>
          <button type="button" data-action="ttp-apply-current" data-rank="${p.rank}">현재 보드에 적용</button>
        </div>
      </article>`;
    }).join('');
  }

  function refreshTtpLive() {
    ttpCachedResult = buildTtpResult(ttpInputText);
    const bar = $('ttp-analysis-bar');
    if (bar) bar.innerHTML = renderTtpAnalysisHtml(ttpCachedResult, ttpInputText);
    const wrap = $('ttp-proposals-wrap');
    if (wrap) wrap.innerHTML = renderTtpProposalsHtml(ttpCachedResult);
  }

  function updateHeader() {
    const b = board();
    const titleEl = $('wb-doc-title');
    const srcEl = $('wb-doc-source');
    if (titleEl) titleEl.textContent = b.title || '제목 없음';
    if (srcEl) {
      const meta = b.sourceMeta;
      const isProt = Boolean(meta?.protectOriginal);
      const isRoundtrip = Boolean(b.meta?.roundtrip && (meta?.format === 'png' || meta?.format === 'svg'));
      srcEl.classList.toggle('protected', isProt);
      srcEl.textContent = isProt
        ? '원본 보호 · ' + (meta.format === 'v4' ? 'v4' : meta.format.toUpperCase())
        : isRoundtrip
          ? '스마트 복원 · ' + meta.format.toUpperCase()
          : fileHandle ? '연결됨 · ' + fileHandle.name : '로컬 초안 · v' + (b.revision || 1);
    }
    mount.querySelectorAll('.wb-mode-seg button').forEach(btn => {
      btn.setAttribute('aria-selected', String(btn.dataset.mode === mode));
    });
    const banner = $('protect-banner');
    if (banner) banner.hidden = !protectBanner;
    const pop = $('export-popover');
    if (pop) pop.hidden = !exportMenuOpen;
    const irChk = $('export-ir-chk');
    if (irChk) irChk.checked = embedIROnExport;
    const irBadge = $('export-ir-badge');
    if (irBadge) {
      irBadge.textContent = embedIROnExport ? 'ON' : 'OFF';
      irBadge.className = 'ir-badge ' + (embedIROnExport ? 'on' : 'off');
    }
    const profSel = $('export-svg-profile-sel');
    if (profSel) profSel.value = svgProfile;
    const profTag = $('export-svg-prof-tag');
    if (profTag) profTag.textContent = C.SVG_PROFILES?.[svgProfile]?.shortLabel || '벡터';
  }

  function updateRailAndBody() {
    const bodyEl = $('wb-body');
    if (bodyEl) {
      bodyEl.classList.toggle('drawer-closed', !drawerOpen);
      bodyEl.classList.toggle('inspector-closed', !inspectorOpen);
    }
    const scr = C.screenProject(project, { mode: screeningMode });
    const b = board();
    const layoutWarns = sceneMode(b) && typeof C.auditSceneLayout === 'function' ? C.auditSceneLayout(b).length : 0;
    const m = C.analyzePrintMetrics(b);
    const hasWarn = !scr.ok || m.warnings.length > 0 || (m.textBalance?.issueCount || 0) > 0 || layoutWarns > 0;
    mount.querySelectorAll('.wb-rail button[data-drawer]').forEach(btn => {
      btn.setAttribute('aria-selected', String(drawerOpen && btn.dataset.drawer === activeDrawer));
    });
    const dot = $('preflight-dot');
    if (dot) dot.hidden = !hasWarn;
  }

  function render() {
    updateHeader();
    updateRailAndBody();
    const dEl = $('wb-drawer');
    if (dEl) {
      dEl.innerHTML = renderDrawer();
      if (drawerOpen && activeDrawer === 'catalog') hydrateCatalogThumbs();
      else disconnectCatalogLazy();
    }
    const iEl = $('wb-inspector');
    if (iEl) iEl.innerHTML = renderInspector();
    renderCanvas();
    renderModal();
  }

  function buildShell() {
    const railIcons = {
      workspace: '<svg viewBox="0,0,24,24" fill="none" stroke="currentColor"><path d="M3,7a2,2,0,0,1,2-2h4l2,2h8a2,2,0,0,1,2,2v8a2,2,0,0,1-2,2H5a2,2,0,0,1-2-2z"/></svg>',
      structure: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor"><rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/><path d="M10 6.5h4M17.5 10v4"/></svg>',
      copy: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor"><path d="M4 7V5h16v2M12 5v14M9 19h6"/></svg>',
      catalog: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor"><rect x="3" y="3" width="8" height="8" rx="1.5"/><rect x="13" y="3" width="8" height="8" rx="1.5"/><rect x="3" y="13" width="8" height="8" rx="1.5"/><rect x="13" y="13" width="8" height="8" rx="1.5"/></svg>',
      versions: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg>',
      preflight: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor"><path d="M9 12l2 2 4-4"/><circle cx="12" cy="12" r="9"/></svg>'
    };
    mount.innerHTML = `<div class="wb-shell">
      <header class="wb-topbar">
        <div class="wb-top-left">
          <div class="brand-wordmark"><span class="wordmark-light">${WORDMARK_LIGHT}</span><span class="wordmark-dark">${WORDMARK_DARK}</span></div>
          <span class="brand-name">diff.plate</span>
          <div class="wb-doc-meta">
            <span id="wb-doc-title" class="wb-doc-title"></span>
            <span id="wb-doc-source" class="wb-doc-source"></span>
          </div>
        </div>
        <div class="wb-mode-seg" role="tablist" aria-label="작업 모드">
          <button type="button" role="tab" data-action="set-mode" data-mode="structure">구조</button>
          <button type="button" role="tab" data-action="set-mode" data-mode="copy">문구</button>
          <button type="button" role="tab" data-action="set-mode" data-mode="layout">정밀 조판</button>
          <button type="button" role="tab" data-action="set-mode" data-mode="review">비교·검수</button>
        </div>
        <div class="wb-top-right">
          <button type="button" class="ttp-trigger-btn" data-action="open-text-to-plate" title="원고를 붙여넣으면 오프라인에서 도식 3안을 자동 제안합니다">원고 → 도식</button>
          <button type="button" data-action="open-master-tokens" title="마스터 디자인 토큰 일괄 동기화 및 ZIP 일괄 납품">마스터 · 납품</button>
          <button type="button" data-action="open-ai-bridge" data-tab="brief" title="AI 수정 브리프 복사 및 응답 패치 Diff 미리보기·수락">AI 핑퐁</button>
          <button type="button" data-action="open">열기</button>
          <input id="file-input" type="file" accept=".json,.svg,.png,application/json,image/svg+xml,image/png" multiple hidden>
          <input id="custom-font-input" type="file" accept=".woff2,.ttf,font/woff2,font/ttf" hidden>
          <button type="button" data-action="save">저장</button>
          <div class="wb-export-wrap">
            <button type="button" class="primary" data-action="toggle-export">내보내기 ▾</button>
            <div id="export-popover" class="wb-popover" hidden>
              <button type="button" data-action="open-export-preview"><span>최종 출력 미리보기</span><span class="muted">실제 출력</span></button>
              <button type="button" data-action="open-master-tokens"><span>마스터 스타일 · ZIP 일괄 납품</span><span class="muted">번들</span></button>
              <label class="export-ir-toggle" title="내보내는 PNG/SVG 파일 내부에 원본 도식 구조를 안전하게 내장합니다.">
                <input type="checkbox" id="export-ir-chk" checked>
                <span>재편집 원본(IR) 자동 내장</span>
                <span id="export-ir-badge" class="ir-badge on">ON</span>
              </label>
              <div class="export-prof-row">
                <span class="muted" style="font-size:11px;">SVG 용량</span>
                <select id="export-svg-profile-sel" aria-label="SVG 최적화 프로파일">
                  <option value="used-weights">표준 최적화</option>
                  <option value="hwpx-lite">초경량 HWPX</option>
                  <option value="full-embed">전체 폰트</option>
                </select>
              </div>
              <hr>
              <button type="button" data-action="export-svg"><span>SVG 출력</span><span class="muted" id="export-svg-prof-tag">최적화</span></button>
              <button type="button" data-action="export-png"><span>PNG 출력</span><span class="muted">고해상도</span></button>
              <button type="button" data-action="copy-png"><span>클립보드 PNG 복사</span><span class="muted">HWPX</span></button>
              <hr>
              <button type="button" data-action="batch-svg"><span>전체 보드 일괄 SVG</span></button>
              <button type="button" data-action="batch-png"><span>전체 보드 일괄 PNG</span></button>
              <hr>
              <button type="button" data-action="save-as"><span>다른 이름으로 JSON 저장</span></button>
              <button type="button" data-action="export-v4"><span>도식공방 v4 내보내기</span></button>
              <button type="button" data-action="print"><span>A4 인쇄</span></button>
            </div>
          </div>
          <button type="button" id="theme-toggle" data-action="toggle-theme">라이트</button>
          <button type="button" data-action="lock">잠금</button>
        </div>
      </header>
      <div id="protect-banner" class="wb-banner" hidden>
        <span>원본 보호 중(v4 또는 SVG)입니다. 원본을 유지하려면 새 v5 사본으로 저장하세요.</span>
        <span class="row">
          <button type="button" class="primary" data-action="save-v5-copy">새 v5 사본 저장</button>
          <button type="button" data-action="save-overwrite-confirm">원본 덮어쓰기</button>
          <button type="button" data-action="dismiss-protect">취소</button>
        </span>
      </div>
      <div id="wb-body" class="wb-body">
        <nav class="wb-rail" aria-label="도구 패널">
          <button type="button" data-action="rail" data-drawer="workspace" title="워크스페이스 (파일·폴더)">${railIcons.workspace}</button>
          <button type="button" data-action="rail" data-drawer="structure" title="구조·레이어">${railIcons.structure}</button>
          <button type="button" data-action="rail" data-drawer="copy" title="문구 찾기·수정">${railIcons.copy}</button>
          <button type="button" data-action="rail" data-drawer="catalog" title="${esc('도식 카탈로그 · ' + catalogSummary.detail)}">${railIcons.catalog}</button>
          <button type="button" data-action="rail" data-drawer="versions" title="버전 타임라인">${railIcons.versions}</button>
          <button type="button" data-action="rail" data-drawer="preflight" title="프리플라이트 검수">${railIcons.preflight}<span id="preflight-dot" class="wb-rail-dot" hidden></span></button>
          <span class="wb-rail-spacer"></span>
          <button type="button" data-action="toggle-inspector" title="인스펙터 열기·접기"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor"><rect x="3" y="4" width="18" height="16" rx="2"/><path d="M15 4v16"/></svg></button>
        </nav>
        <aside id="wb-drawer" class="wb-drawer" aria-label="작업 드로어"></aside>
        <section class="wb-stage" aria-label="인쇄 캔버스">
          <div class="stage-bar">
            <select id="mm-select" aria-label="A4 삽입 폭">
              <option value="75">75mm · 표 안</option>
              <option value="90">90mm · 반폭</option>
              <option value="120">120mm · 중폭</option>
              <option value="160">160mm · A4 전폭</option>
              <option value="170">170mm · 넓은 전폭</option>
              <option value="custom">직접 입력</option>
            </select>
            <label class="stage-switch" title="94mm 이하 표 안 삽입 폭에서 2열·세로 적층으로 자동 재배치하고 최소 글자 7.5pt 이상을 보장합니다."><input type="checkbox" id="reflow-chk" checked> 자동 재배치</label>
            <div class="stage-view-seg" role="group" aria-label="인쇄 맥락 보기">
              <button type="button" data-action="set-stage-view" data-view="diagram" aria-pressed="true">도식만</button>
              <button type="button" id="a4-btn" data-action="set-stage-view" data-view="a4" aria-pressed="false">A4 본문</button>
              <button type="button" data-action="set-stage-view" data-view="table-cell" aria-pressed="false">표 셀</button>
            </div>
            <label class="stage-switch"><input type="checkbox" id="compact-chk"> 고가독성</label>
            <label class="stage-switch"><input type="checkbox" id="gray-chk"> 흑백</label>
            <label class="stage-switch" title="300dpi 흑백 레이저 토너 인쇄 시 옅은 배경과 테두리 명도차를 시뮬레이션합니다."><input type="checkbox" id="toner-chk"> 토너(300dpi)</label>
            <label class="stage-switch" id="snap-wrap" hidden><input type="checkbox" id="snap-chk"> 격자 스냅</label>
            <span class="spacer"></span>
            <button type="button" id="undo-btn" data-action="undo" title="실행 취소">취소</button>
            <button type="button" id="redo-btn" data-action="redo" title="다시 실행">재실행</button>
            <button type="button" data-action="zoom-out" title="축소">−</button>
            <button type="button" id="zoom-label" class="num" data-action="zoom-100" title="100% 실제 배율로 보기">100%</button>
            <button type="button" data-action="zoom-in" title="확대">＋</button>
            <button type="button" data-action="zoom-fit" title="화면에 도식 전체 맞추기">맞춤</button>
          </div>
          <div id="print-sim-bar" class="print-sim-bar" hidden></div>
          <div id="balance-tip-bar" class="balance-tip-bar" hidden></div>
          <div id="morph-quickbar" class="morph-quickbar" hidden></div>
          <div id="scene-restore-bar" class="scene-restore-bar" hidden></div>
          <div id="group-edit-bar" class="group-edit-bar" hidden></div>
          <div class="stage-ruler-grid">
            <div class="ruler-corner">mm</div>
            <div id="ruler-h" class="ruler-h"></div>
            <div id="ruler-v" class="ruler-v"></div>
            <div id="canvas-area" class="canvas-area">
              <div id="canvas-grid" class="canvas-grid"></div>
            </div>
          </div>
          <div class="stage-footer">
            <span id="metrics"></span>
            <span id="status" role="status"></span>
          </div>
        </section>
        <aside id="wb-inspector" class="wb-inspector" aria-label="속성 인스펙터"></aside>
      </div>
    </div>
    <div id="wb-toast" class="wb-toast" role="status" aria-live="polite" hidden></div>
    <div id="wb-modal-root" hidden></div>
    <div id="print-sheet"></div>
    <div id="drop-overlay" class="drop-overlay" hidden><div>JSON(v4, v5), SVG 또는 스마트 PNG 파일을 놓아 열기</div></div>`;
  }

  function computeFitZoom() {
    const area = $('canvas-area');
    if (!area) return 1;
    const style = getComputedStyle(area);
    const padX = (parseFloat(style.paddingLeft) || 0) + (parseFloat(style.paddingRight) || 0);
    const padY = (parseFloat(style.paddingTop) || 0) + (parseFloat(style.paddingBottom) || 0);
    const cw = Math.max(120, area.clientWidth - padX);
    const ch = Math.max(120, area.clientHeight - padY);
    const b = board();
    let vw = 600;
    let vh = 480;
    try {
      const svg = $('canvas-grid')?.querySelector('svg');
      const vb = svg?.getAttribute('viewBox');
      if (vb) {
        const parts = vb.trim().split(/[\s,]+/).map(Number);
        if (parts.length === 4 && parts[2] > 0 && parts[3] > 0) {
          vw = parts[2];
          vh = parts[3];
        }
      } else {
        const m = C.analyzePrintMetrics(b);
        vw = m.widthMm || 160;
        vh = m.heightMm || 120;
      }
    } catch (_) {}
    if (stageViewMode === 'a4' || stageViewMode === 'table-cell') {
      const baseW = Math.min(cw, 794);
      const baseH = stageViewMode === 'a4' ? baseW * (297 / 210) : Math.max(460, baseW * 0.72);
      const fit = Math.min((cw - 12) / cw, (ch - 16) / Math.max(1, baseH));
      return clamp(Math.floor(fit * 100) / 100, 0.35, 1);
    }
    const maxW = (cw - 8) / cw;
    const renderedHAt1 = cw * (vh / vw);
    const maxH = (ch - 14) / Math.max(1, renderedHAt1);
    const fit = Math.min(1, maxW, maxH);
    return clamp(Math.floor(fit * 100) / 100, 0.25, 1);
  }

  function applyFitZoom() {
    finishEdit(true);
    userCustomZoom = false;
    zoom = computeFitZoom();
    renderCanvas();
    const area = $('canvas-area');
    if (area) {
      area.scrollLeft = 0;
      area.scrollTop = 0;
    }
  }

  function scheduleFitZoom(force = false) {
    if (!force && userCustomZoom) return;
    if (force) userCustomZoom = false;
    if (fitZoomRaf) cancelAnimationFrame(fitZoomRaf);
    fitZoomRaf = requestAnimationFrame(() => {
      fitZoomRaf = 0;
      if (!unlocked || mode === 'review') return;
      applyFitZoom();
    });
  }

  function setZoom(nextZoom, clientX, clientY, manual = true) {
    finishEdit(true);
    if (manual) userCustomZoom = true;
    const area = $('canvas-area');
    const prev = zoom;
    const clamped = Number(clamp(Number(nextZoom) || 1, 0.25, 4).toFixed(3));
    if (Math.abs(clamped - prev) < 5e-4) return;
    const rect = area?.getBoundingClientRect();
    const lx = rect && Number.isFinite(clientX) ? clientX - rect.left : (rect ? rect.width / 2 : 0);
    const ly = rect && Number.isFinite(clientY) ? clientY - rect.top : (rect ? rect.height / 2 : 0);
    const pl = area?.scrollLeft || 0;
    const pt = area?.scrollTop || 0;
    zoom = clamped;
    renderCanvas();
    if (area) {
      const ratio = zoom / prev;
      area.scrollLeft = Math.max(0, (pl + lx) * ratio - lx);
      area.scrollTop = Math.max(0, (pt + ly) * ratio - ly);
    }
  }

  function syncInputsForPath(path, rawValue) {
    if (!path) return;
    const escaped = typeof CSS !== 'undefined' && CSS.escape ? CSS.escape(path) : path.replace(/["\\]/g, '\\$&');
    mount.querySelectorAll(`[data-copy-live-path="${escaped}"], [data-path="${escaped}"]`).forEach(field => {
      if (field === document.activeElement) return;
      if (field.tagName === 'INPUT' || field.tagName === 'TEXTAREA' || field.tagName === 'SELECT') {
        if (field.value !== rawValue) field.value = rawValue;
      }
    });
  }

  function beginEdit(hit, overridePath = null) {
    finishEdit(true);
    const path = overridePath || hit?.dataset?.fieldPath || hit?.dataset?.path;
    if (!path) return;
    const val = get(board(), path);
    if (val === undefined) return;
    selected = path;
    const rect = hit.getBoundingClientRect();
    const vw = window.innerWidth || 1280;
    const vh = window.innerHeight || 800;
    const width = Math.min(vw - 24, Math.max(210, Math.round(rect.width + 20)));
    const height = Math.min(260, Math.max(58, Math.round(rect.height + 16)));
    const left = clamp(Math.round(rect.left - 4), 10, Math.max(10, vw - width - 10));
    const top = clamp(Math.round(rect.top - 22), 10, Math.max(10, vh - height - 34));
    const wrap = document.createElement('div');
    const head = document.createElement('div');
    const ta = document.createElement('textarea');
    const koreanLabel = C.formatFieldPathKorean(path, board());
    wrap.className = 'inline-editor-wrap';
    wrap.dataset.editPath = path;
    wrap.style.left = left + 'px';
    wrap.style.top = top + 'px';
    wrap.style.width = width + 'px';
    head.className = 'inline-editor-head';
    head.innerHTML = `<span class="ellipsis">${esc(koreanLabel)}</span><span class="inline-editor-hint">Enter 확정 · Esc 취소</span>`;
    ta.style.minHeight = height + 'px';
    ta.value = Array.isArray(val) ? val.join('\n') : String(val ?? '');
    ta.setAttribute('aria-label', koreanLabel + ' 인라인 편집');
    wrap.appendChild(head);
    wrap.appendChild(ta);
    document.body.appendChild(wrap);
    const isLines = Array.isArray(val) || hit?.dataset?.editMode === 'lines';
    editor = { wrap, ta, path, isLines, before: snapshot() };
    ta.addEventListener('input', () => {
      if (!editor) return;
      const scMatch = scenePath(path);
      if (scMatch) {
        const picked = sceneItem(path);
        if (picked) picked.item[picked.key] = ta.value;
      } else if (typeof val === 'number') {
        const value = Number(ta.value);
        const candidate = copy(board());
        editor.invalid = !ta.value.trim() || !Number.isFinite(value) ||
          !set(candidate, path, value) || !C.validBoard(candidate);
        ta.setAttribute('aria-invalid', String(Boolean(editor.invalid)));
        if (editor.invalid) return;
        set(board(), path, value);
      } else {
        set(board(), path, isLines ? ta.value.split('\n') : ta.value);
      }
      syncInputsForPath(path, ta.value);
      renderCanvas();
    });
    ta.addEventListener('keydown', e => {
      if (e.isComposing) return;
      if (e.key === 'Escape') { e.preventDefault(); finishEdit(false); }
      else if (e.key === 'Enter' && (e.metaKey || e.ctrlKey || !e.shiftKey)) {
        e.preventDefault();
        finishEdit(true);
      }
    });
    ta.addEventListener('blur', () => finishEdit(true));
    ta.focus();
    ta.select();
  }

  function finishEdit(commit) {
    if (!editor) return;
    const ed = editor;
    editor = null;
    ed.wrap.remove();
    if (commit && !ed.invalid) remember(ed.before);
    else project = ed.before;
    render();
  }

  async function ingestFiles(files, handle = null, appendOnly = false) {
    finishEdit(true);
    let opened = 0;
    let smartRestored = false;
    const msgs = [];
    for (const file of files) {
      try {
        const isPng = file.type === 'image/png' || /\.png$/i.test(file.name);
        if (isPng) {
          const bytes = new Uint8Array(await file.arrayBuffer());
          const ir = typeof C.extractIRFromPngBytes === 'function' ? C.extractIRFromPngBytes(bytes) : { ok: false, found: false };
          if (ir.ok && ir.found && ir.board) {
            restoreRoundtripBoard(ir.board, 'png', file.name);
            recentFiles = await (Storage?.recordRecent({ name: file.name, format: 'png-ir', boardCount: 1 }) || Promise.resolve(recentFiles));
            opened++;
            smartRestored = true;
            continue;
          }
          msgs.push(file.name + ': 재편집 원본(IR)이 없는 일반 PNG 이미지입니다. diff.plate에서 IR 내장 옵션으로 내보낸 PNG 파일을 열어 주세요.');
          continue;
        }
        const text = await file.text();
        const isSvg = file.type === 'image/svg+xml' || /\.svg$/i.test(file.name) || /<svg[\s>]/i.test(text);
        if (isSvg && typeof C.extractIRFromSVG === 'function') {
          const ir = C.extractIRFromSVG(text);
          if (ir.ok && ir.found && ir.board) {
            restoreRoundtripBoard(ir.board, 'svg', file.name);
            recentFiles = await (Storage?.recordRecent({ name: file.name, format: 'svg-ir', boardCount: 1 }) || Promise.resolve(recentFiles));
            opened++;
            smartRestored = true;
            continue;
          }
        }
        const res = C.ingestDiagramPayload(text, { filename: file.name, screeningMode });
        if (!res.ok || !res.project) {
          msgs.push(file.name + ': ' + (res.error || '열기 실패'));
          continue;
        }
        if (opened === 0 && !appendOnly && files.length === 1) {
          project = res.project;
          fileHandle = handle;
          undo = [];
          redo = [];
        } else {
          for (const nb of res.project.boards) {
            const cloned = copy(nb);
            cloned.id = uid('b');
            project.boards.push(cloned);
            project.activeBoardId = cloned.id;
          }
        }
        opened++;
        recentFiles = await (Storage?.recordRecent({ name: file.name, format: res.format, boardCount: res.project.boards.length }) || Promise.resolve(recentFiles));
        if (res.format === 'svg') {
          const importedBoard = res.project.boards[0];
          const hasLayers = Boolean(importedBoard?.scene?.layers?.length || importedBoard?.scene?.nodes?.some(n => n.groupId));
          mode = hasLayers ? 'layout' : 'copy';
          activeDrawer = hasLayers ? 'structure' : 'copy';
        }
        if (res.warnings?.length) msgs.push(res.warnings[0]);
      } catch (err) {
        msgs.push(file.name + ': ' + err.message);
      }
    }
    if (opened > 0 && !smartRestored) {
      clearSceneSelection();
      protectBanner = false;
      persist();
      render();
      scheduleFitZoom(true);
      status(msgs.length ? msgs[0] : opened + '개 파일을 열었습니다.');
    } else if (!opened && msgs.length) {
      showToast(msgs[0], 'warn', 6000);
    }
  }

  async function openFilesDialog() {
    if (typeof window.showOpenFilePicker === 'function') {
      try {
        const handles = await window.showOpenFilePicker({
          multiple: true,
          types: [{ description: 'diff.plate JSON, SVG 또는 스마트 PNG', accept: { 'application/json': ['.json'], 'image/svg+xml': ['.svg'], 'image/png': ['.png'] } }]
        });
        const files = await Promise.all(handles.map(h => h.getFile()));
        await ingestFiles(files, handles.length === 1 ? handles[0] : null);
        return;
      } catch (err) {
        if (err.name === 'AbortError') return;
      }
    }
    $('file-input')?.click();
  }

  async function openFolderDialog() {
    if (typeof window.showDirectoryPicker !== 'function') {
      status('이 브라우저는 로컬 폴더 열기를 지원하지 않아 다중 파일 선택으로 엽니다.', true);
      $('file-input')?.click();
      return;
    }
    try {
      const dir = await window.showDirectoryPicker({ mode: 'read' });
      workspaceDirName = dir.name;
      status('폴더를 스캔하고 있습니다...');
      workspaceFiles = await Storage.scanDirectoryHandle(dir);
      activeDrawer = 'workspace';
      drawerOpen = true;
      render();
      status(workspaceDirName + '에서 도식 ' + workspaceFiles.length + '개를 불러왔습니다.');
    } catch (err) {
      if (err.name !== 'AbortError') status('폴더 열기 실패: ' + err.message, true);
    }
  }

  async function saveProject(saveAs, forceOverwrite = false) {
    finishEdit(true);
    const b = board();
    if (!saveAs && !forceOverwrite && b.sourceMeta?.protectOriginal) {
      protectBanner = true;
      updateHeader();
      status('원본 보호가 켜져 있습니다. 상단 안내에서 저장 방식을 선택하세요.', true);
      return;
    }
    protectBanner = false;
    const suggested = C.buildExportFilename(b, 'json', { index: boardIndex() });
    let handle = saveAs ? null : fileHandle;
    if (saveAs && typeof window.showSaveFilePicker === 'function') {
      try {
        handle = await window.showSaveFilePicker({
          suggestedName: suggested,
          types: [{ description: 'diff.plate v5 JSON', accept: { 'application/json': ['.json'] } }]
        });
      } catch (err) {
        if (err.name === 'AbortError') return;
      }
    }
    if (handle) {
      try {
        const writer = await handle.createWritable();
        await writer.write(JSON.stringify(project, null, 2));
        await writer.close();
        fileHandle = handle;
        if (b.sourceMeta) b.sourceMeta.protectOriginal = false;
        updateHeader();
        status('저장 완료: ' + handle.name);
        return;
      } catch (_) {}
    }
    download(new Blob([JSON.stringify(project, null, 2)], { type: 'application/json' }), suggested);
    if (saveAs && b.sourceMeta) b.sourceMeta.protectOriginal = false;
    updateHeader();
    status('JSON 저장됨: ' + suggested);
  }

  async function exportCurrent(kind) {
    finishEdit(true);
    exportMenuOpen = false;
    updateHeader();
    const b = board();
    const idx = boardIndex();
    const scr = C.screenProject({ boards: [b] }, { mode: screeningMode });
    if (!scr.ok) {
      activeModal = null;
      activeDrawer = 'preflight';
      drawerOpen = true;
      render();
      status('개인정보 차단 항목이 있어 출력할 수 없습니다. 검수 패널에서 확인하세요.', true);
      return;
    }
    const svg = C.renderBoardSVG(b, { editing: false, showChecks: b.showChecks, grayscale });
    if (svg.hasAttribute('data-scene-overflow')) {
      status('카드 안전여백이 부족합니다. 프리플라이트에서 자동 맞춤을 실행하세요.', true);
      return;
    }
    if (kind === 'svg') {
      const art = C.serializeSVGForExport(b, svg, { grayscale, embedIR: embedIROnExport, svgProfile, screeningMode });
      const name = C.buildExportFilename(b, 'svg', { index: idx, grayscale });
      download(new Blob([art], { type: 'image/svg+xml;charset=utf-8' }), name);
      const kb = (new Blob([art]).size / 1024).toFixed(1);
      const profLabel = C.SVG_PROFILES?.[svgProfile]?.shortLabel || '최적화';
      status('SVG 출력 완료: ' + name + ' (' + kb + 'KB · ' + profLabel + (embedIROnExport && art.includes('data-diff-plate-ir') ? ' · IR 내장' : '') + ')');
    } else if (kind === 'png' || kind === 'copy-png') {
      status('PNG를 생성하고 있습니다...');
      try {
        const res = await C.exportBoardPNG(b, svg, { grayscale, embedIR: embedIROnExport, screeningMode });
        if (kind === 'copy-png') {
          if (navigator.clipboard?.write && typeof ClipboardItem === 'function') {
            await navigator.clipboard.write([new ClipboardItem({ 'image/png': res.blob })]);
            status('클립보드에 PNG를 복사했습니다. 한글(HWPX)에 바로 붙여넣으세요.' + (res.irEmbedded ? ' (IR 내장)' : ''));
          } else {
            const name = C.buildExportFilename(b, 'png', { index: idx, grayscale });
            download(res.blob, name);
            status('클립보드 API를 지원하지 않아 파일로 다운로드했습니다: ' + name);
          }
        } else {
          const name = C.buildExportFilename(b, 'png', { index: idx, grayscale });
          download(res.blob, name);
          status('PNG 출력 완료: ' + name + ' (' + res.widthPx + '×' + res.heightPx + 'px' + (res.irEmbedded ? ', IR 내장' : '') + ')');
        }
      } catch (err) {
        status('PNG 출력 실패: ' + err.message, true);
      }
    } else if (kind === 'print') {
      const art = C.serializeSVGForExport(b, svg, { grayscale, embedIR: false });
      $('print-sheet').innerHTML = art.replace(/^<\?xml[^>]*>/, '');
      window.print();
    } else if (kind === 'v4') {
      if (sceneMode(b)) {
        status('자유 배치 보드는 구조 보기로 전환한 뒤 v4로 내보낼 수 있습니다.', true);
        return;
      }
      const v4 = C.exportBoardToV4(b);
      const name = C.buildExportFilename(b, 'json', { index: idx, suffix: 'v4' });
      download(new Blob([JSON.stringify(v4, null, 2)], { type: 'application/json' }), name);
      status('도식공방 v4 내보내기 완료: ' + name);
    }
  }

  async function batchExport(ext) {
    finishEdit(true);
    exportMenuOpen = false;
    updateHeader();
    let dirHandle = null;
    if (typeof window.showDirectoryPicker === 'function') {
      try { dirHandle = await window.showDirectoryPicker({ mode: 'readwrite' }); }
      catch (err) { if (err.name === 'AbortError') return; }
    }
    let done = 0;
    for (let i = 0; i < project.boards.length; i++) {
      const item = project.boards[i];
      try {
        const svg = C.renderBoardSVG(item, { editing: false, showChecks: item.showChecks, grayscale });
        const name = C.buildExportFilename(item, ext, { index: i, grayscale });
        let blob;
        if (ext === 'svg') {
          blob = new Blob([C.serializeSVGForExport(item, svg, { grayscale, embedIR: embedIROnExport, svgProfile, screeningMode })], { type: 'image/svg+xml;charset=utf-8' });
        } else {
          blob = (await C.exportBoardPNG(item, svg, { grayscale, embedIR: embedIROnExport, screeningMode })).blob;
        }
        if (dirHandle) {
          const fh = await dirHandle.getFileHandle(name, { create: true });
          const w = await fh.createWritable();
          await w.write(blob);
          await w.close();
        } else {
          download(blob, name);
        }
        done++;
      } catch (_) {}
    }
    status('전체 보드 일괄 ' + ext.toUpperCase() + ' 출력 완료 (' + done + '/' + project.boards.length + '장)');
  }

  function autoFitCurrentBoard() {
    const b = board();
    change(() => {
      const m = C.analyzePrintMetrics(b);
      if (m.tier !== 'full' && b.scaleMode !== 'compact') b.scaleMode = 'compact';
      if (sceneMode(b)) {
        const layout = C.measureSceneLayout(b);
        if (layout?.overflow?.length) {
          for (const ov of layout.overflow) {
            const node = b.scene.nodes.find(n => n.id === ov.id);
            if (!node) continue;
            if (ov.widthOverflow && ov.requiredWidth > node.w) {
              node.w = clamp(Math.ceil(ov.requiredWidth + 10), 10, 600 - node.x);
            }
            if (ov.heightOverflow && ov.requiredHeight > node.h) {
              node.h = clamp(Math.ceil(ov.requiredHeight + 10), 12, 2400 - node.y);
              b.scene.height = Math.max(b.scene.height, Math.ceil(node.y + node.h + 16));
            }
          }
        }
      }
    });
    status('현재 보드에 인쇄 자동 맞춤을 적용했습니다.');
  }

  function alignSelectedNodes(kind) {
    const sc = activeScene();
    if (!sc || selectedNodes.size < 2) return;
    const nodes = [...selectedNodes].map(p => sceneItem(p)?.item).filter(Boolean);
    if (nodes.length < 2) return;
    change(() => {
      const minX = Math.min(...nodes.map(n => n.x));
      const maxX = Math.max(...nodes.map(n => n.x + n.w));
      const midX = (minX + maxX) / 2;
      const minY = Math.min(...nodes.map(n => n.y));
      const maxY = Math.max(...nodes.map(n => n.y + n.h));
      const midY = (minY + maxY) / 2;
      if (kind === 'left') nodes.forEach(n => { n.x = round2(minX); });
      else if (kind === 'right') nodes.forEach(n => { n.x = round2(maxX - n.w); });
      else if (kind === 'center') nodes.forEach(n => { n.x = clamp(round2(midX - n.w / 2), 0, 600 - n.w); });
      else if (kind === 'top') nodes.forEach(n => { n.y = round2(minY); });
      else if (kind === 'bottom') nodes.forEach(n => { n.y = round2(maxY - n.h); });
      else if (kind === 'middle') nodes.forEach(n => { n.y = clamp(round2(midY - n.h / 2), 0, sc.height - n.h); });
      else if (kind === 'dist-h' && nodes.length >= 3) {
        const sorted = nodes.slice().sort((a, b) => a.x - b.x);
        const totalW = sorted.reduce((s, n) => s + n.w, 0);
        const span = (sorted.at(-1).x + sorted.at(-1).w) - sorted[0].x;
        const gap = (span - totalW) / (sorted.length - 1);
        let cx = sorted[0].x;
        sorted.forEach(n => { n.x = clamp(round2(cx), 0, 600 - n.w); cx += n.w + gap; });
      } else if (kind === 'dist-v' && nodes.length >= 3) {
        const sorted = nodes.slice().sort((a, b) => a.y - b.y);
        const totalH = sorted.reduce((s, n) => s + n.h, 0);
        const span = (sorted.at(-1).y + sorted.at(-1).h) - sorted[0].y;
        const gap = (span - totalH) / (sorted.length - 1);
        let cy = sorted[0].y;
        sorted.forEach(n => { n.y = clamp(round2(cy), 0, sc.height - n.h); cy += n.h + gap; });
      }
    });
  }

  function newTemplateItem(name) {
    const id = uid('i');
    const b = board();
    const map = {
      step: { id, code: '', title: '새 단계', items: [], badge: '', status: 'normal' },
      pillar: { id, title: '새 원칙', metric: '', desc: '', status: 'normal' },
      group: { id, title: '새 그룹', mono: '', span: 1, tone: 'blue', items: [] },
      bentoItem: { id, text: '새 항목', sub: '', status: 'normal' },
      diagramNode: { id, title: '새 노드', sub: '', status: 'normal' },
      column: { key: id, label: '새 열', align: 'left', widthWeight: 1 },
      row: { id, group: '', cells: (b.hybrid.columns || []).map(() => ''), status: 'normal' },
      node: { id, parent: null, label: '새 노드', desc: '', w: 184, font: 16, tone: 'auto', offset: { right: [0, 0], down: [0, 0] } },
      edge: { id, from: b.hierarchy.nodes[0]?.id || '', to: b.hierarchy.nodes[1]?.id || b.hierarchy.nodes[0]?.id || '', label: '', fromPort: 's', toPort: 's', dash: 'solid', arrow: 'end' },
      kpiPillar: { id, title: '새 영역', sub: '', status: 'normal' },
      leftStep: { id, title: '새 단계', sub: '', status: 'normal' },
      block: { id, title: '새 블록', lines: [], status: 'normal' },
      kpi: { id, label: '새 지표', value: '', status: 'normal' },
      quadrant: { id, code: '', title: '새 구획', items: [], tone: 'white', status: 'normal' },
      pair: { id, category: '', leftTitle: '', leftDesc: '', rightTitle: '', rightDesc: '', badge: '', status: 'normal' },
      cycleNode: { id, code: '', title: '새 노드', desc: '', status: 'normal' },
      tlTrack: { id, name: '새 트랙', tone: 'blue' },
      tlEvent: { id, code: '', period: '신규', title: '새 일정', desc: '', trackId: b.timeline.tracks[0]?.id || '', start: 0, span: 25, milestone: true, status: 'normal' },
      slLane: { id, title: '새 레인', role: '', tone: 'blue' },
      slStep: { id, laneId: b.swimlane.lanes[0]?.id || '', stage: 0, code: '', title: '새 단계', desc: '', badge: '', raci: '', status: 'normal' },
      lyPillar: { id, code: '', title: '새 기둥', items: [], tone: 'blue', status: 'normal' },
      lyTier: { id, code: '', title: '새 레이어', sub: '', items: [], tone: 'blue', status: 'normal' }
    };
    return map[name];
  }

  function commitCopyLiveSession() {
    if (!copyLiveSession) return;
    const before = copyLiveSession.before;
    copyLiveSession = null;
    remember(before);
  }

  function applyLiveCopyValue(path, rawValue, isLines) {
    const b = board();
    const picked = sceneItem(path);
    if (picked) {
      picked.item[picked.key] = rawValue;
    } else {
      const cur = get(b, path);
      set(b, path, (isLines || Array.isArray(cur)) ? rawValue.split('\n') : rawValue);
    }
    if (path === 'title') {
      const titleEl = $('wb-doc-title');
      if (titleEl) titleEl.textContent = b.title || '제목 없음';
    }
    if (!copyLiveRaf) {
      copyLiveRaf = requestAnimationFrame(() => {
        copyLiveRaf = 0;
        renderCanvas();
      });
    }
  }

  function handleAction(action, el, event) {
    commitCopyLiveSession();
    const b = board();
    if (action !== 'toggle-export' && exportMenuOpen) { exportMenuOpen = false; updateHeader(); }

    if (action === 'dismiss-toast') {
      toastMessage = '';
      if (toastTimer) { clearTimeout(toastTimer); toastTimer = 0; }
      renderToast();
      return;
    }
    if (action === 'open-text-to-plate') {
      finishEdit(true);
      exportMenuOpen = false;
      updateHeader();
      activeModal = 'text-to-plate';
      renderModal();
      setTimeout(() => $('ttp-input')?.focus(), 20);
      return;
    }
    if (action === 'open-master-tokens') {
      finishEdit(true);
      exportMenuOpen = false;
      updateHeader();
      masterDraft = typeof C.extractMasterTokens === 'function' ? C.extractMasterTokens(project, b) : null;
      if (masterDraft) masterDraft.svgProfile = svgProfile;
      activeModal = 'master-tokens';
      renderModal();
      return;
    }
    if (action === 'master-reset-custom-hex') {
      if (masterDraft) masterDraft.customPalette = null;
      renderModal();
      return;
    }
    if (action === 'master-apply-all') {
      if (!masterDraft || typeof C.applyMasterTokensToProject !== 'function') return;
      let count = 0;
      change(() => {
        const res = C.applyMasterTokensToProject(project, masterDraft, { mutate: true });
        count = res.updatedCount;
        svgProfile = res.tokens.svgProfile || svgProfile;
      });
      showToast(`마스터 디자인 토큰을 워크스페이스 전체 ${count}개 보드에 일괄 적용했습니다 (⌘Z 실행 취소).`);
      return;
    }
    if (action === 'master-jump-board') {
      const targetId = el.dataset.id;
      if (targetId && project.boards.some(item => item.id === targetId)) {
        project.activeBoardId = targetId;
        clearSceneSelection();
        activeModal = null;
        render();
        scheduleFitZoom(true);
      }
      return;
    }
    if (action === 'download-delivery-zip') {
      if (typeof C.buildWorkspaceDeliveryZip !== 'function') return;
      const prof = masterDraft?.svgProfile || svgProfile;
      (async () => {
        try {
          const pngMap = new Map();
          if (zipIncludePng) {
            status('전체 보드 PNG(300dpi) 렌더링 및 ZIP 패키징 중...');
            for (const item of project.boards) {
              const svg = C.renderBoardSVG(item, { editing: false, showChecks: item.showChecks, grayscale });
              const res = await C.exportBoardPNG(item, svg, { grayscale, embedIR: embedIROnExport, screeningMode });
              pngMap.set(item.id, new Uint8Array(await res.blob.arrayBuffer()));
            }
          }
          const built = C.buildWorkspaceDeliveryZip(project, {
            svgProfile: prof,
            embedIR: embedIROnExport,
            grayscale,
            screeningMode,
            includeManifest: zipIncludeManifest,
            pngMap: zipIncludePng ? pngMap : null
          });
          if (!built.ok || !built.bytes) {
            showToast(built.reason || 'ZIP 납품 번들을 생성하지 못했습니다.', 'warn', 7000);
            return;
          }
          download(new Blob([built.bytes], { type: 'application/zip' }), built.filename);
          const kb = (built.totalBytes / 1024).toFixed(1);
          showToast(`ZIP 일괄 납품 완료 · ${built.filename} (${built.fileCount}개 파일 · ${kb} KB)`);
        } catch (err) {
          showToast('ZIP 생성 오류: ' + (err?.message || '오류'), 'warn', 7000);
        }
      })();
      return;
    }
    if (action === 'reset-board-custom-palette') {
      change(() => { delete b.customPalette; });
      status('팔레트 프리셋 기본 HEX 색상으로 복원했습니다.');
      return;
    }
    if (action === 'load-local-font') {
      $('custom-font-input')?.click();
      return;
    }
    if (action === 'open-ai-bridge') {
      finishEdit(true);
      exportMenuOpen = false;
      updateHeader();
      aiBridgeTab = el.dataset.tab === 'patch' ? 'patch' : 'brief';
      aiPatchPreview = null;
      activeModal = 'ai-bridge';
      renderModal();
      return;
    }
    if (action === 'ai-bridge-tab') {
      aiBridgeTab = el.dataset.tab === 'patch' ? 'patch' : 'brief';
      renderModal();
      return;
    }
    if (action === 'ai-copy-brief') {
      const briefRes = typeof C.buildAiEditBrief === 'function' ? C.buildAiEditBrief(b, { request: aiBriefRequest }) : null;
      if (!briefRes?.ok) return;
      if (navigator.clipboard?.writeText) {
        navigator.clipboard.writeText(briefRes.prompt).then(
          () => showToast(`AI 수정 브리프를 복사했습니다 (약 ${briefRes.approxTokens}토큰 · PII 차단).`),
          () => showToast('브리프 생성 완료 (텍스트 영역에서 직접 복사하세요).', 'ok')
        );
      } else {
        showToast('브리프 생성 완료 (텍스트 영역에서 직접 복사하세요).', 'ok');
      }
      return;
    }
    if (action === 'ai-fill-sample-patch') {
      const sample = {
        patch: {
          title: (b.title || '도식') + ' (개선안)',
          palette: 'pattern-c',
          cornerStyle: 'sharp',
          ...(b.kind === 'process' && b.process?.steps?.length ? {
            process: {
              steps: b.process.steps.map((s, idx) => idx === 0
                ? { ...s, title: '핵심 목표 정립', items: ['추진 범위 확정 · 기준 합의'] }
                : s)
            }
          } : {})
        }
      };
      aiPatchInputText = JSON.stringify(sample, null, 2);
      aiPatchPreview = null;
      renderModal();
      return;
    }
    if (action === 'ai-patch-clear') {
      aiPatchInputText = '';
      aiPatchPreview = null;
      renderModal();
      return;
    }
    if (action === 'ai-patch-analyze') {
      const box = $('ai-patch-input');
      if (box) aiPatchInputText = box.value;
      aiPatchPreview = typeof C.parseAiPatchInput === 'function'
        ? C.parseAiPatchInput(aiPatchInputText, b, { screeningMode })
        : { ok: false, error: 'AI 패치 분석기를 사용할 수 없습니다.' };
      renderModal();
      return;
    }
    if (action === 'ai-patch-reject') {
      aiPatchPreview = null;
      renderModal();
      showToast('AI 패치 제안을 거절했습니다. 원본 보드는 그대로 유지됩니다.');
      return;
    }
    if (action === 'ai-patch-accept') {
      if (!aiPatchPreview?.ok || !aiPatchPreview.candidateBoard) return;
      const accepted = copy(aiPatchPreview.candidateBoard);
      const count = aiPatchPreview.fieldChanges?.length || 0;
      aiPatchPreview = null;
      aiPatchInputText = '';
      activeModal = null;
      change(() => {
        accepted.id = b.id;
        project.boards[boardIndex()] = accepted;
        clearSceneSelection();
      });
      scheduleFitZoom(true);
      showToast(`AI 패치 ${count}건을 수락하여 보드에 반영했습니다 (⌘Z 실행 취소 가능).`);
      return;
    }
    if (action === 'open-balance-preflight') {
      activeDrawer = 'preflight';
      drawerOpen = true;
      render();
      setTimeout(() => {
        $('preflight-text-balance')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }, 30);
      return;
    }
    if (action === 'focus-balance-path') {
      const path = el.dataset.path;
      if (!path) return;
      selected = path;
      if (sceneMode(b)) {
        mode = 'copy';
        activeDrawer = 'copy';
      } else {
        mode = 'copy';
        activeDrawer = 'copy';
      }
      drawerOpen = true;
      render();
      setTimeout(() => {
        const escaped = typeof CSS !== 'undefined' && CSS.escape ? CSS.escape(path) : path.replace(/["\\]/g, '\\$&');
        const field = mount.querySelector(`[data-copy-live-path="${escaped}"], [data-path="${escaped}"]`);
        if (field) {
          field.focus();
          field.scrollIntoView({ block: 'center' });
        }
      }, 30);
      return;
    }
    if (action === 'ttp-example') {
      const exId = el.dataset.exampleId;
      const ex = (C.TEXT_TO_PLATE_EXAMPLES || []).find(item => item.id === exId);
      if (!ex) return;
      ttpInputText = ex.text;
      const ta = $('ttp-input');
      if (ta) ta.value = ex.text;
      refreshTtpLive();
      return;
    }
    if (action === 'ttp-create-new' || action === 'ttp-apply-current') {
      const rank = Number(el.dataset.rank);
      const res = ttpCachedResult || buildTtpResult(ttpInputText);
      const picked = res?.proposals?.find(p => p.rank === rank);
      if (!picked || !picked.board) return;
      activeModal = null;
      change(() => {
        const nb = copy(picked.board);
        if (action === 'ttp-create-new') {
          nb.id = uid('b');
          project.boards.push(nb);
          project.activeBoardId = nb.id;
          mode = 'copy';
          activeDrawer = 'copy';
          drawerOpen = true;
        } else {
          nb.id = b.id;
          project.boards[boardIndex()] = nb;
          mode = 'structure';
          activeDrawer = 'structure';
          drawerOpen = true;
        }
        clearSceneSelection();
      });
      scheduleFitZoom(true);
      showToast(action === 'ttp-create-new'
        ? `${picked.label}(${picked.engineLabel})으로 새 보드를 생성했습니다. 문구를 바로 수정할 수 있습니다.`
        : `${picked.label}(${picked.engineLabel})을 현재 보드에 적용했습니다.`);
      return;
    }
    if (action === 'morph-engine') {
      const targetEngine = el.dataset.targetEngine;
      if (!targetEngine || sceneMode(b) || typeof C.morphBoardEngine !== 'function') return;
      if (currentMorphKey(b) === targetEngine) return;
      let res;
      change(() => {
        res = C.morphBoardEngine(b, targetEngine);
        project.boards[boardIndex()] = res.board;
        selected = null;
      });
      scheduleFitZoom(true);
      showToast(`형태 전환 완료 · 문구 ${res.preservedItemCount}개 유지 (${res.targetLabel} · ⌘Z 실행 취소)`);
      return;
    }
    if (action === 'close-modal') {
      activeModal = null;
      renderModal();
      return;
    }
    if (action === 'open-export-preview') {
      finishEdit(true);
      exportMenuOpen = false;
      updateHeader();
      activeModal = 'export-preview';
      renderModal();
      return;
    }
    if (action === 'confirm-bake') {
      activeModal = null;
      change(() => {
        const res = C.bakeBoardWithSnapshot(b);
        if (res?.board) project.boards[boardIndex()] = res.board;
        mode = 'layout';
        activeDrawer = 'structure';
        drawerOpen = true;
        clearSceneSelection();
      });
      scheduleFitZoom(true);
      status('자유 배치(Bake)로 변환했습니다. 변환 전 구조 원본이 버전 이력에 자동 백업되었습니다.');
      return;
    }
    if (action === 'restore-pre-bake') {
      if (!C.findPreBakeRevision(b)) {
        status('복원할 Bake 전 구조 원본이 없습니다. 구조 보기로 전환해 편집할 수 있습니다.', true);
        return;
      }
      activeModal = 'restore-confirm';
      renderModal();
      return;
    }
    if (action === 'confirm-restore-pre-bake') {
      activeModal = null;
      const res = C.restorePreBakeStructure(b);
      if (!res?.board) {
        renderModal();
        status('Bake 전 구조 원본을 찾을 수 없습니다.', true);
        return;
      }
      change(() => {
        project.boards[boardIndex()] = res.board;
        mode = 'structure';
        activeDrawer = 'structure';
        drawerOpen = true;
        clearSceneSelection();
      });
      scheduleFitZoom(true);
      status('Bake 전 구조 원본으로 복원했습니다.');
      return;
    }

    if (action === 'set-mode') {
      finishEdit(true);
      const nextMode = el.dataset.mode;
      if (nextMode === 'layout' && !sceneMode(b)) {
        if (b.scene) {
          change(() => { b.scene.enabled = true; });
        } else if (b.sourceMeta?.format !== 'svg') {
          activeModal = 'bake-confirm';
          renderModal();
          return;
        }
      } else if (nextMode === 'structure' && sceneMode(b)) {
        change(() => { b.scene.enabled = false; });
      }
      mode = nextMode;
      if (mode === 'copy') { activeDrawer = 'copy'; drawerOpen = true; }
      else if (mode === 'review') { activeDrawer = 'versions'; drawerOpen = true; }
      else if (mode === 'structure' || mode === 'layout') { activeDrawer = 'structure'; drawerOpen = true; }
      clearSceneSelection();
      render();
      if (mode !== 'review' && !userCustomZoom) scheduleFitZoom(false);
      return;
    }

    if (action === 'rail') {
      const target = el.dataset.drawer;
      if (drawerOpen && activeDrawer === target) drawerOpen = false;
      else { activeDrawer = target; drawerOpen = true; }
      render();
      return;
    }
    if (action === 'close-drawer') { drawerOpen = false; render(); return; }
    if (action === 'toggle-inspector') { inspectorOpen = !inspectorOpen; render(); return; }
    if (action === 'toggle-theme') { theme = theme === 'dark' ? 'light' : 'dark'; applyTheme(); return; }
    if (action === 'lock') { lockApp(); return; }
    if (action === 'toggle-export') { exportMenuOpen = !exportMenuOpen; updateHeader(); return; }
    if (action === 'open') { openFilesDialog(); return; }
    if (action === 'open-folder') { openFolderDialog(); return; }
    if (action === 'save') { saveProject(false); return; }
    if (action === 'save-as' || action === 'save-v5-copy') { saveProject(true); return; }
    if (action === 'save-overwrite-confirm') { saveProject(false, true); return; }
    if (action === 'dismiss-protect') { protectBanner = false; updateHeader(); return; }
    if (action === 'export-svg') { exportCurrent('svg'); return; }
    if (action === 'export-png') { exportCurrent('png'); return; }
    if (action === 'copy-png') { exportCurrent('copy-png'); return; }
    if (action === 'export-v4') { exportCurrent('v4'); return; }
    if (action === 'print') { exportCurrent('print'); return; }
    if (action === 'batch-svg') { batchExport('svg'); return; }
    if (action === 'batch-png') { batchExport('png'); return; }
    if (action === 'set-stage-view') {
      const nextView = el.dataset.view;
      if (!['diagram', 'a4', 'table-cell'].includes(nextView)) return;
      stageViewMode = nextView;
      a4Preview = nextView === 'a4';
      if (!userCustomZoom) applyFitZoom();
      else renderCanvas();
      return;
    }
    if (action === 'set-svg-profile') {
      const nextProf = el.dataset.profile;
      if (!['used-weights', 'hwpx-lite', 'full-embed'].includes(nextProf)) return;
      svgProfile = nextProf;
      updateHeader();
      if (activeModal === 'export-preview') renderModal();
      status('SVG 출력 프로파일: ' + (C.SVG_PROFILES?.[svgProfile]?.label || svgProfile));
      return;
    }
    if (action === 'toggle-a4') {
      stageViewMode = stageViewMode === 'a4' ? 'diagram' : 'a4';
      a4Preview = stageViewMode === 'a4';
      if (!userCustomZoom) applyFitZoom();
      else renderCanvas();
      return;
    }
    if (action === 'undo') { restoreHistory(undo, redo); return; }
    if (action === 'redo') { restoreHistory(redo, undo); return; }
    if (action === 'zoom-in') { setZoom(zoom + 0.12); return; }
    if (action === 'zoom-out') { setZoom(zoom - 0.12); return; }
    if (action === 'zoom-100') { setZoom(1); return; }
    if (action === 'zoom-fit') { applyFitZoom(); return; }

    if (action === 'switch') {
      finishEdit(true);
      project.activeBoardId = el.dataset.id;
      clearSceneSelection();
      diffBaseRevId = '';
      mode = sceneMode(board()) ? 'layout' : 'structure';
      persist();
      render();
      scheduleFitZoom(true);
      return;
    }
    if (action === 'svg-paste-import') {
      const box = $('svg-paste-input');
      const code = box?.value?.trim() || '';
      if (!code || !/<svg[\s>]/i.test(code)) {
        status('유효한 <svg>...</svg> 코드를 붙여넣어 주세요.', true);
        return;
      }
      const res = importSvgCodeAsNewBoard(code, 'pasted-layer.svg');
      if (res?.ok && box) box.value = '';
      return;
    }
    if (action === 'copy-layer-spec') {
      const promptText = typeof C.getLayerSvgPromptTemplate === 'function'
        ? C.getLayerSvgPromptTemplate()
        : (C.LAYER_SVG_SPEC_PROMPT || '');
      if (navigator.clipboard?.writeText) {
        navigator.clipboard.writeText(promptText).then(
          () => status('diff.plate Layer SVG Spec v1 AI 프롬프트 규격을 복사했습니다.'),
          () => status('클립보드 복사에 실패했습니다.', true)
        );
      } else {
        status('이 환경은 클립보드 복사를 지원하지 않습니다.', true);
      }
      return;
    }
    if (action === 'load-pilot-svg') {
      if (!C.PILOT_LAYER_SVG) { status('합성 파일럿 레이어 SVG를 찾을 수 없습니다.', true); return; }
      importSvgCodeAsNewBoard(C.PILOT_LAYER_SVG, 'pilot-layer-diagram.svg');
      return;
    }
    if (action === 'create-empty-quick') {
      change(() => {
        const nb = C.createEmptyBoard(b.kind, '새 도식');
        nb.id = uid('b');
        C.createRevisionSnapshot(nb, { rev: 0, label: 'v0-원본', locked: true });
        project.boards.push(nb);
        project.activeBoardId = nb.id;
        mode = 'structure';
      });
      scheduleFitZoom(true);
      return;
    }
    if (action === 'duplicate') {
      change(() => {
        const nb = copy(b);
        nb.id = uid('b');
        nb.title = (nb.title || '도식') + ' 복사';
        project.boards.push(nb);
        project.activeBoardId = nb.id;
      });
      scheduleFitZoom(true);
      return;
    }
    if (action === 'delete') {
      if (project.boards.length <= 1) { status('보드는 하나 이상 남아 있어야 합니다.', true); return; }
      change(() => {
        project.boards = project.boards.filter(x => x.id !== b.id);
        project.activeBoardId = project.boards[0].id;
        selected = null;
        selectedNodes.clear();
      });
      scheduleFitZoom(true);
      return;
    }
    if (action === 'reset') {
      change(() => {
        project = starterProject();
        selected = null;
        selectedNodes.clear();
        mode = sceneMode(board()) ? 'copy' : 'structure';
      });
      scheduleFitZoom(true);
      status('초기 예시 프로젝트로 되돌렸습니다.');
      return;
    }

    if (action === 'ws-open' || action === 'ws-append') {
      const item = workspaceFiles[Number(el.dataset.wsIdx)];
      if (!item?.handle) return;
      item.handle.getFile().then(file => ingestFiles([file], action === 'ws-open' ? item.handle : null, action === 'ws-append'));
      return;
    }

    if (action === 'quick-draft-new' || action === 'quick-draft-replace') {
      const text = $('quick-draft-text')?.value || '';
      const title = $('quick-draft-title')?.value || '새 도식';
      const kind = $('quick-draft-kind')?.value || b.kind;
      if (!text.trim()) { status('초안 내용을 입력하세요.', true); return; }
      change(() => {
        const nb = C.parseOutlineToBoard(text, { kind, title, palette: b.palette, baseBoard: action === 'quick-draft-replace' ? copy(b) : undefined });
        C.createRevisionSnapshot(nb, { rev: 0, label: 'v0-원본', locked: true });
        if (action === 'quick-draft-new') {
          nb.id = uid('b');
          project.boards.push(nb);
          project.activeBoardId = nb.id;
        } else {
          nb.id = b.id;
          project.boards[boardIndex()] = nb;
        }
        mode = 'structure';
      });
      scheduleFitZoom(true);
      status('빠른 초안을 생성했습니다.');
      return;
    }

    if (action === 'convert-kind') {
      const targetKind = $('convert-kind-select')?.value;
      if (!targetKind || targetKind === b.kind) return;
      let res;
      change(() => {
        res = C.convertBoardKind(b, targetKind);
        project.boards[boardIndex()] = res.board;
        selected = null;
      });
      scheduleFitZoom(true);
      status(kinds[targetKind] + ' 유형으로 전환했습니다 (매핑 ' + res.mappedFields.length + '개' + (res.droppedFields.length ? ', 제외 ' + res.droppedFields.length + '개' : '') + ').');
      return;
    }

    if (action === 'bake-scene') {
      activeModal = 'bake-confirm';
      renderModal();
      return;
    }

    if (action === 'scene-to-template') {
      change(() => {
        if (b.scene) b.scene.enabled = false;
        mode = 'structure';
        selected = null;
        selectedNodes.clear();
      });
      return;
    }

    if (action === 'scene-add-node' || action === 'scene-add-graphic') {
      const sc = activeScene();
      if (!sc) return;
      const gKind = action === 'scene-add-graphic' ? $('scene-graphic-kind')?.value : null;
      const graphic = gKind ? C.createGraphic(gKind) : undefined;
      const [w, h] = ({ text: [220, 68], rect: [120, 64], ellipse: [64, 64], line: [160, 20] })[gKind] || [220, 92];
      change(() => {
        sc.nodes.push(C.createSceneNode({
          id: uid('n'), x: 36, y: Math.min(sc.height - h - 10, 40 + (sc.nodes.length % 6) * 28),
          w, h, title: gKind === 'text' ? '새 글상자' : graphic ? '' : '새 카드',
          ...(graphic ? { graphic } : {})
        }));
        selected = 'scene.nodes.' + (sc.nodes.length - 1);
        selectedNodes = new Set([selected]);
      });
      return;
    }

    if (action === 'scene-add-edge') {
      const sc = activeScene();
      if (!sc || sc.nodes.length < 2) { status('연결하려면 요소가 2개 이상 필요합니다.', true); return; }
      const from = sc.nodes[0].id;
      const to = sc.nodes[1].id;
      change(() => {
        sc.edges.push({ id: uid('e'), from, to, fromPort: 'auto', toPort: 'auto', via: [], style: 'solid', tone: 'blue', label: '', labelAt: null });
        selected = 'scene.edges.' + (sc.edges.length - 1);
        selectedNodes.clear();
      });
      return;
    }

    if (action === 'scene-select') {
      const path = el.dataset.path;
      auditFocusIds.clear();
      if (event?.shiftKey && path.startsWith('scene.nodes.')) {
        if (selectedNodes.has(path)) selectedNodes.delete(path);
        else selectedNodes.add(path);
        selected = path;
        selectedGroupId = null;
      } else {
        selected = path;
        selectedNodes = path.startsWith('scene.nodes.') ? new Set([path]) : new Set();
        const picked = sceneItem(path);
        if (picked?.collection === 'nodes' && picked.item.groupId) {
          editingGroupId = picked.item.groupId;
          selectedGroupId = picked.item.groupId;
        } else {
          selectedGroupId = null;
          editingGroupId = null;
        }
      }
      render();
      return;
    }

    if (action === 'toggle-layer-fold') {
      const lid = el.dataset.layerId;
      if (collapsedLayerIds.has(lid)) collapsedLayerIds.delete(lid);
      else collapsedLayerIds.add(lid);
      $('wb-drawer').innerHTML = renderDrawer();
      return;
    }
    if (action === 'toggle-group-fold') {
      const gid = el.dataset.groupId;
      if (collapsedGroupIds.has(gid)) collapsedGroupIds.delete(gid);
      else collapsedGroupIds.add(gid);
      $('wb-drawer').innerHTML = renderDrawer();
      return;
    }
    if (action === 'layer-vis') {
      const sc = activeScene();
      const lid = el.dataset.layerId;
      if (!sc || !lid) return;
      change(() => {
        sc.layers ||= [];
        let layer = sc.layers.find(l => l.id === lid);
        if (!layer) { layer = { id: lid, name: lid, visible: true, locked: false }; sc.layers.push(layer); }
        layer.visible = layer.visible === false ? true : false;
      });
      return;
    }
    if (action === 'layer-lock-folder') {
      const sc = activeScene();
      const lid = el.dataset.layerId;
      if (!sc || !lid) return;
      change(() => {
        sc.layers ||= [];
        let layer = sc.layers.find(l => l.id === lid);
        if (!layer) { layer = { id: lid, name: lid, visible: true, locked: false }; sc.layers.push(layer); }
        layer.locked = !layer.locked;
      });
      return;
    }
    if (action === 'layer-move-up' || action === 'layer-move-down') {
      const sc = activeScene();
      const lid = el.dataset.layerId;
      if (!sc || !Array.isArray(sc.layers)) return;
      const idx = sc.layers.findIndex(l => l.id === lid);
      const next = action === 'layer-move-up' ? idx - 1 : idx + 1;
      if (idx < 0 || next < 0 || next >= sc.layers.length) return;
      change(() => { [sc.layers[idx], sc.layers[next]] = [sc.layers[next], sc.layers[idx]]; });
      return;
    }
    if (action === 'group-select') {
      const gid = el.dataset.groupId;
      auditFocusIds.clear();
      selectGroup(gid);
      if (mode !== 'layout') mode = 'layout';
      render();
      return;
    }
    if (action === 'enter-group-edit') {
      const gid = el.dataset.groupId || selectedGroupId;
      if (!gid) return;
      enterGroupEdit(gid);
      render();
      return;
    }
    if (action === 'exit-group-edit') {
      exitGroupEdit();
      render();
      return;
    }
    if (action === 'group-vis') {
      const sc = activeScene();
      const gid = el.dataset.groupId;
      const entries = groupNodeEntries(sc, gid);
      if (!entries.length) return;
      const nextHidden = !entries.every(e => Boolean(e.node.hidden));
      change(() => {
        entries.forEach(e => {
          if (nextHidden) e.node.hidden = true;
          else delete e.node.hidden;
        });
      });
      return;
    }
    if (action === 'group-lock') {
      const sc = activeScene();
      const gid = el.dataset.groupId;
      const entries = groupNodeEntries(sc, gid);
      if (!entries.length) return;
      const nextLocked = !entries.every(e => Boolean(e.node.locked || lockedLayerIds.has(e.node.id)));
      change(() => {
        entries.forEach(e => {
          if (nextLocked) { e.node.locked = true; lockedLayerIds.add(e.node.id); }
          else { delete e.node.locked; lockedLayerIds.delete(e.node.id); }
        });
      });
      return;
    }
    if (action === 'group-delete') {
      const sc = activeScene();
      const gid = el.dataset.groupId;
      if (!sc || !gid) return;
      const victimIds = new Set(sc.nodes.filter(n => n.groupId === gid).map(n => n.id));
      change(() => {
        sc.nodes = sc.nodes.filter(n => n.groupId !== gid);
        sc.edges = sc.edges.filter(e => e.from !== gid && e.to !== gid && !victimIds.has(e.from) && !victimIds.has(e.to));
        clearSceneSelection();
      });
      return;
    }
    if (action === 'node-vis') {
      const sc = activeScene();
      const nid = el.dataset.nodeId;
      const node = sc?.nodes.find(n => n.id === nid);
      if (!node) return;
      change(() => {
        if (node.hidden) { delete node.hidden; hiddenLayerIds.delete(nid); }
        else { node.hidden = true; hiddenLayerIds.add(nid); }
      });
      return;
    }
    if (action === 'layer-lock') {
      const sc = activeScene();
      const nid = el.dataset.nodeId;
      const node = sc?.nodes.find(n => n.id === nid);
      if (node) {
        change(() => {
          if (node.locked || lockedLayerIds.has(nid)) { delete node.locked; lockedLayerIds.delete(nid); }
          else { node.locked = true; lockedLayerIds.add(nid); }
        });
      } else {
        if (lockedLayerIds.has(nid)) lockedLayerIds.delete(nid);
        else lockedLayerIds.add(nid);
        render();
      }
      return;
    }

    if (action === 'scene-dup') {
      const picked = sceneItem();
      const sc = activeScene();
      if (!picked || picked.collection !== 'nodes' || !sc) return;
      change(() => {
        const cloneNode = copy(picked.item);
        cloneNode.id = uid('n');
        cloneNode.x = clamp(cloneNode.x + 14, 0, 600 - cloneNode.w);
        cloneNode.y = clamp(cloneNode.y + 14, 0, sc.height - cloneNode.h);
        sc.nodes.push(cloneNode);
        selected = 'scene.nodes.' + (sc.nodes.length - 1);
        selectedNodes = new Set([selected]);
      });
      return;
    }

    if (action === 'scene-backward' || action === 'scene-forward') {
      const picked = sceneItem();
      const sc = activeScene();
      if (!picked || picked.collection !== 'nodes' || !sc) return;
      const idx = picked.index;
      const next = action === 'scene-backward' ? idx - 1 : idx + 1;
      if (next < 0 || next >= sc.nodes.length) return;
      change(() => {
        [sc.nodes[idx], sc.nodes[next]] = [sc.nodes[next], sc.nodes[idx]];
        selected = 'scene.nodes.' + next;
        selectedNodes = new Set([selected]);
      });
      return;
    }

    if (action === 'scene-del') {
      const picked = sceneItem(el.dataset.path || selected);
      const sc = activeScene();
      if (!picked || !sc) return;
      change(() => {
        sc[picked.collection] = sc[picked.collection].filter(x => x !== picked.item);
        if (picked.collection === 'nodes') sc.edges = sc.edges.filter(e => e.from !== picked.item.id && e.to !== picked.item.id);
        selected = null;
        selectedNodes.clear();
      });
      return;
    }

    if (action === 'scene-delete-multi') {
      const sc = activeScene();
      if (!sc || !selectedNodes.size) return;
      const victims = new Set([...selectedNodes].map(p => sceneItem(p)?.item?.id).filter(Boolean));
      change(() => {
        sc.nodes = sc.nodes.filter(n => !victims.has(n.id));
        sc.edges = sc.edges.filter(e => !victims.has(e.from) && !victims.has(e.to));
        selected = null;
        selectedNodes.clear();
      });
      return;
    }

    if (action === 'align-nodes') { alignSelectedNodes(el.dataset.align); return; }

    if (action === 'edge-add-via' || action === 'edge-clear-via') {
      const picked = sceneItem(el.dataset.path || selected);
      const sc = activeScene();
      if (!picked || picked.collection !== 'edges' || !sc) return;
      change(() => {
        if (action === 'edge-clear-via') { picked.item.via = []; picked.item.labelAt = null; }
        else {
          const fn = sc.nodes.find(n => n.id === picked.item.from);
          const tn = sc.nodes.find(n => n.id === picked.item.to);
          const mx = fn && tn ? round2((fn.x + fn.w / 2 + tn.x + tn.w / 2) / 2) : 300;
          const my = fn && tn ? round2((fn.y + fn.h / 2 + tn.y + tn.h / 2) / 2) : 200;
          picked.item.via = [...(picked.item.via || []), [mx, my]];
        }
      });
      return;
    }

    if (action === 'pick-icon') {
      const targetPath = el.dataset.targetPath;
      const iconId = el.dataset.iconId;
      change(() => {
        const picked = sceneItem(targetPath);
        if (picked) {
          if (iconId) picked.item.icon = iconId;
          else delete picked.item.icon;
        } else {
          set(b, targetPath, iconId);
        }
      });
      return;
    }

    if (action === 'icon-tag') { iconTag = el.dataset.tag; $('wb-inspector').innerHTML = renderInspector(); return; }

    if (action === 'copy-replace-all') {
      const findText = $('copy-replace-find')?.value ?? copyReplaceFind;
      const replaceText = $('copy-replace-with')?.value ?? copyReplaceWith;
      copyReplaceFind = findText;
      copyReplaceWith = replaceText;
      if (!findText) {
        status('찾을 단어를 입력해 주세요.', true);
        return;
      }
      const items = extractBoardCopyItems(b);
      let count = 0;
      change(() => {
        for (const it of items) {
          if (!it.text.includes(findText)) continue;
          const nextText = it.text.split(findText).join(replaceText);
          const picked = sceneItem(it.path);
          if (picked) {
            picked.item[picked.key] = nextText;
          } else {
            const cur = get(b, it.path);
            set(b, it.path, Array.isArray(cur) ? nextText.split('\n') : nextText);
          }
          count++;
        }
      });
      status(count ? `문구 ${count}곳에서 ‘${findText}’을(를) 일괄 치환했습니다.` : `‘${findText}’와 일치하는 문구가 없습니다.`, !count);
      return;
    }

    if (action === 'cat-filter') { catalogFilter = el.dataset.cat; $('wb-drawer').innerHTML = renderDrawer(); return; }

    if (action === 'tpl-new' || action === 'tpl-replace') {
      const tpl = allTemplates.find(t => t.id === el.dataset.tplId);
      if (!tpl) return;
      change(() => {
        const nb = copy(tpl.board);
        if (!Array.isArray(nb.revisions) || !nb.revisions.length) {
          C.createRevisionSnapshot(nb, { rev: 0, label: 'v0-원본', locked: true });
        }
        if (action === 'tpl-new') {
          nb.id = uid('b');
          project.boards.push(nb);
          project.activeBoardId = nb.id;
          mode = 'copy';
          activeDrawer = 'copy';
          drawerOpen = true;
        } else {
          nb.id = b.id;
          project.boards[boardIndex()] = nb;
          const hasLayerSpec = Boolean(nb.scene?.layers?.length || nb.scene?.nodes?.some(n => n.groupId));
          mode = hasLayerSpec ? 'layout' : (sceneMode(nb) ? 'copy' : 'structure');
          if (hasLayerSpec) { activeDrawer = 'structure'; drawerOpen = true; }
        }
        clearSceneSelection();
      });
      scheduleFitZoom(true);
      status(action === 'tpl-new'
        ? tpl.name + ' 새 보드를 추가하고 문구 편집으로 이동했습니다.'
        : tpl.name + ' 구조를 현재 보드에 적용했습니다.');
      return;
    }

    if (action === 'rev-save') {
      const lbl = $('rev-label-input')?.value?.trim();
      change(() => {
        b.revision = (b.revision || 1) + 1;
        C.createRevisionSnapshot(b, { rev: b.revision, label: lbl || ('v' + b.revision) });
      });
      status('버전 스냅샷을 저장했습니다.');
      return;
    }

    if (action === 'rev-restore') {
      const revId = el.dataset.revId;
      change(() => {
        const restored = C.restoreRevision(b, revId);
        if (restored) project.boards[boardIndex()] = restored;
      });
      status('선택한 스냅샷으로 복원했습니다.');
      return;
    }

    if (action === 'rev-compare') {
      diffBaseRevId = el.dataset.revId;
      mode = 'review';
      render();
      return;
    }
    if (action === 'open-review') { mode = 'review'; render(); return; }
    if (action === 'diff-view') { diffView = el.dataset.view; renderCanvas(); return; }

    if (action === 'copy-mail-subject' || action === 'copy-mail-body') {
      const target = $(action === 'copy-mail-subject' ? 'review-mail-subject' : 'review-mail-body');
      if (target && navigator.clipboard?.writeText) {
        navigator.clipboard.writeText(target.value).then(() => status('메일 내용을 복사했습니다.'), () => status('복사에 실패했습니다.', true));
      }
      return;
    }

    if (action === 'auto-fit') { autoFitCurrentBoard(); return; }
    if (action === 'set-rag-mode') {
      const nextRag = el.dataset.ragMode;
      if (!['off', 'natural', 'near-perfect'].includes(nextRag)) return;
      if ((b.ragMode || 'off') === nextRag) return;
      change(() => { b.ragMode = nextRag; });
      const audit = typeof C.auditBoardRag === 'function' ? C.auditBoardRag(b) : null;
      status(nextRag === 'off'
        ? '문단 래그 보정(Good Rag)을 껐습니다.'
        : 'Good Rag (' + (cardTypography.ragMode[nextRag] || nextRag) + '): ' + formatRagSummary(audit));
      return;
    }
    if (action === 'audit-focus') {
      const issues = typeof C.auditSceneLayout === 'function' ? C.auditSceneLayout(b) : [];
      const issue = issues[Number(el.dataset.issueIdx)];
      if (!issue || !activeScene()) return;
      mode = 'layout';
      auditFocusIds = new Set(issue.nodeIds || []);
      const sc = activeScene();
      const firstId = issue.nodeIds?.[0];
      const idx = sc.nodes.findIndex(n => n.id === firstId);
      if (idx >= 0) {
        const path = 'scene.nodes.' + idx;
        if (sc.nodes[idx].groupId) enterGroupEdit(sc.nodes[idx].groupId, path);
        else { selected = path; selectedNodes = new Set([path]); selectedGroupId = null; editingGroupId = null; }
      }
      render();
      status('검출 위치: ' + issue.message);
      return;
    }
    if (action === 'audit-fix-one') {
      const issues = typeof C.auditSceneLayout === 'function' ? C.auditSceneLayout(b) : [];
      const issue = issues[Number(el.dataset.issueIdx)];
      if (!issue || typeof C.autoFixSceneLayoutIssue !== 'function') return;
      let res;
      change(() => { res = C.autoFixSceneLayoutIssue(b, issue); });
      auditFocusIds.clear();
      render();
      status(res?.message || '자동 보정을 적용했습니다.');
      return;
    }
    if (action === 'audit-fix-all') {
      if (typeof C.auditSceneLayout !== 'function' || typeof C.autoFixSceneLayoutIssue !== 'function') return;
      let fixedCount = 0;
      change(() => {
        for (let pass = 0; pass < 4; pass++) {
          const issues = C.auditSceneLayout(b).filter(it => it.fixable);
          if (!issues.length) break;
          let progress = 0;
          for (const it of issues) {
            const r = C.autoFixSceneLayoutIssue(b, it);
            if (r?.fixed) { fixedCount++; progress++; }
          }
          if (!progress) break;
        }
      });
      auditFocusIds.clear();
      render();
      status('레이아웃 검수 ' + fixedCount + '건을 자동 보정했습니다.');
      return;
    }
    if (action === 'apply-common-style') {
      change(() => {
        const style = { palette: b.palette, face: b.face, mm: b.mm, dpi: b.dpi, cardPadding: b.cardPadding, cardLeading: b.cardLeading, maxHeightMm: 250 };
        project.printStyle = style;
        project.boards.forEach(item => {
          item.palette = style.palette; item.face = style.face; item.mm = style.mm;
          item.dpi = style.dpi; item.cardPadding = style.cardPadding; item.cardLeading = style.cardLeading;
        });
      });
      status('모든 보드에 현재 보드의 공통 스타일·규격을 적용했습니다.');
      return;
    }

    if (action === 'pii-mode') { screeningMode = el.dataset.mode; render(); return; }
    if (action === 'mask-one') {
      const scr = C.screenProject(project, { mode: screeningMode });
      const finding = scr.findings[Number(el.dataset.findingIdx)];
      if (!finding) return;
      change(() => {
        const res = C.maskFinding(project, finding, { mode: screeningMode, includeWarnings: true });
        if (res.masked) project = res.project;
      });
      status('선택한 항목을 마스킹했습니다.');
      return;
    }
    if (action === 'mask-all') {
      let count = 0;
      change(() => {
        const res = C.maskProjectFindings(project, { mode: screeningMode, includeWarnings: false });
        project = res.project;
        count = res.maskedCount;
      });
      status(count + '개 항목을 일괄 마스킹했습니다.');
      return;
    }
    if (action === 'jump-finding') {
      project.activeBoardId = el.dataset.boardId;
      selected = el.dataset.field;
      render();
      return;
    }

    if (action === 'json-copy') {
      const box = $('json-source-box');
      if (box && navigator.clipboard?.writeText) {
        navigator.clipboard.writeText(box.value).then(() => status('보드 JSON을 복사했습니다.'), () => {});
      }
      return;
    }
    if (action === 'json-apply') {
      const box = $('json-source-box');
      if (!box) return;
      try {
        const parsed = JSON.parse(box.value);
        if (!C.validBoard(parsed)) throw new Error('보드 스키마가 올바르지 않습니다.');
        change(() => {
          parsed.id = b.id;
          project.boards[boardIndex()] = C.normalizeBoard(parsed);
        });
        status('JSON 변경 사항을 적용했습니다.');
      } catch (err) {
        status('JSON 적용 실패: ' + err.message, true);
      }
      return;
    }

    if (action === 'add') {
      change(() => {
        const arr = get(b, el.dataset.array);
        if (!Array.isArray(arr)) return;
        if (el.dataset.template === 'editorial') {
          const sample = get(editorialModel(b), el.dataset.array)[0];
          arr.push(copy(arr.at(-1) || sample));
          if (el.dataset.array === 'crossmatrix.columns') b.crossmatrix.rows.forEach(r => r.cells.push(0));
        } else arr.push(newTemplateItem(el.dataset.template));
        if (el.dataset.template === 'column') b.hybrid.rows.forEach(r => r.cells.push(''));
      });
      return;
    }
    if (['remove', 'up', 'down'].includes(action)) {
      const parts = el.dataset.path.split('.');
      const i = Number(parts.pop());
      const arr = get(b, parts.join('.'));
      if (!Array.isArray(arr)) return;
      const j = action === 'up' ? i - 1 : i + 1;
      if (action !== 'remove' && (j < 0 || j >= arr.length)) return;
      change(() => {
        if (action === 'remove') {
          if (parts.join('.') === 'hierarchy.nodes') {
            const nid = arr[i].id;
            b.hierarchy.edges = b.hierarchy.edges.filter(e => e.from !== nid && e.to !== nid);
            b.hierarchy.nodes.forEach(n => { if (n.parent === nid) n.parent = null; });
          }
          arr.splice(i, 1);
          if (parts.join('.') === 'hybrid.columns') b.hybrid.rows.forEach(r => r.cells.splice(i, 1));
          if (parts.join('.') === 'crossmatrix.columns') b.crossmatrix.rows.forEach(r => r.cells.splice(i, 1));
        } else {
          [arr[i], arr[j]] = [arr[j], arr[i]];
          if (parts.join('.') === 'hybrid.columns') b.hybrid.rows.forEach(r => { [r.cells[i], r.cells[j]] = [r.cells[j], r.cells[i]]; });
          if (parts.join('.') === 'crossmatrix.columns' || parts.join('.') === 'strata.pillars') {
            b[b.kind].rows.forEach(r => { [r.cells[i], r.cells[j]] = [r.cells[j], r.cells[i]]; });
          }
          if (parts.join('.') === 'strata.groups') {
            const swap = a => a.slice(2).concat(a.slice(0, 2));
            b.strata.pillars = swap(b.strata.pillars);
            b.strata.rows.forEach(r => { r.cells = swap(r.cells); });
          }
        }
        selected = null;
      });
    }
  }

  function computeSnap(movingIds, dx, dy, origRects, sc) {
    snapGuides = [];
    const peers = sc.nodes.filter(n => !movingIds.has(n.id));
    const first = origRects[0];
    let nx = first.x + dx;
    let ny = first.y + dy;
    if (gridSnap) {
      nx = Math.round(nx / 8) * 8;
      ny = Math.round(ny / 8) * 8;
      return [nx - first.x, ny - first.y];
    }
    const thresh = 5;
    let bestDx = dx, bestDy = dy;
    const xTargets = [nx, nx + first.w / 2, nx + first.w];
    const yTargets = [ny, ny + first.h / 2, ny + first.h];
    for (const p of peers) {
      const px = [p.x, p.x + p.w / 2, p.x + p.w];
      for (const tx of xTargets) {
        for (const cx of px) {
          if (Math.abs(tx - cx) < thresh) {
            bestDx = dx + (cx - tx);
            snapGuides.push({ x1: cx, y1: 0, x2: cx, y2: sc.height });
            break;
          }
        }
      }
      const py = [p.y, p.y + p.h / 2, p.y + p.h];
      for (const ty of yTargets) {
        for (const cy of py) {
          if (Math.abs(ty - cy) < thresh) {
            bestDy = dy + (cy - ty);
            snapGuides.push({ x1: 0, y1: cy, x2: 600, y2: cy });
            break;
          }
        }
      }
    }
    return [bestDx, bestDy];
  }

  function installCanvasInteractions() {
    const grid = $('canvas-grid');
    let lastGroupClick = { groupId: null, time: 0 };
    grid.addEventListener('pointerdown', e => {
      if (e.button !== 0 || editor || mode === 'review') return;
      const svg = e.target.closest('svg');
      const free = !!activeScene();
      if (!svg) return;
      const ctm = svg.getScreenCTM();
      if (!ctm) return;
      const inv = ctm.inverse();
      const toSvg = (cx, cy) => [cx * inv.a + cy * inv.c + inv.e, cx * inv.b + cy * inv.d + inv.f];

      // Hierarchy node drag
      const hierTarget = !free ? e.target.closest('[data-draggable="1"]') : null;
      if (hierTarget && board().kind === 'hierarchy') {
        const node = board().hierarchy.nodes.find(n => n.id === hierTarget.dataset.nodeId);
        if (!node) return;
        const dir = board().hierarchy.direction === 'right' ? 'right' : 'down';
        drag = { kind: 'hier', id: e.pointerId, startX: e.clientX, startY: e.clientY, inv, node, dir, orig: (node.offset?.[dir] || [0, 0]).slice(), before: snapshot(), moved: false };
        grid.setPointerCapture(e.pointerId);
        e.preventDefault();
        return;
      }

      if (!free || mode !== 'layout') return;
      const sc = activeScene();

      // Via handle or label handle drag
      const viaEl = e.target.closest('[data-scene-via]');
      if (viaEl) {
        const picked = sceneItem(viaEl.dataset.path);
        const vIdx = Number(viaEl.dataset.sceneVia);
        if (picked && picked.item.via?.[vIdx]) {
          drag = { kind: 'via', id: e.pointerId, inv, edge: picked.item, vIdx, before: snapshot(), moved: false };
          grid.setPointerCapture(e.pointerId);
          e.preventDefault();
        }
        return;
      }
      const lblEl = e.target.closest('[data-scene-label-handle]');
      if (lblEl) {
        const picked = sceneItem(lblEl.dataset.path);
        if (picked) {
          drag = { kind: 'edge-label', id: e.pointerId, inv, edge: picked.item, before: snapshot(), moved: false };
          grid.setPointerCapture(e.pointerId);
          e.preventDefault();
        }
        return;
      }

      // 8-direction resize handle
      const handleEl = e.target.closest('[data-scene-handle]');
      if (handleEl) {
        const picked = sceneItem(handleEl.dataset.path);
        if (picked && !isNodeLocked(sc, picked.item)) {
          drag = {
            kind: 'resize', id: e.pointerId, dir: handleEl.dataset.sceneHandle,
            startX: e.clientX, startY: e.clientY, inv, item: picked.item,
            orig: { x: picked.item.x, y: picked.item.y, w: picked.item.w, h: picked.item.h },
            before: snapshot(), moved: false
          };
          grid.setPointerCapture(e.pointerId);
          e.preventDefault();
        }
        return;
      }

      // Scene node drag (group-level first unless inside editingGroupId)
      const nodeEl = e.target.closest('[data-scene-node]');
      if (nodeEl) {
        const path = nodeEl.dataset.path;
        const picked = sceneItem(path);
        if (!picked) return;
        auditFocusIds.clear();
        const gid = picked.item.groupId || null;
        if (editingGroupId && editingGroupId !== gid) {
          editingGroupId = null;
        }
        if (gid && editingGroupId !== gid) {
          const now = Date.now();
          if (!e.shiftKey && lastGroupClick.groupId === gid && now - lastGroupClick.time < 450) {
            lastGroupClick = { groupId: null, time: 0 };
            enterGroupEdit(gid, path);
            render();
            return;
          }
          const wasSameGroup = !e.shiftKey && selectedGroupId === gid;
          lastGroupClick = { groupId: gid, time: now };
          const entries = groupNodeEntries(sc, gid);
          const groupPaths = entries.map(en => en.path);
          if (e.shiftKey) {
            const allIn = groupPaths.every(p => selectedNodes.has(p));
            groupPaths.forEach(p => { if (allIn) selectedNodes.delete(p); else selectedNodes.add(p); });
            selectedGroupId = null;
            selected = groupPaths[0] || path;
          } else {
            selectGroup(gid);
          }
          const items = [...selectedNodes].map(p => sceneItem(p)?.item).filter(n => n && !isNodeLocked(sc, n));
          if (!items.length) { render(); return; }
          drag = {
            kind: 'move', id: e.pointerId, startX: e.clientX, startY: e.clientY, inv,
            items, origs: items.map(n => ({ x: n.x, y: n.y, w: n.w, h: n.h })),
            movingIds: new Set(items.map(n => n.id)),
            before: snapshot(), moved: false, skipRenderIfUnmoved: wasSameGroup
          };
          grid.setPointerCapture(e.pointerId);
          return;
        }
        const wasSameNode = !e.shiftKey && selected === path && selectedNodes.size === 1;
        if (e.shiftKey) {
          if (selectedNodes.has(path)) selectedNodes.delete(path);
          else selectedNodes.add(path);
          selected = path;
          if (!editingGroupId) selectedGroupId = null;
        } else if (!selectedNodes.has(path)) {
          selected = path;
          selectedNodes = new Set([path]);
          if (!editingGroupId) selectedGroupId = null;
        }
        if (isNodeLocked(sc, picked.item)) { render(); return; }
        const items = [...selectedNodes].map(p => sceneItem(p)?.item).filter(n => n && !isNodeLocked(sc, n));
        drag = {
          kind: 'move', id: e.pointerId, startX: e.clientX, startY: e.clientY, inv,
          items, origs: items.map(n => ({ x: n.x, y: n.y, w: n.w, h: n.h })),
          movingIds: new Set(items.map(n => n.id)),
          before: snapshot(), moved: false, skipRenderIfUnmoved: wasSameNode
        };
        grid.setPointerCapture(e.pointerId);
        return;
      }

      // Edge click
      const edgeEl = e.target.closest('[data-scene-edge]');
      if (edgeEl) {
        clearSceneSelection();
        selected = edgeEl.dataset.path;
        render();
        return;
      }

      // Empty background -> exit group edit & start marquee box selection
      editingGroupId = null;
      selectedGroupId = null;
      auditFocusIds.clear();
      const [sx, sy] = toSvg(e.clientX, e.clientY);
      marquee = { id: e.pointerId, x0: sx, y0: sy, x1: sx, y1: sy, inv };
      grid.setPointerCapture(e.pointerId);
    });

    window.addEventListener('pointermove', e => {
      if (marquee && e.pointerId === marquee.id) {
        const m = marquee.inv;
        marquee.x1 = clamp(e.clientX * m.a + e.clientY * m.c + m.e, 0, 600);
        marquee.y1 = clamp(e.clientX * m.b + e.clientY * m.d + m.f, 0, activeScene()?.height || 800);
        const svg = $('canvas-grid').querySelector('svg');
        if (svg) renderSceneOverlays(svg);
        return;
      }
      if (!drag || e.pointerId !== drag.id) return;
      const m = drag.inv;
      if (drag.kind === 'via' || drag.kind === 'edge-label') {
        const sc = activeScene();
        const x = clamp(round2(e.clientX * m.a + e.clientY * m.c + m.e), 0, 600);
        const y = clamp(round2(e.clientX * m.b + e.clientY * m.d + m.f), 0, sc.height);
        if (drag.kind === 'via') drag.edge.via[drag.vIdx] = [x, y];
        else drag.edge.labelAt = [x, y];
        drag.moved = true;
        renderCanvas();
        return;
      }
      const dx = (e.clientX - drag.startX) * m.a + (e.clientY - drag.startY) * m.c;
      const dy = (e.clientX - drag.startX) * m.b + (e.clientY - drag.startY) * m.d;
      if (!drag.moved && Math.hypot(e.clientX - drag.startX, e.clientY - drag.startY) < 3) return;
      drag.moved = true;
      if (drag.kind === 'hier') {
        drag.node.offset ||= { right: [0, 0], down: [0, 0] };
        drag.node.offset[drag.dir] = [round2(drag.orig[0] + dx), round2(drag.orig[1] + dy)];
        renderCanvas();
      } else if (drag.kind === 'move') {
        const sc = activeScene();
        const [sdx, sdy] = computeSnap(drag.movingIds, dx, dy, drag.origs, sc);
        drag.items.forEach((n, i) => {
          n.x = clamp(round2(drag.origs[i].x + sdx), 0, 600 - n.w);
          n.y = clamp(round2(drag.origs[i].y + sdy), 0, sc.height - n.h);
        });
        renderCanvas();
      } else if (drag.kind === 'resize') {
        const sc = activeScene();
        const o = drag.orig;
        const d = drag.dir;
        let x = o.x, y = o.y, w = o.w, h = o.h;
        if (d.includes('e')) w = clamp(round2(o.w + dx), 10, 600 - o.x);
        if (d.includes('s')) h = clamp(round2(o.h + dy), 10, sc.height - o.y);
        if (d.includes('w')) {
          const nx = clamp(round2(o.x + dx), 0, o.x + o.w - 10);
          w = round2(o.x + o.w - nx);
          x = nx;
        }
        if (d.includes('n')) {
          const ny = clamp(round2(o.y + dy), 0, o.y + o.h - 10);
          h = round2(o.y + o.h - ny);
          y = ny;
        }
        if (e.shiftKey && o.h > 0 && (d.length === 2)) {
          const ratio = o.w / o.h;
          h = clamp(round2(w / ratio), 10, sc.height - y);
        }
        drag.item.x = x; drag.item.y = y; drag.item.w = w; drag.item.h = h;
        renderCanvas();
      }
    });

    function finishPointer(e, cancel) {
      if (marquee && e.pointerId === marquee.id) {
        const sc = activeScene();
        const x1 = Math.min(marquee.x0, marquee.x1), x2 = Math.max(marquee.x0, marquee.x1);
        const y1 = Math.min(marquee.y0, marquee.y1), y2 = Math.max(marquee.y0, marquee.y1);
        marquee = null;
        if (sc && (x2 - x1 > 4 || y2 - y1 > 4)) {
          selectedNodes = new Set();
          sc.nodes.forEach((n, idx) => {
            if (n.x < x2 && n.x + n.w > x1 && n.y < y2 && n.y + n.h > y1) {
              selectedNodes.add('scene.nodes.' + idx);
            }
          });
          selected = [...selectedNodes][0] || null;
        } else {
          selected = null;
          selectedNodes.clear();
        }
        render();
        return;
      }
      if (!drag || e.pointerId !== drag.id) return;
      const d = drag;
      drag = null;
      snapGuides = [];
      if (cancel) project = d.before;
      else if (d.moved) remember(d.before);
      if (d.moved || cancel || !d.skipRenderIfUnmoved) render();
    }
    window.addEventListener('pointerup', e => finishPointer(e, false));
    window.addEventListener('pointercancel', e => finishPointer(e, true));
  }

  function handleFieldChange(el) {
    const path = el.dataset.path;
    if (!path) return;
    const b = board();
    if (path === 'scene.height' || scenePath(path)) {
      const sc = activeScene();
      if (!sc) return;
      if (path === 'scene.height') {
        const val = clamp(Number(el.value) || 540, 80, 2400);
        change(() => { sc.height = val; });
        return;
      }
      const picked = sceneItem(path);
      if (!picked) return;
      const parts = picked.key.split('.');
      let value = el.value;
      if (el.hasAttribute('data-scene-number')) value = Number(el.value);
      if (parts[0] === 'graphic') {
        if (parts[1] === 'fontWeight') value = Number(value);
        change(() => { picked.item.graphic[parts[1]] = value; });
      } else {
        change(() => { picked.item[picked.key] = value; });
      }
      return;
    }
    let value = el.type === 'checkbox' ? el.checked : el.dataset.type === 'lines' ? el.value.split('\n') : el.value;
    const cur = get(b, path);
    if (typeof cur === 'number' || el.type === 'number') {
      if (el.value === '') value = undefined;
      else value = Number(el.value);
    }
    if (C.EDITORIAL_ENGINE_KINDS.includes(b.kind) && path.startsWith(b.kind + '.')) {
      const candidate = copy(b);
      if (path === 'slope.waffle.numbered') candidate.slope.waffle.numbered = value;
      else set(candidate, path, value);
      if (!C.validBoard(candidate)) {
        el.value = cur ?? '';
        status('값의 형식과 범위를 확인해 주세요.', true);
        return;
      }
      change(() => { b[b.kind] = candidate[b.kind]; });
      return;
    }
    if (path === 'mm') value = clamp(Number(value) || 160, 60, 350);
    if (path === 'dpi' || path === 'process.cols' || path === 'bento.cols' || path === 'matrix.gridCols' || path.endsWith('.span') || path.endsWith('.stage')) {
      value = Number(value);
    }
    if (path.endsWith('.parent') && !value) value = null;
    change(() => {
      if (value === undefined) {
        const segs = path.split('.');
        const k = segs.pop();
        const owner = segs.length ? get(b, segs.join('.')) : b;
        if (owner) delete owner[k];
      } else {
        set(b, path, value);
        if (path === 'palette') {
          delete b.customPalette;
          if (C.PALETTES?.[value]?.defaultCornerStyle) {
            b.cornerStyle = C.PALETTES[value].defaultCornerStyle;
          }
        }
      }
    });
  }

  function bootWorkbench() {
    if (appBooted) return;
    appBooted = true;
    buildShell();
    document.body.appendChild($('print-sheet'));
    installCanvasInteractions();

    Storage?.loadDraft().then(saved => {
      const valid = saved && C.validateProject(saved);
      if (valid) {
        project = valid;
        mode = sceneMode(board()) ? 'copy' : 'structure';
        render();
        scheduleFitZoom(true);
      }
    });
    Storage?.listRecents().then(list => { recentFiles = list; });

    let lastCanvasHitClick = { path: '', time: 0 };

    mount.addEventListener('click', e => {
      if (e.target?.dataset?.modalBackdrop === '1') {
        activeModal = null;
        renderModal();
        return;
      }
      const btn = e.target.closest('[data-action]');
      if (btn) { handleAction(btn.dataset.action, btn, e); return; }
      if (exportMenuOpen && !e.target.closest('.wb-export-wrap')) { exportMenuOpen = false; updateHeader(); }
      if (mode === 'layout' && activeScene()) return;
      const hit = e.target.closest('[data-hit][data-path], [data-field-path]');
      if (hit && mode !== 'review') {
        const hitPath = hit.dataset.fieldPath || hit.dataset.path;
        const now = Date.now();
        if (e.detail >= 2 || (lastCanvasHitClick.path === hitPath && now - lastCanvasHitClick.time < 450)) {
          lastCanvasHitClick = { path: '', time: 0 };
          e.preventDefault();
          beginEdit(hit, hitPath);
          return;
        }
        lastCanvasHitClick = { path: hitPath, time: now };
        if (selected === hitPath && mode !== 'copy') return;
        selected = hitPath;
        if (mode === 'copy') {
          activeDrawer = 'copy';
          drawerOpen = true;
          render();
          const field = mount.querySelector(`[data-copy-live-path="${CSS.escape(selected)}"]`);
          if (field) {
            field.scrollIntoView({ block: 'nearest' });
          }
        } else {
          render();
        }
      }
    });

    mount.addEventListener('dblclick', e => {
      if (mode === 'review') return;
      const sc = activeScene();
      const hit = e.target.closest('[data-hit][data-path], [data-field-path]');
      if (hit) {
        const hitPath = hit.dataset.fieldPath || hit.dataset.path;
        e.preventDefault();
        e.stopPropagation();
        if (!editor || editor.path !== hitPath) beginEdit(hit, hitPath);
        return;
      }
      if (sc) {
        const treeGroup = e.target.closest('[data-action="group-select"]');
        if (treeGroup?.dataset.groupId) {
          e.preventDefault();
          enterGroupEdit(treeGroup.dataset.groupId);
          render();
          return;
        }
        const nodeEl = e.target.closest('[data-scene-node]');
        if (nodeEl) {
          const picked = sceneItem(nodeEl.dataset.path);
          const innerHit = nodeEl.querySelector('[data-hit][data-path], [data-field-path]');
          if (innerHit) {
            e.preventDefault();
            e.stopPropagation();
            beginEdit(innerHit);
            return;
          }
          if (picked && !picked.item.graphic?.kind?.match(/^(rect|ellipse|line|rawSvg)$/)) {
            e.preventDefault();
            e.stopPropagation();
            beginEdit(nodeEl, nodeEl.dataset.path + '.title');
            return;
          }
          if (mode === 'layout' && picked?.item.groupId && editingGroupId !== picked.item.groupId) {
            e.preventDefault();
            enterGroupEdit(picked.item.groupId, nodeEl.dataset.path);
            render();
            return;
          }
        }
      }
      // Fallback: if single-click re-rendered the SVG right before dblclick, resolve element at pointer coordinates
      if (e.target.closest('#canvas-grid') && typeof document.elementsFromPoint === 'function') {
        const under = document.elementsFromPoint(e.clientX, e.clientY);
        const foundHit = under.map(n => n.closest?.('[data-hit][data-path], [data-field-path]')).find(Boolean);
        if (foundHit) {
          e.preventDefault();
          beginEdit(foundHit);
        }
      }
    });

    mount.addEventListener('change', e => {
      const el = e.target;
      if (el.id === 'mm-select') {
        if (el.value !== 'custom') {
          change(() => { board().mm = Number(el.value); });
          if (!userCustomZoom) scheduleFitZoom(false);
        }
        return;
      }
      if (el.id === 'reflow-chk' || el.id === 'inspector-reflow-chk') {
        const checked = Boolean(el.checked);
        change(() => { board().responsiveReflow = checked; });
        if (!userCustomZoom) scheduleFitZoom(false);
        status(checked ? '표 안 자동 재배치(94mm 이하 7.5pt+ 보호)를 켰습니다.' : '표 안 자동 재배치를 껐습니다 (원본 폭 그대로 축소).');
        return;
      }
      if (el.id === 'compact-chk') { change(() => { board().scaleMode = el.checked ? 'compact' : 'normal'; }); return; }
      if (el.id === 'gray-chk') { grayscale = el.checked; renderCanvas(); return; }
      if (el.id === 'toner-chk') {
        tonerSim = Boolean(el.checked);
        renderCanvas();
        status(tonerSim ? '300dpi 흑백 토너 인쇄 시뮬레이션을 켰습니다 (실제 내보내기에는 오버레이 미포함).' : '흑백 토너 인쇄 시뮬레이션을 껐습니다.');
        return;
      }
      if (el.id === 'export-svg-profile-sel') {
        if (['used-weights', 'hwpx-lite', 'full-embed'].includes(el.value)) {
          svgProfile = el.value;
          updateHeader();
          status('SVG 출력 프로파일: ' + (C.SVG_PROFILES?.[svgProfile]?.label || svgProfile));
        }
        return;
      }
      if (el.id === 'snap-chk') { gridSnap = el.checked; return; }
      if (el.id === 'export-ir-chk' || el.id === 'preview-export-ir-chk') {
        embedIROnExport = Boolean(el.checked);
        updateHeader();
        if (activeModal === 'export-preview') renderModal();
        status(embedIROnExport ? '내보내기 파일(PNG/SVG)에 재편집 원본(IR)을 자동 내장합니다.' : '재편집 원본(IR) 내장을 껐습니다 (순수 이미지/SVG만 출력).');
        return;
      }
      if (el.id === 'diff-base-select') { diffBaseRevId = el.value; renderCanvas(); return; }
      if (el.id === 'zip-manifest-chk') { zipIncludeManifest = Boolean(el.checked); return; }
      if (el.id === 'zip-png-chk') { zipIncludePng = Boolean(el.checked); return; }
      if (el.id === 'master-palette-sel' && masterDraft) {
        if (Object.hasOwn(C.PALETTES, el.value)) {
          masterDraft.palette = el.value;
          masterDraft.customPalette = null;
          if (C.PALETTES[el.value]?.defaultCornerStyle) {
            masterDraft.cornerStyle = C.PALETTES[el.value].defaultCornerStyle;
          }
          renderModal();
        }
        return;
      }
      if (el.id === 'master-face-sel' && masterDraft) {
        if (Object.hasOwn(C.FACES, el.value)) masterDraft.face = el.value;
        return;
      }
      if (el.id === 'master-corner-sel' && masterDraft) {
        masterDraft.cornerStyle = el.value;
        return;
      }
      if (el.id === 'master-stroke-sel' && masterDraft) {
        masterDraft.strokeScale = el.value;
        return;
      }
      if (el.id === 'master-mm-input' && masterDraft) {
        masterDraft.mm = clamp(Math.round(Number(el.value) || 160), 60, 350);
        return;
      }
      if (el.id === 'master-svg-prof-sel' && masterDraft) {
        if (['used-weights', 'hwpx-lite', 'full-embed'].includes(el.value)) {
          masterDraft.svgProfile = el.value;
          svgProfile = el.value;
          updateHeader();
          renderModal();
        }
        return;
      }
      if (el.hasAttribute('data-master-hex-picker') && masterDraft) {
        const key = el.dataset.masterHexPicker;
        const hex = el.value.toUpperCase();
        if (isHex(hex)) {
          masterDraft.customPalette = { ...(masterDraft.customPalette || {}), [key]: hex };
          renderModal();
        }
        return;
      }
      if (el.hasAttribute('data-master-hex-input') && masterDraft) {
        const key = el.dataset.masterHexInput;
        const raw = el.value.trim();
        const hex = raw.startsWith('#') ? raw.toUpperCase() : '#' + raw.toUpperCase();
        if (isHex(hex)) {
          el.classList.remove('hex-invalid');
          masterDraft.customPalette = { ...(masterDraft.customPalette || {}), [key]: hex };
          renderModal();
        } else {
          el.classList.add('hex-invalid');
        }
        return;
      }
      if (el.hasAttribute('data-board-hex-picker')) {
        const key = el.dataset.boardHexPicker;
        const hex = el.value.toUpperCase();
        if (isHex(hex)) {
          change(() => {
            const b = board();
            b.customPalette = { ...(b.customPalette || {}), [key]: hex };
          });
        }
        return;
      }
      if (el.hasAttribute('data-board-hex-input')) {
        const key = el.dataset.boardHexInput;
        const raw = el.value.trim();
        const hex = raw.startsWith('#') ? raw.toUpperCase() : '#' + raw.toUpperCase();
        if (isHex(hex)) {
          el.classList.remove('hex-invalid');
          change(() => {
            const b = board();
            b.customPalette = { ...(b.customPalette || {}), [key]: hex };
          });
        } else {
          el.classList.add('hex-invalid');
        }
        return;
      }
      if (el.hasAttribute('data-scene-color-picker')) {
        const target = el.dataset.sceneColorPicker;
        const picked = sceneItem(target);
        if (picked) {
          const [, gKey] = picked.key.split('.');
          change(() => {
            if (gKey) picked.item.graphic[gKey] = el.value.toUpperCase();
            else picked.item[picked.key] = el.value.toUpperCase();
          });
        }
        return;
      }
      if (el.hasAttribute('data-scene-board-color')) {
        const from = el.dataset.sceneBoardColor.toLowerCase();
        const to = el.value.toUpperCase();
        const sc = activeScene();
        if (sc && from !== to.toLowerCase()) {
          const targets = scenePaints(sc).filter(p => p.value.toLowerCase() === from);
          change(() => targets.forEach(p => { p.owner[p.key] = to; }));
        }
        return;
      }
      if (el.dataset.path) handleFieldChange(el);
    });

    mount.addEventListener('focusin', e => {
      const el = e.target;
      if (el?.dataset?.copyLivePath) {
        const path = el.dataset.copyLivePath;
        if (!copyLiveSession || copyLiveSession.path !== path) {
          commitCopyLiveSession();
          copyLiveSession = { path, before: snapshot() };
        }
        selected = path;
        mount.querySelectorAll('.copy-card.selected').forEach(card => card.classList.remove('selected'));
        el.closest('.copy-card')?.classList.add('selected');
        renderCanvas();
      }
    });

    mount.addEventListener('focusout', e => {
      const el = e.target;
      if (el?.dataset?.copyLivePath) {
        commitCopyLiveSession();
      }
    });

    mount.addEventListener('input', e => {
      const el = e.target;
      if (el?.dataset?.copyLivePath) {
        const path = el.dataset.copyLivePath;
        if (!copyLiveSession || copyLiveSession.path !== path) {
          copyLiveSession = { path, before: snapshot() };
        }
        applyLiveCopyValue(path, el.value, el.dataset.copyLines === '1');
        return;
      }
      if (el.id === 'ttp-input') {
        ttpInputText = el.value;
        if (ttpDebounceTimer) clearTimeout(ttpDebounceTimer);
        ttpDebounceTimer = setTimeout(() => {
          ttpDebounceTimer = 0;
          if (activeModal === 'text-to-plate') refreshTtpLive();
        }, 150);
        return;
      }
      if (el.id === 'copy-replace-find') { copyReplaceFind = el.value; return; }
      if (el.id === 'copy-replace-with') { copyReplaceWith = el.value; return; }
      if (el.id === 'ai-brief-request') {
        aiBriefRequest = el.value;
        const out = $('ai-brief-output');
        if (out && typeof C.buildAiEditBrief === 'function') {
          out.value = C.buildAiEditBrief(board(), { request: aiBriefRequest }).prompt;
        }
        return;
      }
      if (el.id === 'ai-patch-input') { aiPatchInputText = el.value; return; }
      if (el.hasAttribute('data-board-hex-input') || el.hasAttribute('data-master-hex-input')) {
        const raw = el.value.trim();
        const candidate = raw.startsWith('#') ? raw : '#' + raw;
        el.classList.toggle('hex-invalid', raw.length > 0 && !isHex(candidate));
        return;
      }
      if (el.id === 'catalog-search-input') { catalogQuery = el.value; $('wb-drawer').innerHTML = renderDrawer(); hydrateCatalogThumbs(); $('catalog-search-input')?.focus(); return; }
      if (el.id === 'copy-search-input') { copyQuery = el.value; $('wb-drawer').innerHTML = renderDrawer(); $('copy-search-input')?.focus(); return; }
      if (el.id === 'layer-search-input') { layerQuery = el.value; $('wb-drawer').innerHTML = renderDrawer(); $('layer-search-input')?.focus(); return; }
      if (el.id === 'icon-search-input') { iconSearch = el.value; $('wb-inspector').innerHTML = renderInspector(); $('icon-search-input')?.focus(); return; }
      if (el.id === 'diff-split-range') {
        diffSplit = Number(el.value);
        const stage = $('diff-slider-stage');
        if (stage) stage.style.setProperty('--diff-split', diffSplit + '%');
      }
    });

    $('file-input').addEventListener('change', async e => {
      const files = Array.from(e.target.files || []);
      e.target.value = '';
      if (files.length) await ingestFiles(files, null);
    });

    $('custom-font-input')?.addEventListener('change', async e => {
      const file = e.target.files?.[0];
      e.target.value = '';
      if (!file || typeof C.installCustomFont !== 'function') return;
      try {
        const buf = await file.arrayBuffer();
        const bytes = new Uint8Array(buf);
        let bin = '';
        for (let i = 0; i < bytes.length; i += 0x8000) {
          bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
        }
        const base64 = btoa(bin);
        const isTtf = /\.ttf$/i.test(file.name);
        const fam = /paperlogy|페이퍼로지/i.test(file.name)
          ? 'Paperlogy'
          : /freesentation|프리젠테이션/i.test(file.name)
            ? 'Freesentation'
            : file.name.replace(/\.[^.]+$/, '').replace(/[^A-Za-z0-9가-힣 _-]/g, '').trim() || 'CustomFont';
        C.installCustomFont({ family: fam, base64, format: isTtf ? 'truetype' : 'woff2', filename: file.name });
        C.clearTextMeasureCache?.();
        render();
        showToast(`로컬 서체 로드 완료 · ${fam} (${file.name})`);
      } catch (err) {
        showToast('서체 로드 실패: ' + (err?.message || '오류'), 'warn');
      }
    });

    // Global multi-file drag-and-drop (.json and .svg)
    let dragDepth = 0;
    const hasFiles = e => unlocked && Array.from(e.dataTransfer?.types || []).includes('Files');
    const hideDrop = () => { dragDepth = 0; $('drop-overlay').hidden = true; };
    window.addEventListener('dragenter', e => { if (!hasFiles(e)) return; e.preventDefault(); dragDepth++; $('drop-overlay').hidden = false; });
    window.addEventListener('dragover', e => { if (!hasFiles(e)) return; e.preventDefault(); e.dataTransfer.dropEffect = 'copy'; });
    window.addEventListener('dragleave', e => { if (!hasFiles(e)) return; dragDepth = Math.max(0, dragDepth - 1); if (!dragDepth) hideDrop(); });
    window.addEventListener('drop', e => {
      if (!hasFiles(e)) return;
      e.preventDefault();
      hideDrop();
      const files = Array.from(e.dataTransfer.files || []).filter(f => /\.(?:json|svg|png)$/i.test(f.name) || f.type === 'image/png' || f.type === 'image/svg+xml');
      if (!files.length) { status('JSON, SVG 또는 스마트 PNG 파일을 놓아 주세요.', true); return; }
      ingestFiles(files, null);
    });
    window.addEventListener('blur', hideDrop);
    window.addEventListener('resize', () => {
      if (!unlocked) return;
      if (!userCustomZoom && mode !== 'review') scheduleFitZoom(false);
      else {
        try { const m = C.analyzePrintMetrics(board()); renderRulers(m.widthMm, m.heightMm); } catch (_) {}
      }
    });

    // Focal-point zoom & pinch-to-zoom
    const area = $('canvas-area');
    area.addEventListener('wheel', e => {
      if (!e.ctrlKey && !e.metaKey) return;
      e.preventDefault();
      if (gestureActive) return;
      const d = e.deltaMode === 1 ? e.deltaY * 16 : e.deltaY;
      const clamped = clamp(d, -60, 60);
      setZoom(zoom * Math.exp(-clamped * 0.006), e.clientX, e.clientY);
    }, { passive: false });
    area.addEventListener('gesturestart', e => { e.preventDefault(); gestureActive = true; gestureStartZoom = zoom; }, { passive: false });
    area.addEventListener('gesturechange', e => { e.preventDefault(); if (gestureActive) setZoom(gestureStartZoom * (e.scale || 1), e.clientX, e.clientY); }, { passive: false });
    area.addEventListener('gestureend', e => { e.preventDefault(); gestureActive = false; }, { passive: false });
    area.addEventListener('touchstart', e => {
      if (e.touches.length === 2) {
        const [a, bT] = e.touches;
        const d0 = Math.hypot(bT.clientX - a.clientX, bT.clientY - a.clientY);
        if (d0 > 0) pinch = { d0, startZoom: zoom };
      } else pinch = null;
    }, { passive: true });
    area.addEventListener('touchmove', e => {
      if (e.touches.length !== 2 || !pinch) return;
      e.preventDefault();
      const [a, bT] = e.touches;
      const d = Math.hypot(bT.clientX - a.clientX, bT.clientY - a.clientY);
      if (d > 0) setZoom(pinch.startZoom * (d / pinch.d0), (a.clientX + bT.clientX) / 2, (a.clientY + bT.clientY) / 2);
    }, { passive: false });
    area.addEventListener('touchend', e => { if (e.touches.length < 2) pinch = null; });

    // Global clipboard SVG / Smart PNG paste (Cmd/Ctrl+V outside editable fields)
    window.addEventListener('paste', e => {
      if (!unlocked || editor) return;
      const target = e.target;
      if (target && (target.isContentEditable || (typeof target.matches === 'function' && target.matches('input,textarea,select,[contenteditable]')))) {
        return;
      }
      const clipItems = Array.from(e.clipboardData?.items || []);
      const pngItem = clipItems.find(it => it.kind === 'file' && it.type === 'image/png');
      if (pngItem) {
        const file = pngItem.getAsFile();
        if (file) {
          e.preventDefault();
          ingestFiles([file], null);
          return;
        }
      }
      const text = e.clipboardData?.getData('text/plain') || '';
      if (/<svg[\s>][\s\S]*<\/svg>/i.test(text)) {
        e.preventDefault();
        importSvgCodeAsNewBoard(text, 'clipboard-layer.svg');
      }
    });

    document.addEventListener('keydown', e => {
      if (!unlocked || e.isComposing) return;
      if (e.key === 'Escape' && activeModal) {
        e.preventDefault();
        activeModal = null;
        renderModal();
        return;
      }
      const cmd = e.metaKey || e.ctrlKey;
      if (cmd && e.key.toLowerCase() === 's') { e.preventDefault(); saveProject(false); return; }
      if (editor) return;
      const inField = typeof e.target?.matches === 'function' && e.target.matches('input,textarea,select');
      if (inField) return;
      if (e.key === 'Escape') {
        if (editingGroupId) {
          e.preventDefault();
          exitGroupEdit();
          render();
          return;
        }
        if (selectedGroupId || selected || selectedNodes.size || auditFocusIds.size) {
          e.preventDefault();
          clearSceneSelection();
          render();
          return;
        }
      }
      if (cmd && e.key.toLowerCase() === 'z') { e.preventDefault(); restoreHistory(e.shiftKey ? redo : undo, e.shiftKey ? undo : redo); return; }
      if (cmd && (e.key === '=' || e.key === '+')) { e.preventDefault(); setZoom(zoom + 0.12); return; }
      if (cmd && e.key === '-') { e.preventDefault(); setZoom(zoom - 0.12); return; }
      if (cmd && e.key === '0') { e.preventDefault(); applyFitZoom(); return; }
      if (mode === 'layout' && activeScene() && selectedNodes.size) {
        const mv = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
        if (mv) {
          e.preventDefault();
          const step = e.shiftKey ? 10 : 1;
          const sc = activeScene();
          change(() => {
            for (const p of selectedNodes) {
              const n = sceneItem(p)?.item;
              if (n && !isNodeLocked(sc, n)) {
                n.x = clamp(round2(n.x + mv[0] * step), 0, 600 - n.w);
                n.y = clamp(round2(n.y + mv[1] * step), 0, sc.height - n.h);
              }
            }
          });
        } else if (e.key === 'Delete' || e.key === 'Backspace') {
          e.preventDefault();
          handleAction('scene-delete-multi', e.target);
        }
      }
    });

    // Expose controlled test/rework bridge for automated E2E verification
    root.DiffPlateWorkbench = {
      getState: () => {
        const b = board();
        const metrics = C.analyzePrintMetrics(b);
        const drawerEl = $('wb-drawer');
        const catalogRenderedCount = drawerEl ? drawerEl.querySelectorAll('.catalog-thumb[data-lazy-state="rendered"]').length : 0;
        const catalogPendingCount = drawerEl ? drawerEl.querySelectorAll('.catalog-thumb[data-lazy-state="pending"]').length : 0;
        return {
          mode, activeDrawer, drawerOpen, inspectorOpen, theme, grayscale, a4Preview,
          stageViewMode, tonerSim, svgProfile,
          zoom, userCustomZoom, activeModal, embedIROnExport, toastMessage,
          boardId: b.id, boardKind: b.kind, morphKey: currentMorphKey(b),
          palette: b.palette, face: b.face, cornerStyle: typeof C.resolveBoardCornerStyle === 'function' ? C.resolveBoardCornerStyle(b) : (b.cornerStyle || 'balanced'), strokeScale: b.strokeScale || 'normal',
          customPalette: b.customPalette || null,
          masterTokens: project.masterTokens || null,
          responsiveReflow: b.responsiveReflow !== false,
          widthMm: b.mm,
          morphSourceCount: getMorphItemCount(b),
          sceneEnabled: sceneMode(b), boardCount: project.boards.length,
          selectedGroupId, editingGroupId, selected,
          inlineEditorOpen: Boolean(editor),
          inlineEditorPath: editor?.path || null,
          textBalanceCount: metrics.textBalance?.issueCount || 0,
          textBalanceStatus: metrics.textBalance?.statusLabel || '균형 양호',
          hasPreBakeSnapshot: Boolean(C.findPreBakeRevision(b)),
          catalogCount: allTemplates.length,
          catalogSummary,
          catalogThumbCacheSize: catalogThumbCache.size,
          catalogRenderedCount,
          catalogPendingCount,
          layerCount: b.scene?.layers?.length || 0,
          edgeCount: b.scene?.edges?.length || 0,
          auditIssueCount: sceneMode(b) && typeof C.auditSceneLayout === 'function' ? C.auditSceneLayout(b).length : 0
        };
      },
      getBoard: () => board(),
      getProject: () => project,
      render: () => render(),
      buildDeliveryZipBase64: opts => {
        const built = C.buildWorkspaceDeliveryZip(project, {
          svgProfile: opts?.svgProfile || masterDraft?.svgProfile || svgProfile,
          embedIR: embedIROnExport,
          grayscale,
          screeningMode,
          includeManifest: opts?.includeManifest ?? zipIncludeManifest
        });
        if (!built.ok || !built.bytes) return built;
        let bin = '';
        for (let i = 0; i < built.bytes.length; i += 0x8000) {
          bin += String.fromCharCode(...built.bytes.subarray(i, i + 0x8000));
        }
        return { ok: true, filename: built.filename, fileCount: built.fileCount, totalBytes: built.totalBytes, files: built.files, base64: btoa(bin) };
      },
      ingestFiles: files => ingestFiles(files, null),
      ingestPayload: (payload, meta) => {
        const res = C.ingestDiagramPayload(payload, meta);
        if (res.ok && res.project) {
          project = res.project;
          clearSceneSelection();
          const nb = res.project.boards[0];
          const hasLayerSpec = Boolean(nb?.scene?.layers?.length || nb?.scene?.nodes?.some(n => n.groupId));
          mode = res.format === 'svg' ? (hasLayerSpec ? 'layout' : 'copy') : 'structure';
          activeDrawer = res.format === 'svg' ? (hasLayerSpec ? 'structure' : 'copy') : 'structure';
          drawerOpen = true;
          render();
          scheduleFitZoom(true);
        }
        return res;
      },
      exportSvgString: opts => {
        const b = board();
        const svg = C.renderBoardSVG(b, { editing: false, showChecks: b.showChecks, grayscale });
        return C.serializeSVGForExport(b, svg, {
          grayscale,
          embedIR: embedIROnExport,
          svgProfile: opts?.svgProfile || svgProfile,
          screeningMode
        });
      },
      exportPngDataUrl: async () => {
        const b = board();
        const svg = C.renderBoardSVG(b, { editing: false, showChecks: b.showChecks, grayscale });
        const res = await C.exportBoardPNG(b, svg, { grayscale, embedIR: embedIROnExport, screeningMode });
        const dataUrl = await new Promise((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () => resolve(reader.result);
          reader.onerror = () => reject(new Error('PNG 읽기 실패'));
          reader.readAsDataURL(res.blob);
        });
        return { dataUrl, widthPx: res.widthPx, heightPx: res.heightPx, sizeBytes: res.blob.size, irEmbedded: res.irEmbedded, irAddedBytes: res.irAddedBytes };
      }
    };
  }

  // Preserved Login Gate
  const gate = document.createElement('div');
  gate.id = 'auth-gate';
  gate.innerHTML = `<main class="auth-shell"><section class="auth-panel" aria-label="diff.plate 로그인"><div class="auth-brand-lockup"><div class="auth-brand-mark" role="img" aria-label="diff.plate">${WORDMARK_LIGHT}</div></div><form id="authForm" class="auth-form" novalidate><div class="auth-controls"><label class="auth-field" for="passcodeInput"><span class="auth-visually-hidden">비밀번호</span><span class="auth-input-wrap"><input id="passcodeInput" type="password" inputmode="numeric" autocomplete="one-time-code" maxlength="12" placeholder="PASSCODE" required><button type="button" id="passcodeToggle" class="auth-eye" aria-label="비밀번호 보기" aria-pressed="false"><svg id="eyeShow" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><ellipse cx="12" cy="12" rx="9" ry="5"/><circle cx="12" cy="12" r="3"/></svg><svg id="eyeHide" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" hidden><ellipse cx="12" cy="12" rx="9" ry="5"/><circle cx="12" cy="12" r="3"/><line x1="4" y1="20" x2="20" y2="4"/></svg></button></span></label><button type="submit" id="authSubmit" class="auth-submit">로그인</button></div><p id="authStatus" class="auth-status" role="status" aria-live="polite"></p></form><footer class="auth-guide"><p class="auth-purpose">보고서·발표용 SVG/PNG 도식 제작·재작업 워크벤치</p><p class="auth-contact">접근 코드 및 사용 문의는 담당자에게 연락해 주세요.</p></footer></section></main>`;
  mount.parentNode.insertBefore(gate, mount);

  const authForm = $('authForm');
  const passcodeInput = $('passcodeInput');
  const passcodeToggle = $('passcodeToggle');
  const eyeShow = $('eyeShow');
  const eyeHide = $('eyeHide');
  const authStatus = $('authStatus');
  const authPanel = gate.querySelector('.auth-panel');

  function setAuthStatus(msg, isError) {
    authStatus.textContent = msg;
    if (isError) authStatus.setAttribute('data-error', '1');
    else authStatus.removeAttribute('data-error');
  }

  function unlockApp() {
    unlocked = true;
    gate.hidden = true;
    mount.hidden = false;
    bootWorkbench();
    applyTheme();
    loadEditorialFonts();
    mode = sceneMode(board()) ? 'copy' : 'structure';
    activeDrawer = mode === 'copy' ? 'copy' : 'structure';
    render();
    scheduleFitZoom(true);
  }

  function lockApp() {
    if (appBooted) finishEdit(true);
    unlocked = false;
    try { sessionStorage.removeItem(AUTH_SESSION_KEY); } catch (_) {}
    document.body.removeAttribute('data-theme');
    mount.hidden = true;
    gate.hidden = false;
    passcodeInput.value = '';
    passcodeInput.removeAttribute('aria-invalid');
    setAuthStatus('', false);
    passcodeInput.focus();
  }

  passcodeToggle.addEventListener('click', () => {
    const reveal = passcodeInput.type === 'password';
    passcodeInput.type = reveal ? 'text' : 'password';
    passcodeToggle.setAttribute('aria-label', reveal ? '비밀번호 숨기기' : '비밀번호 보기');
    passcodeToggle.setAttribute('aria-pressed', String(reveal));
    eyeShow.hidden = reveal;
    eyeHide.hidden = !reveal;
  });
  passcodeInput.addEventListener('input', () => {
    passcodeInput.removeAttribute('aria-invalid');
    if (authStatus.hasAttribute('data-error')) setAuthStatus('', false);
  });
  authForm.addEventListener('submit', e => {
    e.preventDefault();
    const code = passcodeInput.value.trim();
    if (!code) { setAuthStatus('비밀번호를 입력해 주세요.', true); passcodeInput.focus(); return; }
    if (sha256Letters(AUTH_SALT + code) === AUTH_TOKEN) {
      try { sessionStorage.setItem(AUTH_SESSION_KEY, AUTH_TOKEN); } catch (_) {}
      setAuthStatus('', false);
      unlockApp();
    } else {
      setAuthStatus('비밀번호가 올바르지 않습니다.', true);
      passcodeInput.setAttribute('aria-invalid', 'true');
      if (typeof authPanel.animate === 'function' && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
        authPanel.animate([0, -6, 6, -6, 6, 0].map(x => ({ transform: 'translateX(' + x + 'px)' })), { duration: 300, easing: 'ease-out' });
      }
      passcodeInput.focus();
      passcodeInput.select();
    }
  });

  let savedSession = false;
  try { savedSession = sessionStorage.getItem(AUTH_SESSION_KEY) === AUTH_TOKEN; } catch (_) {}
  if (savedSession) unlockApp();
  else { mount.hidden = true; gate.hidden = false; passcodeInput.focus(); }
})(typeof globalThis !== 'undefined' ? globalThis : window);
