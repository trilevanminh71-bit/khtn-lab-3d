/**
 * components/teacher/OverviewView.tsx — "Tổng quan lớp": 4 chỉ số trên một hàng và bảng bài nộp sắp xếp được.
 * Đầu vào: bài đã lọc (bảng) và bài thật trong phạm vi (chỉ số). Đầu ra: bấm một dòng để mở ngăn chi tiết.
 */
import { ArrowDown, ArrowUp, Check, TriangleAlert } from 'lucide-react';
import { useState } from 'react';
import { fmtVi } from '../../services/appServices';
import { flagLabel, FLAG_LABELS } from '../../utils/integrityFlags';
import { isFlagged, PASS_SCORE, sortRows, summarize, type SortDir, type SortKey } from '../../utils/teacherStats';
import type { SubmissionRecord } from '../../types/lab';
import { useLabStore } from '../../store/useLabStore';
import { lessonNameMark, nameMark, nameText, NO_I18N } from '../../i18n/userText';

const SOURCE = { local: 'Máy này', qr: 'QR', lan: 'LAN', seed: 'Mẫu' } as const;

const COLUMNS: Array<[SortKey, string]> = [
  ['classCode', 'Lớp'],
  ['studentCode', 'Mã HS'],
  ['studentName', 'Họ tên'],
  ['lesson', 'Bài'],
  ['score', 'Điểm'],
  ['relErrorPercent', 'Sai số'],
  ['createdAt', 'Ngày nộp']
];

export function Kpis({ rows }: { rows: SubmissionRecord[] }) {
  const s = summarize(rows);
  const items = [
    { label: 'Tổng bài nộp', value: String(s.total), note: 'bài của học sinh thật', tone: '' },
    { label: 'Điểm trung bình', value: s.average === null ? '—' : fmtVi(s.average, 1), note: 'thang 100', tone: '' },
    { label: 'Tỷ lệ đạt chuẩn', value: s.passRate === null ? '—' : `${fmtVi(s.passRate, 0)}%`, note: `điểm từ ${PASS_SCORE} trở lên`, tone: 'text-ok' },
    { label: 'Số bài cần lưu ý', value: String(s.attention), note: 'chưa đạt hoặc nghi vấn', tone: s.attention ? 'text-warn' : '' }
  ];
  return (
    <dl className="mb-3 grid grid-cols-2 gap-2 lg:grid-cols-4">
      {items.map((k) => (
        <div key={k.label} className="card p-3">
          <dt className="text-xs font-semibold uppercase tracking-wide text-slate-400">{k.label}</dt>
          <dd className={`text-3xl font-bold ${k.tone}`}>{k.value}</dd>
          <dd className="text-xs text-slate-400">{k.note}</dd>
        </div>
      ))}
    </dl>
  );
}

interface Props {
  rows: SubmissionRecord[];
  lessonName: (id: string) => string;
  onOpen: (r: SubmissionRecord) => void;
}

export function SubmissionTable({ rows, lessonName, onOpen }: Props) {
  const [sort, setSort] = useState<{ key: SortKey; dir: SortDir }>({ key: 'createdAt', dir: 'desc' });
  const plugins = useLabStore((s) => s.plugins);
  const sorted = sortRows(rows, sort.key, sort.dir, lessonName);
  const toggle = (key: SortKey): void => setSort((s) => ({ key, dir: s.key === key && s.dir === 'asc' ? 'desc' : 'asc' }));
  return (
    <div className="overflow-x-auto">
      <table className="w-full whitespace-nowrap text-sm">
        <thead>
          <tr className="border-b border-slate-700 text-left text-slate-400">
            {COLUMNS.map(([key, label]) => (
              <th key={key} className="p-2" aria-sort={sort.key === key ? (sort.dir === 'asc' ? 'ascending' : 'descending') : 'none'}>
                <button type="button" className="inline-flex items-center gap-1 font-semibold hover:text-slate-200" onClick={() => toggle(key)}>
                  {label}
                  {sort.key === key && (sort.dir === 'asc' ? <ArrowUp size={13} aria-hidden="true" /> : <ArrowDown size={13} aria-hidden="true" />)}
                </button>
              </th>
            ))}
            <th className="p-2">Trước→Sau</th>
            <th className="p-2">Kiểm tra</th>
          </tr>
        </thead>
        <tbody>
          {sorted.slice(0, 300).map((r) => (
            <tr key={r.uid} className={`cursor-pointer border-b border-slate-800 hover:bg-slate-800 ${r.source === 'seed' ? 'italic text-slate-500' : ''}`} onClick={() => onOpen(r)}>
              <td className="p-2" {...NO_I18N}>{r.classCode}</td>
              <td className="p-2" {...NO_I18N}>{r.studentCode}</td>
              <td className="p-2">
                <button type="button" className="font-semibold underline-offset-2 hover:underline" aria-label={`Xem bài của ${nameText(r.studentName || r.studentCode)}`}>
                  <span {...nameMark(r.studentName || r.studentCode)}>{r.studentName || r.studentCode}</span>
                </button>
              </td>
              <td className="p-2" {...lessonNameMark(plugins, r.pluginId)}>{lessonName(r.pluginId)}</td>
              <td className={`p-2 font-bold ${r.score >= 75 ? 'text-ok' : r.score < PASS_SCORE ? 'text-danger' : ''}`}>{r.score}</td>
              <td className="p-2">{r.relErrorPercent >= 999 ? '—' : `${fmtVi(r.relErrorPercent, 1)}%`}</td>
              <td className="p-2">
                {new Date(r.createdAt).toLocaleDateString('vi-VN')} <span className="text-xs text-slate-500">· {SOURCE[r.source]}</span>
              </td>
              <td className="p-2">
                {r.preScore}/{r.preMax} → {r.postScore}/{r.postMax}
              </td>
              <td className="p-2">
                <div className="flex flex-wrap items-center gap-1">
                  {r.serverRejected?.length ? <span className="chip bg-red-900/60 text-red-200" title={r.serverRejected.join(' ')}>Bị từ chối</span> : null}
                  {(r.flags ?? []).map((f) => (
                    <span key={f} className="chip bg-amber-900/60 text-amber-200" title={FLAG_LABELS[f]?.hint ?? f}>
                      <TriangleAlert size={12} aria-hidden="true" />
                      {flagLabel(f)}
                    </span>
                  ))}
                  {!isFlagged(r) && r.synced && r.flags !== undefined && <span className="text-ok" title="Máy chủ đã kiểm tra, không có nghi vấn"><Check size={15} aria-label="đã kiểm tra" /></span>}
                  {r.source !== 'seed' && r.synced && r.flags === undefined && !r.serverRejected?.length && <span className="text-xs text-slate-500">chưa kiểm tra</span>}
                  {r.source !== 'seed' && !r.synced && !r.serverRejected?.length && <span className="text-xs text-slate-500">chưa gửi</span>}
                </div>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
