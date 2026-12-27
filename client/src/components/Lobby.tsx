/**
 * components/Lobby.tsx — Tầng 1: Sảnh đăng nhập ngoài Phòng Lab (toàn màn hình, KHÔNG tải cảnh 3D → vào trang rất nhanh).
 *  - Cột trái: giới thiệu Atomix 3D bằng vài dòng ngắn, nút Sáng/Tối.
 *    Màn hình nhỏ (dưới lg): thẻ đăng nhập lên ngay dưới tiêu đề (nút "Vào phòng thí nghiệm" không bị đẩy khỏi màn hình),
 *    phần giới thiệu dài gom vào mục gập "Tìm hiểu thêm" phía dưới.
 *  - Cột phải: thẻ đăng nhập 2 tab Học sinh / Giáo viên (components/LoginForms.tsx), cùng một địa chỉ trang chính.
 *    Học sinh → Phòng Lab (Làm bài tập + Thí nghiệm tự do). Giáo viên (đúng PIN) → Khu vực giáo viên riêng
 *    (TeacherApp: chỉ có Cổng giáo viên, không có Phòng Lab). Trong Phòng Lab học sinh không có lối vào Cổng giáo viên.
 *  - Đã có phiên (bấm "Ra sảnh" từ trong Lab): hiện thẻ "Quay lại Phòng Lab" và "Đăng xuất".
 *  - "Xem thử một thí nghiệm" (cho khách, ban giám khảo): không cần nhập tên/lớp, mở bài DEMO_PLUGIN_ID bằng phiên
 *    DEMO_SESSION (tên "Khách dùng thử", lớp/mã DEMO): dữ liệu và bài nộp tách riêng, không lẫn với học sinh thật;
 *    không ghi vào localStorage hồ sơ hay danh sách "Vào lại nhanh" nên tải lại trang là về Sảnh.
 */
import { Bot, ChevronDown, CloudOff, DoorOpen, LoaderCircle, FlaskConical, GraduationCap, LogOut, Moon, Play, Sun, UserRound } from 'lucide-react';
import { hasUnsavedWork, useLabStore } from '../store/useLabStore';
import { useIsLight } from '../utils/theme';
import { LangToggle } from '../i18n/LangToggle';
import { profileBadge } from '../utils/userProfile';
import { StudentForm, TeacherForm } from './LoginForms';
import { RecentAccounts } from './RecentAccounts';
import { nameMark, nameText } from '../i18n/userText';
const st = useLabStore.getState;

/** Bài mở khi bấm "Xem thử": mô hình tế bào vi khuẩn 3D — đẹp ngay khi mở, không có hóa chất nên không phải đeo bảo hộ */
const DEMO_PLUGIN_ID = 'sh10-te-bao-nhan-so';
const DEMO_SESSION = { studentName: 'Khách dùng thử', studentCode: 'DEMO', classCode: 'DEMO', seed: 2026 };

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

/** Trạng thái máy chủ AI: dòng chú thích nhỏ cuối thẻ đăng nhập (đang đánh thức / sẵn sàng / ngoại tuyến) */
function ServerStatusNote() {
  const status = useLabStore((s) => s.serverStatus);
  if (status === 'unknown') return null;
  const view =
    status === 'waking'
      ? { Icon: LoaderCircle, spin: true, text: 'Đang kết nối Trợ lý AI, em cứ đăng nhập trước' }
      : status === 'online'
        ? { Icon: Bot, spin: false, text: 'Trợ lý AI sẵn sàng' }
        : { Icon: CloudOff, spin: false, text: 'Ngoại tuyến: thí nghiệm vẫn chạy bình thường' };
  const { Icon } = view;
  return (
    <p className="mt-3 flex items-center justify-center gap-1.5 text-center text-[11px] text-slate-500" role="status" aria-live="polite" data-testid="server-status" data-status={status}>
      <Icon size={12} className={`shrink-0 ${view.spin ? 'animate-spin motion-reduce:animate-none' : ''}`} aria-hidden="true" />
      {view.text}
    </p>
  );
}

