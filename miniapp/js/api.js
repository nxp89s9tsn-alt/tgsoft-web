/* GIFTUM — API-клиент: отмена запросов по тегу страницы, дедупликация
   одновременных GET, короткий TTL-кеш, один ретрай на сетевую ошибку,
   типизированные ошибки {status, message}. */
(function (G) {
  'use strict';

  var TTL = 30000; // 30с клиентский кеш GET — мгновенные повторные вкладки
  var cache = new Map();      // url -> {t, data}
  var inflight = new Map();   // url -> Promise
  var controllers = {};       // tag -> Set<AbortController>

  function cancel(tag) {
    var set = controllers[tag];
    if (set) { set.forEach(function (c) { try { c.abort(); } catch (e) {} }); controllers[tag] = new Set(); }
  }

  function raw(url, opts, tag) {
    var ac = new AbortController();
    if (tag) {
      (controllers[tag] = controllers[tag] || new Set()).add(ac);
    }
    var headers = { 'Accept': 'application/json' };
    if (G.tg && G.tg.data().initData) headers['X-Telegram-Init-Data'] = G.tg.data().initData;
    if (opts && opts.headers) Object.assign(headers, opts.headers);
    var fetchOpts = Object.assign({ headers: headers, signal: ac.signal }, opts || {});
    return fetch(url, fetchOpts)
      .then(function (r) {
        if (tag && controllers[tag]) controllers[tag].delete(ac);
        return r.text().then(function (t) {
          var data = null;
          try { data = t ? JSON.parse(t) : null; } catch (e) {}
          if (!r.ok) {
            var msg = (data && (data.detail || data.error)) || ('HTTP ' + r.status);
            var err = new Error(msg); err.status = r.status; throw err;
          }
          return data;
        });
      })
      .catch(function (e) {
        if (tag && controllers[tag]) controllers[tag].delete(ac);
        if (e && e.name === 'AbortError') { var er = new Error('aborted'); er.aborted = true; throw er; }
        throw e;
      });
  }

  function get(url, tag, retryLeft) {
    if (retryLeft === undefined) retryLeft = 1;
    var hit = cache.get(url);
    if (hit && Date.now() - hit.t < TTL) return Promise.resolve(hit.data);
    var running = inflight.get(url);
    if (running) return running;
    var p = raw(url, null, tag).then(function (data) {
      inflight.delete(url);
      cache.set(url, { t: Date.now(), data: data });
      return data;
    }).catch(function (e) {
      inflight.delete(url);
      if (!e.aborted && e.status === undefined && retryLeft > 0) {
        return new Promise(function (res) { setTimeout(res, 700); })
          .then(function () { return get(url, tag, retryLeft - 1); });
      }
      throw e;
    });
    inflight.set(url, p);
    return p;
  }

  G.api = {
    cancel: cancel,
    invalidate: function (prefix) {
      Array.from(cache.keys()).forEach(function (k) { if (!prefix || k.indexOf(prefix) === 0) cache.delete(k); });
    },
    gifts: function (o, tag) {
      o = o || {};
      var q = [];
      if (o.search) q.push('search=' + encodeURIComponent(o.search));
      if (o.sort) q.push('sort=' + encodeURIComponent(o.sort));
      q.push('page=' + (o.page || 1));
      q.push('limit=' + (o.limit || 24));
      return get('/api/gifts?' + q.join('&'), tag || 'home');
    },
    giftsBySlugs: function (slugs, tag) {
      return get('/api/gifts?slugs=' + encodeURIComponent(slugs.join(',')), tag || 'favorites');
    },
    gift: function (slug, tag) { return get('/api/gifts/' + encodeURIComponent(slug), tag || 'sheet'); },
    marketSummary: function (tag) { return get('/api/market/summary', tag || 'home'); },
    marketStatus: function (tag) { return get('/api/market/status', tag || 'profile'); },
    currency: function () { return get('/api/currency', 'app'); },
    me: function (tag) { return get('/api/me', tag || 'profile'); },
    sources: function (tag) { return get('/api/sources', tag || 'home'); },

    /* ---------- восстановленная игровая экономика (stateless, provably fair) ---------- */
    post: function (url, body, tag) {
      return raw(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body || {})
      }, tag || 'eco');
    },
    cases: function (tag) { return get('/api/cases', tag || 'cases'); },
    caseOpen: function (caseId, clientSeed, tag) {
      return G.api.post('/api/case/open', { case_id: caseId, client_seed: clientSeed || '' }, tag);
    },
    upgradeRoll: function (payload, tag) {
      return G.api.post('/api/upgrade/roll', payload, tag || 'upgrade');
    },
    contractRoll: function (payload, tag) {
      return G.api.post('/api/contract/roll', payload, tag || 'contracts');
    }
  };
})(window.GIFTUM = window.GIFTUM || {});
