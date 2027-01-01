import { describe, expect, it } from 'vitest';
import jsQR from 'jsqr';
import QRCode from 'qrcode';
import {
  NOTE_MAX, assignmentCodeFrom, assignmentUrl, cleanNote, decodeAssignment, dueState, encodeAssignment, formatDue, issuedAt, studentBaseUrl,
  type Assignment
} from '../assignment';
import { BUILTIN_PLUGINS } from '../../plugins/pluginRegistry';

const A: Assignment = { pluginId: 'hh10-chuan-do-permanganate', classCode: '10A1', due: '2027-01-05', note: 'Đo đủ 3 lần, nhớ đeo kính.' };
/** Một mốc giao hợp lệ, đúng phút (2027-01-01 03:00 UTC) */
const ISSUED = Date.UTC(2027, 0, 1, 3, 0);

/** Gói tùy ý thành mã như link thật (để thử dữ liệu xấu) */
const pack = (wire: unknown): string => Buffer.from(typeof wire === 'string' ? wire : JSON.stringify(wire), 'utf8').toString('base64url');
const wire = (over: Record<string, unknown> = {}) => ({ v: 1, b: A.pluginId, l: A.classCode, h: A.due, n: A.note, ...over });

describe('link giao bài', () => {
  it('đóng gói rồi mở ra đúng bài, lớp, hạn, lời dặn (có dấu)', () => {
    expect(decodeAssignment(encodeAssignment(A))).toEqual(A);
    const bare = { ...A, due: '', note: '' };
    expect(decodeAssignment(encodeAssignment(bare))).toEqual(bare);
  });

  it('nằm sau dấu # và chỉ chở mã bài, lớp, hạn, lời dặn (và mốc giao nếu có)', () => {
    const url = assignmentUrl(A, 'https://lab.example/');
    expect(url.startsWith('https://lab.example/#giao=')).toBe(true);
    const code = assignmentCodeFrom(new URL(url).hash) ?? '';
    expect(Object.keys(JSON.parse(Buffer.from(code, 'base64url').toString('utf8')) as object).sort()).toEqual(['b', 'h', 'l', 'n', 'v']);
    const stamped = assignmentCodeFrom(new URL(assignmentUrl({ ...A, issued: ISSUED }, 'https://lab.example/')).hash) ?? '';
    expect(JSON.parse(Buffer.from(stamped, 'base64url').toString('utf8'))).toEqual({ ...wire(), t: ISSUED / 60_000 });
  });

  it('mốc giao đi theo link, làm tròn xuống phút; link không ghi mốc vẫn mở được (không có mốc)', () => {
    expect(decodeAssignment(encodeAssignment({ ...A, issued: ISSUED }))).toEqual({ ...A, issued: ISSUED });
    expect(issuedAt(ISSUED + 59_999)).toBe(ISSUED);
    expect(decodeAssignment(pack(wire()))).toEqual(A);
    expect(decodeAssignment(pack(wire()))).not.toHaveProperty('issued');
  });

  it('chỉ nhận phần #giao=', () => {
    expect(assignmentCodeFrom('#giao=abc')).toBe('abc');
    expect(assignmentCodeFrom('#sb=abc')).toBeNull();
    expect(assignmentCodeFrom('')).toBeNull();
  });

  it('mọi bài mặc định đều giao được (mã bài hợp lệ)', () => {
    for (const p of BUILTIN_PLUGINS) expect(decodeAssignment(encodeAssignment({ ...A, pluginId: p.id }))?.pluginId).toBe(p.id);
  });

  it('lời dặn có thẻ HTML vẫn chỉ là chữ', () => {
    expect(decodeAssignment(pack(wire({ n: '<img src=x onerror=alert(1)>' })))?.note).toBe('<img src=x onerror=alert(1)>');
  });

  it.each([
    ['rỗng', ''],
    ['không phải base64', '!!!***'],
    ['không phải JSON', pack('xin chao')],
    ['không phải đối tượng', pack('[1,2]')],
    ['sai phiên bản', pack(wire({ v: 2 }))],
    ['mã bài có kí tự lạ', pack(wire({ b: '../etc' }))],
    ['mã bài quá dài', pack(wire({ b: 'a'.repeat(61) }))],
    ['lớp sai', pack(wire({ l: 'lớp của tớ' }))],
    ['lớp không phải chữ', pack(wire({ l: 10 }))],
    ['ngày không có thật', pack(wire({ h: '2027-02-30' }))],
    ['hạn không phải ngày', pack(wire({ h: 'mai nhé' }))],
    ['lời dặn quá dài', pack(wire({ n: 'a'.repeat(NOTE_MAX + 1) }))],
    ['lời dặn có kí tự điều khiển', pack(wire({ n: 'a\u0007b' }))],
    ['lời dặn có kí tự đảo chiều chữ', pack(wire({ n: 'a\u202Eb' }))],
    ['mốc giao không phải số', pack(wire({ t: '29000000' }))],
    ['mốc giao là null', pack(wire({ t: null }))],
    ['mốc giao là mảng', pack(wire({ t: [29_000_000] }))],
    ['mốc giao có phần lẻ', pack(wire({ t: 29_000_000.5 }))],
    ['mốc giao âm', pack(wire({ t: -1 }))],
    ['mốc giao bằng 0 (trước 2020)', pack(wire({ t: 0 }))],
    ['mốc giao tính bằng mili giây (quá 2100)', pack(wire({ t: 1_800_000_000_000 }))],
    ['mốc giao quá lớn', pack('{"v":1,"b":"hh10-chuan-do-permanganate","l":"10A1","h":"","n":"","t":1e999}')],
    ['mã dài bất thường', 'A'.repeat(5000)]
  ])('từ chối dữ liệu %s', (_name, code) => {
    expect(decodeAssignment(code)).toBeNull();
  });
});

