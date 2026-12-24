/**
 * Plugin Vật lí 10 (MỞ RỘNG) — Kết nối tri thức, Bài 19: Lực cản và lực nâng (Chương III. Động lực học).
 * Bộ giải: fluid-drag-lift (engines/physics/fluidSolver.ts). Cảnh 3D: track + sceneOptions.rig = "fluidtube".
 *
 * Nội dung SGK: lực cản của chất lưu phụ thuộc hình dạng, tiết diện và tốc độ của vật; vật rơi trong chất lưu đạt
 * tốc độ giới hạn rồi chuyển động đều; lực nâng của chất lưu, với vật đứng yên là lực đẩy Archimedes F_A = ρgV.
 * Thí nghiệm mô phỏng:
 *  - Chế độ Rơi: thả vật trong ống chất lỏng cao 1 m, bấm giây khi vật qua ba vạch A, B, C (AB = BC = s).
 *    Đầu vào: chất lỏng, vật liệu, hình dạng, đường kính d, vị trí vạch A. Đầu ra: t_AB, t_BC ⇒ v = 2s/(t_AB + t_BC).
 *  - Chế độ Lực kế: đầu vào chất lỏng, vật liệu, thể tích V; đầu ra số chỉ P (không khí), P′ (nhúng chìm) ⇒ F = P − P′.
 * Thông số ẩn kEta (độ nhớt thực theo nhiệt độ phòng), kCd (hệ số hình dạng thực) → tốc độ giới hạn riêng từng học sinh.
 * Kết quả: tốc độ giới hạn v (cm/s) của cấu hình rơi ở các lần đo cuối.
 */
import type { LabPluginDef } from '../../types/lab';
import { quiz } from '../pluginHelpers';

const FALL = { key: 'mode', in: [0] };
const WEIGH = { key: 'mode', in: [1] };

