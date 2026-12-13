/**
 * utils/sandboxScenario.ts — LƯU & CHIA SẺ KỊCH BẢN "Thí nghiệm tự do".
 * Đầu vào : danh sách dụng cụ trên bàn, vị trí (x, y, z) và cách lắp ghép của từng dụng cụ, tên kịch bản.
 * Đầu ra  : chuỗi mã ngắn (base64url của JSON) để đưa vào mã QR / đường link `#sb=…`; giải mã có kiểm tra chặt
 *           (chỉ nhận mã dụng cụ có trong tủ, tối đa SANDBOX_SLOTS dụng cụ, toạ độ trong mặt bàn) → không chạy mã lạ.
 * Lưu tối đa 12 kịch bản trên máy (localStorage). Kịch bản chỉ để khám phá, không tạo số liệu và không ảnh hưởng bài nộp.
 */
import { equipmentById, SANDBOX_SLOTS } from '../data/equipmentCatalog';
import { BENCH_BOUNDS } from '../engines/sandboxSim';

export interface SandboxScenario {
  name: string;
  items: string[];
  pos: number[][];
  links: number[];
}

export const SCENARIO_KEY = 'atomix_sandbox_scenarios';
export const SCENARIO_PREFIX = 'sb=';
const MAX_SAVED = 12;

interface Wire {
  v: 1;
  n: string;
  i: string[];
  /** Toạ độ theo cm (số nguyên) cho mã ngắn */
  p: number[][];
  l: number[];
}

function toB64Url(text: string): string {
  const bytes = new TextEncoder().encode(text);
  let bin = '';
  bytes.forEach((b) => {
    bin += String.fromCharCode(b);
  });
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
function fromB64Url(code: string): string {
  const b64 = code.replace(/-/g, '+').replace(/_/g, '/');
  const bin = atob(b64 + '='.repeat((4 - (b64.length % 4)) % 4));
  return new TextDecoder().decode(Uint8Array.from(bin, (c) => c.charCodeAt(0)));
}

const clampNum = (v: unknown, lo: number, hi: number): number => {
  const n = typeof v === 'number' && Number.isFinite(v) ? v : 0;
  return Math.min(hi, Math.max(lo, n));
};

/** Mã hóa kịch bản thành chuỗi ngắn */
export function encodeScenario(sc: SandboxScenario): string {
  const wire: Wire = {
    v: 1,
    n: sc.name.slice(0, 40),
    i: sc.items.slice(0, SANDBOX_SLOTS),
    p: sc.pos.slice(0, SANDBOX_SLOTS).map((p) => p.map((x) => Math.round(x * 100))),
    l: sc.links.slice(0, SANDBOX_SLOTS)
  };
  return toB64Url(JSON.stringify(wire));
}

/** Giải mã có kiểm tra; trả null nếu mã hỏng hoặc có dụng cụ lạ */
export function decodeScenario(code: string): SandboxScenario | null {
  try {
    const raw: unknown = JSON.parse(fromB64Url(code.trim()));
    if (!raw || typeof raw !== 'object') return null;
    const w = raw as Partial<Wire>;
    if (w.v !== 1 || !Array.isArray(w.i) || !Array.isArray(w.p) || !Array.isArray(w.l)) return null;
    const items = w.i.filter((x): x is string => typeof x === 'string').slice(0, SANDBOX_SLOTS);
    if (!items.length || items.length !== w.i.length || items.some((id) => !equipmentById(id))) return null;
    const b = BENCH_BOUNDS;
    const pos = items.map((_, k) => {
      const p = Array.isArray(w.p?.[k]) ? (w.p?.[k] as unknown[]) : [];
      return [clampNum(p[0], b.minX * 100, b.maxX * 100) / 100, clampNum(p[1], b.minY * 100, b.maxY * 100) / 100, clampNum(p[2], b.minZ * 100, b.maxZ * 100) / 100];
    });
    const links = items.map((_, k) => {
      const l = w.l?.[k];
      return typeof l === 'number' && Number.isInteger(l) && l >= 0 && l < items.length && l !== k ? l : -1;
    });
    const name = typeof w.n === 'string' && w.n.trim() ? w.n.trim().slice(0, 40) : 'Kịch bản chia sẻ';
    return { name, items, pos, links };
  } catch {
    return null;
  }
}

/** Đường link mở thẳng kịch bản (dùng cho mã QR: quét bằng camera điện thoại là mở được) */
export function scenarioUrl(sc: SandboxScenario, base: string): string {
  return `${base.split('#')[0]}#${SCENARIO_PREFIX}${encodeScenario(sc)}`;
}

/** Lấy mã kịch bản từ một đường link / chuỗi quét được (null nếu không phải) */
export function scenarioCodeFrom(text: string): string | null {
  const i = text.indexOf(`#${SCENARIO_PREFIX}`);
  if (i >= 0) return text.slice(i + SCENARIO_PREFIX.length + 1);
  if (text.startsWith(SCENARIO_PREFIX)) return text.slice(SCENARIO_PREFIX.length);
  return null;
}

/** Khóa lưu kịch bản của MỘT tài khoản (khách dùng khóa cũ, giữ các kịch bản lưu trước khi tách tài khoản) */
export function scenarioKeyFor(accountId: string): string {
  return accountId === 'khach' ? SCENARIO_KEY : `${SCENARIO_KEY}:${accountId}`;
}

/** Danh sách kịch bản đã lưu của tài khoản (mỗi học sinh một danh sách riêng) */
export function loadSavedScenarios(accountId: string): SandboxScenario[] {
  try {
    const arr: unknown = JSON.parse(localStorage.getItem(scenarioKeyFor(accountId)) ?? '[]');
    if (!Array.isArray(arr)) return [];
    return arr
      .map((x) => (typeof x === 'string' ? decodeScenario(x) : null))
      .filter((x): x is SandboxScenario => x !== null);
  } catch {
    return [];
  }
}

/** Lưu kịch bản (cùng tên → ghi đè; tối đa 12, bỏ bản cũ nhất). Trả false nếu trình duyệt chặn bộ nhớ */
export function saveScenario(accountId: string, sc: SandboxScenario): boolean {
  const list = loadSavedScenarios(accountId).filter((x) => x.name !== sc.name);
  list.unshift(sc);
  try {
    localStorage.setItem(scenarioKeyFor(accountId), JSON.stringify(list.slice(0, MAX_SAVED).map(encodeScenario)));
    return true;
  } catch {
    return false;
  }
}

export function deleteScenario(accountId: string, name: string): void {
  try {
    localStorage.setItem(scenarioKeyFor(accountId), JSON.stringify(loadSavedScenarios(accountId).filter((x) => x.name !== name).map(encodeScenario)));
  } catch {
    /* trình duyệt chặn bộ nhớ: bỏ qua */
  }
}
