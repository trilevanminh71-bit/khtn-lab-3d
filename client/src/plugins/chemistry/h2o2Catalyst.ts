/**
 * Plugin Hóa học 10 — Ảnh hưởng của chất xúc tác: phân hủy hydrogen peroxide
 * (SGK KNTT Hóa học 10, Bài 19: Tốc độ phản ứng).
 * Phản ứng: 2H₂O₂ → 2H₂O + O₂↑ (xúc tác MnO₂ hoặc enzyme catalase trong khoai tây).
 * Bộ giải: h2o2-catalyst. Thông số ẩn C: nồng độ H₂O₂ ban đầu (mol/L).
 */
import type { LabPluginDef } from '../../types/lab';

export const h2o2CatalystPlugin: LabPluginDef = {
  id: 'hh10-xuc-tac-hydrogen-peroxide',
  version: 3,
  subject: 'chemistry',
  title: 'Ảnh hưởng của chất xúc tác đến tốc độ phân hủy hydrogen peroxide',
  shortTitle: 'Bài 19 – Chất xúc tác',
  sgkRef: 'Hóa học 10 – Bài 19: Tốc độ phản ứng (yếu tố chất xúc tác)',
  chapter: 'Chương 6. Tốc độ phản ứng',
  grade: 10,
  durationMin: 25,
  objectives: [
    'So sánh tốc độ thoát khí O₂ khi không có xúc tác, có MnO₂ và có khoai tây (enzyme catalase).',
    'Hiểu chất xúc tác làm tăng tốc độ nhưng không bị tiêu hao và không làm tăng lượng sản phẩm.',
    'Xác định nồng độ hydrogen peroxide ban đầu từ thể tích O₂ khi phản ứng hoàn toàn.'
  ],
  theory:
    'Hydrogen peroxide phân hủy chậm ở điều kiện thường. MnO₂ hoặc enzyme catalase làm phản ứng xảy ra nhanh. Khí O₂ thu bằng xi lanh. Khi phản ứng hoàn toàn: n(O₂) = ½·n(H₂O₂); ở điều kiện chuẩn (25 °C, 1 bar) 1 mol khí chiếm 24,79 L.',
  equation: '2H₂O₂ → 2H₂O + O₂↑',
  sceneTemplate: 'beaker',
  sceneOptions: { variant: 'flask-syringe', reagentA: 'H₂O₂', reagentB: 'MnO₂', showSyringe: true },
  solverId: 'h2o2-catalyst',
  params: [
    { key: 'catalyst', label: 'Xúc tác', unit: '', min: 0, max: 2, step: 1, default: 0, options: [{ value: 0, label: 'Không xúc tác' }, { value: 1, label: 'MnO₂' }, { value: 2, label: 'Khoai tây' }] },
    { key: 'V', label: 'Thể tích dung dịch H₂O₂', unit: 'mL', min: 5, max: 15, step: 5, default: 10 },
    { key: 'time', label: 'Thời gian thu khí', unit: 's', min: 10, max: 300, step: 10, default: 60 }
  ],
  hidden: [{ key: 'C', label: 'Nồng độ H₂O₂', unit: 'mol/L', min: 0.3, max: 0.5, decimals: 3 }],
  measurements: [{ key: 'VO2', label: 'Thể tích O₂ thu được', unit: 'mL', decimals: 1 }],
  charts: [{ id: 'V-t', title: 'Thể tích O₂ theo thời gian', kind: 'scatter', x: 'time', y: 'VO2', xLabel: 't (s)', yLabel: 'V (mL)', groupBy: 'catalyst' }],
  minTrials: 3,
  result: { key: 'C', label: 'Nồng độ H₂O₂ ban đầu', unit: 'mol/L', tolerancePercent: 4, decimals: 3, hint: 'Dùng MnO₂, thu khí đủ lâu (≥ 120 s) đến khi V(O₂) không tăng: C = 2·V(O₂)/(24,79·V), với V(O₂) và V đều tính bằng lít.' },
  steps: [
    { id: 's1', title: 'Trang bị bảo hộ & đọc nhãn', instruction: 'Đeo kính, găng tay; kiểm tra nhãn hydrogen peroxide.', action: 'click', trigger: 'reagent-a', requiresPpe: true },
    { id: 's2', title: 'Lắp bình với xi lanh thu khí', instruction: 'Kéo bình tam giác vào giá, nối với xi lanh (điểm gắn).', action: 'snap', trigger: 'beaker-slot' },
    { id: 's3', title: 'Chọn xúc tác, thể tích, thời gian', instruction: 'Chọn loại xúc tác, thể tích H₂O₂ và thời gian thu khí.', action: 'adjust' },
    { id: 's4', title: 'Cho xúc tác vào – đo V(O₂)', instruction: 'Chạm vào lọ xúc tác (hoặc nút Đo) và đọc thể tích khí trên xi lanh.', action: 'measure', trigger: 'catalyst', requiresPpe: true },
    { id: 's5', title: 'So sánh & tính nồng độ', instruction: 'Đo với ít nhất 2 loại xúc tác; dùng lần đo hoàn toàn để tính C.', action: 'record' }
  ],
  ppeRequired: ['goggles', 'gloves', 'labelCheck'],
  ppeNotes: {
    goggles: 'Hydrogen peroxide gây kích ứng mắt và phản ứng với MnO₂ sủi bọt mạnh, có thể bắn giọt; kính bảo hộ bảo vệ mắt.',
    gloves: 'Hydrogen peroxide tẩy trắng, kích ứng da; bột MnO₂ bám tay và có hại khi hít bụi nên đeo găng khi xúc.',
    labelCheck: 'Đọc nhãn để dùng đúng nồng độ pha loãng và nhận ra kí hiệu chất oxi hóa của H₂O₂.'
  },
  chemicals: [
    { name: 'Hydrogen peroxide', formula: 'H₂O₂', concentration: 'Pha loãng 0,3–0,5 M', hazards: ['Gây kích ứng da, mắt', 'Chất oxi hóa'] },
    { name: 'Manganese dioxide', formula: 'MnO₂', concentration: 'Bột rắn', hazards: ['Có hại khi hít bụi'] }
  ],
  incidents: [{ id: 'foam-overflow', title: 'Bọt khí trào ra', message: 'Thể tích H₂O₂ lớn với MnO₂ tạo khí rất mạnh, bọt trào khỏi bình. Dùng ít dung dịch hơn (≤ 15 mL).', severity: 'warning' }],
  preQuiz: [
    { id: 'q1', prompt: 'Sau phản ứng, khối lượng MnO₂:', options: ['Giảm dần', 'Tăng lên', 'Không đổi', 'Biến mất'], correctIndex: 2, explanation: 'Chất xúc tác không bị tiêu hao sau phản ứng.', misconceptionId: 'chem-catalyst-consumed' },
    { id: 'q2', prompt: 'Chất xúc tác làm tăng:', options: ['Nhiệt độ phòng', 'Tổng lượng O₂ thu được', 'Nồng độ H₂O₂', 'Tốc độ phản ứng'], correctIndex: 3, explanation: 'Xúc tác chỉ làm phản ứng nhanh hơn.', misconceptionId: 'chem-catalyst-more-product' },
    { id: 'q3', prompt: 'Khoai tây sống làm H₂O₂ sủi bọt vì có:', options: ['Enzyme catalase', 'Tinh bột', 'Muối ăn', 'Nước'], correctIndex: 0, explanation: 'Catalase là chất xúc tác sinh học.' }
  ],
  postQuiz: [
    { id: 'p1', prompt: 'Phân hủy hoàn toàn 10 mL H₂O₂ thu được 49,6 mL O₂ (đkc). C(H₂O₂) ≈', options: ['0,20 M', '0,40 M', '0,80 M', '0,04 M'], correctIndex: 1, explanation: 'n(O₂) = 0,0496/24,79 = 0,002 mol ⇒ n(H₂O₂) = 0,004 mol ⇒ C = 0,004/0,010 = 0,4 M.' },
    { id: 'p2', prompt: 'Với cùng lượng H₂O₂, đủ lâu, thể tích O₂ khi có và không có xúc tác:', options: ['Có xúc tác nhiều hơn', 'Không xúc tác nhiều hơn', 'Bằng nhau', 'Không xác định'], correctIndex: 2, explanation: 'Xúc tác không làm thay đổi lượng sản phẩm cuối.', misconceptionId: 'chem-catalyst-more-product' },
    { id: 'p3', prompt: 'Thể tích mol khí ở điều kiện chuẩn (25 °C, 1 bar) là:', options: ['22,4 L', '12,4 L', '1 L', '24,79 L'], correctIndex: 3, explanation: 'SGK Hóa học 10 dùng 24,79 L/mol ở đkc.' }
  ],
  meniscusSkill: false,
  conclusionPrompt: 'So sánh tốc độ thoát khí với các xúc tác, nêu vai trò của chất xúc tác và cho biết nó có bị tiêu hao sau phản ứng không.',
  conclusionKeywords: ['xúc tác', 'tốc độ', 'không bị tiêu hao'],
  tags: ['xúc tác', 'hydrogen peroxide', 'catalase'],
  source: 'builtin'
};
