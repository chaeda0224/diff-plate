import { readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import './src/core/schema.js';
import './src/core/catalog.js';

const root = path.dirname(fileURLToPath(import.meta.url));
const files = [
  'src/core/schema.js', 'src/core/catalog.js', 'src/core/svg-import.js', 'src/core/ir-convert.js',
  'src/core/roundtrip.js', 'src/core/text-to-plate.js', 'src/core/print-reflow.js', 'src/core/svg-optimize.js',
  'src/core/master-tokens.js', 'src/core/zip-bundle.js', 'src/core/text-balance.js', 'src/core/ai-bridge.js',
  'src/core/icons.js', 'src/core/good-rag.js', 'src/core/editorial-engines.js', 'src/core/structure-engines.js', 'src/core/renderer.js', 'src/ui/styles.css', 'src/ui/storage.js', 'src/ui/app.js',
  'assets/diff-plate-wordmark.svg', 'assets/diff-plate-wordmark-dark.svg', 'assets/diff-plate-icon.svg',
  'vendor/icons/catalog.json', 'vendor/icons/NOTICE.txt', 'src/core/editorial-fonts.js', 'src/core/report-examples.json',
  'examples/pilot-layer-diagram.svg', 'examples/sample-did-editorial.svg'
];
const contents = [];
for (const name of files) {
  try { contents.push(await readFile(path.join(root, name), 'utf8')); }
  catch (error) { console.error(`필수 파일을 읽을 수 없습니다: ${name} (${error.code || error.message})`); process.exit(1); }
}
const [
  schema, catalogModule, svgImport, irConvert,
  roundtripModule, textToPlateModule, printReflowModule, svgOptimizeModule,
  masterTokensModule, zipBundleModule, textBalanceModule, aiBridgeModule,
  icons, goodRag, editorialEngines, structureEngines, renderer, styles, uiStorage, source,
  wordmarkLight, wordmarkDark, icon, iconCatalog, notices, editorialFonts, editorialExamples,
  pilotLayerSvg, didEditorialSvg
] = contents;
const quoteForScript = value => JSON.stringify(value).replace(/</g, '\\u003c');
const iconScript = icons + '\nDiffPlateCore.installIconCatalog(' +
  quoteForScript(JSON.parse(iconCatalog)) + ',' + quoteForScript(notices) + ');';
const fontWeights = [400, 500, 600, 700, 800];
const fontPayloads = await Promise.all(fontWeights.map(async weight => {
  const font = await readFile(path.join(root, 'vendor/fonts', 'freesentation-' + weight + '.woff2'));
  if (font.toString('ascii', 0, 4) !== 'wOF2') throw new Error('WOFF2 글꼴을 읽을 수 없습니다.');
  return [weight, font.toString('base64')];
}));
const fontScript = editorialFonts + '\nDiffPlateCore.installEditorialFonts(' +
  quoteForScript(Object.fromEntries(fontPayloads)) + ');';
const Core = globalThis.DiffPlateCore;
const examples = JSON.parse(editorialExamples);
const boards = examples.map(({ id, name, kind, height, nodes }) => ({
  ...Core.createEmptyBoard(kind, name), id, kicker: '보고서 예시', face: 'freesentation', palette: 'forest',
  scene: { ...Core.createScene(), height, nodes }
}));
const reportProject = Core.validateProject({
  version: 5, name: '보고서 편집 예시', activeBoardId: boards[0]?.id, boards
});
if (!reportProject || !Core.screenProject(reportProject).ok) throw new Error('보고서 편집 예시를 읽을 수 없습니다.');
const reportTemplates = examples.map(({ id, name, category, desc }, index) => ({
  id, name, category, desc, board: reportProject.boards[index]
}));
if (Core.hasPrivate(pilotLayerSvg)) throw new Error('합성 파일럿 레이어 SVG에 개인정보 형식 후보가 포함되어 있습니다.');
if (Core.hasPrivate(didEditorialSvg)) throw new Error('에디토리얼 DiD 레이어 SVG에 개인정보 형식 후보가 포함되어 있습니다.');
const reportScript = 'DiffPlateCore.REPORT_TEMPLATES = ' + quoteForScript(reportTemplates) + ';\n' +
  'DiffPlateCore.PILOT_LAYER_SVG = ' + quoteForScript(pilotLayerSvg) + ';\n' +
  'DiffPlateCore.DID_EDITORIAL_SVG = ' + quoteForScript(didEditorialSvg) + ';';
const placeholders = [
  ['<!-- __DIFF_PLATE_WORDMARK_LIGHT__ -->', wordmarkLight],
  ['<!-- __DIFF_PLATE_WORDMARK_DARK__ -->', wordmarkDark]
];
let app = source;
for (const [placeholder, wordmark] of placeholders) {
  if (!app.includes(placeholder)) { console.error('워드마크 삽입 위치를 찾을 수 없습니다.'); process.exit(1); }
  app = app.replace(placeholder, () => wordmark.replace(/\\/g, '\\\\').replace(/`/g, '\\`').replace(/\$\{/g, '\\${'));
}
const safeScript = value => value.replace(/<\/script/gi, '<\\/script');
const safeStyle = value => value.replace(/<\/style/gi, '<\\/style');
const favicon = 'data:image/svg+xml,' + encodeURIComponent(icon);
const html = `<!doctype html><html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>diff.plate</title><link rel="icon" type="image/svg+xml" href="${favicon}"><style>${safeStyle(styles)}</style></head><body><div id="diff-plate"></div><script>${safeScript(schema)}</script><script>${safeScript(catalogModule)}</script><script>${safeScript(svgImport)}</script><script>${safeScript(irConvert)}</script><script>${safeScript(roundtripModule)}</script><script>${safeScript(textToPlateModule)}</script><script>${safeScript(printReflowModule)}</script><script>${safeScript(svgOptimizeModule)}</script><script>${safeScript(masterTokensModule)}</script><script>${safeScript(zipBundleModule)}</script><script>${safeScript(textBalanceModule)}</script><script>${safeScript(aiBridgeModule)}</script><script>${safeScript(iconScript)}</script><script>${safeScript(fontScript)}</script><script>${safeScript(goodRag)}</script><script>${safeScript(editorialEngines)}</script><script>${safeScript(structureEngines)}</script><script>${safeScript(renderer)}</script><script>${safeScript(reportScript)}</script><script>${safeScript(uiStorage)}</script><script>${safeScript(app)}</script></body></html>`;
await writeFile(path.join(root, 'index.html'), html, 'utf8');
console.log('diff.plate 단일 HTML 번들을 만들었습니다.');
