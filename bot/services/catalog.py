# -*- coding: utf-8 -*-
"""Каталог v4.0: реальные коллекции Telegram; slug = ключ живых данных Portals.
Цены = floor-цены маркетплейсов (снапшот 28-29.10.2026, источник: tgsupergift.com/en/blog/telegram-gift-prices,
фрагменты подтверждены getgems/tonscan: Durov's Caps 350-470, Plush Pepes 7000, Nail Bracelets 149, Astral Shards 147).
Валюта — TON. Кейсы: RTP = 97% (EV = 0.97 * цена, веса решены линейным солвером),
P(выплата >= цены) = 34-54% на кейс — результат фиксируется provably fair до спина."""
import hashlib
from dataclasses import dataclass
from typing import Dict, Tuple

RTP = 0.97


@dataclass(frozen=True)
class Item:
    id: int
    name: str
    emoji: str
    rarity: str   # common | rare | epic | legendary | mythic
    price: int    # стоимость в демо-очках (внутренняя экономика, не деньги)
    slug: str     # ключ живой коллекции в Portals (portal-market.com)

    def as_dict(self) -> dict:
        return {"id": self.id, "name": self.name, "emoji": self.emoji,
                "rarity": self.rarity, "price": self.price, "slug": self.slug}


@dataclass(frozen=True)
class Case:
    id: str
    name: str
    price: int  # TON
    pool: Tuple[Tuple[int, float], ...]

    def as_dict(self) -> dict:
        return {"id": self.id, "name": self.name, "price": self.price}


ITEMS: Dict[int, Item] = {it.id: it for it in (
    Item( 1, "Happy Brownies", "🍰", "common", 5, "happybrownie"),
    Item( 2, "Ice Creams", "🍦", "common", 5, "icecream"),
    Item( 3, "Candy Canes", "🍬", "common", 5, "candycane"),
    Item( 4, "Party Sparklers", "🎆", "common", 6, "partysparkler"),
    Item( 5, "Snow Globes", "⛄", "common", 7, "snowglobe"),
    Item( 6, "Evil Eyes", "🧿", "common", 9, "evileye"),
    Item( 7, "Jelly Bunnies", "🐰", "common", 9, "jellybunny"),
    Item( 8, "Sakura Flowers", "🌸", "rare", 12, "sakuraflower"),
    Item( 9, "Top Hats", "🎩", "rare", 11, "tophat"),
    Item(10, "Flying Brooms", "🧹", "rare", 14, "flyingbroom"),
    Item(11, "Crystal Balls", "🔮", "rare", 14, "crystalball"),
    Item(12, "Mad Pumpkins", "🎃", "epic", 21, "madpumpkin"),
    Item(13, "Signet Rings", "💍", "epic", 40, "signetring"),
    Item(14, "Vintage Cigars", "🚬", "epic", 46, "vintagecigar"),
    Item(15, "Sharp Tongues", "👅", "epic", 55, "sharptongue"),
    Item(16, "Swiss Watches", "⌚", "epic", 65, "swisswatch"),
    Item(17, "Magic Potions", "🧪", "epic", 75, "magicpotion"),
    Item(18, "Mini Oscars", "🏆", "legendary", 78, "minioscar"),
    Item(19, "Ion Gems", "💠", "legendary", 85, "iongem"),
    Item(20, "Westside Signs", "🪧", "legendary", 128, "westsidesign"),
    Item(21, "Loot Bags", "💰", "legendary", 141, "lootbag"),
    Item(22, "Astral Shards", "✨", "legendary", 147, "astralshard"),
    Item(23, "Nail Bracelets", "⛓️", "legendary", 149, "nailbracelet"),
    Item(24, "Durov's Glasses", "👓", "legendary", 229, "durovsglasses"),
    Item(25, "Precious Peaches", "🍑", "mythic", 290, "preciouspeach"),
    Item(26, "Scared Cats", "🐈‍⬛", "mythic", 299, "scaredcat"),
    Item(27, "Durov's Caps", "🧢", "mythic", 470, "durovscap"),
    Item(28, "Resistance Dogs", "🐕", "mythic", 800, "resistancedog"),
    Item(29, "Heart Lockets", "❤️‍🔥", "mythic", 1444, "heartlocket"),
    Item(30, "Intelligence Cups", "🧠", "mythic", 3099, "intelligencecup"),
    Item(31, "Algorithm Cups", "🏅", "mythic", 3450, "algorithmcup"),
    Item(32, "Plush Pepes", "🐸", "mythic", 7000, "plushpepe")
)}

