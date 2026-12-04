# -*- coding: utf-8 -*-
"""Точка входа бота.

Цикл обработки событий (aiogram 3):
    Telegram long-polling → Dispatcher → Router(handlers) → EconomyService
    → asyncio.to_thread(CasinoRepository, BEGIN IMMEDIATE) → SQLite → ответ.

Запуск:  BOT_TOKEN=... MINIAPP_URL=https://<app>.vercel.app python main.py
"""
import asyncio
import logging
import sys

from aiogram import Bot, Dispatcher
from aiogram.client.default import DefaultBotProperties
from aiogram.enums import BotCommandScopeDefault, ParseMode
from aiogram.types import (
    BotCommand,
    MenuButtonWebApp,
    WebAppInfo,
)

from config import settings
from db.repository import CasinoRepository
from handlers import start
from services.economy import EconomyService


async def main() -> None:
    logging.basicConfig(
        level=logging.INFO,
        format="%(asctime)s %(levelname)s %(name)s: %(message)s",
    )

    if not settings.bot_token:
        sys.exit("BOT_TOKEN не задан: export BOT_TOKEN=123:ABC  (токен из @BotFather)")

    # 1. Инициализация БД (схема + сиды каталога) — идемпотентно
    repo = CasinoRepository(settings.db_path)
    repo.init_schema(start_balance=settings.start_balance)

    # 2. DI: обработчики получают зависимости через параметры (workflow data)
    dp = Dispatcher()
    dp["economy"] = EconomyService(repo)
    dp.include_router(start.router)

    # 3. Bot + меню-кнопка, открывающая Mini App («кнопка Играть»)
    bot = Bot(settings.bot_token,
              default=DefaultBotProperties(parse_mode=ParseMode.HTML))
    await bot.set_chat_menu_button(
        menu_button=MenuButtonWebApp(
            text="🎮 Играть",
            web_app=WebAppInfo(url=settings.miniapp_url),
        )
    )
    await bot.set_my_commands(
        [BotCommand(command="start", description="Открыть игру"),
         BotCommand(command="balance", description="Баланс и статистика")],
        scope=BotCommandScopeDefault(),
    )

    logging.info("Bot запущен, Mini App: %s", settings.miniapp_url)
    # 4. Основной цикл: long-polling (для продакшена под нагрузкой — webhook, см. README)
    await dp.start_polling(bot)


if __name__ == "__main__":
    asyncio.run(main())
