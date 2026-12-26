/**
 * components/teacher/KhktView.tsx — So sánh lớp thực nghiệm 10T1 với đối chứng 10T2: Hake g, điểm, sai số, Likert,
 * t-test Welch, Cohen's d. Ưu tiên số liệu thật; thiếu thì dùng dữ liệu mẫu và ghi rõ.
 */
import { useMemo } from 'react';
import { Database, Trash2, TriangleAlert } from 'lucide-react';
import { cohenD, describeEffect, mean, normalizedGain, stdDev, welchTTest } from '../../engines/statistics';
import { fmtVi } from '../../services/appServices';
import { gainMeasurable } from '../../utils/teacherStats';
import type { SubmissionRecord } from '../../types/lab';

/** Biểu đồ cột đơn giản bằng SVG (không cần thư viện) */
function BarChart({ data, max, unit }: { data: Array<{ label: string; value: number; color: string }>; max: number; unit: string }) {
  const h = 160;
  const w = Math.max(240, data.length * 70);
  return (
    <svg viewBox={`0 0 ${w} ${h + 40}`} className="w-full max-w-xl" role="img" aria-label="Biểu đồ cột">
      <line x1="30" x2={w} y1={h} y2={h} stroke="currentColor" opacity="0.5" />
      {data.map((d, i) => {
        const bh = max > 0 ? (Math.max(0, d.value) / max) * (h - 20) : 0;
        const x = 40 + i * 70;
        return (
          <g key={d.label}>
            <rect x={x} y={h - bh} width="44" height={bh} rx="4" fill={d.color} />
            <text x={x + 22} y={h - bh - 4} textAnchor="middle" fontSize="11" fill="currentColor">
              {fmtVi(d.value, 2)}
              {unit}
            </text>
            <text x={x + 22} y={h + 16} textAnchor="middle" fontSize="11" fill="currentColor">
              {d.label}
            </text>
          </g>
        );
      })}
    </svg>
  );
}

interface Props {
  mine: SubmissionRecord[];
  onLoadSeed: () => void;
  onClearSeed: () => void;
}

/** Mỗi lớp cần ít nhất chừng này bài đo được mức tăng trưởng mới so sánh */
const MIN_PER_CLASS = 3;

/**
 * Hai nhóm đem so sánh: 10T1 (thực nghiệm) và 10T2 (đối chứng), chỉ gồm bài đo được mức tăng trưởng (đủ câu hỏi trước và sau, không bỏ qua).
 * Số liệu thật thiếu thì dùng dữ liệu mẫu (seeded = true); vẫn thiếu → null, không so sánh.
 */
export function khktGroups(mine: SubmissionRecord[]): { a: SubmissionRecord[]; b: SubmissionRecord[]; seeded: boolean } | null {
  const pick = (code: string, seed: boolean): SubmissionRecord[] => mine.filter((r) => r.classCode === code && gainMeasurable(r) && (r.source === 'seed') === seed && !r.serverRejected?.length);
  for (const seeded of [false, true]) {
    const a = pick('10T1', seeded);
    const b = pick('10T2', seeded);
    if (a.length >= MIN_PER_CLASS && b.length >= MIN_PER_CLASS) return { a, b, seeded };
  }
  return null;
}

