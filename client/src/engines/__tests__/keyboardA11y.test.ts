/** Bàn phím và nhãn cho trình đọc màn hình: vòng Tab trong hộp thoại (G5, G19), menu (G18), nút chọn tệp (G3), nhãn ô nhập (G14). */
import { createElement, type ReactElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';

vi.mock('../../offline/db', () => ({ audit: vi.fn(), deleteCustomPlugin: vi.fn(), listCustomPlugins: vi.fn(), saveCustomPlugin: vi.fn(), saveDraft: vi.fn(), db: {}, deleteAsset: vi.fn(), saveAsset: vi.fn() }));

import AssetOverrideModal from '../../components/AssetOverrideModal';
import CmsEditorModal from '../../components/CmsEditorModal';
import { trapIndex } from '../../components/ModalShell';
import { ToastCard } from '../../components/ToastCard';
import { menuIndex } from '../../components/useMenu';

const html = (el: ReactElement): string => renderToStaticMarkup(el);
const tags = (markup: string, tag: string): string[] => markup.match(new RegExp(`<${tag}\\b[^>]*>`, 'g')) ?? [];

/** Ô nhập không có aria-label, không nằm trong <label>, không được <label for> trỏ tới */
function unlabelled(markup: string): string[] {
  const outside = markup.replace(/<label\b[\s\S]*?<\/label>/g, '');
  const fors = [...markup.matchAll(/<label[^>]*\bfor="([^"]+)"/g)].map((m) => m[1]);
  return ['input', 'textarea', 'select'].flatMap((t) => tags(outside, t)).filter((x) => !/aria-label=/.test(x) && !fors.includes(/\bid="([^"]+)"/.exec(x)?.[1] ?? ''));
}

describe('Vòng Tab trong hộp thoại', () => {
  it('xoay vòng ở hai đầu, để trình duyệt tự chuyển ở giữa', () => {
    expect(trapIndex(0, 3, 3, false)).toBeNull();
    expect(trapIndex(1, 3, 3, true)).toBeNull();
    expect(trapIndex(2, 3, 3, false)).toBe(0);
    expect(trapIndex(0, 3, 3, true)).toBe(2);
  });
  it('tiêu điểm rơi ra ngoài thì quay lại hộp', () => {
    expect(trapIndex(-1, 3, 3, false)).toBe(0);
    expect(trapIndex(-1, 3, 3, true)).toBe(2);
    expect(trapIndex(-1, 0, 0, false)).toBeNull();
  });
  it('đi tiếp sang nút của thông báo nổi rồi về đầu hộp', () => {
    expect(trapIndex(2, 3, 5, false)).toBe(3);
    expect(trapIndex(3, 3, 5, false)).toBe(4);
    expect(trapIndex(4, 3, 5, false)).toBe(0);
    expect(trapIndex(3, 3, 5, true)).toBe(2);
    expect(trapIndex(0, 3, 5, true)).toBe(4);
  });
});

describe('Phím mũi tên trong menu', () => {
  it('xoay vòng, Home / End, bỏ qua phím khác', () => {
    expect(menuIndex('ArrowDown', 0, 3)).toBe(1);
    expect(menuIndex('ArrowDown', 2, 3)).toBe(0);
    expect(menuIndex('ArrowUp', 0, 3)).toBe(2);
    expect(menuIndex('ArrowDown', -1, 3)).toBe(0);
    expect(menuIndex('ArrowUp', -1, 3)).toBe(2);
    expect(menuIndex('Home', 2, 3)).toBe(0);
    expect(menuIndex('End', 0, 3)).toBe(2);
    expect(menuIndex('a', 0, 3)).toBeNull();
    expect(menuIndex('ArrowDown', 0, 0)).toBeNull();
  });
});

describe('Nhãn và khả năng tới được bằng bàn phím', () => {
  const cms = html(createElement(CmsEditorModal, { inline: true }));
  const assets = html(createElement(AssetOverrideModal));

  it('nút chọn tệp không bị display:none', () => {
    const files = [...tags(cms, 'input'), ...tags(assets, 'input')].filter((x) => x.includes('type="file"'));
    expect(files.length).toBeGreaterThanOrEqual(2);
    for (const f of files) expect(f).toMatch(/class="sr-only"/);
  });

  it('mọi ô nhập trong CMS và Tài nguyên 3D đều có nhãn', () => {
    expect(unlabelled(cms)).toEqual([]);
    expect(unlabelled(assets)).toEqual([]);
  });

  it('một <label> không ôm hai ô nhập (bấm chữ phương án không đổi đáp án đúng)', () => {
    const doubles = (cms.match(/<label\b[\s\S]*?<\/label>/g) ?? []).filter((l) => (l.match(/<(input|textarea|select)\b/g) ?? []).length > 1);
    expect(doubles).toEqual([]);
  });

  it('thông báo nổi có nút đóng', () => {
    expect(html(createElement(ToastCard, { toast: { id: 1, kind: 'info', text: 'Xin chào' } }))).toMatch(/<button type="button"[^>]*aria-label="Đóng thông báo"/);
  });
});
