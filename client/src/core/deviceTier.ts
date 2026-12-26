/**
 * core/deviceTier.ts — Chọn mức chất lượng 3D ban đầu theo cấu hình máy (không cần đo FPS trước).
 *
 * Đầu vào: DeviceProbe — RAM ước lượng (navigator.deviceMemory, chỉ Chrome/Edge có; trình duyệt khác → không biết),
 *          số luồng CPU (navigator.hardwareConcurrency), kích thước màn hình (CSS px) và devicePixelRatio.
 * Đầu ra:  QualityTier 'low' | 'medium' | 'high' ↔ mức số 0 | 1 | 2 mà ThreeEngineCore và bộ Auto-FPS dùng:
 *   - low:    pixelRatio ≤ 1, không bóng đổ, không khử răng cưa (máy RAM ≤ 2 GB / ≤ 2 luồng, hoặc máy 4 GB + 4 luồng).
 *   - medium: pixelRatio ≤ 1,5, có bóng đổ mềm (bản đồ 1024² trên di động, 2048² trên máy tính), chưa hậu kì (điện thoại, máy tầm trung).
 *   - high:   pixelRatio ≤ 2, bóng đổ mềm, chất lỏng truyền sáng và hậu kì (máy tính ≥ 8 luồng, RAM ≥ 8 GB hoặc không rõ RAM).
 * Mức dò được là TRẦN (qualityCeiling). Tự động bắt đầu tối đa ở Trung bình (resolveQualityLevel), Auto-FPS tăng dần tới trần khi
 * máy chạy mượt và hạ khi FPS thấp; đã phải hạ từ mức Cao một lần thì cả phiên không tự lên Cao nữa (core/autoQuality.ts).
 * Người dùng chọn tay Thấp / Trung bình / Cao trong Cài đặt thì dùng đúng mức đó thay cho mức tự dò.
 */

export type QualityTier = 'low' | 'medium' | 'high';
/** Lựa chọn trong Cài đặt: Tự động (dò theo máy) hoặc cố định một mức */
export type QualitySetting = 'auto' | QualityTier;

/** Thông tin phần cứng đọc được từ trình duyệt */
export interface DeviceProbe {
  /** RAM ước lượng (GB) — undefined khi trình duyệt không hỗ trợ */
  deviceMemory?: number;
  /** Số luồng CPU — undefined khi không đọc được */
  cores?: number;
  /** Kích thước màn hình (CSS px) */
  screenW: number;
  screenH: number;
  /** Mật độ điểm ảnh của màn hình */
  dpr: number;
}

export const TIER_LEVEL: Record<QualityTier, number> = { low: 0, medium: 1, high: 2 };
export const LEVEL_TIER: readonly QualityTier[] = ['low', 'medium', 'high'];
/** Trần pixelRatio cho từng mức 0 | 1 | 2 */
export const PIXEL_RATIO_CAPS: readonly number[] = [1, 1.5, 2];
/** Mức khẩn cấp khi đã ở mức thấp mà FPS vẫn tụt: hạ thêm độ phân giải vẽ */
export const EMERGENCY_PIXEL_RATIO = 0.75;

/** Đọc thông tin máy từ trình duyệt; mọi API tùy chọn đều kiểm tra typeof (môi trường không có window → máy tầm trung) */
export function readDeviceProbe(): DeviceProbe {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') return { screenW: 1280, screenH: 800, dpr: 1 };
  const nav = navigator as Navigator & { deviceMemory?: unknown };
  const mem = typeof nav.deviceMemory === 'number' && Number.isFinite(nav.deviceMemory) && nav.deviceMemory > 0 ? nav.deviceMemory : undefined;
  const cores = typeof nav.hardwareConcurrency === 'number' && nav.hardwareConcurrency > 0 ? nav.hardwareConcurrency : undefined;
  const scr = typeof window.screen === 'object' && window.screen ? window.screen : null;
  return {
    deviceMemory: mem,
    cores,
    screenW: scr?.width || window.innerWidth || 1280,
    screenH: scr?.height || window.innerHeight || 800,
    dpr: typeof window.devicePixelRatio === 'number' && window.devicePixelRatio > 0 ? window.devicePixelRatio : 1
  };
}

