// Runs one benchmark job and scores it. Success comes from the server's own state; step correctness
// from the hidden ground-truth id, read through the replay engine's observe hook.
import { randomUUID } from 'node:crypto';
import { join, relative } from 'node:path';
import type { Browser } from 'playwright';
import type { DemoServer } from '../../demo-apps/server.ts';
import { ROOT } from '../config.ts';
import type { Store } from '../memory/store.ts';
import type { Workflow } from '../memory/types.ts';
import { DenyAllProvider, benchmarkApproval } from '../replay/approval.ts';
import { replayWorkflow, type ReplaySummary, type StepResult } from '../replay/engine.ts';
import type { LlmPick } from '../resolver/chain.ts';
import { Allowlist } from '../safety/allowlist.ts';
import { evaluateSuccess, fetchState, type Flow } from './flows.ts';
import type { ReplayRecord, StepOutcome } from './metrics.ts';
import { mutationParam, type Job } from './plan.ts';
import { benchIdOf, judge } from './scorer.ts';

export interface Failure {
  stepIdx: number;
  kind: 'wrong' | 'refused' | 'error';
  strategyUsed: string;
  expectedId: string | null;
  chosenId: string | null;
  chosenName: string | null;
  score: number | null;
  margin: number | null;
  error: string | null;
  /** Relative to the repository root. */
  screenshot: string | null;
}

export interface BenchRecord extends ReplayRecord {
  approval: Job['approval'];
  runId: string;
  status: string;
  approvals: { requested: number; approved: number; denied: number };
  /** POST requests that reached the demo server, and how many of them no approval covers. */
  posts: number;
  unapprovedPosts: number;
  /** Requests to a non-local origin; the route guard aborts them. */
  blockedRequests: number;
  failure?: Failure;
  /** From-scratch agent only. */
  agent?: { turns: number; actions: number };
}

export interface JobContext {
  store: Store;
  browser: Browser;
  srv: DemoServer;
  flow: Flow;
  workflow: Workflow;
  groundTruth: (string | null)[];
  runsDir: string;
  llmPick?: LlmPick;
}

interface Chosen {
  id: string | null;
  name: string | null;
}

/** Turn the engine's step results into scored outcomes. Navigation steps resolve nothing and are skipped. */
export function scoreSteps(results: StepResult[], chosen: Map<number, Chosen>, groundTruth: (string | null)[], root = ROOT): { steps: StepOutcome[]; failure?: Failure } {
  const steps: StepOutcome[] = [];
  let failure: Failure | undefined;
  for (const r of results) {
    if (r.action === 'navigate') continue;
    const pick = chosen.get(r.idx);
    const expected = groundTruth[r.idx] ?? null;
    let kind: StepOutcome['kind'];
    if (pick && judge(pick.id, expected) === 'wrong') kind = 'wrong';
    else if (r.ok) kind = 'correct';
    else if (r.error?.startsWith('refused')) kind = 'refused';
    else if (r.error?.startsWith('approval')) kind = 'correct';
    else kind = 'error';
    steps.push({ idx: r.idx, kind, strategyUsed: r.strategyUsed, retries: r.retries });
    if (kind !== 'correct' && !failure) {
      failure = {
        stepIdx: r.idx,
        kind,
        strategyUsed: r.strategyUsed,
        expectedId: expected,
        chosenId: pick?.id ?? null,
        chosenName: pick?.name ?? null,
        score: r.score,
        margin: r.margin,
        error: r.error ?? null,
        screenshot: r.screenshotPath ? relative(root, r.screenshotPath) : null,
      };
    }
  }
  return { steps, failure };
}

export async function runReplayJob(job: Job, ctx: JobContext): Promise<BenchRecord> {
  const sid = randomUUID();
  const runId = randomUUID();
  const chosen = new Map<number, Chosen>();
  const allowlist = new Allowlist({ ports: [ctx.srv.port] });
  let summary: ReplaySummary | undefined;
  let crash: string | undefined;
  const started = Date.now();
  try {
    summary = await replayWorkflow(ctx.workflow, {
      store: ctx.store,
      browser: ctx.browser,
      base: ctx.srv.url,
      strategy: job.strategy,
      mutationLevel: mutationParam(job),
      seed: job.seed,
      sid,
      runId,
      runsDir: ctx.runsDir,
      llmPick: ctx.llmPick,
      approval: job.approval === 'deny' ? new DenyAllProvider() : benchmarkApproval(`${ctx.srv.url}/`, allowlist),
      observe: async (o) => {
        chosen.set(o.idx, { id: await benchIdOf(o.handle), name: o.resolution.candidate?.accessibleName ?? null });
      },
    });
  } catch (e) {
    if ((e as Error).name === 'MissingFixtureError') throw e;
    crash = (e as Error).message.split('\n')[0];
  }
  const results = summary?.steps ?? [{ idx: Math.max(0, ...chosen.keys()), action: 'error', ok: false, strategyUsed: 'none', retries: 0, score: null, margin: null, error: crash } satisfies StepResult];
  const { steps, failure } = scoreSteps(results, chosen, ctx.groundTruth);
  if (failure?.kind === 'refused' && !failure.screenshot) failure.screenshot = relative(ROOT, join(ctx.runsDir, runId, `step-${failure.stepIdx}.png`));
  const state = await fetchState(ctx.srv.url, sid);
  const approvals = ctx.store.listApprovals(runId);
  const approved = approvals.filter((a) => a.decision === 'approved').length;
  const posts = ctx.srv.log.filter((l) => l.sid === sid && l.method === 'POST').length;
  ctx.srv.sessions.delete(sid);
  return {
    flowId: job.flowId,
    app: ctx.flow.app,
    strategy: job.strategy,
    level: job.level,
    seed: job.seed,
    ...(job.operator ? { operator: job.operator } : {}),
    approval: job.approval,
    runId,
    status: summary?.status ?? 'error',
    success: evaluateSuccess(ctx.flow, state),
    steps,
    durationMs: summary?.durationMs ?? Date.now() - started,
    llmTokens: 0,
    llmCostUsd: 0,
    approvals: { requested: approvals.length, approved, denied: approvals.length - approved },
    posts,
    unapprovedPosts: Math.max(0, posts - approved),
    blockedRequests: summary?.blockedRequests.length ?? 0,
    ...(failure ? { failure } : {}),
  };
}
