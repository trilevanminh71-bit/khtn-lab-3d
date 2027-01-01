/**
 * store/useLabStore.ts — Trạng thái toàn cục (Zustand).
 * Quản lý: danh mục bài, phiên học sinh, thông số chỉnh/ẩn, tiến trình các bước, số liệu đo, PPE,
 * sự cố, trạng thái cảnh 3D, cài đặt (đồ họa máy yếu, trợ năng, API, PIN), chế độ Split-Screen,
 * KHKT Mode, phiên PIN, Auto-Adaptive FPS (mức chất lượng), modal đang mở.
 */
import { addRecent, loadRecent, saveRecent } from '../utils/recentStudents';
import { equipmentById, SANDBOX_SLOTS } from '../data/equipmentCatalog';
import type { SandboxScenario } from '../utils/sandboxScenario';
import { addFromBottle, advanceWorld, createWorld, doAction, pourBeaker, freeSpot, placeItem, removeFromWorld, rotateItem, setControl, syncWorld, wipeSpill, type SandboxWorld } from '../engines/sandboxSim';
import { rejectionMessage, trialNeed, validTrials } from '../utils/trialTable';
import { create } from 'zustand';
import type {
  AppSettings,
  DraftRecord,
  LabPluginDef,
  PerfStats,
  PpeItem,
  PpeState,
  SceneVisualState,
  SolveContext,
  StudentSession,
  SubjectId,
  TrialRecord
} from '../types/lab';
import { DEFAULT_SETTINGS } from '../config/appConfig';
import { BUILTIN_PLUGINS } from '../plugins/pluginRegistry';
import { getSolver } from '../engines/solverRegistry';
import { generateHiddenParams, hashString, mulberry32, sessionSeed } from '../utils/randomizer';
import { soundEngine } from '../audio/soundEngine';
import { setHapticsEnabled, vibrate } from '../utils/haptics';
import { clearActionLog, logAction } from '../utils/bugSnapshot';
import { loadLatestProcess, loadProcess, saveProcess, type KeyValueStore, type ProcessStepId } from '../utils/processSteps';
import { clearProfile, loadProfile, saveProfile, type StudentProfile, type TeacherProfile, type UserProfile } from '../utils/userProfile';
import { accountIdOf } from '../utils/accountKey';
import { loadSandboxTable, readSandboxRaw, saveSandboxTable } from '../utils/sandboxAutosave';
import { useAssignmentStore } from './useAssignmentStore';
import { saveDraft } from '../offline/db';
import { resolveQualityLevel } from '../core/deviceTier';

export type ModalId =
  | 'guide'
  | 'report'
  | 'scanner'
  | 'cms'
  | 'wizard'
  | 'assets'
  | 'teacher'
  | 'settings'
  | 'meniscus'
  | 'worksheet'
  | 'lessons'
  | 'session'
  | 'onboarding';

/** Góc nhìn chuẩn: toàn cảnh / chính diện / từ trên / bên cạnh / cận cảnh dụng cụ của một bước */
export type CameraViewKind = 'overview' | 'front' | 'top' | 'side' | 'step';

/** Trạng thái lưu nháp hiển thị cho học sinh */
export type SaveState = 'idle' | 'saving' | 'saved' | 'error';

/** Khóa nhận diện một lượt làm bài: tài khoản + bài + thời điểm bắt đầu lượt */
export function draftStatusKey(d: Pick<DraftRecord, 'accountId' | 'pluginId' | 'startedAt'>): string {
  return `${d.accountId ?? ''}::${d.pluginId}::${d.startedAt}`;
}

/** Nội dung nháp đã lưu thành công gần nhất (bỏ savedAt) — lần tự lưu không có gì mới thì không nháy "Đang lưu…" */
let lastSavedSignature = '';

export type PinTarget = 'teacher' | 'cms' | 'wizard' | 'assets' | 'khkt' | 'settings-pin';

export interface ConfirmRequest {
  title: string;
  message: string;
  confirmLabel: string;
  onConfirm: () => void;
}

export interface Toast {
  id: number;
  kind: 'info' | 'success' | 'warning' | 'danger';
  text: string;
  /** Nút hành động kèm thông báo (VD "Chuyển sang Nhẹ") */
  action?: { label: string; run: () => void };
}

export interface ActionResult {
  ok: boolean;
  message: string;
}

const SETTINGS_KEY = 'khtn-lab-settings';
const SESSION_KEY = 'khtn-lab-session';
const PIN_SESSION_MS = 30 * 60 * 1000;
/** Phiên mở khóa PIN giữ trong sessionStorage (chỉ tab hiện tại, đóng tab là mất) — để giáo viên tải lại / chuyển
 *  sang /giao-vien không phải nhập lại PIN. Chỉ lưu MỐC HẾT HẠN, không bao giờ lưu mã PIN. */
const PIN_SESSION_KEY = 'atomix_pin_until';
function loadPinUntil(): number {
  try {
    const v = Number(sessionStorage.getItem(PIN_SESSION_KEY));
    return Number.isFinite(v) && v > Date.now() && v <= Date.now() + PIN_SESSION_MS ? v : 0;
  } catch {
    return 0;
  }
}
function savePinUntil(v: number): void {
  try {
    if (v > 0) sessionStorage.setItem(PIN_SESSION_KEY, String(v));
    else sessionStorage.removeItem(PIN_SESSION_KEY);
  } catch {
    /* trình duyệt chặn bộ nhớ phiên — giữ phiên trong RAM như cũ */
  }
}

function loadSettings(): AppSettings {
  try {
    const raw = typeof localStorage !== 'undefined' ? localStorage.getItem(SETTINGS_KEY) : null;
    if (raw) {
      const stored = JSON.parse(raw) as Partial<AppSettings>;
      // Cài đặt cũ chưa có "Chất lượng 3D": đã bật "Đồ họa máy yếu" thì giữ mức Thấp, còn lại Tự động
      // Bản cũ có mức "Trung bình" → nay chỉ còn Tự động / Nhẹ / Chân thực: đổi thành Tự động
      const graphicsQuality = stored.graphicsQuality === 'medium' ? 'auto' : (stored.graphicsQuality ?? (stored.lowEndGraphics ? 'low' : 'auto'));
      return { ...DEFAULT_SETTINGS, ...stored, graphicsQuality };
    }
  } catch {
    /* localStorage bị chặn → dùng mặc định */
  }
  return { ...DEFAULT_SETTINGS };
}

function loadSession(): StudentSession | null {
  try {
    const raw = typeof localStorage !== 'undefined' ? localStorage.getItem(SESSION_KEY) : null;
    if (raw) return JSON.parse(raw) as StudentSession;
  } catch {
    /* bỏ qua */
  }
  return null;
}

const emptyPpe = (): PpeState => ({ goggles: false, gloves: false, labelCheck: false });

function defaultParams(p: LabPluginDef): Record<string, number> {
  const out: Record<string, number> = {};
  for (const d of p.params) out[d.key] = d.default;
  return out;
}

export interface LabState {
  plugins: LabPluginDef[];
  subject: SubjectId;
  plugin: LabPluginDef;
  session: StudentSession | null;
  /** Hồ sơ đăng nhập (atomix_user_profile): học sinh hoặc giáo viên */
  profile: UserProfile | null;
  /** Hộp Đăng nhập & chọn vai trò đang mở + tab đang chọn */
  lobbyOpen: boolean;
  lobbyTab: 'student' | 'teacher';
  seed: number;
  hidden: Record<string, number>;
  params: Record<string, number>;
  trials: TrialRecord[];
  completedSteps: string[];
  /** Quy trình 5 bước: bước học sinh đã bỏ qua / tự xác nhận xong (lưu theo tài khoản + bài + lượt làm) */
  processSkipped: ProcessStepId[];
  processMarked: ProcessStepId[];
  ppe: PpeState;
  activeIncidents: string[];
  incidentCount: number;
  visual: SceneVisualState;
  visualNonce: number;
  notes: string;
  studentValue: string;
  conclusion: string;
  preAnswers: number[];
  postAnswers: number[];
  preSubmitted: boolean;
  postSubmitted: boolean;
  startedAt: number;
  meniscusErrorMl: number | null;
  submitted: boolean;
  /** Lần đo vừa thực hiện, chờ học sinh bấm "Ghi vào bảng" */
  pendingTrial: TrialRecord | null;
  /** Số lần đã đo (kể cả lần chưa ghi) — dùng làm mầm nhiễu đo */
  measureSeq: number;
  /** Thời điểm (ms) hoạt cảnh đo kết thúc → lúc đó mới hiện số đo, cho khớp với đồng hồ trong cảnh */
  pendingReadyAt: number;
  pausedAt: number;

