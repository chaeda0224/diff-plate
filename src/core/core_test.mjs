import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readdirSync, readFileSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, '../..');
const assets = join(root, 'assets');
await import('./schema.js');
await import('./catalog.js');
await import('./svg-import.js');
await import('./ir-convert.js');
await import('./roundtrip.js');
await import('./text-to-plate.js');
await import('./print-reflow.js');
await import('./svg-optimize.js');
await import('./master-tokens.js');
await import('./zip-bundle.js');
await import('./text-balance.js');
await import('./ai-bridge.js');
await import('./icons.js');
await import('./editorial-fonts.js');
await import('./good-rag.js');
await import('./editorial-engines.js');
await import('./structure-engines.js');
await import('./renderer.js');
const C = globalThis.DiffPlateCore;

const iconCatalog = JSON.parse(readFileSync(join(root, 'vendor/icons/catalog.json'), 'utf8'));
const iconNotices = readFileSync(join(root, 'vendor/icons/NOTICE.txt'), 'utf8');
C.installIconCatalog(iconCatalog, iconNotices);
C.installEditorialFonts({ 400: 'AAAA', 500: 'BBBB', 600: 'CCCC', 700: 'DDDD', 800: 'EEEE' });

const namespace = 'http://www.w3.org/2000/svg';
const svgAttributes = {
  svg: 'xmlns width height viewBox role aria-label',
  title: '',
  g: 'fill fill-rule transform',
  path: 'd fill fill-rule transform',
  rect: 'width height rx fill',
  circle: 'cx cy r fill'
};

function readSvg(source) {
  const xml = source.trim();
  const tokens = xml.match(/<[^<>]*>|[^<>]+/g) || [];
  assert.equal(tokens.join(''), xml);
  const stack = [];
  const elements = [];
  for (const token of tokens) {
    if (!token.startsWith('<')) {
      if (token.trim()) {
        assert.equal(stack.at(-1), 'title');
        assert.equal(token, 'diff.plate');
      }
      continue;
    }
    const close = token.match(/^<\/([a-z]+)>$/);
    if (close) {
      assert.equal(stack.pop(), close[1]);
      continue;
    }
    const open = token.match(/^<([a-z]+)((?:\s+[^<>]*?)?)(\/?)>$/);
    assert.ok(open, 'SVG XML 태그 형식');
    const [, name, text, selfClosing] = open;
    assert.ok(Object.hasOwn(svgAttributes, name));
    assert.equal(name === 'svg', elements.length === 0);
    if (elements.length) assert.ok(stack.length && ['svg', 'g'].includes(stack.at(-1)));
    const fields = [...text.matchAll(/\s+([A-Za-z][\w-]*)="([^<>&"]*)"/g)];
    assert.equal(fields.map(field => field[0]).join(''), text.trimEnd());
    const attrs = Object.fromEntries(fields.map(([, key, value]) => [key, value]));
    assert.equal(Object.keys(attrs).length, fields.length);
    for (const [key, value] of Object.entries(attrs)) {
      assert.ok(svgAttributes[name].split(' ').includes(key));
      if (key === 'xmlns') assert.equal(value, namespace);
      else assert.doesNotMatch(value, /(?:[a-z][a-z\d+.-]*:|\/\/|url\s*\()/i);
    }
    elements.push({ name, attrs });
    if (!selfClosing) stack.push(name);
  }
  assert.deepEqual(stack, []);
  assert.equal(elements[0]?.name, 'svg');
  assert.equal(elements[0].attrs.xmlns, namespace);
  return elements;
}

for (const [suffix, box, size, colors] of [
  ['', [-1, 0, 297, 77], [108, 28], ['#002F8D', '#27374D']],
  ['-dark', [-1, 0, 297, 77], [108, 28], ['#FDFEFE']],
  ['-icon', [0, 0, 64, 64], [64, 64], ['#002F8D', '#FDFEFE']]
]) {
  const name = suffix === '-icon' ? 'diff-plate-icon.svg' : 'diff-plate-wordmark' + suffix + '.svg';
  const elements = readSvg(readFileSync(join(assets, name), 'utf8'));
  const { viewBox, width, height } = elements[0].attrs;
  assert.deepEqual(viewBox.split(/[\s,]+/).map(Number), box);
  assert.deepEqual([Number(width), Number(height)], size);
  assert.equal(box[2] / box[3], Number(width) / Number(height));
  assert.deepEqual(new Set(elements.map(el => el.attrs.fill).filter(Boolean)), new Set(colors));
  assert.ok(elements.some(el => el.attrs.transform?.includes('skewX(-8)')));
  assert.equal(elements.filter(el => el.name === 'circle').length, 1);
  if (suffix === '-icon') {
    assert.deepEqual(elements.find(el => el.name === 'rect')?.attrs, {
      width: '64', height: '64', rx: '14', fill: '#002F8D'
    });
    assert.equal(elements.filter(el => el.name === 'path').length, 1);
  } else {
    assert.equal(elements.filter(el => el.name === 'path').length, 9);
  }
}
console.log('브랜드 에셋 : SVG XML·뷰박스·색상·외부 URL 0건 통과');

function checkPublicFiles(directory) {
  for (const entry of readdirSync(directory, { withFileTypes: true })) {
    const path = join(directory, entry.name);
    const location = relative(root, path);
    if (entry.isDirectory()) {
      checkPublicFiles(path);
      continue;
    }
    assert.ok(entry.isFile(), location);
    if (/\.[cm]?js$/.test(entry.name)) execFileSync(process.execPath, ['--check', path]);
    const source = readFileSync(path, 'utf8');
    const at = String.fromCharCode(64);
    const scanText = entry.name.endsWith('.css') ? source.replace(new RegExp(at + '(?:media|page)\\b', 'g'), '') : source;
    assert.equal(C.hasPrivate(scanText), false, location + ' 개인정보 형식 후보');
    assert.equal(C.hasPrivate(location), false, location + ' 파일명 개인정보 형식 후보');
  }
}

for (const directory of [assets, here, join(root, 'src/ui'), join(root, 'docs'), join(root, 'examples')]) checkPublicFiles(directory);
for (const file of ['build.mjs', 'README.md']) {
  const src = readFileSync(join(root, file), 'utf8');
  if (file.endsWith('.mjs')) execFileSync(process.execPath, ['--check', join(root, file)]);
  assert.equal(C.hasPrivate(src), false, file + ' 개인정보 형식 후보');
}
for (const cleanFile of [
  'docs/layer-svg-spec-v1.md', 'examples/pilot-layer-diagram.svg', 'examples/sample-did-editorial.svg', 'src/core/good-rag.js',
  'src/core/roundtrip.js', 'src/core/text-to-plate.js', 'src/core/print-reflow.js', 'src/core/svg-optimize.js',
  'src/core/master-tokens.js', 'src/core/zip-bundle.js', 'src/core/text-balance.js', 'src/core/ai-bridge.js',
  'src/ui/app.js', 'src/ui/styles.css'
]) {
  const txt = readFileSync(join(root, cleanFile), 'utf8');
  assert.equal(txt.includes('\u2014'), false, cleanFile + ' em-dash 금지');
  assert.equal(txt.includes('/Us' + 'ers/'), false, cleanFile + ' 로컬 경로 금지');
}
assert.equal(C.hasPrivate('x' + String.fromCharCode(64) + 'example.test'), true);
assert.equal(C.hasPrivate(Array(7).fill('8').join('-')), true);
console.log('공개 검사: 에셋과 코어·UI·문서·예시·빌드 소스의 문법 통과, 개인정보 형식 후보 0건');

const project = C.validateProject(C.INITIAL_PROJECT);
assert.ok(project);
assert.notEqual(project, C.INITIAL_PROJECT);
const initScreen = C.screenProject(project);
assert.equal(initScreen.ok, true);
assert.deepEqual(initScreen.hits, []);
assert.deepEqual(initScreen.findings, []);
assert.equal(C.hasPrivate(JSON.stringify(project)), false);
assert.equal(Object.keys(C.BOARD_KINDS).length, 22);
assert.deepEqual(Object.keys(C.BOARD_KINDS), [
  'process', 'matrix', 'compare', 'cycle', 'hierarchy', 'hybrid', 'kpi', 'bento',
  'timeline', 'swimlane', 'layers', 'waterfall', 'slope', 'skyline', 'sankey', 'lollipop',
  'strata', 'stairway', 'mirror', 'blueprint', 'crossmatrix', 'radial'
]);
assert.equal(C.CATALOG_CATEGORIES.length, 8);
assert.equal(C.DIAGRAM_ARCHETYPES.length, 11);
assert.equal(C.DIAGRAM_TEMPLATES.length, 48);

// 8 categories x 6 templates = 48, all 11 archetypes & 22 engines covered, 13 legacy IDs preserved
const catCounts = new Map();
const archetypeSet = new Set();
const kindSet = new Set();
for (const tpl of C.DIAGRAM_TEMPLATES) {
  assert.ok(tpl.id && tpl.name && tpl.title && tpl.category && tpl.archetype && tpl.desc && tpl.summary && tpl.kind && Array.isArray(tpl.tags) && tpl.tags.length);
  catCounts.set(tpl.category, (catCounts.get(tpl.category) || 0) + 1);
  archetypeSet.add(tpl.archetype);
  kindSet.add(tpl.kind);
}
assert.equal(catCounts.size, 8);
for (const [cat, count] of catCounts) assert.equal(count, 6, cat + ' count');
assert.equal(archetypeSet.size, 11);
assert.equal(kindSet.size, 22);
const legacyIds = [
  'tpl-process-6', 'tpl-process-4', 'tpl-matrix-swot', 'tpl-matrix-priority',
  'tpl-compare-as-is', 'tpl-compare-mapping', 'tpl-cycle-pdca', 'tpl-cycle-hub',
  'tpl-hierarchy-pyramid', 'tpl-hierarchy-tree', 'tpl-hybrid-side', 'tpl-kpi-board',
  'tpl-bento-editorial'
];
for (const lid of legacyIds) {
  assert.ok(C.DIAGRAM_TEMPLATES.some(t => t.id === lid), 'legacy template missing: ' + lid);
}
assert.equal(C.hasPrivate(JSON.stringify(C.DIAGRAM_TEMPLATES)), false);
assert.doesNotMatch(JSON.stringify(C.DIAGRAM_TEMPLATES), /\[확인필요\]/);

const template = id => C.DIAGRAM_TEMPLATES.find(entry => entry.id === 'tpl-' + id).board;
const [processBoard, matrixBoard, compareBoard, cycleBoard, hybridBoard] = project.boards;
const structure = template('hierarchy-tree');

const bento = C.createEmptyBoard('bento', '업무 분류');
bento.bento.cols = 3;
bento.bento.groups = [
  { id: 'g1', title: '업무 준비', mono: '01', span: 1, tone: 'navy', items: [
    { id: 'i1', text: '일정 확인', sub: '건별 기한', status: 'normal' },
    { id: 'i2', text: '담당 지정', sub: '', status: 'highlight' }
  ] },
  { id: 'g2', title: '후속 검토', mono: '02', span: 1, tone: 'check', items: [
    { id: 'i1', text: '결과 확인', sub: '[확인필요]', status: 'check' }
  ] }
];
const normalizeBoard = board => C.validateProject({ ...project, activeBoardId: board.id, boards: [board] });
const addedKinds = ['matrix', 'compare', 'cycle', 'timeline', 'swimlane', 'layers', ...C.EDITORIAL_ENGINE_KINDS];
for (const kind of Object.keys(C.BOARD_KINDS)) {
  const empty = C.createEmptyBoard(kind);
  assert.deepEqual(normalizeBoard(empty).boards[0], empty);
  for (const key of Object.keys(C.BOARD_KINDS)) assert.ok(Object.hasOwn(empty, key), key);
  assert.deepEqual(C.analyzePrintMetrics(empty).warnings, [], kind);
}
for (const { id, board } of C.DIAGRAM_TEMPLATES) {
  assert.deepEqual(normalizeBoard(board).boards[0], board, id);
  assert.ok(C.screenProject({ boards: [board] }).ok, id);
}
const legacyProjectBoard = C.clone(processBoard);
legacyProjectBoard.mailBase = C.clone(legacyProjectBoard);
for (const key of [...addedKinds, 'scaleMode', 'ragMode']) {
  delete legacyProjectBoard[key];
  delete legacyProjectBoard.mailBase[key];
}
const normalizedLegacy = normalizeBoard(legacyProjectBoard).boards[0];
assert.deepEqual({ ...normalizedLegacy, mailBase: null }, processBoard);
assert.deepEqual(normalizedLegacy.mailBase, C.withoutMail(processBoard));
assert.deepEqual(C.diffBoards(legacyProjectBoard, processBoard), []);
assert.deepEqual(C.diffBoards(legacyProjectBoard, normalizedLegacy), []);
console.log('프로젝트 : 엔진 22종, 8분류 48종 카탈로그, 11대 아키타입, 기존 v5 호환 통과');

const cardBoard = C.createEmptyBoard('process', '카드 인쇄 예시');
cardBoard.scene = C.createScene();
cardBoard.scene.nodes.push(C.createSceneNode({
  id: 'sample-card', w: 230, h: 100, title: '카드 제목', body: '첫 줄\n둘째 줄'
}));
const tightScene = C.measureSceneLayout(cardBoard).layout[0];
const looseScene = C.measureSceneLayout({ ...cardBoard, cardPadding: 'generous', cardLeading: 'regular' }).layout[0];
assert.ok(looseScene.insetX > tightScene.insetX && looseScene.insetY > tightScene.insetY);
assert.ok(looseScene.bodyHeight > tightScene.bodyHeight);
assert.match(C.serializeSVGForExport(cardBoard), /카드 제목/u);
cardBoard.scene.nodes[0].h = 26;
assert.equal(C.measureSceneLayout(cardBoard).overflow.length, 1);
assert.throws(() => C.serializeSVGForExport(cardBoard), /카드 안전여백/u);

const fixtures = [
  ...project.boards.map(board => ({ id: board.id, board })),
  ...C.DIAGRAM_TEMPLATES,
  { id: 'bento-with-check', board: bento }
];

function checkEditingAndPaper(board, svg, id) {
  const hits = [...svg.matchAll(/<g data-hit="1" ([^>]+)>/g)];
  assert.match(svg, /^<svg xmlns="[^"]+"[^>]+viewBox="0,0,600,(\d+)"[^>]*><rect x="0" y="0" width="600" height="\1" fill="#ffffff"\/>/);
  assert.ok(hits.length >= 4, id + ' hits=' + hits.length);
  for (const [, attrs] of hits) {
    const [, path] = attrs.match(/\bdata-path="([^"]+)"/) || [];
    const [, mode] = attrs.match(/\bdata-edit-mode="(text|lines)"/) || [];
    assert.ok(path && mode && /data-item-id="[^"]+"/.test(attrs) && /data-item-kind="[^"]+"/.test(attrs));
    assert.notEqual(C.getValueAtPath(board, path), undefined, id + ' path=' + path);
    assert.equal(Array.isArray(C.getValueAtPath(board, path)), mode === 'lines', id + ' mode=' + path);
  }
  for (const [tag] of svg.matchAll(/<text\b[^>]+>/g)) assert.match(tag, /\bfont-size="\d+"/);
  for (const [tag] of svg.matchAll(/<(?:path|line|rect)\b[^>]+>/g)) {
    if (/\bstroke="(?!none")[^"]+"/.test(tag)) assert.match(tag, /\bstroke-width="[\d.]+"/);
  }
  assert.equal(C.hasPrivate(svg), false, id);
}

