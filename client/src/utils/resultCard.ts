/**
 * utils/resultCard.ts — Nội dung thẻ kết quả hiện ngay sau khi nộp bài.
 * Đầu vào: bảng điểm từng tiêu chí đã chấm (không chấm lại, không thêm quy tắc), danh sách bài và bài đã nộp.
 * Đầu ra: một lời khen chỉ dựa trên tiêu chí được TRỌN điểm, tối đa hai việc nên sửa (mất nhiều điểm đứng trước)
 * và bài nên làm tiếp. Không đọc giá trị thực (ẩn) nên không thể làm lộ đáp số.
 */
import type { GradeCriterion, LabPluginDef } from '../types/lab';

/** Thứ tự ưu tiên khi khen: phần khoa học trước, phần nền nếp sau */
const PRAISE: Array<[string, string]> = [
  ['calc', 'Em tính đúng kết quả từ số liệu của mình.'],
  ['accuracy', 'Kết quả của em đạt độ chính xác bài yêu cầu.'],
  ['conclusion', 'Em viết kết luận đủ ý, dùng đúng từ khoa học.'],
  ['trials', 'Em đo lặp đủ số lần bài yêu cầu.'],
  ['process', 'Em làm đủ tất cả các bước.'],
  ['safety', 'Em đeo đủ đồ bảo hộ và không gây sự cố.'],
  ['meniscus', 'Em đọc mặt khum rất chuẩn.']
];

const FIX: Record<string, string> = {
  calc: 'Tính lại kết quả từ bảng số liệu của em.',
  accuracy: 'Lần sau đọc dụng cụ kĩ hơn và bỏ lần đo lạ để kết quả sát hơn.',
  process: 'Lần sau làm đủ các bước, đừng bỏ bước nào.',
  trials: 'Lần sau đo đủ số lần và đổi đúng thông số bài yêu cầu.',
  safety: 'Lần sau đeo đủ đồ bảo hộ trước khi làm và tránh gây sự cố.',
  conclusion: 'Viết kết luận đủ ý hơn. Bảng điểm bên dưới ghi ý còn thiếu.',
  meniscus: 'Luyện đọc mặt khum: để mắt ngang đáy mặt khum.'
};

const NOTHING_FULL = 'Em đã làm hết bài và nộp phiếu.';
const EXACT_FIX = 'Đáp số này phải đúng tuyệt đối. Lần sau đếm lại cẩn thận.';

export interface ResultAdvice {
  praise: string;
  fixes: string[];
}

/** exact = đáp số đếm, phải đúng tuyệt đối */
export function resultAdvice(criteria: GradeCriterion[], exact = false): ResultAdvice {
  const lost = (c: GradeCriterion): number => c.max - c.earned;
  const isFull = (id: string): boolean => criteria.some((c) => c.id === id && lost(c) === 0);
  const calcWrong = criteria.some((c) => c.id === 'calc' && lost(c) > 0);
  // Đáp số sát mà phép tính sai thì chưa phải công của em → không khen; và một lỗi chỉ nhắc một lần
  const praise = PRAISE.find(([id]) => isFull(id) && !(id === 'accuracy' && calcWrong))?.[1] ?? NOTHING_FULL;
  const fixes = criteria
    .filter((c) => lost(c) > 0 && !(c.id === 'accuracy' && calcWrong))
    .sort((a, b) => lost(b) - lost(a))
    .map((c) => (c.id === 'accuracy' && exact ? EXACT_FIX : FIX[c.id]))
    .filter((t): t is string => !!t)
    .slice(0, 2);
  return { praise, fixes };
}

/** Số bài theo SGK đứng đầu tên ngắn ("Bài 15 …"); không có → xếp cuối */
export const lessonNo = (p: LabPluginDef): number => Number(p.shortTitle.match(/^Bài (\d+)/)?.[1] ?? 999);

/** Bài kế tiếp cùng môn (theo số bài, quay vòng), ưu tiên bài chưa nộp; môn chỉ có một bài → không có */
export function nextLesson(plugins: LabPluginDef[], currentId: string, done: Set<string>): LabPluginDef | undefined {
  const current = plugins.find((p) => p.id === currentId);
  if (!current) return undefined;
  const list = plugins.filter((p) => p.subject === current.subject).sort((a, b) => lessonNo(a) - lessonNo(b));
  const at = list.findIndex((p) => p.id === currentId);
  const after = [...list.slice(at + 1), ...list.slice(0, at)];
  return after.find((p) => !done.has(p.id)) ?? after[0];
}
