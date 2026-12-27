/**
 * components/LessonPicker.tsx — Danh sách bài theo môn: 3 nút môn, ô tìm bài (không phân biệt dấu), mỗi bài một dòng lớn dễ chạm,
 * đánh dấu bài đang mở / tiến độ bài đang làm dở (từ nháp + quy trình 5 bước đã lưu, chỉ đọc); nhãn "Mở rộng" cho bài ngoài lớp 10;
 * thẻ "Tiếp tục bài đang làm dở" luôn ở trên cùng.
 */
import { useEffect, useMemo, useState } from 'react';
import { Atom, CheckCircle2, ChevronRight, FlaskConical, ListChecks, Microscope, Search, X } from 'lucide-react';
import { hasUnsavedWork, useLabStore } from '../store/useLabStore';
import { SUBJECT_COLORS, SUBJECT_LABELS } from '../config/appConfig';
import { listDrafts, listSubmissionsOf, loadDraft } from '../offline/db';
import { completedLessonIds } from '../utils/completedLessons';
import { accountIdOf } from '../utils/accountKey';
import { loadLatestProcess } from '../utils/processSteps';
import { matchesQuery } from '../utils/lessonMeta';
import { ModalShell } from './ModalShell';
import { ResumeCard } from './LessonPanels';
import { ExtensionBadge } from './ExtensionBadge';
import type { LabPluginDef, SubjectId } from '../types/lab';
import { lessonMark } from '../i18n/userText';

export const SUBJECT_ICONS = { physics: Atom, chemistry: FlaskConical, biology: Microscope } as const;

/** Số bài trong tên ngắn ("Bài 22 – …") để sắp xếp; bài không đánh số xếp cuối */
const lessonNo = (p: LabPluginDef): number => Number(p.shortTitle.match(/^Bài (\d+)/)?.[1] ?? 999);

/** Tiến độ bài làm dở (theo nháp đã lưu của tài khoản) */
interface DraftProgress {
  steps: number;
  trials: number;
}

/** Kho localStorage (null khi trình duyệt chặn) — chỉ đọc trạng thái quy trình 5 bước */
const browserStore = (): Storage | null => {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage;
  } catch {
    return null;
  }
};

