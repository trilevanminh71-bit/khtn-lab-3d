/**
 * components/SimControls.tsx — Điều khiển mô phỏng dưới cảnh 3D.
 * Luôn hiện: Tạm dừng/Tiếp tục, Xem lại, Đặt lại, Về góc nhìn ban đầu. Mục "Thêm": Từng bước và góc nhìn chuẩn (toàn cảnh, chính diện, từ trên, bên cạnh, theo bước).
 * Nút "Kính VR": hiện trên thanh (điện thoại: trong mục "⋯") khi trình duyệt có kính WebXR (immersive-vr); máy không hỗ trợ → chỉ hiện (khóa, kèm ghi chú) trong mục "⋯".
 */
import { useRef, useState } from 'react';
import { Focus, Glasses, Lock, LockOpen, MoreHorizontal, Pause, Play, Repeat, RotateCcw, StepForward } from 'lucide-react';
import { useLabStore, type CameraViewKind } from '../store/useLabStore';
import { XR_UNSUPPORTED_NOTE, requestEnterVR, useXrStore } from '../core/xr/xrSupport';
import type { QualitySetting } from '../core/deviceTier';

// Chuyển nhanh chế độ đồ họa (cùng giá trị với Cài đặt → Đồ họa)
const GRAPHICS_OPTIONS: Array<[QualitySetting, string]> = [
  ['auto', 'Tự động'],
  ['low', 'Nhẹ (máy yếu)'],
  ['high', 'Chân thực (đồ họa cao)']
];

const VIEWS: Array<[CameraViewKind, string]> = [
  ['overview', 'Toàn cảnh'],
  ['front', 'Chính diện'],
  ['top', 'Từ trên'],
  ['side', 'Bên cạnh']
];
const BTN = 'btn min-h-[44px] min-w-[44px] shrink-0 px-2 py-1 text-xs sm:px-2.5 lg:min-h-[40px] lg:min-w-[40px]';

