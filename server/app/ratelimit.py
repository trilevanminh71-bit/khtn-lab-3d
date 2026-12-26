"""
ratelimit.py — Giới hạn tần suất nộp bài (POST /api/submissions/sync), không đòi mã lớp. caller_ip dùng chung với hạn mức trợ lý AI.

Đầu vào: địa chỉ người gọi + số bài trong lô. Đầu ra: cho qua, hoặc HTTP 429 kèm Retry-After (client giữ bài, gửi lại sau).
- Đếm theo SỐ BÀI trong cửa sổ trượt 5 phút.
- Theo IP: SYNC_IP_LIMIT (mặc định 1000) — cả trường thường chung một IP nên để rộng.
- Toàn máy chủ: SYNC_GLOBAL_LIMIT (mặc định 3000) — IP có thể bị giả qua header, đây là trần không lách được.
- Đặt hai biến này từ 500 trở lên (một request được phép chứa tới 500 bài).
Bộ đếm nằm trong bộ nhớ (một tiến trình); máy chủ khởi động lại thì đếm lại từ đầu.
"""
from __future__ import annotations

import os
from collections import deque
from time import monotonic

from fastapi import HTTPException, Request

WINDOW_SEC = 300


def _limit(name: str, default: int) -> int:
    try:
        return max(1, int(os.getenv(name, str(default))))
    except ValueError:
        return default


def caller_ip(request: Request) -> str:
    """IP người gọi. Trên Render, request.client.host lấy từ mục ĐẦU của X-Forwarded-For (người gọi tự đặt được)
    nên ưu tiên CF-Connecting-IP do Cloudflare (đứng trước Render) ghi. Chạy LAN: bỏ qua header, dùng IP kết nối."""
    if os.getenv("RENDER"):
        cf = request.headers.get("cf-connecting-ip", "").strip()
        if cf:
            return cf[:64]
    return request.client.host if request.client else "unknown"


class SlidingWindow:
    """Tổng số bài đã nhận của từng khóa trong WINDOW_SEC giây gần nhất."""

    def __init__(self) -> None:
        self._hits: dict[str, deque[tuple[float, int]]] = {}

    def reset(self) -> None:
        self._hits.clear()

    def _used(self, key: str, now: float) -> int:
        q = self._hits.get(key)
        if q is None:
            return 0
        while q and q[0][0] <= now - WINDOW_SEC:
            q.popleft()
        if not q:
            del self._hits[key]
            return 0
        return sum(n for _, n in q)

    def take(self, ip: str, n: int) -> None:
        """Ghi nhận n bài; vượt một trong hai ngưỡng → 429 và KHÔNG ghi (lô bị từ chối không tốn hạn mức)."""
        if n <= 0:
            return
        now = monotonic()
        checks = (("ip:" + ip, _limit("SYNC_IP_LIMIT", 1000)), ("global", _limit("SYNC_GLOBAL_LIMIT", 3000)))
        if any(self._used(key, now) + n > cap for key, cap in checks):
            raise HTTPException(
                status_code=429,
                detail="Máy chủ đang nhận quá nhiều bài. Bài vẫn lưu trên máy và sẽ tự gửi lại sau.",
                headers={"Retry-After": str(WINDOW_SEC)},
            )
        for key, _ in checks:
            self._hits.setdefault(key, deque()).append((now, n))


sync_limiter = SlidingWindow()
