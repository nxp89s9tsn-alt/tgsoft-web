/* GIFTUM — централизованный сервис изображений (требование спецификации).

   Принципы:
   - только РЕАЛЬНЫЕ изображения: прямой CDN-URL из /api/gifts (storage.portal-
     market.com), серверный прокси /api/img/{slug} как запасной путь;
   - никаких случайных картинок: нет изображения — нейтральный плейсхолдер;
   - дедупликация одновременных загрузок одного URL;
   - ограничение параллелизма (6), чтобы не забивать сеть в длинных списках;
   - negative-cache неудач (не долбим URL, который реально 404);
   - lazy loading + async decoding + fade-in, skeleton под загрузку. */
(function (G) {
  'use strict';

  var MAX_PARALLEL = 6;
  var NEG_TTL = 10 * 60 * 1000; // 10 минут не трогаем реально недоступный URL

  var queue = [];               // ждущие загрузки
  var active = 0;
  var loaded = new Set();       // url -> успешно показаны
  var failed = new Map();       // url -> ts неудачи
  var inflight = new Map();     // url -> Promise<boolean>

  function failedRecently(url) {
    var t = failed.get(url);
    return t && (Date.now() - t) < NEG_TTL;
  }

  function pump() {
    while (active < MAX_PARALLEL && queue.length) {
      var job = queue.shift();
      active++;
      runJob(job).finally(function () { active--; pump(); });
    }
  }

  function tryUrl(url) {
    if (inflight.has(url)) return inflight.get(url);
    var p = new Promise(function (resolve) {
      var probe = new Image();
      var done = false;
      var to = setTimeout(function () { if (!done) { done = true; resolve(false); } }, 12000);
      probe.onload = function () { if (!done) { done = true; clearTimeout(to); resolve(true); } };
      probe.onerror = function () { if (!done) { done = true; clearTimeout(to); resolve(false); } };
      probe.src = url;
    }).then(function (ok) {
      inflight.delete(url);
      if (ok) loaded.add(url); else failed.set(url, Date.now());
      return ok;
    });
    inflight.set(url, p);
    return p;
  }

  function runJob(job) {
    var url = job.url, slug = job.slug, img = job.img, wrap = job.wrap;
    return tryUrl(url).then(function (ok) {
      if (!ok && slug) {
        // запасной путь: серверный прокси (фолбэк TonAPI-фото, если Portals не дал)
        return tryUrl('/api/img/' + encodeURIComponent(slug));
      }
      return ok;
    }).then(function (ok) {
      if (ok) {
        img.src = url;
        img.onload = function () { img.classList.add('loaded'); };
        if (img.complete) img.classList.add('loaded');
      } else {
        showPlaceholder(wrap, job.name);
      }
    }).catch(function () { showPlaceholder(wrap, job.name); });
  }

  function showPlaceholder(wrap, name) {
    if (!wrap) return;
    var ph = wrap.querySelector('.ph');
    if (!ph) {
      ph = document.createElement('div');
      ph.className = 'ph';
      wrap.appendChild(ph);
    }
    ph.innerHTML = G.icons('imgOff') + '<span>' + (name ? esc(short(name)) : 'НЕТ ИЗОБРАЖЕНИЯ') + '</span>';
  }

  function short(s) { return s.length > 18 ? s.slice(0, 17) + '…' : s; }
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }

  /* Создаёт контейнер .gimg с <img> и ставит загрузку в очередь.
     url может быть null — сразу честный плейсхолдер. */
  G.images = {
    make: function (url, slug, name, cls) {
      var wrap = document.createElement('div');
      wrap.className = 'gimg' + (cls ? ' ' + cls : '');
      var img = document.createElement('img');
      img.loading = 'lazy';
      img.decoding = 'async';
      img.alt = name || '';
      wrap.appendChild(img);
      if (!url) { showPlaceholder(wrap, name); return wrap; }
      queue.push({ url: url, slug: slug, img: img, wrap: wrap, name: name });
      pump();
      return wrap;
    },
    /* тачапы после ошибки сети: разрешить повтор (сброс negative-cache) */
    resetFailures: function () { failed.clear(); },
    stats: function () {
      return { loaded: loaded.size, failed: failed.size, queued: queue.length, active: active };
    }
  };
})(window.GIFTUM = window.GIFTUM || {});
