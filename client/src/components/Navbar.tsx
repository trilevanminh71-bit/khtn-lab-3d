/**
 * components/Navbar.tsx — Thanh trên cùng gọn: 3 môn học (mở danh sách bài), huy hiệu tài khoản, Trợ giúp và menu phụ.
 * Chip "Đã lưu lúc …" (SaveStatusChip) cạnh huy hiệu tài khoản cho học sinh thấy bài làm dở luôn được lưu.
 * Chỉ dành cho học sinh / khách (giáo viên có màn hình riêng TeacherHome). Menu phụ chứa: So sánh 3D, Chế độ KHKT (PIN), Cài đặt, trạng thái mạng / máy chủ / đồ họa.
 */
import { useEffect, useRef, useState } from 'react';
import { BookOpen, Boxes, ClipboardList, Columns2, DoorOpen, FlaskConical, GraduationCap, HelpCircle, LogIn, LogOut, Menu, Moon, Settings, Sun, Trophy, UserRound, WifiOff } from 'lucide-react';
import { useIsLight } from '../utils/theme';
import { LangToggle } from '../i18n/LangToggle';
import { APP_CONFIG, SUBJECT_LABELS } from '../config/appConfig';
import { hasUnsavedWork, useLabStore } from '../store/useLabStore';
import { profileBadge } from '../utils/userProfile';
import { SUBJECT_ICONS } from './LessonPicker';
import { UserBadge } from './UserBadge';
import { SaveStatusChip } from './SaveStatusChip';
import type { SubjectId } from '../types/lab';

const QUALITY_LABEL = ['Thấp', 'Trung bình', 'Cao'];

