import { describe, expect, it } from 'vitest';
import { OPERATORS } from '../demo-apps/mutate.ts';
import { BENCH_SEEDS, REPLAY_STRATEGIES, jobKey, mutationParam, planJobs } from '../src/bench/plan.ts';

const flowIds = Array.from({ length: 20 }, (_, i) => `f${i}`);

describe('benchmark plan', () => {
  it('is 20 flows x 4 levels x 3 seeds per replay strategy', () => {
    const jobs = planJobs({ flowIds, strategies: REPLAY_STRATEGIES });
    expect(jobs).toHaveLength(4 * 240);
    expect(new Set(jobs.map(jobKey)).size).toBe(jobs.length);
  });

  it('never uses a tuning seed', () => {
    expect(BENCH_SEEDS.every((s) => s >= 100)).toBe(true);
  });

  it('runs the from-scratch agent on 20 flows x none and medium x one seed', () => {
    const jobs = planJobs({ flowIds, strategies: ['scratch-agent'] });
    expect(jobs).toHaveLength(40);
    expect(new Set(jobs.map((j) => j.level))).toEqual(new Set(['none', 'medium']));
  });

  it('adds single-operator runs for the compared strategies and denial checks', () => {
    const jobs = planJobs({ flowIds, strategies: ['role-only', 'semantic-hash'], levels: ['none'], operators: true, denyFlowIds: ['f1'] });
    expect(jobs.filter((j) => j.operator)).toHaveLength(OPERATORS.length * 20 * 3);
    expect(jobs.filter((j) => j.approval === 'deny')).toHaveLength(1);
    expect(mutationParam(jobs.find((j) => j.operator === 'delay')!)).toBe('op:delay');
  });
});
