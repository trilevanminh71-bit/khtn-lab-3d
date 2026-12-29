import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { DataChart, fitTickLabel } from '../DataChart';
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
