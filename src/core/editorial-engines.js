(function (root) {
  'use strict';
  const Core = (root.DiffPlateCore = root.DiffPlateCore || {});

  function paletteTokens(ctx) {
    const p = ctx.palette;
    const isMono = ctx.board.palette === 'mono';
    return {
      primary: p.primary,
      secondary: p.secondary,
      accent: p.accent,
      tint: p.tint,
      headerTint: p.headerTint || p.tint,
      paper: p.paper,
      ink: p.ink,
      muted: p.muted,
      border: p.border,
      teal: ctx.color(isMono ? '#353535' : '#0F6E66'),
      crimson: ctx.color(isMono ? '#3B3B3B' : '#9E2A2B'),
      crimsonTint: ctx.color(isMono ? '#ECECEC' : '#FBECEC'),
      softBg: ctx.color(isMono ? '#F4F4F4' : '#F6F9FB'),
      emptyUnit: ctx.color(isMono ? '#DCDCDC' : '#D5E1EC')
    };
  }

  function tonePaint(ctx, tone) {
    const t = paletteTokens(ctx);
    if (tone === 'navy') return { fill: t.secondary, ink: t.paper, stroke: t.secondary, lightFill: t.headerTint };
    if (tone === 'blue') return { fill: t.primary, ink: t.paper, stroke: t.primary, lightFill: t.tint };
    if (tone === 'mint') return { fill: t.teal, ink: t.paper, stroke: t.teal, lightFill: ctx.color(ctx.board.palette === 'mono' ? '#EFEFEF' : '#E3F4F0') };
    if (tone === 'check') return { fill: ctx.palette.checkBg, ink: ctx.palette.checkInk, stroke: ctx.palette.checkBorder, lightFill: ctx.palette.checkBg };
    return { fill: t.headerTint, ink: t.secondary, stroke: t.border, lightFill: t.softBg };
  }

  function eSize(ctx, base, compactMax = 21) {
    if (ctx.compact) return Math.max(16, Math.min(compactMax, base));
    return Math.max(12, base);
  }

  function rawPx(ctx, base, compactCap = 4) {
    if (ctx.compact) return Math.max(ctx.body, Math.min(ctx.body + compactCap, Math.round(base * 1.15)));
    return Math.max(12, Math.round(base));
  }

  function sw(ctx, H, base) {
    const mult = Core.resolveBoardStrokeMultiplier?.(ctx.board) || 1;
    return H.round(ctx.compact ? Math.max(1.6, base * 1.15 * mult) : Math.max(0.8, base * mult));
  }

  function rawText(ctx, H, value, x, y, opts = {}) {
    const str = String(value ?? '');
    if (!str.trim()) return '';
    const size = rawPx(ctx, opts.size ?? 12, opts.compactCap ?? 4);
    const weight = opts.weight ?? 700;
    const role = opts.role || 'metric';
    const heading = Boolean(opts.heading);
    const fontInfo = H.resolveFieldFont(ctx, heading, weight, role);
    return H.tag('text', {
      x: H.round(x),
      y: H.round(y),
      'text-anchor': opts.anchor || 'start',
      class: fontInfo.textClass,
      'data-field-path': ctx.editing ? opts.path : undefined,
      'pointer-events': ctx.editing && opts.path ? 'all' : undefined,
      'font-size': size,
      'font-family': fontInfo.family,
      'font-weight': weight,
      fill: opts.color || ctx.palette.ink
    }, H.escape(str));
  }

  function drawRectHatch(ctx, H, x, y, w, h, color, step = 7) {
    if (w <= 2 || h <= 2) return '';
    const lines = [];
    const strokeW = sw(ctx, H, 1.0);
    for (let d = -h; d < w; d += step) {
      let x1 = x + d;
      let y1 = y + h;
      let x2 = x + d + h;
      let y2 = y;
      if (x1 < x) { y1 -= (x - x1); x1 = x; }
      if (x2 > x + w) { y2 += (x2 - (x + w)); x2 = x + w; }
      if (x2 - x1 > 0.5 && y1 - y2 > 0.5) {
        lines.push(H.line(x1, y1, x2, y2, color, strokeW));
      }
    }
    return lines.join('');
  }

  function drawTopRule(ctx, H) {
    const t = paletteTokens(ctx);
    const split = 112;
    return H.rect(0, 0, split, 5, { rx: 0, fill: t.primary }) +
      H.rect(split, 0, H.WIDTH - split, 5, { rx: 0, fill: t.secondary });
  }

  function renderEditorialHeader(ctx, H) {
    ctx.leading = Math.max(1.3, ctx.leading);
    const { board, margin, inner, space } = ctx;
    const t = paletteTokens(ctx);
    const topBar = drawTopRule(ctx, H);
    const startY = ctx.compact ? 14 : 16;

    // Skyline masthead: title left (68%) + big multiplier anchor right (32%)
    const isSkylineAnchor = board.kind === 'skyline' && !ctx.compact &&
      (board.skyline?.anchorValue?.trim() || board.skyline?.anchorSub?.trim());

    const titleAreaW = isSkylineAnchor ? Math.round(inner * 0.68) : inner;
    const kicker = H.field(ctx, board.kicker, 'kicker', board.id, board.kind, titleAreaW, {
      size: eSize(ctx, 12), weight: 750, color: t.primary, role: 'badge'
    });
    const title = H.field(ctx, board.title, 'title', board.id, board.kind, titleAreaW, {
      heading: true, size: eSize(ctx, 22, 20), weight: 800, color: t.secondary, role: 'header'
    });
    const leftBlock = H.compose([kicker, title], space(3));

    let rightMarkup = '';
    let blockH = leftBlock.height;
    if (isSkylineAnchor) {
      const sk = board.skyline;
      const rightX = margin + titleAreaW + 12;
      const rightW = inner - titleAreaW - 12;
      const aVal = H.field(ctx, sk.anchorValue, 'skyline.anchorValue', board.id, 'skyline', rightW - 12, {
        heading: true, size: eSize(ctx, 32), weight: 800, align: 'right', color: t.primary, role: 'metric'
      });
      const aSub = H.field(ctx, sk.anchorSub, 'skyline.anchorSub', board.id, 'skyline', rightW - 12, {
        size: eSize(ctx, 12), weight: 600, align: 'right', color: t.muted, optional: true
      });
      const rightComp = H.compose([aVal, aSub], 2);
      blockH = Math.max(blockH, rightComp.height);
      rightMarkup = H.line(rightX - 6, startY + 2, rightX - 6, startY + blockH, t.border, sw(ctx, H, 1.2)) +
        rightComp.draw(rightX + 6, startY + Math.max(0, (blockH - rightComp.height) / 2));
    }

    const ruleY = startY + blockH + space(9);
    const markup = topBar +
      leftBlock.draw(margin, startY + Math.max(0, (blockH - leftBlock.height) / 2)) +
      rightMarkup +
      H.line(margin, ruleY, H.WIDTH - margin, ruleY, t.secondary, sw(ctx, H, 1.6));
    return { y: ruleY + space(13), markup };
  }

  function drawHeroKpiStrip(ctx, H, kpis, engineName, y) {
    if (!Array.isArray(kpis) || !kpis.length) return { y, markup: '' };
    const { margin, inner, space } = ctx;
    const t = paletteTokens(ctx);
    const cols = ctx.compact ? Math.min(2, kpis.length) : Math.min(4, kpis.length);
    const gap = ctx.compact ? 14 : 16;
    const cellW = (inner - gap * (cols - 1)) / cols;
    const accentColors = [t.secondary, t.primary, t.teal, t.accent];
    let markup = '';
    const rows = H.rowsOf(kpis, cols);
    rows.forEach((rowItems, rIdx) => {
      const built = rowItems.map((kpi, cIdx) => {
        const idx = rIdx * cols + cIdx;
        const pfx = engineName + '.kpis.' + idx;
        const barColor = accentColors[idx % accentColors.length];
        const val = H.field(ctx, kpi.value, pfx + '.value', 'kpi-' + idx, engineName, cellW - 8, {
          heading: true, size: eSize(ctx, 34, 22), weight: 800, color: barColor, role: 'metric'
        });
        const lbl = H.field(ctx, kpi.label, pfx + '.label', 'kpi-' + idx, engineName, cellW - 8, {
          heading: true, size: eSize(ctx, 13), weight: 700, color: t.secondary
        });
        const sub = H.field(ctx, kpi.sub, pfx + '.sub', 'kpi-' + idx, engineName, cellW - 8, {
          size: eSize(ctx, 12), weight: 500, color: t.muted, optional: true
        });
        return { comp: H.compose([val, lbl, sub], 2), barColor };
      });
      const rowH = Math.max(...built.map(b => b.comp.height)) + 14;
      built.forEach((entry, cIdx) => {
        const x = margin + cIdx * (cellW + gap);
        markup += H.rect(x, y, cellW, 2.5, { rx: 0, fill: entry.barColor });
        markup += entry.comp.draw(x + 2, y + 8);
        if (cIdx > 0) {
          markup += H.line(x - gap / 2, y + 3, x - gap / 2, y + rowH - 2, t.border, sw(ctx, H, 1.0));
        }
      });
      y += rowH + (rIdx < rows.length - 1 ? space(10) : 0);
    });
    const ruleY = y + space(6);
    markup += H.line(margin, ruleY, H.WIDTH - margin, ruleY, t.border, sw(ctx, H, 1.0));
    return { y: ruleY + space(12), markup };
  }

  function drawEditorialColumns(ctx, H, items, basePath, engineName, y) {
    if (!Array.isArray(items) || !items.length) return { y, markup: '' };
    const { margin, inner, space } = ctx;
    const t = paletteTokens(ctx);
    const cols = ctx.compact ? Math.min(2, items.length) : Math.min(4, items.length);
    const gap = 12;
    const cellW = (inner - gap * (cols - 1)) / cols;
    const barPalette = [t.primary, t.secondary, t.teal, t.accent];
    let markup = '';
    const rows = H.rowsOf(items, cols);
    rows.forEach((rowItems, rIdx) => {
      const built = rowItems.map((col, cIdx) => {
        const idx = rIdx * cols + cIdx;
        const pfx = basePath + '.' + idx;
        const barColor = barPalette[idx % barPalette.length];
        const codeField = col.code
          ? H.field(ctx, col.code, pfx + '.code', 'col-' + idx, engineName, cellW - 6, {
              size: eSize(ctx, 12), weight: 800, color: barColor, role: 'badge'
            })
          : { height: 0, draw: () => '' };
        const titleField = H.field(ctx, col.title, pfx + '.title', 'col-' + idx, engineName, cellW - 6, {
          heading: true, size: eSize(ctx, 13), weight: 700, color: t.secondary
        });
        const bodyField = H.field(ctx, col.body, pfx + '.body', 'col-' + idx, engineName, cellW - 6, {
          size: eSize(ctx, 12), weight: 400, color: t.ink, optional: true
        });
        return { comp: H.compose([codeField, titleField, bodyField], 3), barColor };
      });
      const rowH = Math.max(...built.map(b => b.comp.height)) + 14;
      built.forEach((entry, cIdx) => {
        const x = margin + cIdx * (cellW + gap);
        markup += H.rect(x, y, cellW, 2.5, { rx: 0, fill: entry.barColor });
        markup += entry.comp.draw(x + 2, y + 8);
        if (cIdx > 0) {
          markup += H.line(x - gap / 2, y + 4, x - gap / 2, y + rowH - 2, t.border, sw(ctx, H, 1.0));
        }
      });
      y += rowH + (rIdx < rows.length - 1 ? space(10) : 0);
    });
    return { y, markup };
  }

  // =========================================================================
  // Engine 1: WATERFALL · Big Number + Drop Hatch + Ref Pin Bar
  // =========================================================================
  function waterfallEngine(ctx, y, H) {
    const wf = ctx.board.waterfall;
    const { margin, inner, space } = ctx;
    const t = paletteTokens(ctx);
    let markup = '';

    // 1. Top Hero KPIs
    const kpiRes = drawHeroKpiStrip(ctx, H, wf.kpis, 'waterfall', y);
    markup += kpiRes.markup;
    y = kpiRes.y;

    const hasBars = Array.isArray(wf.bars) && wf.bars.length > 0;
    const hasSegments = Array.isArray(wf.segments) && wf.segments.length > 0;
    const hasBridge = Boolean(wf.bridgeTop?.trim() || wf.bridgeLeft?.trim() || wf.bridgeRight?.trim());

    if (hasBars || hasSegments || hasBridge) {
      const stackedLayout = ctx.compact || !hasBars || wf.bars.length > 4;
      const leftW = stackedLayout || !(hasSegments || hasBridge) ? inner : Math.round((inner - 16) * 0.58);
      const midGap = stackedLayout ? 0 : 16;
      const rightX = stackedLayout ? margin : margin + leftW + midGap;
      const rightW = stackedLayout ? inner : inner - leftW - midGap;

      // Left Panel: Waterfall Drop Chart
      let leftY = y;
      let leftMarkup = '';
      if (hasBars) {
        if (wf.baselineLabel?.trim() || ctx.editing) {
          const bTitle = H.field(ctx, wf.baselineLabel, 'waterfall.baselineLabel', ctx.board.id, 'waterfall', leftW, {
            heading: true, size: eSize(ctx, 13), weight: 700, color: t.secondary, optional: true
          });
          if (bTitle.height) {
            leftMarkup += bTitle.draw(margin, leftY);
            leftY += bTitle.height + space(8);
          }
        }
        const plotTop = leftY + (ctx.compact ? 54 : 26);
        const plotH = ctx.compact ? 175 : 186;
        const plotBot = plotTop + plotH;
        const maxVal = Math.max(100, ...wf.bars.map(b => Number(b.value) || 0));
        const yOf = val => plotBot - (H.bound(Number(val) || 0, 0, maxVal) / maxVal) * plotH;

        // Gridlines (25, 50, 75, 100)
        for (const tick of [25, 50, 75, 100]) {
          if (tick > maxVal) continue;
          const gy = yOf(tick);
          leftMarkup += H.strokePath('M' + H.round(margin) + ',' + H.round(gy) + 'H' + H.round(margin + leftW), t.border, '3 4', sw(ctx, H, 1.0));
        }

        const n = wf.bars.length;
        const barGap = n >= 4 ? 14 : 22;
        const padX = 8;
        const barW = Math.max(36, (leftW - padX * 2 - barGap * (n - 1)) / n);
        const barColors = [t.secondary, t.primary, t.accent, t.teal];

        let maxLabelH = 0;
        const barMeta = wf.bars.map((bar, idx) => {
          const bx = margin + padX + idx * (barW + barGap);
          const val = H.bound(Number(bar.value) || 0, 0, maxVal);
          const topY = yOf(val);
          const bh = plotBot - topY;
          const fill = barColors[idx % barColors.length];
          const lbl = H.field(ctx, bar.label, 'waterfall.bars.' + idx + '.label', 'bar-' + idx, 'waterfall', barW + barGap - 4, {
            heading: true, size: eSize(ctx, 12), weight: 700, align: 'center', color: t.secondary
          });
          const sub = H.field(ctx, bar.sub, 'waterfall.bars.' + idx + '.sub', 'bar-' + idx, 'waterfall', barW + barGap - 4, {
            size: eSize(ctx, 12), weight: 400, align: 'center', color: t.muted, optional: true
          });
          const labelComp = H.compose([lbl, sub], 1);
          maxLabelH = Math.max(maxLabelH, labelComp.height);
          return { bar, idx, bx, val, topY, bh, fill, labelComp };
        });

        // Draw bars + drop hatch polygons + drop arrows + delta badges
        barMeta.forEach((m, idx) => {
          if (idx > 0) {
            const prev = barMeta[idx - 1];
            const dropTop = prev.topY;
            const dropBot = m.topY;
            if (dropBot > dropTop + 3) {
              // Dashed horizontal carryover from previous bar top
              leftMarkup += H.strokePath(
                'M' + H.round(prev.bx + barW) + ',' + H.round(dropTop) + 'H' + H.round(m.bx + barW),
                t.crimson, '4 3', sw(ctx, H, 1.2)
              );
              // Drop Hatch Polygon right above current bar
              const dropH = dropBot - dropTop;
              leftMarkup += H.rect(m.bx, dropTop, barW, dropH, {
                rx: 0, fill: t.crimsonTint, stroke: t.crimson, 'stroke-width': sw(ctx, H, 1.0), 'stroke-dasharray': '3 2'
              });
              leftMarkup += drawRectHatch(ctx, H, m.bx, dropTop, barW, dropH, t.crimson, 7);
              // Orthogonal drop arrow inside right margin of drop zone
              const ax = m.bx + barW - 8;
              if (dropH >= 14) {
                leftMarkup += H.line(ax, dropTop + 3, ax, dropBot - 7, t.crimson, sw(ctx, H, 1.6));
                leftMarkup += H.arrowHead([ax, dropTop + 3], [ax, dropBot - 2], t.crimson, 7.5, true);
              }
            }
            if (m.bar.delta?.trim()) {
              const badgeW = Math.min(barW + barGap - 2, Math.max(barW + 8, ctx.compact ? 90 : 68));
              const badgeX = H.bound(m.bx + barW / 2 - badgeW / 2, margin, margin + leftW - badgeW);
              const deltaField = H.field(ctx, m.bar.delta, 'waterfall.bars.' + idx + '.delta', 'bar-' + idx, 'waterfall', badgeW - 6, {
                size: eSize(ctx, 12), weight: 800, align: 'center', color: t.paper, role: 'badge'
              });
              const badgeH = deltaField.height + 4;
              const badgeY = Math.max(leftY, Math.min(dropTop, m.topY) - badgeH - 5);
              leftMarkup += H.rect(badgeX, badgeY, badgeW, badgeH, { rx: ctx.radius(2), fill: t.crimson });
              leftMarkup += deltaField.draw(badgeX + 3, badgeY + 2);
            }
          }

          // Main bar rect
          leftMarkup += H.rect(m.bx, m.topY, barW, m.bh, { rx: 0, fill: m.fill });

          // Bar value label (white inside tall bar, dark above short bar if no delta collision)
          const valText = m.val + '%';
          if (m.bh >= (ctx.compact ? 38 : 26)) {
            leftMarkup += rawText(ctx, H, valText, m.bx + barW / 2, m.topY + (ctx.compact ? 31 : 18), {
              path: 'waterfall.bars.' + idx + '.value', size: 13, weight: 800, anchor: 'middle', color: t.paper, role: 'metric'
            });
          } else {
            leftMarkup += rawText(ctx, H, valText, m.bx + barW / 2, m.topY - 5, {
              path: 'waterfall.bars.' + idx + '.value', size: 12, weight: 800, anchor: 'middle', color: t.secondary, role: 'metric'
            });
          }

          // Bottom axis label
          const lblW = barW + barGap - 4;
          leftMarkup += m.labelComp.draw(m.bx + barW / 2 - lblW / 2, plotBot + 7);
        });

        // Strong baseline
        leftMarkup += H.line(margin, plotBot, margin + leftW, plotBot, t.secondary, sw(ctx, H, 1.6));
        leftY = plotBot + 7 + maxLabelH + 4;
      }

      // Right Panel: 100% Stacked Bar + External Reference Pin + Concept Bridge
      let rightY = stackedLayout ? leftY + space(16) : y;
      let rightMarkup = '';
      if (hasSegments) {
        const sHead = H.compose([
          H.field(ctx, wf.stackedTitle, 'waterfall.stackedTitle', ctx.board.id, 'waterfall', rightW, {
            heading: true, size: eSize(ctx, 13), weight: 700, color: t.secondary, optional: true
          }),
          H.field(ctx, wf.stackedSub, 'waterfall.stackedSub', ctx.board.id, 'waterfall', rightW, {
            size: eSize(ctx, 12), weight: 400, color: t.muted, optional: true
          })
        ], 2);
        if (sHead.height) {
          rightMarkup += sHead.draw(rightX, rightY);
          rightY += sHead.height + space(8);
        }

        const totalSeg = Math.max(1, wf.segments.reduce((s, seg) => s + Math.max(0, Number(seg.value) || 0), 0));
        const hasPin = Number(wf.refPinValue) > 0 && Boolean(wf.refPinLabel?.trim());
        const pinSpace = hasPin ? (ctx.compact ? 52 : 30) : 4;
        const barY = rightY + pinSpace;
        const barH = ctx.compact ? 44 : 32;
        let curX = rightX;

        wf.segments.forEach(seg => {
          const segVal = Math.max(0, Number(seg.value) || 0);
          const segW = (segVal / totalSeg) * rightW;
          const paint = tonePaint(ctx, seg.tone);
          rightMarkup += H.rect(curX, barY, segW, barH, {
            rx: 0, fill: paint.fill, stroke: t.paper, 'stroke-width': sw(ctx, H, 1.0)
          });
          if (segW >= (ctx.compact ? 100 : 50)) {
            rightMarkup += rawText(ctx, H, Number((segVal * 100 / totalSeg).toFixed(1)) + '%', curX + segW / 2, barY + barH / 2 + 4.5, {
              size: 12, weight: 800, anchor: 'middle', color: paint.ink, role: 'metric'
            });
          }
          curX += segW;
        });

        // External Reference Pin Marker with white knockout badge (0 overlap)
        if (hasPin) {
          const pinFrac = H.bound(Number(wf.refPinValue) / 100, 0, 1);
          const pinX = rightX + pinFrac * rightW;
          const meas = H.textMeasure(rawPx(ctx, 12), ctx.face.titleStack, 800);
          const pillW = Math.min(rightW, Math.max(ctx.compact ? 130 : 96, Math.ceil(meas(wf.refPinLabel) + 18)));
          const pinLbl = H.field(ctx, wf.refPinLabel, 'waterfall.refPinLabel', ctx.board.id, 'waterfall', pillW - 8, {
            size: eSize(ctx, 12), weight: 800, align: 'center', color: t.secondary, role: 'badge'
          });
          const pillH = pinLbl.height + 4;
          const pillX = H.bound(pinX - pillW / 2, rightX, rightX + rightW - pillW);
          const pillY = barY - pillH - 9;
          rightMarkup += H.line(pinX, pillY + pillH, pinX, barY + 5, t.secondary, sw(ctx, H, 1.6));
          rightMarkup += H.line(pinX, barY + barH - 5, pinX, barY + barH + 5, t.secondary, sw(ctx, H, 1.6));
          rightMarkup += H.tag('polygon', {
            points: [pinX, barY - 1, pinX - 4, barY - 7, pinX + 4, barY - 7].map(H.round).join(','),
            fill: t.secondary
          });
          rightMarkup += H.rect(pillX, pillY, pillW, pillH, {
            rx: ctx.radius(2), fill: t.paper, stroke: t.secondary, 'stroke-width': sw(ctx, H, 1.3)
          });
          rightMarkup += pinLbl.draw(pillX + 4, pillY + 2);
        }

        // 2-col segment legend below stacked bar
        rightY = barY + barH + 12;
        const legCols = 2;
        const legGap = 8;
        const legW = (rightW - legGap) / legCols;
        const legRows = H.rowsOf(wf.segments, legCols);
        legRows.forEach((rowSegs, rIdx) => {
          const built = rowSegs.map((seg, cIdx) => {
            const idx = rIdx * legCols + cIdx;
            const paint = tonePaint(ctx, seg.tone);
            const f = H.field(ctx, seg.label, 'waterfall.segments.' + idx + '.label', 'seg-' + idx, 'waterfall', legW - (ctx.compact ? 116 : 61), {
              size: eSize(ctx, 12), weight: 600, color: t.ink
            });
            return { f, paint, val: seg.value };
          });
          const rowH = Math.max(...built.map(b => b.f.height)) + 4;
          built.forEach((entry, cIdx) => {
            const lx = rightX + cIdx * (legW + legGap);
            rightMarkup += H.rect(lx, rightY + 3, 10, 10, {
              rx: 0, fill: entry.paint.fill, stroke: entry.paint.stroke, 'stroke-width': sw(ctx, H, 1.0)
            });
            rightMarkup += entry.f.draw(lx + 14, rightY);
            rightMarkup += rawText(ctx, H, Number((entry.val * 100 / totalSeg).toFixed(1)) + '%', lx + legW - 2, rightY + rawPx(ctx, 12), {
              size: 12, weight: 700, anchor: 'end', color: t.secondary
            });
          });
          rightY += rowH + 3;
        });
      }

      // Concept Bridge Mini-Diagram (Top -> Left / Right)
      if (hasBridge) {
        rightY += space(8);
        rightMarkup += H.line(rightX, rightY, rightX + rightW, rightY, t.border, sw(ctx, H, 1.0));
        rightY += space(8);
        if (wf.bridgeTitle?.trim()) {
          const bt = H.field(ctx, wf.bridgeTitle, 'waterfall.bridgeTitle', ctx.board.id, 'waterfall', rightW, {
            heading: true, size: eSize(ctx, 12), weight: 700, color: t.primary
          });
          rightMarkup += bt.draw(rightX, rightY);
          rightY += bt.height + 6;
        }
        const topF = H.field(ctx, wf.bridgeTop, 'waterfall.bridgeTop', ctx.board.id, 'waterfall', rightW - 16, {
          heading: true, size: eSize(ctx, 12), weight: 700, align: 'center', color: t.paper
        });
        const topH = Math.max(26, topF.height + 10);
        rightMarkup += H.rect(rightX, rightY, rightW, topH, { rx: ctx.radius(3), fill: t.secondary });
        rightMarkup += topF.draw(rightX + 8, rightY + (topH - topF.height) / 2);

        const branchTop = rightY + topH;
        const branchMid = branchTop + 11;
        const branchBot = branchTop + 22;
        const halfGap = 10;
        const halfW = (rightW - halfGap) / 2;
        const leftCx = rightX + halfW / 2;
        const rightCx = rightX + halfW + halfGap + halfW / 2;
        const topCx = rightX + rightW / 2;

        rightMarkup += H.line(topCx, branchTop, topCx, branchMid, t.primary, sw(ctx, H, 1.5));
        rightMarkup += H.line(leftCx, branchMid, rightCx, branchMid, t.primary, sw(ctx, H, 1.5));
        rightMarkup += H.line(leftCx, branchMid, leftCx, branchBot - 4, t.primary, sw(ctx, H, 1.5));
        rightMarkup += H.arrowHead([leftCx, branchMid], [leftCx, branchBot], t.primary, 7, true);
        rightMarkup += H.line(rightCx, branchMid, rightCx, branchBot - 4, t.primary, sw(ctx, H, 1.5));
        rightMarkup += H.arrowHead([rightCx, branchMid], [rightCx, branchBot], t.primary, 7, true);

        const lF = H.field(ctx, wf.bridgeLeft, 'waterfall.bridgeLeft', ctx.board.id, 'waterfall', halfW - 12, {
          heading: true, size: eSize(ctx, 12), weight: 700, align: 'center', color: t.secondary
        });
        const rF = H.field(ctx, wf.bridgeRight, 'waterfall.bridgeRight', ctx.board.id, 'waterfall', halfW - 12, {
          heading: true, size: eSize(ctx, 12), weight: 700, align: 'center', color: t.secondary
        });
        const leafH = Math.max(26, lF.height + 10, rF.height + 10);
        rightMarkup += H.rect(rightX, branchBot, halfW, leafH, {
          rx: ctx.radius(3), fill: t.tint, stroke: t.primary, 'stroke-width': sw(ctx, H, 1.2)
        });
        rightMarkup += lF.draw(rightX + 6, branchBot + (leafH - lF.height) / 2);
        rightMarkup += H.rect(rightX + halfW + halfGap, branchBot, halfW, leafH, {
          rx: ctx.radius(3), fill: t.tint, stroke: t.primary, 'stroke-width': sw(ctx, H, 1.2)
        });
        rightMarkup += rF.draw(rightX + halfW + halfGap + 6, branchBot + (leafH - rF.height) / 2);
        rightY = branchBot + leafH + 4;
      }

      if (!stackedLayout && hasBars && (hasSegments || hasBridge)) {
        const divH = Math.max(leftY, rightY) - y;
        markup += H.line(margin + leftW + midGap / 2, y, margin + leftW + midGap / 2, y + divH, t.border, sw(ctx, H, 1.0));
      }
      markup += leftMarkup + rightMarkup;
      y = Math.max(leftY, rightY) + space(12);
    }

    // 3. Bottom 4-col Borderless Editorial Rule Grid
    if (Array.isArray(wf.columns) && wf.columns.length) {
      markup += H.line(margin, y, H.WIDTH - margin, y, t.border, sw(ctx, H, 1.0));
      y += space(10);
      const colRes = drawEditorialColumns(ctx, H, wf.columns, 'waterfall.columns', 'waterfall', y);
      markup += colRes.markup;
      y = colRes.y;
    }

    return { markup, y };
  }

  // =========================================================================
  // Engine 2: SLOPE · Unified Slopegraph + Threshold Crossing + Waffle Matrix
  // =========================================================================
  function slopeEngine(ctx, y, H) {
    const sl = ctx.board.slope;
    const { margin, inner, space } = ctx;
    const t = paletteTokens(ctx);
    let markup = '';

    const stacked = ctx.compact;
    const leftW = stacked ? inner : Math.round((inner - 16) * 0.618);
    const midGap = stacked ? 0 : 16;
    const rightX = stacked ? margin : margin + leftW + midGap;
    const rightW = stacked ? inner : inner - leftW - midGap;

    const years = Array.isArray(sl.years) && sl.years.length ? sl.years : ['1기', '2기', '3기'];
    const series = Array.isArray(sl.series) ? sl.series : [];

    // Left Panel: Multi-series Slopegraph + Raw Fraction Table
    let leftY = y;
    let leftMarkup = '';
    if (series.length) {
      // Top legend with delta badges
      series.forEach((sr, sIdx) => {
        const paint = tonePaint(ctx, sr.tone);
        const badgeW = sr.delta?.trim() ? (ctx.compact ? 192 : 92) : 0;
        const nameW = leftW - 22 - (badgeW ? badgeW + 8 : 0);
        const nameF = H.field(ctx, sr.name, 'slope.series.' + sIdx + '.name', 'sr-' + sIdx, 'slope', nameW, {
          heading: true, size: eSize(ctx, 13), weight: 700, color: t.secondary
        });
        const deltaF = sr.delta?.trim()
          ? H.field(ctx, sr.delta, 'slope.series.' + sIdx + '.delta', 'sr-' + sIdx, 'slope', badgeW - 6, {
              size: eSize(ctx, 12), weight: 800, align: 'center', color: t.paper, role: 'badge'
            })
          : { height: 0, draw: () => '' };
        const rowH = Math.max(nameF.height, deltaF.height + 4, 20);
        // Line swatch (solid for 0, dashed for 1+)
        leftMarkup += H.strokePath(
          'M' + H.round(margin) + ',' + H.round(leftY + rowH / 2) + 'H' + H.round(margin + 16),
          paint.fill, sIdx === 0 ? undefined : (sIdx === 1 ? '6 3' : '2 3'), sw(ctx, H, 3.0)
        );
        leftMarkup += nameF.draw(margin + 22, leftY + (rowH - nameF.height) / 2);
        if (badgeW && deltaF.height) {
          const bx = margin + leftW - badgeW;
          const by = leftY + (rowH - deltaF.height - 4) / 2;
          leftMarkup += H.rect(bx, by, badgeW, deltaF.height + 4, { rx: ctx.radius(2), fill: paint.fill });
          leftMarkup += deltaF.draw(bx + 3, by + 2);
        }
        leftY += rowH + 5;
      });

      leftY += 6;
      const plotTop = leftY + 12;
      const plotH = ctx.compact ? 190 : 196;
      const plotBot = plotTop + plotH;
      const padL = ctx.compact ? 102 : 51;
      const padR = ctx.compact ? 102 : 51;
      const plotX0 = margin + padL;
      const plotX1 = margin + leftW - padR;
      const colStep = years.length > 1 ? (plotX1 - plotX0) / (years.length - 1) : 0;
      const xAt = idx => years.length > 1 ? plotX0 + idx * colStep : (plotX0 + plotX1) / 2;

      const allVals = series.flatMap(s => s.values || []).filter(Number.isFinite);
      const threshVal = sl.threshold && Number.isFinite(sl.threshold.value) ? sl.threshold.value : null;
      const rawMax = Math.max(60, ...allVals, threshVal ?? 0);
      const maxVal = Math.min(100, Math.ceil((rawMax + 8) / 10) * 10);
      const yOf = v => plotBot - (H.bound(Number(v) || 0, 0, maxVal) / maxVal) * plotH;

      // Vertical time-point guide axes
      years.forEach((_, yIdx) => {
        const vx = xAt(yIdx);
        leftMarkup += H.line(vx, plotTop, vx, plotBot, t.border, sw(ctx, H, 1.1));
      });
      // Base horizontal rule
      leftMarkup += H.line(margin, plotBot, margin + leftW, plotBot, t.secondary, sw(ctx, H, 1.4));

      // Threshold dashed line (deep teal)
      if (threshVal !== null) {
        const ty = yOf(threshVal);
        leftMarkup += H.strokePath(
          'M' + H.round(margin) + ',' + H.round(ty) + 'H' + H.round(margin + leftW),
          t.teal, '6 4', sw(ctx, H, 1.6)
        );
        if (sl.threshold.label?.trim()) {
          const tW = Math.min(leftW - 12, ctx.compact ? 190 : 104);
          const tF = H.field(ctx, sl.threshold.label, 'slope.threshold.label', ctx.board.id, 'slope', tW - 8, {
            size: eSize(ctx, 12), weight: 800, align: 'left', color: t.teal, role: 'badge'
          });
          const boxH = tF.height + 2;
          const boxY = Math.max(plotTop - 10, ty - boxH - 3);
          leftMarkup += H.rect(margin + 2, boxY, tW, boxH, { rx: 0, fill: t.paper });
          leftMarkup += tF.draw(margin + 5, boxY + 1);
        }
      }

      // Draw slope lines + threshold crossing diamond pins
      series.forEach((sr, sIdx) => {
        const paint = tonePaint(ctx, sr.tone);
        const vals = (sr.values || []).slice(0, years.length);
        if (vals.length < 1) return;
        const pts = vals.map((v, idx) => [xAt(idx), yOf(v)]);
        const dash = sIdx === 0 ? undefined : (sIdx === 1 ? '7 3' : '3 3');
        if (pts.length >= 2) {
          leftMarkup += H.polyline(pts, paint.fill, dash, sw(ctx, H, 3.2));
        }
        // Mathematical threshold intersection diamond pin
        if (threshVal !== null) {
          for (let k = 0; k < vals.length - 1; k++) {
            const v0 = vals[k], v1 = vals[k + 1];
            if ((v0 - threshVal) * (v1 - threshVal) <= 0 && v0 !== v1) {
              const frac = (threshVal - v0) / (v1 - v0);
              if (frac > 0 && frac < 1) {
                const cx = xAt(k) + frac * (xAt(k + 1) - xAt(k));
                const cy = yOf(threshVal);
                const r = 6;
                leftMarkup += H.tag('polygon', {
                  points: [cx, cy - r, cx + r, cy, cx, cy + r, cx - r, cy].map(H.round).join(','),
                  fill: t.teal, stroke: t.paper, 'stroke-width': sw(ctx, H, 1.5)
                });
              }
            }
          }
        }
        // Point markers
        pts.forEach(([px, py]) => {
          if (sIdx === 0) {
            leftMarkup += H.rect(px - 4, py - 4, 8, 8, {
              rx: ctx.radius(4), fill: paint.fill, stroke: t.paper, 'stroke-width': sw(ctx, H, 1.3)
            });
          } else {
            leftMarkup += H.tag('circle', {
              cx: H.round(px), cy: H.round(py), r: 4.5,
              fill: t.paper, stroke: paint.fill, 'stroke-width': sw(ctx, H, 2.2)
            });
          }
        });
      });

      // Collision-free direct value labels at each time column
      const minLblGap = ctx.compact ? 35 : 18;
      years.forEach((_, yIdx) => {
        const colEntries = series
          .map((sr, sIdx) => ({
            sIdx,
            val: sr.values?.[yIdx],
            paint: tonePaint(ctx, sr.tone),
            y: Number.isFinite(sr.values?.[yIdx]) ? yOf(sr.values[yIdx]) : null
          }))
          .filter(e => e.y !== null)
          .sort((a, b) => a.y - b.y);
        const vx = xAt(yIdx);
        const isFirst = yIdx === 0;
        const isLast = yIdx === years.length - 1;
        const size = rawPx(ctx, 12);
        const bottom = plotBot - size / 3;
        let prevY = plotTop - minLblGap + size;
        colEntries.forEach((entry, idx) => {
          const anchor = isFirst ? 'end' : isLast ? 'start' : 'middle';
          const lx = isFirst ? vx - 8 : isLast ? vx + 8 : vx;
          const offset = isFirst || isLast ? size / 3 : idx === 0 ? -10 : size + 10;
          const lastAllowed = bottom - (colEntries.length - idx - 1) * minLblGap;
          const clampedY = Math.min(lastAllowed, Math.max(prevY + minLblGap, entry.y + offset));
          prevY = clampedY;
          const w = Math.ceil(H.textMeasure(size, ctx.face.titleStack, 800)(entry.val + '%')) + 4;
          const x0 = isFirst ? lx - w : isLast ? lx : lx - w / 2;
          leftMarkup += H.rect(x0, clampedY - size, w, size * 1.28, { fill: t.paper });
          leftMarkup += rawText(ctx, H, entry.val + '%', lx, clampedY, {
            path: 'slope.series.' + entry.sIdx + '.values.' + yIdx, size: 12, weight: 800, anchor, color: entry.paint.fill, role: 'metric'
          });
        });
      });

      // Year labels below axis
      let maxYrH = 0;
      const yrW = years.length > 1 ? Math.min(colStep - 4, 84) : leftW;
      years.forEach((yr, yIdx) => {
        const vx = xAt(yIdx);
        const f = H.field(ctx, yr, 'slope.years.' + yIdx, 'yr-' + yIdx, 'slope', yrW, {
          heading: true, size: eSize(ctx, 12), weight: 800, align: 'center', color: t.secondary
        });
        leftMarkup += f.draw(vx - yrW / 2, plotBot + 6);
        maxYrH = Math.max(maxYrH, f.height);
      });
      leftY = plotBot + 6 + maxYrH + 8;

      // Aligned raw fractions table
      const hasFractions = series.some(sr => Array.isArray(sr.fractions) && sr.fractions.some(f => f?.trim()));
      if (hasFractions) {
        leftMarkup += H.line(margin, leftY, margin + leftW, leftY, t.border, sw(ctx, H, 1.0));
        leftY += 6;
        const fracCellW = years.length > 1 ? Math.min(colStep - 2, ctx.compact ? 166 : 78) : 90;
        series.forEach((sr, sIdx) => {
          const paint = tonePaint(ctx, sr.tone);
          const fItems = years.map((_, yIdx) => {
            const val = sr.fractions?.[yIdx] ?? '';
            return H.field(ctx, val, 'slope.series.' + sIdx + '.fractions.' + yIdx, 'fr-' + sIdx + '-' + yIdx, 'slope', fracCellW, {
              size: eSize(ctx, 12), weight: 600, align: 'center', color: t.muted, optional: true
            });
          });
          const rowH = Math.max(18, ...fItems.map(f => f.height));
          leftMarkup += H.rect(margin + 2, leftY + (rowH - 8) / 2, 8, 8, { rx: 0, fill: paint.fill });
          fItems.forEach((f, yIdx) => {
            if (f.height) leftMarkup += f.draw(xAt(yIdx) - fracCellW / 2, leftY + (rowH - f.height) / 2);
          });
          leftY += rowH + 4;
        });
        leftMarkup += H.line(margin, leftY, margin + leftW, leftY, t.border, sw(ctx, H, 1.0));
        leftY += 4;
      }
    }

    // Right Panel: Big N/M + Sharp Waffle Unit Matrix
    let rightY = stacked ? leftY + space(16) : y;
    let rightMarkup = '';
    const wf = sl.waffle || {};
    const hasWaffle = Boolean(wf.title?.trim() || wf.bigValue?.trim() || (wf.total || 0) > 0);
    if (hasWaffle) {
      const boxPad = 12;
      const contentW = rightW - boxPad * 2;
      const startRY = rightY;
      rightY += 10;

      // Title + badge row
      const badgeW = wf.badge?.trim() ? (ctx.compact ? 155 : 72) : 0;
      const titleW = contentW - (badgeW ? badgeW + 6 : 0);
      const wTitle = H.field(ctx, wf.title, 'slope.waffle.title', ctx.board.id, 'slope', titleW, {
        heading: true, size: eSize(ctx, 13), weight: 700, color: t.secondary, optional: true
      });
      const wBadge = wf.badge?.trim()
        ? H.field(ctx, wf.badge, 'slope.waffle.badge', ctx.board.id, 'slope', badgeW - 6, {
            size: eSize(ctx, 12), weight: 800, align: 'center', color: t.paper, role: 'badge'
          })
        : { height: 0, draw: () => '' };
      const headRowH = Math.max(wTitle.height, wBadge.height + 4);
      if (headRowH > 0) {
        rightMarkup += wTitle.draw(rightX + boxPad, rightY + (headRowH - wTitle.height) / 2);
        if (badgeW && wBadge.height) {
          const bx = rightX + rightW - boxPad - badgeW;
          rightMarkup += H.rect(bx, rightY, badgeW, wBadge.height + 4, { rx: ctx.radius(2), fill: t.teal });
          rightMarkup += wBadge.draw(bx + 3, rightY + 2);
        }
        rightY += headRowH + 6;
      }

      // Big N/M Hero Number
      if (wf.bigValue?.trim() || ctx.editing) {
        const bigF = H.field(ctx, wf.bigValue, 'slope.waffle.bigValue', ctx.board.id, 'slope', contentW, {
          heading: true, size: eSize(ctx, 34, 22), weight: 800, color: t.primary, role: 'metric', optional: true
        });
        if (bigF.height) {
          rightMarkup += bigF.draw(rightX + boxPad, rightY);
          rightY += bigF.height + 8;
        }
      }

      // Sharp Waffle Unit Grid
      const total = Math.max(0, Math.min(100, Number(wf.total) || 0));
      const filled = Math.max(0, Math.min(total, Number(wf.filled) || 0));
      const cols = Math.max(1, Math.min(12, Number(wf.cols) || 4));
      if (total > 0) {
        const gridGap = 5;
        const unitW = (contentW - gridGap * (cols - 1)) / cols;
        const unitH = Math.max(24, Math.min(42, Math.round(unitW)));
        const rowsCount = Math.ceil(total / cols);
        for (let i = 0; i < total; i++) {
          const r = Math.floor(i / cols);
          const c = i % cols;
          const ux = rightX + boxPad + c * (unitW + gridGap);
          const uy = rightY + r * (unitH + gridGap);
          const isFilled = i < filled;
          rightMarkup += H.rect(ux, uy, unitW, unitH, {
            rx: 0,
            fill: isFilled ? (i === filled - 1 && filled === total ? t.teal : t.primary) : t.tint,
            stroke: isFilled ? 'none' : t.border,
            'stroke-width': isFilled ? undefined : sw(ctx, H, 1.0)
          });
          if (wf.numbered !== false && unitW >= 24 && !ctx.compact) {
            rightMarkup += rawText(ctx, H, String(i + 1).padStart(2, '0'), ux + unitW / 2, uy + unitH / 2 + 4.5, {
              size: 12, weight: 700, anchor: 'middle', color: isFilled ? t.paper : t.muted, role: 'badge'
            });
          }
        }
        rightY += rowsCount * (unitH + gridGap) - gridGap + 12;
      }

      // Summary & Note
      const sumComp = H.compose([
        H.field(ctx, wf.summary, 'slope.waffle.summary', ctx.board.id, 'slope', contentW, {
          heading: true, size: eSize(ctx, 12), weight: 700, color: t.secondary, optional: true
        }),
        H.field(ctx, wf.note, 'slope.waffle.note', ctx.board.id, 'slope', contentW, {
          size: eSize(ctx, 12), weight: 400, color: t.muted, optional: true
        })
      ], 3);
      if (sumComp.height) {
        rightMarkup += H.line(rightX + boxPad, rightY - 4, rightX + rightW - boxPad, rightY - 4, t.border, sw(ctx, H, 1.0));
        rightMarkup += sumComp.draw(rightX + boxPad, rightY + 2);
        rightY += sumComp.height + 12;
      }

      const panelH = Math.max(rightY - startRY, !stacked ? leftY - y : 0);
      rightMarkup = H.rect(rightX, startRY, rightW, panelH, {
        rx: ctx.radius(4), fill: t.softBg, stroke: t.border, 'stroke-width': sw(ctx, H, 1.1)
      }) + H.rect(rightX, startRY, rightW, 3.5, { rx: 0, fill: t.primary }) + rightMarkup;
      rightY = startRY + panelH;
    }

    markup += leftMarkup + rightMarkup;
    y = Math.max(leftY, rightY) + space(10);

    // Footnote
    if (sl.footnote?.trim()) {
      const fn = H.field(ctx, sl.footnote, 'slope.footnote', ctx.board.id, 'slope', inner, {
        size: eSize(ctx, 12), weight: 400, color: t.muted
      });
      markup += fn.draw(margin, y);
      y += fn.height + 2;
    }

    return { markup, y };
  }

  // =========================================================================
  // Engine 3: SKYLINE · Stepped Skyline Peak Wave + Cohort Strata Cross-Section
  // =========================================================================
  function skylineEngine(ctx, y, H) {
    const sk = ctx.board.skyline;
    const { margin, inner, space } = ctx;
    const t = paletteTokens(ctx);
    let markup = '';

    // Compact mode anchor banner (in 160mm normal, anchor is already in editorialHeader!)
    if (ctx.compact && (sk.anchorValue?.trim() || sk.anchorSub?.trim())) {
      const aVal = H.field(ctx, sk.anchorValue, 'skyline.anchorValue', ctx.board.id, 'skyline', inner - 16, {
        heading: true, size: eSize(ctx, 26, 22), weight: 800, color: t.primary, role: 'metric', optional: true
      });
      const aSub = H.field(ctx, sk.anchorSub, 'skyline.anchorSub', ctx.board.id, 'skyline', inner - 16, {
        size: eSize(ctx, 12), weight: 600, color: t.muted, optional: true
      });
      const aComp = H.compose([aVal, aSub], 2);
      const aH = aComp.height + 14;
      markup += H.rect(margin, y, inner, aH, { rx: 0, fill: t.tint, stroke: t.primary, 'stroke-width': sw(ctx, H, 1.2) });
      markup += aComp.draw(margin + 8, y + 7);
      y += aH + space(10);
    }

    const points = Array.isArray(sk.points) ? sk.points : [];
    const peakSet = new Set(Array.isArray(sk.peakIndices) ? sk.peakIndices : []);
    const strata = Array.isArray(sk.strataItems) ? sk.strataItems : [];
    const links = Array.isArray(sk.leadLagLinks) ? sk.leadLagLinks : [];

    // Unit label
    if (sk.unitLabel?.trim()) {
      const uLbl = H.field(ctx, sk.unitLabel, 'skyline.unitLabel', ctx.board.id, 'skyline', inner, {
        heading: true, size: eSize(ctx, 13), weight: 700, color: t.secondary
      });
      markup += uLbl.draw(margin, y);
      y += uLbl.height + space(6);
    }

    const stepCentersX = [];
    let skylineAxisY = y;

    if (points.length) {
      const bracketSpace = sk.peakBracketLabel?.trim() ? (ctx.compact ? 42 : 34) : 14;
      const plotTop = y + bracketSpace;
      const plotH = ctx.compact ? 210 : 170;
      const plotBot = plotTop + plotH;
      const colW = inner / points.length;
      const maxVal = Math.max(1, ...points.map(p => Number(p.value) || 0), Number(sk.baselineValue) || 0);
      const yOf = val => plotBot - (H.bound(Number(val) || 0, 0, maxVal) / maxVal) * (plotH - 22);

      // Build stepped skyline area polygon
      const areaPts = [[margin, plotBot]];
      const topContour = [];
      points.forEach((pt, idx) => {
        const x0 = margin + idx * colW;
        const x1 = x0 + colW;
        const py = yOf(pt.value);
        areaPts.push([x0, py], [x1, py]);
        topContour.push([x0, py], [x1, py]);
        stepCentersX.push((x0 + x1) / 2);
      });
      areaPts.push([margin + inner, plotBot]);

      // Base stepped area fill
      markup += H.tag('polygon', {
        points: areaPts.map(([px, py]) => H.round(px) + ',' + H.round(py)).join(','),
        fill: t.tint
      });

      // Peak columns: highlighted tint + diagonal hatch + vertical architectural step dividers
      let peakMinIdx = Infinity;
      let peakMaxIdx = -1;
      let peakMinY = plotBot;
      points.forEach((pt, idx) => {
        const x0 = margin + idx * colW;
        const py = yOf(pt.value);
        const h = plotBot - py;
        if (peakSet.has(idx)) {
          peakMinIdx = Math.min(peakMinIdx, idx);
          peakMaxIdx = Math.max(peakMaxIdx, idx);
          peakMinY = Math.min(peakMinY, py);
          markup += H.rect(x0, py, colW, h, { rx: 0, fill: t.headerTint });
          markup += drawRectHatch(ctx, H, x0, py, colW, h, t.primary, 7);
          markup += H.rect(x0, py, colW, 4, { rx: 0, fill: t.primary });
        }
        if (idx > 0) {
          const prevPy = yOf(points[idx - 1].value);
          markup += H.line(x0, Math.min(py, prevPy), x0, plotBot, t.paper, sw(ctx, H, 1.0));
        }
      });

      // Continuous thick stepped top skyline ridge
      markup += H.polyline(topContour, t.secondary, undefined, sw(ctx, H, 2.6));

      // Baseline dashed reference line (deep teal)
      const baseVal = Number(sk.baselineValue) || 0;
      if (baseVal > 0) {
        const by = yOf(baseVal);
        markup += H.strokePath(
          'M' + H.round(margin) + ',' + H.round(by) + 'H' + H.round(margin + inner),
          t.teal, '6 4', sw(ctx, H, 1.6)
        );
        if (sk.baselineLabel?.trim()) {
          const bLblW = Math.min(inner * 0.42, ctx.compact ? 210 : 148);
          const bField = H.field(ctx, sk.baselineLabel, 'skyline.baselineLabel', ctx.board.id, 'skyline', bLblW - 8, {
            size: eSize(ctx, 12), weight: 800, align: 'left', color: t.teal, role: 'badge'
          });
          // Place on left side if peak is middle/right, else right side
          const placeLeft = peakMinIdx >= 2 || !Number.isFinite(peakMinIdx);
          const bx = placeLeft ? margin + 4 : margin + inner - bLblW - 4;
          const bBoxH = bField.height + 2;
          const byBox = by + 3 + bBoxH < plotBot ? by + 3 : by - bBoxH - rawPx(ctx, 12) - 12;
          markup += H.rect(bx, byBox, bLblW, bBoxH, { rx: 0, fill: t.paper });
          markup += bField.draw(bx + 4, byBox + 1);
        }
      }

      // Top Peak Bracket
      if (Number.isFinite(peakMinIdx) && peakMaxIdx >= peakMinIdx && sk.peakBracketLabel?.trim()) {
        const bx0 = margin + peakMinIdx * colW + 2;
        const bx1 = margin + (peakMaxIdx + 1) * colW - 2;
        const bracketY = Math.max(y + (ctx.compact ? 28 : 22), peakMinY - 22);
        markup += H.polyline(
          [[bx0, bracketY + 7], [bx0, bracketY], [bx1, bracketY], [bx1, bracketY + 7]],
          t.primary, undefined, sw(ctx, H, 1.6)
        );
        const brW = Math.min(inner - 8, Math.max(bx1 - bx0 + 24, ctx.compact ? 300 : 210));
        const brX = H.bound((bx0 + bx1) / 2 - brW / 2, margin + 4, margin + inner - brW - 4);
        const brField = H.field(ctx, sk.peakBracketLabel, 'skyline.peakBracketLabel', ctx.board.id, 'skyline', brW - 8, {
          size: eSize(ctx, 12), weight: 800, align: 'center', color: t.paper, role: 'badge'
        });
        const brH = brField.height + 4;
        const brY = Math.max(y, bracketY - brH - 3);
        markup += H.rect(brX, brY, brW, brH, { rx: ctx.radius(2), fill: t.primary });
        markup += brField.draw(brX + 4, brY + 2);
      }

      // Summit integer values + bottom axis labels
      let maxTickH = 0;
      points.forEach((pt, idx) => {
        const cx = stepCentersX[idx];
        const py = yOf(pt.value);
        const isPeak = peakSet.has(idx);
        markup += rawText(ctx, H, String(pt.value), cx, py - 5, {
          path: 'skyline.points.' + idx + '.value', size: isPeak ? 13 : 12, weight: 800, anchor: 'middle',
          color: isPeak ? t.primary : t.secondary, role: 'metric'
        });
        const showTick = !ctx.compact || points.length <= 6 || idx === points.length - 1 || (idx % 2 === 0 && idx < points.length - 2);
        if (showTick) {
          const tickW = ctx.compact && points.length > 6 ? colW * 1.9 : colW - 2;
          const lbl = H.field(ctx, pt.label, 'skyline.points.' + idx + '.label', 'pt-' + idx, 'skyline', tickW, {
            size: eSize(ctx, 12), weight: isPeak ? 800 : 600, align: 'center',
            color: isPeak ? t.primary : t.muted
          });
          const tx = H.bound(cx - tickW / 2, margin, margin + inner - tickW);
          markup += lbl.draw(tx, plotBot + 6);
          maxTickH = Math.max(maxTickH, lbl.height);
        }
      });

      markup += H.line(margin, plotBot, margin + inner, plotBot, t.secondary, sw(ctx, H, 1.8));
      skylineAxisY = plotBot + 6 + maxTickH + 4;
      y = skylineAxisY;
    }

    // Lead-Lag Corridor + Cohort Strata Cross-Section
    if (strata.length) {
      const hasLinks = !ctx.compact && links.length > 0 && stepCentersX.length > 0;
      const corridorH = hasLinks ? 34 : space(10);
      const strataTop = y + corridorH;

      let sY = strataTop;
      if (sk.strataTitle?.trim()) {
        const sTitle = H.field(ctx, sk.strataTitle, 'skyline.strataTitle', ctx.board.id, 'skyline', inner, {
          heading: true, size: eSize(ctx, 13), weight: 700, color: t.secondary
        });
        markup += sTitle.draw(margin, sY);
        sY += sTitle.height + 6;
      }

      const sCols = ctx.compact ? 1 : Math.min(4, strata.length);
      const sGap = 10;
      const sW = (inner - sGap * (sCols - 1)) / sCols;
      const strataBoxes = [];
      const sRows = H.rowsOf(strata, sCols);
      sRows.forEach((rowItems, rIdx) => {
        const built = rowItems.map((st, cIdx) => {
          const idx = rIdx * sCols + cIdx;
          const pfx = 'skyline.strataItems.' + idx;
          const innerW = sW - 18;
          const valW = st.value?.trim() ? (ctx.compact ? 84 : 52) : 0;
          const cLbl = H.field(ctx, st.cohort, pfx + '.cohort', 'st-' + idx, 'skyline', innerW - valW, {
            size: eSize(ctx, 12), weight: 700, color: st.highlight ? t.primary : t.muted, role: 'badge', optional: true
          });
          const sLbl = H.field(ctx, st.label, pfx + '.label', 'st-' + idx, 'skyline', innerW - valW, {
            heading: true, size: eSize(ctx, 13), weight: 700, color: t.secondary
          });
          const vLbl = st.value?.trim()
            ? H.field(ctx, st.value, pfx + '.value', 'st-' + idx, 'skyline', valW, {
                heading: true, size: eSize(ctx, 14), weight: 800, align: 'right', color: st.highlight ? t.primary : t.secondary, role: 'metric'
              })
            : { height: 0, draw: () => '' };
          return { st, idx, leftComp: H.compose([cLbl, sLbl], 2), vLbl, valW };
        });
        const rowH = Math.max(46, ...built.map(b => Math.max(b.leftComp.height, b.vLbl.height) + 14));
        built.forEach((entry, cIdx) => {
          const sx = margin + cIdx * (sW + sGap);
          const hl = entry.st.highlight;
          markup += H.rect(sx, sY, sW, rowH, {
            rx: ctx.radius(3), fill: hl ? t.tint : t.paper,
            stroke: hl ? t.primary : t.border, 'stroke-width': sw(ctx, H, hl ? 1.4 : 1.1)
          });
          markup += H.rect(sx, sY, 4, rowH, { rx: 0, fill: hl ? t.primary : t.muted });
          markup += entry.leftComp.draw(sx + 10, sY + (rowH - entry.leftComp.height) / 2);
          if (entry.vLbl.height) {
            markup += entry.vLbl.draw(sx + sW - entry.valW - 8, sY + (rowH - entry.vLbl.height) / 2);
          }
          strataBoxes[entry.idx] = { x: sx, y: sY, w: sW, h: rowH };
        });
        sY += rowH + (rIdx < sRows.length - 1 ? 8 : 0);
      });

      // Stepped dotted lead-lag links from peak step down to cohort strata block
      if (hasLinks) {
        links.forEach((lnk, lIdx) => {
          const fromX = stepCentersX[lnk.fromIdx];
          const targetBox = strataBoxes[lnk.toIdx];
          if (fromX == null || !targetBox) return;
          const toX = targetBox.x + targetBox.w / 2;
          const startY = skylineAxisY;
          const endY = strataTop - 3;
          const stepY = startY + 9 + (lIdx % 3) * 7;
          const pts = [[fromX, startY], [fromX, stepY], [toX, stepY], [toX, endY - 4]];
          markup += H.polyline(pts, t.primary, '4 3', sw(ctx, H, 1.4));
          markup += H.arrowHead([toX, stepY], [toX, endY], t.primary, 7, true);
        });
      }
      y = sY + space(12);
    }

    // Full-Bleed Deep Navy Action Footer Bar
    if (sk.footerLabel?.trim() || sk.footerText?.trim()) {
      const badgeW = sk.footerLabel?.trim() ? (ctx.compact ? 114 : 84) : 0;
      const textW = inner - 20 - (badgeW ? badgeW + 10 : 0);
      const fLbl = sk.footerLabel?.trim()
        ? H.field(ctx, sk.footerLabel, 'skyline.footerLabel', ctx.board.id, 'skyline', badgeW - 8, {
            size: eSize(ctx, 12), weight: 800, align: 'center', color: t.paper, role: 'badge'
          })
        : { height: 0, draw: () => '' };
      const fTxt = H.field(ctx, sk.footerText, 'skyline.footerText', ctx.board.id, 'skyline', textW, {
        size: eSize(ctx, 12), weight: 600, color: t.paper, optional: true
      });
      const barH = Math.max(36, fLbl.height + 12, fTxt.height + 16);
      markup += H.rect(0, y, H.WIDTH, barH, { rx: 0, fill: t.secondary });
      if (badgeW && fLbl.height) {
        const bh = fLbl.height + 6;
        markup += H.rect(margin + 10, y + (barH - bh) / 2, badgeW, bh, { rx: 0, fill: t.primary });
        markup += fLbl.draw(margin + 14, y + (barH - fLbl.height) / 2);
      }
      if (fTxt.height) {
        markup += fTxt.draw(margin + 10 + (badgeW ? badgeW + 10 : 0), y + (barH - fTxt.height) / 2);
      }
      y += barH - margin;
    }

    return { markup, y };
  }

  // =========================================================================
  // Engine 4: SANKEY · Proportional Bezier Sankey + Center-0% Diverging Spectrum
  // =========================================================================
  function drawDivergingSpectrum(ctx, H, sn, x, y, width, standalone = false) {
    const t = paletteTokens(ctx);
    const items = Array.isArray(sn.spectrumItems) ? sn.spectrumItems : [];
    let markup = '';
    const head = H.compose([
      H.field(ctx, sn.spectrumTitle, 'sankey.spectrumTitle', ctx.board.id, 'sankey', width, {
        heading: true, size: eSize(ctx, standalone ? 15 : 13), weight: 800, color: t.secondary, optional: true
      }),
      H.field(ctx, sn.spectrumSub, 'sankey.spectrumSub', ctx.board.id, 'sankey', width, {
        size: eSize(ctx, 12), weight: 400, color: t.muted, optional: true
      })
    ], 2);
    if (head.height) {
      markup += head.draw(x, y);
      y += head.height + 8;
    }
    if (!items.length) return { markup, y };

    const gradeW = ctx.compact ? 82 : (standalone ? 70 : 54);
    const plotX = x + gradeW + 6;
    const plotW = Math.max(120, width - gradeW - 6);
    const valPad = ctx.compact ? 90 : (standalone ? 68 : 48);
    const halfSpan = Math.max(30, (plotW - valPad * 2) / 2);
    const zeroX = plotX + plotW / 2;
    const maxAbs = Math.max(1, ...items.map(it => Math.abs(Number(it.value) || 0)));

    // Axis header: ← 감액 | 0% | 증액 →
    const axisTopY = y + (ctx.compact ? 30 : 12);
    markup += rawText(ctx, H, '← 감액', plotX + 4, axisTopY, { size: 12, weight: 700, anchor: 'start', color: t.crimson, role: 'badge' });
    markup += rawText(ctx, H, '0%', zeroX, axisTopY, { size: 12, weight: 800, anchor: 'middle', color: t.secondary, role: 'metric' });
    markup += rawText(ctx, H, '증액 →', plotX + plotW - 4, axisTopY, { size: 12, weight: 700, anchor: 'end', color: t.primary, role: 'badge' });
    y = axisTopY + (ctx.compact ? 16 : 8);

    const rowsStartY = y;
    const rowH = ctx.compact ? 42 : (standalone ? 30 : 25);
    const rowGap = standalone ? 7 : 5;
    const barH = standalone ? 20 : 16;

    // Subtle vertical grid in standalone mode
    const totalRowsH = items.length * (rowH + rowGap) - rowGap;
    if (standalone) {
      for (const frac of [-1, -0.5, 0.5, 1]) {
        const gx = zeroX + frac * halfSpan;
        markup += H.strokePath('M' + H.round(gx) + ',' + H.round(rowsStartY) + 'V' + H.round(rowsStartY + totalRowsH), t.border, '3 4', sw(ctx, H, 1.0));
      }
    }

    items.forEach((it, idx) => {
      const ry = rowsStartY + idx * (rowH + rowGap);
      const val = Number(it.value) || 0;
      const gField = H.field(ctx, it.grade, 'sankey.spectrumItems.' + idx + '.grade', 'sp-' + idx, 'sankey', gradeW - 4, {
        heading: true, size: eSize(ctx, 12), weight: 800, align: 'center',
        color: val > 0 ? t.primary : val < 0 ? t.crimson : t.secondary, role: 'badge'
      });
      markup += H.rect(x, ry + (rowH - Math.max(20, gField.height + 2)) / 2, gradeW, Math.max(20, gField.height + 2), {
        rx: 0, fill: val > 0 ? t.tint : val < 0 ? t.crimsonTint : t.softBg,
        stroke: val > 0 ? t.primary : val < 0 ? t.crimson : t.border, 'stroke-width': sw(ctx, H, 1.0)
      });
      markup += gField.draw(x + 2, ry + (rowH - gField.height) / 2);

      const barY = ry + (rowH - barH) / 2;
      const magW = (Math.abs(val) / maxAbs) * halfSpan;
      const lblW = val === 0 ? Math.max(54, plotX + plotW - (zeroX + 9)) : Math.max(40, valPad - 6);
      const lblField = H.field(ctx, it.label, 'sankey.spectrumItems.' + idx + '.label', 'sp-' + idx, 'sankey', lblW, {
        size: eSize(ctx, 12), weight: 800,
        align: val < 0 ? 'right' : 'left',
        color: val > 0 ? t.primary : val < 0 ? t.crimson : t.secondary, role: 'metric'
      });

      if (val > 0) {
        markup += H.rect(zeroX, barY, Math.max(4, magW), barH, {
          rx: 0, fill: idx === 0 ? t.secondary : t.primary
        });
        const lx = Math.min(plotX + plotW - lblW, zeroX + magW + 5);
        markup += lblField.draw(lx, ry + (rowH - lblField.height) / 2);
      } else if (val < 0) {
        const bx = zeroX - Math.max(4, magW);
        markup += H.rect(bx, barY, Math.max(4, magW), barH, { rx: 0, fill: t.crimsonTint, stroke: t.crimson, 'stroke-width': sw(ctx, H, 1.2) });
        markup += drawRectHatch(ctx, H, bx, barY, Math.max(4, magW), barH, t.crimson, 6);
        const lx = Math.max(plotX, bx - lblW - 5);
        markup += lblField.draw(lx, ry + (rowH - lblField.height) / 2);
      } else {
        markup += H.rect(zeroX - 4, barY + barH / 2 - 4, 8, 8, { rx: 0, fill: t.secondary });
        markup += lblField.draw(zeroX + 9, ry + (rowH - lblField.height) / 2);
      }
    });

    // Strong Center Zero Axis
    markup += H.line(zeroX, rowsStartY - 3, zeroX, rowsStartY + totalRowsH + 3, t.secondary, sw(ctx, H, 1.8));
    return { markup, y: rowsStartY + totalRowsH + 6 };
  }

  function sankeyEngine(ctx, y, H) {
    const sn = ctx.board.sankey;
    const { margin, inner, space } = ctx;
    const t = paletteTokens(ctx);
    let markup = '';

    // Standalone Compensation Spectrum + HR Linkages Mode (Template 5)
    if (sn.mode === 'standalone' && sn.standalone) {
      const st = sn.standalone;
      // 1. Full-width Diverging Spectrum
      const spec = drawDivergingSpectrum(ctx, H, sn, margin, y, inner, true);
      markup += spec.markup;
      y = spec.y + space(12);
      markup += H.line(margin, y, H.WIDTH - margin, y, t.border, sw(ctx, H, 1.0));
      y += space(12);

      // 2. Middle 2-col: Promotion Proportional Gauge + 3x3 Selection Waffle Matrix
      const stacked = ctx.compact;
      const colGap = stacked ? 0 : 16;
      const colW = stacked ? inner : (inner - colGap) / 2;
      const pad = 12;

      // Left Card: Promotion Gauge
      let ly = y + pad;
      let lMarkup = '';
      const pTitle = H.field(ctx, st.promoTitle, 'sankey.standalone.promoTitle', ctx.board.id, 'sankey', colW - pad * 2, {
        heading: true, size: eSize(ctx, 13), weight: 700, color: t.secondary
      });
      const pVal = H.field(ctx, st.promoValue, 'sankey.standalone.promoValue', ctx.board.id, 'sankey', colW - pad * 2, {
        heading: true, size: eSize(ctx, 32, 22), weight: 800, color: t.primary, role: 'metric'
      });
      lMarkup += pTitle.draw(margin + pad, ly);
      ly += pTitle.height + 4;
      lMarkup += pVal.draw(margin + pad, ly);
      ly += pVal.height + 10;

      // Proportional Gauge Bar
      const gW = colW - pad * 2;
      const gH = ctx.compact ? 42 : 26;
      const pct = H.bound(Number(st.promoGaugePct) || 0, 0, 100);
      const fillW = (pct / 100) * gW;
      lMarkup += H.rect(margin + pad, ly, gW, gH, { rx: 0, fill: t.tint, stroke: t.border, 'stroke-width': sw(ctx, H, 1.0) });
      if (fillW > 0) {
        lMarkup += H.rect(margin + pad, ly, fillW, gH, { rx: 0, fill: t.primary });
        lMarkup += H.line(margin + pad + fillW, ly - 5, margin + pad + fillW, ly + gH + 5, t.secondary, sw(ctx, H, 1.8));
      }
      lMarkup += rawText(ctx, H, pct + '%', margin + pad + Math.max(22, fillW / 2), ly + gH / 2 + 4.5, {
        path: 'sankey.standalone.promoGaugePct', size: 12, weight: 800, anchor: 'middle', color: fillW >= 36 ? t.paper : t.secondary, role: 'metric'
      });
      ly += gH + 12;
      const pSub = H.field(ctx, st.promoSub, 'sankey.standalone.promoSub', ctx.board.id, 'sankey', gW, {
        size: eSize(ctx, 12), weight: 500, color: t.muted, optional: true
      });
      if (pSub.height) {
        lMarkup += pSub.draw(margin + pad, ly);
        ly += pSub.height + pad;
      }

      // Right Card: Selection Waffle (e.g. 4 of 9)
      const rx = stacked ? margin : margin + colW + colGap;
      let ry = stacked ? ly + space(12) + pad : y + pad;
      const rStart = ry - pad;
      let rMarkup = '';
      const sTitle = H.field(ctx, st.selectTitle, 'sankey.standalone.selectTitle', ctx.board.id, 'sankey', colW - pad * 2, {
        heading: true, size: eSize(ctx, 13), weight: 700, color: t.secondary
      });
      rMarkup += sTitle.draw(rx + pad, ry);
      ry += sTitle.height + 10;

      const sCols = Math.max(1, Math.min(10, Number(st.selectCols) || 3));
      const sTotal = Math.max(1, Math.min(100, Number(st.selectTotal) || 9));
      const sFilled = Math.max(0, Math.min(sTotal, Number(st.selectFilled) || 0));
      const gridBoxW = Math.min(126, (colW - pad * 2) * 0.52);
      const cellGap = 5;
      const cellSize = Math.min(42, (gridBoxW - cellGap * (sCols - 1)) / sCols);
      const gridRows = Math.ceil(sTotal / sCols);
      for (let i = 0; i < sTotal; i++) {
        const rr = Math.floor(i / sCols);
        const cc = i % sCols;
        const cx = rx + pad + cc * (cellSize + cellGap);
        const cy = ry + rr * (cellSize + cellGap);
        const isF = i < sFilled;
        rMarkup += H.rect(cx, cy, cellSize, cellSize, {
          rx: 0, fill: isF ? t.primary : t.tint,
          stroke: isF ? 'none' : t.border, 'stroke-width': isF ? undefined : sw(ctx, H, 1.0)
        });
        if (!ctx.compact && cellSize >= 20) {
          rMarkup += rawText(ctx, H, String(i + 1), cx + cellSize / 2, cy + cellSize / 2 + 4.5, {
            size: 12, weight: 700, anchor: 'middle', color: isF ? t.paper : t.muted, role: 'badge'
          });
        }
      }
      const gridH = gridRows * (cellSize + cellGap) - cellGap;
      const rightTextX = rx + pad + sCols * (cellSize + cellGap) + 8;
      const rightTextW = Math.max(60, rx + colW - pad - rightTextX);
      rMarkup += rawText(ctx, H, sFilled + '/' + sTotal, rightTextX, ry + 26, {
        size: 28, weight: 800, color: t.secondary, role: 'metric', heading: true
      });
      const sSub = H.field(ctx, st.selectSub, 'sankey.standalone.selectSub', ctx.board.id, 'sankey', rightTextW, {
        size: eSize(ctx, 12), weight: 500, color: t.muted, optional: true
      });
      if (sSub.height) {
        rMarkup += sSub.draw(rightTextX, ry + 34);
      }
      ry += Math.max(gridH, 34 + sSub.height) + pad;

      const cardH = stacked ? 0 : Math.max(ly - y, ry - rStart);
      const lH = stacked ? ly - y : cardH;
      const rH = stacked ? ry - rStart : cardH;
      markup += H.rect(margin, y, colW, lH, { rx: ctx.radius(3), fill: t.softBg, stroke: t.border, 'stroke-width': sw(ctx, H, 1.1) }) +
        H.rect(margin, y, colW, 3, { rx: 0, fill: t.primary }) + lMarkup;
      markup += H.rect(rx, rStart, colW, rH, { rx: ctx.radius(3), fill: t.softBg, stroke: t.border, 'stroke-width': sw(ctx, H, 1.1) }) +
        H.rect(rx, rStart, colW, 3, { rx: 0, fill: t.secondary }) + rMarkup;
      y = (stacked ? rStart + rH : y + cardH) + space(14);

      // 3. Bottom Annual Reward Timeline
      const tlItems = Array.isArray(st.timelineItems) ? st.timelineItems : [];
      if (tlItems.length) {
        if (st.timelineTitle?.trim()) {
          const tt = H.field(ctx, st.timelineTitle, 'sankey.standalone.timelineTitle', ctx.board.id, 'sankey', inner, {
            heading: true, size: eSize(ctx, 13), weight: 700, color: t.secondary
          });
          markup += tt.draw(margin, y);
          y += tt.height + 8;
        }
        const tCols = ctx.compact ? 2 : Math.min(4, tlItems.length);
        const tGap = 14;
        const tW = (inner - tGap * (tCols - 1)) / tCols;
        const tRows = H.rowsOf(tlItems, tCols);
        tRows.forEach((rowItems, rIdx) => {
          const built = rowItems.map((it, cIdx) => {
            const idx = rIdx * tCols + cIdx;
            const pfx = 'sankey.standalone.timelineItems.' + idx;
            const pF = H.field(ctx, it.period, pfx + '.period', 'tl-' + idx, 'sankey', tW - 14, {
              size: eSize(ctx, 12), weight: 800, color: t.primary, role: 'badge'
            });
            const tiF = H.field(ctx, it.title, pfx + '.title', 'tl-' + idx, 'sankey', tW - 14, {
              heading: true, size: eSize(ctx, 13), weight: 700, color: t.secondary
            });
            const dF = H.field(ctx, it.desc, pfx + '.desc', 'tl-' + idx, 'sankey', tW - 14, {
              size: eSize(ctx, 12), weight: 400, color: t.muted, optional: true
            });
            return H.compose([pF, tiF, dF], 2);
          });
          const rH2 = Math.max(...built.map(b => b.height)) + 16;
          built.forEach((comp, cIdx) => {
            const tx = margin + cIdx * (tW + tGap);
            markup += H.rect(tx, y, tW, rH2, { rx: ctx.radius(3), fill: t.paper, stroke: t.border, 'stroke-width': sw(ctx, H, 1.1) });
            markup += H.rect(tx, y, tW, 3, { rx: 0, fill: cIdx === rowItems.length - 1 ? t.secondary : t.primary });
            markup += comp.draw(tx + 7, y + 9);
            if (cIdx > 0) {
              const ax0 = tx - tGap + 1;
              const ax1 = tx - 2;
              const ay = y + rH2 / 2;
              markup += H.line(ax0, ay, ax1 - 4, ay, t.primary, sw(ctx, H, 1.6));
              markup += H.arrowHead([ax0, ay], [ax1, ay], t.primary, 6.5, true);
            }
          });
          y += rH2 + (rIdx < tRows.length - 1 ? 10 : 0);
        });
        y += space(10);
      }

      if (sn.footnote?.trim()) {
        const fn = H.field(ctx, sn.footnote, 'sankey.footnote', ctx.board.id, 'sankey', inner, {
          size: eSize(ctx, 12), weight: 400, color: t.muted
        });
        markup += fn.draw(margin, y);
        y += fn.height + 2;
      }
      return { markup, y };
    }

    // FULL SANKEY MODE
    // 1. Optional 4 Principles Minimal Strip
    if (Array.isArray(sn.principles) && sn.principles.length) {
      const pCols = ctx.compact ? 2 : Math.min(4, sn.principles.length);
      const pGap = 10;
      const pW = (inner - pGap * (pCols - 1)) / pCols;
      const pRows = H.rowsOf(sn.principles, pCols);
      pRows.forEach((rowItems, rIdx) => {
        const built = rowItems.map((pr, cIdx) => {
          const idx = rIdx * pCols + cIdx;
          const pfx = 'sankey.principles.' + idx;
          return H.compose([
            H.field(ctx, pr.title, pfx + '.title', 'pr-' + idx, 'sankey', pW - 4, {
              heading: true, size: eSize(ctx, 12), weight: 800, color: t.secondary
            }),
            H.field(ctx, pr.sub, pfx + '.sub', 'pr-' + idx, 'sankey', pW - 4, {
              size: eSize(ctx, 12), weight: 400, color: t.muted, optional: true
            })
          ], 1);
        });
        const rH = Math.max(...built.map(b => b.height)) + 10;
        built.forEach((comp, cIdx) => {
          const px = margin + cIdx * (pW + pGap);
          markup += H.rect(px, y, pW, 2.5, { rx: 0, fill: cIdx % 2 === 0 ? t.primary : t.secondary });
          markup += comp.draw(px + 2, y + 6);
        });
        y += rH + 4;
      });
      markup += H.line(margin, y, H.WIDTH - margin, y, t.border, sw(ctx, H, 1.0));
      y += space(10);
    }

    // 2. Proportional Bezier Sankey Flow
    const sources = Array.isArray(sn.sources) ? sn.sources : [];
    if (sources.length) {
      if (sn.totalLabel?.trim()) {
        const tl = H.field(ctx, sn.totalLabel, 'sankey.totalLabel', ctx.board.id, 'sankey', inner, {
          heading: true, size: eSize(ctx, 13), weight: 700, color: t.secondary
        });
        markup += tl.draw(margin, y);
        y += tl.height + 8;
      }

      if (ctx.compact) {
        // Compact 75mm vertical stacked flow (zero text clipping at 23px)
        sources.forEach((src, sIdx) => {
          const paint = tonePaint(ctx, src.tone);
          const pfx = 'sankey.sources.' + sIdx;
          const comp = H.compose([
            H.field(ctx, src.label, pfx + '.label', 'src-' + sIdx, 'sankey', inner - 20, {
              heading: true, size: eSize(ctx, 14), weight: 800, color: paint.fill
            }),
            H.field(ctx, src.detailTitle, pfx + '.detailTitle', 'src-' + sIdx, 'sankey', inner - 20, {
              heading: true, size: eSize(ctx, 13), weight: 700, color: t.secondary, optional: true
            }),
            H.field(ctx, src.detailMeta, pfx + '.detailMeta', 'src-' + sIdx, 'sankey', inner - 20, {
              size: eSize(ctx, 12), weight: 600, color: t.primary, optional: true
            }),
            H.field(ctx, src.detailLines, pfx + '.detailLines', 'src-' + sIdx, 'sankey', inner - 20, {
              size: eSize(ctx, 12), weight: 400, color: t.muted, optional: true
            })
          ], 2);
          const ch = comp.height + 16;
          markup += H.rect(margin, y, inner, ch, { rx: ctx.radius(3), fill: t.softBg, stroke: t.border, 'stroke-width': sw(ctx, H, 1.2) });
          markup += H.rect(margin, y, 5, ch, { rx: 0, fill: paint.fill });
          markup += comp.draw(margin + 12, y + 8);
          y += ch + 8;
        });
        if (sn.extraSource?.label || sn.extraSource?.detail) {
          const extra = H.compose(['label', 'sub', 'detail'].map(key =>
            H.field(ctx, sn.extraSource[key], 'sankey.extraSource.' + key, ctx.board.id, 'sankey', inner - 20, {
              size: eSize(ctx, 12), weight: key === 'detail' ? 500 : 700, color: t.secondary, optional: true
            })), 2);
          markup += extra.draw(margin + 10, y + 4);
          y += extra.height + 12;
        }
        if (sn.targetLabel?.trim()) {
          const tComp = H.compose([
            H.field(ctx, sn.targetLabel, 'sankey.targetLabel', ctx.board.id, 'sankey', inner - 20, {
              heading: true, size: eSize(ctx, 14), weight: 800, align: 'center', color: t.paper
            }),
            H.field(ctx, sn.targetSub, 'sankey.targetSub', ctx.board.id, 'sankey', inner - 20, {
              size: eSize(ctx, 12), weight: 500, align: 'center', color: t.paper, optional: true
            })
          ], 2);
          const th = tComp.height + 16;
          markup += H.rect(margin, y, inner, th, { rx: 0, fill: t.secondary });
          markup += tComp.draw(margin + 10, y + 8);
          y += th + 10;
        }
      } else {
        // Full 160mm Proportional Cubic Bezier Sankey
        const srcW = 96;
        const rib1W = 46;
        const midW = 248;
        const rib2W = 46;
        const tgtW = inner - srcW - rib1W - midW - rib2W;
        const srcX = margin;
        const midX = srcX + srcW + rib1W;
        const tgtX = midX + midW + rib2W;

        // First measure center detail cards to determine total vertical flow height
        const cardGap = 8;
        const cards = sources.map((src, sIdx) => {
          const pfx = 'sankey.sources.' + sIdx;
          const paint = tonePaint(ctx, src.tone);
          const cw = midW - 18;
          const metaW = src.detailMeta?.trim() ? 86 : 0;
          const dTitle = H.field(ctx, src.detailTitle, pfx + '.detailTitle', 'src-' + sIdx, 'sankey', cw - metaW, {
            heading: true, size: eSize(ctx, 13), weight: 700, color: t.secondary
          });
          const dMeta = src.detailMeta?.trim()
            ? H.field(ctx, src.detailMeta, pfx + '.detailMeta', 'src-' + sIdx, 'sankey', metaW, {
                size: eSize(ctx, 12), weight: 700, align: 'right', color: paint.fill, role: 'badge'
              })
            : { height: 0, draw: () => '' };
          const dLines = H.field(ctx, src.detailLines, pfx + '.detailLines', 'src-' + sIdx, 'sankey', cw, {
            size: eSize(ctx, 12), weight: 400, color: t.muted, optional: true
          });
          const topH = Math.max(dTitle.height, dMeta.height);
          const h = Math.max(46, topH + (dLines.height ? dLines.height + 4 : 0) + 14);
          return { src, sIdx, paint, dTitle, dMeta, dLines, metaW, topH, h };
        });

        const totalCardsH = cards.reduce((sum, c) => sum + c.h, 0) + cardGap * (cards.length - 1);
        // Scale the pillar once. Per-band minimum heights would distort the data.
        const totalFlowH = Math.max(222, totalCardsH);
        const weights = sources.map(s => Math.max(0, s.value));
        const totalVal = weights.reduce((sum, v) => sum + v, 0);
        const propHeights = weights.map(v => totalVal ? v / totalVal * totalFlowH : 0);

        // Compute Y ranges for left pillar, center cards, and right convergence pillar
        const contentH = cards.reduce((h, card, i) => h + Math.max(card.h, propHeights[i]), cardGap * (cards.length - 1));
        const pillarY = y + (contentH - totalFlowH) / 2;
        let leftCurY = pillarY;
        let midCurY = y;
        let rightCurY = pillarY;

        const bands = cards.map((card, idx) => {
          const ph = propHeights[idx];
          const ly0 = leftCurY;
          const ly1 = leftCurY + ph;
          leftCurY = ly1;

          const rowH = Math.max(ph, card.h);
          card.h = rowH;
          const my0 = midCurY;
          const my1 = my0 + card.h;
          midCurY += rowH + cardGap;

          const ry0 = rightCurY;
          const ry1 = rightCurY + ph;
          rightCurY = ry1;

          return { card, ly0, ly1, my0, my1, ry0, ry1 };
        });

        // Draw Cubic Bezier Ribbons FIRST (behind cards and pillars)
        const drawRibbon = (x1, y1a, y1b, x2, y2a, y2b, fill, stroke) => {
          const mx = (x1 + x2) / 2;
          const dFill = 'M' + H.round(x1) + ',' + H.round(y1a) +
            ' C' + H.round(mx) + ',' + H.round(y1a) + ',' + H.round(mx) + ',' + H.round(y2a) + ',' + H.round(x2) + ',' + H.round(y2a) +
            ' L' + H.round(x2) + ',' + H.round(y2b) +
            ' C' + H.round(mx) + ',' + H.round(y2b) + ',' + H.round(mx) + ',' + H.round(y1b) + ',' + H.round(x1) + ',' + H.round(y1b) + ' Z';
          const dTop = 'M' + H.round(x1) + ',' + H.round(y1a) + ' C' + H.round(mx) + ',' + H.round(y1a) + ',' + H.round(mx) + ',' + H.round(y2a) + ',' + H.round(x2) + ',' + H.round(y2a);
          const dBot = 'M' + H.round(x1) + ',' + H.round(y1b) + ' C' + H.round(mx) + ',' + H.round(y1b) + ',' + H.round(mx) + ',' + H.round(y2b) + ',' + H.round(x2) + ',' + H.round(y2b);
          return H.tag('path', { d: dFill, fill, opacity: '0.20' }) +
            H.strokePath(dTop, stroke, undefined, sw(ctx, H, 1.0)) +
            H.strokePath(dBot, stroke, undefined, sw(ctx, H, 1.0));
        };

        bands.forEach(b => {
          if (b.ly1 <= b.ly0) return;
          const p = b.card.paint;
          const center = (b.my0 + b.my1) / 2;
          const half = (b.ly1 - b.ly0) / 2;
          // Left -> Center ribbon
          markup += drawRibbon(srcX + srcW, b.ly0, b.ly1, midX, center - half, center + half, p.fill, p.stroke);
          // Center -> Right ribbon
          markup += drawRibbon(midX + midW, center - half, center + half, tgtX, b.ry0, b.ry1, p.fill, p.stroke);
        });

        // Draw Left Proportional Source Pillar
        bands.forEach(b => {
          const { src, sIdx, paint } = b.card;
          const bh = b.ly1 - b.ly0;
          markup += H.rect(srcX, b.ly0, srcW, bh, {
            rx: 0, fill: paint.fill, stroke: t.paper, 'stroke-width': sw(ctx, H, 1.2)
          });
          const sLbl = H.field(ctx, src.label, 'sankey.sources.' + sIdx + '.label', 'src-' + sIdx, 'sankey', srcW - 10, {
            heading: true, size: eSize(ctx, 12), weight: 800, align: 'center', color: paint.ink
          });
          if (bh < sLbl.height) return;
          const showValBelow = bh >= sLbl.height + 20;
          if (showValBelow) {
            const cy = b.ly0 + (bh - sLbl.height - 16) / 2;
            markup += sLbl.draw(srcX + 5, cy);
            markup += rawText(ctx, H, String(src.value) + '점', srcX + srcW / 2, cy + sLbl.height + 13, {
              path: 'sankey.sources.' + sIdx + '.value', size: 13, weight: 800, anchor: 'middle', color: paint.ink, role: 'metric'
            });
          } else {
            markup += sLbl.draw(srcX + 5, b.ly0 + (bh - sLbl.height) / 2);
          }
        });

        // Draw Center Detail Cards
        bands.forEach(b => {
          const { paint, dTitle, dMeta, dLines, metaW, topH, h } = b.card;
          markup += H.rect(midX, b.my0, midW, h, {
            rx: ctx.radius(3), fill: t.paper, stroke: t.border, 'stroke-width': sw(ctx, H, 1.1)
          });
          markup += H.rect(midX, b.my0, 4, h, { rx: 0, fill: paint.fill });
          const textY = b.my0 + (h - topH - (dLines.height ? dLines.height + 3 : 0)) / 2;
          markup += dTitle.draw(midX + 10, textY);
          if (dMeta.height) markup += dMeta.draw(midX + midW - metaW - 8, textY);
          if (dLines.height) markup += dLines.draw(midX + 10, textY + topH + 3);
        });

        // Draw Right Convergence Target Pillar
        markup += H.rect(tgtX, pillarY, tgtW, totalFlowH, { rx: 0, fill: t.secondary });
        const tgtComp = H.compose([
          H.field(ctx, sn.targetLabel, 'sankey.targetLabel', ctx.board.id, 'sankey', tgtW - 12, {
            heading: true, size: eSize(ctx, 14), weight: 800, align: 'center', color: t.paper
          }),
          H.field(ctx, sn.targetSub, 'sankey.targetSub', ctx.board.id, 'sankey', tgtW - 12, {
            size: eSize(ctx, 12), weight: 500, align: 'center', color: t.paper, optional: true
          })
        ], 6);
        markup += tgtComp.draw(tgtX + 6, pillarY + (totalFlowH - tgtComp.height) / 2);

        y += contentH + 8;

        // Extra Source (e.g. ±5점 별도 가감점) dashed callout -> arrow into Target Pillar bottom
        if (sn.extraSource && (sn.extraSource.label?.trim() || sn.extraSource.detail?.trim())) {
          const exW = midX + midW - margin;
          const exLblW = 92;
          const exSubW = 84;
          const exDetW = exW - exLblW - exSubW - 22;
          const exLbl = H.field(ctx, sn.extraSource.label, 'sankey.extraSource.label', ctx.board.id, 'sankey', exLblW - 8, {
            heading: true, size: eSize(ctx, 12), weight: 800, align: 'center', color: t.secondary, role: 'badge'
          });
          const exSub = H.field(ctx, sn.extraSource.sub, 'sankey.extraSource.sub', ctx.board.id, 'sankey', exSubW, {
            size: eSize(ctx, 12), weight: 700, color: t.primary, optional: true
          });
          const exDet = H.field(ctx, sn.extraSource.detail, 'sankey.extraSource.detail', ctx.board.id, 'sankey', exDetW, {
            size: eSize(ctx, 12), weight: 400, color: t.muted, optional: true
          });
          const exH = Math.max(30, exLbl.height + 10, exSub.height + 10, exDet.height + 10);
          markup += H.rect(margin, y, exW, exH, {
            rx: ctx.radius(3), fill: t.softBg, stroke: t.primary, 'stroke-width': sw(ctx, H, 1.2), 'stroke-dasharray': '5 3'
          });
          markup += H.rect(margin, y, exLblW, exH, { rx: 0, fill: t.headerTint });
          markup += exLbl.draw(margin + 4, y + (exH - exLbl.height) / 2);
          markup += exSub.draw(margin + exLblW + 8, y + (exH - exSub.height) / 2);
          markup += exDet.draw(margin + exLblW + exSubW + 14, y + (exH - exDet.height) / 2);

          // Dashed elbow connector into bottom center of Target Pillar
          const exMidY = y + exH / 2;
          const tgtCx = tgtX + tgtW / 2;
          const tgtBotY = pillarY + totalFlowH;
          markup += H.polyline([[margin + exW, exMidY], [tgtCx, exMidY], [tgtCx, tgtBotY + 5]], t.primary, '5 3', sw(ctx, H, 1.6));
          markup += H.arrowHead([tgtCx, exMidY], [tgtCx, tgtBotY + 1], t.primary, 7, true);
          y += exH;
        }
      }

      y += space(12);
      markup += H.line(margin, y, H.WIDTH - margin, y, t.border, sw(ctx, H, 1.0));
      y += space(10);
    }

    // 3. Bottom 2-Column Split: Left Diverging Spectrum + Right 3 HR Linkages
    const hasSpec = Array.isArray(sn.spectrumItems) && sn.spectrumItems.length > 0;
    const hasLink = Array.isArray(sn.linkages) && sn.linkages.length > 0;
    if (hasSpec || hasLink) {
      const stacked = ctx.compact;
      const leftW = stacked ? inner : Math.round(inner * 0.52);
      const midGap = stacked ? 0 : 16;
      const rightX = stacked ? margin : margin + leftW + midGap;
      const rightW = stacked ? inner : inner - leftW - midGap;

      const specRes = hasSpec ? drawDivergingSpectrum(ctx, H, sn, margin, y, leftW, false) : { markup: '', y };
      let ry = stacked ? specRes.y + space(12) : y;
      let linkMarkup = '';

      if (hasLink) {
        sn.linkages.forEach((lnk, lIdx) => {
          const pfx = 'sankey.linkages.' + lIdx;
          const codeW = lnk.code?.trim() ? (ctx.compact ? 56 : 28) : 0;
          const hiW = lnk.highlight?.trim() ? (ctx.compact ? 175 : 84) : 0;
          const titleW = rightW - (codeW ? codeW + 8 : 0) - (hiW ? hiW + 6 : 0);
          const tF = H.field(ctx, lnk.title, pfx + '.title', 'lnk-' + lIdx, 'sankey', titleW, {
            heading: true, size: eSize(ctx, 13), weight: 700, color: t.secondary
          });
          const hF = hiW
            ? H.field(ctx, lnk.highlight, pfx + '.highlight', 'lnk-' + lIdx, 'sankey', hiW - 6, {
                size: eSize(ctx, 12), weight: 800, align: 'center', color: t.primary, role: 'badge'
              })
            : { height: 0, draw: () => '' };
          const lF = H.field(ctx, lnk.lines, pfx + '.lines', 'lnk-' + lIdx, 'sankey', rightW - (codeW ? codeW + 8 : 0), {
            size: eSize(ctx, 12), weight: 400, color: t.muted, optional: true
          });
          const headH = Math.max(tF.height, hF.height + 4, 22);
          if (codeW) {
            linkMarkup += H.rect(rightX, ry, codeW, headH, { rx: 0, fill: t.secondary });
            linkMarkup += H.field(ctx, lnk.code, pfx + '.code', 'lnk-' + lIdx, 'sankey', codeW - 2, {
              size: eSize(ctx, 12), weight: 800, align: 'center', color: t.paper, role: 'badge'
            }).draw(rightX + 1, ry + 2);
          }
          linkMarkup += tF.draw(rightX + (codeW ? codeW + 8 : 0), ry + (headH - tF.height) / 2);
          if (hiW && hF.height) {
            const hx = rightX + rightW - hiW;
            linkMarkup += H.rect(hx, ry, hiW, hF.height + 4, { rx: 0, fill: t.tint, stroke: t.primary, 'stroke-width': sw(ctx, H, 1.0) });
            linkMarkup += hF.draw(hx + 3, ry + 2);
          }
          ry += headH + 2;
          if (lF.height) {
            linkMarkup += lF.draw(rightX + (codeW ? codeW + 8 : 0), ry);
            ry += lF.height;
          }
          ry += 7;
          if (lIdx < sn.linkages.length - 1) {
            linkMarkup += H.line(rightX, ry, rightX + rightW, ry, t.border, sw(ctx, H, 1.0));
            ry += 7;
          }
        });
      }

      if (!stacked && hasSpec && hasLink) {
        const divH = Math.max(specRes.y, ry) - y;
        markup += H.line(margin + leftW + midGap / 2, y, margin + leftW + midGap / 2, y + divH, t.border, sw(ctx, H, 1.0));
      }
      markup += specRes.markup + linkMarkup;
      y = Math.max(specRes.y, ry) + space(8);
    }

    if (sn.footnote?.trim()) {
      const fn = H.field(ctx, sn.footnote, 'sankey.footnote', ctx.board.id, 'sankey', inner, {
        size: eSize(ctx, 12), weight: 400, color: t.muted
      });
      markup += fn.draw(margin, y);
      y += fn.height + 2;
    }

    return { markup, y };
  }

  // =========================================================================
  // Engine 5: LOLLIPOP · Big Number + Benchmark Lollipop + Sample Unit Matrix
  // =========================================================================
  function lollipopEngine(ctx, y, H) {
    const lo = ctx.board.lollipop;
    const { margin, inner, space } = ctx;
    const t = paletteTokens(ctx);
    let markup = '';

    // 1. Top 3-Column Hero KPI Strip
    const kpiRes = drawHeroKpiStrip(ctx, H, lo.kpis, 'lollipop', y);
    markup += kpiRes.markup;
    y = kpiRes.y;

    const items = Array.isArray(lo.items) ? lo.items : [];
    const benchmarks = Array.isArray(lo.benchmarks) ? lo.benchmarks.filter(Number.isFinite) : [];

    // 2. Main Lollipop + Sample Unit Matrix
    if (items.length) {
      if (ctx.compact) {
        // Compact 75mm stacked card rows for full readability at >= 23px
        items.forEach((it, idx) => {
          const pfx = 'lollipop.items.' + idx;
          const paint = tonePaint(ctx, it.tone);
          const val = H.bound(Number(it.value) || 0, 0, 100);
          const lbl = H.field(ctx, it.label, pfx + '.label', 'lo-' + idx, 'lollipop', inner - 165, {
            heading: true, size: eSize(ctx, 13), weight: 700, color: t.secondary
          });
          const frac = H.field(ctx, it.fractionLabel, pfx + '.fractionLabel', 'lo-' + idx, 'lollipop', 155, {
            size: eSize(ctx, 12), weight: 700, align: 'right', color: t.muted
          });
          const headH = Math.max(lbl.height, frac.height);
          markup += lbl.draw(margin, y);
          markup += frac.draw(margin + inner - 155, y);
          const barY = y + headH + 20;
          const trackW = inner - 115;
          const endX = margin + (val / 100) * trackW;
          markup += H.line(margin, barY, margin + trackW, barY, t.border, sw(ctx, H, 1.6));
          markup += H.line(margin, barY, endX, barY, paint.fill, sw(ctx, H, 3.2));
          markup += H.rect(endX - 5, barY - 5, 10, 10, { rx: ctx.radius(5), fill: paint.fill });
          markup += rawText(ctx, H, val + '%', margin + inner, barY + 7, {
            path: pfx + '.value', size: 13, weight: 800, anchor: 'end', color: paint.fill, role: 'metric'
          });
          for (const mark of benchmarks) {
            const bx = margin + H.bound(mark, 0, 100) / 100 * trackW;
            markup += H.line(bx, barY - 9, bx, barY + 9, t.teal, sw(ctx, H, 1.5));
          }
          y = barY + 21;
          const cell = Math.min(10, (trackW - 2) / Math.max(1, it.total));
          for (let u = 0; u < it.total; u++) {
            markup += H.rect(margin + u * cell, y, cell * 0.8, 10, { fill: u < it.filled ? paint.fill : t.emptyUnit });
          }
          y += 20;
          if (idx < items.length - 1) {
            markup += H.line(margin, y, margin + inner, y, t.border, sw(ctx, H, 1.0));
            y += 10;
          }
        });
        y += space(8);
      } else {
        // Full 160mm Split: Left 66% Lollipop Chart | Right 34% Aligned Sample Unit Grid
        const leftW = Math.round((inner - 14) * 0.68);
        const midGap = 14;
        const rightX = margin + leftW + midGap;
        const rightW = inner - leftW - midGap;
        const labelColW = 114;
        const plotX = margin + labelColW + 8;
        const valPad = 48;
        const plotW = leftW - labelColW - 8 - valPad;

        // Column headers & Benchmark ticks
        const headY = y + 12;
        markup += rawText(ctx, H, '응답 요인별 비중 (%)', margin, headY, { size: 12, weight: 800, color: t.secondary, role: 'header' });
        benchmarks.forEach(bm => {
          const bx = plotX + (H.bound(bm, 0, 100) / 100) * plotW;
          markup += rawText(ctx, H, bm + '%', bx, headY, { size: 12, weight: 800, anchor: 'middle', color: t.teal, role: 'badge' });
        });
        markup += rawText(ctx, H, '실제 표본 분포 (유닛)', rightX, headY, { size: 12, weight: 800, color: t.secondary, role: 'header' });

        const rowsTop = headY + 10;
        const largest = Math.max(...items.map(it => it.total), 1);
        const fracW = 60;
        const gridAvailW = rightW - fracW - 6;
        const colsCnt = Math.min(24, largest);
        const pitch = Math.min(9, gridAvailW / colsCnt);
        const cellH = Math.min(7, 36 / Math.ceil(largest / colsCnt));
        const rowLabels = items.map((it, idx) =>
          H.field(ctx, it.label, 'lollipop.items.' + idx + '.label', 'lo-' + idx, 'lollipop', labelColW, {
            heading: true, size: eSize(ctx, 12), weight: 700, align: 'right', color: t.secondary
          }));
        const rowH = Math.max(38, Math.ceil(largest / colsCnt) * cellH + 14, ...rowLabels.map(label => label.height + 8));
        const totalRowsH = items.length * rowH;

        // Vertical axis 0% + Benchmark dashed vertical lines
        markup += H.line(plotX, rowsTop, plotX, rowsTop + totalRowsH, t.secondary, sw(ctx, H, 1.4));
        benchmarks.forEach(bm => {
          const bx = plotX + (H.bound(bm, 0, 100) / 100) * plotW;
          markup += H.strokePath('M' + H.round(bx) + ',' + H.round(rowsTop) + 'V' + H.round(rowsTop + totalRowsH), t.teal, '4 3', sw(ctx, H, 1.3));
        });

        // Subtle separator between lollipop and sample unit matrix
        markup += H.line(margin + leftW + midGap / 2, rowsTop, margin + leftW + midGap / 2, rowsTop + totalRowsH, t.border, sw(ctx, H, 1.0));

        items.forEach((it, idx) => {
          const pfx = 'lollipop.items.' + idx;
          const paint = tonePaint(ctx, it.tone);
          const ry = rowsTop + idx * rowH;
          const midY = ry + rowH / 2;
          const val = H.bound(Number(it.value) || 0, 0, 100);

          if (idx > 0) {
            markup += H.line(margin, ry, margin + inner, ry, t.tint, sw(ctx, H, 1.0));
          }

          const lbl = rowLabels[idx];
          markup += lbl.draw(margin, midY - lbl.height / 2);

          // Horizontal stem + head + bold %
          const endX = plotX + (val / 100) * plotW;
          markup += H.line(plotX, midY, endX, midY, paint.fill, sw(ctx, H, 2.8));
          if (ctx.cornerStyle === 'sharp') {
            markup += H.rect(endX - 4.5, midY - 4.5, 9, 9, { rx: 0, fill: paint.fill });
          } else {
            markup += H.tag('circle', { cx: H.round(endX), cy: H.round(midY), r: 5, fill: paint.fill });
          }
          const valueW = Math.ceil(H.textMeasure(13, ctx.face.titleStack, 800)(val + '%'));
          markup += H.rect(endX + 6, midY - 9, valueW + 6, 18, { fill: t.paper });
          markup += rawText(ctx, H, val + '%', endX + 9, midY + 4.5, {
            path: pfx + '.value', size: 13, weight: 800, anchor: 'start', color: paint.fill, role: 'metric'
          });

          // Right: Horizontally Aligned Actual Sample Unit Grid + Fraction Label
          const gridH = Math.ceil(it.total / colsCnt) * cellH;
          for (let u = 0; u < it.total; u++) {
            const ux = rightX + (u % colsCnt) * pitch;
            const uy = midY - gridH / 2 + Math.floor(u / colsCnt) * cellH;
            markup += H.rect(ux, uy, pitch * 0.8, cellH * 0.85, {
              rx: 0, fill: u < it.filled ? paint.fill : t.emptyUnit
            });
          }
          const fracField = H.field(ctx, it.fractionLabel, pfx + '.fractionLabel', 'lo-' + idx, 'lollipop', fracW, {
            size: eSize(ctx, 12), weight: 700, align: 'right', color: t.secondary, role: 'metric', optional: true
          });
          if (fracField.height) {
            markup += fracField.draw(rightX + rightW - fracW, midY - fracField.height / 2);
          }
        });

        y = rowsTop + totalRowsH + 8;
      }

      if (lo.note?.trim()) {
        const noteF = H.field(ctx, lo.note, 'lollipop.note', ctx.board.id, 'lollipop', inner, {
          size: eSize(ctx, 12), weight: 400, color: t.muted
        });
        markup += noteF.draw(margin, y);
        y += noteF.height + space(10);
      }
    }

    // 3. Bottom 3-Column Editorial Takeaways
    if (Array.isArray(lo.takeaways) && lo.takeaways.length) {
      markup += H.line(margin, y, H.WIDTH - margin, y, t.border, sw(ctx, H, 1.0));
      y += space(10);
      const colRes = drawEditorialColumns(ctx, H, lo.takeaways, 'lollipop.takeaways', 'lollipop', y);
      markup += colRes.markup;
      y = colRes.y + space(12);
    }

    // 4. Bottom Benchmark / Re-survey Footer Band
    if (lo.footerLeft?.trim() || lo.footerRight?.trim()) {
      const stackedFooter = ctx.compact;
      const halfW = stackedFooter ? inner - 16 : (inner - 24) / 2;
      const fL = H.field(ctx, lo.footerLeft, 'lollipop.footerLeft', ctx.board.id, 'lollipop', halfW, {
        size: eSize(ctx, 12), weight: 700, color: t.secondary, optional: true
      });
      const fR = H.field(ctx, lo.footerRight, 'lollipop.footerRight', ctx.board.id, 'lollipop', halfW, {
        size: eSize(ctx, 12), weight: 700, align: stackedFooter ? 'left' : 'right', color: t.primary, optional: true
      });
      const fH = stackedFooter
        ? fL.height + fR.height + 16
        : Math.max(30, fL.height + 12, fR.height + 12);
      markup += H.rect(margin, y, inner, fH, { rx: 0, fill: t.tint });
      markup += H.line(margin, y, margin + inner, y, t.secondary, sw(ctx, H, 1.5));
      if (stackedFooter) {
        markup += fL.draw(margin + 8, y + 6);
        markup += fR.draw(margin + 8, y + 8 + fL.height);
      } else {
        markup += fL.draw(margin + 10, y + (fH - fL.height) / 2);
        markup += fR.draw(margin + inner - 10 - halfW, y + (fH - fR.height) / 2);
      }
      y += fH;
    }

    return { markup, y };
  }

  const EDITORIAL_ENGINES = {
    waterfall: waterfallEngine,
    slope: slopeEngine,
    skyline: skylineEngine,
    sankey: sankeyEngine,
    lollipop: lollipopEngine
  };

  Object.assign(Core, {
    EDITORIAL_ENGINES,
    renderEditorialHeader
  });
})(typeof globalThis !== 'undefined' ? globalThis : window);
