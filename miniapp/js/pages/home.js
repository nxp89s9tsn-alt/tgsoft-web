/* GIFTUM — «Рынок»: пульс рынка, движение цен 24ч, каталог коллекций.
   Композиция страницы: вертикальный поток данных — синхронизация →
   метрики → моверы → обложка + плотная сетка каталога.
   Только реальные данные /api/market/summary и /api/gifts. */
(function (G) {
  'use strict';
  var ui = G.ui, esc = G.ui.esc;
  var TAG = 'home';

  var state = { search: '', sort: 'floor_desc', page: 1,
                loading: false, done: false, io: null, debounce: null, featured: false };

  function render(root) {
    root.innerHTML = '';
    state.page = 1; state.done = false; state.search = ''; state.sort = 'floor_desc';
    state.featured = false;
    G.api.cancel(TAG);

    root.appendChild(ui.el('div', 'page-head',
      '<h1>Рынок</h1><p>Коллекционные подарки Telegram — живые данные Portals, ' +
      'floor синхронизируется каждые 60 минут.</p>'));

    var syncWrap = ui.el('div');
    syncWrap.appendChild(ui.el('div', 'skeleton sk-row'));
    root.appendChild(syncWrap);

    var metrics = ui.el('div', 'metrics');
    for (var i = 0; i < 4; i++) metrics.appendChild(ui.el('div', 'skeleton sk-metric'));
    root.appendChild(metrics);

    var movers = ui.el('div', 'section');
    root.appendChild(movers);

    /* --- каталог --- */
    var cat = ui.el('div', 'section');
    cat.appendChild(ui.el('div', 'sec-head',
      '<div class="sec-title">Каталог</div><span class="sec-count" id="cat-count"></span>'));
    var tools = ui.el('div', 'cat-tools');
    var search = ui.el('div', 'search',
      G.icons('search', 's-ic') + '<input type="search" placeholder="Поиск коллекции…" ' +
      'autocomplete="off" enterkeyhint="search">');
    var input = search.querySelector('input');
    input.addEventListener('input', function () {
      clearTimeout(state.debounce);
      state.debounce = setTimeout(function () {
        if (state.search === input.value.trim()) return;
        state.search = input.value.trim();
        state.page = 1; state.done = false; state.featured = false;
        grid.innerHTML = '';
        loadGrid();
      }, 250);
    });
    tools.appendChild(search);
    var seg = ui.el('div', 'seg');
    [['floor_desc', 'Floor ↓'], ['floor_asc', 'Floor ↑'], ['supply_desc', 'Тираж'], ['name_asc', 'Имя']]
      .forEach(function (p) {
        var b = ui.el('button', p[0] === state.sort ? 'on' : '', p[1]);
        b.addEventListener('click', function () {
          if (state.sort === p[0]) return;
          G.tg.haptic('selection');
          seg.querySelectorAll('button').forEach(function (x) { x.classList.remove('on'); });
          b.classList.add('on');
          state.sort = p[0]; state.page = 1; state.done = false; state.featured = false;
          grid.innerHTML = '';
          loadGrid();
        });
        seg.appendChild(b);
      });
    tools.appendChild(seg);
    cat.appendChild(tools);

    var grid = ui.el('div', 'gift-grid');
    cat.appendChild(grid);
    var sentinel = ui.el('div', 'sentinel');
    cat.appendChild(sentinel);
    var loader = ui.el('div', 'loader hidden', '<div class="spinner"></div>');
    cat.appendChild(loader);
    root.appendChild(cat);

    state.io = new IntersectionObserver(function (ents) {
      if (ents[0].isIntersecting) loadGrid();
    }, { rootMargin: '600px' });
    state.io.observe(sentinel);
    loadGrid();

    function loadGrid() {
      if (state.loading || state.done) return;
      state.loading = true;
      loader.classList.remove('hidden');
      G.api.gifts({ search: state.search, sort: state.sort, page: state.page, limit: 12 }, TAG)
        .then(function (d) {
          state.loading = false;
          loader.classList.add('hidden');
          if (d.stale && state.page === 1) {
            ui.toast('Показан последний сохранённый снапшот: источник обновляется', true);
          }
          document.getElementById('cat-count').textContent = d.total + ' коллекций';
          var startIdx = (state.page - 1) * 12;
          d.items.forEach(function (g, i) {
            /* обложка: первый лот топ-сортировки без поиска — крупная подача */
            if (state.page === 1 && i === 0 && !state.search && state.sort === 'floor_desc') {
              grid.appendChild(G.components.featureCard(g));
              return;
            }
            grid.appendChild(G.components.giftCard(g, startIdx + i));
          });
          state.pages = d.pages;
          if (state.page >= d.pages) {
            state.done = true;
            state.io.disconnect();
            if (!d.items.length) {
              grid.appendChild(ui.emptyState('search', 'Ничего не найдено',
                'По запросу «' + state.search + '» коллекций нет. Проверьте раскладку или попробуйте другое имя.'));
            }
          } else {
            state.page++;
          }
        })
        .catch(function (e) {
          state.loading = false;
          loader.classList.add('hidden');
          if (e && e.aborted) return;
          grid.appendChild(ui.emptyState('warn', 'Не удалось загрузить каталог',
            (e && e.message) || 'Сеть недоступна',
            { label: 'Повторить', onClick: function () { state.done = false; loadGrid(); } }));
        });
    }

    /* --- пульс рынка --- */
    G.api.marketSummary(TAG).then(function (s) {
      syncWrap.innerHTML = '';
      syncWrap.appendChild(ui.syncBar(s));
      metrics.innerHTML = '';
      [
        ['Капитализация', ui.fmtNum(s.market_cap)],
        ['Объём 24ч', ui.fmtNum(s.day_volume)],
        ['В листингах', ui.fmtNum(s.listed, 0)],
        ['Продажи 24ч', ui.fmtNum(s.sales_24h, 0)]
      ].forEach(function (m) {
        metrics.appendChild(ui.el('div', 'metric',
          '<div class="k">' + m[0] + '</div><div class="v mono">' + m[1] + '</div>' +
          '<div class="s">' + G.brand() + '</div>'));
      });
      movers.innerHTML = '';
      movers.appendChild(ui.el('div', 'sec-head',
        '<div class="sec-title">Движение цен · 24ч</div>'));
      if (!(s.movers_up || []).length && !(s.movers_down || []).length) {
        movers.appendChild(ui.emptyState('trendUp', 'Нет данных о движении',
          'Источник не вернул 24-часовые дельты. Блок появится после синхронизации.'));
        return;
      }
      var wrap = ui.el('div', 'movers');
      wrap.appendChild(moverCol('Растут', 'trendUp', 'up', s.movers_up));
      wrap.appendChild(moverCol('Падают', 'trendDown', 'down', s.movers_down));
      movers.appendChild(wrap);
    }).catch(function (e) {
      if (e && e.aborted) return;
      syncWrap.innerHTML = '';
      syncWrap.appendChild(ui.emptyState('warn', 'Сводка рынка недоступна',
        (e && e.message) || 'Источник не отвечает — будет использован последний снапшот.'));
      metrics.innerHTML = ''; movers.innerHTML = '';
    });

    function moverCol(title, icon, cls, list) {
      var col = ui.el('div', 'mv-col ' + cls,
        '<div class="col-h">' + G.icons(icon) + title + '</div>');
      (list || []).slice(0, 4).forEach(function (m) {
        var d = ui.fmtDelta(m.change_24h);
        var row = ui.el('button', 'mv-row');
        row.appendChild(thumb(m));
        row.appendChild(ui.el('div', null,
          '<div class="mv-name">' + esc(m.name) + '</div>' +
          '<div class="mv-floor mono">' + ui.fmtPrice(m.floor_ton) + '</div>'));
        row.appendChild(ui.el('span', 'mv-chg ' + (d.cls === 'up' ? 'up' : 'dn'), d.text));
        row.addEventListener('click', function () {
          G.tg.haptic('impact');
          G.app.go('gift/' + m.slug);
        });
        col.appendChild(row);
      });
      if (!(list || []).length) {
        col.appendChild(ui.el('div', 'mv-row', '<span class="mv-name" style="color:var(--text-3)">—</span>'));
      }
      return col;
    }
    function thumb(m) {
      var t = ui.el('div', 'mv-thumb');
      if (m.image) {
        var img = document.createElement('img');
        img.loading = 'lazy'; img.decoding = 'async'; img.alt = '';
        img.src = m.image;
        img.onerror = function () { img.remove(); t.appendChild(ui.el('div', 'ph', G.icons('imgOff'))); };
        t.appendChild(img);
      } else {
        t.appendChild(ui.el('div', 'ph', G.icons('imgOff')));
      }
      return t;
    }
  }

  function destroy() {
    G.api.cancel(TAG);
    if (state.io) state.io.disconnect();
    clearTimeout(state.debounce);
  }

  G.pages = G.pages || {};
  G.pages.home = { render: render, destroy: destroy };
})(window.GIFTUM = window.GIFTUM || {});
