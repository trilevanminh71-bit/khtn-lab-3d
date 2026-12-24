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
      className={`flex shrink-0 items-center gap-0.5 rounded-full border border-slate-700 p-0.5 ${className}`}
    >
      <Languages size={15} className="mx-1 hidden text-slate-400 sm:block" aria-hidden="true" />
      {OPTIONS.map((o) => {
        const on = lang === o.value;
        return (
          <button
            key={o.value}
            type="button"
            className={`min-h-[40px] min-w-[44px] rounded-full px-2 text-xs font-bold transition-colors ${on ? 'bg-emerald-600 text-white' : 'text-slate-300 hover:bg-slate-800'}`}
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
