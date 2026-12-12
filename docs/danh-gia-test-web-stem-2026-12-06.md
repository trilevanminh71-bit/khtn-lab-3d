# Đánh giá & kế hoạch nâng cấp theo báo cáo "Test Web STEM" (06/12/2026)

Nguồn: `20261206_Test Web STEM.xlsx`, sheet **KHTN-Lab 3D** (10 mục). Sheet SIGNBRIDGE thuộc dự án khác, không xét ở đây.
Đối chiếu với mã nguồn tại commit `ff6cb4d` (12/12/2026). Trạng thái: ✅ đã có · 🟡 có một phần · ❌ chưa có · 🐞 lỗi xác nhận.

| # | Mục (ưu tiên) | Trạng thái hiện tại | Nguyên nhân / nhận xét | Nâng cấp đề xuất | Công sức |
|---|---|---|---|---|---|
| 2 | AI Socratic dự phòng sai công thức Bài 6 (**Cao**) | 🐞 Tái hiện được trong mã | `offlineTutorReply` cộng **+3 mỗi từ khóa** nhưng chỉ **+2 khi đúng bài**; mục rơi tự do có từ khóa **`'g'` một chữ cái** → câu "Công thức nào cần dùng?" chứa chữ *g* nên mục `fall-1` (g = 2s/t²) thắng mục Bài 6 (v = s/t). | Ưu tiên tuyệt đối mục đúng `pluginId`; so khớp từ khóa theo **nguyên từ**, bỏ từ khóa ≤ 1 ký tự; test tự động: mỗi bài trong 23 bài, 3 câu gợi ý mặc định phải trả về gợi ý của chính bài đó. | Nhỏ |
| 3 | Cảnh báo shader `f_specimen` Bài 9 (**Cao**) | 🐞 Xác nhận | Hàm GLSL `specimen()` có nhiều nhánh `if … return` → trình dịch HLSL (ANGLE/D3D) báo biến trả về có thể chưa khởi tạo. | Viết lại `specimen()` dùng **một biến kết quả khởi tạo sẵn** (`vec3 res = bg;`) và một `return` duy nhất; kiểm tra console sạch trên Chrome Windows. (WebGLCheckGuard và tự hạ chất lượng theo FPS **đã có**.) | Nhỏ |
| 9 | Responsive Mobile/Tablet (**Cao**) | 🟡 | Hộp "Kéo để chỉnh" chỉ đóng sẵn khi **lúc tải trang** rộng < 900 px, không theo dõi khi xoay/đổi cỡ màn hình; toast nằm đè bảng; nhãn buret sát mép trên trên tablet. | Theo dõi `resize`/`matchMedia` để tự thu gọn thành nút "Chỉnh thông số" khi < 640 px; chuyển toast xuống góc dưới trên mobile, tự ẩn nhanh hơn; thêm khoảng đệm khung camera trên khi màn hình dọc. | Nhỏ–Vừa |
| 1 | Onboarding / mật độ nút header (TB) | 🟡 | Đã có Sảnh đăng nhập + 3 thẻ chế độ có icon và mô tả; tour có "Bỏ qua" (lưu vĩnh viễn). Header đã có thêm thẻ tên + "Ra sảnh" nên **càng chật** trên laptop 13–14". | Gom Sáng/Tối, Trợ giúp, Ra sảnh vào menu khi < 1280 px; thêm ô "Không hiển thị lại" rõ ràng trong tour; mô tả chế độ 2 dòng (mục đích + có chấm điểm hay không). | Nhỏ |
| 4 | Bố cục 3D & thanh trượt (TB) | ❌ | Chưa có nút thu gọn bảng phải, chưa có khóa góc nhìn (chỉ khóa tạm khi kéo dụng cụ ở Thí nghiệm tự do). Đơn vị đã hiển thị cạnh giá trị. | Nút **thu gọn/mở bảng điều khiển**; nút **"Khóa góc nhìn 3D"**; tự khóa xoay camera khi con trỏ đang trên hộp thanh trượt. | Vừa |
| 5 | Cổng PPE khó nhận ra (TB) | 🟡 | Nút bị khóa có dòng cảnh báo, nhưng không chỉ tới thanh PPE, không có tiến độ. | Bấm nút bị khóa → thanh PPE nhấp nháy + cuộn tới; hiện "Bảo hộ 1/3"; hiện kính/găng trên bàn 3D khi đã đeo. | Nhỏ |
| 6 | Chống làm nhanh & phiếu A4 (TB) | 🟡 | "Đo lặp ×3/×5" luôn bật; phiếu A4 chỉ ghi điểm trắc nghiệm (vd 3/3), không ghi câu sai và lí do. | Cài đặt GV **"Bắt buộc tự đo từng lần"** (ẩn Đo lặp, phải đổi ít nhất 1 thông số giữa các lần); phiếu A4 thêm mục **câu trắc nghiệm sai + giải thích**. | Vừa |
| 8 | Bảo mật Cổng giáo viên (TB) | 🟡 ⚠ | Hộp nhập PIN đang **ghi công khai "mã mặc định là 2026"** → học sinh đọc được. Sai 5 lần khóa 30 s đã có. | Bỏ dòng tiết lộ PIN khỏi hộp nhập; khi đăng nhập bằng PIN mặc định → **bắt buộc/nhắc mạnh đổi PIN**; tooltip hướng dẫn trong tab CMS. *(Đụng tới Cổng giáo viên — cần bạn đồng ý vì trước đây yêu cầu giữ nguyên.)* | Nhỏ |
| 10 | Đồng bộ icon, bỏ emoji (TB) | ❌ | 47 emoji trong 18 tệp giao diện (LabHUD 11, AiTutorDrawer 5, TeacherPortal 5…), trộn với icon Lucide. | Thay toàn bộ bằng Lucide (16/20 px, `aria-hidden`), quy ước màu: xanh lá = xong, cam = an toàn/PPE, xanh dương = hướng dẫn. | Vừa |
| 7 | Thí nghiệm tự do – tương tác chéo (Mở rộng) | 🟡 | **Đã có** tự lắp ghép (cốc lên kiềng đèn cồn → đun nóng, bình dưới buret, lam kính lên kính hiển vi…) nhưng người thử chưa phát hiện ra → thiếu gợi ý. Chưa có rót A → B, trộn chất tự do ra phản ứng, chia sẻ kịch bản bằng QR. | Gợi ý "Thả vào đây để lắp" khi kéo gần; thao tác **rót từ cốc này sang cốc khác**; bảng phản ứng khi trộn (đổi màu/kết tủa/sủi bọt); lưu & chia sẻ kịch bản bằng mã QR. | Lớn |

