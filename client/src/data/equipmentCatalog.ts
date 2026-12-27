/**
 * data/equipmentCatalog.ts — TỦ DỤNG CỤ cho chế độ "Tự do thí nghiệm" (JSON thuần, không chứa hàm).
 * Mỗi dụng cụ: tên tiếng Việt, môn, bài liên quan (để lọc "theo bài"), mô tả ngắn, bảo hộ cần có (PPE),
 * dụng cụ nên dùng cùng và dụng cụ KHÔNG nên đặt cạnh (kèm lí do an toàn).
 * Danh pháp hóa chất theo IUPAC/SGK 2018: potassium permanganate, sulfuric acid, hydrogen peroxide.
 * Chế độ tự do chỉ để khám phá: không tạo số liệu đo, không ảnh hưởng bài nộp chính thức.
 */
import type { PpeItem, SubjectId } from '../types/lab';

export interface EquipmentDef {
  id: string;
  name: string;
  subjects: SubjectId[];
  /** Mã bài dùng dụng cụ này (lọc "Dụng cụ của bài đang học") */
  lessons: string[];
  description: string;
  /** Bảo hộ nên có khi dùng */
  ppe: PpeItem[];
  /** Gợi ý dụng cụ dùng kèm */
  pairsWith: string[];
  /** Không nên đặt cạnh nhau (an toàn) */
  conflicts: Array<{ id: string; reason: string }>;
  /** Mô tả điều xảy ra khi chạm vào dụng cụ trong cảnh 3D */
  action: string;
  /** 'safety' = thiết bị an toàn (xếp ở ngăn Bảo hộ & an toàn) */
  category?: 'safety';
}

/** Số chỗ trên bàn thí nghiệm tự do */
export const SANDBOX_SLOTS = 12;

