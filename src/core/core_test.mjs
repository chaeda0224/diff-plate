import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readdirSync, readFileSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, '../..');
const assets = join(root, 'assets');
await import('./schema.js');
await import('./renderer.js');
const C = globalThis.DiffPlateCore;

const namespace = 'http://www.w3.org/2000/svg';
const svgAttributes = {
  svg: 'xmlns width height viewBox role aria-label',
  title: '',
  g: 'fill fill-rule transform',
  path: 'd fill fill-rule transform',
  rect: 'width height rx fill',
  circle: 'cx cy r fill'
};

// The assets use a small XML subset with one root and no references or entities.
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
console.log('브랜드 에셋 — SVG XML·뷰박스·색상·외부 URL 0건 통과');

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

for (const directory of [assets, here, join(root, 'src/ui')]) checkPublicFiles(directory);
assert.equal(C.hasPrivate('x' + String.fromCharCode(64) + 'example.test'), true);
assert.equal(C.hasPrivate(Array(7).fill('8').join('-')), true);
console.log('공개 검사 — 에셋과 코어·UI 소스의 문법 통과, 개인정보 형식 후보 0건');

const project = C.validateProject(C.INITIAL_PROJECT);
assert.ok(project);
assert.notEqual(project, C.INITIAL_PROJECT);
assert.deepEqual(C.screenProject(project), { ok: true, hits: [] });
assert.equal(C.hasPrivate(JSON.stringify(project)), false);
assert.deepEqual(C.BOARD_KINDS, {
  process: '절차도(1줄/2줄)', matrix: '2×2 매트릭스·SWOT', compare: '전후 비교·매핑', cycle: '순환·허브 방사',
  hierarchy: '위계·피라미드', hybrid: '도식+표 결합', kpi: '고도화·성과판', bento: '벤토 그리드'
});
assert.equal(project.name, 'diff.plate 도식 예시');
assert.equal(project.activeBoardId, 'b1');
assert.deepEqual(project.boards.map(board => board.kind), ['process', 'matrix', 'compare', 'cycle', 'hybrid']);
assert.equal(C.PALETTES.cobalt.primary, '#002F8D');
assert.equal(C.PALETTES.cobalt.border, '#9fb5d6');
const [processBoard, matrixBoard, compareBoard, cycleBoard, hybridBoard] = project.boards;
assert.equal(processBoard.process.cols, 3);
assert.equal(processBoard.process.steps.length, 6);
assert.equal(processBoard.process.pillars.length, 4);
assert.deepEqual(processBoard.process.feedback, { enabled: true, fromIndex: 5, toIndex: 0, label: '결과 환류 · 차기 계획 반영' });
assert.equal(hybridBoard.hybrid.diagramNodes.length, 3);
assert.deepEqual(C.DIAGRAM_TEMPLATES.map(({ id, board }) => [id, board.kind]), [
  ['tpl-process-6', 'process'], ['tpl-process-4', 'process'], ['tpl-matrix-swot', 'matrix'],
  ['tpl-matrix-priority', 'matrix'], ['tpl-compare-as-is', 'compare'], ['tpl-compare-mapping', 'compare'],
  ['tpl-cycle-pdca', 'cycle'], ['tpl-cycle-hub', 'cycle'], ['tpl-hierarchy-pyramid', 'hierarchy'],
  ['tpl-hierarchy-tree', 'hierarchy'], ['tpl-hybrid-side', 'hybrid'], ['tpl-kpi-board', 'kpi'],
  ['tpl-bento-editorial', 'bento']
]);
assert.equal(C.hasPrivate(JSON.stringify(C.DIAGRAM_TEMPLATES)), false);
assert.doesNotMatch(JSON.stringify(C.DIAGRAM_TEMPLATES), /\[확인필요\]/);
const template = id => C.DIAGRAM_TEMPLATES.find(entry => entry.id === 'tpl-' + id).board;
assert.equal(template('process-6').process.feedback.enabled, true);
assert.equal(template('process-6').process.cols, 3);
assert.equal(template('process-4').process.cols, 4);
assert.deepEqual(template('matrix-swot').matrix.quadrants.map(item => item.code), ['S', 'W', 'O', 'T']);
assert.equal(template('matrix-priority').matrix.showAxes, true);
assert.equal(template('compare-as-is').compare.layout, 'rows');
assert.equal(template('compare-mapping').compare.layout, 'rows');
assert.equal(template('cycle-pdca').cycle.mode, 'cycle');
assert.equal(template('cycle-pdca').cycle.nodes.length, 4);
assert.equal(template('cycle-hub').cycle.mode, 'hub');
assert.equal(template('hierarchy-pyramid').hierarchy.direction, 'pyramid');
assert.equal(template('hierarchy-pyramid').hierarchy.nodes.length, 5);
assert.equal(template('hybrid-side').hybrid.arrangement, 'side');
assert.equal(template('kpi-board').kpi.kpis.length, 4);
assert.equal(template('bento-editorial').bento.skin, 'editorial');
const structure = template('hierarchy-tree');
assert.equal(structure.hierarchy.direction, 'down');
assert.ok(structure.hierarchy.edges.some(edge => edge.dash === 'dash'));

