"""
Kiểm thử giới hạn tần suất POST /api/submissions/sync (đếm theo số bài, theo IP và toàn máy chủ).
Chạy từ thư mục gốc: python -m unittest discover -s server/tests
"""
from __future__ import annotations

import itertools
import os
import unittest
from unittest import mock

import test_backup_auth  # noqa: F401  (đặt CSDL SQLite tạm trước khi import app)
from fastapi.testclient import TestClient

from app import ratelimit
from app.main import app

_uid = itertools.count()


def batch(n: int) -> dict:
    return {"submissions": [{"uid": f"rl-{next(_uid)}", "pluginId": "bai-thu", "studentCode": "HS01", "classCode": "10T1", "score": 5, "createdAt": 1} for _ in range(n)]}


class SyncRateLimitTest(unittest.TestCase):
    def setUp(self) -> None:
        self.env = mock.patch.dict(os.environ, {"ADMIN_TOKEN": "", "SYNC_IP_LIMIT": "10", "SYNC_GLOBAL_LIMIT": "25"})
        self.env.start()
        os.environ.pop("RENDER", None)
        self.now = 1000.0
        self.clock = mock.patch.object(ratelimit, "monotonic", lambda: self.now)
        self.clock.start()
        ratelimit.sync_limiter.reset()
        self.client = TestClient(app)
        self.client.__enter__()

    def tearDown(self) -> None:
        self.client.__exit__(None, None, None)
        self.clock.stop()
        self.env.stop()
        ratelimit.sync_limiter.reset()

    def send(self, n: int, headers: dict[str, str] | None = None):
        return self.client.post("/api/submissions/sync", json=batch(n), headers=headers or {})

    def stored(self) -> int:
        return len(self.client.get("/api/backup").json()["submissions"])

    def test_vuot_nguong_ip_tra_429_va_khong_luu(self) -> None:
        self.assertEqual(self.send(10).status_code, 200)
        before = self.stored()
        res = self.send(1)
        self.assertEqual(res.status_code, 429)
        self.assertEqual(res.headers["Retry-After"], "300")
        self.assertEqual(self.stored(), before)

    def test_het_cua_so_thi_nhan_lai(self) -> None:
        self.send(10)
        self.now += 299
        self.assertEqual(self.send(1).status_code, 429)
        self.now += 2
        self.assertEqual(self.send(10).status_code, 200)

    def test_lo_bi_tu_choi_khong_tinh_vao_han_muc(self) -> None:
        self.send(8)
        self.assertEqual(self.send(5).status_code, 429)
        self.assertEqual(self.send(2).status_code, 200)

    def test_render_moi_ip_that_co_han_muc_rieng(self) -> None:
        os.environ["RENDER"] = "true"
        a, b = {"CF-Connecting-IP": "203.0.113.1"}, {"CF-Connecting-IP": "203.0.113.2"}
        self.assertEqual(self.send(10, a).status_code, 200)
        self.assertEqual(self.send(1, a).status_code, 429)
        self.assertEqual(self.send(10, b).status_code, 200)

    def test_chay_cuc_bo_bo_qua_header_gia(self) -> None:
        self.send(10, {"CF-Connecting-IP": "203.0.113.1"})
        self.assertEqual(self.send(1, {"CF-Connecting-IP": "203.0.113.2"}).status_code, 429)

    def test_tran_toan_may_chu_chan_doi_ip(self) -> None:
        os.environ["RENDER"] = "true"
        codes = [self.send(10, {"CF-Connecting-IP": f"203.0.113.{i}"}).status_code for i in range(3)]
        self.assertEqual(codes, [200, 200, 429])

    def test_mac_dinh_du_rong_cho_ca_truong(self) -> None:
        del os.environ["SYNC_IP_LIMIT"], os.environ["SYNC_GLOBAL_LIMIT"]
        self.assertEqual([self.send(500).status_code, self.send(500).status_code, self.send(1).status_code], [200, 200, 429])


if __name__ == "__main__":
    unittest.main()
