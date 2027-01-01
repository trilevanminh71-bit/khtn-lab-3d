/**
 * offline/db.ts — Cơ sở dữ liệu IndexedDB (Dexie.js) chạy hoàn toàn offline trên trình duyệt.
 *
 * Bảng:
 *  - accountDrafts : bản nháp tự lưu mỗi 5 giây, TÁCH THEO TÀI KHOẢN (khóa = "lớp-mã HS::pluginId")
 *  - drafts        : bảng nháp cũ dùng chung (khóa = pluginId) — v2 đã chuyển hết sang accountDrafts
 *  - submissions   : bài nộp (điểm, pre/post, ngộ nhận, khảo sát) — nguồn dữ liệu cho Cổng GV & KHKT
 *  - auditLog      : nhật ký thao tác quan trọng (nộp bài, đổi PIN, nhập gói...)
 *  - syncQueue     : hàng đợi gửi lên server LAN khi có mạng
 *  - customPlugins : bài học do CMS / No-Code Wizard / Remote JSON tạo (ghi đè bài mặc định cùng id)
 *  - customAssets  : ảnh tiêu bản kính hiển vi / mô hình .glb tải lên
 *  - aiCache       : bộ nhớ đệm câu trả lời AI (tiết kiệm hạn mức)
 *  - surveys       : khảo sát Likert 5 sao
 *  - kv            : cặp khóa–giá trị (phiên bản gói remote, quota AI theo ngày...)
 */
import Dexie, { type Table } from 'dexie';
import { accountIdOf, draftKey, type AccountLike } from '../utils/accountKey';
import { cleanSubmission, isSampleRecord } from '../utils/teacherStats';
import type {
  AuditEntry,
  CustomAssetRecord,
  DraftRecord,
  LabPluginDef,
  SubmissionRecord,
  SurveyRecord
} from '../types/lab';

export interface SyncQueueItem {
  id?: number;
  kind: 'submission';
  uid: string;
  payload: SubmissionRecord;
  tries: number;
  createdAt: number;
  /** Máy chủ từ chối hẳn (lỗi 4xx) → gác sang bên, giữ trên máy. Lỗi tạm thời (5xx, 408, 429) KHÔNG BAO GIỜ gắn cờ này */
  failed?: boolean;
  /** Lí do lần gửi lỗi gần nhất (tiếng Việt) */
  lastError?: string;
}

export interface CustomPluginRecord {
  id: string;
  plugin: LabPluginDef;
  source: LabPluginDef['source'];
  updatedAt: number;
}

export interface AiCacheRecord {
  key: string;
  answer: string;
  at: number;
}

export interface KvRecord {
  key: string;
  value: string;
}

/** Nháp trong bảng mới: khóa = "tài khoản::bài" (utils/accountKey.draftKey) */
export type AccountDraftRecord = DraftRecord & { key: string; accountId: string };

class LabDatabase extends Dexie {
  /** Bảng nháp CŨ (khóa = pluginId, dùng chung mọi tài khoản) — chỉ còn để chuyển dữ liệu sang accountDrafts */
  drafts!: Table<DraftRecord, string>;
  accountDrafts!: Table<AccountDraftRecord, string>;
  submissions!: Table<SubmissionRecord, number>;
  auditLog!: Table<AuditEntry, number>;
  syncQueue!: Table<SyncQueueItem, number>;
  customPlugins!: Table<CustomPluginRecord, string>;
  customAssets!: Table<CustomAssetRecord, number>;
  aiCache!: Table<AiCacheRecord, string>;
  surveys!: Table<SurveyRecord, number>;
  kv!: Table<KvRecord, string>;

  constructor() {
    super('khtn-lab-3d');
    this.version(1).stores({
      drafts: 'pluginId, savedAt',
      submissions: '++id, &uid, pluginId, classCode, studentCode, createdAt, synced, source',
      auditLog: '++id, at, type',
      syncQueue: '++id, uid, createdAt',
      customPlugins: 'id, source, updatedAt',
      customAssets: '++id, &key, pluginId, kind',
      aiCache: 'key, at',
      surveys: '++id, pluginId, createdAt',
      kv: 'key'
    });
    // v2: nháp tách theo từng tài khoản học sinh. Nháp cũ (chưa biết của ai) giao cho tài khoản đang đăng nhập
    // trên máy lúc nâng cấp — đúng người vừa làm dở — rồi xóa khỏi bảng cũ để không lộ sang tài khoản khác.
    this.version(2)
      .stores({ accountDrafts: 'key, accountId, pluginId, savedAt' })
      .upgrade(async (tx) => {
        const owner = legacySessionAccount();
        const old = await tx.table<DraftRecord, string>('drafts').toArray();
        for (const d of old) {
          await tx.table<AccountDraftRecord, string>('accountDrafts').put({ ...d, accountId: owner, key: draftKey(owner, d.pluginId) });
        }
        await tx.table('drafts').clear();
      });
  }
}

