# -*- coding: utf-8 -*-
"""Обработчики бота. Бот — «зеркало»: главная задача — завести пользователя в Mini App."""
from aiogram import Router
from aiogram.filters import Command, CommandStart
from aiogram.types import KeyboardButton, Message, ReplyKeyboardMarkup, WebAppInfo

from config import settings
from services.economy import EconomyService

router = Router()

WELCOME = (
    "🎁 <b>GRAMCASES</b> — кейсы с настоящими гифтами Telegram\n\n"
    "◉ Стартовый бонус: <b>50</b> GRAM уже на балансе\n"
    "📦 Открывай кейсы и выбивай гифты\n"
    "⬆️ Апгрейди их в более дорогие\n"
    "🔥 Собирай контракты из 3–5 гифтов\n"
    "🛒 Покупай и продавай на маркете\n\n"
    "Цены в GRAM. Жми <b>🎮 ИГРАТЬ</b> — игра откроется прямо в Telegram."
)


@router.message(CommandStart())
async def cmd_start(message: Message, economy: EconomyService) -> None:
    user = message.from_user
    await economy.get_or_create(user.id, user.username)
    kb = ReplyKeyboardMarkup(
        keyboard=[[KeyboardButton(text="🎮 ИГРАТЬ", web_app=WebAppInfo(url=settings.miniapp_url))]],
        resize_keyboard=True,
        is_persistent=True,
        input_field_placeholder="Жми ИГРАТЬ 🎮",
    )
    await message.answer(WELCOME, reply_markup=kb)


@router.message(Command("balance"))
async def cmd_balance(message: Message, economy: EconomyService) -> None:
    state = await economy.state(message.from_user.id)
    inv_value = sum(i["price"] for i in state["inventory"])
    await message.answer(
        f"◉ Баланс: <b>{state['balance']:,}</b> GRAM\n"
        f"📦 Гифтов: <b>{len(state['inventory'])}</b> (на {inv_value:,} GRAM)\n"
        f"🎁 Кейсов открыто: <b>{state['stats']['cases_opened']}</b>"
    )
