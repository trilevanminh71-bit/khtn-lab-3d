/**
 * Kiểm thử phần thuần của chế độ kính VR: tỉ lệ thế giới & chỗ đứng (reference-space offset), kẹp dịch chuyển,
 * xoay quanh đầu, tia cong ngắm sàn, cử chỉ nắm tay, bố cục & bấm trúng nút của bảng điều khiển nổi, bước chỉnh thông số.
 */
import { describe, expect, it } from 'vitest';
import { DEFAULT_BENCH, SCENE_FLOOR_Y, clampTeleport, fistClosed, parabolaFloorHit, rotateAbout, startRigPose, worldScaleFor } from '../xrMath';
import { PANEL_H, PANEL_W, approxMeasure, hitTest, layoutPanel, uvToPixel, wrapText, type VrPanelState } from '../vrPanelLayout';
import { nextParamValue } from '../labVrBridge';
import type { ParamDef } from '../../../types/lab';

describe('Tỉ lệ & chỗ đứng trong kính', () => {
  it('mặt bàn cảnh 0,95 đơn vị → cao 0,9 m thật, sàn cảnh trùng sàn thật', () => {
    const s = worldScaleFor();
    expect(s).toBeCloseTo(0.9 / 0.95, 6);
    const pose = startRigPose(DEFAULT_BENCH, 0, s);
    // Gốc hệ local-floor (sàn thật) nằm trên sàn cảnh
    expect(pose.y).toBe(SCENE_FLOOR_Y);
    // Mặt bàn (y = 0) cách sàn (0 − y) / scale mét
    expect((0 - pose.y) / pose.scale).toBeCloseTo(0.9, 6);
  });
  it('đứng trước mép bàn gần, đối diện dụng cụ chính, nhìn vào bàn', () => {
    const pose = startRigPose(DEFAULT_BENCH, 0.4);
    expect(pose.z).toBeGreaterThan(DEFAULT_BENCH.maxZ);
    expect(pose.z - DEFAULT_BENCH.maxZ).toBeCloseTo(0.35 * pose.scale, 6);
    expect(pose.x).toBe(0.4);
    expect(pose.yaw).toBe(0);
    // Dụng cụ ngoài bàn → kẹp vào bề ngang bàn
    expect(startRigPose(DEFAULT_BENCH, 9).x).toBe(DEFAULT_BENCH.maxX);
  });
  it('tham số lạ không làm hỏng tỉ lệ', () => {
    expect(worldScaleFor(0, 0.9)).toBe(1);
    expect(worldScaleFor(0.1, 0.9)).toBe(1.5);
  });
});

