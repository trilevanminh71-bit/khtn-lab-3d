# CLAUDE.md — KHTN-Lab 3D (Bộ nhớ kiến trúc & tiến độ)

> Ứng dụng Web 3D (PWA) Phòng Thí Nghiệm Ảo Siêu Nhẹ — Vật lí, Hóa học, Sinh học Lớp 10
> Chuẩn SGK *Kết nối tri thức với cuộc sống* — Chương trình GDPT 2018.
> Khi người dùng gõ **"Tiếp tục"**: đọc lại file này và viết nối tiếp từ mục `[ ]` đầu tiên.

## 1. Kiến trúc 4 tầng (client)

| Tầng | Thư mục | Vai trò |
|---|---|---|
| Dữ liệu | `client/src/plugins/` | Bài thí nghiệm = **JSON thuần** (`LabPluginDef`), không chứa hàm → CMS / No-Code / Remote JSON sửa được |
| Mô phỏng | `client/src/engines/` | `*Solver.ts` = công thức khoa học thuần (test được), `*SceneBuilder.ts` = dựng 3D theo template |
| Lõi 3D | `client/src/core/` | `ThreeEngineCore` (renderer, camera, OrbitControls, raycaster, snap points, split-screen scissor, auto-FPS, dispose) |
| Giao diện | `client/src/components/` | React + Tailwind, modal lớn dùng `React.lazy` |

