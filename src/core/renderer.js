(function (root) {
  'use strict';
  const Core = (root.DiffPlateCore = root.DiffPlateCore || {});
  const WIDTH = 600;
  const BODY = 16;
  const STROKE = 1.5;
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

  function arrowHead(start, end, color, size = 10.5) {
    const distance = Math.hypot(end[0] - start[0], end[1] - start[1]);
    if (!distance) return '';
    const dx = (end[0] - start[0]) / distance;
    const dy = (end[1] - start[1]) / distance;
    const [x, y] = end;
    const wing = size * .60;
    const notch = size * .84;
    const points = [
      [x, y],
      [x - dx * size + dy * wing, y - dy * size - dx * wing],
      [x - dx * notch, y - dy * notch],
      [x - dx * size - dy * wing, y - dy * size + dx * wing]
    ];
    return tag('polygon', { points: points.flat().map(round).join(','), fill: color });
  }

  function toward(start, end, distance, maxShare) {
    const length = Math.hypot(end[0] - start[0], end[1] - start[1]);
    const share = length ? Math.min(maxShare, distance / length) : 0;
    return start.map((value, axis) => value + (end[axis] - value) * share);
  }

  const pullBack = (ctx, tip, adjoining) => toward(tip, adjoining, ctx.arrowSize * .68, .45);
  const wireDash = (ctx, dash) => dash === 'dash' ? (ctx.compact ? '8 5' : '7 4') : dash === 'dot' ? '1 4' : undefined;

  function connector(ctx, points, color, dash = 'solid', arrow = 'end') {
    const path = points.filter((point, index) => index === 0 || point.some((value, axis) => value !== points[index - 1][axis]));
    if (path.length < 2) return '';
    const shaft = [...path];
    const first = arrow === 'start' || arrow === 'both';
    const last = arrow === 'end' || arrow === 'both';
    if (first) shaft[0] = pullBack(ctx, path[0], path[1]);
    if (last) shaft[shaft.length - 1] = pullBack(ctx, path.at(-1), path.at(-2));
    let markup = polyline(shaft, color, wireDash(ctx, dash), ctx.wireStroke);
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
    if (/^[mwMW&%#]$/.test(grapheme)) return .98;
    if (/^[A-Z]$/.test(grapheme)) return .76;
    if (/^[\x20-\x7e]$/.test(grapheme)) return .64;
    return 1.07;
  }
  const widthOf = (text, size) => graphemes(text).reduce((width, glyph) => width + glyphWidth(glyph) * size, 0);

  function wrap(text, width, size) {
    const limit = width / size;
    const output = [];
    for (const paragraph of text.split(/\r\n?|\n/)) {
      const units = paragraph.trim().split(/(\[확인필요\])/g).flatMap(part => part === MARK ? [part] : graphemes(part));
      if (!units.length) {
        output.push('');
        continue;
      }
      let start = 0;
      while (start < units.length) {
        let end = start;
        let space = -1;
        let used = 0;
        while (end < units.length) {
          const cell = units[end];
          const advance = cell === MARK ? widthOf(MARK, 1) : glyphWidth(cell);
          if (cell === MARK && advance > limit) {
            units.splice(end, 1, ...graphemes(cell));
            continue;
          }
          if (end > start && used + advance > limit) break;
          if (cell === ' ') space = end;
          used += advance;
          end++;
        }
        if (end < units.length && units[end] !== ' ' && space > start + (end - start) * .45) end = space;
        output.push(units.slice(start, end).join('').trim());
        start = end;
        while (units[start] === ' ') start++;
      }
    }
    return output;
  }

  function grayscale(color) {
    if (!/^#[0-9a-f]{6}$/i.test(color)) return color;
    const [r, g, b] = [1, 3, 5].map(offset => parseInt(color.slice(offset, offset + 2), 16));
    const value = Math.round(r * .213 + g * .715 + b * .072).toString(16).padStart(2, '0');
    return '#' + value.repeat(3);
  }

  function context(board, options) {
    const compact = board.scaleMode === 'compact';
    const margin = compact ? 16 : 22;
    // Keep the smallest labels readable down to the 75 mm preset.
    const body = compact ? Math.max(20, Math.ceil(SMALL_FONT_PT / printPoint(Math.max(75, board.mm), WIDTH))) : BODY;
    const selected = Core.PALETTES[board.palette] || Core.PALETTES.cobalt;
    const original = compact ? { ...selected, border: selected.muted } : selected;
    const palette = options.grayscale ? Object.fromEntries(Object.entries(original).map(([key, value]) => [key, grayscale(value)])) : original;
    return {
      board, palette, face: Core.FACES[board.face] || Core.FACES.reportPair,
      compact, body, margin, inner: WIDTH - margin * 2, stroke: compact ? 2.2 : STROKE,
      wireStroke: compact ? 3.2 : 2.6, arrowSize: compact ? 12 : 10.5,
      space: value => compact ? Math.round(value * .75) : value,
      editing: Boolean(options.editing && !options.forExport),
      selectedPath: options.forExport ? null : options.selectedPath,
      checks: options.showChecks ?? board.showChecks, forExport: Boolean(options.forExport),
      color: options.grayscale ? grayscale : color => color
    };
  }

  function field(ctx, value, path, id, kind, width, style = {}) {
    const size = (style.size ?? BODY) + ctx.body - BODY;
    const heading = style.heading || false;
    const lineHeight = Math.ceil(size * 1.32);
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
    const lines = wrap(clean, width, size);
    const height = lines.length * lineHeight;
    const hit = ctx.editing && path ? {
      'data-hit': '1', 'data-path': path, 'data-edit-mode': isLines ? 'lines' : 'text',
      'data-item-id': id, 'data-item-kind': kind
    } : {};
    return {
      height,
      draw(x, y) {
        const selected = path && path === ctx.selectedPath;
        const target = Object.keys(hit).length ? rect(x - 2, y, width + 4, height, { fill: 'transparent', 'pointer-events': 'all' }) : '';
        const highlight = selected ? rect(x - 3, y - 1, width + 6, height + 2, {
          rx: 3, fill: 'none', stroke: ctx.palette.accent, 'stroke-width': Math.max(2, ctx.stroke), 'stroke-dasharray': '3 2'
        }) : '';
        const text = lines.map((value, index) => {
          if (!value) return '';
          const fragments = ctx.checks ? value.split(MARK) : [value];
          const mark = tag('tspan', { class: 'check-overlay' }, escape(MARK));
          return tag('text', {
            x: round(x + alignOffset), y: round(y + index * lineHeight + size), 'text-anchor': anchor,
            'font-size': size, 'font-family': heading ? ctx.face.titleStack : ctx.face.bodyStack,
            'font-weight': style.weight || (heading ? 700 : 500), fill: color
          }, fragments.map(escape).join(mark));
        }).join('');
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
    const layout = rect(x, y, w, h, { rx: style.radius ?? 8, fill, stroke, 'stroke-width': ctx.stroke,
      'stroke-dasharray': check ? '5 3' : undefined });
    const marker = style.check && (ctx.checks || !ctx.forExport) ? tag('g', {
      class: 'check-overlay', display: ctx.checks ? undefined : 'none', 'aria-hidden': 'true'
    }, tag('path', { d: 'M' + round(x + w - 11) + ',' + round(y + 1) + 'h10v10Z', fill: p.checkBorder })) : '';
    return layout + marker;
  }

  function isCheck(item) {
    return item.tone !== undefined ? item.tone === 'check' : item.status === 'check';
  }

  function card(ctx, width, content, item, options = {}) {
    const pad = options.pad ?? ctx.space(12);
    const height = content.height + pad * 2;
    return {
      height,
      draw(x, y, h = height) {
        const fill = options.fill || (item.status === 'highlight' ? ctx.palette.tint : ctx.palette.paper);
        return surface(ctx, x, y, width, h, { check: isCheck(item), fill, ...options }) + content.draw(x + pad, y + pad);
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
    const { feedback } = process;
    const feedbackFromRow = Math.floor(feedback.fromIndex / process.cols);
    const feedbackToRow = Math.floor(feedback.toIndex / process.cols);
    const hasFeedback = feedback.enabled && feedback.fromIndex !== feedback.toIndex &&
      feedback.fromIndex < process.steps.length && feedback.toIndex < process.steps.length;
    const multiRow = hasFeedback && feedbackFromRow !== feedbackToRow;
    const topCorridor = multiRow ? 16 : 0;
    const steps = drawGrid(process.steps, process.cols, margin, y + topCorridor, inner, colGap, (item, index, width) => {
      const pad = space(process.cols === 6 ? 7 : 11);
      const text = fieldGetter(ctx, item, 'process.steps.' + index, 'process', width - pad * 2);
      return card(ctx, width, compose([
        text('code', { weight: 750, color: p.accent }),
        text('title', process.cols === 6 ? { heading: true } : headingStyle),
        text('items', subStyle(ctx)),
        text('badge', subStyle(ctx, { weight: 650 }))
      ], 3), item, { pad });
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
    if (hasFeedback) {
      const from = steps.boxes[feedback.fromIndex];
      const to = steps.boxes[feedback.toIndex];
      const start = [from.x + from.width * .62, from.y + from.height];
      const lane = from.y + from.height + rowGap * .68;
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
        const pad = space(10);
        const text = fieldGetter(ctx, item, 'process.pillars.' + index, 'process', width - pad * 2);
        return card(ctx, width, compose([
          text('title', { heading: true, color: p.primary }),
          text('metric', { weight: 750, color: p.accent }),
          text('desc', subStyle(ctx))
        ]), item, { pad });
      });
      markup += title.markup + grid.markup;
      y = grid.y;
    }
    return { markup, y };
  }

  function matrixEngine(ctx, y) {
    const { board, palette: p, margin, inner, space } = ctx;
    const { matrix } = board;
    const pad = space(12);
    const gridX = margin + (matrix.showAxes ? 28 : 0);
    const gridWidth = WIDTH - margin - gridX;
    const boardText = (key, width, style) => field(ctx, matrix[key], 'matrix.' + key, board.id, 'matrix', width, style);
    const axisStyle = { color: p.primary, weight: 750 };
    let markup = '';
    if (matrix.showAxes) {
      const axis = boardText('yAxis', gridWidth, axisStyle);
      markup += axis.draw(margin, y);
      y += axis.height + 10;
    }
    const gridTop = y;
    const grid = drawGrid(matrix.quadrants, 2, gridX, gridTop, gridWidth, 16, (item, index, width) => {
      const text = fieldGetter(ctx, item, 'matrix.quadrants.' + index, 'matrix', width - pad * 2);
      const check = (item.tone === 'check' || item.status === 'check') && ctx.checks;
      const dark = item.tone === 'navy' && !check;
      const highlight = item.status === 'highlight';
      const ink = check ? p.checkInk : dark ? p.paper : p.primary;
      const fill = dark ? p.primary : item.tone === 'mint' ? (board.palette === 'mono' ? p.tint : ctx.color('#e3f4ef')) :
        item.tone === 'blue' || highlight ? p.tint : p.paper;
      return card(ctx, width, compose([
        text('code', { color: ink, weight: 750 }),
        text('title', { ...headingStyle, color: ink }),
        text('items', { color: check || dark ? ink : p.muted })
      ], space(3)), item, { pad, fill, check: item.tone === 'check' || item.status === 'check', stroke: highlight ? p.primary : undefined });
    });
    markup += grid.markup;
    y = grid.y;
    const summary = compose([
      boardText('summaryTitle', inner - pad * 2, { ...headingStyle, color: p.primary, optional: true }),
      boardText('summary', inner - pad * 2, subStyle(ctx))
    ], space(4));
    const synthesisX = gridX + gridWidth / 2;
    const synthesisStart = y;
    if (matrix.showAxes) {
      y = Math.max(y, gridTop + 32) + 16;
      const axisX = margin + 4;
      const xStart = summary.height && grid.boxes.length ? synthesisX + 24 : axisX;
      const labelX = Math.max(xStart, gridX);
      const axis = boardText('xAxis', WIDTH - margin - labelX, { ...axisStyle, align: 'right' });
      markup += connector(ctx, [[axisX, y], [axisX, gridTop - 2]], p.primary);
      markup += connector(ctx, [[xStart, y], [WIDTH - margin, y]], p.primary);
      markup += axis.draw(labelX, y + 7);
      y += axis.height + 7;
    }
    if (summary.height) {
      y += grid.boxes.length ? 28 : 12;
      if (grid.boxes.length) markup += connector(ctx, [[synthesisX, synthesisStart], [synthesisX, y]], p.primary);
      const artwork = card(ctx, inner, summary, {}, { pad, fill: p.tint, stroke: p.primary });
      markup += artwork.draw(margin, y);
      y += artwork.height;
    }
    return { markup, y };
  }

  function compareEngine(ctx, y) {
    const { board, palette: p, margin, inner, space } = ctx;
    const { compare } = board;
    const columns = compare.layout === 'columns';
    const channel = columns ? 44 : 36;
    const width = (inner - channel) / 2;
    const rightX = margin + width + channel;
    const pad = space(12);
    const titleChannel = 144;
    const titleWidth = (inner - titleChannel) / 2;
    const headerText = (key, span, style) => field(ctx, compare[key], 'compare.' + key, board.id, 'compare', span, style);
    const headerStyle = { ...headingStyle, color: p.paper, align: 'center' };
    const left = headerText('leftHeader', titleWidth - pad * 2, headerStyle);
    const right = headerText('rightHeader', titleWidth - pad * 2, headerStyle);
    const arrow = headerText('arrowLabel', titleChannel - pad * 3, { color: p.primary, align: 'center', weight: 750 });
    const headerHeight = Math.max(left.height, right.height, arrow.height) + pad * 2;
    const headerCard = (label, x) => label.height ? surface(ctx, x, y, titleWidth, headerHeight, { fill: p.primary, stroke: p.primary }) +
      label.draw(x + pad, y + (headerHeight - label.height) / 2) : '';
    let markup = headerCard(left, margin) + headerCard(right, WIDTH - margin - titleWidth);
    if (arrow.height) {
      const x = margin + titleWidth + pad / 2;
      const top = y + (headerHeight - arrow.height) / 2;
      markup += rect(x, top - 4, titleChannel - pad, arrow.height + 8, { fill: p.tint, rx: 10 }) +
        arrow.draw(x + pad, top);
    }
    y += headerHeight + 12;
    const bodyTop = y;
    const rows = [];
    for (const [index, pair] of compare.pairs.entries()) {
      const inset = columns ? 6 : 0;
      const cardWidth = width - inset * 2;
      const path = 'compare.pairs.' + index;
      const text = fieldGetter(ctx, pair, path, 'compare', cardWidth - pad * 2);
      const flagged = isCheck(pair) && ctx.checks;
      const tone = flagged ? p.checkInk : p.primary;
      const category = text('category', { optional: true, color: tone, weight: 750 });
      const badge = text('badge', { optional: true, align: 'right', color: tone, weight: 750 });
      const metaHeight = Math.max(category.height, badge.height);
      if (metaHeight) {
        rows.push(category.draw(margin + inset + pad, y), badge.draw(rightX + inset + pad, y));
        y += metaHeight + 4;
      }
      const leftCard = card(ctx, cardWidth, compose([
        text('leftTitle', headingStyle), text('leftDesc', subStyle(ctx))
      ], space(4)), pair, { pad, fill: p.paper });
      const rightCard = card(ctx, cardWidth, compose([
        text('rightTitle', { ...headingStyle, color: tone }), text('rightDesc', subStyle(ctx, { color: flagged ? tone : p.muted }))
      ], space(4)), pair, { pad, stroke: pair.status === 'highlight' ? p.primary : undefined });
      const height = Math.max(leftCard.height, rightCard.height);
      const mid = y + height / 2;
      rows.push(leftCard.draw(margin + inset, y, height), rightCard.draw(rightX + inset, y, height),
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
    const pad = space(11);
    const text = fieldGetter(ctx, item, 'cycle.nodes.' + index, 'cycle', width - pad * 2);
    const color = isCheck(item) && ctx.checks ? p.checkInk : p.primary;
    return card(ctx, width, compose([
      text('code', { weight: 750, color, optional: true }),
      text('title', { ...headingStyle, color }),
      text('desc', subStyle(ctx))
    ], space(3)), item, { pad });
  }

  function cycleCenter(ctx, width, dark) {
    const { board, palette: p, space } = ctx;
    const pad = space(12);
    const text = (key, style) => field(ctx, board.cycle[key], 'cycle.' + key, board.id, 'cycle', width - pad * 2,
      { align: 'center', color: dark ? p.paper : p.primary, optional: !dark, ...style });
    const content = compose([text('centerTitle', headingStyle), text('centerSub', {})], space(3));
    return content.height || dark ? card(ctx, width, content, {},
      { pad, fill: dark ? p.primary : p.tint, stroke: p.primary }) : null;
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
        const dark = !editorial && item.tone === 'navy';
        const fill = dark ? p.primary : item.tone === 'mint' ? (ctx.board.palette === 'mono' ? p.tint : ctx.color('#e3f4ef')) :
          item.tone === 'blue' ? p.tint : p.paper;
        const xPad = space(13);
        const itemPad = space(9);
        const itemGap = space(5);
        const contrast = dark ? p.paper : p.primary;
        const monoWidth = Math.max(29, Math.min(width * .32, widthOf(item.mono, ctx.body) + 12));
        const hasMono = Boolean(item.mono);
        const indent = hasMono ? monoWidth + 9 : 0;
        const title = field(ctx, item.title, path + '.title', item.id, 'bento', width - xPad * 2 - indent,
          { size: 19, weight: 750, heading: true, color: contrast });
        const mono = hasMono ? field(ctx, item.mono, path + '.mono', item.id, 'bento', monoWidth - 6,
          { align: 'center', weight: 750, color: p.paper }) : null;
        const headHeight = Math.max(title.height, mono?.height || 0, 22);
        const items = item.items.map((entry, number) => {
          const text = fieldGetter(ctx, entry, path + '.items.' + number, 'bento', width - (xPad + itemPad) * 2);
          const content = compose([
            text('text', { heading: true, color: isCheck(entry) && ctx.checks ? p.checkInk : p.ink }),
            text('sub', subStyle(ctx, { color: isCheck(entry) && ctx.checks ? p.checkInk : p.muted }))
          ], 2);
          return card(ctx, width - xPad * 2, content, entry, {
            pad: itemPad, radius: editorial ? 0 : 5, stroke: editorial || ctx.compact ? p.border : fill
          });
        });
        const height = space(12) + headHeight + space(11) + items.reduce((sum, entry) => sum + entry.height + itemGap, 0);
        return {
          height,
          draw(x, y, h) {
            let content = editorial ? line(x, y, x + width, y, p.primary, 2.2) :
              surface(ctx, x, y, width, h, { fill, check: isCheck(item) });
            if (editorial && isCheck(item) && (ctx.checks || !ctx.forExport)) {
              content += tag('g', { class: 'check-overlay', display: ctx.checks ? undefined : 'none' },
                strokePath('M' + round(x) + ',' + round(y) + 'h' + round(width), p.checkBorder, '6 4', 2.2));
            }
            if (mono) {
              content += rect(x + xPad, y + space(12), monoWidth, mono.height, { rx: editorial ? 0 : 4, fill: dark ? p.secondary : p.accent });
              content += mono.draw(x + xPad + 3, y + space(12));
            }
            content += title.draw(x + xPad + indent, y + space(11));
            let top = y + space(17) + headHeight;
            for (const entry of items) {
              content += entry.draw(x + xPad, top);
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
      const pad = space(10);
      const text = fieldGetter(ctx, item, 'hybrid.diagramNodes.' + index, 'hybrid', cell - pad * 2);
      return card(ctx, cell, compose([text('title', headingStyle), text('sub', subStyle(ctx))], space(4)), item, { pad });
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
    const pad = space(8);
    const bandGap = space(12);
    const title = section(ctx, hybrid.tableTitle, 'hybrid.tableTitle', x, y, width);
    y = title.y;
    let markup = title.markup;
    const count = hybrid.rows.reduce((max, row) => Math.max(max, row.cells.length), hybrid.columns.length);
    const columns = Array.from({ length: count }, (_, index) => ({
      index, ...(hybrid.columns[index] || { label: '', key: '', widthWeight: 1, align: 'left' })
    }));
    for (const band of rowsOf(columns, Math.max(1, Math.floor(width / 82)))) {
      const minimum = 68;
      const maxWeight = Math.max(...band.map(column => column.widthWeight));
      const sum = band.reduce((total, column) => total + column.widthWeight / maxWeight, 0);
      const widths = band.map(column => minimum + (width - minimum * band.length) * (column.widthWeight / maxWeight) / sum);
      const head = band.map((column, index) => field(ctx, column.label,
        column.key ? 'hybrid.columns.' + column.index + '.label' : null, column.key, 'hybrid', widths[index] - pad * 2,
        { heading: true, color: p.paper, align: column.align, reserve: true }));

      function tableRow(cells, fill, border, check = false) {
        const height = Math.max(...cells.map(cell => cell.height)) + pad * 2;
        let left = x;
        markup += surface(ctx, x, y, width, height, { fill, stroke: border, check, radius: 0 });
        cells.forEach((cell, index) => {
          markup += cell.draw(left + pad, y + pad);
          if (index) markup += line(left, y, left, y + height, border, ctx.stroke);
          left += widths[index];
        });
        y += height;
      }

      tableRow(head, p.primary, p.secondary);
      for (const [index, row] of hybrid.rows.entries()) {
        const path = 'hybrid.rows.' + index;
        const group = field(ctx, row.group, path + '.group', row.id, 'hybrid', width - pad * 2,
          { weight: 750, color: p.primary, optional: true });
        if (group.height && band[0].index === 0) {
          const groupPad = space(5);
          const height = group.height + groupPad * 2;
          markup += rect(x, y, width, height, { fill: p.tint, stroke: p.border, 'stroke-width': ctx.stroke }) +
            group.draw(x + pad, y + groupPad);
          y += height;
        }
        const check = isCheck(row) && ctx.checks;
        const cells = band.map((column, cell) => field(ctx, row.cells[column.index],
          column.index < row.cells.length ? path + '.cells.' + column.index : null, row.id, 'hybrid', widths[cell] - pad * 2,
          { align: column.align, color: check ? p.checkInk : p.ink, reserve: true }));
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
    const pad = space(11);
    const textGap = space(4);
    const gap = space(9);
    const cycleGap = 22;
    const standard = (item, path, width) => {
      const text = fieldGetter(ctx, item, path, 'kpi', width - pad * 2);
      return card(ctx, width, compose([text('title', { heading: true }), text('sub', subStyle(ctx))], textGap), item, { pad });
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
      const text = fieldGetter(ctx, item, 'kpi.leftNotes.' + index, 'kpi', width - pad * 2);
      return card(ctx, width, text('text', { color: ctx.checks ? p.checkInk : p.ink }), item, { pad });
    });
    const rightGrid = drawGrid(kpi.rightBlocks, 1, rightX, top, width, gap, (item, index) => {
      const text = fieldGetter(ctx, item, 'kpi.rightBlocks.' + index, 'kpi', width - pad * 2);
      return card(ctx, width, compose([text('title', headingStyle), text('lines', subStyle(ctx))], textGap), item, { pad });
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
    const strip = drawGrid(kpi.kpis, 4, margin, stripTitle.y, inner, gap, (item, index, width) => {
      const pad = space(10);
      const text = fieldGetter(ctx, item, 'kpi.kpis.' + index, 'kpi', width - pad * 2);
      const dark = item.status === 'highlight';
      return card(ctx, width, compose([
        text('label', { color: dark ? p.paper : p.muted }),
        text('value', { ...headingStyle, size: 18, color: dark ? p.paper : isCheck(item) && ctx.checks ? p.checkInk : p.primary })
      ], textGap), item, { pad, fill: dark ? p.primary : p.tint });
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
    const text = fieldGetter(ctx, node, path, 'hierarchy', width - ctx.space(12) * 2);
    const check = isCheck(node) && ctx.checks;
    const fill = dark ? p.primary : node.tone === 'mint' ? (ctx.board.palette === 'mono' ? p.tint : ctx.color('#e3f4ef')) :
      node.tone === 'blue' || (node.tone === 'auto' && level === 1) ? p.tint : p.paper;
    const ink = dark ? p.paper : check ? p.checkInk : p.primary;
    const font = bound(node.font, ctx.compact ? headingStyle.size : BODY, 34);
    return card(ctx, width, compose([
      text('label', { heading: true, size: font, color: ink }),
      text('desc', subStyle(ctx, { color: dark ? p.paper : check ? p.checkInk : p.muted }))
    ], ctx.space(4)), node, { fill, radius: 5 });
  }

  function hierarchyBoxes(ctx, top) {
    const { direction, nodes } = ctx.board.hierarchy;
    const { margin, inner, space } = ctx;
    const levels = hierarchyLevels(nodes);
    const boxes = [];
    const place = (entry, x, y, width, artwork, height = artwork.height) => {
      const [dx, dy] = direction === 'pyramid' ? [0, 0] : entry.node.offset[direction];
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
      const minShare = levels.length >= 4 ? .44 : .54;
      for (const [level, entries] of levels.entries()) {
        for (const row of rowsOf(entries, 4)) {
          const gap = 18;
          const share = levels.length <= 1 ? 1 : minShare + (1 - minShare) * level / (levels.length - 1);
          const rowWidth = pyramid ? inner * share : inner;
          const maxWidth = (rowWidth - (row.length - 1) * gap) / row.length;
          const blocks = row.map(entry => {
            const width = direction === 'pyramid' && row.length === 1 ? maxWidth : bound(entry.node.w, Math.min(102, maxWidth), maxWidth);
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
          y += height + (pyramid ? 28 : 52);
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
    return { markup: rect(x - 2, y, w + 4, label.height, { rx: 2, fill: ctx.palette.paper }) + label.draw(x, y), y: y + label.height };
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
      wires += connector(ctx, points, p.accent, edge.dash, edge.arrow);
      const label = wireLabel(ctx, edge, index, points, top, occupied);
      labels += label.markup;
      bottom = Math.max(bottom, label.y, ...points.map(point => point[1]));
    }
    const nodes = boxes.map(box => {
      const draggable = ctx.editing && direction !== 'pyramid';
      return tag('g', {
        'data-draggable': draggable ? '1' : undefined,
        'data-node-id': draggable ? box.node.id : undefined
      }, box.artwork.draw(box.x, box.y, box.height));
    }).join('');
    return { markup: wires + nodes + labels, y: bottom };
  }

  const engines = {
    process: processEngine, matrix: matrixEngine, compare: compareEngine, cycle: cycleEngine,
    hierarchy: hierarchyEngine, hybrid: hybridEngine, kpi: kpiEngine, bento: bentoEngine
  };

  function renderBoardSVG(board, options = {}) {
    const ctx = context(board, options);
    const head = header(ctx);
    const body = engines[board.kind](ctx, head.y);
    const height = Math.ceil(body.y + ctx.margin);
    const backdrop = rect(0, 0, WIDTH, height, { fill: '#ffffff' });
    const title = ctx.checks ? board.title : board.title.replaceAll(MARK, '').trim() || '도식';
    const kicker = ctx.checks ? board.kicker : board.kicker.replaceAll(MARK, '').trim();
    const view = tag('svg', {
      xmlns: NS, version: '1.1', viewBox: '0,0,' + WIDTH + ',' + height, preserveAspectRatio: 'xMidYMin meet',
      role: 'img', 'aria-label': kicker ? kicker + ' · ' + title : title,
      'data-show-checks': options.forExport ? undefined : String(Boolean(ctx.checks)),
      'data-grayscale': options.forExport ? undefined : String(Boolean(options.grayscale))
    }, backdrop + tag('title', {}, escape(title)) + head.markup + body.markup);
    if (options.asString || !root.DOMParser) return view;
    return new root.DOMParser().parseFromString(view, 'image/svg+xml').documentElement;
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
    const expression = new RegExp('<(?:' + names.join('|') + ')(?=\\s|>)[^>]*>', 'g');
    return [...svg.matchAll(expression)].map(match => match[0]);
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
    if (tier === 'full') {
      if (minFontPt < 10) warnings.push('최소 글자가 10 pt 미만입니다. 글자 크기를 키워 주세요.');
      else if (minFontPt < 12) warnings.push('최소 글자가 12 pt 미만입니다.');
    } else if (minFontPt < SMALL_FONT_PT) {
      warnings.push('초소형 축소 시 가독성 위험 — 축소 고가독성 모드를 켜거나 항목을 줄여 주세요');
    }
    if (minStrokePt < .5) warnings.push('최소 선이 0.5 pt 미만입니다');
    return { widthMm, heightMm, pxW, pxH, minFontPt, minStrokePt, tier, warnings };
  }

  function exportArtwork(board, svgEl) {
    if (!Core.screenProject({ boards: [board] }).ok) {
      throw new Error('도식에 개인정보 형식 후보가 있습니다. 내용을 확인하세요.');
    }
    const showChecks = attribute(svgEl, 'data-show-checks');
    return renderBoardSVG(board, {
      asString: true, forExport: true,
      showChecks: showChecks === undefined || showChecks === null ? board.showChecks : showChecks === 'true',
      grayscale: attribute(svgEl, 'data-grayscale') === 'true'
    });
  }

  function sizedXML(artwork, width, height) {
    return '<?xml version="1.0" encoding="UTF-8"?>\n' +
      artwork.replace('<svg ', '<svg width="' + width + '" height="' + height + '" ');
  }

  function serializeSVGForExport(board, svgEl) {
    const artwork = exportArtwork(board, svgEl);
    const { vw, vh } = dimensions(artwork);
    return sizedXML(artwork, board.mm + 'mm', (board.mm * vh / vw).toFixed(3) + 'mm');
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

  async function exportBoardPNG(board, svgEl) {
    const artwork = exportArtwork(board, svgEl);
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
      return { blob: await pngWithDensity(png, board.dpi), widthPx, heightPx };
    } finally {
      URL.revokeObjectURL(url);
    }
  }

  Object.assign(Core, { renderBoardSVG, analyzePrintMetrics, serializeSVGForExport, exportBoardPNG });
})(typeof globalThis !== 'undefined' ? globalThis : window);