CASES: Dict[str, Case] = {c.id: c for c in (
    Case("sweet", "Сладкий", 12, (
        (1, 0.111755), (2, 0.111755), (3, 0.089404), (4, 0.067053), (5, 0.055877), (6, 0.055877), (7, 0.055877), (8, 0.206106), (11, 0.137404), (12, 0.068702), (15, 0.037786), (23, 0.002405),
    )),
    Case("street", "Улица", 30, (
        (5, 0.052524), (2, 0.026262), (7, 0.105048), (6, 0.105048), (8, 0.078786), (9, 0.091917), (10, 0.065655), (11, 0.052524), (12, 0.065655), (13, 0.114656), (15, 0.091724), (16, 0.045862), (18, 0.028664), (19, 0.068793), (23, 0.006879),
    )),
    Case("hours", "Часы", 70, (
        (9, 0.077861), (10, 0.077861), (11, 0.058396), (12, 0.077861), (13, 0.058396), (14, 0.038931), (16, 0.097326), (17, 0.098725), (18, 0.131633), (19, 0.098725), (20, 0.052653), (21, 0.042781), (22, 0.03949), (23, 0.036199), (24, 0.013163),
    )),
    Case("signs", "Знаки", 140, (
        (12, 0.047027), (13, 0.065837), (14, 0.056432), (16, 0.056432), (17, 0.056432), (18, 0.056432), (19, 0.056432), (20, 0.065837), (21, 0.123232), (22, 0.123232), (23, 0.110909), (24, 0.080101), (25, 0.043131), (26, 0.03697), (27, 0.021566),
    )),
    Case("durov", "Дуров", 380, (
        (18, 0.024801), (19, 0.024801), (20, 0.019841), (21, 0.01488), (22, 0.01488), (23, 0.01488), (24, 0.019841), (25, 0.264176), (26, 0.264176), (27, 0.274744), (28, 0.052835), (29, 0.00634), (30, 0.001585), (31, 0.001585), (32, 0.000634),
    )),
    Case("legend", "Легенда", 1300, (
        (24, 0.137097), (25, 0.114248), (26, 0.114248), (27, 0.100538), (28, 0.054839), (29, 0.33266), (30, 0.058215), (31, 0.058215), (32, 0.029939),
    ))
)}


# ---------------- чистая RNG-логика (тестируется отдельно) ----------------
def roll(rng, pool: Tuple[Tuple[int, float], ...]) -> int:
    """Взвешенный выбор item_id."""
    total = sum(w for _, w in pool)
    r = rng.random() * total
    for item_id, w in pool:
        r -= w
        if r <= 0:
            return item_id
    return pool[-1][0]


def fair_float(server_seed: str, client_seed: str, nonce: int) -> float:
    """Provably fair: float [0,1) из sha256(server:client:nonce). Детерминировано."""
    h = hashlib.sha256(f"{server_seed}:{client_seed}:{nonce}".encode()).hexdigest()
    return int(h[:12], 16) / float(16 ** 12)


def roll_fair(server_seed: str, client_seed: str, nonce: int,
              pool: Tuple[Tuple[int, float], ...]) -> int:
    """Взвешенный выбор по provably-fair float."""
    total = sum(w for _, w in pool)
    r = fair_float(server_seed, client_seed, nonce) * total
    for item_id, w in pool:
        r -= w
        if r <= 0:
            return item_id
    return pool[-1][0]


def upgrade_chance(src_price: int, target_price: int) -> float:
    """Шанс апгрейда: пропорционален отношению цен, минус маржа дома, кламп 2%%..90%%."""
    if target_price <= 0:
        return 0.0
    return min(0.90, max(0.02, src_price * 0.9 / target_price))


def roll_contract(rng, avg_value: float) -> int:
    """Контракт: сжигает предметы, выдаёт один с ценой вокруг средней.
    Тиры: 50%% дешёвые (0.30-0.75x avg), 38%% средние (0.75-1.45x), 12%% дорогие (1.45-2.8x).
    Матожидание множителя ~0.94 -> дом имеет преимущество."""
    tiers = ((0.50, 0.30, 0.75), (0.38, 0.75, 1.45), (0.12, 1.45, 2.80))
    r = rng.random()
    acc = 0.0
    lo, hi = tiers[-1][1], tiers[-1][2]
    for w, t_lo, t_hi in tiers:
        acc += w
        if r <= acc:
            lo, hi = t_lo, t_hi
            break
    target = avg_value * (lo + rng.random() * (hi - lo))
    pool = [it for it in ITEMS.values() if 0.25 * avg_value <= it.price <= 3.5 * avg_value]
    if not pool:
        pool = list(ITEMS.values())
    return min(pool, key=lambda it: abs(it.price - target)).id


def case_ev(case: Case) -> float:
    """Матожидание выплаты кейса (нормализовано на сумму весов)."""
    total_w = sum(w for _, w in case.pool)
    return sum(ITEMS[iid].price * w for iid, w in case.pool) / total_w


def case_rtp(case: Case) -> float:
    """Реальный RTP кейса: EV / цена."""
    return case_ev(case) / case.price if case.price else 0.0


def case_pwin(case: Case) -> float:
    """Вероятность отбить стоимость кейса (выплата >= цены)."""
    total_w = sum(w for _, w in case.pool)
    if not total_w:
        return 0.0
    return sum(w for iid, w in case.pool if ITEMS[iid].price >= case.price) / total_w
