/* GIFTUM — «Подарки»: инвентарь пользователя (демо) + избранное.
   Инвентарь — предметы, полученные в кейсах/апгрейдах/контрактах на этом
   устройстве (демо-очки). Оценка стоимости — живой floor из единственного
   источника данных; продажа возвращает текущий floor очками (механика v4). */
(function (G) {
  'use strict';
  var ui = G.ui, esc = G.ui.esc;
  var TAG = 'gifts';

  function render(root) {
    root.innerHTML = '';
    G.api.cancel(TAG);

    root.appendChild(ui.el('div', 'page-sub',
      'Ваши предметы из кейсов, апгрейдов и контрактов с живой оценкой по floor.'));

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

    /* --- инвентарь (демо): живая оценка по floor --- */
    var inv = G.store.eco().inventory;
    var invSec = ui.el('div', 'section');
    invSec.appendChild(ui.el('div', 'sec-head', '<div class="sec-title">Инвентарь</div>' +
      '<span class="sec-count">' + inv.length + ' предметов</span>'));
    root.appendChild(invSec);

    if (!inv.length) {
      invSec.appendChild(ui.el('div', 'info-block',
        '<div class="ic">' + G.icons('box') + '</div><div>' +
        '<div class="t">Инвентарь пуст</div>' +
        '<div class="d">Откройте кейс — полученные предметы появятся здесь с оценкой по живому floor. ' +
        'Инвентарь хранится на этом устройстве (демо-режим).</div></div>'));
      var goBtn = ui.el('button', 'btn ghost accent', G.icons('box') + 'Открыть кейсы');
      goBtn.style.marginTop = '10px';
      goBtn.addEventListener('click', function () { G.app.go('cases'); });
      invSec.appendChild(goBtn);
    } else {
      var summary = ui.el('div', 'fav-summary');
      for (var i = 0; i < 3; i++) summary.appendChild(ui.el('div', 'skeleton sk-metric'));
      invSec.appendChild(summary);
      var list = ui.el('div');
      list.appendChild(ui.skeletonRows(Math.min(inv.length, 6)));
      invSec.appendChild(list);

      var slugs = [];
      inv.forEach(function (it) { if (it.slug && slugs.indexOf(it.slug) < 0) slugs.push(it.slug); });
      var jobs = [Promise.resolve({ items: [] })];
      if (slugs.length) jobs = [G.api.giftsBySlugs(slugs.slice(0, 50), TAG)];
      jobs[0].then(function (d) {
        var floors = {};
        (d.items || []).forEach(function (g) { floors[g.slug] = g.floor_ton; });
        var live = 0, rec = 0, anyLive = 0;
        list.innerHTML = '';
        inv.forEach(function (it) {
          var cur = floors[it.slug] != null ? floors[it.slug] : it.points;
          if (floors[it.slug] != null) { live += cur; anyLive++; }
          rec += it.points;
          list.appendChild(invRow(it, cur, root));
        });
        summary.innerHTML = '';
        summary.appendChild(metric('Предметов', String(inv.length), 'демо-инвентарь'));
        summary.appendChild(metric('Оценка сейчас', anyLive ? ui.fmtNum(live) : '—',
          anyLive ? 'GRAM · сумма live floor' : 'нет live-данных'));
        var diff = anyLive && rec > 0 ? (live - rec) / rec : null;
        var fd = ui.fmtDelta(diff);
        summary.appendChild(ui.el('div', 'metric',
          '<div class="k">К получению</div><div class="v ' + fd.cls + '" style="color:' +
          (fd.cls === 'up' ? 'var(--green)' : fd.cls === 'dn' ? 'var(--red)' : 'var(--text)') + '">' +
          fd.text + '</div><div class="s">к сумме при получении</div>'));
      }).catch(function (e) {
        if (e && e.aborted) return;
        list.innerHTML = '';
        list.appendChild(ui.emptyState('warn', 'Оценка недоступна',
          (e && e.message) || 'Источник не отвечает — предметы показаны по цене получения',
          { label: 'Повторить', onClick: function () { render(root); } }));
        list.innerHTML = '';
        inv.forEach(function (it) { list.appendChild(invRow(it, it.points, root)); });
      });
    }

    /* --- избранное (сохранено) --- */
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

    function invRow(it, cur, rootEl) {
      var diff = ui.fmtDelta(it.points > 0 ? (cur - it.points) / it.points : null);
      var fromLabel = { case: 'кейс', upgrade: 'апгрейд', contract: 'контракт' }[it.from] || it.from;
      var row = ui.el('div', 'fav-row');
      row.appendChild(G.images.make(it.image, it.slug, it.name));
      row.appendChild(ui.el('div', 'fav-body',
        '<div class="fav-name">' + esc(it.name) + ' ' + G.game.rarityChip(it.rarity) + '</div>' +
        '<div class="fav-sub">из ' + esc(fromLabel) + ' · ' + esc(ui.timeAgo(it.ts)) +
        ' · получен за ' + ui.fmtPrice(it.points) + '</div>'));
      row.appendChild(ui.el('div', 'fav-right',
        '<div class="fav-floor">' + ui.fmtPrice(cur) + ' <span style="font-size:8.5px;color:var(--text-3)">floor</span></div>' +
        '<div class="fav-delta ' + diff.cls + '">' + diff.text + '</div>'));
      var sell = ui.el('button', 'fav-del', G.icons('sell'));
      sell.setAttribute('aria-label', 'Продать за floor');
      sell.title = 'Продать за текущий floor';
      sell.addEventListener('click', function (e) {
        e.stopPropagation();
        G.tg.haptic('impact');
        var back = Math.round(cur * 100) / 100;
        G.store.invRemove(it.id);
        G.store.ecoHistory('sell', 'Продажа: ' + it.name,
          'по живому floor', back, null);
        ui.toast('+' + ui.fmtPrice(back) + ' демо-очков');
        render(rootEl);
      });
      row.appendChild(sell);
      row.style.cursor = 'pointer';
      row.addEventListener('click', function (e) {
        if (e.target.closest('.fav-del')) return;
        G.tg.haptic('impact');
        if (it.slug) G.components.giftSheet(it.slug, {});
        else G.game.itemSheet(it, {});
      });
      return row;
    }

    function metric(k, v, s) {
      return ui.el('div', 'metric', '<div class="k">' + k + '</div><div class="v">' + esc(v) + '</div><div class="s">' + esc(s) + '</div>');
    }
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

