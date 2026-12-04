# -*- coding: utf-8 -*-
"""Сервис изображений: resolve slug -> реальный URL (Portals -> TonAPI), загрузка
с ретраями и дисковым кешем. Никаких сгенерированных картинок: недоступно = 404,
фронт показывает честный плейсхолдер."""
from __future__ import annotations

import logging
import threading

from ..cache import ImageCache
from ..core import http_get_bytes

log = logging.getLogger("giftum.images")


class ImageService:
    def __init__(self, gifts: "GiftsService"):  # noqa: F821
        self.gifts = gifts
        self.disk = ImageCache()
        self._resolve_lock = threading.Lock()

    def resolve(self, slug: str) -> str | None:
        g = self.gifts.by_slugs([slug]).get(slug)
        return g.image if g else None

    def load(self, url: str) -> tuple[bytes | None, str]:
        hit = self.disk.get(url)
        if hit:
            return hit, _ctype(hit, url)
        data = _fetch(url)
        if data:
            self.disk.put(url, data)
            return data, _ctype(data, url)
        return None, ""


def _ctype(data: bytes, url: str) -> str:
    if data[:8] == b"\x89PNG\r\n\x1a\n":
        return "image/png"
    if data[:3] == b"\xff\xd8\xff":
        return "image/jpeg"
    if url.lower().endswith(".webp") or (len(data) > 12 and data[8:12] == b"WEBP"):
        return "image/webp"
    return "application/octet-stream"


def _fetch(url: str) -> bytes | None:
    for attempt in range(2):
        try:
            return http_get_bytes(url, timeout=15)
        except Exception as e:  # noqa: BLE001
            log.warning("img fetch %s: %s (попытка %d)", url[:80], e, attempt + 1)
    return None
