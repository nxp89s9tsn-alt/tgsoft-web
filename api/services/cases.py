# -*- coding: utf-8 -*-
"""Кейсы/апгрейд/контракты — восстановленный игровой слой v4 (из Git history
коммита be25bdc^: bot/services/catalog.py), переведённый на ЖИВЫЕ данные.

Что восстановлено один-в-один:
  - 32 предмета (slug = ключ живой коллекции Portals) и 6 кейсов с решёнными
    весами пула (веса не менялись — матрица шансов оригинальная);
  - provably fair: fair_float(server_seed, client_seed, nonce) на sha256;
  - upgrade_chance: пропорционален отношению стоимостей (×0.9 маржа дома),
    кламп 2%..90%;
  - контракт: сжигает 3-5 предметов, тиры 50% (0.30-0.75x), 38% (0.75-1.45x),
    12% (1.45-2.80x) от средней стоимости, результат = ближайший живой предмет.

Что изменилось (главное):
  - Стоимость предмета = ЖИВОЙ floor коллекции из единственного источника
    данных (GiftsService -> registry.snapshot(), синхронизация каждые 60 мин).
    Если источник не отдал floor — используется записанная эталонная цена с
    флагом live=False (никогда не выдаётся за живую).
  - Цена кейса = EV содержимого / RTP(0.97) и пересчитывается на каждый
    запрос -> обновляется автоматически вместе с рыночными данными.
  - Состояние игрока (баланс/инвентарь/история) хранится на клиенте
    (демо-очки без денежной стоимости): серверная SQLite /tmp была эфемерной
    (аудит v4), авторизация невозможна без BOT_TOKEN. Сервер отдаёт только
    исходы с доказательством честности.
"""
from __future__ import annotations

import hashlib
import time
import uuid
from dataclasses import dataclass
from typing import Dict, Tuple

RTP = 0.97          # восстановлено: return-to-player кейсов
UPGRADE_MARGIN = 0.9  # восстановлено: множитель в числителе шанса апгрейда


@dataclass(frozen=True)
class Item:
    id: int
    name: str
    rarity: str   # common | rare | epic | legendary | mythic
    ref_price: float  # эталонная цена снапшота 28-29.10.2026 (фолбэк, не живая)
    slug: str


@dataclass(frozen=True)
class Case:
    id: str
    name: str
    pool: Tuple[Tuple[int, float], ...]


ITEMS: Dict[int, Item] = {it.id: it for it in (
    Item( 1, "Happy Brownies", "common", 5, "happybrownie"),
    Item( 2, "Ice Creams", "common", 5, "icecream"),
    Item( 3, "Candy Canes", "common", 5, "candycane"),
    Item( 4, "Party Sparklers", "common", 6, "partysparkler"),
    Item( 5, "Snow Globes", "common", 7, "snowglobe"),
    Item( 6, "Evil Eyes", "common", 9, "evileye"),
    Item( 7, "Jelly Bunnies", "common", 9, "jellybunny"),
    Item( 8, "Sakura Flowers", "rare", 12, "sakuraflower"),
    Item( 9, "Top Hats", "rare", 11, "tophat"),
    Item(10, "Flying Brooms", "rare", 14, "flyingbroom"),
    Item(11, "Crystal Balls", "rare", 14, "crystalball"),
    Item(12, "Mad Pumpkins", "epic", 21, "madpumpkin"),
    Item(13, "Signet Rings", "epic", 40, "signetring"),
    Item(14, "Vintage Cigars", "epic", 46, "vintagecigar"),
    Item(15, "Sharp Tongues", "epic", 55, "sharptongue"),
    Item(16, "Swiss Watches", "epic", 65, "swisswatch"),
    Item(17, "Magic Potions", "epic", 75, "magicpotion"),
    Item(18, "Mini Oscars", "legendary", 78, "minioscar"),
    Item(19, "Ion Gems", "legendary", 85, "iongem"),
    Item(20, "Westside Signs", "legendary", 128, "westsidesign"),
    Item(21, "Loot Bags", "legendary", 141, "lootbag"),
    Item(22, "Astral Shards", "legendary", 147, "astralshard"),
    Item(23, "Nail Bracelets", "legendary", 149, "nailbracelet"),
    Item(24, "Durov's Glasses", "legendary", 229, "durovsglasses"),
    Item(25, "Precious Peaches", "mythic", 290, "preciouspeach"),
    Item(26, "Scared Cats", "mythic", 299, "scaredcat"),
    Item(27, "Durov's Caps", "mythic", 470, "durovscap"),
    Item(28, "Resistance Dogs", "mythic", 800, "resistancedog"),
    Item(29, "Heart Lockets", "mythic", 1444, "heartlocket"),
    Item(30, "Intelligence Cups", "mythic", 3099, "intelligencecup"),
    Item(31, "Algorithm Cups", "mythic", 3450, "algorithmcup"),
    Item(32, "Plush Pepes", "mythic", 7000, "plushpepe"),
)}

