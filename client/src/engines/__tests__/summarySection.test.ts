/**
 * Kiểm thử mục "Cách tính chi tiết": bài không có dòng tính sẵn nào thì không dựng cả mục (không còn khung rỗng).
 */
import { createElement, type ReactNode } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { BUILTIN_PLUGINS } from '../../plugins/pluginRegistry';
import type { LabPluginDef, TrialRecord } from '../../types/lab';
import { SummaryPanel } from '../../components/LessonPanels';

const lesson = vi.hoisted(() => ({ state: { plugin: undefined as unknown, trials: [] as unknown[] } }));
vi.mock('dexie', () => import('./helpers/memoryDexie'));
vi.mock('../../store/useLabStore', () => ({ useLabStore: <T,>(pick: (s: typeof lesson.state) => T): T => pick(lesson.state) }));

const trialsOf = (plugin: LabPluginDef, values: Record<string, number>): TrialRecord[] => {
  const params = Object.fromEntries(plugin.params.map((p) => [p.key, p.default]));
  return Array.from({ length: plugin.minTrials }, (_, i) => ({ index: i + 1, params, values, at: i }));
};
const wrap = (body: ReactNode): ReactNode => createElement('details', null, createElement('summary', null, 'Cách tính chi tiết'), body);
const render = (solverId: string, values: Record<string, number>): string => {
  const plugin = BUILTIN_PLUGINS.find((p) => p.solverId === solverId) as LabPluginDef;
  lesson.state = { plugin, trials: trialsOf(plugin, values) };
  return renderToStaticMarkup(createElement(SummaryPanel, { wrap }));
};

describe('mục "Cách tính chi tiết"', () => {
  it('bài không có dòng tính sẵn → không có mục', () => {
    expect(render('enthalpy-multi', { dT: 25.9 })).toBe('');
  });

  it('bài có dòng tính sẵn → mục hiện cùng nội dung', () => {
    const out = render('photogate-mc964', { s: 50, t: 0.64 });
    expect(out).toContain('Cách tính chi tiết');
    expect(out).toContain('Máy tính sẵn giúp em');
  });
});
