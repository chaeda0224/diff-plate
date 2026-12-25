(function (root) {
  'use strict';
  const Core = (root.DiffPlateCore = root.DiffPlateCore || {});
  const WIDTH = 600;
  const BODY = 16;
  const STROKE = 1.5;
  const REGULAR_LEADING = 1.32;
  const SMALL_FONT_PT = 7.5;
  const MARK = '[확인필요]';
  const NS = 'http://www.w3.org/2000/svg';
  const PORTS = { n: [0, -1], e: [1, 0], s: [0, 1], w: [-1, 0] };
  const asArray = value => Array.isArray(value) ? value : [value];
  const bound = (value, min, max) => Math.max(min, Math.min(max, value));
  const round = value => Math.round(value * 100) / 100;
  const printPoint = (widthMm, viewWidth) => widthMm * 72 / (25.4 * viewWidth);
  const geometry = (x, y, width, height) => ({ x: round(x), y: round(y), width: round(width), height: round(height) });
  const rowsOf = (items, size) => Array.from({ length: Math.ceil(items.length / size) }, (_, row) => items.slice(row * size, (row + 1) * size));
  const escape = value => String(value ?? '').replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;' })[char])
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]/g, '\ufffd');
  const tag = (name, attrs, content) => {
    const attributes = Object.entries(attrs).filter(([, value]) => value != null)
      .map(([key, value]) => ' ' + key + '="' + escape(value) + '"').join('');
    return '<' + name + attributes + (content === undefined ? '/>' : '>' + content + '</' + name + '>');
  };
  const rect = (x, y, width, height, style) => tag('rect', { ...geometry(x, y, width, height), ...style });
  const line = (x1, y1, x2, y2, color, width) => tag('line', {
    x1: round(x1), y1: round(y1), x2: round(x2), y2: round(y2), stroke: color, 'stroke-width': width
  });
  const strokePath = (d, color, dash, width) => tag('path', {
    d, stroke: color, fill: 'none', 'stroke-width': width, 'stroke-linecap': 'round', 'stroke-linejoin': 'round',
    'stroke-dasharray': dash
  });
  const polyline = (points, color, dash, width) => strokePath(points.map(([x, y], index) => (index ? 'L' : 'M') + round(x) + ',' + round(y)).join(' '), color, dash, width);

  function arrowHead(start, end, color, size = 10.5, triangle = false, roundPoints = !triangle) {
    const distance = Math.hypot(end[0] - start[0], end[1] - start[1]);
    if (!distance || !size) return '';
    const dx = (end[0] - start[0]) / distance;
    const dy = (end[1] - start[1]) / distance;
    const [x, y] = end;
    const wing = size * (triangle ? .52 : .60);
    const notch = size * .84;
    const points = [
      [x, y],
      [x - dx * size + dy * wing, y - dy * size - dx * wing],
      [x - dx * size - dy * wing, y - dy * size + dx * wing]
    ];
    if (!triangle) points.splice(2, 0, [x - dx * notch, y - dy * notch]);
    return tag('polygon', { points: (roundPoints ? points.flat().map(round) : points.flat()).join(','), fill: color });
  }

  function toward(start, end, distance, maxShare) {
    const length = Math.hypot(end[0] - start[0], end[1] - start[1]);
    const share = length ? Math.min(maxShare, distance / length) : 0;
    return start.map((value, axis) => value + (end[axis] - value) * share);
  }

  const pullBack = (ctx, tip, adjoining) => toward(tip, adjoining, ctx.arrowSize * .68, .45);
  const triangleShaftEnd = (tip, adjoining, head) => toward(tip, adjoining, head * 5 / 6, 1);
  const wireDash = (ctx, dash) => dash === 'dash' ? (ctx.compact ? '8 5' : '7 4') : dash === 'dot' ? '1 4' : undefined;

  function connector(ctx, points, color, dash = 'solid', arrow = 'end', strokeWidth = ctx.wireStroke) {
    const path = points.filter((point, index) => index === 0 || point.some((value, axis) => value !== points[index - 1][axis]));
    if (path.length < 2) return '';
    const shaft = [...path];
    const first = arrow === 'start' || arrow === 'both';
    const last = arrow === 'end' || arrow === 'both';
    if (first) shaft[0] = pullBack(ctx, path[0], path[1]);
    if (last) shaft[shaft.length - 1] = pullBack(ctx, path.at(-1), path.at(-2));
    let markup = polyline(shaft, color, wireDash(ctx, dash), strokeWidth);
    if (first) markup += arrowHead(path[1], path[0], color, ctx.arrowSize);
    if (last) markup += arrowHead(path.at(-2), path.at(-1), color, ctx.arrowSize);
    return markup;
  }

  function curvedConnector(ctx, points, color) {
    const coordinates = point => point.map(round).join(',');
    const ends = points.slice(1, -1);
    let path = 'M' + coordinates(points[0]);
    ends.forEach((point, index) => {
      path += ' L' + coordinates(toward(point, points[index], 7, .5)) +
        ' Q' + coordinates(point) + ',' + coordinates(toward(point, points[index + 2], 7, .5));
    });
    const end = points.at(-1);
    const adjoining = points.at(-2);
    return strokePath(path + ' L' + coordinates(pullBack(ctx, end, adjoining)), color, wireDash(ctx, 'dash'), ctx.wireStroke) +
      arrowHead(adjoining, end, color, ctx.arrowSize);
  }

  const segmenter = typeof Intl.Segmenter === 'function' ? new Intl.Segmenter('ko', { granularity: 'grapheme' }) : null;
  const graphemes = text => segmenter ? Array.from(segmenter.segment(text), entry => entry.segment) : Array.from(text);
  function glyphWidth(grapheme) {
    if (/^\s$/u.test(grapheme)) return .36;
    if (/^[ilIjt.,:;!'|]$/.test(grapheme)) return .36;
    if (/^[\[\](){}/\-]$/.test(grapheme)) return .49;
    if (/^[\x40W]$/.test(grapheme)) return 1.04;
    if (/^[mwM&%#]$/.test(grapheme)) return .98;
    if (/^[A-Z]$/.test(grapheme)) return .76;
    if (/^[\x20-\x7e]$/.test(grapheme)) return .64;
    return 1.07;
  }
  const widthOf = (text, size) => graphemes(text).reduce((width, glyph) => width + glyphWidth(glyph) * size, 0);

  const fontAdvances = {
    pretendard: {
      hangul: .864, dot: .264,
      punctuation: { '「': .357, '」': .357, '–': .474, '\u2014': .960, '•': .495 },
      ascii: [
        244, 273, 378, 607, 614, 895, 622, 200, 357, 357, 494, 636, 268, 438, 264, 347,
        617, 448, 595, 624, 635, 606, 623, 560, 618, 623, 264, 264, 636, 636, 636, 499,
        878, 669, 625, 703, 690, 575, 559, 717, 711, 251, 525, 636, 537, 862, 715, 735,
        610, 735, 616, 614, 622, 706, 669, 943, 637, 654, 609, 357, 347, 357, 450, 435,
        472, 543, 598, 541, 598, 561, 348, 589, 574, 231, 231, 530, 231, 849, 570, 574,
        589, 589, 363, 510, 350, 567, 540, 791, 525, 540, 524, 357, 322, 357, 636
      ]
    },
    pretendardBold: {
      hangul: .864, dot: .282,
      punctuation: { '「': .390, '」': .390, '–': .479, '\u2014': .966, '•': .465 },
      ascii: [
        230, 307, 376, 624, 630, 960, 648, 197, 390, 390, 539, 653, 287, 449, 282, 371,
        660, 469, 610, 639, 657, 627, 643, 575, 644, 643, 282, 282, 653, 653, 653, 538,
        874, 718, 637, 724, 701, 589, 562, 732, 720, 266, 547, 663, 546, 883, 709, 753,
        623, 754, 632, 630, 643, 704, 718, 999, 686, 695, 641, 390, 371, 390, 467, 456,
        478, 558, 611, 563, 611, 574, 367, 608, 600, 257, 257, 558, 257, 879, 598, 590,
        608, 608, 390, 539, 370, 597, 562, 819, 551, 562, 549, 390, 355, 390, 653
      ]
    },
    freesentation: {
      hangul: .750, dot: .375,
      punctuation: { '「': .375, '」': .375, '–': .750, '\u2014': .750, '•': .375 },
      ascii: [
        186, 250, 375, 750, 750, 860, 622, 250, 375, 375, 500, 750, 250, 375, 250, 375,
        550, 550, 550, 550, 550, 550, 550, 550, 550, 550, 375, 375, 750, 750, 750, 500,
        1000, 637, 607, 635, 640, 552, 537, 665, 697, 256, 536, 611, 523, 858, 697, 672,
        615, 672, 600, 578, 581, 632, 621, 871, 611, 585, 583, 375, 375, 375, 375, 750,
        250, 528, 546, 508, 548, 515, 332, 546, 535, 227, 224, 491, 227, 860, 536, 555,
        546, 553, 323, 500, 311, 535, 469, 735, 480, 457, 480, 375, 245, 375, 750
      ]
    },
    freesentationBold: {
      hangul: .764, dot: .382,
      punctuation: { '「': .382, '」': .382, '–': .764, '\u2014': .764, '•': .382 },
      ascii: [
        190, 255, 382, 764, 764, 860, 653, 255, 382, 382, 510, 764, 255, 382, 255, 382,
        565, 565, 565, 565, 565, 565, 565, 565, 565, 565, 382, 382, 764, 764, 764, 510,
        1000, 659, 625, 645, 644, 555, 540, 673, 701, 273, 547, 624, 531, 870, 701, 682,
        632, 682, 623, 599, 603, 646, 640, 873, 625, 604, 595, 382, 382, 382, 382, 764,
        255, 530, 553, 513, 555, 528, 343, 559, 548, 245, 241, 516, 245, 864, 548, 558,
        553, 557, 345, 505, 322, 548, 489, 733, 495, 482, 495, 382, 254, 382, 764
      ]
    }
  };
  const measuringCanvas = root.document?.createElement('canvas').getContext('2d');
  const measureCache = new Map();
  const MEASURE_CACHE_LIMIT = 8000;
  function clearTextMeasureCache() {
    measureCache.clear();
  }
  function textMeasure(size, family = Core.FACES.reportPair.bodyStack, weight = 500, approximation = family) {
    if (measuringCanvas) {
      const fontSpec = weight + ' ' + size + 'px ' + family;
      return value => {
        const str = String(value ?? '');
        const key = fontSpec + '\u0000' + str;
        const cached = measureCache.get(key);
        if (cached !== undefined) return cached;
        measuringCanvas.font = fontSpec;
        const measured = measuringCanvas.measureText(str).width;
        if (measureCache.size >= MEASURE_CACHE_LIMIT) measureCache.clear();
        measureCache.set(key, measured);
        return measured;
      };
    }
    const firstFamily = approximation.split(',', 1)[0].trim().replace(/["']/g, '');
    const bold = Number(weight) >= 600;
    const advances = /^(?:Pretendard(?: Variable)?|Paperlogy|페이퍼로지)$/i.test(firstFamily) ? fontAdvances[bold ? 'pretendardBold' : 'pretendard'] :
      /^(?:(?:diff\.plate\s+)?Freesentation(?:\s|$)|프리젠테이션)/i.test(firstFamily) ? fontAdvances[bold ? 'freesentationBold' : 'freesentation'] : null;
    if (!advances) return value => widthOf(value, size);
    return value => graphemes(value.normalize('NFC')).reduce((width, glyph) => {
      const ascii = glyph.length === 1 ? advances.ascii[glyph.charCodeAt(0) - 32] : undefined;
      if (ascii !== undefined) return width + ascii / 1000;
      if (/^[가-힣]$/u.test(glyph)) return width + advances.hangul;
      if (glyph === '·') return width + advances.dot;
      if (/^\s$/u.test(glyph)) return width + advances.ascii[0] / 1000;
      return width + (advances.punctuation[glyph] ?? glyphWidth(glyph));
    }, 0) * size * 1.015;
  }

  const openingPunctuation = /^[\p{Ps}\p{Pi}]+$/u;
  const closingPunctuation = /^[\p{Pe}\p{Pf}.,:;!?%…·、。。，！？；：]+$/u;
  const stagePrefix = /^(?:\d{1,2}(?:[.)]|차|단계)?|[①-⑳])$/u;
  const datePart = /^(?:\d{1,4}[년월일]?|\d{1,4}(?:[./-]\d{1,2}){1,2}\.?|\d{1,2}(?:차|단계))$/u;
  const rangeOnly = /^[~～〜–\u2014-]$/u;
  const rangeStart = /^[~～〜–\u2014-]/u;
  const rangeEnd = /[~～〜–\u2014-]$/u;

  function wordGroups(paragraph) {
    const words = paragraph.match(/\S+/gu) || [];
    const groups = [];
    for (const [index, word] of words.entries()) {
      const before = words[index - 1] || '';
      const after = words[index + 1] || '';
      const range = (datePart.test(before.replace(rangeEnd, '')) && datePart.test(word.replace(rangeStart, '')) &&
        (rangeEnd.test(before) || rangeStart.test(word))) ||
        (rangeOnly.test(word) && datePart.test(before) && datePart.test(after)) ||
        (rangeOnly.test(before) && datePart.test(words[index - 2] || '') && datePart.test(word));
      const date = (/^\d{2,4}년$/u.test(before) && /^\d{1,2}월$/u.test(word)) ||
        (/^\d{1,2}월$/u.test(before) && /^\d{1,2}일$/u.test(word));
      const stage = groups.at(-1)?.length === 1 && stagePrefix.test(before) && !datePart.test(word) && !rangeOnly.test(word);
      if (index && (openingPunctuation.test(before) || closingPunctuation.test(word) || date || range || stage)) {
        groups.at(-1).push(word);
      } else {
        groups.push([word]);
      }
    }
    return groups;
  }

  function splitOversize(word, fits) {
    const units = word.split(/(\[확인필요\])/g).flatMap(part => part === MARK ? [part] : graphemes(part));
    const chunks = [];
    let start = 0;
    while (start < units.length) {
      let end = start;
      let preferred = start;
      let chunk = '';
      while (end < units.length) {
        const next = chunk + units[end];
        if (end > start && !fits(next)) break;
        chunk = next;
        end++;
        if (end === units.length || (!openingPunctuation.test(units[end - 1]) && !closingPunctuation.test(units[end]))) {
          preferred = end;
        }
      }
      const cut = preferred > start ? preferred : end;
      chunks.push(units.slice(start, cut).join(''));
      start = cut;
    }
    return chunks;
  }

  function wrap(text, width, size, measure = textMeasure(size)) {
    const fits = value => measure(value) <= width;
    const output = [];
    for (const paragraph of text.split(/\r\n?|\n/)) {
      let line = '';
      function append(word) {
        const next = line ? line + ' ' + word : word;
        if (line && !fits(next)) {
          output.push(line);
          line = word;
        } else {
          line = next;
        }
      }
      for (const group of wordGroups(paragraph)) {
        const unit = group.join(' ');
        if (fits(unit)) {
          append(unit);
          continue;
        }
        for (const word of group) {
          if (fits(word)) {
            append(word);
            continue;
          }
          if (line) output.push(line);
          const chunks = splitOversize(word, fits);
          line = chunks.pop();
          for (const chunk of chunks) output.push(chunk);
        }
      }
      output.push(line);
    }
    return output;
  }

  const isHexColor = color => typeof color === 'string' && /^#[0-9a-f]{6}$/i.test(color);

  function grayscale(color) {
    if (!isHexColor(color)) return color;
    const [r, g, b] = [1, 3, 5].map(offset => parseInt(color.slice(offset, offset + 2), 16));
    const value = Math.round(r * .213 + g * .715 + b * .072).toString(16).padStart(2, '0');
    return '#' + value.repeat(3);
  }

  function context(board, options) {
    const reflowActive = Boolean(options.reflow?.active);
    const compact = board.scaleMode === 'compact' || reflowActive;
    const margin = compact ? 16 : 22;
    // Keep the smallest labels readable down to the 75 mm preset (and enforce >= 8.0 pt when responsive reflow is active).
    const minPtFloor = reflowActive ? (options.reflow?.targetMinFontPt || 8.0) : SMALL_FONT_PT;
    const body = compact ? Math.max(20, Math.ceil(minPtFloor / printPoint(Math.max(60, board.mm), WIDTH))) : BODY;
    const selected = typeof Core.resolveBoardPalette === 'function'
      ? Core.resolveBoardPalette(board)
      : (Core.PALETTES[board.palette] || Core.PALETTES.cobalt);
    const original = compact ? { ...selected, border: selected.muted } : selected;
    const isGray = Boolean(options.grayscale);
    const palette = isGray ? Object.fromEntries(Object.entries(original).map(([key, value]) => [key, grayscale(value)])) : original;
    const generous = board.cardPadding === 'generous';
    const strokeMult = typeof Core.resolveBoardStrokeMultiplier === 'function'
      ? Core.resolveBoardStrokeMultiplier(board)
      : 1;
    const cornerStyle = typeof Core.resolveBoardCornerStyle === 'function'
      ? Core.resolveBoardCornerStyle(board)
      : (board.cornerStyle || Core.PALETTES?.[board.palette]?.defaultCornerStyle || 'balanced');
    const radius = (base = 8) => typeof Core.resolveBoardCornerRadius === 'function'
      ? Core.resolveBoardCornerRadius(board, base)
      : (cornerStyle === 'sharp' ? 0 : base);
    return {
      board, palette, face: Core.FACES[board.face] || Core.FACES.reportPair,
      compact, reflowActive, body, margin, inner: WIDTH - margin * 2,
      stroke: round((compact ? 2.2 : STROKE) * strokeMult),
      wireStroke: round((compact ? 3.2 : 2.6) * strokeMult), arrowSize: compact ? 12 : 10.5,
      cornerStyle, radius,
      space: value => compact ? Math.round(value * .75) : value,
      leading: board.cardLeading === 'regular' ? REGULAR_LEADING : 1.18,
      cardInset(width, base = 16) {
        const x = Math.min(width / 4, bound(Math.round(width / 12), 12, base) + (generous ? 4 : 0));
        const y = bound(Math.round(width / 15), 9, 12) + (generous ? 3 : 0);
        return { x, y, width: width - x * 2 };
      },
      editing: Boolean(options.editing && !options.forExport),
      selectedPath: options.forExport ? null : options.selectedPath,
      checks: options.showChecks ?? board.showChecks, forExport: Boolean(options.forExport),
      grayscale: isGray,
      color: isGray ? grayscale : color => color,
      editorialWeights: new Set(),
      ragMode: Object.hasOwn(Core.RAG_PRESETS || {}, board.ragMode) ? board.ragMode : 'off',
      ragAudit: Array.isArray(options.ragAudit) ? options.ragAudit : null,
      ragAuditMode: options.ragAuditMode || null
    };
  }

  function resolveFieldFont(ctx, heading, weight, role = 'body') {
    const faceId = ctx.board.face;
    if (faceId === 'paperlogy-freesentation' || faceId === 'paperlogy') {
      const isTitleRole = faceId === 'paperlogy' || Boolean(heading || role === 'header' || role === 'badge' || role === 'metric' || Number(weight) >= 700);
      const snapped = Core.snapEditorialWeight ? Core.snapEditorialWeight(weight) : weight;
      ctx.editorialWeights.add(snapped);
      const baseStack = isTitleRole ? ctx.face.titleStack : ctx.face.bodyStack;
      const runtimeFamily = isTitleRole
        ? "'Paperlogy', '페이퍼로지', 'Freesentation', '프리젠테이션', \"diff.plate Freesentation\", sans-serif"
        : "'Freesentation', '프리젠테이션', \"diff.plate Freesentation\", sans-serif";
      const approxStack = 'Freesentation, sans-serif';
      return {
        family: ctx.forExport ? baseStack : runtimeFamily,
        measureFamily: runtimeFamily,
        approx: approxStack,
        textClass: isTitleRole ? 'dp-font-title' : 'dp-font-body'
      };
    }
    const baseStack = heading ? ctx.face.titleStack : ctx.face.bodyStack;
    const usesFreesentation = faceId === 'freesentation' || (faceId === 'reportPair' && heading);
    if (!usesFreesentation) return { family: baseStack, measureFamily: baseStack, approx: baseStack, textClass: undefined };
    const snapped = Core.snapEditorialWeight ? Core.snapEditorialWeight(weight) : weight;
    ctx.editorialWeights.add(snapped);
    const family = Core.editorialFontFamily ? Core.editorialFontFamily(snapped) : baseStack;
    return { family, measureFamily: family, approx: baseStack, textClass: undefined };
  }

  function inferFieldRole(path, style) {
    if (style.role) return style.role;
    if (style.heading) return 'header';
    if (!path) return 'body';
    const last = path.split('.').pop();
    if (['kicker', 'code', 'badge', 'diffBadge', 'duration', 'owner', 'category', 'period', 'mono', 'raci'].includes(last)) return 'badge';
    if (['metric', 'value', 'delta'].includes(last)) return 'metric';
    if (['title', 'label', 'header', 'leftHeader', 'rightHeader', 'arrowLabel', 'yAxis', 'xAxis', 'summaryTitle', 'pillarsTitle', 'diagramTitle', 'tableTitle', 'leftTitle', 'rightTitle', 'kpiTitle', 'periodLabel', 'sideLabel'].includes(last)) return 'header';
    return 'body';
  }

  function recordRagAudit(ctx, info, ragResult) {
    if (!ctx.ragAudit || !ragResult) return;
    const preview = String(info.text || '').replace(/\s+/g, ' ').trim();
    if (!preview) return;
    ctx.ragAudit.push({
      path: info.path || '',
      id: info.id || '',
      label: shortLabel(preview),
      textPreview: preview.length > 60 ? preview.slice(0, 60) + '...' : preview,
      width: round(info.width),
      fontSize: round(info.fontSize),
      role: info.role || 'body',
      applied: Boolean(ragResult.applied),
      skippedReason: ragResult.skippedReason || null,
      before: ragResult.before,
      after: ragResult.after,
      maxTrackingUnits: ragResult.maxTrackingUnits || 0,
      limitTrackingUnits: ragResult.limitTrackingUnits || 0,
      lineCount: ragResult.lines ? ragResult.lines.length : 0
    });
  }

  function field(ctx, value, path, id, kind, width, style = {}) {
    const size = Math.round((style.size ?? BODY) + ctx.body - BODY);
    const heading = style.heading || false;
    const lineHeight = size * ctx.leading;
    const isLines = Array.isArray(value);
    const original = asArray(value).join('\n');
    const hiddenMark = !ctx.checks && original.includes(MARK);
    const clean = ctx.checks ? original : original.replaceAll(MARK, '').replace(/[ \t]+(?=\n|$)/g, '').replace(/\n{2,}/g, '\n');
    if ((!clean.trim() && !ctx.editing && !style.reserve) || (!clean.trim() && !original.trim() && style.optional)) {
      return { height: 0, draw: () => '' };
    }
    const color = style.color || ctx.palette.ink;
    const align = style.align || 'left';
    const alignOffset = align === 'center' ? width / 2 : align === 'right' ? width : 0;
    const anchor = align === 'center' ? 'middle' : align === 'right' ? 'end' : 'start';
    const weight = style.weight || (heading ? 700 : 500);
    const fieldRole = inferFieldRole(path, style);
    const { family, measureFamily, approx, textClass } = resolveFieldFont(ctx, heading, weight, fieldRole);
    const measure = textMeasure(size, measureFamily || family, weight, approx);
    const baseWrapped = wrap(clean, width, size, measure);
    let ragResult = null;
    const useRagEngine = (ctx.ragMode !== 'off' || Boolean(ctx.ragAudit)) && typeof Core.computeGoodRagLines === 'function';
    if (useRagEngine && clean.trim()) {
      const role = fieldRole;
      const evalMode = ctx.ragMode !== 'off' ? ctx.ragMode : (ctx.ragAuditMode || 'natural');
      ragResult = Core.computeGoodRagLines(clean, {
        maxWidth: width,
        fontSize: size,
        fontFamily: family,
        fontWeight: weight,
        mode: evalMode,
        align,
        role,
        isHeading: heading,
        mm: ctx.board.mm,
        viewWidth: WIDTH,
        measure,
        maxLines: style.constrainLines ? baseWrapped.length : undefined
      });
      recordRagAudit(ctx, { path, id, text: clean, width, fontSize: size, role }, ragResult);
    }
    const ragApplied = ctx.ragMode !== 'off' && Boolean(ragResult?.applied);
    const lines = ragApplied
      ? ragResult.lines.map(entry => ({
          value: entry.text,
          trackingEm: entry.trackingEm || 0,
          wordSpacingPx: entry.wordSpacingPx || 0,
          fitLength: width > 0 && entry.width > width + 0.25 ? round(width) : undefined
        }))
      : baseWrapped.map(lineValue => ({
          value: lineValue,
          trackingEm: 0,
          wordSpacingPx: 0,
          fitLength: width > 0 && measure(lineValue) > width ? round(width) : undefined
        }));
    const height = Math.ceil(size * (style.endLeading ?? REGULAR_LEADING)) + (lines.length - 1) * lineHeight;
    const hit = ctx.editing && path ? {
      'data-hit': '1', 'data-path': path, 'data-field-path': path, 'data-edit-mode': isLines ? 'lines' : 'text',
      'data-item-id': id, 'data-item-kind': kind
    } : {};
    return {
      height,
      overflowX: lines.some(line => line.fitLength !== undefined),
      draw(x, y) {
        const selected = path && path === ctx.selectedPath;
        const target = Object.keys(hit).length ? rect(x, y, width, height, { fill: 'transparent', 'pointer-events': 'all' }) : '';
        const highlight = selected ? rect(x - 3, y - 1, width + 6, height + 2, {
          rx: ctx.radius(3), fill: 'none', stroke: ctx.palette.accent, 'stroke-width': Math.max(2, ctx.stroke), 'stroke-dasharray': '3 2'
        }) : '';
        let text = '';
        if (ragApplied) {
          const nonEmpty = lines.map((entry, idx) => ({ ...entry, idx })).filter(entry => entry.value);
          if (nonEmpty.length) {
            const tx = round(x + alignOffset);
            const firstY = round(y + nonEmpty[0].idx * lineHeight + size);
            let prevIdx = nonEmpty[0].idx;
            const spans = nonEmpty.map((entry, pos) => {
              const dy = pos === 0 ? 0 : round((entry.idx - prevIdx) * lineHeight);
              prevIdx = entry.idx;
              const fragments = ctx.checks ? entry.value.split(MARK) : [entry.value];
              const mark = tag('tspan', { class: 'check-overlay' }, escape(MARK));
              return tag('tspan', {
                x: tx,
                dy,
                'letter-spacing': entry.trackingEm ? entry.trackingEm + 'em' : undefined,
                'word-spacing': entry.wordSpacingPx ? entry.wordSpacingPx + 'px' : undefined,
                textLength: entry.fitLength,
                lengthAdjust: entry.fitLength === undefined ? undefined : 'spacingAndGlyphs'
              }, fragments.map(escape).join(mark));
            }).join('');
            text = tag('text', {
              x: tx, y: firstY, 'text-anchor': anchor, class: textClass,
              'font-size': size, 'font-family': family, 'font-weight': weight, fill: color,
              'data-good-rag': ctx.ragMode
            }, spans);
          }
        } else {
          text = lines.map(({ value, fitLength }, index) => {
            if (!value) return '';
            const fragments = ctx.checks ? value.split(MARK) : [value];
            const mark = tag('tspan', { class: 'check-overlay' }, escape(MARK));
            return tag('text', {
              x: round(x + alignOffset), y: round(y + index * lineHeight + size), 'text-anchor': anchor, class: textClass,
              'font-size': size, 'font-family': family, 'font-weight': weight, fill: color,
              textLength: fitLength, lengthAdjust: fitLength === undefined ? undefined : 'spacingAndGlyphs'
            }, fragments.map(escape).join(mark));
          }).join('');
        }
        const hidden = hiddenMark && !ctx.forExport ? tag('g', { class: 'check-overlay', display: 'none' }, '') : '';
        return tag('g', hit, highlight + target + text + hidden);
      }
    };
  }

  const headingStyle = { size: 19, heading: true };
  const subStyle = (ctx, extra = {}) => ({ color: ctx.palette.muted, optional: true, ...extra });
  const fieldGetter = (ctx, entry, path, kind, width) => (key, style) => field(ctx, entry[key], path + '.' + key, entry.id ?? entry.key, kind, width, style);

  function compose(parts, gap = 4) {
    const visible = parts.filter(part => part.height > 0);
    return {
      height: visible.reduce((height, part) => height + part.height, 0) + Math.max(0, visible.length - 1) * gap,
      draw(x, y) {
        let position = y;
        return visible.map(part => {
          const markup = part.draw(x, position);
          position += part.height + gap;
          return markup;
        }).join('');
      }
    };
  }

  function surface(ctx, x, y, w, h, style = {}) {
    const p = ctx.palette;
    const check = style.check && ctx.checks;
    const fill = check ? p.checkBg : style.fill || p.paper;
    const stroke = check ? p.checkBorder : style.stroke || p.border;
    const strokeWidth = style.strokeWidth ?? ctx.stroke;
    const strokeDash = check ? '5 3' : style.strokeDash;
    const layout = rect(x, y, w, h, { rx: ctx.radius(style.radius ?? 8), fill, stroke, 'stroke-width': strokeWidth,
      'stroke-dasharray': strokeDash });
    const marker = style.check && (ctx.checks || !ctx.forExport) ? tag('g', {
      class: 'check-overlay', display: ctx.checks ? undefined : 'none', 'aria-hidden': 'true'
    }, tag('path', { d: 'M' + round(x + w - 11) + ',' + round(y + 1) + 'h10v10Z', fill: p.checkBorder })) : '';
    return layout + marker;
  }

  function isCheck(item) {
    return item.tone !== undefined ? item.tone === 'check' : item.status === 'check';
  }

  function drawInlineIcon(ctx, iconId, x, y, size, color) {
    if (!iconId || !Core.ICONS || !Object.hasOwn(Core.ICONS, iconId) || typeof Core.iconMarkup !== 'function') return '';
    const markup = Core.iconMarkup(iconId, round(x), round(y), round(size), color);
    if (markup) ctx.usedPacks?.add(iconId.split(':', 1)[0]);
    return markup;
  }

  function toneColors(ctx, tone, status) {
    const p = ctx.palette;
    const check = (tone === 'check' || status === 'check') && ctx.checks;
    const dark = tone === 'navy' && !check;
    const highlight = status === 'highlight';
    const fill = check ? p.checkBg : dark ? p.primary
      : tone === 'mint' ? (ctx.board.palette === 'mono' ? p.tint : ctx.color('#e3f4ef'))
      : tone === 'blue' || highlight ? p.tint : p.paper;
    const ink = check ? p.checkInk : dark ? p.paper : p.primary;
    const bodyInk = check ? p.checkInk : dark ? p.paper : p.muted;
    const stroke = check ? p.checkBorder : highlight ? p.primary : dark ? p.primary : p.border;
    return { check, dark, fill, ink, bodyInk, stroke };
  }

  function card(ctx, width, content, item, options = {}) {
    const { inset = ctx.cardInset(width), minHeight = 0, icon, iconColor, ...style } = options;
    const hasIcon = Boolean(icon && Core.ICONS && Object.hasOwn(Core.ICONS, icon));
    const iconSize = hasIcon ? 18 : 0;
    const height = Math.max(minHeight, content.height + inset.y * 2);
    return {
      height,
      draw(x, y, h = height) {
        const fill = item.status === 'highlight' ? ctx.palette.tint : ctx.palette.paper;
        const iconSvg = hasIcon ? drawInlineIcon(ctx, icon, x + width - inset.x - iconSize, y + inset.y, iconSize, iconColor || ctx.palette.accent) : '';
        return surface(ctx, x, y, width, h, { check: isCheck(item), fill, ...style }) + iconSvg + content.draw(x + inset.x, y + inset.y);
      }
    };
  }

  function section(ctx, name, path, x, y, width) {
    const label = field(ctx, name, path, ctx.board.id, ctx.board.kind, width - 11, { ...headingStyle, color: ctx.palette.primary });
    if (!label.height) return { y, markup: '' };
    const baseline = y + label.height + ctx.space(4);
    return {
      y: baseline + ctx.space(13),
      markup: label.draw(x, y) + line(x, baseline, x + width, baseline, ctx.palette.border, ctx.stroke)
    };
  }

  function drawGrid(entries, columns, x, y, width, gap, create, rowGap = gap) {
    const cell = (width - (columns - 1) * gap) / columns;
    const boxes = [];
    const markup = [];
    for (const [row, items] of rowsOf(entries, columns).entries()) {
      const cards = items.map((item, index) => create(item, row * columns + index, cell));
      const height = Math.max(...cards.map(card => card.height));
      cards.forEach((card, index) => {
        const left = x + index * (cell + gap);
        boxes.push(geometry(left, y, cell, height));
        markup.push(card.draw(left, y, height));
      });
      y += height + rowGap;
    }
    return { markup: markup.join(''), boxes, y: entries.length ? y - rowGap : y };
  }

  function header(ctx) {
    const { board, palette: p, margin, inner, space } = ctx;
    const kicker = field(ctx, board.kicker, 'kicker', board.id, board.kind, inner, { weight: 750, color: p.accent });
    const title = field(ctx, board.title, 'title', board.id, board.kind, inner, { heading: true, size: 26, color: p.primary });
    const block = compose([kicker, title], space(4));
    const end = margin + block.height + space(11);
    return {
      y: end + space(19),
      markup: block.draw(margin, margin) + line(margin, end, WIDTH - margin, end, p.primary, Math.max(2, ctx.stroke))
    };
  }

  function processEngine(ctx, y) {
    const { process } = ctx.board;
    const { palette: p, margin, inner, space } = ctx;
    const colGap = process.cols === 6 ? 18 : ctx.compact ? 22 : 26;
    const rowGap = ctx.compact ? 30 : 34;
    const { feedback, branch } = process;
    const feedbackFromRow = Math.floor(feedback.fromIndex / process.cols);
    const feedbackToRow = Math.floor(feedback.toIndex / process.cols);
    const hasFeedback = feedback.enabled && feedback.fromIndex !== feedback.toIndex &&
      feedback.fromIndex < process.steps.length && feedback.toIndex < process.steps.length;
    const multiRow = hasFeedback && feedbackFromRow !== feedbackToRow;
    const topCorridor = multiRow ? 16 : 0;
    const steps = drawGrid(process.steps, process.cols, margin, y + topCorridor, inner, colGap, (item, index, width) => {
      const inset = ctx.cardInset(width);
      const text = fieldGetter(ctx, item, 'process.steps.' + index, 'process', inset.width);
      const metaLine = [item.duration, item.owner].filter(Boolean).join(' · ');
      const metaField = metaLine
        ? field(ctx, metaLine, item.duration ? 'process.steps.' + index + '.duration' : 'process.steps.' + index + '.owner',
            item.id, 'process', inset.width, { color: p.primary, weight: 650 })
        : { height: 0, draw: () => '' };
      return card(ctx, width, compose([
        text('code', { weight: 750, color: p.accent }),
        text('title', process.cols === 6 ? { heading: true } : headingStyle),
        text('items', subStyle(ctx)),
        metaField,
        text('badge', subStyle(ctx, { weight: 650 }))
      ], 3), item, { inset, icon: item.icon });
    }, rowGap);
    let markup = steps.markup;
    for (const [index, b] of steps.boxes.slice(1).entries()) {
      const a = steps.boxes[index];
      if (b.y === a.y) {
        const mid = a.y + a.height / 2;
        markup += connector(ctx, [[a.x + a.width + 1, mid], [b.x - 2, mid]], p.primary);
      } else {
        const gutterY = (a.y + a.height + b.y) / 2;
        const start = port(a, 's');
        const end = extend(port(b, 'n'), 'n', 1);
        markup += connector(ctx, [start, [start[0], gutterY], [end[0], gutterY], end], p.primary);
      }
    }
    y = steps.y;
    if (branch?.enabled && steps.boxes[branch.afterIndex]) {
      const src = steps.boxes[branch.afterIndex];
      const dropY = y + space(22);
      const branchInset = ctx.cardInset(inner);
      const condField = field(ctx, branch.condition || '예외 분기', 'process.branch.condition', ctx.board.id, 'process', branchInset.width, { weight: 750, color: p.checkInk });
      const lblField = field(ctx, branch.label, 'process.branch.label', ctx.board.id, 'process', branchInset.width, { ...headingStyle, color: p.primary });
      const detField = field(ctx, branch.detail, 'process.branch.detail', ctx.board.id, 'process', branchInset.width, subStyle(ctx));
      const box = card(ctx, inner, compose([condField, lblField, detField], 3), {}, {
        inset: branchInset, fill: p.checkBg, stroke: p.checkBorder, strokeDash: '6 3'
      });
      const srcX = src.x + src.width / 2;
      markup += connector(ctx, [[srcX, src.y + src.height + 1], [srcX, dropY - 2]], p.accent, 'dash');
      markup += box.draw(margin, dropY);
      y = dropY + box.height;
    }
    if (hasFeedback) {
      const from = steps.boxes[feedback.fromIndex];
      const to = steps.boxes[feedback.toIndex];
      const start = [from.x + from.width * .62, from.y + from.height];
      const lane = y + rowGap * .62;
      if (multiRow) {
        const side = margin / 2;
        const targetLane = to.y - topCorridor;
        const end = port(to, 'n');
        markup += curvedConnector(ctx, [start, [start[0], lane], [side, lane], [side, targetLane], [end[0], targetLane], end], p.accent);
      } else {
        const end = [to.x + to.width * .38, to.y + to.height];
        markup += curvedConnector(ctx, [start, [start[0], lane], [end[0], lane], end], p.accent);
      }
      const label = field(ctx, feedback.label, 'process.feedback.label', ctx.board.id, 'process', inner, { align: 'center', color: p.accent });
      y = Math.max(y + 10, lane + 4);
      markup += label.draw(margin, y);
      y += label.height;
    }
    if (process.pillars.length || process.pillarsTitle) {
      const title = section(ctx, process.pillarsTitle, 'process.pillarsTitle', margin, y + (process.steps.length ? space(23) : 0), inner);
      const columns = ctx.compact && process.pillars.length === 4 ? 4 : 3;
      const grid = drawGrid(process.pillars, columns, margin, title.y, inner, space(12), (item, index, width) => {
        const inset = ctx.cardInset(width);
        const text = fieldGetter(ctx, item, 'process.pillars.' + index, 'process', inset.width);
        return card(ctx, width, compose([
          text('title', { heading: true, color: p.primary }),
          text('metric', { weight: 750, color: p.accent }),
          text('desc', subStyle(ctx))
        ]), item, { inset, icon: item.icon });
      });
      markup += title.markup + grid.markup;
      y = grid.y;
    }
    return { markup, y };
  }

  function matrixEngine(ctx, y) {
    const { board, palette: p, margin, inner, space } = ctx;
    const { matrix } = board;
    const gridCols = matrix.gridCols === 3 ? 3 : 2;
    const scatter = matrix.mode === 'scatter' && Array.isArray(matrix.points) && matrix.points.length > 0;
    const gridX = margin + (matrix.showAxes || scatter ? 28 : 0);
    const gridWidth = WIDTH - margin - gridX;
    const boardText = (key, width, style) => field(ctx, matrix[key], 'matrix.' + key, board.id, 'matrix', width, style);
    const axisStyle = { color: p.primary, weight: 750 };
    let markup = '';
    if (matrix.showAxes || scatter) {
      const axis = boardText('yAxis', gridWidth, axisStyle);
      markup += axis.draw(margin, y);
      y += axis.height + 10;
    }
    const gridTop = y;
    let boxesCount = 0;
    if (scatter) {
      const plotH = Math.round(gridWidth / 1.42);
      const halfW = gridWidth / 2;
      const halfH = plotH / 2;
      const quads = matrix.quadrants.slice(0, 4);
      const positions = [[0, 0], [halfW, 0], [0, halfH], [halfW, halfH]];
      quads.forEach((item, index) => {
        const [ox, oy] = positions[index];
        const qx = gridX + ox, qy = gridTop + oy;
        const tc = toneColors(ctx, item.tone, item.status);
        const fill = index === 1 ? p.tint : p.paper;
        markup += surface(ctx, qx, qy, halfW, halfH, { fill, stroke: p.border, radius: 0 });
        const qText = field(ctx, [item.code, item.title].filter(Boolean).join(' · '), 'matrix.quadrants.' + index + '.title', item.id, 'matrix', halfW - 16, {
          color: p.muted, weight: 700
        });
        markup += qText.draw(qx + 8, qy + 6);
        boxesCount++;
      });
      markup += line(gridX + halfW, gridTop, gridX + halfW, gridTop + plotH, p.border, ctx.stroke);
      markup += line(gridX, gridTop + halfH, gridX + gridWidth, gridTop + halfH, p.border, ctx.stroke);
      matrix.points.forEach((pt, idx) => {
        const cx = gridX + bound(pt.x, 8, 92) / 100 * gridWidth;
        const cy = gridTop + (100 - bound(pt.y, 10, 90)) / 100 * plotH;
        const r = bound(pt.r, 10, 22);
        const tc = toneColors(ctx, pt.tone, pt.status);
        markup += tag('circle', {
          cx: round(cx), cy: round(cy), r: round(r),
          fill: tc.fill, stroke: tc.stroke, 'stroke-width': pt.status === 'highlight' ? Math.max(2.5, ctx.stroke) : Math.max(1.6, ctx.stroke)
        });
        const lblW = Math.min(130, Math.max(68, widthOf(pt.label, ctx.body) + 10));
        const lbl = field(ctx, pt.label, 'matrix.points.' + idx + '.label', pt.id, 'matrix', lblW, {
          align: 'center', weight: 700, color: p.ink
        });
        const lx = bound(cx - lblW / 2, gridX + 4, gridX + gridWidth - lblW - 4);
        const ly = bound(cy + r + 3, gridTop + 4, gridTop + plotH - lbl.height - 2);
        markup += lbl.draw(lx, ly);
      });
      y = gridTop + plotH;
    } else {
      const grid = drawGrid(matrix.quadrants, gridCols, gridX, gridTop, gridWidth, 16, (item, index, width) => {
        const inset = ctx.cardInset(width);
        const text = fieldGetter(ctx, item, 'matrix.quadrants.' + index, 'matrix', inset.width);
        const tc = toneColors(ctx, item.tone, item.status);
        return card(ctx, width, compose([
          text('code', { color: tc.ink, weight: 750 }),
          text('title', { ...headingStyle, color: tc.ink }),
          text('items', { color: tc.bodyInk })
        ], space(3)), item, { inset, fill: tc.fill, check: item.tone === 'check' || item.status === 'check', stroke: item.status === 'highlight' ? p.primary : undefined });
      });
      markup += grid.markup;
      y = grid.y;
      boxesCount = grid.boxes.length;
    }
    const summaryInset = ctx.cardInset(inner);
    const summary = compose([
      boardText('summaryTitle', summaryInset.width, { ...headingStyle, color: p.primary, optional: true }),
      boardText('summary', summaryInset.width, subStyle(ctx))
    ], space(4));
    const synthesisX = gridX + gridWidth / 2;
    const synthesisStart = y;
    if (matrix.showAxes || scatter) {
      y = Math.max(y, gridTop + 32) + 16;
      const axisX = margin + 4;
      const xStart = summary.height && boxesCount ? synthesisX + 24 : axisX;
      const labelX = Math.max(xStart, gridX);
      const axis = boardText('xAxis', WIDTH - margin - labelX, { ...axisStyle, align: 'right' });
      markup += connector(ctx, [[axisX, y], [axisX, gridTop - 2]], p.primary);
      markup += connector(ctx, [[xStart, y], [WIDTH - margin, y]], p.primary);
      markup += axis.draw(labelX, y + 7);
      y += axis.height + 7;
    }
    if (summary.height) {
      y += boxesCount ? 28 : 12;
      if (boxesCount) markup += connector(ctx, [[synthesisX, synthesisStart], [synthesisX, y]], p.primary);
      const artwork = card(ctx, inner, summary, {}, { inset: summaryInset, fill: p.tint, stroke: p.primary });
      markup += artwork.draw(margin, y);
      y += artwork.height;
    }
    return { markup, y };
  }

  function compareEngine(ctx, y) {
    const { board, palette: p, margin, inner, space } = ctx;
    const { compare } = board;
    if (compare.layout === 'multi' && Array.isArray(compare.multiCols) && compare.multiCols.length) {
      const cols = compare.multiCols;
      const gap = space(12);
      const colW = (inner - gap * (cols.length - 1)) / cols.length;
      const headers = cols.map((col, idx) => {
        const inset = ctx.cardInset(colW, 12);
        const txt = field(ctx, col.header, 'compare.multiCols.' + idx + '.header', col.id, 'compare', inset.width, {
          heading: true, align: 'center', color: col.highlight ? p.paper : p.primary
        });
        return { col, txt, inset, height: txt.height + inset.y * 2 };
      });
      const headH = Math.max(...headers.map(h => h.height));
      let markup = '';
      headers.forEach((h, idx) => {
        const x = margin + idx * (colW + gap);
        markup += surface(ctx, x, y, colW, headH, {
          fill: h.col.highlight ? p.primary : p.tint,
          stroke: h.col.highlight ? p.primary : p.border
        }) + h.txt.draw(x + h.inset.x, y + (headH - h.txt.height) / 2);
      });
      y += headH + space(10);
      const maxRows = Math.max(0, ...cols.map(c => c.items.length));
      for (let r = 0; r < maxRows; r++) {
        const rowCards = cols.map((col, cIdx) => {
          const item = col.items[r];
          if (!item) return null;
          const inset = ctx.cardInset(colW, 12);
          const text = fieldGetter(ctx, item, 'compare.multiCols.' + cIdx + '.items.' + r, 'compare', inset.width);
          return card(ctx, colW, compose([
            text('category', { color: p.accent, weight: 700, optional: true }),
            text('title', { heading: true, color: col.highlight ? p.primary : p.ink }),
            text('desc', subStyle(ctx)),
            text('badge', { weight: 700, color: p.primary, optional: true })
          ], 3), item, {
            inset,
            fill: col.highlight ? p.tint : p.paper,
            stroke: col.highlight ? p.primary : p.border
          });
        });
        const rowH = Math.max(...rowCards.filter(Boolean).map(c => c.height), 0);
        rowCards.forEach((c, cIdx) => {
          if (c) markup += c.draw(margin + cIdx * (colW + gap), y, rowH);
        });
        y += rowH + space(10);
      }
      return { markup, y: maxRows ? y - space(10) : y };
    }
    const columns = compare.layout === 'columns';
    const channel = columns ? 44 : 36;
    const width = (inner - channel) / 2;
    const rightX = margin + width + channel;
    const titleChannel = 144;
    const titleWidth = (inner - titleChannel) / 2;
    const titleInset = ctx.cardInset(titleWidth);
    const arrowWidth = titleChannel - 12;
    const arrowInset = ctx.cardInset(arrowWidth);
    const headerText = (key, span, style) => field(ctx, compare[key], 'compare.' + key, board.id, 'compare', span, style);
    const headerStyle = { ...headingStyle, color: p.paper, align: 'center' };
    const left = headerText('leftHeader', titleInset.width, headerStyle);
    const right = headerText('rightHeader', titleInset.width, headerStyle);
    const arrow = headerText('arrowLabel', arrowInset.width, { color: p.primary, align: 'center', weight: 750 });
    const headerHeight = Math.max(Math.max(left.height, right.height) + titleInset.y * 2, arrow.height + arrowInset.y * 2);
    const headerCard = (label, x) => label.height ?
      surface(ctx, x, y, titleWidth, headerHeight, { fill: p.primary, stroke: p.primary }) +
      label.draw(x + titleInset.x, y + (headerHeight - label.height) / 2) : '';
    let markup = headerCard(left, margin) + headerCard(right, WIDTH - margin - titleWidth);
    if (arrow.height) {
      const x = (WIDTH - arrowWidth) / 2;
      const height = arrow.height + arrowInset.y * 2;
      const top = y + (headerHeight - height) / 2;
      markup += rect(x, top, arrowWidth, height, { fill: p.tint, rx: ctx.radius(10) }) + arrow.draw(x + arrowInset.x, top + arrowInset.y);
    }
    y += headerHeight + 12;
    const bodyTop = y;
    const rows = [];
    for (const [index, pair] of compare.pairs.entries()) {
      const offset = columns ? 6 : 0;
      const cardWidth = width - offset * 2;
      const inset = ctx.cardInset(cardWidth);
      const path = 'compare.pairs.' + index;
      const text = fieldGetter(ctx, pair, path, 'compare', inset.width);
      const flagged = isCheck(pair) && ctx.checks;
      const tone = flagged ? p.checkInk : p.primary;
      const category = text('category', { optional: true, color: tone, weight: 750 });
      const badgeText = pair.diffBadge || pair.badge;
      const badgeKey = pair.diffBadge ? 'diffBadge' : 'badge';
      const badge = badgeText ? field(ctx, badgeText, path + '.' + badgeKey, pair.id, 'compare', inset.width, { optional: true, align: 'right', color: tone, weight: 750 }) : { height: 0, draw: () => '' };
      const metaHeight = Math.max(category.height, badge.height);
      if (metaHeight) {
        rows.push(category.draw(margin + offset + inset.x, y), badge.draw(rightX + offset + inset.x, y));
        y += metaHeight + 4;
      }
      const leftCard = card(ctx, cardWidth, compose([
        text('leftTitle', headingStyle), text('leftDesc', subStyle(ctx))
      ], space(4)), pair, { inset, fill: p.paper });
      const rightCard = card(ctx, cardWidth, compose([
        text('rightTitle', { ...headingStyle, color: tone }), text('rightDesc', subStyle(ctx, { color: flagged ? tone : p.muted }))
      ], space(4)), pair, { inset, stroke: pair.status === 'highlight' ? p.primary : undefined });
      const height = Math.max(leftCard.height, rightCard.height);
      const mid = y + height / 2;
      rows.push(leftCard.draw(margin + offset, y, height), rightCard.draw(rightX + offset, y, height),
        connector(ctx, [[margin + width + 2, mid], [rightX - 2, mid]], p.primary));
      y += height + 12;
    }
    if (compare.pairs.length) {
      y -= 12;
      if (columns) {
        const height = y - bodyTop + 12;
        markup += surface(ctx, margin, bodyTop - 6, width, height, { fill: p.tint }) +
          surface(ctx, rightX, bodyTop - 6, width, height, { fill: p.tint });
        y += 6;
      }
    }
    return { markup: markup + rows.join(''), y };
  }

  function cycleNodeCard(ctx, item, index, width) {
    const { palette: p, space } = ctx;
    const inset = ctx.cardInset(width);
    const text = fieldGetter(ctx, item, 'cycle.nodes.' + index, 'cycle', inset.width);
    const color = isCheck(item) && ctx.checks ? p.checkInk : p.primary;
    return card(ctx, width, compose([
      text('code', { weight: 750, color, optional: true }),
      text('title', { ...headingStyle, color }),
      text('desc', subStyle(ctx))
    ], space(3)), item, { inset, icon: item.icon });
  }

  function cycleCenter(ctx, width, dark) {
    const { board, palette: p, space } = ctx;
    const inset = ctx.cardInset(width);
    const text = (key, style) => field(ctx, board.cycle[key], 'cycle.' + key, board.id, 'cycle', inset.width,
      { align: 'center', color: dark ? p.paper : p.primary, optional: !dark, ...style });
    const content = compose([text('centerTitle', headingStyle), text('centerSub', {})], space(3));
    return content.height || dark ? card(ctx, width, content, {},
      { inset, fill: dark ? p.primary : p.tint, stroke: p.primary }) : null;
  }

  function concentricEngine(ctx, y) {
    const { board, palette: p, margin, inner, space } = ctx;
    const { nodes } = board.cycle;
    let markup = '';
    const ordered = [...nodes].reverse();
    const layers = ordered.map((item, idx) => {
      const origIdx = nodes.length - 1 - idx;
      const padX = idx * 14;
      const w = Math.max(220, inner - padX * 2);
      const inset = ctx.cardInset(w, 14);
      const text = fieldGetter(ctx, item, 'cycle.nodes.' + origIdx, 'cycle', inset.width);
      const head = compose([
        text('code', { weight: 750, color: p.accent, optional: true }),
        text('title', { ...headingStyle, color: p.primary }),
        text('desc', subStyle(ctx))
      ], 2);
      return { item, origIdx, padX, w, inset, head };
    });
    const coreW = Math.max(180, inner - ordered.length * 28);
    const core = cycleCenter(ctx, coreW, true);
    let totalH = (core ? core.height + 24 : 40);
    for (let i = layers.length - 1; i >= 0; i--) {
      totalH += layers[i].head.height + layers[i].inset.y * 2 + 12;
    }
    let topY = y;
    const bottomY = y + totalH;
    layers.forEach((layer, idx) => {
      const x = margin + layer.padX;
      const h = bottomY - topY - idx * 10;
      const fill = idx % 2 === 0 ? p.paper : p.tint;
      markup += surface(ctx, x, topY, layer.w, Math.max(h, layer.head.height + 24), {
        fill, stroke: idx === layers.length - 1 ? p.primary : p.border, radius: 14
      });
      markup += layer.head.draw(x + layer.inset.x, topY + layer.inset.y);
      topY += layer.head.height + layer.inset.y * 2 + 4;
    });
    if (core) {
      const coreX = (WIDTH - coreW) / 2;
      markup += core.draw(coreX, topY);
      topY += core.height + 16;
    }
    return { markup, y: Math.max(bottomY, topY) };
  }

  function vennEngine(ctx, y) {
    const { board, palette: p, margin, inner, space } = ctx;
    const { nodes } = board.cycle;
    const count = Math.min(3, Math.max(2, nodes.length));
    const r = count === 2 ? 96 : 84;
    const cx = WIDTH / 2;
    const diagramH = count === 2 ? r * 2 + 16 : r * 2.55;
    const centers = count === 2
      ? [[cx - r * .55, y + r + 8], [cx + r * .55, y + r + 8]]
      : [[cx, y + r + 4], [cx - r * .58, y + r * 1.65], [cx + r * .58, y + r * 1.65]];
    const strokes = [p.primary, p.accent, p.secondary];
    let markup = '';
    centers.forEach(([x, cy], idx) => {
      markup += tag('circle', {
        cx: round(x), cy: round(cy), r: round(r),
        fill: strokes[idx % strokes.length], 'fill-opacity': '0.12',
        stroke: strokes[idx % strokes.length], 'stroke-width': ctx.compact ? 2.4 : 2
      });
      const item = nodes[idx];
      if (item) {
        const lblW = r * 1.3;
        const offY = count === 3 && idx === 0 ? -r * .42 : count === 3 ? r * .22 : 0;
        const offX = count === 2 ? (idx === 0 ? -r * .25 : r * .25) : idx === 1 ? -r * .15 : idx === 2 ? r * .15 : 0;
        const txt = field(ctx, [item.code, item.title].filter(Boolean).join(' '), 'cycle.nodes.' + idx + '.title', item.id, 'cycle', lblW, {
          heading: true, align: 'center', color: p.primary
        });
        markup += txt.draw(x + offX - lblW / 2, cy + offY - txt.height / 2);
      }
    });
    const centerBox = cycleCenter(ctx, 160, true);
    if (centerBox) {
      const midY = count === 2 ? y + r + 8 : y + r * 1.38;
      markup += centerBox.draw(cx - 80, midY - centerBox.height / 2);
    }
    y += diagramH + space(18);
    const cols = count === 3 && !ctx.compact ? 3 : 2;
    const cards = drawGrid(nodes, cols, margin, y, inner, space(12), (item, index, width) => cycleNodeCard(ctx, item, index, width));
    return { markup: markup + cards.markup, y: cards.y };
  }

  function hubEngine(ctx, y) {
    const { board, palette: p, margin, inner } = ctx;
    const { arrowDir, nodes } = board.cycle;
    const split = Math.ceil(nodes.length / 2);
    const gap = 32;
    const upperCols = Math.min(3, Math.max(1, split));
    const lowerCols = Math.min(3, Math.max(1, nodes.length - split));
    const create = (node, index, width) => cycleNodeCard(ctx, node, index, width);
    const upper = drawGrid(nodes.slice(0, split), upperCols, margin, y, inner, gap, create);
    const top = upper.y + (split ? gap : 0);
    const hub = cycleCenter(ctx, inner - 44, true);
    const base = top + hub.height;
    const lower = drawGrid(nodes.slice(split), lowerCols, margin, base + (nodes.length > split ? gap : 0), inner, gap,
      (node, index, width) => create(node, index + split, width));
    let markup = upper.markup + hub.draw(margin + 22, top) + lower.markup;
    const arrow = { out: 'end', in: 'start', both: 'both' }[arrowDir];
    for (const [index, box] of upper.boxes.entries()) {
      const below = upper.boxes[index + upperCols];
      const [x, end] = port(box, 's');
      markup += connector(ctx, [[x, below?.y ?? top], [x, end]], p.primary, 'solid', arrow);
    }
    for (const [index, box] of lower.boxes.entries()) {
      const above = lower.boxes[index - lowerCols];
      const [x, end] = port(box, 'n');
      markup += connector(ctx, [[x, above ? above.y + above.height : base], [x, end]], p.primary, 'solid', arrow);
    }
    return { markup, y: lower.y };
  }

  function cycleEngine(ctx, y) {
    const { board, palette: p, margin, inner } = ctx;
    const { mode, nodes } = board.cycle;
    if (mode === 'hub') return hubEngine(ctx, y);
    if (mode === 'concentric') return concentricEngine(ctx, y);
    if (mode === 'venn') return vennEngine(ctx, y);
    const gap = 32;
    const side = 18;
    const width = (inner - side * 2 - gap) / 2;
    const centerWidth = 216;
    const badge = cycleCenter(ctx, centerWidth, false);
    const odd = nodes.length % 2 !== 0;
    const badgeAbove = odd || nodes.length < 4;
    const boxes = [];
    let markup = '';
    if (badge && badgeAbove) {
      markup += badge.draw((WIDTH - centerWidth) / 2, y);
      y += badge.height + (nodes.length ? 16 : 0);
    }
    for (const [row, entries] of rowsOf(nodes, 2).entries()) {
      const cards = entries.map((item, index) => cycleNodeCard(ctx, item, row * 2 + index, width));
      const height = Math.max(...cards.map(card => card.height));
      if (row === 1 && badge && !badgeAbove) {
        markup += badge.draw((WIDTH - centerWidth) / 2, y);
        y += badge.height + gap;
      }
      cards.forEach((card, index) => {
        const column = row % 2 ? 1 - index : index;
        const x = margin + side + column * (width + gap);
        boxes.push(geometry(x, y, width, height));
        markup += card.draw(x, y, height);
      });
      y += height + gap;
    }
    if (boxes.length) y -= gap;
    for (const [index, to] of boxes.slice(1).entries()) {
      const from = boxes[index];
      const [a, b] = from.y !== to.y ? ['s', 'n'] : from.x < to.x ? ['e', 'w'] : ['w', 'e'];
      markup += connector(ctx, [port(from, a), port(to, b)], p.primary);
    }
    if (boxes.length === 4) {
      markup += connector(ctx, [port(boxes[3], 'n'), port(boxes[0], 's')], p.primary);
    } else if (boxes.length > 1) {
      const first = port(boxes[0], 'w');
      const last = boxes.at(-1);
      const [x, bottom] = port(last, 's');
      y = bottom + gap / 2;
      markup += connector(ctx, [[x, bottom], [x, y], [margin, y], [margin, first[1]], first], p.primary);
    }
    return { markup, y };
  }

  function bentoEngine(ctx, y) {
    const { bento } = ctx.board;
    const { palette: p, margin, inner, space } = ctx;
    const editorial = bento.skin === 'editorial';
    const gap = space(14);
    const width = (inner - gap * (bento.cols - 1)) / bento.cols;
    const rows = [];
    let pending = [];
    for (const [index, item] of bento.groups.entries()) {
      if (item.span === 2 && pending.length) {
        rows.push(pending);
        pending = [];
      }
      pending.push({ item, index, width: item.span === 2 ? inner : width });
      if (item.span === 2 || pending.length === bento.cols) {
        rows.push(pending);
        pending = [];
      }
    }
    if (pending.length) rows.push(pending);
    const markup = [];
    for (const current of rows) {
      const cards = current.map(({ item, index, width }) => {
        const path = 'bento.groups.' + index;
        const override = ctx.board.styleOverrides?.nodes?.[item.id];
        const dark = !editorial && item.tone === 'navy' && !override?.fill;
        const fill = override?.fill ? ctx.color(override.fill) : dark ? p.primary
          : item.tone === 'mint' ? (ctx.board.palette === 'mono' ? p.tint : ctx.color('#e3f4ef'))
          : item.tone === 'blue' ? p.tint : p.paper;
        const border = override?.border ? ctx.color(override.border) : undefined;
        const inset = ctx.cardInset(width);
        const itemGap = space(5);
        const headGap = space(8);
        const contrast = dark ? p.paper : p.primary;
        const hasMono = Boolean(item.mono);
        const monoWidth = bound(widthOf(item.mono, ctx.body) + 2 * ctx.cardInset(64, 12).x, 44, width * .36);
        const monoInset = ctx.cardInset(monoWidth, 12);
        const indent = hasMono ? monoWidth + headGap : 0;
        const title = field(ctx, item.title, path + '.title', item.id, 'bento', inset.width - indent,
          { size: 19, weight: 750, heading: true, color: contrast });
        const mono = hasMono ? field(ctx, item.mono, path + '.mono', item.id, 'bento', monoInset.width,
          { align: 'center', weight: 750, color: p.paper }) : null;
        const badgeHeight = mono ? mono.height + 2 * monoInset.y : 0;
        const headHeight = Math.max(title.height, badgeHeight, 22);
        const hasRatio = Number.isFinite(item.ratio);
        const ratioH = hasRatio ? 10 : 0;
        const itemInset = ctx.cardInset(inset.width);
        const items = item.items.map((entry, number) => {
          const prefix = entry.checked === true ? '✓ ' : entry.checked === false ? '□ ' : '';
          const textVal = prefix + entry.text;
          const textField = field(ctx, textVal, path + '.items.' + number + '.text', entry.id, 'bento', itemInset.width,
            { heading: true, color: isCheck(entry) && ctx.checks ? p.checkInk : p.ink });
          const subField = field(ctx, entry.sub, path + '.items.' + number + '.sub', entry.id, 'bento', itemInset.width,
            subStyle(ctx, { color: isCheck(entry) && ctx.checks ? p.checkInk : p.muted }));
          const deltaField = entry.delta
            ? field(ctx, entry.delta, path + '.items.' + number + '.delta', entry.id, 'bento', itemInset.width, { weight: 750, color: p.accent })
            : { height: 0, draw: () => '' };
          const content = compose([textField, subField, deltaField], 2);
          return card(ctx, inset.width, content, entry, {
            inset: itemInset, radius: editorial ? 0 : 5, stroke: editorial || ctx.compact ? p.border : fill, icon: entry.icon
          });
        });
        const height = 2 * inset.y + headHeight + (hasRatio ? ratioH + 6 : 0) + (items.length ? headGap : 0) +
          items.reduce((sum, entry) => sum + entry.height, 0) + Math.max(0, items.length - 1) * itemGap;
        return {
          height,
          draw(x, y, h) {
            let content = editorial ? line(x, y, x + width, y, p.primary, 2.2) :
              surface(ctx, x, y, width, h, {
                fill, stroke: border, check: isCheck(item),
                strokeWidth: override?.borderWidth, strokeDash: wireDash(ctx, override?.borderDash)
              });
            if (editorial && isCheck(item) && (ctx.checks || !ctx.forExport)) {
              content += tag('g', { class: 'check-overlay', display: ctx.checks ? undefined : 'none' },
                strokePath('M' + round(x) + ',' + round(y) + 'h' + round(width), p.checkBorder, '6 4', 2.2));
            }
            const left = x + inset.x;
            const headTop = y + inset.y;
            if (mono) {
              content += rect(left, headTop, monoWidth, badgeHeight, { rx: editorial ? 0 : ctx.radius(4), fill: dark ? p.secondary : p.accent });
              content += mono.draw(left + monoInset.x, headTop + monoInset.y);
            }
            content += title.draw(left + indent, headTop + (headHeight - title.height) / 2);
            if (item.icon) content += drawInlineIcon(ctx, item.icon, x + width - inset.x - 18, headTop + 2, 18, contrast);
            let top = headTop + headHeight;
            if (hasRatio) {
              top += 6;
              const barW = inset.width;
              const fillW = Math.max(4, barW * bound(item.ratio, 0, 100) / 100);
              content += rect(left, top, barW, 8, { rx: ctx.radius(4), fill: dark ? p.secondary : p.paper, stroke: p.border, 'stroke-width': ctx.stroke });
              content += rect(left, top, fillW, 8, { rx: ctx.radius(4), fill: dark ? p.paper : p.accent });
              top += ratioH;
            }
            top += headGap;
            for (const entry of items) {
              content += entry.draw(left, top);
              top += entry.height + itemGap;
            }
            return content;
          }
        };
      });
      const height = Math.max(...cards.map(item => item.height));
      let x = margin;
      cards.forEach((card, index) => {
        markup.push(card.draw(x, y, height));
        x += current[index].width + gap;
      });
      y += height + gap;
    }
    return { markup: markup.join(''), y: rows.length ? y - gap : y };
  }

  function flowPanel(ctx, y, x, width, columns) {
    const { hybrid } = ctx.board;
    const { space } = ctx;
    const title = section(ctx, hybrid.diagramTitle, 'hybrid.diagramTitle', x, y, width);
    const grid = drawGrid(hybrid.diagramNodes, columns, x, title.y, width, 22, (item, index, cell) => {
      const inset = ctx.cardInset(cell);
      const text = fieldGetter(ctx, item, 'hybrid.diagramNodes.' + index, 'hybrid', inset.width);
      return card(ctx, cell, compose([text('title', headingStyle), text('sub', subStyle(ctx))], space(4)), item, { inset, icon: item.icon });
    });
    let markup = title.markup + grid.markup;
    grid.boxes.slice(1).forEach((b, index) => {
      const a = grid.boxes[index];
      const sameRow = a.y === b.y;
      const bottom = a.y + a.height;
      const color = ctx.palette.primary;
      if (sameRow) {
        const mid = a.y + a.height / 2;
        markup += connector(ctx, [[a.x + a.width + 1, mid], [b.x - 2, mid]], color);
      } else if (columns === 1) {
        const mid = a.x + a.width / 2;
        markup += connector(ctx, [[mid, bottom + 1], [mid, b.y - 2]], color);
      } else {
        const gutter = (bottom + b.y) / 2;
        markup += connector(ctx, [[a.x + a.width / 2, bottom], [a.x + a.width / 2, gutter],
          [b.x + b.width / 2, gutter], [b.x + b.width / 2, b.y - 2]], color);
      }
    });
    return { markup, y: grid.y };
  }

  function resultsTable(ctx, x, y, width) {
    const { hybrid } = ctx.board;
    const { palette: p, space } = ctx;
    const groupInset = ctx.cardInset(width);
    const bandGap = space(12);
    const title = section(ctx, hybrid.tableTitle, 'hybrid.tableTitle', x, y, width);
    y = title.y;
    let markup = title.markup;
    const count = hybrid.rows.reduce((max, row) => Math.max(max, row.cells.length), hybrid.columns.length);
    const columns = Array.from({ length: count }, (_, index) => ({
      index, ...(hybrid.columns[index] || { label: '', key: '', widthWeight: 1, align: 'left' })
    }));
    const bands = rowsOf(columns, Math.max(1, Math.floor(width / 82)));
    for (const band of bands) {
      const minimum = 68;
      const maxWeight = Math.max(...band.map(column => column.widthWeight));
      const sum = band.reduce((total, column) => total + column.widthWeight / maxWeight, 0);
      const widths = band.map(column => minimum + (width - minimum * band.length) * (column.widthWeight / maxWeight) / sum);
      const insets = widths.map(width => ctx.cardInset(width, 14));
      const rowPad = Math.max(...insets.map(inset => inset.y));

      if (bands.length === 1 && Array.isArray(hybrid.columnGroups) && hybrid.columnGroups.length) {
        let cursor = 0;
        const gCells = [];
        hybrid.columnGroups.forEach((grp, gIdx) => {
          const span = Math.min(grp.span, widths.length - cursor);
          if (span <= 0) return;
          const gw = widths.slice(cursor, cursor + span).reduce((a, b) => a + b, 0);
          const gx = x + widths.slice(0, cursor).reduce((a, b) => a + b, 0);
          const gText = field(ctx, grp.label, 'hybrid.columnGroups.' + gIdx + '.label', grp.id, 'hybrid', gw - 16, {
            heading: true, align: 'center', color: p.paper, reserve: true
          });
          gCells.push({ gx, gw, gText });
          cursor += span;
        });
        if (gCells.length) {
          const gh = Math.max(...gCells.map(c => c.gText.height)) + rowPad * 2;
          markup += surface(ctx, x, y, width, gh, { fill: p.secondary, stroke: p.primary, radius: 0 });
          gCells.forEach((c, idx) => {
            markup += c.gText.draw(c.gx + 8, y + rowPad);
            if (idx) markup += line(c.gx, y, c.gx, y + gh, p.border, ctx.stroke);
          });
          y += gh;
        }
      }

      const head = band.map((column, index) => field(ctx, column.label,
        column.key ? 'hybrid.columns.' + column.index + '.label' : null, column.key, 'hybrid', insets[index].width,
        { heading: true, color: p.paper, align: column.align, reserve: true }));

      function tableRow(cells, fill, border, check = false) {
        const height = Math.max(...cells.map(cell => cell.height)) + rowPad * 2;
        let left = x;
        markup += surface(ctx, x, y, width, height, { fill, stroke: border, check, radius: 0 });
        cells.forEach((cell, index) => {
          markup += cell.draw(left + insets[index].x, y + rowPad);
          if (index) markup += line(left, y, left, y + height, border, ctx.stroke);
          left += widths[index];
        });
        y += height;
      }

      tableRow(head, p.primary, p.secondary);
      for (const [index, row] of hybrid.rows.entries()) {
        const path = 'hybrid.rows.' + index;
        const group = field(ctx, row.group, path + '.group', row.id, 'hybrid', groupInset.width,
          { weight: 750, color: p.primary, optional: true });
        if (group.height && band[0].index === 0) {
          const height = group.height + groupInset.y * 2;
          markup += rect(x, y, width, height, { fill: p.tint, stroke: p.border, 'stroke-width': ctx.stroke }) +
            group.draw(x + groupInset.x, y + groupInset.y);
          y += height;
        }
        const check = isCheck(row) && ctx.checks;
        const cells = band.map((column, cell) => {
          let cellVal = row.cells[column.index] ?? '';
          if (column.index === 0 && row.checked !== undefined) {
            cellVal = (row.checked ? '✓ ' : '□ ') + cellVal;
          }
          if (column.index === band.at(-1).index && row.badge) {
            cellVal = cellVal ? cellVal + ' [' + row.badge + ']' : '[' + row.badge + ']';
          }
          return field(ctx, cellVal,
            column.index < row.cells.length ? path + '.cells.' + column.index : null, row.id, 'hybrid', insets[cell].width,
            { align: column.align, color: check ? p.checkInk : p.ink, reserve: true });
        });
        const fill = check ? p.checkBg : row.status === 'highlight' ? p.tint : p.paper;
        tableRow(cells, fill, check ? p.checkBorder : p.border, isCheck(row));
      }
      y += bandGap;
    }
    return { markup, y: columns.length ? y - bandGap : y };
  }

  function hybridEngine(ctx, y) {
    const { hybrid } = ctx.board;
    const { margin, inner, space } = ctx;
    const side = hybrid.arrangement === 'side';
    const diagramWidth = side ? 200 : inner;
    const tableX = side ? margin + diagramWidth + space(18) : margin;
    const columns = side ? 1 : Math.min(3, Math.max(1, hybrid.diagramNodes.length));
    const diagram = flowPanel(ctx, y, margin, diagramWidth, columns);
    const tableY = side ? y : diagram.y + (diagram.y === y ? 0 : space(23));
    const table = resultsTable(ctx, tableX, tableY, WIDTH - margin - tableX);
    return { markup: diagram.markup + table.markup, y: Math.max(diagram.y, table.y) };
  }

  function kpiEngine(ctx, y) {
    const { kpi } = ctx.board;
    const { palette: p, margin, inner, space } = ctx;
    const textGap = space(4);
    const gap = space(9);
    const cycleGap = 22;
    const standard = (item, path, width) => {
      const inset = ctx.cardInset(width);
      const text = fieldGetter(ctx, item, path, 'kpi', inset.width);
      return card(ctx, width, compose([text('title', { heading: true }), text('sub', subStyle(ctx))], textGap), item, { inset, icon: item.icon });
    };
    const pillarsTitle = section(ctx, kpi.pillarsTitle, 'kpi.pillarsTitle', margin, y, inner);
    const pillars = drawGrid(kpi.pillars, 3, margin, pillarsTitle.y, inner, space(12), (item, index, width) =>
      standard(item, 'kpi.pillars.' + index, width));
    y = pillars.y + (pillars.y === y ? 0 : space(23));
    let markup = pillarsTitle.markup + pillars.markup;
    const panelGap = space(15);
    const width = (inner - panelGap) / 2;
    const rightX = margin + width + panelGap;
    const leftTitle = section(ctx, kpi.leftTitle, 'kpi.leftTitle', margin, y, width);
    const rightTitle = section(ctx, kpi.rightTitle, 'kpi.rightTitle', rightX, y, width);
    const top = Math.max(leftTitle.y, rightTitle.y);
    const cycles = drawGrid(kpi.leftSteps, 2, margin, top, width, cycleGap, (item, index, cell) =>
      standard(item, 'kpi.leftSteps.' + index, cell));
    const notes = drawGrid(kpi.leftNotes, 1, margin, cycles.y + (kpi.leftSteps.length && kpi.leftNotes.length ? gap : 0), width, gap, (item, index) => {
      const inset = ctx.cardInset(width);
      const text = fieldGetter(ctx, item, 'kpi.leftNotes.' + index, 'kpi', inset.width);
      return card(ctx, width, text('text', { color: ctx.checks ? p.checkInk : p.ink }), item, { inset });
    });
    const rightGrid = drawGrid(kpi.rightBlocks, 1, rightX, top, width, gap, (item, index) => {
      const inset = ctx.cardInset(width);
      const text = fieldGetter(ctx, item, 'kpi.rightBlocks.' + index, 'kpi', inset.width);
      return card(ctx, width, compose([text('title', headingStyle), text('lines', subStyle(ctx))], textGap), item, { inset });
    });
    markup += leftTitle.markup + rightTitle.markup + cycles.markup + notes.markup + rightGrid.markup;
    for (const [index, box] of cycles.boxes.slice(1).entries()) {
      const prior = cycles.boxes[index];
      if (prior.y === box.y) {
        const mid = box.y + box.height / 2;
        markup += connector(ctx, [[prior.x + prior.width, mid], [box.x - 1, mid]], p.primary);
      } else {
        const from = prior.x + prior.width / 2;
        const to = box.x + box.width / 2;
        const cross = box.y - cycleGap / 2;
        markup += connector(ctx, [[from, prior.y + prior.height], [from, cross], [to, cross], [to, box.y - 1]], p.primary);
      }
    }
    const afterPanels = Math.max(notes.y, rightGrid.y);
    const stripTitle = section(ctx, kpi.kpiTitle, 'kpi.kpiTitle', margin, afterPanels + (afterPanels === y ? 0 : space(23)), inner);
    const kpiCols = ctx.compact && kpi.kpis.length >= 4 ? 2 : 4;
    const strip = drawGrid(kpi.kpis, kpiCols, margin, stripTitle.y, inner, gap, (item, index, width) => {
      const inset = ctx.cardInset(width);
      const text = fieldGetter(ctx, item, 'kpi.kpis.' + index, 'kpi', inset.width);
      const dark = item.status === 'highlight';
      const deltaField = item.delta
        ? field(ctx, item.delta, 'kpi.kpis.' + index + '.delta', item.id, 'kpi', inset.width, {
            weight: 750, color: dark ? p.paper : p.accent
          })
        : { height: 0, draw: () => '' };
      const progressBar = Number.isFinite(item.progress) ? {
        height: 8,
        draw(px, py) {
          const fillW = Math.max(4, inset.width * bound(item.progress, 0, 100) / 100);
          return rect(px, py + 1, inset.width, 6, { rx: ctx.radius(3), fill: dark ? p.secondary : p.paper, stroke: dark ? p.paper : p.border, 'stroke-width': ctx.stroke }) +
            rect(px, py + 1, fillW, 6, { rx: ctx.radius(3), fill: dark ? p.paper : p.accent });
        }
      } : { height: 0, draw: () => '' };
      return card(ctx, width, compose([
        text('label', { color: dark ? p.paper : p.muted }),
        text('value', { ...headingStyle, size: 18, color: dark ? p.paper : isCheck(item) && ctx.checks ? p.checkInk : p.primary }),
        deltaField,
        progressBar
      ], textGap), item, { inset, fill: dark ? p.primary : p.tint, icon: item.icon, iconColor: dark ? p.paper : p.accent });
    });
    return { markup: markup + stripTitle.markup + strip.markup, y: strip.y };
  }

  function hierarchyLevels(nodes) {
    const indexed = new Map(nodes.map(node => [node.id, node]));
    const depths = new Map();
    function depth(node) {
      const pending = [];
      let current = node;
      while (current && !depths.has(current.id) && !pending.includes(current)) {
        pending.push(current);
        current = indexed.get(current.parent);
      }
      let level = current ? (depths.get(current.id) ?? -1) : -1;
      while (pending.length) depths.set(pending.pop().id, ++level);
      return depths.get(node.id);
    }
    const levels = [];
    nodes.forEach((node, index) => {
      const level = depth(node);
      if (!levels[level]) levels[level] = [];
      levels[level].push({ node, index, level });
    });
    return levels;
  }

  function hierarchyCard(ctx, entry, width, dark = false) {
    const { node, index, level } = entry;
    const p = ctx.palette;
    const path = 'hierarchy.nodes.' + index;
    const override = ctx.board.styleOverrides?.nodes?.[node.id];
    const inset = ctx.cardInset(width);
    const text = fieldGetter(ctx, node, path, 'hierarchy', inset.width);
    const check = isCheck(node) && ctx.checks;
    const customFill = override?.fill ? ctx.color(override.fill) : null;
    const fill = customFill || (dark ? p.primary : node.tone === 'mint' ? (ctx.board.palette === 'mono' ? p.tint : ctx.color('#e3f4ef')) :
      node.tone === 'blue' || (node.tone === 'auto' && level === 1) ? p.tint : p.paper);
    const ink = dark && !customFill ? p.paper : check ? p.checkInk : p.primary;
    const font = bound(node.font, ctx.compact ? headingStyle.size : BODY, 34);
    const metricField = node.metric
      ? field(ctx, node.metric, path + '.metric', node.id, 'hierarchy', inset.width, { weight: 750, color: dark && !customFill ? p.paper : p.accent })
      : { height: 0, draw: () => '' };
    return card(ctx, width, compose([
      text('label', { heading: true, size: font, color: ink }),
      text('desc', subStyle(ctx, { color: dark && !customFill ? p.paper : check ? p.checkInk : p.muted })),
      metricField
    ], ctx.space(4)), node, {
      inset, fill, radius: 5,
      stroke: override?.border ? ctx.color(override.border) : undefined,
      strokeWidth: override?.borderWidth,
      strokeDash: wireDash(ctx, override?.borderDash),
      minHeight: override?.minH ? Math.min(300, override.minH) : 0,
      icon: node.icon,
      iconColor: dark && !customFill ? p.paper : p.accent
    });
  }

  function hierarchyBoxes(ctx, top) {
    const { direction, nodes } = ctx.board.hierarchy;
    const { margin, inner, space } = ctx;
    const levels = hierarchyLevels(nodes);
    const boxes = [];
    const place = (entry, x, y, width, artwork, height = artwork.height) => {
      const [dx, dy] = direction === 'pyramid' || direction === 'funnel' ? [0, 0] : entry.node.offset[direction];
      boxes.push({ ...entry, ...geometry(bound(x + dx, margin, WIDTH - margin - width), y + dy, width, height), artwork });
    };
    let y = top;
    if (direction === 'right') {
      const columnGap = 25;
      const perBand = Math.min(3, levels.length);
      const cell = (inner - (perBand - 1) * columnGap) / perBand;
      const rowGap = space(18);
      for (const band of rowsOf(levels, 3)) {
        const columns = band.map(level => {
          const blocks = level.map(entry => {
            const width = bound(entry.node.w, Math.min(112, cell), cell);
            const artwork = hierarchyCard(ctx, entry, width, entry.node.tone === 'navy' || (entry.node.tone === 'auto' && entry.level === 0));
            return { entry, width, artwork };
          });
          const height = blocks.reduce((sum, block) => sum + block.artwork.height, 0) + (blocks.length - 1) * rowGap;
          return { blocks, height };
        });
        const bandHeight = Math.max(...columns.map(column => column.height));
        let left = margin + (inner - columns.length * cell - (columns.length - 1) * columnGap) / 2;
        for (const column of columns) {
          let yIn = y + (bandHeight - column.height) / 2;
          for (const { entry, width, artwork } of column.blocks) {
            place(entry, left + (cell - width) / 2, yIn, width, artwork);
            yIn += artwork.height + rowGap;
          }
          left += cell + columnGap;
        }
        y += bandHeight + 58;
      }
    } else {
      const pyramid = direction === 'pyramid';
      const funnel = direction === 'funnel';
      const minShare = levels.length >= 4 ? .44 : .54;
      for (const [level, entries] of levels.entries()) {
        const gap = 18;
        const progress = levels.length <= 1 ? 1 : level / (levels.length - 1);
        const share = pyramid ? minShare + (1 - minShare) * progress
          : funnel ? 1 - (1 - minShare) * progress
          : 1;
        const rowWidth = (pyramid || funnel) ? inner * share : inner;
        const columns = Math.min(4, Math.floor((rowWidth + gap) / (102 + gap)));
        for (const row of rowsOf(entries, columns)) {
          const maxWidth = (rowWidth - (row.length - 1) * gap) / row.length;
          const blocks = row.map(entry => {
            const width = (pyramid || funnel) && row.length === 1 ? maxWidth : bound(entry.node.w, Math.min(102, maxWidth), maxWidth);
            const artwork = hierarchyCard(ctx, entry, width, entry.node.tone === 'navy' || (entry.node.tone === 'auto' && entry.level === 0));
            return { width, artwork, entry };
          });
          const height = Math.max(...blocks.map(block => block.artwork.height));
          const used = blocks.reduce((sum, block) => sum + block.width, 0) + (blocks.length - 1) * gap;
          let x = (WIDTH - used) / 2;
          for (const { width, artwork, entry } of blocks) {
            place(entry, x, y, width, artwork, height);
            x += width + gap;
          }
          y += height + (pyramid || funnel ? 28 : 52);
        }
      }
    }
    const minY = Math.min(top, ...boxes.map(box => box.y));
    for (const box of boxes) box.y += top - minY;
    return boxes;
  }

  function port(box, name) {
    const [dx, dy] = PORTS[name];
    return [box.x + box.width * (dx + 1) / 2, box.y + box.height * (dy + 1) / 2];
  }

  function extend(point, name, length) {
    return point.map((value, index) => value + PORTS[name][index] * length);
  }

  function intersects(a, b, box) {
    const pad = 2;
    const x1 = box.x - pad;
    const x2 = box.x + box.width + pad;
    const y1 = box.y - pad;
    const y2 = box.y + box.height + pad;
    if (a[0] === b[0]) return a[0] > x1 && a[0] < x2 && Math.max(a[1], b[1]) > y1 && Math.min(a[1], b[1]) < y2;
    return a[1] > y1 && a[1] < y2 && Math.max(a[0], b[0]) > x1 && Math.min(a[0], b[0]) < x2;
  }

  function elbowPath(from, to, fromPort, toPort, boxes, margin) {
    const start = port(from, fromPort);
    const end = port(to, toPort);
    const distance = Math.hypot(end[0] - start[0], end[1] - start[1]);
    const arm = Math.min(10, Math.max(3, distance / 3));
    const a = extend(start, fromPort, arm);
    const b = extend(end, toPort, arm);
    const midpoint = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
    const paths = [];
    const horizontal = axis => paths.push([a, [a[0], axis], [b[0], axis], b]);
    const vertical = axis => paths.push([a, [axis, a[1]], [axis, b[1]], b]);
    const obstacles = boxes.filter(box => box !== from && box !== to);
    if (fromPort === toPort) {
      if (fromPort === 'n') horizontal(Math.min(a[1], b[1]) - 10);
      if (fromPort === 's') horizontal(Math.max(a[1], b[1]) + 10);
      if (fromPort === 'w') vertical(Math.min(a[0], b[0]) - 10);
      if (fromPort === 'e') vertical(Math.max(a[0], b[0]) + 10);
    } else {
      horizontal(midpoint[1]);
      vertical(midpoint[0]);
      paths.push([a, [b[0], a[1]], b], [a, [a[0], b[1]], b]);
    }
    horizontal(Math.min(from.y, to.y) - 13);
    horizontal(Math.max(from.y + from.height, to.y + to.height) + 13);
    vertical(margin - 7);
    vertical(WIDTH - margin + 7);
    const score = path => path.slice(1).reduce((sum, point, index) => {
      const previous = path[index];
      const length = Math.abs(previous[0] - point[0]) + Math.abs(previous[1] - point[1]);
      const collisions = obstacles.filter(box => intersects(previous, point, box)).length;
      const endCollisions = [from, to].filter(box => intersects(previous, point, box)).length;
      return sum + length + collisions * 3000 + endCollisions * 6000;
    }, 0);
    const route = paths.reduce((best, path) => score(path) < score(best) ? path : best);
    const adjusted = route.map(([x, y]) => [bound(x, 3, WIDTH - 3), y]);
    return [start, ...adjusted, end];
  }

  function wireLabel(ctx, edge, index, points, top, boxes) {
    const { palette, inner, body, margin } = ctx;
    const color = palette.accent;
    const w = Math.min(inner - 12, Math.max(90, widthOf(edge.label, body) + 5));
    const label = field(ctx, edge.label, 'hierarchy.edges.' + index + '.label', edge.id, 'hierarchy', w, { align: 'center', color, optional: true });
    if (!label.height) return { markup: '', y: top };
    const segments = points.slice(1).map(([x, y], i) => ({ a: points[i], b: [x, y] }));
    const horizontal = segments.filter(({ a, b }) => a[1] === b[1]).sort((u, v) =>
      Math.abs(v.a[0] - v.b[0]) - Math.abs(u.a[0] - u.b[0]));
    const starts = horizontal.flatMap(({ a, b }) => {
      const center = (a[0] + b[0]) / 2;
      const x = bound(center - w / 2, margin, WIDTH - margin - w);
      return [[x, a[1] - label.height - 3], [x, a[1] + 4]];
    });
    const available = ([x, y]) => y >= top - 9 && !boxes.some(box =>
      x < box.x + box.width + 4 && x + w > box.x - 4 && y < box.y + box.height + 3 && y + label.height > box.y - 3);
    const fallbackY = Math.max(top, ...boxes.map(box => box.y + box.height)) + 6;
    const [x, y] = starts.find(available) || [margin, fallbackY];
    boxes.push(geometry(x, y, w, label.height));
    return { markup: rect(x - 2, y, w + 4, label.height, { rx: ctx.radius(2), fill: ctx.palette.paper }) + label.draw(x, y), y: y + label.height };
  }

  function hierarchyEngine(ctx, y) {
    const { direction, edges } = ctx.board.hierarchy;
    const top = y + 10;
    const boxes = hierarchyBoxes(ctx, top);
    const indexed = new Map(boxes.map(box => [box.node.id, box]));
    const p = ctx.palette;
    let wires = '';
    let bottom = Math.max(y, ...boxes.map(box => box.y + box.height));
    for (const box of boxes) {
      const parent = indexed.get(box.node.parent);
      if (!parent) continue;
      const right = direction === 'right' && parent.x + parent.width < box.x;
      const source = right ? 'e' : 's';
      const target = right ? 'w' : 'n';
      const points = elbowPath(parent, box, source, target, boxes, ctx.margin);
      wires += connector(ctx, points, p.secondary);
      bottom = Math.max(bottom, ...points.map(point => point[1]));
    }
    let labels = '';
    const occupied = [...boxes];
    for (const [index, edge] of edges.entries()) {
      const from = indexed.get(edge.from);
      const to = indexed.get(edge.to);
      if (!from || !to) continue;
      const points = elbowPath(from, to, edge.fromPort, edge.toPort, boxes, ctx.margin);
      const eOverride = ctx.board.styleOverrides?.edges?.[edge.id];
      wires += connector(ctx, points, p.accent, edge.dash, edge.arrow, eOverride?.width ?? ctx.wireStroke);
      const label = wireLabel(ctx, edge, index, points, top, occupied);
      labels += label.markup;
      bottom = Math.max(bottom, label.y, ...points.map(point => point[1]));
    }
    const nodes = boxes.map(box => {
      const draggable = ctx.editing && direction !== 'pyramid' && direction !== 'funnel';
      return tag('g', {
        'data-draggable': draggable ? '1' : undefined,
        'data-node-id': draggable ? box.node.id : undefined
      }, box.artwork.draw(box.x, box.y, box.height));
    }).join('');
    return { markup: wires + nodes + labels, y: bottom };
  }

  function timelineEngine(ctx, y) {
    const { timeline } = ctx.board;
    const { palette: p, margin, inner, space } = ctx;
    let markup = '';
    if (timeline.periodLabel) {
      const sec = section(ctx, timeline.periodLabel, 'timeline.periodLabel', margin, y, inner);
      markup += sec.markup;
      y = sec.y;
    }
    const events = timeline.events || [];
    if (timeline.mode === 'gantt') {
      const axes = timeline.axisLabels.length ? timeline.axisLabels : ['1단계', '2단계', '3단계', '4단계'];
      const labelW = ctx.compact ? 116 : 126;
      const chartX = margin + labelW + 10;
      const chartW = WIDTH - margin - chartX;
      const colW = chartW / axes.length;
      const headH = Math.ceil(ctx.body * 1.9);
      markup += surface(ctx, chartX, y, chartW, headH, { fill: p.primary, stroke: p.primary, radius: 4 });
      axes.forEach((lbl, idx) => {
        const ax = chartX + idx * colW;
        if (idx) markup += line(ax, y, ax, y + headH, p.secondary, ctx.stroke);
        const f = field(ctx, lbl, 'timeline.axisLabels.' + idx, ctx.board.id, 'timeline', colW - 8, {
          heading: true, align: 'center', color: p.paper
        });
        markup += f.draw(ax + 4, y + (headH - f.height) / 2);
      });
      y += headH + 8;
      const rows = timeline.tracks.length
        ? timeline.tracks.map((tr, tIdx) => ({ track: tr, tIdx, items: events.map((ev, eIdx) => ({ ev, eIdx })).filter(x => x.ev.trackId === tr.id) }))
        : events.map((ev, eIdx) => ({ track: { id: ev.id, name: ev.period || ev.code, tone: 'blue' }, tIdx: -1, items: [{ ev, eIdx }] }));
      const rowTop = y;
      rows.forEach(({ track, tIdx, items: rowItems }) => {
        const inset = ctx.cardInset(labelW, 10);
        const trLabel = field(ctx, track.name, tIdx >= 0 ? 'timeline.tracks.' + tIdx + '.name' : null, track.id, 'timeline', inset.width, {
          heading: true, color: p.primary
        });
        const barCards = rowItems.map(({ ev, eIdx }) => {
          const barW = Math.max(88, chartW * bound(ev.span, 15, 100) / 100);
          const barX = chartX + Math.min(chartW - barW, chartW * bound(ev.start, 0, 95) / 100);
          const bInset = ctx.cardInset(barW, 10);
          const text = fieldGetter(ctx, ev, 'timeline.events.' + eIdx, 'timeline', bInset.width);
          const dark = ev.status === 'highlight';
          const c = card(ctx, barW, compose([
            text('title', { heading: true, color: dark ? p.paper : p.primary }),
            text('desc', subStyle(ctx, { color: dark ? p.paper : p.muted }))
          ], 2), ev, { inset: bInset, fill: dark ? p.primary : p.tint, stroke: p.primary });
          return { barX, barW, c, ev };
        });
        const rowH = Math.max(trLabel.height + inset.y * 2, ...barCards.map(b => b.c.height + 8), 46);
        markup += surface(ctx, margin, y, labelW, rowH, { fill: p.tint, stroke: p.border, radius: 5 });
        markup += trLabel.draw(margin + inset.x, y + (rowH - trLabel.height) / 2);
        markup += surface(ctx, chartX, y, chartW, rowH, { fill: p.paper, stroke: p.border, radius: 5 });
        axes.slice(1).forEach((_, idx) => {
          const gx = chartX + (idx + 1) * colW;
          markup += strokePath('M' + round(gx) + ',' + round(y) + 'V' + round(y + rowH), p.border, '4 4', ctx.stroke);
        });
        barCards.forEach(({ barX, barW, c, ev }) => {
          markup += c.draw(barX, y + (rowH - c.height) / 2);
          if (ev.milestone) {
            const mx = Math.min(chartX + chartW - 8, barX + barW - 2);
            const my = y + rowH / 2;
            markup += tag('path', {
              d: 'M' + round(mx) + ',' + round(my - 6) + ' L' + round(mx + 6) + ',' + round(my) +
                ' L' + round(mx) + ',' + round(my + 6) + ' L' + round(mx - 6) + ',' + round(my) + ' Z',
              fill: p.accent, stroke: p.paper, 'stroke-width': ctx.stroke
            });
          }
        });
        y += rowH + 8;
      });
      return { markup, y: rows.length ? y - 8 : rowTop };
    }

    if (timeline.mode === 'staircase') {
      const count = Math.max(1, events.length);
      const stepShift = count > 1 ? Math.min(36, Math.floor((inner * .24) / (count - 1))) : 0;
      const boxes = [];
      events.forEach((ev, idx) => {
        const x = margin + idx * stepShift;
        const w = inner - idx * stepShift;
        const inset = ctx.cardInset(w);
        const text = fieldGetter(ctx, ev, 'timeline.events.' + idx, 'timeline', inset.width);
        const dark = idx === count - 1 || ev.status === 'highlight';
        const c = card(ctx, w, compose([
          field(ctx, [ev.code, ev.period].filter(Boolean).join(' · '), 'timeline.events.' + idx + '.period', ev.id, 'timeline', inset.width, {
            weight: 750, color: dark ? p.paper : p.accent
          }),
          text('title', { ...headingStyle, color: dark ? p.paper : p.primary }),
          text('desc', subStyle(ctx, { color: dark ? p.paper : p.muted }))
        ], 3), ev, { inset, fill: dark ? p.primary : idx % 2 ? p.tint : p.paper, stroke: p.primary });
        boxes.push(geometry(x, y, w, c.height));
        markup += c.draw(x, y);
        y += c.height + 22;
      });
      for (let i = 1; i < boxes.length; i++) {
        const a = boxes[i - 1], b = boxes[i];
        const midX = b.x + 26;
        markup += connector(ctx, [[midX, a.y + a.height + 1], [midX, b.y - 2]], p.accent);
      }
      return { markup, y: boxes.length ? y - 22 : y };
    }

    if (timeline.mode === 'tracks' && timeline.tracks.length) {
      const stages = timeline.axisLabels.length ? timeline.axisLabels : ['1단계', '2단계', '3단계'];
      const labelW = ctx.compact ? 94 : 104;
      const bodyX = margin + labelW + 10;
      const bodyW = WIDTH - margin - bodyX;
      const colGap = 14;
      const colW = (bodyW - colGap * (stages.length - 1)) / stages.length;
      const headH = Math.ceil(ctx.body * 1.9);
      stages.forEach((st, idx) => {
        const sx = bodyX + idx * (colW + colGap);
        markup += surface(ctx, sx, y, colW, headH, { fill: p.primary, stroke: p.primary, radius: 5 });
        const f = field(ctx, st, 'timeline.axisLabels.' + idx, ctx.board.id, 'timeline', colW - 10, {
          heading: true, align: 'center', color: p.paper
        });
        markup += f.draw(sx + 5, y + (headH - f.height) / 2);
      });
      y += headH + 10;
      timeline.tracks.forEach((tr, tIdx) => {
        const tc = toneColors(ctx, tr.tone, 'normal');
        const trEvents = events.map((ev, eIdx) => ({ ev, eIdx })).filter(x => x.ev.trackId === tr.id);
        const cells = stages.map((_, sIdx) => {
          const matched = trEvents[sIdx];
          if (!matched) return null;
          const { ev, eIdx } = matched;
          const inset = ctx.cardInset(colW, 10);
          const text = fieldGetter(ctx, ev, 'timeline.events.' + eIdx, 'timeline', inset.width);
          return card(ctx, colW, compose([
            text('code', { weight: 750, color: p.accent, optional: true }),
            text('title', { heading: true, color: p.primary }),
            text('desc', subStyle(ctx))
          ], 2), ev, { inset });
        });
        const lInset = ctx.cardInset(labelW, 10);
        const lText = field(ctx, tr.name, 'timeline.tracks.' + tIdx + '.name', tr.id, 'timeline', lInset.width, {
          heading: true, align: 'center', color: tc.ink
        });
        const rowH = Math.max(lText.height + lInset.y * 2, ...cells.filter(Boolean).map(c => c.height), 48);
        markup += surface(ctx, margin, y, labelW, rowH, { fill: tc.fill, stroke: tc.stroke, radius: 6 });
        markup += lText.draw(margin + lInset.x, y + (rowH - lText.height) / 2);
        const cellBoxes = [];
        cells.forEach((c, cIdx) => {
          const cx = bodyX + cIdx * (colW + colGap);
          if (c) {
            markup += c.draw(cx, y, rowH);
            cellBoxes.push(geometry(cx, y, colW, rowH));
          }
        });
        for (let i = 1; i < cellBoxes.length; i++) {
          const a = cellBoxes[i - 1], b = cellBoxes[i];
          const mid = y + rowH / 2;
          markup += connector(ctx, [[a.x + a.width + 1, mid], [b.x - 2, mid]], p.primary);
        }
        y += rowH + 12;
      });
      return { markup, y: y - 12 };
    }

    // Default: milestone timeline
    const cols = ctx.compact ? 2 : Math.min(4, Math.max(2, events.length));
    const colGap = ctx.compact ? 22 : 20;
    const spineY = y + 12;
    markup += connector(ctx, [[margin, spineY], [WIDTH - margin, spineY]], p.primary);
    const cardTop = spineY + 22;
    const grid = drawGrid(events, cols, margin, cardTop, inner, colGap, (ev, idx, width) => {
      const inset = ctx.cardInset(width, 12);
      const text = fieldGetter(ctx, ev, 'timeline.events.' + idx, 'timeline', inset.width);
      return card(ctx, width, compose([
        text('period', { weight: 750, color: p.accent }),
        text('title', { ...headingStyle, color: p.primary }),
        text('desc', subStyle(ctx))
      ], 3), ev, { inset, icon: ev.icon });
    }, 28);
    grid.boxes.forEach((box, idx) => {
      if (idx < cols) {
        const cx = box.x + box.width / 2;
        markup += line(cx, spineY, cx, box.y, p.primary, ctx.stroke);
        markup += tag('circle', { cx: round(cx), cy: round(spineY), r: 6, fill: events[idx].status === 'highlight' ? p.accent : p.primary, stroke: p.paper, 'stroke-width': Math.max(2, ctx.stroke) });
      }
    });
    return { markup: markup + grid.markup, y: grid.y };
  }

  function swimlaneEngine(ctx, y) {
    const { swimlane } = ctx.board;
    const { palette: p, margin, inner, space } = ctx;
    const lanes = swimlane.lanes || [];
    const stages = swimlane.stages.length ? swimlane.stages : ['1단계', '2단계', '3단계'];
    const steps = swimlane.steps || [];
    const handoffs = swimlane.handoffs || [];
    let markup = '';

    if (swimlane.orientation === 'raci') {
      const labelW = ctx.compact ? 120 : 138;
      const gridX = margin + labelW;
      const gridW = inner - labelW;
      const colW = gridW / stages.length;
      const headH = Math.ceil(ctx.body * 1.9);
      markup += surface(ctx, margin, y, labelW, headH, { fill: p.secondary, stroke: p.primary, radius: 0 });
      const corner = field(ctx, '업무 \\ 주체', null, ctx.board.id, 'swimlane', labelW - 12, { heading: true, align: 'center', color: p.paper });
      markup += corner.draw(margin + 6, y + (headH - corner.height) / 2);
      stages.forEach((st, idx) => {
        const sx = gridX + idx * colW;
        markup += surface(ctx, sx, y, colW, headH, { fill: p.primary, stroke: p.secondary, radius: 0 });
        const f = field(ctx, st, 'swimlane.stages.' + idx, ctx.board.id, 'swimlane', colW - 8, { heading: true, align: 'center', color: p.paper });
        markup += f.draw(sx + 4, y + (headH - f.height) / 2);
      });
      y += headH;
      lanes.forEach((lane, lIdx) => {
        const lInset = ctx.cardInset(labelW, 10);
        const lTxt = field(ctx, lane.title, 'swimlane.lanes.' + lIdx + '.title', lane.id, 'swimlane', lInset.width, { heading: true, color: p.primary });
        const rowH = Math.max(lTxt.height + lInset.y * 2, Math.ceil(ctx.body * 2.3));
        markup += surface(ctx, margin, y, labelW, rowH, { fill: p.tint, stroke: p.border, radius: 0 });
        markup += lTxt.draw(margin + lInset.x, y + (rowH - lTxt.height) / 2);
        stages.forEach((_, sIdx) => {
          const sx = gridX + sIdx * colW;
          const stIdx = steps.findIndex(st => st.laneId === lane.id && st.stage === sIdx);
          const st = stIdx >= 0 ? steps[stIdx] : null;
          const code = (st?.raci || '').toUpperCase();
          const fill = code === 'R' ? p.primary : code === 'A' ? p.tint : code === 'C' ? (ctx.board.palette === 'mono' ? p.tint : ctx.color('#e3f4ef')) : p.paper;
          const ink = code === 'R' ? p.paper : code === 'A' ? p.primary : code === 'C' ? p.accent : p.muted;
          const dash = code === 'I' ? '4 3' : undefined;
          markup += surface(ctx, sx, y, colW, rowH, { fill, stroke: code === 'A' ? p.primary : p.border, strokeDash: dash, radius: 0 });
          if (st) {
            const cellTxt = field(ctx, code ? code + (st.title ? ' · ' + st.title : '') : st.title, 'swimlane.steps.' + stIdx + '.title', st.id, 'swimlane', colW - 8, {
              heading: code === 'R' || code === 'A', align: 'center', color: ink
            });
            markup += cellTxt.draw(sx + 4, y + (rowH - cellTxt.height) / 2);
          }
        });
        y += rowH;
      });
      return { markup, y };
    }

    const stepBoxes = new Map();
    if (swimlane.orientation === 'vertical') {
      const colGap = 18;
      const laneW = (inner - colGap * Math.max(0, lanes.length - 1)) / Math.max(1, lanes.length);
      const headH = Math.ceil(ctx.body * 2.4);
      lanes.forEach((lane, lIdx) => {
        const lx = margin + lIdx * (laneW + colGap);
        const tc = toneColors(ctx, lane.tone, 'normal');
        const inset = ctx.cardInset(laneW, 10);
        const text = fieldGetter(ctx, lane, 'swimlane.lanes.' + lIdx, 'swimlane', inset.width);
        const content = compose([text('title', { heading: true, align: 'center', color: tc.ink }), text('role', { align: 'center', color: tc.bodyInk, optional: true })], 2);
        const h = Math.max(headH, content.height + inset.y * 2);
        markup += surface(ctx, lx, y, laneW, h, { fill: tc.fill, stroke: tc.stroke, radius: 6 });
        markup += content.draw(lx + inset.x, y + (h - content.height) / 2);
      });
      y += headH + 14;
      const maxStages = Math.max(stages.length, ...steps.map(s => s.stage + 1), 1);
      for (let s = 0; s < maxStages; s++) {
        const rowCards = lanes.map((lane, lIdx) => {
          const stIdx = steps.findIndex(st => st.laneId === lane.id && st.stage === s);
          if (stIdx < 0) return null;
          const st = steps[stIdx];
          const inset = ctx.cardInset(laneW, 10);
          const text = fieldGetter(ctx, st, 'swimlane.steps.' + stIdx, 'swimlane', inset.width);
          return {
            lIdx, st,
            c: card(ctx, laneW, compose([
              text('code', { weight: 750, color: p.accent, optional: true }),
              text('title', { heading: true, color: p.primary }),
              text('desc', subStyle(ctx))
            ], 2), st, { inset, icon: st.icon })
          };
        });
        const rowH = Math.max(...rowCards.filter(Boolean).map(r => r.c.height), 48);
        rowCards.forEach(entry => {
          if (!entry) return;
          const lx = margin + entry.lIdx * (laneW + colGap);
          markup += entry.c.draw(lx, y, rowH);
          stepBoxes.set(entry.st.id, geometry(lx, y, laneW, rowH));
        });
        y += rowH + 24;
      }
      y -= 24;
    } else {
      const labelW = ctx.compact ? 88 : 98;
      const gridX = margin + labelW + 10;
      const gridW = WIDTH - margin - gridX;
      const colGap = 14;
      const colW = (gridW - colGap * Math.max(0, stages.length - 1)) / Math.max(1, stages.length);
      const headH = Math.ceil(ctx.body * 1.9);
      stages.forEach((st, idx) => {
        const sx = gridX + idx * (colW + colGap);
        markup += surface(ctx, sx, y, colW, headH, { fill: p.primary, stroke: p.primary, radius: 5 });
        const f = field(ctx, st, 'swimlane.stages.' + idx, ctx.board.id, 'swimlane', colW - 8, { heading: true, align: 'center', color: p.paper });
        markup += f.draw(sx + 4, y + (headH - f.height) / 2);
      });
      y += headH + 10;
      lanes.forEach((lane, lIdx) => {
        const tc = toneColors(ctx, lane.tone, 'normal');
        const laneSteps = steps.map((st, stIdx) => ({ st, stIdx })).filter(x => x.st.laneId === lane.id);
        const cards = laneSteps.map(({ st, stIdx }) => {
          const sIdx = bound(st.stage, 0, Math.max(0, stages.length - 1));
          const inset = ctx.cardInset(colW, 10);
          const text = fieldGetter(ctx, st, 'swimlane.steps.' + stIdx, 'swimlane', inset.width);
          return {
            st, sIdx,
            c: card(ctx, colW, compose([
              text('code', { weight: 750, color: p.accent, optional: true }),
              text('title', { heading: true, color: p.primary }),
              text('desc', subStyle(ctx)),
              text('badge', { weight: 700, color: p.accent, optional: true })
            ], 2), st, { inset, icon: st.icon })
          };
        });
        const lInset = ctx.cardInset(labelW, 8);
        const lText = fieldGetter(ctx, lane, 'swimlane.lanes.' + lIdx, 'swimlane', lInset.width);
        const lComp = compose([lText('title', { heading: true, align: 'center', color: tc.ink }), lText('role', { align: 'center', color: tc.bodyInk, optional: true })], 2);
        const rowH = Math.max(lComp.height + lInset.y * 2, ...cards.map(c => c.c.height + 16), 54);
        markup += surface(ctx, margin, y, inner, rowH, { fill: lIdx % 2 ? p.paper : p.tint, stroke: p.border, radius: 6 });
        markup += surface(ctx, margin, y, labelW, rowH, { fill: tc.fill, stroke: tc.stroke, radius: 6 });
        markup += lComp.draw(margin + lInset.x, y + (rowH - lComp.height) / 2);
        cards.forEach(({ st, sIdx, c }) => {
          const cx = gridX + sIdx * (colW + colGap);
          const cy = y + (rowH - c.height) / 2;
          markup += c.draw(cx, cy);
          stepBoxes.set(st.id, geometry(cx, cy, colW, c.height));
        });
        y += rowH + 14;
      });
      if (lanes.length) y -= 14;
    }

    for (const h of handoffs) {
      const from = stepBoxes.get(h.from);
      const to = stepBoxes.get(h.to);
      if (!from || !to) continue;
      const sameRow = Math.abs(from.y - to.y) < 10;
      const start = sameRow ? port(from, 'e') : port(from, from.y < to.y ? 's' : 'n');
      const end = sameRow ? port(to, 'w') : port(to, from.y < to.y ? 'n' : 's');
      const midY = (start[1] + end[1]) / 2;
      const pts = sameRow ? [start, end] : [start, [start[0], midY], [end[0], midY], end];
      markup += connector(ctx, pts, h.dash === 'dash' ? p.accent : p.primary, h.dash);
    }
    return { markup, y };
  }

  function layersEngine(ctx, y) {
    const { layers } = ctx.board;
    const { palette: p, margin, inner, space } = ctx;
    const hasSide = Boolean(layers.sideLabel?.trim());
    const sideW = hasSide ? 44 : 0;
    const mainW = inner - (hasSide ? sideW + 10 : 0);
    const startY = y;
    let markup = '';

    if (layers.roof?.label || layers.roof?.sub) {
      const rInset = ctx.cardInset(mainW);
      const rTitle = field(ctx, layers.roof.label, 'layers.roof.label', ctx.board.id, 'layers', rInset.width, {
        ...headingStyle, align: 'center', color: p.paper
      });
      const rSub = field(ctx, layers.roof.sub, 'layers.roof.sub', ctx.board.id, 'layers', rInset.width, {
        align: 'center', color: p.paper, optional: true
      });
      const rContent = compose([rTitle, rSub], 3);
      const roofH = rContent.height + rInset.y * 2 + (layers.mode === 'house' ? 14 : 0);
      if (layers.mode === 'house') {
        const apex = 18;
        const d = 'M' + round(margin) + ',' + round(y + apex) +
          ' L' + round(margin + mainW / 2) + ',' + round(y) +
          ' L' + round(margin + mainW) + ',' + round(y + apex) +
          ' V' + round(y + roofH) + ' H' + round(margin) + ' Z';
        markup += tag('path', { d, fill: p.primary, stroke: p.primary, 'stroke-width': ctx.stroke });
        markup += rContent.draw(margin + rInset.x, y + apex + (roofH - apex - rContent.height) / 2);
      } else {
        markup += surface(ctx, margin, y, mainW, roofH, { fill: p.primary, stroke: p.primary, radius: 7 });
        markup += rContent.draw(margin + rInset.x, y + (roofH - rContent.height) / 2);
      }
      y += roofH + (layers.mode === 'governance' ? 24 : space(12));
    }

    if (layers.mode === 'house' && layers.pillars.length) {
      const cols = ctx.compact && layers.pillars.length > 2 ? 2 : Math.min(4, layers.pillars.length);
      const grid = drawGrid(layers.pillars, cols, margin, y, mainW, space(12), (item, idx, w) => {
        const inset = ctx.cardInset(w, 12);
        const tc = toneColors(ctx, item.tone, item.status);
        const text = fieldGetter(ctx, item, 'layers.pillars.' + idx, 'layers', inset.width);
        return card(ctx, w, compose([
          text('code', { weight: 750, color: tc.ink, optional: true }),
          text('title', { heading: true, color: tc.ink }),
          text('items', { color: tc.bodyInk })
        ], 3), item, { inset, fill: tc.fill, stroke: tc.stroke, icon: item.icon });
      });
      markup += grid.markup;
      y = grid.y + (layers.tiers.length ? space(12) : 0);
    }

    const tierBoxes = [];
    layers.tiers.forEach((tier, idx) => {
      const tc = toneColors(ctx, tier.tone, tier.status);
      const codeW = tier.code ? 68 : 0;
      const bodyX = margin + codeW + (codeW ? 10 : 0);
      const bodyW = mainW - codeW - (codeW ? 10 : 0);
      const inset = ctx.cardInset(bodyW, 12);
      const text = fieldGetter(ctx, tier, 'layers.tiers.' + idx, 'layers', inset.width);
      const head = compose([
        text('title', { heading: true, color: tc.ink }),
        text('sub', { color: tc.bodyInk, optional: true })
      ], 2);
      const chips = tier.items.length
        ? text('items', { color: tc.bodyInk, optional: true })
        : { height: 0, draw: () => '' };
      const content = compose([head, chips], 4);
      const rowH = Math.max(content.height + inset.y * 2, 46);
      markup += surface(ctx, margin, y, mainW, rowH, { fill: tc.fill, stroke: tc.stroke, radius: 7 });
      if (codeW) {
        const cInset = ctx.cardInset(codeW, 8);
        const cText = field(ctx, tier.code, 'layers.tiers.' + idx + '.code', tier.id, 'layers', cInset.width, {
          heading: true, align: 'center', color: tc.dark ? p.primary : p.paper
        });
        markup += surface(ctx, margin + 6, y + 6, codeW - 6, rowH - 12, {
          fill: tc.dark ? p.paper : p.primary, stroke: 'none', radius: 5
        });
        markup += cText.draw(margin + 6 + cInset.x, y + (rowH - cText.height) / 2);
      }
      markup += content.draw(bodyX + inset.x, y + (rowH - content.height) / 2);
      tierBoxes.push(geometry(margin, y, mainW, rowH));
      y += rowH + (layers.mode === 'governance' ? 24 : space(10));
    });
    if (layers.tiers.length) y -= (layers.mode === 'governance' ? 24 : space(10));

    if (layers.mode === 'governance' && tierBoxes.length) {
      const midX = margin + mainW / 2;
      if (layers.roof?.label || layers.roof?.sub) {
        markup += connector(ctx, [[midX, tierBoxes[0].y - 22], [midX, tierBoxes[0].y - 2]], p.primary, 'solid', 'both');
      }
      for (let i = 1; i < tierBoxes.length; i++) {
        const a = tierBoxes[i - 1], b = tierBoxes[i];
        markup += connector(ctx, [[midX, a.y + a.height + 2], [midX, b.y - 2]], p.primary, 'solid', 'both');
      }
    }

    if (hasSide) {
      const sideX = margin + mainW + 10;
      const sideH = Math.max(80, y - startY);
      markup += surface(ctx, sideX, startY, sideW, sideH, { fill: p.tint, stroke: p.accent, strokeDash: '5 3', radius: 6 });
      const chars = layers.sideLabel.trim().split('').join('\n');
      const sField = field(ctx, chars, 'layers.sideLabel', ctx.board.id, 'layers', sideW - 8, {
        weight: 700, align: 'center', color: p.accent
      });
      markup += sField.draw(sideX + 4, startY + Math.max(8, (sideH - sField.height) / 2));
    }

    return { markup, y };
  }

  const sceneShapes = {
    blue: p => ({ ink: p.primary, fill: p.tint, dark: p.primary }),
    teal: p => ({ ink: p.accent, fill: '#eaf5f2', dark: p.accent }),
    navy: p => ({ ink: p.secondary, fill: '#e9eff6', dark: p.secondary }),
    light: p => ({ ink: p.muted, fill: '#f4f6fa', dark: p.muted }),
    amber: p => ({ ink: p.checkInk, fill: p.checkBg, dark: p.checkInk }),
    ink: p => ({ ink: p.ink, fill: '#edf0f4', dark: p.ink })
  };

  function sceneSwatch(ctx, tone) {
    const get = Object.hasOwn(sceneShapes, tone) ? sceneShapes[tone] : sceneShapes.blue;
    const color = ctx.board.palette === 'mono' ? grayscale : ctx.color;
    return Object.fromEntries(Object.entries(get(ctx.palette)).map(([key, value]) => [key, color(value)]));
  }

  const sceneColor = (ctx, color) => ctx.board.palette === 'mono' ? grayscale(color) : ctx.color(color);
  const sceneSelected = (ctx, path) => ctx.editing && (ctx.selectedPath === path || ctx.selectedPath?.startsWith(path + '.'));

  function sceneNodeMarkup(ctx, node, path, markup, isFrame = false, inLayerGroup = false) {
    const { x, y, w, h } = node;
    const selection = sceneSelected(ctx, path) ? rect(x - 2, y - 2, w + 4, h + 4, {
      rx: ctx.radius(7), fill: 'none', stroke: ctx.palette.accent, 'stroke-width': 2.7, 'stroke-dasharray': '7 3', 'pointer-events': 'none'
    }) : '';
    const attrs = {
      'data-scene-node': ctx.editing ? node.id : undefined,
      'data-path': ctx.editing ? path : undefined,
      'data-scene-frame': ctx.editing && isFrame ? 'true' : undefined,
      'data-dp-role': node.role || undefined,
      'data-dp-group': !inLayerGroup && node.groupId ? node.groupId : (ctx.editing && node.groupId ? node.groupId : undefined),
      'data-dp-locked': node.locked ? 'true' : undefined,
      display: node.hidden ? 'none' : undefined
    };
    return tag('g', attrs, markup + selection);
  }

  const freesentationNames = {
    400: 'Freesentation 4 Regular', 500: 'Freesentation 5 Medium', 600: 'Freesentation 6 SemiBold',
    700: 'Freesentation 7 Bold', 800: 'Freesentation 8 ExtraBold'
  };

  function graphicFont(ctx, weight, role = '') {
    if (ctx.board.face === 'paperlogy-freesentation' || ctx.board.face === 'paperlogy') {
      const isTitle = ctx.board.face === 'paperlogy' || role === 'header' || role === 'badge' || role === 'metric' || Number(weight) >= 700;
      const snapped = Core.snapEditorialWeight ? Core.snapEditorialWeight(weight) : weight;
      ctx.editorialWeights.add(snapped);
      const runtime = isTitle
        ? "'Paperlogy', '페이퍼로지', 'Freesentation', '프리젠테이션', \"diff.plate Freesentation\", sans-serif"
        : "'Freesentation', '프리젠테이션', \"diff.plate Freesentation\", sans-serif";
      const exported = isTitle ? ctx.face.titleStack : ctx.face.bodyStack;
      return { family: ctx.forExport ? exported : runtime, measureFamily: runtime };
    }
    if (ctx.board.face !== 'freesentation' && ctx.board.face !== 'reportPair') {
      return { family: ctx.face.titleStack, measureFamily: ctx.face.titleStack };
    }
    const snapped = Core.snapEditorialWeight ? Core.snapEditorialWeight(weight) : weight;
    ctx.editorialWeights.add(snapped);
    const fam = Core.editorialFontFamily?.(snapped) || '"' + (freesentationNames[snapped] || freesentationNames[400]) + '", ' + ctx.face.titleStack;
    return { family: fam, measureFamily: fam };
  }

  function wrapGraphicText(text, width, measure) {
    return text.split(/\r\n?|\n/).flatMap(paragraph => {
      const lines = [];
      let start = 0;
      let end = 0;
      for (const word of paragraph.matchAll(/[^ \t]+/gu)) {
        const nextEnd = word.index + word[0].length;
        if (end > start && measure(paragraph.slice(start, nextEnd)) > width) {
          lines.push(paragraph.slice(start, end));
          start = word.index;
        }
        end = nextEnd;
      }
      lines.push(paragraph.slice(start));
      return lines;
    });
  }

  function graphicText(ctx, node, graphic, path, paint) {
    const { x, y, w, h, align = 'left', titleSize: size = 18 } = node;
    const { fontWeight: weight, baseline, lineHeight } = graphic;
    const original = node.title || '';
    const title = ctx.checks ? original : original.replaceAll(MARK, '');
    const visible = Boolean(title.trim());
    const fontInfo = visible ? graphicFont(ctx, weight, node.role || '') : { family: ctx.face.titleStack, measureFamily: ctx.face.titleStack };
    const family = fontInfo.family;
    const measureFamily = fontInfo.measureFamily;
    const measure = textMeasure(size, measureFamily, weight, measureFamily);
    const baseLines = visible ? wrapGraphicText(title, w, measure) : [];
    let ragResult = null;
    const useRagEngine = visible && (ctx.ragMode !== 'off' || Boolean(ctx.ragAudit)) && typeof Core.computeGoodRagLines === 'function';
    if (useRagEngine) {
      const isHeading = node.role === 'header' || (size >= 20 && (weight || 400) >= 700);
      const role = node.role || (isHeading ? 'header' : 'body');
      const evalMode = ctx.ragMode !== 'off' ? ctx.ragMode : (ctx.ragAuditMode || 'natural');
      ragResult = Core.computeGoodRagLines(title, {
        maxWidth: w,
        fontSize: size,
        fontFamily: family,
        fontWeight: weight,
        mode: evalMode,
        align,
        role,
        isHeading,
        mm: ctx.board.mm,
        viewWidth: WIDTH,
        measure,
        maxLines: baseLines.length
      });
      recordRagAudit(ctx, { path: path + '.title', id: node.id, text: title, width: w, fontSize: size, role }, ragResult);
    }
    const ragApplied = ctx.ragMode !== 'off' && Boolean(ragResult?.applied);
    const lines = ragApplied ? ragResult.lines : baseLines.map(value => ({ text: value, trackingEm: 0, wordSpacingPx: 0, width: null }));
    const offset = align === 'center' ? w / 2 : align === 'right' ? w : 0;
    const anchor = align === 'center' ? 'middle' : align === 'right' ? 'end' : 'start';
    let requiredWidth = 0;
    let top = Infinity;
    let bottom = -Infinity;
    if (measuringCanvas && visible) measuringCanvas.font = weight + ' ' + size + 'px ' + measureFamily;
    let text = '';
    if (ragApplied) {
      const nonEmpty = [];
      lines.forEach((entry, index) => {
        const value = entry.text;
        const pitch = baseline + index * lineHeight;
        const metrics = value && measuringCanvas ? measuringCanvas.measureText(value) : null;
        const ascent = value ? (metrics?.actualBoundingBoxAscent ?? size * .9) : 0;
        const descent = value ? (metrics?.actualBoundingBoxDescent ?? size * .22) : 0;
        requiredWidth = Math.max(requiredWidth, entry.width ?? metrics?.width ?? measure(value));
        top = Math.min(top, pitch - ascent);
        bottom = Math.max(bottom, pitch + descent);
        if (value) nonEmpty.push({ ...entry, index });
      });
      if (nonEmpty.length) {
        const tx = round(x + offset);
        const firstY = round(y + baseline + nonEmpty[0].index * lineHeight);
        let prevIdx = nonEmpty[0].index;
        const spans = nonEmpty.map((entry, pos) => {
          const dy = pos === 0 ? 0 : round((entry.index - prevIdx) * lineHeight);
          prevIdx = entry.index;
          const fragments = ctx.checks ? entry.text.split(MARK) : [entry.text];
          const mark = tag('tspan', { class: 'check-overlay' }, escape(MARK));
          return tag('tspan', {
            x: tx,
            dy,
            'letter-spacing': entry.trackingEm ? entry.trackingEm + 'em' : undefined,
            'word-spacing': entry.wordSpacingPx ? entry.wordSpacingPx + 'px' : undefined
          }, fragments.map(escape).join(mark));
        }).join('');
        text = tag('text', {
          x: tx, y: firstY, 'text-anchor': anchor,
          'font-size': round(size), 'font-family': family, 'font-weight': weight,
          ...paint, 'paint-order': 'stroke', 'xml:space': 'preserve', style: 'white-space: pre',
          'pointer-events': ctx.editing ? 'all' : undefined,
          'data-good-rag': ctx.ragMode
        }, spans);
      }
    } else {
      text = lines.map((entry, index) => {
        const value = entry.text;
        const pitch = baseline + index * lineHeight;
        const metrics = value && measuringCanvas ? measuringCanvas.measureText(value) : null;
        const ascent = value ? (metrics?.actualBoundingBoxAscent ?? size * .9) : 0;
        const descent = value ? (metrics?.actualBoundingBoxDescent ?? size * .22) : 0;
        requiredWidth = Math.max(requiredWidth, metrics?.width ?? measure(value));
        top = Math.min(top, pitch - ascent);
        bottom = Math.max(bottom, pitch + descent);
        if (!value) return '';
        const fragments = ctx.checks ? value.split(MARK) : [value];
        const mark = tag('tspan', { class: 'check-overlay' }, escape(MARK));
        return tag('text', {
          x: round(x + offset), y: round(y + pitch), 'text-anchor': anchor,
          'font-size': round(size), 'font-family': family, 'font-weight': weight,
          ...paint, 'paint-order': 'stroke', 'xml:space': 'preserve', style: 'white-space: pre',
          'pointer-events': ctx.editing ? 'all' : undefined
        }, fragments.map(escape).join(mark));
      }).join('');
    }
    const hit = ctx.editing ? {
      'data-hit': '1', 'data-path': path + '.title', 'data-field-path': path + '.title', 'data-edit-mode': 'lines',
      'data-item-id': node.id, 'data-item-kind': 'scene'
    } : {};
    const emptyBox = ctx.editing && !visible ? rect(x, y, w, h, { fill: 'transparent', 'pointer-events': 'all' }) : '';
    return {
      markup: text || emptyBox ? tag('g', hit, text + emptyBox) : '',
      requiredHeight: visible ? bottom : 0, titleHeight: visible ? bottom - top : 0,
      requiredWidth, textTop: visible ? top : 0, lineCount: lines.length,
      widthOverflow: requiredWidth > w, heightOverflow: visible && (top < 0 || bottom > h)
    };
  }

  function graphicLine(ctx, node, graphic, paint) {
    const fromNormalized = ([u, v]) => [node.x + u * node.w, node.y + v * node.h];
    const start = fromNormalized(graphic.start);
    const end = fromNormalized(graphic.end);
    const [x1, y1] = start;
    const geometry = ([x2, y2]) => ({ x1: round(x1), y1: round(y1), x2: round(x2), y2: round(y2) });
    const { stroke, 'stroke-width': width } = paint;
    const head = Math.min(graphic.head, Math.hypot(end[0] - start[0], end[1] - start[1]));
    const shaft = tag('line', {
      ...geometry(triangleShaftEnd(end, start, head)), stroke, 'stroke-width': width,
      'stroke-dasharray': graphic.strokeDash || undefined
    });
    const arrow = arrowHead(start, end, stroke, head, true);
    if (!ctx.editing) return shaft + arrow;
    const hitWidth = Math.max(12, width ?? 0);
    const hit = x1 === end[0] && y1 === end[1]
      ? tag('circle', { cx: x1, cy: y1, r: hitWidth / 2, fill: 'transparent', 'pointer-events': 'all' })
      : tag('line', { ...geometry(end), stroke: 'transparent', 'stroke-width': hitWidth, 'pointer-events': 'stroke' });
    return shaft + hit + arrow;
  }

  function graphicShape(ctx, node, graphic, paint) {
    const { x, y, w, h } = node;
    const shapeName = graphic.kind === 'rect' ? 'rect' : 'ellipse';
    const attributes = shapeName === 'rect'
      ? { x: round(x), y: round(y), width: round(w), height: round(h), rx: round(Math.min(ctx.radius(graphic.radius), w / 2, h / 2)) }
      : { cx: round(x + w / 2), cy: round(y + h / 2), rx: round(w / 2), ry: round(h / 2) };
    const shape = tag(shapeName, { ...attributes, ...paint, 'stroke-dasharray': graphic.strokeDash || undefined });
    if (!ctx.editing || paint.fill !== 'none') return shape;
    const hit = tag(shapeName, {
      ...attributes, fill: 'none', stroke: 'transparent', 'stroke-width': 8, 'pointer-events': 'stroke'
    });
    return shape + hit;
  }

  function graphicRawSvg(ctx, node, graphic) {
    const { x, y, w, h } = node;
    const origW = graphic.origW > 0 ? graphic.origW : w;
    const origH = graphic.origH > 0 ? graphic.origH : h;
    const sx = round(w / origW);
    const sy = round(h / origH);
    let safe = typeof Core.sanitizeSvgFragment === 'function' ? Core.sanitizeSvgFragment(graphic.markup || '') : '';
    if (safe && ctx.cornerStyle === 'sharp') {
      safe = safe.replace(/<rect\b[^>]*>/gi, rectTag =>
        rectTag.replace(/\b(rx|ry)\s*=\s*(?:"[^"]*"|'[^']*')/gi, '$1="0"')
      );
    }
    const transform = Math.abs(sx - 1) < .001 && Math.abs(sy - 1) < .001
      ? 'translate(' + round(x) + ',' + round(y) + ')'
      : 'translate(' + round(x) + ',' + round(y) + ') scale(' + sx + ',' + sy + ')';
    const body = safe ? '<g transform="' + transform + '">' + safe + '</g>' : '';
    const hit = ctx.editing ? rect(x, y, w, h, { fill: 'transparent', 'pointer-events': 'all' }) : '';
    return body + hit;
  }

  function sceneGraphic(ctx, node, index, graphic) {
    const path = 'scene.nodes.' + index;
    const stroke = isHexColor(graphic.stroke) ? sceneColor(ctx, graphic.stroke) : 'none';
    const paint = {
      fill: isHexColor(graphic.fill) ? sceneColor(ctx, graphic.fill) : 'none', stroke,
      'stroke-width': stroke === 'none' ? undefined : graphic.strokeWidth
    };
    const { markup, ...textLayout } = graphic.kind === 'text' ? graphicText(ctx, node, graphic, path, paint) : {
      markup: graphic.kind === 'line' ? graphicLine(ctx, node, graphic, paint)
        : graphic.kind === 'rawSvg' ? graphicRawSvg(ctx, node, graphic)
        : graphicShape(ctx, node, graphic, paint)
    };
    const layout = {
      id: node.id, path, availableWidth: round(node.w), availableHeight: round(node.h),
      insetX: 0, insetY: 0, inlineInset: 0, titleWidth: round(node.w), bodyWidth: 0, bodyHeight: 0,
      leading: graphic.kind === 'text' ? graphic.lineHeight / (node.titleSize ?? 18) : 0,
      requiredHeight: 0, titleHeight: 0, widthOverflow: false, heightOverflow: false, ...textLayout
    };
    layout.overflow = layout.widthOverflow || layout.heightOverflow;
    return { markup: sceneNodeMarkup(ctx, node, path, markup), layout };
  }

  function drawSceneIcon(ctx, id, x, y, size, color) {
    const markup = Core.iconMarkup(id, round(x), round(y), round(size), color);
    if (markup) ctx.usedPacks?.add(id.split(':', 1)[0]);
    return markup;
  }

  function sceneField(ctx, value, path, id, width, style) {
    const endLeading = ctx.board.cardLeading === 'regular' ? undefined : 1.28;
    return field(ctx, value, path, id, 'scene', width, { ...style, endLeading, optional: true, constrainLines: true });
  }

  function sceneWatermark(ctx, node, x, y, w, h, color, icon, number) {
    const numberWidth = number ? w * (icon ? .43 : 1) : 0;
    const pictureSize = Math.min(h * .67, w * (number ? .33 : .40), 96);
    const picture = icon && pictureSize >= 1
      ? drawSceneIcon(ctx, node.icon, x + w - numberWidth - pictureSize, y + h - pictureSize, pictureSize, color)
      : '';
    const size = Math.min(93, h * .70, numberWidth / Math.max(1, widthOf(number, 1)));
    const numeral = size >= 1 ? tag('text', {
      x: round(x + w), y: round(y + h - size * .20),
      'font-size': round(size), 'font-family': ctx.face.titleStack, 'font-weight': 800,
      'text-anchor': 'end', fill: color
    }, escape(number)) : '';
    return picture || numeral ? tag('g', {
      opacity: node.style === 'band' ? .20 : .16, 'pointer-events': 'none', 'aria-hidden': 'true'
    }, picture + numeral) : '';
  }

  function sceneNode(ctx, node, index) {
    const graphic = Core.createGraphic(node.graphic?.kind);
    if (graphic) return sceneGraphic(ctx, node, index, { ...graphic, ...node.graphic });
    const { x, y, w, h, style = 'card', mark = 'inline', align = 'left' } = node;
    const p = ctx.palette;
    const colors = sceneSwatch(ctx, node.tone);
    const path = 'scene.nodes.' + index;
    const dark = style === 'band';
    const isPlain = style === 'plain';
    const isFrame = style === 'frame';
    const inset = ctx.cardInset(w);
    const insetX = isPlain ? 0 : inset.x;
    const insetY = isPlain ? 0 : Math.min(h / 4, Math.max(7, inset.y - 2));
    const availableWidth = w - insetX * 2;
    const availableHeight = h - insetY * 2;
    const number = (node.number || '').trim();
    const headingText = node.title || '';
    const bodyText = node.body || '';
    const numberLead = number && mark !== 'watermark' && !headingText.trimStart().startsWith(number);
    const titleValue = numberLead ? [number, headingText].filter(Boolean).join(' · ') : headingText;
    const hasTitle = Boolean((ctx.checks ? titleValue : titleValue.replaceAll(MARK, '')).trim());
    const hasBody = Boolean((ctx.checks ? bodyText : bodyText.replaceAll(MARK, '')).trim());
    const hasText = hasTitle || hasBody;
    const color = dark ? p.paper : colors.ink;
    const icon = typeof node.icon === 'string' && Boolean(Core.ICONS && Object.hasOwn(Core.ICONS, node.icon)) &&
      typeof Core.iconMarkup === 'function';
    const iconSize = icon && mark !== 'watermark' ? Math.min(22, availableHeight, availableWidth) : 0;
    const iconGap = 6;
    const inlineInset = iconSize && hasText && availableWidth - iconSize - iconGap >= Math.max(28, ctx.body * 1.5)
      ? iconSize + iconGap : 0;
    const titleInset = hasTitle ? inlineInset : 0;
    const bodyInset = hasTitle ? 0 : inlineInset;
    const titleWidth = availableWidth - titleInset;
    const bodyWidth = availableWidth - bodyInset;
    const title = sceneField(ctx, titleValue, path + '.title', node.id, titleWidth,
      { heading: true, size: node.titleSize ?? 18, color, align });
    const body = sceneField(ctx, bodyText, path + '.body', node.id, bodyWidth,
      { size: node.bodySize ?? 16, color: dark ? p.paper : p.ink, align });
    const titleHeight = hasTitle ? title.height : 0;
    const bodyHeight = hasBody ? body.height : 0;
    const gap = titleHeight && bodyHeight ? (style === 'metric' ? 2 : 3) : 0;
    const stackedIcon = iconSize && !inlineInset ? iconSize + (hasText ? 3 : 0) : 0;
    const titleRow = titleInset ? Math.max(titleHeight, iconSize) : titleHeight;
    const bodyRow = bodyInset ? Math.max(bodyHeight, iconSize) : bodyHeight;
    const requiredHeight = stackedIcon + titleRow + gap + bodyRow;
    const unusedHeight = availableHeight - requiredHeight;
    const heightOverflow = unusedHeight < -.01;
    const widthOverflow = Boolean((hasTitle && title.overflowX) || (hasBody && body.overflowX));
    const layout = {
      id: node.id, path, requiredHeight: round(requiredHeight), availableHeight: round(availableHeight),
      availableWidth: round(availableWidth), insetX: round(insetX), insetY: round(insetY), leading: ctx.leading,
      titleWidth: round(titleWidth), bodyWidth: round(bodyWidth),
      titleHeight: round(titleHeight), bodyHeight: round(bodyHeight), inlineInset: round(inlineInset),
      overflow: heightOverflow || widthOverflow, heightOverflow, widthOverflow
    };
    const selected = sceneSelected(ctx, path);
    const background = isPlain ? '' : rect(x, y, w, h, {
      rx: ctx.radius(isFrame || style === 'metric' ? 11 : 7),
      fill: dark ? colors.dark : style === 'outline' ? p.paper : colors.fill,
      stroke: dark ? colors.dark : isFrame ? p.border : colors.ink,
      'stroke-width': style === 'metric' ? 2.2 : 1.2
    });
    const rail = style === 'card' && w >= 12 && h > 14 ? rect(x + 2.7, y + 7, 2.5, h - 14, {
      rx: Math.min(ctx.radius(1.25), 1.25), fill: colors.ink, opacity: .7
    }) : '';
    const watermark = mark === 'watermark' || mark === 'both'
      ? sceneWatermark(ctx, node, x + insetX, y + insetY, availableWidth, availableHeight, color, icon, number)
      : '';

    const centerVertically = !isPlain && (dark || style === 'metric' || !hasBody);
    const innerX = x + insetX;
    const innerY = y + insetY + (centerVertically ? Math.max(0, unusedHeight / 2) : 0);
    const titleY = innerY + stackedIcon;
    const bodyY = titleY + titleRow + gap;
    const text = title.draw(innerX + titleInset, titleY + (titleRow - titleHeight) / 2) +
      body.draw(innerX + bodyInset, bodyY + (bodyRow - bodyHeight) / 2);
    const pin = iconSize ? drawSceneIcon(ctx, node.icon,
      inlineInset ? innerX : innerX + (availableWidth - iconSize) / 2,
      titleInset ? titleY + (titleRow - iconSize) / 2 : bodyInset ? bodyY + (bodyRow - iconSize) / 2 : innerY,
      iconSize, color) : '';
    const affordance = ctx.editing && (!isFrame || selected || !hasText)
      ? rect(x, y, w, h, { fill: 'transparent', 'pointer-events': isFrame ? 'stroke' : 'all', ...(isFrame ? { stroke: 'transparent', 'stroke-width': 7 } : {}) })
      : '';
    return {
      markup: sceneNodeMarkup(ctx, node, path, background + rail + watermark + affordance + text + pin, isFrame),
      layout
    };
  }

  function scenePort(node, port) {
    if (port === 'n') return [node.x + node.w / 2, node.y];
    if (port === 's') return [node.x + node.w / 2, node.y + node.h];
    if (port === 'w') return [node.x, node.y + node.h / 2];
    return [node.x + node.w, node.y + node.h / 2];
  }

  function facingScenePort(node, point) {
    const dx = point[0] - node.x - node.w / 2;
    const dy = point[1] - node.y - node.h / 2;
    return Math.abs(dx) * node.h >= Math.abs(dy) * node.w ? (dx < 0 ? 'w' : 'e') : (dy < 0 ? 'n' : 's');
  }

  function automaticSceneBends(start, end, fromPort, toPort, clearance = 12) {
    const from = PORTS[fromPort];
    const to = PORTS[toPort];
    if (Math.abs(start[0] - end[0]) < 1 && from[1] !== 0 && to[1] !== 0) return [];
    if (Math.abs(start[1] - end[1]) < 1 && from[0] !== 0 && to[0] !== 0) return [];
    if (from[0] && to[0] && from[0] !== to[0]) {
      const middle = (start[0] + end[0]) / 2;
      return [[middle, start[1]], [middle, end[1]]];
    }
    if (from[1] && to[1] && from[1] !== to[1]) {
      const middle = (start[1] + end[1]) / 2;
      return [[start[0], middle], [end[0], middle]];
    }
    if (from[0] !== 0 && to[0] !== 0) {
      const x = (from[0] < 0 ? Math.min(start[0], end[0]) : Math.max(start[0], end[0])) + from[0] * clearance;
      return [[x, start[1]], [x, end[1]]];
    }
    if (from[1] !== 0 && to[1] !== 0) {
      const y = (from[1] < 0 ? Math.min(start[1], end[1]) : Math.max(start[1], end[1])) + from[1] * clearance;
      return [[start[0], y], [end[0], y]];
    }
    return from[0] ? [[end[0], start[1]]] : [[start[0], end[1]]];
  }

  function resolveSceneTarget(scene, indexed, targetId) {
    const groupNodes = scene.nodes.filter(n => n.groupId === targetId);
    if (groupNodes.length) {
      const visible = groupNodes.filter(n => !n.hidden);
      const pool = visible.length ? visible : groupNodes;
      const cards = pool.filter(n => n.role === 'card');
      if (cards.length) {
        const card = cards.reduce((best, item) => (item.w * item.h > best.w * best.h ? item : best), cards[0]);
        return { x: card.x, y: card.y, w: card.w, h: card.h };
      }
      const minX = Math.min(...pool.map(n => n.x));
      const minY = Math.min(...pool.map(n => n.y));
      const maxX = Math.max(...pool.map(n => n.x + n.w));
      const maxY = Math.max(...pool.map(n => n.y + n.h));
      return { x: minX, y: minY, w: Math.max(1, maxX - minX), h: Math.max(1, maxY - minY) };
    }
    return indexed.get(targetId) || null;
  }

  function sceneEdge(ctx, scene, edge, indexed, index, preserveSpec = false) {
    const from = resolveSceneTarget(scene, indexed, edge.from);
    const to = resolveSceneTarget(scene, indexed, edge.to);
    if (!from || !to) return { wire: '', label: '', combined: '' };
    const via = edge.via || [];
    const center = node => [node.x + node.w / 2, node.y + node.h / 2];
    const out = Object.hasOwn(PORTS, edge.fromPort) ? edge.fromPort : facingScenePort(from, via[0] || center(to));
    const into = Object.hasOwn(PORTS, edge.toPort) ? edge.toPort : facingScenePort(to, via.at(-1) || center(from));
    const start = scenePort(from, out);
    const end = scenePort(to, into);
    const clearance = edge.kind === 'feedback' ? 28 : 12;
    const bends = via.length ? via : automaticSceneBends(start, end, out, into, clearance)
      .map(([x, y]) => [bound(x, 3, scene.width - 3), bound(y, 3, scene.height - 3)]);
    const points = [start, ...bends, end]
      .filter((point, i, all) => i === 0 || point.some((value, axis) => value !== all[i - 1][axis]));
    if (points.length < 2) return { wire: '', label: '', combined: '' };
    if (edge.gap) {
      const startNeighbor = points[1];
      const endNeighbor = points.at(-2);
      points[0] = toward(start, startNeighbor, edge.gap, .45);
      points[points.length - 1] = toward(end, endNeighbor, edge.gap, .45);
    }

    const ink = isHexColor(edge.color) ? sceneColor(ctx, edge.color) : sceneSwatch(ctx, edge.tone || 'navy').ink;
    const style = edge.style || 'solid';
    const path = 'scene.edges.' + index;
    const selected = sceneSelected(ctx, path);
    const stroke = style === 'dashed' ? '7 4' : undefined;
    const lineWidth = edge.weight ?? (style === 'line' ? 2.5 : 3.35);
    const customHead = edge.head != null && !edge.kind;
    const head = edge.head ?? 11.5;
    const hasStartHead = style === 'both' && head > 0;
    const hasEndHead = style !== 'line' && head > 0;
    const shaft = points.slice();
    const headShare = points.length === 2 && hasStartHead ? .45 : 1;
    const fittedHead = (tip, neighbor) => Math.min(head, Math.hypot(tip[0] - neighbor[0], tip[1] - neighbor[1]) * headShare);
    const startHead = (customHead || edge.kind) && hasStartHead ? fittedHead(points[0], points[1]) : head;
    const endHead = (customHead || edge.kind) && hasEndHead ? fittedHead(points.at(-1), points.at(-2)) : head;
    if (hasStartHead) {
      shaft[0] = customHead ? triangleShaftEnd(points[0], points[1], startHead) : toward(points[0], points[1], startHead * .68, .45);
    }
    if (hasEndHead) {
      shaft[shaft.length - 1] = customHead ? triangleShaftEnd(points.at(-1), points.at(-2), endHead) : toward(points.at(-1), points.at(-2), endHead * .68, .45);
    }
    const coordinates = route => route.flat().map(round).join(',');
    const pointsAttribute = coordinates(shaft);
    const halo = edge.halo === false ? '' : tag('polyline', { points: pointsAttribute, fill: 'none', stroke: '#ffffff',
      'stroke-width': round(lineWidth + 2.7), 'stroke-linejoin': 'round', 'stroke-linecap': 'round' });
    const wire = tag('polyline', { points: pointsAttribute, fill: 'none', stroke: ink, 'stroke-width': round(selected ? lineWidth + 2 : lineWidth),
      'stroke-linejoin': 'round', 'stroke-linecap': 'round', 'stroke-dasharray': stroke });
    const endArrow = hasEndHead ? arrowHead(points.at(-2), points.at(-1), ink, endHead, customHead) : '';
    const startArrow = hasStartHead ? arrowHead(points[1], points[0], ink, startHead, customHead) : '';
    const hit = ctx.editing ? tag('polyline', { points: coordinates(points), stroke: 'transparent', fill: 'none',
      'stroke-width': Math.max(15, lineWidth), 'pointer-events': 'stroke' }) : '';
    const editAttrs = ctx.editing ? { 'data-scene-edge': edge.id, 'data-path': path } : {};
    const specAttrs = preserveSpec ? {
      id: edge.id,
      'data-from': edge.from,
      'data-to': edge.to,
      'data-from-port': edge.fromPort || 'auto',
      'data-to-port': edge.toPort || 'auto',
      'data-kind': edge.kind || 'flow',
      'data-edge-style': style,
      'data-label': edge.label || undefined,
      'data-head': edge.head != null ? round(edge.head) : undefined,
      'data-dp-role': 'connector'
    } : {};
    const attrs = { ...specAttrs, ...editAttrs };
    let labelInner = '';
    if (edge.label?.trim()) {
      const longest = points.slice(1).reduce((best, b, i) => {
        const a = points[i];
        const length = Math.hypot(a[0] - b[0], a[1] - b[1]);
        return length > best.length ? { length, x: (a[0] + b[0]) / 2, y: (a[1] + b[1]) / 2 } : best;
      }, { length: -1, x: start[0], y: start[1] });
      const width = Math.min(260, Math.ceil(widthOf(edge.label, ctx.body)) + 3);
      const [x, y] = edge.labelAt || [longest.x, longest.y];
      const left = bound(x - width / 2, 9, scene.width - width - 9);
      const text = sceneField(ctx, edge.label, path + '.label', edge.id, width, {
        weight: 700, color: ink, align: 'center'
      });
      const top = bound(y - text.height / 2, 2, scene.height - text.height - 3);
      if (text.height) labelInner = rect(left - 5, top - 1, width + 10, text.height + 3, { rx: ctx.radius(4), fill: '#ffffff' }) +
        text.draw(left, top);
    }
    const label = labelInner ? tag('g', editAttrs, labelInner) : '';
    const wireMarkup = tag('g', attrs, halo + wire + endArrow + startArrow + hit);
    const combined = tag('g', attrs, halo + wire + endArrow + startArrow + labelInner + hit);
    return { wire: wireMarkup, label, combined, edge, points };
  }

  function renderScene(ctx, scene) {
    const hasLayers = (Array.isArray(scene.layers) && scene.layers.length > 0) ||
      scene.nodes.some(n => n.layerId || n.groupId) ||
      scene.edges.some(e => e.layerId || e.kind);
    const layerMetaMap = new Map((scene.layers || []).map(l => [l.id, l]));
    const isNodeHidden = node => Boolean(node.hidden) || (node.layerId && layerMetaMap.get(node.layerId)?.visible === false);
    const nodes = scene.nodes.map((node, index) => ({ ...sceneNode(ctx, node, index), node, index }));
    const indexed = new Map(scene.nodes.map(node => [node.id, node]));
    const edges = scene.edges.map((edge, index) => sceneEdge(ctx, scene, edge, indexed, index, hasLayers));
    const overflowDetails = nodes.filter(item => !isNodeHidden(item.node) && item.layout.overflow).map(item => item.layout);

    if (!hasLayers) {
      return {
        markup: nodes.filter(item => Core.isSceneFrame(item.node)).map(item => item.markup).join('') +
          edges.map(edge => edge.wire).join('') +
          nodes.filter(item => !Core.isSceneFrame(item.node)).map(item => item.markup).join('') +
          edges.map(edge => edge.label).join(''),
        layout: nodes.map(item => item.layout),
        overflow: overflowDetails.map(item => item.id),
        overflowDetails
      };
    }

    const orderedLayers = [];
    const seenLayerIds = new Set();
    const ensureLayer = (id, fallbackName) => {
      if (seenLayerIds.has(id)) return;
      seenLayerIds.add(id);
      const existing = layerMetaMap.get(id);
      orderedLayers.push(existing || { id, name: fallbackName || id, visible: true, locked: false });
    };
    for (const layer of (scene.layers || [])) ensureLayer(layer.id, layer.name);
    for (const item of nodes) ensureLayer(item.node.layerId || 'layer-cards', '카드·항목');
    for (const item of edges) ensureLayer(item.edge.layerId || 'layer-connectors', '연결선·화살표');

    const layerMarkup = orderedLayers.map(layer => {
      const layerNodes = nodes.filter(item => (item.node.layerId || 'layer-cards') === layer.id);
      const layerEdges = edges.filter(item => (item.edge.layerId || 'layer-connectors') === layer.id);
      const renderedGroups = new Set();
      let inner = '';
      for (const item of layerNodes) {
        const gid = item.node.groupId;
        if (gid) {
          if (renderedGroups.has(gid)) continue;
          renderedGroups.add(gid);
          const members = layerNodes.filter(m => m.node.groupId === gid);
          const gLabel = members.find(m => m.node.groupLabel)?.node.groupLabel;
          const gHidden = members.every(m => m.node.hidden);
          inner += tag('g', {
            'data-dp-group': gid,
            'data-dp-label': gLabel || undefined,
            display: gHidden ? 'none' : undefined
          }, members.map(m => m.markup).join(''));
        } else {
          inner += item.markup;
        }
      }
      for (const edgeItem of layerEdges) inner += edgeItem.combined;
      return tag('g', {
        id: layer.id,
        'data-dp-label': layer.name,
        'data-dp-locked': layer.locked ? 'true' : undefined,
        display: layer.visible === false ? 'none' : undefined
      }, inner);
    }).join('');

    return {
      markup: layerMarkup,
      layout: nodes.map(item => item.layout),
      overflow: overflowDetails.map(item => item.id),
      overflowDetails
    };
  }

  function hexLuminance(hex) {
    if (!isHexColor(hex)) return 0.5;
    const [r, g, b] = [1, 3, 5].map(offset => {
      const c = parseInt(hex.slice(offset, offset + 2), 16) / 255;
      const a = 0.055;
      return c <= 0.04 ? c / 12.92 : Math.pow((c + a) / (1 + a), 2.4);
    });
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  }

  function bwContrastRatio(fgHex, bgHex) {
    const l1 = hexLuminance(grayscale(fgHex));
    const l2 = hexLuminance(grayscale(bgHex));
    return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
  }

  function shortLabel(text) {
    const cleaned = String(text ?? '').replace(/\s+/g, ' ').trim();
    return cleaned.length > 18 ? cleaned.slice(0, 18) + '...' : cleaned;
  }

  function auditSceneLayout(board) {
    if (!board?.scene || board.scene.enabled === false) return [];
    const scene = board.scene;
    const issues = [];
    const measured = measureSceneLayout(board);
    const layoutById = new Map((measured?.layout || []).map(item => [item.id, item]));
    const layerById = new Map((scene.layers || []).map(l => [l.id, l]));
    const isVisibleNode = n => !n.hidden && !(n.layerId && layerById.get(n.layerId)?.visible === false);
    const isVisibleEdge = e => !(e.layerId && layerById.get(e.layerId)?.visible === false);
    const visibleNodes = scene.nodes.filter(isVisibleNode);

    const textBoxOf = node => {
      const layout = layoutById.get(node.id);
      if (node.graphic?.kind === 'text') {
        const tw = Math.max(4, Math.min(node.w, layout?.requiredWidth || node.w));
        const tx = node.align === 'center' ? node.x + (node.w - tw) / 2
          : node.align === 'right' ? node.x + node.w - tw : node.x;
        const topOff = Number.isFinite(layout?.textTop) ? Math.max(0, layout.textTop) : 0;
        const th = Math.max(layout?.titleHeight || 0, (node.titleSize || 14) * 1.05);
        return { x: tx, y: node.y + topOff, w: tw, h: th };
      }
      return { x: node.x, y: node.y, w: node.w, h: node.h };
    };

    // 1. text-overlap
    const textNodes = visibleNodes.filter(n => n.graphic?.kind === 'text' && (n.title || '').trim());
    const textBoxes = textNodes.map(n => ({ node: n, box: textBoxOf(n) }));
    for (let i = 0; i < textBoxes.length; i++) {
      for (let j = i + 1; j < textBoxes.length; j++) {
        const a = textBoxes[i], b = textBoxes[j];
        const ox = Math.min(a.box.x + a.box.w, b.box.x + b.box.w) - Math.max(a.box.x, b.box.x);
        const oy = Math.min(a.box.y + a.box.h, b.box.y + b.box.h) - Math.max(a.box.y, b.box.y);
        if (ox > 2 && oy > 2) {
          issues.push({
            id: 'overlap-' + a.node.id + '-' + b.node.id,
            kind: 'text-overlap',
            severity: 'error',
            message: '텍스트 겹침: "' + shortLabel(a.node.title) + '" / "' + shortLabel(b.node.title) + '"',
            nodeIds: [a.node.id, b.node.id],
            groupId: a.node.groupId && a.node.groupId === b.node.groupId ? a.node.groupId : null,
            fixable: true
          });
        }
      }
    }

    // 2. card-overflow (grouped card bounds & standard scene node overflow)
    const grouped = new Map();
    for (const n of visibleNodes) {
      if (!n.groupId) continue;
      if (!grouped.has(n.groupId)) grouped.set(n.groupId, []);
      grouped.get(n.groupId).push(n);
    }
    const flaggedOverflow = new Set();
    for (const [gid, members] of grouped.entries()) {
      const cards = members.filter(n => n.role === 'card');
      const rects = members.filter(n => n.graphic?.kind === 'rect');
      const container = cards.length
        ? cards.reduce((a, b) => (b.w * b.h > a.w * a.h ? b : a), cards[0])
        : (rects.length ? rects.reduce((a, b) => (b.w * b.h > a.w * a.h ? b : a), rects[0]) : null);
      if (!container) continue;
      for (const tn of members) {
        if (tn.graphic?.kind !== 'text' || !(tn.title || '').trim()) continue;
        const tb = textBoxOf(tn);
        const layout = layoutById.get(tn.id);
        const outside = tb.x < container.x - 1.5 || tb.y < container.y - 1.5 ||
          tb.x + tb.w > container.x + container.w + 1.5 || tb.y + tb.h > container.y + container.h + 1.5;
        if (outside || layout?.overflow) {
          flaggedOverflow.add(tn.id);
          issues.push({
            id: 'overflow-' + tn.id,
            kind: 'card-overflow',
            severity: 'error',
            message: '카드 경계 넘침: "' + shortLabel(tn.title) + '"',
            nodeIds: [tn.id, container.id],
            groupId: gid,
            fixable: true
          });
        }
      }
    }
    for (const n of visibleNodes) {
      if (flaggedOverflow.has(n.id)) continue;
      const layout = layoutById.get(n.id);
      if (layout?.overflow) {
        issues.push({
          id: 'overflow-' + n.id,
          kind: 'card-overflow',
          severity: 'error',
          message: '카드 안전여백 부족: "' + shortLabel(n.title || n.body || n.id) + '"',
          nodeIds: [n.id],
          groupId: n.groupId || null,
          fixable: true
        });
      }
    }

    // 3. small-text & thin-stroke
    const widthMm = board.mm || 160;
    const pt = printPoint(widthMm, WIDTH);
    const minFontPt = widthMm <= 95 ? 7.5 : widthMm >= 145 ? 9.0 : 8.0;
    for (const n of visibleNodes) {
      if (n.graphic?.kind === 'text' && (n.title || '').trim()) {
        const fontPt = (n.titleSize || 16) * pt;
        if (fontPt < minFontPt - 0.05) {
          issues.push({
            id: 'small-text-' + n.id,
            kind: 'small-text',
            severity: 'warning',
            message: '최소 글자 미달 (' + fontPt.toFixed(1) + 'pt < ' + minFontPt.toFixed(1) + 'pt): "' + shortLabel(n.title) + '"',
            nodeIds: [n.id],
            groupId: n.groupId || null,
            fixable: true
          });
        }
      } else if (!n.graphic && ((n.title || '').trim() || (n.body || '').trim())) {
        const minPx = Math.min(
          (n.title || '').trim() ? (n.titleSize || 18) : 99,
          (n.body || '').trim() ? (n.bodySize || 16) : 99
        );
        const fontPt = minPx * pt;
        if (fontPt < minFontPt - 0.05) {
          issues.push({
            id: 'small-text-' + n.id,
            kind: 'small-text',
            severity: 'warning',
            message: '최소 글자 미달 (' + fontPt.toFixed(1) + 'pt < ' + minFontPt.toFixed(1) + 'pt): "' + shortLabel(n.title || n.body) + '"',
            nodeIds: [n.id],
            groupId: n.groupId || null,
            fixable: true
          });
        }
      }
      if (n.graphic && isHexColor(n.graphic.stroke) && n.graphic.strokeWidth > 0) {
        const strokePt = n.graphic.strokeWidth * pt;
        if (strokePt < 0.5 - 0.01) {
          issues.push({
            id: 'thin-stroke-' + n.id,
            kind: 'thin-stroke',
            severity: 'warning',
            message: '최소 선 굵기 미달 (' + strokePt.toFixed(2) + 'pt < 0.50pt): ' + (n.title || n.id),
            nodeIds: [n.id],
            groupId: n.groupId || null,
            fixable: true
          });
        }
      }
    }
    for (const e of scene.edges.filter(isVisibleEdge)) {
      const weight = e.weight ?? (e.style === 'line' ? 2.5 : 3.35);
      const strokePt = weight * pt;
      if (strokePt < 0.5 - 0.01) {
        issues.push({
          id: 'thin-stroke-' + e.id,
          kind: 'thin-stroke',
          severity: 'warning',
          message: '연결선 굵기 미달 (' + strokePt.toFixed(2) + 'pt < 0.50pt): ' + (e.label || e.id),
          nodeIds: [e.id],
          groupId: null,
          fixable: true
        });
      }
    }

    // 4. low-bw-contrast
    const layerOrder = new Map((scene.layers || []).map((l, idx) => [l.id, idx]));
    const visualOrder = visibleNodes.slice().sort((a, b) => {
      const la = layerOrder.has(a.layerId) ? layerOrder.get(a.layerId) : 50;
      const lb = layerOrder.has(b.layerId) ? layerOrder.get(b.layerId) : 50;
      if (la !== lb) return la - lb;
      return scene.nodes.indexOf(a) - scene.nodes.indexOf(b);
    });
    const orderIndex = new Map(visualOrder.map((n, idx) => [n.id, idx]));
    const filledShapes = visualOrder.filter(n =>
      (n.graphic?.kind === 'rect' || n.graphic?.kind === 'ellipse') && isHexColor(n.graphic.fill)
    );
    for (const { node: tn, box: tb } of textBoxes) {
      const fg = isHexColor(tn.graphic.fill) ? tn.graphic.fill : '#121C2D';
      const cx = tb.x + tb.w / 2;
      const cy = tb.y + tb.h / 2;
      const tnOrd = orderIndex.get(tn.id) ?? 0;
      let bg = '#FFFFFF';
      for (const sh of filledShapes) {
        if ((orderIndex.get(sh.id) ?? 0) >= tnOrd) continue;
        if (cx >= sh.x && cx <= sh.x + sh.w && cy >= sh.y && cy <= sh.y + sh.h) {
          bg = sh.graphic.fill;
        }
      }
      const ratio = bwContrastRatio(fg, bg);
      const isLarge = (tn.titleSize || 16) >= 20 || ((tn.titleSize || 16) >= 18 && (tn.graphic.fontWeight || 400) >= 700);
      const req = isLarge ? 3.0 : 4.5;
      if (ratio < req - 0.05) {
        issues.push({
          id: 'contrast-' + tn.id,
          kind: 'low-bw-contrast',
          severity: 'warning',
          message: '흑백 명도 대비 부족 (' + ratio.toFixed(1) + ':1 < ' + req.toFixed(1) + ':1): "' + shortLabel(tn.title) + '"',
          nodeIds: [tn.id],
          groupId: tn.groupId || null,
          fixable: true
        });
      }
    }

    return issues;
  }

  function autoFixSceneLayoutIssue(board, issue) {
    if (!board?.scene || !issue) return { fixed: false, board, message: '보정할 항목이 없습니다.' };
    const scene = board.scene;
    const findNode = id => scene.nodes.find(n => n.id === id);
    const widthMm = board.mm || 160;
    const pt = printPoint(widthMm, WIDTH);

    if (issue.kind === 'text-overlap' && issue.nodeIds?.length >= 2) {
      const a = findNode(issue.nodeIds[0]);
      const b = findNode(issue.nodeIds[1]);
      if (!a || !b) return { fixed: false, board, message: '대상 요소를 찾지 못했습니다.' };
      const [topNode, bottomNode] = a.y <= b.y ? [a, b] : [b, a];
      const measured = measureSceneLayout(board);
      const layoutMap = new Map((measured?.layout || []).map(l => [l.id, l]));
      const heightOf = n => Math.max(n.h, layoutMap.get(n.id)?.requiredHeight || n.h);
      const topH = heightOf(topNode);
      let nextY = round(topNode.y + topH + 6);
      const botH = heightOf(bottomNode);
      const otherTexts = scene.nodes.filter(n =>
        n.id !== bottomNode.id && !n.hidden && n.graphic?.kind === 'text' && (n.title || '').trim() &&
        n.x < bottomNode.x + bottomNode.w && n.x + n.w > bottomNode.x
      );
      for (let guard = 0; guard < 20; guard++) {
        const hit = otherTexts.find(o => {
          const oh = heightOf(o);
          return nextY < o.y + oh + 2 && nextY + botH > o.y - 2;
        });
        if (!hit) break;
        nextY = round(hit.y + heightOf(hit) + 6);
      }
      if (nextY + botH > scene.height - 8) {
        scene.height = Math.min(2400, Math.ceil(nextY + botH + 20));
      }
      bottomNode.y = bound(nextY, 0, scene.height - bottomNode.h);
      if (bottomNode.groupId) {
        const card = scene.nodes.find(n => n.groupId === bottomNode.groupId && n.role === 'card');
        if (card && bottomNode.y + botH + 10 > card.y + card.h) {
          card.h = bound(round(bottomNode.y + botH + 10 - card.y), card.h, scene.height - card.y);
        }
      }
      return { fixed: true, board, message: '겹친 텍스트의 세로 간격을 확보했습니다.' };
    }

    if (issue.kind === 'card-overflow' && issue.nodeIds?.length >= 1) {
      const target = findNode(issue.nodeIds[0]);
      const container = issue.nodeIds[1] ? findNode(issue.nodeIds[1]) : null;
      if (!target) return { fixed: false, board, message: '대상 요소를 찾지 못했습니다.' };
      const measured = measureSceneLayout(board);
      const layout = measured?.layout?.find(l => l.id === target.id);
      if (layout?.widthOverflow && layout.requiredWidth > target.w) {
        target.w = bound(Math.ceil(layout.requiredWidth + 10), 10, 600 - target.x);
      }
      if (layout?.heightOverflow && layout.requiredHeight > target.h) {
        target.h = bound(Math.ceil(layout.requiredHeight + 10), 12, 2400 - target.y);
      }
      if (container) {
        const reqRight = target.x + Math.max(target.w, layout?.requiredWidth || target.w) + 12;
        const reqBottom = target.y + Math.max(target.h, layout?.requiredHeight || target.h) + 12;
        if (target.x < container.x + 6) {
          const shift = Math.max(0, target.x - 10);
          const rightEdge = Math.max(container.x + container.w, reqRight);
          container.x = round(shift);
          container.w = bound(round(rightEdge - container.x), 20, 600 - container.x);
        }
        if (reqRight > container.x + container.w) {
          container.w = bound(round(reqRight - container.x), container.w, 600 - container.x);
        }
        if (target.y < container.y + 6) {
          const topY = Math.max(0, target.y - 10);
          const botEdge = Math.max(container.y + container.h, reqBottom);
          container.y = round(topY);
          container.h = bound(round(botEdge - container.y), 20, 2400 - container.y);
        }
        if (reqBottom > container.y + container.h) {
          container.h = bound(round(reqBottom - container.y), container.h, 2400 - container.y);
        }
        scene.height = Math.max(scene.height, Math.min(2400, Math.ceil(container.y + container.h + 16)));
      } else {
        scene.height = Math.max(scene.height, Math.min(2400, Math.ceil(target.y + target.h + 16)));
      }
      return { fixed: true, board, message: '카드 폭·높이를 문구 크기에 맞게 확장했습니다.' };
    }

    if (issue.kind === 'small-text' && issue.nodeIds?.length >= 1) {
      const target = findNode(issue.nodeIds[0]);
      if (!target) return { fixed: false, board, message: '대상 텍스트를 찾지 못했습니다.' };
      const minFontPt = widthMm <= 95 ? 7.5 : widthMm >= 145 ? 9.0 : 8.0;
      const minPx = Math.ceil(minFontPt / pt);
      if (target.graphic?.kind === 'text') {
        const oldSize = target.titleSize || 16;
        const nextSize = bound(Math.max(oldSize, minPx), 8, 96);
        const ratio = nextSize / Math.max(8, oldSize);
        target.titleSize = nextSize;
        target.graphic.lineHeight = bound(round((target.graphic.lineHeight || oldSize * 1.24) * ratio), 8, 120);
        target.graphic.baseline = bound(round(nextSize * 1.05), 4, 120);
        target.w = bound(round(target.w * ratio + 4), target.w, 600 - target.x);
        target.h = bound(round(target.h * ratio + 4), target.h, scene.height - target.y);
      } else {
        target.titleSize = bound(Math.max(target.titleSize || 18, minPx), 8, 96);
        target.bodySize = bound(Math.max(target.bodySize || 16, minPx), 8, 96);
      }
      return { fixed: true, board, message: '최소 가독성 기준 이상으로 글자 크기를 상향했습니다.' };
    }

    if (issue.kind === 'thin-stroke' && issue.nodeIds?.length >= 1) {
      const minPx = round(Math.max(1.5, 0.52 / pt));
      const target = findNode(issue.nodeIds[0]);
      if (target?.graphic) {
        target.graphic.strokeWidth = bound(Math.max(target.graphic.strokeWidth || 0, minPx), 0.5, 20);
        return { fixed: true, board, message: '선 굵기를 최소 인쇄 기준 이상으로 보정했습니다.' };
      }
      const edge = scene.edges.find(e => e.id === issue.nodeIds[0]);
      if (edge) {
        edge.weight = bound(Math.max(edge.weight || 0, minPx), 0.5, 16);
        return { fixed: true, board, message: '연결선 굵기를 최소 인쇄 기준 이상으로 보정했습니다.' };
      }
    }

    if (issue.kind === 'low-bw-contrast' && issue.nodeIds?.length >= 1) {
      const target = findNode(issue.nodeIds[0]);
      if (!target?.graphic) return { fixed: false, board, message: '대상 텍스트를 찾지 못했습니다.' };
      const layerOrder = new Map((scene.layers || []).map((l, idx) => [l.id, idx]));
      const visualOrder = scene.nodes.slice().sort((a, b) => {
        const la = layerOrder.has(a.layerId) ? layerOrder.get(a.layerId) : 50;
        const lb = layerOrder.has(b.layerId) ? layerOrder.get(b.layerId) : 50;
        if (la !== lb) return la - lb;
        return scene.nodes.indexOf(a) - scene.nodes.indexOf(b);
      });
      const cx = target.x + target.w / 2;
      const cy = target.y + target.h / 2;
      let bg = '#FFFFFF';
      for (const sh of visualOrder) {
        if (sh.id === target.id) break;
        if ((sh.graphic?.kind === 'rect' || sh.graphic?.kind === 'ellipse') && isHexColor(sh.graphic.fill)) {
          if (cx >= sh.x && cx <= sh.x + sh.w && cy >= sh.y && cy <= sh.y + sh.h) bg = sh.graphic.fill;
        }
      }
      target.graphic.fill = hexLuminance(grayscale(bg)) > 0.42 ? '#121C2D' : '#FFFFFF';
      return { fixed: true, board, message: '흑백 명도 대비를 확보하도록 글자 색상을 보정했습니다.' };
    }

    return { fixed: false, board, message: '자동 보정을 적용하지 못했습니다.' };
  }

  function measureSceneLayout(board) {
    if (!board.scene || board.scene.enabled === false) return null;
    const result = renderScene(context(board, { forExport: true }), board.scene);
    return { layout: result.layout, overflow: result.overflowDetails };
  }

  function iconAttribution(ctx) {
    if (!ctx.usedPacks.size) return '';
    const credits = Core.ICON_PACKS.filter(pack => ctx.usedPacks.has(pack.id))
      .map(pack => [pack.label, pack.author, pack.license, pack.url].join(' · '));
    return tag('metadata', { id: 'icon-attribution' }, escape([...credits, Core.iconNotices].join('\n\n')));
  }

  const editorialHelpers = {
    WIDTH, bound, round, rowsOf, escape, tag, rect, line, strokePath, polyline,
    arrowHead: (a, b, color, size, triangle) => arrowHead(a, b, color, size, triangle, true),
    textMeasure, field, compose, resolveFieldFont
  };

  const engines = {
    process: processEngine, matrix: matrixEngine, compare: compareEngine, cycle: cycleEngine,
    hierarchy: hierarchyEngine, hybrid: hybridEngine, kpi: kpiEngine, bento: bentoEngine,
    timeline: timelineEngine, swimlane: swimlaneEngine, layers: layersEngine
  };

  function renderBoardSVG(board, options = {}) {
    const scene = board.scene && board.scene.enabled !== false ? board.scene : null;
    const reflow = !scene && typeof Core.resolveReflowBoard === 'function'
      ? Core.resolveReflowBoard(board)
      : { board, active: false, profile: null, layoutNote: '', targetMinFontPt: SMALL_FONT_PT };
    const activeBoard = reflow.board;
    const ctx = context(activeBoard, { ...options, reflow });
    ctx.usedPacks = new Set();
    const isEditorial = Boolean(Core.EDITORIAL_ENGINES && Object.hasOwn(Core.EDITORIAL_ENGINES, activeBoard.kind));
    const head = scene ? { y: 0, markup: '' }
      : (isEditorial && typeof Core.renderEditorialHeader === 'function' ? Core.renderEditorialHeader(ctx, editorialHelpers) : header(ctx));
    const body = scene ? renderScene(ctx, scene)
      : (isEditorial ? Core.EDITORIAL_ENGINES[activeBoard.kind](ctx, head.y, editorialHelpers) : engines[activeBoard.kind](ctx, head.y));
    const height = scene ? scene.height : Math.ceil(body.y + ctx.margin);
    const notices = options.forExport && options.includeNotices !== false ? iconAttribution(ctx) : '';
    const usesEditorial = ctx.editorialWeights.size > 0 || activeBoard.face === 'freesentation' || activeBoard.face === 'reportPair';
    const fontWeightsToEmbed = Array.isArray(options.embedFontWeights) && options.embedFontWeights.length && usesEditorial
      ? options.embedFontWeights
      : [...ctx.editorialWeights];
    const fontCSS = options.forExport && options.includeFonts !== false && fontWeightsToEmbed.length
      ? Core.editorialFontCSS?.(fontWeightsToEmbed)
      : '';
    const customFontCss = options.includeFonts !== false ? (Core.customFontCSS?.() || '') : '';
    const pairFontCss = (activeBoard.face === 'paperlogy-freesentation' || activeBoard.face === 'paperlogy')
      ? '.dp-font-title{font-family:' + ctx.face.titleStack + ';}.dp-font-body{font-family:' + ctx.face.bodyStack + ';}'
      : '';
    const combinedStyle = [fontCSS, customFontCss, pairFontCss].filter(Boolean).join('');
    const grayFilter = ctx.grayscale ? tag('filter', { id: 'dp-grayscale' }, tag('feColorMatrix', { type: 'saturate', values: '0' })) : '';
    const defsInner = (combinedStyle ? tag('style', {}, escape(combinedStyle)) : '') + grayFilter;
    const defs = defsInner ? tag('defs', {}, defsInner) : '';
    const backdrop = rect(0, 0, WIDTH, height, { fill: '#ffffff' });
    const title = ctx.checks ? activeBoard.title : activeBoard.title.replaceAll(MARK, '').trim() || '도식';
    const kicker = ctx.checks ? activeBoard.kicker : activeBoard.kicker.replaceAll(MARK, '').trim();
    const content = head.markup + body.markup;
    const wrappedContent = ctx.grayscale ? tag('g', { filter: 'url(#dp-grayscale)' }, content) : content;
    const view = tag('svg', {
      xmlns: NS, version: '1.1', viewBox: '0,0,' + WIDTH + ',' + height, preserveAspectRatio: 'xMidYMin meet',
      role: 'img', 'aria-label': kicker ? kicker + ' · ' + title : title,
      'data-show-checks': options.forExport ? undefined : String(Boolean(ctx.checks)),
      'data-grayscale': ctx.grayscale ? 'true' : (options.forExport ? undefined : 'false'),
      'data-reflow-active': !options.forExport && reflow.active ? 'true' : undefined,
      'data-scene-overflow': body.overflow?.length ? String(body.overflow.length) : undefined
    }, backdrop + tag('title', {}, escape(title)) + notices + defs + wrappedContent);
    if (options.asString || !root.DOMParser) return view;
    return new root.DOMParser().parseFromString(view, 'image/svg+xml').documentElement;
  }

  function bakeBoardToScene(board) {
    if (!board) return null;
    const structBoard = Core.normalizeBoard(board);
    if (structBoard.scene) structBoard.scene.enabled = false;
    const svg = renderBoardSVG(structBoard, { asString: true, editing: false, forExport: false, showChecks: structBoard.showChecks });
    const parsed = Core.parseSvgToScene ? Core.parseSvgToScene(svg, { groupTextByParent: true }) : null;
    if (!parsed) throw new Error('템플릿을 자유 배치로 변환할 수 없습니다.');
    const baked = Core.normalizeBoard(board);
    baked.scene = parsed.scene;
    // Imported estimates can be narrower than the numeric display face. Keep each
    // anchor fixed when fitting the original lines to the scene font.
    if (Core.EDITORIAL_ENGINE_KINDS.includes(board.kind)) {
      const ctx = context(baked, {});
      for (const node of baked.scene.nodes) {
        if (node.graphic?.kind !== 'text') continue;
        const weight = node.graphic.fontWeight;
        const { measureFamily } = graphicFont(ctx, weight, node.role || '');
        const measure = textMeasure(node.titleSize, measureFamily, weight);
        const width = Math.min(WIDTH, Math.max(node.w, ...node.title.split('\n').map(line => Math.ceil(measure(line)) + 4)));
        const shift = node.align === 'center' ? 0.5 : node.align === 'right' ? 1 : 0;
        node.x = bound(node.x - (width - node.w) * shift, 0, WIDTH - width);
        node.w = width;
      }
    }
    return baked;
  }

  function bakeBoardWithSnapshot(board) {
    if (!board) return null;
    const working = Core.normalizeBoard(board);
    if (working.scene) delete working.scene;
    if (Array.isArray(working.revisions)) {
      working.revisions.forEach(rev => {
        if (typeof rev.label === 'string' && rev.label.startsWith(Core.PRE_BAKE_LABEL)) {
          rev.locked = false;
        }
      });
    }
    const snapshotRev = Core.createRevisionSnapshot(working, {
      rev: working.revision || 1,
      label: Core.PRE_BAKE_LABEL,
      locked: true
    });
    const baked = bakeBoardToScene(working);
    return { board: baked, snapshotRev };
  }

  function attribute(element, name) {
    if (typeof element !== 'string') return element?.getAttribute?.(name);
    return element.match(new RegExp('\\s' + name + '\\s*=\\s*(?:"([^"]*)"|\'([^\']*)\')'))?.slice(1).find(value => value !== undefined);
  }

  function dimensions(svg) {
    const values = (attribute(svg, 'viewBox') || '').trim().split(/[\s,]+/).map(Number);
    if (values.length !== 4 || !values.every(Number.isFinite) || values[2] <= 0 || values[3] <= 0) {
      throw new Error('SVG 도식 크기를 확인할 수 없습니다.');
    }
    return { vw: values[2], vh: values[3] };
  }

  function visibleElements(svg, names) {
    if (typeof svg !== 'string') {
      return Array.from(svg.querySelectorAll(names.join(','))).filter(node => !node.closest('[display="none"], [visibility="hidden"], defs'));
    }
    const stripped = svg.replace(/<defs\b[^>]*>[\s\S]*?<\/defs>/gi, '');
    const expression = new RegExp('<(?:' + names.join('|') + ')(?=\\s|>)[^>]*>', 'g');
    return [...stripped.matchAll(expression)].map(match => match[0]);
  }

  function minimumPx(elements, key) {
    const sizes = elements.map(element => attribute(element, key)).filter(value => value != null && value !== '')
      .map(parseFloat).filter(value => Number.isFinite(value) && value >= 0);
    return sizes.length ? Math.min(...sizes) : 0;
  }

  function analyzePrintMetrics(board, svgEl) {
    const svg = svgEl || renderBoardSVG(board, { asString: true });
    const { vw, vh } = dimensions(svg);
    const widthMm = board.mm;
    const tier = widthMm <= 95 ? 'mini' : widthMm <= 130 ? 'medium' : 'full';
    const heightMm = widthMm * vh / vw;
    const pxW = Math.round(widthMm * board.dpi / 25.4);
    const pxH = Math.max(1, Math.round(pxW * vh / vw));
    const pt = printPoint(widthMm, vw);
    const minFontPt = minimumPx(visibleElements(svg, ['text']), 'font-size') * pt;
    const strokes = visibleElements(svg, ['path', 'line', 'rect', 'polyline', 'polygon', 'circle', 'ellipse']).filter(el => {
      const stroke = attribute(el, 'stroke');
      return stroke && stroke !== 'none' && stroke !== 'transparent';
    });
    const minStrokePt = minimumPx(strokes, 'stroke-width') * pt;
    const warnings = [];
    const overflow = Number(attribute(svg, 'data-scene-overflow')) || 0;
    if (overflow) warnings.push('카드 안전여백 부족 · ' + overflow + '곳');
    const isEditorialKind = Boolean(Core.EDITORIAL_ENGINE_KINDS && Core.EDITORIAL_ENGINE_KINDS.includes(board.kind));
    if (tier === 'full') {
      if (isEditorialKind) {
        if (minFontPt < 9.0) warnings.push('최소 글자가 9.0 pt 미만입니다. 글자 크기를 키워 주세요.');
      } else {
        if (minFontPt < 10) warnings.push('최소 글자가 10 pt 미만입니다. 글자 크기를 키워 주세요.');
        else if (minFontPt < 12) warnings.push('최소 글자가 12 pt 미만입니다.');
      }
    } else if (minFontPt < SMALL_FONT_PT) {
      warnings.push('초소형 축소 시 가독성 위험 · 축소 고가독성 모드를 켜거나 항목을 줄여 주세요');
    }
    if (minStrokePt < .5) warnings.push('최소 선이 0.5 pt 미만입니다');
    const reflow = typeof Core.resolveReflowBoard === 'function'
      ? Core.resolveReflowBoard(board)
      : { active: false, profile: null, layoutNote: '' };
    const bwContrast = typeof Core.auditBwContrast === 'function'
      ? Core.auditBwContrast(board)
      : { ok: true, issueCount: 0, warnings: [], minRatio: 21 };
    const textBalance = typeof Core.auditTextBalance === 'function'
      ? Core.auditTextBalance(board)
      : { ok: true, issueCount: 0, imbalanceCount: 0, safeMarginCount: 0, statusLabel: '균형 양호', issues: [] };
    return {
      widthMm, heightMm, pxW, pxH, minFontPt, minStrokePt, tier, warnings,
      profile: reflow.profile,
      reflowActive: Boolean(reflow.active),
      reflowNote: reflow.layoutNote || '',
      bwContrast,
      textBalance
    };
  }

  function exportArtwork(board, svgEl, options = {}) {
    const screeningMode = options.screeningMode === 'working' ? 'working' : 'strict';
    if (!Core.screenProject({ boards: [board] }, { mode: screeningMode }).ok) {
      throw new Error('도식에 개인정보 형식 후보가 있습니다. 내용을 확인하세요.');
    }
    const showChecks = attribute(svgEl, 'data-show-checks');
    const isGray = options.grayscale ?? (attribute(svgEl, 'data-grayscale') === 'true');
    const profile = options.svgProfile || 'used-weights';
    const includeFonts = options.includeFonts ?? (profile !== 'hwpx-lite');
    const embedFontWeights = profile === 'full-embed'
      ? (Core.ALL_EDITORIAL_WEIGHTS || [400, 500, 600, 700, 800])
      : undefined;
    const artwork = renderBoardSVG(board, {
      asString: true, forExport: true,
      showChecks: showChecks === undefined || showChecks === null ? board.showChecks : showChecks === 'true',
      grayscale: Boolean(isGray),
      includeFonts,
      embedFontWeights
    });
    const overflow = Number(attribute(artwork, 'data-scene-overflow')) || 0;
    if (overflow) throw new Error('카드 안전여백이 부족한 곳이 ' + overflow + '개 있습니다. 카드 크기 또는 문구를 조정해 주세요.');
    return artwork;
  }

  function sizedXML(artwork, width, height) {
    return '<?xml version="1.0" encoding="UTF-8"?>\n' +
      artwork.replace('<svg ', '<svg width="' + width + '" height="' + height + '" ');
  }

  function serializeSVGForExport(board, svgEl, options = {}) {
    const profile = options.svgProfile || 'used-weights';
    const artwork = exportArtwork(board, svgEl, { ...options, svgProfile: profile });
    const { vw, vh } = dimensions(artwork);
    let xml = sizedXML(artwork, board.mm + 'mm', (board.mm * vh / vw).toFixed(3) + 'mm');
    if (typeof Core.optimizeSvgMarkup === 'function') {
      xml = Core.optimizeSvgMarkup(xml, { profile });
    }
    if (options.embedIR !== false && typeof Core.embedIRInSVG === 'function') {
      const embedded = Core.embedIRInSVG(xml, board, {
        embedIR: true,
        screeningMode: options.screeningMode || 'strict'
      });
      if (embedded.ok && embedded.embedded) return embedded.svg;
    }
    return xml;
  }

  function densityChunk(dpi) {
    const chunk = new Uint8Array(21);
    const view = new DataView(chunk.buffer);
    const density = Math.round(dpi / .0254);
    view.setUint32(0, 9);
    chunk.set([112, 72, 89, 115], 4);
    view.setUint32(8, density);
    view.setUint32(12, density);
    chunk[16] = 1;
    let crc = 0xffffffff;
    for (const byte of chunk.subarray(4, 17)) {
      crc ^= byte;
      for (let bit = 0; bit < 8; bit++) crc = (crc >>> 1) ^ ((crc & 1) ? 0xedb88320 : 0);
    }
    view.setUint32(17, (crc ^ 0xffffffff) >>> 0);
    return chunk;
  }

  async function pngWithDensity(png, dpi) {
    const bytes = new Uint8Array(await png.arrayBuffer());
    const view = new DataView(bytes.buffer);
    const parts = [bytes.subarray(0, 8)];
    let hasHeader = false;
    for (let cursor = 8; cursor + 12 <= bytes.length;) {
      const end = cursor + 12 + view.getUint32(cursor);
      if (end > bytes.length) throw new Error('PNG 이미지가 잘렸습니다.');
      const type = String.fromCharCode(...bytes.subarray(cursor + 4, cursor + 8));
      if (type !== 'pHYs') parts.push(bytes.subarray(cursor, end));
      if (type === 'IHDR') {
        parts.push(densityChunk(dpi));
        hasHeader = true;
      }
      cursor = end;
    }
    if (!hasHeader) throw new Error('PNG 이미지 머리글이 없습니다.');
    return new Blob(parts, { type: 'image/png' });
  }

  async function exportBoardPNG(board, svgEl, options = {}) {
    const artwork = exportArtwork(board, svgEl, options);
    const { vw, vh } = dimensions(artwork);
    const widthPx = Math.max(1, Math.round(board.mm * board.dpi / 25.4));
    const heightPx = Math.max(1, Math.round(widthPx * vh / vw));
    if (!root.document || !root.Image) throw new Error('PNG로 출력하려면 브라우저가 필요합니다.');
    const source = new Blob([sizedXML(artwork, widthPx, heightPx)], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(source);
    try {
      const picture = new root.Image();
      await new Promise((resolve, reject) => {
        picture.onload = resolve;
        picture.onerror = () => reject(new Error('PNG에 사용할 SVG를 불러올 수 없습니다.'));
        picture.src = url;
      });
      const canvas = root.document.createElement('canvas');
      canvas.width = widthPx;
      canvas.height = heightPx;
      const ctx = canvas.getContext('2d');
      if (!ctx) throw new Error('이 크기의 PNG를 그릴 수 없습니다.');
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, widthPx, heightPx);
      ctx.drawImage(picture, 0, 0, widthPx, heightPx);
      const png = await new Promise((resolve, reject) => canvas.toBlob(blob => {
        if (blob) resolve(blob);
        else reject(new Error('PNG 이미지 데이터를 만들 수 없습니다.'));
      }, 'image/png'));
      let blob = await pngWithDensity(png, board.dpi);
      let irEmbedded = false;
      let irAddedBytes = 0;
      if (options.embedIR !== false && typeof Core.injectIRIntoPngBytes === 'function') {
        const rawBytes = new Uint8Array(await blob.arrayBuffer());
        const injected = Core.injectIRIntoPngBytes(rawBytes, board, {
          embedIR: true,
          screeningMode: options.screeningMode || 'strict'
        });
        if (injected.ok && injected.embedded) {
          blob = new Blob([injected.bytes], { type: 'image/png' });
          irEmbedded = true;
          irAddedBytes = injected.addedBytes;
        }
      }
      return { blob, widthPx, heightPx, irEmbedded, irAddedBytes };
    } finally {
      URL.revokeObjectURL(url);
    }
  }

  Object.assign(Core, {
    createTextMeasure: textMeasure, clearTextMeasureCache,
    measureSceneLayout, auditSceneLayout, autoFixSceneLayoutIssue, resolveSceneTarget,
    renderBoardSVG, bakeBoardToScene, bakeBoardWithSnapshot,
    analyzePrintMetrics, serializeSVGForExport, exportBoardPNG
  });
})(typeof globalThis !== 'undefined' ? globalThis : window);
