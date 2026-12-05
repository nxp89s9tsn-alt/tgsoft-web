/* GIFTUM — детальная страница подарка #/gift/{slug}.
   Визуальная подача NFT: крупное оригинальное изображение, живой floor
   с дельтой 24ч, рыночные показатели, история наблюдений (локальный
   спарклайн из честных снимков), связи с кейсами, действия коллекции.
   Ссылка на первоисточник — реальная t.me/nft/{slug}. */
(function (G) {
  'use strict';
  var ui = G.ui, esc = G.ui.esc;
  var TAG = 'giftdetail';

  function render(root, slug) {
    root.innerHTML = '';
    G.api.cancel(TAG);

    var hero = ui.el('div', 'gd-hero');
    var imgWrap = ui.el('div', 'gd-imgwrap skeleton');
    hero.appendChild(imgWrap);
    root.appendChild(hero);
    var body = ui.el('div', null);
    root.appendChild(body);

    G.api.gift(slug, TAG).then(function (g) {
      body.innerHTML = '';
      imgWrap.classList.remove('skeleton');
      imgWrap.innerHTML = '';
      var img = G.images.make(g.image, g.slug, g.name);
      img.classList.add('gd-img');
      imgWrap.appendChild(img);

      /* --- имя и коллекция --- */
      body.appendChild(ui.el('div', 'gd-head',
        '<div class="gd-name">' + esc(g.name) + '</div>' +
        '<div class="gd-col">' + esc(g.collection || 'Telegram Gifts') +
        (g.updated_at ? '<span class="dot-sep">·</span>обновлено ' + esc(ui.timeAgo(g.updated_at)) : '') + '</div>'));

      /* --- цена: живой floor + дельта --- */
      var d = ui.fmtDelta(g.floor_change_24h);
      var price = ui.el('div', 'gd-price',
        '<div class="gp-main"><b class="mono">' + ui.fmtPrice(g.floor_ton) + '</b>' + G.brand() + '</div>' +
        '<div class="gp-side"><span class="gp-chip ' + d.cls + '">' + d.text + ' · 24ч</span>' +
        '<span class="gp-note">floor · ' + esc((g.sources || []).join(', ') || '—') + '</span></div>');
      body.appendChild(price);

      /* --- рыночные показатели --- */
      var specs = ui.el('div', 'gd-specs');
      spec('Тираж', ui.fmtNum(g.supply, 0));
      spec('В продаже', ui.fmtNum(g.listed_count, 0));
      spec('Продажи 24ч', ui.fmtNum(g.sales_24h, 0));
      spec('Объём 24ч', ui.fmtNum(g.day_volume_ton));
      spec('Капитализация', ui.fmtNum(g.market_cap_ton));
      spec('Фото', esc(g.image_source || '—'));
      body.appendChild(specs);
      function spec(k, v) {
        specs.appendChild(ui.el('div', 'spec', '<div class="k">' + k + '</div><div class="v mono">' + v + '</div>'));
      }

      /* --- история наблюдений (локальные честные снимки) --- */
      var hist = ui.el('div', 'section');
      hist.appendChild(ui.el('div', 'sec-head', '<div class="sec-title">История наблюдений</div>' +
        '<span class="sec-count">на этом устройстве</span>'));
      body.appendChild(hist);
      var pts = observationPoints(slug);
      if (pts.length >= 2) {
        var sp = G.components.sparkline(pts, 320, 64);
        if (sp) {
          hist.appendChild(ui.el('div', 'gd-spark', sp.svg));
          hist.appendChild(ui.el('div', 'gd-spark-note',
            (sp.up ? 'рост' : 'снижение') + ' с ' + esc(ui.timeShort(new Date(pts[0].t).toISOString())) +
            ' · ' + pts.length + ' снимков floor'));
        }
      } else {
        hist.appendChild(ui.el('div', 'page-sub',
          'Пока мало данных. Добавьте подарок в избранное — при каждом просмотре ' +
          'раздела фиксируется снимок floor (не чаще раза в 5 минут), и здесь ' +
          'появится график рыночной истории.'));
      }

      /* --- встречается в кейсах --- */
      var casesSec = ui.el('div', 'section');
      body.appendChild(casesSec);
      G.api.cases(TAG).then(function (cd) {
        var hits = [];
        (cd.cases || []).forEach(function (c) {
          (c.items || []).forEach(function (it) { if (it.slug === slug) hits.push(c); });
        });
        if (!hits.length) { casesSec.remove(); return; }
        casesSec.appendChild(ui.el('div', 'sec-head', '<div class="sec-title">Встречается в наборах</div>'));
        var chips = ui.el('div', 'gd-cases');
        hits.forEach(function (c) {
          var m = G.caseMeta[c.id] || { accent: 'var(--accent)' };
          var chip = ui.el('button', 'case-chip');
          chip.style.setProperty('--ca', m.accent);
          chip.innerHTML = '<span class="cc-dot"></span>' + esc(c.name);
          chip.addEventListener('click', function () {
            G.tg.haptic('selection');
            G.app.go('case/' + c.id);
          });
          chips.appendChild(chip);
        });
        casesSec.appendChild(chips);
      }).catch(function () { casesSec.remove(); });

      /* --- действия коллекции --- */
      var act = ui.el('div', 'section');
      act.appendChild(ui.el('div', 'sec-head', '<div class="sec-title">Действия</div>'));
      var row1 = ui.el('div', 'row');
      var favBtn = ui.el('button', 'btn ghost accent' + (G.store.isFav(slug) ? ' active' : ''),
        G.icons('star') + (G.store.isFav(slug) ? 'В избранном' : 'В избранное'));
      favBtn.addEventListener('click', function () {
        G.tg.haptic('impact');
        if (G.store.isFav(slug)) { G.store.removeFav(slug); ui.toast('Удалено из избранного'); }
        else { G.store.addFav(g); ui.toast('В избранном — следим за ценой'); }
        favBtn.classList.toggle('active', G.store.isFav(slug));
        favBtn.innerHTML = G.icons('star') + (G.store.isFav(slug) ? 'В избранном' : 'В избранное');
      });
      row1.appendChild(favBtn);
      var goalBtn = ui.el('button', 'btn ghost' + (G.store.hasGoal(slug) ? ' active' : ''),
        G.icons('target') + (G.store.hasGoal(slug) ? 'Цель задана' : 'Сделать целью'));
      goalBtn.addEventListener('click', function () {
        G.tg.haptic('impact');
        if (G.store.hasGoal(slug)) { G.store.removeGoal(slug); ui.toast('Цель снята'); }
        else { G.store.addGoal(g); ui.toast('Цель добавлена в «Коллекцию»'); }
        goalBtn.classList.toggle('active', G.store.hasGoal(slug));
        goalBtn.innerHTML = G.icons('target') + (G.store.hasGoal(slug) ? 'Цель задана' : 'Сделать целью');
      });
      row1.appendChild(goalBtn);
      act.appendChild(row1);
      var row2 = ui.el('div', 'row');
      var ownBtn = ui.el('button', 'btn ghost' + (G.store.hasOwned(slug) ? ' active' : ''),
        G.icons('check') + (G.store.hasOwned(slug) ? 'Отметка «есть у меня»' : 'Отметить «есть у меня»'));
      ownBtn.addEventListener('click', function () {
        G.tg.haptic('impact');
        var on = G.store.toggleOwned(g);
        ui.toast(on ? 'Предмет отмечен как ваш' : 'Отметка снята');
        ownBtn.classList.toggle('active', on);
        ownBtn.innerHTML = G.icons('check') + (on ? 'Отметка «есть у меня»' : 'Отметить «есть у меня»'));
      });
      row2.appendChild(ownBtn);
      var tgBtn = ui.el('button', 'btn', G.icons('external') + 'Открыть в Telegram');
      tgBtn.addEventListener('click', function () {
        G.tg.haptic('selection');
        window.open(g.external_url || G.tgLink(slug), '_blank');
      });
      row2.appendChild(tgBtn);
      act.appendChild(row2);
      body.appendChild(act);

      body.appendChild(ui.el('div', 'page-sub',
        'Все значения — данные Portals на момент последней синхронизации ' +
        '(каждые 60 минут). Приложение информационное: покупка происходит ' +
        'внешне, в Telegram, без посредничества GIFTUM.'));
    }).catch(function (e) {
      if (e && e.aborted) return;
      body.innerHTML = '';
      hero.innerHTML = '';
      body.appendChild(ui.emptyState('warn', 'Коллекция недоступна',
        (e && e.message) || 'Не удалось загрузить данные',
        { label: 'Повторить', onClick: function () { render(root, slug); } }));
    });

    function observationPoints(slug) {
      var out = [];
      var obs = [];
      try {
        var v = localStorage.getItem('giftum:observations');
        obs = v ? JSON.parse(v) : [];
      } catch (e) {}
      obs.forEach(function (o) {
        if (o && o.floors && o.floors[slug] != null) out.push({ t: o.t, v: o.floors[slug] });
      });
      out.sort(function (a, b) { return a.t - b.t; });
      return out;
    }
  }

  function destroy() { G.api.cancel(TAG); }

  G.pages = G.pages || {};
  G.pages.giftdetail = { render: render, destroy: destroy };
})(window.GIFTUM = window.GIFTUM || {});
