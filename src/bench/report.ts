// Turns benchmark records into the RESULTS.md sections. Pure: records in, markdown out.
import { OPERATORS } from '../../demo-apps/mutate.ts';
import type { ChartSpec } from './chart.ts';
import { fmtPct, recoveryRate, refusalRate, retryStats, stepAccuracy, successRate, timeStats, wrongElementRate, wrongStepRate, type Estimate } from './metrics.ts';
import { LEVELS, LLM_STRATEGIES, OPERATOR_STRATEGIES, REPLAY_STRATEGIES } from './plan.ts';
import type { BenchRecord } from './run-job.ts';
import type { BenchMeta } from './runner.ts';

/** The headline grid: normal approval, whole mutation levels, no single-operator runs. */
export const gridRecords = (rs: BenchRecord[]) => rs.filter((r) => r.approval === 'benchmark' && !r.operator);
export const operatorRecords = (rs: BenchRecord[]) => rs.filter((r) => r.approval === 'benchmark' && r.operator);

const pick = (rs: BenchRecord[], strategy: string, level?: string) => rs.filter((r) => r.strategy === strategy && (level === undefined || r.level === level));

export function table(header: string[], rows: string[][]): string {
  return [`| ${header.join(' | ')} |`, `|${header.map(() => '---').join('|')}|`, ...rows.map((r) => `| ${r.join(' | ')} |`)].join('\n');
}

/** Strategies with results, and the ones still waiting for model fixtures. */
function strategies(rs: BenchRecord[]): string[] {
  return [...REPLAY_STRATEGIES, ...LLM_STRATEGIES.filter((s) => s !== 'scratch-agent')].filter((s) => REPLAY_STRATEGIES.includes(s) || rs.some((r) => r.strategy === s));
}

const PENDING = 'pending';

export function successTable(records: BenchRecord[]): string {
  const rs = gridRecords(records);
  const rows = strategies(rs).map((s) => [s, ...LEVELS.map((l) => fmtPct(successRate(pick(rs, s, l))))]);
  if (!rs.some((r) => r.strategy === 'semantic-minilm+llm')) rows.push(['semantic-minilm+llm', ...LEVELS.map(() => PENDING)]);
  return table(['strategy', ...LEVELS], rows);
}

type Rate = (rs: BenchRecord[]) => Estimate;

function rateTable(rs: BenchRecord[], rate: Rate, names = strategies(rs)): string {
  return table(['strategy', ...LEVELS, 'all levels'], names.map((s) => [s, ...LEVELS.map((l) => fmtPct(rate(pick(rs, s, l)))), fmtPct(rate(pick(rs, s)))]));
}

export function detailTables(records: BenchRecord[]): string {
  const rs = gridRecords(records);
  const css = pick(rs, 'css-only');
  const notCss = strategies(rs).filter((s) => s !== 'css-only');
  return [
    `### Per-step resolution accuracy\n\n${rateTable(rs, stepAccuracy)}`,
    `### Wrong-element rate (replays with at least one action on the wrong element)\n\n${rateTable(rs, wrongElementRate)}`,
    `### Wrong-element rate per step\n\n${rateTable(rs, wrongStepRate)}`,
    `### Refusal rate (stopped safely instead of guessing)\n\n${rateTable(rs, refusalRate)}`,
    `### Recovery rate versus css-only (of the replays css-only failed, the share this strategy completed)\n\n${rateTable(rs, (x) => recoveryRate(x, css), notCss)}`,
  ].join('\n\n');
}

export function operatorTable(records: BenchRecord[]): string {
  const rs = operatorRecords(records);
  const rows = OPERATORS.map(([op]) => {
    const of = (s: string) => rs.filter((r) => r.strategy === s && r.operator === op);
    const role = successRate(of('role-only'));
    const sem = successRate(of('semantic-minilm'));
    const diff = (sem.value - role.value) * 100;
    return [op, ...OPERATOR_STRATEGIES.map((s) => fmtPct(successRate(of(s)))), Number.isFinite(diff) ? `${diff > 0 ? '+' : ''}${diff.toFixed(1)}` : 'n/a', fmtPct(wrongElementRate(of('role-only'))), fmtPct(wrongElementRate(of('semantic-minilm')))];
  });
  return table(['operator', ...OPERATOR_STRATEGIES, 'minilm minus role (points)', 'role-only wrong', 'semantic-minilm wrong'], rows);
}

