/**
 * components/EquipmentNotesPanel.tsx — Mục thu gọn "Dụng cụ & trang bị (chú thích)" trong bảng bài học.
 * a) Đồ bảo hộ bài yêu cầu: một dòng chức năng + nút giải thích; b) Dụng cụ: chức năng, tác dụng, lưu ý
 * (nguồn: plugin.equipmentNotes, nếu thiếu thì tủ dụng cụ equipmentCatalog). Mặc định thu gọn.
 */
import { useState } from 'react';
import { ChevronDown, ShieldAlert, TriangleAlert } from 'lucide-react';
import { PPE_INFO } from '../data/ppeInfo';
import { equipmentLinesFor } from '../data/equipmentNotes';
import { useLabStore } from '../store/useLabStore';
import { PpeInfoButton } from './PpeInfoButton';

export function EquipmentNotesPanel() {
  const plugin = useLabStore((s) => s.plugin);
  const [open, setOpen] = useState(false);
  const lines = equipmentLinesFor(plugin);
  if (plugin.ppeRequired.length === 0 && lines.length === 0) return null;
  return (
    <section className="rounded-lg border border-slate-700" data-testid="equipment-notes">
      <button
        type="button"
        className="flex min-h-[42px] w-full items-center justify-between gap-2 px-3 text-left text-sm font-semibold text-slate-200 hover:bg-slate-800"
        aria-expanded={open}
        aria-controls="equipment-notes-body"
        onClick={() => setOpen((v) => !v)}
      >
        Dụng cụ &amp; trang bị (chú thích)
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
                      <b>{PPE_INFO[k].name}:</b> {plugin.ppeNotes?.[k] ?? PPE_INFO[k].short}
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
                    <p className="font-semibold text-slate-100">{l.name}</p>
                    <p>
                      <b>Chức năng:</b> {l.role}
                    </p>
                    {l.purpose && (
                      <p>
                        <b>Tác dụng:</b> {l.purpose}
                      </p>
                    )}
                    {l.caution && (
                      <p className="text-amber-200">
                        <TriangleAlert size={13} className="mr-1 inline align-[-2px]" aria-hidden="true" />
                        <b>Lưu ý:</b> {l.caution}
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
