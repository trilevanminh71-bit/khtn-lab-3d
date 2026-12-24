/**
 * LangToggle.tsx — Hai nút chọn ngôn ngữ giao diện: VI (Tiếng Việt) | ENG (English), đặt ở sảnh và thanh trên Phòng Lab.
 * Đầu vào: `useLangStore`. Đầu ra: đổi `lang`, bộ dịch DOM tự cập nhật toàn trang. Có `data-no-i18n` để chữ trên nút không bị dịch.
 */
import { Languages } from 'lucide-react';
import { useLangStore, type Lang } from './useLangStore';

const OPTIONS: Array<{ value: Lang; label: string; title: string }> = [
  { value: 'vi', label: 'VI', title: 'Tiếng Việt' },
  { value: 'en', label: 'ENG', title: 'English' }
];

export function LangToggle({ className = '' }: { className?: string }) {
  const lang = useLangStore((s) => s.lang);
  const setLang = useLangStore((s) => s.setLang);
  return (
    <div
      data-no-i18n=""
      role="group"
      aria-label="Ngôn ngữ / Language"
      className={`flex shrink-0 items-center gap-1 rounded-full p-0.5 ${className}`}
    >
      <Languages size={16} className="mx-0.5 hidden text-emerald-600 sm:block" aria-hidden="true" />
      {OPTIONS.map((o) => {
        const on = lang === o.value;
        return (
          <button
            key={o.value}
            type="button"
            className={`${on ? 'hidden sm:block' : ''} min-h-[40px] min-w-[48px] rounded-full border-2 px-2.5 text-sm font-bold transition-colors ${on ? 'border-emerald-600 bg-emerald-600 text-white' : 'border-emerald-600 bg-transparent text-emerald-600 hover:bg-emerald-600/15'}`}
            onClick={() => setLang(o.value)}
            aria-pressed={on}
            title={o.title}
          >
            {o.label}
          </button>
        );
      })}
    </div>
  );
}
