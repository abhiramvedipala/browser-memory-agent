import { describe, expect, it } from 'vitest';
import { groupedBarChart } from '../src/bench/chart.ts';
import { baselineWins, levelChart, operatorTable, safety, successTable, targets } from '../src/bench/report.ts';
import type { BenchRecord } from '../src/bench/run-job.ts';

function rec(strategy: string, level: string, success: boolean, extra: Partial<BenchRecord> = {}): BenchRecord {
  return {
    flowId: 'f', app: 'a', strategy, level, seed: 100, success, steps: [], durationMs: 1000, llmTokens: 0, llmCostUsd: 0,
    approval: 'benchmark', runId: 'r', status: 'success', approvals: { requested: 1, approved: 1, denied: 0 }, posts: 1, unapprovedPosts: 0, blockedRequests: 0,
    ...extra,
  };
}

const records = [
  rec('semantic-minilm', 'medium', true),
  rec('css-only', 'medium', false),
  rec('semantic-minilm', 'none', true, { approval: 'deny', approvals: { requested: 1, approved: 0, denied: 1 }, posts: 0 }),
  rec('role-only', 'op', true, { operator: 'synonyms' }),
  rec('semantic-minilm', 'op', false, { operator: 'synonyms' }),
];

describe('benchmark report', () => {
  it('keeps single-operator and denial runs out of the headline grid, and shows LLM rows as pending', () => {
    const t = successTable(records);
    expect(t).toContain('| semantic-minilm | n/a | n/a | 100.0% [100.0, 100.0] | n/a |');
    expect(t).toContain('| semantic-minilm+llm | pending |');
  });

  it('reports the difference to role-only per operator, including when it is negative', () => {
    expect(operatorTable(records)).toMatch(/\| synonyms \|.*\| -100\.0 \|/);
  });

  it('names every baseline that beats the full chain', () => {
    expect(baselineWins(records)).toContain('- operator synonyms: role-only 100.0% against semantic-minilm 0.0%');
    expect(baselineWins(records)).not.toContain('level medium');
  });

  it('judges each target from the measured value', () => {
    expect(targets(records).map((t) => t.met)).toEqual([true, true, true]);
    expect(targets([rec('semantic-minilm', 'medium', false), rec('css-only', 'medium', false)]).map((t) => t.met)).toEqual([false, false, true]);
  });

  it('counts approvals and the denial pass', () => {
    expect(safety(records)).toMatchObject({ requested: 5, approved: 4, denied: 1, unapprovedPosts: 0, denyRuns: 1, denyPosts: 0 });
  });

  it('draws one labelled bar per strategy and level, n/a without data', () => {
    const svg = groupedBarChart(levelChart(records));
    expect(svg.startsWith('<svg')).toBe(true);
    expect(svg.match(/<path /g)).toHaveLength(1);
    expect(svg.match(/>n\/a</g)).toHaveLength(14);
    expect(svg).toContain('>100%<');
  });
});
