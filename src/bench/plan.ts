// Which replays the benchmark runs. Pure, so the size of the benchmark is unit-testable.
import { OPERATORS } from '../../demo-apps/mutate.ts';

export interface Job {
  flowId: string;
  strategy: string;
  /** none | light | medium | heavy | op (single operator) */
  level: string;
  seed: number;
  operator?: string;
  /** deny = the approval-gate check: every submission is refused and none may reach the server. */
  approval: 'benchmark' | 'deny';
}

/** Thresholds were tuned on seeds 0-2 (D13, D14); the benchmark only ever uses these. */
export const BENCH_SEEDS = [100, 101, 102];
export const LEVELS = ['none', 'light', 'medium', 'heavy'];
export const REPLAY_STRATEGIES = ['css-only', 'role-only', 'semantic-hash', 'semantic-minilm'];
export const LLM_STRATEGIES = ['semantic-minilm+llm', 'scratch-agent'];
/** Strategies compared operator by operator. */
export const OPERATOR_STRATEGIES = ['css-only', 'role-only', 'semantic-minilm'];
export const SCRATCH_LEVELS = ['none', 'medium'];

export function jobKey(j: Job): string {
  return [j.strategy, j.flowId, j.level, j.operator ?? '', j.seed, j.approval].join('|');
}

/** The mut= value the demo server understands. */
export function mutationParam(j: Job): string {
  return j.operator ? `op:${j.operator}` : j.level;
}

export interface PlanOptions {
  flowIds: string[];
  strategies: string[];
  levels?: string[];
  seeds?: number[];
  operators?: boolean;
  /** Flows checked once with every approval denied. */
  denyFlowIds?: string[];
}

export function planJobs(o: PlanOptions): Job[] {
  const seeds = o.seeds ?? BENCH_SEEDS;
  const jobs: Job[] = [];
  for (const strategy of o.strategies) {
    const scratch = strategy === 'scratch-agent';
    for (const flowId of o.flowIds) {
      for (const level of scratch ? SCRATCH_LEVELS : (o.levels ?? LEVELS)) {
        for (const seed of scratch ? seeds.slice(0, 1) : seeds) jobs.push({ flowId, strategy, level, seed, approval: 'benchmark' });
      }
    }
  }
  if (o.operators) {
    for (const strategy of OPERATOR_STRATEGIES.filter((s) => o.strategies.includes(s))) {
      for (const [operator] of OPERATORS) {
        for (const flowId of o.flowIds) for (const seed of seeds) jobs.push({ flowId, strategy, level: 'op', operator, seed, approval: 'benchmark' });
      }
    }
  }
  for (const flowId of o.denyFlowIds ?? []) jobs.push({ flowId, strategy: 'semantic-hash', level: 'none', seed: seeds[0]!, approval: 'deny' });
  return jobs;
}
