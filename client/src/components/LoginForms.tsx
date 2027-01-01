/**
 * components/LoginForms.tsx — Hai thẻ đăng nhập dùng ở Sảnh (Lobby) ngoài Phòng Lab.
 *  - StudentForm: Họ tên (chống ký tự rác), Lớp (gợi ý nhanh), Mã HS (tùy chọn – tự sinh nếu trống)
 *    → lưu `atomix_user_profile`, đồng bộ phiên học sinh (Phiếu báo cáo A4 + dữ liệu nộp bài) → vào Lab, màn chọn 3 chế độ.
 *  - TeacherForm: có tài khoản giáo viên → bấm chọn tên mình (hoặc Quản trị) rồi nhập PIN; chưa có → Tên (tùy chọn) +
 *    PIN quản trị. PIN kiểm bằng băm SHA-256 (sai 5 lần → khóa 30 giây). Đúng → mở thẳng Cổng giáo viên.
 */
import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { Eye, EyeOff, KeyRound, LogIn } from 'lucide-react';
import { hasUnsavedWork, useLabStore } from '../store/useLabStore';
import { useAssignmentStore } from '../store/useAssignmentStore';
import { verifyPin } from '../utils/cryptoPin';
import { audit } from '../offline/db';
import { soundEngine } from '../audio/soundEngine';
import { vibrate } from '../utils/haptics';
import { sanitizeCode } from '../utils/qrSyncCodec';
import {
  autoStudentCode,
  buildStudentProfile,
  buildTeacherProfile,
  CLASS_SUGGESTIONS,
  normalizeClass,
  validateClass,
  validateStudentName
} from '../utils/userProfile';
import { loadTeachers, SUBJECT_LABEL } from '../utils/teachers';
import { NO_I18N } from '../i18n/userText';

const st = useLabStore.getState;
let pinFailures = 0;
let pinLockedUntil = 0;

