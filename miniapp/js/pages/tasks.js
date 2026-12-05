/* GIFTUM — «Задания»: ежедневный бонус (серия) + 3 задачи с прогрессом.
   Восстановленный игровой раздел v4; начисления — демо-очки этого устройства.
   Прогресс задач считается из реальных действий (открытия/апгрейды/контракты),
   записанных в store при каждом событии. */
(function (G) {
  'use strict';
  var ui = G.ui, esc = G.ui.esc;
  var TAG = 'tasks';

  /* прозрачные демо-награды (параметры экономики, не рыночные данные) */
  var TASKS = [
    { kind: 'cases', need: 3, reward: 25, title: 'Открыть 3 кейса', icon: 'box' },
    { kind: 'upgrades', need: 1, reward: 25, title: 'Сделать апгрейд', icon: 'target' },
    { kind: 'contracts', need: 1, reward: 40, title: 'Собрать контракт', icon: 'layers' }
  ];

  var barRef = null;

  function render(root) {
    root.innerHTML = '';
    G.api.cancel(TAG);

    root.appendChild(ui.el('div', 'page-sub',
      'Ежедневный бонус за серию входов и задачи с наградами в демо-очках. ' +
      'Прогресс — из ваших реальных действий за сегодня.'));

    barRef = G.game.balanceBar();
    root.appendChild(barRef);

    /* --- ежедневный бонус --- */
    var eco = G.store.eco();
    var bonusCard = ui.el('div', 'bonus-card');
    var claimed = !!eco.lastBonus && eco.lastBonus === new Date().toISOString().slice(0, 10);
    var streak = eco.streak || 0;
    /* если бонус получен вчера — серия продолжится (+10 к базе), иначе начнётся с 50 */
    var nextReward = Math.min(50 + (eco.lastBonus === yesterday() ? streak : 0) * 10, 100);
    bonusCard.appendChild(ui.el('div', 'bc-head',
      G.icons('flame') + '<div><div class="bc-title">Ежедневный бонус</div>' +
      '<div class="bc-sub">серия: ' + streak + ' дн · ' +
      (claimed ? 'получено сегодня' : 'награда сейчас: ' + Math.min(50 + streak * 10, 100) + ' очков') + '</div></div>'));
    var dots = ui.el('div', 'streak');
    for (var i = 1; i <= 7; i++) {
      dots.appendChild(ui.el('div', 'st-day' + (i <= Math.min(streak, 7) ? ' done' : ''),
        G.icons('flame')));
    }
    bonusCard.appendChild(dots);
    var bonusBtn = ui.el('button', 'btn bc-btn',
      claimed ? 'Вернись завтра · +10 очков к серии' : 'Получить ' + nextReward + ' очков');
    if (claimed) bonusBtn.disabled = true;
    bonusBtn.addEventListener('click', function () {
      var r = G.store.dailyBonus();
      if (r.ok) {
        G.tg.haptic('impact');
        ui.toast('+' + r.reward + ' демо-очков · серия ' + r.streak + ' дн');
        render(root);
      } else {
        ui.toast(r.reason, true);
      }
    });
    bonusCard.appendChild(bonusBtn);
    root.appendChild(bonusCard);
    root.appendChild(ui.el('div', 'page-sub',
      'Формула серии: 50 очков + 10 за каждый день серии, максимум 100. Пропуск дня сбрасывает серию.'));

    /* --- задачи --- */
    var sec = ui.el('div', 'section');
    sec.appendChild(ui.el('div', 'sec-head', '<div class="sec-title">Задания дня</div>' +
      '<span class="sec-count">' + new Date().toLocaleDateString('ru-RU') + '</span>'));
    TASKS.forEach(function (t) { sec.appendChild(taskRow(t, root)); });
    root.appendChild(sec);

    /* --- история --- */
    var histSec = ui.el('div', 'section');
    histSec.appendChild(ui.el('div', 'sec-head', '<div class="sec-title">История начислений</div>' +
      '<span class="sec-count">' + eco.history.length + '</span>'));
    if (!eco.history.length) {
      histSec.appendChild(ui.el('div', 'page-sub',
        'Здесь появятся все начисления: кейсы, апгрейды, контракты, бонусы.'));
    } else {
      var tl = ui.el('div');
      eco.history.slice(0, 12).forEach(function (h) { tl.appendChild(G.game.historyRow(h)); });
      histSec.appendChild(tl);
    }
    root.appendChild(histSec);
  }

  function taskRow(t, root) {
    var eco = G.store.eco();
    var n = eco.tasks[t.kind] || 0;
    var claimed = eco.taskClaims[t.kind] === new Date().toISOString().slice(0, 10);
    var done = n >= t.need;
    var row = ui.el('div', 'task-row' + (done && claimed ? ' done' : ''));
    row.appendChild(ui.el('div', 'tl-ic', G.icons(t.icon)));
    row.appendChild(ui.el('div', 't-body',
      '<div class="t-title">' + esc(t.title) + '</div>' +
      '<div class="t-bar"><i style="width:' + Math.min(100, (n / t.need) * 100) + '%"></i></div>' +
      '<div class="t-sub">' + Math.min(n, t.need) + ' / ' + t.need + ' · награда ' + t.reward + ' очков</div>'));
    var claimBtn = ui.el('button', 't-claim',
      claimed ? G.icons('check') + ' Получено' : '+' + t.reward);
    if (claimed || !done) claimBtn.disabled = true;
    claimBtn.addEventListener('click', function () {
      var r = G.store.taskClaim(t.kind, t.reward);
      if (r.ok) {
        G.tg.haptic('impact');
        ui.toast('+' + r.reward + ' демо-очков за «' + t.title + '»');
        render(root);
      } else {
        ui.toast(r.reason, true);
      }
    });
    row.appendChild(claimBtn);
    return row;
  }

  function yesterday() {
    return new Date(Date.now() - 864e5).toISOString().slice(0, 10);
  }

  function destroy() {
    G.api.cancel(TAG);
    if (barRef && barRef._off) barRef._off();
    barRef = null;
  }

  G.pages = G.pages || {};
  G.pages.tasks = { render: render, destroy: destroy };
})(window.GIFTUM = window.GIFTUM || {});
