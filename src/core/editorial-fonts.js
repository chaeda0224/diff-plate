(function (root) {
  'use strict';
  const Core = root.DiffPlateCore;
  const family = 'diff.plate Freesentation';
  const localNames = {
    400: 'Freesentation 4 Regular',
    500: 'Freesentation 5 Medium',
    600: 'Freesentation 6 SemiBold',
    700: 'Freesentation 7 Bold',
    800: 'Freesentation 8 ExtraBold'
  };
  let sources = {};
  const loading = new Map();

  function editorialFontFamily(weight) {
    return '"' + family + '", "' + (localNames[weight] || localNames[400]) +
      '", Freesentation, "Apple SD Gothic Neo", "Malgun Gothic", sans-serif';
  }

  function editorialFontCSS(weights) {
    const rule = String.fromCharCode(64) + 'font-face';
    return [...new Set(weights)].filter(weight => Object.hasOwn(sources, weight)).map(weight =>
      rule + '{font-family:"' + family + '";font-style:normal;font-weight:' + weight +
      ';src:url(data:font/woff2;base64,' + sources[weight] + ') format("woff2");}').join('');
  }

  function loadEditorialFonts(weights = Object.keys(localNames).map(Number)) {
    if (!root.document?.fonts || typeof root.FontFace !== 'function') return Promise.resolve([]);
    return Promise.all([...new Set(weights)].filter(weight => Object.hasOwn(sources, weight)).map(weight => {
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
    editorialFontFamily, editorialFontCSS, loadEditorialFonts
  });
})(typeof globalThis !== 'undefined' ? globalThis : window);