describe('mã QR', () => {
  it('link dài nhất (mã bài 60 kí tự, lời dặn đủ 200 chữ có dấu) vẫn quét ra đúng', () => {
    const url = assignmentUrl({ pluginId: 'b'.repeat(60), classCode: '10A1', due: '2099-12-31', note: 'ữ'.repeat(NOTE_MAX) }, 'https://lab.example/');
    const { modules } = QRCode.create(url, { errorCorrectionLevel: 'M' });
    const [scale, margin] = [4, 4];
    const size = (modules.size + margin * 2) * scale;
    const pixels = new Uint8ClampedArray(size * size * 4).fill(255);
    for (let y = 0; y < modules.size; y++)
      for (let x = 0; x < modules.size; x++) {
        if (!modules.get(y, x)) continue;
        for (let dy = 0; dy < scale; dy++)
          for (let dx = 0; dx < scale; dx++) pixels.fill(0, (((y + margin) * scale + dy) * size + (x + margin) * scale + dx) * 4, (((y + margin) * scale + dy) * size + (x + margin) * scale + dx) * 4 + 3);
      }
    expect(jsQR(pixels, size, size)?.data).toBe(url);
  });
});

describe('cleanNote — lời dặn giáo viên gõ vào', () => {
  it('bỏ kí tự ẩn, gộp khoảng trắng và xuống dòng', () => {
    expect(cleanNote('  Đo\n\n đủ\t3 lần\u202E\u0007  ')).toBe('Đo đủ 3 lần');
  });
  it('cắt đúng giới hạn mà không xé đôi biểu tượng', () => {
    const out = cleanNote(`${'a'.repeat(NOTE_MAX - 1)}🧪`);
    expect(out).toBe('a'.repeat(NOTE_MAX - 1));
    expect(decodeAssignment(encodeAssignment({ ...A, note: out }))?.note).toBe(out);
  });
});

describe('hạn nộp chỉ để nhắc', () => {
  const now = new Date(2027, 0, 5, 23, 30).getTime();
  it('phân biệt còn hạn, hôm nay, quá hạn, không đặt hạn', () => {
    expect(dueState('2027-01-06', now)).toBe('ok');
    expect(dueState('2027-01-05', now)).toBe('today');
    expect(dueState('2027-01-04', now)).toBe('overdue');
    expect(dueState('', now)).toBe('none');
  });
  it('viết ngày kiểu Việt Nam', () => {
    expect(formatDue('2027-01-05')).toBe('05/01/2027');
  });
});

describe('studentBaseUrl — link luôn trỏ về trang học sinh', () => {
  it('bỏ /giao-vien, tham số và dấu #', () => {
    expect(studentBaseUrl('https://lab.example/giao-vien?debug=true#x')).toBe('https://lab.example/');
    expect(studentBaseUrl('https://lab.example/')).toBe('https://lab.example/');
    expect(studentBaseUrl('http://192.168.1.5:8080/index.html')).toBe('http://192.168.1.5:8080/');
    expect(studentBaseUrl('https://lab.example/khtn/giao-vien/')).toBe('https://lab.example/khtn/');
  });
});