export const fluidDragLiftPlugin: LabPluginDef = {
  id: 'vl10-luc-can-luc-nang',
  version: 1,
  subject: 'physics',
  title: 'Lực cản và lực nâng của chất lưu',
  shortTitle: 'Bài 19 – Lực cản và lực nâng',
  sgkRef: 'Mở rộng – Vật lí 10 KNTT, Bài 19: Lực cản và lực nâng',
  chapter: 'Mở rộng: Chương III. Động lực học',
  grade: 10,
  durationMin: 35,
  objectives: [
    'Nêu được lực cản của chất lưu ngược chiều chuyển động và phụ thuộc hình dạng, tiết diện, tốc độ của vật.',
    'Đo thời gian vật rơi qua hai đoạn bằng nhau trong ống chất lỏng, nhận biết vật đã rơi đều và tính tốc độ giới hạn v = 2s/(t_AB + t_BC).',
    'So sánh tốc độ giới hạn khi chỉ đổi một yếu tố: hình dạng, kích thước, vật liệu hoặc chất lỏng.',
    'Đo lực nâng của chất lỏng lên vật đứng yên bằng lực kế F = P − P′ và so sánh với lực đẩy Archimedes ρgV.'
  ],
  theory:
    'Chất lưu gồm chất lỏng và chất khí. Mọi vật chuyển động trong chất lưu đều chịu lực cản ngược chiều chuyển động; lực cản càng lớn khi tốc độ càng lớn, tiết diện đón dòng chảy càng lớn và hình dạng càng kém thuôn (vì vậy tàu ngầm, xe đua có dạng khí động học). ' +
    'Vật rơi trong chất lỏng chịu trọng lực P, lực đẩy Archimedes F_A và lực cản F_c. Lúc đầu vật rơi nhanh dần; tốc độ tăng thì lực cản tăng, tới khi P = F_A + F_c vật đạt tốc độ giới hạn và rơi đều. ' +
    'Trong ống có ba vạch A, B, C cách đều (AB = BC = s): nếu t_AB ≈ t_BC thì vật đã rơi đều, tốc độ giới hạn v = 2s/(t_AB + t_BC). ' +
    'Ngoài lực cản, chất lưu còn tác dụng lực nâng lên vật (máy bay, tàu thủy, khinh khí cầu). Với vật đứng yên trong chất lưu, lực nâng chính là lực đẩy Archimedes F_A = ρ·g·V: treo vật vào lực kế, số chỉ trong không khí P, khi nhúng chìm P′ ⇒ F = P − P′. ' +
    'An toàn: kẹp chắc ống thủy tinh cao vào giá, không tì tay vào ống; lau ngay dầu, glycerol rơi ra bàn và sàn (rất trơn); đeo kính bảo hộ khi thả và vớt vật.',
  equation: 'v = 2s/(t_AB + t_BC) ; F_nâng = P − P′ ≈ ρ·g·V',
  sceneTemplate: 'track',
  sceneOptions: { rig: 'fluidtube' },
  solverId: 'fluid-drag-lift',
  params: [
    { key: 'mode', label: 'Phép đo', unit: '', min: 0, max: 1, step: 1, default: 0, options: [{ value: 0, label: 'Vật rơi trong ống' }, { value: 1, label: 'Lực kế (lực nâng)' }] },
    { key: 'liquid', label: 'Chất lỏng', unit: '', min: 0, max: 2, step: 1, default: 2, options: [{ value: 0, label: 'Nước' }, { value: 1, label: 'Dầu ăn' }, { value: 2, label: 'Glycerol' }] },
    { key: 'material', label: 'Vật liệu của vật', unit: '', min: 0, max: 2, step: 1, default: 1, options: [{ value: 0, label: 'Thép' }, { value: 1, label: 'Nhôm' }, { value: 2, label: 'Nhựa cứng' }] },
    { key: 'shape', label: 'Hình dạng (cùng thể tích)', unit: '', min: 0, max: 2, step: 1, default: 0, showIf: FALL, options: [{ value: 0, label: 'Bi cầu' }, { value: 1, label: 'Khối thuôn' }, { value: 2, label: 'Đĩa dẹt' }], description: 'Ba hình dạng có cùng thể tích nên cùng khối lượng và cùng lực đẩy Archimedes' },
    { key: 'd', label: 'Cỡ vật (đường kính quả cầu cùng thể tích)', unit: 'mm', min: 6, max: 20, step: 2, default: 10, showIf: FALL },
    { key: 'x1', label: 'Vạch A cách mặt thoáng', unit: 'cm', min: 2, max: 30, step: 2, default: 10, showIf: FALL, description: 'Vạch A quá gần mặt thoáng thì vật chưa kịp rơi đều' },
    { key: 's', label: 'Khoảng cách AB = BC', unit: 'cm', min: 10, max: 35, step: 5, default: 30, showIf: FALL },
    { key: 'vol', label: 'Thể tích quả nặng V', unit: 'cm³', min: 20, max: 100, step: 10, default: 50, showIf: WEIGH, options: [{ value: 20, label: '20 cm³' }, { value: 50, label: '50 cm³' }, { value: 100, label: '100 cm³' }] }
  ],
  hidden: [
    { key: 'kEta', label: 'Hệ số độ nhớt thực của chất lỏng (theo nhiệt độ phòng)', unit: '', min: 0.85, max: 1.15, decimals: 3 },
    { key: 'kCd', label: 'Hệ số hình dạng thực (độ nhám bề mặt vật)', unit: '', min: 0.9, max: 1.1, decimals: 3 }
  ],
  measurements: [
    { key: 'tAB', label: 't_AB (qua đoạn AB)', unit: 's', decimals: 2, showIf: FALL },
    { key: 'tBC', label: 't_BC (qua đoạn BC)', unit: 's', decimals: 2, showIf: FALL },
    { key: 'P', label: 'P (trong không khí)', unit: 'N', decimals: 2, showIf: WEIGH },
    { key: 'Pp', label: 'P′ (nhúng chìm)', unit: 'N', decimals: 2, showIf: WEIGH }
  ],
  derived: [
    { key: 'v1', label: 'v_AB = s/t_AB', unit: 'cm/s', decimals: 2, showIf: FALL },
    { key: 'v2', label: 'v_BC = s/t_BC', unit: 'cm/s', decimals: 2, showIf: FALL },
    { key: 'dv', label: 'Lệch t_AB – t_BC', unit: '%', decimals: 1, showIf: FALL },
    { key: 'v', label: 'v = 2s/(t_AB + t_BC)', unit: 'cm/s', decimals: 2, showIf: FALL },
    { key: 'Fn', label: 'F = P − P′', unit: 'N', decimals: 2, showIf: WEIGH },
    { key: 'FA', label: 'ρgV (lí thuyết)', unit: 'N', decimals: 3, showIf: WEIGH },
    { key: 'dF', label: 'Sai lệch δ', unit: '%', decimals: 1, showIf: WEIGH }
  ],
  charts: [
    { id: 'v-trial', title: 'Tốc độ v theo lần đo', kind: 'line', x: 'index', y: 'v', xLabel: 'Lần đo', yLabel: 'v (cm/s)', groupBy: 'shape', showIf: FALL },
    { id: 'v-d', title: 'Tốc độ giới hạn theo cỡ vật', kind: 'scatter', x: 'd', y: 'v', xLabel: 'd (mm)', yLabel: 'v (cm/s)', groupBy: 'liquid', showIf: FALL },
    { id: 'lift', title: 'Lực nâng đo được theo ρgV', kind: 'scatter', fit: 'linear', x: 'FA', y: 'Fn', xLabel: 'ρgV (N)', yLabel: 'P − P′ (N)', showIf: WEIGH }
  ],
  tables: [
    { title: 'Bảng 19.1 – Vật rơi trong chất lỏng (AB = BC = s)', showIf: FALL },
    { title: 'Bảng 19.2 – Lực nâng của chất lỏng lên vật đứng yên', showIf: WEIGH }
  ],
  minTrials: 3,
  result: {
    key: 'v',
    label: 'Tốc độ giới hạn v của vật (cấu hình rơi ở các lần đo cuối)',
    unit: 'cm/s',
    tolerancePercent: 5,
    decimals: 2,
    hint: 'Chọn bố trí để t_AB ≈ t_BC (vật đã rơi đều) và mỗi đoạn mất trên 1 s; giữ nguyên bố trí, thả ít nhất 3 lần, mỗi lần tính v = 2s/(t_AB + t_BC) (s tính bằng cm) rồi lấy trung bình.'
  },
  steps: [
    { id: 's1', title: 'Quan sát ống chất lỏng và các vạch', instruction: 'Chạm vào ống thủy tinh: chất lỏng cao 1 m, ba vạch A, B, C cách đều (AB = BC = s).', action: 'click', trigger: 'tube' },
    { id: 's2', title: 'Hiệu chỉnh lực kế về số 0', instruction: 'Chạm vào lực kế để chỉnh kim về vạch 0 trước khi treo quả nặng.', action: 'click', trigger: 'dynamometer' },
    { id: 's3', title: 'Chọn phép đo, chất lỏng và vật', instruction: 'Chế độ Lực kế: chọn thể tích quả nặng, đọc P và P′. Chế độ Rơi: chọn hình dạng, cỡ vật, vị trí vạch A.', action: 'adjust', hint: 'Mỗi lần chỉ đổi một yếu tố để biết lực cản phụ thuộc vào đâu.' },
    { id: 's4', title: 'Thả vật / nhúng vật – đọc số liệu', instruction: 'Chạm vào vật (hoặc nút Đo): chế độ Rơi bấm giây khi vật qua A, B, C; chế độ Lực kế đọc P rồi P′.', action: 'measure', trigger: 'ball', requiresPpe: true },
    { id: 's5', title: 'Đo lặp, tính tốc độ giới hạn và lực nâng', instruction: 'Đo ít nhất 3 lần rơi cùng bố trí (làm phép rơi sau cùng), tính v = 2s/(t_AB + t_BC); so sánh P − P′ với ρgV.', action: 'record' }
  ],
  ppeRequired: ['goggles'],
  ppeNotes: {
    goggles: 'Khi thả và vớt vật, dầu ăn hoặc glycerol có thể bắn lên mắt gây cay xót, khó rửa sạch; ống thủy tinh cao 1 m nếu đổ vỡ có thể văng mảnh thủy tinh.'
  },
  equipmentNotes: [
    { name: 'Ống thủy tinh cao (chứa 1 m chất lỏng)', trigger: 'tube', role: 'Chứa chất lỏng để vật rơi bên trong; thủy tinh trong suốt nên quan sát được vật rơi.', purpose: 'Cho quãng đường đủ dài để vật đạt tốc độ giới hạn và rơi đều.', caution: 'Kẹp chắc vào giá, không tì tay vào ống.' },
    { name: 'Giá đỡ và kẹp', role: 'Giữ ống thẳng đứng và chắc chắn.', purpose: 'Ống không đổ vỡ, vật rơi thẳng và không chạm thành ống.' },
    { name: 'Thước và 3 vạch A, B, C', trigger: 'mark-a,mark-b,mark-c', role: 'Đánh dấu hai đoạn bằng nhau AB = BC = s.', purpose: 'Đo thời gian từng đoạn; t_AB ≈ t_BC chứng tỏ vật đã rơi đều.', caution: 'Đặt vạch A đủ xa mặt thoáng để vật đã ổn định trước khi đo.' },
    { name: 'Đồng hồ bấm giây', trigger: 'stopwatch', role: 'Đo thời gian với độ chia 0,01 s.', purpose: 'Đo t_AB và t_BC để tính v = 2s/(t_AB + t_BC).', caution: 'Sai số phản xạ của người bấm khoảng 0,1 đến 0,2 s, vì vậy đo lặp lại ít nhất 3 lần.' },
    { name: 'Lực kế lò xo (0–10 N)', trigger: 'dynamometer', role: 'Đo lực theo độ giãn của lò xo.', purpose: 'Đo P trong không khí và P′ khi nhúng chìm, từ đó tính lực nâng F = P − P′.', caution: 'Hiệu chỉnh về 0 trước khi đo, đọc số khi quả nặng đứng yên.' },
    { name: 'Quả nặng 20 / 50 / 100 cm³', role: 'Vật có thể tích đã biết trước.', purpose: 'So sánh lực nâng đo được với ρgV.', caution: 'Nhúng chìm hoàn toàn, không để chạm đáy hoặc thành cốc.' },
    { name: 'Cốc đựng chất lỏng', trigger: 'beaker', role: 'Chứa chất lỏng để nhúng quả nặng vào.', purpose: 'Cho quả nặng chìm hẳn khi đo P′ bằng lực kế.' },
    { name: 'Chất lỏng: nước, dầu ăn, glycerol', role: 'Các môi trường có độ nhớt khác nhau.', purpose: 'So sánh lực cản: glycerol nhớt nhất nên vật rơi trong glycerol chậm nhất.', caution: 'Dầu và glycerol rơi ra sàn rất trơn, lau ngay.' },
    { name: 'Vật thả: bi cầu / khối thuôn / đĩa dẹt (thép, nhôm, nhựa cứng)', trigger: 'ball', role: 'Vật chuyển động trong chất lưu.', purpose: 'Thấy lực cản phụ thuộc hình dạng, tiết diện và vật liệu; khối thuôn rơi nhanh nhất (vì vậy tàu ngầm và xe đua có dạng thuôn).', caution: 'Dùng kẹp hoặc nam châm để vớt vật, không thò tay vào ống.' }
  ],
  chemicals: [],
  incidents: [],
  preQuiz: [
    quiz('q1', 'Thả cùng lúc hai tờ giấy giống hệt nhau từ cùng độ cao, một tờ để phẳng, một tờ vo tròn. Kết quả:', ['Chạm đất cùng lúc vì cùng khối lượng', 'Tờ phẳng chạm đất trước', 'Tờ vo tròn chạm đất trước', 'Tờ phẳng không rơi xuống'], 2, 'Cùng khối lượng nhưng tờ phẳng có tiết diện đón không khí lớn hơn nên chịu lực cản lớn hơn, rơi chậm hơn.', 'phy-fluid-mass-only'),
    quiz('q2', 'Lực cản của chất lưu tác dụng lên vật đang chuyển động có hướng:', ['Ngược chiều chuyển động của vật', 'Cùng chiều chuyển động của vật', 'Luôn thẳng đứng hướng lên', 'Luôn thẳng đứng hướng xuống'], 0, 'Lực cản luôn ngược chiều chuyển động, cản trở chuyển động của vật.'),
    quiz('q3', 'Thả một viên bi trong ống dầu đủ dài. Sau một thời gian viên bi sẽ:', ['Rơi nhanh dần mãi', 'Rơi đều với tốc độ giới hạn', 'Dừng lại lơ lửng giữa ống', 'Chậm dần rồi dừng hẳn'], 1, 'Lực cản tăng theo tốc độ cho đến khi P = F_A + F_c, khi đó hợp lực bằng 0 và bi rơi đều.')
  ],
  postQuiz: [
    quiz('p1', 'AB = BC = 20 cm; bi đi qua AB hết 1,60 s, qua BC hết 1,62 s. Tốc độ giới hạn của bi xấp xỉ:', ['12,4 cm/s', '6,2 cm/s', '0,12 cm/s', '24,8 cm/s'], 0, 'v = 2s/(t_AB + t_BC) = 40/3,22 ≈ 12,4 cm/s; t_AB ≈ t_BC nên bi đã rơi đều.'),
    quiz('p2', 'Quả nặng treo vào lực kế: trong không khí chỉ 1,35 N, nhúng chìm trong nước chỉ 0,85 N. Lực nâng của nước lên quả nặng là:', ['2,20 N', '0,50 N', '1,35 N', '0,85 N'], 1, 'F = P − P′ = 1,35 − 0,85 = 0,50 N.'),
    quiz('p3', 'Hai quả nặng cùng thể tích, một bằng thép, một bằng nhôm, cùng nhúng chìm trong nước. Lực đẩy Archimedes:', ['Lên quả thép lớn hơn vì thép nặng hơn', 'Lên quả nhôm lớn hơn vì nhôm nhẹ hơn', 'Bằng nhau vì cùng thể tích, cùng chất lỏng', 'Bằng 0 vì cả hai đều chìm'], 2, 'F_A = ρgV chỉ phụ thuộc khối lượng riêng chất lỏng và thể tích phần chìm, không phụ thuộc vật liệu của vật.', 'phy-fluid-mass-only'),
    quiz('p4', 'Bi cầu và đĩa dẹt cùng khối lượng, cùng thể tích rơi trong nước. Vật nào có tốc độ giới hạn lớn hơn?', ['Đĩa dẹt vì mặt rộng đè được nhiều nước', 'Bằng nhau vì cùng khối lượng', 'Không vật nào đạt tốc độ giới hạn', 'Bi cầu vì tiết diện đón dòng chảy nhỏ hơn nên lực cản nhỏ hơn'], 3, 'Lực cản phụ thuộc hình dạng và tiết diện; cùng trọng lượng, vật chịu lực cản lớn hơn sẽ cân bằng ở tốc độ nhỏ hơn.', 'phy-fluid-mass-only')
  ],
  meniscusSkill: false,
  conclusionPrompt: 'Viết tốc độ giới hạn đo được, nêu lực cản phụ thuộc những yếu tố nào (hình dạng, tiết diện, tốc độ, chất lỏng) và so sánh lực nâng P − P′ với ρgV.',
  conclusionKeywords: ['lực cản', 'tốc độ giới hạn', 'lực nâng'],
  tags: ['lực cản', 'lực nâng', 'chất lưu', 'tốc độ giới hạn', 'Archimedes', 'mở rộng'],
  source: 'builtin'
};
