"""
schemas.py — Kiểu dữ liệu vào/ra của API (Pydantic v2).
JSON dùng camelCase để khớp trực tiếp với kiểu TypeScript `SubmissionRecord` ở client.
"""
from __future__ import annotations

import json
import math
from typing import Annotated, Any, Literal, Optional

from pydantic import BaseModel, ConfigDict, Field, StringConstraints, ValidationError, field_validator, model_validator
from pydantic.alias_generators import to_camel


class CamelModel(BaseModel):
    model_config = ConfigDict(alias_generator=to_camel, populate_by_name=True, from_attributes=True)


# Trần cột INTEGER của PostgreSQL; số lớn hơn làm CSDL báo lỗi khi ghi
INT32_MAX = 2_147_483_647
# Mili-giây Unix lớn nhất còn đổi được sang ngày tháng (hết năm 9999)
MAX_TIME_MS = 253_402_300_799_999


def _strip_nul(v: Any) -> Any:
    """PostgreSQL không lưu được ký tự NUL trong chuỗi → bỏ đi."""
    if isinstance(v, str):
        return v.replace("\x00", "")
    return [_strip_nul(x) for x in v] if isinstance(v, list) else v


# ----------------------------- Bài nộp ------------------------------
class EventIn(BaseModel):
    """Một dòng nhật kí thao tác gửi kèm bài nộp (chuỗi quá dài được cắt ở `_clean_events`)."""

    at: int = Field(default=0, ge=0, le=MAX_TIME_MS)
    type: str = ""
    detail: str = ""


class SubmissionIn(CamelModel):
    uid: str = Field(min_length=3, max_length=160)
    plugin_id: str = Field(max_length=80)
    student_name: str = Field(default="", max_length=120)
    student_code: str = Field(max_length=16)
    class_code: str = Field(max_length=16)
    score: int = Field(ge=0, le=100)
    pre_score: int = Field(default=0, ge=0, le=1000)
    pre_max: int = Field(default=0, ge=0, le=1000)
    post_score: int = Field(default=0, ge=0, le=1000)
    post_max: int = Field(default=0, ge=0, le=1000)
    result_value: Optional[float] = None
    true_value: Optional[float] = None
    rel_error_percent: float = Field(default=0.0, ge=0)
    misconceptions: list[Annotated[str, StringConstraints(max_length=200)]] = Field(default_factory=list, max_length=100)
    likert: list[int] = Field(default_factory=list)
    duration_sec: int = Field(default=0, ge=0, le=INT32_MAX)
    created_at: int = Field(ge=0, le=MAX_TIME_MS, description="Thời điểm nộp (mili-giây Unix)")
    synced: bool = True
    source: str = "lan"
    # --- Bằng chứng để máy chủ kiểm tra (client mới gửi; client cũ không có → gắn cờ "thieu-bang-chung")
    valid_trials: Optional[int] = Field(default=None, ge=0, le=500)
    min_trials: Optional[int] = Field(default=None, ge=0, le=50)
    data_estimate: Optional[float] = None
    seed: Optional[int] = Field(default=None, ge=0, le=0xFFFFFFFF)
    pre_answered: Optional[bool] = None
    post_answered: Optional[bool] = None
    events: list[EventIn] = Field(default_factory=list, max_length=300)
    # Do máy chủ tính, client gửi lên bị bỏ qua
    flags: list[str] = Field(default_factory=list)

    @model_validator(mode="before")
    @classmethod
    def _no_nul(cls, v: Any) -> Any:
        return {k: _strip_nul(x) for k, x in v.items()} if isinstance(v, dict) else v

    @field_validator("result_value", "true_value", "data_estimate", mode="before")
    @classmethod
    def _nan_to_none(cls, v: Any) -> Any:
        """Client gửi NaN (JSON null) khi chưa có giá trị → lưu NULL."""
        if v is None:
            return None
        try:
            f = float(v)
        except (TypeError, ValueError, OverflowError):
            return None
        return None if math.isnan(f) or math.isinf(f) else f

    @field_validator("events", mode="before")
    @classmethod
    def _clean_events(cls, v: Any) -> Any:
        """Cắt `type` (40), `detail` (300); dòng nhật kí hỏng bị bỏ riêng — không vì nó mà mất cả bài nộp."""
        if not isinstance(v, list):
            return v
        out: list[Any] = []
        for ev in v:
            if isinstance(ev, EventIn):
                out.append(ev)
            elif isinstance(ev, dict):
                item = {"at": ev.get("at") or 0, "type": _strip_nul(str(ev.get("type", "")))[:40], "detail": _strip_nul(str(ev.get("detail", "")))[:300]}
                try:
                    out.append(EventIn(**item))
                except ValidationError:
                    continue
        return out

    @field_validator("likert")
    @classmethod
    def _likert_range(cls, v: list[int]) -> list[int]:
        return [min(5, max(0, int(x))) for x in v[:10]]