/** Tài khoản đang lưu trong localStorage lúc nâng cấp CSDL (không đọc được → khách) */
function legacySessionAccount(): string {
  try {
    const raw = typeof localStorage !== 'undefined' ? localStorage.getItem('khtn-lab-session') : null;
    const s: unknown = raw ? JSON.parse(raw) : null;
    if (s && typeof s === 'object' && 'classCode' in s && 'studentCode' in s) {
      const o = s as { classCode: unknown; studentCode: unknown };
      if (typeof o.classCode === 'string' && typeof o.studentCode === 'string') return accountIdOf({ classCode: o.classCode, studentCode: o.studentCode });
    }
  } catch {
    /* hỏng dữ liệu phiên → khách */
  }
  return accountIdOf(null);
}

export const db = new LabDatabase();

/* ------------------------------ Nháp ------------------------------ */
/** Lưu nháp vào đúng tài khoản ghi trong draft.accountId (thiếu → khách) */
export async function saveDraft(draft: DraftRecord): Promise<void> {
  const accountId = draft.accountId ?? accountIdOf(null);
  await db.accountDrafts.put({ ...draft, accountId, key: draftKey(accountId, draft.pluginId) });
}
export async function loadDraft(accountId: string, pluginId: string): Promise<DraftRecord | undefined> {
  return db.accountDrafts.get(draftKey(accountId, pluginId));
}
export async function clearDraft(accountId: string, pluginId: string): Promise<void> {
  await db.accountDrafts.delete(draftKey(accountId, pluginId));
}
/** Mọi nháp của MỘT tài khoản, mới nhất trước */
export async function listDrafts(accountId: string): Promise<DraftRecord[]> {
  const list = await db.accountDrafts.where('accountId').equals(accountId).toArray();
  return list.sort((a, b) => b.savedAt - a.savedAt);
}

/* ---------------------------- Nhật ký ----------------------------- */
export async function audit(type: string, detail: string): Promise<void> {
  try {
    await db.auditLog.add({ at: Date.now(), type, detail });
    const count = await db.auditLog.count();
    if (count > 2000) {
      const old = await db.auditLog.orderBy('at').limit(count - 2000).primaryKeys();
      await db.auditLog.bulkDelete(old);
    }
  } catch {
    /* IndexedDB có thể bị chặn ở chế độ ẩn danh — bỏ qua để không làm hỏng thao tác chính */
  }
}

/* ---------------------------- Bài nộp ----------------------------- */
/** Thêm bài nộp; bỏ qua nếu trùng uid (quét QR 2 lần) — trả về true nếu là bài mới */
export async function addSubmission(rec: SubmissionRecord): Promise<boolean> {
  const exist = await db.submissions.where('uid').equals(rec.uid).first();
  if (exist) return false;
  await db.submissions.add(rec);
  return true;
}

/** Khôi phục bài nộp từ file sao lưu trong một giao dịch: bản ghi hỏng bị bỏ riêng, lỗi bộ nhớ giữa chừng thì không ghi gì */
export async function restoreSubmissions(list: unknown[]): Promise<{ added: number; duplicates: number; invalid: number }> {
  return db.transaction('rw', db.submissions, async () => {
    const out = { added: 0, duplicates: 0, invalid: 0 };
    for (const raw of list) {
      const rec = cleanSubmission(raw);
      if (!rec) out.invalid++;
      else if (await addSubmission(rec)) out.added++;
      else out.duplicates++;
    }
    return out;
  });
}

/**
 * Bản ghi trong file mà máy chưa có. Mỗi bản đang có chỉ "khớp" một bản trong file, nên khôi phục lại lần nữa (hoặc trên
 * chính máy đã sao lưu) không nhân đôi, còn hai bản giống hệt nhau trong file vẫn giữ đủ hai. So theo nội dung, bỏ qua id.
 */
