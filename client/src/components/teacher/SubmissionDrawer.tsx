/**
 * components/teacher/SubmissionDrawer.tsx — Ngăn bên phải: chi tiết một bài nộp và in lại phiếu A4.
 * Đầu vào: bản ghi bài nộp + bài học. Đầu ra: phiếu trắng in được. Bảng số liệu, kết luận và điểm từng tiêu chí
 * chỉ có khi bản ghi giữ `sheet` (bài thu bằng QR không mang theo — phiếu in ghi rõ).
 */
import { FileSearch, Printer, X } from 'lucide-react';
import { useRef } from 'react';
import { getMisconception } from '../../data/misconceptionKB';
import { fmtVi } from '../../services/appServices';
import { flagLabel } from '../../utils/integrityFlags';
import { printElement } from '../../utils/printSheet';
import { useModalKeyboard } from '../ModalShell';
import { TrialTable } from '../TrialTable';
import type { LabPluginDef, SubmissionRecord } from '../../types/lab';
import { lessonMark, lessonText, nameMark, nameText, NO_I18N } from '../../i18n/userText';

interface Props {
  record: SubmissionRecord;
  plugin: LabPluginDef | undefined;
  schoolName: string;
  onClose: () => void;
  onShowEvents: (uid: string) => void;
}

export function SubmissionDrawer({ record: r, plugin, schoolName, onClose, onShowEvents }: Props) {
  const sheetRef = useRef<HTMLDivElement>(null);
  const drawerRef = useModalKeyboard<HTMLElement>(onClose);

  const rows: Array<[string, string]> = [
    ['Điểm báo cáo', `${r.score}/100`],
    ['Trắc nghiệm trước → sau', `${r.preScore}/${r.preMax} → ${r.postScore}/${r.postMax}`],
    ['Kết quả học sinh tính', Number.isFinite(r.resultValue) ? `${fmtVi(r.resultValue, plugin ? plugin.result.decimals + 1 : 2)} ${plugin?.result.unit ?? ''}` : 'không có'],
    ['Sai số tương đối', r.relErrorPercent >= 999 ? '—' : `${fmtVi(r.relErrorPercent, 1)}%`],
    ['Thời gian làm', `${fmtVi(r.durationSec / 60, 1)} phút`],
    ['Kiểm tra của máy chủ', [...(r.serverRejected ?? []), ...(r.flags ?? []).map(flagLabel)].join(', ') || 'không có nghi vấn được ghi']
  ];
  const mistakes = r.misconceptions.map(getMisconception).filter((m) => m !== undefined);

  return (
    <div className="modal-backdrop fixed inset-0 z-[70] flex justify-end bg-black/60" onClick={onClose}>
      <aside ref={drawerRef} tabIndex={-1} className="card modal-card flex h-full w-full max-w-2xl flex-col rounded-none outline-none" role="dialog" aria-modal="true" aria-label={`Bài của ${nameText(r.studentName || r.studentCode)}`} onClick={(e) => e.stopPropagation()}>
        <header className="flex items-center gap-2 border-b border-slate-700 px-4 py-3">
          <b className="min-w-0 flex-1 truncate" {...nameMark(r.studentName || r.studentCode)}>{r.studentName || r.studentCode} · {r.classCode}</b>
          {r.synced && r.source !== 'seed' && (
            <button type="button" className="btn text-xs" onClick={() => onShowEvents(r.uid)}>
              <FileSearch size={14} /> Nhật kí thao tác
            </button>
          )}
          <button type="button" className="btn-primary text-xs" onClick={() => printElement(sheetRef.current, `Phiếu báo cáo – ${r.studentName || r.studentCode}`)}>
            <Printer size={14} /> In phiếu A4
          </button>
          <button type="button" className="btn-ghost min-h-0 p-1.5" onClick={onClose} aria-label="Đóng">
            <X size={18} />
          </button>
        </header>
        <div className="flex-1 overflow-y-auto p-3">
          <div ref={sheetRef} id="print-report" className="space-y-3 bg-white p-4 text-sm text-slate-900">
            <div className="border-b-2 border-slate-800 pb-2 text-center">
              <p className="text-xs uppercase" {...(schoolName.trim() ? NO_I18N : {})}>{schoolName.trim() || 'Trường: ……………………………………'}</p>
              <h2 className="text-base font-bold uppercase">Phiếu báo cáo thí nghiệm</h2>
              <p className="font-semibold" {...lessonMark(plugin, plugin?.title)}>{plugin?.title ?? r.pluginId}</p>
              <p className="text-xs" {...lessonMark(plugin, plugin?.sgkRef)}>{plugin?.sgkRef}</p>
            </div>
            <p>
              <b>Học sinh:</b> <span {...nameMark(r.studentName)}>{r.studentName || '—'}</span> · <b>Mã HS:</b> <span {...NO_I18N}>{r.studentCode}</span> · <b>Lớp:</b> <span {...NO_I18N}>{r.classCode}</span> · <b>Ngày nộp:</b> {new Date(r.createdAt).toLocaleDateString('vi-VN')}
            </p>
            <table className="w-full border-collapse text-xs">
              <tbody>
                {rows.map(([k, v]) => (
                  <tr key={k}>
                    <td className="w-48 border border-slate-400 p-1 font-semibold">{k}</td>
                    <td className="border border-slate-400 p-1">{v}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            {r.sheet && plugin ? (
              <>
                <h3 className="font-bold">Bảng số liệu ({r.sheet.trials.length} lần đo)</h3>
                <TrialTable plugin={plugin} trials={r.sheet.trials} print />
                <h3 className="font-bold">Kết luận của học sinh</h3>
                <p className="whitespace-pre-wrap rounded border border-slate-300 p-2" {...(r.sheet.conclusion ? NO_I18N : {})}>{r.sheet.conclusion || '(Chưa viết kết luận)'}</p>
                <h3 className="font-bold">Điểm từng tiêu chí</h3>
                <table className="w-full border-collapse text-xs">
                  <tbody>
                    {r.sheet.criteria.map((c) => (
                      <tr key={c.id}>
                        <td className="border border-slate-400 p-1 font-semibold">{c.label}</td>
                        <td className="border border-slate-400 p-1 text-center">{c.earned}/{c.max}</td>
                        <td className="border border-slate-400 p-1">{lessonText(plugin, c.explanation)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </>
            ) : (
              <p className="rounded border border-slate-300 p-2 text-xs">Phiếu tóm tắt: bài này không kèm bảng số liệu, kết luận và điểm từng tiêu chí (bài thu bằng mã QR, dữ liệu mẫu hoặc bài nộp trước khi cập nhật).</p>
            )}
            {mistakes.length > 0 && (
              <div className="text-xs">
                <b>Ngộ nhận cần lưu ý:</b>
                <ul className="list-disc pl-4">
                  {mistakes.map((m) => (
                    <li key={m.id}>
                      <b>{m.title}</b> — {m.remedy}
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        </div>
      </aside>
    </div>
  );
}
