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
import { isolate, lessonMark, lessonText, nameMark } from '../../i18n/userText';
import { BUILTIN_PLUGINS } from '../../plugins/pluginRegistry';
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
    expect(translateToEnglish(`chưa nêu các ý: ${list} → −6đ.`)).toBe(`ideas not found (marked by Vietnamese terms): ${list} → −6 pts.`);
    expect(translateToEnglish(`Kết luận quá ngắn (20 ký tự, cần ≥ 40) → −2đ; chưa nêu các ý: ${list} → −6đ.`)).toBe(
      `The conclusion is too short (20 characters, at least 40 needed) → −2 pts; ideas not found (marked by Vietnamese terms): ${list} → −6 pts.`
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

  it('phần được bọc bằng isolate() giữ nguyên, phần còn lại vẫn dịch', () => {
    const strip = (s: string): string => s.replace(/[\u2068\u2069]/g, '');
    expect(strip(translateToEnglish(`Xem bài của ${isolate('Đạt')}`))).toBe("View Đạt's submission");
    expect(strip(translateToEnglish(`Đã thu: ${isolate('10A1/01')} — ${isolate('Đạt')} — 80 điểm`))).toMatch(/— Đạt — 80 (pts|points)/);
    expect(strip(translateToEnglish(`Đã thu: ${isolate('10A1/01')} — ${isolate('Trong nhà — Sáng: 5')} — 80 điểm`))).toContain('Trong nhà — Sáng: 5');
    expect(translateToEnglish(isolate('Đạt'))).toBe(isolate('Đạt'));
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

  it('lessonText bọc chữ của giáo viên trong câu ghép, không bọc hai lần, bài mặc định giữ nguyên câu', () => {
    const s = 'Chưa nhập Nhiệt độ.';
    expect(lessonText(base, s)).toBe(s);
    const once = lessonText(custom, s);
    expect(once).toBe(`Chưa nhập ${isolate('Nhiệt độ')}.`);
    expect(lessonText(custom, once)).toBe(once);
  });

  it('LessonText chỉ thêm thẻ span khi cần', () => {
    expect(html(createElement(LessonText, { plugin: base, text: base.title }))).not.toContain('span');
    expect(html(createElement(LessonText, { plugin: custom, text: 'Nồng độ' }))).toBe('<span data-no-i18n="">Nồng độ</span>');
  });
});

describe('mọi chỗ hiện chữ người dùng trong mã nguồn đều được đánh dấu', () => {
  const FIELD = /\b(studentName|studentCode|classCode|conclusion|notes|shortTitle|sgkRef|theory|equation|objectives|conclusionPrompt|prompt|explanation|hint|instruction|role|purpose|caution)\b/;
  const MARK = /NO_I18N|Mark\(|nameText\(|lessonText\(|LessonText|isolate\(/;
  /** Câu có sẵn của ứng dụng: mô tả bước (ProcessStepper), gợi ý của trợ lý, chú thích cài đặt, phương trình trong sổ phản ứng */
  const APP_TEXT = new Set(['b.hint', 'e.hint', 'hint', 'r.equation']);
  const files = ['src/components', 'src/core'].flatMap((d) => readdirSync(d, { recursive: true, encoding: 'utf8' }).filter((f) => f.endsWith('.tsx')).map((f) => join(d, f)));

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
    expect(out).toContain(`Xem bài của ${isolate('Vàng')}`);
  });

  it('phiếu chi tiết', () => {
    const out = translatable(html(createElement(SubmissionDrawer, { record, plugin: custom, schoolName: 'Vàng', onClose: () => undefined, onShowEvents: () => undefined })));
    for (const t of [conclusion, 'Vàng ', '>Vàng', 'Trắng', 'Xanh', '>Nồng độ<', '>Sáng<']) expect(out).not.toContain(t);
    expect(out).toContain('Kết luận của học sinh');
  });

  it('tiêu đề cột của bảng số liệu', () => {
    const measurements = base.measurements.map((m) => ({ ...m, label: 'Nồng độ' }));
    const out = translatable(html(createElement(TrialTable, { plugin: { ...custom, measurements }, trials: measureAll(base, [{}], 42), print: true })));
    expect(out).not.toContain('Nồng độ');
    expect(out).toContain('Lần');
  });
});