export const EQUIPMENT: EquipmentDef[] = [
  // ----------------------------- Vật lí -----------------------------
  { id: 'mang-nghieng', name: 'Máng nghiêng có thước', subjects: ['physics'], lessons: ['vl10-toc-do-cong-quang-dien'], description: 'Máng nhôm dài, có thước chia mm để bi lăn và đo quãng đường.', ppe: [], pairsWith: ['bi-thep', 'cong-quang-dien'], conflicts: [], action: 'Viên bi lăn xuống máng.' },
  { id: 'bi-thep', name: 'Viên bi thép', subjects: ['physics'], lessons: ['vl10-toc-do-cong-quang-dien', 'vl10-gia-toc-roi-tu-do'], description: 'Bi thép đường kính khoảng 2 cm, dùng chắn tia cổng quang điện.', ppe: [], pairsWith: ['mang-nghieng'], conflicts: [], action: 'Bi lăn một đoạn rồi dừng.' },
  { id: 'cong-quang-dien', name: 'Cổng quang điện', subjects: ['physics'], lessons: ['vl10-toc-do-cong-quang-dien', 'vl10-gia-toc-roi-tu-do', 'vl10-dong-luong-va-cham'], description: 'Phát tia hồng ngoại; khi vật chắn tia, đèn đỏ sáng và đồng hồ bắt đầu/dừng đếm.', ppe: [], pairsWith: ['dong-ho-so'], conflicts: [], action: 'Đèn tín hiệu chớp đỏ như khi bị chắn tia.' },
  { id: 'dong-ho-so', name: 'Đồng hồ đo thời gian hiện số', subjects: ['physics'], lessons: ['vl10-toc-do-cong-quang-dien', 'vl10-gia-toc-roi-tu-do', 'vl10-dong-luong-va-cham'], description: 'Đo thời gian chính xác tới 0,001 s, nối với cổng quang điện.', ppe: [], pairsWith: ['cong-quang-dien'], conflicts: [], action: 'Đồng hồ bắt đầu đếm; chạm lần nữa để dừng.' },
  { id: 'luc-ke', name: 'Lực kế lò xo', subjects: ['physics'], lessons: ['vl10-tong-hop-luc', 'vl10-dinh-luat-2-newton', 'vl10-luc-can-luc-nang'], description: 'Đo lực theo độ giãn lò xo, GHĐ 5 N hoặc 10 N tùy loại.', ppe: [], pairsWith: ['qua-nang'], conflicts: [], action: 'Lò xo giãn ra rồi co lại.' },
  { id: 'qua-nang', name: 'Bộ quả nặng 50 g', subjects: ['physics'], lessons: ['vl10-tong-hop-luc', 'vl10-dinh-luat-2-newton'], description: 'Các quả nặng móc được, mỗi quả 50 g (trọng lượng ≈ 0,5 N).', ppe: [], pairsWith: ['luc-ke'], conflicts: [], action: 'Quả nặng lắc nhẹ.' },
  { id: 'pin-von-ke', name: 'Pin và vôn kế', subjects: ['physics'], lessons: ['vl10-suat-dien-dong-pin'], description: 'Pin điện hóa nối vôn kế để đo hiệu điện thế giữa hai cực.', ppe: [], pairsWith: [], conflicts: [{ id: 'chai-h2so4', reason: 'Để thiết bị điện xa dung dịch acid để tránh đổ, chập điện.' }], action: 'Kim vôn kế lệch sang phải.' },
  // ----------------------------- Hóa học -----------------------------
  { id: 'coc-thuy-tinh', name: 'Cốc thủy tinh 250 mL', subjects: ['chemistry', 'biology'], lessons: ['hh10-toc-do-thiosulfate', 'hh10-enthalpy-zn-cuso4', 'hh10-cac-yeu-to-toc-do'], description: 'Cốc có vạch chia, dùng pha và trộn dung dịch: rót hóa chất từ chai đang mở hoặc rót sang cốc khác để xem phản ứng.', ppe: [], pairsWith: ['nhiet-ke', 'chai-kmno4', 'chai-h2o2'], conflicts: [], action: 'Dung dịch sủi bọt nhẹ.' },
  { id: 'binh-non', name: 'Bình tam giác (bình nón)', subjects: ['chemistry'], lessons: ['hh10-chuan-do-permanganate', 'hh10-xuc-tac-hydrogen-peroxide'], description: 'Miệng hẹp, lắc tròn không bị bắn — dùng khi chuẩn độ.', ppe: [], pairsWith: ['buret'], conflicts: [], action: 'Bình được lắc tròn.' },
  { id: 'buret', name: 'Burette trên giá', subjects: ['chemistry'], lessons: ['hh10-chuan-do-permanganate'], description: 'Ống chia vạch 25 mL có khóa, nhỏ từng giọt khi chuẩn độ; chất lỏng không màu đọc ngang đáy mặt khum, KMnO₄ sẫm màu đọc ngang mép trên.', ppe: ['goggles'], pairsWith: ['binh-non', 'chai-kmno4'], conflicts: [], action: 'Một giọt rơi xuống từ khóa burette.' },
  { id: 'ong-nghiem', name: 'Giá ống nghiệm', subjects: ['chemistry', 'biology'], lessons: ['hh10-nhom-halogen', 'sh10-enzyme-amylase', 'sh10-enzyme-protease-amylase'], description: 'Giá gỗ với 4 ống nghiệm để làm phản ứng nhỏ.', ppe: [], pairsWith: ['ong-nho-giot'], conflicts: [], action: 'Các ống nghiệm rung nhẹ.' },
  { id: 'den-con', name: 'Đèn cồn', subjects: ['chemistry', 'biology'], lessons: ['hh10-toc-do-thiosulfate'], description: 'Đun nóng nhẹ. Đậy nắp để tắt, không thổi.', ppe: ['goggles'], pairsWith: ['coc-thuy-tinh'], conflicts: [{ id: 'chai-ethanol', reason: 'Không đặt chai cồn cạnh ngọn lửa — hơi cồn dễ bắt cháy.' }, { id: 'chai-h2o2', reason: 'Hydrogen peroxide phân hủy nhanh khi nóng — để xa nguồn nhiệt.' }], action: 'Bật/tắt ngọn lửa.' },
  { id: 'nhiet-ke', name: 'Nhiệt kế', subjects: ['chemistry', 'biology'], lessons: ['hh10-enthalpy-zn-cuso4', 'hh10-toc-do-thiosulfate', 'sh10-enzyme-amylase'], description: 'Nhiệt kế rượu 0–100 °C.', ppe: [], pairsWith: ['coc-thuy-tinh'], conflicts: [], action: 'Cột chất lỏng dâng lên.' },
  { id: 'chai-kmno4', name: 'Dung dịch potassium permanganate 0,02 M', subjects: ['chemistry'], lessons: ['hh10-chuan-do-permanganate'], description: 'Chất oxi hóa mạnh, màu tím; nhuộm màu da.', ppe: ['goggles', 'gloves', 'labelCheck'], pairsWith: ['buret'], conflicts: [{ id: 'chai-ethanol', reason: 'Chất oxi hóa mạnh để xa chất dễ cháy.' }], action: 'Xoay chai cho nhãn hướng ra ngoài.' },
  { id: 'chai-h2so4', name: 'Dung dịch sulfuric acid 1 M', subjects: ['chemistry'], lessons: ['hh10-chuan-do-permanganate'], description: 'Acid ăn mòn — luôn rót acid vào nước, không làm ngược lại.', ppe: ['goggles', 'gloves', 'labelCheck'], pairsWith: ['binh-non'], conflicts: [], action: 'Xoay chai cho nhãn hướng ra ngoài.' },
  { id: 'chai-h2o2', name: 'Dung dịch hydrogen peroxide 3%', subjects: ['chemistry'], lessons: ['hh10-xuc-tac-hydrogen-peroxide'], description: 'Tự phân hủy chậm tạo O₂; nhanh hơn khi có xúc tác MnO₂.', ppe: ['goggles', 'gloves'], pairsWith: ['binh-non'], conflicts: [], action: 'Vài bọt khí nhỏ nổi lên.' },
  { id: 'chai-ethanol', name: 'Cồn 96°', subjects: ['chemistry', 'biology'], lessons: [], description: 'Chất dễ cháy, dùng làm nhiên liệu đèn cồn và sát khuẩn.', ppe: ['labelCheck'], pairsWith: [], conflicts: [{ id: 'den-con', reason: 'Không đặt chai cồn cạnh ngọn lửa — hơi cồn dễ bắt cháy.' }, { id: 'chai-kmno4', reason: 'Chất dễ cháy để xa chất oxi hóa mạnh.' }], action: 'Xoay chai cho nhãn hướng ra ngoài.' },
  // ----------------------------- Sinh học -----------------------------
  { id: 'kinh-hien-vi', name: 'Kính hiển vi quang học', subjects: ['biology'], lessons: ['sh10-quan-sat-te-bao', 'sh10-co-nguyen-sinh', 'sh10-chi-so-nguyen-phan', 'sh10-te-bao-nhan-so'], description: 'Phóng đại 40–1000 lần; độ phóng đại = vật kính × thị kính.', ppe: [], pairsWith: ['lam-kinh'], conflicts: [], action: 'Bật/tắt đèn chiếu sáng.' },
  { id: 'lam-kinh', name: 'Lam kính và lamen', subjects: ['biology'], lessons: ['sh10-quan-sat-te-bao', 'sh10-co-nguyen-sinh', 'sh10-chi-so-nguyen-phan'], description: 'Đặt mẫu vật mỏng, đậy lamen nghiêng 45° để tránh bọt khí.', ppe: ['gloves'], pairsWith: ['kinh-hien-vi', 'ong-nho-giot'], conflicts: [], action: 'Lamen hạ xuống mẫu vật.' },
  { id: 'dia-petri', name: 'Đĩa petri có môi trường', subjects: ['biology'], lessons: ['sh10-sinh-truong-vi-sinh-vat'], description: 'Nuôi cấy vi sinh vật; đậy nắp, không mở gần mặt.', ppe: ['gloves'], pairsWith: [], conflicts: [{ id: 'den-con', reason: 'Đĩa nhựa để xa ngọn lửa.' }], action: 'Khuẩn lạc lớn dần.' },
  { id: 'ong-nho-giot', name: 'Ống nhỏ giọt', subjects: ['biology', 'chemistry'], lessons: ['sh10-enzyme-amylase', 'hh10-nhom-halogen'], description: 'Lấy và nhỏ từng giọt dung dịch.', ppe: [], pairsWith: ['ong-nghiem'], conflicts: [], action: 'Một giọt được nhỏ ra.' },
  { id: 'chai-tinh-bot', name: 'Hồ tinh bột 1%', subjects: ['biology', 'chemistry'], lessons: ['sh10-enzyme-amylase', 'sh10-enzyme-protease-amylase'], description: 'Dung dịch tinh bột loãng; nhỏ iodine vào sẽ chuyển xanh tím.', ppe: [], pairsWith: ['chai-iodine', 'coc-thuy-tinh'], conflicts: [], action: 'Xoay chai cho nhãn hướng ra ngoài.' },
  { id: 'chai-iodine', name: 'Dung dịch iodine', subjects: ['biology', 'chemistry'], lessons: ['sh10-enzyme-amylase', 'sh10-enzyme-protease-amylase'], description: 'Thuốc thử tinh bột: tinh bột + iodine → xanh tím; sodium thiosulfate làm mất màu iodine.', ppe: ['gloves', 'labelCheck'], pairsWith: ['ong-nghiem'], conflicts: [], action: 'Xoay chai cho nhãn hướng ra ngoài.' },
  // ------------------- Hóa chất bổ sung (phòng thí nghiệm đầy đủ) -------------------
  { id: 'chai-naoh', name: 'Dung dịch sodium hydroxide 0,1 M', subjects: ['chemistry'], lessons: [], description: 'Base mạnh, ăn mòn da và mắt; dùng trung hòa acid, nhận biết bằng phenolphthalein.', ppe: ['goggles', 'gloves', 'labelCheck'], pairsWith: ['chai-phenol', 'coc-thuy-tinh'], conflicts: [], action: 'Xoay chai cho nhãn hướng ra ngoài.' },
  { id: 'chai-hcl', name: 'Dung dịch hydrochloric acid 0,1 M', subjects: ['chemistry'], lessons: ['hh10-nhom-halogen'], description: 'Acid mạnh, bay hơi mùi xốc — mở trong tủ hút; trung hòa bằng NaOH. Không dùng để acid hóa KMnO₄ (có thể sinh khí Cl₂ độc).', ppe: ['goggles', 'gloves', 'labelCheck'], pairsWith: ['chai-naoh', 'may-do-ph'], conflicts: [], action: 'Xoay chai cho nhãn hướng ra ngoài.' },
  { id: 'chai-phenol', name: 'Chỉ thị phenolphthalein', subjects: ['chemistry'], lessons: [], description: 'Không màu trong acid và trung tính, chuyển hồng khi pH > 8,3.', ppe: ['labelCheck'], pairsWith: ['chai-naoh'], conflicts: [], action: 'Xoay chai cho nhãn hướng ra ngoài.' },
  { id: 'chai-nacl', name: 'Dung dịch sodium chloride 0,1 M', subjects: ['chemistry', 'biology'], lessons: ['hh10-nhom-halogen', 'sh10-co-nguyen-sinh'], description: 'Muối ăn tan trong nước; ion Cl⁻ cho kết tủa trắng với AgNO₃.', ppe: [], pairsWith: ['chai-agno3'], conflicts: [], action: 'Xoay chai cho nhãn hướng ra ngoài.' },
  { id: 'chai-agno3', name: 'Dung dịch silver nitrate 0,1 M', subjects: ['chemistry'], lessons: ['hh10-nhom-halogen'], description: 'Thuốc thử ion halide; dính da để lại vết đen — đeo găng, đựng chai tối màu.', ppe: ['goggles', 'gloves', 'labelCheck'], pairsWith: ['chai-nacl', 'pheu-loc'], conflicts: [], action: 'Xoay chai cho nhãn hướng ra ngoài.' },
  // ------------------- Dụng cụ đo & thao tác Hóa học -------------------
  { id: 'ong-dong', name: 'Ống đong 100 mL', subjects: ['chemistry', 'biology'], lessons: ['hh10-toc-do-thiosulfate', 'hh10-xuc-tac-hydrogen-peroxide'], description: 'Đong thể tích chất lỏng; đặt trên mặt phẳng, mắt ngang đáy mặt khum.', ppe: [], pairsWith: ['coc-thuy-tinh', 'can-dien-tu'], conflicts: [], action: 'Chất lỏng trong ống sóng sánh.' },
  { id: 'binh-dinh-muc', name: 'Bình định mức 100 mL', subjects: ['chemistry'], lessons: ['hh10-chuan-do-permanganate'], description: 'Pha dung dịch có thể tích chính xác: thêm nước tới gần vạch rồi nhỏ giọt tới đúng vạch.', ppe: [], pairsWith: ['binh-tia'], conflicts: [], action: 'Bình được lắc đều.' },
  { id: 'can-dien-tu', name: 'Cân điện tử 0,01 g', subjects: ['chemistry', 'biology', 'physics'], lessons: ['vl10-dinh-luat-2-newton'], description: 'Đặt cốc/ống đong/chén sứ lên đĩa cân; bấm "Trừ bì" để chỉ cân phần bên trong.', ppe: [], pairsWith: ['coc-thuy-tinh', 'chen-su'], conflicts: [], action: 'Số chỉ dao động rồi ổn định.' },
  { id: 'bep-khuay-tu', name: 'Bếp điện có khuấy từ', subjects: ['chemistry', 'biology'], lessons: ['hh10-enthalpy-zn-cuso4', 'sh10-enzyme-amylase'], description: 'Đun nóng không dùng lửa trần, có con khuấy từ quay đều trong cốc. Mặt bếp rất nóng.', ppe: ['goggles'], pairsWith: ['coc-thuy-tinh', 'cam-bien-nhiet'], conflicts: [{ id: 'chai-ethanol', reason: 'Mặt bếp nóng có thể làm hơi cồn bắt cháy — để chai cồn xa bếp.' }], action: 'Đèn báo nhiệt sáng.' },
  { id: 'may-do-ph', name: 'Máy đo pH điện tử', subjects: ['chemistry', 'biology'], lessons: [], description: 'Nhúng điện cực vào dung dịch, đọc pH tới 0,01. Hiệu chuẩn trước khi đo, tráng nước cất sau mỗi lần.', ppe: [], pairsWith: ['coc-thuy-tinh', 'binh-tia'], conflicts: [], action: 'Màn hình sáng.' },
  { id: 'dua-thuy-tinh', name: 'Đũa thủy tinh', subjects: ['chemistry', 'biology'], lessons: [], description: 'Khuấy cho chất tan đều, dẫn dòng khi rót/lọc. Không dùng để đập vụn chất rắn.', ppe: [], pairsWith: ['coc-thuy-tinh', 'pheu-loc'], conflicts: [], action: 'Đũa khuấy vài vòng.' },
  { id: 'pheu-loc', name: 'Phễu thủy tinh + giấy lọc', subjects: ['chemistry'], lessons: ['hh10-nhom-halogen'], description: 'Đặt phễu trên cốc hứng; rót dung dịch có kết tủa qua giấy lọc để tách chất rắn.', ppe: [], pairsWith: ['coc-thuy-tinh', 'dua-thuy-tinh'], conflicts: [], action: 'Giấy lọc thấm ướt.' },
  { id: 'gia-sat', name: 'Giá sắt + kẹp + vòng đỡ', subjects: ['chemistry', 'physics'], lessons: ['hh10-chuan-do-permanganate', 'vl10-tong-hop-luc'], description: 'Giữ chắc phễu, ống nghiệm, burette, nhiệt kế khi làm thí nghiệm; vặn chặt kẹp trước khi dùng.', ppe: [], pairsWith: ['pheu-loc'], conflicts: [], action: 'Vặn chặt kẹp.' },
  { id: 'binh-tia', name: 'Bình tia nước cất', subjects: ['chemistry', 'biology'], lessons: [], description: 'Bóp để xịt nước cất: tráng dụng cụ, điện cực pH, thêm nước tới vạch.', ppe: [], pairsWith: ['binh-dinh-muc', 'may-do-ph'], conflicts: [], action: 'Tia nước nhỏ bắn ra.' },
  { id: 'chen-su', name: 'Chén sứ (cô cạn)', subjects: ['chemistry'], lessons: [], description: 'Đun bay hơi dung dịch để thu chất rắn kết tinh. Đặt trên kiềng đèn cồn hoặc bếp điện, dùng kẹp khi cầm.', ppe: ['goggles'], pairsWith: ['den-con', 'kinh-lup'], conflicts: [], action: 'Chén được đặt vững.' },
  { id: 'tu-hut', name: 'Tủ hút khí độc', subjects: ['chemistry'], lessons: [], description: 'Có quạt hút hơi độc/hơi acid ra ngoài. Làm thí nghiệm sinh khí, đun acid hoặc cồn bên trong tủ (đặt trong vòng 0,6 m).', ppe: [], pairsWith: ['chai-hcl', 'bep-khuay-tu'], conflicts: [], action: 'Quạt hút chạy êm.' },
  // ------------------- Vật lí nâng cao -------------------
  { id: 'bang-mach-dien', name: 'Bảng mạch điện (nguồn DC, điện trở, ampe kế, vôn kế, đèn)', subjects: ['physics'], lessons: ['vl10-suat-dien-dong-pin'], description: 'Nguồn 0–12 V, chọn điện trở 10–100 Ω hoặc bóng đèn 6 V; đọc I, U và tính công suất.', ppe: [], pairsWith: [], conflicts: [{ id: 'chai-h2so4', reason: 'Thiết bị điện để xa dung dịch để tránh chập điện.' }], action: 'Kim đồng hồ lệch.' },
  { id: 'con-lac-don', name: 'Con lắc đơn trên giá', subjects: ['physics'], lessons: [], description: 'Quả nặng treo dây không giãn; đo thời gian 10 dao động để tìm chu kì T = 2π√(l/g).', ppe: [], pairsWith: ['dong-ho-so'], conflicts: [], action: 'Con lắc đung đưa.' },
  { id: 'thuoc-kep', name: 'Thước kẹp (độ chia 0,05 mm)', subjects: ['physics'], lessons: ['vl10-toc-do-cong-quang-dien'], description: 'Đo đường kính, bề dày vật nhỏ chính xác: đọc vạch thước chính + vạch du xích trùng nhau.', ppe: [], pairsWith: ['bi-thep'], conflicts: [], action: 'Hàm kẹp mở ra rồi khép lại.' },
  { id: 'bo-quang-hoc', name: 'Bộ quang học: đèn laser + khối bán trụ', subjects: ['physics'], lessons: [], description: 'Chiếu tia laser vào khối thủy tinh bán trụ (n = 1,5) để khảo sát khúc xạ và phản xạ toàn phần.', ppe: ['goggles'], pairsWith: [], conflicts: [], action: 'Tia laser đỏ bật lên.' },
  { id: 'cam-bien-nhiet', name: 'Cảm biến nhiệt độ + bộ ghi dữ liệu', subjects: ['physics', 'chemistry', 'biology'], lessons: ['hh10-enthalpy-zn-cuso4', 'sh10-enzyme-amylase'], description: 'Đầu dò nhúng vào dung dịch, ghi nhiệt độ liên tục, cho biết cao nhất / thấp nhất và tốc độ tăng nhiệt.', ppe: [], pairsWith: ['coc-thuy-tinh', 'bep-khuay-tu'], conflicts: [], action: 'Bộ ghi bắt đầu ghi.' },
  // ------------------- Sinh học nâng cao -------------------
  { id: 'be-on-nhiet', name: 'Bể ổn nhiệt (water bath)', subjects: ['biology', 'chemistry'], lessons: ['sh10-enzyme-amylase', 'sh10-enzyme-protease-amylase'], description: 'Giữ ống nghiệm ở nhiệt độ cố định (0–100 °C) — dùng khảo sát ảnh hưởng nhiệt độ tới enzyme.', ppe: [], pairsWith: ['ong-nghiem', 'cam-bien-nhiet'], conflicts: [], action: 'Nước trong bể gợn sóng nhẹ.' },
  { id: 'kinh-lup', name: 'Kính lúp cầm tay ×10', subjects: ['biology', 'chemistry'], lessons: ['sh10-quan-sat-te-bao'], description: 'Quan sát vật nhỏ: gân lá, côn trùng, tinh thể muối sau khi cô cạn.', ppe: [], pairsWith: ['chen-su'], conflicts: [], action: 'Ảnh phóng to hiện ra.' },
  { id: 'noi-hap', name: 'Nồi hấp tiệt trùng (autoclave)', subjects: ['biology'], lessons: ['sh10-sinh-truong-vi-sinh-vat'], description: 'Hấp hơi nước 121 °C trong 15 phút để tiệt trùng môi trường, dụng cụ trước khi nuôi cấy.', ppe: ['gloves'], pairsWith: ['dia-petri'], conflicts: [], action: 'Kim áp suất nhích lên.' },
  // ------------------- An toàn phòng thí nghiệm -------------------
  { id: 'binh-chua-chay', name: 'Bình chữa cháy CO₂', subjects: ['physics', 'chemistry', 'biology'], category: 'safety', lessons: [], description: 'Dập đám cháy cồn, thiết bị điện. KHÔNG dùng nước dập cồn đang cháy.', ppe: [], pairsWith: ['den-con'], conflicts: [], action: 'Kiểm tra kim áp suất.' },
  { id: 'tram-rua-mat', name: 'Trạm rửa mắt khẩn cấp', subjects: ['physics', 'chemistry', 'biology'], category: 'safety', lessons: [], description: 'Khi hóa chất bắn vào mắt: rửa liên tục ít nhất 15 phút, mở rộng mi mắt, rồi báo giáo viên.', ppe: [], pairsWith: [], conflicts: [], action: 'Vòi nước phun nhẹ.' },
  { id: 'hop-so-cuu', name: 'Tủ sơ cứu', subjects: ['physics', 'chemistry', 'biology'], category: 'safety', lessons: [], description: 'Băng gạc, nước muối sinh lí, thuốc bỏng — xử lí ban đầu khi bỏng nhiệt, đứt tay, dính hóa chất.', ppe: [], pairsWith: [], conflicts: [], action: 'Mở cửa tủ sơ cứu.' },
  { id: 'thung-thai', name: 'Thùng thu gom chất thải hóa học', subjects: ['chemistry', 'biology'], category: 'safety', lessons: [], description: 'Đổ dung dịch có kim loại nặng, chất oxi hóa, acid/base đặc vào thùng — không đổ xuống bồn rửa.', ppe: ['gloves'], pairsWith: ['coc-thuy-tinh'], conflicts: [], action: 'Mở nắp thùng.' },
  // ------------------- Bộ thiết bị bổ sung: Vật lí -------------------
  { id: 'dong-ho-bam-giay', name: 'Đồng hồ bấm giây', subjects: ['physics', 'chemistry', 'biology'], lessons: ['hh10-toc-do-thiosulfate', 'vl10-gia-toc-roi-tu-do', 'vl10-luc-can-luc-nang'], description: 'Đo thời gian bằng tay (0,01 s); sai số phản xạ người bấm khoảng 0,1–0,2 s.', ppe: [], pairsWith: ['con-lac-don', 'chai-thio'], conflicts: [], action: 'Kim giây chạy.' },
  { id: 'thuoc-met', name: 'Thước cuộn 2 m', subjects: ['physics'], lessons: ['vl10-toc-do-cong-quang-dien'], description: 'Đo khoảng cách giữa các dụng cụ trên bàn, độ chia nhỏ nhất 1 mm.', ppe: [], pairsWith: ['xe-lan'], conflicts: [], action: 'Lá thước kéo ra.' },
  { id: 'xe-lan', name: 'Xe lăn + ray + ròng rọc (định luật II Newton)', subjects: ['physics'], lessons: ['vl10-dinh-luat-2-newton'], description: 'Quả nặng m kéo xe M qua ròng rọc: đo quãng đường – thời gian để tìm gia tốc, so sánh a = mg/(M+m).', ppe: [], pairsWith: ['dong-ho-bam-giay', 'thuoc-met'], conflicts: [], action: 'Xe chạy dọc ray.' },
  { id: 'lo-xo-hooke', name: 'Bộ thí nghiệm định luật Hooke', subjects: ['physics'], lessons: ['vl10-tong-hop-luc'], description: 'Lò xo treo trên giá có thước: treo thêm quả nặng 50 g, đo độ giãn để tìm độ cứng k = F/Δl.', ppe: [], pairsWith: ['qua-nang'], conflicts: [], action: 'Lò xo giãn ra.' },
  { id: 'don-bay', name: 'Đòn bẩy – moment lực', subjects: ['physics'], lessons: ['vl10-tong-hop-luc'], description: 'Thanh có lỗ treo cách nhau 5 cm: treo quả nặng hai bên, tìm điều kiện cân bằng M₁ = M₂.', ppe: [], pairsWith: ['qua-nang'], conflicts: [], action: 'Thanh nghiêng rồi cân bằng.' },
  { id: 'may-phat-am', name: 'Máy phát âm tần + loa', subjects: ['physics'], lessons: [], description: 'Phát âm có tần số 100–2000 Hz; tính chu kì và bước sóng âm trong không khí.', ppe: [], pairsWith: ['dao-dong-ky'], conflicts: [], action: 'Loa rung phát âm.' },
  { id: 'dao-dong-ky', name: 'Dao động kí điện tử', subjects: ['physics'], lessons: [], description: 'Hiển thị dạng sóng của tín hiệu điện; đếm số ô một chu kì để đo chu kì, tần số.', ppe: [], pairsWith: ['may-phat-am'], conflicts: [{ id: 'chai-h2so4', reason: 'Thiết bị điện tử để xa dung dịch acid.' }], action: 'Màn hình sáng.' },
  { id: 'nam-cham', name: 'Nam châm thẳng', subjects: ['physics'], lessons: [], description: 'Cực Bắc sơn đỏ, cực Nam sơn xanh; đặt gần la bàn để khảo sát từ trường.', ppe: [], pairsWith: ['la-ban'], conflicts: [{ id: 'can-dien-tu', reason: 'Nam châm làm sai số cân điện tử — để xa.' }], action: 'Nam châm hút nhẹ kẹp sắt.' },
  { id: 'la-ban', name: 'La bàn', subjects: ['physics'], lessons: [], description: 'Kim nam châm nhỏ quay tự do, nằm dọc đường sức từ; xa nam châm thì chỉ hướng Bắc – Nam.', ppe: [], pairsWith: ['nam-cham'], conflicts: [], action: 'Kim la bàn dao động rồi đứng yên.' },
  { id: 'bo-khoi-luong-rieng', name: 'Bộ đo khối lượng riêng (khối kim loại, gỗ + ống đong)', subjects: ['physics'], lessons: [], description: 'Cân khối lượng, đo thể tích bằng nước dâng trong ống đong, tính D = m/V và so sánh với bảng.', ppe: [], pairsWith: ['can-dien-tu'], conflicts: [], action: 'Vật chìm xuống đáy ống đong.' },
  { id: 'ap-ke-chu-u', name: 'Áp kế chữ U + bình chất lỏng', subjects: ['physics'], lessons: [], description: 'Nhúng đầu dò ở các độ sâu khác nhau: độ chênh mực nước trong áp kế cho biết áp suất p = ρgh.', ppe: [], pairsWith: [], conflicts: [], action: 'Mực nước hai nhánh lệch nhau.' },
  { id: 'nhiet-luong-ke', name: 'Nhiệt lượng kế', subjects: ['physics', 'chemistry'], lessons: ['hh10-enthalpy-zn-cuso4'], description: 'Cốc nhôm cách nhiệt có nắp, nhiệt kế và que khuấy: trộn nước nóng với nước lạnh, kiểm chứng Q tỏa = Q thu.', ppe: [], pairsWith: ['cam-bien-nhiet'], conflicts: [], action: 'Que khuấy đảo đều.' },
  { id: 'dong-ho-van-nang', name: 'Đồng hồ vạn năng số', subjects: ['physics'], lessons: ['vl10-suat-dien-dong-pin'], description: 'Đo hiệu điện thế (song song), cường độ dòng điện (nối tiếp) và điện trở (khi đã ngắt nguồn).', ppe: [], pairsWith: ['bang-mach-dien'], conflicts: [], action: 'Màn hình hiện số.' },
  // ------------------- Bộ thiết bị bổ sung: Hóa học -------------------
  { id: 'chai-cuso4', name: 'Dung dịch copper(II) sulfate 0,1 M', subjects: ['chemistry'], lessons: ['hh10-enthalpy-zn-cuso4'], description: 'Màu xanh lam của ion Cu²⁺; gặp NaOH cho kết tủa xanh lam Cu(OH)₂, gặp BaCl₂ cho kết tủa trắng BaSO₄.', ppe: ['goggles', 'gloves', 'labelCheck'], pairsWith: ['chai-naoh', 'may-quang-pho'], conflicts: [], action: 'Xoay chai cho nhãn hướng ra ngoài.' },
  { id: 'chai-bacl2', name: 'Dung dịch barium chloride 0,1 M', subjects: ['chemistry'], lessons: [], description: 'Thuốc thử ion sulfate (kết tủa trắng BaSO₄ không tan trong acid). Muối barium độc — không để dính tay, miệng.', ppe: ['goggles', 'gloves', 'labelCheck'], pairsWith: ['chai-h2so4'], conflicts: [], action: 'Xoay chai cho nhãn hướng ra ngoài.' },
  { id: 'chai-thio', name: 'Dung dịch sodium thiosulfate 0,1 M', subjects: ['chemistry'], lessons: ['hh10-toc-do-thiosulfate', 'hh10-cac-yeu-to-toc-do'], description: 'Gặp acid tạo sulfur làm dung dịch đục vàng dần — đo thời gian đến khi không thấy dấu X dưới đáy cốc. Khử iodine: làm mất màu dung dịch iodine.', ppe: ['goggles', 'labelCheck'], pairsWith: ['chai-hcl', 'dong-ho-bam-giay'], conflicts: [], action: 'Xoay chai cho nhãn hướng ra ngoài.' },
  { id: 'pipet', name: 'Pipet bầu 10 mL + quả bóp cao su', subjects: ['chemistry'], lessons: ['hh10-chuan-do-permanganate'], description: 'Lấy chính xác 10,00 mL dung dịch; dùng quả bóp, tuyệt đối không hút bằng miệng.', ppe: ['goggles'], pairsWith: ['coc-thuy-tinh', 'binh-non'], conflicts: [], action: 'Quả bóp xẹp rồi phồng.' },
  { id: 'giay-quy', name: 'Giấy quỳ tím & giấy pH vạn năng', subjects: ['chemistry', 'biology'], lessons: ['hh10-nhom-halogen'], description: 'Nhận biết môi trường: acid làm quỳ hóa đỏ, base làm quỳ hóa xanh; giấy pH so với bảng màu.', ppe: [], pairsWith: ['coc-thuy-tinh', 'dua-thuy-tinh'], conflicts: [], action: 'Mẩu giấy đổi màu.' },
  { id: 'que-dom', name: 'Que đóm', subjects: ['chemistry'], lessons: ['hh10-xuc-tac-hydrogen-peroxide'], description: 'Nhận biết khí oxygen: que đóm còn tàn đỏ bùng cháy khi đưa vào bình chứa O₂.', ppe: ['goggles'], pairsWith: ['den-con', 'binh-non'], conflicts: [{ id: 'chai-ethanol', reason: 'Que đóm đang cháy — để xa chai cồn.' }], action: 'Đầu que đỏ lên.' },
  { id: 'may-quang-pho', name: 'Máy quang phổ so màu UV-Vis', subjects: ['chemistry', 'biology'], lessons: ['hh10-chuan-do-permanganate'], description: 'Đo độ hấp thụ ánh sáng A của dung dịch màu ở bước sóng chọn; A = ε·l·c (định luật Lambert – Beer).', ppe: [], pairsWith: ['chai-kmno4', 'chai-cuso4'], conflicts: [], action: 'Đèn trong máy sáng.' },
  { id: 'binh-dien-phan', name: 'Bình điện phân nước (Hofmann)', subjects: ['chemistry', 'physics'], lessons: ['hh10-oxi-hoa-khu'], description: 'Điện phân nước có ít acid: khí H₂ ở cực âm gấp đôi thể tích O₂ ở cực dương; lượng khí tỉ lệ với I·t.', ppe: ['goggles'], pairsWith: ['que-dom'], conflicts: [{ id: 'den-con', reason: 'Khí hydrogen dễ nổ — để xa ngọn lửa.' }], action: 'Bọt khí nổi lên ở hai điện cực.' },
  { id: 'bo-chung-cat', name: 'Bộ chưng cất (bình cầu, ống sinh hàn, bình hứng)', subjects: ['chemistry'], lessons: [], description: 'Tách nước tinh khiết khỏi nước muối: đun sôi, hơi nước ngưng tụ trong ống sinh hàn. Mở nước làm lạnh trước khi đun.', ppe: ['goggles'], pairsWith: ['giay-quy'], conflicts: [{ id: 'chai-ethanol', reason: 'Bếp đun nóng — để chai cồn xa.' }], action: 'Hơi nước ngưng thành giọt.' },
  // ------------------- Bộ thiết bị bổ sung: Sinh học -------------------
  { id: 'may-ly-tam', name: 'Máy li tâm', subjects: ['biology', 'chemistry'], lessons: ['sh10-te-bao-nhan-so'], description: 'Quay nhanh để lắng tế bào / kết tủa xuống đáy ống. Ống phải đặt đối xứng, cân bằng khối lượng.', ppe: ['goggles'], pairsWith: ['ong-nghiem'], conflicts: [], action: 'Rotor quay.' },
  { id: 'tu-cay-vo-trung', name: 'Tủ cấy vô trùng (lọc HEPA, đèn UV)', subjects: ['biology'], lessons: ['sh10-sinh-truong-vi-sinh-vat'], description: 'Luồng khí sạch giữ mẫu không nhiễm: mở đĩa petri trong vòng 0,6 m quanh tủ. Tắt UV khi làm việc.', ppe: ['gloves'], pairsWith: ['dia-petri', 'que-cay'], conflicts: [], action: 'Đèn tủ sáng.' },
  { id: 'que-cay', name: 'Que cấy vòng', subjects: ['biology'], lessons: ['sh10-sinh-truong-vi-sinh-vat'], description: 'Hơ đỏ trên đèn cồn để vô trùng, đợi nguội rồi cấy ria vi khuẩn lên đĩa thạch.', ppe: ['gloves'], pairsWith: ['den-con', 'dia-petri'], conflicts: [], action: 'Đầu que đỏ rực.' },
  { id: 'bo-quang-hop', name: 'Bộ thí nghiệm quang hợp (rong đuôi chó + đèn)', subjects: ['biology'], lessons: [], description: 'Cành rong trong ống nghiệm úp ngược: đếm bọt O₂ thải ra khi thay đổi khoảng cách đèn và nguồn CO₂.', ppe: [], pairsWith: ['dong-ho-bam-giay'], conflicts: [], action: 'Bọt khí nổi lên từ cành rong.' },
  { id: 'bo-ho-hap', name: 'Bộ thí nghiệm hô hấp (hạt nảy mầm + nước vôi trong)', subjects: ['biology'], lessons: [], description: 'Khí từ bình hạt đang nảy mầm làm nước vôi trong vẩn đục — chứng minh hô hấp thải CO₂.', ppe: [], pairsWith: [], conflicts: [], action: 'Bọt khí sục qua nước vôi.' },
  { id: 'mo-hinh-adn', name: 'Mô hình DNA xoắn kép', subjects: ['biology'], lessons: [], description: 'Mô hình xoắn kép với các cặp A–T, G–C; tính chiều dài, số liên kết hydrogen, số chu kì xoắn.', ppe: [], pairsWith: [], conflicts: [], action: 'Mô hình xoay.' },
  { id: 'micropipet', name: 'Micropipet 10–1000 µL', subjects: ['biology', 'chemistry'], lessons: ['sh10-enzyme-amylase', 'sh10-enzyme-protease-amylase'], description: 'Hút thể tích rất nhỏ chính xác; mỗi mẫu một đầu tip mới.', ppe: ['gloves'], pairsWith: ['ong-nghiem'], conflicts: [], action: 'Nút pipet nhấn xuống.' },
  // ------------------- An toàn bổ sung -------------------
  { id: 'voi-sen-khan-cap', name: 'Vòi sen khẩn cấp', subjects: ['physics', 'chemistry', 'biology'], category: 'safety', lessons: [], description: 'Khi hóa chất đổ lên người hoặc quần áo bắt lửa: đứng dưới vòi, xả liên tục ít nhất 15 phút.', ppe: [], pairsWith: [], conflicts: [], action: 'Nước xả xuống.' },
  { id: 'bo-xu-ly-tran', name: 'Bộ xử lí hóa chất tràn', subjects: ['chemistry', 'biology'], category: 'safety', lessons: [], description: 'Bột trung hòa acid/base, gối thấm, xẻng nhựa và túi kín để xử lí hóa chất đổ ra bàn, sàn.', ppe: ['gloves'], pairsWith: ['thung-thai'], conflicts: [], action: 'Mở hộp.' },
  { id: 'chan-chay', name: 'Chăn chữa cháy', subjects: ['physics', 'chemistry', 'biology'], category: 'safety', lessons: [], description: 'Trùm kín đám cháy nhỏ (đèn cồn đổ, cốc cồn cháy) để ngăn oxygen; quấn người khi quần áo bắt lửa.', ppe: [], pairsWith: ['den-con'], conflicts: [], action: 'Kéo dây, chăn rơi ra.' }
];

export function equipmentById(id: string): EquipmentDef | undefined {
  return EQUIPMENT.find((e) => e.id === id);
}

/** Các cặp dụng cụ đặt cạnh nhau không an toàn trên bàn (mỗi cặp chỉ báo một lần) */
export function sandboxConflicts(items: string[]): Array<{ a: string; b: string; reason: string }> {
  const out: Array<{ a: string; b: string; reason: string }> = [];
  const seen = new Set<string>();
  for (const a of items) {
    for (const c of equipmentById(a)?.conflicts ?? []) {
      if (!items.includes(c.id)) continue;
      const key = [a, c.id].sort().join('|');
      if (seen.has(key)) continue;
      seen.add(key);
      out.push({ a, b: c.id, reason: c.reason });
    }
  }
  return out;
}

/** Bảo hộ còn thiếu cho các dụng cụ đang đặt trên bàn */
export function sandboxMissingPpe(items: string[], ppe: Record<PpeItem, boolean>): PpeItem[] {
  const need = new Set<PpeItem>();
  for (const id of items) for (const k of equipmentById(id)?.ppe ?? []) need.add(k);
  return [...need].filter((k) => !ppe[k]);
}
