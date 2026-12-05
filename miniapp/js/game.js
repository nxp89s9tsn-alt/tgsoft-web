/* GIFTUM — общий игровой слой (восстановленные кейсы/апгрейд/контракты).
   Баланс-бар, шит предмета, полноэкранный результат, проверка provably fair.
   Все стоимости — живые floor из единственного источника данных (сервер);
   баланс и инвентарь — демо-очки этого устройства, без денежной стоимости. */
(function (G) {
  'use strict';
  var ui = G.ui, esc = G.ui.esc;

  var RAR = {
    common:    { label: 'Обычный',    cls: 'r-common' },
    rare:      { label: 'Редкий',     cls: 'r-rare' },
    epic:      { label: 'Эпический',  cls: 'r-epic' },
    legendary: { label: 'Легендарный', cls: 'r-legendary' },
    mythic:    { label: 'Мифический', cls: 'r-mythic' }
  };

  function rarityChip(r) {
    var m = RAR[r] || RAR.common;
    return '<span class="rar ' + m.cls + '">' + esc(m.label) + '</span>';
  }

  /* баланс-бар: живое значение, обновляется через store.onChange */
  function balanceBar() {
    var bar = ui.el('div', 'game-bar');
    function draw() {
      bar.innerHTML =
        '<div class="gb-bal">' + G.icons('bolt') +
        '<b class="mono">' + ui.fmtNum(G.store.balance()) + '</b><span>демо-очков</span></div>' +
        '<span class="gb-demo">ДЕМО · БЕЗ РЕАЛЬНЫХ ДЕНЕГ</span>';
    }
    draw();
    bar._off = G.store.onChange(draw);
    return bar;
  }

  /* шит предмета (инвентарь/цель апгрейда/результат): реальные данные + действия */
  function itemSheet(item, opts) {
    opts = opts || {};
    return ui.sheet(function (head, box, closeSheet) {
      head.appendChild(ui.el('div', 'sheet-title', 'Предмет'));
      var hero = ui.el('div', 'detail-hero');
      hero.appendChild(G.images.make(item.image, item.slug, item.name));
      var right = ui.el('div', null);
      right.appendChild(ui.el('div', null, rarityChip(item.rarity) + ' ' +
        '<span class="sheet-title" style="display:inline-block;margin-left:4px">' + esc(item.name) + '</span>'));
      right.appendChild(ui.el('div', 'detail-price',
        '<b>' + ui.fmtPrice(item.points) + '</b><span class="cur-lbl">демо-очков · floor ' +
        (item.live === false ? 'эталон' : 'live') + '</span>'));
      right.appendChild(ui.el('div', 'detail-src',
        item.slug ? 'коллекция: ' + esc(item.slug) : '—'));
      hero.appendChild(right);
      box.appendChild(hero);

      if (opts.note) box.appendChild(ui.el('div', 'page-sub', esc(opts.note)));
      if (opts.actions && opts.actions.length) {
        var row = ui.el('div', 'row');
        opts.actions.forEach(function (a) {
          var b = ui.el('button', 'btn' + (a.primary ? '' : ' ghost accent'), esc(a.label));
          b.addEventListener('click', function () {
            G.tg.haptic('impact');
            a.onClick(item, closeSheet);
          });
          row.appendChild(b);
        });
        box.appendChild(row);
      }
    });
  }

  /* полноэкранный результат: реальное NFT-изображение, свечение по редкости */
  function resultOverlay(item, info, onDone) {
    var m = RAR[item.rarity] || RAR.common;
    var ovl = ui.el('div', 'res-ovl');
    var card = ui.el('div', 'res-card ' + m.cls);
    card.appendChild(ui.el('div', 'res-title', esc(info.title || 'Результат')));
    var imgWrap = G.images.make(item.image, item.slug, item.name);
    card.appendChild(imgWrap);
    imgWrap.classList.add('res-img');
    card.appendChild(ui.el('div', 'res-name', esc(item.name)));
    card.appendChild(ui.el('div', 'res-floor',
      ui.fmtPrice(item.points) + ' <span style="font-size:10px">демо-очков</span>'));
    if (info.lines && info.lines.length) {
      var ls = ui.el('div', 'res-lines');
      info.lines.forEach(function (l) { ls.appendChild(ui.el('div', 'res-line', l)); });
      card.appendChild(ls);
    }
    var btn = ui.el('button', 'btn', 'Забрать');
    btn.style.marginTop = '16px';
    btn.addEventListener('click', function () {
      G.tg.haptic('impact');
      ovl.remove();
      if (onDone) onDone();
    });
    card.appendChild(btn);
    ovl.appendChild(card);
    document.body.appendChild(ovl);
    return ovl;
  }

  /* блок проверки честности: hash/formula + подсказка верификации */
  function verifyBlock(proof, formula) {
    if (!proof) return null;
    var d = ui.el('details', 'verify');
    var lines = 'server_seed: ' + esc(proof.server_seed) + '\n' +
      'client_seed: ' + esc(proof.client_seed) + '\n' +
      'nonce: ' + esc(String(proof.nonce)) + '\n' +
      'sha256: ' + esc(proof.hash) + '\n' +
      'roll: ' + esc(String(proof.roll));
    d.innerHTML = '<summary>' + G.icons('verified') + 'Проверка честности (provably fair)</summary>' +
      '<pre class="mono">' + lines + '</pre>' +
      (formula ? '<div class="v-f">' + esc(formula) + '</div>' : '') +
      '<div class="v-f">Верификация: GET /api/fair/verify — тот же sha256(server:client:nonce).</div>';
    return d;
  }

  /* строка истории */
  function historyRow(h) {
    var it = h.item || {};
    var cls = h.delta >= 0 ? 'up' : 'dn';
    var row = ui.el('div', 'fav-row hist-row');
    var imgWrap = (it.image || it.slug)
      ? G.images.make(it.image, it.slug, it.name)
      : ui.el('div', 'gimg', '<div class="ph">' + G.icons(h.kind === 'bonus' || h.kind === 'task' ? 'flame' : 'box') + '</div>');
    imgWrap.classList.add('hist-img');
    row.appendChild(imgWrap);
    row.appendChild(ui.el('div', 'fav-body',
      '<div class="fav-name">' + esc(h.title) + '</div>' +
      '<div class="fav-sub">' + esc(h.detail || '') + ' · ' + esc(ui.timeAgo(h.t)) + '</div>'));
    row.appendChild(ui.el('div', 'fav-right',
      '<div class="fav-delta ' + cls + '">' + (h.delta >= 0 ? '+' : '−') + ui.fmtNum(Math.abs(h.delta)) + '</div>'));
    return row;
  }

  G.game = {
    rarityChip: rarityChip,
    balanceBar: balanceBar,
    itemSheet: itemSheet,
    resultOverlay: resultOverlay,
    verifyBlock: verifyBlock,
    historyRow: historyRow,
    RAR: RAR
  };
})(window.GIFTUM = window.GIFTUM || {});
