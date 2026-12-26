"""B8 — một bản ghi hỏng không chặn các bài còn lại trong lô và không gây lỗi 500."""
import pytest

from conftest import submission

BAD = {
    "createdAt quá lớn": {"createdAt": 1e20},
    "createdAt âm": {"createdAt": -5},
    "điểm ngoài khoảng": {"score": 101},
    "preScore vượt kiểu số nguyên của CSDL": {"preScore": 10**12},
    "thời gian vượt kiểu số nguyên của CSDL": {"durationSec": 10**12},
    "sai kiểu": {"misconceptions": "abc"},
    "thiếu mã bài": {"pluginId": None},
}


@pytest.mark.parametrize("bad", BAD.values(), ids=BAD.keys())
@pytest.mark.parametrize("path", ["/api/submissions/sync", "/api/backup"])
def test_49_good_records_survive_one_bad_record(lab, bad, path):
    async def go(c):
        batch = [submission(n) for n in range(50)]
        batch[7] = submission(7, **bad)
        r = await c.post(path, json={"submissions": batch})
        assert r.status_code == 200, r.text
        body = r.json()
        assert body.get("inserted", body.get("stored")) == 49
        assert [x["uid"] for x in body["rejected"]] == [batch[7]["uid"]]
        assert body["rejected"][0]["reasons"]
        assert (await c.get("/api/analytics/class/10A1")).json()["count"] == 49

    lab.run(go)


def test_bad_log_lines_are_dropped_but_the_submission_is_kept(lab):
    async def go(c):
        events = [{"at": "x", "type": "measure"}, {"at": 1e30, "type": "measure"}, "rác", {"at": 5, "type": "quiz", "detail": "ok"}]
        rec = submission(1, events=events)
        r = await c.post("/api/submissions/sync", json={"submissions": [rec]})
        assert r.status_code == 200 and r.json()["inserted"] == 1
        got = (await c.get(f"/api/submissions/{rec['uid']}/events")).json()["events"]
        assert got == [{"at": 5, "type": "quiz", "detail": "ok"}]

    lab.run(go)


def test_nul_characters_and_huge_numbers_do_not_reach_the_database(lab):
    async def go(c):
        rec = submission(1, studentName="A\x00n", resultValue=10**400)
        good = submission(2)
        r = await c.post("/api/submissions/sync", json={"submissions": [rec, good]})
        assert r.status_code == 200 and r.json()["inserted"] == 1  # số quá lớn = chưa có kết quả → bị từ chối
        r = await c.post("/api/submissions/sync", json={"submissions": [submission(3, studentName="A\x00n")]})
        assert r.status_code == 200
        names = {s["studentName"] for s in (await c.get("/api/analytics/class/10A1")).json()["submissions"]}
        assert names == {"Em 2", "An"}

    lab.run(go)


def test_record_without_uid_is_reported(lab):
    async def go(c):
        r = await c.post("/api/submissions/sync", json={"submissions": [{"foo": 1}, 5, submission(1)]})
        assert r.status_code == 200
        assert r.json()["inserted"] == 1 and len(r.json()["rejected"]) == 2
        # Thân yêu cầu sai hẳn cấu trúc vẫn là lỗi 422 như cũ
        assert (await c.post("/api/submissions/sync", json={"submissions": "x"})).status_code == 422
        assert (await c.post("/api/submissions/sync", json={"submissions": [{}] * 501})).status_code == 422

    lab.run(go)
