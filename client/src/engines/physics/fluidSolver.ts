/**
 * engines/physics/fluidSolver.ts — Bài mở rộng Vật lí 10 KNTT, Bài 19: LỰC CẢN VÀ LỰC NÂNG (bộ giải "fluid-drag-lift").
 *
 * Ý nghĩa vật lí (theo SGK):
 *  - Mọi vật chuyển động trong chất lưu (chất lỏng, chất khí) chịu LỰC CẢN ngược chiều chuyển động; lực cản phụ thuộc
 *    hình dạng, tiết diện (diện tích mặt đón dòng chảy) và tốc độ của vật.
 *  - Vật rơi trong chất lưu: trọng lực P, lực đẩy Archimedes F_A và lực cản F_c. Lúc đầu P > F_A + F_c nên vật nhanh dần;
 *    tốc độ tăng → F_c tăng tới khi P = F_A + F_c: vật đạt TỐC ĐỘ GIỚI HẠN và từ đó chuyển động thẳng đều.
 *  - LỰC NÂNG của chất lưu: lực đẩy Archimedes là trường hợp riêng khi vật đứng yên trong chất lưu, F_A = ρ·g·V.
 *    Treo vật vào lực kế: trong không khí đọc P, nhúng chìm trong chất lỏng đọc P′ ⇒ F_nâng = P − P′.
 *
 * Mô hình lực cản (mức lớp 10, giải thích bằng lời trong bài): F_c = K·3πηd·v + ½·C·ρ·S·v²
 *  - số hạng thứ nhất (Stokes) trội khi chất lỏng rất nhớt (glycerol), tỉ lệ với v;
 *  - số hạng thứ hai trội khi chất lỏng ít nhớt (nước), tỉ lệ với v² và với tiết diện S, hệ số hình dạng C.
 *  Tốc độ giới hạn là nghiệm dương của a·v² + b·v − (P − F_A) = 0 với a = ½CρS, b = K·3πηd.
 *  Chuyển động trước khi đạt tốc độ giới hạn được tích phân số (Runge–Kutta 4) với khối lượng hiệu dụng
 *  m + ½ρV (chất lỏng bị kéo theo quanh vật).
 *
 * Đầu vào (tham số bài): mode (0 = rơi trong ống, 1 = lực kế), liquid, material, shape, d (mm), x1 (cm), s (cm), vol (cm³).
 * Thông số ẩn: kEta (độ nhớt thực so với bảng — phụ thuộc nhiệt độ phòng), kCd (hệ số hình dạng thực, độ nhám bề mặt).
 * Đầu ra: thời gian qua hai đoạn AB, BC (đồng hồ bấm giây, s) hoặc số chỉ lực kế P, P′ (N) có nhiễu và độ chia;
 * kết quả = tốc độ giới hạn v (cm/s) của cấu hình rơi ở các lần đo cuối.
 */
import type { InsightBlock, LabSolver, SolveContext, SummaryLine, TrialComputation, TrialRecord } from '../../types/lab';
import { gaussian, roundTo } from '../../utils/randomizer';
import { mean } from '../statistics';
import { G_STANDARD, quantize } from './physicsSolver';

/** Chất lỏng trong ống: khối lượng riêng ρ (kg/m³) và độ nhớt η (Pa·s) ở khoảng 20–25 °C */
export const LIQUIDS = [
  { name: 'Nước', rho: 1000, eta: 0.001, color: '#38bdf8' },
  { name: 'Dầu ăn', rho: 920, eta: 0.065, color: '#f59e0b' },
  { name: 'Glycerol', rho: 1260, eta: 1.2, color: '#818cf8' }
] as const;

/** Vật liệu làm vật rơi / quả nặng: khối lượng riêng (kg/m³) */
export const MATERIALS = [
  { name: 'Thép', rho: 7800, color: '#cbd5e1' },
  { name: 'Nhôm', rho: 2700, color: '#e2e8f0' },
  { name: 'Nhựa cứng', rho: 1420, color: '#f97316' }
] as const;