export function SimControls() {
  const paused = useLabStore((s) => s.simPaused);
  const hasRun = useLabStore((s) => s.lastMeasureVisual !== null && !s.sandboxOn);
  const sandboxOn = useLabStore((s) => s.sandboxOn);
  const plugin = useLabStore((s) => s.plugin);
  const completed = useLabStore((s) => s.completedSteps);
  const [more, setMore] = useState(false);
  // Chỗ còn trống phía trên thanh điều khiển: bảng "Thêm" cao hơn thì cuộn bên trong, không trôi ra ngoài màn hình
  const barRef = useRef<HTMLDivElement>(null);
  const [room, setRoom] = useState(0);
  const toggleMore = (): void => {
    setRoom(Math.max(160, (barRef.current?.getBoundingClientRect().top ?? 0) - 14));
    setMore(!more);
  };
  const graphics = useLabStore((s) => (s.settings.graphicsQuality === 'medium' ? 'auto' : s.settings.graphicsQuality ?? 'auto'));
  const showTrail = useLabStore((s) => s.settings.showTrail !== false);
  const showNotes = useLabStore((s) => s.settings.showEquipNoteOnTouch !== false);
  const view = useLabStore((s) => s.cameraView);
  const locked = useLabStore((s) => s.cameraLocked);
  const st = useLabStore.getState;
  const xrSupport = useXrStore((s) => s.support);
  const xrError = useXrStore((s) => s.error);
  const enterVr = (): void => {
    void requestEnterVR().then(() => {
      const err = useXrStore.getState().error;
      if (err) st().toast('warning', err);
    });
  };
  const current = plugin.steps.findIndex((s) => !completed.includes(s.id));
  const steps = plugin.steps.map((s, i) => ({ s, i })).filter((x) => x.s.trigger);
  // Giá trị đang chọn của ô góc nhìn (khớp với góc nhìn thật của camera)
  const stepIdx = view.kind === 'step' ? plugin.steps.findIndex((s) => s.trigger === view.tag) : -1;
  const viewValue = view.kind === 'step' ? (stepIdx >= 0 ? `step:${stepIdx}` : 'overview') : view.kind;
  const viewText = view.kind === 'step' && stepIdx >= 0 ? `Thao tác ${stepIdx + 1}` : VIEWS.find(([k]) => k === view.kind)?.[1] ?? 'Toàn cảnh';
  // Điện thoại: thanh không đủ chỗ cho chữ → còn biểu tượng (tên nút vẫn ở aria-label / title)
  const text = 'hidden sm:inline';
  const run = (): void => {
    const r = st().simRun();
    if (!r.ok) st().toast('info', r.message);
  };
  return (
    <div className="no-print absolute bottom-[max(0.5rem,env(safe-area-inset-bottom))] left-[max(0.5rem,env(safe-area-inset-left))] z-10 flex max-w-[calc(100%-4.75rem)] flex-col items-start gap-1.5" data-tour="sim">
      {more && (
        <div className="panel space-y-1.5 overflow-y-auto p-2" style={{ maxHeight: room }}>
          <label className="flex min-h-[36px] cursor-pointer items-center gap-2 px-1 text-xs text-slate-200">
            <input type="checkbox" className="h-4 w-4" checked={showTrail} onChange={(e) => st().updateSettings({ showTrail: e.target.checked })} />
            Hiện vệt chuyển động
          </label>
          <label className="flex min-h-[36px] cursor-pointer items-center gap-2 px-1 text-xs text-slate-200">
            <input type="checkbox" className="h-4 w-4" checked={showNotes} onChange={(e) => st().updateSettings({ showEquipNoteOnTouch: e.target.checked })} />
            Hiện chú thích khi chạm dụng cụ
          </label>
          <button className={`${BTN} w-full`} onClick={() => st().simStep()}>
            <StepForward size={14} /> Từng bước
          </button>
          <label className="block text-xs text-slate-300">
            Đồ họa
            <select className="input mt-0.5 py-1.5 text-xs" value={graphics} onChange={(e) => st().updateSettings({ graphicsQuality: e.target.value as QualitySetting })} aria-label="Chế độ đồ họa">
              {GRAPHICS_OPTIONS.map(([k, label]) => (
                <option key={k} value={k}>
                  {label}
                </option>
              ))}
            </select>
          </label>
          {/* Điện thoại hỗ trợ VR: nút nằm ở đây, thanh dưới không đủ chỗ */}
          {xrSupport === 'supported' && (
            <button className={`${BTN} w-full border-lab-400 sm:hidden`} onClick={enterVr}>
              <Glasses size={14} /> Kính VR
            </button>
          )}
          {xrSupport !== 'supported' && (
            <div className="space-y-0.5" data-testid="vr-unsupported">
              <button className={`${BTN} w-full`} disabled aria-describedby="vr-note" title={XR_UNSUPPORTED_NOTE}>
                <Glasses size={14} /> Kính VR
              </button>
              <p id="vr-note" className="max-w-[15rem] px-1 text-[11px] leading-snug text-slate-400">
                {xrSupport === 'checking' ? 'Đang kiểm tra kính VR…' : XR_UNSUPPORTED_NOTE}.
              </p>
            </div>
          )}
          <label className="block text-xs text-slate-300">
            Góc nhìn đang xem: <b className="text-slate-100">{viewText}</b>
            <select
              className="input mt-0.5 py-1.5 text-xs"
              value={viewValue}
              onChange={(e) => {
                const v = e.target.value;
                if (v.startsWith('step:')) st().setCameraView('step', plugin.steps[Number(v.slice(5))]?.trigger ?? null);
                else if (v) st().setCameraView(v as CameraViewKind);
              }}
              aria-label="Góc nhìn chuẩn"
            >
              {VIEWS.map(([k, label]) => (
                <option key={k} value={k}>
                  {label}
                </option>
              ))}
              {steps.map(({ s, i }) => (
                <option key={s.id} value={`step:${i}`}>
                  {i === current ? '▶ ' : ''}Thao tác {i + 1}: {s.title}
                </option>
              ))}
            </select>
          </label>
        </div>
      )}
      <div ref={barRef} className="panel flex max-w-full flex-wrap items-center gap-0.5 p-1 sm:gap-1" role="toolbar" aria-label="Điều khiển mô phỏng">
        {paused ? (
          <button className={`${BTN} border-lab-400`} onClick={run} aria-label="Tiếp tục" title="Cho hoạt cảnh chạy tiếp">
            <Play size={14} /> <span className={text}>Tiếp tục</span>
          </button>
        ) : (
          <button className={BTN} onClick={() => st().simPause()} disabled={!hasRun && !sandboxOn} aria-label="Tạm dừng" title={hasRun ? 'Dừng hình để quan sát kĩ' : 'Đo một lần rồi mới tạm dừng được'}>
            <Pause size={14} /> <span className={text}>Tạm dừng</span>
          </button>
        )}
        {hasRun && (
          <button
            className={BTN}
            onClick={() => {
              // Đang tạm dừng: bỏ dừng rồi phát lại từ đầu
              if (paused) st().simRun();
              run();
            }}
            aria-label="Xem lại"
            title="Xem lại lần đo vừa rồi từ đầu"
          >
            <Repeat size={14} /> <span className={text}>Xem lại</span>
          </button>
        )}
        <button className={BTN} onClick={() => st().simReset()} aria-label="Đặt lại" title="Đưa dụng cụ và đồng hồ về ban đầu, số liệu đã ghi vẫn giữ">
          <RotateCcw size={14} /> <span className={text}>Đặt lại</span>
        </button>
        <button className={BTN} onClick={() => st().resetCamera()} aria-label="Về góc nhìn ban đầu (toàn cảnh)" title="Về góc nhìn ban đầu: đưa camera về toàn cảnh bàn thí nghiệm">
          <Focus size={15} />
        </button>
        <button
          className={`${BTN} ${locked ? 'border-amber-400 text-amber-300' : ''}`}
          onClick={() => st().setCameraLocked(!locked)}
          aria-pressed={locked}
          aria-label={locked ? 'Mở khóa góc nhìn 3D' : 'Khóa góc nhìn 3D'}
          title={locked ? 'Đang khóa góc nhìn — bấm để xoay/phóng to lại được' : 'Khóa góc nhìn: kéo thanh trượt hay chạm dụng cụ không làm xoay camera'}
        >
          {locked ? <Lock size={15} /> : <LockOpen size={15} />}
        </button>
        {xrSupport === 'supported' && (
          <button className={`${BTN} hidden border-lab-400 sm:inline-flex`} onClick={enterVr} title={xrError ?? 'Vào phòng thí nghiệm bằng kính VR (Meta Quest, Pico…): đứng trước bàn, dùng tay cầm để thao tác'}>
            <Glasses size={15} /> Kính VR
          </button>
        )}
        <button className={`${BTN} ${more ? 'border-lab-400' : ''}`} title={`Từng bước, chọn góc nhìn (đang xem: ${viewText})`} onClick={toggleMore} aria-expanded={more} aria-label="Thêm điều khiển">
          <MoreHorizontal size={16} />
        </button>
      </div>
    </div>
  );
}
