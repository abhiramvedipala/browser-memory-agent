// npm run demo:media: regenerates the screenshots and the replay video in docs/ from real runs
// against the local demo apps. No API key. The terminal images render real captured output.
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, readdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { chromium, type Browser } from 'playwright';
import { allApps } from '../demo-apps/apps/index.ts';
import { mutate } from '../demo-apps/mutate.ts';
import { startDemoServer } from '../demo-apps/server.ts';
import { evaluateSuccess, fetchState, loadFlows } from '../src/bench/flows.ts';
import { loadRecordings } from '../src/bench/recordings.ts';
import { ROOT } from '../src/config.ts';
import { Store } from '../src/memory/store.ts';
import { importRecording } from '../src/recorder/golden.ts';
import { benchmarkApproval, formatSummary, type ApprovalProvider } from '../src/replay/approval.ts';
import { replayWorkflow, type ReplayOptions } from '../src/replay/engine.ts';
import { Allowlist } from '../src/safety/allowlist.ts';

const OUT = join(ROOT, 'docs', 'media');
mkdirSync(OUT, { recursive: true });
const scratch = mkdtempSync(join(tmpdir(), 'bma-media-'));
const store = Store.open(':memory:');
const srv = await startDemoServer({ port: 0, apps: allApps, mutator: mutate });
const allowlist = new Allowlist({ ports: [srv.port] });
const browser = await chromium.launch();
const flows = loadFlows();
const recordings = loadRecordings();

function base(flowId: string, extra: Partial<ReplayOptions> = {}) {
  const workflow = importRecording(store, recordings.find((r) => r.flowId === flowId)!);
  const options: ReplayOptions = { store, browser, base: srv.url, strategy: 'semantic-minilm', runsDir: scratch, approval: benchmarkApproval(`${srv.url}/`, allowlist), ...extra };
  return { workflow, options, flow: flows.find((f) => f.id === flowId)! };
}

/** Find a heavy-mutation seed (benchmark seeds) where the replay succeeds, so the demo is a real run. */
async function successfulHeavyRun(): Promise<{ flowId: string; seed: number }> {
  for (const seed of [100, 101, 102]) {
    for (const rec of recordings) {
      const { workflow, options, flow } = base(rec.flowId, { mutationLevel: 'heavy', seed });
      const res = await replayWorkflow(workflow, options);
      if (res.status === 'success' && evaluateSuccess(flow, await fetchState(srv.url, res.sid))) return { flowId: rec.flowId, seed };
    }
  }
  throw new Error('no flow succeeds under heavy mutation on the benchmark seeds');
}

async function terminalImage(b: Browser, title: string, text: string, file: string): Promise<void> {
  const page = await b.newPage({ viewport: { width: 900, height: 200 } });
  try {
    const esc = text.replace(/&/g, '&amp;').replace(/</g, '&lt;');
    await page.setContent(`<body style="margin:0;background:#1a1a19;color:#f0efec;font:13px ui-monospace,Menlo,monospace;padding:16px"><div style="color:#c3c2b7;margin-bottom:10px">${title}</div><pre style="white-space:pre-wrap;margin:0">${esc}</pre></body>`);
    await page.screenshot({ path: join(OUT, file), fullPage: true });
  } finally {
    await page.close();
  }
}

try {
  // 1. A replay on a heavy-mutated page with each chosen element outlined, plus the video of it.
  const pick = await successfulHeavyRun();
  let shot = 0;
  const videoDir = join(scratch, 'video');
  const slow = await chromium.launch({ slowMo: 500 });
  try {
    const { workflow, options } = base(pick.flowId, {
      browser: slow,
      mutationLevel: 'heavy',
      seed: pick.seed,
      contextOptions: { recordVideo: { dir: videoDir, size: { width: 1000, height: 640 } }, viewport: { width: 1000, height: 640 } },
      observe: async ({ handle, resolution }) => {
        await handle.evaluate((el, label) => {
          const e = el as unknown as HTMLElement;
          e.style.outline = '4px solid #e34948';
          e.style.outlineOffset = '2px';
          e.title = label;
        }, `chosen by ${resolution.strategy}`);
        const frame = await handle.ownerFrame();
        await frame!.page().screenshot({ path: join(OUT, `heavy-replay-${++shot}.png`) });
      },
    });
    const res = await replayWorkflow(workflow, options);
    const [video] = readdirSync(videoDir);
    copyFileSync(join(videoDir, video!), join(ROOT, 'docs', 'demo.webm'));
    console.log(`heavy replay: ${pick.flowId} seed ${pick.seed}: ${res.status}, ${shot} screenshots`);
  } finally {
    await slow.close();
  }

  // 2. The approval prompt, exactly as the CLI prints it, and the page it paused on.
  let prompt = '';
  const deny: ApprovalProvider = {
    name: 'media',
    async decide(req) {
      if (req.screenshotPath) copyFileSync(req.screenshotPath, join(OUT, 'approval-page.png'));
      prompt = `${formatSummary(req.summary)}\nSubmit this? [y/N] `;
      return { decision: 'denied', decidedBy: 'media' };
    },
  };
  const helpdesk = base('library-place-hold', { approval: deny });
  await replayWorkflow(helpdesk.workflow, helpdesk.options);
  await terminalImage(browser, 'bma replay --name library-place-hold', prompt.replace(String(srv.port), '4173'), 'approval-prompt.png');

  // 3. An excerpt of the captured MCP session.
  const transcript = readFileSync(join(ROOT, 'docs', 'mcp-transcript.md'), 'utf8');
  const from = transcript.indexOf('## Replay a flow that submits a form');
  const denied = transcript.indexOf('## Deny the submission');
  // The whole pause, then only the head of the long run summary that follows the denial.
  const excerpt = transcript.slice(from, denied) + transcript.slice(denied).split('\n').slice(0, 9).join('\n') + '\n  ...';
  await terminalImage(browser, 'MCP session (excerpt of docs/mcp-transcript.md)', excerpt.replace(/```(json)?\n?/g, ''), 'mcp-session.png');
} finally {
  await browser.close();
  await srv.close();
  store.close();
}
console.log('wrote docs/media/*.png and docs/demo.webm');
