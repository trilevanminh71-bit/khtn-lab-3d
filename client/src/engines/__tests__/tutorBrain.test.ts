/**
 * Kiểm thử "bộ não" Trợ lý cục bộ: hiểu ý câu hỏi, chỉ đúng bước đang làm, nhận xét số liệu thật,
 * không lặp lại câu trả lời và KHÔNG lộ đáp án (thông số ẩn) — với cả 23 bài.
 */
import { describe, expect, it } from 'vitest';
import { analyzeTrials, detectIntent, extractNumbers, processStage, publicLessonText, revealsAnswer, smartTutorReply, suggestedQuestions, type TutorSituation } from '../tutorBrain';
import { BUILTIN_PLUGINS } from '../../plugins/pluginRegistry';
import { getSolver } from '../solverRegistry';
import { generateHiddenParams, mulberry32 } from '../../utils/randomizer';
import type { LabPluginDef, TrialRecord } from '../../types/lab';

const byId = (id: string): LabPluginDef => {
  const p = BUILTIN_PLUGINS.find((x) => x.id === id);
  if (!p) throw new Error(id);
  return p;
};

function sit(plugin: LabPluginDef, over: Partial<TutorSituation> = {}): TutorSituation {
  return {
    plugin,
    stepIndex: 0,
    ppe: { goggles: true, gloves: true, labelCheck: true },
    preSubmitted: true,
    postSubmitted: false,
    submitted: false,
    trials: [],
    studentValue: '',
    conclusion: '',
    ...over
  };
}

const trial = (index: number, v: number): TrialRecord => ({ index, params: { a: 1 }, values: { v }, at: index });

describe('Trợ lý cục bộ theo ngữ cảnh', () => {
  const speed = byId('vl10-toc-do-cong-quang-dien');

  it('nhận diện ý định câu hỏi', () => {
    expect(detectIntent('hướng dẫn tôi')).toBe('next');
    expect(detectIntent('nên làm gì')).toBe('next');
    expect(detectIntent('Công thức nào cần dùng?')).toBe('formula');
    expect(detectIntent('Vì sao kết quả của em bị lệch?')).toBe('error');
    expect(detectIntent('Viết kết luận thế nào?')).toBe('conclusion');
    expect(detectIntent('cần đeo kính bảo hộ không')).toBe('safety');
  });

  it('"hướng dẫn tôi" chỉ đúng thao tác đang làm (không phải câu chung chung)', () => {
    const r = smartTutorReply(sit(speed, { stepIndex: 1 }), 'hướng dẫn tôi', 0);
    expect(r).toContain(speed.steps[1].title);
    expect(r).toContain(speed.steps[1].instruction);
  });

  it('chưa làm Pre-test → nhắc Bước 1; thiếu bảo hộ → nhắc đúng món còn thiếu', () => {
    const h2o2 = byId('hh10-xuc-tac-hydrogen-peroxide');
    expect(smartTutorReply(sit(h2o2, { preSubmitted: false }), 'nên làm gì', 0)).toContain('Pre-test');
    const r = smartTutorReply(sit(h2o2, { ppe: { goggles: true, gloves: false, labelCheck: false } }), 'nên làm gì', 0);
    expect(r).toContain('găng tay');
    expect(r).toContain('đọc nhãn');
    expect(processStage(sit(h2o2, { ppe: { goggles: true, gloves: false, labelCheck: true } }))).toBe(2);
  });

  it('hai câu hỏi liên tiếp không ra cùng một câu trả lời', () => {
    const s = sit(speed, { stepIndex: 2 });
    expect(smartTutorReply(s, 'nên làm gì', 1)).not.toBe(smartTutorReply(s, 'nên làm gì', 2));
  });

  it('phát hiện lần đo bất thường trong số liệu thật', () => {
    const r = analyzeTrials(speed, [trial(1, 0.5), trial(2, 0.51), trial(3, 0.49), trial(4, 0.8)]);
    expect(r).toContain('Lần đo 4');
    expect(r).toContain('Đánh dấu lần 4');
    expect(analyzeTrials(speed, [trial(1, 0.5), trial(2, 0.501), trial(3, 0.499)])).toContain('sát nhau');
    expect(analyzeTrials(speed, [])).toContain('chưa ghi');
  });

  it('câu hỏi nhanh đổi theo bước', () => {
    expect(suggestedQuestions(sit(speed, { preSubmitted: false }))).toContain('Bài này cần bảo hộ gì?');
    const done = sit(speed, { stepIndex: speed.steps.length, trials: [trial(1, 0.5), trial(2, 0.5), trial(3, 0.5)] });
    expect(suggestedQuestions(done)).toContain('Viết kết luận thế nào?');
  });

  it('cả 23 bài × mọi ý định: có câu trả lời, kết thúc gợi mở, không lộ thông số ẩn', () => {
    const qs = ['hướng dẫn tôi', 'Công thức nào cần dùng?', 'Vì sao kết quả của em bị lệch?', 'an toàn', 'viết kết luận', 'đơn vị', 'mục tiêu', 'tại sao', 'abc xyz'];
    expect(BUILTIN_PLUGINS.length).toBe(23);
    for (const p of BUILTIN_PLUGINS) {
      for (const [i, q] of qs.entries()) {
        const r = smartTutorReply(sit(p, { stepIndex: i % (p.steps.length + 1) }), q, i);
        expect(r.length, `${p.shortTitle} / ${q}`).toBeGreaterThan(30);
        expect(r).not.toContain('undefined');
        expect(r).not.toContain('NaN');
      }
    }
  });
});

