// npm run failures: replays the five cases analysed in docs/failures.md (taken from the benchmark
// records; mutations are seeded, so they fail the same way again) and saves for each a screenshot and
// the scores behind the decision into docs/failures/.
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { chromium } from 'playwright';
import { allApps } from '../demo-apps/apps/index.ts';
import { mutate } from '../demo-apps/mutate.ts';
import { startDemoServer } from '../demo-apps/server.ts';
import { loadFlows } from '../src/bench/flows.ts';
import { loadRecordings } from '../src/bench/recordings.ts';
import { runReplayJob } from '../src/bench/run-job.ts';
import { benchIdOf } from '../src/bench/scorer.ts';
import type { Job } from '../src/bench/plan.ts';
import { ROOT } from '../src/config.ts';
import { cosine } from '../src/embeddings/embedder.ts';
import { Store } from '../src/memory/store.ts';
import { importRecording } from '../src/recorder/golden.ts';
import { collectCandidates, identityText } from '../src/replay/candidates.ts';
import { benchmarkApproval } from '../src/replay/approval.ts';
import { replayWorkflow } from '../src/replay/engine.ts';
import { makeEmbedder } from '../src/replay/strategies.ts';
import { loadResolverConfig } from '../src/resolver/config.ts';
import { resolveSemantic } from '../src/resolver/strategies.ts';
import { Allowlist } from '../src/safety/allowlist.ts';

interface Case {
  name: string;
  flowId: string;
  level: string;
  operator?: string;
  seed: number;
  /** The step that went wrong. */
  step: number;
}

const CASES: Case[] = [
  { name: '1-reorder-wrong-book', flowId: 'bookshop-dune-fiction', level: 'op', operator: 'reorder', seed: 102, step: 4 },
  { name: '2-medium-wrong-checkbox', flowId: 'recipes-vegan-pasta', level: 'medium', seed: 101, step: 3 },
  { name: '3-synonym-right-css-rejected', flowId: 'bookshop-dune-fiction', level: 'op', operator: 'synonyms', seed: 100, step: 5 },
  { name: '4-synonym-summary-tie', flowId: 'docs-client-notes', level: 'op', operator: 'synonyms', seed: 102, step: 2 },
  { name: '5-heavy-margin-refusal', flowId: 'helpdesk-billing', level: 'heavy', seed: 100, step: 3 },
];

const OUT = join(ROOT, 'docs', 'failures');
mkdirSync(OUT, { recursive: true });
const runsDir = mkdtempSync(join(tmpdir(), 'bma-failures-'));
const store = Store.open(':memory:');
const srv = await startDemoServer({ port: 0, apps: allApps, mutator: mutate });
const browser = await chromium.launch();
const cfg = loadResolverConfig();
const embedder = makeEmbedder('minilm', store);
try {
  for (const c of CASES) {
    const rec = loadRecordings().find((r) => r.flowId === c.flowId)!;
    const flow = loadFlows().find((f) => f.id === c.flowId)!;
    const workflow = importRecording(store, rec);
    const target = rec.steps[c.step]!.target!;
    const job: Job = { flowId: c.flowId, strategy: 'semantic-minilm', level: c.level, operator: c.operator, seed: c.seed, approval: 'benchmark' };
    const ctx = { store, browser, srv, flow, workflow, groundTruth: rec.groundTruth, runsDir };
    const semantic = await runReplayJob(job, ctx);
    const others: Record<string, boolean> = {};
    for (const s of ['css-only', 'role-only']) others[s] = (await runReplayJob({ ...job, strategy: s }, ctx)).success;
    const f = semantic.failure;
    if (!f || f.stepIdx !== c.step) throw new Error(`${c.name}: expected a failure at step ${c.step}, got ${JSON.stringify(f)}`);
    const out: Record<string, unknown> = {
      case: c,
      recorded: { action: rec.steps[c.step]!.action, role: target.role, accessibleName: target.accessibleName, expectedId: f.expectedId },
      outcome: { kind: f.kind, strategyUsed: f.strategyUsed, chosenName: f.chosenName, chosenId: f.chosenId, error: f.error },
      baselinesSucceeded: others,
    };
    const png = join(OUT, `${c.name}.png`);
    const dir = join(runsDir, semantic.runId);
    if (f.kind === 'refused') {
      copyFileSync(join(dir, `step-${c.step}.png`), png);
      const dump = join(dir, `step-${c.step}.json`);
      if (existsSync(dump)) out.topCandidates = (JSON.parse(readFileSync(dump, 'utf8')) as { topCandidates: unknown }).topCandidates;
    } else {
      // A wrong action leaves no failure screenshot: replay again, outline the choice and score it.
      await replayWorkflow(workflow, {
        store,
        browser,
        base: srv.url,
        strategy: 'semantic-minilm',
        mutationLevel: c.operator ? `op:${c.operator}` : c.level,
        seed: c.seed,
        runsDir,
        approval: benchmarkApproval(`${srv.url}/`, new Allowlist({ ports: [srv.port] })),
        observe: async (o) => {
          if (o.idx !== c.step) return;
          const frame = await o.handle.ownerFrame();
          const page = frame!.page();
          const cands = await collectCandidates(page);
          const sem = await resolveSemantic(target, cands, embedder, cfg);
          out.topCandidates = sem.top;
          const [a, b] = await embedder.embed([identityText(target), identityText(o.resolution.candidate!)]);
          out.verifyCosine = Math.round(cosine(a!, b!) * 1000) / 1000;
          out.verifyMin = cfg.verifyMin;
          out.chosenGroundTruth = await benchIdOf(o.handle);
          await o.handle.evaluate((el) => ((el as unknown as HTMLElement).style.outline = '4px solid #e34948'));
          await page.screenshot({ path: png, fullPage: true });
        },
      });
    }
    writeFileSync(join(OUT, `${c.name}.json`), `${JSON.stringify(out, null, 2)}\n`);
    console.log(JSON.stringify(out));
  }
} finally {
  await browser.close();
  await srv.close();
  store.close();
}
