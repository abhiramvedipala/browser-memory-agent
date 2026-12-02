import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { chromium, type Browser } from 'playwright';
import { allApps } from '../demo-apps/apps/index.ts';
import { mutate } from '../demo-apps/mutate.ts';
import { startDemoServer, type DemoServer } from '../demo-apps/server.ts';
import { runScratchAgent, trimHistory, type ScratchOptions } from '../src/agent/scratch.ts';
import { evaluateSuccess, fetchState, loadFlows, taskSentence } from '../src/bench/flows.ts';
import { loadRecordings } from '../src/bench/recordings.ts';
import { LlmClient, MissingFixtureError } from '../src/llm/client.ts';
import type { ContentBlock, LlmMessage, LlmRequest, Transport } from '../src/llm/types.ts';
import { Store } from '../src/memory/store.ts';
import { importRecording } from '../src/recorder/golden.ts';
import { DenyAllProvider, benchmarkApproval } from '../src/replay/approval.ts';
import { Allowlist, BlockedUrlError } from '../src/safety/allowlist.ts';

let browser: Browser;
let srv: DemoServer;
let store: Store;
let dir: string;
beforeAll(async () => {
  browser = await chromium.launch();
  srv = await startDemoServer({ port: 0, apps: allApps, mutator: mutate });
});
afterAll(async () => {
  await browser?.close();
  await srv?.close();
});
beforeEach(() => {
  store = Store.open(':memory:');
  dir = mkdtempSync(join(tmpdir(), 'bma-agent-'));
});

type Move = [tool: string, role: string, name: RegExp, value?: string];

/** A scripted "model": each turn finds its element by role and name in the latest snapshot it was sent. */
function scripted(moves: Move[]): Transport & { requests: string[] } {
  const requests: string[] = [];
  let turn = 0;
  const fn = (async (req: LlmRequest) => {
    const seen = JSON.stringify(req.messages);
    requests.push(seen);
    const move = moves[turn++];
    let content: ContentBlock[] = [{ type: 'text', text: 'done' }];
    if (move) {
      const [tool, role, name, value] = move;
      const last = req.messages.at(-1)!.content;
      const snap = typeof last === 'string' ? last : last.map((b) => (b.type === 'tool_result' ? b.content : '')).join('\n');
      const hit = [...snap.matchAll(/^\[(\d+)\] (\w+) "([^"]*)"/gm)].find((m) => m[2] === role && name.test(m[3]!));
      content = [{ type: 'tool_use', id: `t${turn}`, name: tool, input: { element: hit ? Number(hit[1]) : 999, value } }];
    }
    return { content, stopReason: move ? 'tool_use' : 'end_turn', inputTokens: 100, outputTokens: 10 };
  }) as unknown as Transport & { requests: string[] };
  fn.requests = requests;
  return fn;
}

const flows = loadFlows();
function opts(flowId: string, transport: Transport, extra: Partial<ScratchOptions> = {}): ScratchOptions {
  const flow = flows.find((f) => f.id === flowId)!;
  const wf = importRecording(store, loadRecordings().find((r) => r.flowId === flowId)!);
  return {
    llm: new LlmClient({ mode: 'record', fixtureDir: dir, store, transport }),
    store,
    browser,
    base: srv.url,
    task: taskSentence(flow),
    startPath: flow.startUrl,
    workflowId: wf.id,
    approval: benchmarkApproval(`${srv.url}/`, new Allowlist({ ports: [srv.port] })),
    runsDir: dir,
    ...extra,
  };
}

