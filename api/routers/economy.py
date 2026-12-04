# -*- coding: utf-8 -*-
"""Роутер экономики: состояние, кейсы (provably fair), апгрейд, контракты,
магазин, бонус, история. Данные каталога обогащаются живыми коллекциями (slug)."""
from __future__ import annotations

import asyncio
import logging
import os
from typing import List, Optional

from fastapi import APIRouter, Header, HTTPException
from pydantic import BaseModel

from bot.db.repository import CasinoRepository, EconomyError
from bot.services.catalog import CASES, ITEMS, case_pwin, case_rtp

from ..services.gifts import GiftsService
from ..services.telegram import tg_user_of, validate_init_data

log = logging.getLogger("giftum.router.economy")

BOT_TOKEN = os.getenv("BOT_TOKEN", "")
DB_PATH = os.getenv("CASINO_DB", "/tmp/casino.db" if os.getenv("VERCEL") else "casino.db")
_repo = CasinoRepository(DB_PATH)
_repo.init_schema()


class CaseIn(BaseModel):
    case_id: str
    client_seed: str = ""


class UpgradeIn(BaseModel):
    inv_id: int
    target_item_id: int


class ContractIn(BaseModel):
    inv_ids: List[int]


class InvIn(BaseModel):
    inv_id: int


class BuyIn(BaseModel):
    item_id: int


def build_router(gifts: GiftsService) -> APIRouter:
    router = APIRouter()

    def current_user(x_telegram_init_data: Optional[str]) -> tuple:
        if BOT_TOKEN and x_telegram_init_data:
            parsed = validate_init_data(x_telegram_init_data, BOT_TOKEN)
            if not parsed:
                raise HTTPException(401, "initData: подпись невалидна")
            user = tg_user_of(parsed)
            if not user:
                raise HTTPException(401, "initData: user отсутствует")
            uid, username, dev = int(user["id"]), user.get("username"), False
        else:
            uid, username, dev = 777000, "dev_user", True
        _repo.get_or_create(uid, username)
        return uid, username, dev

    def run(fn, *a):
        try:
            return fn(*a)
        except EconomyError as e:
            raise HTTPException(400, str(e))

    def enrich(items: list[dict]) -> list[dict]:
        """Добавляет slug и живые данные коллекции (floor TON, изображение) к предметам."""
        slugs = {}
        for it in items:
            cat = ITEMS.get(it.get("id"))
            if cat:
                it["slug"] = cat.slug
                slugs[cat.slug] = cat.name
        if slugs:
            live = gifts.by_slugs(list(slugs))
            for it in items:
                g = live.get(it.get("slug"))
                if g:
                    it["live"] = {"floor_ton": g.floor_ton, "image": g.image,
                                  "external_url": g.external_url,
                                  "updated_at": g.updated_at}
        return items

    @router.get("/api/state")
    def state(x_telegram_init_data: Optional[str] = Header(default=None)):
        uid, username, dev = current_user(x_telegram_init_data)
        st = run(_repo.get_state, uid)
        st["inventory"] = enrich(st["inventory"])
        st["fair_hash"] = run(_repo.get_fair_state, uid)["hash"]
        st["user"] = {"id": uid, "username": username, "dev_mode": dev}
        return st

    @router.get("/api/cases")
    def cases():
        """Каталог кейсов: состав с slug, живым floor и прозрачными шансами."""
        out = []
        for c in CASES.values():
            total_w = sum(w for _, w in c.pool)
            out.append({
                "id": c.id, "name": c.name, "price": c.price,
                "rtp": round(case_rtp(c), 4),
                "p_win": round(case_pwin(c), 4),
                # ПОРЯДОК ПУЛА сохраняется как на сервере: клиентская проверка
                # маппинга cumsum-границ обязана идти в том же порядке
                "items": [{"id": iid, "points": ITEMS[iid].price,
                           "slug": ITEMS[iid].slug, "name": ITEMS[iid].name,
                           "rarity": ITEMS[iid].rarity,
                           "chance": w / total_w}
                          for iid, w in c.pool],
            })
        return {"cases": out}

    @router.post("/api/case/open")
    def case_open(body: CaseIn, x_telegram_init_data: Optional[str] = Header(default=None)):
        uid, _, _ = current_user(x_telegram_init_data)
        res = run(_repo.open_case, uid, body.case_id, body.client_seed)
        res["item"] = enrich([res["item"]])[0]
        return res

    @router.post("/api/upgrade")
    def upgrade(body: UpgradeIn, x_telegram_init_data: Optional[str] = Header(default=None)):
        uid, _, _ = current_user(x_telegram_init_data)
        return run(_repo.upgrade, uid, body.inv_id, body.target_item_id)

    @router.post("/api/contract")
    def contract(body: ContractIn, x_telegram_init_data: Optional[str] = Header(default=None)):
        uid, _, _ = current_user(x_telegram_init_data)
        return run(_repo.contract, uid, body.inv_ids)

    @router.post("/api/sell")
    def sell(body: InvIn, x_telegram_init_data: Optional[str] = Header(default=None)):
        uid, _, _ = current_user(x_telegram_init_data)
        return run(_repo.sell_item, uid, body.inv_id)

    @router.post("/api/buy")
    def buy(body: BuyIn, x_telegram_init_data: Optional[str] = Header(default=None)):
        uid, _, _ = current_user(x_telegram_init_data)
        return run(_repo.buy_item, uid, body.item_id)

    @router.post("/api/bonus")
    def bonus(x_telegram_init_data: Optional[str] = Header(default=None)):
        uid, _, _ = current_user(x_telegram_init_data)
        return run(_repo.claim_bonus, uid)

    @router.get("/api/history")
    def history(x_telegram_init_data: Optional[str] = Header(default=None),
                limit: int = 30):
        uid, _, _ = current_user(x_telegram_init_data)
        rows = _repo.history(uid, limit=min(max(limit, 1), 100))
        return {"history": rows}

    @router.get("/api/fair/state")
    def fair_state(x_telegram_init_data: Optional[str] = Header(default=None)):
        uid, _, _ = current_user(x_telegram_init_data)
        return run(_repo.get_fair_state, uid)

    @router.post("/api/dev/topup")
    def dev_topup(x_telegram_init_data: Optional[str] = Header(default=None)):
        uid, _, dev = current_user(x_telegram_init_data)
        if not dev:
            raise HTTPException(status_code=403, detail="Только для dev-режима")
        return run(_repo.change_balance, uid, 100, "admin")

    return router
