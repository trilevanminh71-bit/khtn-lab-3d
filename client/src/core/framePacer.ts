/**
 * core/framePacer.ts — Nhịp khung hình của lõi 3D (thuần, không đụng WebGL → kiểm thử được).
 *
 * Đầu vào: thời điểm hiện tại (ms) và tình trạng: đang trong kính VR / đang có chuyển động / bị hộp thoại che.
 * Đầu ra : khung này có chạy không (run), có vẽ không (draw), có phải khung đủ nhịp để đo FPS không (full).
 * Quy tắc:
 *  - Kính VR: luôn đủ nhịp, luôn vẽ.
 *  - Học sinh đang thao tác hoặc cảnh đang chuyển động: đủ nhịp màn hình.
 *  - Cảnh đứng yên: khoảng 30 khung/giây (đỡ nóng máy, đỡ tốn pin).
 *  - Bị hộp thoại toàn màn hình che: không vẽ, nhưng mô phỏng vẫn chạy khoảng 30 nhịp/giây để lần đo đang chạy được hoàn tất.
 *    Khi cảnh đổi (đổi bài, đổi cỡ khung…) thì vẽ vài khung để hình phía sau không cũ / không trắng.
 */

/** Khoảng cách tối thiểu giữa 2 khung khi đứng yên: thấp hơn 1/30 s một chút để màn hình 60 / 120 / 144 Hz đều ra 30–36 khung/giây */
export const IDLE_FRAME_MS = 26;
/** Số khung vẽ bù khi cảnh đổi lúc đang bị che */
const REDRAW_FRAMES = 3;

export interface FrameSituation {
  presenting: boolean;
  /** Đang có hoạt cảnh / đang cần đo FPS → đủ nhịp */
  animating: boolean;
  covered: boolean;
}
export interface FramePlan {
  run: boolean;
  draw: boolean;
  full: boolean;
}

const SKIP: FramePlan = { run: false, draw: false, full: false };

export class FramePacer {
  private last = -Infinity;
  private awakeUntil = -Infinity;
  private redraw = REDRAW_FRAMES;

  /** Chạy đủ nhịp thêm ms mili giây kể từ now (thao tác, hoạt cảnh…) */
  wake(now: number, ms: number): void {
    this.awakeUntil = Math.max(this.awakeUntil, now + ms);
  }

  /** Hình đã khác đi: vẽ lại ngay vài khung, kể cả khi đang bị che (đổi cỡ khung xóa trắng canvas) */
  invalidate(): void {
    this.redraw = REDRAW_FRAMES;
  }

  plan(now: number, s: FrameSituation): FramePlan {
    if (s.presenting) return this.go(now, true, true);
    if (!s.covered && (s.animating || now < this.awakeUntil)) return this.go(now, true, true);
    if (this.redraw === 0 && now - this.last < IDLE_FRAME_MS) return SKIP;
    return this.go(now, !s.covered || this.redraw > 0, false);
  }

  private go(now: number, draw: boolean, full: boolean): FramePlan {
    this.last = now;
    if (draw && this.redraw > 0) this.redraw--;
    return { run: true, draw, full };
  }
}
