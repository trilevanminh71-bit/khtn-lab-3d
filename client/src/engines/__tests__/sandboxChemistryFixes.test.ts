/**
 * Kiểm thử cân bằng lượng chất ở chế độ Tự do thí nghiệm (đợt sửa C2, C4, C5, C8, G12).
 * Giá trị mong đợi tính tay từ phương trình: KMnO₄ 0,02 M; H₂O₂ 0,88 M; H₂SO₄ 1 M; HCl, AgNO₃, NaOH, BaCl₂, Na₂S₂O₃ 0,1 M;
 * iodine 0,1% ≈ 0,004 M; khí ở 25 °C, 1 bar: 24,79 L/mol.
 */
import { describe, expect, it } from 'vitest';
import { addToBeaker, amount, initMix, MIX_REACTIONS, MIX_SPECIES, mixLook, mixPh, pourBetween, reactOverTime, type MixSpecies } from '../sandboxMixing';
import { advanceWorld, createWorld, doAction, flaskExcessMl, flaskReducerMl, placeItem, readoutsFor, sandboxAlerts, setControl, type SandboxWorld, type SbState } from '../sandboxSim';
import { mulberry32 } from '../../utils/randomizer';
import { decodeScenario, scenarioCodeFrom } from '../../utils/sandboxScenario';

const PPE = { goggles: true, gloves: true, labelCheck: true };
const water = (vol: number): SbState => ({ ...initMix(), vol, T: 25 });
/** Rót lần lượt các chất vào cốc có `vol` mL nước, trả trạng thái và lời nhắc của lần rót cuối */
function mix(vol: number, ...adds: [MixSpecies, number][]): { s: SbState; msg: string } {
  let s = water(vol);
  let msg = '';
  for (const [sp, ml] of adds) {
    const r = addToBeaker(s, sp, ml, 1000);
    s = r.state;
    msg = r.message;
  }
  return { s, msg };
}
/** mmol H⁺, Cl⁻ và bạc còn trong cốc (kể cả trong kết tủa) */
const hMmol = (s: SbState): number => amount(s, 'h2so4') * 2 + amount(s, 'hcl') * 0.1 + (s.hno3 ?? 0);
const clMmol = (s: SbState): number =>
  (amount(s, 'hcl') + amount(s, 'nacl') + 2 * amount(s, 'bacl2')) * 0.1 + (s.cl ?? 0) + (s.agcl ?? 0);
const baMmol = (s: SbState): number => amount(s, 'bacl2') * 0.1 + (s.ba ?? 0) + (s.baso4 ?? 0);

describe('C4 – H⁺ theo dõi riêng với Cl⁻', () => {
  it('10 mL HCl + 10 mL AgNO₃: pH ≈ 1,30 trong 20 mL và ≈ 2,23 trong 170 mL', () => {
    for (const adds of [[['hcl', 10], ['agno3', 10]], [['agno3', 10], ['hcl', 10]]] as [MixSpecies, number][][]) {
      expect(mixPh(mix(0, ...adds).s)).toBeCloseTo(1.301, 3);
      const { s } = mix(150, ...adds);
      expect(mixPh(s)).toBeCloseTo(2.23, 2);
      expect(s.agcl).toBeCloseTo(1, 6);
      expect(hMmol(s)).toBeCloseTo(1, 6);
      expect(clMmol(s)).toBeCloseTo(1, 6);
    }
  });
  it('acid sinh ra vẫn trung hòa được NaOH và làm thiosulfate vẩn đục', () => {
    const { s } = mix(50, ['hcl', 10], ['agno3', 10], ['naoh', 10]);
    expect(mixPh(s)).toBe(7);
    const t = mix(50, ['hcl', 10], ['agno3', 10], ['thio', 5]).s;
    reactOverTime(t, 36000);
    expect(t.sulfur).toBeCloseTo(0.5, 4);
    expect(hMmol(t)).toBeCloseTo(0, 4);
  });
  it('trung hòa không làm mất Cl⁻: thêm AgNO₃ vẫn có AgCl', () => {
    const { s } = mix(50, ['hcl', 10], ['naoh', 10], ['agno3', 10]);
    expect(s.agcl).toBeCloseTo(1, 6);
    expect(mixPh(s)).toBe(7);
  });
  it('BaCl₂: tạo AgCl không làm mất Ba²⁺, tạo BaSO₄ không làm mất Cl⁻', () => {
    const a = mix(50, ['bacl2', 10], ['agno3', 20], ['h2so4', 1]).s;
    expect(a.agcl).toBeCloseTo(2, 6);
    expect(a.baso4).toBeCloseTo(1, 6);
    const b = mix(50, ['bacl2', 10], ['h2so4', 1], ['agno3', 20]).s;
    expect(b.baso4).toBeCloseTo(1, 6);
    expect(b.agcl).toBeCloseTo(2, 6);
    for (const s of [a, b]) {
      expect(baMmol(s)).toBeCloseTo(1, 6);
      expect(hMmol(s)).toBeCloseTo(2, 6);
    }
  });
  it('rót và lọc chia ion theo tỉ lệ, không thêm bớt', () => {
    const { s } = mix(80, ['hcl', 10], ['agno3', 10]);
    const r = pourBetween(s, water(0), 40, 250, true);
    expect(hMmol(r.a) + hMmol(r.b)).toBeCloseTo(1, 6);
    expect(mixPh(r.b)).toBeCloseTo(mixPh(s), 6);
    expect(r.b.agcl).toBe(0);
  });
  it('bảng số đọc ghi nitric acid sinh ra', () => {
    const items = ['coc-thuy-tinh'];
    const w = createWorld(items);
    w.states[0] = mix(50, ['hcl', 10], ['agno3', 10]).s;
    expect(readoutsFor(w, items, 0).find((r) => r.label.includes('Nitric acid'))?.value).toBe('1,00 mmol');
  });
});

