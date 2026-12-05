/* GIFTUM — единая система SVG-иконок. 24px-сетка, stroke 1.7,
   currentColor: активное состояние задаётся цветом родителя (.on/.tab.on). */
(function (G) {
  'use strict';

  var P = {
    home: '<path d="M4 11.5 12 4.5l8 7"/><path d="M6.5 10.5V19a1 1 0 0 0 1 1H10v-5h4v5h2.5a1 1 0 0 0 1-1v-8.5"/>',
    gift: '<rect x="4" y="9" width="16" height="11" rx="2"/><path d="M4 13h16M12 9v11"/><path d="M12 9c-2.5 0-4.5-1-4.5-2.5S8.6 4 9.8 4C11.5 4 12 6.2 12 9c0-2.8.5-5 2.2-5 1.2 0 2.3 1 2.3 2.5S14.5 9 12 9Z"/>',
    star: '<path d="m12 4 2.4 4.9 5.4.8-3.9 3.8.9 5.4-4.8-2.5-4.8 2.5.9-5.4L4.2 9.7l5.4-.8Z"/>',
    user: '<circle cx="12" cy="8.2" r="3.4"/><path d="M5 20c.8-3.6 3.6-5.4 7-5.4s6.2 1.8 7 5.4"/>',
    search: '<circle cx="11" cy="11" r="6"/><path d="m19.5 19.5-3.8-3.8"/>',
    chevron: '<path d="m7 10 5 5 5-5"/>',
    close: '<path d="M6 6l12 12M18 6 6 18"/>',
    external: '<path d="M9 5H6a2 2 0 0 0-2 2v11a2 2 0 0 0 2 2h11a2 2 0 0 0 2-2v-3"/><path d="M13 4h7v7"/><path d="M20 4 11 13"/>',
    clock: '<circle cx="12" cy="12" r="7.5"/><path d="M12 8v4.2l2.8 1.7"/>',
    trendUp: '<path d="M4 16.5 9.5 11l3 3L20 6.5"/><path d="M15 6.5h5v5"/>',
    trendDown: '<path d="M4 7.5 9.5 13l3-3L20 17.5"/><path d="M15 17.5h5v-5"/>',
    info: '<circle cx="12" cy="12" r="7.5"/><path d="M12 11v5"/><path d="M12 8.2v.3"/>',
    warn: '<path d="M12 4.5 21 19.5H3Z"/><path d="M12 10v4"/><path d="M12 16.8v.3"/>',
    check: '<path d="m5 12.5 4.5 4.5L19 7.5"/>',
    settings: '<path d="M5 8h9M18 8h1M5 16h1M10 16h9"/><circle cx="16" cy="8" r="2.2"/><circle cx="8" cy="16" r="2.2"/>',
    refresh: '<path d="M19.5 12a7.5 7.5 0 1 1-2.2-5.3"/><path d="M19.5 3.5v3.6h-3.6"/>',
    verified: '<path d="m12 3.5 2 2.1 2.9-.4.5 2.9 2.6 1.4-1.2 2.5 1.2 2.5-2.6 1.4-.5 2.9-2.9-.4-2 2.1-2-2.1-2.9.4-.5-2.9L4 14.5l1.2-2.5L4 9.5l2.6-1.4.5-2.9 2.9.4Z"/><path d="m9.2 12.2 2 2 3.6-3.9"/>',
    history: '<path d="M4.5 12a7.5 7.5 0 1 1 2.2 5.3"/><path d="M4.5 20.5v-3.6h3.6"/><path d="M12 8.5V12l2.5 1.6"/>',
    imgOff: '<rect x="4" y="5" width="16" height="14" rx="2"/><path d="M4 15.5 8.5 11l3 3 2.5-2.5L19 16"/><circle cx="9.3" cy="8.7" r="1.1"/><path d="M4 4l16 16" stroke-width="1.2"/>',
    layers: '<path d="m12 4 8 4.2-8 4.2-8-4.2Z"/><path d="m5.5 12.5-1.5.8 8 4.2 8-4.2-1.5-.8"/>',
    sparkle: '<path d="M12 4c.6 3.8 2.2 5.4 6 6-3.8.6-5.4 2.2-6 6-.6-3.8-2.2-5.4-6-6 3.8-.6 5.4-2.2 6-6Z"/><path d="M18.5 14.5c.3 1.7 1 2.4 2.5 2.5-1.5.1-2.2.8-2.5 2.5-.3-1.7-1-2.4-2.5-2.5 1.5-.1 2.2-.8 2.5-2.5Z"/>',
    arrowUp: '<path d="M12 19V5"/><path d="m6 11 6-6 6 6"/>',
    trash: '<path d="M5.5 7h13"/><path d="M9 7V5.5a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1V7"/><path d="M7 7l.8 11a1.5 1.5 0 0 0 1.5 1.4h5.4A1.5 1.5 0 0 0 16.2 18L17 7"/>',
    box: '<path d="M4.5 7.5 12 4l7.5 3.5v9L12 20l-7.5-3.5Z"/><path d="M4.5 7.5 12 11l7.5-3.5M12 11v9"/>',
    target: '<circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="4.2"/><circle cx="12" cy="12" r="1" fill="currentColor" stroke="none"/><path d="M12 2.5v3M12 18.5v3M2.5 12h3M18.5 12h3"/>',
    flame: '<path d="M12 4c1 3-0.5 4.5-2 6.2C8.5 11.8 7.5 13.4 7.5 15a4.5 4.5 0 0 0 9 0c0-1.2-.4-2.3-1-3.2-.7 1-1.5 1.5-2.2 1.5.8-2.2.4-4.6-1.3-6.6A10 10 0 0 0 12 4Z"/>',
    bolt: '<path d="M13 3 5.5 13.5H11L10 21l7.5-10.5H12L13 3Z"/>',
    sell: '<path d="M4 8h9.5a3 3 0 0 1 0 6H8"/><path d="m10.5 11.5-2.7 2.7L10.5 16.9"/><path d="M14 18.5h6"/>',
    plus: '<path d="M12 5v14M5 12h14"/>'
  };

  G.icons = function (name, cls) {
    var d = P[name] || P.info;
    return '<svg class="ic' + (cls ? ' ' + cls : '') + '" viewBox="0 0 24 24" fill="none" ' +
      'stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" ' +
      'aria-hidden="true">' + d + '</svg>';
  };
})(window.GIFTUM = window.GIFTUM || {});
