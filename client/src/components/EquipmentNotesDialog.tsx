/**
 * components/EquipmentNotesDialog.tsx — Hộp thoại lớn "Dụng cụ & trang bị – chú thích" của bài đang mở.
 * Nội dung: (a) từng mục bảo hộ: chức năng, bảo vệ khỏi, cách dùng đúng, "Trong bài này" (plugin.ppeNotes);
 * (b) từng dụng cụ: Chức năng, Tác dụng, Lưu ý (plugin.equipmentNotes, thiếu thì lấy từ tủ dụng cụ).
 * Mở từ nút "Chú thích dụng cụ" ở đầu bảng bài học. Chỉ đọc, không đổi trạng thái đeo bảo hộ.
 */
import { BookOpen, ShieldAlert, TriangleAlert } from 'lucide-react';
import { PPE_INFO } from '../data/ppeInfo';
import { equipmentLinesFor } from '../data/equipmentNotes';
import { useLabStore } from '../store/useLabStore';
import { ModalShell } from './ModalShell';
import { PpeInfoBody } from './PpeInfoButton';
import { authoredMark } from '../i18n/userText';

/** Bài này có chú thích hoặc đồ bảo hộ để hiển thị không (quyết định có hiện nút mở hộp thoại) */
export function useHasEquipmentNotes(): boolean {
  const plugin = useLabStore((s) => s.plugin);
  return plugin.ppeRequired.length > 0 || equipmentLinesFor(plugin).length > 0;
}

export function EquipmentNotesDialog({ onClose }: { onClose: () => void }) {
  const plugin = useLabStore((s) => s.plugin);
  const lines = equipmentLinesFor(plugin);
  return (
    <ModalShell
      wide
      title="Dụng cụ & trang bị – chú thích"
      icon={<BookOpen size={18} />}
      onClose={onClose}
      footer={
        <button type="button" className="btn-primary" onClick={onClose}>
          Đã hiểu
        </button>
      }
    >
      <div className="space-y-4 text-sm text-slate-200" data-testid="equipment-notes-dialog">
        {plugin.ppeRequired.length > 0 && (
          <section>
            <h3 className="mb-2 flex items-center gap-1.5 text-base font-bold text-slate-100">
              <ShieldAlert size={18} aria-hidden="true" /> Đồ bảo hộ cần có
            </h3>
            <div className="space-y-2">
              {plugin.ppeRequired.map((k) => (
                <article key={k} className="rounded-lg border border-slate-700 p-2.5">
                  <h4 className="mb-1 text-sm font-bold text-lab-400">{PPE_INFO[k].name}</h4>
                  <PpeInfoBody item={k} />
                </article>
              ))}
            </div>
          </section>
        )}
        <section>
          <h3 className="mb-2 text-base font-bold text-slate-100">Dụng cụ trong bài</h3>
          {lines.length > 0 ? (
            <ul className="space-y-2">
              {lines.map((l) => (
                <li key={l.name} className="break-words rounded-lg border border-slate-700 p-2.5">
                  <p className="font-semibold text-slate-100" {...authoredMark(plugin, l.name)}>{l.name}</p>
                  <p>
                    <b>Chức năng:</b> <span {...authoredMark(plugin, l.role)}>{l.role}</span>
                  </p>
                  {l.purpose && (
                    <p>
                      <b>Tác dụng:</b> <span {...authoredMark(plugin, l.purpose)}>{l.purpose}</span>
                    </p>
                  )}
                  {l.caution && (
                    <p className="text-amber-200">
                      <TriangleAlert size={14} className="mr-1 inline align-[-2px]" aria-hidden="true" />
                      <b>Lưu ý:</b> <span {...authoredMark(plugin, l.caution)}>{l.caution}</span>
                    </p>
                  )}
                  {l.ppe.length > 0 && <p className="text-xs text-slate-400">Nên có: {l.ppe.map((k) => PPE_INFO[k].name.toLowerCase()).join(', ')}.</p>}
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-xs text-slate-400">Bài này chưa có chú thích dụng cụ riêng.</p>
          )}
        </section>
      </div>
    </ModalShell>
  );
}
