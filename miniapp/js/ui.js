/* GIFTUM — UI-компоненты: шиты, дропдаун, тосты, скелетоны, empty-states,
   форматтеры цен/дельт/времени, редкости, текстовая бренд-маркировка единиц. */
(function (G) {
  'use strict';

  function el(tag, cls, html) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (html !== undefined) n.innerHTML = html;
    return n;
  }
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c];
    });
  }

  /* ---------- форматтеры ---------- */
  function fmtNum(v, digits) {
    if (v == null || isNaN(v)) return '—';
    var neg = v < 0, av = Math.abs(v);
    var s;
    if (av >= 1000000) s = (av / 1000000).toFixed(2).replace('.', ',') + 'M';
    else if (av >= 10000) s = Math.round(av).toLocaleString('ru-RU');
    else s = av.toLocaleString('ru-RU', { minimumFractionDigits: digits === undefined ? 2 : digits, maximumFractionDigits: digits === undefined ? 2 : digits });
    return (neg ? '−' : '') + s;
  }
  function fmtPrice(v) {
    if (v == null || isNaN(v)) return '—';
    return fmtNum(v, v < 100 ? 2 : 0);
  }
  function fmtDelta(v) {
    if (v == null || isNaN(v)) return { text: '—', cls: '' };
    var pct = v * 100;
    return { text: (pct >= 0 ? '+' : '−') + Math.abs(pct).toFixed(2).replace('.', ',') + '%', cls: pct >= 0 ? 'up' : 'dn' };
  }
  function timeAgo(iso) {
    if (!iso) return '—';
    var d = typeof iso === 'number' ? iso : Date.parse(iso);
    if (isNaN(d)) return '—';
    var s = Math.max(0, (Date.now() - d) / 1000);
    if (s < 60) return 'только что';
    if (s < 3600) return Math.floor(s / 60) + ' мин назад';
    if (s < 86400) return Math.floor(s / 3600) + ' ч ' + Math.floor((s % 3600) / 60) + ' мин назад';
    return Math.floor(s / 86400) + ' дн назад';
  }
  function timeShort(iso) {
    var d = new Date(iso);
    if (isNaN(d)) return '';
    return d.toLocaleDateString('ru-RU', { day: 'numeric', month: 'short' }) + ' ' +
      d.toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' });
  }

  /* ---------- редкости (данные из восстановленных пулов) ---------- */
  var RAR = {
    common:    { label: 'Обычный',    cls: 'r-common' },
    rare:      { label: 'Редкий',     cls: 'r-rare' },
    epic:      { label: 'Эпический',  cls: 'r-epic' },
    legendary: { label: 'Легендарный', cls: 'r-legendary' },
    mythic:    { label: 'Мифический', cls: 'r-mythic' }
  };
  function rarityChip(r) {
    var m = RAR[r] || RAR.common;
    return '<span class="rar ' + m.cls + '">' + esc(m.label) + '</span>';
  }

  /* ---------- единица цен (текстовая бренд-маркировка) ---------- */
  function unitMark(kind) {
    var cur = (G.store && G.store.settings().currency) || 'gram';
    return G.brand(kind || cur);
  }
  /* «12,5» + марка единицы — единая подача цены во всех разделах */
  function priceHTML(v, digits) {
    return '<b class="mono">' + fmtPrice(v) + '</b>' + unitMark();
  }

  /* ---------- тост ---------- */
  var toastTimer = null;
  function toast(msg, isErr) {
    var t = document.getElementById('giftum-toast');
    if (!t) { t = el('div', 'toast'); t.id = 'giftum-toast'; document.body.appendChild(t); }
    t.textContent = msg;
    t.classList.toggle('err', !!isErr);
    requestAnimationFrame(function () { t.classList.add('show'); });
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { t.classList.remove('show'); }, 2600);
  }

  /* ---------- bottom sheet ---------- */
  var closeBack = null;
  function sheet(build) {
    var backdrop = el('div', 'sheet-backdrop');
    var box = el('div', 'sheet');
    box.innerHTML = '<div class="grabber"></div>';
    var head = el('div', 'sheet-head');
    var close = el('button', 'sheet-close', G.icons('close'));
    head.appendChild(close);
    box.appendChild(head);
    document.body.appendChild(backdrop);
    document.body.appendChild(box);
    document.documentElement.style.overflow = 'hidden';

    function closeSheet() {
      document.documentElement.style.overflow = '';
      backdrop.remove(); box.remove();
      if (closeBack) { closeBack(); closeBack = null; }
      document.removeEventListener('keydown', onKey);
    }
    function onKey(e) { if (e.key === 'Escape') closeSheet(); }
    closeBack = G.tg.backShow(closeSheet);
    backdrop.addEventListener('click', closeSheet);
    close.addEventListener('click', function () { G.tg.haptic('impact'); closeSheet(); });
    document.addEventListener('keydown', onKey);
    build(head, box, closeSheet);
    return closeSheet;
  }

  /* ---------- currency dropdown ---------- */
  function currencyMenu(anchor, units, current, onPick) {
    var menu = anchor.querySelector('.cur-menu');
    if (menu) { menu.remove(); anchor.querySelector('.cur-btn').classList.remove('open'); return; }
    anchor.querySelector('.cur-btn').classList.add('open');
    menu = el('div', 'cur-menu');
    units.forEach(function (u) {
      var b = el('button', 'cur-item' + (u.id === current ? ' sel' : '') + (u.available ? '' : ' off'),
        '<span class="sym">' + esc(u.symbol.slice(0, 3)) + '</span>' +
        '<span class="nm">' + esc(u.symbol) + '<small>' + esc(u.available ? (u.id === current ? 'текущая единица' : 'доступна') : 'нет данных источника') + '</small></span>' +
        '<span class="ck">' + G.icons('check') + '</span>');
      if (u.available) {
        b.addEventListener('click', function () {
          G.tg.haptic('selection');
          menu.remove(); anchor.querySelector('.cur-btn').classList.remove('open');
          onPick(u);
        });
      } else {
        b.addEventListener('click', function () {
          G.ui.toast(u.note || 'Источник не предоставляет эту единицу', true);
        });
      }
      menu.appendChild(b);
    });
    menu.appendChild(el('div', 'cur-note',
      'Единица отображения. Цены приходят из Portals в нативной валюте сети (GRAM, ранее TON). Конверсии без реального курса не выполняются.'));
    anchor.appendChild(menu);
    setTimeout(function () {
      var closer = function (e) {
        if (!anchor.contains(e.target)) {
          if (menu.parentNode) menu.remove();
          var b = anchor.querySelector('.cur-btn'); if (b) b.classList.remove('open');
          document.removeEventListener('click', closer);
        }
      };
      document.addEventListener('click', closer);
    }, 0);
  }

  /* ---------- скелетоны / пустые состояния ---------- */
  function skeletonGrid(n) {
    var w = el('div', 'gift-grid');
    for (var i = 0; i < (n || 6); i++) w.appendChild(el('div', 'skeleton sk-card'));
    return w;
  }
  function skeletonRows(n) {
    var w = el('div');
    for (var i = 0; i < (n || 4); i++) w.appendChild(el('div', 'skeleton sk-row'));
    return w;
  }
  function emptyState(icon, title, text, action) {
    var e = el('div', 'empty', '<div class="ic">' + G.icons(icon) + '</div><b>' + esc(title) + '</b>' + esc(text));
    if (action) {
      var b = el('button', 'btn ghost accent', esc(action.label));
      b.style.marginTop = '12px';
      b.addEventListener('click', action.onClick);
      e.appendChild(b);
    }
    return e;
  }

  /* ---------- строка синхронизации ---------- */
  function syncBar(summary) {
    var sync = summary && summary.sync ? summary.sync : null;
    var stale = !sync || sync.stale;
    var cls = 'sync-bar' + (stale ? ' warn' : '');
    var label = sync && sync.last_sync_at
      ? 'Цены обновлены ' + timeAgo(sync.last_sync_at)
      : 'Синхронизация выполняется…';
    var b = el('div', cls,
      '<span class="dot"></span><span>' + esc(label) + '</span>' +
      '<span class="right">каждые 60 мин</span>');
    b.title = 'Сервер синхронизирует floor-цены каждые 60 минут';
    return b;
  }

  G.ui = {
    el: el, esc: esc,
    fmtNum: fmtNum, fmtPrice: fmtPrice, fmtDelta: fmtDelta,
    timeAgo: timeAgo, timeShort: timeShort,
    rarityChip: rarityChip, RAR: RAR,
    unitMark: unitMark, priceHTML: priceHTML,
    toast: toast, sheet: sheet, currencyMenu: currencyMenu,
    skeletonGrid: skeletonGrid, skeletonRows: skeletonRows,
    emptyState: emptyState, syncBar: syncBar
  };
})(window.GIFTUM = window.GIFTUM || {});
