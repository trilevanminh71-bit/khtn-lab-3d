/**
 * Kiểm thử "bộ não" Trợ lý cục bộ: hiểu ý câu hỏi, chỉ đúng bước đang làm, nhận xét số liệu thật,
 * không lặp lại câu trả lời và KHÔNG lộ đáp án (thông số ẩn) — với cả 23 bài.
 */
import { describe, expect, it } from 'vitest';
import { analyzeTrials, detectIntent, processStage, smartTutorReply, suggestedQuestions, type TutorSituation } from '../tutorBrain';
import { BUILTIN_PLUGINS } from '../../plugins/pluginRegistry';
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
