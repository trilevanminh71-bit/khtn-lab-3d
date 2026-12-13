/**
 * Kiểm thử bộ thiết bị bổ sung cho 3 môn (engines/sandboxPlus + hóa chất mới trong sandboxMixing):
 * Vật lí — xe lăn (a = mg/(M+m)), lò xo Hooke, đòn bẩy, la bàn, khối lượng riêng, nhiệt lượng kế, đồng hồ vạn năng;
 * Hóa học — Cu(OH)₂, BaSO₄, thiosulfate (nhiệt độ), pipet, giấy quỳ, que đóm, quang phổ, điện phân, chưng cất;
 * Sinh học — li tâm, tủ cấy vô trùng, que cấy, quang hợp, hô hấp, DNA; An toàn — bộ xử lí tràn, chăn chữa cháy.
 */
import { describe, expect, it } from 'vitest';
import { EQUIPMENT } from '../../data/equipmentCatalog';
import { addToBeaker, initMix, mixLook, mixPh, reactOverTime } from '../sandboxMixing';
import { absorbance, calorimeterT, cartAccel, compassHeading, dnaStats, PLUS_IDS, springStretch } from '../sandboxPlus';
import { actionAmountMl, addFromBottle, advanceWorld, controlsFor, createWorld, doAction, placeItem, pourBeaker, readoutsFor, sandboxAlerts, setControl, type SandboxWorld } from '../sandboxSim';

const PPE = { goggles: true, gloves: true, labelCheck: true };
const beaker = (vol = 100) => ({ vol, T: 25, ...initMix() });
const run = (w: SandboxWorld, items: string[], seconds: number, step = 0.5): SandboxWorld => {
  let x = w;
  for (let t = 0; t < seconds; t += step) x = advanceWorld(x, items, step);
  return x;
};
const read = (w: SandboxWorld, items: string[], slot: number, label: string): string =>
  readoutsFor(w, items, slot).find((r) => r.label === label)?.value ?? '';
const act = (w: SandboxWorld, items: string[], slot: number, key: string) => doAction(w, items, slot, key, PPE);
/** Đặt dụng cụ b cách dụng cụ a một khoảng d (m) theo trục x */
const near = (w: SandboxWorld, a: number, b: number, d = 0.3): void => {
  w.pos[b] = [w.pos[a][0] + d, 0, w.pos[a][2]];
};

describe('Danh mục thiết bị bổ sung', () => {
  it('đủ thiết bị cho cả 3 môn, mỗi thiết bị có điều khiển và số đọc', () => {
    const ids = new Set(EQUIPMENT.map((e) => e.id));
    for (const id of PLUS_IDS) {
      expect(ids.has(id), id).toBe(true);
      expect(controlsFor(id).length, id).toBeGreaterThan(0);
      expect(readoutsFor(createWorld([id]), [id], 0).length, id).toBeGreaterThan(0);
    }
    for (const sub of ['physics', 'chemistry', 'biology'] as const)
      expect(EQUIPMENT.filter((e) => e.subjects.includes(sub) && e.category !== 'safety').length, sub).toBeGreaterThanOrEqual(25);
    expect(new Set(EQUIPMENT.map((e) => e.id)).size).toBe(EQUIPMENT.length);
  });
});

