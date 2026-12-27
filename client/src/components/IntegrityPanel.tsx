/**
 * components/IntegrityPanel.tsx — Trong Cổng giáo viên: danh sách bài bị máy chủ từ chối và trình xem nhật kí thao tác
 * của một bài nộp (lấy từ máy chủ, học sinh không xóa được).
 */
import { useEffect, useState } from 'react';
import { ShieldAlert, X } from 'lucide-react';
import { apiFetch } from '../services/appServices';
import { useLabStore } from '../store/useLabStore';
import { lessonNameMark, NO_I18N } from '../i18n/userText';

export interface RejectedRow {
  uid: string;
  classCode: string;
  studentCode: string;
  pluginId: string;
  reasons: string[];
  receivedAt: number;
}

interface EventRow {
  at: number;
  type: string;
  detail: string;
}

/** Tên thao tác dễ đọc cho giáo viên */
const EVENT_NAMES: Record<string, string> = {
  measure: 'Đo',
  'commit-trial': 'Ghi vào bảng',
  'manual-trial': 'Nhập tay',
  'delete-trial': 'Xóa lần đo',
  'flag-trial': 'Đánh dấu lỗi',
  quiz: 'Trắc nghiệm',
  reset: 'Làm lại',
  step: 'Làm bước',
  param: 'Chỉnh thông số'
};

function EventsViewer({ uid, onClose }: { uid: string; onClose: () => void }) {
  const [token, setToken] = useState(() => {
    try {
      return sessionStorage.getItem('khtn-admin-token') ?? '';
    } catch {
      return '';
    }
  });
  const [data, setData] = useState<{ flags: string[]; events: EventRow[] } | null>(null);
  const [err, setErr] = useState('');
  /** true = cần mã quản trị (401) → hiện ô nhập mã */
  const [needToken, setNeedToken] = useState(false);
  const load = async (t: string): Promise<void> => {
    setErr('');
    setNeedToken(false);
    try {
      const r = await apiFetch<{ flags: string[]; events: EventRow[] }>(`/api/submissions/${encodeURIComponent(uid)}/events`, t ? { headers: { 'X-Admin-Token': t } } : {});
      setData({ flags: Array.isArray(r.flags) ? r.flags : [], events: Array.isArray(r.events) ? r.events : [] });
    } catch (e) {
      const m = e instanceof Error ? e.message : String(e);
      if (m.includes('401')) {
        setNeedToken(true);
        setErr('Máy chủ yêu cầu mã quản trị.');
      } else if (m.includes('404')) setErr('Không có nhật kí: máy chủ đang chạy bản cũ (cần cập nhật và khởi động lại) hoặc bài chưa có trên máy chủ.');
      else setErr(`Không tải được nhật kí: ${m}`);
    }
  };
  useEffect(() => {
    void load(token);
    // Chỉ tải lại khi đổi bài; mã quản trị được gửi khi bấm "Xem"
  }, [uid]);
  return (
    <section className="mb-2 rounded-lg border border-slate-600 p-2" aria-label="Nhật kí thao tác">
      <div className="mb-1 flex items-center justify-between text-sm font-semibold">
        <span>Nhật kí thao tác · {uid}</span>
        <button className="rounded p-1 hover:bg-slate-800" onClick={onClose} aria-label="Đóng nhật kí">
          <X size={14} />
        </button>
      </div>
      {err && !needToken && <p className="text-xs text-warn">{err}</p>}
      {needToken && (
        <form
          className="flex flex-wrap items-center gap-1 text-xs"
          onSubmit={(e) => {
            e.preventDefault();
            try {
              sessionStorage.setItem('khtn-admin-token', token);
            } catch {
              /* trình duyệt chặn bộ nhớ phiên → vẫn dùng mã cho lần này */
            }
            void load(token);
          }}
        >
          <span className="text-warn">{err}</span>
          <input className="input w-48 py-1 text-xs" type="password" value={token} onChange={(e) => setToken(e.target.value)} placeholder="Mã quản trị máy chủ (ADMIN_TOKEN)" aria-label="Mã quản trị máy chủ" autoComplete="off" />
          <button className="btn py-1 text-xs" type="submit">Xem</button>
        </form>
      )}
      {data && (
        <div className="max-h-52 overflow-auto text-xs">
          {data.events.length === 0 ? (
            <p className="text-slate-400">Bài này không kèm nhật kí (gửi từ phiên bản cũ).</p>
          ) : (
            <table className="w-full">
              <tbody>
                {data.events.map((e, i) => (
                  <tr key={`${e.at}-${i}`} className="border-b border-slate-800">
                    <td className="whitespace-nowrap p-0.5 font-mono text-slate-400">{new Date(e.at).toLocaleTimeString('vi-VN')}</td>
                    <td className="whitespace-nowrap p-0.5">{EVENT_NAMES[e.type] ?? e.type}</td>
                    <td className="break-all p-0.5 text-slate-300" {...NO_I18N}>{e.detail}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      )}
    </section>
  );
}

export function IntegrityPanel({ rejected, pName, eventsUid, onCloseEvents }: { rejected: RejectedRow[]; pName: (id: string) => string; eventsUid: string | null; onCloseEvents: () => void }) {
  const plugins = useLabStore((s) => s.plugins);
  return (
    <>
      {eventsUid && <EventsViewer uid={eventsUid} onClose={onCloseEvents} />}
      {rejected.length > 0 && (
        <details className="mb-2 rounded-lg border border-red-700/70 p-2">
          <summary className="flex cursor-pointer items-center gap-1.5 text-sm font-semibold text-red-200">
            <ShieldAlert size={15} /> {rejected.length} bài bị máy chủ từ chối (không tính vào thống kê)
          </summary>
          <div className="mt-1 overflow-x-auto">
            <table className="w-full whitespace-nowrap text-xs">
              <thead>
                <tr className="border-b border-slate-700 text-left text-slate-400">
                  <th className="p-1">Lớp</th>
                  <th className="p-1">Mã HS</th>
                  <th className="p-1">Bài</th>
                  <th className="p-1">Lí do</th>
                  <th className="p-1">Lúc</th>
                </tr>
              </thead>
              <tbody>
                {rejected.map((r) => (
                  <tr key={r.uid} className="border-b border-slate-800">
                    <td className="p-1" {...NO_I18N}>{r.classCode}</td>
                    <td className="p-1" {...NO_I18N}>{r.studentCode}</td>
                    <td className="p-1" {...lessonNameMark(plugins, r.pluginId)}>{pName(r.pluginId)}</td>
                    <td className="p-1">{r.reasons.join(' ')}</td>
                    <td className="whitespace-nowrap p-1">{r.receivedAt ? new Date(r.receivedAt).toLocaleString('vi-VN') : ''}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </details>
      )}
    </>
  );
}
