/**
 * components/UserBadge.tsx — Huy hiệu người dùng trên thanh trên cùng: "Tên · Lớp" (học sinh) hoặc "GV: Tên".
 * Bấm vào → menu nhanh: Đổi thông tin / (GV) Mở Cổng giáo viên / Đăng xuất. Chưa đăng nhập → nút "Đăng nhập".
 */
import { useEffect, useRef, useState } from 'react';
import { BookOpen, GraduationCap, LogIn, LogOut, UserRound, UserRoundPen } from 'lucide-react';
import { hasUnsavedWork, useLabStore } from '../store/useLabStore';
import { profileBadge } from '../utils/userProfile';

const st = useLabStore.getState;

export function UserBadge() {
  const profile = useLabStore((s) => s.profile);
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent): void => {
      if (!ref.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent): void => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('pointerdown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('pointerdown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  if (!profile) {
    return (
      <button
        className="btn min-h-[44px] border-[#10B981]/70 px-2.5"
        onClick={() => st().openLogin('student')}
        aria-label="Đăng nhập"
        title="Đăng nhập học sinh / giáo viên"
      >
        <LogIn size={18} className="text-emerald-500" /> <span className="hidden text-xs sm:inline">Đăng nhập</span>
      </button>
    );
  }

  const teacher = profile.role === 'teacher';
  const label = profileBadge(profile);
  const logout = (): void => {
    setOpen(false);
    if (!teacher && hasUnsavedWork()) {
      st().askConfirm({
        title: 'Đăng xuất?',
        message: 'Bài đang làm dở đã được tự lưu nháp. Đăng xuất sẽ xóa thông tin học sinh trên máy này.',
        confirmLabel: 'Đăng xuất',
        onConfirm: () => st().logout()
      });
    } else st().logout();
  };
  const items: Array<{ label: string; Icon: typeof LogOut; run: () => void; danger?: boolean }> = [
    { label: 'Đổi thông tin', Icon: UserRoundPen, run: () => st().openLogin(teacher ? 'teacher' : 'student') },
    ...(teacher ? [{ label: 'Mở Cổng giáo viên', Icon: BookOpen, run: () => st().requestPin('teacher') }] : []),
    { label: 'Đăng xuất', Icon: LogOut, run: logout, danger: true }
  ];

  return (
    <div className="relative" ref={ref}>
      <button
        className={`btn min-h-[44px] max-w-[46vw] rounded-full px-2.5 sm:max-w-[240px] ${teacher ? 'border-[#3B82F6]/80' : 'border-[#10B981]/80'}`}
        onClick={() => setOpen(!open)}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={`Tài khoản: ${label}`}
        title={teacher ? label : `${profile.name} · Lớp ${profile.classCode} · Mã ${profile.studentCode}`}
      >
        <span
          className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-white ${teacher ? 'bg-[#3B82F6]' : 'bg-[#10B981]'}`}
          aria-hidden="true"
        >
          {teacher ? <GraduationCap size={14} /> : <UserRound size={14} />}
        </span>
        <span className="hidden min-w-0 truncate text-xs font-semibold sm:inline">{label}</span>
      </button>
      {open && (
        <div className="card absolute right-0 top-full z-40 mt-1 w-64 p-1.5" role="menu">
          <div className="border-b border-slate-700 px-3 py-2">
            <p className="truncate text-sm font-bold">{teacher ? `GV: ${profile.name}` : profile.name}</p>
            <p className="text-xs text-slate-400">
              {teacher ? 'Giáo viên' : `Lớp ${profile.classCode} · Mã HS ${profile.studentCode}`}
            </p>
          </div>
          {items.map(({ label: l, Icon, run, danger }) => (
            <button
              key={l}
              role="menuitem"
              className={`flex min-h-[44px] w-full items-center gap-2 rounded-lg px-3 text-left text-sm hover:bg-slate-800 ${danger ? 'text-red-400' : ''}`}
              onClick={() => {
                setOpen(false);
                run();
              }}
            >
              <Icon size={17} /> {l}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