CASES: Dict[str, Case] = {c.id: c for c in (
    Case("sweet", "Сладкий", (
        (1, 0.111755), (2, 0.111755), (3, 0.089404), (4, 0.067053), (5, 0.055877), (6, 0.055877),
        (7, 0.055877), (8, 0.206106), (11, 0.137404), (12, 0.068702), (15, 0.037786), (23, 0.002405),
    )),
    Case("street", "Улица", (
        (5, 0.052524), (2, 0.026262), (7, 0.105048), (6, 0.105048), (8, 0.078786), (9, 0.091917),
        (10, 0.065655), (11, 0.052524), (12, 0.065655), (13, 0.114656), (15, 0.091724),
        (16, 0.045862), (18, 0.028664), (19, 0.068793), (23, 0.006879),
    )),
    Case("hours", "Часы", (
        (9, 0.077861), (10, 0.077861), (11, 0.058396), (12, 0.077861), (13, 0.058396), (14, 0.038931),
        (16, 0.097326), (17, 0.098725), (18, 0.131633), (19, 0.098725), (20, 0.052653),
        (21, 0.042781), (22, 0.03949), (23, 0.036199), (24, 0.013163),
    )),
    Case("signs", "Знаки", (
        (12, 0.047027), (13, 0.065837), (14, 0.056432), (16, 0.056432), (17, 0.056432), (18, 0.056432),
        (19, 0.056432), (20, 0.065837), (21, 0.123232), (22, 0.123232), (23, 0.110909),
        (24, 0.080101), (25, 0.043131), (26, 0.03697), (27, 0.021566),
    )),
    Case("durov", "Дуров", (
        (18, 0.024801), (19, 0.024801), (20, 0.019841), (21, 0.01488), (22, 0.01488), (23, 0.01488),
        (24, 0.019841), (25, 0.264176), (26, 0.264176), (27, 0.274744), (28, 0.052835),
        (29, 0.00634), (30, 0.001585), (31, 0.001585), (32, 0.000634),
    )),
    Case("legend", "Легенда", (
        (24, 0.137097), (25, 0.114248), (26, 0.114248), (27, 0.100538), (28, 0.054839),
        (29, 0.33266), (30, 0.058215), (31, 0.058215), (32, 0.029939),
    )),
)}


# ---------------- provably fair (восстановлено без изменений) ----------------
def fair_float(server_seed: str, client_seed: str, nonce: int) -> float:
    """float [0,1) из sha256(server:client:nonce). Детерминировано, проверяемо."""
    h = hashlib.sha256(f"{server_seed}:{client_seed}:{nonce}".encode()).hexdigest()
    return int(h[:12], 16) / float(16 ** 12)


def proof_of(server_seed: str, client_seed: str, nonce: int) -> dict:
    h = hashlib.sha256(f"{server_seed}:{client_seed}:{nonce}".encode()).hexdigest()
    return {"server_seed": server_seed, "client_seed": client_seed, "nonce": nonce,
            "hash": h, "roll": fair_float(server_seed, client_seed, nonce)}


def pick_weighted(rows: list[dict], roll: float) -> dict:
    """Взвешенный выбор по roll [0,1). ПОРЯДОК строк сохраняется: клиентская
    проверка cumsum-границ обязана идти в том же порядке, что и сервер."""
    total = sum(r["chance"] for r in rows)
    r = roll * total
    for row in rows:
        r -= row["chance"]
        if r <= 0:
            return row
    return rows[-1]


def upgrade_chance(src_value: float, target_value: float) -> float:
    """Восстановленная формула: min(0.90, max(0.02, src*0.9/tgt))."""
    if target_value <= 0:
        return 0.0
    return min(0.90, max(0.02, src_value * UPGRADE_MARGIN / target_value))


def contract_band(roll: float) -> tuple[float, float]:
    """Тир контракта по roll: 50% дешёвый, 38% средний, 12% дорогой (восстановлено)."""
    tiers = ((0.50, 0.30, 0.75), (0.38, 0.75, 1.45), (0.12, 1.45, 2.80))
    acc = 0.0
    for w, lo, hi in tiers:
        acc += w
        if roll <= acc:
            return lo, hi
    return tiers[-1][1], tiers[-1][2]


# ---------------- живые цены (единый источник данных) ----------------
def live_items(gifts) -> Dict[int, dict]:
    """item_id -> {points, live, image, slug, name, floor_ton}.
    points = live floor, при отсутствии — эталонная цена (live=False)."""
    slugs = [it.slug for it in ITEMS.values()]
    live_map = gifts.by_slugs(slugs)
    out: Dict[int, dict] = {}
    for iid, it in ITEMS.items():
        g = live_map.get(it.slug)
        floor = g.floor_ton if g else None
        out[iid] = {
            "id": iid, "name": it.name, "slug": it.slug, "rarity": it.rarity,
            "points": floor if floor is not None else it.ref_price,
            "live": floor is not None,
            "image": g.image if g else None,
            "floor_ton": floor,
        }
    return out


def case_rows(case: Case, items: Dict[int, dict]) -> list[dict]:
    """Строки пула кейса с шансами (веса восстановлены как есть)."""
    total_w = sum(w for _, w in case.pool)
    return [dict(items[iid], chance=w / total_w) for iid, w in case.pool]


def case_stats(rows: list[dict]) -> tuple[float, float, float]:
    """(price, ev, p_win) по живым стоимостям. price = EV / RTP."""
    ev = sum(r["points"] * r["chance"] for r in rows)
    price = ev / RTP if ev > 0 else 0.0
    p_win = sum(r["chance"] for r in rows if r["points"] >= price)
    return round(price, 2), round(ev, 2), round(p_win, 4)


def case_price(rows: list[dict]) -> float:
    ev = sum(r["points"] * r["chance"] for r in rows)
    return round(ev / RTP, 2) if ev > 0 else 0.0


def new_seed() -> str:
    return uuid.uuid4().hex[:16]


def new_nonce() -> int:
    return int(time.time() * 1000)


def clamp_seed(s: str) -> str:
    s = (s or "").strip()
    return s[:120] if s else "giftum"
