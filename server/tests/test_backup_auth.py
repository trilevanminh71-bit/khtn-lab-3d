"""
Kiểm thử quyền truy cập POST /api/backup (cần mã quản trị) và luồng nộp bài của học sinh (không cần mã).
Chạy từ thư mục gốc (cần thêm httpx): python -m unittest discover -s server/tests
Dùng SQLite tạm, không đụng CSDL thật.
"""
from __future__ import annotations

import os
import sys
import tempfile
import unittest
from pathlib import Path
from unittest import mock

_TMP = tempfile.TemporaryDirectory(ignore_cleanup_errors=True)
# Đặt trước khi import app: load_dotenv không ghi đè biến đã có nên server/.env không ảnh hưởng kiểm thử
os.environ["DATABASE_URL"] = f"sqlite+aiosqlite:///{(Path(_TMP.name) / 'test.db').as_posix()}"
sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from fastapi.testclient import TestClient  # noqa: E402

from app.main import app  # noqa: E402

TOKEN = "ma-quan-tri-thu"


def body(uid: str) -> dict:
    return {"submissions": [{"uid": uid, "pluginId": "bai-thu", "studentCode": "HS01", "classCode": "10T1", "score": 5, "createdAt": 1}]}


class BackupAuthTest(unittest.TestCase):
    def setUp(self) -> None:
        self.env = mock.patch.dict(os.environ, {"ADMIN_TOKEN": TOKEN})
        self.env.start()
        os.environ.pop("RENDER", None)
        self.client = TestClient(app)
        self.client.__enter__()

    def tearDown(self) -> None:
        self.client.__exit__(None, None, None)
        self.env.stop()

    def post(self, uid: str, token: str | None = None) -> int:
        headers = {} if token is None else {"X-Admin-Token": token}
        return self.client.post("/api/backup", json=body(uid), headers=headers).status_code

    def stored_uids(self) -> set[str]:
        res = self.client.get("/api/backup", headers={"X-Admin-Token": os.environ.get("ADMIN_TOKEN", "")})
        return {s["uid"] for s in res.json()["submissions"]}

    def test_thieu_ma_bi_tu_choi_va_khong_luu(self) -> None:
        self.assertEqual(self.post("thieu-ma"), 401)
        self.assertNotIn("thieu-ma", self.stored_uids())

    def test_sai_ma_bi_tu_choi(self) -> None:
        self.assertEqual(self.post("sai-ma", "khong-dung"), 401)

    def test_dung_ma_duoc_luu(self) -> None:
        self.assertEqual(self.post("dung-ma", TOKEN), 200)

    def test_lan_chua_dat_ma_van_de_mo(self) -> None:
        os.environ["ADMIN_TOKEN"] = ""
        self.assertEqual(self.post("lan-mo"), 200)

    def test_render_chua_dat_ma_thi_tu_choi(self) -> None:
        os.environ["ADMIN_TOKEN"] = ""
        os.environ["RENDER"] = "true"
        self.assertEqual(self.post("render-dong"), 401)

    def test_hoc_sinh_nop_bai_khong_can_ma(self) -> None:
        self.assertEqual(self.client.post("/api/submissions/sync", json=body("nop-bai")).status_code, 200)


if __name__ == "__main__":
    unittest.main()
