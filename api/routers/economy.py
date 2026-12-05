# -*- coding: utf-8 -*-
"""Публичные наборы («кейсы») — HTTP-контракт шоукейса.

v7 (арт-дирекшн): только детерминированные данные. Роловые эндпоинты
(/api/case/open, /api/upgrade/roll, /api/contract/roll, /api/fair/verify)
удалены вместе с игровой моделью EV/RTP — приложение больше не содержит
случайных денежных исходов, ставок и платных наград.

Сервер отдаёт состав наборов с живыми floor-ценами из единственного
источника (GiftsService) и суммарную стоимость содержимого.
"""
from __future__ import annotations

import logging

from fastapi import APIRouter

from ..services import cases
from ..services.gifts import GiftsService

log = logging.getLogger("giftum.router.economy")


def build_router(gifts: GiftsService) -> APIRouter:
    router = APIRouter()

    @router.get("/api/cases")
    def cases_list():
        """Именованные подборки коллекций: состав + живые цены (floor
        синхронизируется каждые 60 минут) + суммарная стоимость содержимого."""
        return {
            "cases": cases.showcase(gifts),
            "currency": "GRAM",
            "model": "total_value = сумма живых floor содержимого; "
                     "подборки именованные, без случайных исходов",
        }

    return router
