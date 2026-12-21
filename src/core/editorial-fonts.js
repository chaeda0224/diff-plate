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
    snapEditorialWeight, editorialFontFamily, editorialFontCSS, loadEditorialFonts
  });
})(typeof globalThis !== 'undefined' ? globalThis : window);
