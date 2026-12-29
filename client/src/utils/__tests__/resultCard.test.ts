import { describe, expect, it } from 'vitest';
import { nextLesson, resultAdvice } from '../resultCard';
import { BUILTIN_PLUGINS } from '../../plugins/pluginRegistry';
import type { GradeCriterion } from '../../types/lab';

const crit = (id: string, earned: number, max: number): GradeCriterion => ({ id, label: id, earned, max, explanation: '' });
const full = [crit('calc', 25, 25), crit('accuracy', 15, 15), crit('process', 20, 20), crit('trials', 10, 10), crit('safety', 15, 15), crit('conclusion', 10, 10), crit('meniscus', 5, 5)];
const except = (...changed: GradeCriterion[]): GradeCriterion[] => full.map((c) => changed.find((x) => x.id === c.id) ?? c);

describe('resultAdvice — lời khen và việc nên sửa sau khi nộp', () => {
  it('chỉ khen việc được trọn điểm', () => {
    const none = full.map((c) => crit(c.id, 0, c.max));
    expect(resultAdvice(none).praise).toBe('Em đã làm hết bài và nộp phiếu.');
    const onlySafety = none.map((c) => (c.id === 'safety' ? crit('safety', 15, 15) : c));
    expect(resultAdvice(onlySafety).praise).toBe('Em đeo đủ đồ bảo hộ và không gây sự cố.');
  });

  it('không khen độ chính xác khi phần tính từ số liệu còn sai', () => {
    const lucky = except(crit('calc', 0, 25), crit('process', 0, 20), crit('trials', 0, 10), crit('safety', 0, 15), crit('conclusion', 0, 10), crit('meniscus', 0, 5));
    expect(resultAdvice(lucky).praise).toBe('Em đã làm hết bài và nộp phiếu.');
  });

  it('nêu tối đa hai việc, việc mất nhiều điểm đứng trước', () => {
    const fixes = resultAdvice(except(crit('trials', 5, 10), crit('process', 8, 20), crit('conclusion', 2, 10))).fixes;
    expect(fixes).toHaveLength(2);
    expect(fixes[0]).toContain('đủ các bước');
    expect(fixes[1]).toContain('kết luận');
  });

  it('sai phép tính thì không nhắc thêm "đo cẩn thận" cho cùng một lỗi', () => {
    const fixes = resultAdvice(except(crit('calc', 0, 25), crit('accuracy', 0, 15))).fixes;
    expect(fixes).toEqual(['Tính lại kết quả từ bảng số liệu của em.']);
  });

  it('đáp số đếm sai: nhắc đếm lại, không nói đo sát hơn', () => {
    const fixes = resultAdvice(except(crit('accuracy', 0, 15)), true).fixes;
    expect(fixes).toEqual(['Đáp số này phải đúng tuyệt đối. Lần sau đếm lại cẩn thận.']);
  });

  it('được trọn điểm thì không bịa việc cần sửa', () => {
    expect(resultAdvice(full).fixes).toEqual([]);
  });
});

describe('nextLesson — nút "Bài tiếp theo"', () => {
  const chem = BUILTIN_PLUGINS.filter((p) => p.subject === 'chemistry');
  const no = (title: string): number => Number(/^Bài (\d+)/.exec(title)?.[1] ?? 999);
  const sorted = [...chem].sort((a, b) => no(a.shortTitle) - no(b.shortTitle));

  it('lấy bài kế tiếp cùng môn theo số bài', () => {
    expect(nextLesson(BUILTIN_PLUGINS, sorted[0].id, new Set())?.id).toBe(sorted[1].id);
  });

  it('bỏ qua bài đã nộp và quay vòng ở cuối danh sách', () => {
    const last = sorted[sorted.length - 1];
    expect(nextLesson(BUILTIN_PLUGINS, last.id, new Set([sorted[0].id]))?.id).toBe(sorted[1].id);
  });

  it('đã nộp hết thì vẫn đi tiếp bài kế', () => {
    expect(nextLesson(BUILTIN_PLUGINS, sorted[0].id, new Set(chem.map((p) => p.id)))?.id).toBe(sorted[1].id);
  });

  it('môn chỉ có một bài thì không có bài tiếp theo', () => {
    expect(nextLesson([sorted[0]], sorted[0].id, new Set())).toBeUndefined();
  });
});
