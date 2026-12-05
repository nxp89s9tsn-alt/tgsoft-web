# -*- coding: utf-8 -*-
"""Адаптеры маркетплейсов. Каждый источник — свой класс с единым контрактом."""
from __future__ import annotations

import logging
import re
import time
from abc import ABC, abstractmethod
from datetime import datetime, timezone

from ..core import TokenBucket

log = logging.getLogger("giftum.marketplaces")


def now_iso() -> str:
    return datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")


class RawCollection(dict):
    """Сырая запись коллекции. Адаптер приводит поля к этому виду;
    неизвестные источнику поля отсутствуют (не имитируются)."""


class MarketplaceAdapter(ABC):
    name: str = "base"
    kind: str = "primary"          # primary | fallback | disabled

    def __init__(self):
        self.bucket = TokenBucket(1.5, burst=2)
        self.last_ok: float = 0.0
        self.last_error: str = ""

    @abstractmethod
    def fetch_collections(self) -> list[RawCollection]:
        """Полный/частичный список коллекций в RawCollection-виде."""

    def status(self) -> dict:
        fresh = time.time() - self.last_ok < 600
        if self.kind == "disabled":
            st = "disabled"
        elif not self.last_ok:
            st = "down"
        elif fresh:
            st = "ok"
        else:
            st = "stale"
        return {"name": self.name, "kind": self.kind, "status": st,
                "detail": self.last_error,
                "updated_at": now_iso() if self.last_ok else None}


class PortalsAdapter(MarketplaceAdapter):
    """Portals (portal-market.com) — основной маркетплейс Telegram Gifts.
    Публичный листинг коллекций: имя, slug, фото, floor, supply, листинги, объёмы.
    Токен опционален (env PORTALS_TOKEN) — нужен только для поиска листингов.
    Лимит площадки ~1.5 req/s — держим токен-ведро."""

    name = "Portals"
    kind = "primary"
    BASE = "https://portal-market.com/api"

    def __init__(self, token: str = ""):
        super().__init__()
        self.token = token or ""
        # 60 минут — период синхронизации floor-цен по регламенту.
        # Раньше тут было 90 секунд: каждое обращение било в Portals.
        self.cache_ttl = 60 * 60

    def _headers(self) -> dict:
        h = {}
        if self.token:
            h["Authorization"] = self.token
        return h

    def fetch_collections(self) -> list[RawCollection]:
        self.bucket.acquire()
        d = self._get("/collections", {"limit": 300, "offset": 0})
        out: list[RawCollection] = []
        changes = d.get("floor_changes") or {}
        for c in d.get("collections") or []:
            out.append(RawCollection(
                slug=c.get("short_name") or "",
                name=c.get("name") or "",
                image=(c.get("photo_url") or "").strip() or None,
                image_source="portals" if (c.get("photo_url") or "").strip() else None,
                floor_ton=_f(c.get("floor_price")),
                floor_change_24h=_f(changes.get(c.get("id", ""))),
                supply=_i(c.get("supply")),
                listed_count=_i(c.get("listed_count")),
                sales_24h=_i(c.get("sales_24h_count")),
                market_cap_ton=_f(c.get("market_cap")),
                day_volume_ton=_f(c.get("day_volume")),
                external_url=f"https://t.me/nft/{c.get('short_name')}" if c.get("short_name") else None,
            ))
        self.last_ok = time.time()
        self.last_error = ""
        log.info("Portals: %d коллекций", len(out))
        return out

    def _get(self, path: str, params: dict) -> dict:
        import urllib.parse
        from ..core import http_get_json
        url = self.BASE + path + "?" + urllib.parse.urlencode(params)
        try:
            return http_get_json(url, headers=self._headers(), timeout=15)
        except RuntimeError as e:
            self.last_error = str(e)
            raise


class TonApiAdapter(MarketplaceAdapter):
    """TonAPI (tonapi.io) — фолбэк: резолвит NFT-коллекцию Telegram-гифта по имени,
    отдаёт адрес коллекции и превью (cache.tonapi.io). Без ключа, публично."""

    name = "TonAPI"
    kind = "fallback"
    BASE = "https://tonapi.io/v2"

    def __init__(self):
        super().__init__()
        self.bucket = TokenBucket(2, burst=3)

    def resolve_collection(self, name: str) -> RawCollection | None:
        """Ищет NFT-коллекцию гифта. Ищем записи '· collection' (именно они
        являются коллекциями); раньше код требовал подстроку 'account' и
        пропускал нужные результаты. Сравнение имён терпимо к единственному/
        множественному числу ('Algorithm Cup' vs 'Algorithm Cups').
        Фикс аудита: имена с особыми символами могли давать 400 от TonAPI —
        делаем до трёх попыток с progressively упрощённым именем."""
        from ..core import http_get_json, norm_name

        attempts, seen = [], set()
        clean = re.sub(r"[^\w\s]", " ", name)
        clean = re.sub(r"\s+", " ", clean).strip()
        for cand in (name, clean, clean.rsplit(" ", 1)[0] if " " in clean else clean,
                     clean.split(" ", 1)[0] if clean else name):
            c = (cand or "").strip()
            if c and c not in seen:
                seen.add(c)
                attempts.append(c)

        for attempt in attempts:
            self.bucket.acquire()
            try:
                d = http_get_json(f"{self.BASE}/accounts/search?name={urllib_quote(attempt)}",
                                  timeout=15)
            except (RuntimeError, Exception) as e:  # noqa: BLE001
                self.last_error = f"search: {e}"
                continue  # 400/сеть — пробуем упрощённое имя

            def key(s: str) -> str:
                k = norm_name(s)
                return k[:-1] if k.endswith("s") else k

            want = key(name)
            rows = d.get("addresses") or []
            # приоритет: сначала '· collection', затем остальные подходящие
            ranked = sorted(rows, key=lambda a: 0 if "· collection" in (a.get("name") or "") else 1)
            for a in ranked:
                n = a.get("name") or ""
                if "· collection" not in n and "· account" not in n:
                    continue
                base = n.replace("· collection", "").replace("· account", "")
                if key(base) == want:
                    self.last_ok = time.time()
                    self.last_error = ""
                    return RawCollection(
                        slug="", name=name,
                        address=a.get("address"),
                        image=a.get("preview"),
                        image_source="tonapi" if a.get("preview") else None,
                    )
        self.last_error = "коллекция не найдена в поиске"
        return None

    def fetch_collections(self) -> list[RawCollection]:  # контракт ABC, не используется
        return []


def urllib_quote(s: str) -> str:
    import urllib.parse
    return urllib.parse.quote(s)


def _f(v) -> float | None:
    try:
        f = float(v)
        return f if f == f else None  # NaN guard
    except (TypeError, ValueError):
        return None


def _i(v) -> int | None:
    try:
        return int(v)
    except (TypeError, ValueError):
        return None