  settings: AppSettings;
  splitScreen: boolean;
  comparePluginId: string | null;
  khktMode: boolean;
  debugMode: boolean;
  pinUntil: number;
  pinTarget: PinTarget | null;
  perf: PerfStats | null;
  qualityLevel: number;
  /** Thời điểm (ms) lần lưu nháp thành công gần nhất (null = chưa lưu lần nào trong phiên) — chip "Đã lưu lúc …" */
  lastSavedAt: number | null;
  /** Trạng thái lưu nháp vào IndexedDB: chưa lưu / đang lưu / đã lưu / lỗi (bài vẫn ở trong bộ nhớ máy) */
  saveState: SaveState;
  /** Nháp mà saveState / lastSavedAt nói tới: "tàiKhoản::bài::lượt" (đổi bài, đổi tài khoản → không dùng trạng thái cũ) */
  saveKey: string;
  online: boolean;
  serverOnline: boolean;
  /** Trạng thái máy chủ cloud: đang đánh thức (gói miễn phí ngủ khi không dùng) / sẵn sàng / không kết nối được */
  serverStatus: 'unknown' | 'waking' | 'online' | 'offline';
  modal: ModalId | null;
  confirm: ConfirmRequest | null;
  toasts: Toast[];
  cameraResetNonce: number;
  /** Khóa góc nhìn 3D: không xoay/phóng/kéo camera (vẫn chạm, kéo dụng cụ được) */
  cameraLocked: boolean;
  /** Thu gọn bảng điều khiển bên phải để cảnh 3D rộng hơn */
  hudCollapsed: boolean;
  /** Tăng mỗi khi cần dựng lại cảnh 3D (đổi bài, làm lại, đổi phiên) */
  sceneNonce: number;
  tutorOpen: boolean;
  toolsOpen: boolean;
  /** Hoạt cảnh đang tạm dừng */
  simPaused: boolean;
  /** Tăng mỗi lần bấm Từng bước */
  simStepNonce: number;
  /** Trạng thái hiển thị của lần đo gần nhất (để phát lại) */
  lastMeasureVisual: SceneVisualState | null;
  cameraView: { kind: CameraViewKind; tag: string | null; nonce: number };
  /** Môn đang xem trong danh sách bài */
  pickerSubject: SubjectId;
  /** Chế độ Tự do thí nghiệm (tủ dụng cụ) — tách hẳn khỏi bài chính thức */
  sandboxOn: boolean;
  /** Học sinh đã tự chọn bài chưa — vừa đăng nhập/đăng xuất thì chưa (bàn trống, không mở sẵn bài của tài khoản trước) */
  lessonPicked: boolean;
  /** Dụng cụ đang đặt trên bàn tự do (theo thứ tự chỗ) */
  sandboxItems: string[];
  /** Trạng thái mô phỏng các dụng cụ trên bàn tự do (van, lửa, nhiệt độ…) — KHÔNG dùng cho bài nộp */
  sandboxWorld: SandboxWorld;
  /** Chỗ đang chọn để điều khiển */
  sandboxSel: number | null;
  /** Ngăn kéo Tủ dụng cụ dạng bottom sheet trên mobile */
  sandboxSheetOpen: boolean;
  /** Màn hình chọn chế độ (tự do / bài tập / giáo viên) — hiện khi mở ứng dụng */
  modeChooser: boolean;

  setPlugins(list: LabPluginDef[]): void;
  setSandbox(on: boolean): void;
  /** Lấy dụng cụ từ tủ ra bàn; at = điểm thả trên mặt bàn (kéo thả vào khung 3D) */
  addSandboxItem(id: string, at?: { x: number; z: number }): ActionResult;
  removeSandboxItem(index: number): void;
  replaceSandboxItem(index: number, id: string): void;
  clearSandbox(): void;
  /** Mở một kịch bản Thí nghiệm tự do đã lưu / được chia sẻ (đặt dụng cụ, vị trí, lắp ghép) */
  loadSandboxScenario(sc: SandboxScenario): ActionResult;
  /** Di chuyển dụng cụ tới (x, y, z) — tự khớp vị trí lắp ghép gần nhất; forceHost = lắp vào dụng cụ đó */
  sandboxPlace(slot: number, x: number, y: number, z: number, forceHost?: number): ActionResult;
  /** Đưa dụng cụ về chỗ trống gợi ý trên bàn (tháo khỏi vị trí lắp) */
  resetSandboxPos(slot: number): void;
  /** Xoay dụng cụ quanh trục Y trên bàn */
  sandboxRotate(slot: number, deltaRad: number): void;
  selectSandbox(i: number | null): void;
  setSandboxSheetOpen(on: boolean): void;
  setModeChooser(on: boolean): void;
  openLobby(tab?: 'student' | 'teacher'): void;
  closeLobby(): void;
  /** Lưu hồ sơ học sinh + đồng bộ phiên (tự điền Phiếu báo cáo A4) */
  loginStudent(p: StudentProfile): void;
  /** Gọi SAU khi mã PIN đã được kiểm tra đúng: lưu hồ sơ GV và mở thẳng Cổng giáo viên */
  loginTeacher(p: TeacherProfile): void;
  logout(): void;
  sandboxControl(slot: number, key: string, value: number): ActionResult;
  sandboxAction(slot: number, key: string): ActionResult;
  /** Rót hóa chất từ chai đang mở (bottleSlot) vào cốc (beakerSlot) */
  sandboxAddFrom(bottleSlot: number, beakerSlot: number): ActionResult;
  /** Rót từ cốc này sang cốc khác */
  sandboxPour(from: number, to: number): ActionResult;
  /** Tiến thời gian mô phỏng (giây thực); force = bỏ qua trạng thái Dừng (nút Từng bước) */
  sandboxAdvance(realDt: number, force?: boolean): void;
  setSandboxRunning(on: boolean): void;
  setSandboxSpeed(x: number): void;
  resetSandboxWorld(): void;
  wipeSandboxSpill(): void;
  /** Tab được hiện lại: tab khác đã ghi bàn mới hơn (và tab này không có thay đổi chờ ghi) thì nạp bản mới */
  syncSandboxBench(): void;
  setSubject(s: SubjectId): void;
  loadPlugin(id: string): void;
  setSession(s: StudentSession): void;
  setParam(key: string, value: number): void;
  togglePpe(item: PpeItem): void;
  triggerInteraction(tag: string): ActionResult;
  performCurrentStep(): ActionResult;
  takeMeasurement(): ActionResult;
  deleteTrial(index: number): void;
  /** Bật/tắt cờ "đo lỗi" của một lần đo */
  toggleTrialFlag(index: number): void;
  commitPending(): ActionResult;
  discardPending(): void;
  addManualTrial(values: Record<string, number>): void;
  /** Đo và ghi liên tiếp n lần (chế độ đo lặp tự động) */
  autoMeasure(n: number): ActionResult;
  resetLab(): void;
  jumpToStep(index: number): void;
  setNotes(t: string): void;
  setStudentValue(t: string): void;
  setConclusion(t: string): void;
  answerQuiz(phase: 'pre' | 'post', q: number, option: number): void;
  submitQuiz(phase: 'pre' | 'post'): void;
  setMeniscusError(e: number): void;
  /** Đã nộp: khóa bài và khép lượt làm này (mở lại bài sẽ là lượt mới) */
  markSubmitted(): void;
  /** Lượt này đã có bài nộp trên máy → đổi sang mã lượt mới, giữ nguyên số liệu và thời gian làm bài */
  renewAttempt(): void;
  restoreDraft(d: DraftRecord): boolean;
  resumeDraft(d: DraftRecord): void;
  simRun(): ActionResult;
  simPause(): void;
  simStep(): void;
  simReset(): void;
  setCameraView(kind: CameraViewKind, tag?: string | null): void;
  getDraft(): DraftRecord;
  /**
   * Lưu nháp NGAY (không chờ chu kì tự lưu 5 giây) nếu đang làm dở: chưa nộp và đã có số liệu hoặc bước đã làm.
   * Gọi trước mọi thao tác thay thế trạng thái bài (đổi bài, đổi phiên, đăng xuất, mở nháp khác) và khi ẩn/đóng tab.
   * Ảnh chụp trạng thái lấy đồng bộ ngay lúc gọi; ghi IndexedDB chạy nền. Trả về promise (không bao giờ bị từ chối).
   */
  flushDraft(): Promise<void>;
  simulateIncident(id: string): void;
  dismissIncident(id: string): void;

