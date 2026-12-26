/**
 * core/autoQuality.ts — Bộ quyết định tự thích ứng chất lượng theo FPS (thuần, không đụng WebGL → kiểm thử được).
 *
 * Đầu vào: thời lượng từng khung hình chạy ĐỦ NHỊP (giây; khung bị giảm nhịp lúc đứng yên không được đưa vào), mức hiện tại 0 | 1 | 2, trần, ngưỡng FPS thấp.
 * Đầu ra : hành động 'down' | 'up' | 'emergency' | 'recover' | 'slow' cho ThreeEngineCore thực hiện (null = giữ nguyên).
 * Quy tắc:
 *  - Mỗi mẫu là 1 giây khung hình; 2 mẫu liền dưới minFps → hạ 1 mức; 8 mẫu liền trên 55 FPS → tăng 1 mức (không quá trần).
 *  - Đã ở mức Thấp mà 3 mẫu liền vẫn chậm → chế độ khẩn cấp (vẽ ở độ phân giải thấp hơn).
 *  - Đã phải hạ từ mức Cao một lần → cả phiên (tới khi tải lại trang) không tự lên Cao nữa, tránh nhảy qua lại giữa hai mức.
 *  - settle(): vừa đổi bài / đổi mức → bỏ qua SETTLE_S giây đầu. Lúc đó trình duyệt còn biên dịch shader và nạp kết cấu,
 *    FPS tụt không phản ánh sức máy.
 */

/** Bỏ qua mẫu FPS trong chừng này giây sau khi dựng cảnh mới hoặc đổi mức */
export const SETTLE_S = 2;
/** Trên ngưỡng này coi là máy còn dư sức */
const HIGH_FPS = 55;
const LOW_SAMPLES = 2;
const EMERGENCY_SAMPLES = 3;
const HIGH_SAMPLES = 8;
/** Hạ khỏi Trung bình (hoặc vào khẩn cấp) tới lần thứ này thì ở lại đó: tăng rồi lại hạ mãi vừa giật hình vừa phải đo đủ nhịp liên tục */
const MAX_RETRIES = 2;
/** Sau thời gian chờ, đo đủ nhịp chừng này giây rồi mới cho cảnh đứng yên giảm nhịp (dài hơn khi còn có thể tăng mức) */
const PROBE_UP_S = 10;
const PROBE_S = 3;

/** 'slow' = đã ở mức sàn mà vẫn chậm: chỉ báo, không đổi gì */
export type QualityAction = 'down' | 'up' | 'emergency' | 'recover' | 'slow';

export interface QualityState {
  level: number;
  ceiling: number;
  /** Không tự hạ dưới mức này (1 khi học sinh chọn tay "Chân thực") */
  floor?: number;
  minFps: number;
  /** Đang ở chế độ khẩn cấp (mức Thấp + độ phân giải 0,75) */
  emergency: boolean;
}

/** Trạng thái giữ suốt phiên, chung cho mọi lần dựng lại lõi 3D */
export interface QualitySession {
  highRetired: boolean;
  /** Số lần phải hạ khỏi Trung bình / phải vào chế độ khẩn cấp */
  mediumDrops?: number;
  emergencies?: number;
}
const pageSession: QualitySession = { highRetired: false };

export class AutoQuality {
  private frames = 0;
  private time = 0;
  private low = 0;
  private high = 0;
  private settleLeft = SETTLE_S;
  /** Số giây đã đo từ lần settle() gần nhất */
  private measured = 0;

  constructor(private readonly session: QualitySession = pageSession) {}

  /** Mức Cao đã tỏ ra quá sức máy → không tự lên Cao nữa trong phiên này */
  retireHigh(): void {
    this.session.highRetired = true;
  }

  /** Còn được phép tăng thêm mức không */
  canPromote(s: QualityState): boolean {
    const cap = (this.session.mediumDrops ?? 0) >= MAX_RETRIES ? 0 : this.session.highRetired ? 1 : 2;
    return !(s.emergency && !this.canRecover(s)) && s.level < Math.min(cap, s.ceiling);
  }

  /** Còn được thử thoát chế độ khẩn cấp không */
  private canRecover(s: QualityState): boolean {
    return s.emergency && (this.session.emergencies ?? 0) < MAX_RETRIES;
  }

  /** Cảnh hoặc mức vừa đổi: bỏ mẫu đang đo dở và chờ hình ổn định rồi mới đo lại từ đầu */
  settle(): void {
    this.frames = 0;
    this.time = 0;
    this.low = 0;
    this.high = 0;
    this.settleLeft = SETTLE_S;
    this.measured = 0;
  }

  /**
   * Còn cần khung hình đủ nhịp để kết luận máy mạnh hay yếu không. Cảnh đứng yên bị giảm nhịp nên không đo được FPS;
   * không có khoảng đo này thì máy mạnh chỉ lên Cao khi học sinh thao tác liên tục nhiều giây.
   */
  wantsSamples(s: QualityState): boolean {
    return this.measured < SETTLE_S + (this.canRecover(s) || this.canPromote(s) ? PROBE_UP_S : PROBE_S);
  }

  /** Ghi nhận một khung hình dài dt giây; trả về hành động cần làm (nếu có) */
  frame(dt: number, s: QualityState): QualityAction | null {
    this.measured += dt;
    if (this.settleLeft > 0) {
      this.settleLeft -= dt;
      return null;
    }
    this.frames++;
    this.time += dt;
    if (this.time < 1) return null;
    const fps = this.frames / this.time;
    this.frames = 0;
    this.time = 0;
    if (fps < s.minFps) {
      this.low++;
      this.high = 0;
      if (this.low >= LOW_SAMPLES && s.level > 0) {
        if (s.level <= (s.floor ?? 0)) {
          // Hình không đổi → không settle(): đo tiếp mãi thì cảnh đứng yên không bao giờ được giảm nhịp
          this.low = 0;
          return 'slow';
        }
        if (s.level === 2) this.retireHigh();
        else this.session.mediumDrops = (this.session.mediumDrops ?? 0) + 1;
        return this.act('down');
      }
      if (this.low >= EMERGENCY_SAMPLES && s.level === 0 && !s.emergency) {
        this.session.emergencies = (this.session.emergencies ?? 0) + 1;
        return this.act('emergency');
      }
    } else if (fps > HIGH_FPS) {
      this.high++;
      this.low = 0;
      // Máy rảnh trở lại → bỏ chế độ khẩn cấp trước, vẫn ở mức Thấp
      if (this.high >= HIGH_SAMPLES && this.canRecover(s)) return this.act('recover');
      if (this.high >= HIGH_SAMPLES && this.canPromote(s)) return this.act('up');
    } else {
      // FPS vừa phải cắt đứt cả hai chuỗi: chỉ các giây LIỀN nhau mới nói lên sức máy
      this.low = 0;
      this.high = 0;
    }
    return null;
  }

  private act(a: QualityAction): QualityAction {
    this.settle();
    return a;
  }
}
