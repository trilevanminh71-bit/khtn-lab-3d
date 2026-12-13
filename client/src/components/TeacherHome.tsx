/**
 * components/TeacherHome.tsx — Màn hình chính của tài khoản GIÁO VIÊN (tách riêng khỏi phần học sinh).
 * Đầu vào: hồ sơ giáo viên trong store. Đầu ra: chỉ hiện lối vào Cổng giáo viên (vẫn qua mã PIN hiện hành)
 * và nút Đăng xuất — giáo viên không thấy Phòng Lab / Làm bài tập / Thí nghiệm tự do của học sinh.
 */
import { BookOpen, FlaskConical, GraduationCap, LogOut, Moon, Sun } from 'lucide-react';
import { useLabStore } from '../store/useLabStore';
import { useIsLight } from '../utils/theme';
import { APP_CONFIG } from '../config/appConfig';

const st = useLabStore.getState;

export function TeacherHome() {
  const profile = useLabStore((s) => s.profile);
  const light = useIsLight();
  const name = profile?.role === 'teacher' ? profile.name : 'Giáo viên';
  return (
    <div className="lobby-bg flex h-full flex-col bg-slate-950">
      <header className="no-print flex items-center gap-2 border-b border-slate-800 px-3 py-2">
        <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-gradient-to-br from-[#10B981] to-[#3B82F6] text-white" aria-hidden="true">
          <FlaskConical size={20} />
        </span>
        <span className="flex-1 text-sm font-bold">{APP_CONFIG.appName} · Giáo viên</span>
        <button className="btn min-h-[44px] px-2.5" onClick={() => st().updateSettings({ theme: light ? 'dark' : 'light' })} aria-label={light ? 'Chuyển giao diện tối' : 'Chuyển giao diện sáng'} title={light ? 'Giao diện tối' : 'Giao diện sáng'}>
          {light ? <Moon size={18} /> : <Sun size={18} />}
        </button>
        <button className="btn min-h-[44px] px-2.5 text-red-400" onClick={() => st().logout()} aria-label="Đăng xuất">
          <LogOut size={18} /> <span className="hidden sm:inline">Đăng xuất</span>
        </button>
      </header>
      <main className="flex flex-1 items-center justify-center p-4">
        <section className="card w-full max-w-md rounded-2xl p-6 text-center" aria-labelledby="teacher-home-title">
          <GraduationCap size={44} className="mx-auto text-blue-500" aria-hidden="true" />
          <h1 id="teacher-home-title" className="mt-2 text-xl font-bold">
            Chào {name}!
          </h1>
          <p className="mt-1 text-sm text-slate-400">Giao bài, thu bài, xem bài nộp và thống kê lớp trong Cổng giáo viên.</p>
          <button className="btn-primary mt-5 min-h-[48px] w-full text-base" onClick={() => st().requestPin('teacher')}>
            <BookOpen size={18} /> Mở Cổng giáo viên
          </button>
          <p className="mt-3 text-xs text-slate-500">Phiên mở khóa giữ 30 phút; hết phiên sẽ hỏi lại mã PIN.</p>
        </section>
      </main>
    </div>
  );
}