describe('C2 – HCl cấp H⁺ cho KMnO₄', () => {
  const orders: [MixSpecies, number][][] = [
    [['hcl', 20], ['kmno4', 10], ['h2o2', 10]],
    [['hcl', 20], ['h2o2', 10], ['kmno4', 10]]
  ];
  it.each(orders)('20 mL HCl + 10 mL KMnO₄ + 10 mL H₂O₂: không có MnO₂, còn 14 mL HCl, pH ≈ 2,00', (...adds) => {
    const { s, msg } = mix(100, ...adds);
    expect(s.mno2).toBe(0);
    expect(amount(s, 'kmno4')).toBe(0);
    expect(amount(s, 'hcl')).toBeCloseTo(14, 6);
    expect(mixPh(s)).toBeCloseTo(2, 3);
    expect(s.o2).toBeCloseTo(0.5 * 24.79, 3);
    expect(amount(s, 'h2o2')).toBeCloseTo(10 - 0.5 / 0.88, 6);
    expect(clMmol(s)).toBeCloseTo(2, 6);
    expect(msg).toContain('Cl₂');
    expect(msg).toContain('sulfuric acid');
  });
  it('HCl thiếu: phần KMnO₄ còn lại mới tạo MnO₂', () => {
    // 3 mL HCl = 0,3 mmol H⁺ → 0,1 mmol MnO₄⁻ thành Mn²⁺, 0,1 mmol còn lại thành MnO₂
    const { s } = mix(100, ['hcl', 3], ['kmno4', 10], ['h2o2', 10]);
    expect(s.mno2).toBeCloseTo(0.1, 6);
    expect(hMmol(s)).toBeCloseTo(0, 6);
    expect(s.o2).toBeCloseTo((0.25 + 0.15) * 24.79, 3);
  });
  it('acid hóa bằng H₂SO₄ thì không nhắc Cl₂, vẫn tiêu thụ 3 H⁺ cho mỗi MnO₄⁻', () => {
    const { s, msg } = mix(100, ['h2so4', 10], ['kmno4', 10], ['h2o2', 10]);
    expect(msg).not.toContain('Cl₂');
    expect(amount(s, 'h2so4')).toBeCloseTo(9.7, 6);
  });
  it('KMnO₄ + ethanol có HCl: không tạo MnO₂, tiêu thụ 0,6 mmol H⁺; không acid thì toàn bộ thành MnO₂', () => {
    const { s } = mix(100, ['hcl', 20], ['kmno4', 10], ['ethanol', 10]);
    reactOverTime(s, 36000);
    expect(s.mno2).toBe(0);
    expect(hMmol(s)).toBeCloseTo(1.4, 4);
    const n = mix(100, ['kmno4', 10], ['ethanol', 10]).s;
    reactOverTime(n, 36000);
    expect(n.mno2).toBeCloseTo(0.2, 4);
  });
  it('cảnh báo trên bàn và khi rót cốc sang cốc', () => {
    const items = ['coc-thuy-tinh'];
    const w = createWorld(items);
    w.states[0] = mix(100, ['hcl', 10], ['kmno4', 10]).s;
    expect(sandboxAlerts(w, items, PPE).some((a) => a.level === 'warn' && a.text.includes('Cl₂'))).toBe(true);
    const r = pourBetween(mix(0, ['kmno4', 10]).s, mix(50, ['hcl', 10]).s, 10, 250);
    expect(r.message).toContain('Cl₂');
  });
});