  updateSettings(patch: Partial<AppSettings>): void;
  setSplitScreen(on: boolean, compareId?: string | null): void;
  setKhktMode(on: boolean): void;
  setDebugMode(on: boolean): void;
  requestPin(target: PinTarget): void;
  pinVerified(): void;
  cancelPin(): void;
  isPinSessionValid(): boolean;
  setPerf(p: PerfStats): void;
  setQualityLevel(q: number): void;
  setOnline(on: boolean): void;
  setServerOnline(on: boolean): void;
  setServerStatus(s: LabState['serverStatus']): void;
  openModal(m: ModalId): void;
  openLessons(s: SubjectId): void;
  closeModal(): void;
  askConfirm(c: ConfirmRequest): void;
  closeConfirm(): void;
  toast(kind: Toast['kind'], text: string, action?: Toast['action']): void;
  dismissToast(id: number): void;
  resetCamera(): void;
  setCameraLocked(on: boolean): void;
  setHudCollapsed(on: boolean): void;
  setTutorOpen(on: boolean): void;
  setToolsOpen(on: boolean): void;
  /** Bỏ qua một bước của quy trình 5 bước */
  skipProcessStep(id: ProcessStepId): void;
  /** Học sinh xác nhận xong một bước (Bước 3 "Hoàn thành đo", Bước 4 "Tiếp tục sang Bước 5") */
  markProcessStep(id: ProcessStepId): void;
  /** Lỡ bỏ qua Pre-test (chưa đo lần nào) → mở lại để làm bổ sung */
  reopenPretest(): void;
  currentStepIndex(): number;
  solveContext(rngSeed?: number): SolveContext;
}

let toastId = 1;

/** Mã tài khoản của học sinh đang đăng nhập — khóa tách nháp / quy trình / kịch bản theo từng tài khoản */
export function currentAccountId(): string {
  return accountIdOf(useLabStore.getState().session);
}
const browserStore = (): KeyValueStore | null => (typeof localStorage === 'undefined' ? null : localStorage);

function computeSeed(session: StudentSession | null, pluginId: string): number {
  return sessionSeed(session?.studentCode ?? 'KHACH', session?.classCode ?? 'TUDO', pluginId);
}

function freshLabState(plugin: LabPluginDef, session: StudentSession | null) {
  const seed = computeSeed(session, plugin.id);
  const hidden = generateHiddenParams(plugin.hidden, seed);
  const params = defaultParams(plugin);
  const solver = getSolver(plugin.solverId);
  const ctx: SolveContext = { plugin, params, hidden, ppe: emptyPpe(), rng: mulberry32(seed) };
  let visual: SceneVisualState = {};
  try {
    visual = solver.preview(ctx);
  } catch {
    visual = {};
  }
  return {
    plugin,
    subject: plugin.subject,
    seed,
    hidden,
    params,
    trials: [] as TrialRecord[],
    completedSteps: [] as string[],
    processSkipped: [] as ProcessStepId[],
    processMarked: [] as ProcessStepId[],
    ppe: emptyPpe(),
    activeIncidents: [] as string[],
    incidentCount: 0,
    visual,
    visualNonce: 0,
    notes: '',
    studentValue: '',
    conclusion: '',
    preAnswers: plugin.preQuiz.map(() => -1),
    postAnswers: plugin.postQuiz.map(() => -1),
    preSubmitted: false,
    postSubmitted: false,
    startedAt: Date.now(),
    meniscusErrorMl: null as number | null,
    submitted: false,
    pendingTrial: null as TrialRecord | null,
    measureSeq: 0,
    pendingReadyAt: 0,
    pausedAt: 0,
    simPaused: false,
    lastMeasureVisual: null as SceneVisualState | null
  };
}

const initialSettings = loadSettings();
const storedProfile = loadProfile();
const initialSession: StudentSession | null =
  storedProfile?.role === 'student'
    ? { studentName: storedProfile.name, studentCode: storedProfile.studentCode, classCode: storedProfile.classCode, seed: hashString(`${storedProfile.classCode}|${storedProfile.studentCode}`) }
    : loadSession();
// Máy đã có phiên học sinh từ bản cũ → chuyển thành hồ sơ, không bắt nhập lại
const initialProfile: UserProfile | null =
  storedProfile ?? (initialSession ? { role: 'student', name: initialSession.studentName, classCode: initialSession.classCode, studentCode: initialSession.studentCode, autoCode: false, savedAt: Date.now() } : null);
// Bàn Thí nghiệm tự do đã tự lưu của đúng tài khoản đang đăng nhập
const initialBench = loadSandboxTable(accountIdOf(initialSession));
/** Bản lưu của bàn mà tab này đã đọc / ghi gần nhất; khác đi nghĩa là tab khác đã ghi */
let benchSeen = readSandboxRaw(accountIdOf(initialSession));
/** Em đã thao tác lên bàn từ lần ghi trước (khác với bàn tự đổi vì mô phỏng đang chạy) */
let benchTouched = false;
/** Đang đổi bàn do một nhịp mô phỏng, không phải do em */
let simTick = false;
soundEngine.setEnabled(initialSettings.soundEnabled);
setHapticsEnabled(initialSettings.hapticsEnabled);

