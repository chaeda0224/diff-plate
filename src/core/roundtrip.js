(function (root) {
  'use strict';
  const Core = (root.DiffPlateCore = root.DiffPlateCore || {});

  const ROUNDTRIP_FORMAT = 'diff-plate-ir';
  const ROUNDTRIP_VERSION = 1;
  const PNG_ITXT_KEYWORD = 'diff-plate-ir';
  const PNG_SIGNATURE = new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]);

  const CRC_TABLE = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) {
      c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
    }
    CRC_TABLE[n] = c >>> 0;
  }

  function crc32(bytes) {
    let crc = 0xffffffff;
    for (let i = 0; i < bytes.length; i++) {
      crc = CRC_TABLE[(crc ^ bytes[i]) & 0xff] ^ (crc >>> 8);
    }
    return (crc ^ 0xffffffff) >>> 0;
  }

  function toBytes(input) {
    if (input instanceof Uint8Array) return input;
    if (input instanceof ArrayBuffer) return new Uint8Array(input);
    if (ArrayBuffer.isView(input)) return new Uint8Array(input.buffer, input.byteOffset, input.byteLength);
    return null;
  }

  function hasPngSignature(bytes) {
    if (!bytes || bytes.length < 8) return false;
    for (let i = 0; i < 8; i++) {
      if (bytes[i] !== PNG_SIGNATURE[i]) return false;
    }
    return true;
  }

  function asciiOf(bytes, start, length) {
    let out = '';
    for (let i = 0; i < length; i++) out += String.fromCharCode(bytes[start + i]);
    return out;
  }

  function encodeUtf8(text) {
    if (typeof TextEncoder === 'function') return new TextEncoder().encode(text);
    const out = [];
    for (let i = 0; i < text.length; i++) {
      let code = text.charCodeAt(i);
      if (code < 0x80) out.push(code);
      else if (code < 0x800) out.push(0xc0 | (code >> 6), 0x80 | (code & 0x3f));
      else if (code >= 0xd800 && code <= 0xdbff && i + 1 < text.length) {
        const next = text.charCodeAt(++i);
        const cp = 0x10000 + (((code & 0x3ff) << 10) | (next & 0x3ff));
        out.push(0xf0 | (cp >> 18), 0x80 | ((cp >> 12) & 0x3f), 0x80 | ((cp >> 6) & 0x3f), 0x80 | (cp & 0x3f));
      } else {
        out.push(0xe0 | (code >> 12), 0x80 | ((code >> 6) & 0x3f), 0x80 | (code & 0x3f));
      }
    }
    return new Uint8Array(out);
  }

  function decodeUtf8(bytes) {
    if (typeof TextDecoder === 'function') return new TextDecoder('utf-8', { fatal: false }).decode(bytes);
    let out = '';
    for (let i = 0; i < bytes.length; i++) out += String.fromCharCode(bytes[i]);
    return out;
  }

  function unescapeXmlBasic(text) {
    return String(text ?? '')
      .replace(/&#x([0-9a-f]+);/gi, (_, hex) => String.fromCodePoint(parseInt(hex, 16)))
      .replace(/&#(\d+);/g, (_, dec) => String.fromCodePoint(parseInt(dec, 10)))
      .replace(/&apos;/g, "'")
      .replace(/&quot;/g, '"')
      .replace(/&gt;/g, '>')
      .replace(/&lt;/g, '<')
      .replace(/&amp;/g, '&');
  }

  function encodeJsonForSvgCdata(jsonStr) {
    return jsonStr
      .replace(/</g, '\\u003c')
      .replace(/>/g, '\\u003e')
      .replace(/\[확인필요\]/g, '\\u005b확인필요\\u005d')
      .replace(/(\d{4})-(\d{2})-(\d{2})/g, '$1\\u002d$2\\u002d$3')
      .replace(/\]\]>/g, ']]]]><![CDATA[>');
  }

  function compactRevisionSummary(revisions) {
    if (!Array.isArray(revisions) || !revisions.length) return [];
    return revisions.slice(-5).map(rev => ({
      id: rev.id,
      rev: rev.rev,
      label: rev.label || ('v' + (rev.rev || 0)),
      createdAt: rev.createdAt || '',
      locked: Boolean(rev.locked)
    }));
  }

  function compactMorphSourceForPng(morphSource) {
    if (!morphSource || typeof morphSource !== 'object') return undefined;
    const out = {
      title: morphSource.title || '',
      subtitle: morphSource.subtitle || '',
      pattern: morphSource.pattern || 'flow'
    };
    if (Array.isArray(morphSource.items) && morphSource.items.length) {
      out.items = morphSource.items.map(it => {
        const entry = { title: it.title || '' };
        if (it.code) entry.code = it.code;
        if (it.sub) entry.sub = it.sub;
        if (Array.isArray(it.details) && it.details.length) entry.details = it.details.slice();
        if (it.badge) entry.badge = it.badge;
        if (it.period) entry.period = it.period;
        if (it.owner) entry.owner = it.owner;
        return entry;
      });
    }
    if (Array.isArray(morphSource.pairs) && morphSource.pairs.length) out.pairs = Core.clone(morphSource.pairs);
    if (Array.isArray(morphSource.columns) && morphSource.columns.length) out.columns = Core.clone(morphSource.columns);
    if (Array.isArray(morphSource.rows) && morphSource.rows.length) out.rows = Core.clone(morphSource.rows);
    if (Core.STRUCTURE_KINDS.includes(morphSource.structureSource?.kind)) {
      out.structureSource = Core.clone(morphSource.structureSource);
      out.projectionSignature = morphSource.projectionSignature;
    }
    if (morphSource.leftHeader) out.leftHeader = morphSource.leftHeader;
    if (morphSource.rightHeader) out.rightHeader = morphSource.rightHeader;
    return out;
  }

  function serializeRoundtripPayload(board, options = {}) {
    if (!board || typeof board !== 'object') {
      return { ok: false, blocked: false, reason: '직렬화할 보드가 없습니다.', findings: [], payload: null, json: '' };
    }
    const mode = options.screeningMode === 'working' ? 'working' : 'strict';
    const screen = typeof Core.screenPII === 'function'
      ? Core.screenPII(board, { mode })
      : Core.screenProject({ boards: [board] }, { mode });
    if (!screen.ok) {
      const kinds = [...new Set(screen.errors.map(e => e.kind))].join(', ');
      return {
        ok: false,
        blocked: true,
        reason: '개인정보 형식 후보(' + (kinds || 'PII') + ')가 감지되어 재편집 원본(IR) 내장을 차단했습니다.',
        findings: screen.errors,
        payload: null,
        json: ''
      };
    }

    const normalized = Core.normalizeBoard(board);
    const engine = Object.hasOwn(Core.BOARD_KINDS, normalized.kind) ? normalized.kind : 'bento';
    const compact = Boolean(options.compactForPng);
    const boardPayload = {
      id: normalized.id,
      name: normalized.title,
      title: normalized.title,
      kicker: normalized.kicker,
      engine,
      kind: engine,
      revision: normalized.revision,
      widthMm: normalized.mm,
      mm: normalized.mm,
      dpi: normalized.dpi,
      face: normalized.face,
      palette: normalized.palette,
      scaleMode: normalized.scaleMode || 'normal',
      ragMode: normalized.ragMode || 'off',
      showChecks: Boolean(normalized.showChecks),
      cardPadding: normalized.cardPadding || 'balanced',
      cardLeading: normalized.cardLeading || 'tight',
      data: Core.clone(normalized[engine])
    };
    if (normalized.customPalette && typeof normalized.customPalette === 'object') {
      boardPayload.customPalette = Core.clone(normalized.customPalette);
    }
    const defaultCorner = typeof Core.defaultCornerStyleForPalette === 'function'
      ? Core.defaultCornerStyleForPalette(normalized.palette)
      : (Core.PALETTES?.[normalized.palette]?.defaultCornerStyle || 'balanced');
    if (normalized.cornerStyle && (normalized.cornerStyle !== 'balanced' || defaultCorner !== 'balanced')) {
      boardPayload.cornerStyle = normalized.cornerStyle;
    }
    if (normalized.strokeScale && normalized.strokeScale !== 'normal') {
      boardPayload.strokeScale = normalized.strokeScale;
    }
    if (normalized.responsiveReflow === false) boardPayload.responsiveReflow = false;
    if (normalized.brief) boardPayload.brief = normalized.brief;
    if (normalized.scene && normalized.scene.enabled !== false) {
      boardPayload.scene = Core.clone(normalized.scene);
    }
    if (normalized.styleOverrides) {
      boardPayload.styleOverrides = Core.clone(normalized.styleOverrides);
    }
    if (normalized.meta && typeof normalized.meta === 'object') {
      const metaCopy = {};
      if (normalized.meta.morphSource) {
        metaCopy.morphSource = compact
          ? compactMorphSourceForPng(normalized.meta.morphSource)
          : Core.clone(normalized.meta.morphSource);
      }
      if (Object.keys(metaCopy).length) boardPayload.meta = metaCopy;
    }
    const revSummaries = compactRevisionSummary(normalized.revisions);
    if (revSummaries.length && !compact) {
      boardPayload.revisions = revSummaries;
    } else if (revSummaries.length && compact) {
      boardPayload.revisions = revSummaries.slice(-3).map(r => ({ rev: r.rev, label: r.label }));
    }

    const exportedAt = typeof options.exportedAt === 'string' && options.exportedAt
      ? options.exportedAt
      : new Date().toISOString().slice(0, 19) + 'Z';

    const payload = {
      format: ROUNDTRIP_FORMAT,
      version: ROUNDTRIP_VERSION,
      exportedAt,
      board: boardPayload
    };

    const json = JSON.stringify(payload);
    return {
      ok: true,
      blocked: false,
      reason: '',
      findings: [],
      payload,
      json
    };
  }

  function deserializeRoundtripPayload(payload) {
    if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
      return { ok: false, error: '라운드트립 페이로드 형식이 올바르지 않습니다.', board: null, payload: null };
    }
    if (payload.format !== ROUNDTRIP_FORMAT || payload.version !== ROUNDTRIP_VERSION) {
      return { ok: false, error: '지원하지 않는 라운드트립 IR 버전입니다.', board: null, payload: null };
    }
    const src = payload.board;
    if (!src || typeof src !== 'object' || Array.isArray(src)) {
      return { ok: false, error: '페이로드에 보드 데이터가 없습니다.', board: null, payload: null };
    }

    const engine = Object.hasOwn(Core.BOARD_KINDS, src.engine)
      ? src.engine
      : Object.hasOwn(Core.BOARD_KINDS, src.kind) ? src.kind : 'bento';
    const title = (typeof src.title === 'string' && src.title.trim())
      ? src.title.trim()
      : (typeof src.name === 'string' && src.name.trim()) ? src.name.trim() : '복원된 도식';

    const board = Core.createEmptyBoard(engine, title);
    if (typeof src.id === 'string' && src.id.trim() && !['__proto__', 'constructor', 'prototype'].includes(src.id)) {
      board.id = src.id.trim();
    }
    if (typeof src.kicker === 'string') board.kicker = src.kicker;
    if (Number.isInteger(src.revision) && src.revision >= 1 && src.revision <= 9999) board.revision = src.revision;
    if (typeof src.brief === 'string') board.brief = src.brief;
    const widthMm = Number(src.widthMm ?? src.mm);
    if (Number.isInteger(widthMm) && widthMm >= 60 && widthMm <= 350) board.mm = widthMm;
    if ([150, 300, 600].includes(src.dpi)) board.dpi = src.dpi;
    if (typeof src.face === 'string' && Object.hasOwn(Core.FACES, src.face)) board.face = src.face;
    if (typeof src.palette === 'string' && Object.hasOwn(Core.PALETTES, src.palette)) board.palette = src.palette;
    if (src.scaleMode === 'normal' || src.scaleMode === 'compact') board.scaleMode = src.scaleMode;
    if (src.ragMode === 'off' || src.ragMode === 'natural' || src.ragMode === 'near-perfect') board.ragMode = src.ragMode;
    if (typeof src.responsiveReflow === 'boolean') board.responsiveReflow = src.responsiveReflow;
    if (typeof src.showChecks === 'boolean') board.showChecks = src.showChecks;
    if (src.cardPadding === 'balanced' || src.cardPadding === 'generous') board.cardPadding = src.cardPadding;
    if (src.cardLeading === 'tight' || src.cardLeading === 'regular') board.cardLeading = src.cardLeading;
    if (src.customPalette && typeof src.customPalette === 'object') {
      const sanitized = typeof Core.sanitizeCustomPalette === 'function'
        ? Core.sanitizeCustomPalette(src.customPalette)
        : src.customPalette;
      if (sanitized) board.customPalette = sanitized;
    }
    if (src.cornerStyle === 'sharp' || src.cornerStyle === 'balanced' || src.cornerStyle === 'soft') {
      board.cornerStyle = src.cornerStyle;
    }
    if (src.strokeScale === 'thin' || src.strokeScale === 'normal' || src.strokeScale === 'bold') {
      board.strokeScale = src.strokeScale;
    }

    const engineData = src.data ?? src[engine];
    if (engineData && typeof engineData === 'object' && !Array.isArray(engineData)) {
      board[engine] = { ...board[engine], ...Core.clone(engineData) };
    }
    if (src.scene && typeof src.scene === 'object' && Core.validateScene(src.scene)) {
      board.scene = Core.clone(src.scene);
    }
    if (src.styleOverrides && typeof src.styleOverrides === 'object') {
      board.styleOverrides = Core.clone(src.styleOverrides);
    }

    const meta = {};
    if (src.meta && typeof src.meta === 'object') {
      if (src.meta.morphSource && typeof src.meta.morphSource === 'object') {
        meta.morphSource = Core.clone(src.meta.morphSource);
      }
    }
    meta.roundtrip = {
      version: payload.version,
      exportedAt: typeof payload.exportedAt === 'string' ? payload.exportedAt : ''
    };
    if (Array.isArray(src.revisions) && src.revisions.length) {
      meta.revisionHistory = src.revisions.slice(-5).map((r, i) => ({
        rev: Number.isInteger(r.rev) ? r.rev : i,
        label: typeof r.label === 'string' ? r.label : ('v' + (i + 1)),
        createdAt: typeof r.createdAt === 'string' ? r.createdAt : ''
      }));
    }
    board.meta = meta;

    const normalized = Core.normalizeBoard(board);
    if (!Core.validBoard(normalized)) {
      return { ok: false, error: '복원된 보드가 스키마 검증을 통과하지 못했습니다.', board: null, payload };
    }
    Core.createRevisionSnapshot(normalized, {
      rev: normalized.revision || 1,
      label: '라운드트립 복원',
      locked: true
    });
    return { ok: true, board: normalized, payload };
  }

  function embedIRInSVG(svgString, board, opts = {}) {
    if (typeof svgString !== 'string' || !/<\/svg\s*>/i.test(svgString)) {
      return { ok: false, svg: String(svgString ?? ''), embedded: false, blocked: false, reason: '유효한 SVG 문자열이 아닙니다.', findings: [], payload: null, byteLength: 0 };
    }
    if (opts.embedIR === false) {
      return { ok: true, svg: svgString, embedded: false, blocked: false, reason: 'disabled', findings: [], payload: null, byteLength: 0 };
    }
    const ser = serializeRoundtripPayload(board, opts);
    if (!ser.ok) {
      return {
        ok: false,
        svg: svgString,
        embedded: false,
        blocked: ser.blocked,
        reason: ser.reason,
        findings: ser.findings,
        payload: null,
        byteLength: 0
      };
    }

    const stripped = svgString.replace(/<metadata\b[^>]*data-diff-plate-ir\s*=\s*(?:"[^"]*"|'[^']*')[^>]*>[\s\S]*?<\/metadata>/gi, '');
    const safeCdata = encodeJsonForSvgCdata(ser.json);
    const metaTag = '<metadata data-diff-plate-ir="v1"><![CDATA[' + safeCdata + ']]></metadata>';
    const closeIdx = stripped.lastIndexOf('</svg>');
    const outSvg = closeIdx >= 0
      ? stripped.slice(0, closeIdx) + metaTag + stripped.slice(closeIdx)
      : stripped + metaTag;
    return {
      ok: true,
      svg: outSvg,
      embedded: true,
      blocked: false,
      reason: '',
      findings: [],
      payload: ser.payload,
      byteLength: encodeUtf8(metaTag).length
    };
  }

  function extractIRFromSVG(svgString) {
    if (typeof svgString !== 'string' || !svgString) {
      return { ok: true, found: false, payload: null, board: null };
    }
    const match = svgString.match(/<metadata\b[^>]*data-diff-plate-ir\s*=\s*(?:"v1"|'v1')[^>]*>([\s\S]*?)<\/metadata>/i);
    if (!match) {
      return { ok: true, found: false, payload: null, board: null };
    }
    let raw = match[1].trim();
    if (raw.includes('<![CDATA[')) {
      const parts = [];
      for (const seg of raw.matchAll(/<!\[CDATA\[([\s\S]*?)\]\]>/g)) {
        parts.push(seg[1]);
      }
      raw = parts.join('');
    } else {
      raw = unescapeXmlBasic(raw);
    }
    let parsed;
    try {
      parsed = JSON.parse(raw);
    } catch (err) {
      return { ok: false, found: true, error: 'SVG 내장 IR JSON 파싱 실패: ' + err.message, payload: null, board: null };
    }
    const restored = deserializeRoundtripPayload(parsed);
    if (!restored.ok) {
      return { ok: false, found: true, error: restored.error, payload: parsed, board: null };
    }
    return { ok: true, found: true, payload: restored.payload, board: restored.board };
  }

  function buildPngItxtChunk(keyword, utf8Text) {
    const kwBytes = encodeUtf8(keyword);
    const textBytes = encodeUtf8(utf8Text);
    const dataLen = kwBytes.length + 1 + 1 + 1 + 1 + 1 + textBytes.length;
    const chunk = new Uint8Array(4 + 4 + dataLen + 4);
    const view = new DataView(chunk.buffer);
    view.setUint32(0, dataLen, false);
    chunk[4] = 0x69; // i
    chunk[5] = 0x54; // T
    chunk[6] = 0x58; // X
    chunk[7] = 0x74; // t
    let offset = 8;
    chunk.set(kwBytes, offset);
    offset += kwBytes.length;
    chunk[offset++] = 0; // null after keyword
    chunk[offset++] = 0; // compression flag = 0 (uncompressed)
    chunk[offset++] = 0; // compression method = 0
    chunk[offset++] = 0; // empty language tag + null
    chunk[offset++] = 0; // empty translated keyword + null
    chunk.set(textBytes, offset);
    const checksum = crc32(chunk.subarray(4, 8 + dataLen));
    view.setUint32(8 + dataLen, checksum, false);
    return chunk;
  }

  function parseItxtChunkKeyword(chunkData) {
    const nullIdx = chunkData.indexOf(0);
    if (nullIdx <= 0) return null;
    return asciiOf(chunkData, 0, nullIdx);
  }

  function injectIRIntoPngBytes(uint8Array, board, opts = {}) {
    const bytes = toBytes(uint8Array);
    if (!hasPngSignature(bytes)) {
      return { ok: false, bytes: bytes || new Uint8Array(0), embedded: false, blocked: false, reason: '유효한 PNG 시그니처가 아닙니다.', findings: [], payload: null, addedBytes: 0 };
    }
    if (opts.embedIR === false) {
      return { ok: true, bytes, embedded: false, blocked: false, reason: 'disabled', findings: [], payload: null, addedBytes: 0 };
    }
    const ser = serializeRoundtripPayload(board, { ...opts, compactForPng: true });
    if (!ser.ok) {
      return {
        ok: false,
        bytes,
        embedded: false,
        blocked: ser.blocked,
        reason: ser.reason,
        findings: ser.findings,
        payload: null,
        addedBytes: 0
      };
    }

    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    const itxtChunk = buildPngItxtChunk(PNG_ITXT_KEYWORD, ser.json);
    const parts = [bytes.subarray(0, 8)];
    let hasIhdr = false;
    let hasIend = false;
    let cursor = 8;
    while (cursor + 12 <= bytes.length) {
      const len = view.getUint32(cursor, false);
      const end = cursor + 12 + len;
      if (end > bytes.length) {
        return { ok: false, bytes, embedded: false, blocked: false, reason: 'PNG 청크 길이가 손상되었습니다.', findings: [], payload: null, addedBytes: 0 };
      }
      const type = asciiOf(bytes, cursor + 4, 4);
      if (type === 'IHDR') hasIhdr = true;
      if (type === 'iTXt') {
        const kw = parseItxtChunkKeyword(bytes.subarray(cursor + 8, cursor + 8 + len));
        if (kw === PNG_ITXT_KEYWORD) {
          cursor = end;
          continue;
        }
      }
      if (type === 'IEND') {
        parts.push(itxtChunk);
        parts.push(bytes.subarray(cursor, end));
        hasIend = true;
        cursor = end;
        break;
      }
      parts.push(bytes.subarray(cursor, end));
      cursor = end;
    }
    if (!hasIhdr || !hasIend) {
      return { ok: false, bytes, embedded: false, blocked: false, reason: 'PNG 필수 청크(IHDR/IEND)가 누락되었습니다.', findings: [], payload: null, addedBytes: 0 };
    }

    const totalLen = parts.reduce((sum, p) => sum + p.length, 0);
    const out = new Uint8Array(totalLen);
    let pos = 0;
    for (const part of parts) {
      out.set(part, pos);
      pos += part.length;
    }
    return {
      ok: true,
      bytes: out,
      embedded: true,
      blocked: false,
      reason: '',
      findings: [],
      payload: ser.payload,
      addedBytes: out.length - bytes.length
    };
  }

  function extractIRFromPngBytes(uint8Array) {
    const bytes = toBytes(uint8Array);
    if (!hasPngSignature(bytes)) {
      return { ok: false, found: false, error: '유효한 PNG 파일이 아닙니다.', payload: null, board: null };
    }
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    let cursor = 8;
    while (cursor + 12 <= bytes.length) {
      const len = view.getUint32(cursor, false);
      const end = cursor + 12 + len;
      if (end > bytes.length) {
        return { ok: false, found: false, error: 'PNG 청크가 손상되었습니다.', payload: null, board: null };
      }
      const type = asciiOf(bytes, cursor + 4, 4);
      if (type === 'iTXt') {
        const data = bytes.subarray(cursor + 8, cursor + 8 + len);
        const kwEnd = data.indexOf(0);
        if (kwEnd > 0 && asciiOf(data, 0, kwEnd) === PNG_ITXT_KEYWORD) {
          const expectedCrc = view.getUint32(cursor + 8 + len, false);
          const actualCrc = crc32(bytes.subarray(cursor + 4, cursor + 8 + len));
          if (expectedCrc !== actualCrc) {
            return { ok: false, found: true, error: 'PNG iTXt 청크 CRC32 무결성 검증에 실패했습니다.', payload: null, board: null };
          }
          if (kwEnd + 5 > data.length) {
            return { ok: false, found: true, error: 'PNG iTXt 헤더가 불완전합니다.', payload: null, board: null };
          }
          const compFlag = data[kwEnd + 1];
          if (compFlag !== 0) {
            return { ok: false, found: true, error: '압축된 PNG iTXt 청크는 지원하지 않습니다.', payload: null, board: null };
          }
          const langEnd = data.indexOf(0, kwEnd + 3);
          if (langEnd < 0) {
            return { ok: false, found: true, error: 'PNG iTXt 언어 태그 구분자가 없습니다.', payload: null, board: null };
          }
          const transEnd = data.indexOf(0, langEnd + 1);
          if (transEnd < 0) {
            return { ok: false, found: true, error: 'PNG iTXt 번역 키워드 구분자가 없습니다.', payload: null, board: null };
          }
          const textBytes = data.subarray(transEnd + 1);
          const jsonText = decodeUtf8(textBytes);
          let parsed;
          try {
            parsed = JSON.parse(jsonText);
          } catch (err) {
            return { ok: false, found: true, error: 'PNG 내장 IR JSON 파싱 실패: ' + err.message, payload: null, board: null };
          }
          const restored = deserializeRoundtripPayload(parsed);
          if (!restored.ok) {
            return { ok: false, found: true, error: restored.error, payload: parsed, board: null };
          }
          return { ok: true, found: true, payload: restored.payload, board: restored.board, byteLength: textBytes.length };
        }
      }
      if (type === 'IEND') break;
      cursor = end;
    }
    return { ok: true, found: false, payload: null, board: null };
  }

  Object.assign(Core, {
    ROUNDTRIP_FORMAT,
    ROUNDTRIP_VERSION,
    PNG_ITXT_KEYWORD,
    crc32,
    serializeRoundtripPayload,
    deserializeRoundtripPayload,
    embedIRInSVG,
    extractIRFromSVG,
    injectIRIntoPngBytes,
    extractIRFromPngBytes
  });
})(typeof globalThis !== 'undefined' ? globalThis : window);