describe('C8 – thiosulfate khử iodine', () => {
  it('hồ tinh bột + 2 mL iodine + 20 mL Na₂S₂O₃ → mất màu xanh tím', () => {
    const { s, msg } = mix(50, ['starch', 10], ['iodine', 2], ['thio', 20]);
    expect(amount(s, 'iodine')).toBe(0);
    // 0,008 mmol I₂ cần 0,016 mmol S₂O₃²⁻ = 0,16 mL
    expect(amount(s, 'thio')).toBeCloseTo(19.84, 6);
    expect(mixLook(s).text).toBe('trong suốt, không màu');
    expect(msg).toContain('iodine biến mất');
    expect(MIX_REACTIONS.filter((r) => s.rx & r.bit).some((r) => r.equation.includes('Na₂S₄O₆'))).toBe(true);
  });
  it('thiếu thiosulfate: iodine giảm đúng tỉ lệ 2 : 1 và vẫn xanh tím; thêm iodine dư thì xanh trở lại', () => {
    const { s } = mix(50, ['starch', 10], ['iodine', 50], ['thio', 1]);
    expect(amount(s, 'thio')).toBe(0);
    expect(amount(s, 'iodine')).toBeCloseTo(50 - 0.05 / 0.004, 6);
    expect(mixLook(s).text).toContain('xanh tím');
    const back = mix(50, ['starch', 10], ['iodine', 2], ['thio', 1], ['iodine', 50]);
    expect(mixLook(back.s).text).toContain('xanh tím');
    expect(back.msg).toContain('chuyển xanh tím');
  });
});

describe('G12 – danh pháp và kịch bản cũ', () => {
  it('dùng "sulfur", không dùng "lưu huỳnh"', () => {
    const s = mix(50, ['thio', 20], ['hcl', 20]);
    reactOverTime(s.s, 600);
    const text = [s.msg, mixLook(s.s).text, ...MIX_REACTIONS.map((r) => r.observe)].join(' ');
    expect(text).not.toContain('lưu huỳnh');
    expect(mixLook(s.s).text).toContain('sulfur');
  });
  it('link #sb= tạo trước đợt sửa vẫn mở được', () => {
    // Chuỗi cố định, mã hóa theo dạng v1: {"v":1,"n":"Chuan do","i":["buret","binh-non","chai-hcl"],"p":[[-50,0,35],[-48,2,35],[20,0,10]],"l":[-1,0,-1]}
    const url = 'https://khtn-lab-3d.vercel.app/#sb=eyJ2IjoxLCJuIjoiQ2h1YW4gZG8iLCJpIjpbImJ1cmV0IiwiYmluaC1ub24iLCJjaGFpLWhjbCJdLCJwIjpbWy01MCwwLDM1XSxbLTQ4LDIsMzVdLFsyMCwwLDEwXV0sImwiOlstMSwwLC0xXX0';
    const sc = decodeScenario(scenarioCodeFrom(url) ?? '');
    expect(sc?.items).toEqual(['buret', 'binh-non', 'chai-hcl']);
    expect(sc?.links).toEqual([-1, 0, -1]);
    expect(createWorld(sc?.items ?? []).states).toHaveLength(3);
  });
});