/**
 * Hình dạng vật — CÙNG THỂ TÍCH với quả cầu đường kính d (nên cùng khối lượng, cùng lực đẩy Archimedes):
 *  front: đường kính mặt đón dòng chảy so với d (tiết diện S = π(front·d)²/4);
 *  cd: hệ số hình dạng của lực cản bậc hai; k: hệ số hình dạng của lực cản nhớt (Stokes).
 */
export const SHAPES = [
  { name: 'Bi cầu', front: 1, cd: 0.47, k: 1 },
  { name: 'Khối thuôn (giọt nước)', front: 0.8, cd: 0.12, k: 0.95 },
  { name: 'Đĩa dẹt (rơi úp mặt)', front: 1.6, cd: 1.17, k: 1.3 }
] as const;

const p = (ctx: SolveContext, k: string, d = 0): number => ctx.params[k] ?? d;
const pick = <T>(list: readonly T[], i: number): T => list[Math.min(list.length - 1, Math.max(0, Math.round(i)))];
const vi = (x: number, n = 2): string => (Number.isFinite(x) ? x.toLocaleString('vi-VN', { maximumFractionDigits: n }) : '—');

/** Độ chia nhỏ nhất của đồng hồ bấm giây (s) và lực kế (N) */
export const STOPWATCH_STEP = 0.01;
export const DYNAMOMETER_STEP = 0.02;
/** Độ lệch chuẩn sai số bấm tay (phản xạ người bấm) cho một khoảng thời gian (s) */
const REACTION_SD = 0.03;

/** Bộ thông số vật lí của một lần rơi (đơn vị SI) */
export interface FallSetup {
  /** Phần trọng lực không được lực đẩy Archimedes cân bằng: P − F_A (N) */
  wNet: number;
  /** Hệ số lực cản nhớt b (N·s/m) và lực cản bậc hai a (N·s²/m²) */
  b: number;
  a: number;
  /** Khối lượng hiệu dụng m + ½ρV (kg) */
  mEff: number;
}

/** Dựng bộ thông số rơi từ tham số bài + thông số ẩn */
export function fallSetup(q: Record<string, number>, hidden: Record<string, number>): FallSetup {
  const liq = pick(LIQUIDS, q.liquid ?? 2);
  const mtl = pick(MATERIALS, q.material ?? 1);
  const shp = pick(SHAPES, q.shape ?? 0);
  const d = (q.d ?? 10) / 1000;
  const V = (Math.PI * d ** 3) / 6;
  const front = shp.front * d;
  const S = (Math.PI * front * front) / 4;
  const eta = liq.eta * (hidden.kEta ?? 1);
  return {
    wNet: (mtl.rho - liq.rho) * V * G_STANDARD,
    b: shp.k * 3 * Math.PI * eta * d,
    a: 0.5 * shp.cd * (hidden.kCd ?? 1) * liq.rho * S,
    mEff: (mtl.rho + 0.5 * liq.rho) * V
  };
}

/** Tốc độ giới hạn (m/s): nghiệm dương của a·v² + b·v = P − F_A */
export function terminalSpeed(f: FallSetup): number {
  if (f.wNet <= 0) return 0;
  if (f.a < 1e-15) return f.wNet / f.b;
  return (-f.b + Math.sqrt(f.b * f.b + 4 * f.a * f.wNet)) / (2 * f.a);
}

/** Thời hằng τ = m_hd·v_gh/(P − F_A) (s): sau vài τ vật gần như đạt tốc độ giới hạn */
export function timeConstant(f: FallSetup): number {
  const vt = terminalSpeed(f);
  return f.wNet > 0 ? (f.mEff * vt) / f.wNet : 0;
}

/**
 * Thời điểm vật (thả từ nghỉ tại mặt thoáng, x = 0) đi tới từng độ sâu trong `depths` (m, tăng dần).
 * Tích phân RK4 bước τ/40; khi v đã bằng v_gh (sai khác < 10⁻⁹) thì phần còn lại là chuyển động đều.
 */