class SubmissionOut(SubmissionIn):
    # Không trả nhật kí thao tác trong danh sách (nặng); xem riêng qua /api/submissions/{uid}/events
    events: list[EventIn] = Field(default_factory=list, exclude=True)


class SyncRequest(BaseModel):
    # Từng bài được kiểm tra riêng (split_valid) để một bài hỏng không làm hỏng cả lô
    submissions: list[Any] = Field(max_length=500)


class RejectedItem(CamelModel):
    uid: str
    reasons: list[str]


class SyncResponse(CamelModel):
    received: int
    inserted: int
    duplicates: int
    rejected: list[RejectedItem] = Field(default_factory=list)
    flagged: int = 0


class RejectedOut(CamelModel):
    uid: str
    student_code: str
    plugin_id: str
    reasons: list[str]
    received_at: int


class ClassAnalytics(CamelModel):
    class_code: str
    count: int
    average_score: float
    average_gain: float
    flagged: int = 0
    misconceptions: dict[str, int]
    submissions: list[SubmissionOut]


class BackupIn(BaseModel):
    submissions: list[Any] = Field(max_length=5000)


class BackupStored(BaseModel):
    stored: int
    duplicates: int = 0
    rejected: list[RejectedItem] = Field(default_factory=list)


def split_valid(raw: list[Any]) -> tuple[list[SubmissionIn], list[RejectedItem]]:
    """Tách lô thành (bài đúng cấu trúc, bài sai cấu trúc kèm lí do). Bài sai được trả về theo uid để client không gửi lại mãi."""
    good: list[SubmissionIn] = []
    bad: list[RejectedItem] = []
    for item in raw:
        try:
            good.append(SubmissionIn.model_validate(item))
        except ValidationError as exc:
            uid = item.get("uid") if isinstance(item, dict) else None
            fields = sorted({str(e["loc"][0]) if e["loc"] else "?" for e in exc.errors(include_url=False, include_input=False, include_context=False)})
            bad.append(RejectedItem(uid=uid if isinstance(uid, str) else "", reasons=[f"Dữ liệu sai định dạng: {', '.join(fields)[:200]}."]))
    return good, bad


# ---------------------------- Đăng nhập -----------------------------
class QuickJoinIn(CamelModel):
    name: str = Field(min_length=2, max_length=120)
    student_code: str = Field(min_length=1, max_length=16)
    class_code: str = Field(min_length=2, max_length=16)


class UserOut(CamelModel):
    id: int
    code: str
    name: str
    class_code: str
    role: str


class DemoLoginIn(BaseModel):
    role: Literal["student", "teacher"] = "student"


# ----------------------------- Giao bài -----------------------------
class AssignmentIn(CamelModel):
    class_code: str = Field(min_length=2, max_length=16)
    plugin_id: str = Field(max_length=80)
    title: str = Field(min_length=3, max_length=200)
    note: str = Field(default="", max_length=2000)


class AssignmentOut(AssignmentIn):
    id: int


MAX_PLUGIN_BYTES = 256 * 1024


class PluginIn(BaseModel):
    plugin: dict[str, Any]

    @field_validator("plugin")
    @classmethod
    def _limit_size(cls, v: dict[str, Any]) -> dict[str, Any]:
        """Gói bài học tùy biến tối đa 256 KB (JSON) — chặn nhồi dữ liệu vào CSDL."""
        try:
            size = len(json.dumps(v, ensure_ascii=False).encode("utf-8"))
        except (TypeError, ValueError) as exc:
            raise ValueError("Gói bài học không phải JSON hợp lệ.") from exc
        if size > MAX_PLUGIN_BYTES:
            raise ValueError("Gói bài học quá lớn (tối đa 256 KB).")
        return v


class PluginOut(BaseModel):
    id: str
    version: int
    plugin: dict[str, Any]


# ---------------------------- Trợ lý AI -----------------------------
class TutorTurn(BaseModel):
    """Một lượt hội thoại trước đó: role = "user" (học sinh) hoặc "model" (trợ lý)."""
    role: Literal["user", "model"]
    text: str = Field(max_length=800)


class TutorIn(BaseModel):
    plugin_id: str = Field(max_length=80)
    subject: str = Field(default="physics", max_length=20)
    question: str = Field(min_length=1, max_length=800)
    context: str = Field(default="", max_length=4000)
    # Tối đa 8 lượt gần nhất — giúp AI hiểu câu hỏi nối tiếp và không lặp lại câu trả lời cũ
    history: list[TutorTurn] = Field(default_factory=list, max_length=8)
    # Định danh để tính hạn mức AI theo học sinh (không có → tính theo địa chỉ IP)
    student_code: str = Field(default="", max_length=16)
    class_code: str = Field(default="", max_length=16)


class TutorOut(BaseModel):
    answer: str
    source: Literal["ai", "cache", "offline", "guardrail"]
    # Lí do trả gợi ý offline: "no_key" (máy chủ chưa đặt GEMINI_API_KEY) hoặc "ai_error" (Gemini lỗi/quá giờ)
    reason: str = ""
