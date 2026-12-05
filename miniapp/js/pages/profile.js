/* GIFTUM — «Профиль»: Telegram-профиль, настройки интерфейса, локальная
   активность, статус источников данных. */
(function (G) {
  'use strict';
  var ui = G.ui, esc = G.ui.esc;
  var TAG = 'profile';

  function render(root) {
    root.innerHTML = '';
    G.api.cancel(TAG);

    /* --- карточка пользователя --- */
    var tgUser = G.tg.data().user;
    var card = ui.el('div', 'profile-card');
    var wrap = ui.el('div');
    root.appendChild(wrap);

    G.api.me(TAG).then(function (r) {
      wrap.innerHTML = '';
      wrap.appendChild(userCard(r.user, true, 'Подпись initData проверена на сервере'));
    }).catch(function (e) {
      wrap.innerHTML = '';
      if (e && e.aborted) return;
      if (tgUser) {
        wrap.appendChild(userCard(tgUser, false,
          e.status === 503 ? 'Локально: сервер не может проверить подпись (BOT_TOKEN не настроен)'
                           : 'Локально: откройте через бота для серверной проверки'));
      } else {
        wrap.appendChild(ui.el('div', 'info-block',
          '<div class="ic">' + G.icons('info') + '</div><div>' +
          '<div class="t">Профиль Telegram недоступен</div>' +
          '<div class="d">Приложение открыто вне Telegram. Запустите его кнопкой «ОТКРЫТЬ GIFTUM» в боте — ' +
          'здесь появятся аватар и имя.</div></div>'));
      }
    });

    function userCard(u, verified, note) {
      var c = ui.el('div', 'profile-card');
      if (u.photo_url) {
        var img = document.createElement('img');
        img.className = 'avatar'; img.src = u.photo_url; img.alt = '';
        img.referrerPolicy = 'no-referrer';
        c.appendChild(img);
      } else {
        var n = [u.first_name, u.last_name].filter(Boolean).join(' ') || '?';
        c.appendChild(ui.el('div', 'avatar-ph', esc(n.trim().slice(0, 1).toUpperCase())));
      }
      c.appendChild(ui.el('div', null,
        '<div class="p-name">' + esc([u.first_name, u.last_name].filter(Boolean).join(' ') || 'Пользователь') +
        (verified ? ' <span class="ok">' + G.icons('verified') + '</span>' : '') + '</div>' +
        '<div class="p-tag">' + esc(u.username ? '@' + u.username : 'id ' + u.id) + '</div>' +
        '<div class="p-note">' + esc(note) + '</div>'));
      return c;
    }

    /* --- баланс и разделы (сохранённые страницы + игровой слой) --- */
    var eco = G.store.eco();
    var ecoSec = ui.el('div', 'section');
    ecoSec.appendChild(ui.el('div', 'sec-head', '<div class="sec-title">Кошелёк демо-очков</div>'));
    var mWrap = ui.el('div', 'metrics');
    mWrap.appendChild(ui.el('div', 'metric',
      '<div class="k">Баланс</div><div class="v">' + ui.fmtNum(eco.balance) + '</div>' +
      '<div class="s">демо-очков · без денежной стоимости</div>'));
    mWrap.appendChild(ui.el('div', 'metric',
      '<div class="k">Инвентарь</div><div class="v">' + eco.inventory.length + '</div>' +
      '<div class="s">предметов из кейсов/апгрейдов</div>'));
    ecoSec.appendChild(mWrap);
    root.appendChild(ecoSec);

    var navSec = ui.el('div', 'section');
    navSec.appendChild(ui.el('div', 'sec-head', '<div class="sec-title">Разделы</div>'));
    [
      ['home', 'home', 'Рынок', 'живой каталог 125 коллекций Portals'],
      ['gifts', 'gift', 'Мои подарки', 'инвентарь с оценкой по floor'],
      ['favorites', 'star', 'Избранное', 'коллекции под наблюдением цены']
    ].forEach(function (p) {
      var row = ui.el('button', 'setting-row',
        G.icons(p[1]) + '<span>' + p[2] + '<span class="sub">' + p[3] + '</span></span>' +
        '<svg class="chev" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">' +
        '<path d="m9 6 6 6-6 6"/></svg>');
      row.addEventListener('click', function () { G.tg.haptic('selection'); G.app.go(p[0]); });
      navSec.appendChild(row);
    });
    root.appendChild(navSec);

    /* --- настройки --- */
    var setSec = ui.el('div', 'section');
    setSec.appendChild(ui.el('div', 'sec-head', '<div class="sec-title">Настройки</div>'));
    var s = G.store.settings();

    var curRow = ui.el('button', 'setting-row',
      G.icons('layers') + '<span>Единица цен<span class="sub">только отображение; конверсии без реального курса не выполняются</span></span>' +
      '<span class="mono">' + esc(s.currency.toUpperCase()) + '</span>');
    curRow.addEventListener('click', function () { G.app.showCurrencyMenu(curRow); });
    setSec.appendChild(curRow);

    var animRow = ui.el('div', 'setting-row',
      G.icons('sparkle') + '<span>Анимации<span class="sub">микроанимации интерфейса</span></span>' +
      '<span class="toggle' + (s.animations ? ' on' : '') + '"></span>');
    animRow.addEventListener('click', function () {
      G.tg.haptic('selection');
      var on = !G.store.settings().animations;
      G.store.setSetting('animations', on);
      animRow.querySelector('.toggle').classList.toggle('on', on);
    });
    setSec.appendChild(animRow);
    root.appendChild(setSec);

    /* --- активность (локальная, реальная) --- */
    var actSec = ui.el('div', 'section');
    actSec.appendChild(ui.el('div', 'sec-head', '<div class="sec-title">Активность</div>' +
      '<span class="sec-count">локальная</span>'));
    var acts = G.store.activity();
    if (!acts.length) {
      actSec.appendChild(ui.el('div', 'page-sub',
        'Здесь появятся ваши действия: просмотры коллекций, добавления в избранное. ' +
        'История хранится только на этом устройстве.'));
    } else {
      var tl = ui.el('div', 'timeline');
      acts.slice(0, 10).forEach(function (a) {
        var icon = a.type === 'add_fav' ? 'star' : a.type === 'remove_fav' ? 'trash' : 'search';
        var label = a.type === 'add_fav' ? 'Добавлено в избранное'
          : a.type === 'remove_fav' ? 'Удалено из избранного' : 'Просмотр коллекции';
        tl.appendChild(ui.el('div', 'tl-row',
          '<div class="tl-ic">' + G.icons(icon) + '</div>' +
          '<div class="tl-body"><div class="tl-act">' + esc(label) +
          (a.name ? ' · ' + esc(a.name) : '') + '</div>' +
          '<div class="tl-time">' + esc(ui.timeAgo(a.t)) + '</div></div>'));
      });
      actSec.appendChild(tl);
    }
    root.appendChild(actSec);

    /* --- источники данных --- */
    var srcSec = ui.el('div', 'section');
    srcSec.appendChild(ui.el('div', 'sec-head', '<div class="sec-title">Источники данных</div>'));
    var srcList = ui.el('div', 'src-list');
    srcList.appendChild(ui.el('div', 'skeleton sk-row'));
    srcSec.appendChild(srcList);
    root.appendChild(srcSec);

    var syncSec = ui.el('div', 'section');
    root.appendChild(syncSec);

    G.api.sources(TAG).then(function (d) {
      srcList.innerHTML = '';
      (d.sources || []).forEach(function (src) {
        srcList.appendChild(ui.el('div', 'src-row',
          '<span class="dot ' + esc(src.status) + '"></span>' +
          '<div style="flex:1;min-width:0"><div style="font-weight:600">' + esc(src.name) +
          ' · ' + esc(kindLabel(src.kind)) + '</div>' +
          (src.detail ? '<div class="d">' + esc(src.detail) + '</div>' : '') + '</div>' +
          '<span class="mono" style="font-size:10px;color:var(--text-3)">' +
          esc(src.updated_at ? ui.timeAgo(src.updated_at) : statusLabel(src.status)) + '</span>'));
      });
      var sync = d.sync || {};
      syncSec.appendChild(ui.el('div', 'sync-bar' + (sync.stale ? ' warn' : ''),
        '<span class="dot"></span><span>' +
        (sync.last_sync_at ? 'Последняя синхронизация: ' + esc(ui.timeAgo(sync.last_sync_at)) : 'Выполняется…') +
        '</span><span class="right">интервал 60 мин</span>'));
    }).catch(function (e) {
      if (e && e.aborted) return;
      srcList.innerHTML = '';
      srcList.appendChild(ui.emptyState('warn', 'Статусы недоступны', (e && e.message) || ''));
    });

    root.appendChild(ui.el('div', 'foot-note',
      'GIFTUM v5 · данные Portals · обновление floor каждые 60 минут'));
  }

  function kindLabel(k) {
    return k === 'primary' ? 'основной' : k === 'fallback' ? 'фолбэк' : 'отключён';
  }
  function statusLabel(st) {
    return { ok: 'ok', stale: 'устарел', down: 'недоступен', disabled: 'отключён' }[st] || st;
  }

  function destroy() { G.api.cancel(TAG); }

  G.pages = G.pages || {};
  G.pages.profile = { render: render, destroy: destroy };
})(window.GIFTUM = window.GIFTUM || {});