describe('Vật lí', () => {
  it('xe lăn: a = mg/(M+m), quãng 1 m đo lại đúng gia tốc', () => {
    expect(cartAccel(0.5, 50)).toBeCloseTo((0.05 * 9.8) / 0.55, 6);
    const items = ['xe-lan'];
    let w = createWorld(items);
    w = act(w, items, 0, 'release').world;
    w = run(w, items, 5, 0.01);
    expect(w.states[0].x).toBe(1);
    expect(w.states[0].t).toBeCloseTo(Math.sqrt(2 / cartAccel(0.5, 50)), 3);
    expect(read(w, items, 0, 'Gia tốc đo (a = 2s/t²)')).toBe(read(w, items, 0, 'Gia tốc lí thuyết').split(' ')[0] + ' m/s²');
  });
  it('lò xo Hooke: k = 25 N/m; quá 6 quả thì biến dạng dư', () => {
    expect(springStretch(4)).toBeCloseTo((4 * 0.05 * 9.8) / 25, 6);
    const items = ['lo-xo-hooke'];
    let w = setControl(createWorld(items), items, 0, 'n', 4, PPE).world;
    expect(read(w, items, 0, 'k = F/Δl')).toBe('25,0 N/m');
    w = setControl(w, items, 0, 'n', 8, PPE).world;
    expect(w.states[0].over).toBe(1);
    expect(sandboxAlerts(w, items, PPE).some((a) => a.text.includes('giới hạn đàn hồi'))).toBe(true);
  });
  it('đòn bẩy cân bằng khi n₁d₁ = n₂d₂', () => {
    const items = ['don-bay'];
    let w = createWorld(items);
    for (const [k, v] of [['nL', 2], ['dL', 3], ['nR', 3], ['dR', 2]] as const) w = setControl(w, items, 0, k, v, PPE).world;
    expect(read(w, items, 0, 'Đòn bẩy')).toContain('CÂN BẰNG');
    w = setControl(w, items, 0, 'dR', 4, PPE).world;
    expect(read(w, items, 0, 'Đòn bẩy')).toContain('phải');
  });
  it('la bàn chỉ Bắc khi xa nam châm, lệch khi đặt gần và đổi chiều khi lật nam châm', () => {
    const items = ['la-ban', 'nam-cham'];
    const w = createWorld(items);
    w.pos[1] = [1.9, 0, 0.9];
    w.pos[0] = [-1.9, 0, -0.9];
    expect(Math.abs(compassHeading(w, items, 0).deg)).toBeLessThan(3);
    w.pos[1] = [0, 0, 0];
    w.pos[0] = [0, 0, -0.2]; // phía Bắc của nam châm, gần trung trực
    const a = compassHeading(w, items, 0).deg;
    w.states[1].flip = 1;
    const b = compassHeading(w, items, 0).deg;
    expect(Math.abs(a)).toBeGreaterThan(30);
    expect(Math.sign(a)).toBe(-Math.sign(b));
  });
  it('khối lượng riêng nhôm 2,70 g/cm³; gỗ nổi', () => {
    const items = ['bo-khoi-luong-rieng'];
    let w = act(createWorld(items), items, 0, 'weigh').world;
    w = act(w, items, 0, 'drop').world;
    expect(read(w, items, 0, 'D = m/V')).toBe('2,70 g/cm³');
    w = setControl(w, items, 0, 'obj', 3, PPE).world;
    expect(act(w, items, 0, 'drop').message).toContain('NỔI');
  });
  it('nhiệt lượng kế: trộn bằng nhau thấp hơn 50 °C vì cốc nhôm thu nhiệt', () => {
    const T = calorimeterT(100, 100);
    expect(T).toBeLessThan(50);
    expect(T).toBeGreaterThan(47);
  });
  it('đồng hồ vạn năng đo U, I của bảng mạch; đo Ω khi mạch có điện thì báo lỗi', () => {
    const items = ['bang-mach-dien', 'dong-ho-van-nang'];
    let w = createWorld(items);
    near(w, 0, 1);
    w = setControl(w, items, 0, 'k', 1, PPE).world;
    w = act(w, items, 1, 'measure').world;
    expect(read(w, items, 1, 'Số đọc')).toBe('6,00 V');
    w = setControl(w, items, 1, 'mode', 1, PPE).world;
    w = act(w, items, 1, 'measure').world;
    expect(read(w, items, 1, 'Số đọc')).toBe('0,600 A');
    w = setControl(w, items, 1, 'mode', 2, PPE).world;
    expect(act(w, items, 1, 'measure').ok).toBe(false);
    w = setControl(w, items, 0, 'k', 0, PPE).world;
    w = act(w, items, 1, 'measure').world;
    expect(read(w, items, 1, 'Số đọc')).toBe('10,00 Ω');
  });
});