function missingFrom<T>(existing: T[], incoming: T[], keyOf: (r: T) => string): T[] {
  const have = new Map<string, number>();
  for (const r of existing) have.set(keyOf(r), (have.get(keyOf(r)) ?? 0) + 1);
  return incoming.filter((r) => {
    const n = have.get(keyOf(r)) ?? 0;
    if (n > 0) have.set(keyOf(r), n - 1);
    return n === 0;
  });
}

/** Khôi phục các bảng phụ đã được xuất cùng gói sao lưu: chỉ thêm phần máy chưa có; bản ghi sai bị bỏ qua. */
export async function restoreBackupTables(surveys: unknown[], auditEntries: unknown[]): Promise<{ surveys: number; auditLog: number }> {
  return db.transaction('rw', db.surveys, db.auditLog, async () => {
    const validSurveys = surveys.filter((x): x is SurveyRecord => {
      if (!x || typeof x !== 'object') return false;
      const v = x as Partial<SurveyRecord>;
      return typeof v.pluginId === 'string' && typeof v.studentCode === 'string' && Array.isArray(v.ratings) &&
        v.ratings.every((n) => typeof n === 'number') && typeof v.comment === 'string' && typeof v.createdAt === 'number';
    }).map(({ id: _id, ...v }) => v);
    const validAudit = auditEntries.filter((x): x is AuditEntry => {
      if (!x || typeof x !== 'object') return false;
      const v = x as Partial<AuditEntry>;
      return typeof v.at === 'number' && typeof v.type === 'string' && typeof v.detail === 'string';
    }).map(({ id: _id, ...v }) => v);
    const newSurveys = missingFrom<SurveyRecord>(await db.surveys.toArray(), validSurveys, (r) => JSON.stringify([r.pluginId, r.studentCode, r.createdAt, r.ratings, r.comment]));
    const newAudit = missingFrom<AuditEntry>(await db.auditLog.toArray(), validAudit, (r) => JSON.stringify([r.at, r.type, r.detail]));
    if (newSurveys.length) await db.surveys.bulkAdd(newSurveys);
    if (newAudit.length) await db.auditLog.bulkAdd(newAudit);
    return { surveys: newSurveys.length, auditLog: newAudit.length };
  });
}

/** Bài đã nộp trên máy này của MỘT tài khoản: đúng cả lớp lẫn mã HS, vì hai lớp có thể trùng mã trên máy dùng chung */
export async function listSubmissionsOf(who: AccountLike | null | undefined): Promise<SubmissionRecord[]> {
  if (!who?.studentCode) return [];
  const rows = await db.submissions.where('studentCode').equals(who.studentCode).toArray();
  return rows.filter((r) => r.classCode === who.classCode);
}

export async function enqueueSync(rec: SubmissionRecord): Promise<void> {
  await db.syncQueue.add({ kind: 'submission', uid: rec.uid, payload: rec, tries: 0, createdAt: Date.now() });
}

/**
 * Học sinh nộp bài: ghi bài nộp + phiếu khảo sát + hàng đợi gửi trong MỘT giao dịch, nên không bao giờ có bài "đã lưu"
 * mà không nằm trong hàng đợi. Bài xem thử lớp DEMO chỉ lưu trên máy, không xếp hàng.
 * Trả về false nếu uid đã có (không ghi gì). Lỗi bộ nhớ → ném lỗi, không để lại dữ liệu dở dang.
 */
export async function storeSubmission(rec: SubmissionRecord, survey?: Omit<SurveyRecord, 'id'>): Promise<boolean> {
  return db.transaction('rw', db.submissions, db.surveys, db.syncQueue, async () => {
    if (!(await addSubmission(rec))) return false;
    if (survey) await db.surveys.add(survey);
    if (rec.classCode !== 'DEMO') await enqueueSync(rec);
    return true;
  });
}

/** Số bài tối đa trong một lần gửi (máy chủ nhận ≤ 500; lô nhỏ để mạng LAN yếu vẫn kịp trong thời gian chờ) */
export const SYNC_CHUNK_SIZE = 50;
/** Lô có bài đã gặp lỗi 5xx từng này lần → gửi riêng từng bài, để một bài làm máy chủ lỗi không chặn các bài khác */
export const SYNC_SPLIT_AFTER = 3;
/** Đang gửi riêng mà liên tiếp từng này bài lỗi 5xx → coi như cả máy chủ hỏng, dừng để lần sau thử tiếp */
const SYNC_OUTAGE_AFTER = 3;

