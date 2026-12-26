/** Q8: câu gợi ý kết luận phải nhắc tới mọi ý dùng để chấm (conclusionKeywords) ở bài Hóa học, Sinh học. */
import { describe, expect, it } from 'vitest';
import { BUILTIN_PLUGINS } from '../../plugins/pluginRegistry';

/** Từ khóa mang luôn câu trả lời: gợi ý chỉ nêu ý, không chép nguyên văn */
const IDEA: Record<string, string> = { 'không bị tiêu hao': 'bị tiêu hao' };

describe('Q8 – gợi ý kết luận', () => {
  const plugins = BUILTIN_PLUGINS.filter((p) => p.subject !== 'physics');
  it('có đủ bài Hóa học và Sinh học', () => expect(plugins.length).toBeGreaterThanOrEqual(16));
  it.each(plugins.map((p) => [p.id, p] as const))('%s', (_, p) => {
    const text = p.conclusionPrompt.toLowerCase();
    expect(p.conclusionKeywords.filter((k) => !text.includes((IDEA[k] ?? k).toLowerCase()))).toEqual([]);
  });
});