describe('Hóa học', () => {
  it('CuSO₄ xanh lam; + NaOH → Cu(OH)₂ (sau khi trung hòa acid); + BaCl₂ → BaSO₄', () => {
    let s = addToBeaker(beaker(50), 'cuso4', 10, 250).state;
    expect(mixLook(s).text).toContain('xanh lam');
    s = addToBeaker(s, 'naoh', 10, 250).state;
    expect(s.cuoh2).toBeCloseTo(0.5, 3);
    s = addToBeaker(s, 'bacl2', 20, 250).state;
    expect(s.baso4).toBeCloseTo(1, 3);
    expect(mixLook(s).text).toContain('BaSO₄');
    // Acid dư thì NaOH bị trung hòa trước, chưa có Cu(OH)₂
    let t = addToBeaker(beaker(50), 'hcl', 20, 250).state;
    t = addToBeaker(t, 'cuso4', 10, 250).state;
    t = addToBeaker(t, 'naoh', 10, 250).state;
    expect(t.cuoh2).toBe(0);
  });
  it('BaCl₂ nhận biết sulfate của H₂SO₄, kết tủa không làm mất tính acid', () => {
    let s = addToBeaker(beaker(100), 'h2so4', 1, 250).state;
    const ph = mixPh(s);
    s = addToBeaker(s, 'bacl2', 10, 250).state;
    expect(s.baso4).toBeCloseTo(1, 3);
    expect(mixPh(s)).toBeCloseTo(ph + Math.log10(111 / 101), 6);
  });
  it('thiosulfate + acid: đục dần, nóng hơn thì nhanh hơn', () => {
    const cloud = (T: number): number => {
      const s: Record<string, number> = { ...addToBeaker(addToBeaker(beaker(50), 'thio', 20, 250).state, 'hcl', 20, 250).state, T };
      for (let t = 0; t < 30; t++) reactOverTime(s, 1);
      return s.sulfur;
    };
    expect(cloud(25)).toBeGreaterThan(0);
    expect(cloud(45)).toBeGreaterThan(cloud(25) * 1.5);
  });
  it('pipet chuyển đúng 10 mL kèm thành phần; giấy quỳ đọc pH', () => {
    const items = ['coc-thuy-tinh', 'pipet', 'coc-thuy-tinh', 'giay-quy'];
    let w = createWorld(items);
    w.states[0] = addToBeaker(beaker(90), 'naoh', 10, 250).state;
    w.states[2] = beaker(0);
    near(w, 0, 1, 0.3);
    near(w, 0, 2, -0.6);
    w = act(w, items, 1, 'suck').world;
    expect(w.states[0].vol).toBeCloseTo(90, 6);
    w = act(w, items, 1, 'release').world;
    expect(w.states[2].vol).toBeCloseTo(10, 6);
    expect(w.states[2].x_naoh).toBeCloseTo(1, 6);
    near(w, 2, 3, 0.2);
    w = act(w, items, 3, 'dip').world;
    expect(read(w, items, 3, 'Quỳ tím')).toContain('xanh');
  });
  it('que đóm còn tàn đỏ bùng cháy khi có O₂', () => {
    const items = ['den-con', 'que-dom', 'coc-thuy-tinh'];
    let w = createWorld(items);
    near(w, 0, 1, 0.3);
    near(w, 0, 2, 0.7);
    expect(act(w, items, 1, 'light').ok).toBe(false);
    w = setControl(w, items, 0, 'on', 1, PPE).world;
    w = act(w, items, 1, 'light').world;
    w = act(w, items, 1, 'blow').world;
    expect(act(w, items, 1, 'test').message).toContain('tắt dần');
    w = act(w, items, 1, 'light').world;
    w = act(w, items, 1, 'blow').world;
    w.states[2].o2 = 40;
    expect(act(w, items, 1, 'test').message).toContain('BÙNG CHÁY');
  });
  it('quang phổ: A tỉ lệ nồng độ KMnO₄ ở 525 nm (Lambert – Beer)', () => {
    const a1 = absorbance(addToBeaker(beaker(90), 'kmno4', 1, 250).state, 525);
    const a2 = absorbance(addToBeaker(beaker(90), 'kmno4', 2, 250).state, 525);
    expect(a1).toBeCloseTo(2455 * 0.02 * (1 / 91), 4);
    expect(a2 / a1).toBeCloseTo((2 * 91) / 92, 3);
    expect(absorbance(addToBeaker(beaker(90), 'kmno4', 1, 250).state, 810)).toBe(0);
  });
  it('điện phân nước: V(H₂) = 2 V(O₂), lượng khí = I·t/(2F)', () => {
    const items = ['binh-dien-phan'];
    let w = setControl(createWorld(items), items, 0, 'on', 1, PPE).world;
    w = run(w, items, 600, 1);
    const s = w.states[0];
    expect(s.h2 / s.o2).toBeCloseTo(2, 6);
    expect(s.h2).toBeCloseTo(((0.8 * 600) / (2 * 96485)) * 24790, 3);
  });
  it('chưng cất: có nước làm lạnh thì thu nước cất; quên nước lạnh thì cảnh báo', () => {
    const items = ['bo-chung-cat'];
    let w = setControl(createWorld(items), items, 0, 'heat', 1, PPE).world;
    expect(sandboxAlerts(w, items, PPE).some((a) => a.text.includes('nước làm lạnh'))).toBe(true);
    w = setControl(w, items, 0, 'cool', 1, PPE).world;
    w = run(w, items, 900, 1);
    expect(w.states[0].out).toBeGreaterThan(20);
    expect(w.states[0].vol).toBeLessThan(80);
  });
});

