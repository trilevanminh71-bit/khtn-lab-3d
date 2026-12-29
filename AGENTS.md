# AGENTS.md — Chỉ dẫn cho AI agent (Antigravity, Gemini, các công cụ khác)

Nguồn chân lí về kiến trúc, quy ước và tiến độ của dự án là file **CLAUDE.md** ở thư mục gốc.
Trước khi sửa bất kỳ file nào, hãy đọc CLAUDE.md và tuân thủ đầy đủ mọi quy ước trong đó.

## Tóm tắt bắt buộc
- Giao diện, chuỗi hiển thị và comment: tiếng Việt. Danh pháp IUPAC theo SGK 2018.
- Không dùng `any`, không để `// TODO`, không để hàm rỗng, không để nút chết.
- Mỗi file khoa học / engine / plugin phải có comment tiếng Việt về đầu vào, đầu ra và ý nghĩa khoa học.
- Bài thí nghiệm là JSON thuần trong `client/src/plugins/`. Đổi thông số bài thì tăng `version`.
- Thứ tự `BUILTIN_PLUGINS` đã được mã hóa trong QR: chỉ thêm vào cuối.
- Cổng cố định: Frontend 5175, Backend 8001. Không dùng 5173 hoặc 8000.
- Không dùng `eval`. Biểu thức công thức đi qua `engines/formulaEvaluator.ts`.

## Cổng kiểm thử bắt buộc trước khi báo hoàn thành
```
cd client && npm install && npx tsc --noEmit && npm run test && npm run build
python -m py_compile server/app/main.py server/app/database.py server/app/models.py server/app/schemas.py server/app/integrity.py server/app/api/auth.py server/app/api/assignments.py server/app/api/submissions.py server/app/api/tutor.py server/app/ratelimit.py
```

## Khi người dùng gõ "Tiếp tục"
Đọc CLAUDE.md và viết tiếp từ mục `[ ]` đầu tiên trong mục "Checklist tiến độ".