for (const { id, board } of fixtures) {
  for (const [mm, scaleMode, tier] of [
    [160, 'normal', 'full'], [75, 'compact', 'mini'], [90, 'compact', 'mini'], [120, 'compact', 'medium']
  ]) {
    const preset = { ...board, mm, scaleMode };
    const svg = C.renderBoardSVG(preset, { editing: true, asString: true });
    const compact = scaleMode === 'compact';
    checkEditingAndPaper(preset, svg, id);
    const metrics = C.analyzePrintMetrics(preset, svg);
    assert.equal(metrics.tier, tier, id);
    assert.ok(metrics.minFontPt >= (compact ? 7.5 : C.EDITORIAL_ENGINE_KINDS.includes(board.kind) ? 9 : 12) && metrics.minStrokePt >= .5, id + ' ' + mm + ' font=' + metrics.minFontPt + ' stroke=' + metrics.minStrokePt);
    assert.deepEqual(metrics.warnings, [], id + ' ' + mm);
    const { boardA, boardB } = C.getVariantComparison(preset);
    for (const variant of [boardA, boardB]) {
      assert.equal(variant.id, board.id);
      assert.equal(variant.scaleMode, scaleMode);
      assert.deepEqual(C.analyzePrintMetrics(variant).warnings, [], id + ' variant');
    }
  }

  const exported = C.serializeSVGForExport({ ...board, mm: 90, scaleMode: 'compact', showChecks: false });
  assert.match(exported, /^<\?xml version="1\.0" encoding="UTF-8"\?>\n<svg width="90mm" height="\d+\.\d{3}mm"/);
  assert.match(exported, /<svg[^>]+><rect[^>]*fill="#ffffff"/);
  assert.doesNotMatch(exported, /data-hit=|data-draggable=|check-overlay|\[확인필요\]/);
  const exportedWithoutFontDefs = exported.replace(/<defs\b[^>]*><style>[^<]*<\/style><\/defs>/g, '');
  assert.equal(C.hasPrivate(exportedWithoutFontDefs), false, id);
  // Embedded Freesentation font-face in reportPair & freesentation exports across ALL 22 engines
  if (board.face === 'reportPair' || board.face === 'freesentation') {
    assert.match(exported, /font-face\{font-family:&quot;diff\.plate Freesentation&quot;/, id + ' font embed');
  }
  // Grayscale export verification
  const exportedGray = C.serializeSVGForExport({ ...board, mm: 160, showChecks: false }, null, { grayscale: true });
  assert.match(exportedGray, /id="dp-grayscale"/, id + ' grayscale filter');
  assert.match(exportedGray, /data-grayscale="true"/, id + ' grayscale attr');
  assert.match(exportedGray, /filter="url\(#dp-grayscale\)"/, id + ' grayscale wrap');
}
console.log('렌더러 : 엔진 22종과 48종 카탈로그, 75, 90, 120, 160 mm, 흑백 출력·폰트 임베딩 통과');

// Bake template -> scene across all 22 engines
const onePerEngine = Object.keys(C.BOARD_KINDS).map(kind => C.DIAGRAM_TEMPLATES.find(t => t.kind === kind));
for (const { id, board } of onePerEngine) {
  const baked = C.bakeBoardToScene(board);
  assert.ok(baked && baked.scene && baked.scene.enabled === true, id + ' baked');
  assert.ok(C.validateScene(baked.scene), id + ' validateScene');
  assert.ok(baked.scene.nodes.some(n => n.graphic?.kind === 'text'), id + ' has text nodes');
  assert.ok(baked.scene.nodes.length >= 6, id + ' preserves geometry');
  assert.ok(normalizeBoard(baked), id + ' normalizeBoard(baked)');
  assert.equal(C.measureSceneLayout(baked).overflow.length, 0, id + ' baked overflow');
  const bakedSvg = C.renderBoardSVG(baked, { editing: true, asString: true });
  assert.match(bakedSvg, /data-scene-node=/, id + ' editable scene');
  assert.equal(C.hasPrivate(bakedSvg), false, id + ' baked pii');
  const bakedExport = C.serializeSVGForExport(baked);
  assert.match(bakedExport, /^<\?xml version="1\.0" encoding="UTF-8"\?>\n<svg /);
}
console.log('템플릿→자유배치 변환 : 22종 전 엔진 bakeBoardToScene 및 노드 보존 통과');

// Local SVG importer + sanitization + edit + re-render roundtrip
const syntheticSvg = `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0,0,800,480">
  <title>합성 보고서 도식</title>
  <script>alert("xss")</script>
  <rect x="0" y="0" width="800" height="480" fill="#ffffff"/>
  <g transform="translate(40, 30)">
    <rect x="0" y="0" width="240" height="90" rx="8" fill="#edf2fc" stroke="#002F8D" stroke-width="2" onclick="evil()"/>
    <text x="16" y="34" font-size="22" font-weight="700" fill="#002F8D"><tspan>1단계 계획</tspan><tspan dy="24">범위 확정</tspan></text>
    <circle cx="320" cy="45" r="24" fill="#0f766e"/>
    <line x1="244" y1="45" x2="292" y2="45" stroke="#002F8D" stroke-width="3"/>
    <path d="M 360 20 L 420 45 L 360 70 Z" fill="#2452b3"/>
  </g>
</svg>`;
const svgBoard = C.importSvgToBoard(syntheticSvg, 'sample-diagram.svg');
assert.ok(svgBoard && svgBoard.scene.enabled === true);
assert.equal(svgBoard.sourceMeta.format, 'svg');
assert.equal(svgBoard.sourceMeta.protectOriginal, true);
assert.equal(svgBoard.revisions.length, 1);
assert.equal(svgBoard.revisions[0].locked, true);
assert.equal(svgBoard.revisions[0].label, 'v0-원본');
assert.ok(svgBoard.scene.nodes.some(n => n.graphic?.kind === 'rect'));
assert.ok(svgBoard.scene.nodes.some(n => n.graphic?.kind === 'ellipse'));
assert.ok(svgBoard.scene.nodes.some(n => n.graphic?.kind === 'line'));
assert.ok(svgBoard.scene.nodes.some(n => n.graphic?.kind === 'text' && n.title.includes('1단계 계획')));
assert.ok(svgBoard.scene.nodes.some(n => n.graphic?.kind === 'rawSvg'));
// Edit text & color, then re-render
const txtNode = svgBoard.scene.nodes.find(n => n.graphic?.kind === 'text');
txtNode.title = '수정된 계획\n새 기준 확정';
txtNode.graphic.fill = '#173F38';
const svgRerender = C.renderBoardSVG(svgBoard, { asString: true, editing: true });
assert.match(svgRerender, /수정된 계획/);
assert.match(svgRerender, /#173F38/);
assert.doesNotMatch(svgRerender, /<script|onclick|evil|alert/i);
console.log('로컬 SVG 임포터 : 합성 SVG 파싱·악성요소 제거·문구/색상 수정·재렌더 라운드트립 통과');

// Unified ingestDiagramPayload across all 4 formats + v4 styleOverrides + protectOriginal
const ingestSvg = C.ingestDiagramPayload(syntheticSvg, { filename: 'report.svg' });
assert.equal(ingestSvg.ok, true);
assert.equal(ingestSvg.format, 'svg');
assert.equal(ingestSvg.sourceMeta.protectOriginal, true);
assert.ok(ingestSvg.warnings.some(w => w.includes('제거')));

const ingestV5Proj = C.ingestDiagramPayload(JSON.stringify(project), { filename: 'proj.json' });
assert.equal(ingestV5Proj.ok, true);
assert.equal(ingestV5Proj.format, 'v5-project');
assert.equal(ingestV5Proj.project.boards.length, project.boards.length);

const ingestV5Board = C.ingestDiagramPayload(JSON.stringify(processBoard), { filename: 'single.json' });
assert.equal(ingestV5Board.ok, true);
assert.equal(ingestV5Board.format, 'v5-board');
assert.equal(ingestV5Board.project.boards.length, 1);

function legacyFixture(layout, bentoSkin) {
  const wire = { width: 2.25, dash: 'solid', route: 'elbow', arrow: 'none' };
  const node = (id, parent, label, style) => ({
    id, parent, label, w: 184, font: 18, tone: 'auto', monoMode: 'auto', monoText: '',
    tileSpan: 1, face: 'inherit', minH: 0, fill: null, border: null, borderWidth: 1.5,
    borderDash: 'solid', wire, offset: { right: [0, 0], down: [0, 0] }, ...style
  });
  return {
    version: 4, bentoSkin, face: 'reportPair', title: '업무 전달', revision: 2, brief: '일정 공유', layout, mm: 90, dpi: 300,
    nodes: [
      node('n1', null, '업무 전달'),
      node('n2', 'n1', '계획', { tone: 'blue', monoMode: 'custom', monoText: 'A', fill: '#e8f5e9', border: '#2e7d32', borderWidth: 2.5, borderDash: 'dash', minH: 64 }),
      node('n3', 'n2', '실행\n세부 조정', { w: 200, font: 22, offset: { right: [15, 10], down: [-8, 12] } }),
      node('n4', 'n3', '정리', { tileSpan: 2 })
    ],
    edges: [
      { id: 'e1', from: 'n3', to: 'n2', label: '환류', fromPort: 'w', toPort: 'e',
        style: { width: 2.5, dash: 'dot', route: 'curve', arrow: 'start' } }
    ],
    mailBase: null, mailDraft: null
  };
}

const v4Sample = legacyFixture('down', 'cards');
const ingestV4 = C.ingestDiagramPayload(v4Sample, { filename: 'legacy-v4.json' });
assert.equal(ingestV4.ok, true);
assert.equal(ingestV4.format, 'v4');
assert.equal(ingestV4.sourceMeta.protectOriginal, true);
const v4Board = ingestV4.project.boards[0];
assert.equal(v4Board.styleOverrides.nodes.n2.fill, '#e8f5e9');
assert.equal(v4Board.styleOverrides.nodes.n2.border, '#2e7d32');
assert.equal(v4Board.styleOverrides.nodes.n2.borderWidth, 2.5);
assert.equal(v4Board.styleOverrides.nodes.n2.minH, 64);
const v4Svg = C.renderBoardSVG(v4Board, { asString: true });
assert.match(v4Svg, /fill="#e8f5e9"/);
assert.match(v4Svg, /stroke="#2e7d32"/);

for (const [layout, skin] of [['right', 'cards'], ['down', 'cards'], ['bento', 'cards'], ['bento', 'editorial']]) {
  const original = legacyFixture(layout, skin);
  assert.ok(C.isV4Drawing(original));
  const imported = C.importV4Drawing(original);
  assert.equal(imported.kind, layout === 'bento' ? 'bento' : 'hierarchy');
  const normalized = normalizeBoard({ ...imported, scaleMode: 'compact' }).boards[0];
  assert.deepEqual(C.exportBoardToV4(normalized), original);
}
for (const { id, board } of fixtures) {
  const v4 = C.exportBoardToV4(board);
  assert.ok(C.isV4Drawing(v4), id);
  assert.equal(C.hasPrivate(JSON.stringify(v4)), false, id);
}
console.log('통합 인입·이전 형식 : 4종 포맷 자동 감지, v4 스타일 보존·원본 보호, 22종 v4 재내보내기 통과');

// Semantic IR cross-engine conversion across all 22 engines
const allKinds = Object.keys(C.BOARD_KINDS);
for (const srcKind of ['process', 'compare', 'timeline', 'swimlane', 'layers']) {
  const srcBoard = C.DIAGRAM_TEMPLATES.find(t => t.kind === srcKind).board;
  for (const dstKind of allKinds) {
    const res = C.convertBoardKind(srcBoard, dstKind);
    assert.equal(res.board.kind, dstKind, srcKind + '->' + dstKind);
    assert.ok(res.mappedFields.length > 0, srcKind + '->' + dstKind);
    assert.ok(normalizeBoard(res.board), srcKind + '->' + dstKind + ' valid');
    const svg = C.renderBoardSVG(res.board, { asString: true });
    assert.match(svg, /^<svg\b/, srcKind + '->' + dstKind + ' render');
  }
}
console.log('Semantic IR 전환기 : 22종 엔진 교차 변환 및 렌더링 통과');

// Revisions timeline (locked v0 + cap 20) & computeBoardDiff
const revBoard = C.clone(processBoard);
const v0 = C.createRevisionSnapshot(revBoard, { rev: 0, label: 'v0-원본', locked: true });
assert.equal(v0.locked, true);
for (let k = 1; k <= 24; k++) {
  revBoard.revision = k + 1;
  revBoard.title = '수정본 ' + k;
  C.createRevisionSnapshot(revBoard, { rev: k, label: 'v' + k });
}
assert.equal(revBoard.revisions.length, 20);
assert.equal(revBoard.revisions[0].id, v0.id, 'locked v0 must survive pruning');
const restored = C.restoreRevision(revBoard, v0.id);
assert.equal(restored.title, processBoard.title);
assert.equal(restored.revisions.length, 20);

const diffRes = C.computeBoardDiff(restored, revBoard);
assert.ok(diffRes.metaChanges.some(m => m.field === 'title'));
assert.ok(diffRes.stats.modified >= 1);

// Scene Visual Diff check
const sceneBefore = C.clone(svgBoard);
const sceneAfter = C.clone(svgBoard);
sceneAfter.scene.nodes[0].x += 12;
const tNodeAfter = sceneAfter.scene.nodes.find(n => n.graphic?.kind === 'text');
tNodeAfter.title = '변경된 문구';
const sceneDiff = C.computeBoardDiff(sceneBefore, sceneAfter);
assert.ok(sceneDiff.sceneChanges.some(c => c.moved === true));
assert.ok(sceneDiff.sceneChanges.some(c => c.textChanged === true));

// buildExportFilename
const fnColor = C.buildExportFilename(processBoard, 'png', { index: 0 });
assert.equal(fnColor, '01_연간_사업_추진_절차_v1_160mm.png');
const fnBw = C.buildExportFilename({ ...processBoard, revision: 3, mm: 90 }, 'svg', { index: 2, grayscale: true });
assert.equal(fnBw, '03_연간_사업_추진_절차_v3_90mm_bw.svg');

// Structured screenProject (strict vs working) & masking
const piiBoard = C.clone(processBoard);
const syntheticAt = 'user' + String.fromCharCode(64) + 'example.test';
const metricVal = ['1', '2', '3', '4', '5', '6', '7'].join('') + '원';
piiBoard.process.steps[0].title = '문의 ' + syntheticAt;
piiBoard.process.steps[1].title = '예산 ' + metricVal;
const piiProj = { version: 5, name: '테스트 프로젝트', activeBoardId: piiBoard.id, boards: [piiBoard] };
const strictReport = C.screenProject(piiProj, { mode: 'strict' });
assert.equal(strictReport.ok, false);
assert.equal(strictReport.errors.length, 2);
assert.ok(strictReport.findings.every(f => f.boardId && f.field && f.kind && f.snippet));
const workingReport = C.screenProject(piiProj, { mode: 'working' });
assert.equal(workingReport.ok, false);
assert.equal(workingReport.errors.length, 1);
assert.equal(workingReport.errors[0].kind, 'email');
assert.equal(workingReport.warnings.length, 1);
assert.equal(workingReport.warnings[0].kind, 'report-number');
const maskedWorking = C.maskProjectFindings(piiProj, { mode: 'working' });
assert.equal(maskedWorking.maskedCount, 1);
assert.equal(C.screenProject(maskedWorking.project, { mode: 'working' }).ok, true);
const maskedStrict = C.maskProjectFindings(piiProj, { mode: 'strict' });
assert.equal(C.screenProject(maskedStrict.project, { mode: 'strict' }).ok, true);
console.log('버전·Diff·파일명·PII 구조화 검수 및 마스킹 통과');

// Outline parser for all 22 engines including timeline, swimlane, layers
const tlOutline = C.parseOutlineToBoard('1. 계획 수립\n  범위 확정\n2. 시범 운영\n3. 전면 확산', { kind: 'timeline' });
assert.equal(tlOutline.timeline.events.length, 3);
assert.ok(normalizeBoard(tlOutline));
const slOutline = C.parseOutlineToBoard('기획팀\n  계획 수립\n운영팀\n  현장 집행', { kind: 'swimlane' });
assert.equal(slOutline.swimlane.lanes.length, 2);
assert.equal(slOutline.swimlane.steps.length, 2);
assert.ok(normalizeBoard(slOutline));
const lyOutline = C.parseOutlineToBoard('응용 계층\n  서비스\n인프라 계층\n  클라우드', { kind: 'layers' });
assert.equal(lyOutline.layers.tiers.length, 2);
assert.ok(normalizeBoard(lyOutline));
console.log('개요 파서 : 22종 엔진(timeline·swimlane·layers 포함) 통과');

// Layer SVG Spec v1 prompt helper, synthetic pilot import, group move edge follow, roundtrip & AI preflight
assert.ok(typeof C.LAYER_SVG_SPEC_PROMPT === 'string' && C.LAYER_SVG_SPEC_PROMPT.includes('layer-connectors'));
assert.equal(C.getLayerSvgPromptTemplate(), C.LAYER_SVG_SPEC_PROMPT);
assert.equal(C.hasPrivate(C.LAYER_SVG_SPEC_PROMPT), false);
assert.equal(C.LAYER_SVG_SPEC_PROMPT.includes('\u2014'), false);

const pilotSvg = readFileSync(join(root, 'examples/pilot-layer-diagram.svg'), 'utf8');
const pilotIngest = C.ingestDiagramPayload(pilotSvg, { filename: 'pilot-layer-diagram.svg' });
assert.equal(pilotIngest.ok, true);
assert.equal(pilotIngest.format, 'svg');
assert.equal(pilotIngest.sourceMeta.protectOriginal, true);
const pilotBoard = pilotIngest.project.boards[0];
assert.ok(Array.isArray(pilotBoard.scene.layers) && pilotBoard.scene.layers.length >= 5);
for (const lid of ['layer-bg', 'layer-connectors', 'layer-cards', 'layer-labels', 'layer-annotations']) {
  assert.ok(pilotBoard.scene.layers.some(l => l.id === lid), 'missing layer: ' + lid);
}
const pilotGroups = new Set(pilotBoard.scene.nodes.map(n => n.groupId).filter(Boolean));
for (const gid of ['card-01', 'card-02', 'card-03', 'kpi-01', 'kpi-02', 'kpi-03']) {
  assert.ok(pilotGroups.has(gid), 'missing group: ' + gid);
}
assert.equal(pilotBoard.scene.edges.length, 3);
assert.ok(pilotBoard.scene.edges.some(e => e.from === 'card-01' && e.to === 'card-02' && e.kind === 'flow'));
assert.ok(pilotBoard.scene.edges.some(e => e.from === 'card-02' && e.to === 'card-03' && e.kind === 'flow'));
assert.ok(pilotBoard.scene.edges.some(e => e.from === 'card-03' && e.to === 'card-01' && e.kind === 'feedback'));
assert.deepEqual(C.auditSceneLayout(pilotBoard), [], 'clean pilot should have 0 audit issues');
assert.deepEqual(C.analyzePrintMetrics(pilotBoard).warnings, [], 'clean pilot should have 0 print warnings');

// Moving card-02 group updates bound edge endpoints dynamically
function extractEdgePolyline(svgStr, edgeId) {
  const m = svgStr.match(new RegExp('<g[^>]*id="' + edgeId + '"[^>]*>[\\s\\S]*?<polyline points="([^"]+)"[^>]*stroke="(?!#ffffff)[^"]+"'));
  assert.ok(m, 'edge polyline not found: ' + edgeId);
  return m[1].split(',').map(Number);
}
const beforeMoveSvg = C.renderBoardSVG(pilotBoard, { asString: true, editing: false });
const e12Before = extractEdgePolyline(beforeMoveSvg, 'edge-stage-12');
const e23Before = extractEdgePolyline(beforeMoveSvg, 'edge-stage-23');
const movedPilot = C.clone(pilotBoard);
for (const n of movedPilot.scene.nodes) {
  if (n.groupId === 'card-02') { n.x += 12; n.y += 28; }
}
const afterMoveSvg = C.renderBoardSVG(movedPilot, { asString: true, editing: false });
const e12After = extractEdgePolyline(afterMoveSvg, 'edge-stage-12');
const e23After = extractEdgePolyline(afterMoveSvg, 'edge-stage-23');
assert.notDeepEqual(e12After, e12Before, 'card-01->card-02 edge must follow card-02 move');
assert.notDeepEqual(e23After, e23Before, 'card-02->card-03 edge must follow card-02 move');
assert.ok(e12After.at(-1) > e12Before.at(-1), 'card-01->card-02 end Y moved down');
assert.ok(e23After[1] > e23Before[1], 'card-02->card-03 start Y moved down');

// Export roundtrip preserves layers, groups, roles, and dynamic connectors losslessly
const pilotExport = C.serializeSVGForExport(pilotBoard);
assert.match(pilotExport, /id="layer-bg"/);
assert.match(pilotExport, /id="layer-connectors"/);
assert.match(pilotExport, /id="layer-cards"/);
assert.match(pilotExport, /data-dp-group="card-02"/);
assert.match(pilotExport, /data-dp-role="card"/);
assert.match(pilotExport, /data-from="card-01"/);
assert.match(pilotExport, /data-to="card-02"/);
assert.equal(C.hasPrivate(pilotExport.replace(/<defs\b[^>]*>[\s\S]*?<\/defs>/g, '')), false);
const roundtrip = C.parseSvgToScene(pilotExport);
assert.ok(roundtrip);
assert.equal(roundtrip.stats.layers, pilotIngest.stats.layers);
assert.equal(roundtrip.stats.groups, pilotIngest.stats.groups);
assert.equal(roundtrip.stats.edges, pilotIngest.stats.edges);
assert.equal(roundtrip.stats.textNodes, pilotIngest.stats.textNodes);

// AI SVG Preflight: 4 issue types detection + autoFix resolution
// 1) text-overlap
const overlapBoard = C.clone(pilotBoard);
const refText = overlapBoard.scene.nodes.find(n => n.groupId === 'card-01' && n.role === 'header');
overlapBoard.scene.nodes.push(C.createSceneNode({
  id: 'overlap-inject', x: refText.x + 2, y: refText.y + 2, w: 120, h: 24,
  title: '겹침 주입 문구', titleSize: 16, layerId: 'layer-cards', groupId: 'card-01', role: 'body',
  graphic: { ...C.createGraphic('text'), fill: '#121C2D', fontWeight: 500, lineHeight: 20, baseline: 17 }
}));
const overlapIssues = C.auditSceneLayout(overlapBoard).filter(i => i.kind === 'text-overlap');
assert.ok(overlapIssues.length >= 1, 'text-overlap detected');
const fixOverlap = C.autoFixSceneLayoutIssue(overlapBoard, overlapIssues[0]);
assert.equal(fixOverlap.fixed, true);
assert.equal(C.auditSceneLayout(overlapBoard).filter(i => i.kind === 'text-overlap').length, 0, 'text-overlap fixed');

// 2) card-overflow
const overflowBoard = C.clone(pilotBoard);
const card1Body = overflowBoard.scene.nodes.find(n => n.groupId === 'card-01' && n.role === 'body');
card1Body.x += 120;
const overflowIssues = C.auditSceneLayout(overflowBoard).filter(i => i.kind === 'card-overflow');
assert.ok(overflowIssues.length >= 1, 'card-overflow detected');
const fixOverflow = C.autoFixSceneLayoutIssue(overflowBoard, overflowIssues[0]);
assert.equal(fixOverflow.fixed, true);
assert.equal(C.auditSceneLayout(overflowBoard).filter(i => i.kind === 'card-overflow').length, 0, 'card-overflow fixed');

// 3) small-text & thin-stroke
const smallBoard = C.clone(pilotBoard);
const smText = smallBoard.scene.nodes.find(n => n.groupId === 'card-02' && n.role === 'header');
smText.titleSize = 9;
const smRect = smallBoard.scene.nodes.find(n => n.groupId === 'card-02' && n.role === 'card');
smRect.graphic.strokeWidth = 0.3;
const smallIssues = C.auditSceneLayout(smallBoard);
const smallTextIssue = smallIssues.find(i => i.kind === 'small-text');
const thinStrokeIssue = smallIssues.find(i => i.kind === 'thin-stroke');
assert.ok(smallTextIssue, 'small-text detected');
assert.ok(thinStrokeIssue, 'thin-stroke detected');
assert.equal(C.autoFixSceneLayoutIssue(smallBoard, smallTextIssue).fixed, true);
assert.equal(C.autoFixSceneLayoutIssue(smallBoard, thinStrokeIssue).fixed, true);
assert.equal(C.auditSceneLayout(smallBoard).filter(i => i.kind === 'small-text' || i.kind === 'thin-stroke').length, 0, 'small-text & thin-stroke fixed');

// 4) low-bw-contrast
const contrastBoard = C.clone(pilotBoard);
const lowText = contrastBoard.scene.nodes.find(n => n.groupId === 'card-03' && n.role === 'body');
lowText.graphic.fill = '#CBD5E1';
const contrastIssues = C.auditSceneLayout(contrastBoard).filter(i => i.kind === 'low-bw-contrast');
assert.ok(contrastIssues.length >= 1, 'low-bw-contrast detected');
assert.equal(C.autoFixSceneLayoutIssue(contrastBoard, contrastIssues[0]).fixed, true);
assert.equal(C.auditSceneLayout(contrastBoard).filter(i => i.kind === 'low-bw-contrast').length, 0, 'low-bw-contrast fixed');
console.log('Layer SVG Spec v1 · 레이어/그룹/연결선 추종 · 라운드트립 · AI 프리플라이트 4종 검수 및 보정 통과');

// Good Rag: analyzeRagQuality, computeGoodRagLines, Smart Skip Guard, renderer & auditBoardRag
assert.equal(typeof C.analyzeRagQuality, 'function');
assert.equal(typeof C.computeGoodRagLines, 'function');
assert.equal(typeof C.auditBoardRag, 'function');

const qBalanced = C.analyzeRagQuality([220, 212, 150], 240, { lineWordCounts: [5, 5, 3] });
assert.equal(qBalanced.uneven, false);
assert.equal(qBalanced.dents, 0);
assert.equal(qBalanced.stairs, 0);
assert.equal(qBalanced.hasWidow, false);
assert.equal(qBalanced.hasStub, false);

const qDent = C.analyzeRagQuality([226, 162, 224, 130], 240, { lineWordCounts: [5, 3, 5, 3] });
assert.equal(qDent.dents, 1);
assert.equal(qDent.uneven, true);

const qStair = C.analyzeRagQuality([228, 200, 172, 120], 240, { lineWordCounts: [5, 4, 4, 3] });
assert.ok(qStair.stairs >= 1);
assert.equal(qStair.uneven, true);

const qWidow = C.analyzeRagQuality([226, 220, 38], 240, { lineWordCounts: [5, 5, 1] });
assert.equal(qWidow.hasWidow, true);
assert.equal(qWidow.hasStub, true);
assert.equal(qWidow.uneven, true);

// English, Korean, and mixed Korean/English medium-width card paragraphs
const ragSamples = [
  {
    name: 'english-widow',
    width: 240,
    text: 'Automated typography balancing improves the right edge of multi-line diagram cards while preserving every single character in the report.'
  },
  {
    name: 'korean-uneven',
    width: 240,
    text: '단계별 추진 일정과 세부 실행 과제를 표준 양식에 따라 정리하고 현장 점검 결과를 차기 계획 수립 과정에 체계적으로 반영합니다.'
  },
  {
    name: 'mixed-bonds',
    width: 250,
    text: 'Figure 3 기준 160 mm 전폭 카드에서 총 12건의 지표와 the pipeline 결과를 점검하고 및 후속 개선 과제를 정리합니다.'
  }
];

for (const sample of ragSamples) {
  for (const mode of ['natural', 'near-perfect']) {
    const res = C.computeGoodRagLines(sample.text, {
      maxWidth: sample.width,
      fontSize: 16,
      mode,
      align: 'left',
      role: 'body',
      mm: 160
    });
    const limitEm = mode === 'natural' ? 0.01 : 0.02;
    assert.equal(res.lines.map(l => l.text).join(' '), sample.text.trim().replace(/\s+/g, ' '), sample.name + ' text 100% preserved');
    assert.equal(res.lines.at(-1).trackingEm, 0, sample.name + ' last line trackingEm === 0');
    assert.equal(res.lines.at(-1).wordSpacingPx, 0, sample.name + ' last line wordSpacingPx === 0');
    for (const ln of res.lines) {
      assert.ok(Math.abs(ln.trackingEm) <= limitEm + 1e-6, sample.name + ' tracking bound ' + ln.trackingEm);
    }
    if (res.applied) {
      assert.ok(res.after.spreadPct <= res.before.spreadPct + 0.05 || (res.before.hasWidow && !res.after.hasWidow),
        sample.name + ' spread improved: ' + res.before.spreadPct + ' -> ' + res.after.spreadPct);
      assert.equal(res.after.hasWidow, false, sample.name + ' widow eliminated');
    }
  }
}

// Explicit widow elimination check
const widowText = '표준 분류 체계에 따라 핵심 지표와 운영 기준을 단계적으로 검증하고 일관된 품질을 유지하는 절차를 완료합니다';
const widowRes = C.computeGoodRagLines(widowText, { maxWidth: 230, fontSize: 16, mode: 'near-perfect', mm: 160 });
assert.equal(widowRes.applied, true, 'widow paragraph should apply Good Rag');
assert.equal(widowRes.after.hasWidow, false, 'widow must be eliminated');
assert.equal(widowRes.lines.map(l => l.text).join(' '), widowText);
assert.equal(widowRes.lines.at(-1).trackingEm, 0);

// Small-font safety clamp (<= 8pt print size -> negative tracking >= -0.008em)
const smallFontRes = C.computeGoodRagLines(ragSamples[1].text, {
  maxWidth: 240, fontSize: 16, mode: 'near-perfect', mm: 90, viewWidth: 600
});
for (const ln of smallFontRes.lines) {
  assert.ok(ln.trackingEm >= -0.008 - 1e-6, 'small font negative tracking clamped >= -0.008em: ' + ln.trackingEm);
}

// Smart Skip Guard checks
assert.equal(C.computeGoodRagLines(ragSamples[1].text, { maxWidth: 240, fontSize: 16, mode: 'off' }).skippedReason, 'mode-off');
assert.equal(C.computeGoodRagLines(ragSamples[1].text, { maxWidth: 112, fontSize: 16, mode: 'near-perfect' }).skippedReason, 'narrow-box');
assert.equal(C.computeGoodRagLines(ragSamples[1].text, { maxWidth: 240, fontSize: 16, mode: 'near-perfect', isHeading: true }).skippedReason, 'heading');
assert.equal(C.computeGoodRagLines(ragSamples[1].text, { maxWidth: 240, fontSize: 16, mode: 'near-perfect', role: 'header' }).skippedReason, 'heading');
assert.equal(C.computeGoodRagLines(ragSamples[1].text, { maxWidth: 240, fontSize: 16, mode: 'near-perfect', role: 'metric' }).skippedReason, 'metric-or-badge');
assert.equal(C.computeGoodRagLines(ragSamples[1].text, { maxWidth: 240, fontSize: 16, mode: 'near-perfect', align: 'center' }).skippedReason, 'non-left-align');
assert.equal(C.computeGoodRagLines(ragSamples[1].text, { maxWidth: 240, fontSize: 16, mode: 'near-perfect', align: 'right' }).skippedReason, 'non-left-align');
assert.equal(C.computeGoodRagLines('짧은 카드 설명입니다', { maxWidth: 240, fontSize: 16, mode: 'near-perfect' }).skippedReason, 'short-text');
assert.equal(C.computeGoodRagLines('다섯 어절 이지만 한 줄 문구 입니다', { maxWidth: 480, fontSize: 16, mode: 'near-perfect' }).skippedReason, 'single-line');
// Already balanced paragraph (fixed deterministic measurer: 10px per char)
const fixedMeasure = s => s.length * 10;
const balancedText = 'alpha beta gamma delta epsilon zeta eta theta iota kappa lambda mu';
const balancedCheck = C.computeGoodRagLines(balancedText, {
  maxWidth: 240, fontSize: 16, mode: 'near-perfect', measure: fixedMeasure
});
assert.equal(balancedCheck.applied, false);
assert.equal(balancedCheck.skippedReason, 'already-balanced');

// Structural board ragMode off vs near-perfect rendering & auditBoardRag
const ragBoard = C.createEmptyBoard('compare', 'Good Rag 도식 검증');
ragBoard.compare.pairs = [
  {
    id: 'p1', category: '문단 조판',
    leftTitle: '기존 단순 줄바꿈',
    leftDesc: '단계별 추진 일정과 세부 실행 과제를 표준 양식에 따라 정리하고 현장 점검 결과를 차기 계획 수립 과정에 체계적으로 반영합니다.',
    rightTitle: 'Good Rag 보정 적용',
    rightDesc: 'Automated typography balancing improves the right edge of multi-line diagram cards while preserving every single character in the report.',
    badge: '개선', status: 'highlight'
  },
  {
    id: 'p2', category: '혼합 구문',
    leftTitle: '한영 혼합 설명',
    leftDesc: 'Figure 3 기준 160 mm 전폭 카드에서 총 12건의 지표와 the pipeline 결과를 점검하고 및 후속 개선 과제를 정리합니다.',
    rightTitle: '품질 기준 검증',
    rightDesc: '표준 분류 체계에 따라 핵심 지표와 운영 기준을 단계적으로 검증하고 일관된 품질을 유지하는 절차를 완료합니다.',
    badge: '검증', status: 'normal'
  }
];
const svgRagOff = C.renderBoardSVG({ ...ragBoard, ragMode: 'off' }, { asString: true });
assert.doesNotMatch(svgRagOff, /data-good-rag=/);
assert.doesNotMatch(svgRagOff, /letter-spacing=/);
const ragBoardOn = { ...ragBoard, ragMode: 'near-perfect' };
const svgRagOn = C.renderBoardSVG(ragBoardOn, { asString: true });
assert.match(svgRagOn, /data-good-rag="near-perfect"/);
assert.match(svgRagOn, /<tspan\b[^>]*letter-spacing="[^"]+em"/);
assert.equal(C.hasPrivate(svgRagOn), false);
const ragAudit = C.auditBoardRag(ragBoardOn);
assert.ok(ragAudit.appliedCount >= 2, 'ragAudit appliedCount >= 2, got ' + ragAudit.appliedCount);
assert.ok(ragAudit.avgAfterSpreadPct <= ragAudit.avgBeforeSpreadPct, 'ragAudit spread improved');
assert.ok(ragAudit.skippedCount >= 1, 'headings/badges skipped');
assert.ok(C.diffBoards(ragBoard, ragBoardOn).some(line => line.includes('Good Rag')));
assert.ok(C.computeBoardDiff(ragBoard, ragBoardOn).metaChanges.some(c => c.field === 'ragMode'));

// Scene board Good Rag integration (no overflow, <tspan letter-spacing> emitted)
const ragSceneBoard = C.createEmptyBoard('process', 'Scene Good Rag 검증');
ragSceneBoard.ragMode = 'near-perfect';
ragSceneBoard.scene = {
  width: 600, height: 320, enabled: true, edges: [],
  layers: [
    { id: 'layer-bg', name: '배경', visible: true, locked: false },
    { id: 'layer-cards', name: '카드', visible: true, locked: false }
  ],
  nodes: [
    C.createSceneNode({
      id: 'sc-card', x: 24, y: 24, w: 244, h: 220, layerId: 'layer-cards', groupId: 'grp-1', role: 'card',
      graphic: { ...C.createGraphic('rect'), fill: '#F8FAFC', stroke: '#002F8D', strokeWidth: 1.5, radius: 8 }
    }),
    C.createSceneNode({
      id: 'sc-head', x: 38, y: 38, w: 216, h: 28, title: '혼합 문단 카드 제목', titleSize: 18,
      layerId: 'layer-cards', groupId: 'grp-1', role: 'header',
      graphic: { ...C.createGraphic('text'), fill: '#002F8D', fontWeight: 700, lineHeight: 24, baseline: 19 }
    }),
    C.createSceneNode({
      id: 'sc-body', x: 38, y: 74, w: 216, h: 150,
      title: 'Figure 3 기준 160 mm 전폭 카드에서 총 12건의 지표와 the pipeline 결과를 점검하고 및 후속 개선 과제를 체계적으로 정리합니다.',
      titleSize: 16, layerId: 'layer-cards', groupId: 'grp-1', role: 'body',
      graphic: { ...C.createGraphic('text'), fill: '#121C2D', fontWeight: 500, lineHeight: 22, baseline: 17 }
    })
  ]
};
assert.equal(C.measureSceneLayout(ragSceneBoard).overflow.length, 0, 'scene Good Rag must not overflow');
const sceneRagSvg = C.renderBoardSVG(ragSceneBoard, { asString: true });
assert.match(sceneRagSvg, /data-good-rag="near-perfect"/);
assert.match(sceneRagSvg, /<tspan\b[^>]*letter-spacing="[^"]+em"/);
const sceneRagExport = C.serializeSVGForExport(ragSceneBoard);
assert.match(sceneRagExport, /<tspan\b[^>]*letter-spacing="[^"]+em"/);
console.log('Good Rag 엔진: 원문 100% 보존·외톨이 해소·한영 결합·소형 글자 클램프·자동 스킵·SVG 렌더/검수 통과');

// UX Feedback 8-Fixes Unit Verification
// 1) Korean field path label mapper: zero raw English dot-notation / ASCII keys across all 22 engines + scene + fallback
const pathExpectations = [
  ['title', '그림 제목'],
  ['eyebrow', '상단 머리말'],
  ['kicker', '상단 머리말'],
  ['subtitle', '부제'],
  ['nodes.0.code', '노드 1 · 코드'],
  ['nodes.0.title', '노드 1 · 제목'],
  ['nodes.0.desc', '노드 1 · 설명'],
  ['nodes.0.sub', '노드 1 · 설명'],
  ['diagramNodes.0.sub', '도식 노드 1 · 보조문구'],
  ['diagramNodes.0.label', '도식 노드 1 · 라벨'],
  ['rows.0.cells.0', '표 1행 1열'],
  ['hybrid.rows.2.cells.1', '표 3행 2열'],
  ['columns.0', '표 열머리 1'],
  ['hybrid.columns.1.label', '표 열머리 2'],
  ['steps.0.title', '단계 1 · 제목'],
  ['items.0.leftTitle', '항목 1 · 왼쪽 제목'],
  ['items.0.rightDesc', '항목 1 · 오른쪽 설명'],
  ['lanes.0.title', '레인 1 · 제목'],
  ['lanes.0.cards.0.text', '레인 1 · 카드 1'],
  ['layers.0.title', '계층 1 · 제목'],
  ['scene.nodes.0.text', '요소 1 · 문구']
];
for (const [path, expected] of pathExpectations) {
  const actual = C.formatFieldPathKorean(path);
  assert.equal(actual, expected, `formatFieldPathKorean(${path}) expected ${expected}, got ${actual}`);
  assert.doesNotMatch(actual, /[A-Za-z]/, `no ASCII in label for ${path}: ${actual}`);
}
// Every emitted data-path across all 22 engines and all 48 templates + 5 initial boards must format cleanly without English keys
for (const { id, board } of fixtures) {
  const svg = C.renderBoardSVG(board, { editing: true, asString: true });
  for (const m of svg.matchAll(/data-path="([^"]+)"/g)) {
    const lbl = C.formatFieldPathKorean(m[1], board);
    assert.ok(lbl && lbl.length >= 2, `${id} empty label for ${m[1]}`);
    assert.doesNotMatch(lbl, /[A-Za-z]+\.\d+|[A-Za-z]{2,}/, `${id} raw English key leaked for ${m[1]}: ${lbl}`);
  }
}
const unknownFallback = C.formatFieldPathKorean('customEngine.2.weirdField');
assert.doesNotMatch(unknownFallback, /[A-Za-z]/, 'unknown path fallback must not expose ASCII: ' + unknownFallback);

// 2) Pre-Bake structural snapshot creation & restoration
const bakeSource = C.clone(processBoard);
bakeSource.title = 'Bake 복원 검증 도식';
assert.equal(C.findPreBakeRevision(bakeSource), null);
const bakeResult = C.bakeBoardWithSnapshot(bakeSource);
assert.ok(bakeResult && bakeResult.board && bakeResult.snapshotRev);
assert.equal(bakeResult.board.scene.enabled, true);
assert.equal(bakeResult.snapshotRev.locked, true);
assert.equal(bakeResult.snapshotRev.label, C.PRE_BAKE_LABEL);
assert.ok(C.validBoard(bakeResult.board), 'baked board with pre-bake snapshot must be valid');
const foundPreBake = C.findPreBakeRevision(bakeResult.board);
assert.ok(foundPreBake && foundPreBake.id === bakeResult.snapshotRev.id);
// Mutate scene, then restore structure original
bakeResult.board.scene.nodes[0].x += 18;
bakeResult.board.title = '자유 배치 수정본';
const restoredPreBake = C.restorePreBakeStructure(bakeResult.board);
assert.ok(restoredPreBake && restoredPreBake.board);
assert.equal(restoredPreBake.board.scene, undefined, 'restored structure original must exit scene mode');
assert.equal(restoredPreBake.board.title, 'Bake 복원 검증 도식');
assert.equal(restoredPreBake.board.kind, 'process');
assert.ok(C.validBoard(restoredPreBake.board), 'restored structural board must be valid');

// 3) Catalog dynamic count consistency (48+3 and 48+3+1)
const reportExamplesJson = JSON.parse(readFileSync(join(root, 'src/core/report-examples.json'), 'utf8'));
assert.equal(C.DIAGRAM_TEMPLATES.length, 48);
assert.equal(reportExamplesJson.length, 3);
const sum51 = C.formatCatalogSummary({ generalCount: C.DIAGRAM_TEMPLATES.length, reportCount: reportExamplesJson.length, pilotCount: 0 });
assert.equal(sum51.total, 51);
assert.equal(sum51.short, '48+3');
assert.equal(sum51.detail, '총 51종 (범용 48 + 보고서 예시 3)');
const sum52 = C.formatCatalogSummary({ generalCount: C.DIAGRAM_TEMPLATES.length, reportCount: reportExamplesJson.length, pilotCount: 1 });
assert.equal(sum52.total, 52);
assert.equal(sum52.short, '48+3+1');
assert.equal(sum52.detail, '총 52종 (범용 48 + 보고서 예시 3 + 레이어 예시 1)');

// 4) Final export SVG has zero review dashed borders / selection handles / edit attributes
for (const sampleBoard of [processBoard, bakeResult.board, pilotBoard]) {
  for (const gray of [false, true]) {
    const cleanExport = C.serializeSVGForExport(sampleBoard, null, { grayscale: gray });
    assert.doesNotMatch(cleanExport, /diff-node-badge|data-scene-overlay|data-scene-handle|scene-audit-highlight|data-hit=/);
    if (gray) assert.match(cleanExport, /id="dp-grayscale"/);
  }
}
console.log('UX 피드백 8건 단위 검증: 한국어 필드 라벨 매퍼·Bake 원본 백업/복원·카탈로그 동적 수량·최종 출력 검수선 0건 통과');

// =========================================================================
// Phase 1: Smart Roundtrip (SVG + PNG iTXt) + Local Text-to-Plate + Layout Morphing
// =========================================================================

// 1) SVG Smart Roundtrip: roundtrip equality, CDATA ]]> safety, embedIR=false, PII block
const rtBoard = C.clone(processBoard);
rtBoard.title = '스마트 라운드트립 검증 ]]> <안전>';
rtBoard.palette = 'forest';
rtBoard.ragMode = 'natural';
rtBoard.mm = 120;
const rtSvg = C.serializeSVGForExport(rtBoard);
assert.match(rtSvg, /<metadata data-diff-plate-ir="v1">/);
// Ensure no raw unescaped ]]> breaks CDATA prematurely
const metaMatch = rtSvg.match(/<metadata data-diff-plate-ir="v1">([\s\S]*?)<\/metadata>/);
assert.ok(metaMatch, 'SVG metadata tag must exist');
assert.equal(C.hasPrivate(rtSvg.replace(/<defs\b[^>]*>[\s\S]*?<\/defs>/g, '')), false, 'embedded SVG must remain hygiene-clean');
const svgExtracted = C.extractIRFromSVG(rtSvg);
assert.equal(svgExtracted.ok, true);
assert.equal(svgExtracted.found, true);
assert.equal(svgExtracted.payload.format, 'diff-plate-ir');
assert.equal(svgExtracted.payload.version, 1);
assert.equal(svgExtracted.board.title, rtBoard.title);
assert.equal(svgExtracted.board.kind, 'process');
assert.equal(svgExtracted.board.mm, 120);
assert.equal(svgExtracted.board.palette, 'forest');
assert.equal(svgExtracted.board.ragMode, 'natural');
assert.deepEqual(svgExtracted.board.process.steps, rtBoard.process.steps);
assert.ok(C.validBoard(svgExtracted.board));

// embedIR: false omits metadata
const plainSvgExport = C.serializeSVGForExport(rtBoard, null, { embedIR: false });
assert.doesNotMatch(plainSvgExport, /data-diff-plate-ir/);
assert.equal(C.extractIRFromSVG(plainSvgExport).found, false);

// PII block on SVG & PNG roundtrip
const piiRtBoard = C.clone(processBoard);
piiRtBoard.process.steps[0].title = '문의 user' + String.fromCharCode(64) + 'example.test';
const blockedSvg = C.embedIRInSVG('<svg xmlns="http://www.w3.org/2000/svg"></svg>', piiRtBoard);
assert.equal(blockedSvg.ok, false);
assert.equal(blockedSvg.blocked, true);
assert.equal(blockedSvg.embedded, false);
assert.ok(blockedSvg.reason.length > 0);
assert.doesNotMatch(blockedSvg.svg, /data-diff-plate-ir/);

// 2) PNG iTXt Pure-JS Encoder/Decoder: signature, CRC32 integrity, < 5KB overhead, roundtrip match
function makeMinimalValidPng() {
  const sig = new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]);
  const makeChunk = (typeStr, data) => {
    const buf = new Uint8Array(12 + data.length);
    const dv = new DataView(buf.buffer);
    dv.setUint32(0, data.length, false);
    for (let i = 0; i < 4; i++) buf[4 + i] = typeStr.charCodeAt(i);
    buf.set(data, 8);
    dv.setUint32(8 + data.length, C.crc32(buf.subarray(4, 8 + data.length)), false);
    return buf;
  };
  // 1x1 RGB IHDR
  const ihdrData = new Uint8Array([0, 0, 0, 1, 0, 0, 0, 1, 8, 2, 0, 0, 0]);
  // minimal valid zlib-compressed 1x1 pixel row
  const idatData = new Uint8Array([0x78, 0x01, 0x63, 0x60, 0x60, 0x60, 0x00, 0x00, 0x00, 0x04, 0x00, 0x01]);
  const ihdr = makeChunk('IHDR', ihdrData);
  const idat = makeChunk('IDAT', idatData);
  const iend = makeChunk('IEND', new Uint8Array(0));
  const out = new Uint8Array(sig.length + ihdr.length + idat.length + iend.length);
  let pos = 0;
  for (const part of [sig, ihdr, idat, iend]) { out.set(part, pos); pos += part.length; }
  return out;
}

