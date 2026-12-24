/**
 * core/xr/vrPanelLayout.ts — Bố cục bảng điều khiển nổi trong kính VR (thuần, không phụ thuộc DOM → kiểm thử được).
 *
 * Đầu vào: trạng thái bảng (VrPanelState — bài, bước, bảo hộ, số đo, thông số, chú thích dụng cụ, tuỳ chọn VR)
 *          và hàm đo bề rộng chữ (canvas measureText ở trình duyệt, ước lượng ở kiểm thử).
 * Đầu ra: danh sách phần tử vẽ (chữ / nút / khung) theo toạ độ điểm ảnh của canvas PANEL_W × PANEL_H.
 * hitTest: toạ độ điểm ảnh (từ toạ độ uv của tia laser chạm mặt bảng) → mã hành động của nút đang bật.
 */
import type { PpeItem } from '../../types/lab';

export const PANEL_W = 1024;
export const PANEL_H = 1600;
/** Bề rộng mặt bảng trong không gian (mét thật); chiều cao theo tỉ lệ canvas */
export const PANEL_WIDTH_M = 0.5;

export const FONT_BODY = '"Inter", "Segoe UI", system-ui, sans-serif';
export const FONT_HEAD = '"Be Vietnam Pro", "Inter", "Segoe UI", system-ui, sans-serif';
export const FONT_MONO = '"JetBrains Mono", ui-monospace, Consolas, monospace';

export type VrActionId =
  | 'step'
  | 'ppe:goggles'
  | 'ppe:gloves'
  | 'ppe:labelCheck'
  | 'measure'
  | 'commit'
  | 'param-prev'
  | 'param-next'
  | 'param-dec'
  | 'param-inc'
  | 'turn'
  | 'vignette'
  | 'anchor'
  | 'recenter'
  | 'exit';

export interface VrPrefs {
  turnMode: 'snap' | 'smooth';
  vignette: boolean;
  anchor: 'bench' | 'hand';
}

export interface VrPanelState {
  mode: 'lesson' | 'sandbox' | 'empty';
  title: string;
  /** "Bước 2/5: Lắp cổng quang điện" */
  stepLabel: string;
  instruction: string;
  canDoStep: boolean;
  ppe: Record<PpeItem, boolean>;
  ppeRequired: PpeItem[];
  canMeasure: boolean;
  canCommit: boolean;
  /** Nhãn nút ghi (Ghi vào bảng / Đang đo…) */
  commitLabel: string;
  /** Các dòng số đo gần nhất, ví dụ "Thời gian t: 0,512 s" */
  values: string[];
  /** Tham số đang chọn để chỉnh bằng nút + / − (null = bài không có tham số) */
  param: { label: string; valueText: string; index: number; count: number; locked: boolean } | null;
  /** Thẻ chú thích dụng cụ đang trỏ / vừa chạm */
  note: { title: string; lines: string[] } | null;
  /** Thông báo gần nhất (kết quả thao tác) */
  toast: string;
  toastKind: 'info' | 'success' | 'warning' | 'error';
  prefs: VrPrefs;
}

export interface PanelElement {
  kind: 'text' | 'button' | 'box';
  x: number;
  y: number;
  w: number;
  h: number;
  /** Dòng chữ (đã ngắt dòng) */
  lines: string[];
  font: string;
  size: number;
  weight: number;
  color: string;
  bg?: string;
  border?: string;
  align: 'left' | 'center';
  action?: VrActionId;
  enabled?: boolean;
  /** Nút bật/tắt đang ở trạng thái bật */
  active?: boolean;
}

export type MeasureFn = (text: string, size: number, weight: number, font: string) => number;

/** Ước lượng bề rộng chữ khi không có canvas (kiểm thử): ~0,55 cỡ chữ mỗi kí tự */
export const approxMeasure: MeasureFn = (text, size) => text.length * size * 0.55;

