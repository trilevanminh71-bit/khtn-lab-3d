/**
 * components/OnboardingTour.tsx — Hướng dẫn lần đầu, TỐI ĐA HAI BƯỚC, chỉ vào đúng chỗ cần bấm (bỏ qua được; xem lại
 * trong Trợ giúp hoặc Cài đặt). Chỉ hiện khi học sinh đã ở trong bài (hoặc bàn Thí nghiệm tự do) và không có hộp nào
 * đang mở — App.tsx quyết định lúc hiện; các bước lấy theo đúng tình huống lúc đó.
 * Bàn phím: mở ra đưa tiêu điểm vào nút "Tiếp", Tab xoay vòng trong thẻ, Esc = "Bỏ qua" (nằm dưới các hộp thoại khác nếu mở cùng lúc).
 */
import { useLayoutEffect, useState, type CSSProperties } from 'react';
import { useLabStore } from '../store/useLabStore';
import { useModalKeyboard } from './ModalShell';

interface Step {
  /** Bộ chọn CSS theo thứ tự ưu tiên: lấy phần tử đầu tiên đang hiện trên màn hình */
  targets: string[];
  title: string;
  text: string;
}

const HUD = 'aside[data-tour="hud"]';

/** Các bước theo tình huống lúc mở, đúng thứ tự em sẽ phải làm: kiểm tra đầu giờ → bảo hộ → các bước trên bảng */
function tourSteps(): Step[] {
  const s = useLabStore.getState();
  if (s.sandboxOn)
    return [
      { targets: ['button[data-tour="hud"]', HUD], title: 'Lấy dụng cụ ở đây', text: 'Mở Tủ dụng cụ rồi bấm vào thứ em cần để đặt nó ra bàn.' },
      { targets: ['[data-tour="canvas"]'], title: 'Làm việc trên bàn', text: 'Kéo để xoay, chụm 2 ngón để phóng to. Chạm dụng cụ để rót, nối, bật.' }
    ];
  const steps: Step[] = [];
  if (!s.preSubmitted && s.plugin.preQuiz.length > 0)
    steps.push({ targets: [`${HUD} [data-guide~="pretest"]`, HUD], title: 'Bắt đầu từ đây', text: 'Làm bài kiểm tra ngắn trước. Sau đó việc cần làm tiếp luôn hiện ở bảng này.' });
  if (s.plugin.ppeRequired.some((k) => !s.ppe[k]))
    steps.push({ targets: ['[data-tour="ppe"]'], title: 'Đeo đồ bảo hộ', text: 'Trước khi thao tác, bấm lần lượt các nút ở thanh này.' });
  if (steps.length < 2)
    steps.push({ targets: [`${HUD} [data-guide~="primary"]`, HUD], title: 'Làm theo bảng này', text: 'Việc cần làm tiếp luôn nằm ở đây. Xong hết thì mở "Kết quả" để nộp bài.' });
  return steps;
}

const CARD_WIDTH = 340;
const CARD_SPACE = 210;

/** Đặt thẻ dưới, trên hoặc bên cạnh vùng được chỉ để không che nó */
function cardStyle(r: DOMRect | null): CSSProperties {
  const width = Math.min(CARD_WIDTH, window.innerWidth - 24);
  if (!r) return { width, left: (window.innerWidth - width) / 2, top: window.innerHeight / 3 };
  // Canh giữa theo vùng được chỉ, không tràn khỏi màn hình
  const centred = Math.max(12, Math.min(window.innerWidth - width - 12, r.left + r.width / 2 - width / 2));
  if (window.innerHeight - r.bottom >= CARD_SPACE) return { width, left: centred, top: r.bottom + 10 };
  if (r.top >= CARD_SPACE) return { width, left: centred, bottom: window.innerHeight - r.top + 10 };
  if (r.left >= width + 20) return { width, left: r.left - width - 10, top: Math.max(12, Math.min(r.top, window.innerHeight - CARD_SPACE)) };
  return { width, left: centred, bottom: 12 };
}

export function OnboardingTour() {
  const [steps] = useState(tourSteps);
  const [i, setI] = useState(0);
  const [rect, setRect] = useState<DOMRect | null>(null);
  const finish = (): void => useLabStore.getState().updateSettings({ showOnboarding: false });
  const cardRef = useModalKeyboard<HTMLDivElement>(finish, -1);
  const step = steps[i];

  useLayoutEffect(() => {
    const update = (): void => {
      const el = step.targets.map((q) => document.querySelector<HTMLElement>(q)).find((x) => x && x.getClientRects().length > 0);
      setRect(el ? el.getBoundingClientRect() : null);
    };
    update();
    // Bảng và cảnh 3D có thể đổi cỡ sau khung hình đầu
    const later = setTimeout(update, 300);
    window.addEventListener('resize', update);
    return () => {
      clearTimeout(later);
      window.removeEventListener('resize', update);
    };
  }, [step]);

  return (
    <div className="fixed inset-0 z-[70]" role="dialog" aria-modal="true" aria-label="Hướng dẫn nhanh">
      <div className={`absolute inset-0 ${rect ? '' : 'bg-black/55'}`} onClick={finish} />
      {rect && (
        <div
          data-testid="tour-target"
          className="pointer-events-none absolute rounded-xl border-2 border-lab-400 shadow-[0_0_0_9999px_rgba(0,0,0,0.55)]"
          style={{ left: rect.left, top: rect.top, width: rect.width, height: Math.min(rect.height, window.innerHeight - rect.top) }}
        />
      )}
      <div ref={cardRef} tabIndex={-1} data-testid="tour-card" className="card absolute p-4 outline-none" style={cardStyle(rect)}>
        <div aria-live="polite">
          <h3 className="mb-1 font-bold text-lab-400">{step.title}</h3>
          <p className="text-sm text-slate-200">{step.text}</p>
        </div>
        <div className="mt-3 flex items-center gap-2">
          <span className="text-xs text-slate-400">
            {i + 1}/{steps.length}
          </span>
          <button className="btn-ghost ml-auto min-h-[44px]" onClick={finish}>
            Bỏ qua
          </button>
          {i > 0 && (
            <button className="btn min-h-[44px]" onClick={() => setI(i - 1)}>
              Trước
            </button>
          )}
          <button className="btn-primary min-h-[44px]" data-autofocus onClick={() => (i < steps.length - 1 ? setI(i + 1) : finish())}>
            {i < steps.length - 1 ? 'Tiếp' : 'Bắt đầu'}
          </button>
        </div>
      </div>
    </div>
  );
}
