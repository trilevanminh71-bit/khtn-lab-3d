/**
 * components/StarRating.tsx — Hàng 5 sao của phiếu khảo sát (một nhóm nút chọn một).
 * Đầu vào: câu hỏi, số sao đang chọn (0 = chưa chấm), khóa sau khi nộp. Đầu ra: onChange(số sao).
 * Bàn phím: Tab vào nhóm một lần; phím mũi tên / Home / End đổi số sao (đúng cách dùng của nhóm nút radio).
 */
import { useRef, type KeyboardEvent } from 'react';
import { Star } from 'lucide-react';

const STARS = [1, 2, 3, 4, 5];

/** Số sao mới khi bấm một phím; null = phím không liên quan. Chưa chấm (0) → phím mũi tên bắt đầu từ 1 sao hoặc 5 sao */
export function starFromKey(key: string, value: number): number | null {
  switch (key) {
    case 'ArrowRight':
    case 'ArrowDown':
      return value >= 5 ? 1 : value + 1;
    case 'ArrowLeft':
    case 'ArrowUp':
      return value <= 1 ? 5 : value - 1;
    case 'Home':
      return 1;
    case 'End':
      return 5;
    default:
      return null;
  }
}

export function StarRating({ label, value, disabled, onChange }: { label: string; value: number; disabled: boolean; onChange: (v: number) => void }) {
  const group = useRef<HTMLDivElement>(null);
  const onKeyDown = (e: KeyboardEvent): void => {
    const next = disabled ? null : starFromKey(e.key, value);
    if (next === null) return;
    e.preventDefault();
    onChange(next);
    group.current?.querySelectorAll('button')[next - 1]?.focus();
  };
  return (
    <div ref={group} className="flex" role="radiogroup" aria-label={label} aria-disabled={disabled} onKeyDown={onKeyDown}>
      {STARS.map((v) => (
        <button key={v} type="button" role="radio" aria-checked={value === v} aria-label={`${v} sao`} disabled={disabled} tabIndex={v === (value || 1) ? 0 : -1} onClick={() => onChange(v)} className="rounded p-1.5">
          <Star size={20} className={v <= value ? 'fill-amber-400 text-amber-500' : 'text-slate-400'} aria-hidden="true" />
        </button>
      ))}
    </div>
  );
}
