(function (root) {
  'use strict';
  const Core = root.DiffPlateCore;
  const family = 'diff.plate Freesentation';
  const availableWeights = [400, 500, 600, 700, 800];
  const localNames = {
    400: 'Freesentation 4 Regular',
    500: 'Freesentation 5 Medium',
    600: 'Freesentation 6 SemiBold',
    700: 'Freesentation 7 Bold',
    800: 'Freesentation 8 ExtraBold'
  };
  let sources = {};
  const loading = new Map();
  const customFonts = new Map(); // family -> { family, base64, format, mime, weight, filename }

  function installCustomFont(spec) {
    if (!spec || typeof spec.family !== 'string' || !spec.family.trim() || typeof spec.base64 !== 'string' || !spec.base64) return false;
    const fam = spec.family.trim();
    const fmt = spec.format === 'truetype' || spec.format === 'ttf' ? 'truetype' : 'woff2';
    const mime = fmt === 'truetype' ? 'font/ttf' : 'font/woff2';
    const entry = {
      family: fam,
      base64: spec.base64,
      format: fmt,
      mime,
      weight: String(spec.weight || '400 800'),
      filename: String(spec.filename || fam + '.' + (fmt === 'truetype' ? 'ttf' : 'woff2'))
    };
    customFonts.set(fam, entry);
    if (root.document?.fonts && typeof root.FontFace === 'function') {
      try {
        const ff = new root.FontFace(fam, 'url(data:' + mime + ';base64,' + entry.base64 + ')', {
          style: 'normal', weight: entry.weight
        });
        root.document.fonts.add(ff);
        ff.load().catch(() => {});
      } catch (_) {}
    }
    return true;
  }

  function getCustomFonts() {
    return Array.from(customFonts.values()).map(({ family: fam, format, filename, weight }) => ({
      family: fam, format, filename, weight
    }));
  }

  function clearCustomFont(fam) {
    return customFonts.delete(fam);
  }

  function customFontCSS() {
    if (!customFonts.size) return '';
    const rule = String.fromCharCode(64) + 'font-face';
    return Array.from(customFonts.values()).map(entry =>
      rule + '{font-family:"' + entry.family + '";font-style:normal;font-weight:' + entry.weight +
      ';src:url(data:' + entry.mime + ';base64,' + entry.base64 + ') format("' + entry.format + '");}'
    ).join('');
  }

  function snapEditorialWeight(weight) {
    const value = Number(weight) || 400;
    if (value >= 775) return 800;
    if (value >= 650) return 700;
    if (value >= 550) return 600;
    if (value >= 450) return 500;
    return 400;
  }

  function editorialFontFamily(weight) {
    const snapped = snapEditorialWeight(weight);
    return '"' + family + '", "' + (localNames[snapped] || localNames[400]) +
      '", Freesentation, "Apple SD Gothic Neo", "Malgun Gothic", sans-serif';
  }

  function editorialFontCSS(weights) {
    const rule = String.fromCharCode(64) + 'font-face';
    const normalized = [...new Set(weights.map(snapEditorialWeight))];
    return normalized.filter(weight => Object.hasOwn(sources, weight)).map(weight =>
      rule + '{font-family:"' + family + '";font-style:normal;font-weight:' + weight +
      ';src:url(data:font/woff2;base64,' + sources[weight] + ') format("woff2");}').join('');
  }

  function loadEditorialFonts(weights = availableWeights) {
    if (!root.document?.fonts || typeof root.FontFace !== 'function') return Promise.resolve([]);
    const normalized = [...new Set(weights.map(snapEditorialWeight))];
    return Promise.all(normalized.filter(weight => Object.hasOwn(sources, weight)).map(weight => {
      if (!loading.has(weight)) {
        const font = new root.FontFace(family, 'url(data:font/woff2;base64,' + sources[weight] + ')', {
          weight: String(weight), style: 'normal'
        });
        root.document.fonts.add(font);
        loading.set(weight, font.load());
      }
      return loading.get(weight);
    }));
  }

  Object.assign(Core, {
    installEditorialFonts(files) { sources = files; },
    snapEditorialWeight, editorialFontFamily, editorialFontCSS, loadEditorialFonts,
    installCustomFont, getCustomFonts, clearCustomFont, customFontCSS
  });
})(typeof globalThis !== 'undefined' ? globalThis : window);
