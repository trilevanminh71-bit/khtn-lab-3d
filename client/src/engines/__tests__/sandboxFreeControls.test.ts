/**
 * Kiểm thử: thông số số của dụng cụ Thí nghiệm tự do chỉnh tự do (không chỉ theo nấc).
 * Đầu vào : setControl với giá trị bất kì; Đầu ra: giá trị được làm tròn theo bước, kẹp trong khoảng của dụng cụ;
 * công thức dùng giá trị liên tục (nội suy) cho kết quả hợp lí giữa các nấc cũ.
 */
import { describe, expect, it } from 'vitest';
import { EQUIPMENT } from '../../data/equipmentCatalog';
import { controlsFor, createWorld, initState, setControl, snapTo } from '../sandboxSim';
import { absorbance, interp } from '../sandboxPlus';

const PPE = { goggles: true, gloves: true, labelCheck: true };

describe('Chỉnh thông số linh hoạt', () => {
  it('góc máng nghiêng nhận giá trị lẻ (12°) và kẹp ngoài khoảng', () => {
    const items = ['mang-nghieng'];
    let w = createWorld(items);
    let r = setControl(w, items, 0, 'angle', 12, PPE);
    expect(r.ok).toBe(true);
    expect(r.world.states[0].angle).toBe(12);
    w = r.world;
    r = setControl(w, items, 0, 'angle', 90, PPE);
    expect(r.world.states[0].angle).toBe(45);
    r = setControl(w, items, 0, 'angle', Number.NaN, PPE);
    expect(r.ok).toBe(false);
  });

  it('lượng rót của cốc chỉnh từng mL, bình nón theo bước 0,5 mL', () => {
    const items = ['coc-thuy-tinh', 'binh-non'];
    const w = createWorld(items);
    expect(setControl(w, items, 0, 'ml', 37, PPE).world.states[0].ml).toBe(37);
    expect(setControl(w, items, 1, 'add', 2.3, PPE).world.states[1].add).toBe(2.5);
  });

  it('nấc có tên (vật kính, thang đo) vẫn rời rạc như máy thật', () => {
    const items = ['kinh-hien-vi'];
    const w = createWorld(items);
    expect(setControl(w, items, 0, 'obj', 25, PPE).ok).toBe(false);
  });

  it('mọi khoảng tự do hợp lệ và chứa giá trị mặc định của dụng cụ', () => {
    for (const e of EQUIPMENT)
      for (const c of controlsFor(e.id))
        if (c.kind === 'steps' && c.free) {
          expect(c.free.min, `${e.id}.${c.key}`).toBeLessThan(c.free.max);
          const v = initState(e.id)[c.key];
          expect(v, `${e.id}.${c.key}`).toBeGreaterThanOrEqual(c.free.min);
          expect(v, `${e.id}.${c.key}`).toBeLessThanOrEqual(c.free.max);
        }
  });

  it('làm tròn theo bước không sinh sai số dấu phẩy động', () => {
    expect(snapTo(0.3, 0, 1, 0.1)).toBe(0.3);
    expect(snapTo(7.26, 0, 10, 0.5)).toBe(7.5);
  });

  it('nội suy và độ hấp thụ ở bước sóng giữa hai nấc cũ', () => {
    expect(interp([[0, 0], [10, 100]], 2.5)).toBe(25);
    const s = { ...initState('may-quang-pho'), vol: 10, x_kmno4: 1 } as Record<string, number>;
    const a525 = absorbance(s, 525);
    const a570 = absorbance(s, 570);
    expect(a570).toBeGreaterThan(absorbance(s, 620));
    expect(a570).toBeLessThan(a525);
  });
});
