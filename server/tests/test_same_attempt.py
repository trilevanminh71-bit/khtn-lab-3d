"""B6 — một bài thu cả bằng QR và LAN chỉ tính một lần (giữ bản LAN đầy đủ); khách dùng chung mã nên không gộp."""
from conftest import submission
from test_backup_sources import qr


def test_qr_and_lan_copies_count_once_in_any_order(lab):
    async def go(c):
        await c.post("/api/backup", json={"submissions": [qr(1)]})
        await c.post("/api/submissions/sync", json={"submissions": [submission(1), submission(2)]})
        await c.post("/api/backup", json={"submissions": [qr(2), qr(3)]})
        a = (await c.get("/api/analytics/class/10A1")).json()
        assert sorted((s["studentCode"], s["source"]) for s in a["submissions"]) == [("HS1", "lan"), ("HS2", "lan"), ("HS3", "qr")]
        assert a["count"] == 3

    lab.run(go)


def test_guests_other_minutes_and_two_full_attempts_are_kept(lab):
    async def go(c):
        guest = {"classCode": "TUDO", "studentCode": "KHACH"}
        await c.post("/api/backup", json={"submissions": [qr(1, **guest), qr(1, createdAt=1_790_000_600_000 + 60_000)]})
        # Hai lần làm thật nộp trong cùng một phút: cả hai đều là bản đầy đủ → giữ cả hai
        await c.post("/api/submissions/sync", json={"submissions": [submission(1, **guest), submission(1), submission(1, uid="10A1-HS1-vl10-roi-1790000000999", resultValue=9.9, relErrorPercent=1.0)]})
        assert (await c.get("/api/analytics/class/TUDO")).json()["count"] == 2
        assert (await c.get("/api/analytics/class/10A1")).json()["count"] == 3

    lab.run(go)