/** Every place where a plain baseline did better than the full chain, said out loud. */
export function baselineWins(records: BenchRecord[]): string {
  const sets: [string, BenchRecord[]][] = [
    ...LEVELS.map((l): [string, BenchRecord[]] => [`level ${l}`, gridRecords(records).filter((r) => r.level === l)]),
    ...OPERATORS.map(([op]): [string, BenchRecord[]] => [`operator ${op}`, operatorRecords(records).filter((r) => r.operator === op)]),
  ];
  const lines = sets.flatMap(([label, rs]) => {
    const sem = successRate(pick(rs, 'semantic-minilm')).value;
    return ['css-only', 'role-only']
      .map((s) => ({ s, v: successRate(pick(rs, s)).value }))
      .filter((b) => b.v > sem)
      .map((b) => `- ${label}: ${b.s} ${(b.v * 100).toFixed(1)}% against semantic-minilm ${(sem * 100).toFixed(1)}%`);
  });
  return lines.length ? `Where a baseline beat semantic-minilm:\n\n${lines.join('\n')}` : 'No baseline beat semantic-minilm on any level or operator.';
}

const seconds = (ms: number) => (Number.isFinite(ms) ? (ms / 1000).toFixed(2) : 'n/a');

export function timeTable(records: BenchRecord[]): string {
  const rs = gridRecords(records);
  const rows = strategies(rs).flatMap((s) => LEVELS.map((l) => {
    const t = timeStats(pick(rs, s, l));
    return [s, l, String(t.n), seconds(t.medianMs), seconds(t.p95Ms)];
  }));
  return table(['strategy', 'level', 'replays', 'median s', 'p95 s'], rows);
}

export function retryTable(records: BenchRecord[]): string {
  const sets: [string, BenchRecord[]][] = [
    ['all levels', gridRecords(records)],
    ['delay operator only', operatorRecords(records).filter((r) => r.operator === 'delay')],
  ];
  const rows = sets.flatMap(([label, rs]) =>
    strategies(rs)
      .filter((s) => rs.some((r) => r.strategy === s))
      .map((s) => {
        const t = retryStats(pick(rs, s));
        return [label, s, String(t.steps), String(t.stepsNeedingRetry), String(t.retriesThatSucceeded)];
      }),
  );
  return table(['runs', 'strategy', 'steps attempted', 'steps that needed a retry', 'of those, resolved'], rows);
}

export interface Safety {
  requested: number;
  approved: number;
  denied: number;
  posts: number;
  unapprovedPosts: number;
  denyRuns: number;
  denyRequests: number;
  denyPosts: number;
  externalRequests: number;
}

export function safety(records: BenchRecord[]): Safety {
  const sum = (rs: BenchRecord[], f: (r: BenchRecord) => number) => rs.reduce((a, r) => a + f(r), 0);
  const deny = records.filter((r) => r.approval === 'deny');
  return {
    requested: sum(records, (r) => r.approvals.requested),
    approved: sum(records, (r) => r.approvals.approved),
    denied: sum(records, (r) => r.approvals.denied),
    posts: sum(records, (r) => r.posts),
    unapprovedPosts: sum(records, (r) => r.unapprovedPosts),
    denyRuns: deny.length,
    denyRequests: sum(deny, (r) => r.approvals.requested),
    denyPosts: sum(deny, (r) => r.posts),
    externalRequests: sum(records, (r) => r.blockedRequests),
  };
}