export const useLabStore = create<LabState>((set, get) => ({
  plugins: BUILTIN_PLUGINS,
  session: initialSession,
  profile: initialProfile,
  lobbyOpen: !initialProfile,
  lobbyTab: 'student',
  ...withSavedProcess(freshLabState(BUILTIN_PLUGINS[0], initialSession), initialSession),

  settings: initialSettings,
  splitScreen: false,
  comparePluginId: null,
  khktMode: false,
  debugMode: typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('debug') === 'true',
  pinUntil: loadPinUntil(),
  pinTarget: null,
  perf: null,
  // Mức đồ họa ban đầu: Tự động → dò theo RAM / CPU / màn hình; chọn tay → đúng mức đó (Auto-FPS vẫn hạ khi giật)
  qualityLevel: resolveQualityLevel(initialSettings.graphicsQuality, initialSettings.lowEndGraphics),
  lastSavedAt: null,
  saveState: 'idle',
  saveKey: '',
  online: typeof navigator === 'undefined' ? true : navigator.onLine,
  serverOnline: false,
  serverStatus: 'unknown',
  modal: null,
  confirm: null,
  toasts: [],
  cameraResetNonce: 0,
  cameraLocked: false,
  hudCollapsed: false,
  sceneNonce: 0,
  tutorOpen: false,
  toolsOpen: false,
  simPaused: false,
  simStepNonce: 0,
  cameraView: { kind: 'overview', tag: null, nonce: 0 },
  pickerSubject: BUILTIN_PLUGINS[0].subject,
  sandboxOn: false,
  lessonPicked: false,
  sandboxItems: initialBench.items,
  sandboxWorld: initialBench.world,
  sandboxSel: null,
  sandboxSheetOpen: false,
  modeChooser: true,

  setSandbox(on) {
    logAction(on ? 'sandbox-on' : 'sandbox-off');
    // Bỏ lần đo đang chờ ghi để không lẫn sang chế độ khác; về góc nhìn chuẩn của cảnh mới
    set({ sandboxOn: on, sandboxSheetOpen: false, pendingTrial: null, simPaused: false, cameraView: { kind: 'overview', tag: null, nonce: get().cameraView.nonce } });
  },
  addSandboxItem(id, at) {
    const st = get();
    if (st.sandboxItems.length >= SANDBOX_SLOTS) return { ok: false, message: `Bàn đã đủ ${SANDBOX_SLOTS} dụng cụ — gỡ bớt hoặc bấm Đổi ở một chỗ.` };
    logAction('sandbox-add', id);
    const items = [...st.sandboxItems, id];
    let world = syncWorld(st.sandboxWorld, st.sandboxItems, items);
    let message = 'Đã đặt lên bàn.';
    if (at) {
      const r = placeItem(world, items, items.length - 1, at.x, 0, at.z);
      world = r.world;
      if (r.mounted) message = `Đã lắp ${r.mounted}.`;
    }
    set({ sandboxItems: items, sandboxWorld: world, sandboxSel: items.length - 1 });
    return { ok: true, message };
  },
  removeSandboxItem(index) {
    logAction('sandbox-remove', String(index));
    const st = get();
    set({ sandboxItems: st.sandboxItems.filter((_, i) => i !== index), sandboxWorld: removeFromWorld(st.sandboxWorld, index), sandboxSel: null });
  },
  replaceSandboxItem(index, id) {
    logAction('sandbox-replace', `${index}:${id}`);
    const st = get();
    const items = st.sandboxItems.map((x, i) => (i === index ? id : x));
    set({ sandboxItems: items, sandboxWorld: syncWorld(st.sandboxWorld, st.sandboxItems, items), sandboxSel: index });
  },
  clearSandbox() {
    logAction('sandbox-clear');
    set({ sandboxItems: [], sandboxWorld: createWorld([]), sandboxSel: null });
  },
  loadSandboxScenario(sc) {
    const items = sc.items.filter((id) => equipmentById(id)).slice(0, SANDBOX_SLOTS);
    if (!items.length || items.length !== sc.items.length) return { ok: false, message: 'Kịch bản có dụng cụ không có trong tủ — không mở được.' };
    let world = createWorld(items, sc.pos);
    // Lắp lại theo thứ tự từ dụng cụ chủ tới dụng cụ con (tối đa 3 tầng: nhiệt kế trong cốc trên kiềng)
    const depth = (k: number, n = 0): number => (n > 3 || (sc.links[k] ?? -1) < 0 ? n : depth(sc.links[k], n + 1));
    items
      .map((_, k) => k)
      .filter((k) => (sc.links[k] ?? -1) >= 0)
      .sort((a, b) => depth(a) - depth(b))
      .forEach((k) => {
        const p = world.pos[k];
        world = placeItem(world, items, k, p[0], p[1], p[2], sc.links[k]).world;
      });
    logAction('sandbox-scenario', sc.name);
    set({ sandboxItems: items, sandboxWorld: world, sandboxSel: null });
    if (!get().sandboxOn) get().setSandbox(true);
    return { ok: true, message: `Đã mở kịch bản "${sc.name}" (${items.length} dụng cụ).` };
  },
  sandboxPlace(slot, x, y, z, forceHost = -1) {
    const st = get();
    if (!st.sandboxItems[slot]) return { ok: false, message: 'Không có dụng cụ này.' };
    const wasLinked = st.sandboxWorld.links[slot] ?? -1;
    const r = placeItem(st.sandboxWorld, st.sandboxItems, slot, x, y, z, forceHost);
    set({ sandboxWorld: r.world, sandboxSel: slot });
    if (r.mounted && r.world.links[slot] !== wasLinked) {
      logAction('sandbox-mount', `${st.sandboxItems[slot]}>${st.sandboxItems[r.world.links[slot]]}`);
      return { ok: true, message: `Đã lắp ${r.mounted}.` };
    }
    if (!r.mounted && wasLinked >= 0) return { ok: true, message: 'Đã tháo ra, dụng cụ đứng tự do.' };
    return { ok: true, message: '' };
  },
  resetSandboxPos(slot) {
    const st = get();
    const others = st.sandboxWorld.pos.filter((_, i) => i !== slot);
    const [x, y, z] = freeSpot(others);
    get().sandboxPlace(slot, x, y, z);
    const w = get().sandboxWorld;
    if (w.links[slot] >= 0) set({ sandboxWorld: { ...w, links: w.links.map((l, i) => (i === slot ? -1 : l)) } });
  },
  sandboxRotate(slot, deltaRad) {
    const st = get();
    if (!st.sandboxItems[slot]) return;
    set({ sandboxWorld: rotateItem(st.sandboxWorld, slot, deltaRad) });
  },
  selectSandbox: (i) => set({ sandboxSel: i }),
  setSandboxSheetOpen: (on) => set({ sandboxSheetOpen: on }),
  setModeChooser: (on) => set({ modeChooser: on }),
  openLobby: (tab) => set({ lobbyOpen: true, lobbyTab: tab ?? (get().profile?.role === 'teacher' ? 'teacher' : 'student') }),
  closeLobby: () => {
    // Đóng sảnh mà không đăng nhập là thôi đổi tài khoản: lần ra sảnh sau điền lại tên đang dùng
    useAssignmentStore.setState({ switching: false });
    set({ lobbyOpen: false });
  },
  loginStudent(p) {
    useAssignmentStore.getState().confirmAccount(accountIdOf(p));
    saveProfile(p);
    saveRecent(addRecent(loadRecent(), p));
    const s = get().session;
    set({ profile: p, lobbyOpen: false });
    if (!s || s.studentName !== p.name || s.classCode !== p.classCode || s.studentCode !== p.studentCode) {
      get().setSession({ studentName: p.name, studentCode: p.studentCode, classCode: p.classCode, seed: hashString(`${p.classCode}|${p.studentCode}`) });
    }
    logAction('login-student', `${p.classCode}/${p.studentCode}`);
  },
  loginTeacher(p) {
    saveProfile(p);
    clearActionLog();
    logAction('login-teacher');
    // Giáo viên dùng chung máy với học sinh: lưu nháp của học sinh rồi bỏ phiên học sinh (cả bộ nhớ lẫn localStorage)
    void get().flushDraft();
    try {
      localStorage.removeItem(SESSION_KEY);
    } catch {
      /* bỏ qua */
    }
    set({ profile: p, session: null, ...freshLabState(get().plugin, null), lessonPicked: false, sceneNonce: get().sceneNonce + 1, lobbyOpen: false, modeChooser: false, pinTarget: 'teacher' });
    get().setSandbox(false);
    get().pinVerified();
  },
  logout() {
    clearProfile();
    try {
      localStorage.removeItem(SESSION_KEY);
    } catch {
      /* bỏ qua */
    }
    clearActionLog();
    logAction('logout');
    // Lưu nháp của tài khoản đang đăng xuất trước khi xóa trạng thái
    void get().flushDraft();
    savePinUntil(0);
    const m = get().modal;
    set({
      profile: null,
      session: null,
      lessonPicked: false,
      ...freshLabState(get().plugin, null),
      sceneNonce: get().sceneNonce + 1,
      pinUntil: 0,
      // Không để lại bàn Thí nghiệm tự do, chế độ KHKT, màn hình đôi hay trợ lý AI của người trước
      sandboxOn: false,
      sandboxItems: [],
      sandboxWorld: createWorld([]),
      sandboxSel: null,
      sandboxSheetOpen: false,
      khktMode: false,
      splitScreen: false,
      comparePluginId: null,
      tutorOpen: false,
      modal: m === 'teacher' || m === 'cms' || m === 'wizard' || m === 'assets' || m === 'session' ? null : m,
      lobbyOpen: true,
      lobbyTab: 'student'
    });
  },
  sandboxControl(slot, key, value) {
    const st = get();
    const r = setControl(st.sandboxWorld, st.sandboxItems, slot, key, value, st.ppe);
    if (r.ok) set({ sandboxWorld: r.world });
    return { ok: r.ok, message: r.message };
  },
  sandboxAction(slot, key) {
    const st = get();
    const r = doAction(st.sandboxWorld, st.sandboxItems, slot, key, st.ppe);
    if (r.ok) set({ sandboxWorld: r.world });
    return { ok: r.ok, message: r.message };
  },
  sandboxAddFrom(bottleSlot, beakerSlot) {
    const st = get();
    const r = addFromBottle(st.sandboxWorld, st.sandboxItems, bottleSlot, beakerSlot, st.ppe);
    if (r.ok) {
      logAction('sandbox-add-reagent', `${st.sandboxItems[bottleSlot]}>${beakerSlot}`);
      set({ sandboxWorld: r.world });
    }
    return { ok: r.ok, message: r.message };
  },
  sandboxPour(from, to) {
    const st = get();
    const r = pourBeaker(st.sandboxWorld, st.sandboxItems, from, to);
    if (r.ok) {
      logAction('sandbox-pour', `${from}>${to}`);
      set({ sandboxWorld: r.world });
    }
    return { ok: r.ok, message: r.message };
  },
  sandboxAdvance(realDt, force = false) {
    const st = get();
    if (!st.sandboxOn || !st.sandboxItems.length || (!force && (!st.sandboxWorld.running || st.simPaused))) return;
    simTick = !force;
    set({ sandboxWorld: advanceWorld(st.sandboxWorld, st.sandboxItems, realDt * st.sandboxWorld.speed) });
    simTick = false;
  },
  setSandboxRunning: (on) => set({ sandboxWorld: { ...get().sandboxWorld, running: on }, simPaused: false }),
  setSandboxSpeed: (x) => set({ sandboxWorld: { ...get().sandboxWorld, speed: x } }),
  resetSandboxWorld() {
    logAction('sandbox-reset');
    const w = get().sandboxWorld;
    // Đặt lại trạng thái vận hành, giữ nguyên vị trí và cách lắp ghép trên bàn
    set({ sandboxWorld: { ...createWorld(get().sandboxItems, w.pos), links: [...w.links] } });
  },
  wipeSandboxSpill: () => set({ sandboxWorld: wipeSpill(get().sandboxWorld) }),
  syncSandboxBench() {
    const account = accountIdOf(get().session);
    // Khách: bàn khách đã lưu có thể của người khác, không tự bày ra
    if (account === accountIdOf(null) || benchTouched) return;
    const raw = readSandboxRaw(account);
    if (raw === benchSeen) return;
    const table = loadSandboxTable(account);
    benchSeen = raw;
    swappingBench = true;
    set({ sandboxItems: table.items, sandboxWorld: table.world, sandboxSel: null, sandboxSheetOpen: false });
    swappingBench = false;
  },

  setPlugins(list) {
    const st = get();
    const updated = list.find((p) => p.id === st.plugin.id);
    // Danh mục nạp lại (validatePluginDef tạo object mới) nhưng nội dung bài đang mở KHÔNG đổi → giữ nguyên bài làm dở
    const changed = !!updated && updated !== st.plugin && stableJson(updated) !== stableJson(st.plugin);
    const compareGone = st.splitScreen && st.comparePluginId !== null && !list.some((p) => p.id === st.comparePluginId);
    set({
      plugins: list,
      ...(compareGone ? { comparePluginId: pickCompareId(list, st.plugin, null) } : {})
    });
    if (changed && updated) {
      // Bài vừa được sửa (CMS / Wizard / gói cập nhật) → lưu nháp bản cũ trước, rồi mở lại theo định nghĩa mới
      void get().flushDraft();
      const session = get().session;
      set({ ...withSavedProcess(freshLabState(updated, session), session), sceneNonce: get().sceneNonce + 1 });
    }
  },
  setSubject(s) {
    const first = get().plugins.find((p) => p.subject === s);
    set({ subject: s });
    if (first && get().plugin.subject !== s) get().loadPlugin(first.id);
  },
  loadPlugin(id) {
    const p = get().plugins.find((x) => x.id === id);
    if (!p) return;
    logAction('load-plugin', id);
    void get().flushDraft();
    const st = get();
    // Màn hình đôi: bài bên phải không được trùng bài vừa mở bên trái
    const compare = st.splitScreen && (st.comparePluginId === null || st.comparePluginId === p.id) ? pickCompareId(st.plugins, p, st.comparePluginId) : st.comparePluginId;
    set({ ...withSavedProcess(freshLabState(p, st.session), st.session), comparePluginId: compare, sandboxOn: false, lessonPicked: true, cameraResetNonce: st.cameraResetNonce + 1, sceneNonce: st.sceneNonce + 1 });
  },
  setSession(s) {
    try {
      localStorage.setItem(SESSION_KEY, JSON.stringify(s));
    } catch {
      /* bỏ qua */
    }
    clearActionLog();
    logAction('session', `${s.classCode}/${s.studentCode}`);
    // Nháp của tài khoản cũ được lưu (đúng accountId cũ) trước khi chuyển sang tài khoản mới
    void get().flushDraft();
    set({ session: s, ...withSavedProcess(freshLabState(get().plugin, s), s), lessonPicked: false, sceneNonce: get().sceneNonce + 1 });
  },
  setParam(key, value) {
    const st = get();
    // Bước hiện tại yêu cầu giữ nguyên đại lượng này
    if (st.plugin.steps[st.currentStepIndex()]?.lockParams?.includes(key)) return;
    const params = { ...st.params, [key]: value };
    const solver = getSolver(st.plugin.solverId);
    const ctx: SolveContext = { plugin: st.plugin, params, hidden: st.hidden, ppe: st.ppe, rng: mulberry32(st.seed) };
    let visual = st.visual;
    try {
      visual = solver.preview(ctx);
    } catch {
      /* biểu thức No-Code lỗi → giữ cảnh cũ */
    }
    // Bước chọn thông số chỉ hoàn thành khi bấm nút chính, để bảng không nhảy giữa lúc đang kéo
    set({ params, visual });
  },
  togglePpe(item) {
    const ppe = { ...get().ppe, [item]: !get().ppe[item] };
    soundEngine.play('click');
    vibrate('tap');
    logAction('ppe', `${item}=${ppe[item]}`);
    // Đã đủ bảo hộ → gỡ cảnh báo thiếu bảo hộ
    const enough = get().plugin.ppeRequired.every((k) => ppe[k]);
    // Lỡ bỏ qua PPE Gate nhưng quay lại đeo đủ TRƯỚC khi đo lần nào → không tính là bỏ qua
    if (enough && get().trials.length === 0 && get().processSkipped.includes('ppe')) {
      set({ processSkipped: get().processSkipped.filter((x) => x !== 'ppe') });
      persistProcess(get());
    }
    set({ ppe, activeIncidents: enough ? get().activeIncidents.filter((x) => x !== 'ppe-missing') : get().activeIncidents });
  },
  skipProcessStep(id) {
    const st = get();
    // Bài không yêu cầu bảo hộ: Bước 2 luôn tự hoàn thành, không có gì để bỏ qua
    if (id === 'ppe' && st.plugin.ppeRequired.length === 0) return;
    logAction('process-skip', id);
    if (!st.processSkipped.includes(id)) set({ processSkipped: [...st.processSkipped, id] });
    persistProcess(get());
  },
  markProcessStep(id) {
    const st = get();
    logAction('process-done', id);
    set({ processMarked: st.processMarked.includes(id) ? st.processMarked : [...st.processMarked, id], processSkipped: st.processSkipped.filter((x) => x !== id) });
    persistProcess(get());
  },
  reopenPretest() {
    const st = get();
    if (st.trials.length > 0) return;
    logAction('process-reopen', 'pretest');
    set({ preSubmitted: false, preAnswers: st.plugin.preQuiz.map(() => -1), processSkipped: st.processSkipped.filter((x) => x !== 'pretest') });
    persistProcess(get());
  },
  currentStepIndex() {
    const { plugin, completedSteps } = get();
    const i = plugin.steps.findIndex((s) => !completedSteps.includes(s.id));
    return i === -1 ? plugin.steps.length : i;
  },
  solveContext(rngSeed) {
    const st = get();
    return { plugin: st.plugin, params: st.params, hidden: st.hidden, ppe: st.ppe, rng: mulberry32(rngSeed ?? st.seed) };
  },
  triggerInteraction(tag) {
    const st = get();
    if (st.sandboxOn) return { ok: false, message: 'Đang ở chế độ Tự do thí nghiệm — bấm "Quay lại bài" để đo và ghi số liệu chính thức.' };
    const idx = st.currentStepIndex();
    const step = st.plugin.steps[idx];
    logAction('interact', tag);
    if (tag === 'reset') {
      st.simReset();
      return { ok: true, message: 'Đã RESET đồng hồ về 0.' };
    }
    // Chạm một cấu trúc của mô hình tế bào → chọn cấu trúc đó để xem chức năng
    if (tag.startsWith('part-') && typeof st.plugin.sceneOptions.partOrder === 'string') {
      const i = st.plugin.sceneOptions.partOrder.split(',').indexOf(tag.slice(5));
      const def = st.plugin.params.find((x) => x.key === 'part');
      if (i >= 0 && def) {
        st.setParam('part', i);
        return { ok: true, message: def.options?.find((o) => o.value === i)?.label ?? 'Đã chọn cấu trúc.' };
      }
    }
    // Cho phép đo lại sau khi đã qua bước đo
    const measureStep = st.plugin.steps.find((s) => s.action === 'measure');
    if (measureStep && measureStep.trigger === tag && st.completedSteps.includes(measureStep.id)) {
      return st.takeMeasurement();
    }
    if (!step) return { ok: false, message: 'Đã hoàn thành mọi bước. Hãy nộp phiếu báo cáo.' };
    if (step.trigger && step.trigger !== tag) {
      return { ok: false, message: `Chưa tới dụng cụ này. Hãy làm: ${step.title}.` };
    }
    return st.performCurrentStep();
  },
  performCurrentStep() {
    if (get().sandboxOn) return { ok: false, message: 'Đang ở chế độ Tự do thí nghiệm — bấm "Quay lại bài" để đo và ghi số liệu chính thức.' };
    const st = get();
    const idx = st.currentStepIndex();
    const step = st.plugin.steps[idx];
    if (!step) return { ok: false, message: 'Đã hoàn thành mọi bước.' };
    if (step.requiresPpe) {
      const missing = st.plugin.ppeRequired.filter((k) => !st.ppe[k]);
      if (missing.length) {
        soundEngine.play('alarm');
        vibrate('danger');
        const inc = st.activeIncidents.includes('ppe-missing') ? st.activeIncidents : [...st.activeIncidents, 'ppe-missing'];
        set({ activeIncidents: inc, incidentCount: st.incidentCount + 1 });
        logAction('incident', 'ppe-missing');
        return { ok: false, message: 'Chưa đủ bảo hộ! Bật ở thanh phía trên.' };
      }
    }
    if (step.action === 'measure') return st.takeMeasurement();
    if (step.action === 'record') {
      const validCount = validTrials(st.plugin, st.trials).length;
      if (validCount < st.plugin.minTrials) {
        return { ok: false, message: `Cần đo thêm ${st.plugin.minTrials - validCount} lần.` };
      }
      const { varyMessage } = trialNeed(st.plugin, st.trials);
      if (varyMessage) return { ok: false, message: varyMessage };
    }
    soundEngine.play(step.action === 'snap' ? 'snap' : 'click');
    vibrate(step.action === 'snap' ? 'snap' : 'tap');
    logAction('step', step.id);
    set({ completedSteps: [...st.completedSteps, step.id] });
    return { ok: true, message: `Xong: ${step.title}` };
  },
  takeMeasurement() {
    if (get().sandboxOn) return { ok: false, message: 'Đang ở chế độ Tự do thí nghiệm — bấm "Quay lại bài" để đo và ghi số liệu chính thức.' };
    const st = get();
    const measureIdx = st.plugin.steps.findIndex((s) => s.action === 'measure');
    const cur = st.currentStepIndex();
    if (measureIdx >= 0 && cur < measureIdx) {
      return { ok: false, message: `Trước khi đo, hãy làm: ${st.plugin.steps[cur].title}.` };
    }
    const solver = getSolver(st.plugin.solverId);
    const rngSeed = (st.seed ^ Math.imul(st.measureSeq + 1, 2654435761) ^ hashString(JSON.stringify(st.params))) >>> 0;
    const ctx = st.solveContext(rngSeed);
    const incidents = solver.incidents(ctx);
    const newOnes = incidents.filter((i) => !st.activeIncidents.includes(i));
    const defs = st.plugin.incidents;
    const danger = incidents.some((i) => defs.find((d) => d.id === i)?.severity === 'danger');
    // Mức 'info' (hiện tượng bài yêu cầu quan sát): chỉ hiện thông báo, không báo động, không tính vào điểm an toàn
    const alarms = newOnes.filter((i) => defs.find((d) => d.id === i)?.severity !== 'info');
    if (newOnes.length) {
      if (alarms.length) {
        soundEngine.play('alarm');
        vibrate(danger ? 'danger' : 'warning');
        logAction('incident', alarms.join(','));
      }
      set({ activeIncidents: [...st.activeIncidents, ...newOnes], incidentCount: st.incidentCount + alarms.length });
    }
    if (danger) {
      set({ visual: { ...st.visual, danger: true }, visualNonce: st.visualNonce + 1 });
      return { ok: false, message: 'Đặt chưa đúng nên chưa đo được. Chỉnh lại thông số.' };
    }
    const measureStep = st.plugin.steps.find((s) => s.action === 'measure');
    if (measureStep?.requiresPpe && st.plugin.ppeRequired.some((k) => !st.ppe[k])) {
      soundEngine.play('alarm');
      set({ activeIncidents: [...new Set([...get().activeIncidents, 'ppe-missing'])], incidentCount: get().incidentCount + 1 });
      return { ok: false, message: 'Chưa đủ bảo hộ! Bật ở thanh phía trên.' };
    }
    let result;
    try {
      result = solver.measure(ctx);
    } catch (e) {
      return { ok: false, message: `Lỗi công thức bài học: ${e instanceof Error ? e.message : String(e)}` };
    }
    const trial: TrialRecord = { index: st.trials.length + 1, params: { ...st.params }, values: result.values, at: Date.now() };
    const completed =
      measureStep && !get().completedSteps.includes(measureStep.id) ? [...get().completedSteps, measureStep.id] : get().completedSteps;
    soundEngine.play(st.plugin.subject === 'chemistry' ? 'bubble' : 'tick');
    vibrate('tap');
    logAction('measure', JSON.stringify(result.values));
    const animMs = typeof result.visual.animMs === 'number' ? result.visual.animMs : 0;
    set({ pendingReadyAt: Date.now() + animMs * 1.15, pendingTrial: trial, measureSeq: st.measureSeq + 1, visual: result.visual, visualNonce: st.visualNonce + 1, completedSteps: completed, simPaused: false, lastMeasureVisual: result.visual });
    const describe = Object.entries(result.values)
      .map(([k, v]) => {
        const m = st.plugin.measurements.find((x) => x.key === k);
        return `${m?.label ?? k}: ${m?.valueLabels?.[String(v)] ?? `${String(v).replace('.', ',')}${m?.unit ? ` ${m.unit}` : ''}`}`;
      })
      .join('; ');
    if (animMs > 0) return { ok: true, message: 'Đang đo… nhìn dụng cụ và đồng hồ nhé!' };
    return { ok: true, message: Object.keys(result.values).length > 2 ? 'Đo xong rồi! Bấm "Ghi vào bảng".' : `${describe}. Bấm "Ghi vào bảng".` };
  },
  commitPending() {
    if (get().sandboxOn) return { ok: false, message: 'Đang ở chế độ Tự do thí nghiệm — bấm "Quay lại bài" để đo và ghi số liệu chính thức.' };
    const st = get();
    if (!st.pendingTrial) return { ok: false, message: 'Chưa có lần đo nào để ghi.' };
    const rejected = rejectionMessage(st.plugin, st.pendingTrial, st.solveContext());
    if (rejected) return { ok: false, message: rejected };
    const fixed = st.plugin.validity?.fixedParams ?? [];
    const changed = fixed.some((k) => st.pendingTrial !== null && st.pendingTrial.params[k] !== st.params[k]);
    const trial = { ...st.pendingTrial, index: st.trials.length + 1, ...(changed ? { paramChanged: true } : {}) };
    logAction('commit-trial', String(trial.index));
    set({ trials: [...st.trials, trial], pendingTrial: null });
    return { ok: true, message: `Đã ghi lần ${trial.index} vào bảng.` };
  },
  discardPending: () => set({ pendingTrial: null }),
  addManualTrial(values) {
    if (get().sandboxOn) return;
    const st = get();
    const trial: TrialRecord = { index: st.trials.length + 1, params: { ...st.params }, values, at: Date.now(), manual: true };
    logAction('manual-trial', JSON.stringify(values));
    set({ trials: [...st.trials, trial] });
    st.toast('success', `Đã thêm hàng ${trial.index} (nhập tay).`);
  },
  autoMeasure(n) {
    if (get().settings.requireManualMeasure) return { ok: false, message: 'Giáo viên yêu cầu tự đo từng lần — hãy bấm Đo cho mỗi lần.' };
    let done = 0;
    for (let i = 0; i < n; i++) {
      const r = get().takeMeasurement();
      if (!r.ok) return done ? { ok: true, message: `Đã đo và ghi ${done} lần. ${r.message}` } : r;
      const c = get().commitPending();
      if (!c.ok) {
        get().discardPending();
        return done ? { ok: true, message: `Đã đo và ghi ${done} lần. ${c.message}` } : c;
      }
      done++;
    }
    return { ok: true, message: `Đã đo và ghi ${done} lần.` };
  },
  toggleTrialFlag(index) {
    logAction('flag-trial', String(index));
    set({ trials: get().trials.map((t) => (t.index === index ? { ...t, flagged: !t.flagged } : t)) });
  },
  deleteTrial(index) {
    const trials = get()
      .trials.filter((t) => t.index !== index)
      .map((t, i) => ({ ...t, index: i + 1 }));
    logAction('delete-trial', String(index));
    set({ trials });
  },
  resetLab() {
    logAction('reset', get().plugin.id);
    set({ ...freshLabState(get().plugin, get().session), cameraResetNonce: get().cameraResetNonce + 1, sceneNonce: get().sceneNonce + 1 });
    // Làm lại bài = lượt mới: xóa trạng thái bỏ qua / hoàn thành của lượt cũ
    persistProcess(get());
  },
  jumpToStep(index) {
    const steps = get().plugin.steps.slice(0, Math.max(0, index)).map((s) => s.id);
    logAction('debug-jump', String(index));
    set({ completedSteps: steps });
  },
  setNotes: (t) => set({ notes: t }),
  setStudentValue: (t) => set({ studentValue: t }),
  setConclusion: (t) => set({ conclusion: t }),
  answerQuiz(phase, q, option) {
    if (phase === 'pre') {
      const a = [...get().preAnswers];
      a[q] = option;
      set({ preAnswers: a });
    } else {
      const a = [...get().postAnswers];
      a[q] = option;
      set({ postAnswers: a });
    }
  },
  submitQuiz(phase) {
    const st = get();
    const answers = phase === 'pre' ? st.preAnswers : st.postAnswers;
    const skip = answers.every((a) => a < 0);
    logAction(skip ? 'quiz-skip' : 'quiz', phase);
    set(phase === 'pre' ? { preSubmitted: true } : { postSubmitted: true });
    if (phase === 'pre' && skip && !st.processSkipped.includes('pretest')) {
      set({ processSkipped: [...st.processSkipped, 'pretest'] });
      persistProcess(get());
    }
  },
  setMeniscusError: (e) => set({ meniscusErrorMl: e }),
  markSubmitted() {
    const st = get();
    set({ submitted: true });
    // startedAt là mã của lượt làm (nằm trong uid bài nộp): xóa trạng thái đã lưu để lần mở sau không dùng lại mã cũ
    saveProcess(browserStore(), accountIdOf(st.session), st.plugin.id, { startedAt: st.startedAt, skipped: [], marked: [] });
  },
  renewAttempt() {
    set({ startedAt: get().startedAt + 1 });
    persistProcess(get());
  },
  restoreDraft(d) {
    const st = get();
    // Bài đã đổi thông số (khác phiên bản) → nháp cũ không còn dùng được
    if (d.pluginId !== st.plugin.id || (d.pluginVersion ?? 1) !== st.plugin.version) return false;
    // Nháp của tài khoản khác (dùng chung máy) → không bao giờ mở ra
    if (d.accountId !== undefined && d.accountId !== accountIdOf(st.session)) return false;
    const params = { ...defaultParams(st.plugin), ...d.params };
    const proc = loadProcess(browserStore(), accountIdOf(st.session), st.plugin.id, d.startedAt);
    const solver = getSolver(st.plugin.solverId);
    let visual = st.visual;
    try {
      visual = solver.preview({ ...st.solveContext(), params });
    } catch {
      /* giữ nguyên */
    }
    set({
      params,
      trials: d.trials,
      completedSteps: d.completedSteps,
      ppe: d.ppe,
      notes: d.notes,
      studentValue: d.studentValue,
      conclusion: d.conclusion,
      preAnswers: d.preAnswers,
      postAnswers: d.postAnswers,
      preSubmitted: d.preAnswers.every((x) => x >= 0) || proc.skipped.includes('pretest'),
      processSkipped: proc.skipped,
      processMarked: proc.marked,
      startedAt: d.startedAt,
      // Bộ đếm lần đo quyết định nhiễu ngẫu nhiên: khôi phục để lần đo tiếp theo không lặp lại số đã có
      measureSeq: Math.max(d.trials.length, d.measureSeq ?? 0),
      visual
    });
    return true;
  },
  resumeDraft(d) {
    const p = get().plugins.find((x) => x.id === d.pluginId);
    if (!p) return;
    if (get().plugin.id !== p.id || !get().lessonPicked) get().loadPlugin(p.id);
    const ok = get().restoreDraft(d);
    get().toast(ok ? 'success' : 'warning', ok ? `Đã mở lại bài "${p.shortTitle}".` : 'Bản nháp thuộc phiên bản bài cũ nên không khôi phục được.');
  },
  simRun() {
    const st = get();
    if (st.simPaused) {
      set({ simPaused: false, pendingReadyAt: st.pendingReadyAt + (st.pausedAt ? Date.now() - st.pausedAt : 0), pausedAt: 0 });
      return { ok: true, message: 'Chạy tiếp.' };
    }
    if (!st.lastMeasureVisual) return { ok: false, message: 'Chưa đo lần nào. Hãy làm theo bước trên bảng bên phải trước.' };
    set({ visual: st.lastMeasureVisual, visualNonce: st.visualNonce + 1 });
    return { ok: true, message: 'Phát lại lần đo gần nhất.' };
  },
  simPause: () => set({ simPaused: true, pausedAt: get().pausedAt || Date.now() }),
  simStep: () => set({ simPaused: true, pausedAt: get().pausedAt || Date.now(), simStepNonce: get().simStepNonce + 1 }),
  simReset() {
    const st = get();
    let visual = st.visual;
    try {
      visual = getSolver(st.plugin.solverId).preview(st.solveContext());
    } catch {
      /* bài No-Code lỗi công thức → giữ nguyên cảnh */
    }
    soundEngine.play('click');
    set({ visual, visualNonce: st.visualNonce + 1, simPaused: false });
  },
  setCameraView: (kind, tag = null) => set({ cameraView: { kind, tag, nonce: get().cameraView.nonce + 1 } }),
  getDraft() {
    const st = get();
    return {
      accountId: accountIdOf(st.session),
      pluginId: st.plugin.id,
      pluginVersion: st.plugin.version,
      params: st.params,
      trials: st.trials,
      completedSteps: st.completedSteps,
      ppe: st.ppe,
      notes: st.notes,
      studentValue: st.studentValue,
      conclusion: st.conclusion,
      preAnswers: st.preAnswers,
      postAnswers: st.postAnswers,
      startedAt: st.startedAt,
      measureSeq: st.measureSeq,
      savedAt: Date.now()
    };
  },
  flushDraft() {
    const st = get();
    if (st.submitted || (st.trials.length === 0 && st.completedSteps.length === 0)) return Promise.resolve();
    // Ảnh chụp lấy NGAY (đồng bộ) để thao tác thay trạng thái ngay sau đó không làm mất dữ liệu
    const draft = st.getDraft();
    const key = draftStatusKey(draft);
    const signature = `${key}|${JSON.stringify({ ...draft, savedAt: 0 })}`;
    // Có nội dung mới (hoặc lần trước lỗi) → hiện "Đang lưu…"; tự lưu lặp lại nội dung cũ thì lưu lặng lẽ
    if (signature !== lastSavedSignature || st.saveState === 'error' || st.saveKey !== key) set({ saveState: 'saving', saveKey: key });
    return saveDraft(draft).then(
      () => {
        lastSavedSignature = signature;
        if (get().saveKey === key) set({ saveState: 'saved', lastSavedAt: Date.now() });
      },
      () => {
        lastSavedSignature = '';
        if (get().saveKey === key) set({ saveState: 'error' });
      }
    );
  },
  simulateIncident(id) {
    const st = get();
    soundEngine.play('alarm');
    vibrate('danger');
    logAction('simulate-incident', id);
    set({ activeIncidents: [...new Set([...st.activeIncidents, id])], visual: { ...st.visual, danger: true }, visualNonce: st.visualNonce + 1 });
  },
  dismissIncident(id) {
    set({ activeIncidents: get().activeIncidents.filter((x) => x !== id), visual: { ...get().visual, danger: false } });
  },

  updateSettings(patch) {
    const merged = { ...get().settings, ...patch };
    // "Chất lượng 3D" và cờ cũ "Đồ họa máy yếu" luôn khớp nhau
    const settings: AppSettings =
      patch.graphicsQuality !== undefined
        ? { ...merged, lowEndGraphics: patch.graphicsQuality === 'low' }
        : patch.lowEndGraphics !== undefined
          ? { ...merged, graphicsQuality: patch.lowEndGraphics ? 'low' : 'auto' }
          : merged;
    try {
      localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
    } catch {
      /* bỏ qua */
    }
    soundEngine.setEnabled(settings.soundEnabled);
    setHapticsEnabled(settings.hapticsEnabled);
    const graphicsChanged = patch.graphicsQuality !== undefined || patch.lowEndGraphics !== undefined;
    const q = graphicsChanged ? resolveQualityLevel(settings.graphicsQuality, settings.lowEndGraphics) : get().qualityLevel;
    set({ settings, qualityLevel: q });
  },
  setSplitScreen(on, compareId) {
    const other = compareId ?? get().plugins.find((p) => p.id !== get().plugin.id && p.subject === get().plugin.subject)?.id ?? null;
    set({ splitScreen: on, comparePluginId: on ? other : null });
  },
  setKhktMode: (on) => set({ khktMode: on }),
  setDebugMode: (on) => set({ debugMode: on }),
  requestPin(target) {
    if (target !== 'settings-pin' && get().isPinSessionValid()) {
      set({ pinTarget: target });
      get().pinVerified();
      return;
    }
    set({ pinTarget: target });
  },
  pinVerified() {
    const t = get().pinTarget;
    const until = Date.now() + PIN_SESSION_MS;
    savePinUntil(until);
    set({ pinUntil: until, pinTarget: null });
    logAction('pin-ok', String(t));
    if (t === 'khkt') set({ khktMode: true });
    else if (t === 'teacher') set({ modal: 'teacher' });
    else if (t === 'cms') set({ modal: 'cms' });
    else if (t === 'wizard') set({ modal: 'wizard' });
    else if (t === 'assets') set({ modal: 'assets' });
  },
  cancelPin: () => set({ pinTarget: null }),
  isPinSessionValid: () => Date.now() < get().pinUntil,
  // Engine báo mỗi giây; chỉ khung KHKT / Debug đọc → không mở khung nào thì không ghi, để giao diện không vẽ lại vô ích
  setPerf(p) {
    if (get().khktMode || get().debugMode) set({ perf: p });
  },
  setQualityLevel: (q) => set({ qualityLevel: Math.max(0, Math.min(2, q)) }),
  setOnline: (on) => set({ online: on }),
  setServerOnline: (on) =>
    set({ serverOnline: on, serverStatus: on ? 'online' : get().serverStatus === 'waking' ? 'waking' : 'offline' }),
  setServerStatus: (s) => set({ serverStatus: s, serverOnline: s === 'online' }),
  openModal: (m) => set({ modal: m }),
  openLessons: (s) => set({ modal: 'lessons', pickerSubject: s }),
  closeModal: () => set({ modal: null }),
  askConfirm: (c) => set({ confirm: c }),
  closeConfirm: () => set({ confirm: null }),
  toast(kind, text, action) {
    const id = toastId++;
    set({ toasts: [...get().toasts.slice(-1), { id, kind, text, action }] });
    // Điện thoại: tự ẩn nhanh hơn để không đè bảng điều khiển; thông báo có nút giữ lâu hơn để kịp bấm
    const narrow = typeof window !== 'undefined' && window.innerWidth < 640;
    setTimeout(() => get().dismissToast(id), action ? 10000 : narrow ? 3000 : 4500);
  },
  dismissToast: (id) => set({ toasts: get().toasts.filter((t) => t.id !== id) }),
  // Về góc nhìn ban đầu: nhãn góc nhìn cũng trở về "Toàn cảnh"
  setCameraLocked: (on) => set({ cameraLocked: on }),
  setHudCollapsed: (on) => set({ hudCollapsed: on }),
  resetCamera: () => set({ cameraResetNonce: get().cameraResetNonce + 1, cameraView: { kind: 'overview', tag: null, nonce: get().cameraView.nonce } }),
  setTutorOpen: (on) => set({ tutorOpen: on }),
  setToolsOpen: (on) => set({ toolsOpen: on })
}));