export function crossingTimes(f: FallSetup, depths: number[]): number[] {
  const vt = terminalSpeed(f);
  if (!(vt > 0)) return depths.map(() => Number.POSITIVE_INFINITY);
  const dt = timeConstant(f) / 40;
  const acc = (v: number): number => (f.wNet - f.b * v - f.a * v * Math.abs(v)) / f.mEff;
  const out: number[] = [];
  let t = 0;
  let x = 0;
  let v = 0;
  let i = 0;
  let guard = 0;
  while (i < depths.length && guard++ < 200000) {
    if (vt - v < 1e-9 * vt) {
      // Đã chuyển động đều: thời gian còn lại = quãng đường / v_gh
      for (; i < depths.length; i++) out.push(t + (depths[i] - x) / vt);
      break;
    }
    const k1v = acc(v);
    const k2v = acc(v + (dt / 2) * k1v);
    const k3v = acc(v + (dt / 2) * k2v);
    const k4v = acc(v + dt * k3v);
    const k2x = v + (dt / 2) * k1v;
    const k3x = v + (dt / 2) * k2v;
    const k4x = v + dt * k3v;
    const nx = x + (dt / 6) * (v + 2 * k2x + 2 * k3x + k4x);
    const nv = v + (dt / 6) * (k1v + 2 * k2v + 2 * k3v + k4v);
    // Vạch nằm trong bước vừa tính → nội suy tuyến tính thời điểm đi qua
    while (i < depths.length && nx >= depths[i]) {
      out.push(t + (dt * (depths[i] - x)) / Math.max(1e-12, nx - x));
      i++;
    }
    t += dt;
    x = nx;
    v = nv;
  }
  while (out.length < depths.length) out.push(Number.POSITIVE_INFINITY);
  return out;
}

/** Tốc độ trung bình trên hai đoạn của một lần đo rơi: v = 2s/(t_AB + t_BC) (cm/s) */
export function fallSpeedOf(trial: TrialRecord): number {
  const t = trial.values.tAB + trial.values.tBC;
  return t > 0 ? (2 * trial.params.s) / t : Number.NaN;
}

/** Lực đẩy Archimedes lí thuyết F_A = ρ·g·V (N), V tính bằng cm³ */
export function archimedesForce(liquid: number, volCm3: number): number {
  return pick(LIQUIDS, liquid).rho * G_STANDARD * volCm3 * 1e-6;
}

/** Các tham số quyết định một lần rơi: lần đo chỉ được gộp khi trùng hết các tham số này */
const FALL_KEYS = ['liquid', 'material', 'shape', 'd', 'x1', 's'] as const;
const sameFall = (a: Record<string, number>, b: Record<string, number>): boolean => FALL_KEYS.every((k) => a[k] === b[k]);
const isFall = (t: TrialRecord): boolean => Math.round(t.params.mode ?? 0) === 0;
/** Thông số của lần RƠI cuối — đáp án và ước lượng cùng dùng, để lần cân lực kế làm sau không đổi cấu hình đang xét */
const lastFallParams = (trials: TrialRecord[]): Record<string, number> | undefined => trials.filter(isFall).pop()?.params;

/** Tốc độ (m/s) tại độ sâu x (m) — dùng cho nhận xét "đã chuyển động đều chưa" */
function speedNear(f: FallSetup, depth: number): number {
  const [t1, t2] = crossingTimes(f, [Math.max(0, depth - 0.005), depth + 0.005]);
  return 0.01 / (t2 - t1);
}

function fallVisual(ctx: SolveContext): Record<string, number | string | boolean> {
  return {
    mode: Math.round(p(ctx, 'mode')),
    liquid: Math.round(p(ctx, 'liquid', 2)),
    material: Math.round(p(ctx, 'material', 1)),
    shape: Math.round(p(ctx, 'shape')),
    d: p(ctx, 'd', 10),
    x1: p(ctx, 'x1', 10),
    s: p(ctx, 's', 30),
    vol: p(ctx, 'vol', 50)
  };
}

