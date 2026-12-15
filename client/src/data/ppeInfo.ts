/**
 * data/ppeInfo.ts — Kiến thức chung về ĐỒ BẢO HỘ (PPE) trong phòng thí nghiệm (JSON thuần, không chứa hàm).
 * Đầu vào: mã mục bảo hộ (goggles | gloves | labelCheck). Đầu ra: tên, tóm tắt một dòng, chức năng,
 * danh sách nguy cơ được bảo vệ, cách dùng đúng và điều ứng dụng làm khi chưa đeo.
 * Ý nghĩa an toàn: học sinh hiểu VÌ SAO phải đeo, không chỉ bấm cho đủ; lí do riêng của từng bài nằm ở
 * plugin.ppeNotes (xem components/PpeInfoButton.tsx). Chuỗi dùng chung với Thí nghiệm tự do (SandboxPanel).
 */
import type { PpeItem } from '../types/lab';

export interface PpeInfo {
  /** Tên đầy đủ */
  name: string;
  /** Mô tả một dòng (thẻ trong tủ bảo hộ, danh sách dụng cụ) */
  short: string;
  /** Chức năng */
  function: string;
  /** Bảo vệ khỏi những nguy cơ nào */
  protectsFrom: string[];
  /** Cách dùng đúng */
  howTo: string[];
  /** Điều xảy ra trong ứng dụng */
  inApp: string;
}

export const PPE_INFO: Record<PpeItem, PpeInfo> = {
  goggles: {
    name: 'Kính bảo hộ',
    short: 'Bảo vệ mắt khi đun nóng, dùng acid, chất oxi hóa.',
    function: 'Tấm chắn trong suốt ôm kín quanh mắt, ngăn chất lỏng, hơi và mảnh vỡ bay vào mắt. Mắt rất mỏng manh và tổn thương ở mắt thường khó hồi phục.',
    protectsFrom: ['Giọt acid, kiềm, chất oxi hóa bắn khi rót, pha loãng, đun nóng', 'Mảnh thủy tinh văng khi dụng cụ vỡ', 'Hơi hóa chất và giọt chất lỏng nóng sôi bắn ra'],
    howTo: ['Đeo trước khi lấy hóa chất hoặc dụng cụ thủy tinh, tháo sau khi dọn xong', 'Dây đeo vừa khít, kính ôm kín mặt, không đẩy lên trán', 'Em đeo kính cận vẫn đeo kính bảo hộ bên ngoài', 'Nếu bị bắn vào mắt: rửa nước sạch liên tục ít nhất 15 phút và báo ngay cho thầy cô'],
    inApp: 'Thao tác đo bị khóa cho tới khi em đeo kính, để tập thói quen an toàn trước khi làm thật. Nếu bỏ qua bước bảo hộ, phiếu báo cáo sẽ trừ điểm an toàn.'
  },
  gloves: {
    name: 'Găng tay',
    short: 'Tránh hóa chất, thuốc nhuộm, vi sinh vật dính tay.',
    function: 'Lớp chắn giữa da tay và hóa chất, thuốc nhuộm hoặc mẫu sinh học, giúp da không tiếp xúc trực tiếp với vật liệu có thể gây hại.',
    protectsFrom: ['Acid, kiềm, chất oxi hóa gây bỏng, kích ứng da', 'Thuốc nhuộm, dung dịch làm đổi màu da', 'Vi sinh vật và mẫu sinh học dính tay rồi vào miệng, mắt'],
    howTo: ['Đeo khi chạm vào hóa chất hoặc mẫu vật, thay găng nếu bị rách hoặc dính hóa chất nhiều', 'Không dùng tay đang đeo găng chạm vào mặt, điện thoại, sách vở', 'Tháo găng đúng cách (lộn mặt trong ra ngoài), bỏ vào thùng rác rồi rửa tay bằng xà phòng'],
    inApp: 'Thao tác đo ở bước có hóa chất bị khóa cho tới khi em đeo găng. Em có thể bấm lại nút để tháo khi dọn xong.'
  },
  labelCheck: {
    name: 'Đọc nhãn hóa chất',
    short: 'Đọc tên, nồng độ, kí hiệu nguy hiểm trước khi dùng.',
    function: 'Nhãn cho biết đúng tên hóa chất, nồng độ và cảnh báo nguy hiểm. Đọc nhãn là cách duy nhất để biết chai nào được lấy, cần bảo hộ gì và xử lí ra sao nếu có sự cố.',
    protectsFrom: ['Lấy nhầm hóa chất hoặc nhầm nồng độ làm hỏng thí nghiệm', 'Trộn nhầm hai chất phản ứng mạnh với nhau', 'Không biết kí hiệu nguy hiểm: ăn mòn, dễ cháy, oxi hóa, độc hại'],
    howTo: ['Thói quen "Đọc nhãn – Lấy – Đọc lại": đọc nhãn trước khi lấy, lấy xong đọc lại nhãn để chắc chắn đúng chai', 'Chú ý kí hiệu nguy hiểm, nồng độ và tên theo danh pháp IUPAC', 'Nhãn mờ hoặc không có nhãn thì không dùng, báo thầy cô'],
    inApp: 'Bấm "Đọc nhãn" để mở bảng nhãn hóa chất của bài, đọc rồi xác nhận "Tôi đã đọc kĩ nhãn". Chưa xác nhận thì thao tác đo ở bước có hóa chất vẫn bị khóa.'
  }
};
