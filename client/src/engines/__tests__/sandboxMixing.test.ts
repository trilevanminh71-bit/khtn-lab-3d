/**
 * Kiểm thử trộn chất & phản ứng ở chế độ Tự do thí nghiệm (engines/sandboxMixing + nối vào sandboxSim).
 * Kiểm: KMnO₄ + H₂O₂ có/không acid, tinh bột + iodine, KMnO₄ + ethanol theo thời gian, rót cốc → cốc, an toàn.
 */
import { describe, expect, it } from 'vitest';
import { addToBeaker, amount, mixLook, pourBetween } from '../sandboxMixing';
import { addFromBottle, advanceWorld, createWorld, doAction, placeItem, pourBeaker, sandboxAlerts, setControl } from '../sandboxSim';

const PPE = { goggles: true, gloves: true, labelCheck: true };

function beaker(): ReturnType<typeof createWorld>['states'][number] {
  return createWorld(['coc-thuy-tinh']).states[0];
}

describe('Trộn chất trong cốc', () => {
  it('KMnO₄ + H₂O₂ có acid: mất màu tím, sinh O₂, không kết tủa', () => {
    let s = addToBeaker(beaker(), 'h2so4', 10, 250).state;
    s = addToBeaker(s, 'kmno4', 10, 250).state;
    expect(mixLook(s).text).toContain('tím');
    const r = addToBeaker(s, 'h2o2', 10, 250);
    expect(r.message).toContain('Màu tím biến mất');
    expect(amount(r.state, 'kmno4')).toBeLessThan(0.01);
    expect(r.state.o2).toBeGreaterThan(0);
    expect(r.state.mno2).toBe(0);
    expect(mixLook(r.state).text).not.toContain('tím');
  });

  it('KMnO₄ + H₂O₂ không acid: kết tủa nâu đen MnO₂', () => {
    const s = addToBeaker(beaker(), 'kmno4', 10, 250).state;
    const r = addToBeaker(s, 'h2o2', 10, 250);
    expect(r.state.mno2).toBeGreaterThan(0);
    expect(mixLook(r.state).text).toContain('kết tủa');
    expect(r.state.rx & 2).toBe(2);
  });

  it('tinh bột + iodine → xanh tím; đun nóng thì nhạt màu', () => {
    let s = addToBeaker(beaker(), 'starch', 10, 250).state;
    s = addToBeaker(s, 'iodine', 10, 250).state;
    expect(mixLook(s).text).toContain('xanh tím');
    expect(mixLook({ ...s, T: 90 }).text).not.toContain('xanh tím');
  });

  it('KMnO₄ + ethanol mất màu dần theo thời gian', () => {
    const items = ['coc-thuy-tinh'];
    let w = createWorld(items);
    w.states[0] = addToBeaker(addToBeaker(w.states[0], 'kmno4', 10, 250).state, 'ethanol', 10, 250).state;
    const k0 = amount(w.states[0], 'kmno4');
    for (let i = 0; i < 60; i++) w = advanceWorld(w, items, 10);
    expect(amount(w.states[0], 'kmno4')).toBeLessThan(k0 * 0.01);
    expect(w.states[0].rx & 4).toBe(4);
  });

  it('rót cốc → cốc: trộn chất và phản ứng ở cốc nhận', () => {
    const a = addToBeaker(beaker(), 'kmno4', 20, 250).state;
    const b = addToBeaker(addToBeaker(beaker(), 'h2so4', 10, 250).state, 'h2o2', 10, 250).state;
    const r = pourBetween(a, b, 50, 250);
    expect(r.ok).toBe(true);
    expect(r.a.vol).toBeCloseTo(a.vol - 50, 5);
    expect(r.b.o2).toBeGreaterThan(0);
  });
});

describe('Rót trong bàn thí nghiệm tự do', () => {
  it('chai phải mở nắp mới rót được vào cốc', () => {
    const items = ['coc-thuy-tinh', 'chai-kmno4'];
    let w = createWorld(items);
    expect(addFromBottle(w, items, 1, 0, PPE).ok).toBe(false);
    w = setControl(w, items, 1, 'open', 1, PPE).world;
    const r = addFromBottle(w, items, 1, 0, PPE);
    expect(r.ok).toBe(true);
    expect(amount(r.world.states[0], 'kmno4')).toBe(10);
  });

  it('rót sang cốc thứ hai và tràn thì đổ ra bàn', () => {
    const items = ['coc-thuy-tinh', 'coc-thuy-tinh'];
    let w = createWorld(items);
    w = doAction(w, items, 1, 'pour', PPE).world; // cốc 2: 200 mL
    w = doAction(w, items, 1, 'pour', PPE).world; // 250 mL
    const r = pourBeaker(w, items, 0, 1);
    expect(r.ok).toBe(true);
    expect(r.world.spill).toBeGreaterThan(0);
  });

  it('rót nước vào acid bị nhắc sai quy tắc', () => {
    const items = ['coc-thuy-tinh'];
    let w = createWorld(items);
    for (let i = 0; i < 3; i++) w = doAction(w, items, 0, 'empty', PPE).world;
    w.states[0] = addToBeaker(w.states[0], 'h2so4', 10, 250).state;
    expect(doAction(w, items, 0, 'pour', PPE).message).toContain('NƯỚC VÀO ACID');
  });

  it('cốc có cồn đặt trên đèn cồn đang cháy → cảnh báo nguy hiểm', () => {
    const items = ['den-con', 'coc-thuy-tinh'];
    let w = createWorld(items);
    w.states[1] = addToBeaker(w.states[1], 'ethanol', 10, 250).state;
    w = placeItem(w, items, 1, w.pos[0][0], 0, w.pos[0][2]).world;
    w = setControl(w, items, 0, 'on', 1, PPE).world;
    expect(sandboxAlerts(w, items, PPE).some((a) => a.level === 'danger' && a.text.includes('cồn'))).toBe(true);
  });
});

describe('Kịch bản Thí nghiệm tự do (lưu & chia sẻ QR)', () => {
  it('mã hóa → giải mã giữ dụng cụ, vị trí (cm) và lắp ghép; link #sb= đọc lại được', async () => {
    const { decodeScenario, encodeScenario, scenarioCodeFrom, scenarioUrl } = await import('../../utils/sandboxScenario');
    const sc = { name: 'Đun nước bằng đèn cồn', items: ['den-con', 'coc-thuy-tinh', 'nhiet-ke'], pos: [[-0.5, 0, 0.35], [-0.5, 0.225, 0.35], [-0.45, 0.235, 0.35]], links: [-1, 0, 1] };
    const back = decodeScenario(encodeScenario(sc));
    expect(back?.name).toBe(sc.name);
    expect(back?.items).toEqual(sc.items);
    expect(back?.links).toEqual(sc.links);
    expect(back?.pos[1][1]).toBeCloseTo(0.23, 2);
    const url = scenarioUrl(sc, 'https://khtn-lab-3d.vercel.app/');
    expect(decodeScenario(scenarioCodeFrom(url) ?? '')?.items.length).toBe(3);
  });

  it('từ chối mã hỏng hoặc dụng cụ lạ', async () => {
    const { decodeScenario, encodeScenario } = await import('../../utils/sandboxScenario');
    expect(decodeScenario('khong-phai-ma')).toBeNull();
    expect(decodeScenario(encodeScenario({ name: 'x', items: ['dung-cu-la'], pos: [[0, 0, 0]], links: [-1] }))).toBeNull();
  });
});
