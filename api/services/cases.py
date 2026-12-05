# -*- coding: utf-8 -*-
"""Показательные наборы («кейсы») — редакционная кураторская подача рынка.

Модель v7 (арт-дирекшн): кейс — это НЕ лутбокс, а именованная подборка
реальных коллекций Telegram Gifts. Никаких случайных исходов, ставок и
платных наград: страница кейса показывает состав с ЖИВЫМИ floor-ценами,
суммарную стоимость содержимого и ссылки на реальные коллекции.

Что сохранено из истории проекта:
  - 32 предмета (slug = ключ живой коллекции Portals) и 6 именованных
    наборов с их оригинальным составом;
  - эталонные цены снапшота 28-29.10.2026 как честный фолбэк (live=False),
    когда источник ещё не отдал floor.

Единственный источник данных — GiftsService (registry.snapshot(),
серверная синхронизация floor каждые 60 минут). Адаптеры и ImageService
не затронуты.
"""
from __future__ import annotations

from dataclasses import dataclass
from typing import Dict, Tuple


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
    pool: Tuple[int, ...]   # id предметов в оригинальном порядке пула


# --- состав наборов (порядок предметов сохранён из оригинальных пулов) ---
CASES: Dict[str, Case] = {}


def _build() -> Dict[str, Case]:
    """Порядок предметов внутри набора — оригинальный (исторический пул)."""
    pools = {
        "sweet": (1, 2, 3, 4, 5, 6, 7, 8, 11, 12, 15, 23),
        "street": (5, 2, 7, 6, 8, 9, 10, 11, 12, 13, 15, 16, 18, 19, 23),
        "hours": (9, 10, 11, 12, 13, 14, 16, 17, 18, 19, 20, 21, 22, 23, 24),
        "signs": (12, 13, 14, 16, 17, 18, 19, 20, 21, 22, 23, 24, 25, 26, 27),
        "durov": (18, 19, 20, 21, 22, 23, 24, 25, 26, 27, 28, 29, 30, 31, 32),
        "legend": (24, 25, 26, 27, 28, 29, 30, 31, 32),
    }
    out: Dict[str, Case] = {}
    names = {"sweet": "Сладкий", "street": "Улица", "hours": "Часы",
             "signs": "Знаки", "durov": "Дуров", "legend": "Легенда"}
    for cid, pool in pools.items():
        out[cid] = Case(id=cid, name=names[cid], pool=pool)
    return out


CASES = _build()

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


# ---------------- живые цены (единый источник данных) ----------------
def live_items(gifts) -> Dict[int, dict]:
    """item_id -> {points, live, image, slug, name, floor_ton}.
    points = живой floor; при отсутствии — эталонная цена (live=False)."""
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
    """Состав набора в оригинальном порядке пулов."""
    return [dict(items[iid]) for iid in case.pool]


def showcase(gifts) -> list[dict]:
    """Публичные данные набора: состав с живыми ценами, суммарная стоимость
    содержимого (сумма floor), доля живых данных. Никаких шансов/ролов."""
    items = live_items(gifts)
    out = []
    for c in CASES.values():
        rows = case_rows(c, items)
        total = round(sum(r["points"] for r in rows), 2)
        live_cnt = sum(1 for r in rows if r["live"])
        out.append({
            "id": c.id, "name": c.name,
            "items_count": len(rows),
            "total_value": total,
            "live_count": live_cnt,
            "live_ratio": round(live_cnt / len(rows), 2) if rows else 0.0,
            "items": [{"id": r["id"], "name": r["name"], "slug": r["slug"],
                       "rarity": r["rarity"], "points": r["points"],
                       "live": r["live"], "image": r["image"],
                       "floor_ton": r["floor_ton"]} for r in rows],
        })
    return out
