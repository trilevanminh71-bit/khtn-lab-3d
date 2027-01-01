/**
 * components/TeacherPortal.tsx — Cổng giáo viên (bảo vệ bằng PIN): không gian làm việc toàn màn hình, thanh mục bên trái.
 *  - Giáo viên chỉ thấy bài đúng môn, đúng lớp mình phụ trách (utils/teachers); quản trị thấy tất cả.
 *  - Tổng quan lớp · Phân tích ngộ nhận · Tăng trưởng trước/sau · Thu bài & KHKT · Quản lý bài học · Tài khoản & máy.
 *  - Xuất CSV UTF-8 BOM (mở thẳng bằng Excel), sao lưu / khôi phục JSON.
 */
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { ArrowLeft, BarChart3, BookOpen, Database, Download, FilePlus2, HelpCircle, ImagePlus, KeyRound, LayoutDashboard, PencilRuler, QrCode, RefreshCw, Send, Trash2, TriangleAlert, Upload, UserCog, Users } from 'lucide-react';
import { useLabStore } from '../store/useLabStore';
import { APP_CONFIG } from '../config/appConfig';
import { audit, db, flushSyncQueue, isUnsent, requeueUnsent, restoreBackupTables, restoreSubmissions } from '../offline/db';
import { generateBenchmarkSeed } from '../data/khktBenchmarkSeed';
import { getMisconception } from '../data/misconceptionKB';
import { mean, normalizedGain } from '../engines/statistics';
import { apiFetch, BackupAuthError, brokenCustomPlugins, currentApiUrl, fmtVi, pushBackupToServer, readAdminToken, saveAdminToken } from '../services/appServices';
import { downloadText } from '../utils/bugSnapshot';
import type { SubmissionRecord, SubjectId } from '../types/lab';
import { flagLabel } from '../utils/integrityFlags';
import { cleanSubmission, dropQrCopies, gainMeasurable, isFlagged, isSampleRecord } from '../utils/teacherStats';
import { IntegrityPanel, type RejectedRow } from './IntegrityPanel';
import { ClassCards } from './ClassCards';
import { MyPinForm, TeacherAccounts } from './TeacherAccounts';
import CmsEditorModal from './CmsEditorModal';
import { Kpis, SubmissionTable } from './teacher/OverviewView';
import { SubmissionDrawer } from './teacher/SubmissionDrawer';
import { GrowthView, MistakesView } from './teacher/AnalysisViews';
import { KhktView } from './teacher/KhktView';
import { AssignView } from './teacher/AssignView';
import { classCards, groupBySubject, inTeacherScope, loadTeachers, matchStudent, SUBJECT_LABEL, type SubjectOf } from '../utils/teachers';
import { lessonMark, NO_I18N } from '../i18n/userText';


type Tab = 'overview' | 'assign' | 'mistakes' | 'growth' | 'data' | 'lessons' | 'account';

/** Sai số ≥ 999 nghĩa là chưa đo được */
const errorText = (v: number): string => (v >= 999 ? '—' : fmtVi(v, 1));