describe('Dịch chuyển tức thời', () => {
  it('điểm hợp lệ trên sàn giữ nguyên', () => {
    expect(clampTeleport(0, 2, DEFAULT_BENCH)).toEqual({ x: 0, z: 2 });
  });
  it('không đứng lọt vào trong bàn: đẩy ra mép gần nhất', () => {
    const near = (p: { x: number; z: number }, x: number, z: number): void => {
      expect(p.x).toBeCloseTo(x, 9);
      expect(p.z).toBeCloseTo(z, 9);
    };
    near(clampTeleport(0, 1, DEFAULT_BENCH), 0, 1.4);
    near(clampTeleport(1.9, 0, DEFAULT_BENCH), 2.3, 0);
    near(clampTeleport(0, -1, DEFAULT_BENCH), 0, -1.4);
  });
  it('không đi quá xa bàn', () => {
    expect(clampTeleport(20, 30, DEFAULT_BENCH)).toEqual({ x: 4.5, z: 3.6 });
  });
  it('xoay quanh đầu: đầu đứng yên, góc 90° đưa +x về −z', () => {
    const p = rotateAbout(1, 0, 0, 0, Math.PI / 2);
    expect(p.x).toBeCloseTo(0, 9);
    expect(p.z).toBeCloseTo(-1, 9);
    expect(rotateAbout(3, 4, 3, 4, 1)).toEqual({ x: 3, z: 4 });
  });
  it('tia cong chạm sàn phía trước, chĩa lên trời quá lâu thì không chạm', () => {
    const r = parabolaFloorHit([0, 0.5, 0], [0, 0.2, -1], -0.95);
    expect(r.hit).not.toBeNull();
    expect(r.hit?.[1]).toBe(-0.95);
    expect(r.hit?.[2]).toBeLessThan(-1);
    expect(r.points.length).toBeGreaterThan(3);
    expect(parabolaFloorHit([0, 0, 0], [0, 1, 0], -0.95, 30, 9.8, 1).hit).toBeNull();
  });
  it('nắm tay có trễ, không chập chờn', () => {
    expect(fistClosed([0.06, 0.06, 0.07, 0.06], false)).toBe(true);
    expect(fistClosed([0.1, 0.1, 0.1, 0.1], false)).toBe(false);
    expect(fistClosed([0.1, 0.1, 0.1, 0.1], true)).toBe(true);
    expect(fistClosed([0.16, 0.17, 0.16, 0.15], true)).toBe(false);
    expect(fistClosed([NaN, NaN, 0.05, NaN], false)).toBe(false);
  });
});

const BASE: VrPanelState = {
  mode: 'lesson',
  title: 'Bài 6 – Đo tốc độ',
  stepLabel: 'Bước 2/5: Lắp cổng quang điện',
  instruction: 'Kéo cổng quang điện tới vị trí cách điểm thả 40 cm rồi bấm Làm bước này.',
  canDoStep: true,
  ppe: { goggles: true, gloves: false, labelCheck: false },
  ppeRequired: ['goggles', 'gloves'],
  canMeasure: false,
  canCommit: false,
  commitLabel: 'Ghi vào bảng',
  values: [],
  param: { label: 'Quãng đường', valueText: '40 cm', index: 0, count: 2, locked: false },
  note: null,
  toast: '',
  toastKind: 'info',
  prefs: { turnMode: 'snap', vignette: true, anchor: 'bench' }
};

function center(st: VrPanelState, action: string): { x: number; y: number } {
  const e = layoutPanel(st).find((x) => x.action === action);
  if (!e) throw new Error(`thiếu nút ${action}`);
  return { x: e.x + e.w / 2, y: e.y + e.h / 2 };
}

