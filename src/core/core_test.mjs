import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readdirSync, readFileSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, '../..');
const assets = join(root, 'assets');
const files = ['schema.js', 'renderer.js', 'core_test.mjs'];
for (const file of files) execFileSync(process.execPath, ['--check', join(here, file)]);
await import('./schema.js');
await import('./renderer.js');
const C = globalThis.DiffStudioCore;
console.log('문법 검사 — 3개 파일 통과');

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
console.log('공개 보안 검사 — 에셋과 소스 전체에서 개인정보 형식 후보 0건');

const project = C.validateProject(C.INITIAL_PROJECT);
assert.ok(project);
assert.notEqual(project, C.INITIAL_PROJECT);
assert.deepEqual(C.screenProject(project), { ok: true, hits: [] });
assert.equal(C.hasPrivate(JSON.stringify(project)), false);
assert.deepEqual(project.boards.map(({ title, kind, palette, scaleMode }) => [title, kind, palette, scaleMode]), [
  ['연간 사업 추진 절차', 'process', 'cobalt', 'normal'],
  ['핵심 성과 지표판', 'kpi', 'cobalt', 'normal'],
  ['도식·실적표 결합 예시', 'hybrid', 'navy', 'normal'],
  ['부서·업무 위계 체계', 'hierarchy', 'forest', 'normal']
]);
assert.equal(C.PALETTES.cobalt.primary, '#002F8D');
const [processBoard, kpiBoard, hybridBoard, structure] = project.boards;
assert.equal(processBoard.process.cols, 3);
assert.equal(processBoard.process.steps.length, 6);
assert.equal(processBoard.process.pillars.length, 4);
assert.equal(kpiBoard.kpi.kpis.length, 4);
assert.equal(hybridBoard.hybrid.diagramNodes.length, 3);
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
const legacyProjectBoard = C.clone(processBoard);
legacyProjectBoard.mailBase = C.clone(legacyProjectBoard);
delete legacyProjectBoard.scaleMode;
delete legacyProjectBoard.mailBase.scaleMode;
assert.equal(normalizeBoard(legacyProjectBoard).boards[0].scaleMode, 'normal');
assert.equal(normalizeBoard(legacyProjectBoard).boards[0].mailBase.scaleMode, 'normal');
assert.deepEqual(C.diffBoards(legacyProjectBoard, processBoard), []);
assert.equal(normalizeBoard({ ...legacyProjectBoard, scaleMode: 'invalid' }), null);
assert.equal(normalizeBoard({ ...legacyProjectBoard, mailBase: { ...processBoard, scaleMode: null } }), null);
assert.equal(normalizeBoard({ ...processBoard, mm: 90, scaleMode: 'compact' }).boards[0].scaleMode, 'compact');
console.log('초기 프로젝트 — 범용 보드 4종과 가독성 모드 정규화 통과');

const boards = [...project.boards, bento];
for (const board of boards) {
  const svg = C.renderBoardSVG(board, { asString: true, editing: true });
  const hits = [...svg.matchAll(/<g data-hit="1" ([^>]+)>/g)];
  assert.match(svg, /^<svg xmlns="[^"]+"[^>]+viewBox="0,0,600,\d+"[\s\S]+<\/svg>$/);
  assert.ok(hits.length >= 8, '편집 대상이 부족합니다. ' + board.kind);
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
  const normal = C.analyzePrintMetrics(board, svg);
  assert.equal(normal.tier, 'full');
  assert.ok(normal.minFontPt >= 12 && normal.minStrokePt >= .5);
  assert.deepEqual(normal.warnings, []);

  for (const [mm, tier] of [[75, 'mini'], [90, 'mini'], [120, 'medium']]) {
    const compact = { ...board, mm, scaleMode: 'compact' };
    const compactSvg = C.renderBoardSVG(compact, { editing: true, asString: true });
    const compactMetrics = C.analyzePrintMetrics(compact, compactSvg);
    assert.equal(compactMetrics.tier, tier);
    assert.ok(compactMetrics.minFontPt >= 7.5 && compactMetrics.minStrokePt >= .5, board.kind);
    assert.deepEqual(compactMetrics.warnings, []);
    assert.equal(C.hasPrivate(compactSvg), false);
    if (mm === 90) {
      const pt = mm * 72 / (25.4 * 600);
      assert.equal(compactMetrics.minFontPt, 20 * pt);
      assert.equal(compactMetrics.minStrokePt, 2.2 * pt);
      assert.match(compactSvg, /font-size="23"/);
      assert.match(compactSvg, /<line x1="16"/);
      console.log(board.kind + ' — 90 mm, 글자 ' + compactMetrics.minFontPt.toFixed(2) +
        ' pt, 선 ' + compactMetrics.minStrokePt.toFixed(2) + ' pt, 경고 0건');
    }
    const { boardA, boardB } = C.getVariantComparison(compact);
    for (const variant of [boardA, boardB]) {
      assert.equal(variant.id, board.id);
      assert.equal(variant.scaleMode, 'compact');
      assert.deepEqual(C.analyzePrintMetrics(variant).warnings, []);
    }
  }
  const variants = C.getVariantComparison(board);
  assert.notEqual(C.renderBoardSVG(variants.boardA), C.renderBoardSVG(variants.boardB));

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
console.log('렌더러 — 5종 × 75, 90, 120 mm, 인쇄 구간 경계·경고·편집·SVG 출력 통과');

const feedback = C.clone(processBoard);
Object.assign(feedback.process.feedback, { enabled: true, fromIndex: 5, label: '재검토' });
assert.match(C.renderBoardSVG({ ...feedback, scaleMode: 'compact' }), /<path d="[^"]+ Q[^"]+"[^>]+stroke-width="2\.2"[^>]+stroke-dasharray="6 4"/);
for (const cols of [2, 3, 4, 6]) {
  const board = { ...feedback, mm: 90, scaleMode: 'compact', process: { ...feedback.process, cols } };
  assert.deepEqual(C.analyzePrintMetrics(board).warnings, []);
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
for (const board of boards) {
  const v4 = C.exportBoardToV4(board);
  assert.ok(C.isV4Drawing(v4));
  assert.equal(C.hasPrivate(JSON.stringify(v4)), false);
}
console.log('v4 왕복 — 범용 원본 4개와 5종 보드 내보내기, v1~v3 가져오기 통과');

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
