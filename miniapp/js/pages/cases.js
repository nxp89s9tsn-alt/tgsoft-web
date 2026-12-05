/* GIFTUM — «Кейсы»: восстановленный игровой раздел v4 на живых данных.
   Пулы кейсов и веса — оригинальные (из Git history); стоимость предметов —
   живой floor Portals; цена кейса = EV / 0.97 и обновляется каждые 60 минут.
   Открытие: provably fair roll на сервере + анимация рулетки на клиенте.
   Демонстрационный режим: демо-очки без денежной стоимости. */
(function (G) {
  'use strict';
  var ui = G.ui, esc = G.ui.esc;
  var TAG = 'cases';
  var GLOW = { sweet: 'c-green', street: 'c-accent', hours: 'c-silver',
               signs: 'c-purple', durov: 'c-gold', legend: 'c-red' };

  var barRef = null;

  function render(root) {
    root.innerHTML = '';
    G.api.cancel(TAG);

    root.appendChild(ui.el('div', 'page-sub',
      'Демонстрационные кейсы с настоящими коллекциями. Стоимость = живой floor ' +
      'содержимого (EV / 0.97) и обновляется вместе с рынком каждые 60 минут.'));

    barRef = G.game.balanceBar();
    root.appendChild(barRef);

    var grid = ui.el('div', 'case-grid');
    for (var i = 0; i < 6; i++) grid.appendChild(ui.el('div', 'skeleton sk-card'));
    root.appendChild(grid);

    var histSec = ui.el('div', 'section');
    root.appendChild(histSec);

    G.api.cases(TAG).then(function (d) {
      grid.innerHTML = '';
      (d.cases || []).forEach(function (c, i) { grid.appendChild(caseCard(c, i)); });
      renderHistory(histSec);
    }).catch(function (e) {
      if (e && e.aborted) return;
      grid.innerHTML = '';
      grid.appendChild(ui.emptyState('warn', 'Кейсы недоступны',
        (e && e.message) || 'Сервер не отвечает',
        { label: 'Повторить', onClick: function () { render(root); } }));
    });

    function caseCard(c, i) {
      var card = ui.el('button', 'case-card ' + (GLOW[c.id] || 'c-accent'));
      card.style.animationDelay = Math.min(i * 40, 240) + 'ms';
      /* коллаж: топ-3 содержимого по стоимости (реальные изображения) */
      var top = (c.items || []).slice().sort(function (a, b) { return b.points - a.points; }).slice(0, 3);
      var collage = ui.el('div', 'case-collage');
      top.forEach(function (it) {
        collage.appendChild(G.images.make(it.image, it.slug, it.name));
      });
      card.appendChild(collage);
      card.appendChild(ui.el('div', 'case-name', esc(c.name)));
      card.appendChild(ui.el('div', 'case-meta',
        c.items_count + ' предметов · live ' + Math.round((c.live_ratio || 0) * 100) + '%'));
      card.appendChild(ui.el('div', 'case-price',
        ui.fmtPrice(c.price) + '<span style="font-size:8.5px;color:var(--text-3)">очков</span>'));
      card.addEventListener('click', function () {
        G.tg.haptic('impact');
        caseSheet(c);
      });
      return card;
    }

    function renderHistory(sec) {
      sec.innerHTML = '';
      var rows = G.store.eco().history.filter(function (h) { return h.kind === 'case'; });
      sec.appendChild(ui.el('div', 'sec-head', '<div class="sec-title">История открытий</div>' +
        '<span class="sec-count">' + rows.length + '</span>'));
      if (!rows.length) {
        sec.appendChild(ui.el('div', 'page-sub',
          'Здесь появятся открытые кейсы с полученными предметами.'));
        return;
      }
      var tl = ui.el('div');
      rows.slice(0, 8).forEach(function (h) { tl.appendChild(G.game.historyRow(h)); });
      sec.appendChild(tl);
    }
  }

  /* ---------- шит кейса: состав, шансы, кнопка открытия ---------- */
  function caseSheet(c) {
    ui.sheet(function (head, box, closeSheet) {
      head.appendChild(ui.el('div', 'sheet-title', 'Кейс «' + esc(c.name) + '»'));
      head.appendChild(ui.el('span', 'cs-price',
        '<b class="mono">' + ui.fmtPrice(c.price) + '</b> очков'));

      var stats = ui.el('div', 'cs-stats');
      stats.appendChild(stat('EV', ui.fmtPrice(c.ev)));
      stats.appendChild(stat('RTP', Math.round(c.rtp * 100) + '%'));
      stats.appendChild(stat('P ≥ цены', Math.round(c.p_win * 100) + '%'));
      box.appendChild(stats);
      box.appendChild(ui.el('div', 'page-sub',
        'Цена = EV(live floor) / 0.97. Шансы из восстановленных весов пула; ' +
        'результат фиксируется на сервере sha256-хешем до анимации.'));

      var list = ui.el('div', 'cs-list');
      (c.items || []).forEach(function (it) {
        var row = ui.el('div', 'cs-row');
        row.appendChild(G.images.make(it.image, it.slug, it.name)).classList.add('cs-img');
        row.appendChild(ui.el('div', 'cs-body',
          '<div class="cs-name">' + esc(it.name) + ' ' + G.game.rarityChip(it.rarity) + '</div>' +
          '<div class="cs-bar"><i style="width:' + Math.max(2, Math.min(100, it.chance * 100)) + '%"></i></div>'));
        row.appendChild(ui.el('div', 'cs-right',
          '<div class="cs-pts mono">' + ui.fmtPrice(it.points) + '</div>' +
          '<div class="cs-chance">' + (it.chance * 100).toFixed(2).replace('.', ',') + '%</div>'));
        row.addEventListener('click', function () {
          G.components.giftSheet(it.slug, {});
        });
        list.appendChild(row);
      });
      box.appendChild(list);

      var openBtn = ui.el('button', 'btn', G.icons('box') + 'Открыть за ' + ui.fmtPrice(c.price));
      var busy = false;
      openBtn.addEventListener('click', function () {
        if (busy) return;
        if (G.store.balance() < c.price) {
          ui.toast('Недостаточно демо-очков: пополните ежедневным бонусом или продайте предметы', true);
          return;
        }
        busy = true;
        openBtn.disabled = true;
        openBtn.innerHTML = '<div class="spinner"></div>';
        var seed = Math.random().toString(36).slice(2, 10);
        G.api.caseOpen(c.id, seed, TAG).then(function (res) {
          closeSheet();
          openRoulette(c, res);
        }).catch(function (e) {
          busy = false;
          openBtn.disabled = false;
          openBtn.innerHTML = G.icons('box') + 'Открыть за ' + ui.fmtPrice(c.price);
          ui.toast('Открытие не удалось: ' + (e && e.message || 'сеть'), true);
        });
      });
      box.appendChild(openBtn);

      function stat(k, v) {
        return ui.el('div', 'cs-stat', '<div class="k">' + k + '</div><div class="v mono">' + v + '</div>');
      }
    });
  }

  /* ---------- анимация открытия: горизонтальная рулетка ---------- */
  function openRoulette(c, res) {
    var ovl = ui.el('div', 'rou-ovl');
    var title = ui.el('div', 'rou-title', 'Открываем кейс «' + esc(c.name) + '»…');
    ovl.appendChild(title);

    var win = ui.el('div', 'rou-window');
    win.appendChild(ui.el('div', 'rou-marker'));
    var strip = ui.el('div', 'rou-strip');
    win.appendChild(strip);
    ovl.appendChild(win);
    document.body.appendChild(ovl);

    var items = c.items || [];
    if (!items.length) { ovl.remove(); return; }
    var CELL = 96; // 88px + gap 8

    /* заполняем ленту визуальными выпадениями по шансам; победитель — на позиции 45 */
    var rand = function () {
      var r = Math.random(), acc = 0;
      for (var i = 0; i < items.length; i++) {
        acc += items[i].chance;
        if (r <= acc) return items[i];
      }
      return items[items.length - 1];
    };
    var WIN_AT = 45;
    var seq = [];
    for (var i = 0; i < 52; i++) seq.push(i === WIN_AT ? res.item : rand());
    seq.forEach(function (it) {
      var cell = ui.el('div', 'rou-cell' + (it.id === res.item.id ? ' win' : ''));
      var imgWrap = G.images.make(it.image, it.slug, it.name);
      cell.appendChild(imgWrap);
      cell.appendChild(ui.el('span', null, esc(it.name)));
      strip.appendChild(cell);
    });

    /* ждем загрузку победителя, затем крутим: easing cubic-out ~5.4s */
    var offset = WIN_AT * CELL + CELL / 2 - win.clientWidth / 2 + (Math.random() * 30 - 15);
    setTimeout(function () {
      strip.style.transition = 'transform 5.4s cubic-bezier(.12,.72,.18,1)';
      strip.style.transform = 'translateX(' + (-offset) + 'px)';
      tickHaptic();
    }, 350);

    function tickHaptic() {
      var t0 = Date.now();
      var last = -1;
      (function step() {
        var t = (Date.now() - t0) / 5400;
        if (t >= 1) return;
        var e = 1 - Math.pow(1 - t, 3);
        var cellNow = Math.floor(e * offset / CELL);
        if (cellNow !== last) { last = cellNow; G.tg.haptic('impact'); }
        requestAnimationFrame(step);
      })();
    }

    setTimeout(function () {
      ovl.remove();
      applyResult(c, res);
    }, 350 + 5400 + 260);
  }

  /* ---------- результат: начисление (демо) + экран с реальным NFT ---------- */
  function applyResult(c, res) {
    var item = res.item;
    G.store.ecoHistory('case', 'Кейс «' + res.case.name + '»',
      'получен ' + item.name, -res.case.price_at_open, null);
    G.store.taskTick('cases');
    G.store.invAdd({ slug: item.slug, name: item.name, image: item.image,
      points: item.points, rarity: item.rarity, from: 'case' });
    G.tg.haptic('impact');

    var ratio = res.case.price_at_open > 0 ? item.points / res.case.price_at_open : null;
    G.game.resultOverlay(item, {
      title: 'Выпало из кейса',
      lines: ratio ? [
        'Кейс: ' + ui.fmtPrice(res.case.price_at_open) + ' очков',
        ratio >= 1 ? '<b style="color:var(--green)">×' + ratio.toFixed(2) + ' к цене кейса</b>'
                   : '×' + ratio.toFixed(2) + ' к цене кейса'
      ] : [],
      proof: res.proof
    }, function () {
      G.app.go('cases', true);
    });
    var v = G.game.verifyBlock(res.proof, 'Итог: roll ' + res.proof.roll.toFixed(6) +
      ' → взвешенный выбор по пулу кейса.');
    if (v) document.querySelector('.res-card').appendChild(v);
  }

  function destroy() {
    G.api.cancel(TAG);
    if (barRef && barRef._off) barRef._off();
    barRef = null;
  }

  G.pages = G.pages || {};
  G.pages.cases = { render: render, destroy: destroy };
})(window.GIFTUM = window.GIFTUM || {});
