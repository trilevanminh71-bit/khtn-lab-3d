/** G8, G11, G12, G20: câu chữ trong bài Hóa học, Sinh học. */
import { describe, expect, it } from 'vitest';
import { cellObservationPlugin } from '../../plugins/biology/cellObservation';
import { cellSignalPlugin, enzymeConditionsPlugin } from '../../plugins/biology/conceptPlugins';
import { enzymeAmylasePlugin } from '../../plugins/biology/enzymeAmylase';
import { plasmolysisPlugin } from '../../plugins/biology/plasmolysis';
import { redoxBalancePlugin } from '../../plugins/chemistry/conceptPlugins';
import { kmno4TitrationPlugin } from '../../plugins/chemistry/kmno4Titration';
import { REDOX_REACTIONS } from '../chemistry/redox';

describe('G8 – câu hỏi tốc độ truyền tin', () => {
  it('chỉ so sánh với nội tiết, cận tiết; giữ đáp án', () => {
    const q = cellSignalPlugin.postQuiz.find((x) => x.id === 'p2')!;
    expect(q.prompt).toMatch(/nội tiết.*cận tiết/);
    expect(q.prompt).not.toContain('trong 4 phương thức');
    expect(q.options[q.correctIndex]).toBe('Qua synapse');
  });
});
describe('G11 – tên phần, chương theo mục lục SGK KNTT', () => {
  // Nguồn: https://vietjack.com/sinh-10-kn/index.jsp và https://loigiaihay.com/sgk-sinh-10-ket-noi-tri-thuc-c854.html
  it('Phần một: Sinh học tế bào; Chương 4: Chuyển hóa năng lượng trong tế bào', () => {
    expect(cellObservationPlugin.chapter).toBe('Phần một. Chương 2: Cấu trúc tế bào');
    for (const p of [enzymeAmylasePlugin, enzymeConditionsPlugin]) expect(p.chapter).toBe('Chương 4: Chuyển hóa năng lượng trong tế bào');
  });
});
describe('G12 – danh pháp', () => {
  it('dùng sucrose, giữ tên cũ làm từ khóa', () => {
    const { tags, ...rest } = plasmolysisPlugin;
    expect(JSON.stringify(rest)).not.toMatch(/saccharose/i);
    expect(JSON.stringify(rest)).toContain('sucrose');
    expect(tags).toContain('saccharose');
  });
  it('không trộn tên cũ kẽm/đồng với tên IUPAC trong câu', () => {
    expect(REDOX_REACTIONS[0].note).not.toMatch(/kẽm|đồng/i);
    expect(redoxBalancePlugin.tags).toEqual(expect.arrayContaining(['kẽm', 'đồng']));
  });
  it('số oxi hóa của Mn không viết như điện tích ion', () => {
    expect(JSON.stringify(kmno4TitrationPlugin)).not.toMatch(/Mn⁺/);
  });
});
describe('G20 – câu hỏi tổng hệ số', () => {
  it('đề không cho sẵn hệ số; đáp án vẫn 19', () => {
    const q = redoxBalancePlugin.postQuiz.find((x) => x.id === 'p2')!;
    expect(q.prompt).toContain('NH₃ + O₂ → NO + H₂O');
    expect(q.prompt).not.toMatch(/\dNH₃|\dO₂|\dNO|\dH₂O/);
    expect(q.options[q.correctIndex]).toBe('19');
  });
});