/** Chia danh sách thành các lô ≤ size phần tử, giữ nguyên thứ tự */
export function chunkList<T>(items: T[], size: number): T[][] {
  const n = Math.max(1, Math.floor(size));
  const out: T[][] = [];
  for (let i = 0; i < items.length; i += n) out.push(items.slice(i, i + n));
  return out;
}

/**
 * Mã HTTP 4xx = máy chủ hiểu yêu cầu nhưng KHÔNG nhận dữ liệu (sai cấu trúc, quá lớn…) → gửi lại y nguyên vẫn lỗi.
 * Ngoại lệ tạm thời: 408 (hết thời gian chờ) và 429 (quá nhiều yêu cầu) — để lần sau thử lại.
 */
export function isPermanentHttpError(status: number): boolean {
  return status >= 400 && status < 500 && status !== 408 && status !== 429;
}

type SendOutcome =
  | { kind: 'ok'; rejected: Map<string, string[]> }
  | { kind: 'http'; status: number }
  | { kind: 'network' };

/** Gửi một lô bài lên máy chủ. Không ném lỗi: trả về kết quả đã phân loại */
async function postBatch(apiUrl: string, payloads: SubmissionRecord[], timeoutMs: number): Promise<SendOutcome> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(`${apiUrl}/api/submissions/sync`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ submissions: payloads }),
      signal: ctrl.signal
    });
    if (!res.ok) return { kind: 'http', status: res.status };
    // Máy chủ trả danh sách bài bị từ chối (rỗng / bất thường) → ghi lí do, không gửi lại
    const rejected = new Map<string, string[]>();
    try {
      const body: unknown = await res.json();
      if (typeof body === 'object' && body !== null && Array.isArray((body as { rejected?: unknown }).rejected)) {
        for (const r of (body as { rejected: Array<{ uid?: unknown; reasons?: unknown }> }).rejected) {
          if (typeof r?.uid === 'string') rejected.set(r.uid, Array.isArray(r.reasons) ? r.reasons.map(String) : []);
        }
      }
    } catch {
      rejected.clear();
    }
    return { kind: 'ok', rejected };
  } catch {
    return { kind: 'network' };
  } finally {
    clearTimeout(timer);
  }
}

/** Máy chủ đã nhận lô: xóa khỏi hàng đợi, đánh dấu bài đã đồng bộ / bị từ chối. Trả về số bài được nhận */
async function markDelivered(items: SyncQueueItem[], rejected: Map<string, string[]>): Promise<number> {
  const ids = items.map((i) => i.id).filter((x): x is number => typeof x === 'number');
  await db.syncQueue.bulkDelete(ids);
  let bad = 0;
  for (const it of items) {
    const reasons = rejected.get(it.uid);
    if (reasons) bad += 1;
    await db.submissions
      .where('uid')
      .equals(it.uid)
      .modify((r) => {
        r.synced = !reasons;
        if (reasons) r.serverRejected = reasons;
        else delete r.serverRejected;
      });
  }
  if (bad) await audit('server-reject', `${bad} bài bị máy chủ từ chối`);
  return items.length - bad;
}

/** Ghi nhận một lần gửi lỗi. Chỉ lỗi vĩnh viễn mới gác bài sang bên; bài vẫn luôn nằm trên máy */
async function markFailedAttempt(items: SyncQueueItem[], reason: string, permanent: boolean): Promise<void> {
  for (const it of items) {
    if (typeof it.id !== 'number') continue;
    it.tries += 1;
    await db.syncQueue.update(it.id, { tries: it.tries, lastError: reason, failed: permanent });
    if (permanent) await audit('sync-failed', `${it.uid}: ${reason}`);
  }
}

/** Bản cũ từng gác hẳn bài sau 10 lần lỗi tạm thời: nhận ra để tự gửi lại. Bài bị từ chối thật (4xx) thì không */
const wasStranded = (it: SyncQueueItem): boolean => /lỗi (5\d\d|408|429)$/.test(it.lastError ?? '');