describe('from-scratch agent', () => {
  it('drives the page through the tools until the model replies in text', async () => {
    const t = scripted([['fill', 'textbox', /Search books/, 'Dune']]);
    const res = await runScratchAgent(opts('bookshop-dune-fiction', t));
    expect(res).toMatchObject({ status: 'done', turns: 2, actions: 1, inputTokens: 200, outputTokens: 20 });
    expect(res.costUsd).toBeGreaterThan(0);
    expect(res.blockedRequests).toEqual([]);
    expect(store.getRun(res.runId)).toMatchObject({ strategy: 'scratch-agent', status: 'success' });
    expect(t.requests[1]).toContain('value=\\"Dune\\"');
  });

  it('sends only the newest snapshot and never the ground-truth attribute', async () => {
    const t = scripted([['snapshot', '', /./], ['snapshot', '', /./]]);
    await runScratchAgent(opts('bookshop-dune-fiction', t));
    const last = t.requests.at(-1)!;
    expect(last.match(/Elements:/g)).toHaveLength(1);
    expect(last).toContain('Task: ');
    expect(last).not.toContain('data-bench-id');
  });

  it('reports an unknown element back to the model instead of failing the run', async () => {
    const t = scripted([['click', 'button', /no such button/]]);
    const res = await runScratchAgent(opts('bookshop-dune-fiction', t));
    expect(res).toMatchObject({ status: 'done', actions: 0 });
    expect(t.requests[1]).toContain('error: no element 999');
  });

  it('stops at the step limit and at the token limit', async () => {
    const loop = Array.from({ length: 10 }, (): Move => ['snapshot', '', /./]);
    expect(await runScratchAgent(opts('bookshop-dune-fiction', scripted(loop), { maxSteps: 3 }))).toMatchObject({ status: 'step_limit', turns: 3 });
    store = Store.open(':memory:');
    dir = mkdtempSync(join(tmpdir(), 'bma-agent-'));
    expect(await runScratchAgent(opts('bookshop-dune-fiction', scripted(loop), { maxTokens: 150 }))).toMatchObject({ status: 'token_limit', turns: 2 });
  });

  it('a denied approval stops the run and submits nothing', async () => {
    const t = scripted([['click', 'button', /Add to cart/]]);
    const res = await runScratchAgent(opts('bookshop-sql-cart', t, { startPath: '/bookshop/book/8', approval: new DenyAllProvider() }));
    expect(res.status).toBe('denied');
    expect((await fetchState(srv.url, res.sid)).events.some((e) => e.type === 'cart_add')).toBe(false);
    expect(store.listApprovals(res.runId)).toHaveLength(1);
    expect(store.getRun(res.runId)!.status).toBe('denied');
  });

  it('refuses a non-local base and needs a fixture in replay mode', async () => {
    await expect(runScratchAgent(opts('bookshop-sql-cart', scripted([]), { base: 'https://example.com' }))).rejects.toThrow(BlockedUrlError);
    const replay = new LlmClient({ mode: 'replay', fixtureDir: dir, store });
    await expect(runScratchAgent({ ...opts('docs-install-examples', scripted([])), llm: replay })).rejects.toThrow(MissingFixtureError);
    expect(store.listRuns().at(0)!.status).toBe('failed');
  });

  it('trimHistory keeps the task line when it drops the first snapshot', () => {
    const messages: LlmMessage[] = [
      { role: 'user', content: 'Task: x\n\nPage: /\nElements:\n[0]' },
      { role: 'user', content: [{ type: 'tool_result', tool_use_id: 'a', content: 'ok\nPage: /\nElements:\n[1]' }] },
    ];
    trimHistory(messages);
    expect(messages[0]!.content).toBe('Task: x\n\n(older snapshot removed)');
    expect(JSON.stringify(messages[1])).toContain('[1]');
  });

  it('can complete a real flow by its server-side success check', async () => {
    const flow = flows.find((f) => f.id === 'docs-install-examples')!;
    const moves: Move[] = [];
    const rec = loadRecordings().find((r) => r.flowId === flow.id)!;
    for (const s of rec.steps) if (s.target) moves.push([s.action, s.target.role, new RegExp(`^${s.target.accessibleName}$`)]);
    const res = await runScratchAgent(opts(flow.id, scripted(moves)));
    expect(evaluateSuccess(flow, await fetchState(srv.url, res.sid))).toBe(true);
  });
});
