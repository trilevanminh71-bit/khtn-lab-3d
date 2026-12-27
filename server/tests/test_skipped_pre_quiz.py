"""Bỏ qua câu hỏi trước: vẫn lưu, gắn cờ, không tính vào mức tăng trưởng (điểm trước = 0 không phải là "chưa biết gì")."""
from conftest import submission


def test_skipped_pre_quiz_is_left_out_of_gain_and_survives_restore(lab):
    async def go(c):
        full = submission(1, preScore=1, postScore=2)  # g = 0,5
        skipped = submission(2, preScore=0, preAnswered=False)  # nếu tính: g = 1
        r = await c.post("/api/submissions/sync", json={"submissions": [full, skipped]})
        assert r.json()["inserted"] == 2 and r.json()["rejected"] == []
        a = (await c.get("/api/analytics/class/10A1")).json()
        assert a["count"] == 2 and a["averageGain"] == 0.5
        rows = {s["uid"]: s for s in a["submissions"]}
        assert rows[skipped["uid"]]["preAnswered"] is False and rows[full["uid"]]["preAnswered"] is None

        backup = (await c.get("/api/backup")).json()["submissions"]
        copy = [{**s, "uid": f"x{s['uid']}", "classCode": "10A2"} for s in backup]
        assert (await c.post("/api/backup", json={"submissions": copy})).json()["stored"] == 2
        assert (await c.get("/api/analytics/class/10A2")).json()["averageGain"] == 0.5

    lab.run(go)
