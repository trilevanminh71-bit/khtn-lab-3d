/**
 * components/TeacherAccounts.tsx — Quản trị thêm / sửa / xóa tài khoản giáo viên (tên, PIN, môn, lớp).
 * Đầu vào: danh sách tài khoản. Đầu ra: danh sách mới được lưu vào máy và báo lên Cổng giáo viên.
 */
import { useState, type FormEvent } from 'react';
import { Pencil, Trash2, UserPlus } from 'lucide-react';
import { useLabStore } from '../store/useLabStore';
import { audit } from '../offline/db';
import { isValidPinFormat, sha256Hex } from '../utils/cryptoPin';
import { parseClasses, saveTeachers, SUBJECT_IDS, SUBJECT_LABEL, validateTeacher, type TeacherAccount, type TeacherInput } from '../utils/teachers';
import { nameText, NO_I18N } from '../i18n/userText';

const EMPTY: TeacherInput = { name: '', pin: '', subjects: [], classes: '' };

export function TeacherAccounts({ teachers, onChange }: { teachers: TeacherAccount[]; onChange: (list: TeacherAccount[]) => void }) {
  const adminHash = useLabStore((s) => s.settings.pinHash);
  const [form, setForm] = useState<TeacherInput>(EMPTY);
  const [editing, setEditing] = useState<string | undefined>(undefined);
  const [error, setError] = useState('');

  const reset = (): void => {
    setForm(EMPTY);
    setEditing(undefined);
    setError('');
  };
  const commit = (list: TeacherAccount[]): boolean => {
    if (!saveTeachers(list)) {
      setError('Không lưu được (trình duyệt đang chặn bộ nhớ).');
      return false;
    }
    onChange(list);
    return true;
  };

  const submit = async (e: FormEvent): Promise<void> => {
    e.preventDefault();
    const hash = form.pin ? await sha256Hex(form.pin) : '';
    const problem = validateTeacher(form, teachers, hash === adminHash, editing);
    if (problem) return setError(problem);
    const old = teachers.find((t) => t.id === editing);
    const next: TeacherAccount = {
      id: old?.id ?? `gv-${Date.now().toString(36)}`,
      name: form.name.trim().replace(/\s+/g, ' '),
      pinHash: hash || (old?.pinHash ?? ''),
      subjects: SUBJECT_IDS.filter((s) => form.subjects.includes(s)),
      classes: parseClasses(form.classes)
    };
    if (!commit(old ? teachers.map((t) => (t.id === old.id ? next : t)) : [...teachers, next])) return;
    void audit(old ? 'teacher-edit' : 'teacher-add', next.name);
    useLabStore.getState().toast('success', old ? `Đã cập nhật ${nameText(next.name)}.` : `Đã thêm ${nameText(next.name)}.`);
    reset();
  };

  const remove = (t: TeacherAccount): void =>
    useLabStore.getState().askConfirm({
      title: `Xóa tài khoản ${nameText(t.name)}?`,
      message: 'Chỉ xóa tài khoản đăng nhập. Bài nộp của học sinh vẫn còn.',
      confirmLabel: 'Xóa tài khoản',
      onConfirm: () => {
        if (commit(teachers.filter((x) => x.id !== t.id))) void audit('teacher-delete', t.name);
        if (editing === t.id) reset();
      }
    });

  const edit = (t: TeacherAccount): void => {
    setEditing(t.id);
    setForm({ name: t.name, pin: '', subjects: t.subjects, classes: t.classes.join(', ') });
    setError('');
  };

  return (
    <section className="rounded-lg border border-slate-700 p-3" aria-labelledby="teacher-accounts-title">
      <h3 id="teacher-accounts-title" className="font-bold">Giáo viên trên máy này</h3>
      <p className="mb-2 text-xs text-slate-400">Mỗi thầy cô đăng nhập bằng PIN riêng và chỉ thấy môn, lớp của mình.</p>

      {teachers.length === 0 && <p className="mb-2 text-sm text-slate-400">Chưa có tài khoản nào. Điền biểu mẫu dưới để thêm người đầu tiên.</p>}
      <ul className="mb-3 space-y-1">
        {teachers.map((t) => (
          <li key={t.id} className="flex flex-wrap items-center gap-2 rounded-lg border border-slate-800 p-2 text-sm">
            <span className="min-w-0 flex-1">
              <b {...NO_I18N}>{t.name}</b>
              <span className="block text-xs text-slate-400">
                {t.subjects.map((s) => SUBJECT_LABEL[s]).join(', ')} · {t.classes.length ? `lớp ${nameText(t.classes.join(', '))}` : 'mọi lớp'}
              </span>
            </span>
            <button className="btn text-xs" onClick={() => edit(t)}><Pencil size={14} /> Sửa</button>
            <button className="btn-danger text-xs" onClick={() => remove(t)}><Trash2 size={14} /> Xóa</button>
          </li>
        ))}
      </ul>

      <form className="grid gap-2 sm:grid-cols-2" onSubmit={(e) => void submit(e)} noValidate>
        <label className="text-sm">
          Tên giáo viên
          <input className="input" value={form.name} maxLength={40} placeholder="Cô Lan" onChange={(e) => setForm({ ...form, name: e.target.value })} />
        </label>
        <label className="text-sm">
          {editing ? 'PIN mới (để trống = giữ cũ)' : 'Mã PIN (4–8 số)'}
          <input className="input" type="password" inputMode="numeric" autoComplete="new-password" maxLength={8} value={form.pin} onChange={(e) => setForm({ ...form, pin: e.target.value.replace(/\D/g, '') })} />
        </label>
        <fieldset className="text-sm">
          <legend>Môn dạy</legend>
          <div className="flex flex-wrap gap-3 py-2">
            {SUBJECT_IDS.map((s) => (
              <label key={s} className="flex items-center gap-1.5">
                <input
                  type="checkbox"
                  className="h-4 w-4"
                  checked={form.subjects.includes(s)}
                  onChange={(e) => setForm({ ...form, subjects: e.target.checked ? [...form.subjects, s] : form.subjects.filter((x) => x !== s) })}
                />
                {SUBJECT_LABEL[s]}
              </label>
            ))}
          </div>
        </fieldset>
        <label className="text-sm">
          Lớp phụ trách (để trống = mọi lớp)
          <input className="input uppercase" value={form.classes} placeholder="10A1, 10A2" onChange={(e) => setForm({ ...form, classes: e.target.value })} />
        </label>
        {error && <p className="text-sm text-danger sm:col-span-2" role="alert">{error}</p>}
        <div className="flex gap-2 sm:col-span-2">
          <button type="submit" className="btn-primary"><UserPlus size={16} /> {editing ? 'Lưu thay đổi' : 'Thêm giáo viên'}</button>
          {editing && <button type="button" className="btn" onClick={reset}>Hủy sửa</button>}
        </div>
      </form>
    </section>
  );
}

