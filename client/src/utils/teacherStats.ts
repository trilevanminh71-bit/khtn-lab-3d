/**
 * utils/teacherStats.ts — Số liệu lớp cho Cổng giáo viên (hàm thuần).
 * Đầu vào: danh sách bài nộp đã lọc theo phạm vi giáo viên. Đầu ra: 4 chỉ số tổng quan, bảng đã sắp xếp,
 * ngộ nhận nhóm theo bài và mức tăng trưởng trước/sau theo lớp (hệ số Hake g).
 */
import { mean, normalizedGain } from '../engines/statistics';
import type { SubmissionRecord } from '../types/lab';

/** Điểm từ mức này (thang 100) là đạt */
export const PASS_SCORE = 50;

export interface Summary {
  total: number;
  average: number | null;
  passRate: number | null;
  attention: number;
}

export type SortKey = 'classCode' | 'studentCode' | 'studentName' | 'lesson' | 'score' | 'relErrorPercent' | 'createdAt';
export type SortDir = 'asc' | 'desc';

export const isFlagged = (r: SubmissionRecord): boolean => (r.flags?.length ?? 0) > 0 || (r.serverRejected?.length ?? 0) > 0;

/** Cần lưu ý: chưa đạt hoặc có cờ nghi vấn / bị máy chủ từ chối */
export const needsAttention = (r: SubmissionRecord): boolean => r.score < PASS_SCORE || isFlagged(r);

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const text = (v: unknown): string => (typeof v === 'string' ? v : '');
const texts = (v: unknown): string[] => (Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : []);
const num = (v: unknown, fallback: number): number => (typeof v === 'number' && Number.isFinite(v) ? v : fallback);
const optNum = (v: unknown): number | undefined => (typeof v === 'number' && Number.isFinite(v) ? v : undefined);
const optBool = (v: unknown): boolean | undefined => (typeof v === 'boolean' ? v : undefined);

/** Nội dung phiếu để in lại; hỏng chỗ nào thì bỏ cả phiếu (bài nộp vẫn giữ) */
function cleanSheet(v: unknown): SubmissionRecord['sheet'] {
  if (!isObj(v) || !Array.isArray(v.criteria) || !Array.isArray(v.trials)) return undefined;
  const okTrials = v.trials.every((t) => isObj(t) && isObj(t.params) && isObj(t.values));
  const okCriteria = v.criteria.every((c) => isObj(c) && typeof c.label === 'string' && typeof c.max === 'number' && typeof c.earned === 'number');
  return okTrials && okCriteria ? ({ ...v, conclusion: text(v.conclusion) } as unknown as SubmissionRecord['sheet']) : undefined;
}

/**
 * Đọc một bài nộp từ nguồn ngoài (file sao lưu, máy chủ lớp): thiếu / sai kiểu → giá trị mặc định an toàn để Cổng giáo viên
 * và xuất CSV không sập. Không có uid, bài, lớp hoặc mã HS → null (không biết là bài của ai).
 */
export function cleanSubmission(raw: unknown): SubmissionRecord | null {
  if (!isObj(raw)) return null;
  const uid = text(raw.uid);
  const pluginId = text(raw.pluginId);
  const classCode = text(raw.classCode);
  const studentCode = text(raw.studentCode);
  if (!uid || !pluginId || !classCode || !studentCode) return null;
  const sources: Array<SubmissionRecord['source']> = ['local', 'qr', 'lan', 'seed'];
  const rejected = texts(raw.serverRejected);
  return {
    uid,
    pluginId,
    classCode,
    studentCode,
    studentName: text(raw.studentName) || studentCode,
    score: num(raw.score, 0),
    preScore: num(raw.preScore, 0),
    preMax: num(raw.preMax, 0),
    postScore: num(raw.postScore, 0),
    postMax: num(raw.postMax, 0),
    resultValue: num(raw.resultValue, Number.NaN),
    trueValue: num(raw.trueValue, Number.NaN),
    relErrorPercent: num(raw.relErrorPercent, 999),
    misconceptions: texts(raw.misconceptions),
    likert: Array.isArray(raw.likert) ? raw.likert.filter((x): x is number => typeof x === 'number' && Number.isFinite(x)) : [],
    durationSec: num(raw.durationSec, 0),
    createdAt: num(raw.createdAt, 0),
    synced: raw.synced === true,
    source: sources.find((s) => s === raw.source) ?? 'lan',
    sheet: cleanSheet(raw.sheet),
    validTrials: optNum(raw.validTrials),
    minTrials: optNum(raw.minTrials),
    dataEstimate: optNum(raw.dataEstimate),
    seed: optNum(raw.seed),
    preAnswered: optBool(raw.preAnswered),
    postAnswered: optBool(raw.postAnswered),
    events: Array.isArray(raw.events) ? (raw.events.filter((e) => isObj(e) && typeof e.at === 'number') as SubmissionRecord['events']) : undefined,
    serverRejected: rejected.length ? rejected : undefined,
    flags: Array.isArray(raw.flags) ? texts(raw.flags) : undefined
  };
}