const minimalPng = makeMinimalValidPng();
assert.equal(C.extractIRFromPngBytes(minimalPng).found, false);

const pngInjected = C.injectIRIntoPngBytes(minimalPng, rtBoard);
assert.equal(pngInjected.ok, true);
assert.equal(pngInjected.embedded, true);
assert.ok(pngInjected.addedBytes > 0 && pngInjected.addedBytes < 5120, 'PNG iTXt size overhead must be < 5KB, got ' + pngInjected.addedBytes);

// Verify PNG signature, chunk structure, every chunk CRC32, and iTXt right before IEND
const pngBytes = pngInjected.bytes;
assert.deepEqual(Array.from(pngBytes.subarray(0, 8)), [137, 80, 78, 71, 13, 10, 26, 10]);
const dv = new DataView(pngBytes.buffer, pngBytes.byteOffset, pngBytes.byteLength);
const chunkTypes = [];
for (let cursor = 8; cursor + 12 <= pngBytes.length;) {
  const len = dv.getUint32(cursor, false);
  const end = cursor + 12 + len;
  assert.ok(end <= pngBytes.length, 'chunk boundary valid');
  const type = String.fromCharCode(...pngBytes.subarray(cursor + 4, cursor + 8));
  const storedCrc = dv.getUint32(cursor + 8 + len, false);
  const computedCrc = C.crc32(pngBytes.subarray(cursor + 4, cursor + 8 + len));
  assert.equal(storedCrc, computedCrc, 'CRC32 integrity for ' + type);
  chunkTypes.push(type);
  cursor = end;
}
assert.equal(chunkTypes[0], 'IHDR');
assert.equal(chunkTypes.at(-1), 'IEND');
assert.equal(chunkTypes.at(-2), 'iTXt', 'iTXt chunk must be immediately before IEND');