const bento = C.createEmptyBoard('bento', '업무 분류');
assert.equal(bento.palette, 'cobalt');
assert.equal(bento.scaleMode, 'normal');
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
const addedKinds = ['matrix', 'compare', 'cycle'];
for (const kind of Object.keys(C.BOARD_KINDS)) {
  const empty = C.createEmptyBoard(kind);
  assert.deepEqual(normalizeBoard(empty).boards[0], empty);
  for (const key of Object.keys(C.BOARD_KINDS)) assert.ok(Object.hasOwn(empty, key), key);
  assert.deepEqual(C.analyzePrintMetrics(empty).warnings, [], kind);
}
for (const { id, name, category, desc, board } of C.DIAGRAM_TEMPLATES) {
  assert.ok(id && name && category && desc);
  assert.deepEqual(normalizeBoard(board).boards[0], board);
  assert.ok(C.screenProject({ boards: [board] }).ok, id);
}
const legacyProjectBoard = C.clone(processBoard);
legacyProjectBoard.mailBase = C.clone(legacyProjectBoard);
for (const key of [...addedKinds, 'scaleMode']) {
  delete legacyProjectBoard[key];
  delete legacyProjectBoard.mailBase[key];
}
const normalizedLegacy = normalizeBoard(legacyProjectBoard).boards[0];
assert.deepEqual({ ...normalizedLegacy, mailBase: null }, processBoard);
assert.deepEqual(normalizedLegacy.mailBase, C.withoutMail(processBoard));
assert.deepEqual(C.withoutMail(legacyProjectBoard), C.withoutMail(processBoard));
assert.deepEqual(C.diffBoards(legacyProjectBoard, processBoard), []);
assert.deepEqual(C.diffBoards(legacyProjectBoard, normalizedLegacy), []);
for (const key of addedKinds) {
  const missing = C.createEmptyBoard(key);
  delete missing[key];
  assert.equal(normalizeBoard(missing), null);
  assert.equal(normalizeBoard({ ...processBoard, [key]: {} }), null);
  assert.equal(normalizeBoard({ ...processBoard, mailBase: { ...legacyProjectBoard.mailBase, [key]: null } }), null);
}
assert.equal(normalizeBoard({ ...legacyProjectBoard, scaleMode: 'invalid' }), null);
assert.equal(normalizeBoard({ ...legacyProjectBoard, mailBase: { ...processBoard, scaleMode: null } }), null);
assert.equal(normalizeBoard({ ...processBoard, mm: 90, scaleMode: 'compact' }).boards[0].scaleMode, 'compact');
const cardBoard = C.createEmptyBoard('process', '카드 인쇄 예시');
assert.equal(cardBoard.cardPadding, 'balanced');
assert.equal(cardBoard.cardLeading, 'tight');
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
assert.match(C.renderBoardSVG(cardBoard, { asString: true }), /data-scene-overflow="1"/u);
assert.throws(() => C.serializeSVGForExport(cardBoard), /카드 안전여백/u);
console.log('프로젝트 — 엔진 8종, 초기 보드 5개, 템플릿 13개, 기존 v5 데이터 호환 통과');

