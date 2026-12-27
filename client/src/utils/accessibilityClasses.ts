/**
 * utils/accessibilityClasses.ts — Lớp CSS trợ năng đặt trên thẻ <html> theo Cài đặt, để Sảnh, Phòng Lab và Khu vực giáo viên dùng chung.
 * Đầu vào: cài đặt. Đầu ra: danh sách lớp cần bật (màu tương ứng nằm ở styles/theme.css).
 */
import type { AppSettings } from '../types/lab';

export const ACCESSIBILITY_CLASSES = ['high-contrast', 'reduced-motion', 'cb-deuteranopia', 'cb-protanopia', 'cb-tritanopia'] as const;

export function accessibilityClasses(s: Pick<AppSettings, 'highContrast' | 'reducedMotion' | 'colorBlindMode'>): string[] {
  return [
    ...(s.highContrast ? ['high-contrast'] : []),
    ...(s.reducedMotion ? ['reduced-motion'] : []),
    ...(s.colorBlindMode !== 'none' ? [`cb-${s.colorBlindMode}`] : [])
  ];
}
