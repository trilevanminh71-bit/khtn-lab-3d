/**
 * components/SaveStatusChip.tsx — Chip nhỏ trên thanh trên cùng cho học sinh LUÔN thấy bài đã được lưu:
 *  - "Đã lưu lúc 14:32" (dấu tích) sau mỗi lần lưu nháp IndexedDB thành công (tự lưu 5 giây / ẩn tab / đổi bài).
 *  - "Đang lưu…" thoáng qua khi có nội dung mới đang được ghi (giữ tối thiểu 0,6 giây để mắt kịp thấy).
 *  - "Chưa lưu được — bài vẫn ở trên máy" khi IndexedDB lỗi (trình duyệt chặn bộ nhớ / hết dung lượng).
 * Chỉ hiện khi đang làm bài (đã có bước hoặc lần đo, chưa nộp, không ở Thí nghiệm tự do) và trạng thái lưu đúng lượt bài hiện tại.
 * Màn hình < 640 px: chỉ còn biểu tượng, bỏ viền / nền (chữ đầy đủ nằm trong aria-label / title) để không chật thanh trên điện thoại.
 */
import { useEffect, useState } from 'react';
import { CircleCheck, CloudOff, LoaderCircle } from 'lucide-react';
import { draftStatusKey, useLabStore } from '../store/useLabStore';
import { accountIdOf } from '../utils/accountKey';

/** Thời gian tối thiểu (ms) giữ chữ "Đang lưu…" để không chớp quá nhanh */
const SAVING_MIN_MS = 600;

/** Giờ:phút theo kiểu Việt Nam (14:32) */
function hhmm(at: number): string {
  const d = new Date(at);
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

export function SaveStatusChip() {
  const saveState = useLabStore((s) => s.saveState);
  const lastSavedAt = useLabStore((s) => s.lastSavedAt);
  const saveKey = useLabStore((s) => s.saveKey);
  const currentKey = useLabStore((s) => draftStatusKey({ accountId: accountIdOf(s.session), pluginId: s.plugin.id, startedAt: s.startedAt }));
  const working = useLabStore((s) => s.lessonPicked && !s.sandboxOn && !s.submitted && (s.trials.length > 0 || s.completedSteps.length > 0));
  /** Mốc (ms) tới đó vẫn giữ chữ "Đang lưu…"; 0 = không giữ */
  const [holdUntil, setHoldUntil] = useState(0);

  // Vừa bắt đầu ghi → giữ chữ "Đang lưu…" ít nhất SAVING_MIN_MS rồi mới đổi sang kết quả
  useEffect(() => {
    if (saveState === 'saving') setHoldUntil(Date.now() + SAVING_MIN_MS);
  }, [saveState]);
  useEffect(() => {
    const wait = holdUntil - Date.now();
    if (holdUntil === 0) return;
    const t = setTimeout(() => setHoldUntil(0), Math.max(0, wait));
    return () => {
      clearTimeout(t);
    };
  }, [holdUntil]);

  if (!working || saveKey !== currentKey || saveState === 'idle') return null;

  const showSaving = saveState === 'saving' || (holdUntil > 0 && saveState === 'saved');
  if (showSaving) {
    return (
      <span className="chip shrink-0 border border-slate-700 text-slate-400 max-sm:border-0 max-sm:px-0.5" role="status" aria-label="Đang lưu bài…" title="Đang lưu bài vào máy…">
        <LoaderCircle size={14} className="animate-spin" aria-hidden="true" /> <span className="hidden sm:inline">Đang lưu…</span>
      </span>
    );
  }
  if (saveState === 'error') {
    const text = 'Chưa lưu được — bài vẫn ở trên máy';
    return (
      <span className="chip shrink-0 bg-amber-900/60 text-amber-300 max-sm:px-1" role="status" aria-label={text} title={`${text}. Đừng đóng trang; ứng dụng sẽ tự thử lưu lại sau vài giây.`}>
        <CloudOff size={14} aria-hidden="true" /> <span className="hidden sm:inline">{text}</span>
      </span>
    );
  }
  const text = lastSavedAt ? `Đã lưu lúc ${hhmm(lastSavedAt)}` : 'Đã lưu';
  return (
    <span className="chip shrink-0 border border-slate-700 text-slate-400 max-sm:border-0 max-sm:px-0.5" role="status" aria-label={text} title={`${text} — bài làm dở được tự lưu trên máy này.`}>
      <CircleCheck size={14} className="text-lab-400" aria-hidden="true" /> <span className="hidden sm:inline">{text}</span>
    </span>
  );
}