describe('Sinh học', () => {
  it('máy li tâm: số ống lẻ thì không chạy; RCF 3000 vòng/phút ≈ 1006 g', () => {
    const items = ['may-ly-tam'];
    let w = setControl(createWorld(items), items, 0, 'tubes', 3, PPE).world;
    expect(act(w, items, 0, 'start').ok).toBe(false);
    w = setControl(w, items, 0, 'tubes', 4, PPE).world;
    w = act(w, items, 0, 'start').world;
    expect(read(w, items, 0, 'Lực li tâm')).toContain('1006');
    w = run(w, items, 61, 1);
    expect(w.states[0].done).toBe(1);
  });
  it('mở đĩa petri trong tủ cấy vô trùng thì không nhiễm khuẩn', () => {
    const items = ['dia-petri', 'tu-cay-vo-trung', 'dia-petri'];
    let w = createWorld(items);
    near(w, 1, 0, 0.3);
    w.pos[2] = [w.pos[1][0] + 1.5, 0, w.pos[1][2]];
    w = setControl(w, items, 0, 'lid', 0, PPE).world;
    w = setControl(w, items, 2, 'lid', 0, PPE).world;
    w = run(w, items, 120, 1);
    expect(w.states[0].contam).toBe(0);
    expect(w.states[2].contam).toBeGreaterThan(0);
  });
  it('que cấy phải hơ lửa rồi đợi nguội', () => {
    const items = ['den-con', 'que-cay', 'dia-petri'];
    let w = createWorld(items);
    near(w, 0, 1, 0.3);
    near(w, 1, 2, 0.3);
    w = setControl(w, items, 0, 'on', 1, PPE).world;
    w = act(w, items, 1, 'flame').world;
    w = setControl(w, items, 2, 'lid', 0, PPE).world;
    expect(act(w, items, 1, 'streak').message).toContain('còn nóng');
    w = act(w, items, 1, 'flame').world;
    w = run(w, items, 11, 1);
    w = act(w, items, 1, 'streak').world;
    expect(w.states[2].contam).toBeLessThan(5); // chỉ nhiễm nhẹ do mở nắp ngoài tủ, không bị +20 vì que bẩn
    expect(w.states[2].cover).toBeGreaterThanOrEqual(3);
  });
  it('quang hợp: đèn gần hơn → nhiều bọt hơn; thiếu CO₂ → ít bọt', () => {
    const items = ['bo-quang-hop'];
    const w = createWorld(items);
    const r20 = Number(read(w, items, 0, 'Tốc độ thải O₂').split(' ')[0].replace(',', '.'));
    const w2 = setControl(w, items, 0, 'd', 10, PPE).world;
    const r10 = Number(read(w2, items, 0, 'Tốc độ thải O₂').split(' ')[0].replace(',', '.'));
    const w3 = setControl(w2, items, 0, 'co2', 0, PPE).world;
    const r0 = Number(read(w3, items, 0, 'Tốc độ thải O₂').split(' ')[0].replace(',', '.'));
    expect(r10).toBeGreaterThan(r20);
    expect(r0).toBeLessThan(r10 * 0.5);
  });
  it('hô hấp: hạt nảy mầm làm đục nước vôi, hạt luộc chín thì không', () => {
    const items = ['bo-ho-hap'];
    let w = run(createWorld(items), items, 900, 5);
    expect(read(w, items, 0, 'Nước vôi trong')).toContain('đục trắng');
    w = setControl(w, items, 0, 'seed', 1, PPE).world;
    w = run(w, items, 900, 5);
    expect(read(w, items, 0, 'Nước vôi trong')).toBe('trong');
  });
  it('DNA: N = 3000, G+X = 40% → L = 5100 Å, H = 3600', () => {
    const d = dnaStats(3000, 40);
    expect(d.A).toBe(900);
    expect(d.G).toBe(600);
    expect(d.L).toBe(5100);
    expect(d.H).toBe(3600);
    expect(d.C).toBe(150);
  });
});

