import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { ChartTip, DataChart, fitTickLabel } from '../DataChart';
import { cellObservationPlugin } from '../../plugins/biology/cellObservation';
import { halogenPlugin } from '../../plugins/chemistry/conceptPlugins';
import type { TrialRecord } from '../../types/lab';
import { EN_DICTIONARY } from '../../i18n/enDictionary';

const cellTrials: TrialRecord[] = [
  { index: 1, params: { specimen: 0, objective: 1, eyepiece: 10 }, values: { image: 1, mag: 10 }, at: 1 },
  { index: 2, params: { specimen: 1, objective: 1, eyepiece: 10 }, values: { image: 2, mag: 10 }, at: 2 },
  { index: 3, params: { specimen: 2, objective: 1, eyepiece: 10 }, values: { image: 3, mag: 10 }, at: 3 }
];

const halogenTrials: TrialRecord[] = [0, 1, 2, 3].map((sample, index) => ({
  index: index + 1,
  params: { sample, element: sample },
  values: { color: sample },
  at: index + 1
}));

describe('Nhãn rời rạc trên biểu đồ', () => {
  it('dùng tên mẫu trên vạch chia và rút phần giải mã khỏi tên trục', () => {
    const chart = renderToStaticMarkup(createElement(DataChart, {
      plugin: cellObservationPlugin,
      trials: cellTrials,
      def: cellObservationPlugin.charts![0]
    }));
    expect(chart).toContain('<title>Sữa chua</title>Sữa chua');
    expect(chart).toContain('<title>Vảy hành</title>Vảy hành');
    expect(chart).toContain('<title>Niêm mạc miệng</title>Niêm mạc miệng');
    expect(chart).toContain('Mẫu vật</text>');
    expect(chart).not.toContain('Mẫu vật (0:');
  });

  it('dùng nhãn hiện tượng cho vạch tung và chú thích điểm, giữ đường số nguyên', () => {
    const chart = renderToStaticMarkup(createElement(DataChart, {
      plugin: halogenPlugin,
      trials: halogenTrials,
      def: halogenPlugin.charts![0]
    }));
    for (const label of ['Không kết tủa', 'Kết tủa trắng', 'Kết tủa vàng nhạt', 'Kết tủa vàng']) {
      expect(chart).toContain(`<title>${label}</title>${label}`);
      expect(EN_DICTIONARY[label]).toBeTruthy();
    }
    expect(chart).toContain('Hiện tượng theo lọ</figcaption>');
    expect(chart).not.toContain('Hiện tượng theo lọ (0:');
    expect(chart).toContain('aria-label="Mức màu, Lọ A: Không kết tủa"');
  });

  it('rút gọn nhãn tick theo khoảng trống và lưu nhãn đầy đủ làm title', () => {
    expect(fitTickLabel('Niêm mạc miệng', 10)).toBe('Niêm mạc…');
    expect(fitTickLabel('Sữa chua', 10)).toBe('Sữa chua');
    expect(fitTickLabel('Kết tủa vàng nhạt', 18)).toBe('Kết tủa vàng nhạt');
  });
});

/** Tỉ lệ tương phản theo WCAG giữa hai màu #rrggbb */
function contrast(a: string, b: string): number {
  const lum = (hex: string): number => {
    const [r, g, bl] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
    return 0.2126 * r + 0.7152 * g + 0.0722 * bl;
  };
  const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

describe('ô chú thích khi chạm vào biểu đồ', () => {
  it('mọi chữ đọc được trên nền của ô, không phụ thuộc giao diện sáng hay tối', () => {
    const tip = renderToStaticMarkup(createElement(ChartTip, { plugin: halogenPlugin, rows: [{ label: 'Lọ', value: 'Lọ A' }, { label: 'Mức màu', value: 'Kết tủa trắng', average: 3 }], width: 90, height: 70, border: '#898781' }));
    const bg = /<rect[^>]*fill="(#[0-9a-f]{6})"/.exec(tip)?.[1] ?? '';
    const inks = [...tip.matchAll(/<text[^>]*fill="(#[0-9a-f]{6})"/g)].map((m) => m[1]);
    expect(inks).toHaveLength(5);
    for (const ink of inks) expect(contrast(ink, bg)).toBeGreaterThanOrEqual(4.5);
  });
});

describe('cột có tên hiện tượng', () => {
  it('không ghi mã số 0, 2, 3 lên đầu cột khi trục đã ghi tên', () => {
    const chart = renderToStaticMarkup(createElement(DataChart, { plugin: halogenPlugin, trials: halogenTrials, def: halogenPlugin.charts![0], mode: 'print' }));
    expect([...chart.matchAll(/<text[^>]*font-size="9.5"/g)]).toHaveLength(0);
  });
});

describe('trục "lần đo"', () => {
  it('các lần đo không liên tiếp không bị dồn vào một phía', () => {
    const chart = renderToStaticMarkup(createElement(DataChart, {
      plugin: cellObservationPlugin,
      trials: [1, 8, 9].map((index) => ({ ...cellTrials[0], index })),
      def: { id: 't', title: 'Theo lần đo', kind: 'line', x: 'index', y: 'mag', xLabel: 'Lần đo', yLabel: 'Độ phóng đại' }
    }));
    const xs = [...chart.matchAll(/<circle cx="([0-9.]+)" cy="[0-9.]+" r="13"/g)].map((m) => Number(m[1]));
    expect(xs).toHaveLength(3);
    expect(xs[0]).toBeLessThan(80);
    expect(xs[2]).toBeGreaterThan(320);
  });
});
