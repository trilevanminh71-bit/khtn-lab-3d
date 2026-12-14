"""
api/tutor.py — Trợ lý AI Socratic: POST /api/tutor/analyze

Luồng: Guardrail (chặn xin đáp án / nội dung không phù hợp) → Cache CSDL → Gemini Flash mới nhất (có dự phòng) (timeout 10 giây mỗi lần thử, kèm lịch sử hội thoại)
→ nếu không có GEMINI_API_KEY hoặc lỗi mạng: trả gợi ý Socratic offline theo môn học.
Nguyên tắc sư phạm: không đưa đáp án số; đặt câu hỏi dẫn dắt; dùng danh pháp IUPAC theo SGK 2018.
"""
from __future__ import annotations

import asyncio
import hashlib
import logging
import os
import unicodedata
from datetime import datetime, timezone

from fastapi import APIRouter, Depends, HTTPException, Request
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from ..database import get_session
from ..models import TutorCache, TutorUsage
from ..schemas import TutorIn, TutorOut

router = APIRouter(prefix="/api/tutor", tags=["Trợ lý AI"])
logger = logging.getLogger("khtn-lab.tutor")

SYSTEM_PROMPT = (
    "Bạn là gia sư Khoa học tự nhiên lớp 10 (SGK Kết nối tri thức với cuộc sống, GDPT 2018), dạy theo phương pháp Socratic, xưng 'mình', gọi học sinh là 'em'. "
    "Dựa vào NGỮ CẢNH (bài, bước đang làm, số liệu thật của em) để trả lời ĐÚNG tình huống: chỉ rõ việc cần làm tiếp, nhận xét số liệu cụ thể "
    "(lần đo lệch, đơn vị sai), giải thích hiện tượng ngắn gọn rồi đặt 1 câu hỏi gợi mở. "
    "QUY TẮC: (1) Không bao giờ đưa đáp án số cuối cùng của đại lượng cần tìm hay lời giải hoàn chỉnh; "
    "(2) không lặp lại câu trả lời trước — nếu em hỏi lại thì đổi cách giải thích hoặc gợi ý cụ thể hơn một bậc; "
    "(3) tối đa 150 từ, tiếng Việt, thân thiện; (4) dùng danh pháp IUPAC: sulfuric acid, copper(II) sulfate, potassium permanganate, "
    "sodium thiosulfate, hydrogen peroxide; thuật ngữ: suất điện động, điện trở trong, cổng quang điện, tế bào nhân sơ, tế bào nhân thực, co nguyên sinh; "
    "(5) viết văn bản thuần, viết hoa đầu câu bình thường, KHÔNG dùng LaTeX hay ký hiệu $ (viết v = s/t, Δt, t₁); (6) từ chối lịch sự mọi nội dung ngoài học tập."
)

OFFLINE_HINTS = {
    "physics": "🤔 Đại lượng nào em đo trực tiếp, đại lượng nào phải tính? Công thức nào nối chúng — và em đã đổi đơn vị sang SI (m, s, kg) chưa?",
    "chemistry": "🤔 Phương trình hóa học đã cân bằng chưa? Tỉ lệ số mol giữa chất em biết và chất cần tìm là bao nhiêu? Nhớ đổi mL sang L khi tính số mol.",
    "biology": "🤔 Em quan sát được hiện tượng gì, khác mẫu đối chứng ra sao? Cấu trúc nào của tế bào giải thích hiện tượng đó?",
}


def normalize(text: str) -> str:
    """Bỏ dấu tiếng Việt, chữ thường — để so khớp từ khóa và tạo khóa cache ổn định."""
    t = unicodedata.normalize("NFD", text).replace("đ", "d").replace("Đ", "D")
    return "".join(c for c in t if unicodedata.category(c) != "Mn").lower().strip()


def guardrail(question: str) -> str | None:
    """Trả về câu từ chối nếu vi phạm, None nếu hợp lệ."""
    q = normalize(question)
    if any(w in q for w in ("chui", "giet", "hack", "mat khau", "ma pin")):
        return "Trợ lý chỉ hỗ trợ học tập Khoa học tự nhiên. Em hãy hỏi về thí nghiệm đang làm nhé."
    if any(w in q for w in ("cho em dap an", "dap an la", "giai ho", "lam ho", "cho dap an", "dap so")):
        return "Mình không đưa đáp án trực tiếp 😊 Em đã có những số liệu nào, và công thức nào nối chúng với đại lượng cần tìm?"
    return None


