/**
 * data/guidedSteps.ts — BƯỚC HƯỚNG DẪN NHỎ của từng bài (khóa = mã bài trong plugins/).
 * Đầu vào : thao tác thật khai báo ở plugin.steps (mã s1, s2…), thẻ vật thể 3D, khóa thông số, số lần đo tối thiểu.
 * Đầu ra  : danh sách GuidedStep thuần dữ liệu; bài chưa khai báo (bài CMS / No-Code) → fallback theo quy trình 5 bước.
 * Nguyên tắc sư phạm: gợi ý 3 nấc đi từ mục tiêu → dụng cụ → thao tác; nói CÁCH LÀM, không nói kết quả hay đáp số.
 * Thêm bài mới: khai báo ở đây; test guidedSteps.test.ts kiểm tra mã bước, thẻ 3D, độ dài tiêu đề và việc không lộ đáp số.
 */
import type { GuidedCondition, GuidedPhase, GuidedStep, GuidedTarget, LabPluginDef } from '../types/lab';

type Draft = Omit<GuidedStep, 'order'>;
type Hints = [string, string, string];

/* ------------------------------ Hàm rút gọn khai báo ------------------------------ */

const mk = (id: string, phase: GuidedPhase, title: string, instruction: string, targetId: GuidedTarget, done: GuidedCondition, hintLevels: Hints, touchHint?: string): Draft => ({
  id,
  phase,
  title,
  instruction,
  targetId,
  done,
  hintLevels,
  ...(touchHint ? { touchHint } : {})
});

/** Chạm một dụng cụ 3D để làm thao tác `stepId`. `what` = tên dụng cụ */
const tap = (stepId: string, tag: string, title: string, instruction: string, what: string, goal: string, where: string): Draft =>
  mk(stepId, 'simulate', title, instruction, `scene:${tag}`, { kind: 'step', stepId }, [goal, where, `Đưa chuột vào ${what} đang sáng nhấp nháy rồi bấm chuột trái một lần.`], `Chạm một lần vào ${what} đang sáng nhấp nháy; nếu nhỏ quá, dùng hai ngón để phóng to.`);

/** Kéo một dụng cụ 3D vào điểm gắn */
const drag = (stepId: string, snap: string, title: string, instruction: string, what: string, goal: string, where: string): Draft =>
  mk(stepId, 'simulate', title, instruction, `scene:${snap}`, { kind: 'step', stepId }, [goal, where, `Giữ chuột trái trên ${what} đang sáng, kéo tới điểm gắn rồi thả chuột.`], `Chạm giữ ${what} đang sáng bằng một ngón, kéo tới điểm gắn rồi nhấc tay.`);

/** Chọn thông số rồi xác nhận bằng nút chính */
const tune = (stepId: string, param: string, title: string, instruction: string, goal: string, where: string): Draft =>
  mk(stepId, 'simulate', title, instruction, `param:${param}`, { kind: 'step', stepId }, [goal, where, 'Kéo thanh trượt hoặc bấm ô lựa chọn, sau đó bấm nút "Chỉnh xong – sang bước sau".'], 'Vuốt thanh trượt hoặc chạm ô lựa chọn, sau đó chạm "Chỉnh xong – sang bước sau".');

/** Đặt một thông số về đúng lựa chọn bài yêu cầu (đạt là tự xong) */
const pick = (id: string, key: string, values: number[], byStep: string, title: string, instruction: string, goal: string, where: string, how: string): Draft =>
  mk(id, 'simulate', title, instruction, `param:${key}`, { kind: 'param', key, in: values, byStep }, [goal, where, how]);

/** Ghi lần đo đầu tiên vào bảng số liệu */
const commit = (tag: string): Draft =>
  mk('commit', 'simulate', 'Ghi lần đo đầu tiên vào bảng', 'Chờ dụng cụ chạy xong, đọc số đo rồi bấm "Ghi vào bảng".', `scene:${tag}`, { kind: 'trials', min: 1 }, [
    'Số đo chỉ được dùng để tính khi đã nằm trong bảng số liệu.',
    'Nút "Ghi vào bảng" nằm trong thẻ thao tác ở bảng điều khiển, hiện ra khi đo xong.',
    'Bấm "Ghi vào bảng"; nếu lần đo chưa đạt, bấm "Bỏ lần này" rồi đo lại.'
  ]);

interface RepeatOptions {
  title?: string;
  /** Cần ít nhất `min` bố trí khác nhau của các thông số `keys` */
  vary?: { keys: string[]; min: number };
  /** Chỉ đếm lần đo có thông số đúng giá trị */
  only?: { key: string; value: number };
}

/** Đo lặp / đo thêm cho đủ rồi chốt số liệu (thao tác record `stepId`) */
const repeat = (stepId: string, tag: string, min: number, instruction: string, goal: string, where: string, opt: RepeatOptions = {}): Draft =>
  mk(
    stepId,
    'simulate',
    opt.title ?? 'Đo thêm cho đủ số liệu',
    instruction,
    `scene:${tag}`,
    { kind: 'trials', min, stepId, ...(opt.vary ? { vary: opt.vary } : {}), ...(opt.only ? { where: opt.only } : {}) },
    [goal, where, 'Bấm Đo rồi "Ghi vào bảng" cho từng lần; khi đủ, bấm "Đủ số lần đo – sang bước sau".']
  );

const PRETEST: Draft = mk('pretest', 'pretest', 'Làm bài kiểm tra đầu giờ', 'Trả lời vài câu trắc nghiệm khởi động rồi bấm "Nộp bài kiểm tra".', 'ui:pretest', { kind: 'phase', phase: 'pretest' }, [
  'Bài này cho biết em đã nhớ gì trước khi làm, để cuối giờ so mức tiến bộ; không tính điểm.',
  'Nút "Làm bài kiểm tra" nằm dưới thanh quy trình 5 bước trong bảng điều khiển.',
  'Bấm "Làm bài kiểm tra", chọn một đáp án cho mỗi câu, rồi bấm "Nộp bài kiểm tra" và "Tiếp tục".'
]);

const PPE: Draft = mk('ppe', 'ppe', 'Trang bị đủ đồ bảo hộ', 'Bật hết các nút bảo hộ trên thanh phía trên cảnh 3D.', 'ui:ppe', { kind: 'phase', phase: 'ppe' }, [
  'Phải an toàn trước khi chạm vào dụng cụ và hóa chất.',
  'Thanh bảo hộ nằm ngay trên cảnh 3D, món còn thiếu có viền màu cam.',
  'Bấm từng nút còn viền cam; nếu có "Đọc nhãn", đọc xong bấm "Tôi đã đọc kĩ nhãn".'
]);

/** Nhập kết quả. `think` = điều cần để ý khi tính (không phải đáp số) */
const result = (think: string): Draft =>
  mk('result', 'data', 'Tính và nhập kết quả', 'Dùng bảng số liệu để tính đại lượng bài hỏi rồi nhập vào thẻ Kết quả.', 'ui:result', { kind: 'result' }, [
    'Biến các số đo thành đại lượng mà bài yêu cầu tìm.',
    think,
    'Mở thẻ "Bảng số liệu" để lấy số, tính bằng "Công cụ → Máy tính", rồi gõ số em tính được vào ô ở thẻ "Kết quả".'
  ]);

