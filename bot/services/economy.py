# -*- coding: utf-8 -*-
"""EconomyService — тонкий async-фасад над CasinoRepository.

Разделение слоёв: обработчики aiogram / API знают только про сервис,
сервис знает только про репозиторий, репозиторий — про SQL.
SQLite-операции синхронные, поэтому уезжают в threadpool (asyncio.to_thread).
"""
from __future__ import annotations

import asyncio
from typing import List

from db.repository import CasinoRepository


class EconomyService:
    def __init__(self, repo: CasinoRepository):
        self._repo = repo

    async def get_or_create(self, user_id: int, username: str | None = None) -> int:
        return await asyncio.to_thread(self._repo.get_or_create, user_id, username)

    async def state(self, user_id: int) -> dict:
        return await asyncio.to_thread(self._repo.get_state, user_id)

    async def balance(self, user_id: int) -> int:
        return await asyncio.to_thread(self._repo.get_balance, user_id)

    async def open_case(self, user_id: int, case_id: str) -> dict:
        return await asyncio.to_thread(self._repo.open_case, user_id, case_id)

    async def upgrade(self, user_id: int, inv_id: int, target_item_id: int) -> dict:
        return await asyncio.to_thread(self._repo.upgrade, user_id, inv_id, target_item_id)

    async def contract(self, user_id: int, inv_ids: List[int]) -> dict:
        return await asyncio.to_thread(self._repo.contract, user_id, list(inv_ids))

    async def sell(self, user_id: int, inv_id: int) -> dict:
        return await asyncio.to_thread(self._repo.sell_item, user_id, inv_id)

    async def buy(self, user_id: int, item_id: int) -> dict:
        return await asyncio.to_thread(self._repo.buy_item, user_id, item_id)
