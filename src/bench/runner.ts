// The benchmark loop: runs planned jobs on at most two browser contexts, appends one JSON line per
// replay, and skips jobs already in the file, so an interrupted run resumes where it stopped.
import { appendFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { cpus, loadavg } from 'node:os';
import { dirname } from 'node:path';
import { chromium } from 'playwright';
import { allApps } from '../../demo-apps/apps/index.ts';
import { mutate } from '../../demo-apps/mutate.ts';
import { startDemoServer } from '../../demo-apps/server.ts';
import { DEFAULT_FIXTURE_DIR, LlmClient, MissingFixtureError, llmMode, makeAnthropicTransport } from '../llm/client.ts';
import { makeLlmPick } from '../llm/tiebreak.ts';
import { Store } from '../memory/store.ts';
import { importRecording } from '../recorder/golden.ts';
import { loadFlows } from './flows.ts';
import { LLM_STRATEGIES, jobKey, type Job } from './plan.ts';
import { loadRecordings } from './recordings.ts';
import { runReplayJob, type BenchRecord } from './run-job.ts';
import { runScratchJob } from './scratch-job.ts';

export const MAX_CONTEXTS = 2;

export interface BenchSession {
  startedAt: string;
  wallMs: number;
  jobsRun: number;
  loadStart: number[];
  loadEnd: number[];
  node: string;
  machine: string;
}

export interface BenchMeta {
  sessions: BenchSession[];
  /** Jobs not run because no model fixtures are recorded, per strategy. */
  pending: Record<string, number>;
}

export function readRecords(file: string): BenchRecord[] {
  if (!existsSync(file)) return [];
  return readFileSync(file, 'utf8')
    .split('\n')
    .flatMap((line) => {
      try {
        return [JSON.parse(line) as BenchRecord];
      } catch {
        return []; // blank, or cut off by an interrupted run: that job runs again
      }
    });
}

export const metaPath = (file: string): string => file.replace(/\.jsonl$/, '.meta.json');

export function readMeta(file: string): BenchMeta {
  const p = metaPath(file);
  return existsSync(p) ? (JSON.parse(readFileSync(p, 'utf8')) as BenchMeta) : { sessions: [], pending: {} };
}

export interface RunOptions {
  jobs: Job[];
  outFile: string;
  runsDir: string;
  log?: (line: string) => void;
}

export async function runBenchmark(o: RunOptions): Promise<{ records: BenchRecord[]; meta: BenchMeta }> {
  const log = o.log ?? (() => undefined);
  mkdirSync(dirname(o.outFile), { recursive: true });
  // Close a line cut off by an interrupted run, so the next record does not get glued onto it.
  if (existsSync(o.outFile) && !/(^|\n)$/.test(readFileSync(o.outFile, 'utf8'))) appendFileSync(o.outFile, '\n');
  const done = new Set(readRecords(o.outFile).map(jobKey));
  const meta = readMeta(o.outFile);
  meta.pending = {};
  const todo = o.jobs.filter((j) => !done.has(jobKey(j)));
  // Without fixtures (and outside record mode) an LLM strategy cannot run at all.
  const llmReady = llmMode() === 'record' || existsSync(DEFAULT_FIXTURE_DIR);
  const runnable = todo.filter((j) => llmReady || !LLM_STRATEGIES.includes(j.strategy));
  for (const j of todo) if (!runnable.includes(j)) meta.pending[j.strategy] = (meta.pending[j.strategy] ?? 0) + 1;
  log(`${o.jobs.length} jobs, ${done.size} already done, ${runnable.length} to run, ${todo.length - runnable.length} pending model fixtures`);
  if (runnable.length === 0) {
    writeFileSync(metaPath(o.outFile), `${JSON.stringify(meta, null, 2)}\n`);
    return { records: readRecords(o.outFile), meta };
  }

  const startedAt = new Date().toISOString();
  const started = Date.now();
  const loadStart = loadavg();
  const store = Store.open(':memory:');
  const transport = llmMode() === 'record' ? await makeAnthropicTransport() : undefined;
  const llm = new LlmClient({ store, transport });
  const flows = loadFlows();
  const recordings = loadRecordings();
  const workflows = new Map(recordings.map((r) => [r.flowId, importRecording(store, r)]));
  const srv = await startDemoServer({ port: 0, apps: allApps, mutator: mutate });
  const browser = await chromium.launch();
  let next = 0;
  let ran = 0;
  const worker = async () => {
    while (next < runnable.length) {
      const job = runnable[next++]!;
      const ctx = {
        store,
        browser,
        srv,
        flow: flows.find((f) => f.id === job.flowId)!,
        workflow: workflows.get(job.flowId)!,
        groundTruth: recordings.find((r) => r.flowId === job.flowId)!.groundTruth,
        runsDir: o.runsDir,
        llmPick: job.strategy === 'semantic-minilm+llm' ? makeLlmPick(llm) : undefined,
      };
      try {
        const record = job.strategy === 'scratch-agent' ? await runScratchJob(job, ctx, llm) : await runReplayJob(job, ctx);
        appendFileSync(o.outFile, `${JSON.stringify(record)}\n`);
        ran++;
        if (ran % 100 === 0) log(`${ran}/${runnable.length} after ${Math.round((Date.now() - started) / 1000)} s, load ${loadavg()[0]!.toFixed(2)}`);
      } catch (e) {
        if (!(e instanceof MissingFixtureError)) throw e;
        meta.pending[job.strategy] = (meta.pending[job.strategy] ?? 0) + 1;
      }
    }
  };
  try {
    await Promise.all(Array.from({ length: MAX_CONTEXTS }, worker));
  } finally {
    next = runnable.length;
    await browser.close();
    await srv.close();
    meta.sessions.push({
      startedAt,
      wallMs: Date.now() - started,
      jobsRun: ran,
      loadStart,
      loadEnd: loadavg(),
      node: process.version,
      machine: `${cpus()[0]?.model ?? 'unknown CPU'}, ${cpus().length} cores, ${process.platform} ${process.arch}`,
    });
    writeFileSync(metaPath(o.outFile), `${JSON.stringify(meta, null, 2)}\n`);
    store.close();
  }
  return { records: readRecords(o.outFile), meta };
}
