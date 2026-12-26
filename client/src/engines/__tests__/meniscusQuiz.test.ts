/** C7/G7: quy tắc "đáy mặt khum" chỉ dành cho chất lỏng không màu; KMnO₄ sẫm màu đọc ở mép trên. */
import { describe, expect, it } from 'vitest';
import { kmno4TitrationPlugin } from '../../plugins/chemistry/kmno4Titration';

describe('C7 – câu hỏi đọc mặt khum', () => {
  const q = kmno4TitrationPlugin.preQuiz.find((x) => x.id === 'q3')!;
  it('nói rõ chất lỏng không màu, giữ nguyên đáp án', () => {
    expect(q.prompt).toContain('không màu');
    expect(q.correctIndex).toBe(1);
    expect(q.options[q.correctIndex]).toContain('đáy mặt khum');
  });
  it('giải thích cách đọc KMnO₄ sẫm màu và không dẫn sách', () => {
    expect(q.explanation).toMatch(/KMnO₄.*mép trên/);
    expect(q.explanation).not.toMatch(/SGK|Hóa học 12/);
  });
});