const editorialBoard = C.createEmptyBoard('process', '조판 예시');
editorialBoard.scene = C.createScene();
editorialBoard.scene.nodes = [
  C.createSceneNode({
    id: 'caption', x: 20, y: 40, w: 200, h: 70, title: '절차 안내\n문구 확인', titleSize: 17,
    graphic: { ...C.createGraphic('text'), fontWeight: 800, baseline: 21, lineHeight: 24, fill: '#162f36' }
  }),
  C.createSceneNode({
    id: 'mark', x: 250, y: 45, w: 24, h: 24,
    graphic: { ...C.createGraphic('ellipse'), fill: '#edf3ed' }
  }),
  C.createSceneNode({
    id: 'divider', x: 20, y: 125, w: 300, h: 4,
    graphic: { ...C.createGraphic('line'), strokeWidth: 1.25, stroke: '#176255' }
  })
];
editorialBoard.scene.edges = [{
  id: 'connector', from: 'caption', to: 'mark', fromPort: 'e', toPort: 'w', style: 'solid',
  weight: 1.25, head: 5, gap: 2, color: '#176255', halo: false
}];
const reopenedEditorial = normalizeBoard(C.clone(editorialBoard)).boards[0];
assert.deepEqual(reopenedEditorial.scene.nodes, editorialBoard.scene.nodes);
assert.equal(reopenedEditorial.scene.edges[0].halo, false);
assert.equal(reopenedEditorial.scene.edges[0].weight, 1.25);
assert.equal(C.measureSceneLayout(reopenedEditorial).overflow.length, 0);
const editorialSvg = C.serializeSVGForExport(reopenedEditorial);
assert.match(editorialSvg, /<ellipse[^>]*fill="#edf3ed"/);
assert.match(editorialSvg, /<text[^>]*y="61"[^>]*>절차 안내<\/text>/u);
assert.match(editorialSvg, /<text[^>]*y="85"[^>]*>문구 확인<\/text>/u);
assert.match(editorialSvg, /stroke-width="1.25"/);
assert.match(C.renderBoardSVG(reopenedEditorial, { asString: true, editing: true }),
  /data-path="scene\.nodes\.0\.title"/);
reopenedEditorial.scene.nodes[0].h = 35;
assert.equal(C.measureSceneLayout(reopenedEditorial).overflow.length, 1);
assert.throws(() => C.serializeSVGForExport(reopenedEditorial));
reopenedEditorial.scene.nodes[2].graphic.end = [2, 0];
assert.equal(normalizeBoard(reopenedEditorial), null);

const fixtures = [
  ...project.boards.map(board => ({ id: board.id, board })),
  ...C.DIAGRAM_TEMPLATES,
  { id: 'bento-with-check', board: bento }
];

function checkEditingAndPaper(board, svg, id) {
  const hits = [...svg.matchAll(/<g data-hit="1" ([^>]+)>/g)];
  assert.match(svg, /^<svg xmlns="[^"]+"[^>]+viewBox="0,0,600,(\d+)"[^>]*><rect x="0" y="0" width="600" height="\1" fill="#ffffff"\/>/);
  assert.ok(hits.length >= 8, id);
  for (const [, attrs] of hits) {
    const [, path] = attrs.match(/\bdata-path="([^"]+)"/) || [];
    const [, mode] = attrs.match(/\bdata-edit-mode="(text|lines)"/) || [];
    assert.ok(path && mode && /data-item-id="[^"]+"/.test(attrs) && /data-item-kind="[^"]+"/.test(attrs));
    assert.notEqual(C.getValueAtPath(board, path), undefined);
    assert.equal(Array.isArray(C.getValueAtPath(board, path)), mode === 'lines');
  }
  for (const [tag] of svg.matchAll(/<text\b[^>]+>/g)) assert.match(tag, /\bfont-size="\d+"/);
  for (const [tag] of svg.matchAll(/<(?:path|line|rect)\b[^>]+>/g)) {
    if (/\bstroke="(?!none")[^"]+"/.test(tag)) assert.match(tag, /\bstroke-width="[\d.]+"/);
  }
  assert.equal(C.hasPrivate(svg), false, id);
}