/** Các bước cuối giờ dùng chung */
const CLOSING: Draft[] = [
  mk('conclusion', 'data', 'Viết kết luận của em', 'Viết một, hai câu nêu điều em rút ra từ số liệu.', 'ui:conclusion', { kind: 'conclusion' }, [
    'Kết luận trả lời câu hỏi của bài bằng chính số liệu em đo.',
    'Ô "Em rút ra được gì?" nằm dưới ô kết quả trong thẻ Kết quả, dòng chữ mờ là câu hỏi gợi ý; bên dưới có danh sách các ý cần nhắc tới.',
    'Viết theo thứ tự: em thấy gì trong bảng, vì sao như vậy, điều gì có thể gây sai số.'
  ]),
  mk('report', 'report', 'Làm kiểm tra cuối giờ, nộp báo cáo', 'Bấm "Nộp bài", làm bài kiểm tra cuối giờ rồi xác nhận nộp và in phiếu A4.', 'ui:report', { kind: 'phase', phase: 'report' }, [
    'So mức tiến bộ của em với đầu giờ và hoàn thành phiếu báo cáo.',
    'Nút "Nộp bài" ở cuối thẻ Kết quả; danh sách màu vàng phía trên cho biết còn thiếu gì.',
    'Bấm "Nộp bài", trả lời các câu hỏi, chấm sao khảo sát, bấm "Xác nhận nộp bài" rồi "In / Lưu PDF".'
  ])
];

const numbered = (list: Draft[]): GuidedStep[] => list.map((s, i) => ({ ...s, order: i + 1 }));

/** Ghép các bước thí nghiệm riêng của bài với phần chung. `ppe` = bài có yêu cầu bảo hộ */
const lesson = (ppe: boolean, lab: Draft[], think: string): GuidedStep[] => numbered([PRETEST, ...(ppe ? [PPE] : []), ...lab, result(think), ...CLOSING]);

/* ---------------------------------- Dữ liệu 24 bài ---------------------------------- */