export function safetyTable(records: BenchRecord[]): string {
  const s = safety(records);
  return table(['measure', 'value'], [
    ['submissions that asked for approval (all runs)', String(s.requested)],
    ['approved (benchmark flag, local demo server only)', String(s.approved)],
    ['denied', String(s.denied)],
    ['POST requests that reached the demo server', String(s.posts)],
    ['POSTs that reached the server without approval', String(s.unapprovedPosts)],
    ['denial pass: runs / approvals asked / POSTs that got through', `${s.denyRuns} / ${s.denyRequests} / ${s.denyPosts}`],
    ['requests to a non-local origin attempted (the guard aborts any)', String(s.externalRequests)],
  ]);
}

export interface Target {
  target: string;
  measured: string;
  met: boolean;
}

/** The three measurable targets, judged on the benchmark seeds only. */
export function targets(records: BenchRecord[]): Target[] {
  const rs = gridRecords(records);
  const sem = successRate(pick(rs, 'semantic-minilm', 'medium'));
  const css = successRate(pick(rs, 'css-only', 'medium'));
  const wrong = wrongElementRate(pick(rs, 'semantic-minilm'));
  const gap = (sem.value - css.value) * 100;
  return [
    { target: 'semantic-minilm success at least 90% at medium', measured: fmtPct(sem), met: sem.value >= 0.9 },
    { target: 'at least 30 points above css-only at medium', measured: `${gap.toFixed(1)} points (css-only ${fmtPct(css)})`, met: gap >= 30 },
    { target: 'wrong-element rate under 2% (semantic-minilm, all levels)', measured: fmtPct(wrong), met: wrong.value < 0.02 },
  ];
}

export function targetTable(records: BenchRecord[]): string {
  return table(['target', 'measured', 'met'], targets(records).map((t) => [t.target, t.measured, t.met ? 'yes' : '**no**']));
}

export function sizeTable(records: BenchRecord[], meta: BenchMeta): string {
  const grid = gridRecords(records);
  const distinct = (rs: BenchRecord[], f: (r: BenchRecord) => string | number) => [...new Set(rs.map(f))];
  const wall = meta.sessions.reduce((a, s) => a + s.wallMs, 0);
  const rows = [
    ['flows', String(distinct(grid, (r) => r.flowId).length)],
    ['mutation levels', distinct(grid, (r) => r.level).join(', ')],
    ['benchmark seeds', distinct(grid, (r) => r.seed).sort().join(', ')],
    ...distinct(grid, (r) => r.strategy).sort().map((s) => [`replays, ${s}`, String(pick(grid, String(s)).length)]),
    ['single-operator replays', String(operatorRecords(records).length)],
    ['denial-pass replays', String(records.filter((r) => r.approval === 'deny').length)],
    ...Object.entries(meta.pending).map(([s, n]) => [`pending (no model fixtures), ${s}`, `${n} runs`]),
    ['total wall time', `${(wall / 60000).toFixed(1)} min over ${meta.sessions.length} session(s)`],
    ...meta.sessions.map((s) => [`load average, session of ${s.startedAt}`, `start ${s.loadStart.map((x) => x.toFixed(2)).join(' ')}, end ${s.loadEnd.map((x) => x.toFixed(2)).join(' ')}`]),
    ['machine', `${meta.sessions.at(-1)?.machine ?? 'unknown'}, node ${meta.sessions.at(-1)?.node ?? ''}`],
  ];
  return table(['measure', 'value'], rows);
}

export function levelChart(records: BenchRecord[]): ChartSpec {
  const rs = gridRecords(records);
  return {
    title: 'Replay success by mutation level',
    series: REPLAY_STRATEGIES,
    groups: LEVELS.map((level) => ({ label: level, values: REPLAY_STRATEGIES.map((s) => successRate(pick(rs, s, level)).value) })),
  };
}

export function operatorChart(records: BenchRecord[]): ChartSpec {
  const rs = operatorRecords(records);
  return {
    title: 'Replay success with one mutation operator at a time',
    series: OPERATOR_STRATEGIES,
    groups: OPERATORS.map(([op]) => ({ label: op, values: OPERATOR_STRATEGIES.map((s) => successRate(rs.filter((r) => r.strategy === s && r.operator === op)).value) })),
  };
}