- Liên kết plugin ↔ công thức qua `solverId` (xem `engines/solverRegistry.ts`).
- Liên kết plugin ↔ cảnh 3D qua `sceneTemplate`: 5 template dùng cho Wizard (`track | circuit | beaker | titration | microscope`) + template chuyên biệt (`force | airtrack | molecule | cell | membrane | signal`; `track` có `sceneOptions.rig` = `mc964` / `freefall2`).
- 24 bài mặc định; thứ tự `BUILTIN_PLUGINS` mã hóa trong QR → chỉ thêm vào cuối; bài tự tạo ghi trong QR bằng `CUSTOM_HASH_BASE` (1 000 000) + mã băm của id nên máy nào cũng giải ra đúng bài; dải từ `CUSTOM_INDEX_BASE = 500` chỉ còn để đọc mã của bản cũ. Ngộ nhận tối đa 31 mục (mặt nạ bit), chỉ thêm cuối.
- Kết quả tính từ số liệu đi qua `computeResult` (`utils/trialTable.ts`): phiếu, khóa nút nộp và chấm điểm dùng chung, không tự gọi `trueResult` / `estimateFromTrials`. `validity.varyParam {key, minDistinct, sameParam?}` = phải đo ở đủ số giá trị khác nhau (cùng một lựa chọn `sameParam`); không dùng khóa đã có trong `fixedParams`.
- Bộ giải có thể khai báo `rejectionReason` (vì sao lần đo bị loại) và `missingData` (còn thiếu loại phép đo nào → khóa nút Nộp bài); không để lộ thông số ẩn. Sự cố có `severity: 'info'` chỉ là nhắc nhở.
- Bảng số liệu/biểu đồ/phiếu in dùng chung `utils/trialTable.ts`, `components/TrialTable.tsx`, `DataChart.tsx`, `WorksheetModal.tsx`. Đổi thông số bài → tăng `version` (nháp cũ bị bỏ qua).
- Dữ liệu tách theo tài khoản học sinh (`utils/accountKey.ts`, mã `lớp-mãHS`, khách = `khach`): nháp IndexedDB bảng `accountDrafts` (Dexie v2, khóa `tàiKhoản::pluginId`; v1 `drafts` dùng chung đã chuyển cho tài khoản đang đăng nhập lúc nâng cấp), quy trình 5 bước `atomix_process:<tk>:<bài>`, kịch bản Thí nghiệm tự do `atomix_sandbox_scenarios:<tk>`, bàn Thí nghiệm tự do đang bày (tự lưu) `atomix_sandbox_table:<tk>` (`utils/sandboxAutosave.ts`; chuyển tài khoản không được làm mất bàn của ai).
- Nút chính của Phòng Lab: `utils/primaryAction.ts` (thuần) suy ra một việc nên làm tiếp; "đã đo đủ" luôn đếm số lần đo HỢP LỆ (`validTrials`) như bước kiểm tra trước khi nộp.
- Giao bài không cần máy chủ: link `#giao=…` + mã QR (`utils/assignment.ts`, dữ liệu link không tin cậy, không chứa tên / PIN / khóa); bài được giao đang chờ ở sessionStorage `atomix_assignment` (`store/useAssignmentStore.ts`), danh sách đã giao ở localStorage `atomix_assignments` (`utils/assignmentList.ts`, số bài nộp chỉ đếm trên máy này). Link ghi mốc giao (phút) để thẻ "Đã nộp" chỉ tính bài nộp từ lúc giao; link không ghi mốc thì thẻ không báo "đã nộp". Link chỉ tự mở bài cho người vừa đăng nhập; tên còn nhớ từ trước thì thẻ hỏi tên trước (`confirmAccount`). Đã vào bài thì thẻ chỉ một dòng — đừng thêm chiều cao, nút chính phải nằm trong màn 360×660 (có e2e).
- Nộp bài ghi qua `storeSubmission` (`offline/db.ts`): bài nộp, khảo sát và hàng đợi gửi trong MỘT giao dịch; không ghi lẻ từng bảng.
- Hiệu năng 3D: `core/framePacer.ts` (đứng yên ~30 khung/giây, thao tác thì chạy hết tốc độ, ngừng vẽ khi bị hộp thoại toàn màn hình che), `core/sceneMotion.ts` (cảnh đang chuyển động hay không), `core/autoQuality.ts` (chế độ Tự động bắt đầu ở mức trung bình, chạy mượt mới lên cao). Lớp CSS `modal-backdrop` phải có trên mọi hộp thoại toàn màn hình vì framePacer nhận ra "bị che" qua lớp này.
- Hướng dẫn từng bước: dữ liệu `data/guidedSteps.ts` (thiếu / không khớp plugin → fallback 5 bước), bộ máy thuần `utils/guidedSteps.ts`, trạng thái `store/useGuidedStore.ts` (localStorage `atomix_guided:<tk>:<bài>`), thẻ `components/GuidedCoach.tsx`; nút cần làm sáng gắn `data-guide`, vật 3D dùng `setHighlightTag`. Sửa `steps`/`params` của bài → sửa bước tương ứng (test báo lệch).
- Song ngữ VI/EN: mã nguồn vẫn viết chuỗi tiếng Việt; `i18n/domTranslator.ts` (MutationObserver) dịch nút chữ + title/placeholder/aria-label/alt theo `i18n/enDictionary.ts` khi chọn EN (nút `i18n/LangToggle.tsx`, localStorage `atomix_lang`); bộ dịch + từ điển tải lười, chỉ khi bật EN. Phần nào không muốn dịch gắn `data-no-i18n`. Thêm chuỗi giao diện mới → thêm bản dịch (`node scripts/i18n-missing.cjs` liệt kê chuỗi chưa dịch; có test giữ không vượt `BASELINE`, các mục còn lại đều không cần dịch). Từ điển phủ cả lí thuyết, câu hỏi, chú thích dụng cụ và hướng dẫn từng bước. Câu ghép lúc chạy (danh sách, nhiều ý nối bằng "; ") do `i18n/translate.ts` dịch từng phần. Từ khóa kết luận hiện nguyên tiếng Việt; bộ chấm nhận cả cách viết tiếng Anh ở bảng `KEYWORD_EN` (`engines/gradingEngine.ts`, khớp trọn từ; thêm từ khóa cho bài mặc định → thêm cách viết tiếng Anh, gồm số nhiều, -ly, -al, có test). Bỏ qua câu hỏi trước hoặc sau → bài không tính vào mức tăng trưởng. Chữ của học sinh / giáo viên (tên, lớp, trường, kết luận, ghi chép, bài tự soạn) không được dịch: phần tử gắn `NO_I18N` / `nameMark` / `lessonMark` / `<LessonText>`, tên nằm trong câu ghép khai báo ở `VERBATIM_HOLES` (`i18n/translate.ts`); không chèn kí tự vô hình và không thay chữ trong câu của ứng dụng; test quét mã nguồn báo chỗ quên.
- Vai trò: sảnh có tab Học sinh / Giáo viên; hồ sơ giáo viên → `TeacherApp` (chỉ Cổng giáo viên, không Phòng Lab), cũng mở được ở `/giao-vien`. Phiên PIN 30 phút giữ trong sessionStorage (`atomix_pin_until`).
- Tài khoản giáo viên theo môn/lớp: `utils/teachers.ts` (localStorage `atomix_teachers`, chỉ trên máy); PIN trong Cài đặt = quản trị; hồ sơ `teacherId` trống = quản trị.
- Cổng giáo viên là không gian toàn màn hình (`TeacherPortal` + `components/teacher/`, số liệu ở `utils/teacherStats.ts`); bài nộp mới giữ `sheet` để in lại phiếu. Sảnh nhớ 4 học sinh gần đây (`atomix_recent_students`).
- Bài tạo bằng No-Code Wizard dùng `solverId: "custom-formula"` + biểu thức an toàn (`engines/formulaEvaluator.ts`, không dùng `eval`).
- Backend: FastAPI + SQLAlchemy async. `DATABASE_URL` (Neon PostgreSQL → `postgresql+asyncpg`) hoặc fallback `sqlite+aiosqlite:///./local_lab.db`.
  - Ghi chú: thêm `asyncpg` vào requirements vì `psycopg2` không hỗ trợ async (psycopg2-binary vẫn giữ cho công cụ quản trị/migration).