/** Chuyển động nhẹ của hình minh họa; tắt khi máy bật "giảm chuyển động" */
const HERO_CSS = `
.hero-orbit{stroke-dasharray:14 86;animation:hero-orbit 6s linear infinite}
.hero-bubble{animation:hero-rise 3.2s ease-in infinite}
.hero-ball{animation:hero-roll 3.6s cubic-bezier(.55,0,1,1) infinite}
.hero-pulse{animation:hero-pulse 2.4s ease-in-out infinite}
@keyframes hero-orbit{to{stroke-dashoffset:-100}}
@keyframes hero-rise{0%{transform:translateY(0);opacity:0}20%{opacity:1}100%{transform:translateY(-52px);opacity:0}}
@keyframes hero-roll{0%{transform:translate(0,0)}80%,100%{transform:translate(104px,32px)}}
@keyframes hero-pulse{50%{opacity:.45}}
@media (prefers-reduced-motion:reduce){.hero-orbit,.hero-bubble,.hero-ball,.hero-pulse{animation:none}}
`;

/**
 * Hình minh họa ba môn ở sảnh (chỉ SVG + CSS, không tải cảnh 3D): máng nghiêng có bi lăn (Vật lí),
 * bình nón sủi bọt và nguyên tử (Hóa học), chuỗi xoắn kép DNA (Sinh học). Màu đọc được trên cả nền sáng và tối.
 */
