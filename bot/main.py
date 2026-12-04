# -*- coding: utf-8 -*-
"""Точка входа бота (v5: информационная платформа GIFTUM).

Бот — точка входа в Mini App: меню-кнопка и /start открывают веб-приложение.
Никаких игровых механик: кейсы, апгрейды и «бонусы» удалены по спецификации.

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
from handlers import start


async def main() -> None:
    logging.basicConfig(
        level=logging.INFO,
        format="%(asctime)s %(levelname)s %(name)s: %(message)s",
    )

    if not settings.bot_token:
        sys.exit("BOT_TOKEN не задан: export BOT_TOKEN=123:ABC  (токен из @BotFather)")

    dp = Dispatcher()
    dp.include_router(start.router)

    bot = Bot(settings.bot_token,
              default=DefaultBotProperties(parse_mode=ParseMode.HTML))
    await bot.set_chat_menu_button(
        menu_button=MenuButtonWebApp(
            text="Открыть GIFTUM",
            web_app=WebAppInfo(url=settings.miniapp_url),
        )
    )
    await bot.set_my_commands(
        [BotCommand(command="start", description="Открыть GIFTUM")],
        scope=BotCommandScopeDefault(),
    )

    logging.info("Bot запущен, Mini App: %s", settings.miniapp_url)
    await dp.start_polling(bot)


if __name__ == "__main__":
    asyncio.run(main())
