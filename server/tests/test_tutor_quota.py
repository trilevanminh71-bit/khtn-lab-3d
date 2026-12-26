"""
Kiểm thử hạn mức trợ lý AI: IP không giả được bằng X-Forwarded-For, trần toàn máy chủ vẫn giữ.
Chạy từ thư mục gốc: python -m unittest discover -s server/tests
"""
from __future__ import annotations

import itertools
import os
import unittest
from unittest import mock

import test_backup_auth  # noqa: F401  (đặt CSDL SQLite tạm trước khi import app)
from fastapi.testclient import TestClient
from uvicorn.middleware.proxy_headers import ProxyHeadersMiddleware

from app.api import tutor
from app.main import app

_n = itertools.count()


class TutorQuotaTest(unittest.TestCase):
    def setUp(self) -> None:
        # Không có khóa Gemini → không gọi mạng; học sinh 1 lượt/ngày → một IP 5 lượt/ngày
        self.env = mock.patch.dict(os.environ, {"RENDER": "true", "GEMINI_API_KEY": "", "AI_DAILY_QUOTA": "1", "AI_GLOBAL_DAILY": "100"})
        self.env.start()
        day = f"test-{next(_n)}"  # mỗi kiểm thử một "ngày" riêng để bộ đếm bắt đầu từ 0
        self.day = mock.patch.object(tutor, "quota_day", lambda: day)
        self.day.start()
        # Bọc giống lệnh chạy trên Render: --proxy-headers --forwarded-allow-ips="*"
        self.client = TestClient(ProxyHeadersMiddleware(app, trusted_hosts="*"))
        self.client.__enter__()

    def tearDown(self) -> None:
        self.client.__exit__(None, None, None)
        self.day.stop()
        self.env.stop()

    def ask(self, student: str, ip: str = "203.0.113.1", forwarded: str = "198.51.100.1") -> int:
        body = {"plugin_id": "bai-thu", "question": "vì sao vật rơi nhanh dần", "student_code": student, "class_code": "10T1" if student else ""}
        return self.client.post("/api/tutor/analyze", json=body, headers={"CF-Connecting-IP": ip, "X-Forwarded-For": forwarded}).status_code

    def test_doi_x_forwarded_for_khong_lach_duoc_han_muc_ip(self) -> None:
        codes = [self.ask(f"HS{i}", forwarded=f"198.51.100.{i}") for i in range(6)]
        self.assertEqual(codes, [200] * 5 + [429])

    def test_nguoi_hoi_khong_dinh_danh_cung_tinh_theo_ip_that(self) -> None:
        self.assertEqual([self.ask("", forwarded="198.51.100.1"), self.ask("", forwarded="198.51.100.2")], [200, 429])

    def test_tran_chung_chan_doi_ip(self) -> None:
        os.environ["AI_GLOBAL_DAILY"] = "2"
        codes = [self.ask(f"HS{i}", ip=f"203.0.113.{i}") for i in range(3)]
        self.assertEqual(codes, [200, 200, 429])

    def test_yeu_cau_bi_tu_choi_khong_an_vao_tran_chung(self) -> None:
        os.environ["AI_GLOBAL_DAILY"] = "2"
        self.assertEqual(self.ask("HS1"), 200)
        self.assertEqual([self.ask("HS1") for _ in range(3)], [429] * 3)
        self.assertEqual(self.ask("HS2"), 200)


if __name__ == "__main__":
    unittest.main()