/** Gửi riêng từng bài của một lô lỗi để tìm đúng bài hỏng, không bỏ oan bài tốt. stop = nên dừng cả lượt gửi */
async function sendOneByOne(apiUrl: string, items: SyncQueueItem[], timeoutMs: number): Promise<{ sent: number; stop: boolean }> {
  let sent = 0;
  let failsInRow = 0;
  for (const it of items) {
    const r = await postBatch(apiUrl, [it.payload], timeoutMs);
    // Mất mạng giữa chừng: các bài còn lại để lần sau (không tính là lỗi của bài)
    if (r.kind === 'network') return { sent, stop: true };
    if (r.kind === 'ok') {
      sent += await markDelivered([it], r.rejected);
      failsInRow = 0;
      continue;
    }
    // Bị giới hạn tần suất: chưa phải lỗi của bài → giữ nguyên, không tính lần thử
    if (r.status === 429) return { sent, stop: true };
    const permanent = isPermanentHttpError(r.status);
    await markFailedAttempt([it], `Máy chủ trả lỗi ${r.status}`, permanent);
    failsInRow = permanent ? 0 : failsInRow + 1;
    if (r.status === 408 || failsInRow >= SYNC_OUTAGE_AFTER) return { sent, stop: true };
  }
  return { sent, stop: false };
}

/** Lần gửi đang chạy — các lần gọi chồng nhau được xếp nối tiếp, không gửi trùng một bài hai lần */
let inFlight: Promise<number> | null = null;

/**
 * Gửi hàng đợi lên server LAN/Cloud theo lô ≤ SYNC_CHUNK_SIZE bài.
 *  - Lô lỗi 4xx → gửi lại từng bài; bài lỗi vĩnh viễn được gắn cờ `failed` (giữ trên máy, không chặn các bài sau).
 *  - 429 (máy chủ giới hạn tần suất) → dừng, không tính lần thử, lần sau gửi lại.
 *  - Lỗi 5xx / 408 → dừng, giữ nguyên trong hàng đợi để lần sau thử tiếp (không giới hạn số lần);
 *    lô lỗi 5xx lặp lại từ SYNC_SPLIT_AFTER lần → gửi riêng từng bài.
 *  - Mất mạng / hết thời gian chờ → giữ nguyên để thử lại sau.
 * Đầu vào: apiUrl, thời gian chờ mỗi lô. Đầu ra: số bài máy chủ đã nhận.
 */
export function flushSyncQueue(apiUrl: string, timeoutMs = 6000): Promise<number> {
  const prev = inFlight ?? Promise.resolve(0);
  const run = prev.catch(() => 0).then(() => flushOnce(apiUrl, timeoutMs));
  const tracked = run.finally(() => {
    if (inFlight === tracked) inFlight = null;
  });
  inFlight = tracked;
  return tracked;
}

async function flushOnce(apiUrl: string, timeoutMs: number): Promise<number> {
  let pending: SyncQueueItem[];
  try {
    // Bài hay lỗi xếp sau để bài mới không phải chờ (sắp xếp ổn định: cùng số lần thì theo thứ tự nộp)
    pending = (await db.syncQueue.toArray()).filter((i) => !i.failed || wasStranded(i)).sort((a, b) => a.tries - b.tries);
  } catch {
    return 0;
  }
  let sent = 0;
  for (const batch of chunkList(pending, SYNC_CHUNK_SIZE)) {
    try {
      const r = await postBatch(apiUrl, batch.map((i) => i.payload), timeoutMs);
      if (r.kind === 'ok') {
        sent += await markDelivered(batch, r.rejected);
        continue;
      }
      // Mất mạng hoặc bị giới hạn tần suất: chưa phải lỗi của bài → dừng, lần sau gửi lại
      if (r.kind === 'network' || r.status === 429) break;
      if (isPermanentHttpError(r.status)) {
        if (batch.length === 1) {
          await markFailedAttempt(batch, `Máy chủ trả lỗi ${r.status}`, true);
          continue;
        }
        const one = await sendOneByOne(apiUrl, batch, timeoutMs);
        sent += one.sent;
        if (one.stop) break;
        continue;
      }
      // 5xx / 408: máy chủ đang trục trặc → giữ lại để lần sau; lỗi 5xx lặp mãi có thể do một bài hỏng trong lô
      await markFailedAttempt(batch, `Máy chủ trả lỗi ${r.status}`, false);
      if (r.status < 500 || batch.length === 1 || !batch.some((i) => i.tries >= SYNC_SPLIT_AFTER)) break;
      const one = await sendOneByOne(apiUrl, batch, timeoutMs);
      sent += one.sent;
      if (one.stop) break;
    } catch {
      // IndexedDB lỗi khi cập nhật trạng thái → dừng, lần sau thử lại
      break;
    }
  }
  return sent;
}

