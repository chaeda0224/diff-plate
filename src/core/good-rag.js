(function (root) {
  'use strict';
  const Core = (root.DiffPlateCore = root.DiffPlateCore || {});

  const RAG_PRESETS = {
    off: {
      id: 'off',
      label: '꺼짐',
      maxTrackingUnits: 0,
      maxWordSpacingPct: 0,
      targetSpreadPct: 100
    },
    natural: {
      id: 'natural',
      label: '자연스럽게',
      maxTrackingUnits: 10,
      maxWordSpacingPct: 10,
      targetSpreadPct: 8
    },
    'near-perfect': {
      id: 'near-perfect',
      label: '정돈',
      maxTrackingUnits: 20,
      maxWordSpacingPct: 20,
      targetSpreadPct: 5
    }
  };

  const RAG_SKIP_LABELS = {
    'mode-off': '꺼짐',
    heading: '제목',
    'metric-or-badge': '지표·배지',
    'non-left-align': '비좌측정렬',
    'narrow-box': '협폭',
    'single-line': '단일줄',
    'short-text': '짧은문구',
    'already-balanced': '이미 균형',
    'oversize-token': '장문토큰',
    'no-improvement': '개선없음'
  };

  const MIN_BOX_WIDTH_PX = 130;
  const MIN_WORD_COUNT = 5;
  const SMALL_FONT_PT_THRESHOLD = 8.05;
  const SMALL_FONT_MAX_NEG_UNITS = -8;
  const BALANCED_SPREAD_THRESHOLD = 8;
  const DENT_THRESHOLD_PCT = 4;
  const STAIR_STEP_PCT = 2.5;
  const STUB_FILL_PCT = 25;

  const segmenter = typeof Intl.Segmenter === 'function'
    ? new Intl.Segmenter('ko', { granularity: 'grapheme' })
    : null;

  function graphemeCount(text) {
    if (!text) return 0;
    if (!segmenter) return Array.from(text).length;
    let count = 0;
    for (const _ of segmenter.segment(text)) count++;
    return count;
  }

  function round1(value) {
    return Math.round(value * 10) / 10;
  }

  function round2(value) {
    return Math.round(value * 100) / 100;
  }

  function fallbackGlyphWidth(glyph) {
    if (/^\s$/u.test(glyph)) return 0.32;
    if (/^[ilIjt.,:;!'|]$/.test(glyph)) return 0.34;
    if (/^[\[\](){}/\-]$/.test(glyph)) return 0.45;
    if (/^[\x40W]$/.test(glyph)) return 0.96;
    if (/^[mwM&%#]$/.test(glyph)) return 0.88;
    if (/^[A-Z]$/.test(glyph)) return 0.70;
    if (/^[\x20-\x7e]$/.test(glyph)) return 0.58;
    return 0.88;
  }

  function resolveMeasure(options) {
    if (typeof options.measure === 'function') return options.measure;
    const size = Number.isFinite(options.fontSize) && options.fontSize > 0 ? options.fontSize : 16;
    const family = options.fontFamily || Core.FACES?.reportPair?.bodyStack || 'sans-serif';
    const weight = Number.isFinite(options.fontWeight) ? options.fontWeight : 500;
    if (typeof Core.createTextMeasure === 'function') {
      return Core.createTextMeasure(size, family, weight, family);
    }
    return value => {
      let total = 0;
      for (const ch of Array.from(String(value || ''))) total += fallbackGlyphWidth(ch) * size;
      return total;
    };
  }

  // Mixed Korean/English syntactic bonding rules
  const EN_FORWARD_RE = /^(?:a|an|the|of|to|in|on|at|by|for|with|from|into|onto|upon|per|via|and|or|nor|but|as|is|be|no|if|so|vs\.?)$/i;
  const KO_FORWARD_RE = /^(?:이|그|저|각|총|약|매|전|현|신|구|본|동|해당|및|또는|혹은|즉|단|최대|최소|제)$/u;
  const KO_BACKWARD_RE = /^(?:등|등의|등을|등은|등이|등과|등으로|외|중|내|간|별|상|하|후|전|시|당|기준|이상|이하|미만|초과|이내)[.,:;!?)]*$/u;
  const UNIT_AFTER_NUM_RE = /^(?:mm|cm|m|km|px|pt|dpi|ppi|%|%p|kg|g|t|ms|s|GB|MB|KB|건|명|개|회|단계|차|년|월|일|시간|개월|원|만원|천원|억원|배|종|곳|줄|열|문단)(?:[.,:;!?)]|$)/i;
  const LABEL_BEFORE_NUM_RE = /^(?:Figure|Fig\.?|Table|Step|Phase|Stage|Part|Section|Item|No\.?|Vol\.?|Ch\.?|그림|표|단계|항목|유형|제|안)$/i;
  const OPENING_PUNCT_RE = /^[\p{Ps}\p{Pi}]+$/u;
  const OPEN_END_RE = /[\p{Ps}\p{Pi}]$/u;
  const CLOSING_PUNCT_RE = /^[\p{Pe}\p{Pf}.,:;!?%…·]+/u;
  const RANGE_TOKEN_RE = /^[~～〜–-]$/u;

  function stripLeadOpen(token) {
    return token.replace(/^[\p{Ps}\p{Pi}"']+/u, '');
  }

  function stripTrailClose(token) {
    return token.replace(/[\p{Pe}\p{Pf}.,:;!?"']+$/u, '');
  }

  function bondBreakPenalty(prevToken, nextToken) {
    if (!prevToken || !nextToken) return 0;
    if (OPENING_PUNCT_RE.test(prevToken) || OPEN_END_RE.test(prevToken)) return 800;
    if (CLOSING_PUNCT_RE.test(nextToken)) return 800;
    if (RANGE_TOKEN_RE.test(prevToken) || RANGE_TOKEN_RE.test(nextToken)) return 600;

    const cleanPrev = stripLeadOpen(prevToken);
    const cleanNext = stripTrailClose(nextToken);

    if (/\d$/.test(prevToken) && UNIT_AFTER_NUM_RE.test(nextToken)) return 900;
    if (LABEL_BEFORE_NUM_RE.test(cleanPrev) && /^(?:\d|[A-Z](?:[.)]|$))/.test(cleanNext)) return 900;
    if (/^\d{2,4}년$/u.test(prevToken) && /^\d{1,2}월/u.test(nextToken)) return 850;
    if (/^\d{1,2}월$/u.test(prevToken) && /^\d{1,2}일/u.test(nextToken)) return 850;

    if (EN_FORWARD_RE.test(cleanPrev)) return 520;
    if (KO_FORWARD_RE.test(cleanPrev)) return 520;
    if (KO_BACKWARD_RE.test(nextToken)) return 520;
    return 0;
  }

  function analyzeRagQuality(lineWidths, maxWidth, options = {}) {
    const widths = Array.isArray(lineWidths) ? lineWidths.filter(w => Number.isFinite(w) && w >= 0) : [];
    const n = widths.length;
    if (n <= 1 || !Number.isFinite(maxWidth) || maxWidth <= 0) {
      return { spreadPct: 0, dents: 0, stairs: 0, hasWidow: false, hasStub: false, uneven: false };
    }
    const fills = widths.map(w => (w / maxWidth) * 100);
    const bodyFills = n >= 3 ? fills.slice(0, -1) : fills;
    const spreadPct = round1(Math.max(...bodyFills) - Math.min(...bodyFills));

    let dents = 0;
    for (let i = 1; i < n - 1; i++) {
      const neighborMin = Math.min(fills[i - 1], fills[i + 1]);
      if (neighborMin - fills[i] > DENT_THRESHOLD_PCT) dents++;
    }

    let stairs = 0;
    const stairLimit = n >= 4 ? n - 1 : 0;
    for (let i = 0; i <= stairLimit - 3; i++) {
      const d1 = fills[i + 1] - fills[i];
      const d2 = fills[i + 2] - fills[i + 1];
      if ((d1 >= STAIR_STEP_PCT && d2 >= STAIR_STEP_PCT) ||
          (d1 <= -STAIR_STEP_PCT && d2 <= -STAIR_STEP_PCT)) {
        stairs++;
      }
    }

    const lastFill = fills[n - 1];
    const hasStub = lastFill < STUB_FILL_PCT;
    let hasWidow = false;
    if (Array.isArray(options.lineWordCounts) && options.lineWordCounts.length === n) {
      hasWidow = options.lineWordCounts[n - 1] === 1;
    } else if (Array.isArray(options.lines) && options.lines.length === n) {
      const lastTokens = String(options.lines[n - 1] || '').trim().split(/\s+/).filter(Boolean);
      hasWidow = lastTokens.length === 1;
    } else {
      hasWidow = lastFill < 20;
    }

    const uneven = spreadPct > BALANCED_SPREAD_THRESHOLD || dents > 0 || stairs > 0 || hasWidow || hasStub;
    return { spreadPct, dents, stairs, hasWidow, hasStub, uneven };
  }

  function greedyWrapTokens(tokens, maxWidth, measure) {
    const lines = [];
    let current = [];
    let currentText = '';
    for (const token of tokens) {
      const nextText = currentText ? currentText + ' ' + token : token;
      if (current.length > 0 && measure(nextText) > maxWidth) {
        lines.push({ text: currentText, tokens: current, width: measure(currentText) });
        current = [token];
        currentText = token;
      } else {
        current.push(token);
        currentText = nextText;
      }
    }
    if (current.length) {
      lines.push({ text: currentText, tokens: current, width: measure(currentText) });
    }
    return lines;
  }

  function applyTrackingMetrics(baseW, gaps, spaces, trackingUnits, fontSize, spaceW, maxTrackingUnits, maxWordSpacingPct) {
    const t = Math.round(trackingUnits || 0);
    if (!t || !maxTrackingUnits) {
      return { width: baseW, trackingUnits: 0, trackingEm: 0, wordSpacingPx: 0 };
    }
    const trackingEm = Math.round(t) / 1000;
    const wordPct = (t / maxTrackingUnits) * maxWordSpacingPct;
    const wordSpacingPx = round2((wordPct / 100) * spaceW);
    const width = baseW + gaps * trackingEm * fontSize + spaces * wordSpacingPx;
    return { width, trackingUnits: t, trackingEm, wordSpacingPx };
  }

  function solveParagraphDP(tokens, config) {
    const {
      maxWidth, fontSize, spaceW, measure,
      maxTrackingUnits, minTrackingUnits, maxWordSpacingPct,
      targetSpreadPct, baseLineCount, maxLines
    } = config;
    const m = tokens.length;

    // Precompute span text, base width, grapheme gaps, space count, delta per 1 tracking unit
    const spanText = Array.from({ length: m }, () => new Array(m + 1));
    const spanBaseW = Array.from({ length: m }, () => new Float64Array(m + 1));
    const spanGaps = Array.from({ length: m }, () => new Int32Array(m + 1));
    const spanDeltaPerUnit = Array.from({ length: m }, () => new Float64Array(m + 1));
    const feasibleEnds = Array.from({ length: m }, () => []);

    const pxPerTrackUnit = fontSize / 1000;
    const pxPerWordUnit = (maxWordSpacingPct / (100 * maxTrackingUnits)) * spaceW;

    for (let i = 0; i < m; i++) {
      let text = '';
      for (let j = i + 1; j <= m; j++) {
        text = j === i + 1 ? tokens[i] : text + ' ' + tokens[j - 1];
        const baseW = measure(text);
        const gaps = Math.max(0, graphemeCount(text) - 1);
        const spaces = j - i - 1;
        const deltaPerUnit = gaps * pxPerTrackUnit + spaces * pxPerWordUnit;
        const minW = baseW + minTrackingUnits * deltaPerUnit;
        const isLast = j === m;
        if (!isLast && minW > maxWidth + 0.01 && j > i + 1) break;
        if (isLast && baseW > maxWidth + 0.01 && j > i + 1) break;
        spanText[i][j] = text;
        spanBaseW[i][j] = baseW;
        spanGaps[i][j] = gaps;
        spanDeltaPerUnit[i][j] = deltaPerUnit;
        feasibleEnds[i].push(j);
      }
    }

    const lineCap = Number.isInteger(maxLines) && maxLines >= 1
      ? Math.max(1, maxLines)
      : Math.max(2, baseLineCount + 1);
    const totalLinearW = measure(tokens.join(' '));
    const avgFillPct = Math.round((totalLinearW / Math.max(1, baseLineCount * maxWidth)) * 100);
    const bodyFillPct = Math.round((totalLinearW / Math.max(1, (baseLineCount - 0.35) * maxWidth)) * 100);
    const rawTargets = baseLineCount <= 2
      ? [92, 82, 72, 64, avgFillPct]
      : [95, 90, 85, 80, 75, bodyFillPct, avgFillPct];
    const targetCandidates = [...new Set(rawTargets.map(v => Math.max(58, Math.min(97, v))))];
    const halfBand = targetSpreadPct / 2;
    const BEAM_WIDTH = 32;

    let bestSolution = null;

    for (const targetPct of targetCandidates) {
      const targetW = (targetPct / 100) * maxWidth;
      const states = Array.from({ length: m + 1 }, () => []);
      states[0].push({
        cost: 0,
        bondCost: 0,
        lineCount: 0,
        prevU: 0,
        prevFill: -1,
        prevPrevFill: -1,
        path: []
      });

      for (let i = 0; i < m; i++) {
        const currentStates = states[i];
        if (!currentStates.length) continue;
        if (currentStates.length > BEAM_WIDTH) {
          currentStates.sort((a, b) => a.cost - b.cost);
          currentStates.length = BEAM_WIDTH;
        }

        const ends = feasibleEnds[i];
        for (const state of currentStates) {
          if (state.lineCount >= lineCap) continue;
          for (const j of ends) {
            const isLast = j === m;
            const baseW = spanBaseW[i][j];
            const gaps = spanGaps[i][j];
            const spaces = j - i - 1;
            const deltaPerUnit = spanDeltaPerUnit[i][j];
            const nextLineCount = state.lineCount + 1;

            // Prune absurdly narrow non-last lines when not forced
            if (!isLast && j > i + 1) {
              const maxPossibleW = baseW + maxTrackingUnits * deltaPerUnit;
              if (maxPossibleW < maxWidth * 0.36) continue;
            }

            const bondCost = isLast ? 0 : bondBreakPenalty(tokens[j - 1], tokens[j]);

            let trackingCandidates;
            if (isLast) {
              trackingCandidates = [0];
            } else {
              const set = new Set();
              const maxFitT = deltaPerUnit > 1e-6
                ? Math.min(maxTrackingUnits, Math.floor((maxWidth - 0.15 - baseW) / deltaPerUnit))
                : maxTrackingUnits;
              if (maxFitT < minTrackingUnits) {
                if (j > i + 1) continue;
                set.add(minTrackingUnits);
              } else {
                const idealT = deltaPerUnit > 1e-6
                  ? Math.round((targetW - baseW) / deltaPerUnit)
                  : 0;
                const clampedIdeal = Math.max(minTrackingUnits, Math.min(maxFitT, idealT));
                set.add(clampedIdeal);
                if (0 >= minTrackingUnits && 0 <= maxFitT) set.add(0);
                const prevT = Math.round(state.prevU * 10);
                if (state.lineCount > 0 && prevT >= minTrackingUnits && prevT <= maxFitT) {
                  set.add(prevT);
                  const midT = Math.max(minTrackingUnits, Math.min(maxFitT, Math.round((clampedIdeal + prevT) / 2)));
                  set.add(midT);
                }
                if (baseW > maxWidth) {
                  set.add(maxFitT);
                }
              }
              trackingCandidates = Array.from(set);
            }

            for (const tUnits of trackingCandidates) {
              const adjusted = applyTrackingMetrics(
                baseW, gaps, spaces, tUnits, fontSize, spaceW, maxTrackingUnits, maxWordSpacingPct
              );
              if (!isLast && adjusted.width > maxWidth + 0.05 && j > i + 1) continue;
              if (isLast && adjusted.width > maxWidth + 0.05 && j > i + 1) continue;

              const fillPct = (adjusted.width / maxWidth) * 100;
              const uNorm = adjusted.trackingUnits / 10; // 1.0 == 0.01em
              let stepCost = bondCost;

              if (isLast) {
                const wordCount = j - i;
                if (nextLineCount >= 2 && wordCount === 1) stepCost += 9000;
                if (nextLineCount >= 2 && fillPct < STUB_FILL_PCT) {
                  stepCost += 60 + 2 * (STUB_FILL_PCT - fillPct);
                }
                if (nextLineCount === 2 && state.prevFill >= 0) {
                  const diff2 = Math.abs(state.prevFill - fillPct);
                  stepCost += 0.9 * diff2 * diff2;
                  if (fillPct > state.prevFill + 6) stepCost += 75;
                }
                if (nextLineCount > baseLineCount) {
                  stepCost += 360 * (nextLineCount - baseLineCount);
                }
              } else {
                const diff = Math.abs(fillPct - targetPct);
                const excess = Math.max(0, diff - halfBand);
                stepCost += 6 * excess * excess + 0.7 * diff * diff;
                if (baseLineCount >= 3 && fillPct < 65) {
                  stepCost += 4 * (65 - fillPct) * (65 - fillPct);
                }
                stepCost += 12 * uNorm * uNorm;
                if (state.lineCount > 0) {
                  const jump = state.prevU - uNorm;
                  stepCost += 20 * jump * jump;
                }
              }

              // Dent & stair penalties once we know previous two lines
              if (state.lineCount >= 2 && state.prevPrevFill >= 0 && state.prevFill >= 0) {
                const neighborMin = Math.min(state.prevPrevFill, fillPct);
                const dent = neighborMin - state.prevFill;
                if (dent > DENT_THRESHOLD_PCT) {
                  stepCost += 8 * dent * dent;
                }
                if (!isLast) {
                  const d1 = state.prevFill - state.prevPrevFill;
                  const d2 = fillPct - state.prevFill;
                  if ((d1 >= STAIR_STEP_PCT && d2 >= STAIR_STEP_PCT) ||
                      (d1 <= -STAIR_STEP_PCT && d2 <= -STAIR_STEP_PCT)) {
                    stepCost += 170;
                  }
                }
              }

              const nextState = {
                cost: state.cost + stepCost,
                bondCost: state.bondCost + bondCost,
                lineCount: nextLineCount,
                prevU: isLast ? 0 : uNorm,
                prevFill: fillPct,
                prevPrevFill: state.prevFill,
                path: state.path.concat([{
                  text: spanText[i][j],
                  wordCount: j - i,
                  trackingUnits: adjusted.trackingUnits,
                  trackingEm: adjusted.trackingEm,
                  wordSpacingPx: adjusted.wordSpacingPx,
                  width: round2(adjusted.width),
                  fillPct: round1(fillPct)
                }])
              };
              states[j].push(nextState);
            }
          }
        }
      }

      for (const finalState of states[m]) {
        const widths = finalState.path.map(l => l.width);
        const wordCounts = finalState.path.map(l => l.wordCount);
        const quality = analyzeRagQuality(widths, maxWidth, { lineWordCounts: wordCounts });
        const usedMaxTrack = finalState.path.reduce((acc, l) => Math.max(acc, Math.abs(l.trackingUnits)), 0);
        const compositeScore =
          (quality.hasWidow ? 9000 : 0) +
          (quality.hasStub ? 80 : 0) +
          quality.dents * 420 +
          quality.stairs * 220 +
          quality.spreadPct * quality.spreadPct * 1.4 +
          finalState.bondCost * 0.9 +
          (finalState.cost - finalState.bondCost) * 0.25 +
          usedMaxTrack * 0.8 +
          Math.max(0, finalState.lineCount - baseLineCount) * 450;

        if (!bestSolution || compositeScore < bestSolution.compositeScore) {
          bestSolution = {
            lines: finalState.path,
            quality,
            usedMaxTrack,
            compositeScore
          };
        }
      }
    }

    return bestSolution;
  }

  function computeGoodRagLines(text, options = {}) {
    const raw = String(text ?? '');
    const mode = Object.hasOwn(RAG_PRESETS, options.mode) ? options.mode : 'natural';
    const preset = RAG_PRESETS[mode];
    const maxWidth = Number(options.maxWidth) || 0;
    const fontSize = Number.isFinite(options.fontSize) && options.fontSize > 0 ? options.fontSize : 16;
    const align = options.align || 'left';
    const role = options.role || 'body';
    const isHeading = Boolean(options.isHeading) || role === 'header';
    const mm = Number.isFinite(options.mm) && options.mm > 0 ? options.mm : 160;
    const viewWidth = Number.isFinite(options.viewWidth) && options.viewWidth > 0 ? options.viewWidth : 600;
    const measure = resolveMeasure(options);
    const spaceW = Math.max(fontSize * 0.2, measure(' '));

    const paragraphs = raw.split(/\r\n?|\n/);
    const buildBaseline = () => {
      const out = [];
      for (const para of paragraphs) {
        const tokens = para.trim().split(/\s+/).filter(Boolean);
        if (!tokens.length) {
          out.push({ text: '', trackingEm: 0, wordSpacingPx: 0, fillPct: 0, trackingUnits: 0, width: 0 });
          continue;
        }
        const wrapped = maxWidth > 0
          ? greedyWrapTokens(tokens, maxWidth, measure)
          : [{ text: tokens.join(' '), tokens, width: measure(tokens.join(' ')) }];
        for (const l of wrapped) {
          out.push({
            text: l.text,
            trackingEm: 0,
            wordSpacingPx: 0,
            fillPct: maxWidth > 0 ? round1((l.width / maxWidth) * 100) : 0,
            trackingUnits: 0,
            width: round2(l.width)
          });
        }
      }
      return out;
    };

    const baselineLines = buildBaseline();
    const baselineWidths = baselineLines.filter(l => l.text).map(l => l.width);
    const baselineWords = baselineLines.filter(l => l.text).map(l => l.text.split(/\s+/).filter(Boolean).length);
    const overallBefore = analyzeRagQuality(baselineWidths, maxWidth, { lineWordCounts: baselineWords });

    const skipped = reason => ({
      applied: false,
      skippedReason: reason,
      skippedLabel: RAG_SKIP_LABELS[reason] || reason,
      lines: baselineLines,
      before: overallBefore,
      after: overallBefore,
      maxTrackingUnits: 0,
      limitTrackingUnits: preset.maxTrackingUnits
    });

    if (mode === 'off') return skipped('mode-off');
    if (isHeading) return skipped('heading');
    if (['metric', 'badge', 'arrow', 'connector'].includes(role)) return skipped('metric-or-badge');
    if (align !== 'left') return skipped('non-left-align');
    if (maxWidth < MIN_BOX_WIDTH_PX) return skipped('narrow-box');

    const totalWordCount = paragraphs.reduce((acc, p) => acc + (p.trim() ? p.trim().split(/\s+/).length : 0), 0);
    if (totalWordCount < MIN_WORD_COUNT) return skipped('short-text');
    if (baselineLines.filter(l => l.text).length < 2) return skipped('single-line');

    const fontPt = fontSize * (mm * 72) / (25.4 * viewWidth);
    const isSmallFont = fontPt <= SMALL_FONT_PT_THRESHOLD || fontSize <= 11;
    const maxTrackingUnits = preset.maxTrackingUnits;
    const minTrackingUnits = isSmallFont
      ? Math.max(SMALL_FONT_MAX_NEG_UNITS, -Math.floor(maxTrackingUnits / 2))
      : -maxTrackingUnits;

    const finalLines = [];
    let anyApplied = false;
    let maxUsedTracking = 0;
    let firstSkipReason = null;
    const beforeMetricsList = [];
    const afterMetricsList = [];

    for (const para of paragraphs) {
      const tokens = para.trim().split(/\s+/).filter(Boolean);
      if (!tokens.length) {
        finalLines.push({ text: '', trackingEm: 0, wordSpacingPx: 0, fillPct: 0, trackingUnits: 0, width: 0 });
        continue;
      }
      const baseWrapped = greedyWrapTokens(tokens, maxWidth, measure);
      const basePack = baseWrapped.map(l => ({
        text: l.text,
        trackingEm: 0,
        wordSpacingPx: 0,
        fillPct: round1((l.width / maxWidth) * 100),
        trackingUnits: 0,
        width: round2(l.width)
      }));

      if (tokens.length < MIN_WORD_COUNT) {
        if (!firstSkipReason) firstSkipReason = 'short-text';
        finalLines.push(...basePack);
        continue;
      }
      if (baseWrapped.length < 2) {
        if (!firstSkipReason) firstSkipReason = 'single-line';
        finalLines.push(...basePack);
        continue;
      }
      if (tokens.some(tok => measure(tok) > maxWidth)) {
        if (!firstSkipReason) firstSkipReason = 'oversize-token';
        finalLines.push(...basePack);
        continue;
      }

      const paraBefore = analyzeRagQuality(
        baseWrapped.map(l => l.width),
        maxWidth,
        { lineWordCounts: baseWrapped.map(l => l.tokens.length) }
      );
      beforeMetricsList.push(paraBefore);

      if (!paraBefore.uneven) {
        firstSkipReason = 'already-balanced';
        afterMetricsList.push(paraBefore);
        finalLines.push(...basePack);
        continue;
      }

      const paraMaxLines = Number.isInteger(options.maxLines) && options.maxLines >= 1
        ? (paragraphs.length === 1 ? options.maxLines : baseWrapped.length)
        : undefined;

      const solved = solveParagraphDP(tokens, {
        maxWidth,
        fontSize,
        spaceW,
        measure,
        maxTrackingUnits,
        minTrackingUnits,
        maxWordSpacingPct: preset.maxWordSpacingPct,
        targetSpreadPct: preset.targetSpreadPct,
        baseLineCount: baseWrapped.length,
        maxLines: paraMaxLines
      });

      if (!solved) {
        if (!firstSkipReason) firstSkipReason = 'no-improvement';
        afterMetricsList.push(paraBefore);
        finalLines.push(...basePack);
        continue;
      }

      // Verify exact text preservation & last-line protection
      const rebuilt = solved.lines.map(l => l.text).join(' ');
      const expected = tokens.join(' ');
      const lastLine = solved.lines.at(-1);
      const lastLineClean = lastLine && lastLine.trackingEm === 0 && lastLine.wordSpacingPx === 0;

      const beforeDefects = (paraBefore.hasWidow ? 10 : 0) + paraBefore.dents * 3 + paraBefore.stairs * 2 + (paraBefore.hasStub ? 2 : 0);
      const afterDefects = (solved.quality.hasWidow ? 10 : 0) + solved.quality.dents * 3 + solved.quality.stairs * 2 + (solved.quality.hasStub ? 2 : 0);
      const improvedSpread = solved.quality.spreadPct <= paraBefore.spreadPct + 0.05;
      const strictlyBetter = afterDefects < beforeDefects || solved.quality.spreadPct < paraBefore.spreadPct - 0.1;
      const fixedWidowCleanly = paraBefore.hasWidow && !solved.quality.hasWidow &&
        solved.quality.spreadPct <= Math.max(paraBefore.spreadPct + 4, BALANCED_SPREAD_THRESHOLD + 4);

      if (rebuilt === expected && lastLineClean && ((improvedSpread && strictlyBetter) || fixedWidowCleanly)) {
        anyApplied = true;
        maxUsedTracking = Math.max(maxUsedTracking, solved.usedMaxTrack);
        afterMetricsList.push(solved.quality);
        finalLines.push(...solved.lines.map(l => ({
          text: l.text,
          trackingEm: l.trackingEm,
          wordSpacingPx: l.wordSpacingPx,
          fillPct: l.fillPct,
          trackingUnits: l.trackingUnits,
          width: l.width
        })));
      } else {
        if (!firstSkipReason) firstSkipReason = 'no-improvement';
        afterMetricsList.push(paraBefore);
        finalLines.push(...basePack);
      }
    }

    if (!anyApplied) {
      return skipped(firstSkipReason || 'already-balanced');
    }

    const aggregateQuality = list => {
      if (!list.length) return overallBefore;
      if (list.length === 1) return list[0];
      const avgSpread = round1(list.reduce((s, q) => s + q.spreadPct, 0) / list.length);
      const dents = list.reduce((s, q) => s + q.dents, 0);
      const stairs = list.reduce((s, q) => s + q.stairs, 0);
      const hasWidow = list.some(q => q.hasWidow);
      const hasStub = list.some(q => q.hasStub);
      return {
        spreadPct: avgSpread,
        dents,
        stairs,
        hasWidow,
        hasStub,
        uneven: avgSpread > BALANCED_SPREAD_THRESHOLD || dents > 0 || stairs > 0 || hasWidow || hasStub
      };
    };

    return {
      applied: true,
      skippedReason: null,
      skippedLabel: null,
      lines: finalLines,
      before: aggregateQuality(beforeMetricsList),
      after: aggregateQuality(afterMetricsList),
      maxTrackingUnits: maxUsedTracking,
      limitTrackingUnits: maxTrackingUnits
    };
  }

  function auditBoardRag(board, options = {}) {
    const mode = Object.hasOwn(RAG_PRESETS, options.mode)
      ? options.mode
      : (Object.hasOwn(RAG_PRESETS, board?.ragMode) ? board.ragMode : 'off');
    const previewMode = options.previewMode || (mode === 'off' ? 'natural' : mode);
    const limitTrackingUnits = RAG_PRESETS[mode]?.maxTrackingUnits || 0;
    const records = [];

    if (board && typeof Core.renderBoardSVG === 'function') {
      Core.renderBoardSVG(board, {
        asString: true,
        editing: false,
        forExport: false,
        showChecks: board.showChecks,
        ragAudit: records,
        ragAuditMode: mode === 'off' ? previewMode : mode
      });
    }

    const items = records.map(rec => {
      const activeApplied = mode !== 'off' && rec.applied;
      const skippedReason = activeApplied ? null : (rec.skippedReason || (mode === 'off' ? 'mode-off' : 'no-improvement'));
      return {
        ...rec,
        applied: activeApplied,
        wouldApply: rec.applied,
        skippedReason,
        skippedLabel: skippedReason ? (RAG_SKIP_LABELS[skippedReason] || skippedReason) : null
      };
    });

    const appliedItems = items.filter(it => it.applied);
    const candidateItems = items.filter(it => it.wouldApply);
    const skippedItems = items.filter(it => !it.applied);

    const avgBeforeSpreadPct = appliedItems.length
      ? round1(appliedItems.reduce((s, it) => s + it.before.spreadPct, 0) / appliedItems.length)
      : (candidateItems.length
        ? round1(candidateItems.reduce((s, it) => s + it.before.spreadPct, 0) / candidateItems.length)
        : 0);
    const avgAfterSpreadPct = appliedItems.length
      ? round1(appliedItems.reduce((s, it) => s + it.after.spreadPct, 0) / appliedItems.length)
      : avgBeforeSpreadPct;

    const widowsResolved = appliedItems.filter(it => it.before.hasWidow && !it.after.hasWidow).length;
    const dentsResolved = appliedItems.reduce((s, it) => s + Math.max(0, it.before.dents - it.after.dents), 0);
    const stairsResolved = appliedItems.reduce((s, it) => s + Math.max(0, it.before.stairs - it.after.stairs), 0);
    const stubsResolved = appliedItems.filter(it => it.before.hasStub && !it.after.hasStub).length;
    const maxTrackingUnits = appliedItems.reduce((m, it) => Math.max(m, it.maxTrackingUnits || 0), 0);

    const skipCounts = {};
    for (const it of skippedItems) {
      const key = it.skippedReason || 'other';
      skipCounts[key] = (skipCounts[key] || 0) + 1;
    }

    return {
      mode,
      limitTrackingUnits,
      totalCount: items.length,
      appliedCount: appliedItems.length,
      skippedCount: skippedItems.length,
      candidateCount: candidateItems.length,
      avgBeforeSpreadPct,
      avgAfterSpreadPct,
      widowsResolved,
      dentsResolved,
      stairsResolved,
      stubsResolved,
      maxTrackingUnits,
      skipCounts,
      items
    };
  }

  Object.assign(Core, {
    RAG_PRESETS,
    RAG_SKIP_LABELS,
    analyzeRagQuality,
    computeGoodRagLines,
    auditBoardRag
  });
})(typeof globalThis !== 'undefined' ? globalThis : window);
