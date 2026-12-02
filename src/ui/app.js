(function (root) {
  'use strict';
  const C = root.DiffPlateCore;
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
  const storageKey = 'diff-plate-v5-draft';
  const themeKey = 'diff-plate-theme';
  let theme = 'dark';
  try { theme = localStorage.getItem(themeKey) === 'light' ? 'light' : 'dark'; } catch (_) {}
  function applyTheme() {
    mount.dataset.theme = theme;
    document.body.dataset.theme = theme;
    try { localStorage.setItem(themeKey, theme); } catch (_) {}
    const toggle = document.getElementById('theme-toggle');
    if (toggle) { toggle.setAttribute('aria-pressed', String(theme === 'dark')); toggle.textContent = theme === 'dark' ? '☀ 라이트 UI' : '☾ 다크 UI'; }
  }
  const esc = v => String(v == null ? '' : v).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const uid = prefix => prefix + Math.random().toString(36).slice(2, 10).replace(/\d/g, digit => 'abcdefghij'[digit]);
  const copy = value => C.clone(value);
  const kinds = C.BOARD_KINDS;
  const statuses = {normal:'일반', highlight:'강조', check:'확인 필요'};
  const cardTypography = {
    cardPadding:{balanced:'균형', generous:'넉넉하게'},
    cardLeading:{tight:'촘촘하게', regular:'보통'}
  };
  let project, selected = null, zoom = 1, compare = false, grayscale = false, a4Preview = false, fileHandle = null, undo = [], redo = [], editor = null, drag = null, pinch = null, gestureStartZoom = 1, gestureActive = false;
  try { const raw = localStorage.getItem(storageKey); const p = raw && C.validateProject(JSON.parse(raw)); if (p && C.screenProject(p).ok) project = p; } catch (_) {}
  const reportExamples = C.REPORT_TEMPLATES || [];
  const galleryTemplates = [...reportExamples, ...(C.DIAGRAM_TEMPLATES || [])];
  function starterProject() {
    const starter = copy(C.INITIAL_PROJECT);
    const examples = reportExamples.map(({ board }) => copy(board));
    if (examples.length) {
      starter.boards.unshift(...examples);
      starter.activeBoardId = examples[0].id;
    }
    return starter;
  }
  project = project || starterProject();
  const board = () => project.boards.find(b => b.id === project.activeBoardId) || project.boards[0];
  const $ = id => document.getElementById(id);
  const get = (obj, path) => C.getValueAtPath(obj, path);
  const set = (obj, path, value) => C.setValueAtPath(obj, path, value);
  const snapshot = () => copy(project);
  function remember(before) { if (JSON.stringify(before) !== JSON.stringify(project)) { undo.push(before); if (undo.length > 80) undo.shift(); redo = []; persist(); } }
  function persist() { try { if (C.screenProject(project).ok) localStorage.setItem(storageKey, JSON.stringify(project)); else status('개인정보 형식 후보가 있어 임시 저장하지 않았습니다.', true); } catch (_) { status('임시 저장 공간을 사용할 수 없습니다.', true); } }
  function change(fn) { const before = snapshot(); fn(); remember(before); render(); }
  function status(message, warning) { const el = $('status'); if (el) { el.textContent = message; el.classList.toggle('error', !!warning); } }
  function screen() { const result = C.screenProject(project); if (result.ok) return true; alert('개인정보 형식 후보가 있습니다. 제목, 메모와 항목을 확인해 주세요.'); return false; }
  function download(blob, name) { const url = URL.createObjectURL(blob); const a = document.createElement('a'); a.href = url; a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(url), 2000); }
  const jsonDownload = (obj, name) => download(new Blob([JSON.stringify(obj, null, 2)], {type:'application/json'}), name);
  const fileTypes = [{description:'JSON 프로젝트',accept:{'application/json':['.json']}}];
  async function loadFile(file, handle) {
    try {
      const raw=JSON.parse(await file.text()); let next;
      if(C.isV4Drawing(raw)) {
        const imported=C.importV4Drawing(raw);
        if(!imported) throw Error('v4 도식을 읽을 수 없습니다.');
        imported.id=uid('b');
        next=C.validateProject({version:5,name:imported.title || '새 프로젝트',activeBoardId:imported.id,boards:[imported]});
      } else next=C.validateProject(raw);
      if(!next) throw Error('지원하지 않는 프로젝트 형식입니다.');
      if(!C.screenProject(next).ok) throw Error('개인정보 형식 후보가 있어 열 수 없습니다.');
      finishEdit(true); project=next; selected=null; scenePanel='copy'; fileHandle=handle; undo=[]; redo=[]; persist(); render();
      status(handle ? '원본을 열었습니다. 저장하면 v5 프로젝트 형식으로 기록됩니다.' : '파일을 열었습니다. 원본 연결이 없어 저장 시 다운로드합니다.');
    } catch(err) { alert('원본 열기 실패: '+err.message); }
  }
  async function openOriginal() {
    if(typeof window.showOpenFilePicker==='function') {
      try { const [handle]=await window.showOpenFilePicker({multiple:false,types:fileTypes}); if(handle) await loadFile(await handle.getFile(),handle); return; }
      catch(err) { if(err.name==='AbortError') return; status('원본 연결을 사용할 수 없어 파일 선택으로 엽니다.',true); }
    }
    $('file').click();
  }
  async function saveProject(saveAs) {
    finishEdit(true); if(!screen()) return;
    let handle=saveAs ? null : fileHandle;
    if(saveAs && typeof window.showSaveFilePicker==='function') {
      try { handle=await window.showSaveFilePicker({suggestedName:'diff.plate_프로젝트.json',types:fileTypes}); }
      catch(err) { if(err.name==='AbortError') return; status('파일 연결에 실패해 다운로드합니다.',true); }
    }
    if(handle) {
      let writer;
      try {
        writer=await handle.createWritable();
        await writer.write(JSON.stringify(project,null,2));
        await writer.close(); fileHandle=handle; status('원본 저장됨: '+handle.name); return;
      } catch(err) {
        if(writer && typeof writer.abort==='function') { try { await writer.abort(); } catch(_) {} }
        status('원본 저장에 실패해 다운로드합니다.',true);
      }
    }
    jsonDownload(project,'diff.plate_프로젝트.json');
    if(!handle) status('JSON 파일을 다운로드했습니다.');
  }
  const options = (entries, value) => Object.entries(entries).map(([key,label]) => `<option value="${esc(key)}"${String(key)===String(value)?' selected':''}>${esc(label)}</option>`).join('');
  const select = (path, label, entries, fallback) => `<label>${esc(label)}<select data-path="${esc(path)}">${options(entries,get(board(),path) ?? fallback)}</select></label>`;
  function field(path, label, type) { const v = get(board(), path); return `<label>${esc(label)}${type==='lines'?`<textarea data-path="${esc(path)}" data-type="lines">${esc(Array.isArray(v)?v.join('\n'):'')}</textarea>`:`<input data-path="${esc(path)}" value="${esc(v)}" ${type==='number'?'type="number"':''}>`}</label>`; }
  const add = (path, label, template) => `<button data-action="add" data-array="${esc(path)}" data-template="${esc(template)}">＋ ${esc(label)}</button>`;
  function card(path, title, body, showStatus) { const item = get(board(),path); return `<div class="item ${selected && (selected===path||selected.startsWith(path+'.'))?'selected':''}" data-card="${esc(path)}"><div class="item-head"><span>${esc(title)}</span><span><button data-action="up" data-path="${esc(path)}" title="위로">↑</button> <button data-action="down" data-path="${esc(path)}" title="아래로">↓</button> <button data-action="remove" data-path="${esc(path)}" title="삭제">×</button></span></div>${body}${showStatus && item && 'status' in item?select(path+'.status','표시 상태',statuses):''}</div>`; }
  function list(path, title, fields, template, showStatus=true) { const data = get(board(),path) || []; return `<h3>${esc(title)}</h3>${data.map((_,i)=>{const p=path+'.'+i;return card(p,`${title} ${i+1}`,fields.map(f=>field(p+'.'+f[0],f[1],f[2])).join(''),showStatus);}).join('')}${add(path,title,template)}`; }
  const sceneStyles = {card:'카드', plain:'텍스트', band:'강조 띠', outline:'윤곽선', metric:'지표', frame:'그룹 프레임'};
  const sceneTones = {blue:'파랑', teal:'청록', navy:'남색', light:'밝은색', amber:'황색', ink:'잉크색'};
  const scenePorts = {auto:'자동', n:'위', e:'오른쪽', s:'아래', w:'왼쪽'};
  const sceneTextLimits = {title:500, body:5000, number:12, label:160};
  const sceneCapacity = {nodes:180, edges:350};
  const sceneEdgeStyles = {solid:'굵은 화살표', dashed:'파선 화살표', both:'양방향 화살표', line:'화살표 없는 선'};
  const sceneGraphicKinds = {text:'글상자', rect:'사각형', ellipse:'타원', line:'독립 선'};
  const sceneAlignments = {left:'왼쪽', center:'가운데', right:'오른쪽'};
  const graphicFontWeights = [400, 500, 600, 700, 800];
  const lineEndpoints = {start:[0, .5], end:[1, .5]};
  const graphicNumberBounds = {
    'graphic.strokeWidth':[0, 20], 'graphic.radius':[0, 80], 'graphic.lineHeight':[10, 100],
    'graphic.baseline':[0, 100], 'graphic.head':[0, 40],
    'graphic.start.0':[0, 1], 'graphic.start.1':[0, 1], 'graphic.end.0':[0, 1], 'graphic.end.1':[0, 1]
  };
  const edgeNumberBounds = {weight:[.25, 16], head:[0, 40], gap:[0, 40]};
  const sceneMode = b => b.scene?.enabled !== false &&
    Array.isArray(b.scene?.nodes) && Array.isArray(b.scene?.edges);
  const activeScene = () => sceneMode(board()) ? board().scene : null;
  const scenePath = path => /^scene\.(nodes|edges)\.(\d+)(?:\.([a-zA-Z]+|graphic\.[a-zA-Z]+(?:\.[01])?))?$/.exec(path || '');
  const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
  let scenePointer = null;
  let scenePanel = 'copy';

  function sceneItem(path = selected) {
    const match = scenePath(path);
    if (!match) return null;
    const [, collection, index, key] = match;
    const item = activeScene()?.[collection][index];
    return item ? {collection, item, key, path: `scene.${collection}.${index}`} : null;
  }

  function sceneName(item, collection) {
    if (collection === 'nodes') {
      return item.title?.trim().split(/\r?\n/, 1)[0].trim() || sceneGraphicKinds[item.graphic?.kind] || item.id;
    }
    const scene = activeScene();
    const name = id => sceneName(scene.nodes.find(n => n.id === id) || {id}, 'nodes');
    return `${name(item.from)} → ${name(item.to)}`;
  }

  function sceneNumberBounds(path) {
    const scene = activeScene();
    if (path === 'scene.height') {
      const nodeY = scene.nodes.map(n => n.y + n.h);
      const edgeY = scene.edges.flatMap(e => [...(e.via || []), ...(e.labelAt ? [e.labelAt] : [])]).map(p => p[1]);
      return [Math.min(1800, Math.max(80, ...nodeY, ...edgeY)), 1800];
    }
    const {collection, item, key} = sceneItem(path);
    if (collection === 'edges') return edgeNumberBounds[key];
    if (key.startsWith('graphic.')) return graphicNumberBounds[key];
    return {
      x:[0, scene.width - item.w],
      y:[0, scene.height - item.h],
      w:[1, scene.width - item.x],
      h:[1, scene.height - item.y],
      titleSize:[15.9, 40],
      bodySize:[15.9, 40]
    }[key];
  }

  function sceneNumber(path, label, fallback, {optional = false, placeholder = ''} = {}) {
    const [min, max] = sceneNumberBounds(path);
    const value = get(board(), path) ?? fallback;
    return `<label>${esc(label)}<input type="number" step="any" min="${min}" max="${max}"
      data-scene-number${optional ? ' data-scene-optional' : ''} data-path="${esc(path)}"
      value="${esc(value)}"${placeholder ? ` placeholder="${esc(placeholder)}"` : ''}></label>`;
  }

  const isSceneHex = value => typeof value === 'string' && /^#[0-9a-f]{6}$/i.test(value);

  function sceneColor(path, label, fallback = '') {
    const value = get(board(), path);
    const picker = [value, fallback].find(isSceneHex) || '#176255';
    return `<div class="scene-color-control">
      <label>${esc(label)}<input class="scene-color" type="text" data-scene-color data-path="${esc(path)}"
        value="${esc(value)}" placeholder="${esc(fallback || '팔레트 기본값')}"
        autocomplete="off" spellcheck="false" aria-describedby="scene-color-help"></label>
      <input type="color" data-scene-color-picker="${esc(path)}" value="${picker.toLowerCase()}" aria-label="${esc(label)} 선택">
    </div>`;
  }

  function scenePaints(scene) {
    const graphics = scene.nodes.flatMap(({graphic}) => {
      if (!graphic) return [];
      const defaults = C.createGraphic(graphic.kind);
      const keys = graphic.kind === 'line' ? ['stroke'] : ['fill','stroke'];
      return keys.map(key => ({owner:graphic, key, value:graphic[key] ?? defaults[key]}));
    });
    const connectors = scene.edges.map(edge => ({owner:edge, key:'color', value:edge.color}));
    return [...graphics, ...connectors].filter(({value}) => isSceneHex(value));
  }

  function sceneBoardColors(scene) {
    const colors = [...new Set(scenePaints(scene).map(({value}) => value.toLowerCase()))];
    if (!colors.length) return '';
    return `<div class="section"><h2>도식 색상</h2>
      <p class="muted">같은 색을 쓰는 모든 요소에 적용됩니다.</p>
      <div class="scene-board-colors">${colors.map(color =>
        `<input type="color" data-scene-board-color="${color}" value="${color}" aria-label="${color.toUpperCase()} 일괄 변경" title="${color.toUpperCase()} 일괄 변경">`
      ).join('')}</div>
    </div>`;
  }

  function replaceSceneColor(from, to) {
    const scene = activeScene();
    if (!scene || !isSceneHex(from) || !isSceneHex(to) || from.toLowerCase() === to.toLowerCase()) return;
    const paints = scenePaints(scene).filter(({value}) => value.toLowerCase() === from.toLowerCase());
    change(() => paints.forEach(({owner,key}) => { owner[key] = to.toUpperCase(); }));
    $('inspector').querySelector(`[data-scene-board-color="${to.toLowerCase()}"]`)?.focus({preventScroll:true});
  }

  function sceneText(path, label, rows) {
    return `<label>${esc(label)}<textarea rows="${rows}" data-path="${esc(path)}" maxlength="${sceneTextLimits[sceneItem(path).key]}">${esc(get(board(), path))}</textarea></label>`;
  }

  function sceneString(path, label) {
    return `<label>${esc(label)}<input data-path="${esc(path)}" value="${esc(get(board(), path))}"
      maxlength="${sceneTextLimits[sceneItem(path).key]}"></label>`;
  }

  function scenePoints(path, label, many) {
    const stored = get(board(), path);
    const value = many ? (stored || []).map(point => point.join(', ')).join('\n') : (stored || []).join(', ');
    const errorId = many ? 'scene-route-error' : 'scene-label-error';
    const attrs = `data-path="${esc(path)}" aria-describedby="scene-coordinate-help ${errorId}"`;
    return `<label>${esc(label)}${many
      ? `<textarea rows="3" ${attrs} placeholder="300, 160&#10;400, 160">${esc(value)}</textarea>`
      : `<input ${attrs} value="${esc(value)}" placeholder="350, 160">`}</label>
      <p id="${errorId}" class="scene-error" role="alert" hidden></p>`;
  }

  function sceneModeToggle(b) {
    if (!b.scene && typeof C.createScene !== 'function') return '';
    const free = sceneMode(b);
    const label = free ? '템플릿 보기' : b.scene ? '자유 배치 보기' : '자유 배치 시작';
    return `<div class="scene-mode"><span>${free ? '자유 배치' : '템플릿'}</span>
      <button type="button" data-action="scene-mode">${label}</button></div>`;
  }

  let editorialFontsState;
  const usesEditorialFonts = b => b.face === 'freesentation' && sceneMode(b) &&
    b.scene.nodes.some(node => node.graphic?.kind === 'text');

  function editorialExportMessage(b) {
    if (!usesEditorialFonts(b)) return '';
    if (editorialFontsState === 'loading') return '프리젠테이션 글꼴을 불러오는 중입니다.';
    if (editorialFontsState === 'failed') return '프리젠테이션 글꼴을 불러오지 못했습니다. 페이지를 다시 열어 주세요.';
    return '';
  }

  function syncEditorialExportControls() {
    const message = editorialExportMessage(board());
    mount.querySelectorAll('[data-action="svg"], [data-action="png"], [data-action="print"]').forEach(button => {
      button.disabled = Boolean(message);
      button.title = message;
    });
    const note = $('editorial-export-note');
    note.textContent = message;
    note.hidden = !message;
  }

  function loadEditorialFonts() {
    if (editorialFontsState || typeof C.loadEditorialFonts !== 'function') return;
    editorialFontsState = 'loading';
    const settle = state => {
      editorialFontsState = state;
      if (!unlocked) return;
      if (state === 'ready' && usesEditorialFonts(board())) {
        if (scenePointer) scenePointer.redraw = true;
        else {
          renderCanvas();
          return;
        }
      }
      syncEditorialExportControls();
    };
    Promise.resolve().then(() => C.loadEditorialFonts(graphicFontWeights))
      .then(() => settle('ready'), () => settle('failed'));
  }

  function sceneIndex(collection, title, empty) {
    const items = activeScene()[collection];
    const selectedPath = sceneItem()?.path;
    const markup = items.map((item, index) => {
      const path = `scene.${collection}.${index}`;
      return `<li><button type="button" data-action="scene-select" data-path="${path}"
        aria-pressed="${selectedPath === path}"><span class="scene-index-name">${esc(sceneName(item, collection))}</span>
        <small>${esc(item.id)}</small></button></li>`;
    }).join('');
    return `<div class="scene-index"><h3>${title}</h3>${items.length ? `<ul>${markup}</ul>` : `<p class="muted">${empty}</p>`}</div>`;
  }

  function hasSceneCopy(b) {
    return sceneMode(b) && b.scene.nodes.some(node => node.graphic?.kind === 'text');
  }

  function sceneCopyMode(b = board()) {
    return scenePanel === 'copy' && hasSceneCopy(b);
  }

  function switchScenePanel(mode) {
    finishEdit(true);
    scenePanel = mode;
    render();
  }

  function sceneCopyNodes(scene) {
    return scene.nodes.flatMap((item, index) => item.graphic?.kind === 'text'
      ? [{ item, path: `scene.nodes.${index}` }] : []);
  }

  function copySearchKey(value) {
    return value.normalize('NFC').toLowerCase().trim().replace(/\s+/gu, ' ');
  }

  function sceneCopyEditor() {
    const picked = sceneItem();
    if (picked?.item.graphic?.kind !== 'text') return '<p class="muted">수정할 문구를 목록이나 캔버스에서 선택하세요.</p>';
    return `<label>선택한 문구<textarea id="scene-copy-text" rows="4" maxlength="${sceneTextLimits.title}"
      data-path="${picked.path}.title" aria-describedby="scene-copy-overflow">${esc(picked.item.title)}</textarea></label>
      <button type="button" data-action="scene-copy-apply">문구 적용</button>
      <p id="scene-copy-overflow" class="scene-error" role="status" hidden></p>`;
  }

  function sceneCopyPanel(entries) {
    const rows = entries.map(({item,path}) => `<li><button type="button" data-action="scene-copy-select"
      data-path="${path}" aria-pressed="false"><span class="scene-index-name">${esc(item.title.trim() || '빈 글상자')}</span></button></li>`).join('');
    return `<div class="scene-copy">
      <label>문구 찾기<input id="scene-copy-search" type="search" autocomplete="off" aria-controls="scene-copy-results"></label>
      <div id="scene-copy-editor">${sceneCopyEditor()}</div>
      <div class="scene-index"><ul id="scene-copy-results" aria-label="편집할 문구">${rows}</ul></div>
      <p id="scene-copy-empty" class="muted" role="status" hidden>일치하는 문구가 없습니다.</p>
    </div>`;
  }

  function filterSceneCopy() {
    const search = $('scene-copy-search');
    if (!search) return;
    const query = copySearchKey(search.value);
    let matches = 0;
    $('scene-copy-results').querySelectorAll('button').forEach(button => {
      const value = sceneItem(button.dataset.path)?.item.title?.trim() || '빈 글상자';
      button.firstElementChild.textContent = value;
      const found = copySearchKey(value).includes(query);
      button.parentElement.hidden = !found;
      if (found) matches++;
    });
    $('scene-copy-empty').hidden = matches > 0;
  }

  function openSceneCopy(path) {
    chooseScene(path);
    const area = $('canvas-area');
    const target = area.querySelector(`[data-scene-node][data-path="${path}"]`);
    if (target) {
      const item = target.getBoundingClientRect();
      const frame = area.getBoundingClientRect();
      if (item.top < frame.top || item.bottom > frame.bottom) {
        area.scrollTop += item.top - frame.top - (area.clientHeight - item.height) / 2;
      }
      if (item.left < frame.left || item.right > frame.right) {
        area.scrollLeft += item.left - frame.left - (area.clientWidth - item.width) / 2;
      }
    }
    $('scene-copy-text')?.focus({preventScroll:true});
  }

  function sceneStructure(s) {
    const entries = sceneCopyNodes(s);
    const toggle = entries.length ? `<label>작업 모드<select id="scene-panel-mode">
      ${options({copy:'문구 편집', layout:'배치·색상'}, scenePanel)}</select></label>` : '';
    if (entries.length && scenePanel === 'copy') {
      return `<div class="section scene-structure">${toggle}${sceneCopyPanel(entries)}</div>`;
    }
    const full = s.nodes.length >= sceneCapacity.nodes;
    const canAddNode = !full && typeof C.createSceneNode === 'function';
    return `<div class="section scene-structure">
      ${toggle}<div class="scene-actions">
        <button type="button" class="primary" data-action="scene-add-node"${canAddNode ? '' : ' disabled'}>＋ 노드</button>
        <button type="button" data-action="scene-connect"${s.nodes.length < 2 || s.edges.length >= sceneCapacity.edges ? ' disabled' : ''}>＋ 연결선</button>
      </div>
      ${typeof C.createGraphic === 'function' ? `<div class="scene-graphic-tools">
        <select id="scene-graphic-kind" aria-label="추가할 그래픽 종류"${canAddNode ? '' : ' disabled'}>${options(sceneGraphicKinds)}</select>
        <button type="button" data-action="scene-add-graphic"${canAddNode ? '' : ' disabled'}>＋ 그래픽</button>
      </div>` : ''}
      ${sceneNumber('scene.height', '캔버스 높이 (SVG 단위)')}
      ${sceneIndex('nodes', '노드', '노드를 추가하세요.')}
      ${sceneIndex('edges', '연결선', s.nodes.length < 2 ? '노드 두 개를 추가하면 연결할 수 있습니다.' : '노드 사이에 연결선을 추가하세요.')}
    </div>`;
  }

  function sceneNodeOptions() {
    return Object.fromEntries(activeScene().nodes.map(n => [n.id, `${sceneName(n, 'nodes')} · ${n.id}`]));
  }

  function sceneIconField(path, current) {
    const entries = Object.entries(C.ICONS || {});
    if (!entries.length) return '';
    const packs = new Map((Array.isArray(C.ICON_PACKS) ? C.ICON_PACKS : [])
      .map(pack => [pack.id, {label:pack.label, icons:{}}]));
    for (const [id, icon] of entries) {
      const pack = id.split(':', 1)[0];
      if (!packs.has(pack)) packs.set(pack, {label:pack, icons:{}});
      packs.get(pack).icons[id] = icon.label || id;
    }
    const groups = [...packs.values()].filter(pack => Object.keys(pack.icons).length)
      .map(pack => `<optgroup label="${esc(pack.label)}">${options(pack.icons, current)}</optgroup>`).join('');
    const first = {'':'아이콘 없음'};
    if (current && !Object.hasOwn(C.ICONS, current)) first[current] = current;
    return `<label>아이콘<select data-path="${esc(path)}">${options(first, current || '')}${groups}</select></label>`;
  }

  function sceneGraphicFields(path, item) {
    const {kind} = item.graphic;
    const defaults = C.createGraphic?.(kind) || {};
    const p = key => path + '.graphic.' + key;
    const numeric = (key, label) => sceneNumber(p(key), label, undefined, {
      optional:true, placeholder:defaults[key] ?? '기본값'
    });
    const color = (key, label, fallback) => sceneColor(p(key), label, defaults[key] ?? fallback);
    const text = kind === 'text';
    const line = kind === 'line';
    const paint = `<h3>${line ? '선 모양' : '채우기와 테두리'}</h3>
      <div class="field-grid">
        ${line ? '' : color('fill', text ? '글자 채우기' : '채우기', text ? '#162F36' : 'none')}
        ${color('stroke', line ? '선 색상' : '테두리 색상', line ? '#176255' : 'none')}
        ${numeric('strokeWidth',line ? '선 굵기' : '테두리 굵기')}
        ${kind === 'rect' ? numeric('radius','모서리 반경') : ''}
        ${line ? numeric('head','화살촉 크기') : ''}
      </div>
      <p id="scene-color-help" class="muted">#RRGGBB를 입력하세요. 색상 없음은 none, 기본값은 빈칸입니다.${line ? ' 화살촉은 0으로 없앱니다.' : ''}</p>
      <p id="scene-color-error" class="scene-error" role="alert" hidden></p>`;
    return `${paint}${sceneText(path + '.title', text ? '글상자 문구' : '목록 이름', text ? 3 : 1)}
      ${text ? `<h3>글자 설정</h3>
        <div class="field-grid">
          ${sceneNumber(path + '.titleSize','글자 크기',18)}
          ${select(p('fontWeight'),'글자 굵기',Object.fromEntries(graphicFontWeights.map(weight => [weight,weight])),defaults.fontWeight ?? 400)}
          ${numeric('lineHeight','줄 간격')}${numeric('baseline','첫 줄 기준선')}
          ${select(path + '.align','정렬',sceneAlignments,'left')}
        </div>
        <p class="muted">첫 줄 기준선은 글상자 위쪽에서 잰 거리입니다.</p>
        <p id="scene-text-overflow" class="scene-error" role="status" hidden></p>` : ''}
      ${line ? `<h3>선의 시작점과 끝점</h3>
        <div class="field-grid">
          ${sceneNumber(p('start.0'),'시작 X',lineEndpoints.start[0])}
          ${sceneNumber(p('start.1'),'시작 Y',lineEndpoints.start[1])}
          ${sceneNumber(p('end.0'),'끝 X',lineEndpoints.end[0])}
          ${sceneNumber(p('end.1'),'끝 Y',lineEndpoints.end[1])}
        </div>
        <p class="muted">각 축의 0은 왼쪽·위, 1은 오른쪽·아래입니다.</p>` : ''}`;
  }

  function sceneInspector() {
    const picked = sceneItem();
    if (!picked) return '<p class="muted">캔버스나 왼쪽 목록에서 노드 또는 연결선을 선택하세요.</p>';
    const {collection, item, path} = picked;
    const p = key => path + '.' + key;
    const geometry = (key, label, fallback) => sceneNumber(p(key), label, fallback);
    const remove = label => `<button type="button" class="scene-delete" data-action="scene-remove" data-path="${path}">${label}</button>`;
    if (collection === 'nodes') {
      const graphicName = sceneGraphicKinds[item.graphic?.kind];
      return `<div class="scene-inspector"><h3>${graphicName ? graphicName + ' 위치와 크기' : '위치와 크기'} (SVG 단위)</h3>
        <div class="field-grid">
          ${geometry('x','X 위치')}${geometry('y','Y 위치')}${geometry('w','너비')}${geometry('h','높이')}
        </div>
        ${graphicName ? sceneGraphicFields(path, item) : `
        ${sceneText(p('title'), '제목', 2)}${sceneText(p('body'), '본문', 4)}
        <div class="field-grid">
          ${geometry('titleSize','제목 크기',18)}${geometry('bodySize','본문 크기',16)}
          ${select(p('style'),'모양',sceneStyles,'card')}${select(p('tone'),'색상',sceneTones,'blue')}
          ${select(p('align'),'정렬',sceneAlignments,'left')}
          ${select(p('mark'),'표식 위치',{inline:'제목 앞', watermark:'배경', both:'제목 앞과 배경'},'inline')}
        </div>
        ${sceneString(p('number'),'단계 번호 또는 수치')}
        ${sceneIconField(p('icon'), item.icon)}`}
        ${arrangementActions(item)}
        ${remove(graphicName ? '그래픽과 해당 연결선 삭제' : '노드와 해당 연결선 삭제')}
      </div>`;
    }
    const nodes = sceneNodeOptions();
    const edgeNumber = (key, label) => sceneNumber(p(key), label, undefined, {optional:true, placeholder:'기본값'});
    return `<div class="scene-inspector"><h3>연결 위치</h3>
      ${select(p('from'),'시작 노드',nodes)}${select(p('to'),'끝 노드',nodes)}
      <div class="field-grid">
        ${select(p('fromPort'),'시작 포트',scenePorts,'auto')}${select(p('toPort'),'끝 포트',scenePorts,'auto')}
      </div>
      <h3>연결선 모양</h3>
      <div class="field-grid">
        ${select(p('style'),'선 모양',sceneEdgeStyles,'solid')}${select(p('tone'),'팔레트 색상',sceneTones,'blue')}
        ${edgeNumber('weight','선 굵기')}${edgeNumber('head','화살촉 크기')}
        ${edgeNumber('gap','노드와 간격')}${select(p('halo'),'흰색 외곽선',{'':'기본값',true:'표시',false:'숨김'},'')}
      </div>
      ${sceneColor(p('color'),'사용자 지정 색상')}
      <p id="scene-color-help" class="muted">색상은 #RRGGBB로 입력하세요. 비워 두면 기본값을 사용합니다. 화살촉은 0으로 없앱니다.</p>
      <p id="scene-color-error" class="scene-error" role="alert" hidden></p>
      ${scenePoints(p('via'),'경유점 (최대 12개)',true)}
      ${sceneString(p('label'),'연결선 문구')}
      ${scenePoints(p('labelAt'),'문구 위치 (비우면 자동)',false)}
      <p id="scene-coordinate-help" class="muted">좌표는 X, Y 순서로 입력하세요. 경유점은 한 줄에 하나씩 입력합니다.</p>
      ${remove('연결선 삭제')}
    </div>`;
  }

  function sceneConnectionDialog() {
    return `<dialog id="scene-connect-dialog" class="dialog scene-connect-dialog" aria-labelledby="scene-connect-title">
      <form id="scene-connect-form">
        <h2 id="scene-connect-title">연결선 추가</h2>
        <label>시작 노드<select id="scene-from" required></select></label>
        <label>끝 노드<select id="scene-to" required></select></label>
        <div class="actions">
          <button type="button" data-action="scene-connect-close">취소</button>
          <button type="submit" class="primary">연결</button>
        </div>
      </form>
    </dialog>`;
  }

  function structure() {
    const b=board();
    const free = sceneMode(b);
    const defaults = C.createEmptyBoard(b.kind, b.title);
    for (const key of ['matrix','compare','cycle']) if (!b[key]) b[key] = defaults[key] || { ...(key==='matrix'?{showAxes:true,xAxis:'',yAxis:'',quadrants:[],summaryTitle:'',summary:''}:key==='compare'?{layout:'rows',leftHeader:'',rightHeader:'',arrowLabel:'',pairs:[]}:{mode:'cycle',centerTitle:'',centerSub:'',arrowDir:'both',nodes:[]}) };
    let s=`<div class="section"><h2>보드 설정</h2>${sceneModeToggle(b)}${field('title',free?'보드 이름':'그림 제목')}
      ${free ? '' : field('kicker','머리말') + select('kind','도식 유형',kinds)}
      <details><summary>의뢰 메모</summary>${field('brief','메모')}</details></div>`;
    if (free) return s + sceneStructure(b.scene);
    if(b.kind==='process') s+=select('process.cols','열 수',{'2':'2열','3':'3열','4':'4열','6':'6열'})+`<label><input type="checkbox" data-path="process.feedback.enabled" ${b.process.feedback.enabled?'checked':''}> 환류 표시</label>`+field('process.feedback.label','환류 문구')+field('process.feedback.fromIndex','환류 시작 순번 (0부터)','number')+field('process.feedback.toIndex','환류 끝 순번 (0부터)','number')+list('process.steps','단계',[['code','번호'],['title','제목'],['items','세부 항목','lines'],['badge','배지']],'step')+field('process.pillarsTitle','원칙 제목')+list('process.pillars','원칙',[['title','제목'],['metric','수치'],['desc','설명']],'pillar');
    if(b.kind==='bento') { s+=select('bento.skin','카드 스타일',{cards:'카드',editorial:'에디토리얼'})+select('bento.cols','열 수',{'2':'2열','3':'3열'}); (b.bento.groups||[]).forEach((g,i)=>{const p=`bento.groups.${i}`;s+=card(p,`그룹 ${i+1}`,field(p+'.title','제목')+field(p+'.mono','표식')+select(p+'.span','너비',{'1':'한 칸','2':'두 칸'})+select(p+'.tone','색상',{navy:'남색',blue:'파랑',mint:'청록',white:'흰색',check:'확인 필요'})+list(p+'.items','항목',[['text','문구'],['sub','설명']],'bentoItem'),false);}); s+=add('bento.groups','그룹','group'); }
    if(b.kind==='hybrid') { s+=select('hybrid.arrangement','배치',{stack:'상하',side:'좌우'})+field('hybrid.diagramTitle','도식 제목')+list('hybrid.diagramNodes','도식 노드',[['title','제목'],['sub','설명']],'diagramNode')+field('hybrid.tableTitle','표 제목'); s+=list('hybrid.columns','표 열',[['label','열 이름']],'column',false); s+='<h3>표 행</h3>'; (b.hybrid.rows||[]).forEach((r,i)=>{const p=`hybrid.rows.${i}`;s+=card(p,`행 ${i+1}`,field(p+'.group','행 그룹')+(b.hybrid.columns||[]).map((c,j)=>field(p+'.cells.'+j,c.label||`열 ${j+1}`)).join(''),true);}); s+=add('hybrid.rows','표 행','row'); }
    if(b.kind==='hierarchy') { s+=select('hierarchy.direction','방향',{right:'오른쪽',down:'아래',pyramid:'피라미드'}); (b.hierarchy.nodes||[]).forEach((n,i)=>{const p=`hierarchy.nodes.${i}`;let parents={'':'최상위'}; b.hierarchy.nodes.filter(x=>x.id!==n.id).forEach(x=>parents[x.id]=x.label); s+=card(p,`노드 ${i+1}`,field(p+'.label','제목')+field(p+'.desc','설명')+select(p+'.parent','상위 노드',parents)+select(p+'.tone','색상',{auto:'자동',navy:'남색',blue:'파랑',mint:'청록',white:'흰색',check:'확인 필요'}),false);}); s+=add('hierarchy.nodes','노드','node'); s+='<h3>연결선</h3>'; (b.hierarchy.edges||[]).forEach((e,i)=>{const p=`hierarchy.edges.${i}`, nodes=Object.fromEntries(b.hierarchy.nodes.map(n=>[n.id,n.label]));s+=card(p,`연결선 ${i+1}`,select(p+'.from','시작',nodes)+select(p+'.to','끝',nodes)+field(p+'.label','문구')+select(p+'.dash','선 모양',{solid:'실선',dash:'파선',dot:'점선'})+select(p+'.arrow','화살표',{end:'끝',both:'양쪽',none:'없음'}),false);}); s+=add('hierarchy.edges','연결선','edge'); }
    if(b.kind==='kpi') s+=field('kpi.pillarsTitle','영역 제목')+list('kpi.pillars','영역',[['title','제목'],['sub','설명']],'kpiPillar')+field('kpi.leftTitle','왼쪽 제목')+list('kpi.leftSteps','단계',[['title','제목'],['sub','설명']],'leftStep')+list('kpi.leftNotes','안내',[['text','문구']],'note')+field('kpi.rightTitle','오른쪽 제목')+list('kpi.rightBlocks','블록',[['title','제목'],['lines','내용','lines']],'block')+field('kpi.kpiTitle','지표 제목')+list('kpi.kpis','지표',[['label','지표명'],['value','지표값']],'kpi');
    if(b.kind==='matrix') { s+=`<label><input type="checkbox" data-path="matrix.showAxes" ${b.matrix.showAxes?'checked':''}> 축 화살표 표시</label>`+field('matrix.xAxis','가로축')+field('matrix.yAxis','세로축'); (b.matrix.quadrants||[]).forEach((_,i)=>{const p=`matrix.quadrants.${i}`;s+=card(p,`사분면 ${i+1}`,field(p+'.code','표식')+field(p+'.title','제목')+field(p+'.items','항목','lines')+select(p+'.tone','색상',{navy:'남색',blue:'파랑',mint:'청록',white:'흰색',check:'확인 필요'}),true);}); s+=add('matrix.quadrants','사분면','quadrant')+field('matrix.summaryTitle','요약 제목')+field('matrix.summary','요약'); }
    if(b.kind==='compare') s+=select('compare.layout','배치',{rows:'행별 화살표 대조',columns:'전·후 2단 블록'})+field('compare.leftHeader','왼쪽 머리말')+field('compare.rightHeader','오른쪽 머리말')+field('compare.arrowLabel','화살표 문구')+list('compare.pairs','비교 항목',[['category','분류'],['leftTitle','왼쪽 제목'],['leftDesc','왼쪽 설명'],['rightTitle','오른쪽 제목'],['rightDesc','오른쪽 설명'],['badge','배지']],'pair');
    if(b.kind==='cycle') s+=select('cycle.mode','방식',{cycle:'순환형',hub:'허브 방사형'})+field('cycle.centerTitle','중앙 제목')+field('cycle.centerSub','중앙 설명')+select('cycle.arrowDir','화살표 방향',{both:'양방향',out:'허브→주변',in:'주변→허브'})+list('cycle.nodes','노드',[['code','표식'],['title','제목'],['desc','설명']],'cycleNode');
    return s;
  }
  function inspector() {
    const b = board();
    const free = sceneMode(b);
    const value = selected ? get(b, selected) : undefined;
    let selection = '<p class="muted">캔버스에서 항목을 클릭하거나 두 번 눌러 수정하세요.</p>';
    const copyMode = sceneCopyMode(b);
    if (free && !copyMode) selection = sceneInspector();
    else if (!free && value !== undefined) {
      selection = `<p class="muted">${esc(selected)}</p>`;
      if (typeof value === 'string') selection += field(selected, '선택한 문구');
      else if (Array.isArray(value)) selection += field(selected, '선택한 항목', 'lines');
      else selection += '<p class="muted">왼쪽 패널에서 항목을 수정할 수 있습니다.</p>';
    }
    const boardColors = free && !copyMode ? `<div id="scene-board-colors">${sceneBoardColors(b.scene)}</div>` : '';
    return `${boardColors}${copyMode ? '' : `<div class="section"><h2>선택 항목</h2>${selection}</div>`}
    <div class="section"><h2>스타일과 출력</h2>${select('face','글꼴',Object.fromEntries(Object.entries(C.FACES).map(([k,v])=>[k,v.label])))}${select('palette','팔레트',Object.fromEntries(Object.entries(C.PALETTES).map(([k,v])=>[k,v.label])))}
      <div class="field-grid">
        ${select('cardPadding','카드 안쪽 여백',cardTypography.cardPadding,'balanced')}
        ${select('cardLeading','카드 줄 간격',cardTypography.cardLeading,'tight')}
      </div><label>HWPX 삽입 폭<select id="mm-preset">${options({'75':'75 mm · 표 안/미니','90':'90 mm · 반폭/2단','120':'120 mm · 중폭','160':'160 mm · A4 전폭','170':'170 mm · 넓은 전폭','custom':'직접 입력'},[75,90,120,160,170].includes(b.mm)?b.mm:'custom')}</select></label>${field('mm','폭 직접 입력 (60–350 mm)','number')}${select('dpi','해상도',{'150':'150 ppi','300':'300 ppi','600':'600 ppi'})}<label><input type="checkbox" data-path="scaleMode" ${b.scaleMode==='compact'?'checked':''}> 축소 고가독성 (75~120mm 최적화)</label><label><input type="checkbox" data-path="showChecks" ${b.showChecks?'checked':''}> [확인필요] 표시</label><label><input type="checkbox" id="gray" ${grayscale?'checked':''}> 흑백 미리보기</label></div>
    <div class="section"><h2>납품</h2>
      <div class="row"><button data-action="svg">SVG 출력</button><button data-action="png" class="primary">PNG 출력</button></div>
      <p id="editorial-export-note" class="muted" role="status" hidden></p>
      <p class="muted">${usesEditorialFonts(b) ? 'SVG에 글상자용 프리젠테이션이 포함됩니다.' : 'SVG는 설치된 글꼴을 사용합니다.'} PNG는 설정한 해상도로 저장합니다.</p>
      <button data-action="v4"${free ? ' disabled aria-describedby="v4-format-note"' : ''}>도식공방 v4 내보내기</button>
      ${free ? '<p id="v4-format-note" class="muted">자유 배치는 프로젝트 저장을 사용하세요. 템플릿 보기에서 v4로 내보낼 수 있습니다.</p>' : ''}
    </div>`;
  }
  function shell() { mount.innerHTML=`<header class="topbar"><div class="brand"><div class="brand-wordmark"><span class="wordmark-light">${WORDMARK_LIGHT}</span><span class="wordmark-dark">${WORDMARK_DARK}</span></div><span class="brand-name">diff.plate</span></div><div class="actions"><button data-action="toggle-theme" id="theme-toggle" aria-pressed="true">☀ 라이트 UI</button><button data-action="gallery">보고서 예시</button><button data-action="draft" class="primary">✦ 빠른 초안</button><button data-action="open">원본 열기</button><input id="file" type="file" accept=".json,application/json" hidden><button data-action="save">프로젝트 저장</button><button data-action="save-as">다른 이름으로 저장</button><button data-action="revision">수정본 시작</button><button data-action="mail">수정 설명 메일</button><button data-project-action="open">스타일·인쇄 점검</button><button data-action="print">인쇄</button><button data-action="lock" id="lock-btn" title="작업실 잠금">잠금</button></div></header><nav class="tabs" id="tabs" aria-label="보드 탭"></nav><main class="workspace"><aside class="side" id="structure" aria-label="구조 편집"></aside><section class="canvas-panel"><div class="canvas-toolbar"><strong>캔버스</strong><div id="scene-panel-switch" role="group" aria-label="캔버스 편집 모드" hidden><label><input type="radio" name="scene-panel" value="copy"><span>문구 편집</span></label><label><input type="radio" name="scene-panel" value="layout"><span>배치·색상</span></label></div><span id="canvas-help" class="muted">두 번 눌러 편집 · 핀치/⌘스크롤 확대·축소</span><span class="spacer"></span><button data-action="a4-preview" id="a4-preview" aria-pressed="false">A4 지면 비율</button><button data-action="compare" id="compare">연동 비교</button><button data-action="undo" id="undo">실행 취소</button><button data-action="redo" id="redo">다시 실행</button></div><div class="canvas-area" id="canvas-area"><div id="canvas-grid" class="canvas-grid"></div></div><div id="metrics" class="metrics" aria-live="polite"></div><div class="bottom"><span id="status" class="status" role="status"></span><div class="row"><button data-action="minus">−</button><span id="zoom"></span><button data-action="plus">＋</button><button data-action="fit">화면 맞춤</button></div></div></section><aside class="side right" id="inspector" aria-label="스타일 및 출력"></aside></main><div id="print-sheet"></div><div class="drop-overlay" id="drop-overlay" hidden aria-hidden="true"><div>JSON 파일을 놓아 열기</div></div><dialog id="template-dialog" class="dialog template-dialog"><h2>예시 갤러리</h2><p class="muted">보고서 도식 예시를 고르거나 원하는 유형의 빈 보드로 바로 시작할 수 있습니다.</p><div class="empty-bar"><strong>빈 보드 시작</strong><select id="empty-kind-select" aria-label="빈 보드 유형">${options(kinds,board().kind)}</select><button data-action="create-empty">빈 보드 만들기</button></div><div id="tpl-filters" class="tpl-filters"></div><div id="tpl-grid" class="tpl-grid"></div><div class="actions"><button data-action="close-gallery">닫기</button></div></dialog><dialog id="draft-dialog" class="dialog"><h2>아이디어에서 빠른 초안</h2><p class="muted">들여쓰기 개요, 화살표로 이어진 단계 또는 마크다운 표를 붙여넣으세요.</p><label>내용<textarea id="draft-text" placeholder="예: 준비 → 검토 → 적용"></textarea></label><div class="row"><label>도식 유형<select id="draft-kind">${options(kinds,board().kind)}</select></label><label>팔레트<select id="draft-palette">${options(Object.fromEntries(Object.entries(C.PALETTES).map(([k,v])=>[k,v.label])),board().palette)}</select></label></div><label>제목<input id="draft-title" placeholder="새 도식"></label><div class="actions"><button data-action="close-draft">취소</button><button data-action="draft-replace">현재 보드에 덮어쓰기</button><button data-action="draft-new" class="primary">새 보드로 생성</button></div></dialog><dialog id="mail-dialog" class="dialog"><h2>수정 설명 메일</h2><p class="muted">현재 보드와 수정 시작 시점을 비교한 초안입니다.</p><label>제목<input id="mail-subject"></label><label>본문<textarea id="mail-body"></textarea></label><p id="mail-status" class="muted"></p><div class="actions"><button data-action="close-mail">닫기</button><button data-action="copy-subject">제목 복사</button><button data-action="copy-body" class="primary">본문 복사</button></div></dialog>`; }
  const reportFilter = '보고서 편집';
  let galleryFilter = reportExamples.length ? reportFilter : '전체';
  const galleryGroups = {'전체':null,...(reportExamples.length ? {[reportFilter]:null} : {}),'절차·순환':['process','cycle'],'매트릭스·비교':['matrix','compare'],'위계·피라미드':['hierarchy'],'표·성과·벤토':['hybrid','kpi','bento']};
  function renderGallery() {
    $('tpl-filters').innerHTML=Object.keys(galleryGroups).map(label=>`<button data-action="tpl-filter" data-filter="${esc(label)}" aria-pressed="${galleryFilter===label}">${esc(label)}</button>`).join('');
    const templates = galleryFilter === reportFilter ? reportExamples : galleryTemplates;
    const kinds = galleryGroups[galleryFilter];
    $('tpl-grid').innerHTML=templates.filter(t => !kinds || kinds.includes(t.board.kind)).map(t=>{
      let preview='';
      try { const result=C.renderBoardSVG(t.board,{asString:true,editing:false,showChecks:false}); preview=typeof result==='string'?result:result.outerHTML; } catch (_) { preview='<span>미리보기를 표시할 수 없습니다.</span>'; }
      return `<article class="tpl-card"><div class="tpl-preview">${preview}</div><div class="tpl-content"><span class="tpl-badge">${esc(t.category)}</span><h3>${esc(t.name)}</h3><p>${esc(t.desc)}</p><div class="tpl-actions"><button data-action="tpl-replace" data-tpl-id="${esc(t.id)}">현재 보드에 적용</button><button data-action="tpl-new" data-tpl-id="${esc(t.id)}">새 보드로 추가</button></div></div></article>`;
    }).join('') || '<p class="muted">표시할 예시가 없습니다.</p>';
  }
  function renderTabs() { $('tabs').innerHTML=project.boards.map(b=>`<button data-action="switch" data-id="${esc(b.id)}" role="tab" aria-selected="${b.id===board().id}">${esc(b.title||'제목 없음')}</button>`).join('')+`<span class="spacer"></span><button data-action="new">＋ 새 보드</button><button data-action="duplicate">복제</button><button data-action="delete">삭제</button><button data-action="reset">프로젝트 초기화</button>`; }
  function sceneElementPath(element) {
    const node = element.closest('[data-scene-node]');
    const edge = element.closest('[data-scene-edge]');
    if (!node && !edge) return null;
    const collection = node ? 'nodes' : 'edges';
    const target = node || edge;
    const id = node ? target.dataset.sceneNode : target.dataset.sceneEdge;
    const rendered = sceneItem(target.dataset.path || null);
    if (rendered?.collection === collection && rendered.item.id === id) return rendered.path;
    const index = activeScene()?.[collection].findIndex(item => item.id === id);
    return index >= 0 ? `scene.${collection}.${index}` : null;
  }

  function decorateSceneCanvas(wrap) {
    const svg = wrap.querySelector('svg');
    if (!svg) return;
    svg.setAttribute('role', 'group');
    const decorated = new Set();
    wrap.querySelectorAll('[data-scene-node], [data-scene-edge]').forEach(el => {
      const picked = sceneItem(sceneElementPath(el));
      if (!picked || decorated.has(picked.path)) return;
      decorated.add(picked.path);
      const {item, collection} = picked;
      const type = collection === 'nodes' ? '노드' : '연결선';
      el.setAttribute('tabindex', '0');
      el.setAttribute('role', 'button');
      el.setAttribute('aria-label', `${type} ${sceneName(item, collection)} · ${item.id}`);
    });
  }

  function syncSceneSelection() {
    const path = sceneItem()?.path;
    $('structure').querySelectorAll('[data-action="scene-select"], [data-action="scene-copy-select"]').forEach(el =>
      el.setAttribute('aria-pressed', String(el.dataset.path === path)));
    $('canvas-grid').querySelectorAll('.scene-editable [data-scene-node], .scene-editable [data-scene-edge]').forEach(el => {
      const active = sceneElementPath(el) === path;
      el.classList.toggle('scene-selected', active);
      if (el.hasAttribute('tabindex')) el.setAttribute('aria-pressed', String(active));
    });
    renderSceneResizeHandle();
  }

  function renderSceneResizeHandle() {
    const svg = $('canvas-grid').querySelector('.scene-editable svg');
    if (!svg) return;
    svg.querySelector('[data-scene-transform]')?.remove();
    const picked = sceneItem();
    if (sceneCopyMode() || picked?.collection !== 'nodes') return;
    const scale = svg.getScreenCTM()?.a || 1;
    const size = 13 / Math.abs(scale);
    const { item, path } = picked;
    const scene = activeScene();
    const element = (tag, attributes) => {
      const node = document.createElementNS(svg.namespaceURI, tag);
      Object.entries(attributes).forEach(([key,value]) => node.setAttribute(key, value));
      return node;
    };
    const transform = element('g', {'data-scene-transform':'', 'aria-hidden':'true'});
    const frame = element('rect', {
      class:'scene-transform-frame', x:item.x, y:item.y, width:item.w, height:item.h,
      'vector-effect':'non-scaling-stroke'
    });
    const handle = element('rect', {
      'data-scene-resize':path, width:size, height:size, rx:size * .15,
      x:clamp(item.x + item.w - size / 2, 0, Math.max(0, scene.width - size)),
      y:clamp(item.y + item.h - size / 2, 0, Math.max(0, scene.height - size)),
      'vector-effect':'non-scaling-stroke'
    });
    const title = element('title', {});
    title.textContent = '끌어서 크기 조절';
    handle.appendChild(title);
    transform.append(frame, handle);
    svg.appendChild(transform);
  }

  function chooseScene(path, focusInspector = false) {
    if (path !== null && !sceneItem(path)) return;
    selected = path;
    syncSceneSelection();
    const copyEditor = $('scene-copy-editor');
    if (copyEditor) copyEditor.innerHTML = sceneCopyEditor();
    const panel = $('inspector');
    panel.innerHTML = inspector();
    panel.scrollTop = 0;
    syncEditorialExportControls();
    updateSceneTextOverflow();
    if (focusInspector) ($('scene-copy-text') || panel.querySelector('[data-path]'))?.focus();
  }

  function updateSceneTextOverflow(svg = $('canvas-grid').querySelector('.scene-editable svg')) {
    const notes = [$('scene-text-overflow'), $('scene-copy-overflow')].filter(Boolean);
    if (!notes.length) return;
    const layout = svg?.hasAttribute('data-scene-overflow')
      ? C.measureSceneLayout?.(board())?.overflow.find(item => item.path === sceneItem()?.path)
      : null;
    const message = layout?.widthOverflow && layout.heightOverflow
      ? '문구가 너비와 높이를 벗어났습니다.'
      : layout?.widthOverflow ? '문구가 너비를 벗어났습니다.'
      : layout?.heightOverflow ? '문구가 높이를 벗어났습니다.' : '';
    notes.forEach(note => {
      note.textContent = message;
      note.hidden = !message;
    });
  }

  function renderCanvas() {
    const b = board();
    const free = sceneMode(b);
    const variants = !compare ? null : free
      ? {labelA:'자유 배치', boardA:b, labelB:'템플릿', boardB:{...b, scene:{...b.scene, enabled:false}}}
      : C.getVariantComparison(b);
    const entries = variants ? [[variants.labelA, variants.boardA], [variants.labelB, variants.boardB]] : [['', b]];
    const grid = $('canvas-grid');
    grid.classList.toggle('compare', !!variants);
    grid.classList.toggle('scene-copy-active', sceneCopyMode(b));
    const modeSwitch = $('scene-panel-switch');
    modeSwitch.hidden = !hasSceneCopy(b);
    modeSwitch.querySelectorAll('input').forEach(input => { input.checked = input.value === scenePanel; });
    grid.innerHTML = '';
    for (const [label, view] of entries) {
      const editableScene = free && sceneMode(view);
      const editing = !free || editableScene;
      const col = document.createElement('div');
      col.className = 'canvas-col';
      const title = document.createElement('div');
      title.className = 'canvas-label';
      title.textContent = label;
      col.appendChild(title);
      const wrap = document.createElement('div');
      wrap.className = 'paper-wrap' + (grayscale ? ' grayscale' : '') + (editableScene ? ' scene-editable' : '');
      wrap.dataset.direction = view.hierarchy.direction;
      wrap.style.width = (a4Preview ? view.mm / 210 * 100 : zoom * 100) + '%';
      // Scene selection stays in place while handling the two clicks of inline editing.
      const selectedPath = editableScene && !editor && !drag ? null : selected;
      const svg = C.renderBoardSVG(view, {editing, selectedPath, showChecks:b.showChecks, grayscale:false});
      if (typeof svg === 'string') wrap.innerHTML = svg;
      else wrap.appendChild(svg);
      if (editableScene) decorateSceneCanvas(wrap);
      if (a4Preview) {
        const sheet = document.createElement('div');
        sheet.className = 'a4-sheet';
        sheet.style.width = (zoom * 100) + '%';
        sheet.style.maxWidth = Math.round(794 * zoom) + 'px';
        sheet.appendChild(wrap);
        col.appendChild(sheet);
      } else col.appendChild(wrap);
      grid.appendChild(col);
    }
    if (free) {
      syncSceneSelection();
      updateSceneTextOverflow();
    }
    syncEditorialExportControls();
    $('canvas-help').textContent = sceneCopyMode(b) ? '문구를 클릭하여 선택' :
      free ? '요소를 끌어 이동 · 모서리를 끌어 크기 조절' : '두 번 눌러 편집 · 핀치/⌘스크롤 확대·축소';
    try {
      const m = C.analyzePrintMetrics(b, grid.querySelector('svg'));
      $('metrics').innerHTML = `인쇄 예상 · ${{mini:'미니',medium:'중폭',full:'전폭'}[m.tier] || ''} · ${Number(m.widthMm).toFixed(1)} × ${Number(m.heightMm).toFixed(1)} mm · ${m.pxW} × ${m.pxH} px · 최소 글자 ${Number(m.minFontPt).toFixed(1)} pt · 최소 선 ${Number(m.minStrokePt).toFixed(2)} pt${m.warnings.length ? `<div class="warning">${m.warnings.map(esc).join(' · ')}</div>` : ''}`;
    } catch (_) { $('metrics').textContent = '인쇄 가독성을 계산할 수 없습니다.'; }
    $('zoom').textContent = Math.round(zoom * 100) + '%';
    $('compare').setAttribute('aria-pressed', String(compare));
    $('a4-preview').setAttribute('aria-pressed', String(a4Preview));
    $('undo').disabled = !undo.length;
    $('redo').disabled = !redo.length;
  }
  function setZoom(nextZoom, clientX, clientY) {
    if (editor) finishEdit(true);
    const area = $('canvas-area');
    const prevZoom = zoom;
    const clamped = Number(Math.min(4, Math.max(0.25, Number(nextZoom) || 1)).toFixed(3));
    if (Math.abs(clamped - prevZoom) < 5e-4) { const z = $('zoom'); if (z) z.textContent = Math.round(zoom * 100) + '%'; return; }
    const rect = area ? area.getBoundingClientRect() : null;
    const localX = rect && Number.isFinite(clientX) ? clientX - rect.left : (rect ? rect.width / 2 : 0);
    const localY = rect && Number.isFinite(clientY) ? clientY - rect.top : (rect ? rect.height / 2 : 0);
    const prevLeft = area ? area.scrollLeft : 0;
    const prevTop = area ? area.scrollTop : 0;
    zoom = clamped;
    if (a4Preview) {
      document.querySelectorAll('#canvas-grid .a4-sheet').forEach(sheet => { sheet.style.width = (zoom * 100) + '%'; sheet.style.maxWidth = Math.round(794 * zoom) + 'px'; });
    } else {
      document.querySelectorAll('#canvas-grid .paper-wrap').forEach(wrap => { wrap.style.width = (zoom * 100) + '%'; });
    }
    renderSceneResizeHandle();
    const label = $('zoom');
    if (label) label.textContent = Math.round(zoom * 100) + '%';
    if (area) {
      const ratio = zoom / prevZoom;
      area.scrollLeft = Math.max(0, (prevLeft + localX) * ratio - localX);
      area.scrollTop = Math.max(0, (prevTop + localY) * ratio - localY);
    }
  }
  function render() { renderTabs(); $('structure').innerHTML=structure(); $('inspector').innerHTML=inspector(); renderCanvas(); }
  function renderLive() { renderCanvas(); }
  function restore(from,to) { if(!from.length)return; to.push(snapshot()); project=from.pop(); selected=null; persist(); render(); }
  function template(name) { const id=uid('i'); const entries={step:{id,code:'',title:'새 단계',items:[],badge:'',status:'normal'},pillar:{id,title:'새 원칙',metric:'',desc:'',status:'normal'},group:{id,title:'새 그룹',mono:'',span:1,tone:'white',items:[]},bentoItem:{id,text:'새 항목',sub:'',status:'normal'},diagramNode:{id,title:'새 노드',sub:'',status:'normal'},column:{key:id,label:'새 열',align:'left',widthWeight:1},row:{id,group:'',cells:board().hybrid.columns.map(()=>''),status:'normal'},node:{id,parent:null,label:'새 노드',desc:'',w:184,font:16,tone:'auto',offset:{right:[0,0],down:[0,0]}},edge:{id,from:board().hierarchy.nodes[0]?.id||'',to:board().hierarchy.nodes[1]?.id||board().hierarchy.nodes[0]?.id||'',label:'',fromPort:'s',toPort:'s',dash:'solid',arrow:'end'},kpiPillar:{id,title:'새 영역',sub:'',status:'normal'},leftStep:{id,title:'새 단계',sub:'',status:'normal'},note:{id,text:'확인 필요',status:'check'},block:{id,title:'새 블록',lines:[],status:'normal'},kpi:{id,label:'새 지표',value:'',status:'normal'},quadrant:{id,code:'',title:'새 사분면',items:[],tone:'white',status:'normal'},pair:{id,category:'',leftTitle:'',leftDesc:'',rightTitle:'',rightDesc:'',badge:'',status:'normal'},cycleNode:{id,code:'',title:'새 노드',desc:'',status:'normal'}}; return entries[name]; }
  function sceneTextEdit(path) {
    const picked = sceneItem(path);
    if (!picked) return null;
    const {collection, key} = picked;
    if (collection === 'nodes' && ['title','body'].includes(key)) return picked;
    return collection === 'edges' && key === 'label' ? picked : null;
  }

  function beginEdit(hit) {
    finishEdit(true);
    const path = hit.dataset.path;
    const sceneField = sceneTextEdit(path);
    const value = get(board(), path);
    if (activeScene() ? !sceneField : value === undefined) return;
    selected = path;
    const rect = hit.getBoundingClientRect();
    const wrap = document.createElement('div');
    const text = document.createElement('textarea');
    wrap.className = 'inline-editor-wrap';
    wrap.style.left = Math.max(0, rect.left) + 'px';
    wrap.style.top = Math.max(0, rect.top) + 'px';
    wrap.style.width = Math.max(160, rect.width) + 'px';
    wrap.style.height = Math.max(55, rect.height) + 'px';
    text.value = Array.isArray(value) ? value.join('\n') : String(value ?? '');
    text.setAttribute('aria-label', '캔버스 문구 수정');
    if (sceneField) text.maxLength = sceneTextLimits[sceneField.key];
    wrap.appendChild(text);
    document.body.appendChild(wrap);
    const mode = sceneField?.collection === 'nodes' ? 'multiline' : hit.dataset.editMode || 'text';
    editor = {wrap, text, path, mode, before:snapshot()};
    text.addEventListener('input', () => {
      if (!editor) return;
      if (sceneField) sceneField.item[sceneField.key] = text.value;
      else set(board(), path, mode === 'lines' ? text.value.split('\n') : text.value);
      renderLive();
    });
    text.addEventListener('keydown', e => {
      if (e.isComposing) return;
      if (e.key === 'Escape') { e.preventDefault(); finishEdit(false); }
      else if (e.key === 'Enter' && (e.metaKey || e.ctrlKey || (mode === 'text' && !e.shiftKey))) {
        e.preventDefault();
        finishEdit(true);
      }
    });
    text.addEventListener('blur', () => finishEdit(true));
    text.focus();
    text.select();
  }

  function finishEdit(commit) { if(!editor)return; const ed=editor;editor=null;ed.wrap.remove();if(commit)remember(ed.before);else project=ed.before;render(); }
  function valueChange(el) { const path=el.dataset.path;if(!path)return;
    if (path === 'scene.height' || sceneItem(path)) { sceneValueChange(el); return; }
    if (Object.hasOwn(cardTypography, path)) {
      if (!Object.hasOwn(cardTypography[path], el.value)) return;
      change(() => { board()[path] = el.value; });
      $('inspector').querySelector(`[data-path="${path}"]`)?.focus({preventScroll:true});
      return;
    }
    let value=el.type==='checkbox'?el.checked:el.dataset.type==='lines'?el.value.split('\n'):el.value; if(path==='scaleMode')value=el.checked?'compact':'normal'; const old=get(board(),path);if(typeof old==='number') value=Number(value);if(path==='mm')value=Math.min(350,Math.max(60,Number(value)||160));if(path.endsWith('.parent')){if(!value)value=null;const index=Number(path.split('.')[2]), nodes=board().hierarchy.nodes, id=nodes[index]?.id;let parent=value;const seen=new Set();while(parent){if(parent===id||seen.has(parent)){alert('상위 노드를 순환 구조로 연결할 수 없습니다.');render();return;}seen.add(parent);parent=nodes.find(n=>n.id===parent)?.parent;}} change(()=>set(board(),path,value)); }
  function selectHit(hit) { const p=hit.dataset.path;if(!p)return;selected=p;document.querySelectorAll('.paper-wrap [data-hit]').forEach(el=>el.classList.toggle('hit-selected',el.dataset.path===p));$('structure').innerHTML=structure();$('inspector').innerHTML=inspector(); }
  function sceneValueChange(el) {
    const scene = activeScene();
    if (!scene) return;
    const path = el.dataset.path;
    const picked = sceneItem(path);
    const [scope, graphicKey, axis] = picked?.key?.split('.') || [];
    const graphic = scope === 'graphic';
    const owner = graphic ? picked.item.graphic : picked?.item || scene;
    if (!owner) return;
    const key = graphic ? graphicKey : scope || 'height';
    const current = axis === undefined ? owner[key] : (owner[key] ?? lineEndpoints[key])[axis];
    if (key === 'icon' && el.value && !Object.hasOwn(C.ICONS || {}, el.value)) return;
    let value = el.value;
    if (el.hasAttribute('data-scene-number')) {
      const [min, max] = sceneNumberBounds(path);
      if (Number.isFinite(el.valueAsNumber)) value = clamp(el.valueAsNumber, min, max);
      else if (!el.validity.badInput && el.value === '' && el.hasAttribute('data-scene-optional')) value = undefined;
      else value = current ?? (key === 'titleSize' ? 18 : 16);
      el.value = value ?? '';
    } else if (el.hasAttribute('data-scene-color')) {
      value = value.trim();
      const noPaint = graphic && value.toLowerCase() === 'none';
      const valid = !value || noPaint || isSceneHex(value);
      el.setAttribute('aria-invalid', String(!valid));
      const error = $('scene-color-error');
      error.hidden = !el.closest('.scene-inspector').querySelector('[data-scene-color][aria-invalid="true"]');
      error.textContent = error.hidden ? '' : graphic
        ? '#RRGGBB 또는 none을 입력하세요.'
        : '#RRGGBB를 입력하거나 비워 두세요.';
      if (!valid) return;
      value = noPaint ? 'none' : value.toUpperCase() || undefined;
      el.value = value ?? '';
      const picker = el.closest('.scene-color-control').querySelector('[data-scene-color-picker]');
      picker.value = ([value, el.placeholder].find(isSceneHex) || '#176255').toLowerCase();
    } else if (key === 'fontWeight' && graphic) {
      value = Number(value);
      if (!graphicFontWeights.includes(value)) return;
    } else if (key === 'halo' && picked?.collection === 'edges') {
      value = value === '' ? undefined : value === 'true';
    } else if (key === 'via' || key === 'labelAt') {
      const lines = value.trim().split('\n').map(line => line.trim()).filter(Boolean);
      const points = lines.map(line => line.split(',').map(part => part.trim()));
      const many = key === 'via';
      const limit = many ? 12 : 1;
      const valid = points.length <= limit && points.every(point => point.length === 2 &&
        point.every((coord, i) => /^[-+]?(?:\d+(?:\.\d*)?|\.\d+)$/.test(coord) &&
          Number(coord) >= 0 && Number(coord) <= (i === 0 ? scene.width : scene.height)));
      const error = $(many ? 'scene-route-error' : 'scene-label-error');
      error.hidden = valid;
      error.textContent = valid ? '' : `X는 0–${scene.width}, Y는 0–${scene.height} 사이여야 합니다. 한 줄에 X, Y를 입력하세요.`;
      el.setAttribute('aria-invalid', String(!valid));
      if (!valid) return;
      const pairs = points.map(point => point.map(Number));
      value = many ? pairs : pairs[0] || null;
    } else if (key === 'from' || key === 'to') {
      if (!scene.nodes.some(node => node.id === value) || value === owner[key === 'from' ? 'to' : 'from']) {
        el.value = owner[key];
        status('시작 노드와 끝 노드는 서로 달라야 합니다.', true);
        return;
      }
      status('');
    } else if (Object.hasOwn(sceneTextLimits, key)) {
      value = value.slice(0, sceneTextLimits[key]);
      el.value = value;
    }

    if (key === 'icon' && !value) value = undefined;
    if (JSON.stringify(current) === JSON.stringify(value)) return;
    const before = snapshot();
    if (axis !== undefined) {
      const points = (owner[key] ?? lineEndpoints[key]).slice();
      points[axis] = value;
      owner[key] = points;
    } else if (value === undefined) delete owner[key];
    else owner[key] = value;
    remember(before);
    // Preserve the tab order and focus while a field commits on blur.
    mount.querySelectorAll('[data-scene-number]').forEach(input => {
      const [min, max] = sceneNumberBounds(input.dataset.path);
      input.min = String(min);
      input.max = String(max);
    });
    if (['title','from','to'].includes(key)) {
      $('structure').querySelectorAll('[data-action="scene-select"]').forEach(button => {
        const item = sceneItem(button.dataset.path);
        button.querySelector('.scene-index-name').textContent = sceneName(item.item, item.collection);
      });
    }
    const boardColors = $('scene-board-colors');
    if (boardColors && el.hasAttribute('data-scene-color')) boardColors.innerHTML = sceneBoardColors(scene);
    if (key === 'title') {
      filterSceneCopy();
      const input = $('scene-copy-text');
      if (input?.dataset.path === path && input !== el) input.value = value;
      const inspectorInput = $('inspector').querySelector(`textarea[data-path="${path}"]`);
      if (inspectorInput && inspectorInput !== el) inspectorInput.value = value;
    }
    if (scenePointer) scenePointer.redraw = true;
    else renderCanvas();
  }

  function uniqueSceneId(scene, prefix) {
    let id;
    do { id = uid(prefix); }
    while (C.hasPrivate(id) || scene.nodes.some(n => n.id === id) || scene.edges.some(e => e.id === id));
    return id;
  }

  function addSceneNode(kind) {
    const scene = activeScene();
    if (!scene || scene.nodes.length >= sceneCapacity.nodes || typeof C.createSceneNode !== 'function') return;
    const graphic = kind && Object.hasOwn(sceneGraphicKinds, kind) ? C.createGraphic?.(kind) : undefined;
    if (kind && !graphic) return;
    const [w, h] = ({text:[232, 72], rect:[112, 64], ellipse:[64, 64], line:[160, 24]})[kind] || [268, 88];
    const title = kind === 'text' ? '새 글상자' : graphic ? '' : '새 노드';
    const inset = 18, gap = 28;
    let location;
    for (let y = inset; !location && y + h + inset <= 1800; y += graphic ? 28 : h + gap) {
      for (const x of [inset, scene.width - inset - w]) {
        if (!scene.nodes.some(n => x < n.x + n.w + 10 && x + w + 10 > n.x && y < n.y + n.h + 10 && y + h + 10 > n.y)) {
          location = {x, y};
          break;
        }
      }
    }
    location ||= {x:inset, y:inset};
    change(() => {
      scenePanel = 'layout';
      scene.height = Math.max(scene.height, location.y + h + inset);
      scene.nodes.push(C.createSceneNode({
        id:uniqueSceneId(scene, 'n'), ...location, w, h, title, ...(graphic ? {graphic} : {})
      }));
      selected = `scene.nodes.${scene.nodes.length - 1}`;
    });
    $('inspector').scrollTop = 0;
    $('inspector').querySelector(!graphic || kind === 'text' ? 'textarea' : '[data-scene-number]')?.focus({preventScroll:true});
  }

  function updateSceneDestinations(preferred) {
    const from = $('scene-from').value;
    const nodes = sceneNodeOptions();
    delete nodes[from];
    $('scene-to').innerHTML = options(nodes, preferred);
  }

  function openSceneConnection() {
    const scene = activeScene();
    if (!scene || scene.nodes.length < 2 || scene.edges.length >= sceneCapacity.edges) return;
    const picked = sceneItem();
    $('scene-from').innerHTML = options(sceneNodeOptions(), picked?.collection === 'nodes' ? picked.item.id : '');
    updateSceneDestinations();
    $('scene-connect-dialog').showModal();
    $('scene-from').focus();
  }

  function addSceneConnection(e) {
    e.preventDefault();
    const scene = activeScene();
    if (!scene || scene.edges.length >= sceneCapacity.edges) return;
    const from = $('scene-from').value;
    const to = $('scene-to').value;
    if (from === to || ![from, to].every(id => scene.nodes.some(node => node.id === id))) return;
    change(() => {
      scene.edges.push({id:uniqueSceneId(scene, 'e'), from, to, fromPort:'auto', toPort:'auto', via:[], style:'solid', tone:'blue', label:'', labelAt:null});
      selected = `scene.edges.${scene.edges.length - 1}`;
    });
    $('scene-connect-dialog').close();
    $('inspector').scrollTop = 0;
    $('inspector').querySelector('select')?.focus({preventScroll:true});
  }

  function sceneAction(action, el, keyboard) {
    if (!action.startsWith('scene-')) return false;
    finishEdit(true);
    const b = board();
    const scene = activeScene();
    switch (action) {
      case 'scene-mode':
        change(() => {
          if (b.scene) b.scene.enabled = !scene;
          else if (typeof C.createScene === 'function') b.scene = C.createScene(b);
          selected = null;
        });
        $('structure').querySelector('[data-action="scene-mode"]')?.focus();
        break;
      case 'scene-add-node': addSceneNode(); break;
      case 'scene-add-graphic': addSceneNode($('scene-graphic-kind')?.value); break;
      case 'scene-duplicate-node':
      case 'scene-backward':
      case 'scene-forward':
        arrangeScene(action);
        break;
      case 'scene-connect': openSceneConnection(); break;
      case 'scene-connect-close': $('scene-connect-dialog').close(); break;
      case 'scene-select': chooseScene(el.dataset.path, keyboard); break;
      case 'scene-copy-select': openSceneCopy(el.dataset.path); break;
      case 'scene-copy-apply': {
        const input = $('scene-copy-text');
        if (input) sceneValueChange(input);
        break;
      }
      case 'scene-remove': {
        const picked = sceneItem(el.dataset.path);
        if (!picked) break;
        change(() => {
          const {collection, item} = picked;
          scene[collection] = scene[collection].filter(other => other !== item);
          if (collection === 'nodes') scene.edges = scene.edges.filter(edge => edge.from !== item.id && edge.to !== item.id);
          selected = null;
        });
        $('structure').querySelector('[data-action="scene-add-node"]:enabled')?.focus();
        break;
      }
      default: return false;
    }
    return true;
  }

  const isSceneFrame = C.isSceneFrame || (node => !node.graphic && node.style === 'frame');

  function arrangementActions(item) {
    const scene = activeScene();
    const peers = scene.nodes.filter(node => isSceneFrame(node) === isSceneFrame(item));
    const layer = peers.indexOf(item);
    return `<div class="scene-actions scene-arrangement">
      <button type="button" data-action="scene-duplicate-node"${scene.nodes.length >= sceneCapacity.nodes ? ' disabled' : ''}>복제</button>
      <button type="button" data-action="scene-backward"${layer <= 0 ? ' disabled' : ''}>한 겹 뒤로</button>
      <button type="button" data-action="scene-forward"${layer >= peers.length - 1 ? ' disabled' : ''}>한 겹 앞으로</button>
    </div><p class="muted">캔버스에서 방향키로 이동합니다. Shift를 누르면 10단위씩 이동합니다.</p>`;
  }

  function arrangeScene(action) {
    const picked = sceneItem();
    if (picked?.collection !== 'nodes') return;
    const scene = activeScene();
    const current = scene.nodes.indexOf(picked.item);
    if (action === 'scene-duplicate-node') {
      if (scene.nodes.length >= sceneCapacity.nodes) return;
      change(() => {
        const node = copy(picked.item);
        Object.assign(node, {id:uniqueSceneId(scene, 'n'),
          x:clamp(node.x + 14, 0, scene.width - node.w), y:clamp(node.y + 14, 0, scene.height - node.h)});
        scene.nodes.push(node);
        selected = `scene.nodes.${scene.nodes.length - 1}`;
      });
      $('inspector').querySelector('[data-scene-number]')?.focus({preventScroll:true});
      return;
    }
    const stride = action === 'scene-backward' ? -1 : 1;
    const isFrame = isSceneFrame(picked.item);
    let neighbor = current + stride;
    while (scene.nodes[neighbor] && isSceneFrame(scene.nodes[neighbor]) !== isFrame) neighbor += stride;
    if (!scene.nodes[neighbor]) return;
    change(() => {
      [scene.nodes[current], scene.nodes[neighbor]] = [scene.nodes[neighbor], scene.nodes[current]];
      selected = `scene.nodes.${neighbor}`;
    });
    $('inspector').querySelector('[data-scene-number]')?.focus({preventScroll:true});
  }

  function nudgeScene(event) {
    if (event.ctrlKey || event.metaKey || event.altKey || event.isComposing) return;
    const movement = {ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]}[event.key];
    const el = event.target.closest('[data-scene-node]');
    if (!movement || !el) return;
    const picked = sceneItem(sceneElementPath(el));
    if (!picked) return;
    const {item} = picked;
    const scene = activeScene();
    const multiplier = event.shiftKey ? 10 : 1;
    event.preventDefault();
    change(() => {
      item.x = clamp(Math.round((item.x + movement[0] * multiplier) * 100) / 100, 0, scene.width - item.w);
      item.y = clamp(Math.round((item.y + movement[1] * multiplier) * 100) / 100, 0, scene.height - item.h);
      selected = picked.path;
    });
    [...$('canvas-grid').querySelectorAll('[data-scene-node]')].find(node => node.dataset.sceneNode === item.id)?.focus({preventScroll:true});
  }


  function startDrag(e) {
    if (e.button !== 0 || e.isPrimary === false || drag || editor) return;
    const free = !!activeScene();
    const resize = free && e.target.closest('[data-scene-resize]');
    const target = free ? resize || e.target.closest('.scene-editable [data-scene-node]') : e.target.closest('[data-draggable="1"]');
    if (!target || (!free && board().kind !== 'hierarchy')) return;
    const wrap = target.closest('.paper-wrap');
    const matrix = wrap.querySelector('svg')?.getScreenCTM();
    if (!matrix) return;
    const common = {id:e.pointerId, startX:e.clientX, startY:e.clientY, inverse:matrix.inverse(), moved:false};
    if (free) {
      const path = resize ? resize.dataset.sceneResize : sceneElementPath(target);
      const picked = sceneItem(path);
      if (picked) drag = {...common, path, item:picked.item, previousSelection:selected, axes:resize ? ['w','h'] : ['x','y']};
      return;
    }
    const node = board().hierarchy.nodes.find(n => n.id === target.dataset.nodeId);
    if (!node) return;
    const shown = wrap.dataset.direction;
    const dir = shown === 'pyramid' ? 'down' : shown;
    drag = {...common, nodeId:node.id, dir, original:(node.offset?.[dir] || [0,0]).slice(), before:snapshot()};
    target.setPointerCapture(e.pointerId);
    e.preventDefault();
  }

  function moveDrag(e) {
    if (!drag || e.pointerId !== drag.id) return;
    const dx = e.clientX - drag.startX, dy = e.clientY - drag.startY;
    if (Math.hypot(dx, dy) < 3 && !drag.moved) return;
    const m = drag.inverse;
    const deltaX = dx * m.a + dy * m.c;
    const deltaY = dx * m.b + dy * m.d;
    if (drag.path) {
      const scene = activeScene();
      if (!scene || !scene.nodes.includes(drag.item)) return;
      if (!drag.moved) {
        drag.before = snapshot();
        drag.original = drag.axes.map(key => drag.item[key]);
        selected = drag.path;
        const grid = $('canvas-grid');
        // The grid survives redraws while the SVG elements are replaced.
        grid.setPointerCapture(e.pointerId);
        grid.classList.add('scene-dragging');
        syncSceneSelection();
        $('inspector').innerHTML = inspector();
        $('inspector').scrollTop = 0;
      }
      const deltas = [deltaX, deltaY];
      drag.axes.forEach((key, axis) => {
        const path = drag.path + '.' + key;
        const [min, max] = sceneNumberBounds(path);
        drag.item[key] = clamp(Math.round((drag.original[axis] + deltas[axis]) * 100) / 100, min, max);
        $('inspector').querySelector(`[data-path="${path}"]`).value = drag.item[key];
      });
    } else {
      const n = board().hierarchy.nodes.find(node => node.id === drag.nodeId);
      if (!n) return;
      n.offset ||= {right:[0,0], down:[0,0]};
      n.offset[drag.dir] = [drag.original[0] + deltaX, drag.original[1] + deltaY];
    }
    drag.moved = true;
    renderLive();
  }

  function endDrag(e, cancel) {
    if (!drag || e.pointerId !== drag.id) return;
    const d = drag;
    drag = null;
    if (d.path && !d.moved) return;
    if (d.path) {
      const grid = $('canvas-grid');
      grid.classList.remove('scene-dragging');
      // On pointerup, implicit release preserves the capture target for click dispatch.
      if (cancel && grid.hasPointerCapture(d.id)) grid.releasePointerCapture(d.id);
    }
    if (cancel) {
      project = d.before;
      if (d.path) selected = d.previousSelection;
    } else if (d.moved) remember(d.before);
    render();
  }

  function doAction(action, el) { const b=board(); if(action==='switch'){finishEdit(true);project.activeBoardId=el.dataset.id;selected=null;persist();render();} else if(action==='new'||action==='gallery'){finishEdit(true);if(action==='gallery'&&reportExamples.length)galleryFilter=reportFilter;$('empty-kind-select').value=b.kind;renderGallery();$('template-dialog').showModal();} else if(action==='close-gallery'){$('template-dialog').close();} else if(action==='toggle-theme'){theme=theme==='dark'?'light':'dark';applyTheme();} else if(action==='lock'){lockApp();} else if(action==='tpl-filter'){galleryFilter=el.dataset.filter;renderGallery();} else if(action==='create-empty'){const kind=$('empty-kind-select').value;if(!Object.hasOwn(kinds,kind))return;change(()=>{const n=C.createEmptyBoard(kind,'새 도식');applyProjectStyleToBoard(n);n.id=uid('b');project.boards.push(n);project.activeBoardId=n.id;selected=null;});$('template-dialog').close();} else if(action==='tpl-new'||action==='tpl-replace'){const tpl=galleryTemplates.find(t=>t.id===el.dataset.tplId);if(!tpl)return;if(action==='tpl-replace'&&!confirm('현재 보드에 예시를 적용할까요?'))return;change(()=>{const n=copy(tpl.board);if(reportExamples.includes(tpl))scenePanel='copy';if(action==='tpl-new'){n.id=uid('b');project.boards.push(n);project.activeBoardId=n.id;}else{n.id=b.id;project.boards[project.boards.indexOf(b)]=n;}selected=null;});$('template-dialog').close();} else if(action==='duplicate'){change(()=>{const n=copy(b);n.id=uid('b');n.title+=' 복사';project.boards.push(n);project.activeBoardId=n.id;selected=null;});} else if(action==='delete'){if(project.boards.length===1){alert('보드는 하나 이상 남아 있어야 합니다.');return;}if(confirm('현재 보드를 삭제할까요?'))change(()=>{project.boards=project.boards.filter(x=>x.id!==b.id);project.activeBoardId=project.boards[0].id;selected=null;});} else if(action==='reset'){if(confirm('프로젝트를 초기 상태로 되돌릴까요?'))change(()=>{project=starterProject();selected=null;scenePanel='copy';});} else if(action==='add'){if(el.dataset.template==='edge'&&b.hierarchy.nodes.length<2){alert('연결하려면 노드가 두 개 이상 필요합니다.');return;}change(()=>{const arr=get(b,el.dataset.array);arr.push(template(el.dataset.template));if(el.dataset.template==='column')b.hybrid.rows.forEach(r=>r.cells.push(''));});} else if(['remove','up','down'].includes(action)){const path=el.dataset.path,parts=path.split('.'),i=Number(parts.pop()),arr=get(b,parts.join('.'));if(!Array.isArray(arr))return;const j=action==='up'?i-1:i+1;if(action!=='remove'&&(j<0||j>=arr.length))return;change(()=>{if(action==='remove'){if(parts.join('.')==='hierarchy.nodes'){const id=arr[i].id;b.hierarchy.edges=b.hierarchy.edges.filter(e=>e.from!==id&&e.to!==id);b.hierarchy.nodes.forEach(n=>{if(n.parent===id)n.parent=null;});}arr.splice(i,1);if(parts.join('.')==='hybrid.columns')b.hybrid.rows.forEach(r=>r.cells.splice(i,1));}else{[arr[i],arr[j]]=[arr[j],arr[i]];if(parts.join('.')==='hybrid.columns')b.hybrid.rows.forEach(r=>{[r.cells[i],r.cells[j]]=[r.cells[j],r.cells[i]];});}selected=null;});} else if(action==='a4-preview'){a4Preview=!a4Preview;renderCanvas();} else if(action==='compare'){compare=!compare;renderCanvas();} else if(action==='undo')restore(undo,redo);else if(action==='redo')restore(redo,undo);else if(action==='plus'||action==='minus'||action==='fit'){setZoom(action==='fit'?1:zoom+(action==='plus'?.1:-.1));} else if(action==='open')openOriginal();else if(action==='save')saveProject(false);else if(action==='save-as')saveProject(true);else if(action==='v4'){finishEdit(true);if(screen())jsonDownload(C.exportBoardToV4(board()),'diff.plate_v4호환.json');}else if(action==='draft'){$('draft-kind').value=b.kind;$('draft-palette').value=project.printStyle?.palette || b.palette;$('draft-dialog').showModal();}else if(action==='close-draft')$('draft-dialog').close();else if(action==='draft-new'||action==='draft-replace'){const text=$('draft-text').value;if(!text.trim()){alert('초안 내용을 입력해 주세요.');return;}if(C.hasPrivate(text)||C.hasPrivate($('draft-title').value)){alert('개인정보 형식 후보를 확인해 주세요.');return;}if(action==='draft-replace'&&!confirm('현재 보드에 초안을 덮어쓸까요?'))return;try{change(()=>{const opts={kind:$('draft-kind').value,palette:$('draft-palette').value,title:$('draft-title').value||'새 도식'};if(action==='draft-replace')opts.baseBoard=copy(b);const n=C.parseOutlineToBoard(text,opts);if(action==='draft-new'){applyProjectStyleToBoard(n);n.palette=opts.palette;n.id=uid('b');project.boards.push(n);project.activeBoardId=n.id;}else{n.id=b.id;project.boards[project.boards.indexOf(b)]=n;}selected=null;});$('draft-dialog').close();}catch(e){alert('초안을 만들지 못했습니다: '+e.message);}} else if(action==='revision'){if(confirm('현재 그림을 수정 전 기준으로 저장하고 수정본을 시작할까요?'))change(()=>{b.mailBase=copy(b);b.mailBase.mailBase=null;b.mailBase.mailDraft=null;b.mailDraft=null;b.revision=(b.revision||1)+1;});} else if(action==='mail'){const m=C.buildRevisionMail(b);$('mail-subject').value=m.subject;$('mail-body').value=m.body;$('mail-status').textContent='';$('mail-dialog').showModal();}else if(action==='close-mail')$('mail-dialog').close();else if(action==='copy-subject'||action==='copy-body'){const input=$(action==='copy-subject'?'mail-subject':'mail-body');input.select();const done=()=>{$('mail-status').textContent='복사했습니다.';};if(navigator.clipboard&&window.isSecureContext)navigator.clipboard.writeText(input.value).then(done,()=>{$('mail-status').textContent='직접 선택해 복사해 주세요.';});else{try{document.execCommand('copy')?done():$('mail-status').textContent='직접 선택해 복사해 주세요.';}catch(_){$('mail-status').textContent='직접 선택해 복사해 주세요.';}}}else if(['svg','png','print'].includes(action)) exportBoard(action); }

  function exportBoard(action) {
    finishEdit(true);
    const current = board();
    if (editorialExportMessage(current) || !screen()) return;
    const svg = C.renderBoardSVG(current, {editing:false, showChecks:current.showChecks});
    if (svg.hasAttribute('data-scene-overflow')) {
      status('인쇄 점검에서 해당 보드를 확인하고 글상자나 카드의 크기 또는 문구를 조정해 주세요.', true);
      return;
    }
    if (action === 'png') {
      status('PNG를 만들고 있습니다.');
      C.exportBoardPNG(current, svg).then(result => {
        download(result.blob, 'diff.plate_도식.png');
        status(`PNG ${result.widthPx} × ${result.heightPx} px 저장 완료`);
      }).catch(error => status('PNG 출력 실패: ' + error.message, true));
    } else {
      const artwork = C.serializeSVGForExport(current, svg);
      if (action === 'svg') download(new Blob([artwork], {type:'image/svg+xml;charset=utf-8'}), 'diff.plate_도식.svg');
      else {
        $('print-sheet').innerHTML = artwork.replace(/^<\?xml[^>]*>/, '');
        window.print();
      }
    }
  }

  function installSceneEditing() {
    mount.insertAdjacentHTML('beforeend', sceneConnectionDialog());
    $('scene-connect-form').addEventListener('submit', addSceneConnection);
    $('scene-from').addEventListener('change', () => updateSceneDestinations($('scene-to').value));

    const grid = $('canvas-grid');
    mount.addEventListener('pointerdown', e => {
      if (editor && activeScene() && e.button === 0 &&
          e.target.closest('.scene-editable, [data-action^="scene-"]')) e.preventDefault();
    });
    grid.addEventListener('keydown', e => {
      if (!e.target.closest('.scene-editable')) return;
      if (!sceneCopyMode()) nudgeScene(e);
      if (e.isComposing || !['Enter', ' '].includes(e.key)) return;
      const path = sceneElementPath(e.target);
      if (!path) return;
      e.preventDefault();
      chooseScene(path, true);
    });
    grid.addEventListener('pointerdown', e => {
      if (e.button === 0 && e.isPrimary && e.target.closest('.scene-editable') &&
          document.activeElement?.matches('.side [data-path^="scene."]')) {
        scenePointer = {id:e.pointerId, redraw:false};
      }
      if (!sceneCopyMode()) startDrag(e);
    });
    function endCanvasPointer(e, cancel) {
      if (scenePointer?.id === e.pointerId) {
        // Keep the SVG target alive until the click after an inspector field loses focus.
        if (scenePointer.redraw && !drag?.moved) setTimeout(() => { if (!drag?.moved) renderCanvas(); }, 0);
        scenePointer = null;
      }
      endDrag(e, cancel);
    }
    window.addEventListener('pointermove', moveDrag);
    window.addEventListener('pointerup', e => endCanvasPointer(e, false));
    window.addEventListener('pointercancel', e => endCanvasPointer(e, true));
  }

  let unlocked = false, appBooted = false;
  const gate = document.createElement('div');
  gate.id = 'auth-gate';
  gate.innerHTML = `<main class="auth-shell"><section class="auth-panel" aria-label="diff.plate 로그인"><div class="auth-brand-lockup"><div class="auth-brand-mark" role="img" aria-label="diff.plate">${WORDMARK_LIGHT}</div></div><form id="authForm" class="auth-form" novalidate><div class="auth-controls"><label class="auth-field" for="passcodeInput"><span class="auth-visually-hidden">비밀번호</span><span class="auth-input-wrap"><input id="passcodeInput" type="password" inputmode="numeric" autocomplete="one-time-code" maxlength="12" placeholder="PASSCODE" required><button type="button" id="passcodeToggle" class="auth-eye" aria-label="비밀번호 보기" aria-pressed="false"><svg id="eyeShow" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><ellipse cx="12" cy="12" rx="9" ry="5"/><circle cx="12" cy="12" r="3"/></svg><svg id="eyeHide" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" hidden><ellipse cx="12" cy="12" rx="9" ry="5"/><circle cx="12" cy="12" r="3"/><line x1="4" y1="20" x2="20" y2="4"/></svg></button></span></label><button type="submit" id="authSubmit" class="auth-submit">로그인</button></div><p id="authStatus" class="auth-status" role="status" aria-live="polite"></p></form></section></main>`;
  mount.parentNode.insertBefore(gate, mount);
  const authForm = $('authForm'), passcodeInput = $('passcodeInput'), passcodeToggle = $('passcodeToggle');
  const eyeShow = $('eyeShow'), eyeHide = $('eyeHide'), authStatus = $('authStatus'), authPanel = gate.querySelector('.auth-panel');
  function setAuthStatus(msg, isError) { authStatus.textContent = msg; if (isError) authStatus.setAttribute('data-error', '1'); else authStatus.removeAttribute('data-error'); }
  const defaultMaxPrintHeight = 250;
  const styleKeys = ['palette', 'face', 'mm', 'dpi', 'cardPadding', 'cardLeading'];

  function applyProjectStyleToBoard(item) {
    if (!project.printStyle) return;
    for (const key of styleKeys) item[key] = project.printStyle[key];
  }

  function projectStyleDialog() {
    const paletteOptions = Object.fromEntries(Object.entries(C.PALETTES).map(([key, item]) => [key, item.label]));
    const faceOptions = Object.fromEntries(Object.entries(C.FACES).map(([key, item]) => [key, item.label]));
    return `<dialog id="project-style-dialog" class="dialog project-style-dialog" aria-labelledby="project-style-title">
      <form id="project-style-form">
        <header class="project-style-head">
          <div><h2 id="project-style-title">프로젝트 스타일과 인쇄 점검</h2>
          <p>공통 규격을 적용하고 실제 삽입 폭에서 모든 보드를 점검합니다.</p></div>
          <button type="button" data-project-action="close">닫기</button>
        </header>
        <div class="project-style-fields">
          <label>공통 팔레트<select name="palette">${options(paletteOptions, '')}</select></label>
          <label>공통 글꼴<select name="face">${options(faceOptions, '')}</select></label>
          <label>삽입 폭 (mm)<input type="number" name="mm" min="60" max="350" required></label>
          <label>PNG 해상도<select name="dpi">${options({150:'150 ppi',300:'300 ppi',600:'600 ppi'}, '')}</select></label>
          <label>카드 안전여백<select name="cardPadding"><option value="balanced">기본</option><option value="generous">넓게</option></select></label>
          <label>카드 행간<select name="cardLeading"><option value="tight">촘촘하게</option><option value="regular">여유 있게</option></select></label>
          <label>본문에 쓸 수 있는 높이 (mm)<input type="number" name="maxHeightMm" min="60" max="500" required></label>
        </div>
        <div class="project-style-buttons">
          <button type="button" data-project-action="preview">이 규격으로 점검</button>
          <button type="submit" class="primary">모든 보드에 공통 규격 적용</button>
        </div>
        <p class="project-style-status muted" role="status"></p>
        <div class="project-style-results" aria-label="장표별 인쇄 점검"></div>
      </form>
    </dialog>`;
  }

  function projectPrintValues() {
    const form = $('project-style-form');
    const vals = new FormData(form);
    return {
      palette: vals.get('palette'), face: vals.get('face'), mm: Number(vals.get('mm')),
      dpi: Number(vals.get('dpi')), cardPadding: vals.get('cardPadding'), cardLeading: vals.get('cardLeading'), maxHeightMm: Number(vals.get('maxHeightMm'))
    };
  }

  function refreshProjectPrintReport(theme, preview) {
    const rootDialog = $('project-style-dialog');
    const measure = project.boards.map(item => {
      const candidate = preview ? { ...item, ...Object.fromEntries(styleKeys.map(key => [key, theme[key]])) } : item;
      const svg = C.renderBoardSVG(candidate, { asString: true, forExport: true, includeNotices: false, includeFonts: false });
      const metrics = C.analyzePrintMetrics(candidate, svg);
      const issues = metrics.warnings.slice();
      if (metrics.heightMm > theme.maxHeightMm + .05) issues.push('본문 높이 초과');
      return {item, metrics, issues};
    });
    const issueCount = measure.filter(row => row.issues.length).length;
    rootDialog.querySelector('[role="status"]').textContent =
      `${preview ? '입력 규격 미리보기' : '현재 보드 규격'} · ${measure.length}장 중 ${issueCount}장 확인 필요`;
    rootDialog.querySelector('.project-style-results').innerHTML = `<table><thead><tr>
      <th scope="col">보드</th><th scope="col">폭 × 높이 (mm)</th><th scope="col">최소 글자</th><th scope="col">판정</th>
      </tr></thead><tbody>${measure.map(({item, metrics, issues}) => `<tr>
      <th scope="row"><button type="button" data-project-action="jump" data-id="${esc(item.id)}">${esc(item.title)}</button></th>
      <td>${metrics.widthMm.toFixed(1)} × ${metrics.heightMm.toFixed(1)}</td><td>${metrics.minFontPt.toFixed(1)} pt</td>
      <td class="${issues.length ? 'project-print-issue' : 'project-print-pass'}">${issues.length ? issues.map(esc).join('<br>') : '통과'}</td>
      </tr>`).join('')}</tbody></table>`;
  }

  function openProjectStyle() {
    finishEdit(true);
    const form = $('project-style-form');
    const theme = { cardPadding:'balanced', cardLeading:'tight',
      ...board(), maxHeightMm: defaultMaxPrintHeight, ...project.printStyle };
    for (const key of [...styleKeys, 'maxHeightMm']) form.elements.namedItem(key).value = theme[key];
    refreshProjectPrintReport(theme, false);
    $('project-style-dialog').showModal();
  }

  function installProjectStyle() {
    const form = $('project-style-form');
    form.addEventListener('submit', e => {
      e.preventDefault();
      if (!form.reportValidity()) return;
      const theme = projectPrintValues();
      change(() => {
        project.printStyle = theme;
        project.boards.forEach(applyProjectStyleToBoard);
      });
      refreshProjectPrintReport(theme, false);
    });
    mount.addEventListener('click', e => {
      const button = e.target.closest('[data-project-action]');
      if (!button) return;
      const action = button.dataset.projectAction;
      if (action === 'open') openProjectStyle();
      else if (action === 'close') $('project-style-dialog').close();
      else if (action === 'preview' && form.reportValidity()) refreshProjectPrintReport(projectPrintValues(), true);
      else if (action === 'jump') {
        $('project-style-dialog').close();
        doAction('switch', button);
        [...$('tabs').querySelectorAll('[role="tab"]')].find(tab => tab.dataset.id === button.dataset.id)?.focus();
      }
    });
  }

  function bootWorkbench() {
    if (appBooted) return;
    appBooted = true;
    shell();
    mount.insertAdjacentHTML('beforeend', projectStyleDialog());
    installProjectStyle();
    document.body.appendChild($('print-sheet'));
    installSceneEditing();
    mount.addEventListener('focusout', e => {
      if (e.target.matches('[data-scene-number]') && e.target.isConnected) sceneValueChange(e.target);
    });
    mount.addEventListener('keydown', e => {
      if (e.key !== 'Enter' || e.isComposing || !e.target.matches('[data-scene-number], [data-scene-color]')) return;
      e.preventDefault();
      sceneValueChange(e.target);
    });
    mount.addEventListener('click', e => {
      const button = e.target.closest('[data-action]');
      if (button) {
        if (!sceneAction(button.dataset.action, button, e.detail === 0)) doAction(button.dataset.action, button);
        return;
      }
      if (drag) return;
      const hit = e.target.closest('[data-hit][data-path]');
      if (e.target.closest('.scene-editable')) {
        if (e.target.closest('[data-scene-resize]')) return;
        const path = sceneElementPath(e.target);
        finishEdit(true);
        chooseScene(path);
      } else if (hit) selectHit(hit);
    });
    mount.addEventListener('dblclick', e => {
      const hit = e.target.closest('[data-hit][data-path]');
      if (hit) { e.preventDefault(); beginEdit(hit); }
    });
    mount.addEventListener('input', e => {
      if (e.target.id === 'scene-copy-search') filterSceneCopy();
    });
    mount.addEventListener('keydown', e => {
      if (e.isComposing || e.target.id !== 'scene-copy-text' || e.key !== 'Enter' || !(e.metaKey || e.ctrlKey)) return;
      e.preventDefault();
      sceneValueChange(e.target);
    });
    mount.addEventListener('change',e=>{const el=e.target;
      if (el.id === 'scene-panel-mode' || el.name === 'scene-panel') {
        switchScenePanel(el.value);
        if (el.id) $('scene-panel-mode')?.focus();
        return;
      }
      if (el.hasAttribute('data-scene-color-picker')) {
        const field = el.closest('.scene-color-control').querySelector('[data-scene-color]');
        field.value = el.value;
        sceneValueChange(field);
        return;
      }
      if (el.hasAttribute('data-scene-board-color')) {
        replaceSceneColor(el.dataset.sceneBoardColor, el.value);
        return;
      }
      if(el.id==='gray'){grayscale=el.checked;renderCanvas();}else if(el.id==='mm-preset'){if(el.value!=='custom')change(()=>board().mm=Number(el.value));}else if(el.dataset.path)valueChange(el);});
    $('file').addEventListener('change',async e=>{const file=e.target.files[0];e.target.value='';if(file)await loadFile(file,null);});
    let dragDepth=0;
    const hasFiles=e=>unlocked&&Array.from(e.dataTransfer?.types||[]).includes('Files');
    function hideDrop() { dragDepth=0; $('drop-overlay').hidden=true; }
    window.addEventListener('dragenter',e=>{if(!hasFiles(e))return;e.preventDefault();dragDepth++;$('drop-overlay').hidden=false;});
    window.addEventListener('dragover',e=>{if(!hasFiles(e))return;e.preventDefault();e.dataTransfer.dropEffect='copy';});
    window.addEventListener('dragleave',e=>{if(!hasFiles(e))return;dragDepth=Math.max(0,dragDepth-1);if(!dragDepth)hideDrop();});
    window.addEventListener('drop',e=>{if(!hasFiles(e))return;e.preventDefault();hideDrop();const files=Array.from(e.dataTransfer.files);if(files.length!==1||!files[0].name.toLowerCase().endsWith('.json')){status('JSON 파일 하나를 놓아 주세요.',true);return;}loadFile(files[0],null);});
    window.addEventListener('blur',hideDrop);
    const area=$('canvas-area');
    area.addEventListener('wheel',e=>{if(!e.ctrlKey&&!e.metaKey)return;e.preventDefault();if(gestureActive)return;const delta=e.deltaMode===1?e.deltaY*16:e.deltaY;const clampedDelta=Math.max(-60,Math.min(60,delta));const factor=Math.exp(-clampedDelta*(Math.abs(delta)<50?0.008:0.004));setZoom(zoom*factor,e.clientX,e.clientY);},{passive:false});
    area.addEventListener('gesturestart',e=>{e.preventDefault();gestureActive=true;gestureStartZoom=zoom;},{passive:false});
    area.addEventListener('gesturechange',e=>{e.preventDefault();if(gestureActive)setZoom(gestureStartZoom*(e.scale||1),e.clientX,e.clientY);},{passive:false});
    area.addEventListener('gestureend',e=>{e.preventDefault();gestureActive=false;},{passive:false});
    area.addEventListener('touchstart',e=>{if(e.touches.length===2){if(drag)endDrag({pointerId:drag.id},true);const [a,b]=e.touches;const d0=Math.hypot(b.clientX-a.clientX,b.clientY-a.clientY);if(d0>0)pinch={d0,startZoom:zoom};}else if(e.touches.length<2)pinch=null;},{passive:true});
    area.addEventListener('touchmove',e=>{if(e.touches.length!==2||!pinch)return;e.preventDefault();const [a,b]=e.touches;const d=Math.hypot(b.clientX-a.clientX,b.clientY-a.clientY);if(d>0)setZoom(pinch.startZoom*(d/pinch.d0),(a.clientX+b.clientX)/2,(a.clientY+b.clientY)/2);},{passive:false});
    area.addEventListener('touchend',e=>{if(e.touches.length<2)pinch=null;});
    area.addEventListener('touchcancel',()=>{pinch=null;});
    document.addEventListener('keydown',e=>{if(!unlocked||e.isComposing)return;const cmd=e.metaKey||e.ctrlKey;if(cmd&&e.key.toLowerCase()==='s'){e.preventDefault();if(e.target.matches?.('.side [data-path^="scene."]'))e.target.blur();finishEdit(true);doAction('save');return;}if(editor)return;const inInput=typeof e.target?.matches==='function'&&e.target.matches('input,textarea,select');if(cmd&&!inInput){if(e.key==='='||e.key==='+'){e.preventDefault();setZoom(zoom+0.1);return;}if(e.key==='-'){e.preventDefault();setZoom(zoom-0.1);return;}if(e.key==='0'){e.preventDefault();setZoom(1);return;}}if(cmd&&e.key.toLowerCase()==='z'&&!inInput){e.preventDefault();restore(e.shiftKey?redo:undo,e.shiftKey?undo:redo);}if(e.key==='Escape'&&drag)endDrag({pointerId:drag.id},true);});
  }
  function unlockApp() {
    unlocked = true;
    gate.hidden = true;
    mount.hidden = false;
    bootWorkbench();
    applyTheme();
    loadEditorialFonts();
    render();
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
        authPanel.animate([0,-6,6,-6,6,0].map(x => ({ transform: 'translateX(' + x + 'px)' })), { duration: 300, easing: 'ease-out' });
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
