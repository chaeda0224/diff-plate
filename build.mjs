import { readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const root = path.dirname(fileURLToPath(import.meta.url));
const files = [
  'src/core/schema.js', 'src/core/icons.js', 'src/core/renderer.js', 'src/ui/styles.css', 'src/ui/app.js',
  'assets/diff-plate-wordmark.svg', 'assets/diff-plate-wordmark-dark.svg', 'assets/diff-plate-icon.svg',
  'vendor/icons/catalog.json', 'vendor/icons/NOTICE.txt', 'src/core/editorial-fonts.js'
];
const contents = [];
for (const name of files) {
  try { contents.push(await readFile(path.join(root, name), 'utf8')); }
  catch (error) { console.error(`필수 파일을 읽을 수 없습니다: ${name} (${error.code || error.message})`); process.exit(1); }
}
const [schema, icons, renderer, styles, source, wordmarkLight, wordmarkDark, icon, catalog, notices, editorialFonts] = contents;
const quoteForScript = value => JSON.stringify(value).replace(/</g, '\\u003c');
const iconScript = icons + '\nDiffPlateCore.installIconCatalog(' +
  quoteForScript(JSON.parse(catalog)) + ',' + quoteForScript(notices) + ');';
const fontWeights = [400, 500, 600, 700, 800];
const fontPayloads = await Promise.all(fontWeights.map(async weight => {
  const font = await readFile(path.join(root, 'vendor/fonts', 'freesentation-' + weight + '.woff2'));
  if (font.toString('ascii', 0, 4) !== 'wOF2') throw new Error('WOFF2 글꼴을 읽을 수 없습니다.');
  return [weight, font.toString('base64')];
}));
const fontScript = editorialFonts + '\nDiffPlateCore.installEditorialFonts(' +
  quoteForScript(Object.fromEntries(fontPayloads)) + ');';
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
const html = `<!doctype html><html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>diff.plate</title><link rel="icon" type="image/svg+xml" href="${favicon}"><style>${safeStyle(styles)}</style></head><body><div id="diff-plate"></div><script>${safeScript(schema)}</script><script>${safeScript(iconScript)}</script><script>${safeScript(fontScript)}</script><script>${safeScript(renderer)}</script><script>${safeScript(app)}</script></body></html>`;
await writeFile(path.join(root, 'index.html'), html, 'utf8');
console.log('diff.plate 단일 HTML 번들을 만들었습니다.');