function LobbyHero({ className = '' }: { className?: string }) {
  return (
    <svg viewBox="0 0 560 210" role="img" aria-label="Hình minh họa: bi lăn trên máng nghiêng, bình nón sủi bọt, nguyên tử và chuỗi DNA" className={`h-auto ${className}`} fill="none" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
      <style>{HERO_CSS}</style>
      <defs>
        <radialGradient id="hero-core" cx="35%" cy="35%" r="70%">
          <stop offset="0" stopColor="#a7f3d0" />
          <stop offset="1" stopColor="#059669" />
        </radialGradient>
        <linearGradient id="hero-liquid" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#e879f9" />
          <stop offset="1" stopColor="#7c3aed" />
        </linearGradient>
      </defs>
      {[
        { x: 4, color: '#3b82f6' },
        { x: 192, color: '#a855f7' },
        { x: 380, color: '#10b981' }
      ].map((t) => (
        <rect key={t.x} x={t.x} y={4} width={176} height={202} rx={18} fill={t.color} fillOpacity={0.09} stroke={t.color} strokeOpacity={0.35} strokeWidth={1.2} />
      ))}

      {/* Vật lí: máng nghiêng, bi, cổng quang điện */}
      <path d="M22 118 L158 160 V166 H22 Z" fill="#3b82f6" fillOpacity={0.2} stroke="#3b82f6" />
      <path d="M118 148 V104 H142 V156" stroke="#64748b" strokeWidth={4} />
      <circle className="hero-pulse" cx={130} cy={112} r={3.5} fill="#f43f5e" />
      <circle className="hero-ball" cx={36} cy={112} r={10} fill="#f59e0b" />
      <path d="M22 178 H158" stroke="#64748b" strokeOpacity={0.5} />

      {/* Hóa học: bình nón sủi bọt */}
      <path d="M254 130 L232 172 Q228 182 240 182 H320 Q332 182 328 172 L306 130 Q293 124 280 130 T254 130 Z" fill="url(#hero-liquid)" />
      <path d="M265 72 V110 L230 174 Q226 184 238 184 H322 Q334 184 330 174 L295 110 V72 M258 72 H302" stroke="#94a3b8" strokeWidth={2.5} />
      {[
        { x: 270, r: 5, d: '0s' },
        { x: 290, r: 3.5, d: '1.1s' },
        { x: 278, r: 4, d: '2.1s' }
      ].map((b) => (
        <circle key={b.d} className="hero-bubble" style={{ animationDelay: b.d }} cx={b.x} cy={112} r={b.r} stroke="#c084fc" />
      ))}

      {/* Nguyên tử trên nền ô Sinh học và Hóa học */}
      <g transform="translate(324 48) scale(.62)">
        {[0, 60, 120].map((angle, i) => (
          <g key={angle} transform={`rotate(${angle})`}>
            <ellipse rx={46} ry={17} stroke="#a855f7" strokeOpacity={0.45} />
            <ellipse className="hero-orbit" style={{ animationDelay: `-${i * 2}s` }} rx={46} ry={17} pathLength={100} stroke="#d946ef" strokeWidth={5} />
          </g>
        ))}
        <circle r={10} fill="url(#hero-core)" />
      </g>

      {/* Sinh học: chuỗi xoắn kép DNA */}
      <g transform="translate(468 28)">
        {Array.from({ length: 11 }, (_, i) => {
          const dx = 34 * Math.sin(i * 0.62);
          const y = i * 15;
          return (
            <g key={i}>
              <path d={`M${-dx} ${y} H${dx}`} stroke={i % 2 ? '#f59e0b' : '#38bdf8'} strokeOpacity={0.8} strokeWidth={3} />
              <circle cx={-dx} cy={y} r={5.5} fill="#10b981" />
              <circle cx={dx} cy={y} r={5.5} fill="#0d9488" />
            </g>
          );
        })}
      </g>
    </svg>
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

  /** Xem thử không đăng nhập: bỏ phiên đang có (nháp đã tự lưu) để không ghi bài vào tên học sinh nào */
  const openDemo = (): void => {
    const run = (): void => {
      if (st().session || st().profile) st().logout();
      st().setSession(DEMO_SESSION);
      try {
        localStorage.removeItem('khtn-lab-session'); // setSession tự lưu; phiên xem thử chỉ sống đến khi tải lại trang
      } catch {
        /* bộ nhớ trình duyệt bị chặn — không có gì để xóa */
      }
      useLabStore.setState({ profile: { role: 'student', name: DEMO_SESSION.studentName, classCode: DEMO_SESSION.classCode, studentCode: DEMO_SESSION.studentCode, autoCode: false, savedAt: Date.now() } });
      st().loadPlugin(DEMO_PLUGIN_ID);
      st().submitQuiz('pre'); // chưa chọn đáp án = bỏ qua, vào thẳng mô hình 3D, không chặn bằng bài kiểm tra đầu giờ
      st().setModeChooser(false);
      st().closeLobby();
      st().toast('info', 'Đang xem thử với tư cách Khách dùng thử (lớp DEMO): kết quả không tính cho học sinh nào.');
    };
    if (profile?.role === 'student' && profile.classCode !== DEMO_SESSION.classCode && hasUnsavedWork()) {
      st().askConfirm({
        title: 'Xem thử với tư cách Khách?',
        message: 'Em sẽ được đăng xuất trước. Bài đang làm dở đã được tự lưu nháp.',
        confirmLabel: 'Xem thử',
        onConfirm: run
      });
    } else run();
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
          <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 lg:mt-5">
            <button type="button" className="btn-blue min-h-[48px] w-full px-5 text-base sm:w-auto" onClick={openDemo} data-testid="demo-experiment">
              <Play size={18} aria-hidden="true" /> Xem thử một thí nghiệm
            </button>
            <p className="text-xs text-slate-400">Không cần nhập tên hay lớp.</p>
          </div>
          {/* Màn hình lớn: giới thiệu đầy đủ ở cột trái (màn hình nhỏ xem trong "Tìm hiểu thêm" dưới thẻ đăng nhập) */}
          <div className="hidden lg:block">
            <p className="mt-3 max-w-2xl text-sm text-slate-300 sm:text-base xl:text-lg">{INTRO}</p>
            <ul className="mt-5 max-w-2xl list-disc space-y-1.5 pl-5 text-sm text-slate-400 marker:text-slate-600 xl:text-base">
              {FACTS.map((fact) => (
                <li key={fact}>{fact}</li>
              ))}
            </ul>
            <LobbyHero className="mt-6 w-full max-w-xl" />
          </div>
        </section>

        {/* Cột phải: thẻ đăng nhập */}
        <section className="card overflow-hidden" aria-label="Đăng nhập">
          <div className="p-4 sm:p-6">
            <h2 className="mb-3 text-lg font-bold">Đăng nhập</h2>
            {profile && (
              <div className="mb-4 rounded-xl border border-slate-700 p-3">
                <p className="text-xs text-slate-400">Đang đăng nhập</p>
                <p className="truncate font-semibold" {...(profile.role === 'teacher' ? {} : nameMark(profile.name))}>{profileBadge(profile, profile.role === 'teacher' ? nameText : undefined)}</p>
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
            <ServerStatusNote />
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