describe('C5 – bình nón: H₂O₂ được bảo toàn', () => {
  const items = ['buret', 'binh-non', 'chai-kmno4', 'chai-h2so4', 'chai-h2o2'];
  function flask(acidMl: number, h2o2Ml: number): SandboxWorld {
    let w = placeItem(createWorld(items), items, 1, 0, 0, 0, 0).world;
    for (const k of [2, 3, 4]) w = setControl(w, items, k, 'open', 1, PPE).world;
    w = doAction(w, items, 0, 'fill', PPE).world;
    if (acidMl) {
      w = setControl(w, items, 1, 'add', acidMl, PPE).world;
      w = doAction(w, items, 1, 'acid', PPE).world;
    }
    if (h2o2Ml) {
      w = setControl(w, items, 1, 'add', h2o2Ml, PPE).world;
      w = doAction(w, items, 1, 'h2o2', PPE).world;
    }
    return w;
  }
  const drops = (w: SandboxWorld, n: number): SandboxWorld => {
    let x = w;
    for (let k = 0; k < n; k++) x = doAction(x, items, 0, 'drop', PPE).world;
    return x;
  };
  it('1 mL H₂O₂ + 10 mL KMnO₄: còn 0,432 mL, 12,4 mL O₂; thêm MnO₂ và đợi: 17,1 mL O₂, vẫn không màu', () => {
    let w = drops(flask(5, 1), 200);
    let f = w.states[1];
    expect(f.h2o2).toBeCloseTo(0.432, 3);
    expect(f.o2).toBeCloseTo(12.395, 1);
    expect(flaskExcessMl(f)).toBe(0);
    expect(f.acid).toBeCloseTo(5 - 0.3, 6); // 0,2 mmol MnO₄⁻ cần 0,6 mmol H⁺ = 0,3 mL H₂SO₄ 1 M
    w = setControl(w, items, 1, 'cat', 1, PPE).world;
    for (let k = 0; k < 60; k++) {
      w = advanceWorld(w, items, 60);
      expect(flaskExcessMl(w.states[1])).toBe(0);
    }
    f = w.states[1];
    expect(f.h2o2).toBeCloseTo(0, 6);
    expect(f.o2).toBeCloseTo(17.1, 1);
    expect(readoutsFor(w, items, 1)[1].value).toBe('không màu');
  });
  it('dư KMnO₄ thì tím; thêm H₂O₂ sau đó thì mất màu', () => {
    let w = drops(flask(5, 1), 400); // 20 mL > 17,6 mL
    expect(flaskExcessMl(w.states[1])).toBeCloseTo(2.4, 4);
    w = doAction(w, items, 1, 'h2o2', PPE).world;
    expect(flaskExcessMl(w.states[1])).toBe(0);
    expect(w.states[1].h2o2).toBeCloseTo(2 - 20 / 17.6, 4);
  });
  it('mẫu chất khử: điểm tương đương vẫn ở 10,00 mL', () => {
    let w = doAction(flask(5, 0), items, 1, 'sample', PPE).world;
    w = drops(w, 200);
    expect(flaskExcessMl(w.states[1])).toBe(0);
    expect(flaskReducerMl(w.states[1])).toBeCloseTo(0, 6);
    w = drops(w, 1);
    expect(flaskExcessMl(w.states[1])).toBeCloseTo(0.05, 6);
    expect(readoutsFor(w, items, 1)[1].value).toContain('điểm tương đương');
  });
  it('không acid: 2MnO₄⁻ + 3H₂O₂ → 2MnO₂ + 3O₂ — nâu, H₂O₂ và O₂ khớp phương trình', () => {
    const f = drops(flask(0, 1), 200).states[1];
    expect(f.brown).toBe(1);
    expect(f.h2o2).toBeCloseTo(1 - 0.3 / 0.88, 5);
    expect(f.o2).toBeCloseTo(0.3 * 24.79, 1);
  });
  it('KMnO₄ không gặp chất khử thì giữ màu tím, không tự tạo MnO₂', () => {
    const f = drops(flask(0, 0), 20).states[1];
    expect(f.brown).toBe(0);
    expect(flaskExcessMl(f)).toBeCloseTo(1, 6);
  });
});

describe('Bảo toàn lượng chất khi trộn ngẫu nhiên', () => {
  it('Cl⁻, Ba²⁺, Ag⁺, SO₄²⁻ không tự sinh ra hay mất đi; không có lượng âm', () => {
    const rng = mulberry32(6);
    for (let run = 0; run < 200; run++) {
      let a = water(50);
      let b = water(20);
      const add = { cl: 0, ba: 0, ag: 0, so4: 0 };
      for (let k = 0; k < 12; k++) {
        const sp = MIX_SPECIES[Math.floor(rng() * MIX_SPECIES.length)];
        const ml = 1 + Math.floor(rng() * 20);
        if (rng() < 0.5) a = addToBeaker(a, sp, ml, 1e6).state;
        else b = addToBeaker(b, sp, ml, 1e6).state;
        if (sp === 'hcl' || sp === 'nacl') add.cl += ml * 0.1;
        if (sp === 'bacl2') {
          add.cl += ml * 0.2;
          add.ba += ml * 0.1;
        }
        if (sp === 'agno3') add.ag += ml * 0.1;
        if (sp === 'h2so4') add.so4 += ml;
        if (sp === 'cuso4') add.so4 += ml * 0.1;
        if (rng() < 0.3) ({ a, b } = pourBetween(a, b, 30, 1e6));
        reactOverTime(b, 20);
      }
      const sum = (f: (s: SbState) => number): number => f(a) + f(b);
      expect(sum(clMmol)).toBeCloseTo(add.cl, 4);
      expect(sum(baMmol)).toBeCloseTo(add.ba, 4);
      expect(sum((s) => amount(s, 'agno3') * 0.1 + s.agcl)).toBeCloseTo(add.ag, 4);
      expect(sum((s) => s.so4 + s.baso4)).toBeCloseTo(add.so4, 4);
      for (const v of [...Object.values(a), ...Object.values(b)]) expect(v).toBeGreaterThanOrEqual(0);
    }
  });
});

