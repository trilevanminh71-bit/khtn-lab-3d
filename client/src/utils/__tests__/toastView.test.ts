import { describe, expect, it } from 'vitest';
import { visibleToasts } from '../toastView';

const list = [
  { id: 1, text: 'Xong: Bảo hộ & kiểm tra nhãn' },
  { id: 2, text: 'Đeo đủ đồ bảo hộ trước đã.' },
  { id: 3, text: 'Đã ghi vào bảng.' }
];
const ids = (opts: Partial<Parameters<typeof visibleToasts>[1]>): number[] => visibleToasts(list, { narrow: false, incident: false, coach: false, ...opts }).map((t) => t.id);

describe('visibleToasts — thông báo nổi nào được hiện', () => {
  it('màn rộng giữ nguyên', () => {
    expect(ids({})).toEqual([1, 2, 3]);
  });

  it('màn hẹp chỉ giữ thông báo mới nhất', () => {
    expect(ids({ narrow: true })).toEqual([3]);
  });

  it('màn hẹp đang có hộp sự cố thì không chồng thêm thông báo', () => {
    expect(ids({ narrow: true, incident: true })).toEqual([]);
    expect(ids({ incident: true })).toEqual([1, 2, 3]);
  });

  it('thanh hướng dẫn đang hiện thì bỏ thông báo "Xong: …"', () => {
    expect(ids({ coach: true })).toEqual([2, 3]);
    expect(visibleToasts([list[1], list[0]], { narrow: true, incident: false, coach: true }).map((t) => t.id)).toEqual([2]);
  });
});