export function Navbar() {
  const subject = useLabStore((s) => s.subject);
  const plugin = useLabStore((s) => s.plugin);
  const lessonPicked = useLabStore((s) => s.lessonPicked);
  const profile = useLabStore((s) => s.profile);
  const online = useLabStore((s) => s.online);
  const sandboxOn = useLabStore((s) => s.sandboxOn);
  const server = useLabStore((s) => s.serverOnline);
  const quality = useLabStore((s) => s.qualityLevel);
  const split = useLabStore((s) => s.splitScreen);
  const khkt = useLabStore((s) => s.khktMode);
  const [open, setOpen] = useState(false);
  const light = useIsLight();
  const menuRef = useRef<HTMLDivElement>(null);
  const st = useLabStore.getState;
  const isTeacher = profile?.role === 'teacher';
  const toLobby = (): void => st().openLobby(isTeacher ? 'teacher' : 'student');
  const logout = (): void => {
    if (!isTeacher && hasUnsavedWork()) {
      st().askConfirm({
        title: 'Đăng xuất?',
        message: 'Bài đang làm dở đã được tự lưu nháp. Tên em vẫn nằm ở mục “Vào lại nhanh” ngoài sảnh; bấm × ở đó nếu dùng máy chung.',
        confirmLabel: 'Đăng xuất',
        onConfirm: () => st().logout()
      });
    } else st().logout();
  };

  // Bấm ra ngoài hoặc Esc → đóng menu
  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent): void => {
      if (!menuRef.current?.contains(e.target as Node)) setOpen(false);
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

  // narrow: mục chỉ hiện trong Menu khi màn hình < 1280 px (nút riêng trên thanh đã ẩn để header gọn trên laptop 13–14")
  const items: Array<{ label: string; Icon: typeof Settings; on?: boolean; narrow?: boolean; run: () => void }> = [
    { label: light ? 'Giao diện tối' : 'Giao diện sáng', Icon: light ? Moon : Sun, narrow: true, run: () => st().updateSettings({ theme: light ? 'dark' : 'light' }) },
    { label: 'Trợ giúp & hướng dẫn', Icon: HelpCircle, narrow: true, run: () => st().openModal('guide') },
    { label: split ? 'Tắt xem song song 2 bài' : 'Xem song song 2 bài (chỉ quan sát)', Icon: Columns2, on: split, run: () => st().setSplitScreen(!split) },
    { label: khkt ? 'Tắt chế độ KHKT' : 'Chế độ KHKT', Icon: Trophy, on: khkt, run: () => (khkt ? st().setKhktMode(false) : st().requestPin('khkt')) },
    { label: 'Cài đặt', Icon: Settings, run: () => st().openModal('settings') }
  ];

  return (
    <header className="no-print flex items-center gap-1.5 border-b border-slate-800 bg-slate-950 px-2 pb-1.5 pt-[max(0.375rem,env(safe-area-inset-top))] pl-[max(0.5rem,env(safe-area-inset-left))] pr-[max(0.5rem,env(safe-area-inset-right))] sm:gap-2 sm:px-3" data-tour="navbar">
      <span className="hidden h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-emerald-600 text-white sm:flex md:h-9 md:w-9" aria-hidden="true"><FlaskConical size={19} /></span>
      <span className="hidden text-sm font-bold md:block">{APP_CONFIG.appName}</span>
      {/* Một nút chuyển qua lại: đang làm bài tập → sang Thí nghiệm tự do; đang ở Thí nghiệm tự do → về Làm bài tập (chọn bài đã có nút "Đổi bài" riêng) */}
      {sandboxOn ? (
        <button
          className="btn min-h-[44px] min-w-[44px] shrink-0 px-2 sm:px-2.5"
          onClick={() => {
            st().setSandbox(false);
            if (!st().session) st().openLobby('student');
            else if (!st().lessonPicked) st().openLessons(st().subject);
          }}
          aria-label="Chuyển sang Làm bài tập"
          title="Về Làm bài tập (số liệu bài đã ghi vẫn giữ nguyên)"
        >
          <ClipboardList size={18} aria-hidden="true" /> <span className="hidden text-xs md:inline">Làm bài tập</span>
        </button>
      ) : (
        <button className="btn min-h-[44px] min-w-[44px] shrink-0 px-2 sm:px-2.5" onClick={() => st().setSandbox(true)} aria-label="Chuyển sang Thí nghiệm tự do" title="Sang Thí nghiệm tự do: tự lấy dụng cụ ra làm thử, không chấm điểm (bài đang làm vẫn được lưu)">
          <Boxes size={18} aria-hidden="true" /> <span className="hidden text-xs md:inline">Thí nghiệm tự do</span>
        </button>
      )}
      {sandboxOn ? (
        <>
          <span className="line-clamp-2 min-w-0 flex-1 text-sm font-semibold leading-tight md:hidden">Thí nghiệm tự do</span>
          <div className="hidden flex-1 md:block" aria-hidden="true" />
        </>
      ) : (
        <>
          <span className="line-clamp-2 min-w-0 flex-1 text-xs font-semibold leading-tight md:hidden">{lessonPicked ? plugin.shortTitle : SUBJECT_LABELS[subject]}</span>
          {/* Điện thoại đang mở bài: chỉ giữ nút môn hiện tại để tên bài đủ chỗ (danh sách bài có tab đổi môn) */}
          <nav className="flex shrink-0 items-center justify-center gap-1 md:min-w-0 md:flex-1" aria-label="Chọn môn học" data-tour="subjects">
            {(Object.keys(SUBJECT_LABELS) as SubjectId[]).map((s) => {
              const Icon = SUBJECT_ICONS[s];
              return (
                <button key={s} className={`btn min-h-[44px] min-w-[44px] gap-0 whitespace-nowrap px-2 py-0.5 text-sm md:gap-1.5 md:px-3 ${lessonPicked && subject !== s ? 'hidden sm:inline-flex' : ''} ${subject === s ? 'border-lab-400 bg-lab-700 text-white' : ''}`} onClick={() => st().openLessons(s)} aria-current={subject === s} aria-label={`Môn ${SUBJECT_LABELS[s]}`} title={`Danh sách bài ${SUBJECT_LABELS[s]}`}>
                  <Icon size={18} aria-hidden="true" /> <span className="hidden md:inline">{SUBJECT_LABELS[s]}</span>
                </button>
              );
            })}
          </nav>
        </>
      )}
      {!online && (
        <span className="chip shrink-0 bg-amber-900/60 text-warn max-md:px-1.5" title="Không có mạng — vẫn làm thí nghiệm bình thường">
          <WifiOff size={13} /> <span className="hidden md:inline">Không có mạng</span>
        </span>
      )}
      <div className="hidden md:flex">
        <SaveStatusChip />
      </div>
      <LangToggle />
      <button className="btn hidden min-h-[44px] px-2.5 xl:inline-flex" onClick={() => st().updateSettings({ theme: light ? 'dark' : 'light' })} aria-label={light ? 'Chuyển giao diện tối' : 'Chuyển giao diện sáng'} title={light ? 'Giao diện tối' : 'Giao diện sáng'}>
        {light ? <Moon size={18} /> : <Sun size={18} />}
      </button>
      <div className="hidden md:flex">
        <UserBadge />
      </div>
      <button className="btn hidden min-h-[44px] px-2.5 xl:inline-flex" onClick={() => st().openModal('guide')} aria-label="Trợ giúp" title="Trợ giúp và hướng dẫn">
        <HelpCircle size={18} /> <span>Trợ giúp</span>
      </button>
      <div className="relative shrink-0" ref={menuRef}>
        <button className="btn min-h-[44px] min-w-[44px] px-2 sm:px-2.5" onClick={() => setOpen(!open)} aria-expanded={open} aria-haspopup="menu" aria-label="Menu" title="Menu: Cài đặt, so sánh 2 bài…" data-tour="teacher">
          <Menu size={18} /> <span className="hidden md:inline">Menu</span>
        </button>
        {open && (
          <div className="card absolute right-0 top-full z-40 mt-1 max-h-[calc(100dvh-4.5rem)] w-64 overflow-y-auto p-1.5" role="menu">
            <div className="mb-1 border-b border-slate-700 pb-1 md:hidden">
              {profile ? (
                <>
                  <div className="flex items-center gap-2 px-3 py-1.5">
                    <span className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-white ${isTeacher ? 'bg-[#3B82F6]' : 'bg-[#10B981]'}`} aria-hidden="true">
                      {isTeacher ? <GraduationCap size={14} /> : <UserRound size={14} />}
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="line-clamp-2 break-words text-sm font-bold">{profileBadge(profile)}</p>
                      <p className="truncate text-xs text-slate-400">
                        {isTeacher ? 'Giáo viên' : `Lớp ${profile.classCode} • Mã HS ${profile.studentCode}`}
                      </p>
                    </div>
                  </div>
                  <button
                    role="menuitem"
                    className="flex min-h-[44px] w-full items-center gap-2 rounded-lg px-3 text-left text-sm hover:bg-slate-800"
                    onClick={() => {
                      setOpen(false);
                      toLobby();
                    }}
                  >
                    <DoorOpen size={17} /> Ra sảnh / Đổi tài khoản
                  </button>
                  {isTeacher && (
                    <button
                      role="menuitem"
                      className="flex min-h-[44px] w-full items-center gap-2 rounded-lg px-3 text-left text-sm hover:bg-slate-800"
                      onClick={() => {
                        setOpen(false);
                        st().requestPin('teacher');
                      }}
                    >
                      <BookOpen size={17} /> Mở Cổng giáo viên
                    </button>
                  )}
                  <button
                    role="menuitem"
                    className="flex min-h-[44px] w-full items-center gap-2 rounded-lg px-3 text-left text-sm text-red-400 hover:bg-slate-800"
                    onClick={() => {
                      setOpen(false);
                      logout();
                    }}
                  >
                    <LogOut size={17} /> Đăng xuất
                  </button>
                </>
              ) : (
                <button
                  role="menuitem"
                  className="flex min-h-[44px] w-full items-center gap-2 rounded-lg px-3 text-left text-sm hover:bg-slate-800"
                  onClick={() => {
                    setOpen(false);
                    st().openLobby('student');
                  }}
                >
                  <LogIn size={17} className="text-emerald-500" /> Đăng nhập – ra sảnh
                </button>
              )}
            </div>
            {items.map(({ label, Icon, on, narrow, run }) => (
              <button
                key={label}
                role="menuitem"
                className={`flex min-h-[44px] w-full items-center gap-2 rounded-lg px-3 text-left text-sm hover:bg-slate-800 ${on ? 'text-lab-400' : ''} ${narrow ? 'xl:hidden' : ''}`}
                onClick={() => {
                  setOpen(false);
                  run();
                }}
              >
                <Icon size={17} /> {label}
              </button>
            ))}
            <p className="mt-1 border-t border-slate-700 px-3 py-2 text-xs text-slate-400">
              Mạng: {online ? 'có' : 'không có'} · Máy chủ lớp: {server ? 'đã kết nối' : 'chưa kết nối'} · Đồ họa: {QUALITY_LABEL[quality]}
            </p>
          </div>
        )}
      </div>
    </header>
  );
}