export function KhktView({ mine, onLoadSeed, onClearSeed }: Props) {
  // KHKT: 10T1 (thực nghiệm) vs 10T2 (đối chứng)
  const khkt = useMemo(() => {
    const groups = khktGroups(mine);
    if (!groups) return null;
    const { a, b, seeded } = groups;
    const ga = a.map((r) => normalizedGain(r.preScore, r.postScore, r.postMax));
    const gb = b.map((r) => normalizedGain(r.preScore, r.postScore, r.postMax));
    const sa = a.map((r) => r.score);
    const sb = b.map((r) => r.score);
    return {
      na: a.length,
      nb: b.length,
      gain: { a: mean(ga), b: mean(gb), sdA: stdDev(ga), sdB: stdDev(gb), t: welchTTest(ga, gb), d: cohenD(ga, gb) },
      score: { a: mean(sa), b: mean(sb), t: welchTTest(sa, sb), d: cohenD(sa, sb) },
      err: { a: mean(a.map((r) => r.relErrorPercent)), b: mean(b.map((r) => r.relErrorPercent)) },
      likert: { a: mean(a.flatMap((r) => r.likert)), b: mean(b.flatMap((r) => r.likert)) },
      seeded
    };
  }, [mine]);

  return (
        <div className="space-y-3 text-sm">
          <div className="flex flex-wrap gap-2">
            <button className="btn" onClick={onLoadSeed}><Database size={16} /> Nạp dữ liệu mẫu 80 HS (10T1 & 10T2)</button>
            <button className="btn" onClick={onClearSeed}><Trash2 size={16} /> Xóa dữ liệu mẫu</button>
          </div>
          {!khkt ? (
            <p className="text-slate-400">Cần ít nhất 3 bài nộp đã trả lời cả câu hỏi trước và sau thí nghiệm của mỗi lớp 10T1 (thực nghiệm) và 10T2 (đối chứng).</p>
          ) : (
            <>
              {khkt.seeded && <p className="rounded border border-amber-500 bg-amber-900/30 p-2 text-xs text-amber-200"><TriangleAlert size={14} className="mr-1 inline shrink-0 align-[-2px]" aria-hidden="true" />Đang hiển thị có DỮ LIỆU MẪU mô phỏng. Khi dự thi phải dùng số liệu thực nghiệm thật thu từ học sinh.</p>}
              <div className="grid gap-3 md:grid-cols-2">
                <div>
                  <h4 className="font-bold">Hệ số tăng trưởng Hake g trung bình</h4>
                  <BarChart unit="" max={1} data={[{ label: `10T1 (n=${khkt.na})`, value: khkt.gain.a, color: '#14b8a6' }, { label: `10T2 (n=${khkt.nb})`, value: khkt.gain.b, color: '#64748b' }]} />
                </div>
                <div>
                  <h4 className="font-bold">Điểm phiếu báo cáo trung bình</h4>
                  <BarChart unit="" max={100} data={[{ label: '10T1', value: khkt.score.a, color: '#14b8a6' }, { label: '10T2', value: khkt.score.b, color: '#64748b' }]} />
                </div>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full whitespace-nowrap text-xs">
                  <thead><tr className="border-b border-slate-700 text-left text-slate-400"><th className="p-1">Chỉ số</th><th className="p-1">10T1 (thực nghiệm)</th><th className="p-1">10T2 (đối chứng)</th><th className="p-1">Kiểm định</th></tr></thead>
                  <tbody>
                    <tr className="border-b border-slate-800"><td className="p-1">Hake g (TB ± SD)</td><td className="p-1">{fmtVi(khkt.gain.a, 2)} ± {fmtVi(khkt.gain.sdA, 2)}</td><td className="p-1">{fmtVi(khkt.gain.b, 2)} ± {fmtVi(khkt.gain.sdB, 2)}</td><td className="p-1">t = {fmtVi(khkt.gain.t.t, 2)}, df = {fmtVi(khkt.gain.t.df, 1)}, p {khkt.gain.t.p < 0.001 ? '< 0,001' : `= ${fmtVi(khkt.gain.t.p, 3)}`}; d = {fmtVi(khkt.gain.d, 2)} ({describeEffect(khkt.gain.d)})</td></tr>
                    <tr className="border-b border-slate-800"><td className="p-1">Điểm báo cáo</td><td className="p-1">{fmtVi(khkt.score.a, 1)}</td><td className="p-1">{fmtVi(khkt.score.b, 1)}</td><td className="p-1">p {khkt.score.t.p < 0.001 ? '< 0,001' : `= ${fmtVi(khkt.score.t.p, 3)}`}; d = {fmtVi(khkt.score.d, 2)}</td></tr>
                    <tr className="border-b border-slate-800"><td className="p-1">Sai số đo TB</td><td className="p-1">{fmtVi(khkt.err.a, 1)}%</td><td className="p-1">{fmtVi(khkt.err.b, 1)}%</td><td className="p-1" /></tr>
                    <tr><td className="p-1">Khảo sát Likert TB</td><td className="p-1">{fmtVi(khkt.likert.a, 2)}/5</td><td className="p-1">{fmtVi(khkt.likert.b, 2)}/5</td><td className="p-1" /></tr>
                  </tbody>
                </table>
              </div>
              <p className="text-xs text-slate-400">
                Kết luận tự động: {khkt.gain.t.p < 0.05 ? `Khác biệt về mức tăng trưởng CÓ ý nghĩa thống kê (p < 0,05), độ lớn ảnh hưởng ${describeEffect(khkt.gain.d)}.` : 'Chưa đủ bằng chứng thống kê về khác biệt (p ≥ 0,05).'}
              </p>
            </>
          )}
        </div>
  );
}
