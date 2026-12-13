/**
 * components/Lobby.tsx — Tầng 1: Sảnh đăng nhập ngoài Phòng Lab (toàn màn hình, KHÔNG tải cảnh 3D → vào trang rất nhanh).
 *  - Cột trái: giới thiệu Atomix 3D, 3 điểm nổi bật, nút Sáng/Tối.
 *  - Cột phải: thẻ đăng nhập 2 tab Học sinh / Giáo viên (components/LoginForms.tsx), cùng một địa chỉ trang chính.
 *    Học sinh → Phòng Lab (Làm bài tập + Thí nghiệm tự do). Giáo viên (đúng PIN) → Khu vực giáo viên riêng
 *    (TeacherApp: chỉ có Cổng giáo viên, không có Phòng Lab). Trong Phòng Lab học sinh không có lối vào Cổng giáo viên.
 *  - Đã có phiên (bấm "Ra sảnh" từ trong Lab): hiện thẻ "Quay lại Phòng Lab" và "Đăng xuất".
 */
import { BookOpenCheck, Bot, CloudOff, DoorOpen, LoaderCircle, FlaskConical, GraduationCap, LogOut, Moon, ShieldCheck, Sun, UserRound } from 'lucide-react';
import { hasUnsavedWork, useLabStore } from '../store/useLabStore';
import { useIsLight } from '../utils/theme';
import { profileBadge } from '../utils/userProfile';
import { StudentForm, TeacherForm } from './LoginForms';
const st = useLabStore.getState;

const ROLE_TABS = [
  { key: 'student' as const, label: 'Học sinh', Icon: UserRound, on: 'border-[#10B981] bg-[#10B981]/15 text-emerald-500' },
  { key: 'teacher' as const, label: 'Giáo viên', Icon: GraduationCap, on: 'border-[#3B82F6] bg-[#3B82F6]/15 text-blue-500' }
];

const HIGHLIGHTS = [
  {
    Icon: BookOpenCheck,
    title: '23 bài thực hành chuẩn SGK',
    text: 'Vật lí, Hóa học, Sinh học 10 – bộ Kết nối tri thức với cuộc sống (GDPT 2018).',
    tone: 'text-emerald-500 bg-[#10B981]/15'
  },
  {
    Icon: ShieldCheck,
    title: 'Cổng an toàn PPE Gate',
    text: 'Phải đeo kính, găng tay và đọc nhãn hóa chất trước khi thao tác.',
    tone: 'text-amber-500 bg-amber-500/15'
  },
  {
    Icon: Bot,
    title: 'Trợ lý AI Socratic & phiếu A4',
    text: 'AI chỉ gợi mở bằng câu hỏi, không giải hộ; tự xuất Phiếu báo cáo A4 có biểu đồ, sai số.',
    tone: 'text-blue-500 bg-[#3B82F6]/15'
  }
];

/** Trạng thái máy chủ AI: đang đánh thức (gói miễn phí ngủ khi không dùng) / sẵn sàng / ngoại tuyến */
function ServerPill() {
  const status = useLabStore((s) => s.serverStatus);
  if (status === 'unknown') return null;
  const view =
    status === 'waking'
      ? { Icon: LoaderCircle, cls: 'border-amber-500/50 text-amber-200', spin: true, text: 'Đang kết nối Trợ lý AI… (lần đầu có thể mất khoảng 30 giây, em cứ đăng nhập trước)' }
      : status === 'online'
        ? { Icon: Bot, cls: 'border-emerald-500/50 text-emerald-200', spin: false, text: 'Trợ lý AI sẵn sàng' }
        : { Icon: CloudOff, cls: 'border-slate-600 text-slate-300', spin: false, text: 'Chưa kết nối máy chủ — Trợ lý dùng gợi ý có sẵn, thí nghiệm vẫn chạy bình thường' };
  const { Icon } = view;
  return (
    <p className={`mb-4 flex items-start gap-1.5 rounded-lg border px-2 py-1.5 text-[11px] ${view.cls}`} role="status" aria-live="polite" data-testid="server-status" data-status={status}>
      <Icon size={14} className={`mt-px shrink-0 ${view.spin ? 'animate-spin' : ''}`} aria-hidden="true" />
      {view.text}
    </p>
  );
}