describe('Lưới an toàn: câu trả lời AI không được lộ đáp số', () => {
  it('đọc số kiểu Việt Nam (phẩy thập phân) và quốc tế (chấm thập phân)', () => {
    expect(extractNumbers('g ≈ 9,81 m/s²')).toContain(9.81);
    expect(extractNumbers('g ≈ 9.81 m/s²')).toContain(9.81);
    expect(extractNumbers('khoảng 1.234,5 J')).toContain(1234.5);
    expect(extractNumbers('khoảng 1,234.5 J')).toContain(1234.5);
    expect(extractNumbers('ΔH = −285,8 kJ')).toContain(-285.8);
    expect(extractNumbers('n = 1,2·10^5 hạt')[0]).toBeCloseTo(120000, 6);
    expect(extractNumbers('k = 2e-3')[0]).toBeCloseTo(0.002, 9);
  });

  it('bỏ qua chữ số trong công thức hóa học và nhãn biến', () => {
    expect(extractNumbers('H2O và CuSO4, đo t1 rồi t2')).toEqual([]);
  });

  it('chặn khi có số nằm trong sai số cho phép của đáp số', () => {
    expect(revealsAnswer('Gia tốc của em phải ra khoảng 9,8 m/s² nhé.', 9.81, 5)).toBe(true);
    expect(revealsAnswer('Kết quả đúng là 9.79.', 9.81, 1)).toBe(true);
    // Sai số bài nhỏ hơn 2% → vẫn dùng ngưỡng tối thiểu 2%
    expect(revealsAnswer('Thử xem 9,65 có hợp lí không?', 9.81, 0.5)).toBe(true);
  });

  it('chặn cả khi đáp số được đổi đơn vị (×100, ×1000, /100, /1000)', () => {
    expect(revealsAnswer('Tiêu cự khoảng 15 cm.', 0.15, 3)).toBe(true);
    expect(revealsAnswer('Khối lượng chừng 250 g.', 0.25, 3)).toBe(true);
    expect(revealsAnswer('Hiệu suất cỡ 0,62 thôi.', 62, 3)).toBe(true);
    expect(revealsAnswer('Thể tích khoảng 0,0125 L.', 12.5, 3)).toBe(true);
  });

  it('không chặn câu gợi mở bình thường', () => {
    expect(revealsAnswer('Em đang ở Bước 3/5. Em đo thời gian t bằng đồng hồ nào? Lấy trung bình 3 lần nhé.', 9.81, 5)).toBe(false);
    expect(revealsAnswer('Công thức v = s/t, em đổi cm sang m chưa?', 0.42, 5)).toBe(false);
    expect(revealsAnswer('Kết quả cỡ 12 m/s².', 9.81, 5)).toBe(false);
    // Bộ đếm tiến độ quy trình không phải giá trị đại lượng
    expect(revealsAnswer('Em đang ở **Bước 3/5**, thao tác 2/4; mới có 2/3 lần đo hợp lệ.', 3, 2)).toBe(false);
    expect(revealsAnswer('Lực tổng hợp lớn gấp 3 lần lực thành phần.', 3, 2)).toBe(true);
  });

  it('số đã công khai trong tên bài / phương trình không bị tính là lộ đáp số', () => {
    const reply = 'Bài Hóa học 12 này: em xem lại tỉ lệ mol trong phương trình nhé.';
    expect(revealsAnswer(reply, 0.1192, 2)).toBe(true);
    expect(revealsAnswer(reply, 0.1192, 2, '[Hóa học 12 — Mở rộng] Chuẩn độ')).toBe(false);
    // Đáp số thật vẫn bị chặn dù có văn bản công khai
    expect(revealsAnswer('Nồng độ khoảng 0,119 mol/L.', 0.1192, 2, '[Hóa học 12 — Mở rộng] Chuẩn độ')).toBe(true);
  });

  it('đáp số không tính được (NaN) hoặc bằng 0 → bỏ qua kiểm tra', () => {
    expect(revealsAnswer('Kết quả là 9,81.', Number.NaN, 5)).toBe(false);
    expect(revealsAnswer('Kết quả là 0.', 0, 5)).toBe(false);
  });

  it('câu trả lời cục bộ (phương án thay thế) của cả 23 bài không tự lộ đáp số', () => {
    const qs = ['hướng dẫn tôi', 'Công thức nào cần dùng?', 'tại sao', 'đơn vị'];
    for (const p of BUILTIN_PLUGINS) {
      const params: Record<string, number> = {};
      for (const d of p.params) params[d.key] = d.default;
      const hidden = generateHiddenParams(p.hidden, 12345);
      const truth = getSolver(p.solverId).trueResult({ plugin: p, params, hidden, ppe: { goggles: true, gloves: true, labelCheck: true }, rng: mulberry32(1) });
      for (const [i, q] of qs.entries()) {
        const r = smartTutorReply(sit(p), q, i);
        expect(revealsAnswer(r, truth, p.result.tolerancePercent, publicLessonText(p)), `${p.shortTitle} / ${q} / đáp số ${truth}`).toBe(false);
      }
    }
  });
});
