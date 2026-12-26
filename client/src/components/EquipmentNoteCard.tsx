/**
 * components/EquipmentNoteCard.tsx — Thẻ chú thích nhỏ hiện ở đáy khung 3D khi học sinh chạm một dụng cụ có chú thích.
 * Nội dung: tên, chức năng, tác dụng, lưu ý. Có nút đóng; không chặn thao tác 3D bên ngoài thẻ.
 */
import { TriangleAlert, X } from 'lucide-react';
import type { EquipmentLine } from '../data/equipmentNotes';

export function EquipmentNoteCard({ note, onClose, onNeverShow }: { note: EquipmentLine; onClose: () => void; onNeverShow: () => void }) {
  return (
    <div
      className="no-print absolute bottom-28 left-2 right-2 z-20 mx-auto max-h-[50%] max-w-md overflow-y-auto rounded-xl border-2 border-lab-500 bg-slate-900/95 p-2.5 pr-10 text-sm text-slate-100 shadow-xl"
      role="status"
      aria-live="polite"
      data-testid="equipment-note-card"
    >
      <button type="button" className="absolute right-1 top-1 flex min-h-[40px] min-w-[40px] items-center justify-center rounded-full text-slate-300 hover:bg-slate-700" onClick={onClose} aria-label="Đóng chú thích dụng cụ" title="Đóng">
        <X size={18} aria-hidden="true" />
      </button>
      <p className="break-words font-bold text-lab-400">{note.name}</p>
      <p className="break-words">
        <b>Chức năng:</b> {note.role}
      </p>
      {note.purpose && (
        <p className="break-words">
          <b>Tác dụng:</b> {note.purpose}
        </p>
      )}
      {note.caution && (
        <p className="break-words text-amber-200">
          <TriangleAlert size={13} className="mr-1 inline align-[-2px]" aria-hidden="true" />
          <b>Lưu ý:</b> {note.caution}
        </p>
      )}
      <button type="button" className="mt-1 min-h-[36px] text-xs font-semibold text-slate-300 underline hover:text-white" onClick={onNeverShow}>
        Không tự hiện thẻ này nữa
      </button>
    </div>
  );
}
