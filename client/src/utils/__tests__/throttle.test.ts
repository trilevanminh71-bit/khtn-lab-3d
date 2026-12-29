import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createThrottle } from '../throttle';

describe('createThrottle — lưu nháp khi đang gõ', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it('chạy ngay lần đầu, gộp các lần sau và không bỏ sót lần cuối', () => {
    const run = vi.fn();
    const t = createThrottle(run, 150);
    t.call();
    expect(run).toHaveBeenCalledTimes(1);
    t.call();
    t.call();
    expect(run).toHaveBeenCalledTimes(1);
    vi.advanceTimersByTime(150);
    expect(run).toHaveBeenCalledTimes(2);
    vi.advanceTimersByTime(1000);
    expect(run).toHaveBeenCalledTimes(2);
    t.call();
    expect(run).toHaveBeenCalledTimes(3);
  });

  it('gõ liên tục vẫn lưu đều theo nhịp, không đợi tới khi ngừng gõ', () => {
    const run = vi.fn();
    const t = createThrottle(run, 150);
    for (let ms = 0; ms < 600; ms += 30) {
      t.call();
      vi.advanceTimersByTime(30);
    }
    expect(run.mock.calls.length).toBeGreaterThanOrEqual(4);
  });

  it('hủy thì không chạy lần đang chờ', () => {
    const run = vi.fn();
    const t = createThrottle(run, 150);
    t.call();
    t.call();
    t.cancel();
    vi.advanceTimersByTime(500);
    expect(run).toHaveBeenCalledTimes(1);
  });
});
