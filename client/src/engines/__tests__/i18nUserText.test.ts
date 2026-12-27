/**
 * Bản dịch EN không được đụng vào chữ của người dùng (tên, lớp, kết luận, ghi chép, bài giáo viên soạn)
 * và nhận xét chấm điểm phải dịch hết phần khung, giữ nguyên từ khóa tiếng Việt vì bộ chấm so khớp chữ tiếng Việt.
 * Phép so ở đây so đúng cả câu, nên bắt được cả từ tiếng Việt không dấu ("Trong", "Cho") còn sót.
 */
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { createElement, type ReactElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';

vi.mock('../../offline/db', () => ({ audit: vi.fn(), deleteCustomPlugin: vi.fn(), listCustomPlugins: vi.fn(), saveCustomPlugin: vi.fn(), saveDraft: vi.fn(), db: {}, deleteAsset: vi.fn(), saveAsset: vi.fn() }));

import { SubmissionTable } from '../../components/teacher/OverviewView';
import { SubmissionDrawer } from '../../components/teacher/SubmissionDrawer';
import { TrialTable } from '../../components/TrialTable';
import { LessonText } from '../../i18n/LessonText';
import { translateToEnglish } from '../../i18n/translate';
import { authoredMark, lessonMark, nameMark } from '../../i18n/userText';
import { BUILTIN_PLUGINS } from '../../plugins/pluginRegistry';
import { sheetHtml } from '../../utils/printSheet';
import type { LabPluginDef, SubmissionRecord } from '../../types/lab';
import { formatOxidation, oxidationStates } from '../chemistry/redox';
import { ctxOf, gradeOf, lesson, measureAll } from './physicsTestKit';

/** Chữ tiếng Việt có dấu, hoặc từ tiếng Việt viết không dấu hay gặp trong giao diện */
const VI_WORD = /[ăâđêôơưàáảãạằắẳẵặầấẩẫậèéẻẽẹềếểễệìíỉĩịòóỏõọồốổỗộờớởỡợùúủũụừứửữựỳýỷỹỵ]|(?<![\p{L}])(Trong|Cho|Sai|Khi|Theo|Hay|Hai|Ba|trong|cho|sai|khi|theo|hai|ba|bao|cao|nhanh|xong|thanh)(?![\p{L}])/iu;
const html = (el: ReactElement): string => renderToStaticMarkup(el);

/** Chữ còn lại sau khi bỏ mọi phần tử có data-no-i18n (phần mà bộ dịch sẽ đụng tới), kể cả thuộc tính */
function translatable(markup: string): string {
  let out = markup;
  for (let m = /<(\w+)\b[^>]*data-no-i18n[^>]*>/.exec(out); m; m = /<(\w+)\b[^>]*data-no-i18n[^>]*>/.exec(out)) {
    const re = new RegExp(`<(/?)${m[1]}\\b[^>]*>`, 'g');
    re.lastIndex = m.index;
    let depth = 0;
    let end = out.length;
    for (let t = re.exec(out); t; t = re.exec(out)) {
      depth += t[1] ? -1 : 1;
      if (depth === 0) {
        end = re.lastIndex;
        break;
      }
    }
    out = out.slice(0, m.index) + out.slice(end);
  }
  return out;
}

describe('nhận xét về kết luận', () => {
  const quoted = (s: string): string[] => [...s.matchAll(/"([^"]+)"/g)].map((m) => m[1]);

  it.each(BUILTIN_PLUGINS.map((p) => [p.id, p] as const))('bài %s: dịch khung câu, giữ nguyên từ khóa', (_id, p) => {
    const kws = p.conclusionKeywords;
    const list = kws.map((k) => `"${k}"`).join(', ');
    expect(translateToEnglish(`chưa nêu các ý: ${list} → −6đ.`)).toBe(`ideas not found (write them in Vietnamese or English): ${list} → −6 pts.`);
    expect(translateToEnglish(`Kết luận quá ngắn (20 ký tự, cần ≥ 40) → −2đ; chưa nêu các ý: ${list} → −6đ.`)).toBe(
      `The conclusion is too short (20 characters, at least 40 needed) → −2 pts; ideas not found (write them in Vietnamese or English): ${list} → −6 pts.`
    );
  });

  it('chỉ một lí do trừ điểm cũng được dịch', () => {
    expect(translateToEnglish('Kết luận quá ngắn (20 ký tự, cần ≥ 40) → −2đ.')).toBe('The conclusion is too short (20 characters, at least 40 needed) → −2 pts.');
  });

  it('lời nhận xét thật của bộ chấm: từ khóa hiện đúng như trong bài', () => {
    const p = lesson('vl10-luc-can-luc-nang');
    const report = gradeOf(p, measureAll(p, [{}, {}, {}], 42), ctxOf(p, {}, 42), 6.4);
    const text = report.criteria.find((c) => c.id === 'conclusion')?.explanation ?? '';
    expect(quoted(text).length).toBeGreaterThan(0);
    const en = translateToEnglish(text);
    expect(quoted(en)).toEqual(quoted(text));
    expect(en.replace(/"[^"]+"/g, '')).not.toMatch(VI_WORD);
  });
});

describe('số oxi hóa: không còn từ tiếng Việt, kể cả từ không dấu', () => {
  it('câu "Trong NO₃⁻…" dịch cả phần đầu', () => {
    expect(translateToEnglish('Trong NO₃⁻: O: −2 (quy tắc thông thường của O)')).toBe('In NO₃⁻: O: −2 (usual rule for O)');
  });
  it('số oxi hóa trung bình là "average", không phải cỡ "medium"', () => {
    expect(translateToEnglish('Fe: +2,67 (trung bình)')).toBe('Fe: +2,67 (average)');
  });
  it.each(['NH4NO3', '(NH4)2SO4', 'NH4+', 'FeS2', 'KMnO4', 'Fe2(SO4)3', 'H2O2', 'K2Cr2O7', 'CuSO4', 'Fe3O4', 'Na2S4O6'])('%s', (f) => {
    const r = oxidationStates(f);
    for (const l of [...Object.entries(r.states).map(([el, v]) => `${el}: ${formatOxidation(v)}`), ...r.steps]) {
      expect(translateToEnglish(l), l).not.toMatch(VI_WORD);
      expect(translateToEnglish(l), l).not.toContain('medium');
    }
  });
});

describe('chữ của người dùng', () => {
  it.each(['Trong thí nghiệm này: lực cản tăng khi tốc độ tăng.', 'nhiệt độ, nồng độ, xúc tác', 'Đạt, 10A1', 'Sáng, 10A1', 'Vàng, 10A1', 'Trắng, 10A1'])('không dịch một phần câu của học sinh: %s', (t) => {
    expect(translateToEnglish(t)).toBe(t);
  });

  it('kí hiệu và tên riêng không bị viết thường khi nằm giữa câu', () => {
    expect(translateToEnglish('Chưa nhập điện trở trong r của pin.')).not.toMatch(VI_WORD);
    expect(translateToEnglish('Bài yêu cầu; MnO₂')).not.toContain('mnO₂');
  });

  it.each([
    ['Xem bài của Đạt', "View Đạt's submission"],
    ['Bài của Vàng', "Vàng's submission"],
    ['Lớp Sáng • Mã HS Đạt', 'Class Sáng • Student ID Đạt'],
    ['Đạt • Lớp Sáng • Mã Vàng', 'Đạt • Class Sáng • ID Vàng'],
    ['Đã thêm tài khoản Đạt.', 'Added account Đạt.'],
    ['Chào Đạt! Đã mở Cổng giáo viên.', 'Hello Đạt! Teacher Portal opened.'],
    ['Đã lưu bàn "Đạt" — xem ở mục 2.', 'Saved bench "Đạt" — see section 2.'],
    ['Đạt — Vật lí, Hóa học', 'Đạt — Physics, Chemistry'],
    ['Khách dùng thử • Lớp DEMO • Mã DEMO', `${translateToEnglish('Khách dùng thử')} • Class DEMO • ID DEMO`]
  ])('tên trong câu ghép giữ nguyên, khung câu vẫn dịch: %s', (vi, en) => {
    expect(translateToEnglish(vi)).toBe(en);
  });

  it('nameMark: tên người được đánh dấu, tên có sẵn của ứng dụng thì vẫn dịch', () => {
    expect(nameMark('Đạt')).toEqual({ 'data-no-i18n': '' });
    expect(nameMark('Khách dùng thử')).toEqual({});
  });
});

const base = lesson('vl10-luc-can-luc-nang');
const custom: LabPluginDef = { ...base, id: 'gv-1', source: 'cms', title: 'Nồng độ', shortTitle: 'Đạt', sgkRef: 'Sáng', result: { ...base.result, label: 'Nhiệt độ' } };
const edited: LabPluginDef = { ...base, source: 'cms', shortTitle: 'Đạt' };

describe('bài giáo viên soạn', () => {
  it('bài mặc định vẫn được dịch; bài tự tạo thì không; bài sửa đề chỉ giữ phần đã sửa', () => {
    expect(lessonMark(base, base.title)).toEqual({});
    expect(lessonMark(custom, 'Nồng độ')).toEqual({ 'data-no-i18n': '' });
    expect(lessonMark(edited, edited.shortTitle)).toEqual({ 'data-no-i18n': '' });
    expect(lessonMark(edited, edited.title)).toEqual({});
  });

  it('câu của ứng dụng trong bài tạo bằng Wizard vẫn dịch dù trùng từ khóa, chương, nhãn của bài', () => {
    const wizard: LabPluginDef = { ...custom, source: 'wizard', chapter: 'Mở rộng', tags: ['tự tạo'], conclusionKeywords: ['Tốc độ', 'sai số'] };
    const report = gradeOf(wizard, measureAll(base, [{}], 42), ctxOf(base, {}, 42), 6.4);
    for (const c of report.criteria) {
      const row = { uid: 'u', pluginId: wizard.id, studentName: 'A', studentCode: 'B', classCode: 'C', misconceptions: [], createdAt: 0, sheet: { conclusion: '', criteria: [c], trials: [] } } as unknown as SubmissionRecord;
      const page = html(createElement(SubmissionDrawer, { record: row, plugin: wizard, schoolName: '', onClose: () => undefined, onShowEvents: () => undefined }));
      expect(page).toContain(`<td class="border border-slate-400 p-1">${c.explanation.replace(/"/g, '&quot;')}</td>`);
    }
    for (const t of ['Sai số tương đối 2,5% ≤ 5% cho phép.', 'Mở rộng', 'sai số']) expect(authoredMark(wizard, t)).toEqual({});
    expect(translateToEnglish('Sai số tương đối 2,5% ≤ 5% cho phép.')).not.toMatch(VI_WORD);
  });

  it('authoredMark chỉ nhận câu trùng khít, kể cả nhãn kèm đơn vị', () => {
    expect(authoredMark(custom, 'Nhiệt độ (°C)')).toEqual({ 'data-no-i18n': '' });
    expect(authoredMark(custom, 'Chưa nhập Nhiệt độ.')).toEqual({});
  });

  it('LessonText chỉ thêm thẻ span khi cần', () => {
    expect(html(createElement(LessonText, { plugin: base, text: base.title }))).not.toContain('span');
    expect(html(createElement(LessonText, { plugin: custom, text: 'Nồng độ' }))).toBe('<span data-no-i18n="">Nồng độ</span>');
  });
});

describe('mọi chỗ hiện chữ người dùng trong mã nguồn đều được đánh dấu', () => {
  const FIELD = /\b(studentName|studentCode|classCode|conclusion|notes|shortTitle|sgkRef|theory|equation|objectives|conclusionPrompt|prompt|explanation|hint|instruction|role|purpose|caution)\b/;
  const MARK = /NO_I18N|Mark\(|LessonText/;
  /** Câu có sẵn của ứng dụng: nhận xét của bộ chấm, mô tả bước (ProcessStepper), gợi ý của trợ lý, chú thích cài đặt, phương trình trong sổ phản ứng */
  const APP_TEXT = new Set(['b.hint', 'e.hint', 'hint', 'r.equation', 'c.explanation']);
  const files = ['src/components', 'src/core'].flatMap((d) => readdirSync(d, { recursive: true, encoding: 'utf8' }).filter((f) => f.endsWith('.tsx')).map((f) => join(d, f)));

  it('không chèn kí tự cách li vô hình vào chữ (sẽ lọt vào phiếu in, file xuất, ô chọn)', () => {
    const src = readdirSync('src', { recursive: true, encoding: 'utf8' }).filter((f) => /\.tsx?$/.test(f) && !f.includes('__tests__')).map((f) => join('src', f));
    expect(src.filter((f) => /[\u2066-\u2069]|\\u206[6-9]/.test(readFileSync(f, 'utf8')))).toEqual([]);
  });

  it('không còn {x.studentName}, {plugin.shortTitle}… đặt trần trong JSX', () => {
    const bare: string[] = [];
    for (const f of files)
      readFileSync(f, 'utf8').split(/\r?\n/).forEach((line, i) => {
        const shown = [...line.matchAll(/(?:^\s*|>[^<>{}`$]*)\{([\w.?]+(?: (?:\|\||\?\?) [^{}]*)?)\}/g)].map((m) => m[1]);
        if (shown.some((x) => FIELD.test(x) && !APP_TEXT.has(x)) && !MARK.test(line)) bare.push(`${f}:${i + 1} ${line.trim()}`);
      });
    expect(files.length).toBeGreaterThan(30);
    expect(bare).toEqual([]);
  });
});

describe('màn hình giáo viên hiển thị chữ của học sinh', () => {
  const conclusion = 'Trong thí nghiệm này: lực cản tăng.';
  const record = {
    uid: 'u1', pluginId: custom.id, pluginVersion: 1, studentName: 'Vàng', studentCode: 'Trắng', classCode: 'Xanh', score: 80, resultValue: 1, relErrorPercent: 2, durationSec: 60,
    preScore: 1, preMax: 2, postScore: 1, postMax: 2, misconceptions: [], likert: [], createdAt: 0, source: 'local', synced: false,
    sheet: { conclusion, criteria: [], trials: measureAll(base, [{}], 42) }
  } as unknown as SubmissionRecord;

  it('bảng bài nộp', () => {
    const out = translatable(html(createElement(SubmissionTable, { rows: [record], lessonName: () => 'Đạt', onOpen: () => undefined })));
    for (const t of ['>Vàng<', '>Trắng<', '>Xanh<', '>Đạt<']) expect(out).not.toContain(t);
    expect(out).toContain('Xem bài của Vàng');
  });

  it('phiếu chi tiết', () => {
    const out = translatable(html(createElement(SubmissionDrawer, { record, plugin: custom, schoolName: 'Vàng', onClose: () => undefined, onShowEvents: () => undefined })));
    for (const t of [conclusion, 'Vàng ', '>Vàng', 'Trắng', 'Xanh', '>Nồng độ<', '>Sáng<']) expect(out).not.toContain(t);
    expect(out).toContain('Kết luận của học sinh');
  });

  it('phiếu in / file .html xuất ra không có kí tự vô hình', () => {
    const outerHTML = html(createElement(SubmissionDrawer, { record: { ...record, sheet: { ...record.sheet, criteria: [{ id: 'x', label: 'x', earned: 0, max: 1, explanation: 'Chưa nhập Nhiệt độ.' }] } } as unknown as SubmissionRecord, plugin: custom, schoolName: 'Vàng', onClose: () => undefined, onShowEvents: () => undefined }));
    vi.stubGlobal('document', { styleSheets: [] });
    const out = sheetHtml({ cloneNode: () => ({ querySelectorAll: () => [], outerHTML }) } as unknown as HTMLElement, 'Phiếu – Đạt');
    vi.unstubAllGlobals();
    expect(out).toContain('Chưa nhập Nhiệt độ.');
    expect(out).not.toMatch(/[\u2066-\u2069]/);
  });

  it('tiêu đề cột của bảng số liệu', () => {
    const measurements = base.measurements.map((m) => ({ ...m, label: 'Nồng độ' }));
    const out = translatable(html(createElement(TrialTable, { plugin: { ...custom, measurements }, trials: measureAll(base, [{}], 42), print: true })));
    expect(out).not.toContain('Nồng độ');
    expect(out).toContain('Lần');
  });
});
