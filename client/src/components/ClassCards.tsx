/**
 * components/ClassCards.tsx — Trang đầu của giáo viên: thẻ Môn → Lớp (số bài, điểm TB, bài nghi vấn).
 * Đầu vào: nhóm thẻ từ utils/teachers.classCards. Đầu ra: bấm thẻ để lọc bảng bên dưới, bấm lại để bỏ lọc.
 */
import { TriangleAlert } from 'lucide-react';
import { fmtVi } from '../services/appServices';
import { SUBJECT_LABEL, type ClassCard } from '../utils/teachers';
import type { SubjectId } from '../types/lab';
import { NO_I18N } from '../i18n/userText';

interface Props {
  groups: Array<{ subject: SubjectId; cards: ClassCard[] }>;
  selected: { subject: SubjectId | null; classCode: string };
  onPick: (subject: SubjectId, classCode: string) => void;
}

export function ClassCards({ groups, selected, onPick }: Props) {
  if (groups.every((g) => g.cards.length === 0)) return null;
  return (
    <div className="mb-3 space-y-2">
      {groups.map((g) => (
        <section key={g.subject} aria-label={SUBJECT_LABEL[g.subject]}>
          <h3 className="mb-1 text-sm font-bold">{SUBJECT_LABEL[g.subject]}</h3>
          {g.cards.length === 0 && <p className="text-xs text-slate-400">Chưa có lớp nào nộp bài.</p>}
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 lg:grid-cols-6">
            {g.cards.map((c) => {
              const on = selected.subject === g.subject && selected.classCode === c.classCode;
              return (
                <button
                  key={c.classCode}
                  type="button"
                  aria-pressed={on}
                  className={`rounded-xl border-2 p-2 text-left transition ${on ? 'border-lab-400 bg-lab-700' : 'border-slate-700 hover:border-lab-400'}`}
                  onClick={() => onPick(g.subject, c.classCode)}
                >
                  <b className="block text-base" {...NO_I18N}>{c.classCode}</b>
                  <span className="block text-xs">{c.count ? `${c.count} bài · TB ${fmtVi(c.average ?? 0, 0)}` : 'Chưa có bài'}</span>
                  {c.flagged > 0 && (
                    <span className="block text-xs text-warn">
                      <TriangleAlert size={12} className="mr-1 inline align-[-2px]" aria-hidden="true" />
                      {c.flagged} nghi vấn
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </section>
      ))}
    </div>
  );
}