/** Tạo nội dung CSV có BOM UTF-8 để Excel hiển thị đúng tiếng Việt */
export function toCsv(rows: Array<Array<string | number>>): string {
  const esc = (v: string | number): string => {
    let s = String(v);
    // Excel chạy ô bắt đầu bằng = + - @ (hoặc tab / xuống dòng) như công thức; tên học sinh do máy khác gửi tới nên phải
    // vô hiệu bằng dấu nháy đơn. Số (kể cả số âm "-0,5") không thể là công thức → giữ nguyên.
    if (/^[=+\-@\t\r\n]/.test(s) && !/^[+-]?\d[\d.,]*$/.test(s)) s = `'${s}`;
    return /[",;\r\n\t]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  return '﻿' + rows.map((r) => r.map(esc).join(',')).join('\r\n');
}

export default function TeacherPortal({ page }: { page?: boolean }) {
  const plugins = useLabStore((s) => s.plugins);
  const [tab, setTab] = useState<Tab>('overview');
  const [openUid, setOpenUid] = useState<string | null>(null);
  const [rows, setRows] = useState<SubmissionRecord[]>([]);
  const [teachers, setTeachers] = useState(loadTeachers);
  const myId = useLabStore((s) => (s.profile?.role === 'teacher' ? s.profile.teacherId : undefined));
  const me = teachers.find((t) => t.id === myId);
  const isAdmin = !myId;
  /** Quản trị chọn xem theo một giáo viên; '' = tất cả */
  const [viewAs, setViewAs] = useState('');
  const teacher = me ?? teachers.find((t) => t.id === viewAs) ?? null;
  const [subject, setSubject] = useState<SubjectId | null>(null);
  const [query, setQuery] = useState('');
  const modal = useLabStore((s) => s.modal);
  const [cls, setCls] = useState('Tất cả');
  const [pluginFilter, setPluginFilter] = useState('Tất cả');
  const [msg, setMsg] = useState('');
  const [adminToken, setAdminToken] = useState(readAdminToken);
  /** true = máy chủ trả 401 khi gửi sao lưu → hiện ô nhập mã quản trị */
  const [needToken, setNeedToken] = useState(false);
  const [onlyFlagged, setOnlyFlagged] = useState(false);
  const [showSeed, setShowSeed] = useState(false);
  /** null = chưa đồng bộ; false = máy chủ cũ chưa có kiểm tra bài nộp; true = có */
  const [serverChecks, setServerChecks] = useState<boolean | null>(null);
  const [rejected, setRejected] = useState<RejectedRow[]>([]);
  const [broken, setBroken] = useState<Array<{ id: string; error: string }>>([]);
  const [eventsUid, setEventsUid] = useState<string | null>(null);
  const st = useLabStore.getState;
  const schoolName = useLabStore((s) => s.settings.schoolName ?? '');
  const defaultPin = useLabStore((s) => s.settings.pinHash === APP_CONFIG.defaultPinHash);
  const manualOnly = useLabStore((s) => s.settings.requireManualMeasure === true);

  const refresh = async (): Promise<void> => {
    try {
      // Dữ liệu từ bản cũ có thể đã chứa bản ghi hỏng → làm sạch trước khi hiển thị
      const all = await db.submissions.orderBy('createdAt').reverse().toArray();
      setRows(dropQrCopies(all.map(cleanSubmission).filter((r): r is SubmissionRecord => r !== null)));
    } catch {
      setMsg('Không đọc được IndexedDB (trình duyệt đang chặn bộ nhớ).');
    }
  };
  // Đọc lại sau khi đóng hộp thoại (vừa thu bài QR, sửa đề…)
  useEffect(() => {
    void refresh();
    brokenCustomPlugins().then(setBroken, () => setBroken([]));
  }, [modal, plugins]);

  const subjectOf: SubjectOf = (id) => plugins.find((p) => p.id === id)?.subject;
  const myPlugins = teacher ? plugins.filter((p) => teacher.subjects.includes(p.subject)) : plugins;
  /** Mọi bài nộp trong phạm vi của giáo viên đang xem */
  const mine = useMemo(() => rows.filter((r) => inTeacherScope(r, teacher, subjectOf)), [rows, teacher, plugins]);
  const groups = classCards(rows.filter((r) => r.source !== 'seed'), teacher, subjectOf);

  const classes = useMemo(() => ['Tất cả', ...[...new Set([...(teacher?.classes ?? []), ...mine.map((r) => r.classCode)])].sort()], [mine, teacher]);
  const matchFilters = (classCode: string, pluginId: string): boolean =>
    (cls === 'Tất cả' || classCode === cls) && (pluginFilter === 'Tất cả' || pluginId === pluginFilter) && (!subject || subjectOf(pluginId) === subject);
  const inScope = (r: SubmissionRecord): boolean => matchFilters(r.classCode, r.pluginId);
  // Bảng hiển thị: bài mẫu chỉ hiện khi giáo viên bật "Hiện bài mẫu"
  const filtered = mine.filter((r) => inScope(r) && matchStudent(r, query) && (showSeed || r.source !== 'seed') && (!onlyFlagged || isFlagged(r)));
  // Số liệu THẬT dùng cho thống kê: không gồm bài mẫu và bài bị máy chủ từ chối
  const real = mine.filter((r) => inScope(r) && r.source !== 'seed' && !(r.serverRejected?.length));
  const seedCount = mine.filter((r) => inScope(r) && r.source === 'seed').length;
  const localRejectedCount = mine.filter((r) => inScope(r) && r.source !== 'seed' && (r.serverRejected?.length ?? 0) > 0).length;
  const unsentCount = rows.filter(isUnsent).length;
  const pName = (id: string): string => plugins.find((p) => p.id === id)?.shortTitle ?? id;

  const clearFilters = (): void => {
    setCls('Tất cả');
    setPluginFilter('Tất cả');
    setSubject(null);
    setQuery('');
  };
  const pickCard = (s: SubjectId, c: string): void => {
    const same = subject === s && cls === c;
    setSubject(same ? null : s);
    setCls(same ? 'Tất cả' : c);
    setPluginFilter('Tất cả');
  };

  const exportCsv = (): void => {
    const data: Array<Array<string | number>> = [['Lớp', 'Mã HS', 'Họ tên', 'Bài', 'Điểm', 'Trước (đúng/tổng)', 'Sau (đúng/tổng)', 'Hệ số Hake g', 'Sai số (%)', 'Thời gian (phút)', 'Ngộ nhận', 'Khảo sát TB', 'Nguồn', 'Ngày nộp', 'Kiểm tra của máy chủ']];
    for (const r of filtered) {
      data.push([
        r.classCode,
        r.studentCode,
        r.studentName,
        pName(r.pluginId),
        r.score,
        `${r.preScore}/${r.preMax}`,
        `${r.postScore}/${r.postMax}`,
        gainMeasurable(r) ? fmtVi(normalizedGain(r.preScore, r.postScore, r.postMax), 2) : '',
        errorText(r.relErrorPercent),
        fmtVi(r.durationSec / 60, 1),
        r.misconceptions.map((m) => getMisconception(m)?.title ?? m).join(' | '),
        r.likert.length ? fmtVi(mean(r.likert), 2) : '',
        r.source,
        new Date(r.createdAt).toLocaleString('vi-VN'),
        [...(r.serverRejected?.length ? ['Bị từ chối: ' + r.serverRejected.join(' ')] : []), ...(r.flags ?? []).map(flagLabel)].join(' | ')
      ]);
    }
    downloadText(`ket-qua-${cls === 'Tất cả' ? 'tat-ca-lop' : cls}-${new Date().toISOString().slice(0, 10)}.csv`, toCsv(data), 'text/csv');
    void audit('export-csv', `${filtered.length} dòng`);
  };

  const syncLan = async (): Promise<void> => {
    setMsg('Đang lấy dữ liệu từ máy chủ lớp…');
    try {
      // Lớp chỉ có bài mẫu không cần hỏi máy chủ
      const realClasses = [...new Set(rows.filter((r) => r.source !== 'seed').map((r) => r.classCode))];
      const targets = cls !== 'Tất cả' ? [cls] : teacher?.classes.length ? teacher.classes : realClasses;
      if (targets.length === 0) throw new Error('Chưa có mã lớp của học sinh thật. Sang Tổng quan lớp để chọn lớp, hoặc thu bài trước.');
      let added = 0;
      let flagged = 0;
      let checks = true;
      const rej: RejectedRow[] = [];
      const failed: string[] = [];
      for (const c of targets) {
        let data: { submissions?: unknown; flagged?: unknown };
        try {
          data = await apiFetch<{ submissions?: unknown; flagged?: unknown }>(`/api/analytics/class/${encodeURIComponent(c)}`);
        } catch (e) {
          const m = e instanceof Error ? e.message : String(e);
          failed.push(`${c}: ${/failed to fetch|networkerror|load failed/i.test(m) ? 'không kết nối được' : m}`);
          continue;
        }
        // Máy chủ cũ (chưa cập nhật / chưa khởi động lại) không trả trường "flagged"
        if (typeof data.flagged !== 'number') checks = false;
        const list: unknown[] = Array.isArray(data.submissions) ? data.submissions : [];
        for (const raw of list) {
          const r = cleanSubmission(raw);
          // Bài mẫu do bản cũ từng gửi nhầm lên máy chủ → không tải về như bài thật
          if (!r || isSampleRecord(r)) continue;
          const flags = r.flags;
          if (flags?.length) flagged++;
          const exists = await db.submissions.where('uid').equals(r.uid).first();
          if (!exists) {
            await db.submissions.add({ ...r, source: 'lan', synced: true });
            added++;
          } else if (flags) {
            // Cập nhật cờ máy chủ cho bài đã có (ví dụ bài nộp từ chính máy này)
            await db.submissions.where('uid').equals(r.uid).modify((x) => {
              x.flags = flags;
              x.synced = true;
              delete x.serverRejected;
            });
          }
        }
        try {
          const raw = await apiFetch<unknown>(`/api/analytics/class/${encodeURIComponent(c)}/rejected`);
          if (Array.isArray(raw)) {
            for (const x of raw as Array<Partial<RejectedRow>>) {
              if (!x || typeof x.uid !== 'string') continue;
              rej.push({
                uid: x.uid,
                classCode: c,
                studentCode: typeof x.studentCode === 'string' ? x.studentCode : '?',
                pluginId: typeof x.pluginId === 'string' ? x.pluginId : '',
                reasons: Array.isArray(x.reasons) ? x.reasons.map(String) : [],
                receivedAt: typeof x.receivedAt === 'number' ? x.receivedAt : 0
              });
            }
          }
        } catch {
          checks = false; // máy chủ cũ chưa có API bài bị từ chối
        }
      }
      if (failed.length === targets.length) {
        setMsg(`Không đồng bộ được — kiểm tra máy chủ lớp đã bật và địa chỉ trong Cài đặt (${failed.join('; ')}).`);
        return;
      }
      setRejected(rej);
      setServerChecks(checks);
      await refresh();
      const parts = [`thêm ${added} bài mới`];
      if (checks) parts.push(`${flagged} bài có cờ nghi vấn`, `${rej.length} bài bị máy chủ từ chối`);
      else parts.push('máy chủ chưa bật kiểm tra bài nộp (cần cập nhật và khởi động lại máy chủ)');
      if (failed.length) parts.push(`chưa lấy được ${failed.join('; ')}`);
      setMsg(`Đồng bộ LAN xong: ${parts.join(' · ')}.`);
    } catch (e) {
      setMsg(`Không đồng bộ được: ${e instanceof Error ? e.message : String(e)}`);
    }
  };

  const resend = async (): Promise<void> => {
    setMsg('Đang gửi lại các bài chưa lên máy chủ…');
    try {
      const waiting = await requeueUnsent();
      const sent = waiting ? await flushSyncQueue(currentApiUrl(), 15000) : 0;
      await refresh();
      setMsg(sent === waiting ? `Đã gửi ${sent} bài lên máy chủ.` : `Đã gửi ${sent}/${waiting} bài lên máy chủ. Các bài còn lại vẫn giữ trên máy — kiểm tra máy chủ lớp rồi thử lại.`);
    } catch (e) {
      setMsg(`Không gửi lại được: ${e instanceof Error ? e.message : String(e)}`);
    }
  };

  const loadSeed = async (): Promise<void> => {
    const seed = generateBenchmarkSeed();
    let n = 0;
    for (const r of seed) {
      const exists = await db.submissions.where('uid').equals(r.uid).first();
      if (!exists) {
        await db.submissions.add(r);
        n++;
      }
    }
    await audit('seed-load', `${n} bài mẫu`);
    await refresh();
    setMsg(`Đã nạp ${n} bài mẫu (80 học sinh 10T1 & 10T2).`);
  };
  const clearSeed = async (): Promise<void> => {
    await db.submissions.where('source').equals('seed').delete();
    await refresh();
    setMsg('Đã xóa dữ liệu mẫu.');
  };

  const backup = async (): Promise<void> => {
    const data = { format: 'khtn-lab-backup', exportedAt: new Date().toISOString(), submissions: await db.submissions.toArray(), surveys: await db.surveys.toArray(), auditLog: await db.auditLog.toArray() };
    downloadText(`sao-luu-khtn-lab-${new Date().toISOString().slice(0, 10)}.json`, JSON.stringify(data, null, 2));
    void audit('backup-export', `${data.submissions.length} bài`);
  };
  const restore = async (file: File): Promise<void> => {
    try {
      const json = JSON.parse(await file.text()) as { format?: unknown; submissions?: unknown; surveys?: unknown; auditLog?: unknown } | null;
      if (json?.format !== 'khtn-lab-backup' || !Array.isArray(json.submissions)) throw new Error('Sai định dạng file sao lưu.');
      const r = await restoreSubmissions(json.submissions);
      const extra = await restoreBackupTables(Array.isArray(json.surveys) ? json.surveys : [], Array.isArray(json.auditLog) ? json.auditLog : []);
      await refresh();
      setMsg([`Khôi phục ${r.added} bài nộp`, ` ${extra.surveys} khảo sát`, ` ${extra.auditLog} nhật ký`, r.duplicates ? `${r.duplicates} bài đã có sẵn` : '', r.invalid ? `bỏ qua ${r.invalid} bản ghi hỏng` : ''].filter(Boolean).join(' · ') + '.');
    } catch (e) {
      setMsg(`Không khôi phục được: ${e instanceof Error ? e.message : String(e)}`);
    }
  };
  const pushBackup = async (): Promise<void> => {
    try {
      const subs = (await db.submissions.toArray()).filter((r) => !isSampleRecord(r));
      if (subs.length === 0) {
        setMsg('Chưa có bài của học sinh thật để gửi (bài mẫu và bài xem thử không được gửi).');
        return;
      }
      const r = await pushBackupToServer(subs, adminToken);
      saveAdminToken(adminToken);
      setNeedToken(false);
      const parts = [`lưu mới ${r.stored} bài`];
      if (r.duplicates) parts.push(`${r.duplicates} bài đã có sẵn`);
      if (r.rejected?.length) parts.push(`từ chối ${r.rejected.length} bài (${[...new Set(r.rejected.flatMap((x) => x.reasons))].slice(0, 3).join(' ')})`);
      setMsg(`Máy chủ đã nhận sao lưu: ${parts.join(' · ')}.`);
    } catch (e) {
      const m = e instanceof Error ? e.message : String(e);
      if (e instanceof BackupAuthError && e.reason === 'server-unconfigured') {
        setNeedToken(false);
        setMsg('Máy chủ chưa đặt mã quản trị nên chưa nhận được sao lưu. Hãy dùng nút Sao lưu JSON toàn bộ để lưu dữ liệu trên máy này.');
      } else if (e instanceof BackupAuthError) {
        setNeedToken(true);
        setMsg(e.reason === 'token-invalid' ? 'Mã quản trị không đúng.' : 'Máy chủ yêu cầu nhập mã quản trị.');
      } else setMsg(`Không gửi được sao lưu: ${m}`);
    }
  };
  const clearAll = (): void =>
    st().askConfirm({
      title: 'Xóa toàn bộ bài nộp trên máy này?',
      message: `Sẽ xóa vĩnh viễn ${rows.length} bài nộp trong trình duyệt này (không ảnh hưởng máy chủ). Nên Sao lưu JSON trước. Không thể hoàn tác.`,
      confirmLabel: 'Xóa vĩnh viễn',
      onConfirm: () => {
        void db.submissions.clear().then(async () => {
          await audit('clear-submissions', String(rows.length));
          await refresh();
        });
      }
    });

  const opened = rows.find((r) => r.uid === openUid);
  const NAV: Array<{ key: Tab; label: string; Icon: typeof Users; badge?: number }> = [
    { key: 'overview', label: 'Tổng quan lớp', Icon: LayoutDashboard, badge: real.length },
    { key: 'assign', label: 'Giao bài', Icon: Send },
    { key: 'mistakes', label: 'Phân tích ngộ nhận', Icon: PencilRuler, badge: new Set(real.flatMap((r) => r.misconceptions)).size },
    { key: 'growth', label: 'Tăng trưởng trước/sau', Icon: BarChart3, badge: new Set(real.map((r) => r.classCode)).size },
    { key: 'data', label: 'Thu bài & KHKT', Icon: Database, badge: real.filter((r) => !r.synced).length },
    { key: 'lessons', label: 'Quản lý bài học', Icon: BookOpen, badge: myPlugins.length },
    { key: 'account', label: isAdmin ? 'Tài khoản & máy' : 'Tài khoản', Icon: UserCog, badge: isAdmin && teachers.length ? teachers.length : undefined }
  ];
  const BADGE_HINT: Record<Tab, string> = { overview: 'bài nộp', assign: 'bài đã giao', mistakes: 'loại ngộ nhận', growth: 'lớp', data: 'bài chưa gửi máy chủ', lessons: 'bài học', account: 'giáo viên' };
  const current = NAV.find((n) => n.key === tab) ?? NAV[0];

  const filters = (
    <div className="mb-3 flex flex-wrap items-center gap-2">
      {tab === 'overview' && <input className="input w-full sm:w-64" type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Tìm tên hoặc mã HS" aria-label="Tìm học sinh" />}
      <div className="grid w-full grid-cols-2 gap-2 sm:flex sm:w-auto sm:flex-wrap">
        <select className="input w-full min-w-0 sm:w-auto" value={cls} onChange={(e) => setCls(e.target.value)} aria-label="Lọc theo lớp">
          {classes.map((c) => <option key={c} value={c}>{c === 'Tất cả' ? 'Tất cả lớp' : `Lớp ${c}`}</option>)}
        </select>
        <select className="input w-full min-w-0 sm:w-auto" value={subject ?? ''} onChange={(e) => { setSubject((e.target.value || null) as SubjectId | null); setPluginFilter('Tất cả'); }} aria-label="Lọc theo môn">
          <option value="">Tất cả môn</option>
          {groupBySubject(myPlugins).map((g) => <option key={g.subject} value={g.subject}>{g.label}</option>)}
        </select>
        <select className="input col-span-2 w-full min-w-0 sm:col-span-1 sm:w-auto sm:max-w-[260px]" value={pluginFilter} onChange={(e) => setPluginFilter(e.target.value)} aria-label="Lọc theo bài">
          <option value="Tất cả">{subject ? `Tất cả bài ${SUBJECT_LABEL[subject]}` : 'Tất cả bài'}</option>
          {groupBySubject(myPlugins.filter((p) => !subject || p.subject === subject)).map((g) => (
            <optgroup key={g.subject} label={g.label}>
              {g.items.map((p) => <option key={p.id} value={p.id} {...lessonMark(p, p.shortTitle)}>{p.shortTitle}</option>)}
            </optgroup>
          ))}
        </select>
      </div>
      {tab === 'overview' && (
        <label className="flex items-center gap-1.5 text-sm" title="Chỉ hiện bài có cờ nghi vấn hoặc bị máy chủ từ chối">
          <input type="checkbox" className="h-4 w-4" checked={onlyFlagged} onChange={(e) => setOnlyFlagged(e.target.checked)} /> Chỉ bài nghi vấn
        </label>
      )}
      {tab === 'overview' && seedCount > 0 && (
        <label className="flex items-center gap-1.5 text-sm" title="Bài mẫu chỉ để xem thử, không bao giờ tính vào thống kê">
          <input type="checkbox" className="h-4 w-4" checked={showSeed} onChange={(e) => setShowSeed(e.target.checked)} /> Hiện {seedCount} bài mẫu
        </label>
      )}
      {(cls !== 'Tất cả' || pluginFilter !== 'Tất cả' || subject || query) && <button className="btn text-xs" onClick={clearFilters}>Bỏ lọc</button>}
    </div>
  );

  return (
    <PortalFrame page={page} onClose={() => st().closeModal()}>
      <nav className={`no-print flex shrink-0 gap-1.5 border-b max-md:flex-wrap border-slate-800 px-2 py-2 md:w-56 md:flex-col md:border-b-0 md:border-r ${page ? 'md:sticky md:top-14 md:self-start' : ''}`} aria-label="Mục Cổng giáo viên">
        {NAV.map(({ key, label, Icon, badge }) => (
          <button key={key} type="button" aria-current={tab === key ? 'page' : undefined} className={`flex min-h-[44px] shrink-0 items-center gap-2 rounded-lg px-3 text-left text-sm font-semibold ${tab === key ? 'bg-lab-700 text-white' : 'hover:bg-slate-800'}`} onClick={() => { setMsg(''); setTab(key); }}>
            <Icon size={17} aria-hidden="true" />
            <span className="whitespace-nowrap md:flex-1 md:whitespace-normal">{label}</span>
            {badge !== undefined && <span className="chip border border-slate-600" title={`${badge} ${BADGE_HINT[key]}`}>{badge}</span>}
          </button>
        ))}
      </nav>

      <div className={`min-w-0 flex-1 ${page ? '' : 'overflow-y-auto'}`}>
        <div className="safe-bottom mx-auto w-full max-w-[1600px] px-3 py-3 sm:px-4 lg:px-6">
          {isAdmin && defaultPin && (
            <div className="mb-3 flex flex-col gap-2 rounded-lg border-2 border-amber-500 bg-amber-900/40 p-3 text-xs text-amber-100 sm:flex-row sm:items-center sm:p-2 sm:text-sm" role="alert">
              <div className="flex min-w-0 flex-1 items-start gap-2 sm:items-center">
                <KeyRound size={18} className="mt-0.5 shrink-0 sm:mt-0" aria-hidden="true" />
                <span className="min-w-0 flex-1">
                  <b>Máy này vẫn dùng mã PIN mặc định khi cài đặt.</b> Học sinh có thể đoán được — hãy đổi sang mã riêng của thầy/cô trước khi dùng trên lớp.
                </span>
              </div>
              <button className="btn-primary min-h-[44px] w-full shrink-0 text-xs sm:min-h-[36px] sm:w-auto" onClick={() => st().openModal('settings')}>
                Đổi mã PIN ngay
              </button>
            </div>
          )}
          <div className="mb-3 flex flex-wrap items-center gap-2">
            <h2 className="flex-1 text-xl font-bold">{current.label}</h2>
            <button className="btn min-h-[40px] px-2.5 text-sm" type="button" onClick={() => st().openModal('guide')}>
              <HelpCircle size={16} aria-hidden="true" /> Trợ giúp
            </button>
            {isAdmin && teachers.length > 0 && tab !== 'account' && tab !== 'lessons' && (
              <select className="input w-auto" value={viewAs} onChange={(e) => { setViewAs(e.target.value); clearFilters(); }} aria-label="Xem theo giáo viên">
                <option value="">Tất cả giáo viên</option>
                {teachers.map((t) => <option key={t.id} value={t.id}>{`${t.name} — ${t.subjects.map((x) => SUBJECT_LABEL[x]).join(', ')}`}</option>)}
              </select>
            )}
          </div>
          {msg && <p className="mb-2 rounded bg-slate-800 p-2 text-sm text-amber-200" role="status">{msg}</p>}

          {tab === 'overview' && (
            <>
              <Kpis rows={real} />
              <ClassCards groups={groups} selected={{ subject, classCode: cls }} onPick={pickCard} />
              {filters}
              {(seedCount > 0 || localRejectedCount > 0) && (
                <p className="mb-1 text-xs text-slate-500">
                  Chỉ số không tính {[seedCount ? `${seedCount} bài mẫu` : '', localRejectedCount ? `${localRejectedCount} bài bị từ chối` : ''].filter(Boolean).join(', ')}.
                </p>
              )}
              {serverChecks === false && <p className="mb-1 text-xs text-amber-200"><TriangleAlert size={14} className="mr-1 inline shrink-0 align-[-2px]" aria-hidden="true" />Máy chủ lớp đang chạy bản cũ: chưa có cờ nghi vấn / bài bị từ chối. Cập nhật mã và khởi động lại máy chủ.</p>}
              {showSeed && seedCount > 0 && <p className="mb-1 rounded border border-amber-500 bg-amber-900/30 p-1.5 text-xs text-amber-200"><TriangleAlert size={14} className="mr-1 inline shrink-0 align-[-2px]" aria-hidden="true" />Đang hiện DỮ LIỆU MẪU chỉ để xem — không tính vào chỉ số, ngộ nhận và tăng trưởng của lớp.</p>}
              <IntegrityPanel rejected={rejected.filter((x) => inTeacherScope(x, teacher, subjectOf) && matchFilters(x.classCode, x.pluginId))} pName={pName} eventsUid={eventsUid} onCloseEvents={() => setEventsUid(null)} />
              <div className="card p-2">
                <SubmissionTable rows={filtered} lessonName={pName} onOpen={(r) => setOpenUid(r.uid)} />
                {filtered.length > 300 && <p className="p-3 text-sm text-amber-200" role="status">Đang hiển thị đầy đủ {filtered.length} bài; file CSV cũng xuất toàn bộ danh sách đang lọc.</p>}
                {filtered.length === 0 && seedCount > 0 && !showSeed && <p className="p-3 text-sm text-slate-400">Chưa có bài của học sinh thật. Có {seedCount} bài mẫu — tick “Hiện bài mẫu” để xem.</p>}
                {filtered.length === 0 && seedCount === 0 && <p className="p-3 text-sm text-slate-400">Không có bài nào khớp. Vào mục “Thu bài & KHKT” để thu bài.</p>}
              </div>
            </>
          )}
          {tab === 'assign' && <AssignView key={teacher?.id ?? ''} lessons={myPlugins} plugins={plugins} teacher={teacher} myId={myId} rows={rows} />}
          {tab === 'mistakes' && <>{filters}<MistakesView rows={real} lessonName={pName} /></>}
          {tab === 'growth' && <>{filters}<GrowthView rows={real} /></>}

          {tab === 'data' && (
            <div className="space-y-4">
              <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-4">
                <button className="btn-primary min-h-[72px] text-base" onClick={() => st().openModal('scanner')}><QrCode size={24} /> Quét mã QR thu bài</button>
                <button className="btn min-h-[72px] text-base" onClick={() => void syncLan()}><RefreshCw size={24} /> Đồng bộ mạng LAN</button>
                <button className="btn min-h-[72px] text-base" onClick={exportCsv} disabled={filtered.length === 0}><Download size={24} /> Xuất Excel/CSV ({filtered.length} bài)</button>
              </div>
              {unsentCount > 0 && (
                <button className="btn min-h-[44px]" onClick={() => void resend()}><Send size={16} /> Gửi lại {unsentCount} bài chưa lên máy chủ</button>
              )}
              <p className="text-xs text-slate-400">File xuất ra đúng danh sách đang lọc ở “Tổng quan lớp”.</p>
              <div className="card p-3">
                <h3 className="mb-2 font-bold">Số liệu KHKT: 10T1 (thực nghiệm) và 10T2 (đối chứng)</h3>
                <KhktView mine={mine} onLoadSeed={() => void loadSeed()} onClearSeed={() => void clearSeed()} />
              </div>
            </div>
          )}

          {tab === 'lessons' && (
            <div className="space-y-3">
              <div className="flex flex-wrap gap-2">
                <button className="btn" onClick={() => st().openModal('wizard')}><FilePlus2 size={16} /> Tạo bài mới không cần code</button>
                <button className="btn" onClick={() => st().openModal('assets')}><ImagePlus size={16} /> Ảnh tiêu bản / mô hình .glb</button>
              </div>
              <label className="flex cursor-pointer items-start gap-2 rounded-lg border border-slate-700 p-2 text-sm">
                <input type="checkbox" className="mt-0.5 h-4 w-4" checked={manualOnly} onChange={(e) => { st().updateSettings({ requireManualMeasure: e.target.checked }); void audit('setting', `requireManualMeasure=${e.target.checked}`); }} />
                <span>
                  <b>Bắt buộc tự đo từng lần</b>
                  <span className="block text-xs text-slate-400">Ẩn nút "Đo lặp ×3/×5" để học sinh tự quan sát mỗi lần đo. Áp dụng trên máy này.</span>
                </span>
              </label>
              {broken.length > 0 && (
                <div className="rounded-lg border border-amber-500 bg-amber-900/30 p-2 text-sm text-amber-200" role="status">
                  <b>{broken.length} bài tùy biến trên máy này bị lỗi nên không được nạp.</b> Hãy nhập lại file bài học đúng.
                  <ul className="list-disc pl-5 text-xs">{broken.map((b) => <li key={b.id}><span className="font-mono" {...NO_I18N}>{b.id}</span>: {b.error}</li>)}</ul>
                </div>
              )}
              <CmsEditorModal inline />
            </div>
          )}

          {tab === 'account' && (
            <div className="space-y-4">
              {me && <MyPinForm teachers={teachers} me={me} onChange={setTeachers} />}
              {isAdmin && <TeacherAccounts teachers={teachers} onChange={(list) => { setTeachers(list); setViewAs(''); }} />}
              {isAdmin && (
                <section>
                  <h3 className="mb-1 font-bold">Dữ liệu trên máy này</h3>
                  <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-4">
                    <button className="btn justify-start" onClick={() => void backup()}><Download size={16} /> Sao lưu JSON toàn bộ</button>
                    <label className="btn relative cursor-pointer justify-start focus-within:ring-2 focus-within:ring-lab-400">
                      <Upload size={16} /> Khôi phục từ file sao lưu
                      <input type="file" accept=".json,application/json" className="sr-only" onChange={(e) => e.target.files?.[0] && void restore(e.target.files[0])} />
                    </label>
                    <button className="btn justify-start" onClick={() => void pushBackup()}><RefreshCw size={16} /> Gửi sao lưu lên máy chủ</button>
                    <button className="btn-danger justify-start" onClick={clearAll}><Trash2 size={16} /> Xóa toàn bộ bài nộp trên máy này</button>
                  </div>
                  {needToken && (
                    <form className="mt-2 flex flex-wrap items-center gap-2" onSubmit={(e) => { e.preventDefault(); void pushBackup(); }}>
                      <input className="input w-full sm:w-72" type="password" value={adminToken} onChange={(e) => setAdminToken(e.target.value)} placeholder="Mã quản trị máy chủ (ADMIN_TOKEN)" aria-label="Mã quản trị máy chủ" autoComplete="off" />
                      <button className="btn" type="submit">Gửi lại</button>
                    </form>
                  )}
                </section>
              )}
            </div>
          )}
        </div>
      </div>

      {opened && (
        <SubmissionDrawer
          record={opened}
          plugin={plugins.find((p) => p.id === opened.pluginId)}
          schoolName={schoolName}
          onClose={() => setOpenUid(null)}
          onShowEvents={(uid) => { setOpenUid(null); setEventsUid(uid); }}
        />
      )}
    </PortalFrame>
  );
}

/** Khung chứa: nằm dưới đầu trang Khu vực giáo viên, hoặc phủ kín màn hình khi mở từ Phòng Lab */
function PortalFrame({ page, onClose, children }: { page?: boolean; onClose: () => void; children: ReactNode }) {
  if (page) return <section className="flex w-full flex-1 flex-col md:flex-row" aria-label="Cổng giáo viên">{children}</section>;
  return (
    <div className="fixed inset-0 z-[60] flex h-screen-dvh flex-col bg-slate-950" role="dialog" aria-modal="true" aria-label="Cổng giáo viên">
      <header className="flex items-center gap-2 border-b border-slate-800 px-3 py-2 pt-[max(0.5rem,env(safe-area-inset-top))]">
        <Users size={18} aria-hidden="true" />
        <b className="flex-1">Cổng giáo viên</b>
        <button type="button" className="btn min-h-[44px]" onClick={onClose}>
          <ArrowLeft size={16} /> Quay lại phòng Lab
        </button>
      </header>
      <div className="flex min-h-0 flex-1 flex-col md:flex-row">{children}</div>
    </div>
  );
}