/** Ngắt dòng theo từ, tối đa maxLines dòng (dòng cuối thêm "…" nếu còn chữ) */
export function wrapText(text: string, maxW: number, size: number, weight: number, font: string, measure: MeasureFn, maxLines: number): string[] {
  const fits = (s: string): boolean => measure(s, size, weight, font) <= maxW;
  const words = text.replace(/\s+/g, ' ').trim().split(' ').filter(Boolean);
  const lines: string[] = [];
  let cur = '';
  let overflow = false;
  for (const w of words) {
    const next = cur ? `${cur} ${w}` : w;
    if (!cur || fits(next)) {
      cur = next;
      continue;
    }
    lines.push(cur);
    cur = w;
    if (lines.length >= maxLines) {
      overflow = true;
      break;
    }
  }
  if (!overflow && cur) lines.push(cur);
  /** Cắt bớt cho vừa bề rộng, thêm "…" */
  const clip = (s: string, force: boolean): string => {
    if (!force && fits(s)) return s;
    let t = s;
    while (t && !fits(`${t}…`)) t = t.slice(0, -1);
    return `${t.trimEnd()}…`;
  };
  return lines.map((l, i) => clip(l, overflow && i === lines.length - 1));
}

const PPE_SHORT: Record<PpeItem, string> = { goggles: 'Đeo kính', gloves: 'Đeo găng', labelCheck: 'Đọc nhãn' };
const TOAST_COLOR: Record<VrPanelState['toastKind'], string> = { info: '#bae6fd', success: '#86efac', warning: '#fde68a', error: '#fca5a5' };

const PAD = 32;
const GAP = 14;
const BTN_H = 84;

