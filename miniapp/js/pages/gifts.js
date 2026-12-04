/* GIFTUM — «Мои подарки»: подарки пользователя.
   Честный раздел: персональный инвентарь требует авторизованного доступа к
   данным маркетплейса/блока. Пока источник не подключён — показываем точную
   причину, проверку Telegram-аутентификации и быстрый доступ к избранному.
   Никаких синтетических списков. */
(function (G) {
  'use strict';
  var ui = G.ui, esc = G.ui.esc;
  var TAG = 'gifts';

  function render(root) {
    root.innerHTML = '';
    G.api.cancel(TAG);

    root.appendChild(ui.el('div', 'page-sub',
      'Ваши коллекционные подарки: список и карточки с живой оценкой стоимости.'));

    /* статус Telegram-аутентификации */
    var authWrap = ui.el('div');
    authWrap.appendChild(ui.el('div', 'skeleton sk-row'));
    root.appendChild(authWrap);

    G.api.me(TAG).then(function (r) {
      authWrap.innerHTML = '';
      authWrap.appendChild(authCard(r.user, true));
    }).catch(function (e) {
      authWrap.innerHTML = '';
      if (e && e.aborted) return;
      if (e && e.status === 503) {
        authWrap.appendChild(ui.el('div', 'info-block warn',
          '<div class="ic">' + G.icons('warn') + '</div><div>' +
          '<div class="t">Серверная проверка Telegram недоступна</div>' +
          '<div class="d">' + esc(e.message) + ' Данные профиля показываются локально в разделе «Профиль».</div></div>'));
      } else {
        authWrap.appendChild(ui.el('div', 'info-block',
          '<div class="ic">' + G.icons('info') + '</div><div>' +
          '<div class="t">Откройте приложение через бота</div>' +
          '<div class="d">Telegram initData не обнаружен: персональные разделы требуют запуска из Telegram («ОТКРЫТЬ GIFTUM» в боте).</div></div>'));
      }
    });

    /* инвентарь: точное состояние источника */
    var inv = ui.el('div', 'section');
    inv.appendChild(ui.el('div', 'sec-head', '<div class="sec-title">Инвентарь</div>'));
    inv.appendChild(ui.el('div', 'info-block',
      '<div class="ic">' + G.icons('info') + '</div><div>' +
      '<div class="t">Источник инвентаря ещё не подключён</div>' +
      '<div class="d">Перечень ваших подарков живёт в блокчейне TON и на маркетплейсах. ' +
      'Публичный API Portals не отдаёт инвентарь пользователя: нужна авторизация маркетплейса ' +
      '(tma-токен) или TON-кошелёк. Когда источник будет подключён, здесь появятся ваши подарки ' +
      'с живой оценкой по floor. Сейчас показывать выдуманный список запрещено — поэтому раздел пуст, ' +
      'и это указано прямо.</div></div>'));
    root.appendChild(inv);

    /* быстрый переход к избранному */
    var favCount = Object.keys(G.store.favorites()).length;
    var sec = ui.el('div', 'section');
    sec.appendChild(ui.el('div', 'sec-head', '<div class="sec-title">Следить за стоимостью</div>'));
    var b = ui.el('button', 'btn ghost accent',
      G.icons('star') + 'Избранное' + (favCount ? ' · ' + favCount : ''));
    b.addEventListener('click', function () { G.app.go('favorites'); });
    sec.appendChild(b);
    sec.appendChild(ui.el('div', 'page-sub', 'Добавьте коллекции в избранное — раздел покажет ' +
      'изменение floor-цены с момента добавления и историю наблюдений.'));
    root.appendChild(sec);
  }

  function authCard(user, verified) {
    var c = ui.el('div', 'profile-card');
    if (user.photo_url) {
      var img = document.createElement('img');
      img.className = 'avatar'; img.src = user.photo_url; img.alt = '';
      img.referrerPolicy = 'no-referrer';
      c.appendChild(img);
    } else {
      c.appendChild(ui.el('div', 'avatar-ph', esc(initials(user))));
    }
    c.appendChild(ui.el('div', null,
      '<div class="p-name">' + esc(displayName(user)) +
      (verified ? ' <span class="ok">' + G.icons('verified') + '</span>' : '') + '</div>' +
      '<div class="p-tag">' + esc(user.username ? '@' + user.username : 'id ' + user.id) + '</div>' +
      '<div class="p-note">Telegram-подпись initData проверена на сервере</div>'));
    return c;
  }
  function displayName(u) {
    return [u.first_name, u.last_name].filter(Boolean).join(' ') || (u.username || 'Пользователь');
  }
  function initials(u) {
    var n = displayName(u);
    return n.trim().slice(0, 1).toUpperCase() || '?';
  }

  function destroy() { G.api.cancel(TAG); }

  G.pages = G.pages || {};
  G.pages.gifts = { render: render, destroy: destroy };
})(window.GIFTUM = window.GIFTUM || {});
