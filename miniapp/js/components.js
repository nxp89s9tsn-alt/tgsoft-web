/* GIFTUM — общие компоненты данных: карточка коллекции, обложка каталога,
   спарклайн истории наблюдений. Клик по карточке открывает детальную
   страницу подарка #/gift/{slug}. */
(function (G) {
  'use strict';
  var ui = G.ui, esc = G.ui.esc;

  function deltaCls(v) { return v == null ? '' : (v >= 0 ? 'up' : 'dn'); }

  /* кнопка избранного (используется в карточке и на странице подарка) */
  function favButton(slug, gift, onFav) {
    var fav = ui.el('button', 'fav-btn' + (G.store.isFav(slug) ? ' on' : ''), G.icons('star'));
    fav.setAttribute('aria-label', 'Избранное');
    fav.addEventListener('click', function (e) {
      e.stopPropagation(); e.preventDefault();
      G.tg.haptic('impact');
      if (G.store.isFav(slug)) {
        G.store.removeFav(slug); fav.classList.remove('on');
        ui.toast('Удалено из избранного');
      } else {
        G.store.addFav(gift); fav.classList.add('on');
        ui.toast('В избранном — следим за ценой');
      }
      if (onFav) onFav(G.store.isFav(slug));
    });
    return fav;
  }

  /* карточка в сетке каталога */
  function giftCard(g, index) {
    var d = ui.fmtDelta(g.floor_change_24h);
    var card = ui.el('button', 'gift-card');
    card.style.animationDelay = Math.min((index || 0) * 28, 220) + 'ms';
    card.setAttribute('aria-label', g.name);
    card.appendChild(G.images.make(g.image, g.slug, g.name));
    card.appendChild(favButton(g.slug, g));
    card.appendChild(ui.el('div', 'gi-body',
      '<div class="gi-name">' + esc(g.name) + '</div>' +
      '<div class="gi-floor"><b class="mono">' + ui.fmtPrice(g.floor_ton) + '</b>' + G.brand() +
      '<em class="gi-chg ' + d.cls + '" style="font-style:normal">' + d.text + '</em></div>' +
      '<div class="gi-sup">' + (g.supply != null ? ui.fmtNum(g.supply, 0) + ' вып.' : '') +
      (g.listed_count != null ? ' · ' + ui.fmtNum(g.listed_count, 0) + ' лотов' : '') + '</div>'));
    card.addEventListener('click', function () {
      G.tg.haptic('impact');
      G.store.log('view', g.slug, g.name);
      G.app.go('gift/' + g.slug);
    });
    return card;
  }

  /* обложка каталога: первый лот при сортировке по floor — крупная подача */
  function featureCard(g) {
    var d = ui.fmtDelta(g.floor_change_24h);
    var card = ui.el('button', 'gc-feature');
    card.setAttribute('aria-label', g.name);
    var img = G.images.make(g.image, g.slug, g.name);
    img.classList.add('gf-img');
    card.appendChild(img);
    card.appendChild(ui.el('div', 'gf-body',
      '<div class="gf-kicker">Максимум рынка · floor</div>' +
      '<div class="gf-name">' + esc(g.name) + '</div>' +
      '<div class="gf-price"><b class="mono">' + ui.fmtPrice(g.floor_ton) + '</b>' + G.brand() +
      '<em class="gi-chg ' + d.cls + '" style="font-style:normal">' + d.text + '</em></div>' +
      '<div class="gf-sub">' +
      (g.market_cap_ton != null ? 'капитализация ' + ui.fmtNum(g.market_cap_ton) : '') +
      (g.supply != null ? ' · тираж ' + ui.fmtNum(g.supply, 0) : '') + '</div>'));
    card.addEventListener('click', function () {
      G.tg.haptic('impact');
      G.store.log('view', g.slug, g.name);
      G.app.go('gift/' + g.slug);
    });
    return card;
  }

  /* спарклайн истории наблюдений: points = [{t, v}], отсортированы по t.
     SVG без зависимостей; честная подпись «по вашим наблюдениям». */
  function sparkline(points, w, h) {
    if (!points || points.length < 2) return null;
    w = w || 320; h = h || 56;
    var xs = points.map(function (p) { return p.t; });
    var vs = points.map(function (p) { return p.v; });
    var t0 = Math.min.apply(null, xs), t1 = Math.max.apply(null, xs);
    var v0 = Math.min.apply(null, vs), v1 = Math.max.apply(null, vs);
    if (t1 === t0) t1 = t0 + 1;
    if (v1 === v0) { v1 = v0 * 1.05 + 0.01; v0 = v0 * 0.95; }
    var pad = 6;
    var xy = points.map(function (p) {
      var x = pad + (p.t - t0) / (t1 - t0) * (w - pad * 2);
      var y = h - pad - (p.v - v0) / (v1 - v0) * (h - pad * 2);
      return [x.toFixed(1), y.toFixed(1)];
    });
    var line = xy.map(function (p) { return p.join(','); }).join(' ');
    var last = xy[xy.length - 1];
    var up = vs[vs.length - 1] >= vs[0];
    var stroke = up ? 'var(--green)' : 'var(--red)';
    var svg = '<svg class="spark" viewBox="0 0 ' + w + ' ' + h + '" preserveAspectRatio="none" role="img" aria-label="История наблюдений">' +
      '<polyline points="' + line + '" fill="none" stroke="' + stroke + '" stroke-width="1.8" ' +
      'stroke-linecap="round" stroke-linejoin="round"/>' +
      '<circle cx="' + last[0] + '" cy="' + last[1] + '" r="2.6" fill="' + stroke + '"/></svg>';
    return { svg: svg, up: up };
  }

  G.components = { giftCard: giftCard, featureCard: featureCard, favButton: favButton, sparkline: sparkline, deltaCls: deltaCls };
})(window.GIFTUM = window.GIFTUM || {});