/** Dựng bố cục bảng từ trạng thái. Mọi nút "tắt" vẫn được vẽ (mờ) nhưng hitTest bỏ qua. */
export function layoutPanel(st: VrPanelState, measure: MeasureFn = approxMeasure, tr: (s: string) => string = (s) => s): PanelElement[] {
  const out: PanelElement[] = [];
  const inner = PANEL_W - PAD * 2;
  let y = PAD;
  const text = (s: string, size: number, weight: number, font: string, color: string, maxLines: number, x = PAD, w = inner): number => {
    const lines = wrapText(tr(s), w, size, weight, font, measure, maxLines);
    const lh = Math.round(size * 1.3);
    out.push({ kind: 'text', x, y, w, h: lines.length * lh, lines, font, size, weight, color, align: 'left' });
    return lines.length * lh;
  };
  const button = (label: string, x: number, w: number, action: VrActionId, enabled: boolean, opts: { active?: boolean; bg?: string; h?: number; size?: number } = {}): void => {
    const size = opts.size ?? 34;
    out.push({
      kind: 'button',
      x,
      y,
      w,
      h: opts.h ?? BTN_H,
      lines: wrapText(tr(label), w - 24, size, 700, FONT_BODY, measure, 1),
      font: FONT_BODY,
      size,
      weight: 700,
      color: enabled ? '#f8fafc' : '#64748b',
      bg: opts.bg ?? (opts.active ? '#0f766e' : '#1e293b'),
      border: opts.active ? '#5eead4' : '#475569',
      align: 'center',
      action,
      enabled,
      active: opts.active
    });
  };
  const section = (label: string): void => {
    y += 10;
    y += text(tr(label).toUpperCase(), 24, 700, FONT_BODY, '#5eead4', 1);
    y += 8;
  };
  const row = (n: number): number => (inner - GAP * (n - 1)) / n;

  // Tiêu đề bài + bước
  out.push({ kind: 'box', x: 0, y: 0, w: PANEL_W, h: PANEL_H, lines: [], font: FONT_BODY, size: 0, weight: 400, color: '#000', bg: 'rgba(15,23,42,0.94)', border: '#0f766e', align: 'left' });
  y += text(st.title, 46, 700, FONT_HEAD, '#f8fafc', 2);
  y += 6;
  if (st.stepLabel) y += text(st.stepLabel, 34, 600, FONT_BODY, '#99f6e4', 2);
  y += 6;
  if (st.instruction) y += text(st.instruction, 30, 400, FONT_BODY, '#cbd5e1', 4);
  y += 14;
  if (st.mode === 'lesson') {
    button('Làm bước này', PAD, inner, 'step', st.canDoStep, { bg: st.canDoStep ? '#0f766e' : '#1e293b' });
    y += BTN_H + GAP;
  }

  // Bảo hộ
  section('Bảo hộ');
  const wp = row(3);
  (['goggles', 'gloves', 'labelCheck'] as PpeItem[]).forEach((k, i) => {
    const need = st.ppeRequired.includes(k);
    button(`${st.ppe[k] ? '✓ ' : ''}${tr(PPE_SHORT[k])}${need && !st.ppe[k] ? ' *' : ''}`, PAD + i * (wp + GAP), wp, `ppe:${k}` as VrActionId, st.mode !== 'empty', { active: st.ppe[k] });
  });
  y += BTN_H + GAP;

  // Đo & ghi
  if (st.mode === 'lesson') {
    section('Số liệu');
    const wm = row(2);
    button('Đo', PAD, wm, 'measure', st.canMeasure);
    button(st.commitLabel, PAD + wm + GAP, wm, 'commit', st.canCommit);
    y += BTN_H + GAP;
    const vals = st.values.length ? st.values.slice(0, 4) : ['Chưa có số đo.'];
    for (const v of vals) y += text(v, 28, 500, FONT_MONO, st.values.length ? '#e2e8f0' : '#94a3b8', 1);
  }

  // Thông số
  if (st.param) {
    section(`Thông số (${st.param.index + 1}/${st.param.count})`);
    const ws = 110;
    button('◀', PAD, ws, 'param-prev', st.param.count > 1);
    button('▶', PAD + inner - ws, ws, 'param-next', st.param.count > 1);
    out.push({
      kind: 'box',
      x: PAD + ws + GAP,
      y,
      w: inner - 2 * (ws + GAP),
      h: BTN_H,
      lines: wrapText(`${tr(st.param.label)}: ${tr(st.param.valueText)}${st.param.locked ? ` ${tr('(đang khóa)')}` : ''}`, inner - 2 * (ws + GAP) - 24, 30, 600, FONT_BODY, measure, 2),
      font: FONT_BODY,
      size: 30,
      weight: 600,
      color: st.param.locked ? '#fbbf24' : '#f8fafc',
      bg: '#0b1220',
      border: '#334155',
      align: 'center'
    });
    y += BTN_H + GAP;
    const wb = row(2);
    button('−  Giảm', PAD, wb, 'param-dec', !st.param.locked);
    button('+  Tăng', PAD + wb + GAP, wb, 'param-inc', !st.param.locked);
    y += BTN_H + GAP;
  }

  // Chú thích dụng cụ
  section('Chú thích dụng cụ');
  if (st.note) {
    y += text(st.note.title, 32, 700, FONT_BODY, '#fde68a', 1);
    let used = 0;
    for (const l of st.note.lines) {
      if (used >= 5) break;
      const lines = wrapText(tr(l), inner, 27, 400, FONT_BODY, measure, 5 - used);
      used += lines.length;
      y += text(l, 27, 400, FONT_BODY, '#e2e8f0', lines.length);
    }
  } else y += text('Chĩa tia laser vào một dụng cụ để xem tên, chức năng và lưu ý.', 27, 400, FONT_BODY, '#94a3b8', 2);

  // Thông báo
  if (st.toast) {
    y += 12;
    y += text(st.toast, 28, 600, FONT_BODY, TOAST_COLOR[st.toastKind], 2);
  }

  // Tuỳ chọn VR + Thoát (luôn ở đáy bảng)
  y = PANEL_H - PAD - BTN_H * 2 - GAP;
  const w4 = row(4);
  const sm = { size: 26 };
  button(st.prefs.turnMode === 'snap' ? 'Rẽ: 30°' : 'Rẽ: mượt', PAD, w4, 'turn', true, sm);
  button(st.prefs.vignette ? 'Viền tối: bật' : 'Viền tối: tắt', PAD + (w4 + GAP), w4, 'vignette', true, { ...sm, active: st.prefs.vignette });
  button(st.prefs.anchor === 'bench' ? 'Bảng: cạnh bàn' : 'Bảng: tay trái', PAD + 2 * (w4 + GAP), w4, 'anchor', true, sm);
  button('Về chỗ đứng', PAD + 3 * (w4 + GAP), w4, 'recenter', true, sm);
  y += BTN_H + GAP;
  button('Thoát VR', PAD, inner, 'exit', true, { bg: '#b91c1c' });
  return out;
}

/** Toạ độ uv (0..1, gốc dưới-trái như three.js) → điểm ảnh canvas (gốc trên-trái) */
export function uvToPixel(u: number, v: number, w = PANEL_W, h = PANEL_H): { x: number; y: number } {
  return { x: u * w, y: (1 - v) * h };
}

/** Nút đang bật chứa điểm (x, y); null nếu trúng chỗ trống / nút tắt */
export function hitTest(elements: readonly PanelElement[], x: number, y: number): VrActionId | null {
  for (let i = elements.length - 1; i >= 0; i--) {
    const e = elements[i];
    if (e.kind !== 'button' || !e.action || !e.enabled) continue;
    if (x >= e.x && x <= e.x + e.w && y >= e.y && y <= e.y + e.h) return e.action;
  }
  return null;
}
