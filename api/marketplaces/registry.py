# -*- coding: utf-8 -*-
"""Реестр источников: слияние Portals + TonAPI-фолбэк, статусы, stale-семантика."""
from __future__ import annotations

import logging
import os
import threading

from ..cache import TTLCache
from ..models import Gift
from .adapters import MarketplaceAdapter, PortalsAdapter, TonApiAdapter, now_iso

log = logging.getLogger("giftum.registry")


class GetgemsAdapterStub:
    """Getgems: публичный GraphQL закрыт для серверных запросов из этого окружения
    (CloudFront 403, проверено 2026-12). Адаптер намеренно не имитирует данные —
    источник помечается disabled до появления доступного интерфейса."""

    name = "Getgems"
    kind = "disabled"
    last_ok = 0.0
    last_error = "публичный API недоступен (403 CloudFront); требует официальный доступ"

    def status(self) -> dict:
        return {"name": self.name, "kind": self.kind, "status": "disabled",
                "detail": self.last_error, "updated_at": None}


class GiftRegistry:
    """Единая точка данных о коллекциях. Portals — primary, TonAPI — фолбэк фото/адреса.
    При недоступности Portals отдаёт последний валидный снапшот с пометкой stale."""

    def __init__(self, portals: MarketplaceAdapter | None = None,
                 tonapi: TonApiAdapter | None = None):
        # BUGFIX аудита: токен из env раньше игнорировался — адаптер создавался без него
        self.portals = portals or PortalsAdapter(token=os.getenv("PORTALS_TOKEN", ""))
        self.tonapi = tonapi or TonApiAdapter()
        self.getgems = GetgemsAdapterStub()
        self.cache = TTLCache()
        self._lock = threading.Lock()
        self._image_urls: dict[str, str] = {}     # slug -> URL (фолбэк после Portals)
        self._addresses: dict[str, str] = {}

    # ---------- основной снапшот ----------
    def snapshot(self, force: bool = False) -> tuple[list[dict], bool, str]:
        """[(RawCollection...) как dict], stale, error. TTL задаёт адаптер
        (60 мин — по регламенту синхронизации), stale-while-error.
        force=True — игнорировать TTL и сходить в источник прямо сейчас."""
        key = "collections"
        if not force:
            hit = self.cache.get(key)
            if hit is not None:
                return hit, False, ""
        err = ""
        if self.cache.flight(key):
            try:
                with self._lock:
                    rows = self.portals.fetch_collections()
                for r in rows:
                    if r.get("image"):
                        self._image_urls[r["slug"]] = r["image"]
                self.cache.put(key, rows, self.portals.cache_ttl)
                self.cache.release(key)
                return rows, False, ""
            except Exception as e:  # noqa: BLE001
                err = str(e)
                log.warning("Portals недоступен: %s", e)
                self.cache.release(key)
        else:
            pass  # другой поток уже обновляет
        stale = self.cache.get_stale(key)
        if stale:
            return stale, True, err
        return [], True, err or "нет данных ни из одного источника"

    def gift_for(self, raw: dict, extra_image: str | None = None,
                 extra_source: str | None = None) -> Gift:
        img = raw.get("image") or extra_image
        srcs = ["portals"]
        img_src = raw.get("image_source")
        if extra_image and not raw.get("image"):
            srcs.append("tonapi")
            img_src = extra_source or "tonapi"
        return Gift(
            slug=raw["slug"], name=raw["name"],
            image=img, image_source=img_src,
            floor_ton=raw.get("floor_ton"), floor_change_24h=raw.get("floor_change_24h"),
            supply=raw.get("supply"), listed_count=raw.get("listed_count"),
            sales_24h=raw.get("sales_24h"), market_cap_ton=raw.get("market_cap_ton"),
            day_volume_ton=raw.get("day_volume_ton"),
            address=raw.get("address") or self._addresses.get(raw["slug"]),
            external_url=raw.get("external_url"),
            sources=srcs, updated_at=now_iso(),
        )

    # ---------- фолбэк фото/адреса через TonAPI ----------
    def fill_missing(self, slugs_names: list[tuple[str, str]]) -> None:
        """Для коллекций без фото пробует TonAPI. Результат кешируется на 6ч."""
        for slug, name in slugs_names:
            key = f"tonapi:{slug}"
            hit = self.cache.get(key)
            if hit is None and self.cache.get_stale(key) is None and self.cache.flight(key):
                try:
                    res = self.tonapi.resolve_collection(name)
                    hit = res or {"slug": slug, "miss": True}
                    self.cache.put(key, hit, 6 * 3600)
                finally:
                    self.cache.release(key)
            if hit and not hit.get("miss"):
                if hit.get("image"):
                    self._image_urls[slug] = hit["image"]
                if hit.get("address"):
                    self._addresses[slug] = hit["address"]

    def image_url(self, slug: str) -> str | None:
        return self._image_urls.get(slug)

    def statuses(self) -> list[dict]:
        return [self.portals.status(), self.tonapi.status(), self.getgems.status()]
