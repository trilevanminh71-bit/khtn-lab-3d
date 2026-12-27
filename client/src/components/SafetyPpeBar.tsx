/**
 * components/SafetyPpeBar.tsx — Thanh trang bị an toàn: Kính bảo hộ, Găng tay, Kiểm tra nhãn hóa chất.
 * "Kiểm tra nhãn" mở bảng nhãn hóa chất của bài (tên IUPAC, nồng độ, cảnh báo nguy hiểm) — phải đọc rồi xác nhận.
 */
import { useState } from 'react';
import { Check, Glasses, Hand, ShieldAlert, Tag, TriangleAlert } from 'lucide-react';
import { useLabStore } from '../store/useLabStore';
import { ModalShell } from './ModalShell';
import { PpeInfoButton } from './PpeInfoButton';
import type { PpeItem } from '../types/lab';
import { LessonText } from '../i18n/LessonText';
import { lessonMark } from '../i18n/userText';

/** Tên ngắn của từng mục bảo hộ (dùng cả ở thông báo "còn thiếu …") */
export const PPE_LABEL: Record<PpeItem, string> = { goggles: 'Đeo kính', gloves: 'Đeo găng', labelCheck: 'Đọc nhãn' };

const ITEMS: Array<{ key: PpeItem; label: string; Icon: typeof Glasses }> = [
  { key: 'goggles', label: 'Đeo kính', Icon: Glasses },
  { key: 'gloves', label: 'Đeo găng', Icon: Hand },
  { key: 'labelCheck', label: 'Đọc nhãn', Icon: Tag }
];

export function SafetyPpeBar() {
  const ppe = useLabStore((s) => s.ppe);
  const plugin = useLabStore((s) => s.plugin);
  const [showLabels, setShowLabels] = useState(false);
  const required = plugin.ppeRequired;
  const missing = required.filter((k) => !ppe[k]);

  const onItem = (k: PpeItem): void => {
    if (k === 'labelCheck' && !ppe.labelCheck) setShowLabels(true);
    else useLabStore.getState().togglePpe(k);
  };

  if (required.length === 0) return null;

  return (
    <div className="no-print no-scrollbar flex items-center gap-1 overflow-x-auto sm:gap-1.5 border-b border-slate-800 bg-slate-900 px-2 py-1" data-tour="ppe">
      <span className={`hidden shrink-0 items-center gap-1 text-xs font-semibold sm:flex ${missing.length ? 'text-warn' : 'text-ok'}`}>
        <ShieldAlert size={15} /> <span>{missing.length ? `Bảo hộ trước khi làm (${required.length - missing.length}/${required.length}):` : `Đã đủ bảo hộ (${required.length}/${required.length})`}</span>
      </span>
      {ITEMS.filter((x) => required.includes(x.key)).map(({ key, label, Icon }) => {
        const on = ppe[key];
        const need = required.includes(key);
        return (
          <div key={key} className="flex min-w-0 flex-1 items-center gap-0.5 max-sm:max-w-[9rem] sm:flex-none sm:shrink-0 sm:gap-1">
            <button
              className={`btn min-h-[44px] min-w-0 flex-1 flex-col gap-0 whitespace-nowrap !px-1 py-1 text-[11px] leading-tight sm:flex-none sm:flex-row sm:gap-2 sm:!px-2 sm:text-xs md:min-h-[40px] ${on ? 'border-ok bg-emerald-900/50 text-ok' : need ? 'border-amber-500/70' : ''}`}
              data-guide={on ? undefined : 'ppe'}
              onClick={() => onItem(key)}
              aria-pressed={on}
              title={need ? `${label} (bắt buộc cho bài này)` : label}
            >
              {/* Điện thoại: biểu tượng trên, chữ dưới, để đủ cả ba nút trong một màn hình; đã đeo → dấu tích thay biểu tượng */}
              <Icon size={14} className={on ? 'hidden sm:block' : ''} aria-hidden="true" /> {label} {on && <Check size={14} className="order-first sm:order-none" aria-label="đã xong" />}
            </button>
            {/* Trên thanh bảo hộ chỉ hiện biểu tượng "i" (nhãn chữ vẫn còn ở aria-label / title) */}
            <PpeInfoButton item={key} className="border-transparent !bg-transparent max-sm:!min-w-[32px] max-sm:!px-1 [&>span]:!hidden" />
          </div>
        );
      })}
      {showLabels && (
        <ModalShell
          title="Kiểm tra nhãn hóa chất"
          onClose={() => setShowLabels(false)}
          icon={<Tag size={18} />}
          footer={
            <>
              <button className="btn" onClick={() => setShowLabels(false)}>
                Đóng
              </button>
              <button
                className="btn-primary"
                onClick={() => {
                  if (!useLabStore.getState().ppe.labelCheck) useLabStore.getState().togglePpe('labelCheck');
                  setShowLabels(false);
                }}
              >
                Tôi đã đọc kĩ nhãn
              </button>
            </>
          }
        >
          {plugin.chemicals.length === 0 ? (
            <p className="text-sm text-slate-300">Bài này không dùng hóa chất nguy hiểm. Vẫn cần giữ gìn dụng cụ cẩn thận.</p>
          ) : (
            <ul className="space-y-2">
              {plugin.chemicals.map((c) => (
                <li key={c.name} className="rounded-lg border-2 border-amber-500/60 bg-amber-50 p-3 text-slate-900">
                  <div className="flex items-baseline justify-between gap-2">
                    <b className="text-base" {...lessonMark(plugin, c.name)}>{c.name}</b>
                    <span className="font-sans text-lg font-semibold tracking-wide">{c.formula}</span>
                  </div>
                  <div className="text-sm">Nồng độ: <LessonText plugin={plugin} text={c.concentration} /></div>
                  <div className="mt-1 flex flex-wrap gap-1">
                    {c.hazards.map((h) => (
                      <span key={h} className="chip bg-red-600 text-white">
                        <TriangleAlert size={12} aria-hidden="true" /> <LessonText plugin={plugin} text={h} />
                      </span>
                    ))}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </ModalShell>
      )}
    </div>
  );
}