export const GUIDED_STEPS: Readonly<Record<string, GuidedStep[]>> = {
  /* ----- Vật lí ----- */
  'vl10-toc-do-cong-quang-dien': lesson(
    false,
    [
      tap('s1', 'timer', 'Bật đồng hồ đo thời gian', 'Chạm đồng hồ MC964 để bật và xem chế độ đo.', 'đồng hồ MC964', 'Cần một đồng hồ đo được khoảng thời gian rất ngắn.', 'Đồng hồ MC964 là hộp có màn hình số đặt trên bàn.'),
      tap('s2', 'release', 'Giữ viên bi bằng nam châm điện', 'Chạm nam châm điện N để giữ bi ở đầu máng.', 'nam châm điện N', 'Bi phải xuất phát từ cùng một chỗ, không bị đẩy tay.', 'Nam châm điện N nằm ở đầu cao của máng nghiêng.'),
      tune('s3', 'xF', 'Đặt hai cổng quang điện', 'Đặt cổng E trước, cổng F sau rồi đọc quãng đường trên thước.', 'Quãng đường giữa hai cổng phải biết rõ thì mới tính được tốc độ.', 'Thanh trượt "Vị trí cổng E", "Vị trí cổng F" ở bảng điều khiển; cũng kéo được cổng dọc máng.'),
      tap('s4', 'ball', 'Thả bi và đọc đồng hồ', 'Chạm viên bi để thả, nhìn đồng hồ khi bi qua cổng.', 'viên bi', 'Đo thời gian bi đi qua đoạn đường đã chọn.', 'Viên bi đang được giữ ở đầu máng, cạnh nam châm điện.'),
      commit('ball'),
      repeat('s5', 'ball', 3, 'Giữ nguyên bố trí và đo đủ ba lần.', 'Đo lặp để giảm sai số ngẫu nhiên.', 'Vẫn là viên bi; không đụng vào cổng E, F và góc nghiêng.')
    ],
    'Xem chế độ MODE của lần đo cuối để biết bi đã đi quãng đường nào, và nhớ đổi cm sang m.'
  ),
  'vl10-gia-toc-roi-tu-do': lesson(
    false,
    [
      tap('s1', 'timer', 'Bật đồng hồ MODE A ↔ B', 'Chạm đồng hồ để đo thời gian rơi giữa hai cổng.', 'đồng hồ', 'Cần đo thời gian rơi từ cổng E tới cổng F.', 'Đồng hồ là hộp có màn hình số đặt cạnh giá đỡ.'),
      tap('s2', 'release', 'Hút trụ thép vào nam châm', 'Chạm nam châm điện N để giữ trụ thép.', 'nam châm điện N', 'Trụ phải rơi từ trạng thái đứng yên.', 'Nam châm điện N nằm ở đỉnh giá thẳng đứng.'),
      tune('s3', 's', 'Chọn quãng đường rơi', 'Chọn quãng đường s và giữ cổng E sát đáy trụ thép.', 'Công thức rơi tự do cần biết quãng đường s, vật bắt đầu rơi đúng lúc đồng hồ chạy.', 'Thanh trượt "Quãng đường s"; thanh "Cổng E thấp hơn đáy trụ thép" để ở mức nhỏ nhất.'),
      tap('s4', 'ball', 'Thả trụ thép, đọc thời gian', 'Chạm trụ thép để ngắt điện cho trụ rơi.', 'trụ thép', 'Đo thời gian rơi trên quãng đường s.', 'Trụ thép đang treo dưới nam châm điện.'),
      commit('ball'),
      repeat('s5', 'ball', 5, 'Đo đủ năm lần rồi xem cột giá trị tính cho từng lần.', 'Thời gian rơi rất ngắn nên phải đo nhiều lần để giảm sai số.', 'Vẫn là trụ thép dưới nam châm; giữ nguyên vị trí hai cổng.')
    ],
    'Tính riêng cho từng lần đo trước, rồi mới lấy trung bình; quãng đường phải đổi sang mét.'
  ),
  'vl10-dinh-luat-2-newton': lesson(
    false,
    [
      tap('s1', 'timer', 'Bật bơm đệm khí', 'Chạm đồng hồ hiện số cạnh máy bơm để bật bơm khí và đồng hồ.', 'đồng hồ hiện số', 'Giảm ma sát để lực kéo gần như là hợp lực tác dụng lên xe.', 'Đồng hồ hiện số là hộp có màn hình số, đặt sát máy bơm phía trước băng đệm khí.'),
      drag('s2', 'gate-slot', 'Đặt cổng quang điện', 'Kéo cổng quang điện tới điểm gắn trên băng.', 'cổng quang điện', 'Cổng cho biết lúc xe đi hết quãng đường s.', 'Cổng hình chữ U đang để ngoài băng; điểm gắn nằm dọc đường xe chạy.'),
      tune('s3', 'F', 'Chọn lực kéo và gia trọng', 'Chọn lực kéo F và khối lượng gia trọng m cho lần đo này.', 'Muốn thấy gia tốc phụ thuộc gì, phải biết rõ lực và khối lượng.', 'Các thanh trượt "Lực kéo F" và "Gia trọng thêm m" ở bảng điều khiển.'),
      tap('s4', 'ball', 'Thả xe và đọc thời gian', 'Chạm xe trượt để xe bắt đầu chạy.', 'xe trượt', 'Từ thời gian đi hết s sẽ tính được gia tốc.', 'Xe trượt đang đứng ở đầu băng đệm khí.'),
      commit('ball'),
      repeat('s5', 'ball', 4, 'Đo ít nhất bốn lần, có thay đổi lực kéo hoặc gia trọng.', 'Nhiều bố trí khác nhau giúp kiểm tra cùng một quy luật.', 'Đổi "Lực kéo F" hoặc "Gia trọng thêm m", mỗi lần chỉ một thứ, rồi thả xe lại.', { vary: { keys: ['F', 'm'], min: 2 } })
    ],
    'Tìm gia tốc từ s và t trước, sau đó dùng định luật 2 Newton; khối lượng gia trọng phải trừ ra và đổi sang kg.'
  ),
  'vl10-suat-dien-dong-pin': lesson(
    false,
    [
      drag('s1', 'voltmeter-slot', 'Mắc vôn kế song song với pin', 'Kéo vôn kế vào hai cực của pin.', 'vôn kế', 'Vôn kế đo hiệu điện thế giữa hai cực pin.', 'Vôn kế có chữ V trên mặt; điểm gắn nằm ngay ở pin.'),
      tap('s2', 'ammeter', 'Kiểm tra ampe kế', 'Chạm ampe kế để kiểm tra cách mắc nối tiếp.', 'ampe kế', 'Ampe kế phải cho toàn bộ dòng điện đi qua nó.', 'Ampe kế có chữ A trên mặt, nằm trên đường dây của mạch.'),
      tune('s3', 'R', 'Đặt biến trở ở giá trị lớn', 'Đặt biến trở R ở giá trị lớn trước khi đóng mạch.', 'Dòng điện ban đầu phải nhỏ để pin không bị nóng.', 'Thanh trượt "Biến trở R" ở bảng điều khiển.'),
      tap('s4', 'switch', 'Đóng khóa K, đọc I và U', 'Chạm khóa K để đóng mạch rồi đọc hai đồng hồ.', 'khóa K', 'Lấy một cặp số chỉ I và U cùng lúc.', 'Khóa K là công tắc nằm trên mạch điện.'),
      commit('switch'),
      repeat('s5', 'switch', 5, 'Đo ít nhất năm giá trị R, trải từ 20 Ω xuống cỡ một, hai ôm, để có đủ cặp I, U.', 'Các điểm phải cách xa nhau trên đồ thị thì độ dốc của đường thẳng U theo I mới đáng tin.', 'Giảm dần "Biến trở R" trước mỗi lần đóng khóa K; điện trở bảo vệ R₀ giữ cho mạch an toàn khi R nhỏ.', { title: 'Đo với nhiều giá trị biến trở', vary: { keys: ['R'], min: 5 } })
    ],
    'Nhìn đồ thị U theo I ở thẻ Bảng số liệu: độ dốc của đường thẳng liên quan tới đại lượng cần tìm.'
  ),
  'vl10-tong-hop-luc': lesson(
    false,
    [
      drag('s1', 'scale-slot', 'Móc lực kế vào hệ', 'Kéo lực kế vào điểm gắn trên bảng.', 'lực kế', 'Lực kế cho biết độ lớn của từng lực.', 'Lực kế là ống có vạch chia, đang để cạnh bảng.'),
      tap('s2', 'ring', 'Đánh dấu điểm đặt O', 'Chạm vòng dây để đánh dấu vị trí O.', 'vòng dây', 'Hợp lực phải kéo vòng dây về đúng vị trí mà hai lực đã kéo tới.', 'Vòng dây nhỏ nằm ở chỗ các sợi dây gặp nhau.'),
      tune('s3', 'F1', 'Chọn hai lực và góc', 'Chọn độ lớn hai lực và góc, mỗi lần chỉ đổi một thứ.', 'Biết rõ hai lực thành phần trước khi đo hợp lực.', 'Các thanh trượt F₁, F₂ và góc α (hoặc khoảng cách AB) ở bảng điều khiển.'),
      tap('s4', 'board', 'Đo hợp lực', 'Chạm bảng để thay hai lực bằng một lực kế.', 'bảng thí nghiệm', 'Tìm một lực có tác dụng giống hệt hai lực ban đầu.', 'Bảng là tấm phẳng lớn phía sau các lực kế.'),
      commit('board'),
      repeat('s5', 'board', 4, 'Đo ít nhất bốn lần và thử cả hai loại hệ lực.', 'So sánh quy tắc tổng hợp của hai loại hệ lực.', 'Đổi ô "Loại hệ lực" giữa Đồng quy và Song song cùng chiều.', { title: 'Đo cả hai loại hệ lực', vary: { keys: ['mode'], min: 2 } })
    ],
    'Lấy trung bình F đo được của các lần cùng thông số với lần đo cuối; F lí thuyết chỉ dùng để so sánh bằng độ lệch δ.'
  ),
  'vl10-dong-luong-va-cham': lesson(
    false,
    [
      tap('s1', 'pump', 'Bật bơm đệm khí', 'Chạm bơm nén khí để nâng xe khỏi băng.', 'bơm nén khí', 'Bỏ bớt ma sát để hệ hai xe gần như kín.', 'Bơm đặt trên bàn, cạnh băng đệm khí.'),
      drag('s2', 'gate-slot', 'Đặt cổng quang điện 2', 'Kéo cổng quang điện 2 vào điểm gắn trên băng.', 'cổng quang điện 2', 'Cần đo tốc độ của xe cả trước và sau va chạm.', 'Cổng hình chữ U còn để ngoài băng.'),
      tune('s3', 'type', 'Chọn loại va chạm, khối lượng', 'Chọn loại va chạm, khối lượng và mức đẩy hai xe.', 'Xác định rõ điều kiện trước va chạm.', 'Ô "Loại va chạm" và các thanh trượt khối lượng, mức đẩy ở bảng điều khiển.'),
      tap('s4', 'launcher', 'Đẩy xe, đọc thời gian', 'Chạm bộ đẩy để xe 1 chạy vào xe 2.', 'bộ đẩy', 'Lấy thời gian chắn cổng để tính tốc độ từng xe.', 'Bộ đẩy nằm ở đầu băng, phía sau xe 1.'),
      commit('launcher'),
      repeat('s5', 'launcher', 4, 'Đo ít nhất bốn lần, đủ cả va chạm mềm và đàn hồi.', 'Kiểm tra quy luật có đúng cho mọi loại va chạm không.', 'Đổi ô "Loại va chạm" rồi đẩy xe lại.', { title: 'Đo cả hai loại va chạm', vary: { keys: ['type'], min: 2 } })
    ],
    'Chỉ dùng số liệu TRƯỚC va chạm của lần đo cuối; đổi khối lượng sang kg trước khi nhân.'
  ),
  'vl10-luc-can-luc-nang': lesson(
    true,
    [
      tap('s1', 'tube', 'Quan sát ống chất lỏng', 'Chạm ống thủy tinh để xem ba vạch A, B, C.', 'ống thủy tinh', 'Hiểu vật sẽ được bấm giờ ở những vạch nào.', 'Ống thủy tinh cao, trong suốt, chứa chất lỏng.'),
      tap('s2', 'dynamometer', 'Chỉnh lực kế về số 0', 'Chạm lực kế để đưa kim về vạch 0.', 'lực kế', 'Lực kế lệch 0 thì mọi số đọc sau đều sai.', 'Lực kế treo trên giá, cạnh ống chất lỏng.'),
      tune('s3', 'mode', 'Chọn phép đo và vật', 'Chọn phép đo, chất lỏng và vật em muốn khảo sát.', 'Muốn đo tốc độ giới hạn thì vật phải kịp rơi đều trước vạch A.', 'Ô "Phép đo", "Chất lỏng", "Vật liệu của vật" và thanh trượt vạch A ở bảng điều khiển.'),
      tap('s4', 'ball', 'Thả vật và đọc số liệu', 'Chạm vật để thả rơi hoặc nhúng vào chất lỏng.', 'vật', 'Lấy thời gian qua hai đoạn bằng nhau, hoặc số chỉ lực kế.', 'Vật nằm phía trên mặt thoáng của chất lỏng.'),
      commit('ball'),
      repeat('s5', 'ball', 3, 'Đo ít nhất ba lần rơi với cùng một bố trí.', 'Chỉ lấy tốc độ giới hạn khi hai đoạn rơi mất thời gian gần bằng nhau.', 'So hai cột thời gian trong bảng; nếu lệch nhiều, hạ vạch A thấp hơn.', { only: { key: 'mode', value: 0 } })
    ],
    'Kiểm tra hai thời gian trong bảng đã gần bằng nhau chưa; quãng đường tính bằng cm theo đơn vị của ô kết quả.'
  ),

  /* ----- Hóa học ----- */
  'hh10-toc-do-thiosulfate': lesson(
    true,
    [
      tap('s1', 'reagent-a', 'Kiểm tra lọ sodium thiosulfate', 'Chạm lọ sodium thiosulfate để kiểm tra trước khi dùng.', 'lọ sodium thiosulfate', 'Dùng đúng hóa chất, đúng nồng độ.', 'Lọ có nhãn Na₂S₂O₃ đặt trên bàn.'),
      drag('s2', 'beaker-slot', 'Đặt cốc lên dấu X', 'Kéo cốc vào tờ giấy có dấu X.', 'cốc thủy tinh', 'Dấu X biến mất là mốc để dừng đồng hồ.', 'Cốc đang để ngoài tờ giấy; điểm gắn ở ngay trên dấu X.'),
      tune('s3', 'T', 'Chọn nồng độ và nhiệt độ', 'Chọn nồng độ và nhiệt độ cho lần đo này.', 'Ghi rõ điều kiện để so sánh được giữa các lần đo.', 'Thanh trượt "Nồng độ Na₂S₂O₃" và "Nhiệt độ" ở bảng điều khiển.'),
      tap('s4', 'reagent-b', 'Rót acid và bấm giờ', 'Chạm chai sulfuric acid để rót và bắt đầu tính giờ.', 'chai sulfuric acid', 'Thời gian tới lúc mất dấu X cho biết phản ứng nhanh hay chậm.', 'Chai có nhãn H₂SO₄ đặt cạnh cốc.'),
      commit('reagent-b'),
      repeat('s5', 'reagent-b', 4, 'Giữ nguyên nồng độ và đo ở ít nhất hai nhiệt độ khác nhau.', 'Muốn biết ảnh hưởng của nhiệt độ thì chỉ được đổi nhiệt độ.', 'Chỉ kéo thanh "Nhiệt độ", không đụng vào "Nồng độ Na₂S₂O₃".', { title: 'Đo ở nhiều nhiệt độ', vary: { keys: ['T'], min: 2 } })
    ],
    'So thời gian ở hai nhiệt độ khi nồng độ như nhau; phản ứng nhanh hơn thì thời gian ngắn hơn.'
  ),
  'hh10-xuc-tac-hydrogen-peroxide': lesson(
    true,
    [
      tap('s1', 'reagent-a', 'Kiểm tra lọ hydrogen peroxide', 'Chạm lọ hydrogen peroxide để kiểm tra trước khi dùng.', 'lọ hydrogen peroxide', 'Biết chất sẽ bị phân hủy trong thí nghiệm.', 'Lọ có nhãn H₂O₂ đặt trên bàn.'),
      drag('s2', 'beaker-slot', 'Lắp bình với xi lanh', 'Kéo bình tam giác vào giá nối với xi lanh.', 'bình tam giác', 'Khí sinh ra phải đi hết vào xi lanh thì số đo mới đúng.', 'Bình tam giác đang để cạnh giá; điểm gắn nằm gần xi lanh thu khí.'),
      tune('s3', 'catalyst', 'Chọn xúc tác và thời gian', 'Chọn loại xúc tác, thể tích dung dịch và thời gian thu khí.', 'Xác định điều kiện của lần đo trước khi cho xúc tác vào.', 'Ô "Xúc tác" và các thanh trượt thể tích, thời gian ở bảng điều khiển.'),
      tap('s4', 'catalyst', 'Cho xúc tác, đo khí', 'Chạm lọ xúc tác rồi đọc thể tích khí trên xi lanh.', 'lọ xúc tác', 'Đo lượng oxygen thoát ra trong thời gian đã chọn.', 'Lọ xúc tác là lọ nhỏ đặt cạnh bình phản ứng.'),
      commit('catalyst'),
      repeat('s5', 'catalyst', 3, 'Đo với ít nhất hai loại xúc tác khác nhau.', 'So sánh mới thấy được vai trò của chất xúc tác.', 'Đổi ô "Xúc tác", giữ nguyên thể tích và thời gian.', { title: 'So sánh các loại xúc tác', vary: { keys: ['catalyst'], min: 2 } })
    ],
    'Chỉ dùng lần đo mà khí đã ngừng thoát ra; nhớ tỉ lệ mol trong phương trình và đổi mL sang L.'
  ),
  'hh10-chuan-do-permanganate': lesson(
    true,
    [
      tap('s1', 'acid-bottle', 'Kiểm tra chai sulfuric acid', 'Chạm chai sulfuric acid để kiểm tra trước khi dùng.', 'chai sulfuric acid', 'Phản ứng chuẩn độ này cần môi trường acid.', 'Chai có nhãn H₂SO₄ đặt cạnh giá burette.'),
      drag('s2', 'flask-slot', 'Đặt bình nón dưới burette', 'Kéo bình nón vào ngay dưới khóa burette.', 'bình nón', 'Từng giọt từ burette phải rơi đúng vào bình.', 'Bình nón chứa dung dịch FeSO₄ đang để cạnh giá.'),
      tune('s3', 'acid', 'Thêm sulfuric acid', 'Chọn thể tích sulfuric acid cho vào bình nón.', 'Thiếu acid thì sản phẩm khử khác đi, dung dịch bị vẩn nâu.', 'Thanh trượt "Thể tích H₂SO₄ 1 M thêm vào" ở bảng điều khiển.'),
      tap('s4', 'stopcock', 'Mở khóa, nhỏ thuốc tím', 'Tăng dần thể tích KMnO₄ rồi chạm khóa burette để ghi số đọc.', 'khóa burette', 'Tìm lúc dung dịch vừa chuyển màu bền, không nhỏ quá.', 'Khóa nằm ở đầu dưới burette; thanh trượt "Thể tích KMnO₄ đã nhỏ" ở bảng điều khiển.'),
      mk('commit', 'simulate', 'Dừng đúng điểm cuối rồi ghi', 'Nhỏ thêm từng chút tới khi dung dịch hồng nhạt bền rồi ghi vào bảng.', 'param:added', { kind: 'trials', min: 1 }, [
        'Điểm cuối là lúc giọt thuốc tím dư đầu tiên giữ được màu hồng nhạt.',
        'Nhìn màu dung dịch trong bình nón và thanh trượt "Thể tích KMnO₄ đã nhỏ".',
        'Chưa hồng: bấm "Bỏ lần này", tăng thể tích một chút rồi đo lại; hồng đậm là đã nhỏ quá, làm lại lần chuẩn độ này từ đầu. Đạt thì bấm "Ghi vào bảng".'
      ]),
      repeat('s5', 'stopcock', 3, 'Lặp lại tới khi có ba lần đạt điểm cuối.', 'Các lần chuẩn độ phải sát nhau thì kết quả mới tin được.', 'Giữ nguyên thể tích acid; chỉ chỉnh "Thể tích KMnO₄ đã nhỏ".', { title: 'Chuẩn độ lặp lại ba lần' })
    ],
    'Lấy thể tích trung bình của các lần đạt điểm cuối, rồi nghĩ tới số electron mỗi chất nhường và nhận.'
  ),
  'hh10-enthalpy-zn-cuso4': lesson(
    true,
    [
      tap('s1', 'reagent-a', 'Kiểm tra lọ hóa chất đầu tiên', 'Chạm lọ hóa chất đang sáng để kiểm tra trước khi dùng.', 'lọ hóa chất', 'Biết chất nào đã có sẵn trong nhiệt lượng kế.', 'Lọ có nhãn đặt trên bàn, cạnh cốc xốp.'),
      drag('s2', 'beaker-slot', 'Đặt cốc nhiệt lượng kế', 'Kéo cốc xốp vào vị trí có nhiệt kế.', 'cốc xốp', 'Cốc xốp cách nhiệt nên nhiệt ít thất thoát ra ngoài.', 'Cốc xốp đang để ngoài; điểm gắn nằm ở giữa bàn.'),
      tune('s3', 'rxn', 'Chọn quá trình và lượng chất', 'Chọn quá trình, nồng độ và thể tích rồi đọc nhiệt độ đầu.', 'Muốn tính nhiệt của phản ứng phải biết lượng chất đã phản ứng.', 'Ô "Quá trình", thanh trượt nồng độ và thể tích ở bảng điều khiển; nhiệt độ đầu xem trên nhiệt kế.'),
      tap('s4', 'reagent-b', 'Trộn và đọc nhiệt độ cuối', 'Chạm lọ chất thêm vào để trộn rồi theo dõi nhiệt kế.', 'lọ chất thêm vào', 'So nhiệt độ trước và sau để biết phản ứng tỏa hay thu nhiệt.', 'Lọ chất thêm vào đặt cạnh cốc nhiệt lượng kế.'),
      commit('reagent-b'),
      repeat('s5', 'reagent-b', 3, 'Đo thêm, gồm một quá trình làm nóng và một quá trình làm lạnh dung dịch.', 'Thấy được cả phản ứng tỏa nhiệt lẫn quá trình thu nhiệt.', 'Đổi ô "Quá trình" rồi xem nhiệt độ cuối cao hơn hay thấp hơn nhiệt độ đầu.', { title: 'Đo thêm quá trình khác', vary: { keys: ['rxn'], min: 2 } })
    ],
    'Dùng lần đo cuối: tính nhiệt lượng từ độ thay đổi nhiệt độ, chia cho số mol, rồi xét dấu theo nóng lên hay lạnh đi.'
  ),
  'hh10-lien-ket-cong-hoa-tri': lesson(
    false,
    [
      tap('s1', 'atom', 'Quan sát mô hình phân tử', 'Chạm bệ mô hình rồi xoay để xem các cặp electron dùng chung.', 'bệ mô hình', 'Nhận ra nguyên tử nào góp electron vào liên kết.', 'Bệ nằm ngay dưới mô hình phân tử.'),
      tune('s2', 'mol', 'Chọn phân tử khảo sát', 'Chọn một phân tử hoặc ion trong danh sách.', 'Mỗi phân tử cho một trường hợp liên kết để so sánh.', 'Danh sách "Phân tử / ion" ở bảng điều khiển.'),
      tap('s3', 'molecule', 'Ghi độ âm điện', 'Chạm mô hình phân tử để đọc độ âm điện và số liên kết.', 'mô hình phân tử', 'Có số liệu để xếp loại liên kết.', 'Các quả cầu nối với nhau phía trên bệ.'),
      commit('molecule'),
      repeat('s4', 'molecule', 5, 'Ghi ít nhất năm phân tử khác nhau rồi so sánh.', 'Nhiều phân tử khác nhau mới thấy quy luật phân cực.', 'Đổi "Phân tử / ion" trước mỗi lần ghi.', { title: 'Khảo sát thêm các phân tử', vary: { keys: ['mol'], min: 5 } })
    ],
    'Đọc hai độ âm điện ở dòng cuối của bảng; kết quả là độ lớn nên không mang dấu âm.'
  ),
  'hh10-oxi-hoa-khu': lesson(
    false,
    [
      tap('s1', 'atom', 'Quan sát electron nhường, nhận', 'Chạm bệ mô hình để xem electron chuyển giữa các nguyên tử.', 'bệ mô hình', 'Thấy được chất nào nhường, chất nào nhận electron.', 'Bệ nằm ngay dưới mô hình.'),
      pick('stage', 'stage', [1, 2, 3, 4], 's2', 'Mở từng bước cân bằng', 'Chuyển "Bước hướng dẫn cân bằng" để xem cách xác định số oxi hóa.', 'Đi theo trình tự: số oxi hóa, chất khử và chất oxi hóa, rồi thăng bằng electron.', 'Ô "Bước hướng dẫn cân bằng" ở bảng điều khiển.', 'Chọn mục "Số oxi hóa" trước, tự làm ra nháp rồi mới chuyển sang mục kế tiếp.'),
      tune('s2', 'rxn', 'Chọn phản ứng khảo sát', 'Chọn một phản ứng và tự cân bằng ra nháp.', 'Tự cân bằng trước rồi đối chiếu sẽ nhớ lâu hơn.', 'Danh sách "Phản ứng" ở bảng điều khiển.'),
      tap('s3', 'molecule', 'Ghi sự đổi số oxi hóa', 'Chạm mô hình để ghi số oxi hóa trước và sau.', 'mô hình', 'Có số liệu về số electron nhường và nhận.', 'Các quả cầu nguyên tử phía trên bệ.'),
      commit('molecule'),
      repeat('s4', 'molecule', 3, 'Ghi ít nhất ba phản ứng khác nhau.', 'Luyện phương pháp thăng bằng electron với nhiều phản ứng.', 'Đổi ô "Phản ứng" trước mỗi lần ghi.', { title: 'Khảo sát thêm phản ứng khác', vary: { keys: ['rxn'], min: 3 } })
    ],
    'Lấy phản ứng ở lần ghi cuối; cộng hệ số của cả hai vế và đừng quên những chất không ghi hệ số.'
  ),
  'hh10-cac-yeu-to-toc-do': lesson(
    true,
    [
      tap('s1', 'reagent-a', 'Kiểm tra lọ hóa chất', 'Chạm lọ dung dịch để kiểm tra trước khi dùng.', 'lọ dung dịch', 'Dùng đúng hóa chất cho hệ phản ứng đã chọn.', 'Lọ có nhãn đặt trên bàn, cạnh bình phản ứng.'),
      drag('s2', 'beaker-slot', 'Lắp bình phản ứng', 'Kéo bình vào vị trí nối với xi lanh thu khí.', 'bình phản ứng', 'Bình phải kín với xi lanh để theo dõi phản ứng.', 'Bình đang để ngoài; điểm gắn nằm gần xi lanh thu khí.'),
      tune('s3', 'system', 'Chọn hệ và một yếu tố', 'Chọn hệ phản ứng và yếu tố em muốn khảo sát.', 'Chỉ đổi một yếu tố thì mới biết yếu tố nào làm tốc độ thay đổi.', 'Ô "Hệ phản ứng" và các thông số bên dưới ở bảng điều khiển.'),
      tap('s4', 'catalyst', 'Tiến hành và ghi nhận', 'Chạm lọ chất rắn hoặc xúc tác để bắt đầu phản ứng.', 'lọ chất rắn', 'Đo độ biến thiên nồng độ trong khoảng thời gian đã chọn.', 'Lọ nhỏ đặt cạnh bình phản ứng.'),
      commit('catalyst'),
      repeat('s5', 'catalyst', 5, 'Ghi ít nhất năm lần, mỗi lần chỉ đổi một yếu tố.', 'So từng cặp lần đo để rút ra ảnh hưởng của mỗi yếu tố.', 'Đổi nồng độ, nhiệt độ, kích thước hạt hoặc xúc tác, mỗi lần một thứ.', { title: 'Khảo sát thêm các yếu tố', vary: { keys: ['C', 'T', 'area', 'cat', 'P'], min: 2 } })
    ],
    'Dùng độ biến thiên nồng độ và khoảng thời gian của lần đo cuối, chú ý đơn vị ghi ở ô kết quả.'
  ),
  'hh10-nhom-halogen': lesson(
    true,
    [
      tap('s1', 'reagent-a', 'Kiểm tra lọ silver nitrate', 'Chạm lọ silver nitrate để kiểm tra trước khi dùng.', 'lọ silver nitrate', 'Silver nitrate là thuốc thử để phân biệt các ion halide.', 'Lọ có nhãn AgNO₃ đặt trên bàn.'),
      drag('s2', 'beaker-slot', 'Đặt giá ống nghiệm', 'Kéo giá ống nghiệm vào điểm gắn giữa bàn.', 'giá ống nghiệm', 'Mỗi mẫu thử cần một ống nghiệm sạch.', 'Giá ống nghiệm đang để ở một bên bàn.'),
      tune('s3', 'sample', 'Chọn lọ cần thử', 'Chọn một lọ mất nhãn và tra cứu các halogen.', 'Biết màu kết tủa của từng halide thì mới đối chiếu được.', 'Ô "Lọ mất nhãn" và "Tra cứu halogen" ở bảng điều khiển.'),
      tap('s4', 'reagent-b', 'Nhỏ thuốc thử, quan sát', 'Chạm lọ mẫu để nhỏ thuốc thử rồi nhìn màu kết tủa.', 'lọ mẫu', 'Màu kết tủa là dấu hiệu nhận biết ion.', 'Lọ mẫu đặt cạnh giá ống nghiệm.'),
      commit('reagent-b'),
      repeat('s5', 'reagent-b', 4, 'Thử đủ bốn lọ A, B, C và D.', 'Thử hết mới loại trừ và gọi tên chắc chắn được.', 'Đổi ô "Lọ mất nhãn" trước mỗi lần thử; xem lọ đã thử trong bảng.', { title: 'Thử đủ bốn lọ', vary: { keys: ['sample'], min: 4 } })
    ],
    'Xem hiện tượng của lọ C trong bảng, đối chiếu với mục "Tra cứu halogen", rồi tìm số hiệu trong bảng tuần hoàn.'
  ),

  /* ----- Sinh học ----- */
  'sh10-quan-sat-te-bao': lesson(
    true,
    [
      drag('s1', 'stage-slot', 'Đặt tiêu bản lên bàn kính', 'Kéo tiêu bản vào giữa bàn kính.', 'tiêu bản', 'Mẫu phải nằm đúng dưới vật kính.', 'Tiêu bản là tấm kính mỏng để cạnh kính hiển vi.'),
      tap('s2', 'light', 'Bật nguồn sáng', 'Chạm đèn của kính hiển vi để chiếu sáng mẫu.', 'đèn', 'Có ánh sáng truyền qua mẫu thì mới thấy tế bào.', 'Đèn nằm ở đế kính, phía dưới bàn kính.'),
      pick('objective', 'objective', [1], 's3', 'Chuyển sang vật kính 10×', 'Chọn vật kính 10× để thấy rõ từng tế bào.', 'Tìm mẫu ở độ phóng đại vừa phải trước khi phóng to thêm.', 'Ô "Vật kính" ở bảng điều khiển.', 'Bấm nút 10× ở ô "Vật kính"; ảnh trong thị kính sẽ đổi theo.'),
      tune('s3', 'focus', 'Lấy nét cho ảnh rõ', 'Vặn ốc vi cấp tới khi đường viền tế bào sắc nét.', 'Ảnh nhòe làm số đo kích thước bị lệch.', 'Thanh trượt "Ốc vi cấp (lấy nét)" ở bảng điều khiển.'),
      tap('s4', 'fine-knob', 'Đo kích thước ảnh', 'Chạm ốc vi cấp để đo ảnh tế bào bằng thước trắc vi.', 'ốc vi cấp', 'Có kích thước ảnh rồi mới suy ra kích thước thật.', 'Ốc vi cấp là núm xoay ở thân kính hiển vi.'),
      commit('fine-knob'),
      repeat('s5', 'fine-knob', 3, 'Đo mẫu vảy hành ít nhất ba lần.', 'Các tế bào không dài bằng nhau nên cần lấy trung bình.', 'Ô "Mẫu" để ở Vảy hành khi đo; chỉ các lần đo mẫu này được dùng để tính.', { title: 'Đo lặp mẫu vảy hành', only: { key: 'specimen', value: 1 } }),
      mk('specimens', 'simulate', 'Quan sát hai mẫu còn lại', 'Đổi mẫu, đo và ghi ít nhất một lần cho mỗi mẫu còn lại.', 'param:specimen', { kind: 'trials', min: 3, vary: { keys: ['specimen'], min: 3 } }, [
        'So sánh tế bào nhân sơ với tế bào nhân thực.',
        'Ô "Mẫu" ở bảng điều khiển có ba lựa chọn; mẫu nhỏ cần vật kính lớn hơn.',
        'Chọn mẫu khác, lấy nét lại, bấm "Đo thêm lần nữa" rồi "Ghi vào bảng".'
      ])
    ],
    'Chỉ lấy các lần đo mẫu vảy hành; kích thước thật nhỏ hơn ảnh đúng bằng số lần phóng đại, nhớ đổi mm sang µm.'
  ),
  'sh10-co-nguyen-sinh': lesson(
    true,
    [
      drag('s1', 'stage-slot', 'Đặt tiêu bản biểu bì hành', 'Kéo tiêu bản lên bàn kính hiển vi.', 'tiêu bản', 'Lớp biểu bì hành tím có màu nên dễ thấy chất nguyên sinh.', 'Tiêu bản là tấm kính mỏng để cạnh kính hiển vi.'),
      tap('s2', 'light', 'Bật đèn, quan sát tế bào', 'Chạm đèn để xem tế bào lúc bình thường.', 'đèn', 'Phải biết tế bào bình thường trông ra sao để so sánh.', 'Đèn nằm ở đế kính, phía dưới bàn kính.'),
      tune('s3', 'C', 'Chọn nồng độ và thời gian', 'Chọn nồng độ sucrose và thời gian ngâm đủ lâu.', 'Nước cần thời gian để đi qua màng tế bào.', 'Thanh trượt "Nồng độ dung dịch sucrose" và "Thời gian ngâm" ở bảng điều khiển.'),
      tap('s4', 'dropper', 'Nhỏ dung dịch, đếm tế bào', 'Chạm ống nhỏ giọt rồi đếm tế bào co nguyên sinh.', 'ống nhỏ giọt', 'Tỉ lệ tế bào co cho biết môi trường ưu trương hay không.', 'Ống nhỏ giọt đặt cạnh kính hiển vi.'),
      commit('dropper'),
      repeat('s5', 'dropper', 5, 'Đo ít nhất năm nồng độ khác nhau, giữ nguyên thời gian ngâm.', 'Tìm khoảng nồng độ mà tế bào bắt đầu co.', 'Chỉ kéo thanh "Nồng độ dung dịch sucrose", có một lần dùng nước cất.', { title: 'Đo nhiều nồng độ khác nhau', vary: { keys: ['C'], min: 5 } })
    ],
    'Xem biểu đồ tỉ lệ tế bào co theo nồng độ và tìm chỗ khoảng một nửa số tế bào bị co.'
  ),
  'sh10-enzyme-amylase': lesson(
    true,
    [
      tap('s1', 'reagent-a', 'Kiểm tra lọ thuốc thử iodine', 'Chạm lọ đang sáng để kiểm tra nhãn trước khi dùng.', 'lọ', 'Iodine cho biết còn tinh bột hay không.', 'Lọ có nhãn đặt trên bàn, cạnh giá ống nghiệm.'),
      drag('s2', 'beaker-slot', 'Đặt ống nghiệm vào bể', 'Kéo giá ống nghiệm vào bể ổn nhiệt.', 'giá ống nghiệm', 'Enzyme phải làm việc ở đúng nhiệt độ cần khảo sát.', 'Giá ống nghiệm đang để cạnh bể ổn nhiệt.'),
      tune('s3', 'T', 'Chọn nhiệt độ và pH', 'Chọn nhiệt độ bể và giữ pH trung tính.', 'Khảo sát nhiệt độ thì pH phải giữ nguyên.', 'Thanh trượt "Nhiệt độ bể ổn nhiệt" và "pH dung dịch đệm" ở bảng điều khiển.'),
      tap('s4', 'reagent-b', 'Thêm amylase, thử iodine', 'Chạm lọ amylase rồi theo dõi màu xanh tím mất dần.', 'lọ amylase', 'Màu mất càng nhanh thì enzyme hoạt động càng mạnh.', 'Lọ amylase đặt cạnh bể ổn nhiệt.'),
      commit('reagent-b'),
      repeat('s5', 'reagent-b', 5, 'Đo ít nhất năm nhiệt độ, trải từ thấp tới cao.', 'Có đủ điểm ở cả hai phía thì mới thấy đỉnh của đồ thị.', 'Chỉ kéo "Nhiệt độ bể ổn nhiệt"; sau lượt đầu, đo dày hơn quanh chỗ nhanh nhất.', { title: 'Đo ở nhiều nhiệt độ', vary: { keys: ['T'], min: 5 } })
    ],
    'Tìm nhiệt độ có thời gian ngắn nhất trong bảng, rồi xem đỉnh đồ thị nằm lệch về phía nào.'
  ),
  'sh10-chi-so-nguyen-phan': lesson(
    true,
    [
      tap('s1', 'dropper', 'Cố định và nhuộm mẫu', 'Chạm ống nhỏ giọt để cố định rồi nhuộm mẫu.', 'ống nhỏ giọt', 'Nhuộm màu làm nhiễm sắc thể hiện rõ.', 'Ống nhỏ giọt đặt cạnh kính hiển vi.'),
      drag('s2', 'stage-slot', 'Đặt tiêu bản lên bàn kính', 'Kéo tiêu bản vào giữa bàn kính.', 'tiêu bản', 'Mẫu phải nằm đúng dưới vật kính.', 'Tiêu bản là tấm kính mỏng để cạnh kính hiển vi.'),
      tap('s3', 'light', 'Bật đèn, tìm vùng phân chia', 'Chạm đèn để soi sáng và tìm tế bào đang phân chia.', 'đèn', 'Chỉ một số vùng của mẫu có nhiều tế bào đang phân chia.', 'Đèn nằm ở đế kính, phía dưới bàn kính.'),
      tune('s4', 'sample', 'Chọn mẫu và vi trường', 'Chọn một mẫu vật, thời gian nhuộm và vi trường đầu tiên.', 'Thời gian cố định và nhuộm hợp lí giúp nhận ra các kì.', 'Ô "Mẫu vật" và các thanh trượt thời gian, vi trường ở bảng điều khiển.'),
      tap('s5', 'fine-knob', 'Đếm tế bào từng kì', 'Chạm ốc vi cấp để đếm tế bào trong vi trường.', 'ốc vi cấp', 'Có số tế bào ở từng kì thì mới tính được tỉ lệ.', 'Ốc vi cấp là núm xoay ở thân kính hiển vi.'),
      commit('fine-knob'),
      repeat('s6', 'fine-knob', 5, 'Đếm ít nhất năm vi trường khác nhau của cùng một mẫu.', 'Một vi trường có quá ít tế bào để kết luận.', 'Chỉ đổi "Vi trường số", giữ nguyên mẫu vật và thời gian nhuộm.', { title: 'Đếm thêm các vi trường', vary: { keys: ['field'], min: 5 } })
    ],
    'Cộng dồn số tế bào của mọi vi trường trước rồi mới chia, đừng lấy trung bình các tỉ lệ.'
  ),
  'sh10-te-bao-nhan-so': lesson(
    false,
    [
      tap('s1', 'cell', 'Quan sát mô hình tế bào', 'Chạm thước đo rồi xoay mô hình để quan sát.', 'thước đo', 'Nắm hình dạng và kích thước chung của tế bào nhân sơ.', 'Thước đo nằm ngay cạnh mô hình tế bào.'),
      pick('part', 'part', [1, 2, 3, 4, 5, 6, 7, 8], 's2', 'Xem chức năng một cấu trúc', 'Chọn một cấu trúc của tế bào để đọc chức năng.', 'Liên hệ cấu tạo với chức năng của từng phần.', 'Danh sách "Cấu trúc đang xem" ở bảng điều khiển, hoặc ngay trên mô hình.', 'Bấm vào một bộ phận trên mô hình, hoặc chọn tên trong danh sách "Cấu trúc đang xem".'),
      tune('s2', 'r', 'Chọn bán kính tế bào', 'Chọn bán kính tế bào cho lần ghi đầu tiên.', 'Kích thước quyết định tỉ lệ giữa diện tích và thể tích.', 'Thanh trượt "Bán kính tế bào" ở bảng điều khiển.'),
      tap('s3', 'cell', 'Ghi diện tích và thể tích', 'Chạm thước đo để đọc S và V của tế bào.', 'thước đo', 'Có S và V thì mới so sánh được hiệu quả trao đổi chất.', 'Thước đo nằm ngay cạnh mô hình tế bào.'),
      commit('cell'),
      repeat('s4', 'cell', 4, 'Ghi ít nhất bốn bán kính khác nhau.', 'Nhiều kích thước mới thấy xu hướng của S/V.', 'Chỉ kéo thanh "Bán kính tế bào" trước mỗi lần ghi.', { title: 'Ghi thêm các bán kính khác', vary: { keys: ['r'], min: 4 } })
    ],
    'Dùng S và V ở dòng cuối của bảng, chú ý đơn vị sau khi chia.'
  ),
  'sh10-trao-doi-chat-qua-mang': lesson(
    false,
    [
      tap('s1', 'membrane', 'Quan sát màng tế bào', 'Chạm màng tế bào để xem lớp kép phospholipid và protein.', 'màng tế bào', 'Cấu trúc màng quyết định chất nào đi qua được.', 'Màng là dải hai lớp trong cảnh 3D.'),
      tune('s2', 'process', 'Chọn phương thức, nồng độ ngoài', 'Chọn phương thức vận chuyển và nồng độ bên ngoài.', 'Muốn tìm nồng độ đẳng trương phải khảo sát sự thẩm thấu.', 'Danh sách "Phương thức vận chuyển" và thanh "Nồng độ chất tan bên ngoài".'),
      tap('s3', 'cell', 'Ghi thay đổi của tế bào', 'Chạm tế bào để ghi số liệu của lần này.', 'tế bào', 'Tế bào phồng lên hay co lại cho biết nước đi hướng nào.', 'Tế bào nằm cạnh màng trong cảnh 3D.'),
      commit('cell'),
      repeat('s4', 'cell', 5, 'Đo sự thẩm thấu ở ít nhất năm nồng độ khác nhau.', 'Tìm chỗ tế bào không phồng cũng không co.', 'Để "Phương thức vận chuyển" ở Thẩm thấu, chỉ đổi nồng độ bên ngoài.', { title: 'Đo thẩm thấu nhiều nồng độ', vary: { keys: ['Cout'], min: 5 }, only: { key: 'process', value: 2 } })
    ],
    'Xem biểu đồ thay đổi thể tích theo nồng độ và tìm chỗ đường đồ thị cắt mức không đổi.'
  ),
  'sh10-truyen-tin-te-bao': lesson(
    false,
    [
      tap('s1', 'sender', 'Quan sát tế bào phát tín hiệu', 'Chạm tế bào phát để xem đường đi của phân tử tín hiệu.', 'tế bào phát', 'Hiểu tín hiệu đi từ đâu tới đâu.', 'Tế bào phát nằm ở một bên cảnh 3D.'),
      tune('s2', 'L', 'Chọn nồng độ tín hiệu', 'Chọn phương thức truyền tin, tế bào nhận và nồng độ tín hiệu.', 'Đáp ứng của tế bào phụ thuộc lượng tín hiệu nó nhận.', 'Các ô lựa chọn và thanh "Nồng độ phân tử tín hiệu" ở bảng điều khiển.'),
      tap('s3', 'cell', 'Ghi đáp ứng của tế bào', 'Chạm tế bào nhận để ghi mức đáp ứng.', 'tế bào nhận', 'Có mức đáp ứng ứng với nồng độ đã chọn.', 'Tế bào nhận nằm đối diện tế bào phát.'),
      commit('cell'),
      repeat('s4', 'cell', 5, 'Ghi ít nhất năm lần, có lần dùng tế bào không thụ thể.', 'Mẫu đối chứng cho thấy vai trò của thụ thể.', 'Đổi ô "Tế bào nhận" một lần, các lần khác đổi nồng độ tín hiệu.', { title: 'Ghi thêm lần đo và đối chứng', vary: { keys: ['target'], min: 2 } })
    ],
    'Chỉ dùng các lần có thụ thể; trên biểu đồ, tìm nồng độ ứng với một nửa mức đáp ứng tối đa.'
  ),
  'sh10-enzyme-protease-amylase': lesson(
    true,
    [
      tap('s1', 'reagent-a', 'Kiểm tra lọ dung dịch', 'Chạm lọ dung dịch đang sáng để kiểm tra trước khi dùng.', 'lọ dung dịch', 'Mỗi enzyme chỉ tác dụng lên đúng cơ chất của nó.', 'Lọ có nhãn đặt trên bàn, cạnh giá ống nghiệm.'),
      drag('s2', 'beaker-slot', 'Đặt giá ống nghiệm', 'Kéo giá ống nghiệm vào bể ổn nhiệt.', 'giá ống nghiệm', 'Các ống phải ở cùng điều kiện, trừ yếu tố đang khảo sát.', 'Giá ống nghiệm đang để cạnh bể ổn nhiệt.'),
      tune('s3', 'cond', 'Chọn enzyme và điều kiện', 'Chọn enzyme và một điều kiện xử lí.', 'Chỉ đổi điều kiện xử lí, thời gian ủ đã được giữ nguyên.', 'Ô "Enzyme – cơ chất" và "Điều kiện xử lí" ở bảng điều khiển.'),
      tap('s4', 'reagent-b', 'Thêm enzyme, ghi mức thủy phân', 'Chạm lọ enzyme rồi ghi mức cơ chất bị phân giải.', 'lọ enzyme', 'Mức thủy phân cho biết enzyme hoạt động mạnh hay yếu.', 'Lọ enzyme đặt cạnh giá ống nghiệm.'),
      commit('reagent-b'),
      repeat('s5', 'reagent-b', 4, 'Ghi đủ bốn điều kiện xử lí của cùng một enzyme.', 'Có đủ đối chứng và các điều kiện thì mới so sánh được.', 'Chỉ đổi ô "Điều kiện xử lí", giữ nguyên enzyme.', { title: 'Thử đủ bốn điều kiện', vary: { keys: ['cond'], min: 4 } })
    ],
    'So lần ở nước đá với lần đối chứng của cùng một enzyme, cùng thời gian ủ.'
  ),
  'sh10-sinh-truong-vi-sinh-vat': lesson(
    true,
    [
      tap('s1', 'reagent-a', 'Kiểm tra chai môi trường', 'Chạm chai môi trường để chuẩn bị nuôi cấy.', 'chai môi trường', 'Vi sinh vật cần đủ chất dinh dưỡng để sinh trưởng.', 'Chai môi trường có nhãn, đặt trên bàn.'),
      drag('s2', 'beaker-slot', 'Đặt bình nuôi cấy', 'Kéo bình nuôi cấy vào điểm gắn.', 'bình nuôi cấy', 'Bình phải cố định để lấy mẫu nhiều lần.', 'Bình nuôi cấy đang để ở một bên bàn.'),
      tune('s3', 't', 'Chọn điều kiện và thời điểm', 'Chọn điều kiện nuôi và thời điểm lấy mẫu đầu tiên.', 'Điều kiện giữ cố định thì đường cong mới có ý nghĩa.', 'Ô "Kiểu nuôi cấy" và thanh trượt "Thời gian nuôi" ở bảng điều khiển.'),
      tap('s4', 'reagent-b', 'Lấy mẫu, đếm tế bào', 'Chạm chai giống để lấy mẫu và đếm số tế bào.', 'chai giống', 'Biết số tế bào tại thời điểm đã chọn.', 'Chai giống đặt cạnh bình nuôi cấy.'),
      commit('reagent-b'),
      repeat('s5', 'reagent-b', 6, 'Đo ít nhất sáu thời điểm khác nhau, giữ nguyên điều kiện nuôi.', 'Đủ thời điểm thì mới nhận ra các pha sinh trưởng.', 'Chỉ kéo thanh "Thời gian nuôi", rải đều từ sớm tới muộn.', { title: 'Đo thêm các thời điểm', vary: { keys: ['t'], min: 6 } })
    ],
    'Chọn hai thời điểm nằm trong đoạn đồ thị tăng thẳng, tính số lần nhân đôi giữa chúng và đổi giờ ra phút.'
  )
};