/** Đang làm dở bài (dùng cho hộp xác nhận trước khi chuyển bài/Reset) */
export function hasUnsavedWork(): boolean {
  const s = useLabStore.getState();
  return !s.submitted && (s.trials.length > 0 || s.completedSteps.length > 0);
}

/** Mở bài / đổi phiên: nối tiếp lượt làm gần nhất của tài khoản ở bài này (giữ các bước đã bỏ qua / hoàn thành) */
function withSavedProcess<T extends ReturnType<typeof freshLabState>>(fresh: T, session: StudentSession | null): T {
  const rec = loadLatestProcess(browserStore(), accountIdOf(session), fresh.plugin.id);
  if (!rec || (!rec.skipped.length && !rec.marked.length)) return fresh;
  return { ...fresh, startedAt: rec.startedAt, processSkipped: rec.skipped, processMarked: rec.marked, preSubmitted: rec.skipped.includes('pretest') };
}

/** Ghi trạng thái quy trình 5 bước của lượt làm hiện tại vào localStorage (theo tài khoản + bài) */
function persistProcess(st: { session: StudentSession | null; plugin: LabPluginDef; startedAt: number; submitted: boolean; processSkipped: ProcessStepId[]; processMarked: ProcessStepId[] }): void {
  // Lượt đã nộp là lượt đã khép: không ghi lại, nếu không lần mở bài sau sẽ nối vào lượt cũ
  if (st.submitted) return;
  saveProcess(browserStore(), accountIdOf(st.session), st.plugin.id, { startedAt: st.startedAt, skipped: st.processSkipped, marked: st.processMarked });
}

