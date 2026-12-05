/* GIFTUM — визуальная идентичность каждого кейса (арт-дирекция).
   Уникальный акцент, номер, редакционный тэг и описание состава —
   единая дизайн-система, разная подача. Композиции мозаики: v-a..v-f. */
(function (G) {
  'use strict';

  G.caseMeta = {
    sweet: {
      no: '01', accent: '#3ddc97', variant: 'a', tag: 'Входная подборка',
      desc: 'Двенадцать предметов с самым доступным floor: сладости, праздничные мелочи и первые редкости. Отправная точка знакомства с рынком Telegram Gifts.'
    },
    street: {
      no: '02', accent: '#6e7bff', variant: 'b', tag: 'Городская классика',
      desc: 'Пятнадцать предметов среднего пояса: шляпы, мётлы, хрустальные шары и первые легендарные лоты. Широкий коридор цен внутри одного набора.'
    },
    hours: {
      no: '03', accent: '#c9d1de', variant: 'c', tag: 'Время и статус',
      desc: 'Swiss Watches и Vintage Cigars задают тон набору, рядом — легендарные знаки статуса от Mini Oscars до Durov’s Glasses.'
    },
    signs: {
      no: '04', accent: '#a06bff', variant: 'd', tag: 'Знаки и эмблемы',
      desc: 'Westside Signs, Loot Bags и Astral Shards переходят в мифический пояс: Precious Peaches, Scared Cats и Durov’s Caps замыкают подборку.'
    },
    durov: {
      no: '05', accent: '#f0c34e', variant: 'e', tag: 'Именная линейка',
      desc: 'Пятнадцать предметов высших редкостей, названных в честь основателя Telegram, — от Mini Oscars до Plush Pepes.'
    },
    legend: {
      no: '06', accent: '#ff6b7a', variant: 'f', tag: 'Вершина рынка',
      desc: 'Девять мифических коллекций, включая Heart Lockets, Intelligence Cups, Algorithm Cups и Plush Pepes — самые дорогие лоты каталога.'
    }
  };

  /* порядок наборов в ленте */
  G.caseOrder = ['sweet', 'street', 'hours', 'signs', 'durov', 'legend'];

  /* ссылка на реальную коллекцию в Telegram */
  G.tgLink = function (slug) { return 'https://t.me/nft/' + encodeURIComponent(slug || ''); };
})(window.GIFTUM = window.GIFTUM || {});
