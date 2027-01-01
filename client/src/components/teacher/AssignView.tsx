/**
 * components/teacher/AssignView.tsx — Mục "Giao bài" của Cổng giáo viên: chọn bài, lớp, hạn nộp và lời dặn → link và
 * mã QR (sao chép, tải ảnh, in). Danh sách bài đã giao lưu trên máy này, kèm số học sinh của lớp đã nộp kể từ lúc
 * giao theo bài nộp đang có trên máy. Không gọi máy chủ.
 */
import { useEffect, useRef, useState, type FormEvent } from 'react';
import QRCode from 'qrcode';
import { Copy, Download, Link2, Printer, QrCode, Send, Trash2, TriangleAlert } from 'lucide-react';
import { useLabStore } from '../../store/useLabStore';
import { NOTE_MAX, assignmentUrl, cleanNote, dueState, formatDue, isDueDate, issuedAt, studentBaseUrl } from '../../utils/assignment';
import { addAssignment, loadAssignments, removeAssignment, submittedCount, type SavedAssignment } from '../../utils/assignmentList';
import { CLASS_SUGGESTIONS, normalizeClass, validateClass } from '../../utils/userProfile';
import { groupBySubject, inTeacherScope, type TeacherAccount } from '../../utils/teachers';
import { printElement } from '../../utils/printSheet';
import { BUILTIN_PLUGINS } from '../../plugins/pluginRegistry';
import { lessonMark, NO_I18N } from '../../i18n/userText';
import type { LabPluginDef, SubmissionRecord } from '../../types/lab';

const st = useLabStore.getState;