const pngExtracted = C.extractIRFromPngBytes(pngBytes);
assert.equal(pngExtracted.ok, true);
assert.equal(pngExtracted.found, true);
assert.equal(pngExtracted.board.title, rtBoard.title);
assert.equal(pngExtracted.board.kind, 'process');
assert.equal(pngExtracted.board.mm, 120);
assert.equal(pngExtracted.board.palette, 'forest');
assert.equal(pngExtracted.board.ragMode, 'natural');
assert.deepEqual(pngExtracted.board.process.steps, rtBoard.process.steps);
assert.ok(C.validBoard(pngExtracted.board));

// Corrupted CRC detection
const corruptedPng = new Uint8Array(pngBytes);
corruptedPng[pngBytes.length - 16] ^= 0xff;
const corruptCheck = C.extractIRFromPngBytes(corruptedPng);
assert.equal(corruptCheck.ok, false, 'corrupted PNG iTXt CRC must fail');

// PII block on PNG injection
const blockedPng = C.injectIRIntoPngBytes(minimalPng, piiRtBoard);
assert.equal(blockedPng.ok, false);
assert.equal(blockedPng.blocked, true);
assert.equal(blockedPng.embedded, false);
assert.equal(blockedPng.addedBytes, 0);
console.log('스마트 라운드트립 : SVG/PNG iTXt 왕복 일치·CRC32 무결성·5KB 미만(' + pngInjected.addedBytes + 'B)·PII 차단 통과');

