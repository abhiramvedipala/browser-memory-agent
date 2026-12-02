// The "no memory" baseline: an LLM agent that gets only the task sentence and page tools, and works
// out every click again on every run. Same guarded browser context and approval gate as replay.
import { randomUUID } from 'node:crypto';
import { join } from 'node:path';
import type { Browser, Page } from 'playwright';
import { RUNS_DIR } from '../config.ts';
import { DEFAULT_MODEL, type LlmClient } from '../llm/client.ts';
import type { ContentBlock, LlmMessage } from '../llm/types.ts';
import type { Store } from '../memory/store.ts';
import type { Action } from '../memory/types.ts';
import { installPageScript } from '../recorder/page-script.ts';
import { candidateLocator } from '../replay/candidates.ts';
import { gateStep, needsApproval, readFormInfo, type ApprovalProvider } from '../replay/approval.ts';
import { Allowlist } from '../safety/allowlist.ts';
import { newGuardedContext } from '../safety/guard.ts';
import { snapshotPage } from './snapshot.ts';
import { AGENT_SYSTEM, AGENT_TOOLS } from './tools.ts';

export interface ScratchOptions {
  llm: LlmClient;
  store: Store;
  browser: Browser;
  /** Origin of the demo server. Must pass the allowlist. */
  base: string;
  /** The task sentence, with parameters filled in. */
  task: string;
  startPath: string;
  /** Run rows hang off a workflow; its steps are never shown to the agent. */
  workflowId: number;
  approval: ApprovalProvider;
  mutationLevel?: string;
  seed?: number;
  sid?: string;
  model?: string;
  maxSteps?: number;
  maxTokens?: number;
  runsDir?: string;
}

export type ScratchStatus = 'done' | 'step_limit' | 'token_limit' | 'denied';

export interface ScratchResult {
  runId: string;
  sid: string;
  status: ScratchStatus;
  /** Model turns taken. */
  turns: number;
  /** Page actions performed (snapshots are not actions). */
  actions: number;
  inputTokens: number;
  outputTokens: number;
  costUsd: number;
  /** Time the original live model calls took, also when replayed from fixtures. */
  llmLatencyMs: number;
  durationMs: number;
  blockedRequests: string[];
}

export const MAX_STEPS = 25;
export const MAX_TOKENS = 80_000;
const MAX_REPLY_TOKENS = 500;
const ACTION_TIMEOUT_MS = 5000;
const OLD_SNAPSHOT = '(older snapshot removed)';
const ELEMENTS = '\nElements:\n';

class Denied extends Error {}

/** Keep only the newest snapshot in the history: old element numbers are useless and cost tokens. */
export function trimHistory(messages: LlmMessage[]): void {
  let kept = false;
  for (let i = messages.length - 1; i >= 0; i--) {
    const m = messages[i]!;
    if (typeof m.content === 'string') {
      if (!m.content.includes(ELEMENTS)) continue;
      if (kept) m.content = `${m.content.slice(0, m.content.indexOf('\n\n'))}\n\n${OLD_SNAPSHOT}`;
      kept = true;
    } else {
      for (const b of [...m.content].reverse()) {
        if (b.type !== 'tool_result' || !b.content.includes(ELEMENTS)) continue;
        if (kept) b.content = OLD_SNAPSHOT;
        kept = true;
      }
    }
  }
}