## 2. Phiên bản thư viện cố định

Frontend: react/react-dom ^18.3.1, typescript ^5.5.3, vite ^5.4.0, vitest ^2.1.0, three ^0.169.0, @types/three ^0.169.0,
zustand ^4.5.5, dexie ^4.0.8, lucide-react ^0.445.0, vite-plugin-pwa ^0.20.5, qrcode ^1.5.4, @types/qrcode ^1.5.5,
jsqr ^1.4.0, @fontsource-variable/inter ^5.3.2, @fontsource-variable/jetbrains-mono ^5.3.1, @fontsource/be-vietnam-pro ^5.3.1, tailwindcss ^3.4.10, postcss ^8.4.47, autoprefixer ^10.4.20.
Backend: fastapi, uvicorn[standard], sqlalchemy[asyncio] (kèm greenlet — bắt buộc cho async), aiosqlite, asyncpg, psycopg2-binary, pydantic, google-genai, python-dotenv — ghim đúng phiên bản trong `server/requirements.txt` (Python 3.12).

## 3. Quy ước code

- 100% chuỗi giao diện tiếng Việt; danh pháp IUPAC theo SGK 2018 (sulfuric acid, copper(II) sulfate, potassium permanganate, sodium thiosulfate, hydrogen peroxide).
- Cấm `any`, cấm `// TODO`, cấm hàm rỗng, cấm nút chết.
- Mỗi file khoa học / engine / plugin có comment tiếng Việt: đầu vào, đầu ra, ý nghĩa vật lí/hóa học/sinh học.
- Font đóng gói cục bộ (không CDN), `src/styles/fonts.css`: Inter (nội dung), Be Vietnam Pro 600/700 (tiêu đề), JetBrains Mono (số liệu); chỉ bộ chữ Latin + tiếng Việt, PWA precache `woff2`. Màu/giao diện chung ở `src/styles/theme.css` (sáng mặc định). PIN mặc định `2026` (lưu dạng SHA-256).
- Cổng kiểm thử bắt buộc:
  - `cd client && npm install && npx tsc --noEmit && npm run test && npm run build`
  - E2E riêng worktree: đặt `E2E_PORT` (mặc định 4175); giới hạn Vitest phải đặt cả `--maxWorkers` và `--minWorkers`.
  - `cd server && pip install -r requirements-dev.txt && python -m pytest` (dùng SQLite tạm, không đụng `local_lab.db`)
  - `python -m py_compile server/app/main.py server/app/database.py server/app/models.py server/app/schemas.py server/app/integrity.py server/app/api/auth.py server/app/api/assignments.py server/app/api/submissions.py server/app/api/tutor.py server/app/ratelimit.py`

