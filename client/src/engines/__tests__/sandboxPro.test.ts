/**
 * Kiểm thử thiết bị phòng thí nghiệm đầy đủ (engines/sandboxPro + sandboxMixing mở rộng):
 * trung hòa, phenolphthalein, kết tủa AgCl & lọc, cân trừ bì, bếp điện, máy đo pH, cô cạn, mạch điện, con lắc, khúc xạ,
 * bể ổn nhiệt với enzyme, nồi hấp, bình chữa cháy, thùng chất thải.
 */
import { describe, expect, it } from 'vitest';
import { EQUIPMENT } from '../../data/equipmentCatalog';
import { addToBeaker, initMix, mixLook, mixPh, pourBetween } from '../sandboxMixing';
import { caliperText, circuitI, PRO_IDS, refractAngle } from '../sandboxPro';
import { addFromBottle, advanceWorld, controlsFor, createWorld, doAction, placeItem, readoutsFor, sandboxAlerts, setControl, type SandboxWorld } from '../sandboxSim';

const PPE = { goggles: true, gloves: true, labelCheck: true };
const beaker = (vol = 100) => ({ vol, T: 25, ...initMix() });
const run = (w: SandboxWorld, items: string[], seconds: number, step = 0.5): SandboxWorld => {
  let x = w;
  for (let t = 0; t < seconds; t += step) x = advanceWorld(x, items, step);
  return x;
};
const read = (w: SandboxWorld, items: string[], slot: number, label: string): string =>
  readoutsFor(w, items, slot).find((r) => r.label === label)?.value ?? '';
/** Lắp dụng cụ con vào dụng cụ chủ bằng cách đặt đúng chỗ lắp */
const mount = (w: SandboxWorld, items: string[], child: number, host: number): SandboxWorld => {
  const p = w.pos[host];
  return placeItem(w, items, child, p[0], 0.3, p[2], host).world;
};

describe('Danh mục thiết bị đầy đủ', () => {
  it('mọi thiết bị mới có trong tủ, có bảng điều khiển và số đọc', () => {
    const ids = new Set(EQUIPMENT.map((e) => e.id));
    for (const id of PRO_IDS) {
      expect(ids.has(id), id).toBe(true);
      expect(controlsFor(id).length, id).toBeGreaterThan(0);
      const w = createWorld([id]);
      expect(readoutsFor(w, [id], 0).length, id).toBeGreaterThan(0);
    }
    expect(EQUIPMENT.length).toBeGreaterThanOrEqual(50);
  });
});

describe('Hóa chất mới', () => {
  it('trung hòa HCl bằng NaOH: pH về 7, dư NaOH + phenolphthalein → hồng', () => {
    let s = addToBeaker(beaker(50), 'hcl', 10, 250).state;
    expect(mixPh(s)).toBeLessThan(2.5);
    s = addToBeaker(s, 'naoh', 10, 250).state;
    expect(mixPh(s)).toBeCloseTo(7, 1);
    s = addToBeaker(s, 'phenol', 1, 250).state;
    expect(mixLook(s).text).not.toContain('hồng');
    s = addToBeaker(s, 'naoh', 10, 250).state;
    expect(mixPh(s)).toBeGreaterThan(11);
    expect(mixLook(s).text).toContain('hồng');
  });
  it('AgNO₃ + NaCl → kết tủa trắng; lọc giữ kết tủa trên giấy', () => {
    let s = addToBeaker(beaker(50), 'nacl', 10, 250).state;
    s = addToBeaker(s, 'agno3', 10, 250).state;
    expect(s.agcl).toBeCloseTo(1, 3);
    expect(mixLook(s).text).toContain('AgCl');
    const r = pourBetween(s, beaker(0), 50, 250, true);
    expect(r.residue).toBeGreaterThan(0.6);
    expect(r.b.agcl).toBe(0);
  });
});

