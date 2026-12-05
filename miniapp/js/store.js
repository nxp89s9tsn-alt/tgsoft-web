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
    activity: [],    // [{t, type, slug, name, detail}]
    // демо-экономика (восстановленный игровой слой): очки без денежной стоимости
    eco: { balance: 500, seq: 1, inventory: [], history: [], streak: 0, lastBonus: '',
           tasksDate: '', tasks: { cases: 0, upgrades: 0, contracts: 0 },
           taskClaims: {} }
  };

  function today() { return new Date().toISOString().slice(0, 10); }
  var ECO_DEF = defaults.eco;

  function merge(name) {
    var v = read(name, defaults[name]);
    if (name === 'settings' && typeof v === 'object' && v) {
      return Object.assign({}, defaults.settings, v);
    }
    return v;
  }

  G.store = {
    onChange: function (fn) {
      listeners.push(fn);
      // возвращает отписку — нужно страницам с живым балансом (game-bar)
      return function () {
        listeners = listeners.filter(function (f) { return f !== fn; });
      };
    },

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
    },

    /* ---------- демо-экономика (восстановленный игровой слой v4) ----------
       Баланс, инвентарь и история — ЛОКАЛЬНОЕ демо-состояние этого устройства:
       очки без денежной стоимости. Исходы открытий/апгрейдов/контрактов
       приходят с сервера с provably fair-доказательством (sha256), стоимости
       предметов — живые floor из единственного источника данных. */
    eco: function () {
      var e = read('eco', null) || JSON.parse(JSON.stringify(ECO_DEF));
      var t = today();
      if (e.tasksDate !== t) { e.tasksDate = t; e.tasks = { cases: 0, upgrades: 0, contracts: 0 }; }
      e.inventory = e.inventory || []; e.history = e.history || [];
      e.taskClaims = e.taskClaims || {};
      return e;
    },
    balance: function () { return G.store.eco().balance; },
    ecoHistory: function (kind, title, detail, delta, item) {
      var e = G.store.eco();
      e.balance = Math.max(0, Math.round((e.balance + (delta || 0)) * 100) / 100);
      e.history.unshift({ t: Date.now(), kind: kind, title: title, detail: detail || '',
        delta: delta || 0, item: item || null });
      if (e.history.length > 100) e.history = e.history.slice(0, 100);
      write('eco', e);
      return e;
    },
    invAdd: function (item) {
      var e = G.store.eco();
      var rec = { id: e.seq++, slug: item.slug, name: item.name, image: item.image || '',
        points: item.points, rarity: item.rarity || 'common', ts: Date.now(),
        from: item.from || 'case' };
      e.inventory.unshift(rec);
      write('eco', e);
      return rec;
    },
    invRemove: function (id) {
      var e = G.store.eco();
      for (var i = 0; i < e.inventory.length; i++) {
        if (e.inventory[i].id === id) {
          var it = e.inventory.splice(i, 1)[0];
          write('eco', e);
          return it;
        }
      }
      return null;
    },
    invGet: function (id) {
      var inv = G.store.eco().inventory;
      for (var i = 0; i < inv.length; i++) if (inv[i].id === id) return inv[i];
      return null;
    },
    dailyBonus: function () {
      var e = G.store.eco();
      var t = today();
      if (e.lastBonus === t) return { ok: false, reason: 'Бонус уже получен сегодня' };
      var yesterday = new Date(Date.now() - 864e5).toISOString().slice(0, 10);
      e.streak = (e.lastBonus === yesterday) ? (e.streak || 0) + 1 : 1;
      e.lastBonus = t;
      var reward = Math.min(50 + (e.streak - 1) * 10, 100);
      e.balance += reward;
      e.history.unshift({ t: Date.now(), kind: 'bonus', title: 'Ежедневный бонус',
        detail: 'серия ' + e.streak + ' дн', delta: reward });
      write('eco', e);
      return { ok: true, reward: reward, streak: e.streak };
    },
    taskTick: function (kind) {
      var e = G.store.eco();
      e.tasks[kind] = (e.tasks[kind] || 0) + 1;
      write('eco', e);
      return e.tasks[kind];
    },
    taskClaim: function (kind, reward) {
      var e = G.store.eco();
      var t = today();
      if (e.taskClaims[kind] === t) return { ok: false, reason: 'Награда уже получена' };
      e.taskClaims[kind] = t;
      e.balance += reward;
      e.history.unshift({ t: Date.now(), kind: 'task', title: 'Задание выполнено',
        detail: kind, delta: reward });
      write('eco', e);
      return { ok: true, reward: reward };
    }
  };
})(window.GIFTUM = window.GIFTUM || {});