## 4. Ghi chú kĩ thuật đã kiểm chứng

- **Cổng cố định: Frontend 5175, Backend 8001** (5173/8000 dành cho dự án khác). Vite `strictPort`, proxy `/api` → 8001; app tự dò API `<hostname>:8001`. Bản USB chạy ở 8080: bài lưu gắn với địa chỉ này, nên khi cổng bận trình khởi động hỏi trước rồi mới đổi cổng.

- Engine dev: `window.__khtnEngine` (chỉ khi `import.meta.env.DEV`) để kiểm tra cảnh 3D từ DevTools.
- Trình duyệt nhúng của Claude desktop chặn Service Worker → kiểm tra PWA/offline bằng Chrome/Edge thật.
- `useEffect` phải có thân `{ }`: Chrome mới cho `scrollIntoView` trả Promise, trả ra làm cleanup sẽ sập trang.
- Thử trong trình duyệt bằng `import('/src/store/...')` sau khi sửa file có thể lấy bản store khác (HMR `?t=`) → khởi động lại dev server trước.
- Heredoc dài trong Bash tool có thể lỗi phân tích cú pháp → dùng Write tool để tạo file.

## 5. Checklist tiến độ

### Pha 0 — Nền tảng
- [x] CLAUDE.md
- [x] client: package.json, tsconfig, vite.config (PWA), tailwind, postcss, index.html, vercel.json, .prettierrc, .env.example
- [x] config/appConfig.ts, types/lab.ts
- [x] audio/soundEngine.ts, utils/* (haptics, cryptoPin, randomizer, qrSyncCodec, bugSnapshot, debounceGuard)
- [x] offline/db.ts, offline/RemoteSyncManager.ts, store/useLabStore.ts

### Pha 1 — Mô phỏng
- [x] engines/physics (physicsSolver, physicsSceneBuilder)
- [x] engines/chemistry (chemistrySolver, chemistrySceneBuilder)
- [x] engines/biology (biologySolver, microscopeShader, biologySceneBuilder)
- [x] engines/formulaEvaluator, gradingEngine, solverRegistry, statistics (solver 12 bài)
- [x] engines/sceneFactory, sceneKit
- [x] engines/__tests__ (Vitest)

### Pha 2 — Dữ liệu
- [x] plugins: 4 Vật lí, 4 Hóa học, 4 Sinh học + pluginRegistry
- [x] data: offlineTutorKB, misconceptionKB, khktBenchmarkSeed, userGuidesData

### Pha 3 — Lõi 3D & Giao diện
- [x] core: SceneErrorBoundary, WebGLCheckGuard, ThreeEngineCore, LabCanvasHost
- [x] components (21 file) + App.tsx + main.tsx

### Pha 4 — Backend
- [x] server: requirements, render.yaml, .env.example, app/main, database, models, schemas, api/*

### Pha 5 — Tài liệu & Đóng gói
- [x] README, CONTRIBUTING, .github/PULL_REQUEST_TEMPLATE.md, docs/* (5 file), .gitignore
- [x] start.bat/.sh, build-offline-usb.bat/.sh (+ usb-kit)

### Pha 7 — Nâng cấp học liệu (23 bài)
- [x] practicalSolver, conceptSolver (Hóa, Sinh), redox; cảnh 3D mới; 11 bài thêm + 4 bài nâng cấp
- [x] SimControls, góc nhìn theo bước, nguyên tắc, thẻ làm tiếp, DataChart, WorksheetModal

### Pha 6 — Kiểm thử
- [x] tsc --noEmit, vitest, vite build, py_compile — exit code 0