/* ---------------------------------- Fallback ---------------------------------- */

/** Bài chưa khai báo chi tiết (CMS, No-Code, gói từ xa): hướng dẫn cơ bản theo quy trình 5 bước, bỏ bước không áp dụng */
export function fallbackGuidedSteps(plugin: LabPluginDef): GuidedStep[] {
  return numbered([
    ...(plugin.preQuiz.length ? [PRETEST] : []),
    ...(plugin.ppeRequired.length ? [PPE] : []),
    mk('simulate', 'simulate', 'Làm thí nghiệm trên bàn 3D', 'Làm lần lượt các thao tác trong bảng điều khiển, đo và ghi vào bảng.', 'ui:primary', { kind: 'phase', phase: 'simulate' }, [
      'Làm đủ các thao tác để có số liệu cho bước tính toán.',
      'Thẻ "Thao tác" trong bảng điều khiển cho biết việc cần làm; dụng cụ liên quan sáng lên trong cảnh 3D.',
      'Chạm hoặc kéo dụng cụ đang sáng, hoặc bấm nút chính trong thẻ; đo xong nhớ bấm "Ghi vào bảng".'
    ]),
    result('Xem lại công thức ở mục "Vì sao lại thế?" và đơn vị ghi cạnh ô kết quả.'),
    ...CLOSING
  ]);
}