describe('Bảng điều khiển nổi', () => {
  it('có đủ nút: làm bước, 3 bảo hộ, Đo, Ghi, thông số, tuỳ chọn, Thoát VR', () => {
    const acts = layoutPanel(BASE).filter((e) => e.kind === 'button').map((e) => e.action);
    for (const a of ['step', 'ppe:goggles', 'ppe:gloves', 'ppe:labelCheck', 'measure', 'commit', 'param-prev', 'param-next', 'param-dec', 'param-inc', 'turn', 'vignette', 'anchor', 'recenter', 'exit']) expect(acts).toContain(a);
  });
  it('mọi phần tử nằm trong canvas, không chồng lên nhau giữa các nút', () => {
    const st: VrPanelState = { ...BASE, values: ['a: 1', 'b: 2', 'c: 3', 'd: 4'], note: { title: 'Cổng quang điện', lines: ['Chức năng: đo thời gian vật chắn tia sáng đi qua.', 'Lưu ý: không chạm vào mắt quang.'] }, toast: 'Xong: Lắp cổng quang điện' };
    const els = layoutPanel(st);
    const btns = els.filter((e) => e.kind === 'button');
    for (const e of els) {
      expect(e.x).toBeGreaterThanOrEqual(0);
      expect(e.y).toBeGreaterThanOrEqual(0);
      expect(e.x + e.w).toBeLessThanOrEqual(PANEL_W);
      expect(e.y + e.h).toBeLessThanOrEqual(PANEL_H);
    }
    for (let i = 0; i < btns.length; i++)
      for (let j = i + 1; j < btns.length; j++) {
        const a = btns[i];
        const b = btns[j];
        const overlap = a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
        expect(overlap, `${a.action} chồng ${b.action}`).toBe(false);
      }
    // Nội dung không tràn xuống hàng nút đáy
    const exitTop = Math.min(...btns.filter((b) => ['turn', 'exit'].includes(b.action ?? '')).map((b) => b.y));
    for (const e of els) if (e.kind !== 'box' && !['turn', 'vignette', 'anchor', 'recenter', 'exit'].includes(e.action ?? '')) expect(e.y + e.h).toBeLessThanOrEqual(exitTop);
  });
  it('bấm trúng nút theo toạ độ uv của tia laser; nút tắt và chỗ trống trả null', () => {
    const els = layoutPanel(BASE);
    const c = center(BASE, 'exit');
    expect(hitTest(els, c.x, c.y)).toBe('exit');
    const uv = { u: c.x / PANEL_W, v: 1 - c.y / PANEL_H };
    const p = uvToPixel(uv.u, uv.v);
    expect(hitTest(els, p.x, p.y)).toBe('exit');
    const m = center(BASE, 'measure');
    expect(hitTest(els, m.x, m.y)).toBeNull(); // canMeasure = false
    expect(hitTest(els, 2, 2)).toBeNull();
    const g = center(BASE, 'ppe:gloves');
    expect(hitTest(els, g.x, g.y)).toBe('ppe:gloves');
  });
  it('thông số đang khóa thì + / − tắt; Thí nghiệm tự do không có Đo / Làm bước', () => {
    const locked = layoutPanel({ ...BASE, param: { ...BASE.param!, locked: true } });
    const inc = locked.find((e) => e.action === 'param-inc');
    expect(inc?.enabled).toBe(false);
    const sb = layoutPanel({ ...BASE, mode: 'sandbox', param: null }).map((e) => e.action);
    expect(sb).not.toContain('measure');
    expect(sb).not.toContain('step');
    expect(sb).toContain('exit');
  });
  it('ngắt dòng tiếng Việt, cắt bớt bằng "…" khi quá số dòng', () => {
    const lines = wrapText('Một hai ba bốn năm sáu bảy tám chín mười', 120, 20, 400, 'Inter', approxMeasure, 2);
    expect(lines.length).toBe(2);
    expect(lines[1].endsWith('…')).toBe(true);
    for (const l of lines) expect(approxMeasure(l, 20, 400, 'Inter')).toBeLessThanOrEqual(120);
    expect(wrapText('Ngắn', 500, 20, 400, 'Inter', approxMeasure, 3)).toEqual(['Ngắn']);
  });
});

describe('Chỉnh thông số bằng + / −', () => {
  const p: ParamDef = { key: 's', label: 'Quãng đường', unit: 'cm', min: 10, max: 50, step: 5, default: 20 };
  it('cộng/trừ một bước và kẹp trong khoảng', () => {
    expect(nextParamValue(p, 20, 1)).toBe(25);
    expect(nextParamValue(p, 50, 1)).toBe(50);
    expect(nextParamValue(p, 10, -1)).toBe(10);
    expect(nextParamValue({ ...p, step: 0.1, min: 0, max: 1 }, 0.3, 1)).toBe(0.4);
  });
  it('tham số có lựa chọn → chuyển lựa chọn kế bên', () => {
    const q: ParamDef = { ...p, min: 0, max: 2, step: 1, options: [{ value: 0, label: 'A' }, { value: 1, label: 'B' }, { value: 2, label: 'C' }] };
    expect(nextParamValue(q, 0, 1)).toBe(1);
    expect(nextParamValue(q, 2, 1)).toBe(2);
    expect(nextParamValue(q, 1, -1)).toBe(0);
  });
});