export function StudentForm() {
  const profile = useLabStore((s) => s.profile);
  const session = useLabStore((s) => s.session);
  const seedName = profile?.role === 'student' ? profile.name : (session?.studentName ?? '');
  const seedCls = profile?.role === 'student' ? profile.classCode : (session?.classCode ?? '');
  const seedCode = profile?.role === 'student' && !profile.autoCode ? profile.studentCode : '';
  // Mở bằng link giao bài: ô Lớp điền sẵn lớp được giao (kể cả khi link tới lúc sảnh đang mở)
  const assignedCls = useAssignmentStore((s) => s.pending?.classCode);
  const switching = useAssignmentStore((s) => s.switching);
  // Có bài được giao trên máy dùng chung: không tự điền tên người trước, dù cùng hoặc khác lớp.
  // Nếu em vừa chọn đúng tài khoản ở thẻ bài giao thì quy trình xác nhận sẽ đưa thẳng vào bài.
  const otherPerson = switching || (!!assignedCls && !!seedName);
  const [name, setName] = useState(otherPerson ? '' : seedName);
  const [cls, setCls] = useState(assignedCls ?? seedCls);
  const [code, setCode] = useState(otherPerson ? '' : seedCode);
  const [touched, setTouched] = useState({ name: false, cls: false });
  const nameRef = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (assignedCls) setCls(assignedCls);
  }, [assignedCls]);
  useEffect(() => {
    // Chỉ xóa phần đã điền sẵn, không xóa chữ em vừa gõ
    if (!otherPerson) return;
    setName((n) => (n === seedName ? '' : n));
    setCode((c) => (c === seedCode ? '' : c));
  }, [otherPerson, seedName, seedCode]);

  useEffect(() => {
    // Chỉ tự đặt con trỏ trên máy tính (điện thoại sẽ bật bàn phím che phần giới thiệu)
    if (window.matchMedia('(min-width: 1024px)').matches) setTimeout(() => nameRef.current?.focus(), 60);
  }, []);

  const nameErr = validateStudentName(name);
  const clsErr = validateClass(cls);
  const preview = useMemo(
    () => (!nameErr && !clsErr ? autoStudentCode(name, cls) : 'HS····'),
    [name, cls, nameErr, clsErr]
  );

  const start = (e?: FormEvent): void => {
    e?.preventDefault();
    setTouched({ name: true, cls: true });
    if (nameErr || clsErr) {
      vibrate('warning');
      return;
    }
    const p = buildStudentProfile(name, cls, code);
    const run = (): void => {
      st().loginStudent(p);
      st().setSandbox(false);
      st().setModeChooser(true); // vào Lab: màn hình chọn 3 chế độ
      soundEngine.play('success');
      st().toast(
        'success',
        `Xin chào ${p.name} (${p.classCode}, mã ${p.studentCode})! Mỗi em có bộ số liệu riêng, không trùng với bạn.`
      );
    };
    const s = st().session;
    const identityChanged =
      !!s && (s.classCode !== p.classCode || s.studentCode !== p.studentCode || s.studentName !== p.name);
    if (identityChanged && hasUnsavedWork()) {
      st().askConfirm({
        title: 'Đổi thông tin học sinh?',
        message: 'Đổi tên / lớp / mã học sinh sẽ sinh bộ thông số mới và làm lại bài đang làm dở.',
        confirmLabel: 'Đồng ý',
        onConfirm: run
      });
    } else run();
  };

  return (
    <form className="space-y-3" onSubmit={start} noValidate>
      <div>
        <label className="label" htmlFor="lg-name">
          Họ và tên <span className="text-red-400">*</span>
        </label>
        <input
          ref={nameRef}
          id="lg-name"
          className={`input ${touched.name && nameErr ? 'border-red-500' : ''}`}
          value={name}
          onChange={(e) => setName(e.target.value)}
          onBlur={() => name && setTouched((t) => ({ ...t, name: true }))}
          placeholder="Nguyễn Văn An"
          autoComplete="name"
          maxLength={50}
          aria-invalid={touched.name && !!nameErr}
          aria-describedby="lg-name-err"
        />
        {touched.name && nameErr && (
          <p id="lg-name-err" className="mt-1 text-xs text-red-400" role="alert">
            {nameErr}
          </p>
        )}
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <div>
          <label className="label" htmlFor="lg-class">
            Lớp <span className="text-red-400">*</span>
          </label>
          <input
            id="lg-class"
            className={`input uppercase ${touched.cls && clsErr ? 'border-red-500' : ''}`}
            value={cls}
            onChange={(e) => setCls(e.target.value)}
            onBlur={() => {
              setTouched((t) => ({ ...t, cls: true }));
              if (cls.trim()) setCls(normalizeClass(cls));
            }}
            placeholder="VD: 10T2"
            list="lg-class-list"
            autoComplete="off"
            maxLength={10}
            aria-invalid={touched.cls && !!clsErr}
          />
          <datalist id="lg-class-list">
            {CLASS_SUGGESTIONS.map((c) => (
              <option key={c} value={c} />
            ))}
          </datalist>
          {touched.cls && clsErr && (
            <p className="mt-1 text-xs text-red-400" role="alert">
              {clsErr}
            </p>
          )}
          <div className="mt-1.5 flex flex-wrap gap-1" aria-label="Gợi ý lớp">
            {CLASS_SUGGESTIONS.map((c) => (
              <button
                key={c}
                type="button"
                className={`chip min-h-[40px] min-w-[44px] justify-center border transition ${normalizeClass(cls) === c ? 'border-[#10B981] bg-[#10B981]/15 text-emerald-500' : 'border-slate-600 text-slate-300 hover:border-[#10B981]'}`}
                onClick={() => {
                  setCls(c);
                  setTouched((t) => ({ ...t, cls: true }));
                }}
              >
                {c}
              </button>
            ))}
          </div>
        </div>
        <div>
          <label className="label" htmlFor="lg-code">
            Mã học sinh <span className="font-normal normal-case text-slate-500">(tùy chọn)</span>
          </label>
          <input
            id="lg-code"
            className="input uppercase"
            value={code}
            onChange={(e) => setCode(sanitizeCode(e.target.value))}
            placeholder={preview}
            autoComplete="off"
            maxLength={12}
          />
          <p className="mt-1 text-xs text-slate-400">
            Để trống → tự sinh mã <b className="font-mono text-emerald-500">{preview}</b>
          </p>
        </div>
      </div>
      <p className="text-xs text-slate-400">Họ tên và lớp sẽ in lên phiếu báo cáo của em.</p>
      <button type="submit" className="btn-emerald min-h-[48px] w-full text-base">
        <LogIn size={18} /> Vào phòng thí nghiệm
      </button>
    </form>
  );
}

