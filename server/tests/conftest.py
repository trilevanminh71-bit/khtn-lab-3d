"""
conftest.py — Dựng máy chủ thử với SQLite TẠM cho từng bài kiểm thử (không bao giờ đụng server/local_lab.db hay CSDL thật).
Chạy: cd server && pip install -r requirements-dev.txt && python -m pytest
Chạy trên PostgreSQL: đặt KHTN_TEST_PG_URL trỏ tới một CSDL THỬ, trên chính máy này — mọi bảng trong đó bị XÓA trước mỗi bài.
"""
from __future__ import annotations

import asyncio
import os
import sys
import tempfile
from pathlib import Path

SERVER_DIR = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(SERVER_DIR))
# Đặt TRƯỚC khi import app: load_dotenv không ghi đè biến đã có, nên .env thật (nếu có) không được dùng
os.environ["DATABASE_URL"] = f"sqlite+aiosqlite:///{Path(tempfile.mkdtemp(prefix='khtn-test-')).as_posix()}/import.db"
for _name in ("RENDER", "ADMIN_TOKEN", "GEMINI_API_KEY"):
    os.environ[_name] = ""

PG_URL = os.getenv("KHTN_TEST_PG_URL", "")
if PG_URL and not any(h in PG_URL for h in ("@localhost", "@127.0.0.1")):
    raise RuntimeError("KHTN_TEST_PG_URL phải là CSDL thử trên máy này (localhost) vì kiểm thử xóa sạch bảng.")

import httpx  # noqa: E402
import pytest  # noqa: E402

from app import database  # noqa: E402
from app.main import app  # noqa: E402
from app.ratelimit import sync_limiter  # noqa: E402


class Lab:
    """Chạy một kịch bản async với máy khách HTTP nối thẳng vào ứng dụng."""

    def run(self, scenario):  # type: ignore[no-untyped-def]
        async def main():  # type: ignore[no-untyped-def]
            if PG_URL:  # mỗi bài kiểm thử bắt đầu với CSDL trống
                from app import models  # noqa: F401

                async with database.engine.begin() as conn:
                    await conn.run_sync(database.Base.metadata.drop_all)
            await database.init_db()
            transport = httpx.ASGITransport(app=app, raise_app_exceptions=False)
            try:
                async with httpx.AsyncClient(transport=transport, base_url="http://test", timeout=60) as client:
                    return await scenario(client)
            finally:
                await database.engine.dispose()

        return asyncio.run(main())


@pytest.fixture(autouse=True)
def fresh_sync_limiter():  # type: ignore[no-untyped-def]
    """Bộ đếm nộp bài nằm trong bộ nhớ tiến trình → xóa để bài kiểm thử trước không ăn vào hạn mức bài sau"""
    sync_limiter.reset()


@pytest.fixture
def lab(tmp_path, monkeypatch):  # type: ignore[no-untyped-def]
    url, args = database.normalize_database_url(PG_URL or f"sqlite:///{(tmp_path / 'lab.db').as_posix()}")
    engine = database._make_engine(url, args)
    monkeypatch.setattr(database, "engine", engine)
    monkeypatch.setattr(database, "SessionLocal", database.async_sessionmaker(engine, expire_on_commit=False, class_=database.AsyncSession))
    return Lab()


def submission(n: int = 1, **over):  # type: ignore[no-untyped-def]
    """Một bài nộp hợp lệ, không có cờ nghi vấn (seed bỏ trống)."""
    cls = over.get("classCode", "10A1")
    code = over.get("studentCode", f"HS{n}")
    rec = {
        "uid": f"{cls}-{code}-vl10-roi-{1_790_000_000_000 + n}",
        "pluginId": "vl10-roi",
        "studentName": f"Em {n}",
        "studentCode": code,
        "classCode": cls,
        "score": 80,
        "preScore": 1,
        "preMax": 3,
        "postScore": 3,
        "postMax": 3,
        "resultValue": 9.7 + n / 1000,
        "trueValue": 9.8,
        "relErrorPercent": round(abs(9.7 + n / 1000 - 9.8) / 9.8 * 100, 1),
        "misconceptions": [],
        "likert": [5, 5, 5, 5, 5],
        "durationSec": 900,
        "createdAt": 1_790_000_600_000,
        "synced": False,
        "source": "local",
        "validTrials": 5,
        "minTrials": 5,
        "preAnswered": True,
        "postAnswered": True,
        "events": [{"at": 1_790_000_100_000, "type": "measure", "detail": "x"}],
    }
    rec.update(over)
    return rec
