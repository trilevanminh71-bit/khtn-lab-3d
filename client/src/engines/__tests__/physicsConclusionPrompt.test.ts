/** Q8 – Các bài Vật lí: câu gợi ý kết luận nêu đủ các ý mà máy chấm tìm, để học sinh biết cần viết gì */
import { describe, expect, it } from 'vitest';
import { BUILTIN_PLUGINS } from '../../plugins/pluginRegistry';
import { normalizeVi } from '../gradingEngine';

describe('Gợi ý kết luận', () => {
  for (const p of BUILTIN_PLUGINS.filter((x) => x.subject === 'physics'))
    it(`Q8 – ${p.shortTitle}: gợi ý kết luận chứa mọi từ khóa`, () => {
      const prompt = normalizeVi(p.conclusionPrompt);
      expect(p.conclusionKeywords.filter((k) => !prompt.includes(normalizeVi(k)))).toEqual([]);
    });
});