/** Link và mã QR của một bài đã giao; phần nền trắng là thứ được in ra */
function SharePanel({ item, lesson }: { item: SavedAssignment; lesson: LabPluginDef | undefined }) {
  // Link ghi mốc giao (cùng mốc với số bài nộp của giáo viên) để thẻ của học sinh chỉ tính bài nộp từ lúc giao
  const url = assignmentUrl({ ...item, issued: issuedAt(item.createdAt) }, studentBaseUrl(window.location.href));
  const title = lesson?.shortTitle ?? item.pluginId;
  const [img, setImg] = useState('');
  const headRef = useRef<HTMLHeadingElement>(null);
  const boxRef = useRef<HTMLInputElement>(null);
  const sheetRef = useRef<HTMLDivElement>(null);
  const local = /^(localhost|127\.|\[?::1)/.test(window.location.hostname);

  useEffect(() => {
    headRef.current?.focus();
    headRef.current?.scrollIntoView({ block: 'nearest' });
  }, [item.id]);
  useEffect(() => {
    let live = true;
    setImg('');
    QRCode.toDataURL(url, { errorCorrectionLevel: 'M', margin: 2, width: 512 })
      .then((data) => {
        if (live) setImg(data);
      })
      .catch(() => st().toast('warning', 'Không tạo được mã QR — vẫn có thể sao chép đường link.'));
    return () => {
      live = false;
    };
  }, [url]);

  const copy = async (): Promise<void> => {
    try {
      await navigator.clipboard.writeText(url);
      st().toast('success', 'Đã sao chép link giao bài.');
    } catch {
      boxRef.current?.select();
      st().toast('warning', 'Không sao chép tự động được — link đã được bôi đen, bấm Ctrl+C để chép.');
    }
  };

  return (
    <section className="card space-y-3 p-3" aria-labelledby="assign-share-title">
      <h3 id="assign-share-title" ref={headRef} tabIndex={-1} className="font-bold outline-none">Link và mã QR</h3>
      {local && (
        <p className="rounded border border-amber-500 bg-amber-900/30 p-2 text-sm text-amber-200" role="status">
          <TriangleAlert size={14} className="mr-1 inline align-[-2px]" aria-hidden="true" />
          Link đang trỏ tới chính máy này (localhost) nên máy học sinh không mở được. Hãy mở ứng dụng bằng địa chỉ mạng của lớp hoặc tên miền rồi tạo lại.
        </p>
      )}
      <input ref={boxRef} className="input w-full font-mono text-xs" readOnly value={url} aria-label="Link giao bài" onFocus={(e) => e.target.select()} />
      <div className="flex flex-wrap gap-2">
        <button type="button" className="btn-primary min-h-[44px]" onClick={() => void copy()}><Copy size={16} aria-hidden="true" /> Sao chép link</button>
        {img && (
          <a className="btn min-h-[44px]" href={img} download={`giao-bai-${item.classCode}-${item.pluginId}.png`}><Download size={16} aria-hidden="true" /> Tải mã QR</a>
        )}
        <button
          type="button"
          className="btn min-h-[44px]"
          disabled={!img}
          onClick={() => {
            if (!printElement(sheetRef.current, 'Bài được giao')) st().toast('warning', 'Trình duyệt này không in được — hãy tải mã QR rồi in.');
          }}
        >
          <Printer size={16} aria-hidden="true" /> In mã QR
        </button>
      </div>
      {/* Màu đặt thẳng: bản in không mang theo giao diện tối / sáng */}
      <div ref={sheetRef} className="mx-auto w-full max-w-sm space-y-1 rounded-lg border p-4 text-center" style={{ background: '#fff', color: '#000' }}>
        <p className="text-lg font-bold">Bài được giao</p>
        <p className="font-semibold" {...lessonMark(lesson, title)}>{title}</p>
        <p>{`Lớp ${item.classCode}`}</p>
        {item.due && <p>{`Hạn nộp: ${formatDue(item.due)}`}</p>}
        {item.note && <p><b>Lời dặn: </b><span {...NO_I18N}>{item.note}</span></p>}
        {img ? <img src={img} alt="Mã QR giao bài" className="mx-auto h-56 w-56" /> : <p>Đang tạo mã QR…</p>}
        <p className="text-sm">Quét mã bằng máy ảnh điện thoại, đăng nhập rồi làm bài.</p>
        <p className="break-all text-[10px]" {...NO_I18N}>{url}</p>
      </div>
    </section>
  );
}

interface Props {
  /** Bài trong phạm vi môn của giáo viên đang xem */
  lessons: LabPluginDef[];
  /** Mọi bài trên máy (để hiện tên bài đã giao) */
  plugins: LabPluginDef[];
  teacher: TeacherAccount | null;
  /** Mã tài khoản đang đăng nhập; trống = quản trị */
  myId?: string;
  rows: SubmissionRecord[];
}

export function AssignView({ lessons, plugins, teacher, myId, rows }: Props) {
  const [pluginId, setPluginId] = useState(lessons[0]?.id ?? '');
  const [cls, setCls] = useState(teacher?.classes[0] ?? '');
  const [due, setDue] = useState('');
  const [note, setNote] = useState('');
  const [error, setError] = useState('');
  const [list, setList] = useState(loadAssignments);
  const [shownId, setShownId] = useState('');

  const chosen = lessons.find((p) => p.id === pluginId) ?? lessons[0];
  const subjectOf = (id: string): LabPluginDef['subject'] | undefined => plugins.find((p) => p.id === id)?.subject;
  const visible = list.filter((a) => !teacher || a.teacherId === teacher.id || inTeacherScope(a, teacher, subjectOf));
  const shown = visible.find((a) => a.id === shownId);
  const classHints = [...new Set([...(teacher?.classes ?? []), ...CLASS_SUGGESTIONS])];

  const submit = (e: FormEvent): void => {
    e.preventDefault();
    const bad = validateClass(cls) ?? (due && !isDueDate(due) ? 'Hạn nộp chưa đúng, hãy chọn lại ngày.' : null);
    if (bad || !chosen) {
      setError(bad ?? 'Chưa có bài nào để giao.');
      return;
    }
    setError('');
    const item = { pluginId: chosen.id, classCode: normalizeClass(cls), due, note: cleanNote(note) };
    setCls(item.classCode);
    const next = addAssignment(item, myId);
    setList(next);
    setShownId(next[0].id);
    if (!loadAssignments().some((a) => a.id === next[0].id)) st().toast('warning', 'Trình duyệt chặn bộ nhớ nên danh sách bài đã giao không được lưu. Hãy sao chép link ngay.');
  };

  const nameOf = (id: string): string => plugins.find((p) => p.id === id)?.shortTitle ?? id;
  const remove = (a: SavedAssignment): void =>
    st().askConfirm({
      title: 'Xóa bài đã giao?',
      message: 'Chỉ xóa khỏi danh sách trên máy này. Link đã gửi cho học sinh vẫn mở được, bài nộp không bị xóa.',
      confirmLabel: 'Xóa',
      onConfirm: () => setList(removeAssignment(a.id))
    });

  return (
    <div className="space-y-4">
      <form className="card grid gap-3 p-3 sm:grid-cols-2" onSubmit={submit} noValidate>
        <div className="sm:col-span-2">
          <label className="label" htmlFor="as-lesson">Bài thí nghiệm</label>
          <select id="as-lesson" className="input w-full min-w-0" value={chosen?.id ?? ''} onChange={(e) => setPluginId(e.target.value)}>
            {groupBySubject(lessons).map((g) => (
              <optgroup key={g.subject} label={g.label}>
                {g.items.map((p) => <option key={p.id} value={p.id} {...lessonMark(p, p.shortTitle)}>{p.shortTitle}</option>)}
              </optgroup>
            ))}
          </select>
          {chosen && !BUILTIN_PLUGINS.some((p) => p.id === chosen.id) && (
            <p className="mt-1 text-xs text-amber-200">Bài tự soạn chỉ mở được trên máy đã có bài này. Hãy nhập bài vào máy học sinh trước, hoặc giao một bài có sẵn.</p>
          )}
        </div>
        <div>
          <label className="label" htmlFor="as-class">Lớp</label>
          <input id="as-class" className="input w-full uppercase" value={cls} onChange={(e) => setCls(e.target.value)} placeholder="VD: 10T2" list="as-class-list" autoComplete="off" maxLength={10} aria-describedby={error ? 'as-error' : undefined} />
          <datalist id="as-class-list">{classHints.map((c) => <option key={c} value={c} />)}</datalist>
        </div>
        <div>
          <label className="label" htmlFor="as-due">Hạn nộp <span className="font-normal normal-case text-slate-500">(không bắt buộc)</span></label>
          <input id="as-due" type="date" className="input w-full" value={due} onChange={(e) => setDue(e.target.value)} />
        </div>
        <div className="sm:col-span-2">
          <label className="label" htmlFor="as-note">Lời dặn <span className="font-normal normal-case text-slate-500">(không bắt buộc)</span></label>
          <input id="as-note" className="input w-full" value={note} onChange={(e) => setNote(e.target.value)} maxLength={NOTE_MAX} autoComplete="off" />
          <p className="mt-1 text-xs text-slate-400">Tối đa 200 kí tự. Hạn nộp chỉ để nhắc: quá hạn học sinh vẫn làm và nộp được.</p>
        </div>
        {error && <p id="as-error" className="text-sm text-red-400 sm:col-span-2" role="alert">{error}</p>}
        <button type="submit" className="btn-primary min-h-[48px] text-base sm:col-span-2"><Send size={18} aria-hidden="true" /> Tạo link giao bài</button>
      </form>

      {shown && <SharePanel item={shown} lesson={plugins.find((p) => p.id === shown.pluginId)} />}

      <section>
        <h3 className="mb-1 font-bold">Bài đã giao trên máy này</h3>
        <p className="mb-2 text-xs text-slate-400">
          Số học sinh đã nộp đếm từ bài nộp đang có trên máy này (nộp tại máy, quét QR, đồng bộ mạng LAN), không tính bài mẫu và bài bị từ chối. Bài làm ở máy khác chỉ được đếm sau khi thầy cô thu bài, và có thể bị sót nếu đồng hồ máy đó chạy chậm hơn máy này.
        </p>
        {visible.length === 0 && <p className="text-sm text-slate-400">Chưa giao bài nào trên máy này.</p>}
        <ul className="space-y-2">
          {visible.map((a) => {
            const lesson = plugins.find((p) => p.id === a.pluginId);
            return (
              <li key={a.id} className="card flex flex-col gap-2 p-3 sm:flex-row sm:items-center">
                <div className="min-w-0 flex-1">
                  <p className="font-semibold" {...lessonMark(lesson, nameOf(a.pluginId))}>{nameOf(a.pluginId)}</p>
                  <p className="text-xs text-slate-400">{`Lớp ${a.classCode} · giao ngày ${new Date(a.createdAt).toLocaleDateString('vi-VN')}`}</p>
                  {a.due && <p className="text-xs text-slate-400">{`Hạn nộp: ${formatDue(a.due)}`}{dueState(a.due) === 'overdue' && <span className="ml-1 text-amber-200">(đã quá hạn)</span>}</p>}
                  {a.note && <p className="break-words text-xs" {...NO_I18N}>{a.note}</p>}
                  <p className="mt-1 text-sm font-semibold">{`Đã nộp: ${submittedCount(a, rows)} học sinh lớp ${a.classCode}`}</p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <button type="button" className="btn min-h-[44px]" aria-pressed={shownId === a.id} onClick={() => setShownId(a.id)}>
                    {shownId === a.id ? <Link2 size={16} aria-hidden="true" /> : <QrCode size={16} aria-hidden="true" />} Link và mã QR
                  </button>
                  <button type="button" className="btn min-h-[44px] text-red-400" onClick={() => remove(a)} aria-label={`Xóa bài đã giao cho lớp ${a.classCode}: ${nameOf(a.pluginId)}`}>
                    <Trash2 size={16} aria-hidden="true" />
                  </button>
                </div>
              </li>
            );
          })}
        </ul>
      </section>
    </div>
  );
}
