import { appendFileSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { planJobs } from '../src/bench/plan.ts';
import { readRecords, runBenchmark } from '../src/bench/runner.ts';

describe('runBenchmark', () => {
  it('writes one line per job, resumes after a cut-off line and counts model strategies as pending', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'bma-runner-'));
    const outFile = join(dir, 'bench.jsonl');
    const jobs = planJobs({ flowIds: ['docs-install-examples'], strategies: ['css-only', 'role-only', 'scratch-agent'], levels: ['none'], seeds: [100] });
    const first = await runBenchmark({ jobs: jobs.slice(0, 1), outFile, runsDir: dir });
    expect(first.records).toHaveLength(1);
    appendFileSync(outFile, '{"flowId":"docs-in');
    const second = await runBenchmark({ jobs, outFile, runsDir: dir });
    expect(second.records.map((r) => r.strategy).sort()).toEqual(['css-only', 'role-only']);
    expect(second.meta.pending).toEqual({ 'scratch-agent': 2 });
    expect(second.meta.sessions.map((s) => s.jobsRun)).toEqual([1, 1]);
    expect(readRecords(outFile)).toHaveLength(2);
  });
});
