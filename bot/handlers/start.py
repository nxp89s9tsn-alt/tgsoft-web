# -*- coding: utf-8 -*-
"""Обработчики бота. Бот — точка входа в Mini App GIFTUM."""
from aiogram import Router
from aiogram.filters import CommandStart
from aiogram.types import KeyboardButton, Message, ReplyKeyboardMarkup, WebAppInfo

from config import settings

router = Router()

WELCOME = (
    "<b>GIFTUM</b> — коллекционные подарки Telegram: живой каталог NFT-коллекций "
    "с данными маркетплейсов.\n\n"
    "Внутри:\n"
    "— рыночные показатели и движение цен;\n"
    "— карточки коллекций с настоящими изображениями и floor-ценами;\n"
    "— избранное с отслеживанием стоимости;\n"
    "— обновление цен каждый час на сервере.\n\n"
    "Нажмите <b>ОТКРЫТЬ GIFTUM</b>, чтобы открыть приложение."
)


@router.message(CommandStart())
async def cmd_start(message: Message) -> None:
    kb = ReplyKeyboardMarkup(
        keyboard=[[KeyboardButton(
            text="ОТКРЫТЬ GIFTUM",
            web_app=WebAppInfo(url=settings.miniapp_url),
        )]],
        resize_keyboard=True,
        is_persistent=True,
        input_field_placeholder="Открыть GIFTUM",
    )
    await message.answer(WELCOME, reply_markup=kb)
