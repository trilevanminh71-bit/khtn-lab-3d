/**
 * LangToggle.tsx — Nút chuyển ngôn ngữ giao diện Tiếng Việt ⇄ English (sảnh, thanh trên Phòng Lab, Khu vực giáo viên).
 * Đầu vào: `useLangStore`. Đầu ra: đổi `lang`, bộ dịch DOM tự cập nhật toàn trang. Nút có `data-no-i18n` để chữ trên nút không bị dịch.
 */
import { Languages } from 'lucide-react';
import { useLangStore } from './useLangStore';

export function LangToggle({ className = '' }: { className?: string }) {
  const lang = useLangStore((s) => s.lang);
  const setLang = useLangStore((s) => s.setLang);
  const toEn = lang === 'vi';
  return (
    <button
      type="button"
      data-no-i18n=""
      className={`btn min-h-[44px] min-w-[44px] shrink-0 gap-1 px-2 ${className}`}
      onClick={() => setLang(toEn ? 'en' : 'vi')}
      aria-label={toEn ? 'Switch to English' : 'Chuyển sang Tiếng Việt'}
      title={toEn ? 'English' : 'Tiếng Việt'}
    >
      <Languages size={16} aria-hidden="true" />
      <span className="text-xs font-semibold">{toEn ? 'ENG' : 'VI'}</span>
    </button>
  );
}
