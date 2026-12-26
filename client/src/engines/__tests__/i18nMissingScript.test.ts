/**
 * Kiểm thử công cụ scripts/i18n-missing.cjs: quét cả plugins, engines, data (kể cả thư mục con), giải mã thực thể JSX
 * và ghép chuỗi nối bằng dấu + để so khớp với từ điển đúng như chữ hiện trên màn hình.
 */
import { createRequire } from 'node:module';
import { describe, expect, it } from 'vitest';

interface MissingScript {
  decodeEntities(s: string): string;
  extractStrings(code: string, fileName: string): string[];
  findMissing(): Map<string, string>;
  sourceFiles(): string[];
}
const script = createRequire(import.meta.url)('../../../scripts/i18n-missing.cjs') as MissingScript;

describe('scripts/i18n-missing.cjs', () => {
  it('quét cả bài học, bộ giải và dữ liệu; bỏ qua kiểm thử và từ điển', () => {
    const files = script.sourceFiles().map((f) => f.replace(/\\/g, '/'));
    for (const part of ['/src/plugins/physics/freeFall.ts', '/src/engines/biology/conceptSolver.ts', '/src/data/guidedSteps.ts', '/src/components/LabHUD.tsx'])
      expect(files.some((f) => f.endsWith(part)), part).toBe(true);
    expect(files.some((f) => f.includes('__tests__') || f.endsWith('enDictionary.ts'))).toBe(false);
  });

  it('giải mã thực thể trong chữ JSX và thuộc tính JSX, không đụng chuỗi TypeScript thường', () => {
    expect(script.decodeEntities('a &amp; b &lt; c &#233; &#xE9; &khongco;')).toBe('a & b < c é é &khongco;');
    expect(script.extractStrings('const a = <p title="Đo &amp; ghi">Dụng cụ &amp; trang bị</p>;', 'a.tsx')).toEqual(['Đo & ghi', 'Dụng cụ & trang bị']);
    expect(script.extractStrings("const a = 'Đo &amp; ghi';", 'a.ts')).toEqual(['Đo &amp; ghi']);
  });

  it('ghép chuỗi nối, đánh số chỗ chèn và vẫn thấy chuỗi nằm trong chỗ chèn', () => {
    expect(script.extractStrings("const a = 'Vật rơi ' + 'nhanh dần.';", 'a.ts')).toEqual(['Vật rơi nhanh dần.']);
    expect(script.extractStrings("const a = `Còn ${n} lần${x ? ' đo hợp lệ' : ''}` + y;", 'a.ts')).toEqual(['Còn {0} lần{1}{2}', 'đo hợp lệ']);
  });

  it('chuỗi giao diện đã dịch có dấu & không còn bị báo nhầm', () => {
    const missing = script.findMissing();
    expect([...missing.keys()].filter((t) => t.includes('&amp;'))).toEqual([]);
    expect(missing.has('Dụng cụ & trang bị (chú thích)')).toBe(false);
  });
});
