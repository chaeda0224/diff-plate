(function (root) {
  'use strict';
  const Core = root.DiffPlateCore;

  // Every caption uses the same measuring, wrapping and editing path as the masthead.
  function painter(ctx, H) {
    const { board, compact: small, margin: x, inner: w, palette: p } = ctx;
    const kind = board.kind;
    const data = board[kind];
    const ink = p.secondary, blue = p.primary, white = p.paper, muted = p.muted;
    const teal = ctx.color(board.palette === 'pattern-c' && !board.customPalette?.accent ? '#0F6E66' : p.accent);
    const gray = ctx.color('#EDF0F3');
    const stroke = n => H.round(Math.max(small ? 1.6 : .8, n * Core.resolveBoardStrokeMultiplier(board)));
    const parts = [];
    const box = (x, y, w, h, fill, attrs) => parts.push(H.rect(x, y, w, h, { fill, ...attrs }));
    const line = (a, b, c, d, color = p.border, width = 1) => parts.push(H.line(a, b, c, d, color, stroke(width)));
    const arrow = (points, color, dashed = false) => {
      const d = points.map(([a, b], i) => (i ? 'L' : 'M') + H.round(a) + ',' + H.round(b)).join(' ');
      parts.push(H.tag('path', { d, stroke: color, fill: 'none', 'stroke-width': stroke(dashed ? 1.6 : 3),
        'stroke-dasharray': dashed ? '5 4' : undefined }), H.arrowHead(points.at(-2), points.at(-1), color, small ? 13 : 10, true));
    };
    const text = (key, width, size = 13, weight = 500, color = p.ink, align = 'center') => {
      const path = kind + '.' + key;
      return H.field(ctx, Core.getValueAtPath(board, path), path, board.id, kind, width, {
        size: small ? Math.max(16, Math.min(23, size + 2)) : size, weight, color, align,
        heading: weight >= 750, optional: true
      });
    };
    function cellTarget(key, cx, cy, size) {
      if (ctx.editing) box(cx - size / 2, cy - size / 2, size, size, 'transparent', {
        'data-field-path': kind + '.' + key, 'pointer-events': 'all', cursor: 'text'
      });
    }
    const stack = (parts, gap = 4) => H.compose(parts, gap);
    const place = (part, x, y, height = part.height) => parts.push(part.draw(x, y + (height - part.height) / 2));
    const max = items => Math.max(0, ...items.map(item => item.height));
    const finish = y => ({ y, markup: parts.join('') });
    return { small, x, w, p, gray, data, ink, blue, white, muted, teal, stroke, box, line, arrow, text, stack, place, max, finish, cellTarget };
  }

  function strata({ small, x, w, p, data, ink, blue, white, muted, box, line, text, place, max, finish }, y) {
    const lead = text('summary', w, 14, 500, ink, 'left');
    place(lead, x, y);
    if (lead.height) y += lead.height + 16;
    const rail = small ? 123 : 79, cols = small ? 2 : 4, cw = (w - rail) / cols;
    for (let first = 0; first < 4; first += cols) {
      const ids = Array.from({ length: cols }, (_, i) => first + i);
      const groups = ids.filter(i => i % 2 === 0).map(i => text('groups.' + i / 2 + '.label', cw * 2 - 18, 14, 750, white));
      const gh = max(groups) + 14;
      groups.forEach((g, i) => {
        const at = x + rail + i * cw * 2;
        box(at, y, cw * 2, gh, first + i ? ink : blue);
        place(g, at + 9, y, gh);
      });
      y += gh;
      const heads = ids.map(i => text('pillars.' + i + '.label', cw - 14, 16, 800, i < 2 ? blue : ink));
      const goal = text('railTitle', rail - 9, 14, 750, muted, 'left');
      const hh = max([goal, ...heads]) + 24;
      place(goal, x, y, hh);
      heads.forEach((h, i) => place(h, x + rail + i * cw + 7, y, hh));
      const top = y;
      y += hh;
      data.rows.forEach((_, r) => {
        const prefix = 'rows.' + r;
        const label = text(prefix + '.label', rail - 9, 14, 750, ink, 'left');
        const cells = ids.map(i => text(prefix + '.cells.' + i, cw - 22, 14, r === 1 ? 750 : 500, r === 1 && i < 2 ? blue : ink, 'left'));
        const h = max([label, ...cells]) + 32;
        if (r === 1) box(x, y, w, h, p.tint);
        line(x, y, x + w, y, r ? muted : ink, r ? .8 : 1.6);
        place(label, x, y, h);
        cells.forEach((c, i) => place(c, x + rail + i * cw + 11, y, h));
        y += h;
      });
      ids.forEach((_, i) => line(x + rail + i * cw, top, x + rail + i * cw, y, i === 2 ? ink : muted, i === 2 ? 1.6 : .8));
      line(x, y, x + w, y, ink, 2);
      if (first + cols < 4) y += 24;
    }
    const note = text('note', w, 12, 600, muted, 'left');
    if (note.height) {
      y += 12;
      place(note, x, y);
    }
    return finish(y + note.height);
  }

  function stairway({ small, x, w, p, data, ink, blue, white, box, line, arrow, text, place, max, finish }, y) {
    const per = small ? 2 : data.strategies.length;
    const span = (w + 10) / per;
    for (let start = 0; start < data.strategies.length; start += per) {
      const row = data.strategies.slice(start, start + per).map((_, i) => text('strategies.' + (start + i) + '.label', span - 14, 15, 750, ink, 'left'));
      row.forEach((part, i) => {
        box(x + i * span, y, span - 10, 5, i % 2 ? ink : blue);
        place(part, x + i * span, y + 10);
      });
      y += max(row) + 22;
    }
    const rail = small ? 0 : 96, sw = (w - rail) / 4, rise = small ? 48 : 35;
    const levels = data.levels.map((_, i) => text('levels.' + i + '.label', (small ? w / data.levels.length : rail - 14) - 10, 14, 750, white));
    if (small) {
      const h = max(levels) + 16;
      levels.forEach((part, i) => {
        const span = w / levels.length, at = x + i * span;
        box(at, y, span - 2, h, ink);
        place(part, at + 4, y, h);
      });
      y += h + 18;
    }
    const steps = data.steps.map((_, i) => {
      const key = 'steps.' + i + '.';
      return [
        text(key + 'code', sw - 14, 25, 800, white),
        text(key + 'title', sw - 14, 17, 800),
        text(key + 'detail', sw - 14, 13),
        text(key + 'condition', sw - 14, 13, 750, blue)
      ];
    });
    const heights = steps[0].map((_, i) => max(steps.map(row => row[i])) + (i === 0 ? 8 : 12));
    const base = y + Math.max(heights.reduce((a, b) => a + b) + 3 * rise, small ? 0 : (max(levels) + 18) * levels.length);
    if (!small) {
      const lh = (base - y) / levels.length;
      levels.forEach((level, i) => {
        box(x, y + i * lh, rail - 14, lh - 2, i === 0 ? blue : ink);
        place(level, x + 5, y + i * lh, lh);
      });
    }
    const mid = i => x + rail + (i + .5) * sw;
    steps.forEach((row, i) => {
      const at = mid(i) - sw / 2, top = y + (3 - i) * rise;
      box(at, top, sw - 2, base - top, p.tint);
      box(at, top, sw - 2, heights[0], i === 3 ? ink : blue);
      const conditionTop = base - heights[3];
      place(row[0], at + 6, top, heights[0]);
      const bodyTop = top + heights[0] + (conditionTop - top - heights[0] - heights[1] - heights[2]) / 2;
      place(row[1], at + 6, bodyTop, heights[1]);
      place(row[2], at + 6, bodyTop + heights[1], heights[2]);
      line(at + 8, conditionTop, at + sw - 10, conditionTop, p.border, .8);
      place(row[3], at + 6, conditionTop, heights[3]);
      if (i < 3) arrow([[mid(i), top - 7], [mid(i), top - rise + 12], [at + sw - 6, top - rise + 12]], ink);
    });
    line(x + rail, base, x + w, base, ink, 2);
    y = base;
    const f = data.feedback;
    if (f.enabled) {
      const a = mid(f.fromIndex), b = mid(f.toIndex);
      arrow([[a, y + 3], [a, y + 25], [b, y + 25], [b, y + 3]], blue, true);
      const label = text('feedback.label', w, 13, 700, blue);
      place(label, x, y + 32);
      y += 32 + label.height;
    }
    return finish(y);
  }

  function mirror({ small, x, w, data, ink, blue, white, teal, box, line, text, stack, place, max, finish }, y) {
    const spine = small ? 140 : 98, wing = (w - spine) / 2;
    const sides = ['left', 'right'];
    const colors = sides.map(s => ({ blue, navy: ink, mint: teal })[data[s].tone]);
    const heads = sides.map((side, i) => stack([
      text(side + '.title', wing - 20, 18, 800, colors[i]), text(side + '.sub', wing - 20, 13)
    ]));
    const hh = max(heads) + 24;
    heads.forEach((h, i) => {
      const at = x + i * (wing + spine);
      box(at, y, wing, 6, colors[i]);
      place(h, at + 10, y + 5, hh - 5);
    });
    y += hh;
    data.axes.forEach((_, i) => {
      const prefix = 'axes.' + i + '.';
      const center = stack([text(prefix + 'code', spine - 10, 12, 600, white), text(prefix + 'label', spine - 10, 14, 800, white)], 1);
      const pairs = sides.map((s, j) => stack([
        text(prefix + s + 'Key', wing - 28, 15, 800, colors[j]),
        text(prefix + s + 'Text', wing - 28, 13)
      ], small ? 7 : 3));
      const h = max([center, ...pairs]) + 19;
      line(x, y, x + w, y);
      box(x + wing, y, spine, h - 1, ink);
      place(center, x + wing + 5, y, h);
      pairs.forEach((part, j) => {
        box(x + j * (w - 5), y, 5, h, colors[j]);
        place(part, x + j * (wing + spine) + 14, y, h);
      });
      y += h;
    });
    line(x, y, x + w, y, ink, 1.5);
    y += 14;
    const titleW = small ? 140 : 102;
    const label = text('riskTitle', titleW - 14, 15, 800, white);
    const risk = text('riskBody', w - titleW - 18, 13, 600, white, 'left');
    const h = max([label, risk]) + 20;
    box(0, y, w + x * 2, h, ink);
    box(0, y, x + titleW, h, blue);
    place(label, x, y, h);
    place(risk, x + titleW + 16, y, h);
    return finish(y + h);
  }

  function blueprint({ small, x, w, gray, data, ink, blue, white, teal, muted, box, line, arrow, text, stack, place, max, finish }, y) {
    const span = w / 3;
    const periods = data.periods.map((_, i) => text('periods.' + i + '.label', span - 34, 16, 800, white));
    const ph = max(periods) + 18;
    periods.forEach((part, i) => {
      const at = x + span * i;
      box(at, y, span - 1, ph, [blue, ink, teal][i]);
      place(part, at + 17, y, ph);
      if (i < 2) arrow([[at + span - 31, y + ph / 2], [at + span - 7, y + ph / 2]], white);
    });
    y += ph + 22;
    const cols = small ? 2 : 4, cw = w / cols;
    for (let first = 0; first < 4; first += cols) {
      const pipes = data.pipeline.slice(first, first + cols).map((_, j) => {
        const key = 'pipeline.' + (first + j) + '.';
        return stack([text(key + 'title', cw - 18, 17, 800, blue), text(key + 'role', cw - 18),
          text(key + 'metric', cw - 18, 14, 750)], 5);
      });
      line(x, y + 6, x + w, y + 6, ink, 3);
      pipes.forEach((part, j) => {
        const at = x + cw * j;
        box(at + cw / 2 - 7, y - 1, 14, 14, blue);
        if (j) arrow([[at - 15, y + 6], [at + 5, y + 6]], ink);
        place(part, at + 9, y + 21);
      });
      const end = y + max(pipes) + 32;
      if (small && first === 0) {
        arrow([[x + w, y + 6], [x + w, end], [x, end], [x, end + 24], [x + 26, end + 24]], ink);
        y = end + 18;
      } else y = end + 8;
    }
    line(x, y, x + w, y, ink, 2);
    const rail = small ? 0 : 98, gap = small ? 54 : 76, tail = small ? 0 : 96;
    const bw = (w - rail - gap - tail) / 2;
    data.users.forEach((user, i) => {
      const key = 'users.' + i + '.', color = user.highlight ? teal : ink;
      const name = text(key + 'label', small ? w / 2 : rail - 10, 14, 800, ink, 'left');
      const delta = text(key + 'delta', small ? w / 2 : tail - 8, 14, 800, color, 'right');
      const ends = ['before', 'after'].map((s, j) => stack([
        text(key + s, bw - 14, 13, 600, j ? white : muted),
        text(key + s + 'Value', bw - 14, 17, 800, j ? white : ink)
      ], 1));
      y += 10;
      if (small) {
        const hh = max([name, delta]);
        place(name, x, y, hh);
        place(delta, x + w / 2, y, hh);
        y += hh + 10;
      }
      const h = max(small ? ends : [...ends, name, delta]) + 14;
      if (!small) {
        place(name, x, y, h);
        place(delta, x + w - tail + 8, y, h);
      }
      const a = x + rail + bw;
      arrow([[a, y + h / 2], [a + gap - 5, y + h / 2]], color);
      ends.forEach((part, j) => {
        const at = x + rail + j * (bw + gap);
        box(at, y, bw, h, j ? color : gray);
        place(part, at + 7, y, h);
      });
      y += h + 10;
      line(x, y, x + w, y);
    });
    return finish(y);
  }

  function crossmatrix({ small, x, w, p, data, ink, blue, white, muted, stroke, box, line, text, place, max, finish, cellTarget }, y) {
    const n = data.columns.length, rail = small ? 122 : 84, aside = small ? 0 : 170;
    const cw = (w - rail - aside) / n;
    const mid = i => x + rail + cw * (i + .5);
    function block(cx, cy, level, size) {
      const left = cx - size / 2, top = cy - size / 2;
      box(left, top, size, size, [white, p.tint, ink][level], { stroke: level ? ink : muted, 'stroke-width': stroke(1.3) });
      if (level === 1) {
        for (let i = 1; i < 6; i++) {
          const d = size * i / 3;
          line(left + Math.max(0, d - size), top + Math.min(d, size), left + Math.min(d, size), top + Math.max(0, d - size), ink, 1.6);
        }
      }
    }
    const legend = [2, 1, 0].map(n => text('legend.' + n, w / 3 - 38, 13, 700, ink, 'left'));
    const lh = Math.max(max(legend), 20);
    legend.forEach((part, i) => {
      block(x + i * w / 3 + 11, y + lh / 2, 2 - i, small ? 22 : 16);
      place(part, x + i * w / 3 + 32, y, lh);
    });
    y += lh + 16;
    const sources = data.columns.map((_, i) => text('columns.' + i + '.label', cw - 8, 13, 750, white));
    const title = text('caseTitle', small ? w : aside - 16, 14, 750, small ? blue : white, small ? 'left' : 'center');
    const field = text('railTitle', rail - 8, 13, 750, white);
    const hh = max([field, ...sources, ...(small ? [] : [title])]) + 18;
    box(x, y, w, hh, ink);
    place(field, x + 4, y, hh);
    sources.forEach((part, i) => {
      const at = mid(i) - cw / 2;
      line(at, y + 7, at, y + hh - 7, white, .8);
      place(part, at + 4, y, hh);
    });
    if (!small) {
      box(x + w - aside, y, aside, hh, blue);
      place(title, x + w - aside + 8, y, hh);
    }
    y += hh;
    const rows = data.rows.map((_, i) => {
      const label = text('rows.' + i + '.label', rail - 8, 14, 800, ink, 'left');
      const example = text('rows.' + i + '.example', (small ? w : aside) - 20, 13, 500, ink, 'left');
      return { label, example, h: Math.max(small ? 64 : 56, (small ? label.height : max([label, example])) + 22) };
    });
    const bottom = y + rows.reduce((total, r) => total + r.h, 0);
    data.columns.forEach((_, i) => line(mid(i), y, mid(i), bottom, muted, .8));
    rows.forEach(({ label, example, h }, i) => {
      const cy = y + h / 2;
      place(label, x, y, h);
      line(x + rail, cy, x + w - aside, cy, muted, .8);
      data.rows[i].cells.forEach((v, j) => {
        const size = small ? 34 : 26;
        block(mid(j), cy, v, size);
        cellTarget('rows.' + i + '.cells.' + j, mid(j), cy, size);
      });
      if (!small) {
        if (i % 2 === 0) box(x + w - aside, y, aside, h, p.tint);
        place(example, x + w - aside + 10, y, h);
      }
      y += h;
    });
    line(x, y, x + w, y, ink, 2);
    if (small) {
      y += 16;
      place(title, x, y);
      y += title.height + 6;
      rows.forEach(({ label, example }) => {
        y += 10;
        place(label, x, y);
        y += label.height + 3;
        place(example, x + 18, y);
        y += example.height;
      });
    }
    return finish(y);
  }

  function radial({ small, x, w, p, data, ink, blue, white, muted, stroke, box, line, text, stack, place, max, finish }, y) {
    const coreW = small ? w : 130, gap = small ? 16 : 38;
    const wing = small ? (w - gap) / 2 : (w - coreW) / 2 - gap;
    const center = x + w / 2;
    const core = stack([text('core.title', coreW - 14, 18, 800, white), text('core.sub', coreW - 14, 13, 600, white)]);
    const coreH = core.height + 38;
    const drawCore = top => {
      box(center - coreW / 2, top, coreW, coreH, ink);
      place(core, center - coreW / 2 + 7, top, coreH);
    };
    if (small) {
      drawCore(y);
      y += coreH;
      line(center, y, center, y + 16, ink, 2);
      line(x + wing / 2, y + 16, x + w - wing / 2, y + 16, ink, 2);
      y += 32;
    }
    const sides = ['left', 'right'].map((s, i) => {
      const at = i ? x + w - wing : x, color = i ? ink : blue;
      const head = text(s + 'Title', wing - 12, 16, 800, white);
      const nodes = data[s + 'Nodes'].map((_, j) => {
        const key = s + 'Nodes.' + j + '.';
        const body = stack([text(key + 'title', wing - 16, 16, 800, color), text(key + 'sub', wing - 16, 13)], 2);
        const badge = text(key + 'badge', wing - 44, 12, 700, color);
        return { body, badge, h: body.height + (badge.height ? badge.height + 13 : 0) + 22 };
      });
      return { at, color, head, nodes, height: nodes.reduce((h, n) => h + n.h + 12, 0) };
    });
    const headH = max(sides.map(side => side.head)) + 16;
    const height = Math.max(coreH, max(sides));
    const cy = y + headH + height / 2;
    sides.forEach(({ at, color, head, nodes, height: total }, i) => {
      if (small) line(at + wing / 2, y - 16, at + wing / 2, y, ink, 2);
      box(at, y, wing, headH, color);
      place(head, at + 6, y, headH);
      let top = y + headH;
      const edge = i ? at : at + wing, axis = edge + (i ? -1 : 1) * gap / 2;
      const extra = (height - total) / nodes.length;
      if (!small) {
        line(axis, cy, center, cy, color, 2.5);
        const first = top + 12 + (nodes[0].h + extra) / 2;
        const last = top + height - (nodes.at(-1).h + extra) / 2;
        line(axis, Math.min(cy, first), axis, Math.max(cy, last), color, 2);
      }
      nodes.forEach(({ body, badge, h }) => {
        top += 12;
        if (small) line(at + wing / 2, top - 12, at + wing / 2, top, color, 2);
        else line(edge, top + (h + extra) / 2, axis, top + (h + extra) / 2, color, 2);
        box(at, top, wing, h + extra, p.tint);
        box(edge - (i ? 0 : 4), top, 4, h + extra, color);
        const ty = top + 11 + extra / 2;
        place(body, at + 8, ty);
        if (badge.height) {
          const by = ty + body.height + 6;
          box(at + 22, by, wing - 44, badge.height + 7, white, { stroke: color, 'stroke-width': stroke(1), 'stroke-dasharray': '4 3' });
          place(badge, at + 22, by, badge.height + 7);
        }
        top += h + extra;
      });
    });
    if (!small) drawCore(cy - coreH / 2);
    y += headH + height + 17;
    line(x, y, x + w, y, ink, 1.5);
    const footer = stack([text('legend', w, 12, 650, muted, 'left'), text('note', w, 13, 500, ink, 'left')]);
    place(footer, x, y + 10);
    return finish(y + 10 + footer.height);
  }

  for (const [kind, render] of Object.entries({ strata, stairway, mirror, blueprint, crossmatrix, radial })) {
    Core.EDITORIAL_ENGINES[kind] = (ctx, y, helpers) => render(painter(ctx, helpers), y);
  }
})(typeof globalThis !== 'undefined' ? globalThis : window);