describe('Dụng cụ đo', () => {
  it('cân điện tử: cốc 100 mL nước nặng 205 g, trừ bì về 0, thêm nước tăng đúng', () => {
    const items = ['can-dien-tu', 'coc-thuy-tinh', 'ong-dong'];
    let w = createWorld(items);
    w = mount(w, items, 1, 0);
    expect(w.links[1]).toBe(0);
    w.states[1].vol = 100;
    expect(read(w, items, 0, 'Số chỉ')).toBe('205,00 g');
    w = doAction(w, items, 0, 'tare', PPE).world;
    expect(read(w, items, 0, 'Số chỉ')).toBe('0,00 g');
    w.pos[2] = [w.pos[0][0] + 0.4, 0, w.pos[0][2]];
    w = setControl(w, items, 2, 'target', 40, PPE).world;
    w = doAction(w, items, 2, 'fill', PPE).world;
    w = doAction(w, items, 2, 'pour', PPE).world;
    expect(read(w, items, 0, 'Số chỉ')).toBe('40,00 g');
  });
  it('bình định mức: nhỏ giọt tới đúng vạch, quá vạch thì cảnh báo', () => {
    const items = ['binh-dinh-muc'];
    let w = createWorld(items);
    w = doAction(w, items, 0, 'water', PPE).world;
    for (let k = 0; k < 10; k++) w = doAction(w, items, 0, 'drop', PPE).world;
    expect(read(w, items, 0, 'Mặt khum')).toContain('ĐÚNG');
    w = doAction(w, items, 0, 'drop', PPE).world;
    expect(read(w, items, 0, 'Mặt khum')).toContain('QUÁ');
    expect(sandboxAlerts(w, items, PPE).some((a) => a.text.includes('quá vạch'))).toBe(true);
  });
  it('máy đo pH: đo đúng sau hiệu chuẩn, lệch khi chưa hiệu chuẩn', () => {
    const items = ['coc-thuy-tinh', 'may-do-ph'];
    let w = createWorld(items);
    w.states[0] = addToBeaker(beaker(90), 'hcl', 10, 250).state;
    w = mount(w, items, 1, 0);
    const raw = parseFloat(read(w, items, 1, 'pH').replace(',', '.'));
    w = doAction(w, items, 1, 'calibrate', PPE).world;
    const cal = parseFloat(read(w, items, 1, 'pH').replace(',', '.'));
    expect(cal).toBeCloseTo(2, 1);
    expect(raw - cal).toBeCloseTo(0.4, 2);
  });
  it('thước kẹp đọc theo du xích 0,05 mm', () => {
    expect(caliperText(16.05)).toContain('vạch thứ 1');
    expect(caliperText(1.1)).toContain('vạch thứ 2');
  });
});

describe('Đun, khuấy, cô cạn', () => {
  it('bếp điện đun nóng cốc; cô cạn dung dịch NaCl thu được tinh thể', () => {
    const items = ['bep-khuay-tu', 'coc-thuy-tinh', 'chen-su', 'den-con'];
    let w = createWorld(items);
    w = mount(w, items, 1, 0);
    w = setControl(w, items, 0, 'heat', 3, PPE).world;
    w = run(w, items, 300);
    expect(w.states[1].T).toBeGreaterThan(35);
    // Cô cạn trên đèn cồn
    w.states[1] = addToBeaker(beaker(90), 'nacl', 10, 250).state;
    w.states[1].T = 25;
    w.pos[2] = [w.pos[0][0] + 0.4, 0, w.pos[0][2]];
    w = doAction(w, items, 2, 'take', PPE).world;
    expect(w.states[2].vol).toBeCloseTo(10, 5);
    w = mount(w, items, 2, 3);
    w = setControl(w, items, 3, 'on', 1, PPE).world;
    w = run(w, items, 900, 1);
    expect(w.states[2].vol).toBe(0);
    expect(read(w, items, 2, 'Muối thu được')).toContain('tinh thể NaCl');
  });
  it('đũa thủy tinh làm phản ứng KMnO₄ + cồn nhanh hơn', () => {
    const items = ['coc-thuy-tinh', 'dua-thuy-tinh'];
    const mk = (stir: boolean): number => {
      let w = createWorld(items);
      let s = addToBeaker(beaker(50), 'kmno4', 10, 250).state;
      s = addToBeaker(s, 'ethanol', 10, 250).state;
      w.states[0] = s;
      w = mount(w, items, 1, 0);
      if (stir) w = doAction(w, items, 1, 'stir', PPE).world;
      w = run(w, items, 15);
      return w.states[0].x_kmno4;
    };
    expect(mk(true)).toBeLessThan(mk(false));
  });
});

