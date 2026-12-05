/* GIFTUM — индивидуальная страница кейса #/case/{id}.
   У каждого кейса собственная композиция: мозаика-герой из реальных
   изображений содержимого (6 вариантов раскладки), персональный акцент,
   номер-водяной знак, описание состава, полный список с живыми floor,
   информация о данных и ссылки на реальные коллекции в Telegram.
   Никаких случайных исходов: страница — показатель витрины. */
(function (G) {
  'use strict';
  var ui = G.ui, esc = G.ui.esc;
  var TAG = 'casedetail';

  function render(root, caseId) {
    root.innerHTML = '';
    G.api.cancel(TAG);

    var skeleton = ui.el('div', null);
    skeleton.appendChild(ui.el('div', 'cd-hero-skel skeleton'));
    root.appendChild(skeleton);

    G.api.cases(TAG).then(function (d) {
      var c = null;
      (d.cases || []).forEach(function (x) { if (x.id === caseId) c = x; });
      skeleton.innerHTML = '';
      if (!c) {
        root.appendChild(ui.emptyState('warn', 'Кейс не найден',
          'Подборка «' + esc(caseId) + '» отсутствует в данных сервера.',
          { label: 'Ко всем кейсам', onClick: function () { G.app.go('cases'); } }));
        return;
      }
      build(root, c);
    }).catch(function (e) {
      if (e && e.aborted) return;
      skeleton.innerHTML = '';
      root.appendChild(ui.emptyState('warn', 'Данные недоступны',
        (e && e.message) || 'Сервер не отвечает',
        { label: 'Повторить', onClick: function () { render(root, caseId); } }));
    });

    function build(root, c) {
      var m = G.caseMeta[c.id] || { no: '··', accent: 'var(--accent)', variant: 'a', tag: '', desc: '' };
      root.style.setProperty('--ca', m.accent);

      /* --- герой: мозаика реальных изображений (топ-6 по floor) --- */
      var hero = ui.el('div', 'cd-hero v-' + m.variant);
      var top = (c.items || []).slice()
        .sort(function (a, b) { return (b.floor_ton || 0) - (a.floor_ton || 0); });
      var slots = { a: 5, b: 5, c: 3, d: 5, e: 6, f: 4 }[m.variant] || 5;
      top.slice(0, slots).forEach(function (it) {
        var w = G.images.make(it.image, it.slug, it.name);
        w.classList.add('cd-tile');
        w.addEventListener('click', function () { G.app.go('gift/' + it.slug); });
        hero.appendChild(w);
      });
      hero.appendChild(ui.el('span', 'cd-watermark mono', m.no));
      var scrim = ui.el('div', 'cd-scrim',
        '<div class="cd-tag">' + esc(m.tag) + '</div>' +
        '<div class="cd-name">' + esc(c.name) + '</div>');
      hero.appendChild(scrim);
      root.appendChild(hero);

      /* --- сводка: точная стоимость содержимого --- */
      var sum = ui.el('div', 'cd-summary');
      sum.appendChild(ui.el('div', 'cd-total',
        '<div class="k">Содержимое</div>' +
        '<div class="v"><b class="mono">' + ui.fmtNum(c.total_value) + '</b>' + G.brand() + '</div>' +
        '<div class="s">сумма живых floor · обновляется с рынком</div>'));
      sum.appendChild(ui.el('div', 'cd-facts',
        fact(c.items_count, 'предметов') +
        fact(Math.round((c.live_ratio || 0) * 100) + '%', 'живых цен') +
        fact(m.no, 'набор №')));
      root.appendChild(sum);

      /* --- описание состава --- */
      root.appendChild(ui.el('div', 'cd-desc', esc(m.desc)));

      /* --- состав --- */
      var sec = ui.el('div', 'section');
      sec.appendChild(ui.el('div', 'sec-head',
        '<div class="sec-title">Состав</div><span class="sec-count">' + c.items_count + '</span>'));
      var list = ui.el('div', 'cd-list');
      (c.items || []).forEach(function (it) {
        list.appendChild(itemRow(it));
      });
      sec.appendChild(list);

      if ((c.live_ratio || 0) < 1) {
        var nRef = c.items_count - Math.round((c.live_ratio || 0) * c.items_count);
        sec.appendChild(ui.el('div', 'info-block',
          '<div class="ic">' + G.icons('info') + '</div><div>' +
          '<div class="t">' + nRef + ' предмет(ов) — по эталонной цене</div>' +
          '<div class="d">Источник ещё не отдал живой floor для этих коллекций; ' +
          'использован зафиксированный эталон. Значения не выдаются за живые.</div></div>'));
      }
      root.appendChild(sec);

      /* --- о данных --- */
      var about = ui.el('div', 'section');
      about.appendChild(ui.el('div', 'sec-head', '<div class="sec-title">О данных</div>'));
      about.appendChild(ui.el('div', 'page-sub',
        'Стоимость содержимого — сумма живых floor всех предметов набора. Цены ' +
        'поставляет Portals (основной источник), сервер синхронизирует их каждые 60 минут. ' +
        'Каждый предмет кликабелен: открывается детальная страница с рыночными ' +
        'показателями и ссылкой на реальную коллекцию в Telegram.'));
      root.appendChild(about);

      function fact(v, k) {
        return '<div class="fact"><div class="fv mono">' + v + '</div><div class="fk">' + k + '</div></div>';
      }

      function itemRow(it) {
        var row = ui.el('button', 'cd-row');
        row.appendChild(G.images.make(it.image, it.slug, it.name)).classList.add('cd-img');
        row.appendChild(ui.el('div', 'cd-body',
          '<div class="cd-item-name">' + esc(it.name) + '</div>' +
          '<div class="cd-item-sub">' + ui.rarityChip(it.rarity) + '</div>'));
        var right = ui.el('div', 'cd-right',
          '<div class="cd-floor mono">' + ui.fmtPrice(it.points) + '</div>' +
          '<div class="cd-live"><span class="ldot' + (it.live ? ' on' : '') + '"></span>' +
          (it.live ? 'live' : 'эталон') + '</div>');
        row.appendChild(right);
        var ext = ui.el('span', 'cd-ext', G.icons('link'));
        ext.setAttribute('role', 'button');
        ext.setAttribute('aria-label', 'Открыть в Telegram');
        ext.addEventListener('click', function (e) {
          e.stopPropagation();
          G.tg.haptic('selection');
          window.open(G.tgLink(it.slug), '_blank');
        });
        row.appendChild(ext);
        row.addEventListener('click', function () {
          G.tg.haptic('impact');
          G.app.go('gift/' + it.slug);
        });
        return row;
      }
    }
  }

  function destroy() { G.api.cancel(TAG); }

  G.pages = G.pages || {};
  G.pages.casedetail = { render: render, destroy: destroy };
})(window.GIFTUM = window.GIFTUM || {});
