"""
main.py — Điểm vào máy chủ KHTN-Lab 3D (FastAPI).

Chạy: python -m app.main  hoặc  uvicorn app.main:app --host 0.0.0.0 --port 8001  (hoặc start.bat / start.sh ở thư mục gốc)
Cổng mặc định của dự án: backend 8001, frontend 5175 (đổi bằng biến môi trường PORT).
- CORS: localhost, tên miền chính khtn-lab-3d.vercel.app (+ bản preview khtn-lab-3d-*.vercel.app),
  danh sách ALLOWED_ORIGINS; IP mạng LAN nội bộ (10.x, 172.16–31.x, 192.168.x) CHỈ khi chạy cục bộ (không có biến RENDER) (tên cũ CORS_ORIGINS vẫn được đọc) — ví dụ tên miền riêng https://lab.truong.edu.vn.
- Trên Render: cổng lấy từ biến $PORT do Render cấp (xem render.yaml).
- Giới hạn kích thước thân request: 1 MB (8 MB cho /api/backup và /api/submissions/sync) → 413.
- /api/health: endpoint siêu nhẹ — client ping mỗi 30 giây để báo trạng thái LAN và đánh thức Render free tier.
"""
from __future__ import annotations

import logging
import os
from contextlib import asynccontextmanager
from datetime import datetime, timezone
from typing import AsyncIterator

from fastapi import FastAPI
from starlette.types import ASGIApp, Message, Receive, Scope, Send
from fastapi.middleware.cors import CORSMiddleware

from . import database
from .api import assignments, auth, submissions, tutor

DEFAULT_PORT = 8001
FRONTEND_ORIGINS = ["http://localhost:5175", "http://127.0.0.1:5175"]

logging.basicConfig(level=logging.INFO, format="%(asctime)s [%(name)s] %(message)s")

PROJECT_ORIGINS = ["https://khtn-lab-3d.vercel.app"]
# Tên miền chính + các bản preview của Vercel (khtn-lab-3d-<hash>-<team>.vercel.app); KHÔNG chấp nhận *.vercel.app tùy ý
VERCEL_ORIGIN_REGEX = r"https://khtn-lab-3d(-[a-z0-9-]+)?\.vercel\.app"
LAN_ORIGIN_PATTERN = (
    r"https?://("
    r"localhost|127\.0\.0\.1|\[::1\]|"
    r"10\.\d{1,3}\.\d{1,3}\.\d{1,3}|"
    r"192\.168\.\d{1,3}\.\d{1,3}|"
    r"172\.(1[6-9]|2\d|3[01])\.\d{1,3}\.\d{1,3}"
    r")(:\d+)?"
)

DEFAULT_BODY_LIMIT = 1 * 1024 * 1024  # 1 MB
LARGE_BODY_LIMIT = 8 * 1024 * 1024  # 8 MB cho sao lưu / đồng bộ lô bài nộp
LARGE_BODY_PATHS = {"/api/backup", "/api/submissions/sync"}


def is_production() -> bool:
    """Đang chạy trên Render (Render luôn đặt biến RENDER)."""
    return bool(os.getenv("RENDER"))


def build_origin_regex(production: bool) -> str:
    """Biểu thức chính quy Origin hợp lệ: bản preview Vercel của dự án; thêm IP LAN/localhost khi chạy cục bộ."""
    parts = [VERCEL_ORIGIN_REGEX]
    if not production:
        parts.append(LAN_ORIGIN_PATTERN)
    return "^(" + "|".join(parts) + ")$"


class BodyTooLarge(Exception):
    """Thân request vượt giới hạn (dùng khi client gửi chunked, không có Content-Length)."""