/** Mức chất lượng phù hợp với máy (thuần, kiểm thử được) */
export function detectQualityTier(p: DeviceProbe): QualityTier {
  const mem = p.deviceMemory;
  const cores = p.cores ?? 4;
  // Cạnh ngắn của màn hình < 600 CSS px → điện thoại (GPU di động, tản nhiệt kém, dễ nóng máy)
  const phone = Math.min(p.screenW, p.screenH) < 600;
  // Số điểm ảnh thật phải vẽ nếu dùng hết mật độ màn hình (màn 4K / Retina lớn tốn GPU nhiều)
  const physicalPx = p.screenW * p.screenH * Math.min(p.dpr, 2) ** 2;
  if ((mem !== undefined && mem <= 2) || cores <= 2) return 'low';
  if (mem !== undefined && mem <= 4 && cores <= 4) return 'low';
  if (phone) return 'medium';
  const strongCpu = cores >= 8 || (cores >= 6 && mem !== undefined && mem >= 8);
  const enoughRam = mem === undefined || mem >= 8;
  if (strongCpu && enoughRam && !(physicalPx > 8_300_000 && cores < 12)) return 'high';
  return 'medium';
}

/**
 * Trần chất lượng (0 | 1 | 2) cho lựa chọn trong Cài đặt: Auto-FPS không tăng quá mức này.
 * setting thiếu (cài đặt cũ) → "Đồ họa máy yếu" bật thì Thấp, ngược lại Tự động.
 */
export function qualityCeiling(setting: QualitySetting | undefined, lowEndGraphics: boolean, probe: DeviceProbe = readDeviceProbe()): number {
  const s: QualitySetting = setting ?? (lowEndGraphics ? 'low' : 'auto');
  return TIER_LEVEL[s === 'auto' ? detectQualityTier(probe) : s];
}

/** Mức thấp nhất mà Auto-FPS được tự hạ tới: chọn tay "Chân thực" thì không tự rơi về Nhẹ */
export function qualityFloor(setting: QualitySetting | undefined): number {
  return setting === 'high' ? TIER_LEVEL.medium : TIER_LEVEL.low;
}

/**
 * Mức BẮT ĐẦU (0 | 1 | 2) cho lựa chọn trong Cài đặt. Tự động → không quá Trung bình: RAM và CPU không cho biết card đồ họa
 * mạnh hay yếu, nên chỉ lên Cao sau khi đo thấy chạy mượt ổn định (core/autoQuality.ts). Chọn tay → đúng mức đã chọn.
 */
export function resolveQualityLevel(setting: QualitySetting | undefined, lowEndGraphics: boolean, probe: DeviceProbe = readDeviceProbe()): number {
  const ceiling = qualityCeiling(setting, lowEndGraphics, probe);
  const auto = (setting ?? (lowEndGraphics ? 'low' : 'auto')) === 'auto';
  return auto ? Math.min(TIER_LEVEL.medium, ceiling) : ceiling;
}

/** Nhận diện thiết bị màn hình nhỏ hoặc cảm ứng để giới hạn tải GPU di động */
export function isMobileOrTouchDevice(): boolean {
  if (typeof window === 'undefined') return false;
  const w = window.innerWidth || 9999;
  const h = window.innerHeight || 9999;
  const small = Math.min(w, h) < 768 || w < 768;
  const coarse = typeof window.matchMedia === 'function' && window.matchMedia('(pointer: coarse)').matches;
  return small || coarse;
}

/** pixelRatio thực dùng cho một mức: không vượt mật độ màn hình, không vượt trần của mức (và ≤ 1,5 trên di động) */
export function pixelRatioFor(level: number, dpr: number, mobileCap = false): number {
  const cap = PIXEL_RATIO_CAPS[Math.max(0, Math.min(2, Math.round(level)))];
  const effectiveCap = mobileCap ? Math.min(cap, 1.5) : cap;
  return Math.min(dpr > 0 ? dpr : 1, effectiveCap);
}
