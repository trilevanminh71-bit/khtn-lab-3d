"""B4 — bỏ qua câu hỏi sau: vẫn lưu, gắn cờ, không tính vào mức tăng trưởng."""
from conftest import submission


def test_skipped_post_quiz_is_stored_flagged_and_left_out_of_gain(lab):
    async def go(c):
        full = submission(1)  # g = (3 − 1)/(3 − 1) = 1
        skipped = submission(2, postScore=0, postAnswered=False)  # nếu tính: g = −0,5
        r = await c.post("/api/submissions/sync", json={"submissions": [full, skipped]})
        assert r.json()["inserted"] == 2 and r.json()["rejected"] == []
        a = (await c.get("/api/analytics/class/10A1")).json()
        assert a["count"] == 2 and a["averageGain"] == 1.0
        flags = {s["uid"]: s["flags"] for s in a["submissions"]}
        assert flags == {full["uid"]: [], skipped["uid"]: ["bo-qua-cau-hoi-sau"]}

    lab.run(go)
