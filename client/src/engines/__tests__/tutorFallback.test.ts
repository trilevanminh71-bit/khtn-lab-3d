/**
 * Kiểm thử Trợ lý AI dự phòng (offline): với MỖI bài trong 24 bài và 3 câu gợi ý nhanh,
 * gợi ý trả về phải thuộc đúng bài đó (không lấy công thức của bài khác) — lỗi báo cáo Test Web STEM #2.
 */
import { describe, expect, it } from 'vitest';
import { OFFLINE_TUTOR_KB, offlineTutorReply } from '../../data/offlineTutorKB';
import { BUILTIN_PLUGINS } from '../../plugins/pluginRegistry';

const CHIPS = ['Em nên bắt đầu từ đâu?', 'Công thức nào cần dùng?', 'Vì sao kết quả của em bị lệch?'];

describe('Trợ lý dự phòng theo đúng bài', () => {
  it('Bài 6 (đo tốc độ) không còn gợi ý công thức rơi tự do g = 2s/t²', () => {
    const r = offlineTutorReply('vl10-toc-do-cong-quang-dien', 'physics', 'Công thức nào cần dùng?');
    expect(r).not.toContain('2s/t²');
    expect(r).toContain('v = s/t');
  });

  it('cả 24 bài × 3 câu gợi ý nhanh đều trả về gợi ý của chính bài', () => {
    expect(BUILTIN_PLUGINS.length).toBe(24);
    for (const p of BUILTIN_PLUGINS) {
      const own = OFFLINE_TUTOR_KB.filter((e) => e.pluginIds.includes(p.id));
      expect(own.length, `${p.shortTitle} chưa có gợi ý riêng`).toBeGreaterThan(0);
      for (const q of CHIPS) {
        const r = offlineTutorReply(p.id, p.subject, q);
        expect(
          own.some((e) => r.includes(e.hint)),
          `${p.shortTitle} / "${q}" lấy nhầm gợi ý: ${r.slice(0, 80)}`
        ).toBe(true);
      }
    }
  });

  it('từ khóa một chữ cái không làm lệch lựa chọn', () => {
    // "dung" chứa chữ g — trước đây khiến mục rơi tự do thắng
    const r = offlineTutorReply('vl10-gia-toc-roi-tu-do', 'physics', 'em dung cong thuc nao');
    expect(r).toContain('Gợi ý');
  });
});
