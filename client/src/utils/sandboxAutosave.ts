/**
 * utils/sandboxAutosave.ts — TỰ LƯU bàn "Thí nghiệm tự do" để tải lại trang không mất.
 * Đầu vào : mã tài khoản, danh sách dụng cụ trên bàn và trạng thái mô phỏng (vị trí, lắp ghép, chất trong cốc…).
 * Đầu ra  : localStorage `atomix_sandbox_table:<tàiKhoản>` — mỗi học sinh một bàn riêng, máy dùng chung không lẫn.
 * Đọc lại có kiểm tra: dụng cụ phải có trong tủ, toạ độ trong mặt bàn, trạng thái chỉ nhận số hữu hạn;
 * dữ liệu hỏng → coi như bàn trống. Bàn tự do chỉ để khám phá, không tạo số liệu và không ảnh hưởng bài nộp.
 */
import { equipmentById, SANDBOX_SLOTS } from '../data/equipmentCatalog';
import { BENCH_BOUNDS, createWorld, type SandboxWorld } from '../engines/sandboxSim';

export const SANDBOX_TABLE_KEY = 'atomix_sandbox_table';

export interface SandboxTable {
  items: string[];
  world: SandboxWorld;
}

const keyFor = (accountId: string): string => `${SANDBOX_TABLE_KEY}:${accountId}`;
const num = (v: unknown, fallback: number): number => (typeof v === 'number' && Number.isFinite(v) ? v : fallback);
const within = (v: unknown, lo: number, hi: number, fallback: number): number => Math.min(hi, Math.max(lo, num(v, fallback)));

/** Nguyên văn bản lưu (null = chưa có) — so để biết tab khác có ghi từ lần mình đọc / ghi gần nhất không */
export function readSandboxRaw(accountId: string): string | null {
  try {
    return localStorage.getItem(keyFor(accountId));
  } catch {
    return null;
  }
}

/** Ghi bàn hiện tại; bàn trống → xóa bản lưu. Trình duyệt chặn / đầy bộ nhớ → bỏ qua, bàn vẫn còn trong phiên */
export function saveSandboxTable(accountId: string, table: SandboxTable): void {
  try {
    if (table.items.length) localStorage.setItem(keyFor(accountId), JSON.stringify({ v: 1, items: table.items, world: table.world }));
    else localStorage.removeItem(keyFor(accountId));
  } catch {
    /* bỏ qua */
  }
}

/** Bàn đã lưu của tài khoản; chưa có hoặc hỏng → bàn trống */
export function loadSandboxTable(accountId: string): SandboxTable {
  const empty: SandboxTable = { items: [], world: createWorld([]) };
  try {
    const raw = JSON.parse(localStorage.getItem(keyFor(accountId)) ?? 'null') as { v?: unknown; items?: unknown; world?: Partial<SandboxWorld> } | null;
    const items = raw?.items;
    const saved = raw?.world;
    if (raw?.v !== 1 || !saved || !Array.isArray(items) || items.length > SANDBOX_SLOTS) return empty;
    if (!items.every((id): id is string => typeof id === 'string' && !!equipmentById(id))) return empty;
    const b = BENCH_BOUNDS;
    const pos = items.map((_, i) => {
      const p = saved.pos?.[i];
      return [within(p?.[0], b.minX, b.maxX, 0), within(p?.[1], b.minY, b.maxY, 0), within(p?.[2], b.minZ, b.maxZ, 0)];
    });
    const base = createWorld(items, pos);
    // Trạng thái lưu đè lên trạng thái ban đầu, nên trường mới thêm ở bản sau vẫn có giá trị mặc định
    const states = base.states.map((init, i) => ({ ...init, ...Object.fromEntries(Object.entries(saved.states?.[i] ?? {}).filter(([, v]) => Number.isFinite(v))) }));
    const links = items.map((_, i) => {
      const l = saved.links?.[i];
      return typeof l === 'number' && Number.isInteger(l) && l >= 0 && l < items.length && l !== i ? l : -1;
    });
    return {
      items,
      world: {
        t: Math.max(0, num(saved.t, 0)),
        running: saved.running !== false,
        speed: within(saved.speed, 0.1, 1000, 1),
        states,
        spill: Math.max(0, num(saved.spill, 0)),
        spillHazard: within(saved.spillHazard, 0, 2, 0),
        pos,
        rot: items.map((_, i) => num(saved.rot?.[i], 0)),
        links
      }
    };
  } catch {
    return empty;
  }
}