export function LessonPicker() {
  const plugins = useLabStore((s) => s.plugins);
  const currentId = useLabStore((s) => (s.lessonPicked ? s.plugin.id : ''));
  const subject = useLabStore((s) => s.pickerSubject);
  const [drafts, setDrafts] = useState<Map<string, DraftProgress>>(() => new Map());
  const [query, setQuery] = useState('');
  const st = useLabStore.getState;

  // Tiến độ "đang làm dở" chỉ theo nháp của tài khoản đang đăng nhập
  const account = useLabStore((s) => accountIdOf(s.session));
  useEffect(() => {
    void listDrafts(account)
      .then((list) => {
        const m = new Map<string, DraftProgress>();
        for (const d of list) {
          if (d.trials.length === 0 && d.completedSteps.length === 0) continue;
          if (plugins.find((p) => p.id === d.pluginId)?.version !== (d.pluginVersion ?? 1)) continue;
          m.set(d.pluginId, { steps: d.completedSteps.length, trials: d.trials.length });
        }
        setDrafts(m);
      })
      .catch(() => undefined);
  }, [plugins, account]);
  // Bài đã có trạng thái quy trình 5 bước (đã bấm bỏ qua / xác nhận bước) nhưng chưa có nháp → "Đã bắt đầu"
  const started = useMemo(() => {
    const store = browserStore();
    return new Set(plugins.filter((p) => {
      const rec = loadLatestProcess(store, account, p.id);
      return rec !== null && rec.skipped.length + rec.marked.length > 0;
    }).map((p) => p.id));
  }, [plugins, account]);

  const choose = (id: string): void => {
    const open = async (): Promise<void> => {
      if (id !== st().plugin.id || !st().lessonPicked) {
        // Bài còn nháp → mở tiếp nháp (mở mới sẽ bị tự lưu ghi đè, mất số liệu). Muốn làm lại thì bấm "Làm lại từ đầu".
        const d = await loadDraft(account, id).catch(() => undefined);
        const p = plugins.find((x) => x.id === id);
        if (d && p && (d.pluginVersion ?? 1) === p.version && (d.trials.length > 0 || d.completedSteps.length > 0)) st().resumeDraft(d);
        else st().loadPlugin(id);
      }
      st().closeModal();
    };
    const go = (): void => void open();
    if (id === currentId && st().submitted) {
      // Bài đang mở đã nộp: chọn lại nghĩa là muốn làm lượt mới (chỉ đóng danh sách thì như bấm hụt)
      st().askConfirm({
        title: 'Làm lại bài này?',
        message: 'Bài đã nộp vẫn được giữ. Em bắt đầu một lượt mới từ bước 1 và nộp thành một bài riêng.',
        confirmLabel: 'Làm lượt mới',
        onConfirm: () => {
          st().resetLab();
          st().closeModal();
        }
      });
    } else if (currentId && id !== currentId && hasUnsavedWork()) {
      // Lưu nháp NGAY để câu "đã được lưu nháp" là thật (không phụ thuộc chu kì tự lưu 5 giây); loadPlugin lưu lần nữa lúc chuyển
      void st().flushDraft();
      st().askConfirm({ title: 'Chuyển sang bài khác?', message: 'Bài đang làm đã được lưu nháp, em có thể quay lại làm tiếp.', confirmLabel: 'Chuyển bài', onConfirm: go });
    } else go();
  };
  const list = plugins.filter((p) => p.subject === subject).sort((a, b) => lessonNo(a) - lessonNo(b));
  const searching = query.trim() !== '';
  // Đang tìm: tìm trên MỌI môn (gõ "chuan do" vẫn ra bài Hóa khi đang ở tab Vật lí)
  const shown = searching ? plugins.filter((p) => matchesQuery(query, p.shortTitle, p.title, p.sgkRef)).sort((a, b) => a.subject.localeCompare(b.subject) || lessonNo(a) - lessonNo(b)) : list;

  // Bài đã nộp của học sinh đang đăng nhập (trên máy này)
  const session = useLabStore((s) => s.session);
  const [done, setDone] = useState<Set<string>>(() => new Set());
  useEffect(() => {
    void listSubmissionsOf(session?.studentCode)
      .then((records) => setDone(completedLessonIds(records, session)))
      .catch(() => undefined);
  }, [session]);
  const doneCount = list.filter((p) => done.has(p.id)).length;

  return (
    <ModalShell title="Chọn bài thí nghiệm" onClose={() => st().closeModal()} icon={<ListChecks size={18} />}>
      <div className="space-y-3">
        <ResumeCard onResume={() => st().closeModal()} />
        <div className="grid grid-cols-3 gap-1.5" role="tablist" aria-label="Môn học">
          {(Object.keys(SUBJECT_LABELS) as SubjectId[]).map((s) => {
            const Icon = SUBJECT_ICONS[s];
            return (
              <button key={s} role="tab" aria-selected={s === subject} className={`btn min-h-[48px] px-1 ${s === subject ? 'border-lab-400 bg-lab-700 text-white' : ''}`} onClick={() => st().openLessons(s)}>
                <Icon size={18} /> {SUBJECT_LABELS[s]}
              </button>
            );
          })}
        </div>
        <label className="relative block">
          <span className="sr-only">Tìm bài theo tên</span>
          <Search size={16} className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" aria-hidden="true" />
          <input
            type="search"
            className="input pl-8 pr-9 [&::-webkit-search-cancel-button]:appearance-none"
            placeholder="Tìm bài (gõ không dấu cũng được, ví dụ: chuan do)"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            aria-label="Tìm bài theo tên"
            autoComplete="off"
            spellCheck={false}
          />
          {searching && (
            <button type="button" className="btn-ghost absolute right-1 top-1/2 min-h-0 -translate-y-1/2 p-1.5" onClick={() => setQuery('')} aria-label="Xóa ô tìm" title="Xóa ô tìm">
              <X size={14} />
            </button>
          )}
        </label>
        {searching ? (
          <p className="text-sm text-slate-400" role="status">
            {shown.length ? `Tìm thấy ${shown.length} bài ở mọi môn.` : 'Không tìm thấy bài nào — thử gõ từ khác.'}
          </p>
        ) : session && (
          <p className="text-sm text-slate-400" role="status">
            Em đã hoàn thành <b className="text-ok">{doneCount}/{list.length}</b> bài {SUBJECT_LABELS[subject]}.
          </p>
        )}
        <ul className="space-y-1.5">
          {shown.map((p) => {
            const prog = drafts.get(p.id);
            return (
            <li key={p.id}>
              <button
                className={`flex min-h-[56px] w-full items-center gap-2 rounded-lg border px-3 py-2 text-left hover:bg-slate-800 ${p.id === currentId ? 'border-lab-400 bg-lab-900/50' : 'border-slate-700'}`}
                style={{ borderLeft: `4px solid ${SUBJECT_COLORS[p.subject]}` }}
                onClick={() => choose(p.id)}
              >
                <span className="min-w-0 flex-1">
                  <span className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5">
                    <span className="font-semibold" {...lessonMark(p, p.shortTitle)}>{p.shortTitle}</span>
                    <ExtensionBadge plugin={p} />
                  </span>
                  <span className="block text-xs text-slate-400">
                    {searching ? `${SUBJECT_LABELS[p.subject]} · ` : ''}Khoảng {p.durationMin} phút{p.source !== 'builtin' ? ' · bài của giáo viên' : ''}
                  </span>
                </span>
                {done.has(p.id) && (
                  <span className="chip shrink-0 border border-ok text-ok">
                    <CheckCircle2 size={13} aria-hidden="true" /> Đã hoàn thành
                  </span>
                )}
                {p.id === currentId ? (
                  <span className="chip shrink-0 bg-lab-700 text-white">Đang mở</span>
                ) : !done.has(p.id) && prog ? (
                  <span className="chip shrink-0 bg-amber-500 text-slate-950" title={`Bài làm dở: đã xong ${prog.steps}/${p.steps.length} thao tác, ${prog.trials} lần đo`}>
                    Làm dở · {prog.steps}/{p.steps.length}
                  </span>
                ) : !done.has(p.id) && started.has(p.id) ? (
                  <span className="chip shrink-0 border border-amber-500 text-amber-300">Đã bắt đầu</span>
                ) : null}
                <ChevronRight size={18} className="shrink-0 text-slate-500" />
              </button>
            </li>
            );
          })}
        </ul>
      </div>
    </ModalShell>
  );
}
