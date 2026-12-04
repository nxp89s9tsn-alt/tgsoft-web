# -*- coding: utf-8 -*-
"""Кеши: TTL-кеш в памяти с single-flight + дисковый кеш изображений."""
import hashlib
import json
import os
import threading
import time
from pathlib import Path

from .core import DATA_DIR


class TTLCache:
    """Потокобезопасный TTL-кеш с single-flight: параллельные запросы ждут один."""

    def __init__(self):
        self._data: dict = {}
        self._exp: dict = {}
        self._lock = threading.Lock()
        self._flight: dict = {}

    def get(self, key: str):
        with self._lock:
            exp = self._exp.get(key)
            if exp is None or exp < time.time():
                return None
            return self._data[key]

    def get_stale(self, key: str):
        """Последнее валидное значение независимо от TTL — для stale-while-error."""
        with self._lock:
            return self._data.get(key)

    def put(self, key: str, value, ttl: float) -> None:
        with self._lock:
            self._data[key] = value
            self._exp[key] = time.time() + ttl

    def flight(self, key: str) -> bool:
        """Занять single-flight. True -> мы первые, идём в сеть. False -> ждём."""
        with self._lock:
            if key not in self._flight:
                self._flight[key] = threading.Event()
                return True
            ev = self._flight[key]
        ev.wait(timeout=10)
        return False

    def release(self, key: str) -> None:
        with self._lock:
            ev = self._flight.pop(key, None)
        if ev:
            ev.set()


class ImageCache:
    """Дисковый кеш байтов изображений: {dir}/{md5(url)}.{ext}."""

    def __init__(self, base_dir: str = None):
        self.dir = Path(base_dir or (DATA_DIR or "/tmp/giftum_cache")) / "img"
        try:
            self.dir.mkdir(parents=True, exist_ok=True)
        except OSError:
            self.dir = Path("/tmp/giftum_cache/img")
            self.dir.mkdir(parents=True, exist_ok=True)

    def path_for(self, url: str) -> Path:
        h = hashlib.md5(url.encode()).hexdigest()
        ext = ".png" if ".png" in url.lower() else ".webp" if ".webp" in url.lower() else ".jpg"
        return self.dir / (h + ext)

    def get(self, url: str):
        p = self.path_for(url)
        if p.exists() and time.time() - p.stat().st_mtime < 86400 * 7:
            try:
                return p.read_bytes()
            except OSError:
                return None
        return None

    def put(self, url: str, data: bytes) -> None:
        try:
            self.path_for(url).write_bytes(data)
        except OSError:
            pass

    def size(self) -> int:
        total = 0
        try:
            for f in self.dir.iterdir():
                total += f.stat().st_size
        except OSError:
            pass
        return total


def json_dumps(obj) -> str:
    return json.dumps(obj, ensure_ascii=False, separators=(",", ":"))
