# -*- coding: utf-8 -*-
"""Роутер профиля: серверная проверка initData Telegram. Без валидной подписи
и настроенного BOT_TOKEN данных НЕ имитируются — честные статусы ошибок."""
from __future__ import annotations

import os
from typing import Optional

from fastapi import APIRouter, Header, HTTPException

from ..services.telegram import tg_user_of, validate_init_data

BOT_TOKEN = os.getenv("BOT_TOKEN", "")


def build_router() -> APIRouter:
    router = APIRouter()

    @router.get("/api/me")
    def me(x_telegram_init_data: Optional[str] = Header(default=None)):
        if not BOT_TOKEN:
            raise HTTPException(
                503, "BOT_TOKEN не настроен на сервере: проверка initData недоступна. "
                     "Раздел профиля работает в локальном режиме без серверных данных.")
        if not x_telegram_init_data:
            raise HTTPException(401, "Отсутствует Telegram initData")
        parsed = validate_init_data(x_telegram_init_data, BOT_TOKEN)
        if not parsed:
            raise HTTPException(401, "Подпись initData невалидна")
        user = tg_user_of(parsed)
        if not user:
            raise HTTPException(401, "initData не содержит пользователя")
        return {
            "user": {
                "id": int(user.get("id", 0)),
                "username": user.get("username"),
                "first_name": user.get("first_name"),
                "last_name": user.get("last_name"),
                "photo_url": user.get("photo_url"),
                "is_premium": bool(user.get("is_premium")),
            },
            "auth": "verified",
        }

    return router
