/**
 * components/ToastCard.tsx — Một thông báo nổi: nội dung, nút hành động (nếu có) và nút đóng bấm được bằng bàn phím.
 * Dùng chung cho Phòng Lab (App.tsx) và Khu vực giáo viên (TeacherApp.tsx).
 */
import { X } from 'lucide-react';
import { useLabStore, type Toast } from '../store/useLabStore';

const TOAST_STYLE = { info: 'border-sky-500', success: 'border-ok', warning: 'border-amber-400', danger: 'border-danger' } as const;

export function ToastCard({ toast }: { toast: Toast }) {
  const dismiss = (): void => useLabStore.getState().dismissToast(toast.id);
  return (
    <div className={`pointer-events-auto flex shrink-0 items-start gap-1 rounded-lg border-l-4 bg-slate-900/95 py-1 pl-3 pr-1 text-sm text-slate-100 shadow-lg ${TOAST_STYLE[toast.kind]}`}>
      <div className="min-w-0 flex-1 py-1">
        {toast.text}
        {toast.action && (
          <button
            type="button"
            className="btn ml-2 mt-1 px-2 py-0.5 text-xs"
            onClick={() => {
              toast.action?.run();
              dismiss();
            }}
          >
            {toast.action.label}
          </button>
        )}
      </div>
      <button type="button" className="btn-ghost min-h-[36px] min-w-[36px] shrink-0 p-1.5" onClick={dismiss} aria-label="Đóng thông báo" title="Đóng thông báo">
        <X size={16} aria-hidden="true" />
      </button>
    </div>
  );
}
