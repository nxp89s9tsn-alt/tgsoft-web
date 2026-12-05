/* GIFTUM — слой Telegram Mini App: viewport, safe-area, BackButton, haptics,
   тема, initData для серверной проверки. Всё опционально: вне Telegram
   приложение продолжает работать (публичные разделы).
   BackButton использует счётчик активных обработчиков: страница и шит могут
   показывать его одновременно, закрытие шита не гасит кнопку страницы. */
(function (G) {
  'use strict';

  var tg = (window.Telegram && window.Telegram.WebApp) || null;
  var state = { inTG: false, initData: '', user: null };
  var backCount = 0;

  function setVH() {
    var h = tg && tg.viewportStableHeight ? tg.viewportStableHeight : window.innerHeight;
    document.documentElement.style.setProperty('--tg-vh', h + 'px');
  }

  G.tg = {
    init: function () {
      if (!tg) { setVH(); window.addEventListener('resize', setVH); return state; }
      try {
        tg.ready();
        tg.expand();
        if (tg.disableVerticalSwipes) tg.disableVerticalSwipes();
        if (tg.setHeaderColor) tg.setHeaderColor('#0a0c10');
        if (tg.setBackgroundColor) tg.setBackgroundColor('#0a0c10');
        state.inTG = true;
        state.initData = tg.initData || '';
        state.user = (tg.initDataUnsafe && tg.initDataUnsafe.user) || null;
        tg.onEvent('viewportChanged', setVH);
        setVH();
      } catch (e) { /* SDK недоступен — не критично */ }
      return state;
    },
    data: function () { return state; },
    /* BackButton: fn вызывается при нажатии; возврат — отписка.
       Счётчик: пока есть хоть один активный «показ», кнопка висит. */
    backShow: function (fn) {
      if (tg && tg.BackButton) {
        try {
          tg.BackButton.show();
          backCount++;
          var h = function () { try { fn(); } catch (e) {} };
          tg.BackButton.onClick(h);
          return function () {
            backCount = Math.max(0, backCount - 1);
            tg.BackButton.offClick(h);
            if (!backCount) tg.BackButton.hide();
          };
        } catch (e) { /* пусто */ }
      }
      return function () {};
    },
    haptic: function (kind) {
      if (!tg || !tg.HapticFeedback) return;
      try {
        if (kind === 'impact') tg.HapticFeedback.impactOccurred('light');
        else tg.HapticFeedback.selectionChanged();
      } catch (e) { /* пусто */ }
    }
  };
})(window.GIFTUM = window.GIFTUM || {});
