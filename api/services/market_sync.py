# -*- coding: utf-8 -*-
"""Сервис рыночных данных: синхронизация floor-цен каждые 60 минут на сервере.

Гарантии (по спецификации):
  1. Фоновый поток-демон синхронизирует снапшот рынка каждые SYNC_INTERVAL
     секунд (3600 = 60 минут), пока инстанс жив.
  2. Ленивая догрузка: если данные старше интервала, любой входящий запрос
     запускает фоновое обновление, не блокируя ответ (single-flight).
  3. Хранится последний УСПЕШНЫЙ снапшот: при недоступности источника он
     отдаётся с пометкой stale. Старые цены никогда не выдаются за текущие.
  4. Метаданные последней успешной синхронизации сохраняются на диск (/tmp,
     best-effort в рамках жизни инстанса) и читаются при холодном старте.
  5. /api/market/status отдаёт честные last_sync_at / age / next_sync.
  6. После каждой успешной синхронизации фоново прогревается TonAPI-фолбэк
     изображений для коллекций без фото в Portals: холодный инстанс сам
     закрывает пробелы за ~10 с, не блокируя ответы API.
"""
from __future__ import annotations

import json
import logging
import os
import threading
import time
from datetime import datetime, timezone

log = logging.getLogger("giftum.market_sync")

SYNC_INTERVAL = 60 * 60  # 60 минут — требование спецификации
STATE_DIR = os.getenv("DATA_DIR", "/tmp/giftum_state")
STATE_FILE = os.path.join(STATE_DIR, "market_state.json")


def _iso(ts: float) -> str | None:
    if not ts:
        return None
    return datetime.fromtimestamp(ts, tz=timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")


class MarketSync:
    """Обёртка над реестром: расписание 60-мин + ленивое обновление + метрики."""

    def __init__(self, registry):
        self.registry = registry
        self.lock = threading.Lock()
        self.refreshing = False
        self.last_sync_at: float = 0.0        # последняя УСПЕШНАЯ синхронизация
        self.last_attempt_at: float = 0.0
        self.last_error: str = ""
        self.last_count: int = 0
        self._warming = False
        self._stop = threading.Event()
        self._load_state()
        self._thread = threading.Thread(target=self._loop, name="market-sync", daemon=True)
        self._thread.start()

    # ---------- состояние ----------
    def _load_state(self) -> None:
        try:
            with open(STATE_FILE, "r", encoding="utf-8") as f:
                st = json.load(f)
            self.last_sync_at = float(st.get("last_sync_at") or 0)
            self.last_count = int(st.get("count") or 0)
            log.info("market_sync: восстановлено состояние, last_sync=%s",
                     st.get("last_sync_iso"))
        except (OSError, ValueError, TypeError):
            pass

    def _save_state(self) -> None:
        try:
            os.makedirs(STATE_DIR, exist_ok=True)
            with open(STATE_FILE, "w", encoding="utf-8") as f:
                json.dump({"last_sync_at": self.last_sync_at,
                           "last_sync_iso": _iso(self.last_sync_at),
                           "count": self.last_count}, f)
        except (OSError, TypeError):
            pass

    # ---------- фоновый цикл ----------
    def _loop(self) -> None:
        # первая синхронизация — сразу при старте инстанса
        while not self._stop.is_set():
            self.refresh(background=True)
            self._stop.wait(SYNC_INTERVAL)

    def refresh(self, background: bool = False) -> bool:
        """Одна синхронизация. Возвращает True, если данные свежие (успех/кеш)."""
        with self.lock:
            if self.refreshing:
                return self.age_seconds() < SYNC_INTERVAL
            self.refreshing = True
        self.last_attempt_at = time.time()
        rows_for_warmup: list = []
        try:
            rows, stale, err = self.registry.snapshot(force=True)
            with self.lock:
                if rows and not stale:
                    self.last_sync_at = time.time()
                    self.last_error = ""
                    self.last_count = len(rows)
                    self._save_state()
                    rows_for_warmup = rows
                elif err:
                    self.last_error = err
            ok = bool(rows) and not stale
            if background and err:
                log.warning("фоновая синхронизация: %s", err)
            # прогрев фолбэка изображений после успешной синхронизации
            if rows_for_warmup:
                self._warm_images(rows_for_warmup)
            return ok
        finally:
            with self.lock:
                self.refreshing = False

    def _warm_images(self, rows: list) -> None:
        """Фоновый прогрев TonAPI-фолбэка для коллекций без фото в Portals:
        новый инстанс сам закрывает пробелы за ~10 с после холодного старта,
        не блокируя ответы API. Повторный запуск не наслаивается."""
        pairs = [(r["slug"], r.get("name") or r["slug"])
                 for r in rows if not r.get("image")]
        if not pairs:
            return
        if self._warming:
            return
        self._warming = True

        def _run():
            try:
                self.registry.fill_missing(pairs)
                log.info("прогрев изображений: %d коллекций", len(pairs))
            except Exception as e:  # noqa: BLE001
                log.warning("прогрев изображений: %s", e)
            finally:
                self._warming = False

        threading.Thread(target=_run, name="img-warmup", daemon=True).start()

    # ---------- публичное ----------
    def ensure_fresh(self) -> None:
        """Ленивое обновление: если данным больше 60 минут — фоновый рефреш."""
        if self.age_seconds() >= SYNC_INTERVAL and not self.refreshing:
            threading.Thread(target=self.refresh,
                             kwargs={"background": True}, daemon=True).start()

    def age_seconds(self) -> float:
        if not self.last_sync_at:
            return float("inf")
        return time.time() - self.last_sync_at

    def status(self) -> dict:
        age = self.age_seconds()
        return {
            "interval_minutes": SYNC_INTERVAL // 60,
            "last_sync_at": _iso(self.last_sync_at),
            "age_minutes": None if age == float("inf") else round(age / 60, 1),
            "stale": age == float("inf") or age > SYNC_INTERVAL,
            "refreshing": self.refreshing,
            "next_sync_at": _iso((self.last_sync_at + SYNC_INTERVAL)
                                 if self.last_sync_at else time.time()),
            "last_error": self.last_error,
            "collections": getattr(self, "last_count", 0),
        }
