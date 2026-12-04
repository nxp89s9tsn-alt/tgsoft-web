# -*- coding: utf-8 -*-
"""Каталог-сервис: единый DTO поверх реестра, пагинация/поиск/сортировка,
пакетная выдача по slugs."""
from __future__ import annotations

import logging
import re

from ..marketplaces.registry import GiftRegistry
from ..models import Gift, GiftPage

log = logging.getLogger("giftum.gifts")

SORTS = {
    "floor_desc": lambda g: (-(g.floor_ton or -1), g.name),
    "floor_asc": lambda g: (g.floor_ton if g.floor_ton is not None else 10**15, g.name),
    "supply_desc": lambda g: (-(g.supply or -1), g.name),
    "name_asc": lambda g: g.name.casefold(),
}


class GiftsService:
    def __init__(self, registry: GiftRegistry):
        self.registry = registry

    def list(self, *, search: str = "", sort: str = "floor_desc",
             page: int = 1, limit: int = 24) -> GiftPage:
        rows, stale, err = self.registry.snapshot()
        gifts = [self.registry.gift_for(r) for r in rows]
        for g in gifts:  # фолбэк-фото из TonAPI-кеша реестра
            if not g.image:
                img = self.registry.image_url(g.slug)
                if img:
                    g.image = img
                    g.image_source = "tonapi"
                    if "tonapi" not in g.sources:
                        g.sources.append("tonapi")
        q = re.sub(r"[\u2019']", "", (search or "")).casefold().strip()
        if q:
            gifts = [g for g in gifts if q in re.sub(r"[\u2019']", "", g.name).casefold()]
        key = SORTS.get(sort, SORTS["floor_desc"])
        gifts.sort(key=key)
        total = len(gifts)
        pages = max(1, (total + limit - 1) // limit)
        page = max(1, min(page, pages))
        items = gifts[(page - 1) * limit: page * limit]
        updated = items[0].updated_at if items else None
        return GiftPage(items=items, total=total, page=page, pages=pages,
                        stale=stale, updated_at=updated, error=err or None)

    def detail(self, slug: str) -> Gift | None:
        rows, stale, _ = self.registry.snapshot()
        for r in rows:
            if r["slug"] == slug:
                g = self.registry.gift_for(r)
                if not g.image:
                    img = self.registry.image_url(slug)
                    if img:
                        g.image = img
                        g.image_source = "tonapi"
                return g
        return None

    def by_slugs(self, slugs: list[str]) -> dict[str, Gift]:
        """Карта slug -> Gift (избранное, пакетные запросы фронта).
        BUGFIX аудита: в TonAPI-фолбэк раньше передавался SLUG вместо имени
        коллекции — поиск 'algorithmcup' не находил 'Algorithm Cup'."""
        rows, _, _ = self.registry.snapshot()
        name_of = {r["slug"]: (r.get("name") or r["slug"]) for r in rows}
        want = set(slugs)
        out: dict[str, Gift] = {}
        for r in rows:
            if r["slug"] in want:
                out[r["slug"]] = self.registry.gift_for(r)
        # коллекции без фото: кеш реестра, затем TonAPI-фолбэк по НАСТОЯЩЕМУ имени
        need_fallback: list[tuple[str, str]] = []
        for s in slugs:
            g = out.get(s)
            if g is None:
                out[s] = Gift(slug=s, name=name_of.get(s, s), sources=[], updated_at=None)
                need_fallback.append((s, name_of.get(s, s)))
            elif not g.image:
                img = self.registry.image_url(s)
                if img:
                    g.image = img
                    g.image_source = "tonapi"
                    if "tonapi" not in g.sources:
                        g.sources.append("tonapi")
                else:
                    need_fallback.append((s, g.name or name_of.get(s, s)))
        if need_fallback:
            self.registry.fill_missing(need_fallback)
            for s, _name in need_fallback:
                img = self.registry.image_url(s)
                if img:
                    out[s].image = img
                    out[s].image_source = "tonapi"
                    if "tonapi" not in out[s].sources:
                        out[s].sources.append("tonapi")
        return out
