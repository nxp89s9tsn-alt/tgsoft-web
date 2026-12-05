# -*- coding: utf-8 -*-
"""Роутер игровой экономики (восстановлен из Git history be25bdc^, stateless).

Ключевое отличие от v4: сервер не хранит баланс/инвентарь (SQLite /tmp на
Vercel эфемерна — находка аудита; проверка Telegram невозможна без BOT_TOKEN).
Сервер отдаёт ТОЛЬКО исходы с provably fair-доказательством и живые цены из
единственного источника (GiftsService). Баланс, инвентарь и история —
демо-состояние на клиенте (localStorage), валюта — демо-очки без денежной
стоимости. Депозитов, выводов и реальных ставок нет и не будет.
"""
from __future__ import annotations

import logging
from typing import List, Optional

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, Field

from ..marketplaces.registry import GiftRegistry
from ..services import cases
from ..services.gifts import GiftsService

log = logging.getLogger("giftum.router.economy")


class CaseOpenIn(BaseModel):
    case_id: str
    client_seed: str = ""


class UpgradeRollIn(BaseModel):
    src_value: float = Field(gt=0, le=10_000_000)
    target_slug: str = Field(min_length=1, max_length=64)
    client_seed: str = ""


class ContractRollIn(BaseModel):
    slugs: List[str] = Field(min_length=3, max_length=5)
    client_seed: str = ""


