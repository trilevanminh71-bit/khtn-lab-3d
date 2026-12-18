/**
 * components/SandboxTouchBar.tsx — Thanh nút cảm ứng trên màn hình (Nâng / Hạ / Xoay / Chi tiết / Xóa)
 * thay thế thao tác "Shift + kéo" trên điện thoại / máy tính bảng cảm ứng khi đang chọn một dụng cụ trên bàn.
 */
import { ArrowDown, ArrowUp, RotateCw, SlidersHorizontal, Trash2 } from 'lucide-react';
import { equipmentById } from '../data/equipmentCatalog';
import { useLabStore } from '../store/useLabStore';
import { useIsSmallViewport, useIsTouchOrMobile } from '../utils/mobile';

const st = useLabStore.getState;

export function SandboxTouchBar() {
  const sandboxOn = useLabStore((s) => s.sandboxOn);
  const slot = useLabStore((s) => s.sandboxSel);
  const items = useLabStore((s) => s.sandboxItems);
  const world = useLabStore((s) => s.sandboxWorld);
  const isTouchOrMobile = useIsTouchOrMobile();
  const isSmall = useIsSmallViewport();

  if (!sandboxOn || slot === null || !isTouchOrMobile) return null;
  const id = items[slot];
  const pos = world.pos[slot];
  if (!id || !pos) return null;

  const def = equipmentById(id);
  const linked = (world.links[slot] ?? -1) >= 0;
  const canUp = !linked && pos[1] < 1;
  const canDown = !linked && pos[1] > 0;
  const btnCls = 'btn min-h-[44px] min-w-[44px] shrink-0 px-2 text-xs';

  return (
    <div
      className="no-print absolute left-1/2 top-2 z-20 flex max-w-[calc(100%-1rem)] -translate-x-1/2 items-center gap-1 rounded-xl border border-slate-700 bg-slate-900/95 p-1 shadow-xl backdrop-blur"
      role="toolbar"
      aria-label="Điều khiển nhanh dụng cụ đang chọn"
    >
      <span className="hidden max-w-[110px] truncate px-1.5 text-xs font-semibold text-sky-200 sm:inline">
        {slot + 1}. {def?.name ?? id}
      </span>
      <button
        type="button"
        className={btnCls}
        disabled={!canUp}
        onClick={() => st().sandboxPlace(slot, pos[0], Math.min(1, Number((pos[1] + 0.08).toFixed(2))), pos[2])}
        aria-label="Nâng dụng cụ lên"
        title={linked ? 'Đang lắp vào dụng cụ khác' : 'Nâng lên'}
      >
        <ArrowUp size={16} aria-hidden="true" /> <span className="hidden xs:inline sm:inline">Nâng</span>
      </button>
      <button
        type="button"
        className={btnCls}
        disabled={!canDown}
        onClick={() => st().sandboxPlace(slot, pos[0], Math.max(0, Number((pos[1] - 0.08).toFixed(2))), pos[2])}
        aria-label="Hạ dụng cụ xuống"
        title={linked ? 'Đang lắp vào dụng cụ khác' : 'Hạ xuống'}
      >
        <ArrowDown size={16} aria-hidden="true" /> <span className="hidden xs:inline sm:inline">Hạ</span>
      </button>
      <button
        type="button"
        className={btnCls}
        onClick={() => st().sandboxRotate(slot, Math.PI / 4)}
        aria-label="Xoay dụng cụ 45 độ"
        title="Xoay 45°"
      >
        <RotateCw size={16} aria-hidden="true" /> <span className="hidden xs:inline sm:inline">Xoay</span>
      </button>
      {isSmall && (
        <button
          type="button"
          className={btnCls}
          onClick={() => st().setSandboxSheetOpen(true)}
          aria-label="Mở điều khiển chi tiết"
          title="Mở bảng điều khiển chi tiết"
        >
          <SlidersHorizontal size={16} aria-hidden="true" />
        </button>
      )}
      <button
        type="button"
        className="btn min-h-[44px] min-w-[44px] shrink-0 border-red-500/70 px-2 text-xs text-red-300 hover:bg-red-900/50"
        onClick={() => st().removeSandboxItem(slot)}
        aria-label="Xóa dụng cụ khỏi bàn"
        title="Cất / Xóa khỏi bàn"
      >
        <Trash2 size={16} aria-hidden="true" /> <span className="hidden sm:inline">Xóa</span>
      </button>
    </div>
  );
}