// 3) Local Text-to-Plate: 4 patterns + edge cases -> 3 distinct engines, zero exceptions, clean render
assert.equal(C.TEXT_TO_PLATE_EXAMPLES.length, 4);
for (const ex of C.TEXT_TO_PLATE_EXAMPLES) {
  assert.equal(C.hasPrivate(ex.text), false, 'example hygiene: ' + ex.id);
  const parsed = C.parseOutlineText(ex.text);
  assert.equal(parsed.pattern, ex.pattern, 'pattern detected for ' + ex.id);
  assert.ok(parsed.items.length >= 3, 'items extracted for ' + ex.id);
  const res = C.proposeDiagramsFromText(ex.text);
  assert.equal(res.proposals.length, 3, ex.id + ' must propose 3 diagrams');
  const distinctKinds = new Set(res.proposals.map(p => p.kind));
  assert.equal(distinctKinds.size, 3, ex.id + ' must propose 3 distinct engines');
  for (const p of res.proposals) {
    assert.ok(p.rank >= 1 && p.rank <= 3 && p.label && p.engine && p.reason && p.score > 0);
    assert.ok(C.validBoard(p.board), ex.id + ' rank ' + p.rank + ' validBoard');
    const svg = C.renderBoardSVG(p.board, { asString: true });
    assert.match(svg, /^<svg\b/, ex.id + ' rank ' + p.rank + ' render');
    assert.equal(C.screenPII(p.board, { mode: 'strict' }).ok, true, ex.id + ' rank ' + p.rank + ' pii');
  }
}
// Edge cases: empty, single word, circled numbers, TSV, SWOT
for (const edgeText of [
  '',
  '단일 주제',
  '① 기획 -> ② 실행 -> ③ 검증 -> ④ 환류',
  '구분\t항목\t비고\n1분기\t기준 수립\t완료\n2분기\t시범 적용\t진행',
  'SWOT 분석\n강점: 빠른 실행력\n약점: 인력 분산\n기회: 수요 확대\n위협: 일정 지연'
]) {
  const edgeRes = C.proposeDiagramsFromText(edgeText);
  assert.equal(edgeRes.proposals.length, 3);
  for (const p of edgeRes.proposals) {
    assert.ok(C.validBoard(p.board));
    assert.match(C.renderBoardSVG(p.board, { asString: true }), /^<svg\b/);
  }
}
console.log('로컬 Text-to-Plate : 4종 패턴(흐름/계층/대비/표) + 엣지 케이스 3안 생성·렌더 무오류 통과');

// 4) IR-Preserving Layout Morphing: multi-hop chain preserves 100% original text & count
const flowProposal = C.proposeDiagramsFromText(C.TEXT_TO_PLATE_EXAMPLES[0].text).proposals[0].board;
assert.equal(flowProposal.kind, 'process');
const originalSteps = flowProposal.process.steps.map(s => ({
  code: s.code, title: s.title, items: s.items.slice()
}));
assert.equal(originalSteps.length, 4);

const morphChain = ['pyramid', 'compare', 'grid', 'timeline', 'cycle', 'hub', 'matrix', 'layers', 'diagram-table', 'swimlane', 'process'];
let morphed = flowProposal;
for (const target of morphChain) {
  const stepRes = C.morphBoardEngine(morphed, target);
  morphed = stepRes.board;
  assert.ok(C.validBoard(morphed), 'validBoard after morph -> ' + target);
  assert.ok(morphed.meta?.morphSource?.items?.length === 4, 'morphSource preserved -> ' + target);
  assert.match(C.renderBoardSVG(morphed, { asString: true }), /^<svg\b/, 'render after morph -> ' + target);
}
assert.equal(morphed.kind, 'process');
assert.equal(morphed.process.steps.length, originalSteps.length, 'step count 100% preserved across 11-hop morph');
morphed.process.steps.forEach((st, idx) => {
  assert.equal(st.title, originalSteps[idx].title, 'step title preserved at ' + idx);
  assert.deepEqual(st.items, originalSteps[idx].items, 'step items preserved at ' + idx);
});

// Edit after morph should also be preserved when morphing again
const editedAfterMorph = C.clone(morphed);
editedAfterMorph.process.steps[0].title = '수정된 1단계 진단';
const reMorphed = C.morphBoardEngine(editedAfterMorph, 'pyramid').board;
const backToProcess = C.morphBoardEngine(reMorphed, 'process').board;
assert.equal(backToProcess.process.steps[0].title, '수정된 1단계 진단');
assert.equal(backToProcess.process.steps[3].title, originalSteps[3].title);
console.log('Layout Morphing : 11연속 엔진 전환(process→pyramid→compare→grid→…→process) 문구 100% 보존 통과');

// =========================================================================
// Phase 2: 75mm Print Responsive Reflow + BW Toner Contrast + SVG Diet 3-Profiles
// =========================================================================

// 1) Print width breakpoints
assert.equal(C.getPrintProfile(160).id, 'full');
assert.equal(C.getPrintProfile(120).id, 'medium');
assert.equal(C.getPrintProfile(75).id, 'compact');

// 2) 75mm Responsive Reflow ON vs OFF across major engines + 160mm lossless return
const reflowCases = [
  ['process-4col', (() => { const b = C.clone(flowProposal); b.process.cols = 4; return b; })()],
  ['grid-3col', (() => { const b = C.morphBoardEngine(flowProposal, 'grid').board; b.bento.cols = 3; return b; })()],
  ['timeline-gantt', (() => { const b = C.morphBoardEngine(flowProposal, 'timeline').board; b.timeline.mode = 'gantt'; return b; })()],
  ['compare-cols', (() => { const b = C.morphBoardEngine(flowProposal, 'compare').board; b.compare.layout = 'columns'; return b; })()],
  ['diagram-table-side', (() => { const b = C.morphBoardEngine(flowProposal, 'diagram-table').board; b.hybrid.arrangement = 'side'; return b; })()],
  ['matrix-3col', (() => { const b = C.morphBoardEngine(flowProposal, 'matrix').board; b.matrix.gridCols = 3; return b; })()]
];

for (const [label, origBoard] of reflowCases) {
  const beforeSnapshot = JSON.stringify(origBoard);
  const at75On = { ...C.clone(origBoard), mm: 75, scaleMode: 'normal', responsiveReflow: true };
  const mOn = C.analyzePrintMetrics(at75On);
  assert.equal(mOn.reflowActive, true, label + ' reflow active at 75mm');
  assert.ok(mOn.minFontPt >= 7.5, label + ' minFontPt >= 7.5pt at 75mm, got ' + mOn.minFontPt);
  assert.ok(mOn.minStrokePt >= 0.5, label + ' minStrokePt >= 0.5pt at 75mm, got ' + mOn.minStrokePt);
  assert.deepEqual(mOn.warnings, [], label + ' 0 warnings with responsiveReflow ON at 75mm');

  const at75Off = { ...C.clone(origBoard), mm: 75, scaleMode: 'normal', responsiveReflow: false };
  const mOff = C.analyzePrintMetrics(at75Off);
  assert.equal(mOff.reflowActive, false, label + ' reflow inactive when OFF');
  assert.ok(mOff.minFontPt < 7.5, label + ' minFontPt drops < 7.5pt when reflow OFF, got ' + mOff.minFontPt);
  assert.ok(mOff.warnings.length > 0, label + ' readability warning shown when reflow OFF');

  // Original board must remain completely untouched after reflow render; 160mm restores full layout
  assert.equal(JSON.stringify(origBoard), beforeSnapshot, label + ' original data non-destructively preserved');
  const back160 = { ...at75On, mm: 160 };
  const mBack = C.analyzePrintMetrics(back160);
  assert.equal(mBack.reflowActive, false, label + ' reflow inactive at 160mm');
  assert.equal(back160.process.cols, origBoard.process.cols);
  assert.equal(back160.bento.cols, origBoard.bento.cols);
  assert.equal(back160.hybrid.arrangement, origBoard.hybrid.arrangement);
}
console.log('75mm 인쇄 폭 반응형 리플로우 : 6대 구조 ON/OFF 비교·최소 7.5pt+ 보호·160mm 무손실 원복 통과');

// 3) Black-and-White Toner Contrast Audit (high-contrast pass vs intentional low-contrast warning)
const highContrastBoard = { ...C.clone(processBoard), palette: 'navy' };
const bwHigh = C.auditBwContrast(highContrastBoard);
assert.equal(bwHigh.ok, true, 'navy palette should pass BW contrast >= 3.0');
assert.equal(bwHigh.issueCount, 0);
assert.ok(bwHigh.minRatio >= 3.0);

const lowContrastScene = C.clone(pilotBoard);
const lcText = lowContrastScene.scene.nodes.find(n => n.graphic?.kind === 'text');
lcText.graphic.fill = '#CBD5E1';
const bwLow = C.auditBwContrast(lowContrastScene);
assert.equal(bwLow.ok, false, 'intentional low-contrast text must be flagged');
assert.ok(bwLow.issueCount >= 1);
assert.ok(bwLow.minRatio < 3.0);
console.log('흑백 토너 명도차 검수 : 고대비 통과 및 저대비(<3.0:1) 경고 검출 통과');

// 4) SVG 3-Profile Ultra-Light Optimization (real vendor WOFF2 font payloads + roundtrip preservation)
const realFontPayloads = Object.fromEntries([400, 500, 600, 700, 800].map(w => [
  w, readFileSync(join(root, 'vendor/fonts', `freesentation-${w}.woff2`)).toString('base64')
]));
C.installEditorialFonts(realFontPayloads);
const dietBoard = C.clone(flowProposal);
dietBoard.face = 'freesentation';
dietBoard.palette = 'forest';
const dietAnalysis = C.analyzeSvgProfiles(dietBoard, null, { embedIR: true });
const fullBytes = dietAnalysis.profiles['full-embed'].bytes;
const usedBytes = dietAnalysis.profiles['used-weights'].bytes;
const liteBytes = dietAnalysis.profiles['hwpx-lite'].bytes;
assert.ok(usedBytes < fullBytes, `used-weights (${usedBytes}B) must be smaller than full-embed (${fullBytes}B)`);
assert.ok(liteBytes < 50 * 1024, `hwpx-lite (${liteBytes}B) must be < 50KB`);
assert.ok(dietAnalysis.profiles['hwpx-lite'].savingsVsFullPct >= 85, `hwpx-lite savings must be >= 85%, got ${dietAnalysis.profiles['hwpx-lite'].savingsVsFullPct}%`);
assert.ok(dietAnalysis.profiles['hwpx-lite'].savingsVsUsedPct >= 85, `hwpx-lite savings vs used-weights must be >= 85%, got ${dietAnalysis.profiles['hwpx-lite'].savingsVsUsedPct}%`);

