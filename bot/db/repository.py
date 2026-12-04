# -*- coding: utf-8 -*-
"""CasinoRepository — атомарный репозиторий экономики на SQLite (роль UserDatabase).

Гарантии целостности (защита от race conditions):
1. МУТИРУЮЩИЕ операции выполняются в транзакции `BEGIN IMMEDIATE` — блокировка
   записи берётся в момент старта транзакции, поэтому два конкурентных списания
   физически не могут обе пройти по одному балансу: второй поток ждёт
   (busy_timeout) и видит уже обновлённое значение.
2. Списание — одиночный statement с условием в WHERE:
       UPDATE users SET balance = balance - ? WHERE id = ? AND balance >= ?
   rowcount == 0 => средств не хватает (или юзера нет). Проверка и списание
   атомарны на уровне движка, TOCTOU-окна между SELECT и UPDATE нет.
3. Баланс — INTEGER. Проверка CHECK (balance >= 0) на уровне схемы как last line of defense.
4. Каждый денежный факт пишется в economy_log — accounting всегда сходится.

Методы синхронные: из async-кода (aiogram / FastAPI) вызывать через
asyncio.to_thread / sync-эндпоинты — SQLite дёшев и threadpool справляется.
При росте нагрузки репозиторий меняется на PostgreSQL-реализацию с тем же интерфейсом.
"""
import hashlib
import secrets
import sqlite3
from contextlib import contextmanager
from pathlib import Path
from typing import List, Optional

from services.catalog import CASES, ITEMS, Case, Item, roll, roll_contract, roll_fair, upgrade_chance

# CSPRNG — для казино нельзя использовать обычный Mersenne Twister
RNG = secrets.SystemRandom()

SCHEMA = (
    """CREATE TABLE IF NOT EXISTS users (
        id         INTEGER PRIMARY KEY,              -- Telegram user_id
        username   TEXT,
        balance    INTEGER NOT NULL DEFAULT 0 CHECK (balance >= 0),
        created_at TEXT NOT NULL DEFAULT (datetime('now'))
    )""",
    """CREATE TABLE IF NOT EXISTS items (
        id     INTEGER PRIMARY KEY,
        name   TEXT NOT NULL,
        emoji  TEXT NOT NULL,
        rarity TEXT NOT NULL,
        price  INTEGER NOT NULL CHECK (price >= 0)
    )""",
    """CREATE TABLE IF NOT EXISTS inventory (
        id          INTEGER PRIMARY KEY AUTOINCREMENT,
        user_id     INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        item_id     INTEGER NOT NULL REFERENCES items(id),
        acquired_at TEXT NOT NULL DEFAULT (datetime('now'))
    )""",
    "CREATE INDEX IF NOT EXISTS idx_inventory_user ON inventory(user_id)",
    """CREATE TABLE IF NOT EXISTS economy_log (
        id         INTEGER PRIMARY KEY AUTOINCREMENT,
        user_id    INTEGER NOT NULL,
        action     TEXT NOT NULL,   -- case_open / upgrade_win / upgrade_lose / contract / sell / buy / bonus / admin
        amount     INTEGER NOT NULL,-- дельта баланса
        detail     TEXT,
        created_at TEXT NOT NULL DEFAULT (datetime('now'))
    )""",
    "CREATE INDEX IF NOT EXISTS idx_log_user ON economy_log(user_id)",
    # provably fair: одноразовый server seed на спин, hash коммитится до ролла
    """CREATE TABLE IF NOT EXISTS seeds (
        user_id  INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        seed     TEXT NOT NULL,
        hash     TEXT NOT NULL,
        used     INTEGER NOT NULL DEFAULT 0,
        created_at TEXT NOT NULL DEFAULT (datetime('now'))
    )""",
    "CREATE INDEX IF NOT EXISTS idx_seeds_user ON seeds(user_id, used)",
)


class EconomyError(Exception):
    """Базовая ошибка экономики (маппится в понятный ответ пользователю)."""


class UserNotFound(EconomyError):
    pass


class InsufficientFunds(EconomyError):
    def __init__(self, balance: int):
        self.balance = balance
        super().__init__(f"Недостаточно средств: на балансе {balance} TON")


class ItemNotFound(EconomyError):
    pass


class NotOwnerError(EconomyError):
    pass


class BadRequest(EconomyError):
    pass