/** Giáo viên tự đổi mã PIN của mình */
export function MyPinForm({ teachers, me, onChange }: { teachers: TeacherAccount[]; me: TeacherAccount; onChange: (list: TeacherAccount[]) => void }) {
  const adminHash = useLabStore((s) => s.settings.pinHash);
  const [pin, setPin] = useState('');
  const [error, setError] = useState('');

  const submit = async (e: FormEvent): Promise<void> => {
    e.preventDefault();
    if (!isValidPinFormat(pin)) return setError('Mã PIN gồm 4–8 chữ số.');
    const pinHash = await sha256Hex(pin);
    if (pinHash === adminHash) return setError('Hãy chọn mã khác.');
    const list = teachers.map((t) => (t.id === me.id ? { ...t, pinHash } : t));
    if (!saveTeachers(list)) return setError('Không lưu được (trình duyệt đang chặn bộ nhớ).');
    onChange(list);
    setPin('');
    setError('');
    void audit('teacher-pin', me.name);
    useLabStore.getState().toast('success', 'Đã đổi mã PIN của thầy/cô.');
  };

  return (
    <form className="flex flex-wrap items-end gap-2 rounded-lg border border-slate-700 p-3" onSubmit={(e) => void submit(e)} noValidate>
      <label className="text-sm">
        Đổi mã PIN của tôi (4–8 số)
        <input className="input" type="password" inputMode="numeric" autoComplete="new-password" maxLength={8} value={pin} onChange={(e) => setPin(e.target.value.replace(/\D/g, ''))} />
      </label>
      <button type="submit" className="btn-primary" disabled={pin.length < 4}>Đổi PIN</button>
      {error && <p className="w-full text-sm text-danger" role="alert">{error}</p>}
    </form>
  );
}
