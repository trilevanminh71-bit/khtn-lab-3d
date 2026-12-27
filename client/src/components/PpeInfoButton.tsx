/**
 * components/PpeInfoButton.tsx — Nút "i" giải thích một mục bảo hộ (kính, găng, đọc nhãn).
 * Mở hộp thoại ModalShell: chức năng chung, bảo vệ khỏi gì, cách dùng đúng, "Trong bài này" (plugin.ppeNotes)
 * và điều ứng dụng làm. Esc đóng hộp và trả tiêu điểm về nút (do ModalShell xử lí). Nút này KHÔNG đổi trạng thái đeo.
 */
import { useState } from 'react';
import { Info } from 'lucide-react';
import { PPE_INFO } from '../data/ppeInfo';
import { useLabStore } from '../store/useLabStore';
import { ModalShell } from './ModalShell';
import type { PpeItem } from '../types/lab';
import { authoredMark } from '../i18n/userText';

export function PpeInfoButton({ item, className = '' }: { item: PpeItem; className?: string }) {
  const [open, setOpen] = useState(false);
  const info = PPE_INFO[item];
  return (
    <>
      <button
        type="button"
        className={`btn inline-flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center !px-2 sm:min-h-[36px] sm:min-w-[36px] ${className}`}
        aria-label={`Giải thích ${info.name.toLowerCase()}`}
        title={`Giải thích ${info.name.toLowerCase()}`}
        aria-haspopup="dialog"
        onClick={() => setOpen(true)}
      >
        <Info size={16} aria-hidden="true" /><span className="ml-1 hidden text-xs font-semibold sm:inline">Tác dụng</span>
      </button>
      {open && (
        <ModalShell
          title={info.name}
          icon={<Info size={18} />}
          onClose={() => setOpen(false)}
          footer={
            <button type="button" className="btn-primary" onClick={() => setOpen(false)}>
              Đã hiểu
            </button>
          }
        >
          <PpeInfoBody item={item} />
        </ModalShell>
      )}
    </>
  );
}

/** Nội dung giải thích một mục bảo hộ (dùng cả trong hộp "Dụng cụ & trang bị – chú thích") */
export function PpeInfoBody({ item }: { item: PpeItem }) {
  const plugin = useLabStore((s) => s.plugin);
  const note = plugin.ppeNotes?.[item];
  const info = PPE_INFO[item];
  return (
    <div className="space-y-3 text-sm text-slate-200">
      <section>
        <h3 className="font-semibold text-slate-100">Chức năng</h3>
        <p>{info.function}</p>
      </section>
      <section>
        <h3 className="font-semibold text-slate-100">Bảo vệ khỏi</h3>
        <ul className="list-disc pl-5">
          {info.protectsFrom.map((x) => (
            <li key={x}>{x}</li>
          ))}
        </ul>
      </section>
      <section>
        <h3 className="font-semibold text-slate-100">Cách dùng đúng</h3>
        <ul className="list-disc pl-5">
          {info.howTo.map((x) => (
            <li key={x}>{x}</li>
          ))}
        </ul>
      </section>
      {note && (
        <section className="rounded-lg border-2 border-amber-500/70 bg-amber-50 p-2 text-slate-900">
          <h3 className="font-semibold">Trong bài này:</h3>
          <p {...authoredMark(plugin, note)}>{note}</p>
        </section>
      )}
      <section className="rounded-lg border border-slate-700 p-2">
        <h3 className="font-semibold text-slate-100">Trong ứng dụng</h3>
        <p>{info.inApp}</p>
      </section>
    </div>
  );
}