class CasinoRepository:
    def __init__(self, db_path: str = "casino.db"):
        self.db_path = str(Path(db_path))

    # ---------- низкоуровневые хелперы ----------
    @contextmanager
    def _tx(self):
        """Транзакция записи: BEGIN IMMEDIATE + busy_timeout → конкурентные writers сериализуются."""
        conn = sqlite3.connect(self.db_path, timeout=30)
        try:
            conn.execute("PRAGMA busy_timeout = 30000")
            conn.execute("PRAGMA foreign_keys = ON")
            conn.execute("BEGIN IMMEDIATE")
            yield conn
            conn.commit()
        except Exception:
            conn.rollback()
            raise
        finally:
            conn.close()

    @contextmanager
    def _read(self):
        conn = sqlite3.connect(self.db_path, timeout=30)
        try:
            conn.execute("PRAGMA foreign_keys = ON")
            yield conn
        finally:
            conn.close()

    @staticmethod
    def _log(c, user_id: int, action: str, amount: int, detail: str = "") -> None:
        c.execute("INSERT INTO economy_log(user_id, action, amount, detail) VALUES(?,?,?,?)",
                  (user_id, action, amount, detail))

    @staticmethod
    def _withdraw(c, user_id: int, amount: int) -> None:
        """Атомарное списание: проверка достаточности ВНУТРИ UPDATE."""
        cur = c.execute(
            "UPDATE users SET balance = balance - ? WHERE id = ? AND balance >= ?",
            (amount, user_id, amount),
        )
        if cur.rowcount == 0:
            row = c.execute("SELECT balance FROM users WHERE id = ?", (user_id,)).fetchone()
            if row is None:
                raise UserNotFound(f"Пользователь {user_id} не найден")
            raise InsufficientFunds(row[0])

    @staticmethod
    def _deposit(c, user_id: int, amount: int) -> None:
        cur = c.execute("UPDATE users SET balance = balance + ? WHERE id = ?", (amount, user_id))
        if cur.rowcount == 0:
            raise UserNotFound(f"Пользователь {user_id} не найден")

    @staticmethod
    def _balance(c, user_id: int) -> int:
        row = c.execute("SELECT balance FROM users WHERE id = ?", (user_id,)).fetchone()
        if row is None:
            raise UserNotFound(f"Пользователь {user_id} не найден")
        return row[0]

    @staticmethod
    def _put_item(c, user_id: int, item_id: int) -> int:
        cur = c.execute("INSERT INTO inventory(user_id, item_id) VALUES(?,?)", (user_id, item_id))
        return cur.lastrowid

    # ---------- схема и сиды ----------
    def init_schema(self, start_balance: int = 600) -> None:
        Path(self.db_path).parent.mkdir(parents=True, exist_ok=True)
        with self._tx() as c:
            for stmt in SCHEMA:
                c.execute(stmt)
            for it in ITEMS.values():
                c.execute("INSERT OR IGNORE INTO items(id, name, emoji, rarity, price) VALUES(?,?,?,?,?)",
                          (it.id, it.name, it.emoji, it.rarity, it.price))

    # ---------- пользователи ----------
    def get_or_create(self, user_id: int, username: Optional[str] = None,
                      start_balance: int = 600) -> int:  # GRAM
        with self._tx() as c:
            c.execute("INSERT OR IGNORE INTO users(id, username, balance) VALUES(?,?,?)",
                      (user_id, username, start_balance))
            if username:
                c.execute("UPDATE users SET username = ? WHERE id = ? AND username IS NULL",
                          (username, user_id))
            return self._balance(c, user_id)

    def get_balance(self, user_id: int) -> int:
        with self._read() as c:
            return self._balance(c, user_id)

    def change_balance(self, user_id: int, delta: int, action: str = "admin",
                       detail: str = "") -> int:
        """Атомарное изменение баланса на любую дельту. Отрицательный баланс невозможен."""
        with self._tx() as c:
            if delta < 0:
                self._withdraw(c, user_id, -delta)
            elif delta > 0:
                self._deposit(c, user_id, delta)
            self._log(c, user_id, action, delta, detail)
            return self._balance(c, user_id)

    # ---------- ежедневный бонус ----------
    def claim_bonus(self, user_id: int) -> dict:
        """Ежедневный бонус: 50 TON база + 10 за каждый день серии. Раз в 24ч."""
        from datetime import datetime, timezone
        with self._tx() as c:
            row = c.execute(
                "SELECT created_at, detail FROM economy_log WHERE user_id=? AND action='bonus' "
                "ORDER BY id DESC LIMIT 1", (user_id,)).fetchone()
            now = datetime.now(timezone.utc)
            if row:
                last = datetime.strptime(row[0], "%Y-%m-%d %H:%M:%S").replace(tzinfo=timezone.utc)
                hours = (now - last).total_seconds() / 3600
                if hours < 24:
                    raise BadRequest("Бонус уже получен — приходите завтра")
                prev = int(row[1].split("=")[1]) if row[1] and "=" in row[1] else 0
                streak = prev + 1 if hours < 48 else 1
            else:
                streak = 1
            amount = 50 + (streak - 1) * 10
            self._deposit(c, user_id, amount)
            self._log(c, user_id, "bonus", amount, f"streak={streak}")
            return {"balance": self._balance(c, user_id), "amount": amount, "streak": streak}

    # ---------- кейсы ----------
    @staticmethod
    def _ensure_seed(c, user_id: int) -> tuple:
        """Одноразовый server seed: hash коммитится до спина, seed раскрывается после."""
        row = c.execute(
            "SELECT seed, hash FROM seeds WHERE user_id = ? AND used = 0 ORDER BY created_at DESC LIMIT 1",
            (user_id,)).fetchone()
        if row:
            return row[0], row[1]
        seed = secrets.token_hex(16)
        digest = hashlib.sha256(seed.encode()).hexdigest()
        c.execute("INSERT INTO seeds(user_id, seed, hash) VALUES(?,?,?)", (user_id, seed, digest))
        return seed, digest

    def get_fair_state(self, user_id: int) -> dict:
        """Хеш текущего server seed — клиент показывает его ДО спина."""
        with self._tx() as c:
            _, digest = self._ensure_seed(c, user_id)
        return {"hash": digest}

    def open_case(self, user_id: int, case_id: str, client_seed: str = "") -> dict:
        """Открытие кейса: списание + provably-fair ролл + выдача — одна транзакция.
        Результат = sha256(server_seed:client_seed:0) -> взвешенный выбор пула."""
        case: Optional[Case] = CASES.get(case_id)
        if case is None:
            raise BadRequest(f"Неизвестный кейс: {case_id}")
        client_seed = (client_seed or "").strip()[:64]
        with self._tx() as c:
            self._withdraw(c, user_id, case.price)
            seed, seed_hash = self._ensure_seed(c, user_id)
            item_id = roll_fair(seed, client_seed, 0, case.pool)
            c.execute("UPDATE seeds SET used = 1 WHERE user_id = ? AND used = 0",
                      (user_id,))
            inv_id = self._put_item(c, user_id, item_id)
            self._log(c, user_id, "case_open", -case.price, f"{case_id}:{item_id}")
            balance = self._balance(c, user_id)
        item: Item = ITEMS[item_id]
        return {"inv_id": inv_id, "item": item.as_dict(), "balance": balance,
                "case": case.as_dict(),
                "proof": {"server_seed": seed, "client_seed": client_seed,
                          "nonce": 0, "seed_hash": seed_hash,
                          "result": hashlib.sha256(f"{seed}:{client_seed}:0".encode()).hexdigest()}}

    # ---------- апгрейды ----------
    def upgrade(self, user_id: int, inv_id: int, target_item_id: int) -> dict:
        """Апгрейд: предмет-источник сжигается в любом случае; при успехе выдаётся целевой.
        Шанс фиксируется ДО ролла и пишется в лог (разрешение споров)."""
        target = ITEMS.get(target_item_id)
        if target is None:
            raise ItemNotFound(f"Предмет {target_item_id} не найден в каталоге")
        with self._tx() as c:
            row = c.execute(
                """SELECT i.id, i.item_id, it.price FROM inventory i
                   JOIN items it ON it.id = i.item_id
                   WHERE i.id = ? AND i.user_id = ?""",
                (inv_id, user_id),
            ).fetchone()
            if row is None:
                raise NotOwnerError("Предмет не найден или вам не принадлежит")
            _, src_item_id, src_price = row
            if src_item_id == target_item_id:
                raise BadRequest("Нельзя апгрейдить предмет в самого себя")
            chance = upgrade_chance(src_price, target.price)
            won = RNG.random() < chance
            c.execute("DELETE FROM inventory WHERE id = ?", (inv_id,))
            result_item, new_inv_id = None, None
            if won:
                new_inv_id = self._put_item(c, user_id, target_item_id)
                result_item = target.as_dict()
            self._log(c, user_id, "upgrade_win" if won else "upgrade_lose", 0,
                      f"src={src_item_id} tgt={target_item_id} chance={chance:.4f}")
            balance = self._balance(c, user_id)
        return {"won": won, "chance": round(chance, 4), "item": result_item,
                "inv_id": new_inv_id, "balance": balance}

    # ---------- контракты ----------
    def contract(self, user_id: int, inv_ids: List[int]) -> dict:
        """Контракт: 3–5 своих предметов сжигаются, выдаётся один вокруг средней цены."""
        inv_ids = list(dict.fromkeys(inv_ids))
        if not (3 <= len(inv_ids) <= 5):
            raise BadRequest("Для контракта нужно от 3 до 5 предметов")
        with self._tx() as c:
            placeholders = ",".join("?" * len(inv_ids))
            rows = c.execute(
                f"""SELECT i.id, it.price FROM inventory i
                    JOIN items it ON it.id = i.item_id
                    WHERE i.user_id = ? AND i.id IN ({placeholders})""",
                (user_id, *inv_ids),
            ).fetchall()
            if len(rows) != len(inv_ids):
                raise NotOwnerError("Часть предметов не найдена или вам не принадлежит")
            avg_value = sum(r[1] for r in rows) / len(rows)
            c.execute(f"DELETE FROM inventory WHERE id IN ({placeholders})", tuple(inv_ids))
            item_id = roll_contract(RNG, avg_value)
            result_inv_id = self._put_item(c, user_id, item_id)
            self._log(c, user_id, "contract", 0,
                      f"burned={inv_ids} avg={avg_value:.0f} result={item_id}")
            balance = self._balance(c, user_id)
        return {"inv_id": result_inv_id, "item": ITEMS[item_id].as_dict(),
                "avg_value": round(avg_value), "balance": balance}

    # ---------- торговля (маркет) ----------
    def sell_item(self, user_id: int, inv_id: int) -> dict:
        with self._tx() as c:
            row = c.execute(
                """SELECT it.price, it.name FROM inventory i
                   JOIN items it ON it.id = i.item_id
                   WHERE i.id = ? AND i.user_id = ?""", (inv_id, user_id),
            ).fetchone()
            if row is None:
                raise NotOwnerError("Предмет не найден или вам не принадлежит")
            price, name = row
            c.execute("DELETE FROM inventory WHERE id = ?", (inv_id,))
            self._deposit(c, user_id, price)
            self._log(c, user_id, "sell", price, f"{inv_id}:{name}")
            balance = self._balance(c, user_id)
        return {"sold_for": price, "balance": balance}

    def history(self, user_id: int, limit: int = 30) -> list[dict]:
        """Последние действия из economy_log — для профиля (история операций)."""
        with self._read() as c:
            rows = c.execute(
                "SELECT action, amount, detail, created_at FROM economy_log "
                "WHERE user_id = ? ORDER BY id DESC LIMIT ?", (user_id, limit),
            ).fetchall()
        return [{"action": r[0], "amount": r[1], "detail": r[2], "at": r[3]}
                for r in rows]

    def buy_item(self, user_id: int, item_id: int) -> dict:
        item = ITEMS.get(item_id)
        if item is None:
            raise ItemNotFound(f"Предмет {item_id} не найден в каталоге")
        with self._tx() as c:
            self._withdraw(c, user_id, item.price)
            inv_id = self._put_item(c, user_id, item_id)
            self._log(c, user_id, "buy", -item.price, f"{item_id}:{item.name}")
            balance = self._balance(c, user_id)
        return {"inv_id": inv_id, "item": item.as_dict(), "balance": balance}

    # ---------- чтение ----------
    def get_inventory(self, user_id: int) -> List[dict]:
        with self._read() as c:
            rows = c.execute(
                """SELECT i.id, i.item_id, it.name, it.emoji, it.rarity, it.price
                   FROM inventory i JOIN items it ON it.id = i.item_id
                   WHERE i.user_id = ? ORDER BY i.id DESC""", (user_id,),
            ).fetchall()
        return [{"inv_id": r[0], "id": r[1], "name": r[2], "emoji": r[3],
                 "rarity": r[4], "price": r[5]} for r in rows]

    def get_state(self, user_id: int) -> dict:
        """Снимок состояния для Mini App: баланс + инвентарь + агрегированная статистика."""
        with self._read() as c:
            balance = self._balance(c, user_id)
            inv = c.execute(
                """SELECT i.id, i.item_id, it.name, it.emoji, it.rarity, it.price
                   FROM inventory i JOIN items it ON it.id = i.item_id
                   WHERE i.user_id = ? ORDER BY i.id DESC""", (user_id,),
            ).fetchall()
            stats = dict(c.execute(
                "SELECT action, COUNT(*) FROM economy_log WHERE user_id = ? GROUP BY action",
                (user_id,),
            ).fetchall())
            best = c.execute(
                """SELECT COALESCE(MAX(it.price), 0) FROM inventory i
                   JOIN items it ON it.id = i.item_id WHERE i.user_id = ?""", (user_id,),
            ).fetchone()[0]
        return {
            "balance": balance,
            "inventory": [{"inv_id": r[0], "id": r[1], "name": r[2], "emoji": r[3],
                           "rarity": r[4], "price": r[5]} for r in inv],
            "stats": {
                "cases_opened": stats.get("case_open", 0),
                "upgrades": stats.get("upgrade_win", 0) + stats.get("upgrade_lose", 0),
                "upgrade_wins": stats.get("upgrade_win", 0),
                "contracts": stats.get("contract", 0),
                "best_item": best,
            },
        }