const closeTo = (actual, expected) => assert.ok(Math.abs(actual - expected) < .025, actual + ' ≈ ' + expected);
const dartPoints = svg => [...svg.matchAll(/<polygon points="([^"]+)" fill="([^"]+)"\/>/g)].map(([, points, fill]) => {
  const [x, y, ax, ay, nx, ny, bx, by] = points.split(',').map(Number);
  return { coordinates: [x, y, ax, ay, nx, ny, bx, by], fill };
});
function checkDarts(svg, size, stroke, color, id) {
  const heads = dartPoints(svg);
  assert.ok(heads.some(head => head.fill === color), id);
  assert.ok(svg.includes('stroke="' + color + '" fill="none" stroke-width="' + stroke + '"'), id);
  assert.equal((svg.match(/<polygon\b/g) || []).length, heads.length, id);
  for (const { coordinates: [x, y, ax, ay, nx, ny, bx, by] } of heads) {
    closeTo(Math.hypot(x - (ax + bx) / 2, y - (ay + by) / 2), size);
    closeTo(Math.hypot(ax - bx, ay - by), 1.2 * size);
    closeTo(Math.hypot(x - nx, y - ny), .84 * size);
  }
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
    assert.equal(metrics.tier, tier);
    assert.ok(metrics.minFontPt >= (compact ? 7.5 : 12) && metrics.minStrokePt >= .5, id + ' ' + mm);
    assert.deepEqual(metrics.warnings, [], id + ' ' + mm);
    if (['process', 'matrix', 'compare', 'cycle', 'hierarchy'].includes(board.kind)) {
      const palette = C.PALETTES[board.palette];
      checkDarts(svg, compact ? 12 : 10.5, compact ? 3.2 : 2.6,
        board.kind === 'hierarchy' ? palette.secondary : palette.primary, id);
    }
    const { boardA, boardB } = C.getVariantComparison(preset);
    for (const variant of [boardA, boardB]) {
      assert.equal(variant.id, board.id);
      assert.equal(variant.scaleMode, scaleMode);
      assert.deepEqual(C.analyzePrintMetrics(variant).warnings, [], id);
    }
    assert.notEqual(C.renderBoardSVG(boardA), C.renderBoardSVG(boardB), id);
  }

  const exported = C.serializeSVGForExport({ ...board, mm: 90, scaleMode: 'compact', showChecks: false });
  assert.match(exported, /^<\?xml version="1\.0" encoding="UTF-8"\?>\n<svg width="90mm" height="\d+\.\d{3}mm"/);
  assert.match(exported, /<svg[^>]+><rect[^>]*fill="#ffffff"/);
  assert.doesNotMatch(exported, /data-hit=|data-draggable=|check-overlay|\[확인필요\]/);
  assert.equal(C.hasPrivate(exported), false);
}

for (const [mm, tier] of [[95, 'mini'], [96, 'medium'], [130, 'medium'], [131, 'full']]) {
  assert.equal(C.analyzePrintMetrics({ ...processBoard, mm }).tier, tier);
}
const metricSvg = (width, font, stroke) => '<svg viewBox="0,0,' + width + ',100">' +
  '<text font-size="' + font + '">도식</text><line stroke="black" stroke-width="' + stroke + '"/></svg>';