## Thứ tự thực hiện đề xuất

1. **Đợt 1 – sửa lỗi trước khi chấm STEM** (nhỏ, rủi ro thấp): #2, #3, #9, #5.
2. **Đợt 2 – chất lượng giao diện**: #10, #1, #4.
3. **Đợt 3 – sư phạm & bảo mật**: #6, #8 (cần xác nhận phần Cổng giáo viên).
4. **Đợt 4 – mở rộng**: #7.

Ràng buộc giữ nguyên: 23 bài, tự lưu, mã PIN mặc định, Chế độ KHKT.

## Đã thực hiện (12/12/2026) — Đợt 1–3

- **#2** Trợ lý dự phòng chỉ chọn gợi ý của đúng bài, so khớp nguyên từ; test tự động 23 bài × 3 câu gợi ý nhanh.
- **#3** Shader kính hiển vi tách thành 5 hàm tiêu bản, `specimen()` có một biến kết quả và một `return` (console sạch ở bài kính hiển vi).
- **#9** Hộp thanh trượt tự thu gọn khi màn hình < 640 px (theo dõi cả khi xoay/đổi cỡ); toast tự ẩn nhanh hơn trên điện thoại; màn hình dọc nới góc nhìn để nhãn trên đỉnh dụng cụ không bị cắt.
- **#5** Hiện "Bảo hộ x/y"; bấm nút đang khóa → thanh PPE nhấp nháy + thông báo còn thiếu gì.
- **#10** Bỏ toàn bộ emoji trong giao diện, thay bằng icon Lucide (`aria-hidden`/`aria-label`).
- **#1** Sáng/Tối và Trợ giúp gom vào Menu khi màn hình < 1280 px; tour có ô "Không hiển thị lại".
- **#4** Nút thu gọn/mở bảng điều khiển; nút khóa góc nhìn 3D (vẫn chạm/kéo dụng cụ được).
- **#6** Cổng giáo viên › Quản lý: "Bắt buộc tự đo từng lần" (ẩn Đo lặp ×3/×5); phiếu A4 in các câu trắc nghiệm sau thí nghiệm làm sai + đáp án đúng + giải thích.
- **#8** Hộp nhập PIN không còn ghi lộ mã mặc định; Cổng giáo viên hiện cảnh báo + nút "Đổi mã PIN ngay" khi máy còn dùng PIN mặc định (mã mặc định vẫn giữ nguyên); thêm chú thích cho các nút CMS.

## Đã thực hiện (12/12/2026) — Đợt 4 (#7 Thí nghiệm tự do)

- **Gợi ý lắp ghép:** đang kéo dụng cụ lại gần chỗ lắp thật → vòng xanh nhấp nháy + nhãn "Thả để lắp …" ngay trong cảnh 3D.
- **Rót A → B:** cốc thủy tinh nhận hóa chất từ chai **đang mở nắp** (+10 mL mỗi lần) và rót 50 mL sang cốc khác; tràn thì đổ ra bàn.
- **Phản ứng khi trộn** (`engines/sandboxMixing.ts`): KMnO₄ + H₂O₂ có acid → mất màu, sủi O₂; thiếu acid → kết tủa nâu đen MnO₂; KMnO₄ + cồn mất màu chậm theo thời gian; hồ tinh bột (chai mới) + iodine → xanh tím, nhạt khi đun nóng. Màu nước trong cốc 3D đổi theo hỗn hợp; có **Sổ phản ứng** kèm phương trình.
- **An toàn:** nhắc rót acid vào nước (không ngược lại); cảnh báo nguy hiểm khi đun cốc có cồn trên lửa trần.
- **Lưu & chia sẻ kịch bản:** lưu cách bày bàn trên máy (tối đa 12), chia sẻ bằng mã QR / đường link `#sb=…` (quét bằng camera điện thoại hoặc "Thu bài QR" là mở đúng bàn); mã được kiểm tra chặt, chỉ nhận dụng cụ có trong tủ.
