/* GIFTUM — «Контракты»: восстановленная механика v4.
   Сжигает 3–5 предметов инвентаря, выдаёт один живой предмет из ценового
   коридора вокруг средней стоимости: 50% (0.30–0.75x), 38% (0.75–1.45x),
   12% (1.45–2.80x). Тир и позиция в коридоре — provably fair roll на сервере.
   Демонстрационный режим: демо-очки, без реальных денег. */
(function (G) {
  'use strict';
  var ui = G.ui, esc = G.ui.esc;
  var TAG = 'contracts';

  var state = { sel: {} };   // invId -> item
  var barRef = null;

  function render(root) {
    root.innerHTML = '';
    G.api.cancel(TAG);
    state.sel = {};

    root.appendChild(ui.el('div', 'page-sub',
      'Соберите контракт из 3–5 предметов: они сгорают, а взамен выпадает один предмет ' +
      'из коридора вокруг их средней стоимости (0.30x–2.80x). Исход фиксирует sha256 на сервере.'));

    barRef = G.game.balanceBar();
    root.appendChild(barRef);

    var sumBox = ui.el('div', 'up-diff c-sum hidden');
    root.appendChild(sumBox);

    var mergeBtn = ui.el('button', 'btn', G.icons('layers') + 'Собрать контракт');
    mergeBtn.disabled = true;
    mergeBtn.addEventListener('click', doContract);
    root.appendChild(mergeBtn);

    var sec = ui.el('div', 'section');
    sec.appendChild(ui.el('div', 'sec-head',
      '<div class="sec-title">Предметы инвентаря</div><span class="sec-count" id="c-count"></span>'));
    var grid = ui.el('div', 'c-grid');
    sec.appendChild(grid);
    root.appendChild(sec);

    var histSec = ui.el('div', 'section');
    root.appendChild(histSec);

    var inv = G.store.eco().inventory;
    if (!inv.length) {
      grid.appendChild(ui.emptyState('box', 'Инвентарь пуст',
        'Контракты собираются из предметов, полученных в кейсах, апгрейдах и контрактах.',
        { label: 'К кейсам', onClick: function () { G.app.go('cases'); } }));
    } else {
      inv.forEach(function (it) { grid.appendChild(itemCard(it)); });
    }
    var cnt = document.getElementById('c-count');
    if (cnt) cnt.textContent = 'выбрано 0 / 5';
    renderHistory();

    function itemCard(it) {
      var card = ui.el('button', 'pick-card');
      card.appendChild(G.images.make(it.image, it.slug, it.name));
      card.appendChild(ui.el('div', 'pick-name', esc(it.name)));
      card.appendChild(ui.el('div', 'pick-price', ui.fmtPrice(it.points)));
      var check = ui.el('span', 'c-check', G.icons('check'));
      card.appendChild(check);
      card.addEventListener('click', function () {
        G.tg.haptic('selection');
        if (state.sel[it.id]) {
          delete state.sel[it.id];
          card.classList.remove('sel');
        } else {
          if (Object.keys(state.sel).length >= 5) { ui.toast('Максимум 5 предметов', true); return; }
          state.sel[it.id] = it;
          card.classList.add('sel');
        }
        refresh();
      });
      return card;
    }

    function refresh() {
      var n = Object.keys(state.sel).length, total = 0;
      Object.keys(state.sel).forEach(function (k) { total += state.sel[k].points; });
      var cnt = document.getElementById('c-count');
      if (cnt) cnt.textContent = 'выбрано ' + n + ' / 5';
      mergeBtn.disabled = n < 3;
      mergeBtn.innerHTML = G.icons('layers') +
        (n < 3 ? 'Выберите ещё ' + (3 - n) : 'Собрать контракт · ' + ui.fmtPrice(total));
      sumBox.classList.toggle('hidden', n < 3);
      if (n >= 3) {
        var avg = total / n;
        sumBox.innerHTML =
          '<div class="ud-box"><div class="ud-lbl">Средняя стоимость</div>' +
          '<div class="ud-val mono">' + ui.fmtPrice(avg) + '</div></div>' +
          '<div class="ud-arrow">' + G.icons('bolt') + '</div>' +
          '<div class="ud-box"><div class="ud-lbl">Коридор результата</div>' +
          '<div class="ud-val mono">' + ui.fmtPrice(avg * 0.3) + ' – ' + ui.fmtPrice(avg * 2.8) + '</div></div>' +
          '<div class="ud-box"><div class="ud-lbl">Шансы тиров</div>' +
          '<div class="ud-val" style="font-size:10px">50% · 38% · 12%</div></div>';
      }
    }

    function doContract() {
      var slugs = Object.keys(state.sel).map(function (k) { return state.sel[k].slug; });
      if (slugs.length < 3) return;
      var items = Object.keys(state.sel).map(function (k) { return state.sel[k]; });
      mergeBtn.disabled = true;
      mergeBtn.innerHTML = '<div class="spinner"></div>';
      var seed = Math.random().toString(36).slice(2, 10);
      G.api.contractRoll({ slugs: slugs, client_seed: seed }, TAG)
        .then(function (res) {
          var result = Object.assign({}, res.result, {
            rarity: rarityOf(res.result.floor_ton),
            points: res.result.floor_ton
          });
          items.forEach(function (it) { G.store.invRemove(it.id); });
          var rec = G.store.invAdd({ slug: result.slug, name: result.name,
            image: result.image, points: result.floor_ton, rarity: result.rarity,
            from: 'contract' });
          G.store.ecoHistory('contract', 'Контракт собран',
            items.length + ' предметов → ' + result.name, 0, rec);
          G.store.taskTick('contracts');
          G.tg.haptic('impact');
          G.game.resultOverlay(result, {
            title: 'Результат контракта',
            lines: [
              'Сожжено предметов: ' + res.input_count + ' на ' + ui.fmtPrice(res.input_value),
              '×' + res.multiplier + ' к средней стоимости'
            ]
          }, function () { G.app.go('contracts', true); });
          var card = document.querySelector('.res-card');
          var v = G.game.verifyBlock(res.proof,
            'Коридор: ' + ui.fmtPrice(res.band[0]) + ' – ' + ui.fmtPrice(res.band[1]) +
            ' (тир по roll: 50%/38%/12%).');
          if (v && card) card.appendChild(v);
        })
        .catch(function (e) {
          ui.toast('Контракт не удался: ' + (e && e.message || 'сеть'), true);
        })
        .finally(function () {
          mergeBtn.disabled = false;
          refresh();
        });
    }

    function renderHistory() {
      histSec.innerHTML = '';
      var rows = G.store.eco().history.filter(function (h) { return h.kind === 'contract'; });
      histSec.appendChild(ui.el('div', 'sec-head', '<div class="sec-title">История контрактов</div>' +
        '<span class="sec-count">' + rows.length + '</span>'));
      if (!rows.length) {
        histSec.appendChild(ui.el('div', 'page-sub', 'Собранные контракты появятся здесь.'));
        return;
      }
      var tl = ui.el('div');
      rows.slice(0, 8).forEach(function (h) { tl.appendChild(G.game.historyRow(h)); });
      histSec.appendChild(tl);
    }
  }

  function rarityOf(floor) {
    if (floor == null) return 'rare';
    if (floor >= 800) return 'mythic';
    if (floor >= 150) return 'legendary';
    if (floor >= 40) return 'epic';
    if (floor >= 10) return 'rare';
    return 'common';
  }

  function destroy() {
    G.api.cancel(TAG);
    if (barRef && barRef._off) barRef._off();
    barRef = null;
  }

  G.pages = G.pages || {};
  G.pages.contracts = { render: render, destroy: destroy };
})(window.GIFTUM = window.GIFTUM || {});
