(function (root) {
  'use strict';
  const Core = (root.DiffPlateCore = root.DiffPlateCore || {});

  function countChars(value) {
    const raw = Array.isArray(value) ? value.join(' ') : String(value ?? '');
    return raw.replace(/\[확인필요\]/g, '').replace(/\s+/g, ' ').trim().length;
  }

  function widthFactor(mm) {
    const w = Number(mm) || 160;
    if (w <= 80) return 0.72;
    if (w <= 105) return 0.82;
    if (w <= 135) return 0.90;
    return 1.0;
  }

  function medianOf(nums) {
    if (!nums.length) return 0;
    const sorted = nums.slice().sort((a, b) => a - b);
    const mid = Math.floor(sorted.length / 2);
    return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
  }

  function buildSlotGroups(board) {
    const groups = [];
    const wf = widthFactor(board.mm);
    const scale = n => Math.max(8, Math.round(n * wf));
    const kind = board.kind;

    const addGroup = (groupKey, items, baseRecommended, options = {}) => {
      if (!Array.isArray(items) || !items.length) return;
      groups.push({
        groupKey,
        recommended: scale(baseRecommended),
        allowImbalance: options.allowImbalance !== false,
        items: items.map(it => ({
          path: it.path,
          chars: countChars(it.value),
          raw: it.value
        }))
      });
    };

    if (kind === 'process' && board.process) {
      const cols = board.process.cols || 3;
      const colFactor = cols >= 6 ? 0.65 : cols === 4 ? 0.85 : 1.0;
      const steps = board.process.steps || [];
      addGroup('process.steps.title', steps.map((s, i) => ({ path: 'process.steps.' + i + '.title', value: s.title })), Math.round(18 * colFactor));
      addGroup('process.steps.items', steps.map((s, i) => ({ path: 'process.steps.' + i + '.items', value: s.items })), Math.round(34 * colFactor));
      const pillars = board.process.pillars || [];
      addGroup('process.pillars.title', pillars.map((p, i) => ({ path: 'process.pillars.' + i + '.title', value: p.title })), 18);
      addGroup('process.pillars.desc', pillars.map((p, i) => ({ path: 'process.pillars.' + i + '.desc', value: p.desc })), 34);
    } else if (kind === 'matrix' && board.matrix) {
      const qs = board.matrix.quadrants || [];
      const colFactor = (board.matrix.gridCols || 2) >= 3 ? 0.8 : 1.0;
      addGroup('matrix.quadrants.title', qs.map((q, i) => ({ path: 'matrix.quadrants.' + i + '.title', value: q.title })), Math.round(20 * colFactor));
      addGroup('matrix.quadrants.items', qs.map((q, i) => ({ path: 'matrix.quadrants.' + i + '.items', value: q.items })), Math.round(48 * colFactor));
    } else if (kind === 'compare' && board.compare) {
      const pairs = board.compare.pairs || [];
      addGroup('compare.pairs.leftTitle', pairs.map((p, i) => ({ path: 'compare.pairs.' + i + '.leftTitle', value: p.leftTitle })), 20);
      addGroup('compare.pairs.rightTitle', pairs.map((p, i) => ({ path: 'compare.pairs.' + i + '.rightTitle', value: p.rightTitle })), 20);
      addGroup('compare.pairs.leftDesc', pairs.map((p, i) => ({ path: 'compare.pairs.' + i + '.leftDesc', value: p.leftDesc })), 38);
      addGroup('compare.pairs.rightDesc', pairs.map((p, i) => ({ path: 'compare.pairs.' + i + '.rightDesc', value: p.rightDesc })), 38);
    } else if (kind === 'cycle' && board.cycle) {
      const nodes = board.cycle.nodes || [];
      addGroup('cycle.nodes.title', nodes.map((n, i) => ({ path: 'cycle.nodes.' + i + '.title', value: n.title })), 16);
      addGroup('cycle.nodes.desc', nodes.map((n, i) => ({ path: 'cycle.nodes.' + i + '.desc', value: n.desc })), 32);
    } else if (kind === 'bento' && board.bento) {
      const colFactor = (board.bento.cols || 2) >= 3 ? 0.8 : 1.0;
      const grps = board.bento.groups || [];
      addGroup('bento.groups.title', grps.map((g, i) => ({ path: 'bento.groups.' + i + '.title', value: g.title })), Math.round(22 * colFactor));
      grps.forEach((g, gi) => {
        const its = g.items || [];
        addGroup('bento.groups.' + gi + '.items.text', its.map((it, ii) => ({ path: 'bento.groups.' + gi + '.items.' + ii + '.text', value: it.text })), Math.round(30 * colFactor));
        addGroup('bento.groups.' + gi + '.items.sub', its.map((it, ii) => ({ path: 'bento.groups.' + gi + '.items.' + ii + '.sub', value: it.sub })), Math.round(42 * colFactor));
      });
    } else if (kind === 'hybrid' && board.hybrid) {
      const dn = board.hybrid.diagramNodes || [];
      addGroup('hybrid.diagramNodes.title', dn.map((d, i) => ({ path: 'hybrid.diagramNodes.' + i + '.title', value: d.title })), 18);
      addGroup('hybrid.diagramNodes.sub', dn.map((d, i) => ({ path: 'hybrid.diagramNodes.' + i + '.sub', value: d.sub })), 30);
      const rows = board.hybrid.rows || [];
      const colCount = Math.max(1, (board.hybrid.columns || []).length);
      const cellMax = Math.max(16, Math.round(90 / colCount));
      for (let c = 0; c < colCount; c++) {
        addGroup('hybrid.rows.col.' + c, rows.map((r, ri) => ({ path: 'hybrid.rows.' + ri + '.cells.' + c, value: r.cells?.[c] || '' })), cellMax);
      }
    } else if (kind === 'hierarchy' && board.hierarchy) {
      const nodes = board.hierarchy.nodes || [];
      addGroup('hierarchy.nodes.label', nodes.map((n, i) => ({ path: 'hierarchy.nodes.' + i + '.label', value: n.label })), 20);
      addGroup('hierarchy.nodes.desc', nodes.map((n, i) => ({ path: 'hierarchy.nodes.' + i + '.desc', value: n.desc })), 34);
    } else if (kind === 'kpi' && board.kpi) {
      const kpi = board.kpi;
      addGroup('kpi.pillars.title', (kpi.pillars || []).map((p, i) => ({ path: 'kpi.pillars.' + i + '.title', value: p.title })), 18);
      addGroup('kpi.pillars.sub', (kpi.pillars || []).map((p, i) => ({ path: 'kpi.pillars.' + i + '.sub', value: p.sub })), 34);
      addGroup('kpi.leftSteps.title', (kpi.leftSteps || []).map((s, i) => ({ path: 'kpi.leftSteps.' + i + '.title', value: s.title })), 18);
      addGroup('kpi.leftSteps.sub', (kpi.leftSteps || []).map((s, i) => ({ path: 'kpi.leftSteps.' + i + '.sub', value: s.sub })), 34);
      addGroup('kpi.kpis.label', (kpi.kpis || []).map((k, i) => ({ path: 'kpi.kpis.' + i + '.label', value: k.label })), 18);
    } else if (kind === 'timeline' && board.timeline) {
      const evs = board.timeline.events || [];
      addGroup('timeline.events.title', evs.map((e, i) => ({ path: 'timeline.events.' + i + '.title', value: e.title })), 18);
      addGroup('timeline.events.desc', evs.map((e, i) => ({ path: 'timeline.events.' + i + '.desc', value: e.desc })), 36);
    } else if (kind === 'swimlane' && board.swimlane) {
      const steps = board.swimlane.steps || [];
      addGroup('swimlane.steps.title', steps.map((s, i) => ({ path: 'swimlane.steps.' + i + '.title', value: s.title })), 18);
      addGroup('swimlane.steps.desc', steps.map((s, i) => ({ path: 'swimlane.steps.' + i + '.desc', value: s.desc })), 32);
    } else if (kind === 'layers' && board.layers) {
      const pillars = board.layers.pillars || [];
      const tiers = board.layers.tiers || [];
      addGroup('layers.pillars.title', pillars.map((p, i) => ({ path: 'layers.pillars.' + i + '.title', value: p.title })), 18);
      addGroup('layers.pillars.items', pillars.map((p, i) => ({ path: 'layers.pillars.' + i + '.items', value: p.items })), 36);
      addGroup('layers.tiers.title', tiers.map((t, i) => ({ path: 'layers.tiers.' + i + '.title', value: t.title })), 22);
      addGroup('layers.tiers.items', tiers.map((t, i) => ({ path: 'layers.tiers.' + i + '.items', value: t.items })), 52);
    } else if (kind === 'waterfall' && board.waterfall) {
      const wf = board.waterfall;
      addGroup('waterfall.kpis.label', (wf.kpis || []).map((k, i) => ({ path: 'waterfall.kpis.' + i + '.label', value: k.label })), 20);
      addGroup('waterfall.bars.label', (wf.bars || []).map((b, i) => ({ path: 'waterfall.bars.' + i + '.label', value: b.label })), 18);
      addGroup('waterfall.columns.body', (wf.columns || []).map((c, i) => ({ path: 'waterfall.columns.' + i + '.body', value: c.body })), 48);
    } else if (kind === 'slope' && board.slope) {
      const sl = board.slope;
      addGroup('slope.series.name', (sl.series || []).map((s, i) => ({ path: 'slope.series.' + i + '.name', value: s.name })), 24);
    } else if (kind === 'skyline' && board.skyline) {
      const sk = board.skyline;
      addGroup('skyline.strataItems.label', (sk.strataItems || []).map((s, i) => ({ path: 'skyline.strataItems.' + i + '.label', value: s.label })), 20);
    } else if (kind === 'sankey' && board.sankey) {
      const sn = board.sankey;
      addGroup('sankey.sources.detailTitle', (sn.sources || []).map((s, i) => ({ path: 'sankey.sources.' + i + '.detailTitle', value: s.detailTitle })), 24);
      addGroup('sankey.linkages.title', (sn.linkages || []).map((l, i) => ({ path: 'sankey.linkages.' + i + '.title', value: l.title })), 22);
    } else if (kind === 'lollipop' && board.lollipop) {
      const lo = board.lollipop;
      addGroup('lollipop.items.label', (lo.items || []).map((it, i) => ({ path: 'lollipop.items.' + i + '.label', value: it.label })), 20);
      addGroup('lollipop.takeaways.body', (lo.takeaways || []).map((t, i) => ({ path: 'lollipop.takeaways.' + i + '.body', value: t.body })), 52);
    } else if (Core.STRUCTURE_KINDS.includes(kind)) {
      for (const [list, rows] of Object.entries(board[kind])) {
        if (!Array.isArray(rows) || typeof rows[0] !== 'object') continue;
        for (const key of Object.keys(rows[0])) {
          if (typeof rows[0][key] !== 'string' || ['badge', 'code'].includes(key)) continue;
          const limit = key === 'example' ? 36 : key.endsWith('Text') ? 28 : 18;
          addGroup([kind, list, key].join('.'), rows.map((row, i) => ({
            path: [kind, list, i, key].join('.'), value: row[key]
          })), limit);
        }
      }
      if (kind === 'strata') board.strata.rows.forEach((row, i) => {
        const path = 'strata.rows.' + i + '.cells';
        addGroup(path, row.cells.map((value, j) => ({ path: path + '.' + j, value })), 26);
      });
    }
    return groups;
  }

  function auditTextBalance(board) {
    if (!board || typeof board !== 'object') {
      return { ok: true, issueCount: 0, imbalanceCount: 0, safeMarginCount: 0, statusLabel: '균형 양호', issues: [] };
    }
    const issues = [];
    const seenPaths = new Set();
    const labelOf = path => typeof Core.formatFieldPathKorean === 'function'
      ? Core.formatFieldPathKorean(path, board)
      : path;

    const hasScene = Boolean(board.scene && board.scene.enabled !== false);
    if (hasScene) {
      const measured = typeof Core.measureSceneLayout === 'function' ? Core.measureSceneLayout(board) : null;
      const overflowList = measured?.overflow || [];
      for (const item of overflowList) {
        const idx = board.scene.nodes.findIndex(n => n.id === item.id);
        if (idx < 0) continue;
        const node = board.scene.nodes[idx];
        const useBody = !node.graphic && (node.body || '').trim().length > (node.title || '').trim().length;
        const path = 'scene.nodes.' + idx + (useBody ? '.body' : '.title');
        const currentChars = countChars(useBody ? node.body : node.title);
        const fontSize = Math.max(10, useBody ? (node.bodySize || 16) : (node.titleSize || 18));
        const charsPerLine = Math.max(6, Math.floor((item.availableWidth || node.w) / (fontSize * 0.92)));
        const maxLines = Math.max(1, Math.floor((item.availableHeight || node.h) / (fontSize * 1.25)));
        const recommendedChars = Math.max(6, Math.min(Math.max(6, currentChars - 4), charsPerLine * maxLines));
        seenPaths.add(path);
        issues.push({
          id: 'margin-' + path,
          kind: 'safe-margin',
          path,
          nodeId: node.id,
          locationLabel: labelOf(path),
          currentChars,
          recommendedChars,
          peerAvgChars: 0,
          ratio: recommendedChars > 0 ? Math.round((currentChars / recommendedChars) * 10) / 10 : 1,
          severity: 'warning',
          tip: '안전여백을 넘지 않도록 문구를 약 ' + recommendedChars + '자 이내로 줄이거나 카드 높이를 넓혀 주세요.'
        });
      }
    } else {
      const groups = buildSlotGroups(board);
      for (const group of groups) {
        const nonEmpty = group.items.filter(it => it.chars > 0);
        if (!nonEmpty.length) continue;
        const rec = group.recommended;

        for (const item of nonEmpty) {
          const peers = nonEmpty.filter(other => other.path !== item.path).map(other => other.chars);
          const peerBase = peers.length ? medianOf(peers) : 0;
          const isOverBudget = item.chars > Math.round(rec * 1.25);
          const ratio = peerBase > 0 ? item.chars / peerBase : 1;
          const isImbalanced = group.allowImbalance && peers.length >= 1 &&
            ratio >= 2.2 && (item.chars - peerBase) >= 14 && item.chars >= Math.max(20, Math.round(rec * 0.85));

          if (!isOverBudget && !isImbalanced) continue;
          if (seenPaths.has(item.path)) continue;
          seenPaths.add(item.path);

          const kind = isOverBudget ? 'safe-margin' : 'imbalance';
          const targetChars = isImbalanced && peerBase > 0
            ? Math.min(rec, Math.max(10, Math.round(peerBase * 1.5)))
            : rec;
          const tip = isOverBudget && isImbalanced
            ? '형제 칸 평균(' + Math.round(peerBase) + '자) 대비 ' + ratio.toFixed(1) + '배 길고 권장 범위(' + rec + '자)를 넘었습니다. 문구를 약 ' + targetChars + '자 이내로 줄이거나 2줄로 나눠 균형을 맞추세요.'
            : isOverBudget
              ? '현재 ' + item.chars + '자로 권장 안전여백(' + rec + '자)을 초과했습니다. 문구를 약 ' + rec + '자 이내로 축약하거나 핵심 키워드 위주로 정리하세요.'
              : '형제 칸 평균(' + Math.round(peerBase) + '자) 대비 ' + ratio.toFixed(1) + '배 깁니다. 문구를 약 ' + targetChars + '자 이내로 줄이거나 2줄로 나눠 균형을 맞추세요.';

          issues.push({
            id: kind + '-' + item.path,
            kind,
            path: item.path,
            locationLabel: labelOf(item.path),
            currentChars: item.chars,
            recommendedChars: targetChars,
            peerAvgChars: Math.round(peerBase),
            ratio: Math.round(ratio * 10) / 10,
            severity: 'warning',
            tip
          });
        }
      }
    }

    const safeMarginCount = issues.filter(it => it.kind === 'safe-margin').length;
    const imbalanceCount = issues.filter(it => it.kind === 'imbalance').length;
    let statusLabel = '균형 양호';
    if (safeMarginCount > 0 && imbalanceCount === 0) statusLabel = '안전여백 주의 (' + safeMarginCount + '건)';
    else if (issues.length > 0) statusLabel = '균형 주의 (' + issues.length + '건)';

    return {
      ok: issues.length === 0,
      issueCount: issues.length,
      imbalanceCount,
      safeMarginCount,
      statusLabel,
      issues
    };
  }

  Object.assign(Core, {
    auditTextBalance,
    analyzeTextBalance: auditTextBalance
  });
})(typeof globalThis !== 'undefined' ? globalThis : window);
