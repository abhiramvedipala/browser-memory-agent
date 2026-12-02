import { describe, expect, it } from 'vitest';
import { KLM, humanSeconds, perFlowTable, summaryTable } from '../src/bench/cost.ts';
import { loadRecordings } from '../src/bench/recordings.ts';
import type { BenchRecord } from '../src/bench/run-job.ts';
import type { Recording } from '../src/recorder/golden.ts';

const recordings = loadRecordings();

describe('keystroke-level estimate', () => {
  it('adds operator times for a click and a typed field and skips navigation', () => {
    const rec = { params: { q: 'abcd' }, steps: [{ action: 'navigate' }, { action: 'click' }, { action: 'fill', valueTemplate: '{{q}}' }] } as unknown as Recording;
    const reach = KLM.mental + KLM.point + KLM.click;
    expect(humanSeconds(rec)).toBeCloseTo(reach + reach + 2 * KLM.home + 4 * KLM.key, 10);
  });

  it('is positive for every golden flow and labelled as an estimate', () => {
    expect(recordings.every((r) => humanSeconds(r) > 0)).toBe(true);
    expect(summaryTable([], recordings)).toContain('ESTIMATE, not measured');
  });

  it('times completed replays only and counts how many completed', () => {
    const run = (success: boolean, durationMs: number) => ({ flowId: recordings[0]!.flowId, strategy: 'semantic-minilm', level: 'none', approval: 'benchmark', success, durationMs, llmTokens: 0, llmCostUsd: 0 }) as unknown as BenchRecord;
    expect(perFlowTable([run(true, 500), run(false, 9000)], recordings)).toContain('| 0.50 | 1/2 |');
  });

  it('marks from-scratch columns as pending while that agent has no runs', () => {
    const table = perFlowTable([], recordings);
    expect(table.split('\n')).toHaveLength(2 + recordings.length);
    expect(table).toContain('| pending | pending | pending | pending |');
  });
});
