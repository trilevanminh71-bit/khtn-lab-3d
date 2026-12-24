/**
 * components/Lobby.tsx — Tầng 1: Sảnh đăng nhập ngoài Phòng Lab (toàn màn hình, KHÔNG tải cảnh 3D → vào trang rất nhanh).
 *  - Cột trái: giới thiệu Atomix 3D bằng vài dòng ngắn, nút Sáng/Tối.
 *    Màn hình nhỏ (dưới lg): thẻ đăng nhập lên ngay dưới tiêu đề (nút "Vào phòng thí nghiệm" không bị đẩy khỏi màn hình),
 *    phần giới thiệu dài gom vào mục gập "Tìm hiểu thêm" phía dưới.
 *  - Cột phải: thẻ đăng nhập 2 tab Học sinh / Giáo viên (components/LoginForms.tsx), cùng một địa chỉ trang chính.
 *    Học sinh → Phòng Lab (Làm bài tập + Thí nghiệm tự do). Giáo viên (đúng PIN) → Khu vực giáo viên riêng
 *    (TeacherApp: chỉ có Cổng giáo viên, không có Phòng Lab). Trong Phòng Lab học sinh không có lối vào Cổng giáo viên.
 *  - Đã có phiên (bấm "Ra sảnh" từ trong Lab): hiện thẻ "Quay lại Phòng Lab" và "Đăng xuất".
 */
import { Bot, ChevronDown, CloudOff, DoorOpen, LoaderCircle, FlaskConical, GraduationCap, LogOut, Moon, Sun, UserRound } from 'lucide-react';
import { hasUnsavedWork, useLabStore } from '../store/useLabStore';
import { useIsLight } from '../utils/theme';
import { LangToggle } from '../i18n/LangToggle';
import { profileBadge } from '../utils/userProfile';
import { LabIllustration } from './LabIllustration';
import { StudentForm, TeacherForm } from './LoginForms';
import { RecentAccounts } from './RecentAccounts';
const st = useLabStore.getState;

const ROLE_TABS = [
  { key: 'student' as const, label: 'Học sinh', Icon: UserRound, on: 'border-[#10B981] bg-[#10B981]/15 text-emerald-500' },
  { key: 'teacher' as const, label: 'Giáo viên', Icon: GraduationCap, on: 'border-[#3B82F6] bg-[#3B82F6]/15 text-blue-500' }
];

/** Vài dòng giới thiệu viết như lời người thật, không dựng thành thẻ tính năng */
const FACTS = [
  '24 bài thực hành Vật lí, Hóa học, Sinh học 10 theo sách Kết nối tri thức.',
  'Bài có hóa chất phải đeo kính, găng tay và đọc nhãn chai trước khi làm.',
  'Làm xong in được phiếu báo cáo A4 có bảng số liệu, đồ thị và sai số.',
  'Bí chỗ nào thì hỏi trợ lý — trợ lý chỉ gợi ý bằng câu hỏi, không làm hộ.'
];

const INTRO = 'Làm thí nghiệm ngay trên trình duyệt, máy yếu hay mất mạng vẫn chạy. Số liệu và phiếu báo cáo lưu theo tên từng em.';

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
        message: 'Bài đang làm dở đã được tự lưu nháp. Tên em vẫn nằm ở mục “Vào lại nhanh” ngoài sảnh; bấm × ở đó nếu dùng máy chung.',
        confirmLabel: 'Đăng xuất',
        onConfirm: () => st().logout()
      });
    } else st().logout();
  };

  return (
    <div className="lobby-bg relative min-h-screen-dvh overflow-x-hidden bg-slate-950">
      <main className="safe-top safe-bottom relative mx-auto grid min-h-screen-dvh w-full max-w-[1600px] items-center gap-4 px-4 py-4 lg:grid-cols-2 lg:gap-6 lg:px-6">
        {/* Cột trái: giới thiệu */}
        <section aria-labelledby="lobby-title" className="flex flex-col justify-center lg:px-6">
          <div className="mb-3 flex items-center justify-between gap-3 lg:mb-5">
            <div className="flex items-center gap-3">
              <span
                className="flex h-10 w-10 items-center justify-center rounded-lg bg-emerald-600"
                aria-hidden="true"
              >
                <FlaskConical size={22} className="text-white" />
              </span>
              <span className="text-lg font-bold">Atomix 3D</span>
            </div>
            <div className="flex items-center gap-2">
            <LangToggle className="rounded-full" />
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
          </div>
          <h1 id="lobby-title" className="text-xl font-bold leading-snug sm:text-3xl xl:text-5xl xl:leading-tight">
            Phòng thí nghiệm ảo
            <br />
            Khoa học Tự nhiên lớp 10
          </h1>
          {/* Màn hình lớn: giới thiệu đầy đủ ở cột trái (màn hình nhỏ xem trong "Tìm hiểu thêm" dưới thẻ đăng nhập) */}
          <div className="hidden lg:block">
            <p className="mt-3 max-w-2xl text-sm text-slate-300 sm:text-base xl:text-lg">{INTRO}</p>
            <ul className="mt-5 max-w-2xl list-disc space-y-1.5 pl-5 text-sm text-slate-400 marker:text-slate-600 xl:text-base">
              {FACTS.map((fact) => (
                <li key={fact}>{fact}</li>
              ))}
            </ul>
            <LabIllustration className="mt-8 w-full max-w-xl" />
          </div>
        </section>

        {/* Cột phải: thẻ đăng nhập */}
        <section className="card overflow-hidden" aria-label="Đăng nhập">
          <div className="p-4 sm:p-6">
            <h2 className="mb-3 text-lg font-bold">Đăng nhập</h2>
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
              {tab === 'student' ? (
                <>
                  <RecentAccounts />
                  <StudentForm key="s" />
                </>
              ) : (
                <TeacherForm key="t" />
              )}
            </div>
          </div>
        </section>

        {/* Màn hình nhỏ: giới thiệu gập lại, đặt SAU thẻ đăng nhập */}
        <details className="group rounded-xl border border-slate-700 px-4 py-2 lg:hidden">
          <summary className="flex min-h-[44px] cursor-pointer list-none items-center justify-between gap-2 text-sm font-semibold [&::-webkit-details-marker]:hidden">
            Tìm hiểu thêm về phòng thí nghiệm
            <ChevronDown size={16} className="shrink-0 transition-transform group-open:rotate-180" aria-hidden="true" />
          </summary>
          <p className="mt-1 text-sm text-slate-300">{INTRO}</p>
          <ul className="mt-3 list-disc space-y-1.5 pb-2 pl-5 text-sm text-slate-400 marker:text-slate-600">
            {FACTS.map((fact) => (
              <li key={fact}>{fact}</li>
            ))}
          </ul>
        </details>
      </main>
    </div>
  );
}
