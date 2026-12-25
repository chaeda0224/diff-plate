(function (root) {
  'use strict';
  const Core = (root.DiffPlateCore = root.DiffPlateCore || {});

  const ENGINE_KEYS = Object.keys(Core.BOARD_KINDS);

  const TOP_PATCH_KEYS = [
    'title', 'kicker', 'kind', 'mm', 'dpi', 'face', 'palette', 'customPalette',
    'cornerStyle', 'strokeScale', 'scaleMode', 'ragMode', 'responsiveReflow',
    'cardPadding', 'cardLeading', 'showChecks'
  ];

  function maskBoardForBrief(board) {
    const clean = Core.clone(board);
    if (typeof Core.maskProjectFindings === 'function') {
      const masked = Core.maskProjectFindings({ version: 5, name: 'brief', activeBoardId: clean.id, boards: [clean] }, {
        mode: 'strict',
        includeWarnings: true,
        maskText: '[비공개]'
      });
      return { board: masked.project.boards[0], maskedCount: masked.maskedCount };
    }
    return { board: clean, maskedCount: 0 };
  }

  function compactSemanticIR(board) {
    const pal = typeof Core.resolveBoardPalette === 'function'
      ? Core.resolveBoardPalette(board)
      : (Core.PALETTES?.[board.palette] || Core.PALETTES?.cobalt || {});
    const isScene = Boolean(board.scene && board.scene.enabled !== false);
    const ir = {
      kind: board.kind,
      title: board.title,
      kicker: board.kicker,
      widthMm: board.mm,
      palette: board.palette,
      paletteHex: {
        primary: pal.primary,
        secondary: pal.secondary,
        accent: pal.accent,
        tint: pal.tint,
        ink: pal.ink,
        border: pal.border
      },
      face: board.face,
      ragMode: board.ragMode || 'off',
      cornerStyle: typeof Core.resolveBoardCornerStyle === 'function' ? Core.resolveBoardCornerStyle(board) : (board.cornerStyle || 'balanced'),
      strokeScale: board.strokeScale || 'normal'
    };
    if (isScene) {
      ir.mode = 'scene';
      ir.scene = {
        height: board.scene.height,
        nodes: board.scene.nodes.slice(0, 30).map(n => ({
          id: n.id,
          role: n.role || n.graphic?.kind || n.style,
          title: n.title || '',
          ...(n.body ? { body: n.body } : {})
        })),
        edgeCount: (board.scene.edges || []).length
      };
    } else {
      ir.mode = 'structured';
      ir[board.kind] = Core.clone(board[board.kind]);
    }
    return ir;
  }

  function buildAiEditBrief(board, options = {}) {
    if (!board || typeof board !== 'object') {
      return { ok: false, prompt: '', approxTokens: 0, ir: null, maskedCount: 0 };
    }
    const { board: safeBoard, maskedCount } = maskBoardForBrief(board);
    const ir = compactSemanticIR(safeBoard);
    const requestNote = typeof options.request === 'string' && options.request.trim()
      ? options.request.trim()
      : '(여기에 수정 요청을 입력하세요. 예: 2단계 문구를 간결하게 다듬고 강조 단계를 변경해 주세요)';
    const hexLine = [
      'primary ' + ir.paletteHex.primary,
      'secondary ' + ir.paletteHex.secondary,
      'accent ' + ir.paletteHex.accent,
      'tint ' + ir.paletteHex.tint,
      'ink ' + ir.paletteHex.ink,
      'border ' + ir.paletteHex.border
    ].join(', ');

    const lines = [
      '[diff.plate AI 수정 브리프]',
      '요청: ' + requestNote,
      '',
      '[제약조건]',
      '- 삽입 폭: ' + ir.widthMm + 'mm | 팔레트: ' + ir.palette + ' (' + hexLine + ')',
      '- 서체: ' + ir.face + ' | Good Rag: ' + ir.ragMode + ' | 모서리: ' + ir.cornerStyle + ' | 선 굵기: ' + ir.strokeScale,
      '- 금지 규칙: 이메일, 전화번호, 개인식별번호, 7자리 이상 연속 숫자, em-dash, 외부 URL, 실제 기관명 삽입 금지',
      '- 각 칸 문구는 형제 칸과 균형 잡힌 간결한 한국어로 작성하세요.',
      '',
      '[현재 보드 IR]',
      JSON.stringify(ir),
      '',
      '[반환 형식 (설명 없이 JSON 패치 또는 Layer SVG만 반환)]',
      '{ "patch": { "title": "수정된 제목", "' + ir.kind + '": { ...수정할 필드만 포함... } } }'
    ];
    const prompt = lines.join('\n');
    const approxTokens = Math.max(1, Math.ceil(prompt.length / 2.6));
    return { ok: true, prompt, approxTokens, ir, maskedCount };
  }

  function stripCodeFences(raw) {
    const trimmed = String(raw ?? '').trim();
    const fence = /^```(?:json|svg|xml)?\s*\n?([\s\S]*?)\n?```$/i.exec(trimmed);
    return fence ? fence[1].trim() : trimmed;
  }

  function mergeArrayById(currentArr, patchArr, keyField = 'id') {
    if (!Array.isArray(patchArr)) return currentArr;
    const baseById = new Map((currentArr || []).map(item => [item?.[keyField], item]));
    const template = currentArr?.[0];
    return patchArr.map((entry, idx) => {
      if (!entry || typeof entry !== 'object' || Array.isArray(entry)) return entry;
      const existing = entry[keyField] != null ? baseById.get(entry[keyField]) : currentArr?.[idx];
      if (existing && typeof existing === 'object') {
        return { ...Core.clone(existing), ...Core.clone(entry) };
      }
      const fallbackId = keyField === 'key' ? 'c' + (idx + 1) : 'p' + (idx + 1);
      const defaults = template && typeof template === 'object' ? Core.clone(template) : {};
      const merged = { ...defaults, ...Core.clone(entry) };
      if (!merged[keyField]) merged[keyField] = fallbackId;
      if (Object.hasOwn(defaults, 'status') && !merged.status) merged.status = 'normal';
      return merged;
    });
  }

  // Fixed slots and matrix cells are positional. A partial patch must preserve
  // untouched siblings, including the tail of a row.
  function mergeStructure(current, patch) {
    if (!patch || typeof patch !== 'object') return patch;
    if (!current || typeof current !== 'object' || Array.isArray(current) !== Array.isArray(patch)) return Core.clone(patch);
    const next = Core.clone(current);
    for (const [key, value] of Object.entries(patch)) {
      if (['__proto__', 'constructor', 'prototype'].includes(key)) continue;
      if (Array.isArray(current) && value === null) continue;
      next[key] = mergeStructure(current[key], value);
    }
    return next;
  }

  function mergeEnginePatch(currentEngine, patchEngine, kind) {
    if (Core.STRUCTURE_KINDS.includes(kind)) return mergeStructure(currentEngine, patchEngine);
    if (!patchEngine || typeof patchEngine !== 'object' || Array.isArray(patchEngine)) return currentEngine;
    const next = Core.clone(currentEngine || {});
    for (const [k, v] of Object.entries(patchEngine)) {
      if (['__proto__', 'constructor', 'prototype'].includes(k)) continue;
      if (Array.isArray(v) && Array.isArray(next[k])) {
        const keyField = k === 'columns' ? 'key' : 'id';
        const isObjList = v.every(it => it && typeof it === 'object' && !Array.isArray(it));
        next[k] = isObjList ? mergeArrayById(next[k], v, keyField) : Core.clone(v);
      } else if (v && typeof v === 'object' && !Array.isArray(v) && next[k] && typeof next[k] === 'object' && !Array.isArray(next[k])) {
        next[k] = { ...next[k], ...Core.clone(v) };
      } else {
        next[k] = Core.clone(v);
      }
    }
    return next;
  }

  function buildFieldChangeList(baseBoard, candidateBoard, diff) {
    const changes = [];
    const labelOf = path => typeof Core.formatFieldPathKorean === 'function'
      ? Core.formatFieldPathKorean(path, candidateBoard)
      : path;
    const metaNames = {
      title: '그림 제목',
      kicker: '상단 머리말',
      kind: '도식 유형',
      palette: '팔레트',
      customPalette: '커스텀 HEX 팔레트',
      face: '서체',
      mm: '삽입 폭(mm)',
      dpi: '해상도(dpi)',
      scaleMode: '가독성 모드',
      ragMode: 'Good Rag',
      cornerStyle: '모서리 스타일',
      strokeScale: '선 굵기 토큰',
      cardPadding: '카드 여백',
      cardLeading: '줄 간격',
      showChecks: '확인필요 표시'
    };
    for (const mc of (diff.metaChanges || [])) {
      changes.push({
        kind: 'meta', path: mc.field,
        type: 'modified',
        label: metaNames[mc.field] || labelOf(mc.field),
        before: typeof mc.before === 'object' ? JSON.stringify(mc.before) : String(mc.before ?? ''),
        after: typeof mc.after === 'object' ? JSON.stringify(mc.after) : String(mc.after ?? '')
      });
    }
    for (const ic of (diff.itemChanges || [])) {
      const idx = Core.EDITORIAL_ENGINE_KINDS.includes(ic.engine) && /^idx-\d+$/.test(ic.id)
        ? Number(ic.id.slice(4))
        : (candidateBoard[ic.engine]?.[ic.collection] || []).findIndex(x => (x.id ?? x.key) === ic.id);
      const basePath = ic.engine + '.' + ic.collection + '.' + Math.max(0, idx);
      if (ic.type === 'modified' && ic.changedFields?.length) {
        for (const f of ic.changedFields) {
          const p = basePath + '.' + f;
          const bVal = Array.isArray(ic.before?.[f]) ? ic.before[f].join(' / ') : String(ic.before?.[f] ?? '');
          const aVal = Array.isArray(ic.after?.[f]) ? ic.after[f].join(' / ') : String(ic.after?.[f] ?? '');
          changes.push({
            kind: 'item',
            type: 'modified',
            path: p,
            label: labelOf(p),
            before: bVal,
            after: aVal
          });
        }
      } else {
        const title = ic.after?.title || ic.after?.label || ic.after?.text || ic.before?.title || ic.before?.label || ic.before?.text || ic.id;
        changes.push({
          kind: 'item',
          type: ic.type,
          path: basePath,
          label: labelOf(basePath),
          before: ic.type === 'removed' ? String(title) : '',
          after: ic.type === 'added' ? String(title) : ''
        });
      }
    }
    for (const sc of (diff.sceneChanges || [])) {
      const title = sc.after?.title || sc.before?.title || sc.id;
      changes.push({
        kind: 'scene',
        type: sc.type,
        label: (sc.collection === 'edges' ? '연결선 ' : '자유 배치 요소 ') + String(title).slice(0, 24),
        before: sc.before?.title || sc.before?.label || '',
        after: sc.after?.title || sc.after?.label || ''
      });
    }
    return changes;
  }

  function parseAiPatchInput(rawText, currentBoard, options = {}) {
    if (!currentBoard || typeof currentBoard !== 'object') {
      return { ok: false, error: '현재 보드 정보가 없습니다.' };
    }
    const cleaned = stripCodeFences(rawText);
    if (!cleaned) {
      return { ok: false, error: 'AI가 반환한 JSON 패치 또는 Layer SVG 코드를 붙여넣어 주세요.' };
    }

    const screeningMode = options.screeningMode === 'working' ? 'working' : 'strict';
    let candidate = null;
    let inputType = 'json-patch';

    if (/<svg[\s>][\s\S]*<\/svg>/i.test(cleaned)) {
      inputType = 'svg';
      const ir = typeof Core.extractIRFromSVG === 'function' ? Core.extractIRFromSVG(cleaned) : { found: false };
      if (ir.ok && ir.found && ir.board) {
        candidate = Core.clone(ir.board);
      } else if (typeof Core.importSvgToBoard === 'function') {
        const imported = Core.importSvgToBoard(cleaned, 'ai-patch.svg');
        if (!imported) return { ok: false, error: '붙여넣은 SVG 코드를 파싱할 수 없습니다.' };
        candidate = imported;
      } else {
        return { ok: false, error: 'SVG 파서를 사용할 수 없습니다.' };
      }
      candidate.id = currentBoard.id;
      candidate.revision = Math.min(9999, (currentBoard.revision || 1) + 1);
      candidate.revisions = Core.clone(currentBoard.revisions || []);
      candidate.mailBase = currentBoard.mailBase ? Core.clone(currentBoard.mailBase) : null;
      candidate.mailDraft = currentBoard.mailDraft ? Core.clone(currentBoard.mailDraft) : null;
    } else {
      let parsed;
      try {
        parsed = JSON.parse(cleaned);
      } catch (err) {
        return { ok: false, error: 'JSON 파싱 실패: ' + err.message };
      }
      if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
        return { ok: false, error: 'JSON 패치는 객체({ "patch": { ... } } 또는 보드 필드 객체) 형식이어야 합니다.' };
      }

      const patchObj = (parsed.patch && typeof parsed.patch === 'object' && !Array.isArray(parsed.patch))
        ? parsed.patch
        : (parsed.board && typeof parsed.board === 'object' && !Array.isArray(parsed.board))
          ? parsed.board
          : parsed;

      candidate = Core.clone(currentBoard);

      // Apply dot-path ops if present
      if (Array.isArray(patchObj.ops)) {
        for (const op of patchObj.ops) {
          if (op && typeof op.path === 'string') {
            Core.setValueAtPath(candidate, op.path, Core.clone(op.value));
          }
        }
      }

      // Apply top-level allowed keys
      for (const key of TOP_PATCH_KEYS) {
        if (!Object.hasOwn(patchObj, key)) continue;
        if (key === 'customPalette') {
          const sanitized = typeof Core.sanitizeCustomPalette === 'function'
            ? Core.sanitizeCustomPalette(patchObj.customPalette)
            : patchObj.customPalette;
          if (sanitized) candidate.customPalette = sanitized;
          else delete candidate.customPalette;
        } else {
          candidate[key] = Core.clone(patchObj[key]);
        }
      }
      if (Object.hasOwn(patchObj, 'widthMm') && Number.isInteger(Number(patchObj.widthMm))) {
        candidate.mm = Number(patchObj.widthMm);
      }

      // Apply engine-specific patches
      for (const eng of ENGINE_KEYS) {
        if (Object.hasOwn(patchObj, eng) && patchObj[eng] && typeof patchObj[eng] === 'object') {
          candidate[eng] = mergeEnginePatch(candidate[eng], patchObj[eng], eng);
        }
      }
      if (Object.hasOwn(patchObj, 'data') && patchObj.data && typeof patchObj.data === 'object') {
        const targetEng = ENGINE_KEYS.includes(candidate.kind) ? candidate.kind : currentBoard.kind;
        candidate[targetEng] = mergeEnginePatch(candidate[targetEng], patchObj.data, targetEng);
      }

      // Apply scene patch if provided
      if (patchObj.scene && typeof patchObj.scene === 'object') {
        if (candidate.scene && Array.isArray(patchObj.scene.nodes)) {
          candidate.scene = {
            ...candidate.scene,
            ...Core.clone(patchObj.scene),
            nodes: mergeArrayById(candidate.scene.nodes, patchObj.scene.nodes, 'id')
          };
        } else if (Core.validateScene(patchObj.scene)) {
          candidate.scene = Core.clone(patchObj.scene);
        }
      }

      candidate = Core.normalizeBoard(candidate);
      if (!Core.validBoard(candidate)) {
        return { ok: false, error: '패치를 적용한 결과가 diff.plate 보드 스키마 검증을 통과하지 못했습니다.' };
      }
    }

    const piiReport = typeof Core.screenPII === 'function'
      ? Core.screenPII(candidate, { mode: screeningMode })
      : Core.screenProject({ boards: [candidate] }, { mode: screeningMode });
    if (!piiReport.ok) {
      return {
        ok: false,
        blocked: true,
        error: 'AI 패치에 개인정보 형식 후보(' + piiReport.errors.length + '건)가 포함되어 적용을 차단했습니다.',
        piiReport
      };
    }

    const diff = Core.computeBoardDiff(currentBoard, candidate);
    const fieldChanges = buildFieldChangeList(currentBoard, candidate, diff);
    return {
      ok: true,
      blocked: false,
      inputType,
      candidateBoard: candidate,
      diff,
      fieldChanges,
      hasChanges: diff.stats.total > 0 || diff.summary.length > 0,
      piiReport
    };
  }

  Object.assign(Core, {
    buildAiEditBrief,
    parseAiPatchInput
  });
})(typeof globalThis !== 'undefined' ? globalThis : window);
