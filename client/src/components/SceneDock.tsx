/**
 * components/SceneDock.tsx — Thanh chỉnh nhanh đặt ngay trên cảnh 3D, CHỈ khi bảng bên phải đang thu gọn
 * (bảng mở thì thanh trượt đã nằm trong bảng — không hiện hai bộ giống nhau).
 * Kéo thanh trượt tới đâu, dụng cụ trong cảnh di chuyển / đổi trạng thái tới đó (store.setParam → solver.preview → cảnh 3D).
 * Chỉ hiện các thông số dạng thanh trượt đang áp dụng; thông số đang bị khóa ở bước hiện tại thì mờ đi.
 */
import { useEffect, useState } from 'react';
import { Lock, SlidersHorizontal, X } from 'lucide-react';
import { useLabStore } from '../store/useLabStore';
import { fmtVi } from '../services/appServices';
import { matchShowIf } from '../utils/trialTable';
import { LessonText } from '../i18n/LessonText';
import { lessonText } from '../i18n/userText';

export function SceneDock() {
  const plugin = useLabStore((s) => s.plugin);
  const params = useLabStore((s) => s.params);
  const completed = useLabStore((s) => s.completedSteps);
  const submitted = useLabStore((s) => s.submitted);
  const sandboxOn = useLabStore((s) => s.sandboxOn);
  const lessonPicked = useLabStore((s) => s.lessonPicked);
  const hudCollapsed = useLabStore((s) => s.hudCollapsed);
  // Màn hình hẹp (< 640 px, điện thoại): thu gọn thành nút "Chỉnh thông số" để không che cảnh 3D.
  // Theo dõi cả khi xoay máy / đổi cỡ cửa sổ (không chỉ lúc tải trang).
  const [open, setOpen] = useState(() => typeof window === 'undefined' || window.innerWidth >= 640);
  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
    const mq = window.matchMedia('(min-width: 640px)');
    const on = (e: MediaQueryListEvent): void => setOpen(e.matches);
    mq.addEventListener('change', on);
    return () => mq.removeEventListener('change', on);
  }, []);
  const sliders = plugin.params.filter((p) => !p.options && matchShowIf(p.showIf, params));
  if (!hudCollapsed || !sliders.length || submitted || sandboxOn || !lessonPicked) return null;
  const locked = plugin.steps.find((s) => !completed.includes(s.id))?.lockParams ?? [];
  if (!open) {
    return (
      <button className="btn no-print absolute right-2 top-2 z-10 min-h-[40px] px-2.5 text-xs shadow-lg" onClick={() => setOpen(true)} title="Mở thanh chỉnh nhanh">
        <SlidersHorizontal size={15} /> Chỉnh thông số
      </button>
    );
  }
  return (
    <div className="panel no-print absolute right-2 top-2 z-10 max-h-[calc(100%-5.5rem)] w-[min(250px,calc(100%-1rem))] space-y-1.5 overflow-y-auto p-2 shadow-xl" aria-label="Chỉnh nhanh thí nghiệm">
      <div className="flex items-center justify-between text-xs font-semibold text-slate-200">
        <span className="flex items-center gap-1">
          <SlidersHorizontal size={14} /> Kéo để chỉnh – xem dụng cụ đổi theo
        </span>
        <button className="rounded p-1 text-slate-400 hover:bg-slate-800" onClick={() => setOpen(false)} aria-label="Thu gọn thanh chỉnh nhanh" title="Thu gọn">
          <X size={14} />
        </button>
      </div>
      {sliders.map((p) => {
        const value = params[p.key] ?? p.default;
        const lock = locked.includes(p.key);
        return (
          <label key={p.key} className="block rounded text-xs" title={p.description && lessonText(plugin, p.description)} data-guide={`param-${p.key}`}>
            <span className="flex justify-between gap-2">
              <span className="truncate">
                <LessonText plugin={plugin} text={p.label} />
                {lock && <Lock size={11} className="ml-1 inline text-slate-400" aria-label="đang khóa ở bước này" />}
              </span>
              <b className="shrink-0 font-mono text-amber-200">
                {fmtVi(value, 3)} {p.unit}
              </b>
            </span>
            <input type="range" className="w-full disabled:opacity-40" disabled={lock} min={p.min} max={p.max} step={p.step} value={value} onChange={(e) => useLabStore.getState().setParam(p.key, Number(e.target.value))} aria-valuetext={`${value} ${p.unit}`} />
          </label>
        );
      })}
    </div>
  );
}
