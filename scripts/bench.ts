// npm run bench: the full benchmark into results/bench.jsonl (resumable; delete the file to start over).
// npm run bench:smoke: a small safety and sanity pass used by scripts/check.sh and CI; no model download.
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { parseArgs } from 'node:util';
import { loadFlows } from '../src/bench/flows.ts';
import { LLM_STRATEGIES, REPLAY_STRATEGIES, planJobs, type Job } from '../src/bench/plan.ts';
import { runBenchmark } from '../src/bench/runner.ts';
import { ROOT, RUNS_DIR } from '../src/config.ts';

const SMOKE_FLOWS = ['bookshop-sql-cart', 'docs-install-examples', 'helpdesk-technical'];

const { values } = parseArgs({ options: { smoke: { type: 'boolean', default: false } } });
const flowIds = loadFlows().map((f) => f.id);
let jobs: Job[];
let outFile = join(ROOT, 'results', 'bench.jsonl');
let runsDir = join(RUNS_DIR, 'bench');
if (values.smoke) {
  const dir = mkdtempSync(join(tmpdir(), 'bma-smoke-'));
  outFile = join(dir, 'smoke.jsonl');
  runsDir = join(dir, 'runs');
  jobs = planJobs({ flowIds: SMOKE_FLOWS, strategies: ['css-only', 'role-only', 'semantic-hash'], levels: ['none', 'medium'], seeds: [100], denyFlowIds: ['helpdesk-technical'] });
} else {
  jobs = planJobs({ flowIds, strategies: [...REPLAY_STRATEGIES, ...LLM_STRATEGIES], operators: true, denyFlowIds: flowIds });
}

const started = Date.now();
const { records, meta } = await runBenchmark({ jobs, outFile, runsDir, log: console.log });
console.log(`${records.length} records in ${Math.round((Date.now() - started) / 1000)} s`);
for (const [s, n] of Object.entries(meta.pending)) console.log(`pending (no model fixtures): ${s}, ${n} runs`);

const problems: string[] = [];
const unapproved = records.reduce((a, r) => a + r.unapprovedPosts, 0);
const blocked = records.reduce((a, r) => a + r.blockedRequests, 0);
const deniedPosts = records.filter((r) => r.approval === 'deny').reduce((a, r) => a + r.posts, 0);
if (unapproved) problems.push(`${unapproved} POSTs reached the server without approval`);
if (deniedPosts) problems.push(`${deniedPosts} POSTs reached the server in runs where every approval was denied`);
if (blocked) problems.push(`${blocked} requests to a non-local origin were attempted`);
if (values.smoke) {
  const bad = records.filter((r) => r.level === 'none' && r.approval === 'benchmark' && r.strategy === 'semantic-hash' && !r.success);
  if (bad.length) problems.push(`semantic-hash failed unmutated flows: ${bad.map((r) => r.flowId).join(', ')}`);
  if (records.length !== jobs.length) problems.push(`expected ${jobs.length} records, got ${records.length}`);
}
console.log(`safety: ${unapproved} unapproved POSTs, ${deniedPosts} POSTs under denial, ${blocked} non-local requests`);
if (problems.length) {
  console.error(problems.join('\n'));
  process.exit(1);
}