const warnings = (mm, width, font, stroke) =>
  C.analyzePrintMetrics({ ...processBoard, mm }, metricSvg(width, font, stroke)).warnings;
assert.deepEqual(warnings(127, 360, 7.5, .5), []);
assert.deepEqual(warnings(127, 360, 7.49, .49), [
  '초소형 축소 시 가독성 위험 — 축소 고가독성 모드를 켜거나 항목을 줄여 주세요', '최소 선이 0.5 pt 미만입니다'
]);
assert.match(warnings(254, 720, 9.99, .5)[0], /10 pt 미만/);
assert.deepEqual(warnings(254, 720, 10, .5), ['최소 글자가 12 pt 미만입니다.']);
assert.deepEqual(warnings(254, 720, 12, .5), []);
console.log('렌더러 — 엔진 8종과 템플릿 13개, 75, 90, 120, 160 mm 인쇄·편집·SVG 출력 통과');

const feedback = C.clone(processBoard);
Object.assign(feedback.process.feedback, { enabled: true, fromIndex: 5, label: '재검토' });
assert.match(C.renderBoardSVG({ ...feedback, scaleMode: 'compact' }), /<path d="[^"]+ Q[^"]+"[^>]+stroke-width="3\.2"[^>]+stroke-dasharray="8 5"/);
for (const cols of [2, 3, 4, 6]) {
  const board = { ...feedback, mm: 90, scaleMode: 'compact', process: { ...feedback.process, cols } };
  assert.deepEqual(C.analyzePrintMetrics(board).warnings, []);
}
const direction = ({ coordinates: [x, y, , , nx, ny] }) => [Math.sign(x - nx), Math.sign(y - ny)];
const p = C.PALETTES.cobalt;
const processDarts = dartPoints(C.renderBoardSVG(processBoard));
assert.deepEqual(processDarts.filter(dart => dart.fill === p.primary).map(direction), [
  [1, 0], [1, 0], [0, 1], [1, 0], [1, 0]
]);
assert.deepEqual(processDarts.filter(dart => dart.fill === p.accent).map(direction), [[0, 1]]);
const matrixDarts = dartPoints(C.renderBoardSVG(template('matrix-priority')));
assert.deepEqual(matrixDarts.map(direction), [[0, -1], [1, 0], [0, 1]]);
assert.deepEqual(dartPoints(C.renderBoardSVG(cycleBoard)).map(direction), [[1, 0], [0, 1], [-1, 0], [0, -1]]);
const oddCycle = C.clone(cycleBoard);
oddCycle.cycle.nodes.pop();
assert.deepEqual(dartPoints(C.renderBoardSVG(oddCycle)).map(direction), [[1, 0], [0, 1], [1, 0]]);
for (const [arrowDir, expected] of [['out', [-1, -1, -1, 1, 1, 1]], ['in', [1, 1, 1, -1, -1, -1]],
  ['both', [1, -1, 1, -1, 1, -1, -1, 1, -1, 1, -1, 1]]]) {
  const board = C.clone(template('cycle-hub'));
  board.cycle.arrowDir = arrowDir;
  const svg = C.renderBoardSVG(board, { editing: true });
  assert.deepEqual(dartPoints(svg).map(dart => direction(dart)[1]), expected);
  assert.match(svg, /data-path="cycle\.centerTitle"/);
  assert.match(svg, /data-path="cycle\.centerSub"/);
}
for (const [scaleMode, size] of [['normal', 10.5], ['compact', 12]]) {
  const svg = C.renderBoardSVG({ ...compareBoard, scaleMode });
  const shaft = svg.match(/<path d="M([\d.]+),([\d.]+) L([\d.]+),([\d.]+)" stroke="#002F8D"[^>]*\/>/);
  assert.ok(shaft);
  const [tipX, tipY] = dartPoints(svg)[0].coordinates;
  closeTo(tipY, Number(shaft[4]));
  closeTo(tipX - Number(shaft[3]), size * .68);
  assert.equal(tipX - Number(shaft[1]), 32);
}
const wideCompare = C.clone(compareBoard);
wideCompare.compare.pairs[0].leftDesc = '기록을 한 곳에 모아 일정과 요청을 확인하고, 진행 상태를 요약하여 공유합니다.';
wideCompare.compare.pairs[0].rightDesc = '진척 공유';
const compareVariants = C.getVariantComparison(wideCompare);
for (const board of [compareVariants.boardA, compareVariants.boardB]) {
  const svg = C.renderBoardSVG(board, { editing: true });
  assert.match(svg, /data-path="compare\.pairs\.0\.leftDesc"[^>]*><rect[^>]*\/><text[^>]*>[^<]+<\/text><text/);
  checkEditingAndPaper(board, svg, board.compare.layout);
}

