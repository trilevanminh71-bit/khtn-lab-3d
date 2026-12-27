/**
 * components/EquipmentNotesPanel.tsx — Mục thu gọn "Dụng cụ & trang bị (chú thích)" trong bảng bài học.
 * a) Đồ bảo hộ bài yêu cầu: một dòng chức năng + nút giải thích; b) Dụng cụ: chức năng, tác dụng, lưu ý
 * (nguồn: plugin.equipmentNotes, nếu thiếu thì tủ dụng cụ equipmentCatalog).
 * Mặc định MỞ lần đầu mở bài; trạng thái thu gọn nhớ theo từng bài (localStorage atomix_equipnotes_open:<idBài>).
 * Dùng với key={plugin.id} để đổi bài thì đọc lại trạng thái.
 */
import { useState } from 'react';
import { BookOpen, ChevronDown, ShieldAlert, TriangleAlert } from 'lucide-react';
import { PPE_INFO } from '../data/ppeInfo';
import { equipmentLinesFor } from '../data/equipmentNotes';
import { useLabStore } from '../store/useLabStore';
import { PpeInfoButton } from './PpeInfoButton';
import { authoredMark } from '../i18n/userText';

const OPEN_KEY = 'atomix_equipnotes_open:';

function readOpen(pluginId: string): boolean {
  try {
    return localStorage.getItem(OPEN_KEY + pluginId) !== '0';
  } catch {
    return true;
  }
}

export function EquipmentNotesPanel() {
  const plugin = useLabStore((s) => s.plugin);
  const [open, setOpen] = useState(() => readOpen(plugin.id));
  const toggle = (): void => {
    const next = !open;
    setOpen(next);
    try {
      localStorage.setItem(OPEN_KEY + plugin.id, next ? '1' : '0');
    } catch {
      /* bộ nhớ bị chặn — chỉ đổi trong phiên */
    }
  };
  const lines = equipmentLinesFor(plugin);
  if (plugin.ppeRequired.length === 0 && lines.length === 0) return null;
  return (
    <section className="rounded-lg border-2 border-lab-500/70 bg-slate-900/30" data-testid="equipment-notes">
      <button
        type="button"
        className="flex min-h-[42px] w-full items-center justify-between gap-2 px-3 text-left text-sm font-semibold text-slate-200 hover:bg-slate-800"
        aria-expanded={open}
        aria-controls="equipment-notes-body"
        onClick={toggle}
      >
        <span className="flex items-center gap-1.5"><BookOpen size={16} className="text-lab-400" aria-hidden="true" />Dụng cụ &amp; trang bị (chú thích)</span>
        <ChevronDown size={16} className={`shrink-0 text-slate-400 transition ${open ? 'rotate-180' : ''}`} aria-hidden="true" />
      </button>
      {open && (
        <div id="equipment-notes-body" className="space-y-3 p-2 pt-1 text-sm text-slate-300">
          {plugin.ppeRequired.length > 0 && (
            <div>
              <h3 className="mb-1 flex items-center gap-1 font-semibold text-slate-100">
                <ShieldAlert size={14} aria-hidden="true" /> Đồ bảo hộ cần có
              </h3>
              <ul className="space-y-1">
                {plugin.ppeRequired.map((k) => (
                  <li key={k} className="flex items-start gap-2 rounded bg-slate-800/60 p-1.5">
                    <div className="min-w-0 flex-1 break-words">
                      <b>{PPE_INFO[k].name}:</b> <span {...authoredMark(plugin, plugin.ppeNotes?.[k])}>{plugin.ppeNotes?.[k] ?? PPE_INFO[k].short}</span>
                    </div>
                    <PpeInfoButton item={k} />
                  </li>
                ))}
              </ul>
            </div>
          )}
          {lines.length > 0 ? (
            <div>
              <h3 className="mb-1 font-semibold text-slate-100">Dụng cụ</h3>
              <ul className="space-y-1.5">
                {lines.map((l) => (
                  <li key={l.name} className="break-words rounded border border-slate-700 p-2">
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
                        <TriangleAlert size={13} className="mr-1 inline align-[-2px]" aria-hidden="true" />
                        <b>Lưu ý:</b> <span {...authoredMark(plugin, l.caution)}>{l.caution}</span>
                      </p>
                    )}
                    {l.ppe.length > 0 && <p className="text-xs text-slate-400">Nên có: {l.ppe.map((k) => PPE_INFO[k].name.toLowerCase()).join(', ')}.</p>}
                  </li>
                ))}
              </ul>
            </div>
          ) : (
            <p className="text-xs text-slate-400">Bài này chưa có chú thích dụng cụ riêng.</p>
          )}
        </div>
      )}
    </section>
  );
}
