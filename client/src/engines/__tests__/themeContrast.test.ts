/** Tương phản chữ / nền ≥ 4,5 : 1 ở giao diện sáng, tối, tương phản cao và mù màu (G1, G2, G17, Q10, Q11), tính từ CSS thật. */
import { beforeAll, describe, expect, it } from 'vitest';
import { accessibilityClasses } from '../../utils/accessibilityClasses';
import { CssCascade } from './helpers/cssCascade';

const BODY = ['bg-slate-950', 'text-slate-100'];
const MODES: Array<[string, string[]]> = [false, true].flatMap((light) =>
  [
    { highContrast: false, colorBlindMode: 'none' as const },
    { highContrast: true, colorBlindMode: 'none' as const },
    { highContrast: false, colorBlindMode: 'deuteranopia' as const },
    { highContrast: false, colorBlindMode: 'protanopia' as const },
    { highContrast: false, colorBlindMode: 'tritanopia' as const },
    { highContrast: true, colorBlindMode: 'deuteranopia' as const }
  ].map((s): [string, string[]] => [
    `${light ? 'sáng' : 'tối'}${s.highContrast ? ' + tương phản cao' : ''} + mù màu ${s.colorBlindMode}`,
    [...(light ? ['theme-light'] : []), ...accessibilityClasses({ ...s, reducedMotion: false })]
  ])
);

let css: CssCascade;
beforeAll(async () => {
  css = await CssCascade.load();
});

describe.each(MODES)('Tương phản — %s', (_name, html) => {
  const failing = (cases: string[]): string[] =>
    cases.flatMap((c) => {
      const r = css.contrast([html, BODY, ...c.split(' > ').map((x) => x.split(' '))]);
      return r >= 4.5 ? [] : [`${c}: ${r.toFixed(2)}`];
    });

  it('chữ trạng thái đọc được trên thẻ và trên nền nhạt cùng tông', () => {
    const backs = ['card', 'panel', 'card modal-card', 'bg-slate-900', 'bg-slate-800'];
    expect(
      failing([
        ...['text-ok', 'text-warn', 'text-danger'].flatMap((t) => [t, ...backs.map((b) => `${b} > ${t}`)]),
        'card > bg-emerald-900/40 text-ok',
        'card > bg-emerald-900/50 text-ok',
        'card > bg-emerald-900/60 text-ok', // "Xong hết các bước" (Q11)
        'card > bg-amber-900/40 text-warn',
        'card > bg-amber-900/50 text-warn',
        'card > bg-amber-900/60 text-warn'
      ])
    ).toEqual([]);
  });

  it('chữ phụ và chữ nhấn đọc được trên thẻ và nền nút', () => {
    const texts = ['text-slate-300', 'text-slate-400', 'text-slate-500', 'text-slate-600', 'text-lab-400', 'text-amber-300', 'text-amber-400', 'text-emerald-500', 'text-red-400', 'text-red-300', 'text-sky-200'];
    expect(failing(texts.flatMap((t) => [`card > ${t}`, `card > bg-slate-800 > ${t}`]))).toEqual([]);
  });

  it('bề mặt đậm: bảng thông số KHKT, khung gỡ lỗi, khung camera, mục đang chọn', () => {
    const khkt = 'bg-black/80 text-amber-100';
    const texts = ['text-slate-300', 'text-slate-400', 'text-slate-500', 'text-lab-400', 'text-amber-200', 'text-amber-300', 'text-red-400', 'text-ok', 'text-warn', 'text-danger'];
    expect(
      failing([
        khkt,
        ...['text-amber-300', 'text-slate-400', 'text-ok', 'text-warn', 'text-danger', 'bg-slate-700', 'bg-amber-500 text-black', 'bg-red-700 text-white'].map((t) => `${khkt} > ${t}`),
        'bg-slate-950/95 > bg-black/60 text-emerald-200',
        'bg-black > text-slate-400',
        ...texts.map((t) => `card > bg-lab-700 > ${t}`) // nhãn "(đã sửa)" ở danh sách bài, số bài nghi vấn ở thẻ lớp
      ])
    ).toEqual([]);
  });

  it('chữ trắng trên nền màu đậm, số đếm trong nút chính (Q10)', () => {
    expect(
      failing([
        'btn-blue',
        'btn-primary',
        'btn-emerald',
        'btn-danger',
        'btn-primary > bg-slate-950/70',
        ...['bg-emerald-500', 'bg-emerald-600', 'bg-emerald-700', 'bg-sky-500', 'bg-sky-600', 'bg-red-600', 'bg-red-700', 'bg-lab-700'].map((b) => `card > ${b} text-white`)
      ])
    ).toEqual([]);
  });
});

describe('Lớp trợ năng', () => {
  it('đặt đúng lớp theo cài đặt', () => {
    expect(accessibilityClasses({ highContrast: true, reducedMotion: true, colorBlindMode: 'tritanopia' })).toEqual(['high-contrast', 'reduced-motion', 'cb-tritanopia']);
    expect(accessibilityClasses({ highContrast: false, reducedMotion: false, colorBlindMode: 'none' })).toEqual([]);
  });
});