const selectedPath = 'hierarchy.nodes.0.label';
const positioned = C.clone(structure);
const beforePosition = C.renderBoardSVG(positioned, { editing: true, asString: true });
positioned.hierarchy.nodes[0].offset.down = [18, 12];
const afterPosition = C.renderBoardSVG(positioned, { editing: true, selectedPath, asString: true });
assert.notEqual(beforePosition, afterPosition);
assert.match(afterPosition, /data-path="hierarchy\.nodes\.0\.label"[^>]*><rect[^>]+stroke-width="2"/);
for (const direction of ['right', 'down', 'pyramid']) {
  positioned.hierarchy.direction = direction;
  const svg = C.renderBoardSVG(positioned, { editing: true });
  assert.equal(svg.includes('data-draggable="1"'), direction !== 'pyramid');
}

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
      node('n1', null, '업무 전달'), node('n2', 'n1', '계획', { tone: 'blue', monoMode: 'custom', monoText: 'A' }),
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
for (const [layout, skin] of [['right', 'cards'], ['down', 'cards'], ['bento', 'cards'], ['bento', 'editorial']]) {
  const original = legacyFixture(layout, skin);
  assert.ok(C.isV4Drawing(original));
  const imported = C.importV4Drawing(original);
  assert.equal(imported.kind, layout === 'bento' ? 'bento' : 'hierarchy');
  assert.equal(imported.scaleMode, 'normal');
  const normalized = normalizeBoard({ ...imported, scaleMode: 'compact' }).boards[0];
  assert.deepEqual(C.exportBoardToV4(normalized), original);
  assert.equal(C.importV4Drawing(C.exportBoardToV4(normalized)).scaleMode, 'normal');
}
for (const version of [1, 2, 3]) {
  const drawing = legacyFixture('down', 'cards');
  drawing.version = version;
  if (version === 1) drawing.edges = drawing.edges.map(({ from, to, label }) => ({ from, to, label }));
  const board = C.importV4Drawing(drawing);
  assert.ok(board && board.process.steps.length);
  assert.equal(board.scaleMode, 'normal');
  assert.ok(C.isV4Drawing(C.exportBoardToV4(board)));
}
for (const { id, board } of fixtures) {
  const v4 = C.exportBoardToV4(board);
  assert.ok(C.isV4Drawing(v4), id);
  assert.equal(C.hasPrivate(JSON.stringify(v4)), false, id);
  for (const version of [1, 2, 3, 4]) {
    const drawing = C.clone(v4);
    drawing.version = version;
    if (version <= 2 && drawing.layout === 'bento') drawing.layout = 'down';
    if (version === 1) drawing.edges = drawing.edges.map(({ from, to, label }) => ({ from, to, label }));
    const imported = C.importV4Drawing(drawing);
    assert.ok(imported && normalizeBoard(imported), id + ' v' + version);
    const reexported = C.exportBoardToV4(imported);
    assert.deepEqual(C.exportBoardToV4(C.importV4Drawing(reexported)), reexported, id + ' v' + version);
    if (version === 4) assert.deepEqual(reexported, v4, id);
  }
}
assert.equal(C.exportBoardToV4(compareBoard).edges.length, compareBoard.compare.pairs.length);
assert.equal(C.exportBoardToV4(cycleBoard).edges.length, cycleBoard.cycle.nodes.length);
assert.ok(C.exportBoardToV4(matrixBoard).nodes.some(node => node.label.startsWith('S 강점')));
console.log('이전 형식 — 엔진 8종과 템플릿 13개의 v1~v4 가져오기 및 v4 재내보내기 통과');

