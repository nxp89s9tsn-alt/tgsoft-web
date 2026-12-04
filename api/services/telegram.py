# -*- coding: utf-8 -*-
"""Telegram-сервис: серверная проверка initData (HMAC-SHA256, алгоритм Telegram).
Портировано из боевого кода (parse_qsl), дополнено replay-защитой по auth_date."""
import hashlib
import hmac
import json
import time
from typing import Optional
from urllib.parse import parse_qsl


def validate_init_data(init_data: str, bot_token: str, max_age: int = 86400) -> Optional[dict]:
    """Официальная проверка подписи Mini App. Возвращает parsed initData или None."""
    if not init_data or not bot_token:
        return None
    try:
        parsed = dict(parse_qsl(init_data, keep_blank_values=True))
    except Exception:
        return None
    received_hash = parsed.pop("hash", None)
    if not received_hash:
        return None
    data_check_string = "\n".join(f"{k}={v}" for k, v in sorted(parsed.items()))
    secret_key = hmac.new(b"WebAppData", bot_token.encode(), hashlib.sha256).digest()
    calculated = hmac.new(secret_key, data_check_string.encode(), hashlib.sha256).hexdigest()
    if not hmac.compare_digest(calculated, received_hash):
        return None
    try:
        if parsed.get("auth_date") and time.time() - int(parsed["auth_date"]) > max_age:
            return None  # подпись старше суток — отклоняем (replay protection)
    except ValueError:
        return None
    return parsed


def tg_user_of(parsed: dict) -> Optional[dict]:
    try:
        user = json.loads(parsed.get("user", "{}"))
        return user or None
    except Exception:
        return None