for (const pid of ['full-embed', 'used-weights', 'hwpx-lite']) {
  const svgStr = dietAnalysis.profiles[pid].svg;
  assert.match(svgStr, /^<\?xml version="1\.0" encoding="UTF-8"\?>\n<svg /);
  assert.match(svgStr, /<\/svg>$/);
  assert.equal(C.hasPrivate(svgStr.replace(/<defs\b[^>]*>[\s\S]*?<\/defs>/g, '')), false, pid + ' hygiene');
  const extracted = C.extractIRFromSVG(svgStr);
  assert.equal(extracted.ok, true, pid + ' roundtrip ok');
  assert.equal(extracted.found, true, pid + ' roundtrip found');
  assert.equal(extracted.board.title, dietBoard.title, pid + ' roundtrip title');
  assert.deepEqual(extracted.board.process.steps, dietBoard.process.steps, pid + ' roundtrip steps 100% match');
}
// Restore lightweight test stubs after real font measurement
C.installEditorialFonts({ 400: 'AAAA', 500: 'BBBB', 600: 'CCCC', 700: 'DDDD', 800: 'EEEE' });
console.log(`초경량 SVG 3단 최적화 : full(${Math.round(fullBytes / 1024)}KB) → used(${Math.round(usedBytes / 1024)}KB) → hwpx-lite(${(liteBytes / 1024).toFixed(1)}KB, -${dietAnalysis.profiles['hwpx-lite'].savingsVsFullPct}%) + IR 100% 라운드트립 통과`);

// =========================================================================
// Phase 3: Master Design Tokens + Pattern C + Paperlogy + Pure-JS ZIP + AI Bridge + Text Balance
// =========================================================================

// 1) Pattern C palette HEX, custom HEX override, Paperlogy+Freesentation, cornerStyle & strokeScale, Master sync
const patC = C.PALETTES['pattern-c'];
assert.ok(patC, 'pattern-c preset must exist');
assert.equal(patC.primary, '#1E56A8');
assert.equal(patC.secondary, '#142F45');
assert.equal(patC.accent, '#2B6CB0');
assert.equal(patC.tint, '#EDF3F7');
assert.equal(patC.headerTint, '#DCE8F0');
assert.equal(patC.border, '#9CB6CF');

const p3Board = C.clone(processBoard);
p3Board.palette = 'pattern-c';
p3Board.face = 'paperlogy-freesentation';
p3Board.cornerStyle = 'sharp';
p3Board.strokeScale = 'bold';
p3Board.customPalette = { accent: '#0D7A5F' };
assert.ok(C.validBoard(p3Board), 'Phase 3 tokenized board must pass validBoard');
const resolvedP3Pal = C.resolveBoardPalette(p3Board);
assert.equal(resolvedP3Pal.primary, '#1E56A8');
assert.equal(resolvedP3Pal.accent, '#0D7A5F');

