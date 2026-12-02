import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { chromium, type Browser } from 'playwright';
import { allApps } from '../demo-apps/apps/index.ts';
import { mutate } from '../demo-apps/mutate.ts';
import { startDemoServer, type DemoServer } from '../demo-apps/server.ts';
import { loadFlows } from '../src/bench/flows.ts';
import { loadRecordings } from '../src/bench/recordings.ts';
import { runReplayJob, scoreSteps, type JobContext } from '../src/bench/run-job.ts';
import { Store } from '../src/memory/store.ts';
import { importRecording } from '../src/recorder/golden.ts';
import type { StepResult } from '../src/replay/engine.ts';

let browser: Browser;
let srv: DemoServer;
const store = Store.open(':memory:');
const runsDir = mkdtempSync(join(tmpdir(), 'bma-bench-'));
beforeAll(async () => {
  browser = await chromium.launch();
  srv = await startDemoServer({ port: 0, apps: allApps, mutator: mutate });
});
afterAll(async () => {
  await browser?.close();
  await srv?.close();
});

function ctx(flowId: string): JobContext {
  const rec = loadRecordings().find((r) => r.flowId === flowId)!;
  return { store, browser, srv, flow: loadFlows().find((f) => f.id === flowId)!, workflow: importRecording(store, rec), groundTruth: rec.groundTruth, runsDir };
}

const step = (idx: number, extra: Partial<StepResult>): StepResult => ({ idx, action: 'click', ok: true, strategyUsed: 'css', retries: 0, score: null, margin: null, ...extra });

describe('scoreSteps', () => {
  it('judges wrong, correct, refused and error steps and keeps the first failure', () => {
    const results = [
      step(0, { action: 'navigate' }),
      step(1, {}),
      step(2, {}),
      step(3, { ok: false, strategyUsed: 'none', error: 'refused: no match', screenshotPath: '/repo/runs/x/step-3.png' }),
      step(4, { ok: false, error: 'action failed: timeout' }),
    ];
    const chosen = new Map([[1, { id: 'a', name: 'A' }], [2, { id: 'decoy.b', name: 'B' }]]);
    const { steps, failure } = scoreSteps(results, chosen, [null, 'a', 'b', 'c', 'd'], '/repo');
    expect(steps.map((s) => s.kind)).toEqual(['correct', 'wrong', 'refused', 'error']);
    expect(failure).toMatchObject({ stepIdx: 2, kind: 'wrong', expectedId: 'b', chosenId: 'decoy.b' });
    expect(scoreSteps([results[3]!], new Map(), [null, 'a', 'b', 'c'], '/repo').failure!.screenshot).toBe('runs/x/step-3.png');
  });
});

describe('runReplayJob', () => {
  it('scores a successful submit flow: all steps correct, every POST approved', async () => {
    const r = await runReplayJob({ flowId: 'helpdesk-technical', strategy: 'semantic-hash', level: 'none', seed: 100, approval: 'benchmark' }, ctx('helpdesk-technical'));
    expect(r.success).toBe(true);
    expect(r.steps.every((s) => s.kind === 'correct')).toBe(true);
    expect(r.posts).toBeGreaterThan(0);
    expect(r.unapprovedPosts).toBe(0);
    expect(r.blockedRequests).toBe(0);
    expect(r.failure).toBeUndefined();
  });

  it('with every approval denied nothing is posted', async () => {
    const r = await runReplayJob({ flowId: 'helpdesk-billing', strategy: 'semantic-hash', level: 'none', seed: 100, approval: 'deny' }, ctx('helpdesk-billing'));
    expect(r).toMatchObject({ success: false, status: 'denied', posts: 0, unapprovedPosts: 0 });
    expect(r.approvals).toEqual({ requested: 1, approved: 0, denied: 1 });
  });
});
