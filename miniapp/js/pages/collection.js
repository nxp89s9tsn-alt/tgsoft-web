/* GIFTUM — «Коллекция»: детерминированная система развития.
   Три слоя: (1) «Мои предметы» — отмеченное владение с живой оценкой;
   (2) «Цели» — выбранная цель с точной разницей в GRAM и путями получения
   (прямая ссылка Telegram / набор, где встречается предмет); (3) трекинг
   статуса цели. Никаких случайных исходов, ставок и платных наград —
   только точная арифметика по живым floor. */
(function (G) {
  'use strict';
  var ui = G.ui, esc = G.ui.esc;
  var TAG = 'collection';

  function render(root) {
    root.innerHTML = '';
    G.api.cancel(TAG);

    root.appendChild(ui.el('div', 'page-head',
      '<h1>Коллекция</h1><p>Детерминированный прогресс: отмечайте владение, задавайте ' +
      'цель — точная разница и пути получения считаются по живым floor. Без случайностей.</p>'));

    var col = G.store.collection();
    var summary = ui.el('div', 'col-summary skeleton-band');
    root.appendChild(summary);

    var goalsSec = ui.el('div', 'section');
    root.appendChild(goalsSec);
    var mineSec = ui.el('div', 'section');
    root.appendChild(mineSec);

    var owned = col.owned.slice();
    var goals = col.goals.slice();

    if (!owned.length && !goals.length) {
      summary.className = 'col-empty';
      summary.innerHTML = '';
      summary.appendChild(ui.el('div', 'col-empty',
        '<div class="ce-t">Начните с одного предмета</div>' +
        '<div class="ce-d">Отметьте предмет, который у вас есть, или задайте цель — ' +
        'приложение посчитает точную разницу в GRAM и покажет пути её закрыть.</div>'));
      renderMine();
      renderGoals(null, []);
      return;
    }

    /* один пакетный запрос: floors для всего (моё + цели) */
    var all = owned.concat(goals.map(function (g) { return g.slug; }))
      .filter(function (s, i, a) { return a.indexOf(s) === i; });
    if (!all.length) { renderMine(); renderGoals(null, []); return; }

    G.api.giftsBySlugs(all, TAG).then(function (d) {
      var floors = {};
      (d.items || []).forEach(function (g) { floors[g.slug] = g; });

      /* --- сводка --- */
      var ownedTotal = 0, ownedLive = 0;
      owned.forEach(function (s) {
        var g = floors[s];
        if (g && g.floor_ton != null) { ownedTotal += g.floor_ton; ownedLive++; }
      });
      summary.classList.remove('skeleton-band');
      summary.innerHTML = '';
      summary.appendChild(ui.el('div', 'cs-cell',
        '<div class="k">Мои предметы</div><div class="v mono">' + owned.length + '</div>' +
        '<div class="s">' + ownedLive + ' с живой ценой</div>'));
      summary.appendChild(ui.el('div', 'cs-cell',
        '<div class="k">Оценка владения</div>' +
        '<div class="v"><b class="mono">' + ui.fmtNum(ownedTotal) + '</b>' + G.brand() + '</div>' +
        '<div class="s">сумма живых floor</div>'));
      summary.appendChild(ui.el('div', 'cs-cell',
        '<div class="k">Цели</div><div class="v mono">' + goals.length + '</div>' +
        '<div class="s">в развитии</div>'));

      renderMine(floors);
      renderGoals(floors, ownedTotal);
    }).catch(function (e) {
      if (e && e.aborted) return;
      summary.classList.remove('skeleton-band');
      summary.innerHTML = '';
      summary.appendChild(ui.emptyState('warn', 'Цены недоступны',
        (e && e.message) || 'Источник не отвечает',
        { label: 'Повторить', onClick: function () { render(root); } }));
      renderMine();
      renderGoals(null, 0);
    });

    /* ---------- «Мои предметы» ---------- */
    function renderMine(floors) {
      mineSec.innerHTML = '';
      mineSec.appendChild(ui.el('div', 'sec-head',
        '<div class="sec-title">Мои предметы</div><span class="sec-count">' + owned.length + '</span>'));

      var addBtn = ui.el('button', 'btn ghost accent', G.icons('plus') + 'Отметить предмет');
      addBtn.addEventListener('click', function () {
        G.tg.haptic('impact');
        addSheet();
      });
      mineSec.appendChild(addBtn);

      if (!owned.length) {
        mineSec.appendChild(ui.el('div', 'page-sub',
          'Пока ничего не отмечено. Отметка «есть у меня» — честная запись вашего реального ' +
          'владения; оценку по floor приложение пересчитывает вместе с рынком.'));
        return;
      }

      var list = ui.el('div', 'col-rows');
      mineSec.appendChild(list);
      owned.forEach(function (slug) {
        var g = floors ? floors[slug] : null;
        var row = ui.el('div', 'col-row');
        row.appendChild(G.images.make(g ? g.image : '', slug, g ? g.name : slug))
          .classList.add('col-img');
        row.appendChild(ui.el('div', 'col-body',
          '<div class="col-name">' + esc(g ? g.name : slug) + '</div>' +
          '<div class="col-sub">' + (g ? 'floor ' + ui.fmtPrice(g.floor_ton) + ' · ' +
            (g.floor_change_24h != null ? ui.fmtDelta(g.floor_change_24h).text + ' 24ч' : 'дельта недоступна')
            : 'нет в текущем ответе источника') + '</div>'));
        var del = ui.el('button', 'fav-del', G.icons('trash'));
        del.setAttribute('aria-label', 'Снять отметку');
        del.addEventListener('click', function (e) {
          e.stopPropagation();
          G.tg.haptic('impact');
          G.store.removeOwned(slug);
          ui.toast('Отметка снята');
          render(root);
        });
        row.appendChild(del);
        row.addEventListener('click', function (e) {
          if (e.target.closest('.fav-del')) return;
          G.tg.haptic('impact');
          G.app.go('gift/' + slug);
        });
        list.appendChild(row);
      });
    }

    /* ---------- «Цели» ---------- */
    function renderGoals(floors, ownedTotal) {
      goalsSec.innerHTML = '';
      goalsSec.appendChild(ui.el('div', 'sec-head',
        '<div class="sec-title">Цели</div><span class="sec-count">' + goals.length + '</span>'));

      var pickBtn = ui.el('button', 'btn ghost accent', G.icons('target') + 'Выбрать цель');
      pickBtn.addEventListener('click', function () {
        G.tg.haptic('impact');
        addSheet(true);
      });
      goalsSec.appendChild(pickBtn);

      if (!goals.length) {
        goalsSec.appendChild(ui.el('div', 'page-sub',
          'Цель — конкретная коллекция, к стоимости которой вы приближаетесь. ' +
          'Разница считается точно: floor цели минус оценка вашего владения.'));
        return;
      }

      goals.forEach(function (goal) {
        var g = floors ? floors[goal.slug] : null;
        var target = g && g.floor_ton != null ? g.floor_ton : null;
        goalsSec.appendChild(goalCard(goal, g, target, ownedTotal));
      });
    }

    function goalCard(goal, g, target, ownedTotal) {
      var m = null;
      var card = ui.el('div', 'goal-card');
      var head = ui.el('div', 'gc-head');
      head.appendChild(G.images.make(g ? g.image : (goal.image || ''), goal.slug, goal.name))
        .classList.add('gc-img');
      head.appendChild(ui.el('div', 'gc-title',
        '<div class="gn">' + esc(g ? g.name : (goal.name || goal.slug)) + '</div>' +
        '<div class="gt">floor цели ' + (target != null ? '<b class="mono">' + ui.fmtPrice(target) + '</b>' + G.brand() : '—') + '</div>'));
      var del = ui.el('button', 'fav-del', G.icons('trash'));
      del.setAttribute('aria-label', 'Снять цель');
      del.addEventListener('click', function () {
        G.tg.haptic('impact');
        G.store.removeGoal(goal.slug);
        ui.toast('Цель снята');
        render(root);
      });
      head.appendChild(del);
      card.appendChild(head);

      if (target == null) {
        card.appendChild(ui.el('div', 'gc-note',
          'Коллекция недоступна в живых данных — разница будет рассчитана, ' +
          'когда источник вернёт floor.'));
      } else {
        var diff = target - ownedTotal;
        var ratio = ownedTotal > 0 ? ownedTotal / target : 0;
        var pct = Math.round(Math.min(1, Math.max(0, ratio)) * 100);
        var prog = ui.el('div', 'gc-progress',
          '<div class="gp-track"><i style="width:' + pct + '%"></i></div>' +
          '<div class="gp-row"><span class="gp-pct mono">' + pct + '%</span><span class="gp-diff">' +
          (diff > 0
            ? 'разница <b class="mono">' + ui.fmtNum(diff) + '</b>' + G.brand()
            : 'цель перекрыта по стоимости<b class="mono" style="color:var(--green)"> +' + ui.fmtNum(-diff) + '</b>' + G.brand()) +
          '</span></div>');
        card.appendChild(prog);
      }

      /* пути получения: точные, детерминированные */
      var paths = ui.el('div', 'gc-paths');
      paths.appendChild(ui.el('div', 'gp-lbl', 'Пути получения'));
      var pRow = ui.el('div', 'gp-actions');
      var buy = ui.el('button', 'path-chip', G.icons('external') + 'Купить в Telegram');
      buy.addEventListener('click', function () {
        G.tg.haptic('selection');
        window.open(G.tgLink(goal.slug), '_blank');
      });
      pRow.appendChild(buy);
      var page = ui.el('button', 'path-chip', G.icons('chart') + 'Страница подарка');
      page.addEventListener('click', function () {
        G.tg.haptic('selection');
        G.app.go('gift/' + goal.slug);
      });
      pRow.appendChild(page);
      paths.appendChild(pRow);

      /* в каких наборах встречается предмет — из живых данных кейсов */
      var caseChips = ui.el('div', 'gp-cases');
      G.api.cases(TAG).then(function (cd) {
        (cd.cases || []).forEach(function (c) {
          var has = (c.items || []).some(function (it) { return it.slug === goal.slug; });
          if (!has) return;
          var meta = G.caseMeta[c.id] || { accent: 'var(--accent)' };
          var chip = ui.el('button', 'case-chip');
          chip.style.setProperty('--ca', meta.accent);
          chip.innerHTML = '<span class="cc-dot"></span>Содержится в «' + esc(c.name) + '»';
          chip.addEventListener('click', function () {
            G.tg.haptic('selection');
            G.app.go('case/' + c.id);
          });
          caseChips.appendChild(chip);
        });
        if (!caseChips.children.length) caseChips.remove();
      }).catch(function () { caseChips.remove(); });
      paths.appendChild(caseChips);
      card.appendChild(paths);

      /* трекинг: отметить приобретённой */
      var done = ui.el('button', 'btn ghost accent', G.icons('check') + 'Отметить приобретённой');
      done.addEventListener('click', function () {
        G.tg.haptic('impact');
        G.store.completeGoal(g || { slug: goal.slug, name: goal.name, image: goal.image });
        ui.toast('Цель закрыта — предмет отмечен как ваш');
        render(root);
      });
      card.appendChild(done);
      return card;
    }

    /* ---------- шит добавления: поиск по живому каталогу ---------- */
    function addSheet(goalsMode) {
      ui.sheet(function (head, box, closeSheet) {
        head.appendChild(ui.el('div', 'sheet-title',
          goalsMode ? 'Выбрать цель' : 'Отметить предмет'));
        var search = ui.el('div', 'search',
          G.icons('search', 's-ic') + '<input type="search" placeholder="Поиск коллекции…" ' +
          'autocomplete="off" enterkeyhint="search">');
        box.appendChild(search);
        var input = search.querySelector('input');
        var results = ui.el('div', 'sheet-results');
        box.appendChild(results);
        var timer = null;

        function run(q) {
          G.api.gifts({ search: q, sort: 'floor_desc', page: 1, limit: 12 }, 'sheet')
            .then(function (d) {
              results.innerHTML = '';
              (d.items || []).slice(0, 8).forEach(function (g) {
                var row = ui.el('button', 'sheet-row');
                row.appendChild(G.images.make(g.image, g.slug, g.name)).classList.add('sr-img');
                row.appendChild(ui.el('div', 'sr-body',
                  '<div class="sr-name">' + esc(g.name) + '</div>' +
                  '<div class="sr-sub mono">' + ui.fmtPrice(g.floor_ton) + '</div>'));
                var marked = goalsMode ? G.store.hasGoal(g.slug) : G.store.hasOwned(g.slug);
                var ck = ui.el('span', 'sr-ck' + (marked ? ' on' : ''), G.icons(marked ? 'check' : 'plus'));
                row.appendChild(ck);
                row.addEventListener('click', function () {
                  G.tg.haptic('impact');
                  if (goalsMode) {
                    if (G.store.hasGoal(g.slug)) { G.store.removeGoal(g.slug); ck.innerHTML = G.icons('plus'); ck.classList.remove('on'); }
                    else { G.store.addGoal(g); ck.innerHTML = G.icons('check'); ck.classList.add('on'); }
                  } else {
                    var on = G.store.toggleOwned(g);
                    ck.innerHTML = G.icons(on ? 'check' : 'plus');
                    ck.classList.toggle('on', on);
                  }
                  /* страница за шитом пересчитывается сразу — прогресс живой */
                  render(root);
                });
                results.appendChild(row);
              });
              if (!(d.items || []).length) {
                results.appendChild(ui.el('div', 'page-sub',
                  'Ничего не найдено по запросу «' + esc(q) + '».'));
              }
            }).catch(function (e) {
              if (e && e.aborted) return;
              results.innerHTML = '';
              results.appendChild(ui.el('div', 'page-sub', 'Поиск недоступен: ' + esc(e.message || 'сеть')));
            });
        }
        run('');
        input.addEventListener('input', function () {
          clearTimeout(timer);
          timer = setTimeout(function () { run(input.value.trim()); }, 250);
        });
      });
    }
  }

  function destroy() { G.api.cancel(TAG); }

  G.pages = G.pages || {};
  G.pages.collection = { render: render, destroy: destroy };
})(window.GIFTUM = window.GIFTUM || {});
