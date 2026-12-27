/**
 * components/RecentAccounts.tsx — Tài khoản gần đây ở sảnh: bấm một chạm là vào lại Phòng Lab, × để ẩn tên.
 */
import { LogIn, X } from 'lucide-react';
import { useState } from 'react';
import { useLabStore } from '../store/useLabStore';
import { loadRecent, removeRecent, saveRecent } from '../utils/recentStudents';
import type { StudentProfile } from '../utils/userProfile';
import { nameMark, nameText, NO_I18N } from '../i18n/userText';

const st = useLabStore.getState;

export function RecentAccounts() {
  const [list, setList] = useState(loadRecent);
  if (list.length === 0) return null;

  const enter = (p: StudentProfile): void => {
    st().loginStudent({ ...p, savedAt: Date.now() });
    st().setSandbox(false);
    st().setModeChooser(true);
  };
  const forget = (p: StudentProfile): void => {
    const next = removeRecent(list, p);
    saveRecent(next);
    setList(next);
  };

  return (
    <div className="mb-3">
      <p className="label">Vào lại nhanh</p>
      <ul className="grid gap-1.5 sm:grid-cols-2">
        {list.map((p) => (
          <li key={`${p.classCode}-${p.studentCode}`} className="flex gap-1">
            <button type="button" className="btn min-h-[44px] min-w-0 flex-1 justify-start" onClick={() => enter(p)}>
              <LogIn size={16} className="shrink-0" aria-hidden="true" />
              <span className="truncate" {...nameMark(p.name)}>{p.name}</span>
              <span className="chip ml-auto shrink-0 border border-slate-600" {...NO_I18N}>{p.classCode}</span>
            </button>
            <button type="button" className="btn-ghost min-h-[44px] px-1.5" onClick={() => forget(p)} aria-label={`Ẩn tài khoản ${nameText(p.name)}`} title="Ẩn khỏi danh sách này">
              <X size={15} />
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}
