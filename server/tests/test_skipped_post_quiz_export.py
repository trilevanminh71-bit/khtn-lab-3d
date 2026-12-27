"""B4 (phần xuất) — bài bỏ qua câu hỏi sau: máy chủ trả postAnswered=false để sao lưu / khôi phục không tính thành 0 điểm."""
from conftest import submission


def test_skipped_post_quiz_survives_export_and_restore(lab):
    async def go(c):
        full = submission(1)
        skipped = submission(2, postScore=0, postAnswered=False)
        await c.post("/api/submissions/sync", json={"submissions": [full, skipped]})
        rows = {s["uid"]: s for s in (await c.get("/api/analytics/class/10A1")).json()["submissions"]}
        assert rows[skipped["uid"]]["postAnswered"] is False
        # Bài bình thường: máy chủ không biết chắc → không khẳng định gì
        assert rows[full["uid"]]["postAnswered"] is None

        # Tải sao lưu rồi gửi lại lên máy chủ (đổi uid như một máy chủ khác) → cờ vẫn còn, mức tăng trưởng không đổi
        backup = (await c.get("/api/backup")).json()["submissions"]
        copy = [{**s, "uid": f"x{s['uid']}", "classCode": "10A2"} for s in backup]
        assert (await c.post("/api/backup", json={"submissions": copy})).json()["stored"] == 2
        again = (await c.get("/api/analytics/class/10A2")).json()
        assert again["averageGain"] == 1.0
        assert {s["uid"]: "bo-qua-cau-hoi-sau" in s["flags"] for s in again["submissions"]} == {f"x{full['uid']}": False, f"x{skipped['uid']}": True}

    lab.run(go)
