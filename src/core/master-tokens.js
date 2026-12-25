(function (root) {
  'use strict';
  const Core = (root.DiffPlateCore = root.DiffPlateCore || {});

  const isHex = value => typeof value === 'string' && /^#[0-9a-f]{6}$/i.test(value.trim());
  const normalizeHex = value => isHex(value) ? value.trim().toUpperCase() : null;

  const CORNER_STYLES = {
    sharp: { id: 'sharp', label: '직각 (0px · r값 없음)', shortLabel: '직각 0px', radius: 0, badgeRadius: 0 },
    balanced: { id: 'balanced', label: '기본 (8px · 균형)', shortLabel: '기본 8px', radius: 8, badgeRadius: 5 },
    soft: { id: 'soft', label: '둥글게 (14px · 부드러움)', shortLabel: '둥글게 14px', radius: 14, badgeRadius: 8 }
  };

  const STROKE_SCALES = {
    thin: { id: 'thin', label: '얇게 (0.85x)', shortLabel: '얇게', mult: 0.85 },
    normal: { id: 'normal', label: '보통 (1.0x)', shortLabel: '보통', mult: 1.0 },
    bold: { id: 'bold', label: '굵게 (1.3x)', shortLabel: '굵게', mult: 1.3 }
  };

  const PALETTE_EDIT_FIELDS = [
    { key: 'primary', label: '주색 (primary)' },
    { key: 'secondary', label: '보조 (secondary)' },
    { key: 'accent', label: '강조 (accent)' },
    { key: 'tint', label: '연한 배경 (tint)' },
    { key: 'ink', label: '본문 글자 (ink)' },
    { key: 'border', label: '테두리 (border)' }
  ];

  const ALLOWED_PALETTE_KEYS = [
    'primary', 'secondary', 'accent', 'tint', 'headerTint', 'paper',
    'ink', 'muted', 'border', 'checkBg', 'checkBorder', 'checkInk'
  ];

  function sanitizeCustomPalette(raw) {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
    const out = {};
    for (const key of ALLOWED_PALETTE_KEYS) {
      if (!Object.hasOwn(raw, key)) continue;
      const hex = normalizeHex(raw[key]);
      if (hex) out[key] = hex;
    }
    return Object.keys(out).length ? out : null;
  }

  function resolveBoardPalette(board) {
    const presetKey = board && typeof board.palette === 'string' && Object.hasOwn(Core.PALETTES || {}, board.palette)
      ? board.palette
      : 'cobalt';
    const base = (Core.PALETTES && Core.PALETTES[presetKey]) || {
      primary: '#002F8D', secondary: '#2452B3', accent: '#0F766E',
      tint: '#EDF2FC', paper: '#FFFFFF', ink: '#121C2D', muted: '#52627A', border: '#9FB5D6',
      checkBg: '#FFF8EA', checkBorder: '#B76A25', checkInk: '#7F4412'
    };
    const merged = { ...base };
    if (Core.EDITORIAL_ENGINE_KINDS?.includes(board?.kind)) merged.border = base.muted;
    const custom = sanitizeCustomPalette(board?.customPalette);
    if (custom) {
      for (const [k, v] of Object.entries(custom)) {
        merged[k] = v;
      }
    }
    return merged;
  }

  function defaultCornerStyleForPalette(palette) {
    const preset = typeof palette === 'string' && Core.PALETTES && Object.hasOwn(Core.PALETTES, palette)
      ? Core.PALETTES[palette]
      : null;
    return preset && Object.hasOwn(CORNER_STYLES, preset.defaultCornerStyle)
      ? preset.defaultCornerStyle
      : 'balanced';
  }

  function resolveBoardCornerStyle(board) {
    if (board && Object.hasOwn(CORNER_STYLES, board.cornerStyle)) {
      return board.cornerStyle;
    }
    return defaultCornerStyleForPalette(board?.palette);
  }

  function resolveBoardCornerRadius(board, requestedRadius = 8) {
    const base = Number.isFinite(requestedRadius) ? requestedRadius : 8;
    if (base <= 0) return 0;
    const style = resolveBoardCornerStyle(board);
    if (style === 'sharp') return 0;
    if (style === 'soft') return base >= 6 ? Math.max(base, 14) : Math.max(base, 8);
    return base;
  }

  function resolveBoardStrokeMultiplier(board) {
    const key = board?.strokeScale || 'normal';
    return (STROKE_SCALES[key] || STROKE_SCALES.normal).mult;
  }

  function extractMasterTokens(project, activeBoard) {
    const b = activeBoard || project?.boards?.find(item => item.id === project?.activeBoardId) || project?.boards?.[0] || {};
    const saved = project?.masterTokens || {};
    const palette = Object.hasOwn(Core.PALETTES || {}, saved.palette)
      ? saved.palette
      : (Object.hasOwn(Core.PALETTES || {}, b.palette) ? b.palette : 'cobalt');
    const face = Object.hasOwn(Core.FACES || {}, saved.face)
      ? saved.face
      : (Object.hasOwn(Core.FACES || {}, b.face) ? b.face : 'reportPair');
    const cornerStyle = Object.hasOwn(CORNER_STYLES, saved.cornerStyle)
      ? saved.cornerStyle
      : (Object.hasOwn(CORNER_STYLES, b.cornerStyle) ? b.cornerStyle : defaultCornerStyleForPalette(palette));
    const strokeScale = Object.hasOwn(STROKE_SCALES, saved.strokeScale)
      ? saved.strokeScale
      : (Object.hasOwn(STROKE_SCALES, b.strokeScale) ? b.strokeScale : 'normal');
    const mm = Number.isInteger(saved.mm) && saved.mm >= 60 && saved.mm <= 350
      ? saved.mm
      : (Number.isInteger(b.mm) && b.mm >= 60 && b.mm <= 350 ? b.mm : 160);
    const dpi = [150, 300, 600].includes(saved.dpi)
      ? saved.dpi
      : ([150, 300, 600].includes(b.dpi) ? b.dpi : 300);
    const svgProfile = ['used-weights', 'hwpx-lite', 'full-embed'].includes(saved.svgProfile)
      ? saved.svgProfile
      : 'hwpx-lite';
    const cardPadding = saved.cardPadding === 'generous' || b.cardPadding === 'generous' ? 'generous' : 'balanced';
    const cardLeading = saved.cardLeading === 'regular' || b.cardLeading === 'regular' ? 'regular' : 'tight';
    const customPalette = sanitizeCustomPalette(saved.customPalette !== undefined ? saved.customPalette : b.customPalette);
    return {
      palette,
      customPalette,
      face,
      cornerStyle,
      strokeScale,
      mm,
      dpi,
      svgProfile,
      cardPadding,
      cardLeading
    };
  }

  function applyMasterTokensToProject(project, rawTokens, options = {}) {
    if (!project || !Array.isArray(project.boards)) {
      return { ok: false, project, updatedCount: 0, tokens: null };
    }
    const targetProject = options.mutate ? project : Core.clone(project);
    const current = extractMasterTokens(targetProject);
    const nextPalette = Object.hasOwn(Core.PALETTES || {}, rawTokens?.palette) ? rawTokens.palette : current.palette;
    const paletteChanged = nextPalette !== current.palette;
    const nextCornerStyle = Object.hasOwn(CORNER_STYLES, rawTokens?.cornerStyle)
      ? rawTokens.cornerStyle
      : (paletteChanged && Core.PALETTES?.[nextPalette]?.defaultCornerStyle
        ? defaultCornerStyleForPalette(nextPalette)
        : current.cornerStyle);
    const tokens = {
      palette: nextPalette,
      customPalette: rawTokens && Object.hasOwn(rawTokens, 'customPalette')
        ? sanitizeCustomPalette(rawTokens.customPalette)
        : current.customPalette,
      face: Object.hasOwn(Core.FACES || {}, rawTokens?.face) ? rawTokens.face : current.face,
      cornerStyle: nextCornerStyle,
      strokeScale: Object.hasOwn(STROKE_SCALES, rawTokens?.strokeScale) ? rawTokens.strokeScale : current.strokeScale,
      mm: Number.isInteger(Number(rawTokens?.mm)) && Number(rawTokens.mm) >= 60 && Number(rawTokens.mm) <= 350
        ? Number(rawTokens.mm)
        : current.mm,
      dpi: [150, 300, 600].includes(Number(rawTokens?.dpi)) ? Number(rawTokens.dpi) : current.dpi,
      svgProfile: ['used-weights', 'hwpx-lite', 'full-embed'].includes(rawTokens?.svgProfile)
        ? rawTokens.svgProfile
        : current.svgProfile,
      cardPadding: rawTokens?.cardPadding === 'generous' ? 'generous' : (rawTokens?.cardPadding === 'balanced' ? 'balanced' : current.cardPadding),
      cardLeading: rawTokens?.cardLeading === 'regular' ? 'regular' : (rawTokens?.cardLeading === 'tight' ? 'tight' : current.cardLeading)
    };

    targetProject.masterTokens = Core.clone(tokens);
    targetProject.printStyle = {
      palette: tokens.palette,
      face: tokens.face,
      mm: tokens.mm,
      dpi: tokens.dpi,
      maxHeightMm: targetProject.printStyle?.maxHeightMm || 250,
      cardPadding: tokens.cardPadding,
      cardLeading: tokens.cardLeading
    };

    let updatedCount = 0;
    for (const item of targetProject.boards) {
      item.palette = tokens.palette;
      if (tokens.customPalette) item.customPalette = Core.clone(tokens.customPalette);
      else delete item.customPalette;
      item.face = tokens.face;
      item.cornerStyle = tokens.cornerStyle;
      item.strokeScale = tokens.strokeScale;
      item.mm = tokens.mm;
      item.dpi = tokens.dpi;
      item.cardPadding = tokens.cardPadding;
      item.cardLeading = tokens.cardLeading;
      if (item.scene && item.scene.enabled !== false && typeof Core.measureSceneLayout === 'function') {
        for (let pass = 0; pass < 2; pass++) {
          const measured = Core.measureSceneLayout(item);
          if (!measured?.overflow?.length) break;
          for (const ov of measured.overflow) {
            const node = item.scene.nodes.find(n => n.id === ov.id);
            if (!node) continue;
            if (ov.widthOverflow && ov.requiredWidth > node.w) {
              const needW = Math.ceil(ov.requiredWidth + 6);
              if (node.x + needW > 600) {
                node.x = Math.max(0, 600 - needW);
              }
              node.w = Math.min(600 - node.x, needW);
            }
            if (node.graphic?.kind === 'text' && Number.isFinite(ov.textTop) && ov.textTop < 0) {
              const shift = Math.ceil(-ov.textTop + 1);
              node.graphic.baseline = Math.min(120, Math.round((node.graphic.baseline + shift) * 100) / 100);
              node.h = Math.min(item.scene.height - node.y, Math.ceil(Math.max(node.h, ov.requiredHeight + shift) + 2));
            } else if (ov.heightOverflow && ov.requiredHeight > node.h) {
              const needH = Math.ceil(ov.requiredHeight + 4);
              if (node.y + needH > item.scene.height) {
                item.scene.height = Math.min(2400, Math.ceil(node.y + needH + 12));
              }
              node.h = Math.min(item.scene.height - node.y, needH);
            }
          }
        }
      }
      updatedCount++;
    }

    return { ok: true, project: targetProject, updatedCount, tokens };
  }

  function evaluateWorkspacePreflight(project, options = {}) {
    const boards = Array.isArray(project?.boards) ? project.boards : [];
    const screeningMode = options.screeningMode === 'working' ? 'working' : 'strict';
    const svgProfile = ['used-weights', 'hwpx-lite', 'full-embed'].includes(options.svgProfile)
      ? options.svgProfile
      : (project?.masterTokens?.svgProfile || 'used-weights');
    const embedIR = options.embedIR !== false;
    const maxHeightMm = project?.printStyle?.maxHeightMm || 250;

    const rows = [];
    let green = 0;
    let amber = 0;
    let red = 0;

    boards.forEach((b, index) => {
      const pii = typeof Core.screenPII === 'function'
        ? Core.screenPII(b, { mode: screeningMode })
        : Core.screenProject({ boards: [b] }, { mode: screeningMode });
      const metrics = typeof Core.analyzePrintMetrics === 'function'
        ? Core.analyzePrintMetrics(b)
        : { widthMm: b.mm || 160, heightMm: 100, minFontPt: 10, minStrokePt: 0.6, warnings: [], textBalance: { issueCount: 0, issues: [] } };
      const layoutIssues = (b.scene && b.scene.enabled !== false && typeof Core.auditSceneLayout === 'function')
        ? Core.auditSceneLayout(b)
        : [];
      const balanceCount = metrics.textBalance?.issueCount || 0;
      const bwIssueCount = metrics.bwContrast?.issueCount || 0;

      let svgBytes = 0;
      let exportError = '';
      if (pii.errors.length === 0 && typeof Core.serializeSVGForExport === 'function') {
        try {
          const svg = Core.serializeSVGForExport(b, null, { svgProfile, embedIR, screeningMode });
          svgBytes = typeof Core.measureUtf8Bytes === 'function' ? Core.measureUtf8Bytes(svg) : svg.length;
        } catch (err) {
          exportError = err?.message || '출력 오류';
        }
      }

      const reasons = [];
      if (pii.errors.length > 0) reasons.push('개인정보·차단 ' + pii.errors.length + '건');
      if (exportError) reasons.push(exportError);
      if (metrics.warnings.length > 0) reasons.push(...metrics.warnings);
      if (metrics.heightMm > maxHeightMm + 0.05) reasons.push('높이 초과(' + metrics.heightMm.toFixed(0) + 'mm)');
      if (balanceCount > 0) reasons.push('글자 균형·여백 주의 ' + balanceCount + '건');
      if (bwIssueCount > 0) reasons.push('흑백 명도차 ' + bwIssueCount + '건');
      if (layoutIssues.length > 0) reasons.push('레이아웃 검수 ' + layoutIssues.length + '건');

      let status = 'green';
      let statusLabel = '인쇄 적합';
      if (pii.errors.length > 0 || exportError) {
        status = 'red';
        statusLabel = pii.errors.length > 0 ? '차단·PII' : '차단·오류';
        red++;
      } else if (reasons.length > 0 || pii.warnings.length > 0) {
        status = 'amber';
        statusLabel = balanceCount > 0 && metrics.warnings.length === 0 ? '균형 주의' : '주의';
        amber++;
      } else {
        green++;
      }

      const kb = svgBytes / 1024;
      const svgKbLabel = svgBytes > 0 ? (kb >= 100 ? Math.round(kb) + ' KB' : kb.toFixed(1) + ' KB') : '-';

      rows.push({
        boardId: b.id,
        index,
        seq: String(index + 1).padStart(2, '0'),
        title: b.title || ('보드 ' + (index + 1)),
        kind: b.kind,
        kindLabel: Core.BOARD_KINDS?.[b.kind] || b.kind,
        widthMm: metrics.widthMm,
        heightMm: Math.round(metrics.heightMm * 10) / 10,
        minFontPt: Math.round(metrics.minFontPt * 10) / 10,
        svgBytes,
        svgKbLabel,
        piiErrors: pii.errors.length,
        piiWarnings: pii.warnings.length,
        balanceIssueCount: balanceCount,
        warningCount: reasons.length,
        status,
        statusLabel,
        reasons
      });
    });

    return {
      total: boards.length,
      green,
      amber,
      red,
      svgProfile,
      rows
    };
  }

  Object.assign(Core, {
    CORNER_STYLES,
    STROKE_SCALES,
    PALETTE_EDIT_FIELDS,
    sanitizeCustomPalette,
    resolveBoardPalette,
    defaultCornerStyleForPalette,
    resolveBoardCornerStyle,
    resolveBoardCornerRadius,
    resolveBoardStrokeMultiplier,
    extractMasterTokens,
    applyMasterTokensToProject,
    evaluateWorkspacePreflight
  });
})(typeof globalThis !== 'undefined' ? globalThis : window);