def cache_key(plugin_id: str, question: str, context: str = "", history_sig: str = "") -> str:
    """Khóa đệm gắn cả ngữ cảnh + lịch sử: cùng câu hỏi ở bước/số liệu khác phải được trả lời lại cho đúng."""
    raw = f"{plugin_id}|{normalize(question)}|{context}|{history_sig}"
    return hashlib.sha256(raw.encode("utf-8")).hexdigest()[:64]


# Tóm tắt lỗi Gemini gần nhất (không chứa khóa) — trả trong trường reason để chẩn đoán từ xa
_last_error = {"text": ""}


def gemini_configured() -> bool:
    """Máy chủ đã đặt GEMINI_API_KEY chưa (dùng cho /api/health và lí do trả gợi ý offline)."""
    return bool(os.getenv("GEMINI_API_KEY", "").strip())


async def ask_gemini(question: str, context: str, history: list[tuple[str, str]] | None = None) -> str | None:
    """Gọi Gemini (google-genai) kèm ngữ cảnh + lịch sử hội thoại.
    Thử lần lượt model chính (GEMINI_MODEL) rồi model dự phòng (GEMINI_FALLBACK_MODEL).
    Đặt mức suy nghĩ thấp (thinking_level=low): model mới mặc định suy nghĩ lâu, dễ quá thời gian chờ.
    Trả None nếu chưa cấu hình khóa, thiếu thư viện, lỗi hoặc quá 10 giây mỗi lần thử."""
    api_key = os.getenv("GEMINI_API_KEY", "").strip()
    if not api_key:
        return None
    try:
        from google import genai
        from google.genai import types
    except ImportError:
        logger.warning("Chưa cài google-genai — dùng gợi ý offline.")
        return None
    contents: list = [
        types.Content(role="user", parts=[types.Part(text=f"NGỮ CẢNH:\n{context}")]),
        types.Content(role="model", parts=[types.Part(text="Mình đã nắm tình huống của em.")]),
    ]
    for role, text in history or []:
        contents.append(types.Content(role=role, parts=[types.Part(text=text)]))
    contents.append(types.Content(role="user", parts=[types.Part(text=question)]))
    client = genai.Client(api_key=api_key)
    # Google đã ngừng gemini-2.0/2.5-flash. Bản "lite" trả lời nhanh (vài giây) — đủ cho câu gợi mở ngắn;
    # 3.8-flash mạnh hơn nhưng hay quá tải / chậm nên để cuối. Đổi được bằng GEMINI_MODEL / GEMINI_FALLBACK_MODEL.
    models = [
        os.getenv("GEMINI_MODEL", "gemini-3.5-flash-lite"),
        os.getenv("GEMINI_FALLBACK_MODEL", "gemini-3.1-flash-lite"),
        "gemini-3.8-flash",
    ]
    # Model mới mặc định "suy nghĩ" lâu → thử mức suy nghĩ thấp trước, không được thì gọi không cấu hình
    try:
        low_thinking = {"thinking_config": types.ThinkingConfig(thinking_level="low")}
    except Exception:  # SDK cũ chưa có thinking_level
        low_thinking = None
    attempts: list[tuple[str, dict]] = []
    for model in dict.fromkeys(m for m in models if m):
        if low_thinking:
            attempts.append((model, low_thinking))
        attempts.append((model, {}))
    errors: list[str] = []
    for model, extra in attempts:
        try:
            response = await asyncio.wait_for(
                client.aio.models.generate_content(
                    model=model,
                    contents=contents,
                    config=types.GenerateContentConfig(system_instruction=SYSTEM_PROMPT, temperature=0.5, max_output_tokens=2048, **extra),
                ),
                timeout=10.0,
            )
            text = (response.text or "").strip()
            if text:
                _last_error["text"] = ""
                return text
            logger.warning("Gemini %s trả về rỗng", model)
            errors.append(f"{model}: trả về rỗng")
        except Exception as exc:  # pragma: no cover - phụ thuộc mạng
            logger.warning("Gemini %s lỗi: %s", model, exc)
            msg = str(exc).replace(api_key, "***") if api_key else str(exc)
            errors.append(f"{model}: {type(exc).__name__}: {msg[:160]}")
    _last_error["text"] = " || ".join(errors)[:600]
    return None