class BodySizeLimitMiddleware:
    """Từ chối request có thân lớn hơn giới hạn bằng HTTP 413 (kiểm tra Content-Length và đếm byte khi stream)."""

    def __init__(self, app: ASGIApp) -> None:
        self.app = app

    async def __call__(self, scope: Scope, receive: Receive, send: Send) -> None:
        if scope["type"] != "http":
            await self.app(scope, receive, send)
            return
        limit = LARGE_BODY_LIMIT if scope.get("path") in LARGE_BODY_PATHS else DEFAULT_BODY_LIMIT
        declared = dict(scope.get("headers", [])).get(b"content-length")
        if declared is not None:
            try:
                too_big = int(declared) > limit
            except ValueError:
                too_big = True
            if too_big:
                await self._reject(send, limit)
                return
        received = 0
        started = False

        async def counting_receive() -> Message:
            nonlocal received
            message = await receive()
            if message["type"] == "http.request":
                received += len(message.get("body", b""))
                if received > limit:
                    raise BodyTooLarge()
            return message

        async def tracking_send(message: Message) -> None:
            nonlocal started
            if message["type"] == "http.response.start":
                started = True
            await send(message)

        try:
            await self.app(scope, counting_receive, tracking_send)
        except BodyTooLarge:
            if not started:
                await self._reject(send, limit)

    @staticmethod
    async def _reject(send: Send, limit: int) -> None:
        body = ('{"detail":"Dữ liệu gửi lên quá lớn (tối đa %d KB)."}' % (limit // 1024)).encode("utf-8")
        await send({"type": "http.response.start", "status": 413, "headers": [(b"content-type", b"application/json; charset=utf-8"), (b"content-length", str(len(body)).encode())]})
        await send({"type": "http.response.body", "body": body})


@asynccontextmanager
async def lifespan(_: FastAPI) -> AsyncIterator[None]:
    await database.init_db()
    logging.getLogger("khtn-lab").info("Máy chủ sẵn sàng — CSDL: %s", database.database_kind())
    yield
    await database.engine.dispose()


app = FastAPI(
    title="KHTN-Lab 3D API",
    description="Máy chủ lớp học: thu bài, phân tích, giao bài, bài học tùy biến, trợ lý AI Socratic.",
    version="1.0.0",
    lifespan=lifespan,
)

def parse_allowed_origins() -> list[str]:
    """Đọc ALLOWED_ORIGINS (hoặc CORS_ORIGINS cũ), phân cách dấu phẩy; bỏ dấu "/" cuối để khớp header Origin."""
    raw = ",".join(filter(None, [os.getenv("ALLOWED_ORIGINS", ""), os.getenv("CORS_ORIGINS", "")]))
    return [o.strip().rstrip("/") for o in raw.split(",") if o.strip()]


extra_origins = FRONTEND_ORIGINS + PROJECT_ORIGINS + parse_allowed_origins()
# Thứ tự: thêm sau = bọc ngoài → CORS ở ngoài cùng để cả phản hồi 413 vẫn có header CORS
app.add_middleware(BodySizeLimitMiddleware)
app.add_middleware(
    CORSMiddleware,
    allow_origins=extra_origins,
    allow_origin_regex=build_origin_regex(is_production()),
    allow_credentials=False,
    allow_methods=["GET", "POST", "OPTIONS"],
    allow_headers=["Content-Type", "X-Admin-Token"],
    max_age=600,
)


@app.get("/api/health", tags=["Hệ thống"])
async def health() -> dict:
    from .api.tutor import gemini_configured

    # "ai": máy chủ đã đặt GEMINI_API_KEY chưa (chỉ báo có/không, không lộ khóa)
    return {"status": "ok", "database": database.database_kind(), "ai": gemini_configured(), "time": datetime.now(timezone.utc).isoformat()}


@app.get("/", tags=["Hệ thống"])
async def root() -> dict:
    return {"name": "KHTN-Lab 3D API", "docs": "/docs", "health": "/api/health"}


app.include_router(auth.router)
app.include_router(assignments.router)
app.include_router(submissions.router)
app.include_router(tutor.router)


if __name__ == "__main__":
    # Cho phép chạy trực tiếp: cd server && python -m app.main  → lắng nghe 0.0.0.0:8001
    import uvicorn

    uvicorn.run("app.main:app", host="0.0.0.0", port=int(os.getenv("PORT", str(DEFAULT_PORT))))
