/**
 * Kiểm thử quy trình thực hành 5 bước (utils/processSteps): đi theo thứ tự, bỏ qua được, quay lại làm bước đã bỏ qua.
 */
import { describe, expect, it } from 'vitest';
import { processStatus, type ProcessInput } from '../../utils/processSteps';

const base: ProcessInput = {
  hasPreQuiz: true,
  preSubmitted: false,
  preAnswered: false,
  missingPpe: 2,
  simDone: false,
  hasResult: false,
  submitted: false,
  hasPostQuiz: true,
  postSubmitted: false,
  skipped: []
};

describe('Quy trình thực hành 5 bước', () => {
  it('bắt đầu ở Pre-test, các bước sau chưa tới', () => {
    const r = processStatus(base);
    expect(r.current).toBe(0);
    expect(r.states).toEqual(['current', 'todo', 'todo', 'todo', 'todo']);
  });
  it('làm xong lần lượt thì bước hiện tại tiến theo thứ tự', () => {
    expect(processStatus({ ...base, preSubmitted: true, preAnswered: true }).current).toBe(1);
    expect(processStatus({ ...base, preSubmitted: true, preAnswered: true, missingPpe: 0 }).current).toBe(2);
    expect(processStatus({ ...base, preSubmitted: true, preAnswered: true, missingPpe: 0, simDone: true }).current).toBe(3);
    const end = processStatus({ ...base, preSubmitted: true, preAnswered: true, missingPpe: 0, simDone: true, hasResult: true, submitted: true, postSubmitted: true });
    expect(end.current).toBe(-1);
    expect(end.states.every((x) => x === 'done')).toBe(true);
  });
  it('bỏ qua Pre-test (nộp trống) và bỏ qua bảo hộ → sang mô phỏng', () => {
    const r = processStatus({ ...base, preSubmitted: true, skipped: ['ppe'] });
    expect(r.states.slice(0, 3)).toEqual(['skipped', 'skipped', 'current']);
  });
  it('bước đã bỏ qua mà sau đó làm xong thì thành "đã xong"', () => {
    const r = processStatus({ ...base, preSubmitted: true, preAnswered: true, missingPpe: 0, skipped: ['ppe'] });
    expect(r.states[1]).toBe('done');
  });
  it('bài không có Pre-test / không cần bảo hộ thì bước đó tự xong', () => {
    const r = processStatus({ ...base, hasPreQuiz: false, missingPpe: 0 });
    expect(r.current).toBe(2);
  });
});
