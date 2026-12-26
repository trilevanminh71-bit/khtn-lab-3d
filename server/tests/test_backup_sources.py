"""B5 — sao lưu: không nhận bài mẫu / bài xem thử, nhận bài thu bằng QR, trả số bài bị từ chối."""
from conftest import submission


def qr(n, **over):  # type: ignore[no-untyped-def]
    rec = submission(n, source="qr", resultValue=None, trueValue=None, **over)
    for k in ("validTrials", "minTrials", "preAnswered", "postAnswered", "events"):
        rec.pop(k)
    rec["uid"] = f"{rec['classCode']}-{rec['studentCode']}-{rec['pluginId']}-{rec['createdAt'] // 60000}"
    return rec


def test_backup_keeps_qr_and_refuses_samples(lab):
    async def go(c):
        batch = [
            submission(1, uid="seed-10A1-HS01", source="seed"),
            submission(2, classCode="DEMO"),
            qr(3),
            submission(4),
            submission(5, resultValue=None),
        ]
        r = await c.post("/api/backup", json={"submissions": batch})
        assert r.status_code == 200
        body = r.json()
        assert body["stored"] == 2
        assert {x["uid"] for x in body["rejected"]} == {batch[0]["uid"], batch[1]["uid"], batch[4]["uid"]}
        a = (await c.get("/api/analytics/class/10A1")).json()
        assert {(s["studentCode"], s["source"]) for s in a["submissions"]} == {("HS3", "qr"), ("HS4", "backup")}
        # Bài QR không có số lần đo theo thiết kế → không bị coi là "thiếu bằng chứng"
        assert all(s["flags"] == [] for s in a["submissions"])
        # Bài mẫu không hiện ở danh sách "bị từ chối" của lớp
        assert [x["studentCode"] for x in (await c.get("/api/analytics/class/10A1/rejected")).json()] == ["HS5"]
        assert (await c.get("/api/analytics/class/DEMO")).json()["count"] == 0
        # Gửi lại: không thêm gì
        again = (await c.post("/api/backup", json={"submissions": batch})).json()
        assert again["stored"] == 0 and again["duplicates"] == 2

    lab.run(go)


def test_qr_exemption_only_for_backup(lab):
    async def go(c):
        r = await c.post("/api/submissions/sync", json={"submissions": [qr(1)]})
        assert r.json()["inserted"] == 0 and len(r.json()["rejected"]) == 1

    lab.run(go)


def test_samples_already_on_the_server_are_not_counted(lab):
    async def go(c):
        from app import database
        from app.api.submissions import row_values
        from app.models import Submission
        from app.schemas import SubmissionIn

        async with database.SessionLocal() as s:
            s.add(Submission(**row_values(SubmissionIn(**submission(1, uid="seed-10A1-HS01")), "backup", [])))
            await s.commit()
        await c.post("/api/submissions/sync", json={"submissions": [submission(2)]})
        assert (await c.get("/api/analytics/class/10A1")).json()["count"] == 1

    lab.run(go)
