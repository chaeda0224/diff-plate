(function (root) {
  'use strict';
  const Core = (root.DiffPlateCore = root.DiffPlateCore || {});

  const PRINT_PROFILES = {
    full: { id: 'full', label: 'A4 전폭', minMm: 135, maxMm: 350, targetMinFontPt: 10.0 },
    medium: { id: 'medium', label: '중폭·넓은 표', minMm: 95, maxMm: 134, targetMinFontPt: 8.0 },
    compact: { id: 'compact', label: '표 안 반응형', minMm: 60, maxMm: 94, targetMinFontPt: 8.0 }
  };

  function getPrintProfile(widthMm) {
    const mm = Number(widthMm) || 160;
    if (mm >= 135) return PRINT_PROFILES.full;
    if (mm >= 95) return PRINT_PROFILES.medium;
    return PRINT_PROFILES.compact;
  }

  function resolveReflowBoard(board) {
    if (!board || typeof board !== 'object') {
      return { board, active: false, profile: PRINT_PROFILES.full, layoutNote: '', targetMinFontPt: 10.0 };
    }
    const profile = getPrintProfile(board.mm);
    const hasScene = Boolean(board.scene && board.scene.enabled !== false);
    const enabled = board.responsiveReflow !== false;
    if (hasScene || !enabled || profile.id !== 'compact') {
      return {
        board,
        active: false,
        profile,
        layoutNote: '',
        targetMinFontPt: profile.targetMinFontPt
      };
    }

    const next = Core.clone(board);
    let layoutNote = '표 안 자동 재배치';

    if (next.kind === 'process' && next.process) {
      if ((next.process.cols || 3) > 2) {
        next.process.cols = 2;
        layoutNote = '2열 단계 자동 재배치';
      } else {
        layoutNote = '2열 컴팩트 배치';
      }
    } else if (next.kind === 'bento' && next.bento) {
      if ((next.bento.cols || 2) > 2) {
        next.bento.cols = 2;
        layoutNote = '2열 카드 자동 재배치';
      } else {
        layoutNote = '2열 카드 컴팩트 배치';
      }
    } else if (next.kind === 'timeline' && next.timeline) {
      if (next.timeline.mode === 'gantt' || next.timeline.mode === 'tracks') {
        next.timeline.mode = 'staircase';
        layoutNote = '세로 적층 로드맵 재배치';
      } else {
        layoutNote = '2열 마일스톤 재배치';
      }
    } else if (next.kind === 'compare' && next.compare) {
      if (next.compare.layout === 'columns' && Array.isArray(next.compare.pairs) && next.compare.pairs.length) {
        next.compare.layout = 'rows';
        layoutNote = '행별 대조 자동 재배치';
      } else {
        layoutNote = '컴팩트 대조 배치';
      }
    } else if (next.kind === 'hybrid' && next.hybrid) {
      if (next.hybrid.arrangement !== 'stack') {
        next.hybrid.arrangement = 'stack';
        layoutNote = '상하 적층 자동 재배치';
      } else {
        layoutNote = '상하 도식+표 컴팩트 배치';
      }
    } else if (next.kind === 'matrix' && next.matrix) {
      if ((next.matrix.gridCols || 2) > 2) {
        next.matrix.gridCols = 2;
        layoutNote = '2열 매트릭스 자동 재배치';
      } else {
        layoutNote = '2×2 구획 컴팩트 배치';
      }
    } else if (next.kind === 'hierarchy' && next.hierarchy) {
      if (next.hierarchy.direction === 'right') {
        next.hierarchy.direction = 'down';
        layoutNote = '세로 위계 자동 재배치';
      } else {
        layoutNote = '세로 계층 컴팩트 배치';
      }
    } else if (next.kind === 'swimlane' && next.swimlane) {
      if (next.swimlane.orientation === 'vertical') {
        next.swimlane.orientation = 'horizontal';
        layoutNote = '가로 레인 자동 재배치';
      } else {
        layoutNote = '컴팩트 레인 배치';
      }
    } else if (next.kind === 'layers' && next.layers) {
      layoutNote = '2열 기둥·계층 재배치';
    } else if (next.kind === 'cycle' && next.cycle) {
      layoutNote = '2열 순환·허브 재배치';
    } else if (next.kind === 'kpi' && next.kpi) {
      layoutNote = '컴팩트 성과판 재배치';
    } else if (next.kind === 'waterfall' && next.waterfall) {
      layoutNote = '폭포·누적바 세로 적층 재배치';
    } else if (next.kind === 'slope' && next.slope) {
      layoutNote = '슬로프·유닛 세로 적층 재배치';
    } else if (next.kind === 'skyline' && next.skyline) {
      layoutNote = '스카이라인·지층 컴팩트 재배치';
    } else if (next.kind === 'sankey' && next.sankey) {
      layoutNote = '생키·스펙트럼 세로 적층 재배치';
    } else if (next.kind === 'lollipop' && next.lollipop) {
      layoutNote = '롤리팝·표본유닛 컴팩트 재배치';
    } else if (Core.STRUCTURE_KINDS.includes(next.kind)) {
      layoutNote = {
        strata: '전략군별 두 기둥 재배치', stairway: '거버넌스 상단 재배치', mirror: '판단 기준 중심 재배치',
        blueprint: '도관 두 열과 이용자 전후 재배치', crossmatrix: '검증 사례 하단 재배치', radial: '의결 기구 상단 재배치'
      }[next.kind];
    }

    return {
      board: next,
      active: true,
      profile,
      layoutNote,
      targetMinFontPt: Core.EDITORIAL_ENGINE_KINDS.includes(board.kind) ? 9 : 8
    };
  }

  const isHex = color => typeof color === 'string' && /^#[0-9a-f]{6}$/i.test(color);

  function toGrayscaleHex(hex) {
    if (!isHex(hex)) return '#808080';
    const [r, g, b] = [1, 3, 5].map(offset => parseInt(hex.slice(offset, offset + 2), 16));
    const v = Math.round(r * 0.213 + g * 0.715 + b * 0.072).toString(16).padStart(2, '0');
    return '#' + v.repeat(3);
  }

  function hexLuminance(hex) {
    if (!isHex(hex)) return 0.5;
    const [r, g, b] = [1, 3, 5].map(offset => {
      const c = parseInt(hex.slice(offset, offset + 2), 16) / 255;
      const a = 0.055;
      return c <= 0.04 ? c / 12.92 : Math.pow((c + a) / (1 + a), 2.4);
    });
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  }

  function bwContrastRatio(fgHex, bgHex) {
    const l1 = hexLuminance(toGrayscaleHex(fgHex));
    const l2 = hexLuminance(toGrayscaleHex(bgHex));
    return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
  }

  function auditBwContrast(board) {
    if (!board || typeof board !== 'object') {
      return { ok: true, issueCount: 0, warnings: [], minRatio: 21 };
    }
    const warnings = [];
    let minRatio = 21;
    const record = (id, kind, label, fg, bg, required = 3.0) => {
      if (!isHex(fg) || !isHex(bg)) return;
      const ratio = bwContrastRatio(fg, bg);
      if (ratio < minRatio) minRatio = ratio;
      if (ratio < required - 0.05) {
        warnings.push({
          id,
          kind,
          label,
          fg: fg.toUpperCase(),
          bg: bg.toUpperCase(),
          ratio: Math.round(ratio * 100) / 100,
          required,
          message: label + ' 흑백 명도 대비 ' + ratio.toFixed(1) + ':1 (기준 ' + required.toFixed(1) + ':1 미만)'
        });
      }
    };

    const scene = board.scene && board.scene.enabled !== false ? board.scene : null;
    if (scene) {
      const layerMap = new Map((scene.layers || []).map(l => [l.id, l]));
      const visible = scene.nodes.filter(n => !n.hidden && !(n.layerId && layerMap.get(n.layerId)?.visible === false));
      const shapes = visible.filter(n => (n.graphic?.kind === 'rect' || n.graphic?.kind === 'ellipse') && isHex(n.graphic.fill));
      visible.forEach((node, idx) => {
        if (node.graphic?.kind === 'text' && (node.title || '').trim()) {
          const fg = isHex(node.graphic.fill) ? node.graphic.fill : '#121C2D';
          const cx = node.x + node.w / 2;
          const cy = node.y + node.h / 2;
          let bg = '#FFFFFF';
          for (const sh of shapes) {
            if (visible.indexOf(sh) >= idx) break;
            if (cx >= sh.x && cx <= sh.x + sh.w && cy >= sh.y && cy <= sh.y + sh.h) bg = sh.graphic.fill;
          }
          const lbl = (node.title || '').trim().slice(0, 18) || node.id;
          record('bw-text-' + node.id, 'text', '텍스트 "' + lbl + '"', fg, bg, 3.0);
        }
        if (node.graphic && isHex(node.graphic.stroke) && (node.graphic.strokeWidth || 0) > 0) {
          const bg = isHex(node.graphic.fill) ? node.graphic.fill : '#FFFFFF';
          record('bw-stroke-' + node.id, 'border', '테두리 "' + (node.title || node.id).slice(0, 16) + '"', node.graphic.stroke, bg, 3.0);
        }
      });
    } else {
      const reflow = resolveReflowBoard(board);
      const compact = board.scaleMode === 'compact' || reflow.active;
      const base = typeof Core.resolveBoardPalette === 'function'
        ? Core.resolveBoardPalette(board)
        : (Core.PALETTES[board.palette] || Core.PALETTES.cobalt);
      const pal = compact ? { ...base, border: base.muted } : base;
      record('bw-primary-paper', 'text', '주제목·배경', pal.primary, pal.paper, 4.5);
      record('bw-ink-tint', 'text', '본문·강조배경', pal.ink, pal.tint, 4.5);
      record('bw-muted-tint', 'text', '보조문구·강조배경', pal.muted, pal.tint, 3.0);
      record('bw-accent-paper', 'text', '강조색·흰배경', pal.accent, pal.paper, 3.0);
      record('bw-border-paper', 'border', '카드 테두리·배경', pal.border, pal.paper, 2.0);

      // Check custom styleOverrides nodes
      const nodeOverrides = board.styleOverrides?.nodes || {};
      for (const [nid, ov] of Object.entries(nodeOverrides)) {
        if (isHex(ov?.fill)) {
          record('bw-ov-fill-' + nid, 'text', '사용자 배경(' + nid + ')', pal.ink, ov.fill, 3.0);
        }
        if (isHex(ov?.border)) {
          record('bw-ov-border-' + nid, 'border', '사용자 테두리(' + nid + ')', ov.border, ov.fill || pal.paper, 3.0);
        }
      }
    }

    return {
      ok: warnings.length === 0,
      issueCount: warnings.length,
      warnings,
      minRatio: Math.round(minRatio * 100) / 100
    };
  }

  Object.assign(Core, {
    PRINT_PROFILES,
    getPrintProfile,
    resolveReflowBoard,
    bwContrastRatio,
    auditBwContrast
  });
})(typeof globalThis !== 'undefined' ? globalThis : window);
