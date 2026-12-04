/* GIFTUM — общие компоненты данных: карточка коллекции и шит детали.
   Используются «Главной» и «Избранным». */
(function (G) {
  'use strict';
  var ui = G.ui, esc = G.ui.esc;

  function deltaCls(v) { return v == null ? '' : (v >= 0 ? 'up' : 'dn'); }

  /* карточка в сетке каталога */
  function giftCard(g, index, onOpen) {
    var d = ui.fmtDelta(g.floor_change_24h);
    var card = ui.el('button', 'gift-card');
    card.style.animationDelay = Math.min((index || 0) * 30, 240) + 'ms';
    card.setAttribute('aria-label', g.name);
    var img = G.images.make(g.image, g.slug, g.name);
    card.appendChild(img);

    var fav = ui.el('span', 'fav-btn' + (G.store.isFav(g.slug) ? ' on' : ''), G.icons('star'));
    fav.setAttribute('role', 'button');
    fav.addEventListener('click', function (e) {
      e.stopPropagation(); e.preventDefault();
      G.tg.haptic('impact');
      if (G.store.isFav(g.slug)) { G.store.removeFav(g.slug); fav.classList.remove('on'); ui.toast('Удалено из избранного'); }
      else { G.store.addFav(g); fav.classList.add('on'); ui.toast('В избранном — следим за ценой'); }
      if (onOpen && onOpen.onFav) onOpen.onFav();
    });
    card.appendChild(fav);

    var body = ui.el('div', 'gi-body',
      '<div class="gi-name">' + esc(g.name) + '</div>' +
      '<div class="gi-floor"><b>' + ui.fmtPrice(g.floor_ton) + '</b><span>GRAM</span>' +
      '<em class="gi-chg ' + d.cls + '" style="font-style:normal">' + d.text + '</em></div>' +
      '<div class="gi-sup">' + (g.supply != null ? 'тираж ' + ui.fmtNum(g.supply, 0) : '') +
      (g.listed_count != null ? ' · ' + ui.fmtNum(g.listed_count, 0) + ' в продаже' : '') + '</div>');
    card.appendChild(body);

    card.addEventListener('click', function () {
      G.tg.haptic('impact');
      G.store.log('view', g.slug, g.name);
      giftSheet(g.slug, onOpen || {});
    });
    return card;
  }

  /* шит детали коллекции: реальные данные /api/gifts/{slug} */
  function giftSheet(slug, opts) {
    return ui.sheet(function (head, box, closeSheet) {
      head.appendChild(ui.el('div', 'sheet-title', 'Коллекция'));
      box.appendChild(skeletonHero());
      G.api.gift(slug, 'sheet').then(function (g) {
        box.innerHTML = '';
        var hero = ui.el('div', 'detail-hero');
        hero.appendChild(G.images.make(g.image, g.slug, g.name));
        var d = ui.fmtDelta(g.floor_change_24h);
        var right = ui.el('div', null);
        right.appendChild(ui.el('div', 'sheet-title', esc(g.name)));
        var price = ui.el('div', 'detail-price',
          '<b>' + ui.fmtPrice(g.floor_ton) + '</b><span class="cur-lbl">GRAM · floor</span>');
        right.appendChild(price);
        right.appendChild(ui.el('div', 'detail-delta ' + d.cls,
          d.text + ' за 24 часа'));
        right.appendChild(ui.el('div', 'detail-src',
          'источник: ' + esc((g.sources || []).join(', ') || '—') +
          (g.updated_at ? ' · ' + G.ui.timeAgo(g.updated_at) : '')));
        hero.appendChild(right);
        box.appendChild(hero);

        var meta = ui.el('div', 'meta-grid');
        function cell(k, v) {
          meta.appendChild(ui.el('div', 'meta-cell', '<div class="k">' + k + '</div><div class="v">' + v + '</div>'));
        }
        cell('Тираж', ui.fmtNum(g.supply, 0));
        cell('В продаже', ui.fmtNum(g.listed_count, 0));
        cell('Продажи 24ч', ui.fmtNum(g.sales_24h, 0));
        cell('Капитализация', ui.fmtNum(g.market_cap_ton));
        cell('Объём 24ч', ui.fmtNum(g.day_volume_ton));
        cell('Источник фото', esc(g.image_source || '—'));
        box.appendChild(meta);

        var row = ui.el('div', 'row');
        var favBtn = ui.el('button', 'btn ghost accent',
          G.icons('star') + (G.store.isFav(g.slug) ? 'Убрать из избранного' : 'В избранное'));
        favBtn.addEventListener('click', function () {
          G.tg.haptic('impact');
          if (G.store.isFav(g.slug)) { G.store.removeFav(g.slug); favBtn.innerHTML = G.icons('star') + 'В избранное'; }
          else { G.store.addFav(g); favBtn.innerHTML = G.icons('star') + 'Убрать из избранного'; ui.toast('В избранном — следим за ценой'); }
          if (opts.onFav) opts.onFav();
        });
        row.appendChild(favBtn);
        if (g.external_url) {
          var ext = ui.el('button', 'btn ghost', G.icons('external') + 'Открыть в Telegram');
          ext.addEventListener('click', function () { window.open(g.external_url, '_blank'); });
          row.appendChild(ext);
        }
        box.appendChild(row);
      }).catch(function (e) {
        if (e && e.aborted) return;
        box.innerHTML = '';
        box.appendChild(ui.emptyState('warn', 'Данные недоступны',
          (e && e.message) ? String(e.message) : 'Не удалось загрузить коллекцию',
          { label: 'Закрыть', onClick: closeSheet }));
      });

      function skeletonHero() {
        var h = ui.el('div', 'detail-hero');
        h.appendChild(ui.el('div', 'skeleton', '&nbsp;')).style.height = '118px';
        h.firstChild.style.width = '118px'; h.firstChild.style.borderRadius = '18px';
        var r = ui.el('div', null);
        r.appendChild(ui.el('div', 'skeleton', '&nbsp;')).style.height = '20px';
        r.lastChild.style.width = '60%';
        r.appendChild(ui.el('div', 'skeleton', '&nbsp;')).style.height = '26px';
        r.lastChild.style.marginTop = '8px'; r.lastChild.style.width = '40%';
        h.appendChild(r);
        return h;
      }
    });
  }

  G.components = { giftCard: giftCard, giftSheet: giftSheet, deltaCls: deltaCls };
})(window.GIFTUM = window.GIFTUM || {});
