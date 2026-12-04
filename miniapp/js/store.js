/* GIFTUM — локальное состояние: настройки, избранное, история наблюдений,
   активность. Всё честное: это ДЕЙСТВИЯ пользователя и зафиксированные им
   значения цен на момент добавления, никакого синтетического контента. */
(function (G) {
  'use strict';

  var PRE = 'giftum:';
  var listeners = [];

  function read(key, fallback) {
    try {
      var v = localStorage.getItem(PRE + key);
      return v ? JSON.parse(v) : fallback;
    } catch (e) { return fallback; }
  }
  function write(key, val) {
    try { localStorage.setItem(PRE + key, JSON.stringify(val)); } catch (e) {}
    emit();
  }
  function emit() {
    listeners.forEach(function (fn) { try { fn(); } catch (e) {} });
  }

  var defaults = {
    settings: { currency: 'gram', animations: true },
    favorites: {},   // slug -> {added_at, floor_at_add, name, image}
    observations: [],// [{t, total, floors:{slug:floor}}] — снимки на момент просмотра
    activity: []     // [{t, type, slug, name, detail}]
  };

  function merge(name) {
    var v = read(name, defaults[name]);
    if (name === 'settings' && typeof v === 'object' && v) {
      return Object.assign({}, defaults.settings, v);
    }
    return v;
  }

  G.store = {
    onChange: function (fn) { listeners.push(fn); },

    settings: function () { return merge('settings'); },
    setSetting: function (k, v) {
      var s = merge('settings'); s[k] = v; write('settings', s);
      if (k === 'animations') {
        document.body.classList.toggle('no-anim', !v);
      }
    },

    favorites: function () { return merge('favorites'); },
    isFav: function (slug) { return !!merge('favorites')[slug]; },
    addFav: function (gift) {
      var f = merge('favorites');
      if (!f[gift.slug]) {
        f[gift.slug] = {
          added_at: new Date().toISOString(),
          floor_at_add: gift.floor_ton != null ? gift.floor_ton : null,
          name: gift.name, image: gift.image || ''
        };
        write('favorites', f);
        G.store.log('add_fav', gift.slug, gift.name);
      }
    },
    removeFav: function (slug) {
      var f = merge('favorites');
      var name = f[slug] && f[slug].name;
      if (f[slug]) { delete f[slug]; write('favorites', f); G.store.log('remove_fav', slug, name); }
    },

    /* снимок суммарной стоимости избранного на момент просмотра (реальные floor) */
    observe: function (floorsMap) {
      var slugs = Object.keys(floorsMap);
      if (!slugs.length) return;
      var total = 0, any = false;
      slugs.forEach(function (s) { if (floorsMap[s] != null) { total += floorsMap[s]; any = true; } });
      if (!any) return;
      var obs = read('observations', defaults.observations);
      var last = obs[obs.length - 1];
      if (last && Date.now() - last.t < 5 * 60 * 1000) return; // не чаще раза в 5 минут
      obs.push({ t: Date.now(), total: Math.round(total * 100) / 100, floors: floorsMap });
      if (obs.length > 48) obs = obs.slice(-48);
      write('observations', obs);
    },

    activity: function () { return read('activity', defaults.activity); },
    log: function (type, slug, name, detail) {
      var a = read('activity', defaults.activity);
      a.unshift({ t: Date.now(), type: type, slug: slug || '', name: name || '', detail: detail || '' });
      if (a.length > 60) a = a.slice(0, 60);
      write('activity', a);
    }
  };
})(window.GIFTUM = window.GIFTUM || {});