describe('An toàn bổ sung', () => {
  it('bộ xử lí tràn làm sạch bàn; chăn chữa cháy dập đèn cồn', () => {
    const items = ['den-con', 'chan-chay', 'bo-xu-ly-tran'];
    let w = createWorld(items);
    near(w, 0, 1, 0.4);
    w = setControl(w, items, 0, 'on', 1, PPE).world;
    w = act(w, items, 1, 'cover').world;
    expect(w.states[0].on).toBe(0);
    w.spill = 30;
    w.spillHazard = 2;
    const r = act(w, items, 2, 'clean');
    expect(r.message).toContain('trung hòa');
    expect(r.world.spill).toBe(0);
  });
});

describe('Chọn lượng mL khi rót / lấy', () => {
  it('cốc rót thêm, đổ bớt, rót sang cốc khác và rót từ chai theo lượng đã chọn', () => {
    const items = ['coc-thuy-tinh', 'coc-thuy-tinh', 'chai-naoh'];
    let w = createWorld(items);
    w = setControl(w, items, 0, 'ml', 10, PPE).world;
    w = act(w, items, 0, 'pour').world;
    expect(w.states[0].vol).toBe(160);
    w = act(w, items, 0, 'empty').world;
    expect(w.states[0].vol).toBe(150);
    w = pourBeaker(w, items, 0, 1).world;
    expect(w.states[1].vol).toBe(160);
    w = setControl(w, items, 2, 'open', 1, PPE).world;
    w = setControl(w, items, 0, 'bml', 2, PPE).world;
    w = addFromBottle(w, items, 2, 0, PPE).world;
    expect(w.states[0].x_naoh).toBe(2);
    expect(actionAmountMl('coc-thuy-tinh', w.states[0], 'pour')).toBe(10);
  });
  it('bình nón, phễu lọc, chén sứ dùng lượng đã chọn', () => {
    const items = ['binh-non', 'chai-h2so4', 'coc-thuy-tinh', 'chen-su', 'pheu-loc', 'coc-thuy-tinh'];
    let w = createWorld(items);
    w = setControl(w, items, 1, 'open', 1, PPE).world;
    w = setControl(w, items, 0, 'add', 2, PPE).world;
    w = act(w, items, 0, 'acid').world;
    expect(w.states[0].acid).toBe(2);
    near(w, 2, 3, 0.4);
    w = setControl(w, items, 3, 'ml', 5, PPE).world;
    w = act(w, items, 3, 'take').world;
    expect(w.states[3].vol).toBeCloseTo(5, 6);
    w = setControl(w, items, 3, 'ml', 20, PPE).world;
    w = act(w, items, 3, 'take').world;
    expect(act(w, items, 3, 'take').ok).toBe(false); // 25 + 20 > 30 mL
    w.pos[5] = [2, 0, 0];
    w = placeItem(w, items, 4, w.pos[5][0], 0.3, w.pos[5][2], 5).world;
    w.pos[2] = [w.pos[5][0] - 0.5, 0, w.pos[5][2]];
    w = setControl(w, items, 4, 'ml', 10, PPE).world;
    const before = w.states[5].vol;
    w = act(w, items, 4, 'filter').world;
    expect(w.states[5].vol - before).toBeCloseTo(10, 6);
  });
});
