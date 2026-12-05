/* GIFTUM — «Апгрейд»: восстановленный раздел v4 с колесом на canvas.
   Формула шанса — оригинальная: chance = clamp(src × 0.9 / floor_цели, 2%, 90%),
   где floor цели сервер резолвит сам из живых данных (клиент не подсовывает цену).
   Исход решается provably fair roll'ом на сервере, колесо — честная визуализация:
   сектора-победы = round(chance × 18), финальный сектор выбирается по исходу.
   Демонстрационный режим: сжигается демо-предмет инвентаря, без реальных денег. */
(function (G) {
  'use strict';
  var ui = G.ui, esc = G.ui.esc;
  var TAG = 'upgrade';
  var SEG = 18;

  var state = { src: null, tgt: null, chance: null, spinning: false,
                rot: 0, imgs: { win: null, fail: null }, gridPage: 1, search: '' };
  var barRef = null, canvas = null, ctx = null, cvSize = 300;

  function render(root) {
    root.innerHTML = '';
    G.api.cancel(TAG);
    state.src = null; state.tgt = null; state.chance = null;
    state.spinning = false; state.rot = 0; state.gridPage = 1; state.search = '';

    root.appendChild(ui.el('div', 'page-sub',
      'Демонстрационный апгрейд: сожгите предмет инвентаря, чтобы попытаться получить целевой. ' +
      'Шанс = clamp(стоимость × 0.9 / live floor цели, 2%–90%), исход фиксирует sha256 на сервере.'));

    barRef = G.game.balanceBar();
    root.appendChild(barRef);

    /* --- колесо --- */
    var zone = ui.el('div', 'wheel-zone');
    var wrap = ui.el('div', 'wheel-wrap');
    canvas = document.createElement('canvas');
    wrap.appendChild(canvas);
    wrap.appendChild(ui.el('div', 'wheel-pointer'));
    var center = ui.el('div', 'wheel-center',
      '<div class="wc-chance mono" id="wc-chance">—</div>' +
      '<div class="wc-lbl">шанс апгрейда</div>');
    wrap.appendChild(center);
    zone.appendChild(wrap);
    var formula = ui.el('div', 'up-formula mono', 'выберите источник и цель');
    zone.appendChild(formula);
    root.appendChild(zone);

    /* --- сравнение источников --- */
    var diff = ui.el('div', 'up-diff');
    root.appendChild(diff);

    /* --- кнопка --- */
    var spinBtn = ui.el('button', 'btn up-spin', G.icons('target') + 'Крутить колесо');
    spinBtn.disabled = true;
    spinBtn.addEventListener('click', spin);
    root.appendChild(spinBtn);

    /* --- источник (инвентарь) --- */
    var srcSec = ui.el('div', 'section');
    srcSec.appendChild(ui.el('div', 'sec-head',
      '<div class="sec-title">Источник — предмет инвентаря</div>'));
    var srcRow = ui.el('div', 'pick-row');
    srcSec.appendChild(srcRow);
    root.appendChild(srcSec);

    /* --- цель (живой каталог) --- */
    var tgtSec = ui.el('div', 'section');
    tgtSec.appendChild(ui.el('div', 'sec-head',
      '<div class="sec-title">Цель — коллекция с рынка</div>' +
      '<span class="sec-count" id="tgt-count"></span>'));
    var search = ui.el('div', 'search',
      G.icons('search', 's-ic') + '<input type="search" placeholder="Поиск коллекции…" autocomplete="off">');
    var input = search.querySelector('input');
    var debounce = null;
    input.addEventListener('input', function () {
      clearTimeout(debounce);
      debounce = setTimeout(function () {
        state.search = input.value.trim();
        state.gridPage = 1;
        tgtGrid.innerHTML = '';
        loadTargets();
      }, 250);
    });
    tgtSec.appendChild(search);
    var tgtGrid = ui.el('div', 'pick-grid');
    tgtSec.appendChild(tgtGrid);
    var moreBtn = ui.el('button', 'btn ghost', 'Показать ещё');
    moreBtn.style.marginTop = '10px';
    moreBtn.addEventListener('click', function () { state.gridPage++; loadTargets(); });
    tgtSec.appendChild(moreBtn);
    root.appendChild(tgtSec);

    /* --- история --- */
    var histSec = ui.el('div', 'section');
    root.appendChild(histSec);

    setupCanvas();
    drawWheel();

    var inv = G.store.eco().inventory;
    if (!inv.length) {
      srcRow.appendChild(ui.emptyState('box', 'Инвентарь пуст',
        'Откройте кейс — полученные предметы станут источниками апгрейда.',
        { label: 'К кейсам', onClick: function () { G.app.go('cases'); } }));
      srcSec.querySelector('.sec-head').innerHTML =
        '<div class="sec-title">Источник — предмет инвентаря</div>';
    } else {
      inv.forEach(function (it) { srcRow.appendChild(srcCard(it)); });
    }
    loadTargets();
    renderHistory();

    function srcCard(it) {
      var card = ui.el('button', 'pick-card' + (state.src && state.src.id === it.id ? ' sel' : ''));
      card.appendChild(G.images.make(it.image, it.slug, it.name));
      card.appendChild(ui.el('div', 'pick-name', esc(it.name)));
      card.appendChild(ui.el('div', 'pick-price', ui.fmtPrice(it.points)));
      card.addEventListener('click', function () {
        if (state.spinning) return;
        G.tg.haptic('selection');
        state.src = it;
        srcRow.querySelectorAll('.pick-card').forEach(function (x) { x.classList.remove('sel'); });
        card.classList.add('sel');
        refreshChance();
        drawWheel();
      });
      return card;
    }

    function loadTargets() {
      G.api.gifts({ search: state.search, sort: 'floor_asc', page: state.gridPage, limit: 24 }, TAG)
        .then(function (d) {
          var tc = document.getElementById('tgt-count');
          if (tc) tc.textContent = d.total + ' коллекций';
          (d.items || []).forEach(function (g) {
            if (g.floor_ton == null) return;
            tgtGrid.appendChild(tgtCard(g));
          });
          if (state.gridPage >= d.pages) moreBtn.disabled = true;
        }).catch(function (e) {
          if (e && e.aborted) return;
          tgtGrid.appendChild(ui.emptyState('warn', 'Каталог недоступен', (e && e.message) || ''));
        });
    }

    function tgtCard(g) {
      var sel = state.tgt && state.tgt.slug === g.slug;
      var card = ui.el('button', 'pick-card' + (sel ? ' sel' : ''));
      card.appendChild(G.images.make(g.image, g.slug, g.name));
      card.appendChild(ui.el('div', 'pick-name', esc(g.name)));
      card.appendChild(ui.el('div', 'pick-price', ui.fmtPrice(g.floor_ton)));
      card.addEventListener('click', function () {
        if (state.spinning) return;
        G.tg.haptic('selection');
        state.tgt = { slug: g.slug, name: g.name, image: g.image, floor_ton: g.floor_ton };
        tgtGrid.querySelectorAll('.pick-card').forEach(function (x) { x.classList.remove('sel'); });
        card.classList.add('sel');
        refreshChance();
        drawWheel();
      });
      return card;
    }

    function refreshChance() {
      if (state.src && state.tgt) {
        state.chance = clamp((state.src.points * 0.9) / state.tgt.floor_ton);
        formula.textContent = 'chance = clamp(' + ui.fmtPrice(state.src.points) +
          ' × 0.9 / ' + ui.fmtPrice(state.tgt.floor_ton) + ', 2%, 90%)';
        /* превью колеса: выигрышные сектора по шансу + предзагрузка изображений */
        state._winSet = pickWinSet(Math.max(1, Math.round(state.chance * SEG)));
        Promise.all([loadImage(state.tgt.image), loadImage(state.src.image)])
          .then(function (r) {
            if (!state.src || !state.tgt) return;
            state.imgs.win = r[0];
            state.imgs.fail = r[1];
            drawWheel();
          });
      } else {
        state.chance = null;
        state._winSet = null;
        formula.textContent = 'выберите источник и цель';
      }
      var wc = document.getElementById('wc-chance');
      if (wc) wc.textContent = state.chance == null ? '—' : Math.round(state.chance * 1000) / 10 + '%';
      renderDiff();
      spinBtn.disabled = !(state.src && state.tgt) || state.spinning;
    }

    function renderDiff() {
      diff.innerHTML = '';
      if (!state.src && !state.tgt) { diff.classList.add('hidden'); return; }
      diff.classList.remove('hidden');
      diff.appendChild(box(state.src, 'Источник'));
      diff.appendChild(ui.el('div', 'ud-arrow', G.icons('arrowUp')));
      diff.appendChild(box(state.tgt, 'Цель'));

      function box(it, label) {
        var b = ui.el('div', 'ud-box');
        if (!it) {
          b.innerHTML = '<div class="ud-lbl">' + label + '</div><div class="ud-val">не выбран</div>';
          return b;
        }
        var im = G.images.make(it.image, it.slug, it.name);
        im.classList.add('ud-img');
        b.appendChild(im);
        b.appendChild(ui.el('div', 'ud-name', esc(it.name)));
        b.appendChild(ui.el('div', 'ud-val mono', ui.fmtPrice(it.points != null ? it.points : it.floor_ton)));
        return b;
      }
    }

    function renderHistory() {
      histSec.innerHTML = '';
      var rows = G.store.eco().history.filter(function (h) { return h.kind === 'upgrade'; });
      histSec.appendChild(ui.el('div', 'sec-head', '<div class="sec-title">История апгрейдов</div>' +
        '<span class="sec-count">' + rows.length + '</span>'));
      if (!rows.length) {
        histSec.appendChild(ui.el('div', 'page-sub', 'Попытки апгрейда появятся здесь.'));
        return;
      }
      var tl = ui.el('div');
      rows.slice(0, 8).forEach(function (h) { tl.appendChild(G.game.historyRow(h)); });
      histSec.appendChild(tl);
    }
  }

  /* ---------- spin: сервер решает исход, колесо честно показывает ---------- */
  function spin() {
    if (state.spinning || !state.src || !state.tgt) return;
    if (G.pages.upgrade._busy) return;
    state.spinning = true;
    var btn = document.querySelector('.up-spin');
    if (btn) { btn.disabled = true; btn.innerHTML = '<div class="spinner"></div>'; }
    var seed = Math.random().toString(36).slice(2, 10);
    G.api.upgradeRoll({
      src_value: state.src.points,
      target_slug: state.tgt.slug,
      client_seed: seed
    }, TAG).then(function (res) {
      state.chance = res.chance;
      var wc = document.getElementById('wc-chance');
      if (wc) wc.textContent = Math.round(res.chance * 1000) / 10 + '%';
      preloadImages(res).then(function () {
        animateTo(res, function () {
          state.spinning = false;
          if (btn) { btn.disabled = false; btn.innerHTML = G.icons('target') + 'Крутить колесо'; }
          showResult(res);
        });
      });
    }).catch(function (e) {
      state.spinning = false;
      if (btn) { btn.disabled = false; btn.innerHTML = G.icons('target') + 'Крутить колесо'; }
      ui.toast('Апгрейд не удался: ' + (e && e.message || 'сеть'), true);
    });
  }

  function preloadImages(res) {
    var p1 = loadImage(res.target.image);
    var p2 = state.src ? loadImage(state.src.image) : Promise.resolve(null);
    return Promise.all([p1, p2]).then(function (r) {
      state.imgs.win = r[0]; state.imgs.fail = r[1];
    });
  }

  function loadImage(url) {
    return new Promise(function (resolve) {
      if (!url) return resolve(null);
      var im = new Image();
      /* без crossOrigin: CDN Portals не отдаёт CORS-заголовки, а tainted-canvas
         нам не мешает — обратного чтения пикселей нет, только drawImage */
      im.onload = function () { resolve(im); };
      im.onerror = function () { resolve(null); };
      im.src = url;
      setTimeout(function () { resolve(im.complete ? im : null); }, 6000);
    });
  }

  /* колесо докручивается до сектора, соответствующего исходу сервера */
  function animateTo(res, done) {
    var winCount = Math.max(1, Math.round(res.chance * SEG));
    var winSet = pickWinSet(winCount);
    var k = pickSegment(winSet, res.win);
    var seg = 2 * Math.PI / SEG;
    var base = -Math.PI / 2 - (k * seg + seg / 2);
    var delta = ((base - state.rot) % (2 * Math.PI) + 2 * Math.PI) % (2 * Math.PI);
    var rot1 = state.rot + 5 * 2 * Math.PI + delta;
    var rot0 = state.rot;
    var T = 5600, t0 = null;
    state._winSet = winSet;

    (function frame(ts) {
      if (t0 === null) t0 = ts;
      var t = Math.min(1, (ts - t0) / T);
      var e = 1 - Math.pow(1 - t, 4);
      state.rot = rot0 + (rot1 - rot0) * e;
      drawWheel(res.win ? winSet : null);
      if (t < 1) requestAnimationFrame(frame);
      else { state.rot = rot1 % (2 * Math.PI); done(); }
    })(performance.now ? performance.now() : Date.now());
  }

  function pickWinSet(count) {
    var set = {}, placed = 0, guard = 0;
    while (placed < count && guard++ < 100) {
      var i = Math.floor(Math.random() * SEG);
      if (!set[i]) { set[i] = 1; placed++; }
    }
    return set;
  }

  function pickSegment(winSet, win) {
    var pool = [];
    for (var i = 0; i < SEG; i++) {
      if (!!winSet[i] === !!win) pool.push(i);
    }
    if (!pool.length) pool = [win ? 0 : (SEG - 1)];
    return pool[Math.floor(Math.random() * pool.length)];
  }

  function clamp(v) { return Math.min(0.90, Math.max(0.02, v || 0)); }

  /* ---------- отрисовка колеса ---------- */
  function setupCanvas() {
    if (!canvas) return;
    var wrap = canvas.parentNode;
    var w = wrap.clientWidth || 300;
    cvSize = w;
    var dpr = window.devicePixelRatio || 1;
    canvas.width = w * dpr; canvas.height = w * dpr;
    canvas.style.width = w + 'px'; canvas.style.height = w + 'px';
    ctx = canvas.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  function drawWheel(winSet) {
    if (!ctx) return;
    var S = cvSize, c = S / 2, R = c - 8;
    var winSetDraw = winSet || state._winSet || null;
    var chance = state.chance;
    var winCount = chance == null ? 0 : Math.max(1, Math.round(chance * SEG));
    var seg = 2 * Math.PI / SEG;

    ctx.clearRect(0, 0, S, S);
    /* внешнее кольцо со свечением */
    ctx.save();
    ctx.beginPath(); ctx.arc(c, c, R + 4, 0, 2 * Math.PI);
    ctx.strokeStyle = 'rgba(110,123,255,.55)'; ctx.lineWidth = 2;
    ctx.shadowColor = 'rgba(110,123,255,.65)'; ctx.shadowBlur = 18;
    ctx.stroke();
    ctx.restore();

    ctx.save();
    ctx.translate(c, c);
    ctx.rotate(state.rot);
    for (var i = 0; i < SEG; i++) {
      var a0 = i * seg, a1 = a0 + seg;
      var isWin = winSetDraw ? !!winSetDraw[i] : false;
      drawSlice(a0, a1, R, isWin, winCount > 0);
    }
    ctx.restore();
  }

  function drawSlice(a0, a1, R, isWin, active) {
    var mid = (a0 + a1) / 2;
    /* фон сектора */
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.arc(0, 0, R, a0, a1);
    ctx.closePath();
    if (isWin) {
      var g = ctx.createRadialGradient(0, 0, 10, 0, 0, R);
      g.addColorStop(0, 'rgba(240,195,78,.22)');
      g.addColorStop(1, 'rgba(61,220,151,.10)');
      ctx.fillStyle = g;
    } else {
      ctx.fillStyle = active ? '#10141b' : '#12161d';
    }
    ctx.fill();
    ctx.strokeStyle = isWin ? 'rgba(240,195,78,.55)' : 'rgba(255,255,255,.05)';
    ctx.lineWidth = 1;
    ctx.stroke();

    /* изображение в секторе: цель — в выигрышных, источник — затемнённый в остальных */
    var img = isWin ? state.imgs.win : state.imgs.fail;
    var r = R * 0.62;
    var x = Math.cos(mid) * r, y = Math.sin(mid) * r;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(mid + Math.PI / 2);
    var size = R * 0.34;
    if (img) {
      ctx.globalAlpha = isWin ? 1 : 0.38;
      try { ctx.drawImage(img, -size / 2, -size / 2, size, size); } catch (e) { /* tainted — пропускаем */ }
      ctx.globalAlpha = 1;
    } else {
      ctx.fillStyle = isWin ? 'rgba(240,195,78,.75)' : 'rgba(255,255,255,.14)';
      ctx.beginPath(); ctx.arc(0, 0, size / 2.6, 0, 2 * Math.PI); ctx.fill();
    }
    if (!isWin && active) { /* красная риска на проигрышных секторах */
      ctx.strokeStyle = 'rgba(255,107,122,.35)';
      ctx.lineWidth = 1.2;
      ctx.beginPath(); ctx.moveTo(-size / 2.4, -size / 2.4); ctx.lineTo(size / 2.4, size / 2.4); ctx.stroke();
    }
    ctx.restore();
  }

  /* ---------- применение исхода (демо-начисления) ---------- */
  function showResult(res) {
    var src = state.src;
    var tgtRarity = guessRarity(res.target.floor_ton);
    if (res.win) {
      G.store.invRemove(src.id);
      var rec = G.store.invAdd({ slug: res.target.slug, name: res.target.name,
        image: res.target.image, points: res.target.floor_ton,
        rarity: tgtRarity, from: 'upgrade' });
      G.store.ecoHistory('upgrade', 'Апгрейд удался', src.name + ' → ' + res.target.name,
        Math.round((res.target.floor_ton - src.points) * 100) / 100, rec);
      G.store.taskTick('upgrades');
      G.tg.haptic('impact');
      G.game.resultOverlay(Object.assign({}, res.target,
        { rarity: tgtRarity, points: res.target.floor_ton }), {
        title: 'Апгрейд удался',
        lines: ['Шанс был ' + (res.chance * 100).toFixed(1).replace('.', ',') + '%',
                'Предмет «' + esc(src.name) + '» сожжён']
      }, function () { G.app.go('upgrade', true); });
    } else {
      G.store.invRemove(src.id);
      G.store.ecoHistory('upgrade', 'Апгрейд не удался', src.name + ' → ' + res.target.name,
        -src.points, null);
      G.store.taskTick('upgrades');
      G.tg.haptic('impact');
      G.game.resultOverlay(src, {
        title: 'Не удалось',
        lines: ['Шанс был ' + (res.chance * 100).toFixed(1).replace('.', ',') + '%',
                'roll ' + res.proof.roll.toFixed(6) + ' ≥ ' + res.chance.toFixed(4)]
      }, function () { G.app.go('upgrade', true); });
    }
    var card = document.querySelector('.res-card');
    var v = G.game.verifyBlock(res.proof, res.formula);
    if (v && card) card.appendChild(v);
  }

  function guessRarity(floor) {
    if (floor == null) return 'rare';
    if (floor >= 800) return 'mythic';
    if (floor >= 150) return 'legendary';
    if (floor >= 40) return 'epic';
    if (floor >= 10) return 'rare';
    return 'common';
  }

  function destroy() {
    G.api.cancel(TAG);
    if (barRef && barRef._off) barRef._off();
    barRef = null;
    state.spinning = false;
  }

  G.pages = G.pages || {};
  G.pages.upgrade = { render: render, destroy: destroy };
})(window.GIFTUM = window.GIFTUM || {});
