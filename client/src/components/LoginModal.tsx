/**
 * components/LoginModal.tsx — Đăng nhập & chọn vai trò (hiện ngay khi vào ứng dụng nếu chưa có hồ sơ,
 * hoặc bấm huy hiệu tài khoản trên thanh trên cùng).
 *  - Tab "Học sinh": Họ tên (kiểm tra chống ký tự rác), Lớp (gợi ý nhanh), Mã HS (tùy chọn – tự sinh nếu trống)
 *    → lưu `atomix_user_profile`, đồng bộ phiên học sinh → Phiếu báo cáo A4 tự điền Học sinh / Lớp / Mã HS.
 *    Nút phụ "Dùng thử nhanh" vào thẳng Thí nghiệm tự do, không cần thông tin.
 *  - Tab "Giáo viên": Tên (tùy chọn) + Mã PIN (ẩn/hiện) kiểm tra bằng băm SHA-256 hiện hành của Cổng giáo viên
 *    (cùng quy tắc: sai 5 lần → khóa 30 giây). Đúng → mở thẳng Cổng giáo viên.
 */
import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { Eye, EyeOff, FlaskConical, GraduationCap, KeyRound, LogIn, Sparkles, UserRound, X } from 'lucide-react';
import { hasUnsavedWork, useLabStore } from '../store/useLabStore';
import { APP_CONFIG } from '../config/appConfig';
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

const st = useLabStore.getState;
let pinFailures = 0;
let pinLockedUntil = 0;

function StudentForm() {
  const profile = useLabStore((s) => s.profile);
  const session = useLabStore((s) => s.session);
  const seedName = profile?.role === 'student' ? profile.name : (session?.studentName ?? '');
  const seedCls = profile?.role === 'student' ? profile.classCode : (session?.classCode ?? '');
  const seedCode = profile?.role === 'student' && !profile.autoCode ? profile.studentCode : '';
  const [name, setName] = useState(seedName);
  const [cls, setCls] = useState(seedCls);
  const [code, setCode] = useState(seedCode);
  const [touched, setTouched] = useState({ name: false, cls: false });
  const nameRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setTimeout(() => nameRef.current?.focus(), 60);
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
      st().setModeChooser(false);
      st().setSandbox(false);
      soundEngine.play('success');
      st().toast(
        'success',
        `Xin chào ${p.name} (${p.classCode}, mã ${p.studentCode})! Thông số thí nghiệm đã được sinh riêng cho em.`
      );
    };
    const s = st().session;
    const identityChanged =
      !!s && (s.classCode !== p.classCode || s.studentCode !== p.studentCode || s.studentName !== p.name);
    if (identityChanged && hasUnsavedWork()) {
      st().closeLogin();
      st().askConfirm({
        title: 'Đổi thông tin học sinh?',
        message: 'Đổi tên / lớp / mã học sinh sẽ sinh bộ thông số mới và làm lại bài đang làm dở.',
        confirmLabel: 'Đồng ý',
        onConfirm: run
      });
    } else run();
  };

  const tryFree = (): void => {
    st().closeLogin();
    st().setModeChooser(false);
    st().setSandbox(true);
    st().toast('info', 'Đang dùng thử Thí nghiệm tự do — không cần đăng nhập, không chấm điểm.');
  };

  return (
    <form className="space-y-3" onSubmit={start} noValidate>
      <div>
        <label className="label" htmlFor="lg-name">
          Họ và tên học sinh <span className="text-red-400">*</span>
        </label>
        <input
          ref={nameRef}
          id="lg-name"
          className={`input ${touched.name && nameErr ? 'border-red-500' : ''}`}
          value={name}
          onChange={(e) => setName(e.target.value)}
          onBlur={() => setTouched((t) => ({ ...t, name: true }))}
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
            placeholder="10A1"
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
                className={`chip border transition ${normalizeClass(cls) === c ? 'border-[#10B981] bg-[#10B981]/15 text-emerald-500' : 'border-slate-600 text-slate-300 hover:border-[#10B981]'}`}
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
      <p className="rounded-lg bg-[#10B981]/10 px-3 py-2 text-xs text-slate-300">
        Họ tên, lớp và mã HS được tự điền vào <b>Phiếu báo cáo thí nghiệm A4</b>. Mỗi học sinh nhận bộ thông số ẩn riêng
        để tự đo.
      </p>
      <button type="submit" className="btn-emerald min-h-[48px] w-full text-base">
        <LogIn size={18} /> Bắt đầu học &amp; Thực hành
      </button>
      <button type="button" className="btn min-h-[44px] w-full" onClick={tryFree}>
        <FlaskConical size={17} /> Dùng thử nhanh (Thí nghiệm tự do)
      </button>
    </form>
  );
}