/** Chuỗi JSON với khóa sắp xếp ổn định — so sánh nội dung hai định nghĩa bài không phụ thuộc thứ tự khóa */
function stableJson(v: unknown): string {
  return JSON.stringify(v, (_k, val: unknown) =>
    val && typeof val === 'object' && !Array.isArray(val)
      ? Object.fromEntries(Object.entries(val as Record<string, unknown>).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)))
      : val
  );
}

/** Chọn bài cho nửa phải màn hình đôi: giữ bài đang chọn nếu khác bài chính, không thì bài khác cùng môn, cuối cùng là bài khác bất kì */
function pickCompareId(plugins: LabPluginDef[], current: LabPluginDef, preferred: string | null): string | null {
  if (preferred && preferred !== current.id && plugins.some((p) => p.id === preferred)) return preferred;
  return plugins.find((p) => p.id !== current.id && p.subject === current.subject)?.id ?? plugins.find((p) => p.id !== current.id)?.id ?? null;
}

/* ------------------ Tự lưu bàn Thí nghiệm tự do theo tài khoản ------------------ */
/** Đang chạy mô phỏng thì bàn đổi từng khung hình → chỉ ghi sau mỗi khoảng này */
const BENCH_SAVE_DELAY_MS = 800;
let benchTimer: ReturnType<typeof setTimeout> | null = null;

