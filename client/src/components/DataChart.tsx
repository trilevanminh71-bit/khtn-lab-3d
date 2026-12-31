/**
 * components/DataChart.tsx — Biểu đồ SVG cập nhật theo bảng số liệu (không cần thư viện).
 * Đầu vào: plugin, các lần đo, định nghĩa biểu đồ. Mỗi biểu đồ chỉ có MỘT trục tung.
 * Có chú giải khi từ 2 dãy trở lên, tooltip khi rê/chạm/tiêu điểm bàn phím, bản in màu sáng (mode="print").
 * Bảng màu đã kiểm tra bằng bộ kiểm tra mù màu: nền tối #0f172a và nền giấy #ffffff; hình điểm khác nhau theo dãy.
 */
import { useMemo, useState } from 'react';
import type { ChartDef, LabPluginDef, TrialRecord } from '../types/lab';
import { buildColumns, cellNumber, derivedValues, matchShowIf, optionLabel } from '../utils/trialTable';
import { linearRegression } from '../engines/statistics';
import { useIsLight } from '../utils/theme';
import { authoredMark, lessonMark } from '../i18n/userText';

const THEME = {
  screen: { series: ['#3987e5', '#d95926', '#199e70'], ink: '#e2e8f0', muted: '#94a3b8', grid: '#1e293b', axis: '#475569', surface: '#0f172a' },
  print: { series: ['#2a78d6', '#eb6834', '#1baf7a'], ink: '#0b0b0b', muted: '#52514e', grid: '#e1e0d9', axis: '#898781', surface: '#ffffff' }
} as const;

const W = 360;
const H = 210;
const MARGIN = { l: 48, r: 14, t: 14, b: 38 };
/** Tên trục tung (xoay dọc) chiếm từ mép trái tới x này */
const Y_TITLE_RIGHT = 17;
const fmt = (v: number): string => v.toLocaleString('vi-VN', { maximumSignificantDigits: 4 });

/** Lề trái đủ cho tên trục + số vạch chia dài nhất (chữ 10 px, rộng ≈ 6,3 px mỗi kí tự), để hai thứ không đè nhau */
export function leftMargin(tickLabels: string[]): number {
  const longest = Math.max(0, ...tickLabels.map((t) => t.length));
  return Math.max(MARGIN.l, Math.ceil(Y_TITLE_RIGHT + 4 + longest * 6.3 + 6));
}

/** Chỉ rút gọn nhãn vạch chia để vừa biểu đồ hẹp; chú giải đầy đủ nằm trong SVG title. */
export function fitTickLabel(label: string, maxChars: number): string {
  return label.length > maxChars ? `${label.slice(0, Math.max(1, maxChars - 1)).trimEnd()}…` : label;
}

function axisTitle(label: string, hasValueLabels: boolean): string {
  return hasValueLabels ? label.replace(/\s*\(\s*-?\d+\s*:[\s\S]*\)\s*$/, '') : label;
}

function valueLabel(labels: Record<string, string> | undefined, value: number): string {
  return labels?.[String(value)] ?? fmt(value);
}

/** Các vạch chia "đẹp" bao trọn [lo, hi] */
export function niceTicks(lo: number, hi: number, count = 4): number[] {
  if (!(hi > lo)) {
    const pad = Math.abs(lo) > 0 ? Math.abs(lo) * 0.1 : 1;
    return niceTicks(lo - pad, hi + pad, count);
  }
  const raw = (hi - lo) / count;
  const mag = 10 ** Math.floor(Math.log10(raw));
  const step = ([1, 2, 2.5, 5, 10].find((m) => m * mag >= raw) ?? 10) * mag;
  const start = Math.floor(lo / step + 1e-9) * step;
  const out: number[] = [];
  for (let v = start; out.length < 12; v += step) {
    out.push(Number(v.toPrecision(12)));
    if (v >= hi - 1e-9 * step) break;
  }
  return out;
}

interface Point {
  x: number;
  y: number;
  trial: number;
  xText: string;
}
interface Series {
  name: string;
  slot: number;
  points: Point[];
}

