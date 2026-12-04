# -*- coding: utf-8 -*-
"""Конфигурация бота — только из переменных окружения, никаких секретов в коде."""
import os
from dataclasses import dataclass


def _env(name: str, default: str = "") -> str:
    return os.getenv(name, default)


@dataclass(frozen=True)
class Settings:
    bot_token: str = _env("BOT_TOKEN")
    miniapp_url: str = _env("MINIAPP_URL", "https://tgsoft-web.vercel.app")


settings = Settings()