def daily_quota() -> int:
    """Hạn mức lượt hỏi AI mỗi ngày cho một học sinh (biến môi trường AI_DAILY_QUOTA, mặc định 30 — khớp client)."""
    try:
        return max(1, int(os.getenv("AI_DAILY_QUOTA", "30")))
    except ValueError:
        return 30


async def consume_quota(session: AsyncSession, who: str) -> int:
    """Tăng bộ đếm hôm nay; trả về số lượt còn lại. Hết lượt → HTTP 429 (client tự tạm nghỉ)."""
    day = datetime.now(timezone.utc).strftime("%Y-%m-%d")
    row = (await session.execute(select(TutorUsage).where(TutorUsage.day == day, TutorUsage.who == who))).scalars().first()
    if row is None:
        row = TutorUsage(day=day, who=who, count=0)
        session.add(row)
    if row.count >= daily_quota():
        raise HTTPException(status_code=429, detail="Hôm nay em đã dùng hết lượt hỏi AI. Hẹn em ngày mai nhé!")
    row.count += 1
    await session.commit()
    return daily_quota() - row.count


def requester_id(body: TutorIn, request: Request) -> str:
    """Định danh tính hạn mức: mã lớp + mã HS; không có thì dùng địa chỉ IP."""
    from .auth import sanitize_code

    code, cls = sanitize_code(body.student_code), sanitize_code(body.class_code)
    if code and cls:
        return f"hs:{cls}:{code}"[:80]
    host = request.client.host if request.client else "unknown"
    return f"ip:{host}"[:80]


@router.get("/models")
async def available_models() -> dict:
    """Chẩn đoán: tên các model Gemini mà khóa của máy chủ gọi được (chỉ tên model, không lộ khóa)."""
    api_key = os.getenv("GEMINI_API_KEY", "").strip()
    if not api_key:
        return {"ai": False, "models": []}
    try:
        from google import genai

        client = genai.Client(api_key=api_key)
        names: list[str] = []
        pager = await asyncio.wait_for(client.aio.models.list(), timeout=15.0)
        async for m in pager:
            actions = getattr(m, "supported_actions", None) or []
            if "generateContent" in actions and "flash" in (m.name or ""):
                names.append(m.name)
        return {"ai": True, "models": names[:60]}
    except Exception as exc:  # pragma: no cover - phụ thuộc mạng
        return {"ai": True, "error": type(exc).__name__}


@router.post("/analyze", response_model=TutorOut)
async def analyze(body: TutorIn, request: Request, session: AsyncSession = Depends(get_session)) -> TutorOut:
    # Lời từ chối của guardrail không tính lượt; mọi câu hỏi khác (kể cả trả từ cache) đều trừ lượt ở máy chủ
    refusal = guardrail(body.question)
    if refusal:
        return TutorOut(answer=refusal, source="guardrail")
    await consume_quota(session, requester_id(body, request))
    history = [(t.role, t.text) for t in body.history]
    key = cache_key(body.plugin_id, body.question, body.context, "|".join(t for _, t in history))
    cached = await session.get(TutorCache, key)
    if cached is not None:
        cached.hits += 1
        await session.commit()
        return TutorOut(answer=cached.answer, source="cache")
    answer = await ask_gemini(body.question, body.context, history)
    if answer is None:
        hint = OFFLINE_HINTS.get(body.subject, OFFLINE_HINTS["physics"])
        reason = f"ai_error | {_last_error['text']}" if gemini_configured() else "no_key"
        return TutorOut(answer=f"{hint}\n\n(Gợi ý offline từ máy chủ lớp)", source="offline", reason=reason)
    session.add(TutorCache(key=key, answer=answer))
    await session.commit()
    return TutorOut(answer=answer, source="ai")