export function TeacherForm() {
  const profile = useLabStore((s) => s.profile);
  const pinHash = useLabStore((s) => s.settings.pinHash);
  const [name, setName] = useState(profile?.role === 'teacher' ? profile.name : '');
  const [teachers] = useState(loadTeachers);
  /** '' = quản trị */
  const [who, setWho] = useState(profile?.role === 'teacher' ? (profile.teacherId ?? '') : (teachers[0]?.id ?? ''));
  const account = teachers.find((t) => t.id === who);
  const [pin, setPin] = useState('');
  const [show, setShow] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const pinRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    // Chỉ tự đặt con trỏ trên máy tính (điện thoại sẽ bật bàn phím che phần giới thiệu)
    if (window.matchMedia('(min-width: 1024px)').matches) setTimeout(() => pinRef.current?.focus(), 60);
  }, []);

  const submit = async (e: FormEvent): Promise<void> => {
    e.preventDefault();
    if (Date.now() < pinLockedUntil) {
      setError(`Đã nhập sai quá nhiều. Thử lại sau ${Math.ceil((pinLockedUntil - Date.now()) / 1000)} giây.`);
      return;
    }
    if (pin.length < 4) {
      setError('Mã PIN gồm ít nhất 4 chữ số.');
      return;
    }
    setBusy(true);
    const ok = await verifyPin(pin, account?.pinHash ?? pinHash);
    setBusy(false);
    if (ok) {
      pinFailures = 0;
      soundEngine.play('success');
      void audit('pin-ok', 'teacher-login');
      const p = account
        ? buildTeacherProfile(account.name, Date.now(), account.id)
        : teachers.length
          ? { ...buildTeacherProfile(''), name: 'Quản trị' }
          : buildTeacherProfile(name);
      st().loginTeacher(p);
      st().toast('success', `Chào ${p.name}! Đã mở Cổng giáo viên.`);
      return;
    }
    pinFailures++;
    soundEngine.play('error');
    vibrate('warning');
    void audit('pin-fail', 'teacher-login');
    setPin('');
    if (pinFailures >= 5) {
      pinLockedUntil = Date.now() + 30000;
      pinFailures = 0;
      setError('Sai 5 lần — tạm khóa 30 giây.');
    } else setError(`Mã PIN không đúng (còn ${5 - pinFailures} lần thử).`);
  };

  return (
    <form className="space-y-3" onSubmit={(e) => void submit(e)}>
      {teachers.length > 0 ? (
        <fieldset>
          <legend className="label">Thầy/cô là ai?</legend>
          <div className="grid max-h-56 gap-2 overflow-y-auto sm:grid-cols-2">
            {[...teachers.map((t) => ({ id: t.id, name: t.name, note: t.subjects.map((x) => SUBJECT_LABEL[x]).join(', ') })), { id: '', name: 'Quản trị', note: 'Xem tất cả, quản lý giáo viên' }].map((o) => (
              <button
                key={o.id || 'admin'}
                type="button"
                aria-pressed={who === o.id}
                className={`rounded-lg border-2 px-3 py-2 text-left transition ${who === o.id ? 'border-[#3B82F6] bg-[#3B82F6]/15' : 'border-slate-700 hover:border-[#3B82F6]'}`}
                onClick={() => {
                  setWho(o.id);
                  setPin('');
                  setError('');
                  pinRef.current?.focus();
                }}
              >
                <b className="block text-sm" {...(o.id ? NO_I18N : {})}>{o.name}</b>
                <span className="block text-xs text-slate-400">{o.note}</span>
              </button>
            ))}
          </div>
        </fieldset>
      ) : (
        <div>
          <label className="label" htmlFor="lg-tname">
            Tên giáo viên <span className="font-normal normal-case text-slate-500">(tùy chọn)</span>
          </label>
          <input
            id="lg-tname"
            className="input"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Cô Lan / Thầy Minh"
            autoComplete="name"
            maxLength={40}
          />
        </div>
      )}
      <div>
        <label className="label" htmlFor="lg-pin">
          {account ? 'Mã PIN của thầy/cô' : 'Mã PIN quản trị'} <span className="text-red-400">*</span>
        </label>
        <div className="relative">
          <input
            ref={pinRef}
            id="lg-pin"
            className="input pr-12 text-lg tracking-[0.4em]"
            type={show ? 'text' : 'password'}
            inputMode="numeric"
            autoComplete="off"
            maxLength={8}
            value={pin}
            onChange={(e) => {
              setPin(e.target.value.replace(/\D/g, ''));
              setError('');
            }}
            aria-invalid={!!error}
          />
          <button
            type="button"
            className="absolute right-1 top-1/2 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-md text-slate-400 hover:bg-slate-800"
            onClick={() => setShow(!show)}
            aria-label={show ? 'Ẩn mã PIN' : 'Hiện mã PIN'}
            aria-pressed={show}
            title={show ? 'Ẩn mã PIN' : 'Hiện mã PIN'}
          >
            {show ? <EyeOff size={18} /> : <Eye size={18} />}
          </button>
        </div>
        {error && (
          <p className="mt-1 text-xs text-red-400" role="alert">
            {error}
          </p>
        )}
      </div>
      <p className="rounded-lg bg-[#3B82F6]/10 px-3 py-2 text-xs text-slate-300">
        {account ? 'Quên mã PIN thì nhờ quản trị đặt lại.' : 'PIN quản trị đổi trong Cài đặt.'} Phiên mở khóa giữ 30 phút; mã PIN
        không được lưu dạng rõ trên máy.
      </p>
      <button type="submit" className="btn-blue min-h-[48px] w-full text-base" disabled={busy || pin.length < 4}>
        <KeyRound size={18} /> Vào Cổng giáo viên
      </button>
    </form>
  );
}