/** Gom dữ liệu thành tối đa 3 dãy; màu gắn cố định với giá trị nhóm (không đổi khi lọc) */
export function chartSeries(plugin: LabPluginDef, trials: TrialRecord[], def: ChartDef): Series[] {
  const cols = buildColumns(plugin, trials);
  const read = (key: string, t: TrialRecord): number => {
    if (key === 'index') return t.index;
    const c = cols.find((x) => x.key === key && x.kind !== 'param') ?? cols.find((x) => x.key === key);
    return c ? cellNumber(c, t, derivedValues(plugin, t, trials)) : Number.NaN;
  };
  const xCol = buildColumns(plugin, trials).find((c) => c.key === def.x);
  const groupParam = def.groupBy ? plugin.params.find((p) => p.key === def.groupBy) : undefined;
  const groups = new Map<number, Series>();
  for (const t of trials) {
    if (!matchShowIf(def.showIf, t.params)) continue;
    const x = read(def.x, t);
    const y = read(def.y, t);
    if (!Number.isFinite(x) || !Number.isFinite(y)) continue;
    const g = groupParam ? Math.round(t.params[groupParam.key]) : 0;
    if (!groups.has(g)) {
      if (groups.size >= 3) continue;
      const order = groupParam?.options ? groupParam.options.findIndex((o) => o.value === g) : groupParam ? g - groupParam.min : 0;
      groups.set(g, { name: groupParam ? (optionLabel(groupParam, g) ?? `${groupParam.label.split(' (')[0]}: ${g}`) : def.yLabel, slot: Math.max(0, order) % 3, points: [] });
    }
    groups.get(g)!.points.push({ x, y, trial: t.index, xText: valueLabel(xCol?.valueLabels, x) });
  }
  const list = [...groups.values()];
  // Hai nhóm rơi vào cùng ô màu (nhiều hơn 3 lựa chọn) → gán lại ô còn trống
  const used = new Set<number>();
  for (const s of list) {
    while (used.has(s.slot)) s.slot = (s.slot + 1) % 3;
    used.add(s.slot);
  }
  return list;
}

function Marker({ slot, cx, cy, color, surface }: { slot: number; cx: number; cy: number; color: string; surface: string }) {
  const common = { fill: color, stroke: surface, strokeWidth: 2 };
  if (slot === 1) return <rect x={cx - 4.5} y={cy - 4.5} width={9} height={9} {...common} />;
  if (slot === 2) return <path d={`M${cx} ${cy - 6} L${cx + 6} ${cy + 4.5} L${cx - 6} ${cy + 4.5} Z`} {...common} />;
  return <circle cx={cx} cy={cy} r={5} {...common} />;
}

interface TipRow {
  label: string;
  value: string;
  /** Số lần đo đã lấy trung bình (biểu đồ cột) */
  average?: number;
}

/** Ô chú thích luôn nền tối (cả giao diện sáng và bản in) nên chữ dùng màu cố định đọc được trên nền đó */
export function ChartTip({ plugin, rows, width, height, border }: { plugin: LabPluginDef; rows: TipRow[]; width: number; height: number; border: string }) {
  return (
    <>
      <rect width={width} height={height} rx={5} fill="#020617" stroke={border} />
      {rows.map((t, i) => (
        <g key={t.label}>
          <text x={7} y={13 + i * 28} fontSize="9" fill="#94a3b8" {...lessonMark(plugin, t.label)}>{t.label}</text>
          <text x={7} y={25 + i * 28} fontSize="10.5" fill="#f1f5f9" {...lessonMark(plugin, t.value)}>{t.value}</text>
          {t.average && <text x={7} y={37 + i * 28} fontSize="9" fill="#94a3b8">{`(TB ${t.average} lần)`}</text>}
        </g>
      ))}
    </>
  );
}

