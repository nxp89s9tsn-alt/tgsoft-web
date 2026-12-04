# -*- coding: utf-8 -*-
"""Ядро платформы: конфиг, логирование, HTTP-клиент с ретраями, rate limiting."""
import logging
import os
import re
import threading
import time
import urllib.error
import urllib.request

logging.basicConfig(level=os.getenv("LOG_LEVEL", "INFO"),
                    format="%(asctime)s %(levelname)s %(name)s: %(message)s")

UA = ("Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 "
      "(KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36")
BOT_TOKEN = os.getenv("BOT_TOKEN", "")
DATA_DIR = os.getenv("DATA_DIR", "")  # куда складывать дисковый кеш картинок


def norm_name(s: str) -> str:
    """Нормализация имени: типографские апострофы -> ASCII, lower, схлопнуть пробелы."""
    s = re.sub(r"[\u2019\u2018`']", "'", str(s))
    return re.sub(r"\s+", " ", s).casefold().strip()


class TokenBucket:
    """Минимальный rate limiter (токен-ведро) на внешний источник."""

    def __init__(self, rate_per_sec: float, burst: int = 1):
        self.rate = rate_per_sec
        self.capacity = burst
        self.tokens = float(burst)
        self.last = time.monotonic()
        self._lock = threading.Lock()

    def acquire(self) -> None:
        with self._lock:
            while True:
                now = time.monotonic()
                self.tokens = min(self.capacity, self.tokens + (now - self.last) * self.rate)
                self.last = now
                if self.tokens >= 1:
                    self.tokens -= 1
                    return
                time.sleep((1 - self.tokens) / self.rate)


def http_get_json(url: str, *, headers: dict = None, timeout: int = 15,
                  retries: int = 2, backoff: float = 0.8) -> dict:
    """GET JSON с ретраями на 429/5xx. Бросает RuntimeError после исчерпания."""
    last_err = None
    for attempt in range(retries + 1):
        if attempt:
            time.sleep(backoff * attempt)
        req = urllib.request.Request(url, headers={"User-Agent": UA, "Accept": "application/json",
                                                   **(headers or {})})
        try:
            with urllib.request.urlopen(req, timeout=timeout) as resp:
                import json
                return json.loads(resp.read().decode("utf-8"))
        except urllib.error.HTTPError as e:
            last_err = e
            if e.code in (429, 502, 503, 504):
                continue
            raise RuntimeError(f"HTTP {e.code}: {url}") from e
        except Exception as e:  # noqa: BLE001 — сеть/таймаут
            last_err = e
    raise RuntimeError(f"источник недоступен ({last_err}): {url}")


def http_get_bytes(url: str, *, timeout: int = 15) -> bytes:
    req = urllib.request.Request(url, headers={"User-Agent": UA})
    with urllib.request.urlopen(req, timeout=timeout) as resp:
        return resp.read()