const outlined = C.parseOutlineToBoard(
  '요청 -> 검토 → 승인\n| 구분 | 실적 | 판정 |\n| --- | ---: | :---: |\n| 보고서 | 3건 | 완료 |',
  { kind: 'hybrid', title: '관계 및 실적' }
);
assert.deepEqual(outlined.hybrid.diagramNodes.map(node => node.title), ['요청', '검토', '승인']);
assert.deepEqual(outlined.hybrid.columns.map(column => column.align), ['left', 'right', 'center']);
assert.deepEqual(outlined.hybrid.rows[0].cells, ['보고서', '3건', '완료']);
const singleColumn = C.parseOutlineToBoard('| 구분 |\n| --- |\n| 원고 |', { kind: 'hybrid' });
assert.deepEqual(singleColumn.hybrid.rows[0].cells, ['원고']);
const hierarchy = C.parseOutlineToBoard('1. 사업 추진\n\t01 준비\n    검토\n        확인\n\t02 점검', { kind: 'hierarchy' });
assert.deepEqual(hierarchy.hierarchy.nodes.map(node => node.parent), [null, 'n1', 'n1', 'n3', 'n1']);
const workflow = C.parseOutlineToBoard('01 접수 -> 2. 실행 → 검토\n  확인', {
  kind: 'process', baseBoard: { ...processBoard, scaleMode: 'compact' }
});
assert.equal(workflow.id, processBoard.id);
assert.equal(workflow.scaleMode, 'compact');
assert.deepEqual(workflow.process.steps.map(step => step.code), ['01', '02', '03']);
assert.deepEqual(workflow.process.steps.at(-1).items, ['확인']);
const bentoOutline = C.parseOutlineToBoard('준비\n  일정 확인\n    기한 정리\n실행\n  업무 분담', { kind: 'bento' });
assert.deepEqual(bentoOutline.bento.groups[0].items[0], {
  id: 'i1', text: '일정 확인', sub: '기한 정리', status: 'normal'
});
const kpiOutline = C.parseOutlineToBoard('주요 성과\n  완료율\n보완 지표\n  처리 기간', { kind: 'kpi' });
assert.deepEqual(kpiOutline.kpi.pillars.map(({ title, sub }) => [title, sub]), [['주요 성과', '완료율'], ['보완 지표', '처리 기간']]);
const matrixOutline = C.parseOutlineToBoard('S 강점\n  업무 경험\nW. 약점\n  인력 부족\n[O] 기회\n  수요 확대\nT: 위협\n  비용 증가', { kind: 'matrix' });
assert.deepEqual(matrixOutline.matrix.quadrants.map(({ code, title, items }) => [code, title, items]), [
  ['S', '강점', ['업무 경험']], ['W', '약점', ['인력 부족']], ['O', '기회', ['수요 확대']], ['T', '위협', ['비용 증가']]
]);
const cycleOutline = C.parseOutlineToBoard('P 계획 -> D 실행 → C 점검 → A 개선\n  다음 계획에 반영', { kind: 'cycle' });
assert.deepEqual(cycleOutline.cycle.nodes.map(({ code, title }) => [code, title]), [['P', '계획'], ['D', '실행'], ['C', '점검'], ['A', '개선']]);
assert.equal(cycleOutline.cycle.nodes.at(-1).desc, '다음 계획에 반영');
const compareArrows = C.parseOutlineToBoard(
  '개별 접수 -> 통합 접수\n  채널 분산 → 단일 창구\n  우측: 처리 기준 마련\n수기 집계 → 공동 집계\n  왼쪽: 자료 분산\n  진척 공유',
  { kind: 'compare' }
);
assert.deepEqual(compareArrows.compare.pairs.map(({ leftTitle, leftDesc, rightTitle, rightDesc }) =>
  [leftTitle, leftDesc, rightTitle, rightDesc]), [
  ['개별 접수', '채널 분산', '통합 접수', '단일 창구\n처리 기준 마련'],
  ['수기 집계', '자료 분산', '공동 집계', '진척 공유']
]);
const compareTable = C.parseOutlineToBoard(
  '| 구분 | 기존 | 개선 | 비고 |\n| --- | --- | --- | --- |\n| 접수 | 개별 등록 | 통합 등록 | 우선 |',
  { kind: 'compare' }
);
assert.deepEqual(compareTable.compare.pairs[0], {
  id: 'p1', category: '접수', badge: '우선', leftTitle: '개별 등록', leftDesc: '', rightTitle: '통합 등록', rightDesc: '', status: 'normal'
});
assert.deepEqual([compareTable.compare.leftHeader, compareTable.compare.rightHeader], ['기존', '개선']);
const compareTwo = C.parseOutlineToBoard('| 기존 | 개선 |\n| --- | --- |\n| 개별 조사 | 공동 조사 |', { kind: 'compare' });
assert.deepEqual(compareTwo.compare.pairs.map(({ leftTitle, rightTitle }) => [leftTitle, rightTitle]), [['개별 조사', '공동 조사']]);
for (const board of [outlined, hierarchy, workflow, bentoOutline, kpiOutline, matrixOutline, cycleOutline, compareArrows, compareTable, compareTwo]) {
  assert.ok(normalizeBoard(board), board.kind);
}
for (const [before, listPath, settingsPath, value, label] of [
  [matrixBoard, 'matrix.quadrants.0.title', 'matrix.xAxis', '과제 범위', '매트릭스 구획'],
  [compareBoard, 'compare.pairs.0.leftTitle', 'compare.leftHeader', '변경 전', '비교 항목'],
  [cycleBoard, 'cycle.nodes.0.title', 'cycle.centerTitle', '중점 과제', '순환 항목']
]) {
  const revised = C.clone(before);
  assert.ok(C.setValueAtPath(revised, listPath, '업무 변경'));
  assert.ok(C.setValueAtPath(revised, settingsPath, value));
  const changes = C.diffBoards(before, revised);
  assert.ok(changes.some(change => change.startsWith(label)));
  assert.ok(changes.some(change => change.includes('구획 제목')));
}

const revised = C.clone(bento);
revised.mailBase = C.clone(revised);
revised.revision++;
revised.title = '편집 시안';
revised.scaleMode = 'compact';
assert.ok(C.setValueAtPath(revised, 'bento.groups.0.title', '단계별 업무'));
assert.equal(C.getValueAtPath(revised, 'bento.groups.0.title'), '단계별 업무');
assert.equal(C.setValueAtPath(revised, '__proto__.kind', 'bento'), false);
assert.equal(C.setValueAtPath(revised, 'bento.groups.length', 0), false);
const changes = C.diffBoards(revised.mailBase, revised);
for (const phrase of ['그림 제목', '카드 묶음', '축소 고가독성']) {
  assert.ok(changes.some(change => change.includes(phrase)));
}
const mail = C.buildRevisionMail(revised);
assert.match(mail.subject, /^\[2차 수정 시안\]/);
assert.deepEqual(mail.changes, changes);
assert.ok(changes.every(change => mail.body.includes(change)));
assert.equal(C.hasPrivate(mail.body), false);
assert.ok(normalizeBoard(revised));
console.log('개요·변경 요약 — 들여쓰기·번호·화살표·표·경로 편집·회신 초안 통과');