describe('Sửa sau rà soát W6', () => {
  const base = mix(50, ['naoh', 20], ['kmno4', 10]).s;
  it.each([['hcl', 20], ['h2so4', 1]] as [MixSpecies, number][])('trung hòa xong mới tới KMnO₄ + H₂O₂: %s vừa đủ trung hòa NaOH → MnO₂, pH 7', (acid, ml) => {
    const other = mix(50, [acid, ml], ['h2o2', 10]).s;
    for (const [from, to] of [[other, base], [base, other]]) {
      const r = pourBetween(from, to, from.vol, 250);
      // 2 mmol H⁺ + 2 mmol OH⁻ hết nhau; 0,2 mmol MnO₄⁻ → 0,2 mmol MnO₂ + 0,3 mmol O₂
      expect(r.b.mno2).toBeCloseTo(0.2, 6);
      expect(r.b.o2).toBeCloseTo(0.3 * 24.79, 3);
      expect(amount(r.b, 'naoh')).toBeCloseTo(0, 6);
      expect(mixPh(r.b)).toBe(7);
      expect(mixLook(r.b).text).toContain('kết tủa nâu đen');
      expect(r.message).not.toContain('Cl₂'); // HCl đã trung hòa hết, không còn là môi trường acid
    }
  });
  it('acid dư sau trung hòa mới acid hóa KMnO₄', () => {
    // HCl 30 mL = 3 mmol, trừ 2 mmol OH⁻ còn 1 mmol ≥ 0,6 mmol cần dùng → còn 0,4 mmol
    const r = pourBetween(mix(50, ['hcl', 30], ['h2o2', 10]).s, base, 90, 250);
    expect(r.b.mno2).toBe(0);
    expect(hMmol(r.b)).toBeCloseTo(0.4, 6);
    expect(clMmol(r.b)).toBeCloseTo(3, 6);
    expect(r.message).toContain('Cl₂');
  });
  it('bình nón có trạng thái thiếu trường (bản cũ chưa có `used`) không sinh NaN', () => {
    const items = ['buret', 'binh-non', 'chai-kmno4'];
    let w = placeItem(createWorld(items), items, 1, 0, 0, 0, 0).world;
    w = setControl(w, items, 2, 'open', 1, PPE).world;
    w = doAction(w, items, 0, 'fill', PPE).world;
    w.states[1] = { vol: 15, sample: 10, acid: 5, h2o2: 0, cat: 0, kmno4: 0, local: 0, o2: 0, swirl: 0, brown: 0, add: 5 };
    w = doAction(w, items, 0, 'drop', PPE).world;
    const f = w.states[1];
    for (const v of Object.values(f)) expect(Number.isFinite(v)).toBe(true);
    expect(f.used).toBeCloseTo(0.05, 9);
    expect(flaskReducerMl(f)).toBeCloseTo(9.95, 9);
  });
  it('ethanol vừa hết: lượng MnO₂ không âm vì sai số dấu phẩy động', () => {
    for (let k = 0; k < 5000; k++) {
      const s: SbState = { ...water(50), x_h2so4: 10, x_kmno4: 100, x_ethanol: 0.0501 + k * 1e-6 };
      reactOverTime(s, 36000);
      expect(s.mno2).toBeGreaterThanOrEqual(0);
    }
  });
  it('lời nhắc iodine khớp màu nhìn thấy khi còn một ít iodine', () => {
    const { s, msg } = mix(10, ['iodine', 1.04], ['thio', 0.08]);
    expect(amount(s, 'iodine')).toBeCloseTo(0.04, 6);
    expect(mixLook(s).text).toContain('iodine');
    expect(msg).toContain('nhạt bớt');
    expect(msg).not.toContain('khử hết');
  });
  it('phenolphthalein chỉ báo hồng khi còn dư OH⁻ sau khi tạo Cu(OH)₂', () => {
    const { s, msg } = mix(50, ['cuso4', 5], ['phenol', 1], ['naoh', 10]);
    expect(mixPh(s)).toBe(7);
    expect(msg).not.toContain('HỒNG');
    expect(s.rx & 128).toBe(0);
    const more = addToBeaker(s, 'naoh', 5, 250);
    expect(more.message).toContain('HỒNG');
    expect(mixLook(more.state).text).toContain('hồng');
  });
});
