/* GIFTUM — «Избранное»: коллекции под наблюдением.
   Данные реальные: живые floor из API + зафиксированная цена на момент
   добавления + локальная история наблюдений. Клик — детальная страница. */
(function (G) {
  'use strict';
  var ui = G.ui, esc = G.ui.esc;
  var TAG = 'favorites';

  function render(root) {
    root.innerHTML = '';
    G.api.cancel(TAG);

    root.appendChild(ui.el('div', 'page-head',
      '<h1>Избранное</h1><p>Коллекции, за ценой которых вы следите. Каждый просмотр ' +
      'раздела фиксирует снимок floor — так строится рыночная история.</p>'));

    var favs = G.store.favorites();
    var slugs = Object.keys(favs);
    var body = ui.el('div');
    root.appendChild(body);

    if (!slugs.length) {
      body.appendChild(ui.emptyState('star', 'Избранное пусто',
        'Откройте коллекцию и нажмите звезду — цена начнёт отслеживаться.',
        { label: 'Перейти к рынку', onClick: function () { G.app.go(''); } }));
      return;
    }

    var summary = ui.el('div', 'fav-summary skeleton-band');
    body.appendChild(summary);
    var list = ui.el('div');
    list.appendChild(ui.skeletonRows(slugs.length));
    body.appendChild(list);
    var hist = ui.el('div', 'section');
    body.appendChild(hist);

    G.api.giftsBySlugs(slugs, TAG).then(function (d) {
      list.innerHTML = '';
      var floors = {};
      var rows = [];
      d.items.forEach(function (g) {
        floors[g.slug] = g.floor_ton;
        rows.push({ fav: favs[g.slug], g: g });
      });
      var missing = slugs.filter(function (s) { return !floors.hasOwnProperty(s); });

      if (!rows.length) {
        list.appendChild(ui.emptyState('warn', 'Данные недоступны',
          'Источник не вернул ни одной из избранных коллекций. Попробуйте позже.'));
      }
      rows.forEach(function (r) { list.appendChild(favRow(r.fav, r.g)); });
      missing.forEach(function (s) { list.appendChild(missingRow(favs[s])); });

      var nowTotal = 0, addTotal = 0, any = false, anyAdd = false;
      rows.forEach(function (r) {
        if (r.g.floor_ton != null) { nowTotal += r.g.floor_ton; any = true; }
        if (r.fav.floor_at_add != null) { addTotal += r.fav.floor_at_add; anyAdd = true; }
      });
      summary.classList.remove('skeleton-band');
      summary.innerHTML = '';
      summary.appendChild(metric('Коллекций', String(rows.length), slugs.length + ' в списке'));
      summary.appendChild(ui.el('div', 'metric',
        '<div class="k">Сейчас</div><div class="v"><b class="mono">' + (any ? ui.fmtNum(nowTotal) : '—') + '</b>' + G.brand() + '</div>' +
        '<div class="s">сумма floor</div>'));
      var diffTxt = '—', diffCls = '';
      if (any && anyAdd && addTotal > 0) {
        var diff = (nowTotal - addTotal) / addTotal;
        var fd = ui.fmtDelta(diff);
        diffTxt = fd.text; diffCls = fd.cls;
      }
      summary.appendChild(ui.el('div', 'metric',
        '<div class="k">С добавления</div><div class="v ' + diffCls + '">' + diffTxt + '</div>' +
        '<div class="s">к сумме на момент добавления</div>'));

      G.store.observe(floors);
      renderHistory();
    }).catch(function (e) {
      if (e && e.aborted) return;
      list.innerHTML = '';
      summary.classList.remove('skeleton-band');
      summary.innerHTML = '';
      list.appendChild(ui.emptyState('warn', 'Не удалось загрузить цены',
        (e && e.message) || 'Источник не отвечает',
        { label: 'Повторить', onClick: function () { render(root); } }));
    });

    function renderHistory() {
      hist.innerHTML = '';
      var observations = [];
      try {
        var v = localStorage.getItem('giftum:observations');
        observations = v ? JSON.parse(v) : [];
      } catch (e) {}
      hist.appendChild(ui.el('div', 'sec-head', '<div class="sec-title">История наблюдений</div>' +
        '<span class="sec-count">' + observations.length + '</span>'));
      if (!observations.length) {
        hist.appendChild(ui.el('div', 'page-sub',
          'Появится автоматически: каждый просмотр раздела фиксирует суммарную стоимость ' +
          'избранного (не чаще раза в 5 минут).'));
        return;
      }
      var tl = ui.el('div', 'timeline');
      observations.slice().reverse().slice(0, 8).forEach(function (o) {
        tl.appendChild(ui.el('div', 'tl-row',
          '<div class="tl-ic">' + G.icons('history') + '</div>' +
          '<div class="tl-body"><div class="tl-act">Сумма floor: <span class="mono">' + ui.fmtNum(o.total) + '</span></div>' +
          '<div class="tl-time">' + esc(ui.timeShort(new Date(o.t).toISOString())) + '</div></div>'));
      });
      hist.appendChild(tl);
    }

    function metric(k, v, s) {
      return ui.el('div', 'metric',
        '<div class="k">' + k + '</div><div class="v mono">' + esc(v) + '</div><div class="s">' + esc(s) + '</div>');
    }

    function favRow(fav, g) {
      var d24 = ui.fmtDelta(g.floor_change_24h);
      var diff = ui.fmtDelta(fav.floor_at_add != null && g.floor_ton != null && fav.floor_at_add > 0
        ? (g.floor_ton - fav.floor_at_add) / fav.floor_at_add : null);
      var row = ui.el('div', 'fav-row');
      row.appendChild(G.images.make(g.image || fav.image, g.slug, g.name));
      row.appendChild(ui.el('div', 'fav-body',
        '<div class="fav-name">' + esc(g.name || fav.name) + '</div>' +
        '<div class="fav-sub">добавлено ' + esc(ui.timeShort(fav.added_at)) +
        ' · floor при добавлении <span class="mono">' + ui.fmtPrice(fav.floor_at_add) + '</span></div>'));
      row.appendChild(ui.el('div', 'fav-right',
        '<div class="fav-floor"><b class="mono">' + ui.fmtPrice(g.floor_ton) + '</b>' + G.brand() + '</div>' +
        '<div class="fav-delta ' + diff.cls + '">' + diff.text + ' с добавления</div>' +
        '<div class="fav-delta ' + d24.cls + '" style="margin-top:1px">' + d24.text + ' 24ч</div>'));
      var del = ui.el('button', 'fav-del', G.icons('trash'));
      del.setAttribute('aria-label', 'Убрать из избранного');
      del.addEventListener('click', function () {
        G.tg.haptic('impact');
        G.store.removeFav(g.slug);
        ui.toast('Удалено из избранного');
        render(root);
      });
      row.appendChild(del);
      row.style.cursor = 'pointer';
      row.addEventListener('click', function (e) {
        if (e.target.closest('.fav-del')) return;
        G.tg.haptic('impact');
        G.app.go('gift/' + g.slug);
      });
      return row;
    }

    function missingRow(fav) {
      return ui.el('div', 'fav-row', '<div class="gimg" style="width:46px;height:46px;border-radius:11px">' +
        '<div class="ph">' + G.icons('imgOff') + '</div></div>' +
        '<div class="fav-body"><div class="fav-name">' + esc(fav.name) + '</div>' +
        '<div class="fav-sub">коллекция отсутствует в текущем ответе источника</div></div>');
    }
  }

  function destroy() { G.api.cancel(TAG); }

  G.pages = G.pages || {};
  G.pages.favorites = { render: render, destroy: destroy };
})(window.GIFTUM = window.GIFTUM || {});
