# Progress

Status board. Updated after every merged PR (PR numbers up to #26 are the local numbering from before the GitHub repo existed).

## Phase 1: Demo apps, store and harness
- [x] scaffold (on `main`)
- [x] Demo server with bench state endpoints (PR #1)
- [x] Six demo apps and 20 benchmark flows (PR #2)
- [x] Seeded DOM mutation engine (PR #3)
- [x] Safety allowlist, route guard and password refusal (PR #4)
- [x] SQLite schema, migrations and typed repository (PR #5)
- [x] Benchmark metrics with bootstrap confidence intervals (PR #6)
- [x] Phase 1 decisions, study guide and interview notes (PR #7)
<!-- phase-1 -->

## Phase 2: Recorder
- [x] In-page target extractor (PR #8)
- [x] Event recorder with debounced fills and parameter detection (PR #9)
- [x] Deterministic golden recordings of all 20 flows (PR #10)
- [x] LLM client with fixtures and budget guard, and step intent labels (PR #11)
- [x] bma record command (PR #12)
- [x] Recording format documentation with a real exported example (PR #13)
- [x] Phase 2 decisions, study guide and interview notes (PR #14)
<!-- phase-2 -->

## Phase 3: Replayer, resolver and approval gate
- [x] Embedder interface, MiniLM, hash embedder and SQLite cache (PR #15)
- [x] Candidate extraction with descriptions (PR #16)
- [x] Resolver chain: css, role, semantic with refuse-rather-than-guess (PR #17)
- [x] Retries with backoff and failure screenshots (PR #18)
- [x] Approval gate before form submission (PR #19)
- [x] Replay engine and bma replay (PR #20)
- [x] Tune thresholds on seeds 0-2 and freeze them (PR #21)
- [x] Optional LLM tie-break over the top 3 candidates (PR #22)
- [x] Phase 3 study guide and interview notes (PR #23)
<!-- phase-3 -->

## Phase 4: MCP server
- [x] Stdio MCP server with six tools (PR #24)
- [x] Tuned thresholds accept a wrong element when the target is absent (PR #25)
- [x] MCP tools validate every URL against the allowlist (PR #26)
- [x] In-process MCP client tests for the full tool flow (GitHub #5)
- [x] MCP client config and a real session transcript (GitHub #7)
- [x] From-scratch LLM agent baseline with step and token limits (GitHub #9)
- [x] Phase 4 decisions, study guide and interview notes (GitHub #11)
<!-- phase-4 -->

## Phase 5: Benchmark, results and docs
- [x] Benchmark runner and bench smoke (GitHub #13)
- [x] Recorded CSS paths are unique, so css-only passes unmutated pages (GitHub #15)
- [x] Benchmark report: RESULTS.md tables and charts (GitHub #17)
- [x] Time and cost: replay against the from-scratch agent and a human estimate (GitHub #19)
- [x] Failure analysis: five real failed or refused replays (GitHub #21)
- [x] Demo media: replay screenshots, approval prompt, MCP session and video (GitHub #23)
- [x] README, study guide, interview notes and limitations (GitHub #25)
- [x] Issue mirror: describe MCP clients by kind (GitHub #27)
<!-- phase-5 -->

## Needs me
- Optional: an API key, only to record LLM fixtures (hard cap $2). Pending recordings: step intent labels (`LLM_MODE=record npm run label:intents`), the tie-break fixtures and the from-scratch agent fixtures. Until then those rows are marked pending in RESULTS.md.