/** Số chỉ lực kế khi treo vật trong không khí (P) và nhúng chìm trong chất lỏng (P′), có nhiễu đọc */
function weighing(ctx: SolveContext): { P: number; Pp: number } {
  const vol = p(ctx, 'vol', 50);
  const P = pick(MATERIALS, p(ctx, 'material', 1)).rho * G_STANDARD * vol * 1e-6;
  const Pp = P - archimedesForce(p(ctx, 'liquid', 2), vol);
  const read = (x: number): number => roundTo(Math.max(0, quantize(x + 0.006 * gaussian(ctx.rng), DYNAMOMETER_STEP)), 2);
  return { P: read(P), Pp: read(Pp) };
}

/** Chỉ có số chỉ lực kế thì chưa tính được tốc độ giới hạn (dùng ở phần xử lí số liệu và khi kiểm tra trước lúc nộp) */
const NEED_FALL_NOTE = 'Số chỉ lực kế chỉ cho biết lực nâng. Chọn phép đo "Vật rơi trong ống" và thả vật ít nhất 3 lần để tính v.';

export const fluidDragLiftSolver: LabSolver = {
  id: 'fluid-drag-lift',
  description: 'Vật rơi trong chất lỏng: P = F_A + F_c ⇒ tốc độ giới hạn v = 2s/(t_AB + t_BC). Lực nâng: F = P − P′ ≈ ρgV.',
  measure(ctx): TrialComputation {
    const base = fallVisual(ctx);
    if (Math.round(p(ctx, 'mode')) === 1) {
      const { P, Pp } = weighing(ctx);
      return { values: { P, Pp }, visual: { ...base, progress: 1, animMs: 2400, P, Pp, readout: P.toFixed(2), readoutF: Pp.toFixed(2) } };
    }
    const f = fallSetup(ctx.params, ctx.hidden);
    const x1 = p(ctx, 'x1', 10) / 100;
    const s = p(ctx, 's', 30) / 100;
    const [tA, tB, tC] = crossingTimes(f, [x1, x1 + s, x1 + 2 * s]);
    // Bấm giây bằng tay: mỗi khoảng thời gian lệch ngẫu nhiên vài phần trăm giây, làm tròn theo ĐCNN 0,01 s
    const read = (t: number): number => roundTo(Math.max(STOPWATCH_STEP, quantize(t + REACTION_SD * gaussian(ctx.rng), STOPWATCH_STEP)), 2);
    const tAB = read(tB - tA);
    const tBC = read(tC - tB);
    const vt = terminalSpeed(f);
    // Hoạt cảnh: thời gian thật nén/giãn về 2,5–6 s để dễ quan sát
    const animMs = Math.round(Math.min(6000, Math.max(2500, tC * 1000 * 1.1)));
    return {
      values: { tAB, tBC },
      visual: { ...base, progress: 1, animMs, tA, tB, tC, vt: vt * 100, tau: timeConstant(f), tAB, tBC, readout: (tAB + tBC).toFixed(2) }
    };
  },
  preview(ctx) {
    // Xem trước chỉ dựng dụng cụ — không đưa tốc độ giới hạn (phụ thuộc thông số ẩn) vào trạng thái cảnh
    return { ...fallVisual(ctx), progress: 0, animMs: 0, readout: '0.00' };
  },
  /** Đáp án: tốc độ giới hạn (cm/s) của cấu hình rơi cuối (có thông số ẩn kEta, kCd); chưa có lần rơi → thông số đang chọn */
  trueResult(ctx, trials = []) {
    return terminalSpeed(fallSetup(lastFallParams(trials) ?? ctx.params, ctx.hidden)) * 100;
  },
  /** Trung bình v = 2s/(t_AB + t_BC) của các lần RƠI cùng cấu hình với lần rơi cuối (bỏ qua lần đo lực kế); chưa có lần rơi → NaN */
  estimateFromTrials(trials) {
    const last = lastFallParams(trials);
    const list = last ? trials.filter((t) => isFall(t) && sameFall(t.params, last)) : [];
    return list.length ? mean(list.map(fallSpeedOf)) : Number.NaN;
  },
  // Tốc độ giới hạn cần lần đo rơi (mode 0); lực kế không dùng được cho câu này
  dataGap: (_trials, params) => (Math.round(params.mode) === 0 ? null : { key: 'mode', value: 0 }),
  missingData(trials) {
    return trials.length && !trials.some(isFall) ? NEED_FALL_NOTE : null;
  },
  incidents() {
    return [];
  },
  derive(trial): Record<string, number> {
    if (!isFall(trial)) {
      const FA = archimedesForce(trial.params.liquid, trial.params.vol);
      const Fn = trial.values.P - trial.values.Pp;
      return { Fn, FA, dF: FA > 0 ? (Math.abs(Fn - FA) / FA) * 100 : Number.NaN };
    }
    const { tAB, tBC } = trial.values;
    const s = trial.params.s;
    return {
      v1: tAB > 0 ? s / tAB : Number.NaN,
      v2: tBC > 0 ? s / tBC : Number.NaN,
      v: fallSpeedOf(trial),
      dv: tAB > 0 && tBC > 0 ? (Math.abs(tAB - tBC) / ((tAB + tBC) / 2)) * 100 : Number.NaN
    };
  },
  summarize(trials) {
    const out: SummaryLine[] = [];
    const falls = trials.filter(isFall);
    if (falls.length) {
      const last = falls[falls.length - 1];
      const same = falls.filter((t) => sameFall(t.params, last.params));
      const vs = same.map(fallSpeedOf);
      const vBar = mean(vs);
      const dv = mean(vs.map((v) => Math.abs(v - vBar)));
      const tAB = mean(same.map((t) => t.values.tAB));
      const tBC = mean(same.map((t) => t.values.tBC));
      const lag = (Math.abs(tAB - tBC) / ((tAB + tBC) / 2)) * 100;
      const cfg = `${pick(SHAPES, last.params.shape).name}, ${pick(MATERIALS, last.params.material).name.toLowerCase()}, d = ${vi(last.params.d, 0)} mm trong ${pick(LIQUIDS, last.params.liquid).name.toLowerCase()}`;
      out.push({ label: 'Cấu hình rơi đang xét', value: `${cfg} — n = ${same.length}`, status: same.length >= 3 ? 'ok' : 'warn', note: same.length < 3 ? 'Cần đo lặp ít nhất 3 lần ở cùng cấu hình' : undefined });
      out.push({ label: 't̄_AB và t̄_BC', value: `${vi(tAB)} s và ${vi(tBC)} s (lệch ${vi(lag, 1)}%)`, status: lag <= 3 ? 'ok' : 'warn', note: lag <= 3 ? 'Hai đoạn bằng nhau mất thời gian như nhau → vật đã chuyển động đều (đạt tốc độ giới hạn)' : 'Đoạn sau đi nhanh hơn đoạn trước → vật còn tăng tốc: hạ vạch A xuống thấp hơn hoặc dùng chất lỏng nhớt hơn' });
      if (tAB < 1 || tBC < 1) out.push({ label: 'Bấm giây', value: 'Mỗi đoạn dưới 1 s', status: 'warn', note: 'Sai số phản xạ khi bấm tay (vài phần trăm giây) lớn so với thời gian đo — chọn chất lỏng nhớt hơn hoặc vật nhẹ hơn' });
      out.push({ label: 'Tốc độ giới hạn v̄ = 2s/(t_AB + t_BC)', value: `${vi(vBar)} ± ${vi(dv)} cm/s`, status: 'ok', note: 'Sai số tuyệt đối trung bình của các lần đo cùng cấu hình' });
      const configs = new Map<string, number[]>();
      for (const t of falls) {
        const key = `${pick(SHAPES, t.params.shape).name} · ${pick(MATERIALS, t.params.material).name.toLowerCase()} · ${vi(t.params.d, 0)} mm · ${pick(LIQUIDS, t.params.liquid).name.toLowerCase()}`;
        configs.set(key, [...(configs.get(key) ?? []), fallSpeedOf(t)]);
      }
      if (configs.size > 1) {
        const parts = [...configs.entries()].map(([k, v]) => `${k}: ${vi(mean(v))} cm/s`);
        out.push({ label: 'So sánh các cấu hình', value: parts.join('; '), note: 'Mỗi lần chỉ đổi MỘT yếu tố (hình dạng, kích thước, vật liệu hoặc chất lỏng) để kết luận lực cản phụ thuộc vào đâu' });
      }
    }
    const weighs = trials.filter((t) => !isFall(t));
    if (weighs.length) {
      if (!falls.length) out.push({ label: 'Tốc độ giới hạn', value: 'Chưa có lần đo rơi', status: 'warn', note: NEED_FALL_NOTE });
      const ds = weighs.map((t) => {
        const FA = archimedesForce(t.params.liquid, t.params.vol);
        return FA > 0 ? (Math.abs(t.values.P - t.values.Pp - FA) / FA) * 100 : Number.NaN;
      }).filter(Number.isFinite);
      const d = mean(ds);
      out.push({ label: 'Lực nâng: sai lệch |(P − P′) − ρgV| / ρgV', value: `${vi(d, 1)}% (n = ${weighs.length})`, status: d <= 10 ? 'ok' : 'warn', note: d <= 10 ? 'Lực nâng của chất lỏng lên vật đứng yên đúng bằng lực đẩy Archimedes ρgV trong phạm vi sai số' : 'Sai lệch lớn: vật nhỏ làm số chỉ lực kế gần độ chia nhỏ nhất (0,02 N) — chọn vật thể tích lớn hơn' });
    }
    return out;
  },
  insight(ctx) {
    if (Math.round(p(ctx, 'mode')) === 1) {
      return [{ title: 'Lực nâng của chất lỏng (vật đứng yên)', tone: 'info', lines: ['Treo vật vào lực kế: trong không khí đọc P; nhúng chìm hoàn toàn trong chất lỏng đọc P′ nhỏ hơn.', 'Lực nâng F = P − P′ hướng thẳng đứng lên trên. Với vật đứng yên đó chính là lực đẩy Archimedes F_A = ρ·g·V.', 'Thử đổi vật liệu (cùng thể tích): P thay đổi nhưng F có đổi không?'] }];
    }
    const f = fallSetup(ctx.params, ctx.hidden);
    const blocks: InsightBlock[] = [{ title: 'Vật rơi trong chất lỏng', tone: 'info', lines: ['Lúc đầu trọng lực lớn hơn lực đẩy Archimedes cộng lực cản → vật rơi nhanh dần.', 'Tốc độ càng lớn lực cản càng lớn; khi P = F_A + F_c vật đạt tốc độ giới hạn và rơi đều.', 'Đo thời gian qua hai đoạn bằng nhau AB = BC: nếu t_AB ≈ t_BC thì vật đã rơi đều.'] }];
    // Nhận xét định tính (không nêu số đáp án): ở vạch A vật đã rơi đều chưa?
    const vt = terminalSpeed(f);
    const vA = speedNear(f, p(ctx, 'x1', 10) / 100);
    if (vt > 0 && vA < 0.97 * vt) blocks.push({ title: 'Có thể vật chưa rơi đều khi qua vạch A', tone: 'warn', lines: ['Vật còn đang tăng tốc nên t_AB sẽ dài hơn t_BC.', 'Hạ vạch A xuống sâu hơn hoặc chọn chất lỏng nhớt hơn (dầu ăn, glycerol).'] });
    else blocks.push({ title: 'Bố trí hợp lí', tone: 'ok', lines: ['Vạch A đủ sâu: khi qua A vật đã gần như rơi đều.'] });
    return blocks;
  }
};

export const fluidSolvers: LabSolver[] = [fluidDragLiftSolver];
