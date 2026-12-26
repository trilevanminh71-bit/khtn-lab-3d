"""B13/S1, B14/S6, S2 — hạn mức AI: trừ cả 3 tầng trong một giao dịch, đếm đúng khi gọi song song, không giữ kết nối CSDL khi chờ Gemini."""
import asyncio

import pytest
from sqlalchemy import event, select

from app import database
from app.api import tutor
from app.models import TutorCache, TutorUsage


@pytest.fixture(autouse=True)
def limits(monkeypatch):  # type: ignore[no-untyped-def]
    monkeypatch.setenv("AI_DAILY_QUOTA", "2")
    monkeypatch.setenv("AI_GLOBAL_DAILY", "50")


def ask(c, student="HS1", question="Vì sao vật rơi nhanh dần?"):  # type: ignore[no-untyped-def]
    return c.post("/api/tutor/analyze", json={"plugin_id": "vl10-roi", "question": question, "student_code": student, "class_code": "10A1"})


async def usage() -> dict[str, int]:
    async with database.SessionLocal() as s:
        return {u.who.split(":")[-1] if u.who.startswith("hs:") else u.who.split(":")[0]: u.count for u in (await s.execute(select(TutorUsage))).scalars()}


def test_rejected_requests_use_no_quota(lab):
    async def go(c):
        codes = [(await ask(c)).status_code for _ in range(12)]
        assert codes == [200, 200] + [429] * 10
        assert await usage() == {"HS1": 2, "ipq": 2, "global": 2}
        assert (await ask(c, "HS2")).status_code == 200

    lab.run(go)


def test_ip_and_global_rejections_leave_the_other_counters_alone(lab, monkeypatch):
    async def go(c):
        for n in range(5):
            assert [(await ask(c, f"HS{n}")).status_code for _ in range(2)] == [200, 200]
        assert (await ask(c, "HS9")).status_code == 429  # IP đã dùng 10 = 5 × 2
        assert "HS9" not in await usage() and (await usage())["global"] == 10
        monkeypatch.setenv("AI_DAILY_QUOTA", "20")
        monkeypatch.setenv("AI_GLOBAL_DAILY", "10")
        assert (await ask(c, "HS9")).status_code == 429
        u = await usage()
        assert "HS9" not in u and u["ipq"] == 10 and u["global"] == 10

    lab.run(go)


def test_parallel_requests_are_counted_exactly(lab, monkeypatch):
    monkeypatch.setenv("AI_DAILY_QUOTA", "15")

    async def go(c):
        rs = await asyncio.gather(*(ask(c) for _ in range(20)))
        codes = sorted(r.status_code for r in rs)
        assert codes == [200] * 15 + [429] * 5
        assert await usage() == {"HS1": 15, "ipq": 15, "global": 15}

    lab.run(go)


def test_no_connection_is_held_while_waiting_for_gemini(lab, monkeypatch):
    held: list[int] = []

    async def fake(question, context, history=None):  # type: ignore[no-untyped-def]
        await asyncio.sleep(0.05)
        held.append(out["n"])
        return "Em thử so sánh hai quãng đường nhé?"

    out = {"n": 0}
    monkeypatch.setattr(tutor, "ask_gemini", fake)
    event.listen(database.engine.sync_engine, "checkout", lambda *a: out.__setitem__("n", out["n"] + 1))
    event.listen(database.engine.sync_engine, "checkin", lambda *a: out.__setitem__("n", out["n"] - 1))

    async def go(c):
        r = await ask(c)
        assert r.json()["source"] == "ai"
        assert held == [0]
        assert (await ask(c)).json()["source"] == "cache"
        async with database.SessionLocal() as s:
            assert [x.hits for x in (await s.execute(select(TutorCache))).scalars()] == [1]

    lab.run(go)


def test_same_question_asked_together_does_not_fail(lab, monkeypatch):
    async def fake(question, context, history=None):  # type: ignore[no-untyped-def]
        await asyncio.sleep(0.1)
        return "Gợi ý"

    monkeypatch.setattr(tutor, "ask_gemini", fake)

    async def go(c):
        rs = await asyncio.gather(*(ask(c, f"HS{n}") for n in range(8)))
        assert [r.status_code for r in rs] == [200] * 8

    lab.run(go)
