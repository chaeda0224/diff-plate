(function (root) {
  'use strict';
  const Core = (root.DiffPlateCore = root.DiffPlateCore || {});

  const seq = index => String(index + 1).padStart(2, '0');
  const TONE_CYCLE = ['navy', 'blue', 'mint', 'white'];
  const cleanLines = value => String(value ?? '').split(/\r?\n/).map(s => s.trim()).filter(Boolean);

  function extractSemanticIR(board) {
    const b = Core.normalizeBoard(board);
    const ir = {
      sourceKind: b.kind,
      title: b.title || '새 도식',
      kicker: b.kicker || '도식',
      brief: b.brief || '',
      summary: { title: '', text: '' },
      axes: { x: '', y: '' },
      groups: [],
      pairs: [],
      edges: [],
      table: { title: '', columns: [], rows: [] },
      metrics: []
    };

    if (b.scene && b.scene.enabled !== false && b.scene.nodes.length) {
      const texts = b.scene.nodes
        .filter(n => n.title?.trim() || n.body?.trim())
        .sort((a, bNode) => Math.abs(a.y - bNode.y) > 16 ? a.y - bNode.y : a.x - bNode.x);
      texts.forEach((node, index) => {
        const lines = cleanLines(node.body);
        ir.groups.push({
          id: 'g' + (index + 1), code: node.number || seq(index),
          title: (node.title || '').split('\n')[0].trim() || ('항목 ' + (index + 1)),
          sub: (node.title || '').split('\n').slice(1).join(' ').trim(),
          items: lines, tone: TONE_CYCLE[index % 4], status: 'normal',
          meta: { icon: node.icon || '' }
        });
      });
      return ir;
    }

    if (b.kind === 'process') {
      const p = b.process;
      p.steps.forEach((step, idx) => {
        ir.groups.push({
          id: step.id, code: step.code || seq(idx), title: step.title,
          sub: [step.duration, step.owner].filter(Boolean).join(' · '),
          items: step.items.slice(), tone: TONE_CYCLE[idx % 4], status: step.status,
          meta: { badge: step.badge, duration: step.duration || '', owner: step.owner || '', icon: step.icon || '' }
        });
      });
      if (p.feedback.enabled && p.feedback.label) {
        ir.summary = { title: '환류', text: p.feedback.label };
      }
      p.pillars.forEach(item => {
        ir.metrics.push({ id: item.id, label: item.title, value: item.metric || item.desc || '-', delta: '', status: item.status });
      });
    } else if (b.kind === 'matrix') {
      const m = b.matrix;
      ir.axes = { x: m.xAxis, y: m.yAxis };
      ir.summary = { title: m.summaryTitle, text: m.summary };
      m.quadrants.forEach((q, idx) => {
        ir.groups.push({
          id: q.id, code: q.code || seq(idx), title: q.title, sub: '',
          items: q.items.slice(), tone: q.tone, status: q.status, meta: {}
        });
      });
    } else if (b.kind === 'compare') {
      const c = b.compare;
      ir.axes = { x: c.leftHeader, y: c.rightHeader };
      if (c.layout === 'multi' && Array.isArray(c.multiCols) && c.multiCols.length) {
        c.multiCols.forEach((col, idx) => {
          ir.groups.push({
            id: col.id, code: seq(idx), title: col.header, sub: '',
            items: col.items.map(it => [it.category, it.title, it.desc].filter(Boolean).join(' · ')),
            tone: col.highlight ? 'navy' : TONE_CYCLE[idx % 4], status: col.highlight ? 'highlight' : 'normal', meta: {}
          });
        });
      } else {
        c.pairs.forEach((pair, idx) => {
          ir.pairs.push(Core.clone(pair));
          ir.groups.push({
            id: pair.id, code: pair.category || seq(idx),
            title: pair.rightTitle || pair.leftTitle,
            sub: pair.leftTitle ? pair.leftTitle + ' → ' + pair.rightTitle : '',
            items: [pair.leftDesc, pair.rightDesc].filter(Boolean),
            tone: TONE_CYCLE[idx % 4], status: pair.status,
            meta: { badge: pair.badge }
          });
        });
      }
    } else if (b.kind === 'cycle') {
      const cy = b.cycle;
      ir.summary = { title: cy.centerTitle, text: cy.centerSub };
      cy.nodes.forEach((n, idx) => {
        ir.groups.push({
          id: n.id, code: n.code || seq(idx), title: n.title, sub: '',
          items: cleanLines(n.desc), tone: TONE_CYCLE[idx % 4], status: n.status,
          meta: { icon: n.icon || '' }
        });
      });
    } else if (b.kind === 'hierarchy') {
      const h = b.hierarchy;
      h.nodes.forEach((n, idx) => {
        ir.groups.push({
          id: n.id, code: seq(idx), title: n.label, sub: n.metric || '',
          items: cleanLines(n.desc), tone: n.tone === 'auto' ? TONE_CYCLE[idx % 4] : n.tone,
          status: n.tone === 'check' ? 'check' : 'normal',
          meta: { parent: n.parent, metric: n.metric || '', icon: n.icon || '' }
        });
      });
      h.edges.forEach(e => ir.edges.push({ id: e.id, from: e.from, to: e.to, label: e.label, dash: e.dash, arrow: e.arrow }));
    } else if (b.kind === 'hybrid') {
      const hy = b.hybrid;
      hy.diagramNodes.forEach((n, idx) => {
        ir.groups.push({
          id: n.id, code: seq(idx), title: n.title, sub: '',
          items: cleanLines(n.sub), tone: TONE_CYCLE[idx % 4], status: n.status,
          meta: { icon: n.icon || '' }
        });
      });
      ir.table = { title: hy.tableTitle, columns: Core.clone(hy.columns), rows: Core.clone(hy.rows) };
    } else if (b.kind === 'kpi') {
      const k = b.kpi;
      k.pillars.forEach((p, idx) => {
        ir.groups.push({
          id: p.id, code: seq(idx), title: p.title, sub: '',
          items: cleanLines(p.sub), tone: TONE_CYCLE[idx % 4], status: p.status,
          meta: { icon: p.icon || '' }
        });
      });
      k.leftSteps.forEach((s, idx) => {
        ir.groups.push({
          id: 'ls-' + s.id, code: seq(ir.groups.length), title: s.title, sub: '',
          items: cleanLines(s.sub), tone: TONE_CYCLE[(idx + 1) % 4], status: s.status, meta: {}
        });
      });
      k.kpis.forEach(m => {
        ir.metrics.push({ id: m.id, label: m.label, value: m.value, delta: m.delta || '', progress: m.progress, status: m.status });
      });
    } else if (b.kind === 'bento') {
      b.bento.groups.forEach((g, idx) => {
        ir.groups.push({
          id: g.id, code: g.mono || seq(idx), title: g.title, sub: '',
          items: g.items.map(it => it.sub ? it.text + ' · ' + it.sub : it.text),
          tone: g.tone, status: g.tone === 'check' ? 'check' : 'normal',
          meta: { icon: g.icon || '', ratio: g.ratio }
        });
      });
    } else if (b.kind === 'timeline') {
      const tl = b.timeline;
      ir.summary = { title: tl.periodLabel, text: tl.axisLabels.join(' → ') };
      tl.events.forEach((ev, idx) => {
        ir.groups.push({
          id: ev.id, code: ev.code || seq(idx), title: ev.title, sub: ev.period,
          items: cleanLines(ev.desc), tone: TONE_CYCLE[idx % 4], status: ev.status,
          meta: { period: ev.period, start: ev.start, span: ev.span, milestone: ev.milestone }
        });
      });
    } else if (b.kind === 'swimlane') {
      const sl = b.swimlane;
      const laneMap = new Map(sl.lanes.map(l => [l.id, l]));
      sl.steps.forEach((st, idx) => {
        const lane = laneMap.get(st.laneId);
        ir.groups.push({
          id: st.id, code: st.code || seq(idx), title: st.title,
          sub: lane ? lane.title : '',
          items: cleanLines(st.desc), tone: lane?.tone || TONE_CYCLE[idx % 4], status: st.status,
          meta: { owner: lane?.title || '', badge: st.badge || st.raci }
        });
      });
      sl.handoffs.forEach(h => ir.edges.push({ id: h.id, from: h.from, to: h.to, label: h.label, dash: h.dash, arrow: 'end' }));
    } else if (b.kind === 'layers') {
      const ly = b.layers;
      ir.summary = { title: ly.roof.label, text: ly.roof.sub };
      [...ly.pillars, ...ly.tiers].forEach((entry, idx) => {
        ir.groups.push({
          id: entry.id, code: entry.code || seq(idx), title: entry.title, sub: entry.sub || '',
          items: entry.items.slice(), tone: entry.tone, status: entry.status, meta: {}
        });
      });
    } else if (b.kind === 'waterfall') {
      const wf = b.waterfall;
      ir.summary = { title: wf.baselineLabel, text: wf.stackedTitle };
      (wf.kpis || []).forEach((k, idx) => ir.metrics.push({ id: 'm' + (idx + 1), label: k.label, value: k.value, delta: '', status: 'normal' }));
      (wf.columns || []).forEach((c, idx) => {
        ir.groups.push({ id: 'g' + (idx + 1), code: c.code || seq(idx), title: c.title, sub: '', items: cleanLines(c.body), tone: TONE_CYCLE[idx % 4], status: 'normal', meta: {} });
      });
    } else if (b.kind === 'slope') {
      const sl = b.slope;
      ir.summary = { title: sl.waffle?.title || '', text: sl.waffle?.summary || '' };
      (sl.series || []).forEach((s, idx) => {
        ir.groups.push({ id: 'g' + (idx + 1), code: seq(idx), title: s.name, sub: s.delta, items: (s.fractions || []).slice(), tone: s.tone, status: 'normal', meta: {} });
      });
    } else if (b.kind === 'skyline') {
      const sk = b.skyline;
      ir.summary = { title: sk.anchorValue, text: sk.anchorSub };
      (sk.strataItems || []).forEach((s, idx) => {
        ir.groups.push({ id: 'g' + (idx + 1), code: s.cohort || seq(idx), title: s.label, sub: s.value, items: [], tone: s.highlight ? 'navy' : 'blue', status: s.highlight ? 'highlight' : 'normal', meta: {} });
      });
    } else if (b.kind === 'sankey') {
      const sn = b.sankey;
      ir.summary = { title: sn.targetLabel, text: sn.targetSub };
      if (sn.mode === 'standalone') {
        sn.spectrumItems.forEach((s, idx) => ir.groups.push({
          id: 'g' + (idx + 1), code: seq(idx), title: s.grade, sub: s.label, items: [s.label],
          tone: TONE_CYCLE[idx % 4], status: 'normal', meta: {}
        }));
      }
      (sn.sources || []).forEach((s, idx) => {
        ir.groups.push({ id: 'g' + (idx + 1), code: String(s.value), title: s.label, sub: s.detailTitle, items: (s.detailLines || []).slice(), tone: s.tone, status: 'normal', meta: {} });
      });
    } else if (Core.STRUCTURE_KINDS.includes(b.kind)) {
      ir.groups = Core.structureGroups(b).map((group, i) => ({
        ...group, id: 'g' + (i + 1), code: group.code || seq(i), tone: TONE_CYCLE[i % 4], status: 'normal', meta: {}
      }));
    } else if (b.kind === 'lollipop') {
      const lo = b.lollipop;
      (lo.kpis || []).forEach((k, idx) => ir.metrics.push({ id: 'm' + (idx + 1), label: k.label, value: k.value, delta: '', status: 'normal' }));
      (lo.items || []).forEach((it, idx) => {
        ir.groups.push({ id: 'g' + (idx + 1), code: it.value + '%', title: it.label, sub: it.fractionLabel, items: [], tone: it.tone, status: 'normal', meta: {} });
      });
    }

    return ir;
  }

  function convertBoardKind(board, targetKind, options = {}) {
    if (!Object.hasOwn(Core.BOARD_KINDS, targetKind)) {
      throw new Error('지원하지 않는 대상 도식 유형입니다: ' + targetKind);
    }
    const ir = extractSemanticIR(board);
    if (targetKind === board.kind && Core.EDITORIAL_ENGINE_KINDS.includes(targetKind)) {
      return { board: Core.normalizeBoard(board), mappedFields: [targetKind], droppedFields: [], ir };
    }
    const next = Core.createEmptyBoard(targetKind, ir.title);
    for (const key of ['id', 'kicker', 'revision', 'brief', 'mm', 'dpi', 'face', 'palette', 'scaleMode', 'showChecks', 'cardPadding', 'cardLeading']) {
      if (board[key] !== undefined) next[key] = Core.clone(board[key]);
    }
    if (board.sourceMeta) next.sourceMeta = Core.clone(board.sourceMeta);
    if (Array.isArray(board.revisions)) next.revisions = Core.clone(board.revisions);
    next.kind = targetKind;
    if (Core.EDITORIAL_ENGINE_KINDS.includes(targetKind)) {
      next.kicker = Core.STRUCTURE_KINDS.includes(targetKind) ? '구조 초안 · 세부 항목 확인' : '수치 예시 · 구조 편집에서 실제 값 입력';
    }

    const mappedFields = ['title', 'kicker', 'printSettings'];
    const droppedFields = [];
    const groups = ir.groups.length ? ir.groups : [{ id: 'g1', code: '01', title: ir.title, sub: '', items: [], tone: 'blue', status: 'normal', meta: {} }];

    if (targetKind === 'process') {
      next.process.cols = groups.length <= 2 ? 2 : groups.length === 4 ? 4 : 3;
      next.process.steps = groups.map((g, idx) => ({
        id: 's' + (idx + 1), code: g.code || seq(idx), title: g.title,
        items: g.items.length ? g.items.slice() : g.sub ? [g.sub] : [],
        badge: g.meta?.badge || '', status: g.status,
        ...(g.meta?.duration ? { duration: g.meta.duration } : {}),
        ...(g.meta?.owner ? { owner: g.meta.owner } : {})
      }));
      mappedFields.push('process.steps');
      if (ir.metrics.length) {
        next.process.pillarsTitle = '핵심 기준';
        next.process.pillars = ir.metrics.map((m, i) => ({
          id: 'p' + (i + 1), title: m.label, metric: m.value, desc: m.delta || '', status: m.status
        }));
        mappedFields.push('process.pillars');
      }
      if (ir.table.rows.length) droppedFields.push('table.rows');
    } else if (targetKind === 'matrix') {
      next.matrix.xAxis = ir.axes.x || '실행 용이성';
      next.matrix.yAxis = ir.axes.y || '전략적 중요도';
      next.matrix.summaryTitle = ir.summary.title || '';
      next.matrix.summary = ir.summary.text || '';
      next.matrix.quadrants = groups.slice(0, 9).map((g, idx) => ({
        id: 'q' + (idx + 1), code: g.code || seq(idx), title: g.title,
        items: g.items.length ? g.items.slice() : g.sub ? [g.sub] : [],
        tone: g.tone === 'auto' ? TONE_CYCLE[idx % 4] : g.tone, status: g.status
      }));
      if (next.matrix.quadrants.length > 4) next.matrix.gridCols = 3;
      mappedFields.push('matrix.quadrants');
      if (groups.length > 9) droppedFields.push('groups.overflow');
      if (ir.edges.length) droppedFields.push('edges');
    } else if (targetKind === 'compare') {
      next.compare.leftHeader = ir.axes.x || '기존·기준';
      next.compare.rightHeader = ir.axes.y || '개선·적용';
      if (ir.pairs.length) {
        next.compare.pairs = Core.clone(ir.pairs);
      } else {
        next.compare.pairs = groups.map((g, idx) => ({
          id: 'p' + (idx + 1), category: g.code,
          leftTitle: g.title, leftDesc: g.sub || '',
          rightTitle: g.items[0] || g.title, rightDesc: g.items.slice(1).join('\n'),
          badge: g.meta?.badge || '', status: g.status
        }));
      }
      mappedFields.push('compare.pairs');
      if (ir.edges.length) droppedFields.push('edges');
    } else if (targetKind === 'cycle') {
      next.cycle.mode = options.mode || (groups.length > 4 ? 'hub' : 'cycle');
      next.cycle.centerTitle = ir.summary.title || ir.title;
      next.cycle.centerSub = ir.summary.text || '';
      next.cycle.nodes = groups.map((g, idx) => ({
        id: 'n' + (idx + 1), code: g.code || seq(idx), title: g.title,
        desc: [g.sub, ...g.items].filter(Boolean).join('\n'), status: g.status
      }));
      mappedFields.push('cycle.nodes');
    } else if (targetKind === 'hierarchy') {
      next.hierarchy.direction = options.direction || 'down';
      const rootId = 'n1';
      const nodes = [{
        id: rootId, parent: null, label: ir.summary.title || ir.title, desc: ir.summary.text || '',
        w: 184, font: 18, tone: 'navy', offset: { right: [0, 0], down: [0, 0] }
      }];
      groups.forEach((g, idx) => {
        nodes.push({
          id: 'n' + (idx + 2), parent: rootId, label: g.title,
          desc: [g.sub, ...g.items].filter(Boolean).join('\n'),
          w: 184, font: 16, tone: g.tone === 'auto' ? TONE_CYCLE[(idx + 1) % 4] : g.tone,
          offset: { right: [0, 0], down: [0, 0] }
        });
      });
      next.hierarchy.nodes = nodes;
      mappedFields.push('hierarchy.nodes');
    } else if (targetKind === 'hybrid') {
      next.hybrid.diagramTitle = '핵심 흐름';
      next.hybrid.diagramNodes = groups.slice(0, 6).map((g, idx) => ({
        id: 'd' + (idx + 1), title: g.title, sub: g.sub || g.items[0] || '', status: g.status
      }));
      if (ir.table.columns.length) {
        next.hybrid.tableTitle = ir.table.title || '세부 내역';
        next.hybrid.columns = Core.clone(ir.table.columns);
        next.hybrid.rows = Core.clone(ir.table.rows);
      } else {
        next.hybrid.tableTitle = '항목별 정리';
        next.hybrid.columns = [
          { key: 'code', label: '구분', align: 'center', widthWeight: 1 },
          { key: 'title', label: '항목', align: 'left', widthWeight: 1.5 },
          { key: 'detail', label: '내용', align: 'left', widthWeight: 2.5 }
        ];
        next.hybrid.rows = groups.map((g, idx) => ({
          id: 'r' + (idx + 1), group: '', cells: [g.code || seq(idx), g.title, [g.sub, ...g.items].filter(Boolean).join(' · ')], status: g.status
        }));
      }
      mappedFields.push('hybrid.diagramNodes', 'hybrid.rows');
    } else if (targetKind === 'kpi') {
      next.kpi.pillarsTitle = '핵심 영역';
      next.kpi.pillars = groups.slice(0, 3).map((g, idx) => ({
        id: 'p' + (idx + 1), title: g.title, sub: g.sub || g.items[0] || '', status: g.status
      }));
      next.kpi.leftTitle = '세부 단계';
      next.kpi.leftSteps = groups.slice(0, 4).map((g, idx) => ({
        id: 'l' + (idx + 1), title: g.title, sub: g.items[0] || g.sub || '', status: g.status
      }));
      next.kpi.rightTitle = '주요 내용';
      next.kpi.rightBlocks = groups.slice(0, 2).map((g, idx) => ({
        id: 'rb' + (idx + 1), title: g.title, lines: g.items.length ? g.items.slice() : [g.sub || g.title], status: g.status
      }));
      next.kpi.kpiTitle = '핵심 지표';
      next.kpi.kpis = (ir.metrics.length ? ir.metrics : groups.slice(0, 4).map((g, idx) => ({
        id: 'm' + (idx + 1), label: g.title, value: g.code || seq(idx), status: g.status
      }))).map((m, idx) => ({ id: 'm' + (idx + 1), label: m.label, value: m.value, status: m.status }));
      mappedFields.push('kpi.pillars', 'kpi.leftSteps', 'kpi.kpis');
    } else if (targetKind === 'bento') {
      next.bento.cols = groups.length === 3 ? 3 : 2;
      next.bento.groups = groups.map((g, idx) => ({
        id: 'g' + (idx + 1), title: g.title, mono: g.code || seq(idx), span: 1,
        tone: g.tone === 'auto' ? TONE_CYCLE[idx % 4] : g.tone,
        items: (g.items.length ? g.items : [g.sub || g.title]).map((line, i) => ({
          id: 'i' + (i + 1), text: line, sub: '', status: g.status
        }))
      }));
      mappedFields.push('bento.groups');
    } else if (targetKind === 'timeline') {
      const count = groups.length;
      next.timeline.mode = options.mode || 'milestone';
      next.timeline.periodLabel = ir.summary.title || '추진 일정';
      next.timeline.axisLabels = groups.map((g, idx) => g.meta?.period || g.sub || (idx + 1) + '단계');
      next.timeline.events = groups.map((g, idx) => ({
        id: 'ev' + (idx + 1), code: g.code || seq(idx),
        period: g.meta?.period || g.sub || (idx + 1) + '단계',
        title: g.title, desc: g.items.join('\n'), trackId: '',
        start: Math.round(idx * (100 / count)),
        span: Math.max(10, Math.round(100 / count)),
        milestone: true, status: g.status
      }));
      mappedFields.push('timeline.events');
    } else if (targetKind === 'swimlane') {
      next.swimlane.orientation = options.orientation || 'horizontal';
      const laneNames = [...new Set(groups.map(g => g.meta?.owner || g.sub || '담당 부서'))];
      const lanes = (laneNames.length ? laneNames : ['주관 부서']).slice(0, 4).map((name, idx) => ({
        id: 'l' + (idx + 1), title: name, role: '', tone: TONE_CYCLE[idx % 4]
      }));
      const laneByName = new Map(lanes.map(l => [l.title, l.id]));
      next.swimlane.lanes = lanes;
      next.swimlane.stages = groups.map((g, idx) => g.code || (idx + 1) + '단계');
      next.swimlane.steps = groups.map((g, idx) => ({
        id: 'st' + (idx + 1), laneId: laneByName.get(g.meta?.owner || g.sub || '담당 부서') || lanes[0].id,
        stage: idx, code: g.code || seq(idx), title: g.title, desc: g.items.join('\n'),
        badge: g.meta?.badge || '', raci: '', status: g.status
      }));
      next.swimlane.handoffs = next.swimlane.steps.slice(1).map((st, idx) => ({
        id: 'h' + (idx + 1), from: next.swimlane.steps[idx].id, to: st.id, label: '', dash: 'solid'
      }));
      mappedFields.push('swimlane.lanes', 'swimlane.steps', 'swimlane.handoffs');
    } else if (targetKind === 'layers') {
      next.layers.mode = options.mode || 'stack';
      next.layers.roof = { label: ir.summary.title || ir.title, sub: ir.summary.text || '' };
      next.layers.tiers = groups.map((g, idx) => ({
        id: 't' + (idx + 1), code: g.code || seq(idx), title: g.title, sub: g.sub || '',
        items: g.items.length ? g.items.slice() : [g.title],
        tone: g.tone === 'auto' ? TONE_CYCLE[idx % 4] : g.tone, status: g.status
      }));
      mappedFields.push('layers.roof', 'layers.tiers');
    } else if (targetKind === 'waterfall') {
      next.waterfall.baselineLabel = ir.summary.title || '조건별 변화 추이 (%)';
      next.waterfall.kpis = (ir.metrics.length ? ir.metrics : groups.slice(0, 3).map(g => ({ label: g.title, value: g.code || '01' }))).slice(0, 3).map(m => ({
        value: String(m.value || '-'), label: m.label || '', sub: m.delta || ''
      }));
      next.waterfall.bars = groups.slice(0, 4).map((g, idx) => ({
        label: g.title, sub: g.sub || '', value: Math.max(15, 75 - idx * 14), delta: idx ? '-14%p' : ''
      }));
      next.waterfall.columns = groups.slice(0, 4).map((g, idx) => ({
        code: g.code || seq(idx), title: g.title, body: g.items.join(' · ') || g.sub || ''
      }));
      mappedFields.push('waterfall.kpis', 'waterfall.bars', 'waterfall.columns');
    } else if (targetKind === 'slope') {
      next.slope.series = groups.slice(0, 3).map((g, idx) => ({
        name: g.title, delta: '+' + (30 - idx * 2) + '%p ↑', tone: TONE_CYCLE[idx % 3],
        values: [22 + idx * 4, 38 + idx * 4, 52 + idx * 2], fractions: [22 + idx * 4, 38 + idx * 4, 52 + idx * 2].map(v => v + '/100')
      }));
      next.slope.waffle.title = ir.summary.title || '목표 달성 현황';
      next.slope.waffle.bigValue = '12/12';
      next.slope.waffle.filled = 12;
      next.slope.waffle.summary = ir.summary.text || ir.title;
      mappedFields.push('slope.series', 'slope.waffle');
    } else if (targetKind === 'skyline') {
      next.skyline.anchorValue = '3.0×';
      next.skyline.anchorSub = ir.summary.text || '평시 대비 피크';
      next.skyline.unitLabel = ir.summary.title || '기간별 추이';
      next.skyline.points = groups.slice(0, 10).map((g, idx) => ({ label: g.code || (idx + 1) + '기', value: idx === 1 ? 6 : 2 + (idx % 3) }));
      next.skyline.strataItems = groups.slice(0, 3).map((g, idx) => ({ label: g.title, cohort: g.code || seq(idx), value: g.sub || '1건', highlight: idx === 0 }));
      mappedFields.push('skyline.points', 'skyline.strataItems');
    } else if (targetKind === 'sankey') {
      next.sankey.totalLabel = ir.summary.title || '항목 구성 (100)';
      next.sankey.targetLabel = ir.title;
      const count = Math.min(4, groups.length);
      next.sankey.sources = groups.slice(0, count).map((g, idx) => ({
        label: g.title, value: Math.floor(100 / count) + (idx < 100 % count ? 1 : 0),
        tone: TONE_CYCLE[idx % 4], detailTitle: g.title, detailMeta: g.sub || '', detailLines: g.items.slice(0, 2)
      }));
      mappedFields.push('sankey.sources');
    } else if (Core.STRUCTURE_KINDS.includes(targetKind)) {
      const count = Core.fillStructure(next, groups);
      mappedFields.push(targetKind);
      groups.slice(count).forEach(group => droppedFields.push(group.title));
    } else if (targetKind === 'lollipop') {
      next.lollipop.kpis = (ir.metrics.length ? ir.metrics : groups.slice(0, 3).map(g => ({ label: g.title, value: g.code || '01' }))).slice(0, 3).map(m => ({
        value: String(m.value || '-'), label: m.label || '', sub: m.delta || ''
      }));
      next.lollipop.items = groups.slice(0, 6).map((g, idx) => ({
        label: g.title, value: Math.max(8, 32 - idx * 6) * 2.5, filled: Math.max(8, 32 - idx * 6), total: 40,
        fractionLabel: Math.max(8, 32 - idx * 6) + '/40명', tone: TONE_CYCLE[idx % 4]
      }));
      mappedFields.push('lollipop.kpis', 'lollipop.items');
    }

    return { board: Core.normalizeBoard(next), mappedFields, droppedFields, ir };
  }

  Object.assign(Core, { extractSemanticIR, convertBoardKind });
})(typeof globalThis !== 'undefined' ? globalThis : window);