/** Bài mẫu trình diễn (kể cả bản từng bị gửi nhầm lên máy chủ rồi tải về lại) hoặc bài xem thử lớp DEMO — không phải bài của học sinh */
export const isSampleRecord = (r: SubmissionRecord): boolean => r.source === 'seed' || r.uid.startsWith('seed-') || r.classCode === 'DEMO';

const minuteOf = (r: SubmissionRecord): number => Math.floor(r.createdAt / 60000);
/** Bản rút gọn quét từ mã QR: uid kết thúc bằng phút nộp (bài đầy đủ kết thúc bằng mili-giây lúc bắt đầu làm) */
const isQrCopy = (r: SubmissionRecord): boolean => r.source === 'qr' || r.uid.endsWith(`-${minuteOf(r)}`);
const attemptKey = (r: SubmissionRecord): string => [r.classCode, r.studentCode, r.pluginId, minuteOf(r)].join('|');

/**
 * Một lần làm bài có thể tới máy giáo viên hai lần: quét QR (rút gọn) và đồng bộ LAN (đầy đủ), với uid khác nhau.
 * Cùng lớp + học sinh + bài + phút nộp → bỏ bản QR. Hai bản đầy đủ thì giữ cả hai (hai lần làm thật).
 * Khách (KHACH) dùng chung một mã nên không gộp. Giữ nguyên thứ tự.
 */
export function dropQrCopies(rows: SubmissionRecord[]): SubmissionRecord[] {
  const full = new Set(rows.filter((r) => !isQrCopy(r)).map(attemptKey));
  return rows.filter((r) => r.studentCode === 'KHACH' || !isQrCopy(r) || !full.has(attemptKey(r)));
}

export function summarize(rows: SubmissionRecord[]): Summary {
  const total = rows.length;
  return {
    total,
    average: total ? mean(rows.map((r) => r.score)) : null,
    passRate: total ? (rows.filter((r) => r.score >= PASS_SCORE).length / total) * 100 : null,
    attention: rows.filter(needsAttention).length
  };
}

export function sortRows(rows: SubmissionRecord[], key: SortKey, dir: SortDir, lessonName: (id: string) => string): SubmissionRecord[] {
  const value = (r: SubmissionRecord): string | number => (key === 'lesson' ? lessonName(r.pluginId) : r[key]);
  return [...rows].sort((a, b) => {
    const x = value(a);
    const y = value(b);
    const d = typeof x === 'number' && typeof y === 'number' ? x - y : String(x).localeCompare(String(y), 'vi');
    return dir === 'asc' ? d : -d;
  });
}

export interface LessonMisconceptions {
  pluginId: string;
  /** Số bài nộp của bài học này */
  total: number;
  items: Array<{ id: string; count: number }>;
}

/** Chỉ trả về bài học có ít nhất một ngộ nhận; bài nhiều lỗi nhất đứng đầu */
export function misconceptionsByLesson(rows: SubmissionRecord[]): LessonMisconceptions[] {
  const by = new Map<string, { total: number; counts: Map<string, number> }>();
  for (const r of rows) {
    const g = by.get(r.pluginId) ?? { total: 0, counts: new Map<string, number>() };
    g.total++;
    for (const m of r.misconceptions ?? []) g.counts.set(m, (g.counts.get(m) ?? 0) + 1);
    by.set(r.pluginId, g);
  }
  const errors = (g: LessonMisconceptions): number => g.items.reduce((s, x) => s + x.count, 0);
  return [...by.entries()]
    .map(([pluginId, g]) => ({ pluginId, total: g.total, items: [...g.counts.entries()].map(([id, count]) => ({ id, count })).sort((a, b) => b.count - a.count) }))
    .filter((g) => g.items.length > 0)
    .sort((a, b) => errors(b) - errors(a));
}

/** Bài đủ dữ liệu để tính mức tăng trưởng: có cả câu hỏi trước và sau, và học sinh không bấm "Bỏ qua" bên nào */
export const gainMeasurable = (r: SubmissionRecord): boolean =>
  r.preMax > 0 && r.postMax > 0 && r.preAnswered !== false && r.postAnswered !== false && !r.flags?.includes('bo-qua-cau-hoi-truoc') && !r.flags?.includes('bo-qua-cau-hoi-sau');

export interface ClassGrowth {
  classCode: string;
  count: number;
  /** % trả lời đúng trước / sau thực hành */
  pre: number;
  post: number;
  gain: number;
  score: number;
}

export function growthByClass(rows: SubmissionRecord[]): ClassGrowth[] {
  const by = new Map<string, SubmissionRecord[]>();
  for (const r of rows) by.set(r.classCode, [...(by.get(r.classCode) ?? []), r]);
  return [...by.entries()]
    .sort(([a], [b]) => a.localeCompare(b, 'vi', { numeric: true }))
    .map(([classCode, list]) => {
      const valid = list.filter(gainMeasurable);
      return {
        classCode,
        count: list.length,
        pre: mean(valid.map((r) => (r.preScore / r.preMax) * 100)),
        post: mean(valid.map((r) => (r.postScore / r.postMax) * 100)),
        gain: mean(valid.map((r) => normalizedGain(r.preScore, r.postScore, r.postMax))),
        score: mean(list.map((r) => r.score))
      };
    });
}
