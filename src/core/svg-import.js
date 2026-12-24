(function (root) {
  'use strict';
  const Core = (root.DiffPlateCore = root.DiffPlateCore || {});

  const DANGEROUS_TAGS = new Set([
    'script', 'foreignobject', 'iframe', 'object', 'embed', 'audio', 'video', 'animate', 'set', 'animatemotion', 'animatetransform'
  ]);
  const SKIP_TAGS = new Set(['defs', 'metadata', 'style', 'desc', 'clippath', 'mask', 'filter', 'lineargradient', 'radialgradient']);
  const SAFE_RAW_TAGS = new Set(['g', 'path', 'rect', 'circle', 'ellipse', 'line', 'polyline', 'polygon', 'svg']);
  const NAMED_COLORS = {
    black: '#000000', white: '#ffffff', red: '#dc2626', green: '#16a34a', blue: '#2563eb',
    navy: '#1e3a8a', teal: '#0f766e', gray: '#6b7280', grey: '#6b7280', silver: '#cbd5e1',
    orange: '#ea580c', yellow: '#eab308', purple: '#7c3aed', cyan: '#0891b2', slate: '#475569'
  };

  const round = v => Math.round(v * 100) / 100;
  const clamp = (v, min, max) => Math.max(min, Math.min(max, v));
  const escAttr = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;' })[c]);

  function unescapeXml(text) {
    return String(text ?? '')
      .replace(/&#x([0-9a-f]+);/gi, (_, hex) => String.fromCodePoint(parseInt(hex, 16)))
      .replace(/&#(\d+);/g, (_, dec) => String.fromCodePoint(parseInt(dec, 10)))
      .replace(/&apos;/g, "'")
      .replace(/&quot;/g, '"')
      .replace(/&gt;/g, '>')
      .replace(/&lt;/g, '<')
      .replace(/&amp;/g, '&');
  }

  function normalizeColor(raw) {
    if (raw == null) return null;
    const s = String(raw).trim().toLowerCase();
    if (!s || s === 'none' || s === 'transparent') return 'none';
    if (/^#[0-9a-f]{6}$/.test(s)) return s.toUpperCase();
    if (/^#[0-9a-f]{3}$/.test(s)) {
      return ('#' + s[1] + s[1] + s[2] + s[2] + s[3] + s[3]).toUpperCase();
    }
    const rgb = s.match(/^rgba?\(\s*([\d.]+)\s*,\s*([\d.]+)\s*,\s*([\d.]+)(?:\s*,\s*([\d.]+))?\s*\)$/);
    if (rgb) {
      if (rgb[4] !== undefined && Number(rgb[4]) === 0) return 'none';
      const hex = [1, 2, 3].map(i => clamp(Math.round(Number(rgb[i])), 0, 255).toString(16).padStart(2, '0')).join('');
      return '#' + hex.toUpperCase();
    }
    if (Object.hasOwn(NAMED_COLORS, s)) return NAMED_COLORS[s].toUpperCase();
    return null;
  }

  function parseLength(raw, fallback = 0) {
    if (raw == null) return fallback;
    const m = String(raw).trim().match(/^(-?[\d.]+)\s*(px|mm|cm|pt|in|%)?$/i);
    if (!m) return fallback;
    const n = parseFloat(m[1]);
    if (!Number.isFinite(n)) return fallback;
    const unit = (m[2] || 'px').toLowerCase();
    if (unit === 'mm') return n * 96 / 25.4;
    if (unit === 'cm') return n * 96 / 2.54;
    if (unit === 'pt') return n * 96 / 72;
    if (unit === 'in') return n * 96;
    return n;
  }

  function parseStyleAttr(styleStr) {
    const out = {};
    if (!styleStr) return out;
    for (const part of String(styleStr).split(';')) {
      const idx = part.indexOf(':');
      if (idx <= 0) continue;
      const key = part.slice(0, idx).trim().toLowerCase();
      const val = part.slice(idx + 1).trim();
      if (!key || /url\s*\(|javascript:|expression\s*\(/i.test(val)) continue;
      out[key] = val;
    }
    return out;
  }

  function parseTransform(str) {
    let m = [1, 0, 0, 1, 0, 0];
    if (!str) return m;
    const mul = (a, b) => [
      a[0] * b[0] + a[2] * b[1],
      a[1] * b[0] + a[3] * b[1],
      a[0] * b[2] + a[2] * b[3],
      a[1] * b[2] + a[3] * b[3],
      a[0] * b[4] + a[2] * b[5] + a[4],
      a[1] * b[4] + a[3] * b[5] + a[5]
    ];
    for (const match of String(str).matchAll(/(translate|scale|rotate|matrix)\s*\(([^)]+)\)/gi)) {
      const fn = match[1].toLowerCase();
      const nums = match[2].trim().split(/[\s,]+/).map(Number).filter(Number.isFinite);
      if (fn === 'translate' && nums.length >= 1) {
        m = mul(m, [1, 0, 0, 1, nums[0], nums[1] || 0]);
      } else if (fn === 'scale' && nums.length >= 1) {
        m = mul(m, [nums[0], 0, 0, nums[1] ?? nums[0], 0, 0]);
      } else if (fn === 'rotate' && nums.length >= 1) {
        const rad = nums[0] * Math.PI / 180;
        const cos = Math.cos(rad);
        const sin = Math.sin(rad);
        const cx = nums[1] || 0;
        const cy = nums[2] || 0;
        if (cx || cy) m = mul(m, [1, 0, 0, 1, cx, cy]);
        m = mul(m, [cos, sin, -sin, cos, 0, 0]);
        if (cx || cy) m = mul(m, [1, 0, 0, 1, -cx, -cy]);
      } else if (fn === 'matrix' && nums.length === 6) {
        m = mul(m, nums);
      }
    }
    return m;
  }

  function mulMatrix(a, b) {
    return [
      a[0] * b[0] + a[2] * b[1],
      a[1] * b[0] + a[3] * b[1],
      a[0] * b[2] + a[2] * b[3],
      a[1] * b[2] + a[3] * b[3],
      a[0] * b[4] + a[2] * b[5] + a[4],
      a[1] * b[4] + a[3] * b[5] + a[5]
    ];
  }

  function applyMatrix(m, x, y) {
    return [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]];
  }

  function isAxisAligned(m) {
    return Math.abs(m[1]) < 1e-4 && Math.abs(m[2]) < 1e-4 && m[0] > 0 && m[3] > 0;
  }

  function parseXml(source) {
    const cleaned = String(source ?? '')
      .replace(/<\?xml[\s\S]*?\?>/gi, '')
      .replace(/<!DOCTYPE[\s\S]*?>/gi, '')
      .replace(/<!--[\s\S]*?-->/g, '');
    const rootNode = { tag: '#root', attrs: {}, children: [], text: '' };
    const stack = [rootNode];
    const tokenRe = /<(\/?)([A-Za-z_][\w:.-]*)((?:\s+[^<>]*?)?)(\/?)>|([^<>]+)/g;
    let strippedDangerous = 0;
    let skipDepth = 0;

    for (const match of cleaned.matchAll(tokenRe)) {
      const [, closing, rawName, rawAttrs, selfClose, textChunk] = match;
      if (textChunk !== undefined) {
        if (!skipDepth && stack.length > 1) {
          stack.at(-1).children.push({ tag: '#text', text: unescapeXml(textChunk) });
        }
        continue;
      }
      const tagName = rawName.toLowerCase();
      if (closing) {
        if (skipDepth > 0) {
          skipDepth--;
          continue;
        }
        for (let i = stack.length - 1; i > 0; i--) {
          if (stack[i].tag === tagName) {
            stack.length = i;
            break;
          }
        }
        continue;
      }
      if (skipDepth > 0) {
        if (!selfClose) skipDepth++;
        continue;
      }
      if (DANGEROUS_TAGS.has(tagName)) {
        strippedDangerous++;
        if (!selfClose) skipDepth = 1;
        continue;
      }
      const attrs = {};
      if (rawAttrs) {
        for (const attr of rawAttrs.matchAll(/([A-Za-z_][\w:.-]*)\s*=\s*(?:"([^"]*)"|'([^']*)')/g)) {
          const key = attr[1].toLowerCase();
          const val = unescapeXml(attr[2] ?? attr[3] ?? '');
          if (key.startsWith('on')) { strippedDangerous++; continue; }
          if ((key === 'href' || key === 'xlink:href' || key === 'src') &&
              /(?:javascript:|vbscript:|data:|https?:|\/\/)/i.test(val.trim())) {
            strippedDangerous++;
            continue;
          }
          if (/(?:javascript:|vbscript:|expression\s*\(|url\s*\(\s*['"]?(?:https?:|\/\/|data:))/i.test(val)) {
            strippedDangerous++;
            continue;
          }
          attrs[key] = val;
        }
      }
      const el = { tag: tagName, attrs, children: [] };
      stack.at(-1).children.push(el);
      if (!selfClose) stack.push(el);
    }
    return { root: rootNode, strippedDangerous };
  }

  function serializeSafeNode(el) {
    if (el.tag === '#text') return '';
    if (!SAFE_RAW_TAGS.has(el.tag)) return '';
    const attrs = Object.entries(el.attrs)
      .filter(([k, v]) => !k.startsWith('on') && !/^data-/.test(k) && k !== 'id' && !/(?:javascript:|https?:|\/\/)/i.test(v))
      .map(([k, v]) => ' ' + k + '="' + escAttr(v) + '"')
      .join('');
    if (!el.children.length) return '<' + el.tag + attrs + '/>';
    const inner = el.children.map(serializeSafeNode).join('');
    return '<' + el.tag + attrs + '>' + inner + '</' + el.tag + '>';
  }

  function sanitizeSvgFragment(markup) {
    const { root: parsed } = parseXml('<g>' + String(markup ?? '') + '</g>');
    const container = parsed.children[0];
    if (!container) return '';
    return container.children.map(serializeSafeNode).join('');
  }

  function pathBounds(d) {
    if (!d) return null;
    const tokens = d.match(/[a-zA-Z]|[-+]?(?:\d*\.\d+|\d+)(?:e[-+]?\d+)?/g);
    if (!tokens) return null;
    let i = 0;
    let cx = 0;
    let cy = 0;
    let sx = 0;
    let sy = 0;
    let cmd = '';
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    const add = (x, y) => {
      if (!Number.isFinite(x) || !Number.isFinite(y)) return;
      minX = Math.min(minX, x); minY = Math.min(minY, y);
      maxX = Math.max(maxX, x); maxY = Math.max(maxY, y);
    };
    const next = () => parseFloat(tokens[i++]);
    while (i < tokens.length) {
      if (/^[a-zA-Z]$/.test(tokens[i])) {
        cmd = tokens[i++];
        if (cmd === 'Z' || cmd === 'z') { cx = sx; cy = sy; add(cx, cy); continue; }
      }
      if (!cmd) break;
      const rel = cmd === cmd.toLowerCase();
      const up = cmd.toUpperCase();
      if (up === 'M' || up === 'L' || up === 'T') {
        const x = next() + (rel ? cx : 0);
        const y = next() + (rel ? cy : 0);
        cx = x; cy = y;
        if (up === 'M') { sx = x; sy = y; cmd = rel ? 'l' : 'L'; }
        add(cx, cy);
      } else if (up === 'H') {
        cx = next() + (rel ? cx : 0);
        add(cx, cy);
      } else if (up === 'V') {
        cy = next() + (rel ? cy : 0);
        add(cx, cy);
      } else if (up === 'C') {
        const x1 = next() + (rel ? cx : 0), y1 = next() + (rel ? cy : 0);
        const x2 = next() + (rel ? cx : 0), y2 = next() + (rel ? cy : 0);
        const x = next() + (rel ? cx : 0), y = next() + (rel ? cy : 0);
        add(x1, y1); add(x2, y2); add(x, y);
        cx = x; cy = y;
      } else if (up === 'S' || up === 'Q') {
        const x1 = next() + (rel ? cx : 0), y1 = next() + (rel ? cy : 0);
        const x = next() + (rel ? cx : 0), y = next() + (rel ? cy : 0);
        add(x1, y1); add(x, y);
        cx = x; cy = y;
      } else if (up === 'A') {
        const rx = next(), ry = next();
        next(); next(); next();
        const x = next() + (rel ? cx : 0), y = next() + (rel ? cy : 0);
        add(cx, cy); add(x, y);
        if (Number.isFinite(rx) && Number.isFinite(ry)) {
          add((cx + x) / 2 - rx * .5, (cy + y) / 2 - ry * .5);
          add((cx + x) / 2 + rx * .5, (cy + y) / 2 + ry * .5);
        }
        cx = x; cy = y;
      } else {
        i++;
      }
    }
    if (!Number.isFinite(minX)) return null;
    return [minX, minY, maxX, maxY];
  }

  function pointsBounds(pointsStr) {
    const nums = String(pointsStr ?? '').trim().split(/[\s,]+/).map(Number).filter(Number.isFinite);
    if (nums.length < 2) return null;
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    for (let i = 0; i + 1 < nums.length; i += 2) {
      minX = Math.min(minX, nums[i]); maxX = Math.max(maxX, nums[i]);
      minY = Math.min(minY, nums[i + 1]); maxY = Math.max(maxY, nums[i + 1]);
    }
    return [minX, minY, maxX, maxY];
  }

  const LAYER_DEFAULT_NAMES = {
    'layer-bg': '배경·프레임',
    'layer-connectors': '연결선·화살표',
    'layer-cards': '카드·항목',
    'layer-labels': '제목·라벨',
    'layer-annotations': '주석·콜아웃'
  };
  const VALID_ROLES = new Set(['card', 'header', 'body', 'badge', 'metric', 'arrow', 'connector', 'callout', 'bg']);
  const VALID_PORTS = new Set(['auto', 'n', 'e', 's', 'w']);
  const VALID_EDGE_KINDS = new Set(['flow', 'hierarchy', 'feedback']);

  function estimateTextWidth(text, fontSize) {
    let total = 0;
    for (const ch of String(text ?? '')) {
      if (/\s/.test(ch)) total += .30;
      else if (/[ilIjt.,:;!'|·]/.test(ch)) total += .36;
      else if (/[\x20-\x7e]/.test(ch)) total += .58;
      else total += .88;
    }
    return total * fontSize;
  }

  function collectTextLines(el) {
    const lines = [];
    let direct = '';
    let detectedDy = 0;
    let prevY = el.attrs.y !== undefined ? parseLength(el.attrs.y, NaN) : NaN;
    for (const child of el.children) {
      if (child.tag === '#text') {
        direct += child.text;
      } else if (child.tag === 'tspan') {
        const spanText = child.children.filter(c => c.tag === '#text').map(c => c.text).join('');
        const dy = child.attrs.dy !== undefined ? parseLength(child.attrs.dy, 0) : 0;
        const explicitY = child.attrs.y !== undefined ? parseLength(child.attrs.y, NaN) : NaN;
        const yStep = Number.isFinite(explicitY) && Number.isFinite(prevY) ? explicitY - prevY : 0;
        if (dy > 0 && (direct || lines.length)) {
          if (direct) { lines.push(direct); direct = ''; }
          lines.push(spanText);
          if (!detectedDy) detectedDy = dy;
        } else if (yStep > 2 && (direct || lines.length)) {
          if (direct) { lines.push(direct); direct = ''; }
          lines.push(spanText);
          if (!detectedDy) detectedDy = yStep;
          prevY = explicitY;
        } else {
          direct += spanText;
          if (Number.isFinite(explicitY)) prevY = explicitY;
        }
      }
    }
    if (direct || !lines.length) lines.push(direct);
    const cleaned = lines.filter((line, idx) => line.length > 0 || idx === 0);
    cleaned.detectedDy = detectedDy;
    return cleaned;
  }

  function snapWeight(raw) {
    if (!raw) return 400;
    if (raw === 'bold' || raw === 'bolder') return 700;
    if (raw === 'normal' || raw === 'lighter') return 400;
    const n = Number(raw);
    if (!Number.isFinite(n)) return 400;
    if (n >= 750) return 800;
    if (n >= 650) return 700;
    if (n >= 550) return 600;
    if (n >= 450) return 500;
    return 400;
  }

  function parseSvgToScene(svgText, options = {}) {
    if (typeof svgText !== 'string' || !/<svg[\s>]/i.test(svgText)) return null;
    const { root: parsed, strippedDangerous } = parseXml(svgText);
    const svg = parsed.children.find(c => c.tag === 'svg');
    if (!svg) return null;

    let vx = 0, vy = 0, vw = 600, vh = 400;
    if (svg.attrs.viewbox) {
      const nums = svg.attrs.viewbox.trim().split(/[\s,]+/).map(Number);
      if (nums.length === 4 && nums.every(Number.isFinite) && nums[2] > 0 && nums[3] > 0) {
        [vx, vy, vw, vh] = nums;
      }
    } else {
      vw = parseLength(svg.attrs.width, 600) || 600;
      vh = parseLength(svg.attrs.height, 400) || 400;
    }

    const scale = 600 / vw;
    const sceneHeight = clamp(round(vh * scale), 80, 2400);
    const baseMatrix = [scale, 0, 0, scale, -vx * scale, -vy * scale];
    const titleEl = svg.children.find(c => c.tag === 'title');
    const docTitle = titleEl ? titleEl.children.filter(c => c.tag === '#text').map(c => c.text).join('').trim() : '';

    const nodes = [];
    const pendingEdges = [];
    const layers = [];
    const layerMap = new Map();
    const usedIds = new Set();
    const groupIds = new Set();
    const warnings = [];
    const stats = { textNodes: 0, shapes: 0, lines: 0, rawSvgNodes: 0, edges: 0, layers: 0, groups: 0, strippedDangerous };
    if (strippedDangerous > 0) warnings.push('안전하지 않은 SVG 요소 또는 속성 ' + strippedDangerous + '개를 제거했습니다.');
    let serial = 0;
    const nextNodeId = prefix => {
      let candidate;
      do { candidate = prefix + '-' + (++serial); } while (usedIds.has(candidate));
      usedIds.add(candidate);
      return candidate;
    };
    const claimId = (rawId, prefix) => {
      const cleaned = typeof rawId === 'string' ? rawId.trim() : '';
      if (cleaned && !usedIds.has(cleaned) && !['__proto__', 'constructor', 'prototype'].includes(cleaned)) {
        usedIds.add(cleaned);
        return cleaned;
      }
      return nextNodeId(prefix);
    };

    const groupTextByParent = Boolean(options.groupTextByParent);

    function registerLayer(layerId, el) {
      if (layerMap.has(layerId)) return layerMap.get(layerId);
      const name = (el?.attrs?.['data-dp-label'] || LAYER_DEFAULT_NAMES[layerId] || layerId).slice(0, 120);
      const visible = el ? (el.attrs.display !== 'none' && el.attrs.visibility !== 'hidden') : true;
      const locked = el ? el.attrs['data-dp-locked'] === 'true' : false;
      const entry = { id: layerId, name, visible, locked };
      layerMap.set(layerId, entry);
      layers.push(entry);
      return entry;
    }

    function mergeStyle(parentStyle, el) {
      const inline = parseStyleAttr(el.attrs.style);
      const pick = key => inline[key] ?? el.attrs[key];
      const next = { ...parentStyle };
      for (const key of ['fill', 'stroke', 'stroke-width', 'stroke-dasharray', 'font-size', 'font-weight', 'text-anchor', 'opacity', 'color']) {
        const val = pick(key);
        if (val !== undefined) next[key] = val;
      }
      return next;
    }

    function resolveNodeMeta(el, ctx) {
      const meta = {};
      const layerId = ctx.layerId;
      const groupId = (el.attrs['data-dp-group'] || ctx.groupId || '').trim().slice(0, 80);
      const groupLabel = (el.attrs['data-dp-group'] ? (el.attrs['data-dp-label'] || ctx.groupLabel) : ctx.groupLabel || '').trim().slice(0, 160);
      const rawRole = (el.attrs['data-dp-role'] || ctx.role || '').trim().toLowerCase();
      const locked = el.attrs['data-dp-locked'] === 'true' || Boolean(ctx.locked);
      const hidden = el.attrs['data-dp-hidden'] === 'true' || Boolean(ctx.hidden);
      if (layerId) meta.layerId = layerId;
      if (groupId) {
        meta.groupId = groupId;
        groupIds.add(groupId);
        if (groupLabel) meta.groupLabel = groupLabel;
      }
      if (VALID_ROLES.has(rawRole)) meta.role = rawRole;
      if (locked) meta.locked = true;
      if (hidden) meta.hidden = true;
      return meta;
    }

    function pushNode(node, meta = {}) {
      if (nodes.length >= 400) return;
      const x = clamp(round(node.x), 0, 599);
      const y = clamp(round(node.y), 0, Math.max(0, sceneHeight - 1));
      const w = clamp(round(node.w), 1, Math.max(1, round(600 - x)));
      const h = clamp(round(node.h), 1, Math.max(1, round(sceneHeight - y)));
      nodes.push(Core.createSceneNode({ ...node, ...meta, x, y, w, h }));
    }

    function collectConnectorEdge(el, m, style, ctx) {
      const from = (el.attrs['data-from'] || '').trim();
      const to = (el.attrs['data-to'] || '').trim();
      if (!from || !to || from === to) return false;
      const rawFromPort = (el.attrs['data-from-port'] || 'auto').trim().toLowerCase();
      const rawToPort = (el.attrs['data-to-port'] || 'auto').trim().toLowerCase();
      const rawKind = (el.attrs['data-kind'] || 'flow').trim().toLowerCase();
      const fromPort = VALID_PORTS.has(rawFromPort) ? rawFromPort : 'auto';
      const toPort = VALID_PORTS.has(rawToPort) ? rawToPort : 'auto';
      const kind = VALID_EDGE_KINDS.has(rawKind) ? rawKind : 'flow';
      const label = (el.attrs['data-label'] || '').trim().slice(0, 160);
      // Inspect child wire styling if this is a wrapper <g>
      let wireStyle = style;
      if (el.tag === 'g' && Array.isArray(el.children)) {
        const wireEl = el.children.find(c =>
          (c.tag === 'polyline' || c.tag === 'line' || c.tag === 'path') &&
          c.attrs.stroke && c.attrs.stroke !== 'transparent' && c.attrs.stroke.toLowerCase() !== '#ffffff'
        );
        if (wireEl) wireStyle = mergeStyle(style, wireEl);
      }
      const strokeHex = normalizeColor(wireStyle.stroke);
      const dash = (wireStyle['stroke-dasharray'] || '').trim();
      const rawEdgeStyle = (el.attrs['data-edge-style'] || '').trim().toLowerCase();
      let edgeStyle = 'solid';
      if (['solid', 'dashed', 'both', 'line'].includes(rawEdgeStyle)) edgeStyle = rawEdgeStyle;
      else if (kind === 'feedback' || (dash && dash !== 'none')) edgeStyle = 'dashed';
      else if (el.attrs['data-arrow'] === 'both') edgeStyle = 'both';
      else if (el.attrs['data-arrow'] === 'none') edgeStyle = 'line';
      const sw = clamp(round(parseLength(wireStyle['stroke-width'], 2.8) * Math.hypot(m[0], m[1])), .5, 16);
      const headAttr = el.attrs['data-head'] !== undefined ? clamp(round(parseLength(el.attrs['data-head'], 11)), 0, 40) : 11;
      const edge = {
        id: claimId(el.attrs.id, 'edge'),
        from, to, fromPort, toPort,
        style: edgeStyle,
        kind,
        tone: kind === 'feedback' ? 'teal' : 'blue',
        label,
        via: [],
        labelAt: null,
        weight: sw,
        head: headAttr
      };
      if (strokeHex && strokeHex !== 'none') edge.color = strokeHex;
      if (ctx.layerId) edge.layerId = ctx.layerId;
      pendingEdges.push(edge);
      return true;
    }

    function addRawElement(el, m, style, meta = {}) {
      let localBox = null;
      if (el.tag === 'path') localBox = pathBounds(el.attrs.d);
      else if (el.tag === 'polygon' || el.tag === 'polyline') localBox = pointsBounds(el.attrs.points);
      else if (el.tag === 'svg') {
        const sx = parseLength(el.attrs.x, 0);
        const sy = parseLength(el.attrs.y, 0);
        const sw = parseLength(el.attrs.width, 24);
        const sh = parseLength(el.attrs.height, 24);
        localBox = [sx, sy, sx + sw, sy + sh];
      } else if (el.tag === 'rect') {
        const rx = parseLength(el.attrs.x, 0), ry = parseLength(el.attrs.y, 0);
        localBox = [rx, ry, rx + parseLength(el.attrs.width, 10), ry + parseLength(el.attrs.height, 10)];
      } else if (el.tag === 'ellipse' || el.tag === 'circle') {
        const cx = parseLength(el.attrs.cx, 0), cy = parseLength(el.attrs.cy, 0);
        const rx = el.tag === 'circle' ? parseLength(el.attrs.r, 5) : parseLength(el.attrs.rx, 5);
        const ry = el.tag === 'circle' ? rx : parseLength(el.attrs.ry, 5);
        localBox = [cx - rx, cy - ry, cx + rx, cy + ry];
      }
      if (!localBox) return;
      const corners = [
        applyMatrix(m, localBox[0], localBox[1]),
        applyMatrix(m, localBox[2], localBox[1]),
        applyMatrix(m, localBox[0], localBox[3]),
        applyMatrix(m, localBox[2], localBox[3])
      ];
      const sw = parseLength(style['stroke-width'], 0) * Math.max(Math.hypot(m[0], m[1]), Math.hypot(m[2], m[3]));
      const pad = Math.min(8, sw / 2 + 1);
      const x1 = clamp(Math.min(...corners.map(c => c[0])) - pad, 0, 599);
      const y1 = clamp(Math.min(...corners.map(c => c[1])) - pad, 0, Math.max(0, sceneHeight - 1));
      const x2 = clamp(Math.max(...corners.map(c => c[0])) + pad, x1 + 1, 600);
      const y2 = clamp(Math.max(...corners.map(c => c[1])) + pad, y1 + 1, sceneHeight);
      const w = round(x2 - x1);
      const h = round(y2 - y1);
      const fill = normalizeColor(style.fill) ?? 'none';
      const stroke = normalizeColor(style.stroke) ?? 'none';
      const localM = mulMatrix([1, 0, 0, 1, -x1, -y1], m);
      const safeInner = serializeSafeNode(el);
      if (!safeInner) return;
      const gAttrs = 'transform="matrix(' + localM.map(round).join(',') + ')"' +
        (style.color ? ' color="' + escAttr(style.color) + '"' : '');
      const markup = '<g ' + gAttrs + '>' + safeInner + '</g>';
      stats.rawSvgNodes++;
      pushNode({
        id: claimId(el.attrs.id, 'svg'),
        x: x1, y: y1, w, h,
        title: el.attrs['data-dp-label'] || (el.tag === 'svg' ? '아이콘' : el.tag === 'polygon' ? '화살촉·도형' : '벡터 요소'),
        graphic: {
          ...Core.createGraphic('rawSvg'),
          fill: fill || 'none',
          stroke: stroke || 'none',
          strokeWidth: clamp(round(sw), 0, 20),
          markup,
          origW: w,
          origH: h
        }
      }, meta);
    }

    function walk(container, parentM, parentStyle, ctx) {
      const children = container.children || [];
      let i = 0;
      while (i < children.length && nodes.length < 400) {
        const el = children[i];
        i++;
        if (el.tag === '#text' || SKIP_TAGS.has(el.tag) || el.tag === 'title') continue;
        const isLayerGroup = el.tag === 'g' && typeof el.attrs.id === 'string' && el.attrs.id.startsWith('layer-');
        if (!isLayerGroup && (el.attrs.display === 'none' || el.attrs.visibility === 'hidden')) continue;
        const style = mergeStyle(parentStyle, el);
        const m = el.attrs.transform ? mulMatrix(parentM, parseTransform(el.attrs.transform)) : parentM;

        if (el.tag === 'g') {
          if (el.attrs['data-from'] && el.attrs['data-to']) {
            collectConnectorEdge(el, m, style, ctx);
            continue;
          }
          const nextCtx = { ...ctx };
          if (isLayerGroup) {
            registerLayer(el.attrs.id, el);
            nextCtx.layerId = el.attrs.id;
          }
          if (el.attrs['data-dp-group']) {
            nextCtx.groupId = el.attrs['data-dp-group'].trim().slice(0, 80);
            groupIds.add(nextCtx.groupId);
            if (el.attrs['data-dp-label']) nextCtx.groupLabel = el.attrs['data-dp-label'].trim().slice(0, 160);
          }
          if (el.attrs['data-dp-role'] && VALID_ROLES.has(el.attrs['data-dp-role'].trim().toLowerCase())) {
            nextCtx.role = el.attrs['data-dp-role'].trim().toLowerCase();
          }
          if (el.attrs['data-dp-locked'] === 'true') nextCtx.locked = true;
          walk(el, m, style, nextCtx);
          continue;
        }

        if ((el.tag === 'line' || el.tag === 'polyline' || el.tag === 'path') &&
            el.attrs['data-from'] && el.attrs['data-to']) {
          collectConnectorEdge(el, m, style, ctx);
          continue;
        }

        const meta = resolveNodeMeta(el, ctx);

        if (el.tag === 'svg') {
          addRawElement(el, m, style, meta);
          continue;
        }

        if (el.tag === 'rect' && isAxisAligned(m)) {
          const rx0 = parseLength(el.attrs.x, 0);
          const ry0 = parseLength(el.attrs.y, 0);
          const rw0 = parseLength(el.attrs.width, 0);
          const rh0 = parseLength(el.attrs.height, 0);
          if (rw0 <= 0 || rh0 <= 0) continue;
          const [x, y] = applyMatrix(m, rx0, ry0);
          const w = rw0 * m[0];
          const h = rh0 * m[3];
          const fill = normalizeColor(style.fill) ?? '#000000';
          const stroke = normalizeColor(style.stroke) ?? 'none';
          const strokeWidth = stroke === 'none' ? 0 : clamp(round(parseLength(style['stroke-width'], 1) * m[0]), 0, 20);
          if (fill === 'none' && stroke === 'none') continue;
          if (x <= 1.5 && y <= 1.5 && w >= 597 && h >= sceneHeight - 3 &&
              fill.toLowerCase() === '#ffffff' && stroke === 'none') {
            continue;
          }
          const radius = clamp(round(parseLength(el.attrs.rx ?? el.attrs.ry, 0) * m[0]), 0, 80);
          const dash = style['stroke-dasharray'] && style['stroke-dasharray'] !== 'none' ? String(style['stroke-dasharray']).slice(0, 32) : '';
          stats.shapes++;
          pushNode({
            id: claimId(el.attrs.id, 'rect'), x, y, w, h,
            title: el.attrs['data-dp-label'] || (meta.role === 'card' ? '카드 배경' : meta.role === 'badge' ? '배지 배경' : '사각형'),
            graphic: { ...Core.createGraphic('rect'), fill, stroke, strokeWidth, radius, ...(dash ? { strokeDash: dash } : {}) }
          }, meta);
          continue;
        }

        if ((el.tag === 'circle' || el.tag === 'ellipse') && isAxisAligned(m)) {
          const cx0 = parseLength(el.attrs.cx, 0);
          const cy0 = parseLength(el.attrs.cy, 0);
          const rx0 = el.tag === 'circle' ? parseLength(el.attrs.r, 0) : parseLength(el.attrs.rx, 0);
          const ry0 = el.tag === 'circle' ? rx0 : parseLength(el.attrs.ry, 0);
          if (rx0 <= 0 || ry0 <= 0) continue;
          const [cx, cy] = applyMatrix(m, cx0, cy0);
          const rx = rx0 * m[0];
          const ry = ry0 * m[3];
          const fill = normalizeColor(style.fill) ?? '#000000';
          const stroke = normalizeColor(style.stroke) ?? 'none';
          const strokeWidth = stroke === 'none' ? 0 : clamp(round(parseLength(style['stroke-width'], 1) * m[0]), 0, 20);
          if (fill === 'none' && stroke === 'none') continue;
          const dash = style['stroke-dasharray'] && style['stroke-dasharray'] !== 'none' ? String(style['stroke-dasharray']).slice(0, 32) : '';
          stats.shapes++;
          pushNode({
            id: claimId(el.attrs.id, 'ellipse'), x: cx - rx, y: cy - ry, w: rx * 2, h: ry * 2,
            title: el.attrs['data-dp-label'] || '원',
            graphic: { ...Core.createGraphic('ellipse'), fill, stroke, strokeWidth, ...(dash ? { strokeDash: dash } : {}) }
          }, meta);
          continue;
        }

        if (el.tag === 'line') {
          const [x1, y1] = applyMatrix(m, parseLength(el.attrs.x1, 0), parseLength(el.attrs.y1, 0));
          const [x2, y2] = applyMatrix(m, parseLength(el.attrs.x2, 0), parseLength(el.attrs.y2, 0));
          const stroke = normalizeColor(style.stroke) ?? '#000000';
          if (stroke === 'none') continue;
          const strokeWidth = clamp(round(parseLength(style['stroke-width'], 1.5) * Math.hypot(m[0], m[1])), .25, 20);
          const minX = Math.min(x1, x2), maxX = Math.max(x1, x2);
          const minY = Math.min(y1, y2), maxY = Math.max(y1, y2);
          const w = Math.max(2, maxX - minX);
          const h = Math.max(2, maxY - minY);
          const bx = maxX - minX < 2 ? minX - 1 : minX;
          const by = maxY - minY < 2 ? minY - 1 : minY;
          const start = [clamp(round((x1 - bx) / w), 0, 1), clamp(round((y1 - by) / h), 0, 1)];
          const end = [clamp(round((x2 - bx) / w), 0, 1), clamp(round((y2 - by) / h), 0, 1)];
          const dash = style['stroke-dasharray'] && style['stroke-dasharray'] !== 'none' ? String(style['stroke-dasharray']).slice(0, 32) : '';
          stats.lines++;
          pushNode({
            id: claimId(el.attrs.id, 'line'), x: bx, y: by, w, h,
            title: el.attrs['data-dp-label'] || '선',
            graphic: { ...Core.createGraphic('line'), stroke, strokeWidth, start, end, head: 0, ...(dash ? { strokeDash: dash } : {}) }
          }, meta);
          continue;
        }

        if (el.tag === 'text') {
          const lines = collectTextLines(el);
          const anchor = style['text-anchor'] || 'start';
          const align = anchor === 'middle' ? 'center' : anchor === 'end' ? 'right' : 'left';
          const fontSize = clamp(round(parseLength(style['font-size'], 16) * Math.hypot(m[0], m[1])), 8, 96);
          const fontWeight = snapWeight(style['font-weight']);
          const fill = normalizeColor(style.fill) ?? '#121C2D';
          const stroke = normalizeColor(style.stroke) ?? 'none';
          const strokeWidth = stroke === 'none' ? 0 : clamp(round(parseLength(style['stroke-width'], 0) * m[0]), 0, 20);
          const [tx, ty] = applyMatrix(m, parseLength(el.attrs.x, 0), parseLength(el.attrs.y, 0));
          let lineHeight = clamp(round(lines.detectedDy > 0 ? lines.detectedDy * Math.hypot(m[0], m[1]) : fontSize * 1.24), 8, 120);

          if (groupTextByParent || Boolean(ctx.role)) {
            let lastY = ty;
            while (i < children.length && children[i].tag === 'text') {
              const sibling = children[i];
              const sStyle = mergeStyle(parentStyle, sibling);
              const sM = sibling.attrs.transform ? mulMatrix(parentM, parseTransform(sibling.attrs.transform)) : parentM;
              const [sx, sy] = applyMatrix(sM, parseLength(sibling.attrs.x, 0), parseLength(sibling.attrs.y, 0));
              const sAnchor = sStyle['text-anchor'] || 'start';
              const sFill = normalizeColor(sStyle.fill) ?? '#121C2D';
              const sSize = clamp(round(parseLength(sStyle['font-size'], 16) * Math.hypot(sM[0], sM[1])), 8, 96);
              const gapY = sy - lastY;
              if (Math.abs(sx - tx) < 1.5 && sAnchor === anchor && sFill === fill && Math.abs(sSize - fontSize) < .5 &&
                  gapY > fontSize * .7 && gapY < fontSize * 2.2) {
                lines.push(...collectTextLines(sibling));
                lineHeight = clamp(round(gapY), 8, 120);
                lastY = sy;
                i++;
              } else break;
            }
          }

          const content = lines.join('\n').trim();
          if (!content) continue;
          const attrLen = parseLength(el.attrs.textlength, 0) * m[0];
          const longest = Math.max(attrLen, ...lines.map(l => estimateTextWidth(l, fontSize)));
          const boxW = clamp(round(longest * 1.04 + 6), 16, 598);
          const baseline = clamp(round(fontSize * 1.05), 4, 120);
          const boxH = clamp(round(baseline + (lines.length - 1) * lineHeight + fontSize * .42), Math.ceil(fontSize * 1.35), sceneHeight);
          const boxX = align === 'center' ? tx - boxW / 2 : align === 'right' ? tx - boxW : tx;
          const boxY = ty - baseline;
          stats.textNodes++;
          pushNode({
            id: claimId(el.attrs.id, 'text'),
            x: clamp(boxX, 0, Math.max(0, 600 - boxW)),
            y: clamp(boxY, 0, Math.max(0, sceneHeight - boxH)),
            w: boxW,
            h: boxH,
            title: content.slice(0, 500),
            titleSize: fontSize,
            align,
            graphic: { ...Core.createGraphic('text'), fill, stroke, strokeWidth, fontWeight, lineHeight, baseline }
          }, meta);
          continue;
        }

        if (el.tag === 'path' || el.tag === 'polygon' || el.tag === 'polyline' || el.tag === 'rect' || el.tag === 'circle' || el.tag === 'ellipse') {
          addRawElement(el, m, style, meta);
        }
      }
    }

    walk(svg, baseMatrix, { fill: '#121C2D', stroke: 'none', 'font-size': '16', 'font-weight': '500', 'text-anchor': 'start' }, {});

    const validTargets = new Set();
    for (const n of nodes) {
      validTargets.add(n.id);
      if (n.groupId) validTargets.add(n.groupId);
    }
    const edges = pendingEdges.filter(e => validTargets.has(e.from) && validTargets.has(e.to) && e.from !== e.to);
    stats.edges = edges.length;
    stats.layers = layers.length;
    stats.groups = groupIds.size;

    const scene = { width: 600, height: sceneHeight, enabled: true, nodes, edges };
    if (layers.length) scene.layers = layers;

    return {
      scene,
      title: docTitle,
      warnings,
      stats
    };
  }

  function importSvgToBoard(svgText, filename = 'imported.svg', options = {}) {
    const parsed = parseSvgToScene(svgText, options);
    if (!parsed) return null;
    const baseName = String(filename || 'imported.svg').replace(/\.svg$/i, '').replace(/[_-]+/g, ' ').trim();
    const title = parsed.title || baseName || '가져온 SVG 도식';
    const board = Core.createEmptyBoard('bento', title);
    if (typeof options.id === 'string' && options.id.trim()) board.id = options.id.trim();
    board.kicker = typeof options.kicker === 'string' ? options.kicker : 'SVG 재작업';
    board.face = typeof options.face === 'string' && Object.hasOwn(Core.FACES || {}, options.face) ? options.face : 'freesentation';
    if (typeof options.palette === 'string' && Object.hasOwn(Core.PALETTES || {}, options.palette)) board.palette = options.palette;
    if (options.cornerStyle === 'sharp' || options.cornerStyle === 'balanced' || options.cornerStyle === 'soft') board.cornerStyle = options.cornerStyle;
    if (options.ragMode === 'off' || options.ragMode === 'natural' || options.ragMode === 'editorial') board.ragMode = options.ragMode;
    if (Number.isInteger(options.mm) && options.mm >= 60 && options.mm <= 350) board.mm = options.mm;
    if ([150, 300, 600].includes(options.dpi)) board.dpi = options.dpi;
    board.scene = parsed.scene;
    board.sourceMeta = {
      format: 'svg',
      originalName: String(filename || 'imported.svg'),
      importedAt: typeof options.importedAt === 'string' ? options.importedAt : new Date().toISOString().slice(0, 19) + 'Z',
      protectOriginal: options.protectOriginal ?? true
    };
    Core.createRevisionSnapshot(board, { rev: 0, label: 'v0-원본', locked: true, createdAt: board.sourceMeta.importedAt });
    return board;
  }

  function ingestDiagramPayload(payload, meta = {}) {
    const filename = typeof meta.filename === 'string' ? meta.filename : '';
    const importedAt = typeof meta.importedAt === 'string' ? meta.importedAt : new Date().toISOString().slice(0, 19) + 'Z';
    const screeningMode = meta.screeningMode === 'strict' ? 'strict' : 'working';
    const warnings = [];

    if (typeof payload === 'string' && /<svg[\s>]/i.test(payload)) {
      const parsed = parseSvgToScene(payload);
      if (!parsed) return { ok: false, format: 'unknown', project: null, warnings: [], error: 'SVG 구조를 읽을 수 없습니다.' };
      warnings.push(...parsed.warnings);
      const board = importSvgToBoard(payload, filename || 'imported.svg', { importedAt });
      const project = Core.validateProject({
        version: 5, name: board.title, activeBoardId: board.id, boards: [board]
      });
      if (!project) return { ok: false, format: 'svg', project: null, warnings, error: 'SVG 변환 결과를 프로젝트로 검증하지 못했습니다.' };
      const screening = Core.screenProject(project, { mode: screeningMode });
      return { ok: true, format: 'svg', project, warnings, screening, sourceMeta: board.sourceMeta, stats: parsed.stats };
    }

    let raw = payload;
    if (typeof payload === 'string') {
      try { raw = JSON.parse(payload); }
      catch { return { ok: false, format: 'unknown', project: null, warnings: [], error: '유효한 JSON 또는 SVG 파일이 아닙니다.' }; }
    }
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
      return { ok: false, format: 'unknown', project: null, warnings: [], error: '지원하지 않는 데이터 형식입니다.' };
    }

    if (Core.isV4Drawing(raw)) {
      const board = Core.importV4Drawing(raw, { originalName: filename || (raw.title + '.json'), importedAt });
      if (!board) return { ok: false, format: 'v4', project: null, warnings: [], error: '도식공방 v1~v4 JSON을 변환할 수 없습니다.' };
      Core.createRevisionSnapshot(board, { rev: 0, label: 'v0-원본', locked: true, createdAt: importedAt });
      const project = Core.validateProject({
        version: 5, name: board.title, activeBoardId: board.id, boards: [board]
      });
      if (!project) return { ok: false, format: 'v4', project: null, warnings: [], error: '변환된 v4 도식 검증에 실패했습니다.' };
      const screening = Core.screenProject(project, { mode: screeningMode });
      warnings.push('도식공방 구버전 원본을 보호 모드로 불러왔습니다. 저장 시 v5 사본으로 기록하는 것을 권장합니다.');
      return { ok: true, format: 'v4', project, warnings, screening, sourceMeta: board.sourceMeta };
    }

    if (raw.version === 5 && Array.isArray(raw.boards)) {
      const project = Core.validateProject(raw);
      if (!project) return { ok: false, format: 'v5-project', project: null, warnings: [], error: 'v5 프로젝트 스키마가 올바르지 않습니다.' };
      for (const board of project.boards) {
        if (!board.sourceMeta) {
          board.sourceMeta = { format: 'v5', originalName: filename || (project.name + '.json'), importedAt, protectOriginal: false };
        }
        if (!Array.isArray(board.revisions) || !board.revisions.length) {
          Core.createRevisionSnapshot(board, { rev: 0, label: 'v0-원본', locked: true, createdAt: importedAt });
        }
      }
      const screening = Core.screenProject(project, { mode: screeningMode });
      return { ok: true, format: 'v5-project', project, warnings, screening, sourceMeta: project.boards[0]?.sourceMeta };
    }

    if (Core.validBoard(raw)) {
      const board = Core.normalizeBoard(raw);
      board.sourceMeta = board.sourceMeta || { format: 'v5', originalName: filename || (board.title + '.json'), importedAt, protectOriginal: false };
      if (!Array.isArray(board.revisions) || !board.revisions.length) {
        Core.createRevisionSnapshot(board, { rev: 0, label: 'v0-원본', locked: true, createdAt: importedAt });
      }
      const project = Core.validateProject({
        version: 5, name: board.title, activeBoardId: board.id, boards: [board]
      });
      if (!project) return { ok: false, format: 'v5-board', project: null, warnings: [], error: '단일 보드 검증에 실패했습니다.' };
      const screening = Core.screenProject(project, { mode: screeningMode });
      return { ok: true, format: 'v5-board', project, warnings, screening, sourceMeta: board.sourceMeta };
    }

    return { ok: false, format: 'unknown', project: null, warnings: [], error: '지원하지 않는 도식 형식입니다.' };
  }

  Object.assign(Core, {
    sanitizeSvgFragment, parseSvgToScene, importSvgToBoard, ingestDiagramPayload
  });
})(typeof globalThis !== 'undefined' ? globalThis : window);
