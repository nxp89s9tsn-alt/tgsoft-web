/* GIFTUM — каркас приложения: шапка с переключателем валют, навигация из
   5 разделов (восстановленный игровой слой: Кейсы/Апгрейд/Контракты/Задания/
   Профиль), роутер с отменой запросов при переключении вкладок. Разделы
   «Рынок», «Подарки», «Избранное» сохранены и доступны из профиля и логотипа. */
(function (G) {
  'use strict';
  var ui = G.ui, esc = G.ui.esc;

  var TABS = [
    { id: 'cases', label: 'Кейсы', icon: 'box' },
    { id: 'upgrade', label: 'Апгрейд', icon: 'target' },
    { id: 'contracts', label: 'Контракты', icon: 'layers' },
    { id: 'tasks', label: 'Задания', icon: 'check' },
    { id: 'profile', label: 'Профиль', icon: 'user' }
  ];

  var currencyUnits = [];
  var current = 'gram';
  var activeTab = null;

  function boot() {
    G.tg.init();
    var s = G.store.settings();
    current = s.currency || 'gram';
    if (!s.animations) document.body.classList.add('no-anim');

    var header = ui.el('header', 'app-header');
    var brand = ui.el('button', 'brand',
      '<span class="mark">' + G.icons('sparkle') + '</span>GIFT<em>UM</em>');
    brand.setAttribute('aria-label', 'Рынок GIFTUM');
    brand.addEventListener('click', function () { G.tg.haptic('selection'); go('home'); });
    header.appendChild(brand);
    var cur = ui.el('div', 'cur');
    var curBtn = ui.el('button', 'cur-btn',
      '<span id="cur-sym">' + esc(current.toUpperCase()) + '</span>' +
      '<svg class="chev" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" ' +
      'stroke-linecap="round" stroke-linejoin="round"><path d="m7 10 5 5 5-5"/></svg>');
    cur.appendChild(curBtn);
    header.appendChild(cur);
    document.body.insertBefore(header, document.body.firstChild);

    var tabbar = ui.el('nav', 'tabbar');
    TABS.forEach(function (t) {
      var b = ui.el('button', 'tab', G.icons(t.icon) + '<span>' + t.label + '</span>');
      b.dataset.tab = t.id;
      b.addEventListener('click', function () { G.tg.haptic('selection'); go(t.id); });
      tabbar.appendChild(b);
    });
    document.body.appendChild(tabbar);

    var main = ui.el('main');
    main.id = 'page-root';
    document.body.insertBefore(main, tabbar);

    curBtn.addEventListener('click', function () { showCurrencyMenu(cur); });

    G.store.onChange(function () { /* хук для будущих синхронизаций UI */ });

    loadCurrency(function () {
      go('cases');   // игровой слой — главный раздел продукта
    });
  }

  function loadCurrency(cb) {
    G.api.currency().then(function (d) {
      currencyUnits = (d.units || []).filter(function (u) { return u.available; });
      var def = d.default || 'gram';
      // если сохранённая единица недоступна — откат на доступную по умолчанию
      if (!currencyUnits.some(function (u) { return u.id === current; })) current = def;
      setCurSym();
      if (cb) cb();
    }).catch(function () {
      // API недоступен: оставляем нативную единицу — конверсии не выдумываем
      currencyUnits = [{ id: 'gram', symbol: 'GRAM', available: true,
        note: 'Нативная валюта сети TON (ранее TON). Цены Portals.' }];
      setCurSym();
      if (cb) cb();
    });
  }

  function setCurSym() {
    var sym = document.getElementById('cur-sym');
    if (sym) sym.textContent = current.toUpperCase();
  }

  function showCurrencyMenu(anchor) {
    ui.currencyMenu(anchor, currencyUnits, current, function (u) {
      if (u.id === current) return;
      current = u.id;
      G.store.setSetting('currency', current);
      G.store.log('currency', '', '', u.symbol);
      setCurSym();
      ui.toast('Единица цен: ' + u.symbol);
      if (activeTab) go(activeTab, true);
    });
  }

  function go(tabId, silent) {
    if (activeTab === tabId && !silent) return;
    var page = G.pages[tabId];
    if (!page) return;
    if (activeTab && G.pages[activeTab] && G.pages[activeTab].destroy) G.pages[activeTab].destroy();
    activeTab = tabId;
    document.querySelectorAll('.tabbar .tab').forEach(function (b) {
      b.classList.toggle('on', b.dataset.tab === tabId);
    });
    var root = document.getElementById('page-root');
    root.innerHTML = '';
    var pg = ui.el('div', 'page');
    root.appendChild(pg);
    try { page.render(pg); } catch (e) {
      pg.appendChild(ui.emptyState('warn', 'Ошибка раздела', String(e && e.message || e)));
    }
    window.scrollTo(0, 0);
  }

  document.addEventListener('DOMContentLoaded', boot);

  G.app = { go: go, showCurrencyMenu: showCurrencyMenu };
})(window.GIFTUM = window.GIFTUM || {});
