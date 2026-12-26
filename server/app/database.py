"""
database.py — Kết nối CSDL bất đồng bộ (SQLAlchemy 2.0 async).

- Có biến môi trường DATABASE_URL (Neon PostgreSQL) → dùng driver asyncpg.
- Không có, hoặc PostgreSQL không kết nối được khi khởi động → TỰ FALLBACK sang SQLite
  `sqlite+aiosqlite:///./local_lab.db` (file nằm trong thư mục server/), phù hợp mạng LAN lớp học không Internet.
- NGOẠI LỆ: trên Render (có biến RENDER) KHÔNG fallback — ổ đĩa tạm sẽ mất dữ liệu bài nộp, nên báo lỗi và dừng ngay.
"""
from __future__ import annotations

import logging
import os
from pathlib import Path
from typing import Any, AsyncIterator
from urllib.parse import parse_qsl, urlencode, urlsplit, urlunsplit

from dotenv import load_dotenv
from sqlalchemy.ext.asyncio import AsyncEngine, AsyncSession, async_sessionmaker, create_async_engine
from sqlalchemy.orm import DeclarativeBase

load_dotenv(Path(__file__).resolve().parent.parent / ".env")
logger = logging.getLogger("khtn-lab.db")

SERVER_DIR = Path(__file__).resolve().parent.parent
SQLITE_URL = f"sqlite+aiosqlite:///{(SERVER_DIR / 'local_lab.db').as_posix()}"


class Base(DeclarativeBase):
    """Lớp cơ sở cho mọi bảng ORM."""


def normalize_database_url(raw: str | None) -> tuple[str, dict]:
    """
    Chuẩn hóa DATABASE_URL.
    Đầu vào: chuỗi kết nối (có thể rỗng, dạng postgres://, postgresql://, kèm ?sslmode=require&channel_binding=require của Neon,
    kể cả endpoint pooled `-pooler`).
    Đầu ra: (url cho SQLAlchemy async, connect_args).
    """
    if not raw or not raw.strip():
        return SQLITE_URL, {}
    url = raw.strip()
    if url.startswith("sqlite"):
        if "+aiosqlite" not in url:
            url = url.replace("sqlite://", "sqlite+aiosqlite://", 1)
        return url, {}
    if url.startswith("postgres://"):
        url = "postgresql://" + url[len("postgres://"):]
    if url.startswith("postgresql://"):
        url = "postgresql+asyncpg://" + url[len("postgresql://"):]
    # asyncpg không hiểu tham số sslmode/channel_binding → chuyển thành connect_args
    parts = urlsplit(url)
    query = dict(parse_qsl(parts.query))
    connect_args: dict = {}
    sslmode = query.pop("sslmode", None)
    query.pop("channel_binding", None)
    if sslmode and sslmode != "disable":
        connect_args["ssl"] = "require"
    elif "neon.tech" in parts.netloc:
        # Neon luôn yêu cầu SSL kể cả khi chuỗi kết nối thiếu sslmode
        connect_args["ssl"] = "require"
    # Neon pooled endpoint (-pooler) chạy PgBouncer chế độ transaction → phải tắt cache prepared statement của asyncpg
    connect_args["statement_cache_size"] = 0
    query["prepared_statement_cache_size"] = "0"
    url = urlunsplit((parts.scheme, parts.netloc, parts.path, urlencode(query), parts.fragment))
    return url, connect_args


def _make_engine(url: str, connect_args: dict) -> AsyncEngine:
    if url.startswith("sqlite"):
        # SQLite chỉ cho một nơi ghi tại một thời điểm: cả lớp nộp cùng lúc thì chờ tới lượt (tối đa 30 giây) thay vì báo lỗi
        return create_async_engine(url, echo=False, connect_args={"check_same_thread": False, "timeout": 30})
    return create_async_engine(url, echo=False, pool_pre_ping=True, pool_size=5, max_overflow=5, connect_args=connect_args)


_url, _args = normalize_database_url(os.getenv("DATABASE_URL"))
engine: AsyncEngine = _make_engine(_url, _args)
SessionLocal = async_sessionmaker(engine, expire_on_commit=False, class_=AsyncSession)


def database_kind() -> str:
    """Tên loại CSDL đang dùng: 'postgresql' hoặc 'sqlite'."""
    return "postgresql" if engine.url.get_backend_name().startswith("postgresql") else "sqlite"


def upsert(model: type[Base]) -> Any:
    """Câu lệnh INSERT hỗ trợ ON CONFLICT của đúng loại CSDL đang dùng (SQLite và PostgreSQL cùng cú pháp)."""
    if database_kind() == "postgresql":
        from sqlalchemy.dialects.postgresql import insert as pg_insert

        return pg_insert(model)
    from sqlalchemy.dialects.sqlite import insert as sqlite_insert

    return sqlite_insert(model)


# Cột thêm sau phiên bản đầu: create_all không sửa bảng đã có → tự thêm cột còn thiếu
_ADDED_COLUMNS = {
    "submissions": {"valid_trials": "INTEGER", "reported_seed": "BIGINT", "flags": "JSON"},
}


def _add_missing_columns(conn) -> None:  # type: ignore[no-untyped-def]
    from sqlalchemy import inspect, text

    insp = inspect(conn)
    for table, cols in _ADDED_COLUMNS.items():
        if not insp.has_table(table):
            continue
        have = {c["name"] for c in insp.get_columns(table)}
        for name, ddl in cols.items():
            if name not in have:
                conn.execute(text(f"ALTER TABLE {table} ADD COLUMN {name} {ddl}"))
                logger.info("Đã thêm cột %s.%s", table, name)


async def init_db() -> None:
    """Tạo bảng; nếu PostgreSQL lỗi kết nối thì chuyển sang SQLite cục bộ để lớp học vẫn chạy."""
    global engine, SessionLocal
    from . import models  # noqa: F401  (đăng ký các bảng vào Base.metadata)

    try:
        async with engine.begin() as conn:
            await conn.run_sync(Base.metadata.create_all)
            await conn.run_sync(_add_missing_columns)
    except Exception as exc:  # pragma: no cover - phụ thuộc mạng
        if database_kind() == "sqlite":
            raise
        if os.getenv("RENDER"):
            logger.error("Không kết nối được PostgreSQL trên Render (%s) — KHÔNG chuyển sang SQLite (mất dữ liệu khi khởi động lại). Dừng khởi động.", exc)
            raise
        logger.warning("Không kết nối được PostgreSQL (%s) → chuyển sang SQLite cục bộ.", exc)
        await engine.dispose()
        engine = _make_engine(SQLITE_URL, {})
        SessionLocal = async_sessionmaker(engine, expire_on_commit=False, class_=AsyncSession)
        async with engine.begin() as conn:
            await conn.run_sync(Base.metadata.create_all)
            await conn.run_sync(_add_missing_columns)


async def get_session() -> AsyncIterator[AsyncSession]:
    """Dependency FastAPI: cấp một phiên làm việc CSDL cho mỗi request."""
    async with SessionLocal() as session:
        yield session