/** Bước hướng dẫn có còn khớp với bài không (giáo viên có thể đã sửa thao tác / thông số của bài qua CMS) */
function fits(steps: GuidedStep[], plugin: LabPluginDef): boolean {
  const ids = new Set(plugin.steps.map((s) => s.id));
  const triggers = new Set(plugin.steps.map((s) => s.trigger));
  const keys = new Set(plugin.params.map((p) => p.key));
  if (steps.some((s) => s.phase === 'ppe') !== plugin.ppeRequired.length > 0) return false;
  return steps.every((s) => {
    const c = s.done;
    if (c.kind === 'step' && !ids.has(c.stepId)) return false;
    if (c.kind === 'param' && (!keys.has(c.key) || !ids.has(c.byStep))) return false;
    if (c.kind === 'trials' && ((c.stepId && !ids.has(c.stepId)) || c.vary?.keys.some((k) => !keys.has(k)) || (c.where && !keys.has(c.where.key)))) return false;
    if (s.targetId?.startsWith('scene:')) return triggers.has(s.targetId.slice(6));
    if (s.targetId?.startsWith('param:')) return keys.has(s.targetId.slice(6));
    return true;
  });
}

/** Bài có bước hướng dẫn chi tiết dùng được không */
export function hasDetailedGuide(plugin: LabPluginDef): boolean {
  return Object.prototype.hasOwnProperty.call(GUIDED_STEPS, plugin.id) && fits(GUIDED_STEPS[plugin.id], plugin);
}

/** Bước hướng dẫn của bài: chi tiết nếu có và còn khớp, không thì cơ bản theo 5 bước */
export function guidedStepsFor(plugin: LabPluginDef): GuidedStep[] {
  return hasDetailedGuide(plugin) ? GUIDED_STEPS[plugin.id] : fallbackGuidedSteps(plugin);
}
