# Study guide

How to read this repo before an interview. Updated at the end of every phase.

## PRs in reading order

### Phase 1: demo apps, store and harness
1. PR #1 `phase-1/demo-server`: `demo-apps/server.ts`, one file, loopback only, per-session state.
2. PR #2 `phase-1/demo-apps`: `demo-apps/ui.ts`, then any app (start with `apps/bookshop.ts`), then `bench/flows/*.json`.
3. PR #3 `phase-1/mutation-engine`: `demo-apps/mutate.ts`: the operators and `LEVEL_OPS`.
4. PR #4 `phase-1/safety-allowlist`: `src/safety/allowlist.ts` and `guard.ts`.
5. PR #5 `phase-1/sqlite-store`: `src/memory/schema.sql`, then `store.ts`.
6. PR #6 `phase-1/bench-metrics`: `src/bench/metrics.ts`, `bootstrapCI()`.

### Phase 2: recorder
7. PR #8 `phase-2/target-extractor`: `src/page/bma-page.js`, `describe()`.
8. PR #9 `phase-2/event-recorder`: `src/page/bma-record.js`, then `src/recorder/recorder.ts`.
9. PR #10 `phase-2/golden-recordings`: `src/recorder/golden.ts`, `bench/recordings/*.json`.
10. PR #11 `phase-2/intent-labels`: `src/llm/client.ts` (record/replay), `budget.ts`, `intents.ts`.
11. PR #12 `phase-2/record-cli`: `src/recorder/session.ts`, `src/cli.ts`.
12. PR #13 `phase-2/recording-format-doc`: `docs/recording-format.md`.

### Phase 3: replayer, resolver and approval gate
13. PR #15 `phase-3/embedder`: `src/embeddings/embedder.ts`, then `minilm.ts`.
14. PR #16 `phase-3/candidate-extraction`: `collect()` in `src/page/bma-page.js`, `src/replay/candidates.ts`.
15. PR #17 `phase-3/resolver-chain`: `src/resolver/strategies.ts`, then `chain.ts` (the core of the project).
16. PR #18 `phase-3/retry-and-screenshots`: `src/replay/retry.ts`.
17. PR #19 `phase-3/approval-gate`: `src/replay/approval.ts`, `needsApproval()` and `gateStep()`.
18. PR #20 `phase-3/replay-engine`: `src/replay/engine.ts`, `replayWorkflow()`.
19. PR #21 `phase-3/threshold-tuning`: `scripts/tune.ts`, `config/tuning-report.json`.
20. PR #22 `phase-3/llm-tiebreak`: `src/llm/tiebreak.ts`.

### Phase 4: MCP server and the from-scratch baseline
21. PR #24 (local numbering) `phase-4/mcp-server`: `src/mcp/server.ts`, `createMcpServer()` and `LiveRun`.
22. GitHub PR #2 `phase-4/fix-tuning-negatives`: `scripts/tune.ts`, the target-absent rows.
23. GitHub PR #4 `phase-4/mcp-safety`: `tests/mcp-safety.test.ts`.
24. GitHub PR #6 `phase-4/mcp-tests`: `tests/mcp-flows.test.ts`.
25. GitHub PR #8 `phase-4/mcp-client-config`: `docs/mcp.md`, `scripts/mcp-transcript.ts`.
26. GitHub PR #10 `phase-4/from-scratch-agent`: `src/agent/snapshot.ts`, then `scratch.ts`.

### Phase 5: benchmark, results and docs
27. GitHub PR #14 `phase-5/bench-runner`: `src/bench/plan.ts`, `run-job.ts`, `runner.ts`.
28. GitHub PR #16 `phase-5/fix-css-path`: `cssPath()` in `src/page/bma-page.js`, D17.
29. GitHub PR #18 `phase-5/bench-report`: `src/bench/report.ts`, `RESULTS.md`.
30. GitHub PR #20 `phase-5/time-and-cost`: `src/bench/cost.ts`.
31. GitHub PR #22 `phase-5/failure-analysis`: `docs/failures.md`.
32. GitHub PR #24 `phase-5/demo-media`: `scripts/demo-media.ts`.
33. GitHub PR #26 `phase-5/readme-and-notes`: `README.md`.

## The 10 commits that matter most
| commit | why |
|---|---|
| `2d609a1` | the eleven mutation operators: what "the page changed" means here |
| `1c5b29b` | the URL allowlist, the safety boundary |
| `87db7bb` | the route guard that enforces it on every request |
| `f65eb7d` | the css, role and semantic strategies |
| `e0a2e12` | the chain, css verification and refusing instead of guessing |
| `43429a7` | thresholds learn to refuse when the target is gone |
| `2bdc55e` | what counts as a submission and who may approve it |
| `d8608b1` | how one replay is scored: server state, hidden ids, request log |
| `e2674f3` | the recorder bug that weakened a baseline, found by the benchmark |
| `0d46351` | why the full chain fails where it does |

## Reading paths
- 15 minutes: the Results section of `README.md`, `docs/failures.md`, then `resolveOnce()` in `src/resolver/chain.ts` and `resolveSemantic()` in `strategies.ts`.
- 60 minutes: add `demo-apps/mutate.ts`, `src/memory/schema.sql`, `src/safety/allowlist.ts` and `guard.ts`, `src/replay/engine.ts`, `src/replay/approval.ts`, `scripts/tune.ts` with `config/tuning-report.json`, `src/bench/run-job.ts` and `metrics.ts`, `src/mcp/server.ts`, then `DECISIONS.md` D14 to D17.