export function DataChart({ plugin, trials, def, mode = 'screen' }: { plugin: LabPluginDef; trials: TrialRecord[]; def: ChartDef; mode?: 'screen' | 'print' }) {
  const [active, setActive] = useState<{ s: number; i: number } | null>(null);
  const light = useIsLight();
  const C = THEME[mode === 'print' || light ? 'print' : 'screen'];
  const series = useMemo(() => chartSeries(plugin, trials, def), [plugin, trials, def]);
  const all = series.flatMap((s) => s.points);
  if (all.length === 0) return null;

  const bar = def.kind === 'bar';
  const cols = buildColumns(plugin, trials);
  const xLabels = cols.find((c) => c.key === def.x)?.valueLabels;
  const yLabels = cols.find((c) => c.key === def.y)?.valueLabels;
  const xAxisLabel = axisTitle(def.xLabel, !!xLabels);
  const yAxisLabel = axisTitle(def.yLabel, !!yLabels);
  const chartTitle = axisTitle(def.title, !!xLabels || !!yLabels);
  const cats = bar ? [...new Set(all.map((q) => q.x))].sort((a, b) => a - b) : [];
  // Cột: lấy trung bình các lần đo cùng nhóm
  const bars = bar
    ? series.flatMap((s, si) =>
        cats.flatMap((c) => {
          const pts = s.points.filter((q) => q.x === c);
          if (!pts.length) return [];
          return [{ si, x: c, y: pts.reduce((a, q) => a + q.y, 0) / pts.length, n: pts.length, xText: pts[0].xText, i: s.points.indexOf(pts[0]) }];
        })
      )
    : [];
  const yValues = (bar ? bars.map((b) => b.y) : all.map((q) => q.y));
  const hasDiscreteYLabels = !!yLabels && yValues.length > 0 && yValues.every((v) => yLabels[String(v)] !== undefined);
  const yTicks = hasDiscreteYLabels ? [...new Set([...yValues, ...(bar ? [0] : [])])].sort((a, b) => a - b) : null;
  const ys = yValues.concat(def.refLine ? [def.refLine.value] : [], bar ? [0] : []);
  const yT = yTicks ?? niceTicks(Math.min(...ys), Math.max(...ys));
  const yTickLabels = yT.map((v) => fitTickLabel(valueLabel(yLabels, v), 18));
  const M = { ...MARGIN, l: leftMargin(yTickLabels) };
  const yPad = yTicks && yT.length === 1 ? Math.max(1, Math.abs(yT[0]) * 0.1) : 0;
  const [y0, y1] = [yT[0] - yPad, yT[yT.length - 1] + yPad];
  const sy = (v: number): number => H - M.b - ((v - y0) / (y1 - y0)) * (H - M.t - M.b);
  // Trục hoành: biểu đồ cột dùng nhóm rời rạc; còn lại dùng thang liên tục
  const xT = bar ? [] : def.x === 'index' || xLabels ? [...new Set(all.map((q) => q.x))].sort((a, b) => a - b) : niceTicks(Math.min(...all.map((q) => q.x)), Math.max(...all.map((q) => q.x)));
  const xStep = xT.length > 1 ? xT[1] - xT[0] : 1;
  // Lề hai đầu: trục tên chữ chừa nửa bước; trục "lần đo" chừa cố định để các lần đo không liên tiếp không bị dồn
  const xPad = def.x === 'index' ? 0.4 : xLabels ? xStep / 2 : 0;
  const xLo = (xT[0] ?? (xPad ? 1 : 0)) - xPad;
  const xHi = (xT[xT.length - 1] ?? 1) + xPad;
  const plotW = W - M.l - M.r;
  const band = bar ? plotW / cats.length : 0;
  const sx = (v: number): number => (bar ? M.l + band * (cats.indexOf(v) + 0.5) : M.l + ((v - xLo) / (xHi - xLo || 1)) * plotW);
  const barW = bar ? Math.max(4, Math.min(26, (band * 0.72) / series.length - 2)) : 0;
  const tickEvery = Math.max(1, Math.ceil(xT.length / 10));
  // Hồi quy tuyến tính (chỉ khi một dãy, ≥ 2 giá trị x khác nhau)
  const fitPts = def.fit && !bar && series.length === 1 ? series[0].points : [];
  const reg = fitPts.length >= 2 && new Set(fitPts.map((q) => q.x)).size >= 2 ? linearRegression(fitPts.map((q) => q.x), fitPts.map((q) => q.y)) : null;
  const tip = active ? (bar ? bars.find((b) => b.si === active.s && b.i === active.i) : series[active.s]?.points[active.i]) : undefined;
  const tipX = tip ? sx(tip.x) : 0;
  const tipText = tip ? [
    { label: xAxisLabel, value: tip.xText },
    { label: yAxisLabel, value: valueLabel(yLabels, tip.y), average: bar && 'n' in tip && tip.n > 1 ? tip.n : undefined }
  ] : [];
  const tipW = Math.min(W - 4, Math.max(...tipText.flatMap((t) => [t.label.length, t.value.length, ...(t.average ? [`(TB ${t.average} lần)`.length] : [])]), 0) * 5.6 + 14);
  const tipH = tipText.some((t) => t.average) ? 70 : 56;
  const xTickSpacing = plotW / Math.max(1, xT.length);
  const xMaxChars = Math.max(3, Math.floor(xTickSpacing / 5.4));
  const interact = (s: number, i: number, label: string): React.SVGProps<SVGGElement> =>
    mode === 'print'
      ? {}
      : {
          tabIndex: 0,
          role: 'img',
          'aria-label': label,
          onPointerEnter: () => setActive({ s, i }),
          onPointerLeave: () => setActive(null),
          onClick: () => setActive({ s, i }),
          onFocus: () => setActive({ s, i }),
          onBlur: () => setActive(null)
        };

  return (
    <figure className="m-0">
      <figcaption className="text-xs font-semibold" style={{ color: C.ink }} {...authoredMark(plugin, def.title)}>
        {chartTitle}
      </figcaption>
      {series.length > 1 && (
        <div className="mt-1 flex flex-wrap gap-x-3 gap-y-0.5 text-[11px]" style={{ color: C.muted }}>
          {series.map((s) => (
            <span key={s.name} className="inline-flex items-center gap-1" {...lessonMark(plugin, s.name)}>
              <svg width="14" height="14" aria-hidden="true">
                <Marker slot={bar ? 1 : s.slot} cx={7} cy={7} color={C.series[s.slot]} surface={C.surface} />
              </svg>
              {s.name}
            </span>
          ))}
        </div>
      )}
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full" role="group" aria-label={`${chartTitle}: ${all.length} điểm dữ liệu`} style={{ background: C.surface, borderRadius: 8, maxWidth: 560 }}>
        {yT.map((v) => (
          <g key={v}>
            <line x1={M.l} x2={W - M.r} y1={sy(v)} y2={sy(v)} stroke={C.grid} strokeWidth={1} />
            <text x={M.l - 6} y={sy(v) + 3.5} textAnchor="end" fontSize="10" fill={C.muted} {...lessonMark(plugin, valueLabel(yLabels, v))}>
              <title>{valueLabel(yLabels, v)}</title>
              {yTickLabels[yT.indexOf(v)]}
            </text>
          </g>
        ))}
        {bar
          ? cats.map((c, i) => {
              const text = all.find((q) => q.x === c)?.xText ?? fmt(c);
              const maxChars = Math.max(3, Math.floor(band / 5.4));
              return (
              <text key={c} x={M.l + band * (i + 0.5)} y={H - M.b + 13} textAnchor="middle" fontSize="10" fill={C.muted} {...lessonMark(plugin, text)}>
                      <title>{text}</title>
                      {fitTickLabel(text, maxChars)}
                </text>
              );
            })
          : xT.map((v, i) =>
              i % tickEvery ? null : (
                <text key={v} x={sx(v)} y={H - M.b + 13} textAnchor="middle" fontSize="10" fill={C.muted} {...lessonMark(plugin, valueLabel(xLabels, v))}>
                  <title>{valueLabel(xLabels, v)}</title>
                  {fitTickLabel(valueLabel(xLabels, v), xMaxChars)}
                </text>
              )
            )}
        <line x1={M.l} x2={W - M.r} y1={sy(bar ? Math.max(y0, 0) : y0)} y2={sy(bar ? Math.max(y0, 0) : y0)} stroke={C.axis} strokeWidth={1} />
        <text x={M.l + plotW / 2} y={H - 6} textAnchor="middle" fontSize="10.5" fill={C.muted} {...authoredMark(plugin, def.xLabel)}>
          {xAxisLabel}
        </text>
        <text x={12} y={M.t + (H - M.t - M.b) / 2} textAnchor="middle" fontSize="10.5" fill={C.muted} transform={`rotate(-90 12 ${M.t + (H - M.t - M.b) / 2})`} {...authoredMark(plugin, def.yLabel)}>
          {yAxisLabel}
        </text>
        {bar &&
          bars.map((b) => {
            const base = sy(Math.max(y0, 0));
            const top = sy(b.y);
            const h = Math.max(1, Math.abs(base - top));
            const x = sx(b.x) + (b.si - (series.length - 1) / 2) * (barW + 2) - barW / 2;
            const r = Math.min(4, h, barW / 2);
            const up = b.y >= 0;
            const yTop = Math.min(base, top);
            const path = up
              ? `M${x} ${yTop + h} V${yTop + r} Q${x} ${yTop} ${x + r} ${yTop} H${x + barW - r} Q${x + barW} ${yTop} ${x + barW} ${yTop + r} V${yTop + h} Z`
              : `M${x} ${yTop} V${yTop + h - r} Q${x} ${yTop + h} ${x + r} ${yTop + h} H${x + barW - r} Q${x + barW} ${yTop + h} ${x + barW} ${yTop + h - r} V${yTop} Z`;
            return (
              <g key={`${b.si}-${b.x}`} {...interact(b.si, b.i, `${series[b.si].name}, ${b.xText}: ${valueLabel(yLabels, b.y)}`)} style={{ outline: 'none' }}>
                <rect x={sx(b.x) - band / 2} y={M.t} width={band} height={H - M.t - M.b} fill="transparent" pointerEvents={series.length > 1 ? 'none' : 'all'} />
                <path d={path} fill={C.series[series[b.si].slot]} opacity={active && !(active.s === b.si && active.i === b.i) ? 0.55 : 1} />
                {/* Trục đã ghi tên hiện tượng thì không ghi lại mã số lên đầu cột */}
                {!hasDiscreteYLabels && (mode === 'print' || bars.length <= 6) && (
                  <text x={x + barW / 2} y={up ? yTop - 3 : yTop + h + 10} textAnchor="middle" fontSize="9.5" fill={C.ink}>
                    {fmt(b.y)}
                  </text>
                )}
              </g>
            );
          })}
        {def.refLine && (
          <g>
            <line x1={M.l} x2={W - M.r} y1={sy(def.refLine.value)} y2={sy(def.refLine.value)} stroke={C.ink} strokeWidth={1} strokeDasharray="4 3" opacity={0.7} />
            <text x={W - M.r - 2} y={sy(def.refLine.value) - 4} textAnchor="end" fontSize="10" fill={C.ink}>
              {def.refLine.label}
            </text>
          </g>
        )}
        {reg && Number.isFinite(reg.slope) && (
          <line x1={sx(xLo)} x2={sx(xHi)} y1={sy(Math.min(y1, Math.max(y0, reg.intercept + reg.slope * xLo)))} y2={sy(Math.min(y1, Math.max(y0, reg.intercept + reg.slope * xHi)))} stroke={C.muted} strokeWidth={1.5} strokeDasharray="6 4" />
        )}
        {!bar &&
          series.map((s, si) => {
            const sorted = [...s.points].sort((a, b) => a.x - b.x || a.trial - b.trial);
            return (
              <g key={s.name}>
                {def.kind === 'line' && sorted.length > 1 && <polyline points={sorted.map((q) => `${sx(q.x)},${sy(q.y)}`).join(' ')} fill="none" stroke={C.series[s.slot]} strokeWidth={2} strokeLinejoin="round" />}
                {s.points.map((q, i) => (
                  <g key={q.trial} {...interact(si, i, `${s.name}, lần đo ${q.trial}: ${xAxisLabel} ${q.xText}, ${yAxisLabel} ${valueLabel(yLabels, q.y)}`)} style={{ outline: 'none' }}>
                    <circle cx={sx(q.x)} cy={sy(q.y)} r={13} fill="transparent" />
                    <Marker slot={s.slot} cx={sx(q.x)} cy={sy(q.y)} color={C.series[s.slot]} surface={C.surface} />
                  </g>
                ))}
              </g>
            );
          })}
        {tip && (
          <g pointerEvents="none">
            {!bar && <line x1={tipX} x2={tipX} y1={M.t} y2={H - M.b} stroke={C.muted} strokeWidth={1} strokeDasharray="2 3" />}
            <g transform={`translate(${Math.max(2, Math.min(W - tipW - 2, tipX - tipW / 2))} ${Math.max(2, sy(tip.y) - tipH - 4)})`}>
              <ChartTip plugin={plugin} rows={tipText} width={tipW} height={tipH} border={C.axis} />
            </g>
          </g>
        )}
      </svg>
      {reg && Number.isFinite(reg.slope) && (
        <figcaption className="mt-0.5 font-mono text-[11px]" style={{ color: C.muted }}>
          Hồi quy: y = {fmt(reg.slope)}·x {reg.intercept < 0 ? '−' : '+'} {fmt(Math.abs(reg.intercept))} · R² = {reg.r2.toLocaleString('vi-VN', { maximumFractionDigits: 4 })}
        </figcaption>
      )}
    </figure>
  );
}

/** Các biểu đồ có dữ liệu của bài */
export function ChartGrid({ plugin, trials, mode = 'screen', limit, skip = 0, empty }: { plugin: LabPluginDef; trials: TrialRecord[]; mode?: 'screen' | 'print'; limit?: number; skip?: number; empty?: string }) {
  const charts = useMemo(() => {
    const defs = plugin.charts?.length
      ? plugin.charts
      : plugin.measurements.slice(0, 1).map((m): ChartDef => ({ id: 'auto', title: `${m.label} theo lần đo`, kind: 'line', x: 'index', y: m.key, xLabel: 'Lần đo', yLabel: m.unit ? `${m.label} (${m.unit})` : m.label }));
    return defs.filter((d) => chartSeries(plugin, trials, d).length > 0).slice(skip, limit === undefined ? undefined : skip + limit);
  }, [plugin, trials, skip, limit]);
  if (!charts.length) return empty ? <p className="text-sm text-slate-400">{empty}</p> : null;
  return (
    <div className={`grid gap-3 ${mode === 'print' ? 'sm:grid-cols-2' : ''}`}>
      {charts.map((d) => (
        <DataChart key={d.id} plugin={plugin} trials={trials} def={d} mode={mode} />
      ))}
    </div>
  );
}
