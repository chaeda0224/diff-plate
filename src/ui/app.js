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
  let project, selected = null, zoom = 1, compare = false, grayscale = false, a4Preview = false, fileHandle = null, undo = [], redo = [], editor = null, drag = null, pinch = null, gestureStartZoom = 1, gestureActive = false;
  try { const raw = localStorage.getItem(storageKey); const p = raw && C.validateProject(JSON.parse(raw)); if (p && C.screenProject(p).ok) project = p; } catch (_) {}
  project = project || copy(C.INITIAL_PROJECT);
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
      finishEdit(true); project=next; selected=null; fileHandle=handle; undo=[]; redo=[]; persist(); render();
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
  const select = (path, label, entries) => `<label>${esc(label)}<select data-path="${esc(path)}">${options(entries,get(board(),path))}</select></label>`;
  function field(path, label, type) { const v = get(board(), path); return `<label>${esc(label)}${type==='lines'?`<textarea data-path="${esc(path)}" data-type="lines">${esc(Array.isArray(v)?v.join('\n'):'')}</textarea>`:`<input data-path="${esc(path)}" value="${esc(v)}" ${type==='number'?'type="number"':''}>`}</label>`; }
  const add = (path, label, template) => `<button data-action="add" data-array="${esc(path)}" data-template="${esc(template)}">＋ ${esc(label)}</button>`;
  function card(path, title, body, showStatus) { const item = get(board(),path); return `<div class="item ${selected && (selected===path||selected.startsWith(path+'.'))?'selected':''}" data-card="${esc(path)}"><div class="item-head"><span>${esc(title)}</span><span><button data-action="up" data-path="${esc(path)}" title="위로">↑</button> <button data-action="down" data-path="${esc(path)}" title="아래로">↓</button> <button data-action="remove" data-path="${esc(path)}" title="삭제">×</button></span></div>${body}${showStatus && item && 'status' in item?select(path+'.status','표시 상태',statuses):''}</div>`; }
  function list(path, title, fields, template, showStatus=true) { const data = get(board(),path) || []; return `<h3>${esc(title)}</h3>${data.map((_,i)=>{const p=path+'.'+i;return card(p,`${title} ${i+1}`,fields.map(f=>field(p+'.'+f[0],f[1],f[2])).join(''),showStatus);}).join('')}${add(path,title,template)}`; }
  function structure() {
    const b=board();
    const defaults = C.createEmptyBoard(b.kind, b.title);
    for (const key of ['matrix','compare','cycle']) if (!b[key]) b[key] = defaults[key] || { ...(key==='matrix'?{showAxes:true,xAxis:'',yAxis:'',quadrants:[],summaryTitle:'',summary:''}:key==='compare'?{layout:'rows',leftHeader:'',rightHeader:'',arrowLabel:'',pairs:[]}:{mode:'cycle',centerTitle:'',centerSub:'',arrowDir:'both',nodes:[]}) };
    let s=`<div class="section"><h2>보드 설정</h2>${field('title','그림 제목')}${field('kicker','머리말')}${select('kind','도식 유형',kinds)}<details><summary>의뢰 메모</summary>${field('brief','메모')}</details></div>`;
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
  function inspector() { const b=board(), path=selected && get(b,selected)!==undefined ? selected : null; return `<div class="section"><h2>선택 항목</h2>${path?`<p class="muted">${esc(path)}</p>${typeof get(b,path)==='string'?field(path,'선택한 문구'):Array.isArray(get(b,path))?field(path,'선택한 항목','lines'):'<p class="muted">왼쪽 패널에서 항목을 수정할 수 있습니다.</p>'}`:'<p class="muted">캔버스에서 항목을 클릭하거나 두 번 눌러 수정하세요.</p>'}</div><div class="section"><h2>스타일과 출력</h2>${select('face','글꼴',Object.fromEntries(Object.entries(C.FACES).map(([k,v])=>[k,v.label])))}${select('palette','팔레트',Object.fromEntries(Object.entries(C.PALETTES).map(([k,v])=>[k,v.label])))}<label>HWPX 삽입 폭<select id="mm-preset">${options({'75':'75 mm · 표 안/미니','90':'90 mm · 반폭/2단','120':'120 mm · 중폭','160':'160 mm · A4 전폭','170':'170 mm · 넓은 전폭','custom':'직접 입력'},[75,90,120,160,170].includes(b.mm)?b.mm:'custom')}</select></label>${field('mm','폭 직접 입력 (60–350 mm)','number')}${select('dpi','해상도',{'150':'150 ppi','300':'300 ppi','600':'600 ppi'})}<label><input type="checkbox" data-path="scaleMode" ${b.scaleMode==='compact'?'checked':''}> 축소 고가독성 (75~120mm 최적화)</label><label><input type="checkbox" data-path="showChecks" ${b.showChecks?'checked':''}> [확인필요] 표시</label><label><input type="checkbox" id="gray" ${grayscale?'checked':''}> 흑백 미리보기</label></div><div class="section"><h2>납품</h2><div class="row"><button data-action="svg">SVG 출력</button><button data-action="png" class="primary">PNG 출력</button></div><p class="muted">SVG는 설치된 글꼴을 사용합니다. PNG는 설정한 해상도로 저장합니다.</p><button data-action="v4">도식공방 v4 내보내기</button></div>`; }
  function shell() { mount.innerHTML=`<header class="topbar"><div class="brand"><div class="brand-wordmark"><span class="wordmark-light">${WORDMARK_LIGHT}</span><span class="wordmark-dark">${WORDMARK_DARK}</span></div><span class="brand-name">diff.plate</span></div><div class="actions"><button data-action="toggle-theme" id="theme-toggle" aria-pressed="true">☀ 라이트 UI</button><button data-action="gallery">✦ 예시 갤러리</button><button data-action="draft" class="primary">✦ 빠른 초안</button><button data-action="open">원본 열기</button><input id="file" type="file" accept=".json,application/json" hidden><button data-action="save">프로젝트 저장</button><button data-action="save-as">다른 이름으로 저장</button><button data-action="revision">수정본 시작</button><button data-action="mail">수정 설명 메일</button><button data-action="print">인쇄</button><button data-action="lock" id="lock-btn" title="작업실 잠금">잠금</button></div></header><nav class="tabs" id="tabs" aria-label="보드 탭"></nav><main class="workspace"><aside class="side" id="structure" aria-label="구조 편집"></aside><section class="canvas-panel"><div class="canvas-toolbar"><strong>캔버스</strong><span class="muted">두 번 눌러 편집 · 핀치/⌘스크롤 확대·축소</span><span class="spacer"></span><button data-action="a4-preview" id="a4-preview" aria-pressed="false">A4 지면 비율</button><button data-action="compare" id="compare">연동 비교</button><button data-action="undo" id="undo">실행 취소</button><button data-action="redo" id="redo">다시 실행</button></div><div class="canvas-area" id="canvas-area"><div id="canvas-grid" class="canvas-grid"></div></div><div id="metrics" class="metrics" aria-live="polite"></div><div class="bottom"><span id="status" class="status" role="status"></span><div class="row"><button data-action="minus">−</button><span id="zoom"></span><button data-action="plus">＋</button><button data-action="fit">화면 맞춤</button></div></div></section><aside class="side right" id="inspector" aria-label="스타일 및 출력"></aside></main><div id="print-sheet"></div><div class="drop-overlay" id="drop-overlay" hidden aria-hidden="true"><div>JSON 파일을 놓아 열기</div></div><dialog id="template-dialog" class="dialog template-dialog"><h2>예시 갤러리</h2><p class="muted">보고서 도식 예시를 고르거나 원하는 유형의 빈 보드로 바로 시작할 수 있습니다.</p><div class="empty-bar"><strong>빈 보드 시작</strong><select id="empty-kind-select" aria-label="빈 보드 유형">${options(kinds,board().kind)}</select><button data-action="create-empty">빈 보드 만들기</button></div><div id="tpl-filters" class="tpl-filters"></div><div id="tpl-grid" class="tpl-grid"></div><div class="actions"><button data-action="close-gallery">닫기</button></div></dialog><dialog id="draft-dialog" class="dialog"><h2>아이디어에서 빠른 초안</h2><p class="muted">들여쓰기 개요, 화살표로 이어진 단계 또는 마크다운 표를 붙여넣으세요.</p><label>내용<textarea id="draft-text" placeholder="예: 준비 → 검토 → 적용"></textarea></label><div class="row"><label>도식 유형<select id="draft-kind">${options(kinds,board().kind)}</select></label><label>팔레트<select id="draft-palette">${options(Object.fromEntries(Object.entries(C.PALETTES).map(([k,v])=>[k,v.label])),board().palette)}</select></label></div><label>제목<input id="draft-title" placeholder="새 도식"></label><div class="actions"><button data-action="close-draft">취소</button><button data-action="draft-replace">현재 보드에 덮어쓰기</button><button data-action="draft-new" class="primary">새 보드로 생성</button></div></dialog><dialog id="mail-dialog" class="dialog"><h2>수정 설명 메일</h2><p class="muted">현재 보드와 수정 시작 시점을 비교한 초안입니다.</p><label>제목<input id="mail-subject"></label><label>본문<textarea id="mail-body"></textarea></label><p id="mail-status" class="muted"></p><div class="actions"><button data-action="close-mail">닫기</button><button data-action="copy-subject">제목 복사</button><button data-action="copy-body" class="primary">본문 복사</button></div></dialog>`; }
  let galleryFilter = '전체';
  const galleryGroups = {'전체':null,'절차·순환':['process','cycle'],'매트릭스·비교':['matrix','compare'],'위계·피라미드':['hierarchy'],'표·성과·벤토':['hybrid','kpi','bento']};
  function renderGallery() {
    $('tpl-filters').innerHTML=Object.keys(galleryGroups).map(label=>`<button data-action="tpl-filter" data-filter="${esc(label)}" aria-pressed="${galleryFilter===label}">${esc(label)}</button>`).join('');
    const templates=Array.isArray(C.DIAGRAM_TEMPLATES)?C.DIAGRAM_TEMPLATES:[];
    $('tpl-grid').innerHTML=templates.filter(t=>!galleryGroups[galleryFilter]||galleryGroups[galleryFilter].includes(t.board?.kind)).map(t=>{
      let preview='';
      try { const result=C.renderBoardSVG(t.board,{asString:true,editing:false,showChecks:false}); preview=typeof result==='string'?result:result.outerHTML; } catch (_) { preview='<span>미리보기를 표시할 수 없습니다.</span>'; }
      return `<article class="tpl-card"><div class="tpl-preview">${preview}</div><div class="tpl-content"><span class="tpl-badge">${esc(t.category)}</span><h3>${esc(t.name)}</h3><p>${esc(t.desc)}</p><div class="tpl-actions"><button data-action="tpl-replace" data-tpl-id="${esc(t.id)}">현재 보드에 적용</button><button data-action="tpl-new" data-tpl-id="${esc(t.id)}">새 보드로 추가</button></div></div></article>`;
    }).join('') || '<p class="muted">표시할 예시가 없습니다.</p>';
  }
  function renderTabs() { $('tabs').innerHTML=project.boards.map(b=>`<button data-action="switch" data-id="${esc(b.id)}" role="tab" aria-selected="${b.id===board().id}">${esc(b.title||'제목 없음')}</button>`).join('')+`<span class="spacer"></span><button data-action="new">＋ 새 보드</button><button data-action="duplicate">복제</button><button data-action="delete">삭제</button><button data-action="reset">프로젝트 초기화</button>`; }
  function renderCanvas() { const b=board(), variants=compare?C.getVariantComparison(b):null, entries=variants?[[variants.labelA,variants.boardA],[variants.labelB,variants.boardB]]:[['',b]]; const grid=$('canvas-grid'); grid.classList.toggle('compare',compare); grid.innerHTML=''; for(const [label,v] of entries){const col=document.createElement('div'); col.className='canvas-col'; const title=document.createElement('div'); title.className='canvas-label'; title.textContent=label; col.appendChild(title); const wrap=document.createElement('div'); wrap.className='paper-wrap'+(grayscale?' grayscale':''); wrap.dataset.direction=v.hierarchy.direction; wrap.style.width=(a4Preview ? v.mm / 210 * 100 : zoom * 100)+'%'; const svg=C.renderBoardSVG(v,{editing:true,selectedPath:selected,showChecks:b.showChecks,grayscale:false}); if(typeof svg==='string') wrap.innerHTML=svg; else wrap.appendChild(svg); if(a4Preview){const sheet=document.createElement('div');sheet.className='a4-sheet';sheet.style.width=(zoom*100)+'%';sheet.style.maxWidth=Math.round(794*zoom)+'px';sheet.appendChild(wrap);col.appendChild(sheet);}else col.appendChild(wrap); grid.appendChild(col); } try { const m=C.analyzePrintMetrics(b,grid.querySelector('svg')); $('metrics').innerHTML=`인쇄 예상 · ${{mini:'미니',medium:'중폭',full:'전폭'}[m.tier]||''} · ${Number(m.widthMm).toFixed(1)} × ${Number(m.heightMm).toFixed(1)} mm · ${m.pxW} × ${m.pxH} px · 최소 글자 ${Number(m.minFontPt).toFixed(1)} pt · 최소 선 ${Number(m.minStrokePt).toFixed(2)} pt${m.warnings.length?`<div class="warning">${m.warnings.map(esc).join(' · ')}</div>`:''}`; } catch (e) { $('metrics').textContent='인쇄 가독성을 계산할 수 없습니다.'; } $('zoom').textContent=Math.round(zoom*100)+'%'; $('compare').setAttribute('aria-pressed',String(compare)); $('a4-preview').setAttribute('aria-pressed',String(a4Preview)); $('undo').disabled=!undo.length; $('redo').disabled=!redo.length; }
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
  function beginEdit(hit) { finishEdit(true); const path=hit.dataset.path, value=get(board(),path); if(value===undefined)return; selected=path; const rect=hit.getBoundingClientRect(), wrap=document.createElement('div'), text=document.createElement('textarea'); wrap.className='inline-editor-wrap'; wrap.style.left=Math.max(0,rect.left)+'px';wrap.style.top=Math.max(0,rect.top)+'px';wrap.style.width=Math.max(160,rect.width)+'px';wrap.style.height=Math.max(55,rect.height)+'px'; text.value=Array.isArray(value)?value.join('\n'):String(value??''); text.setAttribute('aria-label','캔버스 문구 수정'); wrap.appendChild(text);document.body.appendChild(wrap); editor={wrap,text,path,mode:hit.dataset.editMode,before:snapshot()}; text.addEventListener('input',()=>{if(!editor)return;set(board(),path,editor.mode==='lines'?text.value.split('\n'):text.value);renderLive();}); text.addEventListener('keydown',e=>{if(e.isComposing)return;if(e.key==='Escape'){e.preventDefault();finishEdit(false);}else if(e.key==='Enter'&&((e.metaKey||e.ctrlKey)||(editor.mode!=='lines'&&!e.shiftKey))){e.preventDefault();finishEdit(true);}}); text.addEventListener('blur',()=>finishEdit(true)); text.focus();text.select(); }
  function finishEdit(commit) { if(!editor)return; const ed=editor;editor=null;ed.wrap.remove();if(commit)remember(ed.before);else project=ed.before;render(); }
  function valueChange(el) { const path=el.dataset.path;if(!path)return; let value=el.type==='checkbox'?el.checked:el.dataset.type==='lines'?el.value.split('\n'):el.value; if(path==='scaleMode')value=el.checked?'compact':'normal'; const old=get(board(),path);if(typeof old==='number') value=Number(value);if(path==='mm')value=Math.min(350,Math.max(60,Number(value)||160));if(path.endsWith('.parent')){if(!value)value=null;const index=Number(path.split('.')[2]), nodes=board().hierarchy.nodes, id=nodes[index]?.id;let parent=value;const seen=new Set();while(parent){if(parent===id||seen.has(parent)){alert('상위 노드를 순환 구조로 연결할 수 없습니다.');render();return;}seen.add(parent);parent=nodes.find(n=>n.id===parent)?.parent;}} change(()=>set(board(),path,value)); }
  function selectHit(hit) { const p=hit.dataset.path;if(!p)return;selected=p;document.querySelectorAll('.paper-wrap [data-hit]').forEach(el=>el.classList.toggle('hit-selected',el.dataset.path===p));$('structure').innerHTML=structure();$('inspector').innerHTML=inspector(); }
  function startDrag(e) { if(e.button!==0)return; const target=e.target.closest('[data-draggable="1"]');if(!target||board().kind!=='hierarchy')return;const node=board().hierarchy.nodes.find(n=>n.id===target.dataset.nodeId);if(!node)return;const svg=target.closest('svg'), matrix=svg.getScreenCTM();if(!matrix)return;const shown=target.closest('.paper-wrap').dataset.direction,dir=shown==='pyramid'?'down':shown; drag={id:e.pointerId,nodeId:node.id,dir,startX:e.clientX,startY:e.clientY,original:(node.offset?.[dir]||[0,0]).slice(),inverse:matrix.inverse(),before:snapshot(),moved:false};target.setPointerCapture(e.pointerId); e.preventDefault(); }
  function moveDrag(e) { if(!drag||e.pointerId!==drag.id)return;const dx=e.clientX-drag.startX,dy=e.clientY-drag.startY;if(Math.hypot(dx,dy)<3&&!drag.moved)return;drag.moved=true;const n=board().hierarchy.nodes.find(x=>x.id===drag.nodeId);if(!n)return;const m=drag.inverse; n.offset=n.offset||{right:[0,0],down:[0,0]};n.offset[drag.dir]=[drag.original[0]+dx*m.a+dy*m.c,drag.original[1]+dx*m.b+dy*m.d];renderLive(); }
  function endDrag(e,cancel) { if(!drag||e.pointerId!==drag.id)return;const d=drag;drag=null;if(cancel)project=d.before;else if(d.moved)remember(d.before);render(); }
  function doAction(action, el) { const b=board(); if(action==='switch'){finishEdit(true);project.activeBoardId=el.dataset.id;selected=null;persist();render();} else if(action==='new'||action==='gallery'){finishEdit(true);$('empty-kind-select').value=b.kind;renderGallery();$('template-dialog').showModal();} else if(action==='close-gallery'){$('template-dialog').close();} else if(action==='toggle-theme'){theme=theme==='dark'?'light':'dark';applyTheme();} else if(action==='lock'){lockApp();} else if(action==='tpl-filter'){galleryFilter=el.dataset.filter;renderGallery();} else if(action==='create-empty'){const kind=$('empty-kind-select').value;if(!Object.hasOwn(kinds,kind))return;change(()=>{const n=C.createEmptyBoard(kind,'새 도식');n.id=uid('b');project.boards.push(n);project.activeBoardId=n.id;selected=null;});$('template-dialog').close();} else if(action==='tpl-new'||action==='tpl-replace'){const tpl=(C.DIAGRAM_TEMPLATES||[]).find(t=>t.id===el.dataset.tplId);if(!tpl)return;if(action==='tpl-replace'&&!confirm('현재 보드에 예시를 적용할까요?'))return;change(()=>{const n=copy(tpl.board);if(action==='tpl-new'){n.id=uid('b');project.boards.push(n);project.activeBoardId=n.id;}else{n.id=b.id;project.boards[project.boards.indexOf(b)]=n;}selected=null;});$('template-dialog').close();} else if(action==='duplicate'){change(()=>{const n=copy(b);n.id=uid('b');n.title+=' 복사';project.boards.push(n);project.activeBoardId=n.id;selected=null;});} else if(action==='delete'){if(project.boards.length===1){alert('보드는 하나 이상 남아 있어야 합니다.');return;}if(confirm('현재 보드를 삭제할까요?'))change(()=>{project.boards=project.boards.filter(x=>x.id!==b.id);project.activeBoardId=project.boards[0].id;selected=null;});} else if(action==='reset'){if(confirm('프로젝트를 초기 상태로 되돌릴까요?'))change(()=>{project=copy(C.INITIAL_PROJECT);selected=null;});} else if(action==='add'){if(el.dataset.template==='edge'&&b.hierarchy.nodes.length<2){alert('연결하려면 노드가 두 개 이상 필요합니다.');return;}change(()=>{const arr=get(b,el.dataset.array);arr.push(template(el.dataset.template));if(el.dataset.template==='column')b.hybrid.rows.forEach(r=>r.cells.push(''));});} else if(['remove','up','down'].includes(action)){const path=el.dataset.path,parts=path.split('.'),i=Number(parts.pop()),arr=get(b,parts.join('.'));if(!Array.isArray(arr))return;const j=action==='up'?i-1:i+1;if(action!=='remove'&&(j<0||j>=arr.length))return;change(()=>{if(action==='remove'){if(parts.join('.')==='hierarchy.nodes'){const id=arr[i].id;b.hierarchy.edges=b.hierarchy.edges.filter(e=>e.from!==id&&e.to!==id);b.hierarchy.nodes.forEach(n=>{if(n.parent===id)n.parent=null;});}arr.splice(i,1);if(parts.join('.')==='hybrid.columns')b.hybrid.rows.forEach(r=>r.cells.splice(i,1));}else{[arr[i],arr[j]]=[arr[j],arr[i]];if(parts.join('.')==='hybrid.columns')b.hybrid.rows.forEach(r=>{[r.cells[i],r.cells[j]]=[r.cells[j],r.cells[i]];});}selected=null;});} else if(action==='a4-preview'){a4Preview=!a4Preview;renderCanvas();} else if(action==='compare'){compare=!compare;renderCanvas();} else if(action==='undo')restore(undo,redo);else if(action==='redo')restore(redo,undo);else if(action==='plus'||action==='minus'||action==='fit'){setZoom(action==='fit'?1:zoom+(action==='plus'?.1:-.1));} else if(action==='open')openOriginal();else if(action==='save')saveProject(false);else if(action==='save-as')saveProject(true);else if(action==='v4'){finishEdit(true);if(screen())jsonDownload(C.exportBoardToV4(board()),'diff.plate_v4호환.json');}else if(action==='draft'){$('draft-kind').value=b.kind;$('draft-palette').value=b.palette;$('draft-dialog').showModal();}else if(action==='close-draft')$('draft-dialog').close();else if(action==='draft-new'||action==='draft-replace'){const text=$('draft-text').value;if(!text.trim()){alert('초안 내용을 입력해 주세요.');return;}if(C.hasPrivate(text)||C.hasPrivate($('draft-title').value)){alert('개인정보 형식 후보를 확인해 주세요.');return;}if(action==='draft-replace'&&!confirm('현재 보드에 초안을 덮어쓸까요?'))return;try{change(()=>{const opts={kind:$('draft-kind').value,palette:$('draft-palette').value,title:$('draft-title').value||'새 도식'};if(action==='draft-replace')opts.baseBoard=copy(b);const n=C.parseOutlineToBoard(text,opts);if(action==='draft-new'){n.id=uid('b');project.boards.push(n);project.activeBoardId=n.id;}else{n.id=b.id;project.boards[project.boards.indexOf(b)]=n;}selected=null;});$('draft-dialog').close();}catch(e){alert('초안을 만들지 못했습니다: '+e.message);}} else if(action==='revision'){if(confirm('현재 그림을 수정 전 기준으로 저장하고 수정본을 시작할까요?'))change(()=>{b.mailBase=copy(b);b.mailBase.mailBase=null;b.mailBase.mailDraft=null;b.mailDraft=null;b.revision=(b.revision||1)+1;});} else if(action==='mail'){const m=C.buildRevisionMail(b);$('mail-subject').value=m.subject;$('mail-body').value=m.body;$('mail-status').textContent='';$('mail-dialog').showModal();}else if(action==='close-mail')$('mail-dialog').close();else if(action==='copy-subject'||action==='copy-body'){const input=$(action==='copy-subject'?'mail-subject':'mail-body');input.select();const done=()=>{$('mail-status').textContent='복사했습니다.';};if(navigator.clipboard&&window.isSecureContext)navigator.clipboard.writeText(input.value).then(done,()=>{$('mail-status').textContent='직접 선택해 복사해 주세요.';});else{try{document.execCommand('copy')?done():$('mail-status').textContent='직접 선택해 복사해 주세요.';}catch(_){$('mail-status').textContent='직접 선택해 복사해 주세요.';}}}else if(action==='svg'||action==='png'||action==='print'){finishEdit(true);if(!screen())return;const current=board(),svg=C.renderBoardSVG(current,{editing:false,showChecks:current.showChecks});if(action==='svg')download(new Blob([C.serializeSVGForExport(current,svg)],{type:'image/svg+xml;charset=utf-8'}),'diff.plate_도식.svg');else if(action==='png'){status('PNG를 만들고 있습니다.');C.exportBoardPNG(current,svg).then(r=>{download(r.blob,'diff.plate_도식.png');status(`PNG ${r.widthPx} × ${r.heightPx} px 저장 완료`);}).catch(e=>status('PNG 출력 실패: '+e.message,true));}else{$('print-sheet').innerHTML=C.serializeSVGForExport(current,svg).replace(/^<\?xml[^>]*>/,'');window.print();}} }
  let unlocked = false, appBooted = false;
  const gate = document.createElement('div');
  gate.id = 'auth-gate';
  gate.innerHTML = `<main class="auth-shell"><section class="auth-panel" aria-labelledby="auth-title"><div class="auth-brand-lockup"><div class="auth-brand-mark" role="img" aria-label="diff.plate">${WORDMARK_LIGHT}</div><span class="auth-brand-chip">WORKSPACE</span></div><form id="authForm" class="auth-form" novalidate><p class="auth-kicker">PRIVATE WORKBENCH ACCESS</p><h1 class="auth-title" id="auth-title">보고서 도식 작업실</h1><p class="auth-copy">비밀번호를 입력하면 diff.plate 편집 화면이 열립니다. 작업 데이터는 이 브라우저에만 보관됩니다.</p><label class="auth-field" for="passcodeInput"><span class="auth-visually-hidden">비밀번호</span><span class="auth-input-wrap"><input id="passcodeInput" type="password" inputmode="numeric" autocomplete="one-time-code" maxlength="12" placeholder="PASSCODE" required><button type="button" id="passcodeToggle" class="auth-eye" aria-label="비밀번호 보기" aria-pressed="false"><svg id="eyeShow" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><ellipse cx="12" cy="12" rx="9" ry="5"/><circle cx="12" cy="12" r="3"/></svg><svg id="eyeHide" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" hidden><ellipse cx="12" cy="12" rx="9" ry="5"/><circle cx="12" cy="12" r="3"/><line x1="4" y1="20" x2="20" y2="4"/></svg></button></span></label><p id="authStatus" class="auth-status" role="status" aria-live="polite"></p><button type="submit" id="authSubmit" class="auth-submit">작업실 열기</button><p class="auth-session-note">현재 브라우저 탭 세션 동안 잠금이 유지 해제됩니다.</p><footer class="auth-version-row"><span class="auth-ver-brand">DIFF.PLATE</span><span>A4 EDITORIAL STUDIO</span></footer></form></section></main>`;
  mount.parentNode.insertBefore(gate, mount);
  const authForm = $('authForm'), passcodeInput = $('passcodeInput'), passcodeToggle = $('passcodeToggle');
  const eyeShow = $('eyeShow'), eyeHide = $('eyeHide'), authStatus = $('authStatus'), authPanel = gate.querySelector('.auth-panel');
  function setAuthStatus(msg, isError) { authStatus.textContent = msg; if (isError) authStatus.setAttribute('data-error', '1'); else authStatus.removeAttribute('data-error'); }
  function bootWorkbench() {
    if (appBooted) return;
    appBooted = true;
    shell();
    document.body.appendChild($('print-sheet'));
    mount.addEventListener('click',e=>{const button=e.target.closest('[data-action]');if(button){doAction(button.dataset.action,button);return;}const hit=e.target.closest('[data-hit="1"]');if(hit&&!drag)selectHit(hit);});
    mount.addEventListener('dblclick',e=>{const hit=e.target.closest('[data-hit="1"]');if(hit){e.preventDefault();beginEdit(hit);}});
    mount.addEventListener('change',e=>{const el=e.target;if(el.id==='gray'){grayscale=el.checked;renderCanvas();}else if(el.id==='mm-preset'){if(el.value!=='custom')change(()=>board().mm=Number(el.value));}else if(el.dataset.path)valueChange(el);});
    $('file').addEventListener('change',async e=>{const file=e.target.files[0];e.target.value='';if(file)await loadFile(file,null);});
    let dragDepth=0;
    const hasFiles=e=>unlocked&&Array.from(e.dataTransfer?.types||[]).includes('Files');
    function hideDrop() { dragDepth=0; $('drop-overlay').hidden=true; }
    window.addEventListener('dragenter',e=>{if(!hasFiles(e))return;e.preventDefault();dragDepth++;$('drop-overlay').hidden=false;});
    window.addEventListener('dragover',e=>{if(!hasFiles(e))return;e.preventDefault();e.dataTransfer.dropEffect='copy';});
    window.addEventListener('dragleave',e=>{if(!hasFiles(e))return;dragDepth=Math.max(0,dragDepth-1);if(!dragDepth)hideDrop();});
    window.addEventListener('drop',e=>{if(!hasFiles(e))return;e.preventDefault();hideDrop();const files=Array.from(e.dataTransfer.files);if(files.length!==1||!files[0].name.toLowerCase().endsWith('.json')){status('JSON 파일 하나를 놓아 주세요.',true);return;}loadFile(files[0],null);});
    window.addEventListener('blur',hideDrop);
    $('canvas-grid').addEventListener('pointerdown',startDrag);window.addEventListener('pointermove',moveDrag);window.addEventListener('pointerup',e=>endDrag(e,false));window.addEventListener('pointercancel',e=>endDrag(e,true));
    const area=$('canvas-area');
    area.addEventListener('wheel',e=>{if(!e.ctrlKey&&!e.metaKey)return;e.preventDefault();if(gestureActive)return;const delta=e.deltaMode===1?e.deltaY*16:e.deltaY;const clampedDelta=Math.max(-60,Math.min(60,delta));const factor=Math.exp(-clampedDelta*(Math.abs(delta)<50?0.008:0.004));setZoom(zoom*factor,e.clientX,e.clientY);},{passive:false});
    area.addEventListener('gesturestart',e=>{e.preventDefault();gestureActive=true;gestureStartZoom=zoom;},{passive:false});
    area.addEventListener('gesturechange',e=>{e.preventDefault();if(gestureActive)setZoom(gestureStartZoom*(e.scale||1),e.clientX,e.clientY);},{passive:false});
    area.addEventListener('gestureend',e=>{e.preventDefault();gestureActive=false;},{passive:false});
    area.addEventListener('touchstart',e=>{if(e.touches.length===2){if(drag)endDrag({pointerId:drag.id},true);const [a,b]=e.touches;const d0=Math.hypot(b.clientX-a.clientX,b.clientY-a.clientY);if(d0>0)pinch={d0,startZoom:zoom};}else if(e.touches.length<2)pinch=null;},{passive:true});
    area.addEventListener('touchmove',e=>{if(e.touches.length!==2||!pinch)return;e.preventDefault();const [a,b]=e.touches;const d=Math.hypot(b.clientX-a.clientX,b.clientY-a.clientY);if(d>0)setZoom(pinch.startZoom*(d/pinch.d0),(a.clientX+b.clientX)/2,(a.clientY+b.clientY)/2);},{passive:false});
    area.addEventListener('touchend',e=>{if(e.touches.length<2)pinch=null;});
    area.addEventListener('touchcancel',()=>{pinch=null;});
    document.addEventListener('keydown',e=>{if(!unlocked||e.isComposing)return;const cmd=e.metaKey||e.ctrlKey;if(cmd&&e.key.toLowerCase()==='s'){e.preventDefault();finishEdit(true);doAction('save');return;}if(editor)return;const inInput=typeof e.target?.matches==='function'&&e.target.matches('input,textarea,select');if(cmd&&!inInput){if(e.key==='='||e.key==='+'){e.preventDefault();setZoom(zoom+0.1);return;}if(e.key==='-'){e.preventDefault();setZoom(zoom-0.1);return;}if(e.key==='0'){e.preventDefault();setZoom(1);return;}}if(cmd&&e.key.toLowerCase()==='z'&&!inInput){e.preventDefault();restore(e.shiftKey?redo:undo,e.shiftKey?undo:redo);}if(e.key==='Escape'&&drag)endDrag({pointerId:drag.id},true);});
  }
  function unlockApp() {
    unlocked = true;
    gate.hidden = true;
    mount.hidden = false;
    bootWorkbench();
    applyTheme();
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
