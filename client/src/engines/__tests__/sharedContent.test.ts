/**
 * Kiểm thử nội dung dùng chung (W8): bản dịch EN phủ hết chuỗi giao diện, các câu ghép lúc chạy cũng dịch được,
 * bài chỉ có lần cân thì lời nhắc chặn nộp nói đúng phép đo còn thiếu, thuật ngữ thống nhất.
 */
import { createRequire } from 'node:module';
import { describe, expect, it } from 'vitest';
import { EN_DICTIONARY } from '../../i18n/enDictionary';
import { translateToEnglish } from '../../i18n/translate';
import { BUILTIN_PLUGINS } from '../../plugins/pluginRegistry';
import { EQUIPMENT } from '../../data/equipmentCatalog';
import { guidedReportLine } from '../../utils/guidedSteps';
import { checkSubmission } from '../../utils/submitCheck';
import { formatOxidation, oxidationStates } from '../chemistry/redox';
import { ctxOf, lesson, measureAll } from './physicsTestKit';

const script = createRequire(import.meta.url)('../../../scripts/i18n-missing.cjs') as { BASELINE: number; findMissing(): Map<string, string> };
const VI = /[ăâđêôơưàáảãạằắẳẵặầấẩẫậèéẻẽẹềếểễệìíỉĩịòóỏõọồốổỗộờớởỡợùúủũụừứửữựỳýỷỹỵ]/i;

describe('bản dịch tiếng Anh', () => {
  it('số chuỗi chưa dịch không vượt số nền (chỉ còn chuỗi không cần dịch)', () => {
    expect(script.findMissing().size).toBeLessThanOrEqual(script.BASELINE);
  });

  it('không còn khóa hỏng, thực thể HTML hay tên cũ trong từ điển', () => {
    for (const k of Object.keys(EN_DICTIONARY)) expect(k, k).not.toMatch(/&(lt|gt|amp);|'\}$|saccharose|lưu huỳnh/);
  });

  it.each([
    guidedReportLine('guided', 4),
    guidedReportLine('self', 0),
    '12/40 kí tự – viết thêm để không bị trừ điểm',
    'Khôi phục 3 bài nộp · 2 bài đã có sẵn · bỏ qua 1 bản ghi hỏng.',
    'Máy chủ đã nhận sao lưu: lưu mới 3 bài · 1 bài đã có sẵn.',
    'Trường "steps", mục #2 sai cấu trúc (cần chuỗi).',
    'Câu hỏi trước câu 2: đáp án đúng nằm ngoài danh sách lựa chọn.',
    '2 chu kì; 6.000 amu',
    'Trừ điểm vì thiếu kính bảo hộ, găng tay (−7đ); gây 1 sự cố trong lúc làm (−3đ).',
    'Bỏ qua 2 bước: "Bật bơm đệm khí", "Đặt cổng quang điện" → trừ 8 điểm.',
    'Chưa nhập điện trở trong r của pin.',
    'Bi cầu · nhôm · 10 mm · glycerol: 6,3 cm/s; Bi cầu · nhôm · 10 mm · nước: 68,18 cm/s',
    'Số liệu đo chưa đủ để tính kết quả — kiểm tra lại các lần đo.\nCòn 5/5 câu khảo sát chưa chấm sao (mục 4).',
    '— δ ≤ 5%: động lượng của hệ được bảo toàn trong phạm vi sai số',
    'Phiếu báo cáo thí nghiệm Hóa học (mở rộng)',
    'Đo lực theo độ giãn lò xo, GHĐ 5 N hoặc 10 N tùy loại. — kéo thả vào khung 3D để đặt đúng chỗ',
    'Vị trí đặt bi (kéo bi trong 3D) (cm) — gõ số rồi Enter',
    'Đã thu: 10T1-01 — Bài tự tạo chưa có trên máy này (mã từ bản cũ — kiểm tra lại tên bài) — 80 điểm'
  ])('câu ghép lúc chạy: %s', (text) => {
    expect(translateToEnglish(text)).not.toMatch(VI);
  });

  it.each(BUILTIN_PLUGINS.map((p) => [p.id, p] as const))('nhận xét "số liệu chưa đủ" của bài %s', (_id, p) => {
    expect(translateToEnglish(`Số liệu chưa đủ để suy ra ${p.result.label} — ${p.result.hint} → trừ 30 điểm.`)).not.toMatch(VI);
  });

  it('không đoán bừa: tên riêng và câu lạ giữ nguyên', () => {
    for (const t of ['Đỗ Thị Hạnh, 10A1', 'Lê Thị Bình; Trần Văn Cường', 'Câu này không có trong từ điển; găng tay']) expect(translateToEnglish(t)).toBe(t);
  });

  it.each(['NH4NO3', '(NH4)2SO4', 'NH4+', 'FeS2', 'KMnO4', 'Fe2(SO4)3', 'H2O2', 'K2Cr2O7', 'CuSO4'])('nhãn và các bước số oxi hóa của %s', (f) => {
    const r = oxidationStates(f);
    const lines = [...Object.entries(r.states).map(([el, v]) => `${el}: ${formatOxidation(v)}`), ...r.steps];
    for (const l of lines) expect(translateToEnglish(l), l).not.toMatch(VI);
  });
});

describe('nộp bài lực cản khi chỉ có lần cân', () => {
  const p = lesson('vl10-luc-can-luc-nang');
  const check = (over: Record<string, number>): string[] =>
    checkSubmission({ plugin: p, trials: measureAll(p, [over, over, over], 42), studentValue: '6,4', conclusion: 'Lực cản làm vật rơi đều.', ctx: ctxOf(p, {}, 42), startedAt: 0, preAnswers: [0, 0, 0] }).blockers;

  it('lời nhắc chỉ rõ cần thả vật rơi, không dùng câu chung chung', () => {
    const b = check({ mode: 1 }).join(' ');
    expect(b).toContain('Vật rơi trong ống');
    expect(b).not.toContain('Số liệu đo chưa đủ để tính kết quả');
  });

  it('có lần rơi thì không nhắc', () => {
    expect(check({}).join(' ')).not.toContain('Vật rơi trong ống');
  });
});

describe('thuật ngữ trong tủ dụng cụ', () => {
  it('kí hiệu base là C, không dùng tên cũ của sulfur và moment lực', () => {
    const text = JSON.stringify(EQUIPMENT);
    expect(text).toContain('G–C');
    expect(text).not.toMatch(/G–X|lưu huỳnh|momen lực/);
  });
});