const p3Svg = C.renderBoardSVG(p3Board, { asString: true, editing: true });
assert.match(p3Svg, /#1E56A8/i, 'Pattern C primary HEX must render in SVG');
assert.match(p3Svg, /#0D7A5F/i, 'custom accent HEX must render in SVG');
assert.match(p3Svg, /Paperlogy/, 'Paperlogy font stack must appear in SVG');
assert.match(p3Svg, /Freesentation/, 'Freesentation body font stack must appear in SVG');
assert.match(p3Svg, /<style>[^<]*\.dp-font-title\{font-family:[^<]*Paperlogy/, 'Paperlogy <style> rule must be emitted');
assert.match(p3Svg, /\brx="0"/, 'sharp cornerStyle must emit rx="0"');
assert.equal([...p3Svg.matchAll(/<rect\b[^>]*>/gi)].filter(m => /\b(?:rx|ry)="(?!0(?:\.0+)?")[^"]+"/i.test(m[0])).length, 0, 'sharp cornerStyle must emit 0 non-zero rx/ry on rect');
assert.match(p3Svg, /data-field-path="process\.steps\.0\.title"/, 'data-field-path must be emitted for inline editing');

const p3LiteSvg = C.serializeSVGForExport(p3Board, null, { svgProfile: 'hwpx-lite', embedIR: true });
assert.match(p3LiteSvg, /Paperlogy/, 'hwpx-lite optimization must preserve Paperlogy title font stack');
const p3Restored = C.extractIRFromSVG(p3LiteSvg);
assert.equal(p3Restored.ok, true);
assert.equal(p3Restored.board.palette, 'pattern-c');
assert.equal(p3Restored.board.face, 'paperlogy-freesentation');
assert.equal(p3Restored.board.cornerStyle, 'sharp');
assert.equal(p3Restored.board.strokeScale, 'bold');
assert.equal(p3Restored.board.customPalette.accent, '#0D7A5F');

// Master token batch sync across all boards in workspace
const wsProj = C.clone(project);
const syncRes = C.applyMasterTokensToProject(wsProj, {
  palette: 'pattern-c',
  customPalette: { primary: '#1E56A8', accent: '#1D4ED8' },
  face: 'paperlogy-freesentation',
  cornerStyle: 'sharp',
  strokeScale: 'normal',
  mm: 160,
  dpi: 300,
  svgProfile: 'hwpx-lite'
});
assert.equal(syncRes.ok, true);
assert.equal(syncRes.updatedCount, wsProj.boards.length);
assert.ok(C.validateProject(syncRes.project), 'project after master token sync must validate cleanly');
for (const b of syncRes.project.boards) {
  assert.equal(b.palette, 'pattern-c');
  assert.equal(b.face, 'paperlogy-freesentation');
  assert.equal(b.cornerStyle, 'sharp');
  assert.equal(b.customPalette.accent, '#1D4ED8');
}
const dash = C.evaluateWorkspacePreflight(syncRes.project, { svgProfile: 'hwpx-lite', screeningMode: 'strict' });
assert.equal(dash.total, syncRes.project.boards.length);
assert.equal(dash.red, 0, 'clean workspace must have 0 red boards');
console.log('마스터 디자인 토큰 : Pattern C HEX·Paperlogy+Freesentation·직각(0px · r값 없음)·전체 보드 동기화 및 대시보드 통과');

// 2) Pure-JS Zero-Dependency ZIP Bundle (STORE + IEEE CRC32 + UTF-8 Korean filenames + IR roundtrip inside ZIP)
const zipDelivery = C.buildWorkspaceDeliveryZip(syncRes.project, {
  svgProfile: 'hwpx-lite',
  embedIR: true,
  includeManifest: true,
  screeningMode: 'strict'
});
assert.equal(zipDelivery.ok, true, 'ZIP delivery must succeed: ' + zipDelivery.reason);
assert.ok(zipDelivery.bytes instanceof Uint8Array);
assert.equal(zipDelivery.bytes[0], 0x50); // P
assert.equal(zipDelivery.bytes[1], 0x4b); // K
assert.equal(zipDelivery.bytes[2], 0x03);
assert.equal(zipDelivery.bytes[3], 0x04);
// Verify EOCD PK\x05\x06 at end
const eocdPos = zipDelivery.bytes.length - 22;
assert.equal(zipDelivery.bytes[eocdPos], 0x50);
assert.equal(zipDelivery.bytes[eocdPos + 1], 0x4b);
assert.equal(zipDelivery.bytes[eocdPos + 2], 0x05);
assert.equal(zipDelivery.bytes[eocdPos + 3], 0x06);

const parsedZip = C.parseZipEntries(zipDelivery.bytes);
assert.equal(parsedZip.ok, true, 'ZIP parse & CRC32 verify must pass: ' + parsedZip.error);
assert.equal(parsedZip.entryCount, syncRes.project.boards.length + 1, 'N SVG files + manifest.json');
assert.ok(parsedZip.entries[0].name.startsWith('그림01_') && parsedZip.entries[0].name.endsWith('.svg'), 'Korean numbered SVG filename: ' + parsedZip.entries[0].name);
const firstZipSvg = parsedZip.entries[0].text();
const zipSvgIr = C.extractIRFromSVG(firstZipSvg);
assert.equal(zipSvgIr.ok, true);
assert.equal(zipSvgIr.found, true);
assert.equal(zipSvgIr.board.title, syncRes.project.boards[0].title);
assert.equal(zipSvgIr.board.palette, 'pattern-c');
const manifestEntry = parsedZip.entries.find(e => e.name === 'manifest.json');
assert.ok(manifestEntry, 'manifest.json must be in ZIP');
const manifestJson = JSON.parse(manifestEntry.text());
assert.equal(manifestJson.boardCount, syncRes.project.boards.length);
assert.equal(manifestJson.svgProfile, 'hwpx-lite');
assert.equal(C.hasPrivate(manifestEntry.text()), false, 'manifest.json hygiene clean');

// PII board must block ZIP creation
const piiZipProj = C.clone(syncRes.project);
piiZipProj.boards[0].title = '문의 user' + String.fromCharCode(64) + 'example.test';
const blockedZip = C.buildWorkspaceDeliveryZip(piiZipProj, { screeningMode: 'strict' });
assert.equal(blockedZip.ok, false);
assert.equal(blockedZip.blocked, true);
console.log(`순수 JS ZIP 일괄 납품 : ${parsedZip.entryCount}파일(${(zipDelivery.totalBytes / 1024).toFixed(1)}KB)·CRC32·한글파일명·내부 SVG IR 복원·PII 차단 통과`);

// 3) AI Ping-Pong Brief & Patch Diff (Accept / Reject lossless, PII zero)
const piiSourceBoard = C.clone(processBoard);
piiSourceBoard.process.steps[0].title = '문의 user' + String.fromCharCode(64) + 'example.test';
const briefWithMask = C.buildAiEditBrief(piiSourceBoard, { request: '간결하게 다듬어 주세요' });
assert.equal(briefWithMask.ok, true);
assert.equal(C.hasPrivate(briefWithMask.prompt), false, 'AI brief must mask all PII automatically');
assert.ok(briefWithMask.approxTokens > 80 && briefWithMask.approxTokens < 1200, 'brief token budget reasonable: ' + briefWithMask.approxTokens);

const baseForPatch = C.clone(processBoard);
const baseBeforeStr = JSON.stringify(baseForPatch);
const patchPayload = JSON.stringify({
  patch: {
    title: 'AI 개선 추진 절차',
    palette: 'pattern-c',
    cornerStyle: 'sharp',
    process: {
      steps: [
        { id: 's1', code: '01', title: '핵심 목표 정립', items: ['범위 확정'] },
        ...baseForPatch.process.steps.slice(1)
      ]
    }
  }
});
const parsedPatch = C.parseAiPatchInput(patchPayload, baseForPatch);
assert.equal(parsedPatch.ok, true, 'AI JSON patch must parse cleanly: ' + parsedPatch.error);
assert.equal(JSON.stringify(baseForPatch), baseBeforeStr, 'parseAiPatchInput must NEVER mutate original board (reject lossless)');
assert.equal(parsedPatch.candidateBoard.title, 'AI 개선 추진 절차');
assert.equal(parsedPatch.candidateBoard.palette, 'pattern-c');
assert.equal(parsedPatch.candidateBoard.cornerStyle, 'sharp');
assert.equal(parsedPatch.candidateBoard.process.steps[0].title, '핵심 목표 정립');
assert.ok(parsedPatch.fieldChanges.length >= 3, 'diff must list changed fields');
assert.ok(C.validBoard(parsedPatch.candidateBoard), 'accepted candidate must pass validBoard');

// AI patch with PII must be blocked
const piiPatch = C.parseAiPatchInput(JSON.stringify({ patch: { title: 'admin' + String.fromCharCode(64) + 'example.test' } }), baseForPatch);
assert.equal(piiPatch.ok, false);
assert.equal(piiPatch.blocked, true);
console.log('AI 핑퐁 패치 : 경량 브리프 PII 자동 마스킹·JSON 패치 Diff 분석·수락/거절 무손실·PII 차단 통과');

// 4) Per-Slot Text Balance & Safe Margin Guidance Tip (detect -> shorten -> immediately clear)
for (const cleanInitBoard of project.boards) {
  const cleanBal = C.auditTextBalance(cleanInitBoard);
  assert.equal(cleanBal.issueCount, 0, 'INITIAL_PROJECT board "' + cleanInitBoard.title + '" must have 0 balance false positives, got: ' + JSON.stringify(cleanBal.issues));
}
const unbalancedBoard = C.clone(processBoard);
unbalancedBoard.process.steps[1].items = [
  '세부 실행 과제를 과도하게 길게 서술하여 형제 단계와 글자 수 편차가 크게 발생하고 인쇄 안전여백을 초과하는 상황을 재현합니다'
];
const badBal = C.auditTextBalance(unbalancedBoard);
assert.equal(badBal.ok, false, 'overlong sibling cell must trigger text balance warning');
assert.ok(badBal.issueCount >= 1);
const hitIssue = badBal.issues.find(it => it.path === 'process.steps.1.items');
assert.ok(hitIssue, 'must pinpoint exact path process.steps.1.items');
assert.equal(hitIssue.locationLabel, '단계 2 · 세부 항목', 'must provide exact Korean location label');
assert.ok(hitIssue.currentChars > hitIssue.recommendedChars);
assert.ok(hitIssue.tip.includes('자 이내'), 'tip must include concrete char recommendation');
const metricsWithBal = C.analyzePrintMetrics(unbalancedBoard);
assert.equal(metricsWithBal.textBalance.issueCount, badBal.issueCount);

// Shorten text back within recommended range -> warning clears immediately
unbalancedBoard.process.steps[1].items = ['일정 배정 · 담당 확정'];
const fixedBal = C.auditTextBalance(unbalancedBoard);
assert.equal(fixedBal.ok, true, 'shortening text must immediately clear balance warning');
assert.equal(fixedBal.issueCount, 0);
console.log('칸별 글자 수 균형·안전여백 가이드 : 불균형/여백 초과 한글 위치·수정 팁 검출 및 축소 시 즉시 해소 통과');

// =========================================================================
// Hotfix: exportArtwork screeningMode forwarding & year-pair non-false-positive
// =========================================================================
for (const safeYearText of [
  '2024·2025년 추진 실적',
  '(2024·2025) 중기 계획',
  '2025·2026 단계별 목표',
  '2025~2026 사업 기간',
  '2025-2026 연계 추진',
  '2025/2026 회계 비교',
  '2024, 2025 성과 요약'
]) {
  assert.equal(C.hasPrivate(safeYearText, { mode: 'strict' }), false, 'strict hasPrivate must allow year pair: ' + safeYearText);
  assert.equal(C.screenPII(safeYearText, { mode: 'strict' }).ok, true, 'strict screenPII must allow year pair: ' + safeYearText);
  assert.equal(C.screenPII(safeYearText, { mode: 'working' }).ok, true, 'working screenPII must allow year pair: ' + safeYearText);
}

// True 7+ digits, phone numbers, and emails must remain strictly blocked
const sampleDigits = '2024' + '5678';
const samplePhone = ['010', '2024', '2025'].join('-');
const sampleEmail = 'notice' + String.fromCharCode(64) + 'example.test';
assert.equal(C.hasPrivate(sampleDigits, { mode: 'strict' }), true, '8-digit continuous number must stay blocked');
assert.equal(C.screenPII(sampleDigits, { mode: 'strict' }).ok, false);
assert.equal(C.hasPrivate(samplePhone, { mode: 'strict' }), true, 'phone number must stay blocked');
assert.equal(C.screenPII(samplePhone, { mode: 'working' }).ok, false, 'phone number blocked even in working mode');
assert.equal(C.hasPrivate(sampleEmail, { mode: 'strict' }), true, 'email must stay blocked');
assert.equal(C.screenPII(sampleEmail, { mode: 'working' }).ok, false, 'email blocked even in working mode');

// Year-pair board exports cleanly even in strict mode
const yearPairBoard = C.clone(processBoard);
yearPairBoard.title = '2024·2025년 추진 절차';
yearPairBoard.process.steps[0].title = '2025~2026 계획';
const yearPairSvg = C.serializeSVGForExport(yearPairBoard, null, { screeningMode: 'strict', svgProfile: 'hwpx-lite' });
assert.match(yearPairSvg, /2024·2025년 추진 절차/);

// exportArtwork / serializeSVGForExport forwards screeningMode='working' for report date/unit numbers while strict blocks
const workingDateBoard = C.clone(processBoard);
workingDateBoard.process.steps[0].badge = '기준일 ' + ['2025', '03', '15'].join('.');
assert.throws(() => C.serializeSVGForExport(workingDateBoard, null, { screeningMode: 'strict' }), /개인정보/);
const workingExportSvg = C.serializeSVGForExport(workingDateBoard, null, { screeningMode: 'working', svgProfile: 'hwpx-lite' });
assert.match(workingExportSvg, /^<\?xml version="1\.0" encoding="UTF-8"\?>\n<svg /);
assert.equal(typeof C.optimizeSVGForExport, 'function');
assert.equal(typeof C.analyzeTextBalance, 'function');
console.log('핫픽스 검증 : 연도 쌍 비오탐 통과·실제 7자리+ 숫자/전화/이메일 차단·exportArtwork screeningMode 전달 통과');

// =========================================================================
// Item 172: True Zero-Radius (r=0) Sharp Corner Style & Pattern C Alignment
// =========================================================================
function findNonZeroRectRadii(svgMarkup) {
  const stripped = String(svgMarkup || '').replace(/<defs\b[^>]*>[\s\S]*?<\/defs>/gi, '');
  const violations = [];
  for (const m of stripped.matchAll(/<rect\b[^>]*>/gi)) {
    const tagStr = m[0];
    for (const attr of tagStr.matchAll(/\b(rx|ry)\s*=\s*(?:"([^"]*)"|'([^']*)')/gi)) {
      const raw = (attr[2] ?? attr[3] ?? '').trim();
      const val = parseFloat(raw);
      if (!Number.isFinite(val) || Math.abs(val) > 0) {
        violations.push({ attr: attr[1], raw, tag: tagStr.slice(0, 120) });
      }
    }
  }
  return violations;
}

// 1) CORNER_STYLES.sharp token & UI label & balanced/soft retention
assert.equal(C.CORNER_STYLES.sharp.radius, 0);
assert.equal(C.CORNER_STYLES.sharp.badgeRadius, 0);
assert.equal(C.CORNER_STYLES.sharp.label, '직각 (0px · r값 없음)');
assert.equal(C.CORNER_STYLES.sharp.shortLabel, '직각 0px');
assert.equal(C.CORNER_STYLES.balanced.radius, 8);
assert.equal(C.CORNER_STYLES.soft.radius, 14);

// 2) Pattern C default recommended cornerStyle = sharp (0px), while balanced/soft remain selectable
assert.equal(C.PALETTES['pattern-c'].defaultCornerStyle, 'sharp');
assert.equal(C.defaultCornerStyleForPalette('pattern-c'), 'sharp');
assert.equal(C.defaultCornerStyleForPalette('cobalt'), 'balanced');
assert.equal(C.resolveBoardCornerStyle({ palette: 'pattern-c' }), 'sharp');
assert.equal(C.resolveBoardCornerRadius({ palette: 'pattern-c' }, 8), 0);
assert.equal(C.resolveBoardCornerRadius({ palette: 'pattern-c', cornerStyle: 'sharp' }, 14), 0);
assert.equal(C.resolveBoardCornerRadius({ palette: 'pattern-c', cornerStyle: 'balanced' }, 8), 8);
assert.equal(C.resolveBoardCornerRadius({ palette: 'pattern-c', cornerStyle: 'soft' }, 8), 14);
assert.equal(C.resolveBoardCornerRadius({ palette: 'cobalt', cornerStyle: 'sharp' }, 10), 0);

// Master token apply with pattern-c defaults to sharp, explicit balanced/soft respected
const patCMasterBase = C.clone(project);
const patCDefaultSync = C.applyMasterTokensToProject(patCMasterBase, { palette: 'pattern-c' });
assert.equal(patCDefaultSync.ok, true);
assert.equal(patCDefaultSync.tokens.cornerStyle, 'sharp');
assert.ok(patCDefaultSync.project.boards.every(b => b.cornerStyle === 'sharp'));

const patCBalancedSync = C.applyMasterTokensToProject(patCMasterBase, { palette: 'pattern-c', cornerStyle: 'balanced' });
assert.equal(patCBalancedSync.tokens.cornerStyle, 'balanced');
const patCBalancedSvg = C.serializeSVGForExport(patCBalancedSync.project.boards[0], null, { svgProfile: 'hwpx-lite', embedIR: true });
assert.match(patCBalancedSvg, /\brx="8"/, 'pattern-c with explicit balanced cornerStyle must retain rx="8"');
assert.equal(C.extractIRFromSVG(patCBalancedSvg).board.cornerStyle, 'balanced', 'roundtrip must preserve explicit balanced on pattern-c');

const patCSoftSync = C.applyMasterTokensToProject(patCMasterBase, { palette: 'pattern-c', cornerStyle: 'soft' });
assert.equal(patCSoftSync.tokens.cornerStyle, 'soft');
const patCSoftSvg = C.serializeSVGForExport(patCSoftSync.project.boards[0], null, { svgProfile: 'hwpx-lite', embedIR: true });
assert.match(patCSoftSvg, /\brx="14"/, 'pattern-c with explicit soft cornerStyle must emit rx="14"');

// 3) Exhaustive 0 non-zero rx/ry verification across ALL 22 structural engines + sub-modes + 48 catalog templates
const allEngineKinds = Object.keys(C.BOARD_KINDS);
assert.equal(allEngineKinds.length, 22);
let auditedRectCount = 0;

for (const kind of allEngineKinds) {
  const tpl = C.DIAGRAM_TEMPLATES.find(t => t.board.kind === kind);
  assert.ok(tpl, 'template must exist for engine: ' + kind);
  const b = C.clone(tpl.board);
  b.cornerStyle = 'sharp';
  // Activate extra rect-emitting sub-features per engine
  if (kind === 'process') {
    b.process.branch = { enabled: true, afterIndex: 0, condition: '예외 조건', label: '보완 절차', detail: '재검토 수행' };
  } else if (kind === 'compare') {
    b.compare.layout = 'rows';
    b.compare.arrowLabel = '전환 방향';
  } else if (kind === 'bento') {
    b.bento.skin = 'cards';
    if (b.bento.groups[0]) {
      b.bento.groups[0].mono = '01';
      b.bento.groups[0].ratio = 72;
    }
  } else if (kind === 'kpi') {
    if (b.kpi.kpis[0]) b.kpi.kpis[0].progress = 85;
  } else if (kind === 'hierarchy') {
    if (b.hierarchy.edges.length === 0 && b.hierarchy.nodes.length >= 2) {
      b.hierarchy.edges.push({ id: 'e-sharp', from: b.hierarchy.nodes[0].id, to: b.hierarchy.nodes[1].id, label: '연계 흐름', fromPort: 's', toPort: 'n', dash: 'dash', arrow: 'end' });
    } else if (b.hierarchy.edges[0]) {
      b.hierarchy.edges[0].label = '연계 흐름';
    }
  } else if (kind === 'cycle') {
    b.cycle.mode = 'concentric';
  } else if (kind === 'timeline') {
    b.timeline.mode = 'gantt';
  } else if (kind === 'swimlane') {
    b.swimlane.orientation = 'horizontal';
  } else if (kind === 'layers') {
    b.layers.mode = 'stack';
    b.layers.sideLabel = '공통기반';
  }
  const exported = C.serializeSVGForExport(b, null, { svgProfile: 'hwpx-lite', embedIR: true });
  const rectMatches = [...exported.matchAll(/<rect\b[^>]*>/gi)];
  assert.ok(rectMatches.length > 1, kind + ' must render rect elements');
  auditedRectCount += rectMatches.length;
  const bad = findNonZeroRectRadii(exported);
  assert.deepEqual(bad, [], kind + ' sharp SVG must have 0 non-zero rx/ry on rect, got: ' + JSON.stringify(bad));
}

// Verify all 48 catalog templates with cornerStyle='sharp'
for (const tpl of C.DIAGRAM_TEMPLATES) {
  const b = C.clone(tpl.board);
  b.cornerStyle = 'sharp';
  const exported = C.serializeSVGForExport(b, null, { svgProfile: 'hwpx-lite', embedIR: false });
  const bad = findNonZeroRectRadii(exported);
  assert.deepEqual(bad, [], 'catalog ' + tpl.id + ' sharp SVG must have 0 non-zero rx/ry on rect');
}

// 4) Scene boards (standard card+rail+frame+metric+band+outline + edge label + graphic rect radius>0 + rawSvg rect + baked + imported pilot SVG + master tokens)
const sharpSceneBoard = C.createEmptyBoard('process', '직각 자유배치 검증');
sharpSceneBoard.palette = 'pattern-c';
sharpSceneBoard.cornerStyle = 'sharp';
sharpSceneBoard.scene = {
  width: 600,
  height: 560,
  enabled: true,
  nodes: [
    C.createSceneNode({ id: 'n-frame', x: 16, y: 16, w: 568, h: 520, title: '외곽 프레임', style: 'frame', tone: 'navy' }),
    C.createSceneNode({ id: 'n-band', x: 30, y: 48, w: 540, h: 56, title: '상단 헤더 밴드', style: 'band', tone: 'navy' }),
    C.createSceneNode({ id: 'n-card', x: 30, y: 120, w: 250, h: 120, title: '핵심 카드', body: '좌측 레일 포함 직각 검증', style: 'card', tone: 'blue' }),
    C.createSceneNode({ id: 'n-metric', x: 320, y: 120, w: 250, h: 120, title: '98.5%', body: '목표 달성률', style: 'metric', tone: 'teal' }),
    C.createSceneNode({ id: 'n-outline', x: 30, y: 260, w: 250, h: 90, title: '외곽선 카드', body: '직각 테두리 확인', style: 'outline', tone: 'ink' }),
    C.createSceneNode({ id: 'n-grect', x: 320, y: 260, w: 250, h: 90, title: '', graphic: { ...C.createGraphic('rect'), fill: '#EDF3F7', stroke: '#1E56A8', strokeWidth: 2, radius: 12 } }),
    C.createSceneNode({ id: 'n-raw', x: 30, y: 370, w: 250, h: 80, title: '', graphic: { ...C.createGraphic('rawSvg'), origW: 250, origH: 80, markup: '<rect x="0" y="0" width="250" height="80" rx="10" ry="6" fill="#DCE8F0" stroke="#1E56A8"/>' } })
  ],
  edges: [
    { id: 'se1', from: 'n-card', to: 'n-metric', fromPort: 'e', toPort: 'w', style: 'solid', tone: 'navy', label: '연계 지표', via: [], labelAt: null }
  ]
};
assert.ok(C.validBoard(sharpSceneBoard), 'sharpSceneBoard must validate');
const sharpSceneSvg = C.serializeSVGForExport(sharpSceneBoard, null, { svgProfile: 'hwpx-lite', embedIR: true });
assert.deepEqual(findNonZeroRectRadii(sharpSceneSvg), [], 'scene sharp SVG must have 0 non-zero rx/ry on rect');
// Editing mode selection highlight also respects r=0
const sharpSceneEditSvg = C.renderBoardSVG(sharpSceneBoard, { asString: true, editing: true, selectedPath: 'scene.nodes.2' });
assert.deepEqual(findNonZeroRectRadii(sharpSceneEditSvg), [], 'scene sharp editing SVG must have 0 non-zero rx/ry on rect');

// Imported pilot-layer-diagram.svg (originally rx="5|7|8|10") + master tokens sharp -> 0 non-zero rx/ry
const pilotRaw = readFileSync(join(root, 'examples/pilot-layer-diagram.svg'), 'utf8');
const pilotSharpBoard = C.importSvgToBoard(pilotRaw, 'pilot-layer-diagram.svg');
assert.ok(pilotSharpBoard && pilotSharpBoard.scene);
const pilotProj = C.validateProject({ version: 5, name: '파일럿 검증', activeBoardId: pilotSharpBoard.id, boards: [pilotSharpBoard] });
const pilotSynced = C.applyMasterTokensToProject(pilotProj, { palette: 'pattern-c', cornerStyle: 'sharp' });
const pilotSharpSvg = C.serializeSVGForExport(pilotSynced.project.boards[0], null, { svgProfile: 'hwpx-lite', embedIR: true });
assert.deepEqual(findNonZeroRectRadii(pilotSharpSvg), [], 'imported scene board with sharp master token must have 0 non-zero rx/ry on rect');

// Baked scene from balanced board switched to sharp -> 0 non-zero rx/ry
const bakedSharp = C.bakeBoardToScene(C.clone(processBoard));
bakedSharp.cornerStyle = 'sharp';
const bakedSharpSvg = C.serializeSVGForExport(bakedSharp, null, { svgProfile: 'hwpx-lite', embedIR: false });
assert.deepEqual(findNonZeroRectRadii(bakedSharpSvg), [], 'baked scene board with sharp cornerStyle must have 0 non-zero rx/ry on rect');

console.log(`완전 직각(r=0) 전수 검증 : 22종 엔진·48종 카탈로그·scene(카드/레일/그래픽/rawSvg/임포트/Bake)·Pattern C 기본정렬 통과 (비-0 rx/ry 0건, 검사 rect ${auditedRectCount}+개)`);

// =========================================================================
// Sample B Editorial DiD Model: Catalog (53 = 48+3+2), True Sharp (r=0), Print/BW/PII/Roundtrip
// =========================================================================

// 1) Catalog dynamic count consistency for 53 templates (48+3+2)
const sum53 = C.formatCatalogSummary({ generalCount: C.DIAGRAM_TEMPLATES.length, reportCount: reportExamplesJson.length, pilotCount: 2 });
assert.equal(sum53.total, 53);
assert.equal(sum53.short, '48+3+2');
assert.equal(sum53.detail, '총 53종 (범용 48 + 보고서 예시 3 + 레이어 예시 2)');
assert.equal(sum53.heading, '카탈로그 · 총 53종 (48+3+2)');

// 2) Source SVG public hygiene & r=0 verification
const didRawSvg = readFileSync(join(root, 'examples/sample-did-editorial.svg'), 'utf8');
assert.equal(C.hasPrivate(didRawSvg), false, 'sample-did-editorial.svg must have 0 PII candidates');
assert.equal(didRawSvg.includes('\u2014'), false, 'sample-did-editorial.svg must not contain em-dash');
assert.equal(didRawSvg.includes('/Us' + 'ers/'), false, 'sample-did-editorial.svg must not contain local paths');
assert.deepEqual(findNonZeroRectRadii(didRawSvg), [], 'sample-did-editorial.svg source must have 0 non-zero rx/ry on rect');
for (const layerName of ['header', 'transition', 'did-chart', 'did-spec', 'timeline-result', 'footer-grid']) {
  assert.ok(didRawSvg.includes('id="layer-' + layerName + '"'), 'sample-did-editorial.svg must include layer-' + layerName);
}

// 3) Board import with Pattern C + Paperlogy/Freesentation + sharp + natural + 160mm/300dpi
const didBoard = C.importSvgToBoard(didRawSvg, 'sample-did-editorial.svg', {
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
assert.ok(didBoard && didBoard.scene, 'sample-did-editorial board must import into scene');
assert.ok(C.validBoard(didBoard), 'sample-did-editorial board must pass schema validation');
assert.equal(didBoard.palette, 'pattern-c');
assert.equal(didBoard.face, 'paperlogy-freesentation');
assert.equal(didBoard.cornerStyle, 'sharp');
assert.equal(didBoard.ragMode, 'natural');
assert.equal(didBoard.mm, 160);
assert.equal(didBoard.dpi, 300);
assert.ok(didBoard.scene.layers.length >= 7, 'sample-did-editorial must have >= 7 layers');
assert.equal(didBoard.scene.edges.length, 2, 'sample-did-editorial must have 2 dynamic connector edges');

const didProj = C.validateProject({ version: 5, name: '시안 B DiD 검증', activeBoardId: didBoard.id, boards: [didBoard] });
assert.ok(didProj);
assert.equal(C.screenProject(didProj, { mode: 'strict' }).ok, true, 'sample-did-editorial must pass strict PII screening');

// 4) Layout audit, print metrics, BW contrast, r=0 render/export, hwpx-lite IR roundtrip
const didAudit = C.auditSceneLayout(didBoard);
assert.deepEqual(didAudit, [], 'sample-did-editorial must have 0 auditSceneLayout issues, got: ' + JSON.stringify(didAudit));
const didMeasured = C.measureSceneLayout(didBoard);
assert.deepEqual(didMeasured.overflow, [], 'sample-did-editorial must have 0 text overflow');
const didMetrics = C.analyzePrintMetrics(didBoard);
assert.ok(didMetrics.minFontPt >= 9.0, 'sample-did-editorial minFontPt must be >= 9.0pt, got ' + didMetrics.minFontPt);
assert.ok(didMetrics.minStrokePt >= 0.75, 'sample-did-editorial minStrokePt must be >= 0.75pt, got ' + didMetrics.minStrokePt);
assert.equal(didMetrics.bwContrast.ok, true, 'sample-did-editorial BW contrast must pass');
assert.ok(didMetrics.bwContrast.minRatio >= 3.0, 'sample-did-editorial BW minRatio must be >= 3.0, got ' + didMetrics.bwContrast.minRatio);

const didRenderedEdit = C.renderBoardSVG(didBoard, { asString: true, editing: true });
assert.deepEqual(findNonZeroRectRadii(didRenderedEdit), [], 'sample-did-editorial editing SVG must have 0 non-zero rx/ry');
const didExportedLite = C.serializeSVGForExport(didBoard, null, { svgProfile: 'hwpx-lite', embedIR: true });
assert.deepEqual(findNonZeroRectRadii(didExportedLite), [], 'sample-did-editorial hwpx-lite SVG must have 0 non-zero rx/ry');
assert.equal(C.hasPrivate(didExportedLite.replace(/<defs\b[^>]*>[\s\S]*?<\/defs>/g, '')), false, 'exported DiD SVG must be PII-clean');

const didRestored = C.extractIRFromSVG(didExportedLite);
assert.equal(didRestored.ok, true);
assert.equal(didRestored.found, true);
assert.equal(didRestored.board.palette, 'pattern-c');
assert.equal(didRestored.board.face, 'paperlogy-freesentation');
assert.equal(didRestored.board.cornerStyle, 'sharp');
assert.equal(didRestored.board.ragMode, 'natural');
assert.equal(didRestored.board.scene.nodes.length, didBoard.scene.nodes.length);
assert.equal(didRestored.board.scene.edges.length, didBoard.scene.edges.length);

// 5) Catalog registration check in app.js source
const appSrc = readFileSync(join(root, 'src/ui/app.js'), 'utf8');
assert.ok(appSrc.includes("id: 'sample-did-editorial'"), 'app.js must register sample-did-editorial in catalog');
assert.ok(appSrc.includes('데이터 저널리즘 · 정책효과 분석 모형 (DiD)'), 'app.js must display DiD editorial sample title');

console.log(`시안 B 에디토리얼 DiD 샘플 검증 : 카탈로그 53종(48+3+2)·직각(r=0)·최소 ${didMetrics.minFontPt.toFixed(2)}pt·흑백최소대비 ${didMetrics.bwContrast.minRatio}:1·PII 0건·hwpx-lite 라운드트립 100% 통과`);

// Editorial charts share the structural board, typography and rework contracts.
const chartTemplates = C.DIAGRAM_TEMPLATES.filter(t => t.category === '에디토리얼·차트');
assert.deepEqual(chartTemplates.map(t => t.kind), ['waterfall', 'slope', 'skyline', 'sankey', 'sankey', 'lollipop']);
assert.deepEqual(Object.keys(C.EDITORIAL_ENGINES), C.EDITORIAL_ENGINE_KINDS);
const structureTemplates = C.DIAGRAM_TEMPLATES.filter(t => t.category === '에디토리얼·구조');
assert.deepEqual(structureTemplates.map(t => t.kind), C.STRUCTURE_KINDS);
const allEditorialTemplates = [...chartTemplates, ...structureTemplates];
const publicCopy = JSON.stringify(allEditorialTemplates);
assert.ok(!C.hasPrivate(publicCopy));
assert.doesNotMatch(publicCopy, /[\x40\u2014]|\d{7,}|\/Users\/|https?:\/\//);
for (const { id, kind, board } of allEditorialTemplates) {
  assert.equal(board.palette, 'pattern-c');
  assert.equal(board.face, 'paperlogy-freesentation');
  assert.equal(board.cornerStyle, 'sharp');
  assert.equal(board.mm, 160);
  assert.equal(board.dpi, 300);
  const original = C.clone(board);
  for (const mm of [160, 75]) {
    const preset = { ...board, mm };
    const reflow = C.resolveReflowBoard(preset);
    assert.equal(reflow.active, mm === 75);
    if (reflow.active) assert.match(reflow.layoutNote, /재배치/);
    const svg = C.renderBoardSVG(preset, { editing: true, asString: true });
    const metrics = C.analyzePrintMetrics(preset, svg);
    assert.ok(metrics.minFontPt >= 9, id + ' font ' + metrics.minFontPt);
    assert.ok(metrics.bwContrast.minRatio >= 3 && metrics.bwContrast.ok, id);
    assert.deepEqual(findNonZeroRectRadii(svg), [], id);
    assert.doesNotMatch(svg, /NaN|Infinity|undefined/);
    const paths = [...svg.matchAll(/data-field-path="([^"]+)"/g)].map(m => m[1]);
    assert.ok(paths.filter(p => p.startsWith(kind + '.')).length >= 6, id);
    for (const path of paths) {
      assert.notEqual(C.getValueAtPath(preset, path), undefined, path);
      assert.doesNotMatch(C.formatFieldPathKorean(path, preset), /[A-Za-z.]/, path);
    }
  }
  const lite = C.serializeSVGForExport(board, null, { svgProfile: 'hwpx-lite', embedIR: true });
  assert.deepEqual(findNonZeroRectRadii(lite), [], id);
  assert.doesNotMatch(lite, /data-field-path=|data-hit=|font-face|data-draggable=/);
  const injected = C.injectIRIntoPngBytes(minimalPng, board);
  assert.ok(injected.embedded, id);
  for (const restored of [C.extractIRFromSVG(lite), C.extractIRFromPngBytes(injected.bytes)]) {
    assert.ok(restored.found && restored.ok, id);
    assert.equal(restored.payload.board.engine, kind, id);
    assert.equal(restored.payload.board.kind, kind, id);
    const { meta, revisions, ...restoredData } = restored.board;
    assert.ok(meta.roundtrip && revisions[0].locked, id);
    assert.deepEqual(restoredData, board, id);
  }
  const bakedChart = C.bakeBoardWithSnapshot(board).board;
  assert.ok(C.validateScene(bakedChart.scene));
  assert.deepEqual(C.measureSceneLayout(bakedChart).overflow, [], id);
  assert.deepEqual(C.findPreBakeRevision(bakedChart).snapshot[kind], board[kind]);
  const morph = C.morphBoardEngine(board, 'grid');
  assert.ok(morph.preservedItemCount > 0 && C.validBoard(morph.board), id);
  const recolored = C.renderBoardSVG({ ...board, customPalette: { primary: '#623482' } }, { asString: true });
  assert.match(recolored, /#623482/);
  assert.deepEqual(board, original, id + ' mutated');
}
for (const kind of C.EDITORIAL_ENGINE_KINDS) {
  const draft = C.parseOutlineToBoard('1. 계획 수립\n2. 시범 운영\n3. 전면 확산', { kind });
  assert.ok(C.validBoard(draft), kind);
  assert.match(draft.kicker, C.STRUCTURE_KINDS.includes(kind) ? /구조 초안/ : /수치 예시/);
  assert.match(C.renderBoardSVG(draft, { asString: true }), /^<svg/);
}
const asChart = b => C.renderBoardSVG(b, { asString: true });
const slopeSample = template('slope');
const slopePlot = asChart(slopeSample);
const pinPoints = slopePlot.match(/<polygon points="([^"]+)" fill="#0F6E66"/)[1].split(',').map(Number);
const [, prevRate, nextRate] = slopeSample.slope.series[0].values;
const xCross = 189 + 116 * (slopeSample.slope.threshold.value - prevRate) / (nextRate - prevRate);
assert.ok(Math.abs(pinPoints[0] - xCross) < .01, 'linear threshold intersection');
const noThreshold = C.clone(slopeSample);
noThreshold.slope.threshold = null;
noThreshold.slope.waffle.numbered = false;
assert.doesNotMatch(asChart(noThreshold), /<polygon|>01<\/text>/);
const flowPlot = asChart(template('sankey'));
const bandHeights = [...flowPlot.matchAll(/<rect x="22" y="[^"]+" width="96" height="([^"]+)"/g)].map(m => Number(m[1]));
assert.equal(bandHeights.length, 3);
assert.ok(Math.abs(bandHeights[0] - 5 * bandHeights[1]) < .05);
assert.ok(Math.abs(bandHeights[2] - 4 * bandHeights[1]) < .05);
assert.equal((flowPlot.match(/<path [^>]* C[^>]+opacity="0.20"/g) || []).length, 6);
const chartPatch = C.parseAiPatchInput(JSON.stringify({ patch: { slope: {
  series: [{}, { name: '업무 단축률' }], threshold: { label: '전환 목표' }
} } }), slopeSample);
assert.ok(chartPatch.ok);
assert.deepEqual(chartPatch.fieldChanges.map(c => c.path).sort(), ['slope.series.1.name', 'slope.threshold.label']);
console.log('에디토리얼 차트 5종·공식 예시 6종의 인쇄, 구조 편집, 복원, 배점 비례와 기준선 교차 검증 통과');

const structurePatches = {
  strata: [{ rows: [null, { cells: [null, '통합 접수'] }] }, 'rows.1.cells.1'],
  stairway: [{ feedback: { label: '검토 후 복귀' } }, 'feedback.label'],
  mirror: [{ axes: [null, { rightKey: '예약 증설' }] }, 'axes.1.rightKey'],
  blueprint: [{ users: [null, { afterValue: '30분' }] }, 'users.1.afterValue'],
  crossmatrix: [{ rows: [null, { cells: [null, null, 1] }] }, 'rows.1.cells.2'],
  radial: [{ rightNodes: [null, { badge: '[예정]' }] }, 'rightNodes.1.badge']
};
for (const { board, kind } of structureTemplates) {
  const [data, key] = structurePatches[kind];
  const path = kind + '.' + key;
  const patch = C.parseAiPatchInput(JSON.stringify({ patch: { data } }), board);
  assert.ok(patch.ok && patch.hasChanges, kind);
  assert.deepEqual(patch.fieldChanges.map(f => f.path), [path]);
  const expected = C.clone(board);
  C.setValueAtPath(expected, path, C.getValueAtPath(data, key));
  assert.deepEqual(patch.candidateBoard, expected, path);
  const copyPaths = new Set([...C.renderBoardSVG(board, { editing: true, asString: true })
    .matchAll(/data-field-path="([^"]+)"/g)].map(m => m[1]));
  function verifyLabels(value, path) {
    const label = C.formatFieldPathKorean(path, board);
    assert.ok(label && !/[A-Za-z.]/.test(label), path);
    if (typeof value === 'object') {
      for (const [key, nested] of Object.entries(value)) verifyLabels(nested, path + '.' + key);
    } else if (typeof value === 'string' && value && !path.endsWith('.tone')) {
      assert.ok(copyPaths.has(path), 'missing inline field ' + path);
    }
  }
  verifyLabels(board[kind], kind);
  assert.ok(C.auditTextBalance(board).ok, kind);
  const overlong = C.clone(board);
  const repeated = { strata: 'rows.0.cells.0', stairway: 'steps.1.detail', mirror: 'axes.2.rightText',
    blueprint: 'users.0.before', crossmatrix: 'rows.2.example', radial: 'leftNodes.1.title' }[kind];
  C.setValueAtPath(overlong, kind + '.' + repeated, '추가 검토 항목 '.repeat(9));
  assert.ok(C.auditTextBalance(overlong).issues.some(it => it.path === kind + '.' + repeated), kind);
  const grid = C.morphBoardEngine(board, 'grid').board;
  const reopened = C.extractIRFromPngBytes(C.injectIRIntoPngBytes(minimalPng, grid).bytes);
  assert.ok(reopened.ok, kind);
  for (const source of [grid, reopened.board]) {
    const restored = C.morphBoardEngine(source, kind).board;
    assert.deepEqual(restored[kind], board[kind], kind + ' projection');
  }
  const first = C.extractSemanticIR(processBoard).groups[0].title;
  for (const converted of [C.convertBoardKind(processBoard, kind), C.morphBoardEngine(processBoard, kind)]) {
    assert.ok(C.validBoard(converted.board), kind);
    assert.equal(C.extractSemanticIR(converted.board).groups[0].title, first);
  }
  const draft = C.parseOutlineToBoard('계획 수립\n시범 운영', { kind });
  assert.equal(C.extractSemanticIR(draft).groups[0].title, '계획 수립');
  for (const mm of [160, 75]) {
    const b = { ...board, mm };
    const output = C.serializeSVGForExport(b, null, { svgProfile: 'hwpx-lite', grayscale: true });
    const metrics = C.analyzePrintMetrics(b, output);
    assert.ok(metrics.minFontPt >= 9 && metrics.bwContrast.minRatio >= 3, kind);
    assert.deepEqual(findNonZeroRectRadii(output), []);
    assert.deepEqual(C.measureSceneLayout(C.bakeBoardToScene(b)).overflow, [], kind);
  }
}
const matrixHits = C.renderBoardSVG(template('crossmatrix'), { editing: true, asString: true });
assert.equal([...matrixHits.matchAll(/data-field-path="crossmatrix\.rows\.\d+\.cells\.\d+"/g)].length, 20);
const widerMatrix = C.clone(template('crossmatrix'));
widerMatrix.crossmatrix.columns.push({ label: '검토 기록' });
assert.equal(C.validBoard(widerMatrix), false);
widerMatrix.crossmatrix.rows.forEach(row => row.cells.push(1));
widerMatrix.crossmatrix.rows.pop();
assert.ok(C.validBoard(widerMatrix));
assert.match(asChart(widerMatrix), /검토 기록/);
widerMatrix.crossmatrix.rows[0].cells[0] = 3;
assert.equal(C.validBoard(widerMatrix), false);
const extendedSteps = C.clone(template('stairway'));
extendedSteps.stairway.strategies.push({ label: '적용 범위 확대' });
extendedSteps.stairway.levels.push({ label: '운영 점검' });
assert.ok(C.validBoard(extendedSteps));
assert.match(asChart(extendedSteps), /stroke-dasharray="5 4"/);
extendedSteps.stairway.feedback.enabled = false;
assert.doesNotMatch(asChart(extendedSteps), /stroke-dasharray="5 4"/);
extendedSteps.stairway.feedback.toIndex = extendedSteps.stairway.feedback.fromIndex;
assert.equal(C.validBoard(extendedSteps), false);
assert.match(asChart(template('radial')), /stroke-dasharray="4 3"/);
console.log('에디토리얼 구조 6종의 중첩 패치, 한글 라벨, 형태 전환과 원본 복원, 소형 인쇄와 자유배치 검증 통과');