describe('Vật lí', () => {
  it('mạch điện I = U/R và cảnh báo vượt thang', () => {
    expect(circuitI({ U: 6, R: 10, k: 1 })).toBeCloseTo(0.6, 5);
    expect(circuitI({ U: 6, R: 10, k: 0 })).toBe(0);
    const items = ['bang-mach-dien'];
    let w = createWorld(items);
    w = setControl(w, items, 0, 'U', 12, PPE).world;
    w = setControl(w, items, 0, 'k', 1, PPE).world;
    expect(sandboxAlerts(w, items, PPE).some((a) => a.level === 'warn')).toBe(true);
  });
  it('con lắc đơn: 10 dao động mất 10·2π√(l/g)', () => {
    const items = ['con-lac-don'];
    let w = createWorld(items);
    w = setControl(w, items, 0, 'l', 1, PPE).world;
    w = doAction(w, items, 0, 'release', PPE).world;
    w = run(w, items, 20.5, 0.05);
    expect(w.states[0].n).toBe(10);
    expect(read(w, items, 0, 'Chu kì đo được')).toContain('2,0');
  });
  it('khúc xạ: i = 30° → r ≈ 48,6°; i = 45° → phản xạ toàn phần', () => {
    expect(refractAngle(30)).toBeCloseTo(48.59, 1);
    expect(refractAngle(45)).toBeNull();
  });
});

describe('Sinh học & an toàn', () => {
  it('bể ổn nhiệt 37 °C làm amylase nhanh hơn; 80 °C làm biến tính', () => {
    const items = ['be-on-nhiet', 'ong-nghiem'];
    const at = (set: number): number => {
      let w = createWorld(items);
      w = mount(w, items, 1, 0);
      w = setControl(w, items, 0, 'set', set, PPE).world;
      w = setControl(w, items, 0, 'on', 1, PPE).world;
      w = run(w, items, 800, 1);
      return w.states[1].s3;
    };
    const room = run(createWorld(['ong-nghiem']), ['ong-nghiem'], 800, 1).states[0].s3;
    expect(at(37)).toBeLessThan(room);
    expect(at(80)).toBeGreaterThan(room);
  });
  it('nồi hấp 121 °C – 15 phút làm sạch đĩa petri nhiễm khuẩn; không mở được khi còn nóng', () => {
    const items = ['noi-hap', 'dia-petri'];
    let w = createWorld(items, [
      [0, 0, 0],
      [0.3, 0, 0]
    ]);
    w.states[1].contam = 40;
    w = doAction(w, items, 0, 'start', PPE).world;
    w = run(w, items, 1100, 1);
    expect(w.states[0].done).toBe(1);
    expect(w.states[1].contam).toBe(0);
    expect(doAction(w, items, 0, 'open', PPE).ok).toBe(false);
  });
  it('bình chữa cháy cần rút chốt rồi mới dập được đèn cồn', () => {
    const items = ['binh-chua-chay', 'den-con'];
    let w = createWorld(items);
    w = setControl(w, items, 1, 'on', 1, PPE).world;
    expect(doAction(w, items, 0, 'spray', PPE).ok).toBe(false);
    w = doAction(w, items, 0, 'pin', PPE).world;
    w = doAction(w, items, 0, 'spray', PPE).world;
    expect(w.states[1].on).toBe(0);
  });
  it('thùng chất thải nhận dung dịch từ cốc; HCl mở ngoài tủ hút bị nhắc', () => {
    const items = ['thung-thai', 'coc-thuy-tinh', 'chai-hcl', 'tu-hut'];
    let w = createWorld(items);
    w.pos[1] = [w.pos[0][0] + 0.4, 0, w.pos[0][2]];
    w = doAction(w, items, 0, 'dispose', PPE).world;
    expect(w.states[1].vol).toBe(0);
    expect(w.states[0].vol).toBe(150);
    w = setControl(w, items, 2, 'open', 1, PPE).world;
    w.pos[3] = [1.9, 0, 0.8];
    w.pos[2] = [-1.9, 0, -0.8];
    expect(sandboxAlerts(w, items, PPE).some((a) => a.text.includes('tủ hút'))).toBe(true);
    w.pos[3] = [-1.6, 0, -0.8];
    expect(sandboxAlerts(w, items, PPE).some((a) => a.text.includes('ngoài tủ hút'))).toBe(false);
    expect(addFromBottle(w, items, 2, 1, PPE).ok).toBe(true);
  });
});