/** Máy chủ bản cũ từ chối bài bỏ qua câu hỏi sau; nay nhận và gắn cờ → những bài này nên gửi lại */
const OLD_POST_QUIZ_REASON = 'Chưa làm câu hỏi sau thí nghiệm.';

/** Bài làm trên máy này, máy chủ chưa có và còn cơ hội được nhận */
export function isUnsent(r: SubmissionRecord): boolean {
  return r.source === 'local' && !r.synced && !isSampleRecord(r) && (r.serverRejected ?? []).every((x) => x === OLD_POST_QUIZ_REASON);
}

/** Giáo viên bấm "Gửi lại": xếp mọi bài chưa lên máy chủ vào hàng đợi (kể cả bài từng bị gác). Trả về số bài sẽ gửi */
export async function requeueUnsent(): Promise<number> {
  return db.transaction('rw', db.submissions, db.syncQueue, async () => {
    const queued = new Set<string>();
    for (const it of await db.syncQueue.toArray()) {
      queued.add(it.uid);
      if (it.failed && typeof it.id === 'number') await db.syncQueue.update(it.id, { failed: false, tries: 0 });
    }
    for (const r of await db.submissions.toArray()) {
      if (!isUnsent(r) || queued.has(r.uid)) continue;
      queued.add(r.uid);
      await enqueueSync(r);
    }
    return queued.size;
  });
}

/* -------------------------- Bài tùy biến -------------------------- */
export async function listCustomPlugins(): Promise<LabPluginDef[]> {
  const rows = await db.customPlugins.toArray();
  return rows.map((r) => r.plugin);
}
export async function saveCustomPlugin(plugin: LabPluginDef): Promise<void> {
  await db.customPlugins.put({ id: plugin.id, plugin, source: plugin.source, updatedAt: Date.now() });
}
export async function deleteCustomPlugin(id: string): Promise<void> {
  await db.customPlugins.delete(id);
}

/* --------------------------- Tài nguyên --------------------------- */
export async function saveAsset(rec: Omit<CustomAssetRecord, 'id'>): Promise<void> {
  const exist = await db.customAssets.where('key').equals(rec.key).first();
  if (exist?.id !== undefined) await db.customAssets.delete(exist.id);
  await db.customAssets.add(rec);
}
export async function getAsset(key: string): Promise<CustomAssetRecord | undefined> {
  return db.customAssets.where('key').equals(key).first();
}
export async function deleteAsset(key: string): Promise<void> {
  await db.customAssets.where('key').equals(key).delete();
}

/* ---------------------------- Cache AI ---------------------------- */
export async function getAiCache(key: string): Promise<string | undefined> {
  const r = await db.aiCache.get(key);
  if (!r) return undefined;
  // Hết hạn sau 30 ngày
  if (Date.now() - r.at > 30 * 86400000) {
    await db.aiCache.delete(key);
    return undefined;
  }
  return r.answer;
}
export async function setAiCache(key: string, answer: string): Promise<void> {
  await db.aiCache.put({ key, answer, at: Date.now() });
}

/* ------------------------------ KV ------------------------------- */
export async function kvGet(key: string): Promise<string | undefined> {
  return (await db.kv.get(key))?.value;
}
export async function kvSet(key: string, value: string): Promise<void> {
  await db.kv.put({ key, value });
}

/** Đếm & tăng lượt dùng AI trong ngày (quota). Trả về số lượt đã dùng sau khi tăng. */
export async function bumpAiQuota(): Promise<number> {
  const day = new Date().toISOString().slice(0, 10);
  const key = `aiQuota:${day}`;
  const used = Number((await kvGet(key)) ?? '0') + 1;
  await kvSet(key, String(used));
  return used;
}
export async function getAiQuotaUsed(): Promise<number> {
  const day = new Date().toISOString().slice(0, 10);
  return Number((await kvGet(`aiQuota:${day}`)) ?? '0');
}