export async function runScratchAgent(o: ScratchOptions): Promise<ScratchResult> {
  const port = Number(new URL(o.base).port || 80);
  const allowlist = new Allowlist({ ports: [port] });
  allowlist.assert(o.base);
  const maxSteps = o.maxSteps ?? MAX_STEPS;
  const maxTokens = o.maxTokens ?? MAX_TOKENS;
  const sid = o.sid ?? randomUUID();
  const level = o.mutationLevel ?? 'none';
  const seed = o.seed ?? 0;
  const run = o.store.startRun({ workflowId: o.workflowId, strategy: 'scratch-agent', mutationLevel: level, seed });
  const runDir = join(o.runsDir ?? RUNS_DIR, run.id);
  const started = Date.now();
  const total = { turns: 0, actions: 0, inputTokens: 0, outputTokens: 0, costUsd: 0, llmLatencyMs: 0 };
  let status: ScratchStatus = 'step_limit';
  let finished = false;

  const { context, stats } = await newGuardedContext(o.browser, allowlist);
  try {
    await context.addCookies([{ name: 'bma_sid', value: sid, url: o.base }]);
    await installPageScript(context);
    const page = await context.newPage();
    await page.goto(`${o.base}${o.startPath}${level === 'none' ? '' : `?mut=${level}&seed=${seed}`}`);

    const messages: LlmMessage[] = [{ role: 'user', content: `Task: ${o.task}\n\n${await snapshotPage(page)}` }];
    while (total.turns < maxSteps) {
      if (total.inputTokens + total.outputTokens >= maxTokens) {
        status = 'token_limit';
        break;
      }
      const res = await o.llm.complete('scratch_agent', { model: o.model ?? DEFAULT_MODEL, max_tokens: MAX_REPLY_TOKENS, system: AGENT_SYSTEM, tools: AGENT_TOOLS, messages });
      total.turns++;
      total.inputTokens += res.inputTokens;
      total.outputTokens += res.outputTokens;
      total.costUsd += res.costUsd;
      total.llmLatencyMs += res.latencyMs;
      const calls = res.content.filter((b) => b.type === 'tool_use');
      if (calls.length === 0) {
        status = 'done';
        break;
      }
      messages.push({ role: 'assistant', content: res.content });
      // All calls of one turn refer to the same snapshot, so a new one is taken only after the last.
      const results: ContentBlock[] = [];
      for (const [i, call] of calls.entries()) {
        let reply = 'ok';
        try {
          if (call.name !== 'snapshot') {
            await perform(page, call.name, call.input, { o, runId: run.id, runDir, stepIdx: total.actions });
            o.store.addRunStep({ runId: run.id, idx: total.actions++, strategyUsed: 'llm', chosen: { tool: call.name, ...call.input } });
          }
        } catch (e) {
          if (e instanceof Denied) throw e;
          reply = `error: ${(e as Error).message.split('\n')[0]}`;
        }
        if (i === calls.length - 1) reply = `${reply}\n${await snapshotPage(page)}`;
        results.push({ type: 'tool_result', tool_use_id: call.id, content: reply });
      }
      messages.push({ role: 'user', content: results });
      trimHistory(messages);
    }
    finished = true;
  } catch (e) {
    if (!(e instanceof Denied)) throw e;
    status = 'denied';
    finished = true;
  } finally {
    const runStatus = !finished ? 'failed' : status === 'done' ? 'success' : status === 'denied' ? 'denied' : 'failed';
    o.store.finishRun(run.id, runStatus, Date.now() - started);
    await context.close().catch(() => undefined);
  }
  return { runId: run.id, sid, status, ...total, durationMs: Date.now() - started, blockedRequests: stats.blocked };
}

async function perform(
  page: Page,
  name: string,
  input: Record<string, unknown>,
  ctx: { o: ScratchOptions; runId: string; runDir: string; stepIdx: number },
): Promise<void> {
  if (!['click', 'fill', 'select', 'press'].includes(name)) throw new Error(`unknown tool ${name}`);
  const handle = await candidateLocator(page, { idx: Number(input.element) })
    .elementHandle({ timeout: 500 })
    .catch(() => null);
  if (!handle) throw new Error(`no element ${String(input.element)} on this page; take a new snapshot`);
  const value = String(input.value ?? '');
  const key = name === 'press' ? String(input.key ?? 'Enter') : null;

  if (name === 'click' || name === 'press') {
    if (needsApproval(name as Action, key, await readFormInfo(handle))) {
      const gate = await gateStep({ page, store: ctx.o.store, runId: ctx.runId, stepIdx: ctx.stepIdx, action: name as Action, handle, provider: ctx.o.approval, runDir: ctx.runDir });
      if (gate.decision !== 'approved') throw new Denied(`approval ${gate.decision}`);
    }
  }
  const opts = { timeout: ACTION_TIMEOUT_MS };
  if (name === 'click') await handle.click(opts);
  else if (name === 'fill') await handle.fill(value, opts);
  else if (name === 'press') await handle.press(key!, opts);
  else await handle.selectOption({ label: value }, { timeout: 1000 }).catch(() => handle.selectOption({ value }, opts));
  await page.waitForLoadState('load', { timeout: ACTION_TIMEOUT_MS }).catch(() => undefined);
}