function TeacherForm() {
  const profile = useLabStore((s) => s.profile);
  const pinHash = useLabStore((s) => s.settings.pinHash);
  const [name, setName] = useState(profile?.role === 'teacher' ? profile.name : '');
  const [pin, setPin] = useState('');
  const [show, setShow] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const pinRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setTimeout(() => pinRef.current?.focus(), 60);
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
    const ok = await verifyPin(pin, pinHash);
    setBusy(false);
    if (ok) {
      pinFailures = 0;
      soundEngine.play('success');
      void audit('pin-ok', 'teacher-login');
      const p = buildTeacherProfile(name);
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
      <div>
        <label className="label" htmlFor="lg-pin">
          Mã PIN quản trị <span className="text-red-400">*</span>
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
        Dùng mã PIN hiện hành của Cổng giáo viên (đổi trong Cài đặt). Phiên mở khóa giữ 30 phút; mã PIN không được lưu
        trên máy.
      </p>
      <button type="submit" className="btn-blue min-h-[48px] w-full text-base" disabled={busy || pin.length < 4}>
        <KeyRound size={18} /> Đăng nhập Cổng giáo viên
      </button>
    </form>
  );
}

export function LoginModal() {
  const tab = useLabStore((s) => s.loginTab);
  const profile = useLabStore((s) => s.profile);

  useEffect(() => {
    const onKey = (e: KeyboardEvent): void => {
      if (e.key === 'Escape') st().closeLogin();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const tabs = [
    {
      key: 'student' as const,
      label: 'Học sinh',
      Icon: UserRound,
      on: 'border-[#10B981] bg-[#10B981]/15 text-emerald-500'
    },
    {
      key: 'teacher' as const,
      label: 'Giáo viên',
      Icon: GraduationCap,
      on: 'border-[#3B82F6] bg-[#3B82F6]/15 text-blue-500'
    }
  ];

  return (
    <div
      className="modal-backdrop fixed inset-0 z-[85] flex items-end justify-center bg-black/75 backdrop-blur-sm sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="login-title"
      onClick={() => st().closeLogin()}
    >
      <div
        className="modal-card card relative flex max-h-[94vh] w-full max-w-lg flex-col overflow-hidden rounded-b-none sm:rounded-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="h-1.5 w-full shrink-0 bg-gradient-to-r from-[#10B981] to-[#3B82F6]" aria-hidden="true" />
        <button
          className="absolute right-2 top-3 rounded-lg p-2 text-slate-400 hover:bg-slate-800"
          onClick={() => st().closeLogin()}
          aria-label="Đóng"
          title="Đóng (Esc)"
        >
          <X size={18} />
        </button>
        <div className="overflow-y-auto px-4 pb-4 pt-4 sm:px-6 sm:pb-6">
          <div className="mb-4 flex items-center gap-3 pr-8">
            <span
              className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-[#10B981] to-[#3B82F6] text-xl"
              aria-hidden="true"
            >
              🧪
            </span>
            <div className="min-w-0">
              <h1 id="login-title" className="text-lg font-bold leading-tight">
                Đăng nhập {APP_CONFIG.appName}
              </h1>
              <p className="text-xs text-slate-400">
                <Sparkles size={12} className="mr-1 inline" />
                Chọn vai trò để bắt đầu
              </p>
            </div>
          </div>
          <div
            className="mb-4 grid grid-cols-2 gap-1.5 rounded-xl border border-slate-700 p-1"
            role="tablist"
            aria-label="Vai trò"
          >
            {tabs.map(({ key, label, Icon, on }) => (
              <button
                key={key}
                role="tab"
                id={`login-tab-${key}`}
                aria-selected={tab === key}
                aria-controls={`login-panel-${key}`}
                className={`flex min-h-[44px] items-center justify-center gap-2 rounded-lg border text-sm font-semibold transition ${tab === key ? on : 'border-transparent text-slate-400 hover:bg-slate-800'}`}
                onClick={() => useLabStore.setState({ loginTab: key })}
              >
                <Icon size={17} /> {label}
              </button>
            ))}
          </div>
          {profile && (
            <p className="mb-3 text-xs text-slate-400">
              Đang đăng nhập:{' '}
              <b className="text-slate-200">
                {profile.role === 'teacher'
                  ? `GV: ${profile.name}`
                  : `${profile.name} · ${profile.classCode} · ${profile.studentCode}`}
              </b>
            </p>
          )}
          <div role="tabpanel" id={`login-panel-${tab}`} aria-labelledby={`login-tab-${tab}`}>
            {tab === 'student' ? <StudentForm key="s" /> : <TeacherForm key="t" />}
          </div>
        </div>
      </div>
    </div>
  );
}
