/**
 * components/teacher/AnalysisViews.tsx — Phân tích ngộ nhận theo bài học và tăng trưởng trước/sau theo lớp.
 * Đầu vào: bài nộp thật đã lọc. Đầu ra: gợi ý cách giảng lại; biểu đồ cột đôi (trước – sau) và hệ số Hake g.
 */
import { getMisconception } from '../../data/misconceptionKB';
import { fmtVi } from '../../services/appServices';
import { growthByClass, misconceptionsByLesson } from '../../utils/teacherStats';
import { useLabStore } from '../../store/useLabStore';
import type { LabPluginDef, SubmissionRecord } from '../../types/lab';
import { lessonNameMark, lessonText, NO_I18N } from '../../i18n/userText';

export function MistakesView({ rows, lessonName }: { rows: SubmissionRecord[]; lessonName: (id: string) => string }) {
  const plugins = useLabStore((s) => s.plugins);
  const pluginOf = (id: string): LabPluginDef | undefined => plugins.find((p) => p.id === id);
  const lessons = misconceptionsByLesson(rows);
  if (lessons.length === 0) return <p className="text-sm text-slate-400">Chưa phát hiện ngộ nhận nào trong dữ liệu đã chọn.</p>;
  return (
    <div className="grid gap-3 xl:grid-cols-2">
      {lessons.map((lesson) => (
        <section key={lesson.pluginId} className="card p-3" aria-label={lessonText(pluginOf(lesson.pluginId), lessonName(lesson.pluginId))}>
          <h3 className="mb-2 font-bold">
            <span {...lessonNameMark(plugins, lesson.pluginId)}>{lessonName(lesson.pluginId)}</span> <span className="text-xs font-normal text-slate-400">· {lesson.total} bài nộp</span>
          </h3>
          <ul className="space-y-3">
            {lesson.items.map(({ id, count }) => {
              const m = getMisconception(id);
              const pct = Math.min(100, (count / lesson.total) * 100);
              return (
                <li key={id} className="text-sm">
                  <div className="flex items-baseline gap-2">
                    <b className="flex-1">{m?.title ?? id}</b>
                    <span className="font-mono text-xs">{count} HS ({fmtVi(pct, 0)}%)</span>
                  </div>
                  <div className="my-1 h-2 rounded bg-slate-800">
                    <div className="h-2 rounded bg-warn" style={{ width: `${pct}%` }} />
                  </div>
                  <p className="text-xs text-slate-400">{m?.description}</p>
                  <p className="mt-0.5 text-xs text-lab-400">
                    <b>Thầy cô nên giảng:</b> {m?.remedy}
                  </p>
                </li>
              );
            })}
          </ul>
        </section>
      ))}
    </div>
  );
}

export function GrowthView({ rows }: { rows: SubmissionRecord[] }) {
  const classes = growthByClass(rows);
  if (classes.length === 0) return <p className="text-sm text-slate-400">Chưa có bài nộp để so sánh trước và sau thực hành.</p>;
  return (
    <div className="space-y-3">
      <figure className="card p-3">
        <figcaption className="mb-3 flex flex-wrap items-center gap-4 text-sm">
          <b className="flex-1">Tỉ lệ trả lời đúng trước và sau thực hành</b>
          <span className="flex items-center gap-1.5"><span className="h-3 w-3 rounded-sm bg-slate-500" aria-hidden="true" />Trước</span>
          <span className="flex items-center gap-1.5"><span className="h-3 w-3 rounded-sm bg-lab-500" aria-hidden="true" />Sau</span>
        </figcaption>
        <div className="flex items-end gap-6 overflow-x-auto">
          {classes.map((c) => (
            <div key={c.classCode} className="flex shrink-0 flex-col items-center gap-1">
              <div className="flex h-56 items-end gap-1 border-b border-slate-600">
                {([['Trước', c.pre, 'bg-slate-500'], ['Sau', c.post, 'bg-lab-500']] as const).map(([label, value, color]) => (
                  <div key={label} className="flex h-full w-12 flex-col items-center justify-end" title={`${label}: ${fmtVi(value, 1)}%`}>
                    <span className="text-xs font-semibold">{fmtVi(value, 0)}%</span>
                    <div className={`w-full rounded-t ${color}`} style={{ height: `${Math.max(0, Math.min(100, value)) * 0.9}%` }} />
                  </div>
                ))}
              </div>
              <b className="text-sm" {...NO_I18N}>{c.classCode}</b>
            </div>
          ))}
        </div>
      </figure>
      <div className="card overflow-x-auto p-3">
        <table className="w-full whitespace-nowrap text-sm">
          <thead>
            <tr className="border-b border-slate-700 text-left text-slate-400">
              <th className="p-2">Lớp</th><th className="p-2">Số bài</th><th className="p-2">% đúng trước</th><th className="p-2">% đúng sau</th><th className="p-2">Hake g TB</th><th className="p-2">Điểm TB</th>
            </tr>
          </thead>
          <tbody>
            {classes.map((c) => (
              <tr key={c.classCode} className="border-b border-slate-800">
                <td className="p-2 font-semibold" {...NO_I18N}>{c.classCode}</td>
                <td className="p-2">{c.count}</td>
                <td className="p-2">{fmtVi(c.pre, 1)}%</td>
                <td className="p-2">{fmtVi(c.post, 1)}%</td>
                <td className="p-2 font-bold">{fmtVi(c.gain, 2)} <span className="text-xs font-normal text-slate-400">({c.gain >= 0.7 ? 'cao' : c.gain >= 0.3 ? 'trung bình' : 'thấp'})</span></td>
                <td className="p-2">{fmtVi(c.score, 1)}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <p className="mt-2 text-xs text-slate-500">Hệ số Hake g = (sau − trước)/(tối đa − trước); g ≥ 0,7: cao; 0,3–0,7: trung bình; &lt; 0,3: thấp.</p>
      </div>
    </div>
  );
}
