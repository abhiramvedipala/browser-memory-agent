// Time and cost: replay against the from-scratch agent (measured), and a keystroke-level estimate of
// a person doing the same flow by hand (an estimate, never reported as a measurement).
import type { Recording } from '../recorder/golden.ts';
import { interpolate } from './flows.ts';
import { mean, median, successRate, fmtPct } from './metrics.ts';
import { gridRecords, table } from './report.ts';
import type { BenchRecord } from './run-job.ts';

/** Keystroke-level model operator times in seconds (Card, Moran and Newell, 1980). */
export const KLM = {
  /** K: one keystroke, average non-secretary typist. */
  key: 0.28,
  /** P: point at a target with the mouse. */
  point: 1.1,
  /** B B: press and release the mouse button. */
  click: 0.2,
  /** H: move a hand between keyboard and mouse. */
  home: 0.4,
  /** M: mental preparation before an action. */
  mental: 1.35,
};

/** Page loading and reading the results are left out, so this is a lower bound for a person. */
export function humanSeconds(rec: Recording): number {
  let total = 0;
  for (const s of rec.steps) {
    if (s.action === 'navigate') continue;
    const reach = KLM.mental + KLM.point + KLM.click;
    if (s.action === 'fill') total += reach + 2 * KLM.home + KLM.key * interpolate(s.valueTemplate ?? '', rec.params).length;
    else if (s.action === 'select') total += reach + KLM.point + KLM.click;
    else if (s.action === 'press') total += KLM.mental + KLM.key;
    else total += reach;
  }
  return total;
}

const s2 = (x: number) => (Number.isFinite(x) ? x.toFixed(2) : 'n/a');
const usd = (x: number) => (Number.isFinite(x) ? `$${x.toFixed(4)}` : 'pending');

export function perFlowTable(records: BenchRecord[], recordings: Recording[]): string {
  const grid = gridRecords(records).filter((r) => r.level === 'none' || r.level === 'medium');
  const rows = recordings.map((rec) => {
    const of = (s: string) => grid.filter((r) => r.flowId === rec.flowId && r.strategy === s);
    const replay = of('semantic-minilm');
    // Times of completed replays only: a refused replay is mostly retry waiting.
    const done = replay.filter((r) => r.success);
    const agent = of('scratch-agent');
    const agentCell = (f: () => string) => (agent.length ? f() : 'pending');
    return [
      rec.flowId,
      String(rec.steps.length - 1),
      s2(median(done.map((r) => r.durationMs)) / 1000),
      replay.length ? `${done.length}/${replay.length}` : 'n/a',
      agentCell(() => s2(median(agent.map((r) => r.durationMs)) / 1000)),
      agentCell(() => mean(agent.map((r) => r.agent?.actions ?? 0)).toFixed(1)),
      agentCell(() => Math.round(mean(agent.map((r) => r.llmTokens))).toString()),
      usd(mean(agent.map((r) => r.llmCostUsd))),
      s2(humanSeconds(rec)),
    ];
  });
  return table(['flow', 'steps', 'replay median s (completed)', 'replays completed', 'from-scratch median s', 'from-scratch actions', 'from-scratch tokens', 'from-scratch cost', 'human estimate s (KLM, not measured)'], rows);
}

export function summaryTable(records: BenchRecord[], recordings: Recording[]): string {
  const grid = gridRecords(records).filter((r) => r.level === 'none' || r.level === 'medium');
  const row = (s: string, label: string) => {
    const rs = grid.filter((r) => r.strategy === s);
    if (!rs.length) return [label, 'pending', 'pending', 'pending', 'pending'];
    return [label, s2(median(rs.filter((r) => r.success).map((r) => r.durationMs)) / 1000), String(Math.round(mean(rs.map((r) => r.llmTokens)))), usd(mean(rs.map((r) => r.llmCostUsd))), fmtPct(successRate(rs))];
  };
  const human = median(recordings.map(humanSeconds));
  return table(['how the task is done (none and medium)', 'median s per completed flow', 'LLM tokens per flow', 'LLM cost per flow', 'success'], [
    row('semantic-minilm', 'replay from memory (semantic-minilm)'),
    row('scratch-agent', 'LLM agent from scratch'),
    ['person by hand: keystroke-level ESTIMATE, not measured', s2(human), '0', '$0.0000', 'not measured'],
  ]);
}
