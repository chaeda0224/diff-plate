(function (root) {
  'use strict';
  const Core = (root.DiffPlateCore = root.DiffPlateCore || {});

  function installIconCatalog(catalog, notices) {
    const packs = Object.freeze(catalog.packs.map(pack => Object.freeze(pack)));
    const icons = Object.freeze(Object.fromEntries(Object.entries(catalog.icons).map(([key, icon]) =>
      [key, Object.freeze({ ...icon, tags: Object.freeze(icon.tags) })])));

    function iconMarkup(key, x, y, size, color = 'currentColor') {
      if (!Object.hasOwn(icons, key) || ![x, y, size].every(Number.isFinite) || size <= 0) return '';
      const icon = icons[key];
      const ink = /^#[a-f\d]{3,8}$/i.test(color) ? color : 'currentColor';
      return `<svg x="${x}" y="${y}" width="${size}" height="${size}" viewBox="0 0 ${icon.width} ${icon.height}" color="${ink}" fill="none" aria-hidden="true" focusable="false">${icon.body}</svg>`;
    }
    Object.assign(Core, { ICON_PACKS: packs, ICONS: icons, iconNotices: notices, iconMarkup });
  }

  Core.installIconCatalog = installIconCatalog;
})(typeof globalThis !== 'undefined' ? globalThis : window);
