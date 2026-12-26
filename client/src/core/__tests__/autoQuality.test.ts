/**
 * Tự thích ứng chất lượng (core/autoQuality.ts):
 *  - F8: FPS tụt lúc vừa đổi bài (biên dịch shader) không làm hạ mức; máy chậm thật vẫn bị hạ.
 */
import { describe, expect, it } from 'vitest';
import { AutoQuality, SETTLE_S, type QualityAction, type QualityState } from '../autoQuality';

const st = (over: Partial<QualityState> = {}): QualityState => ({ level: 1, ceiling: 2, minFps: 28, emergency: false, ...over });

/** Chạy `seconds` giây ở tốc độ fps, trả về hành động đầu tiên và thời điểm của nó */
function run(q: AutoQuality, fps: number, seconds: number, s: QualityState): { action: QualityAction | null; at: number } {
  for (let i = 1; i <= Math.round(fps * seconds); i++) {
    const action = q.frame(1 / fps, s);
    if (action) return { action, at: i / fps };
  }
  return { action: null, at: seconds };
}

describe('F8 — bỏ qua FPS ngay sau khi đổi bài', () => {
  it('đổi bài liên tục, mỗi lần giật 1,5 s → không hạ mức', () => {
    const q = new AutoQuality();
    for (let i = 0; i < 24; i++) {
      q.settle();
      expect(run(q, 10, 1.5, st({ level: 2 })).action).toBeNull();
    }
  });

  it('máy chậm thật → vẫn hạ mức sau thời gian chờ + 2 mẫu', () => {
    const q = new AutoQuality();
    q.settle();
    const r = run(q, 20, 10, st());
    expect(r.action).toBe('down');
    expect(r.at).toBeGreaterThan(SETTLE_S);
    expect(r.at).toBeLessThan(SETTLE_S + 3);
  });
});

describe('Quy tắc cũ được giữ nguyên', () => {
  it('8 giây mượt → tăng mức; đã ở trần → giữ', () => {
    expect(run(new AutoQuality(), 60, 12, st()).action).toBe('up');
    expect(run(new AutoQuality(), 60, 30, st({ level: 2 })).action).toBeNull();
  });
  it('mức Thấp vẫn giật → khẩn cấp; máy rảnh lại → bỏ khẩn cấp trước khi tăng mức', () => {
    expect(run(new AutoQuality(), 15, 10, st({ level: 0 })).action).toBe('emergency');
    expect(run(new AutoQuality(), 60, 12, st({ level: 0, emergency: true })).action).toBe('recover');
  });
  it('FPS ở khoảng giữa (28–55) → giữ nguyên mức', () => {
    expect(run(new AutoQuality(), 40, 60, st()).action).toBeNull();
  });
});
