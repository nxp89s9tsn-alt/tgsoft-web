/* GIFTUM — «Кейсы»: редакционная лента именованных подборок.
   Композиция: полноширинные полосы-«дроверы», у каждой — свой акцент,
   номер, мини-коллаж из реальных изображений содержимого и живая
   суммарная стоимость. Клик открывает индивидуальную страницу кейса. */
(function (G) {
  'use strict';
  var ui = G.ui, esc = G.ui.esc;
  var TAG = 'cases';

  function render(root) {
    root.innerHTML = '';
    G.api.cancel(TAG);

    root.appendChild(ui.el('div', 'page-head',
      '<h1>Кейсы</h1><p>Именованные подборки реальных коллекций. Состав и суммарная ' +
      'стоимость содержимого обновляются вместе с рынком — без случайных исходов.</p>'));

    var list = ui.el('div', 'case-bands');
    for (var i = 0; i < 6; i++) list.appendChild(bandSkeleton(i));
    root.appendChild(list);

    G.api.cases(TAG).then(function (d) {
      list.innerHTML = '';
      var byId = {};
      (d.cases || []).forEach(function (c) { byId[c.id] = c; });
      (G.caseOrder || []).forEach(function (id) {
        if (byId[id]) list.appendChild(band(byId[id]));
      });
      if (!list.children.length) {
        list.appendChild(ui.emptyState('warn', 'Подборки недоступны',
          'Сервер не вернул наборы. Попробуйте позже.',
          { label: 'Повторить', onClick: function () { render(root); } }));
      }
    }).catch(function (e) {
      if (e && e.aborted) return;
      list.innerHTML = '';
      list.appendChild(ui.emptyState('warn', 'Кейсы недоступны',
        (e && e.message) || 'Сервер не отвечает',
        { label: 'Повторить', onClick: function () { render(root); } }));
    });

    function band(c) {
      var m = G.caseMeta[c.id] || { no: '··', accent: 'var(--accent)', variant: 'a', tag: '' };
      var top = (c.items || []).slice().sort(function (a, b) { return (b.floor_ton || 0) - (a.floor_ton || 0); }).slice(0, 3);
      var band = ui.el('button', 'case-band v-' + m.variant);
      band.style.setProperty('--ca', m.accent);
      band.setAttribute('aria-label', 'Кейс ' + c.name);

      var info = ui.el('div', 'cb-info',
        '<div class="cb-top"><span class="cb-no mono">' + m.no + '</span>' +
        '<span class="cb-tag">' + esc(m.tag) + '</span></div>' +
        '<div class="cb-name">' + esc(c.name) + '</div>' +
        '<div class="cb-meta"><b class="mono">' + ui.fmtNum(c.total_value) + '</b>' + G.brand() +
        '<span>' + c.items_count + ' предметов</span></div>');
      band.appendChild(info);

      var collage = ui.el('div', 'cb-collage');
      top.forEach(function (it) {
        var w = G.images.make(it.image, it.slug, it.name);
        w.classList.add('cb-img');
        collage.appendChild(w);
      });
      band.appendChild(collage);
      band.appendChild(ui.el('span', 'cb-arrow', G.icons('arrowLeft')));

      band.addEventListener('click', function () {
        G.tg.haptic('impact');
        G.app.go('case/' + c.id);
      });
      return band;
    }

    function bandSkeleton(i) {
      var s = ui.el('div', 'case-band skeleton-band');
      s.style.animationDelay = (i * 40) + 'ms';
      return s;
    }
  }

  function destroy() { G.api.cancel(TAG); }

  G.pages = G.pages || {};
  G.pages.cases = { render: render, destroy: destroy };
})(window.GIFTUM = window.GIFTUM || {});
