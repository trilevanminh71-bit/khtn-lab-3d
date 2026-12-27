/** Kết luận viết bằng tiếng Anh được chấm như tiếng Việt: mỗi từ khóa của bài có cách viết tiếng Anh tương ứng. */
import { describe, expect, it } from 'vitest';
import { KEYWORD_ENGLISH } from '../../data/keywordEnglish';
import { BUILTIN_PLUGINS } from '../../plugins/pluginRegistry';
import { gradeSubmission } from '../gradingEngine';

const grade = (id: string, conclusion: string) => {
  const plugin = BUILTIN_PLUGINS.find((p) => p.id === id)!;
  return gradeSubmission(
    { plugin, trials: [], studentValue: 1, trueValue: 1, completedSteps: [], ppe: { goggles: true, gloves: true, labelCheck: true }, incidentCount: 0, conclusion, meniscusErrorMl: null },
    1
  ).criteria.find((c) => c.id === 'conclusion')!;
};

describe('Từ khóa tiếng Anh', () => {
  it('mọi từ khóa tiếng Việt của bài mặc định đều có cách viết tiếng Anh', () => {
    const missing = BUILTIN_PLUGINS.flatMap((p) => p.conclusionKeywords).filter((k) => !/^[\x20-\x7e]+$/.test(k) && !KEYWORD_ENGLISH[k]?.length);
    expect([...new Set(missing)]).toEqual([]);
  });

  it('kết luận tiếng Anh đủ ý được 10 điểm', () => {
    expect(grade('vl10-luc-can-luc-nang', 'The drag force grows until the ball reaches terminal velocity; buoyancy also acts on it.').earned).toBe(10);
    expect(grade('vl10-gia-toc-roi-tu-do', 'The acceleration of free fall is close to 9.8 m/s², and the uncertainty is small.').earned).toBe(10);
    expect(grade('sh10-co-nguyen-sinh', 'In hypertonic solution water leaves by osmosis; hypotonic and isotonic do not plasmolyse.').earned).toBe(10);
  });

  it('tiếng Anh thiếu ý vẫn bị trừ, và chỉ khớp ở đầu từ', () => {
    const c = grade('vl10-luc-can-luc-nang', 'The drag force grows as the ball moves faster through the liquid in the tube.');
    expect(c.earned).toBe(6);
    expect(c.explanation).toContain('"lực nâng"');
    expect(grade('sh10-quan-sat-te-bao', 'Eukaryotic cells were seen under the microscope in this experiment today.').explanation).toContain('"nhân sơ"');
  });

  it('bài tiếng Việt không liên quan không được cộng nhầm vì trùng chữ không dấu', () => {
    expect(grade('vl10-luc-can-luc-nang', 'Em thả viên bi vào ống và thấy nó chìm xuống đáy sau vài giây làm thí nghiệm.').earned).toBe(4);
  });
});
