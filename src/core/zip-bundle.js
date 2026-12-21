(function (root) {
  'use strict';
  const Core = (root.DiffPlateCore = root.DiffPlateCore || {});

  const CRC_TABLE = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) {
      c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
    }
    CRC_TABLE[n] = c >>> 0;
  }

  function zipCrc32(bytes) {
    if (typeof Core.crc32 === 'function') return Core.crc32(bytes);
    let crc = 0xffffffff;
    for (let i = 0; i < bytes.length; i++) {
      crc = CRC_TABLE[(crc ^ bytes[i]) & 0xff] ^ (crc >>> 8);
    }
    return (crc ^ 0xffffffff) >>> 0;
  }

  function encodeUtf8(str) {
    const text = String(str ?? '');
    if (typeof TextEncoder === 'function') return new TextEncoder().encode(text);
    const out = [];
    for (let i = 0; i < text.length; i++) {
      let cp = text.charCodeAt(i);
      if (cp < 0x80) out.push(cp);
      else if (cp < 0x800) out.push(0xc0 | (cp >> 6), 0x80 | (cp & 0x3f));
      else if (cp >= 0xd800 && cp <= 0xdbff && i + 1 < text.length) {
        const low = text.charCodeAt(++i);
        cp = 0x10000 + (((cp & 0x3ff) << 10) | (low & 0x3ff));
        out.push(0xf0 | (cp >> 18), 0x80 | ((cp >> 12) & 0x3f), 0x80 | ((cp >> 6) & 0x3f), 0x80 | (cp & 0x3f));
      } else {
        out.push(0xe0 | (cp >> 12), 0x80 | ((cp >> 6) & 0x3f), 0x80 | (cp & 0x3f));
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

  function toUint8Array(data) {
    if (data instanceof Uint8Array) return data;
    if (data instanceof ArrayBuffer) return new Uint8Array(data);
    if (ArrayBuffer.isView(data)) return new Uint8Array(data.buffer, data.byteOffset, data.byteLength);
    return encodeUtf8(data);
  }

  function dosDateTime(dateInput) {
    const d = dateInput instanceof Date && !Number.isNaN(dateInput.getTime()) ? dateInput : new Date();
    const year = Math.max(1980, Math.min(2107, d.getFullYear()));
    const dosTime = ((d.getHours() & 0x1f) << 11) | ((d.getMinutes() & 0x3f) << 5) | ((d.getSeconds() >> 1) & 0x1f);
    const dosDate = (((year - 1980) & 0x7f) << 9) | (((d.getMonth() + 1) & 0x0f) << 5) | (d.getDate() & 0x1f);
    return { dosTime, dosDate };
  }

  function buildZipBytes(entries) {
    if (!Array.isArray(entries)) throw new Error('ZIP 엔트리 배열이 필요합니다.');
    const localParts = [];
    const centralParts = [];
    const summary = [];
    let offset = 0;

    for (const raw of entries) {
      const name = String(raw?.name || 'file.bin').replace(/^\/+/, '');
      const nameBytes = encodeUtf8(name);
      const dataBytes = toUint8Array(raw?.data ?? '');
      const crc = zipCrc32(dataBytes);
      const size = dataBytes.length;
      const { dosTime, dosDate } = dosDateTime(raw?.date);
      const utf8Flag = 0x0800; // General purpose bit 11: UTF-8 filename

      // Local File Header (30 bytes + filename)
      const localHeader = new Uint8Array(30 + nameBytes.length);
      const lv = new DataView(localHeader.buffer);
      lv.setUint32(0, 0x04034b50, true); // Local header signature
      lv.setUint16(4, 20, true); // Version needed (2.0)
      lv.setUint16(6, utf8Flag, true); // Flags (UTF-8)
      lv.setUint16(8, 0, true); // Compression method: STORE (0)
      lv.setUint16(10, dosTime, true);
      lv.setUint16(12, dosDate, true);
      lv.setUint32(14, crc, true);
      lv.setUint32(18, size, true); // Compressed size
      lv.setUint32(22, size, true); // Uncompressed size
      lv.setUint16(26, nameBytes.length, true);
      lv.setUint16(28, 0, true); // Extra field length
      localHeader.set(nameBytes, 30);

      localParts.push(localHeader, dataBytes);

      // Central Directory Header (46 bytes + filename)
      const centralHeader = new Uint8Array(46 + nameBytes.length);
      const cv = new DataView(centralHeader.buffer);
      cv.setUint32(0, 0x02014b50, true); // Central directory signature
      cv.setUint16(4, 20, true); // Version made by
      cv.setUint16(6, 20, true); // Version needed
      cv.setUint16(8, utf8Flag, true); // Flags (UTF-8)
      cv.setUint16(10, 0, true); // Compression method: STORE (0)
      cv.setUint16(12, dosTime, true);
      cv.setUint16(14, dosDate, true);
      cv.setUint32(16, crc, true);
      cv.setUint32(20, size, true);
      cv.setUint32(24, size, true);
      cv.setUint16(28, nameBytes.length, true);
      cv.setUint16(30, 0, true); // Extra len
      cv.setUint16(32, 0, true); // Comment len
      cv.setUint16(34, 0, true); // Disk number
      cv.setUint16(36, 0, true); // Internal attrs
      cv.setUint32(38, 0, true); // External attrs
      cv.setUint32(42, offset, true); // Local header offset
      centralHeader.set(nameBytes, 46);

      centralParts.push(centralHeader);
      summary.push({ name, size, crc32: crc });
      offset += localHeader.length + dataBytes.length;
    }

    const centralOffset = offset;
    let centralSize = 0;
    for (const c of centralParts) centralSize += c.length;

    // End of Central Directory Record (22 bytes)
    const eocd = new Uint8Array(22);
    const ev = new DataView(eocd.buffer);
    ev.setUint32(0, 0x06054b50, true); // EOCD signature
    ev.setUint16(4, 0, true);                   // Disk number
    ev.setUint16(6, 0, true);                   // CD start disk
    ev.setUint16(8, entries.length, true);      // Entries on this disk
    ev.setUint16(10, entries.length, true);     // Total entries
    ev.setUint32(12, centralSize, true);        // Size of central directory
    ev.setUint32(16, centralOffset, true);      // Offset of central directory
    ev.setUint16(20, 0, true);                  // Comment length

    const totalBytes = centralOffset + centralSize + eocd.length;
    const out = new Uint8Array(totalBytes);
    let pos = 0;
    for (const part of localParts) { out.set(part, pos); pos += part.length; }
    for (const part of centralParts) { out.set(part, pos); pos += part.length; }
    out.set(eocd, pos);

    return {
      bytes: out,
      fileCount: entries.length,
      totalBytes,
      entries: summary
    };
  }

  function parseZipEntries(input) {
    const bytes = toUint8Array(input);
    if (!bytes || bytes.length < 22) {
      return { ok: false, error: 'ZIP 파일 크기가 너무 작습니다.', entries: [] };
    }
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);

    // Find EOCD signature from end
    let eocdOffset = -1;
    const minSearch = Math.max(0, bytes.length - 65557);
    for (let i = bytes.length - 22; i >= minSearch; i--) {
      if (view.getUint32(i, true) === 0x06054b50) {
        eocdOffset = i;
        break;
      }
    }
    if (eocdOffset < 0) {
      return { ok: false, error: 'ZIP EOCD 시그니처를 찾지 못했습니다.', entries: [] };
    }

    const totalEntries = view.getUint16(eocdOffset + 10, true);
    const cdSize = view.getUint32(eocdOffset + 12, true);
    const cdOffset = view.getUint32(eocdOffset + 16, true);
    if (cdOffset + cdSize > bytes.length) {
      return { ok: false, error: 'ZIP 중앙 디렉터리 범위가 손상되었습니다.', entries: [] };
    }

    const entries = [];
    let cursor = cdOffset;
    for (let i = 0; i < totalEntries; i++) {
      if (cursor + 46 > bytes.length || view.getUint32(cursor, true) !== 0x02014b50) {
        return { ok: false, error: 'ZIP 중앙 디렉터리 헤더가 손상되었습니다.', entries: [] };
      }
      const method = view.getUint16(cursor + 10, true);
      const expectedCrc = view.getUint32(cursor + 16, true);
      const compSize = view.getUint32(cursor + 20, true);
      const uncompSize = view.getUint32(cursor + 24, true);
      const nameLen = view.getUint16(cursor + 28, true);
      const extraLen = view.getUint16(cursor + 30, true);
      const commentLen = view.getUint16(cursor + 32, true);
      const localOffset = view.getUint32(cursor + 42, true);
      const name = decodeUtf8(bytes.subarray(cursor + 46, cursor + 46 + nameLen));
      cursor += 46 + nameLen + extraLen + commentLen;

      if (localOffset + 30 > bytes.length || view.getUint32(localOffset, true) !== 0x04034b50) {
        return { ok: false, error: 'ZIP 로컬 헤더 시그니처 검증 실패: ' + name, entries: [] };
      }
      const lNameLen = view.getUint16(localOffset + 26, true);
      const lExtraLen = view.getUint16(localOffset + 28, true);
      const dataStart = localOffset + 30 + lNameLen + lExtraLen;
      const dataEnd = dataStart + compSize;
      if (dataEnd > bytes.length) {
        return { ok: false, error: 'ZIP 엔트리 데이터 범위 오류: ' + name, entries: [] };
      }
      const data = bytes.subarray(dataStart, dataEnd);
      const actualCrc = zipCrc32(data);
      if (method === 0 && actualCrc !== expectedCrc) {
        return { ok: false, error: 'ZIP CRC32 무결성 오류: ' + name, entries: [] };
      }
      entries.push({
        name,
        method,
        size: uncompSize,
        crc32: expectedCrc,
        data,
        text: () => decodeUtf8(data)
      });
    }

    return { ok: true, entryCount: entries.length, entries };
  }

  function sanitizeBundleSlug(rawTitle, fallback = '도식') {
    const stripped = String(rawTitle || '').replaceAll('[확인필요]', '');
    const cleaned = stripped
      .replace(/[<>:"/\\|?*\x00-\x1f]/g, ' ')
      .replace(/\s+/g, '_')
      .replace(/_+/g, '_')
      .replace(/^_+|_+$/g, '')
      .slice(0, 42) || fallback;
    if (typeof Core.hasPrivate === 'function' && Core.hasPrivate(cleaned)) return fallback;
    return cleaned;
  }

  function buildWorkspaceDeliveryZip(project, options = {}) {
    if (!project || !Array.isArray(project.boards) || !project.boards.length) {
      return { ok: false, blocked: false, reason: '내보낼 보드가 없습니다.', bytes: null, files: [] };
    }
    const screeningMode = options.screeningMode === 'working' ? 'working' : 'strict';
    const svgProfile = ['used-weights', 'hwpx-lite', 'full-embed'].includes(options.svgProfile)
      ? options.svgProfile
      : (project.masterTokens?.svgProfile || 'hwpx-lite');
    const embedIR = options.embedIR !== false;
    const grayscale = Boolean(options.grayscale);
    const includeManifest = options.includeManifest !== false;
    const pngMap = options.pngMap instanceof Map ? options.pngMap : null;

    const scr = Core.screenProject(project, { mode: screeningMode });
    if (!scr.ok) {
      return {
        ok: false,
        blocked: true,
        reason: '개인정보 형식 후보(' + scr.errors.length + '건)가 검출되어 일괄 납품 ZIP 생성을 차단했습니다.',
        bytes: null,
        files: [],
        findings: scr.errors
      };
    }

    const zipEntries = [];
    const manifestBoards = [];
    const usedNames = new Set();
    const uniqueName = name => {
      if (!usedNames.has(name)) { usedNames.add(name); return name; }
      const dot = name.lastIndexOf('.');
      const stem = dot > 0 ? name.slice(0, dot) : name;
      const ext = dot > 0 ? name.slice(dot) : '';
      let n = 2;
      while (usedNames.has(stem + '_' + n + ext)) n++;
      const out = stem + '_' + n + ext;
      usedNames.add(out);
      return out;
    };

    const now = options.date instanceof Date ? options.date : new Date();
    for (let i = 0; i < project.boards.length; i++) {
      const b = project.boards[i];
      const seq = String(i + 1).padStart(2, '0');
      const slug = sanitizeBundleSlug(b.title, '도식_' + seq);
      const base = '그림' + seq + '_' + slug;
      let svgText;
      try {
        svgText = Core.serializeSVGForExport(b, null, { svgProfile, embedIR, grayscale, screeningMode });
      } catch (err) {
        return {
          ok: false,
          blocked: false,
          reason: '그림' + seq + ' (' + (b.title || b.id) + ') 출력 실패: ' + (err?.message || '오류'),
          bytes: null,
          files: []
        };
      }
      const svgName = uniqueName(base + '.svg');
      zipEntries.push({ name: svgName, data: svgText, date: now });

      let pngName = null;
      if (pngMap && pngMap.has(b.id)) {
        const pngBytes = toUint8Array(pngMap.get(b.id));
        if (pngBytes.length > 0) {
          pngName = uniqueName(base + '.png');
          zipEntries.push({ name: pngName, data: pngBytes, date: now });
        }
      }

      const metrics = typeof Core.analyzePrintMetrics === 'function' ? Core.analyzePrintMetrics(b) : null;
      manifestBoards.push({
        seq,
        id: b.id,
        title: b.title,
        kind: b.kind,
        widthMm: b.mm,
        heightMm: metrics ? Math.round(metrics.heightMm * 10) / 10 : null,
        palette: b.palette,
        face: b.face,
        cornerStyle: typeof Core.resolveBoardCornerStyle === 'function' ? Core.resolveBoardCornerStyle(b) : (b.cornerStyle || 'balanced'),
        svgFile: svgName,
        pngFile: pngName,
        irEmbedded: svgText.includes('data-diff-plate-ir="v1"')
      });
    }

    if (includeManifest) {
      const manifest = {
        format: 'diff-plate-delivery-bundle',
        version: 1,
        projectName: sanitizeBundleSlug(project.name, 'diff-plate'),
        boardCount: manifestBoards.length,
        svgProfile,
        embedIR,
        grayscale,
        masterTokens: project.masterTokens || null,
        boards: manifestBoards
      };
      zipEntries.push({
        name: 'manifest.json',
        data: JSON.stringify(manifest, null, 2),
        date: now
      });
    }

    const built = buildZipBytes(zipEntries);
    const projSlug = sanitizeBundleSlug(project.name, 'diff-plate');
    const filename = projSlug + '_납품번들_' + project.boards.length + '종.zip';
    return {
      ok: true,
      blocked: false,
      reason: '',
      bytes: built.bytes,
      totalBytes: built.totalBytes,
      fileCount: built.fileCount,
      filename,
      files: built.entries
    };
  }

  Object.assign(Core, {
    buildZipBytes,
    parseZipEntries,
    sanitizeBundleSlug,
    buildWorkspaceDeliveryZip
  });
})(typeof globalThis !== 'undefined' ? globalThis : window);
