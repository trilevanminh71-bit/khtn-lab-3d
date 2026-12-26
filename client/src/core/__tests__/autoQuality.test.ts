/**
 * Tự thích ứng chất lượng (core/autoQuality.ts):
 *  - F8: FPS tụt lúc vừa đổi bài (biên dịch shader) không làm hạ mức; máy chậm thật vẫn bị hạ.
 *  - F3: đã hạ khỏi mức Cao một lần → cả phiên không tự lên Cao nữa, kể cả khi lõi 3D được dựng lại.
 */
import { describe, expect, it } from 'vitest';
import { AutoQuality, SETTLE_S, type QualityAction, type QualityState } from '../autoQuality';

const st = (over: Partial<QualityState> = {}): QualityState => ({ level: 1, ceiling: 2, minFps: 28, emergency: false, ...over });

/** Bộ quyết định với trạng thái phiên riêng (không dính trạng thái chung của trang) */
const fresh = (): AutoQuality => new AutoQuality({ highRetired: false });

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
    const q = fresh();
    for (let i = 0; i < 24; i++) {
      q.settle();
      expect(run(q, 10, 1.5, st({ level: 2 })).action).toBeNull();
    }
  });

  it('máy chậm thật → vẫn hạ mức sau thời gian chờ + 2 mẫu', () => {
    const q = fresh();
    q.settle();
    const r = run(q, 20, 10, st());
    expect(r.action).toBe('down');
    expect(r.at).toBeGreaterThan(SETTLE_S);
    expect(r.at).toBeLessThan(SETTLE_S + 3);
  });
});

describe('Quy tắc cũ được giữ nguyên', () => {
  it('8 giây mượt → tăng mức; đã ở trần → giữ', () => {
    expect(run(fresh(), 60, 12, st()).action).toBe('up');
    expect(run(fresh(), 60, 30, st({ level: 2 })).action).toBeNull();
  });
  it('mức Thấp vẫn giật → khẩn cấp; máy rảnh lại → bỏ khẩn cấp trước khi tăng mức', () => {
    expect(run(fresh(), 15, 10, st({ level: 0 })).action).toBe('emergency');
    expect(run(fresh(), 60, 12, st({ level: 0, emergency: true })).action).toBe('recover');
  });
  it('FPS ở khoảng giữa (28–55) → giữ nguyên mức', () => {
    expect(run(fresh(), 40, 60, st()).action).toBeNull();
  });
});

describe('F3 — chỉ lên Cao khi chạy mượt ổn định, hạ một lần là thôi', () => {
  it('hạ từ Cao → không lên Cao lại dù chạy mượt rất lâu; lõi 3D dựng lại vẫn nhớ', () => {
    const session = { highRetired: false };
    const q = new AutoQuality(session);
    expect(run(q, 60, 12, st()).action).toBe('up');
    expect(run(q, 20, 10, st({ level: 2 })).action).toBe('down');
    expect(run(q, 60, 120, st()).action).toBeNull();
    expect(run(new AutoQuality(session), 60, 120, st()).action).toBeNull();
  });

  it('chưa từng lên Cao mà hạ từ Trung bình → vẫn được tăng lại', () => {
    const q = fresh();
    expect(run(q, 20, 10, st()).action).toBe('down');
    expect(run(q, 60, 12, st({ level: 0 })).action).toBe('up');
    expect(run(q, 60, 12, st()).action).toBe('up');
  });
});

describe('Chỉ tính các mẫu LIỀN nhau', () => {
  it('hai lần giật lẻ cách nhau bởi FPS vừa phải → không hạ, không khóa mức Cao', () => {
    const session = { highRetired: false };
    const q = new AutoQuality(session);
    const s = st({ level: 2 });
    run(q, 45, SETTLE_S + 1, s);
    for (let i = 0; i < 6; i++) {
      expect(run(q, 25, 1.04, s).action).toBeNull();
      expect(run(q, 45, 5, s).action).toBeNull();
    }
    expect(session.highRetired).toBe(false);
  });

  it('các giây mượt lẻ xen giữa FPS vừa phải → không tăng mức', () => {
    const q = fresh();
    run(q, 45, SETTLE_S + 1, st());
    for (let i = 0; i < 12; i++) {
      expect(run(q, 60, 1.02, st()).action).toBeNull();
      expect(run(q, 45, 3, st()).action).toBeNull();
    }
  });
});