def build_router(gifts: GiftsService) -> APIRouter:
    router = APIRouter()

    def item_payload(d: dict) -> dict:
        return {"id": d["id"], "name": d["name"], "slug": d["slug"],
                "rarity": d["rarity"], "points": d["points"], "live": d["live"],
                "image": d["image"], "floor_ton": d.get("floor_ton")}

    @router.get("/api/cases")
    def cases_list():
        """Каталог кейсов: восстановленные пулы + живые цены (floor каждые 60 мин)
        + прозрачные шансы. Цена кейса = EV/RTP — плавает вместе с рынком."""
        items = cases.live_items(gifts)
        out = []
        for c in cases.CASES.values():
            rows = cases.case_rows(c, items)
            price, ev, p_win = cases.case_stats(rows)
            out.append({
                "id": c.id, "name": c.name,
                "price": price, "ev": ev, "rtp": cases.RTP, "p_win": p_win,
                "items_count": len(rows),
                "live_ratio": round(sum(1 for r in rows if r["live"]) / len(rows), 2),
                # ПОРЯДОК ПУЛА сохраняется: клиентская проверка cumsum-границ
                # обязана идти в том же порядке, что и сервер
                "items": [{"id": r["id"], "name": r["name"], "slug": r["slug"],
                           "rarity": r["rarity"], "points": r["points"],
                           "live": r["live"], "image": r["image"],
                           "chance": round(r["chance"], 6)} for r in rows],
            })
        return {"cases": out, "currency": "GRAM", "demo": True, "rtp": cases.RTP,
                "model": "цена кейса = EV(live floor) / 0.97; веса пулов оригинальные"}

    @router.post("/api/case/open")
    def case_open(body: CaseOpenIn):
        """Открытие кейса: provably fair roll (sha256) по восстановленным весам.
        Возвращает предмет + полное доказательство для клиентской проверки."""
        case = cases.CASES.get(body.case_id)
        if case is None:
            raise HTTPException(404, "Кейс не найден")
        items = cases.live_items(gifts)
        rows = cases.case_rows(case, items)
        price = cases.case_price(rows)
        server_seed, nonce = cases.new_seed(), cases.new_nonce()
        seed = cases.clamp_seed(body.client_seed)
        proof = cases.proof_of(server_seed, seed, nonce)
        picked = cases.pick_weighted(rows, proof["roll"])
        return {
            "ok": True,
            "item": item_payload(picked),
            "case": {"id": case.id, "name": case.name, "price_at_open": price},
            "proof": proof,
            "model": {"rtp": cases.RTP, "ev": cases.case_stats(rows)[1]},
            "demo": True,
        }

    @router.post("/api/upgrade/roll")
    def upgrade_roll(body: UpgradeRollIn):
        """Апгрейд: шанс по восстановленной формуле от live floor цели
        (цель сервер резолвит сам — клиент не может подсунуть цену) и
        заявленной стоимости источника (демо-инвентарь клиента).
        win = fair_float(server, client, nonce) < chance."""
        rows, stale, _ = gifts.registry.snapshot()
        target = next((r for r in rows if r["slug"] == body.target_slug), None)
        if target is None or target.get("floor_ton") is None:
            raise HTTPException(404, "Целевая коллекция недоступна в живых данных")
        target_value = float(target["floor_ton"])
        chance = cases.upgrade_chance(body.src_value, target_value)
        server_seed, nonce = cases.new_seed(), cases.new_nonce()
        seed = cases.clamp_seed(body.client_seed)
        proof = cases.proof_of(server_seed, seed, nonce)
        win = proof["roll"] < chance
        return {
            "ok": True, "win": win, "chance": round(chance, 4),
            "target": {"slug": target["slug"], "name": target["name"],
                       "image": target.get("image"), "floor_ton": target_value},
            "src_value": round(body.src_value, 2),
            "proof": proof,
            "formula": f"chance = clamp({body.src_value:.2f} × 0.9 / {target_value:.2f}, 2%, 90%)",
            "demo": True,
        }

    @router.post("/api/contract/roll")
    def contract_roll(body: ContractRollIn):
        """Контракт (восстановленная модель): сжигает 3-5 предметов, выдаёт
        один живой предмет из ценового коридора вокруг средней стоимости.
        Тир коридора выбирается fair roll'ом: 50% (0.30-0.75x),
        38% (0.75-1.45x), 12% (1.45-2.80x)."""
        rows, stale, _ = gifts.registry.snapshot()
        by_slug = {r["slug"]: r for r in rows}
        missing = [s for s in body.slugs if s not in by_slug or by_slug[s].get("floor_ton") is None]
        if missing:
            raise HTTPException(404, "Коллекции недоступны в живых данных: " + ", ".join(missing[:3]))
        values = [float(by_slug[s]["floor_ton"]) for s in body.slugs]
        avg = sum(values) / len(values)
        server_seed, nonce = cases.new_seed(), cases.new_nonce()
        seed = cases.clamp_seed(body.client_seed)
        proof = cases.proof_of(server_seed, seed, nonce)
        lo, hi = cases.contract_band(proof["roll"])
        pos = proof["roll"]  # та же величина задаёт позицию внутри коридора
        target = avg * (lo + pos * (hi - lo))
        # пул кандидатов: восстановленный коридор 0.25x..3.5x от средней
        pool = [r for r in rows if 0.25 * avg <= float(r["floor_ton"]) <= 3.5 * avg]
        if not pool:
            pool = rows
        result = min(pool, key=lambda r: abs(float(r["floor_ton"]) - target))
        return {
            "ok": True,
            "result": {"slug": result["slug"], "name": result["name"],
                       "image": result.get("image"),
                       "floor_ton": float(result["floor_ton"])},
            "input_count": len(body.slugs),
            "input_value": round(sum(values), 2),
            "band": [round(avg * lo, 2), round(avg * hi, 2)],
            "multiplier": round(float(result["floor_ton"]) / avg, 3) if avg else None,
            "proof": proof,
            "demo": True,
        }

    @router.get("/api/fair/verify")
    def fair_verify(server_seed: str, client_seed: str, nonce: int):
        """Публичная проверка доказательства: тот же sha256, что на сервере."""
        return {"roll": cases.fair_float(server_seed, client_seed, nonce),
                "hash": cases.proof_of(server_seed, client_seed, nonce)["hash"]}

    return router
