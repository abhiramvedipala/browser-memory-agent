// One from-scratch agent run, scored by the same server-side success check as replay.
import { runScratchAgent } from '../agent/scratch.ts';
import { llmMode, type LlmClient } from '../llm/client.ts';
import { benchmarkApproval } from '../replay/approval.ts';
import { Allowlist } from '../safety/allowlist.ts';
import { evaluateSuccess, fetchState, taskSentence } from './flows.ts';
import { mutationParam, type Job } from './plan.ts';
import type { BenchRecord, JobContext } from './run-job.ts';

export async function runScratchJob(job: Job, ctx: JobContext, llm: LlmClient): Promise<BenchRecord> {
  const res = await runScratchAgent({
    llm,
    store: ctx.store,
    browser: ctx.browser,
    base: ctx.srv.url,
    task: taskSentence(ctx.flow),
    startPath: ctx.flow.startUrl,
    workflowId: ctx.workflow.id,
    mutationLevel: mutationParam(job),
    seed: job.seed,
    runsDir: ctx.runsDir,
    approval: benchmarkApproval(`${ctx.srv.url}/`, new Allowlist({ ports: [ctx.srv.port] })),
  });
  const state = await fetchState(ctx.srv.url, res.sid);
  const approvals = ctx.store.listApprovals(res.runId);
  const approved = approvals.filter((a) => a.decision === 'approved').length;
  const posts = ctx.srv.log.filter((l) => l.sid === res.sid && l.method === 'POST').length;
  ctx.srv.sessions.delete(res.sid);
  return {
    flowId: job.flowId,
    app: ctx.flow.app,
    strategy: job.strategy,
    level: job.level,
    seed: job.seed,
    approval: job.approval,
    runId: res.runId,
    status: res.status,
    success: evaluateSuccess(ctx.flow, state),
    steps: [],
    // Replayed fixtures answer instantly, so the recorded model time is added back.
    durationMs: res.durationMs + (llmMode() === 'replay' ? res.llmLatencyMs : 0),
    llmTokens: res.inputTokens + res.outputTokens,
    llmCostUsd: res.costUsd,
    approvals: { requested: approvals.length, approved, denied: approvals.length - approved },
    posts,
    unapprovedPosts: Math.max(0, posts - approved),
    blockedRequests: res.blockedRequests.length,
    agent: { turns: res.turns, actions: res.actions },
  };
}
