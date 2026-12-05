/* GIFTUM — каркас приложения: шапка с переключателем единицы цен, hash-роутер
   с поддержкой Telegram BackButton, нижняя навигация из 5 разделов:
   Кейсы · Рынок · Коллекция · Избранное · Профиль.
   Подстраницы (кейс, подарок) — собственные маршруты #/case/{id}, #/gift/{slug}. */
(function (G) {
  'use strict';
  var ui = G.ui, esc = G.ui.esc;

  var TABS = [
    { id: 'cases',      route: 'cases',      label: 'Кейсы',     icon: 'box' },
    { id: 'home',       route: '',           label: 'Рынок',     icon: 'home' },
    { id: 'collection', route: 'collection', label: 'Коллекция', icon: 'flag' },
    { id: 'favorites',  route: 'favorites',  label: 'Избранное', icon: 'star' },
    { id: 'profile',    route: 'profile',    label: 'Профиль',   icon: 'user' }
  ];

  /* маршрут -> { страница, подсветка таба, подстраница (BackButton) } */
  var ROUTES = {
    '':          { page: 'home',       tab: 'home' },
    'cases':     { page: 'cases',      tab: 'cases' },
    'case':      { page: 'casedetail', tab: 'cases', arg: true, sub: true },
    'gift':      { page: 'giftdetail', tab: 'home',  arg: true, sub: true },
    'collection':{ page: 'collection', tab: 'collection' },
    'favorites': { page: 'favorites',  tab: 'favorites' },
    'profile':   { page: 'profile',    tab: 'profile' }
  };

  var currencyUnits = [];
  var current = 'gram';
  var active = null;       // {name, arg, key}
  var backOff = null;

  function boot() {
    G.tg.init();
    var s = G.store.settings();
    current = s.currency || 'gram';
    if (!s.animations) document.body.classList.add('no-anim');

    var header = ui.el('header', 'app-header');
    var brand = ui.el('button', 'brand',
      '<span class="mark">' + G.icons('sparkle') + '</span>GIFT<em>UM</em>');
    brand.setAttribute('aria-label', 'Рынок GIFTUM');
    brand.addEventListener('click', function () { G.tg.haptic('selection'); go(''); });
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
      b.addEventListener('click', function () { G.tg.haptic('selection'); go(t.route); });
      tabbar.appendChild(b);
    });
    document.body.appendChild(tabbar);

    curBtn.addEventListener('click', function () { showCurrencyMenu(cur); });

    loadCurrency(function () {
      window.addEventListener('hashchange', render);
      render();
    });
  }

  function loadCurrency(cb) {
    G.api.currency().then(function (d) {
      currencyUnits = (d.units || []).filter(function (u) { return u.available; });
      var def = d.default || 'gram';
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
      go(parseHash().name + (parseHash().arg ? '/' + parseHash().arg : ''), true);
    });
  }

  function parseHash() {
    var h = (location.hash || '').replace(/^#\/?/, '');
    var parts = h.split('/');
    return { name: parts[0] || '', arg: parts[1] ? decodeURIComponent(parts[1]) : '' };
  }

  function go(path, force) {
    var target = '#/' + (path || '');
    if (location.hash === target) {
      if (force) render();
      return;
    }
    location.hash = target;
  }

  function setBack(isSub) {
    if (backOff) { backOff(); backOff = null; }
    if (isSub) backOff = G.tg.backShow(function () { history.back(); });
  }

  function render() {
    var r = parseHash();
    var route = ROUTES[r.name] || ROUTES[''];
    var key = r.name + '|' + (route.arg ? r.arg : '');
    if (active && active.key === key && active.name === r.name) {
      if (active.tab === route.tab) return;  // тот же маршрут — не перерисовываем
    }

    if (active && G.pages[active.pageKey] && G.pages[active.pageKey].destroy) {
      try { G.pages[active.pageKey].destroy(); } catch (e) {}
    }
    active = { name: r.name, arg: r.arg, key: key, tab: route.tab, pageKey: route.page };

    document.querySelectorAll('.tabbar .tab').forEach(function (b) {
      b.classList.toggle('on', b.dataset.tab === route.tab);
    });
    setBack(route.sub);

    var root = document.getElementById('page-root');
    root.innerHTML = '';
    var pg = ui.el('div', 'page enter');
    root.appendChild(pg);
    var page = G.pages[route.page];
    try {
      if (route.arg) page.render(pg, r.arg); else page.render(pg);
    } catch (e) {
      pg.innerHTML = '';
      pg.appendChild(ui.emptyState('warn', 'Ошибка раздела', String(e && e.message || e)));
    }
    window.scrollTo(0, 0);
  }

  document.addEventListener('DOMContentLoaded', boot);

  G.app = {
    go: go,
    showCurrencyMenu: showCurrencyMenu,
    currency: function () { return current; }
  };
})(window.GIFTUM = window.GIFTUM || {});