export function Lobby() {
  const tab = useLabStore((s) => s.lobbyTab);
  const profile = useLabStore((s) => s.profile);
  const light = useIsLight();

  const logout = (): void => {
    if (profile?.role === 'student' && hasUnsavedWork()) {
      st().askConfirm({
        title: 'Đăng xuất?',
        message: 'Bài đang làm dở đã được tự lưu nháp. Đăng xuất sẽ xóa thông tin học sinh trên máy này.',
        confirmLabel: 'Đăng xuất',
        onConfirm: () => st().logout()
      });
    } else st().logout();
  };

  return (
    <div className="lobby-bg relative min-h-screen overflow-x-hidden bg-slate-950">
      {/* Nền tối mờ nhẹ: hai quầng sáng màu nhấn, không dùng WebGL */}
      <div
        className="pointer-events-none absolute -left-32 -top-32 h-96 w-96 rounded-full bg-[#10B981]/20 blur-3xl"
        aria-hidden="true"
      />
      <div
        className="pointer-events-none absolute -bottom-40 right-0 h-[28rem] w-[28rem] rounded-full bg-[#3B82F6]/20 blur-3xl"
        aria-hidden="true"
      />

      <main className="relative mx-auto grid min-h-screen max-w-6xl items-center gap-6 px-4 py-6 sm:px-6 lg:grid-cols-[1.1fr_1fr] lg:gap-12 lg:py-10">
        {/* Cột trái: giới thiệu */}
        <section aria-labelledby="lobby-title">
          <div className="mb-5 flex items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <span
                className="flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-br from-[#10B981] to-[#3B82F6] text-2xl shadow-lg"
                aria-hidden="true"
              >
                <FlaskConical size={24} className="text-white" />
              </span>
              <span className="text-lg font-extrabold tracking-tight">Atomix 3D</span>
            </div>
            <button
              className="btn min-h-[44px] rounded-full px-3"
              onClick={() => st().updateSettings({ theme: light ? 'dark' : 'light' })}
              aria-label={light ? 'Chuyển giao diện tối' : 'Chuyển giao diện sáng'}
              title={light ? 'Giao diện tối' : 'Giao diện sáng'}
            >
              {light ? <Moon size={18} /> : <Sun size={18} />}
              <span className="text-xs">{light ? 'Tối' : 'Sáng'}</span>
            </button>
          </div>
          <h1 id="lobby-title" className="text-2xl font-extrabold leading-tight sm:text-4xl">
            Phòng thí nghiệm ảo{' '}
            <span className="lobby-title-grad bg-gradient-to-r from-[#10B981] to-[#3B82F6] bg-clip-text text-transparent">
              Khoa học Tự nhiên lớp 10
            </span>
          </h1>
          <p className="mt-3 max-w-xl text-sm text-slate-300 sm:text-base">
            Làm thí nghiệm 3D ngay trên trình duyệt, máy yếu và không có mạng vẫn chạy được. Đăng nhập một lần, số liệu
            và phiếu báo cáo luôn mang đúng tên em.
          </p>
          <ul className="mt-5 grid gap-3">
            {HIGHLIGHTS.map(({ Icon, title, text, tone }) => (
              <li key={title} className="panel flex items-start gap-3 p-3">
                <span
                  className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${tone}`}
                  aria-hidden="true"
                >
                  <Icon size={20} />
                </span>
                <span>
                  <b className="block text-sm">{title}</b>
                  <span className="text-xs text-slate-400">{text}</span>
                </span>
              </li>
            ))}
          </ul>
        </section>

        {/* Cột phải: thẻ đăng nhập */}
        <section className="card overflow-hidden rounded-2xl" aria-label="Đăng nhập">
          <div className="h-1.5 bg-gradient-to-r from-[#10B981] to-[#3B82F6]" aria-hidden="true" />
          <div className="p-4 sm:p-6">
            <h2 className="text-lg font-bold">Bước vào Phòng Lab</h2>
            <p className="mb-2 text-xs text-slate-400">Chọn vai trò để bắt đầu.</p>
            <ServerPill />

            {profile && (
              <div className="mb-4 rounded-xl border border-slate-700 p-3">
                <p className="text-xs text-slate-400">Đang đăng nhập</p>
                <p className="truncate font-semibold">{profileBadge(profile)}</p>
                <div className="mt-2 grid grid-cols-2 gap-2">
                  <button
                    className={`${profile.role === 'teacher' ? 'btn-blue' : 'btn-emerald'} min-h-[44px]`}
                    onClick={() => st().closeLobby()}
                  >
                    <DoorOpen size={17} /> Quay lại Lab
                  </button>
                  <button className="btn min-h-[44px] text-red-400" onClick={logout}>
                    <LogOut size={17} /> Đăng xuất
                  </button>
                </div>
                <p className="mt-2 text-xs text-slate-500">Hoặc nhập thông tin khác bên dưới để đổi tài khoản.</p>
              </div>
            )}

            <div className="mb-4 grid grid-cols-2 gap-1.5 rounded-xl border border-slate-700 p-1" role="tablist" aria-label="Vai trò">
              {ROLE_TABS.map(({ key, label, Icon, on }) => (
                <button
                  key={key}
                  role="tab"
                  id={`lobby-tab-${key}`}
                  aria-selected={tab === key}
                  aria-controls={`lobby-panel-${key}`}
                  className={`flex min-h-[44px] items-center justify-center gap-2 rounded-lg border text-sm font-semibold transition ${tab === key ? on : 'border-transparent text-slate-400 hover:bg-slate-800'}`}
                  onClick={() => useLabStore.setState({ lobbyTab: key })}
                >
                  <Icon size={17} /> {label}
                </button>
              ))}
            </div>
            <div role="tabpanel" id={`lobby-panel-${tab}`} aria-labelledby={`lobby-tab-${tab}`}>
              {tab === 'student' ? <StudentForm key="s" /> : <TeacherForm key="t" />}
            </div>
          </div>
        </section>
      </main>
    </div>
  );
}