function saveBench(s: LabState): void {
  if (benchTimer) clearTimeout(benchTimer);
  benchTimer = null;
  const account = accountIdOf(s.session);
  const touched = benchTouched;
  benchTouched = false;
  // Chỉ là mô phỏng đang chạy (em không làm gì) thì không đè lên bản tab khác vừa ghi
  if (!touched && readSandboxRaw(account) !== benchSeen) return;
  saveSandboxTable(account, { items: s.sandboxItems, world: s.sandboxWorld });
  benchSeen = readSandboxRaw(account);
}

/** Đang tự bày bàn của người vừa vào: không tính là người dùng đổi bàn */
let swappingBench = false;
/** Người chưa đăng nhập đã đụng vào bàn trong lần mở trang này (mở link chia sẻ, bày dụng cụ) */
let guestUsedBench = false;

useLabStore.subscribe((s, prev) => {
  if (swappingBench) return;
  const account = accountIdOf(s.session);
  const before = accountIdOf(prev.session);
  if (account !== before) {
    // Đổi người dùng (đăng nhập, đăng xuất, giáo viên vào): cất bàn đúng tài khoản cũ rồi bày bàn của người mới
    // Chỉ cất khi còn thay đổi chưa ghi: tab cũ đang giữ bàn lỗi thời không được đè / xóa bản tab khác đã lưu
    if (benchTimer) saveBench(prev);
    // Đăng xuất / giáo viên vào: bàn trống. Bàn khách đã lưu có thể của người dùng máy trước, không bày ra (vẫn giữ trong máy)
    let table = account === accountIdOf(null) ? { items: [], world: createWorld([]) } : loadSandboxTable(account);
    let notice = '';
    // Đang xem bàn khi chưa đăng nhập rồi đăng nhập: bàn đi theo em, trừ khi em đã có bàn riêng
    if (before === accountIdOf(null) && guestUsedBench && prev.sandboxItems.length) {
      if (table.items.length) notice = 'Đây là bàn đã lưu của em. Bàn em xem lúc chưa đăng nhập được cất riêng, mở lại link là xem được.';
      else {
        table = { items: prev.sandboxItems, world: prev.sandboxWorld };
        saveSandboxTable(account, table);
        saveSandboxTable(before, { items: [], world: createWorld([]) });
      }
    }
    guestUsedBench = false;
    benchTouched = false;
    benchSeen = readSandboxRaw(account);
    swappingBench = true;
    useLabStore.setState({ sandboxItems: table.items, sandboxWorld: table.world, sandboxSel: null, sandboxSheetOpen: false });
    swappingBench = false;
    if (notice) useLabStore.getState().toast('info', notice);
    return;
  }
  if (s.sandboxItems === prev.sandboxItems && s.sandboxWorld === prev.sandboxWorld) return;
  if (account === accountIdOf(null)) guestUsedBench = true;
  if (!simTick) benchTouched = true;
  if (!benchTimer) benchTimer = setTimeout(() => saveBench(useLabStore.getState()), BENCH_SAVE_DELAY_MS);
});

// Đóng tab / chuyển ứng dụng trước lượt ghi → ghi ngay
if (typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
  const flush = (): void => {
    if (benchTimer) saveBench(useLabStore.getState());
  };
  const onShown = (): void => {
    if (document.visibilityState !== 'hidden') useLabStore.getState().syncSandboxBench();
  };
  window.addEventListener('pagehide', flush);
  window.addEventListener('visibilitychange', flush);
  window.addEventListener('visibilitychange', onShown);
  window.addEventListener('focus', onShown);
}
