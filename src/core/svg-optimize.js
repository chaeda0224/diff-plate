(function (root) {
  'use strict';
  const Core = (root.DiffPlateCore = root.DiffPlateCore || {});

  const SVG_PROFILES = {
    'used-weights': {
      id: 'used-weights',
      label: '표준 최적화',
      shortLabel: '표준 최적화',
      badge: '권장',
      desc: '실제 사용된 글꼴 굵기만 선별 임베딩하고 불필요한 정의와 소수점을 정리합니다.'
    },
    'hwpx-lite': {
      id: 'hwpx-lite',
      label: '초경량 HWPX (<40KB)',
      shortLabel: '초경량 HWPX',
      badge: '90%+ 절감',
      desc: '서체(Freesentation)가 설치된 HWPX·PC 환경에 최적화된 초경량 벡터입니다. 재편집 원본(IR)은 그대로 내장됩니다.'
    },
    'full-embed': {
      id: 'full-embed',
      label: '전체 폰트',
      shortLabel: '전체 폰트',
      badge: '최대 호환',
      desc: 'Freesentation 전체 굵기(400~800)를 모두 임베딩해 서체 미설치 PC에서도 동일하게 렌더링합니다.'
    }
  };

  const HWPX_LITE_FONT_STACK = "'Freesentation', '프리젠테이션', 'Noto Sans KR', sans-serif";
  const ALL_EDITORIAL_WEIGHTS = [400, 500, 600, 700, 800];

  function measureUtf8Bytes(str) {
    const s = String(str ?? '');
    if (typeof TextEncoder === 'function') return new TextEncoder().encode(s).length;
    return s.length;
  }

  function extractUsedFontWeights(svgMarkup) {
    const weights = new Set();
    const snap = typeof Core.snapEditorialWeight === 'function' ? Core.snapEditorialWeight : w => Number(w) || 400;
    const stripped = String(svgMarkup ?? '').replace(/<defs\b[^>]*>[\s\S]*?<\/defs>/gi, '');
    for (const m of stripped.matchAll(/<text\b[^>]*>/gi)) {
      const tag = m[0];
      const fw = tag.match(/\bfont-weight="(\d+)"/i);
      if (fw) weights.add(snap(Number(fw[1])));
    }
    return [...weights].sort((a, b) => a - b);
  }

  function trimNumber(raw) {
    const num = Number(raw);
    if (!Number.isFinite(num)) return raw;
    const rounded = Math.round(num * 100) / 100;
    return String(rounded);
  }

  function stripUnusedDefs(svg) {
    return svg.replace(/<defs\b[^>]*>([\s\S]*?)<\/defs>/gi, (full, inner) => {
      const rest = svg.replace(full, '');
      const cleaned = inner.replace(/<(filter|linearGradient|radialGradient|clipPath|mask)\b[^>]*\bid="([^"]+)"[^>]*>[\s\S]*?<\/\1>/gi, (defTag, _, id) => {
        if (rest.includes('url(#' + id + ')') || rest.includes('href="#' + id + '"')) return defTag;
        return '';
      });
      return cleaned.trim() ? '<defs>' + cleaned + '</defs>' : '';
    });
  }

  function optimizeSvgMarkup(svgMarkup, options = {}) {
    if (typeof svgMarkup !== 'string' || !svgMarkup) return String(svgMarkup ?? '');
    const profile = Object.hasOwn(SVG_PROFILES, options.profile) ? options.profile : 'used-weights';
    if (profile === 'full-embed' && !options.minifyFull) return svgMarkup;

    const preserved = [];
    const stash = match => {
      const token = '__DP_STASH_' + preserved.length + '__';
      preserved.push(match);
      return token;
    };

    // Protect metadata (IR + attribution) and style blocks verbatim
    let out = svgMarkup
      .replace(/<metadata\b[^>]*>[\s\S]*?<\/metadata>/gi, stash)
      .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, stash);

    // Strip XML comments
    out = out.replace(/<!--[\s\S]*?-->/g, '');

    // Remove unreferenced <defs> entries
    out = stripUnusedDefs(out);

    // Normalize numeric precision on geometric attributes (preserve mm/px units on root width/height)
    out = out.replace(/\b(x|y|x1|y1|x2|y2|cx|cy|r|rx|ry|stroke-width|font-size|opacity)="(-?\d+\.\d+)"/g, (_, k, val) => {
      return k + '="' + trimNumber(val) + '"';
    });

    // In hwpx-lite profile, normalize font-family to clean multi-fallback HWPX stack (preserving Paperlogy title stack)
    if (profile === 'hwpx-lite') {
      const PAPERLOGY_LITE_STACK = "'Paperlogy', '페이퍼로지', 'Freesentation', '프리젠테이션', sans-serif";
      out = out.replace(/\bfont-family="([^"]*)"/g, (full, val) => {
        if (/Paperlogy|페이퍼로지/i.test(val)) return 'font-family="' + PAPERLOGY_LITE_STACK + '"';
        if (/diff\.plate Freesentation|Freesentation/i.test(val)) return 'font-family="' + HWPX_LITE_FONT_STACK + '"';
        return full;
      });
    }

    // Remove empty attribute-less <g></g> wrappers
    out = out.replace(/<g><\/g>/g, '');

    // Collapse inter-tag whitespace safely outside <text> nodes and XML prolog
    out = out.replace(/>\s+</g, (m, offset, full) => {
      const before = full.slice(Math.max(0, offset - 12), offset);
      const after = full.slice(offset + m.length, offset + m.length + 12);
      if (before.endsWith('?') && /^svg\b/i.test(after)) return '>\n<';
      if (/<\/?tspan\b/i.test(before) || /^\/?tspan\b/i.test(after)) return m;
      return '><';
    });

    // Restore protected blocks verbatim
    out = out.replace(/__DP_STASH_(\d+)__/g, (_, idx) => preserved[Number(idx)] || '');
    return out;
  }

  function formatKb(bytes) {
    const kb = (Number(bytes) || 0) / 1024;
    return kb >= 100 ? Math.round(kb) + ' KB' : kb.toFixed(1) + ' KB';
  }

  function analyzeSvgProfiles(board, svgEl, options = {}) {
    const baseOpts = {
      grayscale: Boolean(options.grayscale),
      embedIR: options.embedIR !== false,
      screeningMode: options.screeningMode || 'strict'
    };
    const profiles = {};
    for (const id of ['full-embed', 'used-weights', 'hwpx-lite']) {
      const svg = Core.serializeSVGForExport(board, svgEl, { ...baseOpts, svgProfile: id });
      const bytes = measureUtf8Bytes(svg);
      profiles[id] = {
        ...SVG_PROFILES[id],
        bytes,
        kbLabel: formatKb(bytes),
        svg,
        hasFontEmbed: svg.includes('font-face'),
        hasIR: svg.includes('data-diff-plate-ir="v1"')
      };
    }
    const baseline = Math.max(1, profiles['full-embed'].bytes);
    const usedBase = Math.max(1, profiles['used-weights'].bytes);
    for (const id of Object.keys(profiles)) {
      const p = profiles[id];
      p.savingsVsFullPct = Math.max(0, Math.round((1 - p.bytes / baseline) * 1000) / 10);
      p.savingsVsUsedPct = Math.max(0, Math.round((1 - p.bytes / usedBase) * 1000) / 10);
    }
    return {
      profiles,
      fullBytes: profiles['full-embed'].bytes,
      usedBytes: profiles['used-weights'].bytes,
      liteBytes: profiles['hwpx-lite'].bytes
    };
  }

  Object.assign(Core, {
    SVG_PROFILES,
    ALL_EDITORIAL_WEIGHTS,
    HWPX_LITE_FONT_STACK,
    measureUtf8Bytes,
    extractUsedFontWeights,
    optimizeSvgMarkup,
    optimizeSVGForExport: optimizeSvgMarkup,
    analyzeSvgProfiles
  });
})(typeof globalThis !== 'undefined' ? globalThis : window);
