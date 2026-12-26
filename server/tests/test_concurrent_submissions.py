"""B2 — cả lớp nộp cùng lúc: không có lỗi 500, không mất bài, không tạo trùng lớp / trùng bài."""
import asyncio

from sqlalchemy import func, select

from app import database
from app.models import Classroom, Submission, SubmissionEvent, User
from conftest import submission


async def count(model) -> int:  # type: ignore[no-untyped-def]
    async with database.SessionLocal() as s:
        return (await s.execute(select(func.count()).select_from(model))).scalar_one()


def test_20_students_of_a_new_class_submit_together(lab):
    async def go(c):
        rs = await asyncio.gather(*(c.post("/api/submissions/sync", json={"submissions": [submission(n)]}) for n in range(20)))
        assert [r.status_code for r in rs] == [200] * 20
        assert sum(r.json()["inserted"] for r in rs) == 20
        assert (await count(Submission), await count(Classroom)) == (20, 1)

    lab.run(go)


def test_same_uid_posted_together_is_stored_once(lab):
    async def go(c):
        rs = await asyncio.gather(*(c.post("/api/submissions/sync", json={"submissions": [submission(1)]}) for _ in range(10)))
        assert [r.status_code for r in rs] == [200] * 10
        assert sum(r.json()["inserted"] for r in rs) == 1
        assert sum(r.json()["duplicates"] for r in rs) == 9
        assert (await count(Submission), await count(SubmissionEvent)) == (1, 1)

    lab.run(go)


def test_quick_join_and_demo_login_together(lab):
    async def go(c):
        join = {"name": "Nguyễn An", "studentCode": "HS1", "classCode": "10N"}
        rs = await asyncio.gather(*(c.post("/api/auth/quick-join", json=join) for _ in range(10)))
        rs += await asyncio.gather(*(c.post("/api/auth/demo-login", json={"role": "student"}) for _ in range(10)))
        assert [r.status_code for r in rs] == [200] * 20
        assert len({r.json()["id"] for r in rs}) == 2
        assert await count(User) == 2
        r = await c.post("/api/auth/quick-join", json={**join, "name": "Trần Bình"})
        assert r.json()["name"] == "Trần Bình" and await count(User) == 2

    lab.run(go)
